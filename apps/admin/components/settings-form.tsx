"use client";

import { useEffect, useState } from "react";
import { Check, MessageCircle, Plus, Save, Trash2, Truck, Wallet } from "lucide-react";
import { normalizeEgyptianMobile } from "@amira/validation/phone";

type Zone = {
  id: string;
  name: string;
  governorates: string[];
  areas: string[];
  rate: number;
  minDays: number;
  maxDays: number;
  active: boolean;
};

type PayKey = "cod" | "vodafoneCash" | "instapay";
const PAY_ROWS: { key: PayKey; title: string; hint: string; detail?: { field: "number" | "address"; label: string; placeholder: string } }[] = [
  { key: "cod", title: "الدفع عند الاستلام", hint: "العميلة تدفع للمندوب" },
  {
    key: "vodafoneCash",
    title: "فودافون كاش",
    hint: "العميلة تحوّل وترفع صورة التحويل",
    detail: { field: "number", label: "رقم فودافون كاش اللي هيتحول عليه", placeholder: "010xxxxxxxx" },
  },
  {
    key: "instapay",
    title: "إنستاباي",
    hint: "العميلة تحوّل وترفع صورة التحويل",
    detail: { field: "address", label: "عنوان إنستاباي أو رقمه", placeholder: "name@instapay" },
  },
];

const initial = {
  payment: {
    cod: { enabled: true, fee: 0 },
    vodafoneCash: { enabled: false, fee: 0, number: "" },
    instapay: { enabled: false, fee: 0, address: "" },
  } as Record<PayKey, { enabled: boolean; fee: number; number?: string; address?: string }>,
  // Empty until the saved settings arrive: nothing made up here can ever be saved over the real ones.
  store: {
    whatsapp: "",
    whatsappSecondary: "",
    facebook: "",
    instagram: "",
    tiktok: "",
  } as Record<string, string>,
  announcement: {
    active: false,
    textAr: "",
    textEn: "",
  },
  shipping: {
    defaultRate: 6500,
    freeThreshold: 150000,
    /** The shipping offer: taken off every zone's price, shown struck through at checkout. */
    discount: 0,
    /** Order-value tiers: from minSubtotal (piastres) shipping is percent% off the zone price (100 = free). */
    tiers: [] as { minSubtotal: number; percent: number }[],
    zones: [
      {
        id: "cairo",
        name: "القاهرة والجيزة",
        governorates: ["القاهرة", "الجيزة"],
        areas: [],
        rate: 5500,
        minDays: 1,
        maxDays: 3,
        active: true,
      },
      {
        id: "delta",
        name: "الدلتا",
        governorates: [
          "الدقهلية",
          "الشرقية",
          "الغربية",
          "المنوفية",
          "القليوبية",
        ],
        areas: [],
        rate: 6500,
        minDays: 2,
        maxDays: 4,
        active: true,
      },
    ] as Zone[],
  },
};

/** The contact fields; WhatsApp is the only way customers reach the shop (owner, 2026-12-11). */
const CONTACT_FIELDS: { key: string; label: string; placeholder: string; phone?: boolean }[] = [
  { key: "whatsapp", label: "رقم واتساب الأساسي", placeholder: "01027106957", phone: true },
  { key: "whatsappSecondary", label: "رقم واتساب تاني (لو فيه)", placeholder: "01xxxxxxxxx", phone: true },
  { key: "facebook", label: "رابط صفحة فيسبوك", placeholder: "https://www.facebook.com/..." },
  { key: "instagram", label: "رابط إنستجرام (لو فيه)", placeholder: "https://www.instagram.com/..." },
  { key: "tiktok", label: "رابط تيك توك (لو فيه)", placeholder: "https://www.tiktok.com/@..." },
];

export function SettingsForm() {
  const [data, setData] = useState(initial);
  // Saving stays off until the saved settings are loaded, so the empty form never overwrites them.
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";

  useEffect(() => {
    fetch(`${api}/v1/admin/settings`, { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((responseBody) => {
        const saved = responseBody.settings ?? responseBody;
        setData((current) => ({
          store: { ...current.store, ...saved.store },
          announcement: { ...current.announcement, ...saved.announcement },
          shipping: { ...current.shipping, ...saved.shipping },
          payment: { ...current.payment, ...saved.payment },
        }));
        setLoaded(true);
      })
      .catch(() => setStatus("error"));
  }, [api]);

  const updateZone = (id: string, patch: Partial<Zone>) =>
    setData((current) => ({
      ...current,
      shipping: {
        ...current.shipping,
        zones: current.shipping.zones.map((zone) =>
          zone.id === id ? { ...zone, ...patch } : zone,
        ),
      },
    }));

  // A number that is not an Egyptian mobile would make a WhatsApp button that opens nothing.
  const badNumbers = CONTACT_FIELDS.filter(
    (field) => field.phone && data.store[field.key]?.trim() && !normalizeEgyptianMobile(data.store[field.key]),
  );

  async function save() {
    if (!loaded || badNumbers.length) return;
    setStatus("saving");
    try {
      const response = await fetch(`${api}/v1/admin/settings`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error();
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="settings-grid">
      <section className="card settings-card">
        <h2>
          <MessageCircle size={19} /> التواصل
        </h2>
        <small className="table-sub">
          اكتبي رقم الموبايل زي ما بتكتبيه عادي، مثلًا 01027106957 (من غير +20). أي رابط فاضي مش هيظهر في المتجر.
        </small>
        <div className="settings-columns">
          {CONTACT_FIELDS.map((field) => {
            const invalid = badNumbers.includes(field);
            return (
              <label className="field" key={field.key}>
                <span>{field.label}</span>
                <input
                  dir="ltr"
                  inputMode={field.phone ? "tel" : "url"}
                  placeholder={field.placeholder}
                  aria-invalid={invalid}
                  value={data.store[field.key] ?? ""}
                  onChange={(e) =>
                    setData({
                      ...data,
                      store: { ...data.store, [field.key]: e.target.value },
                    })
                  }
                />
                {invalid && <small className="form-error">الرقم ده مش رقم موبايل مصري، راجعيه (مثلًا 01027106957)</small>}
              </label>
            );
          })}
        </div>
      </section>

      <section className="card settings-card">
        <h2>شريط الإعلان والعروض</h2>
        <label className="switch-row">
          <input
            type="checkbox"
            checked={data.announcement.active}
            onChange={(e) =>
              setData({
                ...data,
                announcement: {
                  ...data.announcement,
                  active: e.target.checked,
                },
              })
            }
          />
          <span>إظهار الإعلان أعلى المتجر</span>
        </label>
        <div className="settings-columns">
          <label className="field">
            <span>النص العربي</span>
            <input
              value={data.announcement.textAr}
              onChange={(e) =>
                setData({
                  ...data,
                  announcement: {
                    ...data.announcement,
                    textAr: e.target.value,
                  },
                })
              }
            />
          </label>
          <label className="field">
            <span>النص الإنجليزي</span>
            <input
              dir="ltr"
              value={data.announcement.textEn}
              onChange={(e) =>
                setData({
                  ...data,
                  announcement: {
                    ...data.announcement,
                    textEn: e.target.value,
                  },
                })
              }
            />
          </label>
        </div>
      </section>

      <section className="card settings-card settings-wide">
        <h2>
          <Wallet size={19} /> طرق الدفع
        </h2>
        <small className="table-sub">
          كل طرق الدفع من غير رسوم على العميلة. فودافون كاش وإنستاباي مش بيظهروا للعميلة غير لما تشغّليهم وتكتبي الرقم.
        </small>
        {PAY_ROWS.map(({ key, title, hint, detail }) => {
          const row = data.payment[key];
          const set = (patch: Partial<typeof row>) =>
            setData({ ...data, payment: { ...data.payment, [key]: { ...row, ...patch } } });
          return (
            <div className="pay-row" key={key}>
              <label className="switch-row">
                <input type="checkbox" checked={row.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
                <span>
                  <b>{title}</b> <small className="table-sub">{hint}</small>
                </span>
              </label>
              <div className="settings-columns">
                {detail && (
                  <label className="field">
                    <span>{detail.label}</span>
                    <input
                      dir="ltr"
                      placeholder={detail.placeholder}
                      value={row[detail.field] ?? ""}
                      onChange={(e) => set({ [detail.field]: e.target.value })}
                    />
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <section className="card settings-card settings-wide">
        <h2>
          <Truck size={19} /> الشحن حسب المنطقة
        </h2>
        <div className="settings-columns">
          <label className="field">
            <span>سعر الشحن الافتراضي (جنيه)</span>
            <input
              type="number"
              min="0"
              value={data.shipping.defaultRate / 100}
              onChange={(e) =>
                setData({
                  ...data,
                  shipping: {
                    ...data.shipping,
                    defaultRate: Number(e.target.value) * 100,
                  },
                })
              }
            />
          </label>
          <label className="field">
            <span>الشحن مجاني عند وصول الطلب إلى (جنيه)</span>
            <input
              type="number"
              min="0"
              value={data.shipping.freeThreshold / 100}
              onChange={(e) =>
                setData({
                  ...data,
                  shipping: {
                    ...data.shipping,
                    freeThreshold: Number(e.target.value) * 100,
                  },
                })
              }
            />
          </label>
          <label className="field">
            <span>خصم الشحن على كل المحافظات (جنيه)</span>
            <input
              type="number"
              min="0"
              value={(data.shipping.discount ?? 0) / 100}
              onChange={(e) =>
                setData({
                  ...data,
                  shipping: {
                    ...data.shipping,
                    discount: Math.max(0, Math.round(Number(e.target.value) * 100)),
                  },
                })
              }
            />
            <small className="table-sub">
              العميلة تشوف سعر المنطقة متشطب وجنبه السعر بعد الخصم في صفحة إتمام الطلب. 0 = من غير عرض.
            </small>
          </label>
        </div>
        <h3>خصم الشحن حسب قيمة الطلب</h3>
        <small className="table-sub">
          على سعر المنطقة الأصلي، والعميلة بتدفع الأرخص بينه وبين خصم الشحن اللي فوق. 100٪ = شحن مجاني. الشريط
          اللي فوق الموقع بيتكتب من هنا.
        </small>
        <div className="zone-list">
          {(data.shipping.tiers ?? []).map((tier, index) => (
            <article className="zone-row tier-row" key={index}>
              <label className="field">
                <span>لما المنتجات توصل (جنيه)</span>
                <input
                  type="number"
                  min="0"
                  value={tier.minSubtotal / 100}
                  onChange={(e) =>
                    setData({
                      ...data,
                      shipping: {
                        ...data.shipping,
                        tiers: data.shipping.tiers.map((item, i) =>
                          i === index ? { ...item, minSubtotal: Math.max(0, Math.round(Number(e.target.value) * 100)) } : item,
                        ),
                      },
                    })
                  }
                />
              </label>
              <label className="field">
                <span>خصم على الشحن (٪)</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={tier.percent}
                  onChange={(e) =>
                    setData({
                      ...data,
                      shipping: {
                        ...data.shipping,
                        tiers: data.shipping.tiers.map((item, i) =>
                          i === index
                            ? { ...item, percent: Math.min(100, Math.max(1, Math.round(Number(e.target.value)))) }
                            : item,
                        ),
                      },
                    })
                  }
                />
              </label>
              <button
                className="icon-action danger"
                aria-label="حذف الخصم"
                onClick={() =>
                  setData({
                    ...data,
                    shipping: { ...data.shipping, tiers: data.shipping.tiers.filter((_, i) => i !== index) },
                  })
                }
              >
                <Trash2 size={17} />
              </button>
            </article>
          ))}
        </div>
        <button
          className="btn btn-secondary"
          onClick={() =>
            setData({
              ...data,
              shipping: {
                ...data.shipping,
                tiers: [...(data.shipping.tiers ?? []), { minSubtotal: 100000, percent: 50 }],
              },
            })
          }
        >
          <Plus size={17} /> إضافة خصم حسب قيمة الطلب
        </button>
        <h3>المناطق</h3>
        <div className="zone-list">
          {data.shipping.zones.map((zone) => (
            <article className="zone-row" key={zone.id}>
              <input
                aria-label="اسم المنطقة"
                value={zone.name}
                onChange={(e) => updateZone(zone.id, { name: e.target.value })}
              />
              <input
                aria-label="المحافظات"
                value={zone.governorates.join("، ")}
                onChange={(e) =>
                  updateZone(zone.id, {
                    governorates: e.target.value
                      .split(/[،,]/)
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
              />
              <input
                aria-label="المناطق"
                placeholder="مناطق محددة (اختياري)"
                value={zone.areas.join("، ")}
                onChange={(e) =>
                  updateZone(zone.id, {
                    areas: e.target.value
                      .split(/[،,]/)
                      .map((x) => x.trim())
                      .filter(Boolean),
                  })
                }
              />
              <input
                aria-label="السعر"
                type="number"
                min="0"
                value={zone.rate / 100}
                onChange={(e) =>
                  updateZone(zone.id, { rate: Number(e.target.value) * 100 })
                }
              />
              <button
                className="icon-action danger"
                aria-label="حذف المنطقة"
                onClick={() =>
                  setData({
                    ...data,
                    shipping: {
                      ...data.shipping,
                      zones: data.shipping.zones.filter(
                        (item) => item.id !== zone.id,
                      ),
                    },
                  })
                }
              >
                <Trash2 size={17} />
              </button>
            </article>
          ))}
        </div>
        <button
          className="btn btn-secondary"
          onClick={() =>
            setData({
              ...data,
              shipping: {
                ...data.shipping,
                zones: [
                  ...data.shipping.zones,
                  {
                    id: crypto.randomUUID(),
                    name: "منطقة جديدة",
                    governorates: ["المحافظة"],
                    areas: [],
                    rate: data.shipping.defaultRate,
                    minDays: 2,
                    maxDays: 5,
                    active: true,
                  },
                ],
              },
            })
          }
        >
          <Plus size={17} /> إضافة منطقة شحن
        </button>
      </section>
      <div className="settings-savebar">
        <span>
          {status === "saved" ? (
            <>
              <Check size={17} /> تم حفظ كل التغييرات
            </>
          ) : status === "error" ? (
            loaded ? "تعذر الحفظ — تأكدي من تسجيل الدخول وتشغيل الخادم" : "الإعدادات ماتحمّلتش، حدّثي الصفحة وجرّبي تاني"
          ) : badNumbers.length ? (
            "راجعي رقم الواتساب الأول"
          ) : !loaded ? (
            "بتتحمّل الإعدادات…"
          ) : (
            "التغييرات تُطبّق على الطلبات الجديدة فور حفظها"
          )}
        </span>
        <button
          className="btn btn-primary"
          onClick={save}
          disabled={!loaded || status === "saving" || badNumbers.length > 0}
        >
          <Save size={17} />{" "}
          {status === "saving" ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
        </button>
      </div>
    </div>
  );
}
