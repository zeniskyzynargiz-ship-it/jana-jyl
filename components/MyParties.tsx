"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, savedEvents, SavedEvent } from "@/lib/client";

type Invite = { code: string; name: string; event: string; status: string };

export default function MyParties() {
  const [admin, setAdmin] = useState<SavedEvent[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  useEffect(() => {
    setAdmin(savedEvents());
    api<{ invites: Invite[] }>("/api/me").then((r) => setInvites(r.invites)).catch(() => {});
  }, []);
  if (!admin.length && !invites.length) return null;
  return (
    <div className="mine">
      <h2 style={{ fontSize: 20, margin: "0 0 12px" }}>Менің кештерім</h2>
      {invites.map((i) => (
        <Link key={i.code} href={`/j/${i.code}`}>
          <span><b>{i.event}</b> <span className="muted small">· {i.name}</span></span>
          <span className="gold small">{i.status === "drawn" ? "Жеребе тартылды" : "Қатысушы"}</span>
        </Link>
      ))}
      {admin.map((e) => (
        <Link key={e.token} href={`/admin/${e.token}`}>
          <span><b>{e.name}</b></span>
          <span className="gold small">Админ беті</span>
        </Link>
      ))}
    </div>
  );
}
