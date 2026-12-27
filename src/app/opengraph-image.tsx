import { ImageResponse } from "next/og";

export const alt = "Baileys Furniture — British Crafted Living";

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#1A1816",
          padding: 44,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            border: "1.5px solid #8C5E35",
            borderRadius: 16,
            padding: "56px 64px",
            backgroundColor: "#1A1816",
          }}
        >
          {/* Top Monogram & Heritage Eyebrow */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
              }}
            >
              <div
                style={{
                  width: 60,
                  height: 60,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: "1.5px solid #8C5E35",
                  borderRadius: 10,
                  fontFamily: 'Georgia, "Times New Roman", serif',
                  fontWeight: 700,
                  fontSize: 30,
                  letterSpacing: "-0.04em",
                }}
              >
                <span style={{ color: "#FAF7F2" }}>B</span>
                <span style={{ color: "#8C5E35" }}>F</span>
              </div>
              <div
                style={{
                  marginLeft: 20,
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: "0.26em",
                    color: "#8C5E35",
                    textTransform: "uppercase",
                  }}
                >
                  BRITISH CRAFTED LIVING
                </span>
                <span
                  style={{
                    marginTop: 4,
                    fontSize: 16,
                    color: "#FAF7F2",
                    opacity: 0.72,
                  }}
                >
                  baileysfurniture.co.uk
                </span>
              </div>
            </div>
          </div>

          {/* Main Brand Headline */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 20,
            }}
          >
            <div
              style={{
                fontFamily: 'Georgia, "Times New Roman", serif',
                fontSize: 72,
                fontWeight: 700,
                color: "#FAF7F2",
                lineHeight: 1.08,
                letterSpacing: "-0.02em",
              }}
            >
              Baileys Furniture
            </div>
            <div
              style={{
                marginTop: 22,
                fontSize: 28,
                color: "#FAF7F2",
                opacity: 0.84,
                lineHeight: 1.4,
                maxWidth: 880,
              }}
            >
              Bespoke handcrafted beds, pocket mattresses, living sofas &amp;
              wardrobes delivered across mainland UK.
            </div>
          </div>

          {/* Bottom Trust Pills */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              paddingTop: 28,
              borderTop: "1px solid rgba(140, 94, 53, 0.35)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "10px 20px",
                borderRadius: 999,
                border: "1px solid rgba(140, 94, 53, 0.6)",
                color: "#FAF7F2",
                fontSize: 18,
                marginRight: 16,
              }}
            >
              2-Man UK Delivery
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "10px 20px",
                borderRadius: 999,
                border: "1px solid rgba(140, 94, 53, 0.6)",
                color: "#FAF7F2",
                fontSize: 18,
                marginRight: 16,
              }}
            >
              Cash on Delivery Available
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                padding: "10px 20px",
                borderRadius: 999,
                border: "1px solid rgba(140, 94, 53, 0.6)",
                color: "#8C5E35",
                fontSize: 18,
                fontWeight: 600,
              }}
            >
              Handcrafted to Order
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    },
  );
}
