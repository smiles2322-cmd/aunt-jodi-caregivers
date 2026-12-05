/** Maps links and home-address lookup. The typed address can always be saved, even when geocoding finds no pin. */
export type GeoMatch = {
  label: string; lat: number; lon: number;
  city?: string | null; state?: string | null; zip?: string | null; street?: string | null; source: string;
};
export type GeoResult = { query: string; matches: GeoMatch[]; can_save_as_typed: boolean; error?: string; bias?: string };

export function mapsLinks(address: string, lat?: number, lon?: number) {
  const q = encodeURIComponent(address);
  const apple = lat != null && lon != null ? `https://maps.apple.com/?ll=${lat},${lon}&q=${q}` : `https://maps.apple.com/?q=${q}`;
  const google = lat != null && lon != null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lon}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
  return { apple, google };
}

export async function lookupAddress(q: string): Promise<GeoResult> {
  const r = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, { credentials: "same-origin", cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error("unauthorized");
  return {
    query: typeof d.query === "string" ? d.query : q,
    matches: Array.isArray(d.matches) ? d.matches : [],
    can_save_as_typed: d.can_save_as_typed !== false,
    error: d.error,
    bias: d.bias,
  };
}
