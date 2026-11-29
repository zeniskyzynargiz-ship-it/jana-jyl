"use client";
import type { GP } from "./types";
import { DARES, TRUTHS } from "@/lib/games/content";

export default function Truth({ v, me, host, act, busy, tr, lang, name }: GP) {
  const L = lang === "ru" ? 1 : 0;
  const mine = v.current === me.id;
  const can = mine || host;
  const board = Object.entries(v.scores as Record<string, number>).sort((a, b) => b[1] - a[1]);
  return (
    <div className="card">
      <p className="center" style={{ marginTop: 0 }}>{tr(`${v.round}-айналым · Кезек: `, `Круг ${v.round} · Ход: `)}<b className="gold">{mine ? tr("сізде!", "ваш!") : name(v.current)}</b></p>
      {v.phase === "choose" ? (
        can ? (
          <div className="g-opts">
            <button type="button" className="g-opt" style={{ textAlign: "center", fontSize: 20 }} disabled={busy} onClick={() => act({ type: "choose", kind: "t" })}>💬 {tr("Шындық", "Правда")}<div className="small soft">+1</div></button>
            <button type="button" className="g-opt" style={{ textAlign: "center", fontSize: 20 }} disabled={busy} onClick={() => act({ type: "choose", kind: "d" })}>🔥 {tr("Тапсырма", "Задание")}<div className="small soft">+2</div></button>
          </div>
        ) : <p className="soft center">{tr(`${name(v.current)} таңдап жатыр…`, `${name(v.current)} выбирает…`)}</p>
      ) : (
        <>
          <div className="g-role">
            <div className="small soft">{v.kind === "t" ? tr("💬 Шындық", "💬 Правда") : tr("🔥 Тапсырма", "🔥 Задание")}</div>
            <div style={{ fontSize: 22, fontWeight: 700, marginTop: 6 }}>{(v.kind === "t" ? TRUTHS : DARES)[v.card][L]}</div>
          </div>
          {can ? (
            <div className="actions" style={{ justifyContent: "center", marginTop: 12 }}>
              <button className="btn btn-ghost" disabled={busy} onClick={() => act({ type: "done", ok: false })}>{tr("Өткізу", "Пропустить")}</button>
              <button className="btn btn-red" disabled={busy} onClick={() => act({ type: "done", ok: true })}>✓ {tr("Орындады", "Выполнено")}</button>
            </div>
          ) : <p className="small soft center">{tr("Орындап болғанда өзі басады.", "Когда выполнит, нажмёт сам(а).")}</p>}
        </>
      )}
      <p className="small soft center">{tr("Келесі", "Следующий")}: {name(v.next)}</p>
      {board.length > 0 && board.map(([p, s], i) => <div key={p} className="g-score"><span>{i === 0 ? "👑 " : `${i + 1}. `}{name(p)}</span><b className="gold">{s}</b></div>)}
    </div>
  );
}
