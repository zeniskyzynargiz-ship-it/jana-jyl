import { handle, body } from "@/lib/http";
import { currentUser, requireUser } from "@/lib/auth";
import { createJomart, listJomart } from "@/lib/jomart";

export async function GET() {
  return handle(async () => listJomart((await currentUser())?.id ?? null));
}
export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => createJomart((await requireUser()).id, b));
}
