import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "Lembavelle — A world within words";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Shown when a lembavelle.com link is shared on WhatsApp, Facebook, X, etc.
export default async function OpengraphImage() {
  const logo = await readFile(join(process.cwd(), "public/brand/logo-stacked.png"));
  const src = `data:image/png;base64,${logo.toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#FEF9F6",
          color: "#3C2E29",
          fontFamily: "serif",
        }}
      >
        <img src={src} width={588} height={369} alt="" />
        <div style={{ display: "flex", marginTop: 36, fontSize: 26, letterSpacing: 10, textTransform: "uppercase", color: "#BF8D50" }}>
          A world within words
        </div>
      </div>
    ),
    size,
  );
}
