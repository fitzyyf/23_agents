import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import type { Board, BoardCard, TaskDetail } from "./api";
import { Tree, Guide } from "./panels";
import { Canvas, VB, clampZoom } from "./canvas";
import type { Camera, Selection } from "./canvas";
import { Defs, IsoBox, IsoGrid, PillOver, Typewriter, STATE } from "./scene";

/* 三栏任务画布页:spec 规则 1–13。
   树 ← /board(不变);详情 ← detail 接口;画布 ← 详情数据。
   四态:树/画布/详情各自挂;403 三栏统一且不再发详情请求(spec 规则 12)。 */

type LoadStatus = "loading" | "ok" | "error" | "empty" | "forbidden" | "notfound";

/* /board HTTP 状态 → 树状态(spec 四态覆盖表) */
function boardStatus(status: number, data: Board | null): LoadStatus {
  if (status === 0 || status >= 500) return "error";
  if (status === 401) return "error"; /* 会话失效回到登录由 App 级处理 */
  if (status === 403) return "forbidden";
  if (status === 404) return "notfound";
  if (data && data.modules.every((m) => m.cards.length === 0)) return "empty";
  return "ok";
}

function detailStatus(status: number): LoadStatus {
  if (status === 0 || status >= 500) return "error";
  if (status === 403) return "forbidden";
  if (status === 404) return "empty";
  return "ok";
}

/* 登录 / 首次引导(bootstrap admin) */
function AuthView({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "bootstrap">("login");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      if (mode === "bootstrap") {
        if (password !== confirm) {
          setError("两次口令不一致");
          setBusy(false);
          return;
        }
        const res = await fetch("/api/v1/bootstrap/admin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
        });
        if (res.status !== 201 && res.status !== 200) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          setError(body.error ?? `bootstrap 失败(${res.status})`);
          setBusy(false);
          return;
        }
      }
      const login = await api.login(username, password);
      if (login.status === 200) onDone();
      else setError(login.error === "invalid_credentials" ? "账号或口令错误" : `登录失败(${login.status})`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <form className="auth__card" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="auth__brand">23 · 任务中心</div>
        <div className="auth__hint">
          {mode === "login" ? "登录后进入看板" : "首次使用:创建管理员账号"}
        </div>
        <div className="auth__field">
          <label htmlFor="auth-username">账号</label>
          <input id="auth-username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
        </div>
        <div className="auth__field">
          <label htmlFor="auth-password">口令</label>
          <input id="auth-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </div>
        {mode === "bootstrap" && (
          <div className="auth__field">
            <label htmlFor="auth-confirm">确认口令</label>
            <input id="auth-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
          </div>
        )}
        {error && <div className="auth__error">{error}</div>}
        <button className="auth__submit" type="submit" disabled={busy || password.length === 0}>
          {mode === "login" ? "登录" : "创建并登录"}
        </button>
        <div className="auth__error" style={{ textAlign: "center" }}>
          <a
            href="#"
            style={{ color: "var(--muted)" }}
            onClick={(e) => {
              e.preventDefault();
              setMode(mode === "login" ? "bootstrap" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "首次使用?创建管理员" : "返回登录"}
          </a>
        </div>
      </form>
    </div>
  );
}

/* 时间线:关联事情 time 降序(spec 规则 5),点条目 = 点对应事件节点(spec 规则 10) */
function Timeline(props: {
  detail: TaskDetail;
  selected: Selection;
  onSelect: (sel: Selection) => void;
}) {
  const { detail, selected, onSelect } = props;
  return (
    <div className="timeline">
      <div className="timeline__head">
        关联事情
        <span className="timeline__count">{detail.events.length} 条 · 点时间线与画布联动</span>
      </div>
      <div className="timeline__steps">
        <div className="timeline__rail" />
        {detail.events.map((ev, i) => (
          <div
            key={ev.id}
            className={selected?.kind === "event" && selected.id === ev.id ? "timeline__step is-on" : "timeline__step"}
            onClick={() => onSelect(selected?.kind === "event" && selected.id === ev.id ? null : { kind: "event", id: ev.id })}
          >
            <div className="timeline__dot">{i + 1}</div>
            <div className="timeline__label">{ev.operator} · {ev.summary}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* 画布四态覆盖层(SVG):loading/empty/error/forbidden */
function StageState({ kind, onRetry }: { kind: "loading" | "empty" | "error" | "forbidden"; onRetry?: () => void }) {
  return (
    <div className="stage__state is-on">
      <div style={{ display: "grid", placeItems: "center" }}>
        {kind === "loading" && (
          <svg width={420} height={260} viewBox="0 0 420 260">
            <Defs />
            <IsoGrid />
            <g transform="translate(210 120)">
              <IsoBox x={-90} y={0} hw={42} dy={21} h={34} color="gray" lines={["加载中…"]} small />
              <IsoBox x={90} y={0} hw={42} dy={21} h={34} color="gray" small />
              <path d="M-44,12 L44,12" fill="none" stroke="var(--ink)" strokeWidth={1.9} strokeDasharray="5,4.5" className="dash-move" />
            </g>
          </svg>
        )}
        {kind === "empty" && (
          <svg width={420} height={260} viewBox="0 0 420 260">
            <Defs />
            <IsoGrid />
            <g transform="translate(210 110)">
              <Typewriter x={0} y={0} />
              <PillOver x={0} y={76} text="暂无关联事情" tone="gray" icon="inbox" />
              <text y={110} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--muted)">该任务卡还没有上报事件</text>
            </g>
          </svg>
        )}
        {kind === "error" && (
          <svg width={420} height={260} viewBox="0 0 420 260">
            <Defs />
            <IsoGrid />
            <g transform="translate(210 110)">
              <IsoBox x={-90} y={0} hw={42} dy={21} h={34} color="gray" icon="package" small />
              <IsoBox x={90} y={0} hw={42} dy={21} h={34} color="gray" icon="zap" small />
              <path d="M-44,12 L-12,12" fill="none" stroke="#c0392b" strokeWidth={1.9} strokeLinecap="round" markerEnd="url(#arrow)" />
              <path d="M0,4 l7,7 M7,4 l-7,7" stroke="#c0392b" strokeWidth={2.4} strokeLinecap="round" fill="none" />
              <PillOver x={0} y={64} text="加载失败" tone="red" icon="alert" />
              <text y={96} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--muted)">详情接口失败 · 可重试</text>
            </g>
          </svg>
        )}
        {kind === "forbidden" && (
          <svg width={420} height={260} viewBox="0 0 420 260">
            <Defs />
            <IsoGrid />
            <g transform="translate(210 110)">
              <IsoBox x={0} y={0} hw={52} dy={26} h={42} color="gray" icon="lock" />
              <PillOver x={0} y={66} text="无访问权限" tone="red" icon="lock" />
              <text y={100} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--muted)">未授权该项目 · 403</text>
            </g>
          </svg>
        )}
        {kind === "error" && onRetry && (
          <button className="tool" onClick={onRetry}>点击重试</button>
        )}
      </div>
    </div>
  );
}

export default function App() {
  /* 会话:无 /boot 接口,用 /projects 探测;401 → 登录页 */
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);

  const [board, setBoard] = useState<Board | null>(null);
  const [boardStat, setBoardStat] = useState<LoadStatus>("loading");

  const [taskId, setTaskId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TaskDetail | null>(null);
  const [detailStat, setDetailStat] = useState<LoadStatus>("loading");

  const [selected, setSelected] = useState<Selection>(null);
  const [cam, setCam] = useState<Camera>({ x: 0, y: 0, s: 1 });
  const zoomRef = useRef<HTMLDivElement>(null);

  const loadProjects = useCallback(async () => {
    const res = await api.projects();
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    setAuthed(true);
    /* 网络/5xx 失败:保留现有 projectId,不清空(否则重试变 no-op);
       尚无项目时把树置 error,让重试按钮出现 */
    if (res.status !== 200) {
      setBoardStat((s) => (s === "loading" ? "error" : s));
      return;
    }
    const list = res.data ?? [];
    setProjectId(list[0]?.id ?? null);
  }, [setBoardStat]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  /* 树:/board */
  const loadBoard = useCallback(async (pid: string) => {
    setBoardStat("loading");
    setBoard(null);
    setTaskId(null);
    setDetail(null);
    setSelected(null);
    setCam({ x: 0, y: 0, s: 1 });
    const res = await api.board(pid);
    const data = res.data ?? null;
    setBoard(data);
    setBoardStat(boardStatus(res.status, data));
    if (res.status === 200 && data) {
      const first = data.modules.flatMap((m) => m.cards)[0];
      if (first) setTaskId(first.id);
    }
  }, []);

  useEffect(() => {
    if (projectId) loadBoard(projectId);
  }, [projectId, loadBoard]);

  /* 详情:403 时不再发请求(spec 规则 12 由树状态门控) */
  const loadDetail = useCallback(async (tid: string) => {
    if (!projectId) return;
    setDetailStat("loading");
    setDetail(null);
    setSelected(null);
    setCam({ x: 0, y: 0, s: 1 }); /* spec 规则 11:切卡视角复位 */
    const res = await api.detail(projectId, tid);
    setDetail(res.data ?? null);
    setDetailStat(detailStatus(res.status));
  }, [projectId]);

  useEffect(() => {
    if (taskId) loadDetail(taskId);
  }, [taskId, loadDetail]);

  const pickCard = (card: BoardCard) => {
    /* 连续点击只保留最后一次(spec 操作约束) */
    setTaskId(card.id);
  };

  const refreshAll = useCallback(() => {
    loadProjects();
    if (projectId) loadBoard(projectId);
  }, [loadProjects, projectId, loadBoard]);

  /* 树重试:/projects 未成功时先探测项目,再拉 board */
  const retryTree = useCallback(() => {
    if (projectId) {
      loadBoard(projectId);
    } else {
      loadProjects();
    }
  }, [projectId, loadBoard, loadProjects]);

  if (authed === null) return null;
  if (!authed) return <AuthView onDone={() => { setAuthed(true); loadProjects(); }} />;

  const live = detailStat === "ok" && detail !== null && boardStat === "ok";
  const canvasState = boardStat === "loading" ? "loading"
    : boardStat === "forbidden" ? "forbidden"
    : boardStat === "empty" ? "empty"
    : boardStat === "notfound" ? "empty"
    : boardStat === "error" ? "error"
    : detailStat === "loading" ? "loading"
    : detailStat === "forbidden" ? "forbidden"
    : detailStat === "error" ? "error"
    : detail && detail.events.length === 0 ? "empty"
    : "live";

  return (
    <div className="window">
      <header className="topbar">
        <span className="brand">23 · 任务中心</span>
        <nav className="topnav"><b>看板</b><span>项目</span><span>成员</span></nav>
        <span className="topbar__user">
          {projectId}
          <button className="theme-btn" onClick={() => {
            const html = document.documentElement;
            html.dataset.theme = html.dataset.theme === "dark" ? "light" : "dark";
          }}>明/暗</button>
          <button className="theme-btn" onClick={async () => { await api.logout(); setAuthed(false); }}>退出</button>
        </span>
      </header>
      <div className="body">
        <Tree
          board={board}
          status={boardStat === "notfound" ? "empty" : (boardStat as "loading" | "ok" | "error" | "empty" | "forbidden")}
          activeTaskId={taskId}
          onPick={pickCard}
          onRetry={retryTree}
        />
        <section className="sheet">
          <div className="lesson-head">
            <div className="lesson-head__crumb">
              {projectId} <span>/</span> <b style={{ color: "var(--ink)" }}>{detail?.name ?? taskId ?? "—"}</b>
            </div>
            <div className="lesson-head__row">
              <h1>{detail?.name ?? (taskId ? taskId.split(":").pop() : "任务画布")}</h1>
              <div className="lesson-head__meta">
                {detail && (
                  <span className={`chapter chapter--${STATE[detail.state].tone}`}>{STATE[detail.state].text}</span>
                )}
                <span style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>
                  {detail ? `${detail.acs.length} 验收 · ${detail.agents.length} Agent · ${detail.events.length} 件事` : "—"}
                </span>
              </div>
            </div>
          </div>
          <div className="stage">
            {live && detail && (
              <>
                <div className="stage__hud">
                  <div className="chip"><span className="chip__label">状态</span><span className="chip__value">{STATE[detail.state].text.replace(/^[✓●!○] /, "")}</span></div>
                  <div className="chip"><span className="chip__label">进度</span><span className="chip__value">{detail.progress === null ? "—" : `${detail.progress}%`}</span></div>
                  <div className="chip"><span className="chip__label">参与 Agent</span><span className="chip__value">{detail.agents.length}</span></div>
                  <div className="chip"><span className="chip__label">关联事情</span><span className="chip__value">{detail.events.length}</span></div>
                </div>
                <div className="stage__tools">
                  <button className="tool" onClick={() => setCam((c) => ({ ...c, s: clampZoom(c.s * 1.25) }))}>＋</button>
                  <button className="tool" onClick={() => setCam((c) => ({ ...c, s: clampZoom(c.s * 0.8) }))}>－</button>
                  <button className="tool" onClick={() => setCam({ x: 0, y: 0, s: 1 })}>适配</button>
                  <span className="tool" ref={zoomRef} data-zoom={cam.s} style={{ cursor: "default" }}>{Math.round(cam.s * 100)}%</span>
                </div>
                <div className="stage__legend">
                  <span><i className="dot" style={{ background: "#f3b47f" }} />任务卡</span>
                  <span><i className="dot" style={{ background: "#b3d79f" }} />验收条件</span>
                  <span><i className="dot" style={{ background: "#a9c5e8" }} />参与 Agent</span>
                  <span><i className="dot" style={{ background: "#cbbae6" }} />关联事情</span>
                </div>
              </>
            )}
            {/* detail 为 null 时(loading/error 等)不渲染画布,四态覆盖层顶上 */}
            {detail && (
              <Canvas
                key={taskId ?? "none"}
                detail={detail}
                cam={cam}
                onCam={setCam}
                selected={selected}
                onSelect={setSelected}
              />
            )}
            {canvasState !== "live" && <StageState kind={canvasState} onRetry={canvasState === "error" ? () => { if (taskId) loadDetail(taskId); else if (projectId) loadBoard(projectId); } : undefined} />}
          </div>
          {live && detail && <Timeline detail={detail} selected={selected} onSelect={setSelected} />}
        </section>
        <Guide
          detail={detail}
          status={boardStat === "forbidden" ? "forbidden" : boardStat === "loading" ? "loading" : boardStat === "error" ? "error" : (detailStat as "ok" | "error" | "empty" | "forbidden")}
          selected={selected}
          onSelect={setSelected}
          onRetry={() => taskId ? loadDetail(taskId) : projectId && loadBoard(projectId)}
          onRefresh={refreshAll}
        />
      </div>
    </div>
  );
}

/* 防止 tree-shaking 误删仅类型引用(无实际用途时删除) */
void VB;
