import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";

export const metadata: Metadata = {
  title: "Saved AI savings report",
  description: "A saved TokenWise estimate of AI expenditure and potential savings.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function PublicReportLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1} className="calc-main">
        <div className="shell">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}
