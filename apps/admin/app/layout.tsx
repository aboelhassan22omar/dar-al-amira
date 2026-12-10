import "./admin.css";
import { Sidebar } from "@/components/sidebar";
import { AuthGate } from "@/components/auth-gate";
export const metadata = {
  title: "إدارة دار الأميرة",
  icons: {
    icon: `${process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3100"}/brand/crown-mark.svg`,
    shortcut: `${process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3100"}/brand/crown-mark.svg`,
    apple: `${process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3100"}/brand/crown-mark.svg`,
  },
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body suppressHydrationWarning>
        <Sidebar />
        <main className="admin-main">
          <AuthGate>{children}</AuthGate>
        </main>
      </body>
    </html>
  );
}
