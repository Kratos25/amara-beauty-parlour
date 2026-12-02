"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, TABLES } from "@/lib/supabase";
import AdminLayout from "@/components/admin/AdminLayout";
import { formatRupees } from "@/lib/catalog";
import { formatDateIST, formatTimeIST } from "@/lib/billing";

interface Customer {
  id: string; ref: string; name: string; phone: string; email: string | null;
  total_bookings: number; first_booking: string | null; last_booking: string | null; last_service: string | null;
  visit_count: number; total_spent: number; first_visit: string | null; last_visit: string | null; last_seen: string | null;
}

interface Booking {
  id: string; service: string; date: string; time: string; status: string; created_at: string;
}

interface CustomerBill {
  id: string; bill_no: number; created_at: string; total: number; status: "completed" | "voided";
  visit_items: { name: string; line_no: number }[];
}

type SortKey = "last_seen" | "visit_count" | "total_spent";

const statusColor: Record<string, string> = {
  pending: "#F59E0B", confirmed: "#10B981", completed: "#6B7280", cancelled: "#EF4444",
};

const n = (v: unknown) => Number(v ?? 0);
const time = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);

const loadCustomers = async (): Promise<Customer[]> => {
  const { data } = await supabase.from(TABLES.customerOverview).select("*");
  return ((data as Customer[]) || []).map(c => ({
    ...c, total_bookings: n(c.total_bookings), visit_count: n(c.visit_count), total_spent: n(c.total_spent),
  }));
};

const formatDate = (dateStr?: string | null) => (dateStr ? formatDateIST(dateStr, true) : "—");

const getBadgeColor = (count: number) => count >= 5 ? "#C9A96E" : count >= 3 ? "#B5485A" : "#6B7280";
const getBadgeLabel = (count: number) => count >= 5 ? "VIP" : count >= 3 ? "Regular" : "New";

const labelStyle = { fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase" as const, color: "rgba(255,255,255,0.3)" };

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("last_seen");
  const [selected, setSelected] = useState<Customer | null>(null);
  const [history, setHistory] = useState<{ id: string; bills: CustomerBill[]; bookings: Booking[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadCustomers().then(list => {
      if (cancelled) return;
      setCustomers(list);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const list = customers.filter(c => !q
      || c.name.toLowerCase().includes(q)
      || (qDigits.length >= 3 && c.phone.replace(/\D/g, "").includes(qDigits))
      || c.email?.toLowerCase().includes(q));
    return list.sort((a, b) =>
      sortBy === "visit_count" ? b.visit_count - a.visit_count || time(b.last_seen) - time(a.last_seen)
      : sortBy === "total_spent" ? b.total_spent - a.total_spent || b.visit_count - a.visit_count
      : time(b.last_seen) - time(a.last_seen));
  }, [customers, search, sortBy]);

  const selectCustomer = async (c: Customer) => {
    setSelected(c);
    setHistory(null);
    // On phones the profile opens above the list.
    if (window.innerWidth < 1024) window.scrollTo({ top: 0, behavior: "smooth" });
    const [billsRes, bookingsRes] = await Promise.all([
      supabase.from(TABLES.visits)
        .select("id, bill_no, created_at, total, status, visit_items (name, line_no)")
        .eq("customer_id", c.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from(TABLES.bookings).select("*").eq("phone", c.phone).order("created_at", { ascending: false }),
    ]);
    const bills = ((billsRes.data as unknown as CustomerBill[]) || []).map(b => ({
      ...b, bill_no: n(b.bill_no), total: n(b.total),
      visit_items: [...(b.visit_items ?? [])].sort((x, y) => x.line_no - y.line_no),
    }));
    setHistory({ id: c.id, bills, bookings: (bookingsRes.data as Booking[]) || [] });
  };

  const historyReady = history && selected && history.id === selected.id;

  return (
    <AdminLayout>
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 style={{ fontFamily: "var(--font-cormorant)", fontSize: "2rem", color: "#FDFAF5", fontWeight: 300 }}>Customers</h1>
            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.35)", marginTop: "2px" }}>{filtered.length} of {customers.length} customers</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {([
              { label: "Recent", value: "last_seen" },
              { label: "Most Visits", value: "visit_count" },
              { label: "Top Spend", value: "total_spent" },
            ] as { label: string; value: SortKey }[]).map(s => (
              <button key={s.value} onClick={() => setSortBy(s.value)} aria-pressed={sortBy === s.value}
                className="px-4 py-2 text-[10px] tracking-[0.15em] uppercase transition-all duration-200"
                style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: sortBy === s.value ? "rgba(181,72,90,0.15)" : "transparent", color: sortBy === s.value ? "#B5485A" : "rgba(255,255,255,0.35)", border: `1px solid ${sortBy === s.value ? "#B5485A" : "rgba(255,255,255,0.1)"}`, cursor: "pointer" }}>
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-6">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by name, phone or email..."
            aria-label="Search customers"
            className="w-full max-w-md bg-transparent border border-white/15 text-ivory placeholder:text-white/25 px-4 py-2.5 text-sm outline-none focus:border-gold transition-colors"
            style={{ fontFamily: "var(--font-dm-sans)" }} />
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          <div className="flex-1 flex flex-col gap-3 min-w-0">
            {loading ? (
              <div className="p-12 text-center border border-white/8" style={{ backgroundColor: "#1C1C1E" }}>
                <p style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.3)" }}>Loading...</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-12 text-center border border-white/8" style={{ backgroundColor: "#1C1C1E" }}>
                <p style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.3)" }}>No customers found.</p>
              </div>
            ) : filtered.map(c => (
              <button key={c.id} onClick={() => selectCustomer(c)} className="flex items-center gap-4 px-5 py-4 border text-left transition-all duration-200"
                style={{ backgroundColor: selected?.id === c.id ? "rgba(181,72,90,0.08)" : "#1C1C1E", borderColor: selected?.id === c.id ? "rgba(181,72,90,0.3)" : "rgba(255,255,255,0.06)", cursor: "pointer" }}>
                <div className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ backgroundColor: `${getBadgeColor(c.visit_count)}20`, border: `1px solid ${getBadgeColor(c.visit_count)}40`, fontFamily: "var(--font-cormorant)", fontSize: "1.2rem", color: getBadgeColor(c.visit_count) }}>
                  {c.name?.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <p className="truncate" style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.9rem", color: "#FDFAF5" }}>{c.name}</p>
                    <span className="px-2 py-0.5 text-[8px] tracking-[0.1em] uppercase shrink-0"
                      style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: `${getBadgeColor(c.visit_count)}20`, color: getBadgeColor(c.visit_count) }}>
                      {getBadgeLabel(c.visit_count)}
                    </span>
                  </div>
                  <p className="truncate" style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.78rem", color: "rgba(255,255,255,0.35)" }}>{c.phone} {c.email ? `· ${c.email}` : ""}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p style={{ fontFamily: "var(--font-cormorant)", fontSize: "1.5rem", color: "#B5485A", fontWeight: 500, lineHeight: 1 }}>{c.visit_count}</p>
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "8px", letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(255,255,255,0.25)" }}>visits</p>
                </div>
                <div className="text-right flex-shrink-0 hidden md:block w-24">
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.6)" }}>{formatRupees(c.total_spent)}</p>
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "8px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(255,255,255,0.2)" }}>spent</p>
                </div>
                <div className="text-right flex-shrink-0 hidden md:block w-24">
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.75rem", color: "rgba(255,255,255,0.4)" }}>{formatDate(c.last_seen)}</p>
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "8px", letterSpacing: "0.1em", textTransform: "uppercase", color: "rgba(255,255,255,0.2)" }}>last seen</p>
                </div>
              </button>
            ))}
          </div>

          {selected && (
            <aside className="order-first lg:order-last w-full lg:w-96 flex-shrink-0 border border-white/8" style={{ backgroundColor: "#1C1C1E", height: "fit-content" }}
              aria-label={`${selected.name} profile`}>
              <div className="p-6 border-b border-white/8">
                <div className="flex items-center justify-between mb-4">
                  <p style={labelStyle}>Customer Profile</p>
                  <button onClick={() => setSelected(null)} aria-label="Close profile" style={{ background: "none", border: "none", color: "rgba(255,255,255,0.3)", cursor: "pointer", padding: "4px 8px" }}>✕</button>
                </div>
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-14 h-14 rounded-full flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${getBadgeColor(selected.visit_count)}20`, border: `2px solid ${getBadgeColor(selected.visit_count)}`, fontFamily: "var(--font-cormorant)", fontSize: "1.6rem", color: getBadgeColor(selected.visit_count) }}>
                    {selected.name?.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate" style={{ fontFamily: "var(--font-cormorant)", fontSize: "1.4rem", color: "#FDFAF5", fontWeight: 500 }}>{selected.name}</h2>
                    <span className="px-2 py-0.5 text-[8px] tracking-[0.1em] uppercase"
                      style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: `${getBadgeColor(selected.visit_count)}20`, color: getBadgeColor(selected.visit_count) }}>
                      {getBadgeLabel(selected.visit_count)}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 mb-4">
                  {[
                    { label: "Visits", value: String(selected.visit_count), big: true },
                    { label: "Spent", value: formatRupees(selected.total_spent), big: false },
                    { label: "Last Visit", value: formatDate(selected.last_visit), big: false },
                  ].map(s => (
                    <div key={s.label} className="text-center p-2 border border-white/8">
                      <p style={{ fontFamily: "var(--font-cormorant)", fontSize: s.big ? "1.8rem" : "0.95rem", color: "#B5485A", fontWeight: 500, lineHeight: 1.2 }}>{s.value}</p>
                      <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "7px", letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(255,255,255,0.25)", marginTop: "3px" }}>{s.label}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-2">
                  {[
                    { label: "Phone",        value: selected.phone },
                    { label: "Email",        value: selected.email || "—" },
                    { label: "First Visit",  value: formatDate(selected.first_visit) },
                    { label: "Bookings",     value: String(selected.total_bookings) },
                    { label: "Last Service", value: selected.last_service || "—" },
                  ].map(row => (
                    <div key={row.label} className="flex justify-between items-center gap-4 py-1 border-b border-white/5">
                      <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(255,255,255,0.25)" }}>{row.label}</p>
                      <p className="truncate" style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.6)" }}>{row.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-6 border-b border-white/8">
                <p style={{ ...labelStyle, marginBottom: "12px" }}>Bills</p>
                {!historyReady ? (
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.25)" }}>Loading...</p>
                ) : history.bills.length === 0 ? (
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.25)" }}>No bills yet.</p>
                ) : (
                  <ul className="flex flex-col gap-3 max-h-72 overflow-y-auto">
                    {history.bills.map(b => {
                      const voided = b.status === "voided";
                      return (
                        <li key={b.id} className="flex gap-3 items-start" style={{ opacity: voided ? 0.5 : 1 }}>
                          <div className="flex-1 min-w-0">
                            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.7)", textDecoration: voided ? "line-through" : "none" }}>
                              {b.visit_items.map(i => i.name).join(", ") || "—"}
                            </p>
                            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.72rem", color: "rgba(255,255,255,0.3)" }}>
                              #{b.bill_no} · {formatDateIST(b.created_at, true)} · {formatTimeIST(b.created_at)}{voided ? " · voided" : ""}
                            </p>
                          </div>
                          <p className="shrink-0" style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.7)", textDecoration: voided ? "line-through" : "none" }}>
                            {formatRupees(b.total)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="p-6">
                <p style={{ ...labelStyle, marginBottom: "12px" }}>Online Bookings</p>
                {!historyReady ? (
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.25)" }}>Loading...</p>
                ) : history.bookings.length === 0 ? (
                  <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.25)" }}>No bookings found.</p>
                ) : (
                  <div className="flex flex-col gap-3 max-h-72 overflow-y-auto">
                    {history.bookings.map((b, i) => (
                      <div key={b.id} className="flex gap-3 items-start">
                        <div className="flex flex-col items-center mt-1">
                          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: statusColor[b.status] || "#6B7280" }} />
                          {i < history.bookings.length - 1 && <div className="w-px flex-1 mt-1" style={{ backgroundColor: "rgba(255,255,255,0.06)", minHeight: "24px" }} />}
                        </div>
                        <div className="flex-1 pb-2">
                          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.7)", marginBottom: "2px" }}>{b.service}</p>
                          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.72rem", color: "rgba(255,255,255,0.3)" }}>{b.date} {b.time ? `· ${b.time}` : ""}</p>
                          <span className="text-[8px] tracking-[0.1em] uppercase px-1.5 py-0.5 mt-1 inline-block"
                            style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: `${statusColor[b.status]}20`, color: statusColor[b.status] || "#6B7280" }}>
                            {b.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
