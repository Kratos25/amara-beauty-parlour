"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { T, type Lang } from "@/lib/rewardsI18n";
import { rewardTitle, type CustomerReward } from "@/lib/rewards";
import { labelFor, R, sansFont, serifFont } from "./theme";

const REVEAL_AT = 0.45; // fraction of the card scratched off

interface Props {
  reward: CustomerReward;
  lang: Lang;
  onReveal: () => void;
}

export default function ScratchCard({ reward, lang, onReveal }: Props) {
  const t = T[lang];
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const started = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const moves = useRef(0);
  const revealedOnce = useRef(false);
  const [cleared, setCleared] = useState(false);

  const reveal = useCallback(() => {
    if (revealedOnce.current) return;
    revealedOnce.current = true;
    setCleared(true);
    onReveal();
  }, [onReveal]);

  // Paint the gold layer (and repaint on resize until scratching starts).
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const paint = () => {
      if (started.current) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = wrap.getBoundingClientRect();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.globalCompositeOperation = "source-over";
      const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      g.addColorStop(0, "#D9BC83");
      g.addColorStop(0.5, "#C9A96E");
      g.addColorStop(1, "#B8975A");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // subtle diagonal texture
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 2 * dpr;
      for (let x = -canvas.height; x < canvas.width; x += 14 * dpr) {
        ctx.beginPath(); ctx.moveTo(x, canvas.height); ctx.lineTo(x + canvas.height, 0); ctx.stroke();
      }
      ctx.fillStyle = "rgba(28,28,30,0.78)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `500 ${15 * dpr}px system-ui, sans-serif`;
      ctx.fillText(`✦  ${t.scratchHere}  ✦`, canvas.width / 2, canvas.height / 2);
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [t.scratchHere]);

  const pointAt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const scratchTo = (p: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = canvas.width / canvas.getBoundingClientRect().width;
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 38 * dpr;
    ctx.beginPath();
    const from = last.current ?? p;
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x + 0.01, p.y);
    ctx.stroke();
    last.current = p;

    if (++moves.current % 6 === 0) {
      // Sample every 8th pixel's alpha to estimate how much is scratched.
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let clear = 0, total = 0;
      for (let i = 3; i < data.length; i += 32) { total++; if (data[i] < 128) clear++; }
      if (total && clear / total >= REVEAL_AT) reveal();
    }
  };

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (cleared) return;
    drawing.current = true;
    started.current = true;
    last.current = null;
    e.currentTarget.setPointerCapture(e.pointerId);
    scratchTo(pointAt(e));
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawing.current && !cleared) scratchTo(pointAt(e));
  };
  const onUp = () => { drawing.current = false; last.current = null; };

  return (
    <div className="flex flex-col items-center gap-4">
      <h1 className="text-center" style={{ ...serifFont, fontSize: "2rem", lineHeight: 1.15, color: R.ink, fontWeight: 400 }}>
        {t.scratchTitle}
      </h1>

      <div ref={wrapRef} className="relative w-full max-w-sm aspect-[16/10] rounded-2xl overflow-hidden select-none"
        style={{ boxShadow: "0 12px 30px -12px rgba(28,28,30,0.35)" }}>
        {/* The prize underneath */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6"
          style={{ background: `linear-gradient(135deg, ${R.champagne}, #FFF8EC)` }}
          aria-hidden={!cleared}>
          <p style={labelFor(lang)}>{t.youWon}</p>
          <p className="mt-2" style={{ ...serifFont, fontSize: "2.1rem", lineHeight: 1.1, color: R.rose }}>
            {rewardTitle(reward, lang)}
          </p>
        </div>

        {/* Gold layer to scratch */}
        <canvas ref={canvasRef} aria-hidden="true"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
          className="absolute inset-0 w-full h-full"
          style={{ touchAction: "none", cursor: "grab", opacity: cleared ? 0 : 1,
            transition: "opacity 500ms ease", pointerEvents: cleared ? "none" : "auto" }} />
      </div>

      {!cleared && (
        <button onClick={reveal} className="text-[14px] underline underline-offset-4 min-h-[44px] px-4"
          style={{ ...sansFont, color: R.muted, background: "none", border: "none", cursor: "pointer" }}>
          {t.tapReveal}
        </button>
      )}
    </div>
  );
}
