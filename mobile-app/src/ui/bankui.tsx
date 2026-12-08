import { useState } from "react";
import { BANK_CFG, depositsTotal, scoreClass, type Loan } from "../engine/bank";
import * as K from "../engine/bankops";
import * as E from "../engine/economy";
import { gameDate, tl } from "../engine/format";
import type { GameState } from "../engine/types";
import { CONFIG } from "../engine/data";
import { ConfirmBtn, SheetHead } from "./hire";

type Act = (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean;
const TERMS = [3, 6, 12, 24, 36, 48], DEP = [0, 7, 15, 30, 90, 180];
const KINDS: [string, string][] = [["approved", "Kredi onayı"], ["unlock", "Banka açıldı"], ["installment_paid", "Taksit ödendi"], ["installment_missed", "Taksit ödenemedi"], ["score_up", "Puan yükseldi"], ["score_down", "Puan düştü"], ["closed", "Kredi kapandı"], ["deposit_done", "Mevduat doldu"]];
const dayStr = (d: number) => `${gameDate(d)} (Gün ${Math.floor(d) + 1})`;
const Row = ({ k, v, c }: { k: string; v: string; c?: string }) => <div className="item"><span>{k}</span><b className={c}>{v}</b></div>;

export function BankSheet({ s, close, act, setS, init }: { s: GameState; close: () => void; act: Act; setS: (x: GameState) => void; init?: { amount: number } }) {
  const [tab, setTab] = useState<"home" | "take" | "loans" | "dep" | "ads" | "log">(init ? "take" : "home");
  const u = K.unlockStatus(s), b = s.bank;
  const tabs = [["home", "Genel"], ["take", "Kredi al"], ["loans", "Kredilerim"], ["dep", "Mevduat"], ["ads", "Kampanya"], ["log", "Geçmiş"]] as const;
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Banka" sub={u.open ? K.tierOf(s).name : "Kilitli"} close={close} />
      {!u.open ? (<>
        <div className="note"><b>Banka kilitli.</b> Şartlar tamamlanınca ücretsiz açılır; reklam ya da para gerekmez.</div>
        {u.items.map((x) => <div key={x.label} className="cbar"><span>{x.ok ? "✓" : "•"} {x.label}</span><div className="bar"><i style={{ width: `${Math.min(100, (x.have / x.need) * 100)}%` }} /></div></div>)}
        <button className="btn ghost full" onClick={close}>Kapat</button>
      </>) : (<>
        <div className="seg small" style={{ flexWrap: "wrap" }}>{tabs.map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
        {tab === "home" && <Home s={s} setS={setS} act={act} />}
        {tab === "take" && <Take s={s} act={act} init={init?.amount} done={() => setTab("loans")} />}
        {tab === "loans" && <Loans s={s} act={act} />}
        {tab === "dep" && <Deposits s={s} act={act} />}
        {tab === "ads" && <Ads s={s} act={act} />}
        {tab === "log" && <div className="items">{(b?.log ?? []).length === 0 ? <div className="note">Henüz işlem yok.</div> : b!.log.map((l, i) => <Row key={i} k={`${gameDate(l.day)} · ${l.text}`} v={l.amount ? (l.amount > 0 ? "+" : "") + tl(l.amount) : ""} c={l.amount > 0 ? "pos" : "neg"} />)}</div>}
        <div style={{ height: 8 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
      </>)}
    </div></div>
  );
}

function Home({ s, setS, act }: { s: GameState; setS: (x: GameState) => void; act: Act }) {
  const b = s.bank, cl = K.creditLimit(s), loans = b?.loans ?? [], next = loans.filter((l) => l.left > 0).sort((a, c) => a.nextDue - c.nextDue)[0];
  const over = loans.reduce((a, l) => a + l.overdue + l.lateFee, 0), score = b?.score ?? 500;
  return (<>
    {b && b.notes.length > 0 && <div className="note"><div className="row"><b className="sp">Bildirimler</b><button className="btn ghost" onClick={() => setS(K.clearNotes(s))}>Temizle</button></div>{b.notes.slice(0, 4).map((n) => <div key={n.id}><small>{gameDate(n.day)} · {n.text}</small></div>)}</div>}
    <div className="items">
      <Row k="Kullanılabilir nakit" v={tl(s.money)} /><Row k="Banka hesaplarındaki para" v={tl(depositsTotal(s))} />
      <Row k="Toplam kredi limiti" v={tl(cl.limit)} /><Row k="Kullanılabilir limit" v={tl(cl.available)} />
      <Row k="Aktif kredi" v={String(loans.length)} /><Row k="Toplam kalan borç" v={tl(cl.debt)} c={cl.debt > 0 ? "neg" : ""} />
      <Row k="Aylık toplam taksit" v={tl(loans.reduce((a, l) => a + l.inst, 0))} />
      <Row k="Sonraki ödeme" v={next ? dayStr(next.nextDue) : "—"} /><Row k="Gecikmiş borç + ceza" v={tl(over)} c={over > 0 ? "neg" : ""} />
      <Row k="Kredi puanı" v={`${score} · ${scoreClass(score)}`} /><Row k="Müşteri seviyesi" v={K.tierOf(s).name} />
    </div>
    <div className="note"><b>Patron Asistanı</b>{K.assistantTips(s).map((t) => <div key={t}><small>• {t}</small></div>)}<small style={{ color: "var(--mut)" }}>Asistan yalnızca öneri verir; senin onayın olmadan işlem yapmaz.</small></div>
    <h2>Bildirimleri aç/kapat</h2>
    <div className="chips">{KINDS.map(([k, l]) => <button key={k} className="btn ghost" style={{ opacity: b?.mute[k] ? 0.5 : 1 }} onClick={() => setS(K.setMute(s, k, !b?.mute[k]))}>{b?.mute[k] ? "✕ " : "✓ "}{l}</button>)}</div>
    <small style={{ color: "var(--mut)" }}>Bildirimler uygulama içindedir (telefon bildirimi henüz yok).</small>
  </>);
}

function Take({ s, act, init, done }: { s: GameState; act: Act; init?: number; done: () => void }) {
  const [type, setType] = useState("isletme"), [amount, setAmount] = useState(init ? Math.ceil(init / 100) * 100 : 10_000), [months, setMonths] = useState(12);
  const ty = BANK_CFG.types.find((x) => x.id === type)!, q = K.quoteLoan(s, type, amount, months), cl = K.creditLimit(s);
  return (<>
    <div className="seg small" style={{ flexWrap: "wrap" }}>{BANK_CFG.types.map((x) => <button key={x.id} className={type === x.id ? "on" : ""} onClick={() => { setType(x.id); setMonths(Math.min(Math.max(months, x.minTerm), x.maxTerm)); }}>{x.name.replace(" kredisi", "")}</button>)}</div>
    <small style={{ color: "var(--mut)" }}>{ty.desc} Amaç kısıtı yoktur: tutar kasana geçer.</small>
    <h2>Tutar · limit {tl(cl.available)}</h2>
    <input className="txt" inputMode="numeric" value={amount} onChange={(e) => setAmount(Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0))} />
    <div className="chips" style={{ marginTop: 6 }}>{[0.25, 0.5, 1].map((f) => <button key={f} className="btn ghost" onClick={() => setAmount(Math.floor(Math.min(cl.available, ty.maxPrincipal) * f / 100) * 100)}>%{f * 100}</button>)}</div>
    <h2>Vade (oyun ayı)</h2>
    <div className="chips">{TERMS.filter((t) => t >= ty.minTerm && t <= ty.maxTerm).map((t) => <button key={t} className={"btn " + (t === months ? "gold" : "ghost")} onClick={() => setMonths(t)}>{t} ay</button>)}</div>
    <small style={{ color: "var(--mut)" }}>1 oyun ayı = 30 gün = {CONFIG.dayRealSec * 30 / 60} gerçek dakika. {months} ay ≈ {Math.round(months * CONFIG.dayRealSec * 30 / 3600 * 10) / 10} gerçek saat.</small>
    <div className="items" style={{ marginTop: 8 }}>
      <Row k="Çekilecek kredi" v={tl(q.principal)} /><Row k="Toplam faiz" v={tl(q.interest) + (q.adApplied ? " (reklam indirimi dahil)" : "")} />
      <Row k="Toplam geri ödeme" v={tl(q.total)} /><Row k="Aylık taksit" v={tl(q.inst)} /><Row k="Taksit sayısı" v={String(q.months)} />
      <Row k="İlk taksit" v={`1 ay sonra · ${dayStr(q.firstDue)}`} /><Row k="Son ödeme" v={dayStr(q.lastDue)} />
      <Row k="Mevcut aylık net kâr" v={tl(q.monthlyNet)} c={q.monthlyNet >= 0 ? "pos" : "neg"} />
      <Row k="Taksitlerin aylık kâra oranı" v={isFinite(q.ratio) ? `%${Math.round(q.ratio * 100)}` : "kâr yok"} c={q.ratio > 0.8 ? "neg" : ""} />
      <Row k="Çekim sonrası tahmini nakit" v={tl(q.cashAfter)} />
    </div>
    {q.ratio > 1 && <div className="warn">⚠ Taksitler aylık net kârını aşıyor; ödeme günü nakdin yetmeyebilir.</div>}
    {q.err.map((e) => <div className="warn" key={e}>{e}</div>)}
    <div className="note">Kredi onaylanınca taksit planı <b>otomatik</b> kurulur; ilk taksit 1 ay sonra, sonrakiler her ay kasandan otomatik tahsil edilir; bankaya girip ödemen gerekmez. Nakit yetmezse ödenemeyen kısım gecikmiş borç olur (borç silinmez, sınırlı gecikme faizi işler).</div>
    <ConfirmBtn cls="btn gold full" label={`Onayla · ${tl(q.principal)} kredi çek`} disabled={!q.ok} ask={`${tl(q.principal)} çekilsin; ${q.months} ayda toplam ${tl(q.total)} otomatik ödenecek.`} onYes={(e) => { if (act(K.takeLoan(s, type, amount, months), e, `+${tl(q.principal)}`)) done(); }} />
  </>);
}

function LoanCard({ s, l, act }: { s: GameState; l: Loan; act: Act }) {
  const [m, setM] = useState<"" | "early" | "restr">(""), [amt, setAmt] = useState(10_000), [mode, setMode] = useState<"installment" | "term">("installment"), [rm, setRm] = useState(12);
  const ty = BANK_CFG.types.find((x) => x.id === l.type)?.name ?? l.type, rq = K.restructureQuote(l, rm), pay = K.payoffOf(l);
  return (
    <div className="card">
      <div className="row"><b className="sp">{ty} · {tl(l.principal)}</b><small>{l.paidN}/{l.n}</small></div>
      <div className="items">
        <Row k="Kalan planlı ödeme" v={tl(l.left)} /><Row k="Aylık taksit" v={tl(l.inst)} /><Row k="Sonraki ödeme" v={dayStr(l.nextDue)} />
        {(l.overdue > 0 || l.lateFee > 0) && <Row k={`Gecikmiş borç + ceza (${l.lateMonths} ay)`} v={tl(l.overdue + l.lateFee)} c="neg" />}
      </div>
      <div className="row" style={{ marginTop: 6, flexWrap: "wrap" }}>
        <button className="btn ghost sp" onClick={() => setM(m === "early" ? "" : "early")}>Erken öde</button>
        <button className="btn ghost sp" onClick={() => setM(m === "restr" ? "" : "restr")}>Yapılandır</button>
      </div>
      {m === "early" && <div style={{ marginTop: 8 }}>
        <small>Tam kapatma bedeli: <b>{tl(pay)}</b> (kalan faizin %{BANK_CFG.earlyInterestDiscount * 100}'i silinir, sözleşme toplamı {tl(l.left + l.overdue + l.lateFee)} yerine).</small>
        <ConfirmBtn cls="btn gold full" label={`Tam kapat · ${tl(pay)}`} disabled={s.money < pay} ask={`${tl(pay)} ödenip kredi kapatılsın mı?`} onYes={(e) => act(K.payEarly(s, l.id, "full"), e)} />
        <h2>Kısmi ödeme</h2>
        <input className="txt" inputMode="numeric" value={amt} onChange={(e) => setAmt(Number(e.target.value.replace(/\D/g, "")) || 0)} />
        <div className="seg small" style={{ marginTop: 6 }}><button className={mode === "installment" ? "on" : ""} onClick={() => setMode("installment")}>Taksiti azalt</button><button className={mode === "term" ? "on" : ""} onClick={() => setMode("term")}>Vadeyi kısalt</button></div>
        <ConfirmBtn cls="btn full" label={`Kısmi öde · ${tl(amt)}`} ask={`${tl(amt)} ödenip ${mode === "installment" ? "aylık taksit düşürülsün" : "vade kısaltılsın"} mı? (Kısmi ödemede faiz indirimi yoktur.)`} onYes={(e) => act(K.payEarly(s, l.id, amt, mode), e)} />
      </div>}
      {m === "restr" && <div style={{ marginTop: 8 }}>
        <div className="chips">{[6, 12, 24, 36].map((t) => <button key={t} className={"btn " + (t === rm ? "gold" : "ghost")} onClick={() => setRm(t)}>{t} ay</button>)}</div>
        <div className="items"><Row k="Yeni toplam geri ödeme" v={tl(rq.total)} /><Row k="Yapılandırma maliyeti" v={tl(rq.cost)} /><Row k="Yeni aylık taksit" v={tl(rq.inst)} /></div>
        <small style={{ color: "var(--mut)" }}>Kalan {BANK_CFG.restructureMax - l.restr} hakkın var; kredi puanı {BANK_CFG.scoreRestructure} etkilenir; gecikme sıfırlanır.</small>
        <ConfirmBtn cls="btn full" label="Yapılandır" disabled={l.restr >= BANK_CFG.restructureMax} ask={`${rm} ay vadeyle yeni toplam ${tl(rq.total)} ödenecek. Onaylıyor musun?`} onYes={(e) => act(K.restructure(s, l.id, rm), e)} />
      </div>}
    </div>
  );
}
function Loans({ s, act }: { s: GameState; act: Act }) {
  const ls = s.bank?.loans ?? [];
  return ls.length === 0 ? <div className="note">Aktif kredin yok. {s.bank?.completed ? `Tamamlanan kredi: ${s.bank.completed}.` : ""}</div> : <>{ls.map((l) => <LoanCard key={l.id} s={s} l={l} act={act} />)}</>;
}

function Deposits({ s, act }: { s: GameState; act: Act }) {
  const [amt, setAmt] = useState(10_000), [days, setDays] = useState(30);
  const ds = s.bank?.deposits ?? [], r = BANK_CFG.deposit[days];
  return (<>
    <div className="note">Faiz oranları sabit ve düşüktür: işletme yatırımı ve kredi maliyeti genelde mevduattan yüksektir, yani krediyle mevduat yaparak para üretilemez.</div>
    <input className="txt" inputMode="numeric" value={amt} onChange={(e) => setAmt(Number(e.target.value.replace(/\D/g, "")) || 0)} />
    <div className="chips" style={{ marginTop: 6 }}>{DEP.map((d) => <button key={d} className={"btn " + (d === days ? "gold" : "ghost")} onClick={() => setDays(d)}>{d === 0 ? "Vadesiz" : `${d} gün`}</button>)}</div>
    <small>{days === 0 ? `Vadesiz: 30 günde %${(r * 100).toFixed(1)} (istediğin an çek).` : `Vade sonunda +%${(r * 100).toFixed(1)} = ${tl(Math.round(amt * r))}. Erken bozarsan faiz kaybedilir.`}</small>
    <ConfirmBtn cls="btn gold full" label={`Yatır · ${tl(amt)}`} disabled={amt < 1000 || amt > s.money} ask={`${tl(amt)} ${days === 0 ? "vadesiz hesaba" : days + " günlük vadeli hesaba"} yatırılsın mı?`} onYes={(e) => act(K.openDeposit(s, amt, days), e)} />
    <h2>Hesaplarım</h2>
    {ds.length === 0 && <div className="note">Hesabın yok.</div>}
    {ds.map((d) => <div className="card" key={d.id}><div className="row"><b className="sp">{d.kind === "vadeli" ? `${d.days} gün vadeli` : "Vadesiz"} · {tl(d.amount)}</b>{d.kind === "vadeli" && <small>+{tl(d.interest)} · bitiş {gameDate(d.due)}</small>}</div>
      <ConfirmBtn cls="btn ghost full" label={d.kind === "vadeli" ? "Erken çek (faiz kaybolur)" : "Çek"} ask={d.kind === "vadeli" ? "Erken çekersen faizi kaybedersin. Devam?" : "Hesaptaki para kasana aktarılsın mı?"} onYes={(e) => act(K.withdrawDeposit(s, d.id), e)} /></div>)}
  </>);
}

function Ads({ s, act }: { s: GameState; act: Act }) {
  const ls = s.bank?.loans ?? [], now = Date.now();
  return (<>
    <div className="note">Tamamen isteğe bağlı. Reklam yalnızca ek avantaj verir; ana parayı düşürmez, borcu silmez. <b>DEMO:</b> gerçek reklam ağı bağlı değil; günlük reklam hakkı Ana ekrandakiyle ortaktır.</div>
    <div className="card"><b>Faiz indirimi (%{BANK_CFG.adInterestDiscount * 100})</b><br /><small style={{ color: "var(--mut)" }}>Sonraki kredinin faiz tutarı düşer. {s.bank?.discNext ? "Hazır ✓" : ""}</small>
      <button className="btn full" disabled={!!s.bank?.discNext} onClick={(e) => act(K.adLoanDiscount(s, now), e)}>İzle · faiz indirimi kazan</button></div>
    {ls.map((l) => <div className="card" key={l.id}><b>{BANK_CFG.types.find((x) => x.id === l.type)?.name} · {tl(l.principal)}</b>
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn sp" disabled={l.deferred} onClick={(e) => act(K.adDefer(s, now, l.id), e)}>İzle · taksiti {BANK_CFG.adDeferDays} gün ertele</button>
        <button className="btn sp" disabled={l.lateFee <= 0 || l.feeHalved} onClick={(e) => act(K.adLateHalf(s, now, l.id), e)}>İzle · ceza %50</button></div>
      <small style={{ color: "var(--mut)" }}>Erteleme borcu silmez, yalnızca ödeme gününü kaydırır; kredi başına bir kez.</small></div>)}
  </>);
}
