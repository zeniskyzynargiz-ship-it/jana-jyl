"use client";
import Link from "next/link";
import Header from "@/components/Header";
import { useTr } from "@/lib/lang";

export default function NotFound() {
  const tr = useTr();
  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        <div className="card center">
          <div style={{ fontSize: 48 }}>❄️</div>
          <h1>{tr("Бет табылмады", "Страница не найдена")}</h1>
          <Link href="/" className="btn btn-red mt">{tr("Басты бетке", "На главную")}</Link>
        </div>
      </main>
    </>
  );
}
