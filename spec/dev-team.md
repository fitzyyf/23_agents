# 多 Agent 组队规范

> 状态：正式 · 版本：v1.0 · 日期：2026-10-07
> 本文补充完整规范第 3 章。本仓库的完整规范为 `SPEC-STANDARD.md`。接入项目中的副本为 `.fxcode/CONTRACT.md`。

---

## 1. 目的

定义本次开发由哪些角色参与、谁做哪项任务、谁写看板。验证交给执行者自己完成。本规范不设评审、复核、专职测试或验收角色。

角色身份写在 `roles/*.md`。接入项目后，按 `.fxcode/START.md` 读取项目规则、规范、角色和任务卡。

对话约定：御零使与总管对话时，指令中的「你」默认指整个团队（总管与全体成员），不是总管本人。面向执行成员的指示由总管转派对应角色，结果以团队名义回报。

---

## 2. 角色与缩写

角色名、缩写、会话名以 `SPEC-STANDARD.md` 第 3.2 节为准。此处只列会话前缀。

| 角色 | 缩写 | 会话名前缀 | 身份文件 |
|---|---|---|---|
| team-lead | TL | `tl` | `roles/team-lead.md` |
| domain-expert | DE | `de` | `roles/domain-expert.md` |
| system-architect | SA | `sa` | `roles/system-architect.md` |
| backend-dev | BD | `bd` | `roles/backend-dev.md` |
| frontend-dev | FD | `fd` | `roles/frontend-dev.md` |
| e2e-dev | ED | `ed` | `roles/e2e-dev.md` |
| knowledge-manager | KM | `km` | `roles/knowledge-manager.md` |

| # | 规则 | 等级 |
|---|---|---|
| M-2.1 | 会话名 = 前缀 + `-` + 三位序号。如 `sa-001` | MUST |
| M-2.2 | 同一角色的第二个会话用 `-002`，不换前缀 | MUST |
| M-2.3 | 身份文件缺角色名或缩写时，以 `SPEC-STANDARD.md` 3.2 为准 | MUST |

---

## 3. 会话管理

会话只反映运行实例。会话不是角色。

```text
rex 块 / tmux 窗格 / 用户终端 / 子代理实例: sa-001   ← 一个正在运行的 system-architect
```

| # | 规则 | 等级 |
|---|---|---|
| M-3.1 | 禁止用会话数量推断角色数量 | MUST |
| M-3.2 | 一个角色可有多个会话（如两个 backend-dev） | MAY |
| M-3.3 | 一个会话只承担一个角色的职责 | MUST |
| M-3.4 | 角色无会话时，其阶段暂停，不跳过 | MUST |
| M-3.5 | 组队和派工前先查现有会话：已有同角色且空闲的成员优先复用，不新开会话。成员身份以 `.fxcode/board.log` 的 `dispatch` 事件为准，派工状态用 `node .fxcode/team-terminal.mjs board` 生成，不登记角色清单文件 | MUST |

会话生命周期：

| 事件 | 动作 |
|---|---|
| 开工 | 创建会话，写 `.fxcode/board.log` 事件 `dispatch` |
| 收工 | 会话内跑阶段校验，写证据。`done` 事件为可选审计 |
| 阻塞 | 上报 team-lead。`blocked` 事件为可选审计 |
| 空闲 | 保留会话，不销毁。等待下一次派工 |

---

## 4. 派工规则

team-lead 是唯一派工者。派工不写死。按三个输入决定：

| 输入 | 来源 |
|---|---|
| 工程缺口 | 运行 `node .fxcode/gate.mjs status`，核对阶段证据和实际缺口 |
| 能力匹配 | `roles/*.md` 的职责与输入输出 |
| 会话现状 | 当前通道的会话清单（见 4.1） |

派工决策表：

| 缺口 | 派给 | 输入 | 产出 |
|---|---|---|---|
| 有 PRD、原型或描述，未接入 | team-lead | 原件、`intake.md` | `source-map.md`、`backlog.md`、`need.md` 草稿 |
| 原型未盘点 | frontend-dev | 原型原件 | `prototype-map.md` |
| 接入疑点涉及业务口径 | domain-expert | 原件、`need.md` 草稿的疑点 | 口径结论与业务证据 |
| need.md 缺失 | team-lead | PRD、业务口径 | `need.md` |
| AC 不可判定 | team-lead | `need.md` | `spec.md` |
| model.md 不完整 | system-architect | `spec.md` | `model.md` |
| 设计缺失 | system-architect | `model.md` | `design.md`、`api.md` |
| 实现缺失 | backend-dev / frontend-dev | `design.md`、`tasks.md` | 代码 |
| 单元测试缺失 | 承担实现的 backend-dev / frontend-dev | `spec.md`、`design.md` | 单元测试、红绿证据、单元证据、P6 证据 |
| e2e 或接口测试缺失 | e2e-dev | `spec.md`、`design.md` | e2e 与接口测试、运行结果 |
| 设计歧义收敛缺失 | system-architect 列点。`待裁决：N` 大于 0 时御零使确认 | 设计 | `review-design.md`（争议点、歧义点、演绎推理、示意图、`待裁决：N`） |
| 验收缺失 | e2e-dev | `spec.md`、P6 证据 | 验收报告、验收清单、P7 证据 |
| 知识未沉淀 | knowledge-manager | 各阶段失败项 | `index.jsonl` 条目 |

| # | 规则 | 等级 |
|---|---|---|
| M-4.1 | 派工前必须扫描证据，确定缺口。不许按固定顺序派工 | MUST |
| M-4.2 | 派工必须写明阶段、AC 编号、产出路径、出口条件 | MUST |
| M-4.3 | 卡里写明执行者自己运行的测试命令和校验命令 | MUST |
| M-4.4 | 缺口未闭环时不许派下一阶段 | MUST |
| M-4.5 | 每次派工写 `.fxcode/board.log` | MUST |

### 4.1 派工通道

team-lead 在会话开始时选一次通道。通道只决定「怎样把任务卡交给角色、怎样收回报」。阶段、卡内容、证据规则对所有通道相同。

#### 4.1.1 选择顺序

先按最少配置和 board 可复用成员算出本次需新派的执行成员数，再按下表自上而下取第一个满足的通道。选定后写入 `.fxcode/board.log` 事件 `channel`。

| 序 | 通道 | 判定条件 | 判定命令 |
|---|---|---|---|
| 1 | 子代理 | 需新派 1 个执行成员，且宿主有子代理工具 | 宿主提供子代理工具 |
| 2 | rex | 需新派 2 个及以上执行成员，用户已对话确认成员与会话，`REX_SESSION`、`REX_BLOCK` 非空，且 `rex` 可执行 | `rex whoami --json` 成功 |
| 3 | tmux | 同 rex，`TMUX`、`TMUX_PANE` 非空，且 `tmux` 可执行 | `tmux display -p '#{pane_id}'` 成功 |
| 4 | 询问用户 | 序 1 不满足；或序 2、3 都不满足 | 宿主提供提问工具，且用户在线 |

单成员自动组队：走子代理，不询问用户，不开窗格。多成员先与用户对话确认成员、角色、会话安排，确认后才进入序 2 至 4。通道不可用（命令失败、窗格被关）时，降到下一序，并写 `channel` 事件说明原因。四种通道都不可用时，停止派工并报告缺口。

通道判定是开工必跑步骤，不是判断题。总管在派工前必须运行判定命令，把结果写进 `channel` 事件。Rex 与 tmux 可用 `node .fxcode/team-terminal.mjs detect` 判定。未运行判定命令不得派工；P6 的 gate 校验核对 `channel` 事件先于本功能首条 `dispatch` 事件。

#### 4.1.2 各通道做法

| 步骤 | rex | tmux | 询问用户 | 子代理 |
|---|---|---|---|---|
| 查现有会话 | 由派工命令读取当前窗口 | 由派工命令读取当前窗口 | 问用户哪些会话已开、各担任什么角色 | 无常驻会话 |
| 新开会话 | 运行本节的终端派工命令 | 运行本节的终端派工命令 | 请用户在新终端启动成员程序，进入项目目录 | 每张卡新起一个子代理 |
| 交卡 | 运行本节的终端派工命令 | 运行本节的终端派工命令 | 在提问里给出卡文件路径和要粘贴的一句话，请用户转交 | 把卡文件内容作为子代理的任务说明 |
| 确认已开工 | `rex capture` 看到成员在执行 | `tmux capture-pane` 看到成员在执行 | 用户回复「已开始」 | 子代理返回即开工 |
| 收回报 | 读报告文件；`capture` 只用于排查卡死 | 同 rex | 用户回复「已完成」后读报告文件 | 读子代理返回值和报告文件 |
| 改范围或终止 | 连按两次 `ctrl+c`，清队列，再交新卡 | 连按两次 `C-c`，清队列，再交新卡 | 请用户在该会话中断 | 终止该子代理，另起新卡 |
| 收工清理 | `rex block close <块>`，先核对该成员无未交付改动 | `tmux kill-pane -t <窗格>`，同左 | 请用户关闭 | 无 |

**Rex 与 tmux 终端派工**

总管必须从自己所在的窗格运行以下命令。把示例中的功能、阶段、角色、成员编号、任务卡和模型换成实际值。示例用 `CLAUDE_MODEL` 提供模型名。

```sh
node .fxcode/team-terminal.mjs dispatch --feature F-001 --stage p6 \
  --role backend-dev --member bd-001 --card .fxcode/cards/p6-AC-001-BD.md \
  --agent claude --model "$CLAUDE_MODEL" --wait
```

- 派工命令只在总管所在窗口开窗格。不得另开标签页或窗口。开窗格和调整布局时保留当前焦点。
- 派工命令按空间选择左右或上下分割。总管居左或居上，占约 65% 的分割空间。该命令只移动它创建的成员窗格。
- 空间不足时，`--wait` 等待空间恢复。窗口尺寸变化后，后台监视进程重新计算布局。现有窗格无法满足最小尺寸时，保留现有成员。
- 成员程序由总管按成员指定：派工命令加 `--agent`，取值为 `claude`、`codex`、`pi`、`opencode`，不同成员可混用。只装了一个可用程序时可省略，命令自动使用；装了多个时必须指定，命令不取第一个。指定的程序不可用或启动失败时，命令报错，不换其他程序。Claude Code 必须用 `--model`。缺少模型名时，向用户确认。`--codex-model`、`--pi-model` 分别指定 Codex 和 Pi 的模型。OpenCode 的交互界面不接受命令行模型参数，派驻 OpenCode 时在该程序内选择模型。
- `--thinking` 只设置本进程的思考级别，不改程序的全局配置。可选值按程序不同：Claude 为 low、medium、high、xhigh、max；Codex 为 none、minimal、low、medium、high、xhigh、max、ultra、persistent；Pi 为 off、minimal、low、medium、high、xhigh、max。OpenCode 的交互界面没有思考级别参数，不能用 `--thinking`。省略时用程序自身的配置。级别名称以各程序 `--help` 为准。
- 派工命令验证窗口归属、布局和成员启动状态后才交卡。命令写入 `dispatch` 事件。所有程序启动失败时，报告原因并保留任务卡。
- 成员完成上张卡且看板已有 `done` 事件时，可以沿用成员编号、模型和思考级别。三者有一项不同时报错，改用新的成员编号。
- 总管用终端输出核对成员是否开始执行任务。人工和子代理通道的做法见上表。

#### 4.1.3 任务卡与回报（四种通道相同）

| 项 | 规则 |
|---|---|
| 卡文件 | `.fxcode/cards/<阶段>-<AC或范围>-<角色缩写>.md`，由 team-lead 写 |
| 卡内容 | 按 `CONTRACT.md` 第 4.8.1 节的任务卡模板写。满足 M-4.2 |
| 报告文件 | `.fxcode/cards/<卡名>-report.md`，由接卡角色写 |
| 接卡检查与报告 | 按 `CONTRACT.md` 第 4.8.1 节模板的「报告」「接卡检查」两段和第 4.8.2 节 |
| 报告末行 | `done: <完成内容>` 或 `blocked: <原因与需要谁处理>` |
| 看板 | 派工写 `dispatch`（必写）。收到 `done:` 且四项检查结论齐全时收卡，不齐全时退回；收到 `blocked:` 时修卡重派或上报。`done`、`blocked` 事件为可选审计 |

#### 4.1.4 规则

| # | 规则 | 等级 |
|---|---|---|
| M-4.6 | 会话开始时按 4.1.1 选通道并记录。禁止跳过判定直接选通道 | MUST |
| M-4.7 | 通道只影响传递方式。卡内容、证据规则不因通道改变 | MUST |
| M-4.8 | 只在项目目录内的窗格或会话里派工。别的项目的窗格不派工、不发消息、不关闭 | MUST |
| M-4.9 | 交卡后必须确认接卡方已开工。未开工时重发一次，仍未开工则降级通道 | MUST |
| M-4.10 | 并行只发生在文件范围互不重叠的卡之间。同一文件不得同时派给两个会话。文件范围不重叠的卡必须并行派工，不许串行排队 | MUST |
| M-4.11 | 子代理通道下，每张卡派给一个子代理。子代理自己运行本卡的测试和校验命令 | MUST |
| M-4.12 | 子代理通道下，卡文件是唯一的上下文来源。子代理不依赖 team-lead 的对话历史 | MUST |
| M-4.13 | 询问用户通道下，一次只问一件事。问题写明卡路径、角色、期望的回复 | MUST |
| M-4.14 | 阶段收工仍以 `gate.mjs` 证据为准。通道回报不代替证据 | MUST |
| M-4.15 | 卡里写明 Git 红线：成员不执行改变工作区、暂存区、提交历史的命令 | MUST |
| M-4.16 | 卡按 `CONTRACT.md` 第 4.8.1 节模板写。段落齐全，不留空 | MUST |
| M-4.17 | 同一阶段内，上游任务卡未 `done` 时不得派下游任务卡。卡上的任务编号与依赖取自 `tasks.md` | MUST |
| M-4.18 | 多个成员程序可用时必须用 `--agent` 指定；不同成员可使用不同程序。禁止默认取第一个 | MUST |
| M-4.19 | 思考级别只设置本进程。禁止修改 `settings.json`、`config.toml` 等全局配置 | MUST |

#### 4.1.5 通道选择流程

```mermaid
flowchart TD
  S[会话开始] --> N{需新派几个执行成员?<br/>最少配置 - board 可复用}
  N -- 1 个 --> A{宿主有子代理工具?}
  A -- 是 --> CA[通道 子代理<br/>自动组队，不问用户]
  A -- 否 --> CQ[通道 询问用户]
  N -- 2 个及以上 --> D[与用户对话确认<br/>成员、角色、会话安排]
  D --> R{rex whoami 成功?}
  R -- 是 --> CR[通道 rex]
  R -- 否 --> T{tmux display 成功?}
  T -- 是 --> CT[通道 tmux]
  T -- 否 --> CQ
  CA --> L[写 board.log channel]
  CR --> L
  CT --> L
  CQ --> L
```

---

## 5. 执行者自验

| 产出物 | 执行者 | 执行者自己运行 | 人工确认 |
|---|---|---|---|
| `need.md` | team-lead | `check p1` | 疑点由有权限的人裁决 |
| `spec.md` | team-lead | `check p2` | 与设计的冲突在 P5 计入待裁决项 |
| `model.md`、`design.md`、`api.md`、`tasks.md` | system-architect | `check p3`、`check p4` | 争议与歧义在 P5 计入待裁决项 |
| `review-design.md` | system-architect | 无；P5 不设 `check p5` | `待裁决：N` 大于 0 时，御零使确认，登记成员运行 `attest p5 --by <成员>` |
| 后端代码、前端代码及其单元测试 | 承担实现的 backend-dev、frontend-dev | `red`、`green`、`unit`、`check p6` | 无 |
| e2e 脚本、接口测试脚本、验收报告 | e2e-dev | `check p7` | 无 |
| 交付包 | team-lead 汇总 | `check p8` | 御零使签字，`attest p8` |
| 知识库条目 | knowledge-manager | 收工核对 | 无 |

规则见 `CONTRACT.md` 第 4.8 节。

---

## 6. 最少配置

| 场景 | 角色 |
|---|---|
| 后端功能 | TL、SA、BD、ED |
| 有界面功能 | 上述 + FD |
| 涉及待定业务口径 | 上述 + DE |
| 有知识沉淀需求 | 上述 + KM |

| # | 规则 | 等级 |
|---|---|---|
| M-6.1 | 最少配置必须覆盖 P1 至 P8 每个阶段的责任角色 | MUST |
| M-6.2 | TL 只承担 P1、P2 产出（需求接入、need.md、spec.md）；P3 至 P8 的产出角色不派给 TL | MUST |
---

## 7. 待裁决上报

| 情形 | 上报对象 | 处置 |
|---|---|---|
| 技术方案冲突 | system-architect | 列出两种做法和依据，交御零使裁决，写 `decisions.md` |
| 业务口径冲突 | domain-expert | 提供业务证据。交有权限的业务负责人裁决 |
| 设计 vs 实现冲突 | system-architect | 列为争议点，计入 `待裁决：N`，交御零使确认，写 `review-design.md` |
| 跨功能影响 | team-lead | 升级给人（23.yyf） |
| 规范本身有歧义 | team-lead | 升级给人，不许自行解释 |

| # | 规则 | 等级 |
|---|---|---|
| M-7.1 | 裁决必须有裁决人与结论 | MUST |
| M-7.2 | 「接受并记录」的裁决写入 `decisions.md` 并登记知识库 | MUST |
| M-7.3 | 规范歧义不许由 Agent 自行解释 | MUST |

Agent 必须主动指出错误前提、目标冲突和逻辑缺口。一次只讨论一个问题。按 [问题讨论 SOP](SPEC-STANDARD.md#49-问题讨论) 给出证据和可验证的最小方案。用问题记录模板 `templates/issue.md` 准备裁决。

总管直接推进授权范围内明确且可逆的工程决定。未授权的业务口径和高风险契约交有权限的人裁决。定案后，总管安排对应阶段返工并复查受影响的证据。

---

## 8. 收工流程

Agent 声明完成时，按顺序执行：

| 步 | 动作 | 产出 |
|---|---|---|
| 1 | 读当前阶段的四段规范 | — |
| 2 | 跑该阶段校验。Hook 未加载时直接运行命令 | 证据 JSON |
| 3 | 运行 `node .fxcode/gate.mjs unit`，执行按语言接入的单元测试 | 单元证据 JSON |
| 4 | 检索知识库，写入 `kb_refs` | 证据字段 |
| 5 | 可选：写 `.fxcode/board.log` 事件 `done` | 看板日志 |
| 6 | 将证据交 team-lead | 交接记录 |

| # | 规则 | 等级 |
|---|---|---|
| M-8.1 | 无证据不许收工 | MUST |
| M-8.2 | 证据 `verdict` 不为 `pass` 时，阶段不闭环 | MUST |
| M-8.3 | 失败项的根因写入知识库后才算收工 | MUST |
| M-8.4 | 声明完成前必须有有效的单元证据；测试命令来自 `task.json`，不由执行者口述 | MUST |
| M-8.5 | 完成类 Hook 阻断时，执行者须运行 `unit` 并修正失败，再声明完成 | MUST |

---

## 9. 看板与知识库责任

| 角色 | 看板职责 | 知识库职责 |
|---|---|---|
| team-lead | 写 `.fxcode/board.log` | 收工核对条目 |
| 各产出角色 | 收工时可选写 `.fxcode/board.log` 审计事件 | 失败项写条目 |
| knowledge-manager | 汇总未闭环项 | 整理条目、生成 WIKI、计量 `refs` |

---

## 10. 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-10.1 | 禁止无会话的角色产出物进入阶段 | MUST |
| M-10.2 | 禁止派 `roles/*.md` 未枚举的角色 | MUST |
| M-10.3 | 禁止一个会话兼任两个角色 | MUST |
| M-10.4 | 禁止 team-lead 写代码或写测试 | MUST |
| M-10.5 | 禁止 Agent 自行裁决规范歧义 | MUST |
