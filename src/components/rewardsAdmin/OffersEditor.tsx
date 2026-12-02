"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchActiveCatalog, formatRupees, parsePrice, type CatalogItem } from "@/lib/catalog";
import { adminError, deleteOffer, fetchOffers, saveOffer, type OfferKind, type RewardOffer } from "@/lib/rewardsAdmin";
import { C, ErrorText, ghostButton, inputClass, labelStyle, primaryButton, sans, serif } from "@/components/counter/ui";

const KIND_LABEL: Record<OfferKind, string> = { free_item: "Free service", flat_off: "₹ off the bill", percent_off: "% off the bill" };

interface FormState {
  name: string; kind: OfferKind; catalogItemId: string; requiresCategory: string;
  value: string; minBill: string; maxDiscount: string; weight: string; note: string; active: boolean;
}

const emptyForm: FormState = {
  name: "", kind: "free_item", catalogItemId: "", requiresCategory: "",
  value: "", minBill: "", maxDiscount: "", weight: "10", note: "", active: true,
};

const toForm = (o: RewardOffer): FormState => ({
  name: o.name, kind: o.kind, catalogItemId: o.catalog_item_id ?? "", requiresCategory: o.requires_category ?? "",
  value: o.value === null ? "" : String(o.value), minBill: o.min_bill ? String(o.min_bill) : "",
  maxDiscount: o.max_discount === null ? "" : String(o.max_discount), weight: String(o.weight),
  note: o.note ?? "", active: o.active,
});

export default function OffersEditor() {
  const [offers, setOffers] = useState<RewardOffer[] | null>(null);
  const [services, setServices] = useState<CatalogItem[]>([]);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [editingId, setEditingId] = useState<string | null | "new">(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchOffers(), fetchActiveCatalog()])
      .then(([list, catalog]) => {
        if (cancelled) return;
        setOffers(list); setServices(catalog.filter(c => c.kind === "service")); setLoadError("");
      })
      .catch(err => { if (!cancelled) setLoadError(adminError(err)); });
    return () => { cancelled = true; };
  }, [reload]);

  const categories = useMemo(() => Array.from(new Set(services.map(s => s.category))).sort(), [services]);
  const serviceName = (id: string | null) => services.find(s => s.id === id)?.name ?? "(hidden service)";

  const totalWeight = (offers ?? []).filter(o => o.active).reduce((s, o) => s + o.weight, 0);
  const pct = (o: Pick<RewardOffer, "active" | "weight">) =>
    o.active && totalWeight > 0 ? Math.round((o.weight / totalWeight) * 1000) / 10 : 0;

  const set = (patch: Partial<FormState>) => { setForm(f => ({ ...f, ...patch })); setFormError(""); };

  const suggestedName = (() => {
    const v = form.value.trim(), min = parsePrice(form.minBill), cap = parsePrice(form.maxDiscount);
    if (form.kind === "free_item") {
      const item = services.find(s => s.id === form.catalogItemId)?.name ?? "service";
      return `Free ${item}${form.requiresCategory ? ` with a ${form.requiresCategory} service` : ""}`;
    }
    const minText = min ? ` on ${formatRupees(min)}+` : "";
    if (form.kind === "flat_off") return `₹${v || "?"} off${minText}`;
    return `${v || "?"}% off${minText}${cap ? ` (max ${formatRupees(cap)})` : ""}`;
  })();

  const startEdit = (o: RewardOffer | null) => {
    setEditingId(o ? o.id : "new");
    setForm(o ? toForm(o) : emptyForm);
    setFormError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const save = async () => {
    const weight = Number(form.weight);
    const minBill = parsePrice(form.minBill);
    const maxDiscount = parsePrice(form.maxDiscount);
    const value = parsePrice(form.value);
    if (!Number.isInteger(weight) || weight < 0 || weight > 1000) { setFormError("Chance must be a whole number from 0 to 1000."); return; }
    if (minBill === undefined || maxDiscount === undefined) { setFormError("Amounts must be numbers like 500 or 99.50."); return; }
    if (form.kind === "free_item" && !form.catalogItemId) { setFormError("Choose the free service."); return; }
    if (form.kind === "flat_off" && (!value || value <= 0)) { setFormError("Enter the rupee amount off."); return; }
    if (form.kind === "percent_off" && (!value || value < 1 || value > 100)) { setFormError("Percent must be from 1 to 100."); return; }

    setSaving(true); setFormError("");
    try {
      await saveOffer(editingId === "new" ? null : editingId, {
        name: (form.name.trim() || suggestedName).slice(0, 60),
        note: form.note.trim() || null,
        kind: form.kind,
        catalog_item_id: form.kind === "free_item" ? form.catalogItemId : null,
        requires_category: form.kind === "free_item" && form.requiresCategory ? form.requiresCategory : null,
        value: form.kind === "free_item" ? null : value ?? null,
        min_bill: minBill ?? 0,
        max_discount: form.kind === "percent_off" ? maxDiscount ?? null : null,
        weight,
        active: form.active,
        sort_order: editingId === "new" ? (offers?.length ?? 0) * 10 + 10 : offers?.find(o => o.id === editingId)?.sort_order ?? 0,
      });
      setEditingId(null);
      setReload(r => r + 1);
    } catch (err) {
      setFormError(adminError(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (o: RewardOffer) => {
    try {
      const { id, ...rest } = o;
      await saveOffer(id, { ...rest, active: !o.active });
      setReload(r => r + 1);
    } catch (err) { setLoadError(adminError(err)); }
  };

  const remove = async (o: RewardOffer) => {
    if (!confirm(`Delete "${o.name}"? If customers already won it, it can only be turned off.`)) return;
    try { await deleteOffer(o.id); setReload(r => r + 1); }
    catch (err) { setLoadError(adminError(err)); }
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-4 mb-4">
        <p className="text-[13px] leading-relaxed max-w-lg" style={{ ...sans, color: C.muted }}>
          Every customer who gives feedback wins one prize. The chance numbers are shared out exactly in every 100 rewards.
          Changes apply to the next reward.
        </p>
        {editingId === null && (
          <button onClick={() => startEdit(null)} className={`${primaryButton} shrink-0`}
            style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>+ Prize</button>
        )}
      </div>

      {loadError && <ErrorText>{loadError}</ErrorText>}

      {editingId !== null && (
        <div className="border border-white/8 p-5 mb-5" style={{ backgroundColor: C.card }}>
          <p style={{ ...labelStyle, marginBottom: "1rem" }}>{editingId === "new" ? "New prize" : "Edit prize"}</p>

          <div className="grid grid-cols-3 gap-2 mb-4" role="radiogroup" aria-label="Prize type">
            {(Object.keys(KIND_LABEL) as OfferKind[]).map(k => (
              <button key={k} role="radio" aria-checked={form.kind === k} onClick={() => set({ kind: k })}
                className="min-h-[44px] px-2 text-[11px] tracking-[0.08em] uppercase border"
                style={{ ...sans, cursor: "pointer", borderColor: form.kind === k ? C.rose : "rgba(255,255,255,0.12)",
                  backgroundColor: form.kind === k ? "rgba(181,72,90,0.15)" : "transparent", color: form.kind === k ? C.ivory : C.muted }}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {form.kind === "free_item" ? (
              <>
                <Field label="Free service *" id="offer-item">
                  <select id="offer-item" value={form.catalogItemId} onChange={e => set({ catalogItemId: e.target.value })}
                    className={inputClass} style={{ ...sans, colorScheme: "dark" }}>
                    <option value="">Choose…</option>
                    {services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </Field>
                <Field label="Only with a service from (optional)" id="offer-req">
                  <select id="offer-req" value={form.requiresCategory} onChange={e => set({ requiresCategory: e.target.value })}
                    className={inputClass} style={{ ...sans, colorScheme: "dark" }}>
                    <option value="">Any bill</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </Field>
              </>
            ) : (
              <Field label={form.kind === "flat_off" ? "Rupees off *" : "Percent off *"} id="offer-value">
                <input id="offer-value" inputMode="decimal" className={inputClass} style={sans} value={form.value}
                  placeholder={form.kind === "flat_off" ? "e.g. 50" : "e.g. 20"} onChange={e => set({ value: e.target.value })} />
              </Field>
            )}
            <Field label="Minimum bill ₹ (optional)" id="offer-min">
              <input id="offer-min" inputMode="decimal" className={inputClass} style={sans} value={form.minBill}
                placeholder="No minimum" onChange={e => set({ minBill: e.target.value })} />
            </Field>
            {form.kind === "percent_off" && (
              <Field label="Maximum discount ₹ (optional)" id="offer-max">
                <input id="offer-max" inputMode="decimal" className={inputClass} style={sans} value={form.maxDiscount}
                  placeholder="No limit" onChange={e => set({ maxDiscount: e.target.value })} />
              </Field>
            )}
            <Field label="Chance (weight) *" id="offer-weight">
              <input id="offer-weight" inputMode="numeric" className={inputClass} style={sans} value={form.weight}
                onChange={e => set({ weight: e.target.value.replace(/\D/g, "") })} />
            </Field>
            <Field label="Name (shown to staff)" id="offer-name">
              <input id="offer-name" className={inputClass} style={sans} value={form.name} maxLength={60}
                placeholder={suggestedName} onChange={e => set({ name: e.target.value })} />
            </Field>
            <Field label="Extra note for the customer (optional)" id="offer-note">
              <input id="offer-note" className={inputClass} style={sans} value={form.note} maxLength={200}
                placeholder="e.g. Not valid on Sundays" onChange={e => set({ note: e.target.value })} />
            </Field>
          </div>

          <label className="flex items-center gap-3 mt-4 cursor-pointer">
            <input type="checkbox" checked={form.active} onChange={e => set({ active: e.target.checked })} className="w-5 h-5 accent-[#B5485A]" />
            <span className="text-[13px]" style={{ ...sans, color: C.text }}>Prize is on</span>
          </label>

          {formError && <ErrorText>{formError}</ErrorText>}
          <div className="flex gap-2 mt-5">
            <button onClick={save} disabled={saving} className={`${primaryButton} flex-1 sm:flex-none`}
              style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
              {saving ? "Saving..." : "Save Prize"}
            </button>
            <button onClick={() => setEditingId(null)} className={ghostButton}
              style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>Cancel</button>
          </div>
        </div>
      )}

      {offers === null ? (
        <p className="text-[13px]" style={{ ...sans, color: C.faint }}>{loadError ? "" : "Loading prizes…"}</p>
      ) : offers.length === 0 ? (
        <div className="border border-dashed border-white/10 p-8 text-center">
          <p style={{ ...serif, fontSize: "1.4rem", color: C.ivory, fontWeight: 300 }}>No prizes yet</p>
          <p className="mt-1 text-[12px]" style={{ ...sans, color: C.muted }}>Customers can still give feedback, but won&apos;t get a reward.</p>
        </div>
      ) : (
        <>
          {totalWeight === 0 && (
            <p className="mb-3 text-[13px] border p-3" style={{ ...sans, color: C.gold, borderColor: "rgba(201,169,110,0.35)" }}>
              All prizes are off or have chance 0, so customers won&apos;t get a reward.
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {offers.map(o => (
              <li key={o.id} className="border border-white/8 p-4 flex flex-col sm:flex-row sm:items-center gap-3"
                style={{ backgroundColor: C.card, opacity: o.active ? 1 : 0.55 }}>
                <div className="w-16 shrink-0">
                  <p style={{ ...serif, fontSize: "1.6rem", color: o.active ? C.roseLight : C.faint, lineHeight: 1 }}>{pct(o)}%</p>
                  <p className="text-[10px]" style={{ ...sans, color: C.faint }}>chance</p>
                </div>
                <div className="flex-1 min-w-0">
                  <p style={{ ...sans, color: C.ivory, fontSize: "0.92rem" }}>{o.name}{!o.active && " · off"}</p>
                  <p className="text-[12px] mt-0.5" style={{ ...sans, color: C.muted }}>
                    {o.kind === "free_item" ? `Free ${serviceName(o.catalog_item_id)}` : o.kind === "flat_off" ? `₹${o.value} off` : `${o.value}% off`}
                    {o.requires_category ? ` · needs a ${o.requires_category} service` : ""}
                    {o.min_bill ? ` · bill ${formatRupees(o.min_bill)}+` : ""}
                    {o.max_discount ? ` · max ${formatRupees(o.max_discount)}` : ""}
                    {` · weight ${o.weight}`}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => startEdit(o)} className={ghostButton} style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>Edit</button>
                  <button onClick={() => toggleActive(o)} className={ghostButton}
                    style={{ ...sans, color: o.active ? C.gold : C.green, background: "none", cursor: "pointer" }}>{o.active ? "Turn off" : "Turn on"}</button>
                  <button onClick={() => remove(o)} aria-label={`Delete ${o.name}`} className={ghostButton}
                    style={{ ...sans, color: C.roseLight, background: "none", cursor: "pointer" }}>✕</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} style={labelStyle}>{label}</label>
      {children}
    </div>
  );
}
