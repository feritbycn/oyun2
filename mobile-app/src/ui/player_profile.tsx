import { useEffect, useState } from "react";
import { api } from "../net";
import { remote } from "../engine/remote";
import { tl } from "../engine/format";
import { SheetHead } from "./hire";
import { ImgCard } from "./profile_home";
import { EMBLEMS } from "./social";

const CAT: Record<string, string> = { vehicles: "Araçlarım", homes: "Evlerim", collection: "Koleksiyonum", estates: "Gayrimenkullerim", businesses: "İşletmelerim", investments: "Yatırımlarım", achievements: "Başarılar", wealth: "Net servet" };
const LEVEL: Record<string, string> = { public: "Herkes", friends: "Arkadaşlar", clan: "Klan", me: "Yalnız ben" };
type Item = { id: string; name: string; icon?: string; img?: string; tier?: string; extra?: string; showcase?: boolean };

/** Aşama 13/20: oyuncu profili. Gizli kategoriler sunucudan hiç gelmez (yalnızca "gizli" notu görünür). Bakiye/borç gösterilmez. */
export function PlayerProfile({ id, close }: { id: string; close: () => void }) {
  const [d, setD] = useState<any>(null), [err, setErr] = useState(""), [open, setOpen] = useState<string | null>(null);
  useEffect(() => { api<any>(`/v1/players/${id}/profile`).then(setD).catch((e) => setErr(e.message || "Profil açılamadı")); }, [id]);
  const lists = ["vehicles", "homes", "collection", "estates", "businesses", "investments", "achievements"];
  return <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
    <SheetHead title={d?.name ?? "Profil"} sub={d ? `${d.league ?? ""}${d.level ? ` · Sv ${d.level}` : ""}${d.clan ? ` · ${EMBLEMS[d.clan.emblem] ?? "🛡"} [${d.clan.tag}] ${d.clan.name ?? ""}` : ""}` : ""} close={close} />
    {err && <div className="warn">⚠ {err}</div>}{!d && !err && <div className="note">Yükleniyor…</div>}
    {d && <>
      <div className="card"><small>Prestij puanı: <b>{d.prestige ?? 0}</b> (altın etkilemez)</small>{d.wealth && <div><small>Doğrulanmış net servet: <b>{tl(d.wealth.net)}</b></small></div>}</div>
      {(d.showcase?.car || d.showcase?.home) && <div className="card"><b>Vitrin</b><div className="showgrid">{d.showcase.car && <ImgCard src={d.showcase.car.img} title={d.showcase.car.name} sub={d.showcase.car.tier} icon="🚗" />}{d.showcase.home && <ImgCard src={d.showcase.home.img} title={d.showcase.home.name} sub={d.showcase.home.tier} icon="🏠" />}</div></div>}
      {lists.map((c) => d[c] ? <div className="card" key={c}><b>{CAT[c]} ({d[c].length})</b>
        {d[c].length === 0 && <div><small>Yok</small></div>}
        {["vehicles", "homes"].includes(c) && <div className="showgrid">{(d[c] as Item[]).filter((x) => x.img).slice(0, 12).map((x) => <ImgCard key={c + x.id} src={x.img} title={x.name} sub={`${x.tier ?? ""}${x.extra ? ` · ${x.extra}` : ""}`} icon={x.icon} />)}</div>}
        {d[c].length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>{(d[c] as Item[]).filter((x) => !["vehicles", "homes"].includes(c) || !x.img).map((x) => <button key={c + x.id} className="btn ghost small" onClick={() => setOpen(open === c + x.id ? null : c + x.id)}>{x.icon ?? "▫️"} {x.name}</button>)}</div>}
        {(d[c] as Item[]).filter((x) => open === c + x.id).map((x) => <div key={x.id}><small>{x.name}{x.tier ? ` · ${x.tier}` : ""}{x.extra ? ` · ${x.extra}` : ""}</small></div>)}
      </div> : null)}
      {d.hidden?.length > 0 && <div className="card"><small>🔒 Gizli: {d.hidden.map((h: string) => CAT[h]).join(", ")}</small></div>}
    </>}
  </div></div>;
}

/** Kendi gizlilik tercihleri: her kategori için herkes / arkadaşlar / klan / yalnız ben. Bakiye ve borç hiçbir seçenekle paylaşılmaz. */
export function PrivacyCard() {
  const [p, setP] = useState<any>(null), [err, setErr] = useState("");
  const load = () => api<any>("/v1/me/privacy").then(setP).catch((e) => setErr(e.message));
  useEffect(() => { if (remote.on) load(); }, []);
  if (!remote.on) return null; if (err) return <div className="card"><small>⚠ {err}</small></div>; if (!p) return null;
  return <div className="card"><b>Profil gizliliği</b><br /><small>Bakiye ve borçların hiçbir zaman paylaşılmaz.</small>
    {p.categories.map((c: string) => <div key={c} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}><span>{CAT[c]}</span>
      <select value={p.privacy[c]} onChange={(e) => api("/v1/me/privacy", "PUT", { category: c, level: e.target.value }).then(load).catch((x) => setErr(x.message))}>{p.levels.map((l: string) => <option key={l} value={l}>{LEVEL[l]}</option>)}</select></div>)}
  </div>;
}
