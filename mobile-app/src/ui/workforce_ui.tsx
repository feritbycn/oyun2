import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as WF from "../engine/workforce";
import * as E from "../engine/economy";
import { tl } from "../engine/format";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;

/** Aşama 8/20: toplu yönetim — özet, darboğaz/öneri, vardiya, rol/yıldız dağılımı, toplu işe alım/çıkarma/eğitim. */
export function WorkforcePanel({ s, uid, act }: { s: GameState; uid: string; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid); const [role, setRole] = useState("isci"), [stars, setStars] = useState(1), [n, setN] = useState("10");
  if (!b) return null;
  const w = WF.workload(s, b), dist = WF.distribution(b), roles = WF.rolesFor(b.type), k = Math.max(1, Math.floor(Number(n) || 0)), pay = E.monthlyPay(b);
  const fee = Math.round(E.hireFee(b, { stars, level: 1 }) * (WF.ROLE_MAP[role]?.pay ?? 1) * k);
  return (<>
    <h3>Toplu yönetim</h3>
    <div className="kv"><span>Toplam personel</span><span>{b.staff.toLocaleString("tr-TR")}</span><span>İş istasyonu</span><span>{w.stations.toLocaleString("tr-TR")} ({WF.shiftsOf(b)} vardiya)</span>
      <span>Açık pozisyon / boşta</span><span>{w.open} / {w.idle.toLocaleString("tr-TR")}</span><span>İş gücü birimi</span><span>{w.units.toFixed(1)}</span><span>Koordinasyon</span><span>%{Math.round(w.coordination * 100)}</span>
      <span>Hata oranı</span><span>%{(w.errRate * 100).toFixed(1)}</span><span>Aylık maaş</span><span>{tl(pay)}</span><span>Sonraki ödeme</span><span>{WF.nextPayIn(s).toFixed(1)} gün</span>
      {b.err && <><span>Hata / kayıp (toplam)</span><span>{b.err.n} / {tl(b.err.loss)}</span></>}</div>
    {w.advice.map((a, i) => <div key={i} className="warn">⚠ {a}</div>)}
    <div className="chips">{[1, 2, 3].map((v) => <button key={v} className={"pillbtn" + (WF.shiftsOf(b) === v ? " on" : "")} onClick={(e) => act(C.setShifts(s, uid, v), e)}>{v} vardiya</button>)}</div>
    {dist.map((d) => <div key={d.role + d.stars} className="lrow"><span className="sp"><b>{WF.ROLE_MAP[d.role]?.name ?? d.role}</b> {d.stars}★ × {d.n.toLocaleString("tr-TR")}</span>
      {b.coh?.some((c) => c.role === d.role && c.stars === d.stars) && <><button className="btn ghost" onClick={(e) => act(C.trainCohort(s, uid, d.role, d.stars), e)}>Eğit</button><button className="btn ghost" onClick={(e) => act(C.bulkFire(s, uid, d.role, d.stars, k), e)}>Çıkar {k}</button></>}</div>)}
    <label>Rol <select className="txt" value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label>Yıldız <select className="txt" value={stars} onChange={(e) => setStars(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((v) => <option key={v} value={v}>{v}★</option>)}</select></label>
    <div className="chips">{[1, 10, 50, 100, 200, 1000, 5000].map((v) => <button key={v} className={"pillbtn" + (k === v ? " on" : "")} onClick={() => setN(String(v))}>{v}</button>)}</div>
    <label>Adet <input className="txt" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} /></label>
    <button className="btn gold full" onClick={(e) => act(C.bulkHire(s, uid, role, stars, k), e)}>{k.toLocaleString("tr-TR")} kişi işe al ({tl(fee)})</button>
    <small style={{ color: "var(--mut)" }}>Tavan yok; ama istasyon, makine ve yönetim kapsamı aşılınca fazla personel çıktı üretmez, yalnız maaş yükü getirir. Maaş her gün tahakkuk eder (ciro düşse de ödenir). Sigorta/vergi ayrıca modellenmedi.</small>
  </>);
}
