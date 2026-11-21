import { ImageResponse } from "next/og";

// The picture shown when merismos.io is shared in chats and social posts.
export const alt = "Merismos: grow on evidence, not guesswork";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ background: "#121314", color: "#f5f5f3", display: "flex", height: "100%", padding: "72px 80px", width: "100%" }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ alignItems: "center", display: "flex", fontSize: 40, fontWeight: 600, gap: 18, letterSpacing: "-0.02em" }}>
            <svg width="48" height="48" viewBox="0 0 24 24">
              <path d="M3 3h11v7h7v11H3V3Z" fill="#f5f5f3" />
              <rect x="16" y="3" width="5" height="5" fill="#2f55d4" />
            </svg>
            merismos
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 84, fontWeight: 600, letterSpacing: "-0.045em", lineHeight: 1 }}>
            <span>Grow on evidence,</span>
            <span style={{ color: "#a9b9f1" }}>not guesswork.</span>
          </div>
          <div style={{ color: "rgba(245,245,243,0.72)", display: "flex", fontSize: 30 }}>
            Your website, your customers and your ads, turned into one clear next step.
          </div>
        </div>
        <div style={{ alignItems: "center", display: "flex", marginLeft: 40 }}>
          <svg width="300" height="300" viewBox="2 2 20 20">
            <path d="M3 3h11v7h7v11H3V3Z" fill="#26282b" />
            <rect x="17.2" y="1.8" width="5" height="5" fill="#2f55d4" />
          </svg>
        </div>
      </div>
    ),
    size,
  );
}
