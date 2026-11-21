# F-004 接口契约

所有路径从 context-path 之后写起。状态码只写本接口确认后的取值。

## POST /api/v1/bootstrap/admin

### 请求方式

`POST /api/v1/bootstrap/admin`。`Content-Type: application/json`。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Body | `username` | string | 是 | 无 | 1–64 字符；去除首尾空白 |
| Body | `password` | string | 是 | 无 | 8–256 字符 |

### 响应结果

```json
{ "data": { "id": 1, "username": "admin", "role": "admin" } }
```

不返回口令、盐或哈希。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 201 | 用户表为空，首个管理员已创建 |
| 409 | 用户表已有账号 |
| 422 | 字段缺失或长度越界 |

## POST /api/v1/events

### 请求方式

`POST /api/v1/events`。`Content-Type: application/json`。`Authorization: Bearer <FXCODE_CENTER_TOKEN>`。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Header | `Authorization` | string | 是 | 无 | `Bearer ` 加非空令牌 |
| Body | 数组元素 | object[] | 是 | 无 | 长度 1–500 |
| Body | `[].specversion` | string | 是 | 无 | 等于 `1.0` |
| Body | `[].id` | string | 是 | 无 | UUID 文本 |
| Body | `[].type` | string | 是 | 无 | `com.fxcode.spec.task` / `.step` / `.status` |
| Body | `[].time` | string | 是 | 无 | RFC 3339 UTC |
| Body | `[].source` | string | 是 | 无 | `/fxcode/<project>` |
| Body | `[].device` | object | 是 | 无 | 字符串键值对 |
| Body | `[].operator` | string | 是 | 无 | 非空 |
| Body | `[].payload` | object | 是 | 无 | 只含 F-003 约定的键 |

### 响应结果

```json
{ "data": { "accepted": 2, "duplicates": 0 } }
```

`accepted`：本次新增事件数。`duplicates`：已存在的 `id` 数。两者均为服务端计算结果，不落库。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 202 | 至少一个事件被接受，或全部为重复 `id` |
| 401 | 上报令牌缺失或错误 |
| 422 | 数组为空、超过 500 条，或任一事件字段缺失或类型错误 |

## POST /api/v1/auth/login

### 请求方式

`POST /api/v1/auth/login`。`Content-Type: application/json`。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Body | `username` | string | 是 | 无 | 去除首尾空白后 1–64 字符 |
| Body | `password` | string | 是 | 无 | 8–256 字符 |

### 响应结果

```json
{ "data": { "username": "admin", "role": "admin" } }
```

成功时响应头含 `Set-Cookie: center_session=<token>; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`。`Secure` 由部署配置决定。响应体不含口令、盐或哈希。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 账号与口令正确 |
| 401 | 账号或口令错误；响应体固定为 `{ "error": "invalid_credentials" }` |
| 422 | 字段缺失或长度越界 |
| 429 | 账号连续失败 5 次，锁定 15 分钟 |

### 状态说明

账号不存在与口令错误使用同一个响应体。锁定时间不返回给客户端。

## POST /api/v1/auth/logout

### 请求方式

`POST /api/v1/auth/logout`。携带会话 Cookie。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Cookie | `center_session` | string | 是 | 无 | 登录时签发的令牌 |

### 响应结果

```json
{ "data": { "logged_out": true } }
```

响应头清除 Cookie：`Max-Age=0`。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 会话已失效 |
| 401 | 无有效会话 |

## GET /api/v1/projects

### 请求方式

`GET /api/v1/projects`。携带会话 Cookie。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Cookie | `center_session` | string | 是 | 无 | 登录时签发的令牌 |

### 响应结果

```json
{ "data": [{ "id": "fxcode-spec", "name": "fxcode-spec" }] }
```

管理员返回全部项目；普通用户只返回 `grants` 表中的项目。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 查询成功 |
| 401 | 无有效会话 |

## GET /api/v1/projects/:project_id/board

### 请求方式

`GET /api/v1/projects/{project_id}/board`。携带会话 Cookie。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Path | `project_id` | string | 是 | 无 | 已存在的项目 id |
| Cookie | `center_session` | string | 是 | 无 | 登录时签发的令牌 |
| Query | `view` | string | 否 | `canvas` | `canvas` / `list` |

### 响应结果

```json
{
  "data": {
    "project_id": "fxcode-spec",
    "board_time": "2026-11-21T10:02:11.000Z",
    "modules": [{
      "code": "F-003",
      "name": "F-003",
      "cards": [{
        "id": "fxcode-spec:F-003:AC-001",
        "name": "AC-001",
        "state": "passed",
        "progress": 100,
        "passed": 1,
        "rework": 0,
        "total": 1,
        "last_event_time": "2026-11-21T09:30:20.000Z"
      }]
    }]
  }
}
```

`state` 枚举：`passed` / `active` / `rework` / `not_started`。`progress` 为 `number | null`；无结论时为 `null`，页面显示「—」。`board_time` 与 `last_event_time` 为服务端计算值，不落库；`board_time` 与落库列 `projects.updated_at` 不同名。「未测」数量为 `total - passed - rework`，不新增字段。

`view` 只选择前端展示方式：`canvas` 为画布视图，`list` 为列表视图。两种视图返回同一份 JSON，不增删字段，不保存视图状态或画布视角。画布的平移、缩放与重置只在浏览器内生效。不提供流水线视图。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 查询成功。无任务卡时 `modules` 为空数组 |
| 401 | 无有效会话 |
| 403 | 普通用户访问未授权项目 |
| 404 | 项目不存在 |
| 500 | 数据库读取失败 |

## POST /api/v1/admin/users

### 请求方式

`POST /api/v1/admin/users`。携带管理员会话 Cookie。`Content-Type: application/json`。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Body | `username` | string | 是 | 无 | 1–64 字符；去除首尾空白 |
| Body | `password` | string | 是 | 无 | 8–256 字符 |
| Body | `role` | string | 是 | 无 | `admin` / `user` |

### 响应结果

```json
{ "data": { "id": 4, "username": "dev003", "role": "user" } }
```

不返回口令、盐或哈希。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 201 | 用户已创建 |
| 401 | 无有效会话 |
| 403 | 当前账号不是管理员 |
| 409 | `username` 已存在 |
| 422 | 字段缺失或长度越界 |

## PUT /api/v1/admin/projects/:project_id/grants

### 请求方式

`PUT /api/v1/admin/projects/{project_id}/grants`。携带管理员会话 Cookie。`Content-Type: application/json`。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Path | `project_id` | string | 是 | 无 | 已存在的项目 id |
| Body | `user_ids` | number[] | 是 | 无 | 用户 id 数组；可为空 |
| Body | `expected_updated_at` | string | 是 | 无 | RFC 3339 UTC；等于当前项目 `updated_at` |

### 响应结果

```json
{ "data": { "project_id": "fxcode-spec", "granted": 2 } }
```

`granted` 为服务端计算的授权人数，不落库。该操作替换该项目的全部授权。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 授权已更新，审计已写入 |
| 401 | 无有效会话 |
| 403 | 当前账号不是管理员 |
| 404 | 项目不存在 |
| 409 | `expected_updated_at` 与当前 `updated_at` 不一致 |
| 422 | `user_ids` 不是数组、含非整数、含不存在的用户，或 `expected_updated_at` 未传 |

### 授权范围

该操作替换该项目全部授权，包括已有授权用户。

## GET /api/v1/admin/users

### 请求方式

`GET /api/v1/admin/users`。携带管理员会话 Cookie。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Cookie | `center_session` | string | 是 | 无 | 登录时签发的令牌 |

### 响应结果

```json
{ "data": [{ "id": 1, "username": "admin", "role": "admin" }] }
```

不返回口令、盐或哈希。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 查询成功 |
| 401 | 无有效会话 |
| 403 | 当前账号不是管理员 |

## GET /api/v1/admin/projects/:project_id/grants

### 请求方式

`GET /api/v1/admin/projects/{project_id}/grants`。携带管理员会话 Cookie。

### 请求参数

| 位置 | 参数 | 类型 | 必填 | 默认 | 范围 |
|---|---|---|---|---|---|
| Path | `project_id` | string | 是 | 无 | 已存在的项目 id |
| Cookie | `center_session` | string | 是 | 无 | 登录时签发的令牌 |

### 响应结果

```json
{ "data": { "project_id": "fxcode-spec", "user_ids": [1, 2], "updated_at": "2026-11-21T10:02:11.000Z" } }
```

`updated_at` 是该项目落库时间，作为 `PUT /api/v1/admin/projects/:project_id/grants` 的 `expected_updated_at` 取值来源。

### 状态码

| 状态码 | 触发条件 |
|---|---|
| 200 | 查询成功 |
| 401 | 无有效会话 |
| 403 | 当前账号不是管理员 |
| 404 | 项目不存在 |
