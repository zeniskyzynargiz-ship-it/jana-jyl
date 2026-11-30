import { handle, body, getDevice } from "@/lib/http";
import { saveWishes } from "@/lib/santa";

type P = { params: Promise<{ code: string }> };
export async function PUT(req: Request, { params }: P) {
  const { code } = await params;
  const b = await body(req);
  const device = await getDevice();
  return handle(() => saveWishes(code, device, b.wishes, b.anyGift));
}
