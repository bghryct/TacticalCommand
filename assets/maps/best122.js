/* ===========================================================================
 * BEST, 18 AND 19 SEPTEMBER 1944 (round 122), to scale: 304 cells of 6 m,
 * turned 32 degrees so that the Wilhelmina Canal, the highway from Eindhoven to
 * Boxtel and the railway lie on the grid (right is east-north-east). Left the
 * railway and the heath, in the middle the highway up from the road bridge, on
 * the right the edge of the Sonse forest with its rides and pools, on top the
 * hamlets and the first houses of Best with the brickworks. Canal, roads, fields,
 * wooded banks, trees, houses and heights are data built by tools/citymap122/best
 * (best122.data.js) from the 1:25,000 sheet of the war years, the sheet of 1955
 * for the forest, the Dutch height model and the register of houses. This file is
 * the battles and the look of the country in the third week of September. What
 * grew on which field is a guess. Sources: .claude/wip122/best/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 304, X0 = -1172, Y1 = 1688, KEY = 'best';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var STREET = 1, WATER = 4, RAIL = 5, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/best/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, DITCH = 15, BANK = 17, BALLAST = 18, HEATH = 19, BOG = 20;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan with what the pipeline's own reader does not know: heights in sixteen bits, the cover of every cell, what each road is made of */
  function open() {
    var C = CM.open(KEY); if (!C || C.h16) return C;
    var un = function (s) { var a = atob(s), o = new Uint8Array(N * N), k = 0; for (var i = 0; i < a.length; i += 2) { o.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); } return o; }, hi = un(C.D.h), lo = atob(C.D.h2);
    for (var i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | lo.charCodeAt(i)) / 1000 - 20;
    C.cov = un(C.D.cov); C.rs = un(C.D.rs); C.hedge = un(C.D.hedge); C.deep = deep(C); C.h16 = true; return C;
  }
  /** THE HEATH POOLS IN THE FOREST are waded, the canal and its basin are not: what is joined to the water under the two bridges is deep, every other water is a pool. (In the first battle all of it was deep, and
   *  42 paratroopers drowned in the pools on their way out of the wood) */
  function deep(C) {
    var M = new Uint8Array(N * N), q = [], i, step = function (j, may) { if (may && !M[j] && C.kind[j] === WATER) { M[j] = 1; q.push(j); } }; C.D.decks.forEach(function (d) { d.c.forEach(function (j) { M[j] = 1; q.push(j); }); });
    while (q.length) { i = q.pop(); step(i + 1, i % N < N - 1); step(i - 1, i % N > 0); step(i + N, i < N * N - N); step(i - N, i >= N); } return M;
  }
  /** what the cell's own dice make of a 'tree' (`Obstacles.add` throws the same): 0 a broad one, 1 a poplar, 2 an apple, 3 a birch or a poplar */
  function sort(x, z) { if (typeof mulberry32 !== 'function') return 0; var q = mulberry32(x * 977 + z * 31 + 7); if (q() < 0.22) return 3; var v = Math.floor(q() * 12); return v < 8 ? 0 : v < 10 ? 1 : 2; }

  // ---- the ground: heath and pinewood, hay and stubble, turnips and potatoes on the sand, the canal's grassed banks -----------------------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 ? Y.tarmac : s === 2 ? Y.cobble : s === 3 ? (u < 0.85 ? Y.gravel : Y.dirttrack) : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
      else if (k === WATER) T.type[g] = C.deep[i] ? Y.water : Y.ford;
      else if (k === RAIL) T.type[g] = Y.gravel;
      else if (k === PUBLIC) T.type[g] = Y.gravel;
      else if (k !== YARD) T.type[g] = u < 0.4 ? Y.gravel : Y.grass;                // under a house
      else if (v === DITCH) T.type[g] = n < 0.55 ? Y.roughgrass : Y.wetmeadow;
      else if (v === BOG) T.type[g] = n < 0.62 ? Y.bog : Y.marsh;
      else if (v === HEATH) T.type[g] = n < 0.76 ? Y.heath : n < 0.90 ? Y.drygrass : Y.roughgrass;
      else if (v === STUBBLE) T.type[g] = Y.drygrass;
      else if (v === TURNIP) T.type[g] = n < 0.8 ? Y.drygrass : Y.ploughed;
      else if (v === PLOUGHED || v === POTATO || v === BEET) T.type[g] = Y.ploughed;
      else if (v === CLOVER) T.type[g] = Y.pasture;
      else if (v === PINE) T.type[g] = n < 0.88 ? Y.pinefloor : Y.heath;
      else if (v === PASTURE) T.type[g] = n < 0.66 ? Y.pasture : n < 0.86 ? Y.grass : Y.roughgrass;
      else if (v === HAY) T.type[g] = n < 0.46 ? Y.grass : n < 0.76 ? Y.pasture : Y.roughgrass;
      else if (v === ORCHARD) T.type[g] = n < 0.7 ? Y.grass : Y.pasture;
      else if (v === SCRUB) T.type[g] = n < 0.40 ? Y.wetmeadow : n < 0.72 ? Y.roughgrass : Y.grass;
      else if (v === LEAF) T.type[g] = n < 0.80 ? Y.forest : Y.roughgrass;
      else if (v === FARM) T.type[g] = n < 0.42 ? Y.gravel : n < 0.62 ? Y.dirttrack : Y.grass;
      else if (v === BANK) T.type[g] = n < 0.62 ? Y.grass : Y.roughgrass;
      else if (v === BALLAST) T.type[g] = n < 0.72 ? Y.gravel : u < 0.6 ? Y.ash : Y.roughgrass;
      else T.type[g] = n < 0.24 ? Y.ploughed : n < 0.62 ? Y.grass : n < 0.86 ? Y.pasture : Y.roughgrass;      // a kitchen garden: beds, grass, an unmown corner
    }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }
  /** THE LOOK OF A CROP IS DRAWN, NOT WALKED ON (`Terrain._drawOv120`, as assets/bridges120.js uses it): a stubble field stays the dry grass it is for speed and cover, and is painted as pale
   *  straw. One field one look: `lots` numbers the pieces of one crop that hang together (Veghel's way; assets/maps/veghel122.js says why) */
  function lots(C) {
    var V = C.cov, K = C.kind, L = new Uint16Array(N * N), q = [], n = 0; for (var s = 0; s < N * N; s++) { if (L[s] || K[s] !== YARD || V[s] < STUBBLE || V[s] > CLOVER) continue; L[s] = ++n; q.push(s);
      while (q.length) { var i = q.pop(), x = i % N, z = (i / N) | 0; for (var e = 0; e < 4; e++) { var a = x + (e === 0 ? 1 : e === 1 ? -1 : 0), b = z + (e === 2 ? 1 : e === 3 ? -1 : 0), j = b * N + a; if (a < 0 || b < 0 || a >= N || b >= N || L[j] || K[j] !== YARD || V[j] !== V[s]) continue; L[j] = n; q.push(j); } } }
    return L;
  }
  function paint(c, C, off) {
    var T = c.T, V = C.cov, K_ = C.kind, Y = TYPE, L = lots(C), I = [], W = [], O = []; if (!T || !T.mesh) return;
    // large patches, few surfaces: the ground's shader pays for every surface that touches a pixel (Veghel, 25 Dec)
    for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) { var i = z * N + x, l = L[i], v = V[i]; if (K_[i] !== YARD) continue; var n = clump(x, z, 13, 41), h = hsh(l, 3, 77), g = (z + off) * c.G + x + off, t;
      if (v === HEATH) t = n < 0.80 ? Y.heath : Y.drygrass;
      else if (v === STUBBLE) t = h < 0.62 ? (n < 0.76 ? Y.sand : Y.dirttrack) : h < 0.88 ? (n < 0.50 ? Y.dirttrack : Y.sand) : (n < 0.52 ? Y.sand : Y.drygrass);       // clean straw; trodden, the weeds coming; an older one going green
      else if (v === TURNIP) t = n < 0.72 ? Y.pasture : Y.roughgrass; else if (v === POTATO) t = n < 0.58 ? Y.heath : Y.ploughed; else if (v === BEET) t = n < 0.70 ? Y.roughgrass : Y.pasture; else if (v === CLOVER) t = n < 0.62 ? Y.grass : Y.pasture;
      else if (v === PASTURE) t = n < 0.68 ? Y.pasture : Y.roughgrass; else if (v === HAY) t = n < 0.46 ? Y.grass : n < 0.74 ? Y.pasture : Y.roughgrass; else if (v === ORCHARD) t = Y.pasture; else if (v === PINE) t = Y.pinefloor; else if (v === BANK) t = n < 0.62 ? Y.grass : Y.roughgrass; else continue;
      if (t === T.type[g]) continue; I.push(g); W.push(T.type[g]); O.push(t); }
    if (window.Lanes122 && C.D.lanes) {                                           // a lane's cells are drawn as the ground beside them: the lane itself is drawn along its line (lanes122.js)
      var as = new Uint8Array(N * N), K = C.kind, k; for (k = 0; k < N * N; k++) as[k] = T.type[(((k / N) | 0) + off) * c.G + k % N + off]; for (k = 0; k < I.length; k++) as[((I[k] / c.G | 0) - off) * N + I[k] % c.G - off] = O[k];
      for (z = 0; z < N; z++) for (x = 0; x < N; x++) { i = z * N + x; if (K[i] !== STREET || C.rs[i] === 1) continue; var votes = {}, best = -1; g = (z + off) * c.G + x + off;      // (the highway is asphalt and keeps its cells)
        for (var r = 1; r < 4 && best < 0; r++) for (var b = -r; b <= r; b++) for (var a = -r; a <= r; a++) { var X = x + a, Z = z + b, j = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || K[j] === STREET) continue; var y = as[j]; if (y === Y.mud || y === Y.rubble || y === Y.water || y === Y.gravel || y === Y.ash) continue; votes[y] = (votes[y] || 0) + 1; if (best < 0 || votes[y] > votes[best]) best = y; }
        if (best < 0) best = Y.grass; if (best !== T.type[g]) { I.push(g); W.push(T.type[g]); O.push(+best); } }
    }
    T._drawOv120 = { idx: Int32Array.from(I), was: Uint8Array.from(W), to: Uint8Array.from(O) };
  }
  /** what is sown: [kind of plant, how thick 0..1] for a crop, by the field's own cell */
  var SOWN = []; SOWN[STUBBLE] = ['stubble', 0.80]; SOWN[TURNIP] = ['beet', 0.42]; SOWN[POTATO] = ['potato', 0.86]; SOWN[BEET] = ['beet', 0.90]; SOWN[CLOVER] = ['clover', 0.72];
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

  // ---- a farm or a village house: brick, now and then whitewashed, one storey or two under a tiled roof ---------------------------------------
  var HOUSE = null;                                                               // the pipeline's own, for a burnt one
  function look(h, x, z) { var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.5 ? 4 : u < 0.8 ? 6 : 7) : (u < 0.52 ? 1 : u < 0.72 ? 3 : u < 0.92 ? 2 : 4); return a + 9 * (2 + ((v * 97) | 0) % 24); }
  function house(S, h, off, r_) {
    if (h.st) return HOUSE(S, h, off, r_);
    var M = window.Structures, x = h.x + off, z = h.z + off;
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, floors: h.f, seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0,
      roof: 'gable', ridge: ((h.e & 1) === 0) !== !!h.g ? 'x' : 'z', doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
    rooms(S, h, x, z);
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
  }
  /** front room and back room (Oosterbeek's): the wall that carries the floors, with a doorway in it, so that men driven from the front windows have somewhere to go and a grenade somewhere to burst.
   *  The flight, its foot and its landing stay open on every storey */
  function rooms(S, h, x, z) {
    var M = window.Structures, up = h.e === 1 || h.e === 3, n = up ? h.d : h.w, deep = up ? h.w : h.d, k = h.e === 0 || h.e === 3 ? 0 : deep - 2, e = up ? 1 : 2, L, c, a, b, free, door; if (deep < 2) return;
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

  // ---- trees where the sheets have them, wooded banks a cell at a time, the pinewood in its rows, haycocks, slit trenches ----------------------
  /** Slit trenches, metres of the plan. The platoon that got to the canal: five hundred yards east of the road bridge, some sixty yards from the water. The 3rd Battalion just inside the forest's edge. The others:
   *  along the highway's ditches, at the crossings and by the basin. The first two places are the sources', the single holes everywhere are ours. */
  var DUG = [[456, 60], [464, 48], [472, 66], [480, 54], [488, 44], [496, 58], [466, 76], [484, 72], [348, 760], [352, 730], [347, 700], [355, 668], [349, 636], [354, 604], [348, 572], [366, 744], [372, 688], [368, 620],
    [40, 1168], [44, 1150], [-8, 1150], [52, 1212], [-14, 1218], [40, 1010], [-6, 1006], [42, 900], [46, 862], [-8, 858], [-10, 760], [40, 700], [-6, 560], [42, 470], [-8, 430], [44, 336], [50, 290], [-20, 342], [36, 84], [44, 70], [-6, 84], [282, 1160], [264, 1168], [250, 1212], [232, 1190], [316, 806], [304, 790], [312, 770], [300, 836], [300, 84], [286, 74], [342, 82], [262, 78]];
  var DUMP = [[352, 82], [356, 76], [348, 70], [358, 68]];                         // an ammunition dump beside the gun at the basin: blown up by two scouts on the 18th
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q;
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; }, by = function (q, w) { return V[q - 1] === w || V[q + 1] === w || V[q - N] === w || V[q + N] === w; };
    var broad = function (a, b) { var s_ = sort(a + off, b + off), v_ = V[b * N + a]; return s_ === 0 ? 'tree' : s_ === 1 && (v_ === HAY || v_ === PASTURE) ? 'tree' : 'oak'; };           // oaks on the sand, a poplar here and there by the lanes
    DUG.forEach(function (p) { put(Math.round(gx_(p[0])), Math.round(gz_(p[1])), 'foxhole'); });
    if (C.houses.length) put(Math.floor(gx_(-983)), Math.floor(gz_(1403)), 'rock');                                   // inside the chimney's foot, which is only drawn: it stops men and tanks
    if (C.dump) DUMP.forEach(function (p, k) { put(Math.round(gx_(p[0])), Math.round(gz_(p[1])), k < 2 ? 'ammocrates' : 'supplies'); });
    // the sheets' own trees: along the lanes, on the banks, single pines and birches on the heath
    var T = C.D.trees; for (q = 0; q < T.length; q += 3) { x = Math.floor(T[q]); z = Math.floor(T[q + 1]); v = V[z * N + x]; if (v === ORCHARD) continue; put(x, z, T[q + 2] === 2 ? (hsh(x, z, 17) < 0.68 ? 'pine' : sort(x + off, z + off) === 3 ? 'tree' : 'scrub') : v === FARM && hsh(x, z, 17) < 0.35 ? 'tree' : T[q + 2] === 1 ? 'oak' : broad(x, z)); }
    // the wooded banks, with a gap where build.py left one
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) if (C.hedge[z * N + x]) put(x, z, 'hedge');
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); v = V[i]; n = clump(x, z, 7, 12);
      if (v === PINE) {                                                           // planted pines. In the forest a lane without trees every thirty yards, along which the machine guns fired
        var edge = V[i - 1] !== PINE && K[i - 1] === YARD || V[i + 1] !== PINE && K[i + 1] === YARD || V[i - N] !== PINE && K[i - N] === YARD || V[i + N] !== PINE && K[i + N] === YARD, forest = x > 250;
        if (forest && !edge && z % 5 === 2) { if (u > 0.985) put(x, z, 'scrub'); continue; }
        if (u < (edge ? 0.46 : forest ? 0.27 + 0.17 * n : 0.20 + 0.17 * n)) put(x, z, edge && u < 0.055 ? 'oak' : 'pine'); else if (edge && u > 0.80) put(x, z, u > 0.90 ? 'scrub' : 'bush'); else if (u > 0.992) put(x, z, u > 0.996 ? 'log' : 'scrub');
      } else if (v === LEAF) { if (u < 0.20) put(x, z, broad(x, z)); else if (u < 0.27) put(x, z, 'bush'); }
      else if (v === HEATH) { if (u < 0.006 * n) put(x, z, 'scrub'); }
      else if (v === SCRUB) { if (u < 0.05 + 0.08 * n) put(x, z, 'tree'); else if (u < 0.13 + 0.22 * n) put(x, z, u < 0.16 ? 'bush' : 'scrub'); }
      else if (v === ORCHARD) { if (z & 1) continue; if (sort(x + off, z + off) === 2) put(x, z, 'tree'); else if ((x & 1) === 0 && sort(x + 1 + off, z + off) !== 2 && u < 0.70) put(x, z, 'bush'); }
      else if (v === DITCH) { if (u < 0.22) put(x, z, u < 0.05 ? 'bush' : 'scrub'); }
      else if (v === HAY) { if ((x & 1) && z % 3 === ((x >> 1) & 1) && u < 0.80) put(x, z, 'hay'); else if (u < 0.0012) put(x, z, 'tree'); }       // the second cut in small heaps, in rows: what the 2nd Battalion went from one to the next behind
      else if (v === GARDEN) {                                                    // toward the lane a clipped hedge or a paling, whole runs of it; bean rows and a fruit tree behind
        if (beside(i, STREET)) { n = clump(x, z, 6, 33); if (n < 0.34 && u < 0.92) put(x, z, 'hedge'); else if (n > 0.72 && u < 0.92) put(x, z, 'fence'); }
        else if (u < 0.020) put(x, z, 'tree'); else if (u < 0.045) put(x, z, 'bush');
      } else if (v === BALLAST) { if (u < 0.010) put(x, z, u < 0.004 ? 'logstack' : 'crate'); }
      else if (v === BANK) { if (u < 0.004) put(x, z, 'bush'); }
      else if (v === FARM) { if (beside(i, STREET) || beside(i, 0)) continue; if (u < 0.020) put(x, z, 'haystack'); else if (u < 0.032) put(x, z, 'cart'); else if (u < 0.044) put(x, z, 'logstack'); else if (u < 0.056) put(x, z, 'crate'); else if (u < 0.080) put(x, z, 'bush'); }
      else if (v === PASTURE) { if (u < 0.0012) put(x, z, 'oak'); else if (u > 0.9988) put(x, z, 'bush'); }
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
    var tracks_ = CM.railway; CM.railway = function (S) { tracks_.call(CM, S); if (CM.live && CM.live.key === KEY && S.lod122) quietly(function () { var T = S.terrain; if (T.heightsDirty || T.colorsDirty) T.flush(); beyond(S); }); };
  }
  // ---- what stands on the map besides houses: the road bridge, the brickworks' chimney, two derricks at the basin, the field hospital's flag ------
  // Drawn by the landmarks' kit (assets/landmarks122.js, `drawOnly`), in metres; what stops a man or a round is the ground and the houses under them.
  /** THE ROAD BRIDGE over the Wilhelmina Canal: one span of concrete, a hundred feet (MacDonald), whole until eleven o'clock on the 18th. The arched under side, the closed parapets and the posts at its
   *  ends are the common shape of such a bridge of the thirties, a GUESS: no picture of it was found. x across (12 m), z along (24 m of water and three more on each bank), y from the water */
  function bridgeParts(r) {
    var L = window.Landmarks122, q = L.geo, h = r.deck, W = 12, a = -3.2, b = 27.2, conc = L.COL.conc, dark = q.mulc(L.COL.concD, 0.55), road = q.mulc(L.COL.concD, 0.36), top = q.mulc(conc, 1.06), under = function (t) { return h - 0.95 - 1.75 * Math.pow(Math.abs(2 * t - 1), 2.2); };
    /** the slab from t0 to t1 of the span, its parapets on it; `cut`: the end that was torn off */
    var slab = function (G, lod, t0, t1, cut) {
      var n = Math.max(1, Math.round((lod > 1 ? 5 : lod ? 10 : 20) * (t1 - t0))), z = function (t) { return a + (b - a) * t; };
      for (var i = 0; i < n; i++) { var s = t0 + (t1 - t0) * i / n, e = t0 + (t1 - t0) * (i + 1) / n, za = z(s), zb = z(e), ya = under(s), yb = under(e);
        G.deck(function () { G.quad([1.1, h + 0.04, zb], [W - 1.1, h + 0.04, zb], [W - 1.1, h + 0.04, za], [1.1, h + 0.04, za], road); });
        G.quad([0, ya, za], [W, ya, za], [W, yb, zb], [0, yb, zb], q.mulc(conc, 0.62));
        for (var k = 0; k < 2; k++) { var x = k ? W : 0, P = [[x, ya, za], [x, yb, zb], [x, h + 1.02, zb], [x, h + 1.02, za]], xi = k ? W - 0.32 : 0.32, R = [[xi, h + 0.18, za], [xi, h + 0.18, zb], [xi, h + 1.02, zb], [xi, h + 1.02, za]]; G.poly(k ? P.reverse() : P, conc); G.poly(k ? R : R.reverse(), conc);
          G.quad([Math.min(x, xi), h + 1.02, zb], [Math.max(x, xi), h + 1.02, zb], [Math.max(x, xi), h + 1.02, za], [Math.min(x, xi), h + 1.02, za], top); G.quad([k ? W - 1.1 : 0.32, h + 0.18, zb], [k ? W - 0.32 : 1.1, h + 0.18, zb], [k ? W - 0.32 : 1.1, h + 0.18, za], [k ? W - 1.1 : 0.32, h + 0.18, za], q.mulc(conc, 0.8));
          if (lod < 2 && !(i & 1) && !cut) G.box(k ? W : -0.07, h + 0.2, za + 0.25, k ? W + 0.07 : 0, h + 0.86, zb - 0.25, q.mulc(conc, 0.86), k ? 4 | 1 | 2 | 16 | 32 : 8 | 1 | 2 | 16 | 32); } }
      // the torn end: a rough face, the iron in it hanging down
      if (cut) { var t = cut > 0 ? t1 : t0, zc = z(t), y0 = under(t), m = lod ? 4 : 9; for (i = 0; i < m; i++) { var x0 = W * i / m, x1 = W * (i + 1) / m, j = q.hsh(i, cut + 3, 7, 5) * 1.5, u = zc + cut * j; G.box(x0, y0 + q.hsh(i, 2, cut + 4, 5) * 0.5, Math.min(zc, u), x1, h - 0.05 - q.hsh(i, 5, cut + 4, 5) * 0.35, Math.max(zc, u), q.mulc(dark, 0.9 + q.hsh(i, 6, 1, 5) * 0.4), cut > 0 ? 1 | 4 | 8 | 16 | 32 : 2 | 4 | 8 | 16 | 32); }
        if (lod < 2) for (i = 0; i < 16; i++) { var x_ = 0.5 + 11 * i / 15, d = 0.6 + q.hsh(i, 9, cut + 4, 5) * 1.9, yy = h - 0.35 - (i % 3) * 0.3; G.bar([x_, yy, zc + cut * 0.6], [x_ + (q.hsh(i, 4, 4, 5) - 0.5) * 0.7, yy - d * 0.9, zc + cut * (0.6 + d)], 0.05, 0.05, L.COL.rust); } }
    };
    var ends = function (G, lod) { for (var k = 0; k < 2; k++) { var z0 = k ? b : a - 1.6, z1 = k ? b + 1.6 : a; G.box(-0.5, -6, z0, W + 0.5, h - 0.02, z1, conc, 63 & ~32); for (var s = 0; s < 2; s++) { var x = s ? W - 0.2 : 0.2; G.box(x - 0.55, h - 0.4, z0 + 0.1, x + 0.55, h + 1.55, z1 - 0.1, conc, 31); G.box(x - 0.68, h + 1.55, z0, x + 0.68, h + 1.74, z1, top, 63); } } };
    if (!r.opts.down) return [['span', function (G, lod) { slab(G, lod, 0, 1, 0); }], ['ends', ends]];
    // blown: three metres of it left on each bank, the middle in the canal in two pieces that lean on what is left of the abutments
    return [['span', function (G, lod) { slab(G, lod, 0, 0.17, 1); slab(G, lod, 0.86, 1, -1); }], ['ends', ends], ['fallen', function (G, lod) {
      var piece = function (z, y, half, pitch, yaw) { G.obox([6, y, z], [5.9, 0.62, half], yaw, q.mulc(conc, 0.72), pitch); if (lod < 2) for (var s = -1; s < 2; s += 2) { G.push(6, y, z, yaw); G.obox([s * 5.7, 0.95 * Math.cos(pitch), 0], [0.17, 0.5, half * 0.96], 0, conc, pitch); G.pop(); } };
      piece(6.4, 1.2, 4.6, 0.62, 0.05); piece(17.2, 0.7, 4.4, -0.5, -0.07); if (lod > 1) return;
      for (var i = 0; i < 26; i++) { var x = q.hsh(i, 1, 1, 9) * 12.6 - 0.3, z = 1 + q.hsh(i, 2, 1, 9) * 22, s = 0.35 + q.hsh(i, 3, 1, 9) * 0.75, bank = Math.min(z, 24 - z) < 5; G.obox([x, bank ? 0.3 + q.hsh(i, 5, 1, 9) * 0.9 : -0.25, z], [s, s * 0.55, s * 0.8], q.hsh(i, 4, 1, 9) * 3, q.mulc(conc, 0.6 + q.hsh(i, 6, 1, 9) * 0.3), q.hsh(i, 7, 1, 9) - 0.5); } }]];
  }
  /** the kiln's chimney, where the air photograph has it, at the kiln's southern end (thirty-four metres: a GUESS); the stone that stops a man at its foot is laid by dress() */
  function chimneyParts() { var C = window.Landmarks122.COL; return [['shaft', function (G, lod) { var n = lod > 1 ? 6 : lod ? 8 : 14; G.box(0.9, -1, 0.9, 5.1, 5.2, 5.1, C.brick, 31); G.ring(3, 3, 5.2, 32.4, 1.7, 0.98, n, C.brick); G.ring(3, 3, 32.4, 32.8, 0.98, 1.28, n, C.brickD); G.ring(3, 3, 32.8, 34, 1.28, 1.2, n, C.brickD); if (lod < 2) for (var i = 0; i < 5; i++) G.ring(3, 3, 9 + i * 5.4, 9.18 + i * 5.4, 1.66 - i * 0.135, 1.66 - i * 0.135, n, C.iron); }]]; }
  /** a loading derrick of iron on four legs, its boom out over the water: "derricks" at the basin are in the platoon's story, their shape a GUESS */
  function derrickParts() { var C = window.Landmarks122.COL; return [['derrick', function (G, lod) { var L = [[1.4, 1.4], [4.6, 1.4], [4.6, 4.6], [1.4, 4.6]], i, k; if (lod > 1) { G.box(2.7, 0, 2.7, 3.3, 9, 3.3, C.iron, 15); G.bar([3, 8.4, 3], [3, 12, 12], 0.3, 0.4, C.iron); return; }
    for (i = 0; i < 4; i++) { var p = L[i], q = L[(i + 1) % 4], at = function (P, f) { return [P[0] + (3 - P[0]) * f * 0.62, 7.6 * f, P[1] + (3 - P[1]) * f * 0.62]; }; G.bar(at(p, -0.1), at(p, 1), 0.2, 0.2, C.iron); for (k = 0; k < 3; k++) { G.bar(at(p, k / 3), at(q, (k + 1) / 3), 0.09, 0.09, C.iron); G.bar(at(p, (k + 1) / 3), at(q, (k + 1) / 3), 0.11, 0.11, C.iron); } }
    G.box(1.9, 7.5, 1.7, 4.1, 9.7, 4.1, C.woodD, 63); G.bar([3, 8.4, 4], [3, 12.6, 13.2], 0.26, 0.42, C.iron); G.bar([3, 11.2, 2.4], [3, 12.6, 13.2], 0.05, 0.05, C.iron); G.bar([3, 9.7, 2.4], [3, 11.4, 2.4], 0.2, 0.2, C.iron); G.bar([3, 12.5, 13.1], [3, 5.2, 13.1], 0.04, 0.04, C.iron); G.box(2.75, 4.8, 12.85, 3.25, 5.3, 13.35, C.iron, 63); }]]; }
  /** the hospital's sign: a white flag with a red cross on a staff before the house, another cloth spread on the grass */
  function flagParts() { var C = window.Landmarks122.COL, white = [0.62, 0.61, 0.57], red = [0.42, 0.035, 0.03]; return [['flag', function (G, lod) { G.bar([3, -0.2, 3], [3, 8.2, 3], 0.09, 0.09, C.wood); G.plain(function () {
    var f = function (u, v) { return [3 + 0.05 + u * 2.3, 6.3 + v * 1.7 - u * 0.18, 3 + Math.sin(u * 5) * 0.16 * u]; }, cloth = function (u0, v0, u1, v1, c, o) { for (var i = 0; i < 3; i++) { var a = u0 + (u1 - u0) * i / 3, b = u0 + (u1 - u0) * (i + 1) / 3, P = [f(a, v0), f(b, v0), f(b, v1), f(a, v1)]; P.forEach(function (p) { p[2] += o; }); G.poly(o < 0 ? P.reverse() : P, c); } };
    cloth(0, 0, 1, 1, white, 0.01); cloth(0, 0, 1, 1, white, -0.01); [0.03, -0.03].forEach(function (o) { cloth(0.43, 0.16, 0.57, 0.84, red, o); cloth(0.25, 0.40, 0.75, 0.60, red, o); });
    G.quad([5.2, 0.12, 9.6], [9.2, 0.12, 9.6], [9.2, 0.12, 5.6], [5.2, 0.12, 5.6], white); G.quad([6.8, 0.15, 9], [7.6, 0.15, 9], [7.6, 0.15, 6.2], [6.8, 0.15, 6.2], red); G.quad([5.8, 0.15, 8], [8.6, 0.15, 8], [8.6, 0.15, 7.2], [5.8, 0.15, 7.2], red); }); }]]; }
  function define() {
    var L = window.Landmarks122; if (!L || !L.define || L.REG.best_roadbridge) return !!L; var no = function () { return false; };                     // (`lay122`: none of the modelled ornament is wanted, its pack need not come)
    L.define('best_roadbridge', { name: 'The road bridge', city: 'best', w: 2, d: 4, h: 7, bridge: true, low: true, lay122: no, seat: function (r, T) { r.baseY = T.waterY; r.deck = Math.max(2, (r.opts.level * HSCALE - T.waterY) * 4); }, parts: bridgeParts, lodAt: [0, 14, 60] });
    L.define('best_chimney', { name: 'The kiln’s chimney', city: 'best', w: 1, d: 1, h: 34, lay122: no, parts: chimneyParts, lodAt: [0, 14, 60] });
    L.define('best_derrick', { name: 'A derrick', city: 'best', w: 1, d: 1, h: 12, low: true, lay122: no, parts: derrickParts, lodAt: [0, 10, 40] });
    L.define('best_flag', { name: 'The field hospital’s flag', city: 'best', w: 1, d: 1, h: 8, low: true, lay122: no, parts: flagParts, lodAt: [0, 10, 40] });
    return true;
  }
  /** Is the road bridge down? It was blown up at eleven on the 18th: whole on the 17th and in the battle of the 18th's morning, down in every later one, in the campaign from the 19th (its day 2) on */
  function down() { var g = window.game, d = g && g.mapDef, O = window.OpLive122, s = g && g.campaign && g.campaign.op122 && O && O.state; return s && s.st ? s.st.day > 1 : !!(d && d.bridge122 === 'down'); }
  function stand(S, off, isDown) {
    if (!S || !window.document || !define()) return; var L = window.Landmarks122, C = open(), d = C.D.decks.filter(function (q) { return !q.rail; })[0], x = 0, z = 0; if (!d || !d.c.length) return;
    var set = function (id, gx, gz, o) { L.build(S, id, gx + off, gz + off, Object.assign({ drawOnly: true }, o || {})); };
    d.c.forEach(function (i) { x += i % N + 0.5; z += ((i / N) | 0) + 0.5; }); set('best_roadbridge', x / d.c.length, z / d.c.length, { level: d.h, down: isDown });
    if (!C.houses.length) return;
    set('best_chimney', gx_(-983), gz_(1403)); set('best_derrick', gx_(286), gz_(43)); set('best_derrick', gx_(362), gz_(43)); set('best_flag', gx_(-358), gz_(1326));
  }

  /** THE TWO BRIDGES over the canal lie along the grid: the railway's is the game's own steel girder (assets/bridges120.js); the road's is drawn by `bridgeParts`, its deck is the bridge layer's under a kind
   *  that draws nothing (as assets/landmarks122.js does it for its own). Blown, there is no deck and the canal is what it was. Laid with the ground: a deck is a rule of the fight */
  function teach(B) {
    if (B.KINDS.concrete122) return; B.KINDS.concrete122 = { name: 'Concrete bridge', cls: 3, cells: 2, cover: 0.5, clear: 1, max: 60, surf: 'road', color: 0x8e8b83 };
    var b0 = B._build, w0 = B._walls; if (w0) B._walls = function (gm, rec, mat) { return rec.kind === 'concrete122' ? null : w0.call(this, gm, rec, mat); };
    B._build = function (gm, rec) { var P = window.BRIDGES120PACK; if (rec.kind === 'concrete122' && P && !P.kinds.concrete122) P.kinds.concrete122 = { meta: { mode: 'stretch', W: 12, S0: 60, pierW: 0, smax: 1e6, smin: 1 }, pieces: {} }; return b0.call(this, gm, rec); };
  }
  function decks(c, C, off, isDown) {
    var B = window.Bridges120, g = window.game; if (!B || !g || !B.on || !B.on(g) || !B.register || !B._ensure) return; teach(B);
    C.D.decks.forEach(function (d) {
      if (!d.c.length || (isDown && !d.rail)) return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, x, z; d.c.forEach(function (i) { x = i % N; z = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
      for (z = z0; z <= z1; z++) for (x = x0; x <= x1; x++) { var q = (z + off) * c.G + x + off; c.T.h[q] = d.h; if (c.T.type[q] === TYPE.water) c.T.type[q] = d.rail ? TYPE.gravel : TYPE.tarmac; }
      B._ensure(g); B.register(g, { kind: d.rail ? 'girder' : 'concrete122', ax: 'z', s0: z0 + off, s1: z1 + off, c0: x0 + off, c1: x1 + off, lo: x0 + off, hi: x1 + off, site: false });
    });
  }
  function lay(c) {
    var C = open(); if (!C) { console.warn('Best: no data (assets/maps/best122.data.js, built by tools/citymap122/best)'); return; }
    var isDown = down(); C.dump = !isDown; C.main = C.main0 || (C.main0 = C.main); C.D.landmarks = [];
    // a bridge that is gone leaves water where its deck was (the plan has the road across it)
    var R = C.D.decks.filter(function (d) { return !d.rail; })[0]; if (R) { var zs = R.c.map(function (i) { return (i / N) | 0; }), za = Math.min.apply(null, zs), zb = Math.max.apply(null, zs);
      R.c.forEach(function (i) { var z = (i / N) | 0; C.kind[i] = isDown ? WATER : STREET; C.rs[i] = 1; C.h[i] = isDown ? C.D.water - (z === za || z === zb ? 0.25 : 0.5) : R.h; }); }      // (the bed as the plan has it on both sides: shallower along the banks)
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line }; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_, isDown); stand(c.STR || c.structures, off_, isDown);
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  /** THE PARAPET. A man's line over a bridge runs along the very edge of its deck, and a step of ten centimetres to the side put him into the cell of deep water beside it: water has no speed and a man with
   *  a path does not make for the shore, so he stood there and drowned (eight Germans in two battles, all of them 0.1 to 0.7 m beside the road bridge). Who is on foot, in deep water and within three metres of
   *  ground he can stand on is put back on it. Called every step of the battle (`mapDef.tick122`); draws no random number */
  function parapet(g) {
    var T = g.terrain, G = GRID, U = g.units; if (!T || !T.type) return;
    for (var i = 0; i < U.length; i++) {
      var u = U[i]; if (!u.alive || u.lvl || u.def.vehicle || u.def.floats || u.embarkedIn) continue; var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z); if (x < 1 || z < 1 || x >= G - 1 || z >= G - 1 || T.type[z * G + x] !== TYPE.water) continue;
      var best = 0.75, bx = 0, bz = 0; for (var b = -1; b < 2; b++) for (var a = -1; a < 2; a++) { if (!a && !b) continue; var X = x + a, Z = z + b; if (!TYPE_DEF[T.type[Z * G + X]].passable) continue;
        var x0 = cellCenter(X), z0 = cellCenter(Z), px = Math.max(x0 - 0.6, Math.min(x0 + 0.6, u.pos.x)), pz = Math.max(z0 - 0.6, Math.min(z0 + 0.6, u.pos.z)), d = Math.hypot(px - u.pos.x, pz - u.pos.z); if (d < best) { best = d; bx = px; bz = pz; } }
      if (best < 0.75) { u.pos.x = bx; u.pos.z = bz; g._edged122 = (g._edged122 || 0) + 1; }
    }
  }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (U.S. Army), chapter VII, and R. A. Beranty's article on the bridge at Best (facts only). What each says, and where they differ:
  // .claude/wip122/best/NOTES.md. Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  var P5 = ['uspara', 'uspara', 'uspara', 'uspara', 'uspara'], P6 = P5.concat(['uspara']), G5 = ['usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle'], V7 = ['gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks'], V5 = V7.slice(2), R7 = ['gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren'];
  // where the Americans start: the pinewood (the 3rd Battalion's), the wood north of it (the 2nd's), the dike five hundred yards east of the bridge (the platoon that got there on the first evening)
  var PINES = r(340, 560, 560, 830), NORTHWOOD = r(420, 1010, 600, 1250), DIKE = r(444, 40, 560, 130, true);
  // the Germans' ground: Zand and Daarbuiten and the Boschdijk on the highway, the bridge, the outposts before the forest, and what stands behind the highway
  var ZAND = r(-70, 1080, 100, 1290, true), CROSS = r(-70, 800, 100, 980, true), DIJK = r(-66, 230, 130, 410, true), BRIDGE = r(-50, 44, 90, 150, true), POSTB = r(144, 1130, 264, 1270, true), POSTC = r(196, 46, 290, 136, true), BEHIND = r(-330, 1170, -110, 1330);
  var base = {
    name: 'Best 1944 — to scale', era: 'Market Garden', seed: 18908, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.34, damp122: true, ready: false,
    serves122: ['market122:best'], bridge122: 'up',                               // the campaign's battlefield, whatever the day: nobody but the Americans attacked here
    wrecks122: [], tick122: parapet,
    credits: 'Laid on the 1:25,000 sheets of the war years and of 1955 (Kadaster, Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the brickworks: positions off an air photograph, Netherlands Institute of Military History (CC BY-SA 4.0) · the fighting: U.S. Army official history',
    brief: {
      op: 'MARKET GARDEN', date: '18 September 1944', hour: 8 * 60, clock: 45,
      place: 'Best · the Sonse forest, the highway to Boxtel, the bridge over the Wilhelmina Canal',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'One company was sent here yesterday for a bridge that nobody thought was guarded. It met trucks full of men coming down the highway, and by dark the whole battalion was digging in under the pines. A platoon went on to the canal and has not been heard from since.',
      mission: 'The forest’s corner is ours. The crossing at Zand and the canal basin lie nearest to the trees: they come first, by the ditches and from one heap of hay to the next, with the mortars and the machine guns firing from the edge of the wood. Then the highway. The road bridge and three more of their six places win the day. If they still have the highway when the time is up, it is theirs.',
      intel: 'Infantry of a division just off the train, and more of them than yesterday. An 88 by the canal, and machine guns along the highway that fire down the lanes of the plantation. No tanks.',
      history: 'The 2nd Battalion went over the fields from one heap of hay to the next, lost more than a fifth of its men and came back to the edge of the wood. At eleven o’clock the Germans blew up the bridge. The platoon on the dike saw it go; it had been within thirty yards of it the night before.',
    },
    hist122: {
      type: 'assault', attacker: 1, clockMin: 45, date: '18 September 1944', key: 'The road bridge',
      held122: { 1: ['The forest’s corner'] },                                  // the 3rd Battalion lay along the forest's edge since the evening before
      cut122: [2],                                                              // the 59th Division had fired off most of what it brought on the train (MacDonald): no bombs come up to its mortars
      zones: { 1: [PINES, NORTHWOOD, DIKE], 2: [ZAND, CROSS, DIJK, BRIDGE, POSTB, POSTC, BEHIND] },
      forces: {
        1: { id: 'us_para_44', name: '2nd and 3rd Battalions, 502nd Parachute Infantry', att: { us_81: 1, us_hmg: 1, us_fo: 1 } },
        2: { id: 'ger_gren_44', name: '59. Infanterie-Division', q: 0, att: { ger_88: 1, ger_8cm: 1 } },
      },
    },
    terrain: lay,
    objectives: FLAGS,
    win: { kind: 'seize', team: 1, flags: ['The road bridge', 'Zand on the highway', 'Boschdijk'], before: 45 * 60,
      win: 'The highway is ours and the bridge is whole. Somebody has already found the wires under it and is holding them up for the photographer.',
      lose: 'From the edge of the wood one sees the hay burning. At eleven there is a flash by the canal, and then nobody needs to go there any more.' },
    deploy: function (o) {
      var d = put_(o);
      // the 2nd Battalion on the right, in the wood's western edge in the north (MacDonald): four squads of it on the map with one of its small mortars, BALANCE
      d(450, 1130, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P6, ['usbar', 'bazooka'])); d(440, 1080, 1, ['ussmg'].concat(P6, ['usbar', 'us30cal'])); d(470, 1180, 1, ['ussmg'].concat(P6, ['usbar', 'us30cal'])); d(500, 1110, 1, ['ussmg'].concat(P6, ['usbar', 'bazooka']));
      d(540, 1050, 1, ['usmortar', 'usmortar', 'usfo']); d(530, 1150, 1, ['us60mm']);
      // the 3rd Battalion in its trenches along the forest's edge (MacDonald), its machine guns over the fields: BALANCE as well
      d(352, 745, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P6, ['usbar', 'us30cal'])); d(352, 612, 1, ['ussmg'].concat(P6, ['usbar', 'us30cal'])); d(420, 780, 1, ['ussmg'].concat(P6, ['usbar', 'bazooka'])); d(420, 650, 1, ['ussmg'].concat(P6, ['usbar', 'us30cal'])); d(460, 730, 1, ['ussmg'].concat(P6, ['usbar', 'bazooka']));
      d(362, 685, 1, ['ussmg', 'us30cal', 'us30cal']); d(450, 690, 1, ['us60mm', 'usfo']);
      // the platoon on the dike: three officers and fifteen men, engineers among them, with a machine gun, a mortar and a bazooka (Beranty)
      d(474, 58, 1, ['usofficer', 'ussmg', 'usengineer', 'usengineer'].concat(P5, ['uspara', 'uspara', 'usbar', 'us30cal', 'us60mm', 'bazooka', 'uspara', 'uspara', 'usmedic']));
      // men of the 59th Division between Zand and the Boschdijk. The 88 by the basin is the sources', its exact place and the numbers BALANCE. (A PaK 40 on the highway, which no source has, did a third to a half of the harm of the first five minutes and is gone)
      d(40, 1180, 2, ['gerofficer', 'gersani', 'germp40'].concat(V7, ['mg42'])); d(-20, 1240, 2, ['germp40'].concat(V7, ['mg34', 'panzerfaust'])); d(225, 1190, 2, ['germp40'].concat(V7, ['mg42'])); d(190, 1240, 2, ['germp40'].concat(V5, ['mg34'])); d(40, 900, 2, ['germp40'].concat(V7, ['mg42'])); d(-20, 860, 2, ['germp40'].concat(V5, ['mg34']));
      d(50, 320, 2, ['gerofficer', 'germp40'].concat(V7, ['mg42'])); d(-30, 280, 2, ['germp40'].concat(V5, ['mg34', 'panzerfaust'])); d(250, 84, 2, ['flak88', 'germp40'].concat(V5, ['mg34'])); d(30, 90, 2, ['germp40'].concat(V7, ['mg42', 'gerengineer', 'gerengineer']));
      d(-200, 1240, 2, ['germp40'].concat(R7, ['mg42'])); d(-240, 1210, 2, ['leig18']); d(-180, 1290, 2, ['germortar', 'germortar']);
    },
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: Tuesday the 19th, two in the afternoon ------------------------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Best 1944 — with British tanks', seed: 19914, serves122: null, bridge122: 'down',
    brief: {
      op: 'MARKET GARDEN', date: '19 September 1944', hour: 14 * 60, clock: 45,
      place: 'Best · the highway to Boxtel, from the canal to the first houses',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'Two days for a bridge that is not there any more. But a German division on this highway is four miles from the only road north, and it has to be driven off. There was fog at first light, and when it lifted the platoon on the dike was gone.',
      mission: 'Everything goes in at two o’clock: two battalions out of the woods, glider men on the right, British guns, and between the woods a squadron of British tanks. Clear the ground this side of the highway and north of the canal: Zand on the highway and three more of their six places. The bridge is gone; the place where it stood still counts, because they still shoot from there.',
      intel: 'They have had little to eat and less to fire since Sunday. They still have guns along the highway, and nobody has told them that it is over.',
      history: 'By late afternoon they were coming in with their hands up, more of them than there were men to guard them: over fourteen hundred. A German dressing station gave itself up to the Americans who were its prisoners. Best itself stayed German until late in October.',
    },
    hist122: {
      type: 'assault', attacker: 1, clockMin: 45, date: '19 September 1944', key: 'Zand on the highway',
      held122: { 1: ['The forest’s corner'] }, cut122: [2],
      zones: { 1: [PINES, NORTHWOOD, r(500, 850, 646, 1000)], 2: [ZAND, CROSS, DIJK, BRIDGE, POSTB, POSTC, BEHIND] },
      forces: {
        1: { id: 'us_para_44', name: '502nd Parachute and 327th Glider Infantry', att: { us_81: 1, us_hmg: 1, us_fo: 1 } },
        2: { id: 'ger_gren_44', name: '59. Infanterie-Division', str: 0.8, q: 0, att: { ger_88: 1, ger_pak40: 1, ger_8cm: 1 } },
      },
    },
    terrain: lay,
    win: { kind: 'seize', team: 1, flags: ['Zand on the highway', 'Boschdijk', 'The field hospital'], before: 45 * 60,
      win: 'They are standing in the hayfield in rows of five, and somebody has gone to ask the division for military police. All of them, if possible.',
      lose: 'The tanks have gone back to where the lane goes into the trees. The highway is still where it was, and so are they.' },
    deploy: function (o) {
      var d = put_(o);
      // the two battalions again, thinner by a fifth and more (MacDonald, for the 2nd); a company's worth of the 327th on the right; how many of each is BALANCE
      d(450, 1130, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['usbar', 'bazooka'])); d(440, 1080, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal'])); d(490, 1190, 1, ['ussmg'].concat(G5, ['usbar', 'us30cal'])); d(520, 1140, 1, ['ussmg'].concat(G5, ['usbar', 'bazooka'])); d(560, 1210, 1, ['usofficer', 'ussmg'].concat(G5, ['usbar', 'us30cal'])); d(570, 1090, 1, ['ussmg'].concat(G5, ['usbar', 'bazooka'])); d(540, 1050, 1, ['usmortar', 'usmortar', 'usfo']);
      d(352, 745, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['usbar', 'us30cal'])); d(352, 612, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal'])); d(420, 780, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka'])); d(420, 650, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal']));
      // "a squadron of British tanks" (MacDonald), twelve (Beranty); probably the 15th/19th The King's Royal Hussars and so Cromwells, but no source seen says it of Best. A troop and a half of it here: BALANCE
      d(540, 930, 1, ['cromwell', 'cromwell', 'cromwell']); d(600, 900, 1, ['cromwell', 'cromwell', 'firefly']);
      // the same division, two days without a supply train (MacDonald: nearly out of ammunition)
      d(40, 1180, 2, ['gerofficer', 'gersani', 'germp40'].concat(V5, ['mg42'])); d(-20, 1240, 2, ['germp40'].concat(V7, ['mg34', 'panzerfaust'])); d(44, 1130, 2, ['pak75']); d(225, 1190, 2, ['germp40'].concat(V5, ['mg42', 'panzerfaust'])); d(40, 900, 2, ['germp40'].concat(V7, ['mg42'])); d(-20, 860, 2, ['germp40'].concat(V5, ['mg34', 'panzerfaust']));
      d(50, 320, 2, ['gerofficer', 'germp40'].concat(V5, ['mg42'])); d(-30, 280, 2, ['germp40'].concat(V5, ['mg34', 'panzerfaust'])); d(250, 84, 2, ['germp40'].concat(V5, ['mg34'])); d(30, 90, 2, ['germp40'].concat(V7, ['mg42'])); d(44, 940, 2, ['flak88']);
      d(-200, 1240, 2, ['germp40'].concat(V7, ['mg42'])); d(-180, 1290, 2, ['germortar', 'germortar']);
    },
  }));
})();
