const FIRST = ["Elif", "Oğuz", "Gül", "Can", "Deniz", "Kerem", "Zeynep", "Mert", "Ayşe", "Emre", "Selin", "Burak", "Derya", "Hakan", "Esra", "Tolga", "Melis", "Onur", "Pınar", "Serkan", "İrem", "Volkan", "Naz", "Barış"];
const LAST = ["Koç", "Doğan", "Öztürk", "Demir", "Kurt", "Aydın", "Yıldız", "Şahin", "Çelik", "Arslan", "Kaya", "Polat", "Güneş", "Aksoy", "Tekin", "Erdem"];
const SKIN = ["#f2c9a0", "#e0a97c", "#c68a5c", "#8d5a3a", "#f6d6b8"];
const HAIR = ["#2b1d14", "#5a3a22", "#a0703a", "#1a1a1a", "#c9c9c9", "#7a2e1b"];
const SHIRT = ["#2b4a8c", "#8c2b4a", "#2b8c5a", "#6a4a9c", "#c07a1a", "#3a3f4a"];
export function hashStr(s: string): number { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
export function workerName(seed: string): string { const h = hashStr(seed); return `${FIRST[h % FIRST.length]} ${LAST[(h >> 5) % LAST.length]}`; }

/** Seed'den üretilen özgün vektör portre. */
export function Portrait({ seed, size = 56 }: { seed: string; size?: number }) {
  const h = hashStr(seed), skin = SKIN[h % 5], hair = HAIR[(h >> 3) % 6], shirt = SHIRT[(h >> 6) % 6], style = (h >> 9) % 3, female = (h >> 12) % 2 === 0;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs><clipPath id={`c${h}`}><circle cx="32" cy="32" r="29" /></clipPath></defs>
      <circle cx="32" cy="32" r="30" fill="#24365f" stroke="#e8b34a" strokeWidth="3" />
      <g clipPath={`url(#c${h})`}>
        <path d={`M6 66c2-16 14-20 26-20s24 4 26 20z`} fill={shirt} />
        <rect x="27" y="38" width="10" height="9" rx="3" fill={skin} />
        {female && style !== 2 && <path d="M16 30c0-14 8-20 16-20s16 6 16 20v18H40V30H24v18H16z" fill={hair} />}
        <ellipse cx="32" cy="29" rx="12" ry="14" fill={skin} />
        {style === 0 && <path d="M19 27c0-10 6-15 13-15s13 5 13 15c-4-5-9-7-13-7s-9 2-13 7z" fill={hair} />}
        {style === 1 && <path d="M19 28c0-11 6-16 13-16s13 5 13 16c-3-3-6-9-13-9s-10 6-13 9z" fill={hair} />}
        {style === 2 && <path d="M20 24c2-8 8-11 12-11s10 3 12 11c-5-3-9-4-12-4s-7 1-12 4z" fill={hair} />}
        <circle cx="27.5" cy="30" r="1.5" fill="#2b1d14" /><circle cx="36.5" cy="30" r="1.5" fill="#2b1d14" />
        <path d="M28 36c2 2 6 2 8 0" stroke="#7a3b2a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  );
}
