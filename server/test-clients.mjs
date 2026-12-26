import WebSocket from "ws";

const base = process.argv[2] ?? "ws://localhost:4000";
const COUNT = 50;
const times = new Map(); // seq -> arrival times
const seen = Array.from({ length: COUNT }, () => []);

const sockets = seen.map((list, i) => {
  const ws = new WebSocket(`${base}/ws?matchId=demo&since=0`);
  ws.on("message", (raw) => {
  const { type, seq } = JSON.parse(raw);
if (type !== "ball") return;
    list.push(seq);
    if (!times.has(seq)) times.set(seq, []);
    times.get(seq).push(Date.now());
  });
  ws.on("error", (e) => console.log("client", i, e.message));
  return ws;
});

setTimeout(() => {
  sockets.forEach((ws) => ws.close());
  const noGaps = seen.every((l) => l.length && l.every((s, i) => i === 0 || s === l[i - 1] + 1));
  const newest = [...times.keys()].sort((a, b) => b - a).slice(0, 3);
  const spread = Math.max(...newest.map((s) => Math.max(...times.get(s)) - Math.min(...times.get(s))));
  console.log({ clients: COUNT, noGapsOrRepeats: noGaps, widestSpreadMs: spread });
  process.exit(0);
}, 12000);