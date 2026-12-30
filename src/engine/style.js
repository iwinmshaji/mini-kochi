const T = 'openmaptiles'
const wide = (a, b, c) => ['interpolate', ['exponential', 1.6], ['zoom'], 11, a, 14, b, 17, c]
const cls = list => ['in', ['get', 'class'], ['literal', list]]

export const style = {
  version: 8,
  sources: { [T]: { type: 'vector', minzoom: 0, maxzoom: 14, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://openmaptiles.org">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': '#d3e0a5' } },
    { id: 'green', type: 'fill', source: T, 'source-layer': 'landcover', filter: cls(['wood', 'grass', 'farmland', 'wetland']), paint: { 'fill-color': '#86bd62', 'fill-opacity': 0.55, 'fill-antialias': false } },
    { id: 'park', type: 'fill', source: T, 'source-layer': 'landuse', filter: cls(['pitch', 'cemetery', 'park', 'playground', 'stadium']), paint: { 'fill-color': '#86bd62', 'fill-opacity': 0.8 } },
    { id: 'stream', type: 'line', source: T, 'source-layer': 'waterway', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#3fafaa', 'line-width': wide(0.8, 2.4, 9) } },
    { id: 'water', type: 'fill', source: T, 'source-layer': 'water', paint: { 'fill-color': '#3fafaa' } },
    { id: 'path', type: 'line', source: T, 'source-layer': 'transportation', minzoom: 14, filter: cls(['service', 'track', 'path']), layout: { 'line-cap': 'round' }, paint: { 'line-color': '#fff', 'line-width': wide(0, 0.7, 4), 'line-opacity': 0.55 } },
    { id: 'minor', type: 'line', source: T, 'source-layer': 'transportation', filter: cls(['minor', 'tertiary']), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': wide(0.4, 2.2, 11) } },
    { id: 'major', type: 'line', source: T, 'source-layer': 'transportation', filter: cls(['secondary', 'primary', 'trunk', 'motorway']), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffedb9', 'line-width': wide(1.4, 4.6, 22) } },
    { id: 'rail', type: 'line', source: T, 'source-layer': 'transportation', filter: ['all', ['==', ['get', 'class'], 'rail']], paint: { 'line-color': '#8a8577', 'line-width': wide(0.6, 1.2, 4), 'line-dasharray': [3, 1.4] } }
  ]
}

export const colours = { land: 'land', green: 'green', park: 'green', stream: 'water', water: 'water', path: 'road', minor: 'road', major: 'major' }
