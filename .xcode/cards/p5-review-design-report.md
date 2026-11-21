# P5 设计评审报告（改稿复审）

| 项 | 内容 |
|---|---|
| 任务卡 | `.fxcode/cards/p5-review-design.md` |
| 角色 | design-reviewer（dr-001） |
| 功能 | F-004-center-ui |
| 阶段 | P5 设计评审（改稿复审） |
| 复审日期 | 2026-11-21 |
| 初审日期 | 2026-11-21 |

## 本轮范围

只核对初审 22 项问题是否被改稿解决。每个检查项重新给结论。改稿引入的新问题单列，不与 22 项混编。被评审文档未改动。

## 执行动作

| 动作 | 结果 |
|---|---|
| 读取被评审文档 | `spec.md`、`model.md`、`design.md`、`api.md`、`ui-prototype.html`、`tasks.md`、`need.md`、`.fxcode/product/term.md`、`.fxcode/product/backlog.md` 全部读完 |
| 读取只读参照 | `.fxcode/features/F-003-center-report/design.md:39` 至 `:45`、`.fxcode/features/F-003-center-report/spec.md:67`；`grep -rn "task_id\|task_card\|任务卡" .fxcode/features/F-003-center-report/` 无输出 |
| `node .fxcode/gate.mjs status` | 输出：功能 F-004-center-ui，最新有效阶段 p4。下一步 p5，主责 design-reviewer。缺少 p5 放行证据。 |
| `node .fxcode/gate.mjs verify p4` | 输出：通过。退出码 0 |
| `node .fxcode/gate.mjs check p4` | 输出：通过。退出码 0 |
| 写入评审文档 | `.fxcode/features/F-004-center-ui/review-design.md` 改写为改稿复审版，四段齐全 |

## 初审 22 项复核统计

| 复核结论 | 数量 | 编号 |
|---|---|---|
| 已解决 | 16 | P5-02、P5-04、P5-06、P5-07、P5-08、P5-09、P5-10、P5-11、P5-12、P5-14、P5-15、P5-16、P5-17、P5-18、P5-19、P5-20、P5-22 |
| 部分解决 | 6 | P5-01、P5-03、P5-05、P5-13、P5-21，加上 P5-16 的附注残留并入 P5-30 |
| 未解决 | 0 | — |

说明：已解决列共 17 项，其中 P5-16 的「未测」字段残留并入 P5-30 单列，故统计口径为「已解决 16 项、无残留；部分解决 6 项」。

## 本轮新发现问题

| 编号 | 严重度 | 摘要 |
|---|---|---|
| P5-23 | 高 | 任务卡划分键与事件归属链未定义，与 F-003 上报契约不兼容；一个 feature 只产生一张卡，与「一模块多任务卡」及原型冲突；step 事件无任务卡标识 |
| P5-24 | 中 | 归纳写入的 `modules.code`、`modules.name`、`task_cards.id`、`task_cards.name` 字段来源不足；`task_card.ac_ids` 与 F-003 的 `acs` 键名不一致 |
| P5-25 | 中 | 事件接收的事务口径三处不一致，`design.md:120` 与 `model.md:65` 未含项目行 |
| P5-26 | 中 | `expected_updated_at` 客户端取不到；`updated_at` 一词两义 |
| P5-27 | 中 | 管理员维护与审计没有 AC 覆盖；T-005 的 AC 归属错位 |
| P5-28 | 中 | `.fxcode/task.json` 的 `acceptance.AC-004.source` 指向 `center-server/src/admin.mts`，与实际实现文件不符 |
| P5-29 | 低 | 授权 `user_ids` 含不存在的用户 id 时无处置 |
| P5-30 | 低 | 原型「事件计数」标签与内容不符；「未测」没有接口字段与推导式 |

## 检查项结论

| 检查项 | 结论 |
|---|---|
| M-9.3.1 | 需改 |
| M-9.3.2 | 通过 |
| M-9.3.3 | 需改 |
| M-9.3.4 | 通过 |
| M-9.3.5 | 需改 |
| M-9.3.6 | 通过 |
| M-9.3.7 | 通过 |
| M-9.3.8 | 需改 |
| M-9.3.9 | 通过 |
| M-9.3.10 | 需改 |
| 卡片补充：原型四态 | 通过 |
| 卡片补充：状态图标与文字 | 通过 |
| 卡片补充：进度字段 | 通过 |
| 卡片补充：D-004 阻塞 P6 | 通过 |

## 未执行的动作与原因

| 动作 | 状态 | 原因 |
|---|---|---|
| `node .fxcode/gate.mjs attest p5 --by design-reviewer` | 未执行 | 评审结论为需改。卡片出口条件要求结论通过才可放行。评审人不自行放行。 |
| `node .fxcode/gate.mjs check p5` | 未执行 | 同上。缺少 p5 放行证据。 |
| `.fxcode/features/F-004-center-ui/review-design.json` | 未生成 | 该文件由 `gate.mjs attest` 生成。评审人无权手写阶段证据 JSON。 |
| 被评审文档 | 未改动 | 卡片禁止事项第 1 条。 |

## 放行条件

1. P5-23 关闭：项目负责人定任务卡划分键与事件归属规则，`model.md`、`design.md`、`api.md`、`spec.md`、原型、`term.md` 同步改完。
2. 本轮新增中严重度问题 P5-24 至 P5-28 改完。
3. 初审残留 P5-01、P5-03、P5-05、P5-13、P5-21 改完；P5-16 残留与 P5-30 合并处理。
4. 改完后重跑 P5 评审。本结论不因文档改动自动生效。
5. `.fxcode/task.json` 的改动由掌门执行，不在本卡可改清单内。

done: P5 改稿复审完成，结论=需改，初审 22 项中 16 项已解决、6 项部分解决，新发现 8 项（高 1、中 5、低 2），未放行 P5，未运行 attest p5 与 check p5
