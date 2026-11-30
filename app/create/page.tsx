"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";

export default function CreatePage() {
  const router = useRouter();
  const tr = useTr();
  const [name, setName] = useState("");
  const [min, setMin] = useState("5000");
  const [max, setMax] = useState("7000");
  const [date, setDate] = useState("");
  const [people, setPeople] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [canOpen, setCanOpen] = useState<boolean | null>(null);

  useEffect(() => {
    api<{ user: any; admin?: boolean }>("/api/auth/me")
      .then(async (d) => {
        if (!d.user) { router.replace("/login?mode=register&next=/create"); return; }
        if (d.admin) { setCanOpen(true); return; }
        const b = await api<any>("/api/billing");
        setCanOpen(!!b.plan.unlimitedUntil || b.plan.santaCredits > 0);
      })
      .catch(() => {});
  }, [router]);

  const names = people.split(/\n|,/).map((s) => s.trim()).filter(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (names.length < 3) return setErr(tr("Кемінде 3 қатысушы жазыңыз (өзіңізді де қосуды ұмытпаңыз).", "Укажите минимум 3 участника (не забудьте себя)."));
    setBusy(true);
    try {
      const r = await api<{ adminToken: string }>("/api/events", {
        method: "POST",
        body: { name, minPrice: min, maxPrice: max, exchangeDate: date, participants: names },
      });
      router.push(`/admin/${r.adminToken}?new=1`);
    } catch (e: any) {
      if (e.code === "LOGIN_REQUIRED") return router.replace("/login?next=/create");
      if (e.code === "NEED_PLAN") setCanOpen(false);
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        {canOpen === false && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>🎁 {tr("Құпия Санта ашу: 490 ₸", "Тайный Санта: 490 ₸")}</h2>
            <p className="soft small">{tr("Тарифке 1 Құпия Санта ашу және барлық жаңа жылдық ойындар кіреді. Достарыңыздың қатысуы тегін. Төлем WhatsApp арқылы кодпен жасалады.", "В тариф входит 1 Тайный Санта и все новогодние игры. Для друзей участие бесплатно. Оплата через WhatsApp по коду.")}</p>
            <Link href="/pricing" className="btn btn-red"><Icon name="arrow" /> {tr("Тариф алу", "Выбрать тариф")}</Link>
          </div>
        )}
        <form className="card" onSubmit={submit}>
          <h1>{tr("Құпия Санта ашу", "Создать Тайного Санту")}</h1>
          <p className="soft" style={{ margin: 0 }}>{tr("Бір минутта дайын болады.", "Готово за минуту.")}</p>

          <label className="f" htmlFor="n">{tr("Кештің атауы", "Название праздника")}</label>
          <input id="n" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Мысалы: Отбасы 2027", "Например: Семья 2027")} />

          <label className="f">{tr("Сыйлық бағасы, ₸", "Бюджет подарка, ₸")}</label>
          <div className="row">
            <input className="input" inputMode="numeric" required value={min} onChange={(e) => setMin(e.target.value)} placeholder={tr("ең аз", "от")} aria-label={tr("Ең аз баға", "Минимум")} />
            <input className="input" inputMode="numeric" required value={max} onChange={(e) => setMax(e.target.value)} placeholder={tr("ең көп", "до")} aria-label={tr("Ең көп баға", "Максимум")} />
          </div>

          <label className="f" htmlFor="d">{tr("Сыйлық беру күні", "Дата обмена подарками")} <span className="muted">{tr("(міндетті емес)", "(необязательно)")}</span></label>
          <input id="d" className="input" maxLength={40} value={date} onChange={(e) => setDate(e.target.value)} placeholder={tr("Мысалы: 31 желтоқсан", "Например: 31 декабря")} />

          <label className="f" htmlFor="p">{tr("Қатысушылар", "Участники")} <span className="muted">{tr("(әр жолға бір есім)", "(одно имя на строку)")}</span></label>
          <textarea id="p" className="input" value={people} onChange={(e) => setPeople(e.target.value)} placeholder={tr("Айгерім\nДәурен\nМадина\nӨзіңіздің есіміңіз", "Айгерим\nДаурен\nМадина\nВаше имя")} />
          <div className="small muted" style={{ marginTop: 6 }}>
            {names.length} {tr("адам. Өзіңіз де ойнасаңыз, есіміңізді қосыңыз. Кейін адам қосуға да болады.", "чел. Если играете сами, добавьте своё имя. Людей можно добавить и позже.")}
          </div>

          {err && <div className="err">{err}</div>}

          <button className="btn btn-red btn-block mt" disabled={busy}>
            {busy ? <span className="spin" /> : <Icon name="gift" />} {tr("Кешті ашу", "Создать праздник")}
          </button>
        </form>
      </main>
    </>
  );
}
