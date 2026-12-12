"use client";

import { Facebook, Instagram, MessageCircle, Music2 } from "lucide-react";
import { useStorefront } from "@/components/storefront-provider";
import { storeWhatsappNumbers, whatsappLink } from "@/lib/display";

/** WhatsApp is the only way to reach the shop (owner, 2026-12-11); the pages below show only what is set. */
export default function ContactPage() {
  const { locale, settings, track } = useStorefront();
  const ar = locale === "ar";
  const store = settings.store;
  const whatsappNumbers = storeWhatsappNumbers(store);
  const socials = [
    { key: "facebook", url: store.facebook, Icon: Facebook, title: ar ? "فيسبوك" : "Facebook", label: ar ? `${store.name} على فيسبوك` : `${store.nameEn || store.name} on Facebook` },
    { key: "instagram", url: store.instagram, Icon: Instagram, title: ar ? "إنستجرام" : "Instagram", label: ar ? `${store.name} على إنستجرام` : `${store.nameEn || store.name} on Instagram` },
    { key: "tiktok", url: store.tiktok, Icon: Music2, title: ar ? "تيك توك" : "TikTok", label: ar ? `${store.name} على تيك توك` : `${store.nameEn || store.name} on TikTok` },
  ].filter((social) => Boolean(social.url?.trim()));

  return (
    <main id="content" className="container route-enter contact-page">
      <header className="page-hero contact-hero">
        <h1>{ar ? "تواصلي معنا" : "Contact us"}</h1>
        <p>
          {ar
            ? "ابعتيلنا على واتساب في أي سؤال عن قطعة أو مقاس أو استبدال، وهنرد عليكِ في أقرب وقت."
            : "Message us on WhatsApp about a piece, a size or an exchange, and we will reply shortly."}
        </p>
      </header>

      <section className="contact-channels" aria-label={ar ? "طرق التواصل" : "Contact channels"}>
        {whatsappNumbers.length > 0 && (
          <article className="channel-card whatsapp-channel">
            <div className="channel-icon"><MessageCircle aria-hidden="true" /></div>
            <div>
              <h2>{ar ? "واتساب" : "WhatsApp"}</h2>
              <p>{ar ? "اضغطي على الرقم وابدئي المحادثة" : "Tap a number to start chatting"}</p>
            </div>
            <div className="channel-actions">
              {whatsappNumbers.map((number) => (
                <a
                  className="btn btn-whatsapp"
                  href={whatsappLink(number, ar ? "السلام عليكم، عايزة أسأل عن قطعة" : "Hello, I have a question about a piece") ?? "#"}
                  target="_blank"
                  rel="noreferrer"
                  dir="ltr"
                  key={number}
                  onClick={() => track("whatsapp_click", { place: "contact" })}
                >
                  <MessageCircle size={18} aria-hidden="true" /> {number}
                </a>
              ))}
            </div>
          </article>
        )}

        {socials.map(({ key, url, Icon, title, label }) => (
          <article className={`channel-card ${key}-channel`} key={key}>
            <div className="channel-icon"><Icon aria-hidden="true" /></div>
            <div>
              <h2>{title}</h2>
              <p>{ar ? "تابعي الجديد والعروض" : "Follow new pieces and offers"}</p>
            </div>
            <div className="channel-actions">
              <a className="btn btn-secondary" href={url} target="_blank" rel="noreferrer">
                <Icon size={18} aria-hidden="true" />
                {label}
              </a>
            </div>
          </article>
        ))}

        {whatsappNumbers.length === 0 && socials.length === 0 && (
          <p className="field-hint">{ar ? "طرق التواصل هتظهر هنا قريب." : "Contact details will appear here soon."}</p>
        )}
      </section>
    </main>
  );
}
