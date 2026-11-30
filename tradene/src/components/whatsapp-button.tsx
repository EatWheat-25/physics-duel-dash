"use client";

import { whatsappLink } from "@/lib/whatsapp";

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#25D366"
        d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Z"
      />
      <path
        fill="#fff"
        d="M17.5 14.4c-.3-.2-1.8-.9-2-1-.3-.1-.5-.1-.7.2l-.9 1.1c-.2.2-.3.2-.6.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.9-1.6.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 5 4.3 1.8.8 2.6.8 3.5.7.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4l-.6-.3Z"
      />
    </svg>
  );
}

/**
 * Opens a WhatsApp chat with the seller with a short message already typed:
 * a greeting, the product name and a link back to the listing.
 * The link uses this site's own address, so it is right on any domain.
 */
export function WhatsAppButton({
  number,
  product,
  path,
}: {
  number: string;
  product: string;
  path: string;
}) {
  function open() {
    const text = [
      "Hi, I would like to know more about this product.",
      "",
      `*${product}*`,
      `${window.location.origin}${path}`,
    ].join("\n");
    window.open(whatsappLink(number, text), "_blank", "noopener");
  }

  return (
    <button
      type="button"
      onClick={open}
      className="flex w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-white px-5 py-3 font-medium text-ink hover:bg-surface"
    >
      <WhatsAppIcon />
      Chat on WhatsApp
    </button>
  );
}
