import type { GameState } from "./types";
import { newGame, updateTasks } from "./economy";
const KEY = "patronlar-savasi-save-v1";
export function load(): GameState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    if (s.v !== 1 || !Array.isArray(s.businesses)) return null;
    return updateTasks({ ...newGame(s.name), ...s });
  } catch { return null; }
}
export function save(s: GameState) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* dolu/engelli */ } }
export function wipe() { try { localStorage.removeItem(KEY); } catch { /* */ } }
