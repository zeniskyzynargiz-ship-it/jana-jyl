"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";

export default function CreatePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [min, setMin] = useState("5000");
  const [max, setMax] = useState("7000");
  const [date, setDate] = useState("");
  const [people, setPeople] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<{ user: any }>("/api/auth/me")
      .then((d) => { if (!d.user) router.replace("/login?mode=register&next=/create"); })
      .catch(() => {});
  }, [router]);

  const names = people.split(/\n|,/).map((s) => s.trim()).filter(Boolean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (names.length < 3) return setErr("Кемінде 3 қатысушы жазыңыз (өзіңізді де қосуды ұмытпаңыз).");
    setBusy(true);
    try {
      const r = await api<{ adminToken: string }>("/api/events", {
        method: "POST",
        body: { name, minPrice: min, maxPrice: max, exchangeDate: date, participants: names },
      });
      router.push(`/admin/${r.adminToken}?new=1`);
    } catch (e: any) {
      if (e.code === "LOGIN_REQUIRED") return router.replace("/login?next=/create");
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        <form className="card" onSubmit={submit}>
          <h1>Құпия Санта ашу</h1>
          <p className="soft" style={{ margin: 0 }}>Бір минутта дайын болады.</p>

          <label className="f" htmlFor="n">Кештің атауы</label>
          <input id="n" className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Мысалы: Отбасы 2027" />

          <label className="f">Сыйлық бағасы, ₸</label>
          <div className="row">
            <input className="input" inputMode="numeric" required value={min} onChange={(e) => setMin(e.target.value)} placeholder="ең аз" aria-label="Ең аз баға" />
            <input className="input" inputMode="numeric" required value={max} onChange={(e) => setMax(e.target.value)} placeholder="ең көп" aria-label="Ең көп баға" />
          </div>

          <label className="f" htmlFor="d">Сыйлық беру күні <span className="muted">(міндетті емес)</span></label>
          <input id="d" className="input" maxLength={40} value={date} onChange={(e) => setDate(e.target.value)} placeholder="Мысалы: 31 желтоқсан" />

          <label className="f" htmlFor="p">Қатысушылар <span className="muted">(әр жолға бір есім)</span></label>
          <textarea id="p" className="input" value={people} onChange={(e) => setPeople(e.target.value)} placeholder={"Айгерім\nДәурен\nМадина\nӨзіңіздің есіміңіз"} />
          <div className="small muted" style={{ marginTop: 6 }}>
            {names.length} адам. Өзіңіз де ойнасаңыз, есіміңізді қосыңыз. Кейін адам қосуға да болады.
          </div>

          {err && <div className="err">{err}</div>}

          <button className="btn btn-red btn-block mt" disabled={busy}>
            {busy ? <span className="spin" /> : <Icon name="gift" />} Кешті ашу
          </button>
        </form>
      </main>
    </>
  );
}
