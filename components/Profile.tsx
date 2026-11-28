"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import Icon from "./Icon";
import { useTr } from "@/lib/lang";

export type Profile = { postalCode: string; city: string; address: string; phone: string };
export const hasProfile = (p?: Profile | null) => !!p && !!(p.postalCode || p.city || p.address || p.phone);

/** The participant's own optional mailing address + phone. */
export function ProfileCard({ code, profile, onSaved }: { code: string; profile: Profile; onSaved: () => void }) {
  const tr = useTr();
  const [editing, setEditing] = useState(false);
  const [d, setD] = useState<Profile>(profile);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await api(`/api/join/${code}/profile`, { method: "PUT", body: d });
      setEditing(false);
      onSaved();
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  if (!editing)
    return (
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <h2 style={{ margin: 0 }}>📦 {tr("Мекенжай мен телефон", "Адрес и телефон")}</h2>
          <button className="btn btn-ghost btn-sm" onClick={() => { setD(profile); setEditing(true); }}>
            {hasProfile(profile) ? tr("Өзгерту", "Изменить") : tr("Қосу", "Добавить")}
          </button>
        </div>
        {hasProfile(profile) ? (
          <ProfileLines p={profile} />
        ) : (
          <p className="soft small" style={{ marginBottom: 0 }}>
            {tr("Міндетті емес. Басқа қалада тұрсаңыз, сыйлықты поштамен жіберу үшін жазып қойыңыз. Мұны тек сізге сыйлық беретін адам көреді.", "Необязательно. Если вы в другом городе, укажите адрес, чтобы подарок отправили почтой. Его увидит только тот, кто вам дарит.")}
          </p>
        )}
      </div>
    );

  return (
    <form className="card" onSubmit={save}>
      <h2>📦 {tr("Мекенжай мен телефон", "Адрес и телефон")}</h2>
      <p className="soft small" style={{ marginTop: 0 }}>{tr("Барлығы міндетті емес. Мұны тек сізге сыйлық беретін адам көреді.", "Всё необязательно. Это увидит только тот, кто вам дарит.")}</p>
      <div className="row">
        <div style={{ flex: "0 0 38%" }}>
          <label className="f">{tr("Индекс", "Индекс")}</label>
          <input className="input" inputMode="numeric" maxLength={12} value={d.postalCode} onChange={set("postalCode")} placeholder="050000" />
        </div>
        <div>
          <label className="f">{tr("Қала", "Город")}</label>
          <input className="input" maxLength={60} value={d.city} onChange={set("city")} placeholder="Алматы" />
        </div>
      </div>
      <label className="f">{tr("Мекенжай", "Адрес")}</label>
      <input className="input" maxLength={200} value={d.address} onChange={set("address")} placeholder={tr("Көше, үй, пәтер", "Улица, дом, квартира")} />
      <label className="f">Телефон</label>
      <input className="input" inputMode="tel" maxLength={24} value={d.phone} onChange={set("phone")} placeholder="+7 7__ ___ __ __" />
      {err && <div className="err">{err}</div>}
      <div className="row mt">
        <button type="button" className="btn btn-ghost" onClick={() => setEditing(false)}>{tr("Бас тарту", "Отмена")}</button>
        <button className="btn btn-red" disabled={busy}>{busy ? <span className="spin" /> : <Icon name="check" />} {tr("Сақтау", "Сохранить")}</button>
      </div>
    </form>
  );
}

export function ProfileLines({ p }: { p: Profile }) {
  return (
    <div className="addr">
      {(p.postalCode || p.city) && <div>🏙️ {[p.postalCode, p.city].filter(Boolean).join(", ")}</div>}
      {p.address && <div>🏠 {p.address}</div>}
      {p.phone && <div>📞 <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a></div>}
    </div>
  );
}
