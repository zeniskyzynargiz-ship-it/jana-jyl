import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { cancelOrder } from "@/lib/billing";

type P = { params: Promise<{ id: string }> };
export async function DELETE(_: Request, { params }: P) {
  const { id } = await params;
  return handle(async () => cancelOrder((await requireUser()).id, id));
}
