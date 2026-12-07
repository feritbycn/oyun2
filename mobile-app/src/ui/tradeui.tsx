import { useState } from "react";
import * as E from "../engine/economy";
import { tl } from "../engine/format";
import * as T from "../engine/trade";
import type { GameState } from "../engine/types";
import { SheetHead } from "./hire";

type Act = (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean;
const Arrow = ({ v }: { v: number }) => <span className={v >= 0 ? "pos" : "neg"}>{v >= 0 ? "▲" : "▼"}</span>;

export function TradeSheet({ s, uid, close, act }: { s: GameState; uid: string; close: () => void; act: Act }) {
  const b = s.businesses.find((x) => x.uid === uid); const [tab, setTab] = useState<"buy" | "stock" | "online">("buy"), [qty, setQty] = useState(10), [ratio, setRatio] = useState(1.05);
  if (!b || !T.hasTrade(b.type)) return null;
  const items = T.ITEMS[b.type], cap = T.stockCap(b), cnt = T.stockCount(b), pool = T.poolOf(s, b), [bi, bo] = T.tradeBudget(s, b);
  const Qty = <div className="chips">{[1, 10, 50, 100].map((q) => <button key={q} className={"btn " + (q === qty ? "gold" : "ghost")} onClick={() => setQty(q)}>{q}</button>)}</div>;
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title={b.name} sub="Ticaret · stok" close={close} />
      <div className="kv2"><div><small>Depo</small><b>{cnt} / {cap}</b></div><div><small>Bugünkü alıcı bütçesi</small><b>{tl(pool)}</b></div></div>
      <div className="seg small" style={{ marginTop: 8 }}>{([["buy", "Toptan al"], ["stock", "Stok · hemen sat"], ["online", "Online pazar"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab !== "online" && Qty}
      {tab === "buy" && items.map((it) => { const m = T.marketPrice(it, s.day), w = T.wholesalePrice(it, s.day); return (
        <div className="cand" key={it.id}><div className="sp"><b>{it.name}</b> <small style={{ color: "var(--mut)" }}>{it.sub}</small><br /><small>Piyasa {tl(m)} <Arrow v={T.trend(it, s.day)} /> · Toptan <b>{tl(w)}</b> · Stokta {b.stock?.[it.id]?.n ?? 0}</small></div>
          <button className="btn gold" disabled={s.money < w * qty || cnt + qty > cap} onClick={(e) => act(T.buyStock(s, uid, it.id, qty), e)}>Al ×{qty}</button></div>); })}
      {tab === "stock" && <>
        <small style={{ color: "var(--mut)" }}>Piyasa değerine satarsan alıcı bütçesi yettiği kadar satılır; %5 üstü teklifte bütçenin yalnız %60'ı geçerlidir. Aşağıda {tl(bi)}/gün bütçe dolar (1,5 güne kadar birikir).</small>
        {Object.keys(b.stock ?? {}).length === 0 && <div className="note">Stokun boş. "Toptan al" sekmesinden ürün al.</div>}
        {items.filter((it) => b.stock?.[it.id]).map((it) => { const st = b.stock![it.id], m = T.marketPrice(it, s.day); return (
          <div className="card" key={it.id}><div className="row"><b className="sp">{it.name}</b><span>{st.n} adet</span></div>
            <small>Ortalama maliyet {tl(st.cost)} · Piyasa {tl(m)} <Arrow v={m - st.cost} /> {tl(m - st.cost)}/adet</small>
            <div className="row" style={{ marginTop: 6 }}>
              <button className="btn sp" onClick={(e) => act(T.instantSell(s, uid, it.id, Math.min(qty, st.n), false), e)}>Sat ×{Math.min(qty, st.n)} · {tl(m)}</button>
              <button className="btn ghost sp" onClick={(e) => act(T.instantSell(s, uid, it.id, Math.min(qty, st.n), true), e)}>Teklif +%5 · {tl(Math.round(m * 1.05))}</button></div></div>); })}
      </>}
      {tab === "online" && <>
        <small style={{ color: "var(--mut)" }}>Online pazarda ürünler zamanla satılır (uygulama kapalıyken de). Fiyat yükseldikçe satış yavaşlar; %{Math.round(T.COMMISSION * 100)} komisyon kesilir. Günlük online alıcı bütçesi ≈ {tl(bo)}.</small>
        <h2>İlan fiyatı (piyasanın %{Math.round(ratio * 100)}'i)</h2>
        <div className="chips">{[0.9, 1, 1.05, 1.1, 1.15].map((r) => <button key={r} className={"btn " + (r === ratio ? "gold" : "ghost")} onClick={() => setRatio(r)}>%{Math.round(r * 100)}</button>)}</div>
        <h2>Adet</h2>{Qty}
        {items.filter((it) => b.stock?.[it.id]).map((it) => (
          <div className="cand" key={it.id}><div className="sp"><b>{it.name}</b><br /><small>Stok {b.stock![it.id].n} · ilan {tl(Math.round(T.marketPrice(it, s.day) * ratio))}</small></div>
            <button className="btn gold" onClick={(e) => act(T.listOnline(s, uid, it.id, Math.min(qty, b.stock![it.id].n), ratio), e)}>İlana koy ×{Math.min(qty, b.stock![it.id].n)}</button></div>))}
        <h2>Aktif ilanlar</h2>
        {(b.lst ?? []).length === 0 && <div className="note">İlan yok.</div>}
        {(b.lst ?? []).map((l) => { const it = items.find((x) => x.id === l.item)!; return (
          <div className="cand" key={l.id}><div className="sp"><b>{it.name}</b><br /><small>Kalan {l.qty} · satılan {l.sold} · {tl(T.listingPrice(b, l, s.day))}</small></div>
            <button className="btn ghost" onClick={(e) => act(T.cancelListing(s, uid, l.id), e)}>Kaldır</button></div>); })}
      </>}
      <div style={{ height: 8 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
