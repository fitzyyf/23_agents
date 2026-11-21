# P6 前端与界面测试卡

| 项 | 值 |
|---|---|
| 任务编号 | P6-WEB |
| 角色 | frontend-dev + test-engineer |
| 阶段 | P6 |
| 关联 AC | AC-005、AC-006、AC-007 |
| 通道 | 子代理 ae758627c9bd7e86c |
| 状态 | 进行中 |

## 目标

实现真实 React + Vite 前端，从后端接口读数据，提供登录、看板画布、列表、详情、管理员页，并通过浏览器测试。

## 授权文件

只可改以下文件。禁止改其他文件。

- `center-web/package.json`
- `center-web/package-lock.json`
- `center-web/tsconfig.json`
- `center-web/index.html`
- `center-web/vite.config.ts`
- `center-web/src/**`
- `tests/ui.e2e.mjs`（新建）
- `.fxcode/cards/p6-web-report.md`（报告）

禁止改：`center-server/**`、`tests/center-server.test.mjs`、`harness/**`、`docs/**`、根 `package.json`、`.fxcode/task.json`。

## 约束

- 风格沿用 `.fxcode/features/F-004-center-ui/ui-prototype.html`，数据全部来自接口，不复制静态假数据。
- 页面：登录、首次管理员引导、项目选择、画布（默认）、列表、任务卡详情、管理员页。
- 画布只平移、缩放、重置；缩放 0.5–2；刷新和切换项目回默认；不拖拽、不新增连线、不持久化视角。
- 四态：加载、空、失败、无权限。
- 状态四态：通过 ✓、进行中 ●、返工 !、未开始 ○；颜色不能单独传递状态。
- 不写「请输入」等描述性微文案。
- `tests/ui.e2e.mjs` 用 Node 内置测试框架，测试名 `AC-005`、`AC-006`、`AC-007`，用 ego-browser 操作真实页面。
- 主组件路径必须是 `center-web/src/App.tsx`。
- 先红后绿：先写 e2e 测试跑红，再实现跑绿。后端未就绪时写 `blocked:` 报告。

## Git 红线

禁止执行改变工作区、暂存区、提交历史的 git 命令。

## 完成条件

1. `node --test --test-reporter=./.fxcode/test-reporter.mjs tests/ui.e2e.mjs` 红、绿两条记录。
2. `cd center-web && npx tsc --noEmit` 通过。
3. 报告写到 `.fxcode/cards/p6-web-report.md`，最后一行严格为 `done: ...|verify: ...|pending: ...` 或 `blocked: ...`。
