// Party game rooms against a running server: BASE=http://localhost:3000 npm test
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://localhost:3000";
function client() {
  const jar = new Map();
  return async (path, method = "GET", body) => {
    const r = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    let data = {};
    try { data = await r.json(); } catch {}
    return { status: r.status, data };
  };
}
const uniq = () => Math.random().toString(36).slice(2, 8);

test("games: room, join, secrets, mafia/spy/explain/quiz/truth", async () => {
  const host = client();
  assert.equal((await host("/api/games", "POST", {})).status, 401);
  assert.equal((await host("/api/auth/register", "POST", { email: `g_${uniq()}@test.kz`, password: "secret1", password2: "secret1", name: "Хост" })).status, 200);
  const acc = (await host("/api/games")).data;
  assert.equal(acc.access.freeLeft, true);
  const cr = await host("/api/games", "POST", {});
  assert.equal(cr.status, 200);
  const C = cr.data.code;
  const again = await host("/api/games", "POST", {});
  assert.equal(again.status, 402, "second room needs the games pack");
  assert.equal(again.data.code, "NEED_GAMES");

  const R = `/api/games/${C}`;
  // five friends join from their phones, no account
  const ps = [host];
  for (let i = 1; i <= 5; i++) {
    const u = client();
    const v = (await u(R)).data;
    assert.equal(v.me, null);
    assert.equal((await u(`${R}/join`, "POST", { name: `Дос${i}` })).status, 200);
    ps.push(u);
  }
  const dup = client();
  assert.equal((await dup(`${R}/join`, "POST", { name: "дос1" })).status, 409, "names are unique");
  assert.equal((await ps[1](R, "POST", { type: "start", game: "mafia" })).status, 403, "only the host starts");
  assert.equal((await client()(R, "POST", { type: "vote" })).status, 403, "outsiders cannot act");

  // ---- Мафия: play to the end, by votes ----
  let s = await host(R, "POST", { type: "start", game: "mafia" });
  assert.equal(s.status, 200);
  const views = async () => Promise.all(ps.map(async (u) => (await u(R)).data));
  let vs = await views();
  const roleOf = Object.fromEntries(vs.map((v) => [v.me.id, v.view.role]));
  assert.equal(Object.values(roleOf).filter((r) => r === "mafia").length, 1);
  assert.ok(Object.values(roleOf).includes("doctor") && Object.values(roleOf).includes("detective"));
  for (const v of vs) {
    if (v.view.role !== "mafia") assert.equal(v.view.team.length, 0, "only mafia sees the mafia");
    assert.equal(v.view.roles, null, "roles stay hidden while alive");
  }
  const civ = vs.find((v) => v.view.role === "civil");
  assert.equal((await ps[vs.indexOf(civ)](R, "POST", { type: "night", target: civ.me.id })).status, 400, "civilians sleep");
  let guard = 0;
  while (vs[0].view.phase !== "end" && guard++ < 20) {
    const ph = vs[0].view.phase;
    const alive = vs[0].view.alive;
    const maf = Object.keys(roleOf).find((id) => roleOf[id] === "mafia");
    for (let i = 0; i < ps.length; i++) {
      const v = vs[i], me = v.me.id;
      if (!alive.includes(me)) continue;
      if (ph === "night" && roleOf[me] !== "civil") {
        const t = roleOf[me] === "mafia" ? alive.find((p) => roleOf[p] !== "mafia") : alive.find((p) => p !== me);
        await ps[i](R, "POST", { type: "night", target: t });
      }
      if (ph === "day") await ps[i](R, "POST", { type: "vote", target: me === maf ? alive.find((p) => p !== me) : maf });
    }
    vs = await views();
  }
  assert.equal(vs[0].view.phase, "end");
  assert.equal(vs[0].view.winner, "town", "town votes the mafia out");
  assert.ok(vs[1].view.roles, "all roles shown at the end");

  // ---- Тыңшы ----
  await host(R, "POST", { type: "start", game: "spy" });
  vs = await views();
  const spies = vs.filter((v) => v.view.isSpy);
  assert.equal(spies.length, 1);
  assert.equal(spies[0].view.place, null, "spy does not see the place");
  const place = vs.find((v) => !v.view.isSpy).view.place;
  assert.ok(vs.filter((v) => !v.view.isSpy).every((v) => v.view.place === place));
  const nonSpy = ps[vs.findIndex((v) => !v.view.isSpy)];
  assert.equal((await nonSpy(R, "POST", { type: "guess", place })).status, 400);
  const g = await ps[vs.indexOf(spies[0])](R, "POST", { type: "guess", place });
  assert.equal(g.data.view.winner, "spy");

  // ---- Сөзді түсіндір ----
  await host(R, "POST", { type: "start", game: "explain" });
  vs = await views();
  const exp = vs[0].view.explainer;
  const ei = vs.findIndex((v) => v.me.id === exp);
  assert.equal((await ps[(ei + 1) % ps.length](R, "POST", { type: "got" })).status, 400);
  await ps[ei](R, "POST", { type: "go" });
  vs = await views();
  assert.equal(typeof vs[ei].view.word, "number", "explainer sees the word");
  assert.ok(vs.every((v, i) => i === ei || v.view.word === null), "others do not");
  await ps[ei](R, "POST", { type: "got" });
  await ps[ei](R, "POST", { type: "got" });
  await ps[ei](R, "POST", { type: "skip" });
  if (ei !== 0) assert.equal((await ps[ei](R, "POST", { type: "finish" })).status, 400, "turn not over yet");
  const f = await host(R, "POST", { type: "finish" });
  assert.equal(f.data.view.scores[f.data.view.turn === "A" ? "B" : "A"], 2);

  // ---- Викторина: friends write the questions ----
  await host(R, "POST", { type: "start", game: "quiz" });
  assert.equal((await host(R, "POST", { type: "go" })).status, 400, "no questions yet");
  assert.equal((await ps[1](R, "POST", { type: "add", q: "Q?", o: ["a"], a: 0 })).status, 400, "two options needed");
  assert.equal((await ps[1](R, "POST", { type: "add", q: "Менің атым?", o: ["Асан", "Үсен"], a: 1 })).status, 200);
  const b2 = (await ps[2](R)).data.view;
  assert.equal(b2.total, 1);
  assert.equal(b2.mine.length, 0, "others' questions are hidden");
  assert.equal((await ps[1](R, "POST", { type: "go" })).status, 400, "only host starts");
  let qv = (await host(R, "POST", { type: "go" })).data.view;
  assert.equal(qv.phase, "q");
  assert.equal(qv.right, null, "answer hidden");
  assert.equal((await ps[1](R, "POST", { type: "answer", answer: 1 })).status, 400, "author does not answer");
  for (let i = 0; i < ps.length; i++) if (i !== 1) await ps[i](R, "POST", { type: "answer", answer: i === 2 ? 0 : 1 });
  qv = (await host(R)).data.view;
  assert.equal(qv.phase, "reveal", "everyone else answered: reveal");
  assert.equal(qv.right, 1);
  assert.equal(Object.values(qv.scores).reduce((x, y) => x + y, 0), ps.length - 2);
  assert.equal((await host(R, "POST", { type: "next" })).data.view.phase, "end");

  // ---- Шындық не тапсырма: site keeps the turn, friends ask ----
  await host(R, "POST", { type: "start", game: "truth" });
  let tv = (await host(R)).data;
  const first = tv.view.current;
  const cur = ps[tv.players.findIndex((p) => p.id === first)];
  const other = ps[tv.players.findIndex((p) => p.id !== first)];
  assert.equal((await other(R, "POST", { type: "choose", kind: "d" })).status, first === tv.players[0].id ? 400 : 200);
  tv = (await host(R)).data;
  if (tv.view.phase === "choose") tv = (await cur(R, "POST", { type: "choose", kind: "d" })).data;
  assert.equal(tv.view.kind, "d");
  assert.ok(tv.view.asker && tv.view.asker !== first, "someone else asks " + JSON.stringify({ v: tv.view, first }));
  tv = (await cur(R, "POST", { type: "done" })).data;
  assert.equal(tv.view.phase, "choose");
  assert.notEqual(tv.view.current, first, "next player's turn");

  // back to the lobby
  const st = await host(R, "POST", { type: "stop" });
  assert.equal(st.data.room.game, null);
});
