import { handle, body } from "@/lib/http";
import { cancelDraw } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ token: string }> };
export async function POST(req: Request, { params }: P) {
  const { token } = await params;
  const b = await body(req);
  return handle(async () => cancelDraw(token, (await requireUser()).id, b.confirm));
}
