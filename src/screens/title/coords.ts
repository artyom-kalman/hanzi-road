/** "39.9°N 116.4°E" from real coordinates. */
export function formatCoords({ lat, lon }: { lat: number; lon: number }): string {
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(1)}°${ns} ${Math.abs(lon).toFixed(1)}°${ew}`
}
