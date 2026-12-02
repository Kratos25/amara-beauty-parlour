"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDateIST, formatTimeIST } from "@/lib/billing";
import { adminError, fetchFeedback, LIKED_LABELS, type FeedbackRow } from "@/lib/rewardsAdmin";
import { C, ErrorText, sans } from "@/components/counter/ui";

type Filter = "all" | "low" | "mid" | "high" | "comments";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" }, { value: "low", label: "1–2 ★" }, { value: "mid", label: "3 ★" },
  { value: "high", label: "4–5 ★" }, { value: "comments", label: "With comment" },
];
const LANG = { en: "English", hi: "हिंदी", mr: "मराठी" };

export default function FeedbackList() {
  const [rows, setRows] = useState<FeedbackRow[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let cancelled = false;
    fetchFeedback()
      .then(list => { if (!cancelled) setRows(list); })
      .catch(err => { if (!cancelled) setError(adminError(err)); });
    return () => { cancelled = true; };
  }, []);

  const shown = useMemo(() => (rows ?? []).filter(r =>
    filter === "low" ? r.rating <= 2 : filter === "mid" ? r.rating === 3 : filter === "high" ? r.rating >= 4
    : filter === "comments" ? !!r.comment : true), [rows, filter]);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {FILTERS.map(f => (
          <button key={f.value} onClick={() => setFilter(f.value)} aria-pressed={filter === f.value}
            className="px-3.5 min-h-[38px] text-[11px] tracking-[0.12em] uppercase border"
            style={{ ...sans, cursor: "pointer", background: filter === f.value ? "rgba(181,72,90,0.15)" : "none",
              color: filter === f.value ? C.ivory : C.muted, borderColor: filter === f.value ? C.rose : "rgba(255,255,255,0.12)" }}>
            {f.label}
          </button>
        ))}
      </div>

      {error && <ErrorText>{error}</ErrorText>}
      {rows === null && !error && <p className="text-[13px]" style={{ ...sans, color: C.faint }}>Loading feedback…</p>}
      {rows && shown.length === 0 && (
        <p className="text-[13px]" style={{ ...sans, color: C.muted }}>{rows.length ? "No feedback matches this filter." : "No feedback yet."}</p>
      )}

      <ul className="flex flex-col gap-2">
        {shown.map(r => {
          const staff = Array.from(new Set((r.visits?.visit_items ?? []).map(i => i.served_by_name).filter(Boolean)));
          const services = (r.visits?.visit_items ?? []).filter(i => i.kind === "service").map(i => i.name);
          return (
            <li key={r.id} className="border p-4" style={{ backgroundColor: C.card, borderColor: r.rating <= 2 ? "rgba(181,72,90,0.45)" : C.line }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p style={{ ...sans, fontSize: "1rem", color: r.rating >= 4 ? C.roseLight : r.rating === 3 ? C.gold : "#9CA3AF", letterSpacing: "0.1em" }}
                    aria-label={`${r.rating} out of 5`}>
                    {"★".repeat(r.rating)}<span style={{ color: "rgba(255,255,255,0.15)" }}>{"★".repeat(5 - r.rating)}</span>
                  </p>
                  <p className="text-[13px] mt-1 truncate" style={{ ...sans, color: C.ivory }}>
                    {r.visits?.customer_name ?? "Walk-in"} <span style={{ color: C.faint }}>· Bill #{r.visits?.bill_no}</span>
                  </p>
                </div>
                <p className="text-[11px] text-right shrink-0" style={{ ...sans, color: C.faint }}>
                  {formatDateIST(r.created_at)}<br />{formatTimeIST(r.created_at)}
                </p>
              </div>

              {r.comment && (
                <p className="mt-3 text-[14px] leading-relaxed whitespace-pre-wrap" style={{ ...sans, color: C.text }}>“{r.comment}”</p>
              )}
              {r.liked.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {r.liked.map(k => (
                    <span key={k} className="px-2 py-1 text-[11px]" style={{ ...sans, color: C.gold, backgroundColor: "rgba(201,169,110,0.1)" }}>
                      {LIKED_LABELS[k] ?? k}
                    </span>
                  ))}
                </div>
              )}
              <p className="mt-3 text-[11px]" style={{ ...sans, color: C.faint }}>
                {services.join(", ") || "—"}{staff.length ? ` · by ${staff.join(", ")}` : ""} · {LANG[r.language]}
                {r.allow_testimonial ? " · OK to show on website (see Testimonials)" : ""}
                {r.google_clicked_at ? " · opened Google link" : ""}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
