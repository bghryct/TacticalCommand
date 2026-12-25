/* ===========================================================================
 * SON, 17-20 SEPTEMBER 1944 (round 122), to scale: 256 cells of 6 m, turned 3.5
 * degrees so that the Wilhelmina canal lies on the grid and the main road crosses
 * it square (up is north). The village street with church, town hall, school and
 * sanatorium, the swing bridge that was blown in front of the men who had come for
 * it, the houses on the south bank, the crossroads, Bokt and Heuvel, the woods and
 * the heath to the west and the meadows of the Dommel to the east. Lanes, waters,
 * fields, hedges, trees, houses and heights are data built by tools/citymap122/son
 * (son122.data.js) from the survey sheet of 1940, the Dutch height model, the
 * register of houses and OpenStreetMap. The look of the open country is VEGHEL's
 * (veghel122.js), taken over by .claude/wip122/son/drivers/mkpage.py; Son's own are
 * the bridge in its three states and the battles. What grew on which field is a
 * guess. Sources, licences, errors: .claude/wip122/son/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 256, X0 = -816, Y1 = 744, KEY = 'son';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep, part) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; if (part) o.part = part; return o; }
  var STREET = 1, SQUARE = 2, WATER = 4, RAIL = 5, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/son/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, CHURCHYARD = 14, DITCH = 15, BANK = 17, HEATH = 19, SAND = 20;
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
      else if (v === HEATH) T.type[g] = n < 0.74 ? Y.heath : Y.drygrass;
      else if (v === SAND) T.type[g] = n < 0.80 ? Y.sand : Y.drygrass;
      else T.type[g] = n < 0.24 ? Y.ploughed : n < 0.62 ? Y.grass : n < 0.86 ? Y.pasture : Y.roughgrass;      // a kitchen garden: beds, grass, an unmown corner
    }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
    T._dryEdge122 = T._dryWay122 = window.game && window.game.mapDef;              // nobody walks off a bank into the canal (`Unit._dryStep122`)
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
  var SOWN = []; SOWN[STUBBLE] = ['stubble', 0.80]; SOWN[TURNIP] = ['beet', 0.42]; SOWN[POTATO] = ['potato', 0.86]; SOWN[BEET] = ['beet', 0.90]; SOWN[CLOVER] = ['clover', 0.72]; SOWN[DITCH] = ['reeds', 0.62]; SOWN[HEATH] = ['heather', 0.66];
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
  /** slit trenches, metres of the plan: at both ends of the bridge, at the sanatorium, at the north end of the village, at the crossroads and by the farms at Bokt */
  var DUG = [[-86, -118], [-104, -120], [18, -116], [36, -118], [-96, -204], [-112, -208], [40, -206], [56, -210], [-150, 96], [-156, 114], [-146, 190], [60, 640], [128, 650], [150, 560], [-20, -470], [44, -520], [60, -500], [-30, -510], [216, -372], [204, -420], [290, -430], [300, -372]];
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
      } else if (v === HEATH) { if (u < 0.012) put(x, z, u < 0.007 ? 'pine' : 'scrub'); }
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

  // ---- drawn over the houses of the plan: the mill's upper works, the old tower of the church ------------------------------------------------------
  var tar = [0.075, 0.066, 0.056], wood = [0.215, 0.180, 0.130], pale = [0.42, 0.41, 0.38], slate = [0.085, 0.092, 0.105], brick = [0.215, 0.105, 0.070], iron = [0.066, 0.078, 0.072], stone = [0.26, 0.245, 0.22];
  /** a bag of quads with flat colours: one mesh */
  function bag() {
    var P = [], NN = [], Q = [], I = [], B = {};
    B.quad = function (A, D, E, F, c) { var e = [E[0] - A[0], E[1] - A[1], E[2] - A[2]], g = [F[0] - D[0], F[1] - D[1], F[2] - D[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, k = P.length / 3;
      [A, D, E, F].forEach(function (p) { P.push(p[0], p[1], p[2]); NN.push(n[0] / l, n[1] / l, n[2] / l); Q.push(c[0], c[1], c[2]); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    /** a tower of `n` sides from radius r0 at y0 to r1 at y1, metres from `o` (world units) */
    B.tower = function (o, n, r0, y0, r1, y1, c, t) { for (var k = 0; k < n; k++) { var a = (k + 0.5) / n * 6.2832 + (t || 0), b = (k + 1.5) / n * 6.2832 + (t || 0), p = function (r, y, w) { return [o[0] + Math.cos(w) * r / 4, o[1] + y / 4, o[2] - Math.sin(w) * r / 4]; }; B.quad(p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a), c); } };
    /** a box from its middle: half sizes u, v, w (metres) along x, y, z, turned `yaw` about the upright and `tip` about its own cross axis */
    B.box = function (o, u, v, w, yaw, tip, c) { var cy = Math.cos(yaw || 0), sy = Math.sin(yaw || 0), ct = Math.cos(tip || 0), st = Math.sin(tip || 0), q = [], a, b, d;
      for (a = -1; a <= 1; a += 2) for (b = -1; b <= 1; b += 2) for (d = -1; d <= 1; d += 2) { var x = a * u * ct - b * v * st, y = a * u * st + b * v * ct, z = d * w; q.push([o[0] + (x * cy + z * sy) / 4, o[1] + y / 4, o[2] + (-x * sy + z * cy) / 4]); }
      [[4, 6, 7, 5], [0, 1, 3, 2], [2, 3, 7, 6], [0, 4, 5, 1], [1, 5, 7, 3], [0, 2, 6, 4]].forEach(function (f) { B.quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], c); }); };
    /** a box along an arm of the sails: u along it, v across, w toward the wind */
    B.bar = function (o, a, u0, u1, v0, v1, w0, w1, c) { var ca = Math.cos(a), sa = Math.sin(a), p = function (u, v, w) { return [o[0] + (u * ca - v * sa) / 4, o[1] + (u * sa + v * ca) / 4, o[2] + w / 4]; }, q = [p(u0, v0, w0), p(u1, v0, w0), p(u1, v1, w0), p(u0, v1, w0), p(u0, v0, w1), p(u1, v0, w1), p(u1, v1, w1), p(u0, v1, w1)];
      [[4, 5, 6, 7], [1, 0, 3, 2], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]].forEach(function (f) { B.quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], c); }); };
    B.mesh = function (mat, trash) { if (!P.length) return null; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeBoundingSphere();
      var M = new THREE.Mesh(g, mat); M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); if (trash) trash.push(g); return M; };
    return B;
  }
  /** the mill on its brick base (the sheet has only its sign: a smock mill is the usual kind here, the shape a GUESS), its sails at rest; the church's old tower, which still stands: a heavy square brick tower
   *  before the nave. Its spire of 1944 is a GUESS. Drawn only: what stops a man or a round is the house under it */
  function works(S, C, off, at, mat, trash, rw) {
    var B = bag(), top = function (gx, gz, f) { var y = S.floorY(gx + off, gz + off, 0); return y + f * (S.floorY(gx + off, gz + off, 1) - y); }, m = C.D.mill, q;
    if (m && S.mask[(m[1] + off) * GRID + m[0] + off]) {
      var w = at(m[0] + 1, m[1] + 1), y = top(m[0], m[1], 2), o = [w[0], y, w[1]]; B.tower(o, 8, 4.7, 0, 4.5, 1.1, pale); B.tower(o, 8, 4.5, 1.1, 2.75, 10.2, tar); B.tower(o, 8, 3.1, 10.2, 3.0, 11.2, pale); B.tower(o, 8, 3.0, 11.2, 1.5, 13.3, tar); B.tower(o, 8, 1.5, 13.3, 0.02, 13.9, tar);
      var hub = [w[0], y + 12.1 / 4, w[1]]; B.bar(hub, 0, -0.35, 0.35, -0.35, 0.35, 0, 4.6, wood);
      for (var k = 0; k < 4; k++) { var a = Math.PI / 4 + k * Math.PI / 2; B.bar(hub, a, 0, 11.8, -0.17, 0.17, 4.1, 4.4, wood); B.bar(hub, a, 2.4, 11.8, -0.62, -0.17, 4.2, 4.26, pale); B.bar(hub, a, 2.4, 11.8, 1.86, 1.98, 4.2, 4.3, wood); B.bar(hub, a, 2.4, 11.8, 0.98, 1.08, 4.2, 4.3, wood); for (var j = 0; j < 9; j++) B.bar(hub, a, 2.4 + j * 1.165, 2.52 + j * 1.165, 0.17, 1.98, 4.2, 4.3, wood); }
    }
    C.D.publics.forEach(function (p) {
      if (p.plan !== 'nave') return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1; for (var i = 0; i < p.runs.length; i += 3) { z0 = Math.min(z0, p.runs[i]); z1 = Math.max(z1, p.runs[i]); x0 = Math.min(x0, p.runs[i + 1]); x1 = Math.max(x1, p.runs[i + 1] + p.runs[i + 2] - 1); }
      var w = at(x0 + 0.9, (z0 + z1 + 1) / 2), y = top(x0, z0, p.f), o = [w[0], y, w[1]];
      B.tower(o, 4, 6.6, -9, 6.4, 16, brick, Math.PI / 2); B.tower(o, 4, 6.8, 16, 6.8, 16.7, pale, Math.PI / 2); B.tower(o, 4, 6.2, 16.7, 2.6, 21.5, slate, Math.PI / 2); B.tower(o, 8, 2.6, 21.5, 0.02, 34, slate);
      for (q = 0; q < 4; q++) { var a_ = Math.PI / 4 + q * Math.PI / 2, c_ = [o[0] + Math.cos(a_) * 1.62, y, o[2] - Math.sin(a_) * 1.62]; B.tower(c_, 4, 1.3, -9, 0.9, 13, brick, Math.PI / 2); }
      w = at((x0 + x1 + 1) / 2 + 1, (z0 + z1 + 1) / 2); B.tower([w[0], y, w[1]], 8, 1.1, 2.5, 1.0, 6.5, slate); B.tower([w[0], y, w[1]], 8, 1.15, 6.5, 0.02, 13, slate);
    });
    var M = B.mesh(mat, trash); if (M) rw.add(M);
  }
  /** once a load, when the far country is drawn (src_beyond.js): not a part of the fight */
  function crowns(S) {
    var L = S.lod122, g = window.game, C = CM.live && CM.live.C, off = CM.live && CM.live.off; if (!L || !L.rw || L.rw._crowned || !C || !g || !g.terrain || !window.THREE) return; var rw = L.rw; rw._crowned = true;
    var trash = [], mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); trash.push(mat);
    var at = function (gx, gz) { return [cellCenter(0) + (gx + off - 0.5) * TILE, cellCenter(0) + (gz + off - 0.5) * TILE]; };
    works(S, C, off, at, mat, trash, rw); wrecked.at(C, off, at, mat, rw);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); trash.forEach(function (o) { o.dispose(); }); }; rw.geometry.addEventListener('dispose', gone);
  }
  // ---- THE CANAL BRIDGE, whole, blown, or the Bailey bridge of the third morning -----------------------------------------------------------------
  /** Two cells wide, five long, square to the canal: ten cells (`decks` of the data, kind 'swing'). Three states, and the first can turn into the second while the battle goes on:
   *    up      steel on a pier in the middle, everything goes over; wired when its guard means to blow it
   *    blown   the span lies in the water on both sides of the pier. Men get over, wading and climbing (the shallow water's own rule); no wheels and no tracks, for the bank drops 1.25 units (Unit.climbOf: a tank 1.15)
   *    bailey  one lane over the old pier, to 40 tons (assets/bridges120.js): a Panther has to stay where it is
   *  In a campaign the campaign says how it stands and whether they mean to blow it (`OpLive122.bridge`), and reads what became of it (`game.bridge122`). Played by itself it is what it was: whole and wired on the 17th,
   *  and it goes up in 17 of 20 battles; a Bailey bridge on the 19th. */
  var LIVE = null, NEAR = 22, GUARD = 60, FUSE = 5, WIRED = 0.85;
  function stands(map) {
    var q = window.OpLive122 && OpLive122.bridge ? OpLive122.bridge(KEY) : null, h = map && map.hist122;
    if (q) return { st: q.st === 'blown' || q.st === 'bailey' ? q.st : 'up', wired: q.st === 'up' && q.blow === true, sure: true };
    return h && h.attacker === 2 ? { st: 'bailey', wired: false } : { st: 'up', wired: true };
  }
  function rectOf(d) { var q = { x0: 1e9, x1: -1, z0: 1e9, z1: -1 }; d.c.forEach(function (i) { var x = i % N, z = (i / N) | 0; q.x0 = Math.min(q.x0, x); q.x1 = Math.max(q.x1, x); q.z0 = Math.min(q.z0, z); q.z1 = Math.max(q.z1, z); }); return q; }
  /** the game's own bridges: the arch over the Dommel, and at the canal what stands there */
  function register(L) {
    var B = window.Bridges120, g = L.g, q = L.q, o = L.off; if (!B || !g || !B.on || !B.on(g) || !B.register || !B._ensure) return; B._ensure(g);
    L.other.forEach(function (d) { var e = rectOf(d), nz = e.z1 - e.z0 > e.x1 - e.x0; B.register(g, { kind: d.kind, ax: nz ? 'z' : 'x', s0: (nz ? e.z0 : e.x0) + o, s1: (nz ? e.z1 : e.x1) + o, c0: (nz ? e.x0 : e.z0) + o, c1: (nz ? e.x1 : e.z1) + o, lo: (nz ? e.x0 : e.z0) + o, hi: (nz ? e.x1 : e.z1) + o, site: false }); });
    if (L.st !== 'blown') B.register(g, { kind: L.st === 'bailey' ? 'bailey' : 'girder', ax: 'z', s0: q.z0 + o, s1: q.z1 + o, c0: q.x0 + o, c1: (L.st === 'bailey' ? q.x0 : q.x1) + o, lo: q.x0 + o, hi: (L.st === 'bailey' ? q.x0 : q.x1) + o, site: false });
  }
  /** the bridges off the game's list and nothing else: `Bridges120.clear` belongs to the loading of a map and throws away the painted fields and (lanes122.js) every lane on the ground with them */
  function wipe(L) {
    var B = window.Bridges120, W = window.Lanes122, T = L.T, ov = T._drawOv120, off = W && W.off; if (!B || !B.list || !B.list.length) return;
    if (W) W.off = function () {}; try { B.clear(L.g); } finally { if (W) W.off = off; } T._drawOv120 = ov;
  }
  /** the ten cells as they are to be walked on */
  function lie(L) {
    var T = L.T, G = L.G, q = L.q, o = L.off, mid = (q.z0 + q.z1) >> 1;
    for (var z = q.z0; z <= q.z1; z++) for (var x = q.x0; x <= q.x1; x++) {
      var i = (z + o) * G + x + o, h = L.h, t = TYPE.cobble;
      if (L.st === 'bailey' && x > q.x0) { h = L.bed; t = TYPE.water; }
      else if (L.st === 'blown') {
        t = TYPE.ford; h = L.water - 0.24;                                         // to the hips, on iron and brick
        if (z === mid) { h = L.water + 0.16; t = TYPE.rubble; }                    // the pier's head stayed dry
        if (z === q.z0) h = Math.min(h, T.h[(z - 1 + o) * G + x + o] - 1.27); if (z === q.z1) h = Math.min(h, T.h[(z + 1 + o) * G + x + o] - 1.27);
        h = Math.max(L.bed, h);
      }
      T.h[i] = h; T.type[i] = t;
    }
  }
  function decks(c, C, off) {
    var g = window.game, D = C.D.decks, d = D.filter(function (q) { return q.kind === 'swing'; })[0]; LIVE = null; if (!d || !g) return; var s = stands(g.mapDef);
    var L = LIVE = { g: g, map: g.mapDef, T: c.T, G: c.G, off: off, q: rectOf(d), h: d.h, bed: C.D.bed, water: C.D.water, st: s.st, wired: s.wired, sure: s.sure, other: D.filter(function (q) { return q !== d && q.c.length; }), t: 0, fuse: -1, done: !s.wired };
    L.other.forEach(function (e) { e.c.forEach(function (i) { var j = (((i / N) | 0) + off) * c.G + i % N + off; c.T.h[j] = e.h; if (c.T.type[j] === TYPE.water) c.T.type[j] = TYPE.cobble; }); });
    lie(L); register(L);
  }
  /** it goes up: three charges, at both ends and at the pier. What stands on it goes with it */
  function blow(L) {
    var g = L.g, T = L.T, q = L.q, o = L.off, x = (cellCenter(q.x0 + o) + cellCenter(q.x1 + o)) / 2, y = L.h * HSCALE + 0.2, k; L.done = true; L.st = 'blown'; g.bridge122 = { son: 'blown' };
    [q.z0, (q.z0 + q.z1) / 2, q.z1].forEach(function (z) { g.explode(x, y, cellCenter(0) + (z + o) * TILE, 7, 380, null, { heavy: true, filler: 40, craterDepth: 0 }); });
    wipe(L); lie(L); register(L);
    for (var z = q.z0 - 1; z <= q.z1 + 1; z++) for (var a = q.x0 - 1; a <= q.x1 + 1; a++) { if (T._touch) T._touch(a + o, z + o, 2); if (T._touchMini) T._touchMini(a + o, z + o); }
    T.heightsDirty = T.colorsDirty = true;
    // a driver whose way led over it stops; men go on, over the wreck
    var x0 = cellCenter(q.x0 + o) - TILE, x1 = cellCenter(q.x1 + o) + TILE, z0 = cellCenter(q.z0 + o) - TILE, z1 = cellCenter(q.z1 + o) + TILE, over = function (p, e) { return Math.max(p.z, e.z) > z0 && Math.min(p.z, e.z) < z1 && Math.max(p.x, e.x) > x0 - 40 && Math.min(p.x, e.x) < x1 + 40; };
    g.units.forEach(function (u) { if (!u.alive || !u.def.vehicle || !u.path || !u.path.length) return; var p = u.pos; for (k = u.pathIdx || 0; k < u.path.length; k++) { if (over(p, u.path[k])) { u.path = []; u.pathIdx = 0; return; } p = u.path[k]; } });
    wrecked.draw(); if (g.ui && g.ui.toast) g.ui.toast('The canal bridge has gone up', 'bad');
  }
  /** twice a second while it is wired: is anybody of theirs at the bridge, and is there still somebody to push the handle? */
  function tick(g, dt) {
    var L = LIVE; if (!L || L.g !== g || L.map !== g.mapDef || L.done) return; L.t -= dt; if (L.t > 0) return; L.t = 0.5;
    if (L.fuse > 0) { L.fuse -= 0.5; if (L.fuse <= 0) blow(L); return; }
    var att = (g.mission122 && g.mission122.attacker) || (g._battle && g._battle.attacker) || (L.map.hist122 && L.map.hist122.attacker) || 1, q = L.q, o = L.off, x = (cellCenter(q.x0 + o) + cellCenter(q.x1 + o)) / 2, z0 = cellCenter(q.z0 + o), z1 = cellCenter(q.z1 + o), foe = 1e9, own = 1e9;
    for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (!u.alive || u.surrendered || u.team === 0 || u.def.floats) continue; var dz = u.pos.z < z0 ? z0 - u.pos.z : u.pos.z > z1 ? u.pos.z - z1 : 0, d = Math.hypot(u.pos.x - x, dz); if (u.team === att) foe = Math.min(foe, d); else own = Math.min(own, d); }
    if (foe > NEAR) return;
    if (own > GUARD) { if (foe < 5) { L.done = true; g.bridge122 = { son: 'up' }; if (g.ui && g.ui.toast) g.ui.toast('The canal bridge is taken whole', 'good'); } return; }
    if (!L.sure && Math.random() >= WIRED) { L.done = true; g.bridge122 = { son: 'up' }; return; }                     // a wire cut by a shell, a cap that failed
    L.fuse = FUSE;
  }
  /** drawn at the canal: the round pier always, and the span in the water when it is down. A swing bridge of plate girders by the sheet and the accounts; its measures are a GUESS */
  var wrecked = {
    a: null, M: null,
    at: function (C, off, at, mat, rw) { this.a = { at: at, mat: mat, rw: rw }; this.M = null; this.draw(); },
    draw: function () {
      var L = LIVE, A = this.a, self = this; if (!L || !A || !window.THREE) return; var f = function () {
        if (self.M) { A.rw.remove(self.M); self.M.geometry.dispose(); self.M = null; }
        var B = bag(), q = L.q, w = A.at((q.x0 + q.x1 + 1) / 2, (q.z0 + q.z1 + 1) / 2), yw = L.water * HSCALE, o = [w[0], yw, w[1]], top = (L.h - L.water) * 3 - 0.9, down = L.st === 'blown', H = Math.PI / 2, k, s;
        B.tower(o, 14, 3.1, -3, 2.9, down ? 0.9 : top, stone); B.tower(o, 14, 3.15, down ? 0.3 : top - 0.5, 3.15, down ? 0.9 : top, pale); B.tower(o, 14, 3.1, down ? 0.9 : top, 0.02, down ? 1.0 : top + 0.05, stone);
        if (down) for (s = -1; s <= 1; s += 2) {                                   // each half hangs from the pier into the water, twisted, one girder deeper than the other
          var yaw = H + s * 0.09, p = function (u, v, y) { return [w[0] + (Math.cos(yaw) * u + Math.sin(yaw) * v) / 4, yw + y / 4, w[1] + (-Math.sin(yaw) * u + Math.cos(yaw) * v) / 4]; };
          for (k = -1; k <= 1; k += 2) { B.box(p(s * 7.6, k * 2.5, 0.05 + k * s * 0.35), 5.9, 0.55, 0.10, yaw, -s * (0.17 + k * 0.05), iron); B.box(p(s * 7.6, k * 2.5, 0.60 + k * s * 0.35), 5.9, 0.05, 0.22, yaw, -s * (0.17 + k * 0.05), iron); }
          for (k = 0; k < 7; k++) B.box(p(s * (3.2 + k * 1.45), 0, 0.72 - k * 0.25), 0.16, 0.10, 2.6, yaw + (k % 3 - 1) * 0.05, 0, iron);
          for (k = 0; k < 9; k++) if (k % 4 !== 2) B.box(p(s * (3.4 + k * 0.62), (k % 3 - 1) * 0.5, 1.0 - k * 0.11), 0.24, 0.05, 1.7 + (k % 2) * 0.6, yaw + (k % 5 - 2) * 0.09, (k % 2) * 0.08, wood);
        }
        self.M = B.mesh(A.mat, null); if (self.M) A.rw.add(self.M);
      };
      if (window.cosmeticScope) window.cosmeticScope(f); else f();
    },
  };

  function lay(c) {
    var C = open(); if (!C) { console.warn('Son: no data (assets/maps/son122.data.js, built by tools/citymap122/son)'); return; }
    C.main = C.main0 || (C.main0 = C.main); MILL = C.D.mill; var REG = window.Landmarks122 && Landmarks122.REG || {}; if (!C.D.marks0) C.D.marks0 = C.D.landmarks || []; C.D.landmarks = C.D.marks0.filter(function (q) { return REG[q.id]; });
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line }; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_);
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }
  /** for the tests and the probes: how the bridge stands, and blow it now */
  window.Son122 = {
    state: function () { return LIVE; }, stands: stands, blow: function () { if (LIVE && LIVE.st === 'up') blow(LIVE); return LIVE && LIVE.st; },
    /** lay the ten cells anew in one of the three states: the tests, the probes and the pictures, never a battle */
    set: function (st) { var L = LIVE; if (!L) return null; L.st = st; L.done = true; wipe(L); lie(L); register(L); if (L.T._touch) for (var z = L.q.z0 - 1; z <= L.q.z1 + 1; z++) for (var x = L.q.x0 - 1; x <= L.q.x1 + 1; x++) L.T._touch(x + L.off, z + L.off, 2); L.T.heightsDirty = L.T.colorsDirty = true; wrecked.draw(); return st; },
  };

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (U.S. Army), chapters VI and VII; Dutch accounts of the bridge (facts only). What each says and where they differ: .claude/wip122/son/NOTES.md.
  // Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  /** a post by name (`Missions122`, depDefend: the first section whose name begins so, the middle of its zone, the way it looks: 0 south, 3.14 north); it stays where it is. Fifty metres across: the manual throws a zone under forty-eight away */
  var post = function (who, x, y, face) { return Object.assign(r(x - 26, y - 26, x + 26, y + 26, true, 'outpost'), { who: who, face: face, stay: true }); };
  var P5 = ['uspara', 'uspara', 'uspara', 'uspara', 'uspara'], V6 = ['gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks'], G7 = ['gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren'];
  var base = {
    name: 'Son 1944 — to scale', era: 'Market Garden', seed: 17944, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.36, damp122: true, ready: false,
    serves122: ['market122:son'],                                                 // two battles on one ground: the campaign takes the one whose attacker is the day's
    wrecks122: [], tick122: tick,
    credits: 'Laid on the survey sheet of 1940 (Kadaster, by way of Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the fighting: U.S. Army official history',
    brief: {
      op: 'MARKET GARDEN', date: '17 September 1944', hour: 15 * 60 + 30, clock: 50,
      place: 'Son · the village street and the bridge over the Wilhelmina canal',
      weather: 'clear', player: 1, attacker: 1,
      situation: 'Two hours ago the heath up the road filled with parachutes. One regiment has this bridge to take before anybody thinks of blowing it. The armoured column that is to use it has only just started, thirty kilometres to the south.',
      mission: 'Go down the village street and through the woods beside it, both at once, and get onto the bridge. If it goes up in your face, get men over all the same: somebody has to stand on the south bank when the engineers come.',
      intel: 'Flak gunners who were put here against aeroplanes, a platoon of them perhaps. An 88 can see the length of the street, a light gun stands by the canal, machine guns are in the houses at the water. They have had time to lay charges.',
      history: 'The gun before the school was knocked out with a bazooka. The first men were within a hundred metres of the water when the bridge went up and timber rained down on them. The pier in the middle stood. Men went over on whatever would float, on timber laid from bank to pier to bank, far into the night. A Bailey bridge carried the first tanks across on the morning of the 19th, at a quarter past six.',
    },
    hist122: {
      type: 'hasty', attacker: 1, clockMin: 50, date: '17 September 1944', key: 'The canal bridge',
      zones: {
        1: [r(-810, 560, -560, 738), r(-540, 640, -300, 738), r(-810, 330, -660, 540)],                                  // off the landing field: the heath, the wood behind it, the lane from the west
        // a post at the church, the gun and the main body before the school, headquarters and the rest at the water, somebody on the far bank: the three guns and the far bank by name, or the manual puts everybody
        // where the attack comes from and nobody is left to blow the bridge (the first battle, seed 7: 66 men north of it, none at it)
        2: [r(10, 330, 180, 480, true, 'outpost'), r(-130, 60, 30, 320, true), r(-120, -126, 60, 30, true), r(-130, -330, 60, -196, true),
          post('8.8 cm Flak', -20, 236, 2.57), post('2 cm Flak', -150, -104, 3.14), post('s.M.G.-Trupp', -84, -224, 3.14), post('Pak 2', -20, 236, 2.57), post('Pak 1', -150, -104, 3.14), post('3. Gruppe', -84, -224, 3.14)],
      },
      forces: { 1: { id: 'us_para_44', name: '506th Parachute Infantry', att: { us_hmg: 1, us_81: 1, us_baz: 1, us_eng: 1 } }, 2: { id: 'ger_gren_44', name: 'Flak battery and the bridge guard', str: 0.4, q: 0, att: { ger_88: 1, ger_f20: 1 } } },
    },
    terrain: lay, objectives: FLAGS,
    win: { kind: 'seize', team: 1, flags: ['The canal bridge', 'The houses on the south bank'], before: 50 * 60,
      win: 'There are paratroopers in the café on the south bank and the engineers are already measuring. Somebody has put a plank from the pier to the wall and is charging for the crossing.',
      lose: 'It is getting dark, and the canal is still between the regiment and the road it came for.' },
    deploy: function (o) {
      var d = put_(o);
      // two battalions down the main road and one through the woods past the sanatorium; a company's strength of them on the map: BALANCE
      d(-700, 660, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-620, 700, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-640, 620, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-760, 620, 1, ['usmortar', 'usmortar', 'ussmg', 'uspara', 'uspara']);
      d(-480, 700, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-400, 690, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-340, 710, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      d(-760, 460, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-700, 420, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-740, 380, 1, ['ussmg'].concat(P5, ['uspara', 'usbar']));
      // one 88 on the street before the school (its place there a GUESS), a light gun in the field west of the bridge, machine guns by the water; some fifty men: BALANCE
      d(-20, 236, 2, ['flak88']); d(-60, 214, 2, ['gerofficer', 'germp40'].concat(V6, ['mg34'])); d(90, 480, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'mg42']); d(-150, -104, 2, ['flak38']);
      d(-80, -96, 2, ['gerofficer', 'gersani', 'germp40'].concat(V6, ['mg42'])); d(-90, -226, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'mg42', 'panzerfaust']); d(6, -300, 2, ['germortar', 'gervolks', 'gervolks']); d(-150, 100, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'mg34']);
    },
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: Tuesday the 19th, a quarter past five. Panthers along the canal ---------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Son 1944 — tanks on the dike', seed: 19944,
    brief: {
      op: 'MARKET GARDEN', date: '19 September 1944', hour: 17 * 60 + 15, clock: 45,
      place: 'Son · the Bailey bridge and the road south of it',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'The engineers had their bridge over the canal at a quarter past six this morning, and since then the lorries have gone over it nose to tail. The battalions that took this place are at Eindhoven and at Best. Round the bridge there is a headquarters, some glider infantry and whoever has stopped to ask the way.',
      mission: 'Keep them off the bridge. Their tanks are too heavy to drive over it, but one of them in front of it is enough to close the road to Nijmegen.',
      intel: 'Panthers, not many, coming over the meadows from Nuenen and along the dike of the canal, infantry in half-tracks with them. If they are lucky somebody will come from the side of Best as well.',
      history: 'The first Panther came along the south dike to within shouting distance of the bridge and set a lorry on it alight. The commander of the division fetched men and one 57 mm gun from the landing field himself; the gun knocked out a tank, a bazooka another, and at dark the rest drew off. The wet meadows of the Dommel had kept them on two or three lanes. They came again the next morning and got no farther.',
    },
    hist122: {
      type: 'assault', attacker: 2, clockMin: 45, date: '19 September 1944', key: 'The canal bridge',
      zones: {
        1: [r(-130, -400, 60, -196, true), r(-60, -560, 110, -430, true), r(190, -470, 330, -330, true), r(-120, -126, 60, 40, true), r(10, 330, 180, 480, true)],
        // from Helmond: along the canal's dike, and over the meadows by the field lane; and infantry from Best. The manual sends vehicles where it finds a road, so the third has none (it had: every Panther began in the west)
        2: [r(500, -330, 714, -152), r(484, -690, 714, -506), r(-810, -330, -690, -200)],
      },
      forces: { 1: { id: 'us_para_44', name: '327th Glider Infantry and men of the 506th', att: { us_57: 1, us_hmg: 1, us_baz: 1, us_81: 1 } }, 2: { id: 'ger_pzgren_gp', name: 'Panzer-Brigade 107', str: 0.6, att: { ger_panth: 1 } } },
    },
    terrain: lay, objectives: FLAGS,
    win: { kind: 'hold', team: 1, flags: ['The canal bridge', 'The houses on the south bank'], until: 45 * 60,
      win: 'The lorry on the bridge has been pushed into the canal and the next one is already over. Out in the meadow a tank is burning by itself.',
      lose: 'A Panther stands at the end of the bridge with its gun pointing up the village street. North of here nobody will get petrol tonight.' },
    deploy: function (o) {
      var d = put_(o);
      // a platoon and a half of glider men with one 57 mm gun, a company of the 506th come back, the headquarters' guard: BALANCE
      d(-20, -240, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(20, -214, 1, ['us57mm']); d(-80, -300, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(20, -470, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-10, -520, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      d(250, -390, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-60, -100, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-10, -80, 1, ['usmortar', 'usmortar']); d(100, 440, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar'])); d(-90, 120, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka']));
      // Panzer-Brigade 107: a company of Panthers and a battalion in half-tracks were on their way (MacDonald); four tanks and six carriers are the campaign's own figure
      d(560, -610, 2, ['panther']); d(520, -640, 2, ['panther']); d(610, -180, 2, ['panther']); d(660, -190, 2, ['panther']); d(600, -650, 2, ['gerhalftrack', 'gerhalftrack', 'gerofficer', 'germp40'].concat(G7, ['mg42'])); d(660, -640, 2, ['gerhalftrack', 'germp40'].concat(G7, ['mg42', 'panzerfaust']));
      d(620, -540, 2, ['gerhalftrack', 'gersani', 'germp40'].concat(G7, ['mg42'])); d(640, -270, 2, ['gerhalftrack', 'gerhalftrack', 'germp40'].concat(G7, ['mg34']));
      // the 59. Division out of Best
      d(-750, -240, 2, ['gerofficer', 'germp40'].concat(V6, ['mg42'])); d(-750, -300, 2, ['germp40'].concat(V6, ['mg34', 'panzerfaust']));
    },
  }));
})();
