# 卡：INTAKE-F-ALL-DE　接入覆盖复核

**结论：独立复核 PRD 接入是否漏段、错拆、把推断写进范围。只出复核意见，不改接入产物。**

## 角色定义

domain-expert。身份见 `.fxcode/roles/domain-expert.md`。不得是接入卡的执行者。

## 任务描述（5W2H）

| 项 | 内容 |
|---|---|
| What | 逐段核对原件与 `source-map.md`、`need.md` |
| Who | domain-expert |
| When | INTAKE 完成后，P1 之前 |
| Where | 只写报告文件 |
| Why | 遗漏的段落在 P9 才暴露，返工成本最高 |
| How | 原件逐段对照；抽查 `need.md` 每句来源 |
| How much | 全部需求段落；每份 `need.md` 全部范围条目 |

## 范围（MECE）

| 类 | 文件 |
|---|---|
| 只读 | 原件、`prd.md`、`source-map.md`、`backlog.md`、`need.md`、`prototype-map.md` |
| 可写 | `.fxcode/cards/INTAKE-F-ALL-DE-report.md` |
| 禁止 | 其他全部文件 |

## 判定标准（演绎）

- 大前提：`intake.md` M-I.9.3、M-I.9.4、M-I.9.7。
- 小前提：本次接入的映射表、草稿和原型盘点。
- 结论：逐条列「一致 / 冲突 / 缺口」，每条带段落编号。

## 执行（OODA）

1. 观察：读原件，不读执行者的推理过程。
2. 判断：对照映射表找漏段、错分类、错去向。
3. 决策：每个问题写证据和建议。
4. 行动：写报告。

## 报告

表格：| 编号 | 段落 | 结论（一致/冲突/缺口） | 证据 | 建议 |。末行 `done: …` 或 `blocked: …`。
