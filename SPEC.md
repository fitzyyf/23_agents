# SPEC — 本仓库的协议入口

> 本文件只有指向。规则不写在这里。

## 读什么

| 文件 | 内容 | 何时读 |
|---|---|---|
| `spec/SPEC-protocol.md` | 为什么规格驱动。原则与 DDD 战术模式 | 第一次接触本体系 |
| `spec/SPEC-STANDARD.md` | 唯一规则源。阶段 P1–P10、Hook、证据、产物、判决 | 每次开工 |
| `spec/dev-team.md` | 组队、派工、复核隔离、收工流程 | 组队与派工时 |
| `spec/intake.md` | PRD、原型、需求清单、需求描述接入为 `need.md` 草稿 | 成员给出 PRD、原型、清单或描述时 |
| `spec/gherkin.md` | AC 与场景的 Gherkin 格式 | 写 AC 或测试场景时 |
| `templates/issue.md` | 四段问题记录模板 | 发现缺口或需要裁决时 |

## 项目入口

1. [安装到项目](README.md#1-接入项目)。安装规则见 [规范第 2 章](spec/SPEC-STANDARD.md#2-初始化-harnessinit)。
2. 安装后，成员自然说明目标。总管 从 `.fxcode/START.md` 进入，按 [规范第 1.7 节](spec/SPEC-STANDARD.md#17-意图判定)判断意图。
3. 需要开发时，按 [规范第 4 章](spec/SPEC-STANDARD.md#4-开发流程循环)进入对应阶段。读取当前功能规格、相关模块设计和测试。

## 三条不可违

| # | 规则 |
|---|---|
| 1 | 无证据，不算完成。证据由脚本写入，Agent 无权写 |
| 2 | 没有规格不写代码。行为不在规格中视为未约定 |
| 3 | 实现者 ≠ 复核者。冲突显式裁决，不静默改一方 |
