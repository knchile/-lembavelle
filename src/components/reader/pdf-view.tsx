"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Document, Outline, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import type { ViewProps } from "./types";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

export default function PdfView({ data, initialLocation, theme, fontScale, onReady, onLocation, registerHandle, tocContainer }: ViewProps & { tocContainer?: HTMLElement | null }) {
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(Math.max(1, Number(initialLocation) || 1));
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const file = useMemo(() => ({ data: new Uint8Array(data.slice(0)) }), [data]);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.min(e.contentRect.width - 16, 900)));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    registerHandle({
      next: () => setPage((p) => Math.min(p + 1, pages || p + 1)),
      prev: () => setPage((p) => Math.max(1, p - 1)),
      goTo: (loc) => setPage(Math.max(1, Number(loc) || 1)),
    });
  }, [pages, registerHandle]);

  useEffect(() => {
    if (pages) onLocation({ location: String(page), percent: Math.round((page / pages) * 100), label: `Page ${page} of ${pages}` });
    wrap.current?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pages]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setPage((p) => Math.min(p + 1, pages || p));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(1, p - 1));
    };
    document.addEventListener("keyup", keys);
    return () => document.removeEventListener("keyup", keys);
  }, [pages]);

  return (
    <div ref={wrap} className="h-full w-full overflow-auto" style={{ filter: theme === "dark" ? "invert(0.88) hue-rotate(180deg)" : theme === "sepia" ? "sepia(0.25)" : undefined }}>
      {/* suspense={false}: react-pdf v11 suspends by default, which discards this
          component's memoised `file` on every retry and restarts the load forever. */}
      <Document
        file={file}
        suspense={false}
        onLoadSuccess={(pdf) => {
          setPages(pdf.numPages);
          setPage((p) => Math.min(p, pdf.numPages));
          onReady([]);
        }}
        loading={<p className="p-8 text-center text-sm">Opening book…</p>}
        error={<p className="p-8 text-center text-sm">This PDF could not be opened.</p>}
        className="flex justify-center py-2"
      >
        <Page pageNumber={page} width={Math.round(width * (fontScale / 100))} renderAnnotationLayer={false} />
        {tocContainer && <OutlinePortal container={tocContainer} onItem={(n) => setPage(n)} />}
      </Document>
    </div>
  );
}

function OutlinePortal({ container, onItem }: { container: HTMLElement; onItem: (page: number) => void }) {
  // Render the PDF outline (table of contents) inside the reader's TOC panel.
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => setEl(container), [container]);
  if (!el) return null;
  return (
    <PortalInto target={el}>
      <Outline onItemClick={({ pageNumber }) => onItem(Number(pageNumber))} className="pdf-outline text-sm [&_a]:block [&_a]:py-1.5 [&_a]:hover:underline [&_ul]:pl-3" />
    </PortalInto>
  );
}

function PortalInto({ target, children }: { target: HTMLElement; children: React.ReactNode }) {
  return createPortal(children, target);
}
