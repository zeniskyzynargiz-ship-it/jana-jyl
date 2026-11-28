import Link from "next/link";
import Header from "@/components/Header";

export default function NotFound() {
  return (
    <>
      <div className="scene dim" />
      <Header />
      <main className="narrow">
        <div className="card center">
          <div style={{ fontSize: 48 }}>❄️</div>
          <h1>Бет табылмады</h1>
          <Link href="/" className="btn btn-red mt">Басты бетке</Link>
        </div>
      </main>
    </>
  );
}
