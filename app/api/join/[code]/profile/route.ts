import { handle, body, getDevice } from "@/lib/http";
import { saveProfile } from "@/lib/santa";

type P = { params: Promise<{ code: string }> };
export async function PUT(req: Request, { params }: P) {
  const { code } = await params;
  const b = await body(req);
  const device = await getDevice();
  return handle(() => saveProfile(code, device, b));
}
