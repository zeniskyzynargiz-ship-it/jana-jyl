"use client";
import Link from "next/link";
import LogoMark from "./Logo";
import UserMenu from "./UserMenu";
import LangSwitch from "./LangSwitch";
import MobileMenu from "./MobileMenu";
import NotifyBell from "./NotifyBell";
import { useTr } from "@/lib/lang";

export default function Header({ active }: { active?: string }) {
  const tr = useTr();
  return (
    <header className="header">
      <div className="hleft">
        <MobileMenu />
        <Link href="/" className="logo"><LogoMark /> <span className="logo-text">Jaña Jyl Party</span></Link>
      </div>
      <nav className="nav">
        <Link href="/" className={active === "home" ? "active" : ""}>{tr("Басты бет", "Главная")}</Link>
        <Link href="/#features">{tr("Мүмкіндіктер", "Возможности")}</Link>
        <Link href="/#how">{tr("Қалай жұмыс істейді?", "Как это работает?")}</Link>
        <Link href="/ayaz">{tr("Аяз ата", "Дед Мороз")}</Link>
        <Link href="/join" className={active === "join" ? "active" : ""}>{tr("Кодпен кіру", "Вход по коду")}</Link>
      </nav>
      <div className="hright">
        <span className="hide-mobile"><LangSwitch /></span>
        <NotifyBell />
        <UserMenu />
      </div>
    </header>
  );
}
