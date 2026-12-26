/* ===========================================================================
 * VALKENSWAARD, SEPTEMBER 1944 (round 122), to scale: 368 cells of 6 m, turned
 * 37 degrees so that the old main road, dead straight here, runs up the grid
 * (up is north-north-east). At the bottom the stone bridge over the Dommel and
 * the watermill, then wet meadows between hedge banks, the crossroads at the
 * Wit Paard, open fields, and the village with its market. Streets, houses,
 * hedges, orchards, waters and heights are data built by
 * tools/citymap122/valkenswaard (valkenswaard122.data.js) from the 1:25,000
 * sheets of the war years, the sheet of 1955, the Dutch register of buildings
 * and the Dutch height model. This file is the battles and the look of the
 * country in September. What grew on which field is a guess. Sources:
 * .claude/wip122/valkenswaard_b/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 368, X0 = -1104, Y1 = 1994, KEY = 'valkenswaard';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var STREET = 1, SQUARE = 2, WATER = 4, RAIL = 5, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/valkenswaard/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, DITCH = 15, BANK = 17, BALLAST = 18, HEATH = 19, BOG = 20, MARSH = 21, SAND = 22, VERGE = 23;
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

  // ---- the ground: wet meadows by the river, hay and pasture between hedge banks, stubble and potatoes on the sand, orchards, gardens ------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 || s === 3 ? Y.tarmac : s === 2 ? Y.cobble : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
      else if (k === SQUARE) T.type[g] = n < 0.70 ? Y.cobble : Y.gravel;            // the market: setts, and trodden earth under the trees
      else if (k === WATER) T.type[g] = Y.ford;                                     // the Dommel is a man's waist deep here (a GUESS from its size): he wades it, and a tank that tries has soft banks before and behind it
      else if (k === RAIL) T.type[g] = Y.gravel;
      else if (k === PUBLIC) T.type[g] = Y.gravel;
      else if (k !== YARD) T.type[g] = u < 0.4 ? Y.gravel : Y.grass;                // under a house
      else if (v === DITCH) T.type[g] = n < 0.55 ? Y.roughgrass : Y.wetmeadow;
      else if (v === BOG) T.type[g] = n < 0.46 ? Y.bog : n < 0.80 ? Y.wetmeadow : Y.heath;      // too soft for a tank to be quick in; a man gets over it
      else if (v === MARSH) T.type[g] = n < 0.66 ? Y.marsh : Y.bog;
      else if (v === SAND) T.type[g] = n < 0.44 ? Y.sand : n < 0.80 ? Y.heath : Y.drygrass;
      else if (v === VERGE) T.type[g] = n < 0.60 ? Y.grass : Y.roughgrass;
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
      else if (v === BOG) t = n < 0.58 ? Y.bog : Y.heath; else if (v === MARSH) t = n < 0.70 ? Y.marsh : Y.bog; else if (v === SAND) t = n < 0.46 ? Y.sand : Y.heath; else if (v === VERGE) t = n < 0.62 ? Y.grass : Y.roughgrass;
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
  var SOWN = []; SOWN[STUBBLE] = ['stubble', 0.80]; SOWN[TURNIP] = ['beet', 0.42]; SOWN[POTATO] = ['potato', 0.86]; SOWN[BEET] = ['beet', 0.90]; SOWN[CLOVER] = ['clover', 0.72]; SOWN[MARSH] = ['reeds', 0.50]; SOWN[BOG] = ['rushes', 0.30]; SOWN[DITCH] = ['rushes', 0.45];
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

  // ---- trees where the sheets have them, hedge banks a cell at a time, orchards, hay in cocks, rifle pits ---------------------------------------
  /** Rifle pits, metres of the plan. That Walther's rear guard dug in here no source says (NOTES 2: the village was hardly held); these are where the battle's "what if" puts it: at the crossroads by the Wit Paard,
   *  along the hedges either side of the road, before the first houses and at the Kromstraat */
  var DUG = [[-34, 566], [-46, 580], [-20, 590], [26, 566], [40, 578], [58, 560], [86, 540], [120, 512], [-66, 556], [-90, 582], [18, 620], [-16, 640], [-26, 690], [22, 700], [-112, 640], [-128, 690], [170, 470], [196, 452], [236, 432], [270, 420],
    [-22, 830], [20, 842], [44, 876], [-40, 862], [-64, 872], [-100, 896], [88, 908], [130, 912], [-18, 960], [18, 976], [-150, 960], [-188, 1000], [-236, 980], [-250, 930], [-262, 880], [-240, 1040], [-196, 1060], [230, 930], [290, 976], [340, 900],
    [26, 1080], [-24, 1100], [22, 1190], [-24, 1210], [24, 1300], [-22, 1320], [-120, 1250], [-160, 1300], [140, 1150], [180, 1200], [250, 1190], [300, 1120], [360, 1060]];
  var MARKET = [[82, 1644], [98, 1633], [93, 1613], [86, 1592], [101, 1581], [72, 1572], [91, 1557], [64, 1735], [83, 1748], [101, 1764], [117, 1753], [139, 1753], [119, 1738], [158, 1767], [108, 1603], [118, 1571]];
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q;
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; };
    var broad = function (a, b) { var s_ = sort(a + off, b + off), v_ = V[b * N + a]; return s_ === 0 ? 'tree' : s_ === 1 && (v_ === HAY || v_ === PASTURE) ? 'tree' : 'oak'; };
    DUG.forEach(function (p) { put(Math.round(gx_(p[0])), Math.round(gz_(p[1])), 'foxhole'); });
    // the sheets' own trees: the rows along the road, the market's, the hedges' standards, single ones in the meadows. An orchard's come below, by the cell's own dice, so that they are fruit trees
    var T = C.D.trees; for (q = 0; q < T.length; q += 3) { x = Math.floor(T[q]); z = Math.floor(T[q + 1]); v = V[z * N + x]; var w = T[q + 2]; if (v === ORCHARD || w === 2) continue;
      put(x, z, w === 1 || w === 3 ? 'oak' : v === FARM && hsh(x, z, 17) < 0.35 ? 'tree' : broad(x, z)); }      // (the rows as oaks: the sheet has the rows, not the kind)
    // the market's trees, by the wartime sheet's dots (which kind it does not say); the builder keeps trees off a square, so they are planted here
    MARKET.forEach(function (p) { x = Math.floor(gx_(p[0])); z = Math.floor(gz_(p[1])); if (K[z * N + x] === SQUARE && !(S && S.mask[(z + off) * c.G + x + off]) && !flags.some(function (f) { return Math.abs(f[0] - x) < 2 && Math.abs(f[1] - z) < 2; })) c.put(x + off, z + off, 'oak'); });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) if (C.hedge[z * N + x]) put(x, z, 'hedge');
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); v = V[i]; n = clump(x, z, 7, 12);
      if (v === PINE) {                                                           // planted in rows, with a lane left open every sixth row: what one drives and fires along
        var edge = V[i - 1] !== PINE && K[i - 1] === YARD || V[i + 1] !== PINE && K[i + 1] === YARD || V[i - N] !== PINE && K[i - N] === YARD || V[i + N] !== PINE && K[i + N] === YARD;
        if (!edge && x % 6 === 2) { if (u > 0.985) put(x, z, 'scrub'); continue; }
        if (u < (edge ? 0.40 : 0.26 + 0.17 * n)) put(x, z, edge && u < 0.05 ? 'oak' : 'pine'); else if (edge && u > 0.84) put(x, z, u > 0.92 ? 'scrub' : 'bush'); else if (u > 0.993) put(x, z, u > 0.9965 ? 'log' : 'scrub');
      } else if (v === LEAF) { if (u < 0.22) put(x, z, broad(x, z)); else if (u < 0.30) put(x, z, 'bush'); }
      else if (v === HEATH || v === SAND) { if (u < 0.006 * n) put(x, z, 'scrub'); else if (u > 0.9992) put(x, z, 'pine'); }
      else if (v === BOG) { if (u < 0.030 * n) put(x, z, u < 0.010 * n ? 'bush' : 'scrub'); }
      else if (v === MARSH) { if (u < 0.012 * n) put(x, z, 'bush'); }                 // (its reeds are sown, `SOWN`)
      else if (v === SCRUB) { if (u < 0.05 + 0.08 * n) put(x, z, 'tree'); else if (u < 0.13 + 0.22 * n) put(x, z, u < 0.16 ? 'bush' : 'scrub'); }
      else if (v === ORCHARD) { if (z & 1) continue; if (sort(x + off, z + off) === 2) put(x, z, 'tree'); else if ((x & 1) === 0 && sort(x + 1 + off, z + off) !== 2 && u < 0.70) put(x, z, 'bush'); }
      else if (v === DITCH) { if (u < 0.20) put(x, z, u < 0.05 ? 'bush' : 'scrub'); }
      else if (v === HAY) { if ((x & 1) && z % 3 === ((x >> 1) & 1) && u < 0.34) put(x, z, 'hay'); else if (u < 0.0012) put(x, z, 'tree'); }
      else if (v === GARDEN) {
        if (beside(i, STREET)) { n = clump(x, z, 6, 33); if (n < 0.34 && u < 0.92) put(x, z, 'hedge'); else if (n > 0.72 && u < 0.92) put(x, z, 'fence'); }
        else if (u < 0.020) put(x, z, 'tree'); else if (u < 0.045) put(x, z, 'bush');
      } else if (v === BANK) { if (u < 0.006) put(x, z, 'bush'); }
      else if (v === FARM) { if (beside(i, STREET) || beside(i, 0)) continue; if (u < 0.020) put(x, z, 'haystack'); else if (u < 0.032) put(x, z, 'cart'); else if (u < 0.044) put(x, z, 'logstack'); else if (u < 0.056) put(x, z, 'crate'); else if (u < 0.080) put(x, z, 'bush'); }
      else if (v === PASTURE) { if (u < 0.0012) put(x, z, 'oak'); else if (u > 0.9988) put(x, z, 'bush'); }
      else if (v === STUBBLE) { if (u < 0.0011) put(x, z, 'haystack'); }
    }
    sow(c, C, off);
  }
  // ---- St Nicholas's church: its walls, roof and floor are the plan's; tower, transept, buttresses and tall windows are drawn over them (after VEGHEL's) ---------------------------
  /** MEASURED off the height model of today, for the church still stands (AHN surface less ground, two metres a value; NOTES 7): ridge of the nave 18 m, its eaves 8 to 10, the transept as high as the nave 29 m behind the tower, the
   *  tower's body 24 to 25 m, its spire 39 m in the highest value, a round stair turret of 20 m on its corner. By the register the church is of 1929 with the older tower kept (Jan Stuyt; the tower Carl Weber's). Windows, buttresses
   *  and the four small turrets round the spire: a GUESS at their shape. It is turned to the grid like every house here (20 degrees in truth) */
  var SLATE_ = [0.200, 0.215, 0.240], BRICK = [0.353, 0.157, 0.078], STONE = [0.52, 0.49, 0.44], GLASS = [0.060, 0.070, 0.085]; BRICK.laid = true;
  var NOW = null;                                                                 // the large building being laid
  /** a nave has one ridge along its length, each strip from its own eaves; the pipeline's hips and its four holes in a hundred are for the rest. The dice are thrown all the same, so the doors stay where they were */
  function roof(S, cells, on, f, style, gone, r_) {
    if (!NOW || NOW.plan !== 'nave') return CM_roof(S, cells, on, f, style, 0, r_);
    var M = window.Structures, i; for (i = 0; i < cells.length; i += 2) { r_(); var a = cells[i], b = cells[i + 1], k = b * GRID + a, p = 0, q = 0; while (on[k - p - 1]) p++; while (on[k + q + 1]) q++; S.setRoof(a, b, f - 1, M.M_TILE, p === q ? M.R_RIDGE_Z : p < q ? 4 : 2, Math.min(4, p, q)); }
  }
  var CM_roof = null;
  /** plain walls above the ground floor: the tall windows are drawn on them */
  function plain(S, p, off) {
    if (p.plan !== 'nave') return; var M = window.Structures, i, k, e, L;
    for (i = 0; i < p.runs.length; i += 3) for (k = 0; k < p.runs[i + 2]; k++) for (L = 1; L < p.f; L++) for (e = 0; e < 4; e++) { var x = p.runs[i + 1] + off + k, z = p.runs[i] + off, m = S.wallMat(x, z, L, e); if (m && S.wallKind(x, z, L, e) === M.K_WINDOW) S.setWall(x, z, L, e, m, M.K_SOLID); }
    // A building's walls and roof take their colours from its number (`houseLook`, `ROOF_LOOK` in assets/structures.js), and its own number made the church a whitewashed one. It is of brick (register, NOTES 7): it gets the next number that means brick
    // under slate (after VEGHEL's `number`). And no shutters on a church
    var at0 = (p.runs[0] + off) * GRID + p.runs[1] + off, b = S.bid[at0], c = b; if (!b) return;
    for (i = 0; i < 255; i++) { c = 1 + (b - 1 + i) % 255; if ((c * 2246822519 >>> 0) % 100 < 70 && ((c * 2654435761 >>> 7) % 6 === 1 || (c * 2654435761 >>> 7) % 6 === 4)) break; }
    for (i = 0; i < p.runs.length; i += 3) for (k = 0; k < p.runs[i + 2]; k++) { var j = (p.runs[i] + off) * GRID + p.runs[i + 1] + off + k; if (S.bid[j] === b) S.bid[j] = c; }
    if (CM.BARE) (CM.BARE[KEY] || (CM.BARE[KEY] = {}))[c] = 1;
  }
  function church(S, p, off, at, quad, tower) {
    var M = window.Structures, x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, i, k; for (i = 0; i < p.runs.length; i += 3) { z0 = Math.min(z0, p.runs[i]); z1 = Math.max(z1, p.runs[i] + 1); x0 = Math.min(x0, p.runs[i + 1]); x1 = Math.max(x1, p.runs[i + 1] + p.runs[i + 2]); }
    var y0 = S.floorY(x0 + off, z0 + off, 0), he = (S.floorY(x0 + off, z0 + off, p.f) - y0) * 4, W = M.WALL_TH * 0.5 / TILE + 0.008, xm = (x0 + x1) / 2, ridge = he + (x1 - x0) / 2 * M.MATS[M.M_TILE].rise * 4;
    var pt = function (gx, m, gz) { var q = at(gx, gz); return [q[0], y0 + m / 4, q[1]]; };
    /** four points [along, up] on a wall: 0 the west one, 1 the east one, 3 the south one, `o` cells out from it */
    var on = function (s, q, o, c) { var f = q.map(function (v) { return s === 0 ? pt(x0 - W - o, v[1], v[0]) : s === 1 ? pt(x1 + W + o, v[1], v[0]) : pt(v[0], v[1], z1 + W + o); }); if (s === 1) f = [f[1], f[0], f[3], f[2]]; quad(f[0], f[1], f[2], f[3], c); };
    var arch = function (s, u, a, m0, m1, m2, o, c) { var b = 0.7 * a, h = m1 + 0.6 * (m2 - m1); on(s, [[u - a, m0], [u + a, m0], [u + a, m1], [u - a, m1]], o, c); on(s, [[u - a, m1], [u + a, m1], [u + b, h], [u - b, h]], o, c); on(s, [[u - b, h], [u + b, h], [u, m2], [u, m2]], o, c); };
    var pane = function (s, u, a, m0, m1, m2) { arch(s, u, a + 0.05, m0 - 0.3, m1, m2 + 0.5, 0, STONE); arch(s, u, a, m0, m1, m2, 0.008, GLASS); on(s, [[u - 0.012, m0], [u + 0.012, m0], [u + 0.012, m1 + 0.7 * (m2 - m1)], [u - 0.012, m1 + 0.7 * (m2 - m1)]], 0.014, STONE); };
    var block = function (a, b, c, d, m, t, col) { var q = [[a, b], [a, d], [c, d], [c, b]], f = function (j, h) { return pt(q[j & 3][0], h, q[j & 3][1]); }; for (var j = 0; j < 4; j++) quad(f(j, m), f(j + 1, m), f(j + 1, t[(j + 1) & 3]), f(j, t[j]), col); quad(f(0, t[0]), f(1, t[1]), f(2, t[2]), f(3, t[3]), col); };
    // the crossing lies 32 m behind the front, measured
    var tz = z0 + 32 / 6, za = tz - 1.05, zb = tz + 1.05, r = 0.17 + W, lo = he - 2.6, hi = he - 1.2;
    for (k = z0 + 1; k < z1; k++) for (i = 0; i < 2; i++) { if (Math.abs(k + 0.5 - tz) > 1.1) pane(i, k + 0.5, 0.17, 2.8, he - 3.2, he - 1.3); if (Math.abs(k - tz) > 1.2) { var e_ = i ? x1 : x0; if (i) block(e_ + W, k - 0.075, e_ + r, k + 0.075, -0.3, [hi, hi, lo, lo], BRICK); else block(e_ - r, k - 0.075, e_ - W, k + 0.075, -0.3, [lo, lo, hi, hi], BRICK); } }
    for (k = x0 + 1; k < x1 - 1; k++) pane(3, k + 0.5, 0.17, 2.8, he - 3.2, he - 1.3);      // the choir's end
    // the transept: a cross roof, a gable at each end with one great window
    var e = he - 0.15, a_ = x0 - 0.06, b_ = x1 + 0.06; quad(pt(b_, e, za), pt(a_, e, za), pt(a_, ridge, tz), pt(b_, ridge, tz), SLATE_); quad(pt(a_, e, zb), pt(b_, e, zb), pt(b_, ridge, tz), pt(a_, ridge, tz), SLATE_);
    for (i = 0; i < 2; i++) { on(i, [[tz - 1, he - 0.4], [tz + 1, he - 0.4], [tz, ridge - 0.4], [tz, ridge - 0.4]], 0.006, BRICK); pane(i, tz, 0.34, 2.8, he - 0.4, he + 3.2); }
    // the tower: eight metres square, its face flush with the front wall, down to the ground; four small turrets round the foot of the spire, the stair turret on its eastern corner
    var w = at(xm, z0 - W + 4 / 6), o = [w[0], y0, w[1]], q, t; tower(o, 4, 5.66, -0.3, 5.66, 24.6, BRICK, Math.PI / 2); tower(o, 4, 5.95, 24.6, 5.95, 25.3, STONE, Math.PI / 2); tower(o, 8, 4.3, 25.3, 0.03, 40.5, SLATE_);
    for (k = 0; k < 4; k++) { t = Math.PI / 4 + k * Math.PI / 2; q = [o[0] + Math.cos(t) * 5.0 / 4, y0, o[2] - Math.sin(t) * 5.0 / 4]; tower(q, 6, 0.75, 25.3, 0.75, 27.0, BRICK); tower(q, 6, 0.85, 27.0, 0.02, 30.5, SLATE_); }
    q = [o[0] + 4.4 / 4, y0, o[2] + 3.4 / 4]; tower(q, 8, 1.7, -0.3, 1.7, 20.0, BRICK); tower(q, 8, 1.85, 20.0, 0.02, 23.4, SLATE_);
    var f_ = function (u, m, d) { return [o[0] + u / 4, y0 + m / 4, o[2] - (4 + d) / 4]; }; [[-1.9, -0.5], [0.5, 1.9]].forEach(function (b) { quad(f_(b[1], 17.5, 0.05), f_(b[0], 17.5, 0.05), f_(b[0], 22.6, 0.05), f_(b[1], 22.6, 0.05), GLASS); });      // the bells' openings, to the front
    quad(f_(1.5, 6, 0.05), f_(-1.5, 6, 0.05), f_(-1.5, 13, 0.05), f_(1.5, 13, 0.05), GLASS);
    // a door of the hall that comes out under the tower is seen in its face as well: nobody walks through brick
    for (k = x0; k < x1; k++) if (S.wallKind(k + off, z0 + off, 0, 0) === M.K_DOOR && Math.abs(k + 0.5 - xm) * 6 < 5) { t = (k + 0.5 - xm) * 6; quad(f_(t + 1.1, 0, 0.06), f_(t - 1.1, 0, 0.06), f_(t - 1.1, 3, 0.06), f_(t + 1.1, 3, 0.06), GLASS); }
  }
  /** once a load, when the far country is drawn (src_beyond.js): not a part of the fight, no dice of the battle */
  function crowns(S) {
    var L = S.lod122, C = CM.live && CM.live.C, off = CM.live && CM.live.off; if (!L || !L.rw || L.rw._crowned || !C || !window.THREE) return; var rw = L.rw; rw._crowned = true;
    var P = [], NN = [], Q = [], I = [], at = function (gx, gz) { return [cellCenter(0) + (gx + off - 0.5) * TILE, cellCenter(0) + (gz + off - 0.5) * TILE]; };
    var quad = function (A, B, D, E, c) { var e = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], g = [E[0] - B[0], E[1] - B[1], E[2] - B[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = (Math.hypot(n[0], n[1], n[2]) || 1) * (c.laid ? 1 : 1.43), k = P.length / 3;      // a short normal is the houses' material's word for a plain face: only the brick is laid in courses
      [A, B, D, E].forEach(function (p) { P.push(p[0], p[1], p[2]); NN.push(n[0] / l, n[1] / l, n[2] / l); Q.push(c[0], c[1], c[2]); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    /** `n` sides from radius r0 at y0 to r1 at y1, metres */
    var tower = function (o, n, r0, y0, r1, y1, c, t) { for (var k = 0; k < n; k++) { var a = (k + 0.5) / n * 6.2832 + (t || 0), b = (k + 1.5) / n * 6.2832 + (t || 0), p = function (r, y, w) { return [o[0] + Math.cos(w) * r / 4, o[1] + y / 4, o[2] - Math.sin(w) * r / 4]; }; quad(p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a), c); } };
    C.D.publics.forEach(function (p) { if (p.plan === 'nave' && S.mask[(p.runs[0] + off) * GRID + p.runs[1] + off]) church(S, p, off, at, quad, tower); });
    if (!P.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeBoundingSphere();
    var M = new THREE.Mesh(g, S.mat); M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); rw.add(M);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); g.dispose(); }; rw.geometry.addEventListener('dispose', gone);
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
  /** THE TWO BRIDGES lie along the grid and are the game's own (assets/bridges120.js): masonry for the road, as its name says ("Steenen brug"), timber at the mill, a GUESS. Laid with the ground: a deck is a rule of the fight */
  function decks(c, C, off) {
    var B = window.Bridges120, g = window.game, on = B && g && B.on && B.on(g) && B.register && B._ensure;
    C.D.decks.forEach(function (d) {
      // the mill's lane crosses the millpond and the race: each water its own deck
      var rows = {}, Z = []; d.c.forEach(function (i) { var z = (i / N) | 0; if (!rows[z]) { rows[z] = []; Z.push(z); } rows[z].push(i % N); }); Z.sort(function (a, b) { return a - b; });
      for (var i = 0; i < Z.length;) { var j = i; while (j + 1 < Z.length && Z[j + 1] === Z[j] + 1) j++; var x0 = 1e9, x1 = -1, z, x; for (z = Z[i]; z <= Z[j]; z++) rows[z].forEach(function (v) { x0 = Math.min(x0, v); x1 = Math.max(x1, v); });
        for (z = Z[i]; z <= Z[j]; z++) for (x = x0; x <= x1; x++) { var q = (z + off) * c.G + x + off; c.T.h[q] = d.h; c.T.type[q] = d.kind === 'arch' ? TYPE.tarmac : TYPE.dirttrack; }
        if (!on) { i = j + 1; continue; }
        B._ensure(g); B.register(g, { kind: d.kind, ax: 'z', s0: Z[i] + off, s1: Z[j] + off, c0: x0 + off, c1: x1 + off, lo: x0 + off, hi: x1 + off, site: false }); i = j + 1; }
    });
  }
  function lay(c) {
    var C = open(); if (!C) { console.warn('Valkenswaard: no data (assets/maps/valkenswaard122.data.js, built by tools/citymap122/valkenswaard)'); return; }
    C.main = C.main0 || (C.main0 = C.main); C.D.landmarks = [];
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, publicOne: CM.publicOne, _roof: CM._roof }; HOUSE = CM.house; CM_roof = CM._roof; CM._roof = roof; CM.publicOne = function (S, p, off, r_) { NOW = p; try { was.publicOne.call(CM, S, p, off, r_); } finally { NOW = null; } plain(S, p, off); }; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_);
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources and where they differ: .claude/wip122/valkenswaard_b/NOTES.md, 2 (a Dutch local history of the Irish Guards' advance, the Tank Museum's account of the two days, others). Facts only.
  // THE VILLAGE WAS HARDLY DEFENDED. Both battles are a "what if", and their texts say so. Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  // the British: where the Irish Guards stopped to sort themselves out, on both sides of the bridge; far enough back that nobody at the crossroads sees them (300 m)
  var NORTHBANK = r(-100, 104, 70, 184), BRIDGE = r(-24, 8, 110, 104), SOUTHBANK = r(-60, -206, 56, -52);
  // what Walther left behind, where this battle puts it (ours, no source): posts at the two crossroads, the lane on the left, the first houses, the market, the station
  var WITPAARD = r(-100, 510, 120, 664, true), HOEVEN = r(230, 400, 372, 520, true), KROM = r(-300, 990, -130, 1180, true), HOUSES = r(-120, 1250, 150, 1440, true), MARKT = r(-60, 1520, 200, 1810, true), STATION = r(672, 1570, 850, 1750, true), CHURCH = r(-150, 1440, 300, 1520);
  WITPAARD.part = 'outpost'; HOEVEN.part = 'outpost';
  var T6 = ['ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle'], S6 = ['gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss'], F6 = ['gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj'];
  /** WHO FIGHTS, unless the player or the campaign brings his own. The sides stand where the mission puts them; these are their numbers (BALANCE): 141 against 93, twelve tanks against three */
  function evening(o) {
    var d = put_(o), k;
    for (k = 0; k < 3; k++) d(0, 170 - k * 110, 1, ['uksherman', 'uksherman', 'uksherman', 'firefly']);
    d(-40, 150, 1, ['ukofficer', 'ukramc', 'uksten'].concat(T6, ['ukbren'])); d(40, 150, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(-40, 100, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(40, 100, 1, ['uksten'].concat(T6, ['ukbren'])); d(-20, 60, 1, ['uksten'].concat(T6, ['ukbren'])); d(40, 60, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat']));
    d(-86, 170, 1, ['ukofficer', 'ukramc', 'uksten'].concat(T6, ['ukbren'])); d(-86, 140, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(-86, 114, 1, ['uksten'].concat(T6, ['ukbren'])); d(-30, -90, 1, ['uksten'].concat(T6, ['ukbren'])); d(30, -90, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(-30, -150, 1, ['uksten'].concat(T6, ['ukbren'])); d(30, -150, 1, ['uksten'].concat(T6, ['ukbren'])); d(30, -190, 1, ['ukofficer', 'uksten'].concat(T6, ['ukbren', 'ukpiat']));
    d(-30, -190, 1, ['ukmortar3', 'ukmortar3']); d(0, 30, 1, ['ukvickers', 'ukvickers']);
    // the men Heinke and Kerutt still had; the rest of Roestel's assault guns, which went back to the village; two of the three light flak guns that got away
    d(-40, 570, 2, ['gerofficer', 'germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(40, 590, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(300, 450, 2, ['germp40'].concat(F6, ['mg42'])); d(-210, 1080, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust']));
    d(-50, 1340, 2, ['gerofficer', 'gersani', 'germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(60, 1350, 2, ['germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(20, 1620, 2, ['germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(120, 1700, 2, ['germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(760, 1660, 2, ['germp40'].concat(S6, ['mg42']));
    d(-20, 1300, 2, ['schreck']); d(30, 1290, 2, ['schreck']); d(8, 1400, 2, ['jagdpz4', 'jagdpz4', 'jagdpz4']); d(-60, 1390, 2, ['flak38']); d(80, 1540, 2, ['flak38']); d(150, 1500, 2, ['germortar', 'germortar']);
  }
  /** the next day: a battalion of infantry in the village, its anti-tank guns at the ends of the streets, against what stood on the Leende road (numbers BALANCE: 96 against 118 and three assault guns) */
  function morning(o) {
    var d = put_(o);
    d(20, 1640, 1, ['ukofficer', 'ukramc', 'uksten'].concat(T6, ['ukbren'])); d(120, 1700, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(150, 1600, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(60, 1770, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat']));
    d(420, 1620, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(460, 1650, 1, ['uksten'].concat(T6, ['ukbren'])); d(400, 1700, 1, ['ukofficer', 'uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(460, 1740, 1, ['uksten'].concat(T6, ['ukbren'])); d(0, 1380, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(-60, 1350, 1, ['uksten'].concat(T6, ['ukbren']));
    d(170, 1790, 1, ['qf6pdr']); d(200, 1650, 1, ['qf6pdr']); d(60, 1500, 1, ['ukmortar3', 'ukmortar3']); d(100, 1600, 1, ['ukvickers']);
    d(1000, 1640, 2, ['gerofficer', 'gersani', 'germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(1000, 1600, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(1040, 1680, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(1040, 1560, 2, ['germp40'].concat(F6, ['mg42'])); d(960, 1540, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust']));
    d(860, 1930, 2, ['gerofficer', 'gersani', 'germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(800, 1960, 2, ['germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(900, 1960, 2, ['germp40'].concat(S6, ['mg42', 'panzerfaust'])); d(780, 1930, 2, ['germp40'].concat(S6, ['mg42'])); d(940, 1930, 2, ['germp40'].concat(S6, ['mg42', 'panzerfaust']));
    d(1060, 1640, 2, ['jagdpz4', 'jagdpz4', 'jagdpz4']); d(980, 1660, 2, ['schreck']); d(860, 1960, 2, ['schreck']); d(1070, 1600, 2, ['germortar', 'germortar']);
  }
  var base = {
    name: 'Valkenswaard 1944 — to scale', era: 'Market Garden', seed: 17918, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.30, damp122: true, ready: false,
    serves122: ['market122:valkenswaard'], wrecks122: [],
    credits: 'Laid on the 1:25,000 sheets of the war years and of 1955 (Kadaster, Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the fighting: a Dutch local history of the road, the Tank Museum',
    support122: { 1: { fs_arty105: 2, fs_mortar81: 1, fs_airstrike: 1 }, 2: { fs_mortar8cm: 1 } },      // BALANCE; the village was shelled that day (NOTES 2)
    brief: {
      op: 'MARKET GARDEN', date: '17 September 1944', hour: 18 * 60 + 30, clock: 50,
      place: 'Valkenswaard · from the stone bridge over the Dommel to the market',
      weather: 'clear', player: 1, attacker: 1,
      situation: 'The woods are behind us, and nine of our tanks with them. The stone bridge is whole and the Dommel runs under it as if nothing had happened. From here the road goes dead straight to the first houses, fourteen hundred metres of it, and over the roofs at the end there is smoke.',
      mission: 'Into the village before the light goes. The crossroads at the Wit Paard and the farms to the right of it come first, then the first houses, then the market. The market and three more of the seven places win the evening; the bridge is ours already and counts. By the river a tank sinks into the meadows. Farther up, between the hedges, the ground carries it.',
      intel: 'What got away from the road this afternoon: a few assault guns, light flak, parachutists and SS grenadiers who have not slept. Their headquarters was in the village until six o’clock.',
      history: 'There was hardly a fight for it. The Irish Guards reached the market between half past seven and half past eight, past burning cigar factories, and the five men on the road whom they fired at were the village fire brigade. Some thirty prisoners were put in the bandstand. This battle asks what the evening would have cost if the men who were left behind had stood.',
    },
    hist122: {
      type: 'assault', attacker: 1, clockMin: 50, date: '17 September 1944', key: 'The market',
      held122: { 1: ['The bridge over the Dommel'] },                            // in hand since half past six
      zones: { 1: [NORTHBANK, BRIDGE, SOUTHBANK], 2: [WITPAARD, HOEVEN, KROM, HOUSES, MARKT, STATION, CHURCH] },
      forces: {
        1: { id: 'uk_sherman_44', name: '2nd and 3rd Irish Guards', str: 0.75, att: { uk_plt: 3, uk_3in: 1 } },
        2: { id: 'ger_gren_44', name: 'Kampfgruppe Walther', str: 0.8, att: { ger_schreck: 2, ger_jgpz4s: 1, ger_f20: 2, ger_8cm: 1 } },
      },
    },
    terrain: lay,
    objectives: FLAGS,
    win: { kind: 'seize', team: 1, flags: ['The Wit Paard', 'The end of the straight', 'The market'], before: 50 * 60,
      win: 'The first tank stops under the trees on the market, and for a moment nobody comes. Then a door opens, and then all of them.',
      lose: 'It is dark. The column stands on the straight road with its lamps out, and Eindhoven is ten kilometres farther on.' },
    deploy: evening,
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: the next day, from the other side of the village ----------------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Valkenswaard 1944 — the Leende road', seed: 18911, serves122: null, support122: { 1: { fs_arty105: 2 }, 2: { fs_mortar8cm: 2 } },
    brief: {
      op: 'MARKET GARDEN', date: '18 September 1944', hour: 11 * 60, clock: 35,
      place: 'Valkenswaard · the station, the roads from Leende and the market',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'The Guards have gone on to the north, and the village belongs to a battalion of infantry that came in after them. Everything the corridor lives on goes over this market, lorry behind lorry. And on the roads from Leende somebody has started his engines.',
      mission: 'Hold the market, and as much of the village as you can. They will come past the station and down the lanes from the north-east, assault guns in front. An assault gun between houses sees little and turns slowly: let it come close, shoot its infantry away from it, and use the PIATs from the side.',
      intel: 'Three assault guns and what is left of two battalions, a few kilometres out toward Leende. They have stopped our armoured cars there today.',
      history: 'They did not come. The assault guns stood at Valkhorst, on the road to Leende, held up the Household Cavalry on its way to Geldrop and stayed there, while infantry of the 50th Division took over the village. This is the battle that was not fought: what if they had turned round and gone for the road?',
    },
    hist122: {
      type: 'counter', attacker: 2, clockMin: 35, date: '18 September 1944', key: 'The market',
      zones: { 2: [r(880, 1500, 1098, 1740), r(740, 1850, 1010, 1988)], 1: [MARKT, r(330, 1590, 490, 1760, true), HOUSES] },      // the station lies between the lines
      forces: {
        1: { id: 'uk_rifle_44', name: '50th (Northumbrian) Infantry Division', str: 0.8, att: { uk_6pdr: 2, uk_3in: 1 } },
        2: { id: 'ger_fj_44', name: 'Kampfgruppe Walther', att: { ger_jgpz4s: 1, ger_schreck: 2, ger_8cm: 1 } },
      },
    },
    terrain: lay, deploy: morning,
    win: { kind: 'hold', team: 1, flags: ['The market'], until: 35 * 60,
      win: 'The lorries have not stopped once. Somebody has counted them, and by evening nobody believes the number.',
      lose: 'There are assault guns under the trees on the market, and everybody between here and Arnhem has lost the road behind him.' },
  }));
})();
