import { randomBytes, randomInt } from "crypto";

// No 0/O/1/I/L to avoid confusion when typed from a phone.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function inviteCode(len = 6) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export function secretToken(bytes = 24) {
  return randomBytes(bytes).toString("base64url");
}

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
