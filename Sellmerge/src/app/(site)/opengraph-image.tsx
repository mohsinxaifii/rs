import { ImageResponse } from "next/og";

export const alt = "Sellmerge: find the money your stores are losing, and fix it in one sentence.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The social preview: the headline on a black screen, with the leak figure in red. */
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
          background: "#000",
          color: "#f5f5f5",
          padding: "64px 72px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 34, fontWeight: 700 }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none">
            <rect width="24" height="24" rx="6" fill="#f5f5f5" />
            <path
              d="M5 7.5c4 0 5 4.5 9 4.5M5 16.5c4 0 5-4.5 9-4.5M5 12h9m0 0h5"
              stroke="#000"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          Sellmerge
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 76, lineHeight: 1.04, letterSpacing: -2 }}>
          <div style={{ display: "flex" }}>Find the money your</div>
          <div style={{ display: "flex" }}>stores are losing.</div>
          <div style={{ display: "flex", color: "#bdbdbd" }}>Fix it in one sentence.</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 26, color: "#8a8a8a" }}>
          <div style={{ display: "flex" }}>Shopify, Amazon, Noon, WooCommerce, Meta Ads, Google Ads</div>
          <div style={{ display: "flex", color: "#f5f5f5" }}>14 days free</div>
        </div>
      </div>
    ),
    size,
  );
}
