import { query, tx } from "./db";
import { inviteCode, secretToken, normalizeCode } from "./codes";
import { drawCycle } from "./draw";

export const MIN_WISHES = 3;
export const MAX_WISHES = 6;
export const MIN_PEOPLE = 3;
export const MAX_PEOPLE = 60;

export class AppError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

type EventRow = {
  id: string;
  admin_token: string;
  name: string;
  min_price: number;
  max_price: number;
  exchange_date: string | null;
  status: "collecting" | "drawn";
  draw_round: number;
  drawn_at: string | null;
  created_at: string;
};

type PRow = {
  id: string;
  event_id: string;
  name: string;
  code: string;
  device_token: string | null;
  accepted_at: string | null;
  wishes: string[];
  ready_at: string | null;
  viewed_at: string | null;
};

const clean = (s: unknown, max: number) =>
  String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Typed confirmation: the admin must type the event name exactly (case/space-insensitive). */
export function confirmMatches(eventName: string, typed: unknown) {
  const n = (s: string) => s.toLocaleLowerCase("kk").replace(/\s+/g, " ").trim();
  return typeof typed === "string" && typed.length > 0 && n(typed) === n(eventName);
}

function cleanNames(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of list) {
    const n = clean(raw, 40);
    if (!n) continue;
    const key = n.toLocaleLowerCase("kk");
    if (seen.has(key)) throw new AppError(400, `«${n}» есімі екі рет жазылған. Ажырату үшін тегін не әріп қосыңыз.`);
    seen.add(key);
    out.push(n);
  }
  return out;
}

function parsePrice(v: unknown) {
  const n = Math.round(Number(String(v ?? "").replace(/[^\d]/g, "")));
  return Number.isFinite(n) ? n : NaN;
}

async function insertParticipant(c: { query: Function }, eventId: string, name: string) {
  for (let i = 0; i < 8; i++) {
    try {
      const r = await c.query(
        "INSERT INTO participants (event_id, name, code) VALUES ($1,$2,$3) RETURNING id",
        [eventId, name, inviteCode()]
      );
      return r.rows[0].id as string;
    } catch (e: any) {
      if (e?.code !== "23505") throw e; // retry only on code collision
    }
  }
  throw new AppError(500, "Код жасау мүмкін болмады, қайталап көріңіз");
}

// ---------- Admin ----------

export async function createEvent(input: {
  name: unknown;
  minPrice: unknown;
  maxPrice: unknown;
  exchangeDate?: unknown;
  participants: unknown;
}) {
  const name = clean(input.name, 80);
  if (!name) throw new AppError(400, "Кештің атауын жазыңыз");
  const min = parsePrice(input.minPrice);
  const max = parsePrice(input.maxPrice);
  if (!(min >= 0) || !(max > 0)) throw new AppError(400, "Сыйлық бағасын жазыңыз");
  if (min > max) throw new AppError(400, "Ең аз баға ең көп бағадан үлкен болмауы керек");
  const names = cleanNames(input.participants);
  if (names.length > MAX_PEOPLE) throw new AppError(400, `Ең көбі ${MAX_PEOPLE} адам`);
  const exchangeDate = clean(input.exchangeDate, 40) || null;

  return tx(async (c) => {
    const token = secretToken();
    const ev = await c.query(
      "INSERT INTO events (admin_token, name, min_price, max_price, exchange_date) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [token, name, min, max, exchangeDate]
    );
    for (const n of names) await insertParticipant(c, ev.rows[0].id, n);
    return { adminToken: token };
  });
}

async function eventByToken(token: string, c?: { query: Function }, lock = false): Promise<EventRow> {
  const sql = `SELECT * FROM events WHERE admin_token = $1${lock ? " FOR UPDATE" : ""}`;
  const rows = c ? (await c.query(sql, [token])).rows : await query<EventRow>(sql, [token]);
  if (!rows[0]) throw new AppError(404, "Кеш табылмады. Сілтемені тексеріңіз.");
  return rows[0];
}

function participantStatus(p: PRow) {
  if (p.ready_at) return "ready";
  if (p.accepted_at) return "accepted";
  return "invited";
}

/** Admin view. Deliberately never reads the assignments table. */
export async function adminView(token: string) {
  const ev = await eventByToken(token);
  const ps = await query<PRow>(
    "SELECT * FROM participants WHERE event_id = $1 ORDER BY created_at, id",
    [ev.id]
  );
  return {
    event: {
      name: ev.name,
      minPrice: ev.min_price,
      maxPrice: ev.max_price,
      exchangeDate: ev.exchange_date,
      status: ev.status,
      drawRound: ev.draw_round,
      drawnAt: ev.drawn_at,
    },
    participants: ps.map((p) => ({
      id: String(p.id),
      name: p.name,
      code: p.code,
      status: participantStatus(p),
      wishCount: (p.wishes || []).length,
      deviceBound: !!p.device_token,
      viewed: !!p.viewed_at,
    })),
  };
}

async function resetDraw(c: { query: Function }, eventId: string) {
  await c.query("DELETE FROM assignments WHERE event_id = $1", [eventId]);
  await c.query("UPDATE participants SET viewed_at = NULL WHERE event_id = $1", [eventId]);
  await c.query("UPDATE events SET status = 'collecting', drawn_at = NULL WHERE id = $1", [eventId]);
}

function requireConfirm(ev: EventRow, confirm: unknown) {
  if (!confirmMatches(ev.name, confirm))
    throw new AppError(
      409,
      "Жеребе әлдеқашан тартылған. Растау үшін кештің атауын дәл жазыңыз.",
      "CONFIRM_REQUIRED"
    );
}

export async function addParticipant(token: string, rawName: unknown, confirm?: unknown) {
  const name = clean(rawName, 40);
  if (!name) throw new AppError(400, "Есімді жазыңыз");
  return tx(async (c) => {
    const ev = await eventByToken(token, c, true);
    const existing = (await c.query("SELECT name FROM participants WHERE event_id = $1", [ev.id])).rows;
    if (existing.length >= MAX_PEOPLE) throw new AppError(400, `Ең көбі ${MAX_PEOPLE} адам`);
    if (existing.some((r: any) => r.name.toLocaleLowerCase("kk") === name.toLocaleLowerCase("kk")))
      throw new AppError(400, `«${name}» тізімде бар`);
    if (ev.status === "drawn") {
      requireConfirm(ev, confirm);
      await resetDraw(c, ev.id);
    }
    await insertParticipant(c, ev.id, name);
    return { ok: true, drawReset: ev.status === "drawn" };
  });
}

export async function removeParticipant(token: string, id: string, confirm?: unknown) {
  return tx(async (c) => {
    const ev = await eventByToken(token, c, true);
    if (ev.status === "drawn") {
      requireConfirm(ev, confirm);
      await resetDraw(c, ev.id);
    }
    const r = await c.query("DELETE FROM participants WHERE id = $1 AND event_id = $2", [id, ev.id]);
    if (!r.rowCount) throw new AppError(404, "Қатысушы табылмады");
    return { ok: true, drawReset: ev.status === "drawn" };
  });
}

/** Lets a participant open their link on a new phone. */
export async function resetDevice(token: string, id: string) {
  const ev = await eventByToken(token);
  const r = await query(
    "UPDATE participants SET device_token = NULL WHERE id = $1 AND event_id = $2 RETURNING id",
    [id, ev.id]
  );
  if (!r.length) throw new AppError(404, "Қатысушы табылмады");
  return { ok: true };
}

export async function runDraw(token: string, confirm?: unknown) {
  return tx(async (c) => {
    const ev = await eventByToken(token, c, true);
    if (ev.status === "drawn") requireConfirm(ev, confirm);
    const ps: PRow[] = (
      await c.query("SELECT * FROM participants WHERE event_id = $1 ORDER BY id", [ev.id])
    ).rows;
    if (ps.length < MIN_PEOPLE) throw new AppError(400, `Жеребе үшін кемінде ${MIN_PEOPLE} қатысушы керек`);
    const notReady = ps.filter((p) => !p.ready_at).map((p) => p.name);
    if (notReady.length)
      throw new AppError(400, `Әлі дайын емес: ${notReady.join(", ")}. Олар тілектерін жазуы керек немесе тізімнен алып тастаңыз.`);
    await resetDraw(c, ev.id);
    const pairs = drawCycle(ps.map((p) => String(p.id)));
    for (const { giver, receiver } of pairs)
      await c.query(
        "INSERT INTO assignments (event_id, giver_id, receiver_id) VALUES ($1,$2,$3)",
        [ev.id, giver, receiver]
      );
    await c.query(
      "UPDATE events SET status = 'drawn', drawn_at = now(), draw_round = draw_round + 1 WHERE id = $1",
      [ev.id]
    );
    return { ok: true };
  });
}

export async function cancelDraw(token: string, confirm: unknown) {
  return tx(async (c) => {
    const ev = await eventByToken(token, c, true);
    if (ev.status !== "drawn") return { ok: true };
    requireConfirm(ev, confirm);
    await resetDraw(c, ev.id);
    return { ok: true };
  });
}

// ---------- Participant ----------

async function participantForDevice(rawCode: string, device: string | null, opts: { allowUnbound: boolean }) {
  const code = normalizeCode(rawCode);
  const rows = await query<PRow & { ev_name: string; min_price: number; max_price: number; exchange_date: string | null; ev_status: string }>(
    `SELECT p.*, e.name AS ev_name, e.min_price, e.max_price, e.exchange_date, e.status AS ev_status
       FROM participants p JOIN events e ON e.id = p.event_id WHERE p.code = $1`,
    [code]
  );
  const p = rows[0];
  if (!p) throw new AppError(404, "Мұндай шақыру коды жоқ немесе сізді тізімнен алып тастаған.", "NOT_FOUND");
  if (p.device_token && p.device_token !== device)
    throw new AppError(
      403,
      "Бұл шақыру басқа телефонда қабылданған. Жаңа телефоннан кіру үшін кеш иесінен «құрылғыны босатуды» сұраңыз.",
      "OTHER_DEVICE"
    );
  if (!p.device_token && !opts.allowUnbound) throw new AppError(403, "Алдымен шақыруды қабылдаңыз", "NOT_ACCEPTED");
  return p;
}

export async function participantView(rawCode: string, device: string | null) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: true });
  const base = {
    code: p.code,
    name: p.name,
    accepted: !!p.device_token && !!p.accepted_at,
    wishes: p.wishes || [],
    ready: !!p.ready_at,
    event: {
      name: p.ev_name,
      minPrice: p.min_price,
      maxPrice: p.max_price,
      exchangeDate: p.exchange_date,
      status: p.ev_status,
    },
    limits: { minWishes: MIN_WISHES, maxWishes: MAX_WISHES },
    target: null as null | { name: string; wishes: string[] },
    viewed: !!p.viewed_at,
  };
  if (!base.accepted) {
    // Not yet accepted on this device: show only the invitation, nothing else.
    return { ...base, wishes: [] };
  }
  if (p.ev_status === "drawn") {
    const t = await query<{ name: string; wishes: string[] }>(
      `SELECT r.name, r.wishes FROM assignments a JOIN participants r ON r.id = a.receiver_id
        WHERE a.giver_id = $1`,
      [p.id]
    );
    if (t[0]) base.target = { name: t[0].name, wishes: t[0].wishes || [] };
  }
  return base;
}

export async function acceptInvite(rawCode: string, device: string) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: true });
  await query(
    "UPDATE participants SET device_token = $2, accepted_at = COALESCE(accepted_at, now()) WHERE id = $1 AND (device_token IS NULL OR device_token = $2)",
    [p.id, device]
  );
  return { ok: true };
}

export async function saveWishes(rawCode: string, device: string | null, wishes: unknown) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: false });
  const list = (Array.isArray(wishes) ? wishes : []).map((w) => clean(w, 200)).filter(Boolean).slice(0, MAX_WISHES);
  if (list.length < MIN_WISHES) throw new AppError(400, `Кемінде ${MIN_WISHES} тілек жазыңыз`);
  await query(
    "UPDATE participants SET wishes = $2::jsonb, ready_at = COALESCE(ready_at, now()) WHERE id = $1",
    [p.id, JSON.stringify(list)]
  );
  return { ok: true };
}

export async function markViewed(rawCode: string, device: string | null) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: false });
  await query("UPDATE participants SET viewed_at = COALESCE(viewed_at, now()) WHERE id = $1", [p.id]);
  return { ok: true };
}

/** Invitations accepted on this device (for the home page "my parties" list). */
export async function myInvites(device: string | null) {
  if (!device) return [];
  return query<{ code: string; name: string; event: string; status: string }>(
    `SELECT p.code, p.name, e.name AS event, e.status FROM participants p
       JOIN events e ON e.id = p.event_id WHERE p.device_token = $1 ORDER BY p.accepted_at DESC LIMIT 20`,
    [device]
  );
}
