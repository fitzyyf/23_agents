import { useEffect, useMemo, useRef } from "react";
import type { TaskDetail } from "./api";
import { Defs, IsoBox, IsoGrid, PillOver, Typewriter, eventLinkPath, linkPath, STATE } from "./scene";
import type { IsoColor } from "./scene";

/* 任务画布:spec 规则 7–11。布局与相机抄 design.md 第 3 节与 ui-prototype.html。
   相机状态由父级持有(spec 规则 8:切卡/刷新复位),本组件只渲染。 */

export type Selection = { kind: "agent" | "event" | "ac"; id: string } | null;
export type Camera = { x: number; y: number; s: number };

export const VB = { x: -700, y: -430, w: 1400, h: 930 };
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;

export function clampZoom(s: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, s));
}

/* 布局:卡居中橙、AC 上排绿、Agent 左列蓝、事件下排紫(time 降序从左到右,spec 规则 5) */
export type Layout = {
  task: { x: number; y: number };
  acs: { id: string; x: number; y: number }[];
  agents: { id: string; x: number; y: number }[];
  events: { id: string; x: number; y: number; label: string; verdict: string | null; acId: string | null }[];
};

export function layout(detail: TaskDetail): Layout {
  const task = { x: 0, y: 40 };
  const acs = detail.acs.map((ac, i) => ({ id: ac.ac_id, x: 190 + i * 150, y: -105 - i * 75 }));
  const agents = detail.agents.map((op, i) => ({ id: op, x: -300, y: -40 + i * 120 }));
  const events = detail.events.map((ev, i) => ({
    id: ev.id,
    x: 190 + i * 150,
    y: 165 + i * 75,
    label: ev.summary,
    verdict: ev.verdict,
    acId: ev.ac_id,
  }));
  return { task, acs, agents, events };
}

const AC_COLOR: IsoColor = "green";
const AGENT_COLOR: IsoColor = "blue";
const EVENT_COLOR: IsoColor = "purple";
const AC_BOX = { hw: 56, dy: 28, h: 46 };
const AGENT_BOX = { hw: 50, dy: 25, h: 40 };
const EVENT_BOX = { hw: 50, dy: 25, h: 38 };

type Connection = NonNullable<Selection> & { path: string; acId?: string };

/** Keep each arrow outside the node face and preserve the three specified relations. */
function connections(layout: Layout): Connection[] {
  const { task, acs, agents, events } = layout;
  const acById = new Map(acs.map((ac) => [ac.id, ac]));
  return [
    ...acs.map((ac): Connection => ({
      kind: "ac",
      id: ac.id,
      path: linkPath(
        { x: task.x + 70, y: task.y + 19 },
        { x: ac.x - AC_BOX.hw - 6, y: ac.y + AC_BOX.h / 2 },
      ),
    })),
    ...agents.map((agent): Connection => ({
      kind: "agent",
      id: agent.id,
      path: linkPath(
        { x: task.x - 70, y: task.y + 24 },
        { x: agent.x + AGENT_BOX.hw + 6, y: agent.y + AGENT_BOX.h / 2 },
      ),
    })),
    ...events.map((event): Connection => {
      const ac = event.acId ? acById.get(event.acId) : undefined;
      const target = ac
        ? { x: ac.x, y: ac.y + AC_BOX.dy + AC_BOX.h + 8 }
        : { x: task.x + 42, y: task.y + 66 };
      return {
        kind: "event",
        id: event.id,
        acId: ac?.id,
        path: eventLinkPath({ x: event.x - 34, y: event.y - 12 }, target),
      };
    }),
  ];
}

const VERDICT_PILL: Record<string, { text: string; tone: string }> = {
  pass: { text: "pass", tone: "green" },
  fail: { text: "fail", tone: "red" },
};

export function Canvas(props: {
  detail: TaskDetail;
  cam: Camera;
  onCam: (cam: Camera) => void;
  selected: Selection;
  onSelect: (sel: Selection) => void;
}) {
  const { detail, cam, onCam, selected, onSelect } = props;
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const camRef = useRef(cam);
  camRef.current = cam;

  const viewBox = `${-cam.x + VB.x} ${-cam.y + VB.y} ${VB.w / cam.s} ${VB.h / cam.s}`;

  const onPointerDown = (e: React.PointerEvent) => {
    dragRef.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as Element).classList.add("is-dragging");
  };

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!dragRef.current) return;
      const d = dragRef.current;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      dragRef.current = { x: e.clientX, y: e.clientY };
      onCam({ ...camRef.current, x: camRef.current.x - dx * camRef.current.s, y: camRef.current.y - dy * camRef.current.s });
    };
    const up = () => {
      dragRef.current = null;
      document.querySelector(".stage__canvas")?.classList.remove("is-dragging");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [onCam]);

  const lay = useMemo(() => layout(detail), [detail]);

  const isSel = (kind: string, id: string) => selected?.kind === kind && selected.id === id;

  const links = useMemo(() => connections(lay), [lay]);
  const paintedLinks = links
    .map((link) => ({
      ...link,
      highlighted: isSel(link.kind, link.id) || (selected?.kind === "ac" && selected.id === link.acId),
    }))
    // 共享同一段连线时，最后画高亮线。
    .sort((a, b) => Number(a.highlighted) - Number(b.highlighted));

  const stateInfo = STATE[detail.state];

  return (
    <div className="stage__canvas" onPointerDown={onPointerDown}>
      <svg width="100%" height="100%" viewBox={viewBox}>
        <Defs />
        <IsoGrid />
        <g className="canvas-links" aria-hidden="true">
          {paintedLinks.map((link) => (
            <path
              key={`${link.kind}:${link.id}`}
              className="canvas-link"
              data-highlighted={link.highlighted}
              d={link.path}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              markerEnd="url(#arrow)"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
        <g>
          {lay.agents.map((ag) => (
            <g key={ag.id} style={{ cursor: "pointer" }} onClick={() => onSelect({ kind: "agent", id: ag.id })}>
              <IsoBox x={ag.x} y={ag.y} {...AGENT_BOX} color={AGENT_COLOR} icon="users" lines={[ag.id]} small hl={isSel("agent", ag.id)} />
            </g>
          ))}
          {lay.acs.map((ac) => (
            <g key={ac.id} style={{ cursor: "pointer" }} onClick={() => onSelect({ kind: "ac", id: ac.id })}>
              <IsoBox x={ac.x} y={ac.y} {...AC_BOX} color={AC_COLOR} icon="check" lines={[ac.id]} hl={isSel("ac", ac.id)} />
            </g>
          ))}
          {lay.events.map((ev) => {
            const pill = ev.verdict ? VERDICT_PILL[ev.verdict] : { text: "—", tone: "gray" };
            return (
              <g key={ev.id} style={{ cursor: "pointer" }} onClick={() => onSelect({ kind: "event", id: ev.id })}>
                <IsoBox x={ev.x} y={ev.y} {...EVENT_BOX} color={EVENT_COLOR} icon="zap" lines={[ev.label]} small hl={isSel("event", ev.id)} />
                <PillOver x={ev.x} y={ev.y - 24} text={pill.text} tone={pill.tone} />
              </g>
            );
          })}
          <g>
            <Typewriter x={lay.task.x} y={lay.task.y} />
            <text x={lay.task.x} y={lay.task.y + 47} textAnchor="middle" fontSize={13.5} fontWeight={800} fill="#211e1b">
              {detail.name}
            </text>
            <text x={lay.task.x} y={lay.task.y + 61} textAnchor="middle" fontSize={11} fontWeight={700} fill="#6d5334">
              {detail.agents.length > 0 ? `${detail.agents[0]} · ` : ""}
              {detail.progress === null ? "—" : `${detail.progress}%`}
            </text>
            <PillOver x={lay.task.x} y={lay.task.y - 58} text={stateInfo.text} tone={stateInfo.tone} icon={detail.state === "active" ? "hourglass" : null} />
          </g>
        </g>
      </svg>
    </div>
  );
}
