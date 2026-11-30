import { ogImage, ogSize, OgSubtitle, OgTitle } from "@/lib/og";

// The preview for the home page and every page without its own picture.
export const alt = "Tradene — Pakistan's chemical marketplace, from Friends Chemicals";
export const size = ogSize;
export const contentType = "image/png";

export default function Image() {
  return ogImage({
    children: (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <OgTitle text="Buy and sell industrial chemicals across Pakistan" />
        <OgSubtitle text="Verified suppliers · Live prices · Talk to sellers directly" />
      </div>
    ),
  });
}
