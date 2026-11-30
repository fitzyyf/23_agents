# F-004 技术设计：任务中心界面改版

本版按 `spec.md`「界面约束」2026-11-29 修订与 `need.md` 变更记录（D-004-07）重写。画布视角、等距图形与打字机装饰的全部内容删除，由按状态分列的看板视图取代。呈现风格基准为 Linear（linear.app）设计语言、深色默认（用户直接指示，2026-11-29 第四轮；同日第三轮浅色 SaaS 指示由用户改向取代，浅色降为备选令牌组）；呈现钩子按「界面约束」第四次修订落位。服务端接口与数据沿用 `api.md` 与 F-006 `api.md` 契约，本版不新增接口、不改服务端。行为规则 1–13 的服务端语义不变。

## 信息架构线框图

```text
┌ 登录页 login-view ──────────┐   ┌ 首次管理员引导（用户表为空时）──┐
│ 任务中心                     │   │ 任务中心 · 创建管理员          │
│ 账号 [____________]          │   │ 账号 [____________]           │
│ 口令 [____________]          │   │ 口令 [____________]           │
│ [错误文案]                   │   │ 确认口令 [____________]       │
│ 〔登录〕  创建管理员→         │   │ [错误文案] 〔创建管理员〕      │
└─────────────────────────────┘   └───────────────────────────────┘

┌ 看板视图 board-view ───────────────────────────────────────────────┐
│ 顶栏：任务中心 │ 项目[▾] │ [看板│列表] │ 更新 HH:MM:SS〔刷新〕〔更新失败〕│
│       明/暗 · 管理员（仅管理员会话） · 退出                          │
├────────────────────────────────────────────────────────────────────┤
│ stats-strip：任务卡 N │ 未开始 N │ 进行中 N │ 返工 N │ 通过 N │ 总进度 NN% │
│ 图例：○ 未开始  ● 进行中  ! 返工  ✓ 通过                             │
├──────────────┬──────────────┬──────────────┬───────────────────────┤
│ ○ 未开始 (N) │ ● 进行中 (N) │ ! 返工 (N)   │ ✓ 通过 (N)             │ ← 列序固定
│ ┌task-card──┐│ ┌task-card──┐│ ┌task-card──┐│ ┌task-card──────────┐ │
│ │任务卡名    ││ │任务卡名    ││ │任务卡名    ││ │任务卡名            │ │
│ │模块名      ││ │模块名      ││ │模块名      ││ │模块名              │ │
│ │○ 未开始    ││ │● 进行中    ││ │! 返工      ││ │✓ 通过              │ │
│ │进度 NN%    ││ │进度 NN%    ││ │进度 NN%    ││ │进度 NN%            │ │
│ │[███░░░]蓝  ││ │[███░░░]蓝  ││ │[███░░░]蓝  ││ │[███░░░]蓝          │ │
│ │Agent HH:MM:SS││Agent HH:MM:SS││Agent HH:MM:SS││Agent HH:MM:SS  │ │
│ └───────────┘│ └───────────┘│ └───────────┘│ └───────────────────┘ │
└──────────────┴──────────────┴──────────────┴───────────────────────┘
   │ 点击任务卡（看板与列表均可）
   ▼
┌ detail-drawer（右侧滑出）────────────────────────┐
│ 任务卡名            状态 ● 进行中  进度 NN% 〔关闭〕│
│ 验收条件（逐行）：AC 编号 │ 结论图标与文字 │ 时间     │
│ 参与 Agent：Agent 名、Agent 名                     │
│ 关联事情（时间降序，逐行）：时间│操作者│结论│摘要    │
└ Esc 或〔关闭〕收起 ────────────────────────────────┘

┌ 列表视图 list-view ────────────────────────────────────────────────┐
│ 编号 │ 名称 │ 模块 │ 状态 │ 进度 │ 最近事件（六列，列序固定）         │
└────────────────────────────────────────────────────────────────────┘

┌ 管理员页 admin-view（仅管理员会话有入口）───────────────────────────┐
│ 用户：账号 │ 角色                        〔新增〕表单：账号/口令/角色  │
│ 项目授权：项目[▾] │ 用户勾选清单              〔保存〕带乐观锁         │
└────────────────────────────────────────────────────────────────────┘

┌ 四态容器（覆盖看板区域）────────────────────────────────────────────┐
│ state-loading 加载占位 │ state-empty 暂无任务卡                    │
│ state-error 加载失败〔点击重试〕│ state-forbidden 无访问权限         │
└────────────────────────────────────────────────────────────────────┘
```

本图回答页面清单与各屏区块划分：五个屏（登录、引导、看板、管理员、四态展示）加列表视图与详情抽屉，区块、列、按钮与状态按图落位。`N`、`NN%`、`HH:MM:SS` 为格式占位，界面数据全部来自接口。

## 1. 架构与职责

改版只涉及 `center-web/src/` 的前端组件。组件图如下（UML 记法（Mermaid 近似））。

```mermaid
flowchart LR
    subgraph pages["页面组件"]
        AuthView["AuthView 登录与首次引导"]
        BoardPage["BoardPage 看板页"]
        AdminView["AdminView 管理员页"]
    end
    subgraph blocks["看板页部件"]
        Topbar["Topbar 顶栏"]
        StatsStrip["StatsStrip 统计条"]
        Legend["Legend 状态图例"]
        KanbanBoard["KanbanBoard 看板视图"]
        ListView["ListView 列表视图"]
        StateOverlay["StateOverlay 四态容器"]
        DetailDrawer["DetailDrawer 详情抽屉"]
    end
    TaskCard["TaskCard 任务卡"]
    subgraph data["数据层"]
        useBoardData["useBoardData 刷新循环与缓存失效"]
        api["api fetch 客户端与 Cookie 罐"]
    end
    App["App 会话状态与页面切换"] --> AuthView & BoardPage & AdminView
    BoardPage --> Topbar & StatsStrip & Legend & StateOverlay
    Topbar --> KanbanBoard & ListView
    KanbanBoard --> TaskCard
    KanbanBoard & ListView --> DetailDrawer
    BoardPage & AdminView & DetailDrawer --> useBoardData
    useBoardData --> api
    api -->|HTTP| S(("center-server"))
```

组件只纵向依赖，`blocks` 之间不互相引用；`TaskCard` 由 `KanbanBoard` 以属性传入数据与回调。

分层包与依赖方向：

| 层 | 目录与文件 | 依赖 |
|---|---|---|
| 页面层 | `App.tsx`、`AuthView`、`BoardPage`、`AdminView` | 部件层、数据层 |
| 部件层 | `Topbar`、`StatsStrip`、`Legend`、`KanbanBoard`、`ListView`、`TaskCard`、`DetailDrawer`、`StateOverlay` | 数据层产物与回调 |
| 数据层 | `useBoardData.ts`、`api.ts` | `center-server` HTTP |

职责表（每组件一行）：

| 组件 | 职责 |
|---|---|
| `App` | 探测会话；在登录页、看板页、管理员页之间切换 |
| `AuthView` | 登录表单与首次管理员引导表单；展示错误文案 |
| `Topbar` | 项目选择器、视图切换、手动刷新、更新时间、更新失败标识、主题切换、管理员入口、退出 |
| `StatsStrip` | 从 `Board` 推导任务卡总数、四状态计数与总进度 |
| `Legend` | 展示四状态的图标与文字图例 |
| `KanbanBoard` | 按状态四列排布 `TaskCard`，列头带图标、状态名与计数 |
| `TaskCard` | 展示任务卡名、模块名、状态、进度条、参与 Agent、最近事件时间 |
| `ListView` | 六列表格；行点击打开抽屉 |
| `DetailDrawer` | 展示状态、进度、验收条件、参与 Agent、关联事情；Esc 与关闭按钮收起 |
| `AdminView` | 用户列表与新增；项目授权读取与替换 |
| `StateOverlay` | 加载、空、失败、无权限四态容器 |
| `useBoardData` | 5 秒刷新循环、不可见暂停、参与 Agent 缓存失效、过期响应丢弃 |
| `api` | 封装 `fetch`：Cookie 罐、JSON 解析、错误归一 |

命名落点：看板视图、列表视图、详情抽屉、任务卡、参与 Agent、关联事情、项目授权、管理员见 `term.md`；统计条、四态见 `spec.md`「界面约束」。组件英文名仅作代码符号，界面文案一律用中文名。

## 2. 影响范围

| 类型 | 内容 | 依据 |
|---|---|---|
| 重写 | `center-web/src/` 界面组件：`App.tsx`、`api.ts`、`panels.tsx`、`styles.css` 及新增部件文件 | D-004-07 界面改版定案 |
| 删除 | `center-web/src/canvas.tsx`、`scene.tsx`（画布、等距图形与打字机装饰的载体） | D-004-07：画布取消 |
| 新增 | `tests/ui.e2e.mjs`（T-007 范围，本设计给出方案） | AC-005–AC-008 界面验证 |
| 缺陷处置 | 现实现 `center-web/src/styles.css` 中裸类 `.state` 被两处不同组件重复定义（197 行「任务卡状态标记」inline-flex，442 行「四态容器」min-height 320px 虚线框），层叠规则互相污染：状态标记得到块级虚线大框，四态容器得到 inline-flex 与不换行。处理决定：随呈现层重写消除——新样式表不再使用 `.state` 裸类，状态标记改用 `card__state` 等限定类名，四态容器由 `data-state` 钩子与 `state-*` testid 选中 | 端到端点验发现，2026-11-29 第三轮 |
| 措辞 | `api.md` 看板接口 `view` 参数说明改为 `kanban` / `list`，服务端不读取 | 画布取消，视图只在浏览器内生效 |
| 重写 | `ui-prototype.html` 按新信息架构提供静态线框 | 第 8.5 节原型要求 |
| 不改 | `center-server/**`、`tests/center-server.test.mjs`、`model.md`、`spec.md`、`need.md` | 本卡硬约束 |
| 不改 | 登录、会话、授权、事件归纳、进度计算等服务端行为 | 行为规则 1–13 语义不变 |

高风险项无新增：身份权限、库结构与外部契约沿用 2026-11-21 终审结论；界面呈现依据 2026-11-29 改版定案。看板接口契约字段被 `tests/center-server.test.mjs` 锁定，本设计不为看板新增字段。

## 3. 接口与数据

接口清单与图 3 消息一一对应。详情接口契约见 F-006 `api.md`，服务端已实现并有测试覆盖。

| # | 接口 | 用途 | 调用时机 |
|---|---|---|---|
| 1 | `POST /api/v1/bootstrap/admin` | 创建首个管理员 | 引导表单提交 |
| 2 | `POST /api/v1/auth/login` | 登录并签发会话 | 登录表单提交 |
| 3 | `POST /api/v1/auth/logout` | 登出并清除会话 | 顶栏「退出」 |
| 4 | `GET /api/v1/projects` | 项目选择器数据 | 登录后与手动刷新 |
| 5 | `GET /api/v1/projects/:project_id/board` | 看板、列表与统计条数据 | 每 5 秒、手动刷新、抽屉外全部数据源 |
| 6 | `GET /api/v1/projects/:project_id/tasks/:task_id/detail` | 抽屉内容与卡片参与 Agent | 抽屉打开、每轮刷新、缓存失效的卡 |
| 7 | `GET /api/v1/admin/users` | 用户列表与授权勾选清单 | 进入管理员页、维护后 |
| 8 | `POST /api/v1/admin/users` | 新增用户 | 用户表单提交 |
| 9 | `GET /api/v1/admin/projects/:project_id/grants` | 读取授权与乐观锁值 | 选择项目或刷新授权区 |
| 10 | `PUT /api/v1/admin/projects/:project_id/grants` | 替换项目授权 | 授权区「保存」 |

数据结构（字段与类型逐字取自 `api.md` 与 F-006 `api.md`）：

```ts
type CardState = "passed" | "active" | "rework" | "not_started";

type BoardCard = {            // api.md GET /board
  id: string;                 // <project_id>:<feature>:<ac_id>
  name: string;               // 任务卡名，等于 ac_id
  state: CardState;
  progress: number | null;    // null → 页面显示「—」
  passed: number;
  rework: number;
  total: number;
  last_event_time: string | null;
};

type Board = {
  project_id: string;
  board_time: string;         // 服务端计算，不落库
  modules: { code: string; name: string; cards: BoardCard[] }[];
};

type TaskDetail = {           // F-006 api.md detail 接口
  task_id: string;
  name: string;
  state: CardState;
  progress: number | null;
  acs: { ac_id: string; state: CardState; last_time: string | null }[];
  agents: string[];           // operator 去重，排除 unknown，首现升序
  events: {                   // time 降序，最多 200 条
    id: string; time: string; operator: string; type: string;
    ac_id: string | null; verdict: "pass" | "fail" | null; summary: string;
  }[];
};

type KanbanCard = BoardCard & { module: { code: string; name: string }; agents: string[] | null };
type Stats = { total: number; not_started: number; active: number; rework: number; passed: number; overall: number | null };
```

派生值只在前端展示层计算，不改服务端数据：

| 派生值 | 规则 |
|---|---|
| `Stats.total` | 全部任务卡数 |
| `Stats.<state>` | 按 `state` 计数，四值与四列一一对应 |
| `Stats.overall` | Σ`passed` ÷ Σ`total`，百分比四舍五入；无任务卡时为 `null`，显示「—」 |
| `KanbanCard.module` | 卡片所在 `modules` 元素的 `code` 与 `name` |
| `KanbanCard.agents` | 见第 4.1 节缓存失效规则；无事件为空数组，显示「—」 |
| 更新时间 | `board_time` 转本地时间显示时、分、秒 |

## 4. 处理逻辑

主流程顺序图覆盖登录、引导、自动刷新、抽屉与管理员维护（UML 记法，Mermaid `sequenceDiagram`）。

```mermaid
sequenceDiagram
    autonumber
    participant U as 用户或管理员
    participant W as center-web SPA
    participant S as center-server
    opt 首次部署，用户表为空
        U->>W: 提交管理员账号与口令
        W->>S: POST /api/v1/bootstrap/admin
        alt 201
            S-->>W: data(id, username, role)
            W->>S: POST /api/v1/auth/login
            S-->>W: 200，Set-Cookie
        else 409
            S-->>W: conflict
            W-->>U: 提示后回登录
        end
    end
    opt 登录
        U->>W: 提交账号与口令
        W->>S: POST /api/v1/auth/login
        alt 200
            S-->>W: data(username, role)
            W-->>U: role=admin 时显示管理员入口
        else 401 或 422 或 429
            S-->>W: error
            W-->>U: 界面约束文案
        end
    end
    W->>S: GET /api/v1/projects
    S-->>W: 按角色过滤的项目清单
    loop 每 5 秒且页面可见；手动刷新立即执行一轮
        W->>S: GET /api/v1/projects/:project_id/board
        alt 200
            S-->>W: Board
            W->>W: 重算统计条与四列
            par 参与 Agent 缓存失效的卡
                W->>S: GET /tasks/:task_id/detail
                S-->>W: agents，更新卡片
            and 已打开的抽屉
                W->>S: GET /tasks/:task_id/detail
                S-->>W: 抽屉数据，事件时间降序
            end
        else 401
            S-->>W: unauthorized
            W-->>U: 回登录页
        else 403 或 404 或 5xx 或网络失败
            S-->>W: error
            W-->>U: 保留上次数据，显示更新失败标识
        end
    end
    opt 打开详情抽屉
        U->>W: 点击任务卡
        W->>S: GET /tasks/:task_id/detail
        alt 200
            S-->>W: TaskDetail
            W-->>U: 抽屉渲染，Esc 或按钮收起
        else 404
            S-->>W: not_found
            W-->>U: 收起抽屉并刷新看板
        else 403 或 5xx
            S-->>W: error
            W-->>U: 抽屉内显示文案与重试
        end
    end
    opt 管理员维护
        U->>W: 打开管理员页
        W->>S: GET /api/v1/admin/users
        S-->>W: 用户清单
        W->>S: GET /api/v1/admin/projects/:project_id/grants
        S-->>W: user_ids 与 updated_at
        U->>W: 提交新用户
        W->>S: POST /api/v1/admin/users
        alt 201
            S-->>W: data(id, username, role)
        else 409 或 422
            S-->>W: error
            W-->>U: 「账号已存在」或格式文案
        end
        U->>W: 勾选用户并保存授权
        W->>S: PUT /api/v1/admin/projects/:project_id/grants
        alt 200
            S-->>W: data(project_id, granted)
        else 409
            S-->>W: conflict
            W-->>U: 「数据已变更，请刷新」
        else 422 或 404
            S-->>W: error
            W-->>U: 「授权数据格式错误」或「项目不存在」
        end
        U->>W: 退出
        W->>S: POST /api/v1/auth/logout
        S-->>W: 200，清除 Cookie
    end
```

图中 10 条消息与第 3 节接口清单一一对应；登录失败文案、四态与刷新失败标识按第 6 节异常表呈现。

### 4.1 自动刷新节奏

刷新循环由 `useBoardData` 持有，周期 5 秒。页面不可见时暂停计时，恢复可见时立即刷新一轮再恢复计时。手动刷新跳过等待立即执行一轮。

| 规则 | 内容 |
|---|---|
| 刷新范围 | 每轮刷新 `GET /board` 与已打开抽屉的 detail |
| 参与 Agent 缓存 | 缓存键为任务卡 id；`last_event_time` 与 `state` 均未变化且缓存存在时复用；缺失或变化时该轮并发请求 detail；事件变化必然反映在 `last_event_time` |
| 失败处置 | 自动刷新失败保留上次渲染数据，顶栏显示「更新失败」标识；下一轮继续；页面不闪空 |
| 过期响应守卫 | 每轮请求带自增序号，晚到的旧响应丢弃，防止旧数据覆盖新数据 |
| 会话失效 | 刷新收到 401 时切回登录页 |

### 4.2 看板视图

`KanbanBoard` 按 `spec.md` 行为规则 15 呈现。列序固定为未开始、进行中、返工、通过，不随数据变化。每列一个状态。

| 元素 | 内容 |
|---|---|
| 列头 | 状态图标、状态名、该列任务卡数 |
| 卡片 | 任务卡名、模块名、状态（图标 + 文字 + 颜色）、进度（百分比 + 进度条）、参与 Agent、最近事件时间 |
| 进度条 | 单一蓝色填充；无结论显示「—」，无填充 |
| 参与 Agent | 最多显示 2 个名字，超出合并为「+N」；无 Agent 显示「—」 |
| 最近事件时间 | `last_event_time` 转本地时、分、秒；无事件显示「—」 |
| 交互 | 点击卡片打开详情抽屉；卡片可键盘聚焦 |

每列容器带 `data-column="<状态>"` 钩子，取值为接口状态枚举 `not_started`、`active`、`rework`、`passed`（呈现钩子清单见第 9 节）。

### 4.3 列表视图

`ListView` 与看板使用同一份 `Board` 数据。六列固定为编号、名称、模块、状态、进度、最近事件。状态列用图标、文字与颜色，进度列格式与看板一致。行可键盘聚焦，点击行打开同一详情抽屉。

### 4.4 详情抽屉

`DetailDrawer` 从右侧滑出，宽 480px，同一时刻至多一个实例。容器带 `data-drawer="open|closed"` 钩子，随开关切换。数据来自 detail 接口，事件按时间降序（服务端已排序，前端不再排序）。

| 区块 | 内容 |
|---|---|
| 头部 | 任务卡名、状态（图标 + 文字 + 颜色）、进度、「关闭」按钮 |
| 验收条件 | 逐行：`ac_id`、结论图标与文字、最新结论时间；无结论显示「—」 |
| 参与 Agent | 名字列表，全部展示 |
| 关联事情 | 逐行：时间、操作者、结论、摘要；最多 200 条，与接口截断一致 |
| 关闭 | Esc 键或「关闭」按钮；关闭后焦点回到触发卡 |

抽屉打开时随刷新循环每 5 秒更新。detail 请求失败时抽屉内保留已有内容并显示「加载失败」与「点击重试」，只重试该卡；403 显示「无访问权限」；404 表示卡已不存在，收起抽屉并刷新看板。看板区域不因抽屉失败而进入失败态。

### 4.5 统计条

`StatsStrip` 全部由 `Board` 推导，派生公式见第 3 节。展示任务卡总数、四个状态计数与总进度，单项格式为「标签 + 数值」。无任务卡时总数与各计数为 0，总进度显示「—」。

### 4.6 界面四态

`StateOverlay` 覆盖看板区域，四态互斥，每个容器带 `data-state="loading|empty|error|forbidden"` 钩子。首次进入与切换项目时显示加载占位；10 秒未返回转失败态。失败与无权限文案逐字取自 `spec.md`「异常边界」。

| 容器 | 触发 | 文案与按钮 |
|---|---|---|
| `state-loading` | 看板请求未返回 | 加载占位，不显示任务卡，无按钮 |
| `state-empty` | 200 且无任务卡 | 「暂无任务卡」，无按钮 |
| `state-error` | 500、网络失败或 10 秒超时 | 「加载失败」+「点击重试」；重试保持当前项目与视图 |
| `state-error`（404） | 看板项目不存在 | 「项目不存在」+「点击重试」；重试重拉项目清单与看板 |
| `state-forbidden` | 403 | 「无访问权限」，无按钮 |

看板 404 复用失败容器并改文案，`data-testid` 清单保持规格固定的四态命名。

### 4.7 登录页与首次管理员引导

`AuthView` 一屏一表单。登录模式含账号、口令与「登录」主按钮；引导模式含账号、口令、确认口令与「创建管理员」主按钮。两模式用文字链接互切。用户表为空时引导可用；提交成功后直接登录进入看板。引导返回 409 表示系统已初始化，提示后回登录模式。

### 4.8 管理员页

`AdminView` 只在 `role=admin` 会话渲染，普通用户无入口。页面分用户与项目授权两区，实心主操作只有「新增」一个。

| 区块 | 元素 | 行为 |
|---|---|---|
| 用户 | 表格：账号、角色（接口不含口令） | 「新增」打开户表单：账号、口令、角色；提交调接口 8；409 显示「账号已存在」，422 显示格式文案 |
| 项目授权 | 项目选择器（接口 4 全量）+ 用户勾选清单（接口 7 与接口 9 求交集状态） | 「保存」调接口 10，携带 `expected_updated_at` = 授权区当前 `updated_at`；409 显示「数据已变更，请刷新」并重拉授权；404 显示「项目不存在」；422 显示「授权数据格式错误」 |

首次授权场景：项目无授权行时 `expected_updated_at` 传空字符串，服务端只在已有值时比较（2026-11-21 U-007 定案）。

## 5. 事务与并发

本版不引入新事务。全部界面请求为读请求或沿用既有服务端事务的写请求：授权替换沿用服务端「替换授权 + 审计」单事务与乐观锁，409 由前端呈现；事件接收事务在 `center-server` 内，与本设计无关。前端并发控制只有两项：同一任务卡同一周期至多一个未完成 detail 请求；过期响应按序号丢弃。并发写竞争只发生在管理员授权替换，处置见第 6 节。

## 6. 权限与异常

服务端返回与日志不变（见原设计第 5 节与 `spec.md`「异常边界」）。本表定义前端呈现。

| 服务端返回 | 前端呈现 | 依据 |
|---|---|---|
| 未登录或会话过期（401） | 切到登录页 `login-view` | spec 异常边界 |
| 未授权项目（403） | `state-forbidden`「无访问权限」 | AC-006 |
| 看板项目不存在（404） | `state-error` 容器，文案「项目不存在」+「点击重试」 | spec 异常边界；容器复用为工程决定 |
| 看板 500、网络失败、10 秒超时 | `state-error`「加载失败」+「点击重试」 | AC-006；超时值为 2026-11-21 U-003 定案 |
| 自动刷新请求失败 | 保留上次数据，顶栏「更新失败」标识，恢复后自动继续 | spec 行为规则 16、异常边界 |
| 登录字段格式错误（422） | 「账号或口令格式错误」 | spec 异常边界 |
| 登录失败（401） | 「账号或口令错误」，不区分账号不存在与口令错误 | spec 行为规则 5 |
| 账号锁定（429） | 「账号已锁定，请稍后重试」 | spec 异常边界 |
| 引导重复初始化（409） | 「任务中心已初始化」，返回登录模式 | api.md 引导接口状态码 |
| 新增用户重复（409） | 「账号已存在」 | spec 异常边界 |
| 新增用户字段错误（422） | 「账号或口令格式错误」 | 字段同登录，文案复用为工程决定 |
| 授权乐观锁冲突（409） | 「数据已变更，请刷新」，重拉授权 | spec 异常边界 |
| 授权字段错误或用户不存在（422） | 「授权数据格式错误」 | spec 异常边界 |
| 授权或看板项目不存在（404，管理员页） | 「项目不存在」 | spec 异常边界 |
| 抽屉 detail 失败 | 抽屉内「加载失败」+「点击重试」；403 显示「无访问权限」；404 收起抽屉并刷新看板 | 工程决定，看板区域不受影响 |

前端不读取源码、diff、文件内容、口令或密钥；页面只渲染接口返回字段（AC-007）。日志归服务端，前端只呈现文案。

## 7. 验证方法

| AC | 测试入口 | 可观察断言 |
|---|---|---|
| AC-001–AC-004 | `tests/center-server.test.mjs` | 服务端不变，入口与断言不变，本卡不触碰 |
| AC-005 | `tests/center-server.test.mjs` + `tests/ui.e2e.mjs`（`UI_FOCUS=AC-005`） | 接口 state 与 progress 不变；浏览器断言看板卡 ✓ 通过 100%、○ 未开始 —、模块名、参与 Agent、最近事件时间渲染 |
| AC-006 | `tests/ui.e2e.mjs`（`UI_FOCUS=AC-006`） | 加载占位、空态、失败态与无权限态的文案与按钮 |
| AC-007 | 两个测试文件（`UI_FOCUS=AC-007` 跑界面侧） | 服务端字段白名单不变；页面文本扫描无源码、diff、口令、密钥；界面无内置演示数据 |
| AC-008 | `tests/center-server.test.mjs` + `tests/ui.e2e.mjs`（`UI_FOCUS=AC-008`） | 维护与审计不变；浏览器断言管理员新增用户流程、授权替换流程、普通用户无管理员入口 |

`tests/ui.e2e.mjs` 测试方案：

1. 前置：`cd center-server && npm run build` 产出 `dist/index.mjs`；`cd center-web && npm run build` 产出 `dist/`。
2. 服务端：测试进程内 import `createServer`，传临时 SQLite 路径与令牌，`listen(0)` 取随机端口，结束 `close`。
3. 页面：jsdom 读取 `center-web/dist/index.html` 并加载打包脚本，`window.location` 指向服务端口。
4. Cookie 罐：包装 `window.fetch`，请求带罐内 `center_session`，响应捕获 `Set-Cookie` 回罐；jsdom 不自动管理 Cookie，由包装层负责。
5. 数据准备：用 Bearer 令牌 `POST /api/v1/events` 注入 task 与 step 事件（AC-005、AC-007）；用管理员会话调维护接口注入用户与授权（AC-008）；AC-006 以替换 `window.fetch` 模拟 500、延迟与 403。
6. 聚焦：`UI_FOCUS` 环境变量取 `AC-005`–`AC-008`，只执行对应用例，命令与 `.fxcode/task.json` acceptance 一致。
7. 断言：以 `data-testid` 定位容器，逐字断言文案与图标；刷新间隔从常量读取以便测试覆写，用例不依赖长睡眠。

命令：

| 命令 | 用途 |
|---|---|
| `cd center-server && npm run build` | 编译服务端，e2e 前置 |
| `cd center-web && npm run build` | Vite 构建前端产物 |
| `cd center-web && npm run typecheck` | 前端类型检查 |
| `npm test`（根目录） | harness 回归 |
| `env UI_FOCUS=<AC> node --test --test-reporter=./.fxcode/test-reporter.mjs tests/ui.e2e.mjs` | 逐 AC 界面用例 |

人工验收：浏览器打开真实页面，逐项操作登录、引导、切换项目、看板与列表切换、抽屉开关（Esc 与按钮）、管理员维护、隐藏页面验证刷新暂停，留截图（第 15.5 节渲染验收）。

## 8. 设计令牌

深色为默认主题，基准为 Linear（linear.app）设计语言（用户直接指示，2026-11-29 第四轮）：低明度中性底，层级用半透明白叠加表达，1 px 细边框，克制的品牌紫蓝点缀，柔和状态色，Inter/system 字族紧凑排版，卡片小圆角，悬停轻微提亮，过渡 150 ms 级。禁用插画、等距图形、大渐变与装饰动画。浅色为备选主题令牌组，经 `html[data-theme]` 切换。

分层与底色（半透明白叠加，不用实色块）：

| 令牌 | 深色（默认） | 用途 |
|---|---|---|
| `--bg` | `#08090a` | 页面底色（低明度中性） |
| `--surface-1` | `rgba(255,255,255,.02)` | 顶栏、统计条一级表面 |
| `--surface-2` | `rgba(255,255,255,.04)` | 卡片、面板表面 |
| `--surface-3` | `rgba(255,255,255,.06)` | 悬停、激活、嵌套表面 |
| `--border` | `rgba(255,255,255,.08)` | 1 px 边框；细分隔线可降至 `.06` |
| `--text` | `#e8e9ea` | 主文字 |
| `--muted` | `#8a8f98` | 次文字、表头、占位 |

点缀色（品牌紫蓝，克制使用）：

| 令牌 | 值 | 用途 |
|---|---|---|
| `--accent` | `#5e6ad2` | 主按钮、进度条、焦点环、链接、激活态 |
| `--accent-hover` | `#6d77dd` | 主按钮悬停 |
| `--accent-soft` | `rgba(94,106,210,.16)` | 选中底、图例底 |
| `--accent-ink` | `#ffffff` | 主按钮文字 |

进度条使用单一蓝色：全站唯一蓝调即 `--accent`（品牌紫蓝），进度条与主操作共用，不引入第二种蓝。

状态色（柔和，只用于状态标记，不作分类色）：

| 状态 | 图标 | 前景色 | 软底（点缀） |
|---|---|---|---|
| 通过 | ✓ | `#4cb782` | `rgba(76,183,130,.12)` |
| 进行中 | ● | `#f2994a` | `rgba(242,153,74,.12)` |
| 返工 | ! | `#eb5757` | `rgba(235,87,87,.12)` |
| 未开始 | ○ | `#8a8f98` | `rgba(138,143,152,.12)` |

排版与间距（紧凑）：

| 项 | 值 | 用途 |
|---|---|---|
| 字族 | `Inter`、`system-ui`、`-apple-system`、`"Segoe UI"`、`"PingFang SC"`、`"Microsoft YaHei"` | 标题字重 600，负字距 -0.01em |
| 字号 | 12 px 辅助与表头；13 px 正文基准；卡片名 13 px（500）；区块标题 14 px（600）；页面标题 16 px（600） | 行高 1.5（紧凑）；数字用等宽数字 |
| 间距 | 4 px 基数：8、12、16、20、24 | 卡片内边距 12/16，面板内边距 16，区块间 20/24 |
| 圆角 | 卡片与面板 8 px；按钮、输入等控件 6 px | 状态标记 999 px 圆角胶囊 |
| 悬停 | 表面叠加提亮约 +2%（一级表面悬停至二级，卡片悬停至三级） | 配合 1 px 边框，不加彩色悬停 |
| 过渡 | `150 ms ease`，作用于背景、边框、透明度 | 不用装饰动画 |
| 浮层 | 抽屉等浮层另加 `0 8px 24px rgba(0,0,0,.32)` 级阴影 | 卡片分层只靠表面叠加与细边框 |
| 主操作 | 每屏一个实心主按钮（`--accent` 底白字，圆角 6 px） | 次操作为描边按钮或文字按钮 |

备选主题（浅色令牌组，`html[data-theme="light"]`，令牌层级与深色组同名）：

| 令牌 | 浅色（备选） |
|---|---|
| `--bg` | `#f7f8f8` |
| `--surface-1` | `rgba(0,0,0,.02)` |
| `--surface-2` | `rgba(0,0,0,.03)` |
| `--surface-3` | `rgba(0,0,0,.05)` |
| `--border` | `rgba(0,0,0,.08)` |
| `--text` | `#1c1c1f` |
| `--muted` | `#6b6f76` |
| `--accent` / `--accent-hover` / `--accent-soft` | `#5e6ad2` / `#4f5ac2` / `rgba(94,106,210,.12)` |
| 状态前景色（通过/进行中/返工/未开始） | `#2f9e66` / `#c96f14` / `#d14343` / `#6b6f76` |
| 状态软底 | 各前景色 12% 透明度同色 |
| 浮层阴影 | `0 8px 24px rgba(0,0,0,.12)` |

## 9. 呈现钩子

呈现钩子是页面 DOM 上的固定属性，与 `spec.md`「界面约束」2026-11-29 第四次修订逐字一致。钩子供样式选择器与测试定位使用，不承载业务数据，不新增接口字段，服务端不读取。

| 钩子 | 落位 | 取值 |
|---|---|---|
| `html[data-theme]` | 根元素 | `dark`（默认）/ `light`（切换浅色后） |
| `data-column` | 看板列容器（每列一个） | `not_started` / `active` / `rework` / `passed` |
| `data-state` | 四态容器 | `loading` / `empty` / `error` / `forbidden` |
| `data-drawer` | 详情抽屉容器 | `open` / `closed`，随开关切换 |
| `data-panel` | 管理员视图容器 | `admin`（常驻属性） |

呈现钩子使四条 AC 的界面用例在旧实现上合法转红：AC-005–AC-008 的 e2e 断言以钩子定位目标（如 `html[data-theme="dark"]` 为默认、`[data-column="passed"]` 列内的任务卡、`[data-state="error"]` 容器内文案、`[data-drawer="open"]` 时抽屉可见）。旧实现（`center-web/src` 现状）初始 DOM 不带 `data-theme` 属性（仅在用户切换后才写入），也不含 `data-column`、`data-state`、`data-drawer`、`data-panel` 任何容器钩子；断言默认主题与钩子定位的用例在旧 DOM 上全部命中不到目标，以预期断言失败收场——失败来自断言本身而非执行错误，满足 gate 红证据条件；T-007 的 red 阶段由此成立。重写落地后，同一批用例在带钩子的新 DOM 上转绿。

## 10. data-testid 映射

清单与 `spec.md`「界面约束」逐字一致，不新增。

| data-testid | 容器 | 出现条件 |
|---|---|---|
| `login-view` | `AuthView` 根容器 | 未登录 |
| `board-view` | 看板四列区域 | 看板模式且数据就绪 |
| `list-view` | 列表表格区域 | 列表模式且数据就绪 |
| `task-card` | 单张任务卡元素 | 看板每卡一个 |
| `detail-drawer` | 抽屉容器 | 打开时存在 |
| `stats-strip` | 统计条 | 数据就绪 |
| `admin-view` | 管理员页根容器 | 管理员页 |
| `state-loading` | 加载容器 | 看板请求未返回 |
| `state-empty` | 空态容器 | 200 且无任务卡 |
| `state-error` | 失败容器 | 500、网络失败、超时或 404 |
| `state-forbidden` | 无权限容器 | 403 |

四态容器覆盖看板区域，与 `board-view`、`list-view`、`stats-strip` 互斥显示；`detail-drawer` 独立于四态之外。

## 11. 决策记录

| 决策 | 原则或依据 |
|---|---|
| 取消画布、等距图形与打字机装饰，改按状态四列看板 | D-004-07（用户 2026-11-29 直接指示）；need.md 变更记录 |
| 呈现风格基准定为 Linear 深色（`#08090a` 低明度底、半透明白分层表面、1 px 细边框、紫蓝 `#5e6ad2` 点缀、柔和状态色、Inter 13 px 紧凑负字距、6–8 px 小圆角、悬停提亮、150 ms 过渡），浅色仅作备选令牌组 | 用户直接指示（2026-11-29 第四轮改向，取代同日第三轮浅色 SaaS 指示）；`spec.md`「界面约束」第四次修订 |
| 全站引入呈现钩子（`data-theme` 默认 `dark`、`data-column`、`data-state`、`data-drawer`、`data-panel`） | `spec.md`「界面约束」第四次修订；使 AC-005–AC-008 的 e2e 在无钩子且初始无 `data-theme` 的旧实现上合法转红（第 9 节） |
| 现实现 `.state` 裸类两处定义冲突，随呈现层重写消除，新样式不复用裸类 | 端到端点验发现；新样式以 `data-state` 钩子与限定类名取代 |
| 服务端接口与数据零改动 | 本卡硬约束；board 与 detail 契约已实现并有测试锁定 |
| 卡片参与 Agent 用 detail 接口合成，按 `last_event_time` 失效缓存 | board 契约字段被测试锁定，无 agents 字段；事件变化必然改变 `last_event_time`，避免每周期 O(N) 全量请求 |
| 统计条总进度 = Σ`passed` ÷ Σ`total` | `model.md` 进度规则跨卡同口径延伸；无任务卡显示「—」 |
| 视图切换状态只存浏览器内存，不持久化 | spec 行为规则 14 同一份数据；延续 2026-11-21 U-008 精神 |
| api.md 的 `view` 参数改记 `kanban` / `list`，服务端不读取 | 改版措辞更新；服务端现状不读取该参数，任意取值返回同一份 JSON |
| 抽屉宽 480px、单实例、Esc 与按钮关闭、焦点回落 | spec 界面约束；尺寸与焦点为工程决定 |
| 看板 404 复用 `state-error` 容器并改文案 | spec 异常边界要求显示「项目不存在」；四态 testid 清单固定 |
| 刷新循环 5 秒、不可见暂停、恢复即刷、失败保留数据 | spec 行为规则 16 与异常边界；10 秒加载超时沿用 U-003 定案 |
| 前端不计算业务结论，只做展示派生 | 进度与状态由服务端计算，不信任前端 |

## 12. 自检留痕

| 自检项 | 结果 |
|---|---|
| 呈现钩子 ↔ spec 对照 | 五个钩子的落位与取值逐字对齐「界面约束」2026-11-29 第四次修订；原型已内嵌全部钩子 |
| 接口清单 ↔ 图 3 消息互逆 | 10 条接口全部能在顺序图中定位到消息，无图外接口 |
| 页面清单 ↔ 图 1 线框互逆 | 登录、引导、看板、列表、抽屉、管理员、四态均在线框中可达，无图外页面 |
| 字段来源 | `BoardCard`、`Board`、`TaskDetail` 逐字取自 `api.md` 与 F-006 `api.md`；派生字段在「接口与数据」标注，无凭空字段 |
| 图数量 | 3 张（线框、组件图、顺序图），不超每特性 4 张上限 |
| 名称一致性 | 图内中文与 `term.md`、`spec.md` 一致；英文仅为代码符号 |
