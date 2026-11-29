---
name: fxcode-dispatch
description: fxcode 派工技能。用户要求派工、派活、分派任务卡、推进 fxcode Spec 阶段时使用。前置：已按 fxcode-team 技能组队。六步：判断任务难度、判定组队情况、识别成员与等待状态、发任务给等待成员、监听任务卡回报、汇报 ok。
---

# fxcode 派工技能

## 使用条件

- 项目已接入 fxcode：项目根有 `.fxcode/START.md`。
- 前置：已按 fxcode-team 技能组队。没组队时，本技能第 2 步会转组队技能。
- 只派工不组队。组队走 fxcode-team 技能。
- 组队时成员已交过首卡的，后续派工按本技能走：第 3 步查状态，第 4 步发新卡。

规则全文在 `.fxcode/dev-team.md`。本技能给出操作顺序。两者冲突时，以 `dev-team.md` 为准。

## 派工六步

派工前先写好任务卡（见「写任务卡」一节）。

| 步 | 动作 | 命令 / 判定 |
|---|---|---|
| 1 判断任务难度 | 先定难度再定派法。小修：队内选 1 个实现成员，由该成员自己写测试、自己运行测试和 gate 命令；需新派时走子代理通道自动派工，不询问用户（dev-team.md 4.1.1）。其余成员保留空闲（dev-team.md 第 3 节：空闲会话保留，不销毁）。常规功能：按组队时的最少配置全队参与。多文件并行或跨模块：按派工决策表（dev-team.md 第 4 节）逐个缺口派 | dev-team.md 第 3、4、6 节 |
| 2 判定组队情况 | 按成员数与用户选择确定通道（dev-team.md 4.1.1）：需新派 1 个执行成员走 subagent，自动派工不问用户；2 个及以上先与用户对话确认成员、角色、会话安排，再发起组队询问，由用户在终端窗格、coding agent + subagent、subagent 或自定义中选定（见 fxcode-team 技能第 2 步）。选终端窗格后运行 `node .fxcode/team-terminal.mjs detect` 判定 rex/tmux 窗格。派工命令自动按标签前缀找成员窗格。先查现有会话，用 `node .fxcode/team-terminal.mjs board` 看成员派工状态，已有同角色且空闲的成员优先复用，不重开窗格。未组队或缺口无法补齐时按 fxcode-team 技能组队 | detect、board 命令 + dev-team.md 4.1.1 |
| 3 识别成员与状态 | 终端通道：成员标签 = 前缀 + 成员编号，据此认出每个窗格的角色；窗格存活用 `rex block call process` / `tmux #{pane_dead}` 核对。子代理通道：无窗格，成员编号由总管派工时分配，记录在 `dispatch` 事件里。状态判定（两通道相同）运行 `node .fxcode/team-terminal.mjs board`：状态为空闲的可接新卡；已派工或阻塞的不派新卡 | `team-terminal.mjs board` + board.log |
| 4 选等待成员并发任务 | 只选状态为等待派活的成员。将任务卡与成员角色一起发送：终端通道用下面的派工命令，命令会向成员窗格发送「请读取并执行任务卡 <路径>」。新成员没有窗格时命令自动分屏启动。子代理通道：把卡文件内容作为子代理的任务说明 | `team-terminal.mjs dispatch` |
| 5 启动或加入任务监听 | 监听对象是任务卡与回报文件，不监听 panel。注意区分：`team-terminal.mjs watch` 是布局监视（监听 panel 几何），不是本步的任务监听。先查是否已有监听：有，把本卡加入监听清单，不重复起；没有，启动一个监听任务——盯卡对应的报告文件 `.fxcode/cards/<卡名>-report.md` 出现末行 `done:` 或 `blocked:`。看板的 `done`、`blocked` 事件为可选审计，不作监听信号 | cards 报告文件 + board.log |
| 6 汇报 ok | 发送成功后向用户汇报：哪个成员、哪个角色、哪张卡、通道、监听是新起还是已加入。终端通道依据命令输出「已交卡 <成员> <通道> <程序>」和 `dispatch` 事件；子代理通道依据子代理返回和 `dispatch` 事件 | dispatch 命令输出 / 子代理返回 |

## 写任务卡

| 项 | 规则 |
|---|---|
| 卡文件 | `.fxcode/cards/<阶段>-<AC或范围>-<角色名>.md`，由总管写 |
| 卡内容 | 按 `.fxcode/CONTRACT.md` 第 4.8.1 节的任务卡模板写。段落齐全，不留空 |
| 接卡四项检查 | 接卡角色开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查任务卡。任一项不通过时回报 `blocked:`，不开工 |
| 报告文件 | `.fxcode/cards/<卡名>-report.md`，由接卡角色写。第一段写接卡四项检查结论。正文写自验命令和结果。末行 `done: <完成内容>` 或 `blocked: <原因与需要谁处理>`。任一项检查不通过时写 `blocked:`，不开工 |

派工前必须写明：阶段、AC 编号、`tasks.md` 的任务编号与依赖状态、产出路径、出口条件。缺口未闭环时不派下一阶段。同一阶段内，上游任务卡未 `done` 时不派下游卡。

## rex / tmux 终端派工命令

总管从自己所在窗格运行，不另开标签页或窗口：

```sh
node .fxcode/team-terminal.mjs dispatch --feature F-001 --stage p6 \
  --role后端开发--member 后端开发-001 --card .fxcode/cards/p6-AC-001-后端开发.md \
  --agent claude --model "$CLAUDE_MODEL" --wait
```

- 命令自动核对布局并写 `dispatch` 事件。总管居左或居上，占约 65% 分割空间。
- 每张卡用 `--agent` 指定成员程序（claude、codex、pi、agy、opencode）。多个可用时必须指定，不同成员可混用。指定的程序不可用或启动失败时报错，不换其他程序。
- Claude Code 必须给 `--model`。缺模型名时向用户确认。
- `--thinking LEVEL` 只设本进程的思考级别，不改全局配置。Claude、Codex、Pi 的可选值不同，见 dev-team.md 4.1.2。OpenCode 的交互界面没有模型与思考级别参数，不用 `--thinking`。
- 用终端输出确认成员已开工。未开工时重发一次；仍未开工则降级通道。
- 空间不足时 `--wait` 等待，不手动挪窗格。

## 子代理通道

- 每张卡新起一个子代理。卡文件是唯一上下文来源，不依赖总管对话历史。
- 子代理自己运行本卡的自验命令，证据由 gate 写入。

## 并行与范围

- 文件范围不重叠的卡必须并行派工，不许串行排队。
- 同一文件不得同时派给两个会话。
- 只在项目目录内的窗格或会话里派工。别的项目的窗格不派工、不发消息、不关闭。

## 回报与收工

1. 监听任务收到报告文件末行 `done:` 后，总管核对报告第一段的接卡四项检查结论齐全；不齐全时退回该卡。收到 `blocked:` 时，卡本身有缺陷则修卡后重派，超出权限时上报御零使。核对通过后可选写 `.fxcode/board.log` 事件 `done`、`blocked` 作审计。成员派工状态用 `node .fxcode/team-terminal.mjs board` 从 board.log 生成。
2. 各成员收工前自跑本卡的自验命令：`node .fxcode/gate.mjs check <阶段>`；P6 的实现者还要运行 `red/green <AC>` 和 `unit`。
3. 阶段收工以 `gate.mjs` 证据为准。通道回报不代替证据。无证据不许收工。
4. 成员空闲（`team-terminal.mjs board` 显示空闲，最后事件为 `done`）时，可沿用成员编号和模型，不重开窗格。
5. 收工清理前核对成员无未交付改动，再关闭窗格或子代理。

## 红线

- 无会话的角色产出物不得进入阶段。角色名须为中文全称，且在 `CONTRACT.md` 3.2 角色清单内。
- 禁止一个会话兼任两个角色。禁止总管写代码或写测试。
- 禁止设立评审、复核、专职测试或验收角色，禁止角色之间互相验证。每个执行者自己验证自己的产出。禁止 Agent 自行裁决规范歧义——升级给人。
