import { getListing } from "@/lib/data";
import { loadPhoto, ogColors, ogImage, ogSize, OgFacts, OgSubtitle, OgTitle } from "@/lib/og";
import { formatPrice } from "@/lib/types";

// The preview when a product link is shared: name, price and key specs, with
// the seller's cover photo beside them when there is one.
export const alt = "Product on Tradene";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const listing = await getListing(slug);

  if (!listing) {
    return ogImage({ children: <OgTitle text="Pakistan's chemical marketplace" /> });
  }

  const price = formatPrice(listing);
  const facts: [string, string][] = [
    ["Price", price ? `${price} / ${listing.priceUnit}` : "Ask for quote"],
    ...(
      [
        ["Gravity", listing.gravity],
        ["Purity", listing.purity],
        ["Min. order", listing.moq],
        ["Grade", listing.grade],
      ] as [string, string][]
    ).filter(([, value]) => value),
  ];
  const seller = [listing.company.name, listing.company.city].filter(Boolean).join(", ");
  const photo = await loadPhoto(listing.images[0]);

  return ogImage({
    label: "For sale",
    children: (
      <div style={{ display: "flex", alignItems: "center", gap: 48 }}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column", minWidth: 0 }}>
          <OgTitle text={listing.name} />
          <OgSubtitle text={listing.cas ? `CAS ${listing.cas} · ${seller}` : seller} />
          <OgFacts facts={photo ? facts.slice(0, 2) : facts} />
        </div>
        {photo && (
          <img
            src={photo}
            alt=""
            width={340}
            height={340}
            style={{
              width: 340,
              height: 340,
              objectFit: "cover",
              borderRadius: 24,
              border: `2px solid ${ogColors.line}`,
            }}
          />
        )}
      </div>
    ),
  });
}
