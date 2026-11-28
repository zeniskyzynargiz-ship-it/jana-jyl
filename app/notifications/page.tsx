"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import { api } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { NOTICE, noticeLink, noticeText } from "@/lib/notify-text";
import { fmtWhen } from "@/lib/jomart-ui";

type N = { id: string; kind: string; ref: string | null; title: string | null; readAt: string | null; createdAt: string };

export default function Notifications() {
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();
  const [list, setList] = useState<N[] | null>(null);
  useEffect(() => {
    api<{ notifications: N[] }>("/api/notifications")
      .then((d) => { setList(d.notifications); api("/api/notifications", { method: "POST" }).catch(() => {}); })
      .catch((e) => { if (e.code === "LOGIN_REQUIRED") router.replace("/login?next=/notifications"); else setList([]); });
  }, [router]);

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 600 }}>
        <div className="card">
          <h1 style={{ marginTop: 0 }}>🔔 {tr("Хабарламалар", "Уведомления")}</h1>
          {list === null ? <span className="spin" /> : list.length === 0 ? (
            <p className="soft">{tr("Әзірге хабарлама жоқ.", "Уведомлений пока нет.")}</p>
          ) : list.map((n) => (
            <Link key={n.id} href={noticeLink(n.kind, n.ref)} className={`notice ${n.readAt ? "" : "unread"}`}>
              <span className="ni">{NOTICE[n.kind]?.icon ?? "🔔"}</span>
              <span>
                <span>{noticeText(n.kind, n.title, lang)}</span><br />
                <span className="small soft">{fmtWhen(n.createdAt, lang)}</span>
              </span>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
