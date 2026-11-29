import Link from "next/link";
import Header from "@/components/Header";
import Icon from "@/components/Icon";
import MyParties from "@/components/MyParties";
import { serverLang } from "@/lib/lang-server";

export default async function Home() {
  const lang = await serverLang();
  const tr = (kk: string, ru: string) => (lang === "ru" ? ru : kk);

  const features = [
    { icon: "gift", title: tr("Құпия Санта", "Тайный Санта"), text: tr("Тілектер тізімі, онлайн жеребе және тосынсый", "Список желаний, онлайн-жеребьёвка и сюрприз"), href: "/create" },
    { icon: "gift", title: tr("Жомарт Санта", "Щедрый Санта"), text: tr("Threads-тегідей ашық Санта: бір-біріңе картаға ақша аудару", "Открытый Санта как в Threads: переводы друг другу на карту"), href: "/jomart" },
    { icon: "bell", title: tr("Аяз ата мен Ақшақар", "Дед Мороз и Снегурочка"), text: tr("Қалаңыздағы Аяз ата мен Ақшақарды үйге шақыру", "Пригласите Деда Мороза и Снегурочку домой в вашем городе"), href: "/ayaz" },
    { icon: "sparkles", title: tr("Сыйлық ұсыныстары", "Идеи подарков"), text: tr("Тілектерге қарап сыйлық таңдап береміз", "Подберём подарок по списку желаний"), soon: true },
    { icon: "game", title: tr("Жаңа жылдық ойындар", "Новогодние игры"), text: tr("Мафия, Тыңшы, Сөзді түсіндір, викторина: бәрі телефоннан бір бөлмеде", "Мафия, Шпион, Объясни слово, викторина: все с телефонов в одной комнате"), href: "/games" },
  ];

  const steps = [
    { t: tr("Кеш ашыңыз", "Создайте праздник"), d: tr("Тіркеліп, атауын, сыйлық бағасын және қатысушылардың есімдерін жазыңыз.", "Зарегистрируйтесь, укажите название, бюджет подарка и имена участников.") },
    { t: tr("Сілтеме жіберіңіз", "Отправьте ссылку"), d: tr("Бір ортақ сілтемені WhatsApp тобына жібересіз. Әркім тізімнен өз атын таңдайды.", "Одна общая ссылка в группу WhatsApp. Каждый выбирает своё имя из списка.") },
    { t: tr("Тілектер жиналады", "Собираются желания"), d: tr("Әркім 5–6 тілегін, қаласа мекенжайын жазады. Сіз кім дайын екенін көресіз.", "Каждый пишет 5–6 желаний и, по желанию, адрес. Вы видите, кто готов.") },
    { t: tr("Жеребе тартыңыз", "Проведите жеребьёвку"), d: tr("Әркім өз телефонынан кімге сыйлық беретінін көреді. Сіз де білмейсіз!", "Каждый видит на своём телефоне, кому дарит. Даже вы не узнаете!") },
  ];

  return (
    <>
      <Header active="home" />
      <main className="wrap">
        <section className="hero">
          {lang === "ru" ? (
            <h1>Сделаем новогодний праздник <span className="gold">весёлым вместе</span>!</h1>
          ) : (
            <h1>Жаңа жылдық кешті <span className="gold">бірге қызықты</span> етейік!</h1>
          )}
          <p>
            {tr(
              "Онлайн Құпия Санта: достарыңыз басқа қалада болса да, ешкім кімге түскенін алдын ала білмейді. Бәрі бір жерде.",
              "Онлайн Тайный Санта: даже если друзья в других городах, никто заранее не узнает, кому дарит. Всё в одном месте."
            )}
          </p>
          <div className="actions">
            <Link href="/create" className="btn btn-red"><Icon name="plus" /> {tr("Құпия Санта ашу", "Создать Тайного Санту")}</Link>
            <Link href="/join" className="btn btn-ghost"><Icon name="users" /> {tr("Қатысу коды арқылы кіру", "Войти по коду")}</Link>
          </div>
          <MyParties />
        </section>

        <section id="features" className="features">
          {features.map((f) =>
            f.soon ? (
              <div key={f.title} className="feature">
                <span className="soon">{tr("Жақында", "Скоро")}</span>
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

        <h2 id="how" className="section-title">{tr("Қалай жұмыс істейді?", "Как это работает?")}</h2>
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
      <footer className="footer">
        © {new Date().getFullYear()} Jaña Jyl Party · {tr("Жаңа жылыңыз құтты болсын!", "С Новым годом!")}
        <div style={{ marginTop: 6 }}><Link href="/privacy">{tr("Құпиялық саясаты", "Конфиденциальность")}</Link> · <Link href="/terms">{tr("Пайдалану шарттары", "Условия")}</Link></div>
      </footer>
    </>
  );
}
