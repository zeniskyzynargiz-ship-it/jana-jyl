import { cookies } from "next/headers";
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { query } from "./db";
import { AppError } from "./santa";
import { mailEnabled, sendCodeMail } from "./mail";
import { randomInt } from "crypto";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const SESSION_COOKIE = "jjp_session";
const SESSION_DAYS = 90;

export type User = { id: string; email: string; name: string | null };

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return ["scrypt", salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [algo, s, k] = stored.split("$");
  if (algo !== "scrypt" || !s || !k) return false;
  const key = await scrypt(pw, Buffer.from(s, "base64"), 64);
  const want = Buffer.from(k, "base64");
  return want.length === key.length && timingSafeEqual(want, key);
}

export function normEmail(raw: unknown) {
  const e = String(raw ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) || e.length > 200)
    throw new AppError(400, "Электрондық поштаны дұрыс жазыңыз");
  return e;
}

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))`,
    [sha(token), userId, SESSION_DAYS]
  );
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await query<User>(
    `SELECT u.id::text AS id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha(token)]
  );
  return rows[0] ?? null;
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new AppError(401, "Алдымен аккаунтқа кіріңіз", "LOGIN_REQUIRED");
  return u;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query("DELETE FROM sessions WHERE token_hash = $1", [sha(token)]);
  jar.delete(SESSION_COOKIE);
}

/** Latin letters, digits and symbols only (no Cyrillic, no spaces), at least one Latin letter. */
export function checkPassword(pw: string, pw2?: unknown) {
  if (pw.length < 6) throw new AppError(400, "Құпиясөз кемінде 6 таңба болуы керек");
  if (pw.length > 100 || !/^[\x21-\x7E]+$/.test(pw) || !/[A-Za-z]/.test(pw))
    throw new AppError(400, "Құпиясөзде тек латын әріптері, сандар және белгілер болуы керек");
  if (pw2 !== undefined && pw !== pw2) throw new AppError(400, "Құпиясөздер сәйкес келмейді");
}

const CODE_MINUTES = 15;

async function issueCode(email: string, purpose: "verify" | "reset", lang: "kk" | "ru") {
  const recent = await query(
    "SELECT 1 FROM auth_codes WHERE email = $1 AND purpose = $2 AND created_at > now() - interval '45 seconds'",
    [email, purpose]
  );
  if (recent.length) return; // a fresh code was just sent
  const code = String(randomInt(100000, 1000000));
  await query(
    `INSERT INTO auth_codes (email, purpose, code_hash, expires_at) VALUES ($1,$2,$3, now() + make_interval(mins => $4))
     ON CONFLICT (email, purpose) DO UPDATE SET code_hash = EXCLUDED.code_hash, attempts = 0, expires_at = EXCLUDED.expires_at, created_at = now()`,
    [email, purpose, sha(email + ":" + code), CODE_MINUTES]
  );
  try {
    await sendCodeMail(email, code, purpose, lang);
  } catch (e) {
    console.error("mail failed", e);
    throw new AppError(502, "Поштаға хат жіберу мүмкін болмады. Поштаны тексеріп, сәлден соң қайталаңыз.");
  }
}

async function useCode(email: string, purpose: "verify" | "reset", raw: unknown) {
  const code = String(raw ?? "").replace(/\D/g, "");
  const rows = await query<{ code_hash: string; attempts: number; expired: boolean }>(
    "SELECT code_hash, attempts, expires_at < now() AS expired FROM auth_codes WHERE email = $1 AND purpose = $2",
    [email, purpose]
  );
  const r = rows[0];
  if (!r || r.expired || r.attempts >= 5) throw new AppError(400, "Код ескірген. Жаңа код сұратыңыз.", "CODE_EXPIRED");
  if (r.code_hash !== sha(email + ":" + code)) {
    await query("UPDATE auth_codes SET attempts = attempts + 1 WHERE email = $1 AND purpose = $2", [email, purpose]);
    throw new AppError(400, "Код қате");
  }
  await query("DELETE FROM auth_codes WHERE email = $1 AND purpose = $2", [email, purpose]);
}

type Lang = "kk" | "ru";

export async function register(input: { email: unknown; password: unknown; password2?: unknown; name: unknown }, lang: Lang = "kk") {
  const email = normEmail(input.email);
  const pw = String(input.password ?? "");
  checkPassword(pw, input.password2);
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || null;
  const existing = await query<{ id: string; password_hash: string | null; verified: boolean }>(
    "SELECT id::text AS id, password_hash, email_verified_at IS NOT NULL AS verified FROM users WHERE email = $1",
    [email]
  );
  const u = existing[0];
  if (u && u.verified && u.password_hash)
    throw new AppError(409, "Бұл поштамен аккаунт бар. «Кіру» бөлімін таңдаңыз.");
  if (u && u.verified)
    throw new AppError(409, "Бұл пошта Google арқылы тіркелген. «Google арқылы кіру» батырмасын басыңыз.");
  const hash = await hashPassword(pw);
  const verifyByMail = mailEnabled();
  let id: string;
  if (u) {
    // Unverified earlier attempt: start over with the new password.
    id = u.id;
    await query("UPDATE users SET password_hash = $2, name = $3 WHERE id = $1", [id, hash, name]);
  } else {
    id = (await query<{ id: string }>(
      "INSERT INTO users (email, name, password_hash, email_verified_at) VALUES ($1,$2,$3,$4) RETURNING id::text AS id",
      [email, name, hash, verifyByMail ? null : new Date()]
    ))[0].id;
  }
  if (verifyByMail) {
    await issueCode(email, "verify", lang);
    return { verify: true, email };
  }
  await startSession(id);
  return { ok: true };
}

export async function login(input: { email: unknown; password: unknown }, lang: Lang = "kk") {
  const email = normEmail(input.email);
  const rows = await query<{ id: string; password_hash: string | null; verified: boolean }>(
    "SELECT id::text AS id, password_hash, email_verified_at IS NOT NULL AS verified FROM users WHERE email = $1",
    [email]
  );
  const u = rows[0];
  if (u && !u.password_hash)
    throw new AppError(400, "Бұл аккаунт Google арқылы ашылған. «Google арқылы кіру» басыңыз.");
  if (!u || !(await verifyPassword(String(input.password ?? ""), u.password_hash)))
    throw new AppError(400, "Пошта немесе құпиясөз қате");
  if (!u.verified && mailEnabled()) {
    await issueCode(email, "verify", lang);
    return { verify: true, email };
  }
  await startSession(u.id);
  return { ok: true };
}

export async function verifyEmail(input: { email: unknown; code: unknown }) {
  const email = normEmail(input.email);
  await useCode(email, "verify", input.code);
  const r = await query<{ id: string }>(
    "UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE email = $1 RETURNING id::text AS id",
    [email]
  );
  if (!r[0]) throw new AppError(400, "Код қате");
  await startSession(r[0].id);
  return { ok: true };
}

export async function resendVerify(input: { email: unknown }, lang: Lang = "kk") {
  const email = normEmail(input.email);
  const r = await query("SELECT 1 FROM users WHERE email = $1 AND email_verified_at IS NULL", [email]);
  if (r.length && mailEnabled()) await issueCode(email, "verify", lang);
  return { ok: true };
}

/** Always answers ok, so nobody can probe which emails are registered. */
export async function forgotPassword(input: { email: unknown }, lang: Lang = "kk") {
  const email = normEmail(input.email);
  if (!mailEnabled()) throw new AppError(503, "Пошта қызметі әлі қосылмаған. Сайт иесіне хабарласыңыз.");
  const r = await query("SELECT 1 FROM users WHERE email = $1", [email]);
  if (r.length) await issueCode(email, "reset", lang);
  return { ok: true };
}

export async function resetPassword(input: { email: unknown; code: unknown; password: unknown; password2?: unknown }) {
  const email = normEmail(input.email);
  const pw = String(input.password ?? "");
  checkPassword(pw, input.password2);
  await useCode(email, "reset", input.code);
  const r = await query<{ id: string }>(
    "UPDATE users SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now()) WHERE email = $1 RETURNING id::text AS id",
    [email, await hashPassword(pw)]
  );
  if (!r[0]) throw new AppError(400, "Код қате");
  await query("DELETE FROM sessions WHERE user_id = $1", [r[0].id]); // log out other devices
  await startSession(r[0].id);
  return { ok: true };
}

/** Find or create a user from a verified Google profile. */
export async function googleUser(p: { sub: string; email: string; name?: string }) {
  const email = p.email.toLowerCase();
  const bySub = await query<{ id: string }>("SELECT id::text AS id FROM users WHERE google_sub = $1", [p.sub]);
  if (bySub[0]) return bySub[0].id;
  const byEmail = await query<{ id: string }>("SELECT id::text AS id FROM users WHERE email = $1", [email]);
  if (byEmail[0]) {
    await query("UPDATE users SET google_sub = $2, name = COALESCE(name, $3), password_hash = CASE WHEN email_verified_at IS NULL THEN NULL ELSE password_hash END, email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1", [
      byEmail[0].id,
      p.sub,
      p.name ?? null,
    ]);
    return byEmail[0].id;
  }
  return (
    await query<{ id: string }>(
      "INSERT INTO users (email, name, google_sub, email_verified_at) VALUES ($1,$2,$3, now()) RETURNING id::text AS id",
      [email, p.name ?? null, p.sub]
    )
  )[0].id;
}

export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
