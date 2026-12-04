"use client";
import type { GP } from "./types";

// The site only shows whose turn it is; the question or task comes from the friends in the room.
export default function Truth({ v, me, host, act, busy, tr, name }: GP) {
  const mine = v.current === me.id;
  const can = mine || host;
  const kindLabel = v.kind === "t" ? tr("💬 Шындық", "💬 Правда") : tr("🔥 Тапсырма", "🔥 Задание");
  return (
    <div className="card center">
      <div className="small soft">{tr(`${v.round}-айналым`, `Круг ${v.round}`)}</div>
      <h2 style={{ marginTop: 4 }}>{tr("Кезек:", "Ход:")} <span className="gold">{mine ? tr("сізде!", "ваш!") : name(v.current)}</span></h2>
      {v.phase === "choose" ? (
        can ? (
          <div className="g-opts">
            <button type="button" className="g-opt" style={{ textAlign: "center", fontSize: 22 }} disabled={busy} onClick={() => act({ type: "choose", kind: "t" })}>💬 {tr("Шындық", "Правда")}</button>
            <button type="button" className="g-opt" style={{ textAlign: "center", fontSize: 22 }} disabled={busy} onClick={() => act({ type: "choose", kind: "d" })}>🔥 {tr("Тапсырма", "Задание")}</button>
          </div>
        ) : <p className="soft">{tr(`${name(v.current)} таңдап жатыр…`, `${name(v.current)} выбирает…`)}</p>
      ) : (
        <>
          <div className="g-role">
            <div style={{ fontSize: 30, fontWeight: 800 }}>{kindLabel}</div>
            <div className="soft" style={{ marginTop: 8 }}>
              {v.asker
                ? v.asker === me.id
                  ? v.kind === "t" ? tr("Сұрақты сіз қоясыз! 🎤", "Вопрос задаёте вы! 🎤") : tr("Тапсырманы сіз бересіз! 🎤", "Задание даёте вы! 🎤")
                  : v.kind === "t" ? tr(`Сұрақты ${name(v.asker)} қояды`, `Вопрос задаёт ${name(v.asker)}`) : tr(`Тапсырманы ${name(v.asker)} береді`, `Задание даёт ${name(v.asker)}`)
                : tr("Сұрақты достарыңыз қояды", "Вопрос задают друзья")}
            </div>
          </div>
          {can && <button className="btn btn-red btn-block mt" disabled={busy} onClick={() => act({ type: "done" })}>✓ {tr("Болды, келесі адам", "Готово, следующий")}</button>}
        </>
      )}
      <p className="small soft">{tr("Келесі", "Следующий")}: {name(v.next)}</p>
    </div>
  );
}
