// Party games played in one room from everyone's phones. Each game is a pure reducer over a JSON state;
// the room code (lib/games/rooms.ts) stores the state and calls act()/view() under a row lock.
import { randomInt } from "crypto";
import { AppError } from "../santa";
import { PLACES, WORDS } from "./content";

export type Player = { id: string; name: string };
export type Ctx = { me: string | null; host: boolean; players: Player[]; now: number };
type Game<S> = {
  key: string;
  min: number;
  start: (players: Player[], now: number) => S;
  act: (s: S, c: Ctx, a: any) => S;
  view: (s: S, c: Ctx) => unknown;
};

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = randomInt(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const pick = (n: number, used: number[]) => { const free = [...Array(n).keys()].filter((i) => !used.includes(i)); return free.length ? free[randomInt(free.length)] : randomInt(n); };
const bad = (kk: string) => { throw new AppError(400, kk); };
const need = (ok: unknown, kk = "Қазір бұл әрекет мүмкін емес") => { if (!ok) bad(kk); };
/** Most frequent value; ties broken at random. */
function top(values: string[]) {
  const n: Record<string, number> = {};
  for (const v of values) n[v] = (n[v] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(n));
  const best = Object.keys(n).filter((k) => n[k] === max);
  return { id: best.length ? best[randomInt(best.length)] : null, count: max, unique: best.length === 1, tally: n };
}

// ---------------- Мафия ----------------
type Role = "mafia" | "doctor" | "detective" | "civil";
type Mafia = {
  roles: Record<string, Role>; alive: string[]; phase: "night" | "day" | "end"; round: number;
  kill: Record<string, string>; save: string | null; done: string[];
  checks: { target: string; mafia: boolean }[];
  votes: Record<string, string>;
  night: { killed: string | null; saved: boolean } | null;
  day: { out: string | null } | null;
  out: { id: string; role: Role; when: "night" | "day"; round: number }[];
  winner: "mafia" | "town" | null;
};
const nightRoles = (s: Mafia) => s.alive.filter((p) => s.roles[p] !== "civil");
function mafiaWinner(s: Mafia): Mafia["winner"] {
  const m = s.alive.filter((p) => s.roles[p] === "mafia").length;
  if (m === 0) return "town";
  if (m >= s.alive.length - m) return "mafia";
  return null;
}
function endNight(s: Mafia): Mafia {
  const t = top(Object.values(s.kill)).id;
  const saved = !!t && s.save === t;
  const killed = t && !saved ? t : null;
  const alive = killed ? s.alive.filter((p) => p !== killed) : s.alive;
  const out = killed ? [...s.out, { id: killed, role: s.roles[killed], when: "night" as const, round: s.round }] : s.out;
  const n: Mafia = { ...s, alive, out, night: { killed, saved }, day: null, phase: "day", votes: {}, kill: {}, save: null, done: [] };
  const w = mafiaWinner(n);
  return w ? { ...n, phase: "end", winner: w } : n;
}
function endDay(s: Mafia): Mafia {
  const r = top(Object.values(s.votes).filter((v) => v !== "skip"));
  const skips = Object.values(s.votes).filter((v) => v === "skip").length;
  const outId = r.id && r.unique && r.count > skips ? r.id : null;
  const alive = outId ? s.alive.filter((p) => p !== outId) : s.alive;
  const out = outId ? [...s.out, { id: outId, role: s.roles[outId], when: "day" as const, round: s.round }] : s.out;
  const n: Mafia = { ...s, alive, out, day: { out: outId }, phase: "night", round: s.round + 1, votes: {} };
  const w = mafiaWinner(n);
  return w ? { ...n, phase: "end", winner: w } : n;
}
const mafia: Game<Mafia> = {
  key: "mafia", min: 4,
  start(players) {
    const ids = shuffle(players.map((p) => p.id));
    const nm = Math.max(1, Math.floor(ids.length / 4));
    const roles: Record<string, Role> = {};
    ids.forEach((id, i) => { roles[id] = i < nm ? "mafia" : i === nm && ids.length >= 5 ? "doctor" : i === nm + 1 && ids.length >= 6 ? "detective" : "civil"; });
    return { roles, alive: players.map((p) => p.id), phase: "night", round: 1, kill: {}, save: null, done: [], checks: [], votes: {}, night: null, day: null, out: [], winner: null };
  },
  act(s, c, a) {
    if (a.type === "force" && c.host) { need(s.phase !== "end"); return s.phase === "night" ? endNight(s) : endDay(s); }
    const me = c.me!;
    need(s.alive.includes(me), "Сіз ойыннан шықтыңыз");
    const target = String(a.target ?? "");
    if (a.type === "night") {
      need(s.phase === "night");
      const role = s.roles[me];
      need(role !== "civil", "Түнде сіз ұйықтайсыз 😴");
      need(!s.done.includes(me) || role === "mafia", "Сіз таңдап қойдыңыз");
      need(s.alive.includes(target), "Тірі ойыншыны таңдаңыз");
      const n = { ...s, done: s.done.includes(me) ? s.done : [...s.done, me] };
      if (role === "mafia") { need(s.roles[target] !== "mafia", "Өз командаңызды таңдай алмайсыз"); n.kill = { ...s.kill, [me]: target }; }
      if (role === "doctor") n.save = target;
      if (role === "detective") { need(target !== me, "Басқа ойыншыны таңдаңыз"); n.checks = [...s.checks, { target, mafia: s.roles[target] === "mafia" }]; }
      return nightRoles(n).every((p) => n.done.includes(p)) ? endNight(n) : n;
    }
    if (a.type === "vote") {
      need(s.phase === "day");
      need(target === "skip" || (s.alive.includes(target) && target !== me), "Тірі ойыншыны таңдаңыз");
      const n = { ...s, votes: { ...s.votes, [me]: target } };
      return s.alive.every((p) => n.votes[p]) ? endDay(n) : n;
    }
    return bad("Белгісіз әрекет");
  },
  view(s, c) {
    const me = c.me ?? "";
    const role = s.roles[me] ?? null;
    const seeAll = s.phase === "end" || (!!role && !s.alive.includes(me));
    return {
      phase: s.phase, round: s.round, alive: s.alive, role, winner: s.winner, night: s.night, day: s.day,
      out: s.out, votes: s.phase === "day" ? s.votes : {}, myPick: role === "mafia" ? s.kill[me] ?? null : s.done.includes(me) ? (role === "doctor" ? s.save : s.checks.at(-1)?.target) : null,
      team: role === "mafia" || seeAll ? Object.keys(s.roles).filter((p) => s.roles[p] === "mafia") : [],
      teamPicks: role === "mafia" ? s.kill : {},
      checks: role === "detective" ? s.checks : [],
      roles: seeAll ? s.roles : null,
      waiting: s.phase === "night" ? nightRoles(s).filter((p) => !s.done.includes(p)).length : s.alive.filter((p) => !s.votes[p]).length,
      counts: { mafia: Object.values(s.roles).filter((r) => r === "mafia").length, doctor: Object.values(s.roles).includes("doctor"), detective: Object.values(s.roles).includes("detective") },
    };
  },
};

// ---------------- Тыңшы ----------------
type Spy = { place: number; spies: string[]; in: string[]; phase: "play" | "end"; votes: Record<string, string>; endsAt: number; first: string;
  guess: { by: string; place: number; ok: boolean } | null; caught: string | null; winner: "spy" | "town" | null };
const SPY_MIN = 8;
function spyEnd(s: Spy): Spy {
  const r = top(Object.values(s.votes));
  const caught = r.id && r.unique ? r.id : null;
  return { ...s, phase: "end", caught, winner: caught && s.spies.includes(caught) ? "town" : "spy" };
}
const spy: Game<Spy> = {
  key: "spy", min: 3,
  start(players, now) {
    const ids = shuffle(players.map((p) => p.id));
    return { place: randomInt(PLACES.length), spies: ids.slice(0, ids.length >= 8 ? 2 : 1), in: players.map((p) => p.id), phase: "play", votes: {},
      endsAt: now + SPY_MIN * 60_000, first: ids[randomInt(ids.length)], guess: null, caught: null, winner: null };
  },
  act(s, c, a) {
    need(s.phase === "play");
    if (a.type === "reveal" && c.host) return spyEnd(s);
    const me = c.me!;
    need(s.in.includes(me), "Келесі ойынды күтіңіз");
    if (a.type === "vote") {
      const t = String(a.target ?? "");
      need(s.in.includes(t) && t !== me, "Ойыншыны таңдаңыз");
      const n = { ...s, votes: { ...s.votes, [me]: t } };
      const r = top(Object.values(n.votes));
      // a strict majority ends the round at once
      return r.unique && r.count > s.in.length / 2 ? spyEnd(n) : n;
    }
    if (a.type === "guess") {
      need(s.spies.includes(me), "Орынды тек тыңшы болжай алады");
      const p = Math.round(Number(a.place));
      need(p >= 0 && p < PLACES.length, "Орынды таңдаңыз");
      const ok = p === s.place;
      return { ...s, phase: "end", guess: { by: me, place: p, ok }, winner: ok ? "spy" : "town" };
    }
    return bad("Белгісіз әрекет");
  },
  view(s, c) {
    const me = c.me ?? "";
    const playing = s.in.includes(me);
    const isSpy = s.spies.includes(me);
    const end = s.phase === "end";
    return { phase: s.phase, playing, isSpy, place: end || (playing && !isSpy) ? s.place : null, places: PLACES.length, endsAt: s.endsAt, first: s.first,
      votes: s.votes, myVote: s.votes[me] ?? null, in: s.in, spies: end ? s.spies : isSpy ? s.spies : [], guess: s.guess, caught: s.caught, winner: s.winner };
  },
};

// ---------------- Сөзді түсіндір ----------------
type Team = "A" | "B";
type Explain = { teams: Record<Team, string[]>; scores: Record<Team, number>; turn: Team; idx: Record<Team, number>; phase: "ready" | "turn" | "end";
  endsAt: number; word: number | null; used: number[]; got: number; skipped: number; words: { w: number; ok: boolean }[]; target: number; seconds: number };
const explainer = (s: Explain) => { const t = s.teams[s.turn]; return t.length ? t[s.idx[s.turn] % t.length] : null; };
function finishTurn(s: Explain): Explain {
  const scores = { ...s.scores, [s.turn]: s.scores[s.turn] + s.got };
  const idx = { ...s.idx, [s.turn]: s.idx[s.turn] + 1 };
  const next: Team = s.turn === "A" ? "B" : "A";
  // finish only after both teams had the same number of turns
  const done = next === "A" && (scores.A >= s.target || scores.B >= s.target) && scores.A !== scores.B;
  return { ...s, scores, idx, turn: next, phase: done ? "end" : "ready", word: null };
}
const explain: Game<Explain> = {
  key: "explain", min: 4,
  start(players) {
    const ids = shuffle(players.map((p) => p.id));
    return { teams: { A: ids.filter((_, i) => i % 2 === 0), B: ids.filter((_, i) => i % 2 === 1) }, scores: { A: 0, B: 0 }, turn: "A", idx: { A: 0, B: 0 },
      phase: "ready", endsAt: 0, word: null, used: [], got: 0, skipped: 0, words: [], target: 25, seconds: 60 };
  },
  act(s, c, a) {
    const me = c.me;
    const isExp = !!me && me === explainer(s);
    if (a.type === "team" && c.host) {
      need(s.phase === "ready");
      const id = String(a.player ?? "");
      const from: Team | null = s.teams.A.includes(id) ? "A" : s.teams.B.includes(id) ? "B" : null;
      const to: Team = from === "A" ? "B" : "A";
      if (!c.players.some((p) => p.id === id)) bad("Ойыншы табылмады");
      return { ...s, teams: { ...s.teams, ...(from ? { [from]: s.teams[from].filter((p) => p !== id) } : {}), [to]: [...s.teams[to], id] } as Record<Team, string[]> };
    }
    if (a.type === "go") {
      need(s.phase === "ready" && (isExp || c.host), "Түсіндіретін адам бастайды");
      const w = pick(WORDS.length, s.used);
      return { ...s, phase: "turn", endsAt: c.now + s.seconds * 1000, word: w, used: [...s.used, w], got: 0, skipped: 0, words: [] };
    }
    if (a.type === "got" || a.type === "skip") {
      need(s.phase === "turn" && isExp, "Тек түсіндіретін адам басады");
      need(c.now <= s.endsAt + 1500, "Уақыт бітті");
      const ok = a.type === "got";
      const w = pick(WORDS.length, s.used);
      return { ...s, got: s.got + (ok ? 1 : 0), skipped: s.skipped + (ok ? 0 : 1), words: [...s.words, { w: s.word!, ok }], word: w, used: [...s.used, w] };
    }
    if (a.type === "finish") {
      need(s.phase === "turn" && (c.host || (isExp && c.now >= s.endsAt)), "Уақыт әлі бітпеді");
      return finishTurn(s);
    }
    return bad("Белгісіз әрекет");
  },
  view(s, c) {
    const exp = explainer(s);
    return { phase: s.phase, teams: s.teams, scores: s.scores, turn: s.turn, explainer: exp, endsAt: s.endsAt, got: s.got, skipped: s.skipped,
      word: c.me && c.me === exp && s.phase === "turn" ? s.word : null, words: s.phase === "turn" ? [] : s.words, target: s.target, seconds: s.seconds };
  },
};

// ---------------- Викторина ----------------
// Players write the questions themselves; nobody answers their own question. One point per right answer.
type QQ = { by: string; q: string; o: string[]; a: number };
type QuizS = { phase: "build" | "q" | "reveal" | "end"; qs: QQ[]; i: number; endsAt: number; answers: Record<string, number>; scores: Record<string, number>; in: string[] };
const Q_SEC = 20, Q_MAX = 40, Q_PER = 10;
const txt = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const voters = (s: QuizS) => s.in.filter((p) => p !== s.qs[s.i]?.by);
const reveal = (s: QuizS): QuizS => {
  const q = s.qs[s.i];
  const scores = { ...s.scores };
  for (const [p, a] of Object.entries(s.answers)) if (a === q.a) scores[p] = (scores[p] ?? 0) + 1;
  return { ...s, phase: "reveal", scores };
};
const askAt = (s: QuizS, i: number, now: number): QuizS => ({ ...s, phase: "q", i, endsAt: now + Q_SEC * 1000, answers: {} });
const quiz: Game<QuizS> = {
  key: "quiz", min: 2,
  start(players) { return { phase: "build", qs: [], i: 0, endsAt: 0, answers: {}, scores: {}, in: players.map((p) => p.id) }; },
  act(s, c, a) {
    const me = c.me!;
    if (a.type === "add") {
      need(s.phase === "build", "Ойын басталып кетті");
      need(s.qs.length < Q_MAX, `Ең көбі ${Q_MAX} сұрақ`);
      need(s.qs.filter((q) => q.by === me).length < Q_PER, `Бір адам ең көбі ${Q_PER} сұрақ жаза алады`);
      const q = txt(a.q, 200);
      const o = (Array.isArray(a.o) ? a.o : []).map((x: unknown) => txt(x, 80)).filter(Boolean).slice(0, 4);
      need(q, "Сұрақты жазыңыз");
      need(o.length >= 2, "Кемінде 2 жауап нұсқасын жазыңыз");
      const right = Math.round(Number(a.a));
      need(right >= 0 && right < o.length, "Дұрыс жауапты белгілеңіз");
      return { ...s, qs: [...s.qs, { by: me, q, o, a: right }] };
    }
    if (a.type === "del") {
      need(s.phase === "build");
      const i = Math.round(Number(a.i));
      need(s.qs[i] && (s.qs[i].by === me || c.host), "Тек өз сұрағыңызды өшіре аласыз");
      return { ...s, qs: s.qs.filter((_, k) => k !== i) };
    }
    if (a.type === "go" && c.host) {
      need(s.phase === "build");
      need(s.qs.length > 0, "Алдымен кемінде бір сұрақ жазыңыз");
      return askAt({ ...s, qs: shuffle(s.qs), in: c.players.map((p) => p.id), scores: {} }, 0, c.now);
    }
    if (a.type === "next" && c.host) {
      if (s.phase === "q") return reveal(s);
      need(s.phase === "reveal");
      return s.i + 1 >= s.qs.length ? { ...s, phase: "end" } : askAt(s, s.i + 1, c.now);
    }
    if (a.type === "answer") {
      need(s.phase === "q" && c.now <= s.endsAt + 1000, "Уақыт бітті");
      need(s.in.includes(me), "Келесі ойынды күтіңіз");
      need(s.qs[s.i].by !== me, "Бұл сіздің сұрағыңыз");
      need(s.answers[me] === undefined, "Сіз жауап бердіңіз");
      const ans = Math.round(Number(a.answer));
      need(ans >= 0 && ans < s.qs[s.i].o.length, "Жауапты таңдаңыз");
      const n = { ...s, answers: { ...s.answers, [me]: ans } };
      return voters(n).every((p) => n.answers[p] !== undefined) ? reveal(n) : n;
    }
    return bad("Белгісіз әрекет");
  },
  view(s, c) {
    const me = c.me ?? "";
    if (s.phase === "build") {
      const count: Record<string, number> = {};
      for (const q of s.qs) count[q.by] = (count[q.by] ?? 0) + 1;
      return { phase: "build", total: s.qs.length, count, mine: s.qs.map((q, i) => ({ ...q, i })).filter((q) => q.by === me).map(({ i, q, o, a }) => ({ i, q, o, a })), max: Q_PER };
    }
    const q = s.phase === "end" ? null : s.qs[s.i];
    const show = s.phase !== "q";
    const counts = q ? q.o.map(() => 0) : [];
    if (show) for (const v of Object.values(s.answers)) counts[v]++;
    return { phase: s.phase, n: s.i + 1, total: s.qs.length, endsAt: s.endsAt, in: s.in, scores: s.scores,
      q: q ? { q: q.q, o: q.o, by: q.by } : null, mine: s.answers[me] ?? null, answered: Object.keys(s.answers).length, voters: q ? voters(s).length : 0,
      right: show && q ? q.a : null, counts: show ? counts : null };
  },
};

// ---------------- Шындық не тапсырма ----------------
// The site only keeps the turn: the player picks «Шындық» or «Тапсырма», and the others come up with the question.
type Td = { order: string[]; turn: number; phase: "choose" | "ask"; kind: "t" | "d" | null; asker: string | null };
const td: Game<Td> = {
  key: "truth", min: 2,
  start(players) { return { order: shuffle(players.map((p) => p.id)), turn: 0, phase: "choose", kind: null, asker: null }; },
  act(s, c, a) {
    const live = s.order.filter((p) => c.players.some((x) => x.id === p));
    for (const p of c.players) if (!live.includes(p.id)) live.push(p.id);
    const order = live.length ? live : s.order;
    const cur = order[s.turn % order.length];
    need(c.host || c.me === cur, "Қазір басқа адамның кезегі");
    if (a.type === "choose") {
      need(s.phase === "choose");
      const others = order.filter((p) => p !== cur);
      return { ...s, order, phase: "ask", kind: a.kind === "d" ? "d" : "t", asker: others.length ? others[randomInt(others.length)] : null };
    }
    if (a.type === "done") {
      need(s.phase === "ask");
      return { ...s, order, phase: "choose", kind: null, asker: null, turn: s.turn + 1 };
    }
    return bad("Белгісіз әрекет");
  },
  view(s) {
    const n = s.order.length;
    return { phase: s.phase, current: s.order[s.turn % n], next: s.order[(s.turn + 1) % n], kind: s.kind, asker: s.asker, round: Math.floor(s.turn / n) + 1 };
  },
};

export const GAMES: Record<string, Game<any>> = { mafia, spy, explain, quiz, truth: td };
export const GAME_KEYS = Object.keys(GAMES);
