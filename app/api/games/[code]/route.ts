import { handle, body, ensureDevice } from "@/lib/http";
import { roomAct, roomView } from "@/lib/games/rooms";

type P = { params: Promise<{ code: string }> };
export async function GET(_req: Request, { params }: P) {
  const { code } = await params;
  return handle(async () => roomView(code, await ensureDevice()));
}
export async function POST(req: Request, { params }: P) {
  const { code } = await params;
  const b = await body(req);
  return handle(async () => roomAct(code, await ensureDevice(), b));
}
