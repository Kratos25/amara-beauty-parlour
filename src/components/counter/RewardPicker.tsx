"use client";

import { useEffect, useState } from "react";
import { formatRupees } from "@/lib/catalog";
import {
  billingErrorMessage,
  checkRewardCode,
  fetchCustomerRewards,
  formatDateIST,
  fromPaise,
  rewardSummary,
  type CounterReward,
  type DiscountResult,
} from "@/lib/billing";
import { C, ErrorText, ghostButton, inputClass, sans } from "./ui";

interface Props {
  customerRef: string | null;     // null for walk-in / none
  applied: CounterReward | null;
  discount: DiscountResult | null; // for the applied reward
  onApply: (reward: CounterReward | null) => void;
}

const REASONS: Record<string, string> = {
  prices: "Enter all prices to see the discount.",
  reward_min_bill: "Bill is below this reward's minimum.",
  reward_item_missing: "Add the free item to the bill.",
  reward_needs_service: "Needs another service from its category.",
  reward_used: "Already used.",
  reward_expired: "Expired.",
  reward_cancelled: "Cancelled by the owner.",
};

export default function RewardPicker({ customerRef, applied, discount, onApply }: Props) {
  const [loaded, setLoaded] = useState<{ ref: string; rewards: CounterReward[] } | null>(null);
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    if (!customerRef) return;
    let cancelled = false;
    fetchCustomerRewards(customerRef)
      .then(list => { if (!cancelled) setLoaded({ ref: customerRef, rewards: list }); })
      .catch(() => { if (!cancelled) setLoaded({ ref: customerRef, rewards: [] }); });
    return () => { cancelled = true; };
  }, [customerRef]);

  const rewards = customerRef && loaded?.ref === customerRef ? loaded.rewards : [];

  const check = async () => {
    if (!code.trim()) return;
    setChecking(true); setCodeError("");
    try {
      const reward = await checkRewardCode(code);
      if (reward.status !== "active") setCodeError(REASONS[`reward_${reward.status === "redeemed" ? "used" : reward.status}`]);
      else { onApply(reward); setCode(""); setShowCode(false); }
    } catch (err) {
      setCodeError(billingErrorMessage(err));
    } finally {
      setChecking(false);
    }
  };

  if (applied) {
    return (
      <div className="border p-4" style={{ backgroundColor: C.card, borderColor: discount?.ok ? "rgba(16,185,129,0.35)" : "rgba(181,72,90,0.5)" }}>
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className="text-lg leading-none mt-0.5">🎁</span>
          <div className="flex-1 min-w-0">
            <p style={{ ...sans, color: C.ivory, fontSize: "0.92rem" }}>{applied.name}</p>
            <p className="font-mono text-[12px] mt-0.5" style={{ color: C.muted }}>{applied.code}</p>
            <p className="text-[13px] mt-1" style={{ ...sans, color: discount?.ok ? C.green : C.roseLight }}>
              {discount?.ok ? `− ${formatRupees(fromPaise(discount.paise))}` : `⚠ ${REASONS[discount?.reason ?? "prices"] ?? ""}`}
            </p>
          </div>
          <button onClick={() => onApply(null)} className={`${ghostButton} shrink-0`}
            style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>Remove</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {rewards.map(r => (
        <div key={r.code} className="border p-3 flex items-center gap-3" style={{ backgroundColor: C.card, borderColor: "rgba(201,169,110,0.35)" }}>
          <span aria-hidden="true">🎁</span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px]" style={{ ...sans, color: C.ivory }}>{rewardSummary(r)}</p>
            <p className="text-[11px] mt-0.5" style={{ ...sans, color: C.faint }}>
              <span className="font-mono">{r.code}</span> · till {formatDateIST(new Date(new Date(r.expires_at).getTime() - 1000).toISOString())}
            </p>
          </div>
          <button onClick={() => onApply(r)} className={`${ghostButton} shrink-0`}
            style={{ ...sans, color: C.gold, borderColor: "rgba(201,169,110,0.45)", background: "none", cursor: "pointer" }}>Apply</button>
        </div>
      ))}

      {showCode ? (
        <div>
          <div className="flex gap-2">
            <input className={`${inputClass} font-mono uppercase`} value={code} autoComplete="off" autoCapitalize="characters"
              aria-label="Reward code" placeholder="AM-XXXXXX" maxLength={12}
              onChange={e => { setCode(e.target.value); setCodeError(""); }}
              onKeyDown={e => { if (e.key === "Enter") check(); }} />
            <button onClick={check} disabled={checking || !code.trim()} className={`${ghostButton} shrink-0 disabled:opacity-40`}
              style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>
              {checking ? "…" : "Check"}
            </button>
          </div>
          {codeError && <ErrorText>{codeError}</ErrorText>}
        </div>
      ) : (
        <button onClick={() => setShowCode(true)} className="self-start text-[13px] underline underline-offset-4 min-h-[36px]"
          style={{ ...sans, color: C.muted, background: "none", border: "none", cursor: "pointer" }}>
          Have a reward code?
        </button>
      )}
    </div>
  );
}
