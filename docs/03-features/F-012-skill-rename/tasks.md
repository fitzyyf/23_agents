# F-012 实施任务

| 任务 | 产物 | 验证 |
|---|---|---|
| 重命名自研技能目录和元数据 | `skills/fx-*` | 目录与元数据核对 |
| 迁入端到端测试技能 | `skills/fx-e2e-test/` | 技能内容与脚本检查 |
| 更新默认与按需技能清单 | `harness/src/shared-skills.mts` | 共用技能安装测试 |
| 实现用户级旧名迁移 | `harness/src/shared-skills.mts` | `tests/shared-skills.test.mjs` |
| 实现项目级旧名迁移 | `harness/src/install.mts` | `tests/project-skills.test.mjs`、`tests/harness.test.mjs` |
| 更新测试与内容校验 | `tests/*.test.mjs` | 窄范围测试 |
| 同步规范、README、发布说明和变更记录 | `spec/`、`README.md`、`RELEASE.md`、`CHANGELOG.md` | 文档核对 |
| 运行完整回归 | 无新增产物 | `npm run typecheck`、`npm run build`、`npm test` |
