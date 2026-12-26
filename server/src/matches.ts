import { Router } from "express";
import { db } from "./db.js";
import { requireRole } from "./auth.js";
import { bowl } from "./simulator.js";

export const matchRouter = Router();

// 1. List matches
matchRouter.get("/", async (_req, res) => {
  const result = await db.query("select id, title from matches order by id");
  res.json({ matches: result.rows });
});

// 2. Every ball after a given seq
matchRouter.get("/:id/balls", async (req, res) => {
  const since = Number(req.query.since ?? 0);
  if (!Number.isInteger(since) || since < 0) return res.status(400).json({ error: "Invalid since" });

  const result = await db.query(
    "select seq, data from balls where match_id = $1 and seq > $2 order by seq",
    [req.params.id, since]
  );
  res.json({ balls: result.rows.map((r) => ({ type: "ball", seq: r.seq, ...r.data })) });
});

// 3. Score of the current innings, calculated from stored balls
matchRouter.get("/:id/scoreboard", async (req, res) => {
  const result = await db.query(
    `with latest as (
       select game, innings from balls where match_id = $1 order by seq desc limit 1
     )
     select b.game, b.innings,
       max(b.data->>'battingTeam') as team,
       sum((b.data->>'runsBat')::int + (b.data->>'extras')::int)::int as runs,
       count(*) filter (where (b.data->>'wicket')::boolean)::int as wickets,
       count(*) filter (where b.data->>'extraType' is null)::int as legal
     from balls b join latest l using (game, innings)
     where b.match_id = $1
     group by b.game, b.innings`,
    [req.params.id]
  );
  const s = result.rows[0];
  if (!s) return res.status(404).json({ error: "No balls yet" });

  res.json({
    game: s.game, innings: s.innings, team: s.team, runs: s.runs, wickets: s.wickets,
    overs: `${Math.floor(s.legal / 6)}.${s.legal % 6}`,
    runRate: s.legal ? Number(((s.runs * 6) / s.legal).toFixed(2)) : 0,
  });
});

// 4. Admin only: bowl one ball now
matchRouter.post("/:id/simulate", requireRole("admin"), async (req, res) => {
  if (req.params.id !== "demo") return res.status(404).json({ error: "Unknown match" });
  res.json(await bowl());
});