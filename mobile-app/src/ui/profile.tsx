import { useEffect, useState } from "react";
import * as E from "../engine/economy";
import { dur, gameDate, tl } from "../engine/format";
import type { GameState } from "../engine/types";
import { api, online } from "../net";
import { LeagueBadge } from "./art";
import { ConfirmBtn, SheetHead } from "./hire";
import { Icon } from "./icons";

type Act = (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean;
const PLAY_URL = "https://play.google.com/store/apps/details?id=com.patronlarsavasi.game";
const MAIL = (import.meta.env.VITE_FEEDBACK_EMAIL as string | undefined) ?? "";

export function Gold({ n }: { n: number }) { return <span className="goldchip"><Icon n="coin" size={16} /> {n}</span>; }

/** Altın mağazası: yalnızca gerçekten çalışan ürünler. Altın satın alma (gerçek para) henüz yok. */
export function ShopSheet({ s, close, act }: { s: GameState; close: () => void; act: Act }) {
  const left = Math.max(0, ((s.boostUntil ?? 0) - s.day) * 60), cut = Math.max(0, ((s.costCutUntil ?? 0) - s.day) * 60);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Mağaza" sub="Altınla satın al" close={close} />
      <div className="mybox"><span>Altının</span><b>{s.diamonds}</b><span className="sp" /><small>Reklam izleyerek +{E.AD_GOLD} altın kazanabilirsin (Ana ekran)</small></div>
      {left > 0 && <small className="pos">⚡ Gelir ×2 aktif · {dur(left)}</small>}{cut > 0 && <small className="pos"> 📦 Gider −%25 aktif · {dur(cut)}</small>}
      {E.SHOP.map((it) => (
        <div className="cand" key={it.id}>
          <div className="sp"><b>{it.name}</b><br /><small style={{ color: "var(--mut)" }}>{it.desc}{it.id === "cash" ? ` (şu an ${tl(E.shopCash(s))})` : ""}</small></div>
          <ConfirmBtn cls="btn gold" label={`${it.price} altın`} ask={`${it.name} için ${it.price} altın harcansın mı?`} disabled={s.diamonds < it.price} onYes={(e) => act(E.buyShop(s, it.id), e)} />
        </div>))}
      <div className="note"><b>Altın satın alma (gerçek para)</b> Google Play Faturalandırma bağlanınca eklenecek; şimdilik yoktur. Stok/malzeme sistemi de sonraki aşamadadır; "malzeme alımı" şimdilik gider indirimi olarak çalışır.</div>
      <button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}

export function ProfileSheet({ s, close, act }: { s: GameState; close: () => void; act: Act }) {
  const w = E.netWorth(s), lg = E.leagueOf(w);
  const [rank, setRank] = useState<string>(online() ? "yükleniyor…" : "sunucu bağlı değil");
  const [nm, setNm] = useState(s.name);
  useEffect(() => { if (!online()) return; api<any>("/v1/leaderboard?scope=all&league=0").then((r) => setRank(r.me ? `#${r.me.rank}` : "sıralamada yok")).catch(() => setRank("alınamadı")); }, []);
  const days = Math.floor(s.day);
  const rows: [string, string][] = [
    ["Toplam varlık (net servet)", tl(w)], ["Genel sıra", rank], ["Servet ligi", lg.name], ["Oyuncu seviyesi", String(E.playerLevel(s.xp))],
    ["Oyunda geçen gün", `${days} gün (${gameDate(s.day)})`], ["Toplam oynama süresi", dur(s.playSec ?? 0)], ["İlk giriş", s.created ? new Date(s.created).toLocaleDateString("tr-TR") : "—"],
    ["İşletme / il", `${s.businesses.length} / ${new Set(s.businesses.filter((b) => b.city).map((b) => b.city)).size}`], ["Toplam personel", String(s.businesses.reduce((a, b) => a + b.staff, 0))],
    ["Toplam kazanç", tl(s.businesses.reduce((a, b) => a + b.totalEarned, 0))], ["En yüksek servet", tl(Math.max(s.netWorthPeak, w))], ["Altın", String(s.diamonds)],
  ];
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title="Profilim" close={close} />
      <div className="hero"><div className="row"><LeagueBadge name={lg.name} color={lg.color} size={52} /><div><b style={{ fontSize: 20 }}>{s.name}</b><br /><small>{lg.name} · Sv {E.playerLevel(s.xp)}</small></div></div></div>
      <div className="kv2">{rows.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      <h2>Adı değiştir</h2>
      <div className="row"><input className="txt sp" maxLength={18} value={nm} onChange={(e) => setNm(e.target.value)} />
        <ConfirmBtn cls="btn gold" label={`${E.RENAME_COST} altın`} ask={`Ad "${nm.trim()}" olsun; ${E.RENAME_COST} altın harcanır.`} disabled={s.diamonds < E.RENAME_COST || nm.trim() === s.name} onYes={(e) => act(E.renamePlayer(s, nm), e)} /></div>
      <small style={{ color: "var(--mut)" }}>Ad değişiklikleri sunucuda kayıt altına alınır.</small>
      <h2>Oyunu puanla</h2>
      <div className="row">
        <a className="btn gold sp" href={PLAY_URL} target="_blank" rel="noreferrer" style={{ textAlign: "center", textDecoration: "none" }}>Google Play'de puanla</a>
        {MAIL ? <a className="btn ghost sp" href={`mailto:${MAIL}?subject=${encodeURIComponent("Patronlar Savaşı geri bildirim")}`} style={{ textAlign: "center", textDecoration: "none" }}>E-posta ile yaz</a> : <button className="btn ghost sp" disabled>E-posta (adres ayarlanmadı)</button>}
      </div>
      <small style={{ color: "var(--mut)" }}>Google Play bağlantısı, oyun mağazada yayınlanana kadar açılmaz. E-posta düğmesi için derlemede VITE_FEEDBACK_EMAIL değişkeni gerekir.</small>
      <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}
