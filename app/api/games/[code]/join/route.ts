import { handle, body, ensureDevice } from "@/lib/http";
import { joinRoom } from "@/lib/games/rooms";

type P = { params: Promise<{ code: string }> };
export async function POST(req: Request, { params }: P) {
  const { code } = await params;
  const b = await body(req);
  return handle(async () => joinRoom(code, await ensureDevice(), b.name));
}
