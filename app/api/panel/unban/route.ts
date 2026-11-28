import { handle, body } from "@/lib/http";
import { requireAdmin, unban } from "@/lib/panel";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => { await requireAdmin(); return unban(String(b?.id ?? "")); });
}
