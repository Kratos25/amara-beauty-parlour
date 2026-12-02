"use client";

import { useMemo, useState } from "react";
import { formatRupees, type CatalogItem } from "@/lib/catalog";
import type { ItemKind } from "@/lib/billing";
import { C, ErrorText, ghostButton, inputClass, labelStyle, primaryButton, sans } from "./ui";

interface Props {
  catalog: CatalogItem[];
  onAddCatalog: (item: CatalogItem) => void;
  onAddCustom: (name: string, kind: ItemKind) => void;
}

export default function ItemPicker({ catalog, onAddCatalog, onAddCustom }: Props) {
  const [kind, setKind] = useState<ItemKind>("service");
  const [search, setSearch] = useState("");
  const [showOther, setShowOther] = useState(false);
  const [otherName, setOtherName] = useState("");
  const [otherKind, setOtherKind] = useState<ItemKind>("service");
  const [otherError, setOtherError] = useState("");
  const [lastAdded, setLastAdded] = useState("");

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = catalog.filter(i =>
      q ? i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q) : i.kind === kind);
    const map = new Map<string, CatalogItem[]>();
    for (const item of list) {
      const group = map.get(item.category) ?? [];
      group.push(item);
      map.set(item.category, group);
    }
    return Array.from(map.entries());
  }, [catalog, kind, search]);

  const add = (item: CatalogItem) => {
    onAddCatalog(item);
    setLastAdded(item.name);
  };

  const addOther = () => {
    const name = otherName.trim().replace(/\s+/g, " ");
    if (!name) { setOtherError("Please give the item a name."); return; }
    onAddCustom(name, otherKind);
    setLastAdded(name);
    setOtherName(""); setOtherError(""); setShowOther(false);
  };

  return (
    <div className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
      <div className="flex gap-1 mb-3" role="tablist" aria-label="Item type">
        {(["service", "product"] as ItemKind[]).map(k => {
          const active = kind === k && !search.trim();
          return (
            <button key={k} role="tab" aria-selected={active}
              onClick={() => { setKind(k); setSearch(""); }}
              className="flex-1 min-h-[40px] text-[11px] tracking-[0.18em] uppercase"
              style={{ ...sans, cursor: "pointer", border: `1px solid ${active ? C.rose : "rgba(255,255,255,0.12)"}`,
                backgroundColor: active ? "rgba(181,72,90,0.15)" : "transparent",
                color: active ? C.ivory : C.muted }}>
              {k === "service" ? "Services" : "Products"}
            </button>
          );
        })}
      </div>

      <input className={`${inputClass} mb-3`} style={sans} type="search" value={search} autoComplete="off"
        aria-label="Search services and products" placeholder="Search all items"
        onChange={e => setSearch(e.target.value)} />

      {grouped.length === 0 ? (
        <p className="text-[13px] mb-2" style={{ ...sans, color: C.muted }}>
          {search.trim()
            ? `Nothing matches “${search.trim()}”. Use “Other item” below.`
            : kind === "product"
              ? "No products in the catalogue yet. Use “Other item” below, or ask the owner to add them."
              : "No services in the catalogue yet. Use “Other item” below."}
        </p>
      ) : (
        <div className="flex flex-col gap-4 max-h-[340px] overflow-y-auto pr-1">
          {grouped.map(([category, items]) => (
            <div key={category}>
              <p className="mb-2" style={{ ...sans, fontSize: "10px", letterSpacing: "0.2em", textTransform: "uppercase", color: C.faint }}>
                {category}
              </p>
              <div className="flex flex-wrap gap-2">
                {items.map(item => (
                  <button key={item.id} onClick={() => add(item)}
                    className="text-left px-3 py-2 min-h-[44px] border border-white/12 active:scale-[0.98] transition-transform"
                    style={{ ...sans, background: "rgba(255,255,255,0.03)", cursor: "pointer", color: C.ivory, fontSize: "0.85rem" }}>
                    <span className="block">+ {item.name}</span>
                    {item.usual_price !== null && (
                      <span className="block text-[11px]" style={{ color: C.roseLight }}>{formatRupees(item.usual_price)}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <p aria-live="polite" className="text-[12px] mt-3 min-h-[18px]" style={{ ...sans, color: C.green }}>
        {lastAdded && `Added: ${lastAdded}`}
      </p>

      {showOther ? (
        <div className="mt-2 pt-4 border-t border-white/8">
          <label htmlFor="other-item-name" style={labelStyle}>Other item (not in catalogue)</label>
          <input id="other-item-name" className={`${inputClass} mt-1.5`} style={sans} value={otherName} maxLength={80}
            placeholder="e.g. Saree draping" autoComplete="off"
            onChange={e => { setOtherName(e.target.value); setOtherError(""); }} />
          <div className="flex gap-2 mt-2" role="radiogroup" aria-label="Other item type">
            {(["service", "product"] as ItemKind[]).map(k => (
              <button key={k} role="radio" aria-checked={otherKind === k} onClick={() => setOtherKind(k)}
                className="flex-1 min-h-[40px] text-[11px] tracking-[0.15em] uppercase"
                style={{ ...sans, cursor: "pointer", border: `1px solid ${otherKind === k ? C.gold : "rgba(255,255,255,0.12)"}`,
                  background: "none", color: otherKind === k ? C.gold : C.muted }}>
                {k === "service" ? "Service" : "Product"}
              </button>
            ))}
          </div>
          {otherError && <ErrorText>{otherError}</ErrorText>}
          <div className="flex gap-2 mt-3">
            <button onClick={addOther} className={`${primaryButton} flex-1`}
              style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
              Add to Bill
            </button>
            <button onClick={() => { setShowOther(false); setOtherError(""); }} className={ghostButton}
              style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setShowOther(true)} className={`${ghostButton} w-full mt-1`}
          style={{ ...sans, color: C.gold, borderColor: "rgba(201,169,110,0.35)", background: "none", cursor: "pointer" }}>
          + Other item
        </button>
      )}
    </div>
  );
}
