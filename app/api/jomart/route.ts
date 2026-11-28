import { handle, body } from "@/lib/http";
import { currentUser, requireUser } from "@/lib/auth";
import { createJomart, listJomart } from "@/lib/jomart";
import { isSiteAdmin } from "@/lib/panel";

export async function GET() {
  return handle(async () => listJomart((await currentUser())?.id ?? null));
}
export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => { const u = await requireUser(); return createJomart(u.id, b, isSiteAdmin(u)); });
}
