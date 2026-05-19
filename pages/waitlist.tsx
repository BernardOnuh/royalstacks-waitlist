"use client";
import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";


interface WaitlistEntry {
  id?: string;
  name: string;
  wallet: string;
  referral_code: string;
  referral_count: number;
  referred_by: string | null;
  created_at: string;
}

function generateReferralCode(name: string): string {
  const slug = name.replace(/\s+/g, "").toUpperCase().slice(0, 5);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${slug}-${rand}`;
}

function getReferralLink(code: string): string {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/waitlist?ref=${code}`;
}

function getLeaderboard(): WaitlistEntry[] {
  try { return JSON.parse(localStorage.getItem("rs_leaderboard") || "[]"); }
  catch { return []; }
}

function saveToLeaderboard(entry: WaitlistEntry): void {
  const board = getLeaderboard();
  const existing = board.findIndex((e) => e.referral_code === entry.referral_code);
  if (existing === -1) board.push(entry);
  else board[existing] = entry;
  board.sort((a, b) => b.referral_count - a.referral_count);
  localStorage.setItem("rs_leaderboard", JSON.stringify(board));
}

function incrementReferrer(code: string): void {
  const board = getLeaderboard();
  const idx = board.findIndex((e) => e.referral_code === code);
  if (idx !== -1) {
    board[idx].referral_count = (board[idx].referral_count || 0) + 1;
    board.sort((a, b) => b.referral_count - a.referral_count);
    localStorage.setItem("rs_leaderboard", JSON.stringify(board));
  }
}

const SUIT_SYMBOLS = ["♠", "♥", "♦", "♣"];
const RANK_LABELS = ["ACE", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

interface Particle {
  id: number; suit: string; rank: string;
  x: number; y: number; size: number;
  dur: number; delay: number; opacity: number;
}

export default function WaitlistPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refFromUrl = searchParams?.get("ref") || "";

  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [wallet, setWallet] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [referralLink, setReferralLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);
  const [glitch, setGlitch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(5);

  useEffect(() => {
    const id = setInterval(() => {
      setGlitch(true);
      setTimeout(() => setGlitch(false), 120);
    }, 6000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const p = Array.from({ length: 18 }, (_, i) => ({
      id: i,
      suit: SUIT_SYMBOLS[i % 4],
      rank: RANK_LABELS[i % 13],
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: 14 + Math.random() * 22,
      dur: 10 + Math.random() * 18,
      delay: Math.random() * -25,
      opacity: 0.03 + Math.random() * 0.07,
    }));
    setParticles(p);
  }, []);

  // After registration: countdown then redirect to leaderboard
  useEffect(() => {
    if (step === 5) {
      setCountdown(5);
      const interval = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) {
            clearInterval(interval);
            router.push("/leaderboard");
          }
          return c - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [step, router]);

  const handleSubmit = useCallback(async () => {
    if (!name.trim() || !wallet.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const code = generateReferralCode(name);
      const link = getReferralLink(code);
      const entry: WaitlistEntry = {
        name: name.trim(),
        wallet: wallet.trim(),
        referral_code: code,
        referral_count: 0,
        referred_by: refFromUrl || null,
        created_at: new Date().toISOString(),
      };

      saveToLeaderboard(entry);
      if (refFromUrl) incrementReferrer(refFromUrl);

      if (isSupabaseConfigured && supabase) {
        try {
          const { error: insertError } = await supabase.from("waitlist").insert([entry]);
          if (insertError) throw insertError;

          if (refFromUrl) {
            // Increment referrer's count in Supabase
            const { data: referrer } = await supabase
              .from("waitlist")
              .select("referral_count")
              .eq("referral_code", refFromUrl)
              .single();
            if (referrer) {
              await supabase
                .from("waitlist")
                .update({ referral_count: (referrer.referral_count || 0) + 1 })
                .eq("referral_code", refFromUrl);
            }
          }
        } catch (supabaseErr) {
          console.error("Supabase save failed, using localStorage only:", supabaseErr);
        }
      }

      setReferralCode(code);
      setReferralLink(link);
      setSubmitting(false);
      setStep(5);
    } catch (err) {
      const message = err instanceof Error ? err.message : "An error occurred";
      setError(message);
      setSubmitting(false);
    }
  }, [name, wallet, refFromUrl]);

  const copyLink = () => {
    navigator.clipboard.writeText(referralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const STEPS = [
    { label: "FOLLOW X", icon: "𝕏" },
    { label: "TELEGRAM", icon: "✈" },
    { label: "RETWEET", icon: "🔁" },
    { label: "REGISTER", icon: "♠" },
  ];

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Audiowide&family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&family=Electrolize&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body {
          background: #000;
          font-family: 'Electrolize', sans-serif;
          color: #fff;
          min-height: 100vh;
          overflow-x: hidden;
          -webkit-tap-highlight-color: transparent;
        }

        /* ══════════════════════════════════════════
   ENHANCED BACKGROUND SYSTEM
   ══════════════════════════════════════════ */

/* Deep space base */
.page, .lb-page {
  background:
    radial-gradient(ellipse 120% 80% at 50% -20%, rgba(180,0,60,0.22) 0%, transparent 55%),
    radial-gradient(ellipse 80% 60% at 100% 100%, rgba(100,0,220,0.14) 0%, transparent 50%),
    radial-gradient(ellipse 60% 40% at 0% 80%, rgba(255,10,84,0.08) 0%, transparent 50%),
    #03000a;
}

/* Animated aurora layer */
.aurora {
  position: fixed; inset: 0; z-index: 0; pointer-events: none;
  background:
    radial-gradient(ellipse 90% 50% at 20% 10%, rgba(255,10,84,0.18) 0%, transparent 60%),
    radial-gradient(ellipse 70% 60% at 80% 90%, rgba(120,0,255,0.15) 0%, transparent 55%),
    radial-gradient(ellipse 50% 40% at 60% 40%, rgba(255,60,120,0.07) 0%, transparent 50%);
  animation: auroraDrift 18s ease-in-out infinite alternate;
  mix-blend-mode: screen;
}
@keyframes auroraDrift {
  0%   { transform: translate(0,0) scale(1);       filter: hue-rotate(0deg) brightness(1); }
  33%  { transform: translate(30px,-20px) scale(1.04); filter: hue-rotate(12deg) brightness(1.1); }
  66%  { transform: translate(-20px,30px) scale(0.97); filter: hue-rotate(-8deg) brightness(0.95); }
  100% { transform: translate(20px,10px) scale(1.02);  filter: hue-rotate(5deg) brightness(1.05); }
}

/* Animated noise/grain texture */
.noise {
  position: fixed; inset: 0; z-index: 1; pointer-events: none; opacity: 0.035;
  background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
  background-size: 200px 200px;
  animation: grainShift 0.15s steps(1) infinite;
}
@keyframes grainShift {
  0%  { transform: translate(0,0); }
  20% { transform: translate(-3px,2px); }
  40% { transform: translate(2px,-3px); }
  60% { transform: translate(-2px,-1px); }
  80% { transform: translate(3px,3px); }
  100%{ transform: translate(-1px,2px); }
}

/* Hex grid pattern — replaces old square grid */
.grid-bg {
  position: fixed; inset: 0; z-index: 0; pointer-events: none;
  background-image:
    /* Diagonal slash lines */
    repeating-linear-gradient(
      60deg,
      transparent,
      transparent 38px,
      rgba(255,10,84,0.04) 38px,
      rgba(255,10,84,0.04) 39px
    ),
    repeating-linear-gradient(
      -60deg,
      transparent,
      transparent 38px,
      rgba(255,10,84,0.04) 38px,
      rgba(255,10,84,0.04) 39px
    ),
    /* Horizontal lines */
    repeating-linear-gradient(
      0deg,
      transparent,
      transparent 59px,
      rgba(255,10,84,0.05) 60px
    );
  animation: gridPulse 6s ease-in-out infinite alternate;
}
@keyframes gridPulse {
  0%   { opacity: 0.4; transform: scale(1); }
  50%  { opacity: 0.8; }
  100% { opacity: 0.5; transform: scale(1.005); }
}

/* Central glow bloom */
.bloom {
  position: fixed; z-index: 0; pointer-events: none;
  border-radius: 50%;
  filter: blur(120px);
}
.bloom-1 {
  width: 800px; height: 600px;
  top: -200px; left: -200px;
  background: radial-gradient(ellipse, rgba(255,10,84,0.20) 0%, transparent 70%);
  animation: bloomFloat1 14s ease-in-out infinite alternate;
}
.bloom-2 {
  width: 700px; height: 700px;
  bottom: -200px; right: -200px;
  background: radial-gradient(ellipse, rgba(110,0,240,0.18) 0%, transparent 70%);
  animation: bloomFloat2 11s ease-in-out infinite alternate;
}
.bloom-3 {
  width: 500px; height: 350px;
  top: 40%; left: 30%;
  background: radial-gradient(ellipse, rgba(255,10,84,0.09) 0%, transparent 70%);
  animation: bloomFloat3 8s ease-in-out infinite alternate;
}
@keyframes bloomFloat1 {
  0%   { transform: translate(0,0) scale(1);     opacity: 0.8; }
  100% { transform: translate(60px,40px) scale(1.15); opacity: 1; }
}
@keyframes bloomFloat2 {
  0%   { transform: translate(0,0) scale(1);      opacity: 0.7; }
  100% { transform: translate(-50px,-60px) scale(1.2); opacity: 1; }
}
@keyframes bloomFloat3 {
  0%   { transform: translate(0,0) scale(1);      opacity: 0.5; }
  100% { transform: translate(30px,-30px) scale(1.1); opacity: 0.85; }
}

/* Animated radial pulse rings */
.pulse-rings {
  position: fixed; inset: 0; z-index: 0; pointer-events: none;
  display: flex; align-items: center; justify-content: center;
  overflow: hidden;
}
.ring {
  position: absolute; border-radius: 50%;
  border: 1px solid rgba(255,10,84,0.06);
  animation: ringExpand linear infinite;
}
.ring:nth-child(1) { width: 300px; height: 300px; animation-duration: 8s;  animation-delay: 0s; }
.ring:nth-child(2) { width: 300px; height: 300px; animation-duration: 8s;  animation-delay: -2.7s; }
.ring:nth-child(3) { width: 300px; height: 300px; animation-duration: 8s;  animation-delay: -5.3s; }
@keyframes ringExpand {
  0%   { transform: scale(0.5);  opacity: 0.6; border-color: rgba(255,10,84,0.12); }
  60%  { opacity: 0.3; }
  100% { transform: scale(5.5);  opacity: 0; border-color: rgba(255,10,84,0.01); }
}

/* Shooting star streaks — improved */
.streak {
  position: fixed; pointer-events: none; z-index: 0;
  height: 1px;
  background: linear-gradient(90deg,
    transparent 0%,
    rgba(255,10,84,0.0) 20%,
    rgba(255,120,160,0.8) 50%,
    rgba(255,10,84,0.9) 60%,
    rgba(255,200,220,1) 65%,
    rgba(255,10,84,0.3) 80%,
    transparent 100%
  );
  box-shadow: 0 0 6px 1px rgba(255,10,84,0.3);
  animation: streakShoot linear infinite;
  filter: blur(0.5px);
}
@keyframes streakShoot {
  0%   { transform: translateX(-100vw) scaleX(0.3); opacity: 0; }
  8%   { opacity: 1; transform: translateX(-60vw) scaleX(1); }
  92%  { opacity: 1; }
  100% { transform: translateX(120vw) scaleX(1.2); opacity: 0; }
}

/* Enhanced scanlines */
.scanlines {
  position: fixed; inset: 0; pointer-events: none; z-index: 999;
  background:
    repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(0,0,0,0.06) 2px,
      rgba(0,0,0,0.06) 3px
    );
  animation: scanRoll 12s linear infinite;
}
@keyframes scanRoll {
  0%   { background-position: 0 0; }
  100% { background-position: 0 100vh; }
}

/* Enhanced vignette — deeper, more cinematic */
.vignette {
  position: fixed; inset: 0; z-index: 1; pointer-events: none;
  background:
    radial-gradient(ellipse at center, transparent 30%, rgba(0,0,0,0.5) 70%, rgba(0,0,0,0.88) 100%),
    /* top edge darkening */
    linear-gradient(to bottom, rgba(0,0,0,0.3) 0%, transparent 15%, transparent 85%, rgba(0,0,0,0.4) 100%);
}

/* Floating card particles — more depth */
.float-card {
  position: fixed; pointer-events: none; z-index: 1;
  font-family: 'Audiowide', sans-serif; line-height: 1;
  user-select: none;
  animation: floatUp linear infinite;
  filter: blur(0.4px);
  text-shadow: 0 0 12px currentColor;
}
@keyframes floatUp {
  0%   { transform: translateY(110vh) rotate(-20deg) scale(0.7); opacity: 0; }
  8%   { opacity: 1; }
  50%  { transform: translateY(40vh) rotate(5deg) scale(1); }
  92%  { opacity: 1; }
  100% { transform: translateY(-25vh) rotate(25deg) scale(1.15); opacity: 0; }
}

        /* ── ANIMATED BACKGROUND ── */
        .page {
          min-height: 100vh;
          min-height: 100dvh;
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 24px 16px 48px;
          overflow: hidden;
          background: #000;
        }

        /* Layered animated gradient orbs */
        .page::before {
          content: '';
          position: fixed; inset: 0; z-index: 0;
          background:
            radial-gradient(ellipse 60% 40% at 15% 20%, rgba(255,10,84,0.18) 0%, transparent 60%),
            radial-gradient(ellipse 50% 60% at 85% 80%, rgba(120,0,255,0.12) 0%, transparent 60%),
            radial-gradient(ellipse 40% 50% at 50% 50%, rgba(255,10,84,0.06) 0%, transparent 60%),
            #000;
          animation: bgShift 12s ease-in-out infinite alternate;
        }
        @keyframes bgShift {
          0%   { opacity: 1; filter: hue-rotate(0deg); }
          50%  { opacity: 0.85; filter: hue-rotate(15deg); }
          100% { opacity: 1; filter: hue-rotate(-10deg); }
        }

        /* Animated grid */
        .grid-bg {
          position: fixed; inset: 0; z-index: 0;
          background-image:
            repeating-linear-gradient(0deg, transparent, transparent 59px, rgba(255,10,84,0.06) 60px),
            repeating-linear-gradient(90deg, transparent, transparent 59px, rgba(255,10,84,0.06) 60px);
          animation: gridPulse 4s ease-in-out infinite alternate;
        }
        @keyframes gridPulse {
          0%   { opacity: 0.5; }
          100% { opacity: 1; }
        }

        /* Vignette */
        .vignette {
          position: fixed; inset: 0; z-index: 1; pointer-events: none;
          background: radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,0.7) 100%);
        }

        .scanlines {
          position: fixed; inset: 0; pointer-events: none; z-index: 999;
          background: repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.05) 3px, rgba(0,0,0,0.04) 4px);
        }

        /* Floating cards */
        .float-card {
          position: fixed; pointer-events: none; z-index: 1;
          font-family: 'Audiowide', sans-serif; line-height: 1;
          user-select: none;
          animation: floatUp linear infinite;
          filter: blur(0.3px);
        }
        @keyframes floatUp {
          0%   { transform: translateY(110vh) rotate(-15deg) scale(0.8); opacity: 0; }
          10%  { opacity: 1; }
          90%  { opacity: 1; }
          100% { transform: translateY(-20vh) rotate(20deg) scale(1.1); opacity: 0; }
        }

        /* Neon streak lines */
        .streak {
          position: fixed; pointer-events: none; z-index: 0;
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(255,10,84,0.6), transparent);
          animation: streakMove linear infinite;
        }
        @keyframes streakMove {
          0%   { transform: translateX(-100vw); opacity: 0; }
          10%  { opacity: 1; }
          90%  { opacity: 1; }
          100% { transform: translateX(100vw); opacity: 0; }
        }

        /* Logo */
        .logo { text-align: center; margin-bottom: 28px; position: relative; z-index: 2; }
        .logo-title {
          font-family: 'Audiowide', sans-serif;
          font-size: clamp(20px, 5vw, 30px);
          letter-spacing: 3px; text-transform: uppercase;
        }
        .logo-title .red { color: #FF0A54; text-shadow: 0 0 20px rgba(255,10,84,0.7); }
        .logo-title.glitch .red { animation: glitch 0.15s steps(3) 1; }
        @keyframes glitch {
          0%  { transform: translate(-2px, 2px); }
          33% { transform: translate(2px, -2px); }
          66% { transform: translate(-1px, 1px); }
          100%{ transform: translate(0,0); }
        }
        .logo-sub {
          font-family: 'Share Tech Mono', monospace;
          font-size: 9px; letter-spacing: 3px;
          color: rgba(255,255,255,0.3); margin-top: 4px; text-transform: uppercase;
        }
        .pulse-dot {
          display: inline-block; width: 5px; height: 5px;
          border-radius: 50%; background: #FF0A54;
          box-shadow: 0 0 8px #FF0A54;
          margin-right: 6px; vertical-align: middle;
          animation: pulse 1.5s ease-out infinite;
        }
        @keyframes pulse {
          0%  { box-shadow: 0 0 0 0 rgba(255,10,84,0.7); }
          100%{ box-shadow: 0 0 0 8px rgba(255,10,84,0); }
        }

        /* Card */
        .card {
          width: 100%; max-width: 500px; position: relative; z-index: 2;
          background: rgba(8,4,12,0.95);
          border: 1px solid rgba(255,10,84,0.28);
          clip-path: polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%);
          backdrop-filter: blur(12px);
        }
        .card::before {
          content: '';
          position: absolute; top: 0; left: 0; right: 0; height: 2px;
          background: linear-gradient(90deg, transparent 5%, #FF0A54 40%, rgba(255,10,84,0.5) 60%, #FF0A54 80%, transparent 95%);
        }
        .card::after {
          content: '';
          position: absolute; bottom: 0; left: 0; right: 0; height: 1px;
          background: linear-gradient(90deg, transparent, rgba(255,10,84,0.3), transparent);
        }
        .card-body { padding: 32px 28px; }

        /* Corner decorations */
        .corner { position: absolute; width: 12px; height: 12px; border-color: rgba(255,10,84,0.4); border-style: solid; }
        .corner-tl { top: 6px; left: 6px; border-width: 1px 0 0 1px; }
        .corner-tr { top: 6px; right: 6px; border-width: 1px 1px 0 0; }
        .corner-bl { bottom: 6px; left: 6px; border-width: 0 0 1px 1px; }
        .corner-br { bottom: 6px; right: 6px; border-width: 0 1px 1px 0; }

        /* Progress */
        .progress { display: flex; align-items: center; margin-bottom: 32px; }
        .prog-step { display: flex; flex-direction: column; align-items: center; flex: 1; }
        .prog-dot {
          width: 32px; height: 32px; border-radius: 50%;
          border: 1px solid rgba(255,10,84,0.3);
          display: flex; align-items: center; justify-content: center;
          font-family: 'Share Tech Mono', monospace; font-size: 13px;
          color: rgba(255,255,255,0.25); background: rgba(255,10,84,0.05);
          transition: all 0.4s; position: relative; z-index: 1;
        }
        .prog-dot.active { border-color: #FF0A54; background: rgba(255,10,84,0.15); color: #FF0A54; box-shadow: 0 0 16px rgba(255,10,84,0.4); }
        .prog-dot.done  { border-color: #FF0A54; background: #FF0A54; color: #fff; }
        .prog-label { font-family: 'Share Tech Mono', monospace; font-size: 7px; letter-spacing: 1px; color: rgba(255,255,255,0.2); margin-top: 6px; text-transform: uppercase; text-align: center; }
        .prog-label.active { color: #FF0A54; }
        .prog-line { flex: 1; height: 1px; background: rgba(255,10,84,0.2); margin: 0 4px; margin-bottom: 18px; transition: background 0.4s; }
        .prog-line.done { background: #FF0A54; }

        /* Step UI */
        .step-title { font-family: 'Audiowide', sans-serif; font-size: clamp(18px,4vw,24px); text-align: center; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 1px; }
        .step-subtitle { font-family: 'Electrolize', sans-serif; font-size: 12px; color: rgba(255,255,255,0.45); text-align: center; margin-bottom: 28px; line-height: 1.6; letter-spacing: 0.3px; }
        .step-subtitle span { color: #FF0A54; }

        .btn {
          display: flex; width: 100%; padding: 15px 24px;
          font-family: 'Audiowide', sans-serif; font-size: 11px; font-weight: 700;
          letter-spacing: 2px; text-transform: uppercase; border: none; cursor: pointer;
          clip-path: polygon(8px 0%, 100% 0%, calc(100% - 8px) 100%, 0% 100%);
          transition: all 0.3s; text-align: center; text-decoration: none;
          min-height: 52px; align-items: center; justify-content: center; gap: 10px;
        }
        .btn-primary { background: #FF0A54; color: #fff; box-shadow: 0 0 24px rgba(255,10,84,0.35); }
        .btn-primary:hover { box-shadow: 0 0 40px rgba(255,10,84,0.7); transform: translateY(-2px); }
        .btn-primary:active { transform: scale(0.98); }
        .btn-ghost { background: transparent; color: #FF0A54; border: 1px solid rgba(255,10,84,0.5); box-shadow: 0 0 12px rgba(255,10,84,0.1); }
        .btn-ghost:hover { background: rgba(255,10,84,0.08); box-shadow: 0 0 24px rgba(255,10,84,0.3); }
        .btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .btn-stack { display: flex; flex-direction: column; gap: 10px; }

        .social-icon-wrap { display: flex; align-items: center; justify-content: center; margin-bottom: 24px; }
        .social-icon {
          width: 72px; height: 72px; border-radius: 50%;
          border: 1px solid rgba(255,10,84,0.4); background: rgba(255,10,84,0.08);
          display: flex; align-items: center; justify-content: center; font-size: 28px;
          box-shadow: 0 0 30px rgba(255,10,84,0.2);
          animation: iconPulse 3s ease-in-out infinite;
        }
        @keyframes iconPulse {
          0%,100% { box-shadow: 0 0 20px rgba(255,10,84,0.2); }
          50%      { box-shadow: 0 0 50px rgba(255,10,84,0.6); }
        }

        /* Intro */
        .intro-hero { text-align: center; margin-bottom: 24px; }
        .intro-suits { font-size: 32px; letter-spacing: 8px; margin-bottom: 12px; filter: drop-shadow(0 0 10px rgba(255,10,84,0.5)); }
        .intro-title { font-family: 'Audiowide', sans-serif; font-size: clamp(22px,5vw,32px); text-transform: uppercase; letter-spacing: 2px; line-height: 1; margin-bottom: 8px; }
        .intro-title span { color: #FF0A54; text-shadow: 0 0 20px rgba(255,10,84,0.7); }
        .intro-desc { font-size: 12px; color: rgba(255,255,255,0.45); line-height: 1.7; max-width: 360px; margin: 0 auto 20px; }
        .intro-desc em { color: #FF0A54; font-style: normal; }

        .steps-preview { display: flex; flex-direction: column; gap: 8px; margin-bottom: 24px; background: rgba(255,10,84,0.04); border: 1px solid rgba(255,10,84,0.12); padding: 16px; }
        .step-row { display: flex; align-items: center; gap: 12px; font-family: 'Electrolize', sans-serif; font-size: 11px; color: rgba(255,255,255,0.5); }
        .step-num { width: 20px; height: 20px; border-radius: 50%; border: 1px solid rgba(255,10,84,0.4); display: flex; align-items: center; justify-content: center; font-family: 'Share Tech Mono', monospace; font-size: 9px; color: #FF0A54; flex-shrink: 0; }

        /* Form */
        .field { margin-bottom: 16px; }
        .field-label { font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 2px; color: rgba(255,255,255,0.3); text-transform: uppercase; margin-bottom: 8px; display: block; }
        .field-input { width: 100%; background: rgba(255,10,84,0.04); border: 1px solid rgba(255,10,84,0.25); color: #fff; font-family: 'Electrolize', sans-serif; font-size: 13px; padding: 12px 14px; outline: none; transition: all 0.3s; clip-path: polygon(4px 0%, 100% 0%, calc(100% - 4px) 100%, 0% 100%); }
        .field-input::placeholder { color: rgba(255,255,255,0.2); }
        .field-input:focus { border-color: rgba(255,10,84,0.6); box-shadow: 0 0 16px rgba(255,10,84,0.15); }

        .error-message { background: rgba(255,10,84,0.15); border: 1px solid rgba(255,10,84,0.4); color: #FF0A54; padding: 12px; margin-bottom: 16px; font-size: 11px; line-height: 1.5; }

        /* Tweet mock */
        .tweet-mock { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); padding: 16px; margin-bottom: 20px; }
        .tweet-header { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
        .tweet-avatar { width: 36px; height: 36px; border-radius: 50%; background: #FF0A54; display: flex; align-items: center; justify-content: center; font-family: 'Audiowide', sans-serif; font-size: 12px; color: #fff; flex-shrink: 0; }
        .tweet-handle { font-family: 'Share Tech Mono', monospace; font-size: 11px; color: rgba(255,255,255,0.6); }
        .tweet-handle strong { color: #fff; font-size: 12px; display: block; }
        .tweet-body { font-size: 12px; color: rgba(255,255,255,0.65); line-height: 1.6; }
        .tweet-body .tag { color: #FF0A54; }

        /* Done screen */
        .done-hero { text-align: center; margin-bottom: 24px; }
        .done-badge { font-size: 52px; margin-bottom: 12px; animation: winPulse 2s ease-in-out infinite; display: block; }
        @keyframes winPulse {
          0%,100% { transform: scale(1); filter: drop-shadow(0 0 10px rgba(255,10,84,0.3)); }
          50% { transform: scale(1.06); filter: drop-shadow(0 0 24px rgba(255,10,84,0.7)); }
        }
        .done-title { font-family: 'Audiowide', sans-serif; font-size: clamp(18px,4vw,26px); text-transform: uppercase; letter-spacing: 2px; margin-bottom: 6px; }
        .done-title span { color: #FF0A54; }

        /* Countdown ring */
        .countdown-ring {
          display: flex; align-items: center; justify-content: center;
          gap: 12px; margin: 16px 0;
          font-family: 'Share Tech Mono', monospace;
          font-size: 11px; color: rgba(255,255,255,0.4);
          letter-spacing: 2px;
        }
        .countdown-number {
          width: 36px; height: 36px; border-radius: 50%;
          border: 2px solid #FF0A54; background: rgba(255,10,84,0.15);
          display: flex; align-items: center; justify-content: center;
          font-family: 'Audiowide', sans-serif; font-size: 16px; color: #FF0A54;
          box-shadow: 0 0 16px rgba(255,10,84,0.4);
          animation: countdownPulse 1s ease-in-out infinite;
        }
        @keyframes countdownPulse {
          0%,100% { box-shadow: 0 0 16px rgba(255,10,84,0.4); }
          50% { box-shadow: 0 0 32px rgba(255,10,84,0.8); }
        }

        /* Referral box */
        .ref-box { background: rgba(255,10,84,0.06); border: 1px solid rgba(255,10,84,0.3); padding: 12px 16px; display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
        .ref-code { font-family: 'Share Tech Mono', monospace; font-size: 12px; color: #FF0A54; letter-spacing: 2px; word-break: break-all; flex: 1; }
        .copy-btn { background: rgba(255,10,84,0.15); border: 1px solid rgba(255,10,84,0.4); color: #FF0A54; font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 1px; padding: 6px 12px; cursor: pointer; text-transform: uppercase; transition: all 0.2s; white-space: nowrap; flex-shrink: 0; }
        .copy-btn:hover { background: rgba(255,10,84,0.25); }

        .ref-note { font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 1px; color: rgba(255,255,255,0.25); text-align: center; margin-top: 8px; line-height: 1.6; }
        .ref-note span { color: rgba(255,10,84,0.6); }

        .divider { display: flex; align-items: center; gap: 12px; margin: 20px 0; }
        .divider-line { flex: 1; height: 1px; background: rgba(255,10,84,0.15); }
        .divider-text { font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 2px; color: rgba(255,255,255,0.2); text-transform: uppercase; }

        .btn-leaderboard {
          display: flex; width: 100%; padding: 15px 24px;
          font-family: 'Audiowide', sans-serif; font-size: 11px; font-weight: 700;
          letter-spacing: 2px; text-transform: uppercase; border: 2px solid #FF0A54;
          cursor: pointer; clip-path: polygon(8px 0%, 100% 0%, calc(100% - 8px) 100%, 0% 100%);
          transition: all 0.3s; text-align: center; text-decoration: none;
          min-height: 52px; align-items: center; justify-content: center; gap: 10px;
          background: rgba(255,10,84,0.12); color: #FF0A54;
          box-shadow: 0 0 24px rgba(255,10,84,0.25);
          animation: borderGlow 2s ease-in-out infinite alternate;
        }
        @keyframes borderGlow {
          0%  { box-shadow: 0 0 16px rgba(255,10,84,0.3); }
          100%{ box-shadow: 0 0 40px rgba(255,10,84,0.7); }
        }
        .btn-leaderboard:hover { background: #FF0A54; color: #fff; box-shadow: 0 0 60px rgba(255,10,84,0.9); }

        @media (max-width: 480px) {
          .card-body { padding: 24px 18px; }
          .intro-suits { font-size: 24px; }
        }
      `}</style>

      <div className="scanlines" />
      <div className="grid-bg" />
      <div className="vignette" />

      {/* Animated streak lines */}
      {[20, 45, 70].map((top, i) => (
        <div
          key={i}
          className="streak"
          style={{
            top: `${top}%`,
            width: `${30 + i * 20}%`,
            animationDuration: `${6 + i * 3}s`,
            animationDelay: `${i * 2}s`,
            opacity: 0.4,
          }}
        />
      ))}

      {/* Floating bg cards */}
      {particles.map((p) => (
        <div
          key={p.id}
          className="float-card"
          style={{
            left: `${p.x}%`,
            bottom: "-10%",
            fontSize: `${p.size}px`,
            opacity: p.opacity,
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
            color: p.suit === "♥" || p.suit === "♦" ? "#FF0A54" : "#fff",
          }}
        >
          {p.rank}<br />{p.suit}
        </div>
      ))}

      <div className="page">
        {/* Logo */}
        <div className="logo">
          <div className={`logo-title${glitch ? " glitch" : ""}`}>
            ♠ ROYAL <span className="red">STACKS</span> ♠
          </div>
          <div className="logo-sub">
            <span className="pulse-dot" />
            Mezo Testnet · Chain ID 31611
          </div>
        </div>

        {/* Card */}
        <div className="card">
          <div className="corner corner-tl" />
          <div className="corner corner-tr" />
          <div className="corner corner-bl" />
          <div className="corner corner-br" />
          <div className="card-body">

            {error && step === 4 && (
              <div className="error-message">⚠️ {error}</div>
            )}

            {/* ── STEP 0: INTRO ── */}
            {step === 0 && (
              <>
                <div className="intro-hero">
                  <div className="intro-suits">♠ ♥ ♦ ♣</div>
                  <div className="intro-title">Join The <span>Waitlist</span></div>
                  <p className="intro-desc">
                    Secure your seat at the most exclusive on-chain poker table.
                    <em> Provably fair. Real stakes. Your keys, your chips.</em>
                  </p>
                </div>
                <div className="steps-preview">
                  {["Follow Royal Stacks on X (Twitter)", "Join our Telegram community", "Like & retweet our launch post", "Register your name & wallet"].map((text, i) => (
                    <div className="step-row" key={i}>
                      <div className="step-num">{i + 1}</div>
                      {text}
                    </div>
                  ))}
                </div>
                <button className="btn btn-primary" onClick={() => setStep(1)}>
                  <span>♠</span> Claim Your Seat
                </button>
              </>
            )}

            {/* ── STEPS 1–4: PROGRESS ── */}
            {step >= 1 && step <= 4 && (
              <>
                <div className="progress">
                  {STEPS.map((s, i) => {
                    const idx = i + 1;
                    const done = step > idx;
                    const active = step === idx;
                    return (
                      <div key={i} style={{ display: "flex", alignItems: "center", flex: 1 }}>
                        <div className="prog-step">
                          <div className={`prog-dot${done ? " done" : active ? " active" : ""}`}>
                            {done ? "✓" : s.icon}
                          </div>
                          <div className={`prog-label${active ? " active" : ""}`}>{s.label}</div>
                        </div>
                        {i < STEPS.length - 1 && (
                          <div className={`prog-line${done ? " done" : ""}`} />
                        )}
                      </div>
                    );
                  })}
                </div>

                {step === 1 && (
                  <>
                    <div className="social-icon-wrap"><div className="social-icon">𝕏</div></div>
                    <div className="step-title">Follow on <span style={{ color: "#FF0A54" }}>X</span></div>
                    <p className="step-subtitle">Stay updated on tournament launches, prize pools, and protocol upgrades.<br /><span>@RoyalStacksPoker</span></p>
                    <div className="btn-stack">
                      <a className="btn btn-primary" href="https://x.com/RoyalStacksPoker" target="_blank" rel="noopener noreferrer">𝕏 Follow @RoyalStacksPoker</a>
                      <button className="btn btn-ghost" onClick={() => setStep(2)}>✓ Already Following → Continue</button>
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="social-icon-wrap"><div className="social-icon">✈</div></div>
                    <div className="step-title">Join <span style={{ color: "#FF0A54" }}>Telegram</span></div>
                    <p className="step-subtitle">Join the inner circle — exclusive alpha drops, private tournaments, and early access to new tables.<br /><span>t.me/RoyalStacksPoker</span></p>
                    <div className="btn-stack">
                      <a className="btn btn-primary" href="https://t.me/RoyalStacksPoker" target="_blank" rel="noopener noreferrer">✈ Join Telegram Channel</a>
                      <button className="btn btn-ghost" onClick={() => setStep(3)}>✓ Already Joined → Continue</button>
                    </div>
                  </>
                )}

                {step === 3 && (
                  <>
                    <div className="step-title">Like & <span style={{ color: "#FF0A54" }}>Retweet</span></div>
                    <p className="step-subtitle">Amplify the signal. Spread the word about the most<br /><span>provably fair on-chain poker</span> on Mezo.</p>
                    <div className="tweet-mock">
                      <div className="tweet-header">
                        <div className="tweet-avatar">RS</div>
                        <div className="tweet-handle">
                          <strong>Royal Stacks</strong>
                          @RoyalStacksPoker
                        </div>
                      </div>
                      <div className="tweet-body">
                        🃏 Royal Stacks is live on Mezo Testnet.<br />
                        On-chain poker. Provably fair. Your keys, your chips.<br />
                        <span className="tag">#RoyalStacks #Mezo #OnChainPoker #DeFi</span>
                      </div>
                    </div>
                    <div className="btn-stack">
                      <a className="btn btn-primary" href="https://x.com/intent/retweet?tweet_id=TWEET_ID_HERE" target="_blank" rel="noopener noreferrer">🔁 Like & Retweet</a>
                      <button className="btn btn-ghost" onClick={() => setStep(4)}>✓ Done → Continue</button>
                    </div>
                  </>
                )}

                {step === 4 && (
                  <>
                    <div className="step-title">Register Your <span style={{ color: "#FF0A54" }}>Seat</span></div>
                    <p className="step-subtitle">Almost in. Enter your details to claim your spot and get your<br /><span>unique referral link</span> to climb the leaderboard.</p>
                    <div className="field">
                      <label className="field-label">Your Name / Handle</label>
                      <input className="field-input" type="text" placeholder="CryptoShark99" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} />
                    </div>
                    <div className="field">
                      <label className="field-label">Wallet Address (EVM)</label>
                      <input className="field-input" type="text" placeholder="0x..." value={wallet} onChange={(e) => setWallet(e.target.value)} maxLength={42} />
                    </div>
                    {refFromUrl && (
                      <div className="ref-note" style={{ marginBottom: "12px" }}>
                        <span>♠ Referred by: {refFromUrl}</span> — you're already getting bonus points!
                      </div>
                    )}
                    <button className="btn btn-primary" onClick={handleSubmit} disabled={!name.trim() || !wallet.trim() || submitting}>
                      {submitting ? "Dealing your hand..." : "♠ Join the Waitlist"}
                    </button>
                  </>
                )}
              </>
            )}

            {/* ── STEP 5: DONE + REDIRECT ── */}
            {step === 5 && (
              <>
                <div className="done-hero">
                  <span className="done-badge">🃏</span>
                  <div className="done-title">You're <span>In The Game</span></div>
                </div>

                <div style={{ marginBottom: "20px" }}>
                  <label className="field-label" style={{ marginBottom: "8px", display: "block" }}>Your Referral Link</label>
                  <div className="ref-box">
                    <span className="ref-code">{referralLink}</span>
                    <button className="copy-btn" onClick={copyLink}>{copied ? "✓ Copied!" : "Copy"}</button>
                  </div>
                  <div className="ref-note">
                    Share your link · Each referral climbs you up the leaderboard<br />
                    <span>Top 50 players get early access + exclusive tournament chips</span>
                  </div>
                </div>

                {/* Countdown to leaderboard */}
                <div className="countdown-ring">
                  <div className="countdown-number">{countdown}</div>
                  <span>Redirecting to leaderboard...</span>
                </div>

                <button
                  className="btn-leaderboard"
                  onClick={() => router.push("/leaderboard")}
                >
                  ♠ View Leaderboard Now →
                </button>

                <div className="divider" style={{ marginTop: "20px" }}>
                  <div className="divider-line" />
                  <div className="divider-text">Share on</div>
                  <div className="divider-line" />
                </div>

                <div style={{ display: "flex", gap: "10px" }}>
                  <a
                    className="btn btn-ghost"
                    style={{ flex: 1, fontSize: "10px" }}
                    href={`https://x.com/intent/tweet?text=${encodeURIComponent(`🃏 I just joined the @RoyalStacksPoker waitlist! On-chain poker on Mezo. Join me: ${referralLink} #RoyalStacks #Mezo`)}`}
                    target="_blank" rel="noopener noreferrer"
                  >
                    𝕏 Tweet It
                  </a>
                  <a
                    className="btn btn-ghost"
                    style={{ flex: 1, fontSize: "10px" }}
                    href={`https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent("🃏 Join me on Royal Stacks — on-chain poker on Mezo!")}`}
                    target="_blank" rel="noopener noreferrer"
                  >
                    ✈ Telegram
                  </a>
                </div>
              </>
            )}
          </div>
        </div>

        <div style={{ marginTop: "20px", fontFamily: "'Share Tech Mono', monospace", fontSize: "9px", letterSpacing: "2px", color: "rgba(255,255,255,0.15)", textTransform: "uppercase", textAlign: "center", position: "relative", zIndex: 2 }}>
          © 2026 Royal Stacks · Powered by Mezo Blockchain · Chain ID 31611
        </div>
      </div>
    </>
  );
}