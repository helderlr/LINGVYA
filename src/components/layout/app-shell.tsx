"use client";

import { usePathname } from "next/navigation";

import { AdminMobileNav, AdminSideNav } from "@/components/admin/admin-nav";
import { BrandMark } from "@/components/layout/brand-mark";
import { BottomNav, SideNav } from "@/components/layout/navigation";
import { ThemeToggle } from "@/components/theme-toggle";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const live = pathname.includes("/ao-vivo");
  const adminLogin = pathname === "/admin/login";
  const admin = pathname.startsWith("/admin") && !adminLogin;

  if (live || adminLogin) {
    return <div className="min-h-dvh bg-background">{children}</div>;
  }

  return (
    <div className="min-h-dvh bg-background md:grid md:grid-cols-[248px_minmax(0,1fr)]">
      {admin ? <AdminSideNav /> : <SideNav />}
      <div className={admin ? "flex min-w-0 flex-col" : "flex min-w-0 flex-col pb-24 md:pb-0"}>
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur md:hidden">
          <BrandMark />
          <ThemeToggle />
        </header>
        {admin ? <AdminMobileNav /> : null}
        <div className="hidden justify-end px-8 pt-6 md:flex">
          <ThemeToggle />
        </div>
        <main
          className={
            admin
              ? "mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8"
              : "mx-auto w-full max-w-3xl flex-1 px-4 py-6 md:px-8 md:py-8"
          }
        >
          {children}
        </main>
      </div>
      {admin ? null : <BottomNav />}
    </div>
  );
}
