# Krikbuzz Live

A real-time cricket match centre with a simulated match, over predictions, fan chat and AI features.

- **Live app:** https://krikbuzz-live-gi7y.vercel.app/
- **API health:** https://krikbuzz-live-s0eo.onrender.com/api/health

## Features
- Email signup and login, with `fan` and `admin` roles checked on the server
- Always-running demo match, one ball about every 2.5 seconds
- Live scoreboard and ball-by-ball feed over WebSockets
- Missed-ball replay after reconnecting
- Over predictions (0-5, 6-10, 11+) and a leaderboard
- Fan chat with a rate limit (5 messages per 10 seconds) and moderation
- AI commentary and "Ask the match"

## Architecture
Next.js (Vercel) <-> HTTPS and WebSocket <-> Node.js/Express (Render) <-> Postgres (Supabase)

The server also runs the match simulator and calls Groq for AI.

## Run locally
Needs Node.js 20 or newer and a Postgres database.

1. Run `server/schema.sql` in your database.
2. Create `server/.env`:

```
DATABASE_URL=your_postgres_connection_string
JWT_SECRET=a_long_random_string
GROQ_API_KEY=your_groq_key
```

3. Start the server:

```
cd server
npm install
npm run dev
```

4. In a second terminal, start the web app:

```
cd web
npm install
npm run dev
```

5. Open http://localhost:3000

Run only one server per database, because each server starts its own simulator.

## API
| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/signup`, `/api/auth/login` | Public |
| GET | `/api/matches` | Public |
| GET | `/api/matches/:id/balls?since=<seq>` | Public |
| GET | `/api/matches/:id/scoreboard` | Public |
| GET | `/api/matches/:id/leaderboard` | Public |
| GET | `/api/matches/:id/chat` | Public |
| GET | `/api/matches/:id/predictions/open` | Public |
| POST | `/api/matches/:id/predictions` | Logged in |
| POST | `/api/matches/:id/chat` | Logged in |
| POST | `/api/matches/:id/ask` | Logged in |
| POST | `/api/matches/:id/simulate` | Admin |
| WebSocket | `/ws?matchId=<id>&since=<seq>` | Public |

## Testing
```
cd server
npm test
node test-clients.mjs ws://localhost:4000
```
The second command connects 50 clients and checks for missing or repeated balls.

## Design decisions

### How a reconnecting fan gets missed balls
Every ball has an increasing `seq`. The client reconnects with the last one it saw. The server holds new balls aside, sends the missed ones from the database, then sends the held ones and skips duplicates.

### How the AI is stopped from inventing stats
- For questions, the AI only chooses the type of question. Code calculates every number from stored balls. Other questions are refused.
- Commentary lines are filtered for digits and for some events the ball does not support. This filter cannot catch every mistake.
- Each ball first gets a template line. AI lines replace them after the over, only while someone is watching, to stay within free limits.

### Prediction locking
Predictions and balls go through the same queue, so a ball cannot arrive between the lock check and the save.

### What breaks first at 100,000 fans
One server holds every WebSocket in memory and sends each ball in a loop, so it would fail first. A mass reconnect would also flood the database with replay queries. Next steps: several WebSocket servers with Redis pub/sub, a single separate simulator, a cache of recent balls, and a shared rate limiter.
