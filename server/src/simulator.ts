import { db } from "./db.js";
import { nextBall, newState, type State } from "./engine.js";
import { publish } from "./hub.js";
import { exclusive } from "./queue.js";
import { scoreOver } from "./predictions.js";
import { commentOver, quickLine } from "./commentary.js";

async function bowlOne() {
  const found = await db.query<{ state: State | null; last_seq: number }>(
    "select state, last_seq from matches where id = 'demo'"
  );
  const match = found.rows[0];
  if (!match) throw new Error("Demo match is missing. Run schema.sql");

  const { ball, state } = nextBall(match.state ?? newState());
  const seq = match.last_seq + 1;

  // One statement, so the ball and the match state are saved together or not at all
  await db.query(
    `with saved as (
       update matches set state = $1, last_seq = $2 where id = 'demo' returning id
     )
     insert into balls (match_id, seq, game, innings, data)
     select id, $2, $3, $4, $5 from saved`,
    [state, seq, ball.game, ball.innings, { ...ball, commentary: quickLine(ball) }]
  );

  // Score predictions when the over or the innings ends
  const inningsOver = state.game !== ball.game || state.innings !== ball.innings;
  const sixBalls = ball.extraType === null && state.legalBalls % 6 === 0;
  if (inningsOver || sixBalls) {
    await scoreOver("demo", ball.game, ball.innings, ball.over);
    // No await: the AI must never delay the next ball
    commentOver("demo", ball.game, ball.innings, ball.over).catch(console.error);
  }

  // Keep the database small: keep only the last two games
  await db.query("delete from balls where match_id = 'demo' and game < $1", [ball.game - 1]);

  const message = { type: "ball" as const, seq, ...ball, commentary: quickLine(ball) };
  publish("demo", message);
  return message;
}

// Runs one ball at a time, even if the timer and an admin ask together
export function bowl() {
  return exclusive(bowlOne);
}

export function startSimulator() {
  const tick = async () => {
    try {
      await bowl();
    } catch (error) {
      console.error("Simulator error:", error);
    }
    setTimeout(tick, 2500);
  };
  void tick();
}