import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as DL from "../engine/delivery";
import { tl } from "../engine/format";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
const ST: Record<string, string> = { pending: "Bekliyor", accepted: "Hazırlanıyor", prepared: "Hazır (paketle)", packed: "Paketli (kurye ata)", enroute: "Yolda", delivered: "Teslim edildi", canceled: "İptal", rejected: "Reddedildi", refunded: "İade" };
const AUTO: [("accept" | "pack" | "assign" | "ext"), string][] = [["accept", "Otomatik kabul (online sorumlusu gerekir)"], ["pack", "Otomatik paketleme (paketleyici gerekir)"], ["assign", "Otomatik kurye ataması"], ["ext", "Gerekirse dış kurye (masraflı)"]];

/** Aşama 9/20: online siparişler, otomasyon, kurye filosu. Müşteriler NPC'dir (simülasyon). */
export function OnlinePanel({ s, uid, act }: { s: GameState; uid: string; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid); const [tab, setTab] = useState<"orders" | "fleet">("orders");
  if (!b || !DL.eligible(b.type)) return null; const o = b.onl as DL.OnlineState | undefined, now = s.day * DL.DAY_MIN;
  if (!o?.on) return (<><h3>Online siparişler</h3><small style={{ color: "var(--mut)" }}>Talebinin %25'i bu kanaldan gelir; teslim edilemeyen sipariş gelir getirmez. Müşteriler NPC'dir.</small><button className="btn gold full" onClick={(e) => act(C.setOnline(s, uid, true), e)}>Online siparişi aç</button></>);
  const fv = DL.fleetView(s, b), left = (t: number) => Math.max(0, Math.round(t - now));
  return (<>
    <h3>Online siparişler · puan {o.rating.toFixed(2)} ★</h3>
    <div className="chips"><button className={"pillbtn" + (tab === "orders" ? " on" : "")} onClick={() => setTab("orders")}>Siparişler ({o.q.length})</button><button className={"pillbtn" + (tab === "fleet" ? " on" : "")} onClick={() => setTab("fleet")}>Kurye filosu ({o.veh.length})</button></div>
    {tab === "orders" && <>
      <div className="kv"><span>Teslim / iptal / geç / yanlış</span><span>{o.st.del} / {o.st.cancel + o.st.rej} / {o.st.late} / {o.st.wrong}</span><span>Ort. teslim</span><span>{o.st.del ? Math.round(o.st.sumMin / o.st.del) : 0} dk</span></div>
      {AUTO.map(([k, l]) => <label key={k} className="lrow"><span className="sp">{l}</span><input type="checkbox" checked={o.auto[k]} onChange={(e) => act(C.setAuto(s, uid, k, e.target.checked), undefined)} /></label>)}
      {o.q.length === 0 && <small style={{ color: "var(--mut)" }}>Şu an aktif sipariş yok.</small>}
      {o.q.slice(0, 40).map((x) => <div key={x.id} className="lrow"><span className="sp"><b>{x.cust}</b> · {x.item} · {tl(x.value)} · {x.dist} km<br /><small style={{ color: "var(--mut)" }}>{ST[x.st]} · söz verilen {x.promise} dk{x.st === "pending" ? ` · bekleme ${left(x.t0 + DL.PATIENCE)} dk` : x.tD ? ` · varış ${left(x.tD)} dk` : ""}{x.need ? ` · stok: ${x.need[1]} ${x.need[0]}` : ""}</small></span>
        {x.st === "pending" && <><button className="btn gold" onClick={(e) => act(C.acceptOrder(s, uid, x.id), e)}>Kabul</button><button className="btn ghost" onClick={(e) => act(C.rejectOrder(s, uid, x.id), e)}>Ret</button></>}
        {x.st === "prepared" && <button className="btn gold" onClick={(e) => act(C.packOrder(s, uid, x.id), e)}>Paketle</button>}
        {x.st === "packed" && <>{fv.vehicles.filter((v) => v.status === "boş").slice(0, 1).map((v) => <button key={v.id} className="btn gold" onClick={(e) => act(C.assignOrder(s, uid, x.id, v.id), e)}>Kuryeye ver</button>)}<button className="btn ghost" onClick={(e) => act(C.assignOrder(s, uid, x.id, "ext"), e)}>Dış kurye</button></>}
        {["accepted", "prepared", "packed"].includes(x.st) && <button className="btn ghost" onClick={(e) => act(C.cancelOrder(s, uid, x.id), e)}>İptal</button>}</div>)}
      {o.hist.slice(0, 5).map((x) => <div key={x.id} className="lrow"><span className="sp"><small style={{ color: "var(--mut)" }}>{ST[x.st]} · {tl(x.value)}{x.refund ? ` · iade ${tl(x.refund)}` : ""}{x.why ? ` · ${x.why}` : ""}</small></span>{x.st === "delivered" && (x.wrong || (x.late ?? 0) > 0) && <button className="btn ghost" onClick={(e) => act(C.refundOrder(s, uid, x.id), e)}>İade et</button>}</div>)}
      <button className="btn ghost full" onClick={(e) => act(C.setOnline(s, uid, false), e)}>Online siparişi kapat</button>
    </>}
    {tab === "fleet" && <>
      <div className="kv"><span>Sürücü (Kurye rolü)</span><span>{fv.drivers}</span><span>Araç</span><span>{fv.vehicles.length}</span><span>Günlük araç gideri</span><span>{tl(fv.dailyCost)}</span></div>
      {fv.drivers < fv.vehicles.length && <div className="warn">⚠ {fv.vehicles.length - fv.drivers} araç sürücüsüz: Personel ekranından 'Kurye' rolünde işe al.</div>}
      {fv.vehicles.map((v) => { const m = DL.COURIER_MODELS[v.lvl - 1]; return <div key={v.id} className="lrow"><img src={`./assets/courier/${m.img}.png`} width={44} height={44} alt="" /><span className="sp"><b>{m.name}</b> · sv.{v.lvl} · {v.status}<br /><small style={{ color: "var(--mut)" }}>durum %{Math.round(v.cond)} · {v.trips} sefer · baz {m.base} dk · gider/gün {tl(v.day)}</small></span>
        {v.lvl < 5 && <button className="btn ghost" onClick={(e) => act(C.upgradeVehicle(s, uid, v.id), e)}>Yükselt</button>}<button className="btn ghost" onClick={(e) => act(C.serviceVehicle(s, uid, v.id), e)}>Bakım</button><button className="btn ghost" onClick={(e) => act(C.sellVehicle(s, uid, v.id), e)}>Sat</button></div>; })}
      {DL.COURIER_MODELS.map((m) => <div key={m.lvl} className="lrow"><img src={`./assets/courier/${m.img}.png`} width={44} height={44} alt="" /><span className="sp"><b>{m.name}</b><br /><small style={{ color: "var(--mut)" }}>{tl(m.price)} · baz teslim {m.base} dk (rota kısmı)</small></span><button className="btn gold" onClick={(e) => act(C.buyVehicle(s, uid, m.lvl), e)}>Al</button></div>)}
      <small style={{ color: "var(--mut)" }}>Bir kurye aynı anda tek rota taşır. Süre = hazırlık + kuyruk + rota (mesafe, trafik, sürücü yıldızı, bakım). Rakamlar simülasyon dengesidir.</small>
    </>}
  </>);
}
