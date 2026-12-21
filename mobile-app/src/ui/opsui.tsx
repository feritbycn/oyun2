import { useEffect, useState } from "react";
import { api, online } from "../net";
import { advise } from "../engine/assistant";
import type { GameState } from "../engine/types";

export const APP_VERSION = "1.0.0";

/** Telemetri: yalnız iki anonim olay, cihaz başına bir kez gönderilir; sunucu yoksa sessizce atlanır. */
export function sendEvent(event: "tutorial_done" | "first_business") {
  if (!online()) return; const k = "pv-ev-" + event; try { if (localStorage.getItem(k)) return; } catch { return; }
  api("/v1/telemetry", "POST", { event }).then(() => { try { localStorage.setItem(k, "1"); } catch { /* */ } }).catch(() => {});
}

/** Bakım / zorunlu güncelleme ekranı. Sunucu yoksa ya da yanıt vermezse OYUNU ENGELLEMEZ (sahte bakım ekranı yok). */
export function useAppGate() {
  const [g, setG] = useState<{ maintenance: { on: boolean; message: string }; update: { required: boolean; available: boolean; reason: string | null; latest_version: string } } | null>(null);
  useEffect(() => { if (!online()) return; let off = false; const f = () => api<any>(`/v1/app/config?v=${APP_VERSION}`).then((r) => { if (!off) setG(r); }).catch(() => {}); f(); const t = setInterval(f, 120_000); return () => { off = true; clearInterval(t); }; }, []);
  return g;
}
export function GateOverlay({ g }: { g: NonNullable<ReturnType<typeof useAppGate>> }) {
  if (g.update.required) return <div className="sheet-bg" style={{ zIndex: 60, alignItems: "center" }}><div className="card" style={{ margin: 24 }}><h3>Güncelleme gerekli</h3><p>{g.update.reason}</p><p><small>Sürümün {APP_VERSION} · gereken en az sürüm yeni. Uygulamayı güncelleyip yeniden aç. İlerlemen sunucuda güvende.</small></p></div></div>;
  if (g.maintenance.on) return <div className="sheet-bg" style={{ zIndex: 60, alignItems: "center" }}><div className="card" style={{ margin: 24 }}><h3>Bakım çalışması</h3><p>{g.maintenance.message}</p><p><small>Verilerin korunuyor; bakım bitince otomatik devam edersin.</small></p></div></div>;
  return null;
}

/** Patron Asistanı: açıklamalı öneriler, hiçbir şeyi kendi yapmaz. */
export function AssistantCard({ s, go }: { s: GameState; go: (t: any) => void }) {
  const a = advise(s); const [open, setOpen] = useState<string | null>(null);
  if (!a.length) return null;
  return (
    <div className="card"><h4 style={{ margin: "0 0 6px" }}>Patron Asistanı</h4>
      {a.map((x) => (
        <div key={x.id} style={{ padding: "6px 0", borderTop: "1px solid var(--line, #0002)" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}><small style={{ color: x.level === "uyarı" ? "var(--bad, #e55)" : "var(--mut)" }}>{x.level}</small><b style={{ flex: 1 }}>{x.title}</b>
            <button className="btn ghost" onClick={() => setOpen(open === x.id ? null : x.id)}>Neden?</button>{x.go && <button className="btn ghost" onClick={() => go(x.go)}>Git</button>}</div>
          {open === x.id && <small style={{ display: "block", marginTop: 4 }}>{x.why}</small>}
        </div>))}
      <small style={{ color: "var(--mut)" }}>Öneriler kurallara dayanır, otomatik işlem yapılmaz.</small>
    </div>
  );
}

/** Destek: SSS, geri bildirim, hediye kodu, veri dışa aktarma, hesap silme. */
export function SupportPanel({ say }: { say: (m: string) => void }) {
  const [faq, setFaq] = useState<{ q: string; a: string }[]>([]); const [kind, setKind] = useState("bug"); const [text, setText] = useState(""); const [code, setCode] = useState(""); const [del, setDel] = useState(""); const [mine, setMine] = useState<any[]>([]);
  const load = () => { api<any>("/v1/faq").then((r) => setFaq(r.faq)).catch(() => {}); api<any>("/v1/feedback").then((r) => setMine(r.rows)).catch(() => {}); };
  useEffect(load, []);
  if (!online()) return <div className="card"><small>Destek, hediye kodu ve hesap işlemleri için sunucu bağlantısı gerekir.</small></div>;
  const run = async (f: () => Promise<any>, ok: string) => { try { await f(); say(ok); load(); } catch (e: any) { say(e?.message ?? "İşlem başarısız"); } };
  const exportMe = async () => { try { const d = await api<any>("/v1/me/export"); const url = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); const a = document.createElement("a"); a.href = url; a.download = "patronlar-verilerim.json"; a.click(); URL.revokeObjectURL(url); } catch (e: any) { say(e?.message ?? "Dışa aktarılamadı"); } };
  return (
    <>
      <div className="card"><h4>Hediye kodu</h4><div style={{ display: "flex", gap: 6 }}><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="KOD" maxLength={20} style={{ flex: 1 }} />
        <button className="btn" disabled={code.trim().length < 4} onClick={() => run(async () => { const r = await api<any>("/v1/gift/redeem", "POST", { code }); setCode(""); say(`Hediye: ${r.money ? r.money + " TL " : ""}${r.gold ? r.gold + " altın" : ""}`); }, "Kod kullanıldı — durumunu yenile")}>Kullan</button></div></div>
      <div className="card"><h4>Sık sorulanlar</h4>{faq.map((f) => <details key={f.q}><summary>{f.q}</summary><small>{f.a}</small></details>)}</div>
      <div className="card"><h4>Hata / öneri bildir</h4>
        <div className="seg small">{[["bug", "Hata"], ["idea", "Öneri"], ["question", "Soru"]].map(([k, l]) => <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}</div>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} rows={3} style={{ width: "100%" }} placeholder="Ne oldu? (5–1000 karakter)" />
        <button className="btn" disabled={text.trim().length < 5} onClick={() => run(async () => { await api("/v1/feedback", "POST", { kind, text, app_version: APP_VERSION }); setText(""); }, "Gönderildi, teşekkürler")}>Gönder</button>
        {mine.map((m) => <small key={m.id} style={{ display: "block" }}>#{m.id} {m.kind} · {m.status}{m.admin_note ? ` — ${m.admin_note}` : ""}</small>)}</div>
      <div className="card"><h4>Hesap ve veri</h4><button className="btn ghost" onClick={exportMe}>Verilerimi indir (JSON)</button>
        <p><small>Hesabı silmek geri alınamaz. Onay için HESABIMI SİL yaz.</small></p><input value={del} onChange={(e) => setDel(e.target.value)} placeholder="HESABIMI SİL" />
        <button className="btn danger" disabled={del !== "HESABIMI SİL"} onClick={() => run(async () => { await api("/v1/me", "DELETE", { confirm: del }); localStorage.clear(); location.reload(); }, "Hesap silindi")}>Hesabımı sil</button></div>
    </>
  );
}
