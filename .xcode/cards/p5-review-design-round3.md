# P5 设计第三轮复审卡

- 任务编号：p5-round3
- 阶段：P5 设计复审
- 角色：design-reviewer（本次任务你任 design-reviewer）
- 功能：F-004-center-ui 任务中心 UI 与管理端
- 前置：`node .fxcode/gate.mjs status` 显示最新有效阶段 p4；P5 复审 13 项问题已修订

## 1. 目标

独立复核修订后的设计文档本身：完整性、可实现性、与 `spec.md` 一致、风险。不参与 P3、P4 文档的改稿。结论只有通过或不通过。

## 2. 可改文件清单（仅这些）

- `.fxcode/features/F-004-center-ui/review-design.md`（改写为第三轮复审报告，四段：评审范围、逐条结论、问题清单、结论）
- `.fxcode/features/F-004-center-ui/review-design-round2.md`（可选：把现有第二轮复审内容原样另存，保留历史证据）
- `.fxcode/features/F-004-center-ui/review-design.json`（只由 `node .fxcode/gate.mjs attest p5 --by design-reviewer` 生成，Agent 不手写）
- `.fxcode/cards/p5-review-design-round3-report.md`（本卡报告）

只读：`need.md`、`spec.md`、`model.md`、`design.md`、`api.md`、`tasks.md`、`ui-prototype.html`、`.fxcode/product/term.md`、`.fxcode/product/backlog.md`、`.fxcode/task.json`、F-003 的 `spec.md` 与 `design.md`、`.fxcode/CONTRACT.md`。

## 3. 必查项

### 3.1 上一轮 13 项未关闭问题，逐项关闭

高：P5-23。
中：P5-24、P5-25、P5-26、P5-27、P5-28、P5-01、P5-03、P5-13。
低：P5-29、P5-30、P5-05、P5-21。

每项写「关闭 / 未关闭」和证据位置（文件:行号）。未关闭项单列问题编号。

### 3.2 契约检查项

M-9.3.1 每条 AC 在设计有落点；M-9.3.2 `design.md` 六段齐全；M-9.3.3 `api.md` 每条接口四段齐全且状态码与业务响应一致；M-9.3.4 状态机有进入/退出与非法处置；M-9.3.5 事务不跨聚合；M-9.3.6 每个异常有返回与日志；M-9.3.7 埋点位置与事件名已在 `spec.md` 登记；M-9.3.8 任务有优先级与可判定完成条件；M-9.3.9 不含未定义术语；M-9.3.10 与 `spec.md` 无冲突。

逐项给通过 / 需改 / 驳回 / 不适用，并写出依据位置。

### 3.3 额外核对

- 一卡一 AC：`task.acs` 每元素建卡，卡 id `<project_id>:<feature>:<ac_id>`；`step.ac` 按项目唯一匹配；无卡或多卡返回 422。
- 状态与进度：无结论为「未开始」且进度 `null`；单 AC 已通过为「通过」100%；原型卡片数据不得出现 `active` 与 `passed=1,total=1` 并存。
- AC-008：管理员维护与审计有独立 AC，`tasks.md`、`.fxcode/task.json` 的 `acceptance` 与 `checks` 映射一致。
- 并发取值：看板顶层时间字段为 `board_time`，授权读取接口返回落库 `updated_at`。
- 原型四态文案、状态图标与文字、进度字段与 `api.md` 一致。
- D-004-01、D-004-02、D-004-03、D-004-04 已终审并写入 `backlog.md`。

## 4. 出口条件

1. `review-design.md` 四段齐全，13 项逐项有关闭结论，每个检查项有结论与依据。
2. 结论「通过」且无未处理问题时，运行 `node .fxcode/gate.mjs attest p5 --by design-reviewer`，再运行 `node .fxcode/gate.mjs check p5` 与 `node .fxcode/gate.mjs status`，把输出写入报告。
3. 结论「需改」或「驳回」时，写清问题编号、位置、严重度、处置、责任人；不运行 `attest p5`，不运行 `check p5`。
4. 报告写入 `.fxcode/cards/p5-review-design-round3-report.md`，末行 `done: <结果>` 或 `blocked: <原因>`。

## 5. 禁止事项

- 不改 `need.md`、`spec.md`、`model.md`、`design.md`、`api.md`、`tasks.md`、`ui-prototype.html`、`term.md`、`backlog.md`、`.fxcode/task.json`。
- 不写阶段证据 JSON（只由 gate.mjs 生成）。
- 不执行改变工作区、暂存区、提交历史的 git 命令（`attest`/`check` 写证据文件除外）。
- 不执行任何 rex 命令。
- 不读取或输出任何密钥、口令、令牌。
- 不改产品代码。本阶段没有产品代码。

报告路径：`.fxcode/cards/p5-review-design-round3-report.md`
