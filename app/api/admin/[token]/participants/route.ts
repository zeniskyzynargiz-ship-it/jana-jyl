import { handle, body } from "@/lib/http";
import { addParticipant } from "@/lib/santa";

type P = { params: Promise<{ token: string }> };
export async function POST(req: Request, { params }: P) {
  const { token } = await params;
  const b = await body(req);
  return handle(() => addParticipant(token, b.name, b.confirm));
}
