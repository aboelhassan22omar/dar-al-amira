const reducedMotion = () =>
  typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The bag icon she can see right now: the bottom bar's on a phone list page, else the header's. */
function visibleBag(): HTMLElement | null {
  const candidates = [
    document.querySelector<HTMLElement>(".bottom-nav a[href='/cart'] .bottom-nav-icon"),
    document.querySelector<HTMLElement>(".site-header a[href='/cart']"),
  ];
  for (const node of candidates) {
    if (!node) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight) return node;
  }
  return null;
}

/**
 * Add to bag: a small bead in the chosen colour leaves the button and arcs into the bag icon.
 * Compositor-only (transform and opacity through WAAPI) on a fixed element outside the layout.
 */
export function flyToBag(from: HTMLElement | null, color = "var(--gold-soft)") {
  if (!from || reducedMotion()) return;
  const bag = visibleBag();
  if (!bag) return;
  const start = from.getBoundingClientRect();
  const end = bag.getBoundingClientRect();
  const size = 18;
  const x0 = start.left + start.width / 2 - size / 2;
  const y0 = start.top + start.height / 2 - size / 2;
  const dx = end.left + end.width / 2 - size / 2 - x0;
  const dy = end.top + end.height / 2 - size / 2 - y0;
  const bead = document.createElement("span");
  bead.className = "fly-bead";
  bead.setAttribute("aria-hidden", "true");
  bead.style.left = `${x0}px`;
  bead.style.top = `${y0}px`;
  bead.style.background = color;
  document.body.appendChild(bead);
  // An arc: the bead rises a little before it travels, like it was tossed.
  const lift = Math.min(-60, dy * 0.25);
  bead
    .animate(
      [
        { transform: "translate(0, 0) scale(0.6)", opacity: 0 },
        { transform: `translate(${dx * 0.3}px, ${lift}px) scale(1.15)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.45)`, opacity: 0.9 },
      ],
      { duration: 680, easing: "cubic-bezier(0.5, 0, 0.3, 1)", fill: "forwards" },
    )
    .finished.then(() => bead.remove(), () => bead.remove());
}
