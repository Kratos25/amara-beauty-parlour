"use client";

import AdminLayout, { useAdminProfile } from "@/components/admin/AdminLayout";

// Phase 1a placeholder. Counter billing (customer search, bill items,
// cash/UPI, feedback QR) is built in Phase 1c.
function CounterHome() {
  const profile = useAdminProfile();
  const firstName = profile?.display_name.split(" ")[0] ?? "";

  return (
    <div className="max-w-md mx-auto pt-4">
      <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "10px", letterSpacing: "0.3em", textTransform: "uppercase", color: "#C9A96E" }}>
        Counter
      </p>
      <div className="w-12 h-px mt-3 mb-4" style={{ background: "linear-gradient(90deg, #C9A96E, transparent)" }} />
      <h1 style={{ fontFamily: "var(--font-cormorant)", fontSize: "2.2rem", color: "#FDFAF5", fontWeight: 300, lineHeight: 1.15 }}>
        Hello, <em style={{ color: "#D4788A" }}>{firstName}</em>
      </h1>

      <div className="border border-white/8 p-6 mt-8" style={{ backgroundColor: "#1C1C1E" }}>
        <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.95rem", color: "#FDFAF5" }}>
          Your login is working.
        </p>
        <p className="mt-2 text-sm leading-relaxed" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.5)" }}>
          Billing will appear here soon: find a customer, add services and products, take cash or UPI, and show the feedback QR.
        </p>
      </div>

      <p className="mt-6 text-[11px]" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.3)" }}>
        Signed in as {profile?.role === "owner" ? "Owner" : `@${profile?.username}`}
      </p>
    </div>
  );
}

export default function CounterPage() {
  return (
    <AdminLayout>
      <CounterHome />
    </AdminLayout>
  );
}
