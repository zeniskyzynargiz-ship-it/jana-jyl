import Link from "next/link";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import MyParties from "@/components/MyParties";

const features = [
  { icon: "gift", title: "Құпия Санта", text: "Тілектер тізімі, онлайн жеребе және тосынсый", href: "/create" },
  { icon: "bell", title: "Аяз ата мен Ақшақар", text: "Қалаңыздағы Аяз ата мен Ақшақарды үйге шақыру", soon: true },
  { icon: "sparkles", title: "Сыйлық ұсыныстары", text: "Тілектерге қарап сыйлық таңдап береміз", soon: true },
  { icon: "game", title: "Жаңа жылдық ойындар", text: "Викторина, дөңгелек, миссиялар және тағы басқа", soon: true },
  { icon: "trophy", title: "Жыл үздіктері", text: "Қызықты номинациялар мен марапаттар", soon: true },
];

const steps = [
  { t: "Кеш ашыңыз", d: "Атауын, сыйлық бағасын және қатысушылардың есімдерін жазыңыз." },
  { t: "Сілтеме жіберіңіз", d: "Әр адамға жеке сілтеме не код. WhatsApp арқылы бір батырмамен." },
  { t: "Тілектер жиналады", d: "Әркім шақыруды қабылдап, 5–6 тілегін жазады. Сіз кім дайын екенін көресіз." },
  { t: "Жеребе тартыңыз", d: "Әркім өз телефонынан кімге сыйлық беретінін көреді. Сіз де білмейсіз!" },
];

export default function Home() {
  return (
    <>
      <Header active="home" />
      <main className="wrap">
        <section className="hero">
          <h1>
            Жаңа жылдық кешті <span className="gold">бірге қызықты</span> етейік!
          </h1>
          <p>
            Онлайн Құпия Санта: достарыңыз басқа қалада болса да, ешкім кімге түскенін алдын ала білмейді.
            Бәрі бір жерде.
          </p>
          <div className="actions">
            <Link href="/create" className="btn btn-red"><Icon name="plus" /> Құпия Санта ашу</Link>
            <Link href="/join" className="btn btn-ghost"><Icon name="users" /> Қатысу коды арқылы кіру</Link>
          </div>
          <MyParties />
        </section>

        <section id="features" className="features">
          {features.map((f) =>
            f.soon ? (
              <div key={f.title} className="feature">
                <span className="soon">Жақында</span>
                <div className="ic"><Icon name={f.icon} size={30} stroke={1.6} /></div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ) : (
              <Link key={f.title} href={f.href!} className="feature">
                <div className="ic"><Icon name={f.icon} size={30} stroke={1.6} /></div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </Link>
            )
          )}
        </section>

        <h2 id="how" className="section-title">Қалай жұмыс істейді?</h2>
        <section className="steps">
          {steps.map((s, i) => (
            <div key={s.t} className="step">
              <b>{i + 1}</b>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="footer">© {new Date().getFullYear()} Jaña Jyl Party · Жаңа жылыңыз құтты болсын!</footer>
    </>
  );
}
