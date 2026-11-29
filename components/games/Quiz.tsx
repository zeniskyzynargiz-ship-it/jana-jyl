"use client";
import type { GP } from "./types";
import Timer from "./Timer";
import { QUIZ } from "@/lib/games/content";

export default function Quiz({ v, players, host, act, busy, tr, lang, now, name }: GP) {
  const L = lang === "ru" ? 1 : 0;
  const board = [...(v.in as string[])].map((p) => ({ p, s: v.scores[p] ?? 0 })).sort((a, b) => b.s - a.s);
  const Board = () => (
    <div style={{ marginTop: 14 }}>
      {board.map((b, i) => <div key={b.p} className="g-score"><span>{i === 0 && b.s > 0 ? "👑 " : `${i + 1}. `}{name(b.p)}</span><b className="gold">{b.s}</b></div>)}
    </div>
  );
  if (v.phase === "end")
    return (
      <div className="card center">
        <div style={{ fontSize: 48 }}>🏆</div>
        <h2>{tr(`${name(board[0]?.p)} жеңді!`, `Победил(а) ${name(board[0]?.p)}!`)}</h2>
        <Board />
        {host && <button className="btn btn-red mt" disabled={busy} onClick={() => act({ type: "start", game: "quiz" })}>{tr("Жаңа сұрақтармен қайта", "Ещё раз с новыми вопросами")}</button>}
      </div>
    );
  const q = QUIZ[v.q];
  return (
    <div className="card">
      <div className="small soft">{tr(`Сұрақ ${v.n}/${v.total}`, `Вопрос ${v.n}/${v.total}`)}</div>
      <h2 style={{ marginTop: 4 }}>{q.q[L]}</h2>
      {v.phase === "q" && <Timer endsAt={v.endsAt} now={now} low={5} />}
      <div className="g-opts">
        {q.o.map((o, i) => {
          const cls = v.phase === "reveal" ? (i === v.right ? "right" : v.mine?.a === i ? "mine wrong" : "wrong") : v.mine?.a === i ? "mine" : "";
          return (
            <button key={i} type="button" className={`g-opt ${cls}`} disabled={busy || !!v.mine || v.phase !== "q" || !v.playing} onClick={() => act({ type: "answer", answer: i })}>
              {["A", "B", "C", "D"][i]}. {o[L]}{v.counts && <span className="small soft"> · {v.counts[i]}</span>}
            </button>
          );
        })}
      </div>
      {v.phase === "q" ? (
        <p className="small soft">{v.mine ? tr("Жауап қабылданды ✓ Басқаларды күтеміз…", "Ответ принят ✓ Ждём остальных…") : ""} {tr(`Жауап бергендер: ${v.answered}/${v.in.length}`, `Ответили: ${v.answered}/${v.in.length}`)}</p>
      ) : (
        <p className="center">{v.mine ? (v.mine.pts ? <b className="gold">+{v.mine.pts} ✓</b> : tr("Қате ✗", "Неверно ✗")) : tr("Жауап бермедіңіз", "Вы не ответили")}</p>
      )}
      {host && <button type="button" className="btn btn-red btn-block" disabled={busy} onClick={() => act({ type: "next" })}>{v.phase === "q" ? tr("Жауапты көрсету", "Показать ответ") : v.n >= v.total ? tr("Нәтиже", "Итоги") : tr("Келесі сұрақ", "Следующий вопрос")}</button>}
      {!host && v.phase === "reveal" && <p className="small soft center">{tr("Бөлме иесі келесі сұраққа өтеді…", "Хозяин комнаты переключит вопрос…")}</p>}
      {players.length > 0 && <Board />}
    </div>
  );
}
