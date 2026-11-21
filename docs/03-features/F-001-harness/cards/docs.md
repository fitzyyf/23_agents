# 文档卡

角色为文档。仅编辑 README.md、SPEC.md、SPEC-STANDARD.md、dev-team.md、templates/issue.md 与本目录 docs-report.md。同步功能规格、TDD 证据、阶段关口、Hook 边界和问题讨论四段。与实现命令对齐。禁止 Git 写命令。验收条件是读者可以按 README 在空 Git 项目运行校验。

补充文件范围为 `roles/*.md` 和 `board.md`。清理旧关口编号，统一引用 P1 至 P10。更新 README 和规范中的安装产物、状态入口及实际配置。项目包将带 `.harness/CONTRACT.md`、`.harness/SPEC-protocol.md`、`.harness/dev-team.md`、`.harness/gherkin.md`、`.harness/roles/`、`.harness/agent-template.md`、`.harness/issue.md`，以及原有工具。保留角色职责和项目现有的区分。不要承诺自主调度进程。

增加 `templates/kickoff.md`，部署为 `.harness/START.md`。写给接入项目的成员和 Agent。同步 `attest p5/p7/p10 --by` 及可选 Git Hook 安装命令。

补充校对 `SPEC-protocol.md`、`gherkin.md`、`templates/agent-template.md`。修正旧章节定位和文档入口。安装器会把正文中的 SPEC-STANDARD.md 引用改为 CONTRACT.md。
