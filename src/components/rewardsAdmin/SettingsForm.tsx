"use client";

import { useEffect, useState } from "react";
import { parsePrice } from "@/lib/catalog";
import { adminError, fetchSettings, saveSettings, type RewardSettings } from "@/lib/rewardsAdmin";
import { C, ErrorText, inputClass, labelStyle, primaryButton, sans } from "@/components/counter/ui";

interface Form { active: boolean; url: string; days: string; hours: string; minBill: string }

const toForm = (s: RewardSettings): Form => ({
  active: s.programme_active, url: s.google_review_url ?? "", days: String(s.reward_validity_days),
  hours: String(s.feedback_window_hours), minBill: String(s.min_bill_for_reward),
});

export default function SettingsForm() {
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchSettings()
      .then(s => { if (!cancelled) setForm(toForm(s)); })
      .catch(err => { if (!cancelled) setLoadError(adminError(err)); });
    return () => { cancelled = true; };
  }, []);

  if (loadError) return <ErrorText>{loadError}</ErrorText>;
  if (!form) return <p className="text-[13px]" style={{ ...sans, color: C.faint }}>Loading settings…</p>;

  const set = (patch: Partial<Form>) => { setForm(f => f && ({ ...f, ...patch })); setError(""); setSavedAt(false); };

  const save = async () => {
    const days = Number(form.days), hours = Number(form.hours), minBill = parsePrice(form.minBill);
    const url = form.url.trim();
    if (url && !/^https:\/\/\S+$/.test(url)) { setError("The Google link must start with https://"); return; }
    if (!Number.isInteger(days) || days < 1 || days > 365) { setError("Reward validity must be 1–365 days."); return; }
    if (!Number.isInteger(hours) || hours < 1 || hours > 720) { setError("QR validity must be 1–720 hours."); return; }
    if (minBill === undefined || minBill === null) { setError("Minimum bill must be a number (0 for none)."); return; }
    setSaving(true); setError("");
    try {
      await saveSettings({
        programme_active: form.active, google_review_url: url || null,
        reward_validity_days: days, feedback_window_hours: hours, min_bill_for_reward: minBill,
      });
      setSavedAt(true);
    } catch (err) {
      setError(adminError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-xl flex flex-col gap-5">
      <label className="border border-white/8 p-4 flex items-start gap-3 cursor-pointer" style={{ backgroundColor: C.card }}>
        <input type="checkbox" checked={form.active} onChange={e => set({ active: e.target.checked })} className="mt-0.5 w-5 h-5 accent-[#B5485A]" />
        <span>
          <span className="block text-[14px]" style={{ ...sans, color: C.ivory }}>Scratch &amp; Win is on</span>
          <span className="block text-[12px] mt-1" style={{ ...sans, color: C.muted }}>
            When off, customers can still give feedback but don&apos;t get a reward. Rewards already given still work.
          </span>
        </span>
      </label>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="set-url" style={labelStyle}>Google review link</label>
        <input id="set-url" className={inputClass} style={sans} value={form.url} placeholder="https://g.page/r/…/review"
          inputMode="url" autoCapitalize="none" onChange={e => set({ url: e.target.value })} />
        <p className="text-[12px]" style={{ ...sans, color: C.faint }}>
          Google Business Profile → “Ask for reviews” → copy link. Leave empty to hide the Google step.
          It&apos;s shown after the reward, to every customer, and is always optional.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="set-days" style={labelStyle}>Reward valid (days)</label>
          <input id="set-days" inputMode="numeric" className={inputClass} style={sans} value={form.days} onChange={e => set({ days: e.target.value.replace(/\D/g, "") })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="set-hours" style={labelStyle}>QR valid (hours)</label>
          <input id="set-hours" inputMode="numeric" className={inputClass} style={sans} value={form.hours} onChange={e => set({ hours: e.target.value.replace(/\D/g, "") })} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="set-min" style={labelStyle}>Min bill for QR ₹</label>
          <input id="set-min" inputMode="decimal" className={inputClass} style={sans} value={form.minBill} onChange={e => set({ minBill: e.target.value })} />
        </div>
      </div>
      <p className="text-[12px] -mt-2" style={{ ...sans, color: C.faint }}>
        Bills below the minimum don&apos;t get a feedback QR, so free or tiny bills can&apos;t be used to collect rewards.
      </p>

      {error && <ErrorText>{error}</ErrorText>}
      <div className="flex items-center gap-4">
        <button onClick={save} disabled={saving} className={primaryButton}
          style={{ ...sans, backgroundColor: C.rose, color: C.ivory, border: "none", cursor: "pointer" }}>
          {saving ? "Saving..." : "Save Settings"}
        </button>
        {savedAt && <span role="status" className="text-[13px]" style={{ ...sans, color: C.green }}>✓ Saved</span>}
      </div>
    </div>
  );
}
