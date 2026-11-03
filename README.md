# 23_agent — 智能体团队机制（第一步）

## 定位

这是一套**可复用的多智能体协作机制**，不是某个项目的专属配置。

- **机制本体**在 `23_agent/`：角色定义格式、全局规范（Gherkin）、主 orchestrator 逻辑
- **项目配置**随项目变：角色 `.md` 文件内容（职责细节按项目调整）

复用其他项目时：**机制本体不动，只改角色文件内容 + model 绑定**。

## 结构

```
23_agents/
├── README.md                    # 本机制说明（你在读的文件）
├── SPEC.md                      # 协议入口。只有指向
├── SPEC-protocol.md             # 理念层。为什么规格驱动 + 原则 + DDD
├── SPEC-STANDARD.md             # 规范层。唯一规则源（阶段 P1–P9 / Hook / 证据 / 产物）
├── dev-team.md                  # 组织层。组队 / 派工 / 复核隔离 / 收工
├── gherkin.md                   # AC 与场景的 Gherkin 格式规范
├── roles/                       # 角色身份文件（每个角色一个 .md）
│   ├── team-lead.md
│   ├── spec-owner.md
│   ├── domain-expert.md
│   ├── system-architect.md
│   ├── backend-dev.md / frontend-dev.md
│   ├── unit-tester.md / e2e-dev.md / e2e-tester.md
│   ├── code-reviewer.md / design-reviewer.md
│   ├── acceptance-tester.md / knowledge-manager.md
├── templates/
│   └── agent-template.md        # 角色身份文件模板
├── orchestrator/
│   └── main.sh                  # 主 orchestrator（交付负责人）
└── board.md                     # 看板（功能进度 / 角色状态 / 阻塞 / 待裁决）
```

## 文件分层

每个文件只藏一个决策。

| 文件 | 只写 | 不写 |
|---|---|---|
| `SPEC.md` | 指向 | 任何规则 |
| `SPEC-protocol.md` | 为什么、原则 | 可判定规则、路径清单 |
| `SPEC-STANDARD.md` | 阶段、Hook、证据、产物、判分 | 理念论证 |
| `dev-team.md` | 组队、派工、复核隔离 | 阶段规则 |

## 核心原则

1. **Agent 是固定枚举**：角色写在 `roles/*.md`，可穷举，格式通用。
2. **启用 = 主 agent 自主决策**：不靠配置文件写死「应该启动谁」。主 agent 根据「工程缺口 + tmux 现有会话 + agent 能力」决定。
3. **tmux 只反映运行实例**：`roles/*.md` 定义「有哪些 Agent 可用」，tmux 扫描看「哪些实例在跑、在忙什么」，不是用来数 Agent 数量。
4. **Agent 自我定位**：Agent 被启动后读自己的 `.md` 文件，知道「我是谁、我管哪个工程」。
5. **复核隔离**：实现者 ≠ 复核者；技术主管不复核自己派工的任务。
6. **Gherkin 全局规范**：AC 与测试场景统一用 Gherkin（见 `gherkin.md`）；源头在 spec.md 的 AC，测试侧只翻译不自创。

## 角色文件结构出处

角色身份文件的结构（定位/目标/输入 Watches/输出 Artifacts/行动/工作秩序 PDCA/验证机制/失败模式/复核关系）参考：

- MetaGPT 角色定义（profile/goal/constraints/actions/watches，arXiv:2308.00352）
- ChatDev 角色配置与评审终止条件（arXiv:2307.07924）

引用仅作溯源；角色行为由文件内章节定义，与引用无关。

## 进度

已完成：
- [x] 目录结构
- [x] 11 个角色身份文件（角色名 / 缩写 / 会话名已统一）
- [x] `SPEC-STANDARD.md`：唯一规则源（INIT / TEAM / P1–P9 / Hook / 证据 / 知识库）
- [x] `dev-team.md`：组队 / 派工 / 复核隔离 / 收工
- [x] `SPEC.md` 入口；`SPEC-protocol.md` 拆为理念层

待做（见 `SPEC-STANDARD.md` 第 21.2 节，按优先级）：
- [ ] W-004 调研 ego 命令集与截图能力（P0）
- [ ] W-005 调研 Codex hooks 与 Grok trust（P0）
- [ ] W-006 关口编号与 `P1..P9` 的映射（P0）
- [ ] W-007 `.feature` 抽取脚本（P1）
- [ ] W-008 `init.sh` / `init.bat`；W-009 `init.md`（P1）
- [ ] W-010 hook 模板；W-011 语言规则模板（P1）
- [ ] W-012 DSL 生成器（P2）；W-013 看板实时推送（P2）
