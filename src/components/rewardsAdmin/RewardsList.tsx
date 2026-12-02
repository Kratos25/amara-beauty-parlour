"use client";

import { useEffect, useMemo, useState } from "react";
import { formatRupees } from "@/lib/catalog";
import { formatDateIST } from "@/lib/billing";
import { adminError, cancelReward, displayStatus, fetchIssued, type IssuedReward } from "@/lib/rewardsAdmin";
import { C, ErrorText, ghostButton, inputClass, primaryButton, sans } from "@/components/counter/ui";

type Filter = "all" | "active" | "redeemed" | "expired" | "cancelled";
const FILTERS: Filter[] = ["all", "active", "redeemed", "expired", "cancelled"];
const STATUS_COLOR: Record<string, string> = { active: "#10B981", redeemed: "#C9A96E", expired: "#6B7280", cancelled: "#D4788A" };

export default function RewardsList() {
  const [rows, setRows] = useState<IssuedReward[] | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [cancelFor, setCancelFor] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchIssued()
      .then(list => { if (!cancelled) setRows(list); })
      .catch(err => { if (!cancelled) setError(adminError(err)); });
    return () => { cancelled = true; };
  }, [reload]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter(r => (filter === "all" || displayStatus(r) === filter) &&
      (!q || r.code.toLowerCase().includes(q) || (r.customer_name ?? "").toLowerCase().includes(q)));
  }, [rows, filter, search]);

  const doCancel = async (r: IssuedReward) => {
    setBusy(true); setCancelError("");
    try { await cancelReward(r.code, reason); setCancelFor(null); setReload(x => x + 1); }
    catch (err) { setCancelError(adminError(err)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map(f => (
            <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
              className="px-3.5 min-h-[38px] text-[11px] tracking-[0.12em] uppercase border"
              style={{ ...sans, cursor: "pointer", background: filter === f ? "rgba(181,72,90,0.15)" : "none",
                color: filter === f ? C.ivory : C.muted, borderColor: filter === f ? C.rose : "rgba(255,255,255,0.12)" }}>
              {f}
            </button>
          ))}
        </div>
        <input className={`${inputClass} sm:max-w-[220px]`} style={sans} value={search} placeholder="Code or name"
          aria-label="Search rewards" onChange={e => setSearch(e.target.value)} />
      </div>

      {error && <ErrorText>{error}</ErrorText>}
      {rows === null && !error && <p className="text-[13px]" style={{ ...sans, color: C.faint }}>Loading rewards…</p>}
      {rows && shown.length === 0 && <p className="text-[13px]" style={{ ...sans, color: C.muted }}>No rewards here.</p>}

      <ul className="flex flex-col gap-2">
        {shown.map(r => {
          const status = displayStatus(r);
          return (
            <li key={r.id} className="border border-white/8 p-4" style={{ backgroundColor: C.card }}>
              <div className="flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-[14px]" style={{ ...sans, color: C.ivory }}>{r.offer?.name}</p>
                  <p className="text-[12px] mt-0.5" style={{ ...sans, color: C.muted }}>
                    <span className="font-mono">{r.code}</span> · {r.customer_name ?? "Walk-in"} · given {formatDateIST(r.issued_at)}
                  </p>
                  <p className="text-[11px] mt-1" style={{ ...sans, color: C.faint }}>
                    {status === "redeemed" && r.redeemed_at ? `Used ${formatDateIST(r.redeemed_at)} · ${formatRupees(r.discount_amount ?? 0)} off`
                      : status === "cancelled" ? `Cancelled: ${r.cancel_reason ?? ""}`
                      : status === "expired" ? `Expired ${formatDateIST(new Date(new Date(r.expires_at).getTime() - 1000).toISOString())}`
                      : `Valid till ${formatDateIST(new Date(new Date(r.expires_at).getTime() - 1000).toISOString())}${r.scratched_at ? "" : " · not scratched yet"}`}
                  </p>
                </div>
                <span className="shrink-0 px-2 py-1 text-[9px] tracking-[0.15em] uppercase"
                  style={{ ...sans, color: STATUS_COLOR[status], backgroundColor: `${STATUS_COLOR[status]}1f` }}>{status}</span>
              </div>

              {status === "active" && (cancelFor === r.id ? (
                <div className="mt-3">
                  <input className={inputClass} style={sans} value={reason} maxLength={200} aria-label="Reason for cancelling"
                    placeholder="Reason, e.g. given by mistake" onChange={e => { setReason(e.target.value); setCancelError(""); }} />
                  {cancelError && <ErrorText>{cancelError}</ErrorText>}
                  <div className="flex gap-2 mt-2">
                    <button onClick={() => doCancel(r)} disabled={busy} className={primaryButton}
                      style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
                      {busy ? "Cancelling..." : "Cancel Reward"}
                    </button>
                    <button onClick={() => setCancelFor(null)} className={ghostButton}
                      style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>Back</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => { setCancelFor(r.id); setReason(""); setCancelError(""); }}
                  className="mt-2 text-[12px] underline underline-offset-4"
                  style={{ ...sans, color: C.faint, background: "none", border: "none", cursor: "pointer" }}>
                  Cancel this reward
                </button>
              ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
