"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { FEATURES, MINUTES, ROLE_LABEL, STATUS_LABEL, TEMPLATE, TIER_LABEL, fmtDay, seasonDays } from "@/lib/ayaz-ui";
import PackageCard from "@/components/PackageCard";

const CITIES = [
  "Алматы", "Астана", "Шымкент", "Ақтөбе", "Қарағанды", "Тараз", "Өскемен", "Павлодар", "Атырау", "Семей",
  "Қостанай", "Қызылорда", "Орал", "Петропавл", "Ақтау", "Түркістан", "Көкшетау", "Талдықорған", "Екібастұз", "Жезқазған",
];
const TIERS = ["basic", "pro", "premium"];
const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

type PkDraft = { price: string; items: string; minutes: number; features: string[] };
const blankPk = (): Record<string, PkDraft> =>
  Object.fromEntries(TIERS.map((t) => [t, { price: "", items: "", ...TEMPLATE[t], features: [...TEMPLATE[t].features] }]));

type Booking = {
  id: string; tier: string; price: number; day: string; slot: string; customerName: string; customerPhone: string;
  address: string; note: string | null; status: string;
};

/** Shrinks a picked image to a ≤480px JPEG data URL so it stays small in the database. */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const max = 480;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad image")); };
    img.src = url;
  });
}

export default function PerformerMe() {
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();
  const [loaded, setLoaded] = useState(false);
  const [exists, setExists] = useState(false);
  const [perfId, setPerfId] = useState("");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState("duo");
  const [city, setCity] = useState("Алматы");
  const [phone, setPhone] = useState("");
  const [about, setAbout] = useState("");
  const [photo, setPhoto] = useState<string | null | undefined>(undefined); // undefined = keep
  const [hasPhoto, setHasPhoto] = useState(false);
  const [pk, setPk] = useState<Record<string, PkDraft>>(blankPk);
  const [dates, setDates] = useState<string[]>([]);
  const [timeFrom, setTimeFrom] = useState("10:00");
  const [timeTo, setTimeTo] = useState("23:00");
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [ver, setVer] = useState(0);
  const days = seasonDays();

  function load() {
    api<{ performer: any; bookings: Booking[] }>("/api/ayaz/me").then((r) => {
      setBookings(r.bookings);
      const p = r.performer;
      if (p) {
        setExists(true); setPerfId(p.id); setName(p.name); setRole(p.role); setCity(p.city); setPhone(p.phone); setAbout(p.about);
        setHasPhoto(p.hasPhoto); setDates(p.dates); setTimeFrom(p.timeFrom); setTimeTo(p.timeTo); setActive(p.active);
        const next = blankPk();
        for (const t of TIERS) next[t] = { ...next[t], features: [] };
        for (const x of p.packages) next[x.tier] = { price: String(x.price), items: x.items, minutes: x.minutes ?? 0, features: x.features ?? [] };
        setPk(next);
      } else {
        const y = days[0].slice(0, 4);
        setDates([`${y}-12-30`, `${y}-12-31`]);
      }
      setLoaded(true);
    }).catch((e) => {
      if (e.code === "LOGIN_REQUIRED") router.replace("/login?next=/ayaz/me");
      else { setErr(e.message); setLoaded(true); }
    });
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, []);

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try { setPhoto(await resizeImage(f)); }
    catch { setErr(tr("Суретті ашу мүмкін болмады. Басқа сурет таңдаңыз.", "Не удалось открыть фото. Выберите другое.")); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setSaved(false);
    try {
      await api("/api/ayaz/me", {
        method: "PUT",
        body: {
          name, role, city, phone, about, photo, dates, timeFrom, timeTo, active,
          packages: TIERS.map((t) => ({ tier: t, ...pk[t] })),
        },
      });
      setSaved(true); setPhoto(undefined); setVer((v) => v + 1); load();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function setStatus(id: string, status: "accepted" | "declined") {
    try {
      await api(`/api/ayaz/me/bookings/${id}`, { method: "POST", body: { status } });
      setBookings((list) => list.map((b) => (b.id === id ? { ...b, status } : b)));
    } catch (e: any) { setErr(e.message); }
  }

  const toggleDay = (d: string) => setDates((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d].sort()));
  const photoSrc = photo ?? (photo === undefined && hasPhoto ? `/api/ayaz/${perfId}/photo?v=${ver}` : null);

  if (!loaded) return (<><div className="scene dim" /><Header /><main className="narrow"><div className="card center"><span className="spin" /></div></main></>);

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 640 }}>
        {exists && (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>{tr("Тапсырыстар", "Заказы")} ({bookings.filter((b) => b.status !== "declined").length})</h2>
            {bookings.length === 0 ? (
              <p className="soft small">{tr("Әзірге тапсырыс жоқ. Профиліңіздің сілтемесін әлеуметтік желіде бөлісіңіз.", "Заказов пока нет. Поделитесь ссылкой на профиль в соцсетях.")}</p>
            ) : bookings.map((b) => (
              <div key={b.id} className={`booking ${b.status}`}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  <b>🗓 {fmtDay(b.day, lang)}, {b.slot}</b>
                  <span className="small">{tr(...(STATUS_LABEL[b.status] ?? STATUS_LABEL.new))}</span>
                </div>
                <div className="small" style={{ marginTop: 6 }}>
                  {tr(...TIER_LABEL[b.tier])} · <span className="gold">{tenge(b.price)}</span><br />
                  👤 {b.customerName} · <a href={`tel:${b.customerPhone.replace(/[^\d+]/g, "")}`}>{b.customerPhone}</a><br />
                  📍 {b.address}
                  {b.note && <><br />📝 {b.note}</>}
                </div>
                {b.status === "new" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <button type="button" className="btn btn-red btn-sm" onClick={() => setStatus(b.id, "accepted")}>{tr("Қабылдау", "Принять")}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStatus(b.id, "declined")}>{tr("Бас тарту", "Отклонить")}</button>
                  </div>
                )}
                {b.status === "accepted" && (
                  <button type="button" className="linkbtn" style={{ marginTop: 8 }} onClick={() => setStatus(b.id, "declined")}>{tr("Бас тарту", "Отклонить")}</button>
                )}
              </div>
            ))}
          </div>
        )}

        <form className="card" onSubmit={save}>
          <h1 style={{ marginTop: 0 }}>{exists ? tr("Менің профилім", "Мой профиль") : tr("Орындаушы болып тіркелу", "Стать исполнителем")}</h1>
          {exists && (
            <p className="small"><Link href={`/ayaz/p/${perfId}`}>{tr("Профильді клиент көзімен көру →", "Посмотреть профиль глазами клиента →")}</Link></p>
          )}

          <div className="perf-hero">
            <div className="perf-photo" style={{ width: 120 }}>
              {photoSrc ? <img src={photoSrc} alt="" /> : <span>🎅</span>}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer" }}>
                📷 {tr("Сурет таңдау", "Выбрать фото")}
                <input type="file" accept="image/*" onChange={pickPhoto} hidden />
              </label>
              {photoSrc && <button type="button" className="linkbtn" onClick={() => setPhoto(null)}>{tr("Суретті өшіру", "Удалить фото")}</button>}
            </div>
          </div>

          <label className="f" htmlFor="pn">{tr("Аты (клиенттер көреді)", "Имя (видят клиенты)")}</label>
          <input id="pn" className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Мысалы: Ерлан Аяз ата", "Например: Ерлан, Дед Мороз")} />
          <div className="row">
            <div>
              <label className="f" htmlFor="pr">{tr("Кім боласыз", "Кто вы")}</label>
              <select id="pr" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{tr(...v)}</option>)}
              </select>
            </div>
            <div>
              <label className="f" htmlFor="pc">{tr("Қала", "Город")}</label>
              <select id="pc" className="input" value={city} onChange={(e) => setCity(e.target.value)}>
                {(CITIES.includes(city) ? CITIES : [city, ...CITIES]).map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <label className="f" htmlFor="pp">{tr("Телефон (WhatsApp)", "Телефон (WhatsApp)")}</label>
          <input id="pp" className="input" required type="tel" inputMode="tel" maxLength={24} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+7 7__ ___ __ __" />
          <label className="f" htmlFor="pa">{tr("Өзіңіз туралы (міндетті емес)", "О себе (необязательно)")}</label>
          <textarea id="pa" className="input" rows={3} maxLength={600} value={about} onChange={(e) => setAbout(e.target.value)}
            placeholder={tr("Тәжірибеңіз, тілдер, костюм…", "Опыт, языки, костюм…")} />

          <h2>{tr("Пакеттер", "Пакеты")}</h2>
          <p className="soft small" style={{ marginTop: -6 }}>{tr("Шаблон дайын: бағасын жазып, керегін белгілеңіз. Бағасы жоқ пакет көрсетілмейді.", "Шаблон готов: укажите цену и отметьте нужное. Пакет без цены не показывается.")}</p>
          {TIERS.map((t) => {
            const d = pk[t];
            const upd = (x: Partial<PkDraft>) => setPk({ ...pk, [t]: { ...d, ...x } });
            const flip = (k: string) => upd({ features: d.features.includes(k) ? d.features.filter((y) => y !== k) : [...d.features, k] });
            return (
              <div key={t} className="pk" style={{ cursor: "default", marginBottom: 12 }}>
                <div className="pk-top" style={{ alignItems: "center" }}>
                  <span>{tr(...TIER_LABEL[t])}</span>
                  <input className="input" style={{ maxWidth: 140, margin: 0 }} inputMode="numeric" placeholder={tr("баға ₸", "цена ₸")}
                    value={d.price} onChange={(e) => upd({ price: e.target.value.replace(/[^\d]/g, "") })} />
                </div>
                <div className="small soft" style={{ marginTop: 10 }}>{tr("Ұзақтығы", "Длительность")}</div>
                <div className="feat-pick">
                  {MINUTES.map((m) => (
                    <button type="button" key={m} className={`chip ${d.minutes === m ? "sel" : ""}`} onClick={() => upd({ minutes: d.minutes === m ? 0 : m })}>{m} {tr("мин", "мин")}</button>
                  ))}
                </div>
                <div className="small soft" style={{ marginTop: 10 }}>{tr("Ішінде не бар (белгілеңіз)", "Что входит (отметьте)")}</div>
                <div className="feat-pick">
                  {FEATURES.map((f) => (
                    <button type="button" key={f.key} className={`chip ${d.features.includes(f.key) ? "sel" : ""}`} onClick={() => flip(f.key)}>{f.icon} {tr(f.kk, f.ru)}</button>
                  ))}
                </div>
                <textarea className="input" rows={2} maxLength={600} style={{ marginTop: 10 }} value={d.items}
                  onChange={(e) => upd({ items: e.target.value })}
                  placeholder={tr("Қосымша (міндетті емес): мысалы, жол ақысы бөлек", "Дополнительно (необязательно): например, дорога оплачивается отдельно")} />
              </div>
            );
          })}
          {TIERS.some((t) => Number(pk[t].price) > 0) && (
            <>
              <div className="small soft" style={{ marginTop: 6 }}>{tr("Клиенттер былай көреді:", "Так видят клиенты:")}</div>
              <div className="pk-list" style={{ marginTop: 8 }}>
                {TIERS.filter((t) => Number(pk[t].price) > 0 && (pk[t].features.length || pk[t].items.trim())).map((t) => (
                  <PackageCard key={t} p={{ tier: t, price: Number(pk[t].price), items: pk[t].items.trim(), minutes: pk[t].minutes || undefined, features: pk[t].features }} />
                ))}
              </div>
            </>
          )}

          <h2>{tr("Жұмыс күндері", "Рабочие дни")}</h2>
          <div className="chips">
            {days.map((d) => (
              <button type="button" key={d} className={`chip ${dates.includes(d) ? "sel" : ""}`} onClick={() => toggleDay(d)}>{fmtDay(d, lang)}</button>
            ))}
          </div>
          <div className="row">
            <div>
              <label className="f" htmlFor="tf">{tr("Сағат бастап", "С")}</label>
              <select id="tf" className="input" value={timeFrom} onChange={(e) => setTimeFrom(e.target.value)}>
                {TIMES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="f" htmlFor="tt">{tr("Сағатқа дейін", "До")}</label>
              <select id="tt" className="input" value={timeTo} onChange={(e) => setTimeTo(e.target.value)}>
                {TIMES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <p className="soft small">{tr("Клиент 30 минуттық уақыт таңдайды. Түн ортасына дейін болса, 00:00 таңдаңыз.", "Клиент выбирает слот по 30 минут. До полуночи — выберите 00:00.")}</p>

          <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 14 }}>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            {tr("Профиль клиенттерге көрінсін", "Показывать профиль клиентам")}
          </label>

          {err && <div className="err">{err}</div>}
          {saved && <div className="note">{tr("Сақталды ✓", "Сохранено ✓")}</div>}
          <button className="btn btn-red btn-block mt" disabled={busy}>
            {busy ? <span className="spin" /> : <Icon name="check" />} {tr("Сақтау", "Сохранить")}
          </button>
        </form>
      </main>
    </>
  );
}
