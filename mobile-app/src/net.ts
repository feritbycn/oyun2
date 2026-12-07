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
