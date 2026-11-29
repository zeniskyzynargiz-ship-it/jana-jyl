"use client";
import { useEffect, useState } from "react";

/** Seconds left until `endsAt` (server time), re-rendered every 250 ms. */
export function useLeft(endsAt: number, now: () => number) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(t); }, []);
  return Math.max(0, Math.ceil((endsAt - now()) / 1000));
}

export default function Timer({ endsAt, now, low = 10 }: { endsAt: number; now: () => number; low?: number }) {
  const s = useLeft(endsAt, now);
  const m = Math.floor(s / 60);
  return <div className={`g-timer ${s <= low ? "low" : ""}`}>{m > 0 ? `${m}:${String(s % 60).padStart(2, "0")}` : s}</div>;
}
