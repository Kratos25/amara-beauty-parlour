"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { billingErrorMessage, createFeedbackInvite, formatTimeIST, formatDateIST } from "@/lib/billing";
import { C, ghostButton, sans, serif } from "./ui";

interface QrState {
  forKey: string;
  url: string | null;
  image: string | null;
  expiresAt: string | null;
  error: string;
  info: boolean; // error is informational (e.g. below minimum), not a failure
}

const INFO_ERRORS = ["below_minimum", "feedback_done", "bill_cancelled"];

// One-time feedback QR for a saved bill. "New QR" makes the old one stop working.
export default function FeedbackQr({ visitId }: { visitId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [qr, setQr] = useState<QrState | null>(null);
  const [copied, setCopied] = useState(false);
  const key = `${visitId}#${attempt}`;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const invite = await createFeedbackInvite(visitId);
        const url = `${window.location.origin}/r/${invite.token}`;
        const image = await QRCode.toDataURL(url, {
          width: 520, margin: 2, errorCorrectionLevel: "M",
          color: { dark: "#1C1C1E", light: "#FFFFFF" },
        });
        if (!cancelled) setQr({ forKey: key, url, image, expiresAt: invite.expires_at, error: "", info: false });
      } catch (err) {
        const code = (err as { message?: string })?.message ?? "";
        if (!cancelled) setQr({ forKey: key, url: null, image: null, expiresAt: null,
          error: billingErrorMessage(err), info: INFO_ERRORS.includes(code) });
      }
    })();
    return () => { cancelled = true; };
  }, [visitId, key]);

  const loading = !qr || qr.forKey !== key;

  const copyLink = async () => {
    if (!qr?.url) return;
    try { await navigator.clipboard.writeText(qr.url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  return (
    <section className="border p-5 text-center" style={{ backgroundColor: C.card, borderColor: "rgba(201,169,110,0.35)" }}
      aria-labelledby={`qr-title-${visitId}`}>
      <h2 id={`qr-title-${visitId}`} style={{ ...sans, fontSize: "11px", letterSpacing: "0.25em", textTransform: "uppercase", color: C.gold }}>
        Feedback QR
      </h2>

      {loading ? (
        <p className="py-16 text-[13px]" style={{ ...sans, color: C.faint }}>Making QR code…</p>
      ) : qr.error ? (
        <div className="py-6">
          <p className="text-[14px]" style={{ ...sans, color: qr.info ? C.muted : C.roseLight }}>{qr.info ? "" : "⚠ "}{qr.error}</p>
          {!qr.info && (
            <button onClick={() => setAttempt(a => a + 1)} className={`${ghostButton} mt-3`}
              style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>Try again</button>
          )}
        </div>
      ) : (
        <>
          <p className="mt-2" style={{ ...serif, color: C.ivory, fontSize: "1.35rem", lineHeight: 1.25 }}>
            Ask the customer to scan with her phone camera
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
          <img src={qr.image!} alt="Feedback QR code for this bill" width={260} height={260}
            className="mx-auto mt-4 rounded-lg bg-white p-2" style={{ width: 260, height: 260 }} />
          <p className="mt-3 text-[12px]" style={{ ...sans, color: C.muted }}>
            Works once · valid till {formatDateIST(qr.expiresAt!)}, {formatTimeIST(qr.expiresAt!)}
          </p>
          <div className="flex gap-2 justify-center mt-4">
            <button onClick={copyLink} className={ghostButton}
              style={{ ...sans, color: C.text, background: "none", cursor: "pointer" }}>
              {copied ? "✓ Copied" : "Copy link"}
            </button>
            <button onClick={() => setAttempt(a => a + 1)} className={ghostButton}
              style={{ ...sans, color: C.muted, background: "none", cursor: "pointer" }}>
              New QR
            </button>
          </div>
        </>
      )}
    </section>
  );
}
