import { handle } from "@/lib/http";
import { endSession } from "@/lib/auth";

export async function POST() {
  return handle(() => endSession());
}
