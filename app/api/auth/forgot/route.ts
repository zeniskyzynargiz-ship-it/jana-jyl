import { handle, body, reqLang } from "@/lib/http";
import { forgotPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => forgotPassword(b, await reqLang()));
}
