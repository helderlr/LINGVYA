"use client";

import {
  CalendarClock,
  LayoutDashboard,
  ScrollText,
  Settings2,
  SlidersHorizontal,
  Users,
  Wallet,
  Waypoints,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { BrandMark } from "@/components/layout/brand-mark";
import { cn } from "@/lib/utils";

export const ADMIN_NAV: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/utilizadores", label: "Utilizadores", icon: Users },
  { href: "/admin/provedores", label: "Provedores", icon: Waypoints },
  { href: "/admin/parametros", label: "Parâmetros", icon: SlidersHorizontal },
  { href: "/admin/custos", label: "Custos e consumo", icon: Wallet },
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
      <Link href="/" className="px-3 text-xs text-muted-foreground hover:underline">
        Voltar à app
      </Link>
    </aside>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Administração"
      className="flex gap-2 overflow-x-auto border-b border-border bg-background px-3 py-2 md:hidden"
    >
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
  );
}
