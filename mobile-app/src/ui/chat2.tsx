import { PlayerProfile } from "./player_profile";
import { useEffect, useRef, useState } from "react";
import { api, online } from "../net";
import { getLocale } from "./i18n";
import { SheetHead } from "./hire";
import { Crown } from "./weeklyui";

type Msg = { crown?: number | null; id: number; uid: string; name: string; clan: string | null; text: string; lang: string | null; ts: number; mine: boolean };
type Fr = { id: string; name: string; clan: string | null; online?: boolean; last_seen?: number; country: string | null };
const COUNTRIES = ["TR", "DE", "GB", "US", "AE", "CN", "JP", "FR", "NL", "SA", "IT", "ES", "AZ", "KR", "IN"];
const hhmm = (ts: number) => new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

/** Kimlik doğrulamalı sunucu sohbeti (Aşama 11). Sunucu yoksa kapalı; sahte mesaj/çeviri yok. */
export function Chat2Sheet({ close, say }: { close: () => void; say: (t: string, e?: boolean) => void }) {
  const [pv, setPv] = useState<string | null>(null);
  const [tab, setTab] = useState<"global" | "country" | "trade" | "clan" | "friends">("global");
  const [prefs, setPrefs] = useState<{ country: string | null; show_online: boolean }>({ country: null, show_online: true });
  const [rows, setRows] = useState<Msg[]>([]), [text, setText] = useState(""), [tr, setTr] = useState<Record<number, { t?: string; show: boolean }>>({});
  const [fr, setFr] = useState<{ friends: Fr[]; incoming: Fr[]; outgoing: Fr[] }>({ friends: [], incoming: [], outgoing: [] }), [q, setQ] = useState(""), [found, setFound] = useState<Fr[]>([]), [dm, setDm] = useState<Fr | null>(null);
  const [err, setErr] = useState(""); const box = useRef<HTMLDivElement>(null);
  const channel = dm ? `dm:${dm.id}` : tab === "country" ? `country:${prefs.country ?? "TR"}` : tab;
  const loadPrefs = () => api("/v1/community/prefs").then((p: any) => setPrefs({ country: p.country, show_online: p.show_online })).catch(() => {});
  const loadFr = () => api("/v1/friends").then(setFr).catch(() => {});
  const load = () => { if (tab === "friends" && !dm) return loadFr(); api<{ rows: Msg[] }>(`/v1/chat/${encodeURIComponent(channel)}`).then((r) => { setRows(r.rows); setErr(""); }).catch((e) => { setRows([]); setErr(e.message); }); };
  useEffect(() => { if (online()) { loadPrefs(); } }, []);
  useEffect(() => { setRows([]); setErr(""); load(); const i = setInterval(load, 5000); return () => clearInterval(i); }, [channel, tab]); // eslint-disable-line
  useEffect(() => { box.current?.scrollTo(0, 1e6); }, [rows.length]);
  const act = async (fn: () => Promise<any>, ok = "Tamam") => { try { await fn(); say(ok); load(); } catch (e: any) { say(e.message, true); } };
  const send = () => { const t = text.trim(); if (!t) return; setText(""); act(() => api(`/v1/chat/${encodeURIComponent(channel)}`, "POST", { text: t }), "Gönderildi"); };
  const translate = async (m: Msg, consent = false) => { const cur = tr[m.id]; if (cur?.t) { setTr({ ...tr, [m.id]: { ...cur, show: !cur.show } }); return; }
    try { const r: any = await api("/v1/chat/translate", "POST", { msg_id: m.id, target: getLocale(), consent }); setTr((x) => ({ ...x, [m.id]: { t: r.translated, show: true } })); }
    catch (e: any) { if (/onay/.test(e.message) && dm && confirm("Bu özel mesaj çeviri için dış servise gönderilsin mi?")) return translate(m, true); say(e.message, true); } };
  if (!online()) return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}><SheetHead title="Sohbet" sub="" close={close} /><div className="warn">Sohbet sunucu bağlantısı ister; şu an çevrimdışı/demo moddasın.</div></div></div>;
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      {pv && <PlayerProfile id={pv} close={() => setPv(null)} />}
      <SheetHead title={dm ? `✉ ${dm.name}` : "Sohbet"} sub="Kurallar: saygılı ol, link/kişisel bilgi yasak, 250 karakter" close={() => (dm ? setDm(null) : close())} />
      {!dm && <div className="seg small">{([["global", "Global"], ["country", "Ülkem"], ["trade", "Ticaret"], ["clan", "Klan"], ["friends", "Arkadaş"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>}
      {tab === "country" && !dm && <div className="row"><select className="txt" value={prefs.country ?? ""} onChange={(e) => act(async () => { await api("/v1/community/prefs", "PUT", { country: e.target.value }); await loadPrefs(); }, "Ülke seçildi")}><option value="">Ülke seç…</option>{COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>}
      {err && <div className="warn">{err}</div>}
      {(tab !== "friends" || dm) && <>
        <div ref={box} style={{ maxHeight: "42vh", overflowY: "auto" }}>
          {rows.length === 0 && !err && <small style={{ color: "var(--mut)" }}>Henüz mesaj yok.</small>}
          {rows.map((m) => { const x = tr[m.id]; return <div key={m.id} className="lrow"><span className="sp"><b style={{ cursor: "pointer" }} onClick={() => setPv(m.uid)}>{m.clan ? `[${m.clan}] ` : ""}{m.name}</b><Crown rank={m.crown ?? null} /> <small>{hhmm(m.ts)}</small><br />{x?.show && x.t ? x.t : m.text}{x?.show && x.t && <small style={{ color: "var(--mut)" }}> · çevrilmiş</small>}</span>
            {!m.mine && <><button className="btn ghost" title="Çevir / orijinal" onClick={() => translate(m)}>🌐</button><button className="btn ghost" title="Raporla" onClick={() => { const r = prompt("Rapor nedeni"); if (r) act(() => api("/v1/chat/report", "POST", { msg_id: m.id, reason: r }), "Raporlandı"); }}>⚑</button><button className="btn ghost" title="Engelle" onClick={() => confirm(`${m.name} engellensin mi?`) && act(() => api("/v1/chat/block", "POST", { user_id: m.uid }), "Engellendi")}>🚫</button></>}</div>; })}
        </div>
        <div className="row"><input className="txt" maxLength={250} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} placeholder="Mesaj (en çok 250)" /><button className="btn gold" onClick={send}>Gönder</button></div>
      </>}
      {tab === "friends" && !dm && <>
        <div className="row"><input className="txt" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Oyuncu adı veya arkadaş kodu" /><button className="btn gold" onClick={() => api<{ rows: Fr[] }>(`/v1/players/search?q=${encodeURIComponent(q)}`).then((r) => setFound(r.rows)).catch((e) => say(e.message, true))}>Ara</button></div>
        {found.map((p) => <div key={p.id} className="lrow"><span className="sp"><b>{p.name}</b> {p.clan ? `[${p.clan}]` : ""}</span><button className="btn gold" onClick={() => act(() => api("/v1/friends/request", "POST", { user_id: p.id }), "İstek gönderildi")}>Ekle</button></div>)}
        {fr.incoming.length > 0 && <b>Gelen istekler</b>}{fr.incoming.map((p) => <div key={p.id} className="lrow"><span className="sp">{p.name}</span><button className="btn gold" onClick={() => act(() => api(`/v1/friends/${p.id}/accept`, "POST", {}))}>Kabul</button><button className="btn ghost" onClick={() => act(() => api(`/v1/friends/${p.id}/reject`, "POST", {}))}>Ret</button></div>)}
        <b>Arkadaşlar</b>{fr.friends.length === 0 && <small style={{ color: "var(--mut)" }}>Henüz arkadaş yok.</small>}
        {fr.friends.map((p) => <div key={p.id} className="lrow"><span className="sp"><b>{p.name}</b> {p.online === undefined ? "" : p.online ? "🟢" : "⚪"}</span><button className="btn gold" onClick={() => setDm(p)}>Mesaj</button><button className="btn ghost" onClick={() => confirm("Arkadaşlıktan çıkarılsın mı?") && act(() => api(`/v1/friends/${p.id}`, "DELETE"))}>Çıkar</button></div>)}
        <label className="row"><input type="checkbox" checked={prefs.show_online} onChange={(e) => act(async () => { await api("/v1/community/prefs", "PUT", { show_online: e.target.checked }); await loadPrefs(); }, "Gizlilik güncellendi")} /> Çevrimiçi durumumu arkadaşlara göster</label>
      </>}
    </div></div>
  );
}
