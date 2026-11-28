// End-to-end flow against a running server: BASE=http://localhost:3000 node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE || "http://localhost:3000";

function client() {
  let cookie = "";
  return async (path, method = "GET", body) => {
    const r = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const sc = r.headers.get("set-cookie");
    if (sc) cookie = sc.split(";")[0];
    return { status: r.status, data: await r.json() };
  };
}

test("full secret santa flow", async () => {
  const admin = client();
  const ev = await admin("/api/events", "POST", {
    name: "Тест Кеш", minPrice: "5 000", maxPrice: "7000", participants: ["Әсел", "Дәурен", "Мадина", "Нұрлан"],
  });
  assert.equal(ev.status, 200);
  const T = ev.data.adminToken;
  let v = (await admin(`/api/admin/${T}`)).data;
  assert.equal(v.participants.length, 4);
  assert.equal(v.event.minPrice, 5000);
  assert.ok(v.participants.every((p) => p.status === "invited"));

  // each participant on own device
  const phones = {};
  for (const p of v.participants) {
    const ph = client();
    phones[p.name] = { ph, code: p.code };
    const before = await ph(`/api/join/${p.code.toLowerCase()}`);
    assert.equal(before.data.accepted, false);
    assert.equal((await ph(`/api/join/${p.code}/wishes`, "PUT", { wishes: ["a", "b", "c"] })).status, 403);
    assert.equal((await ph(`/api/join/${p.code}/accept`, "POST")).status, 200);
  }
  v = (await admin(`/api/admin/${T}`)).data;
  assert.ok(v.participants.every((p) => p.status === "accepted"));

  // another device cannot open an accepted link
  const stranger = client();
  const s = await stranger(`/api/join/${phones["Әсел"].code}`);
  assert.equal(s.status, 403);
  assert.equal(s.data.code, "OTHER_DEVICE");

  // too few wishes rejected
  assert.equal((await phones["Әсел"].ph(`/api/join/${phones["Әсел"].code}/wishes`, "PUT", { wishes: ["x"] })).status, 400);

  // draw blocked until everyone ready
  for (const [n, { ph, code }] of Object.entries(phones).slice(0, 3))
    assert.equal((await ph(`/api/join/${code}/wishes`, "PUT", { wishes: [`${n}1`, `${n}2`, `${n}3`, `${n}4`, `${n}5`] })).status, 200);
  assert.equal((await admin(`/api/admin/${T}/draw`, "POST", {})).status, 400);
  const last = Object.entries(phones)[3][1];
  await last.ph(`/api/join/${last.code}/wishes`, "PUT", { wishes: ["Нұрлан1", "Нұрлан2", "Нұрлан3"] });

  assert.equal((await admin(`/api/admin/${T}/draw`, "POST", {})).status, 200);
  v = (await admin(`/api/admin/${T}`)).data;
  assert.equal(v.event.status, "drawn");
  // admin response must not leak assignments
  assert.ok(!JSON.stringify(v).includes("target") && !JSON.stringify(v).includes("receiver"));

  // each sees a target, never self, all targets distinct
  const targets = new Set();
  for (const [n, { ph, code }] of Object.entries(phones)) {
    const me = (await ph(`/api/join/${code}`)).data;
    assert.ok(me.target, "has target");
    assert.notEqual(me.target.name, n);
    assert.ok(me.target.wishes.length >= 3);
    targets.add(me.target.name);
    await ph(`/api/join/${code}/viewed`, "POST");
  }
  assert.equal(targets.size, 4);
  v = (await admin(`/api/admin/${T}`)).data;
  assert.ok(v.participants.every((p) => p.viewed));

  // redraw / remove / add need typed event name
  assert.equal((await admin(`/api/admin/${T}/draw`, "POST", {})).status, 409);
  assert.equal((await admin(`/api/admin/${T}/draw`, "POST", { confirm: "қате" })).status, 409);
  const victim = v.participants[0];
  assert.equal((await admin(`/api/admin/${T}/participants/${victim.id}`, "DELETE", {})).status, 409);
  assert.equal((await admin(`/api/admin/${T}/participants`, "POST", { name: "Жаңа" })).status, 409);
  assert.equal((await admin(`/api/admin/${T}/participants/${victim.id}`, "DELETE", { confirm: "  тест кеш " })).status, 200);
  v = (await admin(`/api/admin/${T}`)).data;
  assert.equal(v.event.status, "collecting");
  assert.equal(v.participants.length, 3);
  const remaining = Object.values(phones).find((x) => x.code === v.participants[0].code);
  assert.equal((await remaining.ph(`/api/join/${remaining.code}`)).data.target, null);
  assert.equal((await phones[victim.name].ph(`/api/join/${victim.code}`)).status, 404);

  // redraw works with 3
  assert.equal((await admin(`/api/admin/${T}/draw`, "POST", {})).status, 200);

  // device reset lets a new phone in
  const p0 = v.participants[0];
  assert.equal((await admin(`/api/admin/${T}/participants/${p0.id}/device`, "DELETE")).status, 200);
  const newPhone = client();
  assert.equal((await newPhone(`/api/join/${p0.code}/accept`, "POST")).status, 200);
  const nv = (await newPhone(`/api/join/${p0.code}`)).data;
  assert.ok(nv.target && nv.ready);

  // unknown admin token
  assert.equal((await client()(`/api/admin/nope`)).status, 404);
});
