"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, ExternalLink, ImageOff, Palette, Save } from "lucide-react";

type Variant = {
  id: string;
  sku: string;
  size: string | null;
  colorId: string | null;
  active: boolean;
  soldOut: boolean;
  color: { id: string; nameAr: string; hex: string } | null;
};
type Product = {
  id: string;
  slug: string;
  sku: string;
  nameAr: string;
  shortDescription: string;
  description: string;
  material: string | null;
  fabric: string | null;
  price: number;
  compareAtPrice: number | null;
  categoryId: string;
  featured: boolean;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  images: { id: string; url: string; alt: string; variantId: string | null; position: number }[];
  variants: Variant[];
  /** Colour ids in the store's order (calm colours first), from the API. */
  colorOrder?: string[];
};
type Category = { id: string; nameAr: string };
type Form = {
  nameAr: string;
  shortDescription: string;
  description: string;
  material: string;
  fabric: string;
  price: string;
  compareAtPrice: string;
  categoryId: string;
  featured: boolean;
  status: Product["status"];
};
type ColorGroup = {
  key: string;
  name: string;
  hex: string | null;
  photo: { url: string; alt: string } | null;
  variants: Variant[];
};

const storefront = process.env.NEXT_PUBLIC_STOREFRONT_URL ?? "http://localhost:3100";
const photoUrl = (url: string) => (/^https?:\/\//.test(url) ? url : `${storefront}${url}`);
/** Piasters to the pounds she types, without a trailing ".00". */
const pounds = (piasters: number) => String(Math.round(piasters) / 100);

/** Field names from the API's validation, in the words of the form. */
const FIELD: Record<string, string> = {
  nameAr: "الاسم",
  shortDescription: "الوصف القصير",
  description: "الوصف",
  material: "الخامة",
  fabric: "النسيج",
  price: "السعر",
  compareAtPrice: "السعر قبل الخصم",
  categoryId: "القسم",
};

const toForm = (product: Product): Form => ({
  nameAr: product.nameAr,
  shortDescription: product.shortDescription,
  description: product.description,
  material: product.material ?? "",
  fabric: product.fabric ?? "",
  price: pounds(product.price),
  compareAtPrice: product.compareAtPrice ? pounds(product.compareAtPrice) : "",
  categoryId: product.categoryId,
  featured: product.featured,
  status: product.status,
});

/**
 * One colour per row, in the order the storefront shows (calm colours first, then the photos' order).
 * A product's variants are its colours, and for some khimars each colour comes with and without niqab.
 */
function groupColors(product: Product): ColorGroup[] {
  const groups = new Map<string, ColorGroup>();
  for (const variant of product.variants.filter((entry) => entry.active)) {
    const key = variant.colorId ?? "none";
    const group = groups.get(key) ?? {
      key,
      name: variant.color?.nameAr ?? "من غير لون",
      hex: variant.color?.hex ?? null,
      photo: null,
      variants: [],
    };
    group.variants.push(variant);
    groups.set(key, group);
  }
  const rank = new Map<string, number>();
  const images = [...product.images].sort((a, b) => a.position - b.position);
  for (const [index, image] of images.entries()) {
    const owner = product.variants.find((variant) => variant.id === image.variantId);
    if (!owner) continue;
    const key = owner.colorId ?? "none";
    const group = groups.get(key);
    if (group && !group.photo) group.photo = { url: photoUrl(image.url), alt: image.alt };
    if (!rank.has(key)) rank.set(key, index);
  }
  for (const group of groups.values())
    group.variants.sort((a, b) => (a.size ?? "").localeCompare(b.size ?? "", "ar") || a.sku.localeCompare(b.sku));
  const storeRank = (key: string) => {
    const index = product.colorOrder?.indexOf(key) ?? -1;
    return index < 0 ? 1e4 : index;
  };
  return [...groups.values()].sort(
    (a, b) => storeRank(a.key) - storeRank(b.key) || (rank.get(a.key) ?? 1e4) - (rank.get(b.key) ?? 1e4),
  );
}

export default function EditProduct() {
  const { id } = useParams<{ id: string }>();
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [stockError, setStockError] = useState("");

  const load = useCallback(async () => {
    const [productResponse, categoryResponse] = await Promise.all([
      fetch(`${api}/v1/admin/products/${encodeURIComponent(id)}`, { credentials: "include" }),
      fetch(`${api}/v1/admin/categories`, { credentials: "include" }),
    ]);
    if (productResponse.status === 401) {
      setLoadError("سجّلي الدخول الأول عشان تعدّلي المنتج");
      return;
    }
    if (!productResponse.ok) {
      const body = await productResponse.json().catch(() => ({}));
      setLoadError(body.error ?? "مقدرناش نجيب المنتج، جرّبي تاني");
      return;
    }
    const { product: loaded } = (await productResponse.json()) as { product: Product };
    setProduct(loaded);
    setForm(toForm(loaded));
    if (categoryResponse.ok) setCategories(((await categoryResponse.json()).categories ?? []) as Category[]);
  }, [api, id]);

  useEffect(() => {
    load().catch(() => setLoadError("السيرفر مش بيرد، جرّبي تاني بعد شوية"));
  }, [load]);

  const colors = useMemo(() => (product ? groupColors(product) : []), [product]);
  const hasOptions = colors.some((group) => group.variants.some((variant) => variant.size));
  const soldOutColors = colors.filter((group) => group.variants.every((variant) => variant.soldOut)).length;

  /** Marks variants sold out (or back) at once; the row updates first and rolls back on failure. */
  async function setSoldOut(variantIds: string[], soldOut: boolean) {
    if (!product) return;
    setStockError("");
    const before = product.variants;
    const ids = new Set(variantIds);
    setPending((current) => [...current, ...variantIds]);
    setProduct({
      ...product,
      variants: product.variants.map((variant) => (ids.has(variant.id) ? { ...variant, soldOut } : variant)),
    });
    try {
      const response = await fetch(`${api}/v1/admin/products/${encodeURIComponent(product.id)}/sold-out`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ variantIds, soldOut }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? "التغيير ماتحفظش");
      }
      const { variants } = (await response.json()) as { variants: { id: string; soldOut: boolean }[] };
      const saved = new Map(variants.map((variant) => [variant.id, variant.soldOut]));
      setProduct((current) =>
        current && {
          ...current,
          variants: current.variants.map((variant) =>
            saved.has(variant.id) ? { ...variant, soldOut: saved.get(variant.id)! } : variant,
          ),
        },
      );
    } catch (error) {
      setProduct((current) => current && { ...current, variants: before });
      setStockError(error instanceof Error && error.message !== "Failed to fetch" ? error.message : "السيرفر مش بيرد، جرّبي تاني");
    } finally {
      setPending((current) => current.filter((entry) => !ids.has(entry)));
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || !form) return;
    setSaveMessage(null);
    const price = Math.round(Number(form.price) * 100);
    const compare = form.compareAtPrice.trim() ? Math.round(Number(form.compareAtPrice) * 100) : null;
    if (!Number.isFinite(price) || price <= 0) {
      setSaveMessage({ ok: false, text: "اكتبي السعر بالجنيه، رقم أكبر من صفر" });
      return;
    }
    if (compare !== null && (!Number.isFinite(compare) || compare <= price)) {
      setSaveMessage({ ok: false, text: "السعر قبل الخصم لازم يكون أكبر من السعر، أو سيبيه فاضي" });
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(`${api}/v1/admin/products/${encodeURIComponent(product.id)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          nameAr: form.nameAr,
          shortDescription: form.shortDescription,
          description: form.description,
          material: form.material.trim() || null,
          fabric: form.fabric.trim() || null,
          price,
          compareAtPrice: compare,
          categoryId: form.categoryId,
          featured: form.featured,
          status: form.status,
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const field = body.issues?.[0]?.path as string | undefined;
        const label = field ? FIELD[field.split(".")[0] ?? ""] : undefined;
        // Validation messages from the shared schemas can be in English; the field name is what she needs.
        const reason =
          typeof body.error === "string" && /\p{Script=Arabic}/u.test(body.error) ? body.error : "راجعي القيمة دي (قصيرة أو طويلة زيادة)";
        setSaveMessage({
          ok: false,
          text: label ? `${label}: ${reason}` : (body.error ?? "التعديل ماتحفظش، جرّبي تاني"),
        });
        return;
      }
      setProduct(body.product as Product);
      setForm(toForm(body.product as Product));
      setSaveMessage({ ok: true, text: "اتحفظ" });
    } catch {
      setSaveMessage({ ok: false, text: "السيرفر مش بيرد، جرّبي تاني" });
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((current) => current && { ...current, [key]: value });
    setSaveMessage(null);
  };

  if (!product || !form)
    return (
      <>
        <header className="topbar">
          <div>
            <Link className="back-link" href="/products">
              <ArrowRight size={16} /> المنتجات
            </Link>
            <h1>تعديل المنتج</h1>
          </div>
        </header>
        <section className="card">
          <p className={loadError ? "form-error" : "auth-wait"} role={loadError ? "alert" : undefined}>
            {loadError || "بنحمّل المنتج…"}
          </p>
        </section>
      </>
    );

  return (
    <>
      <header className="topbar product-edit-top">
        <div>
          <Link className="back-link" href="/products">
            <ArrowRight size={16} /> المنتجات
          </Link>
          <h1>{product.nameAr}</h1>
          <small dir="ltr" className="table-sub">
            {product.sku}
          </small>
        </div>
        <a className="btn btn-secondary" href={`${storefront}/products/${product.slug}`} target="_blank" rel="noreferrer">
          <ExternalLink size={17} /> شوفيه في المتجر
        </a>
      </header>

      <div className="settings-grid product-edit">
        <section className="card settings-card" aria-labelledby="colors-title">
          <h2 id="colors-title">
            <Palette size={19} /> الألوان
          </h2>
          <p className="section-note">
            {colors.length
              ? `دوسي على اللون اللي خلص، وهيظهر في المتجر عليه علامة «خلصان» ومحدش هيقدر يطلبه. التغيير بيتحفظ على طول.${
                  soldOutColors ? ` (${soldOutColors} من ${colors.length} خلصان دلوقتي)` : ""
                }`
              : "المنتج ده مالوش ألوان."}
          </p>
          {stockError && (
            <p className="form-error" role="alert">
              {stockError}
            </p>
          )}
          <ul className="color-stock">
            {colors.map((group) => {
              const allOut = group.variants.every((variant) => variant.soldOut);
              const someOut = !allOut && group.variants.some((variant) => variant.soldOut);
              const busy = group.variants.some((variant) => pending.includes(variant.id));
              const showOptions = hasOptions && group.variants.some((variant) => variant.size);
              return (
                <li key={group.key} className={`color-stock-row ${allOut ? "is-out" : ""}`}>
                  <span className="color-stock-photo">
                    {group.photo ? (
                      <img src={group.photo.url} alt="" loading="lazy" width={54} height={72} />
                    ) : (
                      <ImageOff size={18} aria-hidden="true" />
                    )}
                  </span>
                  <span className="color-stock-name">
                    <span className="color-stock-title">
                      {group.hex && <i className="color-dot" style={{ background: group.hex }} aria-hidden="true" />}
                      <strong>{group.name}</strong>
                    </span>
                    <small>
                      {allOut
                        ? "خلصان في المتجر"
                        : someOut
                          ? "فيه اختيار منه خلصان"
                          : showOptions
                            ? group.variants.length === 2
                              ? "اختيارين"
                              : `${group.variants.length} اختيارات`
                            : "متاح في المتجر"}
                    </small>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={!allOut}
                    aria-label={`${group.name}: ${allOut ? "خلصان، دوسي عشان يرجع متاح" : "متاح، دوسي لو خلص"}`}
                    className={`stock-switch ${allOut ? "is-out" : ""}`}
                    disabled={busy}
                    onClick={() => void setSoldOut(group.variants.map((variant) => variant.id), !allOut)}
                  >
                    <span className="stock-switch-track" aria-hidden="true">
                      <span />
                    </span>
                    {allOut ? "خلصان" : "متاح"}
                  </button>
                  {showOptions && (
                    <span className="option-stock" role="group" aria-label={`اختيارات ${group.name}`}>
                      {group.variants.map((variant) => (
                        <button
                          key={variant.id}
                          type="button"
                          aria-pressed={variant.soldOut}
                          className={`option-chip ${variant.soldOut ? "is-out" : ""}`}
                          disabled={pending.includes(variant.id)}
                          onClick={() => void setSoldOut([variant.id], !variant.soldOut)}
                        >
                          {variant.size ?? variant.sku}
                          <small>{variant.soldOut ? "خلصان" : "متاح"}</small>
                        </button>
                      ))}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <form className="card settings-card" onSubmit={(event) => void save(event)} aria-labelledby="details-title">
          <h2 id="details-title">بيانات المنتج</h2>
          <div className="settings-columns">
            <label className="field settings-wide">
              <span>الاسم بالعربي</span>
              <input value={form.nameAr} onChange={(e) => set("nameAr", e.target.value)} required minLength={2} maxLength={160} />
            </label>
            <label className="field settings-wide">
              <span>وصف قصير (بيظهر تحت الاسم)</span>
              <input
                value={form.shortDescription}
                onChange={(e) => set("shortDescription", e.target.value)}
                required
                minLength={10}
                maxLength={300}
              />
            </label>
            <label className="field settings-wide">
              <span>الوصف</span>
              <textarea
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                required
                minLength={10}
                maxLength={4000}
                rows={5}
              />
            </label>
            <label className="field">
              <span>الخامة</span>
              <input value={form.material} onChange={(e) => set("material", e.target.value)} maxLength={120} />
            </label>
            <label className="field">
              <span>النسيج</span>
              <input value={form.fabric} onChange={(e) => set("fabric", e.target.value)} maxLength={120} />
            </label>
            <label className="field">
              <span>السعر (جنيه)</span>
              <input
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
                inputMode="decimal"
                type="number"
                min={1}
                step="0.01"
                required
                dir="ltr"
              />
            </label>
            <label className="field">
              <span>السعر قبل الخصم (اختياري)</span>
              <input
                value={form.compareAtPrice}
                onChange={(e) => set("compareAtPrice", e.target.value)}
                inputMode="decimal"
                type="number"
                min={0}
                step="0.01"
                placeholder="سيبيه فاضي لو مفيش خصم"
                dir="ltr"
              />
            </label>
            <label className="field">
              <span>القسم</span>
              <select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)} required>
                {!categories.some((category) => category.id === form.categoryId) && (
                  <option value={form.categoryId}>القسم الحالي</option>
                )}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nameAr}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>الحالة</span>
              <select value={form.status} onChange={(e) => set("status", e.target.value as Form["status"])}>
                <option value="ACTIVE">ظاهر في المتجر</option>
                <option value="DRAFT">مخفي</option>
                {product.status === "ARCHIVED" && <option value="ARCHIVED">مؤرشف</option>}
              </select>
            </label>
            <label className="switch-row settings-wide product-featured">
              <input type="checkbox" checked={form.featured} onChange={(e) => set("featured", e.target.checked)} />
              <span>مختار في الرئيسية</span>
            </label>
          </div>
          <div className="form-actions product-save">
            <span aria-live="polite">
              {saveMessage && (
                <span className={saveMessage.ok ? "form-success" : "form-error"} role={saveMessage.ok ? undefined : "alert"}>
                  {saveMessage.text}
                </span>
              )}
            </span>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              <Save size={17} /> {saving ? "بنحفظ…" : "احفظي التعديل"}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}
