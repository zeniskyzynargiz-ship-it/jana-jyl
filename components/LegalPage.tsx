"use client";
import Link from "next/link";
import Header from "@/components/Header";
import { useTr } from "@/lib/lang";

export type Section = { kk: [string, string]; ru: [string, string] };

export default function LegalPage({ title, sections }: { title: [string, string]; sections: Section[] }) {
  const tr = useTr();
  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 680 }}>
        <div className="card">
          <h1 style={{ marginTop: 0 }}>{tr(title[0], title[1])}</h1>
          {sections.map((s, i) => (
            <div key={i}>
              <h2 style={{ fontSize: 18 }}>{tr(s.kk[0], s.ru[0])}</h2>
              <p className="soft">{tr(s.kk[1], s.ru[1])}</p>
            </div>
          ))}
          <p className="small soft">{tr("Жаңартылды: 2026 жылғы 29 қараша", "Обновлено: 29 ноября 2026 г.")}</p>
          <Link href="/" className="btn btn-ghost">{tr("Басты бет", "Главная")}</Link>
        </div>
      </main>
    </>
  );
}
