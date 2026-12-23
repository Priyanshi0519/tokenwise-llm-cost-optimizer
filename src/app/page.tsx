import { ClosingSections } from "@/components/landing/closing-sections";
import { Hero, Providers } from "@/components/landing/hero";
import { ProductSections } from "@/components/landing/product-sections";
import { SiteFooter, SiteHeader } from "@/components/layout/site-chrome";
import { landingMetadata } from "@/social/metadata";

export const metadata = landingMetadata();

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <Hero />
        <Providers />
        <ProductSections />
        <ClosingSections />
      </main>
      <SiteFooter />
    </>
  );
}
