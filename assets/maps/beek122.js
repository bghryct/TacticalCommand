/* ===========================================================================
 * BEEK, 18-22 SEPTEMBER 1944 (round 122), to scale: 400 cells of 6 m, turned
 * 29 degrees so that the road from Nijmegen to Kleve and half of all old walls
 * lie on the grid (right is east-south-east, toward Wyler and Kleve). The
 * village under the slope, the polder with its ditches and the old arm of the
 * Rhine in front of it, Berg en Dal with its hotels on the crest, the frontier
 * with the row of Smorenhoek, and the Duivelsberg, height 75.9 on the sheet,
 * which the paratroopers called Devil's Hill. Lanes, waters, woods, houses and
 * heights are data built by tools/citymap122/beek (beek122.data.js) from the
 * 1:25,000 sheets of 1940, for the woods over the frontier the sheet of 1957,
 * the Dutch height model and the register of houses. This file is the battles
 * and the look of the place in the last week of September. What grew on which
 * field is a guess. Sources and the research: .claude/wip122/beek/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 400, X0 = -1200, Y1 = 1200, KEY = 'beek';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var BLOCK = 0, STREET = 1, WATER = 4, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/beek/survey.py
  var GARDEN = 0, PINE = 1, PASTURE = 2, HAY = 3, STUBBLE = 4, TURNIP = 5, PLOUGHED = 6, POTATO = 7, BEET = 8, CLOVER = 9, ORCHARD = 10, SCRUB = 11, LEAF = 12, FARM = 13, CHURCHYARD = 14, DITCH = 15, BANK = 17, POND = 18;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** the plan with what the pipeline's own reader does not know: heights in sixteen bits, the cover of every cell, what each road is made of */
  function open() {
    var C = CM.open(KEY); if (!C || C.h16) return C;
    var un = function (s) { var a = atob(s), o = new Uint8Array(N * N), k = 0; for (var i = 0; i < a.length; i += 2) { o.fill(a.charCodeAt(i), k, k + a.charCodeAt(i + 1)); k += a.charCodeAt(i + 1); } return o; }, hi = un(C.D.h), lo = atob(C.D.h2);
    for (var i = 0; i < N * N; i++) C.h[i] = ((hi[i] << 8) | lo.charCodeAt(i)) / 1000 - 20;
    C.cov = un(C.D.cov); C.rs = un(C.D.rs); C.h16 = true; return C;
  }
  /** Every house's plot (OOSTERBEEK's): the open ground nearer to it than to its neighbours, out to six cells, with the streets and the water between. `plot` the house's number + 1, `far` how many cells from its
   *  wall, `path` the way from the front door to the road. Worked out once. */
  function plots(C) {
    if (C.plot) return C; var K = C.kind, P = C.plot = new Uint16Array(N * N), D = C.far = new Uint8Array(N * N), W = C.path = new Uint8Array(N * N), q = [], d4 = [1, -1, N, -N], n = 0, i, j, k, e;
    C.houses.forEach(function (h) { n++; for (var b = 0; b < h.d; b++) for (var a = 0; a < h.w; a++) { i = (h.z + b) * N + h.x + a; P[i] = n; q.push(i); } });
    C.D.publics.forEach(function (p) { n++; for (var r = 0; r < p.runs.length; r += 3) for (var a = 0; a < p.runs[r + 2]; a++) { i = p.runs[r] * N + p.runs[r + 1] + a; P[i] = n; q.push(i); } });
    for (k = 0; k < q.length; k++) { i = q[k]; if (D[i] >= 6) continue; for (e = 0; e < 4; e++) { j = i + d4[e]; if (j < 0 || j >= N * N || P[j] || K[j] !== YARD || C.cov[j] === LEAF || C.cov[j] === PINE) continue; P[j] = P[i]; D[j] = D[i] + 1; q.push(j); } }
    C.houses.forEach(function (h) {
      var x = h.e === 1 ? h.x + h.w : h.e === 3 ? h.x - 1 : h.x + (h.w >> 1), z = h.e === 0 ? h.z - 1 : h.e === 2 ? h.z + h.d : h.z + (h.d >> 1), dx = h.e === 1 ? 1 : h.e === 3 ? -1 : 0, dz = h.e === 0 ? -1 : h.e === 2 ? 1 : 0, L = [];
      for (var s = 0; s < 8 && x > 0 && z > 0 && x < N - 1 && z < N - 1 && K[z * N + x] === YARD; s++) { L.push(z * N + x); x += dx; z += dz; }
      if (K[z * N + x] === STREET) L.forEach(function (i) { W[i] = 1; });
    });
    return C;
  }
  /** what the cell's own dice make of a 'tree' (`Obstacles.add` throws the same): 0 a broad one, 1 a poplar, 2 an apple, 3 a birch or a poplar */
  function sort(x, z) { if (typeof mulberry32 !== 'function') return 0; var q = mulberry32(x * 977 + z * 31 + 7); if (q() < 0.22) return 3; var v = Math.floor(q() * 12); return v < 8 ? 0 : v < 10 ? 1 : 2; }

  // ---- the ground: water meadows and pasture, the arable of Smorenhoek, beech and fir on the slope, gardens -----------------------------------------
  function ground(c, C, off) {
    CM.surface(); plots(C); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, P = C.plot, x, z, i, g, n, u, o;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 ? Y.tarmac : s === 2 ? Y.cobble : s === 3 ? (u < 0.85 ? Y.gravel : Y.dirttrack) : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
      else if (k === WATER) T.type[g] = Y.water;
      else if (k === PUBLIC) T.type[g] = Y.gravel;
      else if (k !== YARD) T.type[g] = u < 0.4 ? Y.gravel : Y.grass;                // under a house
      else if (v === STUBBLE) T.type[g] = Y.drygrass;
      else if (v === TURNIP) T.type[g] = n < 0.8 ? Y.drygrass : Y.ploughed;
      else if (v === PLOUGHED || v === POTATO || v === BEET) T.type[g] = Y.ploughed;
      else if (v === CLOVER) T.type[g] = Y.pasture;
      else if (v === LEAF) T.type[g] = K[i - 1] === STREET || K[i + 1] === STREET || K[i - N] === STREET || K[i + N] === STREET ? (u < 0.55 ? Y.roughgrass : Y.grass) : n < 0.62 ? Y.forest : n < 0.90 ? Y.pinefloor : Y.roughgrass;      // leaf litter, and a grass verge
      else if (v === PINE) T.type[g] = n < 0.88 ? Y.pinefloor : Y.forest;
      else if (v === PASTURE) T.type[g] = n < 0.66 ? Y.pasture : n < 0.86 ? Y.grass : Y.roughgrass;
      else if (v === HAY) T.type[g] = n < 0.46 ? Y.grass : n < 0.72 ? Y.pasture : n < 0.90 ? Y.roughgrass : Y.wetmeadow;
      else if (v === ORCHARD) T.type[g] = n < 0.7 ? Y.grass : Y.pasture;
      else if (v === SCRUB) T.type[g] = n < 0.40 ? Y.wetmeadow : n < 0.72 ? Y.roughgrass : Y.grass;
      else if (v === CHURCHYARD) T.type[g] = u < 0.2 ? Y.gravel : Y.grass;
      else if (v === DITCH || v === POND) T.type[g] = Y.marsh;
      else if (v === BANK) T.type[g] = n < 0.62 ? Y.grass : Y.roughgrass;
      else {                                                                        // a garden or a yard: the way to the door, a kitchen bed at the back, lawn, an unmown corner
        o = P[i]; n = clump(x, z, 3, 4);
        T.type[g] = C.path[i] && hsh(o, 1, 71) < 0.6 ? Y.gravel : o && C.far[i] >= 2 && C.far[i] <= 4 && hsh(o, (x >> 1) + (z >> 1) * 7, 72) < 0.22 ? Y.ploughed : n < 0.70 ? Y.grass : n < 0.92 ? Y.pasture : Y.roughgrass;
      }
    }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }
  /** THE LOOK OF A CROP IS DRAWN, NOT WALKED ON (`Terrain._drawOv120`): a stubble field stays the dry grass it is for speed and cover, and is painted as pale straw. One field one look: `lots` numbers the pieces of
   *  one crop that hang together (Groesbeek's and Veghel's). Few surfaces in large patches: every one that touches a pixel costs */
  function lots(C) {
    var V = C.cov, K = C.kind, L = new Uint16Array(N * N), q = [], n = 0; for (var s = 0; s < N * N; s++) { if (L[s] || K[s] !== YARD || V[s] < STUBBLE || V[s] > CLOVER) continue; L[s] = ++n; q.push(s);
      while (q.length) { var i = q.pop(), x = i % N, z = (i / N) | 0; for (var e = 0; e < 4; e++) { var a = x + (e === 0 ? 1 : e === 1 ? -1 : 0), b = z + (e === 2 ? 1 : e === 3 ? -1 : 0), j = b * N + a; if (a < 0 || b < 0 || a >= N || b >= N || L[j] || K[j] !== YARD || V[j] !== V[s]) continue; L[j] = n; q.push(j); } } }
    return L;
  }
  /** the outermost corners of a water beside a grown bank: drawn as mud they stood above the water line as teeth of six metres */
  function bank(K, x, z) { for (var b = -1; b < 2; b++) for (var a = -1; a < 2; a++) { var X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < N && Z < N && K[Z * N + X] === YARD) return true; } return false; }
  function paint(c, C, off) {
    var T = c.T, V = C.cov, K_ = C.kind, Y = TYPE, L = lots(C), I = [], W = [], O = []; if (!T || !T.mesh) return;
    for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) { var i = z * N + x, l = L[i], v = V[i]; if (K_[i] === WATER && bank(K_, x, z)) { I.push((z + off) * c.G + x + off); W.push(Y.water); O.push(clump(x, z, 13, 41) < 0.62 ? Y.grass : Y.roughgrass); } if (K_[i] !== YARD) continue; var n = clump(x, z, 13, 41), h = hsh(l, 3, 77), g = (z + off) * c.G + x + off, t;
      if (v === STUBBLE) t = h < 0.62 ? (n < 0.76 ? Y.sand : Y.dirttrack) : h < 0.88 ? (n < 0.50 ? Y.dirttrack : Y.sand) : (n < 0.52 ? Y.sand : Y.drygrass);       // clean straw; trodden, the weeds coming; an older one going green
      else if (v === TURNIP) t = n < 0.72 ? Y.pasture : Y.roughgrass; else if (v === POTATO) t = n < 0.58 ? Y.heath : Y.ploughed; else if (v === BEET) t = n < 0.70 ? Y.roughgrass : Y.pasture; else if (v === CLOVER) t = n < 0.62 ? Y.grass : Y.pasture;
      else if (v === PASTURE) t = n < 0.68 ? Y.pasture : Y.roughgrass; else if (v === HAY) t = n < 0.46 ? Y.grass : n < 0.74 ? Y.pasture : Y.roughgrass; else if (v === ORCHARD) t = Y.pasture; else if (v === PINE) t = Y.pinefloor; else if (v === LEAF) t = n < 0.64 ? Y.forest : Y.pinefloor; else if (v === BANK) t = n < 0.62 ? Y.grass : Y.roughgrass; else if (v === DITCH) t = n < 0.5 ? Y.pasture : Y.roughgrass; else continue;
      if (t === T.type[g]) continue; I.push(g); W.push(T.type[g]); O.push(t); }
    if (window.Lanes122 && C.D.lanes) {                                           // a lane's cells are drawn as the ground beside them: the lane itself is drawn along its line (lanes122.js)
      var as = new Uint8Array(N * N), K = C.kind, k; for (k = 0; k < N * N; k++) as[k] = T.type[(((k / N) | 0) + off) * c.G + k % N + off]; for (k = 0; k < I.length; k++) as[((I[k] / c.G | 0) - off) * N + I[k] % c.G - off] = O[k];
      for (z = 0; z < N; z++) for (x = 0; x < N; x++) { i = z * N + x; if (K[i] !== STREET) continue; var votes = {}, best = -1; g = (z + off) * c.G + x + off;
        for (var r = 1; r < 4 && best < 0; r++) for (var b = -r; b <= r; b++) for (var a = -r; a <= r; a++) { var X = x + a, Z = z + b, j = Z * N + X; if (X < 0 || Z < 0 || X >= N || Z >= N || K[j] === STREET) continue; var y = as[j]; if (y === Y.mud || y === Y.rubble || y === Y.water || y === Y.gravel || y === Y.ash || y === Y.marsh) continue; votes[y] = (votes[y] || 0) + 1; if (best < 0 || votes[y] > votes[best]) best = y; }
        if (best < 0) best = Y.grass; if (best !== T.type[g]) { I.push(g); W.push(T.type[g]); O.push(+best); } }
    }
    T._drawOv120 = { idx: Int32Array.from(I), was: Uint8Array.from(W), to: Uint8Array.from(O) };
  }
  /** what is sown: [kind of plant, how thick 0..1] for a crop, by the field's own cell */
  var SOWN = []; SOWN[STUBBLE] = ['stubble', 0.80]; SOWN[TURNIP] = ['beet', 0.42]; SOWN[POTATO] = ['potato', 0.86]; SOWN[BEET] = ['beet', 0.90]; SOWN[CLOVER] = ['clover', 0.72]; SOWN[DITCH] = ['reeds', 0.34]; SOWN[POND] = ['reeds', 0.70];
  function sow(c, C, off) {
    var f = window.game && window.game.foliage, F = window.Foliage, V = C.cov, K = C.kind; if (!f || !F || !f.kind || !f.dens) return;
    var id = SOWN.map(function (s) { var d = s && F.byId(s[0]); return d ? d.index + 1 : 0; });
    for (var z = 1; z < N - 1; z++) for (var x = 1; x < N - 1; x++) {
      var i = z * N + x, s = SOWN[V[i]], g = (z + off) * c.G + x + off; if (!s || K[i] !== YARD || !id[V[i]] || f.kind[g]) continue;
      var d = s[1] * (0.82 + 0.30 * clump(x, z, 9, 21)) * (K[i - 1] === STREET || K[i + 1] === STREET || K[i - N] === STREET || K[i + N] === STREET ? 0.45 : 1);
      f.kind[g] = id[V[i]]; f.dens[g] = Math.max(1, Math.min(255, Math.round(255 * d)));
    }
  }

  // ---- a house of Beek: brick or white plaster, one storey and an attic or two, under a tiled roof with its gable or its eaves to the street; a front room and a back room on every floor ------------------------
  // The village's own kind by the register's years (1861 to 1939) and one postcard (Hotel Spijker, before 1915: white, shutters, a hipped roof of tiles). Which house had which is a GUESS
  var HOUSE = null;                                                               // the pipeline's own, for a burnt one
  function look(h, x, z) { var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.60 ? 4 : u < 0.84 ? 6 : 7) : (u < 0.48 ? 1 : u < 0.68 ? 3 : u < 0.86 ? 2 : 4); return a + 9 * (2 + ((v * 97) | 0) % 24); }
  function house(S, h, off, r_) {
    if (h.st) return HOUSE(S, h, off, r_);
    var M = window.Structures, x = h.x + off, z = h.z + off, sq = h.w === h.d, villa = h.q === 1;
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, roofMat: hsh(x, z, 35) < 0.55 && M.M_PANTILE ? M.M_PANTILE : M.M_TILE, floors: h.f, seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0,
      roof: sq && hsh(x, z, 34) < (villa ? 0.62 : 0.30) ? 'hip' : 'gable', ridge: sq ? (((h.e & 1) === 0) !== !!h.g ? 'x' : 'z') : h.w > h.d ? 'x' : 'z', doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
    rooms(S, h, x, z); yard(S, h, x, z);
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
  }
  /** THE DOOR TO THE YARD: the builder leaves it out of its smallest houses (two cells by two), and a house with one door is a trap for whoever holds it. It goes into the back wall, or a side one where the back is built up */
  function yard(S, h, x, z) {
    var M = window.Structures, C = open(), K = C && C.kind, D = [[0, -1], [1, 0], [0, 1], [-1, 0]], cells = function (e) { var q = [], c; if (e & 1) for (c = 0; c < h.d; c++) q.push([e === 1 ? h.w - 1 : 0, c]); else for (c = 0; c < h.w; c++) q.push([c, e === 2 ? h.d - 1 : 0]); return q; }, e, q, i, t;
    if (!K) return; for (e = 0; e < 4; e++) if (e !== h.e && cells(e).some(function (c) { return S.wallMat(x + c[0], z + c[1], 0, e) && S.wallKind(x + c[0], z + c[1], 0, e) === M.K_DOOR; })) return;
    for (t = 0; t < 3; t++) { e = (h.e + [2, 1, 3][t]) & 3; q = cells(e).filter(function (c) { i = (h.z + c[1] + D[e][1]) * N + h.x + c[0] + D[e][0]; return (K[i] === YARD || K[i] === STREET) && !S.featAt(x + c[0], z + c[1], 0); }); if (q.length) { q = q[(hsh(x, z, 39) * q.length) | 0]; S.setWall(x + q[0], z + q[1], 0, e, M.M_BRICK, M.K_DOOR); return; } }
  }
  /** FRONT ROOM AND BACK ROOM (ARNHEM's): the wall that carries the floors, with a doorway in it, so that a man driven from the street windows has somewhere to go and a grenade somewhere to burst. The flight, its foot
   *  and its landing stay open on every storey. One house in ten is a shop: one room from the street to the yard */
  function rooms(S, h, x, z) {
    var M = window.Structures, up = h.e === 1 || h.e === 3, n = up ? h.d : h.w, deep = up ? h.w : h.d, k = h.e === 0 || h.e === 3 ? 0 : deep - 2, e = up ? 1 : 2, L, c, a, b, free, door;
    if (hsh(x, z, 36) > 0.90) return;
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

  // ---- woods, gardens, orchards, hedges, slit trenches ---------------------------------------------------------------------------------------------
  /** what was dug, metres of the plan: at the road block, on the slope over the church, round the hairpin, before the hotel, on Devil's Hill */
  var DUG = [[72, 36], [92, 40], [118, 84], [-20, 30], [-250, 300], [-236, 316], [-560, -210], [-540, -236], [-676, -286], [-640, -330], [-470, -620], [-440, -690], [-420, -720], [-300, -860], [-240, -866], [-320, -880], [-190, -120], [-170, -96], [905, -140], [920, -112], [940, -98], [968, -100], [990, -124], [996, -152], [960, -172]];
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q, FAR = C.far, P = plots(C).plot; FAR = C.far;
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    // garden lines are gathered first and laid when all are known (OOSTERBEEK's): a fence or a wall is drawn along the grid, so it stands only where it runs three cells in a row; elsewhere the same line is a hedge
    var LN = new Uint8Array(N * N), KIND = [0, 'hedge', 'fence', 'lowwall'], line = function (a, b, t) { if (may(a, b)) LN[b * N + a] = KIND.indexOf(t); };
    var lines = function () { var q, seen = new Uint8Array(N * N), run = function (p, d, t) { var k = 1, a; for (a = p - d; LN[a] === t; a -= d) k++; for (a = p + d; LN[a] === t; a += d) k++; return k; }, was = LN.slice();
      for (q = 0; q < N * N; q++) if (LN[q] > 1 && run(q, 1, LN[q]) < 3 && run(q, N, LN[q]) < 3) was[q] = 1;
      LN = was; for (q = 0; q < N * N; q++) { if (!LN[q] || seen[q]) continue; var g_ = [q]; seen[q] = 1; for (var h = 0; h < g_.length; h++) for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) { var n_ = g_[h] + dz * N + dx; if (LN[n_] && !seen[n_]) { seen[n_] = 1; g_.push(n_); } }
        if (g_.length > 2) g_.forEach(function (p) { put(p % N, (p / N) | 0, KIND[LN[p]]); }); } };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; }, gard = function (v) { return v === GARDEN || v === FARM; };
    var broad = function (a, b, fruit) { var s_ = sort(a + off, b + off), v_ = V[b * N + a]; return s_ === 0 || (fruit && s_ === 2) ? 'tree' : s_ === 1 && (v_ === HAY || v_ === PASTURE || v_ === BANK) ? 'tree' : 'oak'; };      // poplars on the low ground only
    if (DAY > 17) DUG.forEach(function (p, k) { var a = Math.round(gx_(p[0])), b = Math.round(gz_(p[1])); put(a, b, 'foxhole'); if (k % 3 === 0) put(a + 1, b + 1, 'foxhole'); });
    if (DAY > 17) [[96, 58, 'barricade'], [96, 64, 'barricade'], [-330, -930, 'supplies'], [-348, -920, 'ammocrates'], [-560, 26, 'cart']].forEach(function (p) { put(Math.round(gx_(p[0])), Math.round(gz_(p[1])), p[2]); });
    var T = C.D.trees; for (q = 0; q < T.length; q += 3) { x = Math.floor(T[q]); z = Math.floor(T[q + 1]); if (V[z * N + x] !== ORCHARD) put(x, z, broad(x, z)); }
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); v = V[i]; n = clump(x, z, 7, 12);
      if (v === LEAF) {                                                           // beech and oak on the slope, closer at the wood's edge, a little under them
        var edge = V[i - 1] !== LEAF || V[i + 1] !== LEAF || V[i - N] !== LEAF || V[i + N] !== LEAF, t = edge ? 0.30 : 0.11 + 0.17 * n;
        if (u < t) put(x, z, broad(x, z)); else if (u < t + 0.05) put(x, z, edge || u < t + 0.03 ? 'bush' : 'scrub'); else if (u > 0.997) put(x, z, 'log');
      } else if (v === PINE) { if (u < 0.13 + 0.18 * n) put(x, z, u < 0.03 ? 'oak' : 'pine'); else if (u > 0.985) put(x, z, 'scrub'); }
      else if (v === SCRUB) { if (u < 0.05 + 0.08 * n) put(x, z, 'tree'); else if (u < 0.13 + 0.22 * n) put(x, z, u < 0.16 ? 'bush' : 'scrub'); }
      else if (v === ORCHARD) {                                                   // standard apple trees in rows twelve metres apart, a hedge round them where no house, lane or water closes them
        if ((V[i - 1] !== ORCHARD || V[i + 1] !== ORCHARD || V[i - N] !== ORCHARD || V[i + N] !== ORCHARD) && !beside(i, STREET) && !beside(i, WATER) && !beside(i, BLOCK)) { if (u < 0.88) put(x, z, 'hedge'); continue; }
        if (z & 1) continue; if (sort(x + off, z + off) === 2) put(x, z, 'tree'); else if ((x & 1) === 0 && sort(x + 1 + off, z + off) !== 2 && u < 0.70) put(x, z, 'bush');
      } else if (v === CHURCHYARD) { if (u < 0.32 && !beside(i, STREET) && !beside(i, PUBLIC)) put(x, z, 'grave'); else if (u > 0.96) put(x, z, broad(x, z)); }
      else if (gard(v)) {
        var o = P[i], kn = o ? hsh(o, 5, 73) : 1; if (C.path[i]) continue;                                         // the way to the door and the gate in the hedge stay open
        if (beside(i, STREET)) { if (u < 0.90) { if (kn < 0.46) line(x, z, 'hedge'); else if (kn < 0.60) line(x, z, 'lowwall'); else if (kn < 0.80) line(x, z, 'fence'); else if (u < 0.10) put(x, z, 'bush'); } continue; }      // each plot its own front: a clipped hedge, a wall, a paling, or open grass
        var pr = P[i + 1], pd = P[i + N], q_ = pr && pr !== o ? pr : pd && pd !== o ? pd : 0, out = !q_ && ((K[i + 1] === YARD && !gard(V[i + 1])) || (K[i - 1] === YARD && !gard(V[i - 1])) || (K[i + N] === YARD && !gard(V[i + N])) || (K[i - N] === YARD && !gard(V[i - N])));
        if (o && q_ && !(FAR[i] < 2 && FAR[pr && pr !== o ? i + 1 : i + N] < 2)) {                                 // between two gardens; the passage between two houses stays free
          var kb = hsh(Math.min(o, q_), Math.max(o, q_), 74); if (u < 0.88) { if (kb < 0.42) line(x, z, 'hedge'); else if (kb < 0.64) line(x, z, 'fence'); else if (kb < 0.70) line(x, z, 'lowwall'); else if (u < 0.22) put(x, z, 'bush'); } continue; }
        if (o && out) { if (kn < 0.34 && u < 0.85) line(x, z, 'hedge'); else if (kn < 0.55 && u < 0.85) line(x, z, 'fence'); else if (u < 0.16) put(x, z, 'bush'); continue; }
        if (FAR[i] > 1 || !o) { if (u < 0.050) put(x, z, broad(x, z, true)); else if (u < 0.085) put(x, z, 'bush'); else if (u < 0.0890) put(x, z, 'crate'); else if (u < 0.092) put(x, z, 'logstack'); else if (u < 0.095) put(x, z, 'cart'); }
      } else if (v === BANK) { if (u < 0.004) put(x, z, 'bush'); }
      else if (v === HAY || v === PASTURE) { if (u < 0.0014) put(x, z, v === HAY ? 'tree' : 'oak'); else if (u > 0.9985) put(x, z, 'bush'); }
      else if (v === STUBBLE) { if (u < 0.0011) put(x, z, 'haystack'); }
    }
    lines(); sow(c, C, off);
  }

  // ---- drawn over the plan, not a part of the fight: both churches, the brickworks' chimney, the water in the polder's ditches -----------------------
  var quietly = function (f) { if (window.cosmeticScope) window.cosmeticScope(f); else f(); };
  if (CM.railway && window.document) { var tracks_ = CM.railway; CM.railway = function (S) { tracks_.call(CM, S); if (CM.live && CM.live.key === KEY && S.lod122) quietly(function () { crowns(S); }); }; }
  /** the houses' own colours, for the houses' own material. A short normal is that material's word for a plain face: only the brick is laid in courses */
  var PALE = [0.80, 0.78, 0.72], SLATE_ = [0.200, 0.215, 0.240], BRICK = [0.353, 0.157, 0.078], STONE = [0.52, 0.49, 0.44], GLASS = [0.060, 0.070, 0.085]; BRICK.laid = true;
  function works(S, C, off, at, mat, trash, rw) {
    var P = [], NN = [], Q = [], I = [], quad = function (A, B, D, E, c) { var e = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], g = [E[0] - B[0], E[1] - B[1], E[2] - B[2]], n = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = (Math.hypot(n[0], n[1], n[2]) || 1) * (c.laid ? 1 : 1.43), k = P.length / 3;
      [A, B, D, E].forEach(function (p) { P.push(p[0], p[1], p[2]); NN.push(n[0] / l, n[1] / l, n[2] / l); Q.push(c[0], c[1], c[2]); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    /** a tower of `n` sides from radius r0 at y0 to r1 at y1, metres over o */
    var tower = function (o, n, r0, y0, r1, y1, c, t) { for (var k = 0; k < n; k++) { var a = (k + 0.5) / n * 6.2832 + (t || 0), b = (k + 1.5) / n * 6.2832 + (t || 0), p = function (r, y, w) { return [o[0] + Math.cos(w) * r / 4, o[1] + y / 4, o[2] - Math.sin(w) * r / 4]; }; quad(p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a), c); } };
    var top = function (gx, gz, f) { var y = S.floorY(gx + off, gz + off, 0); return y + f * (S.floorY(gx + off, gz + off, 1) - y); };
    C.D.publics.forEach(function (p) {
      if (p.plan === 'nave') church(S, p, at, top, quad, tower);
      if (p.name === 'Brickworks, kiln') { var z = p.runs[0], x = p.runs[1], w = at(x + p.runs[2] - 1, z + 1), y = top(x, z, p.f); tower([w[0], y, w[1]], 8, 1.9, -4, 1.15, 26, BRICK); tower([w[0], y, w[1]], 8, 1.35, 26, 1.35, 27.2, STONE); }      // the kiln's chimney: a brickworks had one; how high is a GUESS
    });
    // A HOUSE ON A SLOPE STANDS ON ITS FOUNDATION: it has one floor, the hill has not. Where the ground falls away outside a wall, hard dark brick goes down from the floor into the earth (blue under 0.29 of its red: over that the houses' material takes a dark red for painted boards)
    // (it hung in the air, and from the road one looked under it). A shared wall needs none; a wall that has come down leaves its foot. In a house is a cell with a building's number: `mask` holds the cells round it too
    var Md = window.Structures, T = window.game.terrain, GG = GRID, OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]], HARD = [0.235, 0.112, 0.062], hw = TILE / 2, wo = Md.WALL_TH * 0.5 + 0.012, fx, fz, e, feet = 0; HARD.laid = true;
    for (fz = 1; fz < GG - 1; fz++) for (fx = 1; fx < GG - 1; fx++) { var c0 = fz * GG + fx; if (!S.bid[c0]) continue; for (e = 0; e < 4; e++) { var o = OUT[e], n0 = (fz + o[1]) * GG + fx + o[0]; if (!S.wallM[c0 * 4 + e] || (S.wallK[c0 * 4 + e] & 7) === Md.K_RUBBLE || S.bid[n0]) continue;
      var y0 = S.baseY[c0], cx = cellCenter(fx) + o[0] * (hw + wo), cz = cellCenter(fz) + o[1] * (hw + wo), tx = o[1], tz = -o[0], w2 = hw + wo, gy = function (k) { var x = cx + tx * w2 * k, z = cz + tz * w2 * k; return Math.min(T.heightAt(x, z), T.heightAt(x + o[0] * 0.1, z + o[1] * 0.1)); }, ga = gy(-1), gm = gy(0), gb = gy(1); if (Math.min(ga, gm, gb) > y0 - 0.02) continue;
      quad([cx - tx * w2, Math.min(ga, gm) - 0.12, cz - tz * w2], [cx + tx * w2, Math.min(gb, gm) - 0.12, cz + tz * w2], [cx + tx * w2, y0 + 0.03, cz + tz * w2], [cx - tx * w2, y0 + 0.03, cz - tz * w2], HARD); feet++; } }
    if (CM.live) CM.live.feet122 = feet;
    if (!P.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeBoundingSphere();
    var M = new THREE.Mesh(g, mat); M.castShadow = M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); trash.push(g); rw.add(M);
  }
  /** A CHURCH on its plain walls: round-headed windows along the nave, a square tower with a spire before its east end toward the lane for the parish church of 1825, a turret for the old little one. The register gives both
   *  outlines and their years; the tower's place and all heights are a GUESS. `u` runs along the nave, `v` across it, metres up from the floor */
  function church(S, p, at, top, quad, tower) {
    var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, n = 0, i, k; for (i = 0; i < p.runs.length; i += 3) { z0 = Math.min(z0, p.runs[i]); z1 = Math.max(z1, p.runs[i]); x0 = Math.min(x0, p.runs[i + 1]); x1 = Math.max(x1, p.runs[i + 1] + p.runs[i + 2] - 1); n += p.runs[i + 2]; } x1++; z1++;
    var y0 = top(x0, z0, 0), ye = top(x0, z0, p.f), he = (ye - y0) * 4, M = window.Structures, W = M.WALL_TH * 0.5 / TILE + 0.008, wide = x1 - x0 >= z1 - z0, rise = (wide ? z1 - z0 : x1 - x0) / 2 * M.MATS[M.M_PANTILE].rise * 4, pt = function (gx, m, gz) { var q = at(gx, gz); return [q[0], y0 + m / 4, q[1]]; };
    /** four points [along, up] on a long wall: s 0 the north or west one, 1 the south or east one, `o` cells out from it */
    var on = function (s, q, o, c) { var f = q.map(function (v) { return wide ? pt(v[0], v[1], s ? z1 + W + o : z0 - W - o) : pt(s ? x1 + W + o : x0 - W - o, v[1], v[0]); }), turn = wide ? s === 0 : s === 1; if (turn) f = [f[1], f[0], f[3], f[2]]; quad(f[0], f[1], f[2], f[3], c); };
    var arch = function (s, u, a, m0, m1, m2, o, c) { var b = 0.7 * a, h = m1 + 0.6 * (m2 - m1); on(s, [[u - a, m0], [u + a, m0], [u + a, m1], [u - a, m1]], o, c); on(s, [[u - a, m1], [u + a, m1], [u + b, h], [u - b, h]], o, c); on(s, [[u - b, h], [u + b, h], [u, m2], [u, m2]], o, c); };
    var pane = function (s, u, a, m0, m1, m2) { arch(s, u, a + 0.05, m0 - 0.3, m1, m2 + 0.5, 0, STONE); arch(s, u, a, m0, m1, m2, 0.008, GLASS); on(s, [[u - 0.012, m0], [u + 0.012, m0], [u + 0.012, m1 + 0.7 * (m2 - m1)], [u - 0.012, m1 + 0.7 * (m2 - m1)]], 0.014, STONE); };
    var a_ = wide ? x0 : z0, b_ = wide ? x1 : z1, big = n >= 20, mid = wide ? (z0 + z1) / 2 : (x0 + x1) / 2, spot = function (u) { return wide ? at(u, mid) : at(mid, u); }, f_, o;
    for (k = a_; k < b_ - (big ? 1 : 0); k++) for (i = 0; i < 2; i++) pane(i, k + 0.5, 0.16, big ? 2.6 : 1.8, he - (big ? 3.6 : 2.4), he - (big ? 2.0 : 1.4));
    if (big) { f_ = spot(b_ + W - 3.2 / 6); o = [f_[0], ye, f_[1]]; tower(o, 4, 4.7, -he - 0.2, 4.7, 9.5, BRICK, Math.PI / 2); tower(o, 4, 5.0, 9.5, 5.0, 10.2, STONE, Math.PI / 2); tower(o, 8, 3.2, 10.2, 3.0, 13.4, PALE); tower(o, 8, 3.4, 13.4, 0.02, 23.5, SLATE_); }
    else { f_ = spot(a_ + 0.5); o = [f_[0], ye + rise / 4, f_[1]]; tower(o, 4, 1.7, -2.0, 1.7, 2.2, PALE, Math.PI / 2); tower(o, 4, 2.0, 2.2, 0.02, 7.2, SLATE_, Math.PI / 2); }
  }
  /** THE WATER IN THE DITCHES, along their true lines, two metres wide and lying on the ground's own fold: cut by cells of six metres they were a stair of mud. One mesh; what a man walks through is the cells'.
   *  No mirror of the sun in it: the canal has none, and with one every ditch lay in the polder like a line of white paint */
  function ditches(S, C, off, at, trash, rw) {
    var T = S.terrain, P = [], Q = [], I = [], half = 1.15 / 4; if (!C.D.ditches || !T || !T.heightAt) return;
    C.D.ditches.forEach(function (d) {
      var p = [], i, k; for (i = 0; i + 3 < d.length; i += 2) { var dx = d[i + 2] - d[i], dz = d[i + 3] - d[i + 1], L = Math.hypot(dx, dz), m = Math.max(1, Math.round(L / 0.5)); for (k = i ? 1 : 0; k <= m; k++) p.push(at(d[i] + dx * k / m, d[i + 1] + dz * k / m)); }
      for (i = 0; i < p.length; i++) {
        var a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], ux = b[0] - a[0], uz = b[1] - a[1], l = Math.hypot(ux, uz) || 1, w = half * (0.86 + 0.28 * hsh(i, d.length, 91)), n = P.length / 3; ux /= l; uz /= l;
        var y = T.heightAt(p[i][0], p[i][1]); [-1, 1].forEach(function (s) { var x = p[i][0] - uz * w * s, z = p[i][1] + ux * w * s; P.push(x, Math.max(y, T.heightAt(x, z)) + 0.022, z); Q.push(0.150, 0.180, 0.178); });
        if (i) I.push(n - 2, n - 1, n, n, n - 1, n + 1);
      }
    });
    if (!P.length) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
    var mt = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 1, specular: 0x000000, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), M = new THREE.Mesh(g, mt); M.receiveShadow = true; M.castShadow = false; M.matrixAutoUpdate = false; M.updateMatrix(); trash.push(g, mt); rw.add(M);
  }
  /** once a load, when the far country is drawn */
  function crowns(S) {
    var L = S.lod122, g = window.game, C = CM.live && CM.live.C, off = CM.live && CM.live.off; if (!L || (L.rw && L.rw._crowned) || !C || !g || !g.terrain || !window.THREE) return;
    if (!L.rw) { var g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); g0.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01); L.rw = new THREE.Mesh(g0, S.mat); L.rw.matrixAutoUpdate = false; S.group.add(L.rw); }      // no railway here, so the runtime made no such mesh: a peg to hang it all on (without it tower, foundations and ditches were never drawn)
    var rw = L.rw; rw._crowned = true;
    var trash = [], at = function (gx, gz) { return [cellCenter(0) + (gx + off - 0.5) * TILE, cellCenter(0) + (gz + off - 0.5) * TILE]; }; works(S, C, off, at, S.mat, trash, rw); ditches(S, C, off, at, trash, rw);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); trash.forEach(function (o) { o.dispose(); }); }; rw.geometry.addEventListener('dispose', gone);
  }

  /** THE BRIDGES: the polder road's over the canal and a plank bridge to the orchard in its moat, the game's own (assets/bridges120.js). Laid with the ground: a deck is a rule of the fight. */
  function decks(c, C, off) {
    var B = window.Bridges120, g = window.game; if (!B || !g || !B.on || !B.on(g) || !B.register || !B._ensure) return;
    C.D.decks.forEach(function (d) {
      if (!d.kind || !d.c.length) return; var x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, x, z; d.c.forEach(function (i) { x = i % N; z = (i / N) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); });
      for (z = z0; z <= z1; z++) for (x = x0; x <= x1; x++) { var q = (z + off) * c.G + x + off; c.T.h[q] = d.h; if (c.T.type[q] === TYPE.water) c.T.type[q] = TYPE.cobble; }
      B._ensure(g); B.register(g, { kind: d.kind, ax: 'z', s0: z0 + off, s1: z1 + off, c0: x0 + off, c1: x1 + off, lo: x0 + off, hi: x1 + off, site: false });      // both lie across a water that runs east and west
    });
  }
  /** A building's roof takes its colour from its number: the churches get slate, the rest red tiles, and none the pale grey of lichen; no shutters on a church, a hotel of four floors or a works (`CM.BARE`, by the same number); a
   *  church's walls are plain, its windows are drawn on them */
  function number(S, p, off) {
    var nave = p.plan === 'nave', want = nave ? [3] : [2, 3], G = GRID, M = window.Structures, q = [], i, k, e, L; for (i = 0; i < p.runs.length; i += 3) for (k = 0; k < p.runs[i + 2]; k++) q.push((p.runs[i] + off) * G + p.runs[i + 1] + off + k);
    var b = S.bid[q[0]]; if (!b) return; for (i = 0; i < 255; i++) { k = 1 + (b - 1 + i) % 255; if (want.indexOf((k * 2654435761 >>> 7) % 6) >= 0) break; } q.forEach(function (j) { if (S.bid[j] === b) S.bid[j] = k; });
    if (CM.BARE && (nave || p.f > 3 || /works|depot|station/i.test(p.name))) (CM.BARE[KEY] || (CM.BARE[KEY] = {}))[k] = 1;
    if (nave) q.forEach(function (j) { for (L = 0; L < p.f; L++) for (e = 0; e < 4; e++) { var x = j % G, z = (j / G) | 0, m = S.wallMat(x, z, L, e); if (L && m && S.wallKind(x, z, L, e) === M.K_WINDOW) S.setWall(x, z, L, e, m, M.K_SOLID); } });
  }
  /** THE LARGE ROOFS (after Son's): one ridge along the longer side, each strip of it from its own eaves to its own ridge. The dice are thrown all the same, so the doors stay where they were */
  function roof(S, cells, on, f, style, gone, r_) {
    var M = window.Structures, G = GRID, nave = NOW && NOW.plan === 'nave', x0 = 1e9, x1 = -1, z0 = 1e9, z1 = -1, i; for (i = 0; i < cells.length; i += 2) { r_(); x0 = Math.min(x0, cells[i]); x1 = Math.max(x1, cells[i]); z0 = Math.min(z0, cells[i + 1]); z1 = Math.max(z1, cells[i + 1]); }
    for (i = 0; i < cells.length; i += 2) {
      var a = cells[i], b = cells[i + 1], k = b * G + a, long = x1 - x0 >= z1 - z0, u = long ? G : 1, p = 0, q = 0; while (on[k - (p + 1) * u]) p++; while (on[k + (q + 1) * u]) q++;
      S.setRoof(a, b, f - 1, nave ? M.M_PANTILE : M.M_TILE, p === q ? (long ? M.R_RIDGE_X : M.R_RIDGE_Z) : long ? (p < q ? 1 : 3) : (p < q ? 4 : 2), Math.min(4, p, q));
    }
  }
  var NOW = null, DAY = 20;                                                       // the large building being laid; the day of September the ground is laid for
  function lay(c) {
    var C = open(); if (!C) { console.warn('Beek: no data (assets/maps/beek122.data.js, built by tools/citymap122/beek)'); return; }
    C.main = C.main0 || (C.main0 = C.main); var all = C.houses;
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, publicOne: CM.publicOne, _roof: CM._roof }; HOUSE = CM.house; CM._roof = roof; CM.publicOne = function (S, p, off, r_) { NOW = p; try { was.publicOne.call(CM, S, p, off, r_); } finally { NOW = null; } number(S, p, off); }; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };      // no closed street fronts here
    // the shells of the 20th and a day of fighting from house to house: on the 21st one house in fourteen by the road is burnt out or half down (how many, no source says: a GUESS)
    if (DAY > 20) C.houses = all.map(function (h) { return h.q !== 1 && h.z > gz_(330) && h.z < gz_(-130) && hsh(h.x, h.z, 61) < 0.075 ? Object.assign({}, h, { st: hsh(h.x, h.z, 62) < 0.6 ? 1 : 2 }) : h; });
    try { CM.lay(c, KEY, { edge: true }); } finally { C.houses = all; for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0; decks(c, C, off_);
    c.T._dryEdge122 = c.T._dryWay122 = c.T._dryShove122 = window.game && window.game.mapDef;      // nobody walks off a deck or a bank into the water, and nobody is shoved off one
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  function layFor(day) { return function (c) { DAY = day; try { lay(c); } finally { DAY = 20; } }; }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (U.S. Army), chapters VII and VIII; W. G. Lord's history of the 508th (1948), facts only. What each says, and where they differ:
  // .claude/wip122/beek/NOTES.md. Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  /** the seven of a battle that has no use for some of them: { tag it replaces: [tag, name, x, y] }, metres of the plan */
  var FLAGSBUT = function (sw) { return function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { var n = sw[q[0]]; if (n) o.flag(gx_(n[2]) / N, gz_(n[3]) / N, n[1], { tag: n[0], r: 1.2 }); else o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); }; };
  var F7 = ['gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj'], G7 = ['gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren'], P5 = ['uspara', 'uspara', 'uspara', 'uspara', 'uspara'];
  var ROAD = r(874, 44, 1190, 124), DAM = r(936, 268, 1190, 560), WYLER = r(1122, -440, 1194, -190);
  var base = {
    name: 'Beek 1944 — to scale', era: 'Market Garden', seed: 20944, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.34, damp122: true, rake122: true, ready: false,
    serves122: ['market122:beek'], days122: [3, 9],                               // the campaign's days (0 = the 17th): when the Germans come down the Kleve road
    wrecks122: [],
    credits: 'Laid on the 1:25,000 sheets of 1940 and 1957 (Kadaster, Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the fighting: U.S. Army official history',
    brief: {
      op: 'MARKET GARDEN', date: '20 September 1944', hour: 15 * 60 + 15, clock: 50,
      place: 'Beek · the road from Kleve, the village and the slope above it',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'Since Monday two platoons and one 57 mm gun have watched the frontier here, and all that came down the road was a lorry that had lost its way. A quarter of an hour ago the shells began. They have just stopped.',
      mission: 'Make them pay for the road block and for every house along the road, then go back up the hill while you still can. You will not keep the village against so many. What has to be ours tonight is the slope at Kalorama and the hotel on the crest, because behind them there is only Nijmegen and its bridge.',
      intel: 'A battalion on foot at the least, a good many of them in jump smocks, with armoured cars in front. They have the road between the hill and the water and the old dam across it, and no third way unless they go through the wood by Devil’s Hill.',
      history: 'The road block went in the first rush. By evening both platoons were on the slope below the hotel and the Germans sat among the houses. In the dark a fresh company went down and fought from door to door as far as the highway; the one platoon that got round to the north edge lay on the open flats there and had to be fetched back.',
    },
    hist122: {
      type: 'assault', attacker: 2, clockMin: 50, date: '20 September 1944', key: 'Hotel Groot Berg en Dal',
      zones: {
        // the road block at the customs post, the corner by the football ground, the crossroads at the church, Kalorama, the hairpin of the Holleweg, the hotel, and Devil's Hill
        1: [r(-70, -30, 150, 120, true), r(390, 36, 460, 100, true), r(-330, 200, -160, 320, true), r(-700, -110, -450, 110, true), r(-790, -350, -600, -190, true), r(-540, -720, -400, -560, true), r(-390, -960, -170, -830, true), r(880, -215, 970, -106, true)],
        2: [ROAD, DAM, WYLER],
      },
      forces: {
        1: { id: 'us_para_44', name: '3rd Battalion, 508th Parachute Infantry', att: { us_57: 1, us_81: 1, us_hmg: 1, us_fo: 1 } },
        2: { id: 'ger_fj_44', name: 'Kampfgruppe Becker', q: 1, att: { ger_pzspaeh: 1, ger_8cm: 1, ger_smgs: 1 } },
      },
    },
    terrain: layFor(20),
    objectives: FLAGS,
    win: { kind: 'hold', team: 1, flags: ['Kalorama', 'Hotel Groot Berg en Dal'], until: 50 * 60,
      win: 'It is dark down there except where a roof is burning. They have stopped at the last houses. Somebody in the hotel has found the wine cellar and is counting it.',
      lose: 'They are on the crest. From the hotel terrace one can see the whole of Nijmegen, and both its bridges.' },
    deploy: function (o) {
      var d = put_(o);
      // About 85 men and a 57 mm gun at the road block on the 19th, two platoons in the village on the 20th (Lord); how they were spread over it, and what stood on the crest, is BALANCE
      d(66, 40, 1, ['us57mm']); d(20, 28, 1, ['ussmg'].concat(P5, ['uspara', 'us30cal', 'bazooka'])); d(110, 66, 1, ['ussmg'].concat(P5, ['usbar'])); d(420, 66, 1, ['ussmg'].concat(P5, ['usbar']));
      d(-246, 252, 1, ['ussmg'].concat(P5, ['uspara', 'us30cal'])); d(-560, 14, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar'])); d(-480, 90, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka']));
      d(-664, -290, 1, ['ussmg'].concat(P5, ['uspara', 'us30cal'])); d(-470, -640, 1, ['ussmg'].concat(P5, ['usbar', 'us30cal'])); d(-300, -930, 1, ['usofficer', 'usfo', 'ussmg'].concat(P5, ['us30cal'])); d(-350, -925, 1, ['usmortar', 'usmortar']);
      d(930, -130, 1, ['ussmg'].concat(P5, ['uspara', 'us30cal'])); d(965, -130, 1, ['ussmg'].concat(P5, ['usbar', 'bazooka']));
      // "at least 300" with several armoured cars (MacDonald): two for each American here, three cars; the shares of men are BALANCE
      d(900, 86, 2, ['sdkfz222']); d(950, 82, 2, ['sdkfz222']); d(1010, 76, 2, ['puma']);
      d(884, 56, 2, ['gerofficer', 'gersani', 'germp40'].concat(F7, ['mg42'])); d(925, 100, 2, ['germp40'].concat(F7, ['mg42'])); d(970, 58, 2, ['germp40'].concat(F7, ['mg42', 'panzerfaust'])); d(1035, 54, 2, ['germp40'].concat(F7, ['mg34'])); d(1075, 84, 2, ['germp40'].concat(G7, ['mg42']));
      d(1100, 48, 2, ['gerofficer', 'gersani', 'germp40'].concat(G7, ['mg34', 'panzerfaust'])); d(1150, 68, 2, ['germp40'].concat(G7, ['mg34'])); d(1165, 52, 2, ['germortar', 'germortar', 'gergren', 'gergren']);
      d(960, 300, 2, ['gerofficer', 'germp40'].concat(F7, ['mg42'])); d(1000, 380, 2, ['germp40'].concat(F7, ['mg42'])); d(1060, 420, 2, ['germp40'].concat(G7, ['mg34', 'panzerfaust'])); d(1110, 330, 2, ['germp40'].concat(G7, ['mg34'])); d(1130, 480, 2, ['germortar', 'gergren', 'gergren']);
      d(1140, -225, 2, ['gerofficer', 'gersani', 'germp40'].concat(G7, ['mg42'])); d(1150, -300, 2, ['germp40'].concat(G7, ['mg34'])); d(1170, -380, 2, ['germp40'].concat(G7, ['mg34']));
    },
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: Thursday the 21st, back down the hill and into the village -----------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Beek 1944 — back into the village', seed: 21944, days122: [4, 9],       // when the Americans attack here after the 20th
    brief: {
      op: 'MARKET GARDEN', date: '21 September 1944', hour: 15 * 60 + 30, clock: 50,
      place: 'Beek · from the crest down the Holleweg and house by house to the frontier',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'Three times since last night we have been down there, and three times we came back up with fewer. The company that has done most of it has not sixty men left. Two platoons from the others have been put in beside it.',
      mission: 'Once more, on both sides of the church at the same time. Clear the houses from room to room, cellars too, and do not let them slip out at the back and in again behind you. Take the corner by the football ground this time. That is where they have always come from.',
      intel: 'They sleep in the houses by turns and have a few machine guns out as sentries. The north-east corner is another matter: every window there is manned. One or two armoured cars on the highway.',
      history: 'It went on until late in the afternoon. Then, all at once, the Germans came out of the houses and ran for the frontier across the flats, and the machine guns on the slope reached them at a thousand yards. The road block stood where it had stood on Monday by six o’clock. Of the company that had carried it, fewer than fifty were on their feet.',
    },
    hist122: {
      type: 'urban', attacker: 1, clockMin: 50, date: '21 September 1944', key: 'The church crossroads',
      zones: { 1: [r(-720, -470, -520, -270), r(-540, -760, -390, -540), r(-215, -430, -20, -235), r(-920, -440, -760, -300), r(-420, -960, -160, -830)], 2: [r(-700, -110, -430, 120, true), r(-340, 190, -160, 320, true), r(-900, -40, -740, 120, true), r(-380, -60, -200, 90, true), r(-160, 20, 150, 120, true), r(300, 60, 720, 130, true)] },
      forces: { 1: { id: 'us_para_44', name: 'Companies F, G and H, 508th Parachute Infantry', att: { us_81: 1, us_hmg: 1, us_baz: 1, us_fo: 1 } }, 2: { id: 'ger_fj_44', name: 'Kampfgruppe Becker', str: 0.7, q: 1, att: { ger_pzspaeh: 1, ger_smgs: 1 } } },
    },
    terrain: layFor(21), objectives: FLAGS,
    win: { kind: 'seize', team: 1, flags: ['The church crossroads', 'The north-east corner', 'The customs post'], before: 50 * 60,
      win: 'They are out on the flats, running, and the whole hillside is firing at them. An old man comes up out of a cellar, looks at what is left of his roof, and shakes hands with everybody.',
      lose: 'It is getting dark again, and we are on the slope again. Somebody has counted the company twice, hoping for a different number.' },
    deploy: function (o) {
      var d = put_(o);
      // H Company from the slope over the church; a platoon of F through the draw south-east of the village, one of G (MacDonald, Lord). The men of each are BALANCE
      d(-610, -290, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-570, -340, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-660, -350, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-700, -290, 1, ['ussmg'].concat(P5, ['us30cal', 'us30cal']));
      d(-800, -340, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-860, -400, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-480, -560, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-440, -700, 1, ['ussmg'].concat(P5, ['uspara', 'usbar']));
      d(-190, -275, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(-180, -340, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'us30cal'])); d(-110, -300, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(-300, -930, 1, ['usmortar', 'usmortar', 'usfo', 'ussmg'].concat(P5));
      // what was left of a battalion after a night and a day in the houses, the strongest at the north-east corner (MacDonald): two for three of the Americans, BALANCE
      d(-600, 26, 2, ['gerofficer', 'gersani', 'germp40'].concat(F7, ['mg42'])); d(-560, -100, 2, ['germp40'].concat(F7, ['mg42'])); d(-480, 70, 2, ['germp40'].concat(G7, ['mg34', 'panzerfaust'])); d(-820, 40, 2, ['germp40'].concat(G7, ['mg34']));
      d(-310, -20, 2, ['germp40'].concat(F7, ['mg42'])); d(-240, 268, 2, ['gerofficer', 'germp40'].concat(F7, ['mg42', 'mg42'])); d(-280, 236, 2, ['germp40'].concat(F7, ['mg42'])); d(20, 46, 2, ['germp40'].concat(G7, ['mg34'])); d(-120, 46, 2, ['sdkfz222']); d(340, 78, 2, ['sdkfz222']); d(480, 66, 2, ['gersani', 'germp40'].concat(G7, ['mg34'])); d(120, 74, 2, ['germortar', 'germortar']);
    },
  }));

  // ---- the third, a small one: Tuesday the 19th, height 75.9 -----------------------------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Beek 1944 — Devil’s Hill', seed: 19759, serves122: null, days122: null,
    brief: {
      op: 'MARKET GARDEN', date: '19 September 1944', hour: 16 * 60, clock: 40,
      place: 'Beek · the Duivelsberg, height 75.9 on the map',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'Between Beek and Wyler there is a wooded hill that nobody has looked into. Whoever sits on it sees the road from Kleve from one side and Wyler from the other. The company sent there has two officers and forty-two men, and a platoon of another beside it.',
      mission: 'Cross the open field to the valley road, go up through the trees, and throw them off the top. Then dig, because they will come back for it.',
      intel: 'German infantry in holes under the trees, with more machine guns than one would expect. There may be mines on the lower slope. The farm behind the hill is lived in.',
      history: 'They went up shouting, in one rush, and had the top by evening: ten killed and seven wounded. The Germans came back for it that night and all the next day, and it was theirs for a quarter of an hour or so at a time. The men who held it gave it the name.',
    },
    hist122: {
      type: 'hasty', attacker: 1, clockMin: 40, date: '19 September 1944', key: 'Devil’s Hill',
      zones: { 1: [r(520, -720, 760, -540), r(560, -520, 690, -350)], 2: [r(880, -215, 1010, -60, true), r(930, -330, 1090, -230, true), r(716, -200, 800, -80, true), r(1100, -330, 1192, -170, true)] },
      forces: { 1: { id: 'us_para_44', name: 'Company A, 508th Parachute Infantry', str: 0.5, att: { us_hmg: 1 } }, 2: { id: 'ger_gren_44', name: 'Infantry from Wyler', str: 0.5, q: 0, att: { ger_smgs: 1 } } },
    },
    terrain: layFor(19), objectives: FLAGSBUT({ A: ['A', 'The frontier bend', 716, 40], B: ['B', 'Haus Wylerberg', 372, -150], C: ['C', 'The long field', 640, -430], D: ['D', 'The farm', 1000, -300], E: ['E', 'The brickworks', 800, -690], F: ['F', 'The valley road', 734, -250] }),
    win: { kind: 'seize', team: 1, flags: ['Devil’s Hill', 'The farm'], before: 40 * 60,
      win: 'From up here one can see Germany, and Germany can see us. The first shovel hits a root.',
      lose: 'The trees are still full of them. The next company that comes here will not be sent with forty men.' },
    deploy: function (o) {
      var d = put_(o);
      // Company A, two officers and forty-two men, and a platoon of G (MacDonald; Lord)
      d(600, -600, 1, ['usofficer', 'usmedic', 'ussmg'].concat(P5, ['uspara', 'usbar'])); d(640, -560, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(560, -560, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(690, -600, 1, ['usofficer', 'ussmg'].concat(P5, ['uspara', 'uspara', 'us30cal']));
      d(640, -395, 1, ['ussmg'].concat(P5, ['uspara', 'usbar'])); d(620, -440, 1, ['ussmg'].concat(P5, ['uspara', 'usbar', 'bazooka'])); d(650, -640, 1, ['usmortar', 'usfo']);
      // how many Germans, no source says; "eight machine guns" came with the counter-attack (Lord): fewer men than ours, twice the machine guns, BALANCE
      d(945, -120, 2, ['gerofficer', 'gersani', 'germp40'].concat(G7, ['mg42'])); d(905, -160, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(975, -165, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34']); d(1010, -245, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34']);
      d(760, -140, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'mg34']); d(1160, -200, 2, ['gerofficer', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(1150, -300, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg34']);
    },
  }));
})();
