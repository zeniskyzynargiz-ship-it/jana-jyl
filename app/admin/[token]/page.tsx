"use client";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { api, tenge } from "@/lib/client";
import { useTr } from "@/lib/lang";

type Participant = {
  id: string; name: string; code: string;
  status: "invited" | "accepted" | "ready";
  wishCount: number; deviceBound: boolean; viewed: boolean;
};
type Req = { id: string; kind: "missing" | "taken"; name: string; contact: string | null; note: string | null; participantId: string | null };
type View = {
  requests: Req[];
  event: { joinCode: string; name: string; minPrice: number; maxPrice: number; exchangeDate: string | null; status: "collecting" | "drawn"; drawRound: number };
  participants: Participant[];
};

const STATUS: Record<Participant["status"], [string, string]> = {
  invited: ["Шақырылды", "Приглашён"],
  accepted: ["Қабылдады", "Принял"],
  ready: ["Тілектері дайын", "Желания готовы"],
};

type Dialog =
  | { kind: "draw" }
  | { kind: "redraw" }
  | { kind: "cancel" }
  | { kind: "remove"; p: Participant }
  | { kind: "add"; name: string }
  | { kind: "device"; p: Participant }
  | { kind: "reqAdd"; r: Req }
  | { kind: "reqFree"; r: Req; p: Participant };

export default function AdminPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const isNew = useSearchParams().get("new") === "1";
  const [v, setV] = useState<View | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [origin, setOrigin] = useState("");
  const [newName, setNewName] = useState("");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [dErr, setDErr] = useState("");
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState("");
  const [wipe, setWipe] = useState(false);
  const router = useRouter();
  const tr = useTr();

  const load = useCallback(async () => {
    try {
      const r = await api<View>(`/api/admin/${token}`);
      setV(r);
      setLoadErr("");
    } catch (e: any) {
      if (e.code === "LOGIN_REQUIRED") return router.replace(`/login?next=/admin/${token}`);
      setLoadErr(e.message);
    }
  }, [token, router]);

  useEffect(() => {
    setOrigin(window.location.origin);
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);

  if (loadErr && !v)
    return (<><Header /><main className="narrow"><div className="card"><h1>{tr("Қате", "Ошибка")}</h1><div className="err">{loadErr}</div></div></main></>);
  if (!v) return (<><Header /><main className="narrow"><div className="card center"><span className="spin" /></div></main></>);

  const { event, participants } = v;
  const drawn = event.status === "drawn";
  const accepted = participants.filter((p) => p.status !== "invited").length;
  const ready = participants.filter((p) => p.status === "ready").length;
  const viewed = participants.filter((p) => p.viewed).length;
  const canDraw = participants.length >= 3 && ready === participants.length;
  const shareLink = `${origin}/e/${event.joinCode}`;
  const linkFor = (p: Participant) => `${origin}/j/${p.code}`;
  const groupText = tr(
    `🎄 «${event.name}» Құпия Сантасына қосылыңыз! Сыйлық бағасы: ${tenge(event.minPrice)} – ${tenge(event.maxPrice)}.\nСілтемені ашып, тізімнен өз атыңызды таңдаңыз да, тілектеріңізді жазыңыз:\n${shareLink}`,
    `🎄 Присоединяйтесь к Тайному Санте «${event.name}»! Бюджет подарка: ${tenge(event.minPrice)} – ${tenge(event.maxPrice)}.\nОткройте ссылку, выберите своё имя из списка и напишите желания:\n${shareLink}`
  );
  const findP = (id: string | null) => participants.find((p) => p.id === id);

  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); } catch {}
  }
  function waText(p: Participant) {
    return tr(
      `Сәлем, ${p.name}! 🎄 Сізді «${event.name}» Құпия Сантасына шақырамын. Сыйлық бағасы: ${tenge(event.minPrice)} – ${tenge(event.maxPrice)}.\nМына сілтеме арқылы кіріп, тілектеріңізді жазыңыз: ${linkFor(p)}\nКод: ${p.code}`,
      `Привет, ${p.name}! 🎄 Приглашаю тебя в Тайного Санту «${event.name}». Бюджет подарка: ${tenge(event.minPrice)} – ${tenge(event.maxPrice)}.\nПерейди по ссылке и напиши желания: ${linkFor(p)}\nКод: ${p.code}`
    );
  }

  async function run(fn: () => Promise<any>, done: string) {
    setBusy(true); setDErr("");
    try { await fn(); setDialog(null); setMsg(done); await load(); }
    catch (e: any) { setDErr(e.message); }
    finally { setBusy(false); }
  }

  function startAdd(e: React.FormEvent) {
    e.preventDefault();
    const n = newName.trim();
    if (!n) return;
    if (drawn) { setDErr(""); setDialog({ kind: "add", name: n }); return; }
    run(async () => { await api(`/api/admin/${token}/participants`, { method: "POST", body: { name: n } }); setNewName(""); }, tr(`${n} қосылды`, `${n} добавлен(а)`));
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        {isNew && (
          <div className="note" style={{ marginTop: 0, marginBottom: 20 }}>
            🎉 {tr("Кеш ашылды! Төмендегі ортақ сілтемені достарыңыздың WhatsApp тобына жіберіңіз. Кеш «Менің кештерім» бөлімінде сақталды.", "Праздник создан! Отправьте общую ссылку ниже в группу WhatsApp. Праздник сохранён в разделе «Мои праздники».")}
          </div>
        )}

        {v.requests.length > 0 && (
          <div className="card" style={{ borderColor: "rgba(244,207,138,.6)" }}>
            <h2>🔔 {tr("Жаңа хабарлар", "Новые сообщения")} <span className="badge">{v.requests.length}</span></h2>
            {v.requests.map((r) => {
              const p = findP(r.participantId);
              return (
                <div key={r.id} className="req">
                  {r.kind === "taken" ? (
                    <div><b>{r.name}</b>: {tr("«менің атымды басқа біреу таңдап қойған» дейді.", "пишет: «моё имя выбрал кто-то другой».")}</div>
                  ) : (
                    <div><b>{r.name}</b>: {tr("«менің атым тізімде жоқ» дейді.", "пишет: «моего имени нет в списке».")}</div>
                  )}
                  {r.contact && <div className="small soft">{tr("Байланыс", "Контакт")}: {r.contact}</div>}
                  <div className="acts">
                    {r.kind === "taken" && p && (
                      <button className="btn btn-red btn-sm" onClick={() => { setDErr(""); setDialog({ kind: "reqFree", r, p }); }}>{tr(`«${p.name}» атын босату`, `Освободить имя «${p.name}»`)}</button>
                    )}
                    {r.kind === "missing" && (
                      <button className="btn btn-red btn-sm" onClick={() => { setDErr(""); setDialog({ kind: "reqAdd", r }); }}>{tr("Тізімге қосу", "Добавить в список")}</button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => run(() => api(`/api/admin/${token}/requests/${r.id}`, { method: "DELETE" }), tr("Хабар жабылды.", "Сообщение закрыто."))}>{tr("Жабу", "Закрыть")}</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="card">
          <h2>📨 {tr("Ортақ шақыру сілтемесі", "Общая ссылка-приглашение")}</h2>
          <p className="soft small" style={{ marginTop: 0 }}>
            {tr("Бір сілтемені топқа жібересіз. Әркім ашып, тізімнен өз атын таңдайды. Таңдалған атты басқа ешкім ала алмайды.", "Отправьте одну ссылку в группу. Каждый откроет её и выберет своё имя. Выбранное имя больше никто не возьмёт.")}
          </p>
          <div className="linkbox">
            <input className="input" readOnly value={shareLink} onFocus={(e) => e.target.select()} />
            <button className="btn btn-ghost btn-sm" onClick={() => copy(groupText, "share")} title={tr("Көшіру", "Копировать")}>
              <Icon name={copied === "share" ? "check" : "copy"} size={16} />
            </button>
          </div>
          <a className="btn btn-red btn-block mt" href={`https://wa.me/?text=${encodeURIComponent(groupText)}`} target="_blank" rel="noreferrer">
            <Icon name="share" /> {tr("WhatsApp-қа жіберу", "Отправить в WhatsApp")}
          </a>
          <div className="small muted" style={{ marginTop: 8 }}>{tr("Кеш коды", "Код праздника")}: <b style={{ letterSpacing: 2 }}>{event.joinCode}</b></div>
        </div>

        <div className="card">
          <div className="muted small">{tr("Админ беті", "Страница организатора")}</div>
          <h1>{event.name}</h1>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            <span className="price">{tenge(event.minPrice)} – {tenge(event.maxPrice)}</span>
            {event.exchangeDate && <span className="pill">📅 {event.exchangeDate}</span>}
          </div>
          <div className="stats">
            <div className="stat"><b>{participants.length}</b><span>{tr("барлығы", "всего")}</span></div>
            <div className="stat" style={{ color: "#9cc0ff" }}><b>{accepted}</b><span>{tr("қабылдады", "приняли")}</span></div>
            <div className="stat" style={{ color: "#8ef0c2" }}><b>{ready}</b><span>{tr("дайын", "готовы")}</span></div>
            {drawn && <div className="stat" style={{ color: "var(--gold)" }}><b>{viewed}</b><span>{tr("жұбын көрді", "посмотрели")}</span></div>}
          </div>
        </div>

        <div className="card">
          {!drawn ? (
            <>
              <h2>{tr("Жеребе", "Жеребьёвка")}</h2>
              <p className="soft small" style={{ marginTop: 0 }}>
                {tr("Барлығы тілектерін жазып болғанда жеребе тартылады. Кім кімге түскенін ешкім, тіпті сіз де көрмейсіз.", "Когда все напишут желания, можно провести жеребьёвку. Кто кому дарит, не увидит никто, даже вы.")}
              </p>
              {!canDraw && (
                <div className="note">
                  {participants.length < 3
                    ? tr("Кемінде 3 қатысушы керек.", "Нужно минимум 3 участника.")
                    : tr(`Тағы ${participants.length - ready} адам дайын емес. Олар сілтемені ашып, тілектерін жазуы керек.`, `Ещё не готовы: ${participants.length - ready}. Им нужно открыть ссылку и написать желания.`)}
                </div>
              )}
              <button className="btn btn-red btn-block mt" disabled={!canDraw} onClick={() => { setDErr(""); setDialog({ kind: "draw" }); }}>
                <Icon name="shuffle" /> {tr("Жеребе тарту", "Провести жеребьёвку")}
              </button>
            </>
          ) : (
            <>
              <h2>✅ {tr("Жеребе тартылды", "Жеребьёвка проведена")}</h2>
              <p className="soft small" style={{ marginTop: 0 }}>
                {tr("Әр қатысушы өз сілтемесі арқылы кіріп, кімге сыйлық беретінін көреді.", "Каждый участник по своей ссылке увидит, кому дарит.")} {viewed} / {participants.length} {tr("адам көрді.", "уже посмотрели.")}
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn btn-ghost btn-sm" onClick={() => { setDErr(""); setDialog({ kind: "redraw" }); }}>
                  <Icon name="shuffle" size={16} /> {tr("Қайта тарту", "Перетянуть")}
                </button>
                <button className="btn btn-ghost btn-sm btn-danger-text" onClick={() => { setDErr(""); setDialog({ kind: "cancel" }); }}>
                  {tr("Жеребені болдырмау", "Отменить жеребьёвку")}
                </button>
              </div>
            </>
          )}
          {msg && <div className="note">{msg}</div>}
        </div>

        <div className="card">
          <h2>{tr("Қатысушылар", "Участники")}</h2>
          <p className="soft small" style={{ marginTop: 0 }}>
            {tr("Қаласаңыз, әр адамға жеке сілтеме де жібере аласыз.", "Можно также отправить каждому личную ссылку.")} <span style={{ color: "#9cc0ff" }}>{tr("Көк", "Синий")}</span> — {tr("шақыруды қабылдады", "принял приглашение")}, <span style={{ color: "#8ef0c2" }}>{tr("жасыл", "зелёный")}</span> — {tr("тілектерін жазды", "написал желания")}.
          </p>
          <ul className="plist">
            {participants.map((p) => (
              <li key={p.id} className={p.status}>
                <span className="pname">
                  {p.name}
                  <div className="small muted" style={{ fontWeight: 500 }}>
                    Код: <b style={{ letterSpacing: 1 }}>{p.code}</b>
                    {p.status === "ready" && ` · ${p.wishCount} ${tr("тілек", "жел.")}`}
                    {drawn && p.viewed && ` · ${tr("жұбын көрді", "посмотрел")} 👀`}
                  </div>
                </span>
                <span className={`pill ${p.status}`}><span className="dot" />{tr(...STATUS[p.status])}</span>
                <span className="pact">
                  <a className="btn btn-ghost btn-sm" href={`https://wa.me/?text=${encodeURIComponent(waText(p))}`} target="_blank" rel="noreferrer" title={tr("WhatsApp арқылы жіберу", "Отправить в WhatsApp")}>
                    <Icon name="share" size={16} />
                  </a>
                  <button className="btn btn-ghost btn-sm" title={tr("Сілтемені көшіру", "Скопировать ссылку")} onClick={() => copy(waText(p), p.id)}>
                    <Icon name={copied === p.id ? "check" : "copy"} size={16} />
                  </button>
                  {p.deviceBound && (
                    <button className="btn btn-ghost btn-sm" title={tr("Атты босату / жаңа телефон", "Освободить имя / новый телефон")} onClick={() => { setDErr(""); setWipe(false); setDialog({ kind: "device", p }); }}>
                      <Icon name="phone" size={16} />
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm btn-danger-text" title={tr("Өшіру", "Удалить")} onClick={() => { setDErr(""); setDialog({ kind: "remove", p }); }}>
                    <Icon name="trash" size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <form onSubmit={startAdd} className="row mt">
            <input className="input" placeholder={tr("Жаңа қатысушының есімі", "Имя нового участника")} maxLength={40} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button className="btn btn-red" style={{ flex: "0 0 auto" }} disabled={busy || !newName.trim()}><Icon name="plus" /> {tr("Қосу", "Добавить")}</button>
          </form>
          {!dialog && dErr && <div className="err">{dErr}</div>}
        </div>
      </main>

      {dialog?.kind === "draw" && (
        <ConfirmDialog
          title={tr("Жеребе тартамыз ба?", "Проводим жеребьёвку?")}
          text={<>{tr(`Барлық ${participants.length} қатысушы дайын. Тартқаннан кейін әркім өз жұбын көреді.`, `Все ${participants.length} участников готовы. После жеребьёвки каждый увидит, кому дарит.`)}</>}
          actionLabel={tr("Иә, тарту", "Да, провести")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => api(`/api/admin/${token}/draw`, { method: "POST", body: {} }), tr("Жеребе тартылды! Қатысушыларға өз сілтемелерін ашуды айтыңыз.", "Жеребьёвка проведена! Скажите участникам открыть свои ссылки."))}
        />
      )}
      {dialog?.kind === "redraw" && (
        <ConfirmDialog
          title={tr("Жеребені қайта тарту", "Перетянуть жеребьёвку")}
          text={<>{tr("Қазіргі нәтиже толық жойылады, барлығына жаңа жұп түседі. Біреу сыйлық сатып алып қойса, ол бекер болуы мүмкін.", "Текущий результат полностью удалится, всем выпадут новые пары. Если кто-то уже купил подарок, он может оказаться не тому.")}</>}
          mustType={event.name} actionLabel={tr("Қайта тарту", "Перетянуть")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(() => api(`/api/admin/${token}/draw`, { method: "POST", body: { confirm: typed } }), tr("Жеребе қайта тартылды.", "Жеребьёвка проведена заново."))}
        />
      )}
      {dialog?.kind === "cancel" && (
        <ConfirmDialog
          title={tr("Жеребені болдырмау", "Отменить жеребьёвку")}
          text={<>{tr("Нәтиже жойылып, кеш қайта «тілек жинау» күйіне оралады. Кейін жеребені қайта тартасыз.", "Результат удалится, праздник вернётся к сбору желаний. Потом проведёте жеребьёвку снова.")}</>}
          mustType={event.name} actionLabel={tr("Болдырмау", "Отменить")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(() => api(`/api/admin/${token}/cancel`, { method: "POST", body: { confirm: typed } }), tr("Жеребе болдырылмады. Енді қайта тартуға болады.", "Жеребьёвка отменена. Можно провести заново."))}
        />
      )}
      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title={tr(`${dialog.p.name} өшірілсін бе?`, `Удалить ${dialog.p.name}?`)}
          text={drawn
            ? <>{tr("Жеребе тартылған. Бұл адамды өшірсеңіз, жеребе нәтижесі толық жойылады және оны қайта тарту керек болады.", "Жеребьёвка уже проведена. Если удалить этого человека, результат полностью удалится и жеребьёвку нужно будет провести заново.")}</>
            : <>{tr("Оның сілтемесі мен тілектері жойылады.", "Его ссылка и желания будут удалены.")}</>}
          mustType={drawn ? event.name : undefined} actionLabel={tr("Өшіру", "Удалить")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(() => api(`/api/admin/${token}/participants/${dialog.p.id}`, { method: "DELETE", body: { confirm: typed } }),
            drawn ? tr(`${dialog.p.name} өшірілді. Жеребе жойылды, барлығы дайын болғанда қайта тартыңыз.`, `${dialog.p.name} удалён(а). Жеребьёвка сброшена, проведите её снова, когда все будут готовы.`) : tr(`${dialog.p.name} өшірілді.`, `${dialog.p.name} удалён(а).`))}
        />
      )}
      {dialog?.kind === "add" && (
        <ConfirmDialog
          title={tr(`${dialog.name} қосылсын ба?`, `Добавить ${dialog.name}?`)}
          text={<>{tr("Жеребе тартылған. Жаңа адам қосылса, жеребе нәтижесі толық жойылады. Ол тілегін жазғаннан кейін жеребені қайта тартасыз.", "Жеребьёвка уже проведена. Если добавить человека, результат полностью удалится. Когда он напишет желания, проведите жеребьёвку снова.")}</>}
          mustType={event.name} actionLabel={tr("Қосу", "Добавить")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(async () => {
            await api(`/api/admin/${token}/participants`, { method: "POST", body: { name: dialog.name, confirm: typed } });
            setNewName("");
          }, tr(`${dialog.name} қосылды. Жеребе жойылды, ол дайын болғанда қайта тартыңыз.`, `${dialog.name} добавлен(а). Жеребьёвка сброшена, проведите её снова, когда он(а) будет готов(а).`))}
        />
      )}
      {dialog?.kind === "device" && (
        <ConfirmDialog
          title={tr(`«${dialog.p.name}» атын босату`, `Освободить имя «${dialog.p.name}»`)}
          text={<>
            {tr("Ат босаған соң, оны келесі таңдаған телефон есте қалады. Адам телефонын ауыстырса, тілектері сақталады.", "После этого имя запомнится за следующим телефоном, который его выберет. Если человек сменил телефон, его желания сохранятся.")}
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 14, color: "var(--ink)" }}>
              <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} style={{ marginTop: 4 }} />
              <span>{tr("Бұл атты басқа біреу қате таңдаған. Ол жазған тілектер мен мекенжайды да өшіру.", "Это имя по ошибке выбрал другой человек. Удалить и его желания с адресом.")}</span>
            </label>
          </>}
          actionLabel={tr("Босату", "Освободить")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => api(`/api/admin/${token}/participants/${dialog.p.id}/device`, { method: "DELETE", body: { clear: wipe } }), tr(`«${dialog.p.name}» аты босатылды.`, `Имя «${dialog.p.name}» освобождено.`))}
        />
      )}
      {dialog?.kind === "reqFree" && (
        <ConfirmDialog
          title={tr(`«${dialog.p.name}» атын босату`, `Освободить имя «${dialog.p.name}»`)}
          text={<>{tr(`Атты қазір кім таңдап қойса, сол адамның тілектері мен мекенжайы өшеді. Сосын ${dialog.r.name} ортақ сілтемені қайта ашып, өз атын таңдайды.`, `Желания и адрес того, кто сейчас занял это имя, удалятся. Затем ${dialog.r.name} снова откроет общую ссылку и выберет себя.`)}</>}
          actionLabel={tr("Босату", "Освободить")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={() => run(async () => {
            await api(`/api/admin/${token}/participants/${dialog.p.id}/device`, { method: "DELETE", body: { clear: true } });
            await api(`/api/admin/${token}/requests/${dialog.r.id}`, { method: "DELETE" });
          }, tr(`«${dialog.p.name}» аты босатылды. ${dialog.r.name} сілтемені қайта ашсын.`, `Имя «${dialog.p.name}» освобождено. Пусть ${dialog.r.name} снова откроет ссылку.`))}
        />
      )}
      {dialog?.kind === "reqAdd" && (
        <ConfirmDialog
          title={tr(`${dialog.r.name} тізімге қосылсын ба?`, `Добавить ${dialog.r.name} в список?`)}
          text={drawn
            ? <>{tr("Жеребе тартылған. Жаңа адам қосылса, жеребе нәтижесі толық жойылады және қайта тартылады.", "Жеребьёвка уже проведена. Если добавить человека, результат полностью удалится и её нужно будет провести заново.")}</>
            : <>{tr(`${dialog.r.name} тізімге қосылады, сосын ол ортақ сілтемеден өз атын таңдайды.`, `${dialog.r.name} будет добавлен(а) в список, затем выберет себя по общей ссылке.`)}</>}
          mustType={drawn ? event.name : undefined}
          actionLabel={tr("Қосу", "Добавить")} busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(async () => {
            await api(`/api/admin/${token}/participants`, { method: "POST", body: { name: dialog.r.name, confirm: typed } });
            await api(`/api/admin/${token}/requests/${dialog.r.id}`, { method: "DELETE" });
          }, tr(`${dialog.r.name} қосылды.`, `${dialog.r.name} добавлен(а).`))}
        />
      )}
    </>
  );
}
