"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";

export default function AdminLogin() {
  const tr = useTr();
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await api("/api/panel/login", { method: "POST", body: { login, password } }); router.replace("/panel"); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 420 }}>
        <form className="card" onSubmit={submit}>
          <h1 style={{ marginTop: 0 }}>👑 {tr("Админ кіруі", "Вход администратора")}</h1>
          <label className="f" htmlFor="al">{tr("Логин", "Логин")}</label>
          <input id="al" className="input" autoComplete="username" autoCapitalize="none" required value={login} onChange={(e) => setLogin(e.target.value)} />
          <label className="f" htmlFor="ap">{tr("Құпиясөз", "Пароль")}</label>
          <input id="ap" className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {err && <div className="err">{err}</div>}
          <button className="btn btn-red btn-block mt" disabled={busy}>{busy ? <span className="spin" /> : <Icon name="arrow" />} {tr("Кіру", "Войти")}</button>
        </form>
      </main>
    </>
  );
}
