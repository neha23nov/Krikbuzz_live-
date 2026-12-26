import type { Ball } from "./engine.js";

export const INTENTS = ["score", "top_scorer", "top_wicket_taker", "player_runs", "sixes", "fours", "unsupported"] as const;
export type Intent = (typeof INTENTS)[number];

export const REFUSAL = "I can't answer that from the match data.";

function totals(balls: Ball[], key: "batter" | "bowler", value: (b: Ball) => number) {
  const map = new Map<string, number>();
  for (const b of balls) map.set(b[key], (map.get(b[key]) ?? 0) + value(b));
  const best = Math.max(0, ...map.values());
  return { map, best, names: [...map].filter(([, v]) => v === best).map(([n]) => n).join(" and ") };
}

// balls = all balls of the current game. Every number here comes from them.
export function answer(intent: Intent, balls: Ball[], player?: string) {
  const latest = balls.at(-1);
  if (!latest) return "No balls have been bowled yet.";

  if (intent === "score") {
    const now = balls.filter((b) => b.innings === latest.innings);
    const runs = now.reduce((s, b) => s + b.runsBat + b.extras, 0);
    const wickets = now.filter((b) => b.wicket).length;
    const legal = now.filter((b) => !b.extraType).length;
    return `${latest.battingTeam} are ${runs}/${wickets} after ${Math.floor(legal / 6)}.${legal % 6} overs.`;
  }
  if (intent === "top_scorer") {
    const t = totals(balls, "batter", (b) => b.runsBat);
    return t.best ? `Top scorer in this match: ${t.names}, with ${t.best} runs.` : "No runs off the bat yet.";
  }
  if (intent === "top_wicket_taker") {
    const t = totals(balls, "bowler", (b) => (b.wicket ? 1 : 0));
    return t.best ? `Most wickets in this match: ${t.names}, with ${t.best}.` : "No wickets yet.";
  }
  if (intent === "player_runs" && player) {
    const faced = balls.filter((b) => b.batter.toLowerCase() === player.toLowerCase());
    if (!faced.length) return `${REFUSAL} That player has not batted in this match.`;
    return `${faced[0]!.batter} has ${faced.reduce((s, b) => s + b.runsBat, 0)} runs in this match.`;
  }
  if (intent === "sixes" || intent === "fours") {
    const runs = intent === "sixes" ? 6 : 4;
    return `There have been ${balls.filter((b) => b.runsBat === runs).length} ${intent} in this match.`;
  }
  return REFUSAL;
}