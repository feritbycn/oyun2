import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as PR from "../engine/production";
import { SECTOR_MAP } from "../engine/data";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";
import { SupplyPanel } from "./supply_ui";
import { OnlinePanel } from "./delivery_ui";
import { FactoryPanel } from "./factory_ui";
import { ReviewsPanel } from "./reviews_ui";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Bir işletmenin üretim / depo / sevkiyat paneli. Alıcılar "NPC" etiketlidir. */
export function ChainSheet({ s, uid, close, act }: { s: GameState; uid: string; close: () => void; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid); const [qty, setQty] = useState("10"); const [to, setTo] = useState("");
  if (!b) return null;
  const recipes = PR.RECIPES.filter((r) => r.sector === b.type), cons = PR.CONSUMES[b.type] ?? [];
  const raws = Object.values(PR.PRODUCTS).filter((p) => p.kind !== "mamul"), inv = Object.entries(b.inv ?? {}).map(([pid, l]) => [pid, l.reduce((a, x) => a + x.n, 0), l.reduce((a, x) => a + x.n * x.cost, 0)] as const);
  const others = s.businesses.filter((x) => x.uid !== uid); const q = num(qty);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title={b.name} sub="Üretim · depo · sevkiyat" close={close} />
      <div className="kv"><span>Depo</span><span>{PR.invCount(b)} / {PR.warehouseCap(b)}</span><span>Üretim yuvası</span><span>{PR.jobBatches(b)} / {PR.slots(b)} parti</span></div>
      <label>Adet <input className="txt" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      {recipes.length > 0 && <><h3>Üretim tarifleri</h3>{recipes.map((r) => (
        <div key={r.id} className="lrow"><span className="sp"><b>{r.name}</b><br /><small style={{ color: "var(--mut)" }}>{r.inputs.map(([p, n]) => `${n} ${PR.PRODUCTS[p].name}`).join(" + ")} → {r.out[1]} {PR.PRODUCTS[r.out[0]].name} · {r.days} gün</small></span>
          <button className="btn gold" onClick={(e) => act(C.startJob(s, uid, r.id, Math.max(1, q)), e)}>Başlat</button></div>))}</>}
      {(b.jobs ?? []).length > 0 && <><h3>Süren işler</h3>{b.jobs!.map((j) => <div key={j.id} className="lrow"><span className="sp">{PR.RECIPE_MAP[j.rid].name} ×{j.batches}<br /><small style={{ color: "var(--mut)" }}>~{Math.max(0, j.end - s.day).toFixed(2)} gün kaldı · girdi maliyeti {tl(j.cost)}</small></span><button className="btn ghost" onClick={(e) => act(C.cancelJob(s, uid, j.id), e)}>İptal</button></div>)}</>}
      <h3>Depodaki ürünler</h3>
      {inv.length === 0 && <small style={{ color: "var(--mut)" }}>Depo boş. Aşağıdan hammadde al{cons.length ? ` ya da başka şubeden sevk al (bu sektör ${cons.map(([p]) => PR.PRODUCTS[p].name).join(", ")} tüketir: gider tasarrufu)` : ""}.</small>}
      {inv.map(([pid, n, cost]) => { const p = PR.PRODUCTS[pid]; return (
        <div key={pid} className="lrow"><span className="sp"><b>{p.name}</b> · {Math.round(n)} {p.unit}<br /><small style={{ color: "var(--mut)" }}>ort. maliyet {tl(cost / n)} · piyasa {tl(PR.spot(pid, s.day))}{p.shelf ? ` · raf ömrü ${p.shelf} gün` : ""}</small></span>
          {p.kind !== "ham" || pid !== "energy" ? <button className="btn ghost" onClick={(e) => act(C.sellGoods(s, uid, pid, q), e)}>NPC'ye sat</button> : null}</div>); })}
      <h3>Piyasadan al (NPC tedarikçi, +%5)</h3>
      <div className="chips">{raws.map((p) => <button key={p.id} className="pillbtn" onClick={(e) => act(C.buyGoods(s, uid, p.id, q), e)}>{p.name} {tl(PR.spot(p.id, s.day) * PR.BUY_PREMIUM)}</button>)}</div>
      {inv.some(([pid]) => pid !== "energy") && others.length > 0 && <><h3>Başka şubeme sevk et</h3>
        <select className="txt" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Hedef seç</option>{others.map((x) => <option key={x.uid} value={x.uid}>{x.name}</option>)}</select>
        {to && <div className="chips" style={{ marginTop: 6 }}>{inv.filter(([pid]) => pid !== "energy").map(([pid]) => { const t = s.businesses.find((x) => x.uid === to)!, qt = PR.shipQuote(s, b, t, pid, Math.max(1, q)); return <button key={pid} className="pillbtn" onClick={(e) => act(C.shipGoods(s, uid, to, pid, q), e)}>{PR.PRODUCTS[pid].name} · {qt.label} · {qt.days} gün · {tl(qt.cost)}</button>; })}</div>}</>}
      {(s.ships ?? []).filter((x) => x.from === uid || x.to === uid).map((x) => <div key={x.id} className="lrow"><span className="sp">🚚 {PR.PRODUCTS[x.pid].name} {x.lots.reduce((a, l) => a + l.n, 0)}<br /><small style={{ color: "var(--mut)" }}>varış ~{Math.max(0, x.arrive - s.day).toFixed(2)} gün</small></span></div>)}
      <ReviewsPanel s={s} uid={uid} />
      <FactoryPanel s={s} uid={uid} act={act} />
      <OnlinePanel s={s} uid={uid} act={act} />
      <SupplyPanel s={s} uid={uid} act={act} />
      <small style={{ color: "var(--mut)" }}>{SECTOR_MAP[b.type].name}: fiyatlar oyun dengesi içindir. Alıcı/tedarikçi NPC'dir; gerçek oyuncu pazarı Aşama 9'dadır.</small>
      <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}

/** Sözleşmeler: NPC toptan alıcı teklifleri, teminat, kısmi teslim, iptal. */
export function ContractsSheet({ s, close, act }: { s: GameState; close: () => void; act: Act }) {
  const [from, setFrom] = useState(""), [qty, setQty] = useState("20"); const offers = PR.offers(s); const open = (s.contracts ?? []).filter((c) => c.status === "acik" || c.status === "gecikti");
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Sözleşmeler" sub="NPC toptan alıcılar · sanal" close={close} />
      <label>Teslim eden işletme <select className="txt" value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Seç</option>{s.businesses.map((x) => <option key={x.uid} value={x.uid}>{x.name}</option>)}</select></label>
      <label>Teslim adedi <input className="txt" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      <h3>Açık sözleşmelerim ({open.length}/5)</h3>
      {open.length === 0 && <small style={{ color: "var(--mut)" }}>Açık sözleşme yok.</small>}
      {open.map((c) => <div key={c.id} className="lrow"><span className="sp"><b>{PR.PRODUCTS[c.pid].name}</b> {c.done}/{c.qty} · {tl(c.price)}/{PR.PRODUCTS[c.pid].unit}<br /><small style={{ color: c.status === "gecikti" ? "var(--bad,#e55)" : "var(--mut)" }}>{c.status === "gecikti" ? "⚠ GECİKTİ: teminat yandı, %85 fiyat" : `vade: gün ${Math.floor(c.due) + 1}`} · teminat {tl(c.deposit)}</small></span>
        <button className="btn gold" disabled={!from} onClick={(e) => act(C.deliver(s, c.id, from, num(qty)), e)}>Teslim</button><button className="btn ghost" onClick={(e) => act(C.cancelContract(s, c.id), e)}>İptal</button></div>)}
      <h3>Yeni teklifler</h3>
      {offers.map((o) => <div key={o.id} className="lrow"><span className="sp"><b>{o.buyer}</b> · {o.qty} {PR.PRODUCTS[o.pid].unit} {PR.PRODUCTS[o.pid].name}<br /><small style={{ color: "var(--mut)" }}>{tl(o.price)}/{PR.PRODUCTS[o.pid].unit} · vade gün {Math.floor(o.due) + 1} · teminat {tl(o.deposit)} (%10)</small></span><button className="btn ghost" onClick={(e) => act(C.acceptContract(s, o.id), e)}>Kabul</button></div>)}
      <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
