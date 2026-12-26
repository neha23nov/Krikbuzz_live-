// Pure cricket logic: no database, so it is easy to test.
export const TEAMS = [
  { name: "Mumbai Mavericks", players: ["Aarav", "Kabir", "Vivaan", "Reyansh", "Arjun", "Ishaan", "Dhruv", "Krish", "Neil", "Om", "Parth"] },
  { name: "Delhi Dynamos", players: ["Rohan", "Aditya", "Yash", "Laksh", "Ayaan", "Rudra", "Dev", "Harsh", "Jai", "Manav", "Nakul"] },
];

export type State = {
  game: number; innings: 1 | 2; legalBalls: number; runs: number; wickets: number;
  striker: number; nonStriker: number; target: number | null;
};

export type Ball = {
  game: number; innings: number; over: number; ball: number;
  battingTeam: string; batter: string; bowler: string;
  runsBat: number; extras: number; extraType: "wide" | "noball" | null; wicket: boolean;
};

export function newState(game = 1): State {
  return { game, innings: 1, legalBalls: 0, runs: 0, wickets: 0, striker: 0, nonStriker: 1, target: null };
}

// Turn a random number (0 to 1) into a result
function outcome(r: number) {
  const ball = { runsBat: 0, extras: 0, extraType: null as Ball["extraType"], wicket: false };
  if (r < 0.04) return { ...ball, extras: 1, extraType: "wide" as const };
  if (r < 0.05) return { ...ball, extras: 1, extraType: "noball" as const };
  if (r < 0.10) return { ...ball, wicket: true };
  if (r < 0.42) return ball;
  if (r < 0.70) return { ...ball, runsBat: 1 };
  if (r < 0.79) return { ...ball, runsBat: 2 };
  if (r < 0.80) return { ...ball, runsBat: 3 };
  if (r < 0.92) return { ...ball, runsBat: 4 };
  return { ...ball, runsBat: 6 };
}

export function nextBall(s: State, random = Math.random): { ball: Ball; state: State } {
  const batting = TEAMS[s.innings - 1]!;
  const bowling = TEAMS[2 - s.innings]!;
  const o = outcome(random());
  const legal = o.extraType === null;
  const over = Math.floor(s.legalBalls / 6);

  const ball: Ball = {
    game: s.game, innings: s.innings, over: over + 1, ball: (s.legalBalls % 6) + 1,
    battingTeam: batting.name,
    batter: batting.players[s.striker]!,
    bowler: bowling.players[10 - (over % 5)]!,
    ...o,
  };

  // Work out the situation after this ball
  const n: State = { ...s };
  n.runs += o.runsBat + o.extras;
  if (legal) n.legalBalls += 1;
  if (o.wicket) {
    n.wickets += 1;
    n.striker = Math.max(n.striker, n.nonStriker) + 1;
  }
  if (o.runsBat % 2 === 1) [n.striker, n.nonStriker] = [n.nonStriker, n.striker];
  if (legal && n.legalBalls % 6 === 0) [n.striker, n.nonStriker] = [n.nonStriker, n.striker];

  // Has the innings ended?
  const chased = n.target !== null && n.runs >= n.target;
  if (n.wickets === 10 || n.legalBalls === 120 || chased) {
    const state = n.innings === 1
      ? { ...newState(n.game), innings: 2 as const, target: n.runs + 1 }
      : newState(n.game + 1);
    return { ball, state };
  }
  return { ball, state: n };
}