import { query } from "./db";
import { AppError } from "./santa";
import { secretToken } from "./codes";
import { FEATURE_KEYS, MINUTES } from "./ayaz-ui";

export const CITIES = [
  "Алматы", "Астана", "Шымкент", "Ақтөбе", "Қарағанды", "Тараз", "Өскемен", "Павлодар", "Атырау", "Семей",
  "Қостанай", "Қызылорда", "Орал", "Петропавл", "Ақтау", "Түркістан", "Көкшетау", "Талдықорған", "Екібастұз", "Жезқазған",
];
export const TIERS = ["basic", "pro", "premium"] as const;
export type Tier = (typeof TIERS)[number];
export type Package = { tier: Tier; price: number; items: string; minutes?: number; features?: string[] };
const ROLES = ["ayaz", "aqshaqar", "duo"];

const clean = (s: unknown, max: number) => String(s ?? "").replace(/[ \t]+/g, " ").trim().slice(0, max);
const isTime = (t: string) => /^([01]\d|2[0-3]):[03]0$/.test(t);
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d));
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** 30-minute slots from time_from up to (not including) time_to. "00:00" as end means midnight. */
export function slotsFor(from: string, to: string) {
  const start = toMin(from);
  let end = toMin(to);
  if (end <= start) end += 24 * 60;
  const out: string[] = [];
  for (let m = start; m < end && out.length < 48; m += 30) out.push(toTime(m % (24 * 60)));
  return out;
}

type PerfRow = {
  id: string; user_id: string; name: string; role: string; city: string; phone: string; about: string | null;
  photo: string | null; packages: Package[]; dates: string[]; time_from: string; time_to: string; active: boolean;
};

function publicPerformer(p: PerfRow) {
  return {
    id: String(p.id), name: p.name, role: p.role, city: p.city, phone: p.phone, about: p.about || "",
    hasPhoto: !!p.photo, packages: p.packages, dates: p.dates, timeFrom: p.time_from, timeTo: p.time_to, active: p.active,
  };
}

// ---------- Performer (needs an account) ----------

export async function myPerformer(userId: string) {
  const rows = await query<PerfRow>("SELECT * FROM performers WHERE user_id = $1", [userId]);
  if (!rows[0]) return { performer: null, bookings: [] };
  const bookings = await query(
    `SELECT id::text AS id, tier, price, day, slot, customer_name AS "customerName", customer_phone AS "customerPhone",
            address, note, status, created_at AS "createdAt"
       FROM bookings WHERE performer_id = $1 AND status <> 'cancelled' ORDER BY day, slot`,
    [rows[0].id]
  );
  return { performer: publicPerformer(rows[0]), bookings };
}

export async function savePerformer(userId: string, b: any) {
  const name = clean(b?.name, 60);
  if (!name) throw new AppError(400, "Атыңызды жазыңыз");
  const role = ROLES.includes(b?.role) ? b.role : "duo";
  const city = clean(b?.city, 40);
  if (!city) throw new AppError(400, "Қаланы таңдаңыз");
  const phone = clean(b?.phone, 24).replace(/[^\d+\s()-]/g, "");
  if (phone.replace(/\D/g, "").length < 10) throw new AppError(400, "Телефон нөмірін толық жазыңыз");
  const about = clean(b?.about, 600) || null;

  const packages: Package[] = [];
  for (const t of TIERS) {
    const p = (Array.isArray(b?.packages) ? b.packages : []).find((x: any) => x?.tier === t);
    const price = Math.round(Number(String(p?.price ?? "").replace(/[^\d]/g, "")));
    const items = String(p?.items ?? "").trim().slice(0, 600);
    const minutes = MINUTES.includes(Number(p?.minutes)) ? Number(p.minutes) : undefined;
    const features = FEATURE_KEYS.filter((k) => Array.isArray(p?.features) && p.features.includes(k));
    if (price > 0 && (items || features.length)) packages.push({ tier: t, price, items, minutes, features });
  }
  if (!packages.length) throw new AppError(400, "Кемінде бір пакеттің бағасын және ішіндегісін белгілеңіз");

  const dates = [...new Set((Array.isArray(b?.dates) ? b.dates : []).map(String).filter(isDay))].sort().slice(0, 14);
  if (!dates.length) throw new AppError(400, "Жұмыс күнін таңдаңыз");
  const timeFrom = isTime(b?.timeFrom) ? b.timeFrom : "10:00";
  const timeTo = isTime(b?.timeTo) ? b.timeTo : "23:00";

  let photo: string | null | undefined = undefined; // undefined = keep current
  if (b?.photo === null) photo = null;
  else if (typeof b?.photo === "string" && b.photo) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.photo) || b.photo.length > 400_000)
      throw new AppError(400, "Сурет тым үлкен не дұрыс емес. Басқа сурет таңдаңыз.");
    photo = b.photo;
  }
  const active = b?.active !== false;

  await query(
    `INSERT INTO performers (user_id, name, role, city, phone, about, photo, packages, dates, time_from, time_to, active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11,$12)
     ON CONFLICT (user_id) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, city = EXCLUDED.city,
       phone = EXCLUDED.phone, about = EXCLUDED.about,
       photo = CASE WHEN $13 THEN EXCLUDED.photo ELSE performers.photo END,
       packages = EXCLUDED.packages, dates = EXCLUDED.dates, time_from = EXCLUDED.time_from,
       time_to = EXCLUDED.time_to, active = EXCLUDED.active, updated_at = now()`,
    [userId, name, role, city, phone, about, photo ?? null, JSON.stringify(packages), JSON.stringify(dates), timeFrom, timeTo, active, photo !== undefined]
  );
  return { ok: true };
}

export async function setBookingStatus(userId: string, bookingId: string, status: unknown) {
  if (status !== "accepted" && status !== "declined") throw new AppError(400, "Қате әрекет");
  const r = await query(
    `UPDATE bookings b SET status = $3 FROM performers p
      WHERE b.id = $1 AND b.performer_id = p.id AND p.user_id = $2 AND b.status IN ('new', 'accepted') RETURNING b.id`,
    [bookingId, userId, status]
  );
  if (!r.length) throw new AppError(404, "Тапсырыс табылмады");
  return { ok: true };
}

// ---------- Public ----------

export async function listPerformers(city: unknown) {
  const c = clean(city, 40);
  const rows = await query<PerfRow>(
    `SELECT * FROM performers WHERE active ${c ? "AND city = $1" : ""} ORDER BY updated_at DESC LIMIT 200`,
    c ? [c] : []
  );
  const cities = await query<{ city: string; n: number }>(
    "SELECT city, count(*)::int AS n FROM performers WHERE active GROUP BY city ORDER BY n DESC"
  );
  return { performers: rows.map(publicPerformer), cities };
}

export async function getPerformer(id: string) {
  const rows = await query<PerfRow>("SELECT * FROM performers WHERE id = $1 AND active", [id]);
  if (!rows[0]) throw new AppError(404, "Орындаушы табылмады");
  const p = publicPerformer(rows[0]);
  const taken = await query<{ day: string; slot: string }>(
    "SELECT day, slot FROM bookings WHERE performer_id = $1 AND status IN ('new', 'accepted')",
    [id]
  );
  return { performer: p, slots: slotsFor(p.timeFrom, p.timeTo), taken: taken.map((t) => `${t.day} ${t.slot}`) };
}

export async function getPhoto(id: string) {
  const rows = await query<{ photo: string | null }>("SELECT photo FROM performers WHERE id = $1", [id]);
  return rows[0]?.photo ?? null;
}

export async function createBooking(performerId: string, b: any) {
  const { performer, slots, taken } = await getPerformer(performerId);
  const pkg = performer.packages.find((p) => p.tier === b?.tier);
  if (!pkg) throw new AppError(400, "Пакетті таңдаңыз");
  const day = String(b?.day ?? "");
  const slot = String(b?.slot ?? "");
  if (!performer.dates.includes(day) || !slots.includes(slot)) throw new AppError(400, "Күн мен уақытты таңдаңыз");
  if (taken.includes(`${day} ${slot}`)) throw new AppError(409, "Бұл уақытты біреу алып қойды. Басқа уақыт таңдаңыз.", "SLOT_TAKEN");
  const name = clean(b?.name, 60);
  const phone = clean(b?.phone, 24).replace(/[^\d+\s()-]/g, "");
  const address = clean(b?.address, 300);
  if (!name) throw new AppError(400, "Атыңызды жазыңыз");
  if (phone.replace(/\D/g, "").length < 10) throw new AppError(400, "Телефон нөмірін толық жазыңыз");
  if (!address) throw new AppError(400, "Мекенжайды жазыңыз");
  const recent = await query(
    "SELECT 1 FROM bookings WHERE customer_phone = $1 AND created_at > now() - interval '1 hour'",
    [phone]
  );
  if (recent.length >= 5) throw new AppError(429, "Тапсырыс тым көп. Сәлден соң қайталаңыз.");
  const token = secretToken(18);
  try {
    await query(
      `INSERT INTO bookings (token, performer_id, tier, price, day, slot, customer_name, customer_phone, address, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [token, performerId, pkg.tier, pkg.price, day, slot, name, phone, address, clean(b?.note, 500) || null]
    );
  } catch (e: any) {
    if (e?.code === "23505") throw new AppError(409, "Бұл уақытты біреу алып қойды. Басқа уақыт таңдаңыз.", "SLOT_TAKEN");
    throw e;
  }
  return { token };
}

export async function getBooking(token: string) {
  const rows = await query<any>(
    `SELECT b.tier, b.price, b.day, b.slot, b.customer_name, b.address, b.note, b.status,
            p.id::text AS performer_id, p.name AS performer_name, p.phone AS performer_phone, p.city, p.photo IS NOT NULL AS has_photo, p.packages
       FROM bookings b JOIN performers p ON p.id = b.performer_id WHERE b.token = $1`,
    [token]
  );
  const r = rows[0];
  if (!r) throw new AppError(404, "Тапсырыс табылмады");
  return {
    tier: r.tier, price: r.price, day: r.day, slot: r.slot, name: r.customer_name, address: r.address, note: r.note,
    status: r.status,
    items: (r.packages as Package[]).find((p) => p.tier === r.tier)?.items ?? "",
    pkg: (r.packages as Package[]).find((p) => p.tier === r.tier) ?? { tier: r.tier, price: r.price, items: "" },
    performer: { id: r.performer_id, name: r.performer_name, phone: r.performer_phone, city: r.city, hasPhoto: r.has_photo },
  };
}

export async function cancelBooking(token: string) {
  const r = await query("UPDATE bookings SET status = 'cancelled' WHERE token = $1 AND status IN ('new', 'accepted') RETURNING id", [token]);
  if (!r.length) throw new AppError(404, "Тапсырыс табылмады");
  return { ok: true };
}
