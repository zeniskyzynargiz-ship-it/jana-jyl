import { handle } from "@/lib/http";
import { currentUser, googleEnabled } from "@/lib/auth";

export async function GET() {
  return handle(async () => ({ user: await currentUser(), google: googleEnabled() }));
}
