# tmux pi 通道测试报告（TMUX-TEST / pi-tmux-test）

接卡四项检查（按 `.fxcode/CONTRACT.md` 第 4.8.2 节）：逻辑自洽 通过，目标唯一为验证 tmux 通道开窗与交卡，卡内无矛盾。边界范围 通过，本卡不触碰产品代码，唯一写入是本报告文件，卡未列只读/可写/禁止三类文件属自检卡偏差，见「偏差」。结构性稳定 通过，不改模块、接口契约、数据结构与依赖方向，不触碰他人在制文件。概念清晰 通过，「tmux 通道」「开窗」「交卡」三词与 `.fxcode/dev-team.md` 第 4.1 节一致。

## 角色与派工

| 项 | 内容 |
|---|---|
| 功能 | TMUX-TEST |
| 阶段 | p6（通道自检，非实现阶段） |
| 角色 | 开发（dev） |
| 成员会话 | pi-1 |
| 成员程序 | pi，思考级别 low |
| 成员窗格 | %1，窗口 @0（窗口序号 1） |
| 总管窗格 | %0 |

## 验证结论

| 验证项 | 判据 | 实测 | 结论 |
|---|---|---|---|
| 开窗：同窗口开成员窗格 | 成员窗格与总管窗格同窗口，未开新标签页或新窗口 | `tmux list-windows` 只有窗口 @0；`tmux list-panes` 显示 %0 与 %1 同在窗口 1 | 通过 |
| 开窗：成员窗格可辨识 | 成员窗格带派工标签 | `tmux display -p -t %1 '#{@fxcode_team}'` → `fxcode-421571e324ab-pi-1`；%0 无该标签，为总管窗格 | 通过 |
| 开窗：布局比例 | 总管占主分割区域约 65% | `memberShare = 35`（`team-terminal.mjs:19`）；实测 %0 宽 129 列、%1 宽 70 列，129/199 = 64.8% | 通过 |
| 开窗：成员程序与参数 | 派工命令指定的程序与思考级别生效 | 进程为 `orchestrator/team-terminal.mjs run-agent ... /opt/homebrew/bin/pi --thinking low` | 通过 |
| 交卡：卡内容送达成员会话 | 成员会话收到指向卡文件的提示 | 本会话收到的提示为「请读取并执行任务卡 .fxcode/cards/pi-tmux-test.md」，与 `team-terminal.mjs:475` 的 `host.send(pane, ...)` 一致 | 通过 |
| 交卡：卡文件可读且内容完整 | 交付时卡文件存在且可读 | 卡文件修改时间 2026-11-29 16:04:33（本地），与派工事件 16:04:40 同分钟；本会话读出两行内容 | 通过 |
| 交卡：成员已开工 | 成员会话在执行卡内容 | `tmux capture-pane -t %1` 可见本会话在运行核对命令 | 通过 |
| 交卡：看板留痕 | `board.log` 写入 dispatch 事件 | 事件行：`2026-11-29T08:04:40.723Z \| dispatch \| TMUX-TEST \| p6 \| dev \| pi-1 \| terminal-verified tmux pi 默认模型 %1 .fxcode/cards/pi-tmux-test.md thinking=low` | 通过 |

## 自验命令

```text
tmux list-panes -a -F '#{pane_id} #{window_index}.#{pane_index} #{pane_width}x#{pane_height} #{pane_current_command}'
  -> %0 1.1 129x50 zsh；%1 1.2 70x50 node
tmux list-windows -F '#{window_id} #{window_index} #{window_name}'
  -> @0 1 zsh · 23_agents（只有一个窗口）
tmux display -p -t %1 '#{@fxcode_team}'
  -> fxcode-421571e324ab-pi-1
tmux display -p -t %0 '#{window_id}'
  -> @0
ps -o pid,ppid,command -p <pane_pid>
  -> .../orchestrator/team-terminal.mjs run-agent .../pi --thinking low
node .fxcode/team-terminal.mjs board
  -> dev | pi-1 | TMUX-TEST | p6 | 已派工 | 2026-11-29T08:04:40.723Z
node .fxcode/team-terminal.mjs detect
  -> tmux
```

## 偏差

| 编号 | 偏差 | 影响 | 处置 |
|---|---|---|---|
| D-1 | 卡 `.fxcode/cards/pi-tmux-test.md` 未按 `.fxcode/CONTRACT.md` 第 4.8.1 节模板分段，缺角色、文件范围、自验命令、出口条件、报告、接卡检查六段 | 不影响本卡自检目标的判定，因为本卡不改产品代码 | 记录供总管决定是否补模板；本报告按第 4.8.2 节补齐四项检查结论 |
| D-2 | `board.log` 的 dispatch 事件把成员程序记为 `pi 默认模型`，思考级别单独记为 `thinking=low` | 事件字段与实际派工参数（默认模型加 low 思考级别）不矛盾 | 无需处理 |

## 未执行的动作与原因

| 动作 | 原因 |
|---|---|
| `node .fxcode/gate.mjs red/green/unit/check p6` | 本卡是通道自检卡，不涉及 AC 实现与红绿测试；`.fxcode/task.json` 当前功能为 F-006-center-canvas，与本卡无关 |
| 任何改变工作区、暂存区、提交历史的 Git 命令 | 卡内禁止；本卡未执行 |

done: tmux 通道开窗与交卡验证通过——同窗口开成员窗格 %1，标签 fxcode-421571e324ab-pi-1，总管 %0 占 64.8% 主分割区域，成员程序 pi 以 low 思考级别启动，卡经 paste-buffer 送达并被本会话读取，board.log 已写 dispatch 事件；verify: tmux list-panes/list-windows/display -p、ps、team-terminal.mjs board/detect 全部实测通过；pending: D-1 卡未按 CONTRACT 4.8.1 模板分段，由总管决定是否补齐
