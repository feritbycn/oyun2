import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tl } from "../engine/format";

/** Aşama 4/10: temalı bileşenler (yerel beyaz <select>, sayfa altında açılan onay kartı ve kontrolsüz karşılaştırma yerine). Hepsi portal ile body'ye çizilir: kaydırma konumundan bağımsız, gerçek ortalanmış. */
function useLock(on: boolean, onEsc?: () => void) {
  useEffect(() => {
    if (!on) return; const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onEsc?.(); }; window.addEventListener("keydown", k);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", k); };
  }, [on, onEsc]);
}

export type Opt = { v: string; l: string; disabled?: boolean; hint?: string };
/** Temalı seçim kutusu: düğme + alttan açılan liste (role=listbox). */
export function Picker({ label, value, options, onChange }: { label: string; value: string; options: Opt[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false); useLock(open, () => setOpen(false)); const cur = options.find((o) => o.v === value);
  return <>
    <button type="button" className="pk-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(true)}><small>{label}</small><span>{cur?.l ?? "Seç"}</span><i aria-hidden>▾</i></button>
    {open && createPortal(<div className="pk-bg" onClick={() => setOpen(false)}><div className="pk-list" role="listbox" aria-label={label} onClick={(e) => e.stopPropagation()}>
      <div className="pk-head"><b>{label}</b><button type="button" className="pk-x" aria-label="Kapat" onClick={() => setOpen(false)}>✕</button></div>
      {options.map((o) => <button type="button" key={o.v} role="option" aria-selected={o.v === value} disabled={o.disabled} className={"pk-opt" + (o.v === value ? " on" : "")} onClick={() => { onChange(o.v); setOpen(false); }}><span>{o.l}</span>{o.hint && <small>{o.hint}</small>}{o.v === value && <em>✓</em>}</button>)}
    </div></div>, document.body)}
  </>;
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} className={"sw" + (on ? " on" : "")} onClick={() => onChange(!on)}><span className="sw-t"><span className="sw-k" /></span><span>{label}</span></button>;
}

export interface Ask {
  title: string; sub?: string; img?: string; level?: string; unit?: number; qty?: number; total: number; sell?: boolean; monthly: number; yearly?: number; capNote?: string; extra?: string[]; run: () => void; okLabel?: string;
}
/** Gerçek ortalanmış onay penceresi. Onayla'ya çift dokunuş tek işlem yapar (kilit + hemen kapanır; sunucuda idempotency anahtarı ayrıca korur). */
export function ConfirmModal({ ask, balance, onClose }: { ask: Ask; balance: number; onClose: () => void }) {
  const lock = useRef(false); useLock(true, onClose); const [bad, setBad] = useState(false);
  const after = ask.sell ? balance + ask.total : balance - ask.total, short = !ask.sell && after < 0, yearly = ask.yearly ?? ask.monthly * 12;
  const go = () => { if (lock.current || short) return; lock.current = true; onClose(); ask.run(); };
  const row = (k: string, v: ReactNode, cls = "") => <div className={"cm-row " + cls}><span>{k}</span><b>{v}</b></div>;
  return createPortal(<div className="cm-bg" role="presentation" onClick={onClose}><div className="cm" role="dialog" aria-modal="true" aria-label={ask.title} onClick={(e) => e.stopPropagation()}>
    {ask.img && !bad && <img className="cm-img" src={`./${ask.img}`} alt={ask.title} onError={() => setBad(true)} />}
    <h3>{ask.title}</h3>{(ask.level || ask.sub) && <small className="cm-sub">{[ask.level, ask.sub].filter(Boolean).join(" · ")}</small>}
    <div className="cm-rows">
      {ask.unit !== undefined && row("Birim fiyat", tl(ask.unit))}{ask.qty !== undefined && row("Adet", ask.qty)}
      {row(ask.sell ? "Eline geçecek (net)" : "Toplam tutar", tl(ask.total), "tot")}
      {row("Mevcut bakiye", tl(balance))}{row("İşlem sonrası bakiye", tl(after), short ? "neg" : "")}
      {row(ask.sell ? "Aylık gider azalışı" : "Aylık gider artışı", tl(ask.monthly))}{row(ask.sell ? "Yıllık gider azalışı" : "Yıllık gider artışı", tl(yearly))}
      {ask.capNote && row("Garaj kapasitesi", ask.capNote)}{ask.extra?.map((x) => <div key={x} className="cm-note">{x}</div>)}
    </div>
    {short && <div className="warn">Yetersiz harcanabilir bakiye: {tl(-after)} eksik.</div>}
    <div className="cm-btns"><button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button><button type="button" className="btn gold" disabled={short} onClick={go}>{ask.okLabel ?? "Onayla"}</button></div>
  </div></div>, document.body);
}

export interface CmpItem { id: string; title: string; img?: string; rows: [string, string][] }
/** Karşılaştırma: ayrı pencere (liste altında değil), yan yana iki varlık. */
export function CompareModal({ items, onClose, onClear }: { items: CmpItem[]; onClose: () => void; onClear: () => void }) {
  useLock(true, onClose);
  return createPortal(<div className="cm-bg" role="presentation" onClick={onClose}><div className="cm wide" role="dialog" aria-modal="true" aria-label="Karşılaştırma" onClick={(e) => e.stopPropagation()}>
    <h3>Karşılaştırma</h3>
    <div className="cmp" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>{items.map((it) => <div key={it.id} className="cmp-c">{it.img && <img src={`./${it.img}`} alt={it.title} />}<b>{it.title}</b>{it.rows.map(([k, v]) => <div key={k} className="cm-row"><span>{k}</span><b>{v}</b></div>)}</div>)}</div>
    <div className="cm-btns"><button type="button" className="btn ghost" onClick={onClear}>Seçimi temizle</button><button type="button" className="btn" onClick={onClose}>Kapat</button></div>
  </div></div>, document.body);
}

/** Dört ayrı alan: fiyat · seviye · kapasite · aylık gider. Uzun gider açıklamaları "Gider detayları" bölümüne gider. */
export function Stats({ items }: { items: [string, string][] }) {
  return <div className="stats">{items.map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>;
}
