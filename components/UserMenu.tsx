"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "./Icon";

export default function UserMenu() {
  const [user, setUser] = useState<{ name: string | null; email: string } | null | undefined>(undefined);
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setUser(d.user ?? null))
      .catch(() => setUser(null));
  }, []);
  if (user === undefined) return <span style={{ width: 110 }} />;
  if (!user)
    return (
      <Link href="/login" className="btn btn-red btn-sm">Кіру <Icon name="arrow" size={16} /></Link>
    );
  return (
    <Link href="/dashboard" className="btn btn-ghost btn-sm" title={user.email}>
      <Icon name="users" size={16} /> {user.name || "Менің кештерім"}
    </Link>
  );
}
