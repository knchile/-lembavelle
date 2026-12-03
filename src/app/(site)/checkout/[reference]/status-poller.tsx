"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export function StatusPoller({ reference, token, initial }: { reference: string; token?: string; initial: string }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [elapsed, setElapsed] = useState(0);
  const started = useRef(Date.now());

  useEffect(() => {
    if (status === "paid" || status === "failed" || status === "cancelled") return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      const secs = Math.round((Date.now() - started.current) / 1000);
      setElapsed(secs);
      if (secs > 600) return; // stop after 10 minutes; reconciliation cron continues server-side
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(reference)}/status${token ? `?t=${encodeURIComponent(token)}` : ""}`, { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          if (json.orderStatus !== status || json.paymentStatus === "failed") {
            setStatus(json.orderStatus);
            router.refresh();
          }
        }
      } catch {
        /* network blip; try again */
      }
      setTimeout(tick, secs < 60 ? 4000 : 10000);
    };
    const t = setTimeout(tick, 3000);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [reference, token, status, router]);

  if (status === "paid" || status === "failed" || status === "cancelled") return null;
  return (
    <p className="flex items-center gap-2 text-sm text-ink-soft" aria-live="polite">
      <Loader2 size={16} className="animate-spin text-forest" />
      Waiting for payment confirmation{elapsed > 0 ? ` (${elapsed}s)` : ""}…
    </p>
  );
}
