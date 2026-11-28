import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { AppError } from "./santa";
import { secretToken } from "./codes";
import { toRu } from "./errors-ru";

export async function reqLang(): Promise<"kk" | "ru"> {
  return (await cookies()).get("jjp_lang")?.value === "ru" ? "ru" : "kk";
}

async function msg(kk: string) {
  return (await cookies()).get("jjp_lang")?.value === "ru" ? toRu(kk) : kk;
}

export const DEVICE_COOKIE = "jjp_device";

export async function handle(fn: () => Promise<unknown>) {
  try {
    const data = await fn();
    return NextResponse.json(data ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AppError)
      return NextResponse.json({ error: await msg(e.message), code: e.code }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: await msg("Серверде қате шықты. Сәлден соң қайталап көріңіз.") }, { status: 500 });
  }
}

export async function getDevice(): Promise<string | null> {
  return (await cookies()).get(DEVICE_COOKIE)?.value ?? null;
}

/** Returns the device id, creating a long-lived cookie when missing. */
export async function ensureDevice(): Promise<string> {
  const jar = await cookies();
  let d = jar.get(DEVICE_COOKIE)?.value;
  if (!d) {
    d = secretToken(18);
    jar.set(DEVICE_COOKIE, d, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 400,
    });
  }
  return d;
}

export async function body(req: Request): Promise<any> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
