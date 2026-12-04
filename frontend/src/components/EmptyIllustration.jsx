// Boş listelerde görünen küçük, sevimli araba çizimi (SVG, dış dosya gerektirmez).
export default function EmptyIllustration() {
  return (
    <svg className="empty-illustration" viewBox="0 0 120 72" aria-hidden="true">
      <ellipse cx="60" cy="64" rx="46" ry="5" fill="#e4e5f2" />
      <path d="M22 44 L30 26 Q33 20 40 20 H78 Q85 20 89 26 L98 44 Z" fill="#5b6cf9" />
      <rect x="14" y="40" width="92" height="18" rx="9" fill="#5b6cf9" />
      <path d="M36 40 L41 28 Q42 26 45 26 H58 V40 Z" fill="#dfe3ff" />
      <path d="M63 40 V26 H76 Q79 26 80 28 L85 40 Z" fill="#dfe3ff" />
      <circle cx="35" cy="58" r="9" fill="#2a3f8f" />
      <circle cx="35" cy="58" r="4" fill="#ffffff" />
      <circle cx="85" cy="58" r="9" fill="#2a3f8f" />
      <circle cx="85" cy="58" r="4" fill="#ffffff" />
      <circle cx="100" cy="46" r="3" fill="#ffd36e" />
      <circle cx="49" cy="33" r="1.6" fill="#2a3f8f" />
      <circle cx="70" cy="33" r="1.6" fill="#2a3f8f" />
      <path d="M55 36 Q59.5 39 64 36" stroke="#2a3f8f" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="45" cy="36" r="2.2" fill="#ffb59e" opacity="0.8" />
      <circle cx="74" cy="36" r="2.2" fill="#ffb59e" opacity="0.8" />
    </svg>
  );
}
