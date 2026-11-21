# P6 服务端测试卡

| 项 | 值 |
|---|---|
| 任务编号 | P6-SERVER-TESTS |
| 角色 | test-engineer |
| 阶段 | P6 |
| 关联 AC | AC-001、AC-002、AC-003、AC-004、AC-005、AC-007、AC-008 |
| 通道 | 子代理 ad57ba6072b41ffed |
| 状态 | 进行中 |

## 目标

为服务端写真实 HTTP 测试。每个 AC 一个测试名，供 Gate 红绿识别。

## 授权文件

只可改以下文件。禁止改其他文件。

- `tests/center-server.test.mjs`（新建）
- `.fxcode/cards/p6-server-tests-report.md`（报告）

禁止改：`center-server/**`、`center-web/**`、`harness/**`、`docs/**`、根 `package.json`、`.fxcode/task.json`。

## 约束

- 使用 Node 内置测试框架。测试名精确为 `AC-001` 至 `AC-008`。
- 从 `center-server/dist/index.mjs` import `createServer({ dbPath, token, cookieSecure })`。
- 用 `server.listen(0)` 获取随机端口；每测试独立临时 SQLite 文件；结束关闭服务。
- 使用真实 `fetch` 发 HTTP 请求。
- 断言值来自 `.fxcode/features/F-004-center-ui/spec.md` 与 `api.md`。
- 测试覆盖 AC-001、AC-002、AC-003、AC-004、AC-005、AC-007、AC-008 的全部可观察行为。
- 不弱化断言，不伪造数据。
- 服务端未就绪时写 `blocked:` 报告，不臆造接口。
- 先红后绿：先写测试，跑红，再配合实现跑绿。

## Git 红线

禁止执行改变工作区、暂存区、提交历史的 git 命令。

## 完成条件

1. `node --test --test-reporter=./.fxcode/test-reporter.mjs tests/center-server.test.mjs` 红、绿两条记录。
2. 报告写到 `.fxcode/cards/p6-server-tests-report.md`，最后一行严格为 `done: ...|verify: ...|pending: ...` 或 `blocked: ...`。
