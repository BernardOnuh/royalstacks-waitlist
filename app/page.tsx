"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import WaitlistPage from "@/pages/waitlist";

export default function Home() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("rs_leaderboard");
      if (stored) {
        const board = JSON.parse(stored);
        if (Array.isArray(board) && board.length > 0) {
          // User already registered — grab their code and send to leaderboard
          const myEntry = board.sort(
            (a: any, b: any) =>
              new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          )[0];
          router.replace(`/leaderboard?code=${myEntry.referral_code}`);
          return;
        }
      }
    } catch {}
    setChecking(false);
  }, [router]);

  if (checking) {
    // Brief splash while we check — matches your black theme
    return (
      <div style={{
        minHeight: "100vh",
        background: "#000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: "16px",
        fontFamily: "'Share Tech Mono', monospace",
      }}>
        <style>{`@import url('https://fonts.googleapis.com/css2?family=Audiowide&family=Share+Tech+Mono&display=swap');`}</style>
        <div style={{
          fontFamily: "'Audiowide', sans-serif",
          fontSize: "22px",
          letterSpacing: "3px",
          color: "#fff",
          textTransform: "uppercase",
        }}>
          ♠ ROYAL <span style={{ color: "#FF0A54", textShadow: "0 0 20px rgba(255,10,84,0.7)" }}>STACKS</span> ♠
        </div>
        <div style={{
          width: "24px", height: "24px",
          border: "2px solid rgba(255,10,84,0.2)",
          borderTopColor: "#FF0A54",
          borderRadius: "50%",
          animation: "spin 0.8s linear infinite",
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div>
      <WaitlistPage />
    </div>
  );
}