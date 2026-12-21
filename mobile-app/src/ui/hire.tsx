import { useState } from "react";
import { CONFIG, SECTOR_MAP } from "../engine/data";
import * as E from "../engine/cmd";
import { tl } from "../engine/format";
import type { Business, GameState, Worker } from "../engine/types";
import { Portrait, workerName } from "./avatar";
import { Icon } from "./icons";
import { Stars } from "./art";
import { WorkforcePanel } from "./workforce_ui";

type Act = (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean;

/** İki aşamalı onay düğmesi: ilk dokunuş "Emin misin?" gösterir. */
export function ConfirmBtn({ label, ask, onYes, cls = "btn", disabled }: { label: string; ask: string; onYes: (e: React.MouseEvent) => void; cls?: string; disabled?: boolean }) {
  const [on, setOn] = useState(false);
  if (!on) return <button className={cls} disabled={disabled} onClick={() => setOn(true)}>{label}</button>;
  return (<div className="confirm"><small>{ask}</small><div className="row"><button className="btn green sp" onClick={(e) => { setOn(false); onYes(e); }}>Evet, onayla</button><button className="btn ghost" onClick={() => setOn(false)}>Vazgeç</button></div></div>);
}

export const tierName = (stars: number) => ["", "Çırak", "Kalfa", "Usta", "Uzman", "Efsane"][stars];

/** Personel piyasası: 10 aday, farklı yıldız/seviye/fiyat. Her işe alım onaylıdır. */
export function HireSheet({ s, uid, close, act }: { s: GameState; uid: string; close: () => void; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid);
  if (!b) return null;
  const list = E.candidates(s, uid), full = b.staff >= E.staffCap(b);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Personel piyasası" sub={`${b.name} · ${b.staff}/${E.staffCap(b)} personel`} close={close} />
      <div className="note">Yıldız ve seviye yükseldikçe verim artar; işe alma ücreti ve aylık maaş da artar. Maaş bu ilin katsayısıyla hesaplanır. Sektörün uzman rolündeki (≥2★) adaylar “Uzman” etiketlidir: verim +%10, maaş +%15.</div>
      {full && <div className="warn">⚠ Personel kapasitesi dolu. İşletmeyi geliştirirsen kapasite artar.</div>}
      <WorkforcePanel s={s} uid={uid} act={act as any} />
      <h3>Aday personel</h3>
      {list.map((w) => <Candidate key={w.id} b={b} w={w} money={s.money} full={full} hire={(e) => act(E.hireWorker(s, uid, w.id), e, `-${tl(E.hireFee(b, w))}`)} />)}
      <div style={{ height: 8 }} />
      <ConfirmBtn cls="btn ghost full" label={`Adayları yenile (${tl(E.REFRESH_COST)})`} ask={`${tl(E.REFRESH_COST)} ödeyip 10 yeni aday görmek istiyor musun?`} onYes={() => act(E.refreshMarket(s))} />
      <div style={{ height: 8 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
function Candidate({ b, w, money, full, hire }: { b: Business; w: Worker; money: number; full: boolean; hire: (e: React.MouseEvent) => void }) {
  const fee = E.hireFee(b, w), pay = E.workerMonthly(b, w), q = E.workerQ(w);
  return (
    <div className="cand">
      <Portrait seed={w.id} size={48} />
      <div className="sp"><b>{workerName(w.id)}</b><br /><Stars n={w.stars} /> <small style={{ color: "var(--mut)" }}>{tierName(w.stars)} · Sv {w.level} · {w.job}</small>{w.spec && <small className="pos"> · Uzman</small>}<br />
        <small className="pos">Verim ×{q.toFixed(2)}</small> <small style={{ color: "var(--mut)" }}>· maaş {tl(pay)}/ay</small></div>
      <ConfirmBtn cls="btn gold" label={tl(fee)} ask={`${workerName(w.id)} işe alınsın mı? ${tl(fee)} ödenir, aylık maaş ${tl(pay)}.`} disabled={full || money < fee} onYes={hire} />
    </div>
  );
}

/** Tüm sheet'lerde ortak üst çubuk: geri + başlık. */
export function SheetHead({ title, sub, close }: { title: string; sub?: string; close: () => void }) {
  return (<div className="sheethead"><button className="backbtn" onClick={close} aria-label="Geri"><Icon n="back" /></button><div className="sp"><b>{title}</b>{sub && <><br /><small style={{ color: "var(--mut)" }}>{sub}</small></>}</div></div>);
}

export function Staff({ s, act, setTab, hire }: { s: GameState; act: Act; setTab: (t: any) => void; hire: (uid: string) => void }) {
  const total = s.businesses.reduce((a, b) => a + b.staff, 0);
  const left = CONFIG.payCycleDays - (s.day % CONFIG.payCycleDays);
  const list = s.businesses.slice(0, 40);
  return (<div className="cols">
    <div>
      <div className="card">
        <small style={{ color: "var(--mut)" }}>AYLIK PERSONEL GİDERİ</small>
        <div className="cash" style={{ fontSize: 28 }}>{tl(E.payroll(s))}</div>
        <small style={{ color: "var(--mut)" }}>{total} çalışan · sonraki maaş {Math.ceil(left)} oyun günü sonra · ödenmemiş {tl(s.unpaid)}</small>
      </div>
      <div className="note">İşe alırken 1–5 yıldızlı, farklı seviyede 10 aday görürsün; yıldız ve seviye yükseldikçe verim, ücret ve maaş artar. Eğitim, terfi ve gerçek meslek etkileri sonraki aşamada.</div>
      {total === 0 && <button className="btn gold full" onClick={() => setTab("biz")}>İşletmene personel al</button>}
    </div>
    <div>
      {list.map((b) => { const crew = b.crew ?? [], generic = Math.max(0, b.staff - crew.length); return (<div key={b.uid}>
        <h2>{b.name} · {b.staff}/{E.staffCap(b)} (min {SECTOR_MAP[b.type].minStaff})</h2>
        <div className="workers">
          {crew.map((w) => <Worker key={w.id} b={b} w={w} fire={(e) => act(E.fire(s, b.uid, w.id), e)} train={(e) => act(E.trainWorker(s, b.uid, w.id), e)} />)}
          {Array.from({ length: generic }, (_, i) => { const w: Worker = { id: `${b.uid}-g${i}`, stars: 1, level: 1, job: "Genel işçi" }; return <Worker key={w.id} b={b} w={w} fire={(e) => act(E.fire(s, b.uid), e)} />; })}
          <div className="worker add"><button className="btn sp" onClick={() => hire(b.uid)}>＋ Personel piyasası (10 aday)</button></div>
        </div></div>); })}
      {s.businesses.length > 40 && <small style={{ color: "var(--mut)" }}>İlk 40 işletme gösteriliyor.</small>}
      {s.businesses.length === 0 && <div className="note">Önce bir işletme kur.</div>}
    </div>
  </div>);
}
function Worker({ b, w, fire, train }: { b: Business; w: Worker; fire: (e: React.MouseEvent) => void; train?: (e: React.MouseEvent) => void }) {
  return (<div className="worker">
    <Portrait seed={w.id} size={52} />
    <div className="sp"><b>{workerName(w.id)}</b><br /><Stars n={w.stars} /> <small style={{ color: "var(--mut)" }}>{tierName(w.stars)} · Sv {w.level} · {w.job}</small>{w.spec && <small className="pos"> · Uzman</small>}</div>
    <div style={{ textAlign: "right" }}><b className="gold-t">{tl(E.workerMonthly(b, w))}</b><br /><small style={{ color: "var(--mut)" }}>aylık maaş</small>
      <div style={{ marginTop: 4 }}>{train && w.level < E.SPEC.trainMaxLevel(w.stars) && <><button className="btn ghost" onClick={train}>Eğit −{tl(Math.round(E.hireFee(b, w) * E.SPEC.trainCostMult))}</button> </>}<ConfirmBtn cls="btn ghost" label="Çıkar" ask={`${workerName(w.id)} işten çıkarılsın mı?`} onYes={fire} /></div></div>
  </div>);
}
