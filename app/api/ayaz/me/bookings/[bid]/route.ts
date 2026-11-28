import { handle, body } from "@/lib/http";
import { setBookingStatus } from "@/lib/ayaz";
import { requireUser } from "@/lib/auth";

type P = { params: Promise<{ bid: string }> };
export async function POST(req: Request, { params }: P) {
  const { bid } = await params;
  const b = await body(req);
  return handle(async () => setBookingStatus((await requireUser()).id, bid, b.status));
}
