import { useEffect, useState } from "react";
import { api, online } from "../net";
import type { GameState } from "../engine/types";

/** Ortak şirket: işletmenin net kârından ortaklara sabit pay. Giriş bedeli iade edilmez; kurucu her zaman çoğunlukta (ortaklar toplam ≤%49). */
export function CompanyPanel({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [rows, setRows] = useState<any[]>([]); const [f, setF] = useState({ name: "", biz: "", to: "", pct: "10", buy: "0" });
  const load = () => api<{ rows: any[] }>("/v1/company").then((r) => setRows(r.rows)).catch(() => {}); useEffect(() => { if (online()) load(); }, []);
  if (!online()) return <div className="card"><small>Ortak şirket için sunucu bağlantısı gerekir.</small></div>;
  const act = async (fn: () => Promise<any>, ok: string) => { try { const r = await fn(); say(r?.collected ? `${ok}: ${r.collected} TL` : ok); load(); } catch (e: any) { say(e.message); } };
  const by = new Map<string, any[]>(); rows.forEach((r) => by.set(r.id, [...(by.get(r.id) ?? []), r]));
  return (<>
    {[...by.values()].map((g) => { const c = g[0]; const me = g.find((x) => x.pstatus && !c.mine_owner); return (
      <div className="card" key={c.id}><b>{c.name}</b> <small>· {c.status} · kurucu {c.owner}</small>
        {g.map((x) => <div key={x.user_id}><small>{x.partner}: %{x.share_bp / 100} · giriş {Number(x.buy_in).toLocaleString("tr-TR")} TL · {x.pstatus}</small></div>)}
        {c.mine_owner && c.status === "active" && <button className="btn ghost" onClick={() => act(() => api(`/v1/company/${c.id}/dissolve`, "POST"), "Ortaklık feshedildi")}>Feshet</button>}
        {!c.mine_owner && me?.pstatus === "invited" && <><button className="btn" onClick={() => act(() => api(`/v1/company/${c.id}/accept`, "POST"), "Ortak oldun")}>Kabul et ({Number(me.buy_in).toLocaleString("tr-TR")} TL öder)</button> <button className="btn ghost" onClick={() => act(() => api(`/v1/company/${c.id}/decline`, "POST"), "Reddedildi")}>Reddet</button></>}
        {!c.mine_owner && me?.pstatus === "active" && <><button className="btn" onClick={() => act(() => api(`/v1/company/${c.id}/collect`, "POST"), "Payını tahsil ettin")}>Payımı tahsil et</button> <button className="btn ghost" onClick={() => act(() => api(`/v1/company/${c.id}/leave`, "POST"), "Ayrıldın")}>Ayrıl</button></>}
      </div>); })}
    <div className="card"><b>Ortaklık kur</b>
      <select value={f.biz} onChange={(e) => setF({ ...f, biz: e.target.value })}><option value="">İşletme seç</option>{s.businesses.filter((b) => !b.co && !b.fr && !b.hold && !b.brand).map((b) => <option key={b.uid} value={b.uid}>{b.name}</option>)}</select>
      <input className="txt" placeholder="Ortaklık adı" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><input className="txt" placeholder="Ortağın kullanıcı adı" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
      <div className="row"><input className="txt" inputMode="numeric" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} /><small>% net kâr payı (1–49)</small><input className="txt" inputMode="numeric" value={f.buy} onChange={(e) => setF({ ...f, buy: e.target.value })} /><small>TL giriş bedeli</small></div>
      <button className="btn" disabled={!f.biz || f.name.length < 3 || !f.to} onClick={() => act(() => api("/v1/company/create", "POST", { name: f.name, biz_uid: f.biz, partners: [{ to: f.to, pct: Number(f.pct), buy_in: Number(f.buy) }] }), "Davet gönderildi")}>Davet gönder</button>
      <small style={{ color: "var(--mut)" }}>Ortak, giriş bedelini sana öder ve işletmenin net kârından sabit pay alır. Ortaklar toplamı %49'u geçemez; işletme ortaklıkken satılamaz; ayrılan ortağa giriş bedeli iade edilmez.</small></div>
  </>);
}

/** Oyuncu–oyuncu tedarik sözleşmesi: alıcı bedeli peşin emanete koyar, satıcı %10 teminat yatırır, teslimat parça parça. */
export function PContractPanel({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [d, setD] = useState<any>(null); const [f, setF] = useState({ to: "", pid: "flour", qty: "10", price: "15", hours: "24", biz: "" }); const [dq, setDq] = useState<Record<string, string>>({});
  const load = () => api<any>("/v1/pcontract").then(setD).catch(() => {}); useEffect(() => { if (online()) load(); }, []);
  const k = () => "pc-" + Math.random().toString(36).slice(2, 14); const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); say(ok); load(); } catch (e: any) { say(e.message); } };
  if (!online() || !d) return null;
  return (<>
    {d.rows.map((c: any) => (<div className="card" key={c.id}><b>{c.pid}</b> <small>· {c.delivered}/{c.qty} · {Number(c.unit_price).toLocaleString("tr-TR")} TL · {c.status} · {c.mine_buyer ? `satıcı ${c.seller}` : `alıcı ${c.buyer}`}</small>
      {c.status === "teklif" && !c.mine_buyer && <><button className="btn" onClick={() => act(() => api(`/v1/pcontract/${c.id}/accept`, "POST"), "Kabul edildi (teminat yatırıldı)")}>Kabul (teminat %{d.collateral_pct * 100})</button> <button className="btn ghost" onClick={() => act(() => api(`/v1/pcontract/${c.id}/decline`, "POST"), "Reddedildi")}>Reddet</button></>}
      {c.status === "teklif" && c.mine_buyer && <button className="btn ghost" onClick={() => act(() => api(`/v1/pcontract/${c.id}/decline`, "POST"), "İptal edildi, emanet iade")}>İptal</button>}
      {c.status === "aktif" && !c.mine_buyer && <div className="row"><input className="txt" inputMode="numeric" placeholder="adet" value={dq[c.id] ?? ""} onChange={(e) => setDq({ ...dq, [c.id]: e.target.value })} /><button className="btn" disabled={!s.businesses[0]} onClick={() => act(() => api(`/v1/pcontract/${c.id}/deliver`, "POST", { key: k(), qty: Number(dq[c.id] || 0), biz_uid: s.businesses[0].uid }), "Teslim edildi")}>Teslim et (ilk işletmenden)</button></div>}
    </div>))}
    <div className="card"><b>Tedarik sözleşmesi öner</b>
      <input className="txt" placeholder="Tedarikçi kullanıcı adı" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /><input className="txt" placeholder="Ürün kodu (ör. flour)" value={f.pid} onChange={(e) => setF({ ...f, pid: e.target.value })} />
      <div className="row"><input className="txt" inputMode="numeric" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /><small>adet</small><input className="txt" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /><small>TL/adet</small><input className="txt" inputMode="numeric" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /><small>saat</small></div>
      <select value={f.biz} onChange={(e) => setF({ ...f, biz: e.target.value })}><option value="">Teslim alacak işletme</option>{s.businesses.map((b) => <option key={b.uid} value={b.uid}>{b.name}</option>)}</select>
      <button className="btn" disabled={!f.biz || !f.to} onClick={() => act(() => api("/v1/pcontract/offer", "POST", { key: k(), to: f.to, pid: f.pid, qty: Number(f.qty), unit_price: Number(f.price), hours: Number(f.hours), buyer_biz: f.biz }), "Teklif gönderildi (bedel emanete alındı)")}>Teklif gönder</button>
      <small style={{ color: "var(--mut)" }}>Toplam bedel peşin emanete alınır. Süre dolarsa eksik teslim oranında satıcının teminatı sana geçer. Her ödemeden pazar komisyonu (%{Math.round((d.fee_pct ?? 0) * 100)}) kesilir. Fiyat pazar bandı içinde olmalı.</small></div>
  </>);
}

/** Oyuncular arası işletme satışı: ilanla birlikte işletme emanete alınır (satılana dek gelir üretmez). */
export function BizSalePanel({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [d, setD] = useState<any>(null); const [f, setF] = useState({ biz: "", price: "" });
  const load = () => api<any>("/v1/bizsale").then(setD).catch(() => {}); useEffect(() => { if (online()) load(); }, []);
  const k = () => "bs-" + Math.random().toString(36).slice(2, 14); const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); say(ok); load(); } catch (e: any) { say(e.message); } };
  if (!online() || !d) return null; const sel = s.businesses.find((b) => b.uid === f.biz);
  return (<>
    {d.rows.map((r: any) => (<div className="card" key={r.id}><b>{r.name}</b> <small>· {r.sector} · Sv {r.level} · {r.stars}★ · {r.staff} personel · {Number(r.price).toLocaleString("tr-TR")} TL · {r.status} · {r.mine ? "senin ilanın" : `satıcı ${r.seller}`}</small>
      {r.status === "acik" && !r.mine && <button className="btn" onClick={() => act(() => api(`/v1/bizsale/${r.id}/buy`, "POST", { key: k() }), "İşletme satın alındı")}>Satın al</button>}
      {r.status === "acik" && r.mine && <button className="btn ghost" onClick={() => act(() => api(`/v1/bizsale/${r.id}/cancel`, "POST"), "İlan iptal, işletme geri geldi")}>İlanı kaldır</button>}</div>))}
    <div className="card"><b>İşletme sat</b>
      <select value={f.biz} onChange={(e) => setF({ ...f, biz: e.target.value })}><option value="">İşletme seç</option>{s.businesses.filter((b) => !b.co && !b.fr && !b.hold && !b.brand).map((b) => <option key={b.uid} value={b.uid}>{b.name}</option>)}</select>
      <input className="txt" inputMode="numeric" placeholder={sel ? `Fiyat (değerin %60–160'ı: ${Math.round(sel.invested * 0.85 * 0.6)} – ${Math.round(sel.invested * 0.85 * 1.6)} TL)` : "Fiyat"} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
      <button className="btn" disabled={!f.biz || !f.price} onClick={() => act(() => api("/v1/bizsale/list", "POST", { key: k(), biz_uid: f.biz, price: Number(f.price), hours: 48 }), "İlan açıldı (işletme emanette)")}>İlana koy (48 saat)</button>
      <small style={{ color: "var(--mut)" }}>İlandaki işletme gelir üretmez ve bakım yapılamaz. %{Math.round((d.fee_pct ?? 0) * 100)} komisyon yok edilir. Alıcı seviye ve işletme sınırını sağlamalı. Süre dolarsa işletme sana döner.</small></div>
  </>);
}

/** Halka arz (kurgusal, yalnız oyun parası): arzdaki şirketlerden %1'lik lot al, kendi işletmeni arza aç, ikincil devirde pay sat/al. */
export function IpoPanel({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [d, setD] = useState<any>(null); const [f, setF] = useState({ biz: "", name: "", pct: "20", price: "" });
  const load = () => api<any>("/v1/company/stakes").then(setD).catch(() => {}); useEffect(() => { if (online()) load(); }, []);
  const k = () => "ipo-" + Math.random().toString(36).slice(2, 14); const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); say(ok); load(); } catch (e: any) { say(e.message); } };
  if (!online() || !d) return null; const sel = s.businesses.find((b) => b.uid === f.biz);
  return (<>
    {d.ipos.map((c: any) => (<div className="card" key={c.id}><b>{c.name}</b> <small>· kurucu {c.owner} · arzda %{c.ipo_left_bp / 100} · %1 = {Number(c.ipo_price_pct).toLocaleString("tr-TR")} TL</small>
      <button className="btn" onClick={() => act(() => api(`/v1/company/${c.id}/ipo-buy`, "POST", { pct: 1, key: k() }), "%1 pay alındı")}>%1 al</button></div>))}
    {d.rows.map((r: any) => (<div className="card" key={"s" + r.id}><b>{r.name}</b> <small>· ikincil pay %{r.bp / 100} · {Number(r.price).toLocaleString("tr-TR")} TL · satıcı {r.seller}</small>
      <button className="btn" onClick={() => act(() => api(`/v1/company/stake/${r.id}/buy`, "POST"), "Pay satın alındı")}>Satın al</button>
      <button className="btn ghost" onClick={() => act(() => api(`/v1/company/stake/${r.id}/cancel`, "POST"), "Satış iptal")}>Kendi ilanımsa kaldır</button></div>))}
    <div className="card"><b>Halka arz aç</b>
      <select value={f.biz} onChange={(e) => setF({ ...f, biz: e.target.value })}><option value="">İşletme seç</option>{s.businesses.filter((b) => !b.co && !b.fr && !b.hold && !b.brand).map((b) => <option key={b.uid} value={b.uid}>{b.name}</option>)}</select>
      <input className="txt" placeholder="Şirket adı (3–40)" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input className="txt" inputMode="numeric" placeholder="Satılacak pay % (1–49)" value={f.pct} onChange={(e) => setF({ ...f, pct: e.target.value })} />
      <input className="txt" inputMode="numeric" placeholder={sel ? `%1 fiyatı (değerin %1'i ±: ${Math.round(sel.invested * 0.85 * 0.006)} – ${Math.round(sel.invested * 0.85 * 0.016)} TL)` : "%1 fiyatı"} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
      <button className="btn" disabled={!f.biz || !f.name || !f.price} onClick={() => act(() => api("/v1/company/ipo", "POST", { name: f.name, biz_uid: f.biz, pct: Number(f.pct), price_per_pct: Number(f.price), hours: 48 }), "Halka arz açıldı (48 saat)")}>Arzı aç</button>
      <small style={{ color: "var(--mut)" }}>Oyun parasıyla, gerçek yatırım değildir. Kişi başı en fazla %10, en çok 20 pay sahibi. %{Math.round((d.fee_pct ?? 0) * 100)} komisyon yok edilir. Pay sahipleri ortak şirket kârından payı oranında temettü alır.</small></div>
  </>);
}
