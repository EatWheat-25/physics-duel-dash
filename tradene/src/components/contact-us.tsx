import Link from "next/link";
import { LEGAL } from "@/lib/legal";

/**
 * How to reach Tradene, for use inside a sentence: by email once there is an
 * address, until then by messaging Friends Chemicals on Tradene.
 */
export function ContactUs() {
  if (LEGAL.contactEmail) {
    return (
      <>
        email <a href={`mailto:${LEGAL.contactEmail}`}>{LEGAL.contactEmail}</a>
      </>
    );
  }
  return (
    <>
      sign in and send a message to{" "}
      <Link href={LEGAL.operatorPage}>{LEGAL.operator} on Tradene</Link>
    </>
  );
}
