import { getPhoto } from "@/lib/ayaz";

type P = { params: Promise<{ id: string }> };
export async function GET(_: Request, { params }: P) {
  const { id } = await params;
  const photo = /^\d+$/.test(id) ? await getPhoto(id) : null;
  const m = photo?.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "Content-Type": m[1], "Cache-Control": "public, max-age=300" },
  });
}
