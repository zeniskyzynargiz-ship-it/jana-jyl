"use client";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import ConfirmDialog from "@/components/ConfirmDialog";
import { api, tenge } from "@/lib/client";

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

const STATUS: Record<Participant["status"], string> = {
  invited: "Шақырылды",
  accepted: "Қабылдады",
  ready: "Тілектері дайын",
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
    return (<><Header /><main className="narrow"><div className="card"><h1>Қате</h1><div className="err">{loadErr}</div></div></main></>);
  if (!v) return (<><Header /><main className="narrow"><div className="card center"><span className="spin" /></div></main></>);

  const { event, participants } = v;
  const drawn = event.status === "drawn";
  const accepted = participants.filter((p) => p.status !== "invited").length;
  const ready = participants.filter((p) => p.status === "ready").length;
  const viewed = participants.filter((p) => p.viewed).length;
  const canDraw = participants.length >= 3 && ready === participants.length;
  const shareLink = `${origin}/e/${event.joinCode}`;
  const linkFor = (p: Participant) => `${origin}/j/${p.code}`;
  const groupText = `🎄 «${event.name}» Құпия Сантасына қосылыңыз! Сыйлық бағасы: ${tenge(event.minPrice)} – ${tenge(event.maxPrice)}.\nСілтемені ашып, тізімнен өз атыңызды таңдаңыз да, тілектеріңізді жазыңыз:\n${shareLink}`;
  const findP = (id: string | null) => participants.find((p) => p.id === id);

  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(""), 1500); } catch {}
  }
  function waText(p: Participant) {
    return `Сәлем, ${p.name}! 🎄 Сізді «${event.name}» Құпия Сантасына шақырамын. Сыйлық бағасы: ${tenge(event.minPrice)} – ${tenge(event.maxPrice)}.\nМына сілтеме арқылы кіріп, тілектеріңізді жазыңыз: ${linkFor(p)}\nКод: ${p.code}`;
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
    run(async () => { await api(`/api/admin/${token}/participants`, { method: "POST", body: { name: n } }); setNewName(""); }, `${n} қосылды`);
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        {isNew && (
          <div className="note" style={{ marginTop: 0, marginBottom: 20 }}>
            🎉 Кеш ашылды! Төмендегі ортақ сілтемені достарыңыздың WhatsApp тобына жіберіңіз. Кеш «Менің кештерім» бөлімінде сақталды.
          </div>
        )}

        {v.requests.length > 0 && (
          <div className="card" style={{ borderColor: "rgba(244,207,138,.6)" }}>
            <h2>🔔 Жаңа хабарлар <span className="badge">{v.requests.length}</span></h2>
            {v.requests.map((r) => {
              const p = findP(r.participantId);
              return (
                <div key={r.id} className="req">
                  {r.kind === "taken" ? (
                    <div><b>{r.name}</b>: «менің атымды басқа біреу таңдап қойған» дейді.</div>
                  ) : (
                    <div><b>{r.name}</b>: «менің атым тізімде жоқ» дейді.</div>
                  )}
                  {r.contact && <div className="small soft">Байланыс: {r.contact}</div>}
                  <div className="acts">
                    {r.kind === "taken" && p && (
                      <button className="btn btn-red btn-sm" onClick={() => { setDErr(""); setDialog({ kind: "reqFree", r, p }); }}>«{p.name}» атын босату</button>
                    )}
                    {r.kind === "missing" && (
                      <button className="btn btn-red btn-sm" onClick={() => { setDErr(""); setDialog({ kind: "reqAdd", r }); }}>Тізімге қосу</button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={() => run(() => api(`/api/admin/${token}/requests/${r.id}`, { method: "DELETE" }), "Хабар жабылды.")}>Жабу</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="card">
          <h2>📨 Ортақ шақыру сілтемесі</h2>
          <p className="soft small" style={{ marginTop: 0 }}>
            Бір сілтемені топқа жібересіз. Әркім ашып, тізімнен өз атын таңдайды. Таңдалған атты басқа ешкім ала алмайды.
          </p>
          <div className="linkbox">
            <input className="input" readOnly value={shareLink} onFocus={(e) => e.target.select()} />
            <button className="btn btn-ghost btn-sm" onClick={() => copy(groupText, "share")} title="Көшіру">
              <Icon name={copied === "share" ? "check" : "copy"} size={16} />
            </button>
          </div>
          <a className="btn btn-red btn-block mt" href={`https://wa.me/?text=${encodeURIComponent(groupText)}`} target="_blank" rel="noreferrer">
            <Icon name="share" /> WhatsApp-қа жіберу
          </a>
          <div className="small muted" style={{ marginTop: 8 }}>Кеш коды: <b style={{ letterSpacing: 2 }}>{event.joinCode}</b></div>
        </div>

        <div className="card">
          <div className="muted small">Админ беті</div>
          <h1>{event.name}</h1>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
            <span className="price">{tenge(event.minPrice)} – {tenge(event.maxPrice)}</span>
            {event.exchangeDate && <span className="pill">📅 {event.exchangeDate}</span>}
          </div>
          <div className="stats">
            <div className="stat"><b>{participants.length}</b><span>барлығы</span></div>
            <div className="stat" style={{ color: "#9cc0ff" }}><b>{accepted}</b><span>қабылдады</span></div>
            <div className="stat" style={{ color: "#8ef0c2" }}><b>{ready}</b><span>дайын</span></div>
            {drawn && <div className="stat" style={{ color: "var(--gold)" }}><b>{viewed}</b><span>жұбын көрді</span></div>}
          </div>
        </div>

        <div className="card">
          {!drawn ? (
            <>
              <h2>Жеребе</h2>
              <p className="soft small" style={{ marginTop: 0 }}>
                Барлығы тілектерін жазып болғанда жеребе тартылады. Кім кімге түскенін ешкім, тіпті сіз де көрмейсіз.
              </p>
              {!canDraw && (
                <div className="note">
                  {participants.length < 3
                    ? "Кемінде 3 қатысушы керек."
                    : `Тағы ${participants.length - ready} адам дайын емес. Олар сілтемені ашып, тілектерін жазуы керек.`}
                </div>
              )}
              <button className="btn btn-red btn-block mt" disabled={!canDraw} onClick={() => { setDErr(""); setDialog({ kind: "draw" }); }}>
                <Icon name="shuffle" /> Жеребе тарту
              </button>
            </>
          ) : (
            <>
              <h2>✅ Жеребе тартылды</h2>
              <p className="soft small" style={{ marginTop: 0 }}>
                Әр қатысушы өз сілтемесі арқылы кіріп, кімге сыйлық беретінін көреді. {viewed} / {participants.length} адам көрді.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn btn-ghost btn-sm" onClick={() => { setDErr(""); setDialog({ kind: "redraw" }); }}>
                  <Icon name="shuffle" size={16} /> Қайта тарту
                </button>
                <button className="btn btn-ghost btn-sm btn-danger-text" onClick={() => { setDErr(""); setDialog({ kind: "cancel" }); }}>
                  Жеребені болдырмау
                </button>
              </div>
            </>
          )}
          {msg && <div className="note">{msg}</div>}
        </div>

        <div className="card">
          <h2>Қатысушылар</h2>
          <p className="soft small" style={{ marginTop: 0 }}>
            Қаласаңыз, әр адамға жеке сілтеме де жібере аласыз. <span style={{ color: "#9cc0ff" }}>Көк</span> — шақыруды қабылдады, <span style={{ color: "#8ef0c2" }}>жасыл</span> — тілектерін жазды.
          </p>
          <ul className="plist">
            {participants.map((p) => (
              <li key={p.id} className={p.status}>
                <span className="pname">
                  {p.name}
                  <div className="small muted" style={{ fontWeight: 500 }}>
                    Код: <b style={{ letterSpacing: 1 }}>{p.code}</b>
                    {p.status === "ready" && ` · ${p.wishCount} тілек`}
                    {drawn && p.viewed && " · жұбын көрді 👀"}
                  </div>
                </span>
                <span className={`pill ${p.status}`}><span className="dot" />{STATUS[p.status]}</span>
                <span className="pact">
                  <a className="btn btn-ghost btn-sm" href={`https://wa.me/?text=${encodeURIComponent(waText(p))}`} target="_blank" rel="noreferrer" title="WhatsApp арқылы жіберу">
                    <Icon name="share" size={16} />
                  </a>
                  <button className="btn btn-ghost btn-sm" title="Сілтемені көшіру" onClick={() => copy(waText(p), p.id)}>
                    <Icon name={copied === p.id ? "check" : "copy"} size={16} />
                  </button>
                  {p.deviceBound && (
                    <button className="btn btn-ghost btn-sm" title="Атты босату / жаңа телефон" onClick={() => { setDErr(""); setWipe(false); setDialog({ kind: "device", p }); }}>
                      <Icon name="phone" size={16} />
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm btn-danger-text" title="Өшіру" onClick={() => { setDErr(""); setDialog({ kind: "remove", p }); }}>
                    <Icon name="trash" size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <form onSubmit={startAdd} className="row mt">
            <input className="input" placeholder="Жаңа қатысушының есімі" maxLength={40} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <button className="btn btn-red" style={{ flex: "0 0 auto" }} disabled={busy || !newName.trim()}><Icon name="plus" /> Қосу</button>
          </form>
          {!dialog && dErr && <div className="err">{dErr}</div>}
        </div>
      </main>

      {dialog?.kind === "draw" && (
        <ConfirmDialog
          title="Жеребе тартамыз ба?"
          text={<>Барлық {participants.length} қатысушы дайын. Тартқаннан кейін әркім өз жұбын көреді.</>}
          actionLabel="Иә, тарту" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => api(`/api/admin/${token}/draw`, { method: "POST", body: {} }), "Жеребе тартылды! Қатысушыларға өз сілтемелерін ашуды айтыңыз.")}
        />
      )}
      {dialog?.kind === "redraw" && (
        <ConfirmDialog
          title="Жеребені қайта тарту"
          text={<>Қазіргі нәтиже толық жойылады, барлығына жаңа жұп түседі. Біреу сыйлық сатып алып қойса, ол бекер болуы мүмкін.</>}
          mustType={event.name} actionLabel="Қайта тарту" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(() => api(`/api/admin/${token}/draw`, { method: "POST", body: { confirm: typed } }), "Жеребе қайта тартылды.")}
        />
      )}
      {dialog?.kind === "cancel" && (
        <ConfirmDialog
          title="Жеребені болдырмау"
          text={<>Нәтиже жойылып, кеш қайта «тілек жинау» күйіне оралады. Кейін жеребені қайта тартасыз.</>}
          mustType={event.name} actionLabel="Болдырмау" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(() => api(`/api/admin/${token}/cancel`, { method: "POST", body: { confirm: typed } }), "Жеребе болдырылмады. Енді қайта тартуға болады.")}
        />
      )}
      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title={`${dialog.p.name} өшірілсін бе?`}
          text={drawn
            ? <>Жеребе тартылған. Бұл адамды өшірсеңіз, жеребе нәтижесі <b>толық жойылады</b> және оны қайта тарту керек болады.</>
            : <>Оның сілтемесі мен тілектері жойылады.</>}
          mustType={drawn ? event.name : undefined} actionLabel="Өшіру" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(() => api(`/api/admin/${token}/participants/${dialog.p.id}`, { method: "DELETE", body: { confirm: typed } }),
            drawn ? `${dialog.p.name} өшірілді. Жеребе жойылды, барлығы дайын болғанда қайта тартыңыз.` : `${dialog.p.name} өшірілді.`)}
        />
      )}
      {dialog?.kind === "add" && (
        <ConfirmDialog
          title={`${dialog.name} қосылсын ба?`}
          text={<>Жеребе тартылған. Жаңа адам қосылса, жеребе нәтижесі <b>толық жойылады</b>. Ол тілегін жазғаннан кейін жеребені қайта тартасыз.</>}
          mustType={event.name} actionLabel="Қосу" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(async () => {
            await api(`/api/admin/${token}/participants`, { method: "POST", body: { name: dialog.name, confirm: typed } });
            setNewName("");
          }, `${dialog.name} қосылды. Жеребе жойылды, ол дайын болғанда қайта тартыңыз.`)}
        />
      )}
      {dialog?.kind === "device" && (
        <ConfirmDialog
          title={`«${dialog.p.name}» атын босату`}
          text={<>
            Ат босаған соң, оны келесі таңдаған телефон есте қалады. Адам телефонын ауыстырса, тілектері сақталады.
            <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 14, color: "var(--ink)" }}>
              <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} style={{ marginTop: 4 }} />
              <span>Бұл атты басқа біреу қате таңдаған. Ол жазған тілектер мен мекенжайды да өшіру.</span>
            </label>
          </>}
          actionLabel="Босату" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={() => run(() => api(`/api/admin/${token}/participants/${dialog.p.id}/device`, { method: "DELETE", body: { clear: wipe } }), `«${dialog.p.name}» аты босатылды.`)}
        />
      )}
      {dialog?.kind === "reqFree" && (
        <ConfirmDialog
          title={`«${dialog.p.name}» атын босату`}
          text={<>Атты қазір кім таңдап қойса, сол адамның тілектері мен мекенжайы өшеді. Сосын {dialog.r.name} ортақ сілтемені қайта ашып, өз атын таңдайды.</>}
          actionLabel="Босату" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={() => run(async () => {
            await api(`/api/admin/${token}/participants/${dialog.p.id}/device`, { method: "DELETE", body: { clear: true } });
            await api(`/api/admin/${token}/requests/${dialog.r.id}`, { method: "DELETE" });
          }, `«${dialog.p.name}» аты босатылды. ${dialog.r.name} сілтемені қайта ашсын.`)}
        />
      )}
      {dialog?.kind === "reqAdd" && (
        <ConfirmDialog
          title={`${dialog.r.name} тізімге қосылсын ба?`}
          text={drawn
            ? <>Жеребе тартылған. Жаңа адам қосылса, жеребе нәтижесі <b>толық жойылады</b> және қайта тартылады.</>
            : <>{dialog.r.name} тізімге қосылады, сосын ол ортақ сілтемеден өз атын таңдайды.</>}
          mustType={drawn ? event.name : undefined}
          actionLabel="Қосу" busy={busy} error={dErr}
          onClose={() => setDialog(null)}
          onConfirm={(typed) => run(async () => {
            await api(`/api/admin/${token}/participants`, { method: "POST", body: { name: dialog.r.name, confirm: typed } });
            await api(`/api/admin/${token}/requests/${dialog.r.id}`, { method: "DELETE" });
          }, `${dialog.r.name} қосылды.`)}
        />
      )}
    </>
  );
}
