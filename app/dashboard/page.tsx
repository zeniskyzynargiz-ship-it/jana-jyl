"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";

type Ev = { token: string; name: string; status: string; people: number; ready: number; requests: number };

export default function Dashboard() {
  const router = useRouter();
  const tr = useTr();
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
              <div className="muted small">{tr("Жеке кабинет", "Личный кабинет")}</div>
              <h1>{tr("Сәлем", "Привет")}{user?.name ? `, ${user.name}` : ""}! 👋</h1>
              <div className="small muted">{user?.email}</div>
            </div>
            <button className="linkbtn" onClick={logout}>{tr("Шығу", "Выйти")}</button>
          </div>
          <Link href="/create" className="btn btn-red btn-block mt"><Icon name="plus" /> {tr("Жаңа Құпия Санта ашу", "Создать нового Тайного Санту")}</Link>
        </div>

        <div className="card">
          <h2>{tr("Менің кештерім", "Мои праздники")}</h2>
          {events === null ? (
            <div className="center"><span className="spin" /></div>
          ) : events.length === 0 ? (
            <p className="soft">{tr("Әзірге кеш жоқ. Жоғарыдағы батырма арқылы біріншісін ашыңыз 🎄", "Праздников пока нет. Создайте первый кнопкой выше 🎄")}</p>
          ) : (
            <div className="ev-list">
              {events.map((e) => (
                <Link key={e.token} href={`/admin/${e.token}`}>
                  <span>
                    <b>{e.name}</b>
                    <div className="small muted">
                      {e.people} {tr("адам", "чел.")} · {e.ready} {tr("дайын", "готовы")} · {e.status === "drawn" ? tr("жеребе тартылды ✅", "жеребьёвка проведена ✅") : tr("тілек жиналуда", "сбор желаний")}
                    </div>
                  </span>
                  {e.requests > 0 ? <span className="badge" title={tr("Жаңа хабарлар", "Новые сообщения")}>{e.requests}</span> : <Icon name="arrow" size={18} />}
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
