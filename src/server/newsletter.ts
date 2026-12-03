import "server-only";

/**
 * Newsletter provider abstraction. Subscribers are always stored in our own
 * database (the source of truth); an optional external provider is synced for
 * campaign sending. Add new providers by implementing `NewsletterProvider`.
 */
export interface NewsletterProvider {
  name: string;
  subscribe(input: { email: string; name?: string | null; interests: string[] }): Promise<void>;
  unsubscribe(email: string): Promise<void>;
}

const databaseOnly: NewsletterProvider = {
  name: "database",
  async subscribe() {},
  async unsubscribe() {},
};

/** Brevo (formerly Sendinblue) — generous free tier, good African deliverability. */
const brevo: NewsletterProvider = {
  name: "brevo",
  async subscribe({ email, name, interests }) {
    const listId = Number(process.env.BREVO_LIST_ID);
    const res = await fetch("https://api.brevo.com/v3/contacts", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY ?? "", "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        email,
        attributes: { FIRSTNAME: name?.split(" ")[0] ?? "", INTERESTS: interests.join(",") },
        listIds: Number.isFinite(listId) ? [listId] : undefined,
        updateEnabled: true,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok && res.status !== 204) throw new Error(`Brevo responded ${res.status}`);
  },
  async unsubscribe(email) {
    await fetch(`https://api.brevo.com/v3/contacts/${encodeURIComponent(email)}`, {
      method: "PUT",
      headers: { "api-key": process.env.BREVO_API_KEY ?? "", "content-type": "application/json" },
      body: JSON.stringify({ emailBlacklisted: true }),
      signal: AbortSignal.timeout(10000),
    });
  },
};

export function newsletterProvider(): NewsletterProvider {
  if (process.env.NEWSLETTER_PROVIDER === "brevo" && process.env.BREVO_API_KEY) return brevo;
  return databaseOnly;
}
