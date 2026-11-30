"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { productByKey } from "@/lib/plans";
import { fmtWhen, timeLeft } from "@/lib/jomart-ui";

type Data = {
  stats: Record<string, number>;
  pending: { id: string; code: string; product: string; amount: number; expiresAt: string; email: string; name: string | null }[];
  paid: { id: string; code: string; product: string; amount: number; paidAt: string; email: string; name: string | null }[];
  users: { id: string; email: string; name: string | null; createdAt: string; credits: number; santaCredits: number; jomartCredits: number; unlimitedUntil: string | null; games: boolean; santas: number; jomarts: number; sent_ok: number; banned: boolean }[];
  active: { email: string; name: string | null; n: number }[];
  bans: { id: string; reason: string; until: string; email: string | null; name: string | null; member: string | null; event: string | null; eventCode: string | null }[];
};

export default function Panel() {
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();
  const [d, setD] = useState<Data | null>(null);
  const [denied, setDenied] = useState(false);
  const [q, setQ] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<{ code: string; product: string; amount: number; status: string; expiresAt: string; email: string; name: string | null } | null>(null);
  const [lookErr, setLookErr] = useState("");

  // as soon as 6 digits are typed, look the order up
  useEffect(() => {
    setFound(null); setLookErr("");
    if (code.length !== 6) return;
    let live = true;
    api<any>(`/api/panel/order?code=${code}`).then((o) => { if (live) setFound(o); }).catch((e) => { if (live) setLookErr(e.message); });
    return () => { live = false; };
  }, [code]);

  const load = useCallback((search = "") => {
    api<Data>(`/api/panel?q=${encodeURIComponent(search)}`).then(setD).catch((e) => {
      if (e.status === 401 || e.status === 403) router.replace("/panel/login");
      else setDenied(true);
    });
  }, [router]);
  useEffect(() => { load(); }, [load]);

  async function activate(c: string) {
    setBusy(true); setErr(""); setMsg("");
    try {
      const r = await api<any>("/api/panel/activate", { method: "POST", body: { code: c } });
      const p = productByKey(r.product);
      setMsg(tr(`Қосылды ✅ ${r.name || r.email}: ${p?.kk} (${tenge(r.amount)})`, `Подключено ✅ ${r.name || r.email}: ${p?.ru} (${tenge(r.amount)})`));
      setCode(""); load(q);
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }
  async function unban(id: string) {
    if (!confirm(tr("Бұғатты алып тастайсыз ба?", "Снять блокировку?"))) return;
    await api("/api/panel/unban", { method: "POST", body: { id } }).catch(() => {});
    load(q);
  }

  const shell = (inner: React.ReactNode) => (<><div className="scene dim" /><Header /><main className="wrap" style={{ maxWidth: 960 }}>{inner}</main></>);
  if (denied) return shell(<div className="card center"><p className="soft">{tr("Бұл бет тек сайт әкімшісіне арналған.", "Эта страница только для администратора сайта.")}</p><Link href="/" className="btn btn-ghost">{tr("Басты бет", "Главная")}</Link></div>);
  if (!d) return shell(<div className="card center"><span className="spin" /></div>);
  const s = d.stats;
  const reason = (r: string) => (r === "not_sent" ? tr("мерзімінде аудармады", "не перевёл в срок") : tr("ұйымдастырушы: аудармады", "организатор: не перевёл"));

  return shell(
    <>
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <h1 style={{ margin: 0 }}>👑 {tr("Админ кабинеті", "Админ-кабинет")}</h1>
          <button type="button" className="linkbtn" style={{ marginLeft: "auto" }} onClick={async () => { await api("/api/panel/login", { method: "DELETE" }).catch(() => {}); router.replace("/panel/login"); }}>{tr("Шығу", "Выйти")}</button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); activate(code); }} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label className="f" htmlFor="code">{tr("Клиенттің 6 санды коды (төлем түскен соң)", "6-значный код клиента (после оплаты)")}</label>
            <input id="code" className="input code-input" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="000000" />
          </div>
          <button className="btn btn-red" disabled={busy || code.length !== 6}><Icon name="check" /> {tr("Тарифті қосу", "Подключить тариф")}</button>
        </form>
        {found && (
          <div className="booking" style={{ marginTop: 12 }}>
            <div><b>{found.name || "—"}</b> <span className="soft small">{found.email}</span></div>
            <div className="small">{tr(productByKey(found.product)?.kk ?? found.product, productByKey(found.product)?.ru ?? found.product)} · <b className="gold">{tenge(found.amount)}</b></div>
            <div className="small soft">
              {found.status === "pending" ? tr(`Төлем күтуде · қалды: ${timeLeft(found.expiresAt, lang)}`, `Ждёт оплаты · осталось: ${timeLeft(found.expiresAt, lang)}`)
                : found.status === "paid" ? tr("Бұл код бұрын қосылған ✅", "Этот код уже подключён ✅")
                : found.status === "expired" ? tr("Кодтың мерзімі өткен", "Срок кода истёк") : tr("Бас тартылған", "Отменён")}
            </div>
            {found.status === "pending" && <button type="button" className="btn btn-red btn-block mt" disabled={busy} onClick={() => activate(found.code)}><Icon name="check" /> {tr("Төлем түсті, қосу", "Оплата есть, подключить")}</button>}
          </div>
        )}
        {lookErr && <div className="err">{lookErr}</div>}
        {msg && <div className="note">{msg}</div>}
        {err && <div className="err">{err}</div>}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Төлем күтудегі кодтар", "Ожидают оплаты")} ({d.pending.length})</h2>
        {d.pending.length === 0 ? <p className="soft small">{tr("Күтудегі код жоқ.", "Ожидающих кодов нет.")}</p> : (
          <div className="tbl-wrap"><table className="tbl tbl-cards">
            <thead><tr><th>{tr("Код", "Код")}</th><th>{tr("Тариф", "Тариф")}</th><th>{tr("Сома", "Сумма")}</th><th>{tr("Кім", "Кто")}</th><th>{tr("Қалды", "Осталось")}</th><th /></tr></thead>
            <tbody>{d.pending.map((o) => (
              <tr key={o.id}>
                <td data-l={tr("Код", "Код")}><b className="gold">{o.code}</b></td><td data-l={tr("Тариф", "Тариф")}>{tr(productByKey(o.product)?.kk ?? o.product, productByKey(o.product)?.ru ?? o.product)}</td>
                <td data-l={tr("Сома", "Сумма")}>{tenge(o.amount)}</td><td data-l={tr("Кім", "Кто")}>{o.name || ""}<br /><span className="soft">{o.email}</span></td><td data-l={tr("Қалды", "Осталось")}>{timeLeft(o.expiresAt, lang)}</td>
                <td className="tbl-act"><button type="button" className="btn btn-red btn-sm" disabled={busy} onClick={() => activate(o.code)}>{tr("Қосу", "Подключить")}</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Статистика", "Статистика")}</h2>
        <div className="stat-grid">
          <div><b>{s.users}</b><span>{tr("Тіркелгендер", "Зарегистрировано")}</span></div>
          <div><b>+{s.users_day}</b><span>{tr("Соңғы тәулікте", "За сутки")}</span></div>
          <div><b>+{s.users_week}</b><span>{tr("Соңғы аптада", "За неделю")}</span></div>
          <div><b>{s.active_week}</b><span>{tr("Аптадағы белсенді", "Активных за неделю")}</span></div>
          <div><b>{s.santas}</b><span>{tr("Құпия Санта кештері", "Тайных Сант")}</span></div>
          <div><b>{s.santa_people}</b><span>{tr("Оларда адам", "Людей в них")}</span></div>
          <div><b>{s.jomarts}</b><span>{tr(`Жомарт Санта (${s.jomarts_live} белсенді)`, `Щедрых Сант (${s.jomarts_live} активно)`)}</span></div>
          <div><b>{s.jomart_people}</b><span>{tr("Жомарт қатысушылары", "Участников Щедрых")}</span></div>
          <div><b>{s.transfers_ok}</b><span>{tr("Расталған аударым", "Подтверждённых переводов")}</span></div>
          <div><b>{s.bans}</b><span>{tr("Бұғатталғандар", "Заблокировано")}</span></div>
          <div><b>{s.performers}</b><span>{tr("Аяз аталар", "Дедов Морозов")}</span></div>
          <div><b>{s.bookings}</b><span>{tr("Аяз ата тапсырыстары", "Заказов Деда Мороза")}</span></div>
          <div><b className="gold">{tenge(s.revenue)}</b><span>{tr(`Түскен ақша (${s.paid_orders} төлем)`, `Доход (${s.paid_orders} оплат)`)}</span></div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Ережені бұзғандар", "Нарушители")} ({d.bans.length})</h2>
        {d.bans.length === 0 ? <p className="soft small">{tr("Бұғатталған адам жоқ.", "Заблокированных нет.")}</p> : (
          <div className="tbl-wrap"><table className="tbl tbl-cards">
            <thead><tr><th>{tr("Кім", "Кто")}</th><th>{tr("Себебі", "Причина")}</th><th>{tr("Қай Санта", "Какой Санта")}</th><th>{tr("Дейін", "До")}</th><th /></tr></thead>
            <tbody>{d.bans.map((b) => (
              <tr key={b.id}>
                <td data-l={tr("Кім", "Кто")}>{b.member || b.name || "—"}<br /><span className="soft">{b.email}</span></td><td data-l={tr("Себебі", "Причина")}>{reason(b.reason)}</td>
                <td data-l={tr("Қай Санта", "Какой Санта")}>{b.eventCode ? <Link href={`/jomart/${b.eventCode}`}>{b.event}</Link> : "—"}</td><td data-l={tr("Дейін", "До")}>{fmtWhen(b.until, lang)}</td>
                <td className="tbl-act"><button type="button" className="linkbtn" onClick={() => unban(b.id)}>{tr("Алып тастау", "Снять")}</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Ең белсенділер", "Самые активные")}</h2>
        {d.active.length === 0 ? <p className="soft small">{tr("Әзірге жоқ.", "Пока нет.")}</p> : d.active.map((a, i) => (
          <div key={a.email} className="small" style={{ padding: "4px 0" }}>{i + 1}. {a.name || a.email} <span className="soft">({a.email})</span> · <b>{a.n}</b> {tr("аударым", "переводов")}</div>
        ))}
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Тіркелгендер", "Пользователи")}</h2>
        <form onSubmit={(e) => { e.preventDefault(); load(q); }} style={{ display: "flex", gap: 8 }}>
          <input className="input" style={{ margin: 0 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Пошта не аты бойынша іздеу", "Поиск по почте или имени")} />
          <button className="btn btn-ghost">{tr("Іздеу", "Найти")}</button>
        </form>
        <div className="tbl-wrap" style={{ marginTop: 10 }}><table className="tbl tbl-cards">
          <thead><tr><th>{tr("Адам", "Пользователь")}</th><th>{tr("Тіркелді", "Регистрация")}</th><th>{tr("Тариф", "Тариф")}</th><th>{tr("Белсенділік", "Активность")}</th></tr></thead>
          <tbody>{d.users.map((u) => (
            <tr key={u.id}>
              <td data-l={tr("Адам", "Пользователь")}>{u.banned && "⛔ "}{u.name || "—"}<br /><span className="soft">{u.email}</span></td>
              <td data-l={tr("Тіркелді", "Регистрация")}>{fmtWhen(u.createdAt, lang)}</td>
              <td data-l={tr("Тариф", "Тариф")}>{u.unlimitedUntil && new Date(u.unlimitedUntil) > new Date() ? tr("Шексіз", "Безлимит") : `🎁${u.santaCredits} · 💸${u.jomartCredits}`}{u.games && " · 🎲"}</td>
              <td data-l={tr("Белсенділік", "Активность")}>{tr("Санта", "Санта")}: {u.santas} · {tr("Жомарт", "Щедрый")}: {u.jomarts} · {tr("аударды", "перевёл")}: {u.sent_ok}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Соңғы төлемдер", "Последние оплаты")}</h2>
        {d.paid.length === 0 ? <p className="soft small">{tr("Әзірге төлем жоқ.", "Оплат пока нет.")}</p> : d.paid.map((o) => (
          <div key={o.id} className="small" style={{ padding: "4px 0" }}>
            {fmtWhen(o.paidAt, lang)} · {o.name || o.email} · {tr(productByKey(o.product)?.kk ?? "", productByKey(o.product)?.ru ?? "")} · <b className="gold">{tenge(o.amount)}</b>
          </div>
        ))}
      </div>
    </>
  );
}
