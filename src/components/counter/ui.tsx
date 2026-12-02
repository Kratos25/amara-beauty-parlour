// Shared look for the Counter screens (matches the admin panel).

export const C = {
  card: "#1C1C1E",
  rose: "#B5485A",
  roseLight: "#D4788A",
  gold: "#C9A96E",
  ivory: "#FDFAF5",
  green: "#10B981",
  text: "rgba(255,255,255,0.75)",
  muted: "rgba(255,255,255,0.45)",
  faint: "rgba(255,255,255,0.28)",
  line: "rgba(255,255,255,0.08)",
};

export const sans = { fontFamily: "var(--font-dm-sans)" } as const;
export const serif = { fontFamily: "var(--font-cormorant)" } as const;

export const labelStyle = {
  ...sans, fontSize: "10px", letterSpacing: "0.2em",
  textTransform: "uppercase" as const, color: C.faint,
};

export const inputClass =
  "bg-transparent border border-white/15 text-ivory placeholder:text-white/25 px-4 min-h-[46px] text-[15px] outline-none focus:border-rose transition-colors w-full";

export const primaryButton =
  "min-h-[46px] px-6 text-[12px] tracking-[0.18em] uppercase disabled:opacity-50 disabled:cursor-not-allowed";

export const ghostButton =
  "min-h-[44px] px-4 text-[11px] tracking-[0.15em] uppercase border border-white/15";

export function StepHeading({ step, title, done }: { step: number; title: string; done?: boolean }) {
  return (
    <div className="flex items-center gap-3 mb-3">
      <span
        className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] shrink-0"
        style={{
          ...sans,
          backgroundColor: done ? "rgba(16,185,129,0.15)" : "rgba(181,72,90,0.18)",
          color: done ? C.green : C.roseLight,
        }}
        aria-hidden="true"
      >
        {done ? "✓" : step}
      </span>
      <h2 style={{ ...sans, fontSize: "11px", letterSpacing: "0.25em", textTransform: "uppercase", color: C.gold }}>
        {title}
      </h2>
    </div>
  );
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="text-[13px] mt-2" style={{ ...sans, color: C.roseLight }}>
      ⚠ {children}
    </p>
  );
}
