import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { appOrigin } from "@/lib/google";
import { googleUser, startSession } from "@/lib/auth";

export async function GET(req: Request) {
  const origin = appOrigin(req);
  const fail = (why: string) => NextResponse.redirect(`${origin}/login?error=${why}`);
  const params = new URL(req.url).searchParams;
  const jar = await cookies();
  let saved: { state?: string; next?: string } = {};
  try { saved = JSON.parse(jar.get("jjp_oauth")?.value || "{}"); } catch {}
  jar.delete("jjp_oauth");
  if (!params.get("code") || !saved.state || params.get("state") !== saved.state) return fail("google");

  try {
    const tok = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: params.get("code")!,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    }).then((r) => r.json());
    if (!tok.access_token) return fail("google");
    const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tok.access_token}` },
    }).then((r) => r.json());
    if (!info.sub || !info.email || info.email_verified === false) return fail("google");
    const id = await googleUser({ sub: info.sub, email: info.email, name: info.name });
    await startSession(id);
    return NextResponse.redirect(`${origin}${saved.next || "/dashboard"}`);
  } catch (e) {
    console.error(e);
    return fail("google");
  }
}
