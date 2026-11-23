# 卡：INTAKE-F-ALL-SO

结论：spec-owner 在 INTAKE 把 `<原件路径>` 转成来源映射、需求池和每个功能的 `need.md` 草稿。不写 AC、方案和代码。

## 阶段与 AC
INTAKE（P1 之前）；无 AC，本卡只产出需求输入。

## 角色
spec-owner，会话 <会话名>。身份见 `.fxcode/roles/spec-owner.md`。规则见 `.fxcode/intake.md` 第 3 节（模式 A）或第 4 节（模式 B）。domain-expert 提供业务口径；御零使定疑点。

## 要求与约束
- 真实要求：P1 需要可追溯的需求输入。原件每个需求段落都有去向。
- 不变量与硬约束：`need.md` 每句事实可追溯到段落编号或成员确认。推断只进疑点。疑点每轮最多 10 项。
- 失败路径：原件缺失或无法读取时，回报 `blocked:`，不凭记忆补写。

## 文件范围
| 类 | 文件 |
|---|---|
| 只读 | `.fxcode/product/sources/**`、原型原件、`.fxcode/CONTRACT.md`、`.fxcode/intake.md` |
| 可写 | `.fxcode/product/prd.md`、`source-map.md`、`term.md`、`backlog.md`、`.fxcode/features/*/need.md` |
| 禁止 | 源码、测试、`.fxcode/evidence/**`、`task.json`、`spec.md` 及之后的阶段产物。不执行改变工作区、暂存区、提交历史的 Git 命令 |

## 自验命令
无 gate 命令。按 `intake.md` M-I.9.3 逐段核对 `source-map.md` 覆盖核对表。

## 出口条件
- `source-map.md` 覆盖核对表「无去向」为 0。
- 每个功能有 `need.md` 草稿，疑点写明选项和推荐。

## 报告
写 `.fxcode/cards/INTAKE-F-ALL-SO-report.md`。第一段写接卡四项检查结论。正文写功能清单、段落覆盖数、疑点数（按功能）、需要御零使先定的 10 项。末行 `done: …` 或 `blocked: …`。

## 接卡检查
开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查本卡。任一项不通过时不开工，立即回报。
