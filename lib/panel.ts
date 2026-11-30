import { query } from "./db";
import { AppError } from "./santa";
import { requireUser, type User } from "./auth";

/** Site admins are listed by email in the ADMIN_EMAILS env var (comma separated). */
export function isSiteAdmin(u: Pick<User, "email"> | null) {
  if (!u) return false;
  const list = (process.env.ADMIN_EMAILS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.includes(u.email.toLowerCase());
}

export async function requireAdmin() {
  const u = await requireUser();
  if (!isSiteAdmin(u)) throw new AppError(403, "Бұл бет тек сайт әкімшісіне арналған", "NOT_ADMIN");
  return u;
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
