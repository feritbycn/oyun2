import { floorsOf } from "../engine/economy";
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
    case "galeri": case "luxgaleri": case "araba":
      out.push(<g key="g">{FaceL(frontY, bx + 4, bx + W - 4, 0, FH * 0.75, type === "luxgaleri" ? "#10131c" : "#b9d6ee", 0.9)}
        {[0, 1].map((i) => <Box key={i} x={bx + 8 + i * 22} y={frontY + 4} w={16} d={7} h={4} c={i ? "#e84a3a" : "#2f6fe0"} />)}{sign(type === "luxgaleri" ? "#c6a85a" : "#fff", 30)}</g>);
      break;
    case "telefon": case "fastfood": case "kiralama": case "akaryakit": case "otel": case "avm":
      out.push(<g key="x">{sign(type === "otel" ? "#f4d27a" : "#fff", 34)}{FaceL(frontY, bx + 6, bx + W - 6, FH * 0.12, FH * 0.6, "#cfeaff", 0.85)}</g>);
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
  const wide = ["market", "restoran", "tamir", "avm", "araba", "otel", "luxgaleri", "galeri"].includes(type);
  const W = wide ? 54 : 46, D = wide ? 46 : 42, bx = (70 - W) / 2, by = (70 - D) / 2;
  const floors = Math.min(5, floorsOf(level, stars));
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

// ---------- yatay sahne (kart / detay görseli) ----------
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
function rnd(seed: number) { let s = seed; return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296); }

/** Düz (flat) vektör sokak sahnesi: gökyüzü oyun saatine göre değişir, bina yıldız/seviyeyle büyür. */
export function SceneArt({ type, stars, level, name, phase = 0.5, uid = "x" }: { type: string; stars: number; level: number; name: string; phase?: number; uid?: string }) {
  const sec = SECTOR_MAP[type]; const [main, light] = sec.tint;
  const r = rnd([...uid + type].reduce((a, c) => a + c.charCodeAt(0), 7));
  const night = Math.max(0, Math.min(1, 1 - Math.abs(phase - 0.5) * 3)); // 0 gündüz .. 1 gece
  const top = mix("#5fb4ff", "#0b1230", night), bot = mix("#cfeaff", "#e8895a", night * 0.8);
  const floors = floorsOf(level, stars);
  const bw = (["market", "restoran", "avm", "araba", "otel"].includes(type) ? 170 : 120) + Math.min(50, Math.floor((level - 1) / 6) * 6), bx = 160 - bw / 2 + 30, gy = 232;
  const fh = 20, bh = floors * fh + 18, by = gy - bh;
  const wins: JSX.Element[] = [];
  for (let f = 0; f < floors; f++) for (let i = 0; i < Math.floor((bw - 16) / 26); i++) {
    const lit = night > 0.35 && r() > 0.45;
    wins.push(<rect key={`${f}-${i}`} x={bx + 10 + i * 26} y={by + 10 + f * fh} width="16" height="12" rx="1.5" fill={lit ? "#ffe9a0" : "#cfe8ff"} opacity={lit ? 1 : 0.75} />);
  }
  const bg = (x: number, w: number, h: number, c: string, k: number) => (
    <g key={k}><rect x={x} y={gy - h} width={w} height={h} fill={c} />
      {Array.from({ length: Math.floor(h / 22) }, (_, f) => Array.from({ length: Math.floor((w - 8) / 20) }, (_, i) => (
        <rect key={`${f}${i}`} x={x + 6 + i * 20} y={gy - h + 8 + f * 22} width="11" height="9" fill={night > 0.4 && (f + i + k) % 3 === 0 ? "#ffe9a0" : "#e8f3ff"} opacity=".7" />)))}</g>);
  const label = name.length > 18 ? name.slice(0, 17) + "…" : name;
  return (
    <svg viewBox="0 0 360 260" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden>
      <defs><linearGradient id={`sky${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bot} /></linearGradient></defs>
      <rect width="360" height="260" fill={`url(#sky${uid})`} />
      {night > 0.5 && Array.from({ length: 14 }, (_, i) => <circle key={i} cx={r() * 360} cy={r() * 90} r="1" fill="#fff" opacity=".8" />)}
      <circle cx={night > 0.5 ? 300 : 70} cy={night > 0.5 ? 40 : 38} r="14" fill={night > 0.5 ? "#f4f1d0" : "#fff1a8"} opacity=".95" />
      <ellipse cx="250" cy="52" rx="34" ry="9" fill="#fff" opacity=".55" /><ellipse cx="90" cy="76" rx="26" ry="7" fill="#fff" opacity=".45" />
      {bg(-6, 70, 120, mix("#8aa6c8", "#27334f", night), 1)}{bg(60, 54, 90, mix("#b8c7da", "#2f3b57", night), 2)}
      {bg(bx + bw + 8, 66, 130, mix("#d99a7a", "#3a3150", night), 3)}{bg(bx + bw + 70, 60, 96, mix("#9bc4a8", "#2a4048", night), 4)}
      <rect x="0" y={gy} width="360" height="40" fill="#5b6270" /><rect x="0" y={gy} width="360" height="8" fill="#b9bfca" />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} x={8 + i * 54} y={gy + 22} width="28" height="3" fill="#e5e7eb" opacity=".75" />)}
      {/* ana bina */}
      <rect x={bx} y={by} width={bw} height={bh} fill={main} /><rect x={bx} y={by - 8} width={bw} height="10" fill={mix(light, "#000000", 0.12)} />
      <rect x={bx + 6} y={by - 20} width="26" height="14" fill="#9aa7b8" />{stars >= 3 && <rect x={bx + bw - 40} y={by - 26} width="22" height="20" fill={mix(main, "#000000", 0.25)} />}
      {stars >= 5 && <g><line x1={bx + bw / 2} y1={by - 8} x2={bx + bw / 2} y2={by - 44} stroke="#e5e7eb" strokeWidth="2" /><polygon points={`${bx + bw / 2},${by - 44} ${bx + bw / 2 + 18},${by - 38} ${bx + bw / 2},${by - 31}`} fill="#ffd84d" /></g>}
      {wins}
      {/* zemin kat: dükkân */}
      <rect x={bx} y={gy - 34} width={bw} height="34" fill={mix(main, "#000000", 0.25)} />
      <rect x={bx + 8} y={gy - 28} width={bw * 0.5} height="26" fill={night > 0.35 ? "#ffe9a0" : "#bfe6ff"} opacity=".9" />
      <rect x={bx + bw * 0.62} y={gy - 30} width="22" height="30" fill="#3b2f2a" /><rect x={bx + bw * 0.62 + 4} y={gy - 26} width="14" height="20" fill={night > 0.35 ? "#ffd27a" : "#9fd3ee"} />
      {Array.from({ length: 10 }, (_, i) => <rect key={i} x={bx + i * (bw / 10)} y={gy - 42} width={bw / 10} height="10" fill={i % 2 ? "#ffffff" : "#e84a5f"} />)}
      <rect x={bx + bw / 2 - 58} y={gy - 64} width="116" height="18" rx="4" fill="#101a38" stroke={light} strokeWidth="1.5" />
      <text x={bx + bw / 2} y={gy - 51} textAnchor="middle" fontSize="10.5" fontWeight="800" fill="#ffd84d" fontFamily="system-ui,sans-serif">{label}</text>
      {/* ağaç, lamba */}
      {[28, 336].map((x, i) => <g key={x}><rect x={x - 2} y={gy - 22} width="4" height="22" fill="#7a4a24" /><circle cx={x} cy={gy - 30} r="15" fill={i ? "#3aa564" : "#2f9e5f"} /></g>)}
      <rect x={bx - 22} y={gy - 58} width="3" height="58" fill="#4b5563" /><circle cx={bx - 20} cy={gy - 60} r="4" fill={night > 0.35 ? "#ffe9a0" : "#d1d5db"} />
      {/* araba ve yayalar */}
      <g transform={`translate(${40 + ((uid.length * 37) % 120)} ${gy + 14})`}><rect width="46" height="12" rx="4" fill={mix(main, "#ff4a4a", 0.5)} /><rect x="9" y="-8" width="26" height="10" rx="3" fill="#cfe8ff" /><circle cx="11" cy="12" r="5" fill="#222" /><circle cx="35" cy="12" r="5" fill="#222" /></g>
      {[0, 1, 2].map((i) => { const x = bx + 10 + i * 34 + r() * 10; return <g key={i}><circle cx={x} cy={gy - 15} r="3.5" fill="#f2c9a0" /><rect x={x - 3.5} y={gy - 11} width="7" height="11" rx="2" fill={["#e84a5f", "#3b82e0", "#2fa24a"][i]} /></g>; })}
    </svg>
  );
}
