import { handle, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { moderate } from "@/lib/jomart";

type P = { params: Promise<{ code: string; mid: string }> };
export async function POST(req: Request, { params }: P) {
  const { code, mid } = await params;
  const b = await body(req);
  return handle(async () => moderate(code, (await requireUser()).id, mid, b?.action));
}
