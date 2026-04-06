import { NextRequest, NextResponse } from "next/server";
import { computeScore, getLiquidityLockInfo, GoPlusData } from "@/lib/score";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get("address")?.toLowerCase();
  const chainId = searchParams.get("chain") ?? "1"; // default ETH mainnet

  if (!address || !/^0x[0-9a-f]{40}$/.test(address)) {
    return NextResponse.json({ error: "Invalid contract address" }, { status: 400 });
  }

  try {
    // Fetch from GoPlus Security API (free, no key)
    const goPlusUrl = `https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${address}`;
    const goPlusRes = await fetch(goPlusUrl, {
      headers: { "User-Agent": "RugCheck/1.0" },
      next: { revalidate: 60 },
    });

    if (!goPlusRes.ok) {
      throw new Error(`GoPlus API error: ${goPlusRes.status}`);
    }

    const goPlusJson = await goPlusRes.json();
    const tokenData: GoPlusData = goPlusJson?.result?.[address] ?? {};

    // Fetch from DexScreener API (free, no key)
    let dexData: {
      name?: string;
      symbol?: string;
      price?: string;
      priceChange24h?: number;
      liquidity?: number;
      volume24h?: number;
      pairAddress?: string;
      dexId?: string;
    } = {};

    try {
      const dexRes = await fetch(
        `https://api.dexscreener.com/latest/dex/tokens/${address}`,
        { next: { revalidate: 60 } }
      );
      if (dexRes.ok) {
        const dexJson = await dexRes.json();
        const pair = dexJson?.pairs?.[0];
        if (pair) {
          dexData = {
            name: pair.baseToken?.name,
            symbol: pair.baseToken?.symbol,
            price: pair.priceUsd,
            priceChange24h: pair.priceChange?.h24,
            liquidity: pair.liquidity?.usd,
            volume24h: pair.volume?.h24,
            pairAddress: pair.pairAddress,
            dexId: pair.dexId,
          };
        }
      }
    } catch {
      // DexScreener is optional — continue without it
    }

    const score = computeScore(tokenData);
    const liquidityInfo = getLiquidityLockInfo(tokenData);

    const holders = (tokenData.holders ?? []).slice(0, 10).map((h: { address?: string; percent?: string; is_contract?: number }, i: number) => ({
      rank: i + 1,
      address: h.address ?? "Unknown",
      percent: parseFloat(h.percent ?? "0").toFixed(2),
      isContract: h.is_contract === 1,
    }));

    return NextResponse.json({
      address,
      token: {
        name: dexData.name ?? tokenData.token_name ?? "Unknown Token",
        symbol: dexData.symbol ?? tokenData.token_symbol ?? "???",
        price: dexData.price ?? null,
        priceChange24h: dexData.priceChange24h ?? null,
        liquidity: dexData.liquidity ?? null,
        volume24h: dexData.volume24h ?? null,
        totalSupply: tokenData.total_supply ?? null,
        buyTax: tokenData.buy_tax ?? null,
        sellTax: tokenData.sell_tax ?? null,
      },
      score,
      liquidityInfo,
      holders,
      raw: tokenData,
    });
  } catch (err) {
    console.error("Check error:", err);
    return NextResponse.json({ error: "Failed to fetch token data" }, { status: 500 });
  }
}
