import Link from "next/link";
import { cn } from "@/lib/utils";

/** Simple GET filter bar: tab links plus an optional search box. */
export function FilterTabs({
  basePath,
  param,
  current,
  options,
  keep = {},
}: {
  basePath: string;
  param: string;
  current: string;
  options: { value: string; label: string; count?: number }[];
  keep?: Record<string, string | undefined>;
}) {
  const href = (v: string) => {
    const sp = new URLSearchParams();
    for (const [k, val] of Object.entries(keep)) if (val) sp.set(k, val);
    if (v) sp.set(param, v);
    const qs = sp.toString();
    return `${basePath}${qs ? `?${qs}` : ""}`;
  };
  return (
    <div className="mb-6 flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Link
          key={o.value}
          href={href(o.value)}
          className={cn(
            "rounded-full border px-3 py-1 text-xs transition-colors",
            current === o.value ? "border-forest bg-forest text-ivory" : "border-forest/20 text-ink-soft hover:border-forest hover:text-forest",
          )}
        >
          {o.label}
          {o.count !== undefined && <span className="ml-1 opacity-70">{o.count}</span>}
        </Link>
      ))}
    </div>
  );
}

export function SearchBox({ basePath, q, placeholder, hidden = {} }: { basePath: string; q?: string; placeholder: string; hidden?: Record<string, string | undefined> }) {
  return (
    <form action={basePath} className="mb-6 flex max-w-md gap-2">
      {Object.entries(hidden).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <input
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        className="h-10 flex-1 rounded-[2px] border border-forest/20 bg-white px-3 text-sm focus:border-forest focus:outline-none"
      />
      <button className="h-10 rounded-[2px] bg-forest px-4 text-sm text-ivory">Search</button>
    </form>
  );
}

export function pageParam(v: string | string[] | undefined) {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

export function str(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}
