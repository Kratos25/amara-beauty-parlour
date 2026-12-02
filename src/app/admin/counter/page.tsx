"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AdminLayout, { useAdminProfile } from "@/components/admin/AdminLayout";
import CustomerPicker, { type CustomerChoice } from "@/components/counter/CustomerPicker";
import ItemPicker from "@/components/counter/ItemPicker";
import BillLines from "@/components/counter/BillLines";
import PaymentPicker from "@/components/counter/PaymentPicker";
import RecentBills from "@/components/counter/RecentBills";
import RewardPicker from "@/components/counter/RewardPicker";
import FeedbackQr from "@/components/counter/FeedbackQr";
import { C, ErrorText, ghostButton, primaryButton, sans, serif, StepHeading } from "@/components/counter/ui";
import { fetchActiveCatalog, formatRupees, type CatalogItem } from "@/lib/catalog";
import {
  billingErrorMessage,
  buildPayments,
  createBill,
  fetchStaffOptions,
  fromPaise,
  linePaise,
  newClientRef,
  newLineKey,
  paymentLabel,
  rewardDiscount,
  type BillLine,
  type CounterReward,
  type ItemKind,
  type PayMode,
  type PaymentLine,
  type SavedBill,
  type StaffOption,
} from "@/lib/billing";

interface SavedInfo {
  bill: SavedBill;
  customerName: string | null;
  payLabel: string;
}

function Counter() {
  const profile = useAdminProfile();
  const myId = profile?.user_id ?? null;
  const firstName = profile?.display_name.split(" ")[0] ?? "";

  // Reference data
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [dataReady, setDataReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  // The bill being built
  const [customer, setCustomer] = useState<CustomerChoice>(null);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [payMode, setPayMode] = useState<PayMode>("cash");
  const [splitCashText, setSplitCashText] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [reward, setReward] = useState<CounterReward | null>(null);
  const clientRef = useRef<string | null>(null);

  // Saving
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState<SavedInfo | null>(null);
  const [recentKey, setRecentKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchActiveCatalog(), fetchStaffOptions()])
      .then(([items, team]) => {
        if (cancelled) return;
        setCatalog(items); setStaff(team); setLoadError(""); setDataReady(true);
      })
      .catch(err => { if (!cancelled) setLoadError(billingErrorMessage(err)); });
    return () => { cancelled = true; };
  }, [loadAttempt]);

  // ---- Derived totals ----
  const subtotalPaise = useMemo(() => {
    let sum = 0;
    for (const line of lines) {
      const paise = linePaise(line);
      if (paise === null) return null;
      sum += paise;
    }
    return sum;
  }, [lines]);

  const discount = reward ? rewardDiscount(reward, lines) : null;
  const discountPaise = discount?.ok ? discount.paise : 0;
  const totalPaise = subtotalPaise === null ? null : subtotalPaise - discountPaise;
  const rewardProblem = reward && discount && !discount.ok && discount.reason !== "prices";

  const payments: PaymentLine[] | null =
    totalPaise === null ? null : buildPayments(totalPaise, payMode, splitCashText);

  const missing =
    !customer ? "Choose a customer, or tap “Walk-in, no number”."
    : lines.length === 0 ? "Add at least one service or product."
    : totalPaise === null ? "Enter a price for every item."
    : rewardProblem ? "The reward can't be used on this bill. Fix the bill or remove the reward."
    : payments === null ? "Enter the cash part of the split payment."
    : "";

  const staffName = (id: string | null) =>
    id ? staff.find(s => s.user_id === id)?.display_name ?? "—" : "Not recorded";

  // ---- Editing the bill ----
  const addCatalogItem = (item: CatalogItem) => {
    setLines(prev => {
      const existing = prev.find(l => l.catalogItemId === item.id);
      if (existing) {
        return prev.map(l => l.key === existing.key ? { ...l, quantity: Math.min(99, l.quantity + 1) } : l);
      }
      return [...prev, {
        key: newLineKey(), catalogItemId: item.id, name: item.name, kind: item.kind, category: item.category,
        priceText: item.usual_price === null ? "" : String(item.usual_price), quantity: 1, servedBy: myId,
      }];
    });
    setSaveError("");
  };

  const addCustomItem = (name: string, kind: ItemKind) => {
    setLines(prev => [...prev, {
      key: newLineKey(), catalogItemId: null, name, kind, category: "Other",
      priceText: "", quantity: 1, servedBy: myId,
    }]);
    setSaveError("");
  };

  const updateLine = (key: string, patch: Partial<BillLine>) => {
    setLines(prev => prev.map(l => l.key === key ? { ...l, ...patch } : l));
    setSaveError("");
  };

  const removeLine = (key: string) => setLines(prev => prev.filter(l => l.key !== key));

  const resetBill = () => {
    setCustomer(null); setLines([]); setPayMode("cash"); setSplitCashText(""); setReward(null);
    setShowErrors(false); setSaveError(""); clientRef.current = null;
  };

  // ---- Review & save ----
  const openReview = () => {
    if (missing) { setShowErrors(true); return; }
    setSaveError(""); setReviewing(true);
  };

  const save = async () => {
    if (missing || !customer || !payments) return;
    // One ID per bill: retries after a network error can never save it twice.
    if (!clientRef.current) clientRef.current = newClientRef();
    setSaving(true); setSaveError("");
    try {
      const bill = await createBill(
        clientRef.current, customer === "walk-in" ? null : customer.ref, lines, payments, reward?.code ?? null);
      setSaved({ bill, customerName: customer === "walk-in" ? null : customer.name, payLabel: paymentLabel(payments) });
      resetBill();
      setReviewing(false);
      setRecentKey(k => k + 1);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSaveError(billingErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // ---- Screens ----
  if (saved) {
    return (
      <div className="max-w-md mx-auto pt-6 text-center">
        <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center text-2xl"
          style={{ backgroundColor: "rgba(16,185,129,0.15)", color: C.green }} aria-hidden="true">✓</div>
        <h1 className="mt-5" style={{ ...serif, color: C.ivory, fontSize: "2rem", fontWeight: 300 }} role="status">
          Bill #{saved.bill.bill_no} saved
        </h1>
        <p className="mt-2" style={{ ...serif, color: C.roseLight, fontSize: "2.4rem", lineHeight: 1.1 }}>
          {formatRupees(saved.bill.total)}
        </p>
        <p className="mt-2 text-[14px]" style={{ ...sans, color: C.muted }}>
          {saved.customerName ?? "Walk-in customer"} · {saved.payLabel}
        </p>
        {saved.bill.discount > 0 && (
          <p className="mt-1 text-[13px]" style={{ ...sans, color: C.green }}>
            Reward used: − {formatRupees(saved.bill.discount)} (bill {formatRupees(saved.bill.subtotal)})
          </p>
        )}
        {saved.bill.duplicate && (
          <p className="mt-4 text-[13px] border p-3 text-left" style={{ ...sans, color: C.gold, borderColor: "rgba(201,169,110,0.35)" }}>
            This bill had already been saved before the connection dropped, so it wasn&apos;t saved again.
            The amount above is what was saved. If anything is wrong, ask the owner to void it.
          </p>
        )}
        <div className="mt-6 text-left">
          <FeedbackQr visitId={saved.bill.visit_id} />
        </div>
        <button onClick={() => setSaved(null)} className={`${primaryButton} w-full mt-6`}
          style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
          Start New Bill
        </button>
        <div className="text-left">
          <RecentBills reloadKey={recentKey} />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto pb-32">
      <div className="mb-6">
        <p style={{ ...sans, fontSize: "10px", letterSpacing: "0.3em", textTransform: "uppercase", color: C.gold }}>Counter</p>
        <h1 style={{ ...serif, fontSize: "2rem", color: C.ivory, fontWeight: 300, lineHeight: 1.15, marginTop: "4px" }}>
          New bill{firstName && <span style={{ color: C.muted, fontSize: "1.2rem" }}> · {firstName}</span>}
        </h1>
      </div>

      {loadError && (
        <div className="border p-4 mb-6" style={{ borderColor: "rgba(181,72,90,0.4)" }}>
          <ErrorText>{loadError}</ErrorText>
          <button onClick={() => { setLoadError(""); setLoadAttempt(a => a + 1); }} className={`${ghostButton} mt-3`}
            style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>Try again</button>
        </div>
      )}

      <section className="mb-8" aria-label="Step 1: customer">
        <StepHeading step={1} title="Customer" done={!!customer} />
        <CustomerPicker value={customer} onChange={c => { setCustomer(c); setReward(null); setSaveError(""); }} />
        {showErrors && !customer && <ErrorText>Choose a customer, or tap “Walk-in, no number”.</ErrorText>}
      </section>

      <section className="mb-8" aria-label="Step 2: items">
        <StepHeading step={2} title="Items" done={lines.length > 0 && totalPaise !== null} />
        <BillLines lines={lines} staff={staff} showErrors={showErrors} onUpdate={updateLine} onRemove={removeLine} />
        {showErrors && lines.length === 0 && <ErrorText>Add at least one service or product.</ErrorText>}
        <div className="mt-3">
          {dataReady ? (
            <ItemPicker catalog={catalog} onAddCatalog={addCatalogItem} onAddCustom={addCustomItem} />
          ) : !loadError && (
            <p className="text-[13px]" style={{ ...sans, color: C.faint }}>Loading services and products…</p>
          )}
        </div>
      </section>

      <section className="mb-4" aria-label="Step 3: payment">
        <StepHeading step={3} title="Payment" done={!!payments && lines.length > 0 && !rewardProblem} />
        <div className="mb-3">
          <RewardPicker customerRef={customer && customer !== "walk-in" ? customer.ref : null}
            applied={reward} discount={discount} onApply={r => { setReward(r); setSaveError(""); }} />
        </div>
        <PaymentPicker totalPaise={lines.length ? totalPaise : null} mode={payMode} splitCashText={splitCashText}
          showErrors={showErrors} onMode={m => { setPayMode(m); setSaveError(""); }} onSplitCash={t => { setSplitCashText(t); setSaveError(""); }} />
      </section>

      {(lines.length > 0 || customer) && (
        <button onClick={() => { if (confirm("Clear this bill and start again?")) resetBill(); }}
          className="text-[12px] underline underline-offset-4 mt-2"
          style={{ ...sans, color: C.faint, background: "none", border: "none", cursor: "pointer" }}>
          Clear bill
        </button>
      )}

      <RecentBills reloadKey={recentKey} />

      {/* Sticky total + action */}
      <div className="fixed bottom-0 left-0 right-0 lg:left-[260px] z-30 border-t border-white/10"
        style={{ backgroundColor: "rgba(17,17,17,0.96)", backdropFilter: "blur(8px)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="max-w-xl mx-auto px-5 py-3 flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <p style={{ ...sans, fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: C.faint }}>
              {lines.length} item{lines.length === 1 ? "" : "s"}
            </p>
            <p style={{ ...serif, color: C.ivory, fontSize: "1.6rem", lineHeight: 1.1 }}>
              {totalPaise === null ? "—" : formatRupees(fromPaise(totalPaise))}
            </p>
            {showErrors && missing && (
              <p className="text-[11px] truncate" style={{ ...sans, color: C.roseLight }}>{missing}</p>
            )}
          </div>
          <button onClick={openReview} className={`${primaryButton} shrink-0`}
            style={{ ...sans, backgroundColor: missing ? "rgba(181,72,90,0.45)" : C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
            Review Bill
          </button>
        </div>
      </div>

      {reviewing && customer && payments && totalPaise !== null && (
        <ReviewSheet
          customerName={customer === "walk-in" ? "Walk-in customer" : `${customer.name} · ${customer.phone_masked}`}
          lines={lines}
          staffName={staffName}
          subtotalPaise={subtotalPaise ?? totalPaise}
          discountPaise={discountPaise}
          rewardName={reward?.name ?? null}
          totalPaise={totalPaise}
          payments={payments}
          saving={saving}
          error={saveError}
          onBack={() => { if (!saving) setReviewing(false); }}
          onConfirm={save}
        />
      )}
    </div>
  );
}

function ReviewSheet({
  customerName, lines, staffName, subtotalPaise, discountPaise, rewardName, totalPaise, payments, saving, error, onBack, onConfirm,
}: {
  customerName: string;
  lines: BillLine[];
  staffName: (id: string | null) => string;
  subtotalPaise: number;
  discountPaise: number;
  rewardName: string | null;
  totalPaise: number;
  payments: PaymentLine[];
  saving: boolean;
  error: string;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const onBackRef = useRef(onBack);
  useEffect(() => { onBackRef.current = onBack; }, [onBack]);

  // Runs once when the sheet opens: focus, Escape to close, lock page scroll.
  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onBackRef.current(); };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center"
      style={{ backgroundColor: "rgba(0,0,0,0.7)" }} onClick={onBack}>
      <div role="dialog" aria-modal="true" aria-labelledby="review-title"
        className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto border border-white/10 p-5"
        style={{ backgroundColor: C.card, paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        onClick={e => e.stopPropagation()}>
        <h2 id="review-title" style={{ ...serif, color: C.ivory, fontSize: "1.6rem", fontWeight: 300 }}>Check the bill</h2>
        <p className="mt-1 text-[14px]" style={{ ...sans, color: C.text }}>{customerName}</p>

        <ul className="mt-4 border-t border-white/8">
          {lines.map(line => {
            const paise = linePaise(line) ?? 0;
            return (
              <li key={line.key} className="py-3 border-b border-white/8 flex gap-3">
                <div className="flex-1 min-w-0">
                  <p style={{ ...sans, color: C.ivory, fontSize: "0.9rem" }}>
                    {line.name}{line.quantity > 1 && <span style={{ color: C.muted }}> × {line.quantity}</span>}
                  </p>
                  <p style={{ ...sans, color: C.faint, fontSize: "0.75rem", marginTop: "2px" }}>
                    {line.kind === "service" ? "Served by" : "Sold by"} {staffName(line.servedBy)}
                  </p>
                </div>
                <p className="shrink-0" style={{ ...sans, color: C.ivory, fontSize: "0.9rem" }}>{formatRupees(fromPaise(paise))}</p>
              </li>
            );
          })}
        </ul>

        {discountPaise > 0 && (
          <div className="mt-3 flex flex-col gap-1 text-[13px]" style={sans}>
            <div className="flex justify-between" style={{ color: C.text }}>
              <span>Subtotal</span><span>{formatRupees(fromPaise(subtotalPaise))}</span>
            </div>
            <div className="flex justify-between gap-3" style={{ color: C.green }}>
              <span className="truncate">Reward · {rewardName}</span><span className="shrink-0">− {formatRupees(fromPaise(discountPaise))}</span>
            </div>
          </div>
        )}
        <div className="flex items-baseline justify-between mt-4">
          <span style={{ ...sans, fontSize: "10px", letterSpacing: "0.2em", textTransform: "uppercase", color: C.faint }}>Total</span>
          <span style={{ ...serif, color: C.ivory, fontSize: "2rem", lineHeight: 1 }}>{formatRupees(fromPaise(totalPaise))}</span>
        </div>
        <p className="text-right text-[13px] mt-1" style={{ ...sans, color: C.text }}>
          {payments.length === 0 ? "Complimentary — no payment"
            : payments.map(p => `${p.method === "cash" ? "Cash" : "UPI"} ${formatRupees(p.amount)}`).join(" + ")}
        </p>

        <p className="text-[12px] mt-4" style={{ ...sans, color: C.faint }}>
          Once saved, a bill can&apos;t be edited. Only the owner can void it.
        </p>

        {error && <ErrorText>{error}</ErrorText>}

        <div className="flex gap-2 mt-5">
          <button ref={confirmRef} onClick={onConfirm} disabled={saving} className={`${primaryButton} flex-1`}
            style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
            {saving ? "Saving..." : error ? "Try Again" : "Confirm & Save"}
          </button>
          <button onClick={onBack} disabled={saving} className={ghostButton}
            style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CounterPage() {
  return (
    <AdminLayout>
      <Counter />
    </AdminLayout>
  );
}
