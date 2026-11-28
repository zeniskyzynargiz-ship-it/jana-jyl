import { handle, body } from "@/lib/http";
import { createEvent } from "@/lib/santa";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(() => createEvent(b));
}
