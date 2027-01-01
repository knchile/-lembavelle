"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

export function MobileNav({
  links,
  accountLinks,
  signedIn,
}: {
  links: { href: string; label: string }[];
  accountLinks: { href: string; label: string }[];
  signedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-ml-2 inline-flex h-10 w-10 items-center justify-center text-forest"
        aria-label="Open menu"
        aria-expanded={open}
      >
        <Menu size={22} />
      </button>
      {/* Portalled to <body>: the header's backdrop-blur makes it the containing
          block for fixed children, which would clip the drawer to the header. */}
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex xl:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-charcoal/40" onClick={() => setOpen(false)} />
          <nav className="relative flex h-full w-[86%] max-w-sm flex-col overflow-y-auto bg-forest px-6 py-6 text-ivory animate-[fade-up_.3s_ease]">
            <div className="mb-8 flex items-center justify-between">
              <span className="font-display text-2xl">
                lembavelle<span className="text-sage">.</span>
              </span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="h-10 w-10">
                <X size={22} />
              </button>
            </div>
            <form action="/discover" role="search" className="mb-6">
              <input
                name="q"
                type="search"
                placeholder="Search books, authors…"
                aria-label="Search"
                className="h-11 w-full rounded-full border border-ivory/25 bg-transparent px-4 text-sm text-ivory placeholder:text-sage focus:outline-none"
              />
            </form>
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="border-b border-ivory/10 py-3 font-display text-xl">
                {l.label}
              </Link>
            ))}
            <div className="mt-8">
              <p className="eyebrow mb-3 text-sage">Account</p>
              {signedIn ? (
                accountLinks.map((l) => (
                  <Link key={l.href} href={l.href} className="block py-2 text-sm text-ivory/90">
                    {l.label}
                  </Link>
                ))
              ) : (
                <div className="flex gap-3">
                  <Link href="/sign-in" className="flex-1 border border-ivory/40 py-2.5 text-center text-sm">
                    Sign In
                  </Link>
                  <Link href="/register" className="flex-1 bg-ivory py-2.5 text-center text-sm text-forest">
                    Join
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>,
        document.body,
      )}
    </div>
  );
}
