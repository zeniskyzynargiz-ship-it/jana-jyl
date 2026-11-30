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

type Open = { code: string; title: string; about: string | null; minAmount: number; maxAmount: number; maxPeople: number; joinUntil: string; payUntil: string; createdAt: string; owner: string; ownerStars: number; approved: number; entryFee: number };
type Hist = { code: string; title: string; completed: boolean; closedAt: string | null; minAmount: number; maxAmount: number; pairs: number; confirmed: number };
type Mine = { code: string; title: string; status: string; joinUntil: string; payUntil: string; owner: boolean };

export default function JomartHome() {
  const tr = useTr();
  const { lang } = useLang();
  const [data, setData] = useState<{ open: Open[]; mine: Mine[]; history: Hist[]; createStars: number } | null>(null);
  const [trust, setTrust] = useState<{ ok: number; full: number; organized: number; bans: number; stars: number; points: number; next: number | null } | null>(null);
  useEffect(() => {
    api<any>("/api/jomart").then((d) => { setData(d); setTrust(d.trust); }).catch(() => setData({ open: [], mine: [], history: [], createStars: 3 }));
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
            <Link href="/jomart/new" className="btn btn-red"><Icon name="plus" /> {tr("Жомарт Санта ашу", "Создать Щедрого Санту")}{trust && data && trust.stars < data.createStars ? ` (⭐${data.createStars})` : ""}</Link>
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Сенім статусы", "Статус доверия")}</h2>
          {trust && (
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", marginBottom: 10 }}>
              <Stars n={trust.stars} size={30} />
              <div className="small">
                <b>{trust.points} {tr("ұпай", "очков")}</b> · {tr(`${trust.ok} адал аударым`, `${trust.ok} честных переводов`)}
                {trust.organized > 0 && <> · {tr(`${trust.organized} Санта ұйымдастырды`, `организовал ${trust.organized}`)}</>}
                {trust.next && <div className="soft">{tr(`Келесі жұлдызға дейін: ${trust.next - trust.points} ұпай`, `До следующей звезды: ${trust.next - trust.points} очков`)}</div>}
              </div>
            </div>
          )}
          <p className="soft small" style={{ margin: 0 }}>
            {tr("Ұпай: әр адал аударым +10, бәрі аударған Сантаға қатысу +5, бәрі аударған Сантаны ұйымдастыру +20, аудармай қалу −50. Жұлдыздар: 10, 30, 60, 100 және 150 ұпайда. Әр жаңа жұлдызға 1 тегін Құпия Санта ашу 🎁. Жомарт Санта ашу үшін кемінде 3 жұлдыз және тариф керек.",
                "Очки: каждый честный перевод +10, участие в Санте, где все перевели +5, организация такого Санты +20, не перевёл −50. Звёзды: на 10, 30, 60, 100 и 150 очках. За каждую новую звезду 1 бесплатный Тайный Санта 🎁. Чтобы открыть Щедрого Санту, нужно минимум 3 звезды и тариф.")}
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
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <b className="small">🎅 {e.owner}</b> <Stars n={e.ownerStars} size={14} />
                <span className="small soft" style={{ marginLeft: "auto" }}>{fmtWhen(e.createdAt, lang)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
                <b>{e.title}</b>
                <span className="gold small" style={{ fontWeight: 700 }}>{tenge(e.minAmount)} – {tenge(e.maxAmount)}</span>
              </div>
              {e.about && <p className="small" style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{e.about}</p>}
              <div className="small soft">
                {e.entryFee > 0 ? tr(`Тіркелу: ${tenge(e.entryFee)}`, `Взнос: ${tenge(e.entryFee)}`) : tr("Тегін", "Бесплатно")} · {tr("Орын", "Мест")}: {e.approved}/{e.maxPeople} · 🎲 {fmtWhen(e.joinUntil, lang)} · 💸 {fmtWhen(e.payUntil, lang)}{tr(" дейін", "")}
              </div>
            </Link>
          ))}
        </div>

        {data && data.history.length > 0 && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>{tr("Тарих", "История")}</h2>
            {data.history.map((h) => (
              <Link key={h.code} href={`/jomart/${h.code}`} className="booking" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <b>{h.title}</b>
                  <span className={`small ${h.completed ? "gold" : "soft"}`} style={{ fontWeight: 700 }}>
                    {h.completed ? tr(`Барлығы аударды ✅ ${h.confirmed}/${h.pairs}`, `Все перевели ✅ ${h.confirmed}/${h.pairs}`) : `${h.confirmed}/${h.pairs}`}
                  </span>
                </div>
                <div className="small soft">{tenge(h.minAmount)} – {tenge(h.maxAmount)}{h.closedAt && <> · {fmtWhen(h.closedAt, lang)}</>}</div>
              </Link>
            ))}
          </div>
        )}

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Ережелер", "Правила")}</h2>
          <JomartRules />
        </div>
      </main>
    </>
  );
}
