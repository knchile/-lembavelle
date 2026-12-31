/**
 * Turns what authors actually type for a social profile into a full link.
 * Accepts "https://facebook.com/name", "facebook.com/name", "www.instagram.com/name"
 * or just a handle such as "@name" or "name". Returns null if it can't be a link.
 */
export const SOCIAL_PLATFORMS = ["facebook", "instagram", "x", "linkedin", "tiktok", "youtube"] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

const HANDLE_BASE: Record<SocialPlatform, string> = {
  facebook: "https://www.facebook.com/",
  instagram: "https://www.instagram.com/",
  x: "https://x.com/",
  linkedin: "https://www.linkedin.com/in/",
  tiktok: "https://www.tiktok.com/@",
  youtube: "https://www.youtube.com/@",
};

export function normalizeProfileUrl(raw: string, platform?: SocialPlatform): string | null {
  const v = raw.trim();
  if (!v) return "";
  if (/\s/.test(v)) return null;
  let url = v;
  if (!/^https?:\/\//i.test(url)) {
    const looksLikeDomain = /^[\w-]+(\.[\w-]+)+(\/|$)/.test(url.replace(/^www\./i, ""));
    if (looksLikeDomain) url = `https://${url}`;
    else if (platform && /^@?[\w.-]{1,100}$/.test(url)) url = HANDLE_BASE[platform] + url.replace(/^@/, "");
    else return null;
  }
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    if (u.protocol === "http:") u.protocol = "https:";
    return u.toString().slice(0, 300);
  } catch {
    return null;
  }
}
