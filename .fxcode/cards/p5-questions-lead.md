# P5 疑问与未闭环逻辑收集卡（掌门亲做）

- 任务编号：p5-questions-lead
- 阶段：P5 设计确认
- 角色：team-lead（掌门亲做。按新工作秩序，报告只收集疑问和缺口，交项目负责人确认）
- 功能：F-004-center-ui 任务中心 UI 与管理端
- 前置：`node .fxcode/gate.mjs status` 显示最新有效阶段 p4；CONTRACT.md 第 9 章已改为疑问清单模式

## 1. 目标

读取当前设计产物，生成 `review-design.md` 五段报告：评审范围、疑问清单、未闭环逻辑、最小文本示意图、人确认记录。不写产品代码。不裁定通过或需改。不运行 `attest p5`。

## 2. 可改文件清单（仅这些）

- `.fxcode/features/F-004-center-ui/review-design.md`（改写为新秩序报告）
- `.fxcode/features/F-004-center-ui/review-design-round2.md`（可选：原样另存当前第二轮复审报告，保留历史）
- `.fxcode/cards/p5-questions-lead-report.md`（本卡报告）

只读：`need.md`、`spec.md`、`model.md`、`design.md`、`api.md`、`tasks.md`、`ui-prototype.html`、`.fxcode/product/term.md`、`.fxcode/product/backlog.md`、F-003 的 `spec.md` 与 `design.md`、`.fxcode/task.json`、`.fxcode/CONTRACT.md`。

## 3. 报告内容规则

1. 评审范围列出核对文档的路径与状态。旧复审报告另存为 `review-design-round2.md` 后，当前报告只保留新秩序内容。
2. 疑问清单只列无法从规格、模型、契约直接判定的事项。每条写：编号 Q-001…、设计位置（文件:行号）、疑问原文、为什么需要人确认。
3. 未闭环逻辑只列规格中承诺但设计未写清的行为。每条写：编号 U-001…、涉及 AC、缺口位置（文件:行号）、当前字段或规则、需要补齐的行为。
4. 最小示意图只用文本符号。只画已说定的实体与流向：成员上报、事件接收、项目、模块、任务卡、验收条件、进度。不新增框、字段、状态或名字。
5. 人确认记录为每个 Q/U 编号留一行：`确认 / 改为 X / 待补证据`。掌门不代填。

## 4. 出口条件

1. `review-design.md` 五段齐全，条目有位置和证据。
2. 不运行 `attest p5`、`check p5`。
3. 报告写入 `.fxcode/cards/p5-questions-lead-report.md`，末行 `done: <结果>`。

## 5. 禁止事项

- 不写「通过 / 需改 / 驳回」结论。
- 不改只读文件。
- 不写阶段证据 JSON。
- 不执行改变工作区、暂存区、提交历史的 git 命令。
- 不读取或输出任何密钥、口令、令牌。
- 不写产品代码。

报告路径：`.fxcode/cards/p5-questions-lead-report.md`
