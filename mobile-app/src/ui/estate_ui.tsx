import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as ES from "../engine/estate";
import { CITY_MAP } from "../engine/cities";
import { debtOf } from "../engine/bank";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
/** PNG şeffaf; lazy-load; dosya yoksa/başarısız olursa açıkça "görsel yok" yedeği gösterilir (sahte görsel yok). */
function Img({ src, alt }: { src: string; alt: string }) { const [bad, setBad] = useState(false); return bad ? <div className="note" style={{ height: 70, display: "grid", placeItems: "center" }}>görsel yok</div> : <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} style={{ width: "100%", maxHeight: 120, objectFit: "contain" }} />; }

/** Aşama 14/20: Evler ve Araçlar mağazası + garajım/evlerim. Satın alma/yükseltme/satış onayı; toplam nakit ve aylık gider önizlemesi; kredi uyarısı. Görseller oyun içi şablondur, fiyat/özellik garantisi değildir. */
export function EstateSheet({ s, close, act }: { s: GameState; close: () => void; act: Act }) {
  const [tab, setTab] = useState<"homes" | "cars" | "mine">("mine"), [city, setCity] = useState("34"), [loc, setLoc] = useState("std"), [pool, setPool] = useState(false), [fam, setFam] = useState(""), [sort, setSort] = useState<"price" | "name">("price"), [cmp, setCmp] = useState<string[]>([]), [ask, setAsk] = useState<null | { t: string; run: (e: React.MouseEvent) => void; cost: number; add: number; sell?: boolean }>(null);
  const e = ES.est(s), cid = Number(city) || 34, debt = debtOf(s), coastal = ES.COASTAL.has(cid), spend = ES.spendable(s), mc = ES.monthlyCost(s);
  const homes = [...ES.HOMES].sort((a, b) => (sort === "price" ? a.price - b.price : a.name.localeCompare(b.name, "tr")));
  const cars = ES.FAMS.filter((f) => !fam || f.id === fam).flatMap((f) => [1, 2, 3, 4].map((t) => ({ f, t, p: ES.carPrice(f.id, t) }))).sort((a, b) => (sort === "price" ? a.p - b.p : a.f.name.localeCompare(b.f.name)));
  const gb = ES.garageBreakdown(e), gn = ES.nextGarage(e), gu = ES.garageUpkeep(e), g = ES.garOf(e), full = e.cars.length >= gb.total;
  const garAsk = () => setAsk({ t: `${gn.name}: kapasite +${gn.add} (toplam ${gn.cap + gb.homes}) · hazır olması ${gn.days} oyun günü`, cost: gn.price, add: Math.round(gn.price * 0.004), run: (x) => act(C.upgradeGarage(s), x) });
  const toggle = (k: string) => setCmp((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c.slice(-1), k]));
  return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(ev) => ev.stopPropagation()}>
    <SheetHead title="Evler & Araçlar" sub={`Serbest nakit ${tl(ES.spendable(s))} · aylık gider ${tl(mc)}`} close={close} />
    <div className="chips">{([["mine", "Garajım/Evlerim"], ["homes", "Evler"], ["cars", "Araçlar"]] as const).map(([k, l]) => <button key={k} className={"btn ghost" + (tab === k ? " on" : "")} onClick={() => setTab(k)}>{l}</button>)}</div>
    {debt > 0 && <div className="warn">⚠ {tl(debt)} banka borcun var: kredi parası ev/araç alımında kullanılamaz, harcanabilir tutar {tl(spend)}.</div>}
    {e.arrears > 0 && <div className="warn">⚠ Ev/araç gider borcu {tl(e.arrears)} <button className="btn small" onClick={(x) => act(C.payEstateArrears(s), x)}>Öde</button></div>}
    {ask && <div className="card"><b>Onay</b><br /><small>{ask.t}</small><br /><small>{ask.sell ? "Elinize geçen (tahmini)" : "Toplam nakit"}: <b>{tl(ask.cost)}</b> · aylık gider {ask.sell ? "azalır" : "artışı"}: <b>{tl(ask.add)}</b></small>
      <div className="row" style={{ gap: 8, marginTop: 6 }}><button className="btn" onClick={(x) => { ask.run(x); setAsk(null); }}>Onayla</button><button className="btn ghost" onClick={() => setAsk(null)}>Vazgeç</button></div></div>}
    {(tab === "homes" || tab === "cars") && <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
      <select value={sort} onChange={(x) => setSort(x.target.value as any)}><option value="price">Fiyat ↑</option><option value="name">Ad</option></select>
      {tab === "cars" && <select value={fam} onChange={(x) => setFam(x.target.value)}><option value="">Tüm markalar</option>{ES.FAMS.map((f) => <option key={f.id} value={f.id}>{f.name} · {f.kind}</option>)}</select>}
      {tab === "homes" && <><select value={city} onChange={(x) => setCity(x.target.value)}>{Object.values(CITY_MAP).map((c) => <option key={c.id} value={c.id}>{c.name}{ES.COASTAL.has(c.id) ? " 🌊" : ""}</option>)}</select>
        <select value={loc} onChange={(x) => setLoc(x.target.value)}>{ES.LOCS.map((l) => <option key={l.id} value={l.id} disabled={(l.id === "walk" || l.id === "sea") && !coastal}>{l.name} ×{l.m}</option>)}</select>
        <label><input type="checkbox" checked={pool} onChange={(x) => setPool(x.target.checked)} /> Havuz</label></>}
    </div>}
    {tab === "homes" && homes.map((m) => { const p = ES.homePrice(m.id, loc, pool, cid); const pr = p.ok ? p.price : 0, up = p.ok ? Math.round(pr * m.upkeep) : 0; return <div className="card" key={m.id} style={{ opacity: p.ok ? 1 : 0.65 }}>
      <Img src={m.img} alt={m.name} /><b>{m.name}</b> <small>{m.id} · {m.beds} oda · garaj {m.garage}{m.tags.length ? ` · ${m.tags.join(", ")}` : ""}</small><br />
      {p.ok ? <small>{tl(pr)} {p.locM !== 1 ? `(konum ×${p.locM})` : m.sea ? "(sahil fiyata dahil)" : ""}{p.poolM !== 1 ? ` · havuz ×${p.poolM}` : ""} · aylık ≈ {tl(up)}</small> : <small style={{ color: "#c0392b" }}>{p.error}</small>}
      <div className="row" style={{ gap: 6, marginTop: 4 }}><button className="btn small" disabled={!p.ok} onClick={() => setAsk({ t: `${m.name} · ${CITY_MAP[cid]?.name}`, cost: pr, add: up, run: (x) => act(C.buyHome(s, m.id, cid, loc, pool), x) })}>Satın al</button>
        <button className="btn ghost small" onClick={() => toggle(m.id)}>{cmp.includes(m.id) ? "✓ Karşılaştır" : "Karşılaştır"}</button></div></div>; })}
    {tab === "cars" && cars.map(({ f, t, p }) => <div className="card" key={f.id + t}>
      <Img src={ES.carImg(f.id, t)} alt={f.models[t - 1]} /><b>{f.models[t - 1]}</b> <small>{f.name} · {f.kind} · {ES.TIER_NAMES[t - 1]}</small><br /><small>{tl(p)} · aylık ≈ {tl(ES.carUpkeep({ id: 0, fam: f.id, tier: t, since: s.day, paid: p, cond: 100 }, s.day).total)} · garaj {e.cars.length}/{ES.garageCap(e)}</small>
      <div className="row" style={{ gap: 6, marginTop: 4 }}>{full ? <button className="btn small" disabled={!!g.up} onClick={garAsk}>Garajı genişlet</button> : <button className="btn small" onClick={() => setAsk({ t: f.models[t - 1], cost: p, add: ES.carUpkeep({ id: 0, fam: f.id, tier: t, since: s.day, paid: p, cond: 100 }, s.day).total, run: (x) => act(C.buyCar(s, f.id, t), x) })}>Satın al</button>}
        <button className="btn ghost small" onClick={() => toggle(f.id + t)}>{cmp.includes(f.id + t) ? "✓ Karşılaştır" : "Karşılaştır"}</button></div></div>)}
    {cmp.length === 2 && (tab === "homes" || tab === "cars") && <div className="card"><b>Karşılaştırma</b>{cmp.map((k) => { const h = ES.HOME_MAP[k]; const f = ES.FAM_MAP[k.slice(0, -1)]; return h ? <div key={k}><small>{h.name}: {tl(h.price)} · {h.beds} oda · garaj {h.garage} · aylık %{(h.upkeep * 100).toFixed(2)}</small></div> : f ? <div key={k}><small>{f.models[Number(k.slice(-1)) - 1]}: {tl(ES.carPrice(f.id, Number(k.slice(-1))))} · {f.kind}</small></div> : null; })}</div>}
    {tab === "mine" && <>
      <div className="card"><b>Evlerim ({e.homes.length})</b>{e.homes.length === 0 && <div><small>Henüz ev yok.</small></div>}</div>
      {e.homes.map((h) => { const m = ES.HOME_MAP[h.model], br = ES.homeBreakdown(h); return <div className="card" key={h.id}><Img src={m.img} alt={m.name} /><b>{m.name}</b> · {CITY_MAP[h.city]?.name}{e.res === h.id ? " · 🏡 ikamet" : ""}<br />
        <small>Seviye {h.lvl}/5 · {ES.LVL_NAMES[h.lvl - 1]}{h.up ? ` · yükseltme: ${Math.max(0, h.up.until - s.day).toFixed(1)} gün` : ""} · değer {tl(ES.homeValue(h))} · aylık {tl(br.total)} (vergi {tl(br.tax)}, aidat {tl(br.dues)}, temizlik {tl(br.clean)}, bakım {tl(br.maint)}, sigorta {tl(br.insure)}, enerji {tl(br.energy)})</small>
        <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: "wrap" }}>{e.res !== h.id && <button className="btn small" onClick={(x) => act(C.setResidence(s, h.id), x)}>İkamet et</button>}
          {h.lvl < 5 && !h.up && <button className="btn small" onClick={() => setAsk({ t: `${m.name} → Seviye ${h.lvl + 1} (${ES.LVL_NAMES[h.lvl]}) · ${ES.UPG_DAYS[h.lvl - 1]} gün`, cost: ES.upgCost(h), add: Math.round(ES.homeUpkeep(h) * ES.UPG_UPKEEP * 0.6), run: (x) => act(C.upgradeHome(s, h.id), x) })}>Yükselt ({tl(ES.upgCost(h))})</button>}
          <button className="btn ghost small" onClick={() => setAsk({ t: `${m.name} satışı (tahmini değerin %${Math.round(ES.SELL_HAIRCUT * 100)} altında, harç ayrı)`, sell: true, cost: Math.round(ES.homeResale(h) * (1 - ES.SELL_FEE)), add: br.total, run: (x) => act(C.sellHome(s, h.id), x) })}>Sat</button></div>
        <small style={{ color: "var(--mut)" }}>Seviye farkı yalnız rozet/etiketle gösterilir; ayrı seviye görselleri sonraki sürümde.</small></div>; })}
      <div className="card"><Img src={`assets/garages/g${g.lvl}.png`} alt={`${ES.GARAGES[g.lvl - 1].name} görseli`} /><b>Garajım: {ES.GARAGES[g.lvl - 1].name}{g.packs ? ` + ${g.packs} ek paket` : ""} ({e.cars.length}/{gb.total})</b><br />
        <small>Kapasite: garaj {gb.garage}{gb.packs ? ` + paket ${gb.packs}` : ""} + evler {gb.homes} = {gb.total} araç · aylık işletme {tl(gu.total)} (elektrik {tl(gu.elektrik)}, güvenlik {tl(gu.guvenlik)}, bakım {tl(gu.bakim)}, otopark işletme {tl(gu.isletme)})</small><br />
        {g.up ? <small>Genişletme sürüyor: {Math.max(0, g.up.until - s.day).toFixed(1)} oyun günü kaldı</small> : <><small>Sonraki: <b>{gn.name}</b> · +{gn.add} araç · {tl(gn.price)}</small><br /><button className="btn small" onClick={garAsk}>Garajı genişlet ({tl(gn.price)})</button></>}
        {full && !g.up && <div className="warn">Garajın dolu: yeni araç için genişlet. Ev almak veya araç satmak zorunda değilsin.</div>}{e.cars.length === 0 && <div><small>Henüz araç yok.</small></div>}</div>
      {e.cars.map((c) => { const f = ES.FAM_MAP[c.fam], u = ES.carUpkeep(c, s.day); return <div className="card" key={c.id}><Img src={ES.carImg(c.fam, c.tier)} alt={f.models[c.tier - 1]} /><b>{f.models[c.tier - 1]}</b> <small>{f.name} · {ES.TIER_NAMES[c.tier - 1]}</small><br />
        <small>Durum %{Math.round(c.cond)} · tahmini değer {tl(ES.carValue(c, s.day))} · satış ≈ {tl(ES.carResale(c, s.day))} · aylık {tl(u.total)} (bakım {tl(u.maint)}, sigorta {tl(u.insure)}, vergi {tl(u.tax)}, garaj {tl(u.garage)})</small>
        <div className="row" style={{ gap: 6, marginTop: 4, flexWrap: "wrap" }}>{ES.serviceCost(c) > 0 && <button className="btn small" onClick={(x) => act(C.serviceCar(s, c.id), x)}>Servis ({tl(ES.serviceCost(c))})</button>}
          {c.tier < 4 && <button className="btn small" onClick={() => { const np = ES.carPrice(c.fam, c.tier + 1); setAsk({ t: `${f.models[c.tier - 1]} → ${f.models[c.tier]} (eski araç değerlenip takas edilir)`, cost: Math.round(Math.max(0, np - ES.carValue(c, s.day)) + np * 0.03), add: ES.carUpkeep({ ...c, tier: c.tier + 1, paid: np, cond: 100, since: s.day }, s.day).total - u.total, run: (x) => act(C.upgradeCar(s, c.id), x) }); }}>Yükselt</button>}
          <button className="btn ghost small" onClick={() => setAsk({ t: `${f.models[c.tier - 1]} satışı (tahmini değerin %${Math.round(ES.SELL_HAIRCUT * 100)} altında)`, sell: true, cost: Math.round(ES.carResale(c, s.day) * (1 - ES.SELL_FEE)), add: u.total, run: (x) => act(C.sellCar(s, c.id), x) })}>Sat</button></div></div>; })}
    </>}
    <small style={{ color: "var(--mut)" }}>Tamamen sanal oyun parası ve oyun içi varlık; görseller şablondur, gerçek dünya fiyat/özellik garantisi değildir. Hediye/aktarım yoktur.</small>
  </div></div>;
}
