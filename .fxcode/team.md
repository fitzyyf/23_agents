# F-004 团队登记

| 角色 | 会话标识 | 通道 | 职责 | 状态 |
|---|---|---|---|---|
| team-lead | 当前窗格 | rex | 组织、派工、验收；不写业务代码 | 活跃 |
| design-reviewer | dr-001 | rex 左窗格（旧窗格已失联） | P5 初审（需改，22 项）与改稿复审（需改，13 项未关闭） | 历史评审记录 |
| design-reviewer | dr-002 | 无有效会话（旧窗格失联） | P5 疑问与缺口收集；新卡按新工作秩序派工 | 历史记录 |
| 项目负责人 | 23.yyf | 人工 | 口径终审、P8 验收、提交发令 | P5 已确认放行 |

复核隔离：team-lead 不生成 P5 疑问清单。dr-002 与实现者（impl-001）不同会话。P5 初审与第三轮复审报告是历史记录，不作为新秩序下的放行依据。新报告路径为 `.fxcode/features/F-004-center-ui/review-design.md`。项目负责人逐项确认前不运行 `attest p5`。

## F-005 团队登记

| 角色 | 会话标识 | 通道 | 职责 | 状态 |
|---|---|---|---|---|
| team-lead | 当前窗格 | rex | 组织、派工、验收；不写业务代码 | 活跃 |
| system-architect | sa-003 | 当前窗格 | F-005 P3、P4 返工；UML 设计与模块设计 | 已交付 |
| backend-dev | impl-003 | 子代理 | F-005 P6 安装器实现 | 待派工 |
| unit-tester | ut-003 | 子代理 | F-005 P6 红测试 | 待派工 |
| design-reviewer | dr-003 | 子代理 | F-005 P5 独立评审，未参与 P3、P4 | 待派工 |
| code-reviewer | cr-003 | 子代理 | F-005 P7 独立复核 | 待派工 |
| e2e-dev | ed-003 | 子代理 | F-005 P8 E2E 场景、DSL、脚本 | 待派工 |
| e2e-tester | et-003 | 子代理 | F-005 P8 E2E 执行、报告、日志 | 待派工 |
| 项目负责人 | 23.yyf | 人工 | P5 疑问逐项确认、P10 签字 | 待确认 |

复核隔离：design-reviewer 与 P3、P4 设计者不同会话；code-reviewer 与实现者不同会话。复核者写报告，不写实现。

## F-006 团队登记

| 角色 | 会话标识 | 通道 | 职责 | 状态 |
|---|---|---|---|---|
| team-lead | 当前窗格 | rex | 组织、派工、验收；不写业务代码 | 活跃 |
| spec-owner | 当前窗格 | rex | F-006 P1、P2 需求与规格 | 活跃 |
| system-architect | 待派工 | 子代理 | F-006 P3、P4 模型与设计 | 待派工 |
| frontend-dev | 待派工 | 子代理 | F-006 P6 界面实现 | 待派工 |
| design-reviewer | 待派工 | 子代理 | F-006 P5 独立评审，未参与 P3、P4 | 待派工 |
| code-reviewer | 待派工 | 子代理 | F-006 P7 独立复核 | 待派工 |
| 项目负责人 | 23.yyf | 人工 | P5 疑问逐项确认、P10 签字 | 待确认 |

复核隔离：design-reviewer 与 system-architect 不同会话；code-reviewer 与 frontend-dev 不同会话。复核者写报告，不写实现。
