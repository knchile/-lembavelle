"use client";

import { useEffect } from "react";
import { pixelTrack, type PixelEvent } from "@/lib/meta-pixel";

/**
 * Sends one Meta Pixel event when the page renders. With `onceKey`, the event
 * is sent at most once per browser (used for purchases and sign-ups so a page
 * refresh is not counted twice).
 */
export function PixelEventTracker({
  event,
  params,
  eventId,
  onceKey,
}: {
  event: PixelEvent;
  params?: Record<string, unknown>;
  eventId?: string;
  onceKey?: string;
}) {
  const json = JSON.stringify(params ?? {});
  useEffect(() => {
    try {
      if (onceKey) {
        const k = `lv_px_${onceKey}`;
        if (localStorage.getItem(k)) return;
        localStorage.setItem(k, "1");
      }
    } catch {
      // Storage blocked: send anyway.
    }
    pixelTrack(event, JSON.parse(json), eventId);
  }, [event, json, eventId, onceKey]);
  return null;
}
