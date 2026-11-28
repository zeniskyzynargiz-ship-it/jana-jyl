"use client";
import { useRouter } from "next/navigation";
import { useLang } from "@/lib/lang";

export default function LangSwitch() {
  const { lang, setLang } = useLang();
  const router = useRouter();
  return (
    <div className="lang" role="group" aria-label="Тіл / Язык">
      {(["kk", "ru"] as const).map((l) => (
        <button
          key={l}
          type="button"
          className={lang === l ? "on" : ""}
          onClick={() => { setLang(l); router.refresh(); }}
        >
          {l === "kk" ? "Қаз" : "Рус"}
        </button>
      ))}
    </div>
  );
}
