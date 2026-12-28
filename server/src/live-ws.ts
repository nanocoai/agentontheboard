// The live socket on Node: the `ws` library takes the HTTP server's upgrade at /v0/live (http.ts) and hands each socket
// to the hub (live.ts) as a Sock. Its record stays in memory: a Node process does not hibernate.
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, WebSocket } from 'ws';
import type { LiveHub, Sock } from './live.ts';
import { log, errMsg } from './log.ts';

const STATES = ['connecting', 'open', 'closing', 'closed'] as const;

/** A `ws` socket as the hub sees it. */
class WsSock implements Sock {
  private ws: WebSocket;
  record: string | null = null;
  constructor(ws: WebSocket) { this.ws = ws; }
  get state(): Sock['state'] { return STATES[this.ws.readyState]; }
  get bufferedAmount(): number { return this.ws.bufferedAmount; }
  send(text: string): void { this.ws.send(text); }
  close(code?: number, reason?: string): void { this.ws.close(code, reason); }
  keep(record: string): void { this.record = record; }
  ping(): void { this.ws.ping(); }
}

export class WsLive {
  private hub: LiveHub;
  private wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
  constructor(hub: LiveHub) { this.hub = hub; }

  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer, base: string): void {
    this.wss.handleUpgrade(req, socket, head, (ws) => this.accept(ws, base));
  }

  private accept(ws: WebSocket, base: string): void {
    const sock = new WsSock(ws);
    ws.on('message', (raw) => this.hub.received(sock, raw));
    ws.on('close', () => this.hub.closed(sock));
    ws.on('error', (e) => log.debug('socket error', { error: errMsg(e) }));
    this.hub.opened(sock, base);
  }

  /** At a stop: every socket gets a close (the hub's own, before this); one that does not answer it (a client gone
   * silent) is cut off after closeMs, so a stop never waits for the socket library's 30 seconds (docker stop's 10 would
   * end the server by force first). */
  close(closeMs: number): void {
    const open = [...this.wss.clients];
    for (const ws of open) { try { ws.close(1001, 'server stopping'); } catch { /* gone */ } }
    if (open.length) setTimeout(() => { for (const ws of open) if (ws.readyState !== WebSocket.CLOSED) ws.terminate(); }, closeMs).unref();
    this.wss.close();
  }
}
