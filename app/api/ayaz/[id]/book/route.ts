import { handle, body } from "@/lib/http";
import { createBooking } from "@/lib/ayaz";

type P = { params: Promise<{ id: string }> };
export async function POST(req: Request, { params }: P) {
  const { id } = await params;
  const b = await body(req);
  return handle(() => createBooking(id, b));
}
