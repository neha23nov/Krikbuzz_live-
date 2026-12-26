import express from "express";
import cors from "cors";
import { db } from "./db.js";
import { authRouter, requireRole } from "./auth.js";
import { matchRouter } from "./matches.js";
import { predictionRouter } from "./predictions.js";
import { chatRouter } from "./chat.js";
import { askRouter } from "./ask.js";
import { startSimulator } from "./simulator.js";
import { attachHub } from "./hub.js";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

// Must come before all the routes
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(",") ?? "*" }));
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/health/db", async (_req, res) => {
  try {
    await db.query("select 1 from users limit 1");
    res.json({ database: "ok" });
  } catch (error) {
    console.error(error);
    res.status(503).json({ database: "down" });
  }
});

app.use("/api/auth", authRouter);
app.use("/api/matches", matchRouter);
app.use("/api/matches", predictionRouter);
app.use("/api/matches", chatRouter);
app.use("/api/matches", askRouter);

app.get("/api/admin/ping", requireRole("admin"), (_req, res) => {
  res.json({ message: "Hello admin" });
});

const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  startSimulator();
});

attachHub(server);