import { PlayerProfile } from "./player_profile";
import { remote } from "../engine/remote";
import { useCallback, useEffect, useRef, useState } from "react";
import { LEAGUES } from "../engine/data";
import * as E from "../engine/cmd";
import { dur, tl } from "../engine/format";
import type { GameState } from "../engine/types";
import { api, online, serverUrl, transferLogin, useChat } from "../net";
import { LeagueBadge } from "./art";

type Say = (t: string, err?: boolean) => void;

// ---------- sunucu eşitleme: servet, profil adı, yönetici yüklemeleri, bulut kayıt ----------
export function useSync(s: GameState | null, setS: (f: (x: GameState) => GameState) => void, say: Say) {
  const ref = useRef(s); ref.current = s;
  const lastName = useRef(""), lastCloud = useRef(0);
  useEffect(() => {
    if (!online()) return;
    let stop = false;
    const run = async () => {
      const cur = ref.current; if (!cur || stop) return;
      try {
        if (lastName.current !== cur.name) { await api("/v1/profile", "PUT", { name: cur.name }).catch(() => {}); lastName.current = cur.name; }
        await api("/v1/progress", "PUT", { net_worth: Math.max(0, E.netWorth(cur)), money: Math.max(0, Math.floor(cur.money)), stats: {}, ledger: [] });
        const g = await api<{ id: number; amount: number; note: string }[]>("/v1/grants/pending");
        for (const x of g) {
          const r = await api<{ amount: number }>(`/v1/grants/${x.id}/claim`, "POST");
          setS((c) => ({ ...c, money: c.money + r.amount }));
          say(`Yönetici yüklemesi: +${tl(r.amount)}${x.note ? " · " + x.note : ""}`);
        }
        if (Date.now() - lastCloud.current > 120_000) { lastCloud.current = Date.now(); await api("/v1/cloud-save", "PUT", { data: JSON.parse(JSON.stringify(cur)) }); }
      } catch { /* sunucu geçici olarak yok: sessizce sonra tekrar dene */ }
    };
    const first = setTimeout(run, 1500), id = setInterval(run, 20_000);
    return () => { stop = true; clearTimeout(first); clearInterval(id); };
  }, [setS, say]);
}

// ---------- reklam paneli ----------
/** Sunucu bağlıysa ödül YALNIZ sunucu doğrulamalı oturumla verilir (sağlayıcı yoksa verilmez). Çevrimdışıyken yerel "deneme ödülü": gerçek reklam DEĞİLDİR ve öyle gösterilmez. */
export function AdPanel({ s, act, setS }: { s: GameState; act: (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean; setS?: (s: GameState) => void }) {
  const [, force] = useState(0), [info, setInfo] = useState<any>(null), [offers, setOffers] = useState<any[]>([]), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  useEffect(() => { const id = setInterval(() => force((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  useEffect(() => { if (remote.on) api("/v1/ads/status").then(setInfo).catch(() => setInfo(null)); }, [s.ads?.count]);
  useEffect(() => { if (remote.on) api<any>("/v1/ads/rent-offers").then((r) => setOffers(r.rows ?? [])).catch(() => setOffers([])); }, [s.ads?.count, msg]);
  const st = E.adStatus(s, Date.now()), reward = E.adCashReward(s), lock = st.left <= 0 || st.wait > 0;
  const server = remote.on;
  const run = async (kind: "cash" | "gold" | "rent", invoice?: number) => {
    setBusy(true); setMsg("");
    try {
      const ss: any = await api("/v1/ads/start", "POST", { kind, invoice });
      if (ss.mode !== "debug") { setMsg("Bu sürümde reklam SDK'sı yok; ödül verilmedi."); await api("/v1/ads/cancel", "POST", { nonce: ss.nonce, reason: "sdk_yok" }); }
      else { await api("/v1/ads/debug-complete", "POST", { nonce: ss.nonce }); const r: any = await api("/v1/ads/claim", "POST", { nonce: ss.nonce }); if (r.state && setS) setS(r.state); setMsg(`TEST ödülü: ${r.label}${r.discount ? ` (−${tl(r.discount)}; nakit gideri azalır, kâr sınırı değişmez)` : ""}`); }
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  return (
    <div className="card adbox">
      <div className="row"><b>🎬 Ödüllü reklam (isteğe bağlı)</b><div className="sp" /><small style={{ color: "var(--mut)" }}>Bugün {st.left}/{E.AD.dailyLimit} hak</small></div>
      {!server && <>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn gold sp" disabled={lock} onClick={(e) => act(E.adReward(s, Date.now()), e, `+${tl(reward)}`)}>Deneme ödülü · +{tl(reward)}</button>
          <button className="btn sp" disabled={lock} onClick={(e) => act(E.adGold(s, Date.now()), e, `+${E.AD_GOLD} altın`)}>Deneme ödülü · +{E.AD_GOLD} altın</button>
        </div>
        <small style={{ display: "block", color: "var(--mut)", marginTop: 4 }}>Çevrimdışı deneme: gerçek reklam gösterilmez, düğme ödülü doğrudan verir.</small>
      </>}
      {server && <>
        <div className="warn" style={{ marginTop: 8 }}>{info?.label ?? "Reklam durumu alınıyor…"}</div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn gold sp" disabled={busy || lock || !info?.available} onClick={() => run("cash")}>İzle · +{tl(reward)}</button>
          <button className="btn sp" disabled={busy || lock || !info?.available} onClick={() => run("gold")}>İzle · +{E.AD_GOLD} altın</button>
        </div>
        {offers.map((o) => <div key={o.id} className="row" style={{ marginTop: 6 }}><small className="sp">Kira faturası {tl(o.amount)} · %5 indirim −{tl(o.discount)}</small><button className="btn" disabled={busy || lock || !info?.available} onClick={() => run("rent", o.id)}>İzle · indirim</button></div>)}
        {msg && <small style={{ display: "block", marginTop: 4 }}>{msg}</small>}
        <small style={{ display: "block", color: "var(--mut)", marginTop: 4 }}>Ödül, reklam sunucu tarafından doğrulanınca verilir; iptal/hata ödül vermez.</small>
      </>}
      {st.boostLeftSec > 0 && <small className="pos">⚡ Gelir ×2 aktif · {dur(st.boostLeftSec)} kaldı</small>}
      {st.wait > 0 && <small style={{ color: "var(--mut)" }}> Sonraki reklam {st.wait} sn sonra</small>}
    </div>
  );
}

// ---------- ortak parçalar ----------
export const EMBLEMS: Record<string, string> = { shield: "🛡", crown: "👑", star: "⭐", bolt: "⚡", tower: "🗼", gear: "⚙️", coin: "🪙", flame: "🔥", leaf: "🍃", anchor: "⚓", diamond: "💎", rocket: "🚀" };
export const COVERS: Record<string, string> = {
  skyline: "linear-gradient(160deg,#274a8f,#6aa6ff)", harbor: "linear-gradient(160deg,#0f5d73,#58c7d6)", factory: "linear-gradient(160deg,#4b4f5c,#a5adbd)",
  sunset: "linear-gradient(160deg,#a8325e,#ffb347)", night: "linear-gradient(160deg,#0b1230,#5b3fb0)", meadow: "linear-gradient(160deg,#256b3a,#a6e08b)",
};
const COVER_NAMES: Record<string, string> = { skyline: "Şehir", harbor: "Liman", factory: "Fabrika", sunset: "Gün batımı", night: "Gece", meadow: "Çayır" };
const ROLE: Record<string, string> = { leader: "Lider", deputy: "Yardımcı", officer: "Yetkili", member: "Üye" };
const Emblem = ({ id, color, size = 54 }: { id: string; color: string; size?: number }) => (
  <span className="emblem" style={{ width: size, height: size, fontSize: size * 0.52, background: color }}>{EMBLEMS[id] ?? "🛡"}</span>);
const NeedServer = ({ what }: { what: string }) => (
  <div className="note"><b>Sunucu bağlı değil.</b> {what} gerçek oyuncular ve sunucu gerektirir; yerel demo modunda uydurma veri gösterilmez. <b>Ayarlar → Sunucu adresi</b> alanına sunucunu yaz (README §6).</div>);
function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [d, setD] = useState<T | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const reload = useCallback(() => { setBusy(true); setErr(""); fn().then(setD).catch((e) => setErr(e.message)).finally(() => setBusy(false)); }, deps); // eslint-disable-line
  useEffect(() => { if (online()) reload(); }, [reload]);
  return { d, err, busy, reload };
}

// ---------- SIRALAMA ----------
type Period = "daily" | "monthly" | "all";
const PERIODS: [Period, string][] = [["daily", "Günlük"], ["monthly", "Aylık"], ["all", "Genel"]];
export function Rank({ s }: { s: GameState }) {
  const w = E.netWorth(s), mine = E.leagueOf(w);
  const [scope, setScope] = useState<"solo" | "clan" | "boards">("solo"), [view, setView] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("daily");
  const [league, setLeague] = useState(mine.id);
  const lg = LEAGUES[league - 1];
  const solo = useLoad(() => api<any>(`/v1/leaderboard?scope=${period}&league=${league}`), [period, league, scope]);
  const clan = useLoad(() => api<any>(`/v1/clans/ranking?scope=${period}`), [period, scope]);
  const unit = period === "all" ? "Net servet" : period === "daily" ? "Bugünkü kazanç" : "Bu ayki kazanç";
  return (<div className="rankx">
    {view && <PlayerProfile id={view} close={() => setView(null)} />}
    <div className="seg">{([["solo", "Bireysel"], ["clan", "Klan"], ["boards", "Marka/Sektör"]] as const).map(([k, l]) => <button key={k} className={scope === k ? "on" : ""} onClick={() => setScope(k)}>{l}</button>)}</div>
    {scope === "boards" ? <BoardsView /> : <>
    <div className="seg small">{PERIODS.map(([k, l]) => <button key={k} className={period === k ? "on" : ""} onClick={() => setPeriod(k)}>{l}</button>)}</div>
    {scope === "solo" && <div className="leaguebar">
      <button className="arrow" disabled={league <= 1} onClick={() => setLeague(league - 1)} aria-label="Önceki lig">‹</button>
      <div className="lgmid"><LeagueBadge name={lg.name} color={lg.color} size={52} /><b>{lg.name.toUpperCase()}</b>
        <small>{tl(lg.min)}{LEAGUES[league] ? ` – ${tl(LEAGUES[league].min - 1)}` : "+"}{league === mine.id ? " · SENİN LİGİN" : ""}</small></div>
      <button className="arrow" disabled={league >= LEAGUES.length} onClick={() => setLeague(league + 1)} aria-label="Sonraki lig">›</button>
    </div>}
    {scope === "solo" && league !== mine.id && <button className="btn ghost full" onClick={() => setLeague(mine.id)}>Ligime dön ({mine.name})</button>}
    {!online() ? <NeedServer what="Sıralama" /> : scope === "solo" ? (
      solo.err ? <div className="warn">⚠ {solo.err}</div> : !solo.d ? <div className="note">Yükleniyor…</div> : (<>
        {solo.d.me && <div className="mybox"><small>Senin sıran</small><b>#{solo.d.me.rank}</b><small>{unit}: {tl(solo.d.me.value)}</small></div>}
        {solo.d.top.length === 0 && <div className="note">Bu ligde bu dönem sıralanan oyuncu yok.</div>}
        {solo.d.top.map((x: any) => <div key={x.rank + x.name} className={`lrow ${x.me ? "me" : ""}`} onClick={() => x.id && setView(x.id)} style={{ cursor: "pointer" }}>
          <span className={`pos-n p${x.rank}`}>{x.rank}</span><span className="sp"><b>{x.name}</b>{x.tag && <span className="tag">[{x.tag}]</span>}</span><b>{tl(x.value)}</b></div>)}
        <small style={{ color: "var(--mut)" }}>Sıralamada yalnızca sunucunun doğruladığı servet kullanılır; şüpheli işaretli hesaplar listelenmez. Günlük/aylık: İstanbul saatiyle dönem başına göre kazanılan servet.</small>
      </>)) : (
      clan.err ? <div className="warn">⚠ {clan.err}</div> : !clan.d ? <div className="note">Yükleniyor…</div> : (<>
        {clan.d.top.length === 0 && <div className="note">Henüz sıralanan klan yok. Klan sekmesinden ilk klanı sen kur.</div>}
        {clan.d.top.map((c: any) => <div key={c.id} className={`lrow ${c.id === clan.d.my_clan_id ? "me" : ""}`}>
          <span className={`pos-n p${c.rank}`}>{c.rank}</span><Emblem id={c.emblem} color={c.banner_color} size={34} />
          <span className="sp"><b>{c.name}</b><span className="tag">[{c.tag}]</span><br /><small style={{ color: "var(--mut)" }}>{c.members} üye</small></span><b>{c.value === null ? <span title="Klan parası gizlidir">🔒</span> : tl(c.value)}</b></div>)}
      </>))}
    </>}
  </div>);
}

/** Aşama 16.4: marka/sektör/şehir/prestij tabloları. Ekonomik sıralamadan ayrı; ≥20 yorum örneklemi. */
function BoardsView() {
  const [k, setK] = useState<"brand" | "sector" | "city" | "prestige">("brand"), d = useLoad(() => api<any>("/v1/rankings/boards"), []);
  if (!online()) return <NeedServer what="Tablolar" />; if (d.err) return <div className="warn">⚠ {d.err}</div>; if (!d.d) return <div className="note">Yükleniyor…</div>;
  const rows: any[] = d.d[k];
  return (<div><div className="seg small">{([["brand", "Marka"], ["sector", "Sektör"], ["city", "Şehir"], ["prestige", "Prestij"]] as const).map(([x, l]) => <button key={x} className={k === x ? "on" : ""} onClick={() => setK(x)}>{l}</button>)}</div>
    {rows.length === 0 && <div className="note">Henüz yeterli doğrulanmış yorum örneği (≥20) yok.</div>}
    {rows.map((r, i) => <div key={i} className="lrow"><span className="rk">{i + 1}</span><span className="sp"><b>{k === "city" ? `Şehir ${r.name}` : r.name}</b>{r.owner && k !== "prestige" ? ` · ${r.owner}` : ""}<br /><small style={{ color: "var(--mut)" }}>{k === "prestige" ? "prestij puanı" : `${r.n} yorum${r.extra ? ` · ${r.extra}` : ""}`}</small></span><b>{k === "prestige" ? r.value : `${r.value}★`}</b></div>)}
    <small style={{ color: "var(--mut)" }}>Prestij ve kozmetik ekonomik sıralamayı belirlemez; bu tablolar net servet sıralamasından ayrıdır.</small></div>);
}

// ---------- KLAN ----------
export function ClanTab({ s, say }: { s: GameState; say: Say }) {
  const [sub, setSub] = useState<"mine" | "find" | "rank">("mine");
  const mine = useLoad(async () => { const r = await api<any>("/v1/clans/ranking?scope=all"); return r.my_clan_id as number | null; }, []);
  if (!online()) return <NeedServer what="Klan sistemi (kurma, katılma, üyeler, klan sıralaması)" />;
  return (<>
    <div className="seg">{([["mine", "Klanım"], ["find", "Klan bul"], ["rank", "Klan sıralaması"]] as const).map(([k, l]) => <button key={k} className={sub === k ? "on" : ""} onClick={() => setSub(k)}>{l}</button>)}</div>
    <div style={{ height: 12 }} />
    {sub === "mine" && (mine.err ? <div className="warn">⚠ {mine.err}</div> : mine.d === null && mine.busy ? <div className="note">Yükleniyor…</div> :
      mine.d ? <ClanView id={mine.d} say={say} refresh={mine.reload} /> : <ClanCreate say={say} done={mine.reload} go={() => setSub("find")} />)}
    {sub === "find" && <ClanFind say={say} joined={() => { mine.reload(); setSub("mine"); }} />}
    {sub === "rank" && <ClanRanking myId={mine.d ?? null} />}
  </>);
}
function ClanRanking({ myId }: { myId: number | null }) {
  const [period, setPeriod] = useState<Period>("all");
  const r = useLoad(() => api<any>(`/v1/clans/ranking?scope=${period}`), [period]);
  return (<>
    <div className="seg small">{PERIODS.map(([k, l]) => <button key={k} className={period === k ? "on" : ""} onClick={() => setPeriod(k)}>{l}</button>)}</div>
    {r.err ? <div className="warn">⚠ {r.err}</div> : !r.d ? <div className="note">Yükleniyor…</div> : (<>
      {r.d.top.length === 0 && <div className="note">Henüz klan yok.</div>}
      {r.d.top.map((c: any) => <div key={c.id} className={`lrow ${c.id === myId ? "me" : ""}`}><span className={`pos-n p${c.rank}`}>{c.rank}</span><Emblem id={c.emblem} color={c.banner_color} size={34} />
        <span className="sp"><b>{c.name}</b><span className="tag">[{c.tag}]</span><br /><small style={{ color: "var(--mut)" }}>{c.members} üye</small></span><b>{c.value === null ? <span title="Klan parası gizlidir">🔒</span> : tl(c.value)}</b></div>)}</>)}
  </>);
}
function ClanCreate({ say, done, go }: { say: Say; done: () => void; go: () => void }) {
  const [f, setF] = useState({ name: "", tag: "", emblem: "shield", banner_color: "#1d3a86", cover: "skyline", join_mode: "open", description: "", min_net_worth: 0 });
  const set = (k: string, v: unknown) => setF({ ...f, [k]: v });
  const submit = async () => { try { await api("/v1/clans", "POST", { ...f, tag: f.tag.toUpperCase() }); say("Klan kuruldu"); done(); } catch (e: any) { say(e.message, true); } };
  return (<div className="card">
    <b>Klanın yok</b><div style={{ color: "var(--mut)", margin: "4px 0 10px" }}>Mevcut bir klana katıl ya da kendi klanını kur.</div>
    <button className="btn ghost full" onClick={go}>Klan bul</button>
    <h2>Yeni klan kur</h2>
    <ClanLook f={f} set={set} />
    <div className="row"><input className="txt sp" placeholder="Klan adı (3–24)" maxLength={24} value={f.name} onChange={(e) => set("name", e.target.value)} /><input className="txt" style={{ width: 90 }} placeholder="ETİKET" maxLength={5} value={f.tag} onChange={(e) => set("tag", e.target.value.toUpperCase())} /></div>
    <div style={{ height: 8 }} /><button className="btn gold full" disabled={f.name.trim().length < 3 || f.tag.length < 2} onClick={submit}>Klanı kur</button>
  </div>);
}
function ClanLook({ f, set }: { f: any; set: (k: string, v: unknown) => void }) {
  return (<>
    <div className="clancover" style={{ background: COVERS[f.cover] }}><Emblem id={f.emblem} color={f.banner_color} size={60} /></div>
    <small className="k">SİMGE</small><div className="picks">{Object.entries(EMBLEMS).map(([id, em]) => <button key={id} className={f.emblem === id ? "on" : ""} onClick={() => set("emblem", id)}>{em}</button>)}</div>
    <small className="k">KAPAK</small><div className="picks">{Object.keys(COVERS).map((id) => <button key={id} className={f.cover === id ? "on" : ""} style={{ background: COVERS[id], color: "#fff" }} onClick={() => set("cover", id)}>{COVER_NAMES[id]}</button>)}</div>
    <div className="row" style={{ margin: "8px 0" }}><small className="k">ARKA PLAN RENGİ</small><input type="color" value={f.banner_color} onChange={(e) => set("banner_color", e.target.value)} />
      <div className="sp" /><select className="txt" style={{ width: 150 }} value={f.join_mode} onChange={(e) => set("join_mode", e.target.value)}><option value="open">Herkes katılabilir</option><option value="application">Başvuru ile</option><option value="closed">Kapalı</option></select></div>
    <input className="txt" placeholder="Açıklama (en fazla 120)" maxLength={120} value={f.description} onChange={(e) => set("description", e.target.value)} />
    <div style={{ height: 8 }} />
  </>);
}
function ClanFind({ say, joined }: { say: Say; joined: () => void }) {
  const [q, setQ] = useState(""), [code, setCode] = useState("");
  const l = useLoad(() => api<any[]>(`/v1/clans?q=${encodeURIComponent(q)}`), [q]);
  const inv = useLoad(() => api<any[]>("/v1/invites"), []);
  const me = useLoad(() => api<{ code: string }>("/v1/me/code"), []);
  const join = async (id: number) => { try { const r = await api<{ status: string }>(`/v1/clans/${id}/join`, "POST"); say(r.status === "applied" ? "Başvuru gönderildi" : "Klana katıldın"); if (r.status === "joined") joined(); } catch (e: any) { say(e.message, true); } };
  const byCode = async () => { try { await api("/v1/clans/join-code", "POST", { code }); say("Klana katıldın"); joined(); } catch (e: any) { say(e.message, true); } };
  const answer = async (id: number, d: "accept" | "decline") => { try { await api(`/v1/invites/${id}/${d}`, "POST"); say(d === "accept" ? "Klana katıldın" : "Davet reddedildi"); inv.reload(); if (d === "accept") joined(); } catch (e: any) { say(e.message, true); } };
  return (<>
    {inv.d && inv.d.length > 0 && <><h2 style={{ marginTop: 0 }}>Davetlerim</h2>{inv.d.map((i) => <div className="card clanrow" key={i.id}><Emblem id={i.emblem} color={i.banner_color} size={42} /><div className="sp"><b>{i.name}</b> <span className="tag">[{i.tag}]</span></div>
      <button className="btn green" onClick={() => answer(i.id, "accept")}>Katıl</button><button className="btn ghost" onClick={() => answer(i.id, "decline")}>Ret</button></div>)}</>}
    <div className="card"><small className="k">DAVET KODUM (OYUNCU KODU)</small><div className="codebox" style={{ fontSize: 22, padding: 8 }}>{me.d?.code ?? "…"}</div><small style={{ color: "var(--mut)" }}>Klan yetkilisine bu kodu vererek davet alabilirsin.</small></div>
    <div className="card"><small className="k">KLAN DAVET KODUNU GİR</small><div className="row" style={{ marginTop: 6 }}><input className="txt sp" placeholder="Klan davet kodu" maxLength={12} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button className="btn gold" disabled={code.length < 4} onClick={byCode}>Katıl</button></div></div>
    <input className="txt" placeholder="Klan adı veya klan kodu (etiket) ara" value={q} onChange={(e) => setQ(e.target.value)} /><div style={{ height: 8 }} />
    {l.err ? <div className="warn">⚠ {l.err}</div> : !l.d ? <div className="note">Yükleniyor…</div> : l.d.length === 0 ? <div className="note">Klan bulunamadı.</div> :
      l.d.map((c) => <div className="card clanrow" key={c.id}>
        <span className={`pos-n p${c.rank}`}>{c.rank}</span><Emblem id={c.emblem} color={c.banner_color} size={46} />
        <div className="sp"><b>{c.name}</b> <span className="tag">[{c.tag}]</span><br /><small style={{ color: "var(--mut)" }}>Sıra #{c.rank} · {c.members}/{c.max_members} üye · {c.join_mode === "open" ? "açık" : c.join_mode === "application" ? "başvuru ile" : "kapalı"}{c.min_net_worth > 0 ? ` · en az ${tl(c.min_net_worth)}` : ""}</small>{c.description && <div><small>{c.description}</small></div>}</div>
        <button className="btn gold" disabled={c.join_mode === "closed" || c.members >= c.max_members} onClick={() => join(c.id)}>{c.members >= c.max_members ? "Dolu" : c.join_mode === "application" ? "Başvur" : c.join_mode === "closed" ? "Kapalı" : "Katıl"}</button></div>)}
  </>);
}
function ClanView({ id, say, refresh }: { id: number; say: Say; refresh: () => void }) {
  const [view, setView] = useState<string | null>(null);
  const c = useLoad(() => api<any>(`/v1/clans/${id}`), [id]);
  const staff = c.d && (c.d.my_role === "leader" || c.d.my_role === "deputy");
  const apps = useLoad(async () => (staff ? api<any[]>("/v1/clans/mine/applications") : []), [staff]);
  const [edit, setEdit] = useState<any>(null);
  const call = async (path: string, body?: unknown, ok = "Tamam", method = "POST") => { try { await api(path, method, body); say(ok); c.reload(); apps.reload(); } catch (e: any) { say(e.message, true); } };
  if (c.err) return <div className="warn">⚠ {c.err}</div>;
  if (!c.d) return <div className="note">Yükleniyor…</div>;
  const d = c.d;
  return (<div className="cols">
    {view && <PlayerProfile id={view} close={() => setView(null)} />}
    <div>
      <div className="clancover big" style={{ background: COVERS[d.cover] }}><Emblem id={d.emblem} color={d.banner_color} size={72} /></div>
      <div className="card"><div className="row"><h3 style={{ margin: 0 }}>{d.name}</h3><span className="tag">[{d.tag}]</span><div className="sp" /><small>{ROLE[d.my_role]}</small></div>
        {d.description && <p style={{ margin: "6px 0" }}>{d.description}</p>}
        <div className="grid2"><div className="stat"><small>Klan sırası</small><b>#{d.rank}</b></div><div className="stat"><small>Üye</small><b>{d.members.length}/{d.max_members}</b></div>{d.money_visible && <div className="stat"><small>Toplam servet (yalnızca yetkililer görür)</small><b>{tl(d.total_worth)}</b></div>}</div>{!d.money_visible && <small style={{ color: "var(--mut)" }}>🔒 Klan parası ve üye servetleri yalnızca klan yetkililerine görünür.</small>}
        <small style={{ color: "var(--mut)" }}>Katılım: {d.join_mode === "open" ? "herkese açık" : d.join_mode === "application" ? "başvuru ile" : "kapalı"}{d.min_net_worth > 0 ? ` · en az ${tl(d.min_net_worth)}` : ""}</small>
        <div style={{ height: 10 }} />
        <div className="row">{staff && <button className="btn ghost sp" onClick={() => setEdit(edit ? null : { emblem: d.emblem, banner_color: d.banner_color, cover: d.cover, join_mode: d.join_mode, description: d.description })}>Klanı düzenle</button>}
          <button className="btn red sp" onClick={async () => { if (!confirm("Klandan ayrılmak istiyor musun?")) return; try { await api("/v1/clans/leave", "POST"); say("Klandan ayrıldın"); refresh(); } catch (e: any) { say(e.message, true); } }}>Klandan ayrıl</button></div>
      </div>
      {edit && <div className="card"><ClanLook f={edit} set={(k, v) => setEdit({ ...edit, [k]: v })} /><button className="btn gold full" onClick={async () => { await call("/v1/clans/mine", edit, "Kaydedildi", "PUT"); setEdit(null); }}>Kaydet</button></div>}
      {(staff || d.my_role === "officer") && <InvitePanel say={say} />}
      {staff && apps.d && apps.d.length > 0 && <><h2>Başvurular ({apps.d.length})</h2>{apps.d.map((a) => <div className="card clanrow" key={a.id}><div className="sp"><b>{a.name}</b><br /><small style={{ color: "var(--mut)" }}>Servet {tl(Number(a.net_worth ?? 0))}</small></div>
        <button className="btn green" onClick={() => call(`/v1/clans/applications/${a.id}/accept`, undefined, "Kabul edildi")}>Kabul</button><button className="btn ghost" onClick={() => call(`/v1/clans/applications/${a.id}/reject`, undefined, "Reddedildi")}>Ret</button></div>)}</>}
    </div>
    <div>
      <h2 style={{ marginTop: 0 }}>Üyeler</h2>
      {d.members.map((m: any) => <div key={m.id} className={`lrow ${m.me ? "me" : ""}`} onClick={() => setView(m.id)} style={{ cursor: "pointer" }}>
        <span className="sp"><b>{m.name}</b> <small className="rolechip">{ROLE[m.role]}</small><br /><small style={{ color: "var(--mut)" }}>{m.net_worth !== null ? `Servet ${tl(m.net_worth)} · ` : ""}son görülme {m.last_seen ? new Date(m.last_seen).toLocaleDateString("tr-TR") : "—"}</small></span>
        {d.my_role === "leader" && !m.me && <button className="btn ghost" onClick={() => call("/v1/clans/promote", { user_id: m.id, role: m.role === "deputy" ? "member" : "deputy" }, "Rütbe değişti")}>{m.role === "deputy" ? "Üye yap" : "Yardımcı yap"}</button>}
        {staff && !m.me && m.role !== "leader" && (d.my_role === "leader" || m.role === "member" || m.role === "officer") && <button className="btn red" onClick={() => confirm(`${m.name} klandan atılsın mı?`) && call("/v1/clans/kick", { user_id: m.id }, "Üye atıldı")}>At</button>}
      </div>)}
    </div>
  </div>);
}

// ---------- SOHBET (yeni tasarım) ----------
const ROOMS: [string, string, string, string][] = [["lobi", "🏛", "Lobi", "Herkesin uğrak yeri"], ["ortak", "🤝", "Ortak Arayış", "Ortak, klan ve ekip bul"], ["borsa", "📊", "Borsa Köşesi", "Sektör ve yatırım sohbeti"]];
const QUICK: Record<string, string[]> = {
  lobi: ["Kasam doldu 💰", "Yeni şube açtım 🏢", "Hayırlı olsun 🎉"],
  ortak: ["Klan arıyorum 🛡", "Klanıma üye lazım 📣", "Birlikte büyüyelim 🚀"],
  borsa: ["Bu sektör kârlı mı? 🤔", "Hangi sektör hızlı geri döner? ⏱", "Personel kaç olmalı? 👥"],
};
const EMOJI = ["💰", "🏢", "🚀", "📈", "🔥", "👏", "🤝", "😎", "🎉", "😅"];
export function Chat({ s }: { s: GameState }) {
  const [room, setRoom] = useState("lobi");
  const [text, setText] = useState("");
  const [emo, setEmo] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const c = useChat(true, s.name, room);
  useEffect(() => { box.current?.scrollTo({ top: 1e9 }); }, [c.msgs.length]);
  const go = () => { const t = text.trim(); if (t && c.status === "live") { c.send(t); setText(""); setEmo(false); } };
  const hhmm = (ts: number) => new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const color = (n: string) => `hsl(${[...n].reduce((a, ch) => a + ch.charCodeAt(0) * 7, 0) % 360} 55% 48%)`;
  const cur = ROOMS.find((r) => r[0] === room)!;
  return (
    <div className="chatx">
      <div className="roomtabs">{ROOMS.map(([id, ic, lb]) => <button key={id} className={room === id ? "on" : ""} onClick={() => setRoom(id)}><span>{ic}</span>{lb}</button>)}</div>
      <div className="roomhead"><div><b>{cur[1]} {cur[2]}</b><br /><small style={{ color: "var(--mut)" }}>{cur[3]}</small></div><div className="sp" />
        {c.status === "live" ? <small className="pos">● {c.users} çevrimiçi · oda {c.shard}</small> : <small style={{ color: "var(--mut)" }}>● bağlı değil</small>}</div>
      {c.status === "offline" ? <div className="note"><b>Sunucu bağlı değil.</b> Sohbet gerçek oyuncular arasındadır; demo modunda sahte mesaj gösterilmez. Ayarlar → Sunucu adresi.</div>
        : c.status === "connecting" ? <div className="note">Bağlanılıyor…</div>
        : c.status === "error" ? <div className="warn">⚠ {c.error || "Bağlantı koptu"} — {serverUrl()}</div> : null}
      <div className="stream" ref={box}>
        {c.msgs.map((m) => { const mine = m.name === s.name; return (
          <div className={`bubble ${mine ? "mine" : ""}`} key={m.id}>
            {!mine && <span className="av" style={{ background: color(m.name) }}>{m.name.slice(0, 2).toUpperCase()}</span>}
            <div className="bb">{!mine && <b className="wh" style={{ color: color(m.name) }}>{m.name}</b>}<span>{m.text}</span><small>{hhmm(m.ts)}</small></div>
          </div>); })}
        {c.status === "live" && c.msgs.length === 0 && <small style={{ color: "var(--mut)" }}>Bu odada henüz mesaj yok.</small>}
      </div>
      {c.error && c.status === "live" && <div className="warn">{c.error}</div>}
      <div className="quickrow">{QUICK[room].map((q) => <button key={q} disabled={c.status !== "live"} onClick={() => c.send(q)}>{q}</button>)}</div>
      {emo && <div className="quickrow emo">{EMOJI.map((e) => <button key={e} onClick={() => setText((t) => (t + e).slice(0, 120))}>{e}</button>)}</div>}
      <div className="composer">
        <button className="iconbtn" onClick={() => setEmo(!emo)} aria-label="Emoji">😊</button>
        <input className="txt sp" maxLength={120} placeholder={`${cur[2]} odasına yaz…`} value={text} disabled={c.status !== "live"} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && go()} />
        <button className="btn gold" disabled={c.status !== "live" || !text.trim()} onClick={go}>Gönder</button>
      </div>
      <small style={{ color: "var(--mut)" }}>🛡 Küfür filtresi açık · Oyuncu adı: {s.name}</small>
    </div>
  );
}

// ---------- HESAP (ayarlar içinde) ----------
export function AccountBox({ s, load, say }: { s: GameState; load: (g: GameState) => void; say: Say }) {
  const [code, setCode] = useState(""), [mine, setMine] = useState(""), [busy, setBusy] = useState(false);
  if (!online()) return <div className="note"><b>Hesap aktarma</b> sunucu gerektirir. Sunucu adresi girilmeden bu cihazdaki ilerleme başka cihaza taşınamaz.</div>;
  const make = async () => { setBusy(true); try { await api("/v1/cloud-save", "PUT", { data: JSON.parse(JSON.stringify(s)) }); const r = await api<{ code: string }>("/v1/account/transfer-code", "POST"); setMine(r.code); } catch (e: any) { say(e.message, true); } setBusy(false); };
  const use = async () => {
    if (!confirm("Bu cihazdaki mevcut ilerleme, aktarılan hesabın kaydıyla değiştirilecek. Devam?")) return;
    setBusy(true);
    try { const r = await transferLogin(code); if (!r.has_cloud_save) throw new Error("Hesapta bulut kaydı yok"); const g = await api<{ data: GameState }>("/v1/cloud-save"); load(g.data); say(`Hesap yüklendi${r.name ? ": " + r.name : ""}`); }
    catch (e: any) { say(e.message, true); } setBusy(false);
  };
  return (<div className="card">
    <b>Hesabı başka cihaza aktar</b>
    <div style={{ color: "var(--mut)", margin: "4px 0 8px" }}>Eski cihazda kod üret (10 dk geçerli, tek kullanımlık). Yeni cihazda koda gir; ilerlemen ve sıran taşınır, eski cihaz bağlantısı kopar.</div>
    <button className="btn ghost full" disabled={busy} onClick={make}>Aktarma kodu üret</button>
    {mine && <div className="codebox">{mine}</div>}
    <div style={{ height: 8 }} /><div className="row"><input className="txt sp" placeholder="8 haneli kod" maxLength={8} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} /><button className="btn gold" disabled={busy || code.length !== 8} onClick={use}>Yükle</button></div>
  </div>);
}

function InvitePanel({ say }: { say: Say }) {
  const c = useLoad(() => api<{ code: string | null }>("/v1/clans/mine/invite-code"), []);
  const [pc, setPc] = useState("");
  const regen = async () => { try { await api("/v1/clans/mine/invite-code", "POST"); c.reload(); say("Yeni davet kodu üretildi"); } catch (e: any) { say(e.message, true); } };
  const invite = async () => { try { await api("/v1/clans/invite", "POST", { player_code: pc }); say("Davet gönderildi"); setPc(""); } catch (e: any) { say(e.message, true); } };
  return (<div className="card"><b>Davet et</b>
    <small className="k" style={{ display: "block", marginTop: 8 }}>KLAN DAVET KODU</small>
    <div className="codebox" style={{ fontSize: 22, padding: 8 }}>{c.d?.code ?? "— henüz üretilmedi —"}</div>
    <button className="btn ghost full" onClick={regen}>{c.d?.code ? "Kodu yenile (eskisi geçersiz olur)" : "Davet kodu üret"}</button>
    <small className="k" style={{ display: "block", marginTop: 10 }}>OYUNCUYU KODUYLA DAVET ET</small>
    <div className="row" style={{ marginTop: 6 }}><input className="txt sp" placeholder="Oyuncu kodu" maxLength={12} value={pc} onChange={(e) => setPc(e.target.value.toUpperCase())} /><button className="btn gold" disabled={pc.length < 4} onClick={invite}>Davet et</button></div>
  </div>);
}
