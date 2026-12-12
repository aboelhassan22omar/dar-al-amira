/**
 * Egyptian mobile numbers, typed the way people in Egypt type them (owner, 2026-12-11): `01027106957`,
 * with or without +20 / 0020, with spaces or dashes, in Arabic-Indic digits (٠١٠…) too.
 * Nobody is ever asked to add +20; the international form is only built for wa.me links.
 */

/** ٠-٩ (Arabic-Indic) and ۰-۹ (Eastern Arabic, Persian keyboards) -> 0-9. */
export const toLatinDigits = (value: string) =>
  value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));

/**
 * Any way an Egyptian mobile is written -> `201xxxxxxxxx` (the digits wa.me wants), or null when it
 * is not an Egyptian mobile (010, 011, 012, 015).
 */
export function normalizeEgyptianMobile(value: string | null | undefined): string | null {
  if (!value) return null;
  let digits = toLatinDigits(value).replace(/\D/g, "");
  // 0020… (international prefix typed as 00)
  if (digits.startsWith("0020")) digits = digits.slice(2);
  // 20… : 201xxxxxxxxx, or 2001xxxxxxxxx when the 0 was kept after +20
  if (digits.startsWith("20") && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2);
  // 01xxxxxxxxx -> 1xxxxxxxxx
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^1[0125]\d{8}$/.test(digits) ? `20${digits}` : null;
}

/** The local form people read and type: `01027106957`. Anything that is not a mobile comes back as typed. */
export function localEgyptianMobile(value: string): string {
  const canonical = normalizeEgyptianMobile(value);
  return canonical ? `0${canonical.slice(2)}` : value.trim();
}

/**
 * A WhatsApp chat link with an optional pre-filled message, or null when the number is not an
 * Egyptian mobile (an invalid link would open WhatsApp on a "number not on WhatsApp" error).
 */
export function whatsappUrl(phone: string | null | undefined, message?: string): string | null {
  const number = normalizeEgyptianMobile(phone);
  if (!number) return null;
  return `https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
}
