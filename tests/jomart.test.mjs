// Жомарт Санта flow against a running server (no MAIL_DEV): BASE=http://localhost:3000 DATABASE_URL=... npm test
// DATABASE_URL lets the test move deadlines into the past to check the automatic draw and penalties.
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const BASE = process.env.BASE || "http://localhost:3000";
const DB = process.env.DATABASE_URL;
// Opening a Жомарт Санта needs 3 stars, or a site admin (server started with ADMIN_EMAILS=<ADMIN>).
const ADMIN = process.env.ADMIN;

function client() {
  const jar = new Map();
  return async (path, method = "GET", body) => {
    const r = await fetch(BASE + path, {
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of r.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    let data = {};
    try { data = await r.json(); } catch {}
    return { status: r.status, data };
  };
}
const uniq = () => Math.random().toString(36).slice(2, 8);
async function user(name) {
  const a = client();
  const r = await a("/api/auth/register", "POST", { email: `jm_${uniq()}@test.kz`, password: "secret1", password2: "secret1", name });
  assert.equal(r.status, 200);
  return a;
}
// Valid test card numbers (Luhn) that differ per run.
function card() {
  const d = ["4"]; while (d.length < 15) d.push(String(Math.floor(Math.random() * 10)));
  for (let x = 0; x < 10; x++) {
    const s = d.join("") + x;
    let sum = 0;
    for (let i = 0; i < 16; i++) { let n = +s[15 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } sum += n; }
    if (sum % 10 === 0) return s;
  }
}
const phone = () => `+7 70${String(Math.random()).slice(2, 10)}`;
const inHours = (h) => new Date(Date.now() + h * 3600_000).toISOString();
async function admin() {
  const a = client();
  const reg = await a("/api/auth/register", "POST", { email: ADMIN, password: "secret1", password2: "secret1", name: "Әкімші" });
  if (reg.status !== 200) assert.equal((await a("/api/auth/login", "POST", { email: ADMIN, password: "secret1" })).status, 200);
  return a;
}

test("jomart: approve, cap, draw without self-pairs, send/confirm, dispute, penalty", { skip: !DB || !ADMIN }, async () => {
  const db = new pg.Client({ connectionString: DB });
  await db.connect();
  try {
    const org = await admin();
    assert.equal((await client()("/api/jomart", "POST", { title: "x" })).status, 401);
    const mkRange = (minAmount, maxAmount) => org("/api/jomart", "POST", { title: "T", minAmount, maxAmount, maxPeople: 5, joinUntil: inHours(1), payUntil: inHours(8) });
    assert.equal((await mkRange(1000, 500)).status, 400, "min > max");
    assert.equal((await mkRange(500, 5000)).status, 400, "min below 1000");
    assert.equal((await mkRange(1000, 10001)).status, 400, "more than 10x");
    assert.equal((await mkRange(200000, 1000001)).status, 400, "above 1 000 000");
    assert.equal((await mkRange(100000, 1000000)).status, 200, "exactly 10x is fine");
    const cr = await org("/api/jomart", "POST", { title: "Threads Санта", minAmount: 1000, maxAmount: 10000, maxPeople: 4, joinUntil: inHours(1), payUntil: inHours(8) });
    assert.equal(cr.status, 200);
    const C = cr.data.code;
    assert.ok((await client()("/api/jomart")).data.open.some((e) => e.code === C));

    // validation
    const u0 = await user("Тест");
    assert.equal((await u0(`/api/jomart/${C}/join`, "POST", { name: "Т", phone: phone(), card: "4111111111111112" })).status, 400, "bad Luhn");
    assert.equal((await u0(`/api/jomart/${C}/join`, "POST", { name: "Т", phone: "123", card: card() })).status, 400);

    // 5 people ask, cap is 4
    const people = [];
    const usedCard = card(), usedPhone = phone();
    for (let i = 0; i < 5; i++) {
      const u = await user(`U${i}`);
      const info = { name: `U${i}`, threads: `@u${i}_kz`, phone: i === 0 ? usedPhone : phone(), card: i === 0 ? usedCard : card() };
      const r = await u(`/api/jomart/${C}/join`, "POST", info);
      assert.equal(r.status, 200);
      assert.equal(r.data.status, "pending");
      people.push({ u, info });
    }
    // same card or phone cannot join twice
    assert.equal((await u0(`/api/jomart/${C}/join`, "POST", { name: "Т", phone: phone(), card: usedCard })).status, 409);
    assert.equal((await u0(`/api/jomart/${C}/join`, "POST", { name: "Т", phone: usedPhone, card: card() })).status, 409);

    const ov = (await org(`/api/jomart/${C}`)).data;
    assert.equal(ov.owner.pending.length, 5);
    assert.ok(!JSON.stringify(ov).includes(usedCard), "organizer never sees card numbers");
    assert.equal(ov.owner.pending[0].threads, "u0_kz");
    // a stranger cannot moderate
    assert.equal((await u0(`/api/jomart/${C}/members/${ov.owner.pending[0].id}`, "POST", { action: "approve" })).status, 403);
    for (const m of ov.owner.pending.slice(0, 4))
      assert.equal((await org(`/api/jomart/${C}/members/${m.id}`, "POST", { action: "approve" })).status, 200);
    assert.equal((await org(`/api/jomart/${C}/members/${ov.owner.pending[4].id}`, "POST", { action: "approve" })).status, 400, "cap reached");

    // pending person sees nothing secret
    assert.equal((await people[4].u(`/api/jomart/${C}`)).data.me.status, "pending");

    // deadline passes: automatic draw on next view
    await db.query("UPDATE jm_events SET join_until = now() - interval '1 minute' WHERE code = $1", [C]);
    const views = [];
    for (const p of people.slice(0, 4)) views.push((await p.u(`/api/jomart/${C}`)).data);
    assert.equal(views[0].event.status, "drawn");
    assert.equal((await people[4].u(`/api/jomart/${C}`)).data.me.status, "rejected");
    const names = people.slice(0, 4).map((p) => p.info.name);
    const receivers = new Set();
    views.forEach((v, i) => {
      assert.ok(v.give.receiver.name !== names[i], "nobody gets themselves");
      receivers.add(v.give.receiver.name);
      const rc = people.find((p) => p.info.name === v.give.receiver.name).info.card;
      assert.equal(v.give.receiver.card.replace(/ /g, ""), rc, "giver sees the receiver's full card");
      assert.ok(v.get, "everyone also receives");
    });
    assert.equal(receivers.size, 4);

    // giver 0 sends 15 000 (generous), receiver confirms
    const g0 = views[0];
    const r0 = people.find((p) => p.info.name === g0.give.receiver.name);
    assert.equal((await r0.u(`/api/jomart/${C}/received`, "POST", { ok: true })).status, 400, "cannot confirm before sent");
    assert.equal((await people[0].u(`/api/jomart/${C}/sent`, "POST", {})).status, 200);
    // anonymous chat both ways
    assert.equal((await people[0].u(`/api/jomart/${C}/message`, "POST", { side: "give", text: "Аудардым, растаңызшы" })).status, 200);
    assert.equal((await r0.u(`/api/jomart/${C}/message`, "POST", { side: "get", text: "Рахмет!" })).status, 200);
    const rv = (await r0.u(`/api/jomart/${C}`)).data;
    assert.ok(rv.get.sentAt);
    assert.ok(!("amount" in rv.get), "amount is never shown");
    assert.deepEqual(rv.get.messages.map((m) => [m.mine, m.text]), [[false, "Аудардым, растаңызшы"], [true, "Рахмет!"]]);
    assert.ok(!JSON.stringify(rv.get).includes(people[0].info.name), "receiver does not learn who the Santa is");
    assert.ok((await r0.u("/api/notifications")).data.notifications.some((n) => n.kind === "jm_sent"), "receiver is notified");
    assert.ok((await r0.u("/api/notifications")).data.notifications.some((n) => n.kind === "jm_drawn"), "everyone is told about the draw");
    assert.ok((await org("/api/notifications")).data.notifications.some((n) => n.kind === "jm_request"), "organizer hears about requests");
    assert.equal((await r0.u(`/api/jomart/${C}/received`, "POST", { ok: true })).status, 200);
    // first honest transfer: 1 star and one free entry as a reward
    const tb = (await people[0].u("/api/billing")).data;
    assert.equal(tb.trust.stars, 1);
    assert.equal(tb.trust.points, 10);
    assert.equal(tb.plan.santaCredits, 1, "a new star gives a free Secret Santa");
    assert.ok((await people[0].u("/api/notifications/count")).data.unread >= 1);
    const after = (await people[0].u(`/api/jomart/${C}`)).data;
    assert.ok(after.give.confirmedAt);
    assert.equal(after.give.receiver.card, null, "card hidden once confirmed");

    // giver 1 claims sent, receiver disputes, organizer sees the dispute and rules "paid"
    const r1 = people.find((p) => p.info.name === views[1].give.receiver.name);
    await people[1].u(`/api/jomart/${C}/sent`, "POST", {});
    assert.equal((await r1.u(`/api/jomart/${C}/received`, "POST", { ok: false })).status, 200);
    const d = (await org(`/api/jomart/${C}`)).data.owner.disputes;
    assert.equal(d.length, 1);
    assert.equal((await org(`/api/jomart/${C}/resolve/${d[0].pairId}`, "POST", { decision: "paid" })).status, 200);

    // giver 2 sends nothing; giver 3 sends but receiver never confirms
    await people[3].u(`/api/jomart/${C}/sent`, "POST", {});
    await db.query("UPDATE jm_events SET pay_until = now() - interval '1 minute' WHERE code = $1", [C]);
    const closed = (await org(`/api/jomart/${C}`)).data;
    assert.equal(closed.event.status, "closed");
    assert.deepEqual(closed.unpaid, [`U2 (@u2_kz)`]);
    assert.equal(closed.stats.confirmed, 2);
    assert.equal(closed.owner.disputes.length, 1, "unconfirmed transfer waits for the organizer");
    const left = (await db.query("SELECT count(*)::int AS n FROM jm_members m JOIN jm_events e ON e.id = m.event_id WHERE e.code = $1 AND m.card_enc IS NOT NULL", [C])).rows[0].n;
    assert.equal(left, 0, "card numbers wiped after the event");

    // the non-payer is blocked: same account, and a new account with the same card or phone
    const cr2 = await org("/api/jomart", "POST", { title: "Екінші", minAmount: 1000, maxAmount: 5000, maxPeople: 10, joinUntil: inHours(1), payUntil: inHours(8) });
    const C2 = cr2.data.code;
    const bad = people[2];
    const b1 = await bad.u(`/api/jomart/${C2}/join`, "POST", { ...bad.info, card: card(), phone: phone() });
    assert.equal(b1.status, 403);
    assert.equal(b1.data.code, "BANNED");
    const fresh = await user("Жаңа");
    assert.equal((await fresh(`/api/jomart/${C2}/join`, "POST", { name: "Жаңа", phone: phone(), card: bad.info.card })).status, 403, "same card");
    const fresh2 = await user("Жаңа2");
    assert.equal((await fresh2(`/api/jomart/${C2}/join`, "POST", { name: "Жаңа2", phone: bad.info.phone, card: card() })).status, 403, "same phone");
    // the first Жомарт Санта is free; the next one needs the 990/2490 tariff
    const again = { ...people[3].info, card: card(), phone: phone() };
    const j2 = await people[3].u(`/api/jomart/${C2}/join`, "POST", again);
    assert.equal(j2.status, 402, "second join needs a tariff");
    assert.equal(j2.data.code, "NEED_PLAN");
    const p3 = (await people[3].u("/api/auth/me")).data.user.id;
    await db.query("INSERT INTO orders (user_id, product, amount, code, status, expires_at, paid_at) VALUES ($1, 'jomart', 990, '000000', 'paid', now(), now())", [p3]);
    assert.equal((await people[3].u(`/api/jomart/${C2}/join`, "POST", again)).status, 200, "990 tariff lets them join");
    assert.equal((await people[3].u(`/api/jomart/${C2}/leave`, "POST", {})).status, 200);
    // leaving before the draw gives the free entry back
    const nf = await user("Тегін");
    const nfInfo = { name: "Тегін", phone: phone(), card: card() };
    assert.equal((await nf(`/api/jomart/${C2}/join`, "POST", nfInfo)).status, 200, "first join is free");
    assert.equal((await nf(`/api/jomart/${C2}/leave`, "POST", {})).status, 200);
    assert.equal((await nf(`/api/jomart/${C2}/join`, "POST", nfInfo)).status, 200, "free entry returned after leaving");
    // the non-payer lost stars and got a notice
    assert.ok((await bad.u("/api/notifications")).data.notifications.some((n) => n.kind === "jm_banned"));
  } finally {
    await db.end();
  }
});

test("jomart: only trusted users open, deadline limits, all confirmed closes early with points", { skip: !DB || !ADMIN }, async () => {
  const db = new pg.Client({ connectionString: DB });
  await db.connect();
  try {
    const body = (j, p) => ({ title: "Толық Санта", about: "Бәріміз аударамыз", minAmount: 1000, maxAmount: 5000, maxPeople: 3, joinUntil: inHours(j), payUntil: inHours(p) });
    const newbie = await user("Жаңа ұйымдастырушы");
    const g = await newbie("/api/jomart", "POST", body(1, 8));
    assert.equal(g.status, 403);
    assert.equal(g.data.code, "NEED_STARS");
    const listing = (await newbie("/api/jomart")).data;
    assert.equal(listing.createStars, 3);
    assert.equal(listing.trust.stars, 0);

    const org = await admin();
    assert.equal((await org("/api/jomart", "POST", body(0.2, 8))).status, 400, "registration at least 1 hour");
    assert.equal((await org("/api/jomart", "POST", body(80, 90))).status, 400, "registration at most 3 days");
    assert.equal((await org("/api/jomart", "POST", body(24, 24 + 50))).status, 400, "pay window at most 2 days");
    assert.equal((await org("/api/jomart", "POST", body(24, 25))).status, 400, "pay window at least 3 hours");
    assert.equal((await org("/api/jomart", "POST", body(72, 72 + 48))).status, 200, "3 days + 2 days is fine");
    // organizer's own entry fee needs their WhatsApp
    assert.equal((await org("/api/jomart", "POST", { ...body(1, 4), entryFee: 500 })).status, 400);
    const paidEv = await org("/api/jomart", "POST", { ...body(1, 4), entryFee: 500, entryWhatsapp: "8 777 123 45 67" });
    assert.equal(paidEv.status, 200);
    const pv = (await newbie(`/api/jomart/${paidEv.data.code}`)).data.event;
    assert.equal(pv.entryFee, 500);
    assert.equal(pv.entryWhatsapp, "77771234567");
    const before = (await org("/api/jomart")).data.trust.points;
    const cr = await org("/api/jomart", "POST", body(1, 4));
    assert.equal(cr.status, 200);
    const C = cr.data.code;
    const feed = (await client()("/api/jomart")).data.open.find((e) => e.code === C);
    assert.equal(feed.about, "Бәріміз аударамыз");
    assert.equal(typeof feed.ownerStars, "number");
    assert.ok(feed.owner);

    const people = [];
    for (let i = 0; i < 3; i++) {
      const u = await user(`F${i}`);
      assert.equal((await u(`/api/jomart/${C}/join`, "POST", { name: `F${i}`, threads: `@f${i}`, phone: phone(), card: card() })).status, 200);
      people.push(u);
    }
    for (const m of (await org(`/api/jomart/${C}`)).data.owner.pending)
      assert.equal((await org(`/api/jomart/${C}/members/${m.id}`, "POST", { action: "approve" })).status, 200);
    await db.query("UPDATE jm_events SET join_until = now() - interval '1 minute' WHERE code = $1", [C]);
    const views = [];
    for (const u of people) views.push((await u(`/api/jomart/${C}`)).data);
    assert.equal(views[0].event.status, "drawn");
    const byName = Object.fromEntries(views.map((v, i) => [`F${i}`, people[i]]));
    for (const u of people) assert.equal((await u(`/api/jomart/${C}/sent`, "POST", {})).status, 200);
    for (const v of views) assert.equal((await byName[v.give.receiver.name](`/api/jomart/${C}/received`, "POST", { ok: true })).status, 200);

    // everyone confirmed: closed right away, before pay_until, and listed in history
    const done = (await org(`/api/jomart/${C}`)).data;
    assert.equal(done.event.status, "closed");
    const list = (await client()("/api/jomart")).data;
    const h = list.history.find((e) => e.code === C);
    assert.ok(h, "in history");
    assert.equal(h.completed, true);
    assert.equal(h.pairs, 3);
    assert.equal(h.confirmed, 3);
    assert.ok(!list.open.some((e) => e.code === C));
    // points: +10 transfer +5 full Santa for each member, +20 for the organizer
    for (const u of people) assert.equal((await u("/api/jomart")).data.trust.points, 15);
    assert.equal((await org("/api/jomart")).data.trust.points, before + 20);
    assert.ok((await people[0]("/api/notifications")).data.notifications.some((n) => n.kind === "jm_done"));
  } finally {
    await db.end();
  }
});
