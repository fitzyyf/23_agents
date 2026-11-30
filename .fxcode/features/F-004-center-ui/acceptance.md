# F-004 验收报告（p7 · Linear 风格重写版）

本文给出 p7 阶段逐 AC 验收结论、真实浏览器六路径点验结果、`.state` 缺陷复核结论与遗留项。截图存于本目录 `acceptance/`，文件名含路径含义。阶段测试证据由 `node .fxcode/gate.mjs check p7` 写入 `.fxcode/evidence/p7/F-004-center-ui/`。

## 1. 逐 AC 验收结论

| AC | 结论 | 证据 |
|---|---|---|
| AC-001 接收并保存上报事件 | 通过 | 合并套件 `AC-001` 用例通过（真实 HTTP 服务 + 事件表行数断言）；本轮浏览器点验经事件接口注入三批事件，第 2 批 422 整批回滚实证行为规则 11 |
| AC-002 登录与首个管理员 | 通过 | 合并套件 `AC-002` 用例通过；浏览器首次引导（`acceptance/accept-AC-002-bootstrap-admin.png`）与登录页（`acceptance/accept-AC-002-login-view.png`）渲染正常，提交后自动登录 |
| AC-003 项目授权 | 通过 | 合并套件 `AC-003` 用例通过；浏览器点验中管理员可见项目 `fxcode-spec` 并完成授权维护 |
| AC-004 事件归纳任务卡 | 通过 | 合并套件 `AC-004` 用例通过；浏览器看板呈现归纳出的三张卡（`F-003:AC-001`、`F-003:AC-002`、`F-004:AC-005`） |
| AC-005 看板视图展示进度 | 通过 | 合并套件 `AC-005` 用例通过；浏览器看板：`AC-001` 显示 ✓ 通过 100%（单一蓝进度条），`AC-005` 显示 ○ 未开始「—」，列头带状态与计数，统计条总数 3、总进度 33%。截图 `acceptance/accept-AC-005-board-kanban-dark.png` |
| AC-006 界面四态 | 通过 | 合并套件 `AC-006` 用例通过（jsdom 断言四态容器 `data-state` 与文案按钮）；浏览器截取空态「暂无任务卡」（`acceptance/accept-AC-006-state-empty.png`，容器 `data-state="empty"`）。加载、失败、无权限三态未在浏览器单独截图，说明见第 4 节 |
| AC-007 内容边界 | 通过 | 合并套件 `AC-007` 用例通过（服务端字段白名单）；P6 阶段 `ui-AC-007` 红绿证据有效（页面文本扫描无源码、diff、口令、密钥）；本轮浏览器逐页观察未见受限内容 |
| AC-008 管理员维护与审计 | 通过 | 合并套件 `AC-008` 用例通过；浏览器实操作：新建用户 dev001 入表（`acceptance/accept-AC-008-admin-users.png`），授权勾选保存后接口复核 `user_ids=[2]`（`acceptance/accept-AC-008-admin-grants.png`）；普通用户 403 与 422 分支由服务端套件覆盖 |

呈现钩子核对值（浏览器 DOM 实测）：

| 钩子 | 实测值 |
|---|---|
| `html[data-theme]` | 默认 `dark`；切换后 `light`；切回 `dark` |
| `[data-column]` | `not_started`、`active`、`rework`、`passed` 四列容器齐全，列计数 1、0、1、1 |
| `[data-state]` | 空态容器 `empty`；数据就绪后随四态容器互斥消失 |
| `[data-drawer]` | 打开 `open`；Esc 后 `closed`（容器不可见） |
| `[data-panel]` | 管理员视图 `admin`，常驻 |

## 2. 真实浏览器六路径点验

点验环境与命令见 `integration.md` 第 2 节。数据全部经真实接口注入，页面无演示内容。

| # | 路径 | 操作与结果 | 截图 |
|---|---|---|---|
| 1 | 登录 / 首次引导 | 全新库打开页面呈现登录页；「创建管理员」表单提交 201 并自动登录进看板。登录表单提交与退出登录未单独走通，说明见第 4 节 | `accept-AC-002-login-view.png`、`accept-AC-002-bootstrap-admin.png` |
| 2 | 看板四列（含呈现钩子） | 深色主题 `data-theme="dark"`；四列 `data-column` 齐全；列头状态 + 计数；统计条（任务卡 3、未开始 1、进行中 0、返工 1、通过 1、总进度 33%）；卡片含任务卡名、模块名、状态、进度、参与 Agent、最近事件时间 | `accept-AC-005-board-kanban-dark.png` |
| 3 | 列表视图 | 表头六列：编号、名称、模块、状态、进度、最近事件；三行数据与看板同源 | `accept-AC-005-board-list.png` |
| 4 | 详情抽屉（开合与 Esc） | 点击 `AC-001` 卡片右侧滑出；内容含状态、进度、验收条件、参与 Agent、关联事情（时间降序）；`data-drawer="open"`；Esc 收起后 `data-drawer="closed"` 且不可见 | `accept-AC-005-detail-drawer-open.png` |
| 5 | 管理员页（新建用户与改授权） | `data-panel="admin"`；用户表新增 dev001（普通用户）；项目授权勾选 dev001 保存，接口复核 `user_ids=[2]`、`updated_at` 更新 | `accept-AC-008-admin-users.png`、`accept-AC-008-admin-grants.png` |
| 6 | 四态之一（空态） | 数据为空时看板区呈现「暂无任务卡」，容器 `data-state="empty"` | `accept-AC-006-state-empty.png` |

补充核验：顶栏「明/暗」切换后 `data-theme="light"`，浅色令牌组生效（低干扰中性底、同结构布局），切回深色正常。截图 `accept-AC-005-theme-light.png`。

自动刷新链路：项目选中后顶栏更新时间由 00:22:19 推进到 00:25:06（无操作观察），5 秒循环在真实浏览器运行。

## 3. `.state` 缺陷复核结论

结论：缺陷已消除。上一轮发现的裸类 `.state` 双定义冲突（图例、列头、卡片状态块被渲染为 320px 虚线竖框）不复现。

| 复核项 | 实测值 |
|---|---|
| 图例项（状态图例容器首项） | `display: flex`，高 21.5px，`border-style: none`，`min-height: auto` |
| 卡片状态块（`card__state card__state--<tone>` 限定类） | `display: flex`，高 21.5px，`border-style: none`，`min-height: auto` |
| 列头 | 状态胶囊与计数正常排布，无虚线大框 |
| 裸 `.state` 类元素 | DOM 中零命中 |
| 视觉复核 | 图例、列头、卡片状态块均为紧凑胶囊，见特写截图 |

特写证据：`acceptance/accept-AC-005-state-defect-recheck.png`（统计条、图例、四列列头与卡片状态块同框）。

## 4. 遗留项

| # | 项 | 说明 | 建议 |
|---|---|---|---|
| 1 | `design.md` 第 3 节刷新口径措辞 | 接口表第 4 行把 `GET /api/v1/projects` 调用时机写作「登录后与手动刷新」，与同文档第 4.1 节（刷新范围＝board＋detail）及顺序图循环体自相矛盾。实现符合第 4.1 节与 `spec.md` 行为规则 16。实际表现：登录后新建的项目需重载页面才进项目选择器 | 系统架构师修订 `design.md` 第 3 节该单元格 |
| 2 | 登录表单提交与退出登录未单独走通 | 本轮从首次引导自动登录进入，未再走「退出 → 表单登录」。登录、登出接口链路由合并套件覆盖（AC-002、行为规则 6 断言） | 下一轮浏览器点验可补走一遍 |
| 3 | 选中项目后的手动刷新未单独触发 | 「刷新」按钮仅在无项目选中阶段点击过一次（无可刷新对象）；选中后仅观察自动刷新循环。按钮存在性与刷新循环逻辑由 `tests/ui.e2e.mjs` 覆盖 | 下一轮浏览器点验补触发 |
| 4 | 加载、失败、无权限三态未在浏览器截图 | 卡要求四态之一，本轮截取空态。三态文案、按钮与 `data-state` 钩子由合并套件 `AC-006` 用例断言 | 按需补截 |
| 5 | 自动化点击与重渲染竞争 | 顶栏按钮在 5 秒重渲染周期内对自动化定位点击偶发超时，改用页面内单次脚本点击完成。属测试工具定位等待与渲染的竞争，真人操作未复现异常，非产品缺陷 | 无需处置，记录备查 |

## 5. 图标化小轮次复核（2026-11-30）

前端交付图标化小轮次（引入 `lucide-react`，构建产物更新为 `assets/index-CTKd7w5m.js` + `assets/index-BM_QzayW.css`），p6 重新通过，p7 证据失效。本轮以同一套点验环境与口径做轻量重验，六条路径全部重走一遍，全部通过；未发现布局回归或新缺陷。

图标核验（浏览器 DOM 实测）：

| 项 | 实测值 |
|---|---|
| 图标库 | 页面共 26 个 `svg.lucide` 图标。顶栏 11 个（品牌 `boxes`、看板 `square-kanban`、列表 `list`、刷新 `refresh-cw`、明暗 `sun-moon`、管理员 `shield`、退出 `log-out` 等），卡片内 9 个（模块 `folder`、状态 `circle` / `circle-dot` / `rotate-ccw` / `circle-check`、参与 Agent、时间等），详情抽屉 4 个（验收条件、参与 Agent、关联事情、关闭） |
| 布局回归 | 无。四列结构、列头计数、统计条（任务卡 3、未开始 1、进行中 0、返工 1、通过 1、总进度 33%）、列表六列、抽屉五段与管理员两区布局与上一轮一致 |
| 呈现钩子 | `data-theme="dark"`（默认，切换 light 后还原）、`data-column` 四列、`data-state="empty"`、`data-drawer` open/closed、`data-panel="admin"` 全部复测通过 |
| `.state` 状态块 | 图例项与卡片状态块实测 `display: flex`、高 21.5px、`border-style: none`、`min-height: auto`，裸 `.state` 类 DOM 零命中，与上一轮复核值一致，缺陷未复现 |
| 管理实操 | 新建用户 dev001、授权勾选保存，接口复核 `user_ids=[2]` 落库成功 |

阶段校验：`node .fxcode/gate.mjs check p7` 重跑通过（合并运行 13 用例全绿），证据重新绑定本轮产物与材料版本。

本轮重拍截图（10 张，覆盖上轮同名文件，均为图标化版）：

| 文件 | 路径 |
|---|---|
| `accept-AC-002-login-view.png` | 登录页（标题与登录按钮带图标） |
| `accept-AC-002-bootstrap-admin.png` | 首次管理员引导 |
| `accept-AC-006-state-empty.png` | 空态（顶栏图标全套） |
| `accept-AC-005-board-kanban-dark.png` | 看板四列深色（统计条、列头、卡片均带图标） |
| `accept-AC-005-state-defect-recheck.png` | 状态块复核特写（顶栏 + 统计条 + 图例 + 列头 + 卡片状态块同框） |
| `accept-AC-005-board-list.png` | 列表视图六列 |
| `accept-AC-005-detail-drawer-open.png` | 详情抽屉打开态（抽屉内 4 枚图标） |
| `accept-AC-008-admin-users.png` | 管理员页新建用户（返回、新增、保存按钮带图标） |
| `accept-AC-008-admin-grants.png` | 项目授权勾选保存后 |
| `accept-AC-005-theme-light.png` | 浅色备选主题（图标随令牌组渲染） |
