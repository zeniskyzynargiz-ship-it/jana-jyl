import type { PoolClient } from "pg";
import { notify } from "./notify";

type C = Pick<PoolClient, "query">;

/**
 * Trust points:
 *  +10 for each honest transfer (receiver confirmed),
 *  +5 for each Жомарт Санта where everyone transferred,
 *  +20 for organizing a Жомарт Санта where everyone transferred,
 *  −50 for each ban.
 * Stars come from points; each new star (first time) gives one free entry.
 */
export const STAR_POINTS = [10, 30, 60, 100, 150];
export const CREATE_STARS = 3;

export const starsFromPoints = (p: number) => STAR_POINTS.filter((n) => p >= n).length;

const POINTS_SQL = `
  (SELECT count(*)::int FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id WHERE m.user_id = $1 AND p.confirmed_at IS NOT NULL) AS ok,
  (SELECT count(*)::int FROM jm_members m JOIN jm_events e ON e.id = m.event_id WHERE m.user_id = $1 AND m.status = 'approved' AND e.completed) AS full,
  (SELECT count(*)::int FROM jm_events e WHERE e.owner_id = $1 AND e.completed) AS organized,
  (SELECT count(*)::int FROM jm_bans b WHERE b.user_id = $1) AS bans`;

export const pointsOf = (r: { ok: number; full: number; organized: number; bans: number }) =>
  Math.max(0, r.ok * 10 + r.full * 5 + r.organized * 20 - r.bans * 50);

export async function trustOf(c: C, userId: string) {
  const r = (await c.query(`SELECT ${POINTS_SQL}`, [userId])).rows[0];
  const points = pointsOf(r);
  const stars = starsFromPoints(points);
  return { ok: r.ok as number, full: r.full as number, organized: r.organized as number, bans: r.bans as number, points, stars, next: STAR_POINTS[stars] ?? null };
}

/** Stars for many users at once (organizer's request list, the feed). */
export async function starsOfMany(c: C, userIds: string[]) {
  const out: Record<string, number> = {};
  for (const id of new Set(userIds)) out[id] = (await trustOf(c, id)).stars;
  return out;
}

/** After points grow: a new star level (first time reached) gives one free Жомарт Санта entry. */
export async function rewardTrust(c: C, userId: string) {
  const t = await trustOf(c, userId);
  const r = await c.query(
    "UPDATE users SET trust_rewarded = $2, santa_credits = santa_credits + ($2 - trust_rewarded) WHERE id = $1 AND trust_rewarded < $2 RETURNING id",
    [userId, t.stars]
  );
  if (r.rowCount) await notify(c, [userId], "trust_up", null, "★".repeat(t.stars));
}
