import { AudioLines } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export function BrandMark({
  inverted = false,
  href = "/",
}: {
  inverted?: boolean;
  href?: string;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 rounded-full">
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-2xl",
          inverted ? "bg-primary-foreground/15 text-primary-foreground" : "bg-primary text-primary-foreground",
        )}
      >
        <AudioLines className="size-4" aria-hidden="true" />
      </span>
      <span className="text-base font-semibold tracking-tight">Lingvya</span>
    </Link>
  );
}
