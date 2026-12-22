import { useEffect, useState } from "react";
import { api } from "../net";
import { remote } from "../engine/remote";

const CAT: Record<string, string> = { rent: "Kira", salary: "Maaş", debt: "Borç", guarantee: "Kefil", stock: "Stok", labor: "İşgücü", production: "Üretim", review: "Yorum", clan: "Klan", rank: "Sıralama", sponsor: "Sponsor", upgrade: "Yükseltme", friend: "Arkadaş", system: "Sistem" };
const SCR: Record<string, string> = { rent: "Kira", bank: "Banka", guarantee: "Kefillik", stock: "Stok", staff: "Personel", production: "Üretim", orders: "Siparişler", reviews: "Yorumlar", clan: "Klan", clanecon: "Klan ekonomisi", rank: "Sıralama", sponsor: "Sponsor", friends: "Arkadaşlar", home: "Ana ekran" };
/** Aşama 18/20: sunucu bildirim merkezi. Olaylar uygulama kapalıyken de birikir; push yalnız sağlayıcı bağlıysa gider (şu an bağlı değil). */
export function NotifCenter() {
  const [d, setD] = useState<any>(null), [cat, setCat] = useState(""), [err, setErr] = useState("");
  const load = () => api<any>(`/v1/notifications${cat ? `?cat=${cat}` : ""}`).then(setD).catch((e) => setErr(e.message)); useEffect(() => { if (remote.on) load(); }, [cat]);
  if (!remote.on) return null; if (err) return <div className="card"><small>⚠ {err}</small></div>; if (!d) return null;
  const readAll = async () => { await api("/v1/notifications/read", "POST", { all: true }); load(); };
  return (<div className="card"><div className="row"><b>🔔 Bildirimler{d.unread ? ` (${d.unread})` : ""}</b><div className="sp" />{d.unread > 0 && <button className="btn ghost" onClick={readAll}>Hepsini okundu yap</button>}</div>
    <div className="chips"><button className={"btn ghost" + (cat === "" ? " on" : "")} onClick={() => setCat("")}>Tümü</button>{d.cats.filter((c: string) => c !== "system").map((c: string) => <button key={c} className={"btn ghost" + (cat === c ? " on" : "")} onClick={() => setCat(c)}>{CAT[c] ?? c}</button>)}</div>
    {d.rows.length === 0 && <small style={{ color: "var(--mut)" }}>Bildirim yok.</small>}
    {d.rows.map((r: any) => <div key={r.id} style={{ padding: "6px 0", opacity: r.read ? 0.6 : 1 }} onClick={async () => { if (!r.read) { await api("/v1/notifications/read", "POST", { ids: [r.id] }); load(); } }}>
      <b>{r.title}</b> <small style={{ color: "var(--mut)" }}>· {CAT[r.category] ?? r.category} → {SCR[String(r.link).replace("patronlar://", "").split("/")[0]] ?? "Ana ekran"}</small><br /><small>{r.body}</small></div>)}
    <small style={{ color: "var(--mut)" }}>Yalnızca işlem bildirimleri; reklam/pazarlama bildirimi yok. Push bildirimi için sağlayıcı bağlı değil.</small></div>);
}
