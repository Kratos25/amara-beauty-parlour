import { LANGS, type Lang } from "@/lib/rewardsI18n";

// Public website palette (light). Gold text uses a darker shade for contrast.
export const R = {
  ivory: "#FDFAF5",
  champagne: "#F5ECD7",
  rose: "#B5485A",
  roseSoft: "rgba(181,72,90,0.08)",
  gold: "#C9A96E",
  goldText: "#866A33",
  ink: "#1C1C1E",
  muted: "rgba(28,28,30,0.62)",
  faint: "rgba(28,28,30,0.45)",
  line: "rgba(28,28,30,0.12)",
  white: "#FFFFFF",
  green: "#2F7D5B",
};

// Latin fonts first; Devanagari falls through to Noto Sans Devanagari.
export const serifFont = { fontFamily: "var(--font-cormorant), var(--font-deva), Georgia, serif" } as const;
export const sansFont = { fontFamily: "var(--font-dm-sans), var(--font-deva), system-ui, sans-serif" } as const;

export const eyebrow = {
  ...sansFont, fontSize: "11px", letterSpacing: "0.22em", textTransform: "uppercase" as const, color: R.goldText,
};

// Small labels: wide spacing + capitals suit English, but pull Devanagari
// letters apart, so Hindi/Marathi get normal spacing.
export const labelFor = (lang: Lang, color: string = R.goldText) =>
  lang === "en"
    ? { ...eyebrow, color }
    : { ...sansFont, fontSize: "13px", letterSpacing: "normal", textTransform: "none" as const, color };

export const card = "bg-white border rounded-2xl p-5 sm:p-6";

export const primaryBtn =
  "w-full min-h-[52px] rounded-full text-[15px] font-medium tracking-wide transition-opacity disabled:opacity-50 disabled:cursor-not-allowed";

export const secondaryBtn =
  "w-full min-h-[48px] rounded-full text-[14px] border transition-colors";

export function LanguageSwitch({ lang, onChange }: { lang: Lang; onChange: (l: Lang) => void }) {
  return (
    <div role="radiogroup" aria-label="Language / भाषा" className="flex rounded-full border p-0.5" style={{ borderColor: R.line, backgroundColor: R.white }}>
      {LANGS.map(l => {
        const active = l.code === lang;
        return (
          <button key={l.code} role="radio" aria-checked={active} onClick={() => onChange(l.code)} lang={l.code}
            className="px-3 min-h-[34px] rounded-full text-[13px] transition-colors"
            style={{ ...sansFont, backgroundColor: active ? R.ink : "transparent", color: active ? R.ivory : R.muted, cursor: "pointer", border: "none" }}>
            {l.label}
          </button>
        );
      })}
    </div>
  );
}

export function Brand() {
  return (
    <div className="flex items-baseline gap-2">
      <span style={{ ...serifFont, fontSize: "1.7rem", color: R.ink, lineHeight: 1 }}>Amara</span>
      <span className="hidden min-[380px]:inline" style={{ ...sansFont, fontSize: "9px", letterSpacing: "0.28em", textTransform: "uppercase", color: R.goldText }}>
        Beauty Parlour
      </span>
    </div>
  );
}
