"use client";

import { useState } from "react";
import { fill, T, type Lang } from "@/lib/rewardsI18n";
import { formatDay, rewardConditions, rewardTitle, type CustomerReward } from "@/lib/rewards";
import { card, labelFor, R, sansFont, secondaryBtn, serifFont } from "./theme";

interface Props {
  reward: CustomerReward;
  lang: Lang;
  link: string;
}

const copyText = async (text: string) => {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
};

export default function RewardCard({ reward, lang, link }: Props) {
  const t = T[lang];
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const active = reward.status === "active";
  const title = rewardTitle(reward, lang);

  const copy = async (what: "code" | "link") => {
    if (await copyText(what === "code" ? reward.code : link)) {
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    }
  };

  const statusText =
    reward.status === "redeemed" ? fill(t.redeemed, { date: reward.redeemed_at ? formatDay(reward.redeemed_at, lang) : "" })
    : reward.status === "expired" ? t.expired
    : reward.status === "cancelled" ? t.cancelled
    : "";

  const waHref = `https://wa.me/?text=${encodeURIComponent(fill(t.waMessage, { title, code: reward.code, link }))}`;

  return (
    <section className={card} style={{ borderColor: active ? "rgba(181,72,90,0.3)" : R.line }} aria-labelledby="reward-title">
      <p style={labelFor(lang)}>{t.youWon}</p>
      <h2 id="reward-title" className="mt-1" style={{ ...serifFont, fontSize: "2.2rem", lineHeight: 1.1, color: active ? R.rose : R.faint }}>
        {title}
      </h2>

      {statusText && (
        <p role="status" className="mt-3 inline-block px-3 py-1.5 rounded-full text-[13px]"
          style={{ ...sansFont, backgroundColor: R.roseSoft, color: R.rose }}>
          {statusText}
        </p>
      )}

      <div className="mt-5 rounded-xl p-4 flex items-center gap-3" style={{ backgroundColor: R.ivory, border: `1px dashed ${active ? R.gold : R.line}` }}>
        <div className="flex-1 min-w-0">
          <p style={labelFor(lang, R.faint)}>{t.codeLabel}</p>
          <p className="mt-0.5 font-mono text-[1.7rem] tracking-[0.12em]" style={{ color: active ? R.ink : R.faint, textDecoration: active ? "none" : "line-through" }}>
            {reward.code}
          </p>
        </div>
        {active && (
          <button onClick={() => copy("code")} className="shrink-0 px-4 min-h-[42px] rounded-full text-[13px] border"
            style={{ ...sansFont, borderColor: R.line, backgroundColor: R.white, color: R.ink, cursor: "pointer" }}>
            {copied === "code" ? `✓ ${t.copied}` : t.copy}
          </button>
        )}
      </div>
      {active && <p className="mt-2 text-[14px]" style={{ ...sansFont, color: R.ink }}>{t.showAtCounter}</p>}

      <ul className="mt-4 flex flex-col gap-1.5">
        {rewardConditions(reward, lang).map(line => (
          <li key={line} className="flex gap-2 text-[14px] leading-snug" style={{ ...sansFont, color: R.muted }}>
            <span aria-hidden="true" style={{ color: R.gold }}>•</span>{line}
          </li>
        ))}
      </ul>

      {active && link && (
        <div className="mt-6 flex flex-col gap-2">
          <a href={waHref} target="_blank" rel="noopener noreferrer"
            className="w-full min-h-[50px] rounded-full flex items-center justify-center gap-2 text-[15px] font-medium"
            style={{ ...sansFont, backgroundColor: "#1F7A4D", color: R.white, textDecoration: "none" }}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2s.2-1.1.2-1.2-.2-.2-.4-.3z" />
            </svg>
            {t.saveWhatsApp}
          </a>
          <button onClick={() => copy("link")} className={secondaryBtn}
            style={{ ...sansFont, borderColor: R.line, backgroundColor: R.white, color: R.ink, cursor: "pointer" }}>
            {copied === "link" ? `✓ ${t.copied}` : t.copyLink}
          </button>
          <p className="text-center text-[12px] mt-1" style={{ ...sansFont, color: R.faint }}>{t.saveHint}</p>
        </div>
      )}
    </section>
  );
}
