"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useTr } from "@/lib/lang";

export default function NotifyBell() {
  const tr = useTr();
  const path = usePathname();
  const [n, setN] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/notifications/count", { cache: "no-store" }).then((r) => r.json()).then((d) => alive && setN(d.unread ?? 0)).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [path]);
  if (n === null) return null;
  return (
    <Link href="/notifications" className="bell" aria-label={tr("Хабарламалар", "Уведомления")}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {n > 0 && <span className="bell-n">{n > 99 ? "99+" : n}</span>}
    </Link>
  );
}
