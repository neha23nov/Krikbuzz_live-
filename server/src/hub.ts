import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { db } from "./db.js";

type BallMessage = { type: "ball"; seq: number };
type Client = { socket: WebSocket; matchId: string; lastSeq: number; waiting: BallMessage[] | null };

const clients = new Set<Client>();

function send(client: Client, ball: BallMessage) {
  if (ball.seq <= client.lastSeq) return; // already sent
  if (client.socket.readyState !== WebSocket.OPEN) return;
  client.socket.send(JSON.stringify(ball));
  client.lastSeq = ball.seq;
}

// Called by the simulator after a ball is saved
export function publish(matchId: string, ball: BallMessage) {
  for (const client of clients) {
    if (client.matchId !== matchId) continue;
    if (client.waiting) client.waiting.push(ball);
    else send(client, ball);
  }
}

// For messages that are not balls, such as chat
export function broadcast(matchId: string, message: object) {
  const text = JSON.stringify(message);
  for (const { socket, matchId: id } of clients) {
    if (id === matchId && socket.readyState === WebSocket.OPEN) socket.send(text);
  }
}

export function watchers(matchId: string) {
  return [...clients].filter((c) => c.matchId === matchId).length;
}

async function catchUp(client: Client) {
  const result = await db.query(
    "select seq, data from balls where match_id = $1 and seq > $2 order by seq",
    [client.matchId, client.lastSeq]
  );
  for (const row of result.rows) send(client, { type: "ball", seq: row.seq, ...row.data });
  // Then the balls that arrived while we were reading the database
  for (const ball of client.waiting ?? []) send(client, ball);
  client.waiting = null;
}

export function attachHub(server: Server) {
  const wss = new WebSocketServer({ server, path: "/ws" });
  const alive = new WeakSet<WebSocket>();

  wss.on("connection", (socket, request) => {
    const params = new URL(request.url ?? "", "http://localhost").searchParams;
    const matchId = params.get("matchId");
    const since = Number(params.get("since") ?? 0);
    if (!matchId || !Number.isInteger(since) || since < 0) {
      return socket.close(1008, "Invalid matchId or since");
    }

    // Join the list first, so no ball is lost during catch-up
    const client: Client = { socket, matchId, lastSeq: since, waiting: [] };
    clients.add(client);
    alive.add(socket);

    socket.on("pong", () => alive.add(socket));
    socket.on("error", () => socket.terminate());
    socket.on("close", () => clients.delete(client));

    catchUp(client).catch((error) => {
      console.error("Catch-up failed:", error);
      socket.close(1011, "Try again");
    });
  });

  // Every 30 seconds, drop connections that stopped answering
  setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) socket.terminate();
      else {
        alive.delete(socket);
        socket.ping();
      }
    }
  }, 30_000);
}