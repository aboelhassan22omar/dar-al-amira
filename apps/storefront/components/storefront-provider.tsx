"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { publicApiBase } from "@/lib/api";
import type { Locale } from "@/lib/display";
import type { Settings } from "@/lib/types";

export type { Locale };
export type Theme = "light" | "dark";

type StorefrontContextValue = {
  locale: Locale;
  theme: Theme;
  settings: Settings;
  wishlist: string[];
  notice: string | null;
  setLocale: (locale: Locale) => void;
  toggleTheme: () => void;
  toggleWishlist: (productId: string, productName: string) => void;
  isWished: (productId: string) => boolean;
  showNotice: (message: string) => void;
  track: (name: string, payload?: Record<string, unknown>) => void;
};

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

function readStorage<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Private browsing: preferences simply do not persist. */
  }
}

function safeHost(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

const sessionId = () => {
  try {
    const existing = sessionStorage.getItem("amira-session");
    if (existing) return existing;
    const created = crypto.randomUUID();
    sessionStorage.setItem("amira-session", created);
    return created;
  } catch {
    return null;
  }
};

export function StorefrontProvider({
  settings,
  children,
}: {
  settings: Settings;
  children: React.ReactNode;
}) {
  const [locale, setLocaleState] = useState<Locale>("ar");
  // Day = the ivory maison, night = velvet. The inline script in layout.tsx applies it before paint.
  const [theme, setTheme] = useState<Theme>("light");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const queue = useRef<Array<{ name: string; path?: string; payload?: Record<string, unknown> }>>(
    [],
  );

  useEffect(() => {
    setLocaleState(readStorage<Locale>("amira-locale", "ar"));
    // A stored choice wins; the first visit follows the phone's own night setting.
    setTheme(
      readStorage<Theme | null>("amira-theme", null) ??
        (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
    );
    setWishlist(readStorage<string[]>("amira-wishlist", []));
    setReady(true);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;
    root.dir = locale === "ar" ? "rtl" : "ltr";
    if (!ready) return;
    // Only once the stored choice is read: before that the layout script's choice stands.
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    writeStorage("amira-locale", locale);
    writeStorage("amira-wishlist", wishlist);
  }, [locale, theme, wishlist, ready]);

  /**
   * Events are batched and sent to our own API — there is no third-party pixel and
   * nothing personal is recorded.
   */
  const flush = useCallback(async (leaving = false) => {
    const events = queue.current.splice(0, queue.current.length);
    if (!events.length) return;
    const id = sessionId();
    if (!id) return;
    try {
      // keepalive lets the last batch finish after the page is gone (a WhatsApp link, closing the tab).
      await fetch(`${publicApiBase}/v1/analytics/events`, {
        method: "POST",
        credentials: "include",
        keepalive: leaving,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: id, events }),
      });
    } catch {
      /* Losing an analytics batch must never interrupt shopping. */
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => void flush(), 8000);
    const onHide = () => void flush(true);
    window.addEventListener("pagehide", onHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", onHide);
      void flush();
    };
  }, [flush, ready]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 2600);
  }, []);

  const track = useCallback(
    (name: string, payload?: Record<string, unknown>) => {
      queue.current.push({
        name,
        path: window.location.pathname,
        ...(payload ? { payload } : {}),
      });
      if (queue.current.length >= 10) void flush();
    },
    [flush],
  );

  // Every page visit, for the owner's analytics: the page, the device, and where the visit came from
  // (only the other site's domain, on the first page). Nothing personal.
  const pathname = usePathname();
  const firstView = useRef(true);
  useEffect(() => {
    if (!ready) return;
    const referrer = firstView.current && document.referrer ? safeHost(document.referrer) : null;
    firstView.current = false;
    track("page_view", {
      device: window.matchMedia("(max-width: 860px)").matches ? "mobile" : "desktop",
      ...(referrer && referrer !== window.location.host ? { from: referrer } : {}),
      // Not on the order confirmation: its address carries the order number.
      ...(window.location.search && !window.location.pathname.startsWith("/checkout")
        ? { params: window.location.search.slice(0, 120) }
        : {}),
    });
  }, [pathname, ready, track]);

  // What people press: every link and button, by its visible text and where it leads.
  // Text typed into fields is never read.
  useEffect(() => {
    if (!ready) return;
    const onClick = (event: MouseEvent) => {
      const target = (event.target as Element | null)?.closest?.("a, button");
      if (!target) return;
      const label = (target.getAttribute("aria-label") || target.textContent || "").replace(/\s+/g, " ").trim().slice(0, 60);
      const href = target instanceof HTMLAnchorElement ? new URL(target.href, window.location.href).pathname : undefined;
      if (!label && !href) return;
      track("click", { label: label || href, ...(href ? { href } : {}) });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, [ready, track]);

  const value = useMemo<StorefrontContextValue>(
    () => ({
      locale,
      theme,
      settings,
      wishlist,
      notice,
      setLocale: setLocaleState,
      // Only her own choice is remembered; until she makes one, the site follows the phone's setting.
      toggleTheme: () =>
        setTheme((current) => {
          const next = current === "light" ? "dark" : "light";
          writeStorage("amira-theme", next);
          return next;
        }),
      toggleWishlist: (productId, productName) => {
        const exists = wishlist.includes(productId);
        setWishlist((current) =>
          exists
            ? current.filter((id) => id !== productId)
            : [...current, productId],
        );
        showNotice(
          locale === "ar"
            ? exists
              ? `تمت إزالة ${productName} من المفضلة`
              : `تم حفظ ${productName} في المفضلة`
            : exists
              ? `${productName} removed from wishlist`
              : `${productName} saved to wishlist`,
        );
        track(exists ? "wishlist_remove" : "wishlist_add", { productId });
      },
      isWished: (productId) => wishlist.includes(productId),
      showNotice,
      track,
    }),
    [locale, notice, settings, showNotice, theme, track, wishlist],
  );

  return (
    <StorefrontContext.Provider value={value}>
      {children}
      <div
        className={`toast ${notice ? "is-visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {notice}
      </div>
    </StorefrontContext.Provider>
  );
}

export function useStorefront() {
  const context = useContext(StorefrontContext);
  if (!context)
    throw new Error("useStorefront must be used inside StorefrontProvider");
  return context;
}
