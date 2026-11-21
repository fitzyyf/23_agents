# F-004 设计改稿复审（P5）

评审人：design-reviewer（dr-001）。初审日期：2026-11-21。复审日期：2026-11-21。功能：F-004-center-ui。

## 评审范围

### 评审对象

| 文档 | 路径 | 阶段 | 本轮状态 |
|---|---|---|---|
| 功能规格 | `.fxcode/features/F-004-center-ui/spec.md` | P2 | 已改稿 |
| 领域模型 | `.fxcode/features/F-004-center-ui/model.md` | P3 | 已改稿 |
| 技术设计 | `.fxcode/features/F-004-center-ui/design.md` | P4 | 已改稿 |
| 接口契约 | `.fxcode/features/F-004-center-ui/api.md` | P4 | 已改稿 |
| 界面原型 | `.fxcode/features/F-004-center-ui/ui-prototype.html` | P4 | 已改稿 |
| 任务清单 | `.fxcode/features/F-004-center-ui/tasks.md` | P4 | 已改稿 |
| 产品术语表 | `.fxcode/product/term.md` | P1 | 已改稿 |
| 需求池 | `.fxcode/product/backlog.md` | P1 | 已改稿 |
| 上报契约（只读参照） | `.fxcode/features/F-003-center-report/spec.md`、`.fxcode/features/F-003-center-report/design.md` | F-003 | 未改稿，用于核对事件字段来源 |

### 评审依据

| 编号 | 条款 | 内容 |
|---|---|---|
| M-9.3.1 | 契约 9.3 | 每条 AC 在设计中有落点 |
| M-9.3.2 | 契约 9.3 | `design.md` 六段齐全 |
| M-9.3.3 | 契约 9.3 | `api.md` 每条接口四段齐全，状态码与业务响应一致 |
| M-9.3.4 | 契约 9.3 | 状态机有进入与退出条件，非法迁移有处置 |
| M-9.3.5 | 契约 9.3 | 事务不跨聚合边界 |
| M-9.3.6 | 契约 9.3 | 每个异常有返回与日志 |
| M-9.3.7 | 契约 9.3、18.3 | 埋点位置已写明，事件名已在 `spec.md` 登记 |
| M-9.3.8 | 契约 9.3、8.6 | 任务有优先级与可判定完成条件 |
| M-9.3.9 | 契约 9.3、1.5.3 | 设计不含未定义术语 |
| M-9.3.10 | 契约 9.3 | 设计与 `spec.md` 无冲突 |
| M-8.3.1 至 M-8.3.3 | 契约 8.3 | 设计六段、AC 归属、事务边界 |
| M-8.4.1 至 M-8.4.3 | 契约 8.4 | 接口四段、状态码关联、路径无 context-path |
| M-8.5.1 至 M-8.5.3 | 契约 8.5 | 有原型、四态、文案一致 |
| M-8.6.1 至 M-8.6.5 | 契约 8.6 | 任务优先级、AC 关联、可判定、依赖不成环 |
| M-17.3.1 至 M-17.3.5 | 契约 17.3 | 原型自包含、四态、可对应、文案抄术语表、冲突先改文档 |

### 评审方法

| 命令 | 结果 |
|---|---|
| `node .fxcode/gate.mjs status` | 输出：功能 F-004-center-ui，最新有效阶段 p4。下一步 p5，主责 design-reviewer。缺少 p5 放行证据。 |
| `node .fxcode/gate.mjs verify p4` | 输出：通过。退出码 0。 |
| `node .fxcode/gate.mjs check p4` | 输出：通过。退出码 0。 |
| 逐条比对 | 初审 22 项逐项复核；每份改稿文档与 `spec.md`、`api.md`、`model.md`、`design.md`、原型、`tasks.md`、`term.md` 交叉比对；事件字段来源与 F-003 上报契约比对 |

评审人未参与 P2、P3、P4 的改稿。评审人未改动任何被评审文档。本轮只写 `review-design.md` 与 `.fxcode/cards/p5-review-design-report.md`。

### 本轮范围界定

| 项 | 说明 |
|---|---|
| 主范围 | 核对初审 22 项问题是否被改稿解决。 |
| 同范围 | 每个检查项仍给结论。改稿引入的新问题单列，不与 22 项混编。 |
| 只读参照 | F-003 上报契约已定案并 P10 签字，本轮只读，不改。 |

### 不在本次范围

| 项 | 理由 |
|---|---|
| 代码实现 | P6 阶段才有代码。本阶段无产品代码。 |
| D-004-01、D-004-02、D-004-03 的裁决 | 裁决人是项目负责人。本评审只核对三项是否已列为阻塞 P6 的条件。 |
| 用例设计 | `tests/` 下的用例尚未编写。 |

## 逐条结论

### 契约检查项

| 检查项 | 结论 | 依据 |
|---|---|---|
| M-9.3.1 每条 AC 在设计中有落点 | 需改 | AC-001、AC-002、AC-003、AC-006、AC-007 在 `design.md:51` 至 `design.md:111` 有处理逻辑落点。AC-004 的落点 `design.md:91` 只写「按 `feature` 查找或创建」，未写任务卡的划分键、编号规则与字段来源；AC-005 的落点 `design.md:64` 至 `design.md:77` 依赖该划分键。P5-23、P5-24 |
| M-9.3.2 `design.md` 六段齐全 | 通过 | §1 影响范围、§2 接口与数据、§3 处理逻辑、§4 事务与并发、§5 权限与异常、§6 验证方法齐全。§7 决策记录是附加段。满足 M-8.3.1。 |
| M-9.3.3 `api.md` 每条接口四段齐全，状态码与业务响应一致 | 需改 | 八条接口四段齐全，路径无 context-path。但看板接口状态码表 `api.md:200` 至 `api.md:205` 只有 200、401、403、500，缺 404；`spec.md:64` 与 `design.md:133` 已确认「看板项目不存在」返回 404。授权接口 422 触发条件 `api.md:272` 只写「`user_ids` 不是数组或含非整数」，未列 `spec.md:66` 登记的「`updated_at` 未传」。P5-13 |
| M-9.3.4 状态机有进入与退出条件，非法迁移有处置 | 通过 | `model.md:12` 至 `model.md:26` 状态迁移图，`model.md:30` 至 `model.md:35` 进入与退出条件表。`model.md:69` 至 `model.md:82` 状态设计表 12 行，非法处置列全部为具体拒绝码，无「无」字。初审 P5-01、P5-10、P5-12、P5-18 已改。 |
| M-9.3.5 事务不跨聚合边界 | 需改 | `design.md:59` 写「单事务写入 events 行；按事件类型归纳项目、模块、任务卡、验收条件关联」，`design.md:91` 明确会创建 `projects` 行；但 `design.md:120` 写「事务不跨聚合边界。用户、项目、任务卡各自独立」，`model.md:65` 的事务清单也没有项目行。同一份文档三处口径不一致。P5-25 |
| M-9.3.6 每个异常有返回与日志 | 通过 | `design.md:124` 至 `design.md:140` 共 15 行，逐行有检测位置、返回码与日志内容，覆盖 `spec.md:51` 至 `spec.md:66` 的 16 类异常。初审 P5-08 已改。 |
| M-9.3.7 埋点位置已写明，事件名已在 `spec.md` 登记 | 通过 | `design.md:107` 写明三个事件名的写入位置是 `POST /api/v1/events` 校验通过后写 `events` 表。事件名在 `spec.md:199` 登记。初审 P5-17 已改。 |
| M-9.3.8 任务有优先级与可判定完成条件 | 需改 | `tasks.md:5` 至 `tasks.md:12` 八项任务有 id、ac、deps、scope、done_when、priority、status，优先级 1、2 的任务均关联 AC，依赖不成环，`done_when` 可判定。满足 M-8.6.1 至 M-8.6.5。但 `tasks.md:9` 的 T-005 关联 AC-004，其范围是管理员维护与审计，与 AC-004 的归纳实现（`tasks.md:6` 的 T-002）不符；管理员维护与审计没有 AC 覆盖。P5-27 |
| M-9.3.9 设计不含未定义术语 | 通过 | `term.md:14` 至 `term.md:18` 补登「看板」「流水线视图」「列表视图」「任务卡详情」「未测」。初审 P5-16 的登记部分已改。「未测」缺接口字段，见 P5-30。 |
| M-9.3.10 设计与 `spec.md` 无冲突 | 需改 | 状态与进度口径已统一到「按全部关联验收条件计算」，初审 P5-01、P5-03 基本解决。仍有冲突：`design.md:91` 的任务卡编号来自 `payload.feature`，与 `spec.md:123`、`spec.md:139` 的 `T-001` 及 `api.md:184` 不一致；`design.md:59` 与 `model.md:65` 的事务口径不一致。P5-23、P5-25 |

### 卡片补充核对项

| 核对项 | 结论 | 依据 |
|---|---|---|
| 原型四态与 `spec.md` 异常边界一致 | 通过 | `ui-prototype.html:253` 至 `ui-prototype.html:282` 有加载、空、失败、无权限四个独立面板。文案「无访问权限」「加载失败」「点击重试」「暂无任务卡」与 `spec.md:54` 至 `spec.md:58` 一致。满足 M-8.5.2、M-17.3.2。 |
| 状态图标与文字齐全 | 通过 | `ui-prototype.html:335` 至 `ui-prototype.html:340` 的 `stateMeta` 四态各有图标、文字、颜色。`ui-prototype.html:358` 流水线卡片显示「图标 文字」，`ui-prototype.html:379` 列表视图同样显示「图标 文字」。满足 `spec.md:188`。 |
| 进度字段与 `api.md` 一致 | 通过 | `state`、`progress`、`passed`、`rework`、`total`、`last_event_time` 六个字段在 `api.md:183` 至 `api.md:192` 与 `design.md:35` 至 `design.md:45` 一致。`progress` 声明为 `number \| null`，`api.md:198` 说明 `null` 含义。`ui-prototype.html:342` 把 `null` 显示为「—」，与 `spec.md:22` 一致。初审 P5-03、P5-19 已改。 |
| D-004-01、D-004-02、D-004-03 已列为阻塞 P6 的条件 | 通过 | `.fxcode/product/backlog.md:14` 至 `.fxcode/product/backlog.md:16` 三项均记录项目负责人 2026-11-21 裁决。`design.md:15` 写明已终审，`tasks.md:16` 写明三项已定案。P6 实现（T-002 起）在终审前不得开始。初审 P5-22 已改。 |

## 问题清单

### 一、初审 22 项复核结果

判定口径：已解决 = 初审事实已消失且无残留冲突；部分解决 = 主体已改，仍有具体残留；未解决 = 主体未改。

| 编号 | 初审严重度 | 复核结论 | 依据或残留 |
|---|---|---|---|
| P5-01 | 高 | 部分解决 | 状态口径已统一到「按全部关联验收条件计算」：`spec.md:21`、`term.md:23` 至 `term.md:25`、`model.md:32` 至 `model.md:35`、`design.md:64` 至 `design.md:77` 一致。残留：`term.md:26` 把「未开始」定义为「任务卡没有上报事件」，`spec.md:21` 也只写「无事件为未开始」；`model.md:72` 写「task 事件，verdict 为空」也是未开始，`design.md:73` 用「无结论」。同一张卡（收到 task 事件、尚无 verdict）在两种口径下归类不同。中 |
| P5-02 | 高 | 已解决 | 改稿按 D-004-02 定案改为从事件归纳：`design.md:91` 写明来源，`api.md` 删去 `POST /api/v1/admin/task-cards`，`tasks.md:6` 覆盖归纳实现。 |
| P5-03 | 高 | 部分解决 | 「—」判定已进设计：`design.md:71` 用「有结论」，`api.md:198` 说明 `progress` 可为 `null`，`term.md:26`、`spec.md:22` 与原型一致。残留：与 P5-01 同一根因。`spec.md:22` 只把「—」绑定「无事件」，一张收到 task 事件、无 verdict 的卡按 `spec.md` 应显示 0%，按 `design.md:71` 显示「—」。中 |
| P5-04 | 中 | 已解决 | `api.md:278` 与 `api.md:306` 补了 `GET /api/v1/admin/users` 与 `GET /api/v1/admin/projects/:project_id/grants`。原型的任务卡定义列表已删，`ui-prototype.html:287` 至 `ui-prototype.html:289` 只剩用户与项目授权两个页签。 |
| P5-05 | 中 | 部分解决 | 原型「姓名」列已删，`ui-prototype.html:294` 三列为账号、角色、已授权项目。残留：「已授权项目」列仍无接口字段，`api.md:293` 的 `GET /api/v1/admin/users` 只返回 id、username、role。低 |
| P5-06 | 中 | 已解决 | `design.md:120` 写明「`audit` 记录属于被写聚合，随该聚合事务提交或回滚」，`model.md:65` 同口径。 |
| P5-07 | 中 | 已解决 | `model.md:43`、`model.md:45`、`model.md:48` 三张表补 `created_at` 与 `updated_at`；`api.md:253` 补 `expected_updated_at` 入参，`api.md:271` 补 409 触发条件，`design.md:118` 补并发处置。取值的可达性另见 P5-26。 |
| P5-08 | 中 | 已解决 | `design.md:124` 至 `design.md:140` 补齐 404、409、422 三类行，各有检测位置与日志。 |
| P5-09 | 中 | 已解决 | `ui-prototype.html:421` 至 `ui-prototype.html:428` 的 `doLogin` 不再写「请输入账号和口令。」。 |
| P5-10 | 中 | 已解决 | `model.md:69` 至 `model.md:82` 状态表只剩事件驱动迁移，三条管理员迁移已删。 |
| P5-11 | 中 | 已解决 | `spec.md:24` 改为「事件表、任务卡表、验收条件关联表、模块表和项目表」，与 `model.md:45` 至 `model.md:50` 一致。 |
| P5-12 | 中 | 已解决 | `model.md:72` 补「未开始 → 未开始，task 事件、verdict 为空」，`model.md:14` 至 `model.md:26` 状态图同步，`design.md:71` 至 `design.md:77` 补「无结论」分支。 |
| P5-13 | 中 | 部分解决 | `spec.md:42` 至 `spec.md:45` 补登事件数组长度、`grants.user_ids`、`grants.expected_updated_at` 与授权替换范围；`spec.md:59` 至 `spec.md:66` 补登 8 类异常。残留：看板接口缺 404（`api.md:200` 至 `api.md:205` 对 `spec.md:64`）；授权接口 422 触发条件缺「`updated_at` 未传」（`api.md:272` 对 `spec.md:66`）。中 |
| P5-14 | 中 | 已解决 | `design.md:93` 至 `design.md:111` 补齐权限、首次管理员、登录会话、项目授权、管理员维护、界面四态、字段白名单、埋点位置、内容边界、幂等十段处理逻辑。 |
| P5-15 | 中 | 已解决 | `.fxcode/task.json` 的 `roles.reviewer` 已改为 `design-reviewer`，与卡片命令一致。`node .fxcode/gate.mjs status` 确认本阶段主责为 design-reviewer。 |
| P5-16 | 中 | 已解决 | `term.md:14` 至 `term.md:18` 补登五个词。附注：「未测」没有独立接口字段，另列 P5-30。 |
| P5-17 | 低 | 已解决 | `design.md:107` 补「埋点位置」段。 |
| P5-18 | 低 | 已解决 | `model.md:81` 非法处置改为「任务卡不存在拒绝 422」。同表其余 11 行也均为具体拒绝码。 |
| P5-19 | 低 | 已解决 | `ui-prototype.html:318` 至 `ui-prototype.html:332` 与 `ui-prototype.html:379` 改用 `last_event_time`。 |
| P5-20 | 低 | 已解决 | `spec.md:192` 补「统计块、状态图例、任务卡详情属于看板组成部分」；原型原说明句已删。 |
| P5-21 | 低 | 部分解决 | `ui-prototype.html:425` 已加「账号已锁定，请稍后重试」分支。残留：原型仍无「账号或口令错误」分支（`spec.md:17` 的登录失败 401）与「账号或口令格式错误」分支（`spec.md:59` 的登录 422）；`spec.md:51` 至 `spec.md:66` 也没有登记「登录失败 401」行。低 |
| P5-22 | 低 | 已解决 | `.fxcode/product/backlog.md:7` 状态改为「P5 改稿中」，下一动作改为「完成 P5 评审问题修订后重跑评审」。 |

复核统计：已解决 16 项，部分解决 6 项，未解决 0 项。

### 二、本轮新发现问题

改稿引入或改稿后暴露的问题。编号从 P5-23 起。

| 编号 | 位置 | 严重度 | 事实 | 处置 | 责任人 |
|---|---|---|---|---|---|
| P5-23 | `.fxcode/features/F-003-center-report/design.md:39` 至 `.fxcode/features/F-003-center-report/design.md:45`、`.fxcode/features/F-003-center-report/spec.md:67`、`design.md:91`、`model.md:47`、`model.md:48`、`model.md:50`、`model.md:53`、`need.md:5`、`need.md:33`、`spec.md:123`、`spec.md:139`、`ui-prototype.html:317` 至 `ui-prototype.html:333` | 高 | 任务卡的划分键与事件归属链未定义，且与 F-003 上报契约不兼容。一，F-003 契约的 payload 键只有 `feature`、`acs`、`roles`、`ac`、`phase`、`verdict`、`actor`、`command`、`summary`，没有任务卡标识，也没有任务卡名称；`.fxcode/features/F-003-center-report/` 全文没有 `task_id`、`task_card`、`任务卡` 三处字样。二，按 `design.md:91`，模块与任务卡都按 `payload.feature` 查找或创建，一个 feature 只产生一张任务卡；`need.md:5` 的口径是「一个模块下多个任务卡」，`ui-prototype.html:317` 至 `ui-prototype.html:333` 的 F-001、F-002、F-003 各有 T-001 至 T-004，无法由归纳产生。三，`model.md:53` 写「`task_id` 与 `ac_id` 从 `payload` 中提取」，但 payload 里没有 `task_id` 键，`step` 事件也没有 `feature`；step 事件无法归属到任务卡，只能按 `ac` 反查 `task_ac`，而同一个 AC 会出现在多个任务的 `acs` 里，归属有歧义。四，`model.md:47` 的 `modules.code` 与 `model.md:48` 的 `task_cards.id` 是全局主键，归纳却按项目进行；原型三个模块各有 T-001，全局主键下无法入库，`model.md:50` 的 `events.task_id` 与 `model.md:49` 的 `task_ac.task_id` 会跨模块串号。五，`need.md:33` 写 task 与 step 事件都归纳，`design.md:91` 只写 task 事件归纳。 | 项目负责人定任务卡的划分键与事件归属规则。两种可选：(a) 一张任务卡等于一个功能模块，模块下不再分卡，AC 集等于该 feature 的 `acs`；需同步 `model.md` 的主键与 `events.task_id`、`design.md:91`、`api.md` 看板响应、`spec.md` AC-004 与 AC-005、原型与 `term.md`。(b) 保留「一模块多任务卡」，则 F-003 上报契约必须新增任务卡标识键，属外部契约变更，需 F-003 改版与项目负责人终审，并同步 `model.md` 的 `events.task_id` 来源。定完后重跑 P5。 | 项目负责人（口径与终审）；P3 作者（`model.md`）；P4 作者（`design.md`、`api.md`、`spec.md`、原型） |
| P5-24 | `design.md:91`、`api.md:181` 至 `api.md:185`、`spec.md:41`、`model.md:47`、`model.md:48` | 中 | 归纳写入的字段来源不足。按 `design.md:91` 与 `model.md:47`、`model.md:48`，一次归纳要写 `modules.code`、`modules.name`、`task_cards.id`、`task_cards.name` 四个值。`design.md:91` 只写「从 `payload.feature` 得到任务卡名称与编号」，一个字符串填不了四个字段；`modules.name` 没有来源。`api.md:184` 至 `api.md:185` 的示例值 `id=T-001`、`name=事件信封`、模块 `name=任务中心上报` 在 `design.md:91` 下无来源。另 `spec.md:41` 的输入名是 `task_card.ac_ids`，F-003 的 payload 键是 `acs`，两处键名不一致。 | 定完 P5-23 后，在 `design.md` 写明每个写入字段的来源与取值规则。统一 `spec.md` 输入输出的键名与 F-003 的 `acs`。 | P4 作者（`design.md`、`api.md`）；spec-owner（`spec.md`） |
| P5-25 | `design.md:59`、`design.md:115`、`design.md:120`、`model.md:65`、`model.md:71` | 中 | 事件接收的事务口径三处不一致。`design.md:59` 写「单事务写入 events 行；按事件类型归纳项目、模块、任务卡、验收条件关联」；`design.md:91` 明确要创建 `projects` 行；`model.md:71` 状态表也写「查找或创建项目、模块、任务卡与 `task_ac`」。但 `design.md:120` 写「事务不跨聚合边界。用户、项目、任务卡各自独立」，`model.md:65` 的事务清单「一次事件接收写一个事件行、必要的模块与任务卡归纳行及其验收条件关联行」没有项目行。若一个事务里创建项目行，即违反 M-8.3.3 与 M-9.3.5。 | 二选一并统一写明：(a) 把「事件接收」定为一个聚合，项目、模块、任务卡的创建属于该聚合的内部写入，删掉 `design.md:120` 中「用户、项目、任务卡各自独立」的分列说法，`model.md:65` 补项目行。(b) 拆事务：项目与模块先单独提交，任务卡与 `task_ac` 后提交，并在 `model.md` 写明中途失败留下的残留行如何处置。定完同步 `design.md` §4、`model.md:65`、`model.md:71`。 | P4 作者（`design.md`）；P3 作者（`model.md`） |
| P5-26 | `api.md:147`、`api.md:178`、`api.md:198`、`api.md:249` 至 `api.md:253`、`api.md:322`、`model.md:45`、`design.md:118`、`spec.md:44` | 中 | 客户端取不到 `expected_updated_at`，且 `updated_at` 一词两义。一，`api.md:253` 与 `spec.md:44` 要求请求体必填 `expected_updated_at`，取值是项目的 `updated_at`。`projects.updated_at` 只在 `model.md:45` 定义为列；`GET /api/v1/projects` 只返回 id 与 name（`api.md:147`），`GET /api/v1/admin/projects/:project_id/grants` 只返回 project_id 与 user_ids（`api.md:322`），没有接口能给出该值。二，`api.md:178` 的看板响应顶层有 `updated_at`，`api.md:198` 说明它是服务端计算值、不落库，与 `projects.updated_at` 这个落库列同名不同义。 | 在 `GET /api/v1/admin/projects/:project_id/grants` 响应中返回该项目的落库 `updated_at`，作为乐观锁的取值来源。把看板的顶层时间字段改成不与列同名的名字，并在 `api.md` 写明。同步 `spec.md:44`。 | P4 作者（`api.md`、`design.md`）；spec-owner（`spec.md`） |
| P5-27 | `spec.md:23`、`spec.md:118` 至 `spec.md:133`、`tasks.md:9`、`model.md:43`、`model.md:51`、`.fxcode/task.json` 的 `acceptance` | 中 | 管理员维护与审计没有 AC 覆盖，T-005 的 AC 归属错位。一，`spec.md:23` 行为规则 11 前半段要求「管理员维护用户和项目授权……每次维护写审计记录」，但 `spec.md` 的 AC-001 至 AC-007 没有覆盖它：AC-003 只覆盖读（项目列表与看板 403），AC-004 已改为「从上报事件归纳任务卡」。二，`tasks.md:9` 的 T-005 仍关联 AC-004，其范围是用户与项目授权维护、审计，与 AC-004 的归纳实现（`tasks.md:6` 的 T-002）重复。三，`model.md:43` 把 `users` 表关联到 AC-004，`model.md:51` 把 `audit` 表关联到 AC-004，与 AC-004 的新定义不符。四，`.fxcode/task.json` 的 `acceptance` 没有管理员维护与审计的 case，P8、P9 的检查不覆盖该行为。 | 新增一条 AC（管理员维护与审计），或把管理员维护并入 AC-003 的写入场景。随后改 `tasks.md:9` 的 ac 列、`model.md:43` 与 `model.md:51` 的关联 AC 列、`.fxcode/task.json` 的 `acceptance` 映射。 | spec-owner（`spec.md`）；P3 作者（`model.md`）；掌门（`tasks.md`、`.fxcode/task.json`） |
| P5-28 | `.fxcode/task.json` 的 `acceptance.AC-004.source`、`tasks.md:6`、`design.md:91` | 中 | `.fxcode/task.json` 的 `acceptance.AC-004.source` 是 `center-server/src/admin.mts`。改稿后 AC-004 的归纳实现在 `tasks.md:6` 的 T-002，落点是 `center-server/src/db.mts` 与 `center-server/src/events.mts`。按现映射，P8 与 P9 的 AC-004 检查会核对错误文件，AC-004 判不过。`.fxcode/task.json` 不在本卡可改文件清单内。 | 由掌门把 `acceptance.AC-004.source` 改为 `center-server/src/events.mts` 与 `center-server/src/db.mts`。 | 掌门 |
| P5-29 | `api.md:252`、`api.md:272`、`spec.md:51` 至 `spec.md:66` | 低 | 授权 `user_ids` 里的元素是合法正整数、但 `users` 表没有该行时没有处置。`api.md:272` 的 422 触发条件只挡「不是数组或含非整数」。外键约束失败后的返回码在 `spec.md` 异常边界没有登记，在 `design.md` §5 也没有行。 | 在 `spec.md` 异常边界与 `api.md` 状态码补一行（422 或 409），在 `design.md` §5 写检测位置与日志。 | spec-owner（`spec.md`）；P4 作者（`api.md`、`design.md`） |
| P5-30 | `ui-prototype.html:234`、`api.md:183` 至 `api.md:192`、`model.md:63` | 低 | 任务卡详情面板的「事件计数」标签与内容不符，且「未测」没有接口字段。一，`ui-prototype.html:234` 写「事件计数 通过 2　返工 0　未测 3」，这三个数是验收条件计数，不是事件计数；`api.md` 的 `passed`、`rework`、`total` 与 `model.md:63` 的进度定义也都是验收条件计数。二，「未测」没有独立接口字段，只能由 `total - passed - rework` 推得，`api.md` 与 `design.md` 都没写这条推导。 | 把原型标签改为「验收条件计数」，或在 `api.md` 的卡片视图补未测字段并在 `design.md` 写明计算式。 | P4 作者（原型、`api.md`、`design.md`） |

### 三、问题分布

只列未关闭项。

| 严重度 | 数量 | 编号 |
|---|---|---|
| 高 | 1 | P5-23 |
| 中 | 8 | P5-24、P5-25、P5-26、P5-27、P5-28，加上初审残留 P5-01、P5-03、P5-13 |
| 低 | 4 | P5-29、P5-30，加上初审残留 P5-05、P5-21 |
| 合计 | 13 | — |

初审 22 项中已关闭 16 项：P5-02、P5-04、P5-06、P5-07、P5-08、P5-09、P5-10、P5-11、P5-12、P5-14、P5-15、P5-16、P5-17、P5-18、P5-19、P5-20、P5-22。

## 结论

**结论：需改。**

依据：

| 理由 | 编号 |
|---|---|
| 任务卡的划分键与事件归属链未定义，且与 F-003 上报契约不兼容。按现设计，一个 feature 只产生一张任务卡，与「一个模块下多个任务卡」的口径和原型数据冲突；step 事件没有任务卡标识，事件无法归属。AC-004、AC-005 按现设计不可实现。 | P5-23 |
| 事件接收的事务口径三处不一致，按现文字会跨聚合写入。 | P5-25 |
| 乐观锁的 `expected_updated_at` 客户端取不到，`updated_at` 一词两义。 | P5-26 |
| 管理员维护与审计没有 AC 覆盖，T-005 的 AC 归属错位，`task.json` 的 AC-004 源码映射指向错误文件。 | P5-27、P5-28 |

放行条件：

1. P5-23 关闭：项目负责人定任务卡划分键与事件归属规则，`model.md`、`design.md`、`api.md`、`spec.md`、原型、`term.md` 同步改完。
2. 本轮新增中严重度问题 P5-24 至 P5-28 改完。
3. 初审残留 P5-01、P5-03、P5-05、P5-13、P5-21 改完。P5-16 的残留与 P5-30 合并处理。
4. 改完后重跑 P5 评审。本评审结论不因文档改动自动生效。
5. `.fxcode/task.json` 的改动由掌门执行，不在本卡可改清单内。

本次评审不放行 P5。评审人不自行放行，不运行 `node .fxcode/gate.mjs attest p5`，不运行 `node .fxcode/gate.mjs check p5`。`review-design.json` 未生成。

初审 22 项中 16 项已关闭，改稿方向正确，未发现需要推翻的整体方案。剩余问题集中在任务卡的划分规则、事务口径、并发取值和 AC 归属四处，不需要重做规格。
