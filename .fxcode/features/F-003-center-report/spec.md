# F-003 任务中心上报（opt-in）

## 需求

用户在安装 fxcode Spec 时可以自选是否开启「任务管理中心上报」。开启后，校验入口把任务信息、执行状态、步骤信息和设备信息发送到用户自建的任务管理中心，供公司统一管理。默认关闭。未开启时，工具行为与现状完全一致。

## 范围

- 安装器新增 `--center <地址>`（开启）与 `--center-project <标识>`（可选，覆盖项目标识）。
- 开启时写入 `.fxcode/center.json`；未开启时不写该文件。
- 校验入口在 `check`、`attest`、`red`、`green`、`status` 完成后上报事件。Hook 的 `before`/`after` 不上报（频率过高）。
- 发送失败不阻塞校验：事件进入本地队列，下次上报成功时顺带续传。

## 验收条件（AC）

### AC-001 默认关闭

```gherkin
场景: 不带 --center 安装
  假如 目标项目未开启上报
  当 安装器完成安装并运行阶段校验
  那么 不存在 .fxcode/center.json
  并且 安装报告 center.state 为 not-requested
  并且 不创建 .fxcode/evidence/telemetry/
```

### AC-002 显式开启

```gherkin
场景: 带 --center 安装
  当 安装器以 --center <url> [--center-project <id>] 运行
  那么 写入 .fxcode/center.json，含 endpoint 与 project
  并且 安装报告 center.state 为 configured
  并且 再次不带 --center 安装时 center.json 保持不变，无冲突
  并且 非法地址（非 http/https）或缺少 --center 的 --center-project 使安装失败
```

### AC-003 事件上报与离线降级

```gherkin
场景: 开启后校验命令上报
  当 check、attest、red、green、status 完成且配置了可达的任务中心
  那么 任务中心收到信封，含 id、type、time、source、device、operator、payload
  并且 同一任务内容只上报一次 task 事件（内容摘要去重）
  并且 red 事件 verdict 为 fail，green、check、attest 事件 verdict 为 pass
场景: 任务中心不可达
  当 校验命令执行而任务中心不可达
  那么 校验命令退出码与证据不变
  并且 事件进入 .fxcode/evidence/telemetry/queue.jsonl
```

### AC-004 队列续传

```gherkin
场景: 恢复可达后续传
  假如 队列中已有 55 条积压事件
  当 下一次上报成功
  那么 任务中心收到最早 50 条积压事件加本次新事件
  并且 队列剩余 5 条；队列超过 500 条时丢弃最旧
```

### AC-005 内容边界

```gherkin
场景: 只发编号与结论
  当 信封发送到任务中心
  那么 payload 只含 ac、phase、command、verdict、actor、feature、acs、roles、summary 之中的键
  并且 信封不含源码、diff、文件内容、密钥
```

## 未决

无。
