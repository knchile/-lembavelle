"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  PIXEL_EXCLUDED_PREFIXES,
  flushPixelQueue,
  readConsent,
  writeConsent,
} from "@/lib/meta-pixel";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: Fbq;
  loaded: boolean;
  version: string;
};

/** Meta's standard base code, written out so no inline <script> string is needed. */
function loadPixel(pixelId: string) {
  const w = window as Window & { fbq?: Fbq; _fbq?: Fbq };
  if (w.fbq) return;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  w.fbq = fbq;
  if (!w._fbq) w._fbq = fbq;
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  fbq("init", pixelId);
  flushPixelQueue();
}

/**
 * Meta Pixel with a consent banner. Nothing from Meta loads until the visitor
 * presses "Accept"; "No thanks" is remembered for a year.
 */
export function MetaPixel({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<"yes" | "no" | null | "unknown">("unknown");

  useEffect(() => setConsent(readConsent()), []);

  useEffect(() => {
    if (consent !== "yes") return;
    loadPixel(pixelId);
    if (PIXEL_EXCLUDED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    (window as Window & { fbq?: (...a: unknown[]) => void }).fbq?.("track", "PageView");
  }, [consent, pathname, pixelId]);

  if (consent !== null) return null;
  const choose = (v: "yes" | "no") => {
    writeConsent(v);
    setConsent(v);
  };
  return (
    <div
      role="dialog"
      aria-label="Cookie choice"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl border hairline bg-white p-4 text-sm shadow-lg sm:flex sm:items-center sm:gap-4"
    >
      <p className="text-ink-soft">
        May we use Meta (Facebook) cookies to measure how our adverts perform? This helps us reach more readers.{" "}
        <Link href="/privacy" className="text-forest underline underline-offset-4">
          Privacy Policy
        </Link>
      </p>
      <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
        <button type="button" onClick={() => choose("yes")} className="bg-forest px-4 py-2 text-ivory hover:opacity-90">
          Accept
        </button>
        <button type="button" onClick={() => choose("no")} className="border border-forest/30 px-4 py-2 text-forest hover:bg-forest/5">
          No thanks
        </button>
      </div>
    </div>
  );
}

/** Footer link that lets a visitor change their cookie choice. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        writeConsent(null);
        window.location.reload();
      }}
    >
      Cookie settings
    </button>
  );
}
