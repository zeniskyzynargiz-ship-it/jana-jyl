"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { fmtWhen } from "@/lib/jomart-ui";
import JomartRules from "@/components/JomartRules";
import Stars from "@/components/Stars";

type Open = { code: string; title: string; minAmount: number; maxAmount: number; maxPeople: number; joinUntil: string; approved: number };
type Mine = { code: string; title: string; status: string; joinUntil: string; payUntil: string; owner: boolean };

export default function JomartHome() {
  const tr = useTr();
  const { lang } = useLang();
  const [data, setData] = useState<{ open: Open[]; mine: Mine[] } | null>(null);
  const [trust, setTrust] = useState<{ ok: number; bans: number; stars: number; points: number; next: number | null } | null>(null);
  useEffect(() => {
    api<any>("/api/jomart").then(setData).catch(() => setData({ open: [], mine: [] }));
    api<any>("/api/billing").then((d) => setTrust(d.trust)).catch(() => {});
  }, []);

  const statusLabel = (s: string) =>
    ({ open: tr("Тіркелу жүріп жатыр", "Идёт регистрация"), drawn: tr("Аудару кезеңі", "Время переводов"), closed: tr("Аяқталды", "Завершён"), cancelled: tr("Тоқтатылды", "Отменён") })[s] ?? s;

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 680 }}>
        <div className="card">
          <div style={{ fontSize: 44 }}>💸🎅</div>
          <h1>{tr("Жомарт Санта", "Щедрый Санта")}</h1>
          <p className="soft">
            {tr("Threads-тегідей ашық Құпия Санта: сыйлықтың орнына бір-біріңізге картаға ақша аударасыз. Біз тек жұптастырамыз және кім аударғанын бақылаймыз. Ақша сайт арқылы өтпейді.",
                "Открытый Тайный Санта, как в Threads: вместо подарка вы переводите друг другу деньги на карту. Мы только составляем пары и следим, кто перевёл. Деньги через сайт не проходят.")}
          </p>
          <div className="actions" style={{ marginTop: 12 }}>
            <Link href="/jomart/new" className="btn btn-red"><Icon name="plus" /> {tr("Жомарт Санта ашу", "Создать Щедрого Санту")}</Link>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Сенім статусы", "Статус доверия")}</h2>
          {trust && (
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 10 }}>
              <Stars n={trust.stars} size={30} />
              <div className="small">
                <b>{trust.points} {tr("ұпай", "очков")}</b> · {tr(`${trust.ok} адал аударым`, `${trust.ok} честных переводов`)}
                {trust.next && <div className="soft">{tr(`Келесі жұлдызға дейін: ${trust.next - trust.ok} аударым`, `До следующей звезды: ${trust.next - trust.ok} перевод(а)`)}</div>}
              </div>
            </div>
          )}
          <p className="soft small" style={{ margin: 0 }}>
            {tr("Әр адал аударым +10 ұпай береді. Жұлдыздар: 1, 3, 6, 10 және 15 аударымда. Әр жаңа жұлдызға сыйлық: 1 тегін қосылу 🎁. Ұйымдастырушылар өтінішті қабылдағанда сіздің жұлдызыңызды көреді. Мерзімінде аудармаса, 2 жұлдыз мен 30 ұпай кетеді.",
                "Каждый честный перевод даёт +10 очков. Звёзды: за 1, 3, 6, 10 и 15 переводов. За каждую новую звезду подарок: 1 бесплатное участие 🎁. Организаторы видят ваши звёзды, когда рассматривают заявку. Если не перевести в срок, теряется 2 звезды и 30 очков.")}
          </p>
        </div>

        {data && data.mine.length > 0 && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>{tr("Менің Сантам", "Мои Санты")}</h2>
            {data.mine.map((e) => (
              <Link key={e.code} href={`/jomart/${e.code}`} className="booking" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
                <b>{e.title}</b> {e.owner && <span className="small gold">· {tr("ұйымдастырушы", "организатор")}</span>}
                <div className="small soft">{statusLabel(e.status)}</div>
              </Link>
            ))}
          </div>
        )}

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Ашық Санталар", "Открытые Санты")}</h2>
          {data === null ? <span className="spin" /> : data.open.length === 0 ? (
            <p className="soft small">{tr("Әзірге ашық Санта жоқ. Біріншісін өзіңіз ашыңыз!", "Пока открытых Сант нет. Создайте первого!")}</p>
          ) : data.open.map((e) => (
            <Link key={e.code} href={`/jomart/${e.code}`} className="booking" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <b>{e.title}</b>
                <span className="gold small" style={{ fontWeight: 700 }}>{tenge(e.minAmount)} – {tenge(e.maxAmount)}</span>
              </div>
              <div className="small soft">
                {tr("Орын", "Мест")}: {e.approved}/{e.maxPeople} · {tr("тіркелу", "регистрация до")} {fmtWhen(e.joinUntil, lang)}{tr(" дейін", "")}
              </div>
            </Link>
          ))}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Ережелер", "Правила")}</h2>
          <JomartRules />
        </div>
      </main>
    </>
  );
}
