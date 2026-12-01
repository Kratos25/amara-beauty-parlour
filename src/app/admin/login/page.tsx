"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { adminLogin, adminLogout, takeLoginNotice } from "@/lib/auth";
import { homePageFor, type StaffRole } from "@/lib/staff";

export default function AdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Show a one-time message left by the admin panel (e.g. "access removed").
  // Read after mount (not during render) so server and browser HTML match.
  useEffect(() => {
    const timer = setTimeout(() => {
      const notice = takeLoginNotice();
      if (notice) setError(notice);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) { setError("Please enter your username or email, and password."); return; }
    setLoading(true); setError("");
    try {
      const user = await adminLogin(email, password);
      const { data: profile } = await supabase
        .from("staff_profiles")
        .select("role, active")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!profile || !profile.active) {
        await adminLogout();
        setError("This account doesn't have access to the admin panel. Please contact the owner.");
        return;
      }
      router.push(homePageFor(profile.role as StaffRole));
    } catch (err) {
      const message = (err as { message?: string })?.message?.toLowerCase() ?? "";
      setError(message.includes("banned")
        ? "This account has been disabled. Please contact the owner."
        : "Incorrect username, email or password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: "#111111" }}>
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <p style={{ fontFamily: "var(--font-cormorant)", fontSize: "2.5rem", color: "#FDFAF5", fontWeight: 500, lineHeight: 1, marginBottom: "4px" }}>Amara</p>
          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.28em", textTransform: "uppercase", color: "#C9A96E" }}>Salon Panel</p>
          <div className="w-12 h-px mx-auto mt-4" style={{ background: "linear-gradient(90deg, transparent, #C9A96E, transparent)" }} />
        </div>

        <div className="border border-white/10 p-8" style={{ backgroundColor: "#1C1C1E" }}>
          <p style={{ fontFamily: "var(--font-dm-sans)", fontSize: "10px", letterSpacing: "0.25em", textTransform: "uppercase", color: "rgba(255,255,255,0.4)", marginBottom: "1.5rem" }}>Sign in to continue</p>
          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label style={{ fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,255,255,0.4)" }}>Username or Email</label>
              <input type="text" value={email} onChange={e => { setEmail(e.target.value); setError(""); }}
                placeholder="e.g. priya"
                autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                className="bg-transparent border border-white/15 text-ivory placeholder:text-white/20 px-4 py-3 text-sm outline-none focus:border-rose transition-colors duration-200"
                style={{ fontFamily: "var(--font-dm-sans)" }} />
            </div>
            <div className="flex flex-col gap-2">
              <label style={{ fontFamily: "var(--font-dm-sans)", fontSize: "9px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(255,255,255,0.4)" }}>Password</label>
              <input type="password" value={password} onChange={e => { setPassword(e.target.value); setError(""); }}
                autoComplete="current-password"
                placeholder="••••••••"
                className="bg-transparent border border-white/15 text-ivory placeholder:text-white/20 px-4 py-3 text-sm outline-none focus:border-rose transition-colors duration-200"
                style={{ fontFamily: "var(--font-dm-sans)" }} />
            </div>
            {error && <p className="text-rose text-[11px]" style={{ fontFamily: "var(--font-dm-sans)" }}>⚠ {error}</p>}
            <button type="submit" disabled={loading}
              className="w-full bg-rose text-ivory py-3.5 text-[11px] tracking-[0.25em] uppercase hover:bg-rose-light transition-colors duration-200 mt-2 disabled:opacity-60"
              style={{ fontFamily: "var(--font-dm-sans)", border: "none", cursor: "pointer" }}>
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
        <p className="text-center text-white/20 text-[10px] mt-6" style={{ fontFamily: "var(--font-dm-sans)" }}>
          Amara Beauty Parlour © {new Date().getFullYear()}
        </p>
      </div>
    </div>
  );
}