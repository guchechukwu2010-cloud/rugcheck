import { NextRequest, NextResponse } from "next/server";

const REQUIRED_ETH = "3000000000000000"; // 0.003 ETH in wei
const RECIPIENT = (process.env.PREMIUM_WALLET_ADDRESS ?? "").toLowerCase();

export async function POST(req: NextRequest) {
  try {
    const { txHash } = await req.json();

    if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) {
      return NextResponse.json({ error: "Invalid transaction hash" }, { status: 400 });
    }

    if (!RECIPIENT) {
      return NextResponse.json({ error: "Premium wallet not configured" }, { status: 500 });
    }

    const apiKey = process.env.ETHERSCAN_API_KEY ?? "YourApiKeyToken";
    const url = `https://api.etherscan.io/api?module=proxy&action=eth_getTransactionByHash&txhash=${txHash}&apikey=${apiKey}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Etherscan request failed");

    const data = await res.json();
    const tx = data?.result;

    if (!tx) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }

    // Check recipient
    if (tx.to?.toLowerCase() !== RECIPIENT) {
      return NextResponse.json({ error: "Transaction sent to wrong address" }, { status: 400 });
    }

    // Check value (BigInt comparison)
    const valueSent = BigInt(tx.value ?? "0x0");
    const required = BigInt(REQUIRED_ETH);
    if (valueSent < required) {
      return NextResponse.json(
        { error: `Insufficient ETH sent. Required: 0.003 ETH` },
        { status: 400 }
      );
    }

    // Check confirmation (block number set = mined)
    if (!tx.blockNumber) {
      return NextResponse.json({ error: "Transaction not yet confirmed" }, { status: 400 });
    }

    return NextResponse.json({
      verified: true,
      txHash,
      from: tx.from,
      amount: "0.003 ETH",
    });
  } catch (err) {
    console.error("Verify error:", err);
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }
}
