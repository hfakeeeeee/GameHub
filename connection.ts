import { useState, useRef, useEffect } from "react";
import type { State } from "./shared";
type Snapshot = { state: State; hand: number[] };
export const initialCode =
  location.hash.match(/^#\/join\/([A-Z2-9]{6})$/)?.[1] || "";
export function useRoom() {
  const [data, set] = useState<Snapshot>();
  const [id, identify] = useState("");
  const [code, setCode] = useState("");
  const [busy, connect] = useState(false);
  const [error, warn] = useState("");
  const socket = useRef<WebSocket | null>(null);
  function stop(clear = true) {
    const ws = socket.current;
    socket.current = null;
    ws?.close();
    if (clear) sessionStorage.removeItem("room");
    history.replaceState(null, "", location.pathname);
    set(undefined);
    connect(false);
    setCode("");
    identify("");
  }
  function open(room: string, params: Record<string, unknown>) {
    warn("");
    connect(true);
    const base =
      import.meta.env.VITE_ROOM_URL || location.origin.replace(/^http/, "ws");
    const ws = new WebSocket(base + "/rooms/" + room);
    socket.current = ws;
    let token = sessionStorage.getItem("key" + room);
    let last = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - last > 25000) ws.close();
      else if (ws.readyState === 1) ws.send("ping");
    }, 8000);
    ws.onopen = () =>
      ws.send(
        JSON.stringify({
          ...params,
          token: params.action === "resume" ? token : null,
        }),
      );
    ws.onmessage = (ev) => {
      if (ws !== socket.current) return;
      last = Date.now();
      if (ev.data === "pong") return;
      const m = JSON.parse(ev.data);
      if (m.error) {
        warn(m.error);
        if (!m.state && ws.readyState !== 1) connect(false);
        return;
      }
      if (m.token) {
        token = m.token;
        sessionStorage.setItem("key" + room, m.token);
        sessionStorage.setItem("room", room);
        history.replaceState(null, "", "#/join/" + room);
        identify(m.id);
        setCode(room);
      }
      if (m.state) {
        connect(false);
        set(m);
        warn("");
      }
    };
    ws.onclose = (e) => {
      clearInterval(timer);
      if (ws !== socket.current) return;
      if (e.code === 4002) {
        warn("Chủ phòng đã mời bạn ra khỏi phòng.");
        stop();
        return;
      }
      if (e.code === 4000 || e.code === 4001 || e.code === 1000) {
        if (e.code === 4001) warn("Ghế này đã mở ở tab khác.");
        stop();
        return;
      }
      if (token && sessionStorage.room === room) {
        connect(true);
        setTimeout(() => {
          if (socket.current === ws) open(room, { action: "resume" });
        }, 1300);
      } else {
        stop();
        warn("Không kết nối được máy chủ. Hãy thử lại.");
      }
    };
  }
  useEffect(() => {
    if (initialCode && sessionStorage.room === initialCode)
      open(initialCode, { action: "resume" });
    return () => {
      socket.current?.close();
      socket.current = null;
    };
  }, []);
  function send(
    action: string,
    cards?: number[],
    extra: Record<string, unknown> = {},
  ) {
    const ws = socket.current;
    if (ws?.readyState === 1)
      ws.send(
        JSON.stringify({
          ...extra,
          action,
          version: data?.state.version,
          cards,
        }),
      );
    if (action === "leave") {
      sessionStorage.removeItem("key" + code);
      stop();
    }
  }
  return { data, id, code, busy, error, warn, open, send };
}
export type Room = ReturnType<typeof useRoom>;
