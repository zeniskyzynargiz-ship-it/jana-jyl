export const TIER_LABEL: Record<string, [string, string]> = {
  basic: ["Базалық", "Базовый"],
  pro: ["Про", "Про"],
  premium: ["Люкс", "Люкс"],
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

/** Template building blocks for a package. Keys are stored; labels are shown in the viewer's language. */
export const FEATURES: { key: string; icon: string; kk: string; ru: string }[] = [
  { key: "gifts", icon: "🎁", kk: "Сыйлықтарды тапсыру", ru: "Вручение подарков" },
  { key: "poems", icon: "🎤", kk: "Өлең мен ән", ru: "Стихи и песни" },
  { key: "games", icon: "🎲", kk: "Ойындар мен жұмбақтар", ru: "Игры и загадки" },
  { key: "dance", icon: "💃", kk: "Шырша айналу, би", ru: "Хоровод, танцы" },
  { key: "snow", icon: "❄️", kk: "Ақшақармен бірге", ru: "Вместе со Снегурочкой" },
  { key: "photo", icon: "📸", kk: "Фотосессия", ru: "Фотосессия" },
  { key: "video", icon: "🎥", kk: "Видео құттықтау", ru: "Видеопоздравление" },
  { key: "letter", icon: "✉️", kk: "Аяз атаның хаты", ru: "Письмо от Деда Мороза" },
  { key: "magic", icon: "🪄", kk: "Сиқыр шоу", ru: "Фокусы" },
  { key: "bubbles", icon: "🫧", kk: "Көпіршік шоу", ru: "Шоу мыльных пузырей" },
  { key: "sweets", icon: "🍬", kk: "Тәтті сыйлық", ru: "Сладкий подарок" },
  { key: "adults", icon: "🥂", kk: "Үлкендерге де бағдарлама", ru: "Программа и для взрослых" },
];
export const FEATURE_KEYS = FEATURES.map((f) => f.key);
export const MINUTES = [15, 20, 30, 45, 60, 90];

/** Starting template for a new performer, so the form is never empty. */
export const TEMPLATE: Record<string, { minutes: number; features: string[] }> = {
  basic: { minutes: 15, features: ["gifts", "poems"] },
  pro: { minutes: 30, features: ["gifts", "poems", "games", "dance", "photo"] },
  premium: { minutes: 45, features: ["gifts", "poems", "games", "dance", "snow", "photo", "video", "letter"] },
};
