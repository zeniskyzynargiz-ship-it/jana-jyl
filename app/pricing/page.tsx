"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { ORDER_HOURS, PRODUCTS, WHATSAPP, productByKey } from "@/lib/plans";
import { fmtWhen, timeLeft } from "@/lib/jomart-ui";

type Order = { id: string; product: string; amount: number; code: string; status: string; expiresAt: string; paidAt: string | null };
type Billing = { plan: { credits: number; santaCredits: number; jomartCredits: number; unlimitedUntil: string | null; games: boolean; freeUsed: boolean }; orders: Order[] };

export default function Pricing() {
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();
  const [b, setB] = useState<Billing | null>(null);
  const [guest, setGuest] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [, tick] = useState(0);

  const load = useCallback(() => {
    api<Billing>("/api/billing").then(setB).catch((e) => { if (e.code === "LOGIN_REQUIRED") setGuest(true); else setErr(e.message); });
  }, []);
  useEffect(load, [load]);
  const open = b?.orders.find((o) => o.status === "pending");
  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => { load(); tick((x) => x + 1); }, 15000);
    return () => clearInterval(t);
  }, [open, load]);

  async function buy(key: string) {
    if (guest) { router.push("/login?next=/pricing"); return; }
    setBusy(key); setErr("");
    try { await api("/api/billing", { method: "POST", body: { product: key } }); load(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    catch (e: any) { setErr(e.message); }
    finally { setBusy(""); }
  }
  async function cancel(id: string) {
    await api(`/api/billing/${id}`, { method: "DELETE" }).catch(() => {});
    load();
  }

  const waText = (o: Order) => {
    const p = productByKey(o.product)!;
    return lang === "ru"
      ? `Здравствуйте! Хочу оплатить тариф Jaña Jyl Party.\nТариф: ${p.ru}\nСумма: ${tenge(o.amount)}\nКод: ${o.code}`
      : `Сәлеметсіз бе! Jaña Jyl Party тарифін төлегім келеді.\nТариф: ${p.kk}\nСома: ${tenge(o.amount)}\nКод: ${o.code}`;
  };
  const justPaid = b?.orders.find((o) => o.status === "paid" && o.paidAt && Date.now() - new Date(o.paidAt).getTime() < 3600_000);

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 680 }}>
        <div className="card">
          <div style={{ fontSize: 40 }}>⭐️</div>
          <h1 style={{ marginTop: 4 }}>{tr("Тарифтер", "Тарифы")}</h1>
          <p className="soft">
            {tr("Құпия Санта мен Жомарт Сантаны ашу ақылы, ал оларға қатысу тегін. Жаңа жылдық ойындар әр тарифтің ішінде бар.",
                "Открыть Тайного или Щедрого Санту платно, а участвовать бесплатно. Новогодние игры входят в каждый тариф.")}
          </p>
          {b && (
            <div className="jm-facts">
              <div><span>{tr("Құпия Санта ашу", "Открыть Тайного Санту")}</span><b>{b.plan.unlimitedUntil ? "∞" : b.plan.santaCredits}</b></div>
              <div><span>{tr("Жомарт Санта ашу", "Открыть Щедрого Санту")}</span><b>{b.plan.unlimitedUntil ? "∞" : b.plan.jomartCredits}</b></div>
              <div><span>{tr("Шексіз тариф", "Безлимит")}</span><b>{b.plan.unlimitedUntil ? `${tr("", "до ")}${fmtWhen(b.plan.unlimitedUntil, lang)}${tr(" дейін", "")}` : "—"}</b></div>
              <div><span>{tr("Ойындар", "Игры")}</span><b>{b.plan.games ? tr("Ашық ✓", "Открыты ✓") : "—"}</b></div>
            </div>
          )}
        </div>

        {justPaid && (
          <div className="note" style={{ fontSize: 16 }}>✅ {tr(`«${productByKey(justPaid.product)?.kk}» тарифі қосылды! Рахмет.`, `Тариф «${productByKey(justPaid.product)?.ru}» подключён! Спасибо.`)}</div>
        )}

        {open && (
          <div className="card jm-order">
            <h2 style={{ marginTop: 0 }}>{tr("Төлем коды", "Код оплаты")}</h2>
            <div className="order-code">{open.code}</div>
            <p className="small soft" style={{ textAlign: "center", marginTop: 0 }}>
              {tr(productByKey(open.product)!.kk, productByKey(open.product)!.ru)} · <b className="gold">{tenge(open.amount)}</b> · {tr("жарамды", "действует")}: {timeLeft(open.expiresAt, lang)}
            </p>
            <ol className="how-steps" style={{ marginTop: 12 }}>
              <li>{tr("Төмендегі батырманы басыңыз. WhatsApp-та код пен тариф жазылған хабар дайын тұрады, тек жіберіңіз.", "Нажмите кнопку ниже. В WhatsApp откроется готовое сообщение с кодом и тарифом, просто отправьте его.")}</li>
              <li>{tr("Әкімші сізге Kaspi карта нөмірін жібереді. Көрсетілген соманы аударыңыз.", "Администратор пришлёт номер карты Kaspi. Переведите указанную сумму.")}</li>
              <li>{tr("Чекті сол WhatsApp чатына жіберіңіз.", "Отправьте чек в тот же чат WhatsApp.")}</li>
              <li>{tr("Әкімші ақшаны көрген соң, кодпен тарифті қосады. Бұл бет өзі жаңарады.", "Когда администратор увидит оплату, он подключит тариф по коду. Эта страница обновится сама.")}</li>
            </ol>
            <a className="btn btn-red btn-block mt" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(waText(open))}`} target="_blank" rel="noopener noreferrer">
              💬 {tr("WhatsApp-қа жазу", "Написать в WhatsApp")}
            </a>
            <p className="small soft" style={{ textAlign: "center" }}>
              {tr(`Код ${ORDER_HOURS} сағат (${ORDER_HOURS / 24} күн) жарамды. Уақыты өтсе, жаңа код алыңыз.`, `Код действует ${ORDER_HOURS} часа (${ORDER_HOURS / 24} дня). Если время вышло, получите новый.`)}{" "}
              <button type="button" className="linkbtn" onClick={() => cancel(open.id)}>{tr("Бас тарту", "Отменить")}</button>
            </p>
          </div>
        )}

        {err && <div className="err">{err}</div>}

        <div className="plan-grid">
          {PRODUCTS.filter((p) => !p.hidden).map((p) => (
            <div key={p.key} className={`plan ${p.key === "unlimited" ? "plan-best" : ""}`}>
              {p.key === "unlimited" && <span className="plan-tag">{tr("Ең тиімді", "Выгоднее всего")}</span>}
              <div className="plan-name">{p.key === "santa" ? "🎁" : p.key === "unlimited" ? "👑" : "💸"} {tr(p.kk, p.ru)}</div>
              <div className="plan-price">{tenge(p.amount)}</div>
              {p.joins && p.joins > 1 && <div className="small gold">{tenge(Math.round(p.amount / p.joins))} / {tr("бірі", "за один")}</div>}
              <p className="small soft" style={{ flex: 1 }}>{tr(p.noteKk, p.noteRu)}</p>
              <button type="button" className={`btn ${p.key === "unlimited" ? "btn-red" : "btn-ghost"} btn-block`} disabled={!!busy || open?.product === p.key} onClick={() => buy(p.key)}>
                {busy === p.key ? <span className="spin" /> : <Icon name="arrow" />} {open?.product === p.key ? tr("Код алынды", "Код получен") : tr("Сатып алу", "Купить")}
              </button>
            </div>
          ))}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Не тегін?", "Что бесплатно?")}</h2>
          <ul className="soft" style={{ margin: 0, paddingLeft: 20 }}>
            <li>{tr("Құпия Сантаға шақырылған достарыңызға қатысу: тегін.", "Участие в Тайном Санте по приглашению: бесплатно.")}</li>
            <li>{tr("Жомарт Сантаға қосылу: тегін. Ұйымдастырушы өзі тіркелу ақысын сұраса, оны өзіне төлейсіз.", "Участие в Щедром Санте: бесплатно. Если организатор берёт свой взнос, он оплачивается ему напрямую.")}</li>
            <li>{tr("Ойын бөлмесіне кодпен қосылу: тегін. Бір бөлме ашу да тегін сынап көруге.", "Войти в игровую комнату по коду: бесплатно. Одну комнату можно открыть бесплатно на пробу.")}</li>
            <li>{tr("Аяз ата мен Ақшақарды іздеу және тапсырыс беру: тегін.", "Поиск и заказ Деда Мороза и Снегурочки: бесплатно.")}</li>
          </ul>
          {guest && <Link href="/login?next=/pricing" className="btn btn-red mt"><Icon name="arrow" /> {tr("Кіру / тіркелу", "Войти / зарегистрироваться")}</Link>}
        </div>
      </main>
    </>
  );
}
