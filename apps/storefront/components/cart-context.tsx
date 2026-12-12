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
import { ApiError, clientFetch } from "@/lib/api";
import type { Cart } from "@/lib/types";

/**
 * The cart lives on the server. The browser only keeps its token, so prices,
 * discounts and shipping are always the ones the API calculated —
 * a tampered localStorage entry cannot change what an order costs.
 */

const TOKEN_KEY = "amira-cart-token";

type CartContextValue = {
  cart: Cart | null;
  count: number;
  /** Goes up by one each time something is added, so badges can replay their pop (not on load). */
  added: number;
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  /** Sets the absolute quantity for a variant; 0 removes the line. */
  setQuantity: (variantId: string, quantity: number) => Promise<boolean>;
  /** ok, or the reason it failed (shown to her as is). */
  add: (variantId: string, quantity?: number) => Promise<{ ok: boolean; message?: string }>;
  remove: (variantId: string) => Promise<void>;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message?: string }>;
  removeCoupon: () => Promise<void>;
  quoteShipping: (governorate: string, area?: string) => Promise<void>;
  refresh: () => Promise<void>;
  clearLocalToken: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

const readToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

const writeToken = (token: string) => {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* Private browsing: the cart still works for this page view. */
  }
};

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [status, setStatus] = useState<CartContextValue["status"]>("idle");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState(0);
  const tokenRef = useRef<string | null>(null);

  /** Returns a usable cart token, creating a cart on the server if needed. */
  const ensureToken = useCallback(async () => {
    if (tokenRef.current) return tokenRef.current;
    const stored = readToken();
    if (stored) {
      tokenRef.current = stored;
      return stored;
    }
    const created = await clientFetch<{ token: string }>("/v1/carts", {
      method: "POST",
    });
    tokenRef.current = created.token;
    writeToken(created.token);
    return created.token;
  }, []);

  const load = useCallback(async (token: string) => {
    try {
      const next = await clientFetch<Cart>(`/v1/carts/${token}`);
      setCart(next);
      setStatus("ready");
      setError(null);
    } catch (cause) {
      // An expired or unknown token means the cart is gone; start a fresh one
      // instead of leaving the shopper stuck on an error.
      if (cause instanceof ApiError && cause.status === 404) {
        tokenRef.current = null;
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch {
          /* ignore */
        }
        setCart(null);
        setStatus("ready");
        return;
      }
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "تعذّر تحميل السلة");
    }
  }, []);

  useEffect(() => {
    const stored = readToken();
    if (!stored) {
      setStatus("ready");
      return;
    }
    tokenRef.current = stored;
    setStatus("loading");
    void load(stored);
  }, [load]);

  const mutate = useCallback(
    async (
      run: (token: string) => Promise<Cart>,
    ): Promise<{ ok: boolean; message?: string }> => {
      setStatus("loading");
      // Forget a cart the server no longer has (finished, removed) so the next try starts a new one.
      const forgetCart = () => {
        tokenRef.current = null;
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch {
          /* ignore */
        }
      };
      const attempt = async () => run(await ensureToken());
      try {
        let next: Cart;
        try {
          next = await attempt();
        } catch (first) {
          if (first instanceof ApiError && first.status === 404) {
            // Her cart is gone: start a new one and do the same thing again, once.
            forgetCart();
            next = await attempt();
          } else if (!(first instanceof ApiError)) {
            // The connection dropped for a moment (or the server was restarting): one quiet retry.
            await new Promise((resolve) => setTimeout(resolve, 900));
            next = await attempt();
          } else throw first;
        }
        setCart(next);
        setStatus("ready");
        setError(null);
        return { ok: true };
      } catch (cause) {
        const message =
          cause instanceof Error ? cause.message : "تعذّر تحديث السلة";
        setStatus("ready");
        setError(message);
        return { ok: false, message };
      }
    },
    [ensureToken],
  );

  const value = useMemo<CartContextValue>(() => {
    const putQuantity = (variantId: string, quantity: number) =>
      mutate((token) =>
        clientFetch<Cart>(`/v1/carts/${token}/items`, {
          method: "PUT",
          body: { variantId, quantity },
        }),
      );
    const setQuantity = async (variantId: string, quantity: number) => (await putQuantity(variantId, quantity)).ok;

    return {
      cart,
      count: cart?.itemCount ?? 0,
      added,
      status,
      error,
      setQuantity,
      add: async (variantId, quantity = 1) => {
        const existing = cart?.items.find(
          (item) => item.variantId === variantId,
        );
        const target = Math.min(20, (existing?.quantity ?? 0) + quantity);
        const result = await putQuantity(variantId, target);
        if (result.ok) setAdded((current) => current + 1);
        if (result.ok && typeof navigator !== "undefined" && navigator.vibrate)
          navigator.vibrate(10);
        return result;
      },
      remove: async (variantId) => {
        await setQuantity(variantId, 0);
      },
      applyCoupon: (code) =>
        mutate(async (token) => {
          const next = await clientFetch<Cart>(`/v1/carts/${token}/coupon`, {
            method: "POST",
            body: { code },
          });
          if (next.rejectedCoupon && next.rejectedCoupon.applied === false)
            throw new Error(next.rejectedCoupon.message);
          return next;
        }),
      removeCoupon: async () => {
        await mutate((token) =>
          clientFetch<Cart>(`/v1/carts/${token}/coupon`, { method: "DELETE" }),
        );
      },
      quoteShipping: async (governorate, area) => {
        await mutate((token) =>
          clientFetch<Cart>(`/v1/carts/${token}/shipping`, {
            method: "POST",
            body: area ? { governorate, area } : { governorate },
          }),
        );
      },
      refresh: async () => {
        const token = tokenRef.current ?? readToken();
        if (token) await load(token);
      },
      clearLocalToken: () => {
        tokenRef.current = null;
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch {
          /* ignore */
        }
        setCart(null);
      },
    };
  }, [added, cart, error, load, mutate, status]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}
