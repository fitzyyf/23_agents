# 项目 Agent 开工

成员用自然语言说明目标，可以提供已有证据。总管 按 `.fxcode/CONTRACT.md` 第 1.7 节判定意图。只问原因或检查时，查证并回答。修复已有缺陷时，复用已有规格。新增或改变行为时，进入需求分析。当前任务有新要求时，核对受影响的范围和证据。只有影响行动的关键歧义才向成员确认。对话中的「你」指整个团队（总管与全体成员），不是总管本人。

意图需要开发时，总管 按 `.fxcode/dev-team.md` 第 6 节最少配置派工，再推进已授权的阶段。每个执行者自己验证自己的产出：自己写测试，自己运行测试和 gate 命令。不设评审、复核、专职测试或验收角色。单会话不得代跑 P6 校验——gate 以 `.fxcode/board.log` 的 dispatch 事件为团队模式证据。需要业务裁决、高风险授权或 P8 交付签字时，向有权限的人提出请求。

1. 读项目的 `AGENTS.md`、`.fxcode/START.md` 和受派角色文件。成员给出 PRD、原型或功能需求描述时，先按 `.fxcode/intake.md` 接入，再进入 P1。规则全文 `.fxcode/CONTRACT.md` 按需查：运行 `node .fxcode/gate.mjs reading [阶段]` 取本阶段必读清单，不整篇读。
2. 读当前功能的需求、规格、设计、任务卡和对应测试。总管 按 `.fxcode/dev-team.md` 第 4.1.1 节运行通道判定命令并写 `channel` 事件，核对任务范围。
3. 当前任务有 `.fxcode/task.json` 时，从项目根运行 `node .fxcode/gate.mjs status`。核对阶段和证据缺口。进入下一阶段前运行校验。
4. 主动核验目标和前提。发现冲突时，用 `.fxcode/issue.md` 记录证据、原因、可验证的最小方案和价值裁决。高风险变更交有权限的人决定。
5. 开始 P6 前核对 P5 证据。每条 AC 先跑 `red <AC>`，再实现并跑 `green <AC>`。使用同一份测试和同一命令。
6. 无文件范围重叠的任务卡并行派工。接卡角色开工前对任务卡做接卡四项检查（逻辑自洽、边界范围、结构性稳定、概念清晰），见 `.fxcode/CONTRACT.md` 第 4.8.2 节。全部通过才开工，交付报告第一段写四项结论；任一项不通过时回报 `blocked:`，不开工。Rex 或 tmux 通道下，总管运行 `node .fxcode/team-terminal.mjs dispatch`。命令写入 `dispatch` 事件。其他通道由总管写入 `dispatch` 事件。总管收齐回报并核对四项结论齐全后收卡；`done`、`blocked` 事件为可选审计。收到 `blocked:` 时，总管修卡后重派，或上报御零使。
7. 交回任务前，记录实际执行的命令和结果。P5 由 system-architect 列设计争议点、逻辑歧义点和最小示意图，在「结论」段写 `待裁决：N`。N=0 时 system-architect 运行 `check p5`；N>0 时御零使逐项确认，登记成员运行 `attest p5 --by <成员>`，再运行 `check p5`。P6 由实现者在全部 AC 转绿后运行 `unit` 和 `check p6`。P7 由 e2e-dev 自写自跑，运行 `check p7`。P8 由御零使签字，总管 核对签字后运行阶段校验。所有产物先图后文，少字。

校验入口为 `node .fxcode/gate.mjs`。Hook 未加载时，由 Agent 直接用命令校验。
