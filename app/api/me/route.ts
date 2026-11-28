import { handle, getDevice } from "@/lib/http";
import { myInvites } from "@/lib/santa";

export async function GET() {
  const device = await getDevice();
  return handle(async () => ({ invites: await myInvites(device) }));
}
