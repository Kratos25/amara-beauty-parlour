"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase, TABLES } from "@/lib/supabase";
import { adminApi } from "@/lib/adminApi";
import AdminLayout from "@/components/admin/AdminLayout";
import {
  MIN_PASSWORD_LENGTH,
  isValidUsername,
  normalizeUsername,
  type StaffProfile,
} from "@/lib/staff";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_username: "Username must be 2–30 characters: lowercase letters, numbers, dot, dash or underscore.",
  username_taken: "That username is already in use. Please choose another.",
  invalid_display_name: "Please enter the beautician's name.",
  invalid_password: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
  owner_only: "Only the owner can manage staff.",
  not_signed_in: "Your session has expired. Please sign in again.",
  cannot_change_owner: "The owner account can't be changed here.",
  not_found: "That staff member no longer exists. Please refresh.",
};
const friendly = (code: string) =>
  ERROR_MESSAGES[code] ?? "Something went wrong. Please try again.";

// Easy-to-read password (no 0/O, 1/l/I) generated with the browser's secure random.
const generatePassword = () => {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const values = new Uint32Array(10);
  crypto.getRandomValues(values);
  return Array.from(values, v => chars[v % chars.length]).join("");
};

const emptyForm = { displayName: "", username: "", password: "" };

// Owner sees every profile (RLS). "owner" sorts before "staff".
const loadStaff = async (): Promise<StaffProfile[]> => {
  const { data } = await supabase
    .from(TABLES.staffProfiles)
    .select("user_id, username, display_name, role, active, created_at")
    .order("role", { ascending: true })
    .order("created_at", { ascending: true });
  return (data as StaffProfile[]) || [];
};

const labelStyle = {
  fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.2em",
  textTransform: "uppercase" as const, color: "rgba(255,255,255,0.3)",
};
const inputClass =
  "bg-transparent border border-white/15 text-ivory placeholder:text-white/20 px-4 py-2.5 text-sm outline-none focus:border-rose transition-colors w-full";

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  const fetchStaff = useCallback(async () => {
    const list = await loadStaff();
    setStaff(list);
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadStaff().then(list => {
      if (cancelled) return;
      setStaff(list);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  const openForm = () => {
    setForm({ ...emptyForm, password: generatePassword() });
    setFormError(""); setNotice(""); setShowForm(true);
  };

  const handleCreate = async () => {
    const username = normalizeUsername(form.username);
    if (!form.displayName.trim()) { setFormError(friendly("invalid_display_name")); return; }
    if (!isValidUsername(username)) { setFormError(friendly("invalid_username")); return; }
    if (form.password.length < MIN_PASSWORD_LENGTH) { setFormError(friendly("invalid_password")); return; }

    setSaving(true); setFormError("");
    try {
      await adminApi("/api/admin/staff", "POST", {
        displayName: form.displayName.trim(),
        username,
        password: form.password,
      });
      setNotice(`Login created. Share these with ${form.displayName.trim()} in person: username “${username}”, password “${form.password}”. This password won't be shown again.`);
      setShowForm(false);
      setForm(emptyForm);
      fetchStaff();
    } catch (err) {
      setFormError(friendly((err as Error).message));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (member: StaffProfile, action: "activate" | "deactivate") => {
    if (action === "deactivate" &&
        !confirm(`Disable ${member.display_name}'s login? She will be signed out and can't log in until you enable it again.`)) return;
    setBusyId(member.user_id); setRowError(null); setNotice("");
    try {
      await adminApi("/api/admin/staff", "PATCH", { userId: member.user_id, action });
      setStaff(prev => prev.map(s => s.user_id === member.user_id ? { ...s, active: action === "activate" } : s));
    } catch (err) {
      setRowError({ id: member.user_id, message: friendly((err as Error).message) });
    } finally {
      setBusyId(null);
    }
  };

  const handleReset = async (member: StaffProfile) => {
    if (resetPassword.length < MIN_PASSWORD_LENGTH) {
      setRowError({ id: member.user_id, message: friendly("invalid_password") }); return;
    }
    setBusyId(member.user_id); setRowError(null); setNotice("");
    try {
      await adminApi("/api/admin/staff", "PATCH", {
        userId: member.user_id, action: "reset_password", password: resetPassword,
      });
      setNotice(`New password for ${member.display_name}: “${resetPassword}”. Share it in person; it won't be shown again.`);
      setResetFor(null); setResetPassword("");
    } catch (err) {
      setRowError({ id: member.user_id, message: friendly((err as Error).message) });
    } finally {
      setBusyId(null);
    }
  };

  const activeStaff = staff.filter(s => s.role === "staff" && s.active).length;

  return (
    <AdminLayout>
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 style={{ fontFamily: "var(--font-cormorant)", fontSize: "2rem", color: "#FDFAF5", fontWeight: 300 }}>Staff</h1>
            <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "0.8rem", color: "rgba(255,255,255,0.35)", marginTop: "2px" }}>
              {activeStaff} active beautician{activeStaff === 1 ? "" : "s"}
            </p>
          </div>
          {!showForm && (
            <button onClick={openForm} className="px-5 py-2.5 text-[11px] tracking-[0.2em] uppercase shrink-0"
              style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: "#B5485A", color: "#FDFAF5", border: "none", cursor: "pointer" }}>
              + Add Beautician
            </button>
          )}
        </div>

        {notice && (
          <div className="border p-4 mb-6 flex gap-3 items-start" style={{ borderColor: "rgba(201,169,110,0.4)", backgroundColor: "rgba(201,169,110,0.08)" }}>
            <p className="flex-1 text-sm leading-relaxed" style={{ fontFamily: "var(--font-dm-sans)", color: "#F5ECD7" }}>{notice}</p>
            <button onClick={() => setNotice("")} aria-label="Dismiss"
              style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", cursor: "pointer" }}>✕</button>
          </div>
        )}

        {showForm && (
          <div className="border border-white/8 p-6 mb-6" style={{ backgroundColor: "#1C1C1E" }}>
            <p style={{ ...labelStyle, fontSize: "10px", letterSpacing: "0.25em", color: "rgba(255,255,255,0.4)", marginBottom: "1.5rem" }}>
              New Beautician Login
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="staff-name" style={labelStyle}>Name *</label>
                <input id="staff-name" className={inputClass} style={{ fontFamily: "var(--font-dm-sans)" }}
                  placeholder="e.g. Priya" value={form.displayName}
                  onChange={e => { setForm(f => ({ ...f, displayName: e.target.value })); setFormError(""); }} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="staff-username" style={labelStyle}>Username *</label>
                <input id="staff-username" className={inputClass} style={{ fontFamily: "var(--font-dm-sans)" }}
                  placeholder="e.g. priya" value={form.username}
                  autoCapitalize="none" autoCorrect="off" spellCheck={false}
                  onChange={e => { setForm(f => ({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, "") })); setFormError(""); }} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5 mb-2">
              <label htmlFor="staff-password" style={labelStyle}>Password *</label>
              <div className="flex gap-2">
                <input id="staff-password" className={inputClass} style={{ fontFamily: "var(--font-dm-sans)", letterSpacing: "0.05em" }}
                  value={form.password}
                  onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setFormError(""); }} />
                <button type="button" onClick={() => setForm(f => ({ ...f, password: generatePassword() }))}
                  className="px-4 text-[10px] tracking-[0.15em] uppercase border border-white/15 shrink-0"
                  style={{ fontFamily: "var(--font-dm-sans)", color: "#C9A96E", background: "none", cursor: "pointer" }}>
                  New
                </button>
              </div>
            </div>
            <p className="text-[11px] mb-5" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.35)" }}>
              She&apos;ll sign in at /admin/login with this username and password, and will only see the Counter.
            </p>
            {formError && <p className="text-rose text-[12px] mb-4" style={{ fontFamily: "var(--font-dm-sans)" }}>⚠ {formError}</p>}
            <div className="flex gap-3">
              <button onClick={handleCreate} disabled={saving} className="px-6 py-2.5 text-[11px] tracking-[0.2em] uppercase disabled:opacity-60"
                style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: "#B5485A", color: "#FDFAF5", border: "none", cursor: "pointer" }}>
                {saving ? "Creating..." : "Create Login"}
              </button>
              <button onClick={() => { setShowForm(false); setFormError(""); }} className="px-6 py-2.5 text-[11px] tracking-[0.2em] uppercase border border-white/15"
                style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.5)", background: "none", cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <p style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.35)", fontSize: "0.85rem" }}>Loading staff…</p>
        ) : (
          <div className="flex flex-col gap-3">
            {staff.map(member => {
              const isOwnerRow = member.role === "owner";
              const busy = busyId === member.user_id;
              return (
                <div key={member.user_id} className="border border-white/8 p-4 sm:p-5" style={{ backgroundColor: "#1C1C1E", opacity: member.active ? 1 : 0.6 }}>
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: isOwnerRow ? "rgba(201,169,110,0.15)" : "rgba(181,72,90,0.15)", color: isOwnerRow ? "#C9A96E" : "#D4788A", fontFamily: "var(--font-cormorant)", fontSize: "1.2rem" }}>
                      {member.display_name.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="truncate" style={{ fontFamily: "var(--font-dm-sans)", color: "#FDFAF5", fontSize: "0.95rem" }}>{member.display_name}</p>
                      <p className="truncate" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.4)", fontSize: "0.75rem" }}>
                        {isOwnerRow ? "Owner · signs in with email" : `@${member.username}`}
                      </p>
                    </div>
                    <span className="text-[9px] tracking-[0.2em] uppercase px-2.5 py-1 shrink-0"
                      style={{
                        fontFamily: "var(--font-dm-sans)",
                        color: isOwnerRow ? "#C9A96E" : member.active ? "#10B981" : "rgba(255,255,255,0.4)",
                        border: `1px solid ${isOwnerRow ? "rgba(201,169,110,0.35)" : member.active ? "rgba(16,185,129,0.35)" : "rgba(255,255,255,0.15)"}`,
                      }}>
                      {isOwnerRow ? "Owner" : member.active ? "Active" : "Disabled"}
                    </span>
                  </div>

                  {!isOwnerRow && (
                    <div className="mt-4 pt-4 border-t border-white/5">
                      {resetFor === member.user_id ? (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input className={inputClass} style={{ fontFamily: "var(--font-dm-sans)" }} aria-label="New password"
                            value={resetPassword} onChange={e => { setResetPassword(e.target.value); setRowError(null); }} />
                          <div className="flex gap-2 shrink-0">
                            <button onClick={() => setResetPassword(generatePassword())} className="px-3 py-2 text-[10px] tracking-[0.15em] uppercase border border-white/15"
                              style={{ fontFamily: "var(--font-dm-sans)", color: "#C9A96E", background: "none", cursor: "pointer" }}>New</button>
                            <button onClick={() => handleReset(member)} disabled={busy} className="px-4 py-2 text-[10px] tracking-[0.15em] uppercase disabled:opacity-60"
                              style={{ fontFamily: "var(--font-dm-sans)", backgroundColor: "#B5485A", color: "#FDFAF5", border: "none", cursor: "pointer" }}>
                              {busy ? "Saving..." : "Save"}
                            </button>
                            <button onClick={() => { setResetFor(null); setRowError(null); }} className="px-3 py-2 text-[10px] tracking-[0.15em] uppercase border border-white/15"
                              style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.5)", background: "none", cursor: "pointer" }}>Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => { setResetFor(member.user_id); setResetPassword(generatePassword()); setRowError(null); }}
                            disabled={busy || !member.active}
                            className="px-4 py-2 text-[10px] tracking-[0.15em] uppercase border border-white/15 disabled:opacity-40"
                            style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.7)", background: "none", cursor: "pointer" }}>
                            Reset Password
                          </button>
                          <button onClick={() => runAction(member, member.active ? "deactivate" : "activate")} disabled={busy}
                            className="px-4 py-2 text-[10px] tracking-[0.15em] uppercase border disabled:opacity-40"
                            style={{ fontFamily: "var(--font-dm-sans)", background: "none", cursor: "pointer",
                              color: member.active ? "#D4788A" : "#10B981",
                              borderColor: member.active ? "rgba(181,72,90,0.4)" : "rgba(16,185,129,0.4)" }}>
                            {busy ? "Please wait..." : member.active ? "Disable Login" : "Enable Login"}
                          </button>
                        </div>
                      )}
                      {rowError?.id === member.user_id && (
                        <p className="text-rose text-[12px] mt-2" style={{ fontFamily: "var(--font-dm-sans)" }}>⚠ {rowError.message}</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {staff.filter(s => s.role === "staff").length === 0 && !showForm && (
              <div className="border border-dashed border-white/10 p-8 text-center">
                <p style={{ fontFamily: "var(--font-cormorant)", fontSize: "1.4rem", color: "#FDFAF5", fontWeight: 300 }}>No beauticians yet</p>
                <p className="mt-1 text-[12px]" style={{ fontFamily: "var(--font-dm-sans)", color: "rgba(255,255,255,0.4)" }}>
                  Add a login so your team can use the Counter on their phones.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
