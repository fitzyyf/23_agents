# P6 后端实现卡

| 项 | 值 |
|---|---|
| 任务编号 | P6-BACKEND |
| 角色 | backend-dev |
| 阶段 | P6 |
| 关联 AC | AC-001、AC-002、AC-003、AC-004、AC-005、AC-007、AC-008（服务端部分） |
| 通道 | 子代理 a51594bbdc5f343fd |
| 状态 | 进行中 |

## 目标

实现真实服务端，接收 F-003 上报事件，提供登录、授权、看板、管理员维护接口。数据持久化到 `node:sqlite`。

## 授权文件

只可改以下文件。禁止改其他文件。

- `center-server/package.json`
- `center-server/tsconfig.json`
- `center-server/src/config.mts`
- `center-server/src/db.mts`
- `center-server/src/events.mts`
- `center-server/src/auth.mts`
- `center-server/src/projects.mts`
- `center-server/src/admin.mts`
- `center-server/src/board.mts`
- `center-server/src/http.mts`
- `center-server/src/index.mts`

禁止改：`tests/center-server.test.mjs`（测试角色负责）、`harness/**`、`docs/**`、根 `package.json`、`.fxcode/task.json`。

## 约束

- 事件数组长度 1–500；只接三种 F-003 事件类型；step 无对应卡或多张同名卡返回 422。
- 令牌只从 `FXCODE_CENTER_TOKEN` 读取；失败返回 401；日志不写令牌值。
- 口令用 PBKDF2-SHA256，每账号独立盐，定时安全比较。
- 会话 Cookie：HttpOnly、SameSite=Lax、Path=/、Max-Age=86400。
- 锁定计数只存进程内存，5 次失败锁 15 分钟，不落库。
- 看板进度由服务端计算；`progress` 为 `number | null`。
- 不写源码、diff、文件内容、密钥到接口响应或日志。
- 导出 `createServer({ dbPath, token, cookieSecure })`，返回 Node `http.Server`。
- 所有写操作在事务内完成；失败回滚。

## Git 红线

禁止执行改变工作区、暂存区、提交历史的 git 命令。

## 完成条件

1. `cd center-server && npx tsc --noEmit` 通过。
2. 报告写到 `.fxcode/cards/p6-backend-report.md`，最后一行严格为 `done: ...|verify: ...|pending: ...`。
