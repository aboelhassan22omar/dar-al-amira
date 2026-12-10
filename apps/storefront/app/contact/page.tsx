"use client";

import { Facebook, MessageCircle } from "lucide-react";
import { useStorefront } from "@/components/storefront-provider";
import { whatsappLink } from "@/lib/display";

export default function ContactPage() {
  const { locale, settings, track } = useStorefront();
  const ar = locale === "ar";
  const store = settings.store;
  const whatsappNumbers = [
    store.whatsapp || "01027106957",
    store.whatsappSecondary || "01000000000",
  ].filter((number, index, values) => number && values.indexOf(number) === index);
  const facebook = store.facebook || "https://www.facebook.com/share/1CPtoaaukm/";

  return (
    <main id="content" className="container route-enter contact-page">
      <header className="page-hero contact-hero">
        <h1>{ar ? "تواصلي معنا" : "Contact us"}</h1>
        <p>{ar ? "اختاري واتساب أو فيسبوك وسنرد عليكِ في أقرب وقت." : "Choose WhatsApp or Facebook and we will reply shortly."}</p>
      </header>

      <section className="contact-channels" aria-label={ar ? "طرق التواصل" : "Contact channels"}>
        <article className="channel-card whatsapp-channel">
          <div className="channel-icon"><MessageCircle aria-hidden="true" /></div>
          <div>
            <h2>{ar ? "واتساب" : "WhatsApp"}</h2>
            <p>{ar ? "اضغطي على الرقم لبدء المحادثة" : "Tap a number to start chatting"}</p>
          </div>
          <div className="channel-actions">
            {whatsappNumbers.map((number) => (
              <a
                href={whatsappLink(number, ar ? "السلام عليكم، أريد الاستفسار عن منتج" : "Hello, I have a product question") ?? "#"}
                target="_blank"
                rel="noreferrer"
                dir="ltr"
                key={number}
                onClick={() => track("whatsapp_click")}
              >
                <MessageCircle size={18} aria-hidden="true" /> {number}
              </a>
            ))}
          </div>
        </article>

        <article className="channel-card facebook-channel">
          <div className="channel-icon"><Facebook aria-hidden="true" /></div>
          <div>
            <h2>{ar ? "فيسبوك" : "Facebook"}</h2>
            <p>{ar ? "تابعي الجديد والعروض وتواصلي معنا" : "Follow new arrivals and offers"}</p>
          </div>
          <div className="channel-actions">
            <a href={facebook} target="_blank" rel="noreferrer">
              <Facebook size={18} aria-hidden="true" />
              {ar ? "دار الأميرة على فيسبوك" : "Dar Al-Amira on Facebook"}
            </a>
          </div>
        </article>
      </section>
    </main>
  );
}
