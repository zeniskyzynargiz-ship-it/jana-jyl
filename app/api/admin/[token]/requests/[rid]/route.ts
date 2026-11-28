import { handle } from "@/lib/http";
import { closeRequest } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ token: string; rid: string }> };
export async function DELETE(_: Request, { params }: P) {
  const { token, rid } = await params;
  return handle(async () => closeRequest(token, (await requireUser()).id, rid));
}
