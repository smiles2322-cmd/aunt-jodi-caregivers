import { JODI_SMS } from "./data";

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** iPhone-safe sms link. iOS Messages reads `sms:+1...&body=`; Android/others read `?body=`. */
export function smsLink(body: string, to = JODI_SMS, style: "ios" | "std" = isIOS() ? "ios" : "std") {
  const sep = style === "ios" ? "&" : "?";
  return `sms:${to}${sep}body=${encodeURIComponent(body)}`;
}
export function openSms(body: string) {
  window.location.href = smsLink(body);
}
