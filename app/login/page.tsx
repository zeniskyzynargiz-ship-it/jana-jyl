"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";

type Mode = "login" | "register" | "verify" | "forgot" | "reset";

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

const LATIN_OK = /^[\x21-\x7E]*$/;

function PasswordFields(props: {
  pw: string; setPw: (s: string) => void; pw2: string; setPw2: (s: string) => void; label: string;
}) {
  const tr = useTr();
  const [show, setShow] = useState(false);
  const bad = props.pw.length > 0 && !LATIN_OK.test(props.pw);
  const mismatch = props.pw2.length > 0 && props.pw !== props.pw2;
  return (
    <>
      <label className="f" htmlFor="pw">{props.label}</label>
      <div className="pwbox">
        <input id="pw" className="input" type={show ? "text" : "password"} required minLength={6} value={props.pw}
          onChange={(e) => props.setPw(e.target.value)} autoComplete="new-password"
          placeholder={tr("кемінде 6 таңба, латынша", "минимум 6 символов, латиницей")} />
        <button type="button" className="pweye" onClick={() => setShow(!show)} aria-label={tr("Көрсету", "Показать")}>{show ? "🙈" : "👁"}</button>
      </div>
      {bad && <div className="hint-bad">{tr("Тек латын әріптері, сандар және белгілер (бос орынсыз). Пернетақтаны EN-ге ауыстырыңыз.", "Только латинские буквы, цифры и символы (без пробелов). Переключите клавиатуру на EN.")}</div>}
      <label className="f" htmlFor="pw2">{tr("Құпиясөзді қайталаңыз", "Повторите пароль")}</label>
      <input id="pw2" className="input" type={show ? "text" : "password"} required value={props.pw2}
        onChange={(e) => props.setPw2(e.target.value)} autoComplete="new-password" />
      {mismatch && <div className="hint-bad">{tr("Құпиясөздер сәйкес келмейді", "Пароли не совпадают")}</div>}
    </>
  );
}

function LoginInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const tr = useTr();
  const next = sp.get("next")?.startsWith("/") ? sp.get("next")! : "/dashboard";
  const [mode, setMode] = useState<Mode>(sp.get("mode") === "register" ? "register" : "login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const [err, setErr] = useState(sp.get("error") === "google" ? tr("Google арқылы кіру сәтсіз болды. Қайталап көріңіз.", "Не удалось войти через Google. Попробуйте ещё раз.") : "");
  const [google, setGoogle] = useState(false);
  const [mail, setMail] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((d) => {
      if (d.user) router.replace(next);
      setGoogle(!!d.google);
      setMail(!!d.mail);
    }).catch(() => {});
  }, [next, router]);

  const go = (m: Mode) => { setMode(m); setErr(""); setInfo(""); setCode(""); };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setInfo("");
    try {
      if (mode === "login" || mode === "register") {
        const r = await api<{ verify?: boolean }>(`/api/auth/${mode}`, { method: "POST", body: { name, email, password: pw, password2: pw2 } });
        if (r.verify) { go("verify"); setInfo(tr(`${email} поштасына 6 таңбалы код жібердік.`, `Мы отправили 6-значный код на ${email}.`)); }
        else router.replace(next);
      } else if (mode === "verify") {
        await api("/api/auth/verify", { method: "POST", body: { email, code } });
        router.replace(next);
      } else if (mode === "forgot") {
        await api("/api/auth/forgot", { method: "POST", body: { email } });
        setPw(""); setPw2(""); go("reset");
        setInfo(tr(`Бұл пошта тіркелген болса, ${email} адресіне код келеді.`, `Если эта почта зарегистрирована, на ${email} придёт код.`));
      } else if (mode === "reset") {
        await api("/api/auth/reset", { method: "POST", body: { email, code, password: pw, password2: pw2 } });
        router.replace(next);
      }
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function resend() {
    setErr(""); setInfo("");
    try {
      await api(mode === "reset" ? "/api/auth/forgot" : "/api/auth/resend", { method: "POST", body: { email } });
      setInfo(tr("Жаңа код жіберілді. Спам папкасын да қараңыз.", "Новый код отправлен. Проверьте и папку «Спам»."));
    } catch (e: any) { setErr(e.message); }
  }

  const codeInput = (
    <>
      <label className="f" htmlFor="code">{tr("Поштаға келген код", "Код из письма")}</label>
      <input id="code" className="input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
        value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="000000" required />
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
        <button type="button" className="linkbtn" onClick={resend}>{tr("Кодты қайта жіберу", "Отправить код ещё раз")}</button>
        <button type="button" className="linkbtn" onClick={() => go(mode === "reset" ? "forgot" : "register")}>{tr("Поштаны өзгерту", "Изменить почту")}</button>
      </div>
    </>
  );

  const titles: Record<Mode, string> = {
    login: "", register: "",
    verify: tr("Поштаны растау", "Подтверждение почты"),
    forgot: tr("Құпиясөзді қалпына келтіру", "Восстановление пароля"),
    reset: tr("Жаңа құпиясөз", "Новый пароль"),
  };
  const submitLabel: Record<Mode, string> = {
    login: tr("Кіру", "Войти"),
    register: tr("Тіркелу", "Зарегистрироваться"),
    verify: tr("Растау", "Подтвердить"),
    forgot: tr("Код жіберу", "Отправить код"),
    reset: tr("Сақтап, кіру", "Сохранить и войти"),
  };

  return (
    <form className="card" onSubmit={submit}>
      {mode === "login" || mode === "register" ? (
        <>
          <div className="tabs">
            <button type="button" className={mode === "login" ? "on" : ""} onClick={() => go("login")}>{tr("Кіру", "Вход")}</button>
            <button type="button" className={mode === "register" ? "on" : ""} onClick={() => go("register")}>{tr("Тіркелу", "Регистрация")}</button>
          </div>
          <p className="soft small" style={{ marginTop: 14 }}>
            {mode === "register"
              ? tr("Кеш ашу үшін аккаунт керек. Бір поштаға бір ғана аккаунт ашылады.", "Чтобы создать праздник, нужен аккаунт. На одну почту — один аккаунт.")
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
        </>
      ) : (
        <>
          <button type="button" className="linkbtn" onClick={() => go("login")}>← {tr("Артқа", "Назад")}</button>
          <h1 style={{ marginTop: 6 }}>{titles[mode]}</h1>
        </>
      )}

      {info && <div className="note" style={{ marginTop: 10 }}>{info}</div>}

      {mode === "register" && (
        <>
          <label className="f" htmlFor="nm">{tr("Атыңыз", "Ваше имя")}</label>
          <input id="nm" className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </>
      )}

      {(mode === "login" || mode === "register" || mode === "forgot") && (
        <>
          <label className="f" htmlFor="em">{tr("Электрондық пошта", "Электронная почта")}</label>
          <input id="em" className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value.trim())} autoComplete="email" placeholder="name@gmail.com" />
        </>
      )}

      {mode === "login" && (
        <>
          <label className="f" htmlFor="pwl">{tr("Құпиясөз", "Пароль")}</label>
          <input id="pwl" className="input" type="password" required value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
          {mail && (
            <div style={{ textAlign: "right", marginTop: 6 }}>
              <button type="button" className="linkbtn" onClick={() => go("forgot")}>{tr("Құпиясөзді ұмыттыңыз ба?", "Забыли пароль?")}</button>
            </div>
          )}
        </>
      )}

      {mode === "register" && <PasswordFields pw={pw} setPw={setPw} pw2={pw2} setPw2={setPw2} label={tr("Құпиясөз", "Пароль")} />}
      {mode === "verify" && codeInput}
      {mode === "reset" && (
        <>
          {codeInput}
          <PasswordFields pw={pw} setPw={setPw} pw2={pw2} setPw2={setPw2} label={tr("Жаңа құпиясөз", "Новый пароль")} />
        </>
      )}

      {err && <div className="err">{err}</div>}
      <button className="btn btn-red btn-block mt"
        disabled={busy || ((mode === "register" || mode === "reset") && (pw !== pw2 || !LATIN_OK.test(pw)))}>
        {busy ? <span className="spin" /> : <Icon name="arrow" />} {submitLabel[mode]}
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
