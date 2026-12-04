import { query, tx } from "../db";
import { AppError } from "../santa";
import { inviteCode, normalizeCode } from "../codes";
import { planOf } from "../billing";
import { GAMES, type Player } from "./engine";

const ROOM_HOURS = 24;
const MAX_PLAYERS = 20;

type Room = { id: string; code: string; host_user: string; host_device: string; game: string | null; state: any; ver: number; created_at: Date };

/** Who may open a room: the games pack, the unlimited plan, a site admin, or anyone once for free. */
export async function gameAccess(userId: string, admin: boolean) {
  const plan = await planOf(null, userId);
  const used = (await query("SELECT count(*)::int AS n FROM game_rooms WHERE host_user = $1", [userId]))[0].n;
  return { games: plan.games || admin, freeLeft: used === 0 };
}

export async function myRooms(userId: string) {
  return query(
    `SELECT code, game, created_at AS "createdAt", (SELECT count(*)::int FROM game_players p WHERE p.room_id = r.id) AS players
       FROM game_rooms r WHERE host_user = $1 AND created_at > now() - interval '${ROOM_HOURS} hours' ORDER BY id DESC LIMIT 5`,
    [userId]
  );
}

export async function createRoom(user: { id: string; name: string | null }, device: string, admin: boolean, rawName: unknown) {
  const acc = await gameAccess(user.id, admin);
  if (!acc.games && !acc.freeLeft) throw new AppError(402, "Ойындар кез келген тарифтің ішінде бар (490 ₸-ден). Бір бөлме тегін болды.", "NEED_GAMES");
  const name = cleanName(rawName ?? user.name ?? "");
  return tx(async (c) => {
    for (let i = 0; i < 6; i++) {
      const code = inviteCode(5);
      const r = await c.query("INSERT INTO game_rooms (code, host_user, host_device) VALUES ($1, $2, $3) ON CONFLICT (code) DO NOTHING RETURNING id", [code, user.id, device]);
      if (!r.rowCount) continue;
      await c.query("INSERT INTO game_players (room_id, device, name) VALUES ($1, $2, $3)", [r.rows[0].id, device, name]);
      return { code };
    }
    throw new AppError(500, "Серверде қате шықты. Сәлден соң қайталап көріңіз.");
  });
}

function cleanName(raw: unknown) {
  const n = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 20);
  if (n.length < 2) throw new AppError(400, "Атыңызды жазыңыз (кемінде 2 әріп)");
  return n;
}

async function lockRoom(c: any, rawCode: string): Promise<Room> {
  const r = await c.query("SELECT * FROM game_rooms WHERE code = $1 FOR UPDATE", [normalizeCode(rawCode)]);
  const room = r.rows[0];
  if (!room) throw new AppError(404, "Бөлме табылмады. Кодты тексеріңіз.", "NO_ROOM");
  if (+new Date(room.created_at) < Date.now() - ROOM_HOURS * 3600_000) throw new AppError(410, "Бұл бөлменің уақыты бітті. Жаңа бөлме ашыңыз.", "ROOM_EXPIRED");
  return { ...room, id: String(room.id), host_user: String(room.host_user) };
}

async function players(c: any, roomId: string): Promise<(Player & { device: string })[]> {
  const r = await c.query("SELECT id::text, name, device FROM game_players WHERE room_id = $1 ORDER BY game_players.id", [roomId]);
  return r.rows;
}

export async function joinRoom(code: string, device: string, rawName: unknown) {
  const name = cleanName(rawName);
  return tx(async (c) => {
    const room = await lockRoom(c, code);
    const ps = await players(c, room.id);
    const mine = ps.find((p) => p.device === device);
    if (ps.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.device !== device)) throw new AppError(409, "Бұл ат бөлмеде бар. Басқа ат жазыңыз.");
    if (mine) { await c.query("UPDATE game_players SET name = $2 WHERE id = $1", [mine.id, name]); }
    else {
      if (ps.length >= MAX_PLAYERS) throw new AppError(400, "Бөлме толы");
      await c.query("INSERT INTO game_players (room_id, device, name) VALUES ($1, $2, $3)", [room.id, device, name]);
    }
    await c.query("UPDATE game_rooms SET ver = ver + 1, updated_at = now() WHERE id = $1", [room.id]);
    return { ok: true };
  });
}

function shape(room: Room, ps: (Player & { device: string })[], device: string | null) {
  const me = ps.find((p) => p.device === device) ?? null;
  const host = !!device && device === room.host_device;
  const g = room.game ? GAMES[room.game] : null;
  const ctx = { me: me?.id ?? null, host, players: ps, now: Date.now() };
  return {
    room: { code: room.code, game: room.game, ver: room.ver, host, hostId: ps.find((p) => p.device === room.host_device)?.id ?? null },
    players: ps.map((p) => ({ id: p.id, name: p.name })),
    me: me ? { id: me.id, name: me.name } : null,
    view: g && room.state ? g.view(room.state, ctx) : null,
    now: Date.now(),
  };
}

export async function roomView(code: string, device: string | null) {
  const r = (await query("SELECT * FROM game_rooms WHERE code = $1", [normalizeCode(code)]))[0];
  if (!r) throw new AppError(404, "Бөлме табылмады. Кодты тексеріңіз.", "NO_ROOM");
  const room: Room = { ...r, id: String(r.id), host_user: String(r.host_user) };
  const ps = await query("SELECT id::text, name, device FROM game_players WHERE room_id = $1 ORDER BY id", [room.id]);
  return shape(room, ps, device);
}

/** Host-only room actions (start, stop, kick) and in-game moves from any player. */
export async function roomAct(code: string, device: string, a: any) {
  return tx(async (c) => {
    const room = await lockRoom(c, code);
    const ps = await players(c, room.id);
    const me = ps.find((p) => p.device === device);
    if (!me) throw new AppError(403, "Алдымен бөлмеге кіріңіз", "NOT_IN_ROOM");
    const host = device === room.host_device;
    let game = room.game, state = room.state;
    if (a?.type === "start") {
      if (!host) throw new AppError(403, "Ойынды бөлме иесі бастайды");
      const g = GAMES[String(a.game)];
      if (!g) throw new AppError(400, "Ойынды таңдаңыз");
      if (ps.length < g.min) throw new AppError(400, `Бұл ойынға кемінде ${g.min} адам керек`);
      game = g.key; state = g.start(ps, Date.now());
    } else if (a?.type === "stop") {
      if (!host) throw new AppError(403, "Ойынды бөлме иесі тоқтатады");
      game = null; state = null;
    } else if (a?.type === "kick") {
      if (!host) throw new AppError(403, "Тек бөлме иесі шығара алады");
      const id = String(a.player ?? "");
      if (id === me.id) throw new AppError(400, "Өзіңізді шығара алмайсыз");
      await c.query("DELETE FROM game_players WHERE id = $1 AND room_id = $2", [id, room.id]);
    } else {
      if (!game || !state) throw new AppError(400, "Ойын әлі басталған жоқ");
      state = GAMES[game].act(state, { me: me.id, host, players: ps, now: Date.now() }, a ?? {});
    }
    const u = await c.query("UPDATE game_rooms SET game = $2, state = $3, ver = ver + 1, updated_at = now() WHERE id = $1 RETURNING *", [room.id, game, state === null ? null : JSON.stringify(state)]);
    const fresh = await players(c, room.id);
    return shape({ ...u.rows[0], id: room.id, host_user: room.host_user }, fresh, device);
  });
}
