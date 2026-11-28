import { handle } from "@/lib/http";
import { getPerformer } from "@/lib/ayaz";

type P = { params: Promise<{ id: string }> };
export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  return handle(() => getPerformer(id));
}
