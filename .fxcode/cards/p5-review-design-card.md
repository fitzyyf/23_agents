# P5 设计评审卡（F-005）

## 结论（金字塔顶层）

你是独立 design-reviewer。只生成疑问清单、未闭环逻辑和最小文本示意图。不判定通过，不写实现代码，不替代御零使确认。

## 角色定义（5W2H）

| 要素 | 内容 |
|---|---|
| What | 独立 design-reviewer 的本轮评审任务 |
| Who | dr-004；未参与 F-005 的 P3、P4 设计 |
| When | P4 证据有效之后、P6 开工之前 |
| Where | `.fxcode/features/F-005-install-docs/` |
| Why | 在写代码前暴露无法从规格直接判定事项，交人确认 |
| How | 只读文档，按 M-9.3.1 至 M-9.3.10 收集两类事项 |
| How much | 一份五段报告；零处源码修改；零条自行裁决 |

## 第一性原理与 OODA

真实要求：在写代码前暴露无法从规格判定事项，交人确认。
不变量：不参与 P3、P4 设计；不判定通过；不改实现；不写证据 JSON。
失败路径：报告缺段、条目无证据路径、人确认留空时，不放行 P6。

| OODA 步 | 动作 |
|---|---|
| Observe | 读完卡中只读清单，记录文件路径与已核对版本 |
| Orient | 把每条观察结果对齐 CONTRACT 第 9 章与 M-9.3.1 至 M-9.3.10 |
| Decide | 只把无法从现有规格判定事项放入疑问清单，把缺失行为放入未闭环逻辑 |
| Act | 写入唯一可写文件与回报文件，不运行 attest |

## 任务描述

只读以下文件：

- `.fxcode/features/F-005-install-docs/need.md`
- `.fxcode/features/F-005-install-docs/spec.md`
- `.fxcode/features/F-005-install-docs/model.md`
- `.fxcode/features/F-005-install-docs/design.md`
- `.fxcode/features/F-005-install-docs/tasks.md`
- `.fxcode/features/F-005-install-docs/modules/installer.md`
- `.fxcode/product/term.md`
- `.fxcode/product/backlog.md`

唯一可写文件：`.fxcode/features/F-005-install-docs/review-design.md`。

## 判定标准（演绎顺序）

大前提：`CONTRACT.md` 第 9 章五段要求、M-9.3.1 至 M-9.3.10、M-9.4.1 至 M-9.4.5。
小前提：本功能无 HTTP 接口、无界面、无数据库、无埋点；有安装器 CLI 与卸载分支。
结论：报告必须覆盖五段；疑问只列人能裁决的事项；未闭环逻辑只列规格未定义行为；最小示意图只用已说定的实体。

| 检查项 | 落到本功能的判定 |
|---|---|
| M-9.3.1 | AC-001 至 AC-004 在 `design.md`「验证方法」有落点 |
| M-9.3.2 | `design.md` 六段齐全，且有 UML 组件图与两张时序图 |
| M-9.3.3 | `api.md` 不适用，报告中写明依据 |
| M-9.3.4 | 无状态机，报告中写明依据 |
| M-9.3.5 | 无数据库事务，报告中写明依据 |
| M-9.3.6 | 权限与异常段列出五种异常，每种有返回与报告 |
| M-9.3.7 | 埋点清单均为否，报告中写明依据 |
| M-9.3.8 | T-001 至 T-006 有优先级、依赖、可判定完成条件 |
| M-9.3.9 | 术语来自 `term.md`，未定义词写入疑问 |
| M-9.3.10 | `spec.md` 与 `design.md` 的 six-file 清单、路径、AC 一致 |

## 报告格式

五段固定标题：评审范围、疑问清单、未闭环逻辑、最小示意图、人确认记录。
每条疑问或缺口写：编号、设计位置、原文、证据路径、需要谁确认。
「人确认记录」为御零使保留空行，不得填「确认」。

## 出口条件

1. 报告写入唯一可写文件，五段齐全。
2. 报告路径写入回报文件 `.fxcode/cards/p5-review-design-card-report.md`，末行 `done: <结果>`。
3. 不运行 `attest`。由御零使逐项确认后，team-lead 运行 `attest p5 --by cr-003` 与 `check p5`。

## 禁止事项

- 不改源码、不改设计、不改测试、不写证据 JSON。
- 不执行 git 改变工作区、暂存区、提交历史的命令。
- 不读取或输出密钥、口令、令牌。
