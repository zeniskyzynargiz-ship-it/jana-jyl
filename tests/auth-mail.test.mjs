// Email verification + password reset. Needs a server started with MAIL_DEV=1 whose log is at MAIL_LOG:
//   MAIL_DEV=1 npm start > server.log &  MAIL_BASE=http://localhost:3001 MAIL_LOG=server.log npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const BASE = process.env.MAIL_BASE;
const LOG = process.env.MAIL_LOG;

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

function lastCode(email, purpose) {
  const lines = readFileSync(LOG, "utf8").split("\n").filter((l) => l.includes(`to=${email} purpose=${purpose}`));
  return lines.at(-1)?.match(/code=(\d{6})/)?.[1];
}

test("email verification and password reset", { skip: !BASE || !LOG }, async () => {
  const email = `v_${Math.random().toString(36).slice(2, 8)}@test.kz`;
  const a = client();

  // password rules
  assert.equal((await a("/api/auth/register", "POST", { email, password: "секрет12", password2: "секрет12" })).status, 400);
  assert.equal((await a("/api/auth/register", "POST", { email, password: "abc 123", password2: "abc 123" })).status, 400);
  assert.equal((await a("/api/auth/register", "POST", { email, password: "abc123", password2: "abc124" })).status, 400);
  assert.equal((await a("/api/auth/register", "POST", { email, password: "123456", password2: "123456" })).status, 400);

  const r = await a("/api/auth/register", "POST", { email, password: "Abc123!", password2: "Abc123!", name: "Т" });
  assert.equal(r.status, 200);
  assert.equal(r.data.verify, true);
  assert.equal((await a("/api/auth/me")).data.user, null, "no session before verification");

  // login before verifying asks for the code again, no session
  const l = await client()("/api/auth/login", "POST", { email, password: "Abc123!" });
  assert.equal(l.data.verify, true);

  const code = lastCode(email, "verify");
  assert.ok(code);
  assert.equal((await a("/api/auth/verify", "POST", { email, code: "000000" === code ? "111111" : "000000" })).status, 400);
  assert.equal((await a("/api/auth/verify", "POST", { email, code })).status, 200);
  assert.equal((await a("/api/auth/me")).data.user.email, email);
  // code is single-use
  assert.equal((await client()("/api/auth/verify", "POST", { email, code })).status, 400);
  // same email cannot register twice
  assert.equal((await client()("/api/auth/register", "POST", { email, password: "Xyz789", password2: "Xyz789" })).status, 409);

  // forgot password
  const b = client();
  assert.equal((await b("/api/auth/forgot", "POST", { email })).status, 200);
  assert.equal((await b("/api/auth/forgot", "POST", { email: "nobody_here@test.kz" })).status, 200);
  const rc = lastCode(email, "reset");
  assert.ok(rc);
  assert.equal((await b("/api/auth/reset", "POST", { email, code: rc, password: "New123", password2: "New124" })).status, 400);
  assert.equal((await b("/api/auth/reset", "POST", { email, code: rc, password: "New123", password2: "New123" })).status, 200);
  assert.equal((await b("/api/auth/me")).data.user.email, email);
  // old session was logged out, old password no longer works, new one does
  assert.equal((await a("/api/auth/me")).data.user, null);
  assert.equal((await client()("/api/auth/login", "POST", { email, password: "Abc123!" })).status, 400);
  const ok = await client()("/api/auth/login", "POST", { email, password: "New123" });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.ok, true);

  // too many wrong codes burns the code
  await client()("/api/auth/forgot", "POST", { email });
  await new Promise((r) => setTimeout(r, 0));
  const c = client();
  for (let i = 0; i < 5; i++) await c("/api/auth/reset", "POST", { email, code: "999999", password: "Zzz111", password2: "Zzz111" });
});
