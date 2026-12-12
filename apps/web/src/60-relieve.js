/* ===== RECORRIDO EN RELIEVE: el mapa 3D de una actividad, con el trazado pintado por pendiente, velocidad o pulso =====
   Los datos de cada punto los da el conector (garmin_activity_track); aquí solo se dibujan.
   MapLibre (el motor del mapa) pesa unos 280 kB comprimido: se descarga de la propia web la primera vez que se abre un mapa.
   Relieve: Mapterhorn. Mapa base: OpenFreeMap (datos de OpenStreetMap). Ninguno recibe el recorrido, solo la zona que se mira. */

const ORIGEN_WEB = (() => { try { const s = document.currentScript; return s && s.src ? new URL(s.src).origin : ''; } catch (e) { return ''; } })();
const REL = { a: null, t: null, modo: 'pend', quiere: 'pend', map: null, punto: null, i: 0, foco: null, play: false, f: 0, vel: 1, rumbo: 0, raf: 0, ts: 0, entra: null, zoomObj: null, tramo: null, ext: null, rotulos: null };
const REL_TRAZAS = new Map(); // en memoria: no se guarda en el navegador (son cientos de puntos por salida)
const REL_DEM = 'https://tiles.mapterhorn.com/tilejson.json', REL_EXAG = 1.4;
// Mapa en color (bosque, agua, carreteras) también con la app en oscuro: en gris o en negro no se lee el terreno.
const relEstilo = () => 'https://tiles.openfreemap.org/styles/liberty';
// Columnas de cada punto, como las manda el conector.
// Desde t, acumulados desde la salida: segundos en movimiento, m subidos, m bajados, latidos y julios.
const RC = { lon: 0, lat: 1, km: 2, alt: 3, pend: 4, vel: 5, fc: 6, t: 7, asc: 8, des: 9, sfc: 10, sw: 11 };

let relLib = null;
function cargarMapLibre() {
  if (window.maplibregl) return Promise.resolve();
  return relLib || (relLib = new Promise((ok, mal) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `${ORIGEN_WEB}/maplibre-gl.css`; document.head.append(css);
    const js = document.createElement('script'); js.src = `${ORIGEN_WEB}/maplibre-gl.js`; js.onload = () => ok(); js.onerror = () => { relLib = null; mal(new Error('mapa')); }; document.head.append(js);
  }));
}

/* Un color de app.css como [r, g, b]: MapLibre no entiende var(--x), así que se resuelve en el momento (y sigue al tema). */
function relRgb(token) {
  const el = document.createElement('i'); el.style.cssText = `position:absolute;visibility:hidden;color:var(${token})`; app.append(el);
  const cv = document.createElement('canvas').getContext('2d'); cv.fillStyle = getComputedStyle(el).color; cv.fillRect(0, 0, 1, 1); el.remove();
  return [...cv.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}

/* Las tres maneras de pintar el trazado. Cada una: de qué valor a qué valor y con qué colores (tokens). */
function relEscala(modo, t) {
  // En la nieve, la inclinación de la ladera (60-ladera.js), por tramos: cada color es un rango de grados, no un degradado.
  if (modo === 'lad') return { val: i => t.lad[i], pasos: true, cortes: LAD_BANDAS.map(b => b[0]), tokens: LAD_BANDAS.map(b => b[1]), extremos: [] };
  const col = RC[modo], val = i => t.puntos[i][col], vals = t.puntos.map(p => p[col]).filter(v => v != null).sort((x, y) => x - y);
  const pct = q => vals[Math.min(vals.length - 1, Math.floor(q * vals.length))];
  const corre = REL.a && REL.a.dep === 'correr';
  if (modo === 'pend') return { val, cortes: [-10, 0, 5, 10], tokens: ['--fondo', '--rec', '--tempo', '--int'], extremos: ['Baja al 10 %', 'Llano', 'Sube al 10 %'] };
  const lo = pct(.03), hi = Math.max(pct(.97), lo + 1);
  if (modo === 'vel') return { val, cortes: [lo, hi], tokens: ['--tempo', '--fondo'], extremos: corre ? [`${ritmoC(lo)} min/km`, '', `${ritmoC(hi)} min/km`] : [`${nf(lo, 0)} km/h`, '', `${nf(hi, 0)} km/h`] };
  return { val, cortes: [lo, (lo + hi) / 2, hi], tokens: ['--fondo', '--tempo', '--int'], extremos: [`${nf(lo, 0)} ppm`, '', `${nf(hi, 0)} ppm`] };
}
function relColores(esc) {
  const rgb = esc.tokens.map(relRgb), sin = relRgb('--label-3');
  return v => {
    if (v == null) return `rgb(${sin.join(',')})`;
    if (esc.pasos) return `rgb(${rgb[ladBanda(v)].join(',')})`;
    const c = esc.cortes; let k = 0; while (k < c.length - 2 && v > c[k + 1]) k++;
    const f = Math.max(0, Math.min(1, (v - c[k]) / (c[k + 1] - c[k])));
    return `rgb(${rgb[k].map((x, j) => Math.round(x + (rgb[k + 1][j] - x) * f)).join(',')})`;
  };
}
/* Paradas del degradado a lo largo del trazado: [fracción de la distancia, color]. Sirven al mapa y al perfil. */
function relParadas(t, modo) {
  const esc = relEscala(modo, t), color = relColores(esc), n = t.puntos.length, paso = Math.max(1, Math.floor(n / 300)), out = [];
  for (let i = 0; i < n; i += paso) { const f = t.frac[i]; if (!out.length || f > out[out.length - 1][0]) out.push([f, color(esc.val(i))]); }
  return out;
}

/* El trazado: del conector si hay datos en vivo; en el ejemplo, la línea guardada y la altitud del propio relieve. */
async function relTraza(a) {
  if (REL_TRAZAS.has(a.id)) return REL_TRAZAS.get(a.id);
  let t;
  if (a.ruta && !a.editor) t = await coachCall('garmin_course_track', { course_id: a.ruta });
  else if (LIVE && S.modo === 'vivo' && !a.sim) t = await coachCall('garmin_activity_track', { activity_id: a.id });
  else {
    const linea = decodePoly((DSET.rutas || {})[a.id] || ''); if (linea.length < 2) throw new Error('sin trazado');
    t = { puntos: linea.map(([lon, lat]) => [lon, lat, 0, null, null, null, null, null, null, null, null, null]), tiene: { alt: false, vel: false, fc: false, t: false, w: false }, ejemplo: true };
  }
  REL_TRAZAS.set(a.id, relFrac(t)); return t;
}
/* Distancia sobre el mapa de cada punto (0 a 1): es lo que usa el degradado de la línea. */
function relFrac(t) {
  const R = Math.PI / 180; let d = 0; const acum = [0];
  for (let i = 1; i < t.puntos.length; i++) { const p = t.puntos[i - 1], q = t.puntos[i]; d += Math.hypot((q[0] - p[0]) * Math.cos(p[1] * R), q[1] - p[1]) * 111.32; acum.push(d); }
  t.frac = acum.map(x => x / (d || 1));
  if (t.ejemplo) t.puntos.forEach((p, i) => { p[2] = Math.round(acum[i] * 100) / 100; });
  return t;
}
/* Solo en el ejemplo: la altitud se lee del relieve ya cargado y la pendiente sale de ahí (en vivo lo calcula el conector). */
function relAltitudDeEjemplo(map, t) {
  try {
    const z = Math.min(12, Math.round(map.getZoom())), P = t.puntos;
    for (const p of P) { const e = map.terrain.getElevationForLngLatZoom(new maplibregl.LngLat(p[0], p[1]), z); p[3] = e == null ? null : Math.round(e / REL_EXAG); }
    // Pendiente en los 200 m de alrededor, como hace el conector con las actividades.
    let a = 0, b = 0;
    for (let i = 0; i < P.length; i++) { while (P[i][2] - P[a][2] > .1) a++; while (b < P.length - 1 && P[b][2] - P[i][2] < .1) b++; const m = (P[b][2] - P[a][2]) * 1000;
      P[i][4] = m >= 50 && P[a][3] != null && P[b][3] != null ? Math.max(-30, Math.min(30, Math.round((P[b][3] - P[a][3]) / m * 1000) / 10)) : null; }
    let asc = 0, des = 0; P.forEach((p, i) => { const d = i && p[3] != null && P[i - 1][3] != null ? p[3] - P[i - 1][3] : 0; asc += Math.max(0, d); des += Math.max(0, -d); p[8] = asc; p[9] = des; });
    t.tiene.alt = P.some(p => p[3] != null); if (!t.ejemplo) t.altMapa = t.tiene.alt; return t.tiene.alt;
  } catch (e) { return false; }
}

/* `ruta`: una ruta guardada en Garmin que aún no se ha hecho ({ id, ruta: course_id, lugar, dep }) o la del editor de rutas
   ({ editor: true }, con su trazado ya en REL_TRAZAS); sin ella, la actividad `id`. */
function abrirRelieve(id, ruta) {
  const a = ruta || actById(id); if (!a) return;
  cerrarRelieve(true); REL.a = a; REL.t = null; REL.i = 0; REL.f = 0; REL.vel = 1; REL.play = false; REL.tramo = null; REL.ext = null; REL.modo = REL.quiere = ladNieve(a.dep) ? 'lad' : 'pend'; REL.foco = document.activeElement;
  const el = document.createElement('div'); el.className = 'mapfull relieve'; el.id = 'relieve'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Recorrido en relieve: ${a.lugar}`);
  el.innerHTML = `<div class="mf-top"><button class="close" type="button" aria-label="Cerrar el mapa" data-a="rel-cerrar">${ic('close', 18)}</button>
      <div class="seg" role="group" aria-label="Pintar el recorrido según" id="rel-seg" style="flex:1" hidden></div><h2 class="rel-titulo" id="rel-titulo">${esc(a.lugar)}</h2>${a.editor ? '<button class="btn fill rel-guardar" type="button" data-a="ed-guardar">Guardar en Garmin</button>' : a.ruta && fuenteDatos() === 'vivo' ? `<button class="btn tonal rel-guardar" type="button" data-a="ed-abrir" data-v="${esc(a.ruta)}" data-dep="${a.dep}" data-n="${esc(a.lugar)}">Cambiar un tramo</button>` : ''}</div>
    <div class="rel-view"><div class="rel-map" id="rel-map"></div>
      <p class="rel-estado" id="rel-estado" role="status">Cargando el relieve…</p>
      <div class="mf-zoom rel-zoom" hidden><button type="button" aria-label="Acercar" data-a="rel-zoom" data-v="1">${ic('plus', 22)}</button><button type="button" aria-label="Alejar" data-a="rel-zoom" data-v="-1">${ic('minus', 22)}</button><button type="button" aria-label="Ver el recorrido entero" data-a="rel-entero">${ic('sync', 20)}</button></div>
      <div class="seg rel-tipo" id="rel-tipo" role="group" aria-label="Tipo de mapa" hidden></div>
      <div class="lad-ctl" id="rel-lad" hidden></div>
      <div class="rel-play" id="rel-play" hidden></div></div>
    <div class="rel-panel" id="rel-panel" hidden></div>`;
  app.append(el); requestAnimationFrame(() => el.classList.add('in')); el.querySelector('.close').focus();
  Promise.all([relTraza(a), cargarMapLibre()]).then(([t]) => { if (REL.a !== a || !$('#relieve')) return; REL.t = t; relMontar(t); }, e => relFallo(e));
}
function relFallo(e) {
  const est = $('#rel-estado'); if (!est) return;
  const sinRed = e && e.message === 'mapa';
  est.innerHTML = `<b>${sinRed ? 'No se ha podido descargar el mapa' : 'No hay recorrido que enseñar'}</b><span>${sinRed ? 'Comprueba la conexión y vuelve a abrirlo.' : REL.a && REL.a.ruta ? 'Garmin no ha devuelto el trazado de esta ruta. Vuelve a probar en un rato.' : 'Garmin no ha devuelto el trazado de esta actividad. Vuelve a Hoy, actualiza y ábrela otra vez.'}</span>`;
  est.classList.add('fallo');
}
function cerrarRelieve(instant) {
  const el = $('#relieve'); if (!el) return;
  REL.play = false; cancelAnimationFrame(REL.raf);
  if (REL.map) { try { REL.map.remove(); } catch (e) { } REL.map = null; REL.punto = null; }
  if (instant) el.remove(); else { el.classList.remove('in'); setTimeout(() => el.remove(), 250); }
  if (REL.foco && REL.foco.isConnected) REL.foco.focus(); REL.foco = null;
}

function relMontar(t) {
  let map;
  try {
    const xs = t.puntos.map(p => p[0]), ys = t.puntos.map(p => p[1]);
    REL.caja = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]];
    map = REL.map = new maplibregl.Map({ container: 'rel-map', style: relEstilo(), bounds: REL.caja, fitBoundsOptions: { padding: 48 }, pitch: 55, maxPitch: 80, attributionControl: { compact: true } });
  } catch (e) {
    // Sin WebGL (navegador viejo o un marco que no lo deja): se dice y se deja el trazado plano.
    const est = $('#rel-estado'); est.classList.add('fallo'); est.innerHTML = `<b>Este navegador no puede dibujar el relieve</b><span>Aquí tienes el recorrido en plano. Para verlo en 3D, abre myCoach en el navegador del móvil o del ordenador.</span><div class="trackmap">${trackSvg(REL.a.id)}</div>`;
    return;
  }
  map.on('error', () => { }); // una tesela que falla no rompe el mapa
  map.on('dragstart', e => { const o = e.originalEvent; if (o && REL.play && !(o.touches && o.touches.length > 1)) relPausar(); }); // si arrastras el mapa con un dedo, el repaso se para: mandas tú. Con dos (pellizco para acercar) sigue
  map.on('load', () => {
    const rotulos = (map.getStyle().layers.find(l => l.type === 'symbol') || {}).id;
    map.addSource('relieve', { type: 'raster-dem', url: REL_DEM });
    map.addSource('sombras', { type: 'raster-dem', url: REL_DEM });
    map.addLayer({ id: 'sombras', type: 'hillshade', source: 'sombras', paint: { 'hillshade-exaggeration': .35, 'hillshade-shadow-color': '#4a5560', 'hillshade-highlight-color': '#ffffff' } }, rotulos);
    // Foto aérea (Esri) y topográfico (OpenTopoMap), encima de todo el mapa base y apagados hasta que se eligen; los nombres, por encima.
    map.addSource('sat', { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' });
    map.addSource('topo', { type: 'raster', tiles: ['https://tile.opentopomap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 17, attribution: '© OpenTopoMap (CC-BY-SA)' });
    map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' }, paint: { 'raster-brightness-min': .06, 'raster-saturation': .12, 'raster-contrast': .06 } }); // la foto, un punto más clara y viva: tal cual, el bosque queda casi negro
    map.addLayer({ id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' } });
    // Un sombreado suave sobre la foto: sin él, a vista de pájaro la montaña se aplana.
    map.addLayer({ id: 'sombras-sat', type: 'hillshade', source: 'sombras', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': .16, 'hillshade-shadow-color': '#0b1420', 'hillshade-highlight-color': 'rgba(255,255,255,.35)', 'hillshade-accent-color': '#0b1420' } });
    // Días de esquí y de skimo: las pistas y los remontes (OpenSnowMap), encima de la foto o del mapa.
    if (['esqui', 'skimo'].includes(REL.a.dep)) {
      map.addSource('pistas', { type: 'raster', tiles: ['https://tiles.opensnowmap.org/pistes/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18, attribution: 'Pistas © OpenSnowMap (CC-BY-SA)' });
      map.addLayer({ id: 'pistas', type: 'raster', source: 'pistas', paint: { 'raster-opacity': .9 } });
      // Y la inclinación de las laderas, debajo de las pistas: así se ve por dónde pasaste y lo empinado que era alrededor.
      ladCapa(map, 'pistas');
    }
    // Las cumbres con su altitud: el mapa base no las pinta.
    const simbolos = map.getStyle().layers.filter(l => l.type === 'symbol');
    simbolos.forEach(l => map.moveLayer(l.id));
    map.addLayer({ id: 'cumbres', type: 'symbol', source: 'openmaptiles', 'source-layer': 'mountain_peak', minzoom: 10,
      layout: { 'text-field': ['case', ['has', 'ele'], ['concat', ['coalesce', ['get', 'name'], ''], '\n', ['to-string', ['get', 'ele']], ' m'], ['coalesce', ['get', 'name'], '']], 'text-font': ['Noto Sans Italic'], 'text-size': 11, 'symbol-sort-key': ['get', 'rank'], 'text-padding': 6 },
      paint: { 'text-color': '#3b2f25', 'text-halo-color': 'rgba(255,255,255,.85)', 'text-halo-width': 1.4 } });
    REL.rotulos = [...simbolos, { id: 'cumbres', 'source-layer': 'mountain_peak' }].map(l => { const lugar = ['place', 'water_name', 'mountain_peak'].includes(l['source-layer']);
      return { id: l.id, lugar, color: map.getPaintProperty(l.id, 'text-color'), halo: map.getPaintProperty(l.id, 'text-halo-color') }; });
    // Cielo y calima en el horizonte: al inclinar la vista, lo lejano se difumina en vez de cortarse.
    try { map.setSky({ 'sky-color': '#7fb0dc', 'horizon-color': '#e4edf5', 'fog-color': '#e4edf5', 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .75 }); } catch (e) { }
    map.setTerrain({ source: 'relieve', exaggeration: REL_EXAG });
    map.addSource('ruta', { type: 'geojson', lineMetrics: true, data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: t.puntos.map(p => [p[0], p[1]]) } } });
    map.addSource('tramo', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'tramo', type: 'line', source: 'tramo', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#15191E', 'line-width': 15, 'line-opacity': .6 } });
    const borde = '#ffffff'; // el mapa es claro con la app en claro o en oscuro: el borde de la línea no sigue al tema
    map.addLayer({ id: 'ruta-borde', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': borde, 'line-width': 8 } });
    map.addLayer({ id: 'ruta', type: 'line', source: 'ruta', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 4.5 } });
    const marca = (cls, p, txt) => { const d = document.createElement('div'); d.className = cls; d.setAttribute('role', 'img'); d.setAttribute('aria-label', txt); return new maplibregl.Marker({ element: d }).setLngLat([p[0], p[1]]).addTo(map); };
    marca('rel-salida', t.puntos[0], 'Salida');
    REL.punto = marca('rel-punto', t.puntos[0], 'Punto que estás mirando');
    $('#rel-estado').hidden = true; $('.rel-zoom').hidden = false; $('#rel-play').hidden = false; relBotones(); relMapa();
    const atr = $('#rel-map .maplibregl-ctrl-attrib'); if (atr) atr.classList.remove('maplibregl-compact-show'); // los créditos, plegados tras el botón ⓘ
    relPintar();
    // Sin altitud (el ejemplo, o una ruta que Garmin guarda sin ella), se lee del relieve del mapa.
    if (t.ejemplo || !t.tiene.alt) map.once('idle', () => { if (REL.map === map && relAltitudDeEjemplo(map, t)) relPintar(); });
    // En la nieve, la inclinación de la ladera en cada punto: llega un momento después (se descarga el relieve de la zona).
    if (ladNieve(REL.a.dep)) { relLaderas(); map.on('zoomend', relLaderas); ladTraza(t).then(ok => { if (ok && REL.map === map) relPintar(); }); }
  });
}

/* Pinta la línea, el perfil y la leyenda con el modo elegido. */
function relPintar() {
  const t = REL.t, map = REL.map; if (!t || !map) return;
  // En la nieve, con la inclinación de la ladera ya calculada, la pendiente del recorrido sobra: en zetas engaña.
  const modos = [['lad', 'Inclinación', !!t.lad], ['pend', 'Pendiente', t.tiene.alt && !t.lad], ['vel', REL.a.dep === 'correr' ? 'Ritmo' : 'Velocidad', t.tiene.vel], ['fc', 'Pulso', t.tiene.fc]].filter(m => m[2]);
  const hay = k => modos.some(m => m[0] === k);
  REL.modo = hay(REL.quiere) ? REL.quiere : hay(REL.modo) ? REL.modo : modos.length ? modos[0][0] : null;
  const seg = $('#rel-seg'); seg.hidden = modos.length < 2; $('#rel-titulo').hidden = !seg.hidden; // con una sola manera de pintarlo no hay nada que elegir: va el nombre
  seg.innerHTML = modos.map(([k, l]) => `<button type="button" data-a="rel-modo" data-v="${k}" aria-pressed="${REL.modo === k}">${l}</button>`).join('');
  const paradas = REL.modo ? relParadas(t, REL.modo) : null, liso = `rgb(${relRgb('--tint').join(',')})`;
  if (map.getLayer('ruta')) {
    if (paradas && paradas.length > 1) map.setPaintProperty('ruta', 'line-gradient', ['interpolate', ['linear'], ['line-progress'], ...paradas.flat()]);
    else map.setPaintProperty('ruta', 'line-color', liso);
  }
  // Perfil de altitud con el mismo degradado; sin altitud, una banda.
  const W = 1000, H = 100, P = t.puntos, kmT = P[P.length - 1][2] || 1, alts = P.map(p => p[3]).filter(v => v != null);
  const a0 = alts.length ? Math.min(...alts) : 0, a1 = alts.length ? Math.max(...alts) : 1, y = v => v == null ? H * .55 : 6 + (1 - (v - a0) / ((a1 - a0) || 1)) * (H - 10);
  const camino = `M0,${H} ${P.map(p => `L${(p[2] / kmT * W).toFixed(1)},${y(p[3]).toFixed(1)}`).join(' ')} L${W},${H}Z`;
  const esc = REL.modo ? relEscala(REL.modo, t) : null;
  const leyenda = REL.modo === 'lad' ? (REL.tramo ? '' : relLadPanel(t)) : esc ? `<div class="rel-ley"><i style="background:linear-gradient(90deg,${esc.tokens.map((k, j) => `var(${k}) ${Math.round((esc.cortes[j] - esc.cortes[0]) / (esc.cortes[esc.cortes.length - 1] - esc.cortes[0]) * 100)}%`).join(',')})"></i><div>${esc.extremos.map(x => `<span>${x}</span>`).join('')}</div></div>` : '';
  const pan = $('#rel-panel'); pan.hidden = false;
  const enTramo = !!REL.tramo;
  pan.innerHTML = `<div class="rel-cifras" id="rel-cifras" aria-live="off" ${enTramo ? 'hidden' : ''}></div><div class="rel-tramo" id="rel-tramo" ${enTramo ? '' : 'hidden'}></div>
    <div class="rel-perfil${enTramo ? ' tramo' : ''}" id="rel-perfil"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="rel-g" x1="0" x2="1" y1="0" y2="0">${(paradas || [[0, liso], [1, liso]]).map(([f, c]) => `<stop offset="${(f * 100).toFixed(2)}%" stop-color="${c}"/>`).join('')}</linearGradient></defs>
        <path d="${camino}" fill="url(#rel-g)"/><line id="rel-cursor" x1="0" x2="0" y1="0" y2="${H}"/></svg>
      <input type="range" id="rel-rango" min="0" max="${P.length - 1}" step="1" value="${REL.i}" aria-label="Recorrer la actividad" ${enTramo ? 'hidden' : ''}>
      ${enTramo ? `<div class="rel-banda" id="rel-banda"></div><div class="rel-asa" id="rel-asa0"></div><div class="rel-asa" id="rel-asa1"></div>
        <input class="vh" type="range" id="rel-t0" min="0" max="${P.length - 1}" step="1" aria-label="Inicio del tramo"><input class="vh" type="range" id="rel-t1" min="0" max="${P.length - 1}" step="1" aria-label="Final del tramo">` : ''}</div>
    <div class="rel-eje"><span>0 km</span><span>${alts.length ? `De ${nf(a0, 0)} a ${nf(a1, 0)} m${t.altMapa ? ' (altitud del mapa)' : ''}` : 'Sin altitud'}${t.ejemplo ? ' ' + simTag('Ejemplo') : ''}</span><span>${nf(kmT, 1)} km</span></div>
    ${leyenda}`;
  $('#rel-rango').addEventListener('input', e => relIr(+e.target.value));
  relIr(REL.i);
  if (enTramo) { relTramoDedo($('#rel-perfil')); relTramoPintar(); }
}
/* En la nieve, bajo el perfil: lo más empinado del día (un toque lleva a ese punto) y los metros de bajada por inclinación. */
function relLadPanel(t) {
  const r = t.ladRes = ladResumen(t), total = r.bajada.reduce((x, y) => x + y, 0), hecha = !REL.a.ruta && !REL.a.editor;
  const ir = (m, txt) => m ? `<button class="btn tonal" type="button" data-a="rel-ir" data-v="${m.i}" aria-label="Lo más empinado ${hecha ? 'que hiciste ' : ''}${txt}: ${nf(m.g, 0)} grados. Ir a ese punto">Máx. ${txt} <b>${nf(m.g, 0)}°</b></button>` : '';
  const max = r.bajando || r.subiendo ? `<div class="lad-max">${ir(r.bajando, 'bajando')}${ir(r.subiendo, 'subiendo')}</div>` : '';
  const reparto = total >= 20 ? `<div class="lad-reparto"><span class="small">Metros de bajada por inclinación</span><ol>${LAD_BANDAS.map((b, k) => `<li><i style="background:var(${b[1]})"></i><span>${b[3]}</span><b>${nf(r.bajada[k], 0)} m</b></li>`).join('')}</ol></div>` : '';
  return max + reparto + '<p class="lad-nota small">Estimada con el relieve sin nieve. La máxima es la que dura 30 m seguidos.</p>';
}
/* El botón de la capa de laderas, con su leyenda cuando está puesta. Se recuerda (S.relLaderas). */
function relLaderas() {
  const map = REL.map, el = $('#rel-lad'); if (!map || !el || !map.getLayer('laderas')) return;
  const on = S.relLaderas !== false; map.setLayoutProperty('laderas', 'visibility', on ? 'visible' : 'none');
  el.hidden = false;
  const lejos = on && map.getZoom() < 12 ? '<span class="lad-lejos">Acerca el mapa para verlas</span>' : '';
  const k = `${on}${lejos ? 1 : 0}`; if (el.dataset.k === k) return; el.dataset.k = k; // en el repaso, el zoom cambia a cada imagen: solo se repinta si cambia algo
  el.innerHTML = `<button type="button" class="lad-btn" data-a="rel-laderas" aria-pressed="${on}">${on ? '✓ ' : ''}Laderas</button>${on ? ladLeyendaMapa(lejos) : ''}`;
}
/* Mueve el punto del mapa y las cifras al punto i del trazado. */
function relIr(i, enMarcha) {
  const t = REL.t; if (!t) return; REL.i = i; if (!enMarcha) REL.f = t.frac[i]; // al arrastrar por el perfil, el repaso sigue desde ahí
  const p = t.puntos[i], corre = REL.a.dep === 'correr';
  const sig = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${nf(Math.abs(v), 1)}`;
  const c = [['', 'Km', nf(p[2], 1), ''], ['', 'Altitud', p[3] != null ? nf(p[3], 0) : '—', 'm'],
    t.lad ? ['lad', 'Inclinación', t.lad[i] != null ? `${nf(t.lad[i], 0)}°` : '—', ''] : ['pend', 'Pendiente', p[4] != null ? sig(p[4]) : '—', '%'],
    ['vel', corre ? 'Ritmo' : 'Velocidad', p[5] != null ? (corre ? ritmoC(p[5]) : nf(p[5], 1)) : '—', corre ? 'min/km' : 'km/h'], ['fc', 'Pulso', p[6] != null ? p[6] : '—', 'ppm']]
    .filter(x => !x[0] || x[0] === 'lad' || (x[0] === 'pend' ? t.tiene.alt : t.tiene[x[0]]));
  $('#rel-cifras').innerHTML = c.map(([k, l, v, u]) => `<div class="field${k && k === REL.modo ? ' on' : ''}"><span class="l">${l}</span><span class="v">${v}${u ? ` <small>${u}</small>` : ''}</span></div>`).join('');
  const x = p[2] / (t.puntos[t.puntos.length - 1][2] || 1) * 1000, cur = $('#rel-cursor'); cur.setAttribute('x1', x); cur.setAttribute('x2', x);
  $('#rel-rango').setAttribute('aria-valuetext', c.map(([, l, v, u]) => `${l} ${v}${u ? ' ' + u : ''}`).join(', '));
  if (REL.punto && !enMarcha) { REL.punto.setLngLat([p[0], p[1]]); const m = REL.map; if (m && !m.getBounds().contains([p[0], p[1]])) m.easeTo({ center: [p[0], p[1]], duration: reduced ? 0 : 400 }); }
}

/* ===== Repasar la ruta: el punto recorre el trazado y la cámara lo sigue mirando hacia donde vas =====
   La ruta entera dura entre 45 s y 2 min y medio según los km (a 1×). Con "reducir movimiento", la cámara no se mueve: solo avanza el punto. */
const REL_VELS = [1, 2, 4, .5]; // 1× al empezar; el botón da la vuelta: 2×, 4×, 0,5× (para mirar despacio un tramo técnico)
const relDura = t => Math.max(45, Math.min(150, (t.puntos[t.puntos.length - 1][2] || 1) * 1.2));
/* Posición a una fracción f (0 a 1) de la distancia: entre dos puntos del trazado. */
function relEn(t, f) {
  const F = t.frac; let a = 0, b = F.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (F[m] <= f) a = m; else b = m; }
  const k = F[b] > F[a] ? Math.max(0, Math.min(1, (f - F[a]) / (F[b] - F[a]))) : 0, p = t.puntos[a], q = t.puntos[b];
  return { lon: p[0] + (q[0] - p[0]) * k, lat: p[1] + (q[1] - p[1]) * k, i: k < .5 ? a : b };
}
const relRumbo = (p, q) => (Math.atan2((q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180), q.lat - p.lat) * 180 / Math.PI + 360) % 360;
/* Hacia dónde mirar: unos 400 m más adelante, para que una curva cerrada no dé un latigazo. */
function relMira(t, f) { const kmT = t.puntos[t.puntos.length - 1][2] || 1, g = Math.min(1, f + .4 / kmT); return g > f ? relRumbo(relEn(t, f), relEn(t, g)) : REL.rumbo; }
function relBotones() {
  const el = $('#rel-play'); if (!el) return;
  if (REL.tramo) { el.innerHTML = '<button class="rel-vel" type="button" data-a="rel-tramo-fin">Quitar el tramo</button>'; return; }
  // En el resumen del editor la acción principal es guardar (arriba): repasar pasa a secundaria.
  el.innerHTML = `<button class="btn ${REL.a.editor ? 'tonal' : 'fill'}" type="button" data-a="rel-play">${ic(REL.play ? 'pausa' : 'play', 18)} ${REL.play ? 'Pausar' : REL.f > 0 && REL.f < 1 ? 'Seguir' : 'Repasar la ruta'}</button>
    ${REL.play ? `<button class="rel-vel" type="button" data-a="rel-vel" aria-label="Velocidad del repaso: ${nf(REL.vel, 1)}×. Cambiar">${nf(REL.vel, 1)}×</button>` : '<button class="rel-vel" type="button" data-a="rel-tramo">Medir un tramo</button>'}`;
}
function relPaso(ts) {
  const t = REL.t, map = REL.map; if (!REL.play || !t || !map) return;
  // Si el móvil va justo de imágenes por segundo, el repaso no se ralentiza: avanza lo que toca (hasta un cuarto de segundo por imagen).
  const dt = REL.ts ? Math.min(.25, (ts - REL.ts) / 1000) : 0; REL.ts = ts;
  REL.f = Math.min(1, REL.f + dt * REL.vel / relDura(t));
  const pos = relEn(t, REL.f); REL.punto.setLngLat([pos.lon, pos.lat]);
  if (pos.i !== REL.i) { relIr(pos.i, true); const r = $('#rel-rango'); if (r) r.value = pos.i; }
  if (!reduced) {
    const giro = (a, b) => (b - a + 540) % 360 - 180, e = REL.entra;
    REL.rumbo += giro(REL.rumbo, relMira(t, REL.f)) * Math.min(1, dt * 1.5);
    if (e) {
      // El primer segundo: la cámara baja hasta el punto mientras este ya se mueve (antes se esperaba a que acabara de colocarse).
      e.s += dt; const k = Math.min(1, e.s / 1), u = 1 - (1 - k) ** 3;
      map.jumpTo({ center: [e.c[0] + (pos.lon - e.c[0]) * u, e.c[1] + (pos.lat - e.c[1]) * u], zoom: e.z0 + (e.z1 - e.z0) * u, pitch: e.p0 + (62 - e.p0) * u, bearing: e.b0 + giro(e.b0, REL.rumbo) * u, padding: { top: 140 * u, bottom: 0, left: 0, right: 0 } });
      if (k >= 1) REL.entra = null;
    } else {
      const o = { center: [pos.lon, pos.lat], bearing: REL.rumbo };
      // Acercar y alejar con los botones durante el repaso: el zoom va hacia su objetivo sin soltar al punto.
      if (REL.zoomObj != null) { const z = map.getZoom(), n = z + (REL.zoomObj - z) * Math.min(1, dt * 8); if (Math.abs(REL.zoomObj - n) < .01) { o.zoom = REL.zoomObj; REL.zoomObj = null; } else o.zoom = n; }
      map.jumpTo(o);
    }
  }
  if (REL.f >= 1) { relPausar(); return; }
  REL.raf = requestAnimationFrame(relPaso);
}
function relReproducir() {
  const t = REL.t, map = REL.map; if (!t || !map) return;
  if (REL.f >= 1) REL.f = 0;
  REL.play = true; REL.ts = 0; REL.zoomObj = null; relBotones();
  if (!reduced) { map.stop(); REL.rumbo = relMira(t, REL.f); const c = map.getCenter(); REL.entra = { s: 0, c: [c.lng, c.lat], z0: map.getZoom(), z1: Math.max(map.getZoom(), 13), p0: map.getPitch(), b0: map.getBearing() }; }
  cancelAnimationFrame(REL.raf); REL.raf = requestAnimationFrame(relPaso);
}
function relPausar() { REL.play = false; REL.entra = null; REL.zoomObj = null; cancelAnimationFrame(REL.raf); relBotones(); }

/* ===== Tipo de mapa: el de siempre, foto aérea o topográfico. Se recuerda (S.relMapa). =====
   La foto y el topográfico solo se piden cuando se eligen. Con el topográfico se quitan los nombres del mapa base: ya trae los suyos. */
const REL_MAPAS = [['mapa', 'Mapa'], ['sat', 'Satélite'], ['topo', 'Topo']];
function relMapa() {
  // Sin haber elegido nunca, la foto aérea: es la que deja leer la montaña.
  const map = REL.map, k = REL_MAPAS.some(m => m[0] === S.relMapa) ? S.relMapa : 'sat'; if (!map || !map.getLayer('sat')) return;
  map.setLayoutProperty('sat', 'visibility', k === 'sat' ? 'visible' : 'none'); map.setLayoutProperty('topo', 'visibility', k === 'topo' ? 'visible' : 'none');
  map.setLayoutProperty('sombras-sat', 'visibility', k === 'sat' ? 'visible' : 'none');
  // Los edificios en 3D del mapa base son bloques blancos: sobre la foto o el topográfico estorban.
  map.getStyle().layers.filter(l => l.type === 'fill-extrusion').forEach(l => map.setLayoutProperty(l.id, 'visibility', k === 'mapa' ? 'visible' : 'none'));
  // Sobre la foto, solo los nombres de pueblos, agua y cumbres, en blanco: carreteras, escudos y comercios la tapan. El topográfico trae los suyos.
  (REL.rotulos || []).forEach(({ id, lugar, color, halo }) => {
    map.setLayoutProperty(id, 'visibility', k === 'topo' || (k === 'sat' && !lugar) ? 'none' : 'visible');
    map.setPaintProperty(id, 'text-color', k === 'sat' ? '#ffffff' : color); map.setPaintProperty(id, 'text-halo-color', k === 'sat' ? 'rgba(0,0,0,.75)' : halo);
  });
  const el = $('#rel-tipo'); el.hidden = false;
  el.innerHTML = REL_MAPAS.map(([v, l]) => `<button type="button" data-a="rel-mapa" data-v="${v}" aria-pressed="${k === v}">${l}</button>`).join('');
}

/* ===== Medir un tramo: dos asas sobre el perfil y las medias de lo que queda entre ellas =====
   Las medias salen de restar los acumulados que manda el conector (tiempo, desnivel, latidos y julios): aquí no se recalcula nada.
   Se elige en el perfil y no tocando el mapa: en el mapa el dedo ya mueve y gira, y en una ida y vuelta no se sabría qué pasada es. */
const relReloj = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`; };
function relKmIdx(t, km) { const P = t.puntos; let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m][2] <= km) a = m; else b = m; } return km - P[a][2] < P[b][2] - km ? a : b; }
function relTramoDatos(t, i0, i1) {
  const a = t.puntos[i0], b = t.puntos[i1], km = b[2] - a[2], s = t.tiene.t && a[7] != null && b[7] != null ? b[7] - a[7] : null, corre = REL.a.dep === 'correr';
  const asc = a[8] != null && b[8] != null ? b[8] - a[8] : null, des = a[9] != null && b[9] != null ? b[9] - a[9] : null;
  const pend = a[3] != null && b[3] != null && km > .05 ? (b[3] - a[3]) / (km * 10) : null, v = s > 0 ? km / (s / 3600) : null;
  const sig = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${nf(Math.abs(x), 1)}`;
  return [['Distancia', nf(km, km < 10 ? 2 : 1), 'km'], s != null ? ['Tiempo', relReloj(s), ''] : null,
    v ? [corre ? 'Ritmo medio' : 'Velocidad media', corre ? ritmoC(v) : nf(v, 1), corre ? 'min/km' : 'km/h'] : null,
    asc != null ? ['Subida', nf(asc, 0), 'm'] : null, des != null && des >= 1 ? ['Bajada', nf(des, 0), 'm'] : null, pend != null ? ['Pendiente media', sig(pend), '%'] : null,
    t.tiene.fc && s > 0 && a[10] != null ? ['Pulso medio', nf((b[10] - a[10]) / s, 0), 'ppm'] : null, t.tiene.w && s > 0 && a[11] != null ? ['Potencia media', nf((b[11] - a[11]) / s, 0), 'W'] : null,
    s > 0 && asc != null && pend >= 3 ? ['Velocidad de subida', nf(asc / s * 3600, 0), 'm/h'] : null,
    t.lad ? ((m) => m != null ? ['Inclinación máx.', `${nf(m, 0)}°`, ''] : null)(ladMaxTramo(t, i0, i1)) : null].filter(Boolean);
}
/* Coloca las asas y la banda, escribe las cifras y marca el tramo en el mapa. */
function relTramoPintar() {
  const t = REL.t, map = REL.map; if (!t || !REL.tramo || !$('#rel-banda')) return;
  const [i0, i1] = REL.tramo, P = t.puntos, kmT = P[P.length - 1][2] || 1, x = i => P[i][2] / kmT * 100;
  $('#rel-banda').style.cssText = `left:${x(i0)}%;width:${x(i1) - x(i0)}%`; $('#rel-asa0').style.left = `${x(i0)}%`; $('#rel-asa1').style.left = `${x(i1)}%`;
  const d = relTramoDatos(t, i0, i1), voz = d.map(([l, v, u]) => `${l} ${v}${u ? ' ' + u : ''}`).join(', ');
  $('#rel-tramo').innerHTML = `<h3 class="rel-tramo-h">Del km ${nf(P[i0][2], 1)} al ${nf(P[i1][2], 1)}</h3>
    <div class="fields">${d.map(([l, v, u]) => `<div class="field"><span class="l">${l}</span><span class="v">${v}${u ? ` <small>${u}</small>` : ''}</span></div>`).join('')}</div>`;
  [['#rel-t0', i0, 'Inicio'], ['#rel-t1', i1, 'Final']].forEach(([id, i, n]) => { const r = $(id); r.value = i; r.setAttribute('aria-valuetext', `${n} en el km ${nf(P[i][2], 1)}. ${voz}`); });
  if (map && map.getSource('tramo')) {
    map.getSource('tramo').setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: P.slice(i0, i1 + 1).map(p => [p[0], p[1]]) } });
    if (!REL.ext) REL.ext = ['Inicio del tramo', 'Final del tramo'].map(txt => { const e = document.createElement('div'); e.className = 'rel-ext'; e.setAttribute('role', 'img'); e.setAttribute('aria-label', txt); return new maplibregl.Marker({ element: e }).setLngLat([P[0][0], P[0][1]]).addTo(map); });
    REL.ext[0].setLngLat([P[i0][0], P[i0][1]]); REL.ext[1].setLngLat([P[i1][0], P[i1][1]]);
  }
}
function relTramoEncuadrar() {
  const t = REL.t, map = REL.map; if (!map || !REL.tramo) return; const P = t.puntos.slice(REL.tramo[0], REL.tramo[1] + 1), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { top: 70, bottom: 80, left: 40, right: 64 }, maxZoom: 15, duration: reduced ? 0 : 600 });
}
function relTramoQuitar() {
  REL.tramo = null; if (REL.ext) { REL.ext.forEach(m => m.remove()); REL.ext = null; }
  if (REL.map && REL.map.getSource('tramo')) REL.map.getSource('tramo').setData({ type: 'FeatureCollection', features: [] });
}
/* El dedo sobre el perfil: cerca de un asa, la mueve; lejos, empieza un tramo nuevo desde ahí. */
function relTramoDedo(perfil) {
  let cual = null;
  const idx = e => { const r = perfil.getBoundingClientRect(), t = REL.t; return relKmIdx(t, Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (t.puntos[t.puntos.length - 1][2] || 1)); };
  const px = i => { const r = perfil.getBoundingClientRect(), P = REL.t.puntos; return r.left + P[i][2] / (P[P.length - 1][2] || 1) * r.width; };
  perfil.addEventListener('pointerdown', e => {
    perfil.setPointerCapture(e.pointerId); const [i0, i1] = REL.tramo, d0 = Math.abs(e.clientX - px(i0)), d1 = Math.abs(e.clientX - px(i1));
    if (Math.min(d0, d1) <= 24) cual = d0 <= d1 ? 0 : 1; else { const i = idx(e); REL.tramo = [i, i]; cual = 1; }
    relTramoPintar();
  });
  perfil.addEventListener('pointermove', e => {
    if (cual == null) return; const i = idx(e), otro = REL.tramo[1 - cual];
    if (cual === 0 && i > otro) { REL.tramo = [otro, i]; cual = 1; } else if (cual === 1 && i < otro) { REL.tramo = [i, otro]; cual = 0; } else REL.tramo[cual] = i;
    relTramoPintar();
  });
  const fin = () => { if (cual == null) return; cual = null; const n = REL.t.puntos.length - 1; if (REL.tramo[0] === REL.tramo[1]) REL.tramo = [Math.max(0, REL.tramo[0] - 1), Math.min(n, REL.tramo[1] + 1)]; relTramoPintar(); relTramoEncuadrar(); };
  perfil.addEventListener('pointerup', fin); perfil.addEventListener('pointercancel', fin);
  // Con teclado: dos controles (inicio y final), con las flechas.
  [['#rel-t0', 0], ['#rel-t1', 1]].forEach(([id, k]) => $(id).addEventListener('input', e => { const v = +e.target.value, n = REL.t.puntos.length - 1;
    REL.tramo[k] = k === 0 ? Math.min(v, REL.tramo[1] - 1) : Math.max(v, REL.tramo[0] + 1); REL.tramo[k] = Math.max(0, Math.min(n, REL.tramo[k])); relTramoPintar(); }));
  [['#rel-t0'], ['#rel-t1']].forEach(([id]) => $(id).addEventListener('change', relTramoEncuadrar));
}

Object.assign(ACTIONS, {
  'rel-laderas': () => { S.relLaderas = S.relLaderas === false; save(); relLaderas(); const b = $('#rel-lad .lad-btn'); if (b) b.focus(); },
  'rel-ir': el => { const i = +el.dataset.v, t = REL.t, m = REL.map; if (!t) return; if (REL.play) relPausar(); relIr(i); const r = $('#rel-rango'); if (r) r.value = i;
    const p = t.puntos[i]; if (m) m.easeTo({ center: [p[0], p[1]], zoom: Math.max(m.getZoom(), 15), duration: reduced ? 0 : 600 }); },
  'rel-mapa': el => { S.relMapa = el.dataset.v; save(); relMapa(); const b = $(`#rel-tipo [data-v="${S.relMapa}"]`); if (b) b.focus(); },
  'rel-tramo': () => { const t = REL.t; if (!t) return; if (REL.play) relPausar(); const n = t.puntos.length - 1, i0 = REL.i < n - 1 ? REL.i : 0;
    REL.tramo = [i0, Math.min(n, i0 + Math.max(2, Math.round(n / 5)))]; relPintar(); relBotones(); relTramoEncuadrar(); const r = $('#rel-t0'); if (r) r.focus({ preventScroll: true }); },
  'rel-tramo-fin': () => { relTramoQuitar(); relPintar(); relBotones(); const b = $('#rel-play [data-a="rel-tramo"]'); if (b) b.focus(); },
  'rel-play': () => { if (REL.play) relPausar(); else relReproducir(); const b = $('#rel-play .btn'); if (b) b.focus(); },
  'rel-vel': () => { REL.vel = REL_VELS[(REL_VELS.indexOf(REL.vel) + 1) % REL_VELS.length]; relBotones(); const b = $('#rel-play .rel-vel'); if (b) b.focus(); },
  'rel-abrir': el => abrirRelieve(el.dataset.v),
  'rel-ruta': el => abrirRelieve(null, { id: `ruta:${el.dataset.v}`, ruta: el.dataset.v, lugar: el.dataset.n || 'Ruta', dep: el.dataset.dep || 'bici' }), 'rel-cerrar': () => cerrarRelieve(),
  'rel-modo': el => { REL.modo = REL.quiere = el.dataset.v; relPintar(); const b = $(`#rel-seg [data-v="${REL.modo}"]`); if (b) b.focus(); },
  'rel-zoom': el => { const m = REL.map, v = +el.dataset.v; if (!m) return;
    if (REL.play && !reduced) { if (REL.entra) REL.entra.z1 = Math.min(m.getMaxZoom(), REL.entra.z1 + v); else REL.zoomObj = Math.max(m.getMinZoom(), Math.min(m.getMaxZoom(), (REL.zoomObj ?? m.getZoom()) + v)); return; }
    m.easeTo({ zoom: m.getZoom() + v, duration: reduced ? 0 : 300 }); },
  'rel-entero': () => { if (REL.play) relPausar(); if (REL.tramo) { relTramoEncuadrar(); return; } if (REL.map) REL.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); if (REL.map) REL.map.fitBounds(REL.caja, { padding: 48, pitch: 55, bearing: 0, duration: reduced ? 0 : 600 }); },
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#relieve')) { e.stopPropagation(); cerrarRelieve(); } }, true);
