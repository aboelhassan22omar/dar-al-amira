"use client";

import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";

type Category = {
  id: string;
  nameAr: string;
  nameEn: string | null;
  description: string | null;
  slug: string;
  published: boolean;
  showInNav: boolean;
  position: number;
  _count: { products: number };
};

type Draft = { nameAr: string; nameEn: string; description: string };

const errorText = async (response: Response, fallback: string) => {
  try {
    const body = (await response.json()) as { error?: string; code?: string; issues?: Array<{ path: string }> };
    // Validation messages come from the schema in English; say it plainly instead.
    if (body.code === "VALIDATION_FAILED") {
      const path = body.issues?.[0]?.path;
      if (path === "nameAr") return "اسم القسم بالعربي لازم يكون من حرفين لـ ١٢٠ حرف.";
      if (path === "nameEn") return "الاسم بالإنجليزي طويل، خليه أقل من ١٢٠ حرف.";
      if (path === "description") return "الوصف طويل، خليه أقل من ٦٠٠ حرف.";
      return "في خانة مكتوبة غلط، راجعيها وجرّبي تاني.";
    }
    if (response.status === 401) return "الجلسة خلصت، ادخلي تاني.";
    if (response.status === 403) return "الحساب ده مش مسموح له يعدّل الأقسام.";
    return body.error || fallback;
  } catch {
    return fallback;
  }
};

/**
 * The store's categories (owner, 2026-12-10: exactly three, الخمارات والأطقم, النقابات, الطُرح). Each shows
 * how many pieces it has, can be hidden from the store, renamed, described and moved up or down.
 * No create or delete here on purpose: the owner wants these three.
 */
export default function Categories() {
  const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
  const [items, setItems] = useState<Category[] | null>(null);
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>({ nameAr: "", nameEn: "", description: "" });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${api}/v1/admin/categories`, { credentials: "include" });
      if (!response.ok) return setProblem("الأقسام ماتحمّلتش، جرّبي تاني.");
      const body = (await response.json()) as { categories: Category[] };
      setItems(body.categories);
    } catch {
      setProblem("مفيش اتصال بالسيرفر، جرّبي تاني.");
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (category: Category) => {
    const shown = !(category.published && category.showInNav);
    setProblem("");
    setItems(
      (list) => list?.map((c) => (c.id === category.id ? { ...c, published: shown, showInNav: shown } : c)) ?? null,
    );
    const response = await fetch(`${api}/v1/admin/categories/${category.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ published: shown, showInNav: shown }),
    }).catch(() => null);
    if (!response?.ok) {
      setProblem("ماتغيّرش، جرّبي تاني.");
      void load();
    }
  };

  const move = async (index: number, step: -1 | 1) => {
    if (!items || moving) return;
    const target = index + step;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[index], next[target]] = [next[target]!, next[index]!];
    const renumbered = next.map((c, position) => ({ ...c, position }));
    setProblem("");
    setItems(renumbered);
    setMoving(true);
    const response = await fetch(`${api}/v1/admin/categories/reorder`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ order: renumbered.map((c) => ({ id: c.id, position: c.position })) }),
    }).catch(() => null);
    setMoving(false);
    if (!response?.ok) {
      setProblem("الترتيب ماتحفظش، جرّبي تاني.");
      void load();
    }
  };

  const startEdit = (category: Category) => {
    if (editing === category.id) return setEditing(null);
    setEditing(category.id);
    setDraft({
      nameAr: category.nameAr,
      nameEn: category.nameEn ?? "",
      description: category.description ?? "",
    });
    setFormError("");
    setSaved(null);
  };

  const save = async (event: FormEvent, category: Category) => {
    event.preventDefault();
    if (draft.nameAr.trim().length < 2) return setFormError("اكتبي اسم القسم بالعربي (حرفين على الأقل).");
    setSaving(true);
    setFormError("");
    const response = await fetch(`${api}/v1/admin/categories/${category.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nameAr: draft.nameAr.trim(),
        nameEn: draft.nameEn.trim(),
        description: draft.description.trim(),
      }),
    }).catch(() => null);
    setSaving(false);
    if (!response) return setFormError("مفيش اتصال بالسيرفر، جرّبي تاني.");
    if (!response.ok) return setFormError(await errorText(response, "ماتحفظش، جرّبي تاني."));
    const body = (await response.json()) as { category: Omit<Category, "_count"> };
    setItems((list) => list?.map((c) => (c.id === category.id ? { ...c, ...body.category } : c)) ?? null);
    setEditing(null);
    setSaved(category.id);
  };

  return (
    <>
      <header className="topbar">
        <div>
          <h1>الأقسام</h1>
          <small>اسم كل قسم ووصفه وترتيبه في المتجر، وعدد القطع اللي فيه</small>
        </div>
      </header>
      <section className="card cat-card">
        {problem && <p className="form-error">{problem}</p>}
        {items === null ? (
          <p className="empty-cell">{problem ? "" : "لحظة…"}</p>
        ) : items.length === 0 ? (
          <p className="empty-cell">مفيش أقسام.</p>
        ) : (
          <ol className="cat-list">
            {items.map((category, index) => {
              const shown = category.published && category.showInNav;
              const open = editing === category.id;
              return (
                <li key={category.id} className={`cat-row${open ? " is-open" : ""}`}>
                  <div className="cat-line">
                    <div className="cat-order" role="group" aria-label={`ترتيب ${category.nameAr}`}>
                      <button
                        type="button"
                        aria-label="طلّعيه لفوق"
                        title="لفوق"
                        disabled={index === 0 || moving}
                        onClick={() => void move(index, -1)}
                      >
                        <ArrowUp size={18} />
                      </button>
                      <button
                        type="button"
                        aria-label="نزّليه لتحت"
                        title="لتحت"
                        disabled={index === items.length - 1 || moving}
                        onClick={() => void move(index, 1)}
                      >
                        <ArrowDown size={18} />
                      </button>
                    </div>
                    <div className="cat-name">
                      <b>{category.nameAr}</b>
                      {category.nameEn && (
                        <span className="table-sub">
                          <bdi dir="ltr">{category.nameEn}</bdi>
                        </span>
                      )}
                      {category.description && <span className="table-sub cat-desc">{category.description}</span>}
                      {saved === category.id && <span className="form-success cat-saved">اتحفظ</span>}
                    </div>
                    <span className="cat-count">{category._count.products.toLocaleString("ar-EG")} قطعة</span>
                    <label className="switch-row cat-switch">
                      <input type="checkbox" checked={shown} onChange={() => void toggle(category)} />
                      <span>{shown ? "ظاهر" : "مخفي"}</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-secondary cat-edit"
                      aria-expanded={open}
                      onClick={() => startEdit(category)}
                    >
                      <Pencil size={16} /> {open ? "قفل" : "تعديل"}
                    </button>
                  </div>
                  {open && (
                    <form className="cat-form" onSubmit={(event) => void save(event, category)}>
                      <div className="settings-columns">
                        <div className="field">
                          <label htmlFor={`ar-${category.id}`}>الاسم بالعربي</label>
                          <input
                            id={`ar-${category.id}`}
                            value={draft.nameAr}
                            maxLength={120}
                            required
                            onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`en-${category.id}`}>الاسم بالإنجليزي</label>
                          <input
                            id={`en-${category.id}`}
                            dir="ltr"
                            value={draft.nameEn}
                            maxLength={120}
                            onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
                          />
                        </div>
                        <div className="field settings-wide">
                          <label htmlFor={`desc-${category.id}`}>وصف قصير</label>
                          <textarea
                            id={`desc-${category.id}`}
                            value={draft.description}
                            maxLength={600}
                            placeholder="سطر أو اتنين عن القسم"
                            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                          />
                        </div>
                      </div>
                      {formError && <p className="form-error">{formError}</p>}
                      <div className="cat-form-actions">
                        <button type="submit" className="btn btn-primary" disabled={saving}>
                          {saving ? "بيتحفظ…" : "حفظ"}
                        </button>
                        <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>
                          إلغاء
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
