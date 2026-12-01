"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, TABLES } from "@/lib/supabase";
import AdminLayout from "@/components/admin/AdminLayout";
import {
  DEFAULT_CATEGORIES,
  formatRupees,
  parsePrice,
  type CatalogItem,
  type CatalogKind,
} from "@/lib/catalog";

const COLUMNS = "id, kind, name, category, usual_price, active, sort_order";

const loadItems = async (): Promise<CatalogItem[]> => {
  const { data } = await supabase
    .from(TABLES.catalogItems)
    .select(COLUMNS)
    .order("category", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  // Postgres numeric arrives as a string; convert once here.
  return ((data as (Omit<CatalogItem, "usual_price"> & { usual_price: string | number | null })[]) || [])
    .map(item => ({ ...item, usual_price: item.usual_price === null ? null : Number(item.usual_price) }));
};

const friendlyDbError = (code?: string) => {
  if (code === "23505") return "An item with this name already exists.";
  if (code === "23503") return "This item is used on saved bills, so it can't be deleted. Hide it instead.";
  if (code === "23514") return "Please check the name, category and price.";
  return "Something went wrong. Please try again.";
};

const emptyForm = { name: "", category: "", price: "" };

const labelStyle = {
  fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.2em",
  textTransform: "uppercase" as const, color: "rgba(255,255,255,0.3)",
};
const inputClass =
  "bg-transparent border border-white/15 text-ivory placeholder:text-white/20 px-4 py-2.5 text-sm outline-none focus:border-rose transition-colors w-full";
const smallButton = "px-3 py-1.5 text-[10px] tracking-[0.15em] uppercase border disabled:opacity-40";

export default function CatalogPage() {
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState<CatalogKind>("service");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [listError, setListError] = useState("");

  useEffect(() => {
    let cancelled = false;
    loadItems().then(list => {
      if (cancelled) return;
      setItems(list);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const refresh = async () => setItems(await loadItems());

  const ofKind = useMemo(() => items.filter(i => i.kind === kind), [items, kind]);

  const categorySuggestions = useMemo(() => {
    const used = ofKind.map(i => i.category);
    return Array.from(new Set([...DEFAULT_CATEGORIES[kind], ...used])).sort();
  }, [ofKind, kind]);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const visible = q
      ? ofKind.filter(i => i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q))
      : ofKind;
    const map = new Map<string, CatalogItem[]>();
    for (const item of visible) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [ofKind, search]);

  const counts = {
    service: items.filter(i => i.kind === "service" && i.active).length,
    product: items.filter(i => i.kind === "product" && i.active).length,
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError(""); setListError("");
    setShowForm(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditing(item);
    setForm({ name: item.name, category: item.category, price: item.usual_price === null ? "" : String(item.usual_price) });
    setFormError(""); setListError("");
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeForm = () => { setShowForm(false); setEditing(null); setFormError(""); };

  const handleSave = async () => {
    const name = form.name.trim();
    const category = form.category.trim();
    const price = parsePrice(form.price);
    if (!name) { setFormError("Please enter a name."); return; }
    if (!category) { setFormError("Please choose or type a category."); return; }
    if (price === undefined) { setFormError("Usual price must be a number like 300 or 249.50 — or leave it empty."); return; }

    setSaving(true); setFormError("");
    const payload = { name, category, usual_price: price };
    const { error } = editing
      ? await supabase.from(TABLES.catalogItems).update(payload).eq("id", editing.id)
      : await supabase.from(TABLES.catalogItems).insert({ ...payload, kind });
    setSaving(false);

    if (error) { setFormError(friendlyDbError(error.code)); return; }
    closeForm();
    refresh();
  };

  const toggleActive = async (item: CatalogItem) => {
    setBusyId(item.id); setListError("");
    const { error } = await supabase.from(TABLES.catalogItems).update({ active: !item.active }).eq("id", item.id);
    setBusyId(null);
    if (error) { setListError(friendlyDbError(error.code)); return; }
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, active: !i.active } : i));
  };

  const handleDelete = async (item: CatalogItem) => {
    if (!confirm(`Delete "${item.name}" permanently? If you might use it again, choose Hide instead.`)) return;
    setBusyId(item.id); setListError("");
    const { error } = await supabase.from(TABLES.catalogItems).delete().eq("id", item.id);
    setBusyId(null);
    if (error) { setListError(friendlyDbError(error.code)); return; }
    setItems(prev => prev.filter(i => i.id !== item.id));
  };

  const switchKind = (next: CatalogKind) => {
    setKind(next); setSearch(""); closeForm(); setListError("");
  };

  const kindLabel = kind === "service" ? "Service" : "Product";

  return (
    <AdminLayout>
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 style={{ fontFamily: "var(--font-cormorant)", fontSize: "2rem", color: "#FDFAF5", fontWeight: 300 }}>Catalogue</h1>
            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.35)", marginTop: "2px" }}>
              {counts.service} services · {counts.product} products
            </p>
          </div>
          {!showForm && (
            <button onClick={openAdd} className="px-5 py-2.5 text-[11px] tracking-[0.2em] uppercase shrink-0"
              style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: "#B5485A", color: "#FDFAF5", border: "none", cursor: "pointer" }}>
              + Add {kindLabel}
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/10 mb-5" role="tablist">
          {(["service", "product"] as CatalogKind[]).map(k => {
            const active = kind === k;
            return (
              <button key={k} role="tab" aria-selected={active} onClick={() => switchKind(k)}
                className="px-5 py-3 text-[11px] tracking-[0.2em] uppercase -mb-px"
                style={{ fontFamily: "var(--font-dm-sans)", background: "none", cursor: "pointer", border: "none",
                  borderBottom: `2px solid ${active ? "#B5485A" : "transparent"}`,
                  color: active ? "#FDFAF5" : "rgba(255,255,255,0.4)" }}>
                {k === "service" ? "Services" : "Products"}
              </button>
            );
          })}
        </div>

        {showForm && (
          <div className="border border-white/8 p-6 mb-6" style={{ backgroundColor: "#1C1C1E" }}>
            <p style={{ ...labelStyle, fontSize: "10px", letterSpacing: "0.25em", color: "rgba(255,255,255,0.4)", marginBottom: "1.5rem" }}>
              {editing ? `Edit ${kindLabel}` : `New ${kindLabel}`}
            </p>
            <div className="flex flex-col gap-1.5 mb-4">
              <label htmlFor="item-name" style={labelStyle}>Name *</label>
              <input id="item-name" className={inputClass} style={{ fontFamily: "var(--font-dm-sans)" }}
                placeholder={kind === "service" ? "e.g. Upper Lip Threading" : "e.g. Rose Face Wash 100ml"}
                value={form.name} maxLength={80}
                onChange={e => { setForm(f => ({ ...f, name: e.target.value })); setFormError(""); }} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="item-category" style={labelStyle}>Category *</label>
                <input id="item-category" list="category-options" className={inputClass} style={{ fontFamily: "var(--font-dm-sans)" }}
                  placeholder="Choose or type" value={form.category} maxLength={40}
                  onChange={e => { setForm(f => ({ ...f, category: e.target.value })); setFormError(""); }} />
                <datalist id="category-options">
                  {categorySuggestions.map(c => <option key={c} value={c} />)}
                </datalist>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="item-price" style={labelStyle}>Usual Price (₹) — optional</label>
                <input id="item-price" inputMode="decimal" className={inputClass} style={{ fontFamily: "var(--font-dm-sans)" }}
                  placeholder="Leave empty if it varies" value={form.price}
                  onChange={e => { setForm(f => ({ ...f, price: e.target.value })); setFormError(""); }} />
              </div>
            </div>
            <p className="text-[11px] mb-5" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.35)" }}>
              The usual price is only a suggestion at the counter. Staff can still change it on each bill.
            </p>
            {formError && <p className="text-rose text-[12px] mb-4" style={{ fontFamily: "var(--font-dm-sans)" }}>⚠ {formError}</p>}
            <div className="flex gap-3">
              <button onClick={handleSave} disabled={saving} className="px-6 py-2.5 text-[11px] tracking-[0.2em] uppercase disabled:opacity-60"
                style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: "#B5485A", color: "#FDFAF5", border: "none", cursor: "pointer" }}>
                {saving ? "Saving..." : editing ? "Save Changes" : `Add ${kindLabel}`}
              </button>
              <button onClick={closeForm} className="px-6 py-2.5 text-[11px] tracking-[0.2em] uppercase border border-white/15"
                style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.5)", background: "none", cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {ofKind.length > 0 && (
          <input className={`${inputClass} mb-5`} style={{ fontFamily: "var(--font-dm-sans)" }} aria-label={`Search ${kind}s`}
            placeholder={`Search ${kind}s…`} value={search} onChange={e => setSearch(e.target.value)} />
        )}

        {listError && <p className="text-rose text-[12px] mb-4" style={{ fontFamily: "var(--font-dm-sans)" }}>⚠ {listError}</p>}

        {loading ? (
          <p style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.35)", fontSize: "0.85rem" }}>Loading catalogue…</p>
        ) : ofKind.length === 0 ? (
          <div className="border border-dashed border-white/10 p-8 text-center">
            <p style={{ fontFamily: "var(--font-cormorant)", fontSize: "1.4rem", color: "#FDFAF5", fontWeight: 300 }}>
              No {kind}s yet
            </p>
            <p className="mt-1 text-[12px]" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.4)" }}>
              {kind === "product"
                ? "Add the beauty products you sell so staff can put them on a bill."
                : "Add the services you offer so staff can put them on a bill."}
            </p>
          </div>
        ) : grouped.length === 0 ? (
          <p style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.4)", fontSize: "0.85rem" }}>
            Nothing matches “{search}”.
          </p>
        ) : (
          <div className="flex flex-col gap-6">
            {grouped.map(([category, list]) => (
              <section key={category}>
                <p className="mb-2" style={{ fontFamily: "var(--font-dm-sans)", fontSize: "10px", letterSpacing: "0.25em", textTransform: "uppercase", color: "#C9A96E" }}>
                  {category}
                </p>
                <div className="border border-white/8 divide-y divide-white/5" style={{ backgroundColor: "#1C1C1E" }}>
                  {list.map(item => {
                    const busy = busyId === item.id;
                    return (
                      <div key={item.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5" style={{ opacity: item.active ? 1 : 0.55 }}>
                        <div className="flex-1 min-w-0">
                          <p className="truncate" style={{ fontFamily: "var(--font-dm-sans)", color: "#FDFAF5", fontSize: "0.9rem" }}>
                            {item.name}
                            {!item.active && (
                              <span className="ml-2 text-[9px] tracking-[0.2em] uppercase px-1.5 py-0.5 border border-white/15" style={{ color: "rgba(255,255,255,0.5)" }}>
                                Hidden
                              </span>
                            )}
                          </p>
                          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.75rem", color: item.usual_price === null ? "rgba(255,255,255,0.35)" : "#D4788A", marginTop: "2px" }}>
                            {item.usual_price === null ? "Price set at counter" : `Usually ${formatRupees(item.usual_price)}`}
                          </p>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button onClick={() => openEdit(item)} disabled={busy} className={smallButton}
                            style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.7)", borderColor: "rgba(255,255,255,0.15)", background: "none", cursor: "pointer" }}>
                            Edit
                          </button>
                          <button onClick={() => toggleActive(item)} disabled={busy} className={smallButton}
                            style={{ fontFamily: "var(--font-dm-sans)", background: "none", cursor: "pointer",
                              color: item.active ? "#C9A96E" : "#10B981",
                              borderColor: item.active ? "rgba(201,169,110,0.35)" : "rgba(16,185,129,0.35)" }}>
                            {item.active ? "Hide" : "Show"}
                          </button>
                          <button onClick={() => handleDelete(item)} disabled={busy} className={smallButton}
                            aria-label={`Delete ${item.name}`}
                            style={{ fontFamily: "var(--font-dm-sans)", color: "#D4788A", borderColor: "rgba(181,72,90,0.35)", background: "none", cursor: "pointer" }}>
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        <p className="mt-8 text-[11px] leading-relaxed" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.3)" }}>
          Hidden items stay in your records and reports but won&apos;t appear at the counter. Changes are recorded in the audit log.
        </p>
      </div>
    </AdminLayout>
  );
}
