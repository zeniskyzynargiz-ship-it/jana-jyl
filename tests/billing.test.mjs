// Tariffs and WhatsApp orders. Needs a server started with ADMIN_EMAILS=<ADMIN> and DATABASE_URL for the expiry check:
//   ADMIN_EMAILS=boss@test.kz npm start &  BASE=http://localhost:3000 ADMIN=boss@test.kz DATABASE_URL=... npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

const BASE = process.env.BASE || "http://localhost:3000";
const ADMIN = process.env.ADMIN;
const DB = process.env.DATABASE_URL;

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

test("tariffs: order code, admin activation, expiry, admin-only panel", { skip: !ADMIN || !DB }, async () => {
  const db = new pg.Client({ connectionString: DB });
  await db.connect();
  try {
    const boss = client();
    const reg = await boss("/api/auth/register", "POST", { email: ADMIN, password: "secret1", password2: "secret1", name: "Әкімші" });
    if (reg.status !== 200) assert.equal((await boss("/api/auth/login", "POST", { email: ADMIN, password: "secret1" })).status, 200);
    assert.equal((await boss("/api/auth/me")).data.admin, true);

    const u = client();
    assert.equal((await u("/api/billing")).status, 401);
    await u("/api/auth/register", "POST", { email: `b_${Math.random().toString(36).slice(2, 8)}@test.kz`, password: "secret1", password2: "secret1", name: "Клиент" });
    const start = (await u("/api/billing")).data.plan;
    assert.deepEqual([start.credits, start.freeUsed, start.games, start.unlimitedUntil], [0, false, false, null]);
    assert.equal((await u("/api/auth/me")).data.admin, false);
    assert.equal((await u("/api/panel")).status, 403);
    assert.equal((await u("/api/panel/activate", "POST", { code: "123456" })).status, 403);

    assert.equal((await u("/api/billing", "POST", { product: "nope" })).status, 400);
    const o = (await u("/api/billing", "POST", { product: "join3" })).data;
    assert.match(o.code, /^\d{6}$/);
    assert.equal(o.amount, 700);
    assert.equal((await u("/api/billing", "POST", { product: "join3" })).data.code, o.code, "same open order is reused");

    const panel = (await boss("/api/panel")).data;
    assert.ok(panel.pending.some((p) => p.code === o.code));
    assert.ok(panel.stats.users >= 2);

    assert.equal((await boss("/api/panel/activate", "POST", { code: "12345" })).status, 400);
    const act = await boss("/api/panel/activate", "POST", { code: o.code });
    assert.equal(act.status, 200);
    assert.equal(act.data.product, "join3");
    assert.equal((await boss("/api/panel/activate", "POST", { code: o.code })).status, 404, "a code works once");
    assert.equal((await u("/api/billing")).data.plan.credits, 3);

    const big = (await u("/api/billing", "POST", { product: "unlimited" })).data;
    assert.equal(big.amount, 2490);
    assert.equal((await boss("/api/panel/activate", "POST", { code: big.code })).status, 200);
    const after = (await u("/api/billing")).data.plan;
    assert.ok(new Date(after.unlimitedUntil) > new Date(Date.now() + 300 * 86400_000));
    assert.equal(after.games, true);

    // codes expire after 4 hours
    const g = (await u("/api/billing", "POST", { product: "games" })).data;
    assert.equal(g.amount, 990);
    await db.query("UPDATE orders SET expires_at = now() - interval '1 minute' WHERE id = $1", [g.id]);
    assert.equal((await boss("/api/panel/activate", "POST", { code: g.code })).status, 400);
    assert.equal((await u("/api/billing")).data.orders.find((x) => x.id === g.id).status, "expired");
  } finally {
    await db.end();
  }
});
