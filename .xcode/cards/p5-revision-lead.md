# P5 复审问题修订卡（掌门亲做）

- 任务编号：p5-revision-lead
- 阶段：P5 复审问题修订
- 角色：掌门（跨层、口径修订，掌门亲做）
- 功能：F-004-center-ui
- 前置：项目负责人已定案 D-004-04「一卡一 AC」，2026-11-21

## 1. 目标

关闭 P5 改稿复审的全部 13 项未关闭问题，使 P5 可以重新评审。不写实现代码。

## 2. 改动文件

- `.fxcode/product/backlog.md`、`.fxcode/product/term.md`
- `.fxcode/features/F-004-center-ui/need.md`、`spec.md`、`model.md`、`design.md`、`api.md`、`tasks.md`、`ui-prototype.html`
- `.fxcode/task.json`

## 3. 定案口径

- 一个 AC 归纳一张任务卡。
- `task` 事件 `payload.acs` 中每个元素生成一张卡。
- `step` 事件按 `source` 解析项目，再按 `payload.ac` 归属任务卡。
- 任务卡标识为 `<project_id>:<feature>:<ac_id>`，模块主键为 `(project_id, code)`。
- 事件接收是单一聚合：项目、模块、任务卡、验收条件关联与事件行在同一事务写入。
- 管理员维护与审计由新增 AC-008 覆盖。

## 4. 出口条件

1. 13 项未关闭问题逐项关闭。
2. P1–P4 `check` 全部通过。
3. 重派独立评审人做 P5 复审；未通过不放行。

## 5. 禁止事项

- 不改产品代码，不写阶段证据 JSON。
- 不执行改变工作区、暂存区、提交历史的 git 命令。
- 不读取或输出任何密钥、口令、令牌。

报告路径：`.fxcode/cards/p5-revision-lead-report.md`
