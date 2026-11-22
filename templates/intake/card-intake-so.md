# 卡：INTAKE-F-ALL-SO　PRD 接入

**结论：把 `<原件路径>` 转成来源映射、需求池和每个功能的 `need.md` 草稿。不写 AC、方案和代码。**

## 角色定义

spec-owner。身份见 `.fxcode/roles/spec-owner.md`。规则见 `.fxcode/intake.md`。

## 任务描述（5W2H）

| 项 | 内容 |
|---|---|
| What | 按 `intake.md` 第 3 节（模式 A）或第 4 节（模式 B）执行 |
| Who | spec-owner 执行；domain-expert 复核覆盖；御零使定疑点 |
| When | INTAKE。P1 之前 |
| Where | 只写下表「可写」文件 |
| Why | P1 需要可追溯的需求输入。原件段落不得遗漏 |
| How | 逐段分类、标去向、拆功能、写草稿、列疑点 |
| How much | 原件全部需求段落。疑点每轮最多 10 项 |

## 范围（MECE）

| 类 | 文件 |
|---|---|
| 只读 | `.fxcode/product/sources/**`、原型原件、`.fxcode/CONTRACT.md`、`.fxcode/intake.md` |
| 可写 | `.fxcode/product/prd.md`、`source-map.md`、`term.md`、`backlog.md`、`.fxcode/features/*/need.md` |
| 禁止 | 源码、测试、`.fxcode/evidence/**`、`task.json`、`spec.md` 及之后的阶段产物 |

## 真实要求与不变量

- 原件每个需求段落都有去向。
- `need.md` 每句事实可追溯到段落编号或成员确认。
- 推断只进疑点。

## 判定标准（演绎）

- 大前提：`intake.md` M-I.9.3 要求原件需求段落无遗漏。
- 小前提：本 PRD 共 <N> 个需求段落。
- 结论：`source-map.md` 覆盖核对表「无去向」为 0。

## 执行（OODA）

1. 观察：读原件、原型、现有 `backlog.md` 与 `term.md`。
2. 判断：逐段分类，识别功能边界与依赖。
3. 决策：拆功能并排序；列疑点，给选项和推荐。
4. 行动：写可写文件；写报告。

## 报告

写 `.fxcode/cards/INTAKE-F-ALL-SO-report.md`：功能清单、段落覆盖数、疑点数（按功能）、需要御零使先定的 10 项。末行 `done: …` 或 `blocked: …`。
