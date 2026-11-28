import type { PoolClient } from "pg";
import { notify } from "./notify";

type C = Pick<PoolClient, "query">;

/** Honest transfers needed for each star. A ban takes 2 stars away. */
export const STAR_STEPS = [1, 3, 6, 10, 15];
export const POINTS_PER_TRANSFER = 10;
export const POINTS_PER_BAN = -30;

export function starsFrom(ok: number, bans: number) {
  const earned = STAR_STEPS.filter((n) => ok >= n).length;
  return Math.max(0, earned - 2 * bans);
}

export async function trustOf(c: C, userId: string) {
  const r = (
    await c.query(
      `SELECT (SELECT count(*)::int FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id WHERE m.user_id = $1 AND p.confirmed_at IS NOT NULL) AS ok,
              (SELECT count(*)::int FROM jm_bans b WHERE b.user_id = $1) AS bans`,
      [userId]
    )
  ).rows[0];
  const stars = starsFrom(r.ok, r.bans);
  const next = STAR_STEPS.find((n) => r.ok < n) ?? null;
  return { ok: r.ok as number, bans: r.bans as number, stars, points: Math.max(0, r.ok * POINTS_PER_TRANSFER + r.bans * POINTS_PER_BAN), next };
}

/** After an honest transfer: a new star level (first time reached) gives one free Жомарт Санта entry. */
export async function rewardTrust(c: C, userId: string) {
  const t = await trustOf(c, userId);
  const r = await c.query(
    "UPDATE users SET trust_rewarded = $2, jm_credits = jm_credits + 1 WHERE id = $1 AND trust_rewarded < $2 RETURNING id",
    [userId, t.stars]
  );
  if (r.rowCount) await notify(c, [userId], "trust_up", null, "★".repeat(t.stars));
}
