import Link from "next/link";
import { Menu, TrendingDown } from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";

const navigation = [
  { label: "How it works", href: "/#how-it-works" },
  { label: "Features", href: "/#features" },
  { label: "FAQ", href: "/#faq" },
];

function Wordmark() {
  return (
    <Link className="wordmark" href="/">
      <span className="brand-mark"><TrendingDown size={21} aria-hidden="true" /></span>
      TokenWise
    </Link>
  );
}

function NavLinks() {
  return navigation.map(({ label, href }) => <Link key={href} href={href}>{label}</Link>);
}

export function SiteHeader() {
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="site-header">
        <div className="shell header-inner">
          <Wordmark />
          <nav className="desktop-nav" aria-label="Main navigation"><NavLinks /></nav>
          <div className="header-action"><ActionLink href="/calculator">Calculate savings</ActionLink></div>
          <details className="mobile-nav">
            <summary aria-label="Navigation menu"><Menu size={23} aria-hidden="true" /></summary>
            <nav aria-label="Mobile navigation">
              <NavLinks />
              <ActionLink href="/calculator">Calculate savings</ActionLink>
            </nav>
          </details>
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-inner">
        <div>
          <Wordmark />
          <p>Smarter model choices. Lower AI costs.</p>
        </div>
        <nav aria-label="Footer navigation"><NavLinks /><Link href="/calculator">Calculator</Link></nav>
      </div>
    </footer>
  );
}
