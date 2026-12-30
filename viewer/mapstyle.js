/** The night atlas: the OpenFreeMap "liberty" style, recoloured before the map is made, so that the buildings on it shine. */
const C = {
  land: '#31545c', town: '#375a63', green: '#2f5e50', wood: '#295445', sand: '#5d604f', ice: '#6d8891',
  water: '#0c2840', river: '#164668', casing: '#172c37', road: '#47656f', major: '#8c8158', motorway: '#b4975a',
  rail: '#56707a', building: '#3d5d69', block: '#5b7b86', border: '#8aa6ae', ink: '#08151d',
};

const FILL = {
  park: C.green, landcover_wood: C.wood, landcover_grass: C.green, landcover_wetland: C.green, landuse_cemetery: C.green,
  landcover_sand: C.sand, landcover_ice: C.ice, landuse_residential: C.town, landuse_pitch: C.green, landuse_track: C.town,
  landuse_hospital: C.town, landuse_school: C.town, aeroway_fill: C.town, road_area_pattern: C.road, water: C.water, building: C.building,
};

function roadColour(id) {
  if (id.includes('casing')) return C.casing;
  if (id.includes('rail')) return C.rail;
  if (id.includes('motorway')) return C.motorway;
  if (/trunk|primary|secondary/.test(id)) return C.major;
  return C.road;
}

export function nightStyle(style) {
  for (const l of style.layers) {
    const paint = (l.paint ??= {});
    if (l.type === 'background') paint['background-color'] = C.land;
    else if (l.type === 'raster') Object.assign(paint, { 'raster-saturation': -0.75, 'raster-brightness-max': 0.5, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.4, 6, 0.08], 'raster-contrast': 0.1 });
    else if (l.type === 'fill-extrusion') Object.assign(paint, { 'fill-extrusion-color': C.block, 'fill-extrusion-opacity': 0.92 });
    else if (l.type === 'fill') {
      delete paint['fill-pattern'];
      if (FILL[l.id]) paint['fill-color'] = FILL[l.id];
      delete paint['fill-outline-color'];
    } else if (l.type === 'line') {
      if (l.id.startsWith('boundary')) Object.assign(paint, { 'line-color': C.border, 'line-opacity': 0.45 });
      else if (l.id.startsWith('waterway')) paint['line-color'] = C.river;
      else if (l.id === 'park_outline') paint['line-color'] = C.wood;
      else paint['line-color'] = roadColour(l.id);
    } else if (l.type === 'symbol') {
      if (l.id.startsWith('highway-shield') || l.id.startsWith('road_')) {
        paint['icon-opacity'] = 0.45;
        continue;
      }
      // one language: the local script beside every name would crowd out the buildings
      if (/^(label_|water_name)/.test(l.id)) l.layout['text-field'] = ['coalesce', ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
      if (/^label_country|^water_name/.test(l.id)) paint['text-opacity'] = ['interpolate', ['linear'], ['zoom'], 1, 0.55, 4, 1];
      paint['text-color'] = l.id.startsWith('water') ? '#7fb0c6' : /country|city/.test(l.id) ? '#ece5d0' : '#b9cccf';
      paint['text-halo-color'] = C.ink;
      paint['text-halo-width'] = 1.2;
      paint['icon-opacity'] = l.id.startsWith('poi') ? 0.35 : 0.8;
      if (l.id.startsWith('poi')) paint['text-opacity'] = 0.7;
    }
  }
  style.projection = { type: 'globe' };
  style.sky = {
    'sky-color': '#0b1f31', 'horizon-color': '#4f9bb5', 'fog-color': C.land, 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.85,
    'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.85, 4, 0.55, 7, 0],
  };
  return style;
}
