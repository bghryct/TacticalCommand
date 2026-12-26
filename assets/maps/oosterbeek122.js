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

  // ---- whose garden is whose ---------------------------------------------------------------------------------------------------------
  /** Every house's plot: the open ground nearer to it than to its neighbours, out to six cells, with the streets and the water between.
   *  `plot` the house's number + 1, `far` how many cells from its wall, `path` the way from the front door to the road. Worked out once. */
  function plots(C) {
    if (C.plot) return C; var K = C.kind, P = C.plot = new Uint16Array(N * N), D = C.far = new Uint8Array(N * N), W = C.path = new Uint8Array(N * N), q = [], d4 = [1, -1, N, -N], n = 0, i, j, k, e;
    C.houses.forEach(function (h) { n++; for (var b = 0; b < h.d; b++) for (var a = 0; a < h.w; a++) { i = (h.z + b) * N + h.x + a; P[i] = n; q.push(i); } });
    C.D.publics.forEach(function (p) { n++; for (var r = 0; r < p.runs.length; r += 3) for (var a = 0; a < p.runs[r + 2]; a++) { i = p.runs[r] * N + p.runs[r + 1] + a; P[i] = n; q.push(i); } });
    for (k = 0; k < q.length; k++) { i = q[k]; if (D[i] >= 6) continue; for (e = 0; e < 4; e++) { j = i + d4[e]; if (j < 0 || j >= N * N || P[j] || K[j] !== YARD) continue; P[j] = P[i]; D[j] = D[i] + 1; q.push(j); } }
    C.houses.forEach(function (h) {
      var x = h.e === 1 ? h.x + h.w : h.e === 3 ? h.x - 1 : h.x + (h.w >> 1), z = h.e === 0 ? h.z - 1 : h.e === 2 ? h.z + h.d : h.z + (h.d >> 1), dx = h.e === 1 ? 1 : h.e === 3 ? -1 : 0, dz = h.e === 0 ? -1 : h.e === 2 ? 1 : 0, L = [];
      for (var s = 0; s < 8 && x > 0 && z > 0 && x < N - 1 && z < N - 1 && K[z * N + x] === YARD; s++) { L.push(z * N + x); x += dx; z += dz; }
      if (K[z * N + x] === STREET) L.forEach(function (i) { W[i] = 1; });
    });
    return C;
  }
  /** What the cell's own dice make of a 'tree' (`Obstacles.add` throws the same): 0 a broad one (elm, ash, beech, birch in this country),
   *  1 a poplar, 2 an apple, 3 a birch or a poplar. Planted by this a beech wood has no poplars in it and an orchard has apples. */
  function sort(x, z) { if (typeof mulberry32 !== 'function') return 0; var r = mulberry32(x * 977 + z * 31 + 7); if (r() < 0.22) return 3; var v = Math.floor(r() * 12); return v < 8 ? 0 : v < 10 ? 1 : 2; }

  // ---- the ground: beech wood and pine, gardens, stubble and potatoes, water meadows; brick roads, one of asphalt ----------------
  /** the parcel a field cell lies in: strips a hundred metres by sixty, a little askew */
  function parcel(x, z) { return hsh(Math.floor((x + 0.22 * z) / 11), Math.floor((z - 0.2 * x) / 18), 51); }
  function ground(c, C, off) {
    CM.surface(); plots(C); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, P = C.plot, x, z, i, g, n, u, p, o;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)), k; i = cz * N + cx; g = z * G + x; k = K[i]; T.h[g] = C.h[i];
      if (cx !== x - off || cz !== z - off) { T.type[g] = k === WATER ? Y.water : Y.pasture; continue; }
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i];
      if (k === WATER) T.type[g] = Y.water;
      else if (k === STREET) T.type[g] = C.rs[i] === 1 ? Y.tarmac : C.rs[i] === 2 ? Y.cobble : C.rs[i] === 3 ? (u < 0.8 ? Y.gravel : Y.dirttrack) : Y.dirttrack;
      else if (k === PUBLIC || k === LANDMARK) T.type[g] = Y.gravel;
      else if (k === BLOCK) T.type[g] = u < 0.3 ? Y.gravel : Y.grass;
      else if (v === WOOD) T.type[g] = K[i - 1] === STREET || K[i + 1] === STREET || K[i - N] === STREET || K[i + N] === STREET ? (u < 0.55 ? Y.roughgrass : u < 0.8 ? Y.grass : Y.drygrass) : n < 0.50 ? Y.forest : n < 0.84 ? Y.pinefloor : n < 0.94 ? Y.roughgrass : Y.grass;     // leaf litter, and a grass verge
      else if (v === PINE) T.type[g] = n < 0.86 ? Y.pinefloor : Y.heath;
      else if (v === MEADOW) T.type[g] = n < 0.62 ? Y.pasture : n < 0.80 ? Y.grass : n < 0.90 || u < 0.5 ? Y.roughgrass : Y.wetmeadow;
      else if (v === ARABLE) { p = parcel(x, z); T.type[g] = p < 0.20 ? Y.drygrass : p < 0.42 ? Y.ploughed : p < 0.66 ? Y.crops : p < 0.90 ? Y.pasture : Y.roughgrass; }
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
      else {                                                                      // a garden: the way to the door, a kitchen bed at the back, lawn, an unmown corner
        o = P[i]; p = clump(x, z, 3, 4);
        T.type[g] = C.path[i] && hsh(o, 1, 71) < 0.5 ? Y.gravel : o && C.far[i] >= 2 && C.far[i] <= 4 && hsh(o, (x >> 1) + (z >> 1) * 7, 72) < 0.20 ? Y.ploughed : p < 0.70 ? Y.grass : p < 0.92 ? Y.pasture : Y.roughgrass;
      }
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
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    // garden lines are gathered first (`line`) and laid when all are known (`lines`): a fence or a wall is drawn along the grid, so it stands
    // only where it runs three cells in a row; where a border goes slantwise the same line is a hedge, and one or two cells alone are nothing
    var LN = new Uint8Array(N * N), KIND = [0, 'hedge', 'fence', 'lowwall'], line = function (a, b, t) { if (may(a, b)) LN[b * N + a] = KIND.indexOf(t); };
    var lines = function () { var q, seen = new Uint8Array(N * N), run = function (p, d, t) { var k = 1, a; for (a = p - d; LN[a] === t; a -= d) k++; for (a = p + d; LN[a] === t; a += d) k++; return k; }, was = LN.slice();
      for (q = 0; q < N * N; q++) if (LN[q] > 1 && run(q, 1, LN[q]) < 3 && run(q, N, LN[q]) < 3) was[q] = 1;
      LN = was; for (q = 0; q < N * N; q++) { if (!LN[q] || seen[q]) continue; var g_ = [q]; seen[q] = 1; for (var h = 0; h < g_.length; h++) for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) { var n_ = g_[h] + dz * N + dx; if (LN[n_] && !seen[n_]) { seen[n_] = 1; g_.push(n_); } }
        if (g_.length > 2) g_.forEach(function (p) { put(p % N, (p / N) | 0, KIND[LN[p]]); }); } };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; }, P = plots(C).plot, far = C.far;
    var broad = function (a, b, fruit) { var s_ = sort(a + off, b + off); return s_ === 0 || (fruit && s_ === 2) ? 'tree' : 'oak'; };      // no poplars but by the river
    var HS = C.D.landmarks[0], inPark = function (a, b) { return Math.max(Math.abs(a + 0.5 - HS.x) - HS.w / 2, Math.abs(b + 0.5 - HS.z) - HS.d / 2); };
    // what was dug, and what the drops left: nothing of it on the evening of the 17th
    if (DAY >= 20) (SOUTH ? POLES : DUG).forEach(function (p, q) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'foxhole'); put(a + 1 + q % 2, b + (q % 3 === 0 ? 1 : 0), 'foxhole'); if (q % 4 === 1) put(a - 1, b + 1, 'sandbags'); });
    if (!SOUTH && DAY >= 20) { GUNS.forEach(function (p) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'gunpit'); put(a - 1, b + 1, 'ammocrates'); });
      [[-70, 684, 'supplies'], [16, 706, 'supplies'], [-118, 726, 'wreckedcar'], [40, 760, 'wreckedcar'], [-30, 640, 'supplies'], [90, 610, 'supplies'], [470, -286, 'supplies'], [296, 838, 'cart'], [330, 742, 'supplies'], [-250, 610, 'wreckedcar']].forEach(function (q) { put(Math.round(gx_(q[0])), Math.round(gz_(q[1])), q[2]); }); }
    // the avenues: beeches down both sides of the main roads, a tree every eighteen metres wherever the verge has room for one
    var AV = { Utrechtseweg: 1, Stationsweg: 1, Pietersbergseweg: 1, Benedendorpsweg: 0.6, Hoofdlaan: 1, Kneppelhoutweg: 0.7, 'Van Borsselenweg': 0.7, Valkenburglaan: 0.8, Fonteinallee: 0.9, 'Van Lennepweg': 0.7, 'Veerweg Driel': 0.35 };
    C.D.streets.forEach(function (s) { var d = AV[s[0]]; if (!d) return; var p = s[3], run = 0; for (var q = 2; q < p.length; q += 2) { var dx = p[q] - p[q - 2], dz = p[q + 1] - p[q - 1], L = Math.hypot(dx, dz); for (; run < L; run += 3) for (var sd = -1; sd <= 1; sd += 2) {
      var tx = Math.floor(p[q - 2] + dx * run / L - dz / L * sd * (s[1] / 2 + 0.7)), tz = Math.floor(p[q - 1] + dz * run / L + dx / L * sd * (s[1] / 2 + 0.7)); if (tx < 1 || tz < 1 || tx > N - 2 || tz > N - 2) continue; if (hsh(tx, tz, 23) < 0.8 * d) put(tx, tz, broad(tx, tz)); } run -= L; } });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); v = V[i]; n = clump(x, z, 7, 12);
      if (v === WOOD) {                                                           // tall beech and oak, closer at the wood's edge, a little under them
        var edge = V[i - 1] !== WOOD || V[i + 1] !== WOOD || V[i - N] !== WOOD || V[i + N] !== WOOD, t = edge ? 0.36 : 0.13 + 0.20 * n;
        if (u < t) put(x, z, broad(x, z)); else if (u < t + 0.05) put(x, z, edge || u < t + 0.03 ? 'bush' : 'scrub'); else if (u > 0.997) put(x, z, 'log');
      } else if (v === PINE) { if (u < 0.14 + 0.20 * n) put(x, z, 'pine'); else if (u > 0.985) put(x, z, 'scrub'); }
      else if (v === ORCHARD) {                                                   // rows twelve metres apart: old apple trees, and the low fruit planted under and after them
        if (z & 1) continue; if (sort(x + off, z + off) === 2) put(x, z, 'tree'); else if ((x & 1) === 0 && sort(x + 1 + off, z + off) !== 2 && u < 0.74) put(x, z, 'bush');
      }
      else if (v === CHURCHYARD) { if (u < 0.34 && !beside(i, STREET)) put(x, z, 'grave'); else if (u > 0.95) put(x, z, broad(x, z)); }
      else if (v === GARDEN) {
        var o = P[i], kn = o ? hsh(o, 5, 73) : 1; if (C.path[i]) continue;                                         // the way to the door and the gate in the hedge stay open
        if (HS && u < 0.30 && inPark(x, z) > 1.2 && inPark(x, z) < 4.5 && !(z < HS.z && Math.abs(x + 0.5 - HS.x) < 3)) { put(x, z, 'bush'); continue; }                                        // rhododendrons round the Hartenstein
        if (beside(i, STREET)) { if (u < 0.92) { if (kn < 0.50) line(x, z, 'hedge'); else if (kn < 0.66) line(x, z, 'lowwall'); else if (kn < 0.82) line(x, z, 'fence'); else if (u < 0.10) put(x, z, 'bush'); } continue; }      // each plot its own front: a clipped hedge, a wall, a fence, or open lawn
        var pr = P[i + 1], pd = P[i + N], q_ = pr && pr !== o ? pr : pd && pd !== o ? pd : 0, out = !q_ && ((K[i + 1] === YARD && V[i + 1] !== GARDEN) || (K[i - 1] === YARD && V[i - 1] !== GARDEN) || (K[i + N] === YARD && V[i + N] !== GARDEN) || (K[i - N] === YARD && V[i - N] !== GARDEN));
        if (o && q_ && !(far[i] < 2 && far[pr && pr !== o ? i + 1 : i + N] < 2)) {                                 // between two gardens; the passage between two houses stays free
          var kb = hsh(Math.min(o, q_), Math.max(o, q_), 74); if (u < 0.90) { if (kb < 0.40) line(x, z, 'hedge'); else if (kb < 0.62) line(x, z, 'fence'); else if (kb < 0.68) line(x, z, 'lowwall'); else if (u < 0.22) put(x, z, 'bush'); } continue; }
        if (o && out) { if (kn < 0.30 && u < 0.85) line(x, z, 'hedge'); else if (kn < 0.55 && u < 0.85) line(x, z, 'fence'); else if (u < 0.16) put(x, z, 'bush'); continue; }
        if (far[i] > 1 || !o) { if (u < 0.050) put(x, z, broad(x, z, true)); else if (u < 0.085) put(x, z, 'bush'); else if (u < 0.0868) put(x, z, 'crate'); else if (u < 0.088) put(x, z, 'cart'); }
      } else if (v === LAWN) { if (u < 0.007) put(x, z, 'oak'); else if (HS && u > 0.80 && inPark(x, z) > 1.2 && inPark(x, z) < 4 && !(z < HS.z && Math.abs(x + 0.5 - HS.x) < 3)) put(x, z, 'bush'); }
      else if (v === MEADOW) { if (z > 285 ? u < 0.0016 : u < 0.012) put(x, z, z < 285 ? broad(x, z) : u < 0.0008 ? 'tree' : 'bush'); }
      else if (v === ARABLE) { if (u < 0.0014 && parcel(x, z) < 0.20) put(x, z, 'haystack'); else if (u > 0.9975) put(x, z, z > 285 ? 'tree' : broad(x, z)); }
      else if (v === WORKS) { if (u < 0.012) put(x, z, 'crate'); else if (u < 0.020) put(x, z, 'barrel'); else if (u < 0.026) put(x, z, 'logstack'); }
      else if (v === SAND) { if (u < 0.05) put(x, z, 'scrub'); }                                                 // osiers on the bank
      else if (v === FARM) { if (u < 0.05) put(x, z, u < 0.02 ? 'haystack' : u < 0.035 ? 'cart' : 'crate'); }
      else if (v === DIKE || v === HEATH) { if (u < 0.006) put(x, z, 'bush'); }
    }
    lines();
    if (c.sow) C.D.ponds122 = C.D.ponds122 || (function () { var o = []; for (var q = 0; q < N * N; q += 3) if (V[q] === POND) o.push([q % N, (q / N) | 0]); return o; })();
    if (c.sow) C.D.ponds122.forEach(function (p) { c.sow(p[0] + off, p[1] + off, 1, 'reeds', 0.7); });
  }
  /** kerbs are drawn along C.main: only where the street runs with the grid, or they step like a saw */
  function straight(C) {
    var m = new Uint8Array(N * N); C.D.streets.forEach(function (s) { var p = s[3], w = s[1]; if (w < 2) return; for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.min(Math.abs(dx), Math.abs(dz)); if (L < 14 || t / L > 0.045) continue;
      for (var k = 0; k <= L * 2; k++) { var u = k / (L * 2), cx = p[i - 2] + dx * u, cz = p[i - 1] + dz * u; for (var z = Math.floor(cz - w); z <= cz + w; z++) for (var x = Math.floor(cx - w); x <= cx + w; x++) if (x >= 0 && z >= 0 && x < N && z < N && C.kind[z * N + x] === STREET && C.rs[z * N + x] < 3) m[z * N + x] = 1; }
    } }); return m;
  }

  // ---- the country past the edge of the sheet ----------------------------------------------------------------------------------------
  /** After STALINGRAD's `beyond`, on all four sides. The map stopped like a table: wood and village cut straight off, grey behind. Its margin
   *  is laid on once more, mirrored at the edge: the ground at the same heights in the terrain's own material, the river, the woods (as the
   *  trees' own far pictures, one draw a side) and the houses' far level; the ground then goes over into the horizon's haze. A mesh a side,
   *  so a view of the middle draws none of it. Drawing only: nobody walks there, nothing is hit there, no dice of the battle are thrown. */
  var DEEP = 56, WOODS = 34, FAR = [56, 49, 43, 37, 32, 27, 23, 19, 16, 13, 10, 8, 6, 4, 3, 2, 1], RIVER = [0.047, 0.066, 0.047];
  function beyond(S) {
    var L = S.lod122, T = S.terrain, m = T && T.mesh, A = m && m.geometry && m.geometry.attributes; if (!L || (L.rw && L.rw._beyond) || !window.THREE || !A || !A.color || !T.backdrop) return;
    if (!L.rw) { var g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); g0.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); L.rw = new THREE.Mesh(g0, S.mat); L.rw.matrixAutoUpdate = false; S.group.add(L.rw); }      // no railway here: a peg to hang it on
    var rw = L.rw, G = GRID, e = G - 1, trash = [], low = FAR.map(function (d) { return -d; }).concat([1]), high = [e - 1].concat(FAR.slice().reverse().map(function (d) { return e + d; })), mid = [], i; for (i = 1; i < e - 1; i += 2) mid.push(i); mid.push(e - 1);
    var back = function (g) { return g < 0 ? -g : g > e ? 2 * e - g : g; }, out = function (g) { return g < 0 ? -g : g > e ? g - e : 0; }, hs = function (gx, gz) { return A.position.array[(back(gz) * G + back(gx)) * 3 + 1]; };
    var wm = T.backdrop.material.clone(); wm.color.setRGB(RIVER[0], RIVER[1], RIVER[2]); trash.push(wm);
    var hm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }); trash.push(hm);          // the horizon's own colour, what the fog mixes toward and nothing else
    hm.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace(/float fogFactor = [^;]+;/g, 'float fogFactor = 1.0;')); }; hm.customProgramCacheKey = function () { return 'haze122'; };
    var hang = function (g, mat, shade, order) { g.computeBoundingSphere(); var M = new THREE.Mesh(g, mat); M.receiveShadow = !!shade; M.castShadow = false; M.matrixAutoUpdate = false; M.updateMatrix(); if (order) M.renderOrder = order; trash.push(g); rw.add(M); return M; };
    var plain = function (P, I, col) { var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map(function (v, q) { return q % 3 === 1 ? 1 : 0; }), 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(I); return g; };
    var full = low.concat(mid.slice(1), high.slice(1)), side = [[full, low], [full, high], [low, mid], [high, mid]];             // north, south, west, east
    side.forEach(function (q, k) {
      var X = q[0], Z = q[1], nx = X.length, nz = Z.length, n = nx * nz, I = [], WI = [], HI = [], j, v, w, a, g = new THREE.BufferGeometry(), src = new Int32Array(n), HP = [], HC = [];
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) src[j * nx + i] = back(Z[j]) * G + back(X[i]);
      for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { var o = Math.max(out(X[i]), out(Z[j])), u = Math.max(0, Math.min(1, (o - 22) / (DEEP - 24))); HP.push(cellCenter(X[i]), Math.max(T.waterY, hs(X[i], Z[j])) + 0.5, cellCenter(Z[j])); HC.push(1, 1, 1, u * u * (3 - 2 * u)); }
      for (j = 0; j + 1 < nz; j++) for (i = 0; i + 1 < nx; i++) { a = j * nx + i; var b = a + 1, d = a + nx, c = d + 1; I.push(a, d, b, b, d, c); if (Math.min(hs(X[i], Z[j]), hs(X[i + 1], Z[j]), hs(X[i], Z[j + 1]), hs(X[i + 1], Z[j + 1])) < T.waterY) WI.push(a, d, b, b, d, c); if (HC[a * 4 + 3] || HC[b * 4 + 3] || HC[c * 4 + 3] || HC[d * 4 + 3]) HI.push(a, d, b, b, d, c); }
      Object.keys(A).forEach(function (name) {
        var s = A[name], z = s.itemSize, o = new s.array.constructor(n * z); for (v = 0; v < n; v++) for (w = 0; w < z; w++) o[v * z + w] = s.array[src[v] * z + w];
        if (name === 'position') for (v = 0; v < n; v++) { var gx = X[v % nx], gz = Z[(v / nx) | 0]; o[v * 3] = cellCenter(gx); o[v * 3 + 2] = cellCenter(gz); if (!out(gx) && !out(gz)) o[v * 3 + 1] -= 0.06; }
        if (name === 'normal') for (v = 0; v < n; v++) { if (out(X[v % nx])) o[v * z] *= -1; if (out(Z[(v / nx) | 0])) o[v * z + 2] *= -1; }
        g.setAttribute(name, new THREE.BufferAttribute(o, z, s.normalized));
      });
      g.setIndex(I); var M = hang(g, m.material, true); Object.defineProperty(M, 'material', { get: function () { return m.material; }, set: function () { } });      // the terrain's, whatever it wears
      M.onBeforeRender = function () { if (!rw._woods && window.cosmeticScope) window.cosmeticScope(function () { woods(rw, trash, ground_); }); };
      if (WI.length) hang(plain(HP.map(function (y, r) { return r % 3 === 1 ? T.waterY - 0.02 : y; }), WI), wm, false);
      hang(plain(HP, HI, HC), hm, false, 1);
    });
    /** the height of what is drawn out there: between the corners of the coarse grid */
    function ground_(gx, gz) { var f = function (g) { var F_ = g < 0 ? low : g > e ? high : mid, r = 0; while (r + 2 < F_.length && F_[r + 1] < g) r++; return [F_[r], F_[r + 1], (g - F_[r]) / (F_[r + 1] - F_[r])]; }, a = f(gx), b = f(gz);
      return (hs(a[0], b[0]) * (1 - a[2]) + hs(a[1], b[0]) * a[2]) * (1 - b[2]) + (hs(a[0], b[1]) * (1 - a[2]) + hs(a[1], b[1]) * a[2]) * b[2]; }
    rw._beyond = true; woods(rw, trash, ground_);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); trash.forEach(function (q) { q.dispose(); }); }; rw.geometry.addEventListener('dispose', gone);
  }
  /** the trees of the margin once more behind the edge: the trees' far pictures (assets/trees120.js), thinner the farther out */
  function woods(rw, trash, yAt) {
    var g = window.game, B = g && g.obstacles && g.obstacles.batcher, T1 = window.Trees120, I = B && B._t120Imp, e = GRID - 1; if (rw._woods || !I || !T1 || !I.geometry || !I.geometry.attributes.t120v) return; rw._woods = true;
    var a0 = cellCenter(0), a1 = cellCenter(e), H = [[], [], [], []], cell = function (w) { return (w - a0) / TILE; };
    B.batches.forEach(function (im) {
      var C = im.userData && im.userData.cull, L = C && C.t120; if (!L || !(L.slot >= 0) || !C.all) return;
      for (var i = 0; i < C.n; i++) { if (C.sph[i * 4 + 3] < 0) continue; var x = C.all[i * 16 + 12], z = C.all[i * 16 + 14], gx = cell(x), gz = cell(z);
        for (var u = -1; u <= 1; u++) for (var v = -1; v <= 1; v++) { if (!u && !v) continue; var X = u < 0 ? -gx : u > 0 ? 2 * e - gx : gx, Z = v < 0 ? -gz : v > 0 ? 2 * e - gz : gz, d = Math.max(X < 0 ? -X : X > e ? X - e : 0, Z < 0 ? -Z : Z > e ? Z - e : 0);
          if (d < 1.2 || d > WOODS || (d > 12 && hsh(Math.round(X), Math.round(Z), 91) < (d - 12) / 30)) continue; H[v < 0 ? 0 : v > 0 ? 1 : u < 0 ? 2 : 3].push([C.all, i, a0 + X * TILE, a0 + Z * TILE, C.all[i * 16 + 13] - g.terrain.heightAt(x, z) + yAt(X, Z), L.slot]); } }
    });
    H.forEach(function (Q) {
      if (!Q.length) return; var im = T1.Imp.mesh(Q.length), M = im.instanceMatrix.array, V = im.geometry.attributes.t120v.array, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      Q.forEach(function (q, j) { for (var k = 0; k < 16; k++) M[j * 16 + k] = q[0][q[1] * 16 + k]; M[j * 16 + 12] = q[2]; M[j * 16 + 13] = q[4]; M[j * 16 + 14] = q[3]; V[j] = q[5]; [q[2], q[4], q[3]].forEach(function (w, k) { lo[k] = Math.min(lo[k], w); hi[k] = Math.max(hi[k], w); }); });
      im.userData = {}; im.castShadow = im.receiveShadow = false; im.count = Q.length; im.frustumCulled = true; im.matrixAutoUpdate = false; im.updateMatrix();
      im.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 8);
      trash.push({ dispose: function () { im.geometry.dispose(); if (im.dispose) im.dispose(); } }); rw.add(im);
    });
  }
  /** the houses along the edges once more behind them, mirrored with their ground: the far level's own tiles */
  function mirror(S, t, c) {
    if (!t.mesh || !t.full || !CM.live || CM.live.key !== 'oosterbeek') return; var LOD = CM.lod, n = Math.ceil(S.NC / LOD.TILE), a = (c.cx / LOD.TILE) | 0, b = (c.cz / LOD.TILE) | 0, lo = cellCenter(0) * 2, hi = cellCenter(GRID - 1) * 2, E = [];
    if (a === 0) E.push([0, lo]); if (a === n - 1) E.push([0, hi]); if (b === 0) E.push([2, lo]); if (b === n - 1) E.push([2, hi]); if (!E.length || !t.ni) return;
    t.mir = E.map(function (q) {
      var A = t.mesh.geometry.attributes, g = new THREE.BufferGeometry(), nv = t.vn, w = q[0];
      ['position', 'normal', 'color', 'cw'].forEach(function (k) { var s = A[k], o = s.array.slice(0, nv * s.itemSize), v; if (k === 'position') for (v = w; v < o.length; v += 3) o[v] = q[1] - o[v]; if (k === 'normal') for (v = w; v < o.length; v += s.itemSize) o[v] = o[v] === -128 ? 127 : -o[v]; g.setAttribute(k, new THREE.BufferAttribute(o, s.itemSize, s.normalized)); });
      var f = t.full.slice(0, t.ni); for (var v = 0; v < f.length; v += 3) { var h = f[v + 1]; f[v + 1] = f[v + 2]; f[v + 2] = h; } g.setIndex(new THREE.BufferAttribute(f, 1)); g.computeBoundingSphere();
      var M = new THREE.Mesh(g, t.mesh.material); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); S.group.add(M); return M; });
  }
  var quietly = function (f) { if (window.cosmeticScope) window.cosmeticScope(f); else f(); };
  if (CM.lod && CM.lod.buildTile && window.document) {
    var build_ = CM.lod.buildTile, drop_ = CM.lod.dropTile;
    CM.lod.dropTile = function (S, t) { if (t.mir) { t.mir.forEach(function (M) { S.group.remove(M); M.geometry.dispose(); }); t.mir = null; } return drop_.call(CM.lod, S, t); };
    CM.lod.buildTile = function (S, t, c) { var r_ = build_.call(CM.lod, S, t, c); if (CM.live && CM.live.key === 'oosterbeek') quietly(function () { mirror(S, t, c); }); return r_; };
    var tracks_ = CM.railway; CM.railway = function (S) { tracks_.call(CM, S); if (CM.live && CM.live.key === 'oosterbeek' && S.lod122) quietly(function () { beyond(S); }); };
  }

  // a landmark nobody has built yet stands as a plain building on its own plot; the ferry waits for its own
  var STAND = { oosterbeek_hartenstein: { f: 3, plan: 'rooms', mat: 'stone', state: 'light' }, oosterbeek_old_church: { f: 2, plan: 'nave', mat: 'stone', state: 'gutted' } };
  function lay(c) {
    var C = open(); if (!C) { console.warn('Oosterbeek: no data (assets/maps/oosterbeek122.data.js, built by tools/citymap122/oosterbeek)'); return; }
    C.main = C.main0 || (C.main0 = C.main);
    var REG = window.Landmarks122 && window.Landmarks122.REG || {}, stand = [];
    C.D.landmarks.forEach(function (q) { var P = STAND[q.id]; if (!P || REG[q.id]) return; var x0 = Math.round(q.x - q.w / 2), z0 = Math.round(q.z - q.d / 2), runs = []; for (var z = 0; z < q.d; z++) runs.push(z0 + z, x0, q.w); stand.push({ name: q.name, f: P.f, plan: P.plan, mat: P.mat, state: DAY < 20 ? 'light' : P.state, runs: runs }); });
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof }, pub = C.D.publics, all = C.houses; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress;
    CM.line = function () { return 0; };                                           // no closed street fronts here
    CM._roof = function (S, cells, on, f, style, gone, r_) { return style === 'flat' || gone > 0.1 ? was._roof(S, cells, on, f, style, gone, r_) : roof(S, cells, on, f); };
    C.D.publics = pub.concat(stand);
    // the data has the village as the last days left it: on the 21st about half of that had happened, on the evening of the 17th nothing
    var whole = DAY < 20 ? 1 : DAY < 24 ? 0.55 : 0, marks = C.D.landmarks, WEAR = DAY < 20 ? { oosterbeek_hartenstein: 0, oosterbeek_old_church: 0 } : DAY < 24 ? { oosterbeek_hartenstein: 0.25, oosterbeek_old_church: 0.2 } : {};
    C.D.landmarks = marks.map(function (q) { return q.id === 'driel_ferry' && DAY < 20 ? Object.assign({}, q, { opts: Object.assign({}, q.opts, { boat: 'north' }) }) : WEAR[q.id] === undefined ? q : Object.assign({}, q, { opts: Object.assign({}, q.opts, { ruin: WEAR[q.id] }) }); });      // the ferry ran until about the 20th
    if (whole) { C.houses = all.map(function (h) { return h.st && hsh(h.x, h.z, 61) < whole ? Object.assign({}, h, { st: 0, f: Math.max(h.f, 1 + (hsh(h.x, h.z, 62) < 0.6 ? 1 : 0)) }) : h; }); C.D.publics = C.D.publics.map(function (q, n) { return q.name === 'House' && q.state !== 'light' && hsh(n, 3, 63) < whole ? Object.assign({}, q, { state: 'light' }) : q; }); }
    try { CM.lay(c, 'oosterbeek'); } finally { C.D.publics = pub; C.D.landmarks = marks; C.houses = all; for (var k in was) CM[k] = was[k]; }
    if (window.document) C.main = straight(C);
  }
  function layFor(day, south) { return function (c) { DAY = day; SOUTH = !!south; try { lay(c); } finally { DAY = 21; SOUTH = false; } }; }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(F(gx_(x))), gx(F(gz_(y))), t, l); }; }

  // ---- the battle ------------------------------------------------------------------------------------------------------------------
  // Sources: pegasusarchive.org ("The Battle of Arnhem": Oosterbeek, 20 to 25 September; the evacuation; the division's order of battle);
  // en.wikipedia "Battle of Arnhem". See .claude/wip122/oosterbeek/NOTES.md.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Oosterbeek 1944 — to scale', era: 'Market Garden', seed: 21944, relief: 0, fold: 0, grid: N, city122: 'oosterbeek', fixedSize: true, air122: 0.34, damp122: true, ready: false,
    serves122: ['market122:oosterbeek'], days122: [0, 6],      // the campaign's days (0 = the 17th): this ground when the Germans attack, until the 23rd
    wrecks122: ['stug', 'frb1bis', 'frb1bis', 'opelblitz', 'stug'],
    credits: 'Laid on the 1:25,000 survey of 1940 (Kadaster) · © OpenStreetMap contributors (ODbL) · heights: AHN (CC0) · river and dikes checked on air photographs of the Netherlands Institute of Military History (CC BY-SA 4.0)',
    brief: {
      op: 'MARKET GARDEN', date: '21 September 1944', hour: 8 * 60, clock: 45,
      place: 'Oosterbeek · the Hartenstein and the crossroads',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'Fifth day. What is left of the division has drawn in round Oosterbeek, about three and a half thousand men on three miles of front, with their backs to the Rhine. Headquarters is in the cellar of the Hartenstein hotel. The dressing stations at the crossroads are full, and the line runs through the gardens in front of them.',
      mission: 'Hold the Hartenstein and the crossroads, and as much of the ring as will hold. The Second Army is over the Waal at Nijmegen and its guns can already reach us; while there is a perimeter here, there is a bridgehead for them to come to.',
      intel: 'Spindler’s battle groups of 9. SS-Panzer from the Arnhem side, on the main road and by the river, Krafft in the woods to the north, von Tettau’s mixed battalions from the west with some captured French tanks. They will shell and mortar first and then come in from more than one side, with an assault gun behind each party. They do not like the woods.',
      history: 'They were hit from three sides that day. The crossroads changed hands room by room, the west lost the hill at the Westerbouwing and with it the ferry, and in the north the Borderers put the line right with the bayonet. That evening the Poles dropped at Driel, across a river with no ferry. The perimeter held for four more days.',
    },
    hist122: {
      type: 'laststand', attacker: 2, clockMin: 60, date: '21 September 1944', key: 'Hartenstein', cut122: [1],      // no bombs come up for the perimeter: its dump burnt at ten that morning
      zones: {
        // the line as it ran that morning: the park, the crossroads, the woods north of the road, the Border's west face, the Weverstraat, the church, the gasworks, the hill at the Westerbouwing with the ferry under it
        1: [r(-230, 560, 170, 790, true), r(180, 690, 470, 900, true), r(-220, 830, 180, 1010, true), r(-560, 380, -230, 640, true), r(230, 250, 560, 640, true), r(420, -380, 700, -100, true), r(-60, -520, 230, -280, true), r(-520, -960, -180, -640, true)],
        // von Tettau on the main road and on the river road, Krafft in the woods to the north, Spindler on both sides of the main road from Arnhem and on the river road
        2: [r(760, 560, 1060, 980), r(-1210, 300, -840, 760), r(430, 1056, 760, 1190), r(-1224, -960, -860, -640), r(960, -160, 1240, 120), r(-760, 1030, -400, 1190)],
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
      // headquarters and the glider pilots in the park; the hotels at the crossroads; the Borderers north of the road; the Border Regiment west, one of its companies on the hill by the ferry;
      // what is left of the bridge battalions at the church and the gasworks
      d(-60, 676, 1, ['ukofficer', 'ukramc', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'sniper']); d(30, 720, 1, ['ukmortar3', 'ukmortar3', 'ukpara', 'ukpara', 'qf17pdr']);
      d(372, 812, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukvickers']); d(330, 900, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'qf6pdr']); d(350, 730, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'uksapper', 'uksapper']);
      d(-120, 960, 1, ['ukofficer', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukvickers']); d(80, 960, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'qf6pdr']);
      d(-360, 500, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']); d(-480, 440, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukramc']); d(-440, -770, 1, ['ukofficer', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']);
      d(590, -215, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'qf6pdr']); d(100, -400, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']);
      // Spindler from Arnhem on the main road and the river road, Krafft from the north, von Tettau from the Koude Herberg and, with captured French tanks, at the Westerbouwing.
      // Units and tanks by the sources in NOTES.md; how many men came at each part of the ring no source says: about four to three is BALANCE, not history
      d(820, 800, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(800, 660, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'mg42']); d(880, 720, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'gerengineer']);
      d(860, 830, 2, ['stug', 'stug']); d(960, 760, 2, ['germortar', 'germortar', 'gerss', 'gerss', 'gersniper']);
      d(560, 1110, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'schreck']); d(-560, 1110, 2, ['gerofficer', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(-640, 1080, 2, ['gerhalftrack', 'gerss', 'gerss', 'germortar']);
      d(-900, 470, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(-930, 560, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'gerengineer']); d(-1060, 560, 2, ['germortar', 'germortar']);
      d(-910, -760, 2, ['gerofficer', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(-930, -700, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(-1010, -770, 2, ['frb1bis', 'frb1bis', 'gerflame', 'gergren', 'gergren']);
      d(1010, -60, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(1050, 20, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']); d(1110, -40, 2, ['stug']);
    },
  });

  // ---- the second battle on the same ground: Monday the 25th, the guns at the old church ---------------------------------------------
  (function () {
    var base = window.CITY_MAPS122[window.CITY_MAPS122.length - 1];
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Oosterbeek 1944 — the old church', seed: 25944, serves122: ['market122:oosterbeek'], days122: [7, 9],
      brief: {
        op: 'MARKET GARDEN', date: '25 September 1944', hour: 9 * 60 + 30, clock: 45,
        place: 'Oosterbeek · the Benedendorpsweg, from the church to the gasworks',
        weather: 'overcast', player: 1, attacker: 2,
        situation: 'Ninth day. The perimeter has shrunk to a finger with its tip on the river, and the finger is seven hundred yards wide where it touches the water. The old church stands at its eastern corner. The Light Regiment’s howitzers are in the gardens behind it, and in front there are paratroopers of four battalions under one major.',
        mission: 'Keep them off the river road. If they get through at the church they cut the division from the bank, and tonight the bank is the only way out of here.',
        intel: 'Battle groups of 9. SS-Panzer along the Benedendorpsweg and down the Weverstraat, with three assault guns and a Tiger between the houses. Our medium guns across the river will fire on our own positions if they are asked to.',
        history: 'In the morning they broke through between the church and the Weverstraat and were among the gun pits, and the gunners fought them over open sights. The mediums at Nijmegen fired into the middle of it and the attack stopped. That night, in the rain, the division went down past the church to the boats.',
      },
      hist122: {
        type: 'assault', attacker: 2, clockMin: 50, date: '25 September 1944', key: 'The old church', cut122: [1],
        zones: { 1: [r(380, -340, 730, -120, true), r(420, -120, 690, 170, true), r(-20, -490, 330, -240, true)], 2: [r(990, -130, 1255, 130), r(800, 210, 1090, 500), r(560, 440, 820, 700)] },
        forces: { 1: { id: 'uk_para_44', name: 'Lonsdale Force and the Airlanding Light Regiment', att: { uk_6pdr: 2, uk_mmg: 1, uk_3in: 1, uk_piat: 1, uk_snip: 1 } }, 2: { id: 'ger_ss_44', name: 'Kampfgruppen Harder and von Allwörden', att: { ger_zug: 2, ger_stugs: 1, ger_tigers: 0.3, ger_smgs: 1, ger_8cm: 1, ger_pion: 1, ger_snip: 1 } } },
      },
      terrain: layFor(25),
      // its own seven, in the lower village: on this day the ring's other places were behind the Germans or far from the fight
      objectives: function (o) {
        [['A', 'The old church', 553, -250], ['B', 'The gun line', 400, -320], ['C', 'The Weverstraat', 522, 50], ['D', 'The gasworks', 72, -400], ['E', 'The river road', 880, -108], ['F', 'The Fangmanweg', 712, 258], ['G', 'The Kneppelhoutweg', 196, -110]].forEach(function (q) { o.flag(gx_(q[2]) / N, gz_(q[3]) / N, q[1], { tag: q[0], r: 1.2 }); });
      },
      win: { kind: 'hold', team: 1, flags: ['The old church', 'The gasworks'], until: 40 * 60,
        win: 'The church has lost its roof and the road below it is still ours. After dark there will be white tape through the trees, down to the water.',
        lose: 'There are tanks on the river road. Whatever comes over tonight will find nobody on this bank to fetch.' },
      deploy: function (o) {
        var d = put_(o);
        // 2nd South Staffords' and 1st Airlanding Brigade's diaries: about 50 men at the church and 80 at the laundry, two 3-inch mortars, hardly a PIAT bomb left; at ten
        // o'clock three self-propelled guns and one Tiger, and a six-pounder that stopped it. The second gun, and how many men came at them, is BALANCE, not history
        d(600, -200, 1, ['ukofficer', 'ukramc', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukbren', 'sniper']); d(680, -170, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'qf6pdr']); d(560, 30, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukvickers']);
        d(500, 110, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'qf6pdr']); d(470, -290, 1, ['ukmortar3', 'ukmortar3', 'uksapper', 'uksapper', 'uksapper', 'uksten']); d(80, -380, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat', 'ukramc']); d(240, -290, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukbren']);
        d(1100, -20, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(1150, 20, 2, ['kingtiger', 'stug']); d(1040, -60, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'gerengineer', 'gersniper']); d(1190, 60, 2, ['germortar', 'germortar', 'gergren', 'gergren']); d(1110, 80, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']);
        d(930, 330, 2, ['gerofficer', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'mg42', 'panzerfaust']); d(860, 260, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'gerengineer', 'gerflame']); d(690, 560, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'schreck']); d(710, 620, 2, ['stug', 'gerstuh42']); d(640, 640, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']);
      },
    }));

    // ---- and the third: the other bank. The Poles on the dike at the Driel ferry -----------------------------------------------------
    var P = function (x, y) { return [gx_(x) / N, gz_(y) / N]; };
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Driel 1944 — to scale', seed: 22944, serves122: ['market122:driel'], days122: null,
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
        forces: { 1: { id: 'uk_pol_44', name: '1st Polish Independent Parachute Brigade', att: { uk_cars: 1, uk_mmg: 1, uk_3in: 1, uk_piat: 2, uk_snip: 1 } }, 2: { id: 'ger_gren_44', name: 'Sperrverband Harzer', att: { ger_pz: 1, ger_smgs: 1, ger_8cm: 1, ger_pak40: 1 } } },
      },
      terrain: layFor(22, true),
      objectives: function (o) {
        [['A', 'The ferry landing', -205, -1112], ['B', 'The ferry road', -60, -1276], ['C', 'The dike', 258, -1202], ['D', 'The summer dike', 320, -1030], ['E', 'Vogelenzang corner', 585, -1095], ['F', 'Vogelenzang farm', 765, -1222], ['G', 'The dike cottages', 930, -1022]].forEach(function (q) { var p = P(q[2], q[3]); o.flag(p[0], p[1], q[1], { tag: q[0], r: 1.2 }); });
      },
      win: { kind: 'hold', team: 1, flags: ['The dike', 'The ferry road'], until: 35 * 60,
        win: 'They have gone back along the dike and left two tanks on it. Tonight there may be more boats.',
        lose: 'The road to the ferry is cut. Nothing will cross from here, and over there they will have seen it happen.' },
      deploy: function (o) {
    // (round 122, 26 December) Weighed anew: 154 against 64 on the field. With more in the defence the attack never had a chance, computer against computer.
        var d = put_(o);
        // the brigade's anti-tank guns had landed on the other bank: what stood in for them was two of the eight armoured cars of the Household Cavalry that had come through that
        // morning. The Germans: "about an infantry battalion with armoured vehicles" (the brigade's diary); which vehicles, and how many men at this end of the dike, is BALANCE
        d(230, -1190, 1, ['ukofficer', 'ukramc', 'uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat', 'sniper']); d(330, -1170, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukvickers']); d(430, -1130, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat']); d(300, -1180, 1, ['daimler', 'daimler']);
        d(60, -1250, 1, ['ukmortar3', 'uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren']); d(-120, -1190, 1, ['uksten', 'ukpolish', 'ukpolish', 'ukpolish', 'ukpolish', 'ukbren', 'ukpiat']);
        d(1060, -1070, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'gerengineer']); d(1080, -1180, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'panzerfaust']); d(1110, -980, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(1150, -1110, 2, ['panzer4', 'panzer3']);
        d(1200, -1220, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'gerhalftrack', 'gersniper']); d(1210, -1030, 2, ['germortar', 'germortar', 'gergren', 'gergren', 'pak75']); d(1130, -1260, 2, ['gerofficer', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(1020, -1130, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(1070, -1240, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(1160, -960, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']);
      },
    }));
    // ---- the fourth: the first evening. Two battalions on two roads, whole houses, and nothing dug ------------------------------------
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Oosterbeek 1944 — the first evening', seed: 17944, serves122: ['market122:oosterbeek'], days122: [0, 9], wrecks122: [],      // whenever the British attack here
      brief: {
        op: 'MARKET GARDEN', date: '17 September 1944', hour: 17 * 60, clock: 40,
        place: 'Oosterbeek · the Utrechtseweg and the river road',
        weather: 'clear', player: 1, attacker: 1,
        situation: 'Sunday, five in the afternoon. The parachute brigade came down on the heaths to the west at two o’clock and is walking to Arnhem by three roads. The 3rd Battalion has the main one, the Utrechtseweg; the 2nd has the lower one, along the river. The village is whole and its people are standing at their gates. At the first crossroads somebody has begun to shoot.',
        mission: 'Get through Oosterbeek before it is dark. Take the big hotel on the main road and as much of the village as keeps both roads open behind you. The bridge is four miles on, and it is the bridge that matters.',
        intel: 'An SS training battalion that was at exercise in these woods and put itself across our way within the hour: four hundred men at most, spread from the railway to the main road, with mortars and an armoured car or two. They have been here since this afternoon and have dug nothing.',
        history: 'The 3rd Battalion was held at the crossroads by the Koude Herberg for an hour, fought off an attack on its rear out of the woods, and stopped for the night a few hundred yards further on. On the river road the 2nd Battalion met little, and by eight o’clock it was at the north end of the Arnhem bridge. Nobody else got there.',
      },
      hist122: {
        type: 'hasty', attacker: 1, clockMin: 40, date: '17 September 1944', key: 'Hartenstein',
        zones: { 1: [r(-1224, 350, -950, 620), r(-1224, -900, -880, -640)], 2: [r(-790, 370, -480, 760), r(-230, 560, 170, 800), r(180, 690, 470, 900), r(-60, -480, 330, -230)] },
        forces: {
          1: { id: 'uk_para_44', name: '2nd and 3rd Parachute Battalions', att: { uk_6pdr: 2, uk_3in: 1, uk_mmg: 1, uk_piat: 1, uk_re: 1 } },
          2: { id: 'ger_ss_44', name: 'SS-Panzergrenadier-Ausbildungs- und Ersatz-Bataillon 16', str: 0.6, att: { ger_pzspaeh: 1, ger_8cm: 1 } },
        },
      },
      terrain: layFor(17),
      win: { kind: 'seize', team: 1, flags: ['Hartenstein', 'The crossroads'], before: 40 * 60,
        win: 'The big hotel is yours, with the tables still laid for somebody else’s lunch, and the road east of it is empty as far as the railway.',
        lose: 'It is dark, and the battalion is lying along a road it should have been off two hours ago. In front there is one battalion of recruits, and it has done what it was there for.' },
      deploy: function (o) {
    // (round 122, 26 December) Weighed anew: 107 against 58 on the field. With more in the defence the attack never had a chance, computer against computer.
        var d = put_(o);
        // the main road: B Company of the 3rd Battalion in front, headquarters and the rear company behind it
        d(-985, 478, 1, ['ukofficer', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']); d(-1010, 530, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren']); d(-1015, 420, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren']);
        d(-1070, 492, 1, ['qf6pdr']); d(-1105, 450, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren']); d(-1120, 520, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']); d(-1165, 470, 1, ['ukmortar3', 'ukmortar3', 'ukvickers', 'ukramc']);
        // the lower road: A Company of the 2nd, and a troop of sappers for the bridges
        d(-915, -725, 1, ['ukofficer', 'uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren', 'ukpiat']); d(-955, -770, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren']); d(-985, -700, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren']);
        d(-1060, -763, 1, ['qf6pdr']); d(-1100, -800, 1, ['uksten', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukpara', 'ukbren']); d(-1140, -760, 1, ['uksten', 'uksapper', 'uksapper', 'uksapper', 'uksapper', 'ukramc']);
        // Krafft: the crossroads at the Koude Herberg and the Sonnenberg behind it, the hotel, the village crossroads, a post on the river road. The 3rd Battalion's diary: infantry, two
        // armoured cars and heavy mortar fire; the 2nd's: the flank of a position, then hasty posts. How many men stood here of his 435 is BALANCE
        d(-752, 470, 2, ['gerofficer', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']); d(-705, 400, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']); d(-640, 478, 2, ['puma', 'sdkfz222']);
        d(-560, 640, 2, ['germortar', 'germortar', 'gerss']); d(-90, 690, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']); d(290, 790, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']); d(60, -395, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42']);
      },
    }));
  })();
})();
