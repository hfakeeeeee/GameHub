// Local fan-out probe only. Not part of the deployed worker.
type Env = { BENCH: DurableObjectNamespace };
export default {
  fetch(req: Request, env: Env) {
    return env.BENCH.get(env.BENCH.idFromName("test")).fetch(req);
  },
};
export class Probe {
  constructor(private ctx: DurableObjectState) {}
  fetch() {
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  webSocketMessage(_: WebSocket, raw: string) {
    for (const client of this.ctx.getWebSockets()) client.send(raw);
  }
  webSocketClose(ws: WebSocket) {
    ws.close();
  }
}
