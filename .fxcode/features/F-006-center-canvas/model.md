# F-006 数据模型设计

> 阶段：P3。责任角色：system-architect。

## 流程

```mermaid
flowchart LR
    A[前端请求 GET /projects/:id/board<br/>既有接口不变] --> T[任务目录树渲染]
    B[前端请求 GET /projects/:id/tasks/:task_id/detail<br/>新增接口] --> C[读取任务卡与事件]
    C --> D{派生}
    D --> D1[验收条件清单<br/>ac_id + 最新结论 + 时间]
    D --> D2[参与 Agent<br/>operator 去重排除 unknown]
    D --> D3[关联事情<br/>事件降序前 200 条]
    D1 & D2 & D3 --> E[JSON 详情响应]
    E --> F[任务画布 SVG 渲染]
    E --> G[任务卡详情面板]
```

输入：路径参数 `project_id`、`task_id`；会话 Cookie。数据全部来自既有表，无写入操作。

输出：`spec.md` 输入输出表定义的详情 JSON。结果可定位：AC-002（详情字段）、AC-003（鉴权）、AC-004（画布与详情的渲染输入）、AC-001 与 AC-005（树与四态使用既有 `/board`）。

无状态迁移：状态、进度沿用 F-004 规则 9–10 的既有计算，本功能不引入新状态、不迁移状态。

## 数据库表

无新表、无新列、无新索引。只读既有表：

| 表 | 用途 | 关联 AC |
|---|---|---|
| `task_cards` | 按 `task_id` 取卡名与所属模块 | AC-002、AC-003 |
| `task_ac` | 卡 ↔ 验收条件关联 | AC-002 |
| `events` | 按 `task_id` 读事件；`operator` 派生参与 Agent；`time` 排序取前 200 | AC-002、AC-004 |
| `projects`、`grants`、`modules` | 授权校验与模块名，沿用 F-004 既有逻辑 | AC-003 |

查询路径：`events` 已有索引 `idx_events_task_ac_time (task_id, ac_id, time)`，详情查询按 `task_id` 过滤后按 `time` 降序取 200，走既有索引，不新增。

无持久化变更的理由：参与 Agent 与关联事情均为事件的派生视图（Q-05 定案），落库会造成与事件表重复的真相来源。刷新即得最新派生结果。

## 领域模型

```text
TaskDetail ─ task_id: string          = <project_id>:<feature>:<ac_id>
          ├─ name: string             = AC 编号
          ├─ state: passed|active|rework|not_started
          ├─ progress: number|null    = null 当无结论
          ├─ acs: AcState[]           不变量：覆盖该卡全部关联 AC
          ├─ agents: string[]         不变量：无重复、无 unknown、升序
          └─ events: EventItem[]      不变量：≤200、按 time 降序

AcState   ─ ac_id: string
          ├─ state: 同上四态（单 AC 只取 pass/fail 最新结论）
          └─ last_time: RFC 3339 UTC | null

EventItem ─ id, time, operator, type, ac_id
          ├─ verdict: pass|fail|null
          └─ summary: string          = payload.command 或事件类型
```

数据只在内存中转换，无聚合事务。查询为单条只读 SELECT，无跨聚合写。

## 状态设计

不适用。本功能只读，无状态迁移。状态枚举沿用 F-004（`passed` / `active` / `rework` / `not_started`），其迁移由 F-003 上报事件驱动，不在本功能范围内变更。
