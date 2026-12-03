"use client";

import { useEffect, useRef } from "react";
import ePub, { type Book, type Rendition, type NavItem } from "epubjs";
import { THEMES, type TocItem, type ViewProps } from "./types";

function flatten(items: NavItem[], depth = 0, out: TocItem[] = []) {
  for (const i of items) {
    out.push({ label: i.label.trim(), href: i.href, depth });
    if (i.subitems?.length) flatten(i.subitems, depth + 1, out);
  }
  return out;
}

export default function EpubView({ data, initialLocation, theme, fontScale, onReady, onLocation, registerHandle }: ViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const rendition = useRef<Rendition | null>(null);
  const book = useRef<Book | null>(null);
  const cb = useRef({ onReady, onLocation });
  cb.current = { onReady, onLocation };

  useEffect(() => {
    if (!el.current) return;
    const b = ePub(data);
    book.current = b;
    const r = b.renderTo(el.current, { width: "100%", height: "100%", flow: "paginated", spread: "auto", allowScriptedContent: false });
    rendition.current = r;
    r.display(initialLocation || undefined).catch(() => r.display());
    b.loaded.navigation.then((nav) => cb.current.onReady(flatten(nav.toc)));
    // Locations enable accurate percentages; generated once per open.
    b.ready.then(() => b.locations.generate(1200)).catch(() => {});
    r.on("relocated", (loc: { start: { cfi: string; href: string; percentage?: number } }) => {
      const pct = b.locations.length() ? b.locations.percentageFromCfi(loc.start.cfi) : (loc.start.percentage ?? 0);
      const nav = b.navigation?.get(loc.start.href);
      cb.current.onLocation({ location: loc.start.cfi, percent: Math.round(pct * 100), label: nav?.label?.trim() ?? "" });
    });
    const keys = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") r.next();
      if (e.key === "ArrowLeft") r.prev();
    };
    r.on("keyup", keys);
    document.addEventListener("keyup", keys);
    registerHandle({ next: () => r.next(), prev: () => r.prev(), goTo: (loc) => r.display(loc) });
    return () => {
      document.removeEventListener("keyup", keys);
      r.destroy();
      b.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    const r = rendition.current;
    if (!r) return;
    const t = THEMES[theme];
    r.themes.override("color", t.fg);
    r.themes.override("background", t.bg);
    r.themes.override("line-height", "1.7");
    r.themes.fontSize(`${fontScale}%`);
  }, [theme, fontScale]);

  return <div ref={el} className="h-full w-full" />;
}
