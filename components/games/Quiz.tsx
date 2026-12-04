"use client";
import { useState } from "react";
import type { GP } from "./types";
import Timer from "./Timer";

// Friends write the questions themselves, then answer each other's questions.
function Build({ v, host, act, busy, tr, players, name }: GP) {
  const [q, setQ] = useState("");
  const [o, setO] = useState(["", "", "", ""]);
  const [a, setA] = useState(0);
  const [err, setErr] = useState("");
  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const opts = o.map((x) => x.trim());
    if (!opts[a]) return setErr(tr("Дұрыс жауапты белгілеңіз", "Отметьте правильный ответ"));
    const filled = opts.map((x, i) => ({ x, i })).filter((p) => p.x);
    if (!(await act({ type: "add", q, o: filled.map((p) => p.x), a: filled.findIndex((p) => p.i === a) }))) return;
    setQ(""); setO(["", "", "", ""]); setA(0);
  }
  const mine = v.mine as { i: number; q: string; o: string[]; a: number }[];
  return (
    <>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>{tr("Сұрақ жазыңыз ✍️", "Напишите вопрос ✍️")}</h2>
        <p className="small soft" style={{ marginTop: 0 }}>{tr("Әркім өз сұрағын жазады. Өз сұрағыңызға жауап бермейсіз.", "Каждый пишет свои вопросы. На свой вопрос вы не отвечаете.")}</p>
        {mine.length < v.max ? (
          <form onSubmit={add}>
            <input className="input" maxLength={200} required value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Мысалы: Мен қай қалада тудым?", "Например: В каком городе я родился?")} />
            {o.map((x, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
                <button type="button" className={`chip ${a === i ? "sel" : ""}`} style={{ flex: "0 0 auto" }} onClick={() => setA(i)} aria-label={tr("Дұрыс жауап", "Правильный ответ")}>{a === i ? "✓" : ["A", "B", "C", "D"][i]}</button>
                <input className="input" style={{ margin: 0 }} maxLength={80} required={i < 2} value={x} onChange={(e) => setO(o.map((y, k) => (k === i ? e.target.value : y)))}
                  placeholder={i < 2 ? tr(`${i + 1}-жауап`, `Ответ ${i + 1}`) : tr(`${i + 1}-жауап (міндетті емес)`, `Ответ ${i + 1} (необязательно)`)} />
              </div>
            ))}
            <p className="small soft">{tr("✓ белгісі тұрған жауап дұрыс деп саналады.", "Ответ с галочкой ✓ считается правильным.")}</p>
            {err && <div className="err">{err}</div>}
            <button className="btn btn-red btn-block" disabled={busy}>{tr("Сұрақты қосу", "Добавить вопрос")}</button>
          </form>
        ) : <p className="soft">{tr("Сіз барлық сұрағыңызды жаздыңыз.", "Вы написали все свои вопросы.")}</p>}
        {mine.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <div className="small soft">{tr("Менің сұрақтарым", "Мои вопросы")}</div>
            {mine.map((m) => (
              <div key={m.i} className="g-score">
                <span>{m.q} <span className="small soft">({m.o[m.a]})</span></span>
                <button className="linkbtn" disabled={busy} onClick={() => act({ type: "del", i: m.i })}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="card center">
        <div style={{ fontSize: 34, fontWeight: 800 }} className="gold">{v.total}</div>
        <div className="soft">{tr("сұрақ жиналды", "вопросов собрано")}</div>
        <p className="small soft">{players.map((p) => `${name(p.id)}: ${v.count[p.id] ?? 0}`).join(" · ")}</p>
        {host
          ? <button className="btn btn-red btn-block" disabled={busy || !v.total} onClick={() => act({ type: "go" })}>▶ {tr("Викторинаны бастау", "Начать викторину")}</button>
          : <p className="small soft">{tr("Бәрі жазып болғанда бөлме иесі бастайды.", "Когда все допишут, хозяин комнаты начнёт.")}</p>}
      </div>
    </>
  );
}

export default function Quiz(p: GP) {
  const { v, host, act, busy, tr, now, name, me } = p;
  if (v.phase === "build") return <Build {...p} />;
  const board = [...(v.in as string[])].map((id) => ({ id, s: v.scores[id] ?? 0 })).sort((a, b) => b.s - a.s);
  const Board = () => (
    <div style={{ marginTop: 14 }}>
      {board.map((b, i) => <div key={b.id} className="g-score"><span>{i === 0 && b.s > 0 ? "👑 " : `${i + 1}. `}{name(b.id)}</span><b className="gold">{b.s}</b></div>)}
    </div>
  );
  if (v.phase === "end")
    return (
      <div className="card center">
        <div style={{ fontSize: 48 }}>🏆</div>
        <h2>{tr(`${name(board[0]?.id)} жеңді!`, `Победил(а) ${name(board[0]?.id)}!`)}</h2>
        <Board />
        {host && <button className="btn btn-red mt" disabled={busy} onClick={() => act({ type: "start", game: "quiz" })}>{tr("Жаңа сұрақтармен қайта", "Ещё раз с новыми вопросами")}</button>}
      </div>
    );
  const own = v.q.by === me.id;
  const playing = v.in.includes(me.id) && !own;
  return (
    <div className="card">
      <div className="small soft">{tr(`Сұрақ ${v.n}/${v.total} · авторы: ${name(v.q.by)}`, `Вопрос ${v.n}/${v.total} · автор: ${name(v.q.by)}`)}</div>
      <h2 style={{ marginTop: 4 }}>{v.q.q}</h2>
      {v.phase === "q" && <Timer endsAt={v.endsAt} now={now} low={5} />}
      <div className="g-opts">
        {(v.q.o as string[]).map((o, i) => {
          const cls = v.phase === "reveal" ? (i === v.right ? "right" : v.mine === i ? "mine wrong" : "wrong") : v.mine === i ? "mine" : "";
          return (
            <button key={i} type="button" className={`g-opt ${cls}`} disabled={busy || v.mine !== null || v.phase !== "q" || !playing} onClick={() => act({ type: "answer", answer: i })}>
              {["A", "B", "C", "D"][i]}. {o}{v.counts && <span className="small soft"> · {v.counts[i]}</span>}
            </button>
          );
        })}
      </div>
      {v.phase === "q" ? (
        <p className="small soft">{own ? tr("Бұл сіздің сұрағыңыз, басқаларды күтеміз 🙂", "Это ваш вопрос, ждём остальных 🙂") : v.mine !== null ? tr("Жауап қабылданды ✓", "Ответ принят ✓") : ""} {tr(`Жауап бергендер: ${v.answered}/${v.voters}`, `Ответили: ${v.answered}/${v.voters}`)}</p>
      ) : (
        <p className="center">{own ? "" : v.mine === v.right ? <b className="gold">+1 ✓</b> : v.mine !== null ? tr("Қате ✗", "Неверно ✗") : tr("Жауап бермедіңіз", "Вы не ответили")}</p>
      )}
      {host && <button type="button" className="btn btn-red btn-block" disabled={busy} onClick={() => act({ type: "next" })}>{v.phase === "q" ? tr("Жауапты көрсету", "Показать ответ") : v.n >= v.total ? tr("Нәтиже", "Итоги") : tr("Келесі сұрақ", "Следующий вопрос")}</button>}
      {!host && v.phase === "reveal" && <p className="small soft center">{tr("Бөлме иесі келесі сұраққа өтеді…", "Хозяин комнаты переключит вопрос…")}</p>}
      <Board />
    </div>
  );
}
