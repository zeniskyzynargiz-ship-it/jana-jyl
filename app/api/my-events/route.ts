import { handle } from "@/lib/http";
import { myEvents } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

export async function GET() {
  return handle(async () => ({ events: await myEvents((await requireUser()).id) }));
}
