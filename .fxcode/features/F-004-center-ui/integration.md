# F-004 集成点验记录（p7 · Linear 风格重写版）

本文记录 p7 阶段的真实链路集成点验：前端 ↔ 服务端接口、构建产物与服务启动、自动刷新链路。点验在临时库与自起服务的独立环境中进行，点验结束后环境已清理。

## 1. 集成点清单

### 1.1 前端 ↔ 服务端接口

| 接口 | 点验方式 | 结果 |
|---|---|---|
| `POST /api/v1/bootstrap/admin` | 浏览器首次引导表单提交 | 通过。返回 201 并自动登录进看板 |
| `POST /api/v1/auth/login` | 接口复核（管理员会话换取 Cookie） | 通过。返回 200 与会话 Cookie |
| `POST /api/v1/auth/logout` | 自动化套件（`tests/center-server.test.mjs` 行为规则 6 断言） | 通过。会话失效，Cookie `Max-Age=0` |
| `GET /api/v1/projects` | 浏览器登录后项目选择器与接口复核 | 通过。返回 `fxcode-spec`。调用时机偏差见第 3.3 节 |
| `POST /api/v1/events` | curl 经真实接口注入事件 | 通过。两批 202。同名 AC 匹配多卡的一批被 422 拒绝且事务回滚（行为规则 11 实证） |
| `GET /api/v1/projects/:project_id/board` | 浏览器看板与列表视图消费 | 通过。统计条、四列、卡片字段与规格一致 |
| `GET /api/v1/projects/:project_id/tasks/:task_id/detail` | 浏览器详情抽屉消费 | 通过。验收条件、参与 Agent、关联事情（时间降序）齐全 |
| `GET /api/v1/admin/users` + `POST /api/v1/admin/users` | 浏览器管理员页新建用户 dev001 | 通过。用户表新增一行，接口复核 `id=2, role=user` |
| `GET /api/v1/admin/projects/:project_id/grants` + `PUT` 同路径 | 浏览器管理员页勾选 dev001 并保存 | 通过。接口复核 `user_ids=[2]`，`updated_at` 更新 |

事件注入明细（全部经真实接口，未向页面塞演示数据）：

| 批次 | 内容 | 结果 |
|---|---|---|
| 1 | task（`feature=F-003, acs=[AC-001, AC-002]`）＋ step（`AC-001, pass`） | 202，2 条入库 |
| 2 | task（`feature=F-004, acs=[AC-002]`）＋ step（`AC-002, fail`） | 422。AC-002 同名匹配两张卡，整批回滚 |
| 3 | task（`feature=F-004, acs=[AC-005]`）＋ step（`AC-002, fail`） | 202。看板变为通过 1、返工 1、未开始 1 |

### 1.2 构建产物与服务启动

| 项 | 内容 |
|---|---|
| 服务端产物 | `center-server/dist/`（`index.mjs`、`http.mjs`、`config.mjs`）。配置只来自环境变量：`CENTER_DB_PATH`、`CENTER_PORT`、`CENTER_HOST`、`FXCODE_CENTER_TOKEN`、`CENTER_COOKIE_SECURE` |
| 前端产物 | `center-web/dist/`（`index.html` + `assets/index-CTKd7w5m.js` + `assets/index-BM_QzayW.css`）。产物内打包 `lucide-react` 图标库（图标化小轮次，2026-11-30 复核） |
| 静态服务 | `vite preview` 代理 `/api` 到 `CENTER_ORIGIN`（`center-web/vite.config.ts` 的 `server.proxy`，preview 继承） |
| 监听地址 | `vite preview` 实际绑定 `[::1]:18788`（IPv6）。`127.0.0.1` 拒绝连接，浏览器以 `http://localhost:18788/` 访问正常 |
| 数据隔离 | 服务端使用临时 SQLite 库，点验结束后已删除 |

### 1.3 自动刷新链路

| 项 | 观察结果 |
|---|---|
| 5 秒循环 | 项目选中后，顶栏更新时间在无操作情况下由 00:22:19 推进到 00:25:06（截图与 DOM 快照留痕），看板、列表、抽屉数据同源更新 |
| 手动刷新 | 与设计口径的偏差见第 3.3 节。按钮存在性由 `tests/ui.e2e.mjs` 断言（顶栏含「刷新」按钮与更新时间） |
| 失败处置与不可见暂停 | 由 `tests/ui.e2e.mjs` 刷新循环用例覆盖（覆写间隔常量，不依赖长睡眠） |

## 2. 运行环境与命令

| 项 | 值 |
|---|---|
| 数据库 | 临时目录下 SQLite 库（点验后已删除） |
| 服务端口 | 服务端 18787，前端 preview 18788（均为空闲端口） |
| 浏览器 | browser-use `control-browser` 技能，视口 1440 × 900 |
| 令牌与口令 | 测试环境随机令牌与口令，不入档 |

```sh
# 服务端（自起，独立于已有服务）
CENTER_DB_PATH=<临时库> FXCODE_CENTER_TOKEN=<测试令牌> CENTER_PORT=18787 \
  node center-server/dist/index.mjs

# 前端静态产物（另一空闲端口，代理 /api 到服务端）
cd center-web && CENTER_ORIGIN=http://127.0.0.1:18787 npx vite preview --port 18788

# 浏览器访问
http://localhost:18788/
```

合并测试命令（与 `.fxcode/task.json` 的 p7 配置一致）：

```sh
HARNESS_REPORT=<报告路径> node --test --test-reporter=./.fxcode/test-reporter.mjs \
  tests/center-server.test.mjs tests/ui.e2e.mjs
```

## 3. 结果与日志摘要

### 3.1 合并套件

- 命令：第 2 节合并测试命令（无 `UI_FOCUS`）。
- 结果：退出码 0。13 个用例全部通过：AC-001 至 AC-005、AC-007、AC-008（服务端套件）、F-006-AC-001 至 F-006-AC-005、AC-006（界面套件合并运行补位）。p7 指定的 AC-005、AC-006、AC-007、AC-008 四条用例全部出现且通过。
- 日志：自定义报告器把结果写入 `HARNESS_REPORT` 路径，标准输出为空属预期。正式阶段证据由 `node .fxcode/gate.mjs check p7` 生成，见 `.fxcode/evidence/p7/F-004-center-ui/`。

### 3.2 浏览器点验

六条路径全部通过，截图存于 `acceptance/`（10 张）。逐路径结果与截图见 `acceptance.md`。

### 3.3 观察到的设计口径偏差（遗留，不阻塞）

- 现象：登录后项目清单为空时，经事件接口新建的项目在点击顶栏「刷新」后不出现在项目选择器；重载页面后才出现。
- 实现口径：项目清单只在页面挂载（登录后）与「项目不存在」重试时拉取；手动刷新一轮只请求 board 与已打开抽屉的 detail。
- 依据比对：实现与 `design.md` 第 4.1 节「刷新范围：每轮刷新 GET /board 与已打开抽屉的 detail」、第 3 节顺序图刷新循环体（不含 `/projects`）、`spec.md` 行为规则 16（刷新范围＝看板与详情）一致。`design.md` 第 3 节接口表第 4 行把 `GET /api/v1/projects` 调用时机写作「登录后与手动刷新」，与同文档第 4.1 节和顺序图自相矛盾。
- 结论：实现符合规格与设计主口径；`design.md` 第 3 节该单元格为陈旧措辞，建议系统架构师在后续文档修订中对齐。不构成 AC 违背，登记为遗留项。
