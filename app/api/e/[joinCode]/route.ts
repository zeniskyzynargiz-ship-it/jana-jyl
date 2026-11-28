import { handle, getDevice } from "@/lib/http";
import { publicEvent } from "@/lib/santa";

type P = { params: Promise<{ joinCode: string }> };
export async function GET(_: Request, { params }: P) {
  const { joinCode } = await params;
  const device = await getDevice();
  return handle(() => publicEvent(joinCode, device));
}
