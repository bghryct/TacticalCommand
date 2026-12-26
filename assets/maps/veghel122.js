/* ===========================================================================
 * VEGHEL, 17-26 SEPTEMBER 1944 (round 122), to scale: 416 cells of 6 m, turned
 * 20 degrees so that the market street, the harbour and the railway lie on the
 * grid (right is east-north-east). The canal with lock 4 and its drawbridge,
 * the railway with a bridge over the canal and one over the Aa, the harbour,
 * the town with its church, the station, and the close fields round them out to
 * the Uden and the Erp road. Lanes, waters, fields, hedges, trees, houses and
 * heights are data built by tools/citymap122/veghel (veghel122.data.js) from the
 * 1:25,000 sheets of 1940, the Dutch height model and the register of houses,
 * read beside the air photographs of 1 September 1939. This file is the battles
 * and the look of close country in the last week of September. What grew on which
 * field is a guess. Sources and the research: .claude/wip122/veghel/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 416, X0 = -1248, Y1 = 1248, KEY = 'veghel';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var STREET = 1, SQUARE = 2, WATER = 4, RAIL = 5, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/veghel/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, CHURCHYARD = 14, DITCH = 15, BANK = 17, BALLAST = 18;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan with what the pipeline's own reader does not know: heights in sixteen bits, the cover of every cell, what each road is made of */
  function open() {
    var C = CM.open(KEY); if (!C || C.h16) return C;
    var un = function (s) { var a = atob(s), o = new Uint8Array(N * N), k = 0; for (var i = 0; i < a.length; i += 2) { o.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); } return o; }, hi = un(C.D.h), lo = atob(C.D.h2);
    for (var i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | lo.charCodeAt(i)) / 1000 - 20;
    C.cov = un(C.D.cov); C.rs = un(C.D.rs); C.hedge = un(C.D.hedge); C.h16 = true; return C;
  }
  /** what the cell's own dice make of a 'tree' (`Obstacles.add` throws the same): 0 a broad one, 1 a poplar, 2 an apple, 3 a birch or a poplar */
  function sort(x, z) { if (typeof mulberry32 !== 'function') return 0; var q = mulberry32(x * 977 + z * 31 + 7); if (q() < 0.22) return 3; var v = Math.floor(q() * 12); return v < 8 ? 0 : v < 10 ? 1 : 2; }

  // ---- the ground: stubble and turnips, potatoes, beet and ploughland, pasture, the hay meadows on the Aa, the canal's grassed banks -----------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 ? Y.tarmac : s === 2 ? Y.cobble : s === 3 ? (u < 0.85 ? Y.gravel : Y.dirttrack) : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
      else if (k === WATER) T.type[g] = Y.water;
      else if (k === RAIL) T.type[g] = Y.gravel;
      else if (k === SQUARE) T.type[g] = Y.cobble;
      else if (k === PUBLIC) T.type[g] = Y.gravel;
      else if (k !== YARD) T.type[g] = u < 0.4 ? Y.gravel : Y.grass;                // under a house
      else if (v === STUBBLE) T.type[g] = Y.drygrass;
      else if (v === TURNIP) T.type[g] = n < 0.8 ? Y.drygrass : Y.ploughed;
      else if (v === PLOUGHED || v === POTATO || v === BEET) T.type[g] = Y.ploughed;
      else if (v === CLOVER) T.type[g] = Y.pasture;
      else if (v === PINE) T.type[g] = n < 0.88 ? Y.pinefloor : Y.heath;
      else if (v === PASTURE) T.type[g] = n < 0.66 ? Y.pasture : n < 0.86 ? Y.grass : Y.roughgrass;
      else if (v === HAY) T.type[g] = n < 0.46 ? Y.grass : n < 0.72 ? Y.pasture : n < 0.90 ? Y.roughgrass : Y.wetmeadow;
      else if (v === ORCHARD) T.type[g] = n < 0.7 ? Y.grass : Y.pasture;
      else if (v === SCRUB) T.type[g] = n < 0.40 ? Y.wetmeadow : n < 0.72 ? Y.roughgrass : Y.grass;
      else if (v === LEAF) T.type[g] = n < 0.80 ? Y.forest : Y.roughgrass;
      else if (v === FARM) T.type[g] = n < 0.42 ? Y.gravel : n < 0.62 ? Y.dirttrack : Y.grass;
      else if (v === CHURCHYARD) T.type[g] = u < 0.2 ? Y.gravel : Y.grass;
      else if (v === DITCH) T.type[g] = Y.marsh;
      else if (v === BANK) T.type[g] = n < 0.62 ? Y.grass : Y.roughgrass;
      else if (v === BALLAST) T.type[g] = n < 0.72 ? Y.gravel : u < 0.6 ? Y.ash : Y.roughgrass;
      else T.type[g] = n < 0.24 ? Y.ploughed : n < 0.62 ? Y.grass : n < 0.86 ? Y.pasture : Y.roughgrass;      // a kitchen garden: beds, grass, an unmown corner
    }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }
  /** THE LOOK OF A CROP IS DRAWN, NOT WALKED ON (`Terrain._drawOv120`, as assets/bridges120.js uses it): a stubble field stays the dry grass it is for speed and cover, and is painted as pale
   *  straw. One field one look: `lots` numbers the pieces of one crop that hang together. Without it six crops read as two, and stubble as rape in flower (the first picture, 25 Dec). */
  function lots(C) {
    var V = C.cov, K = C.kind, L = new Uint16Array(N * N), q = [], n = 0; for (var s = 0; s < N * N; s++) { if (L[s] || K[s] !== YARD || V[s] < STUBBLE || V[s] > CLOVER) continue; L[s] = ++n; q.push(s);
      while (q.length) { var i = q.pop(), x = i % N, z = (i / N) | 0; for (var e = 0; e < 4; e++) { var a = x + (e === 0 ? 1 : e === 1 ? -1 : 0), b = z + (e === 2 ? 1 : e === 3 ? -1 : 0), j = b * N + a; if (a < 0 || b < 0 || a >= N || b >= N || L[j] || K[j] !== YARD || V[j] !== V[s]) continue; L[j] = n; q.push(j); } } }
    return L;
  }
  /** the outermost corners of a water beside a grown bank: drawn as mud they stood above the water line as teeth of six metres */
  function bank(K, x, z) { for (var b = -1; b < 2; b++) for (var a = -1; a < 2; a++) { var X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < N && Z < N && K[Z * N + X] === YARD) return true; } return false; }
  function paint(c, C, off) {
    var T = c.T, V = C.cov, K_ = C.kind, Y = TYPE, L = lots(C), I = [], W = [], O = []; if (!T || !T.mesh) return;
    // LARGE PATCHES, FEW SURFACES: the ground's shader pays for every surface that touches a pixel, each cell takes a little from its four neighbours, and `grass` alone is four of them. In clumps of four
    // cells every pixel had three to six, and the ground cost 12 of 21 ms zoomed out (25 Dec); thirteen cells are 78 m
    for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) { var i = z * N + x, l = L[i], v = V[i]; if (K_[i] === WATER && bank(K_, x, z)) { I.push((z + off) * c.G + x + off); W.push(Y.water); O.push(clump(x, z, 13, 41) < 0.62 ? Y.grass : Y.roughgrass); } if (K_[i] !== YARD) continue; var n = clump(x, z, 13, 41), h = hsh(l, 3, 77), g = (z + off) * c.G + x + off, t;
      if (v === STUBBLE) t = h < 0.62 ? (n < 0.76 ? Y.sand : Y.dirttrack) : h < 0.88 ? (n < 0.50 ? Y.dirttrack : Y.sand) : (n < 0.52 ? Y.sand : Y.drygrass);       // clean straw; trodden, the weeds coming; an older one going green
      else if (v === TURNIP) t = n < 0.72 ? Y.pasture : Y.roughgrass; else if (v === POTATO) t = n < 0.58 ? Y.heath : Y.ploughed; else if (v === BEET) t = n < 0.70 ? Y.roughgrass : Y.pasture; else if (v === CLOVER) t = n < 0.62 ? Y.grass : Y.pasture;
      else if (v === PASTURE) t = n < 0.68 ? Y.pasture : Y.roughgrass; else if (v === HAY) t = n < 0.46 ? Y.grass : n < 0.74 ? Y.pasture : Y.roughgrass; else if (v === ORCHARD) t = Y.pasture; else if (v === PINE) t = Y.pinefloor; else if (v === BANK) t = n < 0.62 ? Y.grass : Y.roughgrass; else continue;
      if (t === T.type[g]) continue; I.push(g); W.push(T.type[g]); O.push(t); }
    if (window.Lanes122 && C.D.lanes) {                                           // a lane's cells are drawn as the ground beside them: the lane itself is drawn along its line (lanes122.js)
      var as = new Uint8Array(N * N), K = C.kind, k; for (k = 0; k < N * N; k++) as[k] = T.type[(((k / N) | 0) + off) * c.G + k % N + off]; for (k = 0; k < I.length; k++) as[((I[k] / c.G | 0) - off) * N + I[k] % c.G - off] = O[k];
      for (z = 0; z < N; z++) for (x = 0; x < N; x++) { i = z * N + x; if (K[i] !== STREET) continue; var votes = {}, best = -1; g = (z + off) * c.G + x + off;
        for (var r = 1; r < 4 && best < 0; r++) for (var b = -r; b <= r; b++) for (var a = -r; a <= r; a++) { var X = x + a, Z = z + b, j = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || K[j] === STREET) continue; var y = as[j]; if (y === Y.mud || y === Y.rubble || y === Y.water || y === Y.gravel || y === Y.ash) continue; votes[y] = (votes[y] || 0) + 1; if (best < 0 || votes[y] > votes[best]) best = y; }
        if (best < 0) best = Y.grass; if (best !== T.type[g]) { I.push(g); W.push(T.type[g]); O.push(+best); } }
    }
    T._drawOv120 = { idx: Int32Array.from(I), was: Uint8Array.from(W), to: Uint8Array.from(O) };
  }
  /** what is sown: [kind of plant, how thick 0..1] for a crop, by the field's own cell */
  var SOWN = []; SOWN[STUBBLE] = ['stubble', 0.80]; SOWN[TURNIP] = ['beet', 0.42]; SOWN[POTATO] = ['potato', 0.86]; SOWN[BEET] = ['beet', 0.90]; SOWN[CLOVER] = ['clover', 0.72]; SOWN[DITCH] = ['reeds', 0.62];
  function sow(c, C, off) {
    var f = window.game && window.game.foliage, F = window.Foliage, V = C.cov, K = C.kind; if (!f || !F || !f.kind || !f.dens) return;
    var id = SOWN.map(function (s) { var d = s && F.byId(s[0]); return d ? d.index + 1 : 0; });
    for (var z = 1; z < N - 1; z++) for (var x = 1; x < N - 1; x++) {
      var i = z * N + x, s = SOWN[V[i]], g = (z + off) * c.G + x + off; if (!s || K[i] !== YARD || !id[V[i]] || f.kind[g]) continue;
      // a crop is even from edge to edge, a little thin where the ground is; the last stubble before a lane is trodden down
      var d = s[1] * (0.82 + 0.30 * clump(x, z, 9, 21)) * (K[i - 1] === STREET || K[i + 1] === STREET || K[i - N] === STREET || K[i + N] === STREET ? 0.45 : 1);
      f.kind[g] = id[V[i]]; f.dens[g] = Math.max(1, Math.min(255, Math.round(255 * d)));
    }
  }

  // ---- a house of the town: brick, now and then whitewashed, one or two storeys under a steep roof of pantiles; on the lanes a long farm with the byre under the same roof, thatched here and there; a tarred barn behind --
  // What each was roofed with no source says house by house: the kind is Brabant's of the time, which house has which is a GUESS
  var HOUSE = null;                                                               // the pipeline's own, for a burnt one
  function look(h, x, z) { var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.5 ? 4 : u < 0.8 ? 6 : 7) : (u < 0.52 ? 1 : u < 0.72 ? 3 : u < 0.92 ? 2 : 4); return a + 9 * (2 + ((v * 97) | 0) % 24); }
  function house(S, h, off, r_) {
    if (h.st) return HOUSE(S, h, off, r_);
    var M = window.Structures, x = h.x + off, z = h.z + off, mill = MILL && Math.abs(h.x - MILL[0]) < 2 && Math.abs(h.z - MILL[1]) < 2, long = h.w !== h.d, u = hsh(x, z, 33), v = hsh(x, z, 34);
    var town = Math.hypot(h.x + h.w / 2 - gx_(480), h.z + h.d / 2 - gz_(-250)) < 75, farm = !mill && long && h.f === 1 && !town, barn = !mill && !long && h.f === 1 && !town && u < 0.20;
    var ridge = long ? (h.w > h.d ? 'x' : 'z') : ((h.e & 1) === 0) !== !!h.g ? 'x' : 'z';                                                         // along a long house; a square one with its side or its gable to the street, as the plan says
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: barn ? M.M_PLANK : M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, roofMat: mill || !M.M_PANTILE ? M.M_TILE : farm && v < 0.34 || barn && v < 0.25 ? M.M_THATCH : M.M_PANTILE, floors: mill ? 2 : h.f,
      seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0, roof: mill ? 'flat' : 'gable', ridge: ridge, doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
  }
  var MILL = null;
  // ---- trees where the sheet has them, its hedges a cell at a time, orchards, the wood on the Aa, slit trenches --------------------------------
  /** slit trenches round the town, metres of the plan: along the Uden road, at the fork, before the station, at both bridges */
  var DUG = [[1096, -330], [1108, -352], [1084, -404], [1070, -420], [1010, -470], [1000, -330], [930, -590], [946, -604], [905, -560], [900, 500], [930, 512], [960, 520], [815, 610], [840, 620], [200, 560], [212, 574], [190, 500], [-560, -800], [-548, -820], [-640, -842], [-656, -836], [-612, -720], [-1130, 296], [-1112, 306], [-1140, 210], [-1096, 180]];
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q;
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; }, by = function (q, w) { return V[q - 1] === w || V[q + 1] === w || V[q - N] === w || V[q + N] === w; };
    var broad = function (a, b) { var s_ = sort(a + off, b + off), v_ = V[b * N + a]; return s_ === 0 ? 'tree' : s_ === 1 && (v_ === HAY || v_ === PASTURE || v_ === BANK) ? 'tree' : 'oak'; };           // poplars on the low ground and along the canal
    DUG.forEach(function (p, k) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'foxhole'); if (k % 3 === 0) put(a + 1, b + 1, 'foxhole'); });
    // the sheet's own trees: along the lanes, in the hedges, in the farmyards
    var T = C.D.trees; for (q = 0; q < T.length; q += 3) { x = Math.floor(T[q]); z = Math.floor(T[q + 1]); v = V[z * N + x]; if (v === ORCHARD) continue; put(x, z, v === FARM && hsh(x, z, 17) < 0.35 ? 'tree' : broad(x, z)); }
    // its hedges, a cell at a time, with a gate where build.py left one
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) if (C.hedge[z * N + x]) put(x, z, 'hedge');
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); v = V[i]; n = clump(x, z, 7, 12);
      if (v === PINE) {                                                           // Scots pine in rows of its own age, closer at the edge, with birch and bramble there
        var edge = V[i - 1] !== PINE && K[i - 1] === YARD || V[i + 1] !== PINE && K[i + 1] === YARD || V[i - N] !== PINE && K[i - N] === YARD || V[i + N] !== PINE && K[i + N] === YARD;
        if (u < (edge ? 0.46 : 0.20 + 0.17 * n)) put(x, z, edge && u < 0.055 ? 'oak' : 'pine'); else if (edge && u > 0.80) put(x, z, u > 0.90 ? 'scrub' : 'bush'); else if (u > 0.992) put(x, z, u > 0.996 ? 'log' : 'scrub');
      } else if (v === LEAF) { if (u < 0.20) put(x, z, broad(x, z)); else if (u < 0.27) put(x, z, 'bush'); }
      else if (v === SCRUB) { if (u < 0.05 + 0.08 * n) put(x, z, 'tree'); else if (u < 0.13 + 0.22 * n) put(x, z, u < 0.16 ? 'bush' : 'scrub'); }                // alder and sallow
      else if (v === ORCHARD) {                                                   // standard apple trees in rows twelve metres apart, a hedge round them where no house or lane closes them
        if ((V[i - 1] !== ORCHARD || V[i + 1] !== ORCHARD || V[i - N] !== ORCHARD || V[i + N] !== ORCHARD) && !beside(i, STREET) && !by(i, FARM) && !by(i, GARDEN) && !beside(i, 0)) { if (u < 0.88) put(x, z, 'hedge'); continue; }
        if (z & 1) continue; if (sort(x + off, z + off) === 2) put(x, z, 'tree'); else if ((x & 1) === 0 && sort(x + 1 + off, z + off) !== 2 && u < 0.70) put(x, z, 'bush');
      } else if (v === CHURCHYARD) { if (u < 0.26 && !beside(i, STREET) && !beside(i, PUBLIC)) put(x, z, 'grave'); }
      else if (v === GARDEN) {                                                    // toward the lane a clipped hedge or a paling, whole runs of it; bean rows and a fruit tree behind
        if (beside(i, STREET)) { n = clump(x, z, 6, 33); if (n < 0.34 && u < 0.92) put(x, z, 'hedge'); else if (n > 0.72 && u < 0.92) put(x, z, 'fence'); }
        else if (u < 0.020) put(x, z, 'tree'); else if (u < 0.045) put(x, z, 'bush');
      } else if (v === BALLAST) { if (u < 0.010) put(x, z, u < 0.004 ? 'logstack' : 'crate'); }
      else if (v === BANK) { if (u < 0.004) put(x, z, 'bush'); }
      else if (v === FARM) { if (beside(i, STREET) || beside(i, 0)) continue; if (u < 0.020) put(x, z, 'haystack'); else if (u < 0.032) put(x, z, 'cart'); else if (u < 0.044) put(x, z, 'logstack'); else if (u < 0.056) put(x, z, 'crate'); else if (u < 0.080) put(x, z, 'bush'); }
      else if (v === HAY || v === PASTURE) { if (u < 0.0012) put(x, z, v === HAY ? 'tree' : 'oak'); else if (u > 0.9988) put(x, z, 'bush'); }
      else if (v === STUBBLE) { if (u < 0.0011) put(x, z, 'haystack'); }
    }
    sow(c, C, off);
  }

  // ---- the country past the edge is the city maps' shared one (CM.past, asked for by `edge` in the lay below) ---------------------------
  var quietly = function (f) { if (window.cosmeticScope) window.cosmeticScope(f); else f(); };
  if (CM.railway && window.document) {
    var tracks_ = CM.railway; CM.railway = function (S) {
      var mine = CM.live && CM.live.key === KEY && S.lod122, L2 = window.Landmarks122, ga = L2 && L2.groundAt;
      if (mine && ga) L2.groundAt = function (T, x, z) { return T.heightAt(x, z); };      // the rails run on over the decks, not down into the water that is drawn under them
      try { tracks_.call(CM, S); } finally { if (mine && ga) L2.groundAt = ga; }
      if (mine) quietly(function () { crowns(S); });
    };
  }


  // ---- drawn over the houses of the plan: the mill's upper works, St Lambert's with its tower, buttresses and tall windows, the quays ----------------
  /** the houses' own colours, for the houses' own material (a bare one has no sky in it: the tower stood there black). A short normal is that material's word for a plain face: only the brick is laid in courses */
  var TAR = [0.150, 0.132, 0.112], WOOD = [0.36, 0.30, 0.22], PALE = [0.80, 0.78, 0.72], SLATE_ = [0.200, 0.215, 0.240], BRICK = [0.353, 0.157, 0.078], STONE = [0.52, 0.49, 0.44], GLASS = [0.060, 0.070, 0.085], COPING = [0.250, 0.245, 0.228], PAVED = [0.165, 0.156, 0.142]; BRICK.laid = true;
  /** the mill on its brick base (the sheets have only its sign, `Km`: a smock mill is the usual kind here, the shape a GUESS), its sails at rest and square to the south-west. Drawn only: what stops a man or a round
   *  is the house under it. Metres; one mesh */
  function works(S, C, off, at, mat, trash, rw) {
    var P = [], NN = [], Q = [], I = [], quad = function (A, B, D, E, c) { var e = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], g = [E[0] - B[0], E[1] - B[1], E[2] - B[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = (Math.hypot(n[0], n[1], n[2]) || 1) * (c.laid ? 1 : 1.43), k = P.length / 3;
      [A, B, D, E].forEach(function (p) { P.push(p[0], p[1], p[2]); NN.push(n[0] / l, n[1] / l, n[2] / l); Q.push(c[0], c[1], c[2]); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    /** a tower of `n` sides from radius r0 at y0 to r1 at y1 */
    var tower = function (o, n, r0, y0, r1, y1, c, t) { for (var k = 0; k < n; k++) { var a = (k + 0.5) / n * 6.2832 + (t || 0), b = (k + 1.5) / n * 6.2832 + (t || 0), p = function (r, y, w) { return [o[0] + Math.cos(w) * r / 4, o[1] + y / 4, o[2] - Math.sin(w) * r / 4]; }; quad(p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a), c); } };
    /** a box along an arm of the sails: u along it, v across, w toward the wind */
    var bar = function (o, a, u0, u1, v0, v1, w0, w1, c) { var ca = Math.cos(a), sa = Math.sin(a), p = function (u, v, w) { return [o[0] + (u * ca - v * sa) / 4, o[1] + (u * sa + v * ca) / 4, o[2] + w / 4]; }, q = [p(u0, v0, w0), p(u1, v0, w0), p(u1, v1, w0), p(u0, v1, w0), p(u0, v0, w1), p(u1, v0, w1), p(u1, v1, w1), p(u0, v1, w1)];
      [[4, 5, 6, 7], [1, 0, 3, 2], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]].forEach(function (f) { quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], c); }); };
    var top = function (gx, gz, f) { var y = S.floorY(gx + off, gz + off, 0); return y + f * (S.floorY(gx + off, gz + off, 1) - y); };
    var m = C.D.mill;
    if (m && S.mask[(m[1] + off) * GRID + m[0] + off]) {
      var w = at(m[0] + 1, m[1] + 1), y = top(m[0], m[1], 2), o = [w[0], y, w[1]]; tower(o, 8, 4.7, 0, 4.5, 1.1, PALE); tower(o, 8, 4.5, 1.1, 2.75, 10.2, TAR); tower(o, 8, 3.1, 10.2, 3.0, 11.2, PALE); tower(o, 8, 3.0, 11.2, 1.5, 13.3, TAR); tower(o, 8, 1.5, 13.3, 0.02, 13.9, TAR);
      var hub = [w[0], y + 12.1 / 4, w[1]]; bar(hub, 0, -0.35, 0.35, -0.35, 0.35, 0, 4.6, WOOD);
      for (var k = 0; k < 4; k++) { var a = Math.PI / 4 + k * Math.PI / 2; bar(hub, a, 0, 11.8, -0.17, 0.17, 4.1, 4.4, WOOD); bar(hub, a, 2.4, 11.8, -0.62, -0.17, 4.2, 4.26, PALE); bar(hub, a, 2.4, 11.8, 1.86, 1.98, 4.2, 4.3, WOOD); bar(hub, a, 2.4, 11.8, 0.98, 1.08, 4.2, 4.3, WOOD); for (var j = 0; j < 9; j++) bar(hub, a, 2.4 + j * 1.165, 2.52 + j * 1.165, 0.17, 1.98, 4.2, 4.3, WOOD); }
    }
    // the harbour's quays along their own line, a brick wall with a stone edge and the paving behind it: cut by cells of six metres they were a saw
    (C.D.quay || []).forEach(function (q) {
      var n = q.length / 2, p = [], i, y1 = C.D.quayh * HSCALE + 0.012, y0 = S.terrain.waterY - 0.4, nx = [], nz = [], at_ = function (i, o, y) { return [p[i][0] + nx[i] * o / 4, y, p[i][1] + nz[i] * o / 4]; };
      for (i = 0; i < n; i++) p.push(at(q[i * 2], q[i * 2 + 1]));
      for (i = 0; i < n; i++) { var a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; nx.push(-dz / l); nz.push(dx / l); }      // the water on the left hand of the line, the land on its right
      for (i = 0; i + 1 < n; i++) { quad(at_(i + 1, 0, y0), at_(i, 0, y0), at_(i, 0, y1 + 0.02), at_(i + 1, 0, y1 + 0.02), BRICK); quad(at_(i, 0, y1 + 0.02), at_(i, 0.55, y1 + 0.02), at_(i + 1, 0.55, y1 + 0.02), at_(i + 1, 0, y1 + 0.02), COPING); quad(at_(i, 0.55, y1), at_(i, 6.2, y1), at_(i + 1, 6.2, y1), at_(i + 1, 0.55, y1), PAVED); }
    });
    C.D.publics.forEach(function (p) { if (p.plan === 'nave') church(S, p, off, at, top, quad, tower); });
    if (!P.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeBoundingSphere();
    var M = new THREE.Mesh(g, mat); M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); trash.push(g); rw.add(M);
  }
  /** A CHURCH on its plain walls: tall windows with stone frames, buttresses between them, and for St Lambert's what the photograph of 1 September 1939 shows (NIMH 080009): a transept with its two gables, a spirelet over the
   *  crossing, a heavy square front tower with turrets and a slender spire on the western one. Heights off the picture: a GUESS. Cells along x and z, metres up from the floor */
  function church(S, p, off, at, top, quad, tower) {
    var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, n = 0, i, k; for (i = 0; i < p.runs.length; i += 3) { z0 = Math.min(z0, p.runs[i]); z1 = Math.max(z1, p.runs[i]); x0 = Math.min(x0, p.runs[i + 1]); x1 = Math.max(x1, p.runs[i + 1] + p.runs[i + 2] - 1); n += p.runs[i + 2]; } x1++; z1++;
    var y0 = top(x0, z0, 0), ye = top(x0, z0, p.f), he = (ye - y0) * 4, pt = function (gx, m, gz) { var q = at(gx, gz); return [q[0], y0 + m / 4, q[1]]; }, big = n >= 40, M = window.Structures, W = M.WALL_TH * 0.5 / TILE + 0.008, rise = (x1 - x0) / 2 * M.MATS[M.M_PANTILE].rise * 4;
    /** four points [along, up] on a wall: 0 the west one, 1 the east one, 2 the north one, `o` cells out from it */
    var on = function (s, q, o, c) { var f = q.map(function (v) { return s === 0 ? pt(x0 - W - o, v[1], v[0]) : s === 1 ? pt(x1 + W + o, v[1], v[0]) : pt(v[0], v[1], z0 - W - o); }); if (s) f = [f[1], f[0], f[3], f[2]]; quad(f[0], f[1], f[2], f[3], c); };
    var arch = function (s, u, a, m0, m1, m2, o, c) { var b = 0.7 * a, h = m1 + 0.6 * (m2 - m1); on(s, [[u - a, m0], [u + a, m0], [u + a, m1], [u - a, m1]], o, c); on(s, [[u - a, m1], [u + a, m1], [u + b, h], [u - b, h]], o, c); on(s, [[u - b, h], [u + b, h], [u, m2], [u, m2]], o, c); };
    var pane = function (s, u, a, m0, m1, m2) { arch(s, u, a + 0.05, m0 - 0.3, m1, m2 + 0.5, 0, STONE); arch(s, u, a, m0, m1, m2, 0.008, GLASS); on(s, [[u - 0.012, m0], [u + 0.012, m0], [u + 0.012, m1 + 0.7 * (m2 - m1)], [u - 0.012, m1 + 0.7 * (m2 - m1)]], 0.014, STONE); };
    var block = function (a, b, c, d, m, t, col) { var q = [[a, b], [a, d], [c, d], [c, b]], f = function (j, h) { return pt(q[j & 3][0], h, q[j & 3][1]); }; for (var j = 0; j < 4; j++) quad(f(j, m), f(j + 1, m), f(j + 1, t[(j + 1) & 3]), f(j, t[j]), col); quad(f(0, t[0]), f(1, t[1]), f(2, t[2]), f(3, t[3]), col); };
    var tz = z0 + 4, xm = (x0 + x1) / 2, lo = he - 2.8, hi = he - 1.3, r = 0.17 + W;
    if (!big) {                                                                   // the small Reformed church: round-headed windows, a turret on its front
      for (k = z0; k < z1; k++) for (i = 0; i < 2; i++) pane(i, k + 0.5, 0.15, 2.0, 4.1, 5.0);
      var f_ = at(xm, z1 - 0.4), o_ = [f_[0], ye + rise / 4, f_[1]]; tower(o_, 4, 1.9, -2.2, 1.9, 2.6, PALE, Math.PI / 2); tower(o_, 4, 2.2, 2.6, 0.02, 8.4, SLATE_, Math.PI / 2); return;
    }
    for (k = z0; k < z1 - 2; k++) for (i = 0; i < 2; i++) { if (k !== tz - 1 && k !== tz) pane(i, k + 0.5, 0.17, 3.4, he - 4.0, he - 1.9); if (k > z0 && k !== tz) { var e_ = i ? x1 : x0; if (i) block(e_ + W, k - 0.075, e_ + r, k + 0.075, -0.3, [hi, hi, lo, lo], BRICK); else block(e_ - r, k - 0.075, e_ - W, k + 0.075, -0.3, [lo, lo, hi, hi], BRICK); } }
    for (k = x0; k < x1; k++) pane(2, k + 0.5, 0.17, 3.4, he - 4.0, he - 1.9); for (k = x0 + 1; k < x1; k++) block(k - 0.075, z0 - r, k + 0.075, z0 - W, -0.3, [lo, hi, hi, lo], BRICK);
    // the transept: a cross roof as high as the nave's, a gable at each end with one great window
    var e = he - 0.15, a_ = x0 - 0.06, b_ = x1 + 0.06, za = tz - 1.05, zb = tz + 1.05, up = he + rise; quad(pt(b_, e, za), pt(a_, e, za), pt(a_, up, tz), pt(b_, up, tz), SLATE_); quad(pt(a_, e, zb), pt(b_, e, zb), pt(b_, up, tz), pt(a_, up, tz), SLATE_);
    for (i = 0; i < 2; i++) { on(i, [[tz - 1, he - 0.4], [tz + 1, he - 0.4], [tz, up - 0.4], [tz, up - 0.4]], 0.006, BRICK); pane(i, tz, 0.36, 3.4, he + 0.4, he + 4.6); }
    var w = at(xm, tz), c = [w[0], ye + rise / 4, w[1]]; tower(c, 8, 1.4, -2, 1.3, 3.2, SLATE_); tower(c, 8, 1.6, 3.2, 0.02, 14, SLATE_);
    // the front tower: its face flush with the front wall, the turrets on its corners down to the ground
    w = at(xm, z1 + W - 5.2 / 6); var o = [w[0], ye, w[1]]; tower(o, 4, 7.4, -7, 7.4, 16.5, BRICK, Math.PI / 2); tower(o, 4, 7.8, 16.5, 7.8, 17.4, STONE, Math.PI / 2); tower(o, 4, 7.1, 17.4, 0.02, 23.0, SLATE_, Math.PI / 2);
    for (k = 0; k < 4; k++) { var t = Math.PI / 4 + k * Math.PI / 2, q = [o[0] + Math.cos(t) * 7.2 / 4, ye, o[2] - Math.sin(t) * 7.2 / 4], s = k === 1, g = s ? 1.9 : 1.25, h = s ? 21 : 18.6; tower(q, 8, g, -he - 0.3, g, h, BRICK); tower(q, 8, g + 0.15, h, g + 0.15, h + 0.5, STONE); tower(q, 8, g + 0.1, h + 0.5, 0.02, s ? 37 : 24, SLATE_); }
  }
  /** once a load, when the far country is drawn (src_beyond.js): not a part of the fight */
  function crowns(S) {
    var L = S.lod122, g = window.game, C = CM.live && CM.live.C, off = CM.live && CM.live.off; if (!L || !L.rw || L.rw._crowned || !C || !g || !g.terrain || !window.THREE) return; var rw = L.rw; rw._crowned = true;
    var trash = [], mat = S.mat;                                                          // the houses' own: sky in the shade, courses on the brick
    var at = function (gx, gz) { return [cellCenter(0) + (gx + off - 0.5) * TILE, cellCenter(0) + (gz + off - 0.5) * TILE]; };
    works(S, C, off, at, mat, trash, rw);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); trash.forEach(function (o) { o.dispose(); }); }; rw.geometry.addEventListener('dispose', gone);
  }

  // ---- lock 4 with its drawbridge, the railway's swing bridge: models on cells the map has laid (`drawOnly`: what stops or carries a man is the ground's) -------------------
  /** THE LOCK. Chamber about 68 m long, 7.0-7.6 m wide at its heads and wider between them, one steel leaf of about 8.5 m over the lower head, its two posts about 8 m high on the south-west bank with two
   *  tapering balance beams and back stays, a plain railing of three bars: read by LANDMARKS2 off a photograph of 19 September 1936 (Nationaal Archief, CC BY-SA 3.0 nl) and an air photograph
   *  (NIMH 043191), both looked at only (.claude/wip122/landmarks2/NOTES.md). The leaf is 6.8 m wide here, 4.7 in truth, or men on the outer cells would walk on air. Gates, colours: a GUESS.
   *  THE SWING BRIDGE of 1873: sheet and air photograph give its place and its length; a pier in midstream under two plate girders, higher over the pier, with a footway on either side: a GUESS.
   *  Local metres: z + toward the town, x + toward the lower pound, y over the water. */
  var BRICK_ = [0.40, 0.165, 0.095], STONE_ = [0.52, 0.50, 0.45], PAVE_ = [0.30, 0.225, 0.185], PAINT_ = [0.70, 0.70, 0.66], IRON_ = [0.20, 0.225, 0.215], PLANK_ = [0.36, 0.31, 0.24], OAK_ = [0.27, 0.21, 0.15], RAIL_ = [0.33, 0.29, 0.26];
  function seat_(r, T) { Landmarks122.REG.moltke_bridge.seat(r, T); }             // how high the deck lies over the water; and the cells under it are drawn as the water beside them
  /** the lock: the ground of the plan rises to its bank within the chamber's own width; every corner of it nearer than eight metres to the middle line is drawn under water and the next ones just over it (its paving and its lawn cover the rest) */
  function seatLock(r, T) {
    if (!r._lowered) { var L = Landmarks122, W = CM.live && CM.live.off || 0, way = [[-571, -833], [-601, -781], [-612, -764], [-624, -743]].map(function (p) { return [gx_(p[0]) + W, gz_(p[1]) + W]; }), G = GRID, out = [], x, z, i;
      var from = function (px, pz) { var best = 1e9; for (var k = 0; k + 1 < way.length; k++) { var a = way[k], b = way[k + 1], dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz))); best = Math.min(best, Math.hypot(a[0] + dx * u - px, a[1] + dz * u - pz)); } return best * 6; };
      var wl = T.waterY / HSCALE; for (z = Math.floor(way[3][1]) - 3; z < way[0][1] + 3; z++) for (x = Math.floor(way[3][0]) - 3; x < way[0][0] + 3; x++) { i = z * G + x; var d = from(x + 0.5, z + 0.5); if (d < 10 && T.h[i] > wl - 0.25) out.push(d < 8 ? [i, wl - (d < 4.5 ? 0.35 : 0.08), 1] : [i, wl + 0.15, 0]); }
      L.low = (L.low || []).concat(out); }
    seat_(r, T);
  }
  /** three bars on thin posts from (x0, z0) to (x1, z1); far off one */
  function bars(G, lod, x0, z0, x1, z1, y, c) {
    var L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.6)), i;
    (lod > 1 ? [1.05] : lod ? [0.6, 1.08] : [0.42, 0.76, 1.08]).forEach(function (h) { G.bar([x0, y + h, z0], [x1, y + h, z1], 0.07, h > 1 ? 0.1 : 0.06, c); });
    if (lod < 2) for (i = 0; i <= n; i += lod + 1) { var x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; G.box(x - 0.045, y, z - 0.045, x + 0.045, y + 1.1, z + 0.045, c, 31); }
  }
  /** a beam along z, `w` wide about x, its outline [[z, bottom, top], ...] */
  function beam(G, x, w, P, c) {
    var l = x - w / 2, q = x + w / 2, i, a, b;
    for (i = 0; i + 1 < P.length; i++) { a = P[i]; b = P[i + 1];
      G.quad([l, a[1], a[0]], [l, b[1], b[0]], [l, b[2], b[0]], [l, a[2], a[0]], c); G.quad([q, b[1], b[0]], [q, a[1], a[0]], [q, a[2], a[0]], [q, b[2], b[0]], c);
      G.quad([l, b[2], b[0]], [q, b[2], b[0]], [q, a[2], a[0]], [l, a[2], a[0]], c); G.quad([l, a[1], a[0]], [q, a[1], a[0]], [q, b[1], b[0]], [l, b[1], b[0]], c); }
    a = P[0]; b = P[P.length - 1]; G.quad([q, a[1], a[0]], [l, a[1], a[0]], [l, a[2], a[0]], [q, a[2], a[0]], c); G.quad([l, b[1], b[0]], [q, b[1], b[0]], [q, b[2], b[0]], [l, b[2], b[0]], c);
  }
  function lockParts(r) {
    var d = r.deck, out = 14.6, two = [-1, 1], GRASS_ = [0.175, 0.205, 0.075];
    return [['lock', function (G, lod) {
      G.push(6, 0, 6);
      // the walls: heads and chamber, brick with a stone edge, paved behind; [from, to, half the opening]
      [[-9.5, 7.5, 3.7], [-52, -9.5, 5.2], [-63, -52, 3.7]].forEach(function (w) { two.forEach(function (s) {
        var a = s * w[2], b = s * out, z0 = Math.min(a, b), z1 = Math.max(a, b), e = s * (w[2] + 0.6);
        G.box(w[0], -1.6, z0, w[1], d - 0.06, z1, { c: BRICK_, top: PAVE_ }, 31); if (w[2] > 4) G.deck(function () { var p = Math.min(s * 8.6, b), q = Math.max(s * 8.6, b); G.quad([w[0], d - 0.03, q], [w[1], d - 0.03, q], [w[1], d - 0.03, p], [w[0], d - 0.03, p], GRASS_); });
        G.box(w[0], d - 0.34, Math.min(a - s * 0.04, e), w[1], d + 0.02, Math.max(a - s * 0.04, e), STONE_, 31);
      }); });
      // the road over the lower head's walls, up to where the ground carries it
      two.forEach(function (s) { var a = s * 4.1, b = s * 13, z0 = Math.min(a, b), z1 = Math.max(a, b); G.deck(function () { G.quad([-5.4, d + 0.03, z1], [5.4, d + 0.03, z1], [5.4, d + 0.03, z0], [-5.4, d + 0.03, z0], PAVE_); }); });
      // the gates: two leaves each, their point toward the upper pound, a plank to walk on and a bar to hold
      [-6.4, -56].forEach(function (x) { two.forEach(function (s) {
        var a = [x, 0, s * 3.75], b = [x - 1.6, 0, 0], at = function (p, y) { return [p[0], y, p[2]]; }, y0 = -1.4, y1 = d - 0.55;
        G.bar(at(a, (y0 + y1) / 2), at(b, (y0 + y1) / 2), 0.34, y1 - y0, OAK_); G.bar(at(a, y1 + 0.06), at(b, y1 + 0.06), 0.8, 0.09, PLANK_);
        G.bar(at(a, y1 + 1.05), at(b, y1 + 1.05), 0.07, 0.09, PAINT_); if (lod < 2) for (var k = 0; k <= 3; k++) { var u = k / 3, p = [a[0] + (b[0] - a[0]) * u, a[2] * (1 - u)]; G.box(p[0] - 0.05, y1, p[1] - 0.05, p[0] + 0.05, y1 + 1.06, p[1] + 0.05, PAINT_, 31); }
      }); });
      // timber before the lower head, and stone posts along the walls
      if (lod < 2) { two.forEach(function (s) { for (var k = 0; k < 4; k++) G.frustum(9 + k * 3.1, s * (3.9 + k * 0.75), -1.5, 1.5 - k * 0.12, 0.2, 0.18, lod ? 5 : 8, OAK_, 0, 1); G.bar([8.6, 0.95, s * 3.8], [18.8, 0.75, s * 6.2], 0.16, 0.24, OAK_); });
        two.forEach(function (s) { for (var x = -48; x < -10; x += 9) G.frustum(x, s * 6.4, d - 0.06, d + 0.62, 0.17, 0.14, 6, STONE_, 0, 1); }); }
      G.pop();
    }], ['drawbridge', function (G, lod) {
      G.push(6, 0, 6); var W = 3.4, L = 4.35, zp = -L - 0.75, top = d + 7.9, i;
      // the leaf: planks on two girders
      G.box(-W, d - 0.16, -L, W, d + 0.05, L, IRON_, 47); G.deck(function () { var n = lod > 1 ? 1 : lod ? 6 : 13; for (i = 0; i < n; i++) { var a = -L + 2 * L * i / n, b = -L + 2 * L * (i + 1) / n, k = 0.88 + 0.24 * hsh(i, 3, 5); G.quad([-W, d + 0.06, b], [W, d + 0.06, b], [W, d + 0.06, a], [-W, d + 0.06, a], [PLANK_[0] * k, PLANK_[1] * k, PLANK_[2] * k]); } });
      if (lod < 2) two.forEach(function (s) { G.box(s * 2.5 - 0.14, d - 0.72, -L, s * 2.5 + 0.14, d - 0.16, L, IRON_, 47); });
      two.forEach(function (s) {
        bars(G, lod, s * W, -L, s * W, L, d + 0.05, PAINT_); if (lod < 2) { bars(G, lod, s * 4.9, zp - 0.5, s * 5.6, zp - 6.5, d, PAINT_); bars(G, lod, s * (W + 0.2), L + 0.3, s * 5.6, L + 6, d, PAINT_); }
        // post, brace and stay
        G.box(s * 4.05 - 0.24, d - 0.05, zp - 0.24, s * 4.05 + 0.24, top, zp + 0.24, PAINT_, 31); G.box(s * 4.05 - 0.45, d - 0.05, zp - 0.45, s * 4.05 + 0.45, d + 0.5, zp + 0.45, STONE_, 31);
        G.bar([s * 4.05, top - 1.7, zp], [s * 2.5, top - 0.35, zp], 0.2, 0.2, PAINT_); G.bar([s * 4.05, top - 0.5, zp], [s * 4.05, d, zp - 5.4], 0.2, 0.2, PAINT_);
        // the balance beam, and the rods it holds the leaf by
        beam(G, s * 3.2, 0.34, [[zp - 7.4, top + 0.05, top + 0.85], [zp, top + 0.05, top + 0.75], [L - 0.5, top + 0.18, top + 0.48]], PAINT_); G.bar([s * 3.2, top + 0.2, L - 0.8], [s * W, d + 0.1, L - 0.8], 0.09, 0.09, IRON_);
      });
      G.box(-4.35, top - 0.42, zp - 0.24, 4.35, top + 0.04, zp + 0.24, PAINT_, 63); G.bar([-3.2, top + 0.33, L - 0.7], [3.2, top + 0.33, L - 0.7], 0.2, 0.24, PAINT_); G.box(-3.4, top - 0.35, zp - 7.9, 3.4, top + 0.95, zp - 6.7, IRON_, 63);
      G.pop();
    }]];
  }
  function swingParts(r) {
    var d = r.deck, two = [-1, 1], L = 14.6;
    return [['span', function (G, lod) {
      G.push(6, 0, 15); var i, n, z;
      // the banks' walls and the round pier
      two.forEach(function (s) { var a = s * (L - 0.2), b = s * (L + 3.4), c = s * (L + 1.0); G.box(-5.6, -1.8, Math.min(a, b), 5.6, d - 1.15, Math.max(a, b), { c: BRICK_, top: STONE_ }, 31); G.box(-5.6, d - 1.2, Math.min(c, b), 5.6, d - 0.07, Math.max(c, b), { c: BRICK_, top: STONE_ }, 31); });
      n = lod > 1 ? 8 : lod ? 12 : 20; G.frustum(0, 0, -1.8, d - 1.55, 3.1, 2.9, n, BRICK_, 0, 0); G.frustum(0, 0, d - 1.6, d - 1.35, 3.15, 3.15, n, STONE_, 0, 1); G.frustum(0, 0, d - 1.35, d - 1.0, 2.35, 2.35, n, IRON_, 0, 0);
      // two plate girders, higher over the pier; the floor between them, sleepers and rails
      var P = [[-L, d - 0.95, d + 0.75], [-L * 0.55, d - 1.0, d + 1.05], [-2.6, d - 1.0, d + 1.95], [2.6, d - 1.0, d + 1.95], [L * 0.55, d - 1.0, d + 1.05], [L, d - 0.95, d + 0.75]], top = function (z) { for (var k = 0; k + 1 < P.length; k++) if (z <= P[k + 1][0]) return P[k][2] + (P[k + 1][2] - P[k][2]) * (z - P[k][0]) / (P[k + 1][0] - P[k][0]); return P[5][2]; };
      two.forEach(function (s) {
        beam(G, s * 2.35, 0.12, P, IRON_); beam(G, s * 2.35, 0.42, P.map(function (p) { return [p[0], p[2] - 0.02, p[2] + 0.07]; }), IRON_);
        if (lod < 1) for (z = -L + 0.7; z < L; z += 1.45) G.box(s * 2.35 - 0.17, d - 0.95, z - 0.05, s * 2.35 + 0.17, top(z), z + 0.05, IRON_, 15);
        // the footway on its brackets
        var a = s * 2.6, b = s * 5.0; G.box(Math.min(a, b), d - 0.2, -L, Math.max(a, b), d - 0.04, L, PLANK_, 63); if (lod < 2) for (z = -L + 1.2; z < L; z += 2.9) G.bar([s * 2.4, d - 0.9, z], [s * 4.8, d - 0.22, z], 0.1, 0.12, IRON_); bars(G, lod, s * 4.92, -L, s * 4.92, L, d - 0.04, IRON_);
      });
      G.box(-2.3, d - 0.35, -L, 2.3, d - 0.1, L, { c: IRON_, top: OAK_ }, 63); if (lod < 1) for (z = -L + 0.3; z < L; z += 0.72) G.box(-1.3, d - 0.1, z - 0.12, 1.3, d + 0.0, z + 0.12, OAK_, 31);
      two.forEach(function (s) { G.box(s * 0.75 - 0.05, d - 0.1, -L, s * 0.75 + 0.05, d + 0.14, L, RAIL_, 31); });
      // piles that keep a barge off the pier and the open span
      if (lod < 2) [[5.2, 3.6], [5.2, -3.6], [-5.2, 3.6], [-5.2, -3.6], [8.6, 0], [-8.6, 0]].forEach(function (p, k) { for (i = 0; i < 3; i++) G.frustum(p[0] + Math.cos(i * 2.1 + k) * 0.42, p[1] + Math.sin(i * 2.1 + k) * 0.42, -1.6, 1.9, 0.2, 0.15, lod ? 5 : 8, OAK_, 0, 1); });
      G.pop();
    }]];
  }
  /** into the register, once a page, when the map is first laid */
  function models() {
    var L = window.Landmarks122; if (!L || !L.define || !L.REG || !L.REG.moltke_bridge || L.REG.veghel_drawbridge) return;
    L.define('veghel_drawbridge', { name: 'Lock 4 and its drawbridge', city: 'veghel', w: 2, d: 2, h: 13, bridge: true, reach: 14, fig: { leaf: 8.5, posts: 8, chamber: 68 }, seat: seatLock, parts: lockParts, lodAt: [0, 14, 60] });
    L.define('veghel_swingbridge', { name: 'The railway bridge over the canal', city: 'veghel', w: 2, d: 5, h: 6, bridge: true, reach: 5, fig: { note: 'a swing bridge; its shape a guess' }, seat: seat_, parts: swingParts, lodAt: [0, 14, 60] });
  }
  /** THE BRIDGES OVER THE AA and the small one at the harbour's mouth lie along the grid and are the game's own (assets/bridges120.js): masonry for the road, iron for the railway, timber at the harbour. The two over the canal
   *  lie across it and are models of this file (src `models`), road and track under them the ground's own. Laid with the ground: a deck is a rule of the fight. */
  function decks(c, C, off) {
    var B = window.Bridges120, g = window.game; if (!B || !g || !B.on || !B.on(g) || !B.register || !B._ensure) return;
    C.D.decks.forEach(function (d) {
      if (!d.kind || !d.c.length) return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, x, z; d.c.forEach(function (i) { x = i % N; z = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
      for (z = z0; z <= z1; z++) for (x = x0; x <= x1; x++) { var q = (z + off) * c.G + x + off; c.T.h[q] = d.h; if (c.T.type[q] === TYPE.water) c.T.type[q] = d.rail ? TYPE.gravel : TYPE.cobble; }
      var nz = z1 - z0 > x1 - x0, s = nz ? [z0, z1, x0, x1] : [x0, x1, z0, z1];                                                                                                              // the way across is the longer way
      B._ensure(g); B.register(g, { kind: d.kind, ax: nz ? 'z' : 'x', s0: s[0] + off, s1: s[1] + off, c0: s[2] + off, c1: s[3] + off, lo: s[2] + off, hi: s[3] + off, site: false });
    });
  }
  /** A building's roof takes its colour from its number (`ROOF_LOOK`, `PAN_LOOK` in assets/structures.js): the churches get slate, the rest red tiles, and none the pale grey of lichen. And no shutters on a church, a convent or a
   *  works (`CM.BARE`, by the same number); a church's walls are plain, its tall windows are drawn on them (`church`) */
  function number(S, p, off) {
    var nave = p.plan === 'nave', want = nave ? [3] : [2, 3], G = GRID, M = window.Structures, q = [], i, k, e, L; for (i = 0; i < p.runs.length; i += 3) for (k = 0; k < p.runs[i + 2]; k++) q.push((p.runs[i] + off) * G + p.runs[i + 1] + off + k);
    var b = S.bid[q[0]]; if (!b) return; for (i = 0; i < 255; i++) { k = 1 + (b - 1 + i) % 255; if (want.indexOf((k * 2654435761 >>> 7) % 6) >= 0) break; } q.forEach(function (j) { if (S.bid[j] === b) S.bid[j] = k; });
    if (CM.BARE && (nave || p.f > 1)) (CM.BARE[KEY] || (CM.BARE[KEY] = {}))[k] = 1;
    if (nave) q.forEach(function (j) { for (L = 1; L < p.f; L++) for (e = 0; e < 4; e++) { var x = j % G, z = (j / G) | 0, m = S.wallMat(x, z, L, e); if (m && S.wallKind(x, z, L, e) === M.K_WINDOW) S.setWall(x, z, L, e, m, M.K_SOLID); } });
  }
  /** THE LARGE ROOFS (after Son's). The pipeline lets four cells in a hundred fall in even where nothing has been hit, and its hips leave slots where two slopes meet: here an outline has one ridge along its longer side, each
   *  strip of it from its own eaves to its own ridge, and a church the high slate roof of its nave. The dice are thrown all the same, so the doors stay where they were */
  function roof(S, cells, on, f, style, gone, r_) {
    var M = window.Structures, G = GRID, nave = NOW && NOW.plan === 'nave', x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, i; for (i = 0; i < cells.length; i += 2) { r_(); x0 = Math.min(x0, cells[i]); x1 = Math.max(x1, cells[i]); z0 = Math.min(z0, cells[i + 1]); z1 = Math.max(z1, cells[i + 1]); }
    for (i = 0; i < cells.length; i += 2) {
      var a = cells[i], b = cells[i + 1], k = b * G + a, long = x1 - x0 >= z1 - z0, u = long ? G : 1, p = 0, q = 0; while (on[k - (p + 1) * u]) p++; while (on[k + (q + 1) * u]) q++;
      S.setRoof(a, b, f - 1, nave ? M.M_PANTILE : M.M_TILE, p === q ? (long ? M.R_RIDGE_X : M.R_RIDGE_Z) : long ? (p < q ? 1 : 3) : (p < q ? 4 : 2), Math.min(4, p, q));
    }
  }
  var NOW = null;                                                                 // the large building being laid
  /** the foot of the quays: a corner of the ground hardly behind the wall came down into the harbour as a heap of earth; drawn under the water it is hidden by the paving */
  function foot(c, C, off) {
    var L = window.Landmarks122, wl = C.D.water, seen = {}, out = []; if (!L || !C.D.quay) return;
    C.D.quay.forEach(function (q) { for (var i = 2; i < q.length; i += 2) { var ax = q[i - 2], az = q[i - 1], dx = q[i] - ax, dz = q[i + 1] - az, l = dx * dx + dz * dz || 1;
      for (var z = Math.floor(Math.min(az, az + dz)) - 1; z <= Math.max(az, az + dz) + 1; z++) for (var x = Math.floor(Math.min(ax, ax + dx)) - 1; x <= Math.max(ax, ax + dx) + 1; x++) { var k = z * N + x; if (seen[k] || C.kind[k] === WATER) continue; var u = Math.max(0, Math.min(1, ((x + 0.5 - ax) * dx + (z + 0.5 - az) * dz) / l)); if (Math.hypot(ax + dx * u - x - 0.5, az + dz * u - z - 0.5) * 6 < 2.3) { seen[k] = 1; out.push([(z + off) * c.G + x + off, wl - 0.05, 1]); } } } });
    L.low = (L.low || []).concat(out);
  }
  function lay(c) {
    var C = open(); if (!C) { console.warn('Veghel: no data (assets/maps/veghel122.data.js, built by tools/citymap122/veghel)'); return; }
    models(); C.main = C.main0 || (C.main0 = C.main); MILL = C.D.mill; var REG = window.Landmarks122 && Landmarks122.REG || {}; if (!C.D.marks0) C.D.marks0 = C.D.landmarks || []; C.D.landmarks = C.D.marks0.filter(function (q) { return REG[q.id]; });
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, publicOne: CM.publicOne, _roof: CM._roof }; HOUSE = CM.house; CM._roof = roof; CM.publicOne = function (S, p, off, r_) { NOW = p; try { was.publicOne.call(CM, S, p, off, r_); } finally { NOW = null; } number(S, p, off); }; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY, { edge: true }); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_);
    c.T._dryEdge122 = c.T._dryWay122 = c.T._dryShove122 = window.game && window.game.mapDef;      // nobody walks off a deck, a quay or a bank into the water (`Unit._dryStep122`), and nobody is shoved off one (`Unit._footPassAt`); without it 44 of 91 dead of one battle had drowned
    if (window.document) foot(c, C, off_);
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (U.S. Army), chapters VI to VIII; the 506th Parachute Infantry's own report of operations (facts only). What each says, and where they
  // differ: .claude/wip122/veghel/NOTES.md. Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  /** the seven of a battle that has no use for some of them: { tag it replaces: [tag, name, x, y] }, metres of the plan */
  var FLAGSBUT = function (sw) { return function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { var n = sw[q[0]]; if (n) o.flag(gx_(n[2]) / N, gz_(n[3]) / N, n[1], { tag: n[0], r: 1.2 }); else o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); }; };
  var G9 = ['gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren'], V9 = ['gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks'], P5 = ['uspara', 'uspara', 'uspara', 'uspara', 'uspara'];
  var EAST = r(1084, -1010, 1236, -690), WEST = r(-1236, -740, -985, -440), NORTH = r(-1236, 430, -960, 720);
  var base = {
    name: 'Veghel 1944 — to scale', era: 'Market Garden', seed: 22944, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.34, damp122: true, rake122: true, ready: false,
    serves122: ['market122:veghel'], days122: [5, 9],                             // the campaign's days (0 = the 17th): when the Germans come for the road
    wrecks122: [],
    credits: 'Laid on the 1:25,000 sheets of 1940 (Kadaster, Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · hedges and houses compared with air photographs of 1939 (NIMH, CC BY-SA 4.0) · the fighting: U.S. Army official history',
    brief: {
      op: 'MARKET GARDEN', date: '22 September 1944', hour: 13 * 60, clock: 50,
      place: 'Veghel · the canal bridge, the bridge over the Aa and the road between them',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'One road runs from the bridgehead in Belgium to the men at Nijmegen and Arnhem, and this town is on it. Two of the regiment’s battalions went off to Schijndel last night, so one is left here for four bridges. An hour ago trucks came back from the Uden road with holes in them.',
      mission: 'Keep the road. If the canal bridge or the bridge over the Aa is lost or blown, everything north of here stops. Give up fields and farms if you must, and make them pay for every house nearer in. More of us are on the way.',
      intel: 'Tanks and infantry on the Erp road in the east, a good deal of both, some of the tanks Panthers. More infantry with guns coming through the lanes from the side of Schijndel, west of the canal, and they are making for the bridge.',
      history: 'The column from the east cut the road to Uden, but a 57 mm gun set the first Panther on fire at the edge of the town, and it did not get in. In the west the Germans had the canal bridge under direct fire at two o’clock when a company of the 506th and British tanks, just come up to it, stopped them. By evening eight battalions stood in Veghel. The road was open again on the afternoon of the 23rd.',
    },
    hist122: {
      type: 'assault', attacker: 2, clockMin: 50, date: '22 September 1944', key: 'The canal bridge',
      zones: {
        // Ballard's battalion round the town: astride the Uden road, at the fork of the Erp road, the station, the bridge over the Aa and the church, the railway bridge, and a platoon at the canal
        1: [r(880, -480, 1060, -320, true), r(760, -620, 930, -470, true), r(780, 460, 980, 610, true), r(380, -420, 640, -190, true), r(150, 440, 330, 610, true), r(-660, -860, -470, -690, true), r(-120, -380, 90, -180, true)],
        2: [EAST, WEST, NORTH],
      },
      forces: {
        1: { id: 'us_para_44', name: '2nd Battalion, 501st Parachute Infantry', att: { us_57: 1, us_81: 1, us_hmg: 1, us_fo: 1 } },
        2: { id: 'ger_gren_44', name: 'Kampfgruppen Walther and Huber', q: 1, att: { ger_panth: 1, ger_pak40: 1, ger_8cm: 1, ger_smgs: 1 } },
      },
    },
    terrain: lay,
    objectives: FLAGS,
    win: { kind: 'hold', team: 1, flags: ['The canal bridge', 'Bridge over the Aa'], until: 50 * 60,
      win: 'It is getting dark, there are tanks with a white star on both sides of the canal, and the first trucks are asking when they can go on. Tomorrow.',
      lose: 'The road is cut in the one place where nobody can go round. Sixty miles of vehicles are standing still behind it.' },
    deploy: function (o) {
      var d = put_(o);
      // One battalion on the whole town (MacDonald): a company's strength at each end and a platoon at the canal, with three 57 mm guns, of which one burned the first Panther. How many men stood where is BALANCE
      d(1000, -390, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal', 'bazooka'])); d(960, -440, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(930, -400, 1, ['us57mm']);
      d(880, -560, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(850, -590, 1, ['us57mm']); d(790, -500, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      d(850, 520, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal', 'bazooka'])); d(230, 520, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      d(470, -300, 1, ['usofficer', 'usmedic', 'usfo', 'ussmg'].concat(P5, ['uspara', 'usbar'])); d(540, -260, 1, ['usmortar', 'usmortar']);
      d(-550, -760, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal', 'bazooka'])); d(-540, -800, 1, ['us57mm']); d(-610, -740, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka']));
      d(-30, -300, 1, ['uksherman', 'firefly']);                                   // the 44th Royal Tank Regiment, "just come to the bridge" at two (MacDonald): two of them BALANCE
      // From Erp: Panzer-Brigade 107 in front, infantry of the 180. Division behind it. Four Panthers is one platoon; the shares of men are BALANCE, about three to two (main's rule for an attack asks for two to three to one: the second wave makes it)
      d(1130, -760, 2, ['panther']); d(1110, -820, 2, ['panther']); d(1170, -730, 2, ['panther']); d(1120, -720, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(1110, -780, 2, ['germp40'].concat(G9, ['mg42'])); d(1150, -860, 2, ['germp40'].concat(G9, ['mg34', 'panzerfaust']));
      d(1110, -900, 2, ['germp40'].concat(G9, ['mg42'])); d(1190, -920, 2, ['gerhalftrack', 'germortar', 'germortar']); d(1200, -800, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust']));
      // From Schijndel by Wijbosch and Eerde: Kampfgruppe Huber of the 59. Division, three battalions, guns, four Panthers (MacDonald; later writers say Jagdpanthers)
      d(-1030, -560, 2, ['gerofficer', 'gersani', 'germp40'].concat(V9, ['mg42'])); d(-1040, -640, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(-1110, -520, 2, ['germp40'].concat(V9, ['mg34'])); d(-1120, -660, 2, ['germp40'].concat(V9, ['mg42'])); d(-1180, -580, 2, ['jagdpanther']); d(-1200, -660, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust']));
      d(-1010, 500, 2, ['gerofficer', 'germp40'].concat(V9, ['mg42'])); d(-1080, 560, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(-1150, 620, 2, ['germp40'].concat(V9, ['mg34'])); d(-1190, 520, 2, ['germortar', 'gervolks', 'gervolks']);
    },
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: Sunday the 17th, the four bridges ----------------------------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Veghel 1944 — the four bridges', seed: 17944, days122: [0, 4],          // whenever the Americans attack here before the Germans come for the road
    brief: {
      op: 'MARKET GARDEN', date: '17 September 1944', hour: 14 * 60 + 15, clock: 45,
      place: 'Veghel · from the drop zones beyond the canal into the town',
      weather: 'clear', player: 1, attacker: 1,
      situation: 'The regiment is on the ground an hour, most of it where it should be: west of the canal, a mile from the bridges. One battalion came down by a castle five kilometres to the north-west and is walking here along the railway.',
      mission: 'Two bridges over the canal, two over the Aa, and the armoured column needs all of them. Get there before somebody finds the wires. Take the canal crossings from the west, then go through the town and meet the others at the Aa.',
      intel: 'No unit anybody can put a name to: clerks, drivers, a railway guard, some of them with machine guns. They have heard the aeroplanes too.',
      history: 'The whole of it took about three hours. The battalion from the castle came down the line and had the railway bridge over the Aa without a fight, then met a little fire at the road bridge in the town. All four bridges were whole, and some fifty prisoners stood in the market. Forty-six men left behind at the castle with the bundles were overrun that night.',
    },
    hist122: {
      type: 'hasty', attacker: 1, clockMin: 45, date: '17 September 1944', key: 'The canal bridge',
      zones: { 1: [r(-1236, -1010, -1000, -760), r(-1236, -560, -1010, -300), r(-1236, -190, -1060, 20), r(-780, 760, -430, 1010)], 2: [r(-660, -860, -440, -640), r(-60, -380, 140, -190), r(380, -420, 640, -190), r(780, 460, 980, 610), r(-1130, 190, -950, 340)] },
      forces: { 1: { id: 'us_para_44', name: '501st Parachute Infantry', att: { us_81: 1, us_hmg: 1 } }, 2: { id: 'ger_gren_44', name: 'Rear services and railway guards', str: 0.6, q: 0, att: {} } },
    },
    terrain: lay,
    win: { kind: 'seize', team: 1, flags: ['The canal bridge', 'Railway bridge over the canal', 'Bridge over the Aa'], before: 45 * 60,
      win: 'Four bridges, and not one of them blown. People are coming out of the houses with orange ribbons and plums.',
      lose: 'Somewhere behind the harbour an engine starts, and nobody is sure what the Germans carried off the bridge in such a hurry.' },
    deploy: function (o) {
      var d = put_(o);
      // two battalions beyond the canal and one from the castle at Heeswijk (MacDonald); a company of each is on the map: BALANCE
      d(-1080, -830, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-1060, -900, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-1140, -880, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-1170, -800, 1, ['usmortar', 'usmortar', 'ussmg'].concat(P5));
      d(-1070, -420, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-1120, -480, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-1120, -60, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-1160, -120, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      d(-600, 860, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar'])); d(-540, 820, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-660, 920, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka']));
      // "weak" and without a name in the sources, some fifty of them taken: the count is BALANCE
      d(-520, -740, 2, ['gerofficer', 'germp40'].concat(V9, ['mg34'])); d(-480, -790, 2, V9.concat(['mg34'])); d(-1060, 260, 2, ['germp40'].concat(V9, ['mg34'])); d(40, -270, 2, V9.concat(['mg42']));
      d(470, -300, 2, ['gerofficer', 'gersani', 'germp40'].concat(V9, ['mg42'])); d(540, -250, 2, ['germp40'].concat(V9)); d(870, 520, 2, ['germp40'].concat(V9, ['mg34'])); d(100, -330, 2, ['flak38']);
    },
  }));

  // ---- the third: the 22nd, a quarter to five. The third attack of the day, out of the north ---------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Veghel 1944 — out of the north', seed: 22164, serves122: null, days122: null,
    brief: {
      op: 'MARKET GARDEN', date: '22 September 1944', hour: 16 * 60 + 45, clock: 45,
      place: 'Veghel · the railway bridge over the Aa and the station',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'They came from the east at noon and from the west at two, and both times they were stopped. Every gun and every man that came up the road this afternoon went to one of those two sides. Now they are coming down the Aa.',
      mission: 'The railway line is the last thing between them and the backs of all the others. Hold the bridge where it crosses the Aa, and hold the station.',
      intel: 'Infantry, perhaps a battalion, on both banks of the river, mortars and machine guns behind it. Nobody has seen a tank on this side.',
      history: 'It came down to just short of the railway bridge and got no farther. The battalion that held it had marched from Schijndel that day; another of the 506th and one of the glider men were put in beside it. By night eight battalions stood round the town, and there was no more north to come from.',
    },
    hist122: {
      type: 'assault', attacker: 2, clockMin: 45, date: '22 September 1944', key: 'Railway bridge over the Aa',
      zones: { 1: [r(60, 420, 330, 640, true), r(480, 470, 660, 640, true), r(780, 460, 980, 620, true), r(-260, 330, -60, 500, true)], 2: [r(-420, 1000, -60, 1236), r(330, 1000, 720, 1236)] },
      forces: { 1: { id: 'us_para_44', name: '2nd Battalion, 501st, and men of the 506th', att: { us_81: 1, us_hmg: 1, us_57: 1, us_fo: 1 } }, 2: { id: 'ger_gren_44', name: 'Infantry from the north', q: 1, att: { ger_8cm: 1, ger_smgs: 2 } } },
    },
    terrain: lay, objectives: FLAGSBUT({ G: ['G', 'Railway bridge over the Aa', 168, 552] }),
    win: { kind: 'hold', team: 1, flags: ['Railway bridge over the Aa', 'The station'], until: 45 * 60,
      win: 'It has gone quiet along the river. Behind the station somebody is counting battalions on his fingers and has run out of fingers.',
      lose: 'They are over the railway and among the gardens, and everybody who could turn round is facing the other way.' },
    deploy: function (o) {
    // (round 122, 26 December) Weighed anew: 166 against 72 on the field. With more in the defence the attack never had a chance, computer against computer.
      var d = put_(o);
      // a battalion of the 501st at the bridge, one of the 506th and one of the 327th Glider Infantry put in beside it (MacDonald): a company's strength and two guns stand for them, BALANCE
      d(130, 560, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(190, 480, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(270, 520, 1, ['us57mm', 'usfo']);
      d(560, 570, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(590, 520, 1, ['usmortar', 'usmortar']); d(860, 540, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-160, 420, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      // no source seen names them or counts them: a weak battalion in two groups, two to one, is BALANCE
      d(-240, 1060, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(-160, 1100, 2, ['germp40'].concat(G9, ['mg42'])); d(-320, 1120, 2, ['germp40'].concat(V9, ['mg34'])); d(-240, 1180, 2, ['germp40'].concat(V9, ['mg34'])); d(-140, 1190, 2, ['germortar', 'germortar', 'gergren', 'gergren']);
      d(440, 1060, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(540, 1080, 2, ['germp40'].concat(G9, ['mg42'])); d(620, 1130, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(480, 1170, 2, ['germp40'].concat(V9, ['mg34'])); d(530, 1150, 2, ['germp40'].concat(V9, ['mg34'])); d(570, 1190, 2, ['germortar', 'gervolks', 'gervolks']);
    },
  }));

  // ---- the fourth: the 23rd, one o'clock. Out of the town along the Uden road ------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Veghel 1944 — the road to Uden', seed: 23130, days122: [5, 9],          // when the Americans attack here after the 22nd
    brief: {
      op: 'MARKET GARDEN', date: '23 September 1944', hour: 13 * 60, clock: 45,
      place: 'Veghel · the fork of the Uden and the Erp road',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'They tried once more at first light, and since then they have been taking things away: guns first, then the tanks. British armour is on its way back from Uden to meet us.',
      mission: 'Go out of the east end of the town, past the fork, and open the road. Take the mill on the Erp road, or whoever sits up there will close it again behind you.',
      intel: 'A rear guard: riflemen in the farms, machine guns along the hedges, a gun or two, and one tank that has not gone home.',
      history: 'The battalion of the 506th that had held the road dug in beside it got up and went along it. In the afternoon it met the Guards’ tanks coming the other way, and lorries that had stood nose to tail for a day began to roll. The next day the road was cut again, five kilometres back, at Koevering.',
    },
    hist122: {
      type: 'counter', attacker: 1, clockMin: 45, date: '23 September 1944', key: 'The Uden road',
      zones: { 1: [r(600, -520, 760, -330), r(640, -250, 830, -60), r(380, -420, 560, -220)], 2: [r(1030, -520, 1236, -250), r(900, -930, 1140, -690), r(1040, -130, 1236, 80)] },
      forces: { 1: { id: 'us_para_44', name: '2nd Battalion, 506th Parachute Infantry', att: { us_81: 1, us_hmg: 1, us_fo: 1 } }, 2: { id: 'ger_gren_44', name: 'Rear guard of Kampfgruppe Walther', str: 0.7, q: 1, att: { ger_pak40: 1, ger_panth: 0.25 } } },
    },
    terrain: lay, objectives: FLAGSBUT({ A: ['A', 'The fork', 832, -519], B: ['B', 'The mill', 890, -702] }),
    win: { kind: 'seize', team: 1, flags: ['The Uden road', 'The fork', 'The mill'], before: 45 * 60,
      win: 'The first tank round the bend has its hatches open and a kettle on the back.',
      lose: 'The lorries are still standing. Some of the drivers have begun to dig.' },
    deploy: function (o) {
      var d = put_(o);
      // the 2nd Battalion of the 506th (its own report; MacDonald has the hour differently); two tanks of the 44th Royal Tank Regiment with it are BALANCE
      d(700, -430, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(720, -480, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(660, -460, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(640, -390, 1, ['uksherman', 'uksherman']);
      d(760, -150, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(790, -200, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(700, -120, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(480, -300, 1, ['usmortar', 'usmortar', 'usfo']); d(690, -190, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      // a rear guard (MacDonald: Walther "began to withdraw" by noon): two for three of the Americans and one Panther are BALANCE
      d(1100, -390, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(1080, -330, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(1150, -430, 2, ['pak75']); d(980, -760, 2, ['germp40'].concat(G9, ['mg42'])); d(1010, -820, 2, ['germp40'].concat(V9, ['mg34'])); d(1050, -780, 2, ['panther']); d(1100, -20, 2, ['germp40'].concat(V9, ['mg34']));
    },
  }));
})();
