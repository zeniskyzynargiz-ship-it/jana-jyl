"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";

type Ev = { token: string; name: string; status: string; people: number; ready: number; requests: number };

export default function Dashboard() {
  const router = useRouter();
  const [user, setUser] = useState<{ name: string | null; email: string } | null>(null);
  const [events, setEvents] = useState<Ev[] | null>(null);

  useEffect(() => {
    (async () => {
      const me = await api<{ user: any }>("/api/auth/me").catch(() => ({ user: null }));
      if (!me.user) return router.replace("/login?next=/dashboard");
      setUser(me.user);
      const r = await api<{ events: Ev[] }>("/api/my-events").catch(() => ({ events: [] }));
      setEvents(r.events);
    })();
  }, [router]);

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/");
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
            <div>
              <div className="muted small">Жеке кабинет</div>
              <h1>Сәлем{user?.name ? `, ${user.name}` : ""}! 👋</h1>
              <div className="small muted">{user?.email}</div>
            </div>
            <button className="linkbtn" onClick={logout}>Шығу</button>
          </div>
          <Link href="/create" className="btn btn-red btn-block mt"><Icon name="plus" /> Жаңа Құпия Санта ашу</Link>
        </div>

        <div className="card">
          <h2>Менің кештерім</h2>
          {events === null ? (
            <div className="center"><span className="spin" /></div>
          ) : events.length === 0 ? (
            <p className="soft">Әзірге кеш жоқ. Жоғарыдағы батырма арқылы біріншісін ашыңыз 🎄</p>
          ) : (
            <div className="ev-list">
              {events.map((e) => (
                <Link key={e.token} href={`/admin/${e.token}`}>
                  <span>
                    <b>{e.name}</b>
                    <div className="small muted">
                      {e.people} адам · {e.ready} дайын · {e.status === "drawn" ? "жеребе тартылды ✅" : "тілек жиналуда"}
                    </div>
                  </span>
                  {e.requests > 0 ? <span className="badge" title="Жаңа хабарлар">{e.requests}</span> : <Icon name="arrow" size={18} />}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
