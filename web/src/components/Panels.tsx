"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api, saveSession, type Session } from "@/lib/api";
import type { ChatMessage } from "@/lib/useMatch";

const input = "w-full rounded border p-2";
const button = "rounded bg-emerald-700 px-4 py-2 text-white disabled:opacity-50";
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function Login() {
  const [signup, setSignup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      saveSession(await api<Session>(`/api/auth/${signup ? "signup" : "login"}`, fields));
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <h2 className="font-semibold">{signup ? "Sign up" : "Log in"} to join in</h2>
      {signup && <input name="name" aria-label="Name" placeholder="Name" required className={input} />}
      <input name="email" type="email" aria-label="Email" placeholder="Email" required className={input} />
      <input name="password" type="password" aria-label="Password" placeholder="Password (6+ characters)" minLength={6} required className={input} />
      {error && <p role="alert" className="text-red-600">{error}</p>}
      <button disabled={busy} className={button}>{busy ? "Please wait…" : signup ? "Sign up" : "Log in"}</button>
      <button type="button" onClick={() => setSignup(!signup)} className="ml-3 underline">
        {signup ? "I have an account" : "Create an account"}
      </button>
    </form>
  );
}

type Row = { rank: number; userId: string; name: string; points: number };

export function Predict({ session, innings, over }: { session: Session; innings: number; over: number }) {
  const [status, setStatus] = useState({ key: "", text: "" });
  const [rows, setRows] = useState<Row[] | null>(null);
  const key = `${innings}-${over}`;

  useEffect(() => {
    api<{ leaderboard: Row[] }>("/api/matches/demo/leaderboard")
      .then((d) => setRows(d.leaderboard))
      .catch(() => setRows([]));
  }, [key]);

  async function predict(bucket: string) {
    try {
      await api("/api/matches/demo/predictions", { innings, over, bucket }, session.token);
      setStatus({ key, text: `Saved: ${bucket} runs` });
    } catch (e) {
      setStatus({ key, text: message(e) });
    }
  }

  return (
    <div className="space-y-4">
      {over <= 20 ? (
        <fieldset>
          <legend className="mb-2 font-semibold">Runs in over {over}?</legend>
          <div className="flex gap-2">
            {["0-5", "6-10", "11+"].map((b) => (
              <button key={b} onClick={() => predict(b)} className={button}>{b}</button>
            ))}
          </div>
        </fieldset>
      ) : (
        <p>Predictions open again in the next innings.</p>
      )}
      <p role="status">{status.key === key ? status.text : ""}</p>

      <h2 className="font-semibold">Leaderboard</h2>
      {!rows ? <p>Loading…</p> : rows.length === 0 ? <p>No points yet. Be the first!</p> : (
        <ol className="space-y-1">
          {rows.map((r) => (
            <li key={r.userId} className="flex justify-between border-b py-1">
              <span>{r.rank}. {r.name}</span><span>{r.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function Chat({ session, live }: { session: Session; live: ChatMessage[] }) {
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ messages: ChatMessage[] }>("/api/matches/demo/chat")
      .then((d) => setHistory(d.messages))
      .catch((e) => setError(message(e)));
  }, []);

  const all = [...new Map([...history, ...live].map((m) => [m.id, m])).values()];

  async function send(event: FormEvent) {
    event.preventDefault();
    try {
      await api("/api/matches/demo/chat", { text }, session.token);
      setText("");
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }

  return (
    <div className="space-y-2">
      <ul aria-live="polite" className="flex h-64 flex-col-reverse overflow-y-auto rounded border p-2">
        {all.length === 0 && <li>No messages yet. Say hello!</li>}
        {[...all].reverse().map((m) => (
          <li key={m.id}><strong>{m.name}:</strong> {m.text}</li>
        ))}
      </ul>
      <form onSubmit={send} className="flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Chat message" maxLength={300} required className={input} />
        <button className={button}>Send</button>
      </form>
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}

export function Ask({ session }: { session: Session }) {
  const [question, setQuestion] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await api<{ answer: string }>("/api/matches/demo/ask", { question }, session.token);
      setReply(data.answer);
    } catch (e) {
      setReply(message(e));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={ask} className="space-y-2">
      <input value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="Your question" placeholder="Who is the top scorer?" minLength={3} maxLength={200} required className={input} />
      <button disabled={busy} className={button}>{busy ? "Checking…" : "Ask"}</button>
      <p role="status">{reply}</p>
    </form>
  );
}