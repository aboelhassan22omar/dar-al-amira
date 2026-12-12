"use client";

import { MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { brand } from "@/brand.config";
import { useStorefront } from "./storefront-provider";
import { storeWhatsappNumbers, whatsappLink } from "@/lib/display";

/**
 * WhatsApp is how customers reach the shop (owner, 2026-12-11), so a small velvet button waits in the
 * corner of every page, breathing a soft ring now and then so it is found without shouting. It steps
 * aside where something else holds that corner: a product page (its buy bar, and its own
 * «اسألي على واتساب» link) and the checkout (one button that matters there).
 */
export function WhatsappFloat() {
  const path = usePathname();
  const { locale, settings, track } = useStorefront();
  const ar = locale === "ar";
  const number = storeWhatsappNumbers(settings.store)[0];
  if (!number || path.startsWith("/products/") || path.startsWith("/checkout")) return null;
  const href = whatsappLink(number, ar ? brand.whatsappGreeting : brand.whatsappGreetingEn);
  if (!href) return null;
  return (
    <a
      className="whatsapp-float"
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={ar ? "ابعتيلنا على واتساب" : "Message us on WhatsApp"}
      title={ar ? "ابعتيلنا على واتساب" : "Message us on WhatsApp"}
      onClick={() => track("whatsapp_click", { place: "float" })}
    >
      <span className="whatsapp-ring" aria-hidden="true" />
      <MessageCircle aria-hidden="true" />
    </a>
  );
}
