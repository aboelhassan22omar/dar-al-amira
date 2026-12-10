"use client";

import { Save, Tag, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Category = { id: string; nameAr: string };
type Color = { id: string; nameAr: string };
const slugify = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}-]/gu, "")
    .toLowerCase();

export default function NewProduct() {
  const router = useRouter();
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [categories, setCategories] = useState<Category[]>([]);
  const [colors, setColors] = useState<Color[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");

  useEffect(() => {
    Promise.all([
      fetch(`${api}/v1/admin/categories`, { credentials: "include" }).then(
        (r) => r.json(),
      ),
      fetch(`${api}/v1/admin/colors`, { credentials: "include" }).then((r) =>
        r.json(),
      ),
    ])
      .then(([categoryData, colorData]) => {
        setCategories(categoryData.categories ?? []);
        setColors(colorData.colors ?? []);
      })
      .catch(() => setMessage("سجّلي الدخول أولًا لتحميل بيانات المتجر"));
  }, [api]);

  return (
    <>
      <header className="topbar">
        <div>
          <h1>إضافة منتج جديد</h1>
          <small>كل التفاصيل هنا ستظهر في المتجر فور النشر</small>
        </div>
      </header>
      <form
        className="catalog-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setMessage("");
          const values = new FormData(event.currentTarget);
          const nameAr = String(values.get("nameAr") ?? "");
          const price = Math.round(Number(values.get("price")) * 100);
          const compare = Number(values.get("compareAtPrice"));
          const sku = String(values.get("sku") ?? "");
          let imageUrl = String(values.get("imageUrl") ?? "").trim();
          if (imageFile) {
            const extension = imageFile.type === "image/jpeg"
              ? "jpg"
              : imageFile.type.split("/")[1] ?? "webp";
            const key = `products/${Date.now()}-${crypto.randomUUID()}.${extension}`;
            const prepared = await fetch(`${api}/v1/admin/media/upload-url`, {
              method: "POST",
              credentials: "include",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ key, mimeType: imageFile.type, size: imageFile.size }),
            });
            if (!prepared.ok) {
              const result = await prepared.json().catch(() => ({}));
              setBusy(false);
              setMessage(result.error ?? "تعذّر تجهيز رفع الصورة");
              return;
            }
            const urls = (await prepared.json()) as { uploadUrl: string; publicUrl: string };
            const uploaded = await fetch(urls.uploadUrl, {
              method: "PUT",
              headers: { "content-type": imageFile.type },
              body: imageFile,
            });
            if (!uploaded.ok) {
              setBusy(false);
              setMessage("تعذّر رفع الصورة، حاولي مرة أخرى");
              return;
            }
            imageUrl = urls.publicUrl;
            await fetch(`${api}/v1/admin/media`, {
              method: "POST",
              credentials: "include",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                key,
                url: imageUrl,
                originalName: imageFile.name,
                mimeType: imageFile.type,
                size: imageFile.size,
                alt: nameAr,
              }),
            });
          }
          const body = {
            nameAr,
            nameEn: String(values.get("nameEn") ?? ""),
            slug: String(values.get("slug") || slugify(nameAr)),
            sku,
            categoryId: String(values.get("categoryId")),
            shortDescription: String(values.get("shortDescription")),
            shortDescriptionEn: String(values.get("shortDescriptionEn") ?? ""),
            description: String(values.get("description")),
            descriptionEn: String(values.get("descriptionEn") ?? ""),
            material: String(values.get("material") ?? ""),
            fabric: String(values.get("fabric") ?? ""),
            careInstructions: String(values.get("careInstructions") ?? ""),
            price,
            compareAtPrice: compare > 0 ? Math.round(compare * 100) : null,
            status: values.get("status"),
            featured: values.get("featured") === "on",
            bestseller: values.get("bestseller") === "on",
            newArrival: values.get("newArrival") === "on",
            tags: String(values.get("tags") ?? "")
              .split(/[،,]/)
              .map((x) => x.trim())
              .filter(Boolean),
            variants: [
              {
                colorId: values.get("colorId") || null,
                size: values.get("size") || null,
                sku: `${sku}-01`,
                priceAdjustment: 0,
                stock: 0,
                lowStockThreshold: 0,
                active: true,
              },
            ],
            images: imageUrl
              ? [
                  {
                    url: imageUrl,
                    alt: nameAr,
                    position: 0,
                    neutral: values.get("neutral") === "on",
                  },
                ]
              : [],
          };
          const response = await fetch(`${api}/v1/admin/products`, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          });
          setBusy(false);
          if (!response.ok) {
            const result = await response.json().catch(() => ({}));
            setMessage(result.error ?? "تعذر حفظ المنتج");
            return;
          }
          router.push("/products");
          router.refresh();
        }}
      >
        <section className="card settings-card">
          <h2>البيانات الأساسية</h2>
          <div className="settings-columns">
            <label className="field">
              <span>الاسم بالعربي</span>
              <input name="nameAr" required minLength={2} />
            </label>
            <label className="field">
              <span>الاسم بالإنجليزي</span>
              <input name="nameEn" dir="ltr" />
            </label>
            <label className="field">
              <span>رابط المنتج</span>
              <input
                name="slug"
                dir="ltr"
                placeholder="يُنشأ من الاسم تلقائيًا"
              />
            </label>
            <label className="field">
              <span>كود المنتج</span>
              <input name="sku" dir="ltr" required placeholder="MA-001" />
            </label>
            <label className="field">
              <span>القسم</span>
              <select name="categoryId" required>
                <option value="">اختاري القسم</option>
                {categories.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.nameAr}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>الحالة</span>
              <select name="status" defaultValue="ACTIVE">
                <option value="ACTIVE">منشور</option>
                <option value="DRAFT">مسودة</option>
                <option value="ARCHIVED">مخفي</option>
              </select>
            </label>
          </div>
        </section>
        <section className="card settings-card">
          <h2>
            <Tag size={19} /> السعر والعرض
          </h2>
          <div className="settings-columns">
            <label className="field">
              <span>سعر البيع (جنيه)</span>
              <input name="price" type="number" min="0" step="0.01" required />
            </label>
            <label className="field">
              <span>السعر قبل الخصم (اختياري)</span>
              <input name="compareAtPrice" type="number" min="0" step="0.01" />
            </label>
            <label className="field">
              <span>اللون الأول</span>
              <select name="colorId">
                <option value="">بدون لون</option>
                {colors.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.nameAr}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>المقاس (اختياري)</span>
              <input name="size" placeholder="موحد" />
            </label>
          </div>
          <div className="options">
            <label className="switch-row">
              <input name="featured" type="checkbox" /> مختار في الرئيسية
            </label>
            <label className="switch-row">
              <input name="bestseller" type="checkbox" /> الأكثر طلبًا
            </label>
            <label className="switch-row">
              <input name="newArrival" type="checkbox" defaultChecked /> وصل
              حديثًا
            </label>
          </div>
        </section>
        <section className="card settings-card">
          <h2>الوصف</h2>
          <label className="field">
            <span>وصف مختصر بالعربي</span>
            <textarea name="shortDescription" required minLength={10} />
          </label>
          <label className="field">
            <span>وصف كامل بالعربي</span>
            <textarea name="description" required minLength={10} />
          </label>
          <div className="settings-columns">
            <label className="field">
              <span>وصف مختصر بالإنجليزي</span>
              <textarea name="shortDescriptionEn" dir="ltr" />
            </label>
            <label className="field">
              <span>وصف كامل بالإنجليزي</span>
              <textarea name="descriptionEn" dir="ltr" />
            </label>
            <label className="field">
              <span>الخامة</span>
              <input name="material" />
            </label>
            <label className="field">
              <span>نوع القماش</span>
              <input name="fabric" />
            </label>
          </div>
          <label className="field">
            <span>تعليمات العناية</span>
            <textarea name="careInstructions" />
          </label>
          <label className="field">
            <span>وسوم البحث مفصولة بفاصلة</span>
            <input name="tags" />
          </label>
        </section>
        <section className="card settings-card">
          <h2>
            <Upload size={19} /> الصورة
          </h2>
          <label className="product-upload">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                if (file && file.size > 12_000_000) {
                  setMessage("حجم الصورة يجب ألا يتجاوز 12 ميجابايت");
                  event.target.value = "";
                  return;
                }
                if (imagePreview) URL.revokeObjectURL(imagePreview);
                setImageFile(file);
                setImagePreview(file ? URL.createObjectURL(file) : "");
                setMessage("");
              }}
            />
            {imagePreview ? (
              <img src={imagePreview} alt="معاينة صورة المنتج" />
            ) : (
              <span>
                <Upload size={28} />
                <strong>اختاري صورة من الهاتف أو الكمبيوتر</strong>
                <small>JPG أو PNG أو WebP أو AVIF — بحد أقصى 12 ميجابايت</small>
              </span>
            )}
          </label>
          <p className="field-hint">أو ضعي رابطًا مباشرًا للصورة:</p>
          <label className="field">
            <span>رابط الصورة</span>
            <input
              name="imageUrl"
              dir="ltr"
              placeholder="https://... أو /products/photo.png"
            />
          </label>
          <label className="switch-row">
            <input name="neutral" type="checkbox" /> صورة محايدة قابلة لعرض
            ألوان المنتج
          </label>
        </section>
        {message && <p className="form-error">{message}</p>}
        <button className="btn btn-primary" disabled={busy}>
          <Save size={18} /> {busy ? "جارٍ الحفظ..." : "حفظ المنتج"}
        </button>
      </form>
    </>
  );
}
