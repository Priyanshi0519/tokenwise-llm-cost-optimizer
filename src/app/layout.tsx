import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TokenWise | Smarter model choices. Lower AI costs.", template: "%s | TokenWise" },
  description: "TokenWise is a free LLM cost optimisation project for developers and teams exploring ways to reduce API spending.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <body>{children}</body>
    </html>
  );
}
