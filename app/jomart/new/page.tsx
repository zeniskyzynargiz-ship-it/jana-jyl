"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";
import { toLocalInput } from "@/lib/jomart-ui";

function at(daysAhead: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return toLocalInput(d);
}

export default function NewJomart() {
  const router = useRouter();
  const tr = useTr();
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [min, setMin] = useState("1000");
  const [max, setMax] = useState("10000");
  const [maxPeople, setMaxPeople] = useState("50");
  const [joinUntil, setJoinUntil] = useState(at(3, 20));
  const [payUntil, setPayUntil] = useState(at(5, 20));
  const [listed, setListed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((d) => {
      if (!d.user) router.replace("/login?next=/jomart/new");
    }).catch(() => {});
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await api<{ code: string }>("/api/jomart", {
        method: "POST",
        body: {
          title, about, minAmount: min, maxAmount: max, maxPeople: Number(maxPeople), listed,
          joinUntil: new Date(joinUntil).toISOString(), payUntil: new Date(payUntil).toISOString(),
        },
      });
      router.push(`/jomart/${r.code}`);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 560 }}>
        <form className="card" onSubmit={submit}>
          <h1 style={{ marginTop: 0 }}>{tr("Жомарт Санта ашу", "Создать Щедрого Санту")}</h1>
          <label className="f" htmlFor="t">{tr("Атауы", "Название")}</label>
          <input id="t" className="input" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("Мысалы: Threads Санта 2027", "Например: Threads Санта 2027")} />
          <label className="f" htmlFor="ab">{tr("Сипаттама (міндетті емес)", "Описание (необязательно)")}</label>
          <textarea id="ab" className="input" rows={2} maxLength={600} value={about} onChange={(e) => setAbout(e.target.value)} />

          <div className="row">
            <div>
              <label className="f" htmlFor="mn">{tr("Ең аз, ₸", "Минимум, ₸")}</label>
              <input id="mn" className="input" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} />
            </div>
            <div>
              <label className="f" htmlFor="mx">{tr("Ең көп, ₸", "Максимум, ₸")}</label>
              <input id="mx" className="input" inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} />
            </div>
          </div>
          <p className="soft small">{tr("Жомарт адамдар шектен көп аудара алады, бірақ аздан кем аударуға болмайды.", "Щедрые могут перевести больше максимума, но не меньше минимума.")}</p>

          <label className="f" htmlFor="mp">{tr("Ең көп қатысушы саны", "Максимум участников")}</label>
          <input id="mp" className="input" inputMode="numeric" value={maxPeople} onChange={(e) => setMaxPeople(e.target.value.replace(/\D/g, ""))} />

          <label className="f" htmlFor="ju">{tr("Тіркелу аяқталады (жеребе өзі тартылады)", "Конец регистрации (жеребьёвка пройдёт сама)")}</label>
          <input id="ju" className="input" type="datetime-local" required value={joinUntil} onChange={(e) => setJoinUntil(e.target.value)} />
          <label className="f" htmlFor="pu">{tr("Аудару мерзімі", "Срок перевода")}</label>
          <input id="pu" className="input" type="datetime-local" required value={payUntil} onChange={(e) => setPayUntil(e.target.value)} />
          <p className="soft small">{tr("Осы уақытқа дейін аудармағандар 90 күнге бұғатталады.", "Кто не переведёт до этого времени, будет заблокирован на 90 дней.")}</p>

          <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14 }}>
            <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} />
            {tr("«Ашық Санталар» тізімінде көрсету", "Показывать в списке «Открытые Санты»")}
          </label>

          {err && <div className="err">{err}</div>}
          <button className="btn btn-red btn-block mt" disabled={busy}>
            {busy ? <span className="spin" /> : <Icon name="arrow" />} {tr("Ашу", "Создать")}
          </button>
        </form>
      </main>
    </>
  );
}
