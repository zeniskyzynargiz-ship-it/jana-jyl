import { handle, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { createOrder, myBilling } from "@/lib/billing";

export async function GET() {
  return handle(async () => myBilling((await requireUser()).id));
}
export async function POST(req: Request) {
  const b = await body(req);
  return handle(async () => createOrder((await requireUser()).id, b?.product));
}
