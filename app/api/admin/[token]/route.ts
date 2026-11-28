import { handle } from "@/lib/http";
import { adminView } from "@/lib/santa";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ token: string }> };
export async function GET(_: Request, { params }: P) {
  const { token } = await params;
  return handle(async () => adminView(token, (await requireUser()).id));
}
