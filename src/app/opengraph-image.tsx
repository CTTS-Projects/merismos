import { ImageResponse } from "next/og";

// The picture shown when merismos.io is shared in chats and social posts.
export const alt = "Merismos: know your next marketing move";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ background: "#1b1512", color: "#f6f2ec", display: "flex", height: "100%", padding: "72px 80px", width: "100%" }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ alignItems: "center", display: "flex", fontSize: 40, fontWeight: 600, gap: 18, letterSpacing: "-0.02em" }}>
            <svg width="48" height="48" viewBox="0 0 24 24">
              <path d="M3 3h11v7h7v11H3V3Z" fill="#f6f2ec" />
              <rect x="16" y="3" width="5" height="5" fill="#b5321e" />
            </svg>
            merismos
          </div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 84, fontWeight: 600, letterSpacing: "-0.045em", lineHeight: 1 }}>
            <span>Know your next</span>
            <span style={{ color: "#e3b1aa" }}>marketing move.</span>
          </div>
          <div style={{ color: "rgba(246,242,236,0.72)", display: "flex", fontSize: 30 }}>
            Your website, customers and ads, turned into one next step.
          </div>
        </div>
        <div style={{ alignItems: "center", display: "flex", marginLeft: 40 }}>
          <svg width="300" height="300" viewBox="2 2 20 20">
            <path d="M3 3h11v7h7v11H3V3Z" fill="#2c2420" />
            <rect x="17.2" y="1.8" width="5" height="5" fill="#b5321e" />
          </svg>
        </div>
      </div>
    ),
    size,
  );
}
