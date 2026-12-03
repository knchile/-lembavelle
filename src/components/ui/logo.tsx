import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, tone = "forest", tagline = false }: { className?: string; tone?: "forest" | "ivory"; tagline?: boolean }) {
  return (
    <Link href="/" className={cn("group inline-flex flex-col leading-none", className)} aria-label="lembavelle. home">
      <span className={cn("font-display text-[1.75rem] font-medium tracking-tight", tone === "forest" ? "text-forest" : "text-ivory")}>
        lembavelle<span className="text-sage">.</span>
      </span>
      {tagline && (
        <span className={cn("mt-1 text-[9px] font-semibold uppercase tracking-[0.3em]", tone === "forest" ? "text-sage-dark" : "text-sage")}>
          A world within words
        </span>
      )}
    </Link>
  );
}
