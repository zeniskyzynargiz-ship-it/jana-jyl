import { handle, body, ensureDevice } from "@/lib/http";
import { pickName } from "@/lib/santa";

type P = { params: Promise<{ joinCode: string }> };
export async function POST(req: Request, { params }: P) {
  const { joinCode } = await params;
  const b = await body(req);
  const device = await ensureDevice();
  return handle(() => pickName(joinCode, b.participantId, device));
}
