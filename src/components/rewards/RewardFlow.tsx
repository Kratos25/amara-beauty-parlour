"use client";

import { useCallback, useEffect, useState } from "react";
import { T, type Lang } from "@/lib/rewardsI18n";
import { fetchRewardPage, isNetworkError, markScratched, type RewardPage } from "@/lib/rewards";
import FeedbackForm from "./FeedbackForm";
import ScratchCard from "./ScratchCard";
import RewardCard from "./RewardCard";
import ReviewHelper from "./ReviewHelper";
import Confetti from "./Confetti";
import { Brand, card, LanguageSwitch, primaryBtn, R, sansFont, serifFont } from "./theme";

const LANG_KEY = "amara_lang";

const detectLang = (): Lang => {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "en" || saved === "hi" || saved === "mr") return saved;
  } catch { /* storage unavailable */ }
  const nav = (typeof navigator !== "undefined" ? navigator.language : "").toLowerCase();
  if (nav.startsWith("mr")) return "mr";
  if (nav.startsWith("hi")) return "hi";
  return "en";
};

export default function RewardFlow({ token }: { token: string }) {
  const [lang, setLang] = useState<Lang>("en");
  const [page, setPage] = useState<RewardPage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [link, setLink] = useState("");

  // Browser-only values, read after mount so server and browser HTML match.
  useEffect(() => {
    const timer = setTimeout(() => { setLang(detectLang()); setLink(window.location.href); }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  useEffect(() => {
    let cancelled = false;
    fetchRewardPage(token)
      .then(p => { if (!cancelled) { setPage(p); setLoadError(""); } })
      .catch(err => { if (!cancelled) setLoadError(isNetworkError(err) ? "network" : "generic"); });
    return () => { cancelled = true; };
  }, [token, attempt]);

  const changeLang = (l: Lang) => {
    setLang(l);
    try { localStorage.setItem(LANG_KEY, l); } catch { /* ignore */ }
  };

  const onReveal = useCallback(() => {
    setCelebrate(true);
    markScratched(token);
    setTimeout(() => { setRevealed(true); window.scrollTo({ top: 0, behavior: "smooth" }); }, 1300);
  }, [token]);

  const onFeedbackDone = (p: RewardPage) => {
    setPage(p);
    window.scrollTo({ top: 0 });
  };

  const t = T[lang];

  let body: React.ReactNode;
  if (loadError) {
    body = (
      <Message title={loadError === "network" ? t.networkError : t.genericError}>
        <button onClick={() => { setLoadError(""); setAttempt(a => a + 1); }} className={`${primaryBtn} mt-5`}
          style={{ ...sansFont, backgroundColor: R.rose, color: R.white, border: "none", cursor: "pointer" }}>
          {t.retry}
        </button>
      </Message>
    );
  } else if (!page) {
    body = <p role="status" className="text-center py-20 text-[15px]" style={{ ...sansFont, color: R.faint }}>{t.loading}</p>;
  } else if (page.state === "invalid") {
    body = <Message title={t.invalidTitle} text={t.invalidBody} />;
  } else if (page.state === "expired") {
    body = <Message title={t.expiredTitle} text={t.expiredBody} />;
  } else if (page.state === "cancelled") {
    body = <Message title={t.cancelledTitle} text={t.cancelledBody} />;
  } else if (page.state === "feedback") {
    body = (
      <FeedbackForm token={token} lang={lang} firstName={page.first_name} services={page.services}
        rewardWaiting={page.reward_waiting} onDone={onFeedbackDone} />
    );
  } else {
    const reward = page.reward;
    const showScratch = reward && reward.status === "active" && !reward.scratched && !revealed;
    body = (
      <div className="flex flex-col gap-5">
        {showScratch ? (
          <ScratchCard reward={reward} lang={lang} onReveal={onReveal} />
        ) : reward ? (
          <RewardCard reward={reward} lang={lang} link={link} />
        ) : (
          <Message title={t.thanksTitle} text={t.thanksBody} />
        )}
        {!showScratch && page.google_review_url && (
          <ReviewHelper token={token} lang={lang} googleUrl={page.google_review_url}
            services={page.services} liked={page.feedback.liked} comment={page.feedback.comment}
            hasReward={!!reward} />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: R.ivory }}>
      <div className="max-w-md mx-auto px-4 pt-5 pb-16" lang={lang}>
        <div className="flex items-center justify-between gap-3 mb-8">
          <Brand />
          <LanguageSwitch lang={lang} onChange={changeLang} />
        </div>
        <main>{body}</main>
      </div>
      {celebrate && <Confetti />}
    </div>
  );
}

function Message({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <section className={`${card} text-center py-10`} style={{ borderColor: R.line }}>
      <h1 style={{ ...serifFont, fontSize: "1.9rem", lineHeight: 1.2, color: R.ink, fontWeight: 400 }}>{title}</h1>
      {text && <p className="mt-3 text-[15px] leading-relaxed" style={{ ...sansFont, color: R.muted }}>{text}</p>}
      {children}
    </section>
  );
}
