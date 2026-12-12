import { brand } from "@/brand.config";

/**
 * The shop's mark beside its name (both from brand.config.ts): the mark is a picture under
 * public/, the name is set in the brand typeface.
 */
export function BrandLogo({ size = "md", subline = true }: { size?: "md" | "lg"; subline?: boolean }) {
  return (
    <span className={`amira-logo amira-logo-${size}`}>
      <img
        className="amira-crown"
        src={brand.logo.mark}
        width={brand.logo.markWidth}
        height={brand.logo.markHeight}
        alt=""
        aria-hidden="true"
        decoding="async"
      />
      <span className="amira-words">
        <span className="amira-name">{brand.name}</span>
        {subline && brand.subline && <span className="amira-sub">{brand.subline}</span>}
      </span>
    </span>
  );
}
