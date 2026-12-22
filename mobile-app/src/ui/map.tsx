import { useEffect, useMemo, useRef, useState } from "react";
import { SECTORS, SECTOR_MAP } from "../engine/data";
import { CITIES, CITY_MAP, cityFx, plateStr } from "../engine/cities";
import * as E from "../engine/cmd";
import * as K from "../engine/cmdbank";
import { ConfirmBtn } from "./hire";
import { GEO, MAP_H, MAP_W } from "../engine/geo";
import { tl } from "../engine/format";
import { api, online } from "../net";
import type { GameState } from "../engine/types";
import { SheetHead } from "./hire";

const lower = (s: string) => s.toLocaleLowerCase("tr-TR");
export const matchCity = (q: string) => { const k = lower(q.trim()); return CITIES.filter((c) => !k || lower(c.name).includes(k) || String(c.id) === k || plateStr(c.id) === k); };

/** SVG Türkiye haritası: sürükle = kaydır, tekerlek / iki parmak / +− = yakınlaştır, dokun = il seç. */
export function TurkeyMap({ s, sel, onSel, mode }: { s: GameState; sel: number | null; onSel: (id: number) => void; mode: "plate" | "count" | "none" }) {
  const [v, setV] = useState({ k: 1, x: 0, y: 0 });
  const box = useRef<SVGSVGElement>(null);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ moved: 0, last: 0 });
  const counts = useMemo(() => { const m: Record<number, number> = {}; for (const b of s.businesses) if (b.city) m[b.city] = (m[b.city] ?? 0) + 1; return m; }, [s.businesses]);
  const maxC = Math.max(1, ...Object.values(counts));
  const zoom = (f: number, cx = MAP_W / 2, cy = MAP_H / 2) => setV((o) => { const k = Math.max(1, Math.min(10, o.k * f)); const r = k / o.k; return clamp({ k, x: cx - (cx - o.x) * r, y: cy - (cy - o.y) * r }); });
  const clamp = (o: { k: number; x: number; y: number }) => ({ k: o.k, x: Math.min(0, Math.max(MAP_W - MAP_W * o.k, o.x)), y: Math.min(0, Math.max(MAP_H - MAP_H * o.k, o.y)) });
  const toMap = (clientX: number, clientY: number) => { const r = box.current!.getBoundingClientRect(); return { x: ((clientX - r.left) / r.width) * MAP_W, y: ((clientY - r.top) / r.height) * MAP_H, sx: MAP_W / r.width }; };
  useEffect(() => {
    const el = box.current; if (!el) return;
    const w = (e: WheelEvent) => { e.preventDefault(); const p = toMap(e.clientX, e.clientY); zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y); };
    el.addEventListener("wheel", w, { passive: false }); return () => el.removeEventListener("wheel", w);
  }, []); // eslint-disable-line
  const down = (e: React.PointerEvent) => { ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag.current.moved = 0; drag.current.last = 0; };
  const move = (e: React.PointerEvent) => {
    const p = ptrs.current.get(e.pointerId); if (!p) return;
    const n = ptrs.current.size;
    if (n === 1) { const sx = toMap(0, 0).sx; const dx = (e.clientX - p.x) * sx, dy = (e.clientY - p.y) * sx; drag.current.moved += Math.abs(dx) + Math.abs(dy); setV((o) => clamp({ ...o, x: o.x + dx, y: o.y + dy })); }
    else if (n === 2) {
      const [a, b] = [...ptrs.current.values()]; const other = a === p ? b : a;
      const d0 = Math.hypot(p.x - other.x, p.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (d0 > 0) { const m = toMap((e.clientX + other.x) / 2, (e.clientY + other.y) / 2); zoom(d1 / d0, m.x, m.y); drag.current.moved += 99; }
    }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: React.PointerEvent) => { ptrs.current.delete(e.pointerId); };
  const hq = s.hq;
  return (
    <div className="mapwrap">
      <svg ref={box} viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="trmap" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="img" aria-label="Türkiye il haritası">
        <g transform={`translate(${v.x} ${v.y}) scale(${v.k})`}>
          {GEO.map((g) => { const c = counts[g.id] ?? 0; const a = c ? 0.35 + 0.65 * Math.min(1, Math.log(1 + c) / Math.log(1 + maxC)) : 0;
            return <path key={g.id} d={g.d} className={`il ${c ? "has" : ""} ${sel === g.id ? "sel" : ""}`} style={c ? { fill: `rgba(46,212,122,${a.toFixed(2)})` } : undefined}
              onClick={() => { if (drag.current.moved < 8) onSel(g.id); }} />; })}
          {mode !== "none" && GEO.filter((g) => v.k >= 2.2 || (mode === "count" && counts[g.id]) || sel === g.id).map((g) => (
            <text key={"t" + g.id} x={g.cx} y={g.cy} className="ilt" style={{ fontSize: 11 / Math.sqrt(v.k) }} pointerEvents="none">
              {mode === "count" ? (counts[g.id] ? counts[g.id] : v.k >= 2.2 ? plateStr(g.id) : "") : v.k >= 4 ? `${plateStr(g.id)} ${g.name}` : plateStr(g.id)}</text>))}
          {hq && CITY_MAP[hq] && (() => { const g = GEO.find((x) => x.id === hq)!; return <text x={g.cx} y={g.cy - 10 / Math.sqrt(v.k)} className="hq" style={{ fontSize: 22 / Math.sqrt(v.k) }} pointerEvents="none">★</text>; })()}
        </g>
      </svg>
      <div className="zoomb"><button onClick={() => zoom(1.4)} aria-label="Yakınlaştır">＋</button><button onClick={() => zoom(1 / 1.4)} aria-label="Uzaklaştır">−</button><button onClick={() => setV({ k: 1, x: 0, y: 0 })} aria-label="Sıfırla">⌖</button></div>
    </div>
  );
}

export function MapTab({ s, onSel }: { s: GameState; onSel: (id: number) => void }) {
  const [view, setView] = useState<"map" | "list">("map");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"plate" | "count" | "none">("count");
  const [sel, setSel] = useState<number | null>(null);
  const found = matchCity(q);
  const pick = (id: number) => { setSel(id); onSel(id); };
  const total = s.businesses.filter((b) => b.city).length;
  const cityCount = new Set(s.businesses.filter((b) => b.city).map((b) => b.city)).size;
  return (<>
    <div className="seg"><button className={view === "map" ? "on" : ""} onClick={() => setView("map")}>Harita</button><button className={view === "list" ? "on" : ""} onClick={() => setView("list")}>Liste</button></div>
    <div className="row" style={{ margin: "8px 0" }}>
      <input className="txt sp" placeholder="İl ara (ad veya plaka)" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
    {view === "map" && <div className="seg small">{([["count", "İşletme sayısı"], ["plate", "Plaka"], ["none", "Etiketsiz"]] as const).map(([k, l]) => <button key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{l}</button>)}</div>}
    <small style={{ color: "var(--mut)" }}>{cityCount}/81 ilde {total} işletme · ★ genel merkez · yeşil: işletmen olan iller · gri: boş iller</small>
    {q && <div className="chips" style={{ margin: "8px 0" }}>{found.slice(0, 12).map((c) => <button key={c.id} className="chip" onClick={() => pick(c.id)}>{plateStr(c.id)} {c.name}</button>)}{found.length === 0 && <small>İl bulunamadı.</small>}</div>}
    {view === "map" ? <TurkeyMap s={s} sel={sel} onSel={pick} mode={mode} /> : (
      <div style={{ marginTop: 8 }}>{found.map((c) => { const st = E.cityStats(s, c.id); return (
        <div key={c.id} className="lrow" style={{ cursor: "pointer" }} onClick={() => pick(c.id)}>
          <span className="pos-n">{plateStr(c.id)}</span><span className="sp"><b>{c.name}</b>{s.hq === c.id && " ★"}<br /><small style={{ color: "var(--mut)" }}>{c.region} · {st.count ? `${st.count} işletme · net ${tl(st.net)}/gün` : "işletme yok"}</small></span><b>›</b></div>); })}</div>)}
    <small style={{ color: "var(--mut)", display: "block", marginTop: 8 }}>Harita verisi © OpenStreetMap katkıda bulunanlar (ODbL), sadeleştirilmiştir. İl değerleri oyun içi simülasyondur; gerçek ekonomik veri değildir.</small>
  </>);
}

const bar = (v: number, lo = 0.6, hi = 1.5) => Math.max(5, Math.min(100, ((v - lo) / (hi - lo)) * 100));
export function CityDetail({ s, id, close, act, newBiz, openBiz }: { s: GameState; id: number; close: () => void; act: (r: E.Result) => boolean; newBiz: (city: number) => void; openBiz: (uid: string) => void }) {
  const c = CITY_MAP[id], st = E.cityStats(s, id);
  const [sub, setSub] = useState<"info" | "branches" | "staff" | "report">("info");
  const mine = s.businesses.filter((b) => b.city === id), cm = E.compMap(s);
  const best = [...mine].sort((a, b) => E.netPerDay(b, s.day, s.unpaid, E.compOf(cm, b)) - E.netPerDay(a, s.day, s.unpaid, E.compOf(cm, a)));
  const losers = mine.filter((b) => E.netPerDay(b, s.day, s.unpaid, E.compOf(cm, b)) < 0);
  const opp = SECTORS.map((x) => ({ x, p: E.projection(x.id, id) })).sort((a, b) => b.p.net - a.p.net);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title={`${plateStr(id)} · ${c.name}${s.hq === id ? " ★" : ""}`} sub={`${c.region} Bölgesi`} close={close} />
      <div className="seg small" style={{ marginTop: 10 }}>{([["info", "Özet"], ["branches", "Şubelerim"], ["staff", "Personel"], ["report", "Rapor"]] as const).map(([k, l]) => <button key={k} className={sub === k ? "on" : ""} onClick={() => setSub(k)}>{l}</button>)}</div>
      <button className="btn gold full" onClick={() => newBiz(id)}>Yeni işletme kur</button><div style={{ height: 8 }} />
      {sub === "info" && (<>
        <div className="grid2"><div className="stat"><small>Toplam işletmem</small><b>{st.count}</b></div><div className="stat"><small>Toplam personelim</small><b>{st.staff}</b></div>
          <div className="stat"><small>İşletme değerim</small><b>{tl(st.value)}</b></div><div className="stat"><small>Günlük cirom</small><b className="pos">{tl(st.gross)}</b></div>
          <div className="stat"><small>Günlük giderim</small><b className="neg">{tl(st.expense)}</b></div><div className="stat"><small>Günlük net kârım</small><b className={st.net >= 0 ? "pos" : "neg"}>{tl(st.net)}</b></div></div>
        <small style={{ color: "var(--mut)", display: "block", margin: "6px 0" }}>Kazançlar her saniye otomatik kasana akar; bekleyen kazanç yoktur. Giderlere personel maaşının günlük karşılığı dahildir.</small>
        {mine.length > 0 && <div className="kv"><span>En çok kazandıran</span><span>{best[0].name}</span><span>Zarar eden işletme</span><span>{losers.length}</span><span>Marka</span><span>Henüz yok (sonraki aşama)</span></div>}
        <h2>İlin ekonomisi (oyun içi simülasyon)</h2>
        {([["Müşteri potansiyeli", c.customer, 0.7, 1.4], ["Nüfus yoğunluğu", c.pop, 0, 1], ["Ticaret", c.trade, 0, 1], ["Turizm", c.tourism, 0, 1], ["Sanayi", c.industry, 0, 1], ["Tarım", c.agri, 0, 1], ["Kuruluş maliyeti", c.setup, 0.6, 1.6], ["Kira", c.rent, 0.5, 1.6], ["Personel maaş katsayısı", c.wage, 0.8, 1.3], ["Bakım gideri", c.maint, 0.8, 1.2], ["Lojistik maliyeti", c.logistics, 0.8, 1.3], ["Rekabet yoğunluğu", c.competition, 0.4, 1.5], ["Ürün/hizmet talebi", c.demand, 0.9, 1.15], ["Ekonomik büyüme", c.growth, 0, 0.05]] as [string, number, number, number][]).map(([l, v, lo, hi]) =>
          <div key={l} className="cbar"><span>{l}</span><div className="bar"><i style={{ width: `${bar(v, lo, hi)}%` }} /></div><b>{l === "Ekonomik büyüme" ? `%${(v * 100).toFixed(1)}` : v.toFixed(2)}</b></div>)}
        <h2>Yeni yatırım fırsatları (1. seviye, minimum personel)</h2>
        {opp.slice(0, 4).map(({ x, p }) => <div key={x.id} className="lrow"><span className="sp"><b>{x.name}</b><br /><small style={{ color: "var(--mut)" }}>kuruluş {tl(p.setup)} · geri dönüş ~{p.payback} gün</small></span><b className={p.net >= 0 ? "pos" : "neg"}>{tl(p.net)}/gün</b></div>)}
        <h2>Sektör talepleri</h2>
        {SECTORS.map((x) => { const f = cityFx(id, x.id).rev; return <div key={x.id} className="cbar"><span>{x.name}</span><div className="bar"><i style={{ width: `${bar(f, 0.6, 1.7)}%` }} /></div><b>{f.toFixed(2)}×</b></div>; })}
        <div className="row" style={{ marginTop: 10 }}>{mine.length > 0 && s.hq !== id && <button className="btn ghost sp" onClick={() => act(E.setHq(s, id))}>Genel merkez yap</button>}</div>
        <div className="note">Şehir müdürü, marka, ticari fırsatlar ve şehirler arası ticaret sonraki aşamalardadır; bu yüzden bu ekranda butonu yok.</div>
      </>)}
      {sub === "branches" && (mine.length === 0 ? <div className="note">Bu ilde işletmen yok.</div> : <div>{mine.slice(0, 80).map((b) => <div key={b.uid} className="lrow" style={{ cursor: "pointer" }} onClick={() => openBiz(b.uid)}><span className="sp"><b>{b.name}</b>{b.paused && " ⏸"}<br /><small style={{ color: "var(--mut)" }}>{SECTOR_MAP[b.type].name} · Sv {b.level} · {b.staff} personel</small></span><b className={E.netPerDay(b, s.day, s.unpaid, E.compOf(cm, b)) >= 0 ? "pos" : "neg"}>{tl(E.netPerDay(b, s.day, s.unpaid, E.compOf(cm, b)))}</b></div>)}{mine.length > 80 && <small>… ve {mine.length - 80} şube daha (ilk 80 gösteriliyor)</small>}</div>)}
      {sub === "staff" && (mine.length === 0 ? <div className="note">Bu ilde personelin yok.</div> : <div className="kv">{mine.slice(0, 80).map((b) => <><span>{b.name}</span><span>{b.staff} / {E.staffCap(b)} · maaş {tl(E.wageOf(b))}</span></>)}</div>)}
      {sub === "report" && (<div className="kv"><span>Günlük ciro</span><span>{tl(st.gross)}</span><span>Günlük gider (işletme + maaş)</span><span>{tl(st.expense)}</span><span>Günlük net</span><span className={st.net >= 0 ? "pos" : "neg"}>{tl(st.net)}</span><span>Aylık net (30 gün)</span><span>{tl(st.net * 30)}</span><span>İşletme sayısı</span><span>{st.count}</span>
        {Object.entries(st.byType).map(([t, n]) => <><span>{SECTOR_MAP[t].name}</span><span>{n} adet</span></>)}</div>)}
      <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
    </div></div>
  );
}

/** İşletme kurma sihirbazı: 1 tür → 2 il → 3 il ekonomisi + maliyet + isim → onay. */
export function BuyWizard({ s, close, act, startCity }: { s: GameState; close: () => void; act: (r: E.Result, e?: React.MouseEvent, fx?: string) => boolean; startCity?: number }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [city, setCity] = useState<number | null>(startCity ?? null);
  const [q, setQ] = useState(""), [name, setName] = useState(""), [grp, setGrp] = useState(""), [sq, setSq] = useState("");
  const lvl = E.playerLevel(s.xp);
  const sec = type ? SECTOR_MAP[type] : null;
  const step = !sec ? 1 : !city ? 2 : 3;
  const ranked = useMemo(() => (type ? matchCity(q).map((c) => ({ c, p: E.projection(type, c.id) })).sort((a, b) => b.p.net - a.p.net) : []), [type, q]);
  const p = type && city ? E.projection(type, city) : null;
  const cmap = E.compMap(s);
  return (
    <div className="sheet-bg" onClick={close}><div className="sheet" onClick={(e) => e.stopPropagation()}>
      <SheetHead title={["", "İşletme türü", "İl seçimi", "Onay"][step]} sub={`Adım ${step} / 3`} close={() => (step === 3 ? setCity(null) : step === 2 ? setType(null) : close())} />
      {step === 1 && (<>
        <h3>Hangi işletmeyi kuracaksın?</h3>
        <input className="txt" placeholder={`Sektör ara (${SECTORS.length} sektör)`} value={sq} onChange={(e) => setSq(e.target.value)} />
        <div className="chips" style={{ margin: "8px 0" }}>{["", "Perakende", "Oto", "Sağlık", "Üretim", "Hizmet"].map((g) => <button key={g} className={"pillbtn" + (grp === g ? " on" : "")} onClick={() => setGrp(g)}>{g || "Tümü"}</button>)}</div>
        {SECTORS.filter((x) => (!grp || (x.group ?? "Perakende") === grp) && (!sq || x.name.toLocaleLowerCase("tr").includes(sq.toLocaleLowerCase("tr")))).sort((a, b) => a.reqLevel - b.reqLevel).map((x) => { const lock = lvl < x.reqLevel; return (
          <div key={x.id} className="lrow" style={{ opacity: lock ? 0.55 : 1, cursor: "pointer" }} onClick={() => !lock && setType(x.id)}>
            <span className="sp"><b>{x.name}</b><br /><small style={{ color: "var(--mut)" }}>{lock ? `Oyuncu seviyesi ${x.reqLevel} gerekli` : `${tl(x.cost)} (il ile değişir) · risk ${x.risk} · ${x.minStaff}+ ${x.role ?? "personel"}${x.license ? " · sanal ruhsat" : ""}`}</small></span><b>›</b></div>); })}
        <div style={{ height: 10 }} /><button className="btn ghost full" onClick={close}>Kapat</button>
      </>)}
      {step === 2 && sec && (<>
        <h3>{sec.name} ilini seç</h3><div style={{ color: "var(--mut)", marginBottom: 6 }}>"{sec.name}nızı hangi şehirde açmak istiyorsunuz?" Konumun gerçek yerinle ilgisi yoktur; 81 ilden istediğini seçebilirsin. Liste tahmini günlük net kâra göre sıralıdır.</div>
        <input className="txt" placeholder="İl ara" value={q} onChange={(e) => setQ(e.target.value)} /><div style={{ height: 8 }} />
        {ranked.slice(0, 81).map(({ c, p: pr }) => { const n = cmap.get(`${c.id}:${type}`) ?? 0; return (
          <div key={c.id} className="lrow" style={{ cursor: "pointer" }} onClick={() => setCity(c.id)}>
            <span className="pos-n">{plateStr(c.id)}</span>
            <span className="sp"><b>{c.name}</b>{n > 0 && <small className="tag">{n} şuben var</small>}<br /><small style={{ color: "var(--mut)" }}>kuruluş {tl(pr.setup)} · ciro {tl(pr.gross)} · gider {tl(pr.opex + pr.salary)}</small></span>
            <b className={pr.net >= 0 ? "pos" : "neg"}>{tl(pr.net)}/gün</b></div>); })}
        <div style={{ height: 10 }} /><button className="btn ghost full" onClick={() => setType(null)}>Geri</button>
      </>)}
      {step === 3 && sec && p && city && (<>
        <h3>{sec.name} · {CITY_MAP[city].name}</h3>
        <div className="kv">
          <span>Kuruluş maliyeti</span><span>{tl(p.setup)}</span>
          <span>İşe alma maliyeti (min {sec.minStaff} personel)</span><span>{s.businesses.length === 0 ? "ücretsiz (ilk personel hediye)" : tl(p.hire)}</span>
          <span>İlk aylık maaş gideri</span><span>{tl(p.firstMonthSalary)}</span>
          <span>Gerekli stok</span><span>Bu sürümde stok sistemi yok (gider içine dahil)</span>
          <span>Personel rolü</span><span>{sec.role ?? "Genel işçi"}{sec.license ? " · kurgusal ruhsat (kuruluşa dahil)" : ""}</span>
          <span>Gerekli ekipman</span><span>{sec.equipment} (kuruluş fiyatına dahil)</span>
          <span>Minimum işletme sermayesi</span><span className={s.money >= p.minCapital ? "pos" : "neg"}>{tl(s.businesses.length === 0 ? p.setup + p.firstMonthSalary : p.minCapital)}</span>
          <span>Tahmini günlük ciro</span><span>{tl(p.gross)}</span>
          <span>Tahmini günlük gider (işletme + maaş)</span><span>{tl(p.opex + p.salary)}</span>
          <span>Tahmini günlük net kâr</span><span className={p.net >= 0 ? "pos" : "neg"}>{tl(p.net)}</span>
          <span>Geri dönüş</span><span>~{p.payback} oyun günü</span>
          <span>İlde rekabet</span><span>{cmap.get(`${city}:${type}`) ?? 0} aynı tür şuben var{(cmap.get(`${city}:${type}`) ?? 0) > 0 ? " (müşteri paylaşımı kârı biraz düşürür)" : ""}</span>
        </div>
        {s.money < p.setup + (s.businesses.length === 0 ? 0 : p.hire) && <div className="warn">⚠ Nakdin yetersiz; personel alamayıp zarar etmemek için işe alma parasını da bırak.</div>}
        {!online() && s.money < p.setup && K.unlockStatus(s).open && (() => { const short = Math.max(1000, Math.ceil((p.setup - s.money) / 100) * 100), q = K.quoteLoan(s, "isletme", short, 12); return (
          <div className="note"><b>Nakdin {tl(p.setup - s.money)} eksik.</b> Seçenekler: para biriktir, daha ucuz işletme seç{q.ok ? " ya da işletme kredisi kullan (zorunlu değil):" : "."}
            {q.ok && <><div className="items"><div className="item"><span>Kredi (12 ay)</span><b>{tl(q.principal)}</b></div><div className="item"><span>Toplam geri ödeme</span><b>{tl(q.total)}</b></div><div className="item"><span>Aylık taksit (otomatik)</span><b>{tl(q.inst)}</b></div></div>
              <ConfirmBtn cls="btn full" label="Krediyle kur" ask={`${tl(q.principal)} kredi çekilip işletme kurulsun mu? 12 ayda ${tl(q.total)} otomatik ödenir.`} onYes={(e) => { if (act(K.buyOnCredit(s, sec.id, city, name), e)) close(); }} /></>}
            {!q.ok && <small style={{ display: "block", color: "var(--mut)" }}>{q.err[0]}</small>}</div>); })()}
        <div style={{ height: 8 }} /><input className="txt" placeholder={`Şube adı (varsayılan: ${E.branchName(s, sec.id, city)})`} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <div style={{ height: 10 }} />
        <div className="row"><button className="btn ghost" onClick={() => setCity(null)}>Geri</button>
          {online() ? <button className="btn gold sp" disabled={busy} onClick={async () => { setBusy(true); setErr(""); try { const q: any = await api(`/v1/lease/quote?sector=${sec.id}&city=${city}&tier=1&zone=standart`); if (!q.ok) throw new Error(q.reasons?.[0] ?? "Kiralanamaz"); await api("/v1/lease/sign", "POST", { key: "ls-" + Math.random().toString(36).slice(2, 14), sector: sec.id, city, tier: 1, zone: "standart", name: name || undefined, accept_total: Math.round(q.total * 100) }); close(); } catch (e: any) { setErr(e.message ?? "Hata"); setBusy(false); } }}>Kirala (depozito + ilk kira + kurulum)</button>
            : <button className="btn gold sp" onClick={(e) => { if (act(E.buyBusiness(s, sec.id, city, name), e, `-${tl(p.setup)}`)) close(); }}>Onayla ve kur · {tl(p.setup)}</button>}</div>
        {online() ? <small style={{ display: "block", color: "var(--mut)" }}>Sunucu bağlıyken işletmeler satın alınmaz, kiralanır: kira her 30 oyun gününde (30 gerçek dk = 1 gün) tahsil edilir; depozito kapatınca iade edilir. {err && <b className="neg">{err}</b>}</small> : <small style={{ display: "block", color: "var(--mut)" }}>Yerel (çevrimdışı) mod: kira sözleşmesi sunucu ister; burada eski doğrudan kurulum açıktır.</small>}
      </>)}
    </div></div>
  );
}

/** Eski kayıtlardaki ilsiz işletmeler için ücretsiz, tek seferlik il seçimi. */
export function CityPickBanner({ s, act }: { s: GameState; act: (r: E.Result) => boolean }) {
  const list = E.cityless(s); const [open, setOpen] = useState(false); const [q, setQ] = useState(""); const [uid, setUid] = useState<string | null>(null);
  if (list.length === 0) return null;
  const cur = uid ? list.find((b) => b.uid === uid) : list[0];
  return (<div className="card adbox">
    <b>📍 İşletmelerin için il seç (ücretsiz, tek seferlik)</b>
    <div style={{ color: "var(--mut)", margin: "4px 0 8px" }}>{list.length} işletmen henüz bir ile bağlı değil. Seviye, personel ve paran aynen korunur; ili sonradan değiştiremezsin.</div>
    {!open ? <button className="btn gold full" onClick={() => setOpen(true)}>İl seç</button> : (<>
      <small className="k">{cur!.name}</small>
      <input className="txt" placeholder="İl ara" value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ maxHeight: 220, overflowY: "auto", marginTop: 6 }}>{matchCity(q).map((c) => <div key={c.id} className="lrow" style={{ cursor: "pointer" }} onClick={() => { if (act(E.assignCity(s, cur!.uid, c.id))) setUid(null); }}><span className="pos-n">{plateStr(c.id)}</span><b className="sp">{c.name}</b></div>)}</div></>)}
  </div>);
}
