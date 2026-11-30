# F-004 任务清单

| id | ac | deps | scope | done_when | priority | status |
|---|---|---|---|---|---|---|
| T-001 | AC-001 | 无 | `.fxcode/product/term.md`、`.fxcode/product/backlog.md`、F-004 need/spec/model/design/api/tasks/ui-prototype.html | 七段 need、八段 spec、四块 model、六段 design、每条接口四段 api、七项任务字段齐全；原型四态齐全 | 1 | done |
| T-002 | AC-001、AC-004、AC-007 | T-001 | `center-server/src/db.mts`、`center-server/src/events.mts`、`tests/center-server.test.mjs`（事件、项目与模块归纳、字段白名单部分） | 先写失败测试，再实现建表、令牌校验、字段校验、id 幂等写入；task 事件到达时按 source 查找或创建项目，按 payload.feature 查找或创建模块，按 payload.acs 每个元素生成一张卡并写一条验收条件关联；step 事件按 source 与 payload.ac 归属任务卡；测试输出红→绿；重复 id 不增行 | 1 | todo |
| T-003 | AC-002、AC-007 | T-002 | `center-server/src/auth.mts`、`tests/center-server.test.mjs`（管理员初始化与登录部分） | 先写失败测试，再实现首次创建管理员、PBKDF2、定时安全比较、会话 Cookie、失败锁定；测试输出红→绿；响应无口令字段 | 1 | todo |
| T-004 | AC-003 | T-003 | `center-server/src/projects.mts`、`tests/center-server.test.mjs`（授权部分） | 先写失败测试，再实现项目清单过滤与看板授权；测试输出红→绿；未授权项目返回 403 | 1 | todo |
| T-005 | AC-008 | T-003 | `center-server/src/admin.mts`、`tests/center-server.test.mjs`（维护部分） | 先写失败测试，再实现用户与项目授权维护、审计、乐观锁与不存在的 user_id 校验；测试输出红→绿；普通用户返回 403 | 1 | todo |
| T-006 | AC-005 | T-004、T-005 | `center-server/src/board.mts`、`tests/center-server.test.mjs`（进度部分） | 先写失败测试，再实现服务端进度计算；测试输出红→绿；状态与进度符合 model.md 状态表 | 1 | todo |
| T-007 | AC-005、AC-006、AC-007、AC-008 | T-006 | `center-web/src/`、`tests/ui.e2e.mjs` | 先写失败测试：`env UI_FOCUS=<AC> node --test --test-reporter=./.fxcode/test-reporter.mjs tests/ui.e2e.mjs` 逐 AC 红（AC-005–AC-008）；再按 design.md 2026-11-29 改版编写登录页与首次管理员引导、看板视图（状态四列、列头计数、卡片含任务卡名/模块名/状态/进度条/参与 Agent/最近事件时间）、列表视图（六列）、详情抽屉（Esc 与按钮关闭、事件时间降序）、管理员页（用户列表与新增、项目授权编辑，仅管理员会话显示）、统计条（全部由 board 推导）、四态、5 秒自动刷新（页面不可见暂停、手动刷新、失败保留数据并显示更新失败标识）；jsdom 加载 Vite 构建产物、Cookie 罐对接真实 center-server，四条 green 全过；页面无内置演示数据；无画布、等距、打字机残留；浏览器渲染人工验收留截图 | 1 | todo |
| T-008 | AC-001–AC-008 | T-002–T-007、T-010 | `package.json`、`package-lock.json`、`README.md`、F-004 验收报告 | build、test:center、npm test、selfcheck 全过；独立复核人完成；项目负责人终审五项高风险；界面人工验收留截图 | 2 | todo |
| T-010 | 卸载能力 | T-001 | `harness/src/install.mts`、`harness/dist/install.mjs`、`tests/harness.test.mjs`、`install.sh`、`install.ps1`、`README.md` | 先写失败测试，再实现 `--uninstall` 与卸载检查。只删除安装器创建且内容未变的文件；跳过并列出用户改动文件；保留用户数据和项目原有文件；输出 JSON 报告；不修改已有未变文件以外的内容；测试输出红→绿 | 1 | todo |

依赖顺序：T-001 → T-002 → T-003 → T-004 / T-005 → T-006 → T-007 → T-008。T-010 从 T-001 后并行。

高风险终审：D-004-01、D-004-02、D-004-03、D-004-04、D-004-05、D-004-06 已由项目负责人于 2026-11-21 定案，终审结果写入 `.fxcode/product/backlog.md`。D-004-07 界面改版由用户 2026-11-29 直接指示定案，D-004-05 的画布定案同时被取代；T-007 按改版后范围执行。
