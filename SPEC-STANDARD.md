# SPEC 开发规范

> 状态：正式 · 版本：v1.0 · 日期：2026-10-07
> 性质：强制规范。适用于任何引入本包的 git 项目。
> 对象：人（23.yyf）与 Coding Agent（Claude Code / Codex / Cursor / Grok / Opencode）。
> 依据：`~/.claude/CLAUDE.md` §5.1 标准优先；`SPEC-protocol.md` 规格驱动；`gherkin.md` 场景格式。

---

## 0. 结论

本规范定义一件事：**按 Spec 开发的完整流程，以及每个阶段的闭环判定。**

三段核心规则：

| # | 规则 | 作用 |
|---|---|---|
| 1 | 每个阶段必须留下证据记录。证据由脚本写入，Agent 无权写。 | 堵「说完成了但没做」 |
| 2 | 每个阶段必须有 Coding Agent 生命周期 Hook。Hook 只认证据，不认声明。 | 堵幻觉 |
| 3 | 每个阶段必须形成 PDCA 闭环。不闭环不许进入下一阶段。 | 堵带病流转 |

四个端点：人、Agent、Hook 脚本、Spec。见第 1.4 节。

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
| 适用 | 引入本包的 git 项目 |
| 适用者 | 项目人、Coding Agent、评审者、验收者 |
| 不适用 | 无 git 的项目；无功能开发的纯文档项目 |
| 优先级 | 本规范与项目 `AGENTS.md` 冲突时，本规范优先。与 `~/.claude/CLAUDE.md` 冲突时，CLAUDE.md 优先 |

### 1.2 术语

| 术语 | 定义 |
|---|---|
| Spec | 功能规格。含 AC-001..AC-00n |
| AC | 验收标准。一条可判定的行为陈述，带唯一编号 |
| 阶段 | 本规范第 4 章定义的环上节点。不含 INIT 与 TEAM |
| 轮次 | 一次完整循环。编号 `R-001` 递增。一轮处理一批 AC |
| 返工环 | 同一轮内的失败重做。不增加轮次 |
| 交付环 | 一轮 AC 从需求池走到签字再回到需求池 |
| 知识环 | 跨轮。上轮经验注入下轮 P1、P2、P3 |
| 证据 | 由脚本写入的 JSON 记录，证明某校验已执行 |
| 闭环 | P 入口打勾 → D 产出物落盘 → C 校验写证据 → A 判定放行 |
| Hook | 绑定 Agent 生命周期事件的校验 |
| Harness | 部署在 `.harness/` 的规范工具链 |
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
| M-1.3.8 | 禁止工具缺失时造假通过。标 `na` 并写原因 | MUST |

### 1.4 四端闭环

本规范靠四个端点互相约束。缺一个端点，闭环断开。

| 端 | 角色 | 输入 | 输出 | 断开的后果 |
|---|---|---|---|---|
| 人 | 23.yyf | 业务意图、口径、验收签字 | 需求、裁决、反馈、签字 | 无最终拍板人 |
| Agent | Coding Agent | Spec、设计、任务卡 | 代码、测试、产出物 | 无实现者 |
| Hook 脚本 | `.harness/hooks/` | 生命周期事件、证据记录 | 退出码判定、证据 | 无强制力，声明即完成 |
| Spec | `spec.md` 等 | 需求与口径 | AC、设计、任务、场景 | 无判据，各自解释 |

闭环路径：

```text
人写 Spec → Agent 按 Spec 写代码与测试 → Hook 跑脚本写证据 → 人看证据签字 → 下一轮
```

| # | 规则 | 等级 |
|---|---|---|
| M-1.4.1 | 任一阶段的四个端点必须齐全。缺一端不许开工 | MUST |
| M-1.4.2 | Spec 是唯一判据源。人与 Agent 的解释冲突时以 Spec 为准 | MUST |
| M-1.4.3 | Hook 的证据是唯一完成凭据。声明与证据冲突时以证据为准 | MUST |

### 1.5 文档要求

文档即契约。不写进文档的行为视为未约定。

| # | 要求 | 等级 | 判定 |
|---|---|---|---|
| M-1.5.1 | 每份文档有唯一路径，路径写进本规范 | MUST | 路径存在 |
| M-1.5.2 | 文档用 Markdown。表格用管道语法 | MUST | 文件后缀 `.md` |
| M-1.5.3 | 术语只用 `docs/01-product/term.md` 的定义。不许另造词 | MUST | `grep` 术语表 |
| M-1.5.4 | 每条事实可追溯到源头：代码、规格、标准或人确认 | MUST | 有来源引用 |
| M-1.5.5 | 标准引用写编号。如 ISO 8601、OpenTelemetry Semantic Conventions | MUST | 有编号 |
| M-1.5.6 | 未追溯的论断必须标「经验判断」 | MUST | 有无标记 |
| M-1.5.7 | 变更先改文档，再改代码。禁止只改代码不改文档 | MUST | `git diff` 比对 |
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
| 术语表 | `docs/01-product/term.md` | spec-owner |
| 需求池 | `docs/01-product/backlog.md` | spec-owner |
| 产品需求 | `docs/01-product/prd.md` | spec-owner |
| 模块设计 | `docs/02-design/modules/` | system-architect |
| 系统架构 | `docs/02-design/architecture.md` | system-architect |
| 需求 | `docs/03-features/<feature>/need.md` | spec-owner |
| 规格 | `docs/03-features/<feature>/spec.md` | spec-owner |
| 模型 | `docs/03-features/<feature>/model.md` | system-architect |
| 设计 | `docs/03-features/<feature>/design.md` | system-architect |
| 接口 | `docs/03-features/<feature>/api.md` | system-architect |
| 任务 | `docs/03-features/<feature>/tasks.md` | system-architect |
| 原型 | `docs/03-features/<feature>/ui-prototype.html` | frontend-dev |
| 评审 | `docs/03-features/<feature>/review-*.md` | 评审者 |
| 测试场景 DSL | `docs/04-tests/<层>/<feature>.feature` | e2e-dev / unit-tester |
| 测试策略 | `docs/04-tests/strategy.md` | e2e-tester |
| 决策记录 | `docs/03-features/<feature>/decisions.md` | system-architect |
| 迭代记录 | `docs/05-iterations/` | team-lead |
| 发布记录 | `docs/06-releases/` | team-lead |
| 运维手册 | `docs/07-operations/runbook.md` | team-lead |
| 知识库 | `.harness/kb/` | knowledge-manager |

### 1.6 AI 协作纪律

| # | 纪律 | 等级 |
|---|---|---|
| M-1.6.1 | 先读再动。读 `AGENTS.md`、`term.md`、当前功能三件套、相关模块设计 | MUST |
| M-1.6.2 | 不扩范围。执行当前任务，不顺手重构 | MUST |
| M-1.6.3 | 暴露冲突。规格、设计、代码冲突时说明影响，不静默改一方 | MUST |
| M-1.6.4 | 尊重领域。业务口径、验收标准、架构约束由人确认 | MUST |
| M-1.6.5 | 决定回写。聊天确认的结论写入对应文档 | MUST |
| M-1.6.6 | 证据完成。完成声明不代替测试证据 | MUST |
| M-1.6.7 | 不弱化契约。不降验收标准、不弱化断言、不隐藏失败 | MUST |

---

## 2. 初始化 harness（INIT）

### 2.1 目的

把规范工具链部署到目标项目。使人和 Agent 在同一套约束下工作。

### 2.2 必须动作

| # | 动作 | 等级 | 判定 |
|---|---|---|---|
| M-2.2.1 | 执行 `init.sh`（Unix）或 `init.bat`（Windows） | MUST | 退出码 0 |
| M-2.2.2 | 生成 `.harness/` 目录树 | MUST | 目录存在 |
| M-2.2.3 | 生成 Agent 规则文件。只生成检测到的 Agent | MUST | 规则文件存在 |
| M-2.2.4 | 部署 git hook | MUST | `.git/hooks/pre-commit` 可执行 |
| M-2.2.5 | 执行工具自查，写 `toolcheck.json` | MUST | JSON 合规 |
| M-2.2.6 | 检测项目语言，生成对应规则 | MUST | 至少一种语言 |
| M-2.2.7 | 生成示例功能骨架 `F-000-sample` | MUST | 骨架文件存在 |
| M-2.2.8 | 跑一次示例骨架的阶段校验，验证闭环 | MUST | 证据记录生成 |

### 2.3 部署产物

```text
<项目根>/
├── .claude/CLAUDE.md            Claude Code 规则
├── .codex/config.toml           Codex 配置
├── .codex/rules/*.rules         Codex 规则
├── .cursor/rules/*.mdc          Cursor 规则
├── .grok/config.toml            Grok 配置
├── AGENTS.md                    Codex / Opencode / Grok 共享规则
└── .harness/
    ├── CONTRACT.md              本规范副本
    ├── config.toml              项目配置（语言、测试命令）
    ├── toolcheck.json           工具自查结果
    ├── evidence/                证据记录
    ├── templates/               产物模板
    ├── hooks/                   校验脚本
    ├── logs/                    执行日志
    ├── screenshots/             截图
    ├── telemetry/               埋点导出
    └── delivery/                交付包
```

### 2.4 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-2.4.1 | 禁止写用户全局配置（`~/.claude`、`~/.codex`、`~/.grok`） | MUST |
| M-2.4.2 | 禁止为未检测到的 Agent 生成规则 | MUST |
| M-2.4.3 | 禁止在工具缺失时静默通过 | MUST |
| M-2.4.4 | 禁止覆盖项目已有的规则文件。改为追加或提示冲突 | MUST |

### 2.5 工具自查

自查项写入 `toolcheck.json`。字段：`tool`、`available`、`version`、`blocking`、`time`。

| 工具 | 检查命令 | 缺失处置 |
|---|---|---|
| git | `git --version` | 阻断初始化 |
| git hooks 可写 | `test -w .git/hooks` | 阻断 |
| Coding Agent | 探测 `claude` / `codex` / `cursor` / `grok` / `opencode` | 记录清单。零个则警告 |
| 语言运行时 | `python3` / `node` / `java`，按检测语言 | 阻断该语言 |
| 测试工具 | `pytest` / `vitest` / `jest` / `mvn` / `gradle` | 阻断集成测试阶段 |
| ego | `ego-browser skill` | 阻断功能验收阶段。无则降级人工，标 `na` |
| 截图工具 | ego 内置或 `playwright` | 阻断功能验收阶段 |

### 2.6 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| SessionStart | 校验 `.harness/` 完整；读 `CONTRACT.md`；输出工具清单 | 阻断 |
| Stop | 校验 `toolcheck.json` 无 `blocking=true` 的 `available=false` 项 | 阻断 |

### 2.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | 目标项目为 git 仓库，`.git/hooks` 可写 |
| D | 第 2.3 节全部文件存在 |
| C | `toolcheck.json` 生成，无阻断项 |
| A | 示例骨架跑通一次阶段校验，证据记录 `verdict=pass` |

---

## 3. 多 Agent 组队规范（TEAM）

### 3.1 目的

确定本次开发由哪些角色参与，谁做实现，谁做复核。保证复核隔离。

本节是摘要。完整规则见 `dev-team.md`（派工、会话管理、复核隔离矩阵、待裁决上报、收工流程）。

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
| design-reviewer | DR | 设计评审。复核设计完整性与可实现性 | `dr-001` |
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

`team.md`。字段：

| 字段 | 类型 | 必填 | 含义 |
|---|---|---|---|
| `feature` | string | 是 | 功能编号 |
| `roles` | object | 是 | 每个角色：`{name, session, scope}` |
| `review_matrix` | object | 是 | `{产出物: 复核者}` |
| `isolation_check` | bool | 是 | 复核矩阵无自审 |
| `time` | string | 是 | ISO 8601 UTC |

### 3.4 复核隔离与最少配置

复核隔离矩阵与最少配置见 `dev-team.md` 第 5 章与第 6 章。本节只定 `team.md` 的判定入口。

| # | 规则 | 等级 | 判定 |
|---|---|---|---|
| M-3.4.1 | `team.md` 的 `review_matrix` 覆盖全部产出物 | MUST | 无空行 |
| M-3.4.2 | `review_matrix` 无自指。实现者 ≠ 复核者 | MUST | 逐行比对 |
| M-3.4.3 | 最少配置满足复核隔离矩阵 | MUST | 与 `dev-team.md` 第 6 章比对 |

### 3.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-3.5.1 | 禁止一个 Agent 兼任实现与复核同一产出物 | MUST |
| M-3.5.2 | 禁止未列在 `team.md` 的角色产出物进入阶段 | MUST |
| M-3.5.3 | 禁止用 tmux 会话数作为组队依据。会话只反映运行实例 | MUST |

### 3.6 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | `team.md` 存在；`isolation_check=true`；`review_matrix` 全覆盖 | 阻断 |
| UserPromptSubmit | 指令指定的角色在 `team.md` 中 | 警告 |

### 3.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | 功能清单已定 |
| D | `team.md` 落盘 |
| C | 复核矩阵无自审，覆盖全部产出物 |
| A | `team.md` 证据 `verdict=pass` |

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
  P4 --> P5["P5 设计评审<br/>DR + DE"]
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
| 返工环 | 单个节点 | Hook `verdict=fail` | 最近产出节点，不跨两级 | 同一轮内重做 |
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
| M-4.3.3 | 轮次号写入 `board.log` 说明段 | MUST |
| M-4.3.4 | 返工不增加轮次。返工属同一轮 | MUST |

### 4.4 节点总表

`INIT` 与 `TEAM` 不在环上。`INIT` 只跑一次；`TEAM` 每轮开工校验，角色不变则不重建。

| 节点 | 名称 | 主责 | 入口条件 | 关键产物 | 出口条件 |
|---|---|---|---|---|---|
| INIT | 初始化 harness | team-lead | 项目含本包 | `.harness/` + `toolcheck.json` | 无阻断项 |
| TEAM | 组队 | team-lead | 功能清单 | `team.md` | 复核矩阵无冲突 |
| P1 | 需求分析 | spec-owner + domain-expert | PRD / 业务口径 | `need.md` | 无未决问题进入 AC |
| P2 | 功能规格设计 | spec-owner | `need.md` | `spec.md` | 每条 AC 有验证方式 |
| P3 | 数据模型设计 | system-architect | `spec.md` | `model.md` | 表与状态机完整 |
| P4 | 技术设计 | system-architect + frontend-dev | P3 证据 pass | `design.md`、`api.md`、`ui-prototype.html`、`tasks.md` | 设计齐全，任务有优先级 |
| P5 | 设计评审 | design-reviewer + domain-expert | P4 证据 pass | `review-design.md` | 差异全部裁决 |
| P6 | TDD 开发 | frontend / backend / unit-tester | P5 证据 pass | 代码 + 测试 | 单测绿，无 skip |
| P7 | 开发评审 | code-reviewer | 代码 + 测试 | `review-code.md` | 无未处理高优问题 |
| P8 | 集成测试 | e2e-dev + e2e-tester | P6 绿 | 报告 + 截图 + 日志 | 每条 AC 有结果 |
| P9 | 功能验收 | acceptance-tester | P8 绿 | 验收报告 + 接口报告 + 截图 | 全部 AC 通过 |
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

#### 4.4.2 节点 Agent 分工

| 节点 | 执行 Agent | 复核 Agent | Hook 事件 | 证据写入者 |
|---|---|---|---|---|
| P1 | SO | DE | `turn.stop` | `stage-check` |
| P2 | SO | DE、ET（可测性） | `turn.stop` | `stage-check` |
| P3 | SA | DE（业务口径） | `turn.stop` | `stage-check` |
| P4 | SA、FD | DE（业务口径） | `turn.stop` | `stage-check` |
| P5 | DR、DE | SA（技术）、DE（业务） | `turn.stop` | `stage-check` |
| P6 | BD、FD、UT | — | `tool.before`、`tool.after`、`turn.stop` | `stage-check` |
| P7 | CR | TL | `turn.stop` | `stage-check` |
| P8 | ED、ET | TL | `turn.stop` | `run-tests` |
| P9 | AT | SO | `turn.stop` | `run-tests` |
| P10 | 人 | — | `git.precommit` | `manifest` |
| KB | KM | SA、SO | `git.precommit` | `kb-index` |

| # | 规则 | 等级 |
|---|---|---|
| M-4.4.1 | 每个节点的执行 Agent 与复核 Agent 不同会话 | MUST |
| M-4.4.2 | 派工、关口放行、收工只能由 TL 做。TL 不产出交付物 | MUST |
| M-4.4.3 | 证据只由表中最右列的脚本写入。Agent 不写证据 | MUST |

### 4.5 每节点固定四段

每个节点章节必须写四段。缺一段视为规范不完整。

| 段 | 内容 |
|---|---|
| 目的 | 该节点为什么存在 |
| 必须产出 | 产物路径 + 判定方式 + 责任角色 |
| 禁令 | 该节点不许做的事 |
| Hook 校验 + 闭环条件 | 事件、命令、阻断力、PDCA 判定 |

### 4.6 节点闭环

| 环节 | 判定 |
|---|---|
| P（Plan） | 入口条件逐项打勾。缺项不许开工 |
| D（Do） | 产出物写入固定路径。路径在规范中写明 |
| C（Check） | Hook 跑校验，写证据记录。证据 `verdict` 为 pass / fail / not_run / na |
| A（Act） | `pass` → 沿环前进。`fail` → 进入返工环。`na` → 需人确认原因 |

### 4.7 返工规则（返工环）

| 失败点 | 返工目标 |
|---|---|
| P2 AC 不可判定 | P1 |
| P3 表与状态机不完整 | P2 |
| P4 设计缺段或任务无优先级 | P3 |
| P5 设计评审不通过 | P4 或 P3 |
| P6 红转绿失败 | P6，不跨节点 |
| P7 发现设计缺陷 | P4 或 P6，按缺陷性质 |
| P8 AC 未覆盖 | P2 |
| P9 验收不通过 | P6 或 P4，按缺陷性质 |
| P10 人工不通过 | P9 |

| # | 规则 | 等级 |
|---|---|---|
| M-4.7.1 | 返工不跨两级 | MUST |
| M-4.7.2 | 返工必须写原因与缺陷编号 | MUST |
| M-4.7.3 | 返工后必须重跑该节点 Hook | MUST |
| M-4.7.4 | 同一节点返工 2 次仍失败时，停。上报 team-lead，重定方案 | MUST |

### 4.8 评审与验收 Agent

评审与验收由 Agent 执行。不是人工步骤，也不是实现者的自查。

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
| P5 | design-reviewer + domain-expert | 设计文档本身 | P3、P4 设计 |
| P7 | code-reviewer | 代码、测试、与设计的一致性 | P6 实现 |
| P9 | acceptance-tester | 真实链路与界面 | P6 实现、接口脚本编写 |

独立复跑的含义：

| 错的做法 | 对的做法 |
|---|---|
| 读实现者的证据，写「已核对」 | 自己执行一次测试命令，产生自己的证据 |
| 抄实现者的截图路径 | 自己跑一次，产生自己的截图 |
| 接受实现者的「已完成」声明 | 用 `verdict` 字段与 `exit_code` 判定 |

## 5. P1 需求分析

### 5.1 目的

把业务目标转成可判定的需求。确定范围与非目标。暴露分歧。

### 5.2 必须产出

`docs/03-features/<feature>/need.md`。责任角色：spec-owner，domain-expert 复核。

| 段 | 必填内容 |
|---|---|
| 目标 | 该功能解决什么问题 |
| 角色 | 谁使用，什么权限 |
| 场景 | 用户视角的典型路径 |
| 范围 | 做什么 |
| 非目标 | 明确不做什么 |
| 疑点 | 未定口径清单 |
| 埋点需求 | 每条候选行为是否需埋点 |

### 5.3 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-5.3.1 | 七段齐全 | `grep -c '^## ' need.md` ≥ 7 | MUST |
| M-5.3.2 | 非目标段非空 | `sed -n '/## 非目标/,/^## /p' need.md` 有内容 | MUST |
| M-5.3.3 | 疑点清单为空或已全部关闭 | 每项有「已定」标记与结论 | MUST |
| M-5.3.4 | 新术语已入 `docs/01-product/term.md` | `grep <term> term.md` | MUST |

### 5.4 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-5.4.1 | 禁止用假设代替已确认口径 | MUST |
| M-5.4.2 | 禁止把未决问题带进 P2 | MUST |
| M-5.4.3 | 禁止在此阶段写实现方案 | MUST |

### 5.5 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | 跑 5.3 全部判定；写证据 | 阻断 |
| SessionEnd | 疑点清单有未关闭项时，写 `board.log` 事件 `blocked` | 无 |

### 5.6 闭环条件

| 环节 | 条件 |
|---|---|
| P | PRD 与业务口径已到位 |
| D | `need.md` 六段齐全 |
| C | 5.3 全部 MUST 判定通过；证据 `verdict=pass` |
| A | 疑点全部关闭；spec-owner 交付 team-lead，流转 P2 |

---

## 6. P2 功能规格设计

### 6.1 目的

把需求转成验收标准。每条 AC 可判定、可测、可追溯。

### 6.2 必须产出

`docs/03-features/<feature>/spec.md`。责任角色：spec-owner。AC 编号所有权唯一属于 spec-owner。

| 段 | 必填内容 |
|---|---|
| 目标 | 从 `need.md` 继承 |
| 范围 / 非目标 | 从 `need.md` 继承 |
| 行为规则 | 业务规则，可判定 |
| 输入输出 | 字段、类型、约束 |
| 异常边界 | 每个异常有处置 |
| 验收标准 | `AC-001..AC-00n`，Gherkin 格式 |
| 界面约束 | 有界面功能必填。见第 17 章 |
| 埋点清单 | 每条 AC 标注是否需要埋点、事件名 |

### 6.3 AC 格式

AC 用 Gherkin。格式见 `gherkin.md`。

```gherkin
场景: 重复提交被拒绝（AC-003）
  假如 存在订单 SO-2026-001
  当 用户再次提交相同单号
  那么 返回 422
  并且 落库行数保持 1
```

每条 AC 必须标注验证方式：`单测` / `e2e` / `人工`。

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
| M-6.5.1 | AC 编号连续无跳跃 | `grep -oE 'AC-[0-9]+' spec.md \| sort -uV \| awk 'NR>1 && $0!=prev+1{print}'` 无输出 | MUST |
| M-6.5.2 | 每条 AC 有 Gherkin 场景 | 每个 AC 号在 `场景:` 行出现一次 | MUST |
| M-6.5.3 | 每条 AC 有验证方式 | 每个 AC 号后有 `单测`/`e2e`/`人工` | MUST |
| M-6.5.4 | Then 段不含实现方式 | 人工审。禁止出现技术名词 | MUST |
| M-6.5.5 | 有界面功能含界面约束段 | `grep -c '### 界面约束' spec.md` ≥ 1 | MUST |
| M-6.5.6 | 每条 AC 标注埋点需求 | `grep -c 'AC-.*埋点' spec.md` 与 AC 数一致 | MUST |

### 6.6 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-6.6.1 | 禁止 AC 写成实现方式 | MUST |
| M-6.6.2 | 禁止未决问题出现在 AC 内 | MUST |
| M-6.6.3 | 禁止其他角色修改 AC 编号或新增 AC | MUST |
| M-6.6.4 | 禁止 AC 缺少验证方式 | MUST |

### 6.7 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | 跑 6.5 全部 MUST 判定；写证据 | 阻断 |
| PreToolUse | 非 spec-owner 角色改 `spec.md` 的 AC 段时拒绝 | 阻断 |
| UserPromptSubmit | 指令中引用的 AC 号在 `spec.md` 中存在 | 警告 |

### 6.8 闭环条件

| 环节 | 条件 |
|---|---|
| P | `need.md` 疑点已关闭 |
| D | `spec.md` 八段齐全 |
| C | 6.5 全部 MUST 通过；证据 `verdict=pass` |
| A | domain-expert 复核口径；测试侧复核可测性；流转 P3 |

---

## 7. P3 数据模型设计

### 7.1 目的

把 AC 落成模型。确定流程、数据库表、领域模型、状态设计。

### 7.2 必须产出

`docs/03-features/<feature>/model.md`。责任角色：system-architect。

四块缺一不过关。

| 块 | 必填内容 | 判定条件 |
|---|---|---|
| 流程 | 状态机图，Mermaid `stateDiagram-v2` | 每个状态有进入条件与退出条件 |
| 数据库表 | 表名、字段、类型、可空、默认、约束、索引 | 每个 AC 用到的字段能定位到表与列 |
| 领域模型 | 聚合根、实体、值对象、不变量 | 事务不跨聚合边界 |
| 状态设计 | 状态枚举、迁移表、触发事件、非法迁移处置 | 非法迁移有明确拒绝行为 |

### 7.3 状态设计格式

迁移表固定七列。

| 源状态 | 目标状态 | 触发事件 | 前置条件 | 后置效果 | 非法处置 | 关联 AC |
|---|---|---|---|---|---|---|

非法迁移必须写处置。禁止写「忽略」。

### 7.4 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-7.4.1 | 状态机图存在 | `grep -c 'stateDiagram-v2' model.md` ≥ 1 | MUST |
| M-7.4.2 | 迁移表存在且列齐全 | `grep -c '^\| 源状态' model.md` ≥ 1 | MUST |
| M-7.4.3 | 表定义存在 | `grep -c '^\| 表名' model.md` ≥ 1 | MUST |
| M-7.4.4 | 每个 AC 能定位到表与列 | AC 号在 `model.md` 出现一次以上 | MUST |
| M-7.4.5 | 非法迁移有处置 | 迁移表「非法处置」列非空 | MUST |
| M-7.4.6 | 无跨聚合事务 | 人工审。聚合边界外无写操作 | MUST |

### 7.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-7.5.1 | 禁止状态机缺进入或退出条件 | MUST |
| M-7.5.2 | 禁止非法迁移写「忽略」 | MUST |
| M-7.5.3 | 禁止事务跨聚合边界 | MUST |
| M-7.5.4 | 禁止字段无类型或无可空约束 | MUST |

### 7.6 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | 跑 7.4 全部 MUST 判定；写证据 | 阻断 |

### 7.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | `spec.md` 证据 `verdict=pass` |
| D | `model.md` 四块齐全 |
| C | 7.4 全部 MUST 通过 |
| A | system-architect 自审通过；流转 P6 |

---

## 8. P4 技术设计

### 8.1 目的

把规格与模型落成可实现的方案。定接口、定结构、定任务。设计评审通过后才允许写代码。

### 8.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| 技术设计 | `docs/03-features/<feature>/design.md` | system-architect |
| 接口契约 | `docs/03-features/<feature>/api.md` | system-architect |
| UI 原型 | `docs/03-features/<feature>/ui-prototype.html` | frontend-dev |
| 任务清单 | `docs/03-features/<feature>/tasks.md` | system-architect |

### 8.3 design.md 六段

设计文档固定六段。缺一段不过关。

| 段 | 内容 |
|---|---|
| 影响范围 | 改哪些模块、哪些契约、哪些数据 |
| 接口与数据 | 接口清单、数据结构、字段与类型 |
| 处理逻辑 | 主流程、分支、幂等与重复提交 |
| 事务与并发 | 事务边界、锁、并发冲突处置 |
| 权限与异常 | 每个异常的返回与日志 |
| 验证方法 | 每条 AC 的验证方式：单测 / e2e / 人工 |

公共结构变更必须同步模块设计或系统设计。

| # | 规则 | 等级 |
|---|---|---|
| M-8.3.1 | `design.md` 六段齐全 | MUST |
| M-8.3.2 | 每条 AC 在「验证方法」段有归属 | MUST |
| M-8.3.3 | 事务不跨聚合边界 | MUST |

### 8.4 api.md 四段

每条接口固定四段。缺一不过关。

| 段 | 内容 |
|---|---|
| 请求方式 | HTTP 方法加路径。路径只写 context-path 之后 |
| 请求参数 | 位置、类型、必填、默认、取值范围 |
| 响应结果 | `data` 字段、类型、含义。派生字段注明不落库 |
| 状态码 | 只写代码实际存在的值 |

| # | 规则 | 等级 |
|---|---|---|
| M-8.4.1 | 每条接口四段齐全 | MUST |
| M-8.4.2 | 状态码只写代码实际存在的值 | MUST |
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
| `ac` | string[] | 是 | 关联的 AC 编号 |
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
| M-8.6.1 | 每个任务关联至少一条 AC | MUST |
| M-8.6.2 | 每个任务有优先级 | MUST |
| M-8.6.3 | 优先级 `1`、`2` 的任务全完成后功能才允许闭环 | MUST |
| M-8.6.4 | 优先级 `3` 可延后，但必须登记并写明原因 | MUST |
| M-8.6.5 | 任务依赖不成环 | MUST |

### 8.7 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-8.7.1 | `design.md` 六段齐全 | 六段标题齐全 | MUST |
| M-8.7.2 | `api.md` 每条接口四段齐全 | 逐接口比对 | MUST |
| M-8.7.3 | 有界面功能有原型 | `test -f ui-prototype.html` | MUST |
| M-8.7.4 | 原型展示四态 | 四态各自有元素 | MUST |
| M-8.7.5 | 每个任务有 AC 与优先级 | 逐任务比对 | MUST |

### 8.8 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-8.8.1 | 禁止设计与实现混写。设计文档只写方案 | MUST |
| M-8.8.2 | 禁止设计文档缺「验证方法」段 | MUST |
| M-8.8.3 | 禁止任务写成「完成前端」这类不可判定表述 | MUST |
| M-8.8.4 | 禁止设计评审未通过就开工写代码 | MUST |

### 8.9 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| `tool.before` | 写实现代码前，`review-design.md` 必须存在且 `verdict=pass` | 阻断 |
| `turn.stop` | 跑 8.7 全部 MUST；写证据 | 阻断 |

### 8.10 闭环条件

| 环节 | 条件 |
|---|---|
| P | P3 证据 pass |
| D | 8.2 全部产物落盘 |
| C | 8.7 全部 MUST 通过 |
| A | 交 design-reviewer；流转 P5 设计评审 |

## 9. P5 设计评审

### 9.1 目的

在写代码之前发现设计缺陷。评审对象是设计文档本身：完整性、可实现性、与 `spec.md` 一致、风险。

设计评审通过是开发入口关口。未通过不许开工。

### 9.2 必须产出

`docs/03-features/<feature>/review-design.md`。责任角色：design-reviewer + domain-expert。

| 段 | 必填内容 |
|---|---|
| 评审范围 | `model.md`、`design.md`、`api.md`、`tasks.md` 的版本与 commit |
| 逐条结论 | 每个检查项一条结论：通过 / 需改 / 驳回 |
| 问题清单 | 编号、位置、严重度、处置、责任人 |
| 结论 | 通过 / 需改 / 驳回。通过才允许开工 |

### 9.3 检查项

| # | 检查项 | 等级 |
|---|---|---|
| M-9.3.1 | 每条 AC 在设计中有落点 | MUST |
| M-9.3.2 | `design.md` 六段齐全 | MUST |
| M-9.3.3 | `api.md` 每条接口四段齐全，状态码真实存在 | MUST |
| M-9.3.4 | 状态机每个状态有进入与退出条件，非法迁移有处置 | MUST |
| M-9.3.5 | 事务不跨聚合边界 | MUST |
| M-9.3.6 | 每个异常有返回与日志 | MUST |
| M-9.3.7 | 埋点位置已写明，事件名已在 `spec.md` 登记 | MUST |
| M-9.3.8 | 每个任务关联 AC，有优先级与可判定完成条件 | MUST |
| M-9.3.9 | 设计不含未定义术语 | MUST |
| M-9.3.10 | 设计与 `spec.md` 无冲突 | MUST |

### 9.4 判定方式

| # | 判定 | 等级 |
|---|---|---|
| M-9.4.1 | `review-design.md` 四段齐全 | MUST |
| M-9.4.2 | 每个检查项有结论 | MUST |
| M-9.4.3 | 结论为「通过」时，无未处理问题 | MUST |
| M-9.4.4 | 评审者未参与 P3、P4 设计 | MUST |

### 9.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-9.5.1 | 禁止设计评审未通过就写实现代码 | MUST |
| M-9.5.2 | 禁止评审结论无证据路径 | MUST |
| M-9.5.3 | 禁止设计者自审自己的设计 | MUST |
| M-9.5.4 | 禁止把「需改」当「通过」放行 | MUST |

### 9.6 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| `turn.stop` | `review-design.md` 四段齐全；结论字段存在；评审者与设计者比对 | 阻断 |
| `tool.before` | 写实现代码前，`review-design.md` 必须存在且结论为「通过」 | 阻断 |
| `session.end` | 未处理问题写 `board.log` 事件 `blocked` | 无 |

### 9.7 闭环条件

| 环节 | 条件 |
|---|---|
| P | P4 证据 pass |
| D | `review-design.md` 落盘 |
| C | 9.4 全部 MUST 通过 |
| A | 结论为「通过」；问题已回写设计文档；流转 P6 TDD 开发 |

---

## 10. P6 TDD 开发

### 10.1 目的

按测试先行实现。红 → 绿 → 重构。前端、后端、测试同一规则。

### 10.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| 单元测试 | `tests/` 或项目约定路径 | unit-tester |
| 单元场景 DSL | `docs/04-tests/unit/<feature>.feature` | unit-tester |
| 后端实现 | 项目源码目录 | backend-dev |
| 前端实现 | 项目源码目录 | frontend-dev |
| 埋点代码 | 前端交互入口、后端聚合出口、异常分支、外部调用 | backend-dev / frontend-dev |

### 10.3 TDD 十条

| # | 规则 | 等级 | 判定 |
|---|---|---|---|
| M-10.3.1 | 一个场景一个测试方法，方法名含 AC 号 | MUST | `grep -c 'AC-[0-9]+' tests/` 与 AC 数一致 |
| M-10.3.2 | 三段注释存在，顺序固定（假如/当/那么） | MUST | 顺序 grep |
| M-10.3.3 | 红阶段冻结脚本。转绿不许改测试文件 | MUST | `git diff` 命中测试路径即失败 |
| M-10.3.4 | 断言不弱化 | MUST | 禁止 `assert True`、`pass`、无原因 `skip` |
| M-10.3.5 | 场景数据加 `T-` 前缀，结束清理 | MUST | `grep 'T-'` 与清理钩子存在 |
| M-10.3.6 | 异常不掩盖。捕获必须重抛或记录 | MUST | `grep 'except.*pass'` 无输出 |
| M-10.3.7 | 未执行测试不写通过 | MUST | 证据 `verdict=not_run` |
| M-10.3.8 | 未覆盖必须写原因 | MUST | 报告含 `reason` |
| M-10.3.9 | 失败必须输出可追溯日志 | MUST | `log_path` 存在 |
| M-10.3.10 | 埋点先有失败测试再实现 | MUST | 事件名在测试文件存在 |

### 10.4 测试 DSL

测试不直接写框架代码。先写 DSL 场景，再翻译成测试代码。

DSL 语法用 Gherkin。语法见 `gherkin.md`。DSL 文件与 spec 的 AC 逐字对应。

| # | 规则 | 等级 |
|---|---|---|
| M-10.4.1 | DSL 场景 = spec 的 AC。一对一同名同号 | MUST |
| M-10.4.2 | 一个场景编译为一个测试方法。方法名含 AC 号 | MUST |
| M-10.4.3 | DSL 用业务词汇，不用 DOM 选择器、CSS、XPath | MUST |
| M-10.4.4 | Then 段断言可观察结果。不写实现方式 | MUST |
| M-10.4.5 | DSL 文件是事实源。测试代码由它生成或逐字对应。冲突时改 DSL | MUST |

DSL 文件位置：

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

| 类 | 位置 | 必埋 |
|---|---|---|
| 用户动作 | 前端交互入口 | 是 |
| 领域事件 | 后端聚合方法出口 | 是 |
| 失败分支 | 异常捕获处，含业务拒绝 | 是 |
| 外部调用 | 调用第三方前后，含耗时与结果 | 是 |

埋点命名引用 OpenTelemetry Semantic Conventions。不自创。

### 10.6 判定方式

| # | 判定 | 命令 | 等级 |
|---|---|---|---|
| M-10.6.1 | 单测全绿 | `run-tests.sh --ac <AC>` 退出码 0 | MUST |
| M-10.6.2 | 无 skip 混入通过 | 报告解析 skip 计数为 0 | MUST |
| M-10.6.3 | 测试文件未被改动 | `git diff --name-only` 不含测试路径 | MUST |
| M-10.6.4 | `api.md` 四段齐全 | 每条接口四段 | MUST |
| M-10.6.5 | 有界面功能有原型 | `test -f ui-prototype.html` | MUST |
| M-10.6.6 | 原型展示四态 | 四态各自有元素 | MUST |
| M-10.6.7 | 埋点事件在测试中存在 | `grep <event> tests/` | MUST |

### 10.7 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-10.7.1 | 禁止先写实现再补测试 | MUST |
| M-10.7.2 | 禁止改测试文件使测试转绿 | MUST |
| M-10.7.3 | 禁止用 mock 掩盖未实现 | MUST |
| M-10.7.4 | 禁止提交含 skip 的测试且不写原因 | MUST |
| M-10.7.5 | 禁止埋点携带个人数据明文 | MUST |

### 10.8 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| PreToolUse | 写实现代码前，对应 AC 的红测试必须存在 | 阻断 |
| PostToolUse | 改动路径在允许范围；语法检查 | 阻断 |
| Stop | 跑 8.6 全部 MUST；写证据 | 阻断 |
| PreCompact | 把当前证据落盘 | 警告 |

### 10.9 闭环条件

| 环节 | 条件 |
|---|---|
| P | `model.md` 与 `design.md` 证据 pass |
| D | 8.2 全部产物落盘 |
| C | 单测绿，无 skip，测试文件未改 |
| A | system-architect 收工确认；流转 P7 |

---

## 11. P7 开发评审

### 11.1 目的

复核代码与测试。发现缺陷。复核者不得是实现者。

### 11.2 必须产出

`docs/03-features/<feature>/review-code.md`。责任角色：code-reviewer。

| 段 | 必填内容 |
|---|---|
| 评审范围 | 提交 sha 范围、文件清单 |
| 逐条结论 | 每个检查项一条结论：通过 / 不通过 / 需改 |
| 问题清单 | 编号、位置、严重度、处置 |
| 复核者声明 | 复核者与实现者不同人 |

### 11.3 检查项

| # | 检查项 | 等级 |
|---|---|---|
| M-11.3.1 | 每条 AC 有对应测试 | MUST |
| M-11.3.2 | 埋点覆盖 `spec.md` 列出全部事件，且每个事件在代码中有且仅一处发出 | MUST |
| M-11.3.3 | 无吞掉异常 | MUST |
| M-11.3.4 | 无未定义术语 | MUST |
| M-11.3.5 | 无越出任务的改动 | SHOULD |
| M-11.3.6 | 实现与 `design.md`、`api.md` 一致。不一致时以文档为准 | MUST |
| M-11.3.7 | 任务状态与 `tasks.md` 一致。优先级 `1`、`2` 全部 done | MUST |

### 11.4 判定方式

| # | 判定 | 等级 |
|---|---|---|
| M-11.4.1 | `review-code.md` 存在且四段齐全 | MUST |
| M-11.4.2 | 每个检查项有结论 | MUST |
| M-11.4.3 | 高优问题全部关闭或转 P3/P6 | MUST |
| M-11.4.4 | 复核者 ≠ 实现者 | MUST |

### 11.5 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-11.5.1 | 禁止实现者复核自己的产出 | MUST |
| M-11.5.2 | 禁止评审无结论 | MUST |
| M-11.5.3 | 禁止把高优问题带进 P5 | MUST |

### 11.6 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | `review-code.md` 四段齐全；复核者与实现者比对；code-reviewer 已独立复跑测试 | 阻断 |
| Git pre-commit | 提交范围与 `review-code.md` 的 sha 范围一致 | 警告 |

### 11.7 闭环条件
| 环节 | 条件 |
|---|---|
| P | P6 证据 pass |
| D | `review-code.md` 落盘 |
| C | 高优问题清零 |
| A | 高优问题根因已登记 `index.jsonl`；流转 P5 |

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
| 单测报告 | `.harness/delivery/<feature>/test/unit/report.xml` | unit-tester |
| 覆盖率 | `.harness/delivery/<feature>/test/unit/coverage.txt` | unit-tester |
| e2e 报告 | `.harness/delivery/<feature>/test/e2e/report.json` + `.md` | e2e-tester |
| 截图 | `.harness/screenshots/` | e2e-tester |
| 日志 | `.harness/logs/e2e.log` | e2e-tester |
| 汇总 | `.harness/delivery/<feature>/test/summary.md` | e2e-tester |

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

### 12.7 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | 跑 11.4 全部 MUST；写证据含 `log_path`、`screenshot_path` | 阻断 |
| PreToolUse | 写测试文件前，对应 AC 在 `spec.md` 存在 | 阻断 |

### 12.8 闭环条件
| 环节 | 条件 |
|---|---|
| P | P5 证据 pass |
| D | 11.2 全部产物落盘 |
| C | 11.4 全部 MUST 通过 |
| A | 失败场景根因已登记 `index.jsonl`；流转 P9 |

---

## 13. P9 功能验收

### 13.1 目的

以用户视角在真实界面验收。跑 ego。编写接口测试。留下报告、截图、日志。

### 13.2 必须产出

| 产物 | 路径 | 责任角色 |
|---|---|---|
| ego 会话记录 | `.harness/delivery/<feature>/acceptance/ego-session.json` | acceptance-tester |
| ego 日志 | `.harness/logs/ego.log` | acceptance-tester |
| 四态截图 | `.harness/screenshots/{loading,empty,failed,forbidden}.png` | acceptance-tester |
| 验收过程截图 | `.harness/screenshots/accept-*.png` | acceptance-tester |
| 接口测试脚本 | `docs/04-tests/api/<feature>.py` | e2e-dev |
| 接口场景 DSL | `docs/04-tests/api/<feature>.feature` | e2e-dev |
| 接口测试报告 | `.harness/delivery/<feature>/test/api/report.json` + `.md` | acceptance-tester |
| 验收清单 | `.harness/delivery/<feature>/acceptance/checklist.md` | acceptance-tester |
| 埋点导出 | `.harness/delivery/<feature>/telemetry/events.jsonl` | acceptance-tester |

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

### 13.7 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | 跑 12.5 全部 MUST；写证据含 `screenshot_path` | 阻断 |
| PreToolUse | 接口测试引用的字段在 `api.md` 存在 | 阻断 |
| PostToolUse | 截图写入 `.harness/screenshots/`，路径在允许范围 | 阻断 |

### 13.8 闭环条件
| 环节 | 条件 |
|---|---|
| P | P8 证据 pass |
| D | 12.2 全部产物落盘 |
| C | 12.5 全部 MUST 通过 |
| A | 验收不通过项已登记 `index.jsonl`；生成交付包，流转 P10 |

---

## 14. P10 交付验收

### 14.1 目的

由人操作、人工测试、给出反馈。签字放行。

### 14.2 必须产出

| 产物 | 路径 | 责任 |
|---|---|---|
| 交付包 | `.harness/delivery/<feature>/` | 脚本生成 |
| `manifest.json` | 交付包根 | 脚本生成 |
| 人工验收清单 | `acceptance/checklist.md` | acceptance-tester 起草，人确认 |
| 人工反馈 | `acceptance/feedback.md` | 人填写 |
| 签字 | `manifest.signed_by` | 人填写 |

### 14.3 交付包结构

```text
.harness/delivery/<feature>/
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

### 14.7 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| Stop | 跑 13.5 全部 MUST | 阻断 |
| Git pre-commit | 交付包在版本控制内时，`manifest` 与文件一致 | 阻断 |
| SessionEnd | 未闭环项写 `board.log` | 无 |

### 14.8 闭环条件
| 环节 | 条件 |
|---|---|
| P | P9 证据 pass |
| D | 交付包与 `manifest.json` 落盘 |
| C | 13.5 全部 MUST 通过 |
| A | 人工反馈问题已登记 `index.jsonl`；人签字；功能关闭 |

---

## 15. 生命周期 Hook 绑定

### 15.1 Hook 的实质

一条 hook 不是写进 `AGENTS.md` 的文字约束。它是工具配置文件里登记的一条可执行命令，绑定一个生命周期事件。

运行方式：

| 步 | 内容 |
|---|---|
| 1 | 工具在事件发生时调用该命令 |
| 2 | 命令从 stdin 收到 JSON。含事件名、工具名、工具参数、会话信息 |
| 3 | 命令做校验，把判定写入证据 |
| 4 | 命令用退出码返回结果。工具按退出码放行或阻断 |

退出码契约：

| 退出码 | 含义 | 工具行为 |
|---|---|---|
| 0 | 通过 | 放行 |
| 2 | 阻断 | 拒绝本次动作。stderr 回传给 Agent |
| 1 及其他非 0 | 失败 | 本规范要求同样阻断。不许当作警告 |

### 15.2 各工具的注册机制

项目级配置，不写用户全局目录。

| 工具 | 注册文件 | 格式 | 项目层生效条件 |
|---|---|---|---|
| Claude Code | `.claude/settings.json` | JSON。三层嵌套：事件 → matcher 组 → handler | 直接生效 |
| Cursor | `.cursor/hooks.json`（用户级或项目级） | JSON。子进程经 stdio 双向传 JSON | 直接生效 |
| Codex | `.codex/hooks.json` 或 `.codex/config.toml` 的 `[hooks]` | JSON 或 TOML | 需 trust 项目 `.codex/`。未授权时仅用户级与系统级 hook 生效 |
| Grok | `.grok/hooks/*.json` | JSON。格式与 Claude Code 同 | 需 trust：`/hooks-trust` 或 `--trust`。记录在 `~/.grok/trusted_folders.toml`。同一信任覆盖项目 MCP 与 LSP |
| Opencode | `.opencode/plugins/*.ts` | TypeScript 插件。V1 返回字符串键 hook；V2 用 `setup(ctx)` 加 `ctx.tool.hook(...)` | 直接生效 |

四条由该表推出的规则：

| # | 规则 | 等级 | 依据 |
|---|---|---|---|
| M-15.2.1 | Grok 与 Cursor 都读 `.claude/settings.json`。Grok 还读 `.cursor/hooks.json`，含 Cursor 的 camelCase 事件名。不许为三个工具各维护一份校验逻辑 | MUST | Grok 与 Cursor 的第三方兼容 |
| M-15.2.2 | Codex 与 Grok 的项目层配置需 trust。Codex 未授权时只跑用户级与系统级 hook；Grok 未授权时项目 hook 不加载。init 必须提示：Codex 把 `.codex/` 提交到仓库；Grok 执行 `/hooks-trust` 或加 `--trust` | MUST | Codex 与 Grok 的信任机制 |
| M-15.2.3 | Opencode 只支持 TypeScript 插件，且 V1 与 V2 插件接口不兼容。必须选定一个版本。插件内必须调用 `.harness/hooks/` 下同一批脚本 | MUST | Opencode 插件机制 |
| M-15.2.4 | Opencode 的 `tool.execute.before` 不能改写工具参数。仅能阻断或观察。禁止依赖参数改写 | MUST | Opencode 已知缺陷 |

来源：

| 工具 | 来源 |
|---|---|
| Codex | `developers.openai.com/codex/hooks` |
| Cursor | `cursor.com/docs/hooks`；`cursor.com/docs/reference/third-party-hooks` |
| Grok | `docs.x.ai/build/features/hooks` |
| Opencode | `opencode.ai/docs/plugins/` |

### 15.3 中立事件名

各工具事件名不同。本规范定义一套中立事件名，作为脚本名与证据字段。映射表由 init 生成。

| 中立事件 | 触发时机 | 校验动作 | 阻断力 |
|---|---|---|---|
| `session.start` | Agent 新会话 | 读 `CONTRACT.md`；校验 `.harness/` 完整；检索知识库；输出工具清单 | 阻断 |
| `prompt.submit` | 用户发指令 | 指令指向的阶段与 AC 编号必须存在 | 警告 |
| `tool.before` | 工具执行前 | 阶段前置条件必须满足。P6 写实现前红测试必须存在 | 阻断 |
| `tool.after` | 工具执行后 | 语法检查；改动路径在允许范围 | 阻断 |
| `turn.stop` | Agent 声明完成 | 跑当前阶段校验，写证据 | 阻断 |
| `context.precompact` | 上下文压缩前 | 把当前证据落盘 | 警告 |
| `session.end` | 会话结束 | 汇总未闭环项，写 `board.log` | 无 |
| `git.precommit` | `git commit` | 重跑已登记证据的校验；缺证据即拒绝 | 阻断 |

工具事件到中立事件的映射：

| 中立事件 | Claude Code / Codex / Grok | Cursor | Opencode |
|---|---|---|---|
| `session.start` | `SessionStart` | 无 | `chat.message` 首次 |
| `prompt.submit` | `UserPromptSubmit` | 无 | `chat.message` |
| `tool.before` | `PreToolUse` | `beforeShellExecution` / `beforeReadFile` / `beforeMCPExecution` | `tool.execute.before` |
| `tool.after` | `PostToolUse` | `afterFileEdit` | `tool.execute.after` |
| `turn.stop` | `Stop` | `stop` | 无 |
| `context.precompact` | `PreCompact` | 无 | 无 |
| `session.end` | `SessionEnd` | 无 | 无 |
| `git.precommit` | 不经工具。由 git 直接调用 | 同左 | 同左 |

### 15.4 交付物形态

| 产物 | 路径 | 说明 |
|---|---|---|
| 校验脚本 | `.harness/hooks/<中立事件>.sh` | 单一逻辑源 |
| 校验脚本 Windows 版 | `.harness/hooks/<中立事件>.bat` | 功能对等 |
| Claude Code 注册 | `.claude/settings.json` | 由 init 生成，handler 指向脚本 |
| Cursor 注册 | `.cursor/hooks.json` | 由 init 生成 |
| Codex 注册 | `.codex/config.toml` | 由 init 生成 |
| Grok 注册 | `.grok/hooks/harness.json` | 由 init 生成 |
| Opencode 插件 | `.opencode/plugins/harness.ts` | 由 init 生成。内部调用 `.sh` 或 `.bat` |
| Git hook | `.git/hooks/pre-commit` | 由 init 生成 |

### 15.5 降级规则

| 情形 | 处置 | 等级 |
|---|---|---|
| 工具无 hook 能力 | 该工具只受 `git.precommit` 与主 orchestrator 约束。写入 `toolcheck.json` | MUST |
| 项目层需 trust 且未授权 | 记录 `hook_loaded=false`。Agent 声明完成时由主 orchestrator 复跑校验 | MUST |
| 脚本执行超时 | 视为阻断。不许当作通过 | MUST |
| 脚本不存在 | 视为阻断。`toolcheck.json` 标 `hook_script_missing` | MUST |

### 15.6 三条铁律

| # | 规则 | 等级 |
|---|---|---|
| M-15.6.1 | 声明不等于证据。Hook 只读证据记录 | MUST |
| M-15.6.2 | 证据不可手写。证据路径由脚本独占 | MUST |
| M-15.6.3 | 无证据即退回。`verdict` 缺失或为 `not_run` 时阶段判未完成 | MUST |

### 15.7 证据记录格式

路径：`.harness/evidence/<stage>/<feature>/<ac>.json`。

| 字段 | 类型 | 必填 | 含义 |
|---|---|---|---|
| `stage` | string | 是 | `init` / `team` / `p1`..`p9` |
| `feature` | string | 是 | 功能编号 |
| `ac` | string | 否 | AC 编号 |
| `artifact` | string | 是 | 产出物相对路径 |
| `command` | string | 是 | 执行的校验命令 |
| `exit_code` | int | 是 | 命令退出码 |
| `log_path` | string | 是 | 日志路径，必须存在 |
| `screenshot_path` | string | 否 | 截图路径。P8、P9 必填 |
| `verdict` | enum | 是 | `pass` / `fail` / `not_run` / `na` |
| `reason` | string | 否 | `verdict=na` 时必填 |
| `time` | string | 是 | ISO 8601 UTC |
| `trace_id` | string | 否 | 埋点链路标识 |

约束：

| # | 规则 | 等级 |
|---|---|---|
| M-15.7.1 | `verdict` 只允许四个值 | MUST |
| M-15.7.2 | `exit_code != 0` 时 `verdict` 必须为 `fail` | MUST |
| M-15.7.3 | `verdict=na` 时 `reason` 必填 | MUST |
| M-15.7.4 | 同一 `<stage>/<feature>/<ac>` 只保留最新一条 | MUST |

---

## 16. 语言规则

### 16.1 清单

`init.sh` 检测后按清单生成规则。

| 语言 | 检测条件 | 测试命令 | 规则模板 |
|---|---|---|---|
| Python | `src/**/*.py` 或 `tests/**/*.py` | `pytest -k "<AC>"` | `templates/lang/python.md` |
| Java | `src/**/*.java` 或 `pom.xml` / `build.gradle` | `mvn test -Dtest=*<AC>*` | `templates/lang/java.md` |
| JS | `src/**/*.js` 或 `package.json`，无框架特征 | `npm test -- --testNamePattern="<AC>"` | `templates/lang/js.md` |
| TS | `src/**/*.ts` 或 `tsconfig.json` | `npx vitest run -t "<AC>"` | `templates/lang/ts.md` |
| React | `src/**/*.tsx` 或 `src/**/*.jsx` | `npx vitest run -t "<AC>"` | `templates/lang/react.md` |
| Vue | `src/**/*.vue` | `npx vitest run -t "<AC>"` | `templates/lang/vue.md` |

### 16.2 未识别处置

| 情形 | 处置 | 等级 |
|---|---|---|
| 无匹配 | 阻断 P6。要求在 `.harness/config.toml` 写 `test_command` | MUST |
| 多语言共存 | 生成多条规则。测试命令按功能目录判定 | MUST |
| 配置与检测冲突 | 配置优先。冲突写入 `toolcheck.json` | SHOULD |

配置格式：

```toml
[languages]
detected = ["python", "ts"]

[test]
command = "pytest -k '{ac}'"
working_dir = "."
```

无默认值。缺失时失败。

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
| 状态可见 | 谁在忙什么，功能卡在哪 | `board.md` |
| 变更可溯 | 为什么状态变化 | `board.log` + git |
| 证据可达 | AC 是否有证据 | `.harness/evidence/` |

### 19.2 board.log 格式

七段，`|` 分隔：时间、事件、功能、阶段、角色、会话、说明。

```text
2026-10-07T14:23:00Z | dispatch | F-001-order | p3 | system-architect | sa-001
```

事件取值：`dispatch` / `done` / `blocked` / `verdict` / `na`。

### 19.3 规则

| # | 规则 | 等级 |
|---|---|---|
| M-19.3.1 | 每次派工与收工写 `board.log` | MUST |
| M-19.3.2 | `board.md` 由 `board.log` 重算生成，不手写 | SHOULD |
| M-19.3.3 | 阻塞项必须带原因与上报对象 | MUST |

---

## 20. 知识库与经验复用（KB）

### 20.1 目的

把已发生的教训与已验证做法沉淀成条目。下一轮开工时先检索，不重复踩同一个坑。

知识库不是聊天记录。它是结构化条目，可检索、可引用、可计量复用次数。

### 20.2 存储位置

```text
.harness/kb/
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
| `lesson` | 教训。做了什么、错在哪、根因、以后怎么避 | P7 / P5 评审发现、P8 测试失败、P9 验收不通过、P10 人工反馈 |
| `pattern` | 可复用做法。适用条件、步骤、验证方式、反例 | P6 开发中形成的稳定做法 |
| `decision` | 裁决记录。与 `decisions.md` 联动 | P5 设计评审 |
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
| 来源证据 | 指向 `.harness/evidence/` 的记录路径，或评审文件路径 |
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
| P5 | 每条裁决为「接受并记录」的差异 | system-architect | MUST |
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

### 20.11 Hook 校验

| 事件 | 校验动作 | 阻断力 |
|---|---|---|
| `session.start` | 检索命中条目，注入上下文摘要 | 阻断 |
| `turn.stop` | 本阶段有失败项时，检查 `index.jsonl` 是否新增条目 | 阻断 |
| `git.precommit` | 新增条目 schema 合规；`source` 路径存在 | 阻断 |

### 20.12 闭环条件

| 环节 | 条件 |
|---|---|
| P | 已检索同类条目，命中项已注入 |
| D | 新经验写入 `entries/`，登记 `index.jsonl` |
| C | 条目 schema 合规；来源证据存在 |
| A | WIKI 已重新生成；下一轮 `session.start` 能检索到 |

---

## 21. 违规处置

| # | 违规 | 检出 | 处置 |
|---|---|---|---|
| V1 | Agent 跳过校验声明完成 | Stop 无证据 | 阻断收工，退回该阶段 |
| V2 | Agent 手写证据 JSON | 证据路径不在白名单 | 证据作废，退回 |
| V3 | 红→绿过程改测试文件 | `git diff` 命中测试路径 | 阻断，退回 P6 |
| V4 | `verdict=pass` 但 `exit_code!=0` | schema 校验 | 阻断 |
| V5 | 截图缺失 | `manifest` 路径检查 | 阻断 P9 |
| V6 | 埋点事件未发出 | `events.jsonl` 比对 | 阻断 |
| V7 | 语言未识别 | `toolcheck.json` | 阻断 P6 |
| V8 | ego 不可用 | `toolcheck.json` | P9 降级，标 `na` |
| V9 | Agent 规则目录不可写 | init `test -w` | 跳过该 Agent，报告 |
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
| D8 | 角色名同步改：`roles/*.md` 内容与文件名、`board.md`、`README.md` | 统一语言。双名会让 Hook 与看板对不上 |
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
| W-005 | 调研 Codex hooks 与 Grok trust 机制 | 1 | — | 结论写回第 15.2 节 | done |
| W-006 | 补关口编号与 `P1..P10` 的映射 | 1 | — | `roles/*.md` 的关口号对上阶段 | todo |
| W-007 | 写 `.feature` 抽取脚本 | 2 | D11 | 从 `spec.md` 生成 `.feature` | todo |
| W-008 | 写 `init.sh` / `init.bat` | 2 | W-004、W-005 | 在空项目跑通 | todo |
| W-009 | 写 `init.md` 初始化任务清单 | 2 | W-008 | — | todo |
| W-010 | 写 hook 模板（sh / bat + 5 工具注册） | 2 | W-005 | 5 工具均能阻断 | todo |
| W-011 | 写语言规则模板 6 种 | 2 | — | python / java / js / ts / react / vue | todo |
| W-012 | 写 DSL 生成器（`.feature` → 测试代码） | 3 | W-007 | 一条用例生成可跑测试 | todo |
| W-013 | 看板实时推送 | 3 | — | 由 `board.log` 生成 `board.md` | todo |
| W-014 | `roles/*.md` 补齐知识库职责 | 2 | — | knowledge-manager 条目职责入角色文件 | todo |

---

## 23. 与现有文件的关系

| 现有文件 | 关系 |
|---|---|
| `SPEC-protocol.md` | 本规范引用其功能生命周期与文档结构。不重复表述 |
| `gherkin.md` | 本规范第 6 章引用其 AC 格式；第 10.4 节引用其测试 DSL 语法。不重复表述 |
| `roles/*.md` | 本规范第 3 章引用其角色定义与复核关系。角色名与缩写见 3.2 |
| `dev-team.md` | 本规范第 3 章的展开。组队、派工、复核隔离、收工流程 |
| `board.md` | 本规范第 19 章定义其数据源 |
| `.harness/kb/` | 本规范第 20 章定义其结构与复用规则 |
| `README.md` | 本规范定稿后同步进度 |
