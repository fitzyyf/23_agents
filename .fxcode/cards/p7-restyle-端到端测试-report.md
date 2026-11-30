# 卡：p7-AC-005至008浅色重写验收-端到端测试 · 交付报告

## 接卡四项检查结论

| 检查 | 结论 |
|---|---|
| 逻辑自洽 | 通过。卡目标（Linear 风格重写版六路径点验 + `.state` 缺陷复核）与 `spec.md` 界面约束第四次修订、`design.md` 第 2/8/9 节一致；p6 证据有效、T-007 链路 done。卡标题残留上轮「浅色」字样，正文要求全部指向 Linear 深色重写版，属命名残留，不构成目标矛盾 |
| 边界范围 | 通过。可写、只读、禁止三类齐全；数据只经真实接口注入、失败路径、清理要求均已写明 |
| 结构性稳定 | 通过。本卡只运行测试与写验收产物，不触碰模块边界、接口契约与在制文件 |
| 概念清晰 | 通过。看板视图、列表视图、详情抽屉、四态、呈现钩子、状态四值与 `product/term.md` 一词一义 |

## 完成内容

1. **阶段证据**：`node .fxcode/gate.mjs check p7` 通过。合并运行（`tests/center-server.test.mjs` + `tests/ui.e2e.mjs`，无 `UI_FOCUS`）退出码 0，13 个用例全部通过，p7 指定的 AC-005、AC-006、AC-007、AC-008 全部出现且通过。证据写入 `.fxcode/evidence/p7/F-004-center-ui/stage.json`，`gate.mjs status` 显示最新有效阶段 p7。
2. **真实浏览器六路径点验**（browser-use `control-browser`，视口 1440 × 900，临时库 + 自起服务 + `vite preview` 代理）：
   - 登录 / 首次引导：全新库呈现登录页 → 创建管理员表单提交 → 自动登录进看板。
   - 看板四列：`data-theme="dark"`、`data-column` 四列齐全（计数 1/0/1/1）、列头状态 + 计数、统计条（任务卡 3、总进度 33%）、卡片六要素齐全。
   - 列表视图：编号、名称、模块、状态、进度、最近事件六列，三行数据。
   - 详情抽屉：`data-drawer="open"`，五段内容齐全，Esc 收起后 `closed` 且不可见。
   - 管理员页：`data-panel="admin"`；新建用户 dev001 入表；授权勾选保存后接口复核 `user_ids=[2]`。
   - 四态之一：空态「暂无任务卡」，容器 `data-state="empty"`。
   - 补充：明/暗切换 `data-theme` 在 dark/light 间正确翻转；5 秒自动刷新循环经顶栏更新时间推进实证（00:22:19 → 00:25:06）。
   - 数据全部经真实接口注入（`POST /api/v1/events` 三批：两批 202，一批因同名 AC 匹配多卡被 422 整批回滚，实证行为规则 11）。页面无演示内容。
3. **`.state` 缺陷复核**：已消除。图例项与卡片状态块（`card__state` 限定类）实测 `display: flex`、高 21.5px、无边框、`min-height: auto`；裸 `.state` 类元素 DOM 零命中；列头正常。特写截图同框留证。
4. **产物**：
   - `.fxcode/features/F-004-center-ui/integration.md`：集成点清单（10 条接口、构建产物与启动、自动刷新链路）、运行环境与命令、结果与日志摘要。
   - `.fxcode/features/F-004-center-ui/acceptance.md`：逐 AC 结论、六路径点验、`.state` 复核、遗留项。
   - 截图 10 张存 `.fxcode/features/F-004-center-ui/acceptance/`（登录、引导、看板深色、缺陷复核特写、列表、抽屉、管理员两张、空态、浅色备选）。

## 自验命令与结果

| 命令 | 结果 |
|---|---|
| `node .fxcode/gate.mjs status` | 开工前：最新有效阶段 p6；收工后：p7 |
| `node .fxcode/gate.mjs check p7` | 「check p7：通过」，退出码 0 |
| 合并套件（与 task.json p7 配置同命令） | 退出码 0，13/13 通过 |

## 缺陷与遗留项

点验未发现阻塞性功能或视觉缺陷。登记遗留项 5 条（详见 `acceptance.md` 第 4 节），其中需处置的 1 条：

- `design.md` 第 3 节接口表第 4 行把 `GET /api/v1/projects` 调用时机写作「登录后与手动刷新」，与同文档第 4.1 节（刷新范围＝board＋detail）及顺序图循环体自相矛盾；实现符合第 4.1 节与 `spec.md` 行为规则 16，实际表现为登录后新建的项目需重载页面才进项目选择器。建议系统架构师修订该单元格。不构成 AC 违背。

其余 4 条为覆盖面备注：登录表单提交与退出未单独走通（套件覆盖）、选中项目后的手动刷新未单独触发、加载/失败/无权限三态未在浏览器截图（四态之一已截，套件断言三态）、自动化点击与 5 秒重渲染的竞争（工具现象，非产品缺陷）。

## 收尾清理

浏览器会话已关闭；自起服务进程（center-server 18787、vite preview 18788）已停止，端口已释放；临时库与凭据文件已删除。工作区无未授权改动，未执行改变工作区、暂存区、提交历史的 Git 命令。

## 图标化小轮次复核（2026-11-30 补记）

前端交付图标化小轮次（`lucide-react` 入依赖，构建产物更新为 `index-CTKd7w5m.js` + `index-BM_QzayW.css`），p6 重新通过，p7 证据失效。本轮轻量重验：

| 步骤 | 结果 |
|---|---|
| `node .fxcode/gate.mjs check p7`（材料更新前预跑） | 通过，退出码 0 |
| 同套点验环境重验（临时库 + 18787/18788 + `vite preview`） | 六条路径全部重走通过：登录/首次引导、看板四列、列表视图、详情抽屉（open/Esc closed）、管理员页（新建 dev001、授权 `user_ids=[2]` 接口复核）、空态 |
| 图标核验 | 页面 26 个 `svg.lucide`：顶栏 11、卡片内 9、抽屉 4；`boxes`、`square-kanban`、`refresh-cw`、`sun-moon`、`shield`、`log-out`、`circle` / `circle-dot` / `rotate-ccw` / `circle-check` 等样本逐一确认 |
| 布局回归 | 无。四列、统计条（3 卡、33%）、列表六列、抽屉五段、管理员两区与上一轮一致 |
| `.state` 复核 | 图例项与卡片状态块仍为 flex、21.5px、无边框、min-height auto；裸 `.state` 零命中，缺陷未复现 |
| 呈现钩子 | `data-theme` dark/light/dark、`data-column`、`data-state`、`data-drawer`、`data-panel` 全部复测通过 |
| 截图 | 10 张全部重拍（覆盖上轮同名文件，均为图标化版），清单见 `acceptance.md` 第 5 节 |
| 材料更新 | `acceptance.md` 追加「图标化小轮次复核」节；`integration.md` 第 1.2 节 bundle 摘要更新为新产物名 |
| `node .fxcode/gate.mjs check p7`（材料更新后重跑） | 通过。证据重新绑定本轮产物与材料版本，`gate.mjs status` 显示最新有效阶段 p7 |

本轮无缺陷、无新增遗留项。上一轮遗留项清单不变（`design.md` 第 3 节 `/projects` 调用时机口径项仍待系统架构师修订）。

收尾清理：浏览器会话已关闭；自起服务（18787、18788）已停止，端口已释放；临时库与凭据文件已删除。

done: 图标化小轮次 p7 轻量重验完成——check p7 重跑通过（13 用例全绿，证据绑定终版材料），真实浏览器六路径重走通过，lucide 图标 26 枚实证、布局无回归、`.state` 状态块未复现缺陷，10 张截图重拍，acceptance.md 追加复核节、integration.md 更新 bundle 摘要，报告补记本轮结果
