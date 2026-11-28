import Link from "next/link";
import LogoMark from "./Logo";
import Icon from "./Icon";

export default function Header({ active }: { active?: string }) {
  return (
    <header className="header">
      <Link href="/" className="logo"><LogoMark /> Jaña Jyl Party</Link>
      <nav className="nav">
        <Link href="/" className={active === "home" ? "active" : ""}>Басты бет</Link>
        <Link href="/#features">Мүмкіндіктер</Link>
        <Link href="/#how">Қалай жұмыс істейді?</Link>
        <Link href="/join" className={active === "join" ? "active" : ""}>Кодпен кіру</Link>
      </nav>
      <Link href="/create" className="btn btn-red btn-sm">Бастау <Icon name="arrow" size={16} /></Link>
    </header>
  );
}
