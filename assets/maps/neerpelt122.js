/* ===========================================================================
 * NEERPELT, 17 SEPTEMBER 1944 (round 122), to scale: 320 cells of 6 m, turned
 * 22 degrees so that the old main road, dead straight here, runs up the grid
 * (up is north-north-east). At the bottom a strip of Belgium and the frontier,
 * then fields, the irrigated hay meadows, the customs office and the Barrier
 * inn, then heath and the pine plantations on both sides of the road in which
 * the first tanks of the Guards Armoured Division were hit. Woods, heath,
 * marsh, lanes, houses and heights are data built by tools/citymap122/neerpelt
 * (neerpelt122.data.js) from the 1:25,000 sheet of the war years, the sheet of
 * 1955 and the Dutch height model. This file is the battles and the look of
 * the country in September. What grew on which field is a guess. Sources:
 * .claude/wip122/valkenswaard/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 320, X0 = -960, Y1 = 1810, KEY = 'neerpelt';
  function gx_(x) { return (x - X0) / 6; } function gz_(y) { return (Y1 - y) / 6; }
  /** metres of the plan (x right, y up) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: gx_(x0) / N, z0: gz_(y1) / N, x1: gx_(x1) / N, z1: gz_(y0) / N }; if (prep) o.prep = true; return o; }
  var STREET = 1, WATER = 4, RAIL = 5, YARD = 7, PUBLIC = 9;
  // what a cell carries besides its kind: COVER in tools/citymap122/neerpelt/survey.py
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

  // ---- the ground: heath and plantations, wet hollows, hay meadows, stubble and potatoes on the sand, the road's grass verges -------------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, V = C.cov, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)); i = cz * N + cx; g = z * G + x; T.h[g] = C.h[i];
      u = hsh(x, z, 1); n = clump(x, z, 5, 2); var v = V[i], k = K[i], s = C.rs[i];
      if (k === STREET) T.type[g] = s === 1 || s === 3 ? Y.tarmac : s === 2 ? Y.cobble : s === 5 ? (n < 0.62 ? Y.dirttrack : Y.drygrass) : s === 6 ? (u < 0.6 ? Y.dirttrack : Y.roughgrass) : Y.dirttrack;
      else if (k === WATER) T.type[g] = Y.ford;                                     // nothing here is deep: the feeder, the brook and the pools are waded
      else if (k === RAIL) T.type[g] = Y.gravel;
      else if (k === PUBLIC) T.type[g] = Y.gravel;
      else if (k !== YARD) T.type[g] = u < 0.4 ? Y.gravel : Y.grass;                // under a house
      else if (v === DITCH) T.type[g] = n < 0.55 ? Y.roughgrass : Y.wetmeadow;
      else if (v === BOG) T.type[g] = n < 0.46 ? Y.bog : n < 0.80 ? Y.wetmeadow : Y.heath;      // too soft for a tank to be quick in (the accounts, of the open ground by the road); a man gets over it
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

  // ---- trees where the sheets have them, the rows along the lanes, the plantations in their rows, hay in cocks, rifle pits ---------------------
  /** Rifle pits, metres of the plan. Kerutt's parachute battalion lay on both sides of the road in the woods and let the head of the column go by (NOTES 2, G). Nobody wrote down a single hole: that they lie along
   *  the edges of the two plantations beside the road, along the fork and by the inn and the pool is ours */
  var DUG = (function () {
    var o = [[52, 800], [60, 772], [64, 738], [-24, 820], [-28, 760], [14, 846], [-52, 1490], [-50, 1512], [22, 1476], [24, 1502], [30, 1526], [20, 1552], [-20, 1566], [-60, 540], [-44, 508]], y;
    for (y = 888; y < 1470; y += 26) { var k = (y / 26) | 0; if (y < 1370) { o.push([16 + (k % 3) * 5, y]); if (k % 2) o.push([58 + (k % 4) * 9, y + 9]); } if (y > 900) { o.push([-17 - (k % 3) * 5, y + 11]); if (k % 2 === 0) o.push([-62 - (k % 4) * 9, y + 4]); } }
    [[-60, 905], [-84, 926], [-110, 944], [-141, 968], [-168, 986], [-259, 1190], [-259, 1236], [-252, 1290], [214, 900], [212, 960], [212, 1040], [213, 1120], [212, 1190], [150, 1190], [110, 1190], [131, 1150]].forEach(function (p) { o.push(p); });
    return o;
  })();
  function dress(c, C, off) {
    var K = C.kind, V = C.cov, S = c.STR, M = window.Structures, x, z, i, u, v, n, q;
    var flags = C.D.objectives.map(function (q) { return [Math.floor(q[2]), Math.floor(q[3])]; });
    var may = function (a, b) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2) return false; var k = K[b * N + a]; if (k !== YARD || flags.some(function (f) { return Math.abs(f[0] - a) < 2 && Math.abs(f[1] - b) < 2; })) return false; a += off; b += off; if (S && S.mask[b * c.G + a]) return false;
      for (var e = 0; S && e < 4; e++) { var q = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (q === M.K_DOOR || q === M.K_ARCH)) return false; } return true; };
    var put = function (a, b, t) { if (!may(a, b)) return false; c.put(a + off, b + off, t); return true; };
    var beside = function (q, k) { return K[q - 1] === k || K[q + 1] === k || K[q - N] === k || K[q + N] === k; };
    var broad = function (a, b) { var s_ = sort(a + off, b + off), v_ = V[b * N + a]; return s_ === 0 ? 'tree' : s_ === 1 && (v_ === HAY || v_ === PASTURE) ? 'tree' : 'oak'; };
    DUG.forEach(function (p) { put(Math.round(gx_(p[0])), Math.round(gz_(p[1])), 'foxhole'); });
    // the sheets' own trees: the rows along the main road and the lanes, the hedges' standards, single pines and birches on the heath
    var T = C.D.trees; for (q = 0; q < T.length; q += 3) { x = Math.floor(T[q]); z = Math.floor(T[q + 1]); v = V[z * N + x]; var w = T[q + 2];
      put(x, z, w === 2 ? (hsh(x, z, 17) < 0.66 ? 'pine' : sort(x + off, z + off) === 3 ? 'tree' : 'scrub') : w === 1 ? 'oak' : w === 3 ? 'oak' : v === FARM && hsh(x, z, 17) < 0.35 ? 'tree' : broad(x, z)); }      // (the main road's rows as oaks: the sheet has the rows, not the kind)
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
  function lay(c) {
    var C = open(); if (!C) { console.warn('Neerpelt: no data (assets/maps/neerpelt122.data.js, built by tools/citymap122/neerpelt)'); return; }
    C.main = C.main0 || (C.main0 = C.main); C.D.landmarks = [];
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line }; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress; CM.line = function () { return 0; };                  // no closed street fronts here
    try { CM.lay(c, KEY); } finally { for (var k in was) CM[k] = was[k]; }
    var off_ = CM.live && CM.live.off || 0;
    if (window.document) paint(c, C, off_);
    if (window.document && window.Lanes122 && C.D.lanes) { var x0_ = cellCenter(0) + (off_ - 0.5) * TILE; Lanes122.lay(c.T, { lanes: C.D.lanes, x0: x0_, z0: x0_, cell: TILE, n: N }); }
    if (window.document) C.main = new Uint8Array(N * N);                          // and no kerbs on a sand lane
  }
  /** THE MINED VERGE. The Guards' engineers and the Devons both speak of mines beside this road (NOTES 2: E, D); where each one lay nobody wrote down, so the places are ours. They lie on the verges of the stretch
   *  where the column was hit, eleven metres from the middle of the road: a tank that keeps to the concrete passes them, one that swings round a wreck does not. Six and no more: the
   *  game sets a mine off under a man as well, which a Teller mine did not do. In plain sight for both sides, and an engineer can lift them. The game makes a new list of mines for every battle, so a list without our mark is a battle whose mines are not laid yet */
  var MINED = [[-11, 975], [11, 1012], [-11, 1090], [11, 1118], [-11, 1204], [11, 1262]];
  function verges(g) {
    var L = g.mines; if (!L || L._neerpelt122 || !g._layMine) return; L._neerpelt122 = true;
    var off_ = CM.live && CM.live.key === KEY && CM.live.off || 0;
    MINED.forEach(function (p) { var x = cellCenter(0) + (gx_(p[0]) + off_ - 0.5) * TILE, z = cellCenter(0) + (gz_(p[1]) + off_ - 0.5) * TILE; g._layMine(x, z, 2, false); });
  }
  function put_(o) { var deploy = o.deploy, gx = o.gx; return function (x, y, t, l) { deploy(gx(gx_(x) / N), gx(gz_(y) / N), t, l); }; }

  // ---- the battles ------------------------------------------------------------------------------------------------------------------------------
  // Sources and where they differ: .claude/wip122/valkenswaard/NOTES.md, 2 (a Dutch local history of the Irish Guards' advance, the war diary of the 2nd Devons, the U.S. Army's official history, others). Facts
  // only. Sides are sized for play; a figure without a source is marked BALANCE.
  var FLAGS = function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: 1.2 }); }); };
  // the British: the leading squadron on the road, from the frontier to short of the customs office, the infantry close beside it
  var COLUMN = r(-70, -104, 70, 420);
  // the Germans: a post by the inn (a GUESS), Kerutt's battalion in the plantations on both sides of the road, more of it behind them by the pool
  var INN = { x0: gx_(-70) / N, z0: gz_(858) / N, x1: gx_(96) / N, z1: gz_(716) / N, prep: true, part: 'outpost' };
  var WEST = r(-196, 884, -12, 1400, true), EAST = r(12, 884, 212, 1366, true), FARWEST = r(-330, 1130, -210, 1330, true), POOL = r(-110, 1440, 120, 1640);
  var T6 = ['ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle'], F6 = ['gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj', 'gerfj'];
  function field(o) {                                                            // where the sides stand when the battle setup does not place them
    var d = put_(o), k;
    for (k = 0; k < 4; k++) d(0, 380 - k * 118, 1, ['uksherman', 'uksherman', 'uksherman', 'firefly']);
    d(-46, 250, 1, ['ukofficer', 'ukramc', 'uksten'].concat(T6, ['ukbren'])); d(46, 230, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(-46, 130, 1, ['uksten'].concat(T6, ['ukbren'])); d(46, 110, 1, ['uksten'].concat(T6, ['ukbren', 'ukpiat'])); d(-50, 0, 1, ['ukmortar3', 'ukmortar3']);
    d(-30, 930, 2, ['gerofficer', 'gersani', 'germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(30, 940, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(-36, 1090, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust'])); d(34, 1100, 2, ['germp40'].concat(F6, ['mg42', 'panzerfaust']));
    d(-60, 1250, 2, ['pak75']); d(66, 1290, 2, ['pak75']); d(-20, 1350, 2, ['germp40'].concat(F6, ['mg42'])); d(40, 790, 2, ['germp40', 'gerfj', 'gerfj', 'gerfj', 'mg42', 'panzerfaust']); d(-90, 1560, 2, ['stug', 'stug', 'stug']); d(60, 1580, 2, ['germortar', 'germortar']);
  }
  var base = {
    name: 'Neerpelt 1944 — to scale', era: 'Market Garden', seed: 17914, relief: 0, fold: 0, grid: N, city122: KEY, fixedSize: true, air122: 0.28, damp122: false, ready: false,
    serves122: ['market122:neerpelt'], wrecks122: [], tick122: verges,
    credits: 'Laid on the 1:25,000 sheets of the war years and of 1955 (Kadaster, Esri Nederland) · heights: AHN (CC0) · © OpenStreetMap contributors (ODbL) · the fighting: Dutch and Belgian local histories, the war diary of the 2nd Devons, U.S. Army official history',
    // the barrage and the aircraft (NOTES 2). In the campaign the British guns come under their own names; a battle by itself has the game's common ones, and the numbers of missions are BALANCE
    support122: { 1: { fs_arty105: 3, fs_airstrike: 2, fs_mortar81: 1 }, 2: { fs_mortar8cm: 1 } },
    brief: {
      op: 'MARKET GARDEN', date: '17 September 1944', hour: 14 * 60 + 35, clock: 42,
      place: 'Neerpelt · the road to Valkenswaard, from the frontier into the woods',
      weather: 'clear', player: 1, attacker: 1,
      situation: 'Three hundred guns have been firing for thirty-five minutes. Now the barrage begins to walk up both sides of one road, and the leading squadron goes up behind it, tank behind tank. The infantry rides on the squadrons that follow. The open ground to the left and right is too soft for a Sherman.',
      mission: 'Follow the barrage past the customs office and the inn and into the woods. Whoever is in there may let the first tanks go by. Get the infantry down and into the trees on both sides before the column is among them, keep to the concrete, for the verges are mined, and bring three in ten of the force off the northern edge.',
      intel: 'Parachute infantry in the plantations on both sides of the road, and nobody can say how many. Anti-tank guns that have no tractors to pull them out again. Assault guns somewhere behind.',
      history: 'The leading squadron went through. A kilometre past the frontier nine tanks were hit within two minutes: its last three and the first six of the next. The infantry got down and cleared the woods, Typhoons came in over the edges, and an armoured bulldozer pushed the wrecks off the road. By evening the Guards were in Valkenswaard.',
    },
    hist122: {
      type: 'breakthrough', attacker: 1, clockMin: 42, date: '17 September 1944', key: 'Kilometre stone 51',
      zones: { 1: [COLUMN], 2: [INN, WEST, EAST, FARWEST, POOL] },
      forces: {
        // sixteen tanks went first (the local history); two platoons of the 3rd Irish Guards and the mortars are BALANCE
        1: { id: 'uk_sherman_44', name: '2nd and 3rd Irish Guards', str: 0.85, att: { uk_plt: 2, uk_3in: 1 } },
        // how many guns stood here the sources do not agree on: two are BALANCE. "An assault gun beside a house and two more": three, as StuGs, for the game's lists have no platoon of the Jagdpanzer IV others name
        2: { id: 'ger_fj_44', name: 'Kampfgruppe Walther', att: { ger_pak40: 2, ger_schreck: 1, ger_8cm: 1, ger_stugs: 1 } },
      },
    },
    terrain: lay,
    objectives: FLAGS,
    win: { kind: 'seize', team: 1, flags: ['Kilometre stone 51', 'The fork of the Achel dike', 'The pool by the road'], before: 42 * 60,
      win: 'The road is open. Behind the last wreck the engines start up again, one after the other, all the way back to the canal.',
      lose: 'The column stands where it stopped. There is one road to Arnhem, and this is it.' },
    deploy: field,
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push(base);

  // ---- the second: the same minutes from inside the wood --------------------------------------------------------------------------------------
  window.CITY_MAPS122.push(Object.assign({}, base, {
    name: 'Neerpelt 1944 — nine tanks', seed: 17909, serves122: null, support122: { 1: { fs_airstrike: 1 }, 2: {} },
    brief: {
      op: 'MARKET GARDEN', date: '17 September 1944', hour: 14 * 60 + 40, clock: 20,
      place: 'Neerpelt · the road between the plantations, a kilometre past the frontier',
      weather: 'clear', player: 2, attacker: 1,
      situation: 'The shells have gone over to the north. In their place there is a noise on the road, and it is tanks, one behind the other, coming up between the trees as if nobody were here.',
      mission: 'Hold your fire. Let the head of the column go by, and when the road between the plantations is full of it, fire all at once. Stop more than half of it. Then get away through the wood, because the infantry behind them will come in after you.',
      intel: 'Shermans on a road they cannot leave: soft ground on both sides, and mines on the verges. Infantry on the rear tanks. Their fighter-bombers will be here before long.',
      history: 'The battalion let the leading squadron pass and hit nine tanks within two minutes, some of them with Panzerfausts from a few metres. Then the infantry came into the woods and the Typhoons along the edges of them. More than two hundred and fifty prisoners were taken on this road before dark.',
    },
    hist122: {
      type: 'ambush', attacker: 1, clockMin: 20, date: '17 September 1944',
      zones: { 1: [r(-16, -104, 16, 640)], 2: [r(-96, 900, -12, 1330, true), r(12, 900, 96, 1330, true)] },
      forces: {
        1: { id: 'uk_sherman_44', name: '2nd and 3rd Irish Guards', str: 0.85, att: { uk_plt: 1 } },
        2: { id: 'ger_fj_44', name: 'Kampfgruppe Walther', str: 0.7, att: { ger_pak40: 2, ger_schreck: 1 } },
      },
    },
    terrain: lay,
    win: { kind: 'hold', team: 2, flags: ['Kilometre stone 51'], until: 20 * 60,
      win: 'Nine of them are burning on the road, and behind the last one the whole column stands still. Now away from here.',
      lose: 'They have gone by, all of them, up the road to the north. One can hear them for a long time.' },
  }));
})();
