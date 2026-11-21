# F-004 技术设计：任务中心 UI 与管理端

## 1. 影响范围

| 类型 | 内容 | 依据 |
|---|---|---|
| 新增模块 | `center-server/src/` 服务端；`center-web/src/` 前端 | P4 产物清单 |
| 新增契约 | 事件接收、首次管理员、登录、项目、看板、管理接口，见 `api.md` | 有 HTTP 接口，必须写 api.md |
| 新增数据 | 9 张 SQLite 表，见 `model.md` | 有持久化，必须写 model.md |
| 修改模块 | `harness/src/install.mts`、`harness/dist/install.mjs` 增加卸载模式 | 用户要求脚本提供卸载能力 |
| 不改模块 | `harness/src/center.mts`、`harness/src/gate.mts` | F-003 契约不变 |
| 不改数据 | `.fxcode/evidence/` 与 `.fxcode/center.json` | F-003 发送端已定案 |
| 界面风格 | shadcn/ui 风格。React + Tailwind CSS + Radix 基础组件 | 用户口述，2026-11-21 |
| 构建 | 根 `package.json` 增加 `center-server`、`center-web` 脚本；新增独立锁文件 | 前端依赖与 harness 依赖隔离 |

高风险项身份权限、库结构、外部契约已由项目负责人在 2026-11-21 终审：页面首次引导创建首个管理员；任务卡从上报事件归纳；使用内置 `node:sqlite`。终审项列在 `.fxcode/product/backlog.md`。

## 2. 接口与数据

接口清单见 `api.md`。每条接口固定四段。字段类型见 `model.md` 与 `spec.md`「输入输出」段。

服务端核心数据结构：

```ts
type Event = {
  specversion: "1.0";
  id: string;
  type: "com.fxcode.spec.task" | "com.fxcode.spec.step" | "com.fxcode.spec.status";
  time: string;
  source: string;
  device: Record<string, string>;
  operator: string;
  payload: Record<string, unknown>;
};

type CardView = {
  id: string;
  name: string;
  state: "passed" | "active" | "rework" | "not_started";
  progress: number | null;   // null → 页面显示「—」
  passed: number;
  rework: number;
  total: number;
  last_event_time: string | null;
};
```

`CardView` 由服务端计算。前端不计算进度，不信任前端传来的结论。

看板顶层时间字段名为 `board_time`，表示本次看板响应的生成时间，服务端计算，不落库。项目落库时间字段名为 `updated_at`，用于授权接口的乐观锁。两者不同名，不共用语义。

「未测」数量由服务端按 `untested = total - passed - rework` 推导，不新增落库字段。

## 3. 处理逻辑

上报接收：

```
POST /api/v1/events
  │
  ├─ Authorization Bearer ≠ FXCODE_CENTER_TOKEN ──► 401，不写库
  ├─ 字段校验失败 ──► 422，不写库
  ├─ id 已存在 ──► 202，不写库
  └─ 单事务写入 events 行；按事件类型归纳项目、模块、任务卡、验收条件关联 ──► 202
```

任务卡状态计算：

```
对每个 task_card：
  ac_ids = task_ac 行
  verdicts = 每个 ac_id 的最新 verdict
  passed = verdicts 中值为 pass 的数量
  total = ac_ids 数量
  有结论 = verdicts 中至少一个值为 pass 或 fail
  progress = 有结论 ? round(passed * 100 / total) : null
  state = total == 0 ? not_started
        : 无结论 ? not_started
        : 任一 verdict=fail ? rework
        : passed == total ? passed
        : active
```

主流程示意：

```mermaid
flowchart LR
    C[F-003 上报客户端] -->|POST events| S[center-server]
    U[浏览器] -->|账号口令| S
    S --> DB[(SQLite)]
    S -->|看板 JSON| U
    U -->|画布 / 列表| P[用户]
    A[管理员] -->|用户 / 授权| U
```

归纳：F-003 契约没有任务卡标识键，本功能按「一卡一 AC」归纳，不修改 F-003。字段来源如下。

| 写入字段 | 来源 | 取值规则 |
|---|---|---|
| `projects.id` | `source` | 匹配 `/fxcode/<project_id>`，取 `<project_id>` |
| `projects.name` | 推导 | 取 `projects.id` |
| `modules.project_id` | `source` | 同 `projects.id` |
| `modules.code` | `payload.feature` | 直接取值 |
| `modules.name` | `payload.feature` | 上报契约没有模块名称字段，取 `code` 同值 |
| `task_cards.id` | `source` + `payload.feature` + `payload.acs[]` | 组装为 `<project_id>:<feature>:<ac_id>` |
| `task_cards.name` | `payload.acs[]` | 取 `ac_id`，上报契约没有任务卡名称字段 |
| `task_ac.ac_id` | `payload.acs[]` | 每个元素在对应任务卡下写一行 |

`task` 事件到达时，每个 `payload.acs[]` 元素生成一张卡。`step` 事件按 `source` 解析项目，再按 `payload.ac` 在该项目内匹配唯一任务卡；无对应卡或同名 AC 多张时返回 422。已有项目、模块、任务卡和验收条件关联不重复建行。`status` 事件不参与归纳，只写入事件表。

权限：未登录请求返回 401。普通用户按 `grants` 过滤项目，访问未授权项目返回 403。管理员接口检查 `role=admin`，否则返回 403。首次部署时 `users` 表为空，允许通过初始化接口创建管理员；之后该接口返回 409。

首次管理员：页面首次引导调用 `POST /api/v1/bootstrap/admin`。服务端先检查 `users` 表行数；为零时用 PBKDF2-SHA256 与独立盐写入首行，返回 201。表非空时返回 409。响应体不含口令、盐或哈希。

登录会话：`POST /api/v1/auth/login` 按 `username` 查行。账号不存在与口令错误返回同一响应体 401。连续失败 5 次写 `locked_until`，15 分钟内返回 429。成功后生成随机令牌，只存哈希于 `sessions`，通过 HttpOnly Cookie 返回。登出删除会话行并清除 Cookie。

项目授权：`GET /api/v1/projects` 与 `GET /api/v1/projects/:project_id/board` 先校验会话。管理员取全部项目；普通用户以 `grants` 表过滤。普通用户请求未授权项目返回 403。管理接口以 `role=admin` 检查，否则返回 403。

管理员维护：`POST /api/v1/admin/users` 与 `PUT /api/v1/admin/projects/:project_id/grants` 校验管理员会话与字段。用户新增写 `users` 一行；授权变更先替换 `grants` 行，再写 `audit` 一行。两者在同一事务。重复账号返回 409；项目不存在返回 404；字段错误返回 422。

界面四态切换：看板请求发出后显示加载占位。响应 200 且 `modules` 为空时显示空态。响应 500 时显示失败态与「点击重试」。响应 403 时显示「无访问权限」。响应 401 时显示登录页。

字段白名单：事件接收只保存信封字段；管理员接口只接收规格列出的字段。服务端返回字段由 `CardView` 与接口契约限定。前端不读取源码、diff、文件内容、密钥。

埋点位置：本功能不新增埋点。`spec.md` 埋点清单登记的三个事件名由 F-003 客户端产生；服务端在 `POST /api/v1/events` 校验通过后写入 `events` 表。事件数组长度以 `spec.md`「输入输出」与 `api.md` 中的 1–500 条为准。

内容边界：事件入库字段按白名单过滤。前端只渲染接口返回字段，不读取源码、diff、文件内容、密钥。

幂等：事件按 `id` 去重。重复提交返回 202，不新增行。管理员维护请求用唯一约束防重复；重复时返回 409。

## 4. 事务与并发

- 事件接收是单一聚合：项目、模块、任务卡、验收条件关联与事件行在同一事务写入。任一步失败整体回滚。`id` 主键冲突即幂等返回 202，不写任何行。
- 管理员维护：单表写入 + `audit` 写入在同一事务。失败整体回滚。
- 看板读取：只读事务，不加写锁。WAL 模式开启，读不阻塞写。
- 并发冲突：管理员更新授权时，请求体携带 `expected_updated_at`。服务端在事务内比较该值与 `projects.updated_at`；不一致返回 409，不写授权与审计。
- 进程模型：单 Node.js 进程。SQLite 单写者；写操作排队由 SQLite 处理。
- 事务不跨聚合边界。事件接收是一个聚合，其内部的项目、模块、任务卡创建属于同一事务。用户与管理维护是另一个聚合。`audit` 记录属于被写聚合，随该聚合事务提交或回滚。

## 5. 权限与异常

| 异常 | 检测位置 | 返回 | 日志 |
|---|---|---|---|
| 上报令牌错误 | 事件接口中间件 | 401 | 记时间、来源 IP、结果；不记令牌 |
| 事件字段缺失 | 事件接口校验 | 422 | 记缺失字段名；不记载荷内容 |
| 未登录 | 会话中间件 | 401 | 记路径与结果 |
| 普通用户访问未授权项目 | 看板接口授权检查 | 403 | 记账号、项目、结果 |
| 普通用户调用管理员接口 | 角色检查 | 403 | 记账号、接口、结果 |
| 口令错误 | 登录接口 | 401 | 记账号、时间；不记口令 |
| 账号锁定 | 登录接口 | 429 | 记账号与锁定到期时间 |
| 项目不存在 | 授权接口与看板接口授权检查 | 404 | 记项目 id 与结果 |
| 资源重复 | 唯一约束冲突处理 | 409 | 记资源类型与结果；不记口令 |
| 并发版本过旧 | 管理接口更新前检查 `updated_at` | 409 | 记资源类型、id 与结果 |
| 事件数组长度越界 | 事件接口数组校验 | 422 | 记数组长度；不记载荷内容 |
| 登录字段格式错误 | 登录接口字段校验 | 422 | 记缺失字段名；不记口令 |
| 授权字段格式错误 | 授权接口字段校验 | 422 | 记缺失字段名；不记载荷内容 |
| 授权 user_id 不存在 | 授权接口用户存在性检查 | 422 | 记不存在的 id 数量；不写授权与审计 |
| step 事件无对应任务卡或同名 AC 多张 | 事件归属检查 | 422 | 记项目 id 与 ac；事务回滚，不写事件 |
| 数据库错误 | 全局错误处理 | 500 | 记错误类型与堆栈；不记业务数据 |
| 会话过期 | 会话中间件 | 401 | 记结果 |

Cookie 属性：`HttpOnly`、`SameSite=Lax`、`Path=/`、`Max-Age=86400`。`Secure` 由环境变量 `CENTER_COOKIE_SECURE=1` 开启。口令哈希：PBKDF2-SHA256，迭代 210000，每账号独立 16 字节盐。令牌比较使用 `crypto.timingSafeEqual`。

## 6. 验证方法

| AC | 测试入口 | 可观察断言 |
|---|---|---|
| AC-001 | `tests/center-server.test.mjs` | 合法事件 202；事件表加两行；重复 id 不增行；坏令牌 401；坏字段 422 |
| AC-002 | `tests/center-server.test.mjs` | 首次创建管理员 201；再次创建 409；正确口令 200 且返回 HttpOnly Cookie；错误口令 401；响应无口令字段 |
| AC-003 | `tests/center-server.test.mjs` | 普通用户项目列表只含授权项；未授权看板 403；管理员看全部 |
| AC-004 | `tests/center-server.test.mjs` | task 事件 202 且每个 ac 生成一张卡；模块与验收条件关联增行；step 事件按 ac 归属；无令牌事件不归纳 |
| AC-005 | `tests/center-server.test.mjs` + `tests/ui.e2e.mjs` | 接口返回 state 与 progress；浏览器显示图标、文字、百分比；无事件显示「—」 |
| AC-006 | `tests/ui.e2e.mjs` | 加载占位、空态、失败态、无权限态文案与按钮 |
| AC-007 | 两个测试文件 | 服务端字段白名单；页面文本扫描无源码、diff、口令、密钥 |
| AC-008 | `tests/center-server.test.mjs` | 新增用户 201 且写审计；更新授权 200 且替换授权行并写审计；普通用户 403；不存在的 user_id 返回 422 |

### 画布视图

画布视图是 `center-web/src/` 内的 `CanvasView` 组件。它使用 `GET /api/v1/projects/:project_id/board` 返回的同一份数据。接口不新增字段，不读取 `view` 参数。服务端不知道画布视角。

```text
看板 JSON --> 模块节点 --> 任务卡节点 --> 画布 transform --> 用户

viewport = { x, y, scale }
默认视角 = { x: 0, y: 0, scale: 1 }
```

`viewport` 只保存在浏览器内存中。前端用 CSS `transform: translate(x, y) scale(scale)` 绘制内容。`scale` 初始为 1。每次缩放前钳制到 0.5–2。

| 操作 | 输入 | 行为 |
|---|---|---|
| 平移 | 画布内指针按下、移动、抬起 | 按指针位移修改 `x` 与 `y`。抬起后停止更新。 |
| 缩放 | 滚轮或工具栏按钮 | 以视口中心为锚点修改 `scale`。比例显示在工具栏。 |
| 重置 | 工具栏「重置」 | 将 `viewport` 恢复为默认视角。 |
| 刷新 | 浏览器刷新 | 组件重新挂载，`viewport` 恢复默认视角。 |
| 切换项目 | 项目选择器变化 | 按 `project_id` 重建组件，`viewport` 恢复默认视角。 |

不持久化视角：不写 URL、Cookie、`localStorage`、SQLite 或任何服务端字段。刷新和切换项目后，数据请求仍按原接口执行；只有显示视角改变。画布不提供拖拽任务卡、新增连线或编辑节点。模块与任务卡的位置由组件按固定栅格计算，不落库。

原型阶段只在 `ui-prototype.html` 内模拟上述交互。产品代码按本表实现，并通过 `tests/ui.e2e.mjs` 断言。

人工验收：`ego-browser` 打开真实页面，逐项操作登录、切换项目、切换视图、悬停详情、退出登录、管理员维护，并留截图。只看测试输出不算验收。

构建与回归命令：

| 命令 | 用途 |
|---|---|
| `npm run build` | 编译 harness 与 center-server 的 TypeScript |
| `npm run build:web` | 构建 React/Vite 前端 |
| `npm test` | 运行现有 harness 测试 |
| `npm run test:center` | 运行服务端与界面测试 |

## 决策记录

| 决策 | 原则 |
|---|---|
| 内置 `node:http`，不引 Express | 标准优先 + KISS：接口数量少，Node 标准库够用 |
| 内置 `node:sqlite`，不引 ORM | 标准优先 + Occam：9 张表，SQL 可直接核对；无对象映射层 |
| 服务端计算进度 | 后端计算最终业务结果；前端只显示 |
| 状态用图标 + 文字 + 颜色 | 可访问性：颜色不能单独传递信息 |
| 前端 React + Vite | 用户指定 TypeScript；React 是成熟库，适合状态切换 |
| 界面用 shadcn/ui 风格 | 用户口述「shadeui 风格」。采用 Tailwind CSS 与设计令牌，组件源码放入仓库 |
| 首个管理员由页面首次引导创建 | 项目负责人 2026-11-21 终审。仅用户表为空时开放初始化接口 |
| 任务卡由上报事件归纳 | 项目负责人 2026-11-21 终审。成员上报的 task 与 step 事件是唯一来源 |
| 一卡一 AC（D-004-04） | 项目负责人 2026-11-21 定案。F-003 契约没有任务卡标识，一个 AC 归纳一张卡 |
