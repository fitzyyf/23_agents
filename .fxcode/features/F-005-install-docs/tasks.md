# F-005 任务清单

| id | ac | deps | scope | done_when | priority | status |
|---|---|---|---|---|---|---|
| T-001 | — | — | `tests/harness.test.mjs` | 四个用例 `F-005-AC-001` 至 `004` 存在，且各自在红阶段产生预期断言失败 | 1 | todo |
| T-002 | AC-001 | T-001 | `harness/src/install.mts`、`harness/dist/install.mjs`、`templates/docs-readme.md` | 安装后六个文件存在，`files.created` 含六个路径；AC-001 转绿 | 2 | todo |
| T-003 | AC-002 | T-002 | `templates/docs-readme.md`、`harness/dist/install.mjs` | 说明文件含两段与接入提示关键路径；AC-002 转绿 | 2 | todo |
| T-004 | AC-003 | T-002 | `harness/src/install.mts`、`harness/dist/install.mjs` | 篡改后卸载保留文件且报告 changed；AC-003 转绿 | 2 | todo |
| T-005 | AC-004 | T-001 | `harness/task.example.json`、`.fxcode/task.example.json` | 两份示例 P1–P9 无 docs/example，含新前缀；AC-004 转绿 | 2 | todo |
| T-006 | — | T-002、T-005 | `README.md`、`spec/SPEC-STANDARD.md`、`.fxcode/CONTRACT.md`、本仓库 `docs/README.md` | 文档路径与安装行为同步；`node .fxcode/gate.mjs selfcheck` 通过 | 3 | todo |

优先级 1 的 T-001 是阻塞项，下游全部依赖它。优先级 2 的任务直接关联 AC。优先级 3 的 T-006 是文档同步，不直接关联 AC，但交付前必须完成。所有任务依赖不成环。
