# 开发规范入口

本项目使用 `.fxcode/` 中的开发规范。开工前按下列顺序读取。

1. `.fxcode/START.md`：开工步骤和意图判定。
2. `.fxcode/CONTRACT.md`：规范全文，阶段 P1 至 P10。
3. `.fxcode/dev-team.md`：组队、派工和复核隔离。
4. `.fxcode/roles/`：受派角色的身份文件。

三条不可违：

- 无证据，不算完成。证据由 `node .fxcode/gate.mjs` 写入，Agent 无权写。
- 没有规格不写代码。行为不在规格中视为未约定。
- 实现者不得复核自己的产出。

查看当前阶段：`node .fxcode/gate.mjs status`。Hook 未加载时，直接运行该命令校验。
