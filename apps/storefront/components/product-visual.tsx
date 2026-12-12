"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

/**
 * A product photo in its frame. While the photo loads the frame shimmers; once it is painted the
 * shimmer stops. When the photo changes (a new colour), the previous one stays underneath as the
 * frame's background and the new one fades in over it: a crossfade with a single <img>, so the
 * page never holds two images of the same slot.
 */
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
  const image = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [previous, setPrevious] = useState<string | null>(null);
  // waiting: the new photo is still loading (hidden, the old one shows); fading: it fades in.
  const [swap, setSwap] = useState<"idle" | "waiting" | "fading">("idle");
  const shown = useRef(src);

  // A photo that finished before React hydrated never fires onLoad: read it directly.
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth > 0) setLoaded(true);
  }, []);

  useEffect(() => {
    if (shown.current === src) return;
    setPrevious(shown.current);
    // A cached photo may already be loaded by now (its load event came before this effect).
    const ready = Boolean(image.current?.complete && image.current.naturalWidth > 0);
    setSwap(ready ? "fading" : "waiting");
    shown.current = src;
  }, [src]);

  const style = {
    "--product-image": `url("${src}")`,
    "--product-color": color ?? "transparent",
    ...(previous ? { backgroundImage: `url("${previous}")` } : {}),
  } as CSSProperties;

  return (
    <span
      className={`product-visual ${tintable && color ? "is-tintable" : ""} ${loaded ? "is-loaded" : ""} ${previous ? "has-previous" : ""} ${className}`}
      style={style}
    >
      <img
        key={src}
        ref={image}
        src={src}
        alt={alt}
        loading={loading}
        decoding="async"
        className={swap === "idle" ? undefined : `is-${swap}`}
        onLoad={() => {
          setLoaded(true);
          if (swap === "waiting") setSwap("fading");
        }}
        onError={() => setSwap("idle")}
        onAnimationEnd={() => {
          setSwap("idle");
          setPrevious(null);
        }}
      />
      {tintable && color && <i className="product-tint" aria-hidden="true" />}
    </span>
  );
}
