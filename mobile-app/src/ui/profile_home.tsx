import { useEffect, useState } from "react";
import type { GameState } from "../engine/types";
import * as E from "../engine/economy";
import * as ES from "../engine/estate";
import * as W from "../engine/wealth";
import * as L from "../engine/life";
import { tl } from "../engine/format";
import { debtOf } from "../engine/bank";
import { api } from "../net";
import { remote } from "../engine/remote";
import { Portrait } from "./avatar";
import { EMBLEMS } from "./social";

export type ProfileTarget = "biz" | "garage" | "homes" | "estate" | "invest" | "collection" | "finance" | "bank" | "ach" | "notif" | "shop" | "settings";
type Header = { clan: { name: string; tag: string; emblem: string; banner_color: string } | null; weekly_rank: number | null };

/** Görsel kartı: görüntü yüklenmezse simge gösterilir (kırık resim yok). */
export function ImgCard({ src, title, sub, icon }: { src?: string; title: string; sub?: string; icon?: string }) {
  const [bad, setBad] = useState(false);
  return <div className="showcard">{src && !bad ? <img src={`./${src}`} alt={title} loading="lazy" onError={() => setBad(true)} /> : <div className="showph" aria-hidden>{icon ?? "▫️"}</div>}<b>{title}</b>{sub && <small>{sub}</small>}</div>;
}

/** Aşama 3/10: modern profil — başlık, ikonlu kart ızgarası (gerçek sayılarla), favori ev/araç vitrini. Dil seçimi Ayarlar'a taşındı. */
export function ProfileHome({ s, go }: { s: GameState; go: (t: ProfileTarget) => void }) {
  const [h, setH] = useState<Header | null>(null), [unread, setUnread] = useState<number | null>(null);
  useEffect(() => { if (!remote.on) return; api<Header>("/v1/me/header").then(setH).catch(() => {}); api<any>("/v1/notifications").then((d) => setUnread(d.unread ?? 0)).catch(() => {}); }, []);
  const e = ES.est(s), worth = E.netWorth(s), lg = E.leagueOf(worth), lvl = E.playerLevel(s.xp), free = ES.freeCash(s), A = W.assets(s), pr = W.prestigeScore(s).total;
  const inv = Object.values(s.port ?? {}).filter((p) => p.n > 0).length, ach = L.badges(s).filter((b) => b.ok).length, cap = ES.garageCap(e), coll = A.collection.length;
  const favCar = A.vehicles.find((x) => x.kind === "car" && x.showcase), favHome = A.homes.find((x) => x.kind === "home" && x.showcase);
  const tiles: [ProfileTarget, string, string, string][] = [
    ["biz", "🏢", "İşletmelerim", `${s.businesses.length}`], ["garage", "🚗", "Garajım", `${e.cars.length}/${cap}`], ["homes", "🏠", "Evlerim", `${e.homes.length}`],
    ["estate", "🏘", "Gayrimenkullerim", `${(s.re ?? []).length}`], ["invest", "📈", "Yatırımlarım", `${inv}`], ["collection", "🖼", "Koleksiyonum", `${coll}`],
    ["finance", "💼", "Finans merkezim", e.arrears > 0 ? "borç var" : "—"], ["bank", "🏦", "Banka", debtOf(s) > 0 ? "borç var" : "—"], ["ach", "🏅", "Başarılarım", `${ach}`],
    ["notif", "🔔", "Bildirimler", unread === null ? "—" : `${unread}`], ["shop", "🛍", "Mağaza", ""], ["settings", "⚙️", "Ayarlar", ""],
  ];
  return <>
    <div className="phead card">
      <div className="prow"><Portrait seed={s.name} size={68} /><div className="pmeta"><b className="pname">{s.name}</b>
        <div className="pchips"><span className="chip2">{lg.name}</span><span className="chip2">Sv {lvl}</span>{h?.clan && <span className="chip2" style={{ background: h.clan.banner_color }}>{EMBLEMS[h.clan.emblem] ?? "🛡"} [{h.clan.tag}] {h.clan.name}</span>}</div></div></div>
      <div className="pstats"><div><small>Toplam net servet</small><b>{tl(worth)}</b></div><div><small>Serbest nakit</small><b>{tl(free)}</b></div><div><small>Prestij</small><b>{pr}</b></div><div><small>Haftalık sıra</small><b>{h?.weekly_rank ? `#${h.weekly_rank}` : remote.on ? "—" : "sunucu yok"}</b></div></div>
    </div>
    <div className="ptiles">{tiles.map(([k, ic, name, n]) => <button key={k} className="ptile" onClick={() => go(k)}><span className="pic">{ic}</span><b>{name}</b>{n && <small>{n}</small>}</button>)}</div>
    <div className="card"><b>Vitrinim</b><small style={{ display: "block", color: "var(--mut)" }}>Favori araç ve ev; Garajım ve Evlerim ekranlarından ★ ile seçilir. Seçmezsen ikamet evin gösterilir.</small>
      <div className="showgrid">{favCar ? <ImgCard src={favCar.img} title={favCar.name} sub={`${favCar.tier} · favori araç`} icon="🚗" /> : <div className="showcard empty"><small>Favori araç seçilmedi</small></div>}
        {favHome ? <ImgCard src={favHome.img} title={favHome.name} sub={`${favHome.tier} · ${favHome.extra ?? ""}`} icon="🏠" /> : <div className="showcard empty"><small>Vitrin evi yok</small></div>}</div></div>
  </>;
}
