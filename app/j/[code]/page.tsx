"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ProfileCard, ProfileLines, hasProfile, Profile } from "@/components/Profile";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";

type View = {
  code: string; name: string; accepted: boolean; wishes: string[]; anyGift: boolean; ready: boolean; viewed: boolean;
  event: { name: string; minPrice: number; maxPrice: number; exchangeDate: string | null; status: "collecting" | "drawn"; joinCode: string | null };
  limits: { minWishes: number; maxWishes: number };
  profile: Profile;
  target: null | { name: string; wishes: string[]; anyGift: boolean; profile: Profile };
};

export default function ParticipantPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [v, setV] = useState<View | null>(null);
  const [err, setErr] = useState<{ msg: string; code?: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [opened, setOpened] = useState(false);
  const [notMe, setNotMe] = useState(false);
  const router = useRouter();
  const tr = useTr();
  const { lang } = useLang();

  const load = useCallback(async () => {
    try {
      const r = await api<View>(`/api/join/${code}`);
      setV(r);
      setErr(null);
      return r;
    } catch (e: any) {
      setErr({ msg: e.message, code: e.code });
    }
  }, [code]);

  useEffect(() => {
    load().then((r) => { if (r?.viewed) setOpened(true); });
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  function startEdit(current: string[], max: number) {
    const d = [...current];
    while (d.length < max) d.push("");
    setDraft(d);
    setEditing(true);
    setFormErr("");
  }

  // Accepted but no wishes yet: open the wish form right away.
  useEffect(() => {
    if (v && v.accepted && !v.ready && !editing) startEdit(v.wishes, v.limits.maxWishes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v?.accepted, v?.ready]);

  async function accept() {
    setBusy(true);
    try {
      await api(`/api/join/${code}/accept`, { method: "POST" });
      const r = await load();
      if (r) startEdit(r.wishes, r.limits.maxWishes);
    } catch (e: any) { setErr({ msg: e.message, code: e.code }); }
    finally { setBusy(false); }
  }

  async function save(e: React.FormEvent | null, anyGift = false) {
    e?.preventDefault();
    setBusy(true); setFormErr("");
    try {
      await api(`/api/join/${code}/wishes`, { method: "PUT", body: { wishes: draft, anyGift } });
      setEditing(false);
      await load();
    } catch (e: any) { setFormErr(e.message); }
    finally { setBusy(false); }
  }

  async function release() {
    setBusy(true);
    try {
      const r = await api<{ joinCode: string | null }>(`/api/join/${code}/release`, { method: "POST" });
      router.replace(r.joinCode ? `/e/${r.joinCode}` : "/");
    } catch (e: any) { setFormErr(e.message); setBusy(false); setNotMe(false); }
  }

  async function reveal() {
    setOpened(true);
    api(`/api/join/${code}/viewed`, { method: "POST" }).catch(() => {});
  }

  const notMeLink =
    v && v.accepted && v.event.status !== "drawn" ? (
      <div className="center" style={{ marginTop: -6, marginBottom: 20 }}>
        <button className="linkbtn" onClick={() => setNotMe(true)}>{tr("Бұл мен емеспін, атты қате таңдадым", "Это не я, выбрал(а) не то имя")}</button>
      </div>
    ) : v && !v.accepted && v.event.joinCode ? (
      <div className="center" style={{ marginBottom: 20 }}>
        <Link className="linkbtn" href={`/e/${v.event.joinCode}`}>{tr("Бұл мен емеспін, тізімнен өз атымды таңдаймын", "Это не я, выберу своё имя из списка")}</Link>
      </div>
    ) : null;

  const shell = (children: React.ReactNode) => (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        {children}
        {notMeLink}
      </main>
      {notMe && v && (
        <ConfirmDialog
          title={tr("Атты босату", "Освободить имя")}
          text={<>{tr(`«${v.name}» аты босатылады, жазған тілектеріңіз бен мекенжайыңыз өшеді. Сосын тізімнен өз атыңызды таңдайсыз.`, `Имя «${v.name}» освободится, ваши желания и адрес удалятся. Затем выберите своё имя из списка.`)}</>}
          actionLabel={tr("Босату", "Освободить")} busy={busy}
          onClose={() => setNotMe(false)}
          onConfirm={release}
        />
      )}
    </>
  );

  if (err && !v)
    return shell(
      <div className="card center">
        <div style={{ fontSize: 48 }}>{err.code === "OTHER_DEVICE" ? "📱" : "❄️"}</div>
        <h1>{err.code === "OTHER_DEVICE" ? tr("Басқа телефон", "Другой телефон") : tr("Шақыру табылмады", "Приглашение не найдено")}</h1>
        <p className="soft">{err.msg}</p>
        <Link href="/join" className="btn btn-ghost mt">{tr("Кодты қайта жазу", "Ввести код заново")}</Link>
      </div>
    );
  if (!v) return shell(<div className="card center"><span className="spin" /></div>);

  const { event, limits } = v;
  const priceLine = (
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 10 }}>
      <span className="price">{tenge(event.minPrice)} – {tenge(event.maxPrice)}</span>
      {event.exchangeDate && <span className="pill">📅 {event.exchangeDate}</span>}
    </div>
  );

  // 1. Invitation not yet accepted on this device
  if (!v.accepted)
    return shell(
      <div className="card center">
        <div style={{ fontSize: 56 }}>🎁</div>
        <div className="muted small">{tr("Құпия Санта шақыруы", "Приглашение в Тайного Санту")}</div>
        <h1>{tr("Сәлем", "Привет")}, {v.name}!</h1>
        <p className="soft">{lang === "ru" ? <>Вас приглашают в Тайного Санту <b className="gold">«{event.name}»</b>.</> : <>Сізді <b className="gold">«{event.name}»</b> Құпия Сантасына шақырады.</>}</p>
        {priceLine}
        <p className="small muted mt">
          {tr("Қабылдағаннан кейін бұл телефон есте қалады. Келесі жолы осы сілтеме арқылы бірден кіресіз.", "После принятия этот телефон запомнится. В следующий раз вы войдёте по этой ссылке сразу.")}
        </p>
        <button className="btn btn-red btn-block mt" onClick={accept} disabled={busy}>
          {busy ? <span className="spin" /> : <Icon name="check" />} {tr("Шақыруды қабылдау", "Принять приглашение")}
        </button>
        {err && <div className="err">{err.msg}</div>}
      </div>
    );

  const wishForm = (
    <form className="card" onSubmit={save}>
      <h2>{tr("Менің тілектерім", "Мои желания")}</h2>
      <p className="soft small" style={{ marginTop: 0 }}>
        {tr("Не алғыңыз келеді?", "Что бы вы хотели получить?")} {limits.minWishes}–{limits.maxWishes} {tr("нәрсе жазыңыз. Сыйлық бағасы", "варианта. Бюджет подарка")} {tenge(event.minPrice)} – {tenge(event.maxPrice)}.{" "}
        {tr("Сізге сыйлық беретін адам осы тізімді көреді.", "Этот список увидит тот, кто будет вам дарить.")}
      </p>
      <div className="wish-inputs">
        {draft.map((w, i) => (
          <input key={i} className="input" maxLength={200} value={w}
            placeholder={i < limits.minWishes ? `${i + 1}. ${tr("Тілек", "Желание")}` : `${i + 1}. ${tr("Тілек (міндетті емес)", "Желание (необязательно)")}`}
            onChange={(e) => setDraft(draft.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
      </div>
      <button type="button" className={`chip ${v.anyGift ? "sel" : ""}`} style={{ marginTop: 10, width: "100%" }} disabled={busy} onClick={() => save(null, true)}>
        🎁 {tr("Кез келген сыйлық бола береді", "Любой подарок подойдёт")}
      </button>
      <div className="small soft" style={{ marginTop: 4 }}>{tr("Басыңыз, сонда тілек жазбасаңыз да болады. Сыйлық берушіге осылай көрінеді.", "Нажмите, и можно не писать желания. Дарящий увидит именно это.")}</div>
      {formErr && <div className="err">{formErr}</div>}
      <div className="row mt">
        {v.ready && <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>{tr("Бас тарту", "Отмена")}</button>}
        <button className="btn btn-red" disabled={busy || draft.filter((x) => x.trim()).length < limits.minWishes}>
          {busy ? <span className="spin" /> : <Icon name="check" />} {tr("Сақтау", "Сохранить")}
        </button>
      </div>
    </form>
  );

  // 2. Accepted, wishes not written yet (or editing)
  if (!v.ready || editing) {
    if (!editing) return shell(<div className="card center"><span className="spin" /></div>);
    return shell(
      <>
        <div className="card center">
          <div className="muted small">«{event.name}»</div>
          <h1>{v.name}, {tr("қош келдіңіз!", "добро пожаловать!")} 🎄</h1>
          {priceLine}
        </div>
        {wishForm}
      </>
    );
  }

  const myWishes = (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <h2 style={{ margin: 0 }}>{tr("Менің тілектерім", "Мои желания")}</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => startEdit(v.wishes, limits.maxWishes)}>{tr("Өзгерту", "Изменить")}</button>
      </div>
      {v.anyGift && <p className="gold" style={{ marginBottom: 0 }}>🎁 {tr("Кез келген сыйлық бола береді", "Любой подарок подойдёт")}</p>}
      {v.wishes.length > 0 && <ol className="wish-list">{v.wishes.map((w, i) => <li key={i}>{w}</li>)}</ol>}
    </div>
  );

  const profileCard = <ProfileCard code={v.code} profile={v.profile} onSaved={load} />;

  // 3. Waiting for the draw
  if (event.status !== "drawn" || !v.target)
    return shell(
      <>
        <div className="card center">
          <div style={{ fontSize: 52 }}>⏳</div>
          <div className="muted small">«{event.name}»</div>
          <h1>{tr("Сіз дайынсыз", "Вы готовы")}, {v.name}!</h1>
          <p className="soft">{tr("Кеш иесі жеребе тартқанда, осы сілтемені қайта ашыңыз. Кімге сыйлық беретініңіз осында шығады.", "Когда организатор проведёт жеребьёвку, откройте эту ссылку снова. Здесь появится, кому вы дарите.")}</p>
          {priceLine}
        </div>
        {myWishes}
        {profileCard}
      </>
    );

  // 4. Draw done: reveal
  return shell(
    <>
      <div className="card reveal">
        <div className="muted small">«{event.name}» · {tr("Құпия Санта", "Тайный Санта")}</div>
        {!opened ? (
          <>
            <h1 style={{ marginTop: 8 }}>{tr("Жеребе тартылды!", "Жеребьёвка проведена!")}</h1>
            <p className="soft">{tr("Сыйлықты басып, кімге тосынсый жасайтыныңызды біліңіз. Ешкімге айтпаңыз 🤫", "Нажмите на подарок и узнайте, кого вы радуете. Никому не говорите 🤫")}</p>
            <button className="giftbtn" onClick={reveal} aria-label={tr("Ашу", "Открыть")}>
              <span style={{ fontSize: 96 }}>🎁</span>
            </button>
            <div><button className="btn btn-red" onClick={reveal}>{tr("Ашу", "Открыть")}</button></div>
          </>
        ) : (
          <>
            <p className="soft" style={{ marginBottom: 0 }}>{tr("Сіз сыйлық бересіз:", "Вы дарите подарок:")}</p>
            <div className="target-name">{v.target.name}</div>
            {priceLine}
            <div style={{ textAlign: "left", marginTop: 20 }}>
              <h2>{tr(`${v.target.name} не қалайды?`, `Что хочет ${v.target.name}?`)}</h2>
              {v.target.anyGift && <p className="gold">🎁 {tr(`${v.target.name}: кез келген сыйлық бола береді!`, `${v.target.name}: подойдёт любой подарок!`)}</p>}
              {v.target.wishes.length ? (
                <ol className="wish-list">{v.target.wishes.map((w, i) => <li key={i}>{w}</li>)}</ol>
              ) : v.target.anyGift ? null : (
                <p className="muted">{tr("Тілектер жазылмаған.", "Желания не указаны.")}</p>
              )}
            </div>
            {hasProfile(v.target.profile) && (
              <div style={{ textAlign: "left", marginTop: 16 }}>
                <h2 style={{ marginBottom: 0 }}>{tr("Сыйлықты қайда жіберу керек?", "Куда отправить подарок?")}</h2>
                <ProfileLines p={v.target.profile} />
              </div>
            )}
            <div className="note" style={{ textAlign: "left" }}>{tr("Бұл құпия! Кімге түскеніңізді ешкімге айтпаңыз.", "Это секрет! Никому не говорите, кто вам выпал.")}</div>
          </>
        )}
      </div>
      {myWishes}
      {profileCard}
    </>
  );
}
