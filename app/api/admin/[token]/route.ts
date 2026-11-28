import { handle } from "@/lib/http";
import { adminView } from "@/lib/santa";

type P = { params: Promise<{ token: string }> };
export async function GET(_: Request, { params }: P) {
  const { token } = await params;
  return handle(() => adminView(token));
}
