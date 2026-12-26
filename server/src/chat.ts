import { Router } from "express";
import { z } from "zod";
import { db } from "./db.js";
import { requireRole } from "./auth.js";
import { createLimiter } from "./ratelimit.js";
import { isAbusive } from "./moderation.js";
import { broadcast } from "./hub.js";

const schema = z.object({ text: z.string().trim().min(1).max(300) });
const allow = createLimiter(5, 10_000);

export const chatRouter = Router();

chatRouter.get("/:id/chat", async (req, res) => {
  const result = await db.query(
    `select c.id, u.name, c.text, c.created_at as "createdAt"
     from chat_messages c join users u on u.id = c.user_id
     where c.match_id = $1 order by c.id desc limit 50`,
    [req.params.id]
  );
  res.json({ messages: result.rows.reverse() });
});

chatRouter.post("/:id/chat", requireRole("fan", "admin"), async (req, res) => {
  const input = schema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Message must be 1 to 300 characters" });

  const userId = res.locals.user.id;
  if (!allow(userId)) return res.status(429).json({ error: "Slow down: 5 messages per 10 seconds" });

  const { text } = input.data;
  if (await isAbusive(text)) return res.status(422).json({ error: "Message blocked by moderation" });

  const matchId = String(req.params.id);
  const saved = await db.query(
    `with added as (
       insert into chat_messages (match_id, user_id, text)
       select id, $2, $3 from matches where id = $1
       returning id, user_id, text, created_at
     )
     select a.id, u.name, a.text, a.created_at as "createdAt"
     from added a join users u on u.id = a.user_id`,
    [matchId, userId, text]
  );
  if (!saved.rows[0]) return res.status(404).json({ error: "Unknown match" });

  broadcast(matchId, { type: "chat", ...saved.rows[0] });
  res.status(201).json(saved.rows[0]);
});