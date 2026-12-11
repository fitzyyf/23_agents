# F-006 接口契约：任务详情

## GET /api/v1/projects/:project_id/tasks/:task_id/detail

### 请求方式

`GET /api/v1/projects/{project_id}/tasks/{task_id}/detail`。携带会话 Cookie。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Path | `project_id` | string | 是 | 无 | 已存在的项目 id；须与 `task_id` 前缀一致 |
| Path | `task_id` | string | 是 | 无 | 已存在的任务卡 id，格式 `<project_id>:<feature>:<ac_id>` |
| Cookie | `center_session` | string | 是 | 无 | 登录时签发的令牌 |

### 响应结果

```json
{
  "data": {
    "task_id": "fxcode-spec:F-003:AC-001",
    "name": "AC-001",
    "state": "passed",
    "progress": 100,
    "acs": [
      { "ac_id": "AC-001", "state": "passed", "last_time": "2026-11-22T09:30:20.000Z" }
    ],
    "agents": ["fd-001", "cr-001"],
    "events": [
      {
        "id": "0195…-uuid",
        "time": "2026-11-22T09:30:20.000Z",
        "operator": "fd-001",
        "type": "com.fxcode.spec.step",
        "ac_id": "AC-001",
        "verdict": "pass",
        "summary": "green"
      }
    ]
  }
}
```

| 字段 | 含义 |
|---|---|
| `state` / `progress` | 服务端计算，同 `/board` 口径；`progress` 无结论为 `null`，页面显示「—」 |
| `acs[]` | 该卡全部关联验收条件；`state` 为单 AC 最新结论口径；`last_time` 为最新结论事件时间，无结论为 `null` |
| `agents[]` | 事件 `operator` 去重；排除 `unknown`；按首次出现时间升序；派生字段，不落库 |
| `events[]` | 按 `time` 降序最多 200 条；`summary` 取 `payload.command`，无值取事件 `type`；派生字段，不落库 |

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 查询成功。无事件时 `agents`、`events` 为空数组 |
| 401 | 无有效会话 |
| 403 | 普通用户访问未授权项目 |
| 404 | 项目不存在；或任务卡不存在；或 `task_id` 前缀与 `project_id` 不一致（跨项目枚举，不区分原因） |
| 500 | 数据库读取失败 |
