import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as PR from "../engine/production";
import * as SU from "../engine/supply";
import { tl } from "../engine/format";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Aşama 7/20: tedarikçi siparişi, otomatik sipariş eşiği, stok görünümü, uyarılar, ekipman. Tedarikçiler NPC'dir. */
export function SupplyPanel({ s, uid, act }: { s: GameState; uid: string; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid); const [sup, setSup] = useState("std"), [pid, setPid] = useState("flour"), [qty, setQty] = useState("50"), [min, setMin] = useState("20");
  if (!b) return null;
  const raws = Object.values(PR.PRODUCTS).filter((p) => p.kind !== "mamul" && p.id !== "energy"), al = SU.alerts(s, b), view = SU.stockView(s, b), models = SU.modelsFor(b.type);
  return (<>
    <h3>Tedarik (NPC tedarikçiler)</h3>
    {al.map((a, i) => <div key={i} className="lrow"><small style={{ color: a.kind === "missing" || a.kind === "broken" ? "var(--bad,#e55)" : "var(--mut)" }}>⚠ {a.text}</small></div>)}
    {view.map((v) => <div key={v.pid} className="lrow"><span className="sp"><b>{PR.PRODUCTS[v.pid].name}</b> {Math.round(v.n)} {PR.PRODUCTS[v.pid].unit}<br /><small style={{ color: "var(--mut)" }}>birim maliyet {tl(v.unit)} · en eski lot {v.age.toFixed(1)} g · rezerve {v.reserved}{v.inbound ? ` · yolda ${v.inbound}` : ""}</small></span></div>)}
    <div className="chips">{SU.SUPPLIERS.map((x) => <button key={x.id} className={"pillbtn" + (sup === x.id ? " on" : "")} onClick={() => setSup(x.id)}>{x.name} · kalite {x.grade} · {x.lead} g</button>)}</div>
    <label>Ürün <select className="txt" value={pid} onChange={(e) => setPid(e.target.value)}>{raws.map((p) => <option key={p.id} value={p.id}>{p.name} ({tl(PR.spot(p.id, s.day) * SU.SUP_MAP[sup].prem)})</option>)}</select></label>
    <label>Adet <input className="txt" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
    <button className="btn gold full" onClick={(e) => act(C.orderGoods(s, uid, pid, Math.max(1, num(qty)), sup), e)}>Sipariş ver</button>
    <label>Otomatik sipariş eşiği (0 = kapalı) <input className="txt" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></label>
    <button className="btn ghost full" onClick={(e) => act(C.setReorder(s, uid, pid, num(min), num(min) > 0 ? Math.max(1, num(qty)) : 0, sup), e)}>Eşiği kaydet ({(b.reorder?.[pid]) ? `şu an: ${b.reorder[pid].min} → ${b.reorder[pid].qty}` : "kapalı"})</button>
    <small style={{ color: "var(--mut)" }}>Ödeme sipariş anında, depoya giriş teslimde olur. Kalite A verimi artırır, C düşürür. Otomatik sipariş yalnız serbest nakitle çalışır.</small>
    <h3>Ekipman ({(b.eq ?? []).length}/{SU.EQ_MAX})</h3>
    {(b.eq ?? []).map((e) => { const m = SU.EQ_MAP[e.model]; const down = e.down > s.day; return (
      <div key={e.id} className="lrow"><span className="sp"><b>{m.name}</b> · {m.grade} · sv.{m.level}<br /><small style={{ color: down || e.cond <= 0 ? "var(--bad,#e55)" : "var(--mut)" }}>{e.cond <= 0 ? "ömrü doldu" : down ? `arızalı (${Math.ceil(e.down - s.day)} g)` : "çalışıyor"} · durum %{Math.round(e.cond)} · defter {tl(SU.bookValue(s, e))} · gider/gün ≈ {tl(m.maint + m.energy * PR.spot("energy", s.day))}</small></span>
        <button className="btn ghost" onClick={(x) => act(C.overhaulEquip(s, uid, e.id), x)}>Bakım</button><button className="btn ghost" onClick={(x) => act(C.sellEquip(s, uid, e.id), x)}>Sat</button></div>); })}
    {models.map((m) => <div key={m.id} className="lrow"><span className="sp"><b>{m.name}</b> · {m.grade}<br /><small style={{ color: "var(--mut)" }}>{tl(m.price)} · gider/gün {tl(m.maint)} + {m.energy} kWh · ömür {m.life} g · gereken sv. {m.minLevel}{m.cap ? ` · +${m.cap} üretim yuvası` : ""}{m.speed > 1 ? ` · hız ×${m.speed}` : ""}</small></span>
      <button className="btn gold" onClick={(x) => act(C.buyEquip(s, uid, m.id), x)}>Kur</button></div>)}
  </>);
}
