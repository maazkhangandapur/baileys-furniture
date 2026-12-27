import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#1A1816",
          padding: 14,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            border: "2px solid #8C5E35",
            borderRadius: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              fontFamily: 'Georgia, "Times New Roman", serif',
              fontWeight: 700,
              fontSize: 78,
              letterSpacing: "-0.04em",
              lineHeight: 1,
            }}
          >
            <span style={{ color: "#FAF7F2" }}>B</span>
            <span style={{ color: "#8C5E35" }}>F</span>
          </div>
          <div
            style={{
              marginTop: 10,
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.28em",
              color: "#FAF7F2",
              opacity: 0.78,
            }}
          >
            BAILEYS
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
