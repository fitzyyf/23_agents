# F-006 技术设计：中心监听任务画布

> 阶段：P4。责任角色：system-architect（设计）、frontend-dev（原型）。
> 视觉基准：参考页面 designed-to-scale 的设计令牌已从其产物提取核对（2026-11-22），用户要求 1:1（口述，2026-11-22）。

## 1. 影响范围

| 类型 | 内容 | 依据 |
|---|---|---|
| 修改模块 | `center-server/src/index.mts`：新增任务详情接口 | Q-04 定案 |
| 修改模块 | `center-web/src/`：App 从骨架扩展为三栏任务画布页 | 本功能主体 |
| 新增契约 | `GET /api/v1/projects/:project_id/tasks/:task_id/detail`，见 `api.md` | Q-04 定案 |
| 不改契约 | `POST /api/v1/events`、`GET /board`、登录、授权接口响应不变 | Q-03、Q-04 定案 |
| 不改数据 | 无新表、无新列、无迁移 | model.md |
| 不改模块 | `harness/` 全部 | 上报契约不变 |

界面风格修正：F-004 设计采用 shadcn/ui 风格；本功能起主看板页改为参考页面视觉系统（暖纸色 + JetBrains Mono + 等距 SVG）。登录页与管理员页暂不重做，沿用现有实现。用户口述「界面效果要达到 1:1」，2026-11-22。

## 2. 接口与数据

接口清单见 `api.md`。详情响应数据结构：

```ts
type TaskDetail = {
  task_id: string;            // <project_id>:<feature>:<ac_id>
  name: string;               // AC 编号
  state: "passed" | "active" | "rework" | "not_started";
  progress: number | null;
  acs: { ac_id: string; state: "passed" | "active" | "rework" | "not_started"; last_time: string | null }[];
  agents: string[];           // operator 去重、排除 unknown、按首次出现升序
  events: {
    id: string; time: string; operator: string;
    type: string;             // com.fxcode.spec.task/.step/.status
    ac_id: string | null; verdict: "pass" | "fail" | null;
    summary: string;          // payload.command ?? type
  }[];
};
```

单卡 `state`/`progress` 复用 F-004 的服务端计算（单 AC：verdict 最新值即状态）。

## 3. 处理逻辑

详情查询主流程：

```
GET /projects/:id/tasks/:task_id/detail
  ├─ 无会话 ──────────────► 401
  ├─ 项目不存在 ──────────► 404
  ├─ 普通用户未授权 ──────► 403
  ├─ task_cards 无该行 ───► 404
  └─ 三条只读查询 ────────► 200
       ① 卡 + task_ac → acs（每 AC 取最新 verdict 事件）
       ② events 按 task_id 过滤 → agents（operator 首现升序，排除 unknown）
       ③ events 按 time 降序 LIMIT 200 → events[]
```

画布布局算法（纯前端、确定性、无随机）：

```text
任务卡节点居中 (0, 0)，等距立体块，橙色渐变
验收条件节点：任务卡上方一排，绿色
参与 Agent 节点：任务卡左侧一列，蓝色
事件节点：任务卡下方一排，按 time 降序从左到右，紫色；事件色按 verdict 微调
边：卡→各 AC、卡→各 Agent、事件→其 AC 节点（无 AC 的事件→卡）
```

节点坐标按节点数均布计算，固定栅格间距，不落库。画布 SVG 分层沿用参考页面结构：`defs（渐变/网格）→ floor（等距网格底纹）→ links → ents → over（节点光泽/徽标）→ hud（顶栏 chip）`。平移缩放用 `<g transform>`，缩放钳制 0.5–2。

联动规则（spec 规则 10–11）：`selected` 状态记录 `{ kind: 'agent'|'event'|'ac', id }`，画布高亮 + 详情滚动到对应条目；点时间线条目等价于点对应事件节点。切卡时重建 `selected=null`、视角复位。

四态渲染：树与详情各挂自己的 loading/empty/error/forbidden 状态；详情失败不影响树；403 时三栏统一无权限态且不发起详情请求。

## 4. 事务与并发

不适用写事务。详情接口是三条只读 SELECT，无锁；WAL 模式读不阻塞写。前端三个请求相互独立，无并发冲突。无跨聚合写。

## 5. 权限与异常

| 异常 | 检测位置 | 返回 | 日志 |
|---|---|---|---|
| 未登录 | 会话中间件（沿用） | 401 | 记路径与结果 |
| 项目不存在 | 详情接口授权检查 | 404 | 记项目 id 与结果 |
| 普通用户未授权 | 详情接口授权检查 | 403 | 记账号、项目、结果 |
| 任务卡不存在或跨项目 | 详情接口归属检查：卡必须属于路径中的 project_id | 404 | 记 task_id 与结果 |
| 数据库错误 | 全局错误处理 | 500 | 记错误类型与堆栈 |

归属检查防跨项目枚举：`task_id` 前缀与 `project_id` 不一致或库中无该卡行，一律 404，不区分原因。

## 6. 验证方法

| AC | 测试入口 | 可观察断言 |
|---|---|---|
| AC-001 | `tests/ui.e2e.mjs` | 树三级渲染、状态图标；点另一张卡后画布标题与详情内容切换 |
| AC-002 | `tests/center-server.test.mjs` | 200 + state/progress/agents/events 字段；unknown 排除；201 条只回 200 条且降序 |
| AC-003 | `tests/center-server.test.mjs` | 未登录 401；未授权 403；卡不存在 404；跨项目 task_id 404 |
| AC-004 | `tests/ui.e2e.mjs` | 四类节点与连线数量；点 Agent 节点详情滚动；点事件两侧高亮；无事件卡显示空文案 |
| AC-005 | `tests/ui.e2e.mjs` | 缩放钳制 0.5–2；刷新后视角复位；四态文案与按钮 |

人工验收：`ego-browser` 打开真实页面，接另一项目的真实上报数据核对树、画布、详情、联动，留截图（用户口述「用另一个项目验证」，2026-11-22）。

### 视觉规格（1:1 基准，提取自参考页面产物）

| 令牌 | 值 |
|---|---|
| 三栏 grid | `296px minmax(0,1fr) 376px`；topbar 底边 1px `--line-strong` |
| 主题 | `--paper:#f4ebe0 --card:#f8f0e6 --line:#ddd3c5 --ink:#1d1b18 --muted:#6f6961`；dark 变体同步定义 |
| 字体 | `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace` |
| 卡片 | 圆角 12px；`inset 0 1px 0 高光, 0 1px 0 落影, 0 10px 22px -16px 深影` |
| 画布区 | 背景 `#faf3e9`；等距网格 pattern + 四周渐隐 mask |
| 立体节点渐变 | 橙 `#fee6cc→#fcd4ad`/`#f9c697→#f3b47f`；绿 `#e2f2d7→#d1e9c2`/`#c3e1b2→#b3d79f`；蓝 `#dfebf9→#cde0f5`/`#bcd3ef→#a9c5e8`；黄 `#fff3d6→#fee7b8`/`#fcdb9c→#f6cd82`；紫 `#f2eaf9→#e6dbf4`/`#d9cbef→#cbbae6` |
| 指标 chip | 圆角 9px；标签+值两行；值 15px/800/tabular-nums |
| 时间线 | 细轨 1.3px；圆点 26px、边 1.3px、11.5px/700 数字 |
| 工具按钮 | 高 30px、圆角 8、`0 1.5px 0` 落影、12px/600 |
| 动效 | 节点入场 tween、连线描画 draw、1.3s 脉冲；无流量动画（非目标） |

## 决策记录

| 决策 | 原则 |
|---|---|
| 自绘 SVG，不引图形库 | 参考页面即自绘 SVG（产物核实：canvas=0、svg=111、手写渐变与 tween）；引库反而达不到 1:1 |
| 详情接口派生 agents/events，不落库 | Q-05 定案 + 单一真相来源：事件表已是事实源，派生视图落库会双写 |
| 事件截断 200 条 | 防单卡超长事件拖垮渲染；200 覆盖任何单卡日常红绿循环量级（经验判断） |
| 树沿用 `/board` 不改 | Q-03 定案；避免为树复制一份数据契约 |
| 视觉令牌抄参考页面产物值 | 用户要求 1:1；提取自 CSS 变量与实体调色板，非目测 |
