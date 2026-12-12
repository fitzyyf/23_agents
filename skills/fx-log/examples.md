# 日志规范示例

示例只说明结构。项目按自己的服务名、事件名和字段字典调整。

## 正例

### 应用日志

```json
{"timestamp":"2026-12-12T08:30:00.123Z","severity":"INFO","event":"order.created","message":"Order created","service.name":"order-service","service.version":"1.8.3","deployment.environment":"production","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"00f067aa0ba902b7","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","order.id":"ORD-2026-00123","tenant.id":"tenant_456","duration_ms":42}
```

要点：

- 一行一条 JSON。
- `message` 固定，不拼接订单号。
- 订单号和租户使用独立字段。
- 时间使用 UTC。

### 错误日志

```json
{"timestamp":"2026-12-12T08:31:10.456Z","severity":"ERROR","event":"payment.failed","message":"Payment authorization failed","service.name":"payment-service","service.version":"1.8.3","deployment.environment":"production","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"b7ad6b7169203331","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","error.type":"UpstreamTimeout","error.message":"Gateway timed out after 3000 ms","error.code":"PAYMENT_TIMEOUT","order.id":"ORD-2026-00123","duration_ms":3004}
```

要点：

- 在支付边界记录一次。
- 记录错误类型、消息、错误码和耗时。
- 不记录卡号、令牌或完整上游响应。

### 审计日志

```json
{"timestamp":"2026-12-12T08:32:00.789Z","severity":"INFO","event":"user.role.changed","message":"User role changed","service.name":"identity-service","service.version":"2.1.0","deployment.environment":"production","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"c1a2b3d4e5f60718","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","actor.id":"user_123","actor.type":"user","action":"update","resource.type":"user","resource.id":"user_456","result":"success","source.ip":"203.0.113.10"}
```

要点：

- 审计日志独立存储。
- 记录操作者、动作、对象、结果和来源。
- 不记录角色变更的完整权限载荷。

### 任务日志

```json
{"timestamp":"2026-12-12T08:33:00.012Z","severity":"INFO","event":"job.batch.completed","message":"Batch job completed","service.name":"billing-worker","service.version":"1.4.0","deployment.environment":"production","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"d4e5f60718293a4b","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","job.id":"job_789","job.attempt":2,"duration_ms":1850,"attributes":{"total":1000,"succeeded":998,"failed":2,"skipped":0}}
```

要点：

- 批次任务记录汇总，不逐条输出成功记录。
- 记录尝试次数和结果计数。
- 失败明细放入独立存储或死信日志。

### 前端日志

```json
{"timestamp":"2026-12-12T08:34:00.345Z","severity":"ERROR","event":"ui.request.failed","message":"API request failed","service.name":"order-web","service.version":"1.8.3","deployment.environment":"production","trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"e5f60718293a4b5c","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","url.path":"/api/orders","http.request.method":"GET","http.response.status_code":503,"attributes":{"route":"/orders","user_impact":"list_unavailable"}}
```

要点：

- 记录路由、接口、状态码和用户影响。
- 不记录请求体、响应体、表单值或令牌。
- 上报失败不阻塞页面。

## 反例

### 字符串拼接

```text
2026-12-12 16:30:00 INFO Order ORD-2026-00123 created for user user_123 from 203.0.113.10
```

问题：无法稳定查询，包含个人数据，级别和字段不可解析。

### 重复记录同一错误

```text
ERROR repository: failed to load order
ERROR service: failed to load order
ERROR controller: failed to load order
```

问题：同一错误记录三次，噪音大。应在控制器边界记录一次，内层补充上下文或抛出。

### 记录敏感数据

```json
{"timestamp":"2026-12-12T08:35:00.000Z","severity":"INFO","event":"user.login","message":"Login","service.name":"identity-service","service.version":"2.1.0","deployment.environment":"production","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","password":"example-password","authorization":"Bearer example-token","cookie":"session=example-session"}
```

问题：记录密码、令牌和 Cookie。这些字段永不记录，出口脱敏也不能依赖调用方。

### 记录完整请求体

```json
{"timestamp":"2026-12-12T08:36:00.000Z","severity":"DEBUG","event":"http.request","message":"Request received","service.name":"order-service","service.version":"1.8.3","deployment.environment":"production","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","http.request.body":{"card_number":"4111111111111111","cvv":"123"}}
```

问题：记录支付数据。请求体默认关闭，确需记录时使用字段白名单。

### 事件名带动态值

```json
{"timestamp":"2026-12-12T08:37:00.000Z","severity":"INFO","event":"order.ORD-2026-00123.created","message":"Order created","service.name":"order-service","service.version":"1.8.3","deployment.environment":"production","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X"}
```

问题：事件名带订单号，基数和聚合失控。事件名应为 `order.created`，订单号放入字段。

### 生产环境裸 console

```js
console.log("order", order);
```

问题：没有级别、脱敏、采样和上报控制。生产环境使用统一日志封装。

### 本地时间

```json
{"timestamp":"2026-12-12 16:30:00","severity":"INFO","event":"order.created","message":"Order created","service.name":"order-service","service.version":"1.8.3","deployment.environment":"production","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X"}
```

问题：没有时区和毫秒，跨系统无法对齐。使用 ISO 8601 UTC。

## 级别选择示例

| 场景 | 级别 | 理由 |
|---|---|---|
| 服务启动完成 | `INFO` | 正常里程碑 |
| 用户输入缺少必填项 | `INFO` 或 `WARN` | 预期内校验失败，不是系统故障 |
| 外部服务第一次超时，重试成功 | `WARN` | 可恢复异常 |
| 外部服务重试耗尽 | `ERROR` | 操作失败，需要处理 |
| 配置损坏，进程退出 | `FATAL` | 无法继续运行 |
| 逐步骤缓存命中 | `TRACE` 或 `DEBUG` | 诊断细节，默认关闭 |
| 批量任务完成，998 成功、2 失败 | `INFO` | 汇总信息，失败明细另存 |

## 脱敏示例

### 白名单

```json
{"timestamp":"2026-12-12T08:38:00.000Z","severity":"INFO","event":"user.updated","message":"User updated","service.name":"identity-service","service.version":"2.1.0","deployment.environment":"production","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","actor.id":"user_123","resource.type":"user","resource.id":"user_456","attributes":{"changed_fields":["display_name","locale"]}}
```

只记录变更字段名，不记录字段值。

### 哈希关联

```json
{"timestamp":"2026-12-12T08:39:00.000Z","severity":"INFO","event":"export.requested","message":"Export requested","service.name":"report-service","service.version":"1.2.0","deployment.environment":"production","request_id":"01JD3Z6Q8K4M2N7P5R9T1V3W6X","actor.id":"hmac_9f2c4e6a8b0d","attributes":{"format":"csv","rows":1200}}
```

使用带密钥的哈希关联操作者。不使用邮箱、手机号或裸哈希。

## 评审问题

1. 这条日志的消费方是谁？
2. 事件名是否稳定、可聚合？
3. 必填字段是否齐全？
4. 是否包含密码、令牌、Cookie、个人数据或完整载荷？
5. 错误是否只在边界记录一次？
6. 链路标识是否能从前端传到后端和任务？
7. 审计日志是否独立、只追加、成功和失败都记录？
8. 保留期、访问权限和删除方式是否明确？
9. 日志写入失败是否影响业务？
10. 测试是否覆盖字段、脱敏、关联和审计？
