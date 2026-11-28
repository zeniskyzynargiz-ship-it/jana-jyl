const MONTHS_KK = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const MONTHS_RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** "31 желтоқсан, 20:00" in the viewer's own time zone. */
export function fmtWhen(iso: string | Date, lang: "kk" | "ru") {
  const d = new Date(iso);
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return `${d.getDate()} ${(lang === "ru" ? MONTHS_RU : MONTHS_KK)[d.getMonth()]}, ${hm}`;
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function timeLeft(iso: string, lang: "kk" | "ru") {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return lang === "ru" ? "время вышло" : "уақыт бітті";
  const h = Math.floor(ms / 3600_000), m = Math.floor((ms % 3600_000) / 60_000);
  const d = Math.floor(h / 24);
  if (d >= 1) return lang === "ru" ? `${d} дн. ${h % 24} ч.` : `${d} күн ${h % 24} сағ.`;
  return lang === "ru" ? `${h} ч. ${m} мин.` : `${h} сағ. ${m} мин.`;
}

export const fmtCardInput = (raw: string) => raw.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
