// End-to-end flow against a running server: BASE=http://localhost:3000 npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const BASE = process.env.BASE || "http://localhost:3000";

function client() {
  const jar = new Map();
  return async (path, method = "GET", body) => {
    const r = await fetch(BASE + path, {
      method,
      redirect: "manual",
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; ") } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of r.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      const k = kv.slice(0, i), v = kv.slice(i + 1);
      if (!v || /max-age=0|expires=thu, 01 jan 1970/i.test(c)) jar.delete(k); else jar.set(k, v);
    }
    let data = {};
    try { data = await r.json(); } catch {}
    return { status: r.status, data };
  };
}

const uniq = () => Math.random().toString(36).slice(2, 8);

async function newAdmin() {
  const a = client();
  const email = `admin_${uniq()}@test.kz`;
  assert.equal((await a("/api/auth/register", "POST", { email, password: "secret1", name: "Әсем" })).status, 200);
  // opening a Secret Santa is paid: give the test account a few openings
  if (process.env.DATABASE_URL) {
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    await db.query("UPDATE users SET santa_credits = 5 WHERE email = $1", [email]);
    await db.end();
  }
  return { a, email };
}

test("accounts: register, login, logout, ownership", async () => {
  const anon = client();
  assert.equal((await anon("/api/events", "POST", { name: "X", minPrice: 1, maxPrice: 2, participants: [] })).status, 401);

  const { a, email } = await newAdmin();
  assert.equal((await a("/api/auth/me")).data.user.email, email);
  assert.equal((await client()("/api/auth/register", "POST", { email, password: "other12" })).status, 409);
  assert.equal((await client()("/api/auth/login", "POST", { email, password: "wrong!!" })).status, 400);
  assert.equal((await client()("/api/auth/register", "POST", { email: "bad", password: "secret1" })).status, 400);
  assert.equal((await client()("/api/auth/register", "POST", { email: `x${uniq()}@t.kz`, password: "123" })).status, 400);

  const ev = await a("/api/events", "POST", { name: "Меншік", minPrice: 1000, maxPrice: 2000, participants: ["A", "B", "C"] });
  const T = ev.data.adminToken;
  assert.equal((await a(`/api/admin/${T}`)).status, 200);
  assert.equal((await a("/api/my-events")).data.events.length, 1);

  // another account cannot open it; anonymous neither
  const { a: other } = await newAdmin();
  assert.equal((await other(`/api/admin/${T}`)).status, 403);
  assert.equal((await client()(`/api/admin/${T}`)).status, 401);

  // logout then login again
  await a("/api/auth/logout", "POST");
  assert.equal((await a("/api/auth/me")).data.user, null);
  assert.equal((await a("/api/auth/login", "POST", { email, password: "secret1" })).status, 200);
  assert.equal((await a(`/api/admin/${T}`)).status, 200);
});

test("shared link: pick name, taken names locked, not-me, requests, address, draw", async () => {
  const { a } = await newAdmin();
  const ev = await a("/api/events", "POST", {
    name: "Тест Кеш", minPrice: "5 000", maxPrice: "7000", participants: ["Әсел", "Дәурен", "Мадина", "Нұрлан"],
  });
  const T = ev.data.adminToken;
  let v = (await a(`/api/admin/${T}`)).data;
  const J = v.event.joinCode;
  assert.ok(J && J.length === 7);
  const id = (n) => v.participants.find((p) => p.name === n).id;

  // Phone 1 picks Әсел
  const ph = {};
  ph.asel = client();
  let pub = (await ph.asel(`/api/e/${J}`)).data;
  assert.equal(pub.people.length, 4);
  assert.ok(pub.people.every((p) => !p.taken));
  const r1 = await ph.asel(`/api/e/${J}/pick`, "POST", { participantId: id("Әсел") });
  assert.equal(r1.status, 200);
  const aselCode = r1.data.code;
  // picking again from same phone returns the same name
  assert.equal((await ph.asel(`/api/e/${J}/pick`, "POST", { participantId: id("Мадина") })).data.code, aselCode);
  assert.equal((await ph.asel(`/api/e/${J}`)).data.myCode, aselCode);

  // A stranger cannot take Әсел
  const wrong = client();
  pub = (await wrong(`/api/e/${J}`)).data;
  assert.equal(pub.people.find((p) => p.name === "Әсел").taken, true);
  const t = await wrong(`/api/e/${J}/pick`, "POST", { participantId: id("Әсел") });
  assert.equal(t.status, 409);
  assert.equal(t.data.code, "TAKEN");

  // The stranger (really Нұрлан) mistakenly picks Дәурен, then says "not me"
  const dCode = (await wrong(`/api/e/${J}/pick`, "POST", { participantId: id("Дәурен") })).data.code;
  await wrong(`/api/join/${dCode}/wishes`, "PUT", { wishes: ["x", "y", "z"] });
  const rel = await wrong(`/api/join/${dCode}/release`, "POST");
  assert.equal(rel.status, 200);
  assert.equal(rel.data.joinCode, J);
  v = (await a(`/api/admin/${T}`)).data;
  assert.equal(v.participants.find((p) => p.name === "Дәурен").status, "invited");
  ph.nurlan = wrong;
  const nCode = (await wrong(`/api/e/${J}/pick`, "POST", { participantId: id("Нұрлан") })).data.code;

  // Someone (an impostor) takes Мадина; real Мадина reports it
  const impostor = client();
  const mCode = (await impostor(`/api/e/${J}/pick`, "POST", { participantId: id("Мадина") })).data.code;
  await impostor(`/api/join/${mCode}/wishes`, "PUT", { wishes: ["fake1", "fake2", "fake3"] });
  ph.madina = client();
  assert.equal((await ph.madina(`/api/e/${J}/request`, "POST", { kind: "taken", participantId: id("Мадина"), name: "Мадина", contact: "+7 700" })).status, 200);
  // and a missing person
  assert.equal((await client()(`/api/e/${J}/request`, "POST", { kind: "missing", name: "Бекзат" })).status, 200);
  v = (await a(`/api/admin/${T}`)).data;
  assert.equal(v.requests.length, 2);
  const takenReq = v.requests.find((r) => r.kind === "taken");
  assert.equal(takenReq.participantId, id("Мадина"));

  // Admin frees Мадина (wiping impostor data) and adds Бекзат
  assert.equal((await a(`/api/admin/${T}/participants/${id("Мадина")}/device`, "DELETE", { clear: true })).status, 200);
  await a(`/api/admin/${T}/requests/${takenReq.id}`, "DELETE");
  assert.equal((await impostor(`/api/join/${mCode}`)).data.accepted, false);
  const madinaCode = (await ph.madina(`/api/e/${J}/pick`, "POST", { participantId: id("Мадина") })).data.code;
  assert.equal(madinaCode, mCode);
  assert.deepEqual((await ph.madina(`/api/join/${madinaCode}`)).data.wishes, []);
  const missReq = v.requests.find((r) => r.kind === "missing");
  assert.equal((await a(`/api/admin/${T}/participants`, "POST", { name: "Бекзат" })).status, 200);
  await a(`/api/admin/${T}/requests/${missReq.id}`, "DELETE");
  v = (await a(`/api/admin/${T}`)).data;
  assert.equal(v.requests.length, 0);
  ph.bekzat = client();
  const bCode = (await ph.bekzat(`/api/e/${J}/pick`, "POST", { participantId: id("Бекзат") })).data.code;

  // Дәурен via personal link (old flow still works)
  ph.dauren = client();
  assert.equal((await ph.dauren(`/api/join/${dCode}/accept`, "POST")).status, 200);

  const codes = { Әсел: [ph.asel, aselCode], Дәурен: [ph.dauren, dCode], Мадина: [ph.madina, madinaCode], Нұрлан: [ph.nurlan, nCode], Бекзат: [ph.bekzat, bCode] };
  for (const [n, [c, code]] of Object.entries(codes)) {
    assert.equal((await c(`/api/join/${code}/wishes`, "PUT", { wishes: [`${n}1`, `${n}2`, `${n}3`] })).status, 200);
    assert.equal((await c(`/api/join/${code}/profile`, "PUT", { postalCode: "050000", city: "Алматы", address: `${n} көшесі 1`, phone: "+7 701 000 00 00" })).status, 200);
  }
  // Бекзат: "any gift is fine" instead of three wishes
  assert.equal((await ph.bekzat(`/api/join/${bCode}/wishes`, "PUT", { wishes: [] })).status, 400);
  assert.equal((await ph.bekzat(`/api/join/${bCode}/wishes`, "PUT", { wishes: [], anyGift: true })).status, 200);
  assert.equal((await ph.bekzat(`/api/join/${bCode}`)).data.anyGift, true);
  // profile requires the bound device
  assert.equal((await client()(`/api/join/${aselCode}/profile`, "PUT", { city: "x" })).status, 403);

  assert.equal((await a(`/api/admin/${T}/draw`, "POST", {})).status, 200);
  v = (await a(`/api/admin/${T}`)).data;
  const s = JSON.stringify(v);
  assert.ok(!s.includes("target") && !s.includes("көшесі"), "admin sees no pairs or addresses");

  const seen = new Set();
  for (const [n, [c, code]] of Object.entries(codes)) {
    const me = (await c(`/api/join/${code}`)).data;
    assert.ok(me.target);
    assert.notEqual(me.target.name, n);
    assert.equal(me.target.profile.address, `${me.target.name} көшесі 1`);
    assert.equal(me.target.profile.city, "Алматы");
    assert.equal(me.target.anyGift, me.target.name === "Бекзат", "the giver sees 'any gift'");
    seen.add(me.target.name);
  }
  assert.equal(seen.size, 5);

  // after the draw "not me" is blocked, redraw still needs the typed name
  assert.equal((await ph.asel(`/api/join/${aselCode}/release`, "POST")).status, 409);
  assert.equal((await a(`/api/admin/${T}/draw`, "POST", {})).status, 409);
  assert.equal((await a(`/api/admin/${T}/draw`, "POST", { confirm: " тест кеш " })).status, 200);
  assert.equal((await a(`/api/admin/${T}/participants/${id("Бекзат")}`, "DELETE", {})).status, 409);
});

test("ayaz ata: performer profile, booking, slot lock, accept, cancel", async () => {
  assert.equal((await client()("/api/ayaz/me")).status, 401);
  const { a } = await newAdmin();
  assert.equal((await a("/api/ayaz/me")).data.performer, null);
  // validation: needs at least one package and a phone
  assert.equal((await a("/api/ayaz/me", "PUT", { name: "Ерлан", city: "Тараз", phone: "8 701 000 00 00", packages: [], dates: ["2026-12-31"] })).status, 400);
  assert.equal((await a("/api/ayaz/me", "PUT", { name: "Ерлан", city: "Тараз", phone: "123", packages: [{ tier: "basic", price: "15 000", items: "15 мин" }], dates: ["2026-12-31"] })).status, 400);
  const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  const save = await a("/api/ayaz/me", "PUT", {
    name: "Ерлан", role: "ayaz", city: "Тараз", phone: "8 701 000 00 00", photo: tinyPng,
    packages: [{ tier: "basic", price: "15 000", items: "15 мин" }, { tier: "premium", price: 40000, items: "45 мин, шоу", minutes: 45, features: ["gifts", "snow", "hack"] }, { tier: "pro", price: 0, items: "x" }],
    dates: ["2026-12-31", "2026-12-30", "bad"], timeFrom: "18:00", timeTo: "00:00",
  });
  assert.equal(save.status, 200);
  const me = (await a("/api/ayaz/me")).data.performer;
  assert.deepEqual(me.packages.map((p) => p.tier), ["basic", "premium"]);
  assert.equal(me.packages[0].price, 15000);
  assert.deepEqual(me.packages[1].features, ["gifts", "snow"]);
  assert.equal(me.packages[1].minutes, 45);
  assert.deepEqual(me.dates, ["2026-12-30", "2026-12-31"]);
  assert.equal(me.hasPhoto, true);

  const list = (await client()("/api/ayaz?city=Тараз")).data;
  assert.ok(list.performers.some((p) => p.id === me.id));
  const photo = await fetch(`${BASE}/api/ayaz/${me.id}/photo`);
  assert.equal(photo.headers.get("content-type"), "image/png");

  const detail = (await client()(`/api/ayaz/${me.id}`)).data;
  assert.equal(detail.slots[0], "18:00");
  assert.equal(detail.slots.at(-1), "23:30");
  assert.equal(detail.slots.length, 12);

  const order = { tier: "premium", day: "2026-12-31", slot: "20:00", name: "Айгүл", phone: `+7 777 ${String(Math.random()).slice(2, 9)}`, address: "Абай 1, 5 пәтер" };
  assert.equal((await client()(`/api/ayaz/${me.id}/book`, "POST", { ...order, slot: "17:00" })).status, 400);
  assert.equal((await client()(`/api/ayaz/${me.id}/book`, "POST", { ...order, tier: "pro" })).status, 400);
  const b1 = await client()(`/api/ayaz/${me.id}/book`, "POST", order);
  assert.equal(b1.status, 200);
  const dup = await client()(`/api/ayaz/${me.id}/book`, "POST", { ...order, phone: "+7 777 999 22 33" });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.code, "SLOT_TAKEN");
  assert.ok((await client()(`/api/ayaz/${me.id}`)).data.taken.includes("2026-12-31 20:00"));

  const view = (await client()(`/api/ayaz/booking/${b1.data.token}`)).data;
  assert.equal(view.status, "new");
  assert.equal(view.price, 40000);
  assert.equal(view.items, "45 мин, шоу");
  assert.deepEqual(view.pkg.features, ["gifts", "snow"]);

  // performer sees and accepts it; another account cannot touch it
  const bk = (await a("/api/ayaz/me")).data.bookings;
  assert.equal(bk.length, 1);
  assert.equal(bk[0].address, order.address);
  const { a: other } = await newAdmin();
  assert.equal((await other(`/api/ayaz/me/bookings/${bk[0].id}`, "POST", { status: "accepted" })).status, 404);
  assert.equal((await a(`/api/ayaz/me/bookings/${bk[0].id}`, "POST", { status: "accepted" })).status, 200);
  assert.equal((await client()(`/api/ayaz/booking/${b1.data.token}`)).data.status, "accepted");

  // customer cancels, slot frees up
  assert.equal((await client()(`/api/ayaz/booking/${b1.data.token}`, "DELETE")).status, 200);
  assert.ok(!(await client()(`/api/ayaz/${me.id}`)).data.taken.includes("2026-12-31 20:00"));
  assert.equal((await client()(`/api/ayaz/${me.id}/book`, "POST", order)).status, 200);

  // hidden profile disappears from the list
  assert.equal((await a("/api/ayaz/me", "PUT", { ...me, active: false, photo: undefined })).status, 200);
  assert.equal((await client()(`/api/ayaz/${me.id}`)).status, 404);
});
