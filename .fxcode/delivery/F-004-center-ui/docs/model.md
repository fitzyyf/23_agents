# F-004 数据模型

## 流程

输入：F-003 上报信封数组；登录请求；管理员维护请求。
处理：校验上报令牌与字段 → 按 `id` 幂等写入事件 → 在同一事务内按一卡一 AC 归纳项目、模块、任务卡与验收条件关联 → 按任务卡聚合最新状态与验收条件通过数 → 按项目授权过滤输出。
输出：202/401/422 上报响应；登录 Cookie；看板 JSON；管理员维护响应。
关联 AC：AC-001、AC-002、AC-003、AC-004、AC-005、AC-007、AC-008。

状态迁移图：

```mermaid
stateDiagram-v2
    [*] --> 未开始: 收到 task 事件，按 acs 归纳任务卡
    未开始 --> 未开始: 收到无结论的 step 或 status 事件
    未开始 --> 进行中: 收到首个 verdict=pass
    未开始 --> 返工: 收到首个 verdict=fail
    进行中 --> 进行中: 收到无结论的 step 或 status 事件
    进行中 --> 通过: 全部关联验收条件最新 verdict=pass
    进行中 --> 返工: 任一关联验收条件最新 verdict=fail
    返工 --> 进行中: 收到 verdict=pass 且无 fail
    返工 --> 通过: 收到 verdict=pass 且全部通过
    返工 --> 返工: 收到无结论的 step 或 status 事件
    通过 --> 返工: 任一关联验收条件最新 verdict=fail
    通过 --> 通过: 收到无结论的 step 或 status 事件
```

进入条件与退出条件：

| 状态 | 进入条件 | 退出条件 |
|---|---|---|
| 未开始 | 收到 `task` 事件，按 `payload.acs` 每个 AC 建卡与一条验收条件关联；该卡无 `pass` 或 `fail` 结论 | 收到首个带 `pass` 或 `fail` 结论的事件 |
| 进行中 | 至少一个关联验收条件最新结论为 `pass`，没有 `fail`，且未全部通过 | 全部通过，或任一最新结论为 `fail` |
| 通过 | 全部关联验收条件最新结论为 `pass` | 任一最新结论为 `fail` |
| 返工 | 任一关联验收条件最新结论为 `fail` | 全部验收条件最新结论为 `pass` |

## 事件字段来源

F-003 契约不改动。事件字段按下列规则落库与归纳。

| 事件字段或 payload 键 | 落库或归纳用途 | 取值规则 |
|---|---|---|
| `source` | `projects.id` | 匹配 `/fxcode/<project_id>`，取 `<project_id>` |
| `payload.feature` | `modules.code` | 直接取值；模块名同为 `payload.feature`，上报契约没有模块名称字段 |
| `payload.acs[]` | `task_cards.id` 的 `<ac_id>` 段与 `task_ac.ac_id` | 每个元素建一张卡；卡名为 `ac_id`，上报契约没有任务卡名称字段 |
| `payload.ac` | `events.ac_id` 与归属任务卡 | `step` 事件按该项目内 `ac_id` 唯一匹配任务卡 |
| `payload.verdict` | `events.verdict` | 只接受 `pass` 或 `fail`；其他值视为无结论 |
| `payload.command`、`phase`、`actor`、`summary`、`roles` | `payload_json` 审计字段 | 原样白名单保存，不参与状态计算 |

同一项目内一个 `ac_id` 只能匹配一张任务卡。若该项目已存在另一模块下同名 AC，`step` 事件返回 422。此规则不要求 F-003 增加字段。

## 数据库表

持久化使用 Node.js 22 内置 `node:sqlite`。数据库文件路径来自环境变量 `CENTER_DB_PATH`，默认 `./data/center.db`。首次启动执行幂等建表脚本。本轮只使用本地文件，不接生产库。

| 表 | 字段 | 约束与索引 | 关联 AC |
|---|---|---|---|
| `users` | `id INTEGER PRIMARY KEY`、`username TEXT NOT NULL UNIQUE`、`password_hash TEXT NOT NULL`、`salt TEXT NOT NULL`、`role TEXT NOT NULL CHECK(role IN ('admin','user'))`、`failed_count INTEGER NOT NULL DEFAULT 0`、`locked_until TEXT`、`created_at TEXT NOT NULL`、`updated_at TEXT NOT NULL` | `username` 唯一索引 | AC-002、AC-008 |
| `sessions` | `token_hash TEXT PRIMARY KEY`、`user_id INTEGER NOT NULL REFERENCES users(id)`、`created_at TEXT NOT NULL`、`expires_at TEXT NOT NULL` | `token_hash` 主键；`expires_at` 索引 | AC-002 |
| `projects` | `id TEXT PRIMARY KEY`、`name TEXT NOT NULL`、`created_at TEXT NOT NULL`、`updated_at TEXT NOT NULL` | `id` 主键 | AC-003、AC-004、AC-005 |
| `grants` | `user_id INTEGER NOT NULL REFERENCES users(id)`、`project_id TEXT NOT NULL REFERENCES projects(id)` | 联合主键 `(user_id, project_id)` | AC-003、AC-008 |
| `modules` | `project_id TEXT NOT NULL REFERENCES projects(id)`、`code TEXT NOT NULL`、`name TEXT NOT NULL`、`position INTEGER NOT NULL`、`created_at TEXT NOT NULL`、`updated_at TEXT NOT NULL` | 联合主键 `(project_id, code)`；`(project_id, position)` 索引 | AC-004、AC-005 |
| `task_cards` | `id TEXT PRIMARY KEY`、`project_id TEXT NOT NULL`、`module_code TEXT NOT NULL`、`name TEXT NOT NULL`、`position INTEGER NOT NULL`、`created_at TEXT NOT NULL`、`updated_at TEXT NOT NULL` | `id` 主键；外键 `(project_id, module_code)` 引用 `modules(project_id, code)`；`(project_id, module_code, position)` 索引 | AC-004、AC-005 |
| `task_ac` | `task_id TEXT NOT NULL REFERENCES task_cards(id)`、`ac_id TEXT NOT NULL`、`position INTEGER NOT NULL` | 联合主键 `(task_id, ac_id)`；每张卡恰好一行 | AC-004、AC-005 |
| `events` | `id TEXT PRIMARY KEY`、`type TEXT NOT NULL`、`time TEXT NOT NULL`、`source TEXT NOT NULL`、`device_json TEXT NOT NULL`、`operator TEXT NOT NULL`、`payload_json TEXT NOT NULL`、`task_id TEXT REFERENCES task_cards(id)`、`ac_id TEXT`、`verdict TEXT` | `id` 主键；`(task_id, ac_id, time)` 索引 | AC-001、AC-004、AC-005 |
| `audit` | `id INTEGER PRIMARY KEY`、`actor TEXT NOT NULL`、`action TEXT NOT NULL`、`detail_json TEXT NOT NULL`、`created_at TEXT NOT NULL` | `created_at` 索引 | AC-008 |

派生值规则：

- `projects.name` 无上报来源，取 `projects.id`。
- `modules.position` 无上报来源，服务端按该项目内模块首次出现的顺序从 1 递增。
- `task_cards.id = <project_id>:<feature>:<ac_id>`。`task_cards.name = <ac_id>`。`task_cards.position` 按 `payload.acs` 数组顺序从 1 递增。
- `events.id` 唯一约束实现幂等。`events.task_id` 与 `events.ac_id` 是推导值，不从 payload 直接提取任务卡标识。`step` 事件按 `source` 解析项目，再按 `payload.ac` 在该项目内匹配唯一任务卡。无对应卡或同名 AC 多于一张时返回 422。`task` 与 `status` 事件的 `task_id`、`ac_id` 为 `NULL`。
- 字段值只来自事件信封白名单，不从源码或文件读取。

## 领域模型

| 对象 | 不变量 |
|---|---|
| 用户 | `username` 全局唯一；`password_hash` 与 `salt` 不同时为空；`role` 只有两个取值 |
| 项目授权 | 普通用户的可见项目集合等于 `grants` 表对应行；管理员可见全部项目 |
| 模块 | 模块主键为 `(project_id, code)`；`code` 与 `name` 均为 `payload.feature` |
| 任务卡 | 一张卡对应一个 AC；卡 id 为 `<project_id>:<feature>:<ac_id>`；每张卡属于且只属于一个模块；`task_ac` 恰好一行 |
| 事件 | `id` 全局唯一；同一 `(task_id, ac_id, id)` 的最新带结论事件决定该 AC 状态；无结论事件不改变状态 |
| 进度 | `passed / total`，`total = task_ac` 行数 = 1；`passed` 为最新 verdict=`pass` 的 AC 数；无结论时 `progress = null`，页面显示「—」；结果在服务端计算，不信任前端 |

事务边界：

- 事件接收是一个聚合。项目、模块、任务卡、验收条件关联与事件行在同一事务写入；任一步失败全部回滚。
- 管理员维护用户或授权时，被写的聚合行与一条 `audit` 记录在同一事务写入。失败整体回滚。
- 看板读取使用只读事务，不加写锁。
- 用户与管理员维护属于其他聚合；它们不与事件接收放在同一事务。

## 状态设计

| 源状态 | 目标状态 | 触发事件 | 前置条件 | 后置效果 | 非法处置 | 关联 AC |
|---|---|---|---|---|---|---|
| 不存在 | 未开始 | `com.fxcode.spec.task` | 信封字段齐全；上报令牌有效 | 查找或创建项目与模块；按 `acs` 每个元素建卡与 `task_ac`；写入事件；进度显示「—」 | 字段缺失拒绝 422；令牌错误拒绝 401 | AC-001、AC-004 |
| 未开始 | 未开始 | 无结论的 `step` 或 `status` 事件 | 任务卡存在或 `status` 事件无需归属 | 写入事件；不更新任务卡状态 | 字段缺失拒绝 422 | AC-001、AC-004 |
| 未开始 | 进行中 | 首个 `step` verdict=pass | `payload.ac` 在项目内匹配唯一任务卡 | 写入事件；进度更新 | 无匹配卡或同名 AC 多张拒绝 422 | AC-001、AC-005 |
| 未开始 | 返工 | 首个 `step` verdict=fail | `payload.ac` 在项目内匹配唯一任务卡 | 写入事件；进度 0% | 无匹配卡或同名 AC 多张拒绝 422 | AC-001、AC-005 |
| 进行中 | 进行中 | 无结论的 `step` 或 `status` 事件 | 任务卡存在或 `status` 事件无需归属 | 写入事件；状态不变 | 字段缺失拒绝 422 | AC-001、AC-005 |
| 进行中 | 通过 | `step` verdict=pass | 全部关联验收条件最新 pass | 写入事件；进度 100% | 事件字段缺失拒绝 422 | AC-005 |
| 进行中 | 返工 | `step` verdict=fail | 任务卡存在 | 写入事件；状态改返工 | 无权限写入拒绝 401 | AC-005 |
| 返工 | 进行中 | `step` verdict=pass | 未全部通过 | 写入事件；进度增加 | 事件重复返回 202 | AC-005 |
| 返工 | 通过 | `step` verdict=pass | 全部通过 | 写入事件；状态改通过 | 事件重复返回 202 | AC-005 |
| 返工 | 返工 | 无结论的 `step` 或 `status` 事件 | 任务卡存在或 `status` 事件无需归属 | 写入事件；状态不变 | 字段缺失拒绝 422 | AC-001、AC-005 |
| 通过 | 返工 | `step` verdict=fail | 任务卡存在 | 写入事件；状态改返工 | 任务卡不存在拒绝 422 | AC-005 |
| 通过 | 通过 | 无结论的 `step` 或 `status` 事件 | 任务卡存在或 `status` 事件无需归属 | 写入事件；状态不变 | 字段缺失拒绝 422 | AC-001、AC-005 |
