/** Text helpers for the launch posters (kept free of JSX so they are easy to test). */

/** Cut text at a word boundary and add an ellipsis when it is longer than max. */
export function clip(text: string, max: number) {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:·&—–-]+$/, "")}…`;
}

/**
 * A short line for the poster: the subtitle when there is one, otherwise the
 * first sentence of the description with Markdown removed.
 */
export function posterHook(subtitle: string | null, description: string, max = 120): string | null {
  if (subtitle && subtitle.trim().length >= 12) return clip(subtitle, max);
  const plain = description
    .replace(/!\[[^\]]*]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/^#+\s*/gm, "")
    .replace(/[*_`>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length < 12) return null;
  const sentence = /^(.{20,}?[.!?])(\s|$)/.exec(plain)?.[1] ?? plain;
  return clip(sentence, max);
}

/** "K30" for whole kwacha, "K30.50" otherwise, "Free" for zero. */
export function posterPrice(minor: number) {
  if (minor <= 0) return "Free";
  const whole = Math.floor(minor / 100);
  const cents = minor % 100;
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return cents ? `K${grouped}.${String(cents).padStart(2, "0")}` : `K${grouped}`;
}

/** Less text leaves room for a bigger cover on the story poster. */
export function storyCoverHeight(title: string, author: string, hook: string | null) {
  const weight = title.length + (hook?.length ?? 0) * 0.6 + author.length * 0.3;
  return weight < 60 ? 660 : weight < 110 ? 580 : 500;
}
