# 卡报告：p6-AC-005至008界面改版-前端开发

## 接卡四项检查结论（2026-11-30 第四轮 Linear 深色改向）

| 检查项 | 结论 |
|---|---|
| 逻辑自洽 | 通过（呈现钩子五项与 spec「界面约束」2026-11-29 第四次修订、design.md 第 9 节逐字一致；testid 清单不变；钩子缺位使旧实现合法转红的机制 design 第 9 节有论证；与本轮 p6 证据重置状态一致） |
| 边界范围 | 通过（卡与文件范围不变；呈现层重写限于 `center-web/src/**` 与 `center-web/index.html`，均在可写列） |
| 结构性稳定 | 通过（不触服务端契约与只读测试文件；组件分层与依赖方向不变；`.state` 裸类冲突的处置决定由 design.md 第 2 节给出） |
| 概念清晰 | 通过（`data-theme`/`data-column`/`data-state`/`data-drawer`/`data-panel` 取值逐字对齐；Linear 令牌名与 design.md 第 8 节一致） |

## 完成内容

- **呈现层按 Linear 深色基准全部重写**（功能与信息架构不变：看板四列、列表六列、详情抽屉、管理员页、统计条、5 秒自动刷新、零演示数据，行为规则 1–13 服务端语义未动）：
  - `styles.css` 从零重写：design.md 第 8 节 Linear 令牌体系逐项落位——深色默认（`--bg #08090a` 低明度底、`--surface-1/2/3` 半透明白分层、`--border rgba(255,255,255,.08)`、`--accent #5e6ad2` 品牌紫蓝及 hover/soft/ink、柔和状态色四对前景/软底、浮层阴影 `0 8px 24px rgba(0,0,0,.32)`），浅色备选令牌组经 `html[data-theme="light"]` 同名切换；Inter/system 字族 13px 紧凑基准、12px 辅助表头、标题 600 负字距、等宽数字；间距 4px 基数；卡片面板 8px、控件 6px、状态标记 999px 胶囊；悬停表面提亮（一级→二级、卡片→三级）；150ms ease 过渡；进度条单一蓝色即 `--accent`，全站唯一蓝调。
  - **呈现钩子落位**（design.md 第 9 节）：`index.html` 根元素默认 `data-theme="dark"`（切换浅色后为 `light`）；看板列容器 `data-column="<not_started|active|rework|passed>"`；四态容器 `data-state="loading|empty|error|forbidden"`；详情抽屉容器常驻并带 `data-drawer="open|closed"` 随开关切换（closed 时不渲染内容且不可见）；管理员视图 `data-panel="admin"`。
  - **`.state` 裸类冲突缺陷消除**（design.md 第 2 节缺陷处置）：新样式表不再使用 `.state` 裸类——状态标记改限定类 `card__state card__state--<tone>`，四态容器由 `[data-state]` 钩子与 `state-*` testid 选中。写毕自查：`grep -oE "^\.[a-zA-Z_][a-zA-Z0-9_-]*" src/styles.css | sort | uniq -d` 列出的同名项均为「基础块 + 伪类/后代/分组选择器」合法模式，无重复属性块冲突；`^\.state` 裸类零命中。
  - `panels.tsx`：StateMark 类名改 `card__state` 系列、列容器 `data-column`、StateOverlay 加 `data-state`、DetailDrawer 改常驻容器 + `data-drawer` 切换；`App.tsx`：AdminView 根容器加 `data-panel="admin"`。`api.ts`、`useBoardData.ts` 数据层无需变更（钩子不涉及数据逻辑），未改动。
- **e2e 呈现钩子断言补齐**（`tests/ui.e2e.mjs`）：AC-005 断言根元素默认 `data-theme="dark"` 并以 `[data-column="<状态>"]` 定位列；AC-006 断言四态容器 `data-state="loading|empty|error|forbidden"`；AC-007/008 断言 `data-panel="admin"` 与抽屉 `data-drawer="open"`、Esc 收起后 `data-drawer="closed"`。其余既有断言（图标、文字、进度、四态文案与按钮、内容边界扫描、真实维护流程）全部保留。

## 自验命令与结果

| 命令 | 结果 |
|---|---|
| `node .fxcode/gate.mjs status` | 开工前：最新有效阶段 p5（p6 证据已失效）；完工后：最新有效阶段 p6，下一步 p7 |
| `node .fxcode/gate.mjs red AC-005/006/007/008` | 四条通过（补钩子断言后，旧实现在 `data-theme` 默认值、`data-column`、`data-state`、`data-drawer`、`data-panel` 断言处断言型失败，每条仅目标用例 fail） |
| `node .fxcode/gate.mjs green AC-005/006/007/008` | 四条通过（AC-005 pass、AC-006 pass、ui-AC-007 pass、ui-AC-008 pass，同一测试同一命令） |
| `node .fxcode/gate.mjs unit` | 单元测试用例：执行 4，通过 4，未通过 0，跳过 0 |
| `node .fxcode/gate.mjs check p6` | 通过（P6 证据由 gate 写入，`status` 已确认 p6 有效） |
| `cd center-web && npm run typecheck` | 零错误 |
| `cd center-web && npm run build` | 零错误，产物更新 `center-web/dist`（index-Ch-b_UBv.js / index-eFbIXGmu.css） |

## 说明

- 红绿机制：本轮先改测试（呈现钩子断言）→ 四条红（对第三轮旧实现，无钩子、初始无 `data-theme` 属性）→ 呈现层重写 → 四条绿；测试输入摘要经 gate 核对红绿一致。
- 改动范围：`center-web/src/styles.css`、`panels.tsx`、`App.tsx` 重写，`center-web/index.html` 加默认主题属性；`api.ts`、`useBoardData.ts`、`main.tsx`、`vite.config.ts`、`center-server/**`、`tests/center-server.test.mjs` 未改。`center-web/index.html` 在卡内可写清单。
- tasks.md T-007 的「浏览器渲染人工验收留截图」属后续人工环节，本卡出口条件未含，待人工验收时执行。

## 图标化小轮次（2026-11-30 追加，用户反馈：页面缺图标）

- **依赖**：`lucide-react ^1.84.0` 加入 center-web dependencies（唯一新增依赖，仅前端呈现用，无接口与数据影响）。
- **图标化落位**（lucide 16px、strokeWidth 1.75，颜色经 `.icon` 类取 `--muted`/`--accent`/`--accent-ink` 语义变量，不新造色值；主按钮内图标用 accent-ink、激活视图切换与品牌用 accent，其余 muted）：
  - 顶栏：品牌 Boxes、视图切换 SquareKanban/List、手动刷新 RefreshCw、主题切换 SunMoon、管理员入口 Shield、退出 LogOut；
  - 统计条六项：Layers/Circle/CircleDot/RotateCcw/CircleCheck/Gauge；看板列头左侧同款列类别图标（列头的规格契约状态符号胶囊不动）；
  - 任务卡元信息：模块 Folder、参与 Agent Users、最近事件时间 Clock；详情抽屉：关闭 X、分节标题 ListChecks/Users/History；
  - 管理员页：返回看板 ArrowLeft、新增 UserPlus、保存 Save；登录/首次引导：标题品牌 Boxes、登录 LogIn、创建管理员 UserPlus。
- **硬约束核对**：规格契约的状态符号（✓ ● ! ○ 图标+文字+颜色，StateMark 胶囊）保持不动；`tests/ui.e2e.mjs` 与 `task.json` 零改动，第四轮红证据 inputs 快照继续有效，全部 data-testid 与既有断言原样通过（按钮文本断言以「SVG 不产生文本节点 + 图标紧邻文本」结构保真）；行为规则 1–17 与零演示数据不变；`.state` 裸类复查零命中。
- **最新自验结果**：
  - `node .fxcode/gate.mjs green AC-005/006/007/008`：四条通过（AC-005 pass、AC-006 pass、ui-AC-007 pass、ui-AC-008 pass，红绿同测试同命令，红证据沿用第四轮有效记录）；
  - `node .fxcode/gate.mjs unit`：单元测试用例：执行 4，通过 4，未通过 0，跳过 0；
  - `node .fxcode/gate.mjs check p6`：通过（P6 证据由 gate 重写，`status` 确认最新有效阶段 p6，下一步 p7）；
  - `cd center-web && npm run typecheck`：零错误；`npm run build`：零错误，产物更新 `center-web/dist`（index-CTKd7w5m.js / index-BM_QzayW.css）。

done: 图标化小轮次完成——lucide-react 图标化界面骨架（状态符号与全部断言原样通过）→ 四条绿 → unit 4/4 → check p6 通过 → typecheck/build 零错误，报告与证据齐备
