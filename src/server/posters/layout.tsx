/**
 * Launch-poster layouts, rendered with next/og (Satori). Satori supports a
 * subset of CSS: every element with several children needs display:flex, and
 * text never shrinks to fit, so the helpers below cap the length of every
 * author-supplied string and pick font sizes from it. That keeps any title,
 * name or description inside the frame (see tests/posters.test.ts).
 */
import { fitInside } from "./image-info";
import { clip, storyCoverHeight } from "./text";

export { clip, posterHook, posterPrice, storyCoverHeight } from "./text";

export type PosterFormat = "feed" | "story";

export const POSTER_SIZE: Record<PosterFormat, { width: number; height: number }> = {
  feed: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
};

export type PosterData = {
  title: string;
  authorName: string;
  genre: string | null;
  hook: string | null;
  price: string;
  cover: { src: string; width: number; height: number } | null;
  logoSrc: string;
};

const C = {
  forest: "#14271F",
  ivory: "#F1EBD7",
  gold: "#C8A55A",
  muted: "rgba(241,235,215,0.65)",
  faint: "rgba(241,235,215,0.55)",
};

const titleSize = (len: number, format: PosterFormat) =>
  format === "feed"
    ? len <= 14 ? 84 : len <= 26 ? 72 : len <= 42 ? 60 : 52
    : len <= 20 ? 88 : len <= 34 ? 76 : len <= 52 ? 64 : 56;

function Badge() {
  return (
    <div style={{ display: "flex", alignItems: "center", alignSelf: "flex-start", background: C.gold, color: C.forest, borderRadius: 999, padding: "12px 22px", fontFamily: "Inter", fontWeight: 700, fontSize: 22, letterSpacing: 4 }}>
      <div style={{ width: 10, height: 10, borderRadius: 5, background: C.forest, marginRight: 12 }} />
      NOW LIVE
    </div>
  );
}

function Cover({ d, maxW, maxH }: { d: PosterData; maxW: number; maxH: number }) {
  if (d.cover) {
    const s = fitInside(d.cover.width, d.cover.height, maxW, maxH);
    return (
      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
      <img src={d.cover.src} width={s.width} height={s.height} style={{ borderRadius: 4, boxShadow: "0 40px 80px rgba(0,0,0,0.55)" }} />
    );
  }
  // Typographic cover, like the one the store shows for books without artwork.
  const w = Math.min(maxW, Math.round(maxH / 1.5));
  return (
    <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: w, height: Math.round(w * 1.5), background: "#2A4A3C", color: C.ivory, padding: Math.round(w * 0.09), borderRadius: 4, boxShadow: "0 40px 80px rgba(0,0,0,0.55)" }}>
      <div style={{ width: "33%", height: 2, background: "#A6B3A5" }} />
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: "Cormorant", fontWeight: 600, fontSize: Math.round(w * 0.13), lineHeight: 1.05 }}>{clip(d.title, 60)}</div>
        <div style={{ width: "25%", height: 2, background: "#A6B3A5", margin: `${Math.round(w * 0.06)}px 0` }} />
        <div style={{ fontFamily: "Inter", fontWeight: 600, fontSize: Math.round(w * 0.045), letterSpacing: 3, color: "#A6B3A5" }}>{clip(d.authorName, 40).toUpperCase()}</div>
      </div>
      <div style={{ fontFamily: "Cormorant", fontSize: Math.round(w * 0.05), opacity: 0.7 }}>lembavelle.</div>
    </div>
  );
}

function Footer({ d }: { d: PosterData }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", borderTop: "2px solid rgba(241,235,215,0.16)", paddingTop: 28 }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={d.logoSrc} width={241} height={56} />
        <div style={{ fontFamily: "Inter", fontWeight: 500, fontSize: 18, letterSpacing: 3, color: C.faint, marginTop: 10 }}>A WORLD WITHIN WORDS</div>
      </div>
      <div style={{ fontFamily: "Inter", fontWeight: 600, fontSize: 30, color: C.ivory }}>lembavelle.com</div>
    </div>
  );
}

function PriceRow({ d, style }: { d: PosterData; style?: React.CSSProperties }) {
  return (
    <div style={{ display: "flex", alignItems: "center", ...style }}>
      <div style={{ flexShrink: 0, fontFamily: "Cormorant", fontWeight: 600, fontSize: d.price.length > 6 ? 52 : 64, lineHeight: 1, color: C.ivory }}>{d.price}</div>
      <div style={{ flexShrink: 0, fontFamily: "Inter", fontWeight: 600, fontSize: 20, letterSpacing: 3, color: "rgba(241,235,215,0.6)", marginLeft: 14, marginRight: 22 }}>EBOOK</div>
      <div style={{ display: "flex", flexShrink: 0, whiteSpace: "nowrap", background: C.ivory, color: C.forest, fontFamily: "Inter", fontWeight: 700, fontSize: d.price.length > 6 ? 24 : 28, padding: "20px 30px", borderRadius: 999 }}>Read it now →</div>
    </div>
  );
}

export function PosterLayout({ d, format }: { d: PosterData; format: PosterFormat }) {
  const { width, height } = POSTER_SIZE[format];
  const title = clip(d.title, 80);
  const author = clip(d.authorName, 42);
  const genre = d.genre ? clip(d.genre, 34).toUpperCase() : null;
  const story = format === "story";
  const hook = d.hook ? clip(d.hook, story ? 130 : 110) : null;

  const bg = {
    display: "flex",
    width,
    height,
    backgroundColor: C.forest,
    backgroundImage:
      "radial-gradient(circle at 82% 18%, rgba(200,165,90,0.30), rgba(20,39,31,0) 55%), radial-gradient(circle at 0% 100%, rgba(166,179,165,0.14), rgba(20,39,31,0) 50%)",
  } as const;

  const text = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {genre && <div style={{ fontFamily: "Inter", fontWeight: 600, fontSize: 22, letterSpacing: 4, color: C.gold }}>{genre}</div>}
      <div style={{ fontFamily: "Cormorant", fontWeight: 600, fontSize: titleSize(title.length, format), lineHeight: 1, color: C.ivory, marginTop: 12 }}>{title}</div>
      <div style={{ display: "flex", fontFamily: "Inter", fontWeight: 500, fontSize: 30, color: "rgba(241,235,215,0.8)", marginTop: 14 }}>
        by<span style={{ fontWeight: 600, color: C.ivory, marginLeft: 8 }}>{author}</span>
      </div>
      {hook && <div style={{ fontFamily: "Cormorant", fontWeight: 500, fontSize: story ? 40 : 34, lineHeight: 1.18, color: "rgba(241,235,215,0.92)", marginTop: 24 }}>{hook}</div>}
    </div>
  );

  if (!story) {
    return (
      <div style={bg}>
        <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: 76, right: 76, top: 72, bottom: 64 }}>
          <div style={{ display: "flex", flexGrow: 1 }}>
            <div style={{ display: "flex", flexDirection: "column", width: 520 }}>
              <Badge />
              <div style={{ display: "flex", marginTop: 36 }}>{text}</div>
              <PriceRow d={d} style={{ marginTop: "auto" }} />
            </div>
            <div style={{ display: "flex", flexGrow: 1, alignItems: "center", justifyContent: "flex-end" }}>
              <Cover d={d} maxW={370} maxH={600} />
            </div>
          </div>
          <div style={{ display: "flex", height: 36 }} />
          <Footer d={d} />
        </div>
      </div>
    );
  }

  // Story: keep everything inside Instagram/WhatsApp's safe zone (the top
  // 230px and bottom 260px are covered by the app's own controls).
  return (
    <div style={bg}>
      <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: 80, right: 80, top: 230, bottom: 260 }}>
        <Badge />
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center", paddingBottom: 36 }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 40 }}>
            <Cover d={d} maxW={460} maxH={storyCoverHeight(title, author, hook)} />
          </div>
          {text}
          <PriceRow d={d} style={{ marginTop: 32 }} />
          <div style={{ fontFamily: "Inter", fontWeight: 500, fontSize: 21, color: C.muted, marginTop: 20 }}>
            Pay with MTN · Airtel · Zamtel or card  ·  Read on any device
          </div>
        </div>
        <Footer d={d} />
      </div>
    </div>
  );
}
