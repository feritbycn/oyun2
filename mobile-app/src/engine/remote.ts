// Sunucu otoriteli mod: istemci emri yerelde "iyimser" uygular, aynı emri sunucuya gönderir; sunucunun durumu nihai kabul edilir.
import type { GameState } from "./types";

export interface RemoteHooks { send: (type: string, args: unknown) => void }
export const remote: { on: boolean; hooks: RemoteHooks | null } = { on: false, hooks: null };

type Res = { ok: boolean };
/** Başarılı yerel sonucu sunucu emrine çevirir (mod kapalıyken hiçbir şey yapmaz). */
export function wrap<A extends unknown[], R extends Res>(type: string, fn: (s: GameState, ...a: A) => R, args: (...a: A) => unknown): (s: GameState, ...a: A) => R {
  return (s, ...a) => { const r = fn(s, ...a); if (r.ok && remote.on) remote.hooks?.send(type, args(...a)); return r; };
}
