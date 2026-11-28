import { handle } from "@/lib/http";
import { currentUser, googleEnabled } from "@/lib/auth";
import { mailEnabled } from "@/lib/mail";

export async function GET() {
  return handle(async () => ({ user: await currentUser(), google: googleEnabled(), mail: mailEnabled() }));
}
