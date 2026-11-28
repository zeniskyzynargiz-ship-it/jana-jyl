"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { ROLE_LABEL, TIER_LABEL, fmtDay } from "@/lib/ayaz-ui";

type Detail = {
  performer: {
    id: string; name: string; role: string; city: string; phone: string; about: string; hasPhoto: boolean;
    packages: { tier: string; price: number; items: string }[]; dates: string[];
  };
  slots: string[];
  taken: string[];
};

const wa = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "").replace(/^8(\d{10})$/, "7$1")}`;

export default function PerformerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();
  const [d, setD] = useState<Detail | null>(null);
  const [missing, setMissing] = useState(false);
  const [tier, setTier] = useState("");
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    api<Detail>(`/api/ayaz/${id}`).then((r) => {
      setD(r);
      setTier((t) => t || r.performer.packages[0]?.tier || "");
      setDay((x) => x || (r.performer.dates.includes(`${new Date().getFullYear()}-12-31`) ? `${new Date().getFullYear()}-12-31` : r.performer.dates[0] || ""));
    }).catch(() => setMissing(true));
  }, [id]);
  useEffect(load, [load]);

  async function book(e: React.FormEvent) {
    e.preventDefault();
    if (!slot) { setErr(tr("Уақытты таңдаңыз", "Выберите время")); return; }
    setBusy(true); setErr("");
    try {
      const r = await api<{ token: string }>(`/api/ayaz/${id}/book`, { method: "POST", body: { tier, day, slot, name, phone, address, note } });
      try {
        const list = JSON.parse(localStorage.getItem("jjp_bookings") || "[]");
        localStorage.setItem("jjp_bookings", JSON.stringify([r.token, ...list.filter((t: string) => t !== r.token)].slice(0, 20)));
      } catch {}
      router.push(`/ayaz/booking/${r.token}`);
    } catch (e: any) {
      setErr(e.message);
      if (e.code === "SLOT_TAKEN") { setSlot(""); load(); }
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <>
        <div className="scene dim" /><Header />
        <main className="narrow"><div className="card center">
          <p className="soft">{tr("Орындаушы табылмады.", "Исполнитель не найден.")}</p>
          <Link href="/ayaz" className="btn btn-ghost">← {tr("Тізімге", "К списку")}</Link>
        </div></main>
      </>
    );
  }
  if (!d) return (<><div className="scene dim" /><Header /><main className="narrow"><div className="card center"><span className="spin" /></div></main></>);

  const p = d.performer;
  const pkg = p.packages.find((x) => x.tier === tier);
  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 640 }}>
        <Link href="/ayaz" className="linkbtn">← {tr("Барлық орындаушылар", "Все исполнители")}</Link>
        <div className="card" style={{ marginTop: 8 }}>
          <div className="perf-hero">
            <div className="perf-photo">
              {p.hasPhoto ? <img src={`/api/ayaz/${p.id}/photo`} alt={p.name} /> : <span>🎅</span>}
            </div>
            <div style={{ flex: 1, minWidth: 180 }}>
              <h1 style={{ margin: 0 }}>{p.name}</h1>
              <div className="soft">{tr(...(ROLE_LABEL[p.role] ?? ROLE_LABEL.duo))} · {p.city}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                <a className="btn btn-ghost btn-sm" href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>📞 {p.phone}</a>
                <a className="btn btn-ghost btn-sm" href={wa(p.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              </div>
            </div>
          </div>
          {p.about && <p className="soft" style={{ whiteSpace: "pre-line", marginTop: 14 }}>{p.about}</p>}
        </div>

        <form className="card" onSubmit={book}>
          <h2 style={{ marginTop: 0 }}>1. {tr("Пакетті таңдаңыз", "Выберите пакет")}</h2>
          <div className="pk-list">
            {p.packages.map((x) => (
              <button type="button" key={x.tier} className={`pk ${tier === x.tier ? "sel" : ""}`} onClick={() => setTier(x.tier)}>
                <div className="pk-top"><span>{tr(...TIER_LABEL[x.tier])}</span><span className="gold">{tenge(x.price)}</span></div>
                <div className="pk-items">{x.items}</div>
              </button>
            ))}
          </div>

          <h2>2. {tr("Күнін таңдаңыз", "Выберите дату")}</h2>
          <div className="chips">
            {p.dates.map((x) => (
              <button type="button" key={x} className={`chip ${day === x ? "sel" : ""}`} onClick={() => { setDay(x); setSlot(""); }}>{fmtDay(x, lang)}</button>
            ))}
          </div>

          <h2>3. {tr("Уақытын таңдаңыз", "Выберите время")}</h2>
          <p className="soft small" style={{ marginTop: -6 }}>{tr("Әр уақыт 30 минут. Сызылғандары бос емес.", "Каждый слот 30 минут. Зачёркнутые заняты.")}</p>
          <div className="slots">
            {d.slots.map((s) => {
              const busySlot = d.taken.includes(`${day} ${s}`);
              return (
                <button type="button" key={s} disabled={busySlot} className={`chip ${slot === s ? "sel" : ""}`} onClick={() => setSlot(s)}>{s}</button>
              );
            })}
          </div>

          <h2>4. {tr("Сіздің деректеріңіз", "Ваши данные")}</h2>
          <label className="f" htmlFor="bn">{tr("Атыңыз", "Ваше имя")}</label>
          <input id="bn" className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <label className="f" htmlFor="bp">{tr("Телефон", "Телефон")}</label>
          <input id="bp" className="input" required type="tel" inputMode="tel" maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+7 7__ ___ __ __" />
          <label className="f" htmlFor="ba">{tr("Мекенжай", "Адрес")}</label>
          <textarea id="ba" className="input" required rows={2} maxLength={300} value={address} onChange={(e) => setAddress(e.target.value)}
            placeholder={tr("Көше, үй, пәтер, подъезд, қабат", "Улица, дом, квартира, подъезд, этаж")} />
          <label className="f" htmlFor="bnote">{tr("Қосымша (міндетті емес)", "Дополнительно (необязательно)")}</label>
          <textarea id="bnote" className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={tr("Балалардың аты, жасы, сыйлықтар қайда тұрады…", "Имена и возраст детей, где лежат подарки…")} />

          {pkg && day && slot && (
            <div className="note">
              {tr(...TIER_LABEL[pkg.tier])} · <b>{tenge(pkg.price)}</b> · {fmtDay(day, lang)}, {slot}
            </div>
          )}
          <p className="soft small" style={{ marginTop: 10 }}>
            {tr("Төлем орындаушымен тікелей келісіледі. Платформа тек байланыстырады.", "Оплата согласуется напрямую с исполнителем. Платформа только соединяет.")}
          </p>
          {err && <div className="err">{err}</div>}
          <button className="btn btn-red btn-block mt" disabled={busy || !tier || !day}>
            {busy ? <span className="spin" /> : <Icon name="arrow" />} {tr("Тапсырыс беру", "Заказать")}
          </button>
        </form>
      </main>
    </>
  );
}
