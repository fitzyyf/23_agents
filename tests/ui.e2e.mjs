import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import test from "node:test";

// F-004 界面端到端测试（AC-005、AC-006、AC-007、AC-008 的界面侧断言）。
// 断言值来源：.fxcode/features/F-004-center-ui/spec.md（行为规则 15–17、异常边界、
// AC-005–AC-008 场景、界面约束的 data-testid 清单）与 design.md（组件职责、四态表、
// testid 映射、第 7 节测试方案）、api.md 与 F-006 api.md（接口契约）。
//
// 机制（design.md 7 测试方案）：
// - 服务端：测试进程内 import center-server/dist/index.mjs 的 createServer，
//   临时 SQLite + 随机端口 + 测试令牌；事件种子一律通过 POST /api/v1/events 真实接口注入；
//   登录用真实接口换取会话 Cookie 罐，页面代码零演示数据。
// - 页面：jsdom 加载 center-web/dist 构建产物（Vite 打包脚本在 jsdom 内执行）；
//   window.fetch 由 Cookie 罐包装（jsdom 不自动管理 Cookie），并支持按用例替换
//   看板接口响应以模拟四态（延迟、空数组、500、403）。
// - 断言只读 DOM 文本与结构（data-testid 与 spec 界面约束清单一致），不读组件内部状态。
//   呈现钩子（design.md 第 9 节，与 spec「界面约束」2026-11-29 第四次修订逐字一致）：
//   根元素默认 html[data-theme="dark"]；看板列容器带 data-column（CardState 枚举值）；
//   四态容器带 data-state（loading|empty|error|forbidden）；详情抽屉带 data-drawer（open|closed）；
//   管理员视图带 data-panel="admin"。辅助 DOM 约定：卡名 .task-card__name；
//   列计数 .board__colcount；进度条填充 .task-card__barfill；
//   管理员表单输入 id：admin-username / admin-password / admin-role。
// - 红绿机制（2026-11-29 修卡定案）：UI_FOCUS=AC-005|AC-006|AC-007|AC-008 时只注册
//   对应用例，注册名分别为 AC-005 / AC-006 / ui-AC-007 / ui-AC-008（带 ui- 前缀的
//   用例与服务端文件的同名用例避让）；未设置 UI_FOCUS 时只注册 AC-006
//   （服务端文件没有 AC-006 用例，p7 合并运行由此补位且不产生重复用例 id）。

const TOKEN = "test-center-token";
const ADMIN_PW = "center-admin-pass";
const USER_PW = "center-user-pass00";
const SERVER_ENTRY = new URL("../center-server/dist/index.mjs", import.meta.url);
const WEB_DIST = new URL("../center-web/dist/", import.meta.url);

const requireFromWeb = createRequire(new URL("../center-web/package.json", import.meta.url));
const { JSDOM } = requireFromWeb("jsdom");

const CASE_NAME = { "AC-005": "AC-005", "AC-006": "AC-006", "AC-007": "ui-AC-007", "AC-008": "ui-AC-008" };
const uiFocus = process.env.UI_FOCUS ?? "";

/** 聚焦运行只注册对应用例；未聚焦（p7 合并运行）只注册 AC-006 补位。 */
function uiTest(ac, body) {
    if (uiFocus) {
        if (uiFocus === ac) test(CASE_NAME[ac], body);
    }
    else if (ac === "AC-006") {
        test("AC-006", body);
    }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, { timeout = 4000, step = 25, message = "等待页面条件超时" } = {}) {
    const start = Date.now();
    for (;;) {
        let ok = false;
        try {
            ok = await fn();
        }
        catch {
            ok = false;
        }
        if (ok)
            return;
        if (Date.now() - start > timeout)
            assert.ok(false, message);
        await sleep(step);
    }
}

const q = (doc, testid) => doc.querySelector(`[data-testid="${testid}"]`);
const textOf = (el) => (el ? el.textContent : "");
const boardCol = (doc, state) => doc.querySelector(`[data-testid="board-view"] [data-column="${state}"]`);

function setInput(doc, id, value) {
    const el = doc.getElementById(id);
    assert.ok(el, `页面缺少输入框 ${id}`);
    const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLInputElement.prototype, "value").set;
    setter.call(el, value);
    el.dispatchEvent(new doc.defaultView.Event("input", { bubbles: true }));
}

function setSelect(doc, id, value) {
    const el = doc.getElementById(id);
    assert.ok(el, `页面缺少选择框 ${id}`);
    const setter = Object.getOwnPropertyDescriptor(doc.defaultView.HTMLSelectElement.prototype, "value").set;
    setter.call(el, value);
    el.dispatchEvent(new doc.defaultView.Event("change", { bubbles: true }));
}

// ============================== 服务端与接口种子 ==============================

async function startCenter(t) {
    if (!existsSync(SERVER_ENTRY))
        throw new Error("缺少 center-server/dist/index.mjs（先构建 center-server）");
    const { createServer } = await import(SERVER_ENTRY.href);
    const dir = mkdtempSync(join(tmpdir(), "center-ui-e2e-"));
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

function call(base, method, path, { body, token, cookie } = {}) {
    const headers = {};
    if (body !== undefined)
        headers["content-type"] = "application/json";
    if (token !== undefined)
        headers.authorization = `Bearer ${token}`;
    if (cookie !== undefined)
        headers.cookie = cookie;
    return fetch(base + path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

async function json(response) {
    return JSON.parse(await response.text());
}

function envelope(overrides = {}) {
    return {
        specversion: "1.0",
        id: randomUUID(),
        type: "com.fxcode.spec.task",
        time: new Date().toISOString(),
        source: "/fxcode/fxcode-spec",
        device: { host: "ui-e2e-host" },
        operator: "tester",
        payload: {},
        ...overrides,
    };
}

async function sendTask(base, feature, acs, { device, extraPayload } = {}) {
    const payload = { feature, acs, ...(extraPayload ?? {}) };
    const res = await call(base, "POST", "/api/v1/events", {
        body: [envelope({ payload, ...(device ? { device } : {}) })],
        token: TOKEN,
    });
    assert.equal(res.status, 202, `task 事件注入失败（${feature} ${acs.join("/")}）`);
}

async function sendStep(base, ac, verdict, { operator = "前端开发-001", command } = {}) {
    const payload = { ac, verdict, ...(command ? { command } : {}) };
    const res = await call(base, "POST", "/api/v1/events", {
        body: [envelope({ type: "com.fxcode.spec.step", operator, payload })],
        token: TOKEN,
    });
    assert.equal(res.status, 202, `step 事件注入失败（${ac} ${verdict}）`);
}

async function loginSession(base, username, password) {
    const res = await call(base, "POST", "/api/v1/auth/login", { body: { username, password } });
    assert.equal(res.status, 200, `${username} 登录失败`);
    return res.headers.getSetCookie()[0].split(";")[0];
}

async function asAdmin(base) {
    const boot = await call(base, "POST", "/api/v1/bootstrap/admin", { body: { username: "admin", password: ADMIN_PW } });
    assert.ok([201, 409].includes(boot.status), `管理员初始化失败（${boot.status}）`);
    return loginSession(base, "admin", ADMIN_PW);
}

async function createUser(base, admin, username, role = "user") {
    return call(base, "POST", "/api/v1/admin/users", { body: { username, password: USER_PW, role }, cookie: admin });
}

async function grantProject(base, admin, project, userIds) {
    const now = await json(await call(base, "GET", `/api/v1/admin/projects/${project}/grants`, { cookie: admin }));
    const put = await call(base, "PUT", `/api/v1/admin/projects/${project}/grants`, {
        cookie: admin,
        body: { user_ids: userIds, expected_updated_at: now.data.updated_at },
    });
    assert.equal(put.status, 200, `预置授权失败（${project}）`);
}

// ============================== jsdom 页面装载 ==============================

function readBundle() {
    if (!existsSync(WEB_DIST))
        throw new Error("缺少 center-web/dist（先构建 center-web）");
    const htmlPath = new URL("index.html", WEB_DIST);
    if (!existsSync(htmlPath))
        throw new Error("构建产物缺少 index.html");
    const html = readFileSync(htmlPath, "utf8");
    const src = html.match(/<script[^>]*src="([^"]+)"/u)?.[1];
    if (!src)
        throw new Error("构建产物 index.html 缺少脚本引用");
    const bundlePath = new URL(`.${src}`, WEB_DIST);
    if (!existsSync(bundlePath))
        throw new Error("构建产物缺少打包脚本");
    return {
        html: html.replace(/<script[^>]*><\/script>/u, ""),
        bundle: readFileSync(bundlePath, "utf8"),
    };
}

/** 打开页面：Cookie 罐包装 fetch；overrides 按 URL 匹配替换看板接口响应（AC-006 四态模拟）。 */
function openApp(t, base, { cookie, overrides = [] } = {}) {
    const { html, bundle } = readBundle();
    const jar = { cookie };
    const window = new JSDOM(html, {
        url: `${base}/`,
        runScripts: "dangerously",
        pretendToBeVisual: true,
        beforeParse(win) {
            const nativeFetch = globalThis.fetch;
            win.fetch = async (input, init = {}) => {
                const url = new URL(typeof input === "string" ? input : input.url, base).href;
                const headers = new Headers(init.headers ?? {});
                if (jar.cookie)
                    headers.set("cookie", jar.cookie);
                const override = overrides.find((entry) => entry.match(url));
                const res = override
                    ? await Promise.resolve().then(override.respond)
                    : await nativeFetch(url, { ...init, headers });
                const setCookies = res.headers.getSetCookie?.() ?? [];
                if (setCookies.length > 0) {
                    const cookiePart = setCookies[0].split(";")[0];
                    if (cookiePart === "center_session=" || setCookies[0].includes("Max-Age=0"))
                        jar.cookie = undefined;
                    else
                        jar.cookie = cookiePart;
                }
                return res;
            };
            // 刷新间隔从常量读取以便测试覆写（design.md 7.7），用例不依赖长睡眠
            win.__CENTER_REFRESH_MS__ = 250;
        },
    }).window;
    window.eval(bundle);
    t.after(() => {
        try {
            window.close();
        }
        catch {
            /* 已关闭 */
        }
    });
    return window;
}

const jsonResponse = (payload, status) => new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
});
const boardOk = (data) => jsonResponse({ data }, 200);
const boardError = (status) => jsonResponse({ error: status === 403 ? "forbidden" : "internal_error" }, status);
const emptyBoard = () => ({ project_id: "fxcode-spec", board_time: new Date().toISOString(), modules: [] });
const syntheticCard = (id, name, state, progress) => ({
    id,
    name,
    state,
    progress,
    passed: progress === null ? 0 : 1,
    rework: 0,
    total: 1,
    last_event_time: new Date().toISOString(),
});

/** AC-007：扫描页面可见文本与源码，断言不含源码、diff、口令、密钥与演示内容（规则 13）。 */
function scanPage(window, where) {
    const secrets = [TOKEN, ADMIN_PW, USER_PW, "SOURCE-DIFF-MARKER", "KEY-MARKER", "LEAK-HOST-MARKER",
        "演示项目", "示例模块", "sample-project", "demo-task"];
    const words = ["源码", "密钥", "演示", "diff"];
    for (const marker of [...secrets, ...words]) {
        assert.ok(!window.document.body.textContent.includes(marker), `${where} 可见文本出现受限内容 ${marker}`);
        assert.ok(!window.document.documentElement.outerHTML.includes(marker), `${where} 页面源码出现受限内容 ${marker}`);
    }
}

/* ============================== AC-005 看板视图展示进度 ============================== */

uiTest("AC-005", async (t) => {
    const { base } = await startCenter(t);
    const admin = await asAdmin(base);

    // 假如 项目 fxcode-spec 有已通过（F-003:AC-001，操作者 前端开发-001）与无结论（F-004:AC-002）两张卡
    await sendTask(base, "F-003", ["AC-001"]);
    await sendTask(base, "F-004", ["AC-002"]);
    await sendStep(base, "AC-001", "pass", { operator: "前端开发-001", command: "green AC-001" });

    // 当 用户打开看板视图
    const window = openApp(t, base, { cookie: admin });
    const doc = () => window.document;
    await waitFor(() => q(doc(), "stats-strip") && q(doc(), "board-view"), { message: "看板视图未就绪" });

    // 呈现钩子：根元素默认主题 dark（spec「界面约束」第四次修订）
    assert.equal(doc().documentElement.getAttribute("data-theme"), "dark", "根元素默认主题应为 dark");

    // 那么 统计条展示任务卡总数、各状态计数与总进度（界面约束）
    const stats = textOf(q(doc(), "stats-strip"));
    assert.match(stats, /任务卡\s*2/, "统计条缺少任务卡总数 2");
    assert.match(stats, /未开始\s*1/, "统计条缺少未开始计数 1");
    assert.match(stats, /进行中\s*0/, "统计条缺少进行中计数 0");
    assert.match(stats, /返工\s*0/, "统计条缺少返工计数 0");
    assert.match(stats, /通过\s*1/, "统计条缺少通过计数 1");
    assert.match(stats, /总进度\s*50%/, "统计条缺少总进度 50%");

    // 那么 看板按状态分四列，列序固定、列头带计数（行为规则 15）
    for (const state of ["not_started", "active", "rework", "passed"])
        assert.ok(boardCol(doc(), state), `看板缺少 ${state} 列`);
    assert.equal(textOf(boardCol(doc(), "passed")?.querySelector(".board__colcount")), "1", "通过列计数应为 1");
    assert.equal(textOf(boardCol(doc(), "not_started")?.querySelector(".board__colcount")), "1", "未开始列计数应为 1");
    assert.equal(textOf(boardCol(doc(), "active")?.querySelector(".board__colcount")), "0", "进行中列计数应为 0");
    assert.equal(textOf(boardCol(doc(), "rework")?.querySelector(".board__colcount")), "0", "返工列计数应为 0");

    // 那么 已通过卡显示图标 ✓、文字「通过」与进度「100%」（AC-005 场景一）
    const cardOf = (col) => col?.querySelector('[data-testid="task-card"]');
    const passedCard = cardOf(boardCol(doc(), "passed"));
    assert.ok(passedCard, "通过列缺少任务卡");
    assert.match(textOf(passedCard.querySelector(".task-card__name")), /AC-001/, "卡片缺少任务卡名 AC-001");
    assert.ok(textOf(passedCard).includes("✓"), "卡片缺少通过图标 ✓");
    assert.ok(textOf(passedCard).includes("通过"), "卡片缺少状态文字「通过」");
    assert.ok(textOf(passedCard).includes("100%"), "卡片缺少进度 100%");
    assert.ok(textOf(passedCard).includes("F-003"), "卡片缺少模块名 F-003");
    const fill = passedCard.querySelector(".task-card__barfill");
    assert.ok(fill, "卡片缺少进度条填充");
    assert.equal(fill.style.width, "100%", "通过卡进度条填充宽度应为 100%");

    // 卡片参与 Agent 与最近事件时间来自详情接口，异步到达
    await waitFor(() => cardOf(boardCol(doc(), "passed"))?.textContent.includes("前端开发-001"),
        { message: "卡片缺少参与 Agent 前端开发-001" });
    assert.match(textOf(cardOf(boardCol(doc(), "passed"))), /\d{2}:\d{2}:\d{2}/, "卡片缺少最近事件时间");

    // 那么 无结论卡显示「未开始」和「—」（AC-005 场景二）
    const notStartedCard = cardOf(boardCol(doc(), "not_started"));
    assert.ok(notStartedCard, "未开始列缺少任务卡");
    assert.match(textOf(notStartedCard.querySelector(".task-card__name")), /AC-002/, "未开始卡名称应为 AC-002");
    assert.ok(textOf(notStartedCard).includes("○"), "卡片缺少未开始图标 ○");
    assert.ok(textOf(notStartedCard).includes("未开始"), "卡片缺少状态文字「未开始」");
    assert.ok(textOf(notStartedCard).includes("—"), "无结论卡进度应显示「—」");
    assert.ok(!textOf(notStartedCard).includes("%"), "无结论卡不应显示百分比");
    const notStartedFill = notStartedCard.querySelector(".task-card__barfill");
    assert.ok(!notStartedFill || notStartedFill.style.width === "0%", "无结论卡进度条应无填充");

    // 顶栏提供手动刷新与更新时间（行为规则 16）
    const topbar = doc().querySelector(".topbar");
    assert.ok(topbar, "缺少顶栏");
    assert.match(textOf(topbar), /更新\s*\d{2}:\d{2}:\d{2}/, "顶栏缺少更新时间");
    assert.ok([...topbar.querySelectorAll("button")].some((b) => textOf(b) === "刷新"), "顶栏缺少手动刷新按钮");
});

/* ============================== AC-006 界面四态 ============================== */

uiTest("AC-006", async (t) => {
    const { base } = await startCenter(t);
    const admin = await asAdmin(base);

    /* 前置：注入 task 事件建立项目 fxcode-spec（项目只能来自上报事件）。
       2026-11-29 测试缺陷修正：初版用例未建项目，看板接口从未被调用，
       场景一的加载占位前提不存在、场景二/四空洞通过（缺陷证据见任务报告）。 */
    await sendTask(base, "F-009", ["AC-001"]);

    // 场景一：数据加载中——看板接口尚未返回时显示加载占位，不显示任务卡（AC-006 场景一）
    {
        const holds = [];
        const overrides = [{
            match: (url) => url.endsWith("/board"),
            respond: () => new Promise((resolve) => holds.push(resolve)),
        }];
        const window = openApp(t, base, { cookie: admin, overrides });
        const doc = () => window.document;
        await waitFor(() => q(doc(), "state-loading"), { message: "加载占位未出现" });
        assert.equal(q(doc(), "state-loading")?.getAttribute("data-state"), "loading", "加载容器应带 data-state=loading");
        assert.equal(q(doc(), "task-card"), null, "加载中不应显示任务卡");
        assert.equal(q(doc(), "stats-strip"), null, "加载中不应显示统计条");
        holds.splice(0).forEach((resolve) => resolve(boardOk({
            project_id: "fxcode-spec",
            board_time: new Date().toISOString(),
            modules: [{
                code: "F-009",
                name: "F-009",
                cards: [syntheticCard("fxcode-spec:F-009:AC-001", "AC-001", "passed", 100)],
            }],
        })));
        await waitFor(() => q(doc(), "stats-strip"), { message: "接口返回后未进入就绪态" });
        assert.ok(q(doc(), "task-card"), "接口返回后应显示任务卡");
        window.close();
    }

    // 场景二：项目无任务卡——看板接口返回空数组时显示「暂无任务卡」（AC-006 场景二）
    {
        const overrides = [{ match: (url) => url.endsWith("/board"), respond: () => boardOk(emptyBoard()) }];
        const window = openApp(t, base, { cookie: admin, overrides });
        const doc = () => window.document;
        await waitFor(() => q(doc(), "state-empty"), { message: "空态容器未出现" });
        assert.equal(q(doc(), "state-empty")?.getAttribute("data-state"), "empty", "空态容器应带 data-state=empty");
        assert.match(textOf(q(doc(), "state-empty")), /暂无任务卡/, "空态文案应为「暂无任务卡」");
        assert.equal(q(doc(), "task-card"), null, "空态不应显示任务卡");
        assert.equal(q(doc(), "state-empty").querySelector("button"), null, "空态不应有按钮");
        window.close();
    }

    // 前置：真实看板有一张卡，供场景三重试恢复后对照
    await sendTask(base, "F-007", ["AC-001"]);

    // 场景三：接口失败——显示「加载失败」和「点击重试」，重试恢复（AC-006 场景三、异常边界）
    {
        const overrides = [{ match: (url) => url.endsWith("/board"), respond: () => boardError(500) }];
        const window = openApp(t, base, { cookie: admin, overrides });
        const doc = () => window.document;
        await waitFor(() => q(doc(), "state-error"), { message: "失败态容器未出现" });
        assert.equal(q(doc(), "state-error")?.getAttribute("data-state"), "error", "失败容器应带 data-state=error");
        const stateEl = q(doc(), "state-error");
        assert.match(textOf(stateEl), /加载失败/, "失败态文案应为「加载失败」");
        const retry = [...stateEl.querySelectorAll("button")].find((b) => textOf(b) === "点击重试");
        assert.ok(retry, "失败态缺少「点击重试」按钮");
        overrides.length = 0; // 撤下故障注入
        retry.click();
        await waitFor(() => q(doc(), "board-view"), { message: "点击重试后看板未恢复" });
        assert.ok(q(doc(), "task-card"), "重试后应显示任务卡");
        window.close();
    }

    // 场景四：无权限——看板接口返回 403 时显示「无访问权限」（AC-006 场景四、规则 8）
    {
        const overrides = [{ match: (url) => url.endsWith("/board"), respond: () => boardError(403) }];
        const window = openApp(t, base, { cookie: admin, overrides });
        const doc = () => window.document;
        await waitFor(() => q(doc(), "state-forbidden"), { message: "无权限容器未出现" });
        assert.equal(q(doc(), "state-forbidden")?.getAttribute("data-state"), "forbidden", "无权限容器应带 data-state=forbidden");
        assert.match(textOf(q(doc(), "state-forbidden")), /无访问权限/, "无权限文案应为「无访问权限」");
        assert.equal(q(doc(), "task-card"), null, "无权限态不应显示任务卡");
        assert.equal(q(doc(), "state-forbidden").querySelector("button"), null, "无权限态不应有按钮");
        window.close();
    }
});

/* ============================== AC-007 内容边界 ============================== */

uiTest("AC-007", async (t) => {
    const { base } = await startCenter(t);
    const admin = await asAdmin(base);

    // 假如 事件载荷携带敏感与受限内容标记（服务端白名单剥离，界面不得回显）；dev007 只授权 fxcode-spec
    await sendTask(base, "F-003", ["AC-001", "AC-002"], {
        device: { host: "LEAK-HOST-MARKER" },
        extraPayload: { diff: "SOURCE-DIFF-MARKER", secret: "KEY-MARKER" },
    });
    await sendStep(base, "AC-001", "pass", { operator: "前端开发-001", command: "green AC-001" });
    const devRes = await createUser(base, admin, "dev007", "user");
    assert.equal(devRes.status, 201);
    const devId = (await json(devRes)).data.id;
    await grantProject(base, admin, "fxcode-spec", [devId]);
    const devCookie = await loginSession(base, "dev007", USER_PW);

    // 当 管理员打开看板
    const window = openApp(t, base, { cookie: admin });
    const doc = () => window.document;
    await waitFor(() => q(doc(), "board-view"), { message: "看板未就绪" });
    await waitFor(() => doc().querySelectorAll('[data-testid="task-card"]').length === 2,
        { message: "任务卡数量与接口不一致" });

    // 那么 界面渲染与接口一致，无内置演示任务卡（界面约束：数据全部来自接口）
    const board = (await json(await call(base, "GET", "/api/v1/projects/fxcode-spec/board", { cookie: admin }))).data;
    const apiNames = board.modules.flatMap((m) => m.cards).map((c) => c.name).sort();
    const uiNames = [...doc().querySelectorAll('[data-testid="task-card"] .task-card__name')].map(textOf).sort();
    assert.deepEqual(uiNames, apiNames, "看板渲染了接口之外的任务卡");
    scanPage(window, "看板");

    // 列表视图：六列齐全，内容同样受限
    [...doc().querySelectorAll("button")].find((b) => textOf(b) === "列表").click();
    await waitFor(() => q(doc(), "list-view"), { message: "列表视图未打开" });
    const listText = textOf(q(doc(), "list-view"));
    for (const column of ["编号", "名称", "模块", "状态", "进度", "最近事件"])
        assert.ok(listText.includes(column), `列表视图缺少 ${column} 列`);
    scanPage(window, "列表");

    // 详情抽屉：验收条件、参与 Agent 与关联事情来自详情接口
    const row = [...doc().querySelectorAll('[data-testid="list-view"] tr')].find((r) => textOf(r).includes("AC-001"));
    assert.ok(row, "列表缺少 AC-001 行");
    row.click();
    await waitFor(() => q(doc(), "detail-drawer"), { message: "详情抽屉未打开" });
    assert.equal(q(doc(), "detail-drawer")?.getAttribute("data-drawer"), "open", "打开的抽屉应带 data-drawer=open");
    await waitFor(() => textOf(q(doc(), "detail-drawer")).includes("前端开发-001"), { message: "抽屉缺少参与 Agent" });
    const drawerText = textOf(q(doc(), "detail-drawer"));
    for (const section of ["验收条件", "参与 Agent", "关联事情"])
        assert.ok(drawerText.includes(section), `抽屉缺少 ${section} 区块`);
    assert.ok(drawerText.includes("green AC-001"), "抽屉缺少关联事情摘要");
    scanPage(window, "详情");

    // Esc 收起抽屉（界面约束：Esc 或关闭按钮收起）；呈现钩子随开关切换 open|closed
    doc().dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await waitFor(() => q(doc(), "detail-drawer")?.getAttribute("data-drawer") === "closed",
        { message: "Esc 未将抽屉切换为 data-drawer=closed" });

    // 管理员页：内容同样受限
    [...doc().querySelectorAll("button")].find((b) => textOf(b) === "管理员").click();
    await waitFor(() => q(doc(), "admin-view"), { message: "管理员页未打开" });
    assert.equal(q(doc(), "admin-view")?.getAttribute("data-panel"), "admin", "管理员视图应带 data-panel=admin");
    assert.ok(textOf(q(doc(), "admin-view")).includes("dev007"), "管理员页用户清单缺少 dev007");
    scanPage(window, "管理员页");

    // 当 普通用户打开看板
    const devWindow = openApp(t, base, { cookie: devCookie });
    const devDoc = () => devWindow.document;
    await waitFor(() => q(devDoc(), "board-view"), { message: "普通用户看板未就绪" });
    // 那么 管理员页对普通用户隐藏（界面约束：普通用户看不到入口）
    assert.equal([...devDoc().querySelectorAll("button")].find((b) => textOf(b) === "管理员"), undefined,
        "普通用户不应看到管理员入口");
    assert.equal(q(devDoc(), "admin-view"), null, "普通用户不应渲染管理员页");
    scanPage(devWindow, "普通用户看板");
});

/* ============================== AC-008 管理员维护与审计 ============================== */

uiTest("AC-008", async (t) => {
    const { base, dbPath } = await startCenter(t);
    const admin = await asAdmin(base);

    // 假如 项目 fxcode-spec 存在、既有普通用户 dev002、审计基线从界面维护操作起算
    await sendTask(base, "F-004", ["AC-001"]);
    const dev002Res = await createUser(base, admin, "dev002", "user");
    assert.equal(dev002Res.status, 201);
    const { DatabaseSync } = await import("node:sqlite");
    const auditCount = () => {
        const db = new DatabaseSync(dbPath);
        try {
            return db.prepare("SELECT COUNT(*) AS n FROM audit").get().n;
        }
        finally {
            db.close();
        }
    };
    const auditBefore = auditCount();

    const window = openApp(t, base, { cookie: admin });
    const doc = () => window.document;
    await waitFor(() => q(doc(), "board-view"), { message: "看板未就绪" });

    // 当 管理员打开管理员页（仅管理员会话有入口）
    const adminEntry = [...doc().querySelectorAll("button")].find((b) => textOf(b) === "管理员");
    assert.ok(adminEntry, "管理员会话缺少管理员入口");
    adminEntry.click();
    await waitFor(() => q(doc(), "admin-view"), { message: "管理员页未打开" });
    assert.equal(q(doc(), "admin-view")?.getAttribute("data-panel"), "admin", "管理员视图应带 data-panel=admin");
    await waitFor(() => textOf(q(doc(), "admin-view")).includes("dev002"), { message: "用户清单缺少 dev002" });

    // 场景一：管理员提交新用户账号、口令与角色——用户清单与服务端同时生效（AC-008 场景一）
    setInput(doc(), "admin-username", "dev003");
    setInput(doc(), "admin-password", USER_PW);
    setSelect(doc(), "admin-role", "user");
    [...doc().querySelectorAll("button")].find((b) => textOf(b) === "新增").click();
    await waitFor(() => textOf(q(doc(), "admin-view")).includes("dev003"), { message: "新增用户未出现在用户清单" });

    const users = (await json(await call(base, "GET", "/api/v1/admin/users", { cookie: admin }))).data;
    const dev003 = users.find((u) => u.username === "dev003");
    assert.ok(dev003, "接口用户表缺少 dev003");
    assert.equal(dev003.role, "user", "dev003 角色应为 user");
    assert.ok(!JSON.stringify(users).includes(USER_PW), "用户接口不得返回口令");

    // 场景二：管理员更新项目授权——勾选 dev003 并保存，授权与审计真实落库（AC-008 场景二）
    await waitFor(() => [...doc().querySelectorAll('[data-testid="admin-view"] label')]
        .find((l) => textOf(l) === "dev003")?.querySelector("input[type='checkbox']"),
        { message: "授权勾选清单未就绪" });
    const dev003Check = [...doc().querySelectorAll('[data-testid="admin-view"] label')]
        .find((l) => textOf(l) === "dev003")
        .querySelector("input[type='checkbox']");
    dev003Check.click();
    [...doc().querySelectorAll("button")].find((b) => textOf(b) === "保存").click();

    await waitFor(async () => {
        const grants = (await json(await call(base, "GET", "/api/v1/admin/projects/fxcode-spec/grants", { cookie: admin }))).data;
        return grants.user_ids.includes(dev003.id);
    }, { message: "授权未写入服务端" });

    // 并且 审计表新增两行（新增用户一行、授权替换一行，规则 12）
    assert.equal(auditCount() - auditBefore, 2, "审计行数应新增 2 行");

    // 授权真实生效：dev003 登录后项目列表恰为 fxcode-spec（规则 7）
    const dev003Cookie = await loginSession(base, "dev003", USER_PW);
    const projects = (await json(await call(base, "GET", "/api/v1/projects", { cookie: dev003Cookie }))).data;
    assert.deepEqual(projects.map((p) => p.id), ["fxcode-spec"], "授权未生效于 dev003 的项目列表");
});
