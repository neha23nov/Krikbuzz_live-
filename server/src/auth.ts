import { Router, type Request, type Response, type NextFunction } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "./db.js";

const secret = process.env.JWT_SECRET!;
if (!secret) throw new Error("JWT_SECRET is missing. Check server/.env");

type User = { id: string; email: string; name: string; role: "fan" | "admin" };

// 1. Rules for incoming data
const email = z.string().trim().toLowerCase().pipe(z.email());
const signupSchema = z.object({
  email,
  password: z.string().min(6).max(72),
  name: z.string().trim().min(1).max(50),
});
const loginSchema = z.object({ email, password: z.string().min(1) });

// 2. Make a token for a user
function session(user: User) {
  const token = jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: "7d" });
  return { token, user };
}

export const authRouter = Router();

// 3. Signup
authRouter.post("/signup", async (req, res) => {
  const input = signupSchema.safeParse(req.body);
  if (!input.success) {
    return res.status(400).json({ error: "Enter a valid email, name and a password of 6+ characters" });
  }
  const { email, password, name } = input.data;
  const hash = await bcrypt.hash(password, 10);

  const result = await db.query<User>(
    `insert into users (email, name, password_hash) values ($1, $2, $3)
     on conflict (email) do nothing
     returning id, email, name, role`,
    [email, name, hash]
  );
  if (!result.rows[0]) return res.status(409).json({ error: "Email already registered" });
  res.status(201).json(session(result.rows[0]));
});

// 4. Login
authRouter.post("/login", async (req, res) => {
  const input = loginSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "Enter email and password" });

  const result = await db.query<User & { password_hash: string | null }>(
    "select id, email, name, role, password_hash from users where email = $1",
    [input.data.email]
  );
  const row = result.rows[0];
  const ok = row?.password_hash && (await bcrypt.compare(input.data.password, row.password_hash));
  if (!ok) return res.status(401).json({ error: "Wrong email or password" });

  const { password_hash, ...user } = row;
  res.json(session(user));
});

// 5. Guard for protected paths
export function requireRole(...roles: User["role"][]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace("Bearer ", "");
    if (!token) return res.status(401).json({ error: "Please log in" });
    try {
      const payload = jwt.verify(token, secret) as { id: string; role: User["role"] };
      if (!roles.includes(payload.role)) return res.status(403).json({ error: "Not allowed" });
      res.locals.user = payload;
      next();
    } catch {
      res.status(401).json({ error: "Invalid or expired token" });
    }
  };
}