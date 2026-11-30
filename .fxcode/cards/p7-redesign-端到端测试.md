# 卡：p7-AC-005至008界面改版-端到端测试

结论：端到端测试 在 p7 交付 `.fxcode/features/F-004-center-ui/integration.md`、`acceptance.md` 与真实浏览器点验截图。

## 阶段与 AC
p7；AC-005、AC-006、AC-007、AC-008；任务 T-008（以 `tasks.md` 为准）；依赖 T-007 done、P6 证据有效（开工前用 `node .fxcode/gate.mjs status` 核对，应显示最新有效阶段 p6）。

## 角色
端到端测试，会话 子代理（宿主子代理通道）。职责一句话：e2e 与接口测试、功能验收、验收报告。可改文件与做与不做见「文件范围」与「要求与约束」。

## 要求与约束
- 真实要求：①运行 `check p7`（合并命令：服务端套件 + 界面 e2e，无 UI_FOCUS）取得阶段证据；②用真实浏览器对改版界面做五条路径点验并留截图：登录/首次引导 → 看板四列 → 列表视图 → 详情抽屉 → 管理员页（含新建用户与改授权）；③写集成与验收两份产物。
- 不变量与硬约束：不改任何代码与测试文件；不修改 `tests/ui.e2e.mjs` 与 `tests/center-server.test.mjs`；数据一律经真实接口注入（`POST /api/v1/events` 与管理接口），不往页面塞演示内容；界面无数据时按四态如实截图说明。
- 失败路径：浏览器点验发现功能缺陷时不自行修改，写 `blocked:` 报告并附截图与复现步骤，交总管修卡重派。

## 文件范围
| 类 | 文件 |
|---|---|
| 只读 | `spec.md`、`design.md`、`tasks.md`、`api.md`、`tests/ui.e2e.mjs`、`tests/center-server.test.mjs`、`center-server/dist/**`、`center-web/dist/**`、`.fxcode/evidence/**` |
| 可写 | `.fxcode/features/F-004-center-ui/integration.md`、`.fxcode/features/F-004-center-ui/acceptance.md`、`.fxcode/features/F-004-center-ui/acceptance/`（新建，截图）、`.fxcode/cards/p7-redesign-端到端测试-report.md` |
| 禁止 | 一切源码与测试文件、`.fxcode/task.json`、`.fxcode/evidence/**`、`.fxcode/product/**`、center-server 源码。不执行改变工作区、暂存区、提交历史的 Git 命令（只读 `git show`/`git log` 允许） |

## 自验命令
```
node .fxcode/gate.mjs check p7
```
浏览器点验环境（自建，不占用已运行服务）：`CENTER_DB_PATH=<临时库> FXCODE_CENTER_TOKEN=<测试令牌> CENTER_PORT=<空闲端口> node center-server/dist/index.mjs` 起服务，`cd center-web && CENTER_ORIGIN=http://127.0.0.1:<同一端口> npx vite preview --port <另一空闲端口>` 起静态产物；浏览器用 ego-browser 技能访问。

## 出口条件
- `node .fxcode/gate.mjs check p7` 输出「通过」（AC-005/006/007/008 四条用例在合并运行中出现且全部通过）。
- `integration.md`：集成点清单（前端 ↔ 服务端接口、构建产物与服务启动、自动刷新链路）、运行环境与命令、结果与日志摘要。
- `acceptance.md`：逐 AC 验收结论（引用证据路径与截图）、真实浏览器五路径点验结果、遗留项（如「管理员页仅管理员会话可见」的验证方式）。
- 截图不少于 6 张（登录、看板、列表、详情抽屉、管理员页、四态其一），存 `acceptance/`。
- 报告写 `.fxcode/cards/p7-redesign-端到端测试-report.md`，第一段四项检查结论，末行 `done: …` 或 `blocked: …`。

## 报告
写 `.fxcode/cards/p7-redesign-端到端测试-report.md`。第一段写接卡四项检查结论。正文写完成内容、自验命令和结果。末行 `done: …` 或 `blocked: …`。

## 接卡检查
开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查本卡（逻辑自洽、边界范围、结构性稳定、概念清晰）。任一项不通过时不开工，立即回报。
