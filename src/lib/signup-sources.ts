/**
 * "How did you hear about us?" answers. Shared by the sign-up form, the
 * register action and the admin reports, so labels stay consistent.
 */
export const SIGNUP_SOURCES = [
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "tiktok", label: "TikTok" },
  { value: "google", label: "Google search" },
  { value: "friend", label: "A friend or family member" },
  { value: "author", label: "Another author" },
  { value: "church_school_event", label: "Church, school or an event" },
  { value: "radio_tv_news", label: "Radio, TV or news" },
  { value: "other", label: "Somewhere else" },
] as const;

export type SignupSource = (typeof SIGNUP_SOURCES)[number]["value"];

export const SIGNUP_SOURCE_VALUES = SIGNUP_SOURCES.map((s) => s.value) as [SignupSource, ...SignupSource[]];

export function signupSourceLabel(value: string | null | undefined) {
  return SIGNUP_SOURCES.find((s) => s.value === value)?.label ?? (value ? value : "Not recorded");
}

/** First-touch campaign tags (utm_*, fbclid) remembered until sign-up. */
export const UTM_COOKIE = "lv_utm";
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
