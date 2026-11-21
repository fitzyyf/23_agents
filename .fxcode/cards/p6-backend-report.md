# P6 后端实现报告（F-004 任务中心）

- 任务编号：F-004-P6-BACKEND
- 角色：后端实现者（impl-001）
- 日期：2026-11-21

## 1. 交付物（均在授权文件范围内）

- `center-server/package.json`、`package-lock.json`、`tsconfig.json`：Node 22 + TS strict 构建配置，`npm run build` 产出 `dist/`。
- `center-server/src/config.mts`：配置解析；令牌只从环境变量/入参读取，不落盘、不进日志。
- `center-server/src/http.mts`：HTTP 内核（路由匹配、5MB 请求体上限、Cookie 解析、统一错误体 `{error}`、日志只含方法/路径/状态码/耗时/错误码）。
- `center-server/src/index.mts`：全部业务逻辑与 `createServer({dbPath, token, cookieSecure})` 导出，返回未 listen 的 http.Server。
- `center-server/dist/`：tsc 产出 `index.mjs`、`http.mjs`、`config.mjs`（协调者已授权编译）。

## 2. 验证结果

- 编译：`cd center-server && npx tsc -p tsconfig.json`，exit 0，产出三文件。
- 全量测试：`HARNESS_REPORT=<tmp> node --test --test-reporter=./.fxcode/test-reporter.mjs tests/center-server.test.mjs`
  - 结果：7 用例中 6 过 1 挂（AC-001/002/003/005/007/008 pass，AC-004 fail）。
  - 用时约 1 秒（含 PBKDF2 210000 迭代全部登录路径）。

## 3. AC-004 失败根因（已定性，归属测试侧）

- 失败点：`tests/center-server.test.mjs:296` 附近，测试助手 `rows()` 直接把 `node:sqlite` 返回的行对象喂给 `assert.deepEqual`；node:sqlite 行对象的原型为 null，与普通对象字面量原型不等，`deepStrictEqual` 判不等。
- 服务端无法修：行对象原型由 node:sqlite 决定，服务端只能读，不能改返回原型。归属测试角色：断言处用 `{ ...r }` 规范化后再比。
- 已按协调者指示不动测试，等待测试角色修复。

## 4. 门禁红绿证据状态

- 当前未产生任何 p6 红绿证据。原因：gate 取红/绿要求「目标用例 fail、其余全部 pass」（绿要求全过），而 AC-004 当前因测试侧断言方式失败，全部 AC 的红绿取证被连带阻塞。
- 取证顺序（测试修复后执行）：AC-001 → AC-004 → AC-002 → AC-3 → AC-005 → AC-007 → AC-008。
- 另一项外部阻塞：`tests/ui.e2e.mjs` 尚未落盘，AC-005/AC-007 取红需要该文件存在（gate 的 testInputs 快照不允许缺文件）。

## 5. Pending

1. 测试角色修复 `tests/center-server.test.mjs` 的行对象规范化（`{ ...r }`），AC-004 转绿。
2. 全部 7 用例绿后，逐 AC 红绿取证并把对应分节从 `index.mts` 迁入 `db.mts`/`auth.mts`/`projects.mts`/`admin.mts`（AC-001/004 → db.mts；AC-002 → auth.mts；AC-3 → projects.mts;AC-008 → admin.mts；events.mts/board.mts 需 ui.e2e.mjs 落盘后才能取红建文件）。
3. `tests/ui.e2e.mjs` 落盘后：AC-005 → board.mts、AC-007 → events.mts 取红建文件，迁移后补绿 AC-001/004/005。
4. AC-007 取绿还需前端 `center-web/src/App.tsx`。
5. 最终 `node .fxcode gate.mjs status` 收口 p6（需前端 AC-006 一并绿）。

done: center-server 骨架与全部服务端逻辑完成并产出 dist，测试 6/7 过（AC-001/002/003/005/007/008 pass，AC-004 fail 根因在测试侧 null-prototype 断言，归属测试角色）；verify: npx tsc -p tsconfig.json → exit 0；node --test --test-reporter=./.fxcode/test-reporter.mjs tests/center-server.test.mjs → 6 pass 1 fail（AC-004，tests/center-server.test.mjs:296 前后）；pending: 测试角色修 :296 行对象规范化后重跑全绿，再逐 AC 取红绿证据并按 AC 迁移模块（events.mts/board.mts 另需 tests/ui.e2e.mjs 落盘，AC-007 绿另需 App.tsx），最后 gate.mjs status 收口 p6。
