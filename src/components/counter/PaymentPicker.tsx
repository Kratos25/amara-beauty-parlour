"use client";

import { formatRupees, parsePrice } from "@/lib/catalog";
import { fromPaise, toPaise, type PayMode } from "@/lib/billing";
import { C, inputClass, labelStyle, sans, serif } from "./ui";

interface Props {
  totalPaise: number | null; // null while some prices are missing
  mode: PayMode;
  splitCashText: string;
  showErrors: boolean;
  onMode: (mode: PayMode) => void;
  onSplitCash: (text: string) => void;
}

const MODES: { value: PayMode; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "upi", label: "UPI" },
  { value: "split", label: "Split" },
];

export default function PaymentPicker({ totalPaise, mode, splitCashText, showErrors, onMode, onSplitCash }: Props) {
  if (totalPaise === null) {
    return (
      <p className="text-[13px]" style={{ ...sans, color: C.muted }}>
        Enter all prices to see the total.
      </p>
    );
  }

  if (totalPaise === 0) {
    return (
      <div className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
        <p style={{ ...sans, color: C.ivory }}>Total ₹0 — complimentary</p>
        <p className="text-[12px] mt-1" style={{ ...sans, color: C.muted }}>No payment will be recorded.</p>
      </div>
    );
  }

  const cash = parsePrice(splitCashText);
  const cashPaise = cash === null || cash === undefined ? null : toPaise(cash);
  const splitValid = cashPaise !== null && cashPaise > 0 && cashPaise < totalPaise;
  const upiPaise = cashPaise !== null ? totalPaise - cashPaise : null;

  return (
    <div className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
      <div className="flex items-baseline justify-between mb-4">
        <span style={labelStyle}>Total</span>
        <span style={{ ...serif, color: C.ivory, fontSize: "2rem", lineHeight: 1 }}>{formatRupees(fromPaise(totalPaise))}</span>
      </div>

      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
        {MODES.map(m => {
          const active = mode === m.value;
          return (
            <button key={m.value} role="radio" aria-checked={active} onClick={() => onMode(m.value)}
              className="min-h-[48px] text-[12px] tracking-[0.15em] uppercase"
              style={{ ...sans, cursor: "pointer", border: `1px solid ${active ? C.rose : "rgba(255,255,255,0.15)"}`,
                backgroundColor: active ? C.rose : "transparent", color: active ? C.ivory : C.text }}>
              {m.label}
            </button>
          );
        })}
      </div>

      {mode === "split" && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="split-cash" style={labelStyle}>Cash ₹</label>
            <input id="split-cash" inputMode="decimal" autoComplete="off" className={`${inputClass} mt-1.5`}
              style={{ ...sans, borderColor: showErrors && !splitValid ? C.rose : undefined }}
              placeholder="Cash part" value={splitCashText} onChange={e => onSplitCash(e.target.value)} />
          </div>
          <div>
            <span style={labelStyle}>UPI ₹</span>
            <p className="mt-1.5 min-h-[46px] flex items-center px-4 border border-white/8" style={{ ...sans, color: C.ivory }}>
              {upiPaise !== null && upiPaise > 0 ? formatRupees(fromPaise(upiPaise)) : "—"}
            </p>
          </div>
          {showErrors && !splitValid && (
            <p className="col-span-2 text-[12px]" style={{ ...sans, color: C.roseLight }}>
              Cash part must be more than ₹0 and less than the total. The rest is UPI.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
