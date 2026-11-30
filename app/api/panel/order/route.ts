import { handle } from "@/lib/http";
import { requireAdmin } from "@/lib/panel";
import { findOrder } from "@/lib/billing";

export async function GET(req: Request) {
  return handle(async () => { await requireAdmin(); return findOrder(new URL(req.url).searchParams.get("code")); });
}
