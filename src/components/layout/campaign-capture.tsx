"use client";

import { useEffect } from "react";
import { UTM_COOKIE, UTM_KEYS } from "@/lib/signup-sources";

/**
 * Remembers the campaign tags (utm_*, or fbclid for Facebook/Instagram ads) on
 * the link that first brought a visitor here, so a sign-up a few pages later
 * can still be attributed to that ad. First touch wins; kept for 30 days.
 * Holds no personal data — only the tags already visible in the URL.
 */
export function CampaignCapture() {
  useEffect(() => {
    try {
      if (document.cookie.split("; ").some((c) => c.startsWith(`${UTM_COOKIE}=`))) return;
      const params = new URLSearchParams(window.location.search);
      const tags: Record<string, string> = {};
      for (const k of UTM_KEYS) {
        const v = params.get(k);
        if (v) tags[k] = v.slice(0, 100);
      }
      if (params.has("fbclid") && !tags.utm_source) tags.utm_source = "facebook";
      if (!Object.keys(tags).length) return;
      tags.landing = window.location.pathname.slice(0, 100);
      const value = encodeURIComponent(JSON.stringify(tags));
      document.cookie = `${UTM_COOKIE}=${value}; Max-Age=${30 * 86400}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    } catch {
      // Attribution is best-effort; never break the page over it.
    }
  }, []);
  return null;
}
