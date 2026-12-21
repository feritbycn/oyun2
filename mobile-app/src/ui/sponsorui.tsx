import { useEffect, useRef, useState } from "react";
import { api, online } from "../net";
import { getLocale } from "./i18n";
import { CITY_MAP } from "../engine/cities";

/** Sponsor tabelası: her zaman "Reklam / Sponsorlu" etiketli, küçük, haritayı/dokunmayı engellemez; link yalnız kullanıcı bilerek dokunursa açılır. Şehir/ülke adı DEĞİŞMEZ. */
export function SponsorBanner({ country = "TR", city, placement = "home" }: { country?: string; city: number; placement?: "home" | "map" | "biz" | "rank" }) {
  const [it, setIt] = useState<any>(null); const seen = useRef("");
  useEffect(() => { setIt(null); if (!online() || !city) return;
    api<{ items: any[] }>(`/v1/sponsors?country=${country}&city=${city}&lang=${getLocale()}`).then((r) => { const x = r.items[0] ?? null; setIt(x); if (x && seen.current !== `${x.id}:${city}`) { seen.current = `${x.id}:${city}`; api(`/v1/sponsors/${x.id}/view`, "POST", { city, placement }).catch(() => {}); } }).catch(() => {}); }, [country, city]);
  if (!it) return null;
  const open = () => { api(`/v1/sponsors/${it.id}/click`, "POST", { city, placement }).catch(() => {}); if (it.click_url) window.open(it.click_url, "_blank", "noopener,noreferrer"); };
  return (
    <div className="card" style={{ padding: 8, display: "flex", gap: 8, alignItems: "center" }} aria-label="Sponsorlu içerik">
      {it.image_url && <img src={it.image_url} alt="" width={44} height={44} style={{ objectFit: "cover", borderRadius: 8 }} loading="lazy" />}
      <span style={{ flex: 1 }}><small style={{ color: "var(--mut)" }}>{it.label} · {CITY_MAP[city]?.name ?? ""}</small><br /><b>Sponsor: {it.sponsor}</b>{it.description ? <><br /><small>{it.description}</small></> : null}</span>
      {it.click_url && <button className="btn ghost" onClick={open}>Aç</button>}
    </div>
  );
}
