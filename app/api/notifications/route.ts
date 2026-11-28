import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { markAllRead, myNotifications } from "@/lib/notify";

export async function GET() {
  return handle(async () => myNotifications((await requireUser()).id));
}
export async function POST() {
  return handle(async () => markAllRead((await requireUser()).id));
}
