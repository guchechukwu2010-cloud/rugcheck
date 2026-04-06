# 🛡 RugCheck — Token Risk Analyzer

An instant ERC-20 token security scanner. Paste any contract address and get a risk score, honeypot detection, liquidity lock status, and top holder analysis.

## Features

- **Risk Scoring (0–100)** — SAFE / CAUTION / DANGER with color-coded speedometer
- **9 Risk Factors** — Honeypot, mint function, ownership, liquidity lock, holder concentration, hidden owner, blacklist, pausable trading, self-destruct
- **Token Info** — Name, symbol, price, 24h change, liquidity, volume (via DexScreener)
- **Top Holders** — Shows top 10 wallet concentrations with visual bar
- **Multi-chain** — Ethereum, BSC, Polygon, Arbitrum, Base
- **Rate Limiting** — 3 free checks/day per IP (via Upstash Redis)
- **Premium Access** — Unlimited checks + PDF report (crypto-gated: 0.003 ETH)

---

## Quick Start

```bash
git clone <your-repo>
cd rugcheck
npm install
cp .env.example .env.local
# Fill in your env vars (see below)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## API Setup

### 1. GoPlus Security API (FREE — No key needed)
- Endpoint: `https://api.gopluslabs.io/api/v1/token_security/{chainId}`
- No registration required
- Docs: https://docs.gopluslabs.io

### 2. DexScreener API (FREE — No key needed)
- Endpoint: `https://api.dexscreener.com/latest/dex/tokens/{address}`
- No registration required
- Docs: https://docs.dexscreener.com

### 3. Etherscan API (FREE tier)
1. Go to https://etherscan.io/register → create account
2. Go to https://etherscan.io/myapikey → create API key
3. Add to `.env.local`: `ETHERSCAN_API_KEY=YourKeyHere`

### 4. Upstash Redis (FREE tier — for rate limiting)
1. Go to https://upstash.com → sign up
2. Create a Redis database (free tier: 10,000 req/day)
3. Copy the REST URL and token
4. Add to `.env.local`:
   ```
   UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
   UPSTASH_REDIS_REST_TOKEN=YourTokenHere
   ```
5. **If you skip this**, rate limiting falls back to in-memory (works on single Vercel instance, resets on redeploy)

### 5. Premium Wallet Setup
1. Create/use an ETH wallet address for receiving payments
2. Add to `.env.local`:
   ```
   PREMIUM_WALLET_ADDRESS=0xYourWalletHere
   NEXT_PUBLIC_PREMIUM_WALLET=0xYourWalletHere
   ```
3. Users send 0.003 ETH → paste tx hash → app verifies via Etherscan

---

## Deployment (Vercel)

```bash
npm install -g vercel
vercel
```

Or connect your GitHub repo at https://vercel.com/new

**Add environment variables** in Vercel dashboard → Project Settings → Environment Variables.

---

## Project Structure

```
rugcheck/
├── app/
│   ├── page.tsx              # Main UI
│   ├── layout.tsx            # Root layout + metadata
│   ├── globals.css           # Tailwind + custom styles
│   └── api/
│       ├── check/route.ts    # GoPlus + DexScreener fetching
│       ├── verify/route.ts   # Etherscan tx verification
│       └── ratelimit/route.ts # Upstash Redis rate limiting
├── lib/
│   └── score.ts              # Risk scoring logic
├── .env.example
├── next.config.js
├── tailwind.config.ts
└── package.json
```

---

## Risk Scoring Logic

| Risk Factor | Points |
|---|---|
| Honeypot detected | +50 |
| Mint function exists | +20 |
| Self-destruct function | +20 |
| Hidden owner | +15 |
| Ownership not renounced | +15 |
| Trading can be paused | +10 |
| No liquidity lock | +10 |
| Top 10 holders own >80% | +10 |
| Blacklist function | +5 |

**Score interpretation:**
- 0–20 → ✅ SAFE
- 21–50 → ⚠️ CAUTION
- 51–100 → 🚨 DANGER

---

## Premium Gate

Users unlock premium by:
1. Sending exactly **0.003 ETH** to your configured wallet
2. Pasting the transaction hash in the app
3. App calls Etherscan API to verify: correct recipient, correct amount, confirmed on-chain
4. Premium status stored in `localStorage`

Premium unlocks: unlimited daily checks + PDF report download

---

## License

MIT
