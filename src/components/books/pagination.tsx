import Link from "next/link";

export function Pagination({ page, pages, params, basePath }: { page: number; pages: number; params: Record<string, string | undefined>; basePath: string }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return `${basePath}${qs ? `?${qs}` : ""}`;
  };
  return (
    <nav aria-label="Pagination" className="mt-14 flex items-center justify-center gap-2 text-sm">
      {page > 1 && (
        <Link href={href(page - 1)} className="border hairline px-4 py-2 hover:bg-white">
          ← Previous
        </Link>
      )}
      <span className="px-4 text-ink-soft">
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} className="border hairline px-4 py-2 hover:bg-white">
          Next →
        </Link>
      )}
    </nav>
  );
}
