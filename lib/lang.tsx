"use client";
import { createContext, useCallback, useContext, useState } from "react";

export type Lang = "kk" | "ru";
export const LANG_COOKIE = "jjp_lang";

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "kk", setLang: () => {} });

export function LangProvider({ initial, children }: { initial: Lang; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.cookie = `${LANG_COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 400}; samesite=lax`;
    document.documentElement.lang = l;
  }, []);
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export function useLang() {
  return useContext(Ctx);
}

/** tr("қазақша", "по-русски") */
export function useTr() {
  const { lang } = useContext(Ctx);
  return useCallback((kk: string, ru: string) => (lang === "ru" ? ru : kk), [lang]);
}
