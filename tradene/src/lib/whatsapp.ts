// WhatsApp numbers are kept as digits in international format without "+"
// (923001234567), which is what wa.me links need.

/**
 * Reads a number the way sellers type it: "0300 1234567", "+92 300-1234567",
 * "3001234567" or a foreign "+971 50 123 4567". Returns the stored form, or
 * null when it cannot be a phone number.
 */
export function normalizeWhatsapp(input: string): string | null {
  const plus = input.trim().startsWith("+") || input.trim().startsWith("00");
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (!plus) {
    // Pakistani numbers typed the local way.
    if (/^03\d{9}$/.test(digits)) digits = `92${digits.slice(1)}`;
    else if (/^3\d{9}$/.test(digits)) digits = `92${digits}`;
  }
  if (digits.startsWith("92") && !/^923\d{9}$/.test(digits) && !plus) return null;
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}

/** "923001234567" → "+92 300 1234567", for showing to people. */
export function formatWhatsapp(number: string) {
  const pk = number.match(/^92(3\d{2})(\d{7})$/);
  return pk ? `+92 ${pk[1]} ${pk[2]}` : `+${number}`;
}

export function whatsappLink(number: string, text: string) {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
