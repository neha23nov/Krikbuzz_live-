"use client";
import { useEffect, useState } from "react";
import { API } from "./api";

export type Ball = {
  seq: number; game: number; innings: number; over: number; ball: number;
  battingTeam: string; batter: string; bowler: string;
  runsBat: number; extras: number; extraType: "wide" | "noball" | null; wicket: boolean;
  commentary?: string;
};

export type ChatMessage = { id: string; name: string; text: string };

// http becomes ws, and https becomes wss
const WS_URL = API.replace(/^http/, "ws");

export function useMatch(matchId: string) {
  const [balls, setBalls] = useState<Ball[]>([]);
  const [online, setOnline] = useState(false);
  const [chat, setChat] = useState<ChatMessage[]>([]);

  useEffect(() => {
    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout>;
    let lastSeq = 0;
    let stopped = false;

    function connect() {
      socket = new WebSocket(`${WS_URL}/ws?matchId=${matchId}&since=${lastSeq}`);
      socket.onopen = () => setOnline(true);

      socket.onmessage = (event) => {
        const message = JSON.parse(event.data);
        if (message.type === "commentary") {
          setBalls((old) => old.map((b) => (b.seq === message.seq ? { ...b, commentary: message.text } : b)));
          return;
        }
        if (message.type === "chat") {
          setChat((old) => [...old.slice(-49), message]);
          return;
        }
        if (message.type !== "ball") return;
        const ball: Ball = message;
        if (ball.seq <= lastSeq) return;
        lastSeq = ball.seq;
        // Keep only the current innings
        setBalls((old) => {
          const last = old.at(-1);
          const same = last && last.game === ball.game && last.innings === ball.innings;
          return same ? [...old, ball] : [ball];
        });
      };

      socket.onclose = () => {
        setOnline(false);
        if (!stopped) retry = setTimeout(connect, 2000);
      };
    }

    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.close();
    };
  }, [matchId]);

  return { balls, online, chat };
}