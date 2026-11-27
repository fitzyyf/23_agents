import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

// F-004 服务端验收测试（AC-001、AC-002、AC-003、AC-004、AC-005、AC-007、AC-008）。
// AC-006 与 AC-009 属界面行为，由 tests/ui.e2e.mjs 覆盖。
// 断言值来源：.fxcode/features/F-004-center-ui/spec.md（行为规则、异常边界、AC 场景）
// 与 api.md（接口契约）。表名与列名来源：model.md「数据库表」。
//
// 服务端接口契约（实现侧约定）：center-server/dist/index.mjs 导出
// createServer({ dbPath, token, cookieSecure })，返回 node:http 的 Server 实例。
// 测试用 server.listen(0) 取随机端口，通过 fetch 发真实 HTTP 请求，
// 每个测试用独立临时 SQLite 文件，结束时 server.close()。

const SERVER_ENTRY = new URL("../center-server/dist/index.mjs", import.meta.url);
const TOKEN = "test-center-token";
const ADMIN_PW = "center-admin-pass";
const USER_PW = "center-user-pass00";

function call(base, method, path, { body, token, cookie } = {}) {
    const headers = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (token !== undefined) headers.authorization = `Bearer ${token}`;
    if (cookie !== undefined) headers.cookie = cookie;
    return fetch(base + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

async function json(response) {
    return JSON.parse(await response.text());
}

function sessionCookie(response) {
    const [header] = response.headers.getSetCookie();
    assert.ok(header?.startsWith("center_session="), "登录响应未签发 center_session Cookie");
    return header.split(";")[0];
}

function envelope(overrides = {}) {
    return {
        specversion: "1.0",
        id: randomUUID(),
        type: "com.fxcode.spec.task",
        time: new Date().toISOString(),
        source: "/fxcode/fxcode-spec",
        device: { host: "test-host" },
        operator: "tester",
        payload: {},
        ...overrides,
    };
}

function taskPayload(feature, acs) {
    return { feature, acs };
}

function sendEvents(base, items, token = TOKEN) {
    return call(base, "POST", "/api/v1/events", { body: items, token });
}

function login(base, username, password) {
    return call(base, "POST", "/api/v1/auth/login", { body: { username, password } });
}

async function loginSession(base, username, password) {
    return sessionCookie(await login(base, username, password));
}

// 前置准备：创建首个管理员并登录，返回管理员会话 Cookie。
async function asAdmin(base) {
    await call(base, "POST", "/api/v1/bootstrap/admin", { body: { username: "admin", password: ADMIN_PW } });
    return loginSession(base, "admin", ADMIN_PW);
}

async function createUser(base, adminCookie, username, role) {
    return call(base, "POST", "/api/v1/admin/users", { body: { username, password: USER_PW, role }, cookie: adminCookie });
}

function getBoard(base, cookie, project, view) {
    const query = view === undefined ? "" : `?view=${view}`;
    return call(base, "GET", `/api/v1/projects/${project}/board${query}`, { cookie });
}

function rows(dbPath, sql) {
    const db = new DatabaseSync(dbPath);
    try {
        // node:sqlite 行对象原型为 null；assert/strict 的 deepEqual 比对原型，
        // 展开为普通对象后再比较（键值不变，仅规范化表示）。
        return db.prepare(sql).all().map((r) => ({ ...r }));
    } finally {
        db.close();
    }
}

function count(dbPath, table) {
    return rows(dbPath, `SELECT COUNT(*) AS n FROM ${table}`)[0].n;
}

function boardCards(data) {
    return new Map(data.modules.flatMap((module) => module.cards).map((card) => [card.id, card]));
}

// 启动真实服务端：独立临时 SQLite 文件，随机端口。
async function startCenter(t) {
    assert.ok(existsSync(SERVER_ENTRY),
        "缺少 center-server/dist/index.mjs（先构建 center-server）。当前失败属于执行错误，不是有效红");
    const { createServer } = await import(SERVER_ENTRY.href);
    const dir = mkdtempSync(join(tmpdir(), "center-server-test-"));
    const dbPath = join(dir, "center.db");
    const server = createServer({ dbPath, token: TOKEN, cookieSecure: false });
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => resolve());
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(() => resolve()));
        rmSync(dir, { recursive: true, force: true });
    });
    return { base, dbPath };
}

test("AC-001", async (t) => {
    const { base, dbPath } = await startCenter(t);

    // 假如 上报令牌与环境变量 FXCODE_CENTER_TOKEN 一致
    // 当 客户端提交一条 task 事件和一条 step 事件
    // 那么 接口返回 202，事件表新增两条记录（spec.md AC-001）
    const items = [
        envelope({ payload: taskPayload("F-004", ["AC-001"]) }),
        envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "pass" } }),
    ];
    const accepted = await sendEvents(base, items);
    assert.equal(accepted.status, 202);
    assert.deepEqual(await json(accepted), { data: { accepted: 2, duplicates: 0 } });
    assert.equal(count(dbPath, "events"), 2);

    // 并且 重复提交相同 id 时事件表记录数不变；返回 202 且 duplicates 计数正确（规则 3）
    const replay = await sendEvents(base, items);
    assert.equal(replay.status, 202);
    assert.deepEqual(await json(replay), { data: { accepted: 0, duplicates: 2 } });
    assert.equal(count(dbPath, "events"), 2);

    // 异常边界：上报令牌缺失或错误 → 401，不保存事件
    const noToken = await call(base, "POST", "/api/v1/events", { body: items });
    assert.equal(noToken.status, 401);
    const badToken = await sendEvents(base, items, "wrong-token");
    assert.equal(badToken.status, 401);
    assert.equal(count(dbPath, "events"), 2);

    // 异常边界：事件字段缺失 → 422，不保存事件（规则 2）
    const missingOperator = envelope();
    delete missingOperator.operator;
    assert.equal((await sendEvents(base, [missingOperator])).status, 422);
    const wrongType = envelope({ type: "com.fxcode.spec.unknown" });
    assert.equal((await sendEvents(base, [wrongType])).status, 422);

    // 异常边界：事件数组为空或超过 500 条 → 422
    assert.equal((await sendEvents(base, [])).status, 422);
    const tooMany = Array.from({ length: 501 }, () => envelope());
    assert.equal((await sendEvents(base, tooMany)).status, 422);

    assert.equal(count(dbPath, "events"), 2);
});

test("AC-002", async (t) => {
    const { base, dbPath } = await startCenter(t);

    // 假如 系统首次部署且用户表中没有管理员
    // 当 用户在页面提交管理员账号与口令
    // 那么 接口返回 201 并创建首个管理员；响应体不含口令或口令哈希（AC-002 场景一）
    const bootstrap = await call(base, "POST", "/api/v1/bootstrap/admin", { body: { username: "admin", password: ADMIN_PW } });
    assert.equal(bootstrap.status, 201);
    const bootData = (await json(bootstrap)).data;
    assert.deepEqual(Object.keys(bootData).sort(), ["id", "role", "username"]);
    assert.equal(bootData.role, "admin");
    assert.equal(bootData.username, "admin");
    assert.equal(count(dbPath, "users"), 1);

    // 再次初始化 → 409（api.md bootstrap 状态码）
    assert.equal((await call(base, "POST", "/api/v1/bootstrap/admin", { body: { username: "admin2", password: ADMIN_PW } })).status, 409);

    // 当 用户提交正确账号与口令
    // 那么 接口返回 200 并签发 HttpOnly Cookie；响应体不含口令或口令哈希（AC-002 场景二、规则 6）
    const okLogin = await login(base, "admin", ADMIN_PW);
    assert.equal(okLogin.status, 200);
    const okLoginText = await okLogin.text();
    assert.deepEqual(JSON.parse(okLoginText), { data: { username: "admin", role: "admin" } });
    assert.ok(!okLoginText.includes(ADMIN_PW), "登录响应不得包含口令");
    const [cookieHeader] = okLogin.headers.getSetCookie();
    assert.ok(cookieHeader.startsWith("center_session="), "Cookie 名必须是 center_session");
    assert.ok(cookieHeader.includes("HttpOnly"), "Cookie 必须为 HttpOnly");
    assert.ok(cookieHeader.includes("SameSite=Lax"), "Cookie 必须为 SameSite=Lax");
    assert.ok(cookieHeader.includes("Path=/"), "Cookie Path 必须为 /");
    assert.ok(cookieHeader.includes("Max-Age=86400"), "Cookie Max-Age 必须为 86400");
    const session = sessionCookie(okLogin);

    // 口令错误 → 401，响应体固定 invalid_credentials（AC-002 场景三、规则 5）
    const wrongPw = await login(base, "admin", "totally-wrong-pass");
    assert.equal(wrongPw.status, 401);
    assert.deepEqual(await json(wrongPw), { error: "invalid_credentials" });

    // 账号不存在与口令错误返回同一响应体（规则 5）
    const noUser = await login(base, "ghost", "totally-wrong-pass");
    assert.equal(noUser.status, 401);
    assert.deepEqual(await json(noUser), { error: "invalid_credentials" });

    // 异常边界：登录字段缺失或长度越界 → 422
    assert.equal((await call(base, "POST", "/api/v1/auth/login", { body: { username: "admin" } })).status, 422);
    assert.equal((await login(base, "admin", "short")).status, 422);

    // 规则 6：登出使会话失效；api.md logout 清除 Cookie Max-Age=0
    const logout = await call(base, "POST", "/api/v1/auth/logout", { cookie: session });
    assert.equal(logout.status, 200);
    assert.ok(logout.headers.getSetCookie().some((c) => c.includes("center_session=") && c.includes("Max-Age=0")),
        "登出响应必须清除 center_session Cookie");
    assert.equal((await call(base, "GET", "/api/v1/projects", { cookie: session })).status, 401);

    // 连续失败 5 次后锁定，之后返回 429（规则 5）。此前已有 1 次失败记录（wrongPw），
    // 这里再失败 4 次凑满 5 次，第 5 次失败之后锁定，下一次返回 429。
    const lockBatch = [];
    for (let i = 0; i < 4; i += 1) {
        lockBatch.push(await login(base, "admin", "totally-wrong-pass"));
    }
    assert.deepEqual(lockBatch.map((r) => r.status), [401, 401, 401, 401]);
    assert.equal((await login(base, "admin", "totally-wrong-pass")).status, 429);
});

test("AC-003", async (t) => {
    const { base, dbPath } = await startCenter(t);
    const admin = await asAdmin(base);

    // 前置：事件归纳出两个项目（项目只能来自上报事件，见 D-004-02）
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-004", ["AC-001"]) })])).status, 202);
    assert.equal((await sendEvents(base, [envelope({ source: "/fxcode/sdpp-app", payload: taskPayload("F-100", ["AC-001"]) })])).status, 202);

    // 假如 用户 dev002 只授权项目 fxcode-spec
    const dev002 = await createUser(base, admin, "dev002", "user");
    assert.equal(dev002.status, 201);
    const devId = (await json(dev002)).data.id;
    const grantsNow = await json(await call(base, "GET", "/api/v1/admin/projects/fxcode-spec/grants", { cookie: admin }));
    const grantPut = await call(base, "PUT", "/api/v1/admin/projects/fxcode-spec/grants", {
        cookie: admin,
        body: { user_ids: [devId], expected_updated_at: grantsNow.data.updated_at },
    });
    assert.equal(grantPut.status, 200);

    // 当 dev002 请求项目列表
    // 那么 项目列表只含 fxcode-spec（AC-003 场景一、规则 7）
    const devCookie = await loginSession(base, "dev002", USER_PW);
    const devList = await call(base, "GET", "/api/v1/projects", { cookie: devCookie });
    assert.equal(devList.status, 200);
    // projects.name 取 projects.id（model.md 派生值规则；api.md 示例 2026-11-21 定案）
    assert.deepEqual(await json(devList), { data: [{ id: "fxcode-spec", name: "fxcode-spec" }] });

    // 当 dev002 请求 sdpp-app 看板
    // 那么 返回 403（规则 8）
    assert.equal((await getBoard(base, devCookie, "sdpp-app")).status, 403);
    assert.equal((await getBoard(base, devCookie, "fxcode-spec")).status, 200);

    // 当 admin 请求项目列表
    // 那么 返回全部项目（AC-003 场景二）
    const adminList = await call(base, "GET", "/api/v1/projects", { cookie: admin });
    assert.deepEqual((await json(adminList)).data.map((p) => p.id).sort(), ["fxcode-spec", "sdpp-app"]);

    // 异常边界：未登录访问看板接口 → 401
    assert.equal((await call(base, "GET", "/api/v1/projects")).status, 401);
    assert.equal((await getBoard(base, undefined, "fxcode-spec")).status, 401);

    // 异常边界：看板项目不存在 → 404
    assert.equal((await getBoard(base, admin, "no-such-project")).status, 404);

    assert.equal(count(dbPath, "projects"), 2);
});

test("AC-004", async (t) => {
    const { base, dbPath } = await startCenter(t);
    const admin = await asAdmin(base);

    // 假如 上报令牌有效
    // 当 客户端提交 task 事件，source=/fxcode/fxcode-spec，payload 含 feature=F-004 与 acs=[AC-001, AC-002]
    // 那么 接口返回 202（AC-004 场景一、规则 11）
    const task = envelope({ payload: taskPayload("F-004", ["AC-001", "AC-002"]) });
    const accepted = await sendEvents(base, [task]);
    assert.equal(accepted.status, 202);
    assert.deepEqual(await json(accepted), { data: { accepted: 1, duplicates: 0 } });

    // 并且 系统查找或创建项目 fxcode-spec 与模块 (fxcode-spec, F-004)
    assert.deepEqual(rows(dbPath, "SELECT id FROM projects").map((r) => r.id), ["fxcode-spec"]);
    assert.deepEqual(rows(dbPath, "SELECT project_id, code, name FROM modules"),
        [{ project_id: "fxcode-spec", code: "F-004", name: "F-004" }]);

    // 并且 系统创建两张任务卡：fxcode-spec:F-004:AC-001 与 fxcode-spec:F-004:AC-002
    // 并且 每张任务卡关联一条同名验收条件（model.md：task_ac 每张卡恰好一行）
    assert.deepEqual(rows(dbPath, "SELECT id FROM task_cards ORDER BY id").map((r) => r.id),
        ["fxcode-spec:F-004:AC-001", "fxcode-spec:F-004:AC-002"]);
    assert.deepEqual(rows(dbPath, "SELECT task_id, ac_id FROM task_ac ORDER BY task_id"), [
        { task_id: "fxcode-spec:F-004:AC-001", ac_id: "AC-001" },
        { task_id: "fxcode-spec:F-004:AC-002", ac_id: "AC-002" },
    ]);

    // model.md：task 事件的 task_id、ac_id 为 NULL
    assert.deepEqual(rows(dbPath, "SELECT task_id, ac_id FROM events"), [{ task_id: null, ac_id: null }]);

    // 假如 两张任务卡已存在
    // 当 客户端提交 step 事件，source=/fxcode/fxcode-spec，payload 含 ac=AC-001 与 verdict=pass
    // 那么 接口返回 202，只有任务卡 fxcode-spec:F-004:AC-001 的最新结论变为 pass（AC-004 场景二）
    const step = envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "pass" } });
    assert.equal((await sendEvents(base, [step])).status, 202);
    assert.deepEqual(rows(dbPath, "SELECT task_id, ac_id, verdict FROM events WHERE type = 'com.fxcode.spec.step'"),
        [{ task_id: "fxcode-spec:F-004:AC-001", ac_id: "AC-001", verdict: "pass" }]);
    const board = (await json(await getBoard(base, admin, "fxcode-spec"))).data;
    const states = Object.fromEntries([...boardCards(board)].map(([id, card]) => [id, card.state]));
    assert.deepEqual(states, {
        "fxcode-spec:F-004:AC-001": "passed",
        "fxcode-spec:F-004:AC-002": "not_started",
    });

    // AC-004 场景三：普通用户（无上报令牌）提交同一事件 → 401，任务卡表行数不变
    const cardsBefore = count(dbPath, "task_cards");
    const eventsBefore = count(dbPath, "events");
    const dev002Res = await createUser(base, admin, "dev002", "user");
    assert.equal(dev002Res.status, 201);
    const devCookie = await loginSession(base, "dev002", USER_PW);
    assert.equal((await call(base, "POST", "/api/v1/events", { body: [envelope({ payload: taskPayload("F-006", ["AC-009"]) })], cookie: devCookie })).status, 401);
    assert.equal(count(dbPath, "task_cards"), cardsBefore);

    // 异常边界：step 事件没有对应的任务卡 → 422；事务回滚，不写事件
    const orphan = envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-999", verdict: "pass" } });
    assert.equal((await sendEvents(base, [orphan])).status, 422);
    assert.equal(count(dbPath, "events"), eventsBefore);

    // 异常边界：同名 AC 匹配多张卡 → 422（规则 11、model.md）
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-005", ["AC-001"]) })])).status, 202);
    const ambiguous = envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "fail" } });
    assert.equal((await sendEvents(base, [ambiguous])).status, 422);
    assert.equal(count(dbPath, "events"), eventsBefore + 1);
    assert.equal(count(dbPath, "task_cards"), cardsBefore + 1);
});

test("AC-005", async (t) => {
    const { base, dbPath } = await startCenter(t);
    const admin = await asAdmin(base);

    // 前置：三张卡分别收到 pass、无结论、fail
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-003", ["AC-001"]) })])).status, 202);
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-004", ["AC-002"]) })])).status, 202);
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-005", ["AC-003"]) })])).status, 202);
    assert.equal((await sendEvents(base, [envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "pass" } })])).status, 202);
    assert.equal((await sendEvents(base, [envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-003", verdict: "fail" } })])).status, 202);

    // 当 用户打开画布视图（看板接口）
    // 那么 服务端计算 state 与 progress（规则 9、10；AC-005 场景一）
    const board = (await json(await getBoard(base, admin, "fxcode-spec"))).data;
    assert.equal(typeof board.board_time, "string");
    assert.equal(board.project_id, "fxcode-spec");
    const cards = boardCards(board);

    const passedCard = cards.get("fxcode-spec:F-003:AC-001");
    assert.equal(passedCard.state, "passed");
    assert.equal(passedCard.progress, 100);
    assert.deepEqual(
        { passed: passedCard.passed, rework: passedCard.rework, total: passedCard.total },
        { passed: 1, rework: 0, total: 1 },
    );
    assert.equal(typeof passedCard.last_event_time, "string");

    // AC-005 场景二：无结论任务卡 → 「未开始」和「—」；progress 为 null（api.md）
    const untouched = cards.get("fxcode-spec:F-004:AC-002");
    assert.equal(untouched.state, "not_started");
    assert.equal(untouched.progress, null);
    assert.deepEqual(
        { passed: untouched.passed, rework: untouched.rework, total: untouched.total },
        { passed: 0, rework: 0, total: 1 },
    );

    // model.md 状态表：任一最新 verdict=fail → 返工，进度 0%
    const reworkCard = cards.get("fxcode-spec:F-005:AC-003");
    assert.equal(reworkCard.state, "rework");
    assert.equal(reworkCard.progress, 0);

    // api.md：canvas 与 list 两种视图返回同一份 JSON，不增删字段
    const canvas = (await json(await getBoard(base, admin, "fxcode-spec", "canvas"))).data;
    const list = (await json(await getBoard(base, admin, "fxcode-spec", "list"))).data;
    // board_time 为服务端按请求计算、不落库（api.md「不落库」），两次独立请求跨毫秒时必然不同；
    // 视图同一性比较排除该字段，两侧另断言 board_time 为字符串。其余字段全量比对。
    assert.equal(typeof canvas.board_time, "string");
    assert.equal(typeof list.board_time, "string");
    assert.deepEqual(
        { ...canvas, board_time: null },
        { ...list, board_time: null },
    );

    assert.equal(count(dbPath, "task_cards"), 3);
});

test("AC-007", async (t) => {
    const { base } = await startCenter(t);

    // 上报 payload 携带源码类与敏感类标记，看板与管理接口不得回显（规则 13）
    const markerPayload = {
        feature: "F-007",
        acs: ["AC-001"],
        command: "SECRET-COMMAND-MARKER",
        summary: "SOURCE-DIFF-MARKER",
    };
    const secrets = [TOKEN, ADMIN_PW, USER_PW, "SECRET-COMMAND-MARKER", "SOURCE-DIFF-MARKER", "LEAK-HOST-MARKER"];

    const boot = await call(base, "POST", "/api/v1/bootstrap/admin", { body: { username: "admin", password: ADMIN_PW } });
    const bootText = await boot.text();
    const loginRes = await call(base, "POST", "/api/v1/auth/login", { body: { username: "admin", password: ADMIN_PW } });
    const loginText = await loginRes.text();
    const admin = sessionCookie(loginRes);
    assert.equal((await sendEvents(base, [envelope({ payload: markerPayload, device: { host: "LEAK-HOST-MARKER" } })])).status, 202);
    const sentText = await (await sendEvents(base, [envelope({ id: randomUUID(), payload: markerPayload })])).text();
    const createdText = await (await createUser(base, admin, "dev007", "user")).text();
    const projectsText = await (await call(base, "GET", "/api/v1/projects", { cookie: admin })).text();
    const boardText = await (await getBoard(base, admin, "fxcode-spec")).text();
    const usersText = await (await call(base, "GET", "/api/v1/admin/users", { cookie: admin })).text();
    const grantsText = await (await call(base, "GET", "/api/v1/admin/projects/fxcode-spec/grants", { cookie: admin })).text();

    // 那么 页面源码与可见文本不含源码、diff、文件内容、口令或密钥（服务端响应字段白名单）
    const bodies = { bootText, loginText, sentText, createdText, projectsText, boardText, usersText, grantsText };
    for (const [label, text] of Object.entries(bodies)) {
        for (const secret of secrets) {
            assert.ok(!text.includes(secret), `${label} 泄露敏感内容 ${secret}`);
        }
    }

    // 服务端返回字段白名单（api.md 各接口响应结果、CardView 字段）
    assert.deepEqual(Object.keys(JSON.parse(bootText).data).sort(), ["id", "role", "username"]);
    assert.deepEqual(Object.keys(JSON.parse(loginText).data).sort(), ["role", "username"]);
    assert.deepEqual(Object.keys(JSON.parse(sentText).data).sort(), ["accepted", "duplicates"]);
    assert.deepEqual(Object.keys(JSON.parse(createdText).data).sort(), ["id", "role", "username"]);
    assert.deepEqual(Object.keys(JSON.parse(projectsText).data[0]).sort(), ["id", "name"]);
    const boardData = JSON.parse(boardText).data;
    assert.deepEqual(Object.keys(boardData).sort(), ["board_time", "modules", "project_id"]);
    assert.deepEqual(Object.keys(boardData.modules[0]).sort(), ["cards", "code", "name"]);
    assert.deepEqual(Object.keys(boardData.modules[0].cards[0]).sort(),
        ["id", "last_event_time", "name", "passed", "progress", "rework", "state", "total"]);
    assert.deepEqual(Object.keys(JSON.parse(usersText).data[0]).sort(), ["id", "role", "username"]);
    assert.deepEqual(Object.keys(JSON.parse(grantsText).data).sort(), ["project_id", "updated_at", "user_ids"]);
});

test("AC-008", async (t) => {
    const { base, dbPath } = await startCenter(t);
    const admin = await asAdmin(base);

    // 前置：项目与既有用户 dev002（审计基线从维护操作起算）
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-004", ["AC-001"]) })])).status, 202);
    const dev002Res = await createUser(base, admin, "dev002", "user");
    assert.equal(dev002Res.status, 201);
    const dev002 = (await json(dev002Res)).data.id;
    const usersBase = count(dbPath, "users");
    const auditBase = count(dbPath, "audit");

    // 假如 管理员会话有效
    // 当 管理员提交新用户账号、口令与角色
    // 那么 接口返回 201，用户表新增一行，审计表新增一行，响应不含口令、盐或哈希（AC-008 场景一）
    const createRes = await createUser(base, admin, "dev003", "user");
    assert.equal(createRes.status, 201);
    const createText = await createRes.text();
    assert.ok(!createText.includes(USER_PW), "创建用户响应不得包含口令");
    const dev003Data = JSON.parse(createText).data;
    assert.deepEqual(Object.keys(dev003Data).sort(), ["id", "role", "username"]);
    assert.equal(dev003Data.username, "dev003");
    assert.equal(dev003Data.role, "user");
    assert.equal(count(dbPath, "users"), usersBase + 1);
    assert.equal(count(dbPath, "audit"), auditBase + 1);

    // 异常边界：账号已存在 → 409；失败回滚不写审计
    assert.equal((await createUser(base, admin, "dev003", "user")).status, 409);
    assert.equal(count(dbPath, "users"), usersBase + 1);
    assert.equal(count(dbPath, "audit"), auditBase + 1);

    // 假如 项目 fxcode-spec 存在且 expected_updated_at 与落库值一致
    // 当 管理员提交 user_ids=[dev002]
    // 那么 接口返回 200，该项目授权行被替换，审计表新增一行（AC-008 场景二）
    const grantsGet = (path) => call(base, "GET", path, { cookie: admin });
    const grantsPut = (project, body) => call(base, "PUT", `/api/v1/admin/projects/${project}/grants`, { cookie: admin, body });
    const grants0 = await json(await grantsGet("/api/v1/admin/projects/fxcode-spec/grants"));
    assert.deepEqual(Object.keys(grants0.data).sort(), ["project_id", "updated_at", "user_ids"]);
    const put1 = await grantsPut("fxcode-spec", { user_ids: [dev002], expected_updated_at: grants0.data.updated_at });
    assert.equal(put1.status, 200);
    assert.deepEqual(await json(put1), { data: { project_id: "fxcode-spec", granted: 1 } });
    assert.deepEqual(rows(dbPath, "SELECT user_id FROM grants WHERE project_id = 'fxcode-spec'").map((r) => r.user_id), [dev002]);
    assert.equal(count(dbPath, "audit"), auditBase + 2);

    // 授权为替换语义：再次提交 [dev002, dev003] 后恰为两行（规则 12、api.md 授权范围）
    const grants1 = await json(await grantsGet("/api/v1/admin/projects/fxcode-spec/grants"));
    const put2 = await grantsPut("fxcode-spec", { user_ids: [dev002, dev003Data.id], expected_updated_at: grants1.data.updated_at });
    assert.equal(put2.status, 200);
    assert.deepEqual(await json(put2), { data: { project_id: "fxcode-spec", granted: 2 } });
    const grantRows = rows(dbPath, "SELECT user_id FROM grants WHERE project_id = 'fxcode-spec'").map((r) => r.user_id).sort((a, b) => a - b);
    assert.deepEqual(grantRows, [dev002, dev003Data.id]);
    assert.equal(count(dbPath, "audit"), auditBase + 3);

    // 异常边界：并发版本过旧 → 409，不写授权与审计
    const stale = await grantsPut("fxcode-spec", { user_ids: [dev002], expected_updated_at: grants0.data.updated_at });
    assert.equal(stale.status, 409);
    assert.equal(count(dbPath, "grants"), 2);
    assert.equal(count(dbPath, "audit"), auditBase + 3);

    // 异常边界：授权 user_ids 含不存在的用户 → 422；不写授权与审计（AC-008 场景四）
    const grants2 = await json(await grantsGet("/api/v1/admin/projects/fxcode-spec/grants"));
    const ghostUser = await grantsPut("fxcode-spec", { user_ids: [999999], expected_updated_at: grants2.data.updated_at });
    assert.equal(ghostUser.status, 422);
    assert.equal(count(dbPath, "grants"), 2);
    assert.equal(count(dbPath, "audit"), auditBase + 3);

    // 异常边界：user_ids 不是数组 → 422；expected_updated_at 未传 → 422
    const notArray = await grantsPut("fxcode-spec", { user_ids: dev002, expected_updated_at: grants2.data.updated_at });
    assert.equal(notArray.status, 422);
    const noVersion = await call(base, "PUT", "/api/v1/admin/projects/fxcode-spec/grants", {
        cookie: admin,
        body: { user_ids: [dev002] },
    });
    assert.equal(noVersion.status, 422);

    // 异常边界：授权项目不存在 → 404
    assert.equal((await grantsPut("no-such-project", { user_ids: [], expected_updated_at: grants2.data.updated_at })).status, 404);

    // 规则 12：审计记录不写口令明文
    const auditDetails = rows(dbPath, "SELECT detail_json FROM audit").map((r) => r.detail_json).join("\n");
    assert.ok(!auditDetails.includes(USER_PW), "审计记录不得包含口令明文");
    assert.equal(count(dbPath, "audit"), auditBase + 3);

    // AC-008 场景三：普通用户维护 → 403，用户表与授权表行数不变
    const devCookie = await loginSession(base, "dev002", USER_PW);
    const usersBefore = count(dbPath, "users");
    const auditBefore = count(dbPath, "audit");
    const devCreate = await call(base, "POST", "/api/v1/admin/users", {
        body: { username: "dev009", password: USER_PW, role: "user" },
        cookie: devCookie,
    });
    assert.equal(devCreate.status, 403);
    const devGrant = await call(base, "PUT", "/api/v1/admin/projects/fxcode-spec/grants", {
        body: { user_ids: [], expected_updated_at: grants2.data.updated_at },
        cookie: devCookie,
    });
    assert.equal(devGrant.status, 403);
    assert.equal((await call(base, "GET", "/api/v1/admin/users", { cookie: devCookie })).status, 403);
    assert.equal(count(dbPath, "users"), usersBefore);
    assert.equal(count(dbPath, "audit"), auditBefore);

    // api.md：无有效会话调用管理接口 → 401
    const anonCreate = await call(base, "POST", "/api/v1/admin/users", { body: { username: "dev010", password: USER_PW, role: "user" } });
    assert.equal(anonCreate.status, 401);
});

/* ============================== F-006 中心监听任务画布 ============================== */

// F-006 服务端验收测试。断言值来源：.fxcode/features/F-006-center-canvas/spec.md（AC-001…AC-005 场景、
// 行为规则、异常边界）与 api.md（任务详情接口契约）、review-design.md（Y-01 跨项目 404、Y-02 首现升序）。
// 红绿机制：F006_FOCUS 指定单个 AC 注册用例跑红证据；全量运行不设该变量
// （与 tests/harness.test.mjs 的 F005_FOCUS 同机制）。
const f006Focus = process.env.F006_FOCUS ?? "";

function f006Test(ac, body) {
    if (!f006Focus || f006Focus === ac) test(`F-006-${ac}`, body);
}

function getDetail(base, cookie, project, task) {
    return call(base, "GET", `/api/v1/projects/${project}/tasks/${task}/detail`, { cookie });
}

/** F-006 各用例前置：独立临时库 + 管理员会话。 */
async function f006Setup(t) {
    const { base, dbPath } = await startCenter(t);
    const admin = await asAdmin(base);
    return { base, dbPath, admin };
}

/** 全量替换项目授权（语义同 F-008 用例内的 grantsGet/grantsPut）。 */
async function grantProjectTo(base, admin, project, userIds) {
    const grantsNow = await json(await call(base, "GET", `/api/v1/admin/projects/${project}/grants`, { cookie: admin }));
    const put = await call(base, "PUT", `/api/v1/admin/projects/${project}/grants`, {
        cookie: admin,
        body: { user_ids: userIds, expected_updated_at: grantsNow.data.updated_at },
    });
    assert.equal(put.status, 200);
}

f006Test("AC-001", async (t) => {
    const { base, admin } = await f006Setup(t);

    // 假如 项目 fxcode-spec 有模块 F-003 与任务卡 fxcode-spec:F-003:AC-001、AC-002（AC-001 场景一）
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-003", ["AC-001", "AC-002"]) })])).status, 202);

    // 那么 树数据来自既有 /board：模块与卡两级齐备，响应结构不变（spec 规则 1、Q-03 定案）
    const board = (await json(await getBoard(base, admin, "fxcode-spec"))).data;
    assert.deepEqual(Object.keys(board).sort(), ["board_time", "modules", "project_id"]);
    assert.equal(board.project_id, "fxcode-spec");
    assert.equal(board.modules.length, 1);
    assert.equal(board.modules[0].code, "F-003");
    assert.deepEqual(board.modules[0].cards.map((card) => card.id).sort(),
        ["fxcode-spec:F-003:AC-001", "fxcode-spec:F-003:AC-002"]);
    assert.deepEqual(Object.keys(board.modules[0].cards[0]).sort(),
        ["id", "last_event_time", "name", "passed", "progress", "rework", "state", "total"]);
    // 卡带状态字段，树的状态图标（✓ ● ! ○）由它映射（spec 规则 13）
    assert.deepEqual(board.modules[0].cards.map((card) => card.state), ["not_started", "not_started"]);

    // 场景二：点树中另一张卡 = 前端按卡 id 请求详情；每张卡的详情均可访问
    for (const card of board.modules[0].cards) {
        const detail = await getDetail(base, admin, "fxcode-spec", card.id);
        assert.equal(detail.status, 200, card.id);
        assert.equal((await json(detail)).data.task_id, card.id);
    }
});

f006Test("AC-002", async (t) => {
    const { base, admin } = await f006Setup(t);

    // 假如 任务卡 fxcode-spec:F-003:AC-001 有一条 verdict=pass 的 step 事件，操作者为 前端开发-001（AC-002 场景一）
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-003", ["AC-001"]) })])).status, 202);
    const t1 = "2026-11-22T09:00:01.000Z";
    assert.equal((await sendEvents(base, [
        envelope({
            id: "f006-step-1",
            operator: "前端开发-001",
            type: "com.fxcode.spec.step",
            time: t1,
            payload: { ac: "AC-001", verdict: "pass", command: "green AC-001" },
        }),
    ])).status, 202);

    // 当 已授权用户请求任务详情
    // 那么 接口返回 200，字段齐全（api.md 响应结果、design.md TaskDetail）
    const detail = await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-001");
    assert.equal(detail.status, 200);
    const data = (await json(detail)).data;
    assert.deepEqual(Object.keys(data).sort(), ["acs", "agents", "events", "name", "progress", "state", "task_id"]);
    assert.equal(data.task_id, "fxcode-spec:F-003:AC-001");
    assert.equal(data.name, "AC-001");
    assert.equal(data.state, "passed");
    assert.equal(data.progress, 100);
    assert.deepEqual(data.acs, [{ ac_id: "AC-001", state: "passed", last_time: t1 }]);
    assert.deepEqual(data.agents, ["前端开发-001"]);
    assert.equal(data.events.length, 1);
    assert.deepEqual(Object.keys(data.events[0]).sort(), ["ac_id", "id", "operator", "summary", "time", "type", "verdict"]);
    assert.equal(data.events[0].id, "f006-step-1");
    assert.equal(data.events[0].time, t1);
    assert.equal(data.events[0].operator, "前端开发-001");
    assert.equal(data.events[0].type, "com.fxcode.spec.step");
    assert.equal(data.events[0].ac_id, "AC-001");
    assert.equal(data.events[0].verdict, "pass");
    assert.equal(data.events[0].summary, "green AC-001"); // summary 取 payload.command（api.md）

    // 场景二：操作者 unknown 的事件 → agents 排除 unknown（AC-002 场景二）；events 保留该事件
    const t2 = "2026-11-22T09:00:02.000Z";
    assert.equal((await sendEvents(base, [
        envelope({ id: "f006-step-2", operator: "unknown", type: "com.fxcode.spec.step", time: t2, payload: { ac: "AC-001", verdict: "fail", command: "red AC-001" } }),
    ])).status, 202);
    // 补一条无 command 的事件：summary 回退为事件类型（api.md summary 规则）；前端开发-002 首现晚于 前端开发-001
    const t3 = "2026-11-22T09:00:03.000Z";
    assert.equal((await sendEvents(base, [
        envelope({ id: "f006-step-3", operator: "前端开发-002", type: "com.fxcode.spec.step", time: t3, payload: { ac: "AC-001", verdict: "pass" } }),
    ])).status, 202);
    const data2 = (await json(await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-001"))).data;
    // agents 按操作者首次出现时间升序（Q-05、Y-02）：前端开发-001 首现 t1、前端开发-002 首现 t3
    assert.deepEqual(data2.agents, ["前端开发-001", "前端开发-002"]);
    // events 按 time 降序；最新结论 pass → state=passed、progress=100（spec 输入输出：0–100）
    assert.deepEqual(data2.events.map((event) => event.time), [t3, t2, t1]);
    assert.equal(data2.state, "passed");
    assert.equal(data2.progress, 100);
    assert.deepEqual(data2.acs, [{ ac_id: "AC-001", state: "passed", last_time: t3 }]);
    const byId = new Map(data2.events.map((event) => [event.id, event]));
    assert.equal(byId.get("f006-step-2").operator, "unknown");
    assert.equal(byId.get("f006-step-3").summary, "com.fxcode.spec.step");

    // 场景三：201 条事件 → events 只含最新 200 条，按 time 降序（AC-002 场景三）
    const batch = Array.from({ length: 201 }, (_, index) =>
        envelope({
            id: `f006-bulk-${String(index).padStart(3, "0")}`,
            operator: "前端开发-001",
            type: "com.fxcode.spec.step",
            time: new Date(Date.parse("2026-11-22T10:00:00.000Z") + index * 1000).toISOString(),
            payload: { ac: "AC-001", verdict: "pass" },
        }));
    assert.equal((await sendEvents(base, batch)).status, 202);
    const data3 = (await json(await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-001"))).data;
    assert.equal(data3.events.length, 200);
    // 最早一条（f006-bulk-000）被截断；progress 仍为 0–100，不随事件条数膨胀
    assert.equal(data3.events.some((event) => event.id === "f006-bulk-000"), false);
    const times3 = data3.events.map((event) => event.time);
    assert.deepEqual(times3, [...times3].sort().reverse());
    assert.equal(data3.state, "passed");
    assert.equal(data3.progress, 100);
});

f006Test("AC-003", async (t) => {
    const { base, admin } = await f006Setup(t);

    // 前置：两个项目各有任务卡；dev002 只授权 fxcode-spec
    assert.equal((await sendEvents(base, [
        envelope({ payload: taskPayload("F-003", ["AC-001"]) }),
        envelope({ source: "/fxcode/sdpp-app", payload: taskPayload("F-100", ["AC-001"]) }),
    ])).status, 202);
    const dev002Res = await createUser(base, admin, "dev002", "user");
    assert.equal(dev002Res.status, 201);
    const devId = (await json(dev002Res)).data.id;
    await grantProjectTo(base, admin, "fxcode-spec", [devId]);
    const devCookie = await loginSession(base, "dev002", USER_PW);

    // 场景一：未登录 → 401（spec 规则 2）
    assert.equal((await getDetail(base, undefined, "fxcode-spec", "fxcode-spec:F-003:AC-001")).status, 401);

    // 场景二：未授权项目 → 403（AC-003 场景二）
    assert.equal((await getDetail(base, devCookie, "sdpp-app", "sdpp-app:F-100:AC-001")).status, 403);

    // 场景三：任务卡不存在 → 404（AC-003 场景三）
    assert.equal((await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-999")).status, 404);

    // Y-01：task_id 前缀与 project_id 不一致 → 与不存在同样 404，不区分原因（防跨项目枚举）
    assert.equal((await getDetail(base, admin, "sdpp-app", "fxcode-spec:F-003:AC-001")).status, 404);

    // 项目不存在 → 404（api.md 状态码）
    assert.equal((await getDetail(base, admin, "no-such-project", "no-such-project:F-100:AC-001")).status, 404);

    // 对照：已授权用户访问已授权项目的卡 → 200
    assert.equal((await getDetail(base, devCookie, "fxcode-spec", "fxcode-spec:F-003:AC-001")).status, 200);
    assert.equal((await getDetail(base, admin, "sdpp-app", "sdpp-app:F-100:AC-001")).status, 200);
});

f006Test("AC-004", async (t) => {
    const { base, admin } = await f006Setup(t);

    // 假如 卡 fxcode-spec:F-003:AC-001 有验收条件、参与 Agent 与关联事件；AC-002 无事件（AC-004 场景一）
    assert.equal((await sendEvents(base, [envelope({ payload: taskPayload("F-003", ["AC-001", "AC-002"]) })])).status, 202);
    assert.equal((await sendEvents(base, [
        envelope({ id: "f006-ev-1", operator: "前端开发-001", type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "pass", command: "green AC-001" } }),
        envelope({ id: "f006-ev-2", operator: "代码评审-001", type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "pass" } }),
    ])).status, 202);

    // 画布四类节点的数据全部来自详情响应（spec 规则 7）：任务卡、acs、agents、events 三组节点数据齐备
    const detail = await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-001");
    assert.equal(detail.status, 200);
    const data = (await json(detail)).data;
    assert.equal(data.task_id, "fxcode-spec:F-003:AC-001");
    assert.equal(data.name, "AC-001");
    assert.equal(data.state, "passed");
    assert.equal(data.progress, 100);
    // 验收条件节点：每条带 ac_id，供事件连线到对应验收条件节点
    assert.deepEqual(data.acs.map((ac) => ac.ac_id), ["AC-001"]);
    // 参与 Agent 节点：两个操作者按首现升序
    assert.deepEqual(data.agents, ["前端开发-001", "代码评审-001"]);
    // 事件节点：每条带 ac_id 与 verdict，供连线与配色
    assert.deepEqual(data.events.map((event) => [event.ac_id, event.verdict]),
        [["AC-001", "pass"], ["AC-001", "pass"]]);

    // 场景四：无事件任务卡 → agents/events 为空数组；acs 仍有值（画布只有任务卡与验收条件节点）
    const empty = (await json(await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-002"))).data;
    assert.deepEqual(empty.agents, []);
    assert.deepEqual(empty.events, []);
    assert.deepEqual(empty.acs, [{ ac_id: "AC-002", state: "not_started", last_time: null }]);
    assert.equal(empty.progress, null);
    assert.equal(empty.state, "not_started");
});

f006Test("AC-005", async (t) => {
    const { base, dbPath, admin } = await f006Setup(t);

    // 假如 卡 fxcode-spec:F-003:AC-001 已通过；卡 fxcode-spec:F-004:AC-002 无结论；dev002 未授权 sdpp-app
    assert.equal((await sendEvents(base, [
        envelope({ payload: taskPayload("F-003", ["AC-001"]) }),
        envelope({ payload: taskPayload("F-004", ["AC-002"]) }),
        envelope({ source: "/fxcode/sdpp-app", payload: taskPayload("F-100", ["AC-001"]) }),
    ])).status, 202);
    assert.equal((await sendEvents(base, [envelope({ type: "com.fxcode.spec.step", payload: { ac: "AC-001", verdict: "pass" } })])).status, 202);
    const dev002Res = await createUser(base, admin, "dev002", "user");
    assert.equal(dev002Res.status, 201);
    const devCookie = await loginSession(base, "dev002", USER_PW);

    const before = (await json(await getBoard(base, admin, "fxcode-spec"))).data;

    // 场景一：平移缩放只改浏览器视角——详情查询只读，服务端数据与看板口径不变（AC-005 场景一）
    for (let i = 0; i < 3; i += 1) {
        assert.equal((await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-001")).status, 200);
    }

    // 场景四的四态状态码基础：前端按状态码映射三栏状态（200/401/403/404）
    assert.equal((await getDetail(base, undefined, "fxcode-spec", "fxcode-spec:F-003:AC-001")).status, 401);
    assert.equal((await getDetail(base, devCookie, "sdpp-app", "sdpp-app:F-100:AC-001")).status, 403);
    assert.equal((await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-003:AC-999")).status, 404);

    // 异常边界：无结论卡 progress=null（页面显示「—」）、state=not_started
    const untouched = (await json(await getDetail(base, admin, "fxcode-spec", "fxcode-spec:F-004:AC-002"))).data;
    assert.equal(untouched.progress, null);
    assert.equal(untouched.state, "not_started");

    // 详情查询不产生任何写入
    const after = (await json(await getBoard(base, admin, "fxcode-spec"))).data;
    assert.deepEqual({ ...before, board_time: null }, { ...after, board_time: null });
    assert.equal(count(dbPath, "events"), 4);
    assert.equal(count(dbPath, "task_cards"), 3);
});
