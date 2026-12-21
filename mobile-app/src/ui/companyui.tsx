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
