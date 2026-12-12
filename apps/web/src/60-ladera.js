/* ===== INCLINACIÓN DE LA LADERA: lo empinada que es la montaña, en grados, para la nieve (skimo y esquí) =====
   No es la pendiente del recorrido (en una bajada en zetas o una subida con vueltas maría, el recorrido va mucho más tendido
   que la ladera): es la de la ladera donde estás, que es lo que decide si una bajada te queda grande.
   Sale del mismo relieve que dibuja el mapa (Mapterhorn, teselas "terrarium" de 512 px): la altitud de cada píxel y la de sus
   vecinos a unos 13 m, con el método de Horn, el habitual en los mapas de inclinación. Es una estimación: el relieve tiene
   la nieve que había cuando se midió (nada) y el GPS se desvía unos metros; por eso la máxima que se da es la que dura 30 m.
   Lo calcula la web porque son datos del mapa, no del método, y el conector no puede leer estas imágenes. Claude no lo ve. */

const LAD_DEM = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
// Cortes habituales en los mapas de inclinación para nieve (desde 30° empiezan los aludes de placa). Cada uno, con su token.
const LAD_BANDAS = [[0, '--ladera-0', 'Menos de 30°', '<30°'], [30, '--ladera-30', '30–35°', '30°'], [35, '--ladera-35', '35–40°', '35°'], [40, '--ladera-40', '40–45°', '40°'], [45, '--ladera-45', 'Más de 45°', '45°+']];
const LAD_PASO_M = 13, LAD_SOSTENIDA_M = 30, LAD_Z = 13;
const ladNieve = dep => dep === 'skimo' || dep === 'esqui';
const ladBanda = g => { let k = 0; while (k < LAD_BANDAS.length - 1 && g >= LAD_BANDAS[k + 1][0]) k++; return k; };
// Metros por píxel de una tesela de 512 px en la zoom z y la latitud lat.
const ladMpp = (z, lat) => 78271.517 * Math.cos(lat * Math.PI / 180) / 2 ** z;

/* Una tesela del relieve, como altitudes (512 × 512). Las del recorrido se guardan en memoria mientras dura la visita. */
const LAD_TESELAS = new Map();
async function ladDecodificar(url, senal) {
  const r = await fetch(url, { signal: senal }); if (!r.ok) throw new Error('relieve');
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), n = bmp.width; // sin tocar los colores: son altitudes
  const cv = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
  const px = cx.getImageData(0, 0, n, n).data, alt = new Float32Array(n * n);
  for (let i = 0, j = 0; i < alt.length; i++, j += 4) alt[i] = px[j] * 256 + px[j + 1] + px[j + 2] / 256 - 32768;
  return { n, alt };
}
function ladTesela(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (!LAD_TESELAS.has(k)) {
    LAD_TESELAS.set(k, ladDecodificar(LAD_DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y)).catch(() => null));
    if (LAD_TESELAS.size > 40) LAD_TESELAS.delete(LAD_TESELAS.keys().next().value);
  }
  return LAD_TESELAS.get(k);
}
/* Píxel global (en la zoom z, teselas de 512) de una posición. */
function ladPixel(lon, lat, z) {
  const n = 512 * 2 ** z, s = Math.sin(lat * Math.PI / 180);
  return [(lon + 180) / 360 * n, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
}
/* Inclinación en grados a partir de las 8 altitudes de alrededor (Horn), separadas d metros. */
function ladHorn(a, b, c, d_, f, g, h, i, d) {
  const dx = ((c + 2 * f + i) - (a + 2 * d_ + g)) / (8 * d), dy = ((g + 2 * h + i) - (a + 2 * b + c)) / (8 * d);
  return Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI;
}

/* La inclinación de la ladera en cada punto de un trazado (t.lad, en grados) y su resumen (t.ladRes).
   Devuelve false si el relieve no ha llegado: entonces se sigue con la pendiente del recorrido. */
async function ladTraza(t) {
  if (t.lad) return true;
  const P = t.puntos, z = LAD_Z; if (!P || P.length < 2) return false;
  const px = P.map(p => ladPixel(p[0], p[1], z)), xs = px.map(q => q[0]), ys = px.map(q => q[1]);
  const x0 = Math.floor(Math.min(...xs) / 512 - .02), x1 = Math.floor(Math.max(...xs) / 512 + .02), y0 = Math.floor(Math.min(...ys) / 512 - .02), y1 = Math.floor(Math.max(...ys) / 512 + .02);
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > 36) return false; // un recorrido de más de unos 20 km de lado no es un día de nieve: no se descargan cientos de teselas
  const tes = new Map();
  await Promise.all([...Array(x1 - x0 + 1)].flatMap((_, i) => [...Array(y1 - y0 + 1)].map((__, j) => ladTesela(z, x0 + i, y0 + j).then(v => tes.set(`${x0 + i}/${y0 + j}`, v)))));
  const altEn = (gx, gy) => { const tx = Math.floor(gx / 512), ty = Math.floor(gy / 512), v = tes.get(`${tx}/${ty}`); if (!v) return null;
    const ix = Math.max(0, Math.min(511, Math.round(gx - tx * 512))), iy = Math.max(0, Math.min(511, Math.round(gy - ty * 512))); return v.alt[iy * 512 + ix]; };
  const lad = px.map(([gx, gy], k) => {
    const mpp = ladMpp(z, P[k][1]), s = Math.max(1, Math.round(LAD_PASO_M / mpp)), v = [];
    for (const dy of [-s, 0, s]) for (const dx of [-s, 0, s]) v.push(altEn(gx + dx, gy + dy));
    return v.some(x => x == null) ? null : Math.round(ladHorn(v[0], v[1], v[2], v[3], v[5], v[6], v[7], v[8], s * mpp) * 10) / 10;
  });
  if (!lad.some(x => x != null)) return false;
  t.lad = lad; t.ladRes = ladResumen(t); return true;
}

/* Lo que sale del día: lo más empinado que bajaste y que subiste (lo que dura al menos 30 m) y los metros de bajada por inclinación.
   Subir o bajar lo dice la altitud del recorrido; en un remonte no se sube por la ladera, así que lo que sube a más de 1.500 m/h no cuenta. */
function ladResumen(t) {
  const P = t.puntos, L = t.lad, n = P.length, alt = i => P[i][3];
  const sentido = i => { // −1 bajando, 1 subiendo, 0 llano o sin datos (en los 60 m de alrededor)
    let a = i, b = i; while (a > 0 && P[i][2] - P[a][2] < .03) a--; while (b < n - 1 && P[b][2] - P[i][2] < .03) b++;
    if (alt(a) == null || alt(b) == null) return 0; const dz = alt(b) - alt(a);
    if (dz > 4 && P[a][7] != null && P[b][7] != null && P[b][7] > P[a][7] && dz / (P[b][7] - P[a][7]) * 3600 > 1500) return 0;
    return dz < -4 ? -1 : dz > 4 ? 1 : 0; };
  const sen = P.map((_, i) => sentido(i)), bajada = LAD_BANDAS.map(() => 0);
  for (let i = 1; i < n; i++) { const dz = alt(i) != null && alt(i - 1) != null ? alt(i - 1) - alt(i) : 0; if (dz > 0 && L[i] != null) bajada[ladBanda(L[i])] += dz; }
  // La máxima sostenida: en cada tramo de 30 m que va en el mismo sentido, la inclinación más baja; y de todos, el que más.
  const mejor = { '-1': null, 1: null };
  for (let i = 0, j = 0; i < n; i++) {
    while (j < n - 1 && P[j][2] - P[i][2] < LAD_SOSTENIDA_M / 1000) j++;
    if (P[j][2] - P[i][2] < LAD_SOSTENIDA_M / 1000) break;
    const s = sen[i]; if (!s) continue; let min = Infinity;
    for (let k = i; k <= j; k++) { if (sen[k] !== s || L[k] == null) { min = -1; break; } min = Math.min(min, L[k]); }
    if (min < 0) continue; const m = mejor[s];
    if (!m || min > m.g) { let pico = i; for (let k = i; k <= j; k++) if (L[k] > L[pico]) pico = k; mejor[s] = { g: min, i: pico }; }
  }
  return { bajando: mejor['-1'], subiendo: mejor[1], bajada: bajada.map(Math.round), sen };
}
/* La inclinación sostenida más alta entre dos puntos (para "Medir un tramo"). */
function ladMaxTramo(t, i0, i1) {
  const P = t.puntos, L = t.lad; let m = null;
  for (let i = i0, j = i0; i <= i1; i++) {
    while (j < i1 && P[j][2] - P[i][2] < LAD_SOSTENIDA_M / 1000) j++;
    if (P[j][2] - P[i][2] < LAD_SOSTENIDA_M / 1000) break;
    let min = Infinity; for (let k = i; k <= j; k++) min = Math.min(min, L[k] == null ? -1 : L[k]);
    if (min >= 0 && (m == null || min > m)) m = min;
  }
  return m;
}

/* ===== La capa del mapa: las laderas de 30° o más, pintadas por inclinación =====
   Cada tesela se calcula en el navegador a partir de la del relieve; no se pide nada nuevo a nadie. */
let ladProtocolo = false;
function ladCapa(map, antesDe) {
  if (!ladProtocolo) {
    ladProtocolo = true;
    maplibregl.addProtocol('ladera', async (params, ctl) => {
      const [z, x, y] = params.url.replace('ladera://', '').split('/').map(Number);
      const v = await ladDecodificar(LAD_DEM.replace('{z}', z).replace('{x}', x).replace('{y}', y), ctl && ctl.signal);
      const n = v.n, A = v.alt, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + .5) / 2 ** z))) * 180 / Math.PI;
      const mpp = ladMpp(z, lat) * 512 / n, s = Math.max(1, Math.round(LAD_PASO_M / mpp)), d = s * mpp;
      const cols = LAD_BANDAS.map(b => relRgb(b[1])), out = new ImageData(n, n), o = out.data, at = (i, j) => A[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const g = ladHorn(at(i - s, j - s), at(i, j - s), at(i + s, j - s), at(i - s, j), at(i + s, j), at(i - s, j + s), at(i, j + s), at(i + s, j + s), d);
        const k = ladBanda(g); if (!k) continue; const c = cols[k], p = (j * n + i) * 4;
        o[p] = c[0]; o[p + 1] = c[1]; o[p + 2] = c[2]; o[p + 3] = 150;
      }
      const cv = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
      cv.getContext('2d').putImageData(out, 0, 0);
      const blob = cv.convertToBlob ? await cv.convertToBlob({ type: 'image/png' }) : await new Promise(ok => cv.toBlob(ok, 'image/png'));
      return { data: await blob.arrayBuffer() };
    });
  }
  // De lejos, un píxel abarca tanto terreno que la ladera sale más tendida de lo que es: la capa empieza a la zoom 12.
  if (!map.getSource('laderas')) map.addSource('laderas', { type: 'raster', tiles: ['ladera://{z}/{x}/{y}'], tileSize: 512, minzoom: 11, maxzoom: 14, attribution: 'Inclinación calculada con © Mapterhorn' });
  if (!map.getLayer('laderas')) map.addLayer({ id: 'laderas', type: 'raster', source: 'laderas', minzoom: 12, paint: { 'raster-opacity': .7, 'raster-resampling': 'nearest' } }, antesDe);
}
/* La leyenda que va sobre el mapa cuando la capa está puesta (solo los colores que pinta: de 30° arriba). */
function ladLeyendaMapa(extra = '') {
  return `<div class="lad-ley" role="img" aria-label="Laderas pintadas por inclinación: amarillo de 30 a 35 grados, naranja de 35 a 40, rojo de 40 a 45 y morado de más de 45">${LAD_BANDAS.slice(1).map(b => `<span><i style="background:var(${b[1]})"></i>${b[3]}</span>`).join('')}${extra}</div>`;
}
