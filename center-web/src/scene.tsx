import type { CSSProperties, ReactNode } from "react";

/* 等距场景几何与配色:1:1 移植自 ui-prototype.html(参考页面产物提取) */

export type IsoColor = "orange" | "green" | "blue" | "purple" | "gray";

const GRAD: Record<IsoColor, { top: [string, string]; side: [string, string] }> = {
  orange: { top: ["#fee6cc", "#fcd4ad"], side: ["#f9c697", "#f3b47f"] },
  green: { top: ["#e2f2d7", "#d1e9c2"], side: ["#c3e1b2", "#b3d79f"] },
  blue: { top: ["#dfebf9", "#cde0f5"], side: ["#bcd3ef", "#a9c5e8"] },
  purple: { top: ["#f2eaf9", "#e6dbf4"], side: ["#d9cbef", "#cbbae6"] },
  gray: { top: ["#f1e8db", "#e3d7c8"], side: ["#d9cdbb", "#c5bcb0"] },
};

const ICONS: Record<string, string[]> = {
  package: ["M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z", "M12 22V12", "m7.5 4.27 9 5.15"],
  check: ["M20 6 9 17l-5-5"],
  zap: ["M13 2 3 14h9l-1 8 10-12h-9l1-8z"],
  hourglass: ["M5 22h14", "M5 2h14", "M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22", "M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M16 3.128a4 4 0 0 1 0 7.744", "M22 21v-2a4 4 0 0 0-3-3.87", "M9 7a4 4 0 1 0 0 .01"],
  lock: ["M7 11V7a5 5 0 0 1 10 0v4", "M5 11h14v10H5z"],
  alert: ["m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", "M12 9v4", "M12 17h.01"],
  inbox: ["M22 12h-6l-2 3h-4l-2-3H2", "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"],
};

/* 渐变 / 箭头 / 等距网格 / 渐隐 mask:每个 svg 实例各自带一份 defs */
export function Defs() {
  return (
    <defs>
      {Object.entries(GRAD).map(([k, v]) => (
        <Fragment key={k}>
          <linearGradient id={`g-${k}-top`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor={v.top[0]} />
            <stop offset="1" stopColor={v.top[1]} />
          </linearGradient>
          <linearGradient id={`g-${k}-side`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={v.side[0]} />
            <stop offset="1" stopColor={v.side[1]} />
          </linearGradient>
        </Fragment>
      ))}
      <marker id="arrow" viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="5.2" markerHeight="5.2" orient="auto-start-reverse" markerUnits="strokeWidth">
        <path d="M1,1.2 L9,5 L1,8.8 Z" fill="context-stroke" stroke="context-stroke" strokeWidth="1" strokeLinejoin="round" />
      </marker>
      <pattern id="iso-grid" patternUnits="userSpaceOnUse" x="0" y="-7" width="28" height="14">
        <path d="M0 7 L14 0 L28 7 L14 14 Z" fill="none" stroke="#a8916f" strokeOpacity={0.3} strokeWidth={0.8} />
      </pattern>
      <radialGradient id="grid-fade" cx="50%" cy="45%" r="75%">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#fff" stopOpacity={0} />
      </radialGradient>
      <mask id="grid-mask">
        <rect x={-5000} y={-5000} width={10000} height={10000} fill="url(#grid-fade)" />
      </mask>
    </defs>
  );
}

import { Fragment } from "react";

/* 圆角多边形:顶点 + Q 曲线圆角,与参考一致 */
export function rPoly(pts: [number, number][], r: number): string {
  const n = pts.length;
  let d = "";
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const v1 = [p[0] - prev[0], p[1] - prev[1]];
    const v2 = [next[0] - p[0], next[1] - p[1]];
    const l1 = Math.hypot(v1[0], v1[1]);
    const l2 = Math.hypot(v2[0], v2[1]);
    const r1 = Math.min(r, l1 / 2);
    const r2 = Math.min(r, l2 / 2);
    const a = [p[0] - (v1[0] / l1) * r1, p[1] - (v1[1] / l1) * r1];
    const b = [p[0] + (v2[0] / l2) * r2, p[1] + (v2[1] / l2) * r2];
    d += (i === 0 ? `M${a[0]},${a[1]}` : `L${a[0]},${a[1]}`) + ` Q${p[0]},${p[1]} ${b[0]},${b[1]}`;
  }
  return d + " Z";
}

function Icon({ icon, x, y, s = 1, stroke = "#1d1b19", w = 1.9 }: { icon: string; x: number; y: number; s?: number; stroke?: string; w?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      {ICONS[icon].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
}

/* 等距块体九层:阴影/侧面/内影/顶面/光泽/轮廓/图标/文字,选中加高亮圈 */
export function IsoBox(props: {
  x: number; y: number; hw: number; dy: number; h: number; color: IsoColor;
  icon?: string; lines?: string[]; small?: boolean; hl?: boolean;
}) {
  const { x, y, hw, dy, h, color, icon, lines, small = false, hl = false } = props;
  const A: [number, number] = [0, -dy];
  const B: [number, number] = [hw, 0];
  const C: [number, number] = [hw, h];
  const D: [number, number] = [0, dy + h];
  const E: [number, number] = [-hw, h];
  const F: [number, number] = [-hw, 0];
  const S: [number, number] = [0, dy];
  const r = small ? 7 : 9;
  const sil = rPoly([A, B, C, D, E, F], r);
  const top = rPoly([A, B, S, F], r);
  const scale = small ? 0.78 : 1;
  return (
    <g>
      <path d={sil} fill="#6b5236" transform={`translate(${x} ${y + 9})`} opacity={0.26} />
      <path d={sil} fill={`url(#g-${color}-side)`} transform={`translate(${x} ${y})`} />
      <path d={rPoly([S, B, C, D], r)} fill="#3a2a14" opacity={0.05} transform={`translate(${x} ${y})`} />
      <path d={top} fill={`url(#g-${color}-top)`} transform={`translate(${x} ${y})`} />
      <path d={rPoly([A, B, S, F].map((p) => [p[0] * 0.92, p[1] * 0.92] as [number, number]), r)} fill="#fff" opacity={0.22} transform={`translate(${x} ${y})`} />
      {hl && <path d={sil} fill="none" stroke="#e8a33d" strokeWidth={3.2} transform={`translate(${x} ${y})`} strokeLinejoin="round" />}
      <path d={sil} fill="none" stroke="#211e1b" strokeWidth={1.9} transform={`translate(${x} ${y})`} strokeLinejoin="round" />
      {icon && <Icon icon={icon} x={x - 12 * scale} y={y - 14 * scale} s={scale} />}
      {lines?.map((t, i) => (
        <text key={i} x={x} y={y + (lines.length > 1 ? 40 + i * 15.5 : 40.5)} textAnchor="middle" fontSize={small ? 11 : 13.5} fontWeight={800} fill="#211e1b">
          {t}
        </text>
      ))}
    </g>
  );
}

/* 文本宽度:CJK 全宽,其余 0.58 倍 */
function textW(text: string, fs: number): number {
  let w = 0;
  for (const c of text) w += (c.codePointAt(0) ?? 0) > 0x2e80 ? fs : fs * 0.58;
  return w;
}

const PILL: Record<string, { bg: string; fg: string }> = {
  amber: { bg: "#fbe5bd", fg: "#6d4a0c" },
  green: { bg: "#dcefd2", fg: "#24521c" },
  red: { bg: "#f8d5cf", fg: "#7d241d" },
  gray: { bg: "#fbf7f1", fg: "#6f6961" },
};

/* 状态药丸:双层 rect + 图标 + 文本 */
export function PillOver({ x, y, text, tone = "amber", icon = null }: { x: number; y: number; text: string; tone?: string; icon?: string | null }) {
  const st = PILL[tone] ?? PILL.amber;
  const w = textW(text, 10.5) + (icon ? 30 : 24);
  const h = 21;
  const yy = y - h - 8;
  return (
    <g transform={`translate(${x - w / 2} ${yy - h / 2})`}>
      <rect x={0} y={2.5} width={w} height={h} rx={10.5} fill="#1c1a17" />
      <rect x={0} y={0} width={w} height={h} rx={10.5} fill={st.bg} stroke="#211e1b" strokeWidth={1.3} />
      {icon && <Icon icon={icon} x={8} y={4} s={0.5} stroke={st.fg} w={4.4} />}
      <text x={w / 2 + (icon ? 8 : 0)} y={h / 2 + 3.8} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={st.fg}>
        {text}
      </text>
    </g>
  );
}

/* 打字机任务卡:等距机身 + 打字纸 + 逐行打字 + 字车 + 字锤 */
export function Typewriter({ x, y }: { x: number; y: number }) {
  const hw = 70;
  const dy = 35;
  const h = 44;
  const r = 9;
  const A: [number, number] = [0, -dy];
  const B: [number, number] = [hw, 0];
  const C: [number, number] = [hw, h];
  const D: [number, number] = [0, dy + h];
  const E: [number, number] = [-hw, h];
  const F: [number, number] = [-hw, 0];
  const S: [number, number] = [0, dy];
  const sil = rPoly([A, B, C, D, E, F], r);
  const twVar = (n: number) => ({ "--tw": String(n) } as CSSProperties);
  return (
    <g>
      <path d={sil} fill="#6b5236" transform={`translate(${x} ${y + 9})`} opacity={0.26} />
      <path d={sil} fill="url(#g-orange-side)" transform={`translate(${x} ${y})`} />
      <path d={rPoly([S, B, C, D], r)} fill="#3a2a14" opacity={0.05} transform={`translate(${x} ${y})`} />
      <path d={rPoly([A, B, S, F], r)} fill="url(#g-orange-top)" transform={`translate(${x} ${y})`} />
      <path d={rPoly([A, B, S, F].map((p) => [p[0] * 0.92, p[1] * 0.92] as [number, number]), r)} fill="#fff" opacity={0.22} transform={`translate(${x} ${y})`} />
      <path d={sil} fill="none" stroke="#211e1b" strokeWidth={1.9} transform={`translate(${x} ${y})`} strokeLinejoin="round" />
      {/* 打字纸:立于滚轴,两行虚打文字 */}
      <g transform={`translate(${x} ${y - 16})`}>
        <path d="M-34,2 L-34,-28 L34,-28 L34,2 Z" fill="#fbf7f1" stroke="#211e1b" strokeWidth={1.6} strokeLinejoin="round" />
        <path d="M-34,-28 L34,-28 L26,-20 L-26,-20 Z" fill="#eee4d6" stroke="#211e1b" strokeWidth={1.3} strokeLinejoin="round" />
        <path d="M-24,-12 L14,-12" fill="none" stroke="#211e1b" strokeWidth={2.6} strokeLinecap="round" strokeDasharray="38" className="tw-line" style={twVar(38)} />
        <path d="M-24,-5 L-2,-5" fill="none" stroke="#211e1b" strokeWidth={2.6} strokeLinecap="round" strokeDasharray="22" className="tw-line" style={{ ...twVar(22), animationDelay: "1.2s" }} />
        {/* 字车滑块 */}
        <path d="M-30,-28 L30,-28" stroke="#c6bbac" strokeWidth={1} strokeDasharray="3,3" />
        <g className="tw-knob">
          <rect x={-5} y={-33} width={10} height={6} rx={2} fill="#211e1b" />
        </g>
      </g>
      {/* 滚轴:深色圆杠横贯机身顶部,两端旋钮 */}
      <g transform={`translate(${x} ${y - 6})`}>
        <rect x={-46} y={-5} width={92} height={11} rx={5.5} fill="#3a352e" stroke="#211e1b" strokeWidth={1.6} />
        <rect x={-46} y={-5} width={92} height={4.5} rx={2.25} fill="#57514a" />
        <circle cx={-51} cy={0.5} r={4.5} fill="#c6bbac" stroke="#211e1b" strokeWidth={1.4} />
        <circle cx={51} cy={0.5} r={4.5} fill="#c6bbac" stroke="#211e1b" strokeWidth={1.4} />
      </g>
      {/* 字锤 */}
      <g className="tw-bar" transform={`translate(${x} ${y + 2})`}>
        <path d="M0,0 L0,-16" stroke="#211e1b" strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={0} cy={-16} r={2.6} fill="#e8a33d" stroke="#211e1b" strokeWidth={1.2} />
      </g>
    </g>
  );
}

/* 等距折线 + 圆角 + 箭头 */
export function linkPath(sx: number, sy: number, tx: number, ty: number): string {
  const dx = tx - sx;
  const dy = ty - sy;
  const p = (dx + 2 * dy) / 2;
  const q = (dx - 2 * dy) / 2;
  const m: [number, number] = p >= q ? [sx + p, sy + p / 2] : [sx + q, sy - q / 2];
  const cut = (p1: [number, number], p2: [number, number], cc: number): [number, number] => {
    const l = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) || 1;
    const t = Math.min(cc, l / 2);
    return [p1[0] + ((p2[0] - p1[0]) / l) * t, p1[1] + ((p2[1] - p1[1]) / l) * t];
  };
  const cc = 9;
  const s1 = cut([sx, sy], m, cc);
  const s2 = cut(m, [tx, ty], cc);
  return `M${sx},${sy} L${s1[0]},${s1[1]} Q${m[0]},${m[1]} ${s2[0]},${s2[1]} L${tx},${ty}`;
}

/* 等距网格底纹(带渐隐 mask) */
export function IsoGrid() {
  return <rect x={-5000} y={-5000} width={10000} height={10000} fill="url(#iso-grid)" mask="url(#grid-mask)" />;
}

/* 状态文案与药丸色调(spec 规则 13) */
export const STATE = {
  passed: { text: "✓ 已通过", tone: "green" },
  active: { text: "● 进行中", tone: "amber" },
  rework: { text: "! 返工", tone: "red" },
  not_started: { text: "○ 未开始", tone: "gray" },
} as const;

/* 舞台四态覆盖层 SVG(kind: loading/empty/error/forbidden) */
export function StateScene({ kind }: { kind: "loading" | "empty" | "error" | "forbidden" }) {
  return (
    <svg width={420} height={260} viewBox="0 0 420 260">
      <Defs />
      <IsoGrid />
      {kind === "loading" && (
        <g transform="translate(210 120)">
          <IsoBox x={-90} y={0} hw={42} dy={21} h={34} color="gray" lines={["加载中…"]} small />
          <IsoBox x={90} y={0} hw={42} dy={21} h={34} color="gray" small />
          <path d="M-44,12 L44,12" fill="none" stroke="var(--ink)" strokeWidth={1.9} strokeDasharray="5,4.5" className="dash-move" />
        </g>
      )}
      {kind === "empty" && (
        <g transform="translate(210 110)">
          <IsoBox x={0} y={0} hw={52} dy={26} h={42} color="gray" icon="inbox" />
          <PillOver x={0} y={66} text="暂无任务卡" tone="gray" icon="inbox" />
          <text y={100} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--muted)">
            该项目还没有任务卡
          </text>
        </g>
      )}
      {kind === "error" && (
        <g transform="translate(210 110)">
          <IsoBox x={-90} y={0} hw={42} dy={21} h={34} color="gray" icon="package" small />
          <IsoBox x={90} y={0} hw={42} dy={21} h={34} color="gray" icon="zap" small />
          <path d="M-44,12 L-12,12" fill="none" stroke="#c0392b" strokeWidth={1.9} strokeLinecap="round" markerEnd="url(#arrow)" />
          <path d="M0,4 l7,7 M7,4 l-7,7" stroke="#c0392b" strokeWidth={2.4} strokeLinecap="round" fill="none" />
          <PillOver x={0} y={64} text="加载失败" tone="red" icon="alert" />
        </g>
      )}
      {kind === "forbidden" && (
        <g transform="translate(210 110)">
          <IsoBox x={0} y={0} hw={52} dy={26} h={42} color="gray" icon="lock" />
          <PillOver x={0} y={66} text="无访问权限" tone="red" icon="lock" />
          <text y={100} textAnchor="middle" fontSize={11.5} fontWeight={600} fill="var(--muted)">
            未授权该项目 · 403
          </text>
        </g>
      )}
    </svg>
  );
}

export type SceneNode = ReactNode;
