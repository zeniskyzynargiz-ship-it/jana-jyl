import { handle } from "@/lib/http";
import { listPerformers } from "@/lib/ayaz";

export async function GET(req: Request) {
  const city = new URL(req.url).searchParams.get("city");
  return handle(() => listPerformers(city));
}
