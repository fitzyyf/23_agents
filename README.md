# 23_agents

在开发项目中按规格开发。团队独立复核。项目校验脚本记录阶段、TDD 和测试证据。Git 可选。

Agent 用专业判断发现并纠正错误前提、逻辑缺口和目标冲突。Agent 先给证据，再提出可验证的最小方案。已授权且可逆的工程决定由责任人推进。未授权的业务口径和高风险契约变更须由有权限的人裁决。

## 0. 接入方式

成员只需提供仓库地址，其余步骤由 Coding Agent 完成。

仓库地址（国内优先）：

- Gitee: https://gitee.com/fitzyyf/23_agents
- GitHub: https://github.com/fitzyyf/23_agents

对 Coding Agent 说：

> 请按 https://gitee.com/fitzyyf/23_agents 的 `skills/fxcode-spec/SKILL.md` 安装 fxcode Spec 技能包，然后用 fxcode Spec 接入当前项目。

Agent 取得安装包、预检、安装、授权 Hook，并报告结果。技能包入口是 [`skills/fxcode-spec/SKILL.md`](skills/fxcode-spec/SKILL.md)。

对 Coding Agent 说目标即可开始开发。Agent 从 `.fxcode/START.md` 进入，判断意图，按现有规格推进。

> 用 fxcode Spec 开发「重复提交修复」。复现样本在附件里。

文件分层如下。工程产物与商务文档分开存放。

| 位置 | 内容 |
|---|---|
| 安装包 `spec/`、`roles/`、`templates/`、`harness/` | 规范源文件、角色、模板、校验与安装工具 |
| 目标项目 `.fxcode/` | 工程产物。规范副本、角色、任务配置、阶段证据、Hook 脚本、产品与功能规格 |
| 目标项目 `docs/` | 商务文档。招标文件、应标方案、解决方案、交流记录、调研记录 |

`docs/` 下不放 harness 工程产物。安装器把 `spec/`、`roles/`、`templates/` 中的文件平铺复制到目标项目的 `.fxcode/`。

### `.fxcode/` 目录说明

`.fxcode/` 在开发项目中只存放工程产物。各文件的职责如下。

| 路径 | 职责 |
|---|---|
| `START.md` | Agent 开工入口。总管 在此判断意图并选择处理流程 |
| `CONTRACT.md` | 完整规范副本 |
| `SPEC-protocol.md`、`gherkin.md`、`dev-team.md` | 规格原则、场景格式、组队与派工规则 |
| `roles/`、`agent-template.md`、`team.md` | 角色定义、角色模板、当前任务的角色登记 |
| `issue.md`、`cards/` | 问题记录、任务卡与回报 |
| `gate.mjs`、`hook-protocol.mjs`、`test-reporter.mjs`、`pre-commit` | 阶段校验、Hook 适配、测试报告、Git 提交校验 |
| `task.example.json`、`task.json` | 任务配置示例、当前任务配置 |
| `templates/test-config/` | 按项目语言部署的测试接入模板 |
| `intake.md`、`templates/intake/` | 需求接入规则，以及来源映射、需求、规格、原型盘点模板和接入任务卡 |
| `install.json` | 安装版本 |
| `product/`、`features/` | 产品术语与待办、功能规格与设计产物 |
| `evidence/` | 校验脚本写入的阶段与 TDD 证据。Agent 不得手工修改 |
| `board.log`、`logs/`、`screenshots/`、`delivery/`、`kb/` | 阶段日志、运行日志、截图、交付物、经验记录 |

`evidence/`、`logs/`、`screenshots/` 下的文件由工具或指定角色写入。工程规格与设计产物放在 `.fxcode/product/`、`.fxcode/features/`，不放进 `docs/`。

## 1. 成员如何开始

接入后，成员可以直接告诉总管 想达到什么结果。例如：

> 帮我修一下重复提交的问题。附件是两个复现样本。

已有 PRD、原型或只有一段需求描述时，直接交给 Agent：

> 用 fxcode Spec 接入这份 PRD 和原型，拆功能并列出要我确认的疑点。

Agent 按 [`spec/intake.md`](spec/intake.md) 保存原件、写来源映射、拆功能、写 `need.md` 草稿，再进入 P1。技能入口仍是 [`skills/fxcode-spec/SKILL.md`](skills/fxcode-spec/SKILL.md)。

Agent 从 `.fxcode/START.md` 进入。总管 判断意图后，按现有 SPEC 选择处理入口。执行 Agent 跑测试和校验。P5 由御零使逐项确认设计争议与逻辑歧义。独立复核 Agent 确认 P7。业务裁决、高风险授权和 P10 交付签字由有权限的人负责。 [意图判定](spec/SPEC-STANDARD.md#17-意图判定)

需要开发时，总管 在目标项目准备任务配置。首次可以复制示例。已有任务配置时，按当前任务修改。

```sh
cp .fxcode/task.example.json .fxcode/task.json
```

在 `.fxcode/task.json` 中填写以下内容。路径相对项目根目录。

- `feature` 是功能编号。`roles.implementer` 和 `roles.reviewer` 是不同人员或会话的标识。复核人须独立于被评审的设计和实现。
- `artifacts` 列出各阶段的产物。P5、P7、P10 的首项是由 `attest` 生成的结论 JSON。后续项列出需绑定的评审记录、交付清单等文件。复核人或负责人核对内容后亲自运行该命令。
- `acceptance` 按 AC 编号登记测试。每项列出 `tests`、`source`、`command` 和 `case`。把会改变测试行为的辅助文件列入 `tests`。把会改变当前 AC 行为的实现文件列入 `source`。多条 AC 共用实现文件时，先取得各自的红证据。
- `checks.p8` 和 `checks.p9` 分别登记集成测试和功能验收命令。每项列出 `command`、`inputs` 和 `cases`。`cases` 用 AC 作键。每个值是该 AC 的测试 ID 数组。两个阶段都必须覆盖本任务的全部 AC。

项目包包含开发规范、设计原则、协作规则、Gherkin 约定、角色和模板。用 `.fxcode/issue.md` 记录问题。 [完整规范](spec/SPEC-STANDARD.md)

## 2. Agent 如何走完一轮

以下命令是 Agent 的执行约定。总管 组织需求、规格、数据设计和技术设计。各阶段的执行 Agent 产出文件后运行对应校验。总管 核对证据后继续。

```sh
node .fxcode/gate.mjs check p1
node .fxcode/gate.mjs check p2
node .fxcode/gate.mjs check p3
node .fxcode/gate.mjs check p4
# 御零使逐项确认设计争议与歧义后运行。
node .fxcode/gate.mjs attest p5 --by '<御零使>'
node .fxcode/gate.mjs check p5
```

P5 人确认后，开发 Agent 对每条 AC 执行一次红绿循环。

```sh
# 写好场景测试后，在修改实现前执行。
node .fxcode/gate.mjs red AC-001
# 实现 AC-001 后执行。
node .fxcode/gate.mjs green AC-001
# 所有 AC 通过后执行。
node .fxcode/gate.mjs check p6
```

红必须是指定用例的断言失败。用例报错、跳过或未执行时，校验拒绝记录红证据。红与绿之间保留测试和运行条件。证据失效时，根据缺口返工。修正测试断言前必须先给出证据并复核。

代码复核、集成测试、功能验收和人工交付验收按顺序执行。P8 和 P9 的阶段检查会运行配置的测试脚本。

```sh
# 独立复核 Agent 确认代码评审通过后运行。
node .fxcode/gate.mjs attest p7 --by '<评审人>'
node .fxcode/gate.mjs check p7
node .fxcode/gate.mjs check p8
node .fxcode/gate.mjs check p9
# 负责人核对交付物并完成实际验收后亲自运行。
node .fxcode/gate.mjs attest p10 --by '<御零使>'
# 总管 核对签字并完成阶段校验。
node .fxcode/gate.mjs check p10
```

`attest` 把结论绑定到前置阶段证据和本阶段所列的附件。前置证据或附件发生变化时，由实际复核人或负责人重新核对并签发。工具核对配置和证据版本。项目团队确认命令执行人的实际身份。

在目标项目运行 `node .fxcode/gate.mjs status`。也可以在本仓库运行 `orchestrator/main.sh /path/to/project`。这两个入口列出有效阶段和下一阶段的相关角色。只查特定阶段时，运行 `node .fxcode/gate.mjs verify p5`。

用 [问题模板](templates/issue.md) 记录单个缺口。按问题原因回到受影响阶段，复跑下游校验。

## 3. 接入测试脚本

`command` 是参数数组。用 Node.js 原生测试时，配置 `["node", "--test", "--test-reporter=./.fxcode/test-reporter.mjs", "test_example.mjs"]`。用测试名称作为 `case`，例如 `AC-001`。一次运行中的测试名称应唯一。

接入其他测试框架时，测试脚本从 `HARNESS_REPORT` 取得报告路径，并在该路径写入 JSON。每条记录包含用例名 `id` 和实际结果 `outcome`。合法结果为 `pass`、`fail`、`error` 和 `skip`。

```json
{"cases":[{"id":"AC-001","outcome":"pass"}]}
```

红要求指定用例出现断言失败，其他执行用例通过，进程退出码为 1。绿和 P8、P9 要求报告含全部登记用例、用例全部通过且进程退出码为 0。命令参数、报告和用例 ID 不得含机密或个人数据。代码和界面仍需独立复核和实际验收。

## 4. 启用 Hook 并确认权限

- **Coding Agent。** 用 `--agent <宿主>` 安装项目级 Hook。可选宿主和注册文件：`codex`（`.codex/hooks.json`）、`claude-code`（`.claude/settings.json`）、`cursor`（`.cursor/hooks.json`）、`gemini`（`.gemini/settings.json`）、`copilot`（`.github/hooks/fxcode.json`）、`opencode`（`.opencode/plugins/fxcode/`）、`grok`（`.grok/hooks/fxcode.json`）。PowerShell 用 `-Agent`。用 `none` 跳过 Agent Hook。报告提示配置和授权状态。授权后，用测试任务验证事件实际触发。
- **Git。** Git 项目可选择 `--git-hook` 或 `-GitHook`。找不到项目内的 Git Hook 路径时，安装器提示并继续基础安装。项目维护人可以把 `.fxcode/pre-commit` 接入已有流程。从项目根执行 `node .fxcode/gate.mjs git` 可以检查暂存内容。
- **直接校验。** 其他智能体宿主或 Hook 未加载时，Agent 直接运行上面的阶段命令。覆盖范围和失败方式见 [Hook 规范](spec/SPEC-STANDARD.md#15-生命周期-hook-与校验入口)。

维护人可以从本仓库选择安装 Git Hook。安装器只向目标项目内的 Hook 路径写文件。发现已有不同内容时，维护人应合并现有 Hook 和 `.fxcode/pre-commit`，再验证触发。

```sh
sh /path/to/23_agents/install.sh . --agent codex --git-hook
```

提交涉及校验的文件时，相应阶段的产物、前置阶段产物及校验输入必须在 Git 索引中。待提交版本必须与已校验版本一致。文件有未暂存改动时，先核对差异，再检查确切的待提交版本。

御零使确认 P5。独立复核人负责 P7。御零使负责 P10 签字。发布人员须获得项目授权。项目校验根据配置和文件执行。总管核对业务结论、实际验收和发布权限。

`SPEC.md` 是本仓库的文档入口。`roles/` 定义角色。`spec/dev-team.md` 定义组队、派工和复核规则。总管根据状态和权限安排派工。

角色定义参考 MetaGPT（arXiv:2308.00352）和 ChatDev（arXiv:2307.07924）。角色职责以 `roles/` 中的文件为准。

## 5. Hook 机制

### 5.1 三层关系

| 层 | 文件 | 职责 |
|---|---|---|
| 宿主注册 | `.claude/settings.json` 等（见第 4 节） | 在宿主事件发生时调用 `.fxcode/gate.mjs hook <事件> --host <宿主>` |
| 协议适配 | `.fxcode/hook-protocol.mjs` | 把各宿主的载荷转成统一的文件路径，把结论转成该宿主的拒绝或提示格式 |
| 阶段校验 | `.fxcode/gate.mjs` + `.fxcode/task.json` | 按任务配置里登记的文件，判断是否放行 |

Hook 本身不记录阶段。阶段由 `.fxcode/task.json` 登记的实现文件、测试文件和各阶段产物决定。没有 `task.json` 时，`before` 和 `after` 事件放行。

### 5.2 事件时序（泳道图）

泳道从左到右：成员、宿主 Agent、宿主 Hook、`gate.mjs`、项目文件。

```mermaid
sequenceDiagram
    autonumber
    actor U as 成员
    participant A as 宿主 Agent
    participant H as 宿主 Hook
    participant G as gate.mjs
    participant F as 项目文件<br/>(.fxcode/)

    rect rgb(240,245,255)
    Note over U,F: 会话开始（start）
    U->>A: 打开会话
    A->>H: SessionStart
    H->>G: hook start --host X
    G->>F: 写 evidence/hooks/X/start.json（宿主、事件、时间）
    G-->>A: 提示：从 .fxcode/START.md 开始
    end

    rect rgb(255,245,240)
    Note over U,F: 写入前（before）
    U->>A: 提出需求
    A->>H: PreToolUse（Write、Edit、apply_patch 等）
    H->>G: hook before --host X（载荷经 stdin）
    G->>F: 写 evidence/hooks/X/before.json
    G->>F: 读 task.json
    alt 无 task.json
        G-->>A: 放行（无输出）
    else 改动含 evidence 目录
        G-->>A: 拒绝：证据由校验脚本写入
    else 实现与测试同时修改
        G-->>A: 拒绝：实现与测试必须分开修改
    else 实现文件缺少对应 AC 的有效红证据
        G-->>A: 拒绝：先运行 gate.mjs red AC
    else 红证据有效
        G-->>A: 放行
    end
    A->>F: 写文件（仅放行时）
    end

    rect rgb(240,255,245)
    Note over U,F: 写入后（after）
    A->>H: PostToolUse
    H->>G: hook after --host X
    G->>F: 写 evidence/hooks/X/after.json
    alt 路径不在 task.json 登记范围
        G-->>A: 提示：核对任务卡与改动范围
    else 改了实现文件
        G-->>A: 提示：运行绿测试，再核对 P6
    else 其他
        G-->>A: 无输出
    end
    end

    rect rgb(250,250,235)
    Note over U,F: 结束（stop）
    A->>H: Stop 或 sessionEnd
    H->>G: hook stop --host X
    G->>F: 读 evidence 与 task.json
    G-->>A: 提示最新有效阶段、下一阶段主责角色
    end
```

说明：

- `before` 是唯一会拒绝的事件。`after` 和 `stop` 只提示。
- 步骤 `hook X` 的 `X` 取自第 5 节的宿主名。Gemini 没有 `stop` 事件，OpenCode 由插件回调代替。
- `evidence/hooks/` 只记录"这个 Hook 触发过没有"，不含载荷，也不关联阶段。

### 5.3 Hook 与 P1–P10 的关联

```mermaid
sequenceDiagram
    autonumber
    actor L as 总管
    participant D as 开发 Agent
    participant G as gate.mjs
    participant E as 阶段证据目录
    participant H as before Hook

    L->>G: check p1 … p4
    G->>E: 写阶段证据（含输入文件摘要）
    L->>G: attest p5（御零使）、check p5
    G->>E: 写 P5 证据
    D->>G: red AC-001（测试断言失败）
    G->>E: 写红证据
    D->>H: 修改 AC-001 的实现文件
    H->>E: 读红证据
    alt 红证据有效
        H-->>D: 放行
    else 缺失或失效
        H-->>D: 拒绝
    end
    D->>G: green AC-001
    G->>E: 写绿证据，关联红证据
    L->>G: check p6 … p9、attest p7、attest p10
    G->>E: 写后续阶段证据
```

- Hook 只在 P6 阶段起拦截作用：实现文件必须先有红证据。
- 阶段证据只由 `check`、`red`、`green`、`attest` 写入。输入文件变化后，证据失效，须重新校验。
- 其余阶段靠成员直接运行命令推进。Hook 不替代阶段校验。

### 5.4 覆盖边界

| 情况 | 结果 |
|---|---|
| Hook 未加载或未授权 | 不触发。直接运行 `gate.mjs check`，条件相同 |
| Shell 命令、其他编辑工具、手工修改 | Hook 拦不到。以阶段校验为准 |
| `git commit --no-verify` | 跳过 Git Hook。受保护的合入流程应执行同一校验 |
| 同一身份可改源码和校验器 | 摘要只能发现正常变更，须独立复核 |

## 6. 使用手册

### 6.1 命令速查

安装、卸载与 Hook 授权由 Coding Agent 按第 0 节完成。下表是 Agent 在后续开发中使用的命令。人只在技能包无法执行时手工运行。

| 目的 | 命令 | 谁运行 |
|---|---|---|
| 自检 | `node .fxcode/gate.mjs selfcheck` | 任何人 |
| 看当前阶段和下一步 | `node .fxcode/gate.mjs status` | 任何人 |
| 登记并校验阶段 | `node .fxcode/gate.mjs check p1`…`p10` | 执行 Agent |
| 只读核对阶段证据 | `node .fxcode/gate.mjs verify p<N>` | 任何人 |
| 复核结论签发 | `node .fxcode/gate.mjs attest p5\|p7\|p10 --by '<姓名>'` | 复核人、御零使本人 |
| 记红 | `node .fxcode/gate.mjs red AC-001` | 开发 Agent |
| 记绿 | `node .fxcode/gate.mjs green AC-001` | 开发 Agent |
| 看 Hook 是否触发过 | `node .fxcode/gate.mjs hooks` | 任何人 |
| 按阶段定位规范行号 | `node .fxcode/gate.mjs reading [p<N>]` | 执行 Agent |
| 检查暂存内容 | `node .fxcode/gate.mjs git` | 任何人 |

安装器参数由技能包使用，人不直接接触：`install.sh <项目> --agent <宿主> [--check] [--uninstall] [--upgrade] [--center <url> [--center-project <id>]] [--git-hook]`。`--center` 写入 `.fxcode/center.json` 后，gate 的事件上报见 6.7 最后一图。

### 6.2 首次使用流程

1. 对 Coding Agent 说一句接入指令（第 0 节）。Agent 完成预检、安装、Hook 授权和触发验证。
2. 对 Agent 说开发目标。总管 从 `.fxcode/START.md` 进入，判断意图。
3. 需要开发时，总管 复制 `.fxcode/task.example.json` 为 `.fxcode/task.json`，填写功能号、AC、实现和测试文件、阶段产物、测试命令。
4. Agent 按第 2 节推进 P1 至 P10。

### 6.3 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| `hooks` 输出为空 | Hook 未授权、未加载，或宿主未重启 | 核对授权，重开会话后再试 |
| 编辑被拒：缺少红证据 | 该 AC 实现文件还没有有效红证据 | 先写测试，运行 `red AC-xxx` |
| 编辑被拒：实现与测试必须分开修改 | 一次编辑同时改了两类文件 | 分两次编辑 |
| 编辑被拒：证据由校验脚本写入 | 直接改了 `.fxcode/evidence/` | 撤销，改用命令 |
| `check` 报输入已变化 | 测试运行期间文件被改 | 停止修改后重跑 |
| 旧评审结论失效 | 规格或设计变更 | 重新 `attest` 并 `check` |
| 安装报冲突 | 目标已有不同内容的同名文件 | 手工合并，原文件不会被覆盖 |
| `校验未通过：缺少文件：.fxcode/task.json` | 还没有任务配置 | 见 6.2 第 4 步 |

### 6.4 角色与权限

| 事项 | 负责人 |
|---|---|
| 阶段推进、派工 | 总管 |
| P5 确认签发 | 御零使本人 |
| P7 复核签发 | 独立复核 Agent，不得是实现者 |
| P10 签字 | 御零使本人 |
| 业务口径、高风险契约变更 | 有权限的人 |
| Hook 授权、AI 工具信任 | 成员自行维护 |

### 6.5 派工通道

总管在会话开始时选一次通道，规则见 [dev-team.md 第 4.1 节](spec/dev-team.md)。

| 序 | 通道 | 条件 |
|---|---|---|
| 1 | rex | `REX_SESSION` 非空且 `rex whoami` 成功 |
| 2 | tmux | `TMUX` 非空且 `tmux display` 成功 |
| 3 | 询问用户 | 宿主有提问工具且用户在线。总管给出卡路径，用户转交并回复 |
| 4 | 子代理 | 以上都不满足。每张卡一个子代理，卡文件是唯一上下文 |

四种通道的任务卡、回报格式和复核隔离相同。回报写在 `.fxcode/cards/<卡名>-report.md`，末行为 `done:` 或 `blocked:`。

### 6.6 卸载

按 term.md「卸载」定义：安装器只删除本安装器创建且内容未变的文件，并输出 JSON 清单。用户数据、已有改动与项目原有文件保留。

| 目的 | 命令 |
|---|---|
| 预览将删除什么（不删除） | `sh install.sh . --uninstall --check` |
| 卸载 | `sh install.sh . --uninstall` |
| 卸载（Windows） | `powershell -File install.ps1 -Uninstall`，预览加 `-Check` |

卸载报告的 `files` 含三个清单：`deleted`（已删除）、`skipped`（保留并写明原因 `changed`／`user-data`／`project-original`）、`retained`（`.fxcode/` 下其余保留文件）。安装器创建的空目录一并移除；非空目录与项目根目录保留。`.fxcode/evidence/`、`.fxcode/center.json`、`.fxcode/task.json` 不删除。

### 6.7 全过程 UML

一次「从接入到交付」的完整过程。安装升级是一次性动作，P1 至 P10 协作环按功能循环。

#### 接入与升级（一次性）

```mermaid
sequenceDiagram
    autonumber
    actor U as 成员
    participant A as 宿主 Agent
    participant I as install.sh
    participant P as 目标项目

    U->>A: 「接入 fxcode」/「升级 fxcode」
    A->>A: 取安装包（技能自带 → 克隆缓存 10 分钟 → Gitee → GitHub）
    A->>I: 预检 --check（或 --upgrade --check）
    I->>P: 只读盘点：语言、框架、冲突
    I-->>A: JSON 报告（planned / reused / conflict）
    A->>U: 报告冲突与提示，等确认
    U->>A: 确认
    A->>I: 正式安装 / --upgrade
    I->>P: 写入 .fxcode/（升级只覆盖安装器文件，补齐缺失，保留 task.json、evidence/ 等项目数据）
    I->>P: gate selfcheck
    I-->>A: 报告（selfcheck: passed）
    A->>U: 提示授权 Hook、重开会话
```

#### 开工与组队（每轮）

```mermaid
flowchart TD
    S[成员给出目标<br/>PRD / 原型 / 一句话] --> J{总管判意图<br/>CONTRACT 1.7}
    J -- 只问原因 / 查检 --> QA[查证回答，不改代码]
    J -- 修复缺陷 --> FIX[复用已有规格，走受影响阶段]
    J -- 新增 / 改行为 --> INTAKE[intake.md 需求接入<br/>原件入 product/sources/]
    INTAKE --> TM{组队：强制}
    TM --> TL[总管按 dev-team.md 第 6 节<br/>登记 team.md]
    TL --> CH[运行通道判定命令<br/>rex → tmux → 询问 → 子代理<br/>写 board.log channel 事件]
    CH --> CARD[写任务卡：金字塔 + MECE<br/>5W2H/OODA 仅信息不全时用]
    CARD --> DIS{卡之间文件范围<br/>是否重叠?}
    DIS -- 不重叠 --> PAR[并行派工<br/>逐卡写 dispatch 事件]
    DIS -- 重叠 --> SER[串行派工]
```

#### 开发循环（P1 至 P10，每条功能走一遍）

```mermaid
sequenceDiagram
    autonumber
    participant TL as 总管
    participant W as 执行会话
    participant R as 复核会话
    participant G as gate.mjs
    participant H as 人（御零使）

    Note over TL,H: P1–P4 产出链：need → spec → model → design/api
    TL->>W: 派卡（dispatch 事件）
    W->>G: check p1…p4（各阶段证据链逐环校验）
    G-->>TL: 放行证据 verdict=pass

    rect rgb(255,245,240)
    Note over TL,H: P5 歧义收敛（人确认）
    TL->>W: 派卡给 design-reviewer
    W-->>H: 争议点 + 歧义点 + 最小示意图
    H-->>W: 逐项确认
    W->>G: attest p5 --by 御零使 → check p5
    end

    rect rgb(240,255,240)
    Note over TL,G: P6 TDD（每条 AC 一轮红绿）
    TL->>W: 派卡给实现者 + unit-tester
    W->>G: red AC-001（断言失败才记红）
    W->>W: 实现，编辑被 before Hook 放行
    W->>G: green AC-001
    W->>G: check p6（gate 核对 board.log dispatch 事件，<br/>未派工即拒绝）
    end

    TL->>R: 派复核卡（与会话 W 不同）
    R->>G: attest p7 --by 评审人 → check p7
    R->>G: check p8 / p9（真实运行配置的测试）
    H->>G: attest p10 --by 御零使（签字）
    TL->>G: check p10
    G-->>TL: P10 证据有效，闭环
    Note over TL,H: 知识沉淀 → 需求池取下一批
```

#### 失败与返工

```mermaid
flowchart LR
    FAIL[校验失败 / 复核发现问题] --> ROOT{定位根因}
    ROOT -- 需求/规格 --> P12[回 P1 或 P2]
    ROOT -- 模型/设计 --> P34[回 P3 或 P4]
    ROOT -- 实现 --> P6[回 P6 同一 AC]
    ROOT -- 测试覆盖 --> P8[回 P8]
    P12 & P34 & P6 & P8 --> RE[写原因与缺陷编号<br/>复跑受影响节点及其下游]
    RE --> SAME{同一节点失败 2 次?}
    SAME -- 是 --> STOP[停。上报总管重定方案]
    SAME -- 否 --> NEXT[继续循环]
```

#### 事件上报（可选，--center 开启）

```mermaid
sequenceDiagram
    autonumber
    participant G as gate.mjs
    participant C as center.mjs
    participant Q as queue.jsonl（本地队列）
    participant S as center-server
    participant B as center-web 看板

    Note over G: Hook 的 start/before/after/stop<br/>只写本地 evidence，不上报
    G->>G: 运行 status / red / green / check / attest
    G->>C: report()（CloudEvents 1.0 信封）
    C->>C: task 事件按内容摘要去重
    alt 服务端可达
        C->>S: POST /api/v1/events（3 秒超时，<br/>FXCODE_CENTER_TOKEN 走 Bearer）
        S->>S: 按项目入库
        S-->>B: 看板读取 /api/v1/projects/:id/board
    else 服务端不可达
        C->>Q: 追加队列（上限 500 条，<br/>超出丢最旧）
        Note over C,Q: 之后每次上报成功<br/>先补传最旧 50 条
    end
```

规则速记：证据只能由 gate 写，Agent 改不了；实现者与复核者永远不同会话；红必须是断言失败；派工必有 dispatch 事件，收工必有 done 事件。

### 6.8 pstack 助手技能

`skills/pstack/` 存放来自 [cursor/plugins](https://github.com/cursor/plugins) 仓库 `pstack/skills/` 的 9 个助手技能。这些技能与 fxcode Spec 规范无关，装到本机 `~/.claude/skills/` 供日常对话使用，不进项目安装器。

| 技能 | 用途 |
|---|---|
| `in-your-own-words` | 用自己的话复述成员目标，确认理解一致 |
| `sharpen` | 把任务改深不改大，重写提示词 |
| `how` | 从代码回答「怎么工作」 |
| `why` | 从提交与 PR 记录回答「为什么这样设计」 |
| `teach` | 调 `how` 与 `why`，合成一份讲解 |
| `recall` | 重建近期工作上下文，输出现状简报 |
| `reflect` | 从会话记录提炼对已有技能的修改建议 |
| `unslop` | 去除 AI 腔的写作规则 |
| `statechart` | 用 TLA+ 检查状态机并画 Mermaid 状态图 |

清单在 `skills/pstack/skills.lock.json`。新增技能：先在 `skills` 数组加名字，再跑 `pull`。排除上游子目录用 `exclude` 数组（当前排除 `statechart/scripts/test` 测试套件）。

升级与安装由 Agent 自主执行，输出 JSON，无交互：

```sh
node scripts/pstack-sync.mjs check     # 比对本地与上游。退出码 2 表示有可升级内容
node scripts/pstack-sync.mjs pull      # 拉取上游到 skills/pstack/，只改有差异的文件
node scripts/pstack-sync.mjs install   # 复制到 ~/.claude/skills/，已存在的同名技能跳过
node scripts/pstack-sync.mjs upgrade   # pull + install 一次完成
```

`check`、`pull` 通过 git 浅克隆取上游（临时目录缓存 10 分钟），不调用 GitHub API，不受匿名限流影响。`install` 不覆盖已安装技能；升级已装技能时先删除 `~/.claude/skills/<名>` 再跑 `install`，或直接手工确认后覆盖。

## 维护验证

维护人在本仓库运行 `npm test`。测试使用临时目录验证安装、阶段校验和红绿证据。
