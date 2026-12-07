import type { ReactNode } from "react";
import { SECTOR_MAP } from "../engine/data";

const K = 0.866;
const cx = 80, cy = 74;
const P = (x: number, y: number, z = 0) => `${(cx + (x - y) * K).toFixed(1)},${(cy + (x + y) * 0.5 - z).toFixed(1)}`;
const poly = (pts: [number, number, number][]) => pts.map(([x, y, z]) => P(x, y, z)).join(" ");

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** İzometrik kutu: x sağ-aşağı, y sol-aşağı. Görünen yüzler: üst, sol (y=y0+d), sağ (x=x0+w). */
function Box({ x, y, z = 0, w, d, h, c, roof }: { x: number; y: number; z?: number; w: number; d: number; h: number; c: string; roof?: string }) {
  return (<g>
    <polygon points={poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]])} fill={shade(c, 0.8)} />
    <polygon points={poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]])} fill={shade(c, 1.0)} />
    <polygon points={poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]])} fill={roof ?? shade(c, 1.2)} />
  </g>);
}
/** Sol yüzde (y = Y) pencere/kapı: x aralığı ve z aralığı */
const FaceL = (Y: number, x0: number, x1: number, z0: number, z1: number, fill: string, op = 1) =>
  <polygon points={poly([[x0, Y, z0], [x1, Y, z0], [x1, Y, z1], [x0, Y, z1]])} fill={fill} opacity={op} />;
/** Sağ yüzde (x = X) */
const FaceR = (X: number, y0: number, y1: number, z0: number, z1: number, fill: string, op = 1) =>
  <polygon points={poly([[X, y0, z0], [X, y1, z0], [X, y1, z1], [X, y0, z1]])} fill={fill} opacity={op} />;

function Props({ type, W, D, FH, top, bx, by }: { type: string; W: number; D: number; FH: number; top: number; bx: number; by: number }) {
  const frontY = by + D;
  const out: ReactNode[] = [];
  const sign = (col: string, wid = 28) => FaceL(frontY, bx + (W - wid) / 2, bx + (W + wid) / 2, FH * 0.78, FH * 0.98, col);
  switch (type) {
    case "cay":
      out.push(<g key="c">{sign("#fff4d6")}
        <Box x={bx + W * 0.7} y={by + 6} z={top} w={6} d={6} h={14} c="#8c9bb0" />
        {[0, 1, 2].map((i) => <ellipse key={i} cx={Number(P(bx + 10 + i * 9, frontY + 7, 3).split(",")[0])} cy={Number(P(bx + 10 + i * 9, frontY + 7, 3).split(",")[1])} rx="3.4" ry="2" fill="#e84a5f" />)}</g>);
      break;
    case "manav":
      out.push(<g key="m">{sign("#fff1c9")}
        {[["#e8403a", 0], ["#f4b400", 1], ["#4caf50", 2], ["#ff8a2b", 3]].map(([col, i]) => <g key={String(i)}>
          <polygon points={poly([[bx + 6 + Number(i) * 11, frontY + 2, 0], [bx + 15 + Number(i) * 11, frontY + 2, 0], [bx + 15 + Number(i) * 11, frontY + 9, 0], [bx + 6 + Number(i) * 11, frontY + 9, 0]])} fill="#a9763f" />
          <ellipse cx={Number(P(bx + 10.5 + Number(i) * 11, frontY + 5, 3).split(",")[0])} cy={Number(P(bx + 10.5 + Number(i) * 11, frontY + 5, 3).split(",")[1])} rx="4" ry="2.4" fill={String(col)} /></g>)}</g>);
      break;
    case "bakkal":
      out.push(<g key="b">{sign("#ffffff")}{FaceL(frontY, bx + 8, bx + 18, FH * 0.3, FH * 0.7, "#ffcf5a")}{FaceL(frontY, bx + 38, bx + 46, FH * 0.3, FH * 0.7, "#ffcf5a")}</g>);
      break;
    case "aksesuar":
      out.push(<g key="a">{sign("#1b1f3a")}{FaceL(frontY, bx + 8, bx + W - 8, FH * 0.22, FH * 0.62, "#7fe8ff", 0.9)}
        <polygon points={poly([[bx + 20, frontY, FH * 0.8], [bx + 30, frontY, FH * 0.8], [bx + 30, frontY, FH * 0.95], [bx + 20, frontY, FH * 0.95]])} fill="#a56bff" /></g>);
      break;
    case "yikama":
      out.push(<g key="y">{FaceL(frontY, bx + 6, bx + W - 6, 0, FH * 0.8, "#16364a")}
        {[0, 1, 2, 3].map((i) => <circle key={i} cx={Number(P(bx + 14 + i * 9, frontY, FH * 0.55).split(",")[0])} cy={Number(P(bx + 14 + i * 9, frontY, FH * 0.55).split(",")[1])} r="2.2" fill="#8de7ff" />)}
        <Box x={bx + 4} y={frontY + 2} z={0} w={W - 8} d={5} h={3} c="#3b4252" /></g>);
      break;
    case "eticaret":
      out.push(<g key="e"><Box x={bx + 4} y={frontY + 3} w={10} d={9} h={9} c="#c98f4a" /><Box x={bx + 16} y={frontY + 3} w={10} d={9} h={7} c="#d9a35f" /><Box x={bx + 8} y={frontY + 4} z={9} w={9} d={8} h={7} c="#b87b3a" />{sign("#ffe08a")}</g>);
      break;
    case "kafe":
      out.push(<g key="k">{sign("#5a3320")}
        {[0, 1].map((i) => <g key={i}><ellipse cx={Number(P(bx + 12 + i * 22, frontY + 10, 14).split(",")[0])} cy={Number(P(bx + 12 + i * 22, frontY + 10, 14).split(",")[1])} rx="9" ry="4.5" fill={i ? "#f2c14e" : "#e46a5a"} />
          <line x1={P(bx + 12 + i * 22, frontY + 10, 14).split(",")[0]} y1={P(bx + 12 + i * 22, frontY + 10, 14).split(",")[1]} x2={P(bx + 12 + i * 22, frontY + 10, 0).split(",")[0]} y2={P(bx + 12 + i * 22, frontY + 10, 0).split(",")[1]} stroke="#6b6b6b" strokeWidth="1.5" /></g>)}</g>);
      break;
    case "tamir":
      out.push(<g key="t">{FaceL(frontY, bx + 6, bx + 26, 0, FH * 0.7, "#2b303a")}{FaceL(frontY, bx + 28, bx + 44, 0, FH * 0.7, "#2b303a")}{sign("#ffcf2e", 22)}
        <polygon points={poly([[bx + 6, frontY, FH * 0.7], [bx + 26, frontY, FH * 0.7], [bx + 26, frontY, FH * 0.78], [bx + 6, frontY, FH * 0.78]])} fill="#e84a3a" /></g>);
      break;
    case "restoran":
      out.push(<g key="r">{sign("#fff", 30)}{FaceL(frontY, bx + 6, bx + 20, FH * 0.15, FH * 0.65, "#ffe3a3")}{FaceL(frontY, bx + 30, bx + 44, FH * 0.15, FH * 0.65, "#ffe3a3")}
        <circle cx={P(bx + W / 2, frontY, FH * 0.88).split(",")[0]} cy={P(bx + W / 2, frontY, FH * 0.88).split(",")[1]} r="3.6" fill="#c22d4a" /></g>);
      break;
    case "market":
      out.push(<g key="s">{sign("#e84a3a", 36)}{FaceL(frontY, bx + 5, bx + W - 5, FH * 0.1, FH * 0.62, "#c8f1ff", 0.85)}
        {[0, 1, 2].map((i) => <Box key={i} x={bx + 4 + i * 11} y={frontY + 4} w={7} d={5} h={6} c="#2fa24a" />)}</g>);
      break;
  }
  return <>{out}</>;
}

/** Sektör + yıldız + seviyeye göre değişen izometrik bina (özgün SVG çizim). */
export function BuildingArt({ type, stars, level, size = 120 }: { type: string; stars: number; level: number; size?: number }) {
  const sec = SECTOR_MAP[type];
  const [main, light] = sec.tint;
  const wide = type === "market" || type === "restoran" || type === "tamir";
  const W = wide ? 54 : 46, D = wide ? 46 : 42, bx = (70 - W) / 2, by = (70 - D) / 2;
  const floors = Math.min(5, 1 + Math.floor((stars + 1) / 2) + (level > 50 ? 1 : 0));
  const FH = 15, H = floors * FH + 12;
  const frontY = by + D, rightX = bx + W;
  const wins: ReactNode[] = [];
  for (let f = 1; f < floors; f++) {
    const z0 = f * FH + 8 + 3, z1 = z0 + 7;
    for (let i = 0; i < 3; i++) {
      const a = bx + 6 + i * ((W - 14) / 3 + 1), b2 = a + (W - 14) / 3 - 3;
      wins.push(<g key={`l${f}${i}`}>{FaceL(frontY, a, b2, z0, z1, "#dff3ff", 0.92)}</g>);
    }
    for (let i = 0; i < 2; i++) { const a = by + 7 + i * (D / 2 - 2); wins.push(<g key={`r${f}${i}`}>{FaceR(rightX, a, a + D / 2 - 10, z0, z1, "#bfe4fb", 0.85)}</g>); }
  }
  // zemin kat pencereleri (sağ yüz)
  for (let i = 0; i < 2; i++) { const a = by + 7 + i * (D / 2 - 2); wins.push(<g key={`g${i}`}>{FaceR(rightX, a, a + D / 2 - 10, 5, 5 + 9, "#bfe4fb", 0.85)}</g>); }
  return (
    <svg viewBox="0 0 160 150" width={size} height={size * 0.94} aria-hidden>
      <ellipse cx="80" cy={cy + 36} rx="68" ry="36" fill="rgba(0,0,0,.16)" />
      {/* zemin parseli + yol */}
      <polygon points={poly([[0, 0, 0], [70, 0, 0], [70, 70, 0], [0, 70, 0]])} fill="#86cf7d" />
      <polygon points={poly([[0, 0, 0], [70, 0, 0], [70, 70, 0], [0, 70, 0]])} fill="none" stroke="#6eb866" strokeWidth="1" />
      <polygon points={poly([[0, 58, 0.2], [70, 58, 0.2], [70, 70, 0.2], [0, 70, 0.2]])} fill="#6b7280" />
      <polygon points={poly([[0, 63.5, 0.3], [70, 63.5, 0.3], [70, 64.5, 0.3], [0, 64.5, 0.3]])} fill="#e5e7eb" opacity=".7" />
      <Box x={bx} y={by} z={0} w={W} d={D} h={H} c={main} roof={light} />
      {/* kat çizgileri */}
      {Array.from({ length: floors - 1 }, (_, i) => FaceL(frontY, bx, bx + W, (i + 1) * FH + 11.2, (i + 1) * FH + 12, shade(main, 0.6), 0.5))}
      {wins}
      <Props type={type} W={W} D={D} FH={FH + 3} top={H} bx={bx} by={by} />
      {/* tente */}
      <polygon points={poly([[bx - 1, frontY, FH * 0.75], [bx + W + 1, frontY, FH * 0.75], [bx + W + 1, frontY + 7, FH * 0.55], [bx - 1, frontY + 7, FH * 0.55]])} fill="#ef4f63" opacity={type === "yikama" || type === "tamir" ? 0 : 1} />
      {/* çatı parapeti ve ekipman */}
      <Box x={bx + 4} y={by + 4} z={H} w={10} d={8} h={5} c="#9aa7b8" />
      {stars >= 3 && <Box x={bx + W - 14} y={by + 6} z={H} w={9} d={9} h={9} c={shade(main, 0.7)} />}
      {stars >= 4 && <Box x={bx + 18} y={by + 18} z={H} w={12} d={12} h={4} c="#cbd5e1" />}
      {stars >= 5 && <g><line x1={P(bx + W / 2, by + D / 2, H).split(",")[0]} y1={P(bx + W / 2, by + D / 2, H).split(",")[1]} x2={P(bx + W / 2, by + D / 2, H + 22).split(",")[0]} y2={P(bx + W / 2, by + D / 2, H + 22).split(",")[1]} stroke="#e5e7eb" strokeWidth="1.5" />
        <polygon points={`${P(bx + W / 2, by + D / 2, H + 22)} ${P(bx + W / 2 + 10, by + D / 2, H + 18)} ${P(bx + W / 2, by + D / 2, H + 14)}`} fill="#ffd84d" /></g>}
      {level >= 25 && <Box x={2} y={2} w={9} d={9} h={20} c="#b8a07a" roof="#cfe9c0" />}
      {/* ağaç */}
      <ellipse cx={P(64, 8).split(",")[0]} cy={Number(P(64, 8).split(",")[1]) - 8} rx="7" ry="9" fill="#2f9e5f" />
      <rect x={Number(P(64, 8).split(",")[0]) - 1.2} y={Number(P(64, 8).split(",")[1]) - 2} width="2.4" height="6" fill="#7a4a24" />
    </svg>
  );
}

export function Stars({ n, max = 5 }: { n: number; max?: number }) {
  return (
    <span className="stars" aria-label={`${n} yıldız`}>
      {Array.from({ length: max }, (_, i) => <span key={i} className={i < n ? "on" : ""}>★</span>)}
    </span>
  );
}

export function LeagueBadge({ name, color, size = 40 }: { name: string; color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-label={name}>
      <path d="M24 3 42 10v14c0 10-8 17-18 21C14 41 6 34 6 24V10z" fill={color} stroke="rgba(255,255,255,.7)" strokeWidth="2" />
      <path d="M24 12l3.5 7.3 8 1.1-5.8 5.6 1.4 7.9L24 30.1l-7.1 3.8 1.4-7.9-5.8-5.6 8-1.1z" fill="rgba(255,255,255,.85)" />
    </svg>
  );
}
