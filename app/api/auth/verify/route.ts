import { handle, body } from "@/lib/http";
import { verifyEmail } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(() => verifyEmail(b));
}
