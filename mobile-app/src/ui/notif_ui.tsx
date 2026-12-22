import { useEffect, useState } from "react";
import { api } from "../net";
import { remote } from "../engine/remote";

const CAT: Record<string, string> = { rent: "Kira", salary: "Maaş", debt: "Borç", guarantee: "Kefil", stock: "Stok", labor: "İşgücü", production: "Üretim", review: "Yorum", clan: "Klan", rank: "Sıralama", sponsor: "Sponsor", upgrade: "Yükseltme", friend: "Arkadaş", system: "Sistem" };
const SCR: Record<string, string> = { estate: "Evler ve araçlar", finance: "Finans merkezi", rent: "Kira", bank: "Banka", guarantee: "Kefillik", stock: "Stok", staff: "Personel", production: "Üretim", orders: "Siparişler", reviews: "Yorumlar", clan: "Klan", clanecon: "Klan ekonomisi", rank: "Sıralama", sponsor: "Sponsor", friends: "Arkadaşlar", home: "Ana ekran" };
/** Aşama 18/20: sunucu bildirim merkezi. Olaylar uygulama kapalıyken de birikir; push yalnız sağlayıcı bağlıysa gider (şu an bağlı değil). */
export function NotifCenter() {
  const [d, setD] = useState<any>(null), [cat, setCat] = useState(""), [err, setErr] = useState("");
  const load = () => api<any>(`/v1/notifications${cat ? `?cat=${cat}` : ""}`).then(setD).catch((e) => setErr(e.message)); useEffect(() => { if (remote.on) load(); }, [cat]);
  if (!remote.on) return null; if (err) return <div className="card"><small>⚠ {err}</small></div>; if (!d) return null;
  const readAll = async () => { await api("/v1/notifications/read", "POST", { all: true }); load(); };
  return (<div className="card"><div className="row"><b>🔔 Bildirimler{d.unread ? ` (${d.unread})` : ""}</b><div className="sp" />{d.unread > 0 && <button className="btn ghost" onClick={readAll}>Hepsini okundu yap</button>}</div>
    <div className="chips"><button className={"btn ghost" + (cat === "" ? " on" : "")} onClick={() => setCat("")}>Tümü</button>{d.cats.filter((c: string) => c !== "system").map((c: string) => <button key={c} className={"btn ghost" + (cat === c ? " on" : "")} onClick={() => setCat(c)}>{CAT[c] ?? c}</button>)}</div>
    {d.rows.length === 0 && <small style={{ color: "var(--mut)" }}>Bildirim yok.</small>}
    {d.rows.map((r: any) => <div key={r.id} style={{ padding: "6px 0", opacity: r.read ? 0.6 : 1 }} onClick={async () => { if (!r.read) { await api("/v1/notifications/read", "POST", { ids: [r.id] }); load(); } }}>
      <b>{r.title}</b> <small style={{ color: "var(--mut)" }}>· {CAT[r.category] ?? r.category} → {SCR[String(r.link).replace("patronlar://", "").split("/")[0]] ?? "Ana ekran"}</small><br /><small>{r.body}</small></div>)}
    <small style={{ color: "var(--mut)" }}>Yalnızca işlem bildirimleri; reklam/pazarlama bildirimi yok. Push bildirimi için sağlayıcı bağlı değil.</small></div>);
}

// ---------------- Aşama 6/10: zil, bildirim penceresi, yerel (sunucusuz) bildirimler ----------------
import * as ES from "../engine/estate";
import { tl } from "../engine/format";
import type { GameState } from "../engine/types";
import { SheetHead } from "./hire";

export interface Note { id: string; cat: string; title: string; body: string; screen: string; read: boolean; at?: string; local?: boolean }
const RK = "patronlar-notif-read-v1";
const readSet = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(RK) ?? "[]")); } catch { return new Set(); } };
const saveSet = (x: Set<string>) => { try { localStorage.setItem(RK, JSON.stringify([...x].slice(-300))); } catch { /* */ } };
export const screenOf = (link: string) => String(link ?? "").replace("patronlar://", "").split("/")[0] || "home";
/** Sunucu yokken: yalnızca KAYITLI durumdan türetilen yerel bildirimler (borç, yakın vade, son tahsilatlar). Telefon kapalıyken birikmez; sunucu varken gerçek bildirimler sunucudan gelir. */
export function localNotes(s: GameState): Note[] {
  const e = ES.est(s), rd = readSet(), out: Note[] = [], day = Math.floor(s.day);
  if (e.arrears > 0) out.push({ id: `L-DEBT-${Math.round(e.arrears)}`, cat: "debt", title: "Ev/araç gider borcu", body: `${tl(e.arrears)} ödenmemiş gider var; borç ödenene kadar yeni varlık alamazsın.`, screen: "estate", read: false, local: true });
  for (const d of ES.dueCalendar(s, 3)) out.push({ id: `L-DUE-${d.day}-${d.ref}-${d.kind}`, cat: "rent", title: d.kind === "yıllık" ? "Yıllık gider yaklaşıyor" : "Aylık gider yaklaşıyor", body: `${d.what}: ${tl(d.a)} · ${Math.max(0, d.day - day)} oyun günü içinde.`, screen: "finance", read: false, local: true });
  for (const r of [...(e.log ?? [])].reverse().slice(0, 25)) if (r.per === "yıllık" || r.c === "debt_pay") out.push({ id: `L-EV-${r.n}`, cat: r.st === "borç" ? "debt" : "system", title: r.st === "borç" ? "Gider ödenemedi (borca yazıldı)" : r.c === "debt_pay" ? "Gider borcu ödendi" : `${r.what.split(": ")[1] ?? "Gider"} ödendi`, body: `${r.what} · ${tl(r.a)} · gün ${r.d + 1}`, screen: r.st === "borç" ? "estate" : "finance", read: false, local: true });
  if (e.gar?.up) out.push({ id: `L-GAR-${e.gar.up.until}`, cat: "upgrade", title: "Garaj genişletmesi sürüyor", body: `${Math.max(0, e.gar.up.until - s.day).toFixed(1)} oyun günü kaldı.`, screen: "estate", read: false, local: true });
  return out.map((n) => ({ ...n, read: rd.has(n.id) }));
}
/** Zil rozeti: sunucu bağlıysa sunucudaki okunmamış sayısı (60 sn'de bir), değilse yerel okunmamış sayısı. */
export function useUnread(s: GameState | null, bump: number): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true; const load = () => { if (remote.on) api<any>("/v1/notifications?unread=true").then((d) => live && setN(d.unread ?? 0)).catch(() => {}); else if (live && s) setN(localNotes(s).filter((x) => !x.read).length); };
    load(); const t = remote.on ? setInterval(load, 60000) : undefined; return () => { live = false; if (t) clearInterval(t); };
  }, [remote.on, bump, remote.on ? 0 : s ? Math.floor(s.day) : -1]);
  return n;
}
export function NotifSheet({ s, close, go, changed }: { s: GameState; close: () => void; go: (screen: string) => void; changed: () => void }) {
  const [rows, setRows] = useState<Note[]>([]), [cat, setCat] = useState(""), [next, setNext] = useState<number | null>(null), [cats, setCats] = useState<string[]>([]), [err, setErr] = useState(""), [tick, setTick] = useState(0);
  const conv = (r: any): Note => ({ id: String(r.id), cat: r.category, title: r.title, body: r.body, screen: screenOf(r.link), read: !!r.read, at: r.created_at });
  const load = async (more = false) => {
    try {
      if (remote.on) { const d = await api<any>(`/v1/notifications?${cat ? `cat=${cat}&` : ""}${more && next ? `before=${next}` : ""}`); setCats(d.cats.filter((c: string) => c !== "system")); setNext(d.next); setRows((p) => (more ? [...p, ...d.rows.map(conv)] : d.rows.map(conv))); }
      else { const l = localNotes(s); setCats([...new Set(l.map((x) => x.cat))]); setRows(l.filter((x) => !cat || x.cat === cat)); setNext(null); }
    } catch (e: any) { setErr(e.message || "Bildirimler alınamadı"); }
  };
  useEffect(() => { load(); }, [cat, tick]);
  const mark = async (n: Note) => { if (n.read) return; if (remote.on) await api("/v1/notifications/read", "POST", { ids: [Number(n.id)] }).catch(() => {}); else { const x = readSet(); x.add(n.id); saveSet(x); } setTick((t) => t + 1); changed(); };
  const readAll = async () => { if (remote.on) await api("/v1/notifications/read", "POST", { all: true }).catch(() => {}); else { const x = readSet(); localNotes(s).forEach((n) => x.add(n.id)); saveSet(x); } setTick((t) => t + 1); changed(); };
  const unread = rows.filter((r) => !r.read).length;
  return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
    <SheetHead title="Bildirimler" sub={remote.on ? "Sunucudaki bildirimler (uygulama kapalıyken de birikir)" : "Yerel bildirimler (sunucu bağlı değil: yalnız kayıtlı durumdan türetilir)"} close={close} />
    <div className="row" style={{ gap: 8 }}><button className="btn ghost small" disabled={unread === 0} onClick={readAll}>Hepsini okundu yap</button><small style={{ color: "var(--mut)" }}>{unread} okunmamış</small></div>
    <div className="chips" style={{ margin: "8px 0" }}><button className={"btn ghost" + (cat === "" ? " on" : "")} onClick={() => setCat("")}>Tümü</button>{cats.map((c) => <button key={c} className={"btn ghost" + (cat === c ? " on" : "")} onClick={() => setCat(c)}>{CAT[c] ?? c}</button>)}</div>
    {err && <div className="warn">⚠ {err}</div>}{rows.length === 0 && !err && <div className="note">Bildirim yok.</div>}
    {rows.map((r) => <button key={r.id} className="card" style={{ width: "100%", textAlign: "left", opacity: r.read ? 0.65 : 1, color: "inherit" }} onClick={async () => { await mark(r); close(); go(r.screen); }}>
      <b>{!r.read && <span style={{ color: "var(--gold)" }}>● </span>}{r.title}</b> <small style={{ color: "var(--mut)" }}>· {CAT[r.cat] ?? r.cat} → {SCR[r.screen] ?? "Ana ekran"}</small><br /><small>{r.body}</small>{r.at && <><br /><small style={{ color: "var(--mut)" }}>{new Date(r.at).toLocaleString("tr-TR")}</small></>}</button>)}
    {next && <button className="btn ghost full" onClick={() => load(true)}>Daha eski bildirimler</button>}
    <small style={{ color: "var(--mut)" }}>Yalnızca işlem bildirimleri; reklam/pazarlama yok. Anlık (push) bildirim, Firebase sağlayıcısı yapılandırılmadıkça gönderilmez.</small>
  </div></div>;
}
