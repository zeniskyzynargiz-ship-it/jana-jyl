"use client";
import type { GP } from "./types";
import Timer, { useLeft } from "./Timer";
import { WORDS } from "@/lib/games/content";

export default function Explain({ v, me, host, act, busy, tr, lang, now, name }: GP) {
  const left = useLeft(v.endsAt, now);
  const word = (i: number) => WORDS[i][lang === "ru" ? 1 : 0];
  const isExp = v.explainer === me.id;
  const team = (t: "A" | "B") => (t === "A" ? tr("🔴 Қызылдар", "🔴 Красные") : tr("🔵 Көктер", "🔵 Синие"));

  return (
    <div className="card">
      <div className="g-teams">
        {(["A", "B"] as const).map((t) => (
          <div key={t} className={`g-team ${v.turn === t && v.phase !== "end" ? "on" : ""}`}>
            <b>{team(t)}</b>
            <div className="g-big" style={{ margin: "4px 0", fontSize: 30 }}>{v.scores[t]}</div>
            <div className="small soft" style={{ display: "flex", flexWrap: "wrap", gap: "2px 8px" }}>
              {(v.teams[t] as string[]).map((p) => (
                host && v.phase === "ready"
                  ? <button key={p} type="button" className="linkbtn" style={{ whiteSpace: "nowrap" }} onClick={() => act({ type: "team", player: p })}>{name(p)} ⇄</button>
                  : <span key={p} style={{ whiteSpace: "nowrap" }}>{p === v.explainer && v.phase !== "end" ? "🎤 " : ""}{name(p)}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="small soft center">{tr(`${v.target} ұпайға дейін`, `Игра до ${v.target} очков`)}{host && v.phase === "ready" && tr(" · ойыншыны басып, командасын ауыстырыңыз", " · нажмите на игрока, чтобы сменить команду")}</p>

      {v.phase === "end" ? (
        <div className="center">
          <div style={{ fontSize: 48 }}>🏆</div>
          <h2>{tr(`${team(v.scores.A > v.scores.B ? "A" : "B")} жеңді!`, `Победили ${team(v.scores.A > v.scores.B ? "A" : "B")}!`)}</h2>
          {host && <button className="btn btn-red" disabled={busy} onClick={() => act({ type: "start", game: "explain" })}>{tr("Қайта ойнау", "Сыграть ещё")}</button>}
        </div>
      ) : v.phase === "ready" ? (
        <div className="center">
          <p>{tr(`Кезек: ${team(v.turn)}. Түсіндіреді: `, `Ход: ${team(v.turn)}. Объясняет: `)}<b className="gold">{name(v.explainer)}</b></p>
          {v.words.length > 0 && <p className="small soft">{tr("Өткен кезек", "Прошлый ход")}: {v.words.map((w: any) => `${w.ok ? "✓" : "✗"} ${word(w.w)}`).join(", ")}</p>}
          {(isExp || host) ? <button className="btn btn-red" disabled={busy} onClick={() => act({ type: "go" })}>▶ {tr(`${v.seconds} секунд бастау`, `Начать ${v.seconds} секунд`)}</button>
            : <p className="soft">{tr("Түсіндіруші бастағанын күтеміз…", "Ждём, когда объясняющий начнёт…")}</p>}
        </div>
      ) : (
        <div className="center">
          <Timer endsAt={v.endsAt} now={now} />
          {isExp ? (
            <>
              <div className="g-big">{v.word !== null ? word(v.word) : "…"}</div>
              {left > 0 ? (
                <div className="actions" style={{ justifyContent: "center" }}>
                  <button className="btn btn-ghost" disabled={busy} onClick={() => act({ type: "skip" })}>{tr("Өткізу", "Пропустить")}</button>
                  <button className="btn btn-red" disabled={busy} onClick={() => act({ type: "got" })}>✓ {tr("Тапты", "Угадали")}</button>
                </div>
              ) : <button className="btn btn-red" disabled={busy} onClick={() => act({ type: "finish" })}>{tr("Кезекті аяқтау", "Завершить ход")}</button>}
            </>
          ) : (
            <p>{tr(`${name(v.explainer)} түсіндіріп жатыр. `, `Объясняет ${name(v.explainer)}. `)}{v.turn && team(v.turn)}{tr(" табады!", " угадывают!")}</p>
          )}
          <p className="small">{tr(`Тапты: ${v.got} · Өткізді: ${v.skipped}`, `Угадано: ${v.got} · Пропущено: ${v.skipped}`)}</p>
          {host && !isExp && left === 0 && <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ type: "finish" })}>{tr("Кезекті аяқтау", "Завершить ход")}</button>}
        </div>
      )}
    </div>
  );
}
