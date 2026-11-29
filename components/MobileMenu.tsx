"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import LogoMark from "./Logo";
import LangSwitch from "./LangSwitch";
import { useTr } from "@/lib/lang";

type Item = { href?: string; icon: string; kk: string; ru: string; soon?: boolean; auth?: boolean; admin?: boolean };

const ITEMS: Item[] = [
  { href: "/", icon: "sparkles", kk: "Басты бет", ru: "Главная" },
  { href: "/create", icon: "gift", kk: "Құпия Санта ашу", ru: "Создать Тайного Санту" },
  { href: "/join", icon: "users", kk: "Кодпен кіру", ru: "Вход по коду" },
  { href: "/dashboard", icon: "trophy", kk: "Менің кештерім", ru: "Мои праздники", auth: true },
  { href: "/jomart", icon: "gift", kk: "Жомарт Санта", ru: "Щедрый Санта" },
  { href: "/pricing", icon: "sparkles", kk: "Тарифтер", ru: "Тарифы" },
  { href: "/ayaz", icon: "bell", kk: "Аяз ата шақыру", ru: "Пригласить Деда Мороза" },
  { href: "/ayaz/me", icon: "users", kk: "Аяз ата / Ақшақар болу", ru: "Стать Дедом Морозом / Снегурочкой" },
  { icon: "sparkles", kk: "Сыйлық ұсыныстары", ru: "Идеи подарков", soon: true },
  { href: "/games", icon: "game", kk: "Жаңа жылдық ойындар", ru: "Новогодние игры" },
];

export default function MobileMenu() {
  const tr = useTr();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<{ name: string | null; email: string } | null>(null);
  const [admin, setAdmin] = useState(false);

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((d) => { setUser(d.user ?? null); setAdmin(!!d.admin); }).catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setOpen(false);
    router.replace("/");
    router.refresh();
  }

  return (
    <>
      <button type="button" className="burger" aria-label={tr("Мәзір", "Меню")} aria-expanded={open} onClick={() => setOpen(true)}>
        <span /><span /><span />
      </button>
      <div className={`drawer-bg ${open ? "open" : ""}`} onClick={() => setOpen(false)} aria-hidden={!open} />
      <aside className={`drawer ${open ? "open" : ""}`} aria-hidden={!open}>
        <div className="drawer-head">
          <span className="logo"><LogoMark size={30} /> Jaña Jyl Party</span>
          <button type="button" className="drawer-x" aria-label={tr("Жабу", "Закрыть")} onClick={() => setOpen(false)}>✕</button>
        </div>
        {user && (
          <div className="drawer-user">
            <b>{user.name || tr("Кабинет", "Кабинет")}</b>
            <span className="small muted">{user.email}</span>
          </div>
        )}
        <nav className="drawer-nav">
          {[...ITEMS, ...(admin ? [{ href: "/panel", icon: "trophy", kk: "Админ кабинеті", ru: "Админ-кабинет" } as Item] : [])].filter((i) => !i.auth || user).map((i) =>
            i.soon ? (
              <div key={i.kk} className="drawer-item soon-item">
                <Icon name={i.icon} size={20} /> <span>{tr(i.kk, i.ru)}</span>
                <em>{tr("Жақында", "Скоро")}</em>
              </div>
            ) : (
              <Link key={i.kk} href={i.href!} className={`drawer-item ${path === i.href ? "on" : ""}`}>
                <Icon name={i.icon} size={20} /> <span>{tr(i.kk, i.ru)}</span>
              </Link>
            )
          )}
        </nav>
        <div className="drawer-foot">
          <LangSwitch />
          {user ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout}>{tr("Шығу", "Выйти")}</button>
          ) : (
            <Link href="/login" className="btn btn-red btn-sm">{tr("Кіру", "Войти")}</Link>
          )}
        </div>
      </aside>
    </>
  );
}
