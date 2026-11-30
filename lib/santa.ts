import { chargeOpen } from "./billing";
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
  owner_id: string | null;
  join_code: string | null;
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
  any_gift?: boolean;
  wishes: string[];
  ready_at: string | null;
  viewed_at: string | null;
  postal_code: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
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

export async function createEvent(ownerId: string, input: {
  name: unknown;
  minPrice: unknown;
  maxPrice: unknown;
  exchangeDate?: unknown;
  participants: unknown;
}, isAdmin = false) {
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
    await chargeOpen(c, ownerId, "santa", isAdmin);
    const token = secretToken();
    const ev = await c.query(
      "INSERT INTO events (admin_token, name, min_price, max_price, exchange_date, owner_id, join_code) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
      [token, name, min, max, exchangeDate, ownerId, inviteCode(7)]
    );
    for (const n of names) await insertParticipant(c, ev.rows[0].id, n);
    return { adminToken: token };
  });
}

/** Loads an event for its admin. Events made before accounts existed are claimed by the first signed-in opener. */
async function eventByToken(token: string, userId: string, c?: { query: Function }, lock = false): Promise<EventRow> {
  const sql = `SELECT * FROM events WHERE admin_token = $1${lock ? " FOR UPDATE" : ""}`;
  const rows = c ? (await c.query(sql, [token])).rows : await query<EventRow>(sql, [token]);
  const ev: EventRow | undefined = rows[0];
  if (!ev) throw new AppError(404, "Кеш табылмады. Сілтемені тексеріңіз.");
  if (!ev.owner_id) {
    const q = "UPDATE events SET owner_id = $2 WHERE id = $1 AND owner_id IS NULL";
    c ? await c.query(q, [ev.id, userId]) : await query(q, [ev.id, userId]);
    ev.owner_id = userId;
  }
  if (String(ev.owner_id) !== String(userId))
    throw new AppError(403, "Бұл кеш басқа аккаунтқа тиесілі. Кешті ашқан аккаунтпен кіріңіз.", "NOT_OWNER");
  if (!ev.join_code) {
    for (let i = 0; i < 5 && !ev.join_code; i++) {
      const code = inviteCode(7);
      const q = "UPDATE events SET join_code = $2 WHERE id = $1 AND join_code IS NULL";
      try {
        c ? await c.query(q, [ev.id, code]) : await query(q, [ev.id, code]);
        ev.join_code = code;
      } catch (e: any) {
        if (e?.code !== "23505") throw e;
      }
    }
  }
  return ev;
}

export async function myEvents(userId: string) {
  return query<{ token: string; name: string; status: string; people: number; ready: number; requests: number; created_at: string }>(
    `SELECT e.admin_token AS token, e.name, e.status, e.created_at,
            (SELECT count(*)::int FROM participants p WHERE p.event_id = e.id) AS people,
            (SELECT count(*)::int FROM participants p WHERE p.event_id = e.id AND p.ready_at IS NOT NULL) AS ready,
            (SELECT count(*)::int FROM requests r WHERE r.event_id = e.id AND r.status = 'open') AS requests
       FROM events e WHERE e.owner_id = $1 ORDER BY e.created_at DESC LIMIT 100`,
    [userId]
  );
}

function participantStatus(p: PRow) {
  if (p.ready_at) return "ready";
  if (p.accepted_at) return "accepted";
  return "invited";
}

/** Admin view. Deliberately never reads the assignments table. */
export async function adminView(token: string, userId: string) {
  const ev = await eventByToken(token, userId);
  const ps = await query<PRow>(
    "SELECT * FROM participants WHERE event_id = $1 ORDER BY created_at, id",
    [ev.id]
  );
  const reqs = await query<{ id: string; kind: string; name: string; contact: string | null; note: string | null; participant_id: string | null; created_at: string }>(
    "SELECT id::text AS id, kind, name, contact, note, participant_id::text AS participant_id, created_at FROM requests WHERE event_id = $1 AND status = 'open' ORDER BY created_at",
    [ev.id]
  );
  return {
    requests: reqs.map((r) => ({
      id: r.id, kind: r.kind, name: r.name, contact: r.contact, note: r.note,
      participantId: r.participant_id, createdAt: r.created_at,
    })),
    event: {
      joinCode: ev.join_code,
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

export async function addParticipant(token: string, userId: string, rawName: unknown, confirm?: unknown) {
  const name = clean(rawName, 40);
  if (!name) throw new AppError(400, "Есімді жазыңыз");
  return tx(async (c) => {
    const ev = await eventByToken(token, userId, c, true);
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

export async function removeParticipant(token: string, userId: string, id: string, confirm?: unknown) {
  return tx(async (c) => {
    const ev = await eventByToken(token, userId, c, true);
    if (ev.status === "drawn") {
      requireConfirm(ev, confirm);
      await resetDraw(c, ev.id);
    }
    const r = await c.query("DELETE FROM participants WHERE id = $1 AND event_id = $2", [id, ev.id]);
    if (!r.rowCount) throw new AppError(404, "Қатысушы табылмады");
    return { ok: true, drawReset: ev.status === "drawn" };
  });
}

const CLEAR_PERSON = `device_token = NULL, accepted_at = NULL, wishes = '[]'::jsonb, ready_at = NULL,
  postal_code = NULL, city = NULL, address = NULL, phone = NULL, viewed_at = NULL`;

/**
 * Frees a participant's name.
 * clear=false: same person, new phone (wishes kept).
 * clear=true: the name was taken by someone else, so their data is wiped too.
 */
export async function resetDevice(token: string, userId: string, id: string, clear = false) {
  const ev = await eventByToken(token, userId);
  const r = await query(
    `UPDATE participants SET ${clear ? CLEAR_PERSON : "device_token = NULL"} WHERE id = $1 AND event_id = $2 RETURNING id`,
    [id, ev.id]
  );
  if (!r.length) throw new AppError(404, "Қатысушы табылмады");
  return { ok: true };
}

export async function closeRequest(token: string, userId: string, reqId: string) {
  const ev = await eventByToken(token, userId);
  await query("UPDATE requests SET status = 'done' WHERE id = $1 AND event_id = $2", [reqId, ev.id]);
  return { ok: true };
}

export async function runDraw(token: string, userId: string, confirm?: unknown) {
  return tx(async (c) => {
    const ev = await eventByToken(token, userId, c, true);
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

export async function cancelDraw(token: string, userId: string, confirm: unknown) {
  return tx(async (c) => {
    const ev = await eventByToken(token, userId, c, true);
    if (ev.status !== "drawn") return { ok: true };
    requireConfirm(ev, confirm);
    await resetDraw(c, ev.id);
    return { ok: true };
  });
}

// ---------- Participant ----------

async function participantForDevice(rawCode: string, device: string | null, opts: { allowUnbound: boolean }) {
  const code = normalizeCode(rawCode);
  const rows = await query<PRow & { ev_name: string; min_price: number; max_price: number; exchange_date: string | null; ev_status: string; join_code: string | null }>(
    `SELECT p.*, e.name AS ev_name, e.min_price, e.max_price, e.exchange_date, e.status AS ev_status, e.join_code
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
    anyGift: !!p.any_gift,
    ready: !!p.ready_at,
    event: {
      name: p.ev_name,
      minPrice: p.min_price,
      maxPrice: p.max_price,
      exchangeDate: p.exchange_date,
      status: p.ev_status,
      joinCode: p.join_code,
    },
    limits: { minWishes: MIN_WISHES, maxWishes: MAX_WISHES },
    profile: profileOf(p),
    target: null as null | { name: string; wishes: string[]; anyGift: boolean; profile: Profile },
    viewed: !!p.viewed_at,
  };
  if (!base.accepted) {
    // Not yet accepted on this device: show only the invitation, nothing else.
    return { ...base, wishes: [], profile: profileOf({} as PRow) };
  }
  if (p.ev_status === "drawn") {
    const t = await query<PRow>(
      `SELECT r.* FROM assignments a JOIN participants r ON r.id = a.receiver_id WHERE a.giver_id = $1`,
      [p.id]
    );
    if (t[0]) base.target = { name: t[0].name, wishes: t[0].wishes || [], anyGift: !!t[0].any_gift, profile: profileOf(t[0]) };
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

export async function saveWishes(rawCode: string, device: string | null, wishes: unknown, anyGift?: unknown) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: false });
  const list = (Array.isArray(wishes) ? wishes : []).map((w) => clean(w, 200)).filter(Boolean).slice(0, MAX_WISHES);
  const any = anyGift === true;
  // "any gift is fine" replaces the minimum number of wishes
  if (!any && list.length < MIN_WISHES) throw new AppError(400, `Кемінде ${MIN_WISHES} тілек жазыңыз`);
  await query(
    "UPDATE participants SET wishes = $2::jsonb, any_gift = $3, ready_at = COALESCE(ready_at, now()) WHERE id = $1",
    [p.id, JSON.stringify(list), any]
  );
  return { ok: true };
}

export async function markViewed(rawCode: string, device: string | null) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: false });
  await query("UPDATE participants SET viewed_at = COALESCE(viewed_at, now()) WHERE id = $1", [p.id]);
  return { ok: true };
}

type Profile = { postalCode: string; city: string; address: string; phone: string };
function profileOf(p: Partial<PRow>): Profile {
  return { postalCode: p.postal_code || "", city: p.city || "", address: p.address || "", phone: p.phone || "" };
}

/** Optional mailing address and phone, visible only to the person who gives this participant a gift. */
export async function saveProfile(rawCode: string, device: string | null, b: any) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: false });
  const postal = clean(b?.postalCode, 12).replace(/[^\d\s-]/g, "");
  const phone = clean(b?.phone, 24).replace(/[^\d+\s()-]/g, "");
  await query(
    "UPDATE participants SET postal_code = $2, city = $3, address = $4, phone = $5 WHERE id = $1",
    [p.id, postal || null, clean(b?.city, 60) || null, clean(b?.address, 200) || null, phone || null]
  );
  return { ok: true };
}

// ---------- Shared event link: pick your own name ----------

async function eventByJoinCode(raw: string) {
  const code = normalizeCode(raw);
  const rows = await query<EventRow>("SELECT * FROM events WHERE join_code = $1", [code]);
  if (!rows[0]) throw new AppError(404, "Мұндай кеш табылмады. Сілтемені тексеріңіз.", "NOT_FOUND");
  return rows[0];
}

export async function publicEvent(joinCode: string, device: string | null) {
  const ev = await eventByJoinCode(joinCode);
  const ps = await query<PRow>("SELECT * FROM participants WHERE event_id = $1 ORDER BY name", [ev.id]);
  const mine = device ? ps.find((p) => p.device_token === device) : undefined;
  return {
    event: { name: ev.name, minPrice: ev.min_price, maxPrice: ev.max_price, exchangeDate: ev.exchange_date, status: ev.status, joinCode: ev.join_code },
    people: ps.map((p) => ({ id: String(p.id), name: p.name, taken: !!p.device_token })),
    myCode: mine?.code ?? null,
  };
}

/** Claim a free name from the list. A taken name cannot be picked by anyone else. */
export async function pickName(joinCode: string, participantId: unknown, device: string) {
  const ev = await eventByJoinCode(joinCode);
  return tx(async (c) => {
    const mine = (await c.query("SELECT code FROM participants WHERE event_id = $1 AND device_token = $2", [ev.id, device])).rows[0];
    if (mine) return { code: mine.code as string };
    const r = await c.query(
      `UPDATE participants SET device_token = $3, accepted_at = COALESCE(accepted_at, now())
        WHERE id = $1 AND event_id = $2 AND device_token IS NULL RETURNING code`,
      [String(participantId ?? ""), ev.id, device]
    );
    if (!r.rows[0])
      throw new AppError(409, "Бұл атты біреу таңдап қойған. Бұл сіздің атыңыз болса, төмендегі «Менің атымды басқа біреу таңдап қойған» батырмасын басыңыз.", "TAKEN");
    return { code: r.rows[0].code as string };
  });
}

/** "I picked the wrong name": frees it again. Only before the draw; after it the admin decides. */
export async function releaseName(rawCode: string, device: string | null) {
  const p = await participantForDevice(rawCode, device, { allowUnbound: false });
  if (p.ev_status === "drawn")
    throw new AppError(409, "Жеребе тартылып қойған. Кеш иесіне хабарлаңыз.", "DRAWN");
  await query(`UPDATE participants SET ${CLEAR_PERSON} WHERE id = $1`, [p.id]);
  return { ok: true, joinCode: p.join_code };
}

/** Message to the admin: my name is missing, or someone else took it. */
export async function createRequest(joinCode: string, b: any) {
  const ev = await eventByJoinCode(joinCode);
  const kind = b?.kind === "taken" ? "taken" : "missing";
  const name = clean(b?.name, 40);
  if (!name) throw new AppError(400, "Есіміңізді жазыңыз");
  let participantId: string | null = null;
  if (kind === "taken") {
    const r = await query<{ id: string }>("SELECT id::text AS id FROM participants WHERE id = $1 AND event_id = $2", [String(b?.participantId ?? ""), ev.id]);
    if (!r[0]) throw new AppError(400, "Тізімнен өз атыңызды таңдаңыз");
    participantId = r[0].id;
  }
  const open = await query("SELECT 1 FROM requests WHERE event_id = $1 AND status = 'open'", [ev.id]);
  if (open.length >= 30) throw new AppError(429, "Кеш иесіне хабар тым көп жіберілді. Оған тікелей хабарласыңыз.");
  await query(
    "INSERT INTO requests (event_id, kind, participant_id, name, contact, note) VALUES ($1,$2,$3,$4,$5,$6)",
    [ev.id, kind, participantId, name, clean(b?.contact, 80) || null, clean(b?.note, 300) || null]
  );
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
