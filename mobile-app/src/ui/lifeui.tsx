import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as L from "../engine/life";
import { CITY_MAP, plateStr } from "../engine/cities";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
type Tab = "ev" | "borsa" | "emlak" | "luks" | "rozet";
const spark = (v: number[]) => { const lo = Math.min(...v), hi = Math.max(...v), w = 120, h = 28; return v.map((x, i) => `${i ? "L" : "M"}${(i * w / (v.length - 1)).toFixed(1)} ${(h - (x - lo) / Math.max(1e-9, hi - lo) * h).toFixed(1)}`).join(" "); };

/** Olaylar · Sanal borsa · Gayrimenkul · Lüks · Rozetler. Hepsi oyun parasıdır; gerçek para/kaldıraç/açığa satış yoktur. */
export function LifeSheet({ s, close, act, start }: { s: GameState; close: () => void; act: Act; start?: Tab }) {
  const [tab, setTab] = useState<Tab>(start ?? "ev"); const [qty, setQty] = useState("10"); const [ptype, setPtype] = useState("konut"); const [city, setCity] = useState("34");
  const q = Math.max(1, Math.floor(Number(qty) || 1)), day = Math.floor(s.day), cid = Number(city) || 34, bs = L.badges(s);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Yaşam & Yatırım" sub={`Prestij ${L.prestige(s)} · tamamen sanal oyun parası`} close={close} />
      <div className="seg small">{([["ev", "Olaylar"], ["borsa", "Borsa"], ["emlak", "Emlak"], ["luks", "Lüks"], ["rozet", "Rozet"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "ev" && <>
        <b>Şu an etkin</b>
        {L.activeEvents(s.day).length === 0 && <small style={{ color: "var(--mut)" }}>Etkin olay yok.</small>}
        {L.activeEvents(s.day).map((e) => <div key={e.id} className="lrow"><span className="sp"><b>{e.effect >= 0 ? "📈" : "📉"} {e.name}</b><br /><small>{e.text} Gün {Math.ceil(e.end)} sonunda biter.</small></span><b style={{ color: e.effect >= 0 ? "var(--ok)" : "var(--bad)" }}>{e.effect >= 0 ? "+" : ""}{Math.round(e.effect * 100)}%</b></div>)}
        <b style={{ marginTop: 8, display: "block" }}>Yaklaşan (plan yap)</b>
        {L.upcomingEvents(s.day, 60).filter((e) => e.start > s.day).slice(0, 6).map((e) => <div key={e.id} className="lrow"><span className="sp">{e.name}<br /><small>Gün {e.start} – {e.end}</small></span><b>{e.effect >= 0 ? "+" : ""}{Math.round(e.effect * 100)}%</b></div>)}
        <small style={{ color: "var(--mut)" }}>Olay etkisi sektöre göre değişir; toplam etki en çok ±%{L.EVENT_CAP * 100}. Olaylar herkes için oyun gününe bağlıdır; rastgele felaket yoktur.</small>
      </>}
      {tab === "borsa" && <>
        <small style={{ color: "var(--mut)" }}>Kurgusal şirketler. Fiyat gün ve olaylara bağlı, oyuncu işlemi fiyatı etkilemez. Komisyon %0,5 + makas %0,5; günde şirket başına {L.STOCK_DAILY_LIMIT} adet. Portföy: {tl(L.portValue(s))} · temettü toplamı {tl(s.divTotal ?? 0)}</small>
        <input className="txt" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
        {L.COMPANIES.map((c) => { const h = L.stockHistory(c, s.day), p = h[h.length - 1], d = p - h[h.length - 2], mine = s.port?.[c.id];
          return <div key={c.id} className="lrow"><span className="sp"><b>{c.id}</b> {c.name}<br /><small>{c.sector} · {tl(p)} <span style={{ color: d >= 0 ? "var(--ok)" : "var(--bad)" }}>{d >= 0 ? "▲" : "▼"}{Math.abs(d).toFixed(2)}</span>{mine ? ` · elde ${mine.n}` : ""}</small></span>
            <svg width="120" height="30"><path d={spark(h)} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
            <button className="btn gold" onClick={(e) => act(C.stockBuy(s, c.id, q), e)}>Al</button><button className="btn ghost" disabled={!mine} onClick={(e) => act(C.stockSell(s, c.id, q), e)}>Sat</button></div>; })}
      </>}
      {tab === "emlak" && <>
        <small style={{ color: "var(--mut)" }}>Alış ve satışta %3 tapu harcı. Kira 90 gün sabit sözleşmedir; bakım+vergi+sigorta günlük düşer. Net kira getirisi: {tl(s.reNet ?? 0)}</small>
        <div className="row"><select className="txt" value={ptype} onChange={(e) => setPtype(e.target.value)}>{L.PROP_TYPES.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select className="txt" value={city} onChange={(e) => setCity(e.target.value)}>{Object.values(CITY_MAP).filter((c) => c.id <= 81).map((c) => <option key={c.id} value={c.id}>{plateStr(c.id)} {c.name}</option>)}</select></div>
        <button className="btn gold full" onClick={(e) => act(C.propBuy(s, ptype, cid), e)}>Satın al · {tl(Math.round(L.propBase(ptype, cid) * (1 + L.BUY_TAX)))}</button>
        {(s.re ?? []).map((p) => <div key={p.id} className="lrow"><span className="sp"><b>{L.PROP_MAP[p.type].name}</b> · {CITY_MAP[p.city]?.name} · Sv.{p.level}<br /><small>Değer {tl(L.propValue(p, s.day))} · gider/gün {tl(L.propCostPerDay(p, s.day))}{p.lease && p.lease.until > s.day ? ` · kira ${tl(p.lease.rent)}/gün, ${Math.ceil(p.lease.until - s.day)} gün kaldı` : L.PROP_MAP[p.type].rent ? " · boş" : ""}</small></span>
          <button className="btn ghost" onClick={(e) => act(C.propLease(s, p.id), e)}>Kirala</button><button className="btn ghost" disabled={p.level >= 5} onClick={(e) => act(C.propUpgrade(s, p.id), e)}>↑</button><button className="btn ghost" onClick={(e) => act(C.propSell(s, p.id), e)}>Sat</button></div>)}
      </>}
      {tab === "luks" && <>
        <small style={{ color: "var(--mut)" }}>Kozmetik/prestij: savaş avantajı vermez. Günlük bakım aidatı vardır; nakit yetmezse ürün pasif olur (kaybolmaz). Satışta değer düşer.</small>
        {L.LUXURY.map((d) => { const own = s.lux?.find((x) => x.id === d.id);
          return <div key={d.id} className="lrow"><span className="sp"><b>{d.icon} {d.name}</b><br /><small>{tl(d.price)} · aidat {tl(d.price * L.LUX_UPKEEP)}/gün · prestij +{d.prestige} · satışta %{Math.round(d.resale * 100)}{own ? (own.active ? " · ✅ aktif" : " · ⏸ pasif (aidat ödenemedi)") : ""}</small></span>
            {own ? <button className="btn ghost" onClick={(e) => act(C.luxSell(s, d.id), e)}>Sat</button> : <button className="btn gold" onClick={(e) => act(C.luxBuy(s, d.id), e)}>Al</button>}</div>; })}
      </>}
      {tab === "rozet" && <>
        <small style={{ color: "var(--mut)" }}>Rozetler kalıcıdır; reset yoktur. Gün {day}.</small>
        {bs.map((b) => <div key={b.id} className="lrow" style={{ opacity: b.ok ? 1 : 0.55 }}><span className="sp"><b>{b.icon} {b.name}</b> · +{b.pts}<br /><small>{b.ok ? "Kazanıldı" : b.hint}</small></span><b>{b.ok ? "✅" : "🔒"}</b></div>)}
      </>}
    </div></div>
  );
}
