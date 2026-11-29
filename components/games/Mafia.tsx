"use client";
import type { GP } from "./types";

const ROLE: Record<string, { e: string; kk: string; ru: string; tipKk: string; tipRu: string }> = {
  mafia: { e: "🔫", kk: "Мафия", ru: "Мафия", tipKk: "Түнде командаңызбен бір құрбан таңдаңыз. Күндіз өзіңізді тұрғын етіп көрсетіңіз.", tipRu: "Ночью выберите жертву вместе с командой. Днём притворяйтесь мирным." },
  doctor: { e: "💉", kk: "Дәрігер", ru: "Доктор", tipKk: "Түнде бір адамды (өзіңізді де) құтқарыңыз.", tipRu: "Ночью спасите одного человека (можно себя)." },
  detective: { e: "🕵️", kk: "Комиссар", ru: "Комиссар", tipKk: "Түнде бір адамды тексеріңіз: мафия ма, жоқ па, тек сізге көрінеді.", tipRu: "Ночью проверьте одного игрока: мафия или нет, видно только вам." },
  civil: { e: "🙂", kk: "Тұрғын", ru: "Мирный", tipKk: "Күндіз мафияны тауып, дауыс беріңіз.", tipRu: "Днём вычислите мафию и проголосуйте." },
};

export default function Mafia({ v, me, host, act, busy, tr, name }: GP) {
  const role = v.role ? ROLE[v.role] : null;
  const alive: string[] = v.alive;
  const dead = !!v.role && !alive.includes(me.id);
  const r = (id: string) => (v.roles ? ` (${tr(ROLE[v.roles[id]].kk, ROLE[v.roles[id]].ru)})` : "");
  const tally: Record<string, number> = {};
  for (const t of Object.values(v.votes as Record<string, string>)) tally[t] = (tally[t] ?? 0) + 1;

  const nightTargets = alive.filter((p) => (v.role === "mafia" ? !v.team.includes(p) : v.role === "detective" ? p !== me.id : true));
  const canNight = v.phase === "night" && !dead && v.role && v.role !== "civil";

  return (
    <div className="card">
      {!role ? <p className="soft center">{tr("Бұл ойын сізсіз басталды. Келесі ойынды күтіңіз 🙂", "Эта игра началась без вас. Дождитесь следующей 🙂")}</p> : (
        <div className="g-role">
          <div className="g-emoji">{role.e}</div>
          <div className="small soft">{tr("Сіздің рөліңіз", "Ваша роль")}</div>
          <div className="g-big" style={{ margin: 0 }}>{tr(role.kk, role.ru)}</div>
          <div className="small soft">{tr(role.tipKk, role.tipRu)}</div>
          {v.role === "mafia" && v.team.length > 1 && <div className="small gold" style={{ marginTop: 6 }}>{tr("Командаңыз", "Ваша команда")}: {v.team.filter((p: string) => p !== me.id).map(name).join(", ")}</div>}
        </div>
      )}
      <p className="small soft center" style={{ marginBottom: 0 }}>
        {tr(`Мафия: ${v.counts.mafia}`, `Мафия: ${v.counts.mafia}`)}{v.counts.doctor && tr(" · дәрігер", " · доктор")}{v.counts.detective && tr(" · комиссар", " · комиссар")} · {tr(`${alive.length} тірі`, `${alive.length} живых`)}
      </p>

      {v.phase === "end" ? (
        <div className="center" style={{ marginTop: 16 }}>
          <div style={{ fontSize: 48 }}>{v.winner === "mafia" ? "🔫" : "🎉"}</div>
          <h2>{v.winner === "mafia" ? tr("Мафия жеңді!", "Победила мафия!") : tr("Тұрғындар жеңді!", "Победили мирные!")}</h2>
        </div>
      ) : v.phase === "night" ? (
        <>
          <h2 style={{ marginBottom: 4 }}>🌙 {tr(`${v.round}-түн`, `Ночь ${v.round}`)}</h2>
          {v.day && <p className="note">{v.day.out ? tr(`Күндіз ${name(v.day.out)} шығарылды${r(v.day.out)}.`, `Днём выгнали: ${name(v.day.out)}${r(v.day.out)}.`) : tr("Күндіз ешкім шығарылмады.", "Днём никого не выгнали.")}</p>}
          {canNight ? (
            <>
              <p className="small">{v.role === "mafia" ? tr("Кімді өлтіресіз?", "Кого убиваете?") : v.role === "doctor" ? tr("Кімді құтқарасыз?", "Кого спасаете?") : tr("Кімді тексересіз?", "Кого проверяете?")}</p>
              <div className="g-people">
                {nightTargets.map((p) => (
                  <button key={p} type="button" disabled={busy} className={`g-pill ${v.myPick === p ? "sel" : ""}`} onClick={() => act({ type: "night", target: p })}>
                    {name(p)}{v.role === "mafia" && Object.entries(v.teamPicks as Record<string, string>).filter(([m, t]) => t === p && m !== me.id).map(() => " 🔫").join("")}
                  </button>
                ))}
              </div>
            </>
          ) : <p className="soft">{dead ? tr("Сіз ойыннан шықтыңыз. Бақылай беріңіз 👀", "Вы выбыли. Можете наблюдать 👀") : tr("Қала ұйықтап жатыр. Көзіңізді жұмыңыз 😴", "Город спит. Закройте глаза 😴")}</p>}
          <p className="small soft">{tr(`Күтіп тұр: ${v.waiting}`, `Ждём: ${v.waiting}`)}</p>
        </>
      ) : (
        <>
          <h2 style={{ marginBottom: 4 }}>☀️ {tr(`${v.round}-күн`, `День ${v.round}`)}</h2>
          <p className="note">
            {v.night?.killed ? tr(`Түнде ${name(v.night.killed)} өлтірілді${r(v.night.killed)}.`, `Ночью убит(а) ${name(v.night.killed)}${r(v.night.killed)}.`)
              : v.night?.saved ? tr("Түнде дәрігер біреуді құтқарып қалды! 💉", "Ночью доктор кого-то спас! 💉") : tr("Тыныш түн болды, ешкім өлген жоқ.", "Ночь прошла тихо, все живы.")}
          </p>
          <p className="small">{tr("Талқылаңыз да, кімді шығаратыныңызға дауыс беріңіз:", "Обсудите и проголосуйте, кого выгнать:")}</p>
          <div className="g-people">
            {alive.filter((p) => p !== me.id).map((p) => (
              <button key={p} type="button" disabled={busy || dead} className={`g-pill ${v.votes[me.id] === p ? "sel" : ""}`} onClick={() => act({ type: "vote", target: p })}>
                {name(p)}{tally[p] ? ` · ${tally[p]}` : ""}
              </button>
            ))}
            <button type="button" disabled={busy || dead} className={`g-pill ${v.votes[me.id] === "skip" ? "sel" : ""}`} onClick={() => act({ type: "vote", target: "skip" })}>
              {tr("Ешкімді", "Никого")}{tally.skip ? ` · ${tally.skip}` : ""}
            </button>
          </div>
          <p className="small soft">{tr(`Дауыс бермегендер: ${v.waiting}`, `Не проголосовали: ${v.waiting}`)}</p>
        </>
      )}

      {host && v.phase !== "end" && (
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ type: "force" })}>
          {v.phase === "night" ? tr("Түнді аяқтау", "Закончить ночь") : tr("Дауысты аяқтау", "Закончить голосование")}
        </button>
      )}

      {v.checks.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <b className="small">{tr("Тексерулеріңіз", "Ваши проверки")}</b>
          {v.checks.map((c: any, i: number) => <div key={i} className="small">{name(c.target)}: {c.mafia ? tr("🔫 мафия", "🔫 мафия") : tr("🙂 мафия емес", "🙂 не мафия")}</div>)}
        </div>
      )}
      {v.out.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <b className="small">{tr("Ойыннан шыққандар", "Выбывшие")}</b>
          <div className="g-people" style={{ marginTop: 6 }}>{v.out.map((o: any) => <span key={o.id} className="g-pill dead">{name(o.id)} {ROLE[o.role].e}</span>)}</div>
        </div>
      )}
      {v.roles && v.phase === "end" && (
        <div style={{ marginTop: 14 }}>
          <b className="small">{tr("Барлық рөлдер", "Все роли")}</b>
          {Object.entries(v.roles as Record<string, string>).map(([p, ro]) => <div key={p} className="small">{ROLE[ro].e} {name(p)}: {tr(ROLE[ro].kk, ROLE[ro].ru)}</div>)}
        </div>
      )}
    </div>
  );
}
