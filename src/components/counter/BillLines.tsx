"use client";

import { formatRupees } from "@/lib/catalog";
import { fromPaise, linePaise, type BillLine, type StaffOption } from "@/lib/billing";
import { C, sans } from "./ui";

interface Props {
  lines: BillLine[];
  staff: StaffOption[];
  showErrors: boolean;
  onUpdate: (key: string, patch: Partial<BillLine>) => void;
  onRemove: (key: string) => void;
}

const smallLabel = { ...sans, fontSize: "9px", letterSpacing: "0.18em", textTransform: "uppercase" as const, color: C.faint };

export default function BillLines({ lines, staff, showErrors, onUpdate, onRemove }: Props) {
  if (lines.length === 0) {
    return (
      <div className="border border-dashed border-white/12 p-5 text-center">
        <p className="text-[13px]" style={{ ...sans, color: C.muted }}>No items yet. Tap a service or product below to add it.</p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {lines.map(line => {
        const paise = linePaise(line);
        const priceMissing = paise === null;
        return (
          <li key={line.key} className="border p-3" style={{ backgroundColor: C.card, borderColor: showErrors && priceMissing ? "rgba(181,72,90,0.6)" : C.line }}>
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="truncate" style={{ ...sans, color: C.ivory, fontSize: "0.95rem" }}>{line.name}</p>
                <p style={{ ...sans, color: C.faint, fontSize: "0.72rem", marginTop: "1px" }}>
                  {line.kind === "service" ? "Service" : "Product"}{line.catalogItemId ? "" : " · other item"}
                </p>
              </div>
              <p className="shrink-0 pt-0.5" style={{ ...sans, color: priceMissing ? C.faint : C.ivory, fontSize: "0.95rem" }}>
                {priceMissing ? "—" : formatRupees(fromPaise(paise))}
              </p>
              <button onClick={() => onRemove(line.key)} aria-label={`Remove ${line.name}`}
                className="w-9 h-9 -mr-1 -mt-1 flex items-center justify-center shrink-0"
                style={{ background: "none", border: "none", color: C.muted, cursor: "pointer", fontSize: "1rem" }}>
                ✕
              </button>
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2 mt-3">
              <div>
                <label htmlFor={`price-${line.key}`} style={smallLabel}>Price ₹</label>
                <input id={`price-${line.key}`} inputMode="decimal" autoComplete="off"
                  className="mt-1 bg-transparent border text-ivory placeholder:text-white/25 px-3 min-h-[44px] text-[15px] outline-none focus:border-rose w-full"
                  style={{ ...sans, borderColor: showErrors && priceMissing ? C.rose : "rgba(255,255,255,0.15)" }}
                  placeholder="Enter price" value={line.priceText}
                  onChange={e => onUpdate(line.key, { priceText: e.target.value })} />
              </div>
              <div>
                <span style={smallLabel}>Qty</span>
                <div className="mt-1 flex items-center border border-white/15 min-h-[44px]">
                  <button onClick={() => onUpdate(line.key, { quantity: Math.max(1, line.quantity - 1) })}
                    disabled={line.quantity <= 1} aria-label={`Decrease quantity of ${line.name}`}
                    className="w-10 h-[44px] disabled:opacity-30"
                    style={{ background: "none", border: "none", color: C.ivory, cursor: "pointer", fontSize: "1.1rem" }}>−</button>
                  <span className="w-7 text-center" style={{ ...sans, color: C.ivory }} aria-live="polite">{line.quantity}</span>
                  <button onClick={() => onUpdate(line.key, { quantity: Math.min(99, line.quantity + 1) })}
                    disabled={line.quantity >= 99} aria-label={`Increase quantity of ${line.name}`}
                    className="w-10 h-[44px] disabled:opacity-30"
                    style={{ background: "none", border: "none", color: C.ivory, cursor: "pointer", fontSize: "1.1rem" }}>+</button>
                </div>
              </div>
            </div>

            <div className="mt-2">
              <label htmlFor={`served-${line.key}`} style={smallLabel}>
                {line.kind === "service" ? "Served by" : "Sold by"}
              </label>
              <select id={`served-${line.key}`} value={line.servedBy ?? ""}
                onChange={e => onUpdate(line.key, { servedBy: e.target.value || null })}
                className="mt-1 bg-transparent border border-white/15 text-ivory px-3 min-h-[44px] text-[14px] outline-none focus:border-rose w-full"
                style={{ ...sans, colorScheme: "dark" }}>
                <option value="">Not recorded</option>
                {staff.map(s => <option key={s.user_id} value={s.user_id}>{s.display_name}</option>)}
              </select>
            </div>

            {showErrors && priceMissing && (
              <p className="text-[12px] mt-2" style={{ ...sans, color: C.roseLight }}>
                Enter a price (use 0 if it&apos;s free).
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
