import { cookies } from "next/headers";
import type { Lang } from "./lang";

export async function serverLang(): Promise<Lang> {
  return (await cookies()).get("jjp_lang")?.value === "ru" ? "ru" : "kk";
}
