export function appOrigin(req: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") || u.host;
  const proto = req.headers.get("x-forwarded-proto") || u.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Only allow redirects back into this site. */
export function safeNext(n: string | null | undefined) {
  return n && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard";
}
