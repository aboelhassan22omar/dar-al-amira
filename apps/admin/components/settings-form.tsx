"use client";

import { useEffect, useState } from "react";
import { Check, MessageCircle, Plus, Save, Trash2, Truck, Wallet } from "lucide-react";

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
  store: {
    whatsapp: "201000000000",
    whatsappSecondary: "",
    phone: "201000000000",
    facebook: "https://facebook.com/mohajabat.alamira",
  },
  announcement: {
    active: true,
    textAr: "شحن مجاني للطلبات المختارة",
    textEn: "Free shipping on selected orders",
  },
  shipping: {
    defaultRate: 6500,
    freeThreshold: 150000,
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

export function SettingsForm() {
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";

  useEffect(() => {
    fetch(`${api}/v1/admin/settings`, { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((responseBody) => {
        const saved = responseBody.settings ?? responseBody;
        return setData((current) => ({
          store: { ...current.store, ...saved.store },
          announcement: { ...current.announcement, ...saved.announcement },
          shipping: { ...current.shipping, ...saved.shipping },
          payment: { ...current.payment, ...saved.payment },
        }));
      })
      .catch(() => undefined);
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

  async function save() {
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
        <div className="settings-columns">
          <label className="field">
            <span>رقم واتساب الأساسي</span>
            <input
              dir="ltr"
              value={data.store.whatsapp}
              onChange={(e) =>
                setData({
                  ...data,
                  store: { ...data.store, whatsapp: e.target.value },
                })
              }
            />
          </label>
          <label className="field">
            <span>رقم واتساب إضافي</span>
            <input
              dir="ltr"
              value={data.store.whatsappSecondary}
              onChange={(e) =>
                setData({
                  ...data,
                  store: { ...data.store, whatsappSecondary: e.target.value },
                })
              }
            />
          </label>
          <label className="field">
            <span>رقم الاتصال</span>
            <input
              dir="ltr"
              value={data.store.phone}
              onChange={(e) =>
                setData({
                  ...data,
                  store: { ...data.store, phone: e.target.value },
                })
              }
            />
          </label>
          <label className="field">
            <span>رابط صفحة فيسبوك</span>
            <input
              dir="ltr"
              value={data.store.facebook}
              onChange={(e) =>
                setData({
                  ...data,
                  store: { ...data.store, facebook: e.target.value },
                })
              }
            />
          </label>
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
        </div>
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
            "تعذر الحفظ — تأكدي من تسجيل الدخول وتشغيل الخادم"
          ) : (
            "التغييرات تُطبّق على الطلبات الجديدة فور حفظها"
          )}
        </span>
        <button
          className="btn btn-primary"
          onClick={save}
          disabled={status === "saving"}
        >
          <Save size={17} />{" "}
          {status === "saving" ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
        </button>
      </div>
    </div>
  );
}
