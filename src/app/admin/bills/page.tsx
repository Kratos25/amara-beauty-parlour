"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, TABLES } from "@/lib/supabase";
import AdminLayout from "@/components/admin/AdminLayout";
import { C, ErrorText, ghostButton, primaryButton, sans, serif } from "@/components/counter/ui";
import { formatRupees } from "@/lib/catalog";
import {
  billingErrorMessage,
  dayRangeIST,
  formatTimeIST,
  shiftDay,
  todayIST,
  voidBill,
} from "@/lib/billing";

interface BillItemRow {
  line_no: number;
  name: string;
  kind: "service" | "product";
  is_custom: boolean;
  unit_price: number;
  quantity: number;
  line_total: number;
  served_by_name: string | null;
}

interface BillRow {
  id: string;
  bill_no: number;
  created_at: string;
  customer_id: string | null;
  customer_name: string | null;
  total: number;
  status: "completed" | "voided";
  notes: string | null;
  created_by_name: string;
  voided_at: string | null;
  void_reason: string | null;
  visit_items: BillItemRow[];
  visit_payments: { method: "cash" | "upi"; amount: number }[];
}

const COLUMNS = `id, bill_no, created_at, customer_id, customer_name, total, status, notes,
  created_by_name, voided_at, void_reason,
  visit_items (line_no, name, kind, is_custom, unit_price, quantity, line_total, served_by_name),
  visit_payments (method, amount)`;

const n = (v: unknown) => Number(v ?? 0);

const loadBills = async (day: string): Promise<BillRow[]> => {
  const { start, end } = dayRangeIST(day);
  const { data, error } = await supabase
    .from(TABLES.visits)
    .select(COLUMNS)
    .gte("created_at", start)
    .lt("created_at", end)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data as unknown as BillRow[]) ?? []).map(b => ({
    ...b,
    bill_no: n(b.bill_no),
    total: n(b.total),
    visit_items: [...(b.visit_items ?? [])]
      .map(i => ({ ...i, unit_price: n(i.unit_price), quantity: n(i.quantity), line_total: n(i.line_total) }))
      .sort((a, z) => a.line_no - z.line_no),
    visit_payments: (b.visit_payments ?? []).map(p => ({ ...p, amount: n(p.amount) })),
  }));
};

const formatPhone = (id: string | null) => {
  if (!id) return "";
  const d = id.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : id;
};

const methodLabel = (b: BillRow) =>
  b.visit_payments.length === 0 ? "Free"
    : b.visit_payments.map(p => p.method === "cash" ? "Cash" : "UPI").sort().join(" + ");

const dayTitle = (day: string) => {
  const today = todayIST();
  if (day === today) return "Today";
  if (day === shiftDay(today, -1)) return "Yesterday";
  return new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
  });
};

export default function BillsPage() {
  const [day, setDay] = useState(todayIST);
  const [reloadKey, setReloadKey] = useState(0);
  const [bills, setBills] = useState<BillRow[]>([]);
  const [loadedFor, setLoadedFor] = useState("");
  const [loadError, setLoadError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voidError, setVoidError] = useState("");
  const [voidBusy, setVoidBusy] = useState(false);

  const requestKey = `${day}#${reloadKey}`;

  useEffect(() => {
    let cancelled = false;
    loadBills(day)
      .then(list => { if (!cancelled) { setBills(list); setLoadError(""); } })
      .catch(err => { if (!cancelled) setLoadError(billingErrorMessage(err)); })
      .finally(() => { if (!cancelled) setLoadedFor(`${day}#${reloadKey}`); });
    return () => { cancelled = true; };
  }, [day, reloadKey]);

  const loading = loadedFor !== requestKey;

  const summary = useMemo(() => {
    const done = bills.filter(b => b.status === "completed");
    const sumMethod = (m: "cash" | "upi") =>
      done.reduce((s, b) => s + b.visit_payments.filter(p => p.method === m).reduce((t, p) => t + p.amount, 0), 0);
    return {
      sales: done.reduce((s, b) => s + b.total, 0),
      count: done.length,
      cash: sumMethod("cash"),
      upi: sumMethod("upi"),
      voided: bills.length - done.length,
    };
  }, [bills]);

  const changeDay = (next: string) => {
    if (!next || next > todayIST()) return;
    setDay(next); setOpenId(null); setVoidingId(null);
  };

  const startVoid = (id: string) => { setVoidingId(id); setVoidReason(""); setVoidError(""); };

  const confirmVoid = async (bill: BillRow) => {
    const reason = voidReason.trim();
    if (reason.length < 3) { setVoidError("Please write a reason (at least 3 characters)."); return; }
    setVoidBusy(true); setVoidError("");
    try {
      await voidBill(bill.id, reason);
      setVoidingId(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      setVoidError(billingErrorMessage(err));
    } finally {
      setVoidBusy(false);
    }
  };

  const isToday = day === todayIST();

  return (
    <AdminLayout>
      <div className="max-w-3xl mx-auto">
        <div className="mb-5">
          <h1 style={{ ...serif, fontSize: "2rem", color: C.ivory, fontWeight: 300 }}>Bills</h1>
          <p style={{ ...sans, fontSize: "0.8rem", color: "rgba(255,255,255,0.35)", marginTop: "2px" }}>{dayTitle(day)}</p>
        </div>

        {/* Day picker */}
        <div className="flex items-center gap-2 mb-5">
          <button onClick={() => changeDay(shiftDay(day, -1))} aria-label="Previous day" className={ghostButton}
            style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>‹</button>
          <input type="date" value={day} max={todayIST()} aria-label="Choose day"
            onChange={e => changeDay(e.target.value)}
            className="flex-1 sm:flex-none bg-transparent border border-white/15 text-ivory px-3 min-h-[44px] text-sm outline-none focus:border-rose"
            style={{ ...sans, colorScheme: "dark" }} />
          <button onClick={() => changeDay(shiftDay(day, 1))} disabled={isToday} aria-label="Next day"
            className={`${ghostButton} disabled:opacity-30`} style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>›</button>
          {!isToday && (
            <button onClick={() => changeDay(todayIST())} className={ghostButton}
              style={{ ...sans, color: C.gold, borderColor: "rgba(201,169,110,0.35)", background: "none", cursor: "pointer" }}>Today</button>
          )}
        </div>

        {/* Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
          {[
            { label: "Sales", value: formatRupees(summary.sales), strong: true },
            { label: "Bills", value: String(summary.count) },
            { label: "Cash", value: formatRupees(summary.cash) },
            { label: "UPI", value: formatRupees(summary.upi) },
          ].map(t => (
            <div key={t.label} className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
              <p style={{ ...sans, fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: C.faint }}>{t.label}</p>
              <p className="mt-1" style={{ ...serif, fontSize: t.strong ? "1.8rem" : "1.5rem", color: t.strong ? C.roseLight : C.ivory, lineHeight: 1.1 }}>
                {loading ? "…" : t.value}
              </p>
            </div>
          ))}
        </div>
        {summary.voided > 0 && !loading && (
          <p className="-mt-3 mb-5 text-[12px]" style={{ ...sans, color: C.faint }}>
            {summary.voided} voided bill{summary.voided === 1 ? "" : "s"} not included in totals.
          </p>
        )}

        {loadError ? (
          <div className="border p-4" style={{ borderColor: "rgba(181,72,90,0.4)" }}>
            <ErrorText>{loadError}</ErrorText>
            <button onClick={() => setReloadKey(k => k + 1)} className={`${ghostButton} mt-3`}
              style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>Try again</button>
          </div>
        ) : loading && bills.length === 0 ? (
          <p style={{ ...sans, color: C.faint, fontSize: "0.85rem" }}>Loading bills…</p>
        ) : bills.length === 0 ? (
          <div className="border border-dashed border-white/10 p-8 text-center">
            <p style={{ ...serif, fontSize: "1.4rem", color: C.ivory, fontWeight: 300 }}>No bills {isToday ? "yet today" : "on this day"}</p>
            <p className="mt-1 text-[12px]" style={{ ...sans, color: C.muted }}>Bills saved at the Counter appear here.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2" style={{ opacity: loading ? 0.6 : 1 }}>
            {bills.map(b => {
              const open = openId === b.id;
              const voided = b.status === "voided";
              return (
                <li key={b.id} className="border" style={{ backgroundColor: C.card, borderColor: open ? "rgba(181,72,90,0.35)" : C.line }}>
                  <button onClick={() => { setOpenId(open ? null : b.id); setVoidingId(null); }} aria-expanded={open}
                    className="w-full text-left px-4 py-3.5 flex items-center gap-3 min-h-[60px]"
                    style={{ background: "none", border: "none", cursor: "pointer" }}>
                    <div className="flex-1 min-w-0">
                      <p className="truncate" style={{ ...sans, color: C.ivory, fontSize: "0.92rem", textDecoration: voided ? "line-through" : "none" }}>
                        <span style={{ color: C.muted }}>#{b.bill_no}</span> · {b.customer_name ?? "Walk-in"}
                      </p>
                      <p className="truncate" style={{ ...sans, color: C.muted, fontSize: "0.75rem", marginTop: "2px" }}>
                        {formatTimeIST(b.created_at)} · {b.created_by_name}
                        {b.customer_id ? ` · ${formatPhone(b.customer_id)}` : ""}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p style={{ ...sans, color: voided ? C.faint : C.ivory, fontSize: "0.95rem", textDecoration: voided ? "line-through" : "none" }}>
                        {formatRupees(b.total)}
                      </p>
                      <p style={{ ...sans, fontSize: "9px", letterSpacing: "0.15em", textTransform: "uppercase", color: voided ? C.roseLight : C.faint, marginTop: "2px" }}>
                        {voided ? "Voided" : methodLabel(b)}
                      </p>
                    </div>
                  </button>

                  {open && (
                    <div className="px-4 pb-4 border-t border-white/5">
                      <ul className="mt-2">
                        {b.visit_items.map(i => (
                          <li key={i.line_no} className="py-2 flex gap-3 border-b border-white/5">
                            <div className="flex-1 min-w-0">
                              <p style={{ ...sans, color: C.text, fontSize: "0.85rem" }}>
                                {i.name}
                                {i.quantity > 1 && <span style={{ color: C.muted }}> × {i.quantity} @ {formatRupees(i.unit_price)}</span>}
                                {i.is_custom && <span className="ml-2 text-[9px] tracking-[0.15em] uppercase" style={{ color: C.gold }}>other</span>}
                              </p>
                              <p style={{ ...sans, color: C.faint, fontSize: "0.72rem" }}>
                                {i.kind === "service" ? "Served by" : "Sold by"} {i.served_by_name ?? "—"}
                              </p>
                            </div>
                            <p className="shrink-0" style={{ ...sans, color: C.text, fontSize: "0.85rem" }}>{formatRupees(i.line_total)}</p>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-right text-[12px]" style={{ ...sans, color: C.muted }}>
                        {b.visit_payments.length === 0 ? "Complimentary — no payment"
                          : b.visit_payments.map(p => `${p.method === "cash" ? "Cash" : "UPI"} ${formatRupees(p.amount)}`).join(" + ")}
                      </p>
                      {b.notes && <p className="mt-2 text-[12px]" style={{ ...sans, color: C.muted }}>Note: {b.notes}</p>}

                      {voided ? (
                        <p className="mt-3 text-[12px] border p-3" style={{ ...sans, color: C.roseLight, borderColor: "rgba(181,72,90,0.3)" }}>
                          Voided{b.voided_at ? ` at ${formatTimeIST(b.voided_at)}` : ""}: {b.void_reason}
                        </p>
                      ) : voidingId === b.id ? (
                        <div className="mt-3">
                          <label htmlFor={`void-${b.id}`} style={{ ...sans, fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: C.faint }}>
                            Reason for voiding *
                          </label>
                          <input id={`void-${b.id}`} value={voidReason} maxLength={200} autoComplete="off"
                            onChange={e => { setVoidReason(e.target.value); setVoidError(""); }}
                            placeholder="e.g. Entered twice by mistake"
                            className="mt-1.5 bg-transparent border border-white/15 text-ivory placeholder:text-white/25 px-3 min-h-[44px] text-sm outline-none focus:border-rose w-full"
                            style={sans} />
                          {voidError && <ErrorText>{voidError}</ErrorText>}
                          <div className="flex gap-2 mt-3">
                            <button onClick={() => confirmVoid(b)} disabled={voidBusy} className={`${primaryButton} flex-1`}
                              style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
                              {voidBusy ? "Voiding..." : "Void Bill"}
                            </button>
                            <button onClick={() => setVoidingId(null)} disabled={voidBusy} className={ghostButton}
                              style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>Cancel</button>
                          </div>
                          <p className="mt-2 text-[11px]" style={{ ...sans, color: C.faint }}>
                            The bill stays in your records, marked as voided, and is left out of sales totals.
                          </p>
                        </div>
                      ) : (
                        <button onClick={() => startVoid(b.id)} className={`${ghostButton} mt-3`}
                          style={{ ...sans, color: C.roseLight, borderColor: "rgba(181,72,90,0.35)", background: "none", cursor: "pointer" }}>
                          Void bill
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AdminLayout>
  );
}
