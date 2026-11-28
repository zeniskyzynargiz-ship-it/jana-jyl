export default function Stars({ n, size }: { n: number; size?: number }) {
  return (
    <span className="stars" style={size ? { fontSize: size } : undefined} aria-label={`${n}/5`}>
      {"★★★★★".split("").map((s, i) => <span key={i} className={i < n ? "" : "off"}>{s}</span>)}
    </span>
  );
}
