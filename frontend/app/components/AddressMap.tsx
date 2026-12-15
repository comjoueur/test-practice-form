/** Half the width and height of the preview, in degrees (roughly 300 m by 200 m in Los Angeles). */
const SPAN_LNG = 0.003;
const SPAN_LAT = 0.0018;

/**
 * Small map of the verified point. An OpenStreetMap embed needs no API key;
 * only the coordinates go to it, never the typed address or the referrer.
 */
export function AddressMap({ latitude, longitude, label }: { latitude: number; longitude: number; label: string }) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const bbox = [longitude - SPAN_LNG, latitude - SPAN_LAT, longitude + SPAN_LNG, latitude + SPAN_LAT]
    .map((n) => n.toFixed(6))
    .join(",");
  const params = new URLSearchParams({ bbox, layer: "mapnik", marker: `${latitude},${longitude}` });
  return (
    <iframe
      title={`Map showing ${label}`}
      className="mt-3 block h-48 w-full rounded-md border border-sand-200 bg-sand-100"
      src={`https://www.openstreetmap.org/export/embed.html?${params}`}
      loading="lazy"
      referrerPolicy="no-referrer"
    />
  );
}
