import { ThemeToggle } from "@paramlab/ui";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "~/components/landing/landing-header";

export default function DevicesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <header className="flex h-16 items-center justify-between border-b border-lab-border">
        <Logo href="/" />
        <div className="flex items-center gap-4">
          <Link className="text-sm text-lab-muted hover:text-lab-text" href="/">
            На главную
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="py-9 md:py-16">{children}</main>
    </div>
  );
}
