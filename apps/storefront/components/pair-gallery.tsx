"use client";

import { Children, useEffect, useRef, useState } from "react";

/**
 * The product photos. On a wide screen they sit side by side (front and back, the owner's choice).
 * On a phone they become a swipeable strip: native scroll-snap (the browser's own physics), the
 * next photo peeking at the edge so she knows to swipe, and dots under it that follow the swipe
 * and can be tapped.
 */
export function PairGallery({
  children,
  label,
  dotLabel,
}: {
  children: React.ReactNode;
  label: string;
  dotLabel: (index: number) => string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const count = Children.count(children);

  useEffect(() => {
    const node = track.current;
    if (!node) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const slide = node.firstElementChild as HTMLElement | null;
        if (!slide) return;
        // Math.abs: in RTL the scroll position runs negative.
        const step = slide.getBoundingClientRect().width || 1;
        setActive(Math.min(count - 1, Math.round(Math.abs(node.scrollLeft) / step)));
      });
    };
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      node.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [count]);

  const go = (index: number) => {
    const slide = track.current?.children[index] as HTMLElement | undefined;
    if (!slide) return;
    const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    slide.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "nearest", inline: "start" });
  };

  return (
    <div className="pair-gallery">
      <div ref={track} className="gallery gallery-pair" aria-label={label} role="group">
        {children}
      </div>
      {count > 1 && (
        <div className="gallery-dots">
          {Array.from({ length: count }, (_, index) => (
            <button
              key={index}
              type="button"
              className={`gallery-dot ${index === active ? "active" : ""}`}
              aria-label={dotLabel(index)}
              aria-current={index === active ? "true" : undefined}
              onClick={() => go(index)}
            >
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
