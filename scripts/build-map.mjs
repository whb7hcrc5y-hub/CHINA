import { readFileSync, writeFileSync } from 'node:fs';
import * as d3 from 'd3-geo';
import { feature, mesh } from 'topojson-client';
const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-110m.json', import.meta.url)));
const countries = feature(topo, topo.objects.countries);
const W = 1000, H = 620;
const box = { type: 'MultiPoint', coordinates: [[20, 22], [124, 22], [20, 58], [124, 58], [72, 62], [72, 20]] };
const proj = d3.geoConicConformal().parallels([30, 55]).rotate([-72, 0]).fitExtent([[20, 20], [W - 20, H - 20]], box)
  .clipExtent([[0, 0], [W, H]]);
const path = d3.geoPath(proj);
path.digits && path.digits(1);
const r = v => Math.round(v * 10) / 10;
const HL = { '156': 'cn', '643': 'ru', '398': 'kz', '112': 'by', '496': 'mn' };
const land = [], hl = {};
for (const f of countries.features) {
  const d = path(f); if (!d) continue;
  if (HL[f.id]) hl[HL[f.id]] = d; else land.push(d);
}
const borders = path(mesh(topo, topo.objects.countries, (a, b) => a !== b));
const pt = c => proj(c).map(r);
const cities = {
  hangzhou: [120.15, 30.27], guangzhou: [113.26, 23.13], yiwu: [120.07, 29.31], wuhan: [114.3, 30.6], xian: [108.94, 34.34],
  lanzhou: [103.83, 36.06], urumqi: [87.62, 43.83], khorgos: [80.4, 44.2], almaty: [76.9, 43.24], astana: [71.45, 51.17],
  chelyabinsk: [61.4, 55.16], kazan: [49.1, 55.8], moscow: [37.62, 55.75], smolensk: [32.05, 54.78], minsk: [27.56, 53.9],
  beijing: [116.4, 39.9], shanghai: [121.47, 31.23], shenzhen: [114.06, 22.54]
};
const P = {}; for (const k in cities) P[k] = pt(cities[k]);
const labels = { cn: pt([103, 32.5]), ru: pt([84, 57.5]), kz: pt([67, 48.2]), mn: pt([103, 46.6]), by: pt([28.2, 52.1]) };
const route = ['hangzhou','guangzhou','wuhan','xian','lanzhou','urumqi','khorgos','almaty','astana','chelyabinsk','kazan','moscow','smolensk','minsk'].map(k => P[k]);
const out = `// Сгенерировано scripts/build-map.mjs из Natural Earth (world-atlas, public domain). Не редактировать вручную.\nexport const MAP = ${JSON.stringify({ W, H, land: land.join(''), hl, borders, cities: P, route, labels })};\n`;
writeFileSync(process.argv[2], out);
console.log('bytes', out.length);
