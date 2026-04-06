import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RugCheck — Token Risk Analyzer",
  description: "Instantly analyze any ERC-20 token for rug pull risks, honeypots, and security vulnerabilities.",
  keywords: "rug pull, token safety, crypto security, honeypot detector, DeFi",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased">{children}</body>
    </html>
  );
}
