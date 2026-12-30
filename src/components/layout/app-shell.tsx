"use client";

import { usePathname } from "next/navigation";

import { AdminMobileNav, AdminSideNav } from "@/components/admin/admin-nav";
import { BrandMark } from "@/components/layout/brand-mark";
import { BottomNav, SideNav } from "@/components/layout/navigation";
import { AppPresenceHost } from "@/components/layout/app-presence-host";
import { LocationShareHost } from "@/components/location/location-share-host";
import { AudioListenHost } from "@/components/meeting/audio-listen-host";
import { ThemeToggle } from "@/components/theme-toggle";
import { ListenStreamProvider } from "@/hooks/listen-stream-context";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const live = pathname.includes("/ao-vivo");
  const adminLogin = pathname === "/admin/login";
  const admin = pathname.startsWith("/admin") && !adminLogin;

  if (adminLogin) {
    return <div className="min-h-dvh bg-background">{children}</div>;
  }

  if (live) {
    return (
      <ListenStreamProvider>
        <div className="min-h-dvh bg-background">
          <AudioListenHost floating />
          <LocationShareHost />
          <AppPresenceHost />
          {children}
        </div>
      </ListenStreamProvider>
    );
  }

  if (admin) {
    return (
      <div className="min-h-dvh bg-background md:grid md:grid-cols-[248px_minmax(0,1fr)]">
        <AdminSideNav />
        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur md:hidden">
            <BrandMark />
            <ThemeToggle />
          </header>
          <AdminMobileNav />
          <div className="hidden justify-end px-8 pt-6 md:flex">
            <ThemeToggle />
          </div>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    );
  }

  return (
    <ListenStreamProvider>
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
            <AudioListenHost />
            <LocationShareHost />
            <AppPresenceHost />
            {children}
          </main>
        </div>
        <BottomNav />
      </div>
    </ListenStreamProvider>
  );
}
