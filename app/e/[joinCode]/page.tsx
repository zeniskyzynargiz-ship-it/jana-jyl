"use client";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";

type View = {
  event: { name: string; minPrice: number; maxPrice: number; exchangeDate: string | null; status: string; joinCode: string };
  people: { id: string; name: string; taken: boolean }[];
  myCode: string | null;
};

export default function EventJoinPage({ params }: { params: Promise<{ joinCode: string }> }) {
  const { joinCode } = use(params);
  const router = useRouter();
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
        <h1>Кеш табылмады</h1>
        <p className="soft">{loadErr}</p>
        <Link href="/join" className="btn btn-ghost mt">Кодпен кіру</Link>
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
        <div className="muted small">Құпия Санта шақыруы</div>
        <h1>«{event.name}»</h1>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 10 }}>
          <span className="price">{tenge(event.minPrice)} – {tenge(event.maxPrice)}</span>
          {event.exchangeDate && <span className="pill">📅 {event.exchangeDate}</span>}
        </div>
      </div>

      <div className="card">
        <h2>Сіз кімсіз?</h2>
        <p className="soft small" style={{ marginTop: 0 }}>
          Тізімнен өз атыңызды таңдаңыз. Таңдалған атты басқа ешкім ала алмайды, ал бұл телефон есте қалады.
        </p>
        {free.length === 0 ? (
          <div className="note">Барлық ат таңдалып қойған. Атыңыз жоқ болса, төмендегі батырманы басыңыз.</div>
        ) : (
          <div className="names">
            {free.map((p) => (
              <button key={p.id} type="button" className={`name-btn ${sel === p.id ? "sel" : ""}`} onClick={() => setSel(p.id)}>
                {p.name}
              </button>
            ))}
            {taken.map((p) => (
              <button key={p.id} type="button" className="name-btn" disabled>
                {p.name}<small>таңдалған</small>
              </button>
            ))}
          </div>
        )}
        {err && <div className="err">{err}</div>}
        <button className="btn btn-red btn-block mt" disabled={!sel || busy} onClick={pick}>
          {busy ? <span className="spin" /> : <Icon name="check" />} {selName ? `Иә, мен ${selName}` : "Атыңызды таңдаңыз"}
        </button>

        <div style={{ marginTop: 18, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <button className="linkbtn" onClick={() => { setHelp("missing"); setSent(false); setHErr(""); }}>Менің атым тізімде жоқ</button>
          {taken.length > 0 && (
            <button className="linkbtn" onClick={() => { setHelp("taken"); setSent(false); setHErr(""); }}>Менің атымды басқа біреу таңдап қойған</button>
          )}
        </div>
      </div>

      {help && (
        <div className="overlay" role="dialog" aria-modal="true" onClick={() => setHelp(null)}>
          <form className="dialog" onClick={(e) => e.stopPropagation()} onSubmit={sendHelp}>
            {sent ? (
              <>
                <h3>Хабар жіберілді ✅</h3>
                <p className="soft small">
                  Кеш иесі көріп, {help === "taken" ? "атыңызды босатады" : "сізді тізімге қосады"}. Сосын осы сілтемені қайта ашып, атыңызды таңдаңыз.
                </p>
                <div className="btns"><button type="button" className="btn btn-red btn-sm" onClick={() => setHelp(null)}>Жабу</button></div>
              </>
            ) : (
              <>
                <h3>{help === "taken" ? "Атымды басқа біреу таңдап қойған" : "Менің атым тізімде жоқ"}</h3>
                <p className="soft small">Кеш иесіне хабар барады.</p>
                {help === "taken" ? (
                  <>
                    <label className="f">Қай ат сіздікі?</label>
                    <div className="names" style={{ marginTop: 6 }}>
                      {taken.map((p) => (
                        <button key={p.id} type="button" className={`name-btn ${hPerson === p.id ? "sel" : ""}`} onClick={() => setHPerson(p.id)}>{p.name}</button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <label className="f">Атыңыз</label>
                    <input className="input" maxLength={40} value={hName} onChange={(e) => setHName(e.target.value)} />
                  </>
                )}
                <label className="f">Телефон не WhatsApp <span className="muted">(міндетті емес)</span></label>
                <input className="input" maxLength={80} inputMode="tel" value={hContact} onChange={(e) => setHContact(e.target.value)} placeholder="+7 7__ ___ __ __" />
                {hErr && <div className="err">{hErr}</div>}
                <div className="btns">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHelp(null)}>Бас тарту</button>
                  <button className="btn btn-red btn-sm" disabled={busy || (help === "taken" ? !hPerson : !hName.trim())}>Жіберу</button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </>
  );
}
