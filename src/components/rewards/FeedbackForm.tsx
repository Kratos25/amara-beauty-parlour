"use client";

import { useEffect, useRef, useState } from "react";
import { fill, LIKED_KEYS, SPEECH_LANG, T, type Lang, type LikedKey } from "@/lib/rewardsI18n";
import { errorToState, isNetworkError, sendFeedback, type RewardPage } from "@/lib/rewards";
import { card, labelFor, primaryBtn, R, sansFont, serifFont } from "./theme";

// Minimal typing for the browser speech API (not in every TS DOM lib).
interface SpeechResultEvent { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
interface SpeechRecognizer {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start: () => void; stop: () => void;
}
type SpeechCtor = new () => SpeechRecognizer;

const getSpeechCtor = (): SpeechCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

interface Props {
  token: string;
  lang: Lang;
  firstName: string | null;
  services: string[];
  rewardWaiting: boolean;
  onDone: (page: RewardPage) => void;
}

const MAX_COMMENT = 1000;

export default function FeedbackForm({ token, lang, firstName, services, rewardWaiting, onDone }: Props) {
  const t = T[lang];
  const [rating, setRating] = useState(0);
  const [liked, setLiked] = useState<LikedKey[]>([]);
  const [comment, setComment] = useState("");
  const [allowTestimonial, setAllowTestimonial] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState(false);
  const recognizer = useRef<SpeechRecognizer | null>(null);
  const ratingRef = useRef<HTMLDivElement>(null);

  // Detect voice typing after mount (browser-only API).
  useEffect(() => {
    const timer = setTimeout(() => setSpeechSupported(!!getSpeechCtor()), 0);
    return () => { clearTimeout(timer); recognizer.current?.stop(); };
  }, []);

  const toggleLiked = (key: LikedKey) =>
    setLiked(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);

  const toggleMic = () => {
    if (listening) { recognizer.current?.stop(); return; }
    const Ctor = getSpeechCtor();
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = SPEECH_LANG[lang];
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = e => {
        let text = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          if (e.results[i].isFinal) text += e.results[i][0].transcript;
        }
        if (text.trim()) {
          setComment(prev => (prev.trim() ? `${prev.trim()} ${text.trim()}` : text.trim()).slice(0, MAX_COMMENT));
        }
      };
      rec.onerror = () => { setMicError(true); setListening(false); };
      rec.onend = () => setListening(false);
      recognizer.current = rec;
      setMicError(false);
      rec.start();
      setListening(true);
    } catch {
      setMicError(true);
      setListening(false);
    }
  };

  const submit = async () => {
    if (!rating) {
      setError(t.pickRating);
      ratingRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    recognizer.current?.stop();
    setSending(true); setError("");
    try {
      const page = await sendFeedback(token, { rating, liked, comment: comment.trim(), language: lang, allowTestimonial });
      onDone(page);
    } catch (err) {
      const state = errorToState(err);
      if (state) onDone({ state } as RewardPage);
      else setError(isNetworkError(err) ? t.networkError : t.genericError);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p style={{ ...sansFont, fontSize: "15px", color: R.rose }}>{firstName ? fill(t.greeting, { name: firstName }) : t.greetingNoName}</p>
        <h1 className="mt-2" style={{ ...serifFont, fontSize: "2.4rem", lineHeight: 1.1, color: R.ink, fontWeight: 400 }}>
          {t.title}
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed" style={{ ...sansFont, color: R.muted }}>
          {rewardWaiting ? t.subtitleReward : t.subtitleNoReward}
        </p>
        {services.length > 0 && (
          <p className="mt-3 text-[13px]" style={{ ...sansFont, color: R.faint }}>
            {t.today}: {services.join(" · ")}
          </p>
        )}
      </header>

      {/* Rating */}
      <section className={card} style={{ borderColor: error && !rating ? R.rose : R.line }} ref={ratingRef}>
        <p id="rating-label" style={labelFor(lang)}>{t.ratingLabel}</p>
        <div role="radiogroup" aria-labelledby="rating-label" className="mt-3 flex justify-between gap-1">
          {[1, 2, 3, 4, 5].map(n => {
            const on = n <= rating;
            return (
              <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} – ${t.stars[n - 1]}`}
                onClick={() => { setRating(n); setError(""); }}
                className="flex-1 aspect-square max-w-[60px] flex items-center justify-center rounded-full transition-transform active:scale-90"
                style={{ background: on ? R.roseSoft : "transparent", border: "none", cursor: "pointer" }}>
                <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
                  <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"
                    fill={on ? R.rose : "none"} stroke={on ? R.rose : "rgba(28,28,30,0.35)"} strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              </button>
            );
          })}
        </div>
        <p aria-live="polite" className="mt-2 text-center text-[15px] min-h-[22px]" style={{ ...sansFont, color: rating ? R.rose : R.faint }}>
          {rating ? t.stars[rating - 1] : ""}
        </p>
      </section>

      {/* Liked */}
      <section className={card} style={{ borderColor: R.line }}>
        <p id="liked-label" style={labelFor(lang)}>{t.likedLabel}</p>
        <div role="group" aria-labelledby="liked-label" className="mt-3 flex flex-wrap gap-2">
          {LIKED_KEYS.map(key => {
            const on = liked.includes(key);
            return (
              <button key={key} aria-pressed={on} onClick={() => toggleLiked(key)}
                className="px-4 min-h-[42px] rounded-full text-[14px] border transition-colors"
                style={{ ...sansFont, cursor: "pointer", borderColor: on ? R.rose : R.line,
                  backgroundColor: on ? R.rose : R.white, color: on ? R.white : R.ink }}>
                {on ? "✓ " : ""}{t.liked[key]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Comment */}
      <section className={card} style={{ borderColor: R.line }}>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="feedback-comment" style={labelFor(lang)}>{t.commentLabel}</label>
          {speechSupported && (
            <button onClick={toggleMic} aria-pressed={listening}
              className="shrink-0 flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-[13px] border"
              style={{ ...sansFont, cursor: "pointer", borderColor: listening ? R.rose : R.line,
                backgroundColor: listening ? R.roseSoft : R.white, color: listening ? R.rose : R.ink }}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" strokeLinecap="round" />
              </svg>
              {listening ? t.micStop : t.micStart}
            </button>
          )}
        </div>
        <textarea id="feedback-comment" value={comment} maxLength={MAX_COMMENT} rows={4}
          onChange={e => setComment(e.target.value)} placeholder={t.commentPlaceholder}
          className="mt-3 w-full rounded-xl border p-3.5 text-[15px] leading-relaxed outline-none resize-none focus:border-[#B5485A]"
          style={{ ...sansFont, borderColor: R.line, color: R.ink, backgroundColor: R.ivory }} />
        <div className="flex justify-between gap-3 mt-1.5">
          <p aria-live="polite" className="text-[12px]" style={{ ...sansFont, color: micError ? R.rose : R.faint }}>
            {listening ? t.micListening : micError ? t.micError : speechSupported ? t.micNote : ""}
          </p>
          <p className="text-[12px] shrink-0" style={{ ...sansFont, color: R.faint }}>{comment.length}/{MAX_COMMENT}</p>
        </div>

        <label className="mt-4 flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={allowTestimonial} onChange={e => setAllowTestimonial(e.target.checked)}
            className="mt-0.5 w-5 h-5 shrink-0 accent-[#B5485A]" />
          <span className="text-[14px] leading-snug" style={{ ...sansFont, color: R.muted }}>{t.testimonial}</span>
        </label>
      </section>

      {error && (
        <p role="alert" className="text-[14px] text-center" style={{ ...sansFont, color: R.rose }}>{error}</p>
      )}

      <button onClick={submit} disabled={sending} className={primaryBtn}
        style={{ ...sansFont, backgroundColor: R.rose, color: R.white, border: "none", cursor: "pointer" }}>
        {sending ? t.submitting : t.submit}
      </button>
      <p className="text-center text-[12px] -mt-2" style={{ ...sansFont, color: R.faint }}>{t.privacy}</p>
    </div>
  );
}
