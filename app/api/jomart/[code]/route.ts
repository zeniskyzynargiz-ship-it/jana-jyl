import { handle, getDevice } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { viewJomart } from "@/lib/jomart";

type P = { params: Promise<{ code: string }> };
export async function GET(_: Request, { params }: P) {
  const { code } = await params;
  return handle(async () => viewJomart(code, (await currentUser())?.id ?? null, await getDevice()));
}
