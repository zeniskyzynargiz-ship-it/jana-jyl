"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function LoginInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const tr = useTr();
  const next = sp.get("next")?.startsWith("/") ? sp.get("next")! : "/dashboard";
  const [mode, setMode] = useState<"login" | "register">(sp.get("mode") === "register" ? "register" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(sp.get("error") === "google" ? tr("Google арқылы кіру сәтсіз болды. Қайталап көріңіз.", "Не удалось войти через Google. Попробуйте ещё раз.") : "");
  const [google, setGoogle] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((d) => {
      if (d.user) router.replace(next);
      setGoogle(!!d.google);
    }).catch(() => {});
  }, [next, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await api(`/api/auth/${mode}`, { method: "POST", body: { name, email, password: pw } });
      router.replace(next);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }

  return (
    <form className="card" onSubmit={submit}>
      <div className="tabs">
        <button type="button" className={mode === "login" ? "on" : ""} onClick={() => { setMode("login"); setErr(""); }}>{tr("Кіру", "Вход")}</button>
        <button type="button" className={mode === "register" ? "on" : ""} onClick={() => { setMode("register"); setErr(""); }}>{tr("Тіркелу", "Регистрация")}</button>
      </div>
      <p className="soft small" style={{ marginTop: 14 }}>
        {mode === "register"
          ? tr("Кеш ашу үшін аккаунт керек. Сонда барлық кештеріңіз бір жерде сақталады.", "Чтобы создать праздник, нужен аккаунт. Все ваши праздники будут в одном месте.")
          : tr("Кештеріңізді басқару үшін аккаунтыңызға кіріңіз.", "Войдите, чтобы управлять своими праздниками.")}
      </p>

      {google && (
        <>
          <a className="btn btn-ghost btn-block" href={`/api/auth/google/start?next=${encodeURIComponent(next)}`} style={{ background: "#fff", color: "#1f1f1f" }}>
            <GoogleIcon /> {tr("Google арқылы кіру", "Войти через Google")}
          </a>
          <div className="or"><span>{tr("немесе поштамен", "или по почте")}</span></div>
        </>
      )}

      {mode === "register" && (
        <>
          <label className="f" htmlFor="nm">{tr("Атыңыз", "Ваше имя")}</label>
          <input id="nm" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </>
      )}
      <label className="f" htmlFor="em">{tr("Электрондық пошта", "Электронная почта")}</label>
      <input id="em" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="name@gmail.com" />
      <label className="f" htmlFor="pw">{tr("Құпиясөз", "Пароль")}</label>
      <input id="pw" className="input" type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)}
        autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? tr("кемінде 6 таңба", "минимум 6 символов") : ""} />
      {err && <div className="err">{err}</div>}
      <button className="btn btn-red btn-block mt" disabled={busy}>
        {busy ? <span className="spin" /> : <Icon name="arrow" />} {mode === "login" ? tr("Кіру", "Войти") : tr("Тіркелу", "Зарегистрироваться")}
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 480 }}>
        <Suspense fallback={<div className="card center"><span className="spin" /></div>}>
          <LoginInner />
        </Suspense>
      </main>
    </>
  );
}
