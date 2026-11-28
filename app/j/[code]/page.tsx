"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ConfirmDialog";
import { ProfileCard, ProfileLines, hasProfile, Profile } from "@/components/Profile";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";

type View = {
  code: string; name: string; accepted: boolean; wishes: string[]; ready: boolean; viewed: boolean;
  event: { name: string; minPrice: number; maxPrice: number; exchangeDate: string | null; status: "collecting" | "drawn"; joinCode: string | null };
  limits: { minWishes: number; maxWishes: number };
  profile: Profile;
  target: null | { name: string; wishes: string[]; profile: Profile };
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

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setFormErr("");
    try {
      await api(`/api/join/${code}/wishes`, { method: "PUT", body: { wishes: draft } });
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
        <button className="linkbtn" onClick={() => setNotMe(true)}>Бұл мен емеспін, атты қате таңдадым</button>
      </div>
    ) : v && !v.accepted && v.event.joinCode ? (
      <div className="center" style={{ marginBottom: 20 }}>
        <Link className="linkbtn" href={`/e/${v.event.joinCode}`}>Бұл мен емеспін, тізімнен өз атымды таңдаймын</Link>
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
          title="Атты босату"
          text={<>«{v.name}» аты босатылады, жазған тілектеріңіз бен мекенжайыңыз өшеді. Сосын тізімнен өз атыңызды таңдайсыз.</>}
          actionLabel="Босату" busy={busy}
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
        <h1>{err.code === "OTHER_DEVICE" ? "Басқа телефон" : "Шақыру табылмады"}</h1>
        <p className="soft">{err.msg}</p>
        <Link href="/join" className="btn btn-ghost mt">Кодты қайта жазу</Link>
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
        <div className="muted small">Құпия Санта шақыруы</div>
        <h1>Сәлем, {v.name}!</h1>
        <p className="soft">Сізді <b className="gold">«{event.name}»</b> Құпия Сантасына шақырады.</p>
        {priceLine}
        <p className="small muted mt">
          Қабылдағаннан кейін бұл телефон есте қалады. Келесі жолы осы сілтеме арқылы бірден кіресіз.
        </p>
        <button className="btn btn-red btn-block mt" onClick={accept} disabled={busy}>
          {busy ? <span className="spin" /> : <Icon name="check" />} Шақыруды қабылдау
        </button>
        {err && <div className="err">{err.msg}</div>}
      </div>
    );

  const wishForm = (
    <form className="card" onSubmit={save}>
      <h2>Менің тілектерім</h2>
      <p className="soft small" style={{ marginTop: 0 }}>
        Не алғыңыз келеді? {limits.minWishes}–{limits.maxWishes} нәрсе жазыңыз. Сыйлық бағасы {tenge(event.minPrice)} – {tenge(event.maxPrice)}.
        Сізге сыйлық беретін адам осы тізімді көреді.
      </p>
      <div className="wish-inputs">
        {draft.map((w, i) => (
          <input key={i} className="input" maxLength={200} value={w}
            placeholder={i < limits.minWishes ? `${i + 1}. Тілек` : `${i + 1}. Тілек (міндетті емес)`}
            onChange={(e) => setDraft(draft.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
      </div>
      {formErr && <div className="err">{formErr}</div>}
      <div className="row mt">
        {v.ready && <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>Бас тарту</button>}
        <button className="btn btn-red" disabled={busy || draft.filter((x) => x.trim()).length < limits.minWishes}>
          {busy ? <span className="spin" /> : <Icon name="check" />} Сақтау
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
          <h1>{v.name}, қош келдіңіз! 🎄</h1>
          {priceLine}
        </div>
        {wishForm}
      </>
    );
  }

  const myWishes = (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
        <h2 style={{ margin: 0 }}>Менің тілектерім</h2>
        <button className="btn btn-ghost btn-sm" onClick={() => startEdit(v.wishes, limits.maxWishes)}>Өзгерту</button>
      </div>
      <ol className="wish-list">{v.wishes.map((w, i) => <li key={i}>{w}</li>)}</ol>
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
          <h1>Сіз дайынсыз, {v.name}!</h1>
          <p className="soft">Кеш иесі жеребе тартқанда, осы сілтемені қайта ашыңыз. Кімге сыйлық беретініңіз осында шығады.</p>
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
        <div className="muted small">«{event.name}» · Құпия Санта</div>
        {!opened ? (
          <>
            <h1 style={{ marginTop: 8 }}>Жеребе тартылды!</h1>
            <p className="soft">Сыйлықты басып, кімге тосынсый жасайтыныңызды біліңіз. Ешкімге айтпаңыз 🤫</p>
            <button className="giftbtn" onClick={reveal} aria-label="Ашу">
              <span style={{ fontSize: 96 }}>🎁</span>
            </button>
            <div><button className="btn btn-red" onClick={reveal}>Ашу</button></div>
          </>
        ) : (
          <>
            <p className="soft" style={{ marginBottom: 0 }}>Сіз сыйлық бересіз:</p>
            <div className="target-name">{v.target.name}</div>
            {priceLine}
            <div style={{ textAlign: "left", marginTop: 20 }}>
              <h2>{v.target.name} не қалайды?</h2>
              {v.target.wishes.length ? (
                <ol className="wish-list">{v.target.wishes.map((w, i) => <li key={i}>{w}</li>)}</ol>
              ) : (
                <p className="muted">Тілектер жазылмаған.</p>
              )}
            </div>
            {hasProfile(v.target.profile) && (
              <div style={{ textAlign: "left", marginTop: 16 }}>
                <h2 style={{ marginBottom: 0 }}>Сыйлықты қайда жіберу керек?</h2>
                <ProfileLines p={v.target.profile} />
              </div>
            )}
            <div className="note" style={{ textAlign: "left" }}>Бұл құпия! Кімге түскеніңізді ешкімге айтпаңыз.</div>
          </>
        )}
      </div>
      {myWishes}
      {profileCard}
    </>
  );
}
