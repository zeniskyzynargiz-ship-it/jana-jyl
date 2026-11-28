import { handle, body } from "@/lib/http";
import { cancelDraw } from "@/lib/santa";

type P = { params: Promise<{ token: string }> };
export async function POST(req: Request, { params }: P) {
  const { token } = await params;
  const b = await body(req);
  return handle(() => cancelDraw(token, b.confirm));
}
