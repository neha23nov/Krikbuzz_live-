import { db } from "./db.js";
import { askAI } from "./llm.js";
import { broadcast, watchers } from "./hub.js";
import type { Ball } from "./engine.js";

// Instant line, so the feed never waits for the AI
export function quickLine(b: Ball) {
  if (b.wicket) return `${b.bowler} strikes, ${b.batter} is out!`;
  if (b.extraType) return `${b.bowler} bowls a ${b.extraType === "wide" ? "wide" : "no-ball"}.`;
  if (b.runsBat === 6) return `${b.batter} launches it for six!`;
  if (b.runsBat === 4) return `${b.batter} finds the boundary for four.`;
  if (b.runsBat === 0) return `${b.batter} gets no run off ${b.bowler}.`;
  return `${b.batter} takes ${b.runsBat} off ${b.bowler}.`;
}

// Reject lines that add numbers or events the ball data does not support
export function isSafe(line: string, b: Ball) {
  if (/\d|fifty|century|hundred|hat.?trick/i.test(line)) return false;
  if (/\bsix\b/i.test(line) && b.runsBat !== 6) return false;
  if (/\bfour\b|boundary/i.test(line) && b.runsBat !== 4) return false;
  if (/\bwicket\b|\bout\b|bowled|caught/i.test(line) && !b.wicket) return false;
  return line.length <= 160;
}

const RULES = `You write lively cricket commentary. For each ball in the JSON, write one short line.
Use only the facts given. Do not write digits, scores, records or how a batter was dismissed.
Reply with exactly one line per ball, in the same order, with no numbering.`;

export async function commentOver(matchId: string, game: number, innings: number, over: number) {
  if (watchers(matchId) === 0) return; // save the AI quota
  const result = await db.query<{ seq: number; data: Ball }>(
    `select seq, data from balls
     where match_id = $1 and game = $2 and innings = $3 and (data->>'over')::int = $4 order by seq`,
    [matchId, game, innings, over]
  );
  const facts = result.rows.map(({ data: b }) => ({
    batter: b.batter, bowler: b.bowler, runsOffBat: b.runsBat, extra: b.extraType, wicket: b.wicket,
  }));
  const reply = await askAI(RULES, JSON.stringify(facts));
  if (!reply) return;
  const lines = reply.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length !== result.rows.length) return;

  for (const [i, { seq, data }] of result.rows.entries()) {
    const text = lines[i]!;
    if (!isSafe(text, data)) continue;
    await db.query(
      "update balls set data = data || jsonb_build_object('commentary', $3::text) where match_id = $1 and seq = $2",
      [matchId, seq, text]
    );
    broadcast(matchId, { type: "commentary", seq, text });
  }
}