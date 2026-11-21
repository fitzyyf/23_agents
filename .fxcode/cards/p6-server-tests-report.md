# P6 服务端验收测试报告（tests/center-server.test.mjs）

任务卡：P6 测试角色。范围：AC-001、AC-002、AC-003、AC-004、AC-005、AC-007、AC-008。当前状态：完成，7/7 通过（连续 3 次运行稳定）。

## 产出

- `tests/center-server.test.mjs`：7 个顶层测试，名称精确为 `AC-001` … `AC-008`（无 AC-006，属 `tests/ui.e2e.mjs`）。
- 服务端启动方式（按协调定的接口契约）：确认 `center-server/dist/index.mjs` 存在后 `import createServer`，`createServer({ dbPath, token, cookieSecure: false })`，`server.listen(0)` 取随机端口，`fetch` 发真实 HTTP，每个测试独立临时 SQLite 文件，结束 `server.close()` 并删临时目录。
- 每个测试内置守卫断言：产物缺失时报「执行错误，不是有效红」，避免把环境问题当红。

## 断言覆盖对照

| AC | 覆盖的可观察断言（来源：spec.md 规则/异常边界/AC 场景、api.md、model.md） |
|---|---|
| AC-001 | 双事件 202 且 `accepted=2, duplicates=0`；events 表两行；重复 id 再交 202、`duplicates=2`、不增行；令牌缺失/错误 401 不落库；缺 operator 与非法 type 422 不落库；空数组与 501 条 422 |
| AC-002 | bootstrap 首次 201（data 仅 id/role/username，users 表 1 行）；重复 409；登录 200 + Cookie `center_session`、`HttpOnly`、`SameSite=Lax`、`Path=/`、`Max-Age=86400`，响应体不含口令；错误口令 401 且固定 `{"error":"invalid_credentials"}`，与账号不存在同体；缺 password 与短口令 422；登出 200 + `Max-Age=0` 且旧会话 401；连续失败 5 次后下一次 429 |
| AC-003 | dev002 项目列表仅含 fxcode-spec（deepEqual `[{id:"fxcode-spec",name:"fxcode-spec"}]`，name 取 id 已定案）；未授权项目看板 403；已授权看板 200；管理员返回全部项目；未登录 projects/board 401；看板项目不存在 404 |
| AC-004 | task 事件 202；projects/modules/task_cards/task_ac 行与键值逐一核对（卡 id `<project>:<feature>:<ac>`、每卡一行 task_ac、task 事件 task_id/ac_id 为 NULL）；step 按 ac 归属（events.task_id/verdict）；看板仅 AC-001 卡变 passed；无令牌提交 401 且卡数不变；无对应卡 step 422 不落事件；同名 AC 多张卡 step 422 不落事件 |
| AC-005 | passed 卡 state=passed、progress=100、passed/rework/total、last_event_time；无结论卡 state=not_started、progress=null；fail 卡 state=rework、progress=0；board_time 为字符串（默认视图与 canvas/list 两侧均断言）；canvas 与 list 视图同一性全字段比对，仅排除按请求计算的 board_time（见修复记录 2） |
| AC-007 | 8 类响应文本逐个扫描不含 TOKEN、口令、payload command/summary 标记、device host 标记；bootstrap/login/events/createUser/projects/board/users/grants 九处响应键白名单逐一核对（含 CardView 八字段） |
| AC-008 | 创建用户 201 + users/audit 各增一行 + 键白名单 + 响应无口令；重复账号 409 且审计不增；授权替换 200（`granted` 计算）+ grants 行精确替换 + 审计增行；过期 `expected_updated_at` 409 不写；不存在 user_id 422 不写；user_ids 非数组 422；缺 `expected_updated_at` 422；项目不存在 404；审计 detail_json 无口令明文；普通用户创建/授权/列表均 403 且行数不变；无会话 401 |

## 验证

| 命令 | 结果 |
|---|---|
| `node --check tests/center-server.test.mjs` | 语法通过 |
| dist 出现后首次 gate 命令（`HARNESS_REPORT=<不存在文件> node --test --test-reporter=./.fxcode/test-reporter.mjs tests/center-server.test.mjs`） | 6 pass / AC-004 fail，exit 1。失败为 `node:sqlite` null-prototype 行对象与断言写法不匹配（见修复记录 1），非产品缺陷 |
| 修复后同一 gate 命令，连续 3 次 | 3 次 exit 0，`AC-001…AC-008` 全部 pass（第三次报告含 7/7 outcome JSON） |

## 修复记录

| # | 位置 | 原因与依据 | 改动 |
|---|---|---|---|
| 1 | `rows()` 助手 | `node:sqlite` 的 `prepare().all()` 返回 null-prototype 行对象；本文件 `import assert from "node:assert/strict"`，其 `deepEqual` 即 `deepStrictEqual`，比对原型，键值相同的行对象与字面量不等。协调人定案：仅规范化 `rows()` 返回值，不改期望值、不放宽断言 | `db.prepare(sql).all().map((r) => ({ ...r }))`，附注释说明；单点覆盖全部数据库行比对 |
| 2 | AC-005 视图同一性比对 | 原断言对 canvas/list 两次独立 GET 做整份 deepEqual。实测失败差异仅 board_time 相差 1ms（actual `…025Z` vs expected `…026Z`）；直接探测 dist 服务确认三个视图均每请求重算 board_time（连续四次 243/245/246/247ms）；api.md 明确 board_time 为「服务端计算值，不落库」。两次独立请求的按请求时间戳必然可能不同，属过度断言 | 比对取响应 `.data`，排除 `board_time` 字段；两侧各补一条 `typeof board_time === "string"`；其余字段（project_id、modules、全部卡字段）保持全量 deepEqual。未放宽规格要求的任何断言 |

## 移交实现的接口契约（本测试已按此写死）

| 项 | 约定 |
|---|---|
| 入口 | `center-server/dist/index.mjs` 导出 `createServer({ dbPath, token, cookieSecure })`，返回 `http.Server` |
| 环境语义 | `dbPath` 对应 `CENTER_DB_PATH`、`token` 对应 `FXCODE_CENTER_TOKEN`（服务端内部如何接环境变量由实现定，测试直接传参） |
| 表名 | `model.md`「数据库表」：users/sessions/projects/grants/modules/task_cards/task_ac/events/audit |
| 行为口径 | `spec.md` 行为规则 1–13、异常边界表；状态枚举 `passed/active/rework/not_started`；`progress` 无结论为 `null` |

## 口径定案（掌门 2026-11-21，已同步文档）

| 编号 | 定案 | 测试落点 |
|---|---|---|
| Q-1 | `projects.name` 取 `projects.id`；api.md 示例已改为 `"fxcode-spec"`（spec-owner 已改） | AC-003 断言收紧为 deepEqual `[{ id: "fxcode-spec", name: "fxcode-spec" }]` |
| Q-2 | 仅口令校验失败计入连续失败；422 字段错误不计入（spec.md 规则 5 已改） | AC-002 锁定序列本就按此写（422 夹在失败链之外），无需改动 |

done: tests/center-server.test.mjs 完成 7 用例并全部通过；修复 rows() null-prototype 规范化（协调定案）与 AC-005 board_time 过度断言（证据见修复记录 2）|verify: gate 命令连续 3 次 exit=0、7/7 pass；node --check 通过|pending: 无（AC-006/009 归 ui.e2e，不在本卡范围）
