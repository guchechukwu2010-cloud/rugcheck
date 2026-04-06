"use client";

import { useState, useCallback, useEffect } from "react";
import { ScoreResult, RiskFactor } from "@/lib/score";

// ─── Types ────────────────────────────────────────────────────────────────────
interface TokenInfo {
  name: string;
  symbol: string;
  price: string | null;
  priceChange24h: number | null;
  liquidity: number | null;
  volume24h: number | null;
  totalSupply: string | null;
  buyTax: string | null;
  sellTax: string | null;
}

interface Holder {
  rank: number;
  address: string;
  percent: string;
  isContract: boolean;
}

interface LiquidityInfo {
  locked: boolean;
  unlockDate?: string;
}

interface CheckResult {
  address: string;
  token: TokenInfo;
  score: ScoreResult;
  liquidityInfo: LiquidityInfo;
  holders: Holder[];
}

interface RateLimitInfo {
  allowed: boolean;
  remaining: number;
  limit: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatUSD(n: number | null): string {
  if (!n) return "N/A";
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

function shortAddr(addr: string): string {
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

const CHAINS = [
  { id: "1", name: "Ethereum", short: "ETH" },
  { id: "56", name: "BNB Chain", short: "BSC" },
  { id: "137", name: "Polygon", short: "MATIC" },
  { id: "42161", name: "Arbitrum", short: "ARB" },
  { id: "8453", name: "Base", short: "BASE" },
];

// ─── Score Circle ─────────────────────────────────────────────────────────────
function ScoreCircle({ score, label, color }: { score: number; label: string; color: string }) {
  const r = 80;
  const circ = 2 * Math.PI * r;
  const dash = circ - (score / 100) * circ;

  return (
    <div className="relative flex items-center justify-center">
      <svg width="220" height="220" viewBox="0 0 220 220">
        {/* Track */}
        <circle cx="110" cy="110" r={r} fill="none" stroke="#1e2530" strokeWidth="12" />
        {/* Progress */}
        <circle
          cx="110"
          cy="110"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dash}
          className="score-ring"
          style={{ transition: "stroke-dashoffset 1s ease, stroke 0.5s ease" }}
        />
        {/* Glow filter */}
        <defs>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" result="coloredBlur" />
            <feMerge>
              <feMergeNode in="coloredBlur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle
          cx="110"
          cy="110"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeDasharray={circ}
          strokeDashoffset={dash}
          className="score-ring"
          filter="url(#glow)"
          opacity="0.6"
          style={{ transition: "stroke-dashoffset 1s ease, stroke 0.5s ease" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span
          className="font-display text-6xl font-800 leading-none"
          style={{ color, fontWeight: 800, fontFamily: "'Syne', sans-serif" }}
        >
          {score}
        </span>
        <span className="text-xs tracking-[0.25em] mt-1 font-mono uppercase" style={{ color }}>
          {label}
        </span>
      </div>
    </div>
  );
}

// ─── Risk Card ────────────────────────────────────────────────────────────────
function RiskCard({ factor }: { factor: RiskFactor }) {
  const severityColors: Record<string, string> = {
    critical: "#ff3366",
    high: "#ff6b35",
    medium: "#ffb800",
    low: "#94a3b8",
  };

  const color = factor.triggered ? severityColors[factor.severity] : "#00ff87";
  const icon = factor.triggered ? "⚠" : "✓";

  return (
    <div
      className="risk-card rounded-xl border p-4 relative overflow-hidden"
      style={{
        background: factor.triggered
          ? `linear-gradient(135deg, rgba(${factor.severity === "critical" ? "255,51,102" : factor.severity === "high" ? "255,107,53" : "255,184,0"}, 0.05) 0%, #0f1318 100%)`
          : "linear-gradient(135deg, rgba(0,255,135,0.03) 0%, #0f1318 100%)",
        borderColor: factor.triggered ? `${color}33` : "#1e2530",
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold"
          style={{ background: `${color}22`, color }}
        >
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-display font-600 text-sm" style={{ fontFamily: "'Syne', sans-serif" }}>
              {factor.label}
            </span>
            {factor.triggered && (
              <span
                className="text-xs px-2 py-0.5 rounded-full font-mono uppercase tracking-wider flex-shrink-0"
                style={{ background: `${color}22`, color, borderColor: `${color}44`, border: "1px solid" }}
              >
                {factor.severity}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">{factor.explanation}</p>
          {factor.value !== undefined && factor.value !== null && (
            <div className="mt-2 font-mono text-xs" style={{ color: `${color}cc` }}>
              {typeof factor.value === "boolean"
                ? factor.value
                  ? "Detected"
                  : "Not detected"
                : String(factor.value)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Premium Modal ────────────────────────────────────────────────────────────
function PremiumModal({ onClose, onVerified }: { onClose: () => void; onVerified: () => void }) {
  const [txHash, setTxHash] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const walletAddress = process.env.NEXT_PUBLIC_PREMIUM_WALLET ?? "0xYourWalletAddressHere";

  async function verify() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash }),
      });
      const data = await res.json();
      if (data.verified) {
        localStorage.setItem("premium", "1");
        onVerified();
      } else {
        setError(data.error ?? "Verification failed");
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#1e2530] bg-[#0f1318] p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-xl font-700" style={{ fontFamily: "'Syne', sans-serif" }}>
            Unlock Premium
          </h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300 text-xl">✕</button>
        </div>

        <div className="mb-6 p-4 rounded-xl border border-[#1e2530] bg-[#090b0f]">
          <div className="text-xs text-slate-500 mb-1 font-mono uppercase tracking-wider">Send exactly</div>
          <div className="text-3xl font-display font-800" style={{ color: "#00ff87", fontFamily: "'Syne', sans-serif" }}>
            0.003 ETH
          </div>
          <div className="text-xs text-slate-500 mt-1">≈ $7–10 USD • one-time • unlimited checks</div>
        </div>

        <div className="mb-6">
          <div className="text-xs text-slate-500 mb-2 font-mono uppercase tracking-wider">To wallet</div>
          <div
            className="font-mono text-sm p-3 rounded-lg border border-[#1e2530] bg-[#090b0f] text-slate-300 break-all cursor-pointer"
            onClick={() => navigator.clipboard.writeText(walletAddress)}
            title="Click to copy"
          >
            {walletAddress}
          </div>
          <div className="text-xs text-slate-600 mt-1">Click to copy</div>
        </div>

        <div className="mb-4">
          <label className="text-xs text-slate-500 mb-2 block font-mono uppercase tracking-wider">
            Transaction Hash
          </label>
          <input
            type="text"
            value={txHash}
            onChange={(e) => setTxHash(e.target.value)}
            placeholder="0x..."
            className="w-full bg-[#090b0f] border border-[#1e2530] rounded-xl px-4 py-3 font-mono text-sm text-slate-300 input-glow placeholder-slate-600"
          />
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 text-sm">
            {error}
          </div>
        )}

        <button
          onClick={verify}
          disabled={loading || !txHash}
          className="w-full py-3 rounded-xl font-display font-600 text-sm tracking-wider transition-all"
          style={{
            fontFamily: "'Syne', sans-serif",
            background: "linear-gradient(135deg, #00ff87, #00cc6a)",
            color: "#090b0f",
            opacity: loading || !txHash ? 0.5 : 1,
          }}
        >
          {loading ? "Verifying…" : "Verify Payment"}
        </button>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function Home() {
  const [address, setAddress] = useState("");
  const [chain, setChain] = useState("1");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [showPremium, setShowPremium] = useState(false);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    setIsPremium(localStorage.getItem("premium") === "1");
    fetch("/api/ratelimit").then((r) => r.json()).then(setRateLimit).catch(() => {});
  }, []);

  const checkToken = useCallback(async () => {
    if (!address.trim()) return;
    if (!isPremium && rateLimit && !rateLimit.allowed) {
      setShowPremium(true);
      return;
    }

    setLoading(true);
    setScanning(true);
    setError("");
    setResult(null);

    try {
      // Re-check rate limit and increment on actual scan
      if (!isPremium) {
        const rl = await fetch("/api/ratelimit?increment=1").then((r) => r.json());
        setRateLimit(rl);
        if (!rl.allowed) {
          setShowPremium(true);
          return;
        }
      }

      const res = await fetch(`/api/check?address=${address.trim()}&chain=${chain}`);
      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }

      setResult(data);

      // Refresh rate limit display
      if (!isPremium) {
        fetch("/api/ratelimit").then((r) => r.json()).then(setRateLimit).catch(() => {});
      }
    } catch {
      setError("Network error — please try again");
    } finally {
      setLoading(false);
      setTimeout(() => setScanning(false), 500);
    }
  }, [address, chain, isPremium, rateLimit]);

  function downloadPDF() {
    if (!result) return;
    // Dynamic import to avoid SSR issues
    import("jspdf").then(({ jsPDF }) => {
      const doc = new jsPDF();
      const { score, token, liquidityInfo, holders } = result;

      doc.setFillColor(9, 11, 15);
      doc.rect(0, 0, 210, 297, "F");

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.text("RugCheck Risk Report", 20, 30);

      doc.setFontSize(12);
      doc.setTextColor(148, 163, 184);
      doc.text(`Token: ${token.name} (${token.symbol})`, 20, 45);
      doc.text(`Address: ${result.address}`, 20, 55);
      doc.text(`Generated: ${new Date().toLocaleString()}`, 20, 65);

      // Risk score
      const scoreColor = score.label === "SAFE" ? [0, 255, 135] : score.label === "CAUTION" ? [255, 184, 0] : [255, 51, 102];
      doc.setTextColor(...(scoreColor as [number, number, number]));
      doc.setFontSize(40);
      doc.text(`${score.total}/100`, 20, 95);
      doc.setFontSize(16);
      doc.text(score.label, 20, 108);

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(14);
      doc.text("Risk Factors", 20, 125);

      let y = 135;
      score.factors.forEach((f) => {
        if (f.triggered) {
          doc.setTextColor(255, 100, 100);
          doc.text(`⚠ ${f.label} (+${f.points} pts)`, 20, y);
          y += 8;
        }
      });

      doc.setTextColor(255, 255, 255);
      doc.text("Liquidity Info", 20, y + 5);
      y += 15;
      doc.setTextColor(148, 163, 184);
      doc.text(`Locked: ${liquidityInfo.locked ? "Yes" : "No"}`, 20, y);
      if (liquidityInfo.unlockDate) {
        y += 8;
        doc.text(`Unlock: ${liquidityInfo.unlockDate}`, 20, y);
      }

      doc.save(`rugcheck-${result.address.slice(0, 8)}.pdf`);
    });
  }

  const scoreColor =
    result?.score.label === "SAFE" ? "#00ff87" : result?.score.label === "CAUTION" ? "#ffb800" : "#ff3366";

  const triggeredFactors = result?.score.factors.filter((f) => f.triggered) ?? [];
  const safeFactors = result?.score.factors.filter((f) => !f.triggered) ?? [];

  return (
    <main className="min-h-screen grid-bg">
      {showPremium && (
        <PremiumModal
          onClose={() => setShowPremium(false)}
          onVerified={() => {
            setIsPremium(true);
            setShowPremium(false);
          }}
        />
      )}

      {/* Header */}
      <header className="border-b border-[#1e2530] bg-[#090b0f]/80 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-lg"
              style={{ background: "linear-gradient(135deg, #00ff87, #00cc6a)" }}>
              🛡
            </div>
            <span className="font-display font-800 text-lg" style={{ fontFamily: "'Syne', sans-serif" }}>
              RugCheck
            </span>
            <span className="text-xs text-slate-600 font-mono hidden sm:block">// token risk analyzer</span>
          </div>

          <div className="flex items-center gap-3">
            {rateLimit && !isPremium && (
              <div className="text-xs font-mono text-slate-500">
                <span style={{ color: rateLimit.remaining === 0 ? "#ff3366" : "#94a3b8" }}>
                  {rateLimit.remaining}/{rateLimit.limit}
                </span>
                <span className="ml-1">checks left</span>
              </div>
            )}
            {isPremium ? (
              <span className="text-xs px-3 py-1 rounded-full font-mono border"
                style={{ color: "#00ff87", borderColor: "#00ff8744", background: "#00ff8711" }}>
                ✦ PREMIUM
              </span>
            ) : (
              <button
                onClick={() => setShowPremium(true)}
                className="text-xs px-3 py-1.5 rounded-lg font-mono transition-all hover:opacity-80"
                style={{ background: "#1e2530", color: "#94a3b8", border: "1px solid #2d3748" }}
              >
                Unlock Premium
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 py-12">
        {/* Hero */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 text-xs font-mono px-3 py-1.5 rounded-full mb-6"
            style={{ background: "#0f1318", border: "1px solid #1e2530", color: "#94a3b8" }}>
            <span className="w-1.5 h-1.5 rounded-full bg-[#00ff87] animate-pulse"></span>
            Live security scanning
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-800 mb-4 leading-tight"
            style={{ fontFamily: "'Syne', sans-serif" }}>
            Is this token a{" "}
            <span style={{ color: "#ff3366" }} className="text-glow-danger">
              rug pull?
            </span>
          </h1>
          <p className="text-slate-400 max-w-lg mx-auto text-lg leading-relaxed">
            Paste any ERC-20 contract address. Get an instant risk report with honeypot detection,
            ownership analysis, and liquidity lock status.
          </p>
        </div>

        {/* Search Box */}
        <div className="mb-8">
          <div className="rounded-2xl border border-[#1e2530] bg-[#0f1318] p-4 sm:p-6">
            {/* Chain selector */}
            <div className="flex gap-2 mb-4 flex-wrap">
              {CHAINS.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setChain(c.id)}
                  className="text-xs font-mono px-3 py-1.5 rounded-lg transition-all"
                  style={{
                    background: chain === c.id ? "#00ff8722" : "#1e2530",
                    color: chain === c.id ? "#00ff87" : "#94a3b8",
                    border: chain === c.id ? "1px solid #00ff8744" : "1px solid transparent",
                  }}
                >
                  {c.short}
                </button>
              ))}
            </div>

            <div className="flex gap-3 flex-col sm:flex-row">
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && checkToken()}
                  placeholder="Paste contract address (0x...)"
                  className="w-full bg-[#090b0f] border border-[#1e2530] rounded-xl px-4 py-3.5 font-mono text-sm text-slate-300 input-glow placeholder-slate-600 pr-12"
                />
                {address && (
                  <button
                    onClick={() => setAddress("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-600 hover:text-slate-400 text-lg"
                  >
                    ×
                  </button>
                )}
              </div>
              <button
                onClick={checkToken}
                disabled={loading || !address.trim()}
                className="px-8 py-3.5 rounded-xl font-display font-600 text-sm tracking-wider transition-all flex items-center gap-2 justify-center"
                style={{
                  fontFamily: "'Syne', sans-serif",
                  background: loading ? "#1e2530" : "linear-gradient(135deg, #00ff87, #00cc6a)",
                  color: loading ? "#94a3b8" : "#090b0f",
                  opacity: !address.trim() ? 0.5 : 1,
                }}
              >
                {loading ? (
                  <>
                    <span className="w-4 h-4 border-2 border-slate-600 border-t-slate-300 rounded-full animate-spin"></span>
                    Scanning…
                  </>
                ) : (
                  <>🔍 Analyze</>
                )}
              </button>
            </div>

            {!isPremium && rateLimit && (
              <div className="mt-3 flex items-center justify-between text-xs text-slate-600 font-mono">
                <span>
                  {rateLimit.remaining > 0
                    ? `${rateLimit.remaining} free check${rateLimit.remaining !== 1 ? "s" : ""} remaining today`
                    : "Daily limit reached — unlock premium for unlimited checks"}
                </span>
                {rateLimit.remaining === 0 && (
                  <button
                    onClick={() => setShowPremium(true)}
                    className="text-[#00ff87] underline underline-offset-2"
                  >
                    Upgrade →
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-8 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-400 text-sm font-mono animate-in">
            ⚠ {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-4 animate-in">
            <div className="rounded-2xl border border-[#1e2530] bg-[#0f1318] p-8 relative overflow-hidden">
              <div className="scan-line"></div>
              <div className="flex flex-col items-center gap-4">
                <div className="w-[220px] h-[220px] rounded-full shimmer"></div>
                <div className="h-4 w-48 rounded shimmer"></div>
                <div className="h-3 w-32 rounded shimmer"></div>
              </div>
            </div>
          </div>
        )}

        {/* Results */}
        {result && !loading && (
          <div className="space-y-6">
            {/* Score + Token Info */}
            <div className="grid sm:grid-cols-2 gap-6 animate-in">
              {/* Score */}
              <div
                className="rounded-2xl border p-8 flex flex-col items-center justify-center relative overflow-hidden"
                style={{
                  background: `linear-gradient(135deg, ${scoreColor}08 0%, #0f1318 60%)`,
                  borderColor: `${scoreColor}33`,
                }}
              >
                <ScoreCircle
                  score={result.score.total}
                  label={result.score.label}
                  color={scoreColor}
                />
                <div className="mt-4 text-center">
                  <div className="font-display text-lg font-700" style={{ fontFamily: "'Syne', sans-serif", color: scoreColor }}>
                    {result.score.label === "SAFE"
                      ? "Looks relatively safe"
                      : result.score.label === "CAUTION"
                      ? "Proceed with caution"
                      : "High rug pull risk!"}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 font-mono">
                    {triggeredFactors.length} of {result.score.factors.length} risk factors triggered
                  </div>
                </div>
              </div>

              {/* Token Info */}
              <div className="rounded-2xl border border-[#1e2530] bg-[#0f1318] p-6 space-y-4">
                <div>
                  <div className="font-display text-2xl font-700 mb-0.5" style={{ fontFamily: "'Syne', sans-serif" }}>
                    {result.token.name}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm text-slate-400">{result.token.symbol}</span>
                    <span className="text-xs text-slate-600 font-mono">{shortAddr(result.address)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "Price", value: result.token.price ? `$${parseFloat(result.token.price).toFixed(6)}` : "N/A" },
                    {
                      label: "24h Change",
                      value: result.token.priceChange24h != null
                        ? `${result.token.priceChange24h > 0 ? "+" : ""}${result.token.priceChange24h.toFixed(2)}%`
                        : "N/A",
                      color: result.token.priceChange24h != null
                        ? result.token.priceChange24h > 0 ? "#00ff87" : "#ff3366"
                        : undefined,
                    },
                    { label: "Liquidity", value: formatUSD(result.token.liquidity) },
                    { label: "Volume 24h", value: formatUSD(result.token.volume24h) },
                    { label: "Buy Tax", value: result.token.buyTax ? `${result.token.buyTax}%` : "N/A" },
                    { label: "Sell Tax", value: result.token.sellTax ? `${result.token.sellTax}%` : "N/A" },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl bg-[#090b0f] border border-[#1e2530] p-3">
                      <div className="text-xs text-slate-600 font-mono uppercase tracking-wider mb-1">{item.label}</div>
                      <div className="font-mono text-sm font-500" style={{ color: item.color ?? "#e2e8f0" }}>
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Liquidity lock */}
                <div
                  className="rounded-xl border p-3 flex items-center gap-3"
                  style={{
                    borderColor: result.liquidityInfo.locked ? "#00ff8733" : "#ff336633",
                    background: result.liquidityInfo.locked ? "#00ff8708" : "#ff336608",
                  }}
                >
                  <span className="text-2xl">{result.liquidityInfo.locked ? "🔒" : "🔓"}</span>
                  <div>
                    <div className="text-sm font-display font-600"
                      style={{ fontFamily: "'Syne', sans-serif", color: result.liquidityInfo.locked ? "#00ff87" : "#ff3366" }}>
                      Liquidity {result.liquidityInfo.locked ? "Locked" : "NOT Locked"}
                    </div>
                    {result.liquidityInfo.unlockDate && (
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        Unlocks: {result.liquidityInfo.unlockDate}
                      </div>
                    )}
                  </div>
                </div>

                {isPremium && (
                  <button
                    onClick={downloadPDF}
                    className="w-full py-2.5 rounded-xl font-mono text-xs tracking-wider border border-[#1e2530] text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-all"
                  >
                    ↓ Download PDF Report
                  </button>
                )}
              </div>
            </div>

            {/* Risk Factors */}
            <div className="animate-in animate-in-delay-1">
              <h2 className="font-display text-lg font-700 mb-4" style={{ fontFamily: "'Syne', sans-serif" }}>
                Risk Breakdown
              </h2>

              {triggeredFactors.length > 0 && (
                <div className="mb-4">
                  <div className="text-xs font-mono text-slate-500 mb-3 uppercase tracking-wider flex items-center gap-2">
                    <span className="w-1 h-1 rounded-full bg-[#ff3366]"></span>
                    Triggered risks ({triggeredFactors.length})
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {triggeredFactors.map((f) => (
                      <RiskCard key={f.id} factor={f} />
                    ))}
                  </div>
                </div>
              )}

              {safeFactors.length > 0 && (
                <div>
                  <div className="text-xs font-mono text-slate-500 mb-3 uppercase tracking-wider flex items-center gap-2">
                    <span className="w-1 h-1 rounded-full bg-[#00ff87]"></span>
                    Passed checks ({safeFactors.length})
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {safeFactors.map((f) => (
                      <RiskCard key={f.id} factor={f} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Top Holders */}
            {result.holders.length > 0 && (
              <div className="animate-in animate-in-delay-2">
                <h2 className="font-display text-lg font-700 mb-4" style={{ fontFamily: "'Syne', sans-serif" }}>
                  Top Holders
                </h2>
                <div className="rounded-2xl border border-[#1e2530] bg-[#0f1318] overflow-hidden">
                  <div className="grid grid-cols-3 text-xs font-mono uppercase tracking-wider text-slate-600 px-4 py-3 border-b border-[#1e2530]">
                    <span>Rank</span>
                    <span>Address</span>
                    <span className="text-right">Holding</span>
                  </div>
                  {result.holders.map((h, i) => {
                    const pct = parseFloat(h.percent);
                    return (
                      <div
                        key={i}
                        className="grid grid-cols-3 items-center px-4 py-3 border-b border-[#1e2530] last:border-0 hover:bg-[#090b0f] transition-colors"
                      >
                        <span className="font-mono text-xs text-slate-600">#{h.rank}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-slate-400">{shortAddr(h.address)}</span>
                          {h.isContract && (
                            <span className="text-xs px-1.5 py-0.5 rounded font-mono"
                              style={{ background: "#1e2530", color: "#94a3b8" }}>
                              contract
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-[#1e2530] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, pct)}%`,
                                  background: pct > 20 ? "#ff3366" : pct > 10 ? "#ffb800" : "#00ff87",
                                }}
                              />
                            </div>
                            <span className="font-mono text-xs" style={{
                              color: pct > 20 ? "#ff3366" : pct > 10 ? "#ffb800" : "#94a3b8",
                            }}>
                              {h.percent}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Disclaimer */}
            <div className="rounded-xl border border-[#1e2530] bg-[#0f1318] p-4 text-xs text-slate-600 font-mono animate-in animate-in-delay-3">
              ⚠ This report is for informational purposes only. Not financial advice. Always do your own research before investing. Risk scores are based on on-chain data from GoPlus Security and may not reflect all risk factors.
            </div>
          </div>
        )}

        {/* Empty state */}
        {!result && !loading && !error && (
          <div className="text-center py-20">
            <div className="text-6xl mb-4 opacity-20">🛡</div>
            <div className="text-slate-600 font-mono text-sm">
              Enter a contract address above to begin analysis
            </div>
            <div className="mt-8 flex flex-wrap gap-3 justify-center">
              {[
                { label: "Example: SHIB", addr: "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE" },
                { label: "Example: PEPE", addr: "0x6982508145454Ce325dDbE47a25d4ec3d2311933" },
              ].map((ex) => (
                <button
                  key={ex.addr}
                  onClick={() => { setAddress(ex.addr); }}
                  className="text-xs font-mono px-4 py-2 rounded-lg border border-[#1e2530] text-slate-500 hover:text-slate-300 hover:border-slate-600 transition-all"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="border-t border-[#1e2530] mt-20">
        <div className="max-w-5xl mx-auto px-4 py-6 flex items-center justify-between text-xs text-slate-700 font-mono">
          <span>RugCheck © 2024 — Powered by GoPlus Security + DexScreener</span>
          <span>Not financial advice</span>
        </div>
      </footer>
    </main>
  );
}
