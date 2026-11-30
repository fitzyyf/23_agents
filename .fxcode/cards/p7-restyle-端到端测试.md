# 卡：p7-AC-005至008浅色重写验收-端到端测试

结论：端到端测试 在 p7 交付 `.fxcode/features/F-004-center-ui/integration.md`、`acceptance.md` 与真实浏览器点验截图（Linear 风格重写版）。

## 阶段与 AC
p7；AC-005、AC-006、AC-007、AC-008；任务 T-008（以 `tasks.md` 为准）；依赖 T-007 done、P6 证据有效（开工前用 `node .fxcode/gate.mjs status` 核对，应显示最新有效阶段 p6）。

## 角色
端到端测试，会话 子代理（宿主子代理通道）。职责一句话：e2e 与接口测试、功能验收、验收报告。可改文件与做与不做见「文件范围」与「要求与约束」。

## 要求与约束
- 真实要求：①运行 `check p7`（合并命令：服务端套件 + 界面 e2e，无 UI_FOCUS）取得阶段证据；②用真实浏览器对 Linear 风格重写界面做六条路径点验并留截图：登录/首次引导 → 看板四列（含呈现钩子可见性：深色主题 data-theme="dark"、data-column 列头）→ 列表视图 → 详情抽屉（开合与 Esc）→ 管理员页（新建用户与改授权）→ 四态之一（空态或失败态）；③重点复核上一轮发现的 `.state` CSS 冲突缺陷是否消除（图例、列头、卡片状态块不得再渲染为 320px 虚线竖框）；④写集成与验收两份产物。
- 浏览器工具：使用 browser-use `control-browser` 技能（不用 ego-browser）。结束必须关闭浏览器会话、杀掉自起服务进程、删除临时库文件。
- 不变量与硬约束：不改任何代码与测试文件；数据一律经真实接口注入；不往页面塞演示内容；发现功能或视觉缺陷时不自行修改，写 `blocked:` 报告并附截图与复现步骤。
- 失败路径：`check p7` 不通过时报告失败用例与日志，交总管处置。

## 文件范围
| 类 | 文件 |
|---|---|
| 只读 | `spec.md`、`design.md`、`tasks.md`、`api.md`、`tests/ui.e2e.mjs`、`tests/center-server.test.mjs`、`center-server/dist/**`、`center-web/dist/**`、`.fxcode/evidence/**` |
| 可写 | `.fxcode/features/F-004-center-ui/integration.md`、`.fxcode/features/F-004-center-ui/acceptance.md`、`.fxcode/features/F-004-center-ui/acceptance/`（截图）、`.fxcode/cards/p7-restyle-端到端测试-report.md` |
| 禁止 | 一切源码与测试文件、`.fxcode/task.json`、`.fxcode/evidence/**`、`.fxcode/product/**`、center-server 源码。不执行改变工作区、暂存区、提交历史的 Git 命令（只读 `git show`/`git log` 允许） |

## 自验命令
```
node .fxcode/gate.mjs check p7
```
浏览器点验环境（自建）：`CENTER_DB_PATH=<临时库> FXCODE_CENTER_TOKEN=<测试令牌> CENTER_PORT=<空闲端口> node center-server/dist/index.mjs`；`cd center-web && CENTER_ORIGIN=http://127.0.0.1:<同一端口> npx vite preview --port <另一空闲端口>`；浏览器访问 vite preview 地址。

## 出口条件
- `node .fxcode/gate.mjs check p7` 输出「通过」（AC-005/006/007/008 四条用例在合并运行中出现且全部通过）。
- `integration.md`：集成点清单（前端 ↔ 服务端接口、构建产物与服务启动、自动刷新链路）、运行环境与命令、结果与日志摘要。
- `acceptance.md`：逐 AC 验收结论（引用证据路径与截图）、真实浏览器六路径点验结果、`.state` 缺陷复核结论、遗留项。
- 截图不少于 6 张（登录、看板、列表、详情抽屉、管理员页、四态其一），存 `acceptance/`，文件名含路径含义。
- 报告写 `.fxcode/cards/p7-restyle-端到端测试-report.md`，第一段四项检查结论，末行 `done: …` 或 `blocked: …`。

## 报告
写 `.fxcode/cards/p7-restyle-端到端测试-report.md`。第一段写接卡四项检查结论。正文写完成内容、自验命令和结果。末行 `done: …` 或 `blocked: …`。

## 接卡检查
开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查本卡（逻辑自洽、边界范围、结构性稳定、概念清晰）。任一项不通过时不开工，立即回报。
