import { randomInt } from "crypto";
import type { PoolClient } from "pg";
import { query, tx } from "./db";
import { AppError } from "./santa";
import { ORDER_HOURS, productByKey } from "./plans";
import { notify } from "./notify";
import { trustOf } from "./trust";
import { pool } from "./db";

type C = Pick<PoolClient, "query">;

export async function planOf(c: C | null, userId: string) {
  const q = c ? (s: string, p: unknown[]) => c.query(s, p).then((r) => r.rows) : query;
  const u = (await q("SELECT jm_credits, santa_credits, jm_open_credits, unlimited_until, games_paid FROM users WHERE id = $1", [userId]))[0];
  const free = (await q("SELECT 1 FROM jm_members WHERE user_id = $1 AND paid_with = 'free' LIMIT 1", [userId]))[0];
  const tariff = (await q("SELECT 1 FROM orders WHERE user_id = $1 AND product = 'jomart' AND status = 'paid' LIMIT 1", [userId]))[0];
  const unlimited = u?.unlimited_until && new Date(u.unlimited_until) > new Date() ? u.unlimited_until : null;
  return {
    credits: u?.jm_credits ?? 0,
    santaCredits: u?.santa_credits ?? 0,
    jomartCredits: u?.jm_open_credits ?? 0,
    unlimitedUntil: unlimited as Date | null,
    games: !!u?.games_paid || !!unlimited,
    freeUsed: !!free,
    jomartTariff: !!tariff,
  };
}

/** Uses one paid opening (Құпия Санта or Жомарт Санта): unlimited plan first, then a bought credit. Site admins pass free. */
export async function chargeOpen(c: C, userId: string, kind: "santa" | "jomart", admin = false): Promise<void> {
  if (admin) return;
  const p = await planOf(c, userId);
  if (p.unlimitedUntil) return;
  const col = kind === "santa" ? "santa_credits" : "jm_open_credits";
  const r = await c.query(`UPDATE users SET ${col} = ${col} - 1 WHERE id = $1 AND ${col} > 0 RETURNING id`, [userId]);
  if (r.rowCount) return;
  if (kind === "santa") throw new AppError(402, "Құпия Санта ашу үшін тариф керек: 490 ₸ (ішінде ойындар да бар).", "NEED_PLAN");
  throw new AppError(402, "Жомарт Санта ашу үшін 990 ₸ не 2490 ₸ тарифі керек.", "NEED_PLAN");
}

/** What pays for joining a Жомарт Санта: the one free entry, then the 990/2490 tariff (or an old entry credit). */
export async function chargeJoin(c: C, userId: string): Promise<string> {
  const p = await planOf(c, userId);
  if (p.unlimitedUntil) return "unlimited";
  if (!p.freeUsed) return "free";
  const r = await c.query("UPDATE users SET jm_credits = jm_credits - 1 WHERE id = $1 AND jm_credits > 0 RETURNING id", [userId]);
  if (r.rowCount) return "credit";
  if (p.jomartTariff) return "tariff";
  throw new AppError(402, "Тегін қатысу қолданылды. Келесі қатысу үшін 990 ₸ не 2490 ₸ тарифі керек.", "NEED_PLAN");
}

/** Gives back what a membership used when it ends before the draw (left, rejected, cancelled). */
export async function refundJoins(c: C, where: string, params: unknown[]) {
  const rows = (await c.query(`SELECT id, user_id, paid_with FROM jm_members WHERE ${where} AND paid_with IS NOT NULL`, params)).rows;
  for (const m of rows) {
    if (m.paid_with === "credit") await c.query("UPDATE users SET jm_credits = jm_credits + 1 WHERE id = $1", [m.user_id]);
    await c.query("UPDATE jm_members SET paid_with = NULL WHERE id = $1", [m.id]);
  }
}

// ---------- orders ----------

export async function createOrder(userId: string, productKey: unknown) {
  const p = productByKey(productKey);
  if (!p || p.hidden) throw new AppError(400, "Тариф табылмады");
  const recent = await query("SELECT 1 FROM orders WHERE user_id = $1 AND created_at > now() - interval '1 hour'", [userId]);
  if (recent.length >= 10) throw new AppError(429, "Тапсырыс тым көп. Сәлден соң қайталаңыз.");
  // One open order per product: reuse it instead of piling up codes.
  const open = (await query("SELECT * FROM orders WHERE user_id = $1 AND product = $2 AND status = 'pending' AND expires_at > now()", [userId, p.key]))[0];
  if (open) return orderOut(open);
  for (let i = 0; i < 8; i++) {
    const code = String(randomInt(100000, 1000000));
    try {
      const r = await query(
        `INSERT INTO orders (user_id, product, amount, code, expires_at) VALUES ($1,$2,$3,$4, now() + make_interval(hours => $5)) RETURNING *`,
        [userId, p.key, p.amount, code, ORDER_HOURS]
      );
      return orderOut(r[0]);
    } catch (e: any) {
      if (e?.code !== "23505") throw e;
      // a stale pending code may hold the number: expire old ones and retry
      await query("UPDATE orders SET status = 'cancelled' WHERE status = 'pending' AND expires_at < now()");
    }
  }
  throw new AppError(500, "Код жасау мүмкін болмады, қайталап көріңіз");
}

const orderOut = (o: any) => ({
  id: String(o.id), product: o.product, amount: o.amount, code: o.code,
  status: o.status === "pending" && new Date(o.expires_at) < new Date() ? "expired" : o.status,
  expiresAt: o.expires_at, paidAt: o.paid_at, createdAt: o.created_at,
});

export async function myBilling(userId: string) {
  const orders = await query("SELECT * FROM orders WHERE user_id = $1 ORDER BY id DESC LIMIT 10", [userId]);
  return { plan: await planOf(null, userId), trust: await trustOf(pool(), userId), orders: orders.map(orderOut) };
}

export async function cancelOrder(userId: string, id: string) {
  await query("UPDATE orders SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'pending'", [id, userId]);
  return { ok: true };
}

/** Admin types a code: who ordered what, before activating. */
export async function findOrder(rawCode: unknown) {
  const code = String(rawCode ?? "").replace(/\D/g, "");
  if (code.length !== 6) throw new AppError(400, "6 санды кодты жазыңыз");
  const o = (await query(
    `SELECT o.*, u.email, u.name FROM orders o JOIN users u ON u.id = o.user_id WHERE o.code = $1 ORDER BY (o.status = 'pending') DESC, o.id DESC LIMIT 1`, [code]))[0];
  if (!o) throw new AppError(404, "Мұндай күтудегі код жоқ");
  return { ...orderOut(o), email: o.email, name: o.name };
}

/** Admin confirms payment by the 6-digit code; the tariff is applied at once. */
export async function activateOrder(rawCode: unknown) {
  const code = String(rawCode ?? "").replace(/\D/g, "");
  if (code.length !== 6) throw new AppError(400, "6 санды кодты жазыңыз");
  return tx(async (c) => {
    const o = (await c.query("SELECT * FROM orders WHERE code = $1 AND status = 'pending' FOR UPDATE", [code])).rows[0];
    if (!o) throw new AppError(404, "Мұндай күтудегі код жоқ");
    if (new Date(o.expires_at) < new Date()) throw new AppError(400, "Кодтың мерзімі өтіп кеткен. Клиент жаңа код алуы керек.");
    const p = productByKey(o.product)!;
    if (p.joins) await c.query("UPDATE users SET jm_credits = jm_credits + $2 WHERE id = $1", [o.user_id, p.joins]);
    if (p.santaOpens) await c.query("UPDATE users SET santa_credits = santa_credits + $2 WHERE id = $1", [o.user_id, p.santaOpens]);
    if (p.jomartOpens) await c.query("UPDATE users SET jm_open_credits = jm_open_credits + $2 WHERE id = $1", [o.user_id, p.jomartOpens]);
    if (p.unlimitedDays)
      await c.query(
        "UPDATE users SET unlimited_until = GREATEST(COALESCE(unlimited_until, now()), now()) + make_interval(days => $2) WHERE id = $1",
        [o.user_id, p.unlimitedDays]
      );
    if (p.games) await c.query("UPDATE users SET games_paid = true WHERE id = $1", [o.user_id]);
    await c.query("UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1", [o.id]);
    await notify(c, [o.user_id], "order_paid", null, null);
    const u = (await c.query("SELECT email, name FROM users WHERE id = $1", [o.user_id])).rows[0];
    return { ok: true, product: o.product, amount: o.amount, email: u?.email, name: u?.name };
  });
}
