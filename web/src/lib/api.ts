"use client";
import { useSyncExternalStore } from "react";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export type Session = { token: string; user: { id: string; name: string; role: string } };

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function saveSession(session: Session | null) {
  if (session) localStorage.setItem("session", JSON.stringify(session));
  else localStorage.removeItem("session");
  listeners.forEach((l) => l());
}

export function useSession(): Session | null {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem("session"), () => null);
  return raw ? JSON.parse(raw) : null;
}

export async function api<T>(path: string, body?: object, token?: string): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  }).catch(() => { throw new Error("Cannot reach the server. Try again."); });

  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && token) saveSession(null);
  if (!response.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}