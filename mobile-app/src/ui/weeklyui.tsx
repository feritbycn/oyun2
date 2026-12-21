import { useEffect, useState } from "react";
import { api, online } from "../net";
import { SheetHead } from "./hire";

type Row = { pos: number; name: string; clan: string | null; country: string | null; points: number; crown: number | null; me: boolean };
const MEDAL = ["", "🥇", "🥈", "🥉"], WORD = ["", "1.", "2.", "3."];
/** Geçen haftanın 1./2./3. arması: simge + yazı (renk tek başına değil), ekran okuyucu metni. */
export function Crown({ rank }: { rank: number | null }) {
  if (!rank) return null;
  return <span className={`crown c${rank}`} role="img" aria-label={`Geçen haftanın ${WORD[rank]} sırası`} title={`Geçen haftanın ${WORD[rank]}`}>{MEDAL[rank]} {WORD[rank]}</span>;
}
const left = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return `${d} g ${h} sa ${m % 60} dk`; };
const COUNTRIES = ["", "TR", "DE", "GB", "US", "AE", "CN", "JP", "FR", "NL", "SA", "IT", "ES", "AZ", "KR", "IN"];

/** Haftalık bireysel sıralama (sunucu puanı), geçen hafta podyumu, arşiv ve Genel Servet. Sunucu yoksa kapalı. */
export function WeeklySheet({ close }: { close: () => void }) {
  const [tab, setTab] = useState<"cur" | "last" | "wealth" | "arch">("cur"); const [data, setData] = useState<any>(null), [me, setMe] = useState<any>(null), [country, setCountry] = useState(""), [arch, setArch] = useState<any[]>([]), [pod, setPod] = useState<any>(null), [err, setErr] = useState("");
  useEffect(() => { if (!online()) return; setErr(""); setData(null);
    if (tab === "cur" || tab === "last") api(`/v1/weekly/standings?scope=${tab === "cur" ? "current" : "last"}${country ? `&country=${country}` : ""}`).then(setData).catch((e) => setErr(e.message));
    if (tab === "cur") api("/v1/weekly/me").then(setMe).catch(() => {});
    if (tab === "wealth") api("/v1/leaderboard?scope=all").then(setData).catch((e) => setErr(e.message));
    if (tab === "arch") api<{ rows: any[] }>("/v1/weekly/archive").then((r) => setArch(r.rows)).catch((e) => setErr(e.message)); }, [tab, country]);
  const fmtD = (ms: number) => new Date(ms).toLocaleDateString("tr-TR", { day: "2-digit", month: "short" });
  if (!online()) return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}><SheetHead title="Haftalık sıralama" sub="" close={close} /><div className="warn">Sıralama sunucu bağlantısı ister.</div></div></div>;
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Haftalık sıralama" sub="Pazartesi 00:00 UTC (TR 03:00) yenilenir" close={close} />
      <div className="seg small">{([["cur", "Bu hafta"], ["last", "Geçen hafta"], ["wealth", "Genel servet"], ["arch", "Arşiv"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); setPod(null); }}>{l}</button>)}</div>
      {err && <div className="warn">{err}</div>}
      {tab === "cur" && me && <div className="lrow"><span className="sp"><b>Puanın: {me.points}</b> · kalan {left(me.countdown_ms)}<br /><small>Kâr {me.parts.base} + görev {me.parts.task} + hedef {me.parts.goal} (günde en çok {me.caps.day}, haftada {me.caps.week}). Yalnız doğrulanmış baz net kâr; reklam/boost, kredi, satış puan sayılmaz.</small></span></div>}
      {(tab === "cur" || tab === "last") && <div className="row"><select className="txt" value={country} onChange={(e) => setCountry(e.target.value)}>{COUNTRIES.map((c) => <option key={c} value={c}>{c || "Global"}</option>)}</select><small style={{ color: "var(--mut)" }}>Filtreler ek ödül vermez.</small></div>}
      {(tab === "cur" || tab === "last") && data?.rows && <>
        {tab === "last" && <small style={{ color: "var(--mut)" }}>Hafta {fmtD(data.start)} – {fmtD(data.end - 1)}</small>}
        {data.rows.length === 0 && <small style={{ color: "var(--mut)" }}>Bu hafta henüz puan yok.</small>}
        {data.rows.map((r: Row) => <div key={r.pos} className="lrow" style={r.me ? { outline: "1px solid var(--gold,#e6b800)" } : {}}><span className="sp"><b>{r.pos}. {r.name}</b><Crown rank={r.crown} /> {r.clan ? `[${r.clan}]` : ""} <small>{r.country ?? ""}</small></span><b>{r.points}</b></div>)}
        {data.me && <small>Senin sıran: {data.me.rank} · {data.me.points} puan</small>}
      </>}
      {tab === "wealth" && data?.top && <>{data.top.map((r: any) => <div key={r.rank} className="lrow"><span className="sp"><b>{r.rank}. {r.name}</b> {r.tag ? `[${r.tag}]` : ""}</span><b>{Math.round(r.value).toLocaleString("tr-TR")}</b></div>)}</>}
      {tab === "arch" && !pod && arch.map((a) => <div key={a.week} className="lrow"><span className="sp">{fmtD(a.start)} – {fmtD(a.end - 1)}</span><button className="btn ghost" onClick={() => api(`/v1/weekly/podium/${a.week}`).then(setPod).catch((e) => setErr(e.message))}>Podyum</button></div>)}
      {tab === "arch" && pod && <><button className="btn ghost" onClick={() => setPod(null)}>← Arşiv</button><button className="btn ghost" onClick={() => { const text = window.prompt("İtirazını yaz (ödemeler kapanıştan 24 saat sonra yapılır):"); if (text) api("/v1/weekly/appeal", "POST", { week: pod.week ?? arch[0]?.week, text }).then(() => alert("İtirazın alındı; ödemen incelenene kadar bekletilir.")).catch((e) => alert(e.message)); }}>İtiraz et</button>{pod.top10.map((r: any) => <div key={r.rank} className="lrow"><span className="sp"><b>{MEDAL[r.rank] || r.rank + "."} {r.name}</b> <small>{r.country ?? ""}</small></span><span>{r.points} p · {r.money} TL{r.gold ? ` · ${r.gold} altın` : ""}</span></div>)}</>}
    </div></div>
  );
}
