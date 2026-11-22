# SPEC 开发规范

> 状态：正式 · 版本：v1.0 · 日期：2026-10-07
> 性质：强制规范。适用于引入本包的开发项目，Git 可选。
> 对象：项目成员、御零使和所用 Coding Agent。
> 依据：`SPEC-protocol.md` 的规格原则和 `gherkin.md` 的场景规则。接入项目按 `.fxcode/START.md` 读取已安装规则。

---

## 0. 结论

本规范定义一件事：**按 Spec 开发的完整流程，以及每个阶段的闭环判定。**

三段核心规则：

| # | 规则 | 作用 |
|---|---|---|
| 1 | 每个阶段必须留下证据记录。证据由脚本写入，Agent 无权写。 | 堵「说完成了但没做」 |
| 2 | 每个阶段必须通过可重复运行的校验。Hook 可以触发校验。 | 堵幻觉 |
| 3 | 每个阶段必须形成 PDCA 闭环。不闭环不许进入下一阶段。 | 堵带病流转 |

四个端点为人、Agent、校验脚本和 Spec。见第 1.4 节。

强制力等级：

| 等级 | 记号 | 含义 | 违反后果 |
|---|---|---|---|
| 必须 | MUST | 强制要求 | 阻断。不许进入下一阶段 |
| 应该 | SHOULD | 推荐要求 | 警告。写入证据记录 |
| 可以 | MAY | 可选做法 | 无 |

---

## 1. 总则

### 1.1 适用范围

| 项 | 内容 |
|---|---|
| 适用 | 引入本包的开发项目 |
| 适用者 | 项目人、Coding Agent、评审者、验收者 |
| 不适用 | 无功能开发的纯文档项目 |
| 优先级 | 按所在工具的指令优先级和项目授权执行。项目约定相互冲突时，记录原文并交有权限的人裁决 |

### 1.2 术语

| 术语 | 定义 |
|---|---|
| Spec | 功能规格。含 AC-001..AC-00n |
| AC | 验收标准。一条可判定的行为陈述，带唯一编号 |
| 阶段 | 本规范第 4 章定义的环上节点。不含 INIT 与 TEAM |
| 总管 | 负责意图判定、派工和阶段流转的 AI。机器角色标识为 `team-lead` |
| 轮次 | 一次完整循环。编号 `R-001` 递增。一轮处理一批 AC |
| 返工环 | 同一轮内的失败重做。不增加轮次 |
| 交付环 | 一轮 AC 从需求池走到签字再回到需求池 |
| 知识环 | 跨轮。上轮经验注入下轮 P1、P2、P3 |
| 证据 | 由脚本写入的 JSON 记录，证明某校验已执行 |
| 闭环 | P 入口打勾 → D 产出物落盘 → C 校验写证据 → A 判定放行 |
| Hook | 由 Agent 生命周期事件或 Git 操作触发的脚本 |
| Harness | 部署在 `.fxcode/` 的规范工具链 |
| 埋点 | 业务运行时事件，带 `trace_id` |
| 交付包 | 功能验收后的产物集合 |

### 1.3 通用禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-1.3.1 | 禁止未写 Spec 就写代码 | MUST |
| M-1.3.2 | 禁止 Agent 自己写证据文件 | MUST |
| M-1.3.3 | 禁止把 `not_run` 写成 `pass` | MUST |
| M-1.3.4 | 禁止弱化断言或造假数据让测试通过 | MUST |
| M-1.3.5 | 禁止实现者复核自己的产出 | MUST |
| M-1.3.6 | 禁止测试侧自创 AC 编号 | MUST |
| M-1.3.7 | 禁止跳过阶段进入下一阶段 | MUST |
| M-1.3.8 | 必做检查缺工具、缺证据或未执行时，记录阻塞。确实超出范围的检查按第 4.4.2 节登记 `na` | MUST |

### 1.4 四端闭环

本规范靠四个端点互相约束。缺一个端点，闭环断开。

| 端 | 角色 | 输入 | 输出 | 断开的后果 |
|---|---|---|---|---|
| 人 | 有权限的项目责任人 | 业务意图、口径、验收签字 | 需求、裁决、反馈、签字 | 无最终拍板人 |
| Agent | Coding Agent | Spec、设计、任务卡 | 代码、测试、产出物 | 无实现者 |
| 校验脚本 | `.fxcode/gate.mjs` | 阶段产物、测试结果、前置证据 | 判定、证据 | 无法复跑和检查判定 |
| Spec | `spec.md` 等 | 需求与口径 | AC、设计、任务、场景 | 无判据，各自解释 |

闭环路径：

```text
人确认规格 → Agent 按规格写测试和实现 → 脚本校验并记证据 → 人验收签字 → 下一轮
```

| # | 规则 | 等级 |
|---|---|---|
| M-1.4.1 | 任一阶段的四个端点必须齐全。缺一端不许开工 | MUST |
| M-1.4.2 | Spec 是唯一判据源。人与 Agent 的解释冲突时以 Spec 为准 | MUST |
| M-1.4.3 | 脚本证据是阶段放行的必要条件。人工评审和签字按对应阶段执行 | MUST |

### 1.5 文档要求

文档即契约。不写进文档的行为视为未约定。

| # | 要求 | 等级 | 判定 |
|---|---|---|---|
| M-1.5.1 | 每份文档有唯一路径，路径写进本规范 | MUST | 路径存在 |
| M-1.5.2 | 文档用 Markdown。表格用管道语法 | MUST | 文件后缀 `.md` |
| M-1.5.3 | 术语只用 `.fxcode/product/term.md` 的定义。不许另造词 | MUST | `grep` 术语表 |
| M-1.5.4 | 每条事实可追溯到源头：代码、规格、标准或人确认 | MUST | 有来源引用 |
| M-1.5.5 | 标准引用写编号。如 ISO 8601、OpenTelemetry Semantic Conventions | MUST | 有编号 |
| M-1.5.6 | 未追溯的论断必须标「经验判断」 | MUST | 有无标记 |
| M-1.5.7 | 变更先有有效规格、设计和任务依据。行为或设计变化时，先更新受影响的文档 | MUST | 对照变更前后的文档和代码 |
| M-1.5.8 | 文档不含密钥、口令、个人数据明文 | MUST | 扫描 |

变更入口：

| 改什么 | 写哪里 |
|---|---|
| 行为 | 先改 `spec.md`，再检查设计、任务和测试 |
| 方案 | 改 `design.md`，同步公共设计 |
| 数据 | 改 Schema 或迁移脚本，同步数据设计 |
| 进度 | 改 `tasks.md` |
| 术语 | 改 `term.md`，检查全部引用 |
| 接口 | 改 `api.md`，同步全部调用方 |
| 交付范围 | 改 `docs/05-iterations/` 或 `docs/06-releases/` |

文档类型与路径：

| 类型 | 路径 | 责任角色 |
|---|---|---|
| 入口 | `SPEC.md` | 已定。只指向其他文件 |
| 全局协议 | `SPEC-protocol.md` | 已定。只写理念与原则 |
| 本规范 | `SPEC-STANDARD.md` | 已定。唯一规则源 |
| 组队规范 | `dev-team.md` | 已定 |
| AI 约束 | `AGENTS.md` | 项目自定 |
| 术语表 | `.fxcode/product/term.md` | spec-owner |
| 需求池 | `.fxcode/product/backlog.md` | spec-owner |
| 产品需求 | `.fxcode/product/prd.md` | spec-owner |
| 需求原件 | `.fxcode/product/sources/` | spec-owner。只读 |
| 来源映射 | `.fxcode/product/source-map.md` | spec-owner |
| 原型盘点 | `.fxcode/features/<feature>/prototype-map.md` | frontend-dev |
| 原型原件 | `.fxcode/features/<feature>/prototype/` | frontend-dev |
| 模块设计 | `docs/02-design/modules/` | system-architect |
| 系统架构 | `docs/02-design/architecture.md` | system-architect |
| 需求 | `.fxcode/features/<feature>/need.md` | spec-owner |
| 规格 | `.fxcode/features/<feature>/spec.md` | spec-owner |
| 模型 | `.fxcode/features/<feature>/model.md` | system-architect |
| 设计 | `.fxcode/features/<feature>/design.md` | system-architect |
| 接口 | `.fxcode/features/<feature>/api.md` | system-architect |
| 任务 | `.fxcode/features/<feature>/tasks.md` | system-architect |
| 原型 | `.fxcode/features/<feature>/ui-prototype.html` | frontend-dev |
| 评审 | `.fxcode/features/<feature>/review-*.md` | 评审者 |
| 测试场景 DSL | `docs/04-tests/<层>/<feature>.feature` | e2e-dev / unit-tester |
| 测试策略 | `docs/04-tests/strategy.md` | e2e-tester |
| 决策记录 | `.fxcode/features/<feature>/decisions.md` | system-architect |
| 迭代记录 | `docs/05-iterations/` | team-lead |
| 发布记录 | `docs/06-releases/` | team-lead |
| 运维手册 | `docs/07-operations/runbook.md` | team-lead |
| 知识库 | `.fxcode/kb/` | knowledge-manager |

### 1.6 AI 协作纪律

| # | 纪律 | 等级 |
|---|---|---|
| M-1.6.1 | 先读再动。读 `AGENTS.md`、`term.md`、当前功能三件套、相关模块设计 | MUST |
| M-1.6.2 | 不扩范围。执行当前任务，不顺手重构 | MUST |
| M-1.6.3 | 主动纠偏。发现错误前提、目标冲突或逻辑缺口时，按第 4.9 节举证，并提出能验证的最小方案 | MUST |
| M-1.6.4 | 遵守裁决权限。未授权的业务口径和高风险契约变更由有权限的人裁决 | MUST |
| M-1.6.5 | 决定回写。聊天确认的结论写入对应文档 | MUST |
| M-1.6.6 | 证据完成。完成声明不代替测试证据 | MUST |
| M-1.6.7 | 不弱化契约。不降验收标准、不弱化断言、不隐藏失败 | MUST |
| M-1.6.8 | 用专业判断实现用户目标。在已授权范围内，直接推进明确、可逆的工程决定。记录依据和验证结果 | MUST |

### 1.7 意图判定

成员可以用自然语言说明目标并提供已有证据。总管 结合当前对话、任务和项目规则，判断用户要的结果、本轮是否需要采取行动，以及用户是否在调整当前任务。

| 意图 | 总管 的处理方式 |
|---|---|
| 问原因、检查或仅评审 | 读取现状和证据。报告结论。保留项目内容 |
| 修复违反既定规格的问题 | 复用已有业务口径。定位需要复查的阶段和验收条件。按第 4 章及各阶段规则继续 |
| 提供 PRD、原型或功能需求描述 | 按 `intake.md` 接入。产出来源映射、需求池和 `need.md` 草稿，再进入第 5 章 |
| 新增或改变业务行为 | 核对原始业务证据和影响范围。按第 5 章进入需求分析，再按阶段推进 |
| 调整当前任务 | 把新要求纳入当前任务。核对受影响的规格、测试和证据。按第 4 章决定返工阶段 |

能够从现有证据确定意图时，总管 应直接处理。不同解释会实质改变行动或范围且证据不足时，只确认一个关键问题。业务口径冲突和高风险授权仍按第 4.9 节处理。阶段命令由承担任务的 Agent 运行。

---

## 2. 初始化 harness（INIT）

### 2.1 目的

把规范工具链部署到指定项目目录。使人和 Agent 在同一套约束下工作。

### 2.2 必须动作

1. 选择目标项目目录。确认 Node.js 为 22 或更新版本，目录可写。
2. 在 macOS 或 Linux 运行 `sh /path/to/23_agents/install.sh . --check`。在 Windows 运行 `& 'C:\path\to\23_agents\install.ps1' . -Check`。`.` 表示当前目录。
3. 查看项目语言、框架、数据库类型和 Coding Agent 的识别结果。按需指定 Agent。Git 项目可以请求安装 Git Hook。
4. 确认无冲突后，去掉预检参数，执行安装。查看自检结果和 Hook 状态。
5. 成员按 `.fxcode/START.md` 与 Agent 开始工作。意图需要进入开发流程时，总管 按实际任务准备 `.fxcode/task.json`。

### 2.3 项目目录规范

目标项目把工具链文件直接放入 `.fxcode/`。`.fxcode/START.md` 是成员和 Agent 的入口。项目源码、业务规格和测试文件沿用项目既有目录。

| 文件 | 职责 |
|---|---|
| `.fxcode/START.md` | 项目 Agent 开工说明 |
| `.fxcode/CONTRACT.md` | 项目侧的完整规范副本 |
| `.fxcode/SPEC-protocol.md` | 规格与领域设计原则 |
| `.fxcode/dev-team.md` | 组队、派工和复核规则 |
| `.fxcode/gherkin.md` | 规格及场景的 Gherkin 规则 |
| `.fxcode/roles/` | 角色定义 |
| `.fxcode/agent-template.md` | 角色模板 |
| `.fxcode/issue.md` | 问题讨论模板 |
| `.fxcode/install.json` | 安装版本 |
| `.fxcode/gate.mjs` | 阶段校验、TDD 校验和 Hook 适配 |
| `.fxcode/test-reporter.mjs` | Node.js 原生测试报告入口 |
| `.fxcode/templates/test-config/` | 按已识别语言部署的测试接入模板。支持 Java、Python 和 JavaScript/TypeScript |
| `.fxcode/task.example.json` | 项目任务配置示例 |
| `.fxcode/task.json` | 当前任务配置。总管 在需要开发时准备 |
| `.fxcode/team.md` | 总管 登记执行角色和独立复核关系 |
| `.fxcode/board.md`、`.fxcode/board.log` | 总管 维护的看板和阶段日志。各角色按阶段登记事件 |
| `.fxcode/pre-commit` | Git pre-commit 入口 |
| `.fxcode/evidence/` | 校验脚本生成的阶段和测试证据 |
| `.fxcode/logs/`、`.fxcode/screenshots/` | 按阶段规则生成的日志和截图 |
| `.fxcode/delivery/`、`.fxcode/kb/` | 阶段交付和经验记录 |

宿主入口文件让 Agent 开工前读 `.fxcode/START.md`。路径为 `AGENTS.md`（Codex、OpenCode、Grok）、`CLAUDE.md`、`GEMINI.md`、`.github/copilot-instructions.md`、`.cursor/rules/fxcode.mdc`。项目已有同名文件时，安装器不修改，只在报告中提示要加入的内容。

宿主要求的 Hook 注册文件留在该宿主规定的项目路径。Codex 使用 `.codex/hooks.json`。Claude Code 使用 `.claude/settings.json`。Git 使用该项目的 Hook 目录。注册文件将校验交给 `.fxcode/` 中的脚本。

总管 按语言模板接入项目已有的测试命令。模板不替换项目测试入口或安装运行依赖。

### 2.4 禁令

- 预检只读。重复安装时复用内容一致的文件。内容冲突时，在写入前报告路径。
- 安装器只写入目标项目。不得修改用户级配置或 Git 配置。全局设置由成员自行决定。
- 数据库检测只记录类型和项目文件依据。不得连接数据库或读取凭据。
- 项目必须保留原有 Hook。御零使负责合并接入并复测。

### 2.5 工具自查

- 缺少受支持的 Node.js 或目标目录不可写时，提示后停止。
- 语言、框架、数据库或 Agent 缺少证据时，报告未识别。基础安装可以继续。
- 需要 Agent Hook 时，选择安装器实际支持的适配器。无法判定 Agent 时，提示成员明确指定。
- `--git-hook` 仅用于 Git 项目。使用其他项目类型时，直接运行阶段校验或使用 Agent Hook。
- 缺项目测试工具时，报告缺失项。对应阶段暂停。

### 2.6 Hook 校验

按第 15 章验证已启用的 Hook。区分文件已配置、宿主授权待确认和触发已验证。只有在宿主或 Git 中实际触发后，才报告该 Hook 已验证。Hook 不可用时，使用直接校验入口。

### 2.7 闭环条件

项目内的 `.fxcode/START.md` 可读，校验入口自检通过。预检与安装结果说明检测依据、保留的文件、冲突和所选 Hook 状态。实际任务从意图判定开始，按对应阶段运行校验。

---

## 3. 多 Agent 组队规范（TEAM）

### 3.1 目的

确定本次开发由哪些角色参与，谁做实现，谁做复核。保证复核隔离。

本节是摘要。完整规则见 `dev-team.md`（派工与派工通道、会话管理、复核隔离矩阵、待裁决上报、收工流程）。派工通道按 rex、tmux、询问用户、子代理的顺序选择，见 `dev-team.md` 第 4.1 节。

需要开发时必须组队。总管按 `dev-team.md` 第 6 节最少配置登记 `.fxcode/team.md` 并派工。实现和复核必须是不同会话。P6/P7 的阶段校验核对 `.fxcode/board.log` 的 dispatch 事件，未派工不放行。

### 3.2 角色清单

| 角色 | 缩写 | 职责 | 会话命名 |
|---|---|---|---|
| team-lead | TL | 派工、关口裁决、收工 | `tl-001` |
| spec-owner | SO | 需求分析、功能规格、AC 编号所有权 | `so-001` |
| domain-expert | DE | 业务口径 | `de-001` |
| system-architect | SA | 数据模型设计、技术设计 | `sa-001` |
| backend-dev | BD | 后端实现 | `bd-001` |
| frontend-dev | FD | 前端实现 | `fd-001` |
| e2e-dev | ED | e2e 脚本与接口测试脚本实现 | `ed-001` |
| unit-tester | UT | 单元测试 | `ut-001` |
| e2e-tester | ET | e2e 执行与报告 | `et-001` |
| code-reviewer | CR | 开发评审。复核代码与测试 | `cr-001` |
| design-reviewer | DR | 设计歧义分析。列争议与逻辑歧义 | `dr-001` |
| acceptance-tester | AT | 功能验收。跑 ego、跑接口测试、出报告 | `at-001` |
| knowledge-manager | KM | 知识沉淀与检索 | `km-001` |

命名规则：

| # | 规则 | 等级 |
|---|---|---|
| M-3.2.1 | 角色名由 2–3 个英文单词组成，小写，连字符分隔 | MUST |
| M-3.2.2 | 缩写取各单词首字母，大写，2–3 个字符 | MUST |
| M-3.2.3 | 会话名 = 缩写小写 + 连字符 + 三位序号 | MUST |
| M-3.2.4 | 缩写在全项目唯一 | MUST |

角色身份文件在 `roles/*.md`。角色数量可变。最少配置见 `dev-team.md` 第 6 章。

### 3.3 必须产出

`.fxcode/team.md`。字段：

| 字段 | 类型 | 必填 | 含义 |
|---|---|---|---|
| `feature` | string | 是 | 功能编号 |
| `roles` | object | 是 | 每个角色：`{name, session, scope}` |
| `review_matrix` | object | 是 | `{产出物: 复核者}` |
| `isolation_check` | bool | 是 | 复核矩阵无自审 |
| `time` | string | 是 | ISO 8601 UTC |

### 3.4 复核隔离与最少配置

复核隔离矩阵与最少配置见 `dev-team.md` 第 5 章与第 6 章。本节只定 `.fxcode/team.md` 的判定入口。

| # | 规则 | 等级 | 判定 |
|---|---|---|---|
| M-3.4.1 | `.fxcode/team.md` 的 `review_matrix` 覆盖全部产出物 | MUST | 无空行 |
| M-3.4.2 | `review_matrix` 无自指。实现者 ≠ 复核者 | MUST | 逐行比对 |
| M-3.4.3 | 最少配置满足复核隔离矩阵 | MUST | 与 `dev-team.md` 第 6 章比对 |

### 3.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-3.5.1 | 禁止一个 Agent 兼任实现与复核同一产出物 | MUST |
| M-3.5.2 | 禁止未列在 `.fxcode/team.md` 的角色产出物进入阶段 | MUST |
| M-3.5.3 | 禁止用会话数作为组队依据。会话只反映运行实例 | MUST |

### 3.6 校验

总管核对 `.fxcode/team.md` 中的角色与复核矩阵。发现冲突时，暂停派工并修正。

### 3.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | 功能清单已定 |
| D | `.fxcode/team.md` 落盘 |
| C | 复核矩阵无自审，覆盖全部产出物 |
| A | `.fxcode/team.md` 证据 `verdict=pass` |

---

## 4. 开发流程（循环）

### 4.1 流程是循环

不是一次性流水线。每一轮取一批 AC，走完整个环，回到入口取下一批。

```mermaid
flowchart TD
  POOL[(需求池 backlog<br/>SO 维护)]
  POOL --> P1["P1 需求分析<br/>SO + DE"]
  P1 --> P2["P2 功能规格<br/>SO"]
  P2 --> P3["P3 数据模型<br/>SA"]
  P3 --> P4["P4 技术设计<br/>SA + FD"]
  P4 --> P5["P5 歧义收敛<br/>SA + 人"]
  P5 --> P6["P6 TDD 开发<br/>BD + FD + UT"]
  P6 --> P7["P7 开发评审<br/>CR"]
  P7 --> P8["P8 集成测试<br/>ED + ET"]
  P8 --> P9["P9 功能验收<br/>AT"]
  P9 --> P10["P10 交付验收<br/>人"]
  P10 --> KB["知识沉淀<br/>KM"]
  KB -->|下一轮 R+1| POOL
  KB -.检索注入.-> P1
  KB -.检索注入.-> P2
  KB -.检索注入.-> P3
  P5 -.返工.-> P4
  P5 -.返工.-> P3
  P7 -.返工.-> P6
  P8 -.返工.-> P2
  P9 -.返工.-> P6
  P10 -.返工.-> P9
  TL{{team-lead<br/>派工 / 关口放行 / 收工}}
  TL -.-> P1
  TL -.-> P6
  TL -.-> P10
```

### 4.2 三层环

| 环 | 范围 | 触发 | 回到 | 结果 |
|---|---|---|---|---|
| 返工环 | 单个节点 | 校验失败或独立复核发现问题 | 根因所在节点 | 同一轮内重做 |
| 交付环 | 一轮 AC | P10 签字 | 需求池，取下一批 | 轮次 +1 |
| 知识环 | 跨轮 | 每轮失败根因与裁决 | 下一轮 P1、P2、P3 检索注入 | `refs` 计数 |

三个环同时存在。返工环在轮内，交付环是轮本身，知识环跨轮。

### 4.3 一轮的定义

| 项 | 内容 |
|---|---|
| 轮次编号 | `R-001` 递增 |
| 一轮范围 | 一批 AC。来自需求池的新增、变更或缺陷 |
| 入口条件 | 需求池有条目；阻塞任务清零；上一轮已签字 |
| 出口条件 | P10 签字；知识已沉淀；交付包已归档 |
| 未闭环时 | 不取下一批。禁止并行开新轮 |

| # | 规则 | 等级 |
|---|---|---|
| M-4.3.1 | 一轮只能有一个功能增量。跨功能的 AC 分批 | MUST |
| M-4.3.2 | 上一轮未签字时不得开新轮 | MUST |
| M-4.3.3 | 轮次号写入 `.fxcode/board.log` 说明段 | MUST |
| M-4.3.4 | 返工不增加轮次。返工属同一轮 | MUST |

### 4.4 节点总表

`INIT` 与 `TEAM` 不在环上。`INIT` 只跑一次；`TEAM` 每轮开工校验，角色不变则不重建。

| 节点 | 名称 | 主责 | 入口条件 | 关键产物 | 出口条件 |
|---|---|---|---|---|---|
| INIT | 初始化 harness | team-lead | 已选择项目目录，Node.js 可用 | 项目内的 `.fxcode/` | 有可运行的校验入口 |
| TEAM | 组队 | team-lead | 功能清单 | `.fxcode/team.md` | 复核矩阵无冲突 |
| P1 | 需求分析 | spec-owner + domain-expert | PRD / 业务口径 | `need.md` | 无未决问题进入 AC |
| P2 | 功能规格设计 | spec-owner | `need.md` | `spec.md` | 每条 AC 有验证方式 |
| P3 | 数据模型设计 | system-architect | P2 证据有效且通过 | `model.md` | 模型完整。适用范围以第 7 章为准 |
| P4 | 技术设计 | system-architect。涉及界面时，由 frontend-dev 参与 | P3 证据有效且通过 | `design.md`、`tasks.md`。接口和原型按第 8 章产出 | 设计齐全，任务有优先级 |
| P5 | 歧义收敛 | design-reviewer 列点，御零使确认 | P4 证据 pass | `review-design.md` | 人确认无空项 |
| P6 | TDD 开发 | unit-tester 与承担实现的 backend-dev 或 frontend-dev | P5 证据有效且通过 | 代码、测试和红绿证据 | 全部 AC 有有效绿证据 |
| P7 | 开发评审 | code-reviewer | P6 证据有效且通过 | `review-code.md` | 无未处理高优问题 |
| P8 | 集成测试 | e2e-dev + e2e-tester | P7 证据有效且通过 | 真实链路测试报告及适用产物 | 每条 AC 的配置用例通过 |
| P9 | 功能验收 | acceptance-tester | P8 证据有效且通过 | 验收报告及适用的接口或界面证据 | 全部 AC 通过 |
| P10 | 交付验收 | 人 | P9 绿 | 反馈表 + 交付包 | 人签字 |

#### 4.4.1 角色缩写

| 缩写 | 角色 | 会话前缀 |
|---|---|---|
| TL | team-lead | `tl` |
| SO | spec-owner | `so` |
| DE | domain-expert | `de` |
| SA | system-architect | `sa` |
| BD | backend-dev | `bd` |
| FD | frontend-dev | `fd` |
| UT | unit-tester | `ut` |
| ED | e2e-dev | `ed` |
| ET | e2e-tester | `et` |
| CR | code-reviewer | `cr` |
| DR | design-reviewer | `dr` |
| AT | acceptance-tester | `at` |
| KM | knowledge-manager | `km` |

#### 4.4.2 阶段放行

团队按第 4.4 节安排执行和复核。执行者与复核者必须来自不同会话。总管核对产物、检查项、脚本证据。P5 由御零使确认。P7 由独立复核人确认。御零使签署 P10。

项目按固定顺序取得 P1 至 P10 的有效放行证据。修复已有缺陷时可以复用仍有效的前置产物和证据。任何阶段都不能用 `na` 跳过。校验入口和可执行范围见第 15 章。

无数据库、HTTP 接口、界面或适用埋点时，责任角色在当前阶段产物中列明不适用项及原因。复核人核对其范围和依据。有适用条件的产物按章节生成并登记为阶段输入。必备文档和阶段仍然保留。例：无界面的命令行功能在设计与验收记录中说明无界面，按 CLI 输入、退出码和真实输出完成测试。

`na` 只用于确实不适用的检查或产物。缺少工具、未执行、失败或覆盖缺口均不能以 `na` 获得放行。配置的必做测试必须真实通过。

### 4.5 每节点固定四段

每个节点章节必须写四段。缺一段视为规范不完整。

| 段 | 内容 |
|---|---|
| 目的 | 该节点为什么存在 |
| 必须产出 | 产物路径 + 判定方式 + 责任角色 |
| 禁令 | 该节点不许做的事 |
| 校验与闭环条件 | 校验动作、放行条件和失败处置 |

### 4.6 节点闭环

| 环节 | 判定 |
|---|---|
| P（Plan） | 入口条件逐项打勾。缺项不许开工 |
| D（Do） | 产出物写入固定路径。路径在规范中写明 |
| C（Check） | 运行校验脚本并核对证据。人工复核按本阶段规则执行 |
| A（Act） | 独立复核符合要求且阶段证据为 `pass` 时进入下一阶段。失败或缺证据则暂停并返工。分项 `na` 按第 4.4.2 节处理 |

### 4.7 返工规则（返工环）

| 失败点 | 返工目标 |
|---|---|
| P2 AC 不可判定 | P2。业务口径缺失时回 P1 |
| P3 表与状态机不完整 | P3。规格遗漏时回 P2 |
| P4 设计缺段或任务无优先级 | P4。上游模型错误时回 P3 |
| P5 人确认有空项或需补设计 | P4 或 P3 |
| P6 红转绿失败 | P6，不跨节点 |
| P7 发现问题 | 设计问题回 P3 或 P4。实现问题回 P6 |
| P8 AC 未覆盖 | 场景或用例遗漏回 P8。AC 本身遗漏时回 P2 |
| P9 验收不通过 | 验收执行问题回 P9。实现或设计错误回对应阶段 |
| P10 人工不通过 | P9 |

| # | 规则 | 等级 |
|---|---|---|
| M-4.7.1 | 按根因回到影响最早的节点 | MUST |
| M-4.7.2 | 返工必须写原因与缺陷编号 | MUST |
| M-4.7.3 | 返工后必须从受影响节点重新校验 | MUST |
| M-4.7.4 | 同一节点返工 2 次仍失败时，停。上报 team-lead，重定方案 | MUST |

### 4.8 评审与验收 Agent

P7 的评审和 P9 的功能验收由独立 Agent 执行。P5 由御零使逐项确认设计争议与歧义。P10 的交付确认由御零使执行。

| # | 规则 | 等级 |
|---|---|---|
| M-4.8.1 | 评审与验收由独立 Agent 执行。不得由实现者兼任 | MUST |
| M-4.8.2 | 评审与验收 Agent 必须独立复跑校验。不得只读实现者提交的证据 | MUST |
| M-4.8.3 | 评审与验收 Agent 的证据由自己执行产生。不得复制实现者证据 | MUST |
| M-4.8.4 | code-reviewer 不得参与 P6 实现。design-reviewer 不得参与 P3、P4 设计 | MUST |
| M-4.8.5 | 验收用的接口测试脚本由 e2e-dev 编写。acceptance-tester 只执行与判定 | MUST |
| M-4.8.6 | 评审结论为结构化文件。每条结论可追溯到证据路径 | MUST |

三者分工：

| 阶段 | Agent | 复核对象 | 不得参与 |
|---|---|---|---|
| P5 | design-reviewer 列点，御零使确认 | 设计文档本身 | design-reviewer 不参与 P3、P4 设计 |
| P7 | code-reviewer | 代码、测试、与设计的一致性 | P6 实现 |
| P9 | acceptance-tester | 真实链路及适用的界面或接口 | P6 实现、接口脚本编写 |

独立复跑的含义：

| 错的做法 | 对的做法 |
|---|---|
| 读实现者的证据，写「已核对」 | 自己执行一次测试命令，产生自己的证据 |
| 抄实现者的截图路径 | 自己跑一次，产生自己的截图 |
| 接受实现者的「已完成」声明 | 用 `verdict` 字段与 `exit_code` 判定 |

### 4.8.1 任务卡模型思维

派工卡按第 4.1.3 节写卡，并用以下模型约束表达。模型用于组织信息，不新增阶段，不替代阶段证据。

| 模型 | 在卡中的用途 |
|---|---|
| 金字塔原理 | 先写结论，再展开角色定义、任务描述和判定标准 |
| 5W2H | 写清 What、Who、When、Where、Why、How、How much |
| 演绎推理 | 大前提为规范条款，小前提为本功能事实，结论为可执行检查项 |
| MECE | 只读、可写、禁止文件互斥且穷尽；并行卡的文件范围不重叠 |
| 第一性原理 | 先写真实要求、不变量、硬约束和失败路径，再写做法 |
| OODA | 按观察、判断、决策、行动四步写执行过程 |

| # | 规则 | 等级 |
|---|---|---|
| M-4.8.1.1 | 卡首段写结论；角色定义、任务描述、判定标准分别成段 | MUST |
| M-4.8.1.2 | 卡信息不完整时用 5W2H 补齐，七项齐全，不合并、不留空 | SHOULD |
| M-4.8.1.3 | 判定标准写成大前提、小前提、结论三段 | MUST |
| M-4.8.1.4 | 范围按互斥且穷尽列只读、可写、禁止文件 | MUST |
| M-4.8.1.5 | 执行步骤可按观察、判断、决策、行动四步排列 | SHOULD |

### 4.9 问题讨论

一次只讨论一个问题。本仓库的模板位于 `templates/issue.md`。接入项目用 `.fxcode/issue.md` 登记四段。

1. **问题现状**。先写真实业务、界面或单据和操作结果，再引用脱敏数据证据。引用规则原文，列出系统实际读取的字段和判定。
2. **问题原因**。定位第一处偏差，给出支持原因的证据。原因未查明时，写「未知」。推测标为「经验判断」。
3. **解决方案**。写明预期行为、改动范围和受影响的验收标准。给出输入、操作和预期结果。
4. **价值决策（奥卡姆剃刀）**。先排除违反业务规则、标准或验收条件的方案。比较可行方案的收益和改动、维护、恢复成本。选择依赖和假设最少的可行方案。记录决定、理由、裁决人和日期。

```text
发现缺口 → 记录现状 → 核对原因
  ├─ [原因未知] → 补证据 → 核对原因
  └─ [原因已证实] → 写方案 → 作价值裁决
      ├─ [暂缓或维持现状] → 记录理由与影响
      └─ [采用] → 更新受影响的规格或设计 → 返工 → 复验
```

### 4.10 发布与复盘

P10 签字后，有上线要求的交付先准备发布记录、验证步骤和恢复方案。御零使确认后，由有权限的人员发布。发布后执行预先约定的业务核查。核查失败时，按批准方案处置或恢复。保留发布结果。

复盘时登记已验证的根因、裁决和结果。待办事项回到需求池。没有上线要求时，P10 后直接归档并复盘。

## 5. P1 需求分析

### 5.1 目的

把业务目标转成可判定的需求。确定范围与非目标。暴露分歧。

### 5.2 必须产出

`.fxcode/features/<feature>/need.md`。责任角色：spec-owner，domain-expert 复核。

| 段 | 必填内容 |
|---|---|
| 目标 | 该功能解决什么问题。引用已确认的业务口径或原始证据 |
| 角色 | 谁使用，什么权限 |
| 场景 | 用户视角的典型路径 |
| 范围 | 做什么 |
| 非目标 | 明确不做什么 |
| 疑点 | 未定口径清单 |
| 埋点需求 | 每条候选行为是否需埋点 |

### 5.3 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-5.3.1 | 七段齐全 | 按第 5.2 节逐段核对 | MUST |
| M-5.3.2 | 非目标段有可读内容 | 核对正文 | MUST |
| M-5.3.3 | 疑点清单为空或已全部关闭 | 每项有「已定」标记与结论 | MUST |
| M-5.3.4 | 新术语已入 `.fxcode/product/term.md` | `grep <term> term.md` | MUST |

### 5.4 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-5.4.1 | 禁止用假设代替已确认口径 | MUST |
| M-5.4.2 | 禁止把未决问题带进 P2 | MUST |
| M-5.4.3 | 禁止在此阶段写实现方案 | MUST |

### 5.5 校验

规格负责人按第 5.3 节核对产物。运行 `check p1` 生成阶段证据。未关闭问题由责任人记录为阻塞。

### 5.6 闭环条件

| 环节 | 条件 |
|---|---|
| P | 已有业务要求或原始证据。有 PRD、原型或描述时，`intake.md` 闭环条件已满足 |
| D | `need.md` 七段齐全 |
| C | 5.3 全部 MUST 判定通过；证据 `verdict=pass` |
| A | 疑点全部关闭；spec-owner 交付 team-lead，流转 P2 |

---

## 6. P2 功能规格设计

### 6.1 目的

把需求转成验收标准。每条 AC 可判定、可测、可追溯。

### 6.2 必须产出

`.fxcode/features/<feature>/spec.md`。责任角色：spec-owner。AC 的业务断言和编号以该文件为唯一来源。测试及其他文档引用相同 AC 编号。

| 段 | 必填内容 |
|---|---|
| 目标 | 从 `need.md` 继承 |
| 范围 / 非目标 | 从 `need.md` 继承 |
| 行为规则 | 业务规则，可判定 |
| 输入输出 | 字段、类型、约束 |
| 异常边界 | 每个异常有处置 |
| 验收标准 | `AC-001..AC-00n`，Gherkin 格式 |
| 界面约束 | 有界面功能按第 17 章写内容。无界面时记录不适用原因 |
| 埋点清单 | 每条 AC 标注是否需要埋点。适用时列事件名 |

### 6.3 AC 格式

AC 用 Gherkin。格式见 `gherkin.md`。

```gherkin
场景: 重复提交被拒绝（AC-003）
  假如 存在订单 SO-2026-001
  当 用户再次提交相同单号
  那么 返回 422
  并且 落库行数保持 1
```

每条 AC 必须说明验证方式。P6 至 P9 的可执行映射见第 10、12、13 章。人工操作可以补充验收证据。

### 6.4 AC 三问

每条 AC 必须过三问。任何一问答不上即重写。

| 问 | 答不上时 |
|---|---|
| 给谁看？ | 角色未定 → 退回 P1 |
| 看什么？ | 结果不可观察 → 重写 |
| 怎么算过？ | 判定条件缺失 → 重写 |

### 6.5 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-6.5.1 | 同一功能内 AC 编号唯一，按新增顺序编号。已有编号保持稳定 | 对照场景与存量引用 | MUST |
| M-6.5.2 | 每条 AC 有一条 Gherkin 场景或场景大纲 | 每个 AC 号在场景标题中出现一次 | MUST |
| M-6.5.3 | 每条 AC 有验证方式 | 复核验证方式是否能检查 Then | MUST |
| M-6.5.4 | Then 写可观察结果 | 核对业务结果及可观察的接口、界面或命令输出 | MUST |
| M-6.5.5 | 界面约束段有内容或不适用说明 | 核对第 6.2 节 | MUST |
| M-6.5.6 | 每条 AC 标注埋点适用性 | 按 AC 编号逐条核对 | MUST |

### 6.6 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-6.6.1 | 禁止 AC 写成实现方式 | MUST |
| M-6.6.2 | 禁止未决问题出现在 AC 内 | MUST |
| M-6.6.3 | 禁止其他角色修改 AC 编号或新增 AC | MUST |
| M-6.6.4 | 禁止 AC 缺少验证方式 | MUST |

### 6.7 校验

独立复核人按第 6.5 节核对验收标准。运行 `check p2` 生成阶段证据。

### 6.8 闭环条件

| 环节 | 条件 |
|---|---|
| P | `need.md` 疑点已关闭 |
| D | `spec.md` 八段齐全。条件项有实际内容或不适用说明 |
| C | 6.5 全部 MUST 通过；证据 `verdict=pass` |
| A | domain-expert 复核口径；测试侧复核可测性；流转 P3 |

---

## 7. P3 数据模型设计

### 7.1 目的

把 AC 落成模型。确定流程、数据库表、领域模型、状态设计。

### 7.2 必须产出

`.fxcode/features/<feature>/model.md`。责任角色：system-architect。

四块均保留。没有持久化、状态迁移或聚合事务时，在对应块写明范围和原因。仍须说明输入、输出、数据约束和关联 AC。无数据库的功能可注明数据只在内存中转换。

| 块 | 必填内容 | 判定条件 |
|---|---|---|
| 流程 | 输入、处理、输出。存在状态迁移时附 Mermaid `stateDiagram-v2` | 全部结果可定位到 AC。每个适用状态有进入条件与退出条件 |
| 数据库表 | 涉及持久化时列出表、字段、约束和索引 | 可定位 AC 使用的持久化字段 |
| 领域模型 | 适用的数据形态和不变量 | 适用事务不跨聚合边界 |
| 状态设计 | 有状态迁移时列状态枚举、迁移表、触发事件、非法迁移处置 | 非法迁移有明确拒绝行为 |

### 7.3 状态设计格式

有状态迁移时，迁移表使用以下七列。

| 源状态 | 目标状态 | 触发事件 | 前置条件 | 后置效果 | 非法处置 | 关联 AC |
|---|---|---|---|---|---|---|

非法迁移必须写处置。禁止写「忽略」。

### 7.4 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-7.4.1 | 有状态迁移时，状态机图存在 | 逐状态核对 | MUST |
| M-7.4.2 | 有状态迁移时，迁移表列齐全 | 按第 7.3 节核对 | MUST |
| M-7.4.3 | 涉及数据库时，表定义存在 | 核对字段和约束 | MUST |
| M-7.4.4 | 每个 AC 能定位到相关输入、结果和约束 | 按 AC 号核对 | MUST |
| M-7.4.5 | 适用的非法迁移有处置 | 核对迁移表「非法处置」 | MUST |
| M-7.4.6 | 适用事务不跨聚合边界 | 核对写操作与边界 | MUST |

### 7.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-7.5.1 | 禁止状态机缺进入或退出条件 | MUST |
| M-7.5.2 | 禁止非法迁移写「忽略」 | MUST |
| M-7.5.3 | 禁止事务跨聚合边界 | MUST |
| M-7.5.4 | 禁止字段无类型或无可空约束 | MUST |

### 7.6 校验

独立复核人按第 7.4 节核对数据模型。运行 `check p3` 生成阶段证据。

### 7.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | `spec.md` 证据 `verdict=pass` |
| D | `model.md` 四块齐全 |
| C | 7.4 全部 MUST 通过 |
| A | 独立复核确认适用检查项通过；流转 P4 |

---

## 8. P4 技术设计

### 8.1 目的

把规格与模型落成可实现的方案。定接口、定结构、定任务。人确认后才允许写代码。

### 8.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| 技术设计 | `.fxcode/features/<feature>/design.md` | system-architect |
| HTTP 接口契约。涉及 HTTP 接口时必需 | `.fxcode/features/<feature>/api.md` | system-architect |
| UI 原型。有界面行为时必需 | `.fxcode/features/<feature>/ui-prototype.html` | frontend-dev |
| 任务清单 | `.fxcode/features/<feature>/tasks.md` | system-architect |

### 8.3 design.md 六段

设计文档固定六段。适用内容缺失时退回。无 HTTP 接口或界面时，在影响范围中写明依据。无事务时，在事务与并发段写明不适用原因。保留 `design.md` 和 `tasks.md`。

| 段 | 内容 |
|---|---|
| 影响范围 | 改哪些模块、哪些契约、哪些数据 |
| 接口与数据 | 接口清单、数据结构、字段与类型 |
| 处理逻辑 | 主流程、分支、幂等与重复提交 |
| 事务与并发 | 事务边界、锁、并发冲突处置 |
| 权限与异常 | 每个异常的返回与日志 |
| 验证方法 | 每条 AC 的测试入口和可观察断言。适用时补充人工验收 |

公共结构变更必须同步模块设计或系统设计。

| # | 规则 | 等级 |
|---|---|---|
| M-8.3.1 | `design.md` 六段齐全 | MUST |
| M-8.3.2 | 每条 AC 在「验证方法」段有归属 | MUST |
| M-8.3.3 | 事务不跨聚合边界 | MUST |

### 8.4 api.md 四段

涉及 HTTP 接口时，每条接口固定四段。

| 段 | 内容 |
|---|---|
| 请求方式 | HTTP 方法加路径。路径只写 context-path 之后 |
| 请求参数 | 位置、类型、必填、默认、取值范围 |
| 响应结果 | `data` 字段、类型、含义。派生字段注明不落库 |
| 状态码 | 写明确认后的状态码及触发条件。已有接口以复核后的契约为准 |

| # | 规则 | 等级 |
|---|---|---|
| M-8.4.1 | 每条接口四段齐全 | MUST |
| M-8.4.2 | 各状态码与已确认的业务异常或成功条件关联。实现评审时核对实际返回 | MUST |
| M-8.4.3 | 路径不含 context-path | MUST |

### 8.5 UI 原型要求

有界面的功能必须提供 `ui-prototype.html`。规则见第 17 章。

| # | 规则 | 等级 |
|---|---|---|
| M-8.5.1 | 有界面功能必须有原型 | MUST |
| M-8.5.2 | 原型展示四态：加载 / 空 / 失败 / 无权限 | MUST |
| M-8.5.3 | 原型文案与 `spec.md` 的界面约束一致 | MUST |

### 8.6 tasks.md 与优先级

任务定义：有编号、有依赖、有修改范围、有关联 AC、有完成条件。

| 反例 | 正例 |
|---|---|
| 完成前端 | 实现 `POST /orders` 校验，缺字段返回 422，由 AC-003 e2e 验证 |

任务字段：

| 字段 | 类型 | 必填 | 含义 |
|---|---|---|---|
| `id` | string | 是 | `T-001` 递增 |
| `ac` | string[] | 条件 | 优先级 `1`、`2` 关联直接覆盖的 AC 或下游相关 AC |
| `deps` | string[] | 是 | 依赖的任务编号 |
| `scope` | string | 是 | 修改范围（文件或模块） |
| `done_when` | string | 是 | 完成条件，可判定 |
| `priority` | enum | 是 | `1` / `2` / `3` |
| `status` | enum | 是 | `todo` / `doing` / `done` / `na` |

优先级定义。不用期次，只用优先级。

| 优先级 | 含义 | 判定 |
|---|---|---|
| `1` | 阻塞项。缺它下游任务无法开始 | 有其他任务依赖它 |
| `2` | 必需项。功能交付必需 | 直接关联 AC |
| `3` | 增强项。可延后，不影响 AC 通过 | 无 AC 关联 |

| # | 规则 | 等级 |
|---|---|---|
| M-8.6.1 | 优先级 `1`、`2` 的任务关联至少一条 AC。无 AC 关联的增强项只能列为优先级 `3` | MUST |
| M-8.6.2 | 每个任务有优先级 | MUST |
| M-8.6.3 | 优先级 `1`、`2` 的任务全完成后功能才允许闭环 | MUST |
| M-8.6.4 | 优先级 `3` 可延后，但必须登记并写明原因 | MUST |
| M-8.6.5 | 任务依赖不成环 | MUST |

### 8.7 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-8.7.1 | `design.md` 六段齐全 | 六段标题齐全 | MUST |
| M-8.7.2 | 涉及 HTTP 接口时，`api.md` 每条接口四段齐全 | 逐接口比对 | MUST |
| M-8.7.3 | 有界面功能有原型 | `test -f ui-prototype.html` | MUST |
| M-8.7.4 | 适用的界面原型展示各状态 | 按第 17 章核对状态或不适用原因 | MUST |
| M-8.7.5 | 各任务有优先级，必需任务有关联 AC | 按第 8.6 节核对 | MUST |

### 8.8 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-8.8.1 | 禁止设计与实现混写。设计文档只写方案 | MUST |
| M-8.8.2 | 禁止设计文档缺「验证方法」段 | MUST |
| M-8.8.3 | 禁止任务写成「完成前端」这类不可判定表述 | MUST |
| M-8.8.4 | 禁止人未确认就开工写代码 | MUST |

### 8.9 校验

独立复核人按第 8.7 节核对设计。运行 `check p4` 生成阶段证据。P5 人确认后才能开始 P6。

### 8.10 闭环条件

| 环节 | 条件 |
|---|---|
| P | P3 证据 pass |
| D | 第 8.2 节所列适用产物落盘 |
| C | 8.7 全部 MUST 通过 |
| A | 交 design-reviewer 列点；流转 P5 歧义收敛 |

## 9. P5 设计歧义收敛

### 9.1 目的

设计完成后，列争议点和逻辑歧义点。用演绎法写推理。御零使逐项确认。

```mermaid
flowchart LR
    A[P4 设计] --> B[列争议与歧义]
    B --> C[演绎推理]
    C --> D[最小示意图]
    D --> E[御零使确认]
    E --> F[P6]
```

人未确认，不许进入 P6。

### 9.2 必须产出

`.fxcode/features/<feature>/review-design.md`。责任分工：system-architect 写设计与演绎链；team-lead 组织列点；御零使逐项确认；登记成员运行 `attest p5`。

| 段 | 必填内容 |
|---|---|
| 范围 | 已读文件与版本。只写路径和版本 |
| 争议点 | 编号、设计位置、两种可选做法、需要谁裁决 |
| 逻辑歧义点 | 编号、涉及 AC、原文冲突、需要补的行为 |
| 演绎推理 | 大前提、小前提、结论。各写一行 |
| 最小示意图 | 最少文本符号。只用已定义的名字 |
| 人确认记录 | 每项一行。御零使写：确认 / 改为 X / 待补证据 |
| 结论 | 无空项才写「可进入 P6」。不写 AI 通过判定 |

### 9.3 收集范围

只收集两类事项。不逐项给通过或需改结论。

| # | 收集项 | 等级 |
|---|---|---|
| M-9.3.1 | 每条 AC 有无设计落点。无落点写歧义点 | MUST |
| M-9.3.2 | `design.md` 六段有无缺段。缺段写歧义点 | MUST |
| M-9.3.3 | 接口、状态机、事务、异常、埋点有无冲突。冲突写争议点 | MUST |
| M-9.3.4 | 任务有无优先级与可判定完成条件。缺失写歧义点 | MUST |
| M-9.3.5 | 设计有无未定义术语。术语冲突写争议点 | MUST |
| M-9.3.6 | 设计与 `spec.md` 有无冲突。冲突写争议点 | MUST |
| M-9.3.7 | 每条推理是否写成大前提、小前提、结论三段 | MUST |

### 9.4 判定方式

| # | 判定 | 等级 |
|---|---|---|
| M-9.4.1 | `review-design.md` 七段齐全 | MUST |
| M-9.4.2 | 每个争议点有两种做法和裁决人 | MUST |
| M-9.4.3 | 每个歧义点有涉及 AC 和需要补的行为 | MUST |
| M-9.4.4 | 演绎推理为三段，结论可核对 | MUST |
| M-9.4.5 | 人确认记录无空项 | MUST |

### 9.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-9.5.1 | 禁止人未确认就写实现代码 | MUST |
| M-9.5.2 | 禁止条目无证据路径 | MUST |
| M-9.5.3 | 禁止 AI 写「通过 / 需改 / 驳回」 | MUST |
| M-9.5.4 | 禁止把争议当结论 | MUST |

### 9.6 校验

列点人生成争议点、歧义点、演绎推理和示意图。御零使逐项填写确认结果。确认后由登记成员运行 `attest p5 --by <成员>`，再运行 `check p5`。`review-design.json` 只由 `attest` 生成。

### 9.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | P4 证据 pass |
| D | `review-design.md` 七段齐全，人确认记录无空项 |
| C | 9.4 全部 MUST 通过 |
| A | 结论为「可进入 P6」；回写设计文档；流转 P6 TDD 开发 |

---

## 10. P6 TDD 开发

### 10.1 目的

按测试先行实现。红 → 绿 → 重构。前端、后端、测试同一规则。

### 10.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| 单元测试 | `tests/` 或项目约定路径 | unit-tester |
| 单元场景投影。项目使用 Gherkin 生成器时生成 | `docs/04-tests/unit/<feature>.feature` | unit-tester |
| 后端实现。范围涉及后端时产出 | 项目源码目录 | backend-dev |
| 前端实现。范围涉及前端时产出 | 项目源码目录 | frontend-dev |
| 埋点代码。规格要求埋点时产出 | 第 10.5 节列出的适用位置 | backend-dev / frontend-dev |

### 10.3 TDD 十条

| # | 规则 | 等级 | 判定 |
|---|---|---|---|
| M-10.3.1 | 每个 AC 有可追踪的单测，配置报告 ID 与实际用例一致 | MUST | 按 AC 号、用例声明、`acceptance.<AC>.case` 和报告复核 |
| M-10.3.2 | 测试按前置、动作、断言组织 | MUST | 对照 Gherkin 三段与测试流程 |
| M-10.3.3 | 红阶段冻结测试、规格和运行配置。转绿必须使用同一输入 | MUST | 校验脚本核对文件摘要和运行命令 |
| M-10.3.4 | 断言必须检查规格的实际结果。禁止空断言或弱化断言 | MUST | 独立复核实际断言与 Then |
| M-10.3.5 | 新增可持久化测试数据用 `T-` 前缀或项目约定的隔离标识，结束清理 | MUST | 核对隔离与清理结果 |
| M-10.3.6 | 异常不掩盖。按规格透传、转换或记录 | MUST | 复核异常分支与测试 |
| M-10.3.7 | 未执行测试不写通过 | MUST | 记录缺口。必做用例未执行时无通过证据 |
| M-10.3.8 | 未覆盖必须写原因 | MUST | 记录缺口并补齐必需用例 |
| M-10.3.9 | 失败可追溯到真实用例、运行结果与原因 | MUST | 核对受保护的日志或测试运行记录 |
| M-10.3.10 | 适用埋点先有失败测试再实现 | MUST | 事件名和预期结果可追溯 |

优先用已有测试覆盖当前 AC。新增用例必须覆盖尚未验证的验收结果、独立的失败路径或已确认的回归风险。相同前置条件、动作和预期结果只验证一次。每个用例必须断言可观察的结果。独立复核人检查每个新增用例的依据。

### 10.4 测试 DSL

以 `spec.md` 中的 Gherkin 场景为准。项目可以直接从 AC 编写现有测试框架用例。项目使用生成器时，从同一规格生成 `.feature` 文件。生成器缺失时，使用可追踪的框架测试。

Gherkin 语法见 `gherkin.md`。生成文件中的场景与 `spec.md` 的原文对应。

| # | 规则 | 等级 |
|---|---|---|
| M-10.4.1 | 每个投影场景保留规格的 AC 号和场景名 | MUST |
| M-10.4.2 | 测试声明或测试映射保留 AC 号。场景大纲可以映射到多个参数用例 | MUST |
| M-10.4.3 | DSL 用业务词汇，不用 DOM 选择器、CSS、XPath | MUST |
| M-10.4.4 | Then 段断言可观察结果。不写实现方式 | MUST |
| M-10.4.5 | `spec.md` 的 AC 是事实源。DSL 和测试代码必须与 AC 对应 | MUST |

项目生成 DSL 时，使用以下位置：

| 类型 | 路径 |
|---|---|
| 单测场景 | `docs/04-tests/unit/<feature>.feature` |
| e2e 场景 | `docs/04-tests/e2e/<feature>.feature` |
| 接口场景 | `docs/04-tests/api/<feature>.feature` |

正确写法与错误写法：

```gherkin
# 正确。写行为，不写实现
当 用户再次提交相同单号
那么 返回 422

# 错误。写实现细节
当 I click "#submit-btn"
那么 response.status == 422
```

### 10.5 埋点位置四类

| 类 | 适用位置 | 规格要求时执行 |
|---|---|---|
| 用户动作 | 前端交互入口 | 是 |
| 领域事件 | 后端聚合方法出口 | 是 |
| 失败分支 | 异常捕获处，含业务拒绝 | 是 |
| 外部调用 | 调用第三方前后，含耗时与结果 | 是 |

埋点命名引用 OpenTelemetry Semantic Conventions。不自创。

### 10.6 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-10.6.1 | 单测全绿 | 每条 AC 执行 `green <AC>` 并记录通过证据 | MUST |
| M-10.6.2 | 无 skip 混入通过 | 报告解析 skip 计数为 0 | MUST |
| M-10.6.3 | 红绿使用同一测试输入 | 校验脚本核对测试和运行配置摘要 | MUST |
| M-10.6.4 | 适用的 `api.md` 四段齐全 | 每条接口四段 | MUST |
| M-10.6.5 | 有界面功能有原型 | `test -f ui-prototype.html` | MUST |
| M-10.6.6 | 界面原型展示所有适用状态 | 核对各状态与不适用说明 | MUST |
| M-10.6.7 | 适用埋点有测试 | 按实际测试断言核对 | MUST |

### 10.7 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-10.7.1 | 禁止先写实现再补测试 | MUST |
| M-10.7.2 | 禁止改测试文件使测试转绿 | MUST |
| M-10.7.3 | 禁止用 mock 掩盖未实现 | MUST |
| M-10.7.4 | 禁止把任何跳过用例作为必做测试的通过证据 | MUST |
| M-10.7.5 | 禁止埋点携带个人数据明文 | MUST |

### 10.8 TDD 校验

1. 运行 `verify p5`。确认人已逐项确认且证据有效。
2. 为当前 AC 写匹配的测试。运行 `red <AC>`。用例必须触发预期断言失败。
3. 实现该 AC。保留规格、测试文件和执行命令。
4. 运行 `green <AC>`。指定用例和报告内的其余用例必须通过。
5. 全部 AC 转绿后，运行 `check p6`。

红只接受指定 AC 在 Then 的预期断言失败。依赖缺失、导入失败、语法错误、无报告、未执行、跳过和超时均不能作为红证据。按第 15.4 节配置测试报告。转绿或重构后都要核对当前实现的绿证据。修正测试时，先提供证据并复核，再在有该缺陷的版本重新记录红证据。Hook 的覆盖范围见第 15 章。

### 10.9 闭环条件

| 环节 | 条件 |
|---|---|
| P | P5 歧义收敛证据有效且通过 |
| D | 第 10.2 节适用产物落盘 |
| C | 单测绿，无 skip，测试文件未改 |
| A | 总管核对阶段证据；交 code-reviewer 进入 P7 |

---

## 11. P7 开发评审

### 11.1 目的

复核代码与测试。发现缺陷。复核者不得是实现者。

### 11.2 必须产出

`.fxcode/features/<feature>/review-code.md`。责任角色：code-reviewer。

| 段 | 必填内容 |
|---|---|
| 评审范围 | 已复核的文件清单和版本。有 Git 提交时可附 SHA 范围 |
| 逐条结论 | 每个检查项一条结论：通过 / 不通过 / 需改 |
| 问题清单 | 编号、位置、严重度、处置 |
| 复核者声明 | 复核者与实现者不同人 |

### 11.3 检查项

| # | 检查项 | 等级 |
|---|---|---|
| M-11.3.1 | 每条 AC 有对应测试 | MUST |
| M-11.3.2 | 每个适用事件的实际触发符合 `spec.md`，同一业务事件不重复发出 | MUST |
| M-11.3.3 | 无吞掉异常 | MUST |
| M-11.3.4 | 无未定义术语 | MUST |
| M-11.3.5 | 无越出任务的改动 | SHOULD |
| M-11.3.6 | 实现与 `design.md` 和适用的 `api.md` 一致。发现冲突时按第 4.7 节返工 | MUST |
| M-11.3.7 | 任务状态与 `tasks.md` 一致。优先级 `1`、`2` 全部 done | MUST |

### 11.4 判定方式

| # | 判定 | 等级 |
|---|---|---|
| M-11.4.1 | `review-code.md` 存在且四段齐全 | MUST |
| M-11.4.2 | 每个检查项有结论 | MUST |
| M-11.4.3 | 高优问题全部关闭。仍有问题时回根因阶段，暂停 P7 放行 | MUST |
| M-11.4.4 | 复核者 ≠ 实现者 | MUST |

### 11.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-11.5.1 | 禁止实现者复核自己的产出 | MUST |
| M-11.5.2 | 禁止评审无结论 | MUST |
| M-11.5.3 | 禁止带着未关闭的高优问题进入 P8 | MUST |

### 11.6 校验

code-reviewer 独立复查设计、实现和测试。通过后由登记的复核标识运行 `attest p7 --by <评审人>`，再运行 `check p7`。评审文档作为确认文件之后的阶段附件。

### 11.7 闭环条件
| 环节 | 条件 |
|---|---|
| P | P6 证据 pass |
| D | `review-code.md` 与版本确认文件落盘 |
| C | 高优问题清零 |
| A | 已有高优问题的根因按第 20 章登记；流转 P8 |

---

## 12. P8 集成测试

### 12.1 目的

在真实链路验证 AC。产出测试报告、截图、日志。

### 12.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| e2e 场景文档 | `docs/04-tests/e2e/<feature>.md` | e2e-dev |
| e2e 场景 DSL | `docs/04-tests/e2e/<feature>.feature` | e2e-dev |
| e2e 脚本 | `docs/04-tests/e2e/<feature>.py` | e2e-dev |
| 单测报告 | `.fxcode/delivery/<feature>/test/unit/report.xml` | unit-tester |
| 覆盖率 | `.fxcode/delivery/<feature>/test/unit/coverage.txt` | unit-tester |
| e2e 报告 | `.fxcode/delivery/<feature>/test/e2e/report.json` + `.md` | e2e-tester |
| 截图 | `.fxcode/screenshots/` | e2e-tester |
| 日志 | `.fxcode/logs/e2e.log` | e2e-tester |
| 汇总 | `.fxcode/delivery/<feature>/test/summary.md` | e2e-tester |

### 12.3 e2e 文档四块

缺一块不过关。

| 块 | 内容 |
|---|---|
| 执行入口 | 命令、工作目录。口令只读环境变量 |
| 前置数据 | 逐项来源与清理方式 |
| 场景表 | 编号、关联 AC、步骤、预期。用 Gherkin |
| 结果与未覆盖 | 实际退出码、产物路径、时间、未覆盖原因 |

### 12.4 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-12.4.1 | 每条 AC 有 e2e 场景或写明未覆盖原因 | AC 号在 e2e 文档出现或未覆盖段有原因 | MUST |
| M-12.4.2 | e2e 全部通过 | `exit_code=0` | MUST |
| M-12.4.3 | 无未执行混入通过 | 报告 `not_run` 计数为 0 或已写原因 | MUST |
| M-12.4.4 | 报告文件存在 | `test -f report.json` | MUST |
| M-12.4.5 | 日志存在 | `test -f logs/e2e.log` | MUST |
| M-12.4.6 | 截图存在 | 每个失败场景或关键场景有截图 | MUST |
| M-12.4.7 | 埋点事件在链路出现 | `events.jsonl` 每个 AC 事件至少一次 | MUST |
| M-12.4.8 | 测试数据已清理 | 前缀 `T-` 数据计数为 0 | MUST |

### 12.5 结果取值

报告 `verdict` 只允许四个值。

| 值 | 含义 |
|---|---|
| `pass` | 通过 |
| `fail` | 未通过 |
| `not_run` | 未执行 |
| `na` | 不适用。必须写原因 |

### 12.6 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-12.6.1 | 禁止未执行写成通过 | MUST |
| M-12.6.2 | 禁止测试数据残留 | MUST |
| M-12.6.3 | 禁止口令写进文档或报告 | MUST |
| M-12.6.4 | 禁止未覆盖项不写原因 | MUST |

### 12.7 校验

测试人检查场景覆盖、实际报告和数据清理。运行 `check p8` 执行集成测试命令并生成阶段证据。

### 12.8 闭环条件
| 环节 | 条件 |
|---|---|
| P | P7 证据有效且通过 |
| D | 第 12.2 节适用产物落盘 |
| C | 第 12.4 节必做检查通过 |
| A | 失败场景根因已登记 `index.jsonl`；流转 P9 |

---

## 13. P9 功能验收

### 13.1 目的

以用户视角在真实界面验收。跑 ego。编写接口测试。留下报告、截图、日志。

### 13.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| ego 会话记录 | `.fxcode/delivery/<feature>/acceptance/ego-session.json` | acceptance-tester |
| ego 日志 | `.fxcode/logs/ego.log` | acceptance-tester |
| 四态截图 | `.fxcode/screenshots/{loading,empty,failed,forbidden}.png` | acceptance-tester |
| 验收过程截图 | `.fxcode/screenshots/accept-*.png` | acceptance-tester |
| 接口测试脚本 | `docs/04-tests/api/<feature>.py` | e2e-dev |
| 接口场景 DSL | `docs/04-tests/api/<feature>.feature` | e2e-dev |
| 接口测试报告 | `.fxcode/delivery/<feature>/test/api/report.json` + `.md` | acceptance-tester |
| 验收清单 | `.fxcode/delivery/<feature>/acceptance/checklist.md` | acceptance-tester |
| 埋点导出 | `.fxcode/delivery/<feature>/telemetry/events.jsonl` | acceptance-tester |

### 13.3 ego 使用规则

entry：先跑 `ego-browser skill`。它输出与已装版本匹配的使用指南。升级 ego 后重跑。

运行方式：脚本用 `ego-browser nodejs` 传入。沙箱拦截 heredoc 时用 `-e` 加单引号。

| # | 规则 | 等级 |
|---|---|---|
| M-13.3.1 | 按 `spec.md` 场景名逐步操作，每步与 Then 对照 | MUST |
| M-13.3.2 | 每步留截图。命名 `accept-<AC号>-<步骤>.png` | MUST |
| M-13.3.3 | 记录实际界面文本，与 `spec.md` 文案逐字比对 | MUST |
| M-13.3.4 | 四态各自截图，缺一态须写 `na` 与原因 | MUST |
| M-13.3.5 | ego 不可用时降级为人工验收，证据标 `na` 并写原因 | MUST |
| M-13.3.6 | 整个验收目标只用一个 TaskSpace。打印 `spaceId`，后续轮次用 `taskSpace(<id>)` 恢复 | MUST |
| M-13.3.7 | 截图路径用绝对路径。`screenshot()` 返回该路径 | MUST |
| M-13.3.8 | 脚本不继承 shell 环境变量。所有输入直接写进脚本 | MUST |
| M-13.3.9 | 等待用 `waitForURL()`、`waitForSelector()` 或 `waitForFunction()`。禁止固定延时 | MUST |
| M-13.3.10 | 禁止推测 Playwright API（`locator()`、`getByRole()`、`expect()`、`route()`）。逃生通道用 `page.evaluate()` 或 `page.cdp()` | MUST |

截图与观察：

| 场景 | 用法 |
|---|---|
| 语义页面 | 用 `page.snapshot()` 拿语义与选择器 |
| 视觉页面（canvas、富文本、地图） | 用 `await page.screenshot({ path: "/绝对路径/x.png" })` 加坐标 |
| 内容在视口下方 | 先滚动，或用 `page.snapshot({ scope: "full_page" })` |
| iframe 内部 | 用 `page.snapshot({ scope: "subtree", root: "@12" })` |
| 保存页面资源 | `await page.fetch(url, { saveAs: "/绝对路径" })` |

Page API 可用面：`label`、`spaceId`、`openedBy`、`targetId`、`url()`、`title()`、`info()`、`snapshot()`、`screenshot()`。

### 13.4 接口测试规则

| # | 规则 | 等级 |
|---|---|---|
| M-13.4.1 | 断言来源是 `api.md`，不自创字段 | MUST |
| M-13.4.2 | 每个状态码分支有测试 | MUST |
| M-13.4.3 | 断言响应体字段类型与 `api.md` 一致 | MUST |
| M-13.4.4 | 前置数据加 `T-` 前缀，结束清理 | MUST |

### 13.5 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-13.5.1 | 每条 AC 有验收结论 | `checklist.md` 覆盖全部 AC | MUST |
| M-13.5.2 | 四态截图齐全或已写 `na` | 四个文件存在或 `manifest` 有 `na` | MUST |
| M-13.5.3 | 接口测试全绿 | `exit_code=0` | MUST |
| M-13.5.4 | ego 会话记录存在 | `test -f ego-session.json` | MUST |
| M-13.5.5 | 埋点事件在真实链路出现 | `events.jsonl` 每个 AC 事件至少一次 | MUST |
| M-13.5.6 | 界面文案与 `spec.md` 一致 | 逐字比对无差异 | MUST |
| M-13.5.7 | 日志存在 | `test -f logs/ego.log` | MUST |

### 13.6 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-13.6.1 | 禁止未截图就声明验收通过 | MUST |
| M-13.6.2 | 禁止用 mock 数据代替真实链路 | MUST |
| M-13.6.3 | 禁止接口测试断言弱于 `api.md` | MUST |
| M-13.6.4 | 禁止 ego 会话记录手写 | MUST |

### 13.7 校验

验收人检查真实操作、接口结果和验收产物。运行 `check p9` 执行配置的验收测试并生成阶段证据。

### 13.8 闭环条件
| 环节 | 条件 |
|---|---|
| P | P8 证据 pass |
| D | 第 13.2 节适用产物落盘 |
| C | 第 13.5 节必做检查通过 |
| A | 验收不通过项已登记 `index.jsonl`；生成交付包，流转 P10 |

---

## 14. P10 交付验收

### 14.1 目的

由人操作、人工测试、给出反馈。签字放行。

### 14.2 必须产出

| 产物 | 路径 | 责任 |
|---|---|---|
| 交付包 | `.fxcode/delivery/<feature>/` | 脚本生成 |
| `manifest.json` | 交付包根 | 脚本生成 |
| 人工验收清单 | `acceptance/checklist.md` | acceptance-tester 起草，人确认 |
| 人工反馈 | `acceptance/feedback.md` | 人填写 |
| 签字 | `manifest.signed_by` | 人填写 |

### 14.3 交付包结构

```text
.fxcode/delivery/<feature>/
├── manifest.json              交付清单（唯一入口）
├── code/
│   ├── commits.txt            提交范围（sha 列表）
│   ├── files.txt              改动文件清单
│   └── diff.patch             完整差异
├── test/
│   ├── unit/{report.xml, coverage.txt}
│   ├── e2e/{report.json, report.md}
│   ├── api/{report.json, report.md}
│   └── summary.md
├── evidence/                  该功能全部证据记录副本
├── screenshots/
│   ├── loading.png empty.png failed.png forbidden.png
│   └── accept-*.png
├── logs/{unit.log, e2e.log, api.log, ego.log}
├── telemetry/events.jsonl
├── docs/{need.md, spec.md, model.md, design.md, api.md, tasks.md}
└── acceptance/{ego-session.json, checklist.md, feedback.md}
```

### 14.4 manifest.json 字段

| 字段 | 类型 | 必填 | 含义 |
|---|---|---|---|
| `feature` | string | 是 | 功能编号 |
| `version` | string | 是 | 交付版本，SemVer |
| `created_at` | string | 是 | ISO 8601 UTC |
| `code.commit_start` | string | 是 | 起始提交 sha |
| `code.commit_end` | string | 是 | 结束提交 sha |
| `code.files` | string[] | 是 | 改动文件路径 |
| `code.repo_path` | string | 是 | 代码仓库绝对路径 |
| `package.path` | string | 是 | 交付包绝对路径 |
| `test.unit` | object | 是 | `{report, log, verdict, total, passed, failed}` |
| `test.e2e` | object | 是 | 同上 |
| `test.api` | object | 是 | 同上 |
| `screenshots` | object | 是 | 四态与验收截图路径 |
| `telemetry.events` | string[] | 是 | 事件名清单 |
| `telemetry.path` | string | 是 | `events.jsonl` 路径 |
| `ac.status` | object | 是 | `{AC-001: pass, ...}` |
| `verdict` | enum | 是 | `pass` / `fail` / `not_run` / `na` |
| `signed_by` | string | 否 | 人工签字人。P10 必填 |

### 14.5 产物校验规则

| # | 规则 | 等级 | 判定 |
|---|---|---|---|
| M-14.5.1 | `manifest.json` 存在且 schema 合规 | MUST | JSON Schema 2020-12 校验 |
| M-14.5.2 | `manifest` 内每个路径指向的文件存在 | MUST | 逐路径 `test -f` |
| M-14.5.3 | `test.*.verdict=pass` 时报告存在且 `exit_code=0` | MUST | 比对 |
| M-14.5.4 | 四态截图齐全，缺一须写 `na` 与原因 | MUST | 比对 |
| M-14.5.5 | `telemetry.events` 每个事件在 `events.jsonl` 至少一次 | MUST | 比对 |
| M-14.5.6 | `ac.status` 每个 AC 有值 | MUST | 比对 |
| M-14.5.7 | `signed_by` 必填 | MUST | 字段非空 |

### 14.6 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-14.6.1 | 禁止 Agent 填写 `signed_by` | MUST |
| M-14.6.2 | 禁止交付包缺 `manifest.json` | MUST |
| M-14.6.3 | 禁止交付包内路径指向包外 | MUST |
| M-14.6.4 | 禁止把 `not_run` 计入交付完成 | MUST |

### 14.7 校验

负责人核对交付清单和交付包。通过后由负责人运行 `attest p10 --by <御零使>`。总管 核对签字并运行 `check p10`。

### 14.8 闭环条件
| 环节 | 条件 |
|---|---|
| P | P9 证据 pass |
| D | 交付包与 `manifest.json` 落盘 |
| C | 第 14.5 节必做检查通过 |
| A | 人工反馈问题已登记 `index.jsonl`；人签字；功能关闭 |

---

## 15. 生命周期 Hook 与校验入口

### 15.1 放行规则

阶段流转使用同一校验入口。Hook 可以在工具事件发生时调用入口。没有 Hook 时，阶段流转仍须运行校验。每次校验必须对应明确的功能、阶段和文件版本。

### 15.2 已实现的注册方式

| 事件 | 入口 | 作用 |
|---|---|---|
| Codex `SessionStart` | `.codex/hooks.json` | 提示项目校验入口 |
| Codex `PreToolUse` | `.codex/hooks.json` | 已识别的 `apply_patch` 实现写入须有前置评审和红证据 |
| Codex `PostToolUse` | `.codex/hooks.json` | 在 `apply_patch` 后提示复查改动范围和执行绿测试 |
| Codex `Stop` | `.codex/hooks.json` | 只读核验并提示最新有效阶段 |
| Claude Code `SessionStart` | `.claude/settings.json` | 提示项目校验入口 |
| Claude Code `PreToolUse` | `.claude/settings.json` | 配置中的实现文件经 `Write` 或 `Edit` 修改前须有前置评审和红证据 |
| Claude Code `PostToolUse` | `.claude/settings.json` | 在 `Write` 或 `Edit` 后提示复查改动范围和执行绿测试 |
| Claude Code `Stop` | `.claude/settings.json` | 只读核验并提示最新有效阶段 |
| Cursor `sessionStart`、`preToolUse`、`postToolUse`、`stop` | `.cursor/hooks.json` | 同上。写入工具为 `Write`、`Edit`、`Delete` |
| Gemini CLI `SessionStart`、`BeforeTool`、`AfterTool` | `.gemini/settings.json` | 同上。写入工具为 `write_file`、`replace`。无 Stop 事件 |
| GitHub Copilot `sessionStart`、`preToolUse`、`postToolUse`、`sessionEnd` | `.github/hooks/fxcode.json` | 同上。写入工具为 `create`、`edit`、`str_replace_editor`、`apply_patch` |
| OpenCode 插件回调 | `.opencode/plugins/fxcode/` | 同上。插件加载 `.fxcode/opencode-plugin.mjs` |
| Grok `SessionStart`、`PreToolUse`、`PostToolUse`、`Stop` | `.grok/hooks/fxcode.json` | 同上。写入工具为 `apply_patch` |
| Git `pre-commit` | `.fxcode/pre-commit` | 按暂存文件核对对应阶段和证据版本 |
| Codex `Stop`、Claude Code `TaskCompleted`/`Stop`、Cursor `stop`、Copilot `agentStop`、Gemini CLI `AfterAgent`、Grok `Stop` | 各宿主 Hook 配置 | 完成类 Hook：调用 `unit --check`，缺单元测试证据或证据失效时阻断完成并要求重跑。Grok 的 `Stop` 只提示，报告写入由 `PreToolUse` 兜底 |
| OpenCode 插件 | `.opencode/plugins/fxcode/` | 报告写入前的 `tool.execute.before` 校验单元证据 |

Agent 的项目 Hook 取决于工具版本和项目授权。启用后必须验证实际触发。其他宿主用命令执行阶段校验。宿主事件和返回值按对应协议配置。 [Codex Hook](https://learn.chatgpt.com/docs/hooks) · [Claude Code Hook](https://code.claude.com/docs/en/hooks) · [Git Hook](https://git-scm.com/docs/githooks)

### 15.3 直接运行

总管 组织阶段流转。承担阶段任务的 Agent 在项目根目录运行校验。入口为 `node .fxcode/gate.mjs check <阶段>`。用 `status` 查看最新有效阶段和下一阶段角色。用 `verify <阶段>` 只读检查既有证据。P6 的红绿命令见第 10.8 节。

`node .fxcode/gate.mjs unit` 运行 `task.json` 登记的测试命令。多条 AC 共用同一命令时，只运行一次。重跑时撤下旧单元证据。所有报告用例通过且指定用例齐全时，写入 `.fxcode/evidence/unit/<feature>/stage.json`。证据记录执行宿主和模型。

`unit --check` 核对证据和当前输入摘要。支持阻断的宿主用此检查阻断缺少有效单元证据的收尾。配置中的源码尚不存在时，跳过此检查。阶段完成必须另用 `verify <阶段>` 核对。

Hook 未加载时，承担阶段任务的 Agent 直接运行校验。总管 核对证据后继续推进已授权的阶段。业务裁决、高风险授权和正式交付签字交给有权限的人。

### 15.4 证据与报告

- 校验脚本以文件摘要核对任务、产物和测试输入。输入变化后，原证据失效。
- 项目测试脚本使用环境变量 `HARNESS_REPORT` 提供的路径写报告。报告为 JSON，含 `cases` 数组。每个用例含 `id` 与 `outcome`。状态为 `pass`、`fail`、`error` 或 `skip`。
- 测试回报必须列出执行数、通过数和未通过数。执行数包含 `pass`、`fail`、`error`。未通过数包含 `fail` 和 `error`。跳过数单列。按用例 ID 列出失败、错误、跳过和缺少结果的必做用例。测试命令没有提供有效报告时，只统计有效报告内的用例，并说明缺少的结果。
- P8 和 P9 在任务配置中声明每条 AC 对应的测试 ID。校验脚本检查报告中每个已登记用例及其实际结果。
- 评审人与签字人核对文件和业务结果后，本人用 `attest` 生成结论。P5、P7、P10 的首项产物配置为对应的结论 JSON。结论绑定前置阶段证据。前置证据变化时须重新复核和签发。项目团队确认签发人的实际身份。
- 阶段证据只由校验脚本生成。不要把人工编辑的内容当作运行记录。证据中不得含明文机密或个人数据。

### 15.5 失败处置

校验脚本、测试报告或阶段证据缺失时，停止流转并报告缺失项。超时或执行错误时，保留失败信息并停在当前阶段。Hook 未加载时，用直接命令检查同一条件。

### 15.6 执行边界

工具前置检查只覆盖第 15.2 节列出的写入工具事件。通用 Shell、其他编辑工具和手工操作仍须遵守阶段校验。Git 本地 Hook 可以被跳过。项目需要强制合入控制时，受保护的合入流程应执行同一校验策略。同一身份能修改源码和校验器时，文件摘要用于检测正常变更。独立复核仍需确认真实性。

### 15.7 任务中心上报开关

安装器通过 `--center <url>` 开启上报。`--center-project <id>` 可选，覆盖上报中的项目标识。无 `--center` 时不写 `.fxcode/center.json`，不建遥测目录，不发请求。已有 `center.json` 内容一致时复用；内容不一致时按冲突处理（`harness/src/install.mts:144`）。

地址必须是 http 或 https。`--center-project` 不能单独使用。安装报告 `center.state` 为 `configured` 或 `not-requested`（`harness/src/install.mts:307`）。

### 15.8 上报事件与边界

`check`、`attest`、`red`、`green`、`status` 成功后上报事件。`verify`、`hooks`、`git`、`selfcheck`、Hook 的 `before`/`after` 不上报（`harness/src/gate.mts:582`、`harness/src/gate.mts:614`）。事件信封采用 CloudEvents 1.0 子集，含 `id`、`type`、`time`、`source`、`device`、`operator`、`payload`。payload 只允许 `ac`、`phase`、`command`、`verdict`、`actor`、`feature`、`acs`、`roles`、`summary`。令牌只从环境变量 `FXCODE_CENTER_TOKEN` 读取（`harness/src/center.mts:86`）。

### 15.9 失败旁路

发送失败或超时后事件写入 `.fxcode/evidence/telemetry/queue.jsonl`，最多 500 条，超出丢弃最旧。下次发送成功时续传最早 50 条（`harness/src/center.mts:71`、`harness/src/center.mts:146`）。上报异常不改变校验退出码和证据（`harness/src/center.mts:120`、`harness/src/center.mts:154`）。

### 15.10 历史证据归档

会话启动 Hook 检查历史证据。可以运行 `node .fxcode/gate.mjs archive` 手动检查。默认保留 60 天。可以在 `.fxcode/archive.json` 将 `afterDays` 设为正整数。

当前任务以 `.fxcode/task.json` 为准。缺少任务配置时，跳过自动归档。其他功能的 P10 放行记录和待归档文件都必须达到保留天数。归档范围为阶段、红绿测试和单元测试证据。

归档使用 [RFC 1952](https://www.rfc-editor.org/rfc/rfc1952) gzip 格式。归档文件与原文件同目录。脚本验证解压后的字节与原文件一致，再移除原文件。压缩冲突或错误时保留原文件。

恢复历史功能前，解压其 `.json.gz` 文件到原路径。恢复只还原原始记录。证据是否有效仍由 `verify` 判定。看板日志、任务中心数据库和离线队列使用原有流程。

---

## 16. 语言规则

### 16.0 表达规则

所有阶段、角色、模板与产物用同一表达规则。目标：少字，一眼看懂。

```mermaid
flowchart LR
    A[事实] --> B{可画图?}
    B -->|是| C[先画图]
    B -->|否| D[先列表]
    C --> E[文只写约束]
    D --> E
```

| # | 规则 | 等级 |
|---|---|---|
| M-16.0.1 | 一句一事实。一个句子只写一个动作或一个判断 | MUST |
| M-16.0.2 | 先图后文。能用图说清的，先放图，文只写图外约束。内容分析类产物以图为主：先给示意图、流程图或对比表，文只写图外的约束和结论 | MUST |
| M-16.0.3 | 对比、清单、判定用表格。不用长段落 | MUST |
| M-16.0.4 | 图用 Mermaid 或文本示意图。图内名字与正文、产物字段一致 | MUST |
| M-16.0.5 | 每节先给结论，再展开。删去重复修饰语 | MUST |

### 16.1 项目规则

御零使确认使用的语言、框架和运行环境。校验工具可执行项目已选的测试入口。项目按现有语言和框架约定组织代码与测试。

### 16.2 测试命令配置

- 在 `.fxcode/task.json` 中按 AC 配置测试命令。P8 和 P9 另配该阶段的测试命令、输入和用例。
- 运行命令使用参数数组。测试入口按第 15.4 节生成报告。
- 项目使用多种语言时，按当前 AC 和阶段选用命令。缺少命令或运行工具时，暂停对应阶段。

---

## 17. UI 界面约束

### 17.1 适用

有界面的功能。`spec.md` 必须含 `### 界面约束` 章节。

### 17.2 四要素

缺一不过关。

| 要素 | 内容 | 判定 |
|---|---|---|
| 页面清单 | 页名、路由、入口 | 每个页面有路由 |
| 字段约束 | 标签名（抄 `term.md`）、必填、校验、错误文案 | 文案与 `term.md` 一致 |
| 四态覆盖 | 加载 / 空 / 失败 / 无权限 各显示什么 | 四态各自有描述 |
| 操作约束 | 按钮触发条件、防重复、加载态 | 每个按钮有状态描述 |

### 17.3 原型规则

| # | 规则 | 等级 |
|---|---|---|
| M-17.3.1 | `ui-prototype.html` 自包含。样式与脚本内联 | MUST |
| M-17.3.2 | 原型展示四态。只画正常态不过关 | MUST |
| M-17.3.3 | 原型元素能对应到 `spec.md` 描述 | MUST |
| M-17.3.4 | 原型文案抄 `term.md`，不许发明新词 | MUST |
| M-17.3.5 | 原型、`spec.md`、`api.md` 冲突时先改文档 | MUST |

标准引用：ISO 25067.3。

---

## 18. 埋点规范

### 18.1 标准引用

| 项 | 规则 | 出处 |
|---|---|---|
| 事件名 | 小写点分层，如 `order.submit` | OpenTelemetry Semantic Conventions |
| 属性名 | 小写下划线，如 `order.id` | OpenTelemetry Semantic Conventions |
| 时间 | ISO 8601 UTC | ISO 8601 |
| 链路标识 | `trace_id` | W3C Trace Context |

### 18.2 必填字段

| 字段 | 缺失处置 | 等级 |
|---|---|---|
| `event` | 阻断 | MUST |
| `time` | 阻断 | MUST |
| `trace_id` | 阻断 | MUST |
| `feature` | 阻断 | MUST |
| `ac` | 阻断 | MUST |
| `result`（success / fail） | 阻断 | MUST |
| `duration_ms` | 警告 | SHOULD |

### 18.3 阶段校验点

| 阶段 | 校验 | 等级 |
|---|---|---|
| P1 | 每条候选行为标注是否需埋点 | MUST |
| P2 | 每条 AC 标注埋点需求与事件名 | MUST |
| P3 | `design.md` 写埋点位置 | MUST |
| P6 | 埋点先有失败测试 | MUST |
| P7 | 每个事件在代码中有且仅一处发出 | MUST |
| P8 | e2e 后每个 AC 事件至少出现一次 | MUST |
| P9 | ego 会话中事件在真实链路出现 | MUST |
| pre-commit | 新增事件名已在 `spec.md` 登记 | MUST |

---

## 19. 看板与可观测性

### 19.1 三层次

| 层次 | 问题 | 数据源 |
|---|---|---|
| 状态可见 | 谁在忙什么，功能卡在哪 | `.fxcode/board.md` |
| 变更可溯 | 为什么状态变化 | `.fxcode/board.log`。使用 Git 时也可核对提交记录 |
| 证据可达 | AC 是否有证据 | `.fxcode/evidence/` |

### 19.2 看板日志格式

七段，`|` 分隔：时间、事件、功能、阶段、角色、会话、说明。

```text
2026-10-07T14:23:00Z | dispatch | F-001-order | p3 | system-architect | sa-001
```

事件取值：`dispatch` / `done` / `blocked` / `verdict` / `na`。

### 19.3 规则

| # | 规则 | 等级 |
|---|---|---|
| M-19.3.1 | 每次派工与收工写 `.fxcode/board.log` | MUST |
| M-19.3.2 | 有生成工具时，由 `.fxcode/board.log` 生成 `.fxcode/board.md`。工具缺失时，总管 按日志维护看板 | SHOULD |
| M-19.3.3 | 阻塞项必须带原因与上报对象 | MUST |

---

## 20. 知识库与经验复用

### 20.1 目的

把已发生的教训与已验证做法沉淀成条目。下一轮开工时先检索，不重复踩同一个坑。

知识库不是聊天记录。它是结构化条目，可检索、可引用、可计量复用次数。

### 20.2 存储位置

```text
.fxcode/kb/
├── index.jsonl                索引。一行一条
├── entries/
│   └── <id>.md                条目正文
└── wiki/
    └── *.md                   人读视图。由 index 生成
```

| 产物 | 用途 | 生成方式 |
|---|---|---|
| `index.jsonl` | 机器检索入口 | 脚本写入 |
| `entries/<id>.md` | 条目正文 | 由责任角色写，脚本登记索引 |
| `wiki/*.md` | 人读 WIKI 页 | 由 `index.jsonl` 生成。不手写 |

### 20.3 条目类型

| 类型 | 内容 | 典型来源 |
|---|---|---|
| `lesson` | 教训。做了什么、错在哪、根因、以后怎么避 | P7 评审发现、P5 争议、P8 测试失败、P9 验收不通过、P10 人工反馈 |
| `pattern` | 可复用做法。适用条件、步骤、验证方式、反例 | P6 开发中形成的稳定做法 |
| `decision` | 裁决记录。与 `decisions.md` 联动 | P5 争议 |
| `term` | 术语变更历史 | P1 / P2 |

### 20.4 条目必填字段

缺一段不许登记。

| 段 | 内容 |
|---|---|
| 标题 | 一句话说清这条经验 |
| 类型 | `lesson` / `pattern` / `decision` / `term` |
| 前置条件 | 什么情况下适用 |
| 现象 | 观察到的可复现现象 |
| 根因 | 为什么会这样 |
| 做法 | 以后怎么做 |
| 验证方式 | 怎么确认做法有效 |
| 反例 | 什么情况下不适用 |
| 来源证据 | 指向 `.fxcode/evidence/` 的记录路径，或评审文件路径 |
| 适用范围 | 本功能 / 本项目 / 通用 |
| 标签 | 便于检索。至少一个 |

### 20.5 索引字段

`index.jsonl` 一行一条。字段：

| 字段 | 类型 | 必填 | 含义 |
|---|---|---|---|
| `id` | string | 是 | `KB-001` 递增 |
| `type` | enum | 是 | 条目类型 |
| `title` | string | 是 | 标题 |
| `tags` | string[] | 是 | 标签 |
| `scope` | enum | 是 | `feature` / `project` / `general` |
| `stage` | string | 是 | 产生阶段 |
| `source` | string | 是 | 来源证据路径 |
| `path` | string | 是 | 条目正文路径 |
| `refs` | int | 是 | 被引用次数。初始 0 |
| `created_at` | string | 是 | ISO 8601 UTC |

### 20.6 写入时机

| 阶段 | 必须写入的情形 | 责任角色 | 等级 |
|---|---|---|---|
| P7 | 每个高优问题的根因与处置 | system-architect | MUST |
| P5 | 每个争议点有裁决人。人确认记录无空项 | 御零使 | MUST |
| P8 | 每个失败场景的根因 | e2e-tester | MUST |
| P9 | 每个验收不通过项 | acceptance-tester | MUST |
| P10 | 每条人工反馈中的问题 | knowledge-manager | MUST |
| P6 | 形成的稳定做法 | 实现者 | SHOULD |

### 20.7 检索时机

| 阶段 | 检索内容 | 等级 |
|---|---|---|
| `session.start` | 按当前功能标签与阶段检索。命中条目注入上下文 | MUST |
| P1 | 同类需求的 `lesson` 与 `term` | MUST |
| P2 | 同类 AC 的 `lesson`。避免重犯不可判定写法 | MUST |
| P3 | 同类模型的 `pattern` 与 `decision` | MUST |
| P6 | 同类实现的 `pattern` | SHOULD |
| TEAM | 按能力检索历史角色分配 | SHOULD |

| # | 规则 | 等级 |
|---|---|---|
| M-20.7.1 | 每个会话注入的检索结果不超过 10 条。超出时按 `refs` 降序与阶段匹配度截断，其余给条目路径让成员按需读 | MUST |

### 20.8 复用计量

| # | 规则 | 等级 |
|---|---|---|
| M-20.8.1 | 条目被引用时 `refs` 加 1。引用方写入证据 `kb_refs` 字段 | MUST |
| M-20.8.2 | `refs=0` 且超过 90 天的条目，在 WIKI 中标为「未复用」，由人决定删除或改写 | SHOULD |
| M-20.8.3 | 同一根因重复出现 2 次以上时，必须升级为 `pattern` 或写入禁令清单 | MUST |

### 20.9 去重规则

写入前按 `tags` 与标题检索相似条目。

| 情形 | 处置 | 等级 |
|---|---|---|
| 已有同根因条目 | 更新该条目的「做法」与 `refs`。不新建 | MUST |
| 同标题不同根因 | 新建，标题加限定词 | MUST |
| 条目与 `term.md` 冲突 | 先改 `term.md`，再改条目 | MUST |

### 20.10 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-20.10.1 | 禁止条目缺「根因」段 | MUST |
| M-20.10.2 | 禁止条目无来源证据路径 | MUST |
| M-20.10.3 | 禁止手写 `wiki/*.md` | MUST |
| M-20.10.4 | 禁止把聊天记录原文粘贴为条目 | MUST |
| M-20.10.5 | 禁止条目携带个人数据或密钥明文 | MUST |

### 20.11 校验

开工前检索相关条目。复盘时核对条目来源、根因和裁决。把已验证的来源登记到索引。

### 20.12 闭环条件

| 环节 | 条件 |
|---|---|
| P | 已检索同类条目，命中项已注入 |
| D | 新经验写入 `entries/`，登记 `index.jsonl` |
| C | 条目 schema 合规；来源证据存在 |
| A | 知识索引已更新，供下一轮开工时检索 |

---

## 21. 违规处置

| # | 违规 | 检出 | 处置 |
|---|---|---|---|
| V1 | Agent 跳过校验声明完成 | 阶段证据缺失 | 暂停流转，退回该阶段 |
| V2 | Agent 手写证据 JSON | 独立复核时复跑校验 | 证据作废，退回 |
| V3 | 红→绿过程改测试文件 | 测试文件摘要与红证据不符 | 阻断，退回 P6 |
| V4 | `verdict=pass` 但 `exit_code!=0` | schema 校验 | 阻断 |
| V5 | 截图缺失 | `manifest` 路径检查 | 阻断 P9 |
| V6 | 埋点事件未发出 | `events.jsonl` 比对 | 阻断 |
| V7 | 项目缺少测试命令或工具 | 运行测试校验 | 暂停对应阶段 |
| V8 | ego 不可用 | 验收人确认工具可用性 | 按第 13.3 节处置 |
| V9 | 项目安装路径冲突或不可写 | 安装命令 | 停止安装并报告路径 |
| V10 | 证据 JSON 损坏 | JSON 解析失败 | 视为无证据 |
| V11 | 实现者自审 | `review_matrix` 自指 | 阻断 |
| V12 | AC 编号被非 spec-owner 改动 | `spec.md` AC 段 diff | 阻断 |
| V13 | 同根因经验重复出现 2 次未升级为 pattern | `index.jsonl` 比对 | 阻断，退回写入 |
| V14 | 知识库条目缺根因或无来源证据 | schema 校验 | 阻断登记 |
| V15 | 手写 `wiki/*.md` | `git diff` 命中 wiki 路径 | 阻断，改为生成 |

---

## 22. 决定与待办

### 22.1 已定决定

| # | 决定 | 理由 |
|---|---|---|
| D1 | 组队规范另立 `dev-team.md` | 组队细节多，会稀释规范主线 |
| D2 | 看板实时推送不按期次安排，登记为待办任务 | 本体系不用分期，只用任务与优先级 |
| D3 | 接口测试断言来源为 `api.md` | 双事实源会导致不一致 |
| D7 | 阶段编号保持 `P1..P10` | `P` = Phase，与 `INIT`、`TEAM` 并列 |
| D8 | 角色名同步改：`roles/*.md` 内容与文件名、本仓库示例 `templates/board.md`、`README.md` | 统一语言。双名会让 Hook 与看板对不上 |
| D9 | 知识库 `entries/` 提交 git。私有信息脱敏后引用内网链接 | 复用要跨会话可见。git 是可追溯的唯一载体 |
| D10 | 写 DSL 生成器。先用一条用例手写验证语法 | 抽象只在第二次真实用例后。手写逐字对应会在第二个用例漂移 |
| D11 | `spec.md` 内嵌场景为源，`.feature` 由脚本抽取生成 | `gherkin.md` 已定「源头在 spec，测试只做翻译」。仓库既有约定优先 |

### 22.2 待办任务（按优先级）

优先级定义见 8.6。优先级 `1` 未完成时不得开始优先级 `2`。

| 编号 | 任务 | 优先级 | 依赖 | 完成条件 | 状态 |
|---|---|---|---|---|---|
| W-001 | 建 `SPEC.md` 入口文件 | 1 | — | 文件存在，指向 `SPEC-protocol.md`、`SPEC-STANDARD.md`、`dev-team.md` | done |
| W-002 | `SPEC-protocol.md` 拆为理念层 | 1 | — | 无流程步骤、无路径清单 | done |
| W-003 | 角色名同步改名 | 1 | — | 全仓无旧名残留 | done |
| W-004 | 调研 ego 命令集与截图能力 | 1 | — | 结论写回第 13.3 节 | done |
| W-005 | 调研 Codex hooks 与 Grok trust 机制 | 1 | — | Codex 绑定和验证方法见第 15.2 节 | done |
| W-006 | 对齐角色与 `P1..P10` | 1 | — | 角色和看板引用统一阶段编号 | done |
| W-007 | 写 `.feature` 抽取脚本 | 2 | D11 | 从 `spec.md` 生成 `.feature` | todo |
| W-008 | 提供项目级 Shell 和 PowerShell 安装入口 | 2 | W-004、W-005 | 通过预检并安装到 Git 项目或普通目录 | 见 F-001 验证 |
| W-009 | 编写初始化说明 | 2 | W-008 | README 包含接入和验证命令 | 见 F-001 验证 |
| W-010 | 接入 Codex 和 Git Hook | 2 | W-005 | 与直接校验使用同一入口 | 见 F-001 验证 |
| W-011 | 写语言规则模板 6 种 | 2 | — | python / java / js / ts / react / vue | todo |
| W-012 | 写 DSL 生成器（`.feature` → 测试代码） | 3 | W-007 | 一条用例生成可跑测试 | todo |
| W-013 | 看板实时推送 | 3 | — | 由 `.fxcode/board.log` 生成 `.fxcode/board.md` | todo |
| W-014 | `roles/*.md` 补齐知识库职责 | 2 | — | knowledge-manager 条目职责入角色文件 | todo |

---

## 23. 与现有文件的关系

| 现有文件 | 关系 |
|---|---|
| `SPEC-protocol.md` | 本规范引用其功能生命周期与文档结构。不重复表述 |
| `gherkin.md` | 本规范第 6 章引用其 AC 格式；第 10.4 节引用其测试 DSL 语法。不重复表述 |
| `roles/*.md` | 本规范第 3 章引用其角色定义与复核关系。角色名与缩写见 3.2 |
| `dev-team.md` | 本规范第 3 章的展开。组队、派工、复核隔离、收工流程 |
| `templates/board.md` | 本仓库的示例看板。项目看板路径为 `.fxcode/board.md`。数据源见第 19 章 |
| `.fxcode/kb/` | 本规范第 20 章定义其结构与复用规则 |
| `README.md` | 本规范定稿后同步进度 |
