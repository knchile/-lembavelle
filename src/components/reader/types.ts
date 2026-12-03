export type ReaderTheme = "light" | "sepia" | "dark";
export type TocItem = { label: string; href: string; depth: number };
export type Bookmark = { id: string; location: string; label: string | null };

export const THEMES: Record<ReaderTheme, { bg: string; fg: string; ui: string }> = {
  light: { bg: "#FFFFFF", fg: "#171B18", ui: "#F1EBD7" },
  sepia: { bg: "#F1EBD7", fg: "#2b2a24", ui: "#EAE3D1" },
  dark: { bg: "#14271F", fg: "#EAE3D1", ui: "#0f1d17" },
};

/** Imperative handle the reader shell uses to drive a format-specific view. */
export type ViewHandle = {
  next: () => void;
  prev: () => void;
  goTo: (location: string) => void;
};

export type ViewProps = {
  data: ArrayBuffer;
  initialLocation: string | null;
  theme: ReaderTheme;
  fontScale: number; // 80–200 (%)
  onReady: (toc: TocItem[]) => void;
  onLocation: (loc: { location: string; percent: number; label: string }) => void;
  registerHandle: (h: ViewHandle) => void;
};
