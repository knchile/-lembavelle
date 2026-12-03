import Image from "next/image";
import { cn } from "@/lib/utils";

const PALETTES = [
  { bg: "#14271F", fg: "#F1EBD7", accent: "#A6B3A5" },
  { bg: "#2A4A3C", fg: "#F1EBD7", accent: "#EAE3D1" },
  { bg: "#EAE3D1", fg: "#14271F", accent: "#7D8C7C" },
  { bg: "#171B18", fg: "#EAE3D1", accent: "#A6B3A5" },
  { bg: "#A6B3A5", fg: "#14271F", accent: "#F1EBD7" },
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Book cover with a 2:3 aspect ratio. Falls back to a typographic cover. */
export function BookCover({
  title,
  author,
  coverUrl,
  className,
  sizes = "(min-width: 1024px) 220px, 40vw",
  priority,
}: {
  title: string;
  author: string;
  coverUrl: string | null;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const p = PALETTES[hash(title) % PALETTES.length];
  return (
    <div
      className={cn(
        "relative aspect-[2/3] w-full overflow-hidden rounded-[2px] shadow-[var(--shadow-book)]",
        "before:absolute before:inset-y-0 before:left-0 before:z-10 before:w-[6%] before:bg-gradient-to-r before:from-black/25 before:to-transparent",
        className,
      )}
      style={{ background: p.bg }}
    >
      {coverUrl ? (
        <Image src={coverUrl} alt={`Cover of ${title}`} fill sizes={sizes} className="object-cover" priority={priority} />
      ) : (
        <div className="flex h-full flex-col justify-between p-[9%]" style={{ color: p.fg }}>
          <div className="h-px w-1/3" style={{ background: p.accent }} />
          <div>
            <p className="font-display text-[clamp(1rem,9cqw,1.9rem)] leading-[1.05]" style={{ containerType: "inline-size" } as React.CSSProperties}>
              {title}
            </p>
            <div className="my-[8%] h-px w-1/4" style={{ background: p.accent }} />
            <p className="text-[clamp(0.55rem,3cqw,0.8rem)] font-medium uppercase tracking-[0.2em]" style={{ color: p.accent }}>
              {author}
            </p>
          </div>
          <p className="font-display text-[0.7rem] opacity-70">lembavelle.</p>
        </div>
      )}
    </div>
  );
}
