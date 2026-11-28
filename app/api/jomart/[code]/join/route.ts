import { handle, body, ensureDevice } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { joinJomart } from "@/lib/jomart";

type P = { params: Promise<{ code: string }> };
export async function POST(req: Request, { params }: P) {
  const { code } = await params;
  const b = await body(req);
  return handle(async () => joinJomart(code, (await requireUser()).id, await ensureDevice(), b));
}
