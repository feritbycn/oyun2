import { useCallback, useEffect, useRef, useState } from "react";
import { CONFIG, LEAGUES, PLANNED_SECTORS, SECTORS, SECTOR_MAP, STAR_NAMES, MAX_LEVEL } from "../engine/data";
import * as E from "../engine/economy";
import { dur, gameDate, tl } from "../engine/format";
import { load, save, wipe } from "../engine/storage";
import type { Business, GameState, OfflineReport } from "../engine/types";
import { BuildingArt, LeagueBadge, Stars } from "./art";

type Tab = "home" | "biz" | "rank" | "clan" | "social";
type Fx = { id: number; x: number; y: number; text: string };

function beep(on: boolean, f = 880) {
  if (!on) return;
  try {
    const A = window.AudioContext || (window as any).webkitAudioContext; const c = new A();
    const o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.value = f;
    o.frequency.exponentialRampToValueAtTime(f * 1.6, c.currentTime + 0.12);
    g.gain.setValueAtTime(0.12, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.22);
    o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.25); setTimeout(() => c.close(), 400);
  } catch { /* ses yok */ }
}

export default function App() {
  const [s, setS] = useState<GameState | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [sheet, setSheet] = useState<null | { k: "detail"; uid: string } | { k: "market" } | { k: "settings" }>(null);
  const [report, setReport] = useState<OfflineReport | null>(null);
  const [toast, setToast] = useState<{ t: string; err?: boolean } | null>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const ref = useRef<GameState | null>(null);
  ref.current = s;

  useEffect(() => {
    const saved = load();
    if (saved) {
      const r = E.applyOffline(saved, Date.now());
      setS(r.s); if (r.report) setReport(r.report);
    }
  }, []);
  useEffect(() => { if (s) document.documentElement.dataset.theme = s.theme; }, [s?.theme]);

  // oyun döngüsü
  useEffect(() => {
    const id = setInterval(() => {
      const cur = ref.current; if (!cur) return;
      const elapsed = (Date.now() - cur.lastReal) / 1000;
      if (elapsed > 90) { const r = E.applyOffline(cur, Date.now()); setS(r.s); if (r.report) setReport(r.report); }
      else if (elapsed > 0.2) setS(E.tick(cur, elapsed));
    }, 500);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const id = setInterval(() => { if (ref.current) save(ref.current); }, 4000);
    const onHide = () => { if (ref.current) save(ref.current); };
    document.addEventListener("visibilitychange", onHide); window.addEventListener("pagehide", onHide);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onHide); window.removeEventListener("pagehide", onHide); };
  }, []);

  const say = useCallback((t: string, err = false) => { setToast({ t, err }); setTimeout(() => setToast(null), 1800); }, []);
  const burst = useCallback((e: { clientX: number; clientY: number } | null, text: string) => {
    const x = e?.clientX ?? 200, y = e?.clientY ?? 300, id = Math.random();
    setFx((f) => [...f, { id, x, y, text }]); setTimeout(() => setFx((f) => f.filter((k) => k.id !== id)), 1200);
  }, []);
  const act = useCallback((r: E.Result, e?: React.MouseEvent, okFx?: string) => {
    if (!r.ok) { say(r.error, true); beep(ref.current?.sound ?? false, 220); return false; }
    setS(r.s); if (r.msg) say(r.msg);
    if (okFx) { burst(e ?? null, okFx); beep(r.s.sound); }
    return true;
  }, [say, burst]);

  if (!s) return <Welcome onStart={(name) => { const g = E.newGame(name); setS(g); save(g); }} />;

  const worth = E.netWorth(s), lg = E.leagueOf(worth), lvl = E.playerLevel(s.xp);
  const curXp = E.xpForLevel(lvl), nxtXp = E.xpForLevel(lvl + 1);
  const detail = sheet?.k === "detail" ? s.businesses.find((b) => b.uid === sheet.uid) : undefined;

  return (
    <div className="app">
      <div className="top">
        <div className="avatar">{s.name.slice(0, 1).toUpperCase()}</div>
        <div className="who">
          <b>{s.name} · Sv {lvl}</b>
          <small>{lg.name} · {gameDate(s.day)}</small>
          <div className="lvbar"><i style={{ width: `${Math.min(100, ((s.xp - curXp) / (nxtXp - curXp)) * 100)}%` }} /></div>
        </div>
        <div className="pill">💎 {s.diamonds}</div>
        <button className="iconbtn" onClick={() => setSheet({ k: "settings" })} aria-label="Ayarlar">⚙</button>
      </div>

      <div className="scroll" key={tab}>
        {tab === "home" && <Home s={s} act={act} setTab={setTab} setSheet={setSheet} />}
        {tab === "biz" && <Biz s={s} act={act} setSheet={setSheet} />}
        {tab === "rank" && <Rank s={s} />}
        {tab === "clan" && <Soon title="Klan" phase="Aşama 6–7" items={["Klan kurma, başvuru, yetkiler", "Klan kasası ve İttifak Altını", "Ekonomik klan savaşları ve ortak projeler"]} />}
        {tab === "social" && <Soon title="Sosyal" phase="Aşama 5" items={["Arkadaşlık ve özel mesaj", "Dünya / klan / ticaret sohbeti", "Para transferi ve ortak şirketler"]} />}
      </div>

      <nav className="tabs">
        {([["home", "🏠", "Ana Sayfa"], ["biz", "🏢", "İşletmeler"], ["rank", "🏆", "Sıralama"], ["clan", "🛡", "Klan"], ["social", "💬", "Sosyal"]] as const).map(([k, ic, lb]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}><span>{ic}</span>{lb}</button>
        ))}
      </nav>

      {sheet?.k === "market" && <Market s={s} close={() => setSheet(null)} act={act} />}
      {detail && <Detail s={s} b={detail} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "settings" && <Settings s={s} setS={setS} close={() => setSheet(null)} />}
      {report && <Offline s={s} r={report} close={() => setReport(null)} onDouble={() => { const d = E.doubleOffline(s, report); if (d.ok) { setS(d.s.s); setReport(d.s.r); say("Demo ödülü verildi"); } else say(d.error, true); }} />}
      {toast && <div className={`toast ${toast.err ? "err" : ""}`}>{toast.t}</div>}
      {fx.map((f) => <span key={f.id} className="float" style={{ left: f.x - 30, top: f.y - 20 }}>{f.text}</span>)}
      {fx.flatMap((f) => [0, 1, 2, 3, 4, 5].map((i) => <span key={`${f.id}-${i}`} className="coin" style={{ left: f.x, top: f.y, ["--dx" as any]: `${(i - 2.5) * 22}px`, ["--dy" as any]: `${-40 - (i % 3) * 22}px` }} />))}
    </div>
  );
}

function Welcome({ onStart }: { onStart: (n: string) => void }) {
  const [n, setN] = useState("");
  return (
    <div className="welcome app"><div>
      <svg width="96" height="96" viewBox="0 0 48 48"><path d="M24 3 42 10v14c0 10-8 17-18 21C14 41 6 34 6 24V10z" fill="#ffc83d" /><text x="24" y="31" textAnchor="middle" fontSize="20" fontWeight="900" fill="#2a1a00">PS</text></svg>
      <h1>PATRONLAR SAVAŞI</h1>
      <p><b>ŞİRKETİNİ KUR. EKİBİNİ OLUŞTUR. SERVETİNİ BÜYÜT. ZİRVEYE HÜKMET.</b></p>
      <p>{tl(CONFIG.startCash)} sermaye ile başla.</p>
      <input className="txt" placeholder="Patron adın" maxLength={18} value={n} onChange={(e) => setN(e.target.value)} />
      <div style={{ height: 10 }} />
      <button className="btn gold full" onClick={() => onStart(n.trim() || "Patron")}>Oyuna Başla</button>
      <div className="note">Yerel demo modu: sunucuya bağlı değil. İlerlemen yalnızca bu cihazda saklanır; gerçek oyuncu, sıralama veya klan verisi yoktur.</div>
    </div></div>
  );
}

type Act = (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean;

function tips(s: GameState): string[] {
  const out: string[] = [];
  const pr = E.payroll(s), left = CONFIG.payCycleDays - (s.day % CONFIG.payCycleDays);
  if (s.unpaid > 0) out.push(`Ödenmemiş ${tl(s.unpaid)} maaş borcunuz var; verimlilik düşüyor.`);
  else if (pr > 0 && left <= 3 && s.money < pr) out.push(`Maaş ödemenize ${Math.ceil(left)} oyun günü kaldı ve kasada ${tl(pr)} yok.`);
  for (const b of s.businesses) {
    const sec = SECTOR_MAP[b.type];
    if (b.staff < sec.minStaff) out.push(`${b.name}: ${sec.minStaff - b.staff} personel eksik, üretim yavaş.`);
    else if (b.pending >= E.pendingCap(b, s.day) * 0.9) out.push(`${b.name} deposu dolmak üzere; geliri toplayın.`);
    if (E.netPerDay(b, s.day, s.unpaid) < 0) out.push(`${b.name} zarar ediyor.`);
  }
  const nl = E.nextLeague(E.netWorth(s)); if (nl) out.push(`Bir üst lige (${nl.name}) ulaşmak için ${tl(nl.min - E.netWorth(s))} gerekiyor.`);
  const aff = SECTORS.filter((x) => x.cost <= s.money && E.playerLevel(s.xp) >= x.reqLevel).sort((a, b) => E.paybackDays(a) - E.paybackDays(b))[0];
  if (aff) out.push(`${aff.name} mevcut bütçenize uygun; tahmini geri dönüş ${E.paybackDays(aff)} oyun günü.`);
  return out.slice(0, 4);
}

function Home({ s, act, setTab, setSheet }: { s: GameState; act: Act; setTab: (t: Tab) => void; setSheet: (x: any) => void }) {
  const inc = E.incomeSummary(s), worth = E.netWorth(s), lg = E.leagueOf(worth);
  const pending = s.businesses.reduce((a, b) => a + b.pending, 0);
  const staff = s.businesses.reduce((a, b) => a + b.staff, 0);
  const left = CONFIG.payCycleDays - (s.day % CONFIG.payCycleDays);
  const last = s.ledger.slice(-14), max = Math.max(1, ...last.map((d) => d.income));
  const T = tips(s);
  return (<>
    <div className="hero">
      <div className="row"><LeagueBadge name={lg.name} color={lg.color} /><div><small>Servet ligi</small><br /><b>{lg.name}</b></div><div className="sp" /><div style={{ textAlign: "right" }}><small>Net servet</small><br /><b>{tl(worth)}</b></div></div>
      <div style={{ height: 8 }} /><small>Toplam nakit</small><div className="cash">{tl(s.money)}</div>
    </div>
    <div className="grid2">
      <div className="stat"><small>Günlük gelir (ciro)</small><b className="pos">{tl(inc.dailyIncome)}</b></div>
      <div className="stat"><small>Günlük gider</small><b className="neg">{tl(inc.dailyExpense)}</b></div>
      <div className="stat"><small>Aylık tahmini net kâr</small><b className={inc.monthlyNet >= 0 ? "pos" : "neg"}>{tl(inc.monthlyNet)}</b></div>
      <div className="stat"><small>Toplanmayı bekleyen</small><b>{tl(pending)}</b></div>
      <div className="stat"><small>İşletme / personel</small><b>{s.businesses.length} / {staff}</b></div>
      <div className="stat"><small>Yaklaşan maaş</small><b>{staff ? `${tl(E.payroll(s))} · ${Math.ceil(left)} gün` : "—"}</b></div>
      <div className="stat"><small>Banka borçları</small><b>0 ₺</b></div>
      <div className="stat"><small>Ödenmemiş maaş</small><b className={s.unpaid ? "neg" : ""}>{tl(s.unpaid)}</b></div>
    </div>
    {pending >= 1 && <button className="btn green full" style={{ marginTop: 12 }} onClick={(e) => act(E.collectAll(s), e, `+${tl(pending)}`)}>Tüm Kazançları Topla ({tl(pending)})</button>}
    {s.businesses.length === 0 && <button className="btn gold full" style={{ marginTop: 12 }} onClick={() => setSheet({ k: "market" })}>İlk işletmeni kur</button>}

    {T.length > 0 && <><h2>Patron Asistanı</h2>{T.map((t, i) => <div className="tip" key={i}>💡 {t}</div>)}</>}

    <h2>Görevler</h2>
    {s.tasks.map((t) => { const d = E.TASKS.find((x) => x.id === t.id)!; return (
      <div key={t.id} className={`card task ${t.done ? "done" : ""}`}>
        <div className="chk">{t.done ? "✓" : ""}</div>
        <div className="sp"><b>{d.title}</b><br /><small style={{ color: "var(--mut)" }}>{d.hint}</small></div>
        {t.claimed ? <small>Alındı</small> : <button className="btn gold" disabled={!t.done} onClick={(e) => act(E.claimTask(s, t.id), e, `+${tl(d.reward)}`)}>{tl(d.reward)}</button>}
      </div>); })}

    <h2>Gelir – Gider (son 14 gün)</h2>
    <div className="card">
      {last.length < 2 ? <small style={{ color: "var(--mut)" }}>Veri birikiyor…</small> :
        <div className="chart">{last.map((d) => <div key={d.day} title={`Gün ${d.day}`}>
          <i style={{ height: `${(d.income / max) * 100}%`, background: "var(--green)" }} />
          <i style={{ height: `${((d.opex + d.salary) / max) * 100}%`, background: "var(--red)" }} />
        </div>)}</div>}
      <small style={{ color: "var(--mut)" }}>Yeşil: ciro · Kırmızı: işletme gideri + maaş</small>
    </div>
    <button className="btn ghost full" onClick={() => setTab("biz")}>İşletmelerime git</button>
  </>);
}

function BizCard({ s, b, act, open }: { s: GameState; b: Business; act: Act; open: () => void }) {
  const cap = E.pendingCap(b, s.day), pct = Math.min(100, (b.pending / cap) * 100), pr = E.problems(s, b);
  return (
    <div className="card">
      <div className="biz" onClick={open}>
        <div className="art"><BuildingArt type={b.type} stars={b.stars} level={b.level} size={92} /></div>
        <div className="info">
          <b>{b.name}</b><Stars n={b.stars} /> <small style={{ color: "var(--mut)" }}>Sv {b.level} · {b.staff} personel</small>
          <div className={`bar ${pct >= 99 ? "full" : ""}`}><i style={{ width: `${pct}%` }} /></div>
          <small style={{ color: "var(--mut)" }}>Net {tl(E.netPerDay(b, s.day, s.unpaid))}/gün · birikmiş {tl(b.pending)}</small>
        </div>
      </div>
      {pr.length > 0 && <div className="warn">⚠ {pr[0]}</div>}
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn green sp" disabled={b.pending < 1} onClick={(e) => act(E.collect(s, b.uid), e, `+${tl(b.pending)}`)}>Para Topla</button>
        <button className="btn ghost" onClick={open}>Yönet</button>
      </div>
    </div>
  );
}

function Biz({ s, act, setSheet }: { s: GameState; act: Act; setSheet: (x: any) => void }) {
  const pending = s.businesses.reduce((a, b) => a + b.pending, 0);
  return (<>
    <div className="row"><button className="btn gold sp" onClick={() => setSheet({ k: "market" })}>＋ Yeni İşletme</button>
      <button className="btn green" disabled={pending < 1} onClick={(e) => act(E.collectAll(s), e, `+${tl(pending)}`)}>Tümünü Topla</button></div>
    <div style={{ height: 12 }} />
    {s.businesses.length === 0 && <div className="note">Henüz işletmen yok. Başlangıç sermayen {tl(s.money)}; sağ üstteki düğmeyle ilk işletmeni kur.</div>}
    {s.businesses.map((b) => <BizCard key={b.uid} s={s} b={b} act={act} open={() => setSheet({ k: "detail", uid: b.uid })} />)}
  </>);
}

function Market({ s, close, act }: { s: GameState; close: () => void; act: Act }) {
  const [pick, setPick] = useState<string | null>(null);
  const [name, setName] = useState("");
  const lvl = E.playerLevel(s.xp);
  const sec = pick ? SECTOR_MAP[pick] : null;
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      {!sec ? (<>
        <h3>İşletme Kur</h3>
        <div className="note">Nakit: {tl(s.money)} · Oyuncu seviyesi: {lvl}. Tahminler 1. seviye, tam personelli ve ortalama talep içindir.</div>
        {SECTORS.map((x) => { const lock = lvl < x.reqLevel, poor = s.money < x.cost; return (
          <div key={x.id} className="card biz" style={{ opacity: lock ? 0.55 : 1 }} onClick={() => setPick(x.id)}>
            <div className="art"><BuildingArt type={x.id} stars={1} level={1} size={70} /></div>
            <div className="info"><b>{x.name}</b>
              <small style={{ color: "var(--mut)" }}>{tl(x.cost)} · risk {x.risk} · geri dönüş ~{E.paybackDays(x)} gün</small><br />
              <small className={lock ? "neg" : poor ? "neg" : "pos"}>{lock ? `Seviye ${x.reqLevel} gerekli` : poor ? "Yetersiz nakit" : "Satın alınabilir"}</small></div>
          </div>); })}
        <h2>Sonraki aşamalarda açılacak sektörler</h2>
        <div className="chips">{PLANNED_SECTORS.map((n) => <span className="chip" key={n}>{n}</span>)}</div>
        <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
      </>) : (<>
        <h3>{sec.name}</h3>
        <div style={{ textAlign: "center" }}><BuildingArt type={sec.id} stars={1} level={1} size={130} /></div>
        <p style={{ color: "var(--mut)", margin: "4px 0" }}>{sec.blurb}</p>
        <div className="kv">
          <span>Kuruluş maliyeti</span><span>{tl(sec.cost)}</span>
          <span>Gerekli oyuncu seviyesi</span><span>{sec.reqLevel}</span>
          <span>Tahmini günlük ciro</span><span>{tl(sec.revPerDay)}</span>
          <span>Tahmini aylık ciro</span><span>{tl(sec.revPerDay * 30)}</span>
          <span>Tahmini günlük gider</span><span>{tl(sec.opexPerDay + (sec.minStaff * CONFIG.workerSalary) / CONFIG.payCycleDays)}</span>
          <span>Minimum personel</span><span>{sec.minStaff} (maaş {tl(CONFIG.workerSalary)}/ay)</span>
          <span>Gerekli ekipman</span><span>{sec.equipment}</span>
          <span>Üretim kapasitesi</span><span>{sec.capDays} günlük depo</span>
          <span>Geri dönüş süresi</span><span>~{E.paybackDays(sec)} oyun günü</span>
          <span>Risk seviyesi</span><span>{sec.risk}</span>
        </div>
        <div style={{ height: 10 }} />
        <input className="txt" placeholder={`İşletme adı (varsayılan: ${sec.name})`} maxLength={28} value={name} onChange={(e) => setName(e.target.value)} />
        <div style={{ height: 10 }} />
        <div className="row"><button className="btn ghost" onClick={() => setPick(null)}>Geri</button>
          <button className="btn gold sp" onClick={(e) => { if (act(E.buyBusiness(s, sec.id, name), e, `-${tl(sec.cost)}`)) close(); }}>Satın al · {tl(sec.cost)}</button></div>
      </>)}
    </div></div>
  );
}

function Detail({ s, b, close, act }: { s: GameState; b: Business; close: () => void; act: Act }) {
  const sec = SECTOR_MAP[b.type], [nm, setNm] = useState(b.name), [conf, setConf] = useState(false);
  const bl = E.starBlockers(s, b), sc = E.starCost(b), pr = E.problems(s, b);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <div style={{ textAlign: "center" }}><BuildingArt type={b.type} stars={b.stars} level={b.level} size={130} /></div>
      <div className="row"><input className="txt sp" value={nm} maxLength={28} onChange={(e) => setNm(e.target.value)} />
        <button className="btn ghost" onClick={() => act(E.rename(s, b.uid, nm))}>Adı kaydet</button></div>
      <div style={{ textAlign: "center", margin: "6px 0" }}><Stars n={b.stars} /> <small style={{ color: "var(--mut)" }}>{STAR_NAMES[b.stars]} · {sec.name}</small></div>
      {pr.map((p) => <div className="warn" key={p}>⚠ {p}</div>)}
      <div className="kv">
        <span>Seviye</span><span>{b.level} / {MAX_LEVEL}</span>
        <span>İşletme değeri</span><span>{tl(E.businessValue(b))}</span>
        <span>Günlük ciro</span><span>{tl(E.grossPerDay(b, s.day, s.unpaid))}</span>
        <span>İşletme gideri (hammadde, enerji, vergi)</span><span>{tl(E.opexPerDay(b))}</span>
        <span>Personel gideri (günlük)</span><span>{tl(E.salaryPerDay(b))}</span>
        <span>Günlük net kâr</span><span className={E.netPerDay(b, s.day, s.unpaid) >= 0 ? "pos" : "neg"}>{tl(E.netPerDay(b, s.day, s.unpaid))}</span>
        <span>Aylık net kâr</span><span>{tl(E.netPerDay(b, s.day, s.unpaid) * 30)}</span>
        <span>Müşteri memnuniyeti</span><span>%{E.satisfaction(b, s.unpaid)}</span>
        <span>Personel</span><span>{b.staff} / {E.staffCap(b)} (min {sec.minStaff})</span>
        <span>Birikim kapasitesi</span><span>{tl(E.pendingCap(b, s.day))}</span>
        <span>Kuruluş</span><span>{gameDate(b.founded)}</span>
        <span>Toplam kazanç</span><span>{tl(b.totalEarned)}</span>
      </div>
      <div style={{ height: 12 }} />
      <div className="row"><button className="btn green sp" disabled={b.pending < 1} onClick={(e) => act(E.collect(s, b.uid), e, `+${tl(b.pending)}`)}>Para Topla · {tl(b.pending)}</button></div>
      <div style={{ height: 8 }} />
      <div className="row">
        <button className="btn sp" onClick={(e) => act(E.hire(s, b.uid), e)}>Personel al ({tl(CONFIG.workerHire)})</button>
        <button className="btn ghost" disabled={b.staff < 1} onClick={() => act(E.fire(s, b.uid))}>Çıkar</button>
      </div>
      <div style={{ height: 8 }} />
      <button className="btn gold full" disabled={b.level >= MAX_LEVEL} onClick={(e) => act(E.upgrade(s, b.uid), e)}>Seviye yükselt · {tl(E.upgradeCost(b))}</button>
      <div style={{ height: 8 }} />
      <button className="btn full" disabled={bl.length > 0} onClick={(e) => act(E.upgradeStar(s, b.uid), e)}>{sc ? `Yıldız yükselt · ${tl(sc)}` : "En yüksek yıldız"}</button>
      {bl.map((x) => <div className="note" key={x}>{x}</div>)}
      <div style={{ height: 8 }} />
      {!conf ? <button className="btn red full" onClick={() => setConf(true)}>İşletmeyi sat</button>
        : <div className="row"><button className="btn ghost sp" onClick={() => setConf(false)}>Vazgeç</button>
          <button className="btn red sp" onClick={() => { if (act(E.sell(s, b.uid))) close(); }}>Evet, {tl(E.businessValue(b) + Math.floor(b.pending))} karşılığında sat</button></div>}
      <div style={{ height: 8 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}

function Rank({ s }: { s: GameState }) {
  const w = E.netWorth(s), lg = E.leagueOf(w), nx = E.nextLeague(w);
  return (<>
    <div className="hero"><div className="row"><LeagueBadge name={lg.name} color={lg.color} size={52} /><div><small>Senin grubun</small><br /><b style={{ fontSize: 20 }}>{lg.name.toUpperCase()}</b></div></div>
      <div style={{ height: 8 }} /><small>Net servet</small><div className="cash">{tl(w)}</div>
      {nx && <><div className="bar"><i style={{ width: `${Math.min(100, ((w - lg.min) / (nx.min - lg.min)) * 100)}%` }} /></div><small>{nx.name} için {tl(nx.min - w)} kaldı</small></>}</div>
    <div className="note">Dünya, bireysel grup ve klan sıralaması sunucu gerektirir (Aşama 4). Yerel demo modunda başka oyuncu bulunmaz; bu yüzden uydurma sıralama gösterilmez. Aşağıdaki lig basamakları gerçektir.</div>
    <h2>Servet ligleri</h2>
    {[...LEAGUES].reverse().map((l) => (
      <div key={l.id} className={`lig ${l.id === lg.id ? "me" : ""}`} style={{ opacity: w >= l.min ? 1 : 0.6 }}>
        <LeagueBadge name={l.name} color={l.color} size={34} /><div className="sp"><b>{l.name}</b><br /><small style={{ color: "var(--mut)" }}>{tl(l.min)}+</small></div>{l.id === lg.id && <b style={{ color: "var(--gold)" }}>SEN</b>}
      </div>))}
  </>);
}

function Soon({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  return (<><h2>{title}</h2>
    <div className="note"><b>{phase} — henüz yapılmadı.</b> Bu bölüm bilerek boş bırakıldı; sahte düğme veya sahte kullanıcı yok. Sunucu ve hesap sistemi gerektirir.</div>
    {items.map((i) => <div className="card" key={i}>{i}</div>)}</>);
}

function Offline({ s, r, close, onDouble }: { s: GameState; r: OfflineReport; close: () => void; onDouble: () => void }) {
  void s;
  return (
    <div className="sheet-bg"><div className="sheet">
      <h3>Hoş geldin! İşletmelerin sen yokken çalıştı</h3>
      <div className="kv">
        <span>Çevrimdışı süre</span><span>{dur(r.seconds)} ({r.days.toFixed(0)} oyun günü)</span>
        <span>Toplam ciro</span><span>{tl(r.revenue)}</span>
        <span>İşletme giderleri</span><span className="neg">-{tl(r.opex)}</span>
        <span>Personel maaşları</span><span className="neg">-{tl(r.salary)}</span>
        <span>Net kazanç (kasaya eklendi)</span><span className={r.net >= 0 ? "pos" : "neg"}>{tl(r.net)}</span>
      </div>
      <div className="note">Çevrimdışı kazanç üst sınırı {s.offlineCapHours} saattir. Normal kazancı almak reklama bağlı değildir.</div>
      <button className="btn gold full" disabled={r.doubled || r.net <= 0} onClick={onDouble}>{r.doubled ? "İkiye katlandı" : "Demo reklam izle: net kazancı ikiye kat"}</button>
      <div style={{ height: 6 }} /><small style={{ color: "var(--mut)" }}>Web/demo sürümünde gerçek reklam yoktur; bu düğme yalnızca yerel olarak çalışır.</small>
      <div style={{ height: 10 }} /><button className="btn full" onClick={close}>Devam</button>
    </div></div>
  );
}

function Settings({ s, setS, close }: { s: GameState; setS: (x: GameState) => void; close: () => void }) {
  const [conf, setConf] = useState(false);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <h3>Ayarlar</h3>
      <div className="row"><button className="btn ghost sp" onClick={() => setS({ ...s, theme: s.theme === "dark" ? "light" : "dark" })}>Tema: {s.theme === "dark" ? "Koyu" : "Açık"}</button>
        <button className="btn ghost sp" onClick={() => setS({ ...s, sound: !s.sound })}>Ses: {s.sound ? "Açık" : "Kapalı"}</button></div>
      <div className="note">Mod: <b>Yerel demo</b> (sunucu yok). Oyun zamanı: 1 gerçek dakika = 1 oyun günü. Çevrimdışı kazanç sınırı {s.offlineCapHours} saat. Yerel modda saat değişikliği engeli yalnızca geri alınan saatte kazanç vermeyerek sağlanır; tam koruma sunucu aşamasında gelir.</div>
      {!conf ? <button className="btn red full" onClick={() => setConf(true)}>İlerlemeyi sıfırla</button>
        : <button className="btn red full" onClick={() => { wipe(); location.reload(); }}>Emin misin? Tüm ilerleme silinecek</button>}
      <div style={{ height: 8 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
