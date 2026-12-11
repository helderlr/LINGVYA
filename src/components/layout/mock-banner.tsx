import { DEMO_NOTICE } from "@/lib/mocks/catalog";

export function MockBanner({ children = DEMO_NOTICE }: { children?: string }) {
  return (
    <p
      role="status"
      className="rounded-2xl border border-warning/40 bg-warning px-4 py-3 text-sm leading-6 text-warning-foreground"
    >
      {children}
    </p>
  );
}
