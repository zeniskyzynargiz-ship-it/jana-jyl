import { headers } from "next/headers";
import { handle, body } from "@/lib/http";
import { adminLogin, adminLogout } from "@/lib/panel";

export async function POST(req: Request) {
  const b = await body(req);
  const h = await headers();
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || "local";
  return handle(() => adminLogin(b, ip));
}
export async function DELETE() {
  return handle(() => adminLogout());
}
