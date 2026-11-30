import { handle, body } from "@/lib/http";
import { createEvent } from "@/lib/santa";
import { requireUser } from "@/lib/auth";
import { isSiteAdmin } from "@/lib/panel";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => { const u = await requireUser(); return createEvent(u.id, b, isSiteAdmin(u)); });
}
