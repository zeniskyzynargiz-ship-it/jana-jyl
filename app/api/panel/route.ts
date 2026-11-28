import { handle } from "@/lib/http";
import { panelData, requireAdmin } from "@/lib/panel";

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return handle(async () => { await requireAdmin(); return panelData(q.slice(0, 80)); });
}
