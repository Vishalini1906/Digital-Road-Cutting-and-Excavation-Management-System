export const mapboxAccessToken =
  (import.meta.env.VITE_MAPBOX_ACCESS_TOKEN as string | undefined)?.trim() ?? '';

export function isMapboxConfigured(): boolean {
  return Boolean(mapboxAccessToken && mapboxAccessToken.startsWith('pk.'));
}
