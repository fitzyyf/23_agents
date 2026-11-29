---
name: fxcode-team
description: fxcode 组队技能。用户要求组队、建团队、拉成员、开窗格时使用。六步：判定成员数量（先复用已有成员，按最少配置补齐）、判定通道（新派 1 个执行成员自动子代理；多个发起组队询问，由用户选定通道）、定位工作区面板、核对空间并分屏、启动成员（启动即交首卡）、汇报组队情况。
---

# fxcode 组队技能

## 使用条件

- 项目已接入 fxcode：项目根有 `.fxcode/START.md`。未接入时先走 fxcode-spec 技能。
- 本技能负责建队与启动。成员启动即交首卡（见第 5 步，命令强制任务卡）；后续派工走 fxcode-dispatch 技能。

规则全文在 `.fxcode/dev-team.md`。本技能给出操作顺序。两者冲突时，以 `dev-team.md` 为准。

## 组队六步

| 步 | 动作 | 命令 / 依据 |
|---|---|---|
| 1 判定成员数量 | 先查现有会话，用 `node .fxcode/team-terminal.mjs board` 看成员派工状态：已有同角色且空闲的成员优先复用，只补缺口。再按当前阶段对照最少配置（dev-team.md 第 6 节）：后端功能 TL、SA、BD、ED；有界面加 FD；涉及待定业务口径加 DE；有知识沉淀需求加 KM。需求接入、P1、P2 由 TL 自己承担。每个执行者自己验证自己的产出。不设评审、复核、专职测试或验收角色。P3 至 P8 不派给 TL | dev-team.md 第 3、4、5、6 节 |
| 2 判定通道 | 按成员数与用户选择确定通道（dev-team.md 4.1.1）：需新派 1 个执行成员 → subagent 通道，自动组队，不询问用户，不开窗格；2 个及以上 → 先与用户对话确认成员、角色、会话安排，再发起组队询问，给出四个选项让用户选：① 终端窗格（成员全是 coding agent：claude、codex、grok、pi、agy、opencode，在当前会话的当前标签页内分屏开 panel，不开新会话、新标签页、新窗口，总管 panel 在黄金区域）；② coding agent + subagent（混合）；③ subagent（全子代理）；④ 用户自行输入其他方式。选 ① 后运行 `node .fxcode/team-terminal.mjs detect` 判定 rex/tmux；都可用时请用户选一个。判定结果写入 `.fxcode/board.log` 事件 `channel` | dev-team.md 4.1.1 + detect 命令 |
| 3 定位工作区面板 | 找到项目目录下的工作区面板：总管所在窗格即工作区。rex 用 `rex block inspect`，tmux 用 `tmux display -p '#{pane_id}'`。派工命令会校验「总管必须在平铺窗格中」「窗格属于总管所在窗口」 | dev-team.md 4.1.2 |
| 4 核对面板空间并分屏 | 派工命令自动核对工作区内 panel 是否够用；不够时自动分屏（rex `split`、tmux `split-window`），总管占约 65% 分割空间。空间不足时加 `--wait` 等待，不手动挪窗格 | `team-terminal.mjs` layout 逻辑 |
| 5 启动成员 | 逐个成员运行派工命令（见 fxcode-dispatch 技能），用 `--agent` 指定程序（claude、codex、pi、opencode），不同成员可混用；只装一个可省略，装多个时必须指定。`--codex-model`、`--pi-model` 指定各程序的模型。`--thinking` 指定本进程的思考级别，不改程序的全局配置；可选值见 dev-team.md 4.1.2，OpenCode 不支持。命令开窗格并交首卡；已有成员不重开窗格，直接交新卡。grok 未接入派工命令，暂不可用 | 派工命令见 fxcode-dispatch 技能 |
| 6 汇报组队情况 | 组队完成后向用户汇报：通道、每个成员的角色、成员编号、所用程序与模型、窗格布局、已交任务卡 | 命令输出「已交卡 <成员> <通道> <程序>」，并写 `dispatch` 事件 |

不登记角色清单文件：成员身份由派工命令写入的 `dispatch` 事件记录，成员状态用 `node .fxcode/team-terminal.mjs board` 查询。某阶段的执行角色缺席时，该阶段暂停，不由其他角色或 TL 代做。

## 通道判定补充

`team-terminal.mjs detect` 只识别 rex 和 tmux。通道按成员数与用户选择确定（dev-team.md 4.1.1）：需新派 1 个执行成员走 subagent，自动组队，不询问用户；需新派 2 个及以上先与用户对话确认成员、角色、会话安排，再发起组队询问，由用户在四个选项中选定（① 终端窗格 ② coding agent + subagent ③ subagent ④ 自定义）。选 ① 后按 detect 结果选 rex、tmux；都可用时请用户选一个。用户所选通道的前置条件不满足时，说明原因后回到询问，不擅自换通道。全部不可用时停止组队，报告缺口。

通道只决定传递方式。卡内容、接卡四项检查、证据规则不因通道改变。

非终端通道下的组队：

- subagent 通道（含单成员自动与多成员选定）：无常驻窗格。每张卡派发时新起一个子代理，卡文件是唯一上下文来源，成员身份由 `dispatch` 事件记录。没有第 3 至 5 步（面板、分屏、启动窗格成员）。
- 自定义通道：按用户输入的方式实施。无窗格可开时，组队 = 向用户逐个确认哪些会话已开、各担任什么角色，写 `channel` 事件后按首卡派工。没有第 3 至 5 步。
- 这两种通道的第 6 步汇报照做：汇报通道、角色清单、成员编号。
