import Link from "next/link";
import {
  Boxes,
  ChartNoAxesCombined,
  ClipboardList,
  LayoutDashboard,
  Percent,
  Settings,
  ShoppingBag,
  Users,
} from "lucide-react";
const nav = [
  ["/", LayoutDashboard, "نظرة عامة"],
  ["/orders", ClipboardList, "الطلبات"],
  ["/products", ShoppingBag, "المنتجات"],
  ["/categories", Boxes, "الأقسام"],
  ["/coupons", Percent, "الكوبونات"],
  ["/customers", Users, "العملاء"],
  ["/analytics", ChartNoAxesCombined, "الإحصائيات"],
  ["/settings", Settings, "الإعدادات"],
] as const;
export function Sidebar() {
  return (
    <aside className="sidebar">
      <Link className="sidebar-brand" href="/">
        <img src={`${process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3100"}/brand/crown-mark.svg`} alt="" width={36} height={36} />
          <span className="brand-words"><b>دار الأميرة</b><small>لوحة الإدارة</small></span>
      </Link>
      <nav aria-label="لوحة الإدارة">
        {nav.map(([href, Icon, label]) => (
          <Link href={href} key={href}>
            <Icon size={20} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
      <div className="sidebar-footer">
        <strong>المالك</strong>
        <br />
        <small>إدارة دار الأميرة</small>
      </div>
    </aside>
  );
}
