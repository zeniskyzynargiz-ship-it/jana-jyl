import { handle, getDevice } from "@/lib/http";
import { releaseName } from "@/lib/santa";

type P = { params: Promise<{ code: string }> };
export async function POST(_: Request, { params }: P) {
  const { code } = await params;
  const device = await getDevice();
  return handle(() => releaseName(code, device));
}
