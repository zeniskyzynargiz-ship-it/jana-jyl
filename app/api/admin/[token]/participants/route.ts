import { handle, body } from "@/lib/http";
import { addParticipant } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ token: string }> };
export async function POST(req: Request, { params }: P) {
  const { token } = await params;
  const b = await body(req);
  return handle(async () => addParticipant(token, (await requireUser()).id, b.name, b.confirm));
}
