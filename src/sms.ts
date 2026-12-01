export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** iPhone-safe sms link. iOS Messages reads `sms:+1...&body=`; Android/others read `?body=`.
 *  `to` (Jodi's number) comes from the server after the caregiver unlocks. */
export function smsLink(body: string, to: string, style: "ios" | "std" = isIOS() ? "ios" : "std") {
  const sep = style === "ios" ? "&" : "?";
  return `sms:${to}${sep}body=${encodeURIComponent(body)}`;
}

/** Group text to several numbers. iPhone: `sms://open?addresses=a,b&body=` (opens one group thread).
 *  "alt" uses `sms:a,b&body=` (older iOS) and "std" uses `sms:a,b?body=` (Android/others). */
export function smsGroupLink(body: string, to: string[], style: "ios" | "alt" | "std" = isIOS() ? "ios" : "std") {
  const list = to.filter(Boolean);
  if (list.length < 2) return smsLink(body, list[0] || "", style === "std" ? "std" : "ios");
  const b = encodeURIComponent(body);
  if (style === "ios") return `sms://open?addresses=${list.join(",")}&body=${b}`;
  if (style === "alt") return `sms:${list.join(",")}&body=${b}`;
  return `sms:${list.join(",")}?body=${b}`;
}
