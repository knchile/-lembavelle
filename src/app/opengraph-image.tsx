import { ImageResponse } from "next/og";

export const alt = "lembavelle. — A world within words";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#14271F",
          color: "#F1EBD7",
          padding: "72px 80px",
          fontFamily: "serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 8, textTransform: "uppercase", color: "#A6B3A5" }}>A world within words</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 150, lineHeight: 1 }}>lembavelle.</div>
          <div style={{ display: "flex", marginTop: 28, fontSize: 40, color: "#EAE3D1" }}>Every story deserves to be read.</div>
        </div>
        <div style={{ display: "flex", height: 2, background: "#A6B3A5", opacity: 0.5 }} />
      </div>
    ),
    size,
  );
}
