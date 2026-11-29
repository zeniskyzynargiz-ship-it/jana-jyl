"use client";
import { useState } from "react";
import type { GP } from "./types";
import Timer from "./Timer";
import { PLACES } from "@/lib/games/content";

export default function Spy({ v, me, host, act, busy, tr, lang, now, name }: GP) {
  const [guess, setGuess] = useState(false);
  const place = (i: number) => PLACES[i][lang === "ru" ? 1 : 0];
  const tally: Record<string, number> = {};
  for (const t of Object.values(v.votes as Record<string, string>)) tally[t] = (tally[t] ?? 0) + 1;

  if (v.phase === "end")
    return (
      <div className="card center">
        <div style={{ fontSize: 48 }}>{v.winner === "spy" ? "🕶️" : "🎉"}</div>
        <h2>{v.winner === "spy" ? tr("Тыңшы жеңді!", "Шпион победил!") : tr("Тыңшы ұсталды!", "Шпиона поймали!")}</h2>
        <p>{tr("Тыңшы", "Шпион")}: <b className="gold">{v.spies.map(name).join(", ")}</b></p>
        <p>{tr("Орын", "Место")}: <b>{place(v.place)}</b></p>
        {v.guess && <p className="small soft">{v.guess.ok ? tr(`${name(v.guess.by)} орынды дұрыс тапты.`, `${name(v.guess.by)} угадал(а) место.`) : tr(`${name(v.guess.by)} «${place(v.guess.place)}» деп қателесті.`, `${name(v.guess.by)} ошибся: «${place(v.guess.place)}».`)}</p>}
        {!v.guess && <p className="small soft">{v.caught ? tr(`Көпшілік ${name(v.caught)} деп дауыс берді.`, `Большинство проголосовало за ${name(v.caught)}.`) : tr("Дауыстар бөлініп кетті.", "Голоса разделились.")}</p>}
        {host && <button className="btn btn-red" disabled={busy} onClick={() => act({ type: "start", game: "spy" })}>{tr("Тағы бір раунд", "Ещё раунд")}</button>}
      </div>
    );

  return (
    <div className="card">
      {!v.playing ? <p className="soft center">{tr("Бұл раунд сізсіз басталды. Келесісін күтіңіз 🙂", "Этот раунд начался без вас. Дождитесь следующего 🙂")}</p> : (
        <div className="g-role">
          {v.isSpy ? (
            <>
              <div className="g-emoji">🕶️</div>
              <div className="g-big" style={{ margin: 0 }}>{tr("Сіз тыңшысыз!", "Вы шпион!")}</div>
              <div className="small soft">{tr("Орынды білмейсіз. Сұрақтардан ұғып, өзіңізді сездірмеңіз.", "Вы не знаете места. Угадайте его по вопросам и не выдайте себя.")}</div>
              {v.spies.length > 1 && <div className="small gold">{tr("Екінші тыңшы", "Второй шпион")}: {v.spies.filter((s: string) => s !== me.id).map(name).join(", ")}</div>}
            </>
          ) : (
            <>
              <div className="small soft">{tr("Орын", "Место")}</div>
              <div className="g-big" style={{ margin: 0 }}>📍 {place(v.place)}</div>
              <div className="small soft">{tr("Ойыншылардың бірі тыңшы. Орынды тікелей айтпай сұрақ қойыңыз.", "Один из игроков шпион. Задавайте вопросы, не называя место.")}</div>
            </>
          )}
        </div>
      )}
      <Timer endsAt={v.endsAt} now={now} low={60} />
      <p className="small center soft">{tr(`Бірінші сұрақты ${name(v.first)} қояды`, `Первый вопрос задаёт ${name(v.first)}`)}</p>

      <p className="small">{tr("Тыңшы кім деп ойлайсыз? Көпшілік бір адамды таңдаса, раунд бітеді.", "Кто шпион? Когда большинство выберет одного, раунд закончится.")}</p>
      <div className="g-people">
        {(v.in as string[]).filter((p) => p !== me.id).map((p) => (
          <button key={p} type="button" disabled={busy || !v.playing} className={`g-pill ${v.myVote === p ? "sel" : ""}`} onClick={() => act({ type: "vote", target: p })}>
            {name(p)}{tally[p] ? ` · ${tally[p]}` : ""}
          </button>
        ))}
      </div>

      {v.isSpy && (
        <div style={{ marginTop: 14 }}>
          {!guess ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGuess(true)}>🎯 {tr("Орынды болжау", "Угадать место")}</button> : (
            <>
              <p className="small gold">{tr("Бір ғана мүмкіндік! Қате болса, жеңіліс.", "Только одна попытка! Ошибка = проигрыш.")}</p>
              <div className="g-people">
                {[...Array(v.places).keys()].map((i) => <button key={i} type="button" disabled={busy} className="g-pill" onClick={() => act({ type: "guess", place: i })}>{place(i)}</button>)}
              </div>
            </>
          )}
        </div>
      )}
      {host && <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 14 }} disabled={busy} onClick={() => act({ type: "reveal" })}>{tr("Нәтижені ашу", "Показать результат")}</button>}
    </div>
  );
}
