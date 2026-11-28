import { handle, body, reqLang } from "@/lib/http";
import { register } from "@/lib/auth";

export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => register(b, await reqLang()));
}
