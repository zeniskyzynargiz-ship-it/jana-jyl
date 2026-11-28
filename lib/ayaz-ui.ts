export const TIER_LABEL: Record<string, [string, string]> = {
  basic: ["Базалық", "Базовый"],
  pro: ["Про", "Про"],
  premium: ["Премиум", "Премиум"],
};
export const ROLE_LABEL: Record<string, [string, string]> = {
  ayaz: ["Аяз ата", "Дед Мороз"],
  aqshaqar: ["Ақшақар", "Снегурочка"],
  duo: ["Аяз ата мен Ақшақар", "Дед Мороз и Снегурочка"],
};
export const STATUS_LABEL: Record<string, [string, string]> = {
  new: ["Жаңа, жауап күтуде", "Новый, ждёт ответа"],
  accepted: ["Қабылданды ✅", "Принят ✅"],
  declined: ["Бас тартылды", "Отклонён"],
  cancelled: ["Тапсырыс беруші бас тартты", "Отменён заказчиком"],
};

const MONTHS_KK = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
const MONTHS_RU = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export function fmtDay(d: string, lang: "kk" | "ru") {
  const [, m, day] = d.split("-").map(Number);
  return `${day} ${(lang === "ru" ? MONTHS_RU : MONTHS_KK)[m - 1]}`;
}

/** Holiday-season dates a performer can pick: Dec 20 – Jan 10 around the coming New Year. */
export function seasonDays(now = new Date()) {
  const y = now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
  const out: string[] = [];
  const d = new Date(Date.UTC(y, 11, 20));
  const end = Date.UTC(y + 1, 0, 10);
  while (d.getTime() <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export const minPrice = (pk: { price: number }[]) => Math.min(...pk.map((p) => p.price));
