"use client";

import { useEffect } from "react";

/**
 * Press ripple, mounted once in the layout: a soft glow spreads from the exact point a finger or
 * the mouse went down on a button, chip or menu item (the :active scale-down lives in CSS). One
 * delegated listener; a span animated with WAAPI on transform/opacity, removed when it ends.
 */
const PRESSABLE =
  ".btn, .icon-btn, .chip, .option, .bottom-nav a, .category-navigation a, .color-story-card, .pagination button, .lang-btn, .gallery-dot";

export function PressEffects() {
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = (event.target as Element | null)?.closest?.(PRESSABLE) as HTMLElement | null;
      if (!target || target.matches(":disabled")) return;
      const rect = target.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height) * 2.2;
      const ripple = document.createElement("span");
      ripple.className = "press-ripple";
      ripple.setAttribute("aria-hidden", "true");
      ripple.style.width = ripple.style.height = `${size}px`;
      ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
      target.appendChild(ripple);
      const animation = ripple.animate(
        [
          { transform: "scale(0.08)", opacity: 0.5 },
          { transform: "scale(1)", opacity: 0 },
        ],
        { duration: 620, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" },
      );
      animation.onfinish = () => ripple.remove();
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  return null;
}
