"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Every admin page needs the owner's session. Without it the pages used to load empty, which looked
 * like "no products, no orders". This sends her to the login page instead, and back afterwards.
 *
 * It never blocks a page: pages render at once, the session is checked a single time when the panel
 * opens, and after that any admin request answered 401 (the session ended) leads to the login page.
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const path = usePathname();
  const router = useRouter();
  const sent = useRef(false);
  const onLogin = path.startsWith("/login");

  useEffect(() => {
    const toLogin = () => {
      if (sent.current || window.location.pathname.startsWith("/login")) return;
      sent.current = true;
      const here = window.location.pathname + window.location.search;
      router.replace(`/login?next=${encodeURIComponent(here)}`);
    };

    // Watch the panel's own requests: a 401 from any admin endpoint means the session is gone.
    const original = window.fetch;
    window.fetch = async (...args) => {
      const response = await original(...args);
      const input = args[0];
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (response.status === 401 && url.startsWith(`${api}/v1/admin/`) && !url.endsWith("/v1/admin/login")) toLogin();
      return response;
    };
    return () => {
      window.fetch = original;
    };
  }, [api, router]);

  useEffect(() => {
    if (onLogin) {
      sent.current = false;
      return;
    }
    // One light check when the panel opens (pages that fetch nothing still need it).
    void fetch(`${api}/v1/admin/me`, { credentials: "include", cache: "no-store" }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on open and after a login, not per page
  }, [api, onLogin]);

  return <>{children}</>;
}
