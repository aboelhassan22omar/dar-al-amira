"use client";

import { useCallback } from "react";

/**
 * Reveal on scroll. A block given `ref={useReveal()}` (or its children, with `useReveal(true)`)
 * that starts BELOW the screen is hidden and rises in when it scrolls into view; items arriving
 * together are staggered. What is on screen at load is never hidden, so the first paint and the
 * largest image never wait for an animation. Set up from a ref, i.e. only once React owns (has
 * hydrated) the element, so it never fights the server HTML.
 */

/** Non-uniform stagger: quick at first, then settling (ms). */
const STAGGER = [0, 70, 125, 170, 205, 235, 260, 280];

let observer: IntersectionObserver | null = null;

function shared(): IntersectionObserver | null {
  if (observer) return observer;
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) return null;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  observer = new IntersectionObserver(
    (entries) => {
      entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        .forEach((entry, index) => {
          const node = entry.target as HTMLElement;
          node.style.setProperty("--reveal-delay", `${STAGGER[Math.min(index, STAGGER.length - 1)]}ms`);
          node.classList.remove("reveal-pending");
          node.classList.add("reveal-in");
          observer?.unobserve(node);
        });
    },
    { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
  );
  return observer;
}

export function useReveal<T extends HTMLElement = HTMLDivElement>(group = false) {
  return useCallback(
    (node: T | null) => {
      const io = shared();
      if (!node || !io) return;
      const items = group ? (Array.from(node.children) as HTMLElement[]) : [node];
      const fold = window.innerHeight;
      const watched: HTMLElement[] = [];
      for (const item of items) {
        if (item.getBoundingClientRect().top < fold) continue;
        item.classList.add("reveal-pending");
        io.observe(item);
        watched.push(item);
      }
      return () => {
        for (const item of watched) {
          io.unobserve(item);
          item.classList.remove("reveal-pending");
        }
      };
    },
    [group],
  );
}
