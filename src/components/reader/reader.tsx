"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Bookmark as BookmarkIcon, ChevronLeft, ChevronRight, List, Minus, Plus, X } from "lucide-react";
import { addBookmarkAction, removeBookmarkAction, saveProgressAction } from "@/actions/reader";
import { cn } from "@/lib/utils";
import { THEMES, type Bookmark, type ReaderTheme, type TocItem, type ViewHandle } from "./types";

const EpubView = dynamic(() => import("./epub-view"), { ssr: false });
const PdfView = dynamic(() => import("./pdf-view"), { ssr: false });

const PREFS_KEY = "lv-reader-prefs";

export function Reader({
  bookId,
  title,
  author,
  backHref,
  sourceUrl,
  initialLocation,
  initialBookmarks,
  sample,
}: {
  bookId: string;
  title: string;
  author: string;
  backHref: string;
  sourceUrl: string; // API endpoint that returns a short-lived signed URL
  initialLocation: string | null;
  initialBookmarks: Bookmark[];
  sample?: boolean;
}) {
  const [data, setData] = useState<ArrayBuffer | null>(null);
  const [format, setFormat] = useState<"epub" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [watermark, setWatermark] = useState<string | null>(null);
  const [theme, setTheme] = useState<ReaderTheme>("light");
  const [fontScale, setFontScale] = useState(100);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [panel, setPanel] = useState<null | "toc" | "bookmarks">(null);
  const [loc, setLoc] = useState<{ location: string; percent: number; label: string } | null>(null);
  const [bookmarks, setBookmarks] = useState(initialBookmarks);
  const [tocEl, setTocEl] = useState<HTMLDivElement | null>(null);
  const handle = useRef<ViewHandle | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore display preferences (per device).
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}");
      if (p.theme in THEMES) setTheme(p.theme);
      if (typeof p.fontScale === "number") setFontScale(Math.min(200, Math.max(80, p.fontScale)));
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ theme, fontScale }));
    } catch {
      /* ignore */
    }
  }, [theme, fontScale]);

  // Fetch a fresh signed URL, then the file bytes (kept in memory only).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(sourceUrl, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Could not open this book.");
        const file = await fetch(json.url, { cache: "no-store", credentials: "include" });
        if (!file.ok) throw new Error("Could not download the book file.");
        const buf = await file.arrayBuffer();
        if (!cancelled) {
          setFormat(json.format === "pdf" ? "pdf" : "epub");
          setWatermark(typeof json.watermark === "string" ? json.watermark : null);
          setData(buf);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  const onLocation = useCallback(
    (l: { location: string; percent: number; label: string }) => {
      setLoc(l);
      if (sample) return;
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveProgressAction({ bookId, location: l.location, percent: l.percent }).catch(() => {});
      }, 1200);
    },
    [bookId, sample],
  );
  const registerHandle = useCallback((h: ViewHandle) => {
    handle.current = h;
  }, []);

  async function addBookmark() {
    if (!loc || sample) return;
    const res = await addBookmarkAction({ bookId, location: loc.location, label: loc.label || `${loc.percent}%` });
    if (res.ok) setBookmarks((b) => [res.bookmark, ...b]);
  }
  async function removeBookmark(id: string) {
    setBookmarks((b) => b.filter((x) => x.id !== id));
    await removeBookmarkAction(id);
  }

  const t = THEMES[theme];
  const viewProps = { data: data!, initialLocation, theme, fontScale, onReady: setToc, onLocation, registerHandle };

  return (
    <div className="fixed inset-0 flex flex-col" style={{ background: t.bg, color: t.fg }} onContextMenu={(e) => e.preventDefault()}>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:px-5" style={{ borderColor: `${t.fg}22`, background: t.ui }}>
        <Link href={backHref} className="inline-flex h-9 items-center gap-1 text-sm opacity-80 hover:opacity-100" aria-label="Close reader">
          <ChevronLeft size={18} /> <span className="hidden sm:inline">{sample ? "Back to book" : "Library"}</span>
        </Link>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate font-display text-lg leading-tight">{title}</p>
          <p className="truncate text-[11px] opacity-60">
            {author}
            {sample && " · Preview"}
          </p>
        </div>
        <button type="button" onClick={() => setPanel(panel === "toc" ? null : "toc")} className="h-9 w-9" aria-label="Table of contents">
          <List size={18} className="mx-auto" />
        </button>
        {!sample && (
          <button type="button" onClick={() => setPanel(panel === "bookmarks" ? null : "bookmarks")} className="h-9 w-9" aria-label="Bookmarks">
            <BookmarkIcon size={18} className="mx-auto" />
          </button>
        )}
        <div className="hidden items-center gap-1 sm:flex">
          <button type="button" onClick={() => setFontScale((f) => Math.max(80, f - 10))} className="h-9 w-9" aria-label="Smaller text">
            <Minus size={16} className="mx-auto" />
          </button>
          <span className="w-10 text-center text-xs">{fontScale}%</span>
          <button type="button" onClick={() => setFontScale((f) => Math.min(200, f + 10))} className="h-9 w-9" aria-label="Larger text">
            <Plus size={16} className="mx-auto" />
          </button>
        </div>
        <div className="flex gap-1" role="radiogroup" aria-label="Reading mode">
          {(Object.keys(THEMES) as ReaderTheme[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={theme === k}
              aria-label={`${k} mode`}
              onClick={() => setTheme(k)}
              className={cn("h-6 w-6 rounded-full border", theme === k && "ring-2 ring-offset-1")}
              style={{ background: THEMES[k].bg, borderColor: `${t.fg}44` }}
            />
          ))}
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <aside
          className={cn("absolute inset-y-0 left-0 z-20 w-80 max-w-[85%] overflow-y-auto border-r p-5 shadow-xl transition-transform", panel ? "translate-x-0" : "-translate-x-full")}
          style={{ background: t.ui, borderColor: `${t.fg}22` }}
          aria-hidden={!panel}
        >
          <div className="mb-4 flex items-center justify-between">
            <p className="font-display text-xl">{panel === "bookmarks" ? "Bookmarks" : "Contents"}</p>
            <button type="button" onClick={() => setPanel(null)} aria-label="Close panel">
              <X size={18} />
            </button>
          </div>
          <div className={panel === "toc" ? "" : "hidden"}>
            {format === "pdf" ? (
              <div ref={setTocEl} />
            ) : toc.length ? (
              <ul className="space-y-1 text-sm">
                {toc.map((i) => (
                  <li key={i.href + i.label} style={{ paddingLeft: i.depth * 12 }}>
                    <button
                      type="button"
                      className="w-full py-1.5 text-left hover:underline"
                      onClick={() => {
                        handle.current?.goTo(i.href);
                        setPanel(null);
                      }}
                    >
                      {i.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm opacity-60">No table of contents.</p>
            )}
          </div>
          {panel === "bookmarks" && (
            <div>
              <button type="button" onClick={addBookmark} className="mb-4 w-full border px-3 py-2 text-sm" style={{ borderColor: `${t.fg}44` }}>
                + Bookmark this page
              </button>
              {bookmarks.length ? (
                <ul className="space-y-2 text-sm">
                  {bookmarks.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        className="min-w-0 flex-1 truncate text-left hover:underline"
                        onClick={() => {
                          handle.current?.goTo(b.location);
                          setPanel(null);
                        }}
                      >
                        {b.label || "Bookmark"}
                      </button>
                      <button type="button" onClick={() => removeBookmark(b.id)} aria-label="Remove bookmark" className="opacity-60 hover:opacity-100">
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm opacity-60">No bookmarks yet.</p>
              )}
            </div>
          )}
        </aside>

        <button type="button" onClick={() => handle.current?.prev()} className="hidden w-14 shrink-0 items-center justify-center opacity-40 hover:opacity-90 md:flex" aria-label="Previous page">
          <ChevronLeft size={28} />
        </button>
        <div className="relative min-w-0 flex-1 px-2 py-4 sm:px-6">
          {error ? (
            <div className="mx-auto mt-20 max-w-md text-center">
              <p className="font-display text-2xl">We couldn&apos;t open this book.</p>
              <p className="mt-2 text-sm opacity-70">{error}</p>
            </div>
          ) : !data ? (
            <p className="mt-20 text-center text-sm opacity-60">Opening your book…</p>
          ) : format === "pdf" ? (
            <PdfView {...viewProps} tocContainer={tocEl} />
          ) : (
            <EpubView {...viewProps} />
          )}
          {data && watermark && <Watermark text={watermark} color={t.fg} />}
        </div>
        <button type="button" onClick={() => handle.current?.next()} className="hidden w-14 shrink-0 items-center justify-center opacity-40 hover:opacity-90 md:flex" aria-label="Next page">
          <ChevronRight size={28} />
        </button>
      </div>

      <footer className="flex h-12 shrink-0 items-center gap-3 border-t px-4 text-xs" style={{ borderColor: `${t.fg}22`, background: t.ui }}>
        <button type="button" onClick={() => handle.current?.prev()} className="md:hidden" aria-label="Previous page">
          <ChevronLeft size={20} />
        </button>
        <span className="truncate opacity-70">{loc?.label}</span>
        <div className="mx-2 h-1 flex-1 overflow-hidden rounded-full" style={{ background: `${t.fg}22` }} role="progressbar" aria-valuenow={loc?.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-1" style={{ width: `${loc?.percent ?? 0}%`, background: t.fg }} />
        </div>
        <span className="w-10 text-right opacity-70">{loc?.percent ?? 0}%</span>
        <div className="flex items-center gap-1 sm:hidden">
          <button type="button" onClick={() => setFontScale((f) => Math.max(80, f - 10))} aria-label="Smaller text" className="px-1">
            A-
          </button>
          <button type="button" onClick={() => setFontScale((f) => Math.min(200, f + 10))} aria-label="Larger text" className="px-1">
            A+
          </button>
        </div>
        <button type="button" onClick={() => handle.current?.next()} className="md:hidden" aria-label="Next page">
          <ChevronRight size={20} />
        </button>
      </footer>
    </div>
  );
}

/**
 * Faint, repeating "Licensed to <buyer>" mark over the page, plus a footer
 * line. It doesn't block reading or clicks, but it shows up in screenshots
 * and photos, so a leaked page can be traced to the account it came from.
 */
function Watermark({ text, color }: { text: string; color: string }) {
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="260"><text x="210" y="130" fill="${color}" fill-opacity="0.09" font-family="Inter, Arial, sans-serif" font-size="15" text-anchor="middle" transform="rotate(-28 210 130)">${esc}</text></svg>`;
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 select-none"
        style={{ backgroundImage: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`, backgroundRepeat: "repeat" }}
      />
      <p aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 select-none truncate px-2 text-center text-[10px] opacity-50">
        {text} · Bought on lembavelle.com · Please don&apos;t share
      </p>
    </>
  );
}
