# P5 设计评审卡

- 任务编号：p5-review-design
- 阶段：P5 设计评审
- 角色：design-reviewer（本次任务你任 design-reviewer）
- 功能：F-004-center-ui 任务中心 UI 与管理端
- 前置：P4 证据 pass（`node .fxcode/gate.mjs status` 核对）

## 1. 目标

独立复核 F-004 的设计文档本身：完整性、可实现性、与 spec.md 一致、风险。不参与 P3、P4 设计。

## 2. 可改文件清单（仅这些）

- `.fxcode/features/F-004-center-ui/review-design.md`（新建，四段：评审范围、逐条结论、问题清单、结论）
- `.fxcode/features/F-004-center-ui/review-design.json`（由 `node .fxcode/gate.mjs attest p5 --by design-reviewer` 生成，Agent 不手写）

只读：`need.md`、`spec.md`、`model.md`、`design.md`、`api.md`、`tasks.md`、`ui-prototype.html`、`.fxcode/product/term.md`、`.fxcode/product/backlog.md`。

## 3. 检查项（逐项给通过/需改/驳回/不适用依据）

M-9.3.1 每条 AC 在设计有落点；M-9.3.2 design.md 六段齐全；M-9.3.3 api.md 每条接口四段齐全且状态码一致；M-9.3.4 状态机有进入/退出与非法处置；M-9.3.5 事务不跨聚合；M-9.3.6 每个异常有返回与日志；M-9.3.7 埋点位置与事件名已在 spec 登记；M-9.3.8 任务有优先级与可判定完成条件；M-9.3.9 不含未定义术语；M-9.3.10 与 spec.md 无冲突。

另外核对：原型四态（加载、空、失败、无权限）与 spec 异常边界一致；状态图标与文字齐全；进度字段与 api.md 一致（state/progress/passed/rework/total，progress 可为 null）；D-004-01/02/03 三项高风险终审是否已列为阻塞 P6 的条件。

## 4. 出口条件

1. `review-design.md` 四段齐全，每个检查项有结论，结论为「通过」时无未处理问题。
2. 结论若为「需改」或「驳回」，写清问题编号、位置、严重度、处置、责任人；不要自行放行。
3. 通过后运行：`node .fxcode/gate.mjs attest p5 --by design-reviewer` 与 `node .fxcode/gate.mjs check p5`。
4. 报告写入 `.fxcode/cards/p5-review-design-report.md`，末行 `done: <结果>` 或 `blocked: <原因>`。

## 5. 禁止事项

- 不改产品代码、不改 design/spec/model/api/tasks/原型。
- 不写阶段证据 JSON（由 gate.mjs 生成）。
- 不执行改变工作区、暂存区、提交历史的 git 命令。
- 不读取或输出任何密钥、口令、令牌。

报告路径：`.fxcode/cards/p5-review-design-report.md`
