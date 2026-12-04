"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import JomartRules from "@/components/JomartRules";
import Stars from "@/components/Stars";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { fmtCardInput, fmtWhen, timeLeft } from "@/lib/jomart-ui";
import { resizeImage } from "@/lib/image";

type Msg = { id: string; mine: boolean; text: string; image: boolean; at: string };
type PairState = {
  pairId: string; sentAt: string | null; confirmedAt: string | null; disputedAt: string | null;
  resolved: string | null; hasReceipt: boolean; messages: Msg[];
};
type Row = { id: string; name: string; threads: string | null; phone: string; last4: string; done: number; stars: number; bans: number };
type View = {
  plan: { credits: number; unlimitedUntil: string | null; games: boolean; freeUsed: boolean; jomartTariff?: boolean } | null;
  event: {
    code: string; title: string; about: string; minAmount: number; maxAmount: number; maxPeople: number; joinUntil: string;
    payUntil: string; status: string; listed: boolean; approved: number; pending: number; isOwner: boolean;
    entryFee: number; entryWhatsapp: string | null;
  };
  me: { status: string; name: string; threads: string | null; last4: string } | null;
  banned: string | null;
  give: (PairState & { receiver: { name: string; threads: string | null; last4: string; card: string | null } }) | null;
  get: PairState | null;
  stats: { pairs: number; sent: number; confirmed: number; disputed: number } | null;
  unpaid: string[];
  owner: { pending: Row[]; approved: Row[]; disputes: (PairState & { giver: string; receiver: string })[]; notSent: string[] } | null;
};

function Chat({ code, side, messages, onSent, title }: { code: string; side: "give" | "get"; messages: Msg[]; onSent: () => void; title: string }) {
  const tr = useTr();
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  async function post(body: { text?: string; image?: string }) {
    setErr("");
    try { await api(`/api/jomart/${code}/message`, { method: "POST", body: { side, ...body } }); setText(""); onSent(); }
    catch (e: any) { setErr(e.message); }
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (text.trim()) await post({ text });
  }
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try { await post({ image: await resizeImage(f, 1000, 0.7), text: text.trim() }); }
    catch { setErr(tr("Суретті ашу мүмкін болмады", "Не удалось открыть фото")); }
  }
  return (
    <div style={{ marginTop: 14 }}>
      <div className="small soft">{title}</div>
      <div className="chat">
        {messages.length === 0 && <div className="small muted" style={{ textAlign: "center" }}>{tr("Әзірге хат жоқ", "Сообщений пока нет")}</div>}
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}`}>
            {m.text}
            {m.image && <a href={`/api/jomart/${code}/img/${m.id}`} target="_blank" rel="noopener noreferrer"><img className="chat-img" src={`/api/jomart/${code}/img/${m.id}`} alt={tr("Чек", "Чек")} loading="lazy" /></a>}
          </div>
        ))}
      </div>
      <form onSubmit={send} style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer", flex: "0 0 auto" }} aria-label={tr("Чек суретін жіберу", "Отправить фото чека")}>
          🧾<input type="file" accept="image/*" hidden onChange={pick} />
        </label>
        <input className="input" style={{ margin: 0 }} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Хат жазу…", "Написать…")} />
        <button className="btn btn-ghost btn-sm" aria-label={tr("Жіберу", "Отправить")}><Icon name="arrow" /></button>
      </form>
      {err && <div className="err">{err}</div>}
    </div>
  );
}

export default function JomartPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const tr = useTr();
  const { lang } = useLang();
  const [v, setV] = useState<View | null>(null);
  const [missing, setMissing] = useState("");
  const [user, setUser] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  // join form
  const [name, setName] = useState("");
  const [threads, setThreads] = useState("");
  const [phone, setPhone] = useState("");
  const [card, setCard] = useState("");
  const [agree, setAgree] = useState(false);
  // send form
  const [receipt, setReceipt] = useState<string | null>(null);
  const [cap, setCap] = useState("");

  const load = useCallback(() => {
    api<View>(`/api/jomart/${code}`).then((d) => {
      setV(d);
      setCap((c) => c || String(d.event.maxPeople));
    }).catch((e) => setMissing(e.message));
  }, [code]);
  useEffect(() => {
    load();
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((d) => {
      setUser(!!d.user);
      if (d.user?.name) setName((n) => n || d.user.name);
    }).catch(() => setUser(false));
  }, [load]);
  useEffect(() => {
    if (v?.event.status !== "drawn") return;
    const t = setInterval(load, 20000);
    return () => clearInterval(t);
  }, [v?.event.status, load]);

  const [needPlan, setNeedPlan] = useState(false);
  async function act(url: string, body?: unknown) {
    setBusy(true); setErr(""); setNeedPlan(false);
    try { await api(url, { method: "POST", body: body ?? {} }); load(); return true; }
    catch (e: any) { setErr(e.message); if (e.code === "NEED_PLAN") setNeedPlan(true); return false; }
    finally { setBusy(false); }
  }
  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(""), 2000); } catch {}
  }
  async function pickReceipt(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) try { setReceipt(await resizeImage(f, 900, 0.7)); } catch { setErr(tr("Суретті ашу мүмкін болмады", "Не удалось открыть фото")); }
  }

  const shell = (inner: React.ReactNode) => (
    <><div className="scene dim" /><Header /><main className="narrow" style={{ maxWidth: 620 }}>{inner}</main></>
  );
  if (missing) return shell(<div className="card center"><p className="soft">{missing}</p><Link href="/jomart" className="btn btn-ghost">← {tr("Жомарт Санта", "Щедрый Санта")}</Link></div>);
  if (!v) return shell(<div className="card center"><span className="spin" /></div>);

  const e = v.event;
  const link = typeof window !== "undefined" ? `${location.origin}/jomart/${e.code}` : "";
  const shareText = `${e.title}: ${tr("Жомарт Санта", "Щедрый Санта")} ${tenge(e.minAmount)} – ${tenge(e.maxAmount)}. ${link}`;
  const statusText = ({
    open: tr("Тіркелу жүріп жатыр", "Идёт регистрация"),
    drawn: tr("Жеребе тартылды. Аудару уақыты!", "Жеребьёвка прошла. Время переводить!"),
    closed: tr("Аяқталды", "Завершён"),
    cancelled: tr("Тоқтатылды", "Отменён"),
  } as Record<string, string>)[e.status];

  return shell(
    <>
      <Link href="/jomart" className="linkbtn">← {tr("Жомарт Санта", "Щедрый Санта")}</Link>
      <div className="card" style={{ marginTop: 8 }}>
        <div style={{ fontSize: 40 }}>💸🎅</div>
        <h1 style={{ marginTop: 4 }}>{e.title}</h1>
        {e.about && <p className="soft" style={{ whiteSpace: "pre-line" }}>{e.about}</p>}
        <div className="jm-facts">
          <div><span>{tr("Сома", "Сумма")}</span><b className="gold">{tenge(e.minAmount)} – {tenge(e.maxAmount)}</b></div>
          <div><span>{tr("Қатысушы", "Участники")}</span><b>{e.approved} / {e.maxPeople}</b></div>
          <div><span>{tr("Тіркелу", "Регистрация")}</span><b>{fmtWhen(e.joinUntil, lang)}</b></div>
          <div><span>{tr("Аудару мерзімі", "Перевести до")}</span><b>{fmtWhen(e.payUntil, lang)}</b></div>
        </div>
        <div className={`booking ${e.status === "open" || e.status === "drawn" ? "new" : e.status === "closed" ? "accepted" : "declined"}`} style={{ marginTop: 12 }}>
          <b>{statusText}</b>
          {e.status === "open" && <div className="small soft">{tr("Жеребеге дейін", "До жеребьёвки")}: {timeLeft(e.joinUntil, lang)}</div>}
          {e.status === "drawn" && <div className="small soft">{tr("Аударуға қалды", "На перевод осталось")}: {timeLeft(e.payUntil, lang)}</div>}
        </div>
        {e.status === "open" && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(link, "link")}><Icon name="copy" /> {copied === "link" ? tr("Көшірілді ✓", "Скопировано ✓") : tr("Сілтемені көшіру", "Скопировать ссылку")}</button>
            <a className="btn btn-ghost btn-sm" href={`https://www.threads.net/intent/post?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer"><Icon name="share" /> Threads</a>
          </div>
        )}
      </div>

      {v.banned && (
        <div className="err">
          <b>{tr("Сіз бұғатталғансыз", "Вы заблокированы")}</b><br />
          {tr(`Бұрынғы Сантада мерзімінде ақша аудармағансыз. Бұғат ${fmtWhen(v.banned, lang)} дейін.`, `В прошлом Санте вы не перевели деньги вовремя. Блокировка до ${fmtWhen(v.banned, lang)}.`)}
        </div>
      )}

      {/* ---------- Join ---------- */}
      {e.status === "open" && !v.banned && (!v.me || v.me.status === "left") && (
        user === false ? (
          <div className="card center">
            <p className="soft">{tr("Қатысу үшін аккаунтқа кіріңіз.", "Чтобы участвовать, войдите в аккаунт.")}</p>
            <Link href={`/login?next=/jomart/${e.code}`} className="btn btn-red"><Icon name="arrow" /> {tr("Кіру / тіркелу", "Войти / зарегистрироваться")}</Link>
          </div>
        ) : (
          <form className="card" onSubmit={async (ev) => { ev.preventDefault(); await act(`/api/jomart/${e.code}/join`, { name, threads, phone, card }); }}>
            <h2 style={{ marginTop: 0 }}>{tr("Қатысуға өтініш", "Заявка на участие")}</h2>
            <label className="f" htmlFor="jn">{tr("Атыңыз", "Ваше имя")}</label>
            <input id="jn" className="input" required maxLength={40} value={name} onChange={(x) => setName(x.target.value)} />
            <label className="f" htmlFor="jt">{tr("Threads логині", "Логин в Threads")}</label>
            <input id="jt" className="input" maxLength={40} value={threads} onChange={(x) => setThreads(x.target.value)} placeholder="@username" autoCapitalize="none" />
            <label className="f" htmlFor="jp">{tr("Телефон", "Телефон")}</label>
            <input id="jp" className="input" required type="tel" inputMode="tel" maxLength={20} value={phone} onChange={(x) => setPhone(x.target.value)} placeholder="+7 7__ ___ __ __" />
            <label className="f" htmlFor="jc">{tr("Карта нөмірі (16 сан)", "Номер карты (16 цифр)")}</label>
            <input id="jc" className="input" required inputMode="numeric" autoComplete="off" value={card} onChange={(x) => setCard(fmtCardInput(x.target.value))} placeholder="0000 0000 0000 0000" />
            <p className="soft small">
              {tr("Картаңызды тек сізге аударатын адам көреді. CVV мен SMS кодты ешқашан сұрамаймыз!",
                  "Карту видит только тот, кто переводит вам. CVV и SMS-коды мы никогда не спрашиваем!")}
            </p>
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 10 }}>
              <input type="checkbox" checked={agree} onChange={(x) => setAgree(x.target.checked)} style={{ marginTop: 4 }} />
              <span className="small">{tr(`Ережемен келісемін: ${fmtWhen(e.payUntil, lang)} дейін ${tenge(e.minAmount)} – ${tenge(e.maxAmount)} аралығында аудармасам, 90 күнге бұғатталамын. Сома осы аралықта болса, алушы «аз жібердің» деп шағымдана алмайды.`,
                                          `Согласен с правилами: если до ${fmtWhen(e.payUntil, lang)} не переведу сумму от ${tenge(e.minAmount)} до ${tenge(e.maxAmount)}, меня заблокируют на 90 дней. Если сумма в этих пределах, получатель не может жаловаться, что мало.`)}</span>
            </label>
            {e.entryFee > 0 ? (
              <div className="note">
                {tr(`Бұл Сантаның тіркелу ақысы: ${tenge(e.entryFee)}. Өтініш жібергеннен кейін ұйымдастырушыға WhatsApp арқылы жазып, ақыны оған төлейсіз. Ол төлемді көрген соң қабылдайды.`,
                    `Взнос за участие: ${tenge(e.entryFee)}. После заявки напишите организатору в WhatsApp и оплатите ему. Он одобрит после оплаты.`)}
              </div>
            ) : null}
            {!v.plan?.unlimitedUntil && !v.plan?.jomartTariff && <div className="note">{v.plan?.freeUsed ? tr("Тегін қатысуыңыз қолданылды. Келесісі 990 ₸ не 2490 ₸ тарифімен.", "Бесплатное участие использовано. Дальше с тарифом 990 ₸ или 2490 ₸.") : tr("Бірінші қатысуыңыз тегін 🎁", "Первое участие бесплатно 🎁")}</div>}
            {err && <div className="err">{err}{needPlan && <> <Link href="/pricing">{tr("Тарифтер →", "Тарифы →")}</Link></>}</div>}
            <button className="btn btn-red btn-block mt" disabled={busy || !agree || card.replace(/\D/g, "").length !== 16}>
              {busy ? <span className="spin" /> : <Icon name="arrow" />} {tr("Өтініш жіберу", "Отправить заявку")}
            </button>
          </form>
        )
      )}

      {v.me && v.me.status !== "left" && e.status === "open" && (
        <div className="card">
          {v.me.status === "pending" && <><h2 style={{ marginTop: 0 }}>⏳ {tr("Өтінішіңіз қаралып жатыр", "Ваша заявка на рассмотрении")}</h2>
            <p className="soft small">{tr("Ұйымдастырушы қабылдағанда, осы бетте көрінеді.", "Когда организатор одобрит, это появится на этой странице.")}</p>
            {e.entryFee > 0 && e.entryWhatsapp && (
              <a className="btn btn-red btn-block" target="_blank" rel="noopener noreferrer"
                href={`https://wa.me/${e.entryWhatsapp}?text=${encodeURIComponent(tr(`Сәлеметсіз бе! «${e.title}» Жомарт Сантасына өтініш жібердім. Атым: ${v.me.name}. Тіркелу ақысын (${tenge(e.entryFee)}) қалай төлеймін?`, `Здравствуйте! Я подал(а) заявку в Щедрого Санту «${e.title}». Имя: ${v.me.name}. Как оплатить взнос (${tenge(e.entryFee)})?`))}`}>
                💬 {tr(`Ұйымдастырушыға жазу (${tenge(e.entryFee)})`, `Написать организатору (${tenge(e.entryFee)})`)}
              </a>
            )}</>}
          {v.me.status === "approved" && <><h2 style={{ marginTop: 0 }}>✅ {tr("Сіз қатысушысыз!", "Вы участник!")}</h2>
            <p className="soft small">{tr(`Жеребе ${fmtWhen(e.joinUntil, lang)} өзі тартылады. Сосын осы бетке кіріп, кімге аударатыныңызды көресіз.`,
                                          `Жеребьёвка пройдёт ${fmtWhen(e.joinUntil, lang)} автоматически. Затем зайдите на эту страницу и увидите, кому переводить.`)}</p></>}
          {v.me.status === "rejected" && <p className="soft">{tr("Ұйымдастырушы өтінішіңізді қабылдамады.", "Организатор отклонил вашу заявку.")}</p>}
          {v.me.status !== "rejected" && <p className="small">{v.me.name}{v.me.threads && ` · @${v.me.threads}`} · {tr("карта", "карта")} •••• {v.me.last4}</p>}
          {v.me.status !== "rejected" && <button type="button" className="linkbtn" onClick={() => act(`/api/jomart/${e.code}/leave`)}>{tr("Қатысудан бас тарту", "Отказаться от участия")}</button>}
          {err && <div className="err">{err}</div>}
        </div>
      )}
      {v.me?.status === "rejected" && e.status !== "open" && !v.give && (
        <div className="card"><p className="soft">{tr("Бұл Сантаға қабылданбадыңыз.", "Вы не были приняты в этот Санта.")}</p></div>
      )}

      {/* ---------- After the draw ---------- */}
      {v.give && (
        <div className="card jm-give">
          <div className="small soft">{tr("Сіз аударасыз:", "Вы переводите:")}</div>
          <h2 style={{ margin: "4px 0 0" }}>🎁 {v.give.receiver.name}</h2>
          {v.give.receiver.threads && <a className="small" href={`https://www.threads.net/@${v.give.receiver.threads}`} target="_blank" rel="noopener noreferrer">@{v.give.receiver.threads}</a>}
          {v.give.receiver.card ? (
            <div className="jm-card">
              <div className="jm-card-no">{v.give.receiver.card}</div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(v.give!.receiver.card!.replace(/ /g, ""), "card")}>
                <Icon name="copy" /> {copied === "card" ? tr("Көшірілді ✓", "Скопировано ✓") : tr("Көшіру", "Копировать")}
              </button>
            </div>
          ) : <p className="small soft">{tr("Карта", "Карта")} •••• {v.give.receiver.last4}</p>}

          {v.give.confirmedAt ? (
            <div className="booking accepted"><b>✅ {tr("Алушы ақша түскенін растады. Рахмет, жомарт Санта!", "Получатель подтвердил, что деньги пришли. Спасибо, щедрый Санта!")}</b></div>
          ) : v.give.resolved === "unpaid" ? (
            <div className="err">{tr("Аударым есептелмеді. Сіз 90 күнге бұғатталдыңыз.", "Перевод не засчитан. Вы заблокированы на 90 дней.")}</div>
          ) : e.status === "drawn" ? (
            <>
              {v.give.sentAt && !v.give.disputedAt && <div className="note">⏳ {tr("Сіз «Жібердім» бастыңыз. Алушы растауын күтіңіз, қажет болса төменде хат жазыңыз.", "Вы нажали «Отправил». Ждите подтверждения получателя, при необходимости напишите ниже.")}</div>}
              {v.give.disputedAt && <div className="err">{tr("Алушы ақша келмеді дейді. Хатын оқып, аударымды тексеріңіз. Қажет болса чек қосып, қайта «Жібердім» басыңыз. Ұйымдастырушы да көреді.", "Получатель пишет, что деньги не пришли. Прочитайте сообщение и проверьте перевод. При необходимости приложите чек и снова нажмите «Отправил». Организатор тоже это видит.")}</div>}
              {(!v.give.sentAt || v.give.disputedAt) && (
                <form onSubmit={async (x) => { x.preventDefault(); if (await act(`/api/jomart/${e.code}/sent`, { receipt })) setReceipt(null); }}>
                  <div className="note">
                    {tr(`${tenge(e.minAmount)} мен ${tenge(e.maxAmount)} аралығында кез келген соманы аударыңыз. Сома ешкімге көрсетілмейді. Kaspi аударымының хабарламасына «Жомарт Санта» деп жазыңыз, алушы сізден екенін түсінеді.`,
                        `Переведите любую сумму от ${tenge(e.minAmount)} до ${tenge(e.maxAmount)}. Сумма никому не показывается. В сообщении к переводу Kaspi напишите «Щедрый Санта», чтобы получатель понял, от кого перевод.`)}
                  </div>
                  <label className="btn btn-ghost btn-sm" style={{ cursor: "pointer", marginTop: 10 }}>
                    🧾 {receipt ? tr("Чек қосылды ✓", "Чек добавлен ✓") : tr("Чек суретін қосу (міндетті емес)", "Добавить фото чека (необязательно)")}
                    <input type="file" accept="image/*" hidden onChange={pickReceipt} />
                  </label>
                  {err && <div className="err">{err}</div>}
                  <button className="btn btn-red btn-block mt" disabled={busy}>
                    {busy ? <span className="spin" /> : <Icon name="check" />} {tr("Жібердім", "Отправил")}
                  </button>
                </form>
              )}
            </>
          ) : null}
          {e.status === "drawn" && <Chat code={e.code} side="give" messages={v.give.messages} onSent={load} title={tr(`${v.give.receiver.name}-ға хат (ол сізді танымайды)`, `Сообщение для ${v.give.receiver.name} (вас не узнают)`)} />}
        </div>
      )}

      {v.get && (
        <div className="card">
          <div className="small soft">{tr("Сізге аударады:", "Вам переводит:")}</div>
          <h2 style={{ margin: "4px 0 10px" }}>🤫 {tr("Құпия Сантаңыз", "Ваш тайный Санта")}</h2>
          {!v.get.sentAt ? (
            <p className="soft small">{tr("Сантаңыз әлі аударғанын белгілеген жоқ.", "Ваш Санта ещё не отметил перевод.")}</p>
          ) : v.get.confirmedAt ? (
            <div className="booking accepted"><b>✅ {tr("Ақша түскенін растадыңыз", "Вы подтвердили, что деньги пришли")}</b></div>
          ) : (
            <>
              <div className="note">
                💸 {tr("Сантаңыз «Жібердім» басты. Kaspi-ді тексеріңіз: хабарламасында «Жомарт Санта» деп тұруы керек.", "Ваш Санта нажал «Отправил». Проверьте Kaspi: в сообщении к переводу должно быть «Щедрый Санта».")}
                {v.get.hasReceipt && <div style={{ marginTop: 6 }}><a href={`/api/jomart/${e.code}/receipt/${v.get.pairId}`} target="_blank" rel="noopener noreferrer">🧾 {tr("Чекті көру", "Посмотреть чек")}</a></div>}
              </div>
              {v.get.disputedAt && <p className="small soft">{tr("Сіз «Келмеді» дедіңіз. Төменде Сантаңызға хат жазыңыз. Ақша түссе, «Қабылдадым» басыңыз.", "Вы отметили «Не пришло». Напишите своему Санте ниже. Когда деньги придут, нажмите «Получил».")}</p>}
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-red" disabled={busy} onClick={() => act(`/api/jomart/${e.code}/received`, { ok: true })}><Icon name="check" /> {tr("Қабылдадым", "Получил")}</button>
                {!v.get.disputedAt && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act(`/api/jomart/${e.code}/received`, { ok: false })}>{tr("Келмеді", "Не пришло")}</button>}
              </div>
              {err && !v.give && <div className="err">{err}</div>}
            </>
          )}
          {e.status === "drawn" && <Chat code={e.code} side="get" messages={v.get.messages} onSent={load} title={tr("Сантаңызға хат", "Сообщение вашему Санте")} />}
        </div>
      )}

      {v.stats && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{e.status === "closed" ? tr("Қорытынды", "Итоги") : tr("Барысы", "Ход")}</h2>
          <div className="jm-facts">
            <div><span>{tr("Аударды", "Перевели")}</span><b>{v.stats.sent} / {v.stats.pairs}</b></div>
            <div><span>{tr("Расталды", "Подтверждено")}</span><b>{v.stats.confirmed}</b></div>
            <div><span>{tr("Қатысушы", "Участников")}</span><b>{v.stats.pairs}</b></div>
            <div><span>{tr("Даулы", "Спорные")}</span><b>{v.stats.disputed}</b></div>
          </div>
          {v.unpaid.length > 0 && (
            <div className="err" style={{ marginTop: 12 }}>
              <b>{tr("Аудармағандар (90 күнге бұғатталды):", "Не перевели (заблокированы на 90 дней):")}</b><br />{v.unpaid.join(", ")}
            </div>
          )}
        </div>
      )}

      {/* ---------- Organizer ---------- */}
      {v.owner && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>👑 {tr("Ұйымдастырушы панелі", "Панель организатора")}</h2>
          {e.status === "open" && (
            <>
              <h3>{tr("Жаңа өтініштер", "Новые заявки")} ({v.owner.pending.length})</h3>
              {v.owner.pending.length === 0 && <p className="soft small">{tr("Жаңа өтініш жоқ.", "Новых заявок нет.")}</p>}
              {v.owner.pending.map((m) => (
                <div key={m.id} className="booking new">
                  <b>{m.name}</b> {m.threads && <a className="small" href={`https://www.threads.net/@${m.threads}`} target="_blank" rel="noopener noreferrer">@{m.threads}</a>}
                  <div className="small"><Stars n={m.stars} /> <span className="soft">{m.done > 0 ? tr(`${m.done} рет адал аударған`, `честно переводил(а) ${m.done} раз`) : tr("жаңа қатысушы", "новый участник")}{m.bans > 0 && tr(` · ⛔ бұрын ${m.bans} рет бұғатталған`, ` · ⛔ блокировался ${m.bans} раз`)}</span></div>
                  <div className="small soft">{m.phone} · •••• {m.last4}</div>
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    <button type="button" className="btn btn-red btn-sm" disabled={busy || e.approved >= e.maxPeople} onClick={() => act(`/api/jomart/${e.code}/members/${m.id}`, { action: "approve" })}>{tr("Қабылдау", "Принять")}</button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(`/api/jomart/${e.code}/members/${m.id}`, { action: "reject" })}>{tr("Бас тарту", "Отклонить")}</button>
                  </div>
                </div>
              ))}
              <h3>{tr("Қабылданғандар", "Приняты")} ({v.owner.approved.length}/{e.maxPeople})</h3>
              {v.owner.approved.map((m) => (
                <div key={m.id} className="small" style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                  <span>{m.name} {m.threads && <span className="soft">@{m.threads}</span>}</span>
                  <button type="button" className="linkbtn" onClick={() => act(`/api/jomart/${e.code}/members/${m.id}`, { action: "reject" })}>{tr("Шығару", "Убрать")}</button>
                </div>
              ))}
              <div className="row" style={{ alignItems: "flex-end", marginTop: 12 }}>
                <div>
                  <label className="f" htmlFor="cap">{tr("Орын саны", "Число мест")}</label>
                  <input id="cap" className="input" inputMode="numeric" value={cap} onChange={(x) => setCap(x.target.value.replace(/\D/g, ""))} />
                </div>
                <button type="button" className="btn btn-ghost" style={{ flex: "0 0 auto" }} onClick={() => act(`/api/jomart/${e.code}/settings`, { maxPeople: Number(cap) })}>{tr("Сақтау", "Сохранить")}</button>
              </div>
              <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12 }}>
                <input type="checkbox" checked={e.listed} onChange={(x) => act(`/api/jomart/${e.code}/settings`, { listed: x.target.checked })} />
                {tr("«Ашық Санталар» тізімінде көрсету", "Показывать в списке «Открытые Санты»")}
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                <button type="button" className="btn btn-red" disabled={busy || e.approved < 3}
                  onClick={() => { if (confirm(tr("Жеребені қазір тартасыз ба? Тіркелу жабылады.", "Провести жеребьёвку сейчас? Регистрация закроется."))) act(`/api/jomart/${e.code}/draw`); }}>
                  <Icon name="shuffle" /> {tr("Жеребені қазір тарту", "Провести жеребьёвку сейчас")}
                </button>
                <button type="button" className="btn btn-ghost" disabled={busy}
                  onClick={() => { if (confirm(tr("Сантаны тоқтатасыз ба? Мұны қайтару мүмкін емес.", "Остановить Санту? Это нельзя отменить."))) act(`/api/jomart/${e.code}/cancel`); }}>
                  {tr("Тоқтату", "Остановить")}
                </button>
              </div>
            </>
          )}
          {e.status === "drawn" && v.owner.notSent.length > 0 && (
            <p className="small"><b>{tr("Әлі аудармағандар", "Ещё не перевели")}:</b> {v.owner.notSent.join(", ")}</p>
          )}
          {(e.status === "drawn" || e.status === "closed") && (
            <>
              <h3>{tr("Даулы аударымдар", "Спорные переводы")} ({v.owner.disputes.length})</h3>
              {v.owner.disputes.length === 0 && <p className="soft small">{tr("Дау жоқ.", "Споров нет.")}</p>}
              {v.owner.disputes.map((d) => (
                <div key={d.pairId} className="booking new">
                  <div className="small">{d.giver} → {d.receiver}</div>
                  <div className="small soft">{d.disputedAt ? tr("Алушы «Келмеді» дейді", "Получатель пишет «Не пришло»") : tr("Алушы растамады", "Получатель не подтвердил")}</div>
                  {d.hasReceipt && <a className="small" href={`/api/jomart/${e.code}/receipt/${d.pairId}`} target="_blank" rel="noopener noreferrer">🧾 {tr("Чекті көру", "Посмотреть чек")}</a>}
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(`/api/jomart/${e.code}/resolve/${d.pairId}`, { decision: "paid" })}>{tr("Аударған", "Перевёл")}</button>
                    <button type="button" className="btn btn-red btn-sm" disabled={busy}
                      onClick={() => { if (confirm(tr("Аудармаған деп белгілейсіз бе? Ол 90 күнге бұғатталады.", "Отметить как не переведено? Человек будет заблокирован на 90 дней."))) act(`/api/jomart/${e.code}/resolve/${d.pairId}`, { decision: "unpaid" }); }}>
                      {tr("Аудармаған", "Не перевёл")}
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
          {err && <div className="err">{err}</div>}
        </div>
      )}

      <details className="card">
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>{tr("Ережелер", "Правила")}</summary>
        <div style={{ marginTop: 12 }}><JomartRules /></div>
      </details>
    </>
  );
}
