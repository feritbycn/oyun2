import { useState } from "react";
import type { GameState } from "../engine/types";
import * as C from "../engine/cmd";
import * as BY from "../engine/bayi";
import { SECTOR_MAP } from "../engine/data";
import { tl } from "../engine/format";

type Act = (r: any, e?: React.MouseEvent, fx?: string) => boolean;
/** Bayilik (kurgusal firma) · Kendi marka şartları/profili · Marka değeri (bilgi). Marka değeri nakit değildir, net servete ve krediye girmez. */
export function BayiTab({ s, act }: { s: GameState; act: Act }) {
  const [uid, setUid] = useState(s.businesses[0]?.uid ?? "");
  const pg = BY.page(s), own = BY.ownBrandBlockers(s), b = s.businesses.find((x) => x.uid === uid);
  const [sector, setSector] = useState(s.brand ? ((s.brand as any).prof?.sector ?? s.businesses[0]?.type ?? "") : ""), [pack, setPack] = useState<string>(BY.PACKS[0]), [fam, setFam] = useState<string>(BY.FAMILIES[0]), [q, setQ] = useState(3);
  return <>
    <div className="card"><b>Bayilik sözleşmelerim</b><br /><small>Kurgusal firmalar; zorunlu değil, bağımsız işletmen değişmez. Royalty brüt cirodan alınır ve %25 net marj sınırı yine geçerlidir.</small>
      {pg.franchises.length === 0 && <div><small>Aktif bayiliğin yok.</small></div>}
      {pg.franchises.map((f) => <div key={f.uid} style={{ marginTop: 8 }}><b>{f.brand}</b> · {f.name}<br /><small>Kalan {f.left} gün · kalite {Math.round(f.score)}/{f.minScore} · ihlal {f.viol}/{BY.BREACH_DAYS} · ödenen royalty {tl(f.paid)}</small>
        <div className="row" style={{ gap: 6, marginTop: 4 }}>
          <button className="btn small" onClick={(e) => act(C.renewBayi(s, f.uid), e)}>Yenile</button>
          <button className="btn small" onClick={(e) => act(C.exitBayi(s, f.uid), e)}>Çık ({tl(f.exit)})</button>
          {s.brand && <button className="btn small" onClick={(e) => act(C.convertToOwnBrand(s, f.uid), e)}>Kendi markama geç</button>}
        </div></div>)}
    </div>
    <div className="card"><b>Bayilik kataloğu</b><br />
      <select value={uid} onChange={(e) => setUid(e.target.value)}>{s.businesses.map((x) => <option key={x.uid} value={x.uid}>{x.name}</option>)}</select>
      {BY.BAYI_BRANDS.map((br) => { const bl = b ? BY.blockers(s, b, br) : ["İşletme seç"]; return <div key={br.id} style={{ marginTop: 8, opacity: bl.length ? 0.7 : 1 }}>
        <b>{br.name}</b> · {SECTOR_MAP[br.sector]?.name}<br /><small>{br.blurb}<br />Giriş {tl(br.fee)} · royalty %{(br.royalty * 100).toFixed(0)} · tedarik indirimi %{(br.disc * 100).toFixed(0)} · talep +%{(br.rec * 100).toFixed(0)} · asgari kalite {br.minScore} · {br.termDays} gün · SLA {br.sla} sa</small>
        {bl.length > 0 ? <div><small style={{ color: "#c0392b" }}>{bl[0]}</small></div> : <button className="btn small" onClick={(e) => act(C.signBayi(s, uid, br.id), e)}>Bayi ol</button>}</div>; })}
    </div>
    <div className="card"><b>Kendi marka şartları</b>
      {own.length === 0 ? <div><small>Şartlar sağlanıyor.</small></div> : own.map((o, i) => <div key={i}><small>• {o}</small></div>)}
      {s.brand && <><hr /><b>Marka sayfası</b><br /><small>{pg.mine?.name} · bağlı şube {pg.mine?.linked} · ortalama puan {pg.mine?.rating.toFixed(2)} · bayilere asgari kalite {pg.mine?.minScore}</small><br />
        <small>Marka değeri (yalnız bilgi, nakit değil, krediye/servete girmez): <b>{tl(pg.mine?.value ?? 0)}</b></small>
        <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>
          <select value={sector} onChange={(e) => setSector(e.target.value)}>{[...new Set(s.businesses.map((x) => x.type))].map((t) => <option key={t} value={t}>{SECTOR_MAP[t]?.name}</option>)}</select>
          <select value={pack} onChange={(e) => setPack(e.target.value)}>{BY.PACKS.map((p) => <option key={p}>{p}</option>)}</select>
          <select value={fam} onChange={(e) => setFam(e.target.value)}>{BY.FAMILIES.map((p) => <option key={p}>{p}</option>)}</select>
          <select value={q} onChange={(e) => setQ(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Kalite {n}</option>)}</select>
          <button className="btn small" onClick={(e) => act(C.setBrandProfile(s, { sector: sector || s.businesses[0].type, pack, family: fam, quality: q }), e)}>Kaydet</button>
        </div></>}
    </div>
  </>;
}
