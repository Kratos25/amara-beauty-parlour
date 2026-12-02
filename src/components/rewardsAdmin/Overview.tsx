"use client";

import { useEffect, useState } from "react";
import { formatRupees } from "@/lib/catalog";
import { adminError, fetchOverview, LIKED_LABELS, type RewardsOverview } from "@/lib/rewardsAdmin";
import { C, ErrorText, sans, serif } from "@/components/counter/ui";

const PERIODS = [7, 30, 90];

export default function Overview() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<{ days: number; o: RewardsOverview } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchOverview(days)
      .then(o => { if (!cancelled) { setData({ days, o }); setError(""); } })
      .catch(err => { if (!cancelled) setError(adminError(err)); });
    return () => { cancelled = true; };
  }, [days]);

  const o = data?.o;
  const loading = !data || data.days !== days;
  const ratingMax = o ? Math.max(1, ...Object.values(o.ratings)) : 1;
  const liked = o ? Object.entries(o.liked).sort((a, b) => b[1] - a[1]) : [];
  const likedMax = liked.length ? liked[0][1] : 1;

  const tiles = o ? [
    { label: "Feedback", value: String(o.feedback_count), sub: o.invites ? `${Math.round((o.feedback_count / o.invites) * 100)}% of QRs shown` : "" },
    { label: "Avg rating", value: o.avg_rating ? `${o.avg_rating.toFixed(1)} ★` : "—", sub: "" },
    { label: "Rewards given", value: String(o.issued), sub: `${o.active_now} unused now` },
    { label: "Rewards used", value: String(o.redeemed), sub: o.issued ? `${Math.round((o.redeemed / o.issued) * 100)}% came back` : "" },
    { label: "Discount given", value: formatRupees(o.discount_given), sub: "on used rewards" },
    { label: "Google link opened", value: String(o.google_clicks), sub: "opened, not confirmed posted" },
  ] : [];

  return (
    <div>
      <div className="flex gap-2 mb-5" role="radiogroup" aria-label="Period">
        {PERIODS.map(p => (
          <button key={p} role="radio" aria-checked={days === p} onClick={() => setDays(p)}
            className="px-4 min-h-[40px] text-[11px] tracking-[0.15em] uppercase border"
            style={{ ...sans, cursor: "pointer", background: days === p ? "rgba(181,72,90,0.15)" : "none",
              color: days === p ? C.ivory : C.muted, borderColor: days === p ? C.rose : "rgba(255,255,255,0.12)" }}>
            {p} days
          </button>
        ))}
      </div>

      {error && <ErrorText>{error}</ErrorText>}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" style={{ opacity: loading ? 0.5 : 1 }}>
        {(tiles.length ? tiles : Array.from({ length: 6 }, (_, i) => ({ label: "…", value: "…", sub: String(i) }))).map(t => (
          <div key={t.label + t.sub} className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
            <p style={{ ...sans, fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: C.faint }}>{t.label}</p>
            <p className="mt-1" style={{ ...serif, fontSize: "1.7rem", color: C.ivory, lineHeight: 1.1 }}>{t.value}</p>
            {t.sub && t.label !== "…" && <p className="mt-1 text-[11px]" style={{ ...sans, color: C.muted }}>{t.sub}</p>}
          </div>
        ))}
      </div>

      {o && o.feedback_count === 0 && !loading && (
        <p className="mt-6 text-[13px]" style={{ ...sans, color: C.muted }}>
          No feedback in this period yet. After a bill is saved, the Counter shows a QR code for the customer to scan.
        </p>
      )}

      {o && o.feedback_count > 0 && (
        <div className="grid gap-4 md:grid-cols-2 mt-6">
          <section className="border border-white/8 p-5" style={{ backgroundColor: C.card }}>
            <h3 style={{ ...sans, fontSize: "10px", letterSpacing: "0.22em", textTransform: "uppercase", color: C.gold }}>Ratings</h3>
            <ul className="mt-4 flex flex-col gap-2">
              {[5, 4, 3, 2, 1].map(r => {
                const count = o.ratings[String(r)] ?? 0;
                return (
                  <li key={r} className="flex items-center gap-3 text-[12px]" style={sans}>
                    <span className="w-8 shrink-0" style={{ color: C.text }}>{r} ★</span>
                    <span className="flex-1 h-2.5 bg-white/5" aria-hidden="true">
                      <span className="block h-full" style={{ width: `${(count / ratingMax) * 100}%`, backgroundColor: r >= 4 ? C.roseLight : r === 3 ? C.gold : "#6B7280" }} />
                    </span>
                    <span className="w-8 text-right shrink-0" style={{ color: C.muted }}>{count}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="border border-white/8 p-5" style={{ backgroundColor: C.card }}>
            <h3 style={{ ...sans, fontSize: "10px", letterSpacing: "0.22em", textTransform: "uppercase", color: C.gold }}>What customers liked</h3>
            {liked.length === 0 ? (
              <p className="mt-4 text-[12px]" style={{ ...sans, color: C.muted }}>Nothing selected yet.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-2">
                {liked.map(([k, count]) => (
                  <li key={k} className="flex items-center gap-3 text-[12px]" style={sans}>
                    <span className="w-32 shrink-0 truncate" style={{ color: C.text }}>{LIKED_LABELS[k] ?? k}</span>
                    <span className="flex-1 h-2.5 bg-white/5" aria-hidden="true">
                      <span className="block h-full" style={{ width: `${(count / likedMax) * 100}%`, backgroundColor: C.gold }} />
                    </span>
                    <span className="w-8 text-right shrink-0" style={{ color: C.muted }}>{count}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {o.by_staff.length > 0 && (
            <section className="border border-white/8 p-5 md:col-span-2" style={{ backgroundColor: C.card }}>
              <h3 style={{ ...sans, fontSize: "10px", letterSpacing: "0.22em", textTransform: "uppercase", color: C.gold }}>By beautician</h3>
              <p className="mt-1 text-[11px]" style={{ ...sans, color: C.faint }}>Feedback on bills where she served at least one item.</p>
              <table className="w-full mt-3 text-[13px]" style={sans}>
                <thead>
                  <tr style={{ color: C.faint }}>
                    <th className="text-left font-normal py-1.5">Name</th>
                    <th className="text-right font-normal py-1.5">Feedback</th>
                    <th className="text-right font-normal py-1.5">Avg rating</th>
                  </tr>
                </thead>
                <tbody>
                  {o.by_staff.map(s => (
                    <tr key={s.name} className="border-t border-white/5" style={{ color: C.text }}>
                      <td className="py-2">{s.name}</td>
                      <td className="py-2 text-right">{s.feedback}</td>
                      <td className="py-2 text-right">{s.avg_rating.toFixed(1)} ★</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
