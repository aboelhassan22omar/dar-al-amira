"use client";

import Link from "next/link";
import { Copy, EyeOff, PackagePlus, Pencil, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Product = {
  id: string;
  nameAr: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  status: string;
  category: { nameAr: string };
  updatedAt: string;
  variants?: { colorId: string | null; active: boolean; soldOut: boolean }[];
};

/** How many of a product's colours are marked sold out (every option of the colour). */
const soldOutColors = (product: Product) => {
  const byColor = new Map<string, boolean>();
  for (const variant of product.variants ?? []) {
    if (!variant.active) continue;
    const key = variant.colorId ?? "none";
    byColor.set(key, (byColor.get(key) ?? true) && variant.soldOut);
  }
  return [...byColor.values()].filter(Boolean).length;
};
const soldOutLabel = (count: number) =>
  count === 1 ? "لون خلصان" : count === 2 ? "لونين خلصانين" : count <= 10 ? `${count} ألوان خلصانة` : `${count} لون خلصان`;
const money = (value: number) =>
  new Intl.NumberFormat("ar-EG", {
    style: "currency",
    currency: "EGP",
    maximumFractionDigits: 0,
  }).format(value / 100);

export default function Products() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [items, setItems] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("جارٍ تحميل المنتجات...");
  const load = useCallback(async () => {
    const response = await fetch(
      `${api}/v1/admin/products?limit=100&q=${encodeURIComponent(query)}`,
      { credentials: "include" },
    );
    if (response.status === 401) {
      setMessage("سجّلي الدخول لعرض المنتجات");
      return;
    }
    const body = await response.json();
    setItems(body.items ?? []);
    setMessage((body.items?.length ?? 0) ? "" : "لا توجد منتجات مطابقة");
  }, [api, query]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 200);
    return () => window.clearTimeout(timer);
  }, [load]);
  const action = async (path: string, method: string) => {
    await fetch(`${api}${path}`, { method, credentials: "include" });
    await load();
  };
  return (
    <>
      <header className="topbar">
        <div>
          <h1>المنتجات</h1>
          <small>الأسعار والعروض والنشر والصور في مكان واحد</small>
        </div>
        <Link className="btn btn-primary" href="/products/new">
          <PackagePlus size={17} /> منتج جديد
        </Link>
      </header>
      <section className="card">
        <label className="admin-search">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="اسم المنتج أو الكود"
          />
        </label>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>المنتج</th>
                <th>القسم</th>
                <th>السعر</th>
                <th>العرض</th>
                <th>الحالة</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {items.map((product) => (
                <tr key={product.id}>
                  <td>
                    <Link className="product-link" href={`/products/${product.id}`}>
                      <strong>{product.nameAr}</strong>
                      <small className="table-sub">{product.sku}</small>
                    </Link>
                  </td>
                  <td>{product.category.nameAr}</td>
                  <td>{money(product.price)}</td>
                  <td>
                    {product.compareAtPrice &&
                    product.compareAtPrice > product.price ? (
                      <>
                        <del>{money(product.compareAtPrice)}</del>
                        <span className="badge active">خصم</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <span
                      className={`badge ${product.status === "ACTIVE" ? "active" : ""}`}
                    >
                      {product.status === "ACTIVE"
                        ? "منشور"
                        : product.status === "DRAFT"
                          ? "مسودة"
                          : "مخفي"}
                    </span>
                    {soldOutColors(product) > 0 && (
                      <small className="table-sub">{soldOutLabel(soldOutColors(product))}</small>
                    )}
                  </td>
                  <td>
                    <div className="row-actions">
                      <Link className="row-edit" href={`/products/${product.id}`}>
                        <Pencil size={15} /> تعديل
                      </Link>
                      <button
                        title="نسخ المنتج"
                        onClick={() =>
                          void action(
                            `/v1/admin/products/${product.id}/duplicate`,
                            "POST",
                          )
                        }
                      >
                        <Copy size={16} />
                      </button>
                      <button
                        title="إخفاء أو حذف"
                        onClick={() =>
                          void action(
                            `/v1/admin/products/${product.id}`,
                            "DELETE",
                          )
                        }
                      >
                        <EyeOff size={16} />
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!items.length && (
                <tr>
                  <td colSpan={6} className="empty-cell">
                    {message}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
