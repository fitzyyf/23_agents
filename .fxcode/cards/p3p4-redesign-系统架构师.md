# 卡：p3-p4-F-004界面改版-系统架构师

结论：系统架构师 在 p3-p4 交付 `.fxcode/features/F-004-center-ui/design.md`、`tasks.md`、`api.md`（如需）、`ui-prototype.html`。

## 阶段与 AC
p3、p4；AC 范围 AC-005–AC-008（界面改版呈现，见 spec.md 验收标准）；任务 T-007（`tasks.md` 更新后以其为准）；依赖 T-001–T-006（后端接口已实现，`tests/center-server.test.mjs` 全部通过）。

## 角色
系统架构师，会话 子代理（宿主子代理通道）。职责一句话：界面改版的技术设计、任务拆分与原型更新。可改文件与做与不做见「文件范围」与「要求与约束」。

## 要求与约束
- 真实要求：按 `spec.md`「界面约束」段 2026-11-29 修订与 `need.md` 变更记录（D-004-07）重做技术设计。覆盖：①看板视图（按状态四列：未开始、进行中、返工、通过，列头带计数，卡片带模块名、进度条、参与 Agent、最近事件时间）；②列表视图（六列：编号、名称、模块、状态、进度、最近事件）；③详情抽屉（验收条件、参与 Agent、关联事情，事件按时间降序，Esc/按钮关闭）；④管理员页（用户列表与新增、项目授权编辑，仅管理员会话显示）；⑤统计条（总数、各状态计数、总进度，全部由 board 数据推导）；⑥看板与详情每 5 秒自动刷新、页面不可见暂停、手动刷新、更新时间显示与失败提示；⑦深色优先专业工具风格的设计令牌（色板、状态色、字号、间距、边框）；⑧data-testid 与 spec 清单一致；⑨登录页与首次管理员引导的重设计。设计中删除画布视角、等距图形、打字机装饰的全部内容。
- 不变量与硬约束：不修改 `spec.md`、`need.md`、`review-design.json`、`review-design.md`（P5 证据输入必须逐字节保持不变）；不修改 `center-server/**`、`tests/**`、`center-web/src/**`、`.fxcode/task.json`；行为规则 1–13 的服务端语义不变；所有界面内容来自接口，设计文档与原型不得内置演示数据（结构占位文本除外，如「任务卡名」）。
- 失败路径：设计中发现规格冲突或缺口时不自行取舍，在报告末行写 `blocked:` 并列明证据与建议。

## 文件范围
| 类 | 文件 |
|---|---|
| 只读 | `.fxcode/features/F-004-center-ui/need.md`、`spec.md`、`model.md`、`api.md`（现状）、`review-design.json`、`review-design.md`、`.fxcode/task.json`、`.fxcode/product/term.md`、`center-web/src/**`、`tests/center-server.test.mjs` |
| 可写 | `.fxcode/features/F-004-center-ui/design.md`、`tasks.md`、`api.md`（仅改版相关措辞；无变化则报告写明）、`.fxcode/features/F-004-center-ui/ui-prototype.html`、`.fxcode/cards/p3p4-redesign-系统架构师-report.md` |
| 禁止 | `spec.md`、`need.md`、`review-design.json`、`review-design.md`、`.fxcode/task.json`、`center-server/**`、`tests/**`、`center-web/src/**`、`.fxcode/evidence/**`、`.fxcode/product/**`。不执行改变工作区、暂存区、提交历史的 Git 命令 |

## 自验命令
```
node .fxcode/gate.mjs check p3
node .fxcode/gate.mjs check p4
```

## 出口条件
- `design.md`：信息架构线框图（代码块线框，先图后文）；看板视图/列表视图/详情抽屉/管理员页/统计条/自动刷新各节；设计令牌（色板、状态色、字号、间距、边框）；data-testid 映射表；`tests/ui.e2e.mjs` 用 jsdom 加载 Vite 构建产物、Cookie 罐对接真实 center-server 实例的测试方案；无画布/等距/打字机设计残留。
- `tasks.md`：T-007 更新为改版实现任务，范围含登录、看板、列表、详情抽屉、管理员页、四态、自动刷新与 `tests/ui.e2e.mjs`（AC-005–AC-008 四条用例，`UI_FOCUS` 环境变量按用例聚焦）；依赖与完成条件可判定。
- `ui-prototype.html`：重写为新信息架构的静态线框，结构占位文本，不含演示数据。
- `node .fxcode/gate.mjs check p3` 与 `check p4` 均输出「通过」。

## 报告
写 `.fxcode/cards/p3p4-redesign-系统架构师-report.md`。第一段写接卡四项检查结论。正文写完成内容、自验命令和结果。末行 `done: …` 或 `blocked: …`。

## 接卡检查
开工前按 `.fxcode/CONTRACT.md` 第 4.8.2 节检查本卡（逻辑自洽、边界范围、结构性稳定、概念清晰）。任一项不通过时不开工，立即回报。
