# 调查记录：Coding Agent Hook 与语言测试框架

> 目的：为「模型声明完成后自动跑单元测试」确定可行的 Hook 入口与测试接入方式。
> 日期：2026-11-22。事实来源为各宿主官方文档，链接见各表。

## 1. 结论

- 常见 Coding Agent 都有 Hook；多数支持「完成类事件」阻断并要求模型继续工作。
- Grok 的 `Stop` 是被动事件，不能阻断。OpenCode 通过插件实现，不是 JSON Hook。
- 本项目只注册 `start / before / after / stop` 四类事件，没有使用完成类事件；`stop` 返回的是建议，没有用宿主的阻断能力。
- 各语言的单元测试统一收敛到 `task.json` 的命令与 `HARNESS_REPORT` 报告契约。Node 有内置 reporter，Java / Python 需要适配器。

## 2. 常见 Coding Agent 的 Hook 对照

| Agent | 配置位置 | 阻断工具调用 | 阻断完成 / 强制续跑 | 载荷带模型 | 来源 |
|---|---|---|---|---|---|
| Claude Code | `.claude/settings.json`、`~/.claude/settings.json`、插件、技能/子代理 frontmatter | `PreToolUse`：`permissionDecision: deny` 或 exit 2 | `TaskCompleted`：exit 2 或 `decision: block`；`Stop`：`decision: block`，最多连续 8 次 | 未确认 | [Hooks reference](https://docs.claude.com/en/docs/claude-code/hooks) |
| Codex | `.codex/hooks.json`、`$CODEX_HOME/hooks.json`、`config.toml` | `PreToolUse`：`permissionDecision: deny` / exit 2 | `Stop`：`decision: block` 生成续跑提示；`SubagentStop` 同 | 有 `model` 字段（扩展） | [Codex Hooks](https://developers.openai.com/codex/hooks/) |
| Cursor | `.cursor/hooks.json`、`~/.cursor/hooks.json`、企业下发 | `preToolUse`：`permission: deny` / exit 2，可配 `failClosed` | `stop`：`followup_message` 自动续跑，默认上限 5 次 | 有 `model`、`model_id`、`model_params` | [Cursor Hooks](https://cursor.com/docs/agent/hooks) |
| Copilot CLI | `.github/hooks/*.json`、`~/.copilot/hooks/*.json` | `preToolUse`：allow/deny，命令 hook 失败默认 fail-closed | `agentStop`：`decision: block` 强制续跑；`subagentStop` 同 | 未确认 | [Copilot hooks reference](https://docs.github.com/en/copilot/reference/hooks-reference) |
| Gemini CLI | `.gemini/settings.json`、`~/.gemini/settings.json`、`/etc/gemini-cli/settings.json` | `BeforeTool`：`decision: deny` / exit 2 | `AfterAgent`：`decision: deny` 拒绝回复并强制重试，`reason` 作为新提示 | `BeforeModel` 的 `llm_request.model` | [Gemini hooks reference](https://geminicli.com/docs/hooks/reference/) |
| OpenCode | `.opencode/plugins/` 插件，非 JSON hooks | 本项目用 `tool.execute.before` 抛错拒绝 | 插件可注册任意 hook；本项目只接工具前后 | 插件 API 提供 | [OpenCode plugins](https://opencode.ai/docs/build/plugins/) |
| Grok | `.grok/hooks/*.json`、`~/.grok/hooks/*.json`；兼容 Claude/Cursor 配置 | `PreToolUse`：`decision: deny` / exit 2 | `Stop`：`decision: block` 强制续跑；只读 `systemMessage` 提示 | 未确认 | [Grok Hooks](https://docs.x.ai/build/features/hooks) |

## 3. 常见语言测试框架接入

统一契约：`task.json` 的 `acceptance[AC].command` 跑测试；报告写 `HARNESS_REPORT`，格式为
`{"cases":[{"id":"<case>","outcome":"pass|fail|error|skip"}]}`。用例名必须与 `case` 一致。

| 语言 / 框架 | 常用命令 | 接入方式 |
|---|---|---|
| Node.js `node:test` | `node --test --test-reporter=./.fxcode/test-reporter.mjs` | 仓库已有 reporter。`ERR_ASSERTION` 判 `fail`，其他异常判 `error`，跳过判 `skip` |
| Jest / Vitest | `npx jest` / `npx vitest run` | 需适配器读结果写 `HARNESS_REPORT` |
| Python pytest | `pytest -q` | pytest 插件或脚本写报告；夹具与配置登记为测试输入 |
| Python unittest | `python -m unittest` | 适配器写报告 |
| Java JUnit 5 + Maven | `./mvnw test` | 读 surefire 报告写 `HARNESS_REPORT`，保留退出码 |
| Java JUnit 5 + Gradle | `./gradlew test` | 读 XML 报告写 `HARNESS_REPORT` |
| Go `go test` | `go test ./... -json` | 适配器解析 JSON 写报告。仓库暂无模板，属经验判断 |

仓库现有模板只覆盖 Node、Java、Python 三种（`templates/test-config/`）。

## 4. 本项目现状与差距

| 发现 | 证据 |
|---|---|
| 只注册 `start / before / after / stop` 四类事件 | `harness/src/host-config.mts` 的 `claudeCode()` 等函数 |
| 未用 `TaskCompleted`、`AfterAgent`、`agentStop` 等完成类事件 | 同上 |
| `before` 只认已知编辑工具，Shell 编辑不拦 | `hook-protocol.mjs` 的 `EDIT_TOOLS` |
| `stop` 返回建议字段，没用宿主的 block 能力 | `hookAdvice()` |
| Hook 记录只写 host / event / time，不记模型 | `observeHook()` |
| `check p6` 只核对红绿证据，不重跑测试 | `gate.mjs` 的 `check()`：只有 p8 / p9 调用 `testPhase()` |

## 5. 实现设计：「完成类 Hook + 按语言单元测试」

> 实现状态：已实现。新增 `gate unit` / `unit --check`、内部 Hook 事件 `complete`、各宿主完成事件注册、报告写入兜底、规范与模板同步。验证见第 5.6 节。

### 5.1 真实要求与不变量

| 项 | 内容 |
|---|---|
| 真实要求 | 模型声明开发完成、测试通过时，由机器实际执行一次单元测试；失败则不允许完成 |
| 不变量 1 | 测试命令来自 `task.json` 的 `acceptance[*].command`，不是模型口述 |
| 不变量 2 | 测试由 gate 执行，证据只由 gate 写入 |
| 不变量 3 | 证据绑定当前源码、测试、配置摘要；文件变化后失效 |
| 不变量 4 | 证据记录执行 Host 与模型，便于追溯 |
| 失败路径 | 未配置命令 → 阻断；测试失败 → 阻断；证据失效 → 阻断；Hook 超时 → 按宿主 fail-open 处理，报告缺口 |

### 5.2 新增 `gate unit` 命令

| 模式 | 行为 |
|---|---|
| `gate unit` | 逐条运行 `acceptance[*].command`，用 `runTests()` 解析 `HARNESS_REPORT`；要求全部登记用例通过且退出码为 0；写 `evidence/unit/<feature>/stage.json` |
| `gate unit --check` | 只校验证据存在、`verdict=pass`、输入摘要一致、源码存在；不跑测试。供 Hook 调用，耗时须短 |

证据字段：`verdict`、`inputs`（config / gate / reporter / tests / sources）、`cases`、`host`、`model`、`time`。

适用性：`--check` 在下列情况直接通过，不阻断：
- 无 `task.json`；
- 配置的源码文件全部不存在（尚未进入实现阶段）。

### 5.3 完成类 Hook 事件映射

新增内部 Hook 事件 `complete`。宿主映射：

| 宿主 | 完成事件 | 阻断响应 |
|---|---|---|
| Claude Code | `TaskCompleted`、`Stop` | `decision: "block"` + `reason` |
| Codex | `Stop` | `decision: "block"` + `reason` |
| Cursor | `stop` | `followup_message` |
| Copilot CLI | `agentStop` | `decision: "block"` + `reason` |
| Gemini CLI | `AfterAgent` | `decision: "deny"` + `reason` |
| OpenCode | 插件 `session.idle`（若可用），否则报告写入时检查 | 抛错 |
| Grok | `Stop` | `decision: "block"` + `reason` |

`complete` 事件调用 `gate unit --check`。失败时按宿主格式返回阻断响应，把失败原因交给模型，模型须运行 `gate unit` 后再声明完成。

### 5.4 报告写入兜底

`beforePatch()` 增加规则：改动路径匹配 `.fxcode/cards/*-report.md` 时，要求有效的单元证据。该规则对所有宿主生效，覆盖 Grok 等不能阻断 Stop 的宿主。

### 5.5 规范与文档改动

| 文件 | 改动 |
|---|---|
| `spec/SPEC-STANDARD.md` + `.fxcode/CONTRACT.md` | §15 增加 `unit` / `unit --check` 命令；§15.2 的 Hook 事件表增加完成类事件 |
| `spec/dev-team.md` + `.fxcode/dev-team.md` | §8 收工流程增加「独立执行单元测试」为 `done:` 前置 |
| `templates/test-config/*.md` | 补 `gate unit` 用法 |
| `README.md` | 第 3 节加速查、第 9 节 FAQ |

### 5.6 验证

| 检查 | 方法 |
|---|---|
| 测试框架 | `npm test` 全量 |
| 类型与构建 | `npm run typecheck`、`npm run build` |
| 新命令 | 在临时项目运行 `gate unit` 与 `gate unit --check`，断言无证据时失败、有证据时通过 |
| Hook 响应 | 对每家宿主的 `hookDenial` 增加单测，断言返回字段符合宿主协议 |

## 6. 边界

- Hook 阻断是本地约束。Shell 写报告、直接改 Git 历史、宿主不支持阻断时，仍须阶段校验与人工签字兜底。
- 单元测试只验证 `task.json` 登记的用例。规格正确性与业务结果仍由 P5 / P7 / P8 负责。
- 测试命令耗时超过 Hook 超时时，Hook 走 fail-open。此时依赖 `unit --check` 的证据链与人工核对。
