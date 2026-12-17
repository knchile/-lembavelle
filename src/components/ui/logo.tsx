import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The official lembavelle logo (mark + wordmark). `tone="ivory"` is the light
 * version for dark backgrounds such as the footer.
 */
export function Logo({ className, tone = "forest", tagline = false }: { className?: string; tone?: "forest" | "ivory"; tagline?: boolean }) {
  return (
    <Link href="/" className={cn("group inline-flex shrink-0 flex-col leading-none", className)} aria-label="Lembavelle home">
      <Image
        src={tone === "ivory" ? "/brand/logo-horizontal-light.png" : "/brand/logo-horizontal.png"}
        alt="Lembavelle"
        width={758}
        height={176}
        priority
        className="h-9 w-auto sm:h-10"
      />
      {tagline && (
        <span className={cn("mt-2 pl-[3.1rem] text-[9px] font-semibold uppercase tracking-[0.3em]", tone === "forest" ? "text-sage-dark" : "text-sage")}>
          A world within words
        </span>
      )}
    </Link>
  );
}
