import { randomInt } from "crypto";

/**
 * Builds a single random gift cycle: everyone gives to exactly one person,
 * everyone receives from exactly one person, nobody gets themselves and
 * there are no closed pairs (A→B, B→A) when there are 3+ people.
 */
export function drawCycle<T>(ids: T[]): Array<{ giver: T; receiver: T }> {
  if (ids.length < 3) throw new Error("Кемінде 3 қатысушы керек");
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.map((giver, i) => ({ giver, receiver: a[(i + 1) % a.length] }));
}
