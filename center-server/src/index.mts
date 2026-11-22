/**
 * F-004 任务中心服务端入口。
 *
 * 导出 createServer({ dbPath, token, cookieSecure })：返回未 listen 的 http.Server，
 * 测试用 server.listen(0) 取随机端口；直接运行本文件时读取环境变量
 * CENTER_DB_PATH / FXCODE_CENTER_TOKEN / CENTER_COOKIE_SECURE / CENTER_PORT / CENTER_HOST。
 *
 * 本文件按业务分节组织（数据库 / 认证 / 项目 / 事件 / 看板 / 管理），
 * 分节边界即后续拆分模块的边界。
 */
import { createHash, pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import type { IncomingMessage, Server } from "node:http";
import { HttpError, parseCookies, startHttpServer, type HandlerResult, type Route } from "./http.mts";
import { loadConfig, type CenterConfig } from "./config.mts";

/* ============================== 数据库（目标模块 db.mts） ============================== */

type SqlValue = string | number | bigint | null;
type SqlRow = Record<string, SqlValue>;

/** 应用数据库句柄；loginLocks 为进程内登录失败锁（按用户名隔离，避免跨用例毒化）。 */
type AppDb = {
  db: DatabaseSync;
  loginLocks: Map<string, { count: number; lockedUntil: number }>;
  txDepth: number;
};

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'user')),
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions (expires_at);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS grants (
  user_id INTEGER NOT NULL REFERENCES users (id),
  project_id TEXT NOT NULL REFERENCES projects (id),
  PRIMARY KEY (user_id, project_id)
);
CREATE TABLE IF NOT EXISTS modules (
  project_id TEXT NOT NULL REFERENCES projects (id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_modules_position ON modules (project_id, position);
CREATE TABLE IF NOT EXISTS task_cards (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  module_code TEXT NOT NULL,
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (project_id, module_code) REFERENCES modules (project_id, code)
);
CREATE INDEX IF NOT EXISTS idx_task_cards_position ON task_cards (project_id, position);
CREATE TABLE IF NOT EXISTS task_ac (
  task_id TEXT NOT NULL REFERENCES task_cards (id),
  ac_id TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (task_id, ac_id)
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  time TEXT NOT NULL,
  source TEXT NOT NULL,
  device_json TEXT NOT NULL,
  operator TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  task_id TEXT REFERENCES task_cards (id),
  ac_id TEXT,
  verdict TEXT CHECK (verdict IN ('pass', 'fail'))
);
CREATE INDEX IF NOT EXISTS idx_events_task_ac_time ON events (task_id, ac_id, time);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit (created_at);
`;

function nowIso(): string {
  return new Date().toISOString();
}

/** 打开数据库：非内存库先建目录，开启 WAL 与外键，幂等建表。 */
function openDb(dbPath: string): AppDb {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(SCHEMA_SQL);
  return { db, loginLocks: new Map(), txDepth: 0 };
}

function closeDb(app: AppDb): void {
  app.db.close();
}

/** 写事务：外层复用（txDepth 守卫），异常回滚后原样抛出。 */
function writeTx<T>(app: AppDb, action: () => T): T {
  if (app.txDepth > 0) return action();
  app.txDepth += 1;
  try {
    app.db.exec("BEGIN IMMEDIATE");
    const result = action();
    app.db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      app.db.exec("ROLLBACK");
    } catch {
      /* 事务已回滚或未开启，忽略 */
    }
    throw error;
  } finally {
    app.txDepth -= 1;
  }
}

function queryOne(app: AppDb, sql: string, ...params: SqlValue[]): SqlRow | undefined {
  return app.db.prepare(sql).get(...params) as SqlRow | undefined;
}

function queryAll(app: AppDb, sql: string, ...params: SqlValue[]): SqlRow[] {
  return app.db.prepare(sql).all(...params) as SqlRow[];
}

function runSql(app: AppDb, sql: string, ...params: SqlValue[]): { changes: number; lastInsertRowid: number } {
  const info = app.db.prepare(sql).run(...params);
  return { changes: Number(info.changes), lastInsertRowid: Number(info.lastInsertRowid) };
}

/** 写审计：detail_json 只含 object 与 result，不含口令、令牌或 payload 内容。 */
function writeAudit(app: AppDb, actor: string, action: string, object: string, result: string): void {
  runSql(
    app,
    "INSERT INTO audit (actor, action, detail_json, created_at) VALUES (?, ?, ?, ?)",
    actor,
    action,
    JSON.stringify({ object, result }),
    nowIso(),
  );
}

/* ============================== 认证（目标模块 auth.mts） ============================== */

const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const KEY_LENGTH_BYTES = 32;
const SESSION_TTL_SECONDS = 86_400;
/** 连续口令失败阈值；达到后锁定 15 分钟。字段格式错误（422）不计入。 */
const LOCK_THRESHOLD = 5;
const LOCK_MS = 15 * 60 * 1000;
const SESSION_COOKIE = "center_session";

type SessionUser = { id: number; username: string; role: "admin" | "user" };

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** 常量时间比较：先各自 sha256 归一到等长，再 timingSafeEqual。 */
function safeEqualHex(left: string, right: string): boolean {
  return timingSafeEqual(Buffer.from(sha256Hex(left), "utf8"), Buffer.from(sha256Hex(right), "utf8"));
}

function hashPassword(password: string, salt: string): string {
  return pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LENGTH_BYTES, "sha256").toString("hex");
}

function requireObjectBody(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(422, "invalid_request", "请求体必须是 JSON 对象");
  }
  return body as Record<string, unknown>;
}

function parseUsername(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(422, "invalid_request", "username 必须是字符串");
  const username = value.trim();
  if (username.length < 1 || username.length > 64) {
    throw new HttpError(422, "invalid_request", "username 长度必须为 1-64 个字符");
  }
  return username;
}

function parsePassword(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(422, "invalid_request", "password 必须是字符串");
  if (value.length < 8 || value.length > 256) {
    throw new HttpError(422, "invalid_request", "password 长度必须为 8-256 个字符");
  }
  return value;
}

function parseRole(value: unknown): "admin" | "user" {
  if (value !== "admin" && value !== "user") {
    throw new HttpError(422, "invalid_request", "role 必须是 admin 或 user");
  }
  return value;
}

function insertUser(
  app: AppDb,
  username: string,
  password: string,
  role: "admin" | "user",
): { id: number; username: string; role: "admin" | "user" } {
  const salt = randomBytes(SALT_BYTES).toString("hex");
  const now = nowIso();
  const info = runSql(
    app,
    "INSERT INTO users (username, password_hash, salt, role, failed_count, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)",
    username,
    hashPassword(password, salt),
    salt,
    role,
    now,
    now,
  );
  return { id: info.lastInsertRowid, username, role };
}

/** 初始化管理员：已有任何用户时 409。 */
function bootstrapAdmin(app: AppDb, body: unknown): HandlerResult {
  const input = requireObjectBody(body);
  const username = parseUsername(input.username);
  const password = parsePassword(input.password);
  return writeTx(app, () => {
    const count = Number(queryOne(app, "SELECT COUNT(*) AS n FROM users")?.n ?? 0);
    if (count > 0) throw new HttpError(409, "conflict", "系统已初始化，不能重复创建管理员");
    const user = insertUser(app, username, password, "admin");
    writeAudit(app, username, "bootstrap_admin", `user:${username}`, "created");
    return { status: 201, body: { data: { id: user.id, username: user.username, role: user.role } } };
  });
}

function assertNotLocked(app: AppDb, username: string): void {
  const lock = app.loginLocks.get(username);
  if (lock !== undefined && lock.lockedUntil > Date.now()) {
    throw new HttpError(429, "account_locked", "连续失败次数过多，账号已临时锁定");
  }
}

function registerLoginFailure(app: AppDb, username: string): void {
  const lock = app.loginLocks.get(username) ?? { count: 0, lockedUntil: 0 };
  lock.count += 1;
  if (lock.count >= LOCK_THRESHOLD) lock.lockedUntil = Date.now() + LOCK_MS;
  app.loginLocks.set(username, lock);
}

function registerLoginSuccess(app: AppDb, username: string): void {
  app.loginLocks.delete(username);
}

function buildSessionCookie(token: string, cookieSecure: boolean): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}${cookieSecure ? "; Secure" : ""}`;
}

function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

/** 登录：先字段校验（422 不计锁），再查锁（429），口令错误统一 401 且计一次失败。 */
function login(app: AppDb, body: unknown, cookieSecure: boolean): HandlerResult {
  const input = requireObjectBody(body);
  const username = parseUsername(input.username);
  const password = parsePassword(input.password);
  assertNotLocked(app, username);
  const row = queryOne(app, "SELECT id, username, role, password_hash, salt FROM users WHERE username = ?", username);
  const ok =
    row !== undefined &&
    safeEqualHex(hashPassword(password, String(row.salt)), String(row.password_hash));
  if (!ok) {
    registerLoginFailure(app, username);
    throw new HttpError(401, "invalid_credentials", "账号或口令错误");
  }
  registerLoginSuccess(app, username);
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  runSql(
    app,
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    sha256Hex(token),
    Number(row.id),
    nowIso(),
    expires,
  );
  return {
    status: 200,
    body: { data: { username: String(row.username), role: String(row.role) } },
    headers: { "set-cookie": buildSessionCookie(token, cookieSecure) },
  };
}

/** 按请求 Cookie 还原会话用户；过期会话顺带删除。 */
function getSessionUser(app: AppDb, req: IncomingMessage): SessionUser | undefined {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token === undefined) return undefined;
  const tokenHash = sha256Hex(token);
  const row = queryOne(
    app,
    "SELECT u.id AS id, u.username AS username, u.role AS role, s.expires_at AS expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
    tokenHash,
  );
  if (row === undefined) return undefined;
  if (Date.parse(String(row.expires_at)) <= Date.now()) {
    runSql(app, "DELETE FROM sessions WHERE token_hash = ?", tokenHash);
    return undefined;
  }
  const role = String(row.role);
  return { id: Number(row.id), username: String(row.username), role: role === "admin" ? "admin" : "user" };
}

function requireSessionUser(app: AppDb, req: IncomingMessage): SessionUser {
  const user = getSessionUser(app, req);
  if (user === undefined) throw new HttpError(401, "unauthorized", "未登录或会话已失效");
  return user;
}

function requireAdminUser(app: AppDb, req: IncomingMessage): SessionUser {
  const user = requireSessionUser(app, req);
  if (user.role !== "admin") throw new HttpError(403, "forbidden", "需要管理员权限");
  return user;
}

/** 登出：删除服务端会话并下发过期 Cookie。 */
function logout(app: AppDb, req: IncomingMessage): HandlerResult {
  requireSessionUser(app, req);
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (token !== undefined) {
    runSql(app, "DELETE FROM sessions WHERE token_hash = ?", sha256Hex(token));
  }
  return { status: 200, body: { data: { ok: true } }, headers: { "set-cookie": clearSessionCookie() } };
}

/* ============================== 项目（目标模块 projects.mts） ============================== */

/** 项目列表：管理员看全部，普通用户只看已授权项目。 */
function listProjects(app: AppDb, user: SessionUser): HandlerResult {
  const rows =
    user.role === "admin"
      ? queryAll(app, "SELECT id, name FROM projects ORDER BY created_at, id")
      : queryAll(
          app,
          "SELECT p.id AS id, p.name AS name FROM projects p JOIN grants g ON g.project_id = p.id WHERE g.user_id = ? ORDER BY p.created_at, p.id",
          user.id,
        );
  return {
    status: 200,
    body: {
      data: rows.map((row) => ({ id: String(row.id), name: String(row.name) })),
    },
  };
}

/** 看板权限：项目不存在 404；普通用户未授权 403。 */
function assertBoardAccess(app: AppDb, user: SessionUser, projectId: string): void {
  const project = queryOne(app, "SELECT id FROM projects WHERE id = ?", projectId);
  if (project === undefined) throw new HttpError(404, "not_found", "项目不存在");
  if (user.role !== "admin") {
    const grant = queryOne(app, "SELECT user_id FROM grants WHERE user_id = ? AND project_id = ?", user.id, projectId);
    if (grant === undefined) throw new HttpError(403, "forbidden", "没有该项目权限");
  }
}

/* ============================== 事件（目标模块 events.mts） ============================== */

const EVENT_TYPES = new Set(["com.fxcode.spec.task", "com.fxcode.spec.step", "com.fxcode.spec.status"]);
/** payload 白名单：只保留这些键，其余丢弃。 */
const PAYLOAD_KEYS = ["feature", "acs", "ac", "verdict", "command", "phase", "actor", "summary", "roles"] as const;
const SOURCE_PATTERN = /^\/fxcode\/([^/\s]+)$/;
const AC_PATTERN = /^AC-\d+$/;

type ParsedEvent = {
  id: string;
  type: string;
  time: string;
  source: string;
  projectId: string;
  device: Record<string, string>;
  operator: string;
  payload: Record<string, unknown>;
  verdict: "pass" | "fail" | null;
  kind: "task" | "step" | "status";
  feature?: string;
  acs?: string[];
  ac?: string;
};

/** 事件上报令牌校验：Bearer 令牌常量时间比较；未配置令牌一律 401。 */
function assertReportToken(config: CenterConfig, req: IncomingMessage): void {
  const header = req.headers.authorization;
  const expected = config.reportToken;
  const given = typeof header === "string" && header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  if (typeof expected !== "string" || given === "" || !safeEqualHex(given, expected)) {
    throw new HttpError(401, "invalid_token", "上报令牌缺失或错误");
  }
}

function requirePlainObject(value: unknown, onFail: () => HttpError): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw onFail();
  return value as Record<string, unknown>;
}

function parseVerdict(value: unknown): "pass" | "fail" | null {
  if (typeof value === "string") {
    if (value === "pass") return "pass";
    if (value === "fail") return "fail";
  }
  return null;
}

/** 校验并归一单条事件；任何字段不合法抛 422。 */
function parseEvent(raw: unknown, index: number): ParsedEvent {
  const fail = (message: string): HttpError =>
    new HttpError(422, "invalid_request", `第 ${index + 1} 条事件不合法：${message}`);
  const event = requirePlainObject(raw, () => fail("事件必须是对象"));
  if (event.specversion !== "1.0") throw fail("specversion 必须是 \"1.0\"");
  if (event.specversion !== "1.0") throw fail("specversion 必须是 \"1.0\"");
  if (typeof event.id !== "string" || event.id === "") throw fail("id 必须是非空字符串");
  if (typeof event.type !== "string" || !EVENT_TYPES.has(event.type)) throw fail("type 不在支持范围");
  if (typeof event.time !== "string" || event.time === "" || Number.isNaN(Date.parse(event.time))) {
    throw fail("time 必须是合法时间字符串");
  }
  if (typeof event.source !== "string" || !SOURCE_PATTERN.test(event.source)) {
    throw fail("source 必须形如 /fxcode/<projectId>");
  }
  if (typeof event.operator !== "string" || event.operator === "") throw fail("operator 必须是非空字符串");
  const deviceRaw = requirePlainObject(event.device, () => fail("device 必须是对象"));
  const device: Record<string, string> = {};
  for (const [key, value] of Object.entries(deviceRaw)) {
    if (typeof value !== "string") throw fail("device 的值必须都是字符串");
    device[key] = value;
  }
  const payloadRaw = requirePlainObject(event.payload, () => fail("payload 必须是对象"));
  const rawVerdict = payloadRaw.verdict;
  const verdict = parseVerdict(rawVerdict);
  const payload: Record<string, unknown> = {};
  for (const key of PAYLOAD_KEYS) {
    if (key in payloadRaw) payload[key] = payloadRaw[key];
  }
  const sourceMatch = SOURCE_PATTERN.exec(String(event.source));
  if (sourceMatch === null) throw fail("source 必须形如 /fxcode/<projectId>");
  const projectId = sourceMatch[1];
  const base = {
    id: event.id,
    type: event.type,
    time: event.time,
    source: event.source,
    projectId,
    device,
    operator: event.operator,
    payload,
    verdict,
  };
  if (event.type === "com.fxcode.spec.task") {
    const feature = payload.feature;
    if (typeof feature !== "string" || feature === "") throw fail("task 事件 payload.feature 必须是非空字符串");
    const acs = payload.acs;
    if (!Array.isArray(acs) || acs.length === 0 || !acs.every((ac) => typeof ac === "string" && AC_PATTERN.test(ac))) {
      throw fail("task 事件 payload.acs 必须是非空的 AC 编号数组");
    }
    return { ...base, kind: "task", feature, acs: acs.map((ac) => String(ac)) };
  }
  if (event.type === "com.fxcode.spec.step") {
    const ac = payload.ac;
    if (typeof ac !== "string" || !AC_PATTERN.test(ac)) throw fail("step 事件 payload.ac 必须是 AC 编号");
    return { ...base, kind: "step", ac };
  }
  return { ...base, kind: "status" };
}

/** 事件入库：按 id 幂等；task 事件归纳出项目/模块/任务卡，step 事件归属到卡。 */
function ingestEvents(app: AppDb, config: CenterConfig, req: IncomingMessage, body: unknown): HandlerResult {
  assertReportToken(config, req);
  if (!Array.isArray(body)) throw new HttpError(422, "invalid_request", "事件批次必须是数组");
  if (body.length < 1 || body.length > 500) throw new HttpError(422, "invalid_request", "事件批次必须为 1-500 条");
  const parsed = body.map((item, index) => parseEvent(item, index));
  const duplicates = writeTx(app, () => {
    let skipped = 0;
    for (const event of parsed) {
      if (queryOne(app, "SELECT id FROM events WHERE id = ?", event.id) !== undefined) {
        skipped += 1;
        continue;
      }
      applyEvent(app, event);
    }
    return skipped;
  });
  return { status: 202, body: { data: { accepted: parsed.length - duplicates, duplicates } } };
}

function insertEvent(app: AppDb, event: ParsedEvent, taskId: string | null, acId: string | null): void {
  runSql(
    app,
    "INSERT INTO events (id, type, time, source, device_json, operator, payload_json, task_id, ac_id, verdict) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    event.id,
    event.type,
    event.time,
    event.source,
    JSON.stringify(event.device),
    event.operator,
    JSON.stringify(event.payload),
    taskId,
    acId,
    event.verdict,
  );
}

function applyEvent(app: AppDb, event: ParsedEvent): void {
  const now = nowIso();
  if (event.kind === "task") {
    const feature = event.feature as string;
    const acs = event.acs as string[];
    runSql(
      app,
      "INSERT INTO projects (id, name, created_at, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING",
      event.projectId,
      event.projectId,
      now,
      now,
    );
    const module = queryOne(app, "SELECT position FROM modules WHERE project_id = ? AND code = ?", event.projectId, feature);
    if (module === undefined) {
      const position = Number(
        queryOne(app, "SELECT COALESCE(MAX(position), 0) + 1 AS p FROM modules WHERE project_id = ?", event.projectId)?.p ?? 1,
      );
      runSql(
        app,
        "INSERT INTO modules (project_id, code, name, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        event.projectId,
        feature,
        feature,
        position,
        now,
        now,
      );
    }
    for (const acId of acs) {
      const cardId = `${event.projectId}:${feature}:${acId}`;
      if (queryOne(app, "SELECT id FROM task_cards WHERE id = ?", cardId) !== undefined) continue;
      const position = Number(
        queryOne(
          app,
          "SELECT COALESCE(MAX(position), 0) + 1 AS p FROM task_cards WHERE project_id = ? AND module_code = ?",
          event.projectId,
          feature,
        )?.p ?? 1,
      );
      runSql(
        app,
        "INSERT INTO task_cards (id, project_id, module_code, name, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        cardId,
        event.projectId,
        feature,
        acId,
        position,
        now,
        now,
      );
      runSql(app, "INSERT INTO task_ac (task_id, ac_id, position) VALUES (?, ?, 1)", cardId, acId);
    }
    insertEvent(app, event, null, null);
    return;
  }
  if (event.kind === "step") {
    const ac = event.ac as string;
    const cards = queryAll(
      app,
      "SELECT tc.id AS id FROM task_cards tc WHERE tc.project_id = ? AND EXISTS (SELECT 1 FROM task_ac ta WHERE ta.task_id = tc.id AND ta.ac_id = ?)",
      event.projectId,
      ac,
    );
    if (cards.length === 0) {
      throw new HttpError(422, "invalid_request", `事件 ${event.id} 的 AC 在项目 ${event.projectId} 中没有对应任务卡`);
    }
    if (cards.length > 1) {
      throw new HttpError(422, "invalid_request", `事件 ${event.id} 的 AC 在项目 ${event.projectId} 中匹配到多张任务卡`);
    }
    insertEvent(app, event, String(cards[0].id), ac);
    return;
  }
  insertEvent(app, event, null, null);
}

/* ============================== 看板（目标模块 board.mts） ============================== */

type CardView = {
  id: string;
  name: string;
  state: "passed" | "rework" | "active" | "not_started";
  progress: number | null;
  passed: number;
  rework: number;
  total: number;
  last_event_time: string | null;
};

/** 看板：state/progress/last_event_time 全部由服务端从事件计算。 */
function getBoard(app: AppDb, user: SessionUser, projectId: string): HandlerResult {
  assertBoardAccess(app, user, projectId);
  const modules = queryAll(app, "SELECT code, name FROM modules WHERE project_id = ? ORDER BY position, code", projectId);
  const cards = queryAll(app, "SELECT id, module_code, name FROM task_cards WHERE project_id = ? ORDER BY position, id", projectId);
  const acByCard = new Map<string, string>();
  for (const row of queryAll(app, "SELECT task_id, ac_id FROM task_ac")) {
    acByCard.set(String(row.task_id), String(row.ac_id));
  }
  const latestVerdict = new Map<string, "pass" | "fail">();
  for (const row of queryAll(
    app,
    "SELECT task_id, ac_id, verdict FROM events WHERE verdict IN ('pass', 'fail') AND task_id IS NOT NULL ORDER BY time, rowid",
  )) {
    latestVerdict.set(`${String(row.task_id)}\u0000${String(row.ac_id)}`, String(row.verdict) === "pass" ? "pass" : "fail");
  }
  const verdictCounts = new Map<string, { passed: number; rework: number }>();
  for (const row of queryAll(
    app,
    "SELECT task_id, verdict, COUNT(*) AS n FROM events WHERE verdict IN ('pass', 'fail') AND task_id IS NOT NULL GROUP BY task_id, verdict",
  )) {
    const key = String(row.task_id);
    const entry = verdictCounts.get(key) ?? { passed: 0, rework: 0 };
    if (String(row.verdict) === "pass") entry.passed = Number(row.n);
    else entry.rework = Number(row.n);
    verdictCounts.set(key, entry);
  }
  const lastEventTime = new Map<string, string>();
  for (const row of queryAll(
    app,
    "SELECT task_id, MAX(time) AS t FROM events WHERE task_id IS NOT NULL GROUP BY task_id",
  )) {
    lastEventTime.set(String(row.task_id), String(row.t));
  }
  const cardViews = new Map<string, CardView>();
  for (const card of cards) {
    const id = String(card.id);
    const acId = acByCard.get(id) ?? "";
    const latest = latestVerdict.get(`${id}\u0000${acId}`);
    const counts = verdictCounts.get(id) ?? { passed: 0, rework: 0 };
    const total = acByCard.has(id) ? 1 : 0;
    const hasVerdict = latest !== undefined;
    const progress = hasVerdict && total > 0 ? Math.round((counts.passed * 100) / total) : null;
    const state: CardView["state"] = !hasVerdict
      ? "not_started"
      : latest === "fail"
        ? "rework"
        : counts.passed >= total
          ? "passed"
          : "active";
    cardViews.set(id, {
      id,
      name: String(card.name),
      state,
      progress,
      passed: counts.passed,
      rework: counts.rework,
      total,
      last_event_time: lastEventTime.get(id) ?? null,
    });
  }
  const moduleViews = modules.map((module) => {
    const code = String(module.code);
    return {
      code,
      name: String(module.name),
      cards: cards
        .filter((card) => String(card.module_code) === code)
        .map((card) => cardViews.get(String(card.id)) as CardView),
    };
  });
  return {
    status: 200,
    body: { data: { project_id: projectId, board_time: nowIso(), modules: moduleViews } },
  };
}

/** 任务详情响应（api.md：GET /api/v1/projects/:project_id/tasks/:task_id/detail）。 */
type TaskDetail = {
  task_id: string;
  name: string;
  state: TaskDetailState;
  progress: number | null;
  acs: { ac_id: string; state: TaskDetailState; last_time: string | null }[];
  agents: string[];
  events: {
    id: string;
    time: string;
    operator: string;
    type: string;
    ac_id: string | null;
    verdict: "pass" | "fail" | null;
    summary: string;
  }[];
};

type TaskDetailState = "passed" | "rework" | "active" | "not_started";

/** 画布详情页数据：状态/进度沿用看板口径；agents 按首现升序排除 unknown；events 按 time 降序截断 200 条。 */
function getTaskDetail(app: AppDb, user: SessionUser, projectId: string, taskId: string): HandlerResult {
  // 权限与项目校验同看板：项目不存在 404；普通用户未授权 403。
  assertBoardAccess(app, user, projectId);
  // task_id 形如 "<projectId>:<feature>:<AC>"：前缀与项目不一致视为不存在（同 404，防跨项目枚举）。
  const card = queryOne(app, "SELECT id, name FROM task_cards WHERE project_id = ? AND id = ?", projectId, taskId);
  if (card === undefined) throw new HttpError(404, "not_found", "任务卡不存在");

  const acRows = queryAll(app, "SELECT ac_id FROM task_ac WHERE task_id = ? ORDER BY position, ac_id", taskId);
  const latestVerdict = new Map<string, "pass" | "fail">();
  const latestTime = new Map<string, string>();
  for (const row of queryAll(
    app,
    "SELECT ac_id, verdict, time FROM events WHERE task_id = ? AND verdict IN ('pass', 'fail') AND ac_id IS NOT NULL ORDER BY time, rowid",
    taskId,
  )) {
    const acId = String(row.ac_id);
    const verdict = String(row.verdict) === "pass" ? "pass" : "fail";
    latestVerdict.set(acId, verdict);
    latestTime.set(acId, String(row.time));
  }

  // progress 按验收条件粒度：已通过条件数 / 总条件数，钳在 0–100（api.md、spec 输入输出）。
  const total = acRows.length;
  const passedAcs = acRows.filter((row) => latestVerdict.get(String(row.ac_id)) === "pass").length;
  const hasAnyVerdict = latestVerdict.size > 0;
  const progress = hasAnyVerdict && total > 0 ? Math.round((passedAcs * 100) / total) : null;
  const latestOverall = total > 0 ? latestVerdict.get(String(acRows[0].ac_id)) : undefined;
  const state: TaskDetailState = !hasAnyVerdict
    ? "not_started"
    : latestOverall === "fail"
      ? "rework"
      : passedAcs >= total
        ? "passed"
        : "active";

  const acs = acRows.map((row) => {
    const acId = String(row.ac_id);
    const latest = latestVerdict.get(acId);
    const acState: TaskDetailState = latest === undefined
      ? "not_started"
      : latest === "fail"
        ? "rework"
        : "passed";
    return {
      ac_id: acId,
      state: acState,
      last_time: latestTime.get(acId) ?? null,
    };
  });

  // agents：排除 unknown，按该 operator 最早事件升序（Y-02）；time 并列时按插入序（rowid），与看板口径一致。
  const agents: string[] = [];
  const seenOperators = new Set<string>();
  for (const row of queryAll(
    app,
    "SELECT operator FROM events WHERE task_id = ? AND operator != 'unknown' ORDER BY time, rowid",
    taskId,
  )) {
    const operator = String(row.operator);
    if (!seenOperators.has(operator)) {
      seenOperators.add(operator);
      agents.push(operator);
    }
  }

  // events：按 time 降序，最多 200 条（Y-03/Z-03）；summary 取 payload.command，缺省回退事件类型。
  const eventRows = queryAll(
    app,
    "SELECT id, time, operator, type, ac_id, verdict, payload_json FROM events WHERE task_id = ? ORDER BY time DESC, rowid DESC LIMIT 200",
    taskId,
  );
  const events = eventRows.map((row) => {
    const payload = JSON.parse(String(row.payload_json ?? "{}")) as Record<string, unknown>;
    const command = payload.command;
    return {
      id: String(row.id),
      time: String(row.time),
      operator: String(row.operator),
      type: String(row.type),
      ac_id: row.ac_id === null ? null : String(row.ac_id),
      verdict: row.verdict === null ? null : String(row.verdict) === "pass" ? "pass" as const : "fail" as const,
      summary: typeof command === "string" && command !== "" ? command : String(row.type),
    };
  });

  const detail: TaskDetail = {
    task_id: String(card.id),
    name: String(card.name),
    state,
    progress,
    acs,
    agents,
    events,
  };
  return { status: 200, body: { data: detail } };
}

/* ============================== 管理（目标模块 admin.mts） ============================== */

function requireProject(app: AppDb, projectId: string): SqlRow {
  const project = queryOne(app, "SELECT id, updated_at FROM projects WHERE id = ?", projectId);
  if (project === undefined) throw new HttpError(404, "not_found", "项目不存在");
  return project;
}

/** 创建用户；成功写审计，重复账号 409 且不落任何写入。 */
function createUserHandler(app: AppDb, admin: SessionUser, body: unknown): HandlerResult {
  const input = requireObjectBody(body);
  const username = parseUsername(input.username);
  const password = parsePassword(input.password);
  const role = parseRole(input.role);
  return writeTx(app, () => {
    if (queryOne(app, "SELECT id FROM users WHERE username = ?", username) !== undefined) {
      throw new HttpError(409, "conflict", "账号已存在");
    }
    const user = insertUser(app, username, password, role);
    writeAudit(app, admin.username, "create_user", `user:${username}`, "created");
    return { status: 201, body: { data: { id: user.id, username: user.username, role: user.role } } };
  });
}

function listUsers(app: AppDb): HandlerResult {
  const rows = queryAll(app, "SELECT id, username, role FROM users ORDER BY id");
  return {
    status: 200,
    body: {
      data: rows.map((row) => ({ id: Number(row.id), username: String(row.username), role: String(row.role) })),
    },
  };
}

function getGrants(app: AppDb, projectId: string): HandlerResult {
  const project = requireProject(app, projectId);
  const rows = queryAll(app, "SELECT user_id FROM grants WHERE project_id = ? ORDER BY user_id", projectId);
  return {
    status: 200,
    body: {
      data: {
        project_id: projectId,
        user_ids: rows.map((row) => Number(row.user_id)),
        updated_at: String(project.updated_at),
      },
    },
  };
}

/**
 * 保存项目授权：user_ids 全量替换 + 乐观锁（expected_updated_at 对比项目 updated_at）。
 * expected 为空字符串且当前无授权行时允许直接写入；其余不一致返回 409。
 */
function putGrants(app: AppDb, admin: SessionUser, projectId: string, body: unknown): HandlerResult {
  const input = requireObjectBody(body);
  const rawIds = input.user_ids;
  if (!Array.isArray(rawIds) || !rawIds.every((id) => Number.isInteger(id) && (id as number) > 0)) {
    throw new HttpError(422, "invalid_request", "user_ids 必须是正整数数组");
  }
  const userIds = [...new Set(rawIds.map((id) => Number(id)))];
  const expected = input.expected_updated_at;
  if (typeof expected !== "string") throw new HttpError(422, "invalid_request", "缺少 expected_updated_at");
  return writeTx(app, () => {
    const project = requireProject(app, projectId);
    if (userIds.length > 0) {
      const placeholders = userIds.map(() => "?").join(", ");
      const found = Number(
        queryOne(app, `SELECT COUNT(*) AS n FROM users WHERE id IN (${placeholders})`, ...userIds)?.n ?? 0,
      );
      if (found !== userIds.length) throw new HttpError(422, "invalid_request", "user_ids 含不存在的用户");
    }
    const grantCount = Number(queryOne(app, "SELECT COUNT(*) AS n FROM grants WHERE project_id = ?", projectId)?.n ?? 0);
    const current = String(project.updated_at);
    if (!(expected === "" && grantCount === 0) && expected !== current) {
      throw new HttpError(409, "conflict", "数据已变更，请刷新后重试");
    }
    runSql(app, "DELETE FROM grants WHERE project_id = ?", projectId);
    const at = nowIso();
    for (const id of userIds) {
      runSql(app, "INSERT INTO grants (user_id, project_id) VALUES (?, ?)", id, projectId);
    }
    runSql(app, "UPDATE projects SET updated_at = ? WHERE id = ?", at, projectId);
    writeAudit(app, admin.username, "update_grants", `project:${projectId}`, `granted=${userIds.length}`);
    return { status: 200, body: { data: { project_id: projectId, granted: userIds.length } } };
  });
}

/* ============================== 组装与入口 ============================== */

export type CreateServerOptions = {
  dbPath: string;
  token?: string;
  cookieSecure?: boolean;
  log?: (line: string) => void;
};

function buildRoutes(app: AppDb, config: CenterConfig): Route[] {
  return [
    { method: "POST", pattern: "/api/v1/bootstrap/admin", handler: (ctx) => bootstrapAdmin(app, ctx.body) },
    { method: "POST", pattern: "/api/v1/events", handler: (ctx) => ingestEvents(app, config, ctx.req, ctx.body) },
    { method: "POST", pattern: "/api/v1/auth/login", handler: (ctx) => login(app, ctx.body, config.cookieSecure) },
    { method: "POST", pattern: "/api/v1/auth/logout", handler: (ctx) => logout(app, ctx.req) },
    {
      method: "GET",
      pattern: "/api/v1/projects",
      handler: (ctx) => listProjects(app, requireSessionUser(app, ctx.req)),
    },
    {
      method: "GET",
      pattern: "/api/v1/projects/:project_id/board",
      handler: (ctx) => getBoard(app, requireSessionUser(app, ctx.req), ctx.params.project_id),
    },
    {
      method: "GET",
      pattern: "/api/v1/projects/:project_id/tasks/:task_id/detail",
      handler: (ctx) => getTaskDetail(app, requireSessionUser(app, ctx.req), ctx.params.project_id, ctx.params.task_id),
    },
    {
      method: "POST",
      pattern: "/api/v1/admin/users",
      handler: (ctx) => createUserHandler(app, requireAdminUser(app, ctx.req), ctx.body),
    },
    {
      method: "GET",
      pattern: "/api/v1/admin/users",
      handler: (ctx) => {
        requireAdminUser(app, ctx.req);
        return listUsers(app);
      },
    },
    {
      method: "GET",
      pattern: "/api/v1/admin/projects/:project_id/grants",
      handler: (ctx) => {
        requireAdminUser(app, ctx.req);
        return getGrants(app, ctx.params.project_id);
      },
    },
    {
      method: "PUT",
      pattern: "/api/v1/admin/projects/:project_id/grants",
      handler: (ctx) => putGrants(app, requireAdminUser(app, ctx.req), ctx.params.project_id, ctx.body),
    },
  ];
}

/** 组装服务实例：返回未 listen 的 http.Server；server close 时一并关闭数据库。 */
export function createServer(options: CreateServerOptions): Server {
  const config: CenterConfig = {
    dbPath: options.dbPath,
    port: 0,
    host: "",
    reportToken: options.token,
    cookieSecure: options.cookieSecure ?? false,
  };
  const app = openDb(options.dbPath);
  const server = startHttpServer(buildRoutes(app, config), { log: options.log });
  server.on("close", () => closeDb(app));
  return server;
}

function runAsMain(): void {
  const config = loadConfig();
  const app = openDb(config.dbPath);
  const server = startHttpServer(buildRoutes(app, config), { log: (line) => console.log(line) });
  server.listen(config.port, config.host, () => {
    console.log(
      `center-server listening on ${config.host}:${config.port} db=${config.dbPath} token=${config.reportToken === undefined ? "not_configured" : "configured"}`,
    );
  });
  const shutdown = (signal: string) => {
    console.log(`received ${signal}, shutting down`);
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runAsMain();
}
