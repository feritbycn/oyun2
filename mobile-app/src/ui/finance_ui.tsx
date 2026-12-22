import { useState } from "react";
import type { GameState } from "../engine/types";
import * as F from "../engine/finance";
import * as ES from "../engine/estate";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";

const PER: [F.Period, string][] = [["gun", "Günlük"], ["ay", "Aylık (30 gün)"], ["yil", "Yıllık (360 gün)"]];
const ST_COLOR: Record<string, string> = { ödendi: "var(--green)", bekliyor: "var(--gold)", gecikti: "var(--red)" };

/** Aşama 6/10: Finans Merkezim. Yalnız oyunda kayıtlı hareketler gösterilir; kayıt olmayan kalem yoktur. */
export function FinanceSheet({ s, close, goEstate, goBank }: { s: GameState; close: () => void; goEstate: () => void; goBank: () => void }) {
  const [p, setP] = useState<F.Period>("ay"), [cat, setCat] = useState(""), [open, setOpen] = useState<string | null>(null), [view, setView] = useState<"ozet" | "islem" | "takvim">("ozet"), [more, setMore] = useState(30);
  const sum = F.summary(s, p), day = Math.floor(s.day), all = F.rows(s), cal = F.pending(s, 120).filter((x) => x.st !== "gecikti"), late = F.pending(s, 0).filter((x) => x.st === "gecikti");
  const list = all.filter((r) => !cat || r.cat === cat), max = Math.max(1, ...Object.values(sum.income), ...Object.values(sum.expense));
  const bar = (m: Record<string, number>, color: string) => Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} style={{ marginTop: 6 }}><div className="row" style={{ justifyContent: "space-between" }}><small>{F.CAT_LABEL[k] ?? k}</small><b style={{ fontSize: 13 }}>{tl(v)}</b></div><div className="bar"><i style={{ width: `${Math.max(2, (v / max) * 100)}%`, background: color }} /></div></div>);
  const rowCard = (r: F.FinRow) => <button key={r.no} className="card" style={{ width: "100%", textAlign: "left", color: "inherit" }} onClick={() => setOpen(open === r.no ? null : r.no)}>
    <div className="row" style={{ justifyContent: "space-between", gap: 8 }}><b style={{ fontSize: 13.5 }}>{F.CAT_LABEL[r.cat] ?? r.cat}</b><b className={r.type === "gelir" ? "pos" : "neg"}>{r.type === "gelir" ? "+" : "−"}{tl(r.amount)}</b></div>
    <small style={{ color: "var(--mut)" }}>{r.label}</small><br /><small>Gün {r.day + 1} · <span style={{ color: ST_COLOR[r.st] }}>{r.st}</span></small>
    {open === r.no && <div className="gd" style={{ marginTop: 6 }}><div>İşlem no: <b>{r.no}</b><br />İlgili varlık/işletme: {r.asset ?? "—"}<br />Tarih: oyun günü {r.day + 1} ({r.no.startsWith("IS-") ? "gün toplamı; saat bilgisi tutulmaz" : "ödeme anındaki oyun günü"})<br />Önceki bakiye: {r.before !== undefined ? tl(r.before) : "kayıtlı değil"} · Sonraki bakiye: {r.after !== undefined ? tl(r.after) : "kayıtlı değil"}</div></div>}</button>;
  return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
    <SheetHead title="Finans Merkezim" sub={`Serbest nakit ${tl(ES.spendable(s))} · borç ${tl(ES.est(s).arrears)}`} close={close} />
    <div className="chips">{([["ozet", "Özet"], ["islem", "İşlemler"], ["takvim", "Ödeme takvimi"]] as const).map(([k, l]) => <button key={k} className={"btn ghost" + (view === k ? " on" : "")} onClick={() => setView(k)}>{l}</button>)}</div>
    {late.length > 0 && <div className="warn">⚠ Gecikmiş ödeme: {tl(ES.est(s).arrears)} <button className="btn small" onClick={goEstate}>Evler ve araçlar'da öde</button></div>}
    {view === "ozet" && <>
      <div className="chips" style={{ marginTop: 6 }}>{PER.map(([k, l]) => <button key={k} className={"btn ghost small" + (p === k ? " on" : "")} onClick={() => setP(k)}>{l}</button>)}</div>
      <div className="stats" style={{ gridTemplateColumns: "repeat(3,1fr)" }}><div><small>Gelir</small><b className="pos">{tl(sum.inc)}</b></div><div><small>Gider</small><b className="neg">{tl(sum.exp)}</b></div><div><small>Net</small><b>{tl(sum.net)}</b></div></div>
      {sum.partial && <small style={{ color: "var(--mut)" }}>Not: kayıt geçmişi bu dönemi tam kapsamıyor (işletme defteri son 400 oyun günüdür); gösterilen tutarlar kayıtlı olanlardır.</small>}
      <div className="card"><b>Gelirler</b>{Object.keys(sum.income).length ? bar(sum.income, "var(--green)") : <div><small>Bu dönemde kayıtlı gelir yok.</small></div>}</div>
      <div className="card"><b>Giderler</b>{Object.keys(sum.expense).length ? bar(sum.expense, "var(--red)") : <div><small>Bu dönemde kayıtlı gider yok.</small></div>}</div>
      <button className="btn ghost full" onClick={goBank}>Banka ve krediler</button></>}
    {view === "islem" && <>
      <div className="chips" style={{ margin: "6px 0" }}><button className={"btn ghost small" + (cat === "" ? " on" : "")} onClick={() => setCat("")}>Tümü</button>{[...new Set(all.map((r) => r.cat))].map((c) => <button key={c} className={"btn ghost small" + (cat === c ? " on" : "")} onClick={() => setCat(c)}>{F.CAT_LABEL[c] ?? c}</button>)}</div>
      {list.length === 0 && <div className="note">Kayıtlı işlem yok.</div>}{list.slice(0, more).map(rowCard)}{list.length > more && <button className="btn ghost full" onClick={() => setMore(more + 30)}>Daha eski işlemler</button>}</>}
    {view === "takvim" && <>
      <small style={{ color: "var(--mut)" }}>Bugün: oyun günü {day + 1}. Aylık giderler her 30 günde, yıllık kalemler her varlığın yıl dönümünde tahsil edilir.</small>
      {cal.length === 0 && <div className="note">Yaklaşan ödeme yok (ev/araç/garaj yok).</div>}
      {cal.slice(0, 40).map((r) => <div key={r.no} className="card"><div className="row" style={{ justifyContent: "space-between" }}><b style={{ fontSize: 13.5 }}>Gün {r.day + 1} <small style={{ color: "var(--mut)" }}>({Math.max(0, r.day - day)} gün sonra)</small></b><b className="neg">−{tl(r.amount)}</b></div><small>{r.label}</small></div>)}</>}
    <small style={{ color: "var(--mut)" }}>İşlem numaraları oyuncu içinde benzersizdir. Önceki/sonraki bakiye yalnız ev/araç/garaj ödemelerinde kayıtlıdır.</small>
  </div></div>;
}
