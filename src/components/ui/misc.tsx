import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("border hairline bg-white", className)} {...props} />;
}

const badgeTones = {
  neutral: "bg-cream text-charcoal",
  forest: "bg-forest text-ivory",
  sage: "bg-sage/30 text-forest",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
} as const;

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: keyof typeof badgeTones }) {
  return (
    <span
      className={cn("inline-flex items-center rounded-[2px] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider", badgeTones[tone], className)}
      {...props}
    />
  );
}

const statusTone: Record<string, keyof typeof badgeTones> = {
  draft: "neutral",
  submitted: "warning",
  under_review: "warning",
  approved: "sage",
  published: "success",
  rejected: "danger",
  unpublished: "neutral",
  pending: "warning",
  awaiting_payment: "warning",
  initiated: "neutral",
  unknown: "warning",
  paid: "success",
  successful: "success",
  failed: "danger",
  cancelled: "neutral",
  refunded: "neutral",
  requested: "warning",
  visible: "success",
  hidden: "neutral",
  active: "success",
  suspended: "danger",
  shipped: "sage",
  delivered: "success",
  not_required: "neutral",
  archived: "neutral",
  subscribed: "success",
  unsubscribed: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTone[status] ?? "neutral"}>{status.replace(/_/g, " ")}</Badge>;
}

export function Alert({ tone = "info", children, className }: { tone?: "info" | "success" | "error" | "warning"; children: ReactNode; className?: string }) {
  const tones = {
    info: "border-forest/20 bg-cream/70 text-charcoal",
    success: "border-success/30 bg-success/5 text-success",
    error: "border-danger/30 bg-danger/5 text-danger",
    warning: "border-warning/30 bg-warning/5 text-warning",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("border px-4 py-3 text-sm leading-relaxed", tones[tone], className)}>
      {children}
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="border border-dashed hairline bg-white/50 px-6 py-14 text-center">
      <p className="font-display text-2xl text-forest">{title}</p>
      {body && <p className="mx-auto mt-2 max-w-md text-sm text-ink-soft">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function SectionHeading({ eyebrow, title, action, className }: { eyebrow?: string; title: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-8 flex flex-wrap items-end justify-between gap-4 border-b hairline pb-5 md:mb-10", className)}>
      <div>
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h2 className="text-3xl text-forest md:text-[2.6rem] md:leading-tight">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export function Stars({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  // value: 0–5 (may be fractional)
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = Math.max(0, Math.min(1, value - (i - 1)));
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden>
            <defs>
              <linearGradient id={`s${i}-${Math.round(fill * 100)}`}>
                <stop offset={`${fill * 100}%`} stopColor="#14271F" />
                <stop offset={`${fill * 100}%`} stopColor="#A6B3A5" stopOpacity="0.45" />
              </linearGradient>
            </defs>
            <path
              fill={`url(#s${i}-${Math.round(fill * 100)})`}
              d="M10 1.5l2.6 5.5 6 .7-4.5 4.1 1.2 5.9L10 14.8l-5.3 2.9 1.2-5.9L1.4 7.7l6-.7z"
            />
          </svg>
        );
      })}
    </span>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="border hairline bg-white p-5">
      <p className="eyebrow">{label}</p>
      <p className="mt-3 font-display text-3xl text-forest">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-soft">{hint}</p>}
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto border hairline bg-white", className)}>
      <table className="w-full min-w-[640px] text-left text-sm [&_td]:border-t [&_td]:border-forest/10 [&_td]:px-4 [&_td]:py-3 [&_th]:bg-cream/60 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-ink-soft">
        {children}
      </table>
    </div>
  );
}
