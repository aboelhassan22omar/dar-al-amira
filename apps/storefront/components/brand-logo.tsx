/**
 * The Dar Al-Amira mark: the gold crown of the campaign poster, drawn as one SVG, beside the name
 * set in Aref Ruqaa. The crown alone is the icon (public/brand/crown-mark.svg).
 */
export function CrownMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 50"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id="amira-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fadd9e" />
          <stop offset="0.55" stopColor="#e7c48a" />
          <stop offset="1" stopColor="#a87a2c" />
        </linearGradient>
      </defs>
      <path d="M9 35 4.5 14.5 19 25.5 32 7 45 25.5 59.5 14.5 55 35Z" fill="url(#amira-gold)" />
      <rect x="8" y="36.5" width="48" height="9" rx="2.5" fill="url(#amira-gold)" />
      <path d="M32 18.5 36 25 32 31.5 28 25Z" fill="#4c0640" opacity="0.85" />
      <circle cx="4.5" cy="13" r="3.3" fill="url(#amira-gold)" />
      <circle cx="32" cy="5.2" r="3.6" fill="url(#amira-gold)" />
      <circle cx="59.5" cy="13" r="3.3" fill="url(#amira-gold)" />
      <circle cx="20" cy="41" r="2.1" fill="#4c0640" opacity="0.8" />
      <circle cx="32" cy="41" r="2.4" fill="#fffaf2" />
      <circle cx="44" cy="41" r="2.1" fill="#4c0640" opacity="0.8" />
    </svg>
  );
}

export function BrandLogo({ size = "md", subline = true }: { size?: "md" | "lg"; subline?: boolean }) {
  return (
    <span className={`amira-logo amira-logo-${size}`}>
      <CrownMark className="amira-crown" />
      <span className="amira-words">
        <span className="amira-name">دار الأميرة</span>
        {subline && <span className="amira-sub">للحجاب والنقاب</span>}
      </span>
    </span>
  );
}
