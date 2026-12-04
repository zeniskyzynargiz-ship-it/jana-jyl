import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "crypto";
import type { PoolClient } from "pg";
import { pool, query, tx } from "./db";
import { AppError } from "./santa";
import { inviteCode } from "./codes";
import { drawCycle } from "./draw";
import { chargeJoin, chargeOpen, planOf, refundJoins } from "./billing";
import { notify } from "./notify";
import { CREATE_STARS, rewardTrust, starsOfMany, trustOf } from "./trust";

/**
 * Жомарт Санта: an open Secret Santa where members send each other money to a bank card.
 * The site never moves money. It approves members, draws pairs, shows each giver one card,
 * tracks "sent" / "received", and blocks people who did not send by the deadline.
 */

export const BAN_DAYS = 90;
export const MIN_AMOUNT = 1000;
export const MAX_AMOUNT = 1_000_000;
export const MAX_RATIO = 10;
export const MAX_JOIN_DAYS = 3;
export const MAX_PAY_DAYS = 2;
const MIN_MEMBERS = 3;
type C = Pick<PoolClient, "query">;

// ---------- card crypto ----------

function key() {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL || process.env.DATABASE_POSTGRES_URL || "";
  return createHash("sha256").update(process.env.CARD_KEY || `jjp-card:${dbUrl}`).digest();
}
export function encryptCard(digits: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(digits, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
export function decryptCard(enc: string | null) {
  if (!enc) return null;
  try {
    const b = Buffer.from(enc, "base64");
    const d = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
const cardHash = (digits: string) => createHmac("sha256", key()).update(`card:${digits}`).digest("hex");

export function luhn(digits: string) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

/** Kazakhstan mobile number to 11 digits starting with 7, or null. */
export function normPhone(raw: unknown) {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("8")) d = "7" + d.slice(1);
  if (d.length === 10) d = "7" + d;
  return /^7\d{10}$/.test(d) ? d : null;
}
const maskPhone = (d: string) => `+${d[0]} ${d.slice(1, 4)} *** ${d.slice(7, 9)} ${d.slice(9)}`;
const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const cleanThreads = (s: unknown) => clean(s, 40).replace(/^@+/, "").replace(/^https?:\/\/(www\.)?threads\.(net|com)\/@?/i, "").replace(/[^A-Za-z0-9._]/g, "").slice(0, 30);

// ---------- types ----------

type Ev = {
  id: string; code: string; owner_id: string; title: string; about: string | null; min_amount: number; max_amount: number;
  max_people: number; join_until: Date; pay_until: Date; listed: boolean; status: string; drawn_at: Date | null; entry_fee?: number; entry_whatsapp?: string | null;
};
type Mem = {
  id: string; event_id: string; user_id: string; name: string; threads: string | null; phone: string; card_enc: string | null;
  card_hash: string; card_last4: string; device: string | null; status: string;
};
type Pair = {
  id: string; giver_id: string; receiver_id: string; amount: number | null; receipt: string | null; sent_at: Date | null;
  confirmed_at: Date | null; disputed_at: Date | null; resolved: string | null;
};

// ---------- bans ----------

async function banUntil(c: C, k: { userId?: string | null; phone?: string | null; cardHash?: string | null; device?: string | null }) {
  const r = await c.query(
    `SELECT max(until) AS until FROM jm_bans WHERE until > now() AND (
       ($1::bigint IS NOT NULL AND user_id = $1) OR ($2::text IS NOT NULL AND phone = $2) OR
       ($3::text IS NOT NULL AND card_hash = $3) OR ($4::text IS NOT NULL AND device = $4))`,
    [k.userId ?? null, k.phone ?? null, k.cardHash ?? null, k.device ?? null]
  );
  return (r.rows[0]?.until as Date | null) ?? null;
}

async function banMember(c: C, m: Mem, eventId: string, reason: string) {
  await c.query(
    `INSERT INTO jm_bans (user_id, phone, card_hash, device, event_id, reason, until)
     VALUES ($1,$2,$3,$4,$5,$6, now() + make_interval(days => $7))`,
    [m.user_id, m.phone, m.card_hash, m.device, eventId, reason, BAN_DAYS]
  );
  const ev = (await c.query("SELECT code, title FROM jm_events WHERE id = $1", [eventId])).rows[0];
  await notify(c, [m.user_id], "jm_banned", ev?.code ?? null, ev?.title ?? null);
}

// ---------- lifecycle ----------

async function runDraw(c: C, ev: Ev) {
  const ms = (await c.query("SELECT id FROM jm_members WHERE event_id = $1 AND status = 'approved' ORDER BY id", [ev.id])).rows;
  if (ms.length < MIN_MEMBERS) {
    await c.query("UPDATE jm_events SET status = 'cancelled' WHERE id = $1", [ev.id]);
    await notifyMembers(c, ev, "jm_cancelled", "status IN ('pending', 'approved')");
    await refundJoins(c, "event_id = $1 AND status IN ('pending', 'approved')", [ev.id]);
    await c.query("UPDATE jm_members SET card_enc = NULL WHERE event_id = $1", [ev.id]);
    ev.status = "cancelled";
    return;
  }
  for (const { giver, receiver } of drawCycle(ms.map((m: { id: string }) => String(m.id))))
    await c.query("INSERT INTO jm_pairs (event_id, giver_id, receiver_id) VALUES ($1,$2,$3)", [ev.id, giver, receiver]);
  // Pending requests that were never approved are closed, and get their entry back.
  await refundJoins(c, "event_id = $1 AND status = 'pending'", [ev.id]);
  await c.query("UPDATE jm_members SET status = 'rejected', card_enc = NULL WHERE event_id = $1 AND status = 'pending'", [ev.id]);
  await c.query("UPDATE jm_events SET status = 'drawn', drawn_at = now() WHERE id = $1", [ev.id]);
  ev.status = "drawn";
  await notifyMembers(c, ev, "jm_drawn", "status = 'approved'");
}

async function notifyMembers(c: C, ev: Ev, kind: string, where: string) {
  const ids = (await c.query(`SELECT user_id FROM jm_members WHERE event_id = $1 AND ${where}`, [ev.id])).rows.map((r: any) => r.user_id);
  await notify(c, ids, kind, ev.code, ev.title);
}

async function pairUsers(c: C, p: Pair) {
  const r = (await c.query("SELECT g.user_id AS giver, r.user_id AS receiver FROM jm_members g, jm_members r WHERE g.id = $1 AND r.id = $2", [p.giver_id, p.receiver_id])).rows[0];
  return { giver: String(r.giver), receiver: String(r.receiver) };
}

async function closeEvent(c: C, ev: Ev) {
  const unpaid = (
    await c.query(
      `SELECT m.* FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id
        WHERE p.event_id = $1 AND p.sent_at IS NULL AND p.resolved IS NULL`,
      [ev.id]
    )
  ).rows as Mem[];
  for (const m of unpaid) await banMember(c, m, ev.id, "not_sent");
  await c.query("UPDATE jm_pairs SET resolved = 'unpaid' WHERE event_id = $1 AND sent_at IS NULL AND resolved IS NULL", [ev.id]);
  await c.query("UPDATE jm_members SET card_enc = NULL WHERE event_id = $1", [ev.id]);
  await c.query("UPDATE jm_events SET status = 'closed', closed_at = now() WHERE id = $1", [ev.id]);
  ev.status = "closed";
  await notifyMembers(c, ev, "jm_done", "status = 'approved'");
  await checkComplete(c, ev);
}

/** Everyone confirmed: close at once (no need to wait for the deadline), mark it complete, give points. */
async function checkComplete(c: C, ev: Ev) {
  if (ev.status !== "drawn" && ev.status !== "closed") return;
  const r = (await c.query("SELECT count(*)::int AS n, count(confirmed_at)::int AS ok FROM jm_pairs WHERE event_id = $1", [ev.id])).rows[0];
  if (!r.n || r.ok < r.n) return;
  if (ev.status === "drawn") return closeEvent(c, ev);
  const done = await c.query("UPDATE jm_events SET completed = true WHERE id = $1 AND NOT completed RETURNING id", [ev.id]);
  if (!done.rowCount) return;
  const ids = (await c.query("SELECT user_id FROM jm_members WHERE event_id = $1 AND status = 'approved'", [ev.id])).rows.map((x: any) => String(x.user_id));
  for (const id of new Set([...ids, ev.owner_id])) await rewardTrust(c, id);
}

/** Moves the event along by the clock: draw at join_until, penalties at pay_until. No cron needed. */
async function tick(c: C, ev: Ev) {
  const now = Date.now();
  if (ev.status === "open" && now >= new Date(ev.join_until).getTime()) await runDraw(c, ev);
  if (ev.status === "drawn" && now >= new Date(ev.pay_until).getTime()) await closeEvent(c, ev);
}

function due(ev: Ev) {
  const now = Date.now();
  return (ev.status === "open" && now >= new Date(ev.join_until).getTime()) || (ev.status === "drawn" && now >= new Date(ev.pay_until).getTime());
}

/** Loads the event by code, ticking it under a row lock when its deadline has passed. */
async function load(c: C, code: string, lock = false): Promise<Ev> {
  const norm = String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const r = await c.query(`SELECT * FROM jm_events WHERE code = $1 ${lock ? "FOR UPDATE" : ""}`, [norm]);
  const ev = r.rows[0] as Ev | undefined;
  if (!ev) throw new AppError(404, "Жомарт Санта табылмады. Сілтемені тексеріңіз.");
  ev.id = String(ev.id); ev.owner_id = String(ev.owner_id);
  if (!lock && due(ev)) return load(c, norm, true);
  await tick(c, ev);
  return ev;
}

// ---------- create & list ----------

function parseAmount(v: unknown) {
  return Math.round(Number(String(v ?? "").replace(/[^\d]/g, "")));
}

export async function createJomart(userId: string, b: any, isAdmin = false) {
  if (!isAdmin) {
    const t = await trustOf(pool(), userId);
    if (t.stars < CREATE_STARS)
      throw new AppError(403, `Жомарт Санта ашу үшін кемінде ${CREATE_STARS} жұлдыз керек. Басқа Санталарға қатысып, жұлдыз жинаңыз.`, "NEED_STARS");
  }
  const title = clean(b?.title, 80);
  if (!title) throw new AppError(400, "Атауын жазыңыз");
  const min = parseAmount(b?.minAmount);
  const max = parseAmount(b?.maxAmount);
  if (!(min >= MIN_AMOUNT)) throw new AppError(400, "Ең аз сома 1 000 ₸-ден кем болмауы керек");
  if (!(max <= MAX_AMOUNT)) throw new AppError(400, "Ең көп сома 1 000 000 ₸-ден аспауы керек");
  if (!(max >= min)) throw new AppError(400, "Ең аз сома ең көп сомадан аспауы керек");
  if (max > min * MAX_RATIO) throw new AppError(400, "Ең көп сома ең аз сомадан 10 еседен артық болмауы керек");
  const maxPeople = Math.round(Number(b?.maxPeople));
  if (!(maxPeople >= MIN_MEMBERS && maxPeople <= 1000)) throw new AppError(400, "Қатысушылар шегі 3-тен 1000-ға дейін болуы керек");
  const joinUntil = new Date(String(b?.joinUntil ?? ""));
  const payUntil = new Date(String(b?.payUntil ?? ""));
  const now = Date.now();
  if (isNaN(+joinUntil) || +joinUntil < now + 50 * 60_000 || +joinUntil > now + MAX_JOIN_DAYS * 86400_000 + 3600_000)
    throw new AppError(400, "Тіркелу ұзақтығы 1 сағаттан 3 күнге дейін болуы керек");
  if (isNaN(+payUntil) || +payUntil < +joinUntil + 3 * 3600_000 || +payUntil > +joinUntil + MAX_PAY_DAYS * 86400_000 + 3600_000)
    throw new AppError(400, "Аудару уақыты жеребеден кейін 3 сағаттан 2 күнге дейін болуы керек");
  const about = clean(b?.about, 600) || null;
  const listed = b?.listed !== false;
  // the organizer may charge their own entry fee, paid to them via WhatsApp (not through the site)
  const fee = b?.entryFee ? parseAmount(b.entryFee) : 0;
  if (!(fee >= 0 && fee <= 100_000)) throw new AppError(400, "Тіркелу ақысы 0-ден 100 000 ₸-ге дейін болуы керек");
  let wa: string | null = null;
  if (fee > 0) {
    wa = normPhone(b?.entryWhatsapp);
    if (!wa) throw new AppError(400, "Тіркелу ақысы үшін WhatsApp нөміріңізді жазыңыз");
  }
  return tx(async (c) => {
    await chargeOpen(c, userId, "jomart", isAdmin);
    for (let i = 0; i < 5; i++) {
      const code = inviteCode(7);
      const r = await c.query(
        `INSERT INTO jm_events (code, owner_id, title, about, min_amount, max_amount, max_people, join_until, pay_until, listed, entry_fee, entry_whatsapp)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT (code) DO NOTHING RETURNING id`,
        [code, userId, title, about, min, max, maxPeople, joinUntil, payUntil, listed, fee, wa]
      );
      if (r.rowCount) return { code };
    }
    throw new AppError(500, "Код жасау мүмкін болмады, қайталап көріңіз");
  });
}

export async function listJomart(userId: string | null) {
  const open = await query(
    `SELECT e.code, e.title, e.about, e.min_amount AS "minAmount", e.max_amount AS "maxAmount", e.max_people AS "maxPeople",
            e.join_until AS "joinUntil", e.pay_until AS "payUntil", e.created_at AS "createdAt", e.owner_id::text AS "ownerId", e.entry_fee AS "entryFee",
            coalesce(u.name, 'Санта') AS owner,
            (SELECT count(*)::int FROM jm_members m WHERE m.event_id = e.id AND m.status = 'approved') AS approved
       FROM jm_events e JOIN users u ON u.id = e.owner_id WHERE e.listed AND e.status = 'open' AND e.join_until > now()
      ORDER BY e.created_at DESC LIMIT 50`
  );
  const ownerStars = await starsOfMany(pool(), open.map((e: any) => e.ownerId));
  for (const e of open as any[]) { e.ownerStars = ownerStars[e.ownerId] ?? 0; delete e.ownerId; }
  const history = await query(
    `SELECT e.code, e.title, e.completed, e.closed_at AS "closedAt", e.min_amount AS "minAmount", e.max_amount AS "maxAmount",
            (SELECT count(*)::int FROM jm_pairs p WHERE p.event_id = e.id) AS pairs,
            (SELECT count(confirmed_at)::int FROM jm_pairs p WHERE p.event_id = e.id) AS confirmed
       FROM jm_events e WHERE e.listed AND e.status = 'closed' ORDER BY e.closed_at DESC NULLS LAST LIMIT 20`
  );
  const mine = userId
    ? await query(
        `SELECT e.code, e.title, e.status, e.join_until AS "joinUntil", e.pay_until AS "payUntil", e.owner_id = $1 AS owner
           FROM jm_events e WHERE e.owner_id = $1
             OR EXISTS (SELECT 1 FROM jm_members m WHERE m.event_id = e.id AND m.user_id = $1 AND m.status IN ('pending', 'approved'))
          ORDER BY e.created_at DESC LIMIT 30`,
        [userId]
      )
    : [];
  const trust = userId ? await trustOf(pool(), userId) : null;
  return { open, mine, history, trust, createStars: CREATE_STARS };
}

// ---------- view ----------

const fmtCard = (d: string | null) => (d ? d.replace(/(\d{4})(?=\d)/g, "$1 ") : null);

async function messages(c: C, pairId: string, asGiver: boolean) {
  const r = await c.query("SELECT id, from_giver, text, image IS NOT NULL AS has_image, created_at FROM jm_messages WHERE pair_id = $1 ORDER BY id LIMIT 200", [pairId]);
  return r.rows.map((m: any) => ({ id: String(m.id), mine: m.from_giver === asGiver, text: m.text, image: m.has_image, at: m.created_at }));
}

function pairState(p: Pair) {
  return {
    pairId: String(p.id), sentAt: p.sent_at, confirmedAt: p.confirmed_at, disputedAt: p.disputed_at,
    resolved: p.resolved, hasReceipt: !!p.receipt,
  };
}

export async function viewJomart(code: string, userId: string | null, device: string | null) {
  return tx(async (c) => {
    const ev = await load(c, code);
    const counts = (
      await c.query(
        `SELECT count(*) FILTER (WHERE status = 'approved')::int AS approved, count(*) FILTER (WHERE status = 'pending')::int AS pending
           FROM jm_members WHERE event_id = $1`,
        [ev.id]
      )
    ).rows[0];
    const isOwner = userId === ev.owner_id;
    const me = userId
      ? ((await c.query("SELECT * FROM jm_members WHERE event_id = $1 AND user_id = $2", [ev.id, userId])).rows[0] as Mem | undefined)
      : undefined;
    const banned = !me || me.status !== "approved" ? await banUntil(c, { userId, device }) : null;

    let give = null, get = null;
    if (me && me.status === "approved" && ev.status !== "open" && ev.status !== "cancelled") {
      const gp = (await c.query("SELECT * FROM jm_pairs WHERE event_id = $1 AND giver_id = $2", [ev.id, me.id])).rows[0] as Pair | undefined;
      if (gp) {
        const rcv = (await c.query("SELECT * FROM jm_members WHERE id = $1", [gp.receiver_id])).rows[0] as Mem;
        give = {
          ...pairState(gp),
          receiver: {
            name: rcv.name, threads: rcv.threads, last4: rcv.card_last4,
            card: ev.status === "drawn" && !gp.confirmed_at ? fmtCard(decryptCard(rcv.card_enc)) : null,
          },
          messages: await messages(c, gp.id, true),
        };
      }
      const rp = (await c.query("SELECT * FROM jm_pairs WHERE event_id = $1 AND receiver_id = $2", [ev.id, me.id])).rows[0] as Pair | undefined;
      if (rp) get = { ...pairState(rp), messages: await messages(c, rp.id, false) };
    }

    let stats = null, unpaid: string[] = [];
    if (ev.status === "drawn" || ev.status === "closed") {
      stats = (
        await c.query(
          `SELECT count(*)::int AS pairs, count(sent_at)::int AS sent, count(confirmed_at)::int AS confirmed,
                  count(disputed_at)::int AS disputed
             FROM jm_pairs WHERE event_id = $1`,
          [ev.id]
        )
      ).rows[0];
      if (ev.status === "closed")
        unpaid = (
          await c.query(
            `SELECT m.name, m.threads FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id
              WHERE p.event_id = $1 AND p.resolved = 'unpaid' ORDER BY m.name`,
            [ev.id]
          )
        ).rows.map((r: any) => (r.threads ? `${r.name} (@${r.threads})` : r.name));
    }

    let owner = null;
    if (isOwner) {
      const ms = (
        await c.query(
          `SELECT m.*, (SELECT count(*)::int FROM jm_pairs p JOIN jm_members x ON x.id = p.giver_id
                          WHERE x.user_id = m.user_id AND p.confirmed_at IS NOT NULL AND p.event_id <> m.event_id) AS done,
                  (SELECT count(*)::int FROM jm_bans b WHERE b.user_id = m.user_id) AS bans
             FROM jm_members m WHERE m.event_id = $1 AND m.status IN ('pending', 'approved') ORDER BY m.id`,
          [ev.id]
        )
      ).rows;
      const stars = await starsOfMany(c, ms.map((m: any) => String(m.user_id)));
      const row = (m: any) => ({ id: String(m.id), name: m.name, threads: m.threads, phone: maskPhone(m.phone), last4: m.card_last4, done: m.done, stars: stars[String(m.user_id)] ?? 0, bans: m.bans });
      const disputes = (
        await c.query(
          `SELECT p.*, g.name AS giver_name, g.threads AS giver_threads, r.name AS receiver_name, r.threads AS receiver_threads
             FROM jm_pairs p JOIN jm_members g ON g.id = p.giver_id JOIN jm_members r ON r.id = p.receiver_id
            WHERE p.event_id = $1 AND p.sent_at IS NOT NULL AND p.confirmed_at IS NULL AND p.resolved IS NULL
              AND (p.disputed_at IS NOT NULL OR $2::boolean)
            ORDER BY p.id`,
          [ev.id, ev.status === "closed"]
        )
      ).rows.map((p: any) => ({
        ...pairState(p), giver: p.giver_threads ? `${p.giver_name} (@${p.giver_threads})` : p.giver_name,
        receiver: p.receiver_threads ? `${p.receiver_name} (@${p.receiver_threads})` : p.receiver_name,
      }));
      const notSent =
        ev.status === "drawn"
          ? (
              await c.query(
                `SELECT m.name FROM jm_pairs p JOIN jm_members m ON m.id = p.giver_id
                  WHERE p.event_id = $1 AND p.sent_at IS NULL ORDER BY m.name`,
                [ev.id]
              )
            ).rows.map((r: any) => r.name)
          : [];
      owner = {
        pending: ms.filter((m: any) => m.status === "pending").map(row),
        approved: ms.filter((m: any) => m.status === "approved").map(row),
        disputes,
        notSent,
      };
    }

    const plan = userId ? await planOf(c, userId) : null;
    return {
      plan,
      event: {
        code: ev.code, title: ev.title, about: ev.about || "", minAmount: ev.min_amount, maxAmount: ev.max_amount,
        maxPeople: ev.max_people, joinUntil: ev.join_until, payUntil: ev.pay_until, status: ev.status, listed: ev.listed,
        approved: counts.approved, pending: counts.pending, isOwner,
        entryFee: ev.entry_fee ?? 0, entryWhatsapp: ev.entry_whatsapp ?? null,
      },
      me: me ? { status: me.status, name: me.name, threads: me.threads, last4: me.card_last4 } : null,
      banned,
      give,
      get,
      stats,
      unpaid,
      owner,
    };
  });
}

// ---------- member actions ----------

export async function joinJomart(code: string, userId: string, device: string, b: any) {
  return tx(async (c) => {
    const ev = await load(c, code, true);
    if (ev.status !== "open") throw new AppError(400, "Тіркелу жабылды");
    const name = clean(b?.name, 40);
    if (!name) throw new AppError(400, "Атыңызды жазыңыз");
    const threads = cleanThreads(b?.threads) || null;
    const phone = normPhone(b?.phone);
    if (!phone) throw new AppError(400, "Телефон нөмірін толық жазыңыз");
    const card = String(b?.card ?? "").replace(/\D/g, "");
    if (card.length !== 16 || !luhn(card)) throw new AppError(400, "Карта нөмірі қате. 16 санды тексеріп жазыңыз.");
    const hash = cardHash(card);
    const until = await banUntil(c, { userId, phone, cardHash: hash, device });
    if (until) throw new AppError(403, "Сіз ақша аудармағаныңыз үшін уақытша бұғатталғансыз", "BANNED");

    const prev = (await c.query("SELECT * FROM jm_members WHERE event_id = $1 AND user_id = $2", [ev.id, userId])).rows[0] as Mem | undefined;
    if (prev?.status === "rejected") throw new AppError(403, "Ұйымдастырушы сіздің өтінішіңізді қабылдамады");
    const dup = (
      await c.query(
        `SELECT 1 FROM jm_members WHERE event_id = $1 AND user_id <> $2 AND status IN ('pending', 'approved') AND (phone = $3 OR card_hash = $4)`,
        [ev.id, userId, phone, hash]
      )
    ).rows[0];
    if (dup) throw new AppError(409, "Бұл телефон не карта бұл Сантада тіркеліп қойған");

    const isOwner = ev.owner_id === userId;
    const approved = (await c.query("SELECT count(*)::int AS n FROM jm_members WHERE event_id = $1 AND status = 'approved'", [ev.id])).rows[0].n;
    if (isOwner && approved >= ev.max_people && prev?.status !== "approved") throw new AppError(400, "Орын қалмады");
    const status = prev?.status === "approved" || isOwner ? "approved" : "pending";
    const active = prev && (prev.status === "pending" || prev.status === "approved");
    // The first Жомарт Санта is free; after that joining needs the 990 or 2490 tariff. The organizer joins their own for free.
    const paidWith = active ? (prev as any).paid_with : isOwner ? null : await chargeJoin(c, userId);
    const vals = [ev.id, userId, name, threads, phone, encryptCard(card), hash, card.slice(-4), device, status, paidWith];
    if (prev)
      await c.query(
        `UPDATE jm_members SET name = $3, threads = $4, phone = $5, card_enc = $6, card_hash = $7, card_last4 = $8, device = $9, status = $10, paid_with = $11
          WHERE event_id = $1 AND user_id = $2`,
        vals
      );
    else
      await c.query(
        `INSERT INTO jm_members (event_id, user_id, name, threads, phone, card_enc, card_hash, card_last4, device, status, paid_with)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        vals
      );
    if (status === "pending" && !active) await notify(c, [ev.owner_id], "jm_request", ev.code, ev.title);
    return { ok: true, status };
  });
}

export async function leaveJomart(code: string, userId: string) {
  return tx(async (c) => {
    const ev = await load(c, code, true);
    if (ev.status !== "open") throw new AppError(400, "Жеребе тартылғаннан кейін шығуға болмайды");
    await refundJoins(c, "event_id = $1 AND user_id = $2 AND status IN ('pending', 'approved')", [ev.id, userId]);
    await c.query("UPDATE jm_members SET status = 'left', card_enc = NULL WHERE event_id = $1 AND user_id = $2 AND status IN ('pending', 'approved')", [ev.id, userId]);
    return { ok: true };
  });
}

async function myPair(c: C, ev: Ev, userId: string, side: "giver" | "receiver") {
  const r = await c.query(
    `SELECT p.* FROM jm_pairs p JOIN jm_members m ON m.id = p.${side}_id WHERE p.event_id = $1 AND m.user_id = $2`,
    [ev.id, userId]
  );
  const p = r.rows[0] as Pair | undefined;
  if (!p) throw new AppError(404, "Жұбыңыз табылмады");
  return p;
}

export async function markSent(code: string, userId: string, b: any) {
  return tx(async (c) => {
    const ev = await load(c, code, true);
    if (ev.status !== "drawn") throw new AppError(400, "Аудару мерзімі өтіп кетті");
    const p = await myPair(c, ev, userId, "giver");
    if (p.confirmed_at) throw new AppError(400, "Алушы ақшаны алғанын растап қойған");
    let receipt: string | null = p.receipt;
    if (typeof b?.receipt === "string" && b.receipt) {
      if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.receipt) || b.receipt.length > 600_000)
        throw new AppError(400, "Чек суреті тым үлкен не дұрыс емес");
      receipt = b.receipt;
    }
    await c.query("UPDATE jm_pairs SET receipt = $2, sent_at = now(), disputed_at = NULL WHERE id = $1", [p.id, receipt]);
    await notify(c, [(await pairUsers(c, p)).receiver], "jm_sent", ev.code, ev.title);
    return { ok: true };
  });
}

export async function markReceived(code: string, userId: string, b: any) {
  return tx(async (c) => {
    const ev = await load(c, code, true);
    if (ev.status !== "drawn" && ev.status !== "closed") throw new AppError(400, "Жеребе әлі тартылған жоқ");
    const p = await myPair(c, ev, userId, "receiver");
    if (!p.sent_at) throw new AppError(400, "Сантаңыз әлі аударғанын белгілеген жоқ");
    if (p.resolved === "unpaid") throw new AppError(400, "Бұл аударым бойынша шешім шығарылған");
    const who = await pairUsers(c, p);
    if (b?.ok === true) {
      if (p.confirmed_at) return { ok: true };
      await c.query("UPDATE jm_pairs SET confirmed_at = now(), disputed_at = NULL, resolved = COALESCE(resolved, 'paid') WHERE id = $1", [p.id]);
      await notify(c, [who.giver], "jm_confirmed", ev.code, ev.title);
      await rewardTrust(c, who.giver);
      await checkComplete(c, ev);
    } else if (b?.ok === false && !p.confirmed_at) {
      await c.query("UPDATE jm_pairs SET disputed_at = now() WHERE id = $1", [p.id]);
      await notify(c, [who.giver], "jm_disputed", ev.code, ev.title);
      await notify(c, [ev.owner_id], "jm_dispute_owner", ev.code, ev.title);
    } else throw new AppError(400, "Қате әрекет");
    return { ok: true };
  });
}

export async function sendMessage(code: string, userId: string, b: any) {
  return tx(async (c) => {
    const ev = await load(c, code);
    if (ev.status === "open" || ev.status === "cancelled") throw new AppError(400, "Жеребе әлі тартылған жоқ");
    const side = b?.side === "get" ? "receiver" : "giver";
    const p = await myPair(c, ev, userId, side);
    const text = String(b?.text ?? "").trim().slice(0, 500);
    let image: string | null = null;
    if (typeof b?.image === "string" && b.image) {
      if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.image) || b.image.length > 600_000)
        throw new AppError(400, "Чек суреті тым үлкен не дұрыс емес");
      image = b.image;
    }
    if (!text && !image) throw new AppError(400, "Хатты жазыңыз");
    const n = (await c.query("SELECT count(*)::int AS n FROM jm_messages WHERE pair_id = $1 AND created_at > now() - interval '1 hour'", [p.id])).rows[0].n;
    if (n >= 40) throw new AppError(429, "Хат тым көп. Сәлден соң жазыңыз.");
    await c.query("INSERT INTO jm_messages (pair_id, from_giver, text, image) VALUES ($1,$2,$3,$4)", [p.id, side === "giver", text, image]);
    const who = await pairUsers(c, p);
    await notify(c, [side === "giver" ? who.receiver : who.giver], "jm_message", ev.code, ev.title);
    return { ok: true };
  });
}

/** A picture sent in the pair chat: visible to the two people of that pair and to the organizer. */
export async function getMessageImage(code: string, userId: string, messageId: string) {
  const r = await query<{ image: string | null }>(
    `SELECT msg.image FROM jm_messages msg JOIN jm_pairs p ON p.id = msg.pair_id JOIN jm_events e ON e.id = p.event_id
       JOIN jm_members g ON g.id = p.giver_id JOIN jm_members r ON r.id = p.receiver_id
      WHERE msg.id = $1 AND e.code = $2 AND (e.owner_id = $3::bigint OR g.user_id = $3::bigint OR r.user_id = $3::bigint)`,
    [messageId, String(code).toUpperCase(), userId]
  );
  return r[0]?.image ?? null;
}

/** Receipt image: visible to the receiver of that transfer and to the organizer. */
export async function getReceipt(code: string, userId: string, pairId: string) {
  const ev = (await query<Ev>("SELECT * FROM jm_events WHERE code = $1", [String(code).toUpperCase()]))[0];
  if (!ev) return null;
  const r = await query<{ receipt: string | null }>(
    `SELECT p.receipt FROM jm_pairs p JOIN jm_members g ON g.id = p.giver_id JOIN jm_members r ON r.id = p.receiver_id
      WHERE p.id = $1 AND p.event_id = $2 AND ($3::bigint = $4::bigint OR r.user_id = $3::bigint OR g.user_id = $3::bigint)`,
    [pairId, ev.id, userId, String(ev.owner_id)]
  );
  return r[0]?.receipt ?? null;
}

// ---------- organizer actions ----------

async function ownerEvent(c: C, code: string, userId: string) {
  const ev = await load(c, code, true);
  if (ev.owner_id !== userId) throw new AppError(403, "Бұл әрекетті тек ұйымдастырушы жасай алады");
  return ev;
}

export async function moderate(code: string, userId: string, memberId: string, action: unknown) {
  return tx(async (c) => {
    const ev = await ownerEvent(c, code, userId);
    if (ev.status !== "open") throw new AppError(400, "Жеребе тартылғаннан кейін тізімді өзгертуге болмайды");
    const m = (await c.query("SELECT * FROM jm_members WHERE id = $1 AND event_id = $2", [memberId, ev.id])).rows[0] as Mem | undefined;
    if (!m) throw new AppError(404, "Қатысушы табылмады");
    if (action === "approve") {
      if (m.status !== "pending") return { ok: true };
      const n = (await c.query("SELECT count(*)::int AS n FROM jm_members WHERE event_id = $1 AND status = 'approved'", [ev.id])).rows[0].n;
      if (n >= ev.max_people) throw new AppError(400, "Орын қалмады. Шекті үлкейтіңіз не біреуін шығарыңыз.");
      if (await banUntil(c, { userId: m.user_id, phone: m.phone, cardHash: m.card_hash, device: m.device }))
        throw new AppError(400, "Бұл адам бұғатталған");
      await c.query("UPDATE jm_members SET status = 'approved' WHERE id = $1", [m.id]);
      await notify(c, [m.user_id], "jm_approved", ev.code, ev.title);
    } else if (action === "reject") {
      await refundJoins(c, "id = $1", [m.id]);
      await c.query("UPDATE jm_members SET status = 'rejected', card_enc = NULL WHERE id = $1", [m.id]);
      await notify(c, [m.user_id], "jm_rejected", ev.code, ev.title);
    } else throw new AppError(400, "Қате әрекет");
    return { ok: true };
  });
}

export async function updateJomart(code: string, userId: string, b: any) {
  return tx(async (c) => {
    const ev = await ownerEvent(c, code, userId);
    if (ev.status !== "open") throw new AppError(400, "Жеребе тартылғаннан кейін өзгертуге болмайды");
    if (b?.maxPeople !== undefined) {
      const n = Math.round(Number(b.maxPeople));
      if (!(n >= MIN_MEMBERS && n <= 1000)) throw new AppError(400, "Қатысушылар шегі 3-тен 1000-ға дейін болуы керек");
      await c.query("UPDATE jm_events SET max_people = $2 WHERE id = $1", [ev.id, n]);
    }
    if (typeof b?.listed === "boolean") await c.query("UPDATE jm_events SET listed = $2 WHERE id = $1", [ev.id, b.listed]);
    return { ok: true };
  });
}

export async function drawNow(code: string, userId: string) {
  return tx(async (c) => {
    const ev = await ownerEvent(c, code, userId);
    if (ev.status !== "open") throw new AppError(400, "Жеребе тартылып қойған");
    const n = (await c.query("SELECT count(*)::int AS n FROM jm_members WHERE event_id = $1 AND status = 'approved'", [ev.id])).rows[0].n;
    if (n < MIN_MEMBERS) throw new AppError(400, `Жеребе үшін кемінде ${MIN_MEMBERS} қабылданған қатысушы керек`);
    await runDraw(c, ev);
    return { ok: true };
  });
}

export async function cancelJomart(code: string, userId: string) {
  return tx(async (c) => {
    const ev = await ownerEvent(c, code, userId);
    if (ev.status !== "open") throw new AppError(400, "Жеребе тартылғаннан кейін тоқтатуға болмайды");
    await c.query("UPDATE jm_events SET status = 'cancelled' WHERE id = $1", [ev.id]);
    await notifyMembers(c, ev, "jm_cancelled", "status IN ('pending', 'approved') AND user_id <> " + Number(ev.owner_id));
    await refundJoins(c, "event_id = $1 AND status IN ('pending', 'approved')", [ev.id]);
    await c.query("UPDATE jm_members SET card_enc = NULL WHERE event_id = $1", [ev.id]);
    return { ok: true };
  });
}

/** Organizer settles a transfer the receiver disputed or never confirmed. "unpaid" blocks the giver. */
export async function resolvePair(code: string, userId: string, pairId: string, decision: unknown) {
  return tx(async (c) => {
    const ev = await ownerEvent(c, code, userId);
    const p = (await c.query("SELECT * FROM jm_pairs WHERE id = $1 AND event_id = $2", [pairId, ev.id])).rows[0] as Pair | undefined;
    if (!p) throw new AppError(404, "Жұп табылмады");
    if (p.resolved) throw new AppError(400, "Шешім шығарылып қойған");
    if (decision === "paid") {
      await c.query("UPDATE jm_pairs SET resolved = 'paid', confirmed_at = now(), disputed_at = NULL WHERE id = $1", [p.id]);
      const who = await pairUsers(c, p);
      await notify(c, [who.giver], "jm_confirmed", ev.code, ev.title);
      await rewardTrust(c, who.giver);
      await checkComplete(c, ev);
    } else if (decision === "unpaid") {
      const g = (await c.query("SELECT * FROM jm_members WHERE id = $1", [p.giver_id])).rows[0] as Mem;
      await banMember(c, g, ev.id, "organizer_unpaid");
      await c.query("UPDATE jm_pairs SET resolved = 'unpaid' WHERE id = $1", [p.id]);
    } else throw new AppError(400, "Қате әрекет");
    return { ok: true };
  });
}
