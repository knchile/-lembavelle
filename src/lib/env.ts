import "server-only";

/** Centralised, typed access to configuration. Never import in client code. */
export const env = {
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get siteName() {
    return process.env.SITE_NAME ?? "lembavelle.";
  },
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
  get appSecret() {
    const s = process.env.APP_SECRET;
    if (!s || s.length < 32) {
      if (process.env.NODE_ENV === "production") throw new Error("APP_SECRET must be set (32+ chars)");
      return "dev-only-insecure-secret-change-me-please-000000";
    }
    return s;
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
};
