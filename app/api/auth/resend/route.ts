import { handle, body, reqLang } from "@/lib/http";
import { resendVerify } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => resendVerify(b, await reqLang()));
}
