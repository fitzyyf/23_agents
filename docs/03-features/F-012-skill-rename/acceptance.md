# F-012 验证记录

验证日期：2026-12-12。

| 检查 | 结果 |
|---|---|
| `npm run typecheck` | 通过 |
| `npm run build` | 通过，更新 `harness/dist` |
| `node --test tests/shared-skills.test.mjs tests/project-skills.test.mjs tests/harness.test.mjs tests/fx-ui.test.mjs tests/fx-e2e-test.test.mjs` | 57 项通过，0 项失败 |
| `npm test` | 80 项通过，0 项失败 |
| `git diff --check` | 通过，无空白错误 |
| `python3 -B skills/fx-e2e-test/scripts/*.py --help` | 三个脚本均返回 0，由 `tests/fx-e2e-test.test.mjs` 覆盖 |

## 覆盖结果

| 验收项 | 结果 |
|---|---|
| AC-001 命名一致 | 通过。自研技能目录名与元数据名称一致，均以 `fx-` 开头 |
| AC-002 默认范围 | 通过。默认安装七项，包含 `fx-spec`、`fx-ui` 和 `fx-log` |
| AC-003 按需技能 | 通过。`fx-deconstruct`、`fx-user-manual`、`fx-e2e-test` 可按名安装 |
| AC-004 用户级删除 | 通过。旧名目录删除后安装新名；无归属记录的旧名副本同样删除；预览不删除；`removed` 列出删除路径；旧名作参数时报错并提示新名 |
| AC-005 项目级删除 | 通过。旧名正文和全部已知宿主入口删除，含额外文件；预览不删除；重复运行 `removed` 为空 |
| AC-006 端到端技能 | 通过。内容覆盖 L0–L3、浏览器驱动、取证、报告和 JSON 契约；三个脚本可执行 `--help` |
| AC-007 文档同步 | 通过。README、发布说明、变更记录和功能文档使用新名，并说明旧名直接删除 |

## 实物复现

| 场景 | 结果 |
|---|---|
| 上一发布版本装入的用户级旧名技能（`fxcode-spec`、`ui-design-system`、`deconstruct`、`user-manual`）升级到当前版本 | 旧目录删除，新名安装，无冲突 |
| 本机手工拷贝的旧名副本（无 `.fxcode-managed.json`，内容与安装包不同） | 旧目录删除，新名安装，无冲突 |
| 上一发布版本装入的项目技能（`doc-style`、`fxcode-team`、`fxcode-dispatch`）升级 | 删除 21 条路径，含手改过的正文；新名正文和宿主入口写入；自检通过 |
| 已含旧名正文和宿主入口的目录执行首次安装 | 删除旧名，写入 `fx-team` 和 `fx-dispatch` |
| 重复预览升级 | `removed` 为空，幂等 |

## 未验证项

- 未在本机真实用户技能目录执行删除。复现使用临时用户目录，副本内容取自本机旧名目录。
- 未在真实已接入项目执行删除。复现使用临时项目，目录结构取自上一发布版本的安装结果。
- 未实际运行一轮端到端测试或生成离线 HTML 报告。只验证脚本入口、内容契约和旧名清理。
