import { handle, body } from "@/lib/http";
import { removeParticipant } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ token: string; id: string }> };
export async function DELETE(req: Request, { params }: P) {
  const { token, id } = await params;
  const b = await body(req);
  return handle(async () => removeParticipant(token, (await requireUser()).id, id, b.confirm));
}
