# 多 Agent 组队规范

> 状态：正式 · 版本：v1.0 · 日期：2026-10-07
> 性质：强制规范。`SPEC-STANDARD.md` 第 3 章的展开。
> 依据：`SPEC-STANDARD.md`（角色、阶段、Hook、证据）；`roles/*.md`（角色身份）。

---

## 1. 目的

定义本次开发由哪些角色参与、谁做实现、谁做复核、谁写看板。

角色身份写在 `roles/*.md`。本文件定义组队与协作规则。

---

## 2. 角色与缩写

角色名、缩写、会话名以 `SPEC-STANDARD.md` 第 3.2 节为准。此处只列会话前缀。

| 角色 | 缩写 | 会话名前缀 | 身份文件 |
|---|---|---|---|
| team-lead | TL | `tl` | `roles/team-lead.md` |
| spec-owner | SO | `so` | `roles/spec-owner.md` |
| domain-expert | DE | `de` | `roles/domain-expert.md` |
| system-architect | SA | `sa` | `roles/system-architect.md` |
| backend-dev | BD | `bd` | `roles/backend-dev.md` |
| frontend-dev | FD | `fd` | `roles/frontend-dev.md` |
| e2e-dev | ED | `ed` | `roles/e2e-dev.md` |
| unit-tester | UT | `ut` | `roles/unit-tester.md` |
| e2e-tester | ET | `et` | `roles/e2e-tester.md` |
| code-reviewer | CR | `cr` | `roles/code-reviewer.md` |
| design-reviewer | DR | `dr` | `roles/design-reviewer.md` |
| acceptance-tester | AT | `at` | `roles/acceptance-tester.md` |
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
tmux session: sa-001   ← 一个正在运行的 system-architect
```

| # | 规则 | 等级 |
|---|---|---|
| M-3.1 | 禁止用会话数量推断角色数量 | MUST |
| M-3.2 | 一个角色可有多个会话（如两个 backend-dev） | MAY |
| M-3.3 | 一个会话只承担一个角色的职责 | MUST |
| M-3.4 | 角色无会话时，其阶段暂停，不跳过 | MUST |

会话生命周期：

| 事件 | 动作 |
|---|---|
| 开工 | 创建会话，写 `board.log` 事件 `dispatch` |
| 收工 | 会话内跑阶段校验，写证据，写 `board.log` 事件 `done` |
| 阻塞 | 写 `board.log` 事件 `blocked`，上报 team-lead |
| 空闲 | 保留会话，不销毁。等待下一次派工 |

---

## 4. 派工规则

team-lead 是唯一派工者。派工不写死。按三个输入决定：

| 输入 | 来源 |
|---|---|
| 工程缺口 | 扫描 `.harness/evidence/`，找出无 `verdict=pass` 的阶段 |
| 能力匹配 | `roles/*.md` 的职责与输入输出 |
| 会话现状 | tmux 会话清单 |

派工决策表：

| 缺口 | 派给 | 输入 | 产出 |
|---|---|---|---|
| need.md 缺失 | spec-owner | PRD、业务口径 | `need.md` |
| AC 不可判定 | spec-owner | `need.md` | `spec.md` |
| model.md 不完整 | system-architect | `spec.md` | `model.md` |
| 设计缺失 | system-architect | `model.md` | `design.md`、`api.md` |
| 实现缺失 | backend-dev / frontend-dev | `design.md` | 代码 |
| 测试缺失 | unit-tester / e2e-dev | `spec.md`、`design.md` | 测试 |
| 评审缺失 | code-reviewer | 代码、测试 | `review-code.md` |
| 设计评审缺失 | design-reviewer | 设计、实现 | `review-design.md` |
| 验收缺失 | acceptance-tester | P7 证据 | 验收报告 |
| 知识未沉淀 | knowledge-manager | 各阶段失败项 | `index.jsonl` 条目 |

| # | 规则 | 等级 |
|---|---|---|
| M-4.1 | 派工前必须扫描证据，确定缺口。不许按固定顺序派工 | MUST |
| M-4.2 | 派工必须写明阶段、AC 编号、产出路径、出口条件 | MUST |
| M-4.3 | 实现者与复核者必须是不同会话 | MUST |
| M-4.4 | 缺口未闭环时不许派下一阶段 | MUST |
| M-4.5 | 每次派工写 `board.log` | MUST |

---

## 5. 复核隔离矩阵

| 产出物 | 实现者 | 复核者 |
|---|---|---|
| `need.md` | spec-owner | domain-expert、system-architect |
| `spec.md` | spec-owner | domain-expert、e2e-tester（可测性） |
| `model.md` | system-architect | domain-expert（业务口径） |
| `design.md`、`api.md` | system-architect | backend-dev、frontend-dev（可实现性） |
| 后端代码 | backend-dev | code-reviewer |
| 前端代码 | frontend-dev | code-reviewer |
| 单元测试 | unit-tester | code-reviewer、backend-dev / frontend-dev |
| e2e 脚本 | e2e-dev | e2e-tester |
| 接口测试脚本 | e2e-dev | acceptance-tester |
| `review-design.md` | design-reviewer | system-architect（设计侧）、domain-expert（业务侧） |
| 验收报告 | acceptance-tester | spec-owner |
| 知识库条目 | knowledge-manager | system-architect（技术）、spec-owner（业务） |

| # | 规则 | 等级 |
|---|---|---|
| M-5.1 | 矩阵中每行实现者 ≠ 复核者 | MUST |
| M-5.2 | 每件产出物至少一个复核者 | MUST |
| M-5.3 | 复核结论写入产出物或 `review-*.md` | MUST |
| M-5.4 | 复核者缺席时，阶段暂停。不许自审放行 | MUST |
| M-5.5 | 评审与验收 Agent 必须独立复跑校验。不得只读实现者的证据 | MUST |
| M-5.6 | 评审与验收 Agent 不得参与被评审对象的产出 | MUST |

---

## 6. 最少配置

| 场景 | 角色 |
|---|---|
| 单人小功能 | TL、SO、SA、BD、CR、ET |
| 有界面功能 | 上述 + FD、DR、AT |
| 纯后端功能 | TL、SO、SA、BD、CR、UT、ET |
| 有知识沉淀需求 | 上述 + KM |

| # | 规则 | 等级 |
|---|---|---|
| M-6.1 | 最少配置必须满足复核隔离矩阵 | MUST |
| M-6.2 | TL 不可同时承担任何产出角色 | MUST |

---

## 7. 待裁决上报

| 情形 | 上报对象 | 处置 |
|---|---|---|
| 技术方案冲突 | system-architect | 裁决，写 `decisions.md` |
| 业务口径冲突 | domain-expert | 裁决，写 `decisions.md` |
| 设计 vs 实现冲突 | system-architect | 裁决，写 `review-design.md` |
| 跨功能影响 | team-lead | 升级给人（23.yyf） |
| 规范本身有歧义 | team-lead | 升级给人，不许自行解释 |

| # | 规则 | 等级 |
|---|---|---|
| M-7.1 | 裁决必须有裁决人与结论 | MUST |
| M-7.2 | 「接受并记录」的裁决写入 `decisions.md` 并登记知识库 | MUST |
| M-7.3 | 规范歧义不许由 Agent 自行解释 | MUST |

---

## 8. 收工流程

Agent 声明完成时，按顺序执行：

| 步 | 动作 | 产出 |
|---|---|---|
| 1 | 读当前阶段的四段规范 | — |
| 2 | 跑该阶段 Hook 校验 | 证据 JSON |
| 3 | 检索知识库，写入 `kb_refs` | 证据字段 |
| 4 | 写 `board.log` 事件 `done` | 看板日志 |
| 5 | 将证据交 team-lead | 交接记录 |

| # | 规则 | 等级 |
|---|---|---|
| M-8.1 | 无证据不许收工 | MUST |
| M-8.2 | 证据 `verdict` 不为 `pass` 时，阶段不闭环 | MUST |
| M-8.3 | 失败项的根因写入知识库后才算收工 | MUST |

---

## 9. 看板与知识库责任

| 角色 | 看板职责 | 知识库职责 |
|---|---|---|
| team-lead | 写 `board.log`。维护 `board.md` | 无 |
| 各产出角色 | 收工时写 `board.log` | 失败项写条目 |
| knowledge-manager | 汇总未闭环项 | 审核条目、生成 WIKI、计量 `refs` |

---

## 10. 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-10.1 | 禁止无会话的角色产出物进入阶段 | MUST |
| M-10.2 | 禁止未在 `team.md` 登记的角色参与 | MUST |
| M-10.3 | 禁止一个会话兼任两个角色 | MUST |
| M-10.4 | 禁止 team-lead 写代码或写测试 | MUST |
| M-10.5 | 禁止复核者与实现者同会话 | MUST |
| M-10.6 | 禁止 Agent 自行裁决规范歧义 | MUST |