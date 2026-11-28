import { currentUser } from "@/lib/auth";
import { getMessageImage } from "@/lib/jomart";

type P = { params: Promise<{ code: string; mid: string }> };
export async function GET(_: Request, { params }: P) {
  const { code, mid } = await params;
  const u = await currentUser();
  const r = u && /^\d+$/.test(mid) ? await getMessageImage(code, u.id, mid) : null;
  const m = r?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), { headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=3600" } });
}
