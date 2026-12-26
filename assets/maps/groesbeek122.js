/* ===========================================================================
 * GROESBEEK, 17-21 SEPTEMBER 1944 (round 122), to scale: 368 cells of 6 m,
 * turned 44 degrees so that the long sand lanes lie on the grid (right is
 * south-east). The south end of landing zone N: Breedeweg with its church, the
 * mill fork, the wet meadows of the Bruuk, Knapheide and Grafwegen, the fields
 * between them, the frontier and the edge of the Reichswald. Lanes, fields,
 * trees, houses and heights are data built by tools/citymap122/groesbeek
 * (groesbeek122.data.js) from the 1:25,000 sheets of 1932 and 1940 and the
 * Dutch height model; this file is the battles and the look of open farmland
 * in the middle of September. What grew on which field is a guess.
 * Sources and the research: .claude/wip122/groesbeek/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 368, X0 = -1104, Y1 = 1104, KEY = 'groesbeek';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var STREET = 1, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/groesbeek/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, CHURCHYARD = 14, DITCH = 15;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan with what the pipeline's own reader does not know: heights in sixteen bits, the cover of every cell, what each road is made of */
  function open() {
    var C = CM.open(KEY); if (!C || C.h16) return C;
    var un = function (s) { var a = atob(s), o = new Uint8Array(N * N), k = 0; for (var i = 0; i < a.length; i += 2) { o.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); } return o; }, hi = un(C.D.h), lo = atob(C.D.h2);
    for (var i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | lo.charCodeAt(i)) / 1000 - 20;
    C.cov = un(C.D.cov); C.rs = un(C.D.rs); C.h16 = true; return C;
  }
  /** what the cell's own dice make of a 'tree' (`Obstacles.add` throws the same): 0 a broad one, 1 a poplar, 2 an apple, 3 a birch or a poplar */
  function sort(x, z) { if (typeof mulberry32 !== 'function') return 0; var q = mulberry32(x * 977 + z * 31 + 7); if (q() < 0.22) return 3; var v = Math.floor(q() * 12); return v < 8 ? 0 : v < 10 ? 1 : 2; }

  // ---- the ground: stubble and turnips, potatoes, beet and ploughland, pasture, the Bruuk's hay meadows, pine floor under the Reichswald ---
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 ? Y.tarmac : s === 2 ? Y.cobble : s === 3 ? (u < 0.85 ? Y.gravel : Y.dirttrack) : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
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
      else if (v === PASTURE) t = n < 0.68 ? Y.pasture : Y.roughgrass; else if (v === HAY) t = n < 0.46 ? Y.grass : n < 0.74 ? Y.pasture : Y.roughgrass; else if (v === ORCHARD) t = Y.pasture; else if (v === PINE) t = Y.pinefloor; else continue;
      if (t === T.type[g]) continue; I.push(g); W.push(T.type[g]); O.push(t); }
    if (window.Lanes122 && C.D.lanes) {                                           // a lane's cells are drawn as the ground beside them: the lane itself is drawn along its line (lanes122.js)
      var as = new Uint8Array(N * N), K = C.kind, k; for (k = 0; k < N * N; k++) as[k] = T.type[(((k / N) | 0) + off) * c.G + k % N + off]; for (k = 0; k < I.length; k++) as[((I[k] / c.G | 0) - off) * N + I[k] % c.G - off] = O[k];
      for (z = 0; z < N; z++) for (x = 0; x < N; x++) { i = z * N + x; if (K[i] !== STREET) continue; var votes = {}, best = -1; g = (z + off) * c.G + x + off;
        for (var r = 1; r < 4 && best < 0; r++) for (var b = -r; b <= r; b++) for (var a = -r; a <= r; a++) { var X = x + a, Z = z + b, j = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || K[j] === STREET) continue; var y = as[j]; if (y === Y.mud || y === Y.rubble || y === Y.water || y === Y.gravel) continue; votes[y] = (votes[y] || 0) + 1; if (best < 0 || votes[y] > votes[best]) best = y; }
        if (best < 0) best = Y.grass; if (best !== T.type[g]) { I.push(g); W.push(T.type[g]); O.push(+best); } }
    }
    T._drawOv120 = { idx: Int32Array.from(I), was: Uint8Array.from(W), to: Uint8Array.from(O) };
  }
  /** a saddle roof along the longer side of a larger building: the runtime's hip leaves a slot over an odd width */
  function roof(S, cells, on, f) {
    var M = window.Structures, G = GRID, x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, i; for (i = 0; i < cells.length; i += 2) { x0 = Math.min(x0, cells[i]); x1 = Math.max(x1, cells[i]); z0 = Math.min(z0, cells[i + 1]); z1 = Math.max(z1, cells[i + 1]); }
    var X = x1 - x0 >= z1 - z0, s = X ? G : 1; for (i = 0; i < cells.length; i += 2) { var q = cells[i + 1] * G + cells[i], a = 0, b = 0; while (on[q - (a + 1) * s]) a++; while (on[q + (b + 1) * s]) b++;
      S.setRoof(cells[i], cells[i + 1], f - 1, M.M_TILE, a === b ? (X ? 5 : 6) : X ? (a < b ? 1 : 3) : (a < b ? 4 : 2), Math.min(7, a, b)); }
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

  // ---- a farmhouse of the sands that stands: brick, now and then whitewashed, one storey under a high tiled roof --------------------------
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

  // ---- trees where the sheet has them, hedges, orchards, the wood, slit trenches ------------------------------------------------------------
  var DAY = 18, GLIDERS = 0;                                                      // which day the ground is laid for; how many lifts lie on the field (1 the 17th's, 2 the 18th's too)
  /** slit trenches of the outposts, metres of the plan */
  var DUG = [[668, 452], [676, 440], [560, -106], [566, -132], [96, -626], [104, -604], [-150, 300], [-140, 336], [-172, 288], [-500, -160], [-492, -140], [-520, -700], [-470, -742], [-440, -726], [-870, 150], [-860, 96]];
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q;
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; }, by = function (q, w) { return V[q - 1] === w || V[q + 1] === w || V[q - N] === w || V[q + N] === w; };
    var broad = function (a, b) { var s_ = sort(a + off, b + off); return s_ === 0 ? 'tree' : s_ === 1 && V[b * N + a] === HAY ? 'tree' : 'oak'; };           // poplars only down in the Bruuk
    DUG.forEach(function (p, k) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'foxhole'); if (k % 3 === 0) put(a + 1, b + 1, 'foxhole'); });
    // the sheet's own trees: along the lanes, in the hedges, in the farmyards
    var T = C.D.trees; for (q = 0; q < T.length; q += 3) { x = Math.floor(T[q]); z = Math.floor(T[q + 1]); v = V[z * N + x]; if (v === ORCHARD) continue; put(x, z, v === FARM && hsh(x, z, 17) < 0.35 ? 'tree' : broad(x, z)); }
    // its hedges, with a gap where a tree stands and a gate now and then
    var hedge = function (p) { for (var k = 0; k + 3 < p.length; k += 2) { var dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], L = Math.max(1, Math.ceil(Math.hypot(dx, dz) * 1.5)); for (var j = 0; j <= L; j++) { var a = Math.floor(p[k] + dx * j / L), b = Math.floor(p[k + 1] + dz * j / L); if (hsh(a, b, 24) < 0.93) put(a, b, 'hedge'); } } };
    C.D.hedges.forEach(hedge);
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
      } else if (v === FARM) { if (beside(i, STREET) || beside(i, 0)) continue; if (u < 0.020) put(x, z, 'haystack'); else if (u < 0.032) put(x, z, 'cart'); else if (u < 0.044) put(x, z, 'logstack'); else if (u < 0.056) put(x, z, 'crate'); else if (u < 0.080) put(x, z, 'bush'); }
      else if (v === HAY || v === PASTURE) { if (u < 0.0012) put(x, z, v === HAY ? 'tree' : 'oak'); else if (u > 0.9988) put(x, z, 'bush'); }
      else if (v === STUBBLE) { if (u < 0.0011) put(x, z, 'haystack'); }
    }
    sow(c, C, off);
  }

  // ---- the country past the edge of the sheet ----------------------------------------------------------------------------------------
  /** As OOSTERBEEK has it (after STALINGRAD's `beyond`), here with no river: the margin of the map laid on once more behind the edge, mirrored: the ground at its own heights in the terrain's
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

  // ---- drawn over the houses of the plan: the mill's upper works and the turret of the church -----------------------------------------------------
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
      var w = at(x1 + 0.1, (z0 + z1 + 1) / 2), o = [w[0], top(x1, z0, p.f), w[1]]; tower(o, 4, 2.3, 0, 2.3, 9.6, brick, Math.PI / 2); tower(o, 4, 2.7, 9.6, 2.7, 10.0, pale, Math.PI / 2); tower(o, 4, 2.6, 10.0, 0.02, 18.0, slate, Math.PI / 2);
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

  function lay(c) {
    var C = open(); if (!C) { console.warn('Groesbeek: no data (assets/maps/groesbeek122.data.js, built by tools/citymap122/groesbeek)'); return; }
    C.main = C.main0 || (C.main0 = C.main); MILL = C.D.mill;
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof }; HOUSE = CM.house; CM._roof = roof; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY); } finally { for (var k in was) CM[k] = was[k]; }
    // what came down here: the gliders of the 17th and the 18th and the canopies (LANDMARKS2's models). Laid with the houses, because a hull is cover whether anything is drawn or not
    if (GLIDERS && C.D.gliders && window.Landmarks122 && Landmarks122.gliders) {
      var o_ = CM.live && CM.live.off || 0, K_ = ['waco', 'horsa'], S_ = [['shut', 'open', 'broken'], ['whole', 'off', 'broken']], H_ = ['camo', 'white', 'red', 'yellow', 'blue'];
      Landmarks122.gliders(window.game, C.D.gliders.filter(function (v) { return v[5] <= GLIDERS; }).map(function (v) { return { k: K_[v[3]], x: v[0] + o_, z: v[1] + o_, a: 90 - v[2], s: S_[v[3]][v[4]] }; })
        .concat(C.D.chutes.filter(function (v) { return v[2] <= GLIDERS; }).map(function (v) { return { k: 'chute', x: v[0] + o_, z: v[1] + o_, s: H_[v[3]] }; })));
    }
    if (window.document) paint(c, C, CM.live && CM.live.off || 0);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + ((CM.live && CM.live.off || 0) - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  function layFor(day, lifts) { return function (c) { DAY = day; GLIDERS = lifts | 0; lay(c); }; }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (U.S. Army), pp. 159-178; J. C. Warren, USAF Historical Study 97, pp. 101-123; Capt. J. Tallerday, a company commander of the
  // 505th (Infantry School paper, 1948-49). What each says, and where they differ: .claude/wip122/groesbeek/NOTES.md. Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  var G9 = ['gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren'], V9 = ['gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks'], P5 = ['uspara', 'uspara', 'uspara', 'uspara', 'uspara'];
  var base = {
    name: 'Groesbeek 1944 — to scale', era: 'Market Garden', seed: 18944, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.30, damp122: true, ready: false,
    serves122: ['market122:groesbeek'], days122: [0, 1],                          // the campaign's days (0 = the 17th): when the Germans attack here on the first two
    wrecks122: [],
    credits: 'Laid on the 1:25,000 sheets of 1932 and 1940 (Kadaster, Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the fighting: U.S. Army and U.S. Air Force histories',
    brief: {
      op: 'MARKET GARDEN', date: '18 September 1944', hour: 8 * 60 + 40, clock: 45,
      place: 'Groesbeek · Breedeweg, the Bruuk and Grafwegen, under the Reichswald',
      weather: 'clear', player: 1, attacker: 2,
      situation: 'You came down here yesterday, in open fields. The regiment went on to the ridge and the bridges. What stayed below is a string of outposts, a squad in this farm and a squad in that one, with the German frontier across the fields and a forest standing on it. At two this afternoon the second lift comes in to land on this ground.',
      mission: 'Slow them. No squad down there can stop what is coming, but each can make it lie down in the open and get up again. Fall back from lane to lane, and keep the church crossing and the mill fork: from there you can take the rest back.',
      intel: 'Men out of the Reichswald in three groups, one on each street. Units put together in a hurry: convalescents, searchlight crews, replacements nobody had claimed. They have 20 mm Flak on wheels, a few mortars, and orders to attack all the same.',
      history: 'They came between eight and ten and went over the landing ground, because there was hardly anyone on it. At twenty to one the 505th went down the slope at them, one company and part of another, and by ten to two the ground was clear again. The first gliders turned in over Groesbeek about an hour later.',
    },
    hist122: {
      type: 'delay', attacker: 2, clockMin: 45, date: '18 September 1944', key: 'Breedeweg church',
      zones: {
        // a squad in this farm and a squad in that one: the Bruuk road and the Breedeweg toward the frontier, Kruishoeve, Grafwegen; behind them the church, the mill and the Knapheide corner
        1: [r(-640, -270, -400, -10, true), r(-270, 220, -60, 400, true), r(-80, -760, 140, -540, true), r(560, 390, 740, 530, true), r(470, -190, 610, -50, true), r(-1000, 30, -810, 270, true), r(-630, -860, -400, -700, true)],
        2: [r(900, 300, 1098, 640), r(945, -200, 1098, 130), r(925, -520, 1098, -290)],
      },
      forces: {
        1: { id: 'us_para_44', name: '3rd Battalion, 505th Parachute Infantry', str: 0.6, att: { us_81: 1, us_57: 1, us_hmg: 1 } },
        2: { id: 'ger_gren_44', name: '406. Division z. b. V.', str: 0.9, q: 0, att: { ger_f20: 2, ger_8cm: 1, ger_spaeh: 1 } },
      },
    },
    terrain: layFor(18, 1),
    objectives: FLAGS,
    win: { kind: 'hold', team: 1, flags: ['Breedeweg church', 'The mill fork'], until: 45 * 60,
      win: 'They have the fields, and that is all they have. The crossing is ours, and it is all downhill from here.',
      lose: 'There are Germans at the church, and nothing between them and the ridge but a road. In a few hours the gliders will come down in the middle of it.' },
    deploy: function (o) {
      var d = put_(o);
      // The outposts. How many men the 3rd Battalion had down here that morning no source says ("not enough infantry could be spared"): a company's strength less a platoon is BALANCE
      d(655, 452, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka'])); d(540, -100, 1, ['ussmg'].concat(P5, ['usbar'])); d(48, -610, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      d(-166, 300, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal', 'bazooka'])); d(-490, -140, 1, ['usofficer', 'usmedic', 'usfo', 'ussmg'].concat(P5, ['usbar', 'bazooka'])); d(-440, -122, 1, ['us57mm']);
      d(-872, 92, 1, ['ussmg'].concat(P5, ['usbar'])); d(-850, 150, 1, ['us60mm', 'us60mm']); d(-492, -742, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      // "Two understrength battalions" and about 2,300 men on the whole front of the zone (MacDonald; Chaisson), in three groups: one on each street here. Rear-area men, with 20 mm guns
      // on half-tracks: the Flakpanzer and the armoured car carry that gun in this game. The share that fell to this field is BALANCE: 140 men against 61 in this list (156 against 95 when the sections are filled up and the crews counted; a second wave goes on toward two to one), where the sources have thin outposts and "not enough infantry" against whole battalions (main's rule for an attack: two to three to one)
      d(930, 520, 2, ['gerofficer', 'germp40'].concat(G9, ['mg34'])); d(955, 440, 2, ['germp40'].concat(V9, ['mg42'])); d(1000, 540, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(1040, 460, 2, ['germp40'].concat(V9, ['gervolks'])); d(985, 610, 2, ['gerflakpz38t']);
      d(960, -50, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(970, -150, 2, ['germp40'].concat(G9, ['mg34'])); d(1010, 10, 2, ['germp40'].concat(V9, ['mg34'])); d(1040, -110, 2, ['germp40'].concat(V9, ['gervolks', 'panzerfaust'])); d(1000, -80, 2, ['gerflakpz38t', 'sdkfz222']);
      d(950, -360, 2, ['gerofficer', 'germp40'].concat(G9, ['mg42'])); d(965, -440, 2, ['germp40'].concat(V9, ['mg34'])); d(1010, -380, 2, ['germp40'].concat(V9, ['gervolks', 'panzerfaust'])); d(1030, -460, 2, ['sdkfz222']); d(1070, 60, 2, ['germortar', 'germortar', 'gervolks', 'gervolks']); d(1060, -330, 2, ['germp40'].concat(V9, ['mg34']));
      d(1070, 590, 2, ['germp40'].concat(V9, ['gervolks', 'mg34'])); d(1078, -60, 2, ['germp40'].concat(V9, ['gervolks', 'panzerfaust', 'gervolks']));
    },
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: twenty to one the same day. Two companies down the slope, and the gliders are in the air -----------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Groesbeek 1944 — the landing ground', seed: 18440, days122: [0, 9],    // whenever the Americans attack here
    brief: {
      op: 'MARKET GARDEN', date: '18 September 1944', hour: 12 * 60 + 40, clock: 40,
      place: 'Groesbeek · from the ridge road down to the frontier',
      weather: 'clear', player: 1, attacker: 1,
      situation: 'The Germans have been on the landing ground since breakfast. More than two hundred gliders are on their way to this field, and nobody can turn them round. They are due at two.',
      mission: 'Go down the slope and take the ground back: Kruishoeve, Grafwegen, and the farms along the Breedeweg as far as the boundary post. Do not stop to clear every ditch. If their 20 mm guns are still in those fields when the gliders come in, it will be a massacre.',
      intel: 'Two weak battalions spread over a mile and a half of open fields, and not dug in. Machine guns in the farms, 20 mm Flak behind the hedges.',
      history: 'Company C went at them down the open slope with part of Company I to help it, and by ten to two the zone was clear. The gliders began to come in about an hour later. Most came down close to Knapheide; some flew on over the frontier into the wood, and their men walked back that night.',
    },
    hist122: {
      type: 'counter', attacker: 1, clockMin: 40, date: '18 September 1944', key: 'Kruishoeve',
      zones: { 1: [r(-900, -420, -520, -40), r(-1000, 60, -640, 380), r(-760, -900, -420, -640)], 2: [r(-260, 210, -40, 410), r(-90, -770, 150, -540), r(120, -240, 420, 20), r(560, -230, 780, -30), r(640, 380, 840, 560)] },
      forces: { 1: { id: 'us_para_44', name: 'Company C, 505th Parachute Infantry', att: { us_81: 1, us_hmg: 1, us_fo: 1 } }, 2: { id: 'ger_gren_44', name: '406. Division z. b. V.', str: 0.7, q: 0, att: { ger_f20: 2 } } },
    },
    terrain: layFor(18, 1),
    win: { kind: 'seize', team: 1, flags: ['Kruishoeve', 'Grafwegen', 'Boundary post 596'], before: 40 * 60,
      win: 'The fields are empty as far as the trees. Somebody has laid out the panels, and somebody else has heard engines.',
      lose: 'The first ones have cut loose and are turning in, and there are still tracers coming up out of the turnips.' },
    deploy: function (o) {
      var d = put_(o);
      // Company C of the 1st Battalion with help from Company I of the 3rd (Warren): their strength here is the table's less the losses of the drop
      d(-560, -190, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['usbar', 'bazooka'])); d(-580, -260, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-620, -200, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      d(-590, -720, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-520, -700, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-560, -800, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      d(-760, 240, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['usbar', 'bazooka'])); d(-700, 180, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-800, 300, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      d(-700, -120, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-860, 90, 1, ['usmortar', 'usmortar', 'usfo']); d(-660, -300, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka']));
      // the men of the morning, thinned out and not dug in: three for four of the Americans is BALANCE; the sources give them "two understrength battalions" on a front three times this one, and say that one company and part of another had them off it in seventy minutes
      d(-160, 300, 2, ['gerofficer', 'germp40'].concat(G9, ['mg42'])); d(-120, 250, 2, ['germp40'].concat(V9, ['mg34'])); d(-60, 350, 2, ['flak38']); d(30, -620, 2, ['gerofficer', 'germp40'].concat(G9, ['mg42'])); d(90, -590, 2, ['germp40'].concat(V9, ['mg34']));
      d(270, -90, 2, ['germp40'].concat(V9, ['mg34'])); d(330, -150, 2, ['flak38']); d(640, -100, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(700, -150, 2, ['germp40'].concat(V9)); d(740, -110, 2, ['gerflakpz38t', 'germortar']);
      d(740, 470, 2, ['germp40'].concat(V9, ['mg34']));
    },
  }));

  // ---- the third: a quarter to three. Eleven flak wagons out of the trees -----------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Groesbeek 1944 — eleven flak wagons', seed: 18255, serves122: null, days122: null,
    brief: {
      op: 'MARKET GARDEN', date: '18 September 1944', hour: 14 * 60 + 55, clock: 45,
      place: 'Groesbeek · the Breedeweg and the Bruuk road',
      weather: 'clear', player: 1, attacker: 2,
      situation: 'The gliders are down. They stand in every field between here and Knapheide, on their noses, on one wing, in the hedges, and there are men running between them with boxes. Behind the 3rd Battalion’s line it looks like a fair. In front of it, at five to three, something with an engine came out of the Reichswald.',
      mission: 'Keep them off the gliders. There are guns and jeeps in there that were in England this morning. Hold the crossing at the church and Kruishoeve, and stop the vehicles in the open, before they are among the farms.',
      intel: 'Three companies, with eleven tanks or Flak wagons: 20 mm guns on half-tracks for the most part, thin armour, a great deal of noise. Your 57s are sited on the streets and the pack howitzers of the 376th are listening.',
      history: 'The 3rd Battalion and the artillery stopped them in the fields, and five of the eleven stayed there. There was fighting at Bruuk, at Breedeweg and at Grafwegen, and each time they went back to the trees. The whole regiment lost sixty-three men that day.',
    },
    hist122: {
      type: 'armour', attacker: 2, clockMin: 45, date: '18 September 1944', key: 'Breedeweg church',
      zones: { 1: [r(-640, -270, -400, -10, true), r(-270, 220, -60, 400, true), r(-80, -760, 140, -540, true), r(100, -230, 420, 20, true), r(180, 300, 420, 520, true)], 2: [r(900, 300, 1098, 640), r(945, -200, 1098, 130), r(925, -520, 1098, -290)] },
      forces: { 1: { id: 'us_para_44', name: '3rd Battalion, 505th Parachute Infantry', att: { us_57: 2, us_81: 1, us_hmg: 1, us_baz: 1, us_fo: 1 } }, 2: { id: 'ger_gren_44', name: '406. Division z. b. V.', q: 0, att: { ger_f20: 2, ger_8cm: 1, ger_pzspaeh: 1 } } },
    },
    terrain: layFor(18, 2),
    win: { kind: 'hold', team: 1, flags: ['Breedeweg church', 'Kruishoeve'], until: 45 * 60,
      win: 'Five of them are burning in the stubble, and the rest have gone back to where they came from. Behind you they are still unloading.',
      lose: 'They are driving down the rows of gliders. A glider is plywood, and canvas, and a great deal of gasoline.' },
    deploy: function (o) {
    // (round 122, 26 December) Weighed anew: 180 against 59 on the field. With more in the defence the attack never had a chance, computer against computer.
      var d = put_(o);
      // the 3rd Battalion's line after noon: the three streets half way to the frontier; the 57s that came in on the 17th; the 376th's observer
      d(-160, 300, 1, ['usofficer', 'ussmg'].concat(P5, ['usbar', 'us30cal', 'bazooka'])); d(300, 380, 1, ['us57mm']); d(240, -90, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka']));
 d(48, -610, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-490, -140, 1, ['usofficer', 'usmedic', 'usfo', 'ussmg'].concat(P5, ['usbar', 'bazooka'])); d(-600, -200, 1, ['usmortar']);
      // three companies and eleven vehicles (Warren; Tallerday counted "eleven tanks or flak wagons"): the vehicles by the count, the men about two to one, BALANCE
      d(930, 520, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(955, 430, 2, ['germp40'].concat(V9, ['mg34'])); d(1010, 540, 2, ['germp40'].concat(V9, ['mg34', 'panzerfaust'])); d(1040, 440, 2, ['germp40'].concat(V9, ['gervolks'])); d(990, 600, 2, ['gerflakpz38t', 'gerhalftrack', 'sdkfz222']);
      d(960, -50, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(945, -110, 2, ['germp40'].concat(G9, ['mg42', 'panzerfaust'])); d(970, -160, 2, ['germp40'].concat(G9, ['mg34'])); d(1010, 30, 2, ['germp40'].concat(V9, ['mg42'])); d(1040, -120, 2, ['germp40'].concat(V9, ['gervolks', 'panzerfaust'])); d(1075, -40, 2, ['germp40'].concat(V9, ['mg34'])); d(1000, -90, 2, ['gerflakpz38t', 'gerflakpz38t', 'gerhalftrack', 'sdkfz222']);
      d(950, -360, 2, ['gerofficer', 'germp40'].concat(G9, ['mg42'])); d(965, -440, 2, ['germp40'].concat(V9, ['mg34'])); d(1010, -380, 2, ['germp40'].concat(V9, ['gervolks', 'panzerfaust'])); d(1060, -330, 2, ['germp40'].concat(V9, ['mg34'])); d(1020, -470, 2, ['gerflakpz38t', 'gerhalftrack', 'gerhalftrack', 'sdkfz222']); d(1070, 80, 2, ['germortar', 'germortar', 'gervolks', 'gervolks']);
    },
  }));

  // ---- the fourth: the outposts, the night's end of the 20th. A company comes for a prisoner and a farm ---------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Groesbeek 1944 — the outpost at Grafwegen', seed: 20944, days122: [2, 9],
    brief: {
      op: 'MARKET GARDEN', date: '20 September 1944', hour: 17 * 60 + 30, clock: 30,
      place: 'Groesbeek · Grafwegen and ’t Hof',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'All day you have listened to other people’s battles: Mook on the right, Beek on the left, and a smoke over Nijmegen that must be the bridge. In front of the 3rd Battalion there is a street with farms on it, and at its end a forest that has been too quiet since noon.',
      mission: 'Keep the outpost at Grafwegen. It is the battalion’s eyes on the wood, and the only warning Knapheide has. Hold it with what is there and what you can bring down the hill.',
      intel: 'The enemy in front of this battalion has done more screening than fighting. If he comes here it will be a company, to see how thin we are.',
      history: 'It stayed at that. The strong groups went for the two ends of the ridge that day, Mook and Beek, and here there were only local attacks by an enemy who was screening. The next day was unusually quiet, and it was the 505th that went out to look for him.',
    },
    hist122: {
      type: 'raid', attacker: 2, clockMin: 30, date: '20 September 1944', key: 'Grafwegen',
      zones: { 1: [r(-80, -760, 140, -540, true), r(180, -760, 330, -620, true), r(-630, -860, -400, -700, true), r(100, -230, 300, 20, true)], 2: [r(925, -520, 1098, -290), r(945, -200, 1098, 60)] },
      forces: { 1: { id: 'us_para_44', name: '3rd Battalion, 505th Parachute Infantry', str: 0.5, att: { us_81: 1, us_hmg: 1 } }, 2: { id: 'ger_gren_44', name: 'Kampfgruppe Greschick', str: 0.7, q: 1, att: { ger_8cm: 1, ger_spaeh: 1 } } },
    },
    terrain: layFor(20, 2),
    win: { kind: 'hold', team: 1, flags: ['Grafwegen'], until: 30 * 60,
      win: 'They have gone back up the street, carrying some of theirs. The telephone to Knapheide still works.',
      lose: 'Nobody answers from Grafwegen. From here to the ridge it is a thousand yards of open field, and it is getting dark.' },
    deploy: function (o) {
    // (round 122, 26 December) Weighed anew: 100 against 43 on the field. With more in the defence the attack never had a chance, computer against computer.
      var d = put_(o);
      // a platoon forward and a platoon behind: the outpost line as Tallerday describes it; one company against it ("local attacks"). The figures are BALANCE: 96 men against 46, two to one
      d(48, -610, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal', 'bazooka'])); d(100, -650, 1, ['ussmg'].concat(P5, ['usbar'])); d(-492, -742, 1, ['usofficer', 'usmedic', 'usfo', 'ussmg'].concat(P5, ['uspara', 'usbar'])); d(-540, -790, 1, ['us60mm', 'us60mm']);
      d(950, -360, 2, ['gerofficer', 'gersani', 'germp40'].concat(G9, ['mg42'])); d(965, -430, 2, ['germp40'].concat(G9, ['gergren', 'mg42'])); d(1010, -380, 2, ['germp40'].concat(G9, ['gergren', 'gerengineer', 'gerengineer'])); d(1030, -450, 2, ['germp40'].concat(G9, ['mg34', 'panzerfaust'])); d(1060, -340, 2, ['germortar', 'germortar', 'gersniper', 'gergren']);
      d(960, -60, 2, ['gerofficer', 'germp40'].concat(G9, ['mg42'])); d(980, -140, 2, ['germp40'].concat(G9, ['gergren', 'mg34'])); d(1030, -90, 2, ['germp40'].concat(G9, ['gergren', 'panzerfaust'])); d(1060, 10, 2, ['gerhalftrack']); d(1075, -130, 2, ['germp40'].concat(G9, ['gergren', 'mg34'])); d(1078, -300, 2, ['germp40'].concat(G9, ['gergren']));
    },
  }));
})();
