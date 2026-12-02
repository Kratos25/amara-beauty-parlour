"use client";

import { useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import Overview from "@/components/rewardsAdmin/Overview";
import OffersEditor from "@/components/rewardsAdmin/OffersEditor";
import FeedbackList from "@/components/rewardsAdmin/FeedbackList";
import RewardsList from "@/components/rewardsAdmin/RewardsList";
import SettingsForm from "@/components/rewardsAdmin/SettingsForm";
import { C, sans, serif } from "@/components/counter/ui";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "offers", label: "Prizes" },
  { id: "feedback", label: "Feedback" },
  { id: "rewards", label: "Rewards" },
  { id: "settings", label: "Settings" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function RewardsAdminPage() {
  const [tab, setTab] = useState<Tab>("overview");

  return (
    <AdminLayout>
      <div className="max-w-4xl mx-auto">
        <div className="mb-5">
          <h1 style={{ ...serif, fontSize: "2rem", color: C.ivory, fontWeight: 300 }}>Feedback &amp; Rewards</h1>
          <p style={{ ...sans, fontSize: "0.8rem", color: "rgba(255,255,255,0.35)", marginTop: "2px" }}>
            Scratch &amp; Win after every bill. Rewards never depend on Google reviews.
          </p>
        </div>

        <div className="flex border-b border-white/10 mb-6 overflow-x-auto" role="tablist">
          {TABS.map(t => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} aria-controls={`panel-${t.id}`} id={`tab-${t.id}`}
              onClick={() => setTab(t.id)}
              className="px-4 py-3 text-[11px] tracking-[0.18em] uppercase -mb-px shrink-0"
              style={{ ...sans, background: "none", cursor: "pointer", border: "none",
                borderBottom: `2px solid ${tab === t.id ? C.rose : "transparent"}`,
                color: tab === t.id ? C.ivory : "rgba(255,255,255,0.4)" }}>
              {t.label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "overview" && <Overview />}
          {tab === "offers" && <OffersEditor />}
          {tab === "feedback" && <FeedbackList />}
          {tab === "rewards" && <RewardsList />}
          {tab === "settings" && <SettingsForm />}
        </div>
      </div>
    </AdminLayout>
  );
}
