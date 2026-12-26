"use client";
import { useState } from "react";
import { Ask, Chat, Login, Predict } from "@/components/Panels";
import { saveSession, useSession } from "@/lib/api";
import { useMatch, type Ball } from "@/lib/useMatch";

function label(b: Ball) {
  if (b.wicket) return "W";
  if (b.extraType === "wide") return "Wd";
  if (b.extraType === "noball") return "Nb";
  return String(b.runsBat);
}

// Ball colour: red for wicket, purple for six, green for four
function colour(b: Ball) {
  if (b.wicket) return "bg-red-600 text-white";
  if (b.runsBat === 6) return "bg-violet-600 text-white";
  if (b.runsBat === 4) return "bg-emerald-500 text-black";
  if (b.extraType) return "bg-amber-400 text-black";
  return "bg-slate-700 text-white";
}

export default function Home() {
  const { balls, online, chat } = useMatch("demo");
  const session = useSession();
  const [tab, setTab] = useState("Feed");
  const latest = balls.at(-1);

  if (!latest) {
    return (
      <main className="mx-auto max-w-md p-8 text-center" role="status">
        {online ? "Waiting for the first ball…" : "Connecting to the match…"}
      </main>
    );
  }

  const runs = balls.reduce((sum, b) => sum + b.runsBat + b.extras, 0);
  const wickets = balls.filter((b) => b.wicket).length;
  const legal = balls.filter((b) => !b.extraType).length;
  const overs = `${Math.floor(legal / 6)}.${legal % 6}`;
  const runRate = legal ? ((runs * 6) / legal).toFixed(2) : "0.00";
  const thisOver = balls.filter((b) => b.over === latest.over);

  return (
    <main className="mx-auto max-w-md space-y-4 p-4">
      <header className="flex items-center justify-between">
        <p className="text-lg font-bold">🏏 Krikbuzz Live</p>
        <p role="status" className={`rounded-full px-3 py-1 text-xs font-bold ${online ? "bg-red-600" : "bg-amber-400 text-black"}`}>
          {online ? "● LIVE" : "Reconnecting…"}
        </p>
      </header>

      <section className="rounded-2xl bg-gradient-to-br from-emerald-600 to-sky-800 p-5 shadow-lg">
        <h1 className="text-sm opacity-90">{latest.battingTeam} · Innings {latest.innings}</h1>
        <p aria-live="polite" className="text-5xl font-extrabold tabular-nums">
          {runs}<span className="text-3xl opacity-80">/{wickets}</span>
        </p>
        <p className="text-sm opacity-90">Overs {overs} · Run rate {runRate}</p>
        <div className="mt-4 border-t border-white/20 pt-3">
          <p className="mb-2 text-xs opacity-80">This over</p>
          <div className="flex flex-wrap gap-2">
            {thisOver.map((b) => (
              <span key={b.seq} className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${colour(b)}`}>
                {label(b)}
              </span>
            ))}
          </div>
        </div>
      </section>

      <nav aria-label="Match sections" className="sticky top-0 flex gap-1 rounded-full bg-slate-800 p-1">
        {["Feed", "Predict", "Chat", "Ask"].map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}
            className={`flex-1 rounded-full py-2 text-sm font-semibold ${tab === name ? "bg-emerald-500 text-black" : "text-slate-300"}`}>
            {name}
          </button>
        ))}
      </nav>

      <div className="rounded-2xl bg-slate-900 p-4">
        {tab === "Feed" && (
          <section>
            <h2 className="sr-only">Ball by ball</h2>
            <ul className="space-y-3">
              {[...balls].reverse().map((b) => (
                <li key={b.seq} className="flex items-start gap-3 border-b pb-3 last:border-0">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${colour(b)}`}>
                    {label(b)}
                  </span>
                  <span className="text-sm">
                    <span className="font-semibold">{b.over - 1}.{b.ball} · {b.bowler} to {b.batter}</span>
                    <span className="block text-slate-400">{b.commentary}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {tab !== "Feed" && !session && <Login />}
        {tab === "Predict" && session && <Predict session={session} innings={latest.innings} over={latest.over + 1} />}
        {tab === "Chat" && session && <Chat session={session} live={chat} />}
        {tab === "Ask" && session && <Ask session={session} />}
      </div>

      {session && (
        <button onClick={() => saveSession(null)} className="text-sm text-slate-400 underline">
          Log out ({session.user.name})
        </button>
      )}
    </main>
  );
}