import { handle, getDevice } from "@/lib/http";
import { participantView } from "@/lib/santa";

type P = { params: Promise<{ code: string }> };
export async function GET(_: Request, { params }: P) {
  const { code } = await params;
  const device = await getDevice();
  return handle(() => participantView(code, device));
}
