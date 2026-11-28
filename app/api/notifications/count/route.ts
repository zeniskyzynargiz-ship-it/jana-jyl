import { handle } from "@/lib/http";
import { currentUser } from "@/lib/auth";
import { flushMail, unreadCount } from "@/lib/notify";

export async function GET() {
  return handle(async () => {
    const u = await currentUser();
    if (!u) return { unread: 0 };
    await flushMail(5);
    return unreadCount(u.id);
  });
}
