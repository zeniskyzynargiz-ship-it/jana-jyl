"use client";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useTr } from "@/lib/lang";

type View = {
  event: { name: string; minPrice: number; maxPrice: number; exchangeDate: string | null; status: string; joinCode: string };
  people: { id: string; name: string; taken: boolean }[];
  myCode: string | null;
};

export default function EventJoinPage({ params }: { params: Promise<{ joinCode: string }> }) {
  const { joinCode } = use(params);
  const router = useRouter();
  const tr = useTr();
  const [v, setV] = useState<View | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [help, setHelp] = useState<null | "missing" | "taken">(null);
  const [hName, setHName] = useState("");
  const [hPerson, setHPerson] = useState("");
  const [hContact, setHContact] = useState("");
  const [hErr, setHErr] = useState("");
  const [sent, setSent] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<View>(`/api/e/${joinCode}`);
      if (r.myCode) return router.replace(`/j/${r.myCode}`);
      setV(r);
    } catch (e: any) { setLoadErr(e.message); }
  }, [joinCode, router]);

  useEffect(() => { load(); }, [load]);

  async function pick() {
    if (!sel) return;
    setBusy(true); setErr("");
    try {
      const r = await api<{ code: string }>(`/api/e/${joinCode}/pick`, { method: "POST", body: { participantId: sel } });
      router.push(`/j/${r.code}`);
    } catch (e: any) {
      setErr(e.message); setBusy(false); setSel(null); load();
    }
  }

  async function sendHelp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setHErr("");
    try {
      const person = v?.people.find((p) => p.id === hPerson);
      await api(`/api/e/${joinCode}/request`, {
        method: "POST",
        body: { kind: help, name: help === "taken" ? person?.name ?? "" : hName, participantId: hPerson, contact: hContact },
      });
      setSent(true);
    } catch (e: any) { setHErr(e.message); }
    finally { setBusy(false); }
  }

  const shell = (c: React.ReactNode) => (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">{c}</main>
    </>
  );

  if (loadErr)
    return shell(
      <div className="card center">
        <div style={{ fontSize: 48 }}>❄️</div>
        <h1>{tr("Кеш табылмады", "Праздник не найден")}</h1>
        <p className="soft">{loadErr}</p>
        <Link href="/join" className="btn btn-ghost mt">{tr("Кодпен кіру", "Вход по коду")}</Link>
      </div>
    );
  if (!v) return shell(<div className="card center"><span className="spin" /></div>);

  const { event, people } = v;
  const free = people.filter((p) => !p.taken);
  const taken = people.filter((p) => p.taken);
  const selName = people.find((p) => p.id === sel)?.name;

  return shell(
    <>
      <div className="card center">
        <div style={{ fontSize: 52 }}>🎁</div>
        <div className="muted small">{tr("Құпия Санта шақыруы", "Приглашение в Тайного Санту")}</div>
        <h1>«{event.name}»</h1>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 10 }}>
          <span className="price">{tenge(event.minPrice)} – {tenge(event.maxPrice)}</span>
          {event.exchangeDate && <span className="pill">📅 {event.exchangeDate}</span>}
        </div>
      </div>

      <div className="card">
        <h2>{tr("Сіз кімсіз?", "Кто вы?")}</h2>
        <p className="soft small" style={{ marginTop: 0 }}>
          {tr("Тізімнен өз атыңызды таңдаңыз. Таңдалған атты басқа ешкім ала алмайды, ал бұл телефон есте қалады.", "Выберите своё имя из списка. Выбранное имя больше никто не сможет взять, а этот телефон запомнится.")}
        </p>
        {free.length === 0 ? (
          <div className="note">{tr("Барлық ат таңдалып қойған. Атыңыз жоқ болса, төмендегі батырманы басыңыз.", "Все имена уже выбраны. Если вашего нет, нажмите кнопку ниже.")}</div>
        ) : (
          <div className="names">
            {free.map((p) => (
              <button key={p.id} type="button" className={`name-btn ${sel === p.id ? "sel" : ""}`} onClick={() => setSel(p.id)}>
                {p.name}
              </button>
            ))}
            {taken.map((p) => (
              <button key={p.id} type="button" className="name-btn" disabled>
                {p.name}<small>{tr("таңдалған", "занято")}</small>
              </button>
            ))}
          </div>
        )}
        {err && <div className="err">{err}</div>}
        <button className="btn btn-red btn-block mt" disabled={!sel || busy} onClick={pick}>
          {busy ? <span className="spin" /> : <Icon name="check" />} {selName ? tr(`Иә, мен ${selName}`, `Да, я ${selName}`) : tr("Атыңызды таңдаңыз", "Выберите имя")}
        </button>

        <div style={{ marginTop: 18, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <button className="linkbtn" onClick={() => { setHelp("missing"); setSent(false); setHErr(""); }}>{tr("Менің атым тізімде жоқ", "Моего имени нет в списке")}</button>
          {taken.length > 0 && (
            <button className="linkbtn" onClick={() => { setHelp("taken"); setSent(false); setHErr(""); }}>{tr("Менің атымды басқа біреу таңдап қойған", "Моё имя выбрал кто-то другой")}</button>
          )}
        </div>
      </div>

      {help && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setHelp(null)}>
          <form className="dialog" onClick={(e) => e.stopPropagation()} onSubmit={sendHelp}>
            {sent ? (
              <>
                <h3>{tr("Хабар жіберілді ✅", "Сообщение отправлено ✅")}</h3>
                <p className="soft small">
                  {help === "taken"
                    ? tr("Кеш иесі көріп, атыңызды босатады. Сосын осы сілтемені қайта ашып, атыңызды таңдаңыз.", "Организатор освободит ваше имя. Затем откройте эту ссылку снова и выберите себя.")
                    : tr("Кеш иесі көріп, сізді тізімге қосады. Сосын осы сілтемені қайта ашып, атыңызды таңдаңыз.", "Организатор добавит вас в список. Затем откройте эту ссылку снова и выберите себя.")}
                </p>
                <div className="btns"><button type="button" className="btn btn-red btn-sm" onClick={() => setHelp(null)}>{tr("Жабу", "Закрыть")}</button></div>
              </>
            ) : (
              <>
                <h3>{help === "taken" ? tr("Атымды басқа біреу таңдап қойған", "Моё имя выбрал кто-то другой") : tr("Менің атым тізімде жоқ", "Моего имени нет в списке")}</h3>
                <p className="soft small">{tr("Кеш иесіне хабар барады.", "Организатор получит сообщение.")}</p>
                {help === "taken" ? (
                  <>
                    <label className="f">{tr("Қай ат сіздікі?", "Какое имя ваше?")}</label>
                    <div className="names" style={{ marginTop: 6 }}>
                      {taken.map((p) => (
                        <button key={p.id} type="button" className={`name-btn ${hPerson === p.id ? "sel" : ""}`} onClick={() => setHPerson(p.id)}>{p.name}</button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <label className="f">{tr("Атыңыз", "Ваше имя")}</label>
                    <input className="input" maxLength={40} value={hName} onChange={(e) => setHName(e.target.value)} />
                  </>
                )}
                <label className="f">{tr("Телефон не WhatsApp", "Телефон или WhatsApp")} <span className="muted">{tr("(міндетті емес)", "(необязательно)")}</span></label>
                <input className="input" maxLength={80} inputMode="tel" value={hContact} onChange={(e) => setHContact(e.target.value)} placeholder="+7 7__ ___ __ __" />
                {hErr && <div className="err">{hErr}</div>}
                <div className="btns">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHelp(null)}>{tr("Бас тарту", "Отмена")}</button>
                  <button className="btn btn-red btn-sm" disabled={busy || (help === "taken" ? !hPerson : !hName.trim())}>{tr("Жіберу", "Отправить")}</button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </>
  );
}
