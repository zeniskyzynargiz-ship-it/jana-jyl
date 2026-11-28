"use client";

export async function api<T = any>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  let data: any = {};
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const err: any = new Error(data?.error || "Байланыс қатесі. Интернетті тексеріңіз.");
    err.code = data?.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

const KEY = "jjp_admin_events";
export type SavedEvent = { token: string; name: string };

export function savedEvents(): SavedEvent[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
}
export function rememberEvent(e: SavedEvent) {
  try {
    const list = savedEvents().filter((x) => x.token !== e.token);
    list.unshift(e);
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
  } catch {}
}

export const tenge = (n: number) => new Intl.NumberFormat("ru-RU").format(n) + " ₸";
