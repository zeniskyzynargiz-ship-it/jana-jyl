/** Tariffs. Shared by server (prices, what a purchase grants) and client (labels). */
export type Product = { key: string; amount: number; joins?: number; unlimitedDays?: number; games?: boolean; kk: string; ru: string; noteKk: string; noteRu: string };

export const PRODUCTS: Product[] = [
  { key: "join1", amount: 300, joins: 1, kk: "1 Жомарт Санта", ru: "1 Щедрый Санта", noteKk: "Бір Сантаға қосылу", noteRu: "Участие в одном Санте" },
  { key: "join3", amount: 700, joins: 3, kk: "3 Жомарт Санта", ru: "3 Щедрых Санты", noteKk: "Үш Сантаға қосылу", noteRu: "Участие в трёх Сантах" },
  { key: "join5", amount: 1000, joins: 5, kk: "5 Жомарт Санта", ru: "5 Щедрых Сант", noteKk: "Бес Сантаға қосылу", noteRu: "Участие в пяти Сантах" },
  { key: "unlimited", amount: 2490, unlimitedDays: 365, games: true, kk: "Шексіз + ойындар", ru: "Безлимит + игры", noteKk: "Барлық Сантаға 1 жыл бойы қосылу және барлық жаңа жылдық ойындар тегін", noteRu: "Участие во всех Сантах в течение года и все новогодние игры бесплатно" },
  { key: "games", amount: 990, games: true, kk: "Жаңа жылдық ойындар", ru: "Новогодние игры", noteKk: "Мафия, Тыңшы, Сөзді түсіндір, Викторина, Шындық не тапсырма: шексіз бөлме ашу", noteRu: "Мафия, Шпион, Объясни слово, Викторина, Правда или задание: сколько угодно комнат" },
];
export const productByKey = (k: unknown) => PRODUCTS.find((p) => p.key === k);

export const ORDER_HOURS = 4;
/** Admin's WhatsApp, international format without "+". */
export const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP || "77764831712").replace(/\D/g, "");
