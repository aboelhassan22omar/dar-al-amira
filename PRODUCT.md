# دار الأميرة للحجاب والنقاب: Product

## What it is
The online store of **دار الأميرة للحجاب والنقاب** (Dar Al-Amira), an Egyptian shop for hijabs, niqabs,
khimars and modest wear. Customers browse, pick a colour and size, and order with cash on delivery;
shipping reaches every governorate of Egypt.

## Who uses it
- Customers: Egyptian women, mostly on phones, often in the evening, choosing a piece for daily wear,
  a first niqab, an occasion or a gift. Arabic first (RTL), English available.
- The owner and two family members: run the shop from the admin (products, orders, settings) and, next,
  read what visitors do (visits, product views, searches, clicks, best sellers, offers).

## Brand truth (from the owner's campaign poster, 2026-12-09)
- Name: دار الأميرة للحجاب والنقاب. Tagline: «أناقتك.. احتشامك.. سر جمالك».
- Promises: جودة عالية، الشحن لكل المحافظات، أسعار مميزة.
- Do not invent prices, discounts, delivery times or free-shipping offers: they come from the admin settings.

## Surfaces
- Storefront (`apps/storefront`, Next.js): Persuade on the home page, Operate from catalogue to checkout.
- Admin (`apps/admin`): Operate. Analytics comes next.
- API (`apps/api`, Fastify + Prisma/Postgres): prices are always read on the server. Stock is not counted:
  the owner hides a sold-out colour or product herself.

## Status
Live at https://al-amira.aurexis.cc with the owner's real products and photos (`catalog/<slug>`).
Customers reach the shop on WhatsApp only.
