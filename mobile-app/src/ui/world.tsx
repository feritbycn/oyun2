import { useState } from "react";
import type { GameState } from "../engine/types";
import * as E from "../engine/economy";
import { COUNTRIES, DISPLAY_RATES, cityIdOf, entryCheck, fmtLocal, ownedIn } from "../engine/world";
import { CITY_MAP } from "../engine/cities";
import { tl } from "../engine/format";
import { t } from "./i18n";

const lower = (x: string) => x.toLocaleLowerCase("tr");
/** Dünya: ülke listesi (arama + erişilebilir liste) → şehirler → mevcut satın alma sihirbazı. Renk + simge + metin ile durum. */
export function WorldTab({ s, openBuy }: { s: GameState; openBuy: (city: number) => void }) {
  const [q, setQ] = useState(""); const [sel, setSel] = useState<string | null>(null);
  const lvl = E.playerLevel(s.xp);
  const list = COUNTRIES.filter((c) => !q || lower(c.name).includes(lower(q)) || lower(c.iso).includes(lower(q)));
  const cur = sel ? COUNTRIES.find((c) => c.id === sel)! : null;
  if (cur) {
    const chk = entryCheck(s, lvl, cur.id);
    return (
      <div>
        <button className="btn ghost" onClick={() => setSel(null)}>‹ {t("world")}</button>
        <h3>{cur.name} <small>({cur.iso})</small></h3>
        {cur.id !== "TR" && <div className="card"><b>{t("entry")}</b><br />
          <small>Seviye ≥ {cur.minLevel} · ≥ {cur.minBiz} işletme · giriş bedeli {tl(cur.entryFee)} · likidite {tl(cur.entryFee * 2)}</small><br />
          <small style={{ color: chk.ok ? "var(--ok, #3c9)" : "var(--bad, #e55)" }}>{chk.ok ? "✔ Şartlar sağlandı" : "🔒 " + chk.reasons.join(" · ")}</small>
          <br /><small style={{ color: "var(--mut)" }}>Para birimi {cur.ccy}: {t("virtual")} (1 {DISPLAY_RATES[cur.ccy].sym.trim()} = {DISPLAY_RATES[cur.ccy].rate} TL)</small></div>}
        {cur.cities.map(([name], i) => { const id = cityIdOf(cur.id, i), c = CITY_MAP[id]; const cost = E.setupCost("cay", id);
          return <button key={id} className="act blue" disabled={!chk.ok} onClick={() => openBuy(id)}><b>{chk.ok ? "📍" : "🔒"} {name}</b><small>{c.region} · en ucuz işletme ≈ {tl(cost)} ({fmtLocal(cost, cur.ccy)})</small></button>; })}
        {cur.id === "TR" && <small style={{ color: "var(--mut)" }}>Türkiye'nin 81 ili Harita sekmesindedir.</small>}
      </div>
    );
  }
  return (
    <div>
      <input className="input" placeholder={t("country") + "…"} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("country")} />
      {list.map((c) => { const open = c.enabled && entryCheck(s, lvl, c.id).ok, n = ownedIn(s, c.id);
        return <button key={c.id} className="act blue" onClick={() => setSel(c.id)}><b>{open ? "🟢" : "🔒"} {c.name}</b><small>{c.iso} · {c.cities.length || 81} {t("cities")} · {n} işletme · {open ? "Açık" : t("locked")}</small></button>; })}
      <small style={{ color: "var(--mut)" }}>Sınır haritası yok: lisanslı vektör veri eklenmedi; ülke/şehir seçimi liste ile yapılır. Katsayılar oyun dengesidir, gerçek ekonomi değildir.</small>
    </div>
  );
}
