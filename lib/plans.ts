/** Tariffs. Shared by server (prices, what a purchase grants) and client (labels). */
export type Product = {
  key: string; amount: number; joins?: number; santaOpens?: number; jomartOpens?: number; unlimitedDays?: number; games?: boolean;
  hidden?: boolean; kk: string; ru: string; noteKk: string; noteRu: string;
};

export const PRODUCTS: Product[] = [
  { key: "santa", amount: 490, santaOpens: 1, games: true, kk: "Құпия Санта ашу", ru: "Открыть Тайного Санту",
    noteKk: "Достарыңызға 1 Құпия Санта ашу + барлық жаңа жылдық ойындар шексіз", noteRu: "1 Тайный Санта для друзей + все новогодние игры без ограничений" },
  { key: "jomart", amount: 990, jomartOpens: 1, santaOpens: 1, games: true, kk: "Жомарт Санта + Құпия Санта", ru: "Щедрый + Тайный Санта",
    noteKk: "1 Жомарт Санта ашу (⭐3 керек) + Жомарт Санталарға қатысу + 1 Құпия Санта + ойындар", noteRu: "1 Щедрый Санта (нужно ⭐3) + участие в Щедрых Сантах + 1 Тайный Санта + игры" },
  { key: "unlimited", amount: 2490, unlimitedDays: 365, games: true, kk: "Бәрі шексіз", ru: "Всё без ограничений",
    noteKk: "1 жыл бойы бәрі шексіз: Санта ашу, Жомартқа қатысу, ойындар", noteRu: "Год без ограничений: открывать Санты, участвовать в Щедрых, игры" },
  // retired tariffs: kept so codes bought earlier can still be activated
  { key: "join1", amount: 300, joins: 1, hidden: true, kk: "1 Жомарт Санта", ru: "1 Щедрый Санта", noteKk: "", noteRu: "" },
  { key: "join3", amount: 700, joins: 3, hidden: true, kk: "3 Жомарт Санта", ru: "3 Щедрых Санты", noteKk: "", noteRu: "" },
  { key: "join5", amount: 1000, joins: 5, hidden: true, kk: "5 Жомарт Санта", ru: "5 Щедрых Сант", noteKk: "", noteRu: "" },
  { key: "games", amount: 990, games: true, hidden: true, kk: "Жаңа жылдық ойындар", ru: "Новогодние игры", noteKk: "", noteRu: "" },
];
export const productByKey = (k: unknown) => PRODUCTS.find((p) => p.key === k);

export const ORDER_HOURS = 72;
/** Admin's WhatsApp, international format without "+". */
export const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP || "77056371337").replace(/\D/g, "");
