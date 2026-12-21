import { useEffect, useRef, useState } from "react";

const KEY = "patronlar-server-url";
export function serverUrl(): string {
  try { const v = localStorage.getItem(KEY); if (v) return v; } catch { /* */ }
  return (import.meta.env.VITE_SERVER_URL as string | undefined) ?? "";
}
export function setServerUrl(v: string) { try { v ? localStorage.setItem(KEY, v.trim()) : localStorage.removeItem(KEY); } catch { /* */ } }

export interface ChatMsg { id: number; name: string; text: string; ts: number }
export type ChatStatus = "offline" | "connecting" | "live" | "error";

/** Gerçek sunucuya bağlanan sohbet istemcisi. Sunucu adresi yoksa bağlanmaz (sahte mesaj üretilmez). */
export function useChat(active: boolean, name: string, room: string) {
  const [status, setStatus] = useState<ChatStatus>("offline");
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [users, setUsers] = useState(0);
  const [shard, setShard] = useState(1);
  const [error, setError] = useState("");
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    const base = serverUrl();
    if (!active || !base) { setStatus("offline"); return; }
    let closed = false;
    setStatus("connecting"); setMsgs([]); setError("");
    const url = base.replace(/\/+$/, "").replace(/^http/, "ws") + `/chat?name=${encodeURIComponent(name)}`;
    let sock: WebSocket;
    try { sock = new WebSocket(url); } catch { setStatus("error"); setError("Adres geçersiz"); return; }
    ws.current = sock;
    sock.onopen = () => sock.send(JSON.stringify({ t: "join", room }));
    sock.onmessage = (e) => {
      const d = JSON.parse(String(e.data));
      if (d.t === "joined") { setStatus("live"); setMsgs(d.history); setUsers(d.users); setShard(d.shard); }
      else if (d.t === "msg") setMsgs((m) => [...m.slice(-99), d.m]);
      else if (d.t === "presence") setUsers(d.users);
      else if (d.t === "err") { setError(d.error); setTimeout(() => setError(""), 2500); }
    };
    sock.onerror = () => { if (!closed) { setStatus("error"); setError("Sunucuya bağlanılamadı"); } };
    sock.onclose = () => { if (!closed) setStatus((s) => (s === "live" ? "error" : s)); };
    return () => { closed = true; sock.close(); ws.current = null; };
  }, [active, name, room]);

  const send = (text: string) => { if (ws.current?.readyState === 1) ws.current.send(JSON.stringify({ t: "msg", text })); };
  return { status, msgs, users, shard, error, send };
}

// ---------- sunucu API (hesap, sıralama, klan, aktarma) ----------
const DEV = "patronlar-device", TOK = "patronlar-token";
export const online = () => !!serverUrl();
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* */ } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { /* */ } } };
export function deviceId(): string {
  let d = ls.get(DEV);
  if (!d) { d = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join(""); ls.set(DEV, d); }
  return d;
}
async function http(path: string, method: string, body: unknown, token?: string): Promise<{ status: number; json: any }> {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(serverUrl().replace(/\/+$/, "") + path, { method, signal: ctl.signal, headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, json: await r.json().catch(() => ({})) };
  } finally { clearTimeout(to); }
}
async function login(): Promise<string> {
  const r = await http("/v1/auth/guest", "POST", { device_id: deviceId() });
  if (r.status !== 200) throw new Error(r.json.error || "Giriş başarısız");
  ls.set(TOK, r.json.token); return r.json.token;
}
/** Oturum açık değilse misafir olarak giriş yapar; 401'de bir kez yeniden dener. */
export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  if (!online()) throw new Error("Sunucu adresi ayarlı değil");
  let tok = ls.get(TOK) || (await login());
  let r = await http(path, method, body, tok);
  if (r.status === 401) { tok = await login(); r = await http(path, method, body, tok); }
  if (r.status >= 400) throw Object.assign(new Error(r.json.error || `Sunucu hatası (${r.status})`), { status: r.status });
  return r.json as T;
}
/** Aktarma kodu ile bu cihazı mevcut hesaba bağlar. */
export async function transferLogin(code: string): Promise<{ name: string | null; has_cloud_save: boolean }> {
  const r = await http("/v1/auth/transfer", "POST", { code: code.trim().toUpperCase(), device_id: deviceId() });
  if (r.status !== 200) throw new Error(r.json.error || "Kod kabul edilmedi");
  ls.set(TOK, r.json.token); return { name: r.json.name, has_cloud_save: r.json.has_cloud_save };
}
