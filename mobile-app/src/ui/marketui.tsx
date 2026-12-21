import { useEffect, useState } from "react";
import type { GameState } from "../engine/types";
import * as PR from "../engine/production";
import { remote } from "../engine/remote";
import { api } from "../net";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";

const key = () => "k" + Math.random().toString(36).slice(2) + Date.now().toString(36);
const num = (v: string) => Number(String(v).replace(",", ".")) || 0;
type Tab = "npc" | "pl" | "sell" | "auc" | "ten";

/** Oyuncu pazarı, açık artırma ve ihaleler. Gerçek oyuncu ve NPC AYRI sekmelerdedir. Sunucu bağlantısı gerekir. */
export function MarketSheet({ s, close, say }: { s: GameState; close: () => void; say: (t: string, e?: boolean) => void }) {
  const [tab, setTab] = useState<Tab>("npc"); const [pid, setPid] = useState("bread"); const [rows, setRows] = useState<any[]>([]); const [busy, setBusy] = useState(false);
  const [biz, setBiz] = useState(s.businesses[0]?.uid ?? ""), [qty, setQty] = useState("10"), [price, setPrice] = useState("4.2"), [minutes, setMinutes] = useState("30");
  const prods = Object.values(PR.PRODUCTS).filter((p) => p.id !== "energy");
  const load = async () => { if (!remote.on) return; try { const r: any = await api(tab === "pl" ? `/v1/market?pid=${pid}` : tab === "auc" ? "/v1/auctions" : tab === "ten" ? "/v1/tenders" : "/v1/market/offers"); setRows(r.rows ?? []); } catch (e: any) { say(e.message, true); } };
  useEffect(() => { setRows([]); if (tab !== "npc" && tab !== "sell") load(); }, [tab, pid]); // eslint-disable-line
  const call = async (path: string, body: any) => { setBusy(true); try { await api(path, "POST", { key: key(), ...body }); say("Tamam"); await load(); } catch (e: any) { say(e.message, true); } setBusy(false); };
  const offline = !remote.on && tab !== "npc";
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Pazar" sub="Sanal oyun parası" close={close} />
      <div className="seg small">{([["npc", "NPC"], ["pl", "Oyuncular"], ["sell", "Sat"], ["auc", "Açık art."], ["ten", "İhale"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {offline && <div className="warn">Oyuncu pazarı sunucu bağlantısı ister; şu an çevrimdışı/demo moddasın.</div>}
      {tab === "npc" && <><small style={{ color: "var(--mut)" }}>🤖 NPC fiyatları (oyun dengesi): alıcı/tedarikçi gerçek oyuncu DEĞİLDİR.</small>{prods.map((p) => <div key={p.id} className="lrow"><span className="sp"><b>{p.name}</b> · {p.kind}</span><span>{tl(PR.spot(p.id, s.day))}/{p.unit}</span></div>)}</>}
      {(tab === "pl" || tab === "sell" || tab === "auc") && <div className="chips">{prods.filter((p) => p.kind !== "ham" || tab !== "sell").map((p) => <button key={p.id} className={"pillbtn" + (pid === p.id ? " on" : "")} onClick={() => { setPid(p.id); setPrice(String(PR.spot(p.id, s.day))); }}>{p.name}</button>)}</div>}
      {tab === "pl" && !offline && <>{rows.length === 0 && <small style={{ color: "var(--mut)" }}>👤 Bu ürün için gerçek oyuncu ilanı yok.</small>}{rows.map((r) => <div key={r.id} className="lrow"><span className="sp">👤 <b>{r.seller}</b> · {r.qty} adet<br /><small style={{ color: "var(--mut)" }}>{tl(r.up)}/adet · NPC {tl(PR.spot(r.pid, s.day))}</small></span>
        {r.mine ? <button className="btn ghost" disabled={busy} onClick={() => call(`/v1/market/${r.id}/cancel`, {})}>İptal</button> : <><button className="btn gold" disabled={busy || !biz} onClick={() => call("/v1/market/buy", { listing_id: r.id, qty: Math.min(r.qty, Math.max(1, Math.floor(num(qty)))), biz_uid: biz })}>Al</button><button className="btn ghost" disabled={busy || !biz} onClick={() => call("/v1/market/offer", { listing_id: r.id, qty: Math.min(r.qty, Math.max(1, Math.floor(num(qty)))), unit_price: Math.round(r.up * 90) / 100, biz_uid: biz })}>%90 teklif</button></>}</div>)}</>}
      {tab === "sell" && !offline && <><small style={{ color: "var(--mut)" }}>Stok ilan süresince escrow'da tutulur. Komisyon %3–6 (yönetici ayarı). Fiyat, NPC fiyatının 0,5–2 katı bandında olmalı.</small>
        <div className="row"><button className="btn ghost" disabled={busy || !biz} onClick={() => call("/v1/market/list", { biz_uid: biz, pid, qty: Math.floor(num(qty)), unit_price: num(price), hours: 24 })}>Pazara koy (24 sa)</button><button className="btn gold" disabled={busy || !biz} onClick={() => call("/v1/auction", { biz_uid: biz, pid, qty: Math.floor(num(qty)), start_price: num(price) * Math.floor(num(qty)), minutes: Math.floor(num(minutes)) })}>Açık artırma</button></div></>}
      {tab === "auc" && !offline && rows.map((r) => <div key={r.id} className="lrow"><span className="sp"><b>{PR.PRODUCTS[r.pid]?.name}</b> ×{r.qty}{r.leading ? " · 🏆 sende" : ""}<br /><small style={{ color: "var(--mut)" }}>{r.current_bid ? tl(r.current_bid) : "başlangıç " + tl(r.start_price)} · bitiş {new Date(r.ends_at).toLocaleTimeString("tr-TR")}{r.ext ? ` (uzatma ${r.ext}/3)` : ""}</small></span>
        {r.mine ? <button className="btn ghost" disabled={busy} onClick={() => call(`/v1/auction/${r.id}/cancel`, {})}>İptal</button> : <button className="btn gold" disabled={busy || !biz} onClick={() => call(`/v1/auction/${r.id}/bid`, { amount: Math.ceil((r.current_bid ? r.current_bid * 1.02 : r.start_price) * 100) / 100, biz_uid: biz })}>Teklif ver</button>}</div>)}
      {tab === "ten" && !offline && <><small style={{ color: "var(--mut)" }}>Gerçek kurum/ihale değildir; oyun içi senaryo. Puan = 50×fiyat + 30×kalite + 20×teslim.</small>{rows.filter((r) => r.status === "acik").map((r) => <div key={r.id} className="lrow"><span className="sp"><b>{r.title}</b><br /><small style={{ color: "var(--mut)" }}>Sv {r.min_level}+ · {r.sector} · {r.min_staff}+ personel · bütçe {tl(r.budget)} · uygulama gideri %{(r.exec_pct * 100).toFixed(0)} · teminat %5 · {r.bids} teklif{r.mybid ? ` · teklifin ${tl(r.mybid.price)} (puan ${r.mybid.score})` : ""}</small></span>
        {!r.mybid && <button className="btn gold" disabled={busy || !biz} onClick={() => call(`/v1/tender/${r.id}/bid`, { biz_uid: biz, price: Math.round(r.budget * 0.85), delivery_days: Math.max(1, r.delivery_max - 1) })}>%85 teklif</button>}</div>)}</>}
      {tab !== "npc" && <div className="row" style={{ marginTop: 8 }}>
        <select className="txt" value={biz} onChange={(e) => setBiz(e.target.value)}>{s.businesses.map((b) => <option key={b.uid} value={b.uid}>{b.name}</option>)}</select>
        <input className="txt" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} aria-label="Adet" style={{ maxWidth: 80 }} />{tab === "sell" && <><input className="txt" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Fiyat" style={{ maxWidth: 90 }} /><input className="txt" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-label="Dakika" style={{ maxWidth: 70 }} /></>}</div>}
      <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
