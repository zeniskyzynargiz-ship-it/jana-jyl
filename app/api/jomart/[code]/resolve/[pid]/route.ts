import { handle, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { resolvePair } from "@/lib/jomart";

type P = { params: Promise<{ code: string; pid: string }> };
export async function POST(req: Request, { params }: P) {
  const { code, pid } = await params;
  const b = await body(req);
  return handle(async () => resolvePair(code, (await requireUser()).id, pid, b?.decision));
}
