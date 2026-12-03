"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function SideNav({ links }: { links: { href: string; label: string; badge?: number }[] }) {
  const pathname = usePathname();
  const active = (href: string) => {
    const root = links[0]?.href;
    return href === root ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  };
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0" aria-label="Section">
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={cn(
            "flex shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-[2px] px-3 py-2 text-sm transition-colors",
            active(l.href) ? "bg-forest text-ivory" : "text-ink-soft hover:bg-cream hover:text-forest",
          )}
        >
          {l.label}
          {l.badge ? (
            <span className={cn("rounded-full px-1.5 text-[10px] font-semibold", active(l.href) ? "bg-ivory text-forest" : "bg-forest text-ivory")}>
              {l.badge}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
