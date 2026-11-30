import { formatQuantity, formatRs, formatTargetPrice, getDemand } from "@/lib/demands";
import { ogImage, ogSize, OgFacts, OgSubtitle, OgTitle } from "@/lib/og";

// The preview when a demand is shared, so sellers see at a glance what the
// buyer wants and how much.
export const alt = "A buyer's demand on Tradene";
export const size = ogSize;
export const contentType = "image/png";

export default async function Image(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const demand = await getDemand(id);

  if (!demand) {
    return ogImage({ children: <OgTitle text="Buyers are looking for chemicals" /> });
  }

  const quantity = formatQuantity(demand.quantity, demand.unit);
  const price =
    formatTargetPrice(demand) ??
    (demand.budget !== null ? `Budget ${formatRs(demand.budget)}` : demand.showPrice ? "Open to offers" : null);

  const facts: [string, string][] = [];
  if (quantity) facts.push(["Quantity", `${quantity}${demand.repeat === "monthly" ? " / month" : ""}`]);
  if (price) facts.push(["Price", price]);
  if (demand.city) facts.push(["Deliver to", demand.city]);

  return ogImage({
    label: "Wanted",
    children: (
      <div style={{ display: "flex", flexDirection: "column" }}>
        <OgTitle text={demand.title} />
        <OgSubtitle text={demand.buyer ? `Posted by ${demand.buyer.name} · Send an offer` : "Send this buyer an offer"} />
        {facts.length > 0 && <OgFacts facts={facts} />}
      </div>
    ),
  });
}
