// Deterministic flakes so server and client render the same markup.
const flakes = Array.from({ length: 60 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
  return {
    left: `${(r(1) * 100).toFixed(2)}%`,
    size: 2 + r(2) * 4,
    dur: 8 + r(3) * 12,
    delay: -r(4) * 20,
    dx: `${Math.round((r(5) - 0.5) * 120)}px`,
    op: 0.35 + r(6) * 0.55,
  };
});

export default function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((f, i) => (
        <i
          key={i}
          style={{
            left: f.left, width: f.size, height: f.size, opacity: f.op,
            animationDuration: `${f.dur}s`, animationDelay: `${f.delay}s`,
            ["--dx" as any]: f.dx,
          }}
        />
      ))}
    </div>
  );
}
