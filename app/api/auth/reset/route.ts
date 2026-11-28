import { handle, body } from "@/lib/http";
import { resetPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(() => resetPassword(b));
}
