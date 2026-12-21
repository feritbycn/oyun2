import { useEffect, useRef } from "react";
import { api, online } from "../net";
import { remote } from "../engine/remote";
import type { GameState } from "../engine/types";

type Say = (m: string, bad?: boolean) => void;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""));
const LOCAL_ONLY: (keyof GameState)[] = ["sound"];

/** Sunucu otoriteli mod: sunucuda hesap durumu yoksa yerel kayıt bir kez içe aktarılır; sonra emirler sunucuya gider, sunucunun durumu nihaidir.
 *  Sunucuya ulaşılamazsa emirler sırada bekler (aynı anahtarla tekrar denenir, çift uygulanmaz); yerel oyun iyimser devam eder. */
export function useAuthority(ready: boolean, getS: () => GameState | null, setS: (f: (x: GameState) => GameState) => void, say: Say) {
  const q = useRef<{ key: string; type: string; args: unknown }[]>([]), busy = useRef(false), started = useRef(false);
  useEffect(() => {
    if (!ready || !online() || started.current) return;
    started.current = true; let stop = false;
    const apply = (st: GameState) => setS((cur) => { const n = { ...st } as any; for (const k of LOCAL_ONLY) if (cur && (cur as any)[k] !== undefined) n[k] = (cur as any)[k]; return n; });
    const flush = async () => {
      if (busy.current) return; busy.current = true;
      try {
        while (q.current.length && !stop) {
          const c = q.current[0];
          try { const r = await api<{ state: GameState }>("/v1/game/cmd", "POST", c); q.current.shift(); if (!q.current.length) apply(r.state); }
          catch (e: any) {
            if (e?.status && e.status !== 401 && e.status < 500 && e.status !== 429) { q.current.shift(); say(`Sunucu işlemi reddetti: ${e.message}`, true); try { apply((await api<{ state: GameState }>("/v1/game/state")).state); } catch { /* */ } }
            else break;                                      // ağ/sunucu geçici hata: sırada kalır, sonra yeniden denenir
          }
        }
      } finally { busy.current = false; }
    };
    const init = async () => {
      try {
        let st: GameState;
        try { st = (await api<{ state: GameState }>("/v1/game/state")).state; }
        catch (e: any) { if (e?.status !== 404) throw e; const local = getS(); if (!local) return; st = (await api<{ state: GameState }>("/v1/game/import", "POST", { save: local })).state; }
        if (stop) return;
        apply(st); remote.hooks = { send: (type, args) => { q.current.push({ key: uid(), type, args }); void flush(); } }; remote.on = true;
      } catch { /* sunucu yok/çalışmıyor: yerel demo modunda devam */ }
    };
    void init();
    const id = setInterval(async () => {
      if (!remote.on) return; await flush();
      if (!q.current.length && !busy.current) { try { apply((await api<{ state: GameState }>("/v1/game/state")).state); } catch { /* */ } }
    }, 60_000);
    return () => { stop = true; clearInterval(id); remote.on = false; remote.hooks = null; started.current = false; };
  }, [ready, getS, setS, say]);
}
