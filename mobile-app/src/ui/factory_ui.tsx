import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as FA from "../engine/factory";
import * as WF from "../engine/workforce";
import { tl } from "../engine/format";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
/** Aşama 12/20: fabrika paneli (hatlar, "neden yavaş", kapasite tablosu, toplu işçi, kamyon filosu, lot geri çağırma). Kira ayrı sözleşmedir; makineler satın alınır. */
export function FactoryPanel({ s, uid, act }: { s: GameState; uid: string; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid); const [hire, setHire] = useState("100"), [ref, setRef] = useState(""), [to, setTo] = useState(""), [pid, setPid] = useState(""), [qty, setQty] = useState("100"), [tk, setTk] = useState(0);
  if (!b || !FA.isFactory(b)) return null; const r = FA.report(s, b), f = FA.fac(b);
  return <div className="card"><b>🏭 Fabrika{r.tier ? ` · ${r.tier}` : ""}</b><br />
    <small>Hat {r.lines}/{r.maxLines}{r.building ? ` (+${r.building} kuruluyor)` : ""} · parti kapasitesi {r.batchCap} · doluluk %{Math.round(r.util * 100)} · işgücü {r.units.toFixed(0)}/{r.need} (hız ×{r.factor.toFixed(2)})</small><br />
    <small>Üretim: {r.perHour.toFixed(1)}/sa · {r.perDay.toFixed(1)}/gün · {r.perMonth.toFixed(0)}/ay · fire %{(r.scrap * 100).toFixed(1)} · hat gideri {tl(r.upkeep)}/gün · maaş {tl(r.salary)}/gün</small>
    {r.why.length > 0 && <div style={{ marginTop: 6 }}><b>Neden yavaş?</b>{r.why.map((w, i) => <div key={i}><small>• {w}</small></div>)}{r.advice.map((a, i) => <div key={i}><small>→ {a}</small></div>)}</div>}
    <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>
      <button className="btn small" onClick={(e) => act(C.addLine(s, uid), e)}>Hat kur ({tl(FA.lineCapex(b))}, {FA.LINE.install} gün)</button>
      <input style={{ width: 70 }} value={hire} onChange={(e) => setHire(e.target.value)} inputMode="numeric" />
      <button className="btn small" onClick={(e) => act(C.bulkHire(s, uid, "operator", 3, Math.max(1, Math.floor(Number(hire) || 0))), e)}>Operatör al</button>
      <button className="btn small" onClick={(e) => act(C.bulkHire(s, uid, "amir", 3, Math.max(1, Math.ceil((Math.floor(Number(hire) || 0)) / 20))), e)}>Vardiya amiri al</button>
      <button className="btn small" onClick={(e) => act(C.bulkHire(s, uid, "kalite", 3, Math.max(1, Math.floor(Number(hire) || 0))), e)}>Kalite kontrol al</button>
    </div>
    <div style={{ marginTop: 8 }}><b>Kapasite tablosu</b>{r.table.map((t) => <div key={t.workers}><small>{t.workers} işçi → {t.lines} hat → {t.perDay}/gün</small></div>)}</div>
    <div style={{ marginTop: 8 }}><b>Filo ({r.trucks})</b>
      {(f?.trk ?? []).map((t) => <div key={t.id}><small>{FA.TRUCK_MAP[t.model].name} #{t.id} · bakım %{t.cond} · {t.free > s.day ? `yolda (${(t.free - s.day).toFixed(1)} gün)` : "boşta"}</small>{" "}
        <button className="btn small" onClick={(e) => act(C.serviceTruck(s, uid, t.id), e)}>Bakım</button> <button className="btn small" onClick={(e) => act(C.sellTruck(s, uid, t.id), e)}>Sat</button></div>)}
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>{FA.TRUCKS.map((m) => <button key={m.id} className="btn small" onClick={(e) => act(C.buyTruck(s, uid, m.id), e)}>{m.name} {tl(m.price)}</button>)}
        <button className="btn small" onClick={(e) => act(C.bulkHire(s, uid, "sofor", 2, 1), e)}>Şoför al</button></div>
      {(f?.trk ?? []).length > 0 && <div className="row" style={{ gap: 6, flexWrap: "wrap", marginTop: 4 }}>
        <select value={tk} onChange={(e) => setTk(Number(e.target.value))}><option value={0}>Araç</option>{(f?.trk ?? []).map((t) => <option key={t.id} value={t.id}>#{t.id} {FA.TRUCK_MAP[t.model].name}</option>)}</select>
        <select value={to} onChange={(e) => setTo(e.target.value)}><option value="">Hedef</option>{s.businesses.filter((x) => x.uid !== uid).map((x) => <option key={x.uid} value={x.uid}>{x.name}</option>)}</select>
        <select value={pid} onChange={(e) => setPid(e.target.value)}><option value="">Ürün</option>{Object.keys(b.inv ?? {}).map((k) => <option key={k} value={k}>{k}</option>)}</select>
        <input style={{ width: 70 }} value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" />
        <button className="btn small" onClick={(e) => act(C.dispatch(s, uid, to, pid, Math.max(1, Math.floor(Number(qty) || 0)), tk), e)}>Gönder (kendi araç)</button></div>}
      <small>Kendi aracınla sevk maliyetle iç transferdir (gelir yazılmaz). Taşıyıcı seçeneği "Zincir" ekranında ayrıca durur.</small></div>
    <div style={{ marginTop: 8 }}><b>Lot geri çağırma</b><div className="row" style={{ gap: 6 }}><input style={{ width: 120 }} placeholder="lot kodu" value={ref} onChange={(e) => setRef(e.target.value)} />
      <button className="btn small" onClick={(e) => act(C.recallLot(s, uid, ref.trim()), e)}>İmha et</button></div>
      <small>Elindeki lotların kodu üretim emrinde görünür; satılmış/tüketilmiş miktar geri alınmaz.</small></div>
    {WF.workload(s, b).bottleneck && <small>Darboğaz: {String(WF.workload(s, b).bottleneck)}</small>}
  </div>;
}
