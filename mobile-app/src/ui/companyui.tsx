import { useEffect, useState } from "react";
import { premiseOf, assetSrc, assetAlt } from "../engine/assets";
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

/** 20 aşama / Aşama 3: Kiralık işletmeler. Mekân satın alınmaz, kiralanır; teklifte depozito, ilk ay, kurulum ve ruhsat tek tek gösterilir. */
export function LeasePanel({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [d, setD] = useState<any>(null); const [f, setF] = useState({ sector: "cay", city: "34", tier: "1", zone: "standart" }); const [q, setQ] = useState<any>(null);
  const load = () => api<any>("/v1/lease").then(setD).catch(() => {}); useEffect(() => { if (online()) load(); }, []);
  const k = () => "ls-" + Math.random().toString(36).slice(2, 14);
  const quote = async () => { try { setQ(await api<any>(`/v1/lease/quote?sector=${f.sector}&city=${f.city}&tier=${f.tier}&zone=${f.zone}`)); } catch (e: any) { say(e.message); } };
  const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); say(ok); setQ(null); load(); } catch (e: any) { say(e.message); } };
  const fm = (n: number) => Number(n).toLocaleString("tr-TR") + " TL";
  if (!online() || !d) return null;
  return (<>
    {d.rows.map((r: any) => (<div className="card" key={r.id}><b>Kira #{r.id}</b> <small>· {r.sector} · mekân {r.tier} · {r.zone} · {r.status === "suspended" ? "ASKIDA (kira ödenmedi)" : "aktif"}</small>
      <div>Aylık kira {fm(r.rent)} · depozito {fm(r.deposit)} <small>(kira her 30 oyun günü = 15 gerçek saat)</small></div>
      {r.notice && <div style={{ color: "var(--warn, #e0a030)" }}>Zam bildirimi: {fm(r.notice.from)} → {fm(r.notice.to)} ({r.notice.why})</div>}
      {r.invoices.slice(0, 3).map((i: any) => <small key={i.month} style={{ display: "block" }}>Ay {i.month}: {fm(i.amount)} · {i.status === "open" ? "ÖDENMEDİ" : "ödendi"}</small>)}
      <button className="btn ghost" onClick={() => act(() => api(`/v1/lease/${r.id}/close`, "POST", { key: k() }), "Sözleşme kapatıldı, depozito iade edildi")}>Kapat (depozito iadesi)</button></div>))}
    <div className="card"><b>İşletme kirala</b>
      <input className="txt" placeholder="Sektör kodu (örn. cay, kafe)" value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })} />
      <input className="txt" inputMode="numeric" placeholder="İl plaka kodu" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
      <select value={f.tier} onChange={(e) => setF({ ...f, tier: e.target.value })}>{[1, 2, 3, 4, 5, 6, 7, 8].map((t) => <option key={t} value={t}>Mekân {t}</option>)}</select>
      {premiseOf(Number(f.tier)) && <img src={assetSrc(premiseOf(Number(f.tier))!)} alt={assetAlt(premiseOf(Number(f.tier))!)} loading="lazy" decoding="async" width={120} style={{ display: "block", maxWidth: "40%", height: "auto", margin: "6px 0" }} />}
      <select value={f.zone} onChange={(e) => setF({ ...f, zone: e.target.value })}>{["standart", "merkez", "avm", "sahil", "prestij", "kirsal"].map((z) => <option key={z} value={z}>{z}</option>)}</select>
      <button className="btn ghost" onClick={quote}>Teklif al</button>
      {q && <div>{q.reasons?.length ? q.reasons.map((x: string) => <div key={x} style={{ color: "crimson" }}>{x}</div>) : null}
        <div>Aylık kira {fm(q.rent)} · depozito {fm(q.deposit)} (iade edilir) · ilk ay {fm(q.firstMonth)} · kurulum {fm(q.fit)} · ruhsat {fm(q.licence)}</div><b>Toplam {fm(q.total)}</b>
        <button className="btn" disabled={!q.ok} onClick={() => act(() => api("/v1/lease/sign", "POST", { key: k(), sector: f.sector, city: Number(f.city), tier: Number(f.tier), zone: f.zone, accept_total: Math.round(q.total * 100) }), "Kira sözleşmesi imzalandı")}>Onayla ve imzala</button></div>}
      <small style={{ color: "var(--mut)" }}>Kiralık mekân sana ait olmaz ve mal varlığına eklenmez. Depozito kapatınca (ödenmemiş fatura düşülerek) tek sefer iade edilir. Kira ödenmezse 3 oyun günü sonra faaliyet askıya alınır; işletmen ve borcun silinmez.</small></div>
  </>);
}

/** 20 aşama / Aşama 5: kefil teklifleri. Kefile yalnız borçlu adı, kredi tutarı/vadesi, azami sorumluluk ve tahsil koşulu gösterilir; borçlunun bakiyesi gösterilmez. */
export function GuaranteePanel({ s, say }: { s: GameState; say: (m: string) => void }) {
  const [d, setD] = useState<any>(null); const [f, setF] = useState({ guarantor: "", amount: "5000", months: "12", escrow: "1000" });
  const load = () => api<any>("/v1/guarantee").then(setD).catch(() => {}); useEffect(() => { if (online()) load(); }, []);
  const k = () => "gr-" + Math.random().toString(36).slice(2, 14); const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); say(ok); load(); } catch (e: any) { say(e.message); } };
  const fm = (n: number) => Number(n).toLocaleString("tr-TR") + " TL";
  if (!online() || !d) return null; void s;
  return (<>
    {d.rows.map((r: any) => (<div className="card" key={r.id}><b>{r.role === "guarantor" ? `${r.borrower} için kefillik` : "Kefil teklifin"}</b> <small>· {r.status}</small>
      <div>Kredi {fm(r.principal)} · {r.months} ay · taksit {fm(r.installment)} · azami sorumluluk {fm(r.max_liability)}</div><small style={{ display: "block" }}>{r.condition}</small>
      {r.paid > 0 && <small>Ödenen {fm(r.paid)} · kalan rücu alacağı {fm(r.recourse_left)}</small>}
      {r.status === "pending" && r.role === "guarantor" && <><button className="btn" onClick={() => act(() => api(`/v1/guarantee/${r.id}/accept`, "POST", { key: k() }), "Kefil oldun; escrow bloke edildi")}>Kabul et ve escrow'u bloke et</button><button className="btn ghost" onClick={() => act(() => api(`/v1/guarantee/${r.id}/decline`, "POST"), "Reddedildi")}>Reddet</button></>}
      {r.status === "pending" && r.role === "borrower" && <button className="btn ghost" onClick={() => act(() => api(`/v1/guarantee/${r.id}/cancel`, "POST"), "Teklif iptal edildi")}>Teklifi iptal et</button>}</div>))}
    <div className="card"><b>Kefilli kredi teklifi</b>
      <input className="txt" placeholder="Kefilin kullanıcı adı (arkadaş/klan üyesi)" value={f.guarantor} onChange={(e) => setF({ ...f, guarantor: e.target.value })} />
      <input className="txt" inputMode="numeric" placeholder="Kredi tutarı" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      <input className="txt" inputMode="numeric" placeholder="Vade (ay)" value={f.months} onChange={(e) => setF({ ...f, months: e.target.value })} />
      <input className="txt" inputMode="numeric" placeholder={`Kefil escrow (anaparanın %${d.limits.escrowMin * 100}–%${d.limits.escrowMax * 100}'i)`} value={f.escrow} onChange={(e) => setF({ ...f, escrow: e.target.value })} />
      <button className="btn" disabled={!f.guarantor} onClick={() => act(() => api("/v1/guarantee/offer", "POST", { guarantor: f.guarantor, type: "isletme", amount: Number(f.amount), months: Number(f.months), escrow: Number(f.escrow) }), "Teklif gönderildi (48 saat geçerli)")}>Teklif gönder</button>
      <small style={{ color: "var(--mut)" }}>Kefil kabul etmeden hiçbir şey bloke edilmez. Kredi kefil kabul edince açılır ve tutar kilitli proje fonuna girer (kurulum, ekipman, stok, personel, kira için). Kefil, kredi bitene dek tek taraflı çıkamaz.</small></div>
  </>);
}
