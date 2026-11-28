import { handle, body } from "@/lib/http";
import { register } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(() => register(b));
}
