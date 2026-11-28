import { handle, body } from "@/lib/http";
import { myPerformer, savePerformer } from "@/lib/ayaz";
import { requireUser } from "@/lib/auth";

export async function GET() {
  return handle(async () => myPerformer((await requireUser()).id));
}
export async function PUT(req: Request) {
  const b = await body(req);
  return handle(async () => savePerformer((await requireUser()).id, b));
}
