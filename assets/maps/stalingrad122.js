/* ===========================================================================
 * STALINGRAD, SEPTEMBER-NOVEMBER 1942 (round 122), to scale: 320 cells of 6 m,
 * turned 46 degrees so that the Volga runs along the bottom. The centre: the
 * railway and the central station at the top, the Red Square and the Univermag
 * on the left, the 9th of January Square with Pavlov's House and the mill on
 * the right, the bluff, the strand and the central landing below.
 * Streets, houses and heights are data built by tools/citymap122/stalingrad
 * (stalingrad122.data.js) from the German Army's plan of October 1942; this
 * file is the battles and the look of a burnt Soviet city: houses standing free
 * in open yards, and whole streets of timber houses gone down to the chimneys.
 * Sources and the research: .claude/wip122/stalingrad/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 320, X0 = -800, Y1 = 900, F = function (c) { return c / N; };          // a cell of the plan as a fraction of the field
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: (x0 - X0) / 6 / N, z0: (Y1 - y1) / 6 / N, x1: (x1 - X0) / 6 / N, z1: (Y1 - y0) / 6 / N }; if (prep) o.prep = true; return o; }
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  var BLOCK = 0, STREET = 1, SQUARE = 2, PARK = 3, WATER = 4, RAIL = 5, YARD = 7, LANDMARK = 8, PUBLIC = 9, CHIMNEY = 5;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan, with its true heights: the ground climbs ninety metres from the river to the slope behind the railway, more than
   *  the pipeline's one byte a cell holds, so the high bytes come run-length packed (`h`) and the low ones beside them (`h2`) */
  function open() {
    var C = CM.open('stalingrad'); if (!C || C.h16) return C;
    var a = atob(C.D.h), b = atob(C.D.h2), hi = new Uint8Array(N * N), k = 0, i; for (i = 0; i < a.length; i += 2) { hi.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); }
    for (i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | b.charCodeAt(i)) / 1000 - 20;
    // where each burnt timber house stood
    C.plot = new Uint8Array(N * N); C.houses.forEach(function (h) { if (h.st === CHIMNEY) for (var z = h.z; z < h.z + h.d; z++) for (var x = h.x; x < h.x + h.w; x++) C.plot[z * N + x] = 1; });
    C.h16 = true; return C;
  }

  // ---- the ground: cobbled main streets, dirt lanes, ash where the timber quarters burnt, a dry autumn ---------------------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, x, z, i, g, n, u, w;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)), k; i = cz * N + cx; g = z * G + x; k = K[i]; T.h[g] = C.h[i];
      if (cx !== x - off || cz !== z - off) { T.type[g] = k === WATER ? Y.water : Y.dirttrack; continue; }
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); w = clump(x, z, 2.4, 3);
      if (k === WATER) T.type[g] = Y.water;
      else if (k === STREET) T.type[g] = C.main[i] ? (u < 0.05 && CM._edge(K, N, cx, cz) ? Y.cityrubble : cz < 78 ? Y.dirttrack : n < 0.80 ? Y.cobble : Y.gravel) : (u < 0.05 ? Y.cityrubble : n < 0.72 ? Y.dirttrack : Y.gravel);
      else if (k === SQUARE) T.type[g] = cx > 240 ? (n < 0.40 ? Y.dirttrack : n < 0.62 ? Y.gravel : n < 0.74 ? Y.mud : u < 0.12 ? Y.cityrubble : u < 0.5 ? Y.heath : Y.dirttrack) : (u < 0.05 ? Y.cityrubble : Y.cobble);
      else if (k === PARK) T.type[g] = n < 0.50 ? Y.heath : n < 0.70 ? Y.mud : Y.dirttrack;
      else if (k === RAIL) T.type[g] = n < 0.72 ? Y.gravel : Y.ash;
      else if (k === LANDMARK || k === PUBLIC) T.type[g] = Y.cityrubble;
      else if (C.plot[i]) T.type[g] = u < 0.62 ? Y.ash : u < 0.88 ? Y.cityrubble : Y.rubble;
      else T.type[g] = n < 0.26 ? Y.ash : n < 0.40 ? (u < 0.5 ? Y.cityrubble : Y.gravel) : n < 0.66 ? Y.dirttrack : n < 0.76 ? Y.mud : u < 0.62 ? Y.heath : u < 0.86 ? Y.dirttrack : Y.gravel;
      if (k === YARD && !CM._beside(K, N, cx, cz)) T.h[g] += (u * 0.05 + Math.max(0, w - 0.55) * 0.34);
    }
    C.areas.forEach(function (a) {
      if (!a.surf) return;
      for (var q = 0; q < N * N; q++) {
        if (!a.m[q] || (K[q] !== YARD && K[q] !== PARK)) continue;
        var ax = q % N, az = (q / N) | 0, gi = (az + off) * G + ax + off, v = clump(ax, az, 5, 5), e = hsh(ax, az, 6);
        T.type[gi] = a.surf === 'bluff' ? (v < 0.42 ? Y.dirttrack : v < 0.60 ? Y.heath : v < 0.74 ? Y.mud : v < 0.92 ? Y.gravel : Y.ash) : a.surf === 'shore' ? (v < 0.50 ? Y.sand : v < 0.74 ? Y.gravel : v < 0.90 ? Y.dirttrack : Y.cityrubble)
          : a.surf === 'railyard' ? (v < 0.44 ? Y.gravel : v < 0.72 ? Y.ash : v < 0.88 ? Y.dirttrack : Y.cityrubble) : a.surf === 'setts' ? (v < 0.42 ? Y.cobble : v < 0.60 ? Y.cityrubble : v < 0.80 ? Y.ash : Y.dirttrack)
          : a.surf === 'park' ? (v < 0.40 ? Y.heath : v < 0.66 ? Y.mud : e < 0.15 ? Y.cityrubble : Y.dirttrack) : a.surf === 'sport' ? (v < 0.5 ? Y.heath : Y.dirttrack) : a.surf === 'ravine' ? (v < 0.5 ? Y.heath : v < 0.8 ? Y.mud : Y.gravel)
          : (v < 0.30 ? Y.cityrubble : v < 0.50 ? Y.dirttrack : v < 0.66 ? Y.gravel : v < 0.80 ? Y.mud : v < 0.90 ? Y.heath : Y.ash);
      }
    });
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }

  // ---- what stands and lies about --------------------------------------------------------------------------------------------------
  /** cells along a line of the plan (metres), every `step` cells */
  function along(pts, step, f) { var run = 0; for (var i = 1; i < pts.length; i++) { var ax = gx_(pts[i - 1][0]), az = gz_(pts[i - 1][1]), bx = gx_(pts[i][0]), bz = gz_(pts[i][1]), L = Math.hypot(bx - ax, bz - az); for (; run < L; run += step) f(Math.floor(ax + (bx - ax) * run / L), Math.floor(az + (bz - az) * run / L)); run -= L; } }
  var OCTOBER = false;                                                           // the ground of the siege: Pavlov's House dug in and wired, its twin shot down
  // the trench from Pavlov's House to the warehouse and the mill and the wire on the square (October); the line above the bluff
  var SIEGE = [[[884, -366], [896, -384], [880, -400]], [[890, -418], [906, -432]]], TRENCH = [[[700, -132], [742, -186]], [[610, -610], [760, -588]], [[250, -668], [360, -650]], [[-420, -500], [-330, -520]]];
  var WIRE = [[[812, -282], [840, -262], [900, -258], [936, -276]], [[806, -248], [880, -236], [950, -252]]];
  var DUGOUT = [[-560, -700], [-470, -716], [-300, -748], [-60, -748], [60, -744], [190, -740], [560, -704], [660, -676], [760, -662], [850, -632], [980, -606], [1060, -590]];
  function dress(c, C, off) {
    var K = C.kind, S = c.STR, M = window.Structures, x, z, i, u, main = C.main;
    var free = function (a, b) { return a > 1 && b > 1 && a < N - 2 && b < N - 2 && K[b * N + a] !== WATER && K[b * N + a] !== RAIL; };
    var put = function (a, b, t) { if (!free(a, b)) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false; for (var e = 0; S && e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return false; } c.put(a, b, t); return true; };
    (OCTOBER ? SIEGE.concat(TRENCH) : TRENCH).forEach(function (p) { along(p, 1, function (a, b) { if (free(a, b) && !(S && S.mask[(b + off) * c.G + a + off])) { c.T.type[(b + off) * c.G + a + off] = TYPE.trench; put(a, b, 'trenchseg'); } }); });
    if (OCTOBER) WIRE.forEach(function (p) { along(p, 1, function (a, b) { if (hsh(a, b, 31) < 0.84) put(a, b, 'wire'); }); });
    DUGOUT.forEach(function (p, n) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, n % 3 ? 'foxhole' : 'bunker'); put(a + 1, b, 'sandbags'); put(a - 1, b + 1, n % 2 ? 'crate' : 'ammocrates'); });
    // the landing: what came over the river last night, and what waits to go back
    [[196, 279, 'crate'], [197, 279, 'crate'], [199, 278, 'ammocrates'], [204, 277, 'ammocrates'], [205, 278, 'crate'], [211, 276, 'oildrum'], [212, 277, 'oildrum'], [213, 276, 'sandbags'], [192, 279, 'sandbags'], [193, 279, 'sandbags'], [198, 276, 'cart'], [215, 276, 'crate']].forEach(function (q) { put(q[0], q[1], q[2]); });
    // roadblocks at the mouths of the streets, a burnt tank or two where they were stopped
    [[128, 143, 'barricade'], [186, 163, 'barricade'], [187, 163, 'barricade'], [256, 176, 'barricade'], [229, 163, 'barricade'], [143, 183, 'barricade'], [144, 186, 'barricade'], [92, 208, 'barricade'], [262, 206, 'barricade'], [240, 201, 'barricade'], [152, 218, 'tankwreck'], [185, 148, 'tankwreck'], [250, 170, 'tankwreck'], [96, 148, 'tankwreck'],
     [266, 184, 'tankwreck'], [58, 142, 'wreckedcar'], [89, 105, 'wreckedcar'], [83, 108, 'cart'], [231, 214, 'wreckedcar'], [120, 122, 'wreckedcar']].forEach(function (q) { put(q[0], q[1], q[2]); });
    C.areas.forEach(function (a) { if (!a.trees) return; for (var q = 0; q < N * N; q++) if (a.m[q]) { var ax = q % N, az = (q / N) | 0;
      if (a.trees === 'rim') { if (K[q] === SQUARE && (ax + az) % 3 === 0 && (!a.m[q - 1] || !a.m[q + 1] || !a.m[q - N] || !a.m[q + N]) && hsh(ax, az, 22) < 0.5) put(ax, az, 'deadtree'); } else if (K[q] === PARK && hsh(ax, az, 22) < a.trees) put(ax, az, 'deadtree'); } });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; u = hsh(x, z, 9); var k = K[i];
      if (C.plot[i]) { if (u < 0.10) put(x, z, 'rubble'); else if (u < 0.125) put(x, z, 'fencedown'); }
      else if (k === YARD) { if (u < 0.012) put(x, z, 'rubble'); else if (u < 0.026) put(x, z, 'deadtree'); else if (u < 0.034) put(x, z, 'fencedown'); else if (u < 0.038) put(x, z, 'fence'); else if (u < 0.041) put(x, z, 'brickwall'); else if (u < 0.0425) put(x, z, 'cart'); else if (u < 0.044) put(x, z, 'barrel'); }
      else if (k === STREET && !main[i]) { if (u < 0.006) put(x, z, 'rubble'); else if (u < 0.008) put(x, z, 'cart'); }
      else if (k === STREET && CM._edge(K, N, x, z)) { if (u < 0.006) put(x, z, 'rubble'); else if (u < 0.009) put(x, z, 'wreckedcar'); }
    }
  }

  /** THE CHIMNEYS: what a street of timber houses leaves. The brick stove and its stack over each burnt plot, whitewashed below,
   *  black above; one mesh, drawing only (the plot's ash and rubble are the cover the simulation knows). */
  function chimneys(S) {
    var L = S.lod122, V = CM.live, C = V.C, off = V.off, T = S.terrain; if (!L || !L.rw || L.rw._chimneys || !window.THREE) return;
    var P = [], Q = [], R = [], I = [], n = 0, W = function (g) { return cellCenter(g + off) - TILE * 0.5; };
    function box(cx, y0, y1, cz, sx, sz, t, col, k1) {                                         // a turned box, four sides and a top; `k1`: how dark its head is
      var cs = Math.cos(t), sn = Math.sin(t), p = [[-sx, -sz], [sx, -sz], [sx, sz], [-sx, sz]].map(function (q) { return [cx + q[0] * cs + q[1] * sn, cz - q[0] * sn + q[1] * cs]; });
      for (var i = 0; i < 4; i++) { var a = p[i], b = p[(i + 1) & 3], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1, nx = ez / l * 0.5, nz = -ex / l * 0.5; P.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]); for (var j = 0; j < 4; j++) { var d = j < 2 ? 1 : k1; Q.push(nx, 0, nz); R.push(col[0] * d, col[1] * d, col[2] * d); } I.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4; }
      P.push(p[0][0], y1, p[0][1], p[1][0], y1, p[1][1], p[2][0], y1, p[2][1], p[3][0], y1, p[3][1]); for (i = 0; i < 4; i++) { Q.push(0, 0.5, 0); R.push(0.05, 0.047, 0.044); } I.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4;
    }
    C.houses.forEach(function (h) {
      if (h.st !== CHIMNEY) return; var u = hsh(h.x, h.z, 71), v = hsh(h.x, h.z, 72), w = hsh(h.x, h.z, 73), x = W(h.x + h.w * (0.34 + 0.32 * u)), z = W(h.z + h.d * (0.34 + 0.32 * v)), y = T.heightAt(x, z) - 0.03, t = (w - 0.5) * 0.5, top = 0.95 + 0.62 * u;
      var c = w < 0.45 ? [0.52, 0.49, 0.43] : w < 0.8 ? [0.33, 0.195, 0.135] : [0.23, 0.21, 0.19];                 // whitewash, bare brick, soot
      box(x, y, y + 0.36 + 0.14 * v, z, 0.24, 0.17, t, c, 0.75); box(x + 0.05, y + 0.3, y + top, z, 0.07, 0.064, t, w < 0.45 ? [0.36, 0.25, 0.19] : c, 0.42); if (v < 0.7) box(x + 0.05, y + top - 0.06, y + top, z, 0.088, 0.082, t, [0.17, 0.135, 0.11], 0.7);
    });
    if (!n) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(R, 3)); g.setIndex(I); g.computeBoundingSphere();
    var rw = L.rw, M = rw._chimneys = new THREE.Mesh(g, S.mat); M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); rw.add(M); var gone = function () { rw.geometry.removeEventListener('dispose', gone); g.dispose(); }; rw.geometry.addEventListener('dispose', gone);
  }
  // drawn with the tracks, once the ground is as it finally is, and taken down with them
  var tracks = CM.railway; CM.railway = function (S) { tracks.call(CM, S); if (CM.live && CM.live.key === 'stalingrad' && S.lod122 && S.lod122.rw && !S.lod122.rw._chimneys) { if (window.cosmeticScope) window.cosmeticScope(function () { chimneys(S); }); else chimneys(S); } };

  /** kerbs are drawn along C.main: only where the street runs with the grid, or they step like a saw */
  function straight(C) {
    var m = new Uint8Array(N * N); C.D.streets.forEach(function (s) { var p = s[3], w = s[1]; for (var i = 2; i < p.length; i += 2) { var dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.min(Math.abs(dx), Math.abs(dz)); if (L < 9 || t / L > 0.05) continue;
      for (var k = 0; k <= L * 2; k++) { var u = k / (L * 2), cx = p[i - 2] + dx * u, cz = p[i - 1] + dz * u; for (var z = Math.floor(cz - w); z <= cz + w; z++) for (var x = Math.floor(cx - w); x <= cx + w; x++) if (x >= 0 && z >= 0 && x < N && z < N && z > 78 && C.kind[z * N + x] === STREET) m[z * N + x] = 1; } } }); return m;
  }

  function lay(c) {
    var C = open(); if (!C) { console.warn('Stalingrad: no data (assets/maps/stalingrad122.data.js, built by tools/citymap122/stalingrad)'); return; }
    C.main = C.main0 || (C.main0 = C.main);
    // a landmark nobody has built stands as a plain building on its own plot
    var REG = window.Landmarks122 && window.Landmarks122.REG || {}, stand = [];
    C.D.landmarks.forEach(function (q) {
      var P = { pavlov_house: { f: 4, mat: 'stone' }, gerhardt_mill: { f: 4, mat: 'brick', state: 'roofless' }, stalingrad_station: { f: 3, mat: 'stone' }, univermag: { f: 4, mat: 'stone', L: 3 } }[q.id]; if (!P || REG[q.id]) return;
      var x0 = Math.round(q.x - q.w / 2), z0 = Math.round(q.z - q.d / 2), runs = []; for (var z = 0; z < q.d; z++) runs.push(z0 + z, x0, P.L && z >= P.L ? P.L : q.w); stand.push({ name: q.name, f: P.f, plan: 'rooms', mat: P.mat, state: P.state || 'gutted', runs: runs }); });
    var was = { ground: CM.ground, dress: CM.dress, line: CM.line, viaduct: CM.viaduct }, pub = C.D.publics; CM.ground = ground; CM.dress = dress;
    CM.line = CM.viaduct = function () { return 0; };                                // no closed street fronts: these houses stood free; and the railway lies level with the town, no viaduct
    // Zabolotny's House, the twin across the branch line, was shelled down to its lower storeys while the other was held
    C.D.publics = pub.map(function (q) { return OCTOBER && /^Zabolotny/.test(q.name) ? Object.assign({}, q, { f: 2, state: 'roofless' }) : q; }).concat(stand);
    try { CM.lay(c, 'stalingrad', { bombs: 90, trams: [[142.6, 151, 88], [201, 134.5, -10], [172, 128.5, -11], [118, 233.6, -3], [250.5, 186, 100], [91, 113, -9]] }); } finally { C.D.publics = pub; for (var k in was) CM[k] = was[k]; }
    if (window.document) C.main = straight(C);
  }

  function october(c) { OCTOBER = true; try { lay(c); } finally { OCTOBER = false; } }

  // ---- the battle ---------------------------------------------------------------------------------------------------------------------
  // Sources: en.wikipedia "Battle of Stalingrad", "Pavlov's House", "13th Guards Rifle Division"; the plans of the fighting of
  // 16-27 September and November 1942 on Wikimedia Commons. See .claude/wip122/stalingrad/NOTES.md.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Stalingrad 1942 — to scale', era: 'The Eastern Front', seed: 22942, relief: 0, fold: 0, grid: N, city122: 'stalingrad', fixedSize: true, air122: 0.42, ready: false,
    wrecks122: ['panzer3', 'stug', 't3476', 'panzer3', 'sovt60'],
    credits: '"Stalingrad-Süd 1:25,000", German Army, October 1942 (Library of Congress) · © OpenStreetMap contributors (ODbL)',
    brief: {
      op: 'STALINGRAD', date: '22 September 1942', hour: 10 * 60, clock: 40,
      place: 'Stalingrad · the centre, from the railway to the Volga',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'Eight days ago the 13th Guards came over the river under fire and went up the bank with what they could carry. The station has changed hands more times than anyone has counted. The timber quarters burnt in August; between the chimneys you can see from the railway to the water. We hold the strip along the bluff, the mill, the State Bank, and an outpost in the four-storey house on the 9th of January Square.',
      mission: 'Keep them off the landing. Everything we eat and fire comes over at that pier after dark, and the wounded go back from it. Hold the House of the Specialists and the mill, and make them pay for each house between the Red Square and the river.',
      intel: '71st Infantry Division from the station and the Red Square, 295th from the slope beyond the railway, with assault guns and tanks in twos and threes and dive bombers overhead by day. They come behind the guns, house by house, and stop when it gets dark.',
      history: 'By the end of September the Germans had the station, the Red Square and the southern landing, and had cut through to the river in places. They never took the mill. The house on the square was lost, and taken back on the night of the 27th by four men under Sergeant Pavlov, whose name it has had ever since. (Laid on the German Army’s own plan of October 1942, Library of Congress; street plan checked with © OpenStreetMap contributors.)',
    },
    hist122: {
      type: 'urban', attacker: 2, clockMin: 75, date: '22 September 1942',
      zones: {
        1: [r(-230, -745, 560, -420, true), r(560, -640, 1110, -290, true), r(330, -420, 700, -210, true)],
        2: [r(-790, 20, -120, 420), r(-120, 140, 700, 330), r(-790, -320, -640, 20), r(330, 340, 900, 520)],
      },
      forces: {
        1: { id: 'sov_storm_42', name: '13th Guards Rifle Division, 42nd Regiment', att: { sov_plt: 2, sov_max: 1, sov_82: 1, sov_ptr: 2, sov_45: 2, sov_sap: 1, sov_snip: 2 } },
        2: { id: 'ger_rifle_40', name: '71. and 295. Infanterie-Division', att: { ger_zug: 3, ger_stugs: 1, ger_pion: 2, ger_smgs: 2, ger_8cm: 1, ger_ig: 1, ger_pak38: 1, ger_flamm: 1, ger_snip: 1 } },
      },
    },
    terrain: lay,
    objectives: function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: q[0] === 'C' ? 1.4 : 1.1 }); }); },
    win: { kind: 'hold', team: 1, flags: ['Central Landing', 'The Mill'], until: 40 * 60,
      win: 'The pier is still ours. After dark the boats will come again, with bread and grenades, and go back full.',
      lose: 'They are on the bluff with machine guns, and the landing lies under them like a plate. Nothing will cross here again.' },
    deploy: function (o) {
      var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F(gx_(x))), gx(F(gz_(y))), t, l); };
      // the Guards: the mill and the house on the square, the waterworks, the brewery, the House of the Specialists, the landing
      d(880, -430, 1, ['sovofficer', 'sovsanin', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim', 'sovptrd', 'sovsniper']);
      d(868, -372, 1, ['sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim', 'sovptrd']);
      d(690, -486, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sovsapper', 'sov45mm']);
      d(520, -480, 1, ['sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sovptrd']);
      d(300, -580, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sovsapper', 'sovsanin']);
      d(90, -600, 1, ['sovofficer', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'maxim', 'sovptrd', 'sovsniper']);
      d(-120, -600, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sov45mm']);
      d(420, -700, 1, ['sovmortar', 'sovmortar', 'sovrifle', 'sovrifle']);
      // 71st Division at the station and the Red Square, 295th on the slope behind the railway
      d(-330, 280, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gerengineer']); d(-250, 250, 2, ['stug', 'stug', 'panzer3']);
      d(-480, 70, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gerflame', 'gerengineer']); d(-660, -60, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'leig18']);
      d(60, 200, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'germortar', 'germortar']); d(330, 190, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gerengineer', 'gersniper']);
      d(560, 200, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gerpak38']); d(600, 400, 2, ['gerofficer', 'gersani', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34']);
    },
  });

  // ---- the second battle on the same ground: a night of the storm groups, the house on the square --------------------------------------
  (function () {
    var base = window.CITY_MAPS122[window.CITY_MAPS122.length - 1];
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Stalingrad 1942 — the storm groups', seed: 27942,
      brief: {
        op: 'STALINGRAD', date: '27 September 1942', hour: 4 * 60 + 50, clock: 30,
        place: 'Stalingrad · the 9th of January Square',
        weather: 'overcast', player: 1, attacker: 1,
        situation: 'Night, and the guns are down. The regiment is going back for the square: four or five men to a group, submachine guns, grenades and a sharpened spade each, and a second group behind with the machine gun and the anti-tank rifle to keep what the first one takes.',
        mission: 'Take the four-storey house on the 9th of January Square and the post office beyond it before it is light. Go in by the windows and the cellar, never the door. Then put the Maxim upstairs and let them come.',
        intel: 'A few men of the 295th in each house round the square, a machine gun on the ground floor of the big one. They do not like the dark. Their guns are behind the railway and will open when the sun does.',
        history: 'Four men of the 42nd Guards Regiment under Sergeant Pavlov went into the house that night and cleared it. Reinforced to some two dozen, with a trench dug back to the mill, it was held for fifty-eight days. Its twin across the branch line, Zabolotny’s, was shelled to the ground.',
      },
      hist122: {
        type: 'counter', attacker: 1, clockMin: 45, date: '27 September 1942',
        zones: { 1: [r(560, -640, 1110, -400), r(330, -520, 620, -420)], 2: [r(380, -300, 990, 60, true), r(700, 60, 1000, 130)] },
        forces: { 1: { id: 'sov_storm_42', name: 'Storm groups of the 42nd Guards Rifle Regiment', att: { sov_82: 1, sov_sap: 2, sov_smgs: 1 } }, 2: { id: 'ger_rifle_40', name: '295. Infanterie-Division', str: 0.5, att: { ger_smgs: 1, ger_8cm: 1, ger_snip: 1 } } },
      },
      win: { kind: 'seize', team: 1, flags: ['Pavlov’s House', '9th of January Square'], before: 30 * 60,
        win: 'The house is ours, from the cellar to the roof. By daylight there is a Maxim on the third floor and wire across the square.',
        lose: 'It is light, and they are still in the house. Nothing can cross that square now.' },
      deploy: function (o) {
        var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F(gx_(x))), gx(F(gz_(y))), t, l); };
        d(880, -430, 1, ['sovofficer', 'sovsanin', 'sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovdp28', 'maxim', 'sovptrd']); d(820, -470, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovsapper', 'sovdp28']); d(700, -490, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovsapper', 'sovdp28', 'maxim']);
        d(980, -470, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovdp28', 'sovsniper']); d(600, -500, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovrifle', 'sovdp28', 'sovptrd', 'sovsapper']); d(860, -560, 1, ['sovmortar', 'sovmortar', 'sovrifle']);
        d(1040, -480, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovsapper', 'sovdp28']); d(760, -560, 1, ['sovofficer', 'sovsanin', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'maxim']);
        d(868, -294, 2, ['germp40', 'gergren', 'gergren', 'mg34']); d(828, -290, 2, ['gergren', 'gergren', 'gergren']); d(712, -230, 2, ['gerofficer', 'gersani', 'gergren', 'gergren', 'mg34']); d(900, -110, 2, ['germp40', 'gergren', 'gergren', 'mg34']);
        d(620, -130, 2, ['gergren', 'gergren', 'gergren', 'gerpak38']); d(560, 20, 2, ['germortar', 'gergren', 'gergren']);
      },
    }));
    // ---- and the third: October, the siege of the house
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Stalingrad 1942 — Pavlov’s House', seed: 41042,
      brief: {
        op: 'STALINGRAD', date: '4 October 1942', hour: 6 * 60 + 40, clock: 35,
        place: 'Stalingrad · the 9th of January Square',
        weather: 'overcast', player: 1, attacker: 2,
        situation: 'A week in the house. The walls between the flats are knocked through, there are mines and wire across the square and a trench back to the mill, and the Maxim fires from one window and is gone to another before they answer. Its twin over the branch line has been shot down to the second floor.',
        mission: 'Hold the house and the mill. Everything that wants the river at this point has to cross the square, and the square belongs to whoever sits upstairs.',
        intel: 'The 295th comes several times a day: tanks to the edge of the square to shoot the front down, then infantry from the post office and the houses on the Solnechnaya. Tanks cannot raise their guns to the top floor from close by, nor lower them to the cellar.',
        history: 'Some two dozen men under Lieutenant Afanasyev and Sergeant Pavlov, of half a dozen peoples of the Union, held the building until the counter-offensive relieved them on 24 November, fifty-eight days in all. It was one of the first houses the city built up again, and people live in it; the mill still stands as it was left.',
      },
      hist122: {
        type: 'laststand', attacker: 2, clockMin: 50, date: '4 October 1942',
        zones: { 1: [r(800, -375, 910, -290, true), r(810, -510, 1000, -376, true), r(640, -530, 800, -400, true)], 2: [r(420, -200, 760, 130), r(760, -20, 1110, 120), r(1010, -330, 1110, -30)] },
        forces: { 1: { id: 'sov_storm_42', name: '42nd Guards Rifle Regiment, the garrison of the house and the mill', att: { sov_max: 1, sov_82: 1, sov_ptr: 2, sov_sap: 1, sov_snip: 1, sov_45: 1 } }, 2: { id: 'ger_rifle_40', name: '295. Infanterie-Division', att: { ger_zug: 2, ger_stugs: 1, ger_pion: 1, ger_smgs: 1, ger_8cm: 1, ger_ig: 1, ger_flamm: 1, ger_snip: 1 } } },
      },
      terrain: october,
      win: { kind: 'hold', team: 1, flags: ['Pavlov’s House', 'The Mill'], until: 35 * 60, loseIfLost: true,
        win: 'Still in the house. The square in front of it has not been crossed, and tonight the trench will bring bread, water and belts for the Maxim.',
        lose: 'The house has gone, and with it the square. From its upper windows the river is in plain view.' },
      deploy: function (o) {
        var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F(gx_(x))), gx(F(gz_(y))), t, l); };
        d(868, -330, 1, ['sovofficer', 'sovppsh', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovdp28', 'sovdp28', 'maxim', 'sovptrd', 'sovptrd', 'sovsniper']); d(828, -340, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sovptrd']);
        d(890, -404, 1, ['sovsanin', 'sovppsh', 'sovrifle', 'sovrifle', 'sovdp28', 'sovsapper']); d(912, -450, 1, ['sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'maxim', 'sovptrd', 'sovsniper']); d(700, -450, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim', 'sov45mm']); d(860, -490, 1, ['sovmortar', 'sovmortar', 'sovrifle']);
        d(712, -130, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gerengineer']); d(620, -120, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gerflame', 'gerengineer']); d(560, -80, 2, ['stug', 'stug', 'panzer3']);
        d(880, 40, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'gersniper']); d(1050, -160, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34', 'leig18']); d(500, 40, 2, ['germortar', 'germortar', 'gergren', 'gergren']);
      },
    }));
  })();
})();
