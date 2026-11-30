import { createHash, createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { query } from "./db";
import { AppError } from "./santa";
import { currentUser, type User } from "./auth";

// A separate admin login (no account needed): ADMIN_LOGIN + ADMIN_PASSWORD env vars, set only in Vercel.
const ADMIN_COOKIE = "jjp_admin";
const ADMIN_DAYS = 7;
// stray spaces or quotes pasted into Vercel are ignored
const envVal = (k: string) => (process.env[k] || "").trim().replace(/^["']|["']$/g, "");
export const adminLoginEnabled = () => !!(envVal("ADMIN_LOGIN") && envVal("ADMIN_PASSWORD"));
const adminKey = () => createHash("sha256").update(`jjp-admin:${envVal("ADMIN_LOGIN")}:${envVal("ADMIN_PASSWORD")}`).digest();
const sign = (exp: string) => createHmac("sha256", adminKey()).update(exp).digest("base64url");
const same = (a: string, b: string) => {
  const x = createHash("sha256").update(a).digest(), y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y) && a === b;
};

async function hasAdminCookie() {
  if (!adminLoginEnabled()) return false;
  const v = (await cookies()).get(ADMIN_COOKIE)?.value ?? "";
  const [exp, sig] = v.split(".");
  return !!exp && !!sig && +exp > Date.now() && same(sig, sign(exp));
}

const fails = new Map<string, { n: number; at: number }>();
export async function adminLogin(b: any, ip: string) {
  if (!adminLoginEnabled()) throw new AppError(400, "Админ логині әлі қосылмаған", "ADMIN_LOGIN_OFF");
  const f = fails.get(ip);
  if (f && f.n >= 5 && Date.now() - f.at < 15 * 60_000) throw new AppError(429, "Тым көп қате әрекет. 15 минуттан кейін қайталаңыз.");
  const ok = same(String(b?.login ?? "").trim().toLowerCase(), envVal("ADMIN_LOGIN").toLowerCase()) && same(String(b?.password ?? "").trim(), envVal("ADMIN_PASSWORD"));
  if (!ok) {
    fails.set(ip, { n: (f && Date.now() - f.at < 15 * 60_000 ? f.n : 0) + 1, at: Date.now() });
    await new Promise((r) => setTimeout(r, 800));
    throw new AppError(400, "Логин не құпиясөз қате");
  }
  fails.delete(ip);
  const exp = String(Date.now() + ADMIN_DAYS * 86400_000);
  (await cookies()).set(ADMIN_COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: ADMIN_DAYS * 86400,
  });
  return { ok: true };
}
export async function adminLogout() {
  (await cookies()).delete(ADMIN_COOKIE);
  return { ok: true };
}

/** Site admins are listed by email in the ADMIN_EMAILS env var (comma separated). */
export function isSiteAdmin(u: Pick<User, "email"> | null) {
  if (!u) return false;
  const list = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(u.email.toLowerCase());
}

/** Site admin by account email, or by the separate admin login. */
export async function isAdminRequest() {
  return isSiteAdmin(await currentUser()) || (await hasAdminCookie());
}
export async function requireAdmin() {
  if (!(await isAdminRequest())) throw new AppError(403, "Бұл бет тек сайт әкімшісіне арналған", "NOT_ADMIN");
}

export async function panelData(search: string) {
  const [stats] = await query(`
    SELECT
      (SELECT count(*)::int FROM users) AS users,
      (SELECT count(*)::int FROM users WHERE created_at > now() - interval '1 day') AS users_day,
      (SELECT count(*)::int FROM users WHERE created_at > now() - interval '7 days') AS users_week,
      (SELECT count(DISTINCT user_id)::int FROM sessions WHERE created_at > now() - interval '7 days') AS active_week,
      (SELECT count(*)::int FROM events) AS santas,
      (SELECT count(*)::int FROM participants) AS santa_people,
      (SELECT count(*)::int FROM jm_events) AS jomarts,
      (SELECT count(*)::int FROM jm_events WHERE status IN ('open', 'drawn')) AS jomarts_live,
      (SELECT count(*)::int FROM jm_members WHERE status = 'approved') AS jomart_people,
      (SELECT count(*)::int FROM jm_pairs WHERE confirmed_at IS NOT NULL) AS transfers_ok,
      (SELECT count(*)::int FROM jm_bans WHERE until > now()) AS bans,
      (SELECT count(*)::int FROM performers WHERE active) AS performers,
      (SELECT count(*)::int FROM bookings WHERE status <> 'cancelled') AS bookings,
      (SELECT count(*)::int FROM orders WHERE status = 'paid') AS paid_orders,
      (SELECT coalesce(sum(amount), 0)::int FROM orders WHERE status = 'paid') AS revenue,
      (SELECT count(*)::int FROM orders WHERE status = 'pending' AND expires_at > now()) AS pending_orders
  `);
  const pending = await query(`
    SELECT o.id::text AS id, o.code, o.product, o.amount, o.expires_at AS "expiresAt", o.created_at AS "createdAt", u.email, u.name
      FROM orders o JOIN users u ON u.id = o.user_id
     WHERE o.status = 'pending' AND o.expires_at > now() ORDER BY o.id DESC LIMIT 50`);
  const paid = await query(`
    SELECT o.id::text AS id, o.code, o.product, o.amount, o.paid_at AS "paidAt", u.email, u.name
      FROM orders o JOIN users u ON u.id = o.user_id WHERE o.status = 'paid' ORDER BY o.paid_at DESC LIMIT 20`);
  const like = `%${search.toLowerCase()}%`;
  const users = await query(
    `SELECT u.id::text AS id, u.email, u.name, u.created_at AS "createdAt", u.jm_credits AS credits, u.santa_credits AS "santaCredits", u.jm_open_credits AS "jomartCredits",
            u.unlimited_until AS "unlimitedUntil", u.games_paid AS games,
            (SELECT count(*)::int FROM events e WHERE e.owner_id = u.id) AS santas,
            (SELECT count(*)::int FROM jm_members m WHERE m.user_id = u.id AND m.status = 'approved') AS jomarts,
            (SELECT count(*)::int FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id WHERE m.user_id = u.id AND p.confirmed_at IS NOT NULL) AS sent_ok,
            EXISTS (SELECT 1 FROM jm_bans b WHERE b.user_id = u.id AND b.until > now()) AS banned
       FROM users u
      WHERE $1 = '%%' OR lower(u.email) LIKE $1 OR lower(coalesce(u.name, '')) LIKE $1
      ORDER BY u.id DESC LIMIT 50`,
    [like]
  );
  const active = await query(`
    SELECT u.email, u.name, count(*)::int AS n
      FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id JOIN users u ON u.id = m.user_id
     WHERE p.confirmed_at IS NOT NULL GROUP BY u.id ORDER BY n DESC LIMIT 10`);
  const bans = await query(`
    SELECT b.id::text AS id, b.reason, b.until, b.created_at AS "createdAt", u.email, u.name,
           (SELECT m.name || coalesce(' @' || m.threads, '') FROM jm_members m WHERE m.event_id = b.event_id AND m.user_id = b.user_id LIMIT 1) AS member,
           e.title AS event, e.code AS "eventCode"
      FROM jm_bans b LEFT JOIN users u ON u.id = b.user_id LEFT JOIN jm_events e ON e.id = b.event_id
     WHERE b.until > now() ORDER BY b.id DESC LIMIT 50`);
  return { stats, pending, paid, users, active, bans };
}

export async function unban(id: string) {
  await query("UPDATE jm_bans SET until = now() WHERE id = $1", [id]);
  return { ok: true };
}
