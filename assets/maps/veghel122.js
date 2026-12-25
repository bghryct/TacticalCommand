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
  function paint(c, C, off) {
    var T = c.T, V = C.cov, K_ = C.kind, Y = TYPE, L = lots(C), I = [], W = [], O = []; if (!T || !T.mesh) return;
    // LARGE PATCHES, FEW SURFACES: the ground's shader pays for every surface that touches a pixel, each cell takes a little from its four neighbours, and `grass` alone is four of them. In clumps of four
    // cells every pixel had three to six, and the ground cost 12 of 21 ms zoomed out (25 Dec); thirteen cells are 78 m
    for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) { var i = z * N + x, l = L[i], v = V[i]; if (K_[i] !== YARD) continue; var n = clump(x, z, 13, 41), h = hsh(l, 3, 77), g = (z + off) * c.G + x + off, t;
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

  // ---- a house of the town or a farm on the lanes: brick, now and then whitewashed, one or two storeys under a tiled roof ---------------------
  var HOUSE = null;                                                               // the pipeline's own, for a burnt one
  function look(h, x, z) { var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.5 ? 4 : u < 0.8 ? 6 : 7) : (u < 0.52 ? 1 : u < 0.72 ? 3 : u < 0.92 ? 2 : 4); return a + 9 * (2 + ((v * 97) | 0) % 24); }
  function house(S, h, off, r_) {
    if (h.st) return HOUSE(S, h, off, r_);
    var M = window.Structures, x = h.x + off, z = h.z + off, mill = MILL && Math.abs(h.x - MILL[0]) < 2 && Math.abs(h.z - MILL[1]) < 2;
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, floors: mill ? 2 : h.f, seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0,
      roof: mill ? 'flat' : 'gable', ridge: ((h.e & 1) === 0) !== !!h.g ? 'x' : 'z', doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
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

  // ---- the country past the edge of the sheet ----------------------------------------------------------------------------------------
  /** As GROESBEEK and OOSTERBEEK have it (after STALINGRAD's `beyond`): the margin of the map laid on once more behind the edge, mirrored: the ground at its own heights in the terrain's
   *  material, the trees as their far pictures, the houses' far level, going over into the haze. Drawing only: nobody walks there and no dice of the battle are thrown. */
  var DEEP = 56, WOODS = 34, FAR = [56, 49, 43, 37, 32, 27, 23, 19, 16, 13, 10, 8, 6, 4, 3, 2, 1];
  function beyond(S) {
    var L = S.lod122, T = S.terrain, m = T && T.mesh, A = m && m.geometry && m.geometry.attributes; if (!L || (L.rw && L.rw._beyond) || !window.THREE || !A || !A.color || !T.backdrop) return;
    if (!L.rw) { var g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); g0.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); L.rw = new THREE.Mesh(g0, S.mat); L.rw.matrixAutoUpdate = false; S.group.add(L.rw); }      // no railway here: a peg to hang it on
    var rw = L.rw, G = GRID, e = G - 1, trash = [], low = FAR.map(function (d) { return -d; }).concat([1]), high = [e - 1].concat(FAR.slice().reverse().map(function (d) { return e + d; })), mid = [], i; for (i = 1; i < e - 1; i += 2) mid.push(i); mid.push(e - 1);
    var back = function (g) { return g < 0 ? -g : g > e ? 2 * e - g : g; }, out = function (g) { return g < 0 ? -g : g > e ? g - e : 0; }, hs = function (gx, gz) { return A.position.array[(back(gz) * G + back(gx)) * 3 + 1]; };
    var wm = T.backdrop.material.clone(); wm.color.setRGB(0.047, 0.066, 0.047); trash.push(wm);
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
    if (!t.mesh || !t.full || !CM.live || CM.live.key !== KEY) return; var LOD = CM.lod, n = Math.ceil(S.NC / LOD.TILE), a = (c.cx / LOD.TILE) | 0, b = (c.cz / LOD.TILE) | 0, lo = cellCenter(0) * 2, hi = cellCenter(GRID - 1) * 2, E = [];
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
    CM.lod.buildTile = function (S, t, c) { var r_ = build_.call(CM.lod, S, t, c); if (CM.live && CM.live.key === KEY) quietly(function () { mirror(S, t, c); }); return r_; };
    var tracks_ = CM.railway; CM.railway = function (S) { tracks_.call(CM, S); if (CM.live && CM.live.key === KEY && S.lod122) quietly(function () { var T = S.terrain; if (T.heightsDirty || T.colorsDirty) T.flush(); beyond(S); crowns(S); }); };
  }

  // ---- drawn over the houses of the plan: the mill's upper works, the tower of St Lambert's -----------------------------------------------------
  /** the mill on its brick base (the sheets have only its sign, `Km`: a smock mill is the usual kind here, the shape a GUESS), its sails at rest and square to the south-west, and the little
   *  ridge turret of the church (also a GUESS). Drawn only: what stops a man or a round is the house under it. Metres; one mesh */
  function works(S, C, off, at, mat, trash, rw) {
    var P = [], NN = [], Q = [], I = [], quad = function (A, B, D, E, c) { var e = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], g = [E[0] - B[0], E[1] - B[1], E[2] - B[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, k = P.length / 3;
      [A, B, D, E].forEach(function (p) { P.push(p[0], p[1], p[2]); NN.push(n[0] / l, n[1] / l, n[2] / l); Q.push(c[0], c[1], c[2]); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    /** a tower of `n` sides from radius r0 at y0 to r1 at y1 */
    var tower = function (o, n, r0, y0, r1, y1, c, t) { for (var k = 0; k < n; k++) { var a = (k + 0.5) / n * 6.2832 + (t || 0), b = (k + 1.5) / n * 6.2832 + (t || 0), p = function (r, y, w) { return [o[0] + Math.cos(w) * r / 4, o[1] + y / 4, o[2] - Math.sin(w) * r / 4]; }; quad(p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a), c); } };
    /** a box along an arm of the sails: u along it, v across, w toward the wind */
    var bar = function (o, a, u0, u1, v0, v1, w0, w1, c) { var ca = Math.cos(a), sa = Math.sin(a), p = function (u, v, w) { return [o[0] + (u * ca - v * sa) / 4, o[1] + (u * sa + v * ca) / 4, o[2] + w / 4]; }, q = [p(u0, v0, w0), p(u1, v0, w0), p(u1, v1, w0), p(u0, v1, w0), p(u0, v0, w1), p(u1, v0, w1), p(u1, v1, w1), p(u0, v1, w1)];
      [[4, 5, 6, 7], [1, 0, 3, 2], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]].forEach(function (f) { quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], c); }); };
    var top = function (gx, gz, f) { var y = S.floorY(gx + off, gz + off, 0); return y + f * (S.floorY(gx + off, gz + off, 1) - y); };
    var m = C.D.mill, tar = [0.075, 0.066, 0.056], wood = [0.215, 0.180, 0.130], pale = [0.42, 0.41, 0.38], slate = [0.085, 0.092, 0.105], brick = [0.215, 0.105, 0.070];
    if (m && S.mask[(m[1] + off) * GRID + m[0] + off]) {
      var w = at(m[0] + 1, m[1] + 1), y = top(m[0], m[1], 2), o = [w[0], y, w[1]]; tower(o, 8, 4.7, 0, 4.5, 1.1, pale); tower(o, 8, 4.5, 1.1, 2.75, 10.2, tar); tower(o, 8, 3.1, 10.2, 3.0, 11.2, pale); tower(o, 8, 3.0, 11.2, 1.5, 13.3, tar); tower(o, 8, 1.5, 13.3, 0.02, 13.9, tar);
      var hub = [w[0], y + 12.1 / 4, w[1]]; bar(hub, 0, -0.35, 0.35, -0.35, 0.35, 0, 4.6, wood);
      for (var k = 0; k < 4; k++) { var a = Math.PI / 4 + k * Math.PI / 2; bar(hub, a, 0, 11.8, -0.17, 0.17, 4.1, 4.4, wood); bar(hub, a, 2.4, 11.8, -0.62, -0.17, 4.2, 4.26, pale); bar(hub, a, 2.4, 11.8, 1.86, 1.98, 4.2, 4.3, wood); bar(hub, a, 2.4, 11.8, 0.98, 1.08, 4.2, 4.3, wood); for (var j = 0; j < 9; j++) bar(hub, a, 2.4 + j * 1.165, 2.52 + j * 1.165, 0.17, 1.98, 4.2, 4.3, wood); }
    }
    C.D.publics.forEach(function (p) {
      if (p.plan !== 'nave') return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1; for (var i = 0; i < p.runs.length; i += 3) { z0 = Math.min(z0, p.runs[i]); z1 = Math.max(z1, p.runs[i]); x0 = Math.min(x0, p.runs[i + 1]); x1 = Math.max(x1, p.runs[i + 1] + p.runs[i + 2] - 1); }
var cells = (x1 - x0 + 1) * (z1 - z0 + 1), w = at((x0 + x1 + 1) / 2, z1 + 0.35), y = top(x1, z0, p.f), o = [w[0], y, w[1]], q;
      if (cells < 40) { o = [at((x0 + x1 + 1) / 2, z1 + 0.6)[0], y, at(x0, z1 + 0.6)[1]]; tower(o, 4, 1.9, 0, 1.9, 4.6, pale, Math.PI / 2); tower(o, 4, 2.2, 4.6, 0.02, 10.0, slate, Math.PI / 2); return; }       // the small Reformed church: a turret on its front
      // St Lambert's as the photograph of 1 September 1939 shows it (NIMH 080009): a heavy front tower that ends square, a slender spire on its western corner, a spirelet over the crossing. Heights off the picture: a GUESS
      tower(o, 4, 7.4, -6, 7.2, 13.5, brick, Math.PI / 2); tower(o, 4, 7.7, 13.5, 7.7, 14.3, pale, Math.PI / 2); tower(o, 4, 7.0, 14.3, 0.02, 18.6, slate, Math.PI / 2);
      for (q = 0; q < 4; q++) { var a_ = Math.PI / 4 + q * Math.PI / 2, c_ = [o[0] + Math.cos(a_) * 7.2 / 4 * 0.98, y, o[2] - Math.sin(a_) * 7.2 / 4 * 0.98], big = q === 1; tower(c_, 8, big ? 1.7 : 1.05, -6, big ? 1.7 : 1.0, big ? 17.5 : 15.6, brick); tower(c_, 8, big ? 1.8 : 1.1, big ? 17.5 : 15.6, 0.02, big ? 33 : 19.4, slate); }
      w = at((x0 + x1 + 1) / 2, z0 + 4.2); tower([w[0], y, w[1]], 8, 1.3, 3, 1.2, 9.5, slate); tower([w[0], y, w[1]], 8, 1.35, 9.5, 0.02, 19, slate);
    });
    if (!P.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeBoundingSphere();
    var M = new THREE.Mesh(g, mat); M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); trash.push(g); rw.add(M);
  }
  /** once a load, when the far country is drawn (src_beyond.js): not a part of the fight */
  function crowns(S) {
    var L = S.lod122, g = window.game, C = CM.live && CM.live.C, off = CM.live && CM.live.off; if (!L || !L.rw || L.rw._crowned || !C || !g || !g.terrain || !window.THREE) return; var rw = L.rw; rw._crowned = true;
    var trash = [], mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); trash.push(mat);
    var at = function (gx, gz) { return [cellCenter(0) + (gx + off - 0.5) * TILE, cellCenter(0) + (gz + off - 0.5) * TILE]; };
    works(S, C, off, at, mat, trash, rw);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); trash.forEach(function (o) { o.dispose(); }); }; rw.geometry.addEventListener('dispose', gone);
  }
  /** THE BRIDGES OVER THE AA and the small one at the harbour's mouth lie along the grid and are the game's own (assets/bridges120.js): masonry for the road, iron for the railway, timber at the harbour. The two over the canal lie across it and are LANDMARKS2's models
   *  (`veghel_drawbridge`, `veghel_swingbridge`); until they are there, road and track cross on a bank of earth between the lock's walls. Laid with the ground: a deck is a rule of the fight. */
  function decks(c, C, off) {
    var B = window.Bridges120, g = window.game; if (!B || !g || !B.on || !B.on(g) || !B.register || !B._ensure) return;
    C.D.decks.forEach(function (d) {
      if (!d.kind || !d.c.length) return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, x, z; d.c.forEach(function (i) { x = i % N; z = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
      for (z = z0; z <= z1; z++) for (x = x0; x <= x1; x++) { var q = (z + off) * c.G + x + off; c.T.h[q] = d.h; if (c.T.type[q] === TYPE.water) c.T.type[q] = d.rail ? TYPE.gravel : TYPE.cobble; }
      var nz = z1 - z0 > x1 - x0, s = nz ? [z0, z1, x0, x1] : [x0, x1, z0, z1];                                                                                                              // the way across is the longer way
      B._ensure(g); B.register(g, { kind: d.kind, ax: nz ? 'z' : 'x', s0: s[0] + off, s1: s[1] + off, c0: s[2] + off, c1: s[3] + off, lo: s[2] + off, hi: s[3] + off, site: false });
    });
  }
  function lay(c) {
    var C = open(); if (!C) { console.warn('Veghel: no data (assets/maps/veghel122.data.js, built by tools/citymap122/veghel)'); return; }
    C.main = C.main0 || (C.main0 = C.main); MILL = C.D.mill; var REG = window.Landmarks122 && Landmarks122.REG || {}; if (!C.D.marks0) C.D.marks0 = C.D.landmarks || []; C.D.landmarks = C.D.marks0.filter(function (q) { return REG[q.id]; });
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line }; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_);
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
    name: 'Veghel 1944 — to scale', era: 'Market Garden', seed: 22944, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.34, damp122: true, ready: false,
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
      var d = put_(o);
      // a battalion of the 501st at the bridge, one of the 506th and one of the 327th Glider Infantry put in beside it (MacDonald): a company's strength and two guns stand for them, BALANCE
      d(130, 560, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(230, 580, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(190, 480, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(270, 520, 1, ['us57mm', 'usfo']);
      d(560, 570, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(590, 520, 1, ['usmortar', 'usmortar']); d(860, 540, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-160, 420, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      // no source seen names them or counts them: a weak battalion in two groups, two to one, is BALANCE
      d(-240, 1060, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(-160, 1100, 2, ['germp40'].concat(G9, ['mg42'])); d(-320, 1120, 2, ['germp40'].concat(V9, ['mg34'])); d(-240, 1180, 2, ['germp40'].concat(V9, ['mg34'])); d(-140, 1190, 2, ['germortar', 'germortar', 'gergren', 'gergren']);
      d(440, 1060, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(540, 1080, 2, ['germp40'].concat(G9, ['mg42'])); d(620, 1130, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(480, 1170, 2, ['germp40'].concat(V9, ['mg34'])); d(570, 1190, 2, ['germortar', 'gervolks', 'gervolks']);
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
