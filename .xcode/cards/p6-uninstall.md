# P6 卸载能力实现卡

| 项 | 值 |
|---|---|
| 任务编号 | P6-UNINSTALL |
| 角色 | backend-dev |
| 阶段 | P6 |
| 关联任务 | T-010（卸载能力） |
| 通道 | 子代理 acc11b573c3d7b807 |
| 状态 | 进行中 |

## 目标

为安装脚本提供 `--uninstall` 与卸载检查能力，只删除安装器创建且内容未变的文件，输出 JSON 报告。

## 授权文件

只可改以下文件。禁止改其他文件。

- `harness/src/install.mts`
- `harness/dist/install.mjs`
- `tests/harness.test.mjs`
- `install.sh`
- `install.ps1`
- `README.md`

禁止改：`center-server/**`、`center-web/**`、`docs/**`、根 `package.json`、`.fxcode/task.json`。

## 约束

- `--uninstall` 执行卸载；`--uninstall --check` 只输出计划，不删除。
- 只删除安装器创建且内容未变的文件。
- 保留用户数据、已有改动、项目原有文件。
- 保留 `.fxcode/evidence/` 与 `.fxcode/center.json`。
- 输出 JSON 报告必须列出删除、保留、跳过三类清单。
- 先写失败测试并跑红，再实现并跑绿。报告写两条命令和关键输出。

## Git 红线

禁止执行改变工作区、暂存区、提交历史的 git 命令。

## 完成条件

1. `npm test` 通过。
2. `npm run build` 通过。
3. 报告写到 `.fxcode/cards/p6-uninstall-report.md`，最后一行严格为 `done: ...|verify: ...|pending: ...`。
