/* 看板页部件层：Topbar、StatsStrip、Legend、KanbanBoard、ListView、TaskCard、
   DetailDrawer、StateOverlay。部件只纵向依赖，互不引用（design.md「架构与职责」）。
   命名落点：看板视图、列表视图、详情抽屉、任务卡、参与 Agent、关联事情、统计条、四态。 */

import { useEffect } from "react";
import {
  Boxes,
  Circle,
  CircleCheck,
  CircleDot,
  Clock,
  Folder,
  Gauge,
  History,
  Layers,
  List,
  ListChecks,
  LogOut,
  RefreshCw,
  RotateCcw,
  Shield,
  SquareKanban,
  SunMoon,
  Users,
  X,
} from "lucide-react";
import type { Board, BoardCard, CardState, TaskDetail } from "./api";
import type { BoardData, BoardStatus } from "./useBoardData";

/* 图标：lucide-react，16px、strokeWidth 1.75，颜色经 .icon 类取 muted/accent 语义变量
   （design.md 8；不新造色值）。规格契约的状态符号（✓ ● ! ○，StateMark）不使用本体系。 */
const ICON_PROPS = { className: "icon", size: 16, strokeWidth: 1.75 } as const;

const STATE_META: Record<CardState, { icon: string; text: string; tone: string }> = {
  passed: { icon: "✓", text: "通过", tone: "passed" },
  active: { icon: "●", text: "进行中", tone: "active" },
  rework: { icon: "!", text: "返工", tone: "rework" },
  not_started: { icon: "○", text: "未开始", tone: "not_started" },
};

/* 列序固定：未开始、进行中、返工、通过（规则 15） */
const COLUMN_ORDER: CardState[] = ["not_started", "active", "rework", "passed"];

/* RFC 3339 UTC → 本地时、分、秒；空值显示「—」 */
export function hhmmss(iso: string | null | undefined): string {
  if (!iso)
    return "—";
  const at = new Date(iso);
  if (Number.isNaN(at.getTime()))
    return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`;
}

/* 状态同时用图标、文字和颜色表达（界面约束），颜色不单独传递状态。
   限定类名 .card__state（design.md 第 2 节缺陷处置：不再使用 .state 裸类）。 */
export function StateMark({ state }: { state: CardState }) {
  const meta = STATE_META[state];
  return (
    <span className={`card__state card__state--${meta.tone}`}>
      <span className="card__state-icon" aria-hidden="true">{meta.icon}</span>
      <span className="card__state-text">{meta.text}</span>
    </span>
  );
}

function toggleTheme() {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
}

export function Topbar(props: {
  data: BoardData;
  role: "admin" | "user";
  onOpenAdmin: () => void;
  onLogout: () => void;
}) {
  const { data, role, onOpenAdmin, onLogout } = props;
  return (
    <header className="topbar">
      <span className="topbar__brand"><Boxes {...ICON_PROPS} />任务中心</span>
      <label className="topbar__field">
        <span>项目</span>
        <select
          className="topbar__select"
          value={data.projectId ?? ""}
          onChange={(e) => data.setProjectId(e.target.value)}
        >
          {data.projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <div className="topbar__views" role="group" aria-label="视图切换">
        <button
          type="button"
          className="topbar__viewbtn"
          aria-pressed={data.view === "kanban"}
          onClick={() => data.setView("kanban")}
        ><SquareKanban {...ICON_PROPS} />看板</button>
        <button
          type="button"
          className="topbar__viewbtn"
          aria-pressed={data.view === "list"}
          onClick={() => data.setView("list")}
        ><List {...ICON_PROPS} />列表</button>
      </div>
      <span className="topbar__updated">更新 {hhmmss(data.updatedAt)}</span>
      {data.updateFailed && <span className="topbar__stale">更新失败</span>}
      <button type="button" className="btn btn--ghost" onClick={data.refresh}><RefreshCw {...ICON_PROPS} />刷新</button>
      <span className="topbar__spacer" />
      <button type="button" className="btn btn--ghost" onClick={toggleTheme}><SunMoon {...ICON_PROPS} />明/暗</button>
      {role === "admin" && (
        <button type="button" className="btn btn--ghost" onClick={onOpenAdmin}><Shield {...ICON_PROPS} />管理员</button>
      )}
      <button type="button" className="btn btn--ghost" onClick={onLogout}><LogOut {...ICON_PROPS} />退出</button>
    </header>
  );
}

/* 统计条全部由 Board 推导（design.md 4.5）：Σpassed ÷ Σtotal，无任务卡时为 null 显示「—」 */
const STATS_ICONS: Record<"total" | CardState | "overall", typeof Layers> = {
  total: Layers,
  not_started: Circle,
  active: CircleDot,
  rework: RotateCcw,
  passed: CircleCheck,
  overall: Gauge,
};

export function StatsStrip({ board }: { board: Board }) {
  const cards = board.modules.flatMap((m) => m.cards);
  const count = (state: CardState) => cards.filter((c) => c.state === state).length;
  const passedSum = cards.reduce((sum, c) => sum + c.passed, 0);
  const totalSum = cards.reduce((sum, c) => sum + c.total, 0);
  const overall = totalSum === 0 ? null : Math.round((passedSum / totalSum) * 100);
  const item = (key: "total" | CardState | "overall", label: string, value: string | number) => {
    const Glyph = STATS_ICONS[key];
    return (
      <span className="stats__item">
        <Glyph {...ICON_PROPS} />
        <span className="stats__label">{label}</span>
        <span className="stats__value">{value}</span>
      </span>
    );
  };
  return (
    <div className="stats" data-testid="stats-strip">
      {item("total", "任务卡", cards.length)}
      {item("not_started", "未开始", count("not_started"))}
      {item("active", "进行中", count("active"))}
      {item("rework", "返工", count("rework"))}
      {item("passed", "通过", count("passed"))}
      {item("overall", "总进度", overall === null ? "—" : `${overall}%`)}
    </div>
  );
}

export function Legend() {
  return (
    <div className="legend" aria-label="状态图例">
      {COLUMN_ORDER.map((state) => (
        <StateMark key={state} state={state} />
      ))}
    </div>
  );
}

/* 任务卡：任务卡名、模块名、状态、进度、参与 Agent、最近事件时间（规则 15、design.md 4.2） */
export function TaskCard(props: {
  card: BoardCard;
  moduleName: string;
  agents: string[] | null;
  onOpen: (taskId: string) => void;
}) {
  const { card, moduleName, agents, onOpen } = props;
  const agentText = agents === null || agents.length === 0
    ? "—"
    : agents.slice(0, 2).join("、") + (agents.length > 2 ? ` +${agents.length - 2}` : "");
  return (
    <article
      className="task-card"
      data-testid="task-card"
      tabIndex={0}
      onClick={() => onOpen(card.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ")
          onOpen(card.id);
      }}
    >
      <h3 className="task-card__name">{card.name}</h3>
      <span className="task-card__module"><Folder {...ICON_PROPS} />{moduleName}</span>
      <div className="task-card__row">
        <StateMark state={card.state} />
        <span className="task-card__progress">{card.progress === null ? "—" : `${card.progress}%`}</span>
      </div>
      {/* 进度条单一蓝色填充；无结论显示「—」且无填充 */}
      <span className="task-card__bar" aria-hidden="true">
        <span className="task-card__barfill" style={{ width: `${card.progress ?? 0}%` }} />
      </span>
      <div className="task-card__foot">
        <span className="task-card__agents"><Users {...ICON_PROPS} />{agentText}</span>
        <span className="task-card__time"><Clock {...ICON_PROPS} />{hhmmss(card.last_event_time)}</span>
      </div>
    </article>
  );
}

export function KanbanBoard(props: { data: BoardData; onOpen: (taskId: string) => void }) {
  const { data, onOpen } = props;
  const board = data.board;
  if (!board)
    return null;
  const entries = board.modules.flatMap((m) => m.cards.map((card) => ({ card, module: m })));
  return (
    <div className="board" data-testid="board-view">
      {COLUMN_ORDER.map((state) => {
        const column = entries.filter((entry) => entry.card.state === state);
        return (
          <section key={state} className="board__col" data-column={state}>
            <header className="board__colhead">
              {(() => {
                const Glyph = STATS_ICONS[state];
                return <Glyph {...ICON_PROPS} />;
              })()}
              <StateMark state={state} />
              <span className="board__colcount">{column.length}</span>
            </header>
            <div className="board__cards">
              {column.map((entry) => (
                <TaskCard
                  key={entry.card.id}
                  card={entry.card}
                  moduleName={entry.module.name}
                  agents={data.agentsFor(entry.card.id)}
                  onOpen={onOpen}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* 列表视图与看板同一份 Board 数据，六列固定（规则 14、design.md 4.3） */
export function ListView(props: { data: BoardData; onOpen: (taskId: string) => void }) {
  const { data, onOpen } = props;
  const board = data.board;
  if (!board)
    return null;
  const rows = board.modules.flatMap((m) => m.cards.map((card) => ({ card, module: m })));
  return (
    <div className="list" data-testid="list-view">
      <table className="list__table">
        <thead>
          <tr>
            <th>编号</th><th>名称</th><th>模块</th><th>状态</th><th>进度</th><th>最近事件</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((entry) => (
            <tr
              key={entry.card.id}
              className="list__row"
              tabIndex={0}
              onClick={() => onOpen(entry.card.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter")
                  onOpen(entry.card.id);
              }}
            >
              <td>{entry.card.id}</td>
              <td>{entry.card.name}</td>
              <td>{entry.module.name}</td>
              <td><StateMark state={entry.card.state} /></td>
              <td>{entry.card.progress === null ? "—" : `${entry.card.progress}%`}</td>
              <td>{hhmmss(entry.card.last_event_time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* 详情抽屉：右侧滑出，宽 480px，同一时刻至多一个；容器常驻并带 data-drawer="open|closed"
   钩子随开关切换（design.md 第 9 节），closed 时不渲染内容且不可见。
   事件按服务端返回的时间降序（不再排序），Esc 或「关闭」收起。 */
export function DetailDrawer({ drawer }: { drawer: BoardData["drawer"] }) {
  const detail: TaskDetail | null = drawer.detail;
  const open = drawer.taskId !== null;
  const close = drawer.close;
  useEffect(() => {
    if (!open)
      return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape")
        close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);
  return (
    <aside
      className="drawer"
      data-testid="detail-drawer"
      data-drawer={open ? "open" : "closed"}
      role="dialog"
      aria-label="任务卡详情"
    >
      {open && (
        <>
          <header className="drawer__head">
            <h2 className="drawer__title">{detail?.name ?? drawer.taskId}</h2>
            {detail && <StateMark state={detail.state} />}
            {detail && (
              <span className="drawer__progress">{detail.progress === null ? "—" : `${detail.progress}%`}</span>
            )}
            <button type="button" className="btn btn--ghost" onClick={drawer.close}><X {...ICON_PROPS} />关闭</button>
          </header>
          {drawer.status === "error" && (
            <div className="drawer__alert" role="alert">
              <span>加载失败</span>
              <button type="button" className="btn btn--ghost" onClick={drawer.retry}>点击重试</button>
            </div>
          )}
          {drawer.status === "forbidden" && (
            <div className="drawer__alert" role="alert">
              <span>无访问权限</span>
            </div>
          )}
          {detail && (
            <>
              <section className="drawer__section">
                <h3><ListChecks {...ICON_PROPS} />验收条件</h3>
                {detail.acs.map((ac) => (
                  <div key={ac.ac_id} className="drawer__ac">
                    <span className="drawer__ac-id">{ac.ac_id}</span>
                    <StateMark state={ac.state} />
                    <span className="drawer__ac-time">{hhmmss(ac.last_time)}</span>
                  </div>
                ))}
              </section>
              <section className="drawer__section">
                <h3><Users {...ICON_PROPS} />参与 Agent</h3>
                <p className="drawer__agents">{detail.agents.length === 0 ? "—" : detail.agents.join("、")}</p>
              </section>
              <section className="drawer__section">
                <h3><History {...ICON_PROPS} />关联事情</h3>
                {detail.events.map((ev) => (
                  <div key={ev.id} className="drawer__event">
                    <span className="drawer__event-time">{hhmmss(ev.time)}</span>
                    <span className="drawer__event-operator">{ev.operator}</span>
                    <span className="drawer__event-verdict">
                      {ev.verdict === "pass" ? "✓ 通过" : ev.verdict === "fail" ? "! 返工" : "—"}
                    </span>
                    <span className="drawer__event-summary">{ev.summary}</span>
                  </div>
                ))}
              </section>
            </>
          )}
        </>
      )}
    </aside>
  );
}

/* 四态容器覆盖看板区域，与 board-view、list-view、stats-strip 互斥（design.md 4.6、9）。
   容器带 data-state="loading|empty|error|forbidden" 钩子；看板 404 复用 error 容器改文案。 */
export function StateOverlay(props: {
  status: BoardStatus;
  onRetry: () => void;
  onReloadAll: () => void;
}) {
  const { status, onRetry, onReloadAll } = props;
  if (status === "ok")
    return null;
  const hookState = status === "notfound" ? "error" : status;
  const testid = `state-${hookState}`;
  const message = status === "loading" ? "加载中…"
    : status === "empty" ? "暂无任务卡"
    : status === "forbidden" ? "无访问权限"
    : status === "notfound" ? "项目不存在"
    : "加载失败";
  const needsRetry = status === "error" || status === "notfound";
  return (
    <div data-testid={testid} data-state={hookState}>
      <p>{message}</p>
      {needsRetry && (
        <button type="button" className="btn btn--primary" onClick={status === "notfound" ? onReloadAll : onRetry}>
          点击重试
        </button>
      )}
    </div>
  );
}
