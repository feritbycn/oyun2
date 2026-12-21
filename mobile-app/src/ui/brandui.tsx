import { useEffect, useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as B from "../engine/brand";
import { remote } from "../engine/remote";
import { api } from "../net";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";
import { BayiTab } from "./bayi_ui";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
type Ctr = { id: string; brand_code: string; fee: string; pct: number; term_days: number; status: string; mine_owner: boolean; owner: string; franchisee: string; collected: string; biz_uid: string | null };
const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Marka · Holding · Franchise. Franchise yalnız sunucu bağlıyken çalışır (başka oyuncuyla sözleşme); çevrimdışıyken gizlenir. */
export function BrandSheet({ s, close, act, say }: { s: GameState; close: () => void; act: Act; say: (t: string, e?: boolean) => void }) {
  const [tab, setTab] = useState<"brand" | "hold" | "fr" | "bayi">("brand");
  const [name, setName] = useState(""), [color, setColor] = useState<string>(B.BRAND_COLORS[0]), [logo, setLogo] = useState<string>(B.BRAND_LOGOS[0]), [amt, setAmt] = useState("100000");
  const [hname, setHname] = useState("");
  const [list, setList] = useState<Ctr[]>([]), [busy, setBusy] = useState(false);
  const [to, setTo] = useState(""), [fee, setFee] = useState("0"), [pct, setPct] = useState("5"), [term, setTerm] = useState("30");
  const load = () => { if (remote.on) api<{ rows: Ctr[] }>("/v1/franchise").then((r) => setList(r.rows)).catch(() => {}); };
  useEffect(() => { if (tab === "fr") load(); }, [tab]); // eslint-disable-line
  const call = async (path: string, body?: unknown) => { setBusy(true); try { const r: any = await api(path, "POST", body ?? {}); say(r.collected ? `Tahsil: ${tl(Number(r.collected))}` : "Tamam"); load(); } catch (e: any) { say(e.message, true); } setBusy(false); };
  const rep = B.chainReport(s), hr = B.holdingReport(s), hchk = B.holdingCheck(s);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Marka & Holding" sub="Sanal oyun parası" close={close} />
      <div className="seg small">{([["brand", "Marka"], ["hold", "Holding"], ["fr", "Franchise"], ["bayi", "Bayilik"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "bayi" && <BayiTab s={s} act={act} />}
      {tab === "brand" && (s.brand ? <>
        <div className="card" style={{ borderLeft: `6px solid ${s.brand.color}` }}><b style={{ fontSize: 20 }}>{s.brand.logo} {s.brand.name}</b><br /><small>Kod: {s.brand.code} · kuruluş gün {s.brand.since + 1}</small></div>
        <div className="kv"><span>Bağlı şube</span><span>{rep.rows.length}</span><span>Günlük ciro / net</span><span>{tl(rep.gross)} / {tl(rep.net)}</span><span>Gelir bonusu</span><span>+%{(B.brandBonus(s) * 100).toFixed(1)} (üst sınır %{(B.BRAND.maxBonus + B.BRAND.adMax) * 100})</span><span>Reklam puanı</span><span>{tl(s.brand.ad)} (günlük %3 söner)</span><span>Marka değeri (bilgi)</span><span>{tl(B.brandValue(s))} · net servete eklenmez</span></div>
        <small style={{ color: "var(--mut)" }}>Bonus için şubenin memnuniyeti ≥ %{B.BRAND.qualitySat} ve kadrosu tam olmalı.</small>
        <h3>Şubeler</h3>
        {s.businesses.map((b) => <div key={b.uid} className="lrow"><span className="sp"><b>{b.brand ? s.brand!.logo : "▫️"} {b.name}</b></span><button className="btn ghost" disabled={!!b.fr} onClick={(e) => act(C.linkBranch(s, b.uid, !b.brand), e)}>{b.brand ? "Ayır" : "Bağla"}</button></div>)}
        <div className="row" style={{ marginTop: 8 }}><input className="txt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /><button className="btn gold" onClick={(e) => act(C.brandAd(s, num(amt)), e)}>Reklam bütçesi</button></div>
      </> : <>
        <h3>Marka kur</h3><small style={{ color: "var(--mut)" }}>Seviye {B.BRAND.minLevel}+ · {tl(B.BRAND.cost)} · ad {B.BRAND.minLen}–{B.BRAND.maxLen} karakter, benzersiz. Logo hazır kütüphaneden seçilir (dosya yükleme yok).</small>
        <input className="txt" placeholder="Marka adı" maxLength={B.BRAND.maxLen} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="chips" style={{ margin: "6px 0" }}>{B.BRAND_LOGOS.map((l) => <button key={l} className={"pillbtn" + (logo === l ? " on" : "")} onClick={() => setLogo(l)}>{l}</button>)}</div>
        <div className="chips" style={{ margin: "6px 0" }}>{B.BRAND_COLORS.map((c) => <button key={c} aria-label={c} className={"pillbtn" + (color === c ? " on" : "")} style={{ background: c, minWidth: 34, border: color === c ? "2px solid #fff" : undefined }} onClick={() => setColor(c)}>{color === c ? "✓" : "\u00a0"}</button>)}</div>
        <small style={{ color: B.nameProblem(name) ? "var(--mut)" : "var(--ok,#3c9)" }}>{name ? B.nameProblem(name) ?? `Kod: ${B.codeOf(name)}` : ""}</small>
        <button className="btn gold full" disabled={!!B.nameProblem(name)} onClick={(e) => act(C.createBrand(s, name, color, logo), e)}>Markayı kur · {tl(B.BRAND.cost)}</button>
      </>)}
      {tab === "hold" && (s.holding ? <>
        <div className="card"><b style={{ fontSize: 18 }}>🏛 {s.holding.name}</b><br /><small>CEO: {s.holding.ceo ? "atanmış (+%3 iştirak geliri)" : "yok"}</small></div>
        <div className="kv"><span>Holding kasası</span><span>{tl(s.holding.cash)}</span><span>İştirak sayısı</span><span>{hr.subs}</span><span>İştirak ciro/net (gün)</span><span>{tl(hr.gross)} / {tl(hr.net)}</span><span>İştirak varlığı</span><span>{tl(hr.assets)}</span></div>
        <small style={{ color: "var(--mut)" }}>İştirak olan şubenin net kazancı kişisel kasaya değil holding kasasına yazılır. Net servette holding kasası bir kez sayılır.</small>
        <div className="row" style={{ marginTop: 6 }}><input className="txt" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} /><button className="btn ghost" onClick={(e) => act(C.holdTransfer(s, "in", num(amt)), e)}>→ Holding</button><button className="btn ghost" onClick={(e) => act(C.holdTransfer(s, "out", num(amt)), e)}>→ Kişisel</button></div>
        <small style={{ color: "var(--mut)" }}>Holding'den çekim: tek seferde kasanın %25'i, günde en çok bir kez.</small>
        {!s.holding.ceo && <button className="btn gold full" onClick={(e) => act(C.hireCeo(s), e)}>CEO ata · {tl(B.HOLDING.ceoFee)} (holding kasasından)</button>}
        <h3>Şubeler</h3>{s.businesses.map((b) => <div key={b.uid} className="lrow"><span className="sp"><b>{b.hold ? "🏛" : "▫️"} {b.name}</b></span><button className="btn ghost" disabled={!!b.fr} onClick={(e) => act(C.holdAssign(s, b.uid, !b.hold), e)}>{b.hold ? "Çıkar" : "İştirak yap"}</button></div>)}
        <h3>Son hareketler</h3>{(s.hlog ?? []).slice(-6).reverse().map((x, i) => <div key={i} className="lrow"><span className="sp">Gün {x.day + 1} · {x.kind}</span><b>{tl(x.amount)}</b></div>)}
      </> : <>
        <h3>Holding kur</h3>
        <div className="kv"><span>Şartlar</span><span>Sv {B.HOLDING.minLevel}+ · {B.HOLDING.minBiz}+ işletme · {B.HOLDING.minSectors}+ sektör · {tl(B.HOLDING.minCash)} nakit</span><span>Kuruluş bedeli</span><span>{tl(B.HOLDING.fee)}</span></div>
        {hchk.length > 0 && <div className="warn">🔒 {hchk.join(" · ")}</div>}
        <input className="txt" placeholder="Holding adı" maxLength={B.BRAND.maxLen} value={hname} onChange={(e) => setHname(e.target.value)} />
        <button className="btn gold full" disabled={hchk.length > 0 || !!B.nameProblem(hname)} onClick={(e) => act(C.createHolding(s, hname), e)}>Holdingi kur</button>
      </>)}
      {tab === "fr" && (!remote.on ? <div className="warn">Franchise başka oyuncuyla sözleşmedir; sunucu bağlantısı gerekir. Şu an çevrimdışı/demo moddasın.</div> : <>
        {s.brand ? <><h3>Franchise teklifi ver</h3>
          <input className="txt" placeholder="Oyuncu kullanıcı adı" value={to} onChange={(e) => setTo(e.target.value)} />
          <div className="row"><label>Giriş ücreti<input className="txt" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} /></label><label>Komisyon %<input className="txt" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} /></label><label>Gün<input className="txt" inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value)} /></label></div>
          <small style={{ color: "var(--mut)" }}>Komisyon yalnız net kârdan (en çok %10). Ücret alanın net servetinin %10'unu aşamaz. Başka hiçbir varlığa el konulmaz.</small>
          <button className="btn gold full" disabled={busy || !to} onClick={() => call("/v1/franchise/offer", { to, fee: num(fee), pct: Math.min(10, num(pct)) / 100, term_days: Math.min(90, Math.max(7, num(term))) })}>Teklif gönder</button></> : <small style={{ color: "var(--mut)" }}>Teklif vermek için önce marka kur.</small>}
        <h3>Sözleşmelerim</h3>{list.length === 0 && <small style={{ color: "var(--mut)" }}>Sözleşme yok.</small>}
        {list.map((c) => <div key={c.id} className="lrow"><span className="sp"><b>{c.brand_code}</b> · {c.mine_owner ? `→ ${c.franchisee}` : `← ${c.owner}`}<br /><small style={{ color: "var(--mut)" }}>{c.status} · ücret {tl(Number(c.fee))} · komisyon %{(c.pct * 100).toFixed(0)} · {c.term_days} gün{c.mine_owner && c.status === "aktif" ? ` · tahsil edilen ${tl(Number(c.collected))}` : ""}</small></span>
          {c.status === "teklif" && !c.mine_owner && s.businesses.filter((b) => !b.fr && !b.brand && !b.hold).slice(0, 1).map((b) => <button key={b.uid} className="btn gold" disabled={busy} onClick={() => call(`/v1/franchise/${c.id}/accept`, { biz_uid: b.uid })}>Kabul ({b.name})</button>)}
          {c.status === "aktif" && c.mine_owner && <button className="btn gold" disabled={busy} onClick={() => call(`/v1/franchise/${c.id}/collect`)}>Tahsil et</button>}
          {(c.status === "teklif" || c.status === "aktif") && <button className="btn ghost" disabled={busy} onClick={() => call(`/v1/franchise/${c.id}/cancel`)}>{c.status === "teklif" && !c.mine_owner ? "Reddet" : "İptal"}</button>}</div>)}
      </>)}
      <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
