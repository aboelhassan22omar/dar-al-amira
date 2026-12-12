"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, Search } from "lucide-react";
import { whatsappUrl } from "@amira/validation/phone";

type Customer = {
  id: string;
  name: string;
  phone: string;
  orderCount: number;
  lifetimeValue: number;
  lastOrderAt: string | null;
  createdAt: string;
};

const money = (piasters: number) =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(piasters / 100);
const day = (iso: string) =>
  new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date(iso));

/** Everyone who ordered: how many orders, how much in total (cancelled and returned left out), and when. */
export default function Customers() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [items, setItems] = useState<Customer[] | null>(null);
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams({ limit: "100" });
    if (query.trim()) params.set("q", query.trim());
    const response = await fetch(`${api}/v1/admin/customers?${params}`, { credentials: "include" });
    if (!response.ok) return setProblem("العملاء ماتحمّلوش، جرّبي تاني.");
    setProblem("");
    const body = (await response.json()) as { items: Customer[] };
    setItems(body.items);
  }, [api, query]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <>
      <header className="topbar">
        <div>
          <h1>العملاء</h1>
          <small>كل اللي طلبوا من المتجر، وعدد طلباتهم وإجمالي مشترياتهم</small>
        </div>
      </header>
      <section className="card">
        <div className="field">
          <label htmlFor="customer-search">
            <Search size={15} /> دوّري بالاسم أو الموبايل
          </label>
          <input id="customer-search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        {problem && <p className="form-error">{problem}</p>}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>الاسم</th>
                <th>الموبايل</th>
                <th>الطلبات</th>
                <th>إجمالي المشتريات</th>
                <th>آخر طلب</th>
              </tr>
            </thead>
            <tbody>
              {items === null ? (
                <tr>
                  <td colSpan={5} className="empty-cell">لحظة…</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-cell">
                    {query ? "مفيش عميلة بالاسم أو الرقم ده." : "العملاء هيظهروا هنا بعد أول طلب."}
                  </td>
                </tr>
              ) : (
                items.map((customer) => (
                  <tr key={customer.id}>
                    <td>
                      <b>{customer.name}</b>
                    </td>
                    <td>
                      {/* WhatsApp only (owner, 2026-12-11): the number opens a chat, never a call. */}
                      {whatsappUrl(customer.phone) ? (
                        <a
                          dir="ltr"
                          href={whatsappUrl(customer.phone)!}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`واتساب ${customer.name}: ${customer.phone}`}
                        >
                          <MessageCircle size={14} /> {customer.phone}
                        </a>
                      ) : (
                        <span dir="ltr">{customer.phone}</span>
                      )}
                    </td>
                    <td>{customer.orderCount.toLocaleString("ar-EG")}</td>
                    <td>{money(customer.lifetimeValue)}</td>
                    <td>{customer.lastOrderAt ? day(customer.lastOrderAt) : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
