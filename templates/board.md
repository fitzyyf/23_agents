# SDPP 智能体团队看板

> 总管每次派工或收工后更新本表。各角色回报时附状态变化。
> 阶段状态以目标项目的 `node .fxcode/gate.mjs status` 和实际证据为准。

## 更新约定

- 状态取值：`待办` → `进行中` → `阻塞` → `完成` / `空档`（跳过并注明原因）
- 阻塞必须带原因与上报对象
- 一行一个任务；完成后不删行，打 ✅

## 功能进度看板

| 功能 | 阶段 | 主责 | 状态 | 产出或证据 | 更新时间 |
|---|---|---|---|---|---|
| F-001-harness | P6 TDD 开发 | team-lead | 完成 ✅ | .fxcode/features/F-001-harness/cards/implementation-report.md | 2026-11-21 |
| F-002-hook-coverage | P6 TDD 开发 | team-lead | 完成 ✅ | .fxcode/features/F-002-hook-coverage/cards/implementation-report.md | 2026-11-21 |

## 角色状态看板

> tmux 会话对应关系：会话名 = `<缩写小写>-<三位序号>`（如 `so-001`）。缩写见 `SPEC-STANDARD.md` 第 3.2 节。

| 角色 | 会话 | 当前任务 | 状态 | 忙/闲 |
|---|---|---|---|---|
| team-lead | tl-001 | — | 待命 | 闲 |
| spec-owner | — | — | 待命 | 闲 |
| domain-expert | — | — | 待命 | 闲 |
| system-architect | — | — | 待命 | 闲 |
| backend-dev | — | — | 待命 | 闲 |
| e2e-dev | — | — | 待命 | 闲 |
| frontend-dev | — | — | 待命 | 闲 |
| unit-tester | — | — | 待命 | 闲 |
| e2e-tester | — | — | 待命 | 闲 |
| code-reviewer | — | — | 待命 | 闲 |
| design-reviewer | — | — | 待命 | 闲 |
| acceptance-tester | — | — | 待命 | 闲 |
| knowledge-manager | — | — | 待命 | 闲 |

## 阻塞看板

| 阻塞项 | 角色 | 原因 | 上报对象 | 状态 |
|---|---|---|---|---|
| （空） | | | | |

## 待裁决看板

> 两种来源：口径缺口（spec-owner 上报）、设计 vs 实现冲突（system-architect 上报）。

| 裁决项 | 来源 | 方案选项 | 裁决人 | 状态 |
|---|---|---|---|---|
| （空） | | | | |

## 知识沉淀空档看板

> 知识管理员收尾时发现的缺失沉淀（不阻塞交付，留空档待补）。

| 空档项 | 来源功能 | 待补内容 | 状态 |
|---|---|---|---|
| （空） | | | |
