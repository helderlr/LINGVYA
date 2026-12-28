"use client";

import {
  CalendarClock,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Settings2,
  SlidersHorizontal,
  Users,
  Wallet,
  Waypoints,
  CircleDollarSign,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { BrandMark } from "@/components/layout/brand-mark";
import { cn } from "@/lib/utils";

export const ADMIN_NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/utilizadores", label: "Utilizadores", icon: Users },
  { href: "/admin/provedores", label: "Provedores", icon: Waypoints },
  { href: "/admin/parametros", label: "Parâmetros", icon: SlidersHorizontal },
  { href: "/admin/custos", label: "Custos e consumo", icon: Wallet },
  { href: "/admin/openai", label: "OpenAI", icon: CircleDollarSign },
  { href: "/admin/agendamentos", label: "Agendamentos", icon: CalendarClock },
  { href: "/admin/auditoria", label: "Auditoria", icon: ScrollText },
  { href: "/admin/configuracoes", label: "Configurações gerais", icon: Settings2 },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin";
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function AdminLogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function logout() {
    setPending(true);
    try {
      await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => void logout()}
      className={cn(
        "flex h-11 items-center gap-3 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground disabled:opacity-60",
        className,
      )}
    >
      <LogOut className="size-4" aria-hidden="true" />
      {pending ? "A sair…" : "Sair do admin"}
    </button>
  );
}

export function AdminSideNav() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sidebar-border bg-sidebar px-4 py-6 text-sidebar-foreground md:flex">
      <div className="px-2 pb-6">
        <BrandMark />
        <p className="mt-2 px-1 text-xs text-muted-foreground">Administração</p>
      </div>
      <nav aria-label="Administração" className="flex flex-1 flex-col gap-1">
        {ADMIN_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-3 rounded-full px-3 text-sm font-medium",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "hover:bg-sidebar-accent/70",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-2 px-0 pt-4">
        <AdminLogoutButton />
        <Link href="/" className="block px-3 text-xs text-muted-foreground hover:underline">
          Voltar à app
        </Link>
      </div>
    </aside>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();
  return (
    <div className="border-b border-border bg-background md:hidden">
      <nav aria-label="Administração" className="flex gap-2 overflow-x-auto px-3 py-2">
        {ADMIN_NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium",
                active ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="px-3 pb-2">
        <AdminLogoutButton className="h-9 w-full justify-center bg-muted text-foreground" />
      </div>
    </div>
  );
}
