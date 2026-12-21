import { useEffect, useState } from "react";
import { api, online } from "../net";
import { CITY_MAP, plateStr } from "../engine/cities";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";

const left = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return `${d} g ${h} sa ${m % 60} dk`; };
const cname = (id: number) => CITY_MAP[id]?.name ?? `Şehir ${id}`;
const key = () => "k" + Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Klan şehir savaşı: kayıt, canlı skor, günlük katkı, hâkimiyet haritası (liste), geçmiş, klan kasasına bağış. Sunucu gerekir. */
/** Klan kasası harcaması: lider "üye desteği" önerir, üyeler oylar. */
function SpendPanel({ role, say }: { role: string; say: (t: string, e?: boolean) => void }) {
  const [d, setD] = useState<any>(null); const [amt, setAmt] = useState("10000"); const [note, setNote] = useState("");
  const load = () => api("/v1/clans/mine/spend").then(setD).catch(() => setD(null)); useEffect(() => { load(); }, []);
  const k = () => "sp-" + Math.random().toString(36).slice(2, 12); const act = async (f: () => Promise<any>, ok: string) => { try { await f(); say(ok); load(); } catch (e: any) { say(e.message, true); } };
  if (!d) return null;
  return (<div className="card"><b>Klan kasası: {Number(d.treasury).toLocaleString("tr-TR")} TL</b>
    {d.rows.slice(0, 3).map((r: any) => <div key={r.id} style={{ padding: "4px 0" }}><small>#{r.id} · {Number(r.amount).toLocaleString("tr-TR")} TL · {r.note} · <b>{r.status}</b> · {r.yes} evet / {r.no} hayır</small>
      {r.status === "pending" && role !== "leader" && !r.voted && <span> <button className="btn ghost" onClick={() => act(() => api(`/v1/clans/mine/spend/${r.id}/vote`, "POST", { approve: true }), "Oy verildi")}>Onayla</button> <button className="btn ghost" onClick={() => act(() => api(`/v1/clans/mine/spend/${r.id}/vote`, "POST", { approve: false }), "Oy verildi")}>Reddet</button></span>}</div>)}
    {role === "leader" && <div className="row"><input className="txt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /><input className="txt" placeholder="Açıklama" value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn ghost" onClick={() => act(() => api("/v1/clans/mine/spend", "POST", { amount: Number(amt), note, key: k() }), "Öneri açıldı")}>Üye desteği öner</button></div>}
    <small style={{ color: "var(--mut)" }}>Kasadan üyelere eşit pay (üye başı en çok 5.000 TL). Lider dışındaki üyelerin yarısı onaylamalı, 48 saat süre, haftada 1, en az 5 üye.</small></div>);
}
export function ClanWarSheet({ close, say }: { close: () => void; say: (t: string, e?: boolean) => void }) {
  const [tab, setTab] = useState<"war" | "map" | "hist">("war"); const [st, setSt] = useState<any>(null), [map, setMap] = useState<any>(null), [hist, setHist] = useState<any[]>([]), [city, setCity] = useState("34"), [don, setDon] = useState("1000");
  const load = () => { api("/v1/cw/status").then(setSt).catch((e) => say(e.message, true)); api("/v1/cw/map").then(setMap).catch(() => {}); api<{ rows: any[] }>("/v1/cw/history").then((r) => setHist(r.rows)).catch(() => {}); };
  useEffect(() => { if (online()) { load(); const i = setInterval(load, 15000); return () => clearInterval(i); } }, []); // eslint-disable-line
  const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); say(ok); load(); } catch (e: any) { say(e.message, true); } };
  if (!online()) return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}><SheetHead title="Klan savaşı" sub="" close={close} /><div className="warn">Klan savaşı sunucu bağlantısı ister.</div></div></div>;
  const lead = st?.clan && ["leader", "deputy"].includes(st.clan.role);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Klan savaşı" sub="Ekonomik strateji: saldırı yok, kimsenin işletmesi cezalandırılmaz" close={close} />
      <div className="seg small">{([["war", "Savaş"], ["map", "Hâkimiyet"], ["hist", "Geçmiş"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "war" && st && <>
        <div className="lrow"><span className="sp"><b>{st.phase === "kayıt" ? "Kayıt günü (Pazartesi, UTC)" : "Savaş sürüyor"}</b><br /><small>{st.phase === "kayıt" ? "Savaş başlangıcına" : "Savaş bitişine"} {left(st.countdown_ms)}</small></span></div>
        {!st.clan && <div className="warn">Savaşa katılmak için klan üyesi ol.</div>}
        {st.clan && st.phase === "kayıt" && <>
          <small style={{ color: "var(--mut)" }}>Hedef şehirde en az {st.rules.minMembers} uygun üye (üyelik ≥48 sa + o şehirde aktif şube) gerekir. En az 2 rakip klan yoksa savaş yapılmaz (sahte rakip yok).</small>
          {st.clan.registered_city ? <div className="lrow"><span className="sp">Kayıtlı şehir: <b>{cname(st.clan.registered_city)}</b></span>{lead && <button className="btn ghost" onClick={() => act(() => api("/v1/cw/register", "DELETE"), "Kayıt iptal")}>İptal</button>}</div>
            : lead ? <div className="row"><select className="txt" value={city} onChange={(e) => setCity(e.target.value)}>{Object.values(CITY_MAP).filter((c) => c.id <= 81).map((c) => <option key={c.id} value={c.id}>{plateStr(c.id)} {c.name}</option>)}</select><button className="btn gold" onClick={() => act(() => api("/v1/cw/register", "POST", { city: Number(city) }), "Klan kaydedildi")}>Kaydet</button></div> : <small>Kaydı lider/yardımcı yapar.</small>}
        </>}
        {st.battle?.clans && <>
          <b>{cname(st.battle.city)} · {st.battle.bucket === "S" ? "küçük" : "büyük"} kadro grubu</b>
          {st.battle.clans.map((c: any) => <div key={c.rank} className="lrow" style={c.mine ? { outline: "1px solid var(--gold,#e6b800)" } : {}}><span className="sp"><b>{c.rank}. {c.name}</b> [{c.tag}]<br /><small>{c.contributors} katkıda bulunan · {c.projects}/4 ortak proje</small></span><b>{c.points.toLocaleString("tr-TR")}</b></div>)}
          {st.me && <><b>Katkın: {st.me.total} puan</b><small style={{ color: "var(--mut)" }}>Hedef kâr/gün {tl(st.me.target)}. Günde en çok {st.rules.dayCap} (kâr {st.rules.parts.A} + teslimat {st.rules.parts.B} + üretim/ekipman/istihdam {st.rules.parts.C} + görev {st.rules.parts.D}). Para harcamak puan vermez.</small>
            {st.me.days.map((d: any) => <div key={d.day} className="lrow"><span className="sp">{d.day.slice(5)}</span><small>K {d.A} · T {d.B} · Ü {d.C} · G {d.D}</small></div>)}</>}
        </>}
        {st.battle?.status && <div className="warn">Bu hafta savaşa girilemedi: {st.battle.status === "neutral" ? "yeterli rakip klan yok (antrenman/nötr)" : "yeterli uygun üye yok"}.</div>}
        {st.clan && <div className="row"><input className="txt" inputMode="numeric" value={don} onChange={(e) => setDon(e.target.value)} /><button className="btn ghost" onClick={() => act(() => api("/v1/clans/mine/donate", "POST", { amount: Number(don), key: key() }), "Kasaya bağışlandı")}>Klan kasasına bağış</button></div>}
        {st.clan && <SpendPanel role={st.clan.role} say={say} />}
        <small style={{ color: "var(--mut)" }}>Ödül: kazanan klan kasasına 2.000 TL, katkı eşiğini geçen üyeye 200 TL + 2 altın (2. klan %50, 3. %25). Kazanan, o şehirde 1 hafta +%3 baz gelir bonusu alır.</small>
      </>}
      {tab === "map" && map && <>
        <b>Şehir hâkimleri</b>{map.control.length === 0 && <small style={{ color: "var(--mut)" }}>Şu an hâkim klan yok.</small>}
        {map.control.map((c: any) => <div key={c.city} className="lrow"><span className="sp"><b>{cname(c.city)}</b> · [{c.tag}] {c.name}</span><small>{new Date(c.until).toLocaleDateString("tr-TR")} tarihine kadar</small></div>)}
        <b>Bu hafta</b>{map.registered.map((r: any, i: number) => <div key={i} className="lrow"><span className="sp">{cname(r.city)} · [{r.tag}]</span></div>)}
      </>}
      {tab === "hist" && <>{hist.length === 0 && <small style={{ color: "var(--mut)" }}>Henüz sonuçlanmış savaş yok.</small>}{hist.map((h, i) => <div key={i} className="lrow"><span className="sp"><b>{h.week}</b> {cname(h.city)} · {h.rank}. [{h.tag}] {h.name}</span><b>{h.points}</b></div>)}</>}
    </div></div>
  );
}
