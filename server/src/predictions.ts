import { Router } from "express";
import { z } from "zod";
import { db } from "./db.js";
import { requireRole } from "./auth.js";
import { exclusive } from "./queue.js";
import { BUCKETS, pointsFor, type Bucket } from "./scoring.js";
import { newState, type State } from "./engine.js";

const schema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.enum(BUCKETS),
});

// The only over open for predictions: the next one with no ball bowled yet
async function openOver(matchId: string) {
  const found = await db.query<{ state: State | null }>("select state from matches where id = $1", [matchId]);
  if (!found.rows[0]) return null;
  const { game, innings } = found.rows[0].state ?? newState();
  const last = await db.query<{ over: number }>(
    `select coalesce(max((data->>'over')::int), 0) as over
     from balls where match_id = $1 and game = $2 and innings = $3`,
    [matchId, game, innings]
  );
  return { game, innings, over: last.rows[0]!.over + 1 };
}

// Called by the simulator when an over is finished
export async function scoreOver(matchId: string, game: number, innings: number, over: number) {
  const total = await db.query<{ runs: number }>(
    `select coalesce(sum((data->>'runsBat')::int + (data->>'extras')::int), 0)::int as runs
     from balls where match_id = $1 and game = $2 and innings = $3 and (data->>'over')::int = $4`,
    [matchId, game, innings, over]
  );
  const runs = total.rows[0]!.runs;
  await db.query(
    `update predictions set points = case bucket when $5 then $8::int when $6 then $9::int when $7 then $10::int end
     where match_id = $1 and game = $2 and innings = $3 and over_no = $4 and points is null`,
    [matchId, game, innings, over, ...BUCKETS, ...BUCKETS.map((b: Bucket) => pointsFor(b, runs))]
  );
}

export const predictionRouter = Router();

predictionRouter.get("/:id/predictions/open", async (req, res) => {
  const open = await openOver(String(req.params.id));
  if (!open) return res.status(404).json({ error: "Unknown match" });
  res.json(open);
});

predictionRouter.post("/:id/predictions", requireRole("fan", "admin"), async (req, res) => {
  const input = schema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Send innings, over and bucket" });
  const matchId = String(req.params.id);
  const { innings, over, bucket } = input.data;

  // Runs in the same queue as the balls, so no ball can land between check and save
  const [status, body] = await exclusive(async (): Promise<[number, object]> => {
    const open = await openOver(matchId);
    if (!open) return [404, { error: "Unknown match" }];
    if (open.innings !== innings || open.over !== over) {
      return [409, { error: "Predictions are locked for this over", open }];
    }
    const saved = await db.query(
      `insert into predictions (user_id, match_id, game, innings, over_no, bucket)
       values ($1, $2, $3, $4, $5, $6) on conflict do nothing returning id`,
      [res.locals.user.id, matchId, open.game, innings, over, bucket]
    );
    if (!saved.rows[0]) return [409, { error: "You already predicted this over" }];
    return [201, { game: open.game, innings, over, bucket }];
  });
  res.status(status).json(body);
});

predictionRouter.get("/:id/leaderboard", async (req, res) => {
  const result = await db.query(
    `select u.id as "userId", u.name, sum(p.points)::int as points
     from predictions p join users u on u.id = p.user_id
     where p.match_id = $1 and p.points is not null
     group by u.id, u.name order by points desc, u.name limit 50`,
    [req.params.id]
  );
  res.json({ leaderboard: result.rows.map((r, i) => ({ rank: i + 1, ...r })) });
});