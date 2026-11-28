import { handle, body } from "@/lib/http";
import { resetDevice } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ token: string; id: string }> };
// body.clear = true when the name was taken by the wrong person (their data is wiped).
export async function DELETE(req: Request, { params }: P) {
  const { token, id } = await params;
  const b = await body(req);
  return handle(async () => resetDevice(token, (await requireUser()).id, id, b.clear === true));
}
