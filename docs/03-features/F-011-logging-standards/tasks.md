# F-011 实施任务

| 任务 | 产物 | 验证 |
|---|---|---|
| 建立日志规范技能 | `skills/fx-log/` | 技能内容校验 |
| 登记默认共用技能 | `harness/src/shared-skills.mts` | 共用技能安装测试 |
| 接入规范文档表 | `spec/SPEC-STANDARD.md` | 条文核对 |
| 更新入口和发布文档 | `README.md`、`skills/fxcode-spec/SKILL.md`、`RELEASE.md`、`docs/03-features/F-009-skill-scope/` | 文档核对 |
| 增加内容与安装测试 | `tests/fx-log.test.mjs`、`tests/shared-skills.test.mjs` | 窄范围测试 |
| 运行完整回归 | 无新增产物 | `npm run typecheck`、`npm run build`、`npm test` |
