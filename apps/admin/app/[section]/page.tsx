import { notFound } from "next/navigation";
import { SettingsForm } from "@/components/settings-form";
import { PasswordCard } from "@/components/password-card";

/**
 * Only the settings live under this catch-all now; every other section has its own page with real data
 * (orders, products, categories, coupons, customers, analytics).
 */
export default async function Section({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (section !== "settings") notFound();
  return (
    <>
      <header className="topbar">
        <div>
          <h1>الإعدادات</h1>
          <small>التواصل والدفع والشحن وكلمة المرور</small>
        </div>
      </header>
      <SettingsForm />
      <PasswordCard />
    </>
  );
}
