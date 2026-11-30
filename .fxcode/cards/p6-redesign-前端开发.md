# 卡：p6-AC-005至008界面改版-前端开发

结论：前端开发 在 p6 交付 `center-web/src/**` 界面改版实现与 `tests/ui.e2e.mjs` 四条红绿用例。

## 阶段与 AC
p6；AC-005、AC-006、AC-007、AC-008；任务 T-007（以改版后 `tasks.md` 为准）；依赖 T-006 已完成、p3/p4 证据有效、P5 已重签（开工前用 `node .fxcode/gate.mjs status` 核对）。

## 角色
前端开发，会话 子代理（宿主子代理通道）。职责一句话：按新设计实现任务中心界面并用红绿测试自证。可改文件与做与不做见「文件范围」与「要求与约束」。

## 要求与约束
- 真实要求：按 `spec.md`「界面约束」段 2026-11-29 修订与 `design.md` 改版实现：登录/首次引导、看板视图（状态四列）、列表视图（六列）、详情抽屉、管理员页（用户与授权）、统计条、5 秒自动刷新（页面不可见暂停、手动刷新、更新时间与失败标识）、深色优先主题（明暗切换）、data-testid 与 spec 清单一致。删除等距画布/打字机/装饰场景的全部代码（`scene.tsx`、`canvas.tsx` 可删）。
- 不变量与硬约束：行为规则 1–13 服务端语义不变；不改 `center-server/**`；页面零演示数据——一切内容来自 `/api/v1` 响应，接口无数据时按四态如实展示；状态同时用图标、文字、颜色；进度条单一蓝色；不写「请输入」等描述性微文案。
- 失败路径：接口 401 会话失效回登录页；403 显示「无访问权限」且不发详情请求；5xx 显示「加载失败」+「点击重试」；自动刷新失败保留上次数据并显示更新失败标识。

## 文件范围
| 类 | 文件 |
|---|---|
| 只读 | `.fxcode/features/F-004-center-ui/spec.md`、`design.md`、`tasks.md`、`.fxcode/task.json`、`tests/center-server.test.mjs`（只读参照）、`center-server/dist/**`（e2e 引用其导出） |
| 可写 | `center-web/src/**`、`center-web/index.html`、`center-web/vite.config.ts`、`center-web/package.json`、`center-web/package-lock.json`、`tests/ui.e2e.mjs`（新建）、`.fxcode/cards/p6-redesign-前端开发-report.md` |
| 禁止 | `center-server/**`（源码）、`tests/center-server.test.mjs`、`tests/harness.test.mjs`、`tests/team-terminal.test.mjs`、`.fxcode/task.json`、`.fxcode/features/**`、`.fxcode/evidence/**`、`.fxcode/product/**`。不执行改变工作区、暂存区、提交历史的 Git 命令 |

## 自验命令
```
node .fxcode/gate.mjs red AC-005    # 实现前
node .fxcode/gate.mjs red AC-006
node .fxcode/gate.mjs red AC-007
node .fxcode/gate.mjs red AC-008
node .fxcode/gate.mjs green AC-005  # 实现后
node .fxcode/gate.mjs green AC-006
node .fxcode/gate.mjs green AC-007
node .fxcode/gate.mjs green AC-008
node .fxcode/gate.mjs unit
node .fxcode/gate.mjs check p6
cd center-web && npm run typecheck && npm run build
```

## 出口条件
- 顺序与机制：先写 `tests/ui.e2e.mjs` 四条用例，再依次跑四条 `red`（每条只有目标用例失败），再改实现，依次跑四条 `green`，然后 `unit` 与 `check p6`。「实现与测试必须分开修改」——同一批编辑不得同时触碰登记 source 与 tests。用例注册名与聚焦规则（与服务端文件同名用例避让，2026-11-29 修卡定案）：`test("AC-005")`、`test("AC-006")`、`test("ui-AC-007")`、`test("ui-AC-008")`；`UI_FOCUS=AC-005|AC-006|AC-007|AC-008` 时只注册对应一条；未设置 `UI_FOCUS` 时只注册 `AC-006`（供 p7 与服务端文件合并运行，避免重复用例 id）。task.json 中 AC-007/AC-008 的 `case` 为 `ui-AC-007`/`ui-AC-008`。
- `tests/ui.e2e.mjs` 方案：jsdom 加载 `center-web/dist` 构建产物（`npm run build` 后的 bundle；如模块格式不兼容可调整 `vite.config.ts` 构建输出格式）；`center-server/dist/index.mjs` 的 `createServer` 进程内起真实服务（临时库 + 随机端口 + 测试令牌），事件种子一律通过 `POST /api/v1/events` 真实接口注入，登录用真实接口拿 Cookie 罐；断言 DOM 文本与结构，不读内部状态。安装依赖只加 `jsdom`（devDependencies）。
- AC 断言要点：AC-005 看板四列与卡片（状态图标+文字+进度+参与 Agent+模块名）；AC-006 四态文案与重试按钮（加载/空/失败/无权限）；AC-007 管理员页对普通用户隐藏、页面可见文本无源码/diff/口令/密钥/演示内容；AC-008 管理员界面建用户与改授权真实生效。
- `npm run typecheck` 与 `npm run build` 零错误；构建产物更新 `center-web/dist`。
- 改动未登记文件（如新建组件文件）时出现的「补丁包含任务配置之外的路径」提示属预期，在报告中说明即可。

## 报告
写 `.fxcode/cards/p6-redesign-前端开发-report.md`。第一段写接卡四项检查结论。正文写完成内容、自验命令和结果（红/绿/unit/check p6/typecheck/build 全列）。末行 `done: …` 或 `blocked: …`。报告必须在 `unit` 通过后再写。

## 接卡检查
开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查本卡（逻辑自洽、边界范围、结构性稳定、概念清晰）。任一项不通过时不开工，立即回报。
