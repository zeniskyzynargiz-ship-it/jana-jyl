import { handle, body } from "@/lib/http";
import { removeParticipant } from "@/lib/santa";

type P = { params: Promise<{ token: string; id: string }> };
export async function DELETE(req: Request, { params }: P) {
  const { token, id } = await params;
  const b = await body(req);
  return handle(() => removeParticipant(token, id, b.confirm));
}
