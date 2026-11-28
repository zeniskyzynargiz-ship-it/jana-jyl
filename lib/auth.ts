import { cookies } from "next/headers";
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { query } from "./db";
import { AppError } from "./santa";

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

export async function register(input: { email: unknown; password: unknown; name: unknown }) {
  const email = normEmail(input.email);
  const pw = String(input.password ?? "");
  if (pw.length < 6) throw new AppError(400, "Құпиясөз кемінде 6 таңба болуы керек");
  const name = String(input.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || null;
  const existing = await query<{ id: string; password_hash: string | null }>(
    "SELECT id::text AS id, password_hash FROM users WHERE email = $1",
    [email]
  );
  if (existing[0]?.password_hash)
    throw new AppError(409, "Бұл поштамен аккаунт бар. «Кіру» бөлімін таңдаңыз.");
  if (existing[0])
    // Signed up with Google before: password can only be added after Google login.
    throw new AppError(409, "Бұл пошта Google арқылы тіркелген. «Google арқылы кіру» батырмасын басыңыз.");
  const hash = await hashPassword(pw);
  const id = (
    await query<{ id: string }>(
      "INSERT INTO users (email, name, password_hash) VALUES ($1,$2,$3) RETURNING id::text AS id",
      [email, name, hash]
    )
  )[0].id;
  await startSession(id);
  return { ok: true };
}

export async function login(input: { email: unknown; password: unknown }) {
  const email = normEmail(input.email);
  const rows = await query<{ id: string; password_hash: string | null }>(
    "SELECT id::text AS id, password_hash FROM users WHERE email = $1",
    [email]
  );
  const u = rows[0];
  if (u && !u.password_hash)
    throw new AppError(400, "Бұл аккаунт Google арқылы ашылған. «Google арқылы кіру» басыңыз.");
  if (!u || !(await verifyPassword(String(input.password ?? ""), u.password_hash)))
    throw new AppError(400, "Пошта немесе құпиясөз қате");
  await startSession(u.id);
  return { ok: true };
}

/** Find or create a user from a verified Google profile. */
export async function googleUser(p: { sub: string; email: string; name?: string }) {
  const email = p.email.toLowerCase();
  const bySub = await query<{ id: string }>("SELECT id::text AS id FROM users WHERE google_sub = $1", [p.sub]);
  if (bySub[0]) return bySub[0].id;
  const byEmail = await query<{ id: string }>("SELECT id::text AS id FROM users WHERE email = $1", [email]);
  if (byEmail[0]) {
    await query("UPDATE users SET google_sub = $2, name = COALESCE(name, $3) WHERE id = $1", [
      byEmail[0].id,
      p.sub,
      p.name ?? null,
    ]);
    return byEmail[0].id;
  }
  return (
    await query<{ id: string }>(
      "INSERT INTO users (email, name, google_sub) VALUES ($1,$2,$3) RETURNING id::text AS id",
      [email, p.name ?? null, p.sub]
    )
  )[0].id;
}

export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
