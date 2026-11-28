"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import Stars from "@/components/Stars";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { fmtWhen } from "@/lib/jomart-ui";

const JOIN_HOURS = [1, 3, 6, 12, 24, 48, 72];
const PAY_HOURS = [3, 6, 12, 24, 48];

export default function NewJomart() {
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [min, setMin] = useState("1000");
  const [max, setMax] = useState("10000");
  const [maxPeople, setMaxPeople] = useState("50");
  const [joinH, setJoinH] = useState(24);
  const [payH, setPayH] = useState(24);
  const [listed, setListed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [gate, setGate] = useState<{ stars: number; need: number; admin: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then(async (d) => {
      if (!d.user) { router.replace("/login?next=/jomart/new"); return; }
      const l = await api<any>("/api/jomart");
      setGate({ stars: l.trust?.stars ?? 0, need: l.createStars, admin: !!d.admin });
    }).catch(() => {});
  }, [router]);

  const label = (h: number) => (h < 24 ? tr(`${h} сағат`, `${h} ч.`) : tr(`${h / 24} күн`, `${h / 24} дн.`));
  const joinAt = new Date(Date.now() + joinH * 3600_000);
  const payAt = new Date(joinAt.getTime() + payH * 3600_000);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const start = Date.now();
      const r = await api<{ code: string }>("/api/jomart", {
        method: "POST",
        body: {
          title, about, minAmount: min, maxAmount: max, maxPeople: Number(maxPeople), listed,
          joinUntil: new Date(start + joinH * 3600_000).toISOString(), payUntil: new Date(start + (joinH + payH) * 3600_000).toISOString(),
        },
      });
      router.push(`/jomart/${r.code}`);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const shell = (inner: React.ReactNode) => (<><div className="scene dim" /><Header /><main className="narrow" style={{ maxWidth: 560 }}>{inner}</main></>);
  if (!gate) return shell(<div className="card center"><span className="spin" /></div>);
  if (!gate.admin && gate.stars < gate.need)
    return shell(
      <div className="card center">
        <div style={{ fontSize: 40 }}>⭐</div>
        <h1 style={{ marginTop: 4 }}>{tr("Жұлдыз жинаңыз", "Соберите звёзды")}</h1>
        <p><Stars n={gate.stars} size={28} /></p>
        <p className="soft">
          {tr(`Жомарт Сантаны тек сенімді адамдар ашады: кемінде ${gate.need} жұлдыз керек. Ашық Санталарға қатысып, уақытында аударыңыз. Әр адал аударым +10 ұпай береді.`,
              `Щедрого Санту открывают только надёжные участники: нужно минимум ${gate.need} звезды. Участвуйте в открытых Сантах и переводите вовремя. Каждый честный перевод даёт +10 очков.`)}
        </p>
        <Link href="/jomart" className="btn btn-red"><Icon name="arrow" /> {tr("Ашық Санталар", "Открытые Санты")}</Link>
      </div>
    );

  const a = Number(min), b = Number(max);
  const bad = a < 1000 ? tr("Ең аз сома 1 000 ₸-ден кем болмауы керек", "Минимум не меньше 1 000 ₸")
    : b > 1_000_000 ? tr("Ең көп сома 1 000 000 ₸-ден аспауы керек", "Максимум не больше 1 000 000 ₸")
    : b < a ? tr("Ең аз сома ең көп сомадан аспауы керек", "Минимум не может быть больше максимума")
    : b > a * 10 ? tr(`Ең көп сома ең аз сомадан 10 еседен аспауы керек: ең көбі ${tenge(a * 10)}`, `Максимум не больше минимума в 10 раз: не больше ${tenge(a * 10)}`)
    : "";

  return shell(
    <form className="card" onSubmit={submit}>
      <h1 style={{ marginTop: 0 }}>{tr("Жомарт Санта ашу", "Создать Щедрого Санту")}</h1>
      <label className="f" htmlFor="t">{tr("Атауы", "Название")}</label>
      <input id="t" className="input" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("Мысалы: Threads Санта 2027", "Например: Threads Санта 2027")} />
      <label className="f" htmlFor="ab">{tr("Пост мәтіні (міндетті емес)", "Текст поста (необязательно)")}</label>
      <textarea id="ab" className="input" rows={3} maxLength={600} value={about} onChange={(e) => setAbout(e.target.value)}
        placeholder={tr("Қатысушыларға бірер сөз: кімдерге арналған, қандай көңіл-күй…", "Пару слов участникам: для кого, какое настроение…")} />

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
      {bad ? <div className="hint-bad">{bad}</div> : (
        <p className="soft small">{tr(`Әркім ${tenge(a)} мен ${tenge(b)} аралығында аударады. Ереже: 1 000 ₸ – 1 000 000 ₸, ең көбі ең азынан 10 еседен аспайды.`, `Каждый переводит от ${tenge(a)} до ${tenge(b)}. Правило: 1 000 ₸ – 1 000 000 ₸, максимум не больше минимума в 10 раз.`)}</p>
      )}

      <label className="f" htmlFor="mp">{tr("Ең көп қатысушы саны (кемінде 3 адам жиналуы керек)", "Максимум участников (нужно собрать минимум 3)")}</label>
      <input id="mp" className="input" inputMode="numeric" value={maxPeople} onChange={(e) => setMaxPeople(e.target.value.replace(/\D/g, ""))} />

      <div className="f" style={{ marginTop: 14 }}>{tr("Тіркелу қанша уақыт жүреді", "Сколько длится регистрация")}</div>
      <div className="chips">
        {JOIN_HOURS.map((h) => <button type="button" key={h} className={`chip ${joinH === h ? "sel" : ""}`} onClick={() => setJoinH(h)}>{label(h)}</button>)}
      </div>
      <div className="f" style={{ marginTop: 14 }}>{tr("Жеребеден кейін аударуға уақыт", "Время на перевод после жеребьёвки")}</div>
      <div className="chips">
        {PAY_HOURS.map((h) => <button type="button" key={h} className={`chip ${payH === h ? "sel" : ""}`} onClick={() => setPayH(h)}>{label(h)}</button>)}
      </div>
      <div className="note">
        🎲 {tr("Жеребе", "Жеребьёвка")}: <b>{fmtWhen(joinAt, lang)}</b><br />
        💸 {tr("Аудару мерзімі", "Перевести до")}: <b>{fmtWhen(payAt, lang)}</b>
        <div className="small soft" style={{ marginTop: 4 }}>{tr("Бәрі ертерек аударып, растаса, Санта сол сәтте жабылады. Аудармағандар 90 күнге бұғатталады.", "Если все переведут и подтвердят раньше, Санта закроется сразу. Кто не переведёт, будет заблокирован на 90 дней.")}</div>
      </div>

      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14 }}>
        <input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} />
        {tr("Жалпы лентада көрсету", "Показывать в общей ленте")}
      </label>

      {err && <div className="err">{err}</div>}
      <button className="btn btn-red btn-block mt" disabled={busy || !!bad}>
        {busy ? <span className="spin" /> : <Icon name="arrow" />} {tr("Ашу", "Создать")}
      </button>
    </form>
  );
}
