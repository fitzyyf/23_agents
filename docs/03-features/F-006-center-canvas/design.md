# F-006 技术设计：中心监听任务画布

> 阶段：P4。责任角色：系统架构师（设计）、前端开发（原型）。
> 视觉基准：参考页面 designed-to-scale 的设计令牌已从其产物提取核对（2026-11-22），用户要求 1:1（口述，2026-11-22）。
> 设计方法：按 §8.3.0 走图优先；自检 diff 于第 8 节留痕。

## 1. 架构与职责

```mermaid
flowchart TB
    subgraph WEB["center-web/src（修改）"]
        APP["App 三栏布局页"] --> TREE["目录树（沿用 /board）"]
        APP --> CANVAS["任务画布（自绘 SVG）"]
        APP --> DETAIL["详情面板"]
        CANVAS --- SEL["selected 状态与联动"]
        SEL --- DETAIL
    end
    APP -->|GET detail| API
    subgraph SERVER["center-server/src/index.mts（修改）"]
        API["任务详情接口"] --> AUTH["会话与授权（沿用）"]
        API --> QRY["三条只读 SELECT"]
    end
    QRY --> DB[("events / task_cards / task_ac")]
```

| 单元 | 一行职责 |
|---|---|
| App 三栏布局页 | 组树、画布、详情三栏；持有 selected 状态 |
| 目录树 | 渲染 `/board` 项目→卡两级树与状态图标 |
| 任务画布 | 按详情数据确定性布局并渲染节点与边；上报点击 |
| 详情面板 | 渲染 AC、Agent、时间线三节；执行滚动定位 |
| 任务详情接口 | 鉴权后聚合三条只读查询，返回 TaskDetail |
| 会话与授权 | 沿用既有中间件，401/403 判定 |
| `harness/` | 不改（上报契约不变） |

## 2. 影响范围

| 类型 | 内容 | 依据 |
|---|---|---|
| 修改模块 | `center-server/src/index.mts`：新增任务详情接口 | Q-04 定案 |
| 修改模块 | `center-web/src/`：App 从骨架扩展为三栏任务画布页 | 本功能主体 |
| 新增契约 | `GET /api/v1/projects/:project_id/tasks/:task_id/detail`，见 `api.md` | Q-04 定案 |
| 不改契约 | `POST /api/v1/events`、`GET /board`、登录、授权接口响应不变 | Q-03、Q-04 定案 |
| 不改数据 | 无新表、无新列、无迁移 | model.md |
| 不改模块 | `harness/` 全部 | 上报契约不变 |

界面风格修正：F-004 设计采用 shadcn/ui 风格；本功能起主看板页改为参考页面视觉系统（暖纸色 + JetBrains Mono + 等距 SVG）。登录页与管理员页暂不重做，沿用现有实现。用户口述「界面效果要达到 1:1」，2026-11-22。

## 3. 接口与数据

接口清单见 `api.md`（唯一来源：第 4 节顺序图消息线）。详情响应数据结构：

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

## 4. 处理逻辑（主流程顺序图）

```mermaid
sequenceDiagram
    participant U as 用户
    participant W as App 三栏页
    participant S as 任务详情接口
    participant A as 会话与授权
    participant D as events/task_cards/task_ac
    U->>W: 点树中任务卡
    W->>S: GET /api/v1/projects/:pid/tasks/:tid/detail
    S->>A: 会话检查
    alt 无会话
        A-->>S: 401
    else 项目不存在
        S-->>W: 404
    else 普通用户未授权
        A-->>S: 403
    else 卡不存在或跨项目
        S-->>W: 404（防枚举，不区分原因）
    else 通过
        S->>D: ① 卡+task_ac → acs（每 AC 取最新 verdict 事件）
        S->>D: ② events 按 task_id → agents（operator 首现升序，排 unknown）
        S->>D: ③ events 按 time 降序 LIMIT 200
        D-->>S: 行集
        S-->>W: 200 TaskDetail
    end
    W->>W: 确定性布局并渲染画布与详情
```

复杂分支另图（画布交互，纯前端）：

```mermaid
sequenceDiagram
    participant U as 用户
    participant C as 任务画布
    participant P as 详情面板
    U->>C: 点节点/时间线条目
    C->>C: selected={kind,id}（高亮）
    C->>P: 滚动定位对应条目
    U->>C: 拖拽/缩放
    C->>C: transform 更新，钳制 0.5–2
    U->>C: 切卡或刷新
    C->>C: selected=null、视角复位
```

图外约束：幂等与重复提交不适用（只读接口，GET 天然幂等）。画布布局算法：节点按数量均布、固定栅格间距、无随机、不落库；SVG 分层 `defs→floor→links→ents→over→hud` 沿用参考页面结构。403 时三栏统一无权限态且不发起详情请求；详情失败不影响树。

## 5. 事务与并发

并入顺序图：三条查询为顺序图 par 语义的独立只读 SELECT（实现顺序执行），无锁、无写事务；WAL 模式读不阻塞写；无跨聚合写。前端树/详情/画布请求相互独立。

## 6. 权限与异常

| 异常（对应主图 alt 片段） | 检测位置 | 返回 | 日志 |
|---|---|---|---|
| 未登录 | 会话中间件（沿用） | 401 | 记路径与结果 |
| 项目不存在 | 详情接口授权检查 | 404 | 记项目 id 与结果 |
| 普通用户未授权 | 详情接口授权检查 | 403 | 记账号、项目、结果 |
| 任务卡不存在或跨项目 | 详情接口归属检查：卡必须属于路径中的 project_id | 404 | 记 task_id 与结果 |
| 数据库错误 | 全局错误处理 | 500 | 记错误类型与堆栈 |

归属检查防跨项目枚举：`task_id` 前缀与 `project_id` 不一致或库中无该卡行，一律 404，不区分原因。

## 7. 验证方法

| AC | 测试入口 | 可观察断言 |
|---|---|---|
| AC-001 | `tests/ui.e2e.mjs` | 树三级渲染、状态图标；点另一张卡后画布标题与详情内容切换 |
| AC-002 | `tests/center-server.test.mjs` | 200 + state/progress/agents/events 字段；unknown 排除；201 条只回 200 条且降序 |
| AC-003 | `tests/center-server.test.mjs` | 未登录 401；未授权 403；卡不存在 404；跨项目 task_id 404 |
| AC-004 | `tests/ui.e2e.mjs` | 四类节点与连线数量；点 Agent 节点详情滚动；点事件两侧高亮；无事件卡显示空文案 |
| AC-005 | `tests/ui.e2e.mjs` | 缩放钳制 0.5–2；刷新后视角复位；四态文案与按钮 |

人工验收：`ego-browser` 打开真实页面，接另一项目的真实上报数据核对树、画布、详情、联动，留截图；按 §15.5 渲染验收核对对齐、换行、留白与遮挡（用户口述「用另一个项目验证」，2026-11-22）。

## 8. 自检留痕（M-8.3.10）

反向派生 diff（顺序图消息 ←→ api.md 接口；类图属性 ←→ 字段表）：

| 派生项 | 来源图 | 结果 |
|---|---|---|
| `GET /…/:task_id/detail` | 主图「GET detail」消息线，唯一接口消息 | api.md 接口数 1 = 图中接口消息数 1，一致 |
| acs/agents/events 字段 | model.md 类图 TaskDetail/AcState/EventItem 属性 | 与第 3 节 TaskDetail 类型逐字段比对，一致 |
| 401/404/403/404 异常分支 | 主图 alt 四分支 | 与第 6 节异常表逐行对应，一致 |
| selected 联动行为 | 交互分支图两条消息 | 与 spec 规则 10–11、AC-004 断言一致 |

未发现不一致，diff 为空。

## 9. 视觉规格（1:1 基准，提取自参考页面产物）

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
| 记法偏离声明 | Mermaid 无原生组件图/活动图语法，用 flowchart 近似并标注（§M-14.0.4）；PlantUML 需 Java 运行时，不值（Occam） |
