# F-006 任务清单

| id | ac | deps | scope | done_when | priority | status |
|---|---|---|---|---|---|---|
| T-001 | AC-002, AC-003 | [] | `center-server/src/index.mts` | 详情接口按 api.md 返回 200/401/403/404；unknown 排除；200 条截断；跨项目 task_id 404 | 1 | todo |
| T-002 | AC-002, AC-003 | [T-001] | `tests/center-server.test.mjs` | 三种会话 × 合法/异常用例断言通过；含 201 条事件截断用例 | 2 | todo |
| T-003 | AC-001, AC-004, AC-005 | [T-001] | `center-web/src/styles.css` | 设计令牌落 CSS 变量：暖纸主题、JetBrains Mono、卡片阴影、dark 变体，值抄 design.md 视觉规格表 | 1 | todo |
| T-004 | AC-001, AC-004, AC-005 | [T-003] | `center-web/src/App.tsx` + 拆分组件 | 三栏页：树（/board 数据）+ 画布（自绘 SVG 六层结构、等距网格、四类节点、平移缩放钳制 0.5–2）+ 详情面板；四态齐备；联动按 spec 规则 10–11 | 2 | todo |
| T-005 | AC-001, AC-004, AC-005 | [T-004] | `tests/ui.e2e.mjs` | 浏览器断言树切换、节点与连线数量、点击联动、视角复位、四态文案 | 2 | todo |

依赖不成环。P5 人确认后开工。
