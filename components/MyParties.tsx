"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";

type Invite = { code: string; name: string; event: string; status: string };

export default function MyParties() {
  const tr = useTr();
  const [invites, setInvites] = useState<Invite[]>([]);
  useEffect(() => {
    api<{ invites: Invite[] }>("/api/me").then((r) => setInvites(r.invites)).catch(() => {});
  }, []);
  if (!invites.length) return null;
  return (
    <div className="mine">
      <h2 style={{ fontSize: 20, margin: "0 0 12px" }}>{tr("Мен қатысатын кештер", "Где я участвую")}</h2>
      {invites.map((i) => (
        <Link key={i.code} href={`/j/${i.code}`}>
          <span><b>{i.event}</b> <span className="muted small">· {i.name}</span></span>
          <span className="gold small">{i.status === "drawn" ? tr("Жеребе тартылды", "Жеребьёвка проведена") : tr("Қатысушы", "Участник")}</span>
        </Link>
      ))}
    </div>
  );
}
