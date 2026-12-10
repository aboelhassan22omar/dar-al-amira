"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  return (
    <div className="login-shell">
      <form
        className="login"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          const form = new FormData(event.currentTarget);
          const response = await fetch(`${api}/v1/admin/login`, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ password: form.get("password") }),
          });
          setBusy(false);
          if (!response.ok) {
            setError(
              response.status === 429
                ? "محاولات كتير. استني ربع ساعة وجرّبي تاني."
                : "كلمة المرور غلط",
            );
            return;
          }
          // Back to the page she was on before the login (only a page of this panel).
          const next = new URLSearchParams(window.location.search).get("next") ?? "/";
          router.replace(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/");
          router.refresh();
        }}
      >
        <div className="sidebar-brand">
          <img src={`${process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3100"}/brand/crown-mark.svg`} alt="" width={36} height={36} />
          <span className="brand-words"><b>دار الأميرة</b><small>لوحة الإدارة</small></span>
        </div>
        <h1 style={{ fontFamily: "var(--display)" }}>تسجيل الدخول</h1>
        <p>اكتبي كلمة المرور بس.</p>
        <label className="field">
          <span>كلمة المرور</span>
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button
          className="btn btn-primary"
          disabled={busy}
          style={{ width: "100%" }}
        >
          {busy ? "جارٍ الدخول..." : "دخول"}
        </button>
      </form>
    </div>
  );
}
