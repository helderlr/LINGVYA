"use client";

import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-mark";
import { BottomNav, SideNav } from "@/components/layout/navigation";
import { ThemeToggle } from "@/components/theme-toggle";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const live = pathname.includes("/ao-vivo");

  if (live) {
    return <div className="min-h-dvh bg-background">{children}</div>;
  }

  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      <SideNav />
      <div className="flex min-w-0 flex-col pb-24 md:pb-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur md:hidden">
          <BrandMark />
          <ThemeToggle />
        </header>
        <div className="hidden justify-end px-8 pt-6 md:flex">
          <ThemeToggle />
        </div>
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
