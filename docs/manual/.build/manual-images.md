---
title: "23Agents 操作手册"
subtitle: "本项目 SOP 全流程与御零使确认单"
author: "23.yyf"
date: "2026-11-27"
lang: zh-CN
---

# 1 手册说明

本手册是 23Agents 本项目自己的操作手册，覆盖全部标准作业流程（SOP）。每一节给三样东西：流程入口、操作步骤、需要御零使确认的节点。

产物只要两种：Markdown 源稿和 HTML。源稿是唯一事实来源，HTML 由脚本从源稿生成。

::: {.note}
重新生成 HTML：`node scripts/manual/render.mjs docs/manual/manual.md`。流程图在源稿里写成 mermaid 代码块，构建时渲染成图片，页面直接打开即可看。
:::

确认节点统一用「确认单」表示。确认单是一张图文卡片：上方是流程图，中间是逐项待确认清单，下方是确认后的效果。御零使只需看图、看表、填结果三件事。

# 2 确认单怎么用

所有需要人工裁决的节点走同一条路：机器把事实摆成图表，御零使逐项填写，填写结果回写成证据。

![图 1](images/diagram-01.png){width=720px}

| 符号 | 含义 |
|---|---|
| □ | 未确认 |
| √ | 已确认 |
| × | 否决 |
| △ | 待补证据 |

三条规则：

1. 确认单里不留空项。空项等于未确认，阶段不放行。
2. 每项只写三种结果：`确认`、`改为 X`、`待补证据`。
3. 机器不写裁决结论。御零使填什么，证据就记什么。

# 3 安装与升级

## 3.1 安装

前提：Node.js 22 或以上，目标项目目录已建好。

1. 取安装包。
2. 在安装包目录运行安装命令。项目目录是位置参数。
3. 看安装报告的 `selfcheck`，必须是 `passed`。
4. 重开会话，核对 Hook 是否实际触发。

```sh
sh <安装包>/install.sh <项目目录> --agent claude-code
```

宿主取值：`codex`、`claude-code`、`cursor`、`opencode`、`gemini`、`grok`、`copilot`，或 `none`。

Windows 用 `& '<安装包>\install.ps1' <项目目录> -Agent claude-code`。

## 3.2 升级与卸载

| 要做 | 命令 |
|---|---|
| 预览差异 | `sh <安装包>/install.sh <项目目录> --agent claude-code --check` |
| 升级 | `sh <安装包>/install.sh <项目目录> --agent claude-code --upgrade` |
| 卸载 | `sh <安装包>/install.sh <项目目录> --agent claude-code --uninstall` |

升级保留任务配置、功能规格、证据文件和宿主配置。卸载只删内容未变的文件。升级不接受 `--git-hook` 和 `--center`，要改这两项时重新安装。

::: {.confirm}
### 确认单：安装或升级写入本机

![图 2](images/diagram-02.png){width=720px}

| 编号 | 事项 | 现状 | 需确认 | 结果 |
|---|---|---|---|---|
| C-1 | 目标目录 | 项目根目录 | 是否就是本目录 | □ |
| C-2 | 宿主程序 | 例如 Claude Code | 是否为本机在用宿主 | □ |
| C-3 | 覆盖范围 | 只写 `.fxcode/` 与宿主配置 | 是否允许覆盖同名文件 | □ |
| C-4 | 本地改动 | 已列出有差异的文件 | 是否保留本地改动 | □ |

确认后效果：安装器写入文件并跑 `selfcheck`。不通过则回报并停止。
:::

# 4 需求接入

成员给出 PRD、原型、需求清单或一段描述时走这一节。

| 成员给了 | 处理方式 |
|---|---|
| PRD 文件或链接 | 存原件，写来源映射 |
| 一句或几段描述 | 逐条判断功能边界 |
| 已有 PRD 的新版本 | 只处理增量 |
| 原型 | 盘点控件，推断项只进疑点 |

1. 原件存入 `.fxcode/product/sources/`，不改原件。
2. 写来源映射，拆功能，写 `.fxcode/features/<功能>/need.md` 草稿。
3. 疑点一次问一轮，按影响排序，最多 10 项。成员可回「按推荐」。
4. 运行 `node .fxcode/gate.mjs check p1`。

需求接入不写验收标准、不写方案、不写代码。推断出的功能只进疑点，不进范围。

::: {.confirm}
### 确认单：需求口径与疑点

![图 3](images/diagram-03.png){width=720px}

| 编号 | 事项 | 现状 | 需确认 | 结果 |
|---|---|---|---|---|
| Q-1 | 功能边界 | 拆出 N 个功能 | 边界是否正确 | □ |
| Q-2 | 业务口径 | 列出待定口径 | 取哪个值 | □ |
| Q-3 | 资料缺口 | 列出缺的原件 | 谁能补 | □ |
:::

# 5 开发主流程

![图 4](images/diagram-04.png){width=720px}

![图 5](images/diagram-05.png){width=720px}

阶段名用中文。`p1` 至 `p8` 只是命令与文件名里的机器参数。

| 阶段 | 阶段名 | 出口证据 |
|---|---|---|
| p1 | 需求接入 | `check p1` |
| p2 | 功能规格 | `check p2` |
| p3 | 模型设计 | `check p3` |
| p4 | 技术设计 | `check p4` |
| p5 | 歧义收敛 | `attest p5`，`待裁决：0` 时免 |
| p6 | 开发与单元校验 | `red`、`green`、`unit`、`check p6` |
| p7 | 集成与验收 | `check p7` |
| p8 | 交付验收 | `check p8` + `attest p8` |

常用命令：

| 命令 | 用途 |
|---|---|
| `node .fxcode/gate.mjs status` | 当前阶段、下一步与主责 |
| `node .fxcode/gate.mjs reading <阶段>` | 本阶段必读清单 |
| `node .fxcode/gate.mjs check <阶段>` | 阶段校验 |
| `node .fxcode/gate.mjs verify <阶段>` | 阶段证据核对 |
| `node .fxcode/gate.mjs attest <阶段> --by <御零使>` | 人工裁决回写 |
| `node .fxcode/gate.mjs red <AC>` / `green <AC>` | 单条 AC 的红绿证据 |
| `node .fxcode/gate.mjs unit` | 单元校验 |
| `node .fxcode/gate.mjs selfcheck` | 接入完整性校验 |
| `node .fxcode/gate.mjs hooks` | Hook 状态 |

证据由校验脚本写入。Agent 无权写证据，也不能自称完成。

# 6 派工

总管是唯一派工者。派工前先看板，空闲成员优先复用。

![图 6](images/diagram-06.png){width=720px}

```sh
node .fxcode/team-terminal.mjs detect   # 判定 rex / tmux 通道
node .fxcode/team-terminal.mjs board    # 成员派工状态
node .fxcode/team-terminal.mjs dispatch --feature F-001 --stage p6 \
  --role 后端开发 --member 后端开发-001 \
  --card .fxcode/cards/p6-AC-001-后端开发.md \
  --agent claude --model "$CLAUDE_MODEL" --wait
```

| 参数 | 说明 |
|---|---|
| `--agent` | `claude`、`codex`、`grok`、`pi`、`opencode`。多程序可用时必须指定 |
| `--model` | Claude 必填 |
| `--codex-model`、`--grok-model`、`--pi-model` | 各程序独立模型 |
| `--thinking` | 只作用于本进程，取值随程序不同 |
| `--wait` | 空间不足时排队等待 |

卡名格式 `<阶段>-<AC或范围>-<角色名>.md`。报告文件是卡名加 `-report.md`，末行必须是 `done:` 或 `blocked:`。

派工布局：总管窗格固定在主分割区域，居左或居上，约占 65%。布局调整不移动、不缩小总管窗格。

# 7 需求拆解

成员给的需求太粗、边界不清、口径打架时走这一节。

![图 7](images/diagram-07.png){width=720px}

1. 先分析现状：谁在用、怎么用、异常怎么处理。
2. 画图：时序图、状态图、类图，按需要选。
3. 拆解成条目，每条一句话。
4. 每轮最多问两项。问多了御零使会答不准。
5. 确认后落文档，再进下一轮。

::: {.confirm}
### 确认单：拆解结论

![图 8](images/diagram-08.png){width=678px}

| 编号 | 事项 | 现状 | 需确认 | 结果 |
|---|---|---|---|---|
| D-1 | 拆解粒度 | 拆出 N 条 | 粒度是否合适 | □ |
| D-2 | 条目内容 | 逐条列出 | 是否与实际一致 | □ |
| D-3 | 未覆盖场景 | 列出疑点 | 是否遗漏 | □ |
:::

# 8 御零使确认节点

全部需要人工裁决的节点只有五处。每处都给一张确认单。

| 节点 | 何时出现 | 证据动作 |
|---|---|---|
| 需求口径 | P1 之后 | 确认后 `check p1` |
| 歧义收敛 | P5，`待裁决：N` 大于 0 | `attest p5 --by <御零使>` |
| 交付验收 | P8 | `attest p8` |
| 版本发布 | 准备发版 | 御零使亲自运行 `run` |
| 对外发送 | 发邮件、发通知 | 御零使确认收件人与附件 |

## 8.1 歧义收敛确认单

![图 9](images/diagram-09.png){width=720px}

::: {.confirm}
### 确认单：P5 待裁决项

| 编号 | 争议或歧义 | 两种以上做法 | 需确认 | 结果 |
|---|---|---|---|---|
| Q-1 | 超时时间取多少 | 10 秒 / 30 秒 | 取哪个值 | □ |
| Q-2 | 退回是否必填原因 | 必填 / 可空 | 是否必填 | □ |
| Q-3 | 并发冲突如何处理 | 拒绝 / 覆盖 / 合并 | 取哪种 | □ |

确认后效果：每项有结果，`待裁决：0`，运行 `attest p5` 后进 P6。任一项留空，P5 不放行。
:::

## 8.2 交付验收确认单

![图 10](images/diagram-10.png){width=720px}

::: {.confirm}
### 确认单：P8 交付

| 编号 | 事项 | 现状 | 需确认 | 结果 |
|---|---|---|---|---|
| S-1 | 验收标准 | 全部 AC 通过 | 是否认可结果 | □ |
| S-2 | 遗留问题 | 列出已知限制 | 是否接受 | □ |
| S-3 | 交付物 | 代码、文档、手册 | 是否齐全 | □ |
:::

# 9 版本发布

版本号唯一来源是 `package.json`，格式 `x.y.z`，tag 与版本号完全一致，不带前缀。

| 步骤 | 谁做 | 命令 |
|---|---|---|
| 预检 | Agent 可做 | `sh scripts/release.sh check` |
| 写版本号 | Agent 可做 | `sh scripts/release.sh bump 1.4.0` |
| 演练完整流程 | Agent 可做 | `sh scripts/release.sh run 1.4.0 --dry-run` |
| 真实发布 | 只有 23.yyf | `sh scripts/release.sh run 1.4.0` |

预检内容：`npm run typecheck`、`npm test`、版本号格式、tag 是否已存在。

::: {.confirm}
### 确认单：发版

![图 11](images/diagram-11.png){width=720px}

| 编号 | 事项 | 现状 | 需确认 | 结果 |
|---|---|---|---|---|
| R-1 | 目标版本 | 例如 1.4.0 | 是否正确 | □ |
| R-2 | 改动范围 | `git status` 列出的文件 | 是否全部纳入 | □ |
| R-3 | 预检结果 | typecheck、测试 | 是否都通过 | □ |
| R-4 | tag 冲突 | 该 tag 是否存在 | 是否换版本号 | □ |

确认后效果：`run` 执行 `git add -A`、commit、tag、推送。此操作改历史，只由御零使亲自执行。
:::

# 10 工具类技能

## 10.1 邮件发送

本机用 Mail.app 发信，不走自建 SMTP。

```sh
~/.claude/skills/mail-send/scripts/send_mail.sh
```

安全门禁：主题、正文、附件名不得出现 `.com`、`.exe`、`.sh`、`.py` 等危险扩展名。发送后核对附件数量。

::: {.confirm}
### 确认单：对外发信

![图 12](images/diagram-12.png){width=720px}

| 编号 | 事项 | 现状 | 需确认 | 结果 |
|---|---|---|---|---|
| M-1 | 收件人 | 列出地址 | 是否正确 | □ |
| M-2 | 发信账号 | 本机账号 | 是否用该账号 | □ |
| M-3 | 附件 | 列出文件名 | 是否齐全 | □ |
| M-4 | 敏感内容 | 已扫描 | 是否可外发 | □ |
:::

## 10.2 完成通知

多步任务完成并已验证后发一条通知，不超过 60 字，写结果与验证方式。问答类不发。

## 10.3 客户操作手册

给客户交付的操作手册用 `skills/fx-user-manual/SKILL.md`：按角色核对流程、截图、导出 Word 与 PDF。

本手册（本项目自己的操作手册）不走那个技能，用 `scripts/manual/render.mjs`，只出 Markdown 与 HTML。

# 11 异常处理

| 现象 | 处理 |
|---|---|
| `selfcheck` 未通过 | 停止，报告缺失文件 |
| 阶段校验失败 | 按 `gate.mjs` 输出的缺口补证据，不绕过 |
| 成员报 `blocked:` | 修卡重派；超权限则上报 |
| 派工无空间 | 加 `--wait` 排队，或收工释放成员 |
| 证据输入变化 | 报告失效位置，重跑该阶段校验 |
| 找不到通道 | 手动在用户终端执行，记录到 `board.log` |

# 12 三条红线

1. 无证据不算完成。证据由 `gate.mjs` 写入，Agent 无权写。
2. 没有规格不写代码。行为不在规格中视为未约定。
3. 接卡先做四项检查。不通过先回报，不开工。
