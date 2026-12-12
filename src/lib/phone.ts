/** A tel: link the phone can dial, or null when the value is not a number. */
export function callHref(phone: string) {
  const compact = phone.trim().replace(/[\s()-]/g, "");
  if (!/^\+?\d{7,15}$/.test(compact)) return null;
  return `tel:${compact}`;
}
