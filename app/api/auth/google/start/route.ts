import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { appOrigin, safeNext } from "@/lib/google";

export async function GET(req: Request) {
  const origin = appOrigin(req);
  const next = safeNext(new URL(req.url).searchParams.get("next"));
  if (!process.env.GOOGLE_CLIENT_ID) return NextResponse.redirect(`${origin}/login?error=google_off`);
  const state = randomBytes(16).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  const res = NextResponse.redirect(url.toString());
  res.cookies.set("jjp_oauth", JSON.stringify({ state, next }), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600,
  });
  return res;
}
