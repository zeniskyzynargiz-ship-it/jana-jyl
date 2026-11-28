"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import Header from "@/components/Header";
import { api, tenge } from "@/lib/client";
import { useLang, useTr } from "@/lib/lang";
import { STATUS_LABEL, TIER_LABEL, fmtDay } from "@/lib/ayaz-ui";

type Booking = {
  tier: string; price: number; day: string; slot: string; name: string; address: string; note: string | null; status: string; items: string;
  performer: { id: string; name: string; phone: string; city: string; hasPhoto: boolean };
};

export default function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const tr = useTr();
  const { lang } = useLang();
  const [b, setB] = useState<Booking | null>(null);
  const [missing, setMissing] = useState(false);
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => { api<Booking>(`/api/ayaz/booking/${token}`).then(setB).catch(() => setMissing(true)); }, [token]);

  async function cancel() {
    setErr("");
    try {
      await api(`/api/ayaz/booking/${token}`, { method: "DELETE" });
      setB((x) => (x ? { ...x, status: "cancelled" } : x));
      setAsk(false);
    } catch (e: any) { setErr(e.message); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow" style={{ maxWidth: 560 }}>
        {missing ? (
          <div className="card center">
            <p className="soft">{tr("Тапсырыс табылмады.", "Заказ не найден.")}</p>
            <Link href="/ayaz" className="btn btn-ghost">← {tr("Орындаушыларға", "К исполнителям")}</Link>
          </div>
        ) : !b ? (
          <div className="card center"><span className="spin" /></div>
        ) : (
          <div className="card">
            <div style={{ fontSize: 44 }}>{b.status === "accepted" ? "🎉" : b.status === "new" ? "⏳" : "❄️"}</div>
            <h1 style={{ marginTop: 4 }}>{tr("Сіздің тапсырысыңыз", "Ваш заказ")}</h1>
            <div className={`booking ${b.status}`} style={{ marginTop: 10 }}>
              <b>{tr(...(STATUS_LABEL[b.status] ?? STATUS_LABEL.new))}</b>
              {b.status === "new" && (
                <div className="small soft" style={{ marginTop: 4 }}>
                  {tr("Орындаушы тапсырысты көріп, сізге хабарласады.", "Исполнитель увидит заказ и свяжется с вами.")}
                </div>
              )}
            </div>

            <div className="perf-hero" style={{ marginTop: 14 }}>
              <div className="perf-photo" style={{ width: 90 }}>
                {b.performer.hasPhoto ? <img src={`/api/ayaz/${b.performer.id}/photo`} alt="" /> : <span style={{ fontSize: 36 }}>🎅</span>}
              </div>
              <div>
                <Link href={`/ayaz/p/${b.performer.id}`}><b>{b.performer.name}</b></Link>
                <div className="small soft">{b.performer.city}</div>
                <a className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} href={`tel:${b.performer.phone.replace(/[^\d+]/g, "")}`}>📞 {b.performer.phone}</a>
              </div>
            </div>

            <div className="pk sel" style={{ marginTop: 14, cursor: "default" }}>
              <div className="pk-top"><span>{tr(...TIER_LABEL[b.tier])}</span><span className="gold">{tenge(b.price)}</span></div>
              <div className="pk-items">{b.items}</div>
            </div>
            <p style={{ marginTop: 14 }}>
              🗓 <b>{fmtDay(b.day, lang)}, {b.slot}</b><br />
              📍 {b.address}<br />
              👤 {b.name}
              {b.note && <><br />📝 {b.note}</>}
            </p>

            {(b.status === "new" || b.status === "accepted") && (
              <>
                <div className="note">
                  {tr("Бұл сілтемені сақтап қойыңыз: тапсырыс күйін осы жерден көресіз.", "Сохраните эту ссылку: здесь виден статус заказа.")}
                  <div style={{ marginTop: 8 }}><button type="button" className="btn btn-ghost btn-sm" onClick={copy}>{copied ? tr("Көшірілді ✓", "Скопировано ✓") : tr("Сілтемені көшіру", "Скопировать ссылку")}</button></div>
                </div>
                {ask ? (
                  <div className="err">
                    {tr("Тапсырыстан бас тартасыз ба? Уақыт басқаларға босайды.", "Отменить заказ? Время освободится для других.")}
                    <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                      <button type="button" className="btn btn-red btn-sm" onClick={cancel}>{tr("Иә, бас тарту", "Да, отменить")}</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(false)}>{tr("Жоқ", "Нет")}</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="linkbtn" style={{ marginTop: 14 }} onClick={() => setAsk(true)}>{tr("Тапсырыстан бас тарту", "Отменить заказ")}</button>
                )}
              </>
            )}
            {err && <div className="err">{err}</div>}
          </div>
        )}
      </main>
    </>
  );
}
