# F-012 验证记录

验证日期：2026-12-12。

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过，更新 `harness/dist` |
| `node --test tests/shared-skills.test.mjs tests/project-skills.test.mjs tests/harness.test.mjs tests/fx-ui.test.mjs tests/fx-e2e-test.test.mjs` | 56 项通过，0 项失败 |
| `npm test` | 76 项通过，0 项失败 |
| `git diff --check` | 通过，无空白错误 |
| `python3 -B skills/fx-e2e-test/scripts/*.py --help` | 三个脚本均返回 0，由 `tests/fx-e2e-test.test.mjs` 覆盖 |

## 覆盖结果

| 验收项 | 结果 |
|---|---|
| AC-001 命名一致 | 通过。自研技能目录名与元数据名称一致，均以 `fx-` 开头 |
| AC-002 默认范围 | 通过。默认安装七项，包含 `fx-spec`、`fx-ui` 和 `fx-log` |
| AC-003 按需技能 | 通过。`fx-deconstruct`、`fx-user-manual`、`fx-e2e-test` 可按名安装 |
| AC-004 用户级迁移 | 通过。干净受管旧名技能迁移到新名；预览不移动；本地修改保留并报告 |
| AC-005 项目级迁移 | 通过。旧名正文和宿主入口按基线清理；有额外文件时正文和入口保留 |
| AC-006 端到端技能 | 通过。内容覆盖 L0–L3、浏览器驱动、取证、报告和 JSON 契约；三个脚本可执行 `--help` |
| AC-007 文档同步 | 通过。README、发布说明、变更记录和功能文档使用新名 |

## 未验证项

- 未在真实已安装旧名技能的用户目录执行迁移。测试在临时用户目录模拟受管旧名副本。
- 未在真实已接入旧名项目技能的项目执行升级。测试在临时项目模拟旧正文和旧宿主入口，验证清理与保留。
- 未实际运行一轮端到端测试或生成离线 HTML 报告。只验证脚本入口、内容契约和旧名清理。
