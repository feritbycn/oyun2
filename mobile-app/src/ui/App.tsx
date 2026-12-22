import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { CONFIG, LEAGUES, priceList, PLANNED_SECTORS, SECTORS, SECTOR_MAP, STAR_NAMES, MAX_LEVEL } from "../engine/data";
import * as E from "../engine/cmd";
import { applyEconCfg, ensureQuests, questProg } from "../engine/xp";
import { CITY_MAP, plateStr } from "../engine/cities";
import { dur, gameDate, tl } from "../engine/format";
import { load, save, wipe } from "../engine/storage";
import type { Business, GameState, OfflineReport } from "../engine/types";
import { api, online, serverUrl, setServerUrl } from "../net";
import * as N from "../notify";
import { ConfirmBtn, HireSheet, SheetHead, Staff } from "./hire";
import { Icon } from "./icons";
import { debtOf } from "../engine/bank";
import * as TR from "../engine/cmdtrade";
import { useAuthority } from "./authority";
import { DailyPanel, DailySheet, useDaily } from "./daily";
import { applyBankCfg } from "../engine/bank";
import { Gold, ProfileSheet, ShopSheet } from "./profile";
import { BuyWizard, CityDetail, CityPickBanner, MapTab } from "./map";
import { AccountBox, AdPanel, Chat, ClanTab, Rank, useSync } from "./social";
import { t as tr, initLocale, setLocale, subscribe, getLocale, LOCALES, type Loc } from "./i18n";
import { WorldTab } from "./world";
import { SponsorBanner } from "./sponsorui";
import { sendEvent } from "./opsui";
import { CompanyPanel, PContractPanel, BizSalePanel, IpoPanel, LeasePanel, GuaranteePanel } from "./companyui";
import { AssistantCard, SupportPanel, GateOverlay, useAppGate } from "./opsui";
import * as PRD from "../engine/production";
import { GROUPS, groupOf, TUTORIAL, TUTORIAL_KEY, type Tab } from "./nav";
import { Portrait, workerName } from "./avatar";
// Aşama 4: ağır sheet'ler ilk açılışta yüklenmez (kod bölme); açılınca ayrı parça olarak gelir.
const BankSheet = lazy(() => import("./bankui").then((m) => ({ default: m.BankSheet })));
const ChainSheet = lazy(() => import("./chain").then((m) => ({ default: m.ChainSheet })));
const ContractsSheet = lazy(() => import("./chain").then((m) => ({ default: m.ContractsSheet })));
import { EstateSheet } from "./estate_ui";
import { today } from "../engine/today";
import { PrivacyCard } from "./player_profile";
import { ProfileHome, type ProfileTarget } from "./profile_home";
import { FinanceSheet } from "./finance_ui";
import { NotifCenter, NotifSheet, useUnread, screenOf } from "./notif_ui";
const BrandSheet = lazy(() => import("./brandui").then((m) => ({ default: m.BrandSheet })));
const LifeSheet = lazy(() => import("./lifeui").then((m) => ({ default: m.LifeSheet })));
const Chat2Sheet = lazy(() => import("./chat2").then((m) => ({ default: m.Chat2Sheet })));
const WeeklySheet = lazy(() => import("./weeklyui").then((m) => ({ default: m.WeeklySheet })));
const ClanWarSheet = lazy(() => import("./cwui").then((m) => ({ default: m.ClanWarSheet })));
const MarketSheet = lazy(() => import("./marketui").then((m) => ({ default: m.MarketSheet })));
const TradeSheet = lazy(() => import("./tradeui").then((m) => ({ default: m.TradeSheet })));
import { BuildingArt, LeagueBadge, SceneArt, Stars } from "./art";

type Sheet = null | { k: "cw" } | { k: "weekly" } | { k: "chat2" } | { k: "life"; tab?: "ev" | "borsa" | "emlak" | "luks" | "rozet" } | { k: "estate" } | { k: "pazar" } | { k: "brand" } | { k: "chain"; uid: string } | { k: "contracts" } | { k: "trade"; uid: string } | { k: "bank"; amount?: number } | { k: "shop" } | { k: "profile" } | { k: "hire"; uid: string } | { k: "detail"; uid: string } | { k: "market"; city?: number } | { k: "settings" } | { k: "finance" } | { k: "notif" } | { k: "city"; id: number };
type Fx = { id: number; x: number; y: number; text: string };
const NAVKEY: Record<string, any> = { home: "home", work: "work", map: "map", clan: "clan", profile: "profile" };
const SEGKEY: Record<string, any> = { home: "home", biz: "companies", staff: "staff", map: "map", tasks: "tasks", rank: "ranking", clan: "clan", social: "chat", profile: "profile" };
const TITLES: Record<Tab, [string, string]> = {
  tasks: ["GÖREVLER", "Günlük ödül ve görevler"], home: ["HOLDİNG", "Ofisim"], map: ["TÜRKİYE", "Şehirler ve yatırım"], biz: ["İŞLETMELER", "Şirketlerim"], staff: ["EKİBİM", "Personel"],
  rank: ["LİDERLİK TABLOSU", "Sıralama"], clan: ["KLAN", "Klan"], social: ["SOSYAL", "Sohbet ve arkadaşlar"], profile: ["PROFİL", "Hesabım"],
};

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
  const [, bump] = useState(0); useEffect(() => { initLocale(); bump((x) => x + 1); return subscribe(() => bump((x) => x + 1)); }, []);
  const [wmap, setWmap] = useState(false);
  const [tut, setTut] = useState(() => { try { return localStorage.getItem(TUTORIAL_KEY) ? -1 : 0; } catch { return -1; } });
  const [sheet, setSheet] = useState<Sheet>(null), [nbump, setNbump] = useState(0);
  const unread = useUnread(s, nbump);
  /** Bildirim derin bağlantısı: ilgili ekranı açar. */
  const openScreen = (sc: string) => {
    const tabs: Record<string, Tab> = { staff: "staff", rent: "biz", stock: "biz", production: "biz", orders: "biz", reviews: "biz", labor: "staff", clan: "clan", clanecon: "clan", rank: "rank", sponsor: "home", friends: "social", home: "home" };
    if (sc === "estate" || sc === "garage") setSheet({ k: "estate" }); else if (sc === "finance") setSheet({ k: "finance" }); else if (sc === "bank" || sc === "guarantee") setSheet({ k: "bank" }); else setTab(tabs[sc] ?? "home");
  };
  const [report, setReport] = useState<OfflineReport | null>(null);
  const [toast, setToast] = useState<{ t: string; err?: boolean } | null>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const ref = useRef<GameState | null>(null);
  ref.current = s;

  useEffect(() => {
    const saved = load();
    if (saved) { const r = E.applyOffline(saved, Date.now()); setS(r.s); if (r.report) setReport(r.report); }
  }, []);
  useEffect(() => { if (s) document.documentElement.dataset.theme = s.theme; }, [s?.theme]);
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

  useSync(s, setS as any, say);
  useAuthority(s !== null, useCallback(() => ref.current, []), setS as any, say);
  const daily = useDaily(); const gate = useAppGate();
  const hasBiz = (s?.businesses.length ?? 0) > 0; useEffect(() => { if (hasBiz) sendEvent("first_business"); }, [hasBiz]);
  const [splash, setSplash] = useState(0);
  useEffect(() => {
    const t0 = Date.now(), id = setInterval(() => {
      const x = Math.min(1, (Date.now() - t0) / 3800), e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;   // yavaş-hızlı-yavaş; hemen dolmaz
      setSplash(x >= 1 ? 1 : Math.max(0.02, e)); if (x >= 1) clearInterval(id);
    }, 50);
    return () => clearInterval(id);
  }, []);
  const live = useRef({ s, daily: daily.d });
  live.current = { s, daily: daily.d };
  useEffect(() => {
    N.askOnce();
    const onVis = () => {
      const c = live.current; if (!c.s) return;
      if (document.visibilityState === "hidden") N.schedule(N.plan(c.s, N.loadPrefs(), Date.now(), online() && c.daily ? c.daily.claimed : null));
      else N.cancelAll();
    };
    document.addEventListener("visibilitychange", onVis); return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useEffect(() => {
    if (!online()) return;
    fetch(serverUrl() + "/v1/config/economy").then((r) => r.json()).then((c) => applyEconCfg(c)).catch(() => {});
    // yönetici test hesabının ekonomisini sıfırlattıysa: isim korunur, ekonomi yeni oyuna döner
    api("/v1/me/econ-reset").then((r: any) => { if (r?.pending) { setS((cur) => cur ? { ...E.newGame(cur.name, Date.now()), econNote: "Yönetici bu test hesabının ekonomisini sıfırladı." } : cur); api("/v1/me/econ-reset/ack", "POST").catch(() => {}); } }).catch(() => {});
  }, []);
  useEffect(() => { if (online()) fetch(serverUrl() + "/v1/config/bank").then((r) => r.json()).then((c) => applyBankCfg(c)).catch(() => {}); }, []);

  // Android geri tuşu / tarayıcı geri: açık pencereyi kapatır (uygulamadan çıkmaz)
  const open = !!sheet || !!report;
  useEffect(() => {
    if (!open) return;
    history.pushState({ sheet: 1 }, "");
    const pop = () => { setSheet(null); setReport(null); };
    window.addEventListener("popstate", pop);
    return () => { window.removeEventListener("popstate", pop); if (history.state?.sheet) history.back(); };
  }, [open]); // eslint-disable-line

  if (splash < 1) return <Splash p={splash} />;
  if (!s) return <Welcome onStart={(name) => { const g = E.newGame(name); setS(g); save(g); }} />;

  const worth = E.netWorth(s), lg = E.leagueOf(worth), lvl = E.playerLevel(s.xp);
  const detail = sheet?.k === "detail" ? s.businesses.find((b) => b.uid === sheet.uid) : undefined;
  const [kicker, title] = TITLES[tab];
  const curXp = E.xpForLevel(lvl), nxtXp = E.xpForLevel(lvl + 1);

  return (
    <div className="shell">
      <nav className="nav">
        {GROUPS.map((g) => <button key={g.id} className={groupOf(tab).id === g.id ? "on" : ""} onClick={() => setTab(groupOf(tab).id === g.id ? tab : g.tabs[0])}><Icon n={g.icon} size={24} /><em>{tr(NAVKEY[g.id])}</em></button>)}
      </nav>
      <div className="main">
        <header className="topbar">
          <button className="who" onClick={() => setSheet({ k: "profile" })} aria-label="Profil">
            <Portrait seed={s.name} size={44} />
            <span className="ttl"><b>{s.name}</b><small>{lg.name} · Sv {lvl}</small><span className="lvbar"><i style={{ width: `${Math.min(100, ((s.xp - curXp) / (nxtXp - curXp)) * 100)}%` }} /></span></span>
          </button>
          <div className="cashbox"><div><small>{tr("cash")}</small><b>{tl(s.money)}</b></div><div className="nw"><small>{tr("networth")}</small><b>{tl(worth)}</b></div></div>
          <div className="chips-top">
            <div className="chip-top" title="Altın"><Gold n={s.diamonds} /></div>
            <div className="chip-top date" title={`Oyunda geçen: ${Math.floor(s.day)} gün`}>📅 {gameDate(s.day).replace(/ \d{4}$/, "")} · <b>{tr("day")} {Math.floor(s.day) + 1}</b><div className="lvbar"><i style={{ width: `${(s.day % 1) * 100}%` }} /></div></div>
            <span className="sp" />
            <button className="iconbtn" onClick={() => setTab("tasks")} aria-label="Görevler" style={{ position: "relative" }}>📋{(E.claimableCount(s) > 0 || (daily.d && !daily.d.claimed)) && <i style={{ position: "absolute", top: 4, right: 4, width: 9, height: 9, borderRadius: 9, background: "var(--red)" }} />}</button>
            <button className="iconbtn" onClick={() => setSheet({ k: "notif" })} aria-label={`Bildirimler${unread ? `, ${unread} okunmamış` : ""}`} style={{ position: "relative" }}>🔔{unread > 0 && <b style={{ position: "absolute", top: 0, right: 0, minWidth: 16, height: 16, borderRadius: 8, background: "var(--red)", color: "#fff", fontSize: 10, display: "grid", placeItems: "center", padding: "0 3px" }}>{unread > 99 ? "99+" : unread}</b>}</button>
            <button className="iconbtn" onClick={() => setSheet({ k: "bank" })} aria-label="Banka"><Icon n="bank" size={20} /></button>
            <button className="iconbtn" onClick={() => setSheet({ k: "shop" })} aria-label="Mağaza"><Icon n="shop" size={20} /></button>
            <button className="iconbtn" onClick={() => setSheet({ k: "settings" })} aria-label="Ayarlar"><Icon n="gear" size={20} /></button>
          </div>
        </header>

        <div className="scroll" key={tab}>
          {groupOf(tab).tabs.length > 1 && <div className="seg small">{groupOf(tab).tabs.map((k, i) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{tr(SEGKEY[k])}</button>)}</div>}
          {tab === "tasks" && <TasksTab s={s} act={act} daily={daily} setS={setS as any} say={say} />}
          {tab === "home" && <Home s={s} act={act} setTab={setTab} setSheet={setSheet} setS={setS as any} />}
          {tab === "biz" && <>{s.hq ? <SponsorBanner city={s.hq} placement="biz" /> : null}<Biz s={s} act={act} setSheet={setSheet} /></>}
          {tab === "map" && <>{s.hq ? <SponsorBanner city={s.hq} placement="map" /> : null}<div className="seg small"><button className={!wmap ? "on" : ""} onClick={() => setWmap(false)}>{tr("turkey")}</button><button className={wmap ? "on" : ""} onClick={() => setWmap(true)}>🌍 {tr("world")}</button></div>{wmap ? <WorldTab s={s} openBuy={(city) => setSheet({ k: "market", city })} /> : <MapTab s={s} onSel={(id) => setSheet({ k: "city", id })} />}</>}
          {tab === "staff" && <Staff s={s} act={act} setTab={setTab} hire={(uid) => setSheet({ k: "hire", uid })} />}
          {tab === "rank" && <>{s.hq ? <SponsorBanner city={s.hq} placement="rank" /> : null}<Rank s={s} /></>}
          {tab === "clan" && <ClanTab s={s} say={say} />}
          {tab === "profile" && <ProfileTab s={s} setSheet={setSheet} setTab={setTab} />}
          {tab === "social" && <Social s={s} say={say} />}
        </div>
      </div>

      {gate && <GateOverlay g={gate} />}
      {tut >= 0 && <Tutorial i={tut} setI={setTut} setTab={setTab} />}
      {daily.open && daily.d && s && <DailySheet s={s} d={daily.d} setD={daily.setD} close={() => daily.setOpen(false)} setS={setS as any} say={say} />}
      <Suspense fallback={null}>
      {sheet?.k === "cw" && <ClanWarSheet close={() => setSheet(null)} say={say} />}
      {sheet?.k === "weekly" && <WeeklySheet close={() => setSheet(null)} />}
      {sheet?.k === "chat2" && <Chat2Sheet close={() => setSheet(null)} say={say} />}
      {sheet?.k === "estate" && <EstateSheet s={s} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "life" && <LifeSheet s={s} close={() => setSheet(null)} act={act} start={sheet.tab} />}
      {sheet?.k === "pazar" && <MarketSheet s={s} close={() => setSheet(null)} say={say} />}
      {sheet?.k === "brand" && <BrandSheet s={s} close={() => setSheet(null)} act={act} say={say} />}
      {sheet?.k === "chain" && <ChainSheet s={s} uid={sheet.uid} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "contracts" && <ContractsSheet s={s} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "trade" && <TradeSheet s={s} uid={sheet.uid} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "bank" && <BankSheet s={s} close={() => setSheet(null)} act={act} setS={setS} init={sheet.amount ? { amount: sheet.amount } : undefined} />}
      </Suspense>
      {sheet?.k === "shop" && <ShopSheet s={s} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "profile" && <ProfileSheet s={s} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "hire" && <HireSheet s={s} uid={sheet.uid} close={() => setSheet(null)} act={act} />}
      {sheet?.k === "market" && <BuyWizard s={s} close={() => setSheet(null)} act={act} startCity={sheet.city} />}
      {sheet?.k === "city" && <CityDetail s={s} id={sheet.id} close={() => setSheet(null)} act={act} newBiz={(city) => setSheet({ k: "market", city })} openBiz={(uid) => setSheet({ k: "detail", uid })} />}
      {detail && <Detail s={s} b={detail} close={() => setSheet(null)} act={act} setSheet={setSheet} />}
      {sheet?.k === "finance" && <FinanceSheet s={s} close={() => setSheet(null)} goEstate={() => setSheet({ k: "estate" })} goBank={() => setSheet({ k: "bank" })} />}
      {sheet?.k === "notif" && <NotifSheet s={s} close={() => setSheet(null)} go={openScreen} changed={() => setNbump((x) => x + 1)} />}
      {sheet?.k === "settings" && <Settings s={s} setS={setS} close={() => setSheet(null)} say={say} />}
      {report && <Offline s={s} r={report} close={() => setReport(null)} onDouble={() => { const d = E.doubleOffline(s, report); if (d.ok) { setS(d.s.s); setReport(d.s.r); say("Demo ödülü verildi"); } else say(d.error, true); }} />}
      {toast && <div className={`toast ${toast.err ? "err" : ""}`}>{toast.t}</div>}
      {fx.map((f) => <span key={f.id} className="float" style={{ left: f.x - 30, top: f.y - 20 }}>{f.text}</span>)}
      {fx.flatMap((f) => [0, 1, 2, 3, 4, 5].map((i) => <span key={`${f.id}-${i}`} className="coin" style={{ left: f.x, top: f.y, ["--dx" as any]: `${(i - 2.5) * 22}px`, ["--dy" as any]: `${-40 - (i % 3) * 22}px` }} />))}
    </div>
  );
}

const ASSET = (f: string) => import.meta.env.BASE_URL + "brand/" + f;
const LOAD_TXT = ["Şehirler yükleniyor…", "Piyasalar hazırlanıyor…", "İşletmeler açılıyor…", "Kayıtların kontrol ediliyor…", "Hazır!"];
function Splash({ p }: { p: number }) {
  return (
    <div className="splash" style={{ backgroundImage: `linear-gradient(180deg,rgba(5,10,30,0) 66%,rgba(5,10,30,.97) 86%),url(${ASSET("splash.jpg")})` }}>
      <div className="ld"><div className="slg">ŞİRKETİNİ KUR. SERVETİNİ BÜYÜT. ZİRVEYE HÜKMET.</div><div className="bar big"><i style={{ width: `${Math.round(p * 100)}%` }} /></div>
        <div className="row"><small>{LOAD_TXT[Math.min(4, Math.floor(p * 4.99))]}</small><span className="sp" /><b>%{Math.round(p * 100)}</b></div></div>
    </div>
  );
}

function Welcome({ onStart }: { onStart: (n: string) => void }) {
  const [n, setN] = useState("");
  return (
    <div className="welcome app"><div>
      <img src={ASSET("logo.webp")} alt="Patronlar Savaşı" width={150} height={150} style={{ borderRadius: 28, boxShadow: "0 8px 30px rgba(0,0,0,.5)" }} />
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
  const out: string[] = []; const cm = E.compMap(s);
  const pr = E.payroll(s), left = CONFIG.payCycleDays - (s.day % CONFIG.payCycleDays);
  if (s.unpaid > 0) out.push(`Ödenmemiş ${tl(s.unpaid)} maaş borcunuz var; verimlilik düşüyor.`);
  else if (pr > 0 && left <= 3 && s.money < pr) out.push(`Maaş ödemenize ${Math.ceil(left)} oyun günü kaldı ve kasada ${tl(pr)} yok.`);
  for (const b of s.businesses.slice(0, 200)) {
    const sec = SECTOR_MAP[b.type];
    if (b.staff < sec.minStaff) out.push(`${b.name}: ${sec.minStaff - b.staff} personel eksik, üretim yavaş.`);
    else if (b.staff < E.staffCap(b) && E.servedPerDay(b, s.day, s.unpaid, E.compOf(cm, b)) < E.capacityPerDay(b, s.day) * 0.8) out.push(`${b.name}: kapasite %${Math.round((E.servedPerDay(b, s.day, s.unpaid, E.compOf(cm, b)) / E.capacityPerDay(b, s.day)) * 100)} dolu; personel alırsan daha çok müşteri gelir.`);
    if (E.netPerDay(b, s.day, s.unpaid, E.compOf(cm, b)) < 0) out.push(`${b.name} zarar ediyor.`);
  }
  for (const x of today(s).slice(0, 3)) out.push(x.text);
  const nl = E.nextLeague(E.netWorth(s)); if (nl) out.push(`Bir üst lige (${nl.name}) ulaşmak için ${tl(nl.min - E.netWorth(s))} gerekiyor.`);
  const aff = SECTORS.filter((x) => x.cost <= s.money && E.playerLevel(s.xp) >= x.reqLevel).sort((a, b) => E.paybackDays(a) - E.paybackDays(b))[0];
  if (aff) out.push(`${aff.name} mevcut bütçenize uygun; tahmini geri dönüş ${E.paybackDays(aff)} oyun günü.`);
  return [...new Set(out)].slice(0, 5);
}


function Home({ s, act, setTab, setSheet, setS }: { s: GameState; act: Act; setTab: (t: Tab) => void; setSheet: (x: any) => void; setS: (s: GameState) => void }) {
  const inc = E.incomeSummary(s), worth = E.netWorth(s), lg = E.leagueOf(worth), nx = E.nextLeague(worth);
  const staff = s.businesses.reduce((a, b) => a + b.staff, 0); const cm = E.compMap(s);
  const left = CONFIG.payCycleDays - (s.day % CONFIG.payCycleDays);
  const last = s.ledger.slice(-14), max = Math.max(1, ...last.map((d) => d.income));
  const T = tips(s);
  const owned = Object.entries(s.businesses.reduce((m, x) => { if (x.city) m[x.city] = (m[x.city] ?? 0) + 1; return m; }, {} as Record<number, number>)).map(([k, n]) => [Number(k), n] as const).sort((x, y) => y[1] - x[1]);
  const [selCity, setSelCity] = useState<number | null>(null);
  const city = selCity && owned.some(([c]) => c === selCity) ? selCity : owned[0]?.[0] ?? 0, cst = city ? E.cityStats(s, city) : null, cd = city ? CITY_MAP[city] : null;
  const tag = cd ? ([[cd.trade, "Ticaret merkezi"], [cd.tourism, "Turizm şehri"], [cd.industry, "Sanayi şehri"], [cd.agri, "Tarım şehri"]] as [number, string][]).sort((x, y) => y[0] - x[0])[0][1] : "";
  const groups = Object.values(s.businesses.filter((x) => x.city === city && city).reduce((m, x) => {
    const g = m[x.type] ?? (m[x.type] = { type: x.type, n: 0, lvl: 0, net: 0, inv: 0, b: x }); g.n++; g.lvl = Math.max(g.lvl, x.level); g.inv += x.invested;
    g.net += E.netPerDay(x, s.day, s.unpaid, E.compOf(cm, x)); return m; }, {} as Record<string, { type: string; n: number; lvl: number; net: number; inv: number; b: Business }>));
  const openPos = s.businesses.reduce((a, x) => a + Math.max(0, E.staffCap(x) - x.staff), 0);
  const goal = s.tasks.map((x) => ({ x, d: E.TASKS.find((y) => y.id === x.id)! })).find((g) => !g.x.claimed);
  return (<div className="cols">
    <div>
      <div className="selrow">
        <div className="selbox">🌍 Türkiye ▾</div>
        <label className="selbox city">📍 {owned.length ? <select value={city} onChange={(e) => setSelCity(Number(e.target.value))}>{owned.map(([c]) => <option key={c} value={c}>{CITY_MAP[c].name}</option>)}</select> : "Şehir yok"}</label>
        <button className="selbox right" onClick={() => setTab("map")}>Şehir Haritası ›</button>
      </div>
      {cd && cst ? (<div className="citycard">
        <h1>{cd.name}</h1><small>{tag} · {cd.region}</small>
        <div className="cstats">
          <div><small>Şube Sayısı</small><b>{cst.count}</b></div>
          <div><small>Günlük Gelir</small><b className="pos">+{tl(cst.gross)}</b></div>
          <div><small>Günlük Gider</small><b className="neg">-{tl(cst.expense)}</b></div>
          <div className="hl"><small>Günlük Net Kâr</small><b className={cst.net >= 0 ? "pos" : "neg"}>{cst.net >= 0 ? "+" : ""}{tl(cst.net)}</b></div>
        </div></div>) : <div className="citycard"><h1>Türkiye</h1><small>Henüz işletmen yok</small><button className="btn gold full" style={{ marginTop: 10 }} onClick={() => setSheet({ k: "market" })}>İlk işletmeni kur</button></div>}
      {groups.length > 0 && <><h2 style={{ marginTop: 14 }}>{cd?.name}'daki İşletmelerim</h2>
        {groups.map((g) => (<button className="bizrow" key={g.type} onClick={() => setSheet({ k: "detail", uid: g.b.uid })}>
          <BuildingArt type={g.type} stars={g.b.stars} level={g.lvl} size={64} />
          <span className="info"><b>{SECTOR_MAP[g.type].name} <em>Sv {g.lvl}</em></b><small>Risk: {SECTOR_MAP[g.type].risk} · Geri dönüş: {g.net > 0 ? `~${Math.ceil(g.inv / g.net)} gün` : "—"}</small></span>
          <span className="col"><small>Günlük Net Kâr</small><b className={g.net >= 0 ? "pos" : "neg"}>{g.net >= 0 ? "+" : ""}{tl(g.net)}</b></span>
          <span className="col n"><small>Şube</small><b>{g.n}</b></span><i>›</i>
        </button>))}</>}
      <div className="actrow">
        <button className="act gold" onClick={() => setSheet({ k: "market", city: city || undefined })}><b>Yeni Şube Aç</b><small>{cd ? `${cd.name}'da` : ""} işletmeni büyüt</small></button>
        <button className="act blue" onClick={() => setTab("staff")}><b>Personel Yönetimi</b><small>{staff} personel · {openPos} açık pozisyon</small></button>
        <button className="act blue" onClick={() => setSheet({ k: "bank" })}><b>Banka &amp; Kredi</b><small>{debtOf(s) > 0 ? `Borç ${tl(debtOf(s))}` : "İşletmeni finanse et"}</small></button>
      </div>
      <div className="duo">
        <div className="card"><b>🗺 Türkiye'deki Şehirlerim ({owned.length}/81)</b>
          {owned.slice(0, 5).map(([c, n]) => <button key={c} className={"cityli " + (c === city ? "on" : "")} onClick={() => setSelCity(c)}><span>{CITY_MAP[c].name}</span><b>({n})</b></button>)}
          {owned.length === 0 && <small style={{ color: "var(--mut)", display: "block" }}>Henüz şehir yok.</small>}</div>
        {goal && <div className="card"><b>📈 Büyüme Hedefi</b><small style={{ display: "block", margin: "6px 0" }}>{goal.d.title}</small><small style={{ color: "var(--mut)" }}>{goal.d.hint}</small>
          {goal.x.done ? <button className="btn gold full" onClick={(e) => act(E.claimTask(s, goal.x.id), e, `+${tl(goal.d.reward)}`)}>Ödül: {tl(goal.d.reward)}</button> : <div className="rwd">Ödül: {tl(goal.d.reward)}</div>}</div>}
      </div>
      <details className="card" style={{ marginTop: 10 }}><summary><b>Genel durum</b></summary>
        <div className="grid2" style={{ marginTop: 8 }}>
          <div className="stat"><small>Günlük gelir (ciro)</small><b className="pos">{tl(inc.dailyIncome)}</b></div>
          <div className="stat"><small>Günlük gider</small><b className="neg">{tl(inc.dailyExpense)}</b></div>
          <div className="stat"><small>Aylık tahmini net kâr</small><b className={inc.monthlyNet >= 0 ? "pos" : "neg"}>{tl(inc.monthlyNet)}</b></div>
          <div className="stat"><small>Saniyede kasaya akan</small><b className="pos">+{tl(inc.dailyIncome / CONFIG.dayRealSec * ((s.boostUntil ?? 0) > s.day ? 2 : 1) - inc.dailyExpense / CONFIG.dayRealSec)}</b></div>
          <div className="stat"><small>İşletme / personel</small><b>{s.businesses.length} / {staff}</b></div>
          <div className="stat"><small>Yaklaşan maaş</small><b>{staff ? `${tl(E.payroll(s))} · ${Math.ceil(left)} gün` : "—"}</b></div>
          <div className="stat"><small>Banka borçları</small><b>{tl(debtOf(s))}</b></div>
          <div className="stat"><small>Ödenmemiş maaş</small><b className={s.unpaid ? "neg" : ""}>{tl(s.unpaid)}</b></div>
        </div>
        {nx && <><div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${Math.min(100, ((worth - lg.min) / (nx.min - lg.min)) * 100)}%` }} /></div><small>{lg.name} → {nx.name}: {tl(nx.min - worth)} kaldı</small></>}
      </details>
      <CityPickBanner s={s} act={act} />
      {s.hq ? <SponsorBanner city={s.hq} /> : null}
      <AssistantCard s={s} go={setTab as any} />
      <AdPanel s={s} act={act} setS={setS} />
      {s.businesses.length === 0 && <button className="btn gold full" style={{ marginTop: 12 }} onClick={() => setSheet({ k: "market" })}>İlk işletmeni kur</button>}
      <h2>Gelir – Gider (son 14 gün)</h2>
      <div className="card">
        {last.length < 2 ? <small style={{ color: "var(--mut)" }}>Veri birikiyor…</small> :
          <div className="chart">{last.map((d) => <div key={d.day} title={`Gün ${d.day}`}>
            <i style={{ height: `${(d.income / max) * 100}%`, background: "var(--green)" }} />
            <i style={{ height: `${((d.opex + d.salary) / max) * 100}%`, background: "var(--red)" }} />
          </div>)}</div>}
        <small style={{ color: "var(--mut)" }}>Yeşil: ciro · Kırmızı: işletme gideri + maaş</small>
      </div>
    </div>
    <div>
      {T.length > 0 && <><h2 style={{ marginTop: 0 }}>Patron Asistanı</h2>{T.map((t, i) => <div className="tip" key={i}>💡 {t}</div>)}</>}
      {E.rescueEligible(s) && <div className="card"><b>🤝 Başlangıç desteği</b><br /><small style={{ color: "var(--mut)" }}>İşletmen ve yeterli paran yok. Yeniden başlamak için küçük bir destek alabilirsin ({E.RESCUE.max} kez, aralarında 1 gerçek gün).</small><button className="btn gold full" onClick={(e) => act(E.rescue(s), e, `+${tl(E.RESCUE.amount)}`)}>Desteği al · {tl(E.RESCUE.amount)}</button></div>}
      {s.econNote && <div className="card"><b>⚖ Ekonomi güncellendi</b><br /><small style={{ color: "var(--mut)" }}>{s.econNote}</small><button className="btn ghost full" onClick={(e) => act({ ok: true, s: { ...s, econNote: undefined }, msg: "Tamam" }, e)}>Anladım</button></div>}
      <button className="btn ghost full" onClick={() => setTab("biz")}>İşletmelerime git</button>
    </div>
  </div>);
}

function BizMini({ s, b, on, pick, cm }: { s: GameState; b: Business; on: boolean; pick: () => void; cm: E.CompMap }) {
  const served = E.servedPerDay(b, s.day, s.unpaid, E.compOf(cm, b)), cap = E.capacityPerDay(b, s.day), pct = Math.min(100, (served / cap) * 100);
  return (
    <div className={`mini ${on ? "on" : ""}`} onClick={pick}>
      <div className="scene"><SceneArt type={b.type} stars={b.stars} level={b.level} name={b.name} uid={b.uid} phase={s.day % 1} /></div>
      <small className="k">{E.problems(s, b).length ? "DİKKAT" : "ÇALIŞIYOR"}</small>
      <b>{b.brand && s.brand ? s.brand.logo + " " : ""}{b.hold ? "🏛 " : ""}{b.name}</b><small style={{ color: "var(--mut)" }}>Sv {b.level} · +{tl(E.netPerDay(b, s.day, s.unpaid, E.compOf(cm, b)))}/gün</small>
      <div className={`bar ${pct >= 99 ? "full" : ""}`}><i style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function Biz({ s, act, setSheet }: { s: GameState; act: Act; setSheet: (x: any) => void }) {
  const cm = E.compMap(s);
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "issue">("all");
  const list = s.businesses.filter((b) => filter === "all" || E.problems(s, b).length > 0);
  const cur = s.businesses.find((b) => b.uid === sel) ?? list[0];
  return (<>
    <CityPickBanner s={s} act={act} />
    <button className="btn ghost full" onClick={() => setSheet({ k: "pazar" })}>🏪 Pazar · Açık artırma · İhale</button>
    <button className="btn ghost full" onClick={() => setSheet({ k: "cw" })}>⚔️ Klan savaşı · Şehir hâkimiyeti</button>
    <button className="btn ghost full" onClick={() => setSheet({ k: "weekly" })}>🏆 Haftalık sıralama · Podyum</button>
    <button className="btn ghost full" onClick={() => setSheet({ k: "chat2" })}>💬 Sohbet · Arkadaşlar · Çeviri</button>
    <button className="btn ghost full" onClick={() => setSheet({ k: "life" })}>📈 Borsa · Emlak · Lüks · Olaylar · Rozet</button>
    <button className="btn ghost full" onClick={() => setSheet({ k: "brand" })}>🏷 Marka · Holding · Franchise{s.brand ? ` · ${s.brand.logo} ${s.brand.name}` : ""}</button>
    <button className="btn ghost full" onClick={() => setSheet({ k: "contracts" })}>📑 Sözleşmeler (NPC toptan alıcılar){(s.contracts ?? []).filter((c) => c.status !== "tamam" && c.status !== "iptal").length ? ` · ${(s.contracts ?? []).filter((c) => c.status === "acik" || c.status === "gecikti").length} açık` : ""}</button>
    <div className="row" style={{ flexWrap: "wrap" }}>
      {([["all", `Tümü · ${s.businesses.length}`], ["issue", `Sorunlu · ${s.businesses.filter((b) => E.problems(s, b).length).length}`]] as const).map(([k, l]) =>
        <button key={k} className={`pillbtn ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>)}
      <div className="sp" />
      <button className="btn gold" onClick={() => setSheet({ k: "market" })}>＋ Yeni İşletme</button>
    </div>
    {s.businesses.length === 0 && <div className="note" style={{ marginTop: 12 }}>Henüz işletmen yok. Başlangıç sermayen {tl(s.money)}; "Yeni İşletme" ile ilk işletmeni kur.</div>}
    {cur && <div className="cols biz2" style={{ marginTop: 12 }}>
      <div className="feature">
        <div className="scene big"><SceneArt type={cur.type} stars={cur.stars} level={cur.level} name={cur.name} uid={cur.uid} phase={s.day % 1} />
          <span className="badge">{E.problems(s, cur).length ? "⚠ DİKKAT" : "● AÇIK"}</span></div>
        <div className="fbody">
          <h3>{cur.name}</h3><Stars n={cur.stars} /> <small style={{ color: "var(--mut)" }}>{STAR_NAMES[cur.stars]} · Sv {cur.level} · {cur.staff} personel</small>
          <div className="kv3">
            <div><small>GÜNLÜK NET</small><b className={E.netPerDay(cur, s.day, s.unpaid, E.compOf(cm, cur)) >= 0 ? "pos" : "neg"}>{tl(E.netPerDay(cur, s.day, s.unpaid, E.compOf(cm, cur)))}</b></div>
            <div><small>KAPASİTE</small><b>{Math.round(E.servedPerDay(cur, s.day, s.unpaid, E.compOf(cm, cur)))}/{Math.round(E.capacityPerDay(cur, s.day))}</b></div>
            <div><small>DEĞER</small><b>{tl(E.businessValue(cur))}</b></div>
          </div>
          <div className="bar"><i style={{ width: `${Math.min(100, (E.servedPerDay(cur, s.day, s.unpaid, E.compOf(cm, cur)) / E.capacityPerDay(cur, s.day)) * 100)}%` }} /></div><small style={{ color: "var(--mut)" }}>Müşteri doluluğu · gelir kasana otomatik akar</small>
          {E.problems(s, cur).slice(0, 2).map((p) => <div className="warn" key={p}>⚠ {p}</div>)}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn sp" onClick={() => setSheet({ k: "hire", uid: cur.uid })}>＋ Personel al</button>
            <button className="btn gold sp" onClick={() => setSheet({ k: "detail", uid: cur.uid })}>Yönet ›</button>
          </div>
        </div>
      </div>
      <div className="minis">{list.slice(0, 60).map((b) => <BizMini key={b.uid} s={s} b={b} cm={cm} on={b.uid === cur.uid} pick={() => setSel(b.uid)} />)}{list.length > 60 && <small style={{ color: "var(--mut)" }}>İlk 60 işletme gösteriliyor; hepsi için Harita → il → Şubelerim.</small>}</div>
    </div>}
  </>);
}

function Soon({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  return (<><h2 style={{ marginTop: 0 }}>{title}</h2>
    <div className="note"><b>{phase} — henüz yapılmadı.</b> Bu bölüm bilerek boş bırakıldı; sahte düğme veya sahte kullanıcı yok. Sunucu ve hesap sistemi gerektirir.</div>
    {items.map((i) => <div className="card" key={i}>{i}</div>)}</>);
}

function Social({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [sub, setSub] = useState<"chat" | "friends" | "help" | "co">("chat");
  return (<>
    <div className="seg"><button className={sub === "chat" ? "on" : ""} onClick={() => setSub("chat")}>Sohbet</button>
      <button className={sub === "friends" ? "on" : ""} onClick={() => setSub("friends")}>Arkadaşlar</button>
      <button className={sub === "co" ? "on" : ""} onClick={() => setSub("co")}>Ortaklık</button>
      <button className={sub === "help" ? "on" : ""} onClick={() => setSub("help")}>Destek</button></div>
    <div style={{ height: 12 }} />
    {sub === "co" ? <><CompanyPanel s={s} say={say} /><PContractPanel s={s} say={say} /><BizSalePanel s={s} say={say} /><IpoPanel s={s} say={say} /><LeasePanel s={s} say={say} /><GuaranteePanel s={s} say={say} /></> : sub === "help" ? <SupportPanel say={say} /> : sub === "chat" ? <Chat s={s} /> : <Soon title="Arkadaşlar" phase="Sonraki aşama" items={["Davet kodu ile arkadaş ekleme", "Özel mesaj ve hediye", "Ortak şirket kurma, limitli para gönderme"]} />}
  </>);
}

function Offline({ s, r, close, onDouble }: { s: GameState; r: OfflineReport; close: () => void; onDouble: () => void }) {
  return (
    <div className="sheet-bg"><div className="sheet wide2">
      <div>
        <small className="k">SEN YOKKEN</small>
        <h3 style={{ fontSize: 26 }}>{Math.round(r.days)} gün geçti</h3>
        <small style={{ color: "var(--mut)" }}>{dur(r.seconds)} uzaktaydın · en fazla {s.offlineCapHours} saat işlenir · giderler de düşülür.</small>
        <div className="card" style={{ marginTop: 12 }}><small style={{ color: "var(--mut)" }}>NET KAZANÇ (kasaya eklendi)</small>
          <div className={`cash ${r.net < 0 ? "neg" : ""}`} style={{ fontSize: 28 }}>{r.net >= 0 ? "+" : ""}{tl(r.net)}</div></div>
        <button className="btn gold full" disabled={r.doubled} onClick={onDouble}>{r.doubled ? "Ödül alındı" : `Demo reklam izle: +${E.AD_GOLD} altın (sabit ödül)`}</button>
        <small style={{ color: "var(--mut)" }}>Web/demo sürümünde gerçek reklam yoktur. Reklam kazancı katlamaz; yalnızca küçük sabit ödül verir.</small>
        <div style={{ height: 10 }} /><button className="btn full" onClick={close}>Tamam</button>
      </div>
      <div className="items">
        <div className="item"><span>Toplam ciro</span><b className="pos">+{tl(r.revenue)}</b></div>
        <div className="item"><span>İşletme giderleri</span><b className="neg">-{tl(r.opex)}</b></div>
        <div className="item"><span>Ödenen maaşlar</span><b className="neg">-{tl(r.salary)}</b></div>
        {!!r.loanPaid && <div className="item"><span>Kredi taksitleri (otomatik)</span><b className="neg">-{tl(r.loanPaid)}</b></div>}
        {r.items.map((i) => <div className="item" key={i.name}><span>{i.name} net kazancı</span><b className={i.amount >= 0 ? "pos" : "neg"}>{i.amount >= 0 ? "+" : ""}{tl(i.amount)}</b></div>)}
      </div>
    </div></div>
  );
}

/** 20 aşama/Aşama 6: Profil sekmesi — hesap özeti, dil ve diğer ekranlara tek tıkla geçiş (banka, mağaza, ayarlar, profil kartı). */
function ProfileTab({ s, setSheet, setTab }: { s: GameState; setSheet: (x: Sheet) => void; setTab: (t: Tab) => void }) {
  const go = (k: ProfileTarget) => {
    if (k === "biz") setTab("biz"); else if (k === "garage" || k === "homes") setSheet({ k: "estate" });
    else if (k === "estate") setSheet({ k: "life", tab: "emlak" }); else if (k === "invest") setSheet({ k: "life", tab: "borsa" }); else if (k === "collection") setSheet({ k: "life", tab: "luks" }); else if (k === "ach") setSheet({ k: "life", tab: "rozet" });
    else if (k === "finance") setSheet({ k: "finance" }); else if (k === "bank") setSheet({ k: "bank" }); else if (k === "shop") setSheet({ k: "shop" }); else if (k === "settings") setSheet({ k: "settings" });
    else if (k === "notif") setSheet({ k: "notif" });
  };
  return (<>
    <ProfileHome s={s} go={go} />
    <div id="notif-center"><NotifCenter /></div>
    <PrivacyCard />
    <div className="card"><button className="btn full" onClick={() => setSheet({ k: "profile" })}>Profil kartım</button>
      <small style={{ color: "var(--mut)" }}>Dil seçimi Ayarlar bölümüne taşındı.</small></div>
  </>);
}
function Settings({ s, setS, close, say }: { s: GameState; setS: (x: GameState) => void; close: () => void; say: (t: string, e?: boolean) => void }) {
  const [conf, setConf] = useState(false);
  const [url, setUrl] = useState(serverUrl());
  const [np, setNp] = useState(N.loadPrefs());
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Ayarlar" close={close} />
      <div className="row"><button className="btn ghost sp" onClick={() => setS({ ...s, theme: s.theme === "dark" ? "light" : "dark" })}>Tema: {s.theme === "dark" ? "Koyu" : "Açık"}</button>
        <button className="btn ghost sp" onClick={() => setS({ ...s, sound: !s.sound })}>Ses: {s.sound ? "Açık" : "Kapalı"}</button></div>
      <h2>{tr("language")}</h2>
      <div className="chips">{LOCALES.map((l) => <button key={l.id} className={"btn ghost" + (getLocale() === l.id ? " on" : "")} onClick={() => setLocale(l.id as Loc)}>{l.name}</button>)}</div>
      <h2>Bildirimler</h2>
      <div className="chips">{([["daily", "Günlük hediye"], ["loans", "Kredi taksiti"], ["idle", "Geri dön hatırlatması"]] as const).map(([k, l]) => <button key={k} className="btn ghost" onClick={() => { const n = { ...np, [k]: !np[k] }; setNp(n); N.savePrefs(n); N.ensurePermission(true); }}>{np[k] ? "✓ " : "✕ "}{l}</button>)}</div>
      <small style={{ color: "var(--mut)" }}>Oyuncu adını Profilim ekranından altınla değiştirebilirsin. Bildirimler yalnızca Android uygulamasında, uygulama kapalıyken telefonda planlanır. Arkadaş/klan bildirimleri için sunucudan anlık bildirim (Firebase) henüz yok.</small>
      <h2>Hesap</h2>
      <AccountBox s={s} load={(g) => { save(g); location.reload(); }} say={say} />
      <h2>Sunucu adresi</h2>
      <input className="txt" placeholder="https://sunucum.example.com (boş = yerel demo)" value={url} onChange={(e) => setUrl(e.target.value)} />
      <div style={{ height: 6 }} /><button className="btn ghost full" onClick={() => { setServerUrl(url); location.reload(); }}>Kaydet ve yeniden yükle</button>
      <div className="note">Adres sohbet, sıralama, klan, hesap aktarma ve yönetici yüklemeleri için kullanılır. Oyun ekonomisi hâlâ cihazda hesaplanır; sunucu yalnızca servet artış hızını denetler, tam hile koruması değildir. Oyun zamanı: 5 gerçek dakika = 1 oyun günü; çevrimdışı sınır {s.offlineCapHours} saat.</div>
      {!conf ? <button className="btn red full" onClick={() => setConf(true)}>İlerlemeyi sıfırla</button>
        : <button className="btn red full" onClick={() => { wipe(); location.reload(); }}>Emin misin? Tüm ilerleme silinecek</button>}
      <div style={{ height: 8 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}

function TasksTab({ s, act, daily, setS, say }: { s: GameState; act: Act; daily: ReturnType<typeof useDaily>; setS: (x: (c: GameState) => GameState) => void; say: (m: string, bad?: boolean) => void }) {
  ensureQuests(s);
  const n = E.claimableCount(s);
  const all = (e: React.MouseEvent) => { const r = E.claimAll(s); act(r, e, r.ok ? r.msg : undefined); };
  return (
    <div className="two">
      <div>
        {online() && daily.d ? <div className="card"><DailyPanel s={s} d={daily.d} setD={daily.setD} close={() => {}} setS={setS} say={say} hideHead /></div>
          : <div className="card"><b>🎁 Günlük giriş ödülü</b><br /><small style={{ color: "var(--mut)" }}>Günlük ödül sunucu saatiyle verilir; sunucuya bağlanınca burada görünür.</small></div>}
      </div>
      <div>
        <h2 style={{ marginTop: 0 }}>Günlük / haftalık görevler</h2>
        <QuestList s={s} act={act} />
        <div className="row" style={{ marginTop: 14 }}><h2 className="sp" style={{ margin: 0 }}>İlerleme görevleri</h2><button className="btn gold" disabled={n === 0} onClick={all}>Tümünü topla{n > 0 ? ` (${n})` : ""}</button></div>
        {s.tasks.map((t) => { const d = E.TASKS.find((x) => x.id === t.id)!; return (
          <div key={t.id} className={`card task ${t.done ? "done" : ""}`}>
            <div className="chk">{t.done ? "✓" : ""}</div>
            <div className="sp"><b>{d.title}</b><br /><small style={{ color: "var(--mut)" }}>{d.hint}</small></div>
            {t.claimed ? <small>Alındı</small> : <button className="btn gold" disabled={!t.done} onClick={(e) => act(E.claimTask(s, t.id), e, `+${tl(d.reward)}`)}>{tl(d.reward)}</button>}
          </div>); })}
      </div>
    </div>
  );
}
function QuestList({ s, act }: { s: GameState; act: Act }) {
  ensureQuests(s); const q = s.q!, all = [...q.list, ...(q.wk ? [q.wk] : [])];
  return <>{all.map((x) => { const p = questProg(s, x), done = p >= x.target; return (
    <div key={x.id} className={`card task ${done ? "done" : ""}`}>
      <div className="chk">{done ? "✓" : ""}</div>
      <div className="sp"><b>{x.wk ? "Haftalık: " : ""}{x.t}</b><br /><small style={{ color: "var(--mut)" }}>{x.money ? `${tl(p)} / ${tl(x.target)}` : `${p} / ${x.target}`} · +{tl(x.xp)} XP</small></div>
      {x.claimed ? <small>Alındı</small> : <button className="btn gold" disabled={!done} onClick={(e) => { const r = E.claimQuest(s, x.id); act(r.ok ? { ok: true, s: r.s, msg: r.msg } : { ok: false, error: r.error }, e, r.ok ? r.msg : undefined); }}>Al</button>}
    </div>); })}</>;
}
function Detail({ s, b, close, act, setSheet }: { s: GameState; b: Business; close: () => void; act: Act; setSheet: (x: any) => void }) {
  const sec = SECTOR_MAP[b.type], [nm, setNm] = useState(b.name), [more, setMore] = useState(false), [conf, setConf] = useState(false), cm = E.compMap(s), comp = E.compOf(cm, b);
  const bl = E.starBlockers(s, b), sc = E.starCost(b), pr = E.problems(s, b), net = E.netPerDay(b, s.day, s.unpaid, comp);
  const rows: [string, string, string?][] = [
    ["Günlük ciro", tl(E.grossPerDay(b, s.day, s.unpaid, comp))], ["Günlük net", tl(net), net >= 0 ? "pos" : "neg"],
    ...E.expenseBreakdown(b, s.day, s.unpaid, comp).items.map((x) => [x.label, "−" + tl(x.amount), "neg"] as [string, string, string]), ["Net kâr marjı", `%${(E.expenseBreakdown(b, s.day, s.unpaid, comp).margin * 100).toFixed(0)} (ciroya göre)`],
    ["Aylık net", tl(net * 30)], ["Değer", tl(E.businessValue(b))],
    ["Müşteri/gün", `${Math.round(E.servedPerDay(b, s.day, s.unpaid, comp))} / ${Math.round(E.capacityPerDay(b, s.day))}`], ["Müşteri ücreti", tl(E.ticketOf(b))],
    ["Personel", `${b.staff} / ${E.staffCap(b)} (min ${sec.minStaff})`], ["Memnuniyet", `%${E.satisfaction(b, s.unpaid)}`],
    ["Seviye", `${b.level} / ${MAX_LEVEL}`], ["Bina", `${E.floorsOf(b.level, b.stars)} katlı`],
    ["Gelir çarpanları", `seviye ×${E.revenueParts(b).levelMult.toFixed(2)} · yıldız/personel ×${E.revenueParts(b).bonus.toFixed(2)}${E.revenueParts(b).capped ? " (sınırda)" : ""}`],
    ["İl", b.city ? `${CITY_MAP[b.city].name} (${plateStr(b.city)})` : "seçilmedi"], ["Toplam kazanç", tl(b.totalEarned)],
  ];
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title={b.name} sub={`${sec.name}${b.city ? " · " + CITY_MAP[b.city].name : ""} · ${STAR_NAMES[b.stars]}`} close={close} />
      <div className="scene" style={{ height: 130, marginBottom: 8 }}><SceneArt type={b.type} stars={b.stars} level={b.level} name={b.name} uid={b.uid} phase={s.day % 1} /></div>
      <div className="row" style={{ marginBottom: 8 }}><button className="btn sp" onClick={() => setSheet({ k: "hire", uid: b.uid })}>Personel ({b.staff}/{E.staffCap(b)})</button>
        <button className="btn gold sp" disabled={b.level >= MAX_LEVEL} onClick={(e) => act(E.upgrade(s, b.uid), e)}>Seviye · {tl(E.upgradeCost(b))}</button></div>
      <button className="btn gold full" style={{ marginBottom: 8 }} onClick={() => setSheet({ k: "chain", uid: b.uid })}>{PRD.chainSector(b.type) ? "Üretim · depo · sevkiyat" : "Tedarik · ekipman · depo"} ({PRD.invCount(b)}/{PRD.warehouseCap(b)})</button>
      {TR.hasTrade(b.type) && <button className="btn gold full" style={{ marginBottom: 8 }} onClick={() => setSheet({ k: "trade", uid: b.uid })}>Ticaret · stok ({TR.stockCount(b)}/{TR.stockCap(b)})</button>}
      {E.levelBlockers(s, b).map((x, i) => <div key={i} className="warn">🔒 {x}</div>)}
      <button className="btn full" disabled={E.equipBlockers(s, b).length > 0} title={E.equipBlockers(s, b).join(" · ")} onClick={(e) => act(E.upgradeEquip(s, b.uid), e)}>{E.equipCost(b) ? `Ekipman ${E.equipOf(b)}/${E.EQUIP_MAX} → ${E.equipOf(b) + 1} · ${tl(E.equipCost(b)!)}` : "Ekipman tam"}</button>
      <small style={{ color: "var(--mut)" }}>{(SECTOR_MAP[b.type].group ?? "")} · rol: {SECTOR_MAP[b.type].role ?? "Genel işçi"} · {E.equipBlockers(s, b).join(" · ") || "Her seviye +%5 ciro, +%4 bakım gideri"}</small>
      <button className="btn full" disabled={bl.length > 0} onClick={(e) => act(E.upgradeStar(s, b.uid), e)}>{sc ? `Yıldız yükselt · ${tl(sc)}` : "En yüksek yıldız"}</button>
      {bl.length > 0 && <small style={{ color: "var(--mut)", display: "block", marginTop: 4 }}>{bl.join(" · ")}</small>}
      {pr.map((p) => <div className="warn" key={p}>⚠ {p}</div>)}
      <div className="kv2" style={{ marginTop: 10 }}>{rows.map(([k, v, c]) => <div key={k}><small>{k}</small><b className={c}>{v}</b></div>)}</div>
      {!TR.hasTrade(b.type) && priceList(b.type, b.name) && <div className="note" style={{ marginTop: 10 }}><b>{b.type === "araba" ? "Üretim modelleri" : "Satış fiyat listesi"}</b>{priceList(b.type, b.name)!.map((c) => <div className="row" key={c.name} style={{ justifyContent: "space-between" }}><span>{c.name} <small style={{ color: "var(--mut)" }}>{c.sub}</small></span><b>{tl(c.price)}</b></div>)}<small style={{ color: "var(--mut)" }}>Fiyat listesi bilgi amaçlıdır; satış geliri sektör modeliyle hesaplanır, tek tek araç alım-satımı henüz yok.</small></div>}
      <button className="btn ghost full" style={{ marginTop: 10 }} onClick={() => setMore(!more)}>{more ? "Diğer işlemleri gizle ▴" : "Diğer işlemler ▾"}</button>
      {more && <div style={{ marginTop: 8 }}>
        <div className="row"><input className="txt sp" value={nm} maxLength={40} onChange={(e) => setNm(e.target.value)} /><button className="btn ghost" onClick={() => act(E.rename(s, b.uid, nm))}>Adı kaydet</button></div>
        <div style={{ height: 8 }} />
        <ConfirmBtn cls="btn ghost full" label={b.paused ? "Faaliyeti yeniden başlat" : "Faaliyeti geçici durdur"} ask={b.paused ? "Faaliyet yeniden başlasın mı?" : `Gelir durur; kira/bakımın %40'ı (${tl(E.pausedCost(b))}/gün) ve maaşlar (${tl(E.salaryPerDay(b))}/gün) sürer. Durdurulsun mu?`} onYes={() => act(E.setPaused(s, b.uid, !b.paused))} />
        <div style={{ height: 8 }} />
        {!conf ? <button className="btn red full" onClick={() => setConf(true)}>İşletmeyi sat</button>
          : <div className="row"><button className="btn ghost sp" onClick={() => setConf(false)}>Vazgeç</button>
            <button className="btn red sp" onClick={() => { if (act(E.sell(s, b.uid))) close(); }}>Evet, {tl(E.businessValue(b))} karşılığında sat</button></div>}
      </div>}
    </div></div>
  );
}

function Tutorial({ i, setI, setTab }: { i: number; setI: (n: number) => void; setTab: (t: Tab) => void }) {
  const st = TUTORIAL[i]; const last = i >= TUTORIAL.length - 1;
  const end = () => { sendEvent("tutorial_done"); try { localStorage.setItem(TUTORIAL_KEY, "1"); } catch { /* yok say */ } setI(-1); };
  return (
    <div className="sheet-bg" style={{ zIndex: 60 }}>
      <div className="sheet" style={{ maxHeight: "60vh" }}>
        <h3>{tr(`tut${i + 1}t` as any)}</h3><p style={{ color: "var(--mut)" }}>{tr(`tut${i + 1}d` as any)}</p>
        <small style={{ color: "var(--mut)" }}>{tr("step")} {i + 1} / {TUTORIAL.length}</small>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button className="btn ghost" onClick={end}>{tr("skip")}</button>
          <button className="btn gold" style={{ flex: 1 }} onClick={() => { if (last) end(); else { const n = TUTORIAL[i + 1]; if (n.tab) setTab(n.tab); setI(i + 1); } }}>{last ? tr("start") : tr("next")}</button>
        </div>
      </div>
    </div>
  );
}
