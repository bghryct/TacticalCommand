/* ===========================================================================
 * OOSTERBEEK, 20-26 SEPTEMBER 1944 (round 122), to scale: 416 cells of 6 m,
 * turned 13 degrees so that the village streets lie on the grid. The airborne
 * perimeter: the crossroads and the Hartenstein at the top, the wooded slope
 * of the Hemelse Berg, the old church and the gasworks at its foot, then the
 * water meadows, the Rhine as it ran before the weirs, the Driel ferry and the
 * dike beyond. Streets, houses, woods, river and heights are data built by
 * tools/citymap122/oosterbeek (oosterbeek122.data.js) from the 1:25,000 survey
 * of 1940; this file is the battles and the look of a villa village under trees.
 * Sources and the research: .claude/wip122/oosterbeek/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 416, X0 = -1230, Y1 = 1196, F = function (c) { return c / N; };          // a cell of the plan as a fraction of the field
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var BLOCK = 0, STREET = 1, WATER = 4, YARD = 7, LANDMARK = 8, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/oosterbeek/build.py
  var GARDEN = 0, WOOD = 1, MEADOW = 2, ARABLE = 3, HEATH = 4, PINE = 5, ORCHARD = 6, LAWN = 7, CHURCHYARD = 8, WORKS = 9, POND = 10, STONE = 11, SAND = 12, DIKE = 13, FARM = 14;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan with what the pipeline's own reader does not know: heights in sixteen bits (`h` the high bytes, `h2` the low ones), the
   *  cover of every cell and what each road is made of */
  function open() {
    var C = CM.open('oosterbeek'); if (!C || C.h16) return C;
    var un = function (s) { var a = atob(s), o = new Uint8Array(N * N), k = 0; for (var i = 0; i < a.length; i += 2) { o.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); } return o; }, hi = un(C.D.h), lo = atob(C.D.h2);
    for (var i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | lo.charCodeAt(i)) / 1000 - 20;
    C.cov = un(C.D.cov); C.rs = un(C.D.rs); C.h16 = true; return C;
  }

  // ---- the ground: beech wood and pine, gardens, stubble and potatoes, water meadows; brick roads, one of asphalt ----------------
  /** the parcel a field cell lies in: strips a hundred metres by sixty, a little askew */
  function parcel(x, z) { return hsh(Math.floor((x + 0.22 * z) / 11), Math.floor((z - 0.2 * x) / 18), 51); }
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u, p;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)), k; i = cz * N + cx; g = z * G + x; k = K[i]; T.h[g] = C.h[i];
      if (cx !== x - off || cz !== z - off) { T.type[g] = k === WATER ? Y.water : Y.pasture; continue; }
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i];
      if (k === WATER) T.type[g] = Y.water;
      else if (k === STREET) T.type[g] = C.rs[i] === 1 ? Y.tarmac : C.rs[i] === 2 ? Y.cobble : C.rs[i] === 3 ? (u < 0.8 ? Y.gravel : Y.dirttrack) : Y.dirttrack;
      else if (k === PUBLIC || k === LANDMARK) T.type[g] = Y.gravel;
      else if (k === BLOCK) T.type[g] = u < 0.3 ? Y.gravel : Y.grass;
      else if (v === WOOD) T.type[g] = n < 0.82 ? Y.forest : n < 0.92 ? Y.roughgrass : Y.grass;
      else if (v === PINE) T.type[g] = n < 0.86 ? Y.pinefloor : Y.heath;
      else if (v === MEADOW) T.type[g] = n < 0.62 ? Y.pasture : n < 0.80 ? Y.grass : n < 0.90 || u < 0.5 ? Y.roughgrass : Y.wetmeadow;
      else if (v === ARABLE) { p = parcel(x, z); T.type[g] = p < 0.32 ? Y.drygrass : p < 0.50 ? Y.ploughed : p < 0.70 ? Y.crops : p < 0.86 ? Y.pasture : Y.roughgrass; }
      else if (v === HEATH) T.type[g] = n < 0.7 ? Y.heath : Y.drygrass;
      else if (v === ORCHARD) T.type[g] = n < 0.7 ? Y.grass : Y.pasture;
      else if (v === LAWN) T.type[g] = n < 0.8 ? Y.pasture : Y.grass;
      else if (v === CHURCHYARD) T.type[g] = u < 0.14 ? Y.gravel : Y.grass;
      else if (v === WORKS) T.type[g] = n < 0.45 ? Y.gravel : n < 0.66 ? Y.cobble : u < 0.45 ? Y.ash : Y.drygrass;
      else if (v === POND) T.type[g] = Y.marsh;
      else if (v === STONE) T.type[g] = Y.gravel;
      else if (v === SAND) T.type[g] = u < 0.75 ? Y.beach : Y.roughgrass;
      else if (v === DIKE) T.type[g] = n < 0.6 ? Y.grass : Y.roughgrass;
      else if (v === FARM) T.type[g] = n < 0.5 ? Y.gravel : Y.dirttrack;
      else { p = clump(x, z, 3, 4); T.type[g] = p < 0.20 ? Y.ploughed : p < 0.66 ? Y.grass : p < 0.80 ? Y.roughgrass : p < 0.90 ? Y.pasture : Y.gravel; }     // a garden: beds, lawn, an unmown corner, a path
    }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }

  // ---- a Dutch villa or a row house that stands: brick, or brick under white and cream plaster; a tiled gable or a hipped roof -----
  // (ARNHEM's house of the same town and years: assets/maps/arnhem122.js)
  var HOUSE = null;                                                               // the pipeline's own, for the burnt ones
  function look(h, x, z) { var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.44 ? 4 : u < 0.78 ? 6 : u < 0.92 ? 7 : 5) : (u < 0.52 ? 1 : u < 0.72 ? 3 : u < 0.92 ? 2 : 4); return a + 9 * (2 + ((v * 97) | 0) % 24); }
  function house(S, h, off, r_) {
    if (h.st) return HOUSE(S, h, off, r_);
    var M = window.Structures, x = h.x + off, z = h.z + off;
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, floors: h.f, seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0,
      roof: h.w === h.d && hsh(x, z, 34) < 0.55 ? 'hip' : 'gable', ridge: ((h.e & 1) === 0) !== !!h.g ? 'x' : 'z', doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
    rooms(S, h, x, z);
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
  }
  /** front room and back room: the wall that carries the floors, with a doorway in it, so that a man driven from the street windows has
   *  somewhere to go and a grenade somewhere to burst. The flight, its foot and its landing stay open on every storey. */
  function rooms(S, h, x, z) {
    var M = window.Structures, up = h.e === 1 || h.e === 3, n = up ? h.d : h.w, deep = up ? h.w : h.d, k = h.e === 0 || h.e === 3 ? 0 : deep - 2, e = up ? 1 : 2, L, c, a, b, free, door;
    for (L = 0; L < h.f; L++) {
      free = []; for (c = 0; c < n; c++) {
        a = up ? x + k : x + c; b = up ? z + c : z + k; var a2 = up ? a + 1 : a, b2 = up ? b : b + 1, open_ = false;
        for (var l = Math.max(0, L - 1); l <= L; l++) if (S.featAt(a, b, l) || S.featAt(a2, b2, l)) open_ = true;
        if (!open_) free.push([a, b]);
      }
      door = free.length > 1 || free.length === n ? (hsh(x, z, 37 + L) * free.length) | 0 : -1;
      free.forEach(function (q, i) { S.setWall(q[0], q[1], L, e, M.M_BRICK, i === door ? M.K_DOOR : M.K_SOLID); });
    }
  }
  /** a bigger building's roof: a gable down each wing; a hall wider than five cells gets several side by side, as works have */
  function roof(S, cells, on, f) {
    var M = window.Structures, G = GRID, run = function (k, d) { var n = 0; while (on[k + d * (n + 1)]) n++; return n; };
    for (var i = 0; i < cells.length; i += 2) {
      var a = cells[i], b = cells[i + 1], k = b * G + a, w = run(k, -1), e = run(k, 1), n = run(k, -G), s = run(k, G), up = w + e <= n + s, span = up ? w + e + 1 : n + s + 1, p = up ? w : n;
      if (span > 5) { var nb = Math.round(span / 4), bay = Math.floor(p * nb / span), p0 = Math.ceil(bay * span / nb), p1 = Math.ceil((bay + 1) * span / nb) - 1; p -= p0; span = p1 - p0 + 1; }
      var q = span - 1 - p, R = Math.min(p, q); S.setRoof(a, b, f - 1, M.M_TILE, p === q ? (up ? M.R_RIDGE_Z : M.R_RIDGE_X) : p < q ? (up ? 4 : 1) : (up ? 2 : 3), Math.min(7, R));
    }
  }

  // ---- trees, hedges, graves, slit trenches ----------------------------------------------------------------------------------------
  var DAY = 21, SOUTH = false;                                                    // which day the ground is laid for; which bank is dug in
  var DUG = [[-90, 676], [-60, 672], [-12, 668], [30, 690], [44, 722], [-122, 700], [-100, 760], [-20, 772], [250, 900], [214, 846], [300, 770], [286, 742], [402, 726], [-300, 520], [-330, 480], [-420, 430], [-470, 452], [-210, 880], [-196, 960], [-60, 900],
    [470, -232], [452, -262], [520, -214], [600, -214], [640, -180], [690, -140], [430, 20], [560, 40], [20, -360], [140, -380], [150, -450], [330, -240], [360, -262]];
  var GUNS = [[488, -300], [450, -286], [404, -270], [640, -300], [676, -262]];         // the Light Regiment's line behind the church
  var POLES = [[-40, -1270], [40, -1262], [150, -1218], [262, -1176], [330, -1160], [420, -1128], [500, -1106], [-150, -1150], [-120, -1170], [560, -1080]];
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, H = C.h, x, z, i, u, v, n;
    var put = function (a, b, t) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } c.put(a, b, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; };
    // what was dug, and what the drops left
    (SOUTH ? POLES : DUG).forEach(function (p, q) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'foxhole'); put(a + 1 + q % 2, b + (q % 3 === 0 ? 1 : 0), 'foxhole'); if (q % 4 === 1) put(a - 1, b + 1, 'sandbags'); });
    if (!SOUTH) { GUNS.forEach(function (p) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'gunpit'); put(a - 1, b + 1, 'ammocrates'); });
      [[-70, 684, 'supplies'], [16, 706, 'supplies'], [-118, 726, 'wreckedcar'], [40, 760, 'wreckedcar'], [-30, 640, 'supplies'], [90, 610, 'supplies'], [470, -286, 'supplies'], [296, 838, 'cart'], [330, 742, 'supplies'], [-250, 610, 'wreckedcar']].forEach(function (q) { put(Math.round(gx_(q[0])), Math.round(gz_(q[1])), q[2]); }); }
    // the avenues: beeches down both sides of the main roads, a tree every eighteen metres wherever the verge has room for one
    var AV = { Utrechtseweg: 1, Stationsweg: 1, Pietersbergseweg: 1, Benedendorpsweg: 0.6, Hoofdlaan: 1, Kneppelhoutweg: 0.7, 'Van Borsselenweg': 0.7, Valkenburglaan: 0.8, Fonteinallee: 0.9, 'Van Lennepweg': 0.7, 'Veerweg Driel': 0.35 };
    C.D.streets.forEach(function (s) { var d = AV[s[0]]; if (!d) return; var p = s[3], run = 0; for (var q = 2; q < p.length; q += 2) { var dx = p[q] - p[q - 2], dz = p[q + 1] - p[q - 1], L = Math.hypot(dx, dz); for (; run < L; run += 3) for (var sd = -1; sd <= 1; sd += 2) {
      var tx = Math.floor(p[q - 2] + dx * run / L - dz / L * sd * (s[1] / 2 + 0.7)), tz = Math.floor(p[q - 1] + dz * run / L + dx / L * sd * (s[1] / 2 + 0.7)); if (tx < 1 || tz < 1 || tx > N - 2 || tz > N - 2) continue; if (hsh(tx, tz, 23) < 0.8 * d) put(tx, tz, hsh(tx, tz, 24) < 0.5 ? 'tree' : 'oak'); } run -= L; } });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); v = V[i]; n = clump(x, z, 7, 12);
      if (v === WOOD) {                                                           // tall beech and oak, closer at the wood's edge, a little under them
        var edge = V[i - 1] !== WOOD || V[i + 1] !== WOOD || V[i - N] !== WOOD || V[i + N] !== WOOD, t = edge ? 0.36 : 0.13 + 0.20 * n;
        if (u < t) put(x, z, hsh(x, z, 24) < 0.42 ? 'oak' : 'tree'); else if (u < t + 0.05) put(x, z, edge ? 'bush' : 'scrub'); else if (u > 0.997) put(x, z, 'log');
      } else if (v === PINE) { if (u < 0.14 + 0.20 * n) put(x, z, 'pine'); else if (u > 0.985) put(x, z, 'scrub'); }
      else if (v === ORCHARD) { if ((x & 1) === 0 && (z & 1) === 0 && u < 0.88) put(x, z, 'tree'); }
      else if (v === CHURCHYARD) { if (u < 0.34 && !beside(i, STREET)) put(x, z, 'grave'); else if (u > 0.95) put(x, z, 'tree'); }
      else if (v === GARDEN) {
        if (beside(i, STREET)) {                                                  // the front of a plot: a hedge, a low wall or a fence along the pavement, a gate every few metres
          var run_ = hsh((x / 6) | 0, (z / 6) | 0, 25); if (u < 0.66) { if (run_ < 0.34) put(x, z, 'hedge'); else if (run_ < 0.56) put(x, z, 'lowwall'); else if (run_ < 0.76) put(x, z, 'fence'); } else if (u > 0.93) put(x, z, 'bush');
        } else if ((x + ((hsh(3, (z / 9) | 0, 26) * 6) | 0)) % 6 === 0 && hsh((x / 6) | 0, (z / 3) | 0, 27) < 0.42) put(x, z, u < 0.45 ? 'fence' : u < 0.85 ? 'hedge' : 'bush');        // between two gardens
        else if (u < 0.045) put(x, z, hsh(x, z, 24) < 0.7 ? 'tree' : 'oak'); else if (u < 0.080) put(x, z, 'bush'); else if (u < 0.0815) put(x, z, 'crate'); else if (u < 0.083) put(x, z, 'cart');
      } else if (v === LAWN) { if (u < 0.007) put(x, z, 'oak'); }
      else if (v === MEADOW) { if (z > 285 ? u < 0.0016 : u < 0.012) put(x, z, u < 0.0008 || z < 285 ? 'tree' : 'bush'); }
      else if (v === ARABLE) { if (u < 0.0014 && parcel(x, z) < 0.32) put(x, z, 'haystack'); else if (u > 0.9975) put(x, z, 'tree'); }
      else if (v === WORKS) { if (u < 0.012) put(x, z, 'crate'); else if (u < 0.020) put(x, z, 'barrel'); else if (u < 0.026) put(x, z, 'logstack'); }
      else if (v === SAND) { if (u < 0.05) put(x, z, 'scrub'); }                                                 // osiers on the bank
      else if (v === FARM) { if (u < 0.05) put(x, z, u < 0.02 ? 'haystack' : u < 0.035 ? 'cart' : 'crate'); }
      else if (v === DIKE || v === HEATH) { if (u < 0.006) put(x, z, 'bush'); }
    }
    if (c.sow) C.D.ponds122 = C.D.ponds122 || (function () { var o = []; for (var q = 0; q < N * N; q += 3) if (V[q] === POND) o.push([q % N, (q / N) | 0]); return o; })();
    if (c.sow) C.D.ponds122.forEach(function (p) { c.sow(p[0] + off, p[1] + off, 1, 'reeds', 0.7); });
  }
  /** kerbs are drawn along C.main: only where the street runs with the grid, or they step like a saw */
  function straight(C) {
    var m = new Uint8Array(N * N); C.D.streets.forEach(function (s) { var p = s[3], w = s[1]; if (w < 2) return; for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.min(Math.abs(dx), Math.abs(dz)); if (L < 9 || t / L > 0.10) continue;
      for (var k = 0; k <= L * 2; k++) { var u = k / (L * 2), cx = p[i - 2] + dx * u, cz = p[i - 1] + dz * u; for (var z = Math.floor(cz - w); z <= cz + w; z++) for (var x = Math.floor(cx - w); x <= cx + w; x++) if (x >= 0 && z >= 0 && x < N && z < N && C.kind[z * N + x] === STREET && C.rs[z * N + x] < 3) m[z * N + x] = 1; }
    } }); return m;
  }

  // a landmark nobody has built yet stands as a plain building on its own plot; the ferry waits for its own
  var STAND = { oosterbeek_hartenstein: { f: 3, plan: 'rooms', mat: 'brick', state: 'light' }, oosterbeek_old_church: { f: 2, plan: 'nave', mat: 'stone', state: 'gutted' } };
  function lay(c) {
    var C = open(); if (!C) { console.warn('Oosterbeek: no data (assets/maps/oosterbeek122.data.js, built by tools/citymap122/oosterbeek)'); return; }
    C.main = C.main0 || (C.main0 = C.main);
    var REG = window.Landmarks122 && window.Landmarks122.REG || {}, stand = [];
    C.D.landmarks.forEach(function (q) { var P = STAND[q.id]; if (!P || REG[q.id]) return; var x0 = Math.round(q.x - q.w / 2), z0 = Math.round(q.z - q.d / 2), runs = []; for (var z = 0; z < q.d; z++) runs.push(z0 + z, x0, q.w); stand.push({ name: q.name, f: P.f, plan: P.plan, mat: P.mat, state: P.state, runs: runs }); });
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof }, pub = C.D.publics, all = C.houses; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress;
    CM.line = function () { return 0; };                                           // no closed street fronts here
    CM._roof = function (S, cells, on, f, style, gone, r_) { return style === 'flat' || gone > 0.1 ? was._roof(S, cells, on, f, style, gone, r_) : roof(S, cells, on, f); };
    C.D.publics = pub.concat(stand);
    // the data has the village as the last days left it: on the 21st about half of that had happened
    if (DAY < 24) { C.houses = all.map(function (h) { return h.st && hsh(h.x, h.z, 61) < 0.55 ? Object.assign({}, h, { st: 0, f: Math.max(h.f, 1 + (hsh(h.x, h.z, 62) < 0.6 ? 1 : 0)) }) : h; }); C.D.publics = C.D.publics.map(function (q, n) { return q.name === 'House' && q.state !== 'light' && hsh(n, 3, 63) < 0.55 ? Object.assign({}, q, { state: 'light' }) : q; }); }
    try { CM.lay(c, 'oosterbeek'); } finally { C.D.publics = pub; C.houses = all; for (var k in was) CM[k] = was[k]; }
    if (window.document) C.main = straight(C);
  }
  function layFor(day, south) { return function (c) { DAY = day; SOUTH = !!south; try { lay(c); } finally { DAY = 21; SOUTH = false; } }; }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(F(gx_(x))), gx(F(gz_(y))), t, l); }; }

  // ---- the battle ------------------------------------------------------------------------------------------------------------------
  // Sources: pegasusarchive.org ("The Battle of Arnhem": Oosterbeek, 20 to 25 September; the evacuation; the division's order of battle);
  // en.wikipedia "Battle of Arnhem". See .claude/wip122/oosterbeek/NOTES.md.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Oosterbeek 1944 — to scale', era: 'Market Garden', seed: 21944, relief: 0, fold: 0, grid: N, city122: 'oosterbeek', fixedSize: true, air122: 0.45, ready: false,
    serves122: ['market122:oosterbeek'],
    wrecks122: ['stug', 'frb1bis', 'panzer3', 'opelblitz', 'stug'],
    credits: 'Laid on the 1:25,000 survey of 1940 (Kadaster) · © OpenStreetMap contributors (ODbL) · heights: AHN (CC0) · river and dikes checked on air photographs of the Netherlands Institute of Military History (CC BY-SA 4.0)',
    brief: {
      op: 'MARKET GARDEN', date: '21 September 1944', hour: 8 * 60, clock: 45,
      place: 'Oosterbeek · the Hartenstein and the crossroads',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'Fifth day. What is left of the division has drawn in round Oosterbeek, about three and a half thousand men on three miles of front, with their backs to the Rhine. Headquarters is in the cellar of the Hartenstein hotel. The dressing stations at the crossroads are full, and the line runs through the gardens in front of them.',
      mission: 'Hold the Hartenstein and the crossroads. The Second Army is over the Waal at Nijmegen and its guns can already reach us; while there is a perimeter here, there is a bridgehead for them to come to.',
      intel: 'Spindler’s battle groups of 9. SS-Panzer from the Arnhem side, Krafft in the woods to the north, von Tettau’s mixed battalions from the west with some captured French tanks. They will shell and mortar first and then come in from more than one side, with an assault gun behind each party. They do not like the woods.',
      history: 'They were hit from three sides that day. The crossroads changed hands room by room, the west lost the hill at the Westerbouwing and with it the ferry, and in the north the Borderers put the line right with the bayonet. That evening the Poles dropped at Driel, across a river with no ferry. The perimeter held for four more days.',
    },
    hist122: {
      type: 'laststand', attacker: 2, clockMin: 60, date: '21 September 1944', key: 'Hartenstein',
      zones: {
        1: [r(-230, 560, 170, 790, true), r(180, 690, 470, 900, true), r(-220, 830, 180, 1010, true), r(-560, 380, -230, 640, true)],
        2: [r(-1210, 300, -840, 760), r(-760, 1030, -400, 1190), r(430, 1040, 760, 1190), r(760, 560, 1060, 980)],
      },
      forces: {
        1: { id: 'uk_airl_44', name: '1st Border, 7th King’s Own Scottish Borderers and 10th Parachute Battalion', att: { uk_6pdr: 3, uk_17pdr: 1, uk_mmg: 1, uk_3in: 1, uk_piat: 2, uk_re: 1, uk_snip: 1 } },
        2: { id: 'ger_ss_44', name: 'Kampfgruppen Spindler and Krafft', att: { ger_zug: 3, ger_stugs: 1, ger_smgs: 2, ger_8cm: 2, ger_pion: 1, ger_snip: 1 } },
      },
    },
    terrain: layFor(21),
    objectives: function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); },
    win: { kind: 'hold', team: 1, flags: ['Hartenstein', 'The crossroads'], until: 45 * 60,
      win: 'The line is a few gardens shorter and it is still a line. From the south, for the first time, there are guns firing that are ours.',
      lose: 'They are across the lawn and at the cellar steps. There is no headquarters any more, only the woods and the river behind them.' },
    deploy: function (o) {
      var d = put_(o);
      // headquarters and the glider pilots in the park; the hotels at the crossroads; the Borderers north of the road; the Border Regiment west
      d(-60, 676, 1, ['ukofficer', 'ukramc', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'sniper']); d(30, 720, 1, ['ukmortar3', 'ukmortar3', 'ukpara', 'ukpara', 'qf17pdr']);
      d(372, 812, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukvickers']); d(330, 900, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'qf6pdr']); d(350, 730, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'uksapper', 'uksapper']);
      d(-120, 960, 1, ['ukofficer', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukvickers']); d(80, 960, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'qf6pdr']);
      d(-360, 500, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']); d(-480, 440, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'qf6pdr', 'ukramc']);
      // Spindler from the village, Krafft from the north, von Tettau from the Koude Herberg
      d(820, 800, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust', 'gerengineer']); d(860, 830, 2, ['stug', 'stug', 'stug']); d(800, 660, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust', 'gersniper']); d(960, 760, 2, ['germortar', 'germortar', 'gergren', 'gergren', 'pak75']);
      d(560, 1110, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'schreck']); d(-560, 1110, 2, ['gerofficer', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'mg42', 'panzerfaust']); d(-640, 1080, 2, ['gerhalftrack', 'gerss', 'gerss', 'germortar']);
      d(-900, 470, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(-930, 560, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'gerengineer']); d(-1010, 480, 2, ['frb1bis', 'panzer3', 'gerflame', 'gergren']);
    },
  });

  // ---- the second battle on the same ground: Monday the 25th, the guns at the old church ---------------------------------------------
  (function () {
    var base = window.CITY_MAPS122[window.CITY_MAPS122.length - 1];
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Oosterbeek 1944 — the old church', seed: 25944, serves122: ['market122:oosterbeek'],
      brief: {
        op: 'MARKET GARDEN', date: '25 September 1944', hour: 9 * 60 + 30, clock: 45,
        place: 'Oosterbeek · the Benedendorpsweg, from the church to the gasworks',
        weather: 'overcast', player: 1, attacker: 2,
        situation: 'Ninth day. The perimeter has shrunk to a finger with its tip on the river, and the finger is seven hundred yards wide where it touches the water. The old church stands at its eastern corner. The Light Regiment’s howitzers are in the gardens behind it, and in front there are paratroopers of four battalions under one major.',
        mission: 'Keep them off the river road. If they get through at the church they cut the division from the bank, and tonight the bank is the only way out of here.',
        intel: 'Battle groups of 9. SS-Panzer along the Benedendorpsweg and down the Weverstraat, with assault guns and a few heavy tanks between the houses. Our medium guns across the river will fire on our own positions if they are asked to.',
        history: 'In the morning they broke through between the church and the Weverstraat and were among the gun pits, and the gunners fought them over open sights. The mediums at Nijmegen fired into the middle of it and the attack stopped. That night, in the rain, the division went down past the church to the boats.',
      },
      hist122: {
        type: 'assault', attacker: 2, clockMin: 50, date: '25 September 1944', key: 'The old church',
        zones: { 1: [r(380, -340, 730, -120, true), r(420, -120, 690, 170, true), r(-20, -490, 330, -240, true)], 2: [r(990, -130, 1255, 130), r(800, 210, 1090, 500), r(560, 440, 820, 700)] },
        forces: { 1: { id: 'uk_para_44', name: 'Lonsdale Force and the Airlanding Light Regiment', att: { uk_6pdr: 3, uk_17pdr: 1, uk_mmg: 1, uk_3in: 1, uk_piat: 2, uk_snip: 1 } }, 2: { id: 'ger_ss_44', name: 'Kampfgruppen Harder and von Allwörden', att: { ger_zug: 2, ger_stugs: 1, ger_tigers: 0.5, ger_smgs: 1, ger_8cm: 1, ger_pion: 1, ger_snip: 1 } } },
      },
      terrain: layFor(25),
      win: { kind: 'hold', team: 1, flags: ['The old church', 'The gasworks'], until: 40 * 60,
        win: 'The church has lost its roof and the road below it is still ours. After dark there will be white tape through the trees, down to the water.',
        lose: 'There are tanks on the river road. Whatever comes over tonight will find nobody on this bank to fetch.' },
      deploy: function (o) {
        var d = put_(o);
        d(600, -200, 1, ['ukofficer', 'ukramc', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukbren', 'ukpiat', 'sniper']); d(680, -170, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'qf6pdr']); d(560, 30, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukvickers']);
        d(500, 110, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'qf6pdr']); d(470, -290, 1, ['qf17pdr', 'ukmortar3', 'ukmortar3', 'uksapper', 'uksapper', 'uksapper', 'uksten']); d(80, -380, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukramc']); d(240, -290, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'qf6pdr']);
        d(1100, -20, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(1150, 20, 2, ['tiger', 'stug', 'stug']); d(1040, -60, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'gerengineer', 'gersniper']); d(1190, 60, 2, ['germortar', 'germortar', 'gergren', 'gergren']);
        d(930, 330, 2, ['gerofficer', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'mg42', 'panzerfaust']); d(860, 260, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'gerengineer', 'gerflame']); d(690, 560, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'schreck']); d(710, 620, 2, ['stug', 'tiger']);
      },
    }));

    // ---- and the third: the other bank. The Poles on the dike at the Driel ferry -----------------------------------------------------
    var P = function (x, y) { return [gx_(x) / N, gz_(y) / N]; };
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Driel 1944 — to scale', seed: 22944, serves122: ['market122:driel'],
      brief: {
        op: 'MARKET GARDEN', date: '22 September 1944', hour: 10 * 60, clock: 40,
        place: 'Driel · the river dike and the ferry road',
        weather: 'overcast', player: 1, attacker: 2,
        situation: 'The Polish brigade came down in the meadows east of here yesterday evening, under fire, to cross by a ferry that was no longer there. Nobody got over in the night. They are dug in along the dike and in the orchards with the river behind them, looking at the smoke over Oosterbeek.',
        mission: 'Hold the dike and the road to the ferry. It is the only place from which anyone can reach the men on the other side.',
        intel: 'About a battalion of the blocking force that holds the railway between here and the Nijmegen road, with some armoured vehicles, coming from Elden along the dike and across the fields. They come in short pushes and stop when they are hit. Guns on the Westerbouwing hill overlook every field here.',
        history: 'They came again and again from ten in the morning until dark, and Driel was not taken. British armoured cars reached it that day across the polder, then infantry riding on tanks. From this bank some two hundred Poles crossed in rubber boats on two nights, and on the last night but one the 4th Dorsets; and to it, on the 26th, came what was left of the airborne division.',
      },
      hist122: {
        type: 'assault', attacker: 2, clockMin: 45, date: '22 September 1944', key: 'The dike',
        zones: { 1: [r(-230, -1294, 200, -1120, true), r(200, -1294, 520, -1010, true)], 2: [r(980, -1294, 1258, -920)] },
        forces: { 1: { id: 'uk_pol_44', name: '1st Polish Independent Parachute Brigade', att: { uk_6pdr: 1, uk_mmg: 1, uk_3in: 1, uk_piat: 2, uk_snip: 1 } }, 2: { id: 'ger_gren_44', name: 'Sperrverband Harzer', att: { ger_pz: 1, ger_smgs: 1, ger_8cm: 1, ger_pak40: 1 } } },
      },
      terrain: layFor(22, true),
      objectives: function (o) {
        [['A', 'The ferry landing', -205, -1112], ['B', 'The ferry road', -60, -1276], ['C', 'The dike', 258, -1202], ['D', 'The summer dike', 320, -1030], ['E', 'Vogelenzang corner', 585, -1095], ['F', 'Vogelenzang farm', 765, -1222], ['G', 'The dike cottages', 930, -1022]].forEach(function (q) { var p = P(q[2], q[3]); o.flag(p[0], p[1], q[1], { tag: q[0], r: 1.2 }); });
      },
      win: { kind: 'hold', team: 1, flags: ['The dike', 'The ferry road'], until: 35 * 60,
        win: 'They have gone back along the dike and left two tanks on it. Tonight there may be more boats.',
        lose: 'The road to the ferry is cut. Nothing will cross from here, and over there they will have seen it happen.' },
      deploy: function (o) {
        var d = put_(o);
        d(230, -1190, 1, ['ukofficer', 'ukramc', 'uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat', 'sniper']); d(330, -1170, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukvickers']); d(430, -1130, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat', 'qf6pdr']);
        d(60, -1250, 1, ['ukmortar3', 'ukmortar3', 'uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren']); d(-120, -1190, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat']); d(330, -1060, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat']); d(420, -1240, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren']);
        d(1060, -1070, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'gerengineer']); d(1080, -1180, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'panzerfaust']); d(1110, -980, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(1150, -1110, 2, ['panzer4', 'panzer3', 'panzer4']);
        d(1200, -1220, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'gerhalftrack', 'gersniper']); d(1210, -1030, 2, ['germortar', 'germortar', 'gergren', 'gergren', 'pak75']); d(1130, -1260, 2, ['gerofficer', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']);
      },
    }));
  })();
})();
