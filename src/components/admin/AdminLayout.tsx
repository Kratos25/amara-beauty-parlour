"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { adminLogout, setLoginNotice } from "@/lib/auth";
import { canAccessPage, homePageFor, type StaffProfile } from "@/lib/staff";

const navItems = [
  { label: "Dashboard",      href: "/admin/dashboard",    icon: "◈" },
  { label: "Counter",        href: "/admin/counter",      icon: "₹" },
  { label: "Bills",          href: "/admin/bills",        icon: "▤" },
  { label: "Rewards",        href: "/admin/rewards",      icon: "✧" },
  { label: "Bookings",       href: "/admin/bookings",     icon: "◆" },
  { label: "Customers",      href: "/admin/customers",    icon: "✦" },
  { label: "Catalogue",      href: "/admin/catalog",      icon: "☰" },
  { label: "Gallery",        href: "/admin/gallery",      icon: "❋" },
  { label: "Testimonials",   href: "/admin/testimonials", icon: "◇" },
  { label: "Before & After", href: "/admin/before-after", icon: "◉" },
  { label: "Staff",          href: "/admin/staff",        icon: "◎" },
];

// The signed-in person's profile, available to every admin page.
const AdminProfileContext = createContext<StaffProfile | null>(null);
export const useAdminProfile = () => useContext(AdminProfileContext);

const isActivePath = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(href + "/");

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router   = useRouter();
  const pathname = usePathname();
  const [profile,     setProfile]     = useState<StaffProfile | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const checkAccess = async () => {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session) { router.replace("/admin/login"); return; }

      const { data: row, error } = await supabase
        .from("staff_profiles")
        .select("user_id, username, display_name, role, active, created_at")
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (cancelled) return;

      if (error || !row || !row.active) {
        setLoginNotice(error
          ? "We couldn't verify your access. Please sign in again."
          : "This account doesn't have access to the admin panel. Please contact the owner.");
        await adminLogout();
        router.replace("/admin/login");
        return;
      }
      setProfile(row as StaffProfile);
    };

    checkAccess();
    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      if (!session) router.replace("/admin/login");
    });
    return () => { cancelled = true; listener.subscription.unsubscribe(); };
  }, [router]);

  // Staff opening an owner-only page are sent to their home page.
  // (The database also refuses owner-only data, so this is not the only guard.)
  const allowed = profile ? canAccessPage(pathname, profile.role) : false;
  useEffect(() => {
    if (profile && !allowed) router.replace(homePageFor(profile.role));
  }, [profile, allowed, router]);

  useEffect(() => { setSidebarOpen(false); }, [pathname]);

  const handleLogout = async () => {
    await adminLogout();
    router.replace("/admin/login");
  };

  if (!profile || !allowed) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "#111111" }}>
        <div style={{ width: "32px", height: "32px", borderRadius: "50%", border: "2px solid #B5485A", borderTopColor: "transparent", animation: "spin 0.8s linear infinite" }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  const visibleNav  = navItems.filter(n => canAccessPage(n.href, profile.role));
  const currentPage = visibleNav.find(n => isActivePath(pathname, n.href))?.label ?? "Admin";
  const isOwner     = profile.role === "owner";

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#111111" }}>

      {/* ── Mobile backdrop ── */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.65)", zIndex: 40 }}
        />
      )}

      {/* ── Sidebar ── */}
      <aside style={{
        position: "fixed", top: 0, left: 0, bottom: 0, width: "260px",
        backgroundColor: "#1C1C1E",
        borderRight: "1px solid rgba(255,255,255,0.06)",
        display: "flex", flexDirection: "column",
        zIndex: 50,
        transition: "transform 0.3s ease",
        transform: sidebarOpen ? "translateX(0)" : "translateX(-100%)",
      }}
        className="admin-sidebar"
      >
        {/* Logo */}
        <div style={{ padding: "1.5rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <p style={{ fontFamily: "var(--font-cormorant)", fontSize: "1.7rem", color: "#FDFAF5", fontWeight: 500, lineHeight: 1 }}>Amara</p>
            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "8px", letterSpacing: "0.22em", textTransform: "uppercase", color: "#C9A96E", marginTop: "4px" }}>{isOwner ? "Admin Panel" : "Staff"}</p>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="sidebar-close-btn"
            style={{ background: "none", border: "none", color: "rgba(255,255,255,0.35)", fontSize: "1.1rem", cursor: "pointer", padding: "4px 8px" }}>
            ✕
          </button>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "0.75rem 0", overflowY: "auto" }}>
          {visibleNav.map(item => {
            const active = isActivePath(pathname, item.href);
            return (
              <a key={item.href} href={item.href} style={{ textDecoration: "none", display: "block" }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: "0.875rem",
                  padding: "0.875rem 1.25rem", margin: "1px 0.75rem",
                  transition: "all 0.2s ease",
                  backgroundColor: active ? "rgba(181,72,90,0.15)" : "transparent",
                  borderLeft: active ? "2px solid #B5485A" : "2px solid transparent",
                }}>
                  <span style={{ color: active ? "#B5485A" : "#6B6460", fontSize: "1rem", minWidth: "18px", textAlign: "center" }}>{item.icon}</span>
                  <span style={{ fontFamily: "var(--font-dm-sans)", fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: active ? "#FDFAF5" : "#6B6460" }}>
                    {item.label}
                  </span>
                </div>
              </a>
            );
          })}
        </nav>

        {/* Logout */}
        <div style={{ padding: "1rem 1.25rem", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "12px", color: "#FDFAF5", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {profile.display_name}
          </p>
          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: "#C9A96E", marginTop: "2px" }}>
            {isOwner ? "Owner" : "Beautician"}
          </p>
          <button onClick={handleLogout}
            style={{ display: "flex", alignItems: "center", gap: "0.875rem", width: "100%", padding: "0.75rem 0", background: "none", border: "none", cursor: "pointer" }}>
            <span style={{ color: "#6B6460", fontSize: "1rem" }}>→</span>
            <span style={{ fontFamily: "var(--font-dm-sans)", fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: "#6B6460" }}>Logout</span>
          </button>
        </div>
      </aside>

      {/* ── Content wrapper ── */}
      <div className="admin-content">

        {/* Top bar */}
        <header style={{
          position: "sticky", top: 0, zIndex: 30,
          backgroundColor: "#1C1C1E",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          display: "flex", alignItems: "center",
          padding: "0 1rem", height: "56px", gap: "1rem",
        }}>
          {/* Hamburger */}
          <button onClick={() => setSidebarOpen(true)} aria-label="Open menu"
            style={{ background: "none", border: "none", cursor: "pointer", display: "flex", flexDirection: "column", gap: "5px", padding: "6px", flexShrink: 0 }}>
            <span style={{ display: "block", width: "20px", height: "1.5px", backgroundColor: "#FDFAF5" }} />
            <span style={{ display: "block", width: "20px", height: "1.5px", backgroundColor: "#FDFAF5" }} />
            <span style={{ display: "block", width: "20px", height: "1.5px", backgroundColor: "#FDFAF5" }} />
          </button>

          {/* Page name */}
          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "11px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,255,255,0.45)", flex: 1 }}>
            {currentPage}
          </p>

          {/* Logo */}
          <p style={{ fontFamily: "var(--font-cormorant)", fontSize: "1.3rem", color: "#FDFAF5", fontWeight: 500, flexShrink: 0 }}>
            Amara
          </p>

          {/* Status */}
          <div style={{ display: "flex", alignItems: "center", gap: "5px", flexShrink: 0 }}>
            <div style={{ width: "6px", height: "6px", borderRadius: "50%", backgroundColor: "#10B981" }} />
          </div>
        </header>

        {/* Page content */}
        <main style={{ padding: "1.25rem", minWidth: 0, overflowX: "hidden" }}>
          <AdminProfileContext.Provider value={profile}>
            {children}
          </AdminProfileContext.Provider>
        </main>
      </div>

      <style>{`
        .admin-content {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
        }

        /* Desktop: sidebar always visible, content pushed right */
        @media (min-width: 1024px) {
          .admin-sidebar {
            transform: translateX(0) !important;
          }
          .sidebar-close-btn {
            display: none !important;
          }
          .admin-content {
            margin-left: 260px;
          }
        }
      `}</style>
    </div>
  );
}