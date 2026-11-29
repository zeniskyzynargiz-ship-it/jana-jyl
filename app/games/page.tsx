"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api } from "@/lib/client";
import { useTr } from "@/lib/lang";
import { GAME_LIST, gameMeta } from "@/lib/games/meta";

type Data = { user: boolean; access: { games: boolean; freeLeft: boolean } | null; rooms: { code: string; game: string | null; players: number }[] };

export default function GamesHome() {
  const tr = useTr();
  const router = useRouter();
  const [d, setD] = useState<Data | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { api<Data>("/api/games").then(setD).catch(() => setD({ user: false, access: null, rooms: [] })); }, []);

  async function create() {
    if (!d?.user) { router.push("/login?next=/games"); return; }
    setBusy(true); setErr("");
    try { const r = await api<{ code: string }>("/api/games", { method: "POST", body: {} }); router.push(`/g/${r.code}`); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }
  const canOpen = !d?.access || d.access.games || d.access.freeLeft;

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 720 }}>
        <div className="card">
          <div style={{ fontSize: 44 }}>🎲🎄</div>
          <h1>{tr("Жаңа жылдық ойындар", "Новогодние игры")}</h1>
          <p className="soft">
            {tr("Бір адам бөлме ашады, қалғандары телефонынан кодпен кіреді. Тіркелу керек емес. Бір бөлмеде ойындарды кезекпен ойнай бересіздер.",
                "Один открывает комнату, остальные входят по коду со своих телефонов. Регистрация не нужна. В одной комнате можно играть в игры по очереди.")}
          </p>
          <div className="actions" style={{ marginTop: 12, flexWrap: "wrap" }}>
            {canOpen ? (
              <button className="btn btn-red" disabled={busy} onClick={create}>{busy ? <span className="spin" /> : <Icon name="plus" />} {tr("Бөлме ашу", "Открыть комнату")}</button>
            ) : (
              <Link href="/pricing" className="btn btn-red"><Icon name="sparkles" /> {tr("Ойындар пакеті: 990 ₸", "Пакет игр: 990 ₸")}</Link>
            )}
          </div>
          {d?.access && !d.access.games && d.access.freeLeft && <p className="small gold" style={{ marginBottom: 0 }}>🎁 {tr("Бірінші бөлме тегін. Кейін ойындар пакеті керек (990 ₸ не «Шексіз» тарифінде).", "Первая комната бесплатно. Дальше нужен пакет игр (990 ₸ или в тарифе «Безлимит»).")}</p>}
          {d?.access && !canOpen && <p className="small soft" style={{ marginBottom: 0 }}>{tr("Тегін бөлме қолданылды. Пакет алған соң шексіз бөлме аша аласыз.", "Бесплатная комната использована. С пакетом можно открывать сколько угодно комнат.")}</p>}
          {err && <div className="err">{err}</div>}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Бөлмеге кіру", "Войти в комнату")}</h2>
          <form onSubmit={(e) => { e.preventDefault(); if (code.length >= 4) router.push(`/g/${code}`); }} style={{ display: "flex", gap: 8 }}>
            <input className="input code-input" style={{ margin: 0 }} maxLength={5} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} placeholder="ABCDE" aria-label={tr("Бөлме коды", "Код комнаты")} />
            <button className="btn btn-ghost" disabled={code.length < 4}><Icon name="arrow" /></button>
          </form>
          {d && d.rooms.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="small soft">{tr("Сіздің бөлмелеріңіз", "Ваши комнаты")}</div>
              <div className="g-people" style={{ marginTop: 6 }}>
                {d.rooms.map((r) => <Link key={r.code} href={`/g/${r.code}`} className="g-pill">{r.code} · {gameMeta(r.game)?.emoji ?? "🏠"} · {r.players} 👤</Link>)}
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h2 style={{ marginTop: 0 }}>{tr("Ойындар", "Игры")}</h2>
          <div className="g-grid">
            {GAME_LIST.map((g) => (
              <div key={g.key} className="g-card">
                <div className="g-emoji">{g.emoji}</div>
                <b>{tr(g.kk, g.ru)}</b>
                <div className="small soft">{tr(`${g.min}+ адам`, `${g.min}+ игроков`)}</div>
                <p className="small" style={{ marginBottom: 0 }}>{tr(g.aboutKk, g.aboutRu)}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
