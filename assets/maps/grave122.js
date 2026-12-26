/* ===========================================================================
 * GRAVE, 17-19 SEPTEMBER 1944 (round 122), to scale: 320 cells of 6 m, turned
 * 28.4 degrees so that the bridge over the Maas lies on the grid: x runs along it
 * from the bank of Grave to Nederasselt, up is down the river. Nine spans of steel
 * with the weir hanging under two of them, the lock, the dykes that meet at both
 * ends of the bridge, the pumping station and its canal, the polder where one
 * planeload came down, the little fortress town with its ditches, and Nederasselt.
 * Lanes, waters, fields, hedges, trees, houses and heights are data built by
 * tools/citymap122/grave (grave122.data.js) from the survey sheets of 1940 and
 * 1955, the Dutch height model, the register of houses and OpenStreetMap. The look
 * of the open country is SON's (son122.js), taken over by .claude/wip122/grave/
 * drivers/mkpage.py; Grave's own are the bridge, the weir, the lock, the gun
 * stands and the battles. What grew on which field is a guess. Sources, licences,
 * errors: .claude/wip122/grave/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 320, X0 = -888, Y1 = 540, KEY = 'grave';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep, part) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; if (part) o.part = part; return o; }
  var STREET = 1, SQUARE = 2, WATER = 4, RAIL = 5, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/grave/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, CHURCHYARD = 14, DITCH = 15, BANK = 17, HEATH = 19, SAND = 20;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan with what the pipeline's own reader does not know: heights in sixteen bits, the cover of every cell, what each road is made of */
  function open() {
    var C = CM.open(KEY); if (!C || C.h16) return C;
    var un = function (s) { var a = atob(s), o = new Uint8Array(N * N), k = 0; for (var i = 0; i < a.length; i += 2) { o.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); } return o; }, hi = un(C.D.h), lo = atob(C.D.h2);
    for (var i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | lo.charCodeAt(i)) / 1000 - 20;
    C.cov = un(C.D.cov); C.rs = un(C.D.rs); C.hedge = un(C.D.hedge); C.wet = un(C.D.wet); C.h16 = true; return C;
  }
  /** what the cell's own dice make of a 'tree' (`Obstacles.add` throws the same): 0 a broad one, 1 a poplar, 2 an apple, 3 a birch or a poplar */
  function sort(x, z) { if (typeof mulberry32 !== 'function') return 0; var q = mulberry32(x * 977 + z * 31 + 7); if (q() < 0.22) return 3; var v = Math.floor(q() * 12); return v < 8 ? 0 : v < 10 ? 1 : 2; }

  // ---- the ground: stubble and turnips, potatoes, beet and ploughland, pasture, the hay meadows of the forelands, the grassed dykes -----------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 ? Y.tarmac : s === 2 ? Y.cobble : s === 3 ? (u < 0.85 ? Y.gravel : Y.dirttrack) : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
      else if (k === WATER) T.type[g] = C.wet[i] === 3 ? Y.ford : Y.water;           // the polder's canal: to the chest, men wade it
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
    T._dryEdge122 = T._dryWay122 = window.game && window.game.mapDef;              // nobody walks off a bank into the river (`Unit._dryStep122`)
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
    for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) { var i = z * N + x, l = L[i], v = V[i]; if (K_[i] !== YARD) { if (C.wet[i] === 3 && K_[i] === WATER) { I.push((z + off) * c.G + x + off); W.push(T.type[(z + off) * c.G + x + off]); O.push(Y.water); } continue; } var n = clump(x, z, 13, 41), h = hsh(l, 3, 77), g = (z + off) * c.G + x + off, t;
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

  // ---- a house: in the town brick walls, some of them limewashed, wall to wall under steep roofs of pantiles; outside it a long farm with the byre under the same roof, thatched here and there; a tarred barn behind ---
  // How many storeys a house had and what it was roofed with no source says house by house: the kind is Brabant's and Gelderland's of the time, which house has which is a GUESS (NOTES.md)
  var HOUSE = null;                                                               // the pipeline's own, for a burnt one
  function look(h, x, z) { var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.5 ? 4 : u < 0.8 ? 6 : 7) : (u < 0.52 ? 1 : u < 0.72 ? 3 : u < 0.92 ? 2 : 4); return a + 9 * (2 + ((v * 97) | 0) % 24); }
  function house(S, h, off, r_) {
    if (h.st) return HOUSE(S, h, off, r_);
    var M = window.Structures, x = h.x + off, z = h.z + off, mill = MILL && Math.abs(h.x - MILL[0]) < 2 && Math.abs(h.z - MILL[1]) < 2, long = h.w !== h.d, u = hsh(x, z, 33), v = hsh(x, z, 34);
    var vill = h.x < gx_(-90) && h.z > gz_(-860), farm = !mill && long && h.f === 1 && !vill, barn = !mill && !long && h.f === 1 && !vill && u < 0.24;
    var ridge = long ? (h.w > h.d ? 'x' : 'z') : ((h.e & 1) === 0) !== (h.g && v < 0.5) ? 'x' : 'z';                                                  // along a long house; a square one with its side to the street, one in four with its gable
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: barn ? M.M_PLANK : M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, roofMat: mill || !M.M_PANTILE ? M.M_TILE : farm && v < 0.42 || barn && v < 0.25 ? M.M_THATCH : M.M_PANTILE, floors: mill ? 2 : h.f,
      seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0, roof: mill ? 'flat' : 'gable', ridge: ridge, doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
  }
  /** The large roofs. The pipeline lets four cells in a hundred fall in even where nothing has been hit: not here, nobody had fought in this town; and its hips leave slots where two slopes meet. Here every large house has one ridge
   *  along its longer side, each strip of it from its own eaves to its own ridge, and the church the high slate roof of its nave, from the tower to the choir */
  var SLATE = (function () { for (var b = 1; b < 256; b++) if ((b * 2654435761 >>> 7) % 6 === 3) return b; return 1; })();
  function roof(S, cells, on, f, style, gone, r_) {
    var M = window.Structures, G = GRID, x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, i, a, b, church = f === 3 && !!M.M_PANTILE;
    var bare = CM.BARE && (CM.BARE[KEY] || (CM.BARE[KEY] = {})); if (bare) bare[church ? SLATE : S.bid[cells[1] * G + cells[0]]] = 1;            // no shutters on a church, a school, a dairy (structures.js, `bareFront`)
    for (i = 0; i < cells.length; i += 2) { x0 = Math.min(x0, cells[i]); x1 = Math.max(x1, cells[i]); z0 = Math.min(z0, cells[i + 1]); z1 = Math.max(z1, cells[i + 1]); }
    for (i = 0; i < cells.length; i += 2) {
      a = cells[i]; b = cells[i + 1]; var k = b * G + a, u = x1 - x0 >= z1 - z0 ? G : 1, p = 0, q = 0; while (on[k - (p + 1) * u]) p++; while (on[k + (q + 1) * u]) q++;
      if (church) S.bid[k] = SLATE; S.setRoof(a, b, f - 1, church ? M.M_PANTILE : M.M_TILE, p === q ? (u === G ? M.R_RIDGE_X : M.R_RIDGE_Z) : u === G ? (p < q ? 1 : 3) : (p < q ? 4 : 2), Math.min(4, p, q));
    }
  }
  var MILL = null;
  // ---- trees where the sheet has them, its hedges a cell at a time, orchards, slit trenches, the two casemates --------------------------------------
  /** slit trenches, metres of the plan: round both ends of the bridge, on the dyke by the pumping station, at the lock and by the highway */
  var DUG = [[-318, 40], [-330, -34], [-312, -46], [-346, 60], [-372, -30], [-404, -44], [-322, -108], [-316, -150], [-340, 104], [-344, 150], [-392, 172], [304, 44], [322, 52], [318, -30], [336, -52], [352, 26], [290, 40], [112, -44], [124, -30], [106, 60], [-540, -500], [-506, -520], [-536, -590], [-500, -610]];
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q;
    // nothing stands on a gun stand or round it, on the lock's quays only what belongs there, and the two strips beside the bridge stay open
    var lock = function (a, b) { return a > gx_(20) && a < gx_(114) && b > gz_(172) && b < gz_(-300); }, clear = function (a, b) { return C.D.towers.some(function (q) { return a >= q[1] - 1 && a <= q[1] + 2 && b >= q[2] - 1 && b <= q[2] + 2; }) || b > 86 && b < 93 && a > 101 && a < 194; };
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; }) || clear(a, b)) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; }, by = function (q, w) { return V[q - 1] === w || V[q + 1] === w || V[q - N] === w || V[q + N] === w; };
    var broad = function (a, b) { var s_ = sort(a + off, b + off), v_ = V[b * N + a]; return s_ === 0 ? 'tree' : s_ === 1 && (v_ === HAY || v_ === PASTURE || v_ === BANK) ? 'tree' : 'oak'; };           // poplars on the low ground and along the canal
    C.D.casemates.forEach(function (q) { put(Math.floor(q[0]), Math.floor(q[1]), 'pillbox'); });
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
      else if (v === FARM && lock(x, z)) { if (!beside(i, STREET) && !beside(i, WATER)) { if (u < 0.010) put(x, z, 'crate'); else if (u < 0.018) put(x, z, 'logstack'); } }
      else if (v === FARM) { if (beside(i, STREET) || beside(i, 0)) continue; if (u < 0.020) put(x, z, 'haystack'); else if (u < 0.032) put(x, z, 'cart'); else if (u < 0.044) put(x, z, 'logstack'); else if (u < 0.056) put(x, z, 'crate'); else if (u < 0.080) put(x, z, 'bush'); }
      else if (v === HAY || v === PASTURE) { if (u < 0.0012) put(x, z, v === HAY ? 'tree' : 'oak'); else if (u > 0.9988) put(x, z, 'bush'); }
      else if (v === STUBBLE) { if (u < 0.0011) put(x, z, 'haystack'); }
    }
    sow(c, C, off);
  }

  // ---- the country past the edge of the sheet: the pipeline's own (`edge`, CM.past), so the Maas runs on out there in the game's water ----------------------
  var quietly = function (f) { if (window.cosmeticScope) window.cosmeticScope(f); else f(); };
  if (CM.lod && window.document) {
    var tracks_ = CM.railway; CM.railway = function (S) {
      tracks_.call(CM, S); var L = S.lod122; if (!CM.live || CM.live.key !== KEY || !L || !window.THREE) return;
      quietly(function () {
        if (!L.rw) { var g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); g0.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); L.rw = new THREE.Mesh(g0, S.mat); L.rw.matrixAutoUpdate = false; S.group.add(L.rw); }      // no railway here: a peg for the gun stands, the lock and the towers
        crowns(S);
      });
    };
  }

  // ---- drawn beside and over the plan: the gun stands, the lock, the towers of the churches (in the house material's own colours) ----------------------
  var tar = [0.150, 0.132, 0.112], wood = [0.36, 0.30, 0.22], pale = [0.80, 0.78, 0.72], slate = [0.200, 0.215, 0.240], brick = [0.353, 0.157, 0.078], iron = [0.150, 0.170, 0.160], stone = [0.52, 0.49, 0.44], dark = [0.050, 0.048, 0.046]; brick.laid = true;
  /** a bag of quads with flat colours: one mesh */
  function bag() {
    var P = [], NN = [], Q = [], I = [], B = {};
    B.quad = function (A, D, E, F, c) { var e = [E[0] - A[0], E[1] - A[1], E[2] - A[2]], g = [F[0] - D[0], F[1] - D[1], F[2] - D[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(n[0], n[1], n[2]) || 1, k = P.length / 3;
      l *= c.laid ? 1 : 1.43; [A, D, E, F].forEach(function (p) { P.push(p[0], p[1], p[2]); NN.push(n[0] / l, n[1] / l, n[2] / l); Q.push(c[0], c[1], c[2]); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    // (a short normal is the house material's word for a plain face: only the brick is laid in courses)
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
  /** the two faces of the lock's chamber, plan metres: x at y 126 and at y -26, west and east */
  var LOCK = [49.9, 66.9, 64.5, 82.5];
  /** Everything in metres over the water (`o[1]` = its level). THE STANDS: a floor of planks on posts with a wall of sandbags round it, as the accounts have them (timber, a 20 mm on top); their size, height and exact places are a
   *  GUESS. The ground the simulation raises for the gun and its crew is drawn as the field below (`under`), and the stand on it. THE LOCK: walls of masonry, a gate of timber at each end with the gangway over it. The churches: St
   *  Elisabeth's lost its tower in the siege of 1674 and has a turret on the ridge; the tower of 1910 at Nederasselt and the old one by the dyke are GUESSES in shape */
  function works(S, C, off, at, mat, trash, rw) {
    var B = bag(), T = S.terrain, wl = C.D.water * HSCALE, P = function (x, y, h) { var w = at(gx_(x), gz_(y)); return [w[0], wl + h / 4, w[1]]; }, bagc = [0.42, 0.37, 0.27], bagd = [0.35, 0.31, 0.23], plank = [0.30, 0.25, 0.18], beam = [0.21, 0.17, 0.12], black = [0.09, 0.08, 0.065], cope = [0.23, 0.22, 0.19], paving = [0.165, 0.125, 0.095], k, q, e;
    var under_ = {}; LIVE && LIVE.dry.forEach(function (d) { under_[d[0]] = d[1]; });
    C.D.towers.forEach(function (t) {
      var w = at(t[1] + 1, t[2] + 1), y = t[3] * HSCALE, g = under_[(t[2] + off) * GRID + t[1] + off], H = (y - (g === undefined ? t[3] - 1 : g) * HSCALE) * 4 + 0.6, o = function (a, h, b) { return [w[0] + a / 4, y + h / 4, w[1] + b / 4]; }, R = 3.7;
      for (e = 0; e < 9; e++) { var a = (e % 3 - 1) * (R - 0.3), b = (((e / 3) | 0) - 1) * (R - 0.3); if (a || b) B.box(o(a, -H / 2 - 0.15, b), 0.15, H / 2, 0.15, 0, 0, beam); }
      for (e = 0; e < 4; e++) { var yw = e * Math.PI / 2, cx = Math.cos(yw), sx = -Math.sin(yw), dg = Math.atan2(H - 0.8, 2 * R), l = Math.hypot(H - 0.8, 2 * R) / 2; for (k = -1; k <= 1; k += 2) B.box(o(-sx * (R - 0.1), -H / 2 - 0.1, cx * (R - 0.1)), l, 0.09, 0.05, yw, k * dg, beam); }
      for (e = 0; e < 12; e++) B.box(o(-R + (e + 0.5) * R / 6, -0.07, 0), R / 12 - 0.02, 0.06, R, 0, 0, plank); B.box(o(0, -0.28, -R + 0.3), R, 0.14, 0.12, 0, 0, beam); B.box(o(0, -0.28, R - 0.3), R, 0.14, 0.12, 0, 0, beam);
      // the bags: four courses, each a little in, a gap for the ladder on the side away from the fields
      var back = t[1] < N / 2 ? 0 : 2; for (e = 0; e < 4; e++) { yw = e * Math.PI / 2; cx = Math.cos(yw); sx = -Math.sin(yw); for (k = 0; k < 4; k++) for (q = 0; q < 8; q++) { if (e === back && (q === 3 || q === 4)) continue; var u = -R + 0.42 + (q + (k & 1 ? 0.5 : 0)) * 0.93; if (u > R - 0.3) continue; var d = R - 0.28 - k * 0.05; B.box(o(cx * d - sx * u, 0.12 + k * 0.24, sx * d + cx * u), 0.24, 0.13, 0.45, yw, 0, (q + k + e) & 1 ? bagc : bagd); } }
      cx = Math.cos(back * Math.PI / 2); for (k = -1; k <= 1; k += 2) B.box(o(cx * (R + 0.35), -H / 2 + 0.1, k * 0.3), 0.05, H / 2 + 0.3, 0.05, 0, cx * 0.07, beam); for (k = 0; k < H / 0.4; k++) B.box(o(cx * (R + 0.35), 0.1 - k * 0.4, 0), 0.03, 0.03, 0.3, 0, 0, plank);
    });
    // the chamber of the lock
    var level = 2.8, wall = function (ax, ay, bx, by, s) { var L = Math.hypot(bx - ax, by - ay), yaw = Math.atan2(by - ay, bx - ax), nx = -(by - ay) / L, ny = (bx - ax) / L, m = P((ax + bx) / 2 + nx * s * 1.7, (ay + by) / 2 + ny * s * 1.7, 0); B.box([m[0], m[1] + (level - 3) / 2 / 4, m[2]], L / 2, (level + 3) / 2, 1.7, yaw, 0, stone); B.box([m[0], m[1] + (level + 0.06) / 4, m[2]], L / 2, 0.08, 1.72, yaw, 0, cope);
      for (var i = 1; i < 6; i++) { var f = i / 6, p = P(ax + (bx - ax) * f + nx * s * 1.1, ay + (by - ay) * f + ny * s * 1.1, 0); B.tower([p[0], p[1] + (level + 0.1) / 4, p[2]], 8, 0.28, 0, 0.22, 0.55, iron); B.tower([p[0], p[1] + (level + 0.65) / 4, p[2]], 8, 0.32, 0, 0.02, 0.12, iron); } };
    wall(LOCK[0], 126, LOCK[1], -26, -1); wall(LOCK[2], 126, LOCK[3], -26, 1);
    (function () { var f = 14 / 152, a = LOCK[2] + (LOCK[3] - LOCK[2]) * f, b = LOCK[3], L = Math.hypot(b - a, 138), m = P((a + b) / 2 + 5.3, 43 + 0.6, level - 0.06); B.box(m, L / 2, 0.09, 4.1, Math.atan2(-138, b - a), 0, paving); })();      // the quay on the side of Nederasselt, paved
    C.D.decks.forEach(function (d) {
      if (d.kind !== 'gate' || !d.c.length) return; var r_ = rectOf(d), w = at((r_.x0 + r_.x1 + 1) / 2, r_.z0 + 0.5), hy = d.h * HSCALE, len = (r_.x1 - r_.x0 + 1) * 3, o = function (a, h, b) { return [w[0] + a / 4, hy + h / 4, w[1] + b / 4]; };
      B.box(o(0, -3.1, 0), len - 0.4, 2.85, 0.28, 0, 0, black); for (k = -3; k <= 3; k++) B.box(o(k * len / 3.6, -2.9, 0.36), 0.14, 2.6, 0.1, 0, 0, beam); for (k = 0; k < 3; k++) B.box(o(0, -0.9 - k * 1.3, 0.36), len - 0.5, 0.12, 0.08, 0, 0, beam);
      B.box(o(0, -0.08, 0), len, 0.07, 0.75, 0, 0, plank); for (e = -1; e <= 1; e += 2) { B.box(o(0, 1.0, e * 0.7), len, 0.04, 0.04, 0, 0, iron); B.box(o(0, 0.5, e * 0.7), len, 0.03, 0.03, 0, 0, iron); for (k = 0; k <= 8; k++) B.box(o(-len + k * len / 4, 0.5, e * 0.7), 0.04, 0.52, 0.04, 0, 0, iron); B.box(o(e * (len + 2.2), 0.55, 0), 3.4, 0.16, 0.16, 0, 0, beam); }
    });
    // the churches
    var top = function (gx, gz, f) { var y = S.floorY(gx + off, gz + off, 0); return y + f * (S.floorY(gx + off, gz + off, 1) - y); };
    C.D.publics.forEach(function (p) {
      if (p.plan !== 'nave') return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1; for (var i = 0; i < p.runs.length; i += 3) { z0 = Math.min(z0, p.runs[i]); z1 = Math.max(z1, p.runs[i]); x0 = Math.min(x0, p.runs[i + 1]); x1 = Math.max(x1, p.runs[i + 1] + p.runs[i + 2] - 1); }
      var w, y = top(x0, z0, p.f), o; if (/Elisabeth/.test(p.name)) { w = at((x0 + x1 + 1) / 2 + 1, (z0 + z1 + 1) / 2); o = [w[0], y + 11.2 / 4, w[1]]; B.tower(o, 8, 1.3, -0.5, 1.2, 3.2, slate); B.tower(o, 8, 1.45, 3.2, 0.02, 9.5, slate); return; }
      var old = /Old/.test(p.name), a = old ? 3.4 : 4.3, h = old ? 9 : 19, tip = old ? 14.5 : 40, c = old ? [0.36, 0.33, 0.27] : brick; w = at(x0 + 0.8, (z0 + z1 + 1) / 2); o = [w[0], y, w[1]]; if (old) o[1] = top(x0, z0, p.f);
      B.tower(o, 4, a * 1.42, -9, a * 1.38, h, c, Math.PI / 2); B.tower(o, 4, a * 1.47, h, a * 1.47, h + 0.6, old ? c : pale, Math.PI / 2); if (old) B.tower(o, 4, a * 1.36, h + 0.6, 0.02, tip, slate, Math.PI / 2); else { B.tower(o, 4, a * 1.36, h + 0.6, a * 0.62, h + 5.2, slate, Math.PI / 2); B.tower(o, 8, a * 0.62, h + 5.2, 0.02, tip, slate); }
      for (q = 0; q < (old ? 4 : 8); q++) { var t_ = (old ? q : q >> 1) * Math.PI / 2, e_ = old ? 0 : q & 1 ? 1.45 : -1.45, c1 = Math.cos(t_), s1 = Math.sin(t_); B.box([o[0] + (c1 * (a * 0.98) + s1 * e_) / 4, y + (h - 3.4) / 4, o[2] + (-s1 * (a * 0.98) + c1 * e_) / 4], 0.10, old ? 1.0 : 1.9, old ? 0.5 : 0.72, t_, 0, dark); }
    });
    var M = B.mesh(mat, trash); if (M) rw.add(M);
  }
  /** once a load, when the far country is drawn (src_beyond.js): not a part of the fight */
  function crowns(S) {
    var L = S.lod122, g = window.game, C = CM.live && CM.live.C, off = CM.live && CM.live.off; if (!L || !L.rw || L.rw._crowned || !C || !g || !g.terrain || !window.THREE) return; var rw = L.rw; rw._crowned = true;
    var trash = [], mat = S.mat;                                                            // the houses' own: sky in the shade, courses on the brick
    var at = function (gx, gz) { return [cellCenter(0) + (gx + off - 0.5) * TILE, cellCenter(0) + (gz + off - 0.5) * TILE]; };
    works(S, C, off, at, mat, trash, rw);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); trash.forEach(function (o) { o.dispose(); }); }; rw.geometry.addEventListener('dispose', gone);
  }
  // ---- THE MAAS BRIDGE AS IT IS DRAWN: 1927-29, nine trusses with curved upper chords on eight piers, the weir under the two over the river ------------
  // Spans, piers and the road's height are measured (AHN's surface model); the trusses' height and shape are read off photographs of 1929 and 1944 (NOTES.md). Metres of its own: x across it (12 wide, downstream +x),
  // z along it from Grave to Nederasselt (0 at plan x -264), y up from the water. What stands and shoots on it is the map's own deck (`decks`)
  var RISE = [7.8, 7.8, 7.8, 9.8, 11.0, 9.0, 10.0, 7.6, 7.6], PANELS = [8, 8, 8, 8, 10, 8, 12, 8, 8], FALLS = 4;
  function maasBridge() {
    var LM = window.Landmarks122; if (!LM || !LM.define || LM.REG.grave_bridge) return;
    var hex = LM.geo.hex, mulc = LM.geo.mulc, c = hex(0x565e58), cd = mulc(c, 0.62), stone_ = hex(0x625c50), foot = mulc(stone_, 0.5), way = hex(0x34322e), kerb = hex(0x5a5750), plank = hex(0x3b3226), deep = hex(0x0b110d), X = 6, AX = 5.1, OUT = 7.4, UP = [1, 0, 0];
    var lerp = function (a, b, t) { return a + (b - a) * t; };
    /** a strip of the floor from za to zb, its top at ya and yb, `t` thick */
    function slab(G, x0, x1, za, zb, ya, yb, t, col, side) {
      G.quad([x0, yb, zb], [x1, yb, zb], [x1, ya, za], [x0, ya, za], col); if (!t) return; G.quad([x0, ya - t, za], [x1, ya - t, za], [x1, yb - t, zb], [x0, yb - t, zb], side);
      G.quad([x1, yb - t, zb], [x1, ya - t, za], [x1, ya, za], [x1, yb, zb], side); G.quad([x0, ya - t, za], [x0, yb - t, zb], [x0, yb, zb], [x0, ya, za], side);
    }
    /** ONE SPAN, or half of one: panels i0..i1 of the `n` between z0 and z1, the road at R(z), `hm` the height of the upper chord in the middle */
    function span(G, lod, z0, z1, n, hm, R, i0, i1) {
      var zt = function (i) { return lerp(z0, z1, i / n); }, U = function (i) { var q = (i - n / 2) / (n / 2 - 1); return R(zt(i)) + 5.5 + (hm - 5.5) * (1 - q * q); }, st = lod > 1 ? 2 : 1, a = zt(i0), b = zt(i1), s, i, k;
      G.deck(function () { for (i = i0; i < i1; i += st) { var za = zt(i), zb = zt(Math.min(i1, i + st)), ya = R(za), yb = R(zb);
        slab(G, X - 4.0, X + 4.0, za, zb, ya + 0.04, yb + 0.04, 0, way); for (s = -1; s <= 1; s += 2) { var p = X + s * 4.0, q = X + s * 4.7, p2 = X + s * 5.55, q2 = X + s * OUT; slab(G, Math.min(p, q), Math.max(p, q), za, zb, ya + 0.2, yb + 0.2, 0.2, kerb, kerb); slab(G, Math.min(p2, q2), Math.max(p2, q2), za, zb, ya + 0.16, yb + 0.16, 0.12, plank, cd); } } });
      G.plain(function () { slab(G, X - 4.7, X + 4.7, a, b, R(a) - 0.02, R(b) - 0.02, 0.3, cd, cd);
        for (i = i0; i <= i1; i++) { if (lod > 1 && (i & 1)) continue; var z = zt(i), y = R(z); G.box(X - AX + 0.2, y - 1.25, z - 0.16, X + AX - 0.2, y - 0.3, z + 0.16, cd, 3 | 32); if (lod < 2) for (s = -1; s <= 1; s += 2) G.sheet([[X + s * (AX + 0.2), y - 1.05, z], [X + s * OUT, y - 0.22, z], [X + s * OUT, y + 0.04, z], [X + s * (AX + 0.2), y + 0.04, z]], cd); }
        if (!lod) for (k = -1; k <= 1; k++) slab(G, X + k * 2.7 - 0.12, X + k * 2.7 + 0.12, a, b, R(a) - 0.3, R(b) - 0.3, 0.6, cd, cd); });
      for (s = -1; s <= 1; s += 2) {
        var x = X + s * AX, L = function (i) { return [x, R(zt(i)) + 0.1, zt(i)]; }, T = function (i) { return [x, U(i), zt(i)]; };
        G.bar([x, R(a) - 0.35, a], [x, R(b) - 0.35, b], 1.15, 0.5, c, UP);
        if (i0 === 0) G.bar(L(0), T(1), 0.62, 0.62, c, UP); if (i1 === n) G.bar(T(n - 1), L(n), 0.62, 0.62, c, UP);
        for (i = Math.max(1, i0); i < Math.min(n - 1, i1); i++) G.bar(T(i), T(i + 1), 0.55, 0.64, c, UP);
        for (i = Math.max(1, i0); i <= Math.min(n - 1, i1); i++) { if (lod < 2) G.bar(L(i), T(i), 0.28, 0.42, c, [0, 0, 1]); if (i < i1 && i < n - 1) { if (i & 1) G.bar(T(i), L(i + 1), 0.34, 0.44, c, UP); else G.bar(L(i), T(i + 1), 0.34, 0.44, c, UP); } }
        if (!lod) for (i = Math.max(1, i0); i <= Math.min(n - 1, i1); i++) { var y1 = U(i), z2 = zt(i); G.plain(function () { for (var e = -1; e <= 1; e += 2) { var X1 = x + e * 0.34; G.sheet([[X1, y1 - 0.75, z2 - 0.35], [X1, y1 - 0.75, z2 + 0.35], [X1, y1 + 0.22, z2 + 0.62], [X1, y1 + 0.22, z2 - 0.62]], mulc(c, 1.06)); } }); }
        // the railing of the path outside it: posts, three rails; far off a grey veil
        var xo = X + s * (OUT - 0.06), h = 0.16; if (lod > 1) { G.plain(function () { G.sheet([[xo, R(a) + 0.4, a], [xo, R(b) + 0.4, b], [xo, R(b) + 1.25, b], [xo, R(a) + 1.25, a]], cd); }); continue; }
        for (k = 0; k < 3; k++) { if (lod && k === 1) continue; var hy = h + [1.12, 0.62, 0.16][k]; G.bar([xo, R(a) + hy, a], [xo, R(b) + hy, b], 0.07, 0.07, c); }
        var np = Math.max(1, Math.round((b - a) / (lod ? 7 : 2.4))); G.plain(function () { for (var j = 0; j <= np; j++) { var zz = lerp(a, b, j / np), yy = R(zz); G.box(xo - 0.05, yy, zz - 0.05, xo + 0.05, yy + h + 1.14, zz + 0.05, c, 15); } });
      }
      // from truss to truss overhead: a strut at every joint, crosses between them, and at each end the portal with its knees
      for (i = Math.max(1, i0); i <= Math.min(n - 1, i1); i += lod > 1 ? 2 : 1) { var zi = zt(i), yi = U(i) - 0.1; G.bar([X - AX, yi, zi], [X + AX, yi, zi], 0.36, 0.42, c); if (i + 1 <= Math.min(n - 1, i1) && lod < 2) { G.bar([X - AX, yi, zi], [X + AX, U(i + 1) - 0.1, zt(i + 1)], 0.2, 0.2, cd); if (!lod) G.bar([X + AX, yi, zi], [X - AX, U(i + 1) - 0.1, zt(i + 1)], 0.2, 0.2, cd); }
        if (!lod && yi - R(zi) > 7.4) { G.bar([X - AX, yi - 1.5, zi], [X + AX, yi - 1.5, zi], 0.2, 0.22, cd); for (k = -2; k < 2; k++) G.bar([X + k * AX / 2, k & 1 ? yi - 1.5 : yi, zi], [X + (k + 1) * AX / 2, k & 1 ? yi : yi - 1.5, zi], 0.12, 0.12, cd); } }
      var portal = function (iL, iU) { var E = function (f, x_) { return [x_, lerp(R(zt(iL)) + 0.1, U(iU), f), lerp(zt(iL), zt(iU), f)]; }; G.bar(E(0.99, X - AX), E(0.99, X + AX), 0.4, 0.6, c); G.bar(E(0.82, X - AX), E(0.82, X + AX), 0.34, 0.4, c); if (lod > 1) return; for (var j = 0; j < 6; j++) G.bar(E(j & 1 ? 0.97 : 0.84, X - AX + j * AX / 3), E(j & 1 ? 0.84 : 0.97, X - AX + (j + 1) * AX / 3), 0.16, 0.16, cd);
        for (var e = -1; e <= 1; e += 2) G.bar(E(0.60, X + e * (AX - 0.1)), E(0.82, X + e * (AX - 1.9)), 0.26, 0.3, c); };
      if (i0 === 0) portal(0, 1); if (i1 === n) portal(n, n - 1);
    }
    /** a pier of masonry with round ends, broader at the foot */
    function pier(G, lod, z, R0, ex, y0, y1) {
      var m = lod > 1 ? 4 : lod ? 6 : 10, ring = function (y, R) { var p = []; for (var s = 1; s >= -1; s -= 2) for (var i = 0; i <= m; i++) { var t = -Math.PI / 2 + i / m * Math.PI; p.push([X + s * (ex + Math.cos(t) * R), y, z + s * Math.sin(t) * R]); } return p; };
      var lv = [[y0, R0 + 1.0, deep], [-0.3, R0 + 0.95, foot], [0.9, R0 + 0.9, foot], [2.2, R0 + 0.85, stone_], [2.4, R0 + 0.12, stone_], [y1 - 0.7, R0, stone_], [y1 - 0.65, R0 + 0.22, mulc(stone_, 1.12)], [y1, R0 + 0.22, mulc(stone_, 1.12)]].filter(function (q) { return q[0] >= y0; });
      for (var i = 0; i < lv.length - 1; i++) { var a = ring(lv[i][0], lv[i][1]), b = ring(lv[i + 1][0], lv[i + 1][1]), n = a.length; for (var k = 0; k < n; k++) G.quad(a[(k + 1) % n], a[k], b[k], b[(k + 1) % n], lv[i][2]); }
      var t = ring(y1, R0 + 0.22); for (k = 1; k < t.length - 1; k++) G.tri(t[0], t[k + 1], t[k], mulc(stone_, 0.9));
    }
    /** THE WEIR: frames of steel let down from the bridge onto the river bed, with plates between them on the upstream side and a gangway over the water */
    function weir(G, lod, z0, z1, R) {
      var n = Math.max(2, Math.round((z1 - z0) / 5.4)), x0 = X - 7.0, x1 = X - 5.6; G.plain(function () {
        for (var i = 0; i <= n; i++) { var z = lerp(z0, z1, i / n), y = R(z) - 1.1; if (lod > 1 && (i & 1)) continue; for (var e = 0; e < 2; e++) { var x = e ? x1 : x0; G.box(x - 0.16, -3.5, z - 0.22, x + 0.16, y, z + 0.22, e ? cd : c, 15); } if (lod < 2) for (var k = 0; k < 4; k++) { var p = lerp(0.8, y, k / 4), q = lerp(0.8, y, (k + 1) / 4); G.sheet([[x0, p, z - 0.05], [x1, q, z - 0.05], [x1, q - 0.24, z - 0.05], [x0, p - 0.24, z - 0.05]], cd); } }
        for (i = 0; i < n; i++) { var a = lerp(z0, z1, i / n) + 0.24, b = lerp(z0, z1, (i + 1) / n) - 0.24; G.box(x0 - 0.3, -3.5, a, x0 - 0.12, 0.7 - (i % 3) * 0.12, b, hex(0x1d1b17), 63 & ~32); }
        G.box(x0 + 0.1, 1.9, z0, x1 - 0.1, 2.0, z1, plank, 63); if (lod < 2) for (e = 0; e < 2; e++) for (k = 1; k < 3; k++) G.box((e ? x1 - 0.14 : x0 + 0.1), 2.0 + k * 0.5, z0, (e ? x1 - 0.09 : x0 + 0.15), 2.05 + k * 0.5, z1, c, 63);
      });
    }
    function parts(r) {
      var D = open().D, hs = D.decks[0].hs, wl = D.water, Z = D.spans.map(function (q) { return q * 6 - 624; }), down = !!r.opts.down;
      var R = function (z) { var u = Math.max(0, Math.min(88.999, (z + 3) / 6)), i = Math.floor(u); return (hs[i] + (hs[i + 1] - hs[i]) * (u - i) - wl) * 3; }, out = [], flat = function () { return 0; };
      for (var k = 0; k < 9; k++) (function (k) {
        var z0 = Z[k] + 0.3, z1 = Z[k + 1] - 0.3, n = PANELS[k];
        if (!(down && k === FALLS)) { out.push(['span ' + (k + 1), function (G, lod) { span(G, lod, z0, z1, n, RISE[k], R, 0, n); if (k === 3 || k === 4) weir(G, lod, z0 + 2.6, z1 - 2.6, R); }]); return; }
        // broken in the middle: each half hangs from its pier into the river
        out.push(['span 5, down', function (G, lod) { var H = (z1 - z0) / 2, d = R(z0) - 3.9, e = -1.2, s = (d - e) / H, C_ = Math.sqrt(1 - s * s), d2 = R(z1) - 3.9, s2 = (d2 - e) / H, C2 = Math.sqrt(1 - s2 * s2);
          G.frame([0, d, z0], [1, 0, 0], [0, C_, s], [0, -s, C_]); span(G, lod, 0, 2 * H, n, RISE[k], flat, 0, n / 2); G.pop(); G.frame([0, e, z1 - H * C2], [1, 0, 0], [0, C2, -s2], [0, s2, C2]); span(G, lod, -H, H, n, RISE[k], flat, n / 2, n); G.pop(); }]);
      })(k);
      out.push(['piers', function (G, lod) { for (var k = 1; k < 9; k++) { var wet = k >= 3 && k <= 5; pier(G, lod, Z[k], wet ? 2.2 : 1.35, wet ? 6.4 : 5.6, wet ? -7 : -1.5, R(Z[k]) - 1.75); if (lod < 2) for (var s = -1; s <= 1; s += 2) for (var e = -1; e <= 1; e += 2) G.box(X + s * AX - 0.45, R(Z[k]) - 1.75, Z[k] + e * 0.75 - 0.4, X + s * AX + 0.45, R(Z[k]) - 0.9, Z[k] + e * 0.75 + 0.4, cd, 15);
        // the plates over the joint from one span to the next
        if (!down || k < FALLS || k > FALLS + 1) (function (z, y) { G.deck(function () { slab(G, X - 4.0, X + 4.0, z - 0.36, z + 0.36, y + 0.05, y + 0.05, 0.12, way, cd); for (var s = -1; s <= 1; s += 2) { var p = X + s * 4.0, q = X + s * 4.7, p2 = X + s * 5.55, q2 = X + s * OUT; slab(G, Math.min(p, q), Math.max(p, q), z - 0.36, z + 0.36, y + 0.21, y + 0.21, 0.3, kerb, kerb); slab(G, Math.min(p2, q2), Math.max(p2, q2), z - 0.36, z + 0.36, y + 0.17, y + 0.17, 0.12, plank, cd); } }); })(Z[k], R(Z[k])); } }]);
      // the ends: a block of masonry in the head of the dyke, a low wall along the road on it
      out.push(['ends', function (G, lod) { for (var e = 0; e < 2; e++) { var z = e ? Z[9] : Z[0], f = e ? 1 : -1, za = z - f * 0.9, zb = z + f * 7, a = Math.min(za, zb), b = Math.max(za, zb), y = R(z); G.box(X - OUT - 0.5, -1, a, X + OUT + 0.5, y - 0.12, b, stone_, 15); G.deck(function () { G.quad([X - OUT, y + 0.03, b], [X + OUT, y + 0.03, b], [X + OUT, y + 0.03, a], [X - OUT, y + 0.03, a], way); });
          for (var s = -1; s <= 1; s += 2) { var x0 = s < 0 ? X - OUT - 0.5 : X + OUT, x1 = x0 + 0.5; G.box(x0, y - 0.2, a, x1, y + 1.05, b, stone_, 31); G.box(x0 - 0.06, y + 1.05, a - 0.06, x1 + 0.06, y + 1.2, b + 0.06, mulc(stone_, 1.12), 63); } } }]);
      return out;
    }
    LM.define('grave_bridge', { name: 'The Maas bridge at Grave', city: 'grave', w: 2, d: 88, h: 24, ruin: 0, bridge: true, deckSides: true, seat: function (r, T) { r.baseY = T.waterY === undefined ? 0 : T.waterY; }, parts: parts, lodAt: [0, 16, 64] });
    var walls = LM.walls; LM.walls = function () { var s = walls.call(this) || new Set(); return LIVE && window.game && LIVE.map === window.game.mapDef ? steep(LIVE, s) : s; };
  }

  // ---- THE BRIDGE IN THE BATTLE: whole, or one span of it in the river, or a Bailey bridge over the gap -------------------------------------------------
  /** `decks` of the data: the bridge itself (kind 'maas', two cells by ninety, its road rising and falling: `hs`), the gangways over the two gates of the lock, the arch over the polder's canal.
   *    up      everything goes over
   *    blown   the span over the river has broken and hangs down from both its piers. Men climb over it; no wheels and no tracks, for the bank of it drops 1.3 units (Unit.climbOf: a tank 1.15)
   *    bailey  one lane over the gap, to 40 tons (assets/bridges120.js)
   *  It was never blown: the charges lay ready and their wires were cut. Played by itself it stands and nobody can blow it. In a campaign the campaign says how it stands and whether they mean to
   *  (`OpLive122.bridge`), and reads what became of it (`game.bridge122`). */
  var LIVE = null, NEAR = 22, GUARD = 60, FUSE = 5;
  function stands() {
    var q = window.OpLive122 && OpLive122.bridge ? OpLive122.bridge(KEY) : null;
    return q ? { st: q.st === 'blown' || q.st === 'bailey' ? q.st : 'up', wired: q.st === 'up' && q.blow === true } : { st: 'up', wired: false };
  }
  function rectOf(d) { var q = { x0: 1e9, x1: -1, z0: 1e9, z1: -1 }; d.c.forEach(function (i) { var x = i % N, z = (i / N) | 0; q.x0 = Math.min(q.x0, x); q.x1 = Math.max(q.x1, x); q.z0 = Math.min(q.z0, z); q.z1 = Math.max(q.z1, z); }); return q; }
  /** The bridge layer taught two kinds that draw nothing of their own (the landmark and `works` do), and that under a deck there may be a meadow: `rec.dry122` = [cell, height units, wet] as the ground is drawn */
  function teach(B) {
    if (B.KINDS.maas122) return; var kinds = { maas122: 1, gate122: 1 }, w0 = B._walls, b0 = B._build, a0 = B._applyDrawn;
    B.KINDS.maas122 = { name: 'Steel truss', cls: 3, cells: 2, cover: 0.25, clear: 1, max: 600, surf: 'road', color: 0x4d5a55 }; B.KINDS.gate122 = { name: 'Lock gate', cls: 1, cells: 1, cover: 0.10, clear: 0.4, max: 40, surf: 'road', color: 0x5a4c36 };
    B._walls = function (g, rec, mat) { return kinds[rec.kind] ? null : w0.call(this, g, rec, mat); };
    B._build = function (g, rec) { var P = window.BRIDGES120PACK; if (kinds[rec.kind] && P && !P.kinds[rec.kind]) P.kinds[rec.kind] = { meta: { mode: 'stretch', W: 24, S0: 60, pierW: 0, smax: 1e6, smin: 1 }, pieces: {} }; return b0.call(this, g, rec); };
    // (its search for bare banks ends with an empty list and takes what a map has painted, the fields and the verges of the lanes, off the ground with it)
    var bg = B._bankGrass; if (bg) B._bankGrass = function (g) { var T = g.terrain, ov = T._drawOv120, n = bg.call(this, g); if (ov && !T._drawOv120 && LIVE && LIVE.map === g.mapDef) T._drawOv120 = ov; return n; };
    B._applyDrawn = function (g) { a0.call(this, g); var self = this, T = g.terrain, any = 0; this.list.forEach(function (rec) { (rec.dry122 || []).forEach(function (q) { self.drawH[q[0]] = q[1]; self.wet[q[0]] = q[2]; if (!(any++ & 1) && T._touch) T._touch(q[0] % GRID, (q[0] / GRID) | 0, 2); }); }); if (any) { T.heightsDirty = T.colorsDirty = true; if (T._hasWater && T._maskWater) { T._maskWater(); T._updateWaterColors(); } } };
  }
  /** what lies under the deck, under the gun stands and in the canal, as it is drawn: [cell of the field, height units, 1 where there is water over it] */
  function under(L) {
    var T = L.T, G = L.G, o = L.off, q = L.q, out = [], W = TYPE.water, wl = L.water, at = function (x, z) { return (z + o) * G + x + o; };
    for (var x = q.x0 + 1; x < q.x1; x++) for (var z = q.z0; z <= q.z1; z++) { var a = at(x, q.z0 - 1), b = at(x, q.z1 + 1), h = T.h[a] + (T.h[b] - T.h[a]) * (z - q.z0 + 1) / 3; out.push([at(x, z), h, T.type[a] === W && T.type[b] === W || h < wl - 0.05 ? 1 : 0]); }
    [q.x0, q.x1].forEach(function (x) { for (var z = q.z0; z <= q.z1; z++) out.push([at(x, z), L.hs[(z - q.z0) * (q.x1 - q.x0 + 1) + x - q.x0], 0]); });      // the two cells that lie on the dykes
    L.pads.forEach(function (p) { var lo = 0, n = 0, a, b; for (b = -1; b < 3; b++) for (a = -1; a < 3; a++) if (a < 0 || b < 0 || a > 1 || b > 1) { lo += T.h[at(p[1] + a, p[2] + b)]; n++; } for (b = 0; b < 2; b++) for (a = 0; a < 2; a++) out.push([at(p[1] + a, p[2] + b), lo / n, 0]); });
    for (var i = 0; i < N * N; i++) if (L.C.wet[i] === 3 && L.C.kind[i] === WATER) out.push([at(i % N, (i / N) | 0), T.h[at(i % N, (i / N) | 0)], 1]);
    // the bank inside the lock's chamber: its walls stand between two cells, and the slope of the ground would lie in front of them
    for (i = 0; i < N * N; i++) { x = i % N; z = (i / N) | 0; var X = x * 6 - 885, f = (126 - (537 - z * 6)) / 152; if (f < 0.03 || f > 1.02 || L.C.kind[i] === WATER || z >= q.z0 && z <= q.z1 || X < LOCK[0] + (LOCK[1] - LOCK[0]) * f - 0.6 || X > LOCK[2] + (LOCK[3] - LOCK[2]) * f + 3.3) continue; if (L.other.some(function (e) { return e.c.indexOf(i) >= 0; })) continue; out.push([at(x, z), wl - 0.62, 1]); }
    return out;
  }
  /** What the page is not to grade as a road (`Landmarks122.walls`: pairs of the cell below and the one above it). It raises every cell of road, setts, gravel or ford that lies more than a tank's step under the next one, eight cells
   *  outward: a ramp on to the bridge from the tongue of land in the river, a mound round each gun stand, and a canal every tank could drive through */
  function steep(L, s) {
    var T = L.T, G = L.G, o = L.off, W = TYPE, route = [W.road, W.cobble, W.gravel, W.ford], up = {}, q = L.q, x, z; for (z = q.z0; z <= q.z1; z++) for (x = q.x0; x <= q.x1; x++) up[(z + o) * G + x + o] = 1;
    L.pads.forEach(function (p) { for (var k = 0; k < 4; k++) up[(p[2] + (k >> 1) + o) * G + p[1] + (k & 1) + o] = 1; });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) { var i = (z + o) * G + x + o; if (route.indexOf(T.type[i]) < 0) continue; var canal = L.C.wet[z * N + x] === 3; [1, -1, G, -G].forEach(function (d) { if ((canal || up[i + d]) && T.h[i + d] > T.h[i]) s.add(i * G * G + i + d); }); }
    return s;
  }
  function register(L) {
    var B = window.Bridges120, g = L.g, q = L.q, o = L.off; if (!B || !g || !B.on || !B.on(g) || !B.register || !B._ensure) return; teach(B); B._ensure(g);
    var main = { kind: 'maas122', ax: 'x', s0: q.x0 + o, s1: q.x1 + o, c0: q.z0 + o, c1: q.z1 + o, lo: q.z0 + o, hi: q.z1 + o, site: false }; if (L.st === 'bailey') main.s1 = L.gap[0] - 1 + o;
    main.dry122 = L.dry; B.register(g, main);
    if (L.st === 'bailey') { B.register(g, { kind: 'maas122', ax: 'x', s0: L.gap[1] + 1 + o, s1: q.x1 + o, c0: q.z0 + o, c1: q.z1 + o, lo: q.z0 + o, hi: q.z1 + o, site: false }); B.register(g, { kind: 'bailey', ax: 'x', s0: L.gap[0] + o, s1: L.gap[1] + o, c0: q.z0 + o, c1: q.z0 + o, lo: q.z0 + o, hi: q.z0 + o, site: false }); }
    L.other.forEach(function (d) { var e = rectOf(d); B.register(g, { kind: d.kind === 'arch' ? 'arch' : 'gate122', ax: 'x', s0: e.x0 + o, s1: e.x1 + o, c0: e.z0 + o, c1: e.z1 + o, lo: e.z0 + o, hi: e.z1 + o, site: false }); });
  }
  /** the bridges off the game's list and nothing else: `Bridges120.clear` belongs to the loading of a map and throws away the painted fields and (lanes122.js) every lane on the ground with them */
  function wipe(L) {
    var B = window.Bridges120, W = window.Lanes122, T = L.T, ov = T._drawOv120, off = W && W.off; if (!B || !B.list || !B.list.length) return;
    if (W) W.off = function () {}; try { B.clear(L.g); } finally { if (W) W.off = off; } T._drawOv120 = ov;
  }
  /** the deck's cells as they are to be walked on: along the broken span down to the river and up again */
  function lie(L) {
    var T = L.T, G = L.G, q = L.q, o = L.off, n = q.x1 - q.x0 + 1, g0 = L.gap[0], g1 = L.gap[1], m = (g1 - g0) / 2;
    for (var z = q.z0; z <= q.z1; z++) for (var x = q.x0; x <= q.x1; x++) {
      var i = (z + o) * G + x + o, h = L.hs[(z - q.z0) * n + x - q.x0], t = TYPE.cobble;
      if (L.st !== 'up' && x >= g0 && x <= g1 && !(L.st === 'bailey' && z === q.z0)) { var f = Math.abs(x - g0 - m) / m, low = L.water - 0.24; h = low + (h - 1.3 - low) * f; t = h < L.water ? TYPE.ford : TYPE.rubble; }
      T.h[i] = h; T.type[i] = t;
    }
  }
  function decks(c, C, off) {
    var g = window.game, D = C.D.decks, d = D.filter(function (q) { return q.kind === 'maas'; })[0]; LIVE = null; if (!d || !g) return; var s = stands(), S = C.D.spans;
    var L = LIVE = { g: g, map: g.mapDef, T: c.T, G: c.G, C: C, off: off, q: rectOf(d), hs: d.hs, water: C.D.water, st: s.st, wired: s.wired, gap: [Math.ceil(S[FALLS] - 0.2), Math.floor(S[FALLS + 1] + 0.2) - 1], pads: C.D.towers, other: D.filter(function (q) { return q !== d && q.c.length; }), t: 0, fuse: -1, done: !s.wired };
    L.other.forEach(function (e) { e.c.forEach(function (i) { var j = (((i / N) | 0) + off) * c.G + i % N + off; c.T.h[j] = e.h; if (c.T.type[j] === TYPE.water || c.T.type[j] === TYPE.ford) c.T.type[j] = TYPE.cobble; }); });
    L.dry = under(L); lie(L); register(L); shape(L, false);
  }
  /** the drawing follows: the landmark with its fifth span up or in the river */
  function shape(L, again) { var LM = window.Landmarks122, r = LM && LM.list && LM.list.filter(function (q) { return q.id === 'grave_bridge'; })[0]; if (!r) return; r.opts.down = L.st !== 'up'; if (again && LM.redraw) LM.redraw(L.g); }
  function changed(L) { var T = L.T, q = L.q, o = L.off; wipe(L); lie(L); register(L); for (var x = L.gap[0] - 2; x <= L.gap[1] + 2; x++) for (var z = q.z0 - 1; z <= q.z1 + 1; z++) { if (T._touch) T._touch(x + o, z + o, 2); if (T._touchMini) T._touchMini(x + o, z + o); } T.heightsDirty = T.colorsDirty = true; shape(L, true); }
  /** it goes up: charges at both ends and in the middle of the span over the river. What stands on it goes with it */
  function blow(L) {
    var g = L.g, q = L.q, o = L.off, z = (cellCenter(q.z0 + o) + cellCenter(q.z1 + o)) / 2, y = L.hs[L.gap[0] - q.x0] * HSCALE + 0.2; L.done = true; L.st = 'blown'; g.bridge122 = { grave: 'blown' };
    [L.gap[0], (L.gap[0] + L.gap[1]) / 2, L.gap[1]].forEach(function (x) { g.explode(cellCenter(0) + (x + o) * TILE, y, z, 7, 380, null, { heavy: true, filler: 40, craterDepth: 0 }); }); changed(L);
    // a driver whose way led over it stops; men go on, over the wreck
    var x0 = cellCenter(L.gap[0] + o) - TILE, x1 = cellCenter(L.gap[1] + o) + TILE, over = function (p, e) { return Math.max(p.x, e.x) > x0 && Math.min(p.x, e.x) < x1 && Math.abs((p.z + e.z) / 2 - z) < 60; };
    g.units.forEach(function (u) { if (!u.alive || !u.def.vehicle || !u.path || !u.path.length) return; var p = u.pos; for (var k = u.pathIdx || 0; k < u.path.length; k++) { if (over(p, u.path[k])) { u.path = []; u.pathIdx = 0; return; } p = u.path[k]; } });
    if (g.ui && g.ui.toast) g.ui.toast('A span of the bridge has gone into the river', 'bad');
  }
  /** twice a second while it is wired: is anybody of theirs at the bridge, and is there still somebody to push the handle? */
  function tick(g, dt) {
    var L = LIVE; if (!L || L.g !== g || L.map !== g.mapDef || L.done) return; L.t -= dt; if (L.t > 0) return; L.t = 0.5; if (L.fuse > 0) { L.fuse -= 0.5; if (L.fuse <= 0) blow(L); return; }
    var att = (g.mission122 && g.mission122.attacker) || (g._battle && g._battle.attacker) || (L.map.hist122 && L.map.hist122.attacker) || 1, q = L.q, o = L.off, z = (cellCenter(q.z0 + o) + cellCenter(q.z1 + o)) / 2, x0 = cellCenter(q.x0 + o), x1 = cellCenter(q.x1 + o), foe = 1e9, own = 1e9;
    for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (!u.alive || u.surrendered || u.team === 0 || u.def.floats) continue; var dx = u.pos.x < x0 ? x0 - u.pos.x : u.pos.x > x1 ? u.pos.x - x1 : 0, d = Math.hypot(dx, u.pos.z - z); if (u.team === att) foe = Math.min(foe, d); else own = Math.min(own, d); }
    if (foe > NEAR) return; if (own > GUARD) { if (foe < 5) { L.done = true; g.bridge122 = { grave: 'up' }; if (g.ui && g.ui.toast) g.ui.toast('The bridge is taken whole', 'good'); } return; }
    L.fuse = FUSE;
  }

  function lay(c) {
    var C = open(); if (!C) { console.warn('Grave: no data (assets/maps/grave122.data.js, built by tools/citymap122/grave)'); return; }
    maasBridge(); C.main = C.main0 || (C.main0 = C.main); var REG = window.Landmarks122 && Landmarks122.REG || {}; if (!C.D.marks0) C.D.marks0 = C.D.landmarks || []; C.D.landmarks = C.D.marks0.filter(function (q) { return REG[q.id]; }).map(function (q) { return Object.assign({}, q, { opts: Object.assign({ level: 0 }, q.opts) }); });
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof }; HOUSE = CM.house; CM._roof = roof; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // the houses make their own fronts
    try { CM.lay(c, KEY, { edge: true }); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_);
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }
  /** for the tests and the probes: how the bridge stands; blow it now; lay it anew in one of its three states (never in a battle) */
  window.Grave122 = { state: function () { return LIVE; }, stands: stands, crowns: crowns, blow: function () { if (LIVE && LIVE.st === 'up') blow(LIVE); return LIVE && LIVE.st; }, set: function (st) { var L = LIVE; if (!L) return null; L.st = st; L.done = true; changed(L); return st; } };

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (U.S. Army), chapter VII; accounts of the 504th's men (facts only). What each says, where they differ and what is a guess: .claude/wip122/grave/NOTES.md.
  // Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  /** a post by name (`Missions122`, depDefend: the first section whose name begins so, the middle of its zone, the way it looks: 0 south on the sheet, 1.57 toward Nederasselt, 3.14 down the river, -1.57 toward Velp); it stays
   *  where it is. Fifty metres across: the manual throws a zone under forty-eight away */
  var post = function (who, x, y, face) { return Object.assign(r(x - 26, y - 26, x + 26, y + 26, true, 'outpost'), { who: who, face: face, stay: true }); };
  /** An attacker's start by name. The manual deals the sections of a platoon over all the start rectangles, one here and the next there; with the river between them every platoon would have a squad on either bank and its
   *  arrow would begin in the water. So a platoon starts whole: its first section whose name begins so stands here (they are taken platoon by platoon). A force without these names is dealt out as on any other map. These
   *  lie inside the start rectangles and after them in the list, for the page draws the first eight */
  var from = function (who, x, y, face) { return Object.assign(r(x - 26, y - 26, x + 26, y + 26), { who: who, face: face }); };
  var platoon = function (x, y, f, q) { var c = Math.cos(q || 0), n = Math.sin(q || 0), at = function (who, a, b) { return from(who, x + a * c - b * n, y + a * n + b * c, f); }; return [at('Parachute Platoon HQ', -30, 0), at('1st Squad', 30, 62), at('2nd Squad', 30, -62), at('Mortar Squad', -34, -66)]; };
  var zug = function (x, y, f) { return [from('Zugtrupp', x - 30, y, f), from('1. Gruppe', x + 30, y + 56, f), from('2. Gruppe', x + 30, y, f), from('3. Gruppe', x + 30, y - 56, f)]; };
  var P5 = ['uspara', 'uspara', 'uspara', 'uspara', 'uspara'], V5 = ['gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks'], G6 = ['gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren'];
  var base = {
    name: 'Grave 1944 — to scale', era: 'Market Garden', seed: 17945, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.36, damp122: true, rake122: true, ready: false, toe122: true,
    serves122: ['market122:grave'],                                               // two battles on one ground: the campaign takes the one whose attacker is the day's
    wrecks122: [], tick122: tick,
    support122: { 1: { fs_mortar81: 2 }, 2: {} },                                 // the first afternoon: a battalion's own mortars, no howitzer had landed yet; and flak gunners have no battery behind them
    credits: 'Laid on the survey sheets of 1940 and 1955 (Kadaster, by way of Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the fighting: U.S. Army official history',
    brief: {
      op: 'MARKET GARDEN', date: '17 September 1944', hour: 14 * 60, clock: 50,
      place: 'Grave · the bridge over the Maas, from both ends at once',
      weather: 'clear', player: 1, attacker: 1,
      situation: 'One hour ago the battalion came down on both sides of the river. A company was dropped west of it on purpose, so that the bridge can be taken at both ends. Most of that company landed by the hamlet of Velp, too far off, and only one planeload, an officer and sixteen men, came down within sight of the steel. The other companies are coming over the meadows on the far bank.',
      mission: 'Take both ends of the bridge and keep them. It is the longest on the whole road, nine spans of steel, and if one of them goes into the river the tanks stop here.',
      intel: 'A light flak gun on a timber stand on either side of the road at the end by Grave, a third at the other end, machine guns with them, a guard at the pumping station and at the lock. The guns on the stands cannot be pointed down at a man who is close under them. The canal can be waded, and the ditches and the dykes lead up to the road.',
      history: 'The planeload did not wait for the others. They waded the canal, worked up the ditches and shot at the men who came running from the pumping station. Two rounds from a bazooka silenced the first stand, and its gun was turned on the far end of the bridge. Two lorries that came out of the town were stopped on the road. The charges had been laid and their wires were cut. In less than three hours the bridge was whole and in American hands; the town was found empty that night, except for people singing in the streets.',
    },
    hist122: {
      type: 'hasty', attacker: 1, clockMin: 50, date: '17 September 1944', key: 'The bridge, Nederasselt end',
      zones: {
        1: [r(-876, -330, -730, 60), r(850, 60, 1020, 330), r(850, -340, 1020, -110)].concat(platoon(-822, -130, 1.57), platoon(910, 200, -1.57, Math.PI), platoon(910, -225, -1.57, Math.PI)),      // one platoon in the polder, two in the meadows
        // every section of the guard has its place: a gun on each stand, the headquarters and most of the men at the end by Grave, one group at the pumping station, one at the lock, a handful in the town.
        // Who stood where nobody wrote down but for the stands and the pumping station: a GUESS
        // Fifty-three metres apart at least: the manual gives no section a place within thirteen units of another's, and a gun whose stand is nearer than that to the next one is set down in the field
        2: [post('2 cm Flak', -300, 21, -1.57), post('2 cm Flak', -338, -16, -1.2), post('2 cm Flak', 300, -21, 1.57),
          post('s.M.G.-Trupp', -350, 42, -1.57), post('s.M.G.-Trupp', 324, 26, 1.57), post('Kompanietrupp', -310, -62, -0.8),
          post('1. Gruppe', -348, 150, -1.57), post('2. Gruppe', -408, -34, -1.2), post('3. Gruppe', -316, -116, -0.5), post('1. Gruppe', 338, 78, 2.2), post('2. Gruppe', 106, -40, 0.4), post('3. Gruppe', 344, -52, 1.2),
          post('1. Gruppe', -396, 176, -1.9), post('2. Gruppe', -222, -1062, 3.14), post('3. Gruppe', -334, 96, -1.57), post('Zugtrupp', 276, 52, 1.57), post('Zugtrupp', -364, -66, -1.0), post('Zugtrupp', -270, -1036, 3.14),
          post('Panzerfaust-Trupp', -400, 20, -1.57), post('Panzerfaust-Trupp', 376, -6, 1.57)],
      },
      forces: { 1: { id: 'us_para_44', name: '2nd Battalion, 504th Parachute Infantry', att: { us_hmg: 1, us_81: 1, us_baz: 1 } }, 2: { id: 'ger_gren_44', name: 'Flak crews and the bridge guard', str: 0.4, q: 0, att: { ger_f20: 3 } } },
    },
    terrain: lay, objectives: FLAGS,
    win: { kind: 'seize', team: 1, flags: ['The bridge, Grave end', 'The bridge, Nederasselt end'], before: 50 * 60,
      win: 'Somebody is walking down the middle of the bridge from the other end, a long way off and in no hurry, with his rifle over his shoulder. It carries.',
      lose: 'Both guns are still firing along the steel, and it is getting late. Whoever is behind the exploder has had all afternoon to mend a wire.' },
    deploy: function (o) {
      var d = put_(o);
      // two companies' strength from the meadows of Overasselt, a platoon from the polder: BALANCE (a battalion jumped, one planeload began it)
      d(900, -200, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(930, -270, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(890, -300, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(970, -230, 1, ['usmortar', 'usmortar', 'ussmg', 'uspara', 'uspara']);
      d(890, 130, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(900, 210, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(930, 280, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(160, 480, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      d(-740, -40, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-770, -130, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-750, -230, 1, ['ussmg'].concat(P5, ['uspara', 'bazooka']));
      // three light guns on their stands, some sixty men: BALANCE (no source counts the guard)
      d(-300, 21, 2, ['flak38']); d(-338, -16, 2, ['flak38']); d(300, -21, 2, ['flak38']); d(-332, 40, 2, ['gerofficer', 'gersani', 'germp40'].concat(V5, ['mg34'])); d(-396, -34, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'mg42']); d(-314, -112, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks']);
      d(-356, 112, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'mg34']); d(106, -40, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks']); d(340, 48, 2, ['gerofficer', 'germp40'].concat(V5, ['mg42'])); d(344, -52, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'panzerfaust']); d(-222, -1062, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'mg34']);
    },
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: what the battalion lay awake for ------------------------------------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Grave 1944 — the road from Uden', seed: 18945, support122: undefined,
    brief: {
      op: 'MARKET GARDEN', date: '18 September 1944', hour: 6 * 60 + 40, clock: 45,
      place: 'Grave · the highway from the south and the end of the bridge',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'The bridge is whole and the town is free. A battalion of parachute infantry holds both of them, a road block on the highway and nothing that can stop a tank but bazookas. The column it is waiting for is thirty-five kilometres away, on the wrong side of a canal.',
      mission: 'Keep the enemy off both ends of the bridge until the morning is over. The town can be lost and taken again. The bridge cannot.',
      intel: 'Nobody can say what there is at Uden and at \u2019s-Hertogenbosch. If they come it will be along the highway and through the streets of the town, a battalion of whatever they have found, with a few assault guns.',
      history: 'They hardly came. In the night one tank drove up the highway from the direction of Uden. The men at the road block took it for the first of the British, went to meet it, and it opened fire and turned back. On the 19th, at twenty past eight in the morning, armoured cars of the Guards were at the bridge. This is the battle the battalion had dug in for.',
    },
    hist122: {
      type: 'assault', attacker: 2, clockMin: 45, date: '18 September 1944', key: 'The bridge, Grave end',
      zones: {
        1: [r(-352, -60, -252, 70, true), r(-410, 90, -320, 180, true), r(-560, -640, -440, -480, true), r(-440, -340, -300, -180, true), r(250, -70, 360, 80, true)],
        2: [r(-880, -1374, -690, -1230), r(-884, -960, -770, -700), r(-470, -1250, -290, -1120)].concat(zug(-770, -1302, 2.6), zug(-822, -830, 1.57), zug(-380, -1186, 2.6)),
      },
      forces: { 1: { id: 'us_para_44', name: '2nd Battalion, 504th Parachute Infantry', str: 0.8, att: { us_hmg: 1, us_81: 1, us_baz: 2 } }, 2: { id: 'ger_gren_44', name: 'Kampfgruppe from \u2019s-Hertogenbosch', str: 0.8, att: { ger_stugs: 0.67, ger_8cm: 1 } } },
    },
    terrain: lay, objectives: FLAGS,
    win: { kind: 'hold', team: 1, flags: ['The bridge, Grave end', 'The bridge, Nederasselt end'], until: 45 * 60,
      win: 'The road is quiet as far as the bend. Behind the stand somebody has made coffee on a German stove, and a boy from the town wants to know whether the tanks will come today.',
      lose: 'There are Germans at the foot of the first span, on their knees in the grass, looking for the ends of some wires.' },
    deploy: function (o) {
    // (round 122, 26 December) Weighed anew: 164 against 71 on the field. With more in the defence the attack never had a chance, computer against computer.
      var d = put_(o);
      d(-316, 40, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-330, -40, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-520, -540, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka', 'bazooka']));
      d(-330, -250, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-300, 100, 1, ['usmortar']); d(310, 30, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal']));
      // nobody of the kind was there: a battalion's leading company and two assault guns, BALANCE
      d(-770, -1310, 2, ['gerofficer', 'gersani', 'germp40'].concat(G6, ['mg42'])); d(-820, -1340, 2, ['stug']); d(-730, -1290, 2, ['stug']); d(-840, -1290, 2, ['germp40'].concat(G6, ['mg42', 'panzerfaust'])); d(-740, -1350, 2, ['germp40'].concat(G6, ['mg34'])); d(-790, -1370, 2, ['germp40'].concat(G6, ['mg34', 'panzerfaust'])); d(-830, -820, 2, ['gerofficer', 'germp40'].concat(G6, ['mg42'])); d(-810, -900, 2, ['germp40'].concat(G6, ['mg34', 'panzerfaust'])); d(-850, -870, 2, ['germp40'].concat(G6, ['mg34']));
      d(-420, -1190, 2, ['germp40'].concat(G6, ['mg42'])); d(-357, -1174, 2, ['germp40'].concat(G6, ['mg34'])); d(-400, -1230, 2, ['germortar', 'germortar']);
    },
  }));
})();
