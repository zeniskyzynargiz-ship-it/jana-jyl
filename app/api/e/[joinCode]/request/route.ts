import { handle, body } from "@/lib/http";
import { createRequest } from "@/lib/santa";

type P = { params: Promise<{ joinCode: string }> };
export async function POST(req: Request, { params }: P) {
  const { joinCode } = await params;
  const b = await body(req);
  return handle(() => createRequest(joinCode, b));
}
