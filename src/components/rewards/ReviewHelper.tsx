"use client";

import { useRef, useState } from "react";
import { T, type Lang, type LikedKey } from "@/lib/rewardsI18n";
import { buildReviewDraft, recordGoogleClick } from "@/lib/rewards";
import { card, eyebrow, R, sansFont, secondaryBtn, serifFont } from "./theme";

interface Props {
  token: string;
  lang: Lang;
  googleUrl: string;
  services: string[];
  liked: LikedKey[];
  comment: string | null;
  hasReward: boolean;
}

// Optional and shown to everyone, whatever their rating. The reward is
// already saved before this appears and never depends on it.
export default function ReviewHelper({ token, lang, googleUrl, services, liked, comment, hasReward }: Props) {
  const t = T[lang];
  const [draft, setDraft] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const startDraft = () => {
    setDraft(buildReviewDraft(lang, services, liked, comment));
    setCopyFailed(false);
  };

  // Runs inside the tap on the Google link: copy starts synchronously in
  // the gesture, and the link itself opens Google (no pop-up blocking).
  const onOpenGoogle = (withCopy: boolean) => {
    recordGoogleClick(token);
    if (!withCopy || !draft?.trim()) return;
    navigator.clipboard?.writeText(draft).catch(() => {
      setCopyFailed(true);
      textRef.current?.select();
    });
  };

  const linkProps = { href: googleUrl, target: "_blank", rel: "noopener noreferrer" } as const;

  return (
    <section className={card} style={{ borderColor: R.line }} aria-labelledby="review-title">
      <p style={eyebrow}>Google</p>
      <h2 id="review-title" className="mt-1" style={{ ...serifFont, fontSize: "1.6rem", lineHeight: 1.2, color: R.ink, fontWeight: 400 }}>
        {t.reviewTitle}
      </h2>
      <p className="mt-2 text-[14px] leading-relaxed" style={{ ...sansFont, color: R.muted }}>
        {hasReward ? t.reviewBodyReward : t.reviewBodyPlain}
      </p>

      {draft === null ? (
        <div className="mt-5 flex flex-col gap-2">
          <button onClick={startDraft} className={secondaryBtn}
            style={{ ...sansFont, borderColor: R.rose, color: R.rose, backgroundColor: R.white, cursor: "pointer" }}>
            {t.helpWrite}
          </button>
          <a {...linkProps} onClick={() => onOpenGoogle(false)}
            className={`${secondaryBtn} flex items-center justify-center`}
            style={{ ...sansFont, borderColor: R.line, color: R.ink, backgroundColor: R.white, textDecoration: "none" }}>
            {t.writeOwn}
          </a>
        </div>
      ) : (
        <div className="mt-4">
          <textarea ref={textRef} value={draft} onChange={e => setDraft(e.target.value)} rows={5}
            aria-label={t.reviewTitle} placeholder={t.draftPlaceholder}
            className="w-full rounded-xl border p-3.5 text-[15px] leading-relaxed outline-none resize-none focus:border-[#B5485A]"
            style={{ ...sansFont, borderColor: R.line, color: R.ink, backgroundColor: R.ivory }} />
          <p className="mt-1.5 text-[12px]" style={{ ...sansFont, color: R.faint }}>{t.draftNote}</p>
          {copyFailed && <p role="alert" className="mt-2 text-[13px]" style={{ ...sansFont, color: R.rose }}>{t.copyFailed}</p>}
          <a {...linkProps} onClick={() => onOpenGoogle(true)}
            className="mt-4 w-full min-h-[50px] rounded-full flex items-center justify-center text-[15px] font-medium"
            style={{ ...sansFont, backgroundColor: R.ink, color: R.white, textDecoration: "none" }}>
            {t.copyOpen}
          </a>
          <p className="mt-2 text-center text-[12px]" style={{ ...sansFont, color: R.faint }}>{t.googleSteps}</p>
        </div>
      )}
    </section>
  );
}
