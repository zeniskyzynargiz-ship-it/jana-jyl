"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import { api, tenge } from "@/lib/client";
import { useTr } from "@/lib/lang";
import { ROLE_LABEL, minPrice } from "@/lib/ayaz-ui";

type Perf = { id: string; name: string; role: string; city: string; hasPhoto: boolean; packages: { tier: string; price: number }[] };

export default function AyazList() {
  const tr = useTr();
  const [city, setCity] = useState("");
  const [data, setData] = useState<{ performers: Perf[]; cities: { city: string; n: number }[] } | null>(null);

  useEffect(() => {
    try { const c = localStorage.getItem("jjp_city"); if (c) setCity(c); } catch {}
  }, []);
  useEffect(() => {
    setData(null);
    api<any>(`/api/ayaz${city ? `?city=${encodeURIComponent(city)}` : ""}`).then(setData).catch(() => setData({ performers: [], cities: [] }));
    try { localStorage.setItem("jjp_city", city); } catch {}
  }, [city]);

  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="wrap" style={{ maxWidth: 1000 }}>
        <div className="card">
          <div style={{ fontSize: 44 }}>🎅❄️</div>
          <h1>{tr("Аяз ата мен Ақшақарды шақыру", "Пригласить Деда Мороза и Снегурочку")}</h1>
          <p className="soft" style={{ marginTop: 4 }}>
            {tr(
              "Қалаңызды таңдап, ұнаған орындаушыны және пакетті таңдаңыз. Күні мен уақытын белгілеп, мекенжайыңызды қалдырасыз. Орындаушы өзі хабарласады.",
              "Выберите город, исполнителя и пакет. Укажите дату, время и адрес. Исполнитель свяжется с вами сам."
            )}
          </p>
          <Link href="/ayaz/how" className="linkbtn">{tr("Қалай жұмыс істейді? Пакеттер туралы →", "Как это работает? О пакетах →")}</Link>
          <label className="f" htmlFor="city">{tr("Қала", "Город")}</label>
          <select id="city" className="input" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">{tr("Барлық қала", "Все города")}</option>
            {(data?.cities ?? []).map((c) => <option key={c.city} value={c.city}>{c.city} ({c.n})</option>)}
            {city && !(data?.cities ?? []).some((c) => c.city === city) && <option value={city}>{city}</option>}
          </select>
        </div>

        {data === null ? (
          <div className="card center"><span className="spin" /></div>
        ) : data.performers.length === 0 ? (
          <div className="card center">
            <p className="soft">{tr("Бұл қалада әзірге орындаушы жоқ.", "В этом городе пока нет исполнителей.")}</p>
          </div>
        ) : (
          <div className="perf-grid">
            {data.performers.map((p) => (
              <Link key={p.id} href={`/ayaz/p/${p.id}`} className="perf-card">
                <div className="perf-photo">
                  {p.hasPhoto ? <img src={`/api/ayaz/${p.id}/photo`} alt={p.name} loading="lazy" /> : <span>🎅</span>}
                </div>
                <div className="perf-body">
                  <b>{p.name}</b>
                  <div className="small soft">{tr(...(ROLE_LABEL[p.role] ?? ROLE_LABEL.duo))} · {p.city}</div>
                  <div className="gold small" style={{ marginTop: 6, fontWeight: 700 }}>
                    {tr("бастап", "от")} {tenge(minPrice(p.packages))}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <div className="card center" style={{ marginTop: 20 }}>
          <h2>{tr("Аяз ата не Ақшақарсыз ба?", "Вы Дед Мороз или Снегурочка?")}</h2>
          <p className="soft small">{tr("Тіркеліп, пакеттеріңізді жазыңыз. Тапсырыстар сізге тікелей келеді.", "Зарегистрируйтесь и опишите пакеты. Заказы будут приходить напрямую вам.")}</p>
          <Link href="/ayaz/me" className="btn btn-red"><Icon name="plus" /> {tr("Орындаушы болып тіркелу", "Стать исполнителем")}</Link>
        </div>
      </main>
    </>
  );
}
