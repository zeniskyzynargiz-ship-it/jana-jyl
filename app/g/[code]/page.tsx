"use client";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { GAME_LIST, gameMeta } from "@/lib/games/meta";
import type { GP } from "@/components/games/types";
import Mafia from "@/components/games/Mafia";
import Spy from "@/components/games/Spy";
import Explain from "@/components/games/Explain";
import Quiz from "@/components/games/Quiz";
import Truth from "@/components/games/Truth";

type Data = {
  room: { code: string; game: string | null; ver: number; host: boolean; hostId: string | null };
  players: { id: string; name: string }[];
  me: { id: string; name: string } | null;
  view: any;
  now: number;
};
const SCREENS: Record<string, (p: GP) => React.ReactNode> = { mafia: Mafia, spy: Spy, explain: Explain, quiz: Quiz, truth: Truth };

export default function Room({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const tr = useTr();
  const { lang } = useLang();
  const [d, setD] = useState<Data | null>(null);
  const [fatal, setFatal] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [pickGame, setPickGame] = useState<string | null>(null);
  const offset = useRef(0);

  const take = (x: Data) => { offset.current = x.now - Date.now(); setD(x); };
  const load = useCallback(() => {
    api<Data>(`/api/games/${code}`).then(take).catch((e) => { if (e.status === 404 || e.status === 410) setFatal(e.message); });
  }, [code]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 2000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (a: Record<string, unknown>) => {
    setBusy(true); setErr("");
    try { take(await api<Data>(`/api/games/${code}`, { method: "POST", body: a })); return true; }
    catch (e: any) { setErr(e.message); return false; }
    finally { setBusy(false); }
  };
  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api(`/api/games/${code}/join`, { method: "POST", body: { name } }); load(); }
    catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }
  function share() {
    const url = `${location.origin}/g/${d?.room.code}`;
    const text = tr("Ойынға қосыл! 🎲", "Присоединяйся к игре! 🎲");
    if (navigator.share) navigator.share({ title: "Jaña Jyl Party", text, url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => setErr(tr("Сілтеме көшірілді ✅", "Ссылка скопирована ✅")));
  }

  const shell = (inner: React.ReactNode) => (<><div className="scene dim" /><Header /><main className="narrow" style={{ maxWidth: 640 }}>{inner}</main></>);
  if (fatal) return shell(<div className="card center"><p>{fatal}</p><Link href="/games" className="btn btn-ghost">{tr("Ойындарға", "К играм")}</Link></div>);
  if (!d) return shell(<div className="card center"><span className="spin" /></div>);

  if (!d.me)
    return shell(
      <form className="card" onSubmit={join}>
        <div className="g-code">{d.room.code}</div>
        <h1 style={{ textAlign: "center", marginTop: 4 }}>{tr("Ойынға қосылу", "Войти в игру")}</h1>
        <p className="soft center small">{tr(`Бөлмеде ${d.players.length} адам: `, `В комнате ${d.players.length}: `)}{d.players.map((p) => p.name).join(", ")}</p>
        <label className="f" htmlFor="nm">{tr("Атыңыз", "Ваше имя")}</label>
        <input id="nm" className="input" maxLength={20} required value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Мысалы: Айгерім", "Например: Айгерим")} autoFocus />
        {err && <div className="err">{err}</div>}
        <button className="btn btn-red btn-block mt" disabled={busy || name.trim().length < 2}>{busy ? <span className="spin" /> : <Icon name="arrow" />} {tr("Кіру", "Войти")}</button>
      </form>
    );

  const host = d.room.host;
  const nameOf = (id: string | null | undefined) => d.players.find((p) => p.id === id)?.name ?? "—";
  const meta = gameMeta(d.room.game);
  const Screen = d.room.game ? SCREENS[d.room.game] : null;
  const props: GP = { v: d.view, players: d.players, me: d.me, host, act, busy, tr, lang, now: () => Date.now() + offset.current, name: nameOf };

  return shell(
    <>
      <div className="card" style={{ paddingBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div>
            <div className="small soft">{tr("Бөлме коды", "Код комнаты")}</div>
            <div className="g-code" style={{ fontSize: 30, textAlign: "left" }}>{d.room.code}</div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: "auto" }} onClick={share}><Icon name="share" /> {tr("Шақыру", "Пригласить")}</button>
        </div>
        <div className="g-people" style={{ marginTop: 8 }}>
          {d.players.map((p) => (
            <span key={p.id} className={`g-pill ${p.id === d.me!.id ? "me" : ""}`}>
              {p.id === d.room.hostId && "👑 "}{p.name}
              {host && !d.room.game && p.id !== d.me!.id && <button type="button" className="linkbtn" style={{ marginLeft: 6 }} aria-label={tr("Шығару", "Удалить")} onClick={() => act({ type: "kick", player: p.id })}>✕</button>}
            </span>
          ))}
        </div>
      </div>

      {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}

      {!d.room.game ? (
        host ? (
          <div className="card">
            <h2 style={{ marginTop: 0 }}>{tr("Ойынды таңдаңыз", "Выберите игру")}</h2>
            <div className="g-grid">
              {GAME_LIST.map((g) => (
                <button type="button" key={g.key} className={`g-card ${pickGame === g.key ? "sel" : ""}`} onClick={() => setPickGame(g.key)}>
                  <div className="g-emoji">{g.emoji}</div>
                  <b>{tr(g.kk, g.ru)}</b>
                  <div className="small soft">{tr(`${g.min}+ адам`, `${g.min}+ игроков`)}</div>
                </button>
              ))}
            </div>
            {pickGame && <p className="small soft">{tr(gameMeta(pickGame)!.aboutKk, gameMeta(pickGame)!.aboutRu)}</p>}
            <button className="btn btn-red btn-block mt" disabled={busy || !pickGame || d.players.length < (gameMeta(pickGame)?.min ?? 2)} onClick={() => act({ type: "start", game: pickGame })}>
              <Icon name="arrow" /> {pickGame && d.players.length < gameMeta(pickGame)!.min ? tr(`Кемінде ${gameMeta(pickGame)!.min} адам керек`, `Нужно минимум ${gameMeta(pickGame)!.min}`) : tr("Бастау", "Начать")}
            </button>
          </div>
        ) : (
          <div className="card center">
            <div style={{ fontSize: 40 }}>⏳</div>
            <p>{tr(`${nameOf(d.room.hostId)} ойынды таңдап жатыр…`, `${nameOf(d.room.hostId)} выбирает игру…`)}</p>
          </div>
        )
      ) : (
        <>
          <div className="small soft" style={{ margin: "0 4px 6px" }}>{meta?.emoji} {meta && tr(meta.kk, meta.ru)}</div>
          {Screen && d.view && <Screen {...props} />}
          {host && (
            <button type="button" className="btn btn-ghost btn-block" style={{ marginTop: 12 }} disabled={busy} onClick={() => act({ type: "stop" })}>
              {tr("Ойынды аяқтап, басқа ойын таңдау", "Закончить и выбрать другую игру")}
            </button>
          )}
        </>
      )}
    </>
  );
}
