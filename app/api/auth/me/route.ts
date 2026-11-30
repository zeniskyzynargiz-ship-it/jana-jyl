import { handle } from "@/lib/http";
import { currentUser, googleEnabled } from "@/lib/auth";
import { mailEnabled } from "@/lib/mail";
import { isAdminRequest } from "@/lib/panel";

export async function GET() {
  return handle(async () => {
    const user = await currentUser();
    return { user, admin: await isAdminRequest(), google: googleEnabled(), mail: mailEnabled() };
  });
}
