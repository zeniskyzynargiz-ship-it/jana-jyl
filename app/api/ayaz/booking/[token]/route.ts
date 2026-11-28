import { handle } from "@/lib/http";
import { getBooking, cancelBooking } from "@/lib/ayaz";

type P = { params: Promise<{ token: string }> };
export async function GET(_: Request, { params }: P) {
  const { token } = await params;
  return handle(() => getBooking(token));
}
export async function DELETE(_: Request, { params }: P) {
  const { token } = await params;
  return handle(() => cancelBooking(token));
}
