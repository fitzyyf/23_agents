# 开发规范入口

本项目使用 `.fxcode/` 中的开发规范。开工前按下列顺序读取。

1. `.fxcode/START.md`：开工步骤和意图判定。
2. `.fxcode/CONTRACT.md`：规范全文，阶段 P1 至 P8。按需查：`node .fxcode/gate.mjs reading [阶段]` 取本阶段必读清单，不整篇读。
3. `.fxcode/dev-team.md`：组队、派工和收工。角色身份由任务卡的「角色」段给出。
4. `.fxcode/rules.md`：Agent 行为规则（定案、图示、汇报、文档语言）。

不可违：

- 无证据，不算完成。证据由 `node .fxcode/gate.mjs` 写入，Agent 无权写。
- 没有规格不写代码。行为不在规格中视为未约定。
- 接卡先做四项检查。不通过先回报，不开工。
- 需要开发时必须按 `.fxcode/dev-team.md` 组队派工。team-lead 只派工，不写代码、不写测试。

查看当前阶段：`node .fxcode/gate.mjs status`。Hook 未加载时，直接运行该命令校验。
