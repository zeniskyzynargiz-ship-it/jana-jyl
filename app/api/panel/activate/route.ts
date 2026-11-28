import { handle, body } from "@/lib/http";
import { requireAdmin } from "@/lib/panel";
import { activateOrder } from "@/lib/billing";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => { await requireAdmin(); return activateOrder(b?.code); });
}
