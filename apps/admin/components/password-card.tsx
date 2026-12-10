"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";

/**
 * Change the panel's password (owner, 2026-12-10: the login asks for a password only, and the owner
 * changes it from here whenever she wants). After a change every session ends, so she logs in again.
 */
export function PasswordCard() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <section className="card settings-card settings-wide">
      <h2>
        <KeyRound size={19} /> كلمة مرور لوحة الإدارة
      </h2>
      <small className="table-sub">الدخول بكلمة المرور بس. بعد ما تغيّريها هتسجّلي الدخول من جديد.</small>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const next = String(form.get("next") ?? "");
          if (next !== String(form.get("again") ?? "")) {
            setMessage({ ok: false, text: "كلمة المرور الجديدة مش زي التأكيد." });
            return;
          }
          setBusy(true);
          setMessage(null);
          const response = await fetch(`${api}/v1/admin/password`, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ currentPassword: form.get("current"), newPassword: next }),
          });
          setBusy(false);
          const body = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
          if (!response.ok) {
            setMessage({
              ok: false,
              text: response.status === 401 ? "كلمة المرور الحالية غلط." : (body.error ?? "ماتغيّرتش، جرّبي تاني."),
            });
            return;
          }
          setMessage({ ok: true, text: "اتغيّرت. هتتحوّلي لصفحة الدخول." });
          window.setTimeout(() => window.location.assign("/login"), 1500);
        }}
      >
        <div className="settings-columns">
          <label className="field">
            <span>كلمة المرور الحالية</span>
            <input name="current" type="password" autoComplete="current-password" required />
          </label>
          <label className="field">
            <span>كلمة المرور الجديدة (6 على الأقل)</span>
            <input name="next" type="password" autoComplete="new-password" minLength={6} required />
          </label>
          <label className="field">
            <span>اكتبيها تاني</span>
            <input name="again" type="password" autoComplete="new-password" minLength={6} required />
          </label>
        </div>
        {message && (
          <p className={message.ok ? "form-success" : "form-error"} role={message.ok ? "status" : "alert"}>
            {message.text}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "بيتغيّر…" : "غيّري كلمة المرور"}
        </button>
      </form>
    </section>
  );
}
