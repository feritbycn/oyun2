import { useState } from "react";
import { api } from "../net";
import { tl } from "../engine/format";
import { FAMS, FAM_MAP, carPrice } from "../engine/estate";
import { ConfirmModal, type Ask } from "./kit";

const key = () => "k" + Math.random().toString(36).slice(2) + Date.now().toString(36);
const CMD_TR: Record<string, string> = { __lease: "İşletme kirala", buyHome: "Klan evi al", buyCar: "Klan aracı al", buyCars: "Klan araçları al", upgradeGarage: "Klan garajı genişlet", sellCar: "Klan aracı sat", sellHome: "Klan evi sat", hire: "Personel", upgrade: "Yükseltme" };
const TABS = [["garage", "Garaj"], ["cars", "Araçlar"], ["homes", "Evler"], ["biz", "İşletmeler"], ["inv", "Yatırımlar"], ["fin", "Finans"], ["prest", "Prestij"]] as const;
const ST: Record<string, string> = { pending: "Bekliyor", executed: "Uygulandı", rejected: "Reddedildi", expired: "Süresi doldu", failed: "Başarısız" };

/** Aşama 7: klan varlık yönetimi. Veri yalnız klan durumundan gelir; her harcama klan kasasından ve iki yetkili onayıyla yapılır. */
export function ClanAssetsPanel({ d, canAct, isLeader, say, reload }: { d: any; canAct: boolean; isLeader: boolean; say: (t: string, e?: boolean) => void; reload: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("garage"), [fam, setFam] = useState(FAMS[0].id), [tier, setTier] = useState(1), [qty, setQty] = useState(1), [ask, setAsk] = useState<null | Ask>(null);
  const cmd = async (type: string, args: any, note: string) => { try { const r: any = await api("/v1/clans/mine/econ/cmd", "POST", { key: key(), type, args, note }); say(r?.pending ? `Öneri açıldı: ${r.need} yetkili onayı gerekir` : "Yapıldı"); reload(); } catch (e: any) { say(e.message, true); } };
  const g = d.garage, f = FAM_MAP[fam], unit = carPrice(fam, tier);
  const hist = (d.proposals ?? []).filter((p: any) => p.status !== "pending");
  return (<div style={{ marginTop: 8 }}>
    <div className="seg small" style={{ overflowX: "auto" }}>{TABS.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === "garage" && <div className="card"><b>Klan garajı · {g.used}/{g.cap} araç</b>
      <div className="note">{g.name} · aylık bakım {tl(g.upkeep)} · kişisel garajdan ayrıdır; klan araçları üyelerin garajına alınamaz.</div>
      {g.building > 0 && <div className="note">İnşaat sürüyor · {g.building} gün kaldı</div>}
      {canAct && !g.next.building && g.next.price > 0 && <button className="btn gold" onClick={() => setAsk({ title: g.next.name, sub: `+${g.next.add} araç kapasitesi · klan kasasından, iki yetkili onayına sunulur`, total: g.next.price, monthly: 0, okLabel: "Onaya sun", run: () => cmd("upgradeGarage", {}, "Klan garajı genişletme") })}>Garajı genişlet · {tl(g.next.price)}</button>}
      {!canAct && <small>Genişletmeyi lider/yardımcı/subay önerir; iki yetkili onaylar.</small>}</div>}
    {tab === "cars" && <div className="card"><b>Klan araçları ({d.cars.length})</b>
      {d.cars.map((c: any) => <div key={c.id} className="lrow"><img src={`/${c.img}`} alt="" style={{ width: 64, borderRadius: 8 }} /><span className="sp"><b>{c.name}</b>{c.fav ? " ⭐" : ""}<br /><small>değer {tl(c.value)} · aylık {tl(c.monthly)} · yıllık {tl(c.yearly)}</small></span>{isLeader && !c.fav && <button className="btn ghost" onClick={() => cmd("setFavCar", { id: c.id }, "Klan vitrin aracı")}>Vitrin</button>}</div>)}
      {!d.cars.length && <small>Klan henüz araç almadı.</small>}
      {canAct && <div className="row"><select className="txt" value={fam} onChange={(e) => setFam(e.target.value)}>{FAMS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><select className="txt" value={tier} onChange={(e) => setTier(Number(e.target.value))}>{[1, 2, 3, 4].map((x) => <option key={x} value={x}>{f.models[x - 1]}</option>)}</select><input className="txt" type="number" min={1} max={100} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} style={{ width: 64 }} /></div>}
      {canAct && <button className="btn" disabled={g.used + qty > g.cap} onClick={() => setAsk({ title: `${qty} × ${f.models[tier - 1]}`, sub: "klan kasasından, iki yetkili onayına sunulur", img: `/assets/cars/${fam}_${tier}.png`, unit, qty, total: unit * qty, monthly: 0, okLabel: "Onaya sun", run: () => cmd("buyCars", { fam, tier, qty }, `${qty} araç`) })}>{g.used + qty > g.cap ? "Garaj yetersiz" : `Satın al · ${tl(unit * qty)}`}</button>}</div>}
    {tab === "homes" && <div className="card"><b>Klan evleri ({d.homes.length})</b>
      {d.homes.map((h: any) => <div key={h.id} className="lrow"><img src={`/${h.img}`} alt="" style={{ width: 64, borderRadius: 8 }} /><span className="sp"><b>{h.name}</b>{h.fav ? " ⭐ prestij evi" : ""}<br /><small>seviye {h.lvl} · aylık {tl(h.monthly)} · yıllık {tl(h.yearly)}</small></span>{isLeader && !h.fav && <button className="btn ghost" onClick={() => cmd("setFavHome", { id: h.id }, "Klan prestij evi")}>Prestij</button>}</div>)}
      {!d.homes.length && <small>Klan henüz ev almadı.</small>}</div>}
    {tab === "biz" && <div className="card"><b>Klan işletmeleri (kiralık)</b>{d.report.businesses.map((b: any) => <small key={b.uid} style={{ display: "block" }}>{b.name} · seviye {b.level} · net/gün {tl(b.net)}</small>)}{!d.report.businesses.length && <small>Kiralanmış işletme yok. Ticari mekân yalnız kiralanır.</small>}</div>}
    {tab === "inv" && <div className="card"><b>Klan yatırımları</b><small style={{ display: "block" }}>Aktif yatırım kalemi: {d.investments}</small></div>}
    {tab === "fin" && <div className="card"><b>Klan finans merkezi</b>
      <div className="note">Aylık varlık gideri {tl(d.costs.monthly)} · yıllık {tl(d.costs.yearly)} · borç {tl(d.arrears)}</div>
      {(d.fin ?? []).slice(0, 12).map((r: any) => <small key={r.n} style={{ display: "block" }}>gün {r.d} · {r.what} · {tl(r.a)} · {r.st}</small>)}
      <b style={{ display: "block", marginTop: 6 }}>Harcama geçmişi</b>
      {hist.slice(0, 15).map((p: any) => <small key={p.id} style={{ display: "block" }}>#{p.id} {CMD_TR[p.cmd] ?? p.cmd} · ≈{tl(Number(p.est_cost))} · {ST[p.status] ?? p.status}<br />Başlatan: {p.proposer_name} · Onaylayan: {(p.approvers ?? []).join(", ") || "—"}{p.rejecters?.length ? ` · Reddeden: ${p.rejecters.join(", ")}` : ""}</small>)}
      {!hist.length && <small>Henüz sonuçlanmış harcama yok.</small>}</div>}
    {tab === "prest" && <div className="card"><b>Prestij · {d.prestige.total}</b><small style={{ display: "block" }}>Farklı ev/araç modelleri ve klan seviyesi prestije katkı verir. Prestij para kazandırmaz; net işletme kârı en çok %25.</small></div>}
    {ask && <ConfirmModal ask={ask} balance={d.balance} onClose={() => setAsk(null)} />}
  </div>);
}
