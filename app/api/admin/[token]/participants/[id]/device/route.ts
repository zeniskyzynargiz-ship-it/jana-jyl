import { handle } from "@/lib/http";
import { resetDevice } from "@/lib/santa";

type P = { params: Promise<{ token: string; id: string }> };
export async function DELETE(_: Request, { params }: P) {
  const { token, id } = await params;
  return handle(() => resetDevice(token, id));
}
