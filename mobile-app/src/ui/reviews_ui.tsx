import type { GameState } from "../engine/types";
import * as RV from "../engine/reviews";

/** Aşama 10/20: memnuniyet bileşenleri, puan, eğilim, şikâyetler, öneriler ve simüle müşteri yorumları (yalnız okunur). */
export function ReviewsPanel({ s, uid }: { s: GameState; uid: string }) {
  const b = s.businesses.find((x) => x.uid === uid); if (!b) return null; const r = RV.report(s, b);
  return (<>
    <h3>Müşteri memnuniyeti</h3>
    <div className="kv"><span>Puan</span><span>{r.rating.toFixed(2)} ★ ({r.n} yorum{r.public ? "" : ` · ${RV.MIN_PUBLIC} yorumdan sonra sıralamalara girer`})</span><span>Talep çarpanı</span><span>×{r.mult.toFixed(2)}</span>
      <span>Memnuniyet</span><span>%{r.S.toFixed(0)}</span><span>Son 7 / 30 gün</span><span>{r.t7.n ? r.t7.avg.toFixed(2) : "—"} ({r.t7.n}) / {r.t30.n ? r.t30.avg.toFixed(2) : "—"} ({r.t30.n})</span></div>
    {r.rows.map((x) => <div key={x.k} className="lrow"><span className="sp"><b>{x.name}</b> · ağırlık %{x.w}<br /><small style={{ color: "var(--mut)" }}>skor %{Math.round(x.v * 100)} · kayıp −{x.lost.toFixed(1)} puan</small></span></div>)}
    {r.suggestions.map((t, i) => <div key={i} className="warn">💡 {t}</div>)}
    {r.c30.length > 0 && <small style={{ color: "var(--mut)" }}>Şikâyetler (30 gün): {r.c30.slice(0, 4).map(([t, n]) => `${RV.TEXT[t]?.tr ?? t} ×${n}`).join(" · ")}</small>}
    {r.last.map((x) => <div key={x.id} className="lrow"><span className="sp">{"★".repeat(x.stars)}{"☆".repeat(5 - x.stars)} <small>{RV.reviewText(x)}</small><br /><small style={{ color: "var(--mut)" }}>{RV.LABEL} · {x.src}</small></span></div>)}
    <small style={{ color: "var(--mut)" }}>Yorumlar oyunun simüle ettiği müşterilerdendir; yazılamaz, satın alınamaz, silinemez. Puan yeni yorumlara göre zamanla toparlanır.</small>
  </>);
}
