import { handle, ensureDevice } from "@/lib/http";
import { acceptInvite } from "@/lib/santa";

type P = { params: Promise<{ code: string }> };
export async function POST(_: Request, { params }: P) {
  const { code } = await params;
  const device = await ensureDevice();
  return handle(() => acceptInvite(code, device));
}
