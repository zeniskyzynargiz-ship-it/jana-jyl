"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { useTr } from "@/lib/lang";

export default function JoinPage() {
  const router = useRouter();
  const tr = useTr();
  const [code, setCode] = useState("");
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (
    <>
      <div className="scene dim" />
      <Header active="join" />
      <main className="narrow">
        <form className="card center" onSubmit={(e) => { e.preventDefault(); if (clean.length >= 4) router.push(clean.length === 7 ? `/e/${clean}` : `/j/${clean}`); }}>
          <h1>{tr("Қатысу коды арқылы кіру", "Вход по коду")}</h1>
          <p className="soft">{tr("Кеш иесі жіберген кодты жазыңыз.", "Введите код, который прислал организатор.")}</p>
          <input className="input code-input" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC123" autoCapitalize="characters" autoComplete="off" aria-label={tr("Код", "Код")} />
          <button className="btn btn-red btn-block mt" disabled={clean.length < 4}><Icon name="arrow" /> {tr("Кіру", "Войти")}</button>
        </form>
      </main>
    </>
  );
}
