export interface RiskFactor {
  id: string;
  label: string;
  triggered: boolean;
  points: number;
  severity: "critical" | "high" | "medium" | "low";
  explanation: string;
  value?: string | number | boolean | null;
}

export interface ScoreResult {
  total: number;
  label: "SAFE" | "CAUTION" | "DANGER";
  factors: RiskFactor[];
  color: string;
}

export interface GoPlusData {
  is_honeypot?: string;
  mint_disabled?: string;
  owner_address?: string;
  is_open_source?: string;
  is_proxy?: string;
  is_blacklisted?: string;
  is_whitelisted?: string;
  can_take_back_ownership?: string;
  owner_change_balance?: string;
  hidden_owner?: string;
  lp_holders?: Array<{ is_locked?: number; locked_detail?: Array<{ end_time?: string }> }>;
  holders?: Array<{ percent?: string }>;
  creator_address?: string;
  total_supply?: string;
  token_name?: string;
  token_symbol?: string;
  buy_tax?: string;
  sell_tax?: string;
  transfer_pausable?: string;
  is_anti_whale?: string;
  trading_cooldown?: string;
  selfdestruct?: string;
  external_call?: string;
}

export function computeScore(data: GoPlusData): ScoreResult {
  const factors: RiskFactor[] = [];

  // 1. Honeypot — +50
  const isHoneypot = data.is_honeypot === "1";
  factors.push({
    id: "honeypot",
    label: "Honeypot Detected",
    triggered: isHoneypot,
    points: 50,
    severity: "critical",
    explanation:
      "A honeypot is a token where you can buy but CANNOT sell. Your funds would be permanently trapped.",
    value: isHoneypot,
  });

  // 2. Mint function — +20
  const mintExists = data.mint_disabled === "0" || data.mint_disabled === undefined;
  factors.push({
    id: "mint",
    label: "Mint Function Exists",
    triggered: mintExists,
    points: 20,
    severity: "high",
    explanation:
      "The developer can create new tokens at any time, infinitely diluting your holdings and crashing the price.",
    value: mintExists,
  });

  // 3. Ownership not renounced — +15
  const ownershipNotRenounced =
    data.owner_address !== undefined &&
    data.owner_address !== "" &&
    data.owner_address !== "0x0000000000000000000000000000000000000000";
  factors.push({
    id: "ownership",
    label: "Ownership Not Renounced",
    triggered: ownershipNotRenounced,
    points: 15,
    severity: "high",
    explanation:
      "The developer still controls the contract. They can modify rules, pause trading, or drain funds at will.",
    value: ownershipNotRenounced,
  });

  // 4. Liquidity not locked — +10
  const lpHolders = data.lp_holders ?? [];
  const hasLockedLP = lpHolders.some((h) => h.is_locked === 1);
  factors.push({
    id: "liquidity",
    label: "No Liquidity Lock",
    triggered: !hasLockedLP,
    points: 10,
    severity: "medium",
    explanation:
      "If liquidity is not locked, developers can remove all liquidity at any moment, leaving your tokens worthless.",
    value: hasLockedLP,
  });

  // 5. Top holders concentration — +10
  const holders = data.holders ?? [];
  const top10Pct = holders
    .slice(0, 10)
    .reduce((sum, h) => sum + parseFloat(h.percent ?? "0"), 0);
  const topHoldersRisky = top10Pct > 80;
  factors.push({
    id: "concentration",
    label: "Top 10 Holders Own >80%",
    triggered: topHoldersRisky,
    points: 10,
    severity: "medium",
    explanation:
      "When a few wallets control most of the supply, they can dump tokens simultaneously, causing a massive price crash.",
    value: `${top10Pct.toFixed(1)}%`,
  });

  // 6. Hidden owner — bonus risk
  const hiddenOwner = data.hidden_owner === "1";
  factors.push({
    id: "hidden_owner",
    label: "Hidden Owner",
    triggered: hiddenOwner,
    points: 15,
    severity: "high",
    explanation:
      "The contract has a hidden owner that is not visible on-chain. This is a common rug pull tactic.",
    value: hiddenOwner,
  });

  // 7. Blacklist function — informational
  const hasBlacklist = data.is_blacklisted === "1";
  factors.push({
    id: "blacklist",
    label: "Blacklist Function",
    triggered: hasBlacklist,
    points: 5,
    severity: "low",
    explanation:
      "Developers can blacklist any wallet, preventing them from selling. Often used to lock out investors before a rug.",
    value: hasBlacklist,
  });

  // 8. Transfer pausable
  const pausable = data.transfer_pausable === "1";
  factors.push({
    id: "pausable",
    label: "Trading Can Be Paused",
    triggered: pausable,
    points: 10,
    severity: "medium",
    explanation:
      "Developers can freeze all token transfers. They could pause trading while they exit their positions.",
    value: pausable,
  });

  // 9. Self destruct
  const selfDestruct = data.selfdestruct === "1";
  factors.push({
    id: "selfdestruct",
    label: "Self-Destruct Function",
    triggered: selfDestruct,
    points: 20,
    severity: "critical",
    explanation:
      "The contract can be destroyed by the owner, wiping all token data and leaving holders with nothing.",
    value: selfDestruct,
  });

  const total = Math.min(
    100,
    factors.filter((f) => f.triggered).reduce((sum, f) => sum + f.points, 0)
  );

  let label: "SAFE" | "CAUTION" | "DANGER";
  let color: string;
  if (total <= 20) {
    label = "SAFE";
    color = "#00ff87";
  } else if (total <= 50) {
    label = "CAUTION";
    color = "#ffb800";
  } else {
    label = "DANGER";
    color = "#ff3366";
  }

  return { total, label, factors, color };
}

export function getLiquidityLockInfo(data: GoPlusData): {
  locked: boolean;
  unlockDate?: string;
} {
  const lpHolders = data.lp_holders ?? [];
  const lockedHolder = lpHolders.find((h) => h.is_locked === 1);
  if (!lockedHolder) return { locked: false };

  const detail = lockedHolder.locked_detail?.[0];
  if (detail?.end_time) {
    const date = new Date(parseInt(detail.end_time) * 1000);
    return { locked: true, unlockDate: date.toLocaleDateString() };
  }
  return { locked: true };
}
