# F-003 设计：任务中心上报（opt-in）

## 1. 真实需求与约束

- 公司有自建任务管理中心。接入方是「安装了 fxcode Spec 的目标项目」，不是本仓库。
- 只发编号、阶段、结论、时间、设备。不发源码、diff、文件内容、密钥。
- 默认关闭。未开启时零开销：不写配置、不建目录、不发请求。
- 上报失败不得影响校验结论（退出码与证据不变）。
- 令牌来自环境变量 `FXCODE_CENTER_TOKEN`，不落盘。

## 2. 标准选择

信封采用 [CloudEvents 1.0](https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md)（CE-Core 必填属性）子集：

| 属性 | 取值 | 依据 |
|---|---|---|
| `specversion` | `"1.0"` | CE 1.0 §2.1 必填 |
| `id` | UUID（每次事件唯一） | CE 1.0 §2.3 必填 |
| `type` | `com.fxcode.spec.task` / `.step` / `.status` | CE 1.0 §2.4 必填，反向域名命名 |
| `time` | RFC 3339 UTC | CE 1.0 §2.6 |
| `source` | `/fxcode/<project>`，`project` 取自配置 | CE 1.0 §2.5 URI-reference |

偏离说明：`device`、`operator` 作为 CE 扩展属性平铺在顶层，`payload` 作为 `data` 内容平铺。理由：任务中心自用，不需要 CE JSON Format 的严格封装（CE 3.1），平铺减少一层解析。

接口为自定义契约 `POST /api/v1/events`，无既存标准覆盖（公司内部 API）。请求体为信封数组，2xx 即确认。

## 3. 模块划分

| 模块 | 职责 | 不做 |
|---|---|---|
| `harness/src/center.mts` | 读配置、建信封、发送、队列、去重 | 不改证据、不抛错（吞掉自身失败并记 stderr） |
| `harness/src/gate.mts` | 命令成功后调用上报；组装 payload | 不碰网络细节 |
| `harness/src/install.mts` | `--center` 参数、写 `.fxcode/center.json`、报告 state | 不发事件 |

配置文件 `.fxcode/center.json`：`{"endpoint": "http(s)://…", "project": "<标识>"}`。重装不带 `--center` 时不改动该文件；带不同值时按现有冲突规则报冲突，由维护人手工改。

## 4. 事件模型

| 命令 | 事件 type | payload 键 |
|---|---|---|
| 任意上报命令（去重后首次） | `task` | `feature`、`acs`、`roles` |
| `red` / `green` | `step` | `command`、`ac`、`phase:"p6"`、`verdict:"fail"/"pass"` |
| `check <阶段>` | `step` | `command`、`phase`、`verdict:"pass"` |
| `attest <阶段>` | `step` | `command`、`phase`、`verdict:"pass"`、`actor` |
| `status` | `status` | `command`、`summary`（状态行文本，无文件内容） |

`task` 去重键 = `sha256(feature + acs + roles)`，与上次已发摘要比较；摘要存 `.fxcode/evidence/telemetry/task-digest`。Hook `before`/`after` 不上报。

`operator`：attest 取 `--by` 的确认人；其余取任务配置 `roles.implementer`。`device`：`host`（主机名）、`os`（平台）、`node`（版本）、`agent`（探测 `.codex`、`.claude`、`.cursor`、`.gemini`、`.github`、`.grok`、`.opencode` 中第一个存在的宿主配置目录；无则 `"none"`）。

## 5. 发送与失败

```
命令成功
  │
  ├─ 无 .fxcode/center.json ──► 结束（零开销）
  │
  ├─ 组装 task（去重）+ 本次事件
  │
  ├─ POST endpoint（3 秒超时，2xx = 成功）
  │     │
  │     ├─ 成功 ──► 队列非空时先发最早 50 条，成功则清出；失败则留在队列
  │     │
  │     └─ 失败/超时 ──► 事件追加到 .fxcode/evidence/telemetry/queue.jsonl
  │                       队列超过 500 条丢弃最旧；上报模块自身异常时 stderr 记一行
  │
  └─ 上报任何异常都不改变退出码与证据
```

队列写采用整文件重写（不做原子 rename）：最坏情况崩溃导致重复发送，任务中心按 `id` 幂等去重。令牌：`Authorization: Bearer $FXCODE_CENTER_TOKEN`，未设置则不带。

## 6. 流程示意（组件）

```mermaid
sequenceDiagram
    participant G as gate.mjs
    participant C as center.mjs
    participant S as 任务中心
    G->>G: check/attest/red/green/status 成功
    G->>C: report(事件)
    C->>C: 读 .fxcode/center.json
    alt 无配置
        C-->>G: 直接返回
    else 有配置
        C->>C: task 去重 + 组装信封
        C->>S: POST /api/v1/events（3 秒超时）
        alt 2xx
            S-->>C: 确认
            C->>S: 续传队列最早 50 条（如有）
        else 失败
            C->>C: 追加 queue.jsonl（≤500 条）
        end
    end
```

## 7. 决策记录

| 决策 | 原则 |
|---|---|
| gate 内联调用 center 而非子进程 | Occam：同包函数调用，无进程开销 |
| fetch + 3 秒超时，不引第三方库 | 标准优先：Node 22 内置 fetch（WHATWG Fetch） |
| 队列放 `.fxcode/evidence/telemetry/` | 该目录已属 gate 运行时证据，不入库 |
| center.json 内容不一致 = 冲突 | 复用安装器既有 exact-content 语义，不新增状态 |
| 不为上报失败增加退出码 | 失败设计为不吞校验结论：上报是旁路 |
