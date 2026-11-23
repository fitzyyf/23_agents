# 需求接入规范（INTAKE）

> 把 PRD、原型或功能需求描述转成 P1 可校验的输入。INTAKE 不在环上，不写阶段证据。出口是 `need.md` 草稿，由 P1 关闭疑点后运行 `check p1`。

## 0. 结论

| 项 | 规则 |
|---|---|
| 入口 | 成员给出 PRD、原型、需求描述中的任意一项 |
| 主责 | spec-owner。原型由 frontend-dev 盘点。疑点涉及业务口径时，domain-expert 提供口径与业务证据 |
| 出口 | 原件留存 + 来源映射 + 需求池条目 + 每个功能一份 `need.md` 草稿 |
| 不做 | 不写 AC 实现、不写方案、不编造 PRD 没有的功能 |

```mermaid
flowchart LR
  IN[PRD / 原型 / 描述] --> M{输入模式}
  M -->|A PRD| A1[原件留存<br/>prd.md 规整]
  M -->|B 描述| B1[描述原文留存<br/>反向提问]
  M -->|C 变更| C1[新旧版本比对]
  A1 --> S[来源映射<br/>source-map.md]
  B1 --> S
  C1 --> S
  S --> BL[需求池拆功能<br/>backlog.md]
  BL --> N[need.md 草稿<br/>疑点带选项与推荐]
  UI[原型] --> PM[原型盘点<br/>prototype-map.md]
  PM --> N
  N --> Q[成员逐项定疑点]
  Q --> P1[P1 check p1]
```

## 1. 输入模式

| 模式 | 判定 | 原件保存 | 主要风险 |
|---|---|---|---|
| A PRD | 成员给出 PRD 文件或链接 | `.fxcode/product/sources/<日期>-<名称>.<后缀>` | PRD 篇幅大，段落漏映射 |
| B 描述 | 只有一句或几段口述 | `.fxcode/product/sources/<日期>-口述.md`，原文照录 | 口径缺口多，易用假设代替确认 |
| C 变更 | 已有 PRD，成员给出新版本或补充说明 | 新版本另存，旧版本保留 | 影响面漏判，旧证据静默失效 |

A 与 B 可混用：PRD 为主，描述为补充。描述与 PRD 冲突时记争议，不静默取其一。

## 2. 必须产出

| 产物 | 路径 | 责任 | 判定 |
|---|---|---|---|
| 原件 | `.fxcode/product/sources/` | spec-owner | 原样保存。只读 |
| 规整 PRD | `.fxcode/product/prd.md` | spec-owner | 按原件章节转 Markdown。只改格式，不改语义 |
| 来源映射 | `.fxcode/product/source-map.md` | spec-owner | 原件每个需求段落都有去向 |
| 术语候选 | `.fxcode/product/term.md` | spec-owner | 新词入表，来源写段落编号 |
| 需求池 | `.fxcode/product/backlog.md` | spec-owner | 每个功能一行，状态「接入」 |
| 原型盘点 | `.fxcode/features/<feature>/prototype-map.md` | frontend-dev | 有原型时必填 |
| 原型原件 | `.fxcode/features/<feature>/prototype/` | frontend-dev | 截图、导出页或链接清单 |
| 需求草稿 | `.fxcode/features/<feature>/need.md` | spec-owner | 七段齐全。疑点可未关闭 |

## 3. 模式 A：PRD

| 步 | 动作 | 产出 |
|---|---|---|
| A1 | 保存原件。docx、pdf 先转 Markdown 写入 `prd.md`。按原件章节给段落编号 `PRD-§3.2` | `sources/`、`prd.md` |
| A2 | 逐段分类：功能需求 / 业务规则 / 数据 / 非功能 / 界面 / 背景 / 未定 | `source-map.md` 分类列 |
| A3 | 按「一个可独立交付的用户价值」拆功能。依赖先行的排前 | `backlog.md` |
| A4 | 每段标去向：功能编号、非目标、不纳入（写理由）、待定 | `source-map.md` 去向列 |
| A5 | 每个功能写 `need.md` 草稿。每句事实引用段落编号 | `need.md` |
| A6 | PRD 内部矛盾、缺口、推断写入对应功能的疑点 | `need.md` 疑点段 |

## 4. 模式 B：需求描述

| 步 | 动作 | 产出 |
|---|---|---|
| B1 | 原文照录到 `sources/<日期>-口述.md`。写明时间和提供人 | 原件 |
| B2 | 用 5W2H 列缺口：谁用、做什么、为什么、在哪、何时、怎么判定、量级 | 缺口清单 |
| B3 | 每个缺口写成疑点。给 2–3 个选项、一个推荐和理由 | `need.md` 疑点段 |
| B4 | 一次问一轮，按影响排序，最多 10 项。成员可回「按推荐」 | 成员回复 |
| B5 | 回复写回疑点，来源写「成员确认，日期」 | 已定疑点 |
| B6 | 描述只够一个功能时直接建一个功能。超过时按 A3 拆分 | `backlog.md` |

B 模式规则：

| # | 规则 | 等级 |
|---|---|---|
| M-I.4.1 | 推荐答案未经成员确认，状态只能是「待定」 | MUST |
| M-I.4.2 | 成员回「按推荐」时，逐条写回并标确认日期 | MUST |
| M-I.4.3 | 推断出的功能只进疑点，不进范围 | MUST |

## 5. 模式 C：变更

| 步 | 动作 |
|---|---|
| C1 | 新版本另存。按段落编号比对新旧版本，列新增、修改、删除 |
| C2 | 用 `source-map.md` 找出受影响的功能和 AC |
| C3 | 按 CONTRACT 第 1.7 节判定：调整当前任务，或新功能进需求池 |
| C4 | 受影响功能从最早受影响阶段返工。已签发的 P5、P8 结论按第 4.7 节重签 |

## 6. 原型盘点

原型可以是截图、导出 HTML、Figma 或墨刀链接。盘点在 INTAKE 完成。`ui-prototype.html` 仍在 P4 产出。

| 步 | 动作 | 产出 |
|---|---|---|
| U1 | 原件放入 `prototype/`。链接写清单，不下载需授权的内容 | 原件 |
| U2 | 每页登记：页名、建议路由、入口、对应 PRD 段落 | `prototype-map.md` 页面表 |
| U3 | 每页核四态：加载 / 空 / 失败 / 无权限。缺的写疑点 | 四态表 |
| U4 | 抽字段：标签、必填、校验、错误文案。新词入术语候选 | 字段表 |
| U5 | 比对 PRD 与原型。冲突写争议点，不自行取舍 | 冲突表 |

去向：

| 盘点内容 | 进入 |
|---|---|
| 页面、字段、四态、操作 | P2 `spec.md` 的界面约束段 |
| 缺失四态 | P1 疑点，P4 原型补齐 |
| 原型与 PRD 冲突 | P1 疑点或 P5 争议点 |
| 页面结构 | P4 `ui-prototype.html` 的起点 |

## 7. 后续阶段怎样用接入产物

| 阶段 | 读取 | 补充什么 |
|---|---|---|
| P1 | `need.md` 草稿、`source-map.md` | 关闭疑点。每个疑点写结论和来源 |
| P2 | `need.md`、PRD 业务规则段、`prototype-map.md` | AC 的 Given/When/Then。界面约束四要素 |
| P3 | PRD 数据段、字段表 | 实体、字段、状态机 |
| P4 | PRD 非功能段、`prototype-map.md` | 设计、接口、`ui-prototype.html`、`tasks.md` |
| P7 | `source-map.md` | 核对每个纳入段落都有 AC 验收 |

追溯链：

```text
PRD-§3.2 → F-002 → need.md 范围第 2 条 → AC-004 → T-006 → 测试 AC-004 → P7 验收
```

## 8. task.json 定稿时机

`gate.mjs` 构造任务时要求 `acceptance` 至少一条。每个阶段证据都记录 `task.json` 摘要。P2 之后再改 `task.json`，前序证据会失效。

| 时点 | 做法 |
|---|---|
| P1 前 | 从示例复制 `task.json`。`acceptance` 先放一条占位 AC，`source`、`tests` 写计划路径 |
| P2 后 | 按 `spec.md` 补全 AC 编号。从 `check p1` 依次重跑到 `check p2` |
| P4 后 | 按 `tasks.md` 填 `source`、`tests`、`checks`，定稿。从 `check p1` 依次重跑到 `check p4` |
| P5 后 | 不再修改。确需修改时按返工处理，重新完成 P5 |

## 9. 禁令

| # | 禁令 | 等级 |
|---|---|---|
| M-I.9.1 | 禁止修改 `sources/` 原件 | MUST |
| M-I.9.2 | 禁止 `prd.md` 改写原件语义 | MUST |
| M-I.9.3 | 禁止原件需求段落无去向 | MUST |
| M-I.9.4 | 禁止把推断写进范围。推断只进疑点 | MUST |
| M-I.9.5 | 禁止一个 `need.md` 跨多个功能增量 | MUST |
| M-I.9.6 | 禁止接入阶段写 AC、方案或代码 | MUST |
| M-I.9.7 | 禁止原型与 PRD 冲突时静默取一方 | MUST |

## 10. 闭环条件

| 环节 | 条件 |
|---|---|
| P | 成员给出 PRD、原型或描述 |
| D | 第 2 节产物落盘 |
| C | spec-owner 自查：`source-map.md` 无无去向段落；每份 `need.md` 七段齐全；原型四态缺口已登记。疑点由御零使逐项确认 |
| A | spec-owner 交 team-lead。需求池取第一个功能进入 P1 |
