import type { Instrumentation } from "next";

/**
 * Called by Next.js whenever a page, server action or API route throws on the
 * server. Emails the owner (throttled) so outages are noticed straight away.
 */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  // NEXT_RUNTIME is inlined at build time, so the edge bundle drops this branch
  // (nodemailer can't load there).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.VERCEL_ENV !== "production") return;
    try {
      const { classifyError, sendOutageAlert } = await import("./server/alerts");
      const { kind, summary } = classifyError(err);
      await sendOutageAlert({
        kind,
        summary,
        path: `${request.method} ${request.path} (${context.routePath})`,
        digest: (err as { digest?: string })?.digest,
      });
    } catch (e) {
      console.error("[alerts] failed to send outage alert", e);
    }
  }
};
