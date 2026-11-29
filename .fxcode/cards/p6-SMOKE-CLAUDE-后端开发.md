# 卡：p6-SMOKE-CLAUDE-后端开发

结论：后端开发 在 p6 交付 `.fxcode/cards/p6-SMOKE-CLAUDE-后端开发-report.md`。

## 阶段与 AC
p6；范围 SMOKE-CLAUDE；任务 无，原因：本阶段产出不在 tasks.md；依赖 无

## 角色
后端开发，会话 后端开发-002。职责一句话：完成本卡冒烟验证，证明组队派工链路可用。可改文件与做与不做见「文件范围」与「要求与约束」。

## 要求与约束
- 真实要求：本卡只验证派工链路。读完本卡、完成接卡四项检查后，写报告文件即可，不改任何代码。
- 不变量与硬约束：只写自己的报告文件；不执行任何 Git 命令。
- 失败路径：无法写报告文件时，末行写 `blocked:` 说明原因。

## 文件范围
| 类 | 文件 |
|---|---|
| 只读 | `.fxcode/CONTRACT.md` 第 4.8.2 节 |
| 可写 | `.fxcode/cards/p6-SMOKE-CLAUDE-后端开发-report.md` |
| 禁止 | 其他一切文件。不执行改变工作区、暂存区、提交历史的 Git 命令 |

## 自验命令
`test -s .fxcode/cards/p6-SMOKE-CLAUDE-后端开发-report.md && echo OK`

## 出口条件
- `.fxcode/cards/p6-SMOKE-CLAUDE-后端开发-report.md` 存在且非空；第一段含接卡四项检查结论；末行为 `done: <完成内容>`。

## 报告
写 `.fxcode/cards/p6-SMOKE-CLAUDE-后端开发-report.md`。第一段写接卡四项检查结论。正文写完成内容、自验命令和结果。末行 `done: …` 或 `blocked: …`。

## 接卡检查
开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查本卡。任一项不通过时不开工，立即回报。
