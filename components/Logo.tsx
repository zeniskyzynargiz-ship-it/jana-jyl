export default function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="6" y="17" width="28" height="19" rx="3" fill="#f4cf8a" />
      <rect x="4" y="13" width="32" height="7" rx="2" fill="#e9b866" />
      <rect x="18" y="13" width="4" height="23" fill="#c8202f" />
      <path d="M9 13c3-9 13-10 20-3l1 3z" fill="#c8202f" />
      <rect x="8" y="11" width="23" height="4" rx="2" fill="#fff" />
      <circle cx="31" cy="8" r="3" fill="#fff" />
    </svg>
  );
}
