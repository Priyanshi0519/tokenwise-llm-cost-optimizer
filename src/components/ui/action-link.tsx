import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

export function ActionLink({ href, children, secondary = false }: {
  href: string;
  children: ReactNode;
  secondary?: boolean;
}) {
  const className = secondary ? "action action-secondary" : "action action-primary";

  if (href.startsWith("#")) {
    return <a className={className} href={href}>{children}</a>;
  }

  return (
    <Link className={className} href={href}>
      {children}
      {!secondary && <ArrowUpRight size={17} aria-hidden="true" />}
    </Link>
  );
}
