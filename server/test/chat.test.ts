import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import Fastify from "fastify";
import jwt from "@fastify/jwt";
import { chatPlugin, filterText, cleanName, ChatHub, SHARD_SIZE } from "../src/chat.js";

describe("sohbet filtreleri", () => {
  it("küfür maskelenir, uzunluk 120 ile sınırlı", () => {
    expect(filterText("selam amk dostum")).toBe("selam *** dostum");
    expect(filterText("a".repeat(500)).length).toBe(120);
    expect(cleanName("<b>x</b>")).toBe("bx/b");
    expect(cleanName("")).toBe("Patron");
  });
  it("hız sınırı ve tekrar engeli", () => {
    const hub = new ChatHub(); const sent: any[] = [];
    const c: any = { ws: { send: (s: string) => sent.push(JSON.parse(s)) }, name: "A", room: "genel", shard: 1, verified: false, times: [], last: "" };
    hub.join(c, "genel");
    expect(hub.post(c, "merhaba", 1000)).toBeNull();
    expect(hub.post(c, "ikinci", 1500)).toMatch(/hızlı/);
    expect(hub.post(c, "merhaba", 3000)).toMatch(/Aynı/);
    expect(hub.post(c, "ikinci", 3000)).toBeNull();
  });
  it("oda 50 kişiyi geçince yeni odaya yönlendirir", () => {
    const hub = new ChatHub();
    for (let i = 0; i < SHARD_SIZE; i++) hub.join({ ws: { send() {} }, name: "u", room: "genel", shard: 1, verified: false, times: [], last: "" } as any, "genel");
    const c: any = { ws: { send() {} }, name: "x", room: "genel", shard: 1, verified: false, times: [], last: "" };
    hub.join(c, "genel"); expect(c.shard).toBe(2);
  });
});
describe("websocket sohbet (uçtan uca)", () => {
  it("iki istemci mesajlaşır, geçmiş yeni gelene gönderilir", async () => {
    const app = Fastify(); await app.register(jwt, { secret: "x" }); await app.register(chatPlugin); await app.listen({ port: 0 });
    const port = (app.server.address() as any).port;
    const open = (name: string) => new Promise<{ ws: WebSocket; msgs: any[] }>((res) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/chat?name=${name}`); const msgs: any[] = [];
      ws.on("message", (b) => msgs.push(JSON.parse(String(b)))); ws.on("open", () => res({ ws, msgs }));
    });
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const a = await open("Ali"), b = await open("Veli"); await wait(100);
    a.ws.send(JSON.stringify({ t: "msg", text: "Selam patronlar" })); await wait(150);
    expect(b.msgs.some((m) => m.t === "msg" && m.m.name === "Ali" && m.m.text === "Selam patronlar")).toBe(true);
    const c = await open("Can"); await wait(100);
    expect(c.msgs.find((m) => m.t === "joined").history.length).toBe(1);
    a.ws.close(); b.ws.close(); c.ws.close(); await app.close();
  });
});
