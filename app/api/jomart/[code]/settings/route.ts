import { handle, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { updateJomart } from "@/lib/jomart";

type P = { params: Promise<{ code: string }> };
export async function POST(req: Request, { params }: P) {
  const { code } = await params;
  const b = await body(req);
  return handle(async () => updateJomart(code, (await requireUser()).id, b));
}
