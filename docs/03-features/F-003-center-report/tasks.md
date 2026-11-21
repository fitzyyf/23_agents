# F-003 任务拆解

功能：任务中心上报（opt-in）。规格见 `spec.md`，设计见 `design.md`。

## 任务 1：center.mts 模块（AC-003、AC-004、AC-005）

- 新建 `harness/src/center.mts`：`readConfig`、`envelope`、`report`（发送 + 队列 + task 去重）。
- 测试先行：`tests/harness.test.mjs` 新增信封字段、离线降级、续传用例（先红）。
- 完成标准：无配置时 `report` 直接返回；`gate.mjs` 引入后现有 12 个测试不回归。

## 任务 2：gate.mts 接入（AC-003、AC-005）

- `check`、`attest`、`red`、`green`、`status` 成功路径调用上报；`verify`、`hooks`、`git`、`selfcheck`、`hook before/after` 不上报。
- 验证前置条件在 `main()` 成功分支尾部统一调用，异常路径（exitCode=1）不产生事件。
- 完成标准：`status` 输出与现状一致；上报失败不影响退出码。

## 任务 3：install.mts 参数与配置（AC-001、AC-002）

- `--center <url>`、`--center-project <id>`：URL 非 http/https 或只给 `--center-project` 时安装失败。
- 开启时候选文件加 `.fxcode/center.json`；报告新增 `center.state`（`configured` / `not-requested`）。
- 已有 `center.json` 且内容一致 → `reused`；不一致 → 冲突（走现有 conflict 流程）。
- `--help` 文本同步。
- 完成标准：默认安装不写配置、不建 telemetry 目录。

## 任务 4：构建、回归与文档

- `npm run build` 重建 `harness/dist/`；`npm test` 全绿。
- `spec/SPEC-STANDARD.md` 新增「任务中心上报」一节（放在第 15 章后，作为 15.7–15.9，保持章号不变）；README 安装参数表加一行。
- 完成标准：selfcheck 通过；文档与行为一致（行为句带代码锚点）。

## 顺序与依赖

任务 1 → 任务 2、3（并行，文件范围不重叠）→ 任务 4。全程 TDD：先红后绿。
