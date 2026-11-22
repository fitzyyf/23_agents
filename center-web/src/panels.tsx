import { useEffect, useRef } from "react";
import type { Board, BoardCard, TaskDetail } from "./api";
import { STATE } from "./scene";
import type { Selection } from "./canvas";

/* 左树 + 右详情面板:spec 规则 1、6、10–13 与四态覆盖表 */

type TreeStatus = "ok" | "loading" | "error" | "empty" | "forbidden";

/* 状态图标:✓ ● ! ○(spec 规则 13),描边色沿用原型 mark 配色 */
function Mark({ state }: { state: BoardCard["state"] }) {
  const green = "#2f8a43";
  const amber = "#e3ae3c";
  const red = "#c0392b";
  if (state === "passed")
    return (
      <svg className="mark" viewBox="0 0 24 24" fill="none" stroke={green} strokeWidth={2.4} strokeLinecap="round">
        <path d="m5 13 4 4L19 7" />
      </svg>
    );
  if (state === "active")
    return (
      <svg className="mark" viewBox="0 0 24 24" fill="none" stroke={amber} strokeWidth={2.4}>
        <circle cx={12} cy={12} r={9} />
        <circle cx={12} cy={12} r={3.5} fill={amber} stroke="none" />
      </svg>
    );
  if (state === "rework")
    return (
      <svg className="mark" viewBox="0 0 24 24" fill="none" stroke={red} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3 2 21h20L12 3z" />
        <path d="M12 10v5M12 18h.01" />
      </svg>
    );
  return (
    <svg className="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
      <circle cx={12} cy={12} r={9} />
    </svg>
  );
}

export function Tree(props: {
  board: Board | null;
  status: TreeStatus;
  activeTaskId: string | null;
  onPick: (card: BoardCard) => void;
  onRetry: () => void;
}) {
  const { board, status, activeTaskId, onPick, onRetry } = props;
  return (
    <aside className="sidebar">
      <div className="tree-root">
        <svg width={20} height={16} viewBox="0 0 20 16" fill="none" stroke="currentColor" strokeWidth={1.4}>
          <path d="M1.2 3.2A2 2 0 0 1 3.2 1.2h4.1l2 2.2h7.5a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2H3.2a2 2 0 0 1-2-2Z" />
          <path d="M1.2 6.2h17.6" />
        </svg>
        <span>{board ? board.project_id : "项目"}</span>
        {board && (
          <span className="tree-root__count">
            {board.modules.reduce((n, m) => n + m.cards.length, 0)} 卡
          </span>
        )}
      </div>
      <nav className="course">
        {status === "loading" && <div className="lesson-head__desc">加载中…</div>}
        {status === "error" && (
          <div>
            <div className="lesson-head__desc">加载失败</div>
            <button className="tool" onClick={onRetry}>点击重试</button>
          </div>
        )}
        {status === "forbidden" && <div className="lesson-head__desc">无访问权限</div>}
        {status === "empty" && <div className="lesson-head__desc">暂无任务卡</div>}
        {status === "ok" &&
          board?.modules.map((mod) => (
            <section key={mod.code} className="mod is-open">
              <button className="mod__head">
                <svg className="mod__chev" width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
                  <path d="m9 18 6-6-6-6" />
                </svg>
                <span>{mod.name}</span>
                <span className="mod__count">
                  {mod.cards.filter((c) => c.state === "passed").length}/{mod.cards.length}
                </span>
              </button>
              <ul className="mod__lessons">
                {mod.cards.map((card) => (
                  <li
                    key={card.id}
                    className={card.id === activeTaskId ? "lesson is-active" : "lesson"}
                    onClick={() => onPick(card)}
                  >
                    <span className="lesson__markbox">
                      <Mark state={card.state} />
                    </span>
                    <span className="lesson__title">{card.name}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </nav>
      {board && (
        <div className="progress-card">
          <h4>项目进度</h4>
          <div className="bar">
            <i
              style={{
                width: (() => {
                  const all = board.modules.flatMap((m) => m.cards);
                  const total = all.reduce((n, c) => n + c.total, 0);
                  const passed = all.reduce((n, c) => n + c.passed, 0);
                  return total > 0 ? `${Math.round((passed * 100) / total)}%` : "0%";
                })(),
              }}
            />
          </div>
        </div>
      )}
    </aside>
  );
}

const VERDICT_CLS: Record<string, string> = { pass: "v v-pass", fail: "v v-fail" };

export function Guide(props: {
  detail: TaskDetail | null;
  status: TreeStatus;
  selected: Selection;
  onSelect: (sel: Selection) => void;
  onRetry: () => void;
  onRefresh: () => void;
}) {
  const { detail, status, selected, onSelect, onRetry, onRefresh } = props;
  /* spec 规则 10:选中联动滚动到对应条目 */
  const agentSec = useRef<HTMLDivElement>(null);
  const acSec = useRef<HTMLDivElement>(null);
  const evtSec = useRef<HTMLDivElement>(null);
  const evtRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  useEffect(() => {
    if (!selected) return;
    const target =
      selected.kind === "agent" ? agentSec.current
      : selected.kind === "ac" ? acSec.current
      : evtRefs.current.get(selected.id);
    target?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);

  return (
    <aside className="rail">
      <section className="card guide">
        {status === "loading" && <div className="lesson-head__desc">加载中…</div>}
        {status === "error" && (
          <div>
            <div className="lesson-head__desc">加载失败</div>
            <button className="tool" onClick={onRetry}>点击重试</button>
          </div>
        )}
        {status === "forbidden" && <div className="lesson-head__desc">无访问权限</div>}
        {status === "empty" && <div className="lesson-head__desc">暂无任务卡</div>}
        {status === "ok" && detail && (
          <>
            <div className="guide__meta">
              <span className="eyebrow">任务卡详情</span>
              <span className={`chapter chapter--${STATE[detail.state].tone}`}>{STATE[detail.state].text}</span>
            </div>
            <h2 className="guide__title">{detail.name}</h2>
            <dl className="kv">
              <dt>状态</dt>
              <dd>{STATE[detail.state].text.replace(/^[✓●!○] /, "")}</dd>
              <dt>执行进度</dt>
              <dd>{detail.progress === null ? "—" : `${detail.progress}%`}</dd>
            </dl>
            <div className="detail-sec" ref={acSec}>
              <h5>验收条件</h5>
              {detail.acs.length === 0 && <span className="tag">无验收条件</span>}
              {detail.acs.map((ac) => (
                <span
                  key={ac.ac_id}
                  className={selected?.kind === "ac" && selected.id === ac.ac_id ? "tag is-hl" : "tag"}
                  onClick={() => onSelect(selected?.kind === "ac" && selected.id === ac.ac_id ? null : { kind: "ac", id: ac.ac_id })}
                >
                  {STATE[ac.state].text} {ac.ac_id}
                </span>
              ))}
            </div>
            <div className="detail-sec" ref={agentSec}>
              <h5>参与 Agent</h5>
              {detail.agents.length === 0 && <span className="tag">无参与 Agent</span>}
              {detail.agents.map((op) => (
                <span
                  key={op}
                  className={selected?.kind === "agent" && selected.id === op ? "tag is-hl" : "tag"}
                  onClick={() => onSelect(selected?.kind === "agent" && selected.id === op ? null : { kind: "agent", id: op })}
                >
                  {op}
                </span>
              ))}
            </div>
            <div className="detail-sec" ref={evtSec}>
              <h5>关联事情</h5>
              {detail.events.length === 0 && <div className="lesson-head__desc">无关联事情</div>}
              {detail.events.map((ev) => (
                <div
                  key={ev.id}
                  ref={(el) => {
                    if (el) evtRefs.current.set(ev.id, el);
                    else evtRefs.current.delete(ev.id);
                  }}
                  className={selected?.kind === "event" && selected.id === ev.id ? "evt is-hl" : "evt"}
                  onClick={() => onSelect(selected?.kind === "event" && selected.id === ev.id ? null : { kind: "event", id: ev.id })}
                >
                  <time>{ev.time.slice(11, 19)}</time>
                  <span>{ev.operator} · {ev.summary}</span>
                  <span className={VERDICT_CLS[ev.verdict ?? ""] ?? "v"}>{ev.verdict ?? "—"}</span>
                </div>
              ))}
            </div>
            <div className="guide__nav">
              <button className="btn-ghost" onClick={onRefresh}>↻ 刷新</button>
            </div>
            <div className="guide__hint">点画布节点 ↔ 本面板同步高亮滚动</div>
          </>
        )}
      </section>
    </aside>
  );
}
