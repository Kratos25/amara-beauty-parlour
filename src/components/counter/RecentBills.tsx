"use client";

import { useEffect, useState } from "react";
import { formatRupees } from "@/lib/catalog";
import { billingErrorMessage, fetchRecentBills, formatTimeIST, type RecentBill } from "@/lib/billing";
import { C, ghostButton, sans } from "./ui";
import FeedbackQr from "./FeedbackQr";

// The signed-in person's bills from today. Reloads when `reloadKey` changes.
export default function RecentBills({ reloadKey }: { reloadKey: number }) {
  const [bills, setBills] = useState<RecentBill[]>([]);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [error, setError] = useState("");
  const [qrFor, setQrFor] = useState<RecentBill | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchRecentBills()
      .then(list => { if (!cancelled) { setBills(list); setError(""); } })
      .catch(err => { if (!cancelled) setError(billingErrorMessage(err)); })
      .finally(() => { if (!cancelled) setLoadedKey(reloadKey); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const loading = loadedKey !== reloadKey && bills.length === 0;
  const completed = bills.filter(b => b.status === "completed");
  const totalToday = completed.reduce((sum, b) => sum + b.total, 0);

  return (
    <section aria-labelledby="recent-bills-heading" className="mt-10">
      <div className="flex items-baseline justify-between mb-3">
        <h2 id="recent-bills-heading" style={{ ...sans, fontSize: "11px", letterSpacing: "0.25em", textTransform: "uppercase", color: C.gold }}>
          Your bills today
        </h2>
        {completed.length > 0 && (
          <span style={{ ...sans, fontSize: "0.8rem", color: C.muted }}>
            {completed.length} · {formatRupees(totalToday)}
          </span>
        )}
      </div>

      {error ? (
        <p className="text-[13px]" style={{ ...sans, color: C.roseLight }}>⚠ {error}</p>
      ) : loading ? (
        <p className="text-[13px]" style={{ ...sans, color: C.faint }}>Loading…</p>
      ) : bills.length === 0 ? (
        <p className="text-[13px]" style={{ ...sans, color: C.faint }}>No bills yet today.</p>
      ) : (
        <ul className="border border-white/8 divide-y divide-white/5" style={{ backgroundColor: C.card }}>
          {bills.map(b => {
            const voided = b.status === "voided";
            return (
              <li key={b.visit_id} className="flex items-center gap-3 px-4 py-3" style={{ opacity: voided ? 0.5 : 1 }}>
                <div className="flex-1 min-w-0">
                  <p className="truncate" style={{ ...sans, color: C.ivory, fontSize: "0.9rem", textDecoration: voided ? "line-through" : "none" }}>
                    #{b.bill_no} · {b.customer_name ?? "Walk-in"}
                  </p>
                  <p style={{ ...sans, color: C.muted, fontSize: "0.75rem", marginTop: "2px" }}>
                    {formatTimeIST(b.created_at)} · {b.item_count} item{b.item_count === 1 ? "" : "s"} · {voided ? "Voided by owner" : b.payment_summary}
                  </p>
                </div>
                <p className="shrink-0" style={{ ...sans, color: voided ? C.faint : C.ivory, fontSize: "0.95rem", textDecoration: voided ? "line-through" : "none" }}>
                  {formatRupees(b.total)}
                </p>
                {!voided && (
                  <button onClick={() => setQrFor(b)} aria-label={`Show feedback QR for bill ${b.bill_no}`}
                    className="shrink-0 min-h-[40px] px-3 text-[10px] tracking-[0.15em] uppercase border"
                    style={{ ...sans, color: C.gold, borderColor: "rgba(201,169,110,0.35)", background: "none", cursor: "pointer" }}>
                    QR
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {qrFor && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.75)" }} onClick={() => setQrFor(null)}>
          <div role="dialog" aria-modal="true" aria-label={`Feedback QR for bill ${qrFor.bill_no}`}
            className="w-full sm:max-w-sm max-h-[92vh] overflow-y-auto"
            style={{ paddingBottom: "env(safe-area-inset-bottom)" }} onClick={e => e.stopPropagation()}>
            <FeedbackQr visitId={qrFor.visit_id} />
            <button onClick={() => setQrFor(null)} className={`${ghostButton} w-full`}
              style={{ ...sans, color: C.text, backgroundColor: C.card, cursor: "pointer" }}>
              Close · Bill #{qrFor.bill_no}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
