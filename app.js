// Drowning Risk Atlas. Reads data/*.csv (values) and data/*.json (shapes), written by website/build_site.R.
// No server, no map tiles, no keys.
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ---- what the map can show -------------------------------------------------------------------
const LEVEL = ['', 'Much lower', 'Lower', 'Around average', 'Higher', 'Much higher'];
const THAN = ['', 'Much lower than the national average', 'Lower than the national average', 'Around the national average', 'Higher than the national average', 'Much higher than the national average'];
const LCOL = ['', '#fdeebf', '#f7b55f', '#e2702f', '#b52f28', '#6d1220'];          // light to dark = lower to higher, like every other scale here
const inkOn = b => b >= 4 ? '#fff' : '#12242b';
const RCOL = ['#fdeebf', '#f9c67c', '#ee8f45', '#d35227', '#a3242a', '#5f0f1c'], RBRK = [1, 2, 4, 8, 16];
const ECOL = ['#dbeee4', '#a3d3be', '#63b092', '#2b8467', '#0c5743'];
const pct = x => x > 0 && x < 1 ? 'under 1%' : Math.round(x) + '%';
const pc1 = x => x >= 10 ? Math.round(x) + '%' : x > 0 && x < .1 ? 'under 0.1%' : +x.toFixed(1) + '%';
const num = x => x >= 1000 ? Math.round(x).toLocaleString('en-AU') : String(Math.round(x));
const M = {
  perm:{g:'Water', l:'Permanent water', h:'share of the area under water all year', f:pc1, b:[.1,1,3,10]},
  seas:{g:'Water', l:'Seasonal water', h:'share of the area under water for part of the year', f:pc1, b:[.1,1,5,20]},
  near:{g:'People near water', l:'Within 500 m of water', h:'share of people this close to mapped water', f:pct, b:[5,15,30,60]},
  river:{g:'People near water', l:'Near a large river', h:'share of people within 1 km', f:pct, b:[1,5,15,30]},
  flood:{g:'People near water', l:'In a river flood zone', h:'share of people where a 1-in-100-year flood would reach', f:pct, b:[1,5,20,50]},
  coast:{g:'People near water', l:'Near the coast', h:'share of people within 10 km', f:pct, b:[1,25,50,90]},
  lowcoast:{g:'People near water', l:'On low-lying coast', h:'share of people on low land near the sea', f:pct, b:[1,10,30,60]},
  temp:{g:'Weather', l:'Average temperature', h:'across the year', f:x => Math.round(x) + ' °C', b:[10,15,20,25]},
  hot:{g:'Weather', l:'Hot days', h:'days a year reaching 30 °C', f:x => num(x), b:[10,50,100,200], used:1},
  rain:{g:'Weather', l:'Rain', h:'mm a year', f:x => num(Math.round(x/10)*10) + ' mm', b:[500,1000,2000,3000]},
  wet:{g:'Weather', l:'Wet days', h:'days a year with at least 1 mm', f:x => num(x), b:[60,120,180,240]},
  heavy:{g:'Weather', l:'Heavy rain days', h:'days a year with at least 20 mm', f:x => num(x), b:[5,10,20,40]},
  built:{g:'Buildings and people', l:'Built-up land', h:'share of land covered by buildings', f:pc1, b:[.1,1,5,20]},
  builtnear:{g:'Buildings and people', l:'Buildings near water', h:'share of built-up land within 500 m of water', f:pct, b:[5,15,30,60], used:1},
  rural:{g:'Buildings and people', l:'Rural population', h:'share of people living in rural areas', f:pct, b:[10,30,60,90], used:1},
  city:{g:'Buildings and people', l:'City population', h:'share of people living in urban centres', f:pct, b:[1,25,50,90]},
  dens:{g:'Buildings and people', l:'Population density', h:'people per square km', f:x => x < 1 ? 'under 1' : num(x), b:[10,50,200,1000]},
  elev:{g:'Buildings and people', l:'Height above sea level', h:'where people live, on average', f:x => num(x) + ' m', b:[50,200,1000,2500]}
};
const leg = (m, x) => m.f === pct || m.f === pc1 ? +x.toPrecision(x < 1 ? 1 : 2) + '%' : m.f(x);      // break points in the legend
const KEYS = Object.keys(M), GROUPS = [...new Set(KEYS.map(k => M[k].g))];
const rateTxt = r => r == null ? 'no rate yet' : r < .1 ? 'under 0.1' : r < 10 ? r.toFixed(1) : String(Math.round(r));
const people = n => n >= 1e6 ? (n/1e6).toFixed(1).replace(/\.0$/, '') + ' million' : n >= 1e4 ? (Math.round(n/1e3)*1e3).toLocaleString('en-AU') : (Math.round(n/100)*100).toLocaleString('en-AU');
const times = r => (r < 1 ? r.toFixed(2) : r.toFixed(1));

const MON = ['t', 'p'].flatMap(a => Array.from({length: 12}, (_, i) => a + String(i + 1).padStart(2, '0')));
const MONTH = ['January','February','March','April','May','June','July','August','September','October','November','December'];

// ---- data ------------------------------------------------------------------------------------
const csv = t => { const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i+1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f.replace(/\r$/, '')); rows.push(r); r = []; f = ''; } else f += c; }
  if (f || r.length) { r.push(f); rows.push(r); }
  const h = rows.shift(); return rows.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const TEXT = new Set(['id', 'name', 'parent', 'edge', 'cc', 'parent_name']);
const typed = rows => { for (const r of rows) for (const k in r) if (!TEXT.has(k)) r[k] = r[k] === '' ? null : +r[k]; return rows; };
const get = async (f, as) => { const r = await fetch('data/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r[as](); };
const cache = {};
const load = cc => cache[cc] ??= (async () => {
  const [v, geo] = await Promise.all([get(cc + '.csv', 'text'), get(cc + '.json', 'json')]);
  const rows = typed(csv(v)), by = new Map(rows.map(r => [r.id, r]));
  for (const k in geo) if (!geo[k].features?.length) delete geo[k];
  const d = {cc, rows, by, geo, info: C.find(c => c.cc === cc), lv: {1: rows.filter(r => r.id.startsWith('1-')), 2: rows.filter(r => r.id.startsWith('2-'))}};
  if (cc !== 'world') { d.months = get(cc + '_months.csv', 'text').then(t => new Map(csv(t).map(m => [m.id, MON.map(k => +m[k])]))); d.months.catch(() => {}); }
  if (cc !== 'world') for (const l of [1, 2]) for (const k of KEYS) {                  // share of places in the country with a lower value
    const s = d.lv[l].map(r => r[k]).sort((a, b) => a - b), n = s.length;
    for (const r of d.lv[l]) { let lo = 0; while (lo < n && s[lo] < r[k]) lo++; let hi = lo; while (hi < n && s[hi] === r[k]) hi++; (r.rank ??= {})[k] = n > 1 ? (lo + (hi - lo - 1)/2)/(n - 1) : .5; } }
  return d; })().catch(e => { delete cache[cc]; throw e; });

let C = [], META = {}, S = {cc:'world', lvl:2, mode:'within', v:'risk', sel:null, view:'map'}, D = null;
const mode = () => S.cc === 'world' ? 'across' : S.mode;
const lvl = () => S.cc === 'world' ? 1 : S.lvl;

// ---- colours ---------------------------------------------------------------------------------
const probe = document.createElement('span'); probe.hidden = true; document.body.append(probe);
const css = v => { probe.style.color = `var(--${v})`; return getComputedStyle(probe).color; };
const cls = (x, b) => { let i = 0; while (i < b.length && x >= b[i]) i++; return i; };
let brk = null, tied = false, top = 0;                                      // class breaks; tied: many places share the lowest value
const tidy = (m, x) => m.f === pct || m.f === pc1 ? +x.toPrecision(2) : x;
const breaks = () => {
  tied = false; if (S.v === 'risk') return null;
  if (mode() === 'across') return M[S.v].b;
  const s = D.lv[lvl()].map(r => tidy(M[S.v], r[S.v])).sort((a, b) => a - b), at = (a, p) => a[Math.floor(p*(a.length - 1))];
  top = s.at(-1); const rest = s.filter(x => x > s[0]); tied = rest.length < s.length*.8 && rest.length > 0;
  return [...new Set(tied ? [rest[0], at(rest, .25), at(rest, .5), at(rest, .75)] : [.2, .4, .6, .8].map(p => at(s, p)))].filter(x => x > s[0]);
};
const eCol = (i, n) => ECOL[n <= 1 ? 2 : Math.round(i*(ECOL.length - 1)/(n - 1))];
const colour = r => S.v === 'risk' ? (mode() === 'within' ? LCOL[r.band] : r.rate == null ? null : RCOL[cls(r.rate, RBRK)]) : eCol(cls(mode() === 'within' ? tidy(M[S.v], r[S.v]) : r[S.v], brk), brk.length + 1);

// ---- map -------------------------------------------------------------------------------------
const hatchTile = ink => { const c = document.createElement('canvas'); c.width = c.height = 12; const t = c.getContext('2d'); t.strokeStyle = ink; t.lineWidth = 1.7;
  for (const o of [-12, 0, 12]) { t.beginPath(); t.moveTo(o - 2, 14); t.lineTo(o + 14, -2); t.stroke(); } return c; };
const tiles = {dark: hatchTile('rgba(18,36,43,.55)'), light: hatchTile('rgba(255,255,255,.6)')};
const isDark = hex => { const n = parseInt(hex.slice(1), 16); return .3*(n >> 16) + .59*(n >> 8 & 255) + .11*(n & 255) < 125; };
const plain = L.Canvas.prototype._fillStroke;
L.Canvas.include({_fillStroke(ctx, layer) {
  if (layer.options.hatch) { const o = layer.options, s = o.stroke; o.stroke = false; plain.call(this, ctx, layer); o.stroke = s;
    const p = ctx.createPattern(tiles[o.hatch], 'repeat'); p.setTransform(new DOMMatrix().scale(.55)); ctx.globalAlpha = 1; ctx.fillStyle = p; ctx.fill('evenodd');
    const f = o.fill; o.fill = false; plain.call(this, ctx, layer); o.fill = f;
  } else plain.call(this, ctx, layer); }});
const map = L.map('map', {preferCanvas: true, renderer: L.canvas({padding: .4}), zoomSnap: .25, zoomDelta: .75, wheelPxPerZoomLevel: 90, minZoom: 1, maxZoom: 11, worldCopyJump: false, attributionControl: false, zoomControl: false});
L.control.zoom({position: 'topright'}).addTo(map);
L.control.attribution({position: 'bottomright', prefix: false}).addAttribution('Boundaries: FAO GAUL 2025. Background: Natural Earth').addTo(map);
map.setView([10, 10], 1.5);
let land = null, group = L.layerGroup().addTo(map), areas = null, byId = new Map(), picked = null, tip = L.tooltip({className: 'tip', sticky: true, direction: 'auto', offset: [14, 0], opacity: 1});
const touch = matchMedia('(hover:none)').matches;
const hatched = r => S.v === 'risk' && r.unsure === 1;
const styleOf = r => { const c = colour(r); return {fillColor: c ?? css('nodata'), fillOpacity: 1, color: css('edge'), weight: S.cc === 'world' ? .4 : D.lv[lvl()].length > 1500 ? .2 : .45, hatch: hatched(r) && (c && isDark(c) ? 'light' : 'dark')}; };

const tipHtml = r => {
  const c = C.find(c => c.cc === (r.cc ?? S.cc)), place = r.cc ? c.name : r.parent || c.name;
  const head = S.v === 'risk' ? (mode() === 'within' ? `<div class="lv"><i style="background:${LCOL[r.band]}"></i>Level ${r.band}: ${LEVEL[r.band].toLowerCase()}</div>` : `<div class="lv"><i style="background:${colour(r) ?? css('nodata')}"></i>${r.rate == null ? 'No estimated rate yet' : rateTxt(r.rate) + ' deaths per 100,000 a year'}</div>`)
    : `<div class="lv"><i style="background:${colour(r)}"></i>${esc(M[S.v].l)}: ${M[S.v].f(r[S.v])}</div>`;
  return `<b>${esc(r.name)}</b><small>${esc(place)}</small>${head}${hatched(r) ? '<div>Less certain</div>' : ''}<dl>${[['near','Near water',' of people'],['hot','Hot days',' a year'],['rural','Rural',' of people'],['temp','Average temperature','']].filter(x => x[0] !== S.v).slice(0, 3).map(([k, t, u]) => `<dt>${t}</dt><dd>${M[k].f(r[k])}${u}</dd>`).join('')}</dl>`; };

const draw = fit => {
  group.clearLayers(); byId = new Map(); picked = null; brk = breaks();
  const world = S.cc === 'world', g = D.geo, flat = o => ({interactive: false, ...o});
  if (land) land(world ? null : S.cc).addTo(group);
  if (!world) L.geoJSON(g.p, flat({style: () => ({fillColor: css('nodata'), fillOpacity: 1, weight: 0})})).addTo(group);      // shows through where there is no estimate
  areas = L.geoJSON(world ? g.area : lvl() === 1 ? g.p : g.d, {
    style: f => styleOf(D.by.get(f.properties.id)),
    onEachFeature: (f, l) => { const r = D.by.get(f.properties.id); byId.set(r.id, l);
      if (!touch) { l.on('mouseover', e => { l.setStyle({weight: 2, color: css('pick')}); l.bringToFront(); overlay(); tip.setContent(tipHtml(r)).setLatLng(e.latlng).addTo(map); });
        l.on('mousemove', e => tip.setLatLng(e.latlng));
        l.on('mouseout', () => { if (r.id !== S.sel) l.setStyle(styleOf(r)); tip.remove(); }); }
      l.on('click', () => go(world ? r.cc : S.cc + '-' + r.id)); }}).addTo(group);
  tops = [];
  if (!world) {
    if (g.lake) tops.push(L.geoJSON(g.lake, flat({style: () => ({fillColor: css('sea'), fillOpacity: 1, color: css('river'), weight: .5})})).addTo(group));
    if (g.river) tops.push(L.geoJSON(g.river, flat({style: () => ({color: css('river'), weight: 1, fill: false})})).addTo(group));
    if (lvl() === 2 && g.border) for (const [c, w] of [['#ffffff', 3], ['#12242b', 1.3]]) tops.push(L.geoJSON(g.border, flat({style: () => ({fill: false, color: c, weight: w})})).addTo(group));
  }
  legend();
  if (fit) { map.invalidateSize(); const v = world ? [-140, -50, 178, 68] : D.info.view; map.fitBounds([[v[1], v[0]], [v[3], v[2]]], {padding: [14, 14], animate: false}); }
  pick();
};
let tops = []; const overlay = () => { for (const t of tops) t.bringToFront(); };
const pick = zoom => {
  if (picked) { const r = D.by.get(picked); byId.get(picked)?.setStyle(styleOf(r)); }
  picked = S.sel; const l = S.sel && byId.get(S.sel); if (!l) return;
  l.setStyle({weight: 2.5, color: css('pick')}); l.bringToFront(); overlay();
  if (zoom) { const b = l.getBounds(); if (!map.getBounds().contains(b) || map.getBoundsZoom(b) - map.getZoom() > 3.5) map.fitBounds(b, {maxZoom: Math.max(map.getZoom(), Math.min(map.getBoundsZoom(b) - 1.5, 8)), padding: [40, 40]}); }
};
const key = (c, t, h) => `<li><i class="${h ? 'hatch' : ''}" style="background-color:${c}"></i>${t}</li>`;
const legend = () => {
  let t, li, more = '';
  const c = D.info?.name;
  if (S.v === 'risk' && mode() === 'within') { t = `Estimated drowning risk, compared with the average for ${esc(c)}`; li = [1,2,3,4,5].map(i => key(LCOL[i], `${i} ${LEVEL[i]}`)); }
  else if (S.v === 'risk') { t = 'Estimated drowning deaths per 100,000 people a year'; li = RCOL.map((x, i) => key(x, i === 0 ? 'Under 1' : i === RCOL.length - 1 ? '16 or more' : `${RBRK[i-1]} to ${RBRK[i]}`)); }
  else { const m = M[S.v], n = brk.length + 1; t = `${m.l}: ${m.h}`;
    const low = tied && Math.min(...D.lv[lvl()].map(r => tidy(m, r[S.v]))), from = i => tied && i === 1 ? `Above ${leg(m, low)}` : leg(m, brk[i-1]);
    li = Array.from({length: n}, (_, i) => key(eCol(i, n), n === 1 ? 'Same everywhere' : i === 0 ? (tied ? leg(m, low) : `Under ${leg(m, brk[0])}`) : i === n - 1 ? (mode() === 'within' && brk[i-1] >= top ? leg(m, top) : tied && i === 1 ? from(i) : `${from(i)} or more`) : `${from(i)} to ${leg(m, brk[i])}`)); 
    if (mode() === 'within') more = `<li>Colours split ${lvl() === 1 ? 'regions' : 'districts'} in ${esc(c)} into groups of similar size</li>`; }
  if (S.v === 'risk') { if (D.lv[lvl()]?.some(r => r.unsure) || S.cc === 'world') more += key('#dfe3e4', 'Less certain', 1); if (mode() === 'across' && D.rows.some(r => r.rate == null)) more += key(css('nodata'), 'No estimated rate yet'); }
  if (S.cc !== 'world' && lvl() === 2) more += (S.v === 'risk' && mode() === 'across' && D.rows.some(r => r.rate == null)) ? '' : key(css('nodata'), 'No estimate: fewer than 1,000 people');
  $('legend').innerHTML = `<b>${t}</b><ul>${li.join('')}</ul>${more ? `<ul class="more">${more}</ul>` : ''}`;
};

// ---- side panel ------------------------------------------------------------------------------
const SRC = () => `<p class="src">Model estimates for ${META.years}. Rates use national figures from the Global Burden of Disease Study 2023. Source: Institute for Health Metrics and Evaluation. Used with permission. All rights reserved. <a href="#how">How to read this</a></p>`;
const scale = b => `<div class="scale" role="img" aria-label="Level ${b} of 5: ${THAN[b]}">${[1,2,3,4,5].map(i => `<span style="background:${LCOL[i]};color:${inkOn(i)}"${i === b ? ' data-on' : ''}>${i}</span>`).join('')}</div><div class="ends"><span>1 is lowest risk</span><span>5 is highest risk</span></div>`;
const rateScale = x => { const at = cls(x, RBRK), lab = i => i === 0 ? '<1' : i === 5 ? '16+' : `${RBRK[i-1]}–${RBRK[i]}`;
  return `<div class="scale six" role="img" aria-label="Estimated rate ${rateTxt(x)} per 100,000 people a year">${RCOL.map((c, i) => `<span style="background:${c};color:${isDark(c) ? '#fff' : '#12242b'}"${i === at ? ' data-on' : ''}>${lab(i)}</span>`).join('')}</div><div class="ends"><span>Lower rate</span><span>Higher rate</span></div>`; };
const unit = () => lvl() === 1 ? 'regions' : 'districts';
const worldPanel = () => {
  const max = Math.max(...C.map(c => c.rate ?? 0));
  return `<h1>Where is drowning risk higher?</h1><p class="where">Estimated risk and the water, weather and settlement around it, for regions and districts in ${C.length} countries. Pick a country to compare places within it.</p>
  <h3>Estimated drowning deaths per 100,000 people a year</h3>
  <ul class="rows">${[...C].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1)).map(c => `<li><button class="cb" data-go="${c.cc}"><span>${esc(c.name)}</span><span>${c.rate == null ? '<small>No rate yet</small>' : `<i class="t" style="display:block;width:${c.rate/max*100}%;background:${RCOL[cls(c.rate, RBRK)]}"></i>`}</span><span>${c.rate == null ? '' : rateTxt(c.rate)}</span></button></li>`).join('')}</ul>
  <p style="margin-top:16px">These national rates come from the Global Burden of Disease study. They reflect many things besides the environment, including poverty, health care and swimming ability.</p>${SRC()}`; };
const countryPanel = () => {
  const c = D.info, rows = D.lv[lvl()], n = [1,2,3,4,5].map(b => rows.filter(r => r.band === b)), tot = rows.reduce((s, r) => s + r.pop, 0), un = rows.filter(r => r.unsure).length;
  const share = b => n[b-1].reduce((s, r) => s + r.pop, 0)/tot*100, hi = [...rows].sort((a, b) => b.rr - a.rr).slice(0, 8), A = c.avg;
  const top5 = n[4].length ? `${num(n[4].length)} of ${num(rows.length)} ${unit()} are at level 5, home to ${pct(share(5))} of people.` : `No ${unit()} reach level 5: estimated risk varies little across ${c.name}.`;
  return `<button class="back" data-go="world">All countries</button><h2>${esc(c.name)}</h2><p class="where">${num(c.n1)} regions, ${num(c.n2)} districts</p>
  <div class="rates"><div><b>${rateTxt(c.rate)}</b><span>${c.rate == null ? 'A national rate still has to be added for this country' : 'estimated drowning deaths per 100,000 people a year'}</span></div><div><b>${pct(A.near)}</b><span>of people live within 500 m of mapped water</span></div></div>
  <h3>${lvl() === 1 ? 'Regions' : 'Districts'} at each level</h3><div class="split" role="img" aria-label="${[1,2,3,4,5].map(b => `Level ${b}: ${n[b-1].length}`).join(', ')}">${n.map((x, i) => x.length ? `<i style="flex:${x.length};background:${LCOL[i+1]}" title="Level ${i+1}: ${x.length}"></i>` : '').join('')}</div>
  <p>${top5}${un ? ` ${num(un)} ${un === 1 ? (lvl() === 1 ? 'region is' : 'district is') : unit() + ' are'} marked less certain.` : ''}</p>
  <h3>Highest estimated risk within ${esc(c.name)}</h3>
  <ul class="rows">${hi.map(r => `<li><button data-go="${c.cc}-${r.id}"><span>${esc(r.name)} <small>${esc(r.parent)}${r.unsure ? (r.parent ? ', ' : '') + 'less certain' : ''}</small></span><span class="chip" style="background:${LCOL[r.band]};color:${inkOn(r.band)}">${r.band}</span></button></li>`).join('')}</ul>
  <h3>Through the year</h3>${seasons(c.months, ANDES.has(c.cc), `across districts in ${esc(c.name)}, counting places with more people more heavily`)}
  <h3>The environment on average</h3><div class="prof">${['perm','seas','river','flood','coast','temp','hot','rain','rural'].map(k => `<div class="r"><span>${M[k].l} <small>${M[k].h}</small></span><b>${M[k].f(A[k])}</b></div>`).join('')}</div>
  ${c.outside.length ? `<p style="margin-top:14px"><small class="where">Far from the mainland, so outside the first map view: ${c.outside.map(esc).join(', ')}.</small></p>` : ''}${SRC()}`; };
const ANDES = new Set(['col', 'ecu', 'per', 'bol']), badRain = (r, c) => r.rain > 6000 || ANDES.has(c.cc) && r.elev > 800;
const describe = (r, c) => {
  const kind = r.rural >= 80 ? 'an almost entirely rural' : r.rural >= 50 ? 'a mostly rural' : r.city >= 80 ? 'a largely urban' : r.city >= 50 ? 'a mostly urban' : 'a partly rural, partly urban';
  const u = r.id[0] === '1' ? 'region' : 'district', clim = r.temp < 5 ? 'cold' : r.temp < 12 ? 'cool' : r.temp < 18 ? 'mild' : r.temp < 24 ? 'warm' : 'hot';
  const hot = r.hot < 1 ? 'days reaching 30 °C are rare' : `about ${num(r.hot)} ${Math.round(r.hot) === 1 ? 'day' : 'days'} a year reach 30 °C`;
  const w = [['river', 'within 1 km of a large river'], ['flood', 'in a river flood zone'], ['coast', 'within 10 km of the coast']].filter(([k]) => r[k] >= 10).map(([k, t]) => `${pct(r[k])} live ${t}`);
  return `<p>${esc(r.name)} is ${kind} ${u} ${r.parent ? `in ${esc(r.parent)}, ${esc(c.name)}` : `of ${esc(c.name)}`}, home to about ${people(r.pop)} people. The climate is ${clim}, averaging ${Math.round(r.temp)} °C, and ${hot}.${!badRain(r, c) ? ` About ${num(Math.round(r.rain/10)*10)} mm of rain falls each year.` : ''}</p>
  <p>Water covers ${pc1(r.perm)} of the area all year and another ${pc1(r.seas)} for part of the year. ${r.near < .5 ? 'Almost no one lives' : `About ${pct(r.near)} of people live`} within 500 m of mapped water${w.length ? `, ${w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w.at(-1) : 'and ' + w[0]}` : ''}.</p>`; };
const why = (r, c) => `<ul class="why">${META.drivers.map(d => [d.key, 'f_' + d.key, d.label]).sort((a, b) => Math.abs(Math.log(r[b[1]])) - Math.abs(Math.log(r[a[1]]))).map(([k, f, label]) => {
  const x = r[f], w = Math.min(Math.abs(Math.log2(x))/1.4, 1)*50, up = x >= 1, eff = Math.abs(x - 1) < .04 ? 'little effect' : up ? 'raises the estimate' : 'lowers the estimate';
  return `<li><div class="top"><b>${esc(M[k]?.l ?? label)}</b><span class="eff">${eff}</span></div><div class="bar"><i style="${up ? 'left' : 'right'}:50%;width:${w}%;background:var(${up ? '--up' : '--down'})"></i><u></u></div><small>${M[k] ? `${M[k].f(r[k])} here, ${M[k].f(c.avg[k])} in ${esc(c.name)} on average` : ''}${r.edge.split(' ').includes(k) ? '. Beyond the range the model learned from, so the effect was capped' : ''}</small></li>`; }).join('')}</ul>`;
// monthly charts: temperature and rain, one scale each
const season = p => { const tot = p.reduce((a, b) => a + b, 0); if (tot < 60) return 'Very little rain falls in any month.';
  for (let n = 2; n <= 6; n++) { let best = -1, at = 0; for (let i = 0; i < 12; i++) { let s = 0; for (let j = 0; j < n; j++) s += p[(i + j)%12]; if (s > best) { best = s; at = i; } }
    if (best >= tot*.7) return `Most rain falls from ${MONTH[at]} to ${MONTH[(at + n - 1)%12]}.`; }
  let dry = 1e9, at = 0; for (let i = 0; i < 12; i++) { const s = p[i] + p[(i + 1)%12] + p[(i + 2)%12]; if (s < dry) { dry = s; at = i; } }
  return dry < tot*.12 ? `Rain falls for much of the year, with the driest spell from ${MONTH[at]} to ${MONTH[(at + 2)%12]}.` : 'Rain is spread through the year.'; };
const warmth = t => { const a = t.indexOf(Math.max(...t)), b = t.indexOf(Math.min(...t)); return t[a] - t[b] < 4 ? 'Temperature changes little from month to month.' : `${MONTH[a]} is usually the warmest month and ${MONTH[b]} the coolest.`; };
const chart = (v, kind) => { const W = 380, H = 118, b = 96, w = W/12, rain = kind === 'p', hi = Math.max(...v), lo = Math.min(...v), u = rain ? ' mm' : ' °C', f = x => Math.round(x).toLocaleString('en-AU') + u;
  const top = rain ? Math.max(hi, 60) : Math.max(hi, lo + 20), bot = rain ? 0 : Math.min(lo, hi - 20) - 2, y = x => b - (x - bot)/(top - bot)*(b - 20), cx = i => w*(i + .5), iH = v.indexOf(hi), iL = v.indexOf(lo);
  const mark = rain ? v.map((x, i) => `<rect class="rn" x="${cx(i) - 10}" y="${y(x)}" width="20" height="${Math.max(b - y(x), .5)}" rx="2"/>`).join('') : `<polyline class="tl" points="${v.map((x, i) => cx(i) + ',' + y(x)).join(' ')}"/>${v.map((x, i) => `<circle class="td" cx="${cx(i)}" cy="${y(x)}" r="4"/>`).join('')}`;
  const lab = (i, dy) => `<text class="v" x="${Math.min(Math.max(cx(i), 22), W - 22)}" y="${y(v[i]) + dy}">${f(v[i])}</text>`;
  return `<figure class="mon"><figcaption><b>${rain ? 'Rain' : 'Average temperature'} by month</b><span data-read></span></figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${v.map((x, i) => `${MONTH[i]} ${f(x)}`).join(', ')}"><line class="ax" x1="0" x2="${W}" y1="${b}" y2="${b}"/>${mark}${lab(iH, -8)}${rain || hi - lo < 4 ? '' : lab(iL, y(lo) > b - 18 ? -10 : 18)}${MONTH.map((m, i) => `<text class="m" x="${cx(i)}" y="${H - 5}">${m[0]}</text><rect class="hit" x="${w*i}" y="0" width="${w}" height="${H}" data-say="${m}: ${f(v[i])}"/>`).join('')}</svg></figure>`; };
const seasons = (m, low, who) => !m && !D.info.months ? '<p class="where">Monthly weather has not been added for this country yet.</p>' : !m ? '<p class="where">There is no monthly weather record for this place. It is too small, or too far out on the coast, for the weather data used here.</p>'
  : `<p>${warmth(m.slice(0, 12))}${low ? '' : ' ' + season(m.slice(12))}</p>${chart(m.slice(0, 12), 't')}${chart(m.slice(12), 'p')}<p><small class="where">Averages for 1991 to 2020 ${who}.${low ? ' Rain amounts here may be too high. The pattern through the year is more useful than the totals.' : ''}</small></p>`;
const fillMonths = async () => { const d = D, id = S.sel, el = $('months'); if (!el || !id) return;
  try { const m = (await d.months).get(id); if (S.sel === id && $('months') === el) el.innerHTML = seasons(m, badRain(d.by.get(id), d.info), 'across the whole area'); } catch { el.innerHTML = '<p class="where">The monthly weather did not load.</p>'; } };
const say = e => { const h = e.target.closest?.('.hit'), f = e.target.closest?.('.mon'); for (const x of document.querySelectorAll('.mon [data-read]')) if (!f?.contains(x)) x.textContent = ''; if (f) f.querySelector('[data-read]').textContent = h ? h.dataset.say : ''; };
$('panel').addEventListener('pointerover', say); $('panel').addEventListener('pointerleave', say);
const placePanel = r => {
  const c = D.info, u = r.id[0] === '1' ? 'regions' : 'districts';
  return `<button class="back" data-go="${c.cc}">Back to ${esc(c.name)}</button><h2>${esc(r.name)}</h2><p class="where">${r.parent ? esc(r.parent) + ', ' : ''}${esc(c.name)}</p>
  ${S.v === 'risk' && mode() === 'across' && r.rate != null ? `${rateScale(r.rate)}<p class="verdict">About ${rateTxt(r.rate)} drowning deaths per 100,000 people a year</p><p>Within ${esc(c.name)} it is level ${r.band} of 5: ${THAN[r.band].toLowerCase()}. Estimated` : `${scale(r.band)}<p class="verdict">${THAN[r.band]}</p><p>Estimated`} drowning risk is ${Math.abs(r.rr - 1) < .05 ? 'about the same as' : times(r.rr) + ' times'} the average for ${esc(c.name)}.</p>
  <div class="rates"><div><b>${rateTxt(r.rate)}</b><span>${r.rate == null ? 'A national rate still has to be added for this country' : 'estimated drowning deaths per 100,000 people a year here'}</span></div><div><b>${rateTxt(c.rate)}</b><span>across ${esc(c.name)}</span></div></div>
  ${r.unsure ? '<p class="note"><b>Less certain.</b> This place is unlike most of those the model learned from. Check with local information before relying on its level.</p>' : ''}
  <h3>About this place</h3>${describe(r, c)}
  ${badRain(r, c) ? `<p class="note"><b>Rainfall may be too high.</b> The weather record gives ${M.rain.f(r.rain)} a year here. Records of this kind often overestimate rain in steep country. It does not affect the risk level.</p>` : ''}
  <h3>Why this level?</h3>${why(r, c)}
  <h3>Through the year</h3><div id="months"><p class="where">Loading…</p></div>
  ${GROUPS.map(g => `<h3>${g}</h3><div class="prof">${KEYS.filter(k => M[k].g === g).map(k => `<div class="r"><span>${M[k].l} <small>${M[k].h}</small></span><b>${M[k].f(r[k])}</b><div class="tr"><i style="left:${r.rank[k]*100}%"></i></div><small>${esc(c.name)} average ${M[k].f(c.avg[k])}</small></div>`).join('')}</div>`).join('')}
  <p style="margin-top:14px"><small class="where">Dots show where this place ranks among ${u} in ${esc(c.name)}, from lowest (left) to highest (right).</small></p>${SRC()}`; };
const panel = top => { const r = S.sel && D.by.get(S.sel); $('panel').innerHTML = r ? placePanel(r) : S.cc === 'world' ? worldPanel() : countryPanel(); if (top) $('panel').scrollTop = 0; fillMonths(); };

// ---- table -----------------------------------------------------------------------------------
let T = {k:'rr', dir:-1, page:0}; const PER = 50;
const table = () => {
  const rows = [...D.lv[lvl()]], world = S.cc === 'world', extra = S.v === 'risk' || ['near','hot','rural'].includes(S.v) ? [] : [S.v];
  if (world && T.k === 'rr') T.k = 'rate';
  const col = [['name','Place'], ['parent', world ? 'Country' : 'Region'], ...(world ? [] : [['rr','Level']]), ['rate','Deaths per 100,000'], ...extra.map(k => [k, M[k].l]), ['near','Near water'], ['hot','Hot days'], ['rural','Rural']];
  const val = (r, k) => k === 'parent' && world ? C.find(c => c.cc === r.cc).name : r[k];
  rows.sort((a, b) => { const x = val(a, T.k), y = val(b, T.k); if (x == null || y == null) return (x == null) - (y == null); return (typeof x === 'string' ? x.localeCompare(y) : x - y)*T.dir; });
  const pages = Math.ceil(rows.length/PER); T.page = Math.min(T.page, pages - 1);
  const cell = (r, k) => k === 'name' ? `<td><button class="lnk" data-go="${world ? r.cc : S.cc + '-' + r.id}">${esc(r.name)}</button></td>` : k === 'parent' ? `<td>${esc(val(r, k))}</td>` : k === 'rr' ? `<td class="n">${r.unsure ? '<small class="where">less certain</small> ' : ''}<span class="chip" style="background:${LCOL[r.band]};color:${inkOn(r.band)}">${r.band}</span></td>` : `<td class="n">${k === 'rate' ? rateTxt(r.rate) : M[k].f(r[k])}</td>`;
  $('table-view').innerHTML = `<div class="scroll"><table><thead><tr>${col.map(([k, l]) => `<th class="${k === 'name' || k === 'parent' ? '' : 'n'}" aria-sort="${T.k === k ? (T.dir < 0 ? 'descending' : 'ascending') : 'none'}"><button data-sort="${k}">${esc(l)}${T.k === k ? (T.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`).join('')}</tr></thead><tbody>${rows.slice(T.page*PER, (T.page + 1)*PER).map(r => `<tr>${col.map(([k]) => cell(r, k)).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="pager"><button data-page="-1"${T.page ? '' : ' disabled'}>Previous</button><span>${num(T.page*PER + 1)} to ${num(Math.min(rows.length, (T.page + 1)*PER))} of ${num(rows.length)}</span><button data-page="1"${T.page < pages - 1 ? '' : ' disabled'}>Next</button></div>`; };
$('table-view').addEventListener('click', e => { const s = e.target.closest('[data-sort]')?.dataset.sort, p = e.target.closest('[data-page]')?.dataset.page;
  if (s) { T = {k: s, dir: T.k === s ? -T.dir : s === 'name' || s === 'parent' ? 1 : -1, page: 0}; table(); } else if (p) { T.page += +p; table(); $('table-view').scrollTop = 0; } });

// ---- controls and links ----------------------------------------------------------------------
const sync = () => {
  const w = S.cc === 'world', on = (id, x) => $(id).setAttribute('aria-pressed', x);
  $('country').value = S.cc; $('measure').value = S.v;
  on('m-within', mode() === 'within'); on('m-across', mode() === 'across'); $('m-within').disabled = w; $('m-within').title = w ? 'Pick a country first' : '';
  on('l-1', lvl() === 1); on('l-2', lvl() === 2); $('l-2').disabled = w; $('l-2').title = w ? 'Pick a country first' : '';
  on('v-map', S.view === 'map'); on('v-table', S.view === 'table'); $('table-view').hidden = S.view !== 'table'; $('legend').hidden = S.view === 'table';
  if (S.view === 'table') table(); };
const go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };
const busy = t => { $('wait').hidden = !t; if (t) $('wait').firstElementChild.textContent = t; };
let turn = 0;
const show = async (cc, id) => {
  const me = ++turn, was = S.cc, before = lvl();
  if (cc !== was || !D) { busy(cc === 'world' ? 'Loading the map…' : `Loading ${C.find(c => c.cc === cc).name}…`);
    try { const d = await load(cc); if (me !== turn) return; D = d; } catch (e) { if (me === turn) busy('The map data did not load. Reload the page to try again.'); return; }
    S.cc = cc; T.page = 0; if (cc !== 'world') T.k = T.k === 'rate' && was === 'world' ? 'rr' : T.k; }
  busy(''); S.sel = id && D.by.has(id) ? id : null;
  if (S.sel) S.lvl = +S.sel[0];
  map.invalidateSize();
  if (cc !== was || before !== lvl() || !areas) { draw(cc !== was || !areas); pick(true); } else pick(true);
  panel(true); sync(); };
const route = () => {
  const h = location.hash.slice(1), page = ['how', 'about'].includes(h) ? h : 'map';
  for (const p of ['map', 'how', 'about']) $(p + '-page').hidden = p !== page;
  $('foot').hidden = page === 'map';
  for (const a of document.querySelectorAll('nav a')) a.dataset.p === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  if (page !== 'map') { scrollTo(0, 0); return; }
  if (h === 'map' || h === '') { show(h === 'map' && D ? S.cc : 'world', h === 'map' ? S.sel : null); return; }
  const m = h.match(/^([a-z]{3})(?:-(\d-\d+))?$/); show(m && C.some(c => c.cc === m[1]) ? m[1] : 'world', m?.[2]); };
const redraw = () => { draw(false); panel(); sync(); };
$('country').onchange = e => go(e.target.value);
$('measure').onchange = e => { S.v = e.target.value; redraw(); };
$('m-within').onclick = () => { S.mode = 'within'; redraw(); }; $('m-across').onclick = () => { S.mode = 'across'; redraw(); };
for (const l of [1, 2]) $('l-' + l).onclick = () => { if (lvl() === l) return; S.lvl = l; T.page = 0; if (S.sel) { S.sel = null; history.replaceState(null, '', '#' + S.cc); } redraw(); };
for (const v of ['map', 'table']) $('v-' + v).onclick = () => { S.view = v; sync(); if (v === 'map') map.invalidateSize(); };
document.addEventListener('click', e => { const g = e.target.closest('[data-go]')?.dataset.go; if (g) { if (e.target.closest('#table-view') && g.length > 3) { S.view = 'map'; } go(g); } });

// place search, ignoring accents
let P = null, at = -1; const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const places = async () => P ??= csv(await get('places.csv', 'text')).map(p => ({...p, k: norm(p.name)}));
const hits = $('hits'), find = $('find');
const close = () => { hits.hidden = true; at = -1; find.setAttribute('aria-expanded', false); };
find.addEventListener('focus', places, {once: true});
find.addEventListener('input', async () => { const q = norm(find.value.trim()); if (q.length < 2) return close(); await places(); if (norm(find.value.trim()) !== q) return;
  const m = P.filter(p => p.k.includes(q)).sort((a, b) => (b.k.startsWith(q) - a.k.startsWith(q)) || ((b.cc === S.cc) - (a.cc === S.cc)) || a.k.length - b.k.length).slice(0, 12);
  hits.innerHTML = m.length ? m.map((p, i) => `<li role="option" id="hit-${i}" data-h="${p.cc}-${p.id}">${esc(p.name)}<small>${esc(p.parent_name ? p.parent_name + ', ' : '')}${esc(C.find(c => c.cc === p.cc).name)}</small></li>`).join('') : '<li>No place with that name</li>';
  hits.hidden = false; at = -1; find.setAttribute('aria-expanded', true); });
const take = li => { if (!li?.dataset.h) return; find.value = ''; close(); find.blur(); S.view = 'map'; go(li.dataset.h); };
hits.addEventListener('mousedown', e => { e.preventDefault(); take(e.target.closest('li')); });
find.addEventListener('keydown', e => { const li = [...hits.children]; if (hits.hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + li.length)%li.length; li.forEach((x, i) => x.setAttribute('aria-selected', i === at)); li[at].scrollIntoView({block: 'nearest'}); find.setAttribute('aria-activedescendant', li[at].id); }
  else if (e.key === 'Enter') { e.preventDefault(); take(li[Math.max(at, 0)]); } else if (e.key === 'Escape') close(); });
find.addEventListener('blur', close);

// ---- fixed lists on the text pages -----------------------------------------------------------
$('measure').innerHTML = `<option value="risk">Estimated drowning risk</option>${GROUPS.map(g => `<optgroup label="${g}">${KEYS.filter(k => M[k].g === g).map(k => `<option value="${k}">${M[k].l}</option>`).join('')}</optgroup>`).join('')}`;
$('lvls').innerHTML = [['less than two-thirds of the national average'], ['about 10 to 33% below'], ['within 10% of the average'], ['about 10 to 50% above'], ['at least one and a half times the average']].map(([t], i) => `<div style="background:${LCOL[i+1]};color:${inkOn(i+1)}"><b>${i+1}</b><span><strong>${LEVEL[i+1]}</strong><br>${t}</span></div>`).join('');
const sources = () => { $('sources').innerHTML = [
  ['National drowning rates', 'Global Burden of Disease Study 2023, Institute for Health Metrics and Evaluation', `Adjusted for age, averaged over ${META.years}`],
  ['Temperature and rain', 'ERA5-Land, Copernicus Climate Change Service and ECMWF', `Weighted towards where people live, ${META.years}`],
  ['Monthly temperature and rain', 'ERA5-Land, Copernicus Climate Change Service and ECMWF', 'Averages for 1991 to 2020 across each whole area, so they can differ slightly from the yearly figures'],
  ['Permanent and seasonal water', 'JRC Global Surface Water, European Commission', 'Seen from Landsat satellites at 30 m, 1984 to 2021'],
  ['People near water', 'WorldPop population grids with the water map above', 'Population in 2015'],
  ['Large rivers, coast and elevation', 'MERIT Hydro and MERIT DEM (rivers, sea and elevation); LSIB (coastline)', 'Large rivers drain at least 1,000 square km'],
  ['River flood zones', 'GloFAS flood hazard maps', 'Land reached by a 1-in-100-year flood. Defences are not shown'],
  ['Buildings, rural and city population', 'Global Human Settlement Layer, European Commission', 'Five-yearly maps, filled in between'],
  ['Boundaries and place names', 'Global Administrative Unit Layers 2025, Food and Agriculture Organization, CC BY 4.0', 'Simplified for the web. One mislabelled Australian region corrected'],
  ['Background land, lakes and rivers', 'Natural Earth', 'For orientation only']].map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join(''); };

// ---- start -----------------------------------------------------------------------------------
const start = async () => {
  const [d, shapes] = await Promise.all([get('countries.json', 'json'), get('land.json', 'json')]); C = d.countries; META = d.meta;
  for (const e of document.querySelectorAll('[data-m]')) if (META[e.dataset.m] != null) e.textContent = META[e.dataset.m];      // facts quoted in the text come from the atlas
  sources();                                                             // the chosen country's own coarse outline is left out, so harbours and inlets show as water
  land = cc => L.geoJSON(shapes, {interactive: false, filter: f => f.properties.cc !== cc, style: () => ({fillColor: css('land'), fillOpacity: 1, color: css('landline'), weight: .6})});
  $('country').insertAdjacentHTML('beforeend', C.map(c => `<option value="${c.cc}">${esc(c.name)}</option>`).join(''));
  $('clist').textContent = 'Countries: ' + C.map(c => c.name).join(', ') + '.';
  addEventListener('hashchange', route); addEventListener('keydown', () => document.body.classList.add('kb')); addEventListener('pointerdown', () => document.body.classList.remove('kb')); route();
  const theme = () => { if (D) draw(false); };
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
  new MutationObserver(theme).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  new ResizeObserver(() => map.invalidateSize()).observe($('map')); };
start().catch(() => busy('The map data did not load. Reload the page to try again.'));
}
