/**
 * The East Sea (Biển Đông) on a MapLibre style made from OpenStreetMap tiles. Hoàng Sa and Trường Sa are Vietnam's: the labels of the tiles
 * in that sea and the border lines round its islands are left out, and the names of the Vietnamese State list (sea/east-sea.json) are shown.
 * Change the style object before the map is made.
 */
const closed = (ring) => [...ring, ring[0]].map(([lat, lon]) => [lon, lat]);
const shapes = (rings) => ({ type: 'MultiPolygon', coordinates: rings.map((r) => [closed(r)]) });

export function eastSea(style, data, lang) {
  const isleRings = data.archipelagos.map((a) => a.ring);
  const sea = shapes([data.sea, ...isleRings]);
  const isles = shapes(isleRings);
  for (const l of style.layers) {
    const source = l['source-layer'];
    const area = l.type === 'symbol' && source ? sea : source === 'boundary' ? isles : null;
    if (!area) continue;
    const not = ['!', ['within', area]];
    l.filter = l.filter ? ['all', l.filter, not] : not;
  }

  const feature = (label, lat, lon, from, island, rank = 1) => ({ type: 'Feature', properties: { label, from, island, rank }, geometry: { type: 'Point', coordinates: [lon, lat] } });
  const features = [feature(data.seaName[lang] ?? data.seaName.en, ...data.seaName.at, 3, false)];
  for (const [id, name, lat, lon] of data.names) {
    const whole = id === 'B50' || id === 'C133';
    const from = whole ? 3 : name.startsWith('Đảo ') ? 9 : name.startsWith('Cụm ') ? 8 : 11;
    features.push(feature(whole ? `${name} (Việt Nam)` : name, lat, lon, from, !whole, whole ? 0 : 1)); // the two archipelagos are placed before the name of the sea
  }
  style.sources['east-sea'] = { type: 'geojson', data: { type: 'FeatureCollection', features } };
  for (const from of [3, 8, 9, 11]) {
    const at = ['==', ['get', 'from'], from];
    style.layers.push(
      { id: `east-sea-dot-${from}`, type: 'circle', source: 'east-sea', minzoom: from, filter: ['all', at, ['get', 'island']], paint: { 'circle-radius': 2.5, 'circle-color': '#8aa6ae' } },
      {
        id: `east-sea-${from}`,
        type: 'symbol',
        source: 'east-sea',
        minzoom: from,
        filter: at,
        layout: { 'symbol-sort-key': ['get', 'rank'], 'text-field': ['get', 'label'], 'text-font': [from < 5 ? 'Noto Sans Bold' : 'Noto Sans Regular'], 'text-size': from < 5 ? 14 : 12, 'text-anchor': 'top', 'text-offset': [0, 0.3] },
        paint: { 'text-color': '#e8f1f4', 'text-halo-color': '#08151d', 'text-halo-width': 1.5 },
      },
    );
  }
  return style;
}
