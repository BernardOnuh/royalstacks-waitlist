"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";

interface LeaderboardEntry {
  id: string;
  name: string;
  wallet: string;
  referral_code: string;
  referral_count: number;
  referred_by: string | null;
  created_at: string;
}

interface PokerCard {
  id: number; suit: string; rank: string;
  x: number; y: number; rotation: number; delay: number;
}

function generatePokerCards(count: number): PokerCard[] {
  const suits = ["♠", "♥", "♦", "♣"];
  const ranks = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    suit: suits[i % 4],
    rank: ranks[Math.floor(Math.random() * ranks.length)],
    x: Math.random() * 100,
    y: Math.random() * 100,
    rotation: Math.random() * 360,
    delay: Math.random() * 0.5,
  }));
}

function useCountUp(target: number, duration = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target === 0) return;
    let start = 0;
    const step = target / (duration / 16);
    const timer = setInterval(() => {
      start += step;
      if (start >= target) { setValue(target); clearInterval(timer); }
      else setValue(Math.floor(start));
    }, 16);
    return () => clearInterval(timer);
  }, [target, duration]);
  return value;
}

export default function LeaderboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const myCode = searchParams?.get("code") || "";

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<LeaderboardEntry | null>(null);
  const [pokerCards, setPokerCards] = useState<PokerCard[]>([]);
  const [filterType, setFilterType] = useState<"all" | "trending" | "recent">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [myEntry, setMyEntry] = useState<LeaderboardEntry | null>(null);
  const [revealed, setRevealed] = useState(false);

  const totalAnimated = useCountUp(totalCount);

  // Load my entry from localStorage if code not in URL
  useEffect(() => {
    setPokerCards(generatePokerCards(15));
    const stored = localStorage.getItem("rs_leaderboard");
    if (stored) {
      try {
        const board: LeaderboardEntry[] = JSON.parse(stored);
        if (myCode) {
          const found = board.find(e => e.referral_code === myCode);
          if (found) setMyEntry(found);
        } else {
          // grab the most recently joined entry as "mine"
          const latest = board.sort((a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )[0];
          if (latest) setMyEntry(latest);
        }
      } catch {}
    }
    setTimeout(() => setRevealed(true), 300);
  }, [myCode]);

  useEffect(() => { fetchLeaderboard(); }, [filterType]);

  const fetchLeaderboard = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error("Supabase is not configured");
      }

      let query = supabase
        .from("waitlist")
        .select("id, name, wallet, referral_code, referral_count, referred_by, created_at", { count: "exact" })
        .order("referral_count", { ascending: false })
        .limit(100);

      if (filterType === "trending") {
        const ago = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        query = query.gt("created_at", ago);
      } else if (filterType === "recent") {
        const ago = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        query = query.gt("created_at", ago);
      }

      const { data, error: sbErr, count } = await query;
      if (sbErr) throw sbErr;

      const entries = (data || []) as LeaderboardEntry[];
      setLeaderboard(entries);
      setTotalCount(count || entries.length);

      // update myEntry from live data if possible
      if (myCode) {
        const live = entries.find(e => e.referral_code === myCode);
        if (live) setMyEntry(live);
      } else if (myEntry) {
        const live = entries.find(e => e.referral_code === myEntry.referral_code);
        if (live) setMyEntry(live);
      }
    } catch (err) {
      console.error("Supabase error:", err);
      setError(err instanceof Error ? err.message : "Failed to load");
      // fallback
      const stored = localStorage.getItem("rs_leaderboard");
      if (stored) {
        try { setLeaderboard(JSON.parse(stored)); } catch {}
      }
    } finally {
      setLoading(false);
    }
  };

  const filteredLeaderboard = leaderboard.filter(e =>
    e.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.referral_code.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const myRank = myEntry
    ? filteredLeaderboard.findIndex(e => e.referral_code === myEntry.referral_code) + 1
    : 0;

  const myReferralLink = myEntry
    ? (typeof window !== "undefined" ? `${window.location.origin}/waitlist?ref=${myEntry.referral_code}` : "")
    : "";

  const copyLink = () => {
    if (!myReferralLink) return;
    navigator.clipboard.writeText(myReferralLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const getMedalEmoji = (rank: number) => {
    if (rank === 1) return "🥇";
    if (rank === 2) return "🥈";
    if (rank === 3) return "🥉";
    if (rank <= 10) return "⭐";
    if (rank <= 25) return "💎";
    return "♠";
  };

  const getTierLabel = (count: number) => {
    if (count >= 100) return { label: "🔥 LEGENDARY", color: "#FF6B00" };
    if (count >= 50)  return { label: "🚀 EPIC",      color: "#9B30FF" };
    if (count >= 25)  return { label: "⚡ RARE",       color: "#00D9FF" };
    if (count >= 10)  return { label: "✨ UNCOMMON",   color: "#FFD700" };
    if (count >= 1)   return { label: "♠ COMMON",     color: "#FF0A54" };
    return null;
  };

  const avatarColor = (code: string) => {
    const colors = ["#FF0A54", "#8B5CF6", "#00D9FF", "#FFD700", "#FF6B9D", "#00FF88"];
    return colors[code.charCodeAt(0) % colors.length];
  };

  const getRankChange = (rank: number) => {
    // Simulated — in production wire to a previous-rank snapshot
    if (rank <= 3) return "+🔥";
    if (rank <= 10) return "+2";
    return "–";
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Audiowide&family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&family=Electrolize&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        html, body {
          background: #000; font-family: 'Electrolize', sans-serif;
          color: #fff; min-height: 100vh; overflow-x: hidden;
        }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #000; }
        ::-webkit-scrollbar-thumb { background: rgba(255,10,84,0.4); }

        .lb-page { min-height: 100vh; position: relative; overflow-x: hidden; background: #000; }

        /* ── BG ── */
        .bg-orb { position: fixed; border-radius: 50%; pointer-events: none; z-index: 0; filter: blur(80px); animation: orbFloat ease-in-out infinite alternate; }
        .bg-orb-1 { width: 700px; height: 500px; top: -150px; left: -200px; background: radial-gradient(ellipse, rgba(255,10,84,0.22) 0%, transparent 70%); animation-duration: 9s; }
        .bg-orb-2 { width: 600px; height: 600px; bottom: -150px; right: -150px; background: radial-gradient(ellipse, rgba(120,0,255,0.18) 0%, transparent 70%); animation-duration: 12s; animation-delay: -5s; }
        .bg-orb-3 { width: 400px; height: 400px; top: 35%; left: 35%; background: radial-gradient(ellipse, rgba(255,10,84,0.07) 0%, transparent 70%); animation-duration: 7s; animation-delay: -3s; }
        @keyframes orbFloat { 0% { transform: translate(0,0) scale(1); } 100% { transform: translate(50px,40px) scale(1.12); } }

        .grid-bg { position: fixed; inset: 0; z-index: 0; pointer-events: none;
          background-image: repeating-linear-gradient(0deg, transparent, transparent 59px, rgba(255,10,84,0.05) 60px), repeating-linear-gradient(90deg, transparent, transparent 59px, rgba(255,10,84,0.05) 60px);
          animation: gridPulse 5s ease-in-out infinite alternate; }
        @keyframes gridPulse { 0% { opacity: 0.4; } 100% { opacity: 1; } }

        .vignette { position: fixed; inset: 0; z-index: 1; pointer-events: none; background: radial-gradient(ellipse at center, transparent 35%, rgba(0,0,0,0.8) 100%); }
        .scanlines { position: fixed; inset: 0; pointer-events: none; z-index: 999; background: repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(0,0,0,0.04) 3px, rgba(0,0,0,0.04) 4px); }

        .poker-card-bg { position: fixed; pointer-events: none; z-index: 0; font-family: 'Audiowide', sans-serif; user-select: none; animation: floatWobble ease-in-out infinite; }
        @keyframes floatWobble { 0%,100% { transform: translateY(0) rotate(var(--rot)); opacity: 0.03; } 50% { transform: translateY(-28px) rotate(calc(var(--rot) + 8deg)); opacity: 0.065; } }

        .streak { position: fixed; pointer-events: none; z-index: 0; height: 1px; background: linear-gradient(90deg, transparent, rgba(255,10,84,0.5), transparent); animation: streakMove linear infinite; }
        @keyframes streakMove { 0% { transform: translateX(-100vw); opacity: 0; } 10% { opacity: 1; } 90% { opacity: 1; } 100% { transform: translateX(100vw); opacity: 0; } }

        /* ── HEADER ── */
        .lb-header { position: relative; z-index: 10; padding: 36px 20px 24px; text-align: center; border-bottom: 1px solid rgba(255,10,84,0.2); backdrop-filter: blur(8px); }
        .back-btn { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 16px; font-family: 'Share Tech Mono', monospace; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: rgba(255,255,255,0.35); background: none; border: none; cursor: pointer; transition: color 0.2s; padding: 0; }
        .back-btn:hover { color: #FF0A54; }

        .lb-title { font-family: 'Audiowide', sans-serif; font-size: clamp(22px,5vw,38px); letter-spacing: 3px; margin-bottom: 4px; text-transform: uppercase; }
        .lb-title .accent { color: #FF0A54; text-shadow: 0 0 24px rgba(255,10,84,0.8); }
        .lb-subtitle { font-size: 10px; color: rgba(255,255,255,0.3); letter-spacing: 2px; text-transform: uppercase; }

        .lb-stats-row { display: flex; justify-content: center; gap: 32px; margin: 16px 0; flex-wrap: wrap; }
        .lb-stat { text-align: center; }
        .lb-stat-val { font-family: 'Audiowide', sans-serif; font-size: 22px; color: #FF0A54; text-shadow: 0 0 16px rgba(255,10,84,0.5); }
        .lb-stat-label { font-family: 'Share Tech Mono', monospace; font-size: 8px; color: rgba(255,255,255,0.25); letter-spacing: 2px; text-transform: uppercase; margin-top: 2px; }

        .filter-tabs { display: flex; gap: 8px; justify-content: center; margin-top: 16px; flex-wrap: wrap; }
        .tab-btn { padding: 8px 18px; border: 1px solid rgba(255,10,84,0.3); background: transparent; color: rgba(255,255,255,0.4); font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 1px; text-transform: uppercase; cursor: pointer; transition: all 0.25s; clip-path: polygon(4px 0%, 100% 0%, calc(100% - 4px) 100%, 0% 100%); }
        .tab-btn.active { background: #FF0A54; border-color: #FF0A54; color: #fff; box-shadow: 0 0 20px rgba(255,10,84,0.5); }
        .tab-btn:hover:not(.active) { border-color: rgba(255,10,84,0.6); color: #FF0A54; }

        .search-box { max-width: 500px; margin: 16px auto 0; padding: 0 20px; }
        .search-input { width: 100%; background: rgba(255,10,84,0.04); border: 1px solid rgba(255,10,84,0.22); color: #fff; font-family: 'Electrolize', sans-serif; font-size: 13px; padding: 11px 16px; outline: none; transition: all 0.3s; clip-path: polygon(6px 0%, 100% 0%, calc(100% - 6px) 100%, 0% 100%); }
        .search-input::placeholder { color: rgba(255,255,255,0.18); }
        .search-input:focus { border-color: rgba(255,10,84,0.55); background: rgba(255,10,84,0.07); box-shadow: 0 0 20px rgba(255,10,84,0.12); }

        /* ── MY POSITION CARD ── */
        .my-position-wrap { max-width: 900px; margin: 20px auto; padding: 0 20px; position: relative; z-index: 2; }
        .my-position-card {
          background: linear-gradient(135deg, rgba(255,10,84,0.12) 0%, rgba(120,0,255,0.08) 100%);
          border: 1px solid rgba(255,10,84,0.45);
          padding: 20px 24px;
          clip-path: polygon(10px 0%, 100% 0%, calc(100% - 10px) 100%, 0% 100%);
          position: relative; overflow: hidden;
          animation: cardReveal 0.6s cubic-bezier(0.22,1,0.36,1) both;
        }
        @keyframes cardReveal { from { opacity: 0; transform: translateY(-12px) scale(0.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        .my-position-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, transparent 5%, #FF0A54 40%, rgba(255,80,140,0.6) 60%, #FF0A54 80%, transparent 95%); }
        .my-position-card::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(45deg, transparent, transparent 8px, rgba(255,10,84,0.015) 8px, rgba(255,10,84,0.015) 16px); pointer-events: none; }

        .my-pos-header { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; }
        .my-pos-badge { font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 2px; color: #FF0A54; background: rgba(255,10,84,0.12); border: 1px solid rgba(255,10,84,0.3); padding: 3px 10px; text-transform: uppercase; animation: badgePulse 2s ease-in-out infinite; }
        @keyframes badgePulse { 0%,100% { box-shadow: 0 0 6px rgba(255,10,84,0.2); } 50% { box-shadow: 0 0 16px rgba(255,10,84,0.5); } }
        .my-pos-live { font-family: 'Share Tech Mono', monospace; font-size: 8px; letter-spacing: 1px; color: rgba(255,255,255,0.25); display: flex; align-items: center; gap: 5px; }
        .live-dot { width: 5px; height: 5px; border-radius: 50%; background: #00FF88; box-shadow: 0 0 6px #00FF88; animation: livePulse 1.5s ease-out infinite; }
        @keyframes livePulse { 0% { box-shadow: 0 0 0 0 rgba(0,255,136,0.7); } 100% { box-shadow: 0 0 0 8px rgba(0,255,136,0); } }

        .my-pos-body { display: grid; grid-template-columns: auto 1fr auto; gap: 20px; align-items: center; }
        .my-rank-display { text-align: center; }
        .my-rank-number { font-family: 'Audiowide', sans-serif; font-size: 42px; line-height: 1; color: #FF0A54; text-shadow: 0 0 30px rgba(255,10,84,0.7); animation: rankGlow 2s ease-in-out infinite alternate; }
        @keyframes rankGlow { 0% { text-shadow: 0 0 20px rgba(255,10,84,0.5); } 100% { text-shadow: 0 0 40px rgba(255,10,84,1), 0 0 60px rgba(255,10,84,0.4); } }
        .my-rank-label { font-family: 'Share Tech Mono', monospace; font-size: 8px; letter-spacing: 2px; color: rgba(255,255,255,0.25); text-transform: uppercase; margin-top: 4px; }

        .my-info { min-width: 0; }
        .my-name { font-family: 'Audiowide', sans-serif; font-size: 18px; color: #fff; margin-bottom: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .my-code { font-family: 'Share Tech Mono', monospace; font-size: 10px; color: rgba(255,10,84,0.6); letter-spacing: 2px; margin-bottom: 8px; }
        .my-tier { display: inline-flex; align-items: center; gap: 6px; font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 1px; padding: 3px 10px; background: rgba(255,10,84,0.1); border: 1px solid rgba(255,10,84,0.25); }

        .my-refs-display { text-align: center; flex-shrink: 0; }
        .my-refs-number { font-family: 'Audiowide', sans-serif; font-size: 36px; color: #FF0A54; text-shadow: 0 0 20px rgba(255,10,84,0.6); line-height: 1; }
        .my-refs-label { font-family: 'Share Tech Mono', monospace; font-size: 8px; letter-spacing: 2px; color: rgba(255,255,255,0.2); text-transform: uppercase; margin-top: 4px; }

        .my-ref-link-wrap { margin-top: 16px; padding-top: 14px; border-top: 1px solid rgba(255,10,84,0.15); }
        .ref-link-label { font-family: 'Share Tech Mono', monospace; font-size: 8px; letter-spacing: 2px; color: rgba(255,255,255,0.3); text-transform: uppercase; margin-bottom: 8px; }
        .ref-link-row { display: flex; gap: 8px; align-items: center; }
        .ref-link-text { flex: 1; background: rgba(0,0,0,0.4); border: 1px solid rgba(255,10,84,0.25); padding: 9px 12px; font-family: 'Share Tech Mono', monospace; font-size: 11px; color: #FF0A54; letter-spacing: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; clip-path: polygon(4px 0%, 100% 0%, calc(100% - 4px) 100%, 0% 100%); }
        .copy-btn { background: #FF0A54; border: none; color: #fff; font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 1px; padding: 9px 18px; cursor: pointer; text-transform: uppercase; transition: all 0.2s; white-space: nowrap; clip-path: polygon(4px 0%, 100% 0%, calc(100% - 4px) 100%, 0% 100%); flex-shrink: 0; }
        .copy-btn:hover { box-shadow: 0 0 24px rgba(255,10,84,0.6); }
        .copy-btn.copied { background: #00C86A; box-shadow: 0 0 20px rgba(0,200,106,0.5); }

        .share-row { display: flex; gap: 8px; margin-top: 10px; }
        .share-btn { flex: 1; padding: 8px; background: transparent; border: 1px solid rgba(255,255,255,0.1); color: rgba(255,255,255,0.4); font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 1px; cursor: pointer; text-transform: uppercase; transition: all 0.2s; text-align: center; text-decoration: none; display: flex; align-items: center; justify-content: center; gap: 5px; }
        .share-btn:hover { border-color: rgba(255,10,84,0.5); color: #FF0A54; background: rgba(255,10,84,0.06); }

        /* ── CONTAINER ── */
        .lb-container { max-width: 900px; margin: 0 auto; padding: 0 20px 20px; position: relative; z-index: 2; }

        /* Loading */
        .lb-loading { text-align: center; padding: 60px 20px; }
        .spinner { display: inline-block; width: 28px; height: 28px; border: 2px solid rgba(255,10,84,0.2); border-top-color: #FF0A54; border-radius: 50%; animation: spin 0.8s linear infinite; margin-bottom: 14px; }
        @keyframes spin { to { transform: rotate(360deg); } }
        .lb-loading p { font-family: 'Share Tech Mono', monospace; font-size: 11px; color: rgba(255,255,255,0.3); letter-spacing: 2px; }

        /* Error */
        .lb-error { background: rgba(255,10,84,0.07); border: 1px solid rgba(255,10,84,0.3); padding: 20px; text-align: center; margin: 20px 0; }
        .lb-error p { font-size: 12px; color: rgba(255,255,255,0.45); margin-bottom: 12px; }
        .retry-btn { background: #FF0A54; color: #fff; border: none; padding: 8px 18px; font-family: 'Share Tech Mono', monospace; font-size: 10px; letter-spacing: 1px; cursor: pointer; transition: all 0.2s; }
        .retry-btn:hover { box-shadow: 0 0 20px rgba(255,10,84,0.5); }

        /* Section label */
        .section-label { display: flex; align-items: center; gap: 12px; margin: 20px 0 12px; font-family: 'Share Tech Mono', monospace; font-size: 9px; letter-spacing: 3px; color: rgba(255,10,84,0.5); text-transform: uppercase; }
        .section-label::before, .section-label::after { content: ''; flex: 1; height: 1px; background: rgba(255,10,84,0.15); }

        /* Podium */
        .podium { display: grid; grid-template-columns: 1fr 1.1fr 1fr; gap: 10px; margin-bottom: 8px; align-items: end; }
        .podium-card { padding: 20px 10px; text-align: center; background: rgba(8,4,12,0.85); border: 1px solid rgba(255,10,84,0.18); clip-path: polygon(8px 0%, 100% 0%, calc(100% - 8px) 100%, 0% 100%); transition: all 0.3s; cursor: pointer; position: relative; overflow: hidden; animation: podiumRise 0.7s cubic-bezier(0.22,1,0.36,1) both; }
        .podium-card:nth-child(1) { animation-delay: 0.1s; }
        .podium-card:nth-child(2) { animation-delay: 0s; }
        .podium-card:nth-child(3) { animation-delay: 0.2s; }
        @keyframes podiumRise { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        .podium-card:hover { transform: translateY(-5px); }
        .podium-card.p1 { border-color: rgba(255,215,0,0.6); background: linear-gradient(180deg, rgba(255,215,0,0.12) 0%, rgba(8,4,12,0.95) 100%); box-shadow: 0 0 30px rgba(255,215,0,0.12); }
        .podium-card.p2 { border-color: rgba(192,192,192,0.4); }
        .podium-card.p3 { border-color: rgba(205,127,50,0.4); }
        .podium-card::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; }
        .podium-card.p1::before { background: linear-gradient(90deg, transparent, #FFD700, transparent); }
        .podium-card.p2::before { background: linear-gradient(90deg, transparent, #C0C0C0, transparent); }
        .podium-card.p3::before { background: linear-gradient(90deg, transparent, #CD7F32, transparent); }

        .is-me-tag { position: absolute; top: 6px; right: 6px; font-family: 'Share Tech Mono', monospace; font-size: 7px; letter-spacing: 1px; background: #FF0A54; color: #fff; padding: 2px 6px; text-transform: uppercase; animation: mePulse 1.5s ease-in-out infinite; }
        @keyframes mePulse { 0%,100% { opacity: 1; } 50% { opacity: 0.6; } }

        .podium-medal { font-size: 26px; display: block; margin-bottom: 8px; }
        .podium-avatar { width: 50px; height: 50px; border-radius: 50%; background: var(--col); border: 2px solid rgba(255,255,255,0.12); display: flex; align-items: center; justify-content: center; font-family: 'Audiowide', sans-serif; font-size: 15px; color: #fff; margin: 0 auto 8px; }
        .podium-name { font-size: 10px; color: #fff; margin-bottom: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .podium-refs { font-family: 'Audiowide', sans-serif; font-size: 20px; color: #FF0A54; }
        .podium-refs-label { font-family: 'Share Tech Mono', monospace; font-size: 7px; color: rgba(255,255,255,0.2); text-transform: uppercase; letter-spacing: 1px; }

        /* List */
        .lb-list { display: flex; flex-direction: column; gap: 5px; }
        .lb-row { display: grid; grid-template-columns: 40px 1fr; gap: 10px; padding: 10px 14px; background: rgba(8,4,12,0.55); border: 1px solid rgba(255,10,84,0.1); transition: all 0.22s; cursor: pointer; position: relative; overflow: hidden; animation: slideIn 0.35s ease-out both; }
        @keyframes slideIn { from { opacity: 0; transform: translateX(-12px); } to { opacity: 1; transform: translateX(0); } }
        .lb-row:hover { background: rgba(255,10,84,0.07); border-color: rgba(255,10,84,0.3); transform: translateX(4px); }
        .lb-row.is-mine { border-color: rgba(255,10,84,0.4); background: rgba(255,10,84,0.08); }
        .lb-row::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(255,10,84,0.07) 0%, transparent 50%); opacity: 0; transition: opacity 0.25s; pointer-events: none; }
        .lb-row:hover::before { opacity: 1; }

        .rank-badge { display: flex; align-items: center; justify-content: center; font-family: 'Audiowide', sans-serif; font-size: 11px; color: rgba(255,255,255,0.25); }
        .row-content { display: grid; grid-template-columns: 40px 1fr auto auto; gap: 10px; align-items: center; min-width: 0; }
        .user-avatar { width: 40px; height: 40px; border-radius: 50%; background: var(--col); border: 2px solid rgba(255,255,255,0.07); display: flex; align-items: center; justify-content: center; font-family: 'Audiowide', sans-serif; font-size: 13px; color: #fff; flex-shrink: 0; }
        .user-info { min-width: 0; }
        .user-name { font-size: 12px; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-bottom: 2px; }
        .user-code { font-family: 'Share Tech Mono', monospace; font-size: 9px; color: rgba(255,10,84,0.45); letter-spacing: 1px; }
        .tier-badge { font-family: 'Share Tech Mono', monospace; font-size: 7px; letter-spacing: 1px; padding: 2px 7px; background: rgba(255,10,84,0.08); border: 1px solid rgba(255,10,84,0.18); white-space: nowrap; color: rgba(255,255,255,0.5); }
        .ref-count { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
        .ref-number { font-family: 'Audiowide', sans-serif; font-size: 15px; color: #FF0A54; text-shadow: 0 0 8px rgba(255,10,84,0.4); }
        .ref-label { font-family: 'Share Tech Mono', monospace; font-size: 7px; letter-spacing: 1px; color: rgba(255,255,255,0.18); text-transform: uppercase; }

        .rank-group-header { display: flex; align-items: center; gap: 12px; margin: 18px 0 8px; padding: 0 4px; font-family: 'Share Tech Mono', monospace; font-size: 8px; letter-spacing: 2px; color: rgba(255,10,84,0.35); text-transform: uppercase; }
        .rank-group-header::before, .rank-group-header::after { content: ''; flex: 1; height: 1px; background: rgba(255,10,84,0.1); }

        /* Modal */
        .modal-overlay { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.88); backdrop-filter: blur(8px); z-index: 100; align-items: center; justify-content: center; padding: 20px; }
        .modal-overlay.active { display: flex; animation: fadeIn 0.2s ease-out; }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        .modal { background: rgba(8,4,12,0.99); border: 1px solid rgba(255,10,84,0.35); padding: 28px 24px; max-width: 460px; width: 100%; clip-path: polygon(12px 0%, 100% 0%, calc(100% - 12px) 100%, 0% 100%); animation: modalUp 0.28s cubic-bezier(0.22,1,0.36,1); position: relative; }
        @keyframes modalUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        .modal::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 2px; background: linear-gradient(90deg, transparent, #FF0A54, transparent); }
        .modal-header { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,10,84,0.13); }
        .modal-avatar { width: 56px; height: 56px; border-radius: 50%; background: var(--col); border: 2px solid rgba(255,10,84,0.5); display: flex; align-items: center; justify-content: center; font-family: 'Audiowide', sans-serif; font-size: 20px; color: #fff; flex-shrink: 0; }
        .modal-user-info h3 { font-family: 'Audiowide', sans-serif; font-size: 16px; letter-spacing: 1px; margin-bottom: 3px; }
        .modal-user-info p { font-family: 'Share Tech Mono', monospace; font-size: 9px; color: rgba(255,10,84,0.55); letter-spacing: 1px; }
        .modal-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 14px; }
        .stat-box { background: rgba(255,10,84,0.06); border: 1px solid rgba(255,10,84,0.15); padding: 10px; text-align: center; }
        .stat-value { font-family: 'Audiowide', sans-serif; font-size: 18px; color: #FF0A54; margin-bottom: 3px; }
        .stat-label { font-family: 'Share Tech Mono', monospace; font-size: 7px; letter-spacing: 1px; color: rgba(255,255,255,0.22); text-transform: uppercase; }
        .modal-close { position: absolute; top: 16px; right: 16px; font-size: 16px; background: none; border: none; color: rgba(255,255,255,0.3); cursor: pointer; transition: color 0.2s; }
        .modal-close:hover { color: #FF0A54; }

        /* Footer */
        .lb-footer { text-align: center; padding: 24px; font-family: 'Share Tech Mono', monospace; font-size: 8px; letter-spacing: 2px; color: rgba(255,255,255,0.1); text-transform: uppercase; position: relative; z-index: 2; }

        /* Empty state */
        .empty-state { text-align: center; padding: 50px 20px; }
        .empty-state p { font-family: 'Share Tech Mono', monospace; font-size: 11px; color: rgba(255,255,255,0.25); letter-spacing: 1px; line-height: 2; }

        @media (max-width: 600px) {
          .my-pos-body { grid-template-columns: auto 1fr; }
          .my-refs-display { display: none; }
          .podium { grid-template-columns: 1fr 1.05fr 1fr; gap: 6px; }
          .podium-card { padding: 14px 6px; }
          .row-content { grid-template-columns: 38px 1fr auto; }
          .tier-badge { display: none; }
          .lb-stats-row { gap: 20px; }
          .modal-stats { grid-template-columns: 1fr 1fr; }
        }
      `}</style>

      <div className="scanlines" />
      <div className="grid-bg" />
      <div className="vignette" />
      <div className="bg-orb bg-orb-1" />
      <div className="bg-orb bg-orb-2" />
      <div className="bg-orb bg-orb-3" />

      {[12, 45, 75].map((top, i) => (
        <div key={i} className="streak" style={{ top: `${top}%`, width: `${20 + i * 18}%`, animationDuration: `${8 + i * 3}s`, animationDelay: `${i * 3}s` }} />
      ))}

      {pokerCards.map((card) => (
        <div key={card.id} className="poker-card-bg"
          style={{ left: `${card.x}%`, top: `${card.y}%`, "--rot": `${card.rotation}deg`, animationDuration: `${7 + card.delay * 10}s`, animationDelay: `${card.delay * -9}s` } as React.CSSProperties}>
          <div style={{ fontSize: "52px", lineHeight: 1, color: card.suit === "♥" || card.suit === "♦" ? "#FF0A54" : "#fff" }}>
            {card.suit}<br />{card.rank}
          </div>
        </div>
      ))}

      <div className="lb-page">
        {/* ── HEADER ── */}
        <div className="lb-header">
          <button className="back-btn" onClick={() => router.push("/waitlist")}>← Back to Waitlist</button>
          <h1 className="lb-title">♠ THE <span className="accent">ROYAL STACKS</span> ♠</h1>
          <p className="lb-subtitle">Referral Leaderboard · Mezo Testnet</p>

          <div className="lb-stats-row">
            <div className="lb-stat">
              <div className="lb-stat-val">{totalAnimated}</div>
              <div className="lb-stat-label">Players In</div>
            </div>
            <div className="lb-stat">
              <div className="lb-stat-val">
                {leaderboard.reduce((s, e) => s + e.referral_count, 0)}
              </div>
              <div className="lb-stat-label">Total Referrals</div>
            </div>
            <div className="lb-stat">
              <div className="lb-stat-val">
                {leaderboard[0]?.referral_count ?? 0}
              </div>
              <div className="lb-stat-label">Top Score</div>
            </div>
          </div>

          <div className="filter-tabs">
            {(["all", "trending", "recent"] as const).map((f) => (
              <button key={f} className={`tab-btn ${filterType === f ? "active" : ""}`} onClick={() => setFilterType(f)}>
                {f === "all" ? "♠ All Time" : f === "trending" ? "🚀 Trending (7d)" : "⚡ Recent (24h)"}
              </button>
            ))}
          </div>

          <div className="search-box">
            <input className="search-input" type="text" placeholder="Search player or referral code..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
          </div>
        </div>

        {/* ── MY POSITION CARD ── */}
        {myEntry && (
          <div className="my-position-wrap">
            <div className="my-position-card">
              <div className="my-pos-header">
                <div className="my-pos-badge">♠ Your Position</div>
                <div className="my-pos-live"><span className="live-dot" /> Live</div>
              </div>

              <div className="my-pos-body">
                <div className="my-rank-display">
                  <div className="my-rank-number">#{myRank || "—"}</div>
                  <div className="my-rank-label">Rank</div>
                </div>

                <div className="my-info">
                  <div className="my-name">{myEntry.name}</div>
                  <div className="my-code">{myEntry.referral_code}</div>
                  {(() => {
                    const tier = getTierLabel(myEntry.referral_count);
                    return tier ? <div className="my-tier" style={{ color: tier.color, borderColor: tier.color + "44" }}>{tier.label}</div> : null;
                  })()}
                </div>

                <div className="my-refs-display">
                  <div className="my-refs-number">{myEntry.referral_count}</div>
                  <div className="my-refs-label">Referrals</div>
                </div>
              </div>

              <div className="my-ref-link-wrap">
                <div className="ref-link-label">Your Referral Link — Share & Climb</div>
                <div className="ref-link-row">
                  <div className="ref-link-text">{myReferralLink}</div>
                  <button className={`copy-btn ${copied ? "copied" : ""}`} onClick={copyLink}>
                    {copied ? "✓ Copied!" : "Copy Link"}
                  </button>
                </div>
                <div className="share-row">
                  <a className="share-btn" href={`https://x.com/intent/tweet?text=${encodeURIComponent(`🃏 I'm rank #${myRank} on @RoyalStacksPoker! On-chain poker on Mezo. Join me: ${myReferralLink} #RoyalStacks #Mezo`)}`} target="_blank" rel="noopener noreferrer">
                    𝕏 Tweet Your Rank
                  </a>
                  <a className="share-btn" href={`https://t.me/share/url?url=${encodeURIComponent(myReferralLink)}&text=${encodeURIComponent(`🃏 Join me on Royal Stacks — I'm rank #${myRank}!`)}`} target="_blank" rel="noopener noreferrer">
                    ✈ Telegram
                  </a>
                  <a className="share-btn" href={`https://warpcast.com/~/compose?text=${encodeURIComponent(`🃏 Royal Stacks on-chain poker — I'm rank #${myRank}! ${myReferralLink}`)}`} target="_blank" rel="noopener noreferrer">
                    🟣 Farcaster
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="lb-container">
          {loading && (
            <div className="lb-loading">
              <div className="spinner" />
              <p>Shuffling the deck...</p>
            </div>
          )}

          {error && !loading && (
            <div className="lb-error">
              <p>⚠️ {error} — showing cached data</p>
              <button className="retry-btn" onClick={fetchLeaderboard}>↺ Retry</button>
            </div>
          )}

          {!loading && filteredLeaderboard.length === 0 && (
            <div className="empty-state">
              <p>No players found yet.<br />Be the first to deal in. 🃏</p>
            </div>
          )}

          {!loading && filteredLeaderboard.length > 0 && (
            <>
              <div className="section-label">Top Players</div>

              {/* Podium — shown even for 1–2 entries */}
              <div className="podium" style={{ gridTemplateColumns: filteredLeaderboard.length === 1 ? "1fr" : filteredLeaderboard.length === 2 ? "1fr 1fr" : "1fr 1.1fr 1fr" }}>
                {filteredLeaderboard.slice(0, 3).map((entry, i) => {
                  const medals = ["🥇", "🥈", "🥉"];
                  const initials = entry.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
                  const isMe = myEntry?.referral_code === entry.referral_code;
                  return (
                    <div key={entry.referral_code} className={`podium-card p${i + 1}`} onClick={() => setSelectedUser(entry)}>
                      {isMe && <div className="is-me-tag">You</div>}
                      <span className="podium-medal">{medals[i]}</span>
                      <div className="podium-avatar" style={{ "--col": avatarColor(entry.referral_code) } as React.CSSProperties}>{initials}</div>
                      <div className="podium-name">{entry.name}</div>
                      <div className="podium-refs">{entry.referral_count}</div>
                      <div className="podium-refs-label">Referrals</div>
                    </div>
                  );
                })}
              </div>

              {/* Rows 4+ */}
              {filteredLeaderboard.length > 3 && (
                <>
                  <div className="section-label">Full Rankings</div>
                  <div className="lb-list">
                    {filteredLeaderboard.slice(3).map((entry, index) => {
                      const rank = index + 4;
                      const showGroupHeader = rank === 11 || rank === 26 || rank === 51;
                      const initials = entry.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
                      const tier = getTierLabel(entry.referral_count);
                      const isMe = myEntry?.referral_code === entry.referral_code;
                      return (
                        <div key={entry.referral_code}>
                          {showGroupHeader && (
                            <div className="rank-group-header">
                              {rank === 11 ? "Top 25" : rank === 26 ? "Top 50" : "Rising Players"}
                            </div>
                          )}
                          <div className={`lb-row ${isMe ? "is-mine" : ""}`} onClick={() => setSelectedUser(entry)} style={{ animationDelay: `${Math.min(index * 0.03, 0.5)}s` }}>
                            <div className="rank-badge">
                              {isMe ? <span style={{ color: "#FF0A54", fontSize: "9px" }}>YOU</span> : `#${rank}`}
                            </div>
                            <div className="row-content">
                              <div className="user-avatar" style={{ "--col": avatarColor(entry.referral_code) } as React.CSSProperties}>{initials}</div>
                              <div className="user-info">
                                <div className="user-name">{entry.name}{isMe && <span style={{ color: "#FF0A54", fontSize: "8px", marginLeft: "6px" }}>← You</span>}</div>
                                <div className="user-code">{entry.referral_code}</div>
                              </div>
                              {tier && <div className="tier-badge" style={{ color: tier.color, borderColor: tier.color + "33" }}>{tier.label}</div>}
                              <div className="ref-count">
                                <div className="ref-number">{entry.referral_count}</div>
                                <div className="ref-label">Refs</div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="lb-footer">© 2026 Royal Stacks · Mezo Blockchain · Chain ID 31611 · Provably Fair</div>
      </div>

      {/* ── MODAL ── */}
      <div className={`modal-overlay ${selectedUser ? "active" : ""}`} onClick={() => setSelectedUser(null)}>
        {selectedUser && (() => {
          const rank = filteredLeaderboard.findIndex(e => e.referral_code === selectedUser.referral_code) + 1;
          const tier = getTierLabel(selectedUser.referral_count);
          const initials = selectedUser.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
          const isMe = myEntry?.referral_code === selectedUser.referral_code;
          return (
            <div className="modal" onClick={e => e.stopPropagation()}>
              <button className="modal-close" onClick={() => setSelectedUser(null)}>✕</button>
              <div className="modal-header">
                <div className="modal-avatar" style={{ "--col": avatarColor(selectedUser.referral_code) } as React.CSSProperties}>{initials}</div>
                <div className="modal-user-info">
                  <h3>{selectedUser.name}{isMe && <span style={{ color: "#FF0A54", fontSize: "10px", marginLeft: "8px" }}>← You</span>}</h3>
                  <p style={{ marginBottom: "4px" }}>{selectedUser.referral_code}</p>
                  <p style={{ color: "rgba(255,255,255,0.25)" }}>Rank #{rank} · {getMedalEmoji(rank)}</p>
                  {tier && <p style={{ color: tier.color, marginTop: "3px" }}>{tier.label}</p>}
                </div>
              </div>

              <div className="modal-stats">
                <div className="stat-box">
                  <div className="stat-value">{selectedUser.referral_count}</div>
                  <div className="stat-label">Referrals</div>
                </div>
                <div className="stat-box">
                  <div className="stat-value">#{rank}</div>
                  <div className="stat-label">Rank</div>
                </div>
                <div className="stat-box">
                  <div className="stat-value">{getMedalEmoji(rank)}</div>
                  <div className="stat-label">Medal</div>
                </div>
              </div>

              <div style={{ background: "rgba(255,10,84,0.05)", padding: "10px 12px", marginBottom: "12px", borderLeft: "2px solid #FF0A54" }}>
                <p style={{ fontSize: "9px", color: "rgba(255,255,255,0.4)", lineHeight: 1.7 }}>
                  <strong style={{ color: "rgba(255,255,255,0.6)" }}>Wallet</strong><br />
                  <code style={{ fontSize: "9px", color: "#FF0A54", wordBreak: "break-all" }}>{selectedUser.wallet}</code>
                </p>
              </div>
              <p style={{ fontSize: "8px", color: "rgba(255,255,255,0.2)", textAlign: "center", fontFamily: "'Share Tech Mono', monospace", letterSpacing: "1px" }}>
                Joined {new Date(selectedUser.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
              </p>
            </div>
          );
        })()}
      </div>
    </>
  );
}