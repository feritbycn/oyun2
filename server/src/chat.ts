import type { FastifyInstance } from "fastify";
import websocket from "@fastify/websocket";
import type { WebSocket } from "ws";

export const ROOMS = ["genel", "ihale", "pazar"] as const;
export type RoomId = (typeof ROOMS)[number];
export const SHARD_SIZE = 50;
export const MAX_LEN = 120;
const HISTORY = 50;
const BAD = ["amk", "aq", "orospu", "piç", "sik", "yarrak", "göt", "ibne", "siktir", "mal", "gerizekalı"]; // kısa başlangıç listesi; yönetim panelinden genişletilebilir hale getirilecek

export function cleanName(raw: unknown): string {
  const s = String(raw ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 20);
  return s.length >= 2 ? s : "Patron";
}
export function filterText(raw: unknown): string {
  let s = String(raw ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
  for (const w of BAD) s = s.replace(new RegExp(`(^|[^\\p{L}])(${w})(?=$|[^\\p{L}])`, "giu"), (_m, p, x) => p + "*".repeat(x.length));
  return s;
}

export interface ChatMsg { id: number; name: string; text: string; ts: number }
interface Client { ws: WebSocket; name: string; room: RoomId; shard: number; verified: boolean; times: number[]; last: string }

export class ChatHub {
  clients = new Set<Client>();
  history = new Map<string, ChatMsg[]>();
  seq = 1;
  key = (r: RoomId, s: number) => `${r}:${s}`;
  members(r: RoomId, s: number) { return [...this.clients].filter((c) => c.room === r && c.shard === s); }
  pickShard(r: RoomId): number {
    for (let s = 1; ; s++) if (this.members(r, s).length < SHARD_SIZE) return s;
  }
  send(c: Client, o: unknown) { try { c.ws.send(JSON.stringify(o)); } catch { /* kapalı */ } }
  broadcast(r: RoomId, s: number, o: unknown) { for (const c of this.members(r, s)) this.send(c, o); }
  presence(r: RoomId, s: number) { this.broadcast(r, s, { t: "presence", users: this.members(r, s).length }); }
  join(c: Client, room: RoomId, shard?: number) {
    const old = this.clients.has(c) ? { r: c.room, s: c.shard } : null;
    c.room = room;
    c.shard = shard && shard >= 1 && this.members(room, shard).length < SHARD_SIZE ? shard : this.pickShard(room);
    this.clients.add(c);
    if (old) this.presence(old.r, old.s);
    this.send(c, { t: "joined", room, shard: c.shard, users: this.members(room, c.shard).length, history: this.history.get(this.key(room, c.shard)) ?? [] });
    this.presence(room, c.shard);
  }
  post(c: Client, raw: unknown, now = Date.now()): string | null {
    const text = filterText(raw);
    if (!text) return "Mesaj boş";
    c.times = c.times.filter((t) => now - t < 10_000);
    if (c.times.length && now - c.times[c.times.length - 1] < 1500) return "Çok hızlı yazıyorsun";
    if (c.times.length >= 5) return "Kısa sürede çok fazla mesaj";
    if (text === c.last) return "Aynı mesajı tekrar gönderemezsin";
    c.times.push(now); c.last = text;
    const m: ChatMsg = { id: this.seq++, name: c.name, text, ts: now };
    const k = this.key(c.room, c.shard), h = this.history.get(k) ?? [];
    h.push(m); if (h.length > HISTORY) h.shift(); this.history.set(k, h);
    this.broadcast(c.room, c.shard, { t: "msg", m });
    return null;
  }
  leave(c: Client) { if (this.clients.delete(c)) this.presence(c.room, c.shard); }
}

export async function chatPlugin(app: FastifyInstance) {
  await app.register(websocket, { options: { maxPayload: 2048 } });
  const hub = new ChatHub();
  app.get("/chat", { websocket: true }, (ws, req) => {
    const q = req.query as { name?: string; token?: string };
    let verified = false, name = cleanName(q.name);
    if (q.token) { try { app.jwt.verify(q.token); verified = true; } catch { /* anonim kalır */ } }
    const c: Client = { ws, name, room: "genel", shard: 1, verified, times: [], last: "" };
    hub.join(c, "genel");
    ws.on("message", (buf) => {
      let d: any; try { d = JSON.parse(String(buf)); } catch { return; }
      if (d?.t === "join" && (ROOMS as readonly string[]).includes(d.room)) hub.join(c, d.room, Number(d.shard) || undefined);
      else if (d?.t === "msg") { const err = hub.post(c, d.text); if (err) hub.send(c, { t: "err", error: err }); }
    });
    ws.on("close", () => hub.leave(c));
  });
}
