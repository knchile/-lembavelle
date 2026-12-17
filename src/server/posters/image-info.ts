/**
 * Reads the type and pixel size of a PNG, JPEG or WebP image from its bytes,
 * so the poster renderer can size covers without decoding them.
 */
export type ImageInfo = { mime: "image/png" | "image/jpeg" | "image/webp"; width: number; height: number };

export function imageInfo(buf: Uint8Array): ImageInfo | null {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const ascii = (o: number, n: number) => String.fromCharCode(...buf.subarray(o, o + n));

  // PNG: signature, then the IHDR chunk holds width/height.
  if (buf.length >= 24 && dv.getUint32(0) === 0x89504e47 && ascii(12, 4) === "IHDR") {
    return { mime: "image/png", width: dv.getUint32(16), height: dv.getUint32(20) };
  }

  // JPEG: walk the markers to the first start-of-frame.
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2;
    while (o + 9 < buf.length) {
      if (buf[o] !== 0xff) return null;
      const marker = buf[o + 1];
      if (marker === 0xff) {
        o++;
        continue;
      }
      const len = dv.getUint16(o + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) return { mime: "image/jpeg", height: dv.getUint16(o + 5), width: dv.getUint16(o + 7) };
      o += 2 + len;
    }
    return null;
  }

  // WebP: RIFF container with a VP8, VP8L or VP8X chunk.
  if (buf.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8 ") return { mime: "image/webp", width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
    if (chunk === "VP8L") {
      const b = dv.getUint32(21, true);
      return { mime: "image/webp", width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (chunk === "VP8X") {
      const w = buf[24] | (buf[25] << 8) | (buf[26] << 16);
      const h = buf[27] | (buf[28] << 8) | (buf[29] << 16);
      return { mime: "image/webp", width: w + 1, height: h + 1 };
    }
  }
  return null;
}

/** Largest size with the image's aspect ratio that fits in the box. */
export function fitInside(w: number, h: number, maxW: number, maxH: number) {
  const s = Math.min(maxW / w, maxH / h);
  return { width: Math.round(w * s), height: Math.round(h * s) };
}
