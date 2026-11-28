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
    const err: any = new Error(data?.error || (document.documentElement.lang === "ru" ? "Ошибка соединения. Проверьте интернет." : "Байланыс қатесі. Интернетті тексеріңіз."));
    err.code = data?.code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const tenge = (n: number) => new Intl.NumberFormat("ru-RU").format(n) + " ₸";
