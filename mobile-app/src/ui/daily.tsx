import { useEffect, useState } from "react";
import * as E from "../engine/economy";
import { dur, tl } from "../engine/format";
import type { GameState } from "../engine/types";
import { api, online } from "../net";
import { SheetHead } from "./hire";

interface Reward { gold: number; cashDays: number }
export interface Daily { claimed: boolean; streak: number; day_index: number; rewards: Reward[]; seconds_to_next: number }

/** Günlük giriş: gün/saat sunucudan gelir (telefon saati değiştirilse de işe yaramaz). Sunucu yoksa ödül yok. */
export function useDaily() {
  const [d, setD] = useState<Daily | null>(null), [open, setOpen] = useState(false);
  useEffect(() => {
    if (!online()) return;
    let stop = false, shown = false;
    const load = () => api<Daily>("/v1/daily").then((x) => { if (stop) return; setD(x); if (!x.claimed && !shown) { shown = true; setOpen(true); } }).catch(() => {});
    const t = setTimeout(load, 2500), id = setInterval(load, 120_000);
    return () => { stop = true; clearTimeout(t); clearInterval(id); };
  }, []);
  return { d, setD, open, setOpen };
}

export function DailyPanel({ s, d, setD, close, setS, say, hideHead }: { hideHead?: boolean; s: GameState; d: Daily; setD: (x: Daily) => void; close: () => void; setS: (x: (c: GameState) => GameState) => void; say: (m: string, bad?: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const claim = async () => {
    setBusy(true);
    try {
      const r = await api<Reward & { streak: number; day_index: number }>("/v1/daily/claim", "POST");
      setS((c) => E.applyDaily(c, r)); say(`Günlük ödül: +${r.gold} altın, +${tl(E.dailyCash(s, r.cashDays))}`);
      setD({ ...d, claimed: true, streak: r.streak, day_index: r.day_index });
    } catch (e: any) { say(String(e?.message ?? e).includes("already") ? "Bugünkü ödül zaten alındı" : "Sunucuya ulaşılamadı", true); const x = await api<Daily>("/v1/daily").catch(() => null); if (x) setD(x); }
    setBusy(false);
  };
  return (
    <div>
      {hideHead ? <b>🎁 Günlük giriş ödülü · {d.streak > 0 ? `${d.streak} günlük seri` : "Seriyi başlat"}</b> : null}
      {!hideHead && <SheetHead title="Günlük giriş ödülü" sub={d.streak > 0 ? `${d.streak} günlük seri` : "Seriyi başlat"} close={close} />}
      <div className="kv2">{d.rewards.map((r, i) => {
        const cur = i === d.day_index, done = i < d.day_index || (cur && d.claimed);
        return <div key={i} style={{ borderColor: cur ? "var(--gold)" : undefined, opacity: done && !cur ? 0.55 : 1 }}><small>{i + 1}. gün {done ? "✓" : ""}</small><b>{r.gold} altın</b><small>+{tl(E.dailyCash(s, r.cashDays))}</small></div>;
      })}</div>
      <button className="btn gold full" style={{ marginTop: 10 }} disabled={d.claimed || busy} onClick={claim}>{d.claimed ? `Alındı · sonraki ödül ${dur(d.seconds_to_next)} sonra` : "Ödülü al"}</button>
      <div className="note" style={{ marginTop: 8 }}>Gün ve saat sunucudan takip edilir (İstanbul saati, gece 00:00'da yenilenir). Telefon saatini değiştirmek işe yaramaz. Bir gün atlarsan seri sıfırlanır.</div>
    </div>
  );
}
export function DailySheet(p: Parameters<typeof DailyPanel>[0]) {
  return <div className="sheet-bg" onClick={p.close}><div className="sheet" onClick={(e) => e.stopPropagation()}><DailyPanel {...p} /><button className="btn ghost full" onClick={p.close}>Kapat</button></div></div>;
}
