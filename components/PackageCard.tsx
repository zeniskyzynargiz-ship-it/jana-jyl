"use client";
import { tenge } from "@/lib/client";
import { useTr } from "@/lib/lang";
import { FEATURES, TIER_LABEL } from "@/lib/ayaz-ui";

export type Pkg = { tier: string; price: number; items: string; minutes?: number; features?: string[] };

const TIER_ICON: Record<string, string> = { basic: "⭐", pro: "🌟", premium: "👑" };

/** A package laid out from the template: tier, price, duration, ticked services, then the performer's own words. */
export default function PackageCard({ p, selected, onClick }: { p: Pkg; selected?: boolean; onClick?: () => void }) {
  const tr = useTr();
  const feats = FEATURES.filter((f) => p.features?.includes(f.key));
  const body = (
    <>
      <div className="pk-top">
        <span>{TIER_ICON[p.tier]} {tr(...TIER_LABEL[p.tier])}</span>
        <span className="gold">{tenge(p.price)}</span>
      </div>
      {p.minutes ? <div className="pk-min">⏱ {p.minutes} {tr("минут", "минут")}</div> : null}
      {feats.length > 0 && (
        <ul className="pk-feats">
          {feats.map((f) => <li key={f.key}><span>{f.icon}</span> {tr(f.kk, f.ru)}</li>)}
        </ul>
      )}
      {p.items && <div className="pk-items">{p.items}</div>}
    </>
  );
  const cls = `pk pk-${p.tier} ${selected ? "sel" : ""}`;
  return onClick
    ? <button type="button" className={cls} onClick={onClick}>{body}</button>
    : <div className={cls} style={{ cursor: "default" }}>{body}</div>;
}
