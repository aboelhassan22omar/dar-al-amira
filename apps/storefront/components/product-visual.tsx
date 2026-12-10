import type { CSSProperties } from "react";

export function ProductVisual({
  src,
  alt,
  color,
  tintable = false,
  className = "",
  loading = "lazy",
}: {
  src: string;
  alt: string;
  color?: string | undefined;
  tintable?: boolean | undefined;
  className?: string | undefined;
  loading?: "eager" | "lazy" | undefined;
}) {
  const style = {
    "--product-image": `url("${src}")`,
    "--product-color": color ?? "transparent",
  } as CSSProperties;

  return (
    <span
      className={`product-visual ${tintable && color ? "is-tintable" : ""} ${className}`}
      style={style}
    >
      <img src={src} alt={alt} loading={loading} />
      {tintable && color && <i className="product-tint" aria-hidden="true" />}
    </span>
  );
}
