export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** iPhone-safe sms link. iOS Messages reads `sms:+1...&body=`; Android/others read `?body=`.
 *  `to` (Jodi's number) comes from the server after the caregiver unlocks. */
export function smsLink(body: string, to: string, style: "ios" | "std" = isIOS() ? "ios" : "std") {
  const sep = style === "ios" ? "&" : "?";
  return `sms:${to}${sep}body=${encodeURIComponent(body)}`;
}
