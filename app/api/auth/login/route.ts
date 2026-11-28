import { handle, body, reqLang } from "@/lib/http";
import { login } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => login(b, await reqLang()));
}
