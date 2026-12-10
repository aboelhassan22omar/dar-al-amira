import type { ButtonHTMLAttributes, ReactNode } from "react";
export const tokens = {
  color: {
    surface: "#FFFDF9",
    ink: "#251F29",
    accent: "#9672AD",
    plum: "#4A3455",
  },
  radius: { sm: 12, md: 20, lg: 34 },
  motion: { fast: 160, standard: 280, reveal: 620 },
} as const;
export function Button({
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button className={`btn btn-primary ${className}`} {...props}>
      {children}
    </button>
  );
}
export function SectionHeading({
  eyebrow,
  children,
}: {
  eyebrow?: string;
  children: ReactNode;
}) {
  return (
    <header>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2 className="section-title">{children}</h2>
    </header>
  );
}
export function EmptyState({
  icon,
  title,
  description,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="empty">
      {icon}
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}
