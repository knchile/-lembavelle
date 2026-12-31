/**
 * Browser-side helpers for the Meta (Facebook) Pixel.
 *
 * The pixel only loads after the visitor accepts it on the cookie banner
 * (see components/analytics/meta-pixel.tsx). Events tracked before that, or
 * when the visitor declines, are queued and simply never sent.
 */
export const CONSENT_COOKIE = "lv_consent";
export const PIXEL_ID_PATTERN = /^\d{10,20}$/;

/** Paths where we never send page views: private reading, account and download pages. */
export const PIXEL_EXCLUDED_PREFIXES = ["/library", "/account", "/notifications", "/download", "/read"];

export type PixelEvent = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "CompleteRegistration";
type QueuedEvent = [PixelEvent, Record<string, unknown>, string | undefined];
type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[] };
type PixelWindow = Window & { fbq?: Fbq; __lvPixelReady?: boolean; __lvPixelQ?: QueuedEvent[] };

export function readConsent(): "yes" | "no" | null {
  if (typeof document === "undefined") return null;
  const c = document.cookie.split("; ").find((x) => x.startsWith(`${CONSENT_COOKIE}=`));
  const v = c?.split("=")[1];
  return v === "yes" || v === "no" ? v : null;
}

export function writeConsent(value: "yes" | "no" | null) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    value === null
      ? `${CONSENT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure}`
      : `${CONSENT_COOKIE}=${value}; Max-Age=${365 * 86400}; Path=/; SameSite=Lax${secure}`;
}

function send(w: PixelWindow, [event, params, eventId]: QueuedEvent) {
  if (eventId) w.fbq?.("track", event, params, { eventID: eventId });
  else w.fbq?.("track", event, params);
}

/** Track a standard event. Safe to call anywhere on the client; never throws. */
export function pixelTrack(event: PixelEvent, params: Record<string, unknown> = {}, eventId?: string) {
  try {
    const w = window as PixelWindow;
    if (w.__lvPixelReady && w.fbq) send(w, [event, params, eventId]);
    else (w.__lvPixelQ ||= []).push([event, params, eventId]);
  } catch {
    // Measurement must never break the page.
  }
}

/** Called once the pixel is initialised: sends anything tracked before it loaded. */
export function flushPixelQueue() {
  const w = window as PixelWindow;
  w.__lvPixelReady = true;
  const q = w.__lvPixelQ ?? [];
  w.__lvPixelQ = [];
  for (const item of q) send(w, item);
}
