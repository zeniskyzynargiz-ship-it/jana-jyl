import { handle, body, ensureDevice } from "@/lib/http";
import { currentUser, requireUser } from "@/lib/auth";
import { isSiteAdmin } from "@/lib/panel";
import { createRoom, gameAccess, myRooms } from "@/lib/games/rooms";

export async function GET() {
  return handle(async () => {
    const u = await currentUser();
    if (!u) return { user: false, access: null, rooms: [] };
    return { user: true, access: await gameAccess(u.id, isSiteAdmin(u)), rooms: await myRooms(u.id) };
  });
}
export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => { const u = await requireUser(); return createRoom(u, await ensureDevice(), isSiteAdmin(u), b.name); });
}
