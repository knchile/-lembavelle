export const AUDIO_MIME = { mp3: "audio/mpeg", m4a: "audio/mp4" } as const;
export type AudioFormat = keyof typeof AUDIO_MIME;

/** 80 MB holds well over an hour of speech at 128 kbps. */
export const AUDIO_MAX_BYTES = 80 * 1024 * 1024;

/** Browsers are sent at most this much per request, so a listener only uses data for what they hear. */
export const AUDIO_CHUNK_BYTES = 1024 * 1024;

export function detectAudioFormat(filename: string): AudioFormat | null {
  const ext = /\.([a-z0-9]+)\s*$/i.exec(filename)?.[1]?.toLowerCase();
  return ext === "mp3" || ext === "m4a" ? ext : null;
}

/** Check the file's first bytes; names and reported types can't be trusted. */
export function looksLikeAudio(format: AudioFormat, head: Uint8Array) {
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (format === "mp3") return ascii(0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
  return ascii(4, 8) === "ftyp";
}

/** "03 Chapter 2- Walking away.mp3" → "Chapter 2- Walking away" */
export function titleFromFilename(filename: string) {
  const name = filename.replace(/\.[a-z0-9]+\s*$/i, "").replace(/_/g, " ").trim();
  return (name.replace(/^\d{1,3}\s*[-–.)]?\s+/, "").trim() || name || "Chapter").slice(0, 200);
}

/** Parse a Range header into inclusive byte positions, capped to one chunk. Null = not satisfiable. */
export function audioRange(header: string | null, size: number, chunk = AUDIO_CHUNK_BYTES): { start: number; end: number } | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  let start = 0;
  let last = size - 1;
  if (m && (m[1] || m[2])) {
    if (m[1]) {
      start = Number(m[1]);
      if (m[2]) last = Math.min(last, Number(m[2]));
    } else {
      start = Math.max(0, size - Number(m[2]));
    }
  }
  if (size <= 0 || start > last) return null;
  return { start, end: Math.min(last, start + chunk - 1) };
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function formatLength(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  return h ? `${h} hr ${minutes % 60} min` : `${minutes} min`;
}
