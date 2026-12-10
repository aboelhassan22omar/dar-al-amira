"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

type Coupon = {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minCartValue: number | null;
  endsAt: string | null;
  usageLimit: number | null;
  usageCount: number;
  active: boolean;
};

const money = (piasters: number) =>
  new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 0 }).format(piasters / 100);
const day = (iso: string) =>
  new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date(iso));

/**
 * Discount codes: make one (a percentage or an amount off), switch it on or off, delete it. The store
 * checks the rules itself at checkout (minimum, end date, how many times it can be used).
 */
export default function Coupons() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [items, setItems] = useState<Coupon[] | null>(null);
  const [type, setType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const response = await fetch(`${api}/v1/admin/coupons`, { credentials: "include" });
    if (!response.ok) return setMessage({ ok: false, text: "الكوبونات ماتحمّلتش، جرّبي تاني." });
    const body = (await response.json()) as { coupons: Coupon[] };
    setItems(body.coupons);
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async (path: string, method: string, body?: unknown) => {
    const response = await fetch(`${api}${path}`, {
      method,
      credentials: "include",
      ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
    });
    const json = (await response.json().catch(() => ({}))) as { error?: string };
    return { ok: response.ok, error: json.error };
  };

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الكوبونات</h1>
          <small>أكواد الخصم: نسبة أو مبلغ، بحد أدنى وتاريخ انتهاء لو حبيتي</small>
        </div>
      </header>

      <section className="card settings-card">
        <h2>
          <Plus size={19} /> كوبون جديد
        </h2>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            const number = (name: string) => {
              const raw = String(form.get(name) ?? "").trim();
              return raw ? Number(raw) : null;
            };
            const value = number("value");
            if (!value || value <= 0) return setMessage({ ok: false, text: "اكتبي قيمة الخصم." });
            if (type === "PERCENT" && value > 100) return setMessage({ ok: false, text: "النسبة لازم تبقى من 1 لـ100." });
            const min = number("min");
            const limit = number("limit");
            const ends = String(form.get("ends") ?? "");
            setBusy(true);
            const result = await send("/v1/admin/coupons", "POST", {
              code: String(form.get("code") ?? ""),
              type,
              value: type === "PERCENT" ? Math.round(value) : Math.round(value * 100),
              minCartValue: min ? Math.round(min * 100) : null,
              endsAt: ends ? new Date(`${ends}T23:59:59+02:00`).toISOString() : null,
              usageLimit: limit ? Math.round(limit) : null,
            });
            setBusy(false);
            if (!result.ok) return setMessage({ ok: false, text: result.error ?? "الكوبون ماتعملش." });
            formElement.reset();
            setMessage({ ok: true, text: "الكوبون اتعمل وشغّال." });
            void load();
          }}
        >
          <div className="settings-columns">
            <label className="field">
              <span>الكود (حروف إنجليزي وأرقام)</span>
              <input name="code" dir="ltr" required minLength={3} maxLength={40} pattern="[A-Za-z0-9_\-]+" placeholder="AMIRA10" />
            </label>
            <label className="field">
              <span>نوع الخصم</span>
              <select value={type} onChange={(event) => setType(event.target.value as "PERCENT" | "FIXED")}>
                <option value="PERCENT">نسبة %</option>
                <option value="FIXED">مبلغ بالجنيه</option>
              </select>
            </label>
            <label className="field">
              <span>{type === "PERCENT" ? "النسبة %" : "المبلغ (جنيه)"}</span>
              <input name="value" type="number" min={1} max={type === "PERCENT" ? 100 : undefined} required />
            </label>
            <label className="field">
              <span>أقل قيمة للطلب (جنيه، اختياري)</span>
              <input name="min" type="number" min={0} />
            </label>
            <label className="field">
              <span>آخر يوم (اختياري)</span>
              <input name="ends" type="date" />
            </label>
            <label className="field">
              <span>يتستخدم كام مرة (اختياري)</span>
              <input name="limit" type="number" min={1} />
            </label>
          </div>
          {message && (
            <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>
              {message.text}
            </p>
          )}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "بيتعمل…" : "اعملي الكوبون"}
          </button>
        </form>
      </section>

      <section className="card">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>الكود</th>
                <th>الخصم</th>
                <th>الشروط</th>
                <th>اتستخدم</th>
                <th>شغّال</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {items === null ? (
                <tr>
                  <td colSpan={6} className="empty-cell">لحظة…</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-cell">مفيش كوبونات لسه.</td>
                </tr>
              ) : (
                items.map((coupon) => (
                  <tr key={coupon.id}>
                    <td dir="ltr">
                      <b>{coupon.code}</b>
                    </td>
                    <td>{coupon.type === "PERCENT" ? `${coupon.value.toLocaleString("ar-EG")}٪` : money(coupon.value)}</td>
                    <td className="table-sub">
                      {[
                        coupon.minCartValue ? `من ${money(coupon.minCartValue)}` : null,
                        coupon.endsAt ? `لحد ${day(coupon.endsAt)}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "من غير شروط"}
                    </td>
                    <td>
                      {coupon.usageCount.toLocaleString("ar-EG")}
                      {coupon.usageLimit ? ` من ${coupon.usageLimit.toLocaleString("ar-EG")}` : ""}
                    </td>
                    <td>
                      <label className="switch-row">
                        <input
                          type="checkbox"
                          checked={coupon.active}
                          onChange={async () => {
                            const result = await send(`/v1/admin/coupons/${coupon.id}`, "PATCH", { active: !coupon.active });
                            if (!result.ok) setMessage({ ok: false, text: result.error ?? "ماتغيّرش." });
                            void load();
                          }}
                        />
                        <span>{coupon.active ? "شغّال" : "واقف"}</span>
                      </label>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-label={`امسحي ${coupon.code}`}
                        onClick={async () => {
                          if (!window.confirm(`تمسحي الكوبون ${coupon.code}؟`)) return;
                          const result = await send(`/v1/admin/coupons/${coupon.id}`, "DELETE");
                          if (!result.ok) setMessage({ ok: false, text: result.error ?? "ماتمسحش." });
                          void load();
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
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
