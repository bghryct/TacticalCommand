/* ===========================================================================
 * CITY MAPS (round 122): a real street plan at 6 m a cell, laid from the data
 * tools/citymap122/citymap.py builds (assets/maps/<city>122.data.js).
 *
 *   window.CITY_MAPS122.push(CityMap122.map({ name: ..., data: 'cologne', ... }))
 *
 * `lay(c, data)` is a city map's terrain(): ground and heights, the river at
 * its own level, terraced houses in the state the war left them, the public
 * buildings from their outlines, the landmarks (assets/landmarks122.js), the
 * trees and the wreckage. Everything it builds is ordinary Structures walls,
 * floors and stairs, so sight, fire, cover, entry and collapse all work.
 *
 * THE FAR LEVEL (`game.cityLod122`, city maps only). A house at full detail is
 * about 2,300 triangles, and a city holds seven thousand: 20 million triangles
 * and 2 GB of geometry, measured before this was written. A building chunk away
 * from the camera is drawn as its walls with dark window openings, its broken
 * tops, floors and roofs: about a tenth. Chunks near the camera are built whole,
 * a few a frame inside a time budget, and go back when the camera leaves. The
 * simulation reads the wall arrays, which this never touches.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122 = { VERSION: 1, cities: {} };
  window.CITY_MAPS122 = window.CITY_MAPS122 || [];
  window.CITY_DATA122 = window.CITY_DATA122 || {};
  var BLOCK = 0, STREET = 1, SQUARE = 2, PARK = 3, WATER = 4, RAIL = 5, QUAY = 6, YARD = 7, LANDMARK = 8, PUBLIC = 9;
  var ED = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  function bytes(b64) { var s = atob(b64), n = s.length, o = new Uint8Array(n); for (var i = 0; i < n; i++) o[i] = s.charCodeAt(i); return o; }
  function unrle(b64, n) { var b = bytes(b64), o = new Uint8Array(n), k = 0; for (var i = 0; i < b.length; i += 2) { o.fill(b[i], k, k + b[i + 1]); k += b[i + 1]; } return o; }
  /** a city's data, opened once */
  CM.open = function (key) {
    if (CM.cities[key]) return CM.cities[key];
    var D = window.CITY_DATA122[key]; if (!D) return null;
    var N = D.n, hb = unrle(D.h, N * N), h = new Float32Array(N * N), i;
    for (i = 0; i < h.length; i++) h[i] = (hb[i] - 128) / 20;
    var B = bytes(D.houses), H = [];
    for (i = 0; i < B.length; i += 5) {
      var v = (B[i] | B[i + 1] << 8 | B[i + 2] << 16 | B[i + 3] << 24) >>> 0;
      H.push({ x: v & 511, z: v >>> 9 & 511, w: 2 + (v >>> 18 & 1), d: 2 + (v >>> 19 & 1), e: v >>> 20 & 3, f: 1 + (v >>> 22 & 3), st: v >>> 24 & 7, m: v >>> 27 & 3, back: v >>> 29 & 1, g: v >>> 30 & 1, s: B[i + 4] });
    }
    return (CM.cities[key] = { D: D, N: N, kind: unrle(D.kind, N * N), main: unrle(D.main, N * N), h: h, houses: H,
      open: (function () { var o = new Uint8Array(N * N); (D.areas || []).forEach(function (a) { if (a.surf) { var m = unrle(a.m, N * N); for (var q = 0; q < m.length; q++) if (m[q]) o[q] = 1; } }); return o; })(),
      areas: (D.areas || []).map(function (a) { return { kind: a.kind, name: a.name, trees: a.trees, surf: a.surf, m: unrle(a.m, N * N) }; }) });
  };

  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  /** smooth noise over cells, 0..1 */
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  /** CITY RUBBLE: rubble in every rule (cover, pace, `kin`), drawn grey, not as the orange and white chips of the village
   *  rubble. Added to the surface table the first time a city is laid, as a custom surface is. */
  CM.surface = function () {
    if (TYPE.cityrubble === undefined) {
      var d = TYPE_DEF[TYPE.rubble]; TYPE_DEF.push(Object.assign({}, d, { name: 'cityrubble', label: 'City rubble', kin: 'rubble', color: 0x70675c })); refreshTypes();
    }
    var G = window.GroundSplat; if (G && G.layerOfType && !G._city122) { var f = G.layerOfType; G.layerOfType = function (n) { return n === 'cityrubble' ? 9 : f(n); }; G._city122 = true; }
    return TYPE.cityrubble;
  };
  // ---- the ground -----------------------------------------------------------
  CM.ground = function (c, C, off) {
    CM.surface(); var T = c.T, G = c.G, N = C.N, K = C.kind, Y = TYPE, x, z, i, g;
    // a field bigger than the city (the battle sizes): open ground round it, at the nearest edge's height
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off));
      g = z * G + x; i = cz * N + cx; T.h[g] = C.h[i];
      if (cx !== x - off || cz !== z - off) { T.type[g] = K[i] === WATER ? Y.water : clump(x, z, 9, 3) < 0.4 ? Y.roughgrass : Y.drygrass; continue; }
      var t, r = hsh(x, z, 1), n = clump(x, z, 5, 2), k = K[i];
      if (k === WATER) t = Y.water;
      else if (k === STREET) {
        // the streets the traffic used had a lane bulldozed; the lanes were left as they fell (main's edge cells take the spill)
        if (C.main[i]) t = (r < 0.14 && CM._edge(K, N, cx, cz)) ? Y.cityrubble : Y.cobble;
        else t = n + r * 0.35 > 0.86 ? Y.cityrubble : r < 0.22 ? Y.gravel : Y.cobble;
      } else if (k === SQUARE || k === QUAY) t = r < 0.035 ? Y.cityrubble : Y.cobble;
      else if (k === PARK) t = n < 0.52 ? Y.mud : Y.heath;      // early March
      else if (k === RAIL) t = Y.gravel;
      else if (k === LANDMARK || k === PUBLIC) t = Y.cobble;
      else t = n < 0.50 ? (r < 0.22 ? Y.rubble : Y.cityrubble) : n < 0.60 ? Y.gravel : n < 0.72 ? Y.mud : r < 0.90 ? Y.cityrubble : Y.heath;
      T.type[g] = t;
      // the yards are heaps and hollows, never more than a tank climbs
      if (k === YARD && !CM._beside(K, N, cx, cz)) T.h[g] += (r * 0.12 + Math.max(0, clump(x, z, 2.3, 8) - 0.5) * 0.9) * (t === Y.rubble || t === Y.cityrubble ? 1 : 0.3);
    }
    C.areas.forEach(function (a) {
      if (!a.surf) return;
      for (var q = 0; q < N * N; q++) {
        if (!a.m[q] || (K[q] !== YARD && K[q] !== PARK)) continue;
        var ax = q % N, az = (q / N) | 0, gi = (az + off) * G + ax + off, u = clump(ax, az, 7, 5);
        if (a.surf === 'railyard') { T.type[gi] = u < 0.72 ? Y.gravel : u < 0.88 ? Y.ash : Y.cityrubble; T.h[gi] = C.h[q]; }
        else if (a.surf === 'garden') T.type[gi] = u < 0.3 ? Y.ploughed : u < 0.62 ? Y.roughgrass : Y.drygrass;
      }
    });
    // the river keeps its own level under the quays (`Terrain.refreshWaterFlag` would take it from the banks)
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  };
  /** THE GROUND AS IT IS DRAWN (Landmarks122.groundAt): under a bridge's deck or a ramp `heightAt` is the road on top, and a pavement
   *  laid by it climbs the ramp like a plank. */
  function GA(T, x, z) { var L = window.Landmarks122; return L && L.groundAt ? L.groundAt(T, x, z) : T.heightAt(x, z); }
  /** beside a street, a house, a public building or a landmark: such ground stays level, so a wall's foot, a doorstep and
   *  the road meet it */
  CM._beside = function (K, N, x, z) { for (var e = 0; e < 4; e++) { var a = x + ED[e][0], b = z + ED[e][1]; if (a >= 0 && b >= 0 && a < N && b < N) { var k = K[b * N + a]; if (k === BLOCK || k === PUBLIC || k === LANDMARK || k === STREET || k === SQUARE) return true; } } return false; };
  CM._edge = function (K, N, x, z) { for (var e = 0; e < 4; e++) { var a = x + ED[e][0], b = z + ED[e][1]; if (a >= 0 && b >= 0 && a < N && b < N) { var k = K[b * N + a]; if (k === BLOCK || k === YARD) return true; } } return false; };

  // ---- the houses -----------------------------------------------------------
  /** One terraced house in its state. 0 roofed · 1 burnt shell: every wall up, the roof gone, floors burnt through ·
   *  2 the front stands: the back and the party walls broken down · 3 stump: a storey or two, ragged · 4 heap: rubble */
  CM.house = function (S, h, off, r) {
    var x = h.x + off, z = h.z + off, w = h.w, d = h.d, st = h.st, L, e, a, b, i;
    var f = h.f, M = window.Structures, mat = h.m === 1 ? M.M_STONE : h.m === 2 ? M.M_CONCRETE : M.M_BRICK, ridge = ((h.e & 1) === 0) !== !!h.g ? 'x' : 'z', plaster = h.m !== 2 && hsh(x, z, 33) < 0.84;
    // the fronts and backs of a Cologne house are half a metre of masonry under plaster (M_STONE), its party walls bare brick
    if (plaster) mat = M.M_STONE;
    // half the burnt houses were built with iron and concrete floors, which stand; timber floors burnt through
    var fire = r() < 0.5, fm = !st ? M.M_WOOD : fire ? M.M_CONCRETE : M.M_PLANK, T = S.terrain;
    S.build({ gx: x, gz: z, w: w, d: d, preset: 'townhouse', mat: mat, floorMat: fm, floors: f, seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0,
      roof: st === 0 ? 'gable' : 'none', ridge: ridge, doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: st === 0 ? 0.05 : 0, look: CM._look(h, st, x, z), stairMat: st ? M.M_STONE : M.M_WOOD });
    if (plaster) for (L = 0; L < f; L++) for (b = z; b < z + d; b++) for (a = x; a < x + w; a++) for (e = (h.e + 1) & 1; e < 4; e += 2) {
      var px = a + ED[e][0], pz = b + ED[e][1]; if (px >= x && px < x + w && pz >= z && pz < z + d) continue;
      i = S.li(a, b, L) * 4 + e; if (S.wallM[i]) S.setWall(a, b, L, e, M.M_BRICK, S.wallK[i] & 7);
    }
    if (!st) return;
    var top = f - 1, back = (h.e + 2) & 3;
    for (b = z; b < z + d; b++) for (a = x; a < x + w; a++) if (r() < 0.85) T.type[b * GRID + a] = r() < 0.3 ? TYPE.rubble : TYPE.cityrubble;
    for (L = 0; L < f; L++) for (b = z; b < z + d; b++) for (a = x; a < x + w; a++) {
      i = S.li(a, b, L); if (S.feat[i]) S.featH[i] = 50;
      // floors: gone the higher they are, never the landing of a stair
      if (L > 0 && S.floorM[i] && !S.portalDown(a, b, L)) {
        var gone = st === 1 ? (fire ? 0.10 + 0.16 * L : 0.26 + 0.24 * L) : st === 2 ? 0.40 + 0.22 * L : 0.5;
        if (r() < gone) S.setFloor(a, b, L, 0); else S.floorH[i] = 34 + r() * 40;      // black with soot and ash
      } else if (L > 0 && S.floorM[i]) S.floorH[i] = 44 + r() * 40;
      for (e = 0; e < 4; e++) {
        var m = S.wallM[i * 4 + e]; if (!m) continue;
        var ax = a + ED[e][0], bz = b + ED[e][1], out = ax < x || ax >= x + w || bz < z || bz >= z + d;
        if (!out) continue;
        var kind = S.wallK[i * 4 + e] & 7, broken = 0;
        if (st === 1) broken = L === top ? 0.12 : 0;
        else if (st === 2) broken = e === h.e ? (L === top ? 0.14 : 0) : e === back ? (L === 0 ? 0.12 : 0.5 + 0.2 * L) : (L === 0 ? 0.03 : 0.16 * L + (Math.abs((h.e & 1) ? a - (h.e === 1 ? x + w - 1 : x) : b - (h.e === 2 ? z + d - 1 : z)) * 0.3));
        else broken = L === top ? 0.42 : 0.12;
        if (r() < broken) {
          if (L === 0) { S.setWall(a, b, L, e, m, M.K_RUBBLE); S.wallH[i * 4 + e] = 110; } else S.setWall(a, b, L, e, 0, 0);
        } else if (kind !== M.K_RUBBLE) CM._hp(S, a, b, L, e, 138 + r() * 26);            // scorched, no glass, no shutters
      }
    }
    // nothing hangs in the air: a wall with no wall under it comes down with the rest
    for (L = 1; L < f; L++) for (b = z; b < z + d; b++) for (a = x; a < x + w; a++) for (e = 0; e < 4; e++) {
      i = S.li(a, b, L) * 4 + e; if (!S.wallM[i]) continue;
      var u = S.li(a, b, L - 1) * 4 + e;
      if (!S.wallM[u] || (S.wallK[u] & 7) === M.K_RUBBLE) S.setWall(a, b, L, e, 0, 0);
    }
    // the gable walls outlived the roofs: brick triangles over the party walls (or over the street, where the old town's
    // houses stood gable-on), one storey above the top one, as broken as the rest
    if (st < 3 && f < M.LEVELS) for (var g = 0; g < 2; g++) {
      if (r() < (st === 1 ? 0.30 : 0.45)) continue;
      var ge = ridge === 'x' ? (g ? 1 : 3) : (g ? 2 : 0), n = ridge === 'x' ? d : w;
      for (var c = 0; c < n; c++) {
        a = ridge === 'x' ? (g ? x + w - 1 : x) : x + c; b = ridge === 'x' ? z + c : (g ? z + d - 1 : z);
        var under = S.li(a, b, f - 1) * 4 + ge, at = S.li(a, b, f) * 4 + ge; if (!S.wallM[under] || (S.wallK[under] & 7) === M.K_RUBBLE || S.wallM[at]) continue;
        S.setWall(a, b, f, ge, S.wallM[under], M.K_SOLID); CM._hp(S, a, b, f, ge, 120 + r() * 40);
        var hs = [0, 0, 0, 0]; for (var q = 0; q < 4; q++) { var t = (c + (q + 0.5) / 4) / n, v = 1 - Math.abs(t * 2 - 1); hs[q] = Math.max(0, Math.min(2, Math.round(v * 2.3 - (r() < 0.25 ? 1 : 0)))); }
        CM._tops(S, a, b, f, ge, hs);
      }
    }
    if (f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + w - 1, z + d - 1, f, {});
  };
  /** A house's colours (`WALL_LOOK` in structures.js: brick by 9, stone by 6). */
  CM._look = function (h, st, x, z) {
    // the plaster: cream, grey, ochre grey, pale, dark grey (`WALL_LOOK.stone` 1-5), and the brick beside it (`.brick` 1-3),
    // which one number carries as v mod 6 and v mod 9
    var u = hsh(x, z, 31), v = hsh(x, z, 32), a = u < 0.26 ? 1 : u < 0.48 ? 2 : u < 0.74 ? 3 : u < 0.90 ? 4 : 5, b = [3, 1, 2, 3, 1, 2][a], q = 0; while (q % 6 !== a || q % 9 !== b) q++;
    return q + 18 * (1 + ((v * 97) | 0) % 12);
  };
  /** the strength of a wall, on both of its addresses */
  CM._hp = function (S, a, b, L, e, v) { var i = S.li(a, b, L) * 4 + e, na = a + ED[e][0], nb = b + ED[e][1]; S.wallH[i] = v; if (na >= 0 && nb >= 0 && na < GRID && nb < GRID) { var j = S.li(na, nb, L) * 4 + ((e + 2) & 3); if (S.wallM[j]) S.wallH[j] = v; } };
  /** A BROKEN TOP: a panel kept to 0, 1 or 2 half-storeys in each of its four columns (`hs`, along the edge from its
   *  start), by the same bits a shell sets (`wallHole`), so a round, an eye and the drawing agree. All gone: no wall. */
  CM._tops = function (S, a, b, L, e, hs) {
    var bits = 0; for (var c = 0; c < 4; c++) { if (hs[c] < 2) bits |= 1 << (4 + c); if (hs[c] < 1) bits |= 1 << c; }
    if (bits === 255) { S.setWall(a, b, L, e, 0, 0); return; }
    if (!S.wallHole) return; var na = a + ED[e][0], nb = b + ED[e][1]; S.wallHole[S.li(a, b, L) * 4 + e] = bits;
    if (na >= 0 && nb >= 0 && na < GRID && nb < GRID) { var j = S.li(na, nb, L) * 4 + ((e + 2) & 3); if (S.wallM[j]) S.wallHole[j] = bits; }
    S.markDirty(a, b);
  };
  /** The skyline of every shell, after the party walls are settled: its top storey ends in a ragged line that runs on
   *  from panel to panel. `share` of the panels, never the ground floor. */
  CM.skyline = function (S, cells, r, share) {
    var M = window.Structures, h = 2;
    for (var i = 0; i < cells.length; i += 2) for (var e = 0; e < 4; e++) {
      var a = cells[i], b = cells[i + 1], L = M.LEVELS - 1; while (L > 0 && !S.wallM[S.li(a, b, L) * 4 + e]) L--;
      var q = S.li(a, b, L) * 4 + e; if (L < 1 || !S.wallM[q] || (S.wallK[q] & 7) === M.K_RUBBLE || S.wallHole[q] || S.wallH[q] > 200 || r() > share) continue;
      if (S.roofM[S.li(a, b, L)]) continue;
      var hs = []; for (var c = 0; c < 4; c++) { h = Math.max(0, Math.min(2, h + (r() < 0.34 ? -1 : r() < 0.5 ? 1 : 0))); hs.push(h); }
      if (hs[0] + hs[1] + hs[2] + hs[3] === 8) hs[(r() * 4) | 0] = 1;
      CM._tops(S, a, b, L, e, hs);
    }
  };

  /** NO WINDOW LOOKS INTO THE NEXT HOUSE (as `Structures._buildBlock` does for its own): blank every storey of a wall
   *  between two houses, and keep one door between neighbours shut where the next house has no floor to step on. */
  CM.partyWalls = function (S, list, off) {
    var M = window.Structures, G = GRID;
    list.forEach(function (h) {
      if (h.st === 4) return;
      for (var b = h.z + off; b < h.z + off + h.d; b++) for (var a = h.x + off; a < h.x + off + h.w; a++) for (var e = 0; e < 4; e++) {
        var ax = a + ED[e][0], bz = b + ED[e][1];
        if (ax >= h.x + off && ax < h.x + off + h.w && bz >= h.z + off && bz < h.z + off + h.d) continue;
        if (ax < 0 || bz < 0 || ax >= G || bz >= G) continue;
        var j = bz * G + ax; if (!S.mask[j] || !S.bid[j]) continue;
        for (var L = 0; L < h.f; L++) { var i = S.li(a, b, L) * 4 + e; if (S.wallM[i] && (S.wallK[i] & 7) === M.K_WINDOW) { var hp = S.wallH[i]; S.setWall(a, b, L, e, S.wallM[i], M.K_SOLID); S.wallH[i] = hp; } }
      }
    });
  };

  /** NOTHING HANGS IN THE AIR, once every house is up: a neighbour laid later can have taken the storey under a shared
   *  wall. From the bottom up, a panel with no wall under it (or only a heap) falls. */
  CM.settle = function (S, K, N, off) {
    var M = window.Structures, G = GRID, LV = M.LEVELS, n = 0;
    for (var L = 1; L < LV; L++) for (var z = 1; z < G - 1; z++) for (var x = 1; x < G - 1; x++) {
      var c = z * G + x; if (!S.mask[c] || (S.skip118 && S.skip118[c])) continue; var kx = x - off, kz = z - off; if (kx >= 0 && kz >= 0 && kx < N && kz < N && K[kz * N + kx] === LANDMARK) continue;
      for (var e = 0; e < 4; e++) { var i = (L * G * G + c) * 4 + e; if (!S.wallM[i]) continue; var u = ((L - 1) * G * G + c) * 4 + e; if (S.wallM[u] && (S.wallK[u] & 7) !== M.K_RUBBLE) continue; S.setWall(x, z, L, e, 0, 0); n++; }
    }
    return n;
  };

  // ---- public buildings, from their own outlines ------------------------------
  CM.publicOne = function (S, p, off, r) {
    var M = window.Structures, mat = { stone: M.M_STONE, brick: M.M_BRICK, concrete: M.M_CONCRETE }[p.mat] || M.M_STONE, f = Math.min(p.f, M.LEVELS), G = GRID;
    var cells = [], on = {}, i, L, e, x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1;
    for (i = 0; i < p.runs.length; i += 3) for (var k = 0; k < p.runs[i + 2]; k++) {
      var gx = p.runs[i + 1] + k + off, gz = p.runs[i] + off; if (gx < 1 || gz < 1 || gx > G - 2 || gz > G - 2) continue;
      cells.push(gx, gz); on[gz * G + gx] = 1; x0 = Math.min(x0, gx); x1 = Math.max(x1, gx); z0 = Math.min(z0, gz); z1 = Math.max(z1, gz);
    }
    if (cells.length < 4) return;
    S._ensure(); S.any = true;
    var hall = {}; if (p.hall) for (i = 0; i < p.hall.length; i += 2) hall[(p.hall[i + 1] + off) * G + p.hall[i] + off] = 1;
    var bid = 1 + ((x0 * 7919 + z0 * 104729) >>> 0) % 255, by = S.terrain.height(cells[0], cells[1]) * HSCALE, look = 0;
    for (i = 0; i < cells.length; i += 2) { var q = cells[i + 1] * G + cells[i]; S.mask[q] = 1; S.baseY[q] = by; S.bid[q] = bid; S.look[q] = look; }
    var rooms = p.plan === 'rooms' || p.plan === 'station', nave = p.plan === 'nave', st = p.state, dmg = st === 'light' ? 0 : st === 'gutted' ? 1 : 2;
    var doors = 0, per = [], a, b, c2;
    // the shell
    for (i = 0; i < cells.length; i += 2) for (e = 0; e < 4; e++) {
      a = cells[i]; b = cells[i + 1]; if (on[(b + ED[e][1]) * G + a + ED[e][0]]) continue;
      per.push(a, b, e);
      var corner = !on[(b + ED[(e + 1) & 3][1]) * G + a + ED[(e + 1) & 3][0]] || !on[(b + ED[(e + 3) & 3][1]) * G + a + ED[(e + 3) & 3][0]];
      for (L = 0; L < f; L++) {
        var kind = nave ? (L >= 1 && !corner ? M.K_WINDOW : M.K_SOLID) : (corner && r() < 0.5 ? M.K_SOLID : M.K_WINDOW);
        S.setWall(a, b, L, e, mat, kind);
        if (dmg) S.wallH[S.li(a, b, L) * 4 + e] = 110 + r() * 50;
      }
    }
    // doors: one every nine cells of wall, on a front that opens onto a street or a square first
    var n = per.length / 3, want = Math.max(2, Math.round(n / 9)), step = Math.max(1, Math.floor(n / want));
    for (var o = 0; o < n && doors < want; o++) {
      var t = ((o * step + (o / want | 0)) % n) * 3; a = per[t]; b = per[t + 1]; e = per[t + 2]; var na = a + ED[e][0], nb = b + ED[e][1];
      if (S.mask[nb * G + na] && S.bid[nb * G + na]) continue;
      if (Math.abs(S.terrain.height(na, nb) - S.terrain.height(a, b)) > 1.6) continue;
      S.setWall(a, b, 0, e, mat, p.plan === 'station' && hall[b * G + a] ? M.K_ARCH : M.K_DOOR); doors++;
    }
    // floors, and rooms of four or five cells with a door in every wall
    if (rooms) {
      for (L = 1; L < f; L++) for (i = 0; i < cells.length; i += 2) {
        a = cells[i]; b = cells[i + 1]; if (hall[b * G + a]) continue;
        if (dmg && r() < (dmg === 1 ? 0.10 : 0.14) * L) continue;
        S.setFloor(a, b, L, mat === M.M_CONCRETE ? M.M_CONCRETE : dmg ? M.M_STONE : M.M_WOOD); if (dmg) S.floorH[S.li(a, b, L)] = 40 + r() * 45;
      }
      var RM = 5, bx = (x0 + (h0(p.name) % RM)) | 0, bz = (z0 + (h0(p.name) >> 3) % RM) | 0;
      for (i = 0; i < cells.length; i += 2) for (c2 = 1; c2 <= 2; c2++) {
        a = cells[i]; b = cells[i + 1]; var v = c2 === 1 ? a - bx : b - bz; if (((v % RM) + RM) % RM !== RM - 1) continue;
        var na2 = a + ED[c2][0], nb2 = b + ED[c2][1]; if (!on[nb2 * G + na2]) continue;
        if (hall[b * G + a] && hall[nb2 * G + na2]) continue;
        var along = c2 === 1 ? b - bz : a - bx, dr = ((along % RM) + RM) % RM === 2;
        for (L = 0; L < f; L++) { if (dmg === 2 && L > 0 && r() < 0.3) continue; S.setWall(a, b, L, c2, mat, dr || hall[b * G + a] || hall[nb2 * G + na2] ? M.K_DOOR : M.K_SOLID); }
      }
      if (f > 1) CM._stairs(S, cells, on, hall, f, x0, z0, x1, z1);
    }
    // the roof: a hip over what still has one; a roofless shell keeps ragged tops
    if (dmg < 2) CM._roof(S, cells, on, f, p.mat === 'concrete' ? 'flat' : 'hip', dmg === 1 ? 0.55 : 0.04, r);
    if (dmg) for (i = 0; i < per.length; i += 3) if (r() < (dmg === 2 ? 0.26 : 0.14)) {
      a = per[i]; b = per[i + 1]; e = per[i + 2]; L = f - 1;
      if (L > 0 && r() < 0.5) { S.setWall(a, b, L, e, mat, M.K_RUBBLE); S.wallH[S.li(a, b, L) * 4 + e] = 110; } else if (L > 0) S.setWall(a, b, L, e, 0, 0);
    }
    if (dmg) CM.skyline(S, cells, r, dmg === 2 ? 0.55 : 0.3);
    if (dmg) for (i = 0; i < cells.length; i += 2) if (r() < (dmg === 2 ? 0.75 : 0.35)) S.terrain.type[cells[i + 1] * G + cells[i]] = TYPE.cityrubble;
    if (rooms && f > 1 && S._ensureUpward) S._ensureUpward(x0, z0, x1, z1, f, {});
  };
  function h0(s) { var h = 7; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0xffff; return h; }
  /** A flight per storey, in the same well: the first place where the foot, the flight and the landing are one straight
   *  run of three cells with no wall between them. */
  CM._stairs = function (S, cells, on, hall, f, x0, z0, x1, z1) {
    var M = window.Structures, G = GRID, made = 0, want = 1 + (cells.length > 160 ? 1 : 0) + (cells.length > 400 ? 1 : 0), used = [];
    for (var i = 0; i < cells.length && made < want; i += 2) for (var e = 0; e < 4; e++) {
      var a = cells[i], b = cells[i + 1], d = ED[e], fx = a - d[0], fz = b - d[1], lx = a + d[0], lz = b + d[1];
      if (!on[fz * G + fx] || !on[lz * G + lx] || hall[b * G + a] || hall[lz * G + lx] || hall[fz * G + fx]) continue;
      var free = true; for (var q = 0; q < used.length; q += 2) if (Math.abs(used[q] - a) + Math.abs(used[q + 1] - b) < 14) free = false;
      for (var c = 0; c < 4 && free; c++) if (!on[(b + ED[c][1]) * G + a + ED[c][0]]) { if (S.wallKind(a, b, 0, c) === M.K_DOOR) free = false; }
      if (!free || S.wallMat(a, b, 0, e) || S.wallMat(a, b, 0, (e + 2) & 3)) continue;
      for (var L = 0; L < f - 1; L++) {
        S.setFeature(a, b, L, M.F_STAIR, e, M.P_SINGLE, M.M_WOOD); S.setFloor(a, b, L + 1, 0); S.setWall(a, b, L, e, 0, 0); S.setWall(a, b, L + 1, e, 0, 0);
        S.setWall(a, b, L, (e + 2) & 3, 0, 0); S.setFloor(lx, lz, L + 1, M.M_WOOD);
      }
      used.push(a, b); made++; break;
    }
  };
  CM._roof = function (S, cells, on, f, style, gone, r) {
    var M = window.Structures, G = GRID, dist = {}, q = [], i, e, a, b;
    for (i = 0; i < cells.length; i += 2) for (e = 0; e < 4; e++) { a = cells[i]; b = cells[i + 1]; if (!on[(b + ED[e][1]) * G + a + ED[e][0]]) { var k = b * G + a; if (dist[k] === undefined) { dist[k] = [0, e]; q.push(k); } } }
    for (i = 0; i < q.length; i++) for (e = 0; e < 4; e++) { var n = q[i] + ED[e][1] * G + ED[e][0]; if (on[n] && dist[n] === undefined) { dist[n] = [dist[q[i]][0] + 1, dist[q[i]][1]]; q.push(n); } }
    // Each cell lies `dist` courses up and falls toward its nearest wall. Over an ODD depth nothing meets the middle row from the other side:
    // its upper end stood open over the course behind it, a slot the whole length of the building. So a cell takes, at its own height, the one
    // of the six shapes (four slopes, two ridges) that leaves the least open against the roofs beside it; no dice, and nothing else changes.
    var at = function (s, h, u, v) { return h + (s === 1 ? v : s === 3 ? 1 - v : s === 2 ? 1 - u : s === 4 ? u : s === 5 ? Math.min(v, 1 - v) : Math.min(u, 1 - u)); }, kept = {}, left = [], turn;
    for (i = 0; i < q.length; i++) if (r() >= gone) { left.push(q[i]); kept[q[i]] = [1 + dist[q[i]][1], Math.min(4, dist[q[i]][0])]; }
    var gap = function (k, s) { var h = kept[k][1], sum = 0; for (e = 0; e < 4; e++) { var n = k + ED[e][1] * G + ED[e][0], o = kept[n]; if (!o && on[n]) continue;
      for (var t = 0.1; t < 1; t += 0.2) { var u = e === 1 ? 1 : e === 3 ? 0 : t, v = e === 2 ? 1 : e === 0 ? 0 : t, mine = at(s, h, u, v); sum += o ? Math.abs(mine - at(o[0], o[1], e & 1 ? 1 - u : u, e & 1 ? v : 1 - v)) : s < 5 && ((e + 2) & 3) === s - 1 ? mine : 0; } } return sum; };
    if (style !== 'flat') for (turn = 0; turn < 4; turn++) for (i = 0; i < left.length; i++) { var c = kept[left[i]], was = gap(left[i], c[0]) - 0.01, best = c[0]; if (was > 0) for (var s = 1; s < 7; s++) { var now = gap(left[i], s); if (now < was) { was = now - 0.01; best = s; } } c[0] = best; }
    for (i = 0; i < left.length; i++) { a = left[i] % G; b = (left[i] / G) | 0; if (style === 'flat') S.setRoof(a, b, f - 1, M.M_CONCRETE, M.R_FLAT, 0); else S.setRoof(a, b, f - 1, M.M_TILE, kept[left[i]][0], kept[left[i]][1]); }
  };

  /** EVERY ROOM HAS A WAY IN. The city is flooded as a man walks (the climb, walls, doors, stairs) from its streets; a
   *  ground-floor room the flood cannot enter gets a door from reached ground beside it, an upper floor it cannot climb to a
   *  ladder from the reached room under it, and the flood goes on from there. `CM.opened` counts what it had to add. */
  CM.access = function (S, T, start) {
    var G = GRID, N2 = G * G, M = window.Structures, LV = M.LEVELS, seen = new Uint8Array(N2 * LV), q = new Int32Array(N2 * LV), h = 0, t = 0, i, e, L, x, z, a, b, n, climb = 2.1, doors = 0, ladders = 0;
    var pass = []; for (i = 0; i < TYPE_DEF.length; i++) pass[i] = TYPE_DEF[i].passable;
    function push(k) { if (!seen[k]) { seen[k] = 1; q[t++] = k; } }
    function run() {
      while (h < t) {
        var k = q[h++]; L = (k / N2) | 0; var c = k - L * N2; x = c % G; z = (c / G) | 0;
        for (e = 0; e < 4; e++) { a = x + ED[e][0]; b = z + ED[e][1]; if (a < 0 || b < 0 || a >= G || b >= G) continue; n = b * G + a; if (seen[n + L * N2]) continue;
          if (L ? !S.standable(a, b, L) : !pass[T.type[n]] || Math.abs(T.h[n] - T.h[c]) > climb) continue; if (S.canCross(x, z, L, ED[e][0], ED[e][1])) push(n + L * N2); }
        if (S.mask[c]) { var p = S.portalUp(x, z, L); if (p && p.L < LV) push(p.L * N2 + p.z * G + p.x); p = S.portalDown(x, z, L);
          // (not down a ladder, `ladder122`: a ground-floor room that can only be entered from above still gets its street door)
          if (p && p.L >= 0 && (p.x !== x || p.z !== z)) push(p.L * N2 + p.z * G + p.x); }
      }
    }
    start.forEach(function (s) { push(s); }); run();
    for (var round = 0; round < 6; round++) {
      var before = t;
      for (i = 0; i < N2; i++) if (S.mask[i] && S.bid[i] && !seen[i] && pass[T.type[i]]) { x = i % G; z = (i / G) | 0;
        for (e = 0; e < 4; e++) { a = x + ED[e][0]; b = z + ED[e][1]; if (a < 0 || b < 0 || a >= G || b >= G) continue; n = b * G + a; if (!seen[n] || Math.abs(T.h[n] - T.h[i]) > climb) continue;
          var m = S.wallMat(x, z, 0, e); if (!m) continue; var hp = S.wallH[i * 4 + e]; S.setWall(x, z, 0, e, m, M.K_DOOR); CM._hp(S, x, z, 0, e, hp); doors++; push(i); run(); break; } }
      for (L = 1; L < LV; L++) for (i = 0; i < N2; i++) if (S.mask[i] && !seen[L * N2 + i] && seen[(L - 1) * N2 + i] && S.bid[i]) { x = i % G; z = (i / G) | 0;
        if (!S.standable(x, z, L) || S.feat[(L - 1) * N2 + i]) continue; S.setFeature(x, z, L - 1, M.F_LADDER, 0, M.P_SINGLE, M.M_WOOD); ladders++; push(L * N2 + i); run(); }
      if (t === before) break;
    }
    CM.opened = { doors: doors, ladders: ladders, cells: t }; return seen;
  };

  // ---- trees, wreckage, barricades ----------------------------------------------
  CM.dress = function (c, C, off) {
    var N = C.N, K = C.kind, r = c.rng, S = c.STR, x, z, i, M = window.Structures;
    // never in a doorway: a prop on the step shuts the house
    var put = function (a, b, t) { a += off; b += off; if (S && S.mask[b * c.G + a]) for (var e = 0; e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return; } c.put(a, b, t); };
    C.areas.forEach(function (a) {
      if (!a.trees) return;
      for (var q = 0; q < N * N; q++) if (a.m[q]) {
        var ax = q % N, az = (q / N) | 0;
        if (a.trees === 'rim') { if (K[q] === SQUARE && (ax + az) % 2 === 0 && (!a.m[q - 1] || !a.m[q + 1] || !a.m[q - N] || !a.m[q + N]) && r() < 0.75) put(ax, az, 'deadtree'); }
        else if (a.trees === 'rows') { if (K[q] === SQUARE && ax % 4 === 0 && az % 3 === 0 && r() < 0.6) put(ax, az, 'deadtree'); }
        else if (K[q] === PARK && r() < a.trees) put(ax, az, 'deadtree');
      }
    });
    // (a prop is drawn whole at any distance: a rubble heap 330 triangles, a car wreck 4,650. One heap in two carries one.)
    for (i = 0; i < CM.heapProps.length; i += 2) if (hsh(CM.heapProps[i], CM.heapProps[i + 1], 12) < 0.5) put(CM.heapProps[i], CM.heapProps[i + 1], 'rubble');
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; var k = K[i], u = hsh(x, z, 9);
      if (k === YARD) { if (u < 0.013) put(x, z, 'rubble'); else if (u < 0.017) put(x, z, 'deadtree'); else if (u < 0.023) put(x, z, 'brickwall'); else if (u < 0.025) put(x, z, 'crate'); }
      else if (k === STREET && !C.main[i]) { if (u < 0.010) put(x, z, 'rubble'); else if (u < 0.0112) put(x, z, 'wreckedcar'); else if (u < 0.0127) put(x, z, 'cart'); }
      else if (k === STREET && CM._edge(K, N, x, z)) { if (u < 0.0045) put(x, z, 'wreckedcar'); else if (u < 0.011) put(x, z, 'rubble'); }
      else if (k === QUAY) { if (u < 0.006) put(x, z, 'crate'); else if (u < 0.018 && K[i + 1] !== WATER) put(x, z, 'deadtree'); }
    }
  };

  /** RESTART KEEPS THE RUINS. A battle's snapshot (`Structures.serialize`) holds what a wall is made of and its kind, not its shell holes nor what is left of it, and laying it back (`load`) clears the far level with
   *  the rest: a city begun again stood with every torn wall whole, in full detail to the horizon, its edge a cliff. A city's snapshot carries the scars as well (panel, holes and breach, hit points, one after another),
   *  and `load` lays them, and arms the far level if this is still the city that is laid, before anything is built. Every other map is saved and laid as it was. The same for a saved file and the editor's undo. */
  CM.keep = function (P) {
    if (!P || P._keep122 || !P.serialize || !P.load) return; P._keep122 = true; var ser = P.serialize, load = P.load;
    P.serialize = function () {
      var d = ser.apply(this, arguments), q, i; if (!d || !CM.live || !window.game || !game.mapDef || game.mapDef.city122 !== CM.live.key) return d;
      for (q = [], i = 0; i < this.wallM.length; i++) if (this.wallM[i] && (this.wallHole[i] || this.wallH[i] < 255 || this.wallK[i] & 8)) q.push(i, this.wallHole[i] | (this.wallK[i] & 8) << 5, this.wallH[i]);
      d.scars122 = q; d.city122 = CM.live.key; d.grid122 = GRID; return d;
    };
    P.load = function (data, off) {
      var S = this, q = data && data.scars122; if (!q || data.grid122 !== GRID || off) return load.apply(S, arguments);
      S.flush = function () {
        delete S.flush; for (var k = 0; k < q.length; k += 3) { var i = q[k]; if (S.wallM[i]) { S.wallHole[i] = q[k + 1] & 255; if (q[k + 1] & 256) S.wallK[i] |= 8; S.wallH[i] = q[k + 2]; } }
        if (S.resize && CM.lodOn() && CM.live && CM.live.key === data.city122) CM.lod.arm(S); return S.flush.apply(S, arguments);
      };
      try { return load.apply(S, arguments); } finally { delete S.flush; }
    };
  };

  /** A data file that did not come is asked for once more when the page has loaded, before anybody picks its map. Returns the cities asked for. */
  CM.again = function () {
    var L = [], Q = document.querySelectorAll('script[src*="122.data.js"]'), i, m, s;
    for (i = 0; i < Q.length; i++) if ((m = /maps\/(\w+)122\.data\.js/.exec(Q[i].getAttribute('src'))) && !(window.CITY_DATA122 && window.CITY_DATA122[m[1]])) { L.push(m[1]); s = document.createElement('script'); s.src = 'assets/maps/' + m[1] + '122.data.js?again=1'; document.head.appendChild(s); }
    if (L.length) console.warn('city data asked for again: ' + L.join(', '));
    return L;
  };
  if (typeof window.addEventListener === 'function') window.addEventListener('load', function () { CM.again(); });

  /** A CITY MAP'S terrain(): see the head of the file. `opts`: { dress(c, C, off) } for the city's own touches. */
  CM.lay = function (c, key, opts) {
    var C = CM.open(key), S = c.STR; opts = opts || {};
    if (!C) {      // …and he is told: without its data the city is an empty plain, and the battle opened on it without a word (INTEGRATE2)
      console.warn('city map "' + key + '": no data (assets/maps/' + key + '122.data.js, built by tools/citymap122)');
      var ui = window.game && window.game.ui; if (ui && ui.toast) { ui.toast('The ground of this map could not be loaded. Check the connection, reload the page and start the battle again.', 'bad'); ui.toastT = 12; }
      return;
    }
    CM.THIN = opts.thin || 0; var off = Math.max(0, Math.floor((c.G - C.N) / 2)); CM.live = { key: key, C: C, off: off, edge: opts.edge || null }; if (S) CM.keep(Object.getPrototypeOf(S));
    CM.ground(c, C, off);
    if (S) {
      var r = rng(1945 + C.N), t = CM.times = {}, p0 = performance.now();
      if (S.resize && CM.lodOn()) CM.lod.arm(S);
      C.D.publics.forEach(function (p) { CM.publicOne(S, p, off, r); });
      t.publics = performance.now() - p0; p0 = performance.now();
      CM.viaduct(c, S, C, off);
      C.houses.forEach(function (h) { if (h.st < 4) CM.house(S, h, off, r); });
      t.houses = performance.now() - p0; p0 = performance.now();
      CM.partyWalls(S, C.houses, off); t.fell = CM.settle(S, C.kind, C.N, off);
      C.houses.forEach(function (h) { if (h.st === 0 || h.st > 3) return; var q = []; for (var b = 0; b < h.d; b++) for (var a = 0; a < h.w; a++) q.push(h.x + off + a, h.z + off + b); CM.skyline(S, q, r, h.st === 1 ? 0.55 : 0.8); });
      t.party = performance.now() - p0;
    }
    CM.heaps(c, C, off); if (S) CM.times.line = CM.line(S, C, off);
    C.D.landmarks.forEach(function (q) {
      if (!c.landmark || !window.Landmarks122 || !window.Landmarks122.REG[q.id]) return;
      try { c.landmark(q.id, q.x + off, q.z + off, q.opts || {}); } catch (e) { console.warn('city map: landmark ' + q.id + ': ' + e.message); }
    });
    // the burnt tenement fronts of the main streets
    if (c.landmark && window.Landmarks122 && window.Landmarks122.REG.block5) (C.D.fronts || []).forEach(function (q, n) {
      var alongX = q[4] === 0 || q[4] === 2, u = hsh(q[0], q[1], 41);
      try { c.landmark('block5', q[0] + off + q[2] / 2, q[1] + off + q[3] / 2, { w: alongX ? q[2] : q[3], d: alongX ? q[3] : q[2], rot: [2, 3, 0, 1][q[4]], floors: u < 0.3 ? 4 : 5, ruin: 0.55 + 0.35 * hsh(q[0], q[1], 42), seed: (q[0] * 31 + q[1] * 17) & 1023 }); } catch (e) { if (!n) console.warn('city map: tenement front: ' + e.message); }
    });
    if (S) { var a0 = performance.now(), start = []; for (var i = 0; i < C.N * C.N; i++) if (C.kind[i] === STREET && C.main[i]) { start.push((((i / C.N) | 0) + off) * c.G + i % C.N + off); if (start.length > 400) break; } CM.access(S, c.T, start); if (CM.times) CM.times.access = performance.now() - a0; }
    CM.dress(c, C, off); if (opts.trams) CM.trams(c, C, off, opts.trams); CM.live.craters = CM.bombs(c, C, off, opts.bombs || 0); if (opts.dress) opts.dress(c, C, off);
  };
  /** THE RAISED LINE: brick retaining walls where the track bed stands a storey or more over the ground beside it, with a
   *  stair's gap here and there, and a deck of girders over each street that passes beneath (a floor two storeys up). */
  CM.viaduct = function (c, S, C, off) {
    var M = window.Structures, N = C.N, K = C.kind, T = c.T, G = c.G, n = 0, x, z, e, i;
    S._ensure(); S.any = true;
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; if (K[i] !== RAIL) continue; var gh = T.h[(z + off) * G + x + off];
      for (e = 0; e < 4; e++) {
        var ax = x + ED[e][0], az = z + ED[e][1], k = K[az * N + ax]; if (k === RAIL || k === WATER || k === LANDMARK || k === PUBLIC) continue;
        var dh = gh - T.h[(az + off) * G + ax + off]; if (dh < 0.9) continue; n++;
        if (n % 26 === 0) continue;                                                          // a stair: men climb here, vehicles do not
        for (var L = 0; L < Math.min(3, Math.round(dh)); L++) S.setWall(ax + off, az + off, L, (e + 2) & 3, M.M_BRICK, M.K_SOLID);
      }
    }
    for (z = 2; z < N - 2; z++) for (x = 2; x < N - 2; x++) {
      if (K[z * N + x] !== STREET) continue; var a = 0, b = 0;
      for (i = 1; i < 6 && !a; i++) { if (K[z * N + x - i] === RAIL) a = 1; else if (K[z * N + x - i] !== STREET) break; } for (i = 1; i < 6 && a && !b; i++) { if (K[z * N + x + i] === RAIL) b = 1; else if (K[z * N + x + i] !== STREET) break; }
      if (!(a && b)) { a = b = 0; for (i = 1; i < 6 && !a; i++) { if (K[(z - i) * N + x] === RAIL) a = 1; else if (K[(z - i) * N + x] !== STREET) break; } for (i = 1; i < 6 && a && !b; i++) { if (K[(z + i) * N + x] === RAIL) b = 1; else if (K[(z + i) * N + x] !== STREET) break; } }
      if (a && b) { S.setFloor(x + off, z + off, 2, M.M_METAL); S.floorH[S.li(x + off, z + off, 2)] = 190; }
    }
  };
  /** A piece of standing front on the street edge `e` of an open cell: up to `max` storeys of it, windows and a doorway in it,
   *  its top broken; now and then the party wall behind it, stepping down. `p`: how likely. */
  CM.stub = function (S, x, z, e, max, p) {
    var M = window.Structures, u = hsh(x, z, 50 + e); if (u > p || S.wallMat(x, z, 0, e)) return 0; var c = z * GRID + x; if (S.bid[c]) return 0;
    S._ensure(); S.any = true; var n = Math.min(max, 1 + Math.floor(clump(x, z, 4, 12) * max * 0.999 * (0.7 + 0.6 * hsh(x, z, 51))));
    var v = CM._look({}, 1, x >> 1, z >> 1); S.look[c] = v;
    for (var L = 0; L < n; L++) { var k = hsh(x, z, 52 + L * 3 + e), kind = L ? (k < 0.8 ? M.K_WINDOW : M.K_SOLID) : k < 0.2 ? M.K_DOOR : k < 0.3 ? M.K_ARCH : k < 0.8 ? M.K_WINDOW : M.K_SOLID; S.setWall(x, z, L, e, M.M_STONE, kind); CM._hp(S, x, z, L, e, 138 + 26 * hsh(x, z, 60 + L)); }
    var hs = [], h = 1 + ((u * 7919) % 1 < 0.6 ? 1 : 0); for (var i = 0; i < 4; i++) { h = Math.max(n > 1 ? 0 : 1, Math.min(2, h + (hsh(x * 4 + i, z, 61 + e) < 0.4 ? -1 : hsh(x * 4 + i, z, 62 + e) < 0.5 ? 1 : 0))); hs.push(h); }
    if (hs[0] + hs[1] + hs[2] + hs[3] === 8) hs[((u * 97) | 0) & 3] = 1; CM._tops(S, x, z, n - 1, e, hs);
    if (hsh(x, z, 63) < 0.34) { var s = (e + 1) & 3; if (!S.wallMat(x, z, 0, s)) { var m = Math.max(1, n - 1); for (L = 0; L < m; L++) { S.setWall(x, z, L, s, M.M_BRICK, M.K_SOLID); CM._hp(S, x, z, L, s, 140); } CM._tops(S, x, z, m - 1, s, s === 1 || s === 2 ? [2, 2, 1, 1] : [1, 1, 2, 2]); } }
    return n;
  };
  /** THE STREET KEEPS ITS LINE: wherever a block meets a street and no house stands, the front's ground floor and what is left
   *  over it stand all the same, with gaps where a bomb or a bulldozer went through. */
  CM.line = function (S, C, off) {
    var K = C.kind, N = C.N, n = 0;
    for (var z = 1; z < N - 1; z++) for (var x = 1; x < N - 1; x++) if (K[z * N + x] === YARD) for (var e = 0; e < 4; e++) {
      var k = K[(z + ED[e][1]) * N + x + ED[e][0]]; if ((k === STREET || k === SQUARE) && !C.open[z * N + x]) n += CM.stub(S, x + off, z + off, e, 3, 0.80) ? 1 : 0;
    }
    return n;
  };
  /** a house that is a heap: rubble higher in its middle, a corner of the ground floor still up now and then */
  CM.heaps = function (c, C, off) {
    var T = c.T, G = c.G, S = c.STR, M = window.Structures, heapProps = CM.heapProps = [];
    C.houses.forEach(function (h) {
      if (h.st !== 4) return;
      for (var b = 0; b < h.d; b++) for (var a = 0; a < h.w; a++) {
        var x = h.x + off + a, z = h.z + off + b, u = hsh(x, z, 4), g = z * G + x; T.type[g] = u < 0.3 ? TYPE.rubble : TYPE.cityrubble;
        var deep = h.e === 0 ? b : h.e === 2 ? h.d - 1 - b : h.e === 3 ? a : h.w - 1 - a; T.h[g] += deep === 0 ? 0.04 + 0.08 * u : 0.24 + 0.6 * u;       // pushed back to the house line
      }
      for (b = 0; b < h.d; b++) for (a = 0; a < h.w; a++) if (hsh(h.x + a, h.z + b, 11) < 0.13) heapProps.push(h.x + a, h.z + b);
      if (S && !h.back) { var e = h.e, along = e === 0 || e === 2 ? h.w : h.d; for (var q = 0; q < along; q++) CM.stub(S, h.x + off + (e === 1 ? h.w - 1 : e === 3 ? 0 : q), h.z + off + (e === 2 ? h.d - 1 : e === 0 ? 0 : q), e, 1, 0.72); }
    });
  };
  /** STREET CARS LEFT AS ROADBLOCKS: `list` of [cell x, cell z, degrees from east, anticlockwise]. The simulation gets barricades
   *  in the cells the car stands in; the car itself is drawn at both levels (`_tram`). A lane stays open beside each. */
  CM.trams = function (c, C, off, list) {
    var V = CM.live; V.trams = {}; var CH = window.Structures ? window.Structures.CHUNK : 8;
    list.forEach(function (t) {
      var gx = t[0] + off, gz = t[1] + off, a = t[2] * Math.PI / 180, dx = Math.cos(a), dz = -Math.sin(a), x = cellCenter(gx) - TILE * 0.5, z = cellCenter(gz) - TILE * 0.5, seen = {};
      for (var u = -1.1; u <= 1.11; u += 0.55) { var cx = worldToCell(x + dx * u), cz = worldToCell(z + dz * u), k = cz * c.G + cx; if (!seen[k]) { seen[k] = 1; c.put(cx, cz, 'barricade'); } }
      var q = Math.floor(worldToCell(z) / CH) * 4096 + Math.floor(worldToCell(x) / CH); (V.trams[q] = V.trams[q] || []).push([x, z, dx, dz]);
    });
  };
  /** one burnt-out tram car, 10.5 x 2.2 x 3.1 m */
  CM._tram = function (S, t) {
    var x = t[0], z = t[1], dx = t[2], dz = t[3], T = S.terrain, y = (T.heightAt ? GA(T, x, z) : 0) + 0.02, L = 1.31, W = 0.275, nx = -dz, nz = dx, h = hsh(Math.round(x * 9), Math.round(z * 9), 130);
    function side(u0, u1, y0, y1, s, r, g, b, o) { var w = (W + (o || 0)) * s, ax = x + dx * u0 + nx * w, az = z + dz * u0 + nz * w, bx = x + dx * u1 + nx * w, bz = z + dz * u1 + nz * w; if (s < 0) B.quad(bx, y + y0, bz, ax, y + y0, az, ax, y + y1, az, bx, y + y1, bz, -nx * 0.5, 0, -nz * 0.5, r, g, b); else B.quad(ax, y + y0, az, bx, y + y0, bz, bx, y + y1, bz, ax, y + y1, az, nx * 0.5, 0, nz * 0.5, r, g, b); }
    function end(s, y0, y1, r, g, b, o, w) { var u = (L + (o || 0)) * s, k = w || W, ax = x + dx * u + nx * k, az = z + dz * u + nz * k, bx = x + dx * u - nx * k, bz = z + dz * u - nz * k; if (s > 0) B.quad(ax, y + y0, az, bx, y + y0, bz, bx, y + y1, bz, ax, y + y1, az, dx * 0.5, 0, dz * 0.5, r, g, b); else B.quad(bx, y + y0, bz, ax, y + y0, az, ax, y + y1, az, bx, y + y1, bz, -dx * 0.5, 0, -dz * 0.5, r, g, b); }
    var c = h < 0.5 ? [0.40, 0.355, 0.26] : [0.27, 0.17, 0.115];                                                     // cream paint left, or burnt to rust
    for (var s = -1; s <= 1; s += 2) {
      side(-L * 0.62, L * 0.62, 0.03, 0.17, s, 0.09, 0.085, 0.08, -0.05); side(-L, L, 0.16, 0.42, s, c[0], c[1], c[2]); side(-L, L, 0.42, 0.68, s, c[0] * 0.86, c[1] * 0.86, c[2] * 0.86); side(-L, L, 0.68, 0.74, s, c[0] * 0.7, c[1] * 0.7, c[2] * 0.7);
      for (var i = 0; i < 7; i++) { var u = -L * 0.88 + i * L * 0.255; side(u, u + L * 0.19, 0.44, 0.64, s, 0.05, 0.048, 0.045, 0.004); }
      end(s, 0.16, 0.74, c[0] * 0.94, c[1] * 0.94, c[2] * 0.94); end(s, 0.44, 0.64, 0.05, 0.048, 0.045, 0.004, W * 0.78);
    }
    var ru = L * 1.03, rw = W * 1.04, P = [[-ru, -rw], [ru, -rw], [ru, rw], [-ru, rw]].map(function (p) { return [x + dx * p[0] + nx * p[1], z + dz * p[0] + nz * p[1]]; }), yr = y + 0.76; B.quad(P[3][0], yr, P[3][1], P[2][0], yr, P[2][1], P[1][0], yr, P[1][1], P[0][0], yr, P[0][1], 0, 0.5, 0, 0.17, 0.16, 0.15);
  };
  /** BOMB CRATERS on open ground: the goods yard, the parks, the squares; never under a wall or in a street */
  CM.bombs = function (c, C, off, n) {
    if (!c.crater) return 0; var N = C.N, K = C.kind, done = 0, S = c.STR;
    for (var i = 0; i < n * 14 && done < n; i++) {
      var x = 4 + Math.floor(hsh(i, 1, 140) * (N - 8)), z = 4 + Math.floor(hsh(i, 2, 140) * (N - 8)), ok = true, k0 = K[z * N + x]; if (!(k0 === PARK || (k0 === YARD && C.open[z * N + x]) || (k0 === SQUARE && hsh(i, 3, 140) < 0.5))) continue;
      for (var b = -2; b <= 2 && ok; b++) for (var a = -2; a <= 2; a++) { var j = (z + b) * N + x + a, k = K[j]; if (k === STREET || k === RAIL || k === WATER || k === LANDMARK || k === PUBLIC || (S && S.mask[(z + b + off) * c.G + x + a + off])) { ok = false; break; } }
      if (!ok) continue; var u = hsh(i, 4, 140); c.crater(x + off, z + off, 4.5 + 3.5 * u, 1.5 + 1.4 * u, TYPE.mud, TYPE.cityrubble); done++;
    }
    return done;
  };
  /** cell coordinates of a point of the data on the field as it is now */
  CM.cell = function (gx, gz) { var o = CM.live ? CM.live.off : 0; return { x: gx + o, z: gz + o }; };

  // =========================================================================
  // THE FAR LEVEL (see the head of the file)
  // =========================================================================
  // Colours: the same numbers as `WALL_LOOK` and `ROOF_LOOK` in assets/structures.js, so a chunk keeps its tones when it
  // changes level. The mesh carries position, normal and colour, and wears the buildings' own material.
  var WL = { brick: [0, 0x6a2412, 0x521a0e, 0x5e2a16, 0xd9cdb2, 0xcfb58a, 0xd6cfc0, 0xbdb3a0, 0xd2a593], stone: [0, 0xc9bd9c, 0xa9a394, 0xb9ad93, 0xd7cfb9, 0x8f8a7e],
             wood: [0, 0x75583a, 0x5f4a33, 0xcdbf9f], plank: [0, 0x5f4a2e, 0x4e3c25, 0x6a5537] };
  var RL = [0, 0x33383f, 0x42200f, 0x562412, 0x2c323a, 0x564a3e], PL = [0, 0x6a2a14, 0x47190c, 0x33302f, 0x5d2612, 0x3d2219], TL = [0x3b3122, 0x2f281d, 0x46392a, 0x34301f];      // (PL: `PAN_LOOK`, TL: `REED_LOOK`)
  function FB() { this.cap = 4096; this.p = new Float32Array(this.cap * 3); this.q = new Float32Array(this.cap * 3); this.c = new Float32Array(this.cap * 3); this.w = new Uint8Array(this.cap * 4); this.ix = new Uint32Array(this.cap * 2); this.n = 0; this.ni = 0; }
  FB.prototype.need = function (k) {
    if (this.n + k <= this.cap) return; while (this.n + k > this.cap) this.cap *= 2;
    var a = new Float32Array(this.cap * 3); a.set(this.p); this.p = a; a = new Float32Array(this.cap * 3); a.set(this.q); this.q = a; a = new Float32Array(this.cap * 3); a.set(this.c); this.c = a; a = new Uint8Array(this.cap * 4); a.set(this.w); this.w = a;
    var b = new Uint32Array(this.cap * 2); b.set(this.ix); this.ix = b;
  };
  /** a quad, corners anticlockwise seen from its front, one normal, one colour */
  FB.prototype.quad = function (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, r, g, b) {
    this.need(4); var v = this.n * 3, P = this.p, Q = this.q, C = this.c, n = this.n, I = this.ix, i = this.ni;
    P[v] = ax; P[v + 1] = ay; P[v + 2] = az; P[v + 3] = bx; P[v + 4] = by; P[v + 5] = bz; P[v + 6] = cx; P[v + 7] = cy; P[v + 8] = cz; P[v + 9] = dx; P[v + 10] = dy; P[v + 11] = dz;
    for (var k = 0; k < 12; k += 3) { Q[v + k] = nx; Q[v + k + 1] = ny; Q[v + k + 2] = nz; C[v + k] = r; C[v + k + 1] = g; C[v + k + 2] = b; }
    I[i] = n; I[i + 1] = n + 1; I[i + 2] = n + 2; I[i + 3] = n; I[i + 4] = n + 2; I[i + 5] = n + 3; var W = this.w; W.fill(0, n * 4, n * 4 + 16); W[n * 4 + 3] = W[n * 4 + 7] = W[n * 4 + 11] = W[n * 4 + 15] = 200; this.n += 4; this.ni += 6;
  };
  /** a standing panel on an edge: along u0..u1 of the cell, y0..y1, its face `o` from the edge's line, looking to side s */
  FB.prototype.panel = function (wx, wz, horiz, u0, u1, y0, y1, o, s, r, g, b) {
    if (horiz) { var z = wz + o * s; if (s > 0) this.quad(wx + u0, y0, z, wx + u1, y0, z, wx + u1, y1, z, wx + u0, y1, z, 0, 0, 1, r, g, b); else this.quad(wx + u1, y0, z, wx + u0, y0, z, wx + u0, y1, z, wx + u1, y1, z, 0, 0, -1, r, g, b); }
    else { var x = wx + o * s; if (s > 0) this.quad(x, y0, wz + u1, x, y0, wz + u0, x, y1, wz + u0, x, y1, wz + u1, 1, 0, 0, r, g, b); else this.quad(x, y0, wz + u0, x, y0, wz + u1, x, y1, wz + u1, x, y1, wz + u0, -1, 0, 0, r, g, b); }
  };
  /** a wall seen from both sides, for the far material: `a0..a1` quarter cells along, `h` half storeys up, and what is in it (`k`:
   *  0 nothing, 1 burnt-out windows, 2 glazed ones, 3 a door, 4 an archway). `free`: nothing stands on it; its two faces then meet
   *  on its middle line, which spares the narrow cap, and the shader lays bare brick along that edge. */
  FB.prototype.wall = function (wx, wz, horiz, u0, u1, y0, y1, o, r, g, b, a0, a1, h, k, free) {
    for (var s = 1; s >= -1; s -= 2) {
      this.panel(wx, wz, horiz, u0, u1, y0, y1, o, s, r, g, b);
      var W = this.w, i = (this.n - 4) * 4, turn = horiz ? s < 0 : s > 0, p = turn ? a1 : a0, q = turn ? a0 : a1, P = this.p, v = (this.n - 2) * 3;
      W[i] = W[i + 12] = p; W[i + 4] = W[i + 8] = q; W[i + 9] = W[i + 13] = h; W[i + 2] = W[i + 6] = W[i + 10] = W[i + 14] = k; W[i + 3] = W[i + 7] = free ? h : 200; W[i + 11] = W[i + 15] = free ? 0 : 200;
      if (free) { if (horiz) P[v + 2] = P[v + 5] = wz; else P[v] = P[v + 3] = wx; }
    }
  };
  FB.prototype.flat = function (x0, z0, x1, z1, y, r, g, b) { this.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, 0, 1, 0, r, g, b); };
  FB.prototype.geometry = function () {
    if (!this.n) return null; var g = new THREE.BufferGeometry(), f = function (a, n) { return new THREE.BufferAttribute(a.slice(0, n), 3); };
    g.setAttribute('position', f(this.p, this.n * 3)); g.setAttribute('normal', f(this.q, this.n * 3)); g.setAttribute('color', f(this.c, this.n * 3));
    g.setIndex(new THREE.BufferAttribute(this.ix.slice(0, this.ni), 1)); g.computeBoundingSphere(); return g;
  };
  var B = null, _c = [0, 0, 0];
  function hx(h, k) { _c[0] = (h >> 16 & 255) / 255 * k; _c[1] = (h >> 8 & 255) / 255 * k; _c[2] = (h & 255) / 255 * k; return _c; }
  function wallHex(m, look) { var M = window.Structures.MATS[m], L = look && WL[M.id], h = L ? L[look % L.length] : 0; return h || M.color; }
  /** A brick wall of this city, browner than the village's red (fabric.js: brick is red over green by more than 0.35, and
   *  blue stays under 0.29 of red or it is painted wood). */
  function brown(c) {
    var red = (c[0] - c[1]) / (c[0] + 1e-4);
    if (red > 0.35 && c[2] < c[0] * 0.29) { c[0] = c[0] * 0.95 + 0.11; c[1] = Math.max(c[1], c[0] * 0.61); c[2] = c[0] * 0.275; }
    else if (red < 0.24 && red > -0.02 && c[2] <= c[0] * 1.02) {       // plaster: held over the shader's 0.5, under which it lays ashlar
      var l = (c[0] + c[1] + c[2]) / 3; if (l > 0.36) { var k = Math.max(0.525, 0.19 + l * 0.78) / l; c[0] = Math.min(0.86, c[0] * k); c[1] = Math.min(0.84, c[1] * k * 0.995); c[2] = Math.min(0.80, c[2] * k * 0.97); }
    }
    return c;
  }
  var SOOT = 0.46, TOPS = 0.62;      // what is left of a burnt floor's colour, and of a wall's broken top

  /** THE FAR MATERIAL: vertex colour, the game's light, haze and cloud, and the openings of a wall worked out from its own
   *  coordinates (`FB.wall`), each averaged over the pixel it falls in, so a window two pixels wide neither costs a triangle nor
   *  shimmers. Of the wall's detail (assets/fabric.js) only what is seen from afar: the patches where the render has
   *  come off and the rain streaks on what is left, the same noise at the same places, on plaster alone (`CM.farDetail`, 0 to do without). `CM.tone`: what that
   *  shader does to a colour on the average, so a chunk keeps its tone when it changes level: plaster, brick, ground and floors. */
  CM.tone = { value: null };
  CM.openings = function () {
    var M = window.Structures, s = M.S || 1, H = M.FLOOR_H, ow = 0.41 * s / (TILE * 0.5), f = function (v) { return (+v).toFixed(4); };
    return ['varying vec4 vCw;',
      'float cwI(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x) - a, 0.0, b - a); }',
      'float cwC(float x, float w, float a, float b) { return (cwI(x + 0.5 * w, a, b) - cwI(x - 0.5 * w, a, b)) / w; }',
      'float cwOpen(vec2 w) {',
      '  float k = vCw.z; if (k < 0.5) return 0.0; vec2 p = vCw.xy;',
      '  if (k < 2.5) return cwC(p.x * 2.0, w.x * 2.0, ' + f(0.5 - ow) + ', ' + f(0.5 + ow) + ') * cwC(p.y, w.y, ' + f(0.78 * s / H) + ', ' + f(1.62 * s / H) + ');',
      '  if (k < 3.5) return cwC(p.x, w.x, ' + f(0.5 - 0.36 * s / TILE) + ', ' + f(0.5 + 0.36 * s / TILE) + ') * cwC(p.y, w.y, 0.0, ' + f(1.55 * s / H) + ');',
      '  return cwC(p.x, w.x, 0.16, 0.84) * cwC(p.y, w.y, 0.0, ' + f(1 - 0.32 * s / H) + ');',
      '}'].join('\n');
  };
  CM.farDetail = { value: 1 };
  /** x: the streaks' strength; y: how fast they fade with the width of a pixel in cells, z: what is left of them; w: 1 = burnt-out windows are
   *  mostly dark, some with the lit wall behind, some with sky, in the measured mean's place (0: all in the mean, each a little lighter or darker). */
  CM.farLook = { value: [1, 26.8, 0.25, 1] };
  CM.farMat = function () {
    if (CM._farMat) return CM._farMat; var P = window.PaintedMaterial, m = CM._farMat = P ? new P({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }); m.name = 'city122 far';
    if (!CM.tone.value) CM.tone.value = CM.TONE.map(function (c) { return new THREE.Vector3(c[0], c[1], c[2]); });
    m.onBeforeCompile = function (sh) {
      var FD = (window.Fabric && window.Fabric.defaults) || { weather: 2.57, fallen: 0.69, streak: 0.26 }, f4 = function (v) { return (+v).toFixed(4); }; sh.uniforms.uCityTone = CM.tone; sh.uniforms.uCityDet = CM.farDetail; sh.uniforms.uCityFar = CM.farLook; sh.uniforms.uFabSky = window.Fabric ? window.Fabric.sky : { value: 3.6 };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cw;\nvarying vec4 vCw;\nvarying vec2 vCwN;\nvarying vec3 vCwP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCw = cw * vec4(0.25, 0.5, 1.0, 0.5); vCwN = vec2(abs(normal.y), abs(normal.x)); vCwP = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCityTone[6];\nuniform float uFabSky;\nuniform float uCityDet;\nuniform vec4 uCityFar;\nvarying vec2 vCwN;\nvarying vec3 vCwP;\n' + CM.openings() + ['', 'float cwH3(vec3 p) { p = fract(p * 0.3183099 + vec3(0.41, 0.17, 0.83)); p *= 23.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
        'float cwNz(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(mix(cwH3(i), cwH3(i + vec3(1.0, 0.0, 0.0)), f.x), mix(cwH3(i + vec3(0.0, 1.0, 0.0)), cwH3(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),',
        '    mix(mix(cwH3(i + vec3(0.0, 0.0, 1.0)), cwH3(i + vec3(1.0, 0.0, 1.0)), f.x), mix(cwH3(i + vec3(0.0, 1.0, 1.0)), cwH3(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }'].join('\n'))
        .replace('#include <color_fragment>', ['#include <color_fragment>', '{',
          '  vec2 cwW = max(fwidth(vCw.xy), vec2(1e-4)); float cwT = fwidth(vCw.w), cwR = (diffuseColor.r - diffuseColor.g) / (diffuseColor.r + 1e-4), cwL = (diffuseColor.r + diffuseColor.g + diffuseColor.b) / 3.0;',
          '  if (vCwN.x > 0.3) diffuseColor.rgb *= vCwN.x > 0.97 ? uCityTone[2] : uCityTone[3]; else if (cwR > 0.35) diffuseColor.rgb *= uCityTone[1]; else if (cwL > 0.5) {',
          '    if (uCityDet > 0.5) { if (cwL > 0.66 && cwNz(vCwP * ' + f4(1 / (0.42 * FD.weather)) + ' + 31.0) * 0.7 + 0.15 > ' + f4(FD.fallen - 0.02) + ') diffuseColor.rgb = vec3(0.30, 0.265, 0.21);',
          '      else diffuseColor.rgb *= 0.9 * (1.0 - ' + f4(FD.streak * 1.15) + ' * uCityFar.x * clamp(1.25 - uCityFar.y * cwW.x, uCityFar.z, 1.0) * smoothstep(0.42, 0.8, cwNz(vCwP * vec3(' + [1 / (0.11 * FD.weather), 1 / (1.3 * FD.weather), 1 / (0.11 * FD.weather)].map(f4).join(', ') + ')))); } else diffuseColor.rgb *= 0.84;',
          '    diffuseColor.rgb *= uCityTone[0]; }',
          '  if (vCw.z > 0.5) { bool cwX = vCwN.y > 0.5; vec3 cwK = vec3(floor((cwX ? vCwP.z : vCwP.x) / 0.75), floor((cwX ? vCwP.x : vCwP.z) / 1.5 + 0.5), floor(vCw.y)); float cwH = fract(sin(dot(cwK, vec3(12.9898, 78.233, 37.719)) + (cwX ? 5.1 : 0.0)) * 43758.5453);',
          '    float cwH0 = cwH; cwH = mix(1.0, 0.35 + 1.3 * cwH, clamp(1.6 - 3.0 * cwW.x, 0.0, 1.0));',      // one window from the next, until they are a pixel wide
          '    diffuseColor.rgb = mix(diffuseColor.rgb, vCw.z > 2.5 ? vec3(0.08, 0.066, 0.055) : (vCw.z > 1.5 ? uCityTone[5] * cwH : uCityFar.w > 0.5 ? (cwH0 < 0.58 ? vec3(0.17, 0.145, 0.125) : uCityTone[4] * (cwH0 < 0.86 ? 0.8 : 1.35)) : uCityTone[4] * cwH), cwOpen(cwW)); }',
          '  if (vCw.w < 90.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.165, 0.075), 0.85 * clamp((' + CM.EDGE.toFixed(3) + ' - vCw.w) / max(cwT, 1e-4) + 0.5, 0.0, 1.0));', '}'].join('\n'))
        .replace('#include <lightmap_fragment>', '#include <lightmap_fragment>\n\treflectedLight.indirectDiffuse *= uFabSky;');
    };
    m.customProgramCacheKey = function () { return 'cityfar122'; };
    if (window.cloudShadeMaterial) window.cloudShadeMaterial(m); return m;
  };
  CM.EDGE = 0.13;      // how much of a storey the bare brick runs down from a broken top
  CM.TONE = [[1.094, 1.087, 1.081], [1.047, 1.209, 1.733], [1.124, 1.118, 1.145], [0.788, 0.795, 0.806], [0.657, 0.542, 0.44], [0.24, 0.26, 0.27]];      // plaster, brick, floors, roofs; then what a burnt-out window shows (the lit wall behind it, as often as not), and a glazed one
  /** Its shadow: the same walls with the windows of a burnt house open, so the light falls through them into the street. */
  CM.farDepth = function () {
    if (CM._farDepth) return CM._farDepth; if (!THREE.MeshDepthMaterial) return undefined; var m = CM._farDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cw;\nvarying vec4 vCw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCw = cw * vec4(0.25, 0.5, 1.0, 0.5);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + CM.openings()).replace('#include <map_fragment>', 'if (vCw.z > 0.5 && vCw.z != 2.0 && cwOpen(vec2(1e-3)) > 0.5) discard;\n#include <map_fragment>');
    };
    m.customProgramCacheKey = function () { return 'cityfardepth122'; }; return m;
  };
  /** The buildings' material on a city map: a face in the plain mode (a short normal) keeps its own colour, but the relief still
   *  drew the edge of the fallen render it does not show, a dashed outline on white plaster (ARNHEM). One term. And plaster by the eye
   *  has no grain, but it has been rained on and smoked for a winter: the streaks and stains stay, soft, without the grain. */
  CM.on = { value: 0 };      // 1 while a city map stands: off it, a material patched here draws what it always drew
  /** a new program key on a material, kept through a re-grade (`Grade.refresh` goes back to the key it first saw: `GroundSplat.apply`) */
  function rekey(m, tag) {
    var had = m._gradePrevKey !== undefined, base = had ? m._gradePrevKey : m.customProgramCacheKey, mine = function () { return (base ? base.call(this) : '') + tag(); };
    if (had) { m._gradePrevKey = mine; m.customProgramCacheKey = function () { return mine.call(this) + '|g' + ((window.Grade && window.Grade._ver) || 0); }; } else m.customProgramCacheKey = mine;
    m.needsUpdate = true;
  }
  /** FEWER SURFACES A PIXEL. A cell's ground is six parts its own surface and one part each neighbour's (`Terrain._splatCell`), and the shader reads
   *  every surface a pixel has, seven pictures each. In a field that is one or two; in a city, where setts, gravel, rubble, ash and garden change from
   *  cell to cell, four or five. The single parts are dropped here (`CM.THIN` of 255) and the rest made whole again: two cells still run into one
   *  another over the six metres between their middles. By city (`lay`'s opts.thin; 0: as it was): Arnhem's setts and gardens cannot be told apart
   *  side by side, Cologne's yards lose rubble you can miss. Drawing only: nothing in the battle reads the weights. */
  CM.THIN = 0;
  CM.thin = function (T) {
    var P = T && Object.getPrototypeOf(T)._splatCell; if (!P || Object.prototype.hasOwnProperty.call(T, '_splatCell')) return;
    T._splatCell = function (i, x, z, sl, sp, lay, TY) {
      P.call(this, i, x, z, sl, sp, lay, TY); var o = i * 4, q = CM.THIN, a, j, v, s = 0; if (!q || !CM.on.value) return;
      for (a = 0; a < 5; a++) for (j = 0; j < 4; j++) { v = sp[a][o + j] - q; if (v > 0) s += v; }
      if (s > 0) for (a = 0; a < 5; a++) for (j = 0; j < 4; j++) { v = sp[a][o + j] - q; sp[a][o + j] = v > 0 ? (v * 255 / s + 0.5) | 0 : 0; }
    };
  };
  /** WHAT THE WALLS' PROGRAM NEED NOT DO (0.55 ms of Cologne's frame at the playing camera, 0.44 in its streets): the relief beyond the range it
   *  has faded out at (21 u; from the playing camera nothing is nearer), and, on a face in the plain mode, which shows its own colour, the noise
   *  that would have laid it in fallen render, streaks and mottle. The picture is the same (the difference, pixel by pixel: tools/test_round122_cologne.js
   *  and .claude/wip122/cityb/NOTES.md). `CM.thriftOn` false: the program as it was. */
  CM.thriftOn = true;
  CM.thrift = function (f) {
    var D = window.Fabric && window.Fabric.defaults, n = 0; if (!D || !CM.thriftOn) return f;
    function rep(a, b) { if (f.indexOf(a) < 0) { CM.thriftMissed = (CM.thriftMissed || 0) + 1; return; } f = f.replace(a, b); n++; }
    rep('float fbL; vec2 fbUv;', 'float fbL; bool cwPl = length(vFabN) < 0.75; vec2 fbUv;');
    rep('      float fbGn = fbNoise(', '      float fbGn = 0.0; if (fbLum > 0.66 && !cwPl) fbGn = fbNoise(');
    rep('if (uFabRelief > 0.0 && uFabTexOn > 0.5 && !fbRoof) {', 'if (uFabRelief > 0.0 && uFabTexOn > 0.5 && !fbRoof && !fbCloth) {');
    rep('diffuseColor.rgb *= 0.97 + fbNoise(', 'if (!fbCloth) diffuseColor.rgb *= 0.97 + fbNoise(');
    rep('  if (uFabRelief > 0.0 && uFabTexOn > 0.5) {\n    float fbHt', '  if (uFabRelief > 0.0 && uFabTexOn > 0.5 && (!fbCloth || fbJoist > 0.0) && dot(vFabV, vFabV) < ' + (D.fadeFar * D.fadeFar).toFixed(2) + ') {\n    float fbHt');
    CM.thriftN = n; return f;
  };
  CM.plainFix = function (m) {
    if (!m || m._city122 || !m.onBeforeCompile) return; m._city122 = true; var prev = m.onBeforeCompile, a = 'fbT = vec3(0.5, 0.0, 0.0); }', w = (window.Fabric && window.Fabric.defaults.weather) || 0.88, f4 = function (v) { return (+v).toFixed(4); };
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); if (sh.fragmentShader.indexOf(a) >= 0) sh.fragmentShader = sh.fragmentShader.replace(a, ['fbT = vec3(0.5, 0.0, 0.0); if (uCityOn > 0.5) fbGapM = 0.0;', '    float cwN = length(vFabN); if (uCityOn > 0.5 && !fbRoof && !fbBrick && !fbWood && (fbLum > 0.5 || (cwN > 0.57 && cwN < 0.67))) {', '      float cwS = fbNoise(vec3(vFabP.x * ' + f4(1 / (0.11 * w)) + ', vFabP.y * ' + f4(1 / (1.3 * w)) + ', vFabP.z * ' + f4(1 / (0.11 * w)) + ')), cwD = fbNoise(vFabP * ' + f4(1 / (0.55 * w)) + ' + 17.0);', '      diffuseColor.rgb *= (1.0 - 0.30 * smoothstep(0.40, 0.82, cwS)) * (1.0 - 0.34 * smoothstep(0.46, 0.84, cwD)) * 0.93;', '    } }'].join('\n')); else CM.plainMissed = true;
      sh.uniforms.uCityOn = CM.on; sh.fragmentShader = 'uniform float uCityOn;\n' + CM.thrift(sh.fragmentShader); };
    rekey(m, function () { return '|city122' + (CM.thriftOn ? 't' : ''); });
  };

  /** One chunk's far mesh. The same rule as `_rebuildChunk` for which cell draws a shared wall. */
  CM.farMesh = function (S, k) { B = B || new FB(); B.n = B.ni = 0; CM.farEmit(S, k); return B.geometry(); };
  CM.farEmit = function (S, k) {
    var tr = CM.live && CM.live.trams && S.chunks[k] && CM.live.trams[S.chunks[k].cz * 4096 + S.chunks[k].cx]; if (tr) for (var ti = 0; ti < tr.length; ti++) CM._tram(S, tr[ti]);
    var M = window.Structures, c = S.chunks[k], CH = M.CHUNK, G = GRID, LV = M.LEVELS, H = M.FLOOR_H, TH = M.WALL_TH * 0.5, s = M.S || 1, T2 = TILE * 0.5, q = TILE * 0.25;
    if (!S.wallM || !c) return;
    var x0 = c.cx * CH, z0 = c.cz * CH, x1 = Math.min(G, x0 + CH), z1 = Math.min(G, z0 + CH), wM = S.wallM, wK = S.wallK, wH = S.wallH, wO = S.wallHole, pr = TH + 0.012, gx, gz, L, i, e, col;
    function skip(ci) { return !S.mask[ci] || (S.skip118 && S.skip118[ci]); }
    // FLOORS, in the largest rectangles of one height and one tone, and the roofs
    for (L = 0; L < LV; L++) {
      var prev = [];
      for (gz = z0; gz < z1; gz++) {
        var row = [], cur = null;
        for (gx = x0; gx < x1; gx++) {
          var ci = gz * G + gx; if (skip(ci)) { cur = null; continue; } i = L * G * G + ci; var base = S.baseY[ci], X = cellCenter(gx), Z = cellCenter(gz), key = 0, y;
          if (S.floorM[i]) { var fh = S.floorH[i], st = fh < 200 ? 0.24 : 1; key = 1 + S.floorM[i] * 16 + (fh < 200 ? 8 : 0); y = base + L * H; }
          else if (L === 0 && S.bid[ci] && S._roomAt(gx, gz, 0)) { key = 7; y = base + 0.012 * s; }
          if (S.roofM[i]) CM._farRoof(S, B, gx, gz, i, L, X, Z, base + (L + 1) * H, wM);
          if (!key) { cur = null; continue; }
          if (cur && cur.key === key && Math.abs(cur.y - y) < 1e-4) { cur.x1 = X + T2; continue; }
          cur = { key: key, y: y, x0: X - T2, x1: X + T2, z0: Z - T2, z1: Z + T2, m: S.floorM[i], sh: S.floorM[i] ? st : 0, burnt: S.floorM[i] ? S.floorH[i] < 200 : false }; row.push(cur);
        }
        for (i = 0; i < prev.length; i++) { var p = prev[i], hit = null; for (var j = 0; j < row.length; j++) if (!row[j].up && row[j].key === p.key && Math.abs(row[j].y - p.y) < 1e-4 && row[j].x0 === p.x0 && row[j].x1 === p.x1) { hit = row[j]; break; } if (hit) { hit.z0 = p.z0; hit.up = true; } else CM._farFloor(p); }
        prev = row;
      }
      for (i = 0; i < prev.length; i++) CM._farFloor(prev[i]);
    }
    // WALLS, a line of cells at a time: pieces alike and side by side become one
    for (e = 0; e < 4; e++) {
      var d = ED[e], horiz = e === 0 || e === 2, A = horiz ? z1 - z0 : x1 - x0, N = horiz ? x1 - x0 : z1 - z0;
      for (var a = 0; a < A; a++) {
        var open = [];
        for (var n = 0; n <= N; n++) {
          var now = [];
          if (n < N) { gx = horiz ? x0 + n : x0 + a; gz = horiz ? z0 + a : z0 + n; if (!skip(gz * G + gx)) CM._farRuns(S, gx, gz, e, horiz, now); }
          for (i = 0; i < open.length; i++) { var o = open[i], w = null; for (j = 0; j < now.length; j++) { var v = now[j]; if (!v.old && o.end === 4 && v.c0 === 0 && v.m === o.m && v.k === o.k && v.h === o.h && v.free === o.free && Math.abs(v.y0 - o.y0) < 1e-4 && Math.abs(v.r - o.r) + Math.abs(v.g - o.g) + Math.abs(v.b - o.b) < 1e-3) { w = v; break; } }
            if (w) { w.old = true; w.len += o.len; w.c0 = o.c0; w.wx = o.wx; w.wz = o.wz; } else CM._farWall(o, horiz, TH, T2, q, H); }
          open = now;
        }
      }
    }
  };
  CM._farFloor = function (p) { var h = p.m ? window.Structures.MATS[p.m].color : 0x584138, k = p.m ? 0.92 * (1 - (1 - p.sh) * 0.55) * SOOT * 1.15 : 0.62, col = hx(h, k); B.flat(p.x0, p.z0, p.x1, p.z1, p.y, col[0], col[1], col[2]); };
  CM._farWall = function (o, horiz, TH, T2, q, H) { var u0 = -T2 + o.c0 * q; B.wall(o.wx, o.wz, horiz, u0, u0 + o.len * q, o.y0, o.y0 + o.h * H * 0.5, TH, o.r, o.g, o.b, o.c0, o.c0 + o.len, o.h, o.k, o.free); };
  /** THE DAMAGE A FAR WALL SHOWS (0..1, in tenths): a third its own cell's, two thirds the mean of the wall two cells to each side. Of its own chunk only,
   *  so a chunk that is hit is the one that is laid again. Each cell by itself was one step lighter or darker over the whole height of the house, and a burnt-out street looked like a fence of planks. */
  CM.farSoft = true;
  function wallHurt(wM, wH, gx, gz, L, e, horiz, i, m) {
    for (var s = 0, n = 0, k = -2; k <= 2; k++) { var x = horiz ? gx + k : gx, z = horiz ? gz : gz + k, j; if (x < 0 || z < 0 || x >> 3 !== gx >> 3 || z >> 3 !== gz >> 3) continue; j = ((L * GRID + z) * GRID + x) * 4 + e; if (wM[j] === m) { s += wH[j]; n++; } }
    return Math.round((1 - (wH[i] + (n ? 2 * s / n : 2 * wH[i])) / 765) * 10) / 10;
  }
  /** One cell's edge as pieces of wall, each of one material and one kind of opening; what cannot be joined to a neighbour (a heap,
   *  a broken top, a hole) is drawn at once. */
  CM._farRuns = function (S, gx, gz, e, horiz, out) {
    var M = window.Structures, G = GRID, LV = M.LEVELS, H = M.FLOOR_H, TH = M.WALL_TH * 0.5, s = M.S || 1, T2 = TILE * 0.5, q = TILE * 0.25, wM = S.wallM, wK = S.wallK, wH = S.wallH, wO = S.wallHole, ci = gz * G + gx, pr = TH + 0.012;
    var d = ED[e], nx = gx + d[0], nz = gz + d[1], inb = nx >= 0 && nz >= 0 && nx < G && nz < G, wx = cellCenter(gx) + d[0] * T2, wz = cellCenter(gz) + d[1] * T2, L = 0, any = false, i, a, sd, z;
    for (a = 0; a < LV; a++) if (wM[((a * G + gz) * G + gx) * 4 + e]) { any = true; break; } if (!any) return;
    var lk = S.look[ci] || (inb && !S.bid[ci] ? S.look[nz * G + nx] : 0), yb = S.wallBase(gx, gz, e);
    function shared(L) { return (e === 1 || e === 2) && inb && wM[((L * G + nz) * G + nx) * 4 + ((e + 2) & 3)]; }
    function kind(L) { var j = ((L * G + gz) * G + gx) * 4 + e, k = wK[j] & 7; return k === M.K_WINDOW ? (1 - wH[j] / 255 >= 0.35 ? 1 : 2) : k === M.K_DOOR ? 3 : k === M.K_ARCH ? 4 : 0; }
    while (L < LV) {
      i = ((L * G + gz) * G + gx) * 4 + e; var m = wM[i]; if (!m || shared(L)) { L++; continue; } var y0 = yb + L * H, col;
      if ((wK[i] & 7) === M.K_RUBBLE) { col = brown(hx(wallHex(m, lk), 0.8)); var r0 = col[0], g0 = col[1], b0 = col[2], rh = (0.34 + 0.2 * hsh(gx, gz, e + L)) * s; B.wall(wx, wz, horiz, -T2, T2, y0, y0 + rh, TH * 1.8, r0, g0, b0, 0, 0, 0, 0, false);
        if (horiz) B.flat(wx - T2, wz - TH * 1.8, wx + T2, wz + TH * 1.8, y0 + rh, r0, g0, b0); else B.flat(wx - TH * 1.8, wz - T2, wx + TH * 1.8, wz + T2, y0 + rh, r0, g0, b0); L++; continue; }
      var n = 1; while (L + n < LV) { var i2 = (((L + n) * G + gz) * G + gx) * 4 + e; if (wM[i2] !== m || (wK[i2] & 7) === M.K_RUBBLE || shared(L + n)) break; n++; }
      var dm = CM.farSoft ? wallHurt(wM, wH, gx, gz, L, e, horiz, i, m) : Math.round((1 - wH[i] / 255) * 5) / 5; col = brown(hx(wallHex(m, lk), 1 - dm * 0.55)); var r = col[0], g = col[1], b = col[2];
      var free = L + n >= LV || !wM[(((L + n) * G + gz) * G + gx) * 4 + e], tb = free && wO ? wO[(((L + n - 1) * G + gz) * G + gx) * 4 + e] & 255 : 0, whole = n;
      if (tb & 240) {                         // a broken top: the storey in its four columns, each to its own height
        whole = n - 1; var kt = kind(L + n - 1), yt0 = y0 + whole * H;
        for (var c0 = 0; c0 < 4;) { var hc = tb & (1 << c0) ? 0 : tb & (16 << c0) ? 1 : 2, c1 = c0 + 1; while (c1 < 4 && (tb & (1 << c1) ? 0 : tb & (16 << c1) ? 1 : 2) === hc) c1++;
          if (hc) out.push({ y0: yt0, h: hc, k: kt, m: m, r: r, g: g, b: b, free: true, c0: c0, len: c1 - c0, end: c1, wx: wx, wz: wz, old: false }); c0 = c1; }
      }
      for (a = 0; a < whole;) { var ka = kind(L + a), a1 = a + 1; while (a1 < whole && kind(L + a1) === ka) a1++;
        out.push({ y0: y0 + a * H, h: (a1 - a) * 2, k: ka, m: m, r: r, g: g, b: b, free: a1 === n && free, c0: 0, len: 4, end: 4, wx: wx, wz: wz, old: false }); a = a1; }
      if (wO) for (a = 0; a < whole; a++) { var ho = wO[(((L + a) * G + gz) * G + gx) * 4 + e]; if (ho) for (z = 0; z < 8; z++) if (ho & (1 << z)) { var u = -T2 + (z & 3) * q, v = y0 + a * H + (z >> 2) * H * 0.5; for (sd = -1; sd <= 1; sd += 2) B.panel(wx, wz, horiz, u + 0.03, u + q - 0.03, v + 0.02, v + H * 0.5 - 0.05, pr + 0.004, sd, 0.07, 0.055, 0.045); } }
      L += n;
    }
  };
  CM._farRoof = function (S, B, gx, gz, i, L, X, Z, y, wM) {
    var M = window.Structures, G = GRID, T2 = TILE * 0.5, mt = M.MATS[S.roofM[i]], sh = S.roofK[i] & 7, rk = S.roofK[i] >> 3, dm = 1 - S.roofH[i] / 255, RI = mt.rise === undefined ? M.ROOF_RISE : mt.rise, h = mt.color, bid = S.bid[gz * G + gx], b = y + rk * RI;
    if ((mt.id === 'tile' || mt.id === 'pantile') && bid) { var LK = mt.id === 'tile' ? RL : PL, z = LK[(bid * 2654435761 >>> 7) % LK.length]; if (z) h = z; }
    else if (mt.id === 'thatch' && bid && window.game && window.game.mapDef && window.game.mapDef.rake122) h = TL[(bid * 2654435761 >>> 7) % TL.length];
    var c = hx(h, 1 - dm * 0.55), r = c[0], g = c[1], bl = c[2], x0 = X - T2, x1 = X + T2, z0 = Z - T2, z1 = Z + T2, t = b + RI, nl = Math.hypot(1, RI / TILE), ny = 1 / nl, ns = RI / TILE / nl;
    if (sh === M.R_FLAT) { B.flat(x0, z0, x1, z1, y + 0.24 * M.S, r * 0.5, g * 0.5, bl * 0.5); return; }
    if (sh === 1) B.quad(x0, t, z1, x1, t, z1, x1, b, z0, x0, b, z0, 0, ny, -ns, r, g, bl);
    else if (sh === 3) B.quad(x0, b, z1, x1, b, z1, x1, t, z0, x0, t, z0, 0, ny, ns, r, g, bl);
    else if (sh === 4) B.quad(x0, b, z1, x1, t, z1, x1, t, z0, x0, b, z0, -ns, ny, 0, r, g, bl);
    else if (sh === 2) B.quad(x0, t, z1, x1, b, z1, x1, b, z0, x0, t, z0, ns, ny, 0, r, g, bl);
    else { var p = b + RI * 0.5;
      if (sh === M.R_RIDGE_X) { B.quad(x0, b, z1, x1, b, z1, x1, p, Z, x0, p, Z, 0, ny, ns, r, g, bl); B.quad(x0, p, Z, x1, p, Z, x1, b, z0, x0, b, z0, 0, ny, -ns, r, g, bl); }
      else { B.quad(x0, b, z1, X, p, z1, X, p, z0, x0, b, z0, -ns, ny, 0, r, g, bl); B.quad(X, p, z1, x1, b, z1, x1, b, z0, X, p, z0, ns, ny, 0, r, g, bl); } }
    // the gable where the roof ends
    var slX = sh === 2 || sh === 4 || sh === M.R_RIDGE_Z, ends = slX ? [0, 2] : [1, 3];
    for (var q = 0; q < 2; q++) {
      var ge = ends[q], d = ED[ge]; if (S.roofMat(gx + d[0], gz + d[1], L)) continue;
      var gm = wM[i * 4 + ge] || S.roofM[i]; c = brown(hx(wallHex(gm, S.look[gz * G + gx]), 1 - dm * 0.55));
      var lo, hi, m2; if (sh === M.R_RIDGE_X || sh === M.R_RIDGE_Z) { lo = hi = b; m2 = b + RI * 0.5; } else { lo = sh === 1 || sh === 4 ? b : t; hi = sh === 1 || sh === 4 ? t : b; m2 = b + RI * 0.5; }
      if (slX) { var zz = ge === 0 ? z0 : z1, f = ge === 0 ? -1 : 1; if (f > 0) { B.quad(x0, y, zz, X, y, zz, X, m2, zz, x0, lo, zz, 0, 0, 1, c[0], c[1], c[2]); B.quad(X, y, zz, x1, y, zz, x1, hi, zz, X, m2, zz, 0, 0, 1, c[0], c[1], c[2]); } else { B.quad(X, y, zz, x0, y, zz, x0, lo, zz, X, m2, zz, 0, 0, -1, c[0], c[1], c[2]); B.quad(x1, y, zz, X, y, zz, X, m2, zz, x1, hi, zz, 0, 0, -1, c[0], c[1], c[2]); } }
      else { var xx = ge === 3 ? x0 : x1; if (ge === 1) { B.quad(xx, y, Z, xx, y, z0, xx, lo, z0, xx, m2, Z, 1, 0, 0, c[0], c[1], c[2]); B.quad(xx, y, z1, xx, y, Z, xx, m2, Z, xx, hi, z1, 1, 0, 0, c[0], c[1], c[2]); } else { B.quad(xx, y, z0, xx, y, Z, xx, m2, Z, xx, lo, z0, -1, 0, 0, c[0], c[1], c[2]); B.quad(xx, y, Z, xx, y, z1, xx, hi, z1, xx, m2, Z, -1, 0, 0, c[0], c[1], c[2]); } }
    }
  };

  // BROKEN TOPS, NEAR. A shell hole in structures.js is an opening in a panel, so a panel shot down from its top kept a thin
  // frame round nothing. A top panel with holes (no wall over it) is taken out of the stock drawing for the moment of the
  // rebuild and drawn here: strips of wall between the window jambs, each ending at its own broken height round the
  // half-storey the simulation keeps. The arrays are put back before anything else can read them.
  CM._topList = function (S, c) {
    var M = window.Structures, CH = M.CHUNK, G = GRID, LV = M.LEVELS, o = []; if (!S.wallHole) return o;
    var x0 = c.cx * CH, z0 = c.cz * CH, x1 = Math.min(G, x0 + CH), z1 = Math.min(G, z0 + CH);
    for (var gz = z0; gz < z1; gz++) for (var gx = x0; gx < x1; gx++) if (S.mask[gz * G + gx] && !(S.skip118 && S.skip118[gz * G + gx])) for (var L = 0; L < LV; L++) for (var e = 0; e < 4; e++) {
      var i = ((L * G + gz) * G + gx) * 4 + e, m = S.wallM[i]; if (!m || !(S.wallHole[i] & 240) || (S.wallK[i] & 7) === M.K_RUBBLE) continue;
      if (L + 1 < LV && S.wallM[(((L + 1) * G + gz) * G + gx) * 4 + e]) continue;
      var nx = gx + ED[e][0], nz = gz + ED[e][1], j = nx >= 0 && nz >= 0 && nx < G && nz < G ? ((L * G + nz) * G + nx) * 4 + ((e + 2) & 3) : -1; if (j >= 0 && !S.wallM[j]) j = -1;
      if ((e === 1 || e === 2) && j >= 0) continue;
      o.push({ i: i, j: j, m: m, m2: j >= 0 ? S.wallM[j] : 0, gx: gx, gz: gz, L: L, e: e, h: S.wallHole[i], k: S.wallK[i] & 7, hp: S.wallH[i] });
    }
    for (i = 0; i < o.length; i++) { S.wallM[o[i].i] = 0; if (o[i].j >= 0) S.wallM[o[i].j] = 0; }
    return o;
  };
  CM._topShow = function (S, o) { for (var i = 0; i < o.length; i++) { S.wallM[o[i].i] = o[i].m; if (o[i].j >= 0) S.wallM[o[i].j] = o[i].m2; } };
  CM._topMesh = function (S, c, o) {
    var M = window.Structures, G = GRID, H = M.FLOOR_H, TH = M.WALL_TH * 0.5, s = M.S || 1, T2 = TILE * 0.5, q = TILE * 0.25, ow = 0.41 * s, sl = 0.78 * s, tp = 1.62 * s;
    B = B || new FB(); B.n = B.ni = 0;
    o.forEach(function (p) {
      var d = ED[p.e], horiz = p.e === 0 || p.e === 2, wx = cellCenter(p.gx) + d[0] * T2, wz = cellCenter(p.gz) + d[1] * T2, ci = p.gz * G + p.gx, nx = p.gx + d[0], nz = p.gz + d[1];
      var lk = S.look[ci] || (!S.bid[ci] && nx >= 0 && nz >= 0 && nx < G && nz < G ? S.look[nz * G + nx] : 0), y = S.wallBase(p.gx, p.gz, p.e) + p.L * H, col = brown(hx(wallHex(p.m, lk), 1 - (1 - p.hp / 255) * 0.55)), r = col[0], g = col[1], b = col[2];
      var st = [];
      for (var cc = 0; cc < 4; cc++) {
        var a = -T2 + cc * q, mid = cc < 2 ? -q : q, ed = p.k === M.K_WINDOW ? (cc % 2 === 0 ? [a, a + (q - ow) * 0.5, mid - ow, a + q] : [a, mid + ow, mid + ow + (q - ow) * 0.5, a + q]) : [a, a + q * (0.3 + 0.1 * hsh(p.gx + cc, p.gz, p.e)), a + q * (0.64 + 0.1 * hsh(p.gx, p.gz + cc, p.e)), a + q];
        var lo = !(p.h & (1 << cc)), up = !(p.h & (16 << cc));
        for (var t = 0; t < 3; t++) { var v = hsh(p.gx * 13 + cc * 3 + t, p.gz * 7 + p.L, p.e + 60), win = p.k === M.K_WINDOW && t === (cc % 2 === 0 ? 2 : 0);
          st.push({ a: ed[t], b: ed[t + 1], lo: lo, up: up, win: win, top: lo ? (up ? H * (1 - 0.10 * v) : H * (0.5 + (v - 0.45) * 0.44)) : up ? H : H * 0.10 * v }); }
      }
      for (var n = 0; n < st.length; n++) {
        var w = st[n], seg = []; if (!w.lo && w.up) seg.push([H * 0.5, H]); else if (w.win && w.top > sl) { seg.push([0, sl]); if (w.top > tp + 0.02) seg.push([tp, w.top]); } else if (w.top > 0.004) seg.push([0, w.top]);
        for (var z = 0; z < seg.length; z++) {
          var ya = y + seg[z][0], yb = y + seg[z][1]; B.panel(wx, wz, horiz, w.a, w.b, ya, yb, TH, 1, r, g, b); B.panel(wx, wz, horiz, w.a, w.b, ya, yb, TH, -1, r, g, b);
          if (horiz) B.flat(wx + w.a, wz - TH, wx + w.b, wz + TH, yb, 0.27, 0.165, 0.075); else B.flat(wx - TH, wz + w.a, wx + TH, wz + w.b, yb, 0.27, 0.165, 0.075);      // the brick inside the plaster
          if (z === seg.length - 1 && r - g < 0.35 * r) for (var pf = -1; pf <= 1; pf += 2) B.panel(wx, wz, horiz, w.a, w.b, yb - H * (0.05 + 0.13 * hsh(p.gx * 5 + n, p.gz, pf + 70)), yb, TH + 0.003, pf, 0.29, 0.176, 0.079);
          for (var sd = -1; sd <= 1; sd += 2) { var nb = st[n + sd], nt = nb && nb.lo ? (nb.win && nb.top > sl ? (z ? tp : sl) : nb.top) : 0; if (nt >= seg[z][1] - 0.004) continue; var ys = y + Math.max(seg[z][0], z ? seg[z][0] : nt), u = sd < 0 ? w.a : w.b;
            if (horiz) { var X = wx + u; if (sd > 0) B.quad(X, ys, wz + TH, X, ys, wz - TH, X, yb, wz - TH, X, yb, wz + TH, 1, 0, 0, r, g, b); else B.quad(X, ys, wz - TH, X, ys, wz + TH, X, yb, wz + TH, X, yb, wz - TH, -1, 0, 0, r, g, b); }
            else { var Z = wz + u; if (sd > 0) B.quad(wx - TH, ys, Z, wx + TH, ys, Z, wx + TH, yb, Z, wx - TH, yb, Z, 0, 0, 1, r, g, b); else B.quad(wx + TH, ys, Z, wx - TH, ys, Z, wx - TH, yb, Z, wx + TH, yb, Z, 0, 0, -1, r, g, b); } }
        }
      }
    });
    CM._soot(S, c); CM._street(S, c); var tr = CM.live && CM.live.trams && CM.live.trams[c.cz * 4096 + c.cx]; if (tr) for (var ti = 0; ti < tr.length; ti++) CM._tram(S, tr[ti]);
    var ge = B.geometry(); if (!ge) return; var m = c.tops = new THREE.Mesh(ge, S.mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); S.group.add(m);
  };

  /** The near chunk's colours, on the stock mesh as it comes: brick browned, floors and wall tops sooted. */
  CM._finish = function (S, c) {
    if (!c.mesh) return; var g = c.mesh.geometry, N = g.attributes.normal.array, C = g.attributes.color.array, n = N.length, k = [0, 0, 0];
    for (var i = 0; i < n; i += 3) {
      if (N[i + 1] > 0.97) { C[i] *= SOOT * 1.15; C[i + 1] *= SOOT * 1.12; C[i + 2] *= SOOT * 1.15; continue; }
      if (N[i + 1] > -0.5 && N[i + 1] < 0.5) { k[0] = C[i]; k[1] = C[i + 1]; k[2] = C[i + 2]; brown(k); C[i] = k[0]; C[i + 1] = k[1]; C[i + 2] = k[2]; }
    }
  };
  /** SOOT over the windows a fire came out of: a stain on the outside of the wall, black at the window's head, gone a storey
   *  up. And here and there the plaster is off and the brick shows. */
  CM._soot = function (S, c) {
    var M = window.Structures, CH = M.CHUNK, G = GRID, LV = M.LEVELS, H = M.FLOOR_H, TH = M.WALL_TH * 0.5, s = M.S || 1, T2 = TILE * 0.5, q = TILE * 0.25, ow = 0.41 * s, tp = 1.62 * s, x0 = c.cx * CH, z0 = c.cz * CH;
    for (var gz = z0; gz < Math.min(G, z0 + CH); gz++) for (var gx = x0; gx < Math.min(G, x0 + CH); gx++) {
      var ci = gz * G + gx; if (!S.mask[ci] || !S.bid[ci] || (S.skip118 && S.skip118[ci])) continue; var X = cellCenter(gx), Z = cellCenter(gz);
      for (var e = 0; e < 4; e++) for (var L = 0; L < LV; L++) {
        var i = ((L * G + gz) * G + gx) * 4 + e, m = S.wallM[i]; if (!m || S.wallH[i] > 200 || S.wallHole[i]) continue; var k = S.wallK[i] & 7; if (k !== M.K_WINDOW && k !== M.K_SOLID) continue;
        var nx = gx + ED[e][0], nz = gz + ED[e][1]; if (nx < 0 || nz < 0 || nx >= G || nz >= G || S.bid[nz * G + nx]) continue;               // outside walls only
        var col = brown(hx(wallHex(m, S.look[ci]), 1 - (1 - S.wallH[i] / 255) * 0.55)), r = col[0], g = col[1], b = col[2], y = S.baseY[ci] + L * H, sd = e === 0 || e === 3 ? -1 : 1, hz = e === 0 || e === 2, wx = X + ED[e][0] * T2, wz = Z + ED[e][1] * T2, o = (TH + 0.004) * sd;
        for (var w = -1; w <= 1; w += 2) {
          var u = hsh(gx * 3 + w, gz * 5 + L, 100 + e), brick = r - g >= 0.35 * r, nn = brick ? sd : sd * 0.62;      // (0.62: plain, and stained with the wall it lies on: `plainFix`)
          if (k === M.K_WINDOW && u < 0.42) {
            // a tongue: darkest at the middle of the window's head, the wall's own colour at its sides and its tip; on brick the courses
            // go on through it (a normal of full length), on plaster it is a stain
            var m0 = w * q, hw = ow * (1.0 + 0.5 * u), y0 = y + tp, y1 = y0 + H * (0.30 + 0.42 * u), kd = brick ? 0.42 : 0.40, kb = 0.80;
            for (var h = -1; h <= 1; h += 2) {
              var A = m0 + hw * h * 1.05, T1 = m0 + hw * h * 0.55, W0 = [r * kb, g * kb, b * kb], D0 = [r * kd, g * kd, b * kd], W1 = [r, g, b];
              // seen from outside, left to right: for the left half the outer edge comes first
              var lf = (h < 0) === (hz ? sd > 0 : sd < 0), p = lf ? [A, m0, m0, T1] : [m0, A, T1, m0], cs = lf ? [W0, D0, W1, W1] : [D0, W0, W1, W1], ys = [y0, y0, y1, y1];
              if (hz) B.quad(wx + p[0], ys[0], wz + o, wx + p[1], ys[1], wz + o, wx + p[2], ys[2], wz + o, wx + p[3], ys[3], wz + o, 0, 0, nn, r, g, b); else B.quad(wx + o, ys[0], wz + p[0], wx + o, ys[1], wz + p[1], wx + o, ys[2], wz + p[2], wx + o, ys[3], wz + p[3], nn, 0, 0, r, g, b);
              for (var v = 0, C = B.c, at = (B.n - 4) * 3; v < 4; v++) { C[at + v * 3] = cs[v][0]; C[at + v * 3 + 1] = cs[v][1]; C[at + v * 3 + 2] = cs[v][2]; }
            }
          } else if (!brick && u > 0.90) {          // here and there the plaster is off and the brick shows
            var a = w * q - q * (0.3 + 6 * (u - 0.9)) * 0.7, d = w * q + q * 0.5, z0b = y + H * 0.02, z1b = y + (k === M.K_WINDOW ? 0.70 * s : H * (0.3 + 4 * (u - 0.9)));
            if (hz) { if (sd > 0) B.quad(wx + a, z0b, wz + o, wx + d, z0b, wz + o, wx + d, z1b, wz + o, wx + a, z1b, wz + o, 0, 0, 1, 0.29, 0.176, 0.079); else B.quad(wx + d, z0b, wz + o, wx + a, z0b, wz + o, wx + a, z1b, wz + o, wx + d, z1b, wz + o, 0, 0, -1, 0.29, 0.176, 0.079); }
            else if (sd > 0) B.quad(wx + o, z0b, wz + d, wx + o, z0b, wz + a, wx + o, z1b, wz + a, wx + o, z1b, wz + d, 1, 0, 0, 0.29, 0.176, 0.079); else B.quad(wx + o, z0b, wz + a, wx + o, z0b, wz + d, wx + o, z1b, wz + d, wx + o, z1b, wz + a, -1, 0, 0, 0.29, 0.176, 0.079);
          }
        }
      }
    }
  };
  /** PLASTER HAS NO GRAIN ONE CAN SEE from the street: near the eye its faces take the shader's plain mode (a short normal). The
   *  painted grain and the rain streaks are for the range where a grain reads as age. `on` false gives them back. */
  CM._plain = function (S, c, on) {
    [c.mesh, c.tops].forEach(function (m) {
      if (!m) return; var N = m.geometry.attributes.normal, n = N.array, C = m.geometry.attributes.color.array, hit = false;
      for (var i = 0; i < n.length; i += 3) { if (n[i + 1] > 0.3 || n[i + 1] < -0.3) continue; var r = C[i], red = (r - C[i + 1]) / (r + 1e-4), l = (r + C[i + 1] + C[i + 2]) / 3; if (red > 0.24 || red < -0.02 || l < 0.5) continue; var a = Math.abs(n[i]) + Math.abs(n[i + 2]); if (on ? a > 0.8 : a < 0.56) { var k = on ? 0.5 : 2; n[i] *= k; n[i + 2] *= k; hit = true; } }
      if (hit) N.needsUpdate = true;
    });
  };
  /** Pavements with their kerbs along the main streets, and the tram rails: into the chunk's near mesh. */
  CM._street = function (S, c) {
    var V = CM.live; if (!V || !S.terrain.heightAt) return; var C = V.C, N = C.N, K = C.kind, off = V.off, CH = window.Structures.CHUNK, T = S.terrain, T2 = TILE * 0.5, W = 0.42, up = 0.036;
    var x0 = c.cx * CH, z0 = c.cz * CH; function kd(x, z) { return x < 0 || z < 0 || x >= N || z >= N ? STREET : K[z * N + x]; }
    for (var gz = z0; gz < z0 + CH; gz++) for (var gx = x0; gx < x0 + CH; gx++) {
      var px = gx - off, pz = gz - off; if (px < 0 || pz < 0 || px >= N || pz >= N || !C.main[pz * N + px]) continue; var X = cellCenter(gx), Z = cellCenter(gz);
      for (var e = 0; e < 4; e++) {
        var k = kd(px + ED[e][0], pz + ED[e][1]); if (k === STREET || k === SQUARE || k === RAIL || k === WATER) continue;
        var hz = e === 0 || e === 2, s = e === 0 || e === 3 ? -1 : 1, o1 = T2 * s, o0 = (T2 - W) * s, P = [];
        for (var q = 0; q < 2; q++) { var u = q ? T2 : -T2, ax = hz ? X + u : X + o0, az = hz ? Z + o0 : Z + u, bx = hz ? X + u : X + o1, bz = hz ? Z + o1 : Z + u; P.push(ax, GA(T, ax, az) + up, az, bx, GA(T, bx, bz) + up, bz); }
        var t = 0.17 + 0.03 * hsh(gx, gz, e + 80), fl = hz ? s > 0 : s < 0;
        if (fl) B.quad(P[3], P[4], P[5], P[9], P[10], P[11], P[6], P[7], P[8], P[0], P[1], P[2], 0, 1, 0, t, t * 0.98, t * 0.93); else B.quad(P[0], P[1], P[2], P[6], P[7], P[8], P[9], P[10], P[11], P[3], P[4], P[5], 0, 1, 0, t, t * 0.98, t * 0.93);
        var nx = hz ? 0 : -s, nz = hz ? -s : 0, k2 = t * 1.5;
        if (fl) B.quad(P[6], P[7] - 0.09, P[8], P[0], P[1] - 0.09, P[2], P[0], P[1], P[2], P[6], P[7], P[8], nx * 0.5, 0, nz * 0.5, k2, k2 * 0.98, k2 * 0.94); else B.quad(P[0], P[1] - 0.09, P[2], P[6], P[7] - 0.09, P[8], P[6], P[7], P[8], P[0], P[1], P[2], nx * 0.5, 0, nz * 0.5, k2, k2 * 0.98, k2 * 0.94);
      }
    }
    var R = CM._rails(C, off), l = R[c.cz * 4096 + c.cx]; if (l) for (var i = 0; i < l.length; i += 4) {
      var dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], d = Math.hypot(dx, dz) || 1, ux = -dz / d, uz = dx / d;
      for (var r = 0; r < 4; r++) { var m = (r < 2 ? -0.40 : 0.40) + (r & 1 ? 0.18 : -0.18), w = 0.013, ax2 = l[i] + ux * m, az2 = l[i + 1] + uz * m, bx2 = l[i + 2] + ux * m, bz2 = l[i + 3] + uz * m, ya = GA(T, ax2, az2) + 0.012, yb = GA(T, bx2, bz2) + 0.012;
        B.quad(ax2 + ux * w, ya, az2 + uz * w, bx2 + ux * w, yb, bz2 + uz * w, bx2 - ux * w, yb, bz2 - uz * w, ax2 - ux * w, ya, az2 - uz * w, 0, 0.5, 0, 0.30, 0.29, 0.28); }
      // the wire's poles, a pair every 36 m where they still stand, one in three leaning, and the span wire between them
      var id = Math.round(l[i] * 4) * 31 + Math.round(l[i + 1] * 4); if (((id % 12) + 12) % 12 !== 5) continue; var up2 = [];
      for (var sd = -1; sd <= 1; sd += 2) { var hv = hsh(id, sd, 110); if (hv < 0.36) continue; var bx = l[i] + ux * 1.16 * sd, bz = l[i + 1] + uz * 1.16 * sd, by = GA(T, bx, bz), le = hv > 0.8 ? (hv - 0.8) * 1.6 : 0.012, tx = bx - ux * sd * le * 1.9, tz = bz - uz * sd * le * 1.9, ty = by + 1.9, pw = 0.024;
        for (var pf = 0; pf < 4; pf++) { var ca = [1, 1, -1, -1][pf] * pw, sa = [-1, 1, 1, -1][pf] * pw, cb = [1, -1, -1, 1][pf] * pw, sb = [1, 1, -1, -1][pf] * pw; B.quad(bx + cb, by, bz + sb, bx + ca, by, bz + sa, tx + ca * 0.6, ty, tz + sa * 0.6, tx + cb * 0.6, ty, tz + sb * 0.6, (ca + cb) * 10, 0, (sa + sb) * 10, 0.13, 0.135, 0.125); }
        up2.push(tx, ty, tz); }
      if (up2.length === 6) { var wm = [(up2[0] + up2[3]) / 2, (up2[1] + up2[4]) / 2 - 0.12, (up2[2] + up2[5]) / 2]; for (var wi = 0; wi < 2; wi++) { var pa = wi ? wm : up2.slice(0, 3), pb = wi ? up2.slice(3) : wm; for (var ws = 0; ws < 2; ws++) { var hh = 0.006, o1 = ws ? -1 : 1; B.quad(pa[0], pa[1] - hh * o1, pa[2], pb[0], pb[1] - hh * o1, pb[2], pb[0], pb[1] + hh * o1, pb[2], pa[0], pa[1] + hh * o1, pa[2], -(dx / d) * 0.5 * o1, 0, -(dz / d) * 0.5 * o1, 0.05, 0.05, 0.05); } } }
    }
  };
  /** THE RAILWAY'S TRACKS, on the viaduct and fanned out over the goods yard: a sleeper bed and two rails each, one mesh, laid on
   *  the ground as it finally is. */
  CM.railway = function (S) {
    var V = CM.live, L = S.lod122; if (!V || !L || L.rw || !S.terrain.heightAt) return; var C = V.C, off = V.off, T = S.terrain; B = B || new FB(); B.n = B.ni = 0;
    (C.D.tracks || []).forEach(function (p, n) { for (var i = 2; i < p.length; i += 2) {
      var ax = cellCenter(p[i - 2] + off) - TILE * 0.5, az = cellCenter(p[i - 1] + off) - TILE * 0.5, bx = cellCenter(p[i] + off) - TILE * 0.5, bz = cellCenter(p[i + 1] + off) - TILE * 0.5, dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz) || 1, ux = -dz / d, uz = dx / d; if (Math.min(ax, az, bx, bz) < -HALF + 2 || Math.max(ax, az, bx, bz) > HALF - 2) continue;
      var strip = function (m, w, up, r, g, b) { var q = [ax + ux * (m + w), az + uz * (m + w), bx + ux * (m + w), bz + uz * (m + w), bx + ux * (m - w), bz + uz * (m - w), ax + ux * (m - w), az + uz * (m - w)]; B.quad(q[0], GA(T, q[0], q[1]) + up, q[1], q[2], GA(T, q[2], q[3]) + up, q[3], q[4], GA(T, q[4], q[5]) + up, q[5], q[6], GA(T, q[6], q[7]) + up, q[7], 0, 0.5, 0, r, g, b); };
      if (hsh(i, n, 120) < 0.06) continue; strip(0, 0.32, 0.02, 0.105, 0.09, 0.075); strip(-0.18, 0.012, 0.035, 0.24, 0.20, 0.17); strip(0.18, 0.012, 0.035, 0.24, 0.20, 0.17);
    } });
    var g = B.geometry(); if (!g) return; var m = L.rw = new THREE.Mesh(g, S.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); S.group.add(m);
  };

  // ---- the country past the edge of the sheet (CITY-B, 25 Dec) ----------------------------------------------------------------------
  /** A map laid with `edge` (an option of CM.lay) does not end like a table top. Its margin is laid on once more, mirrored at the edge, the way STALINGRAD
   *  and OOSTERBEEK do it in their own files: the ground at the same heights, the houses' far level, the trees' far pictures, and then the horizon's haze.
   *  The first `near` cells wear the terrain's own material; past them the ground is a plain one that comes out at the same colours for a fraction of the
   *  price (the layered one, three fetches a surface and a relight, was most of what the edge cost). A river runs on in the game's OWN water: a strip of
   *  one flat colour shows where the real water stops. A mesh a side, so a view of the middle draws none of it. Drawing only: nobody walks there, nothing
   *  is hit there, no dice of the battle are thrown. */
  var PAST = CM.PAST = { steps: [56, 49, 43, 37, 32, 27, 23, 19, 16, 13, 10, 8, 6, 4, 3, 2, 1], near: 10, fade: 4, haze: 22, houses: 20, trees: 34, far: 0.55 };
  var quiet = function (f) { if (window.cosmeticScope) window.cosmeticScope(f); else f(); };
  /** THE MIDDLE OF THE RIVER, twice, for every row: the last cell of land on one side and the first on the other add up to it. Where the far bank lies past the rim the river is as wide as it is where the sheet has both (the middle
   *  value of those rows). A mean over seven rows, so a bank laid in cells comes out as a line. */
  CM.midRiver = function (wet, e) {
    var L = [], F = [], w = [], a = [], z, x; for (z = 0; z <= e; z++) { var at = -1, best = 0; L[z] = F[z] = -1; for (x = 0; x <= e + 1; x++) { var is = x <= e && wet(x, z); if (is && at < 0) at = x; if (!is && at >= 0) { if (x - at > best) { best = x - at; L[z] = at; F[z] = x; } at = -1; } } if (F[z] > 0 && F[z] <= e) w.push(F[z] - L[z]); }
    if (!w.length) return null; w.sort(function (p, q) { return p - q; }); w = w[w.length >> 1]; for (z = 0; z <= e; z++) { if (L[z] < 0) return null; if (F[z] > e) F[z] = Math.max(e + 1, L[z] + w); a[z] = L[z] + F[z] - 1; }
    a = a.map(function (v, i) { for (var s = 0, n = 0, k = -3; k <= 3; k++) if (a[i + k] !== undefined) { s += a[i + k]; n++; } return s / n; }); a.near = L; return a;      // `near`: the first cell of water in each row
  };
  /** THE TOWN ON THE FAR BANK: the first streets of the near bank as the far level has them, turned over across the river with the ground they stand on. What would come to lie on the sheet is left out. Every sixty-four rows a mesh */
  CM.bankHouses = function (S, axis, hang) {
    var M = window.Structures, CH = M && M.CHUNK, e = GRID - 1, a0 = cellCenter(0), n = 0; if (!CH || !S.chunks || !S.wallM) return 0; B = B || new FB();
    for (var top = 0; top < S.NC; top += 8) {
      B.n = B.ni = 0; for (var cz = top; cz < Math.min(S.NC, top + 8); cz++) { var mid = axis[Math.min(e, cz * CH + (CH >> 1))]; for (var cx = 0; cx < S.NC; cx++) if (mid - cx * CH > e + 1 && mid - cx * CH - CH < e + PAST.houses && S.chunks[cz * S.NC + cx]) CM.farEmit(S, cz * S.NC + cx); }
      if (!B.n) continue; var P = B.p, N = B.q, I = B.ix, i, k = 0, line = function (z) { var r = Math.max(0, Math.min(e, (z - a0) / TILE)), f = Math.floor(r); return axis[f] + (axis[Math.min(e, f + 1)] - axis[f]) * (r - f); };
      for (i = 0; i < B.n; i++) { P[i * 3] = a0 * 2 + line(P[i * 3 + 2]) * TILE - P[i * 3]; N[i * 3] = -N[i * 3]; }
      for (i = 0; i < B.ni; i += 6) { if ((P[I[i] * 3] + P[I[i + 2] * 3]) / 2 < a0 + (e + 0.6) * TILE) continue; for (var j = 0; j < 6; j += 3) { var b = I[i + j + 1]; I[k + j] = I[i + j]; I[k + j + 1] = I[i + j + 2]; I[k + j + 2] = b; } k += 6; }
      if (!k) continue; var g = new THREE.BufferGeometry(), v = B.n; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(v * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(v * 4), 4, true)); g.setAttribute('cw', new THREE.BufferAttribute(new Uint8Array(v * 4), 4));
      LOD.pack(g.attributes, 0); g.setIndex(new THREE.BufferAttribute(I.slice(0, k), 1)); hang(g, CM.farMat(), S.lod122.edge.on, true, 0, 'bank'); n += k / 3;
    }
    return n;
  };
  CM.past = function (S) {
    var L = S.lod122, T = S.terrain, gm = T && T.mesh, A = gm && gm.geometry && gm.geometry.attributes; if (!L || L.edge || !window.THREE || !A || !A.color) return;
    if (T.flush) T.flush();      // what a map recoloured last (`_drawOv120`) is in the field's corners before they are copied (CITY-A, Berlin)
    var G = GRID, e = G - 1, far = PAST.steps, deep = far[0], nr = PAST.near, E = L.edge = { on: new THREE.Group(), made: [], river: [], back: T.backdrop }, i;
    E.on.name = 'city122 edge'; E.on.matrixAutoUpdate = false; S.group.add(E.on); if (E.back) E.back.visible = false;      // the flat sheet under every map comes out another grey than the sky behind it: with it gone the haze ends in the sky
    var back = function (g) { return g < 0 ? -g : g > e ? 2 * e - g : g; }, out = function (g) { return g < 0 ? -g : g > e ? g - e : 0; }, off = function (x, z) { return Math.max(out(x), out(z)); };
    // A RIVER ALONG THE EAST RIM (`edge: { bank: true }`): mirrored at the rim it had its far bank as an island, with a second river and a second town behind it. Out there the country is the NEAR bank, mirrored
    // across the middle of the river row by row (`midRiver`): water as far as the river is wide, then the quay, then the ruins of the first streets. Within four cells its ground comes to the heights of the rim.
    var H = function (x, z) { return A.position.array[(z * G + x) * 3 + 1]; }, axis = E.axis = CM.live && CM.live.edge && CM.live.edge.bank ? CM.midRiver(function (x, z) { return H(x, z) < T.waterY; }, e) : null;
    var bx = function (gx, gz) { return axis && gx > e ? (gx - e < 3 ? e : Math.max(0, Math.min(e, Math.round(axis[back(gz)] - gx)))) : back(gx); };      // the column a cell out there has its colours from
    var hs = function (gx, gz) { var z = back(gz); if (!axis || gx <= e) return H(back(gx), z); var p = Math.max(0, Math.min(e, axis[z] - gx)), f = Math.floor(p), q = Math.min(1, (gx - e) / 4), y = H(f, z) * (1 - p + f) + H(Math.min(e, f + 1), z) * (p - f); if (p < axis.near[z] - 1) y = Math.max(y, T.waterY + 0.25); q = q * q * (3 - 2 * q); return H(e, z) * (1 - q) + y * q; };      // (behind the bank no water: the near side's harbour is not over there)
    var low = far.map(function (d) { return -d; }), high = far.slice().reverse().map(function (d) { return e + d; }), seq = function (a, b, s) { var o = []; for (; a <= b; a += s || 1) o.push(a); return o; };
    var hang = function (g, mat, on, shade, order, name) { g.computeBoundingSphere(); var M = new THREE.Mesh(g, mat); M.name = name || ''; M.receiveShadow = !!shade; M.castShadow = false; M.matrixAutoUpdate = false; M.updateMatrix(); if (order) M.renderOrder = order; E.made.push(g); on.add(M); return M; };
    var wear = function (M, of) { Object.defineProperty(M, 'material', { get: function () { return of.material; }, set: function () { } }); return M; };      // whatever the ground, or the water, wears
    var hm = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }); E.made.push(hm);                                       // the horizon's own colour, what the fog mixes toward and nothing else
    hm.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace(/float fogFactor = [^;]+;/g, 'float fogFactor = 1.0;')); }; hm.customProgramCacheKey = function () { return 'haze122'; };

    // A SHEET of the grid lines X by Z, of the quads that `keep` lets through; corners that `sunk` names lie a hand lower, under the sheet they are lapped by
    var sheet = function (X, Z, keep, sunk) {
      var id = {}, at = [], I = [], v = function (a, b) { var k = b * 4096 + a; if (id[k] === undefined) { id[k] = at.length; at.push([X[a], Z[b], sunk && sunk(X[a], Z[b]) ? 0.06 : 0]); } return id[k]; };
      for (var j = 0; j + 1 < Z.length; j++) for (var i = 0; i + 1 < X.length; i++) if (keep(X[i], X[i + 1], Z[j], Z[j + 1])) { var a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1); I.push(a, d, b, b, d, c); }
      return { at: at, I: I };
    };
    var dress = function (q, names) {                                            // the field's own values at the mirrored cell
      var g = new THREE.BufferGeometry(), n = q.at.length;
      names.forEach(function (name) {
        var s = A[name], z = s.itemSize, to = new s.array.constructor(n * z);
        q.at.forEach(function (p, v) { var f = (back(p[1]) * G + bx(p[0], p[1])) * z; for (var w = 0; w < z; w++) to[v * z + w] = s.array[f + w];
          if (name === 'position') { to[v * 3] = cellCenter(p[0]); to[v * 3 + 1] = hs(p[0], p[1]) - p[2]; to[v * 3 + 2] = cellCenter(p[1]); }
          if (name === 'normal') { if (out(p[0])) to[v * z] *= -1; if (out(p[1])) to[v * z + 2] *= -1;
            if (axis && p[0] > e) { var nx = hs(p[0] - 1, p[1]) - hs(p[0] + 1, p[1]), nz = hs(p[0], p[1] - 1) - hs(p[0], p[1] + 1), nl = Math.hypot(nx, 2 * TILE, nz); to[v * z] = nx / nl; to[v * z + 1] = 2 * TILE / nl; to[v * z + 2] = nz / nl; } } });
        g.setAttribute(name, new THREE.BufferAttribute(to, z, s.normalized));
      });
      g.setIndex(q.I); return g;
    };
    var put = function (g, q, name, w, f) { var o = new Float32Array(q.at.length * w); q.at.forEach(function (p, k) { var r = f(p[0], p[1], p[2]); for (var z = 0; z < w; z++) o[k * w + z] = r[z]; }); g.setAttribute(name, new THREE.BufferAttribute(o, w)); };

    // THE NEAR GROUND, a line of corners for every cell, so its rim is the field's own; one cell of it goes in under the field
    var names = Object.keys(A), all = seq(-nr, e + nr), rows = seq(0, e), lapX = function (x0, x1) { return x0 >= 0 && x1 <= e; };
    [[all, seq(-nr, 1), function (a, b, c) { return c < 0 || lapX(a, b); }, function (x, z) { return z > 0 && !out(x); }], [all, seq(e - 1, e + nr), function (a, b, c, d) { return d > e || lapX(a, b); }, function (x, z) { return z < e && !out(x); }],
     [seq(-nr, 1), rows, function () { return true; }, function (x) { return x > 0; }], [seq(e - 1, e + nr), rows, function () { return true; }, function (x) { return x < e; }]].forEach(function (q) {      // north, south, west, east
      wear(hang(dress(sheet(q[0], q[1], q[2], q[3]), names), gm.material, E.on, true, 0, 'near'), gm).onBeforeRender = function () { if (!E.wood) quiet(function () { trees(S, E, ground); }); };
    });

    // THE PLAIN GROUND past it, a line of corners every second cell: the field's colours times the lie of the land (assets/groundsplat.js: lush in one place and dry in the next, forty and a hundred and forty metres
    // across), worked out at the corners by the same noise in the same places, and the one big sample of grass that gives a field its structure at this range. Rain and snow (assets/weather119.js) as an average.
    var GS = window.GroundSplat, U = GS && GS.enabled !== false && GS.uniforms, SP = ['splatA', 'splatB', 'splatC', 'splatD', 'splatE'].map(function (k) { return A[k]; }), has = !!(U && U.uGMacLo && U.uGFarL && SP.every(Boolean)), WX = window.Weather119 && window.Weather119.uniforms;
    var land = function (which) { return function (gx, gz) { var s = (back(gz) * G + bx(gx, gz)) * 4, o = [0, 0, 0, 0], t = 0; if (has) for (var k = 0; k < U.uGMacLo.value.length; k++) { var w = SP[k >> 2].array[s + (k & 3)], m = U[which].value[k]; if (!w) continue; o[0] += w * m.x; o[1] += w * m.y; o[2] += w * m.z; o[3] += w * U.uGFarL.value[k]; t += w; }
      return t ? o.map(function (v) { return v / t; }) : [1, 1, 1, 0]; }; };
    var plain = function (clear) {
      var m = new PaintedMaterial({ vertexColors: true, roughness: 1 }); if (clear) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; }
      m.onBeforeCompile = function (sh) {
        if (!has) return; ['uGMacro', 'uGMacAmt', 'uGAlb'].forEach(function (k) { sh.uniforms[k] = U[k]; }); if (WX) ['uWxOn', 'uWxS', 'uWxSnowC'].forEach(function (k) { sh.uniforms[k] = WX[k]; });
        var pf = new THREE.Vector2(); sh.uniforms.uPastF = { get value() { return pf.set(U.uGScale.value[0] * U.uGFar.value, GS.ready ? PAST.far : 0); } }; sh.uniforms.uPastM = { get value() { return U.uGMean.value[0]; } };
        sh.vertexShader = 'attribute vec4 aLo; attribute vec4 aHi; uniform vec3 uGMacro; uniform float uGMacAmt; varying vec3 vPast;\nfloat pastH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat pastN(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f); return mix(mix(pastH(i), pastH(i + vec2(1.0, 0.0)), u.x), mix(pastH(i + vec2(0.0, 1.0)), pastH(i + vec2(1.0, 1.0)), u.x), u.y); }\n'
          + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n{ vec2 q = (modelMatrix * vec4(position, 1.0)).xz; float v = pastN(q * uGMacro.x) * 0.55 + pastN(q * uGMacro.y + 31.7) * 0.45; v = smoothstep(0.18, 0.82, v + (pastN(q * uGMacro.z + 7.3) - 0.5) * 0.18); vColor.xyz *= mix(vec3(1.0), mix(aLo.xyz, aHi.xyz, v), uGMacAmt); vPast = vec3(q, aLo.w); }');
        sh.fragmentShader = 'precision highp sampler2DArray;\nuniform sampler2DArray uGAlb; uniform vec2 uPastF; uniform vec3 uPastM; varying vec3 vPast;\n' + (WX ? 'uniform float uWxOn; uniform vec4 uWxS; uniform vec4 uWxSnowC;\n' : '')
          + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 a = texture(uGAlb, vec3(mat2(0.799, -0.602, 0.602, 0.799) * vPast.xy * uPastF.x + vec2(0.37, 0.61), 0.0)).rgb; a = a * (a * (a * 0.305306011 + 0.682171111) + 0.012522878) / uPastM; diffuseColor.rgb *= mix(vec3(1.0), a, uPastF.y * vPast.z); }\n'
            + (WX ? 'if (uWxOn > 0.5) { float sn = uWxS.z > 0.0 ? smoothstep(1.0 - uWxS.z * 1.25, 1.16 - uWxS.z * 1.25, 0.5) : 0.0; diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.28 * uWxS.x), uWxSnowC.rgb, sn); }\n' : ''));
      };
      m.customProgramCacheKey = function () { return 'past122' + (has ? 1 : 0) + (WX ? 1 : 0); }; cloudShadeMaterial(m, true); E.made.push(m); return m;
    };
    var pm = plain(false), lowF = low.filter(function (g) { return g <= -nr; }), highF = high.filter(function (g) { return g >= e + nr; }), mid = seq(-nr + 2, e + nr - 2, 2), full = lowF.concat(mid, highF), midZ = [-nr].concat(mid, [e + nr]), inner = function (a, b) { return a >= -nr && b <= e + nr; };
    [[full, lowF.concat([-nr + 2]), function (a, b, c) { return c < -nr || inner(a, b); }, function (x, z) { return z > -nr; }], [full, [e + nr - 2].concat(highF), function (a, b, c, d) { return d > e + nr || inner(a, b); }, function (x, z) { return z < e + nr; }],
     [lowF.concat([-nr + 2]), midZ, function () { return true; }, function (x) { return x > -nr; }], [[e + nr - 2].concat(highF), midZ, function () { return true; }, function (x) { return x < e + nr; }]].forEach(function (q) {
      var s = sheet(q[0], q[1], q[2], q[3]), g = dress(s, ['position', 'normal', 'color']); put(g, s, 'aLo', 4, land('uGMacLo')); put(g, s, 'aHi', 4, land('uGMacHi')); hang(g, pm, E.on, false, 0, 'plain');
      // THE HAZE, the same corners two metres higher, so the ground never comes through it: nothing at `haze` cells from the edge, all of it at the rim
      var u = function (x, z) { var r = Math.max(0, Math.min(1, (off(x, z) - PAST.haze) / (deep - PAST.haze - 2))); return r * r * (3 - 2 * r); }, z = sheet(q[0], q[1], function (a, b, c, d) { return Math.max(off(a, c), off(b, d), off(a, d), off(b, c)) > PAST.haze; }), h = new THREE.BufferGeometry();
      put(h, z, 'position', 3, function (x, y) { return [cellCenter(x), Math.max(T.waterY, hs(x, y)) + 0.5, cellCenter(y)]; }); put(h, z, 'normal', 3, function () { return [0, 1, 0]; }); put(h, z, 'color', 4, function (x, y) { return [1, 1, 1, u(x, y)]; }); h.setIndex(z.I); hang(h, hm, E.on, false, 1, 'haze');
    });
    // …AND WHERE THE TWO GROUNDS MEET the plain one comes in over the near one across `fade` cells, ragged; on dry ground only: the river's bed is under water anyway
    var fs = sheet(all, all, function (a, b, c, d) { return Math.max(off(a, c), off(b, d), off(a, d), off(b, c)) > nr - PAST.fade && Math.min(hs(a, c), hs(b, c), hs(a, d), hs(b, d)) >= T.waterY; });
    if (fs.I.length) { var fg = dress(fs, ['position', 'normal']), fc = A.color; put(fg, fs, 'color', 4, function (x, z) { var o = off(x, z), s = (back(z) * G + bx(x, z)) * fc.itemSize; return [fc.array[s], fc.array[s + 1], fc.array[s + 2], o >= nr ? 1 : o <= nr - PAST.fade ? 0 : Math.max(0, Math.min(1, (o - nr + PAST.fade) / PAST.fade + (hsh(x, z, 92) - 0.5) * 0.7))]; });
      put(fg, fs, 'aLo', 4, land('uGMacLo')); put(fg, fs, 'aHi', 4, land('uGMacHi')); hang(fg, plain(true), E.on, false, -1, 'fade'); }

    // THE RIVER, a child of the game's water: at its level, in its material, drawn with it into its half-size picture. Every line of cells along the edge has its own column, so the waves meet
    var W = T._hasWater && T.water, line = []; for (i = 0; i <= e; i++) line.push(i);
    if (W) [[low.concat(line, high), low.concat([0])], [low.concat(line, high), [e].concat(high)], [low.concat([0]), line], [[e].concat(high), line]].forEach(function (q) {
      var X = q[0], Z = q[1], id = {}, at = [], I = [], P = [], v = function (a, b) { var k = b * 4096 + a; if (id[k] === undefined) { id[k] = at.length; at.push([X[a], Z[b]]); } return id[k]; };
      for (var j = 0; j + 1 < Z.length; j++) for (i = 0; i + 1 < X.length; i++) { if (Math.min(hs(X[i], Z[j]), hs(X[i + 1], Z[j]), hs(X[i], Z[j + 1]), hs(X[i + 1], Z[j + 1])) >= T.waterY) continue; var a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1); I.push(a, d, b, b, d, c); }
      if (!I.length) return; var g = new THREE.BufferGeometry(), wet = { at: at }, lie = function (name, w, f) { put(g, wet, name, w, f); };
      lie('position', 3, function (x, z) { return [cellCenter(x), 0, cellCenter(z)]; }); lie('normal', 3, function () { return [0, 1, 0]; }); lie('uv', 2, function (x, z) { return [x / e, 1 - z / e]; });
      lie('color', 3, function () { return [0.2, 0.3, 0.3]; }); lie('aWaterG', 1, function (x, z) { return [hs(x, z) - T.waterY]; });
      // what assets/water120.js reads: the bed, the flow and the shelter; metres from the bank; no ford; nothing out there for a ray to meet but the sky (its skyline ends with the field). All of it there from
      // the start (three r128 sets a program's attributes up once), the river's own values as soon as they are worked out (`pull`)
      lie('aW120', 4, function (x, z) { return [hs(x, z), 0, 0, 0.3]; }); lie('aW120S', 1, function () { return [20]; }); lie('aW120F', 1, function () { return [0]; }); lie('aW120X', 2, function () { return [1e3, 1e3]; }); lie('aW120E', 4, function () { return [1e3, 1e3, 1e3, 1e3]; });
      g.setIndex(I); var M = wear(hang(g, W.material, W, W.receiveShadow, 0, 'river'), W), done = false; E.river.push(M);
      M.onBeforeRender = function () {
        var F = W.geometry.attributes, y = F.aW120, game = window.game, wt = game && game.wt120, B = g.attributes; if (done || !F.color || F.color.count !== G * G || (y && (y.count !== G * G || !wt || wt._map !== game.mapDef))) return; if (!y && game && game.water120 === true) return; done = true;
        at.forEach(function (p, k) { var s = back(p[1]) * G + bx(p[0], p[1]), x_ = out(p[0]) ? -1 : 1, z_ = out(p[1]) ? -1 : 1, w; for (w = 0; w < 3; w++) B.color.array[k * 3 + w] = F.color.array[s * F.color.itemSize + w]; if (!y) return;
          // downstream goes on over the edge: what runs along the edge turns round in the mirror, what crosses it does not
          B.aW120.array[k * 4 + 1] = y.array[s * 4 + 1] * z_; B.aW120.array[k * 4 + 2] = y.array[s * 4 + 2] * x_; B.aW120.array[k * 4 + 3] = y.array[s * 4 + 3]; if (F.aW120S) B.aW120S.array[k] = F.aW120S.array[s]; });
        B.color.needsUpdate = B.aW120.needsUpdate = B.aW120S.needsUpdate = true;
      };
    });
    /** the height of what is drawn out there: between the corners of the grid */
    function ground(gx, gz) { var f = function (g) { if (g >= -nr && g < e + nr) { var a = Math.floor(g); return [a, a + 1, g - a]; } var F_ = g < 0 ? lowF : highF, r = 0; while (r + 2 < F_.length && F_[r + 1] < g) r++; return [F_[r], F_[r + 1], (g - F_[r]) / (F_[r + 1] - F_[r])]; }, a = f(gx), b = f(gz);
      return (hs(a[0], b[0]) * (1 - a[2]) + hs(a[1], b[0]) * a[2]) * (1 - b[2]) + (hs(a[0], b[1]) * (1 - a[2]) + hs(a[1], b[1]) * a[2]) * b[2]; }
    trees(S, E, ground); if (axis) E.town = CM.bankHouses(S, axis, hang);
  };
  /** the trees of the margin behind the edge: the trees' own far pictures (assets/trees120.js), one draw a side, thinner the farther out */
  function trees(S, E, yAt) {
    var g = window.game, B = g && g.obstacles && g.obstacles.batcher, T1 = window.Trees120, I = B && B._t120Imp, e = GRID - 1; if (E.wood || !I || !T1 || !I.geometry || !I.geometry.attributes.t120v) return; E.wood = true;
    var a0 = cellCenter(0), H = [[], [], [], []];
    B.batches.forEach(function (im) {
      var C = im.userData && im.userData.cull, t = C && C.t120; if (!t || !(t.slot >= 0) || !C.all) return;
      for (var i = 0; i < C.n; i++) { if (C.sph[i * 4 + 3] < 0) continue; var x = C.all[i * 16 + 12], z = C.all[i * 16 + 14], gx = (x - a0) / TILE, gz = (z - a0) / TILE;
        for (var u = -1; u <= 1; u++) for (var v = -1; v <= 1; v++) { if (!u && !v) continue; var X = u < 0 ? -gx : u > 0 ? (E.axis ? E.axis[Math.max(0, Math.min(e, Math.round(gz)))] : 2 * e) - gx : gx, Z = v < 0 ? -gz : v > 0 ? 2 * e - gz : gz, d = Math.max(X < 0 ? -X : X > e ? X - e : 0, Z < 0 ? -Z : Z > e ? Z - e : 0);
          if (d < 1.2 || (u > 0 && X < e) || d > PAST.trees || (d > 12 && hsh(Math.round(X), Math.round(Z), 91) < (d - 12) / 30)) continue; H[v < 0 ? 0 : v > 0 ? 1 : u < 0 ? 2 : 3].push([C.all, i, a0 + X * TILE, a0 + Z * TILE, C.all[i * 16 + 13] - g.terrain.heightAt(x, z) + yAt(X, Z), t.slot]); } }
    });
    H.forEach(function (Q) {
      if (!Q.length) return; var im = T1.Imp.mesh(Q.length), M = im.instanceMatrix.array, V = im.geometry.attributes.t120v.array, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      Q.forEach(function (q, j) { for (var k = 0; k < 16; k++) M[j * 16 + k] = q[0][q[1] * 16 + k]; M[j * 16 + 12] = q[2]; M[j * 16 + 13] = q[4]; M[j * 16 + 14] = q[3]; V[j] = q[5]; [q[2], q[4], q[3]].forEach(function (w, k) { lo[k] = Math.min(lo[k], w); hi[k] = Math.max(hi[k], w); }); });
      im.userData = {}; im.castShadow = im.receiveShadow = false; im.count = Q.length; im.frustumCulled = true; im.matrixAutoUpdate = false; im.updateMatrix();
      im.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 8);
      E.made.push({ dispose: function () { im.geometry.dispose(); if (im.dispose) im.dispose(); } }); im.name = 'wood'; E.on.add(im);
    });
  }
  CM.pastGone = function (S) {
    var E = S.lod122 && S.lod122.edge; if (!E) return; S.lod122.edge = null; if (E.back) E.back.visible = true; S.group.remove(E.on); E.river.forEach(function (M) { if (M.parent) M.parent.remove(M); }); E.made.forEach(function (q) { q.dispose(); });
  };
  /** the houses along the edge once more behind it, mirrored with their ground: the far level's own tile, turned over */
  CM.pastHouses = function (S, t, c) {
    if (!t.mesh || !t.full || !t.ni) return; var n = CM.lod.TILE * window.Structures.CHUNK, x0 = ((c.cx / CM.lod.TILE) | 0) * n, z0 = ((c.cz / CM.lod.TILE) | 0) * n, bank = !!(CM.live && CM.live.edge && CM.live.edge.bank), ax = function (a, across) { var o = [null]; if (a < PAST.houses) o.push(cellCenter(0) * 2); if (GRID - a - n < PAST.houses && !across) o.push(cellCenter(GRID - 1) * 2); return o; }, A = t.mesh.geometry.attributes; t.mir = [];
    ax(x0, bank).forEach(function (X) { ax(z0).forEach(function (Z) {
      if (X === null && Z === null) return; var g = new THREE.BufferGeometry(), v, turned = (X === null) !== (Z === null);
      ['position', 'normal', 'color', 'cw'].forEach(function (k) { var s = A[k], w = s.itemSize, o = s.array.slice(0, t.vn * w); [X, Z].forEach(function (at, q) { if (at === null || (k !== 'position' && k !== 'normal')) return; for (v = q * 2; v < o.length; v += w) o[v] = k === 'position' ? at - o[v] : o[v] === -128 ? 127 : -o[v]; }); g.setAttribute(k, new THREE.BufferAttribute(o, w, s.normalized)); });
      var f = t.full.slice(0, t.ni); if (turned) for (v = 0; v < f.length; v += 3) { var h = f[v + 1]; f[v + 1] = f[v + 2]; f[v + 2] = h; } g.setIndex(new THREE.BufferAttribute(f, 1)); g.computeBoundingSphere();
      var M = new THREE.Mesh(g, t.mesh.material); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); S.group.add(M); t.mir.push(M);
    }); });
  };
  /** the tram lines cut into three-metre pieces, by chunk */
  CM._rails = function (C, off) {
    if (C.rails && C.railsOff === off) return C.rails; var R = {}, CH = window.Structures.CHUNK;
    (C.D.tram || []).forEach(function (p) { for (var i = 2; i < p.length; i += 2) { var ax = cellCenter(p[i - 2] + off) - TILE * 0.5, az = cellCenter(p[i - 1] + off) - TILE * 0.5, bx = cellCenter(p[i] + off) - TILE * 0.5, bz = cellCenter(p[i + 1] + off) - TILE * 0.5, n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.75));
      for (var k = 0; k < n; k++) { var u = k / n, v = (k + 1) / n, x = ax + (bx - ax) * u, z = az + (bz - az) * u, cx = Math.floor(worldToCell(x) / CH), cz = Math.floor(worldToCell(z) / CH); (R[cz * 4096 + cx] = R[cz * 4096 + cx] || []).push(x, z, ax + (bx - ax) * v, az + (bz - az) * v); } } });
    C.railsOff = off; return (C.rails = R);
  };
  /** a box turned by yaw and pitched, five faces, plain (a short normal: fabric.js draws it as it is) */
  FB.prototype.lump = function (cx, cy, cz, sx, sy, sz, yaw, pitch, r, g, b) {
    var cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), hx0 = sx / 2, hy0 = sy / 2, hz0 = sz / 2;
    function P(x, y, z) { var X = x * cp - y * sp, Y = x * sp + y * cp; return [cx + X * cs + z * sn, cy + Y, cz - X * sn + z * cs]; }
    var p = [P(-hx0, -hy0, hz0), P(hx0, -hy0, hz0), P(hx0, hy0, hz0), P(-hx0, hy0, hz0), P(-hx0, -hy0, -hz0), P(hx0, -hy0, -hz0), P(hx0, hy0, -hz0), P(-hx0, hy0, -hz0)], self = this;
    function f(a, b1, c, d, nx, ny, nz, k) { var X = nx * cp - ny * sp, Y = nx * sp + ny * cp; self.quad(p[a][0], p[a][1], p[a][2], p[b1][0], p[b1][1], p[b1][2], p[c][0], p[c][1], p[c][2], p[d][0], p[d][1], p[d][2], (X * cs + nz * sn) * 0.5, Y * 0.5, (-X * sn + nz * cs) * 0.5, r * k, g * k, b * k); }
    f(3, 2, 6, 7, 0, 1, 0, 1); f(0, 1, 2, 3, 0, 0, 1, 0.94); f(5, 4, 7, 6, 0, 0, -1, 0.94); f(1, 5, 6, 2, 1, 0, 0, 0.9); f(4, 0, 3, 7, -1, 0, 0, 0.9);
  };
  /** THE DEBRIS of a chunk close to the eye: brick, plaster lumps, stone and charred beams on every cell of rubble, inside the
   *  ruins and spilled at the foot of the fronts. Drawing only, placed by hash: the simulation's rubble is the surface. */
  CM.debris = function (S, c) {
    B = B || new FB(); B.n = B.ni = 0; var T = S.terrain, G = GRID, CH = window.Structures.CHUNK, x0 = c.cx * CH, z0 = c.cz * CH, R = TYPE.rubble, CR = TYPE.cityrubble;
    for (var gz = z0; gz < Math.min(G, z0 + CH); gz++) for (var gx = x0; gx < Math.min(G, x0 + CH); gx++) {
      var i = gz * G + gx, t = T.type[i], open = t === R || t === CR, n = 0; if (!open) { var by = 0; for (var e = 0; e < 4; e++) { var a = gx + ED[e][0], b = gz + ED[e][1]; if (a >= 0 && b >= 0 && a < G && b < G && (T.type[b * G + a] === R || T.type[b * G + a] === CR)) by++; } if (!by || t === TYPE.water) continue; n = 3; } else n = 13;
      if (S.skip118 && S.skip118[i]) continue; var X = cellCenter(gx), Z = cellCenter(gz), house = S.mask[i] && S.bid[i];
      for (var k = 0; k < n; k++) {
        var u = hsh(gx * 17 + k, gz * 13, 90), v = hsh(gx * 17 + k, gz * 13, 91), w = hsh(gx * 17 + k, gz * 13, 92), q = hsh(gx * 17 + k, gz * 13, 93), px = X + (u - 0.5) * TILE, pz = Z + (v - 0.5) * TILE, y = house ? S.baseY[i] + 0.01 : GA(T, px, pz), yaw = q * 6.28, s = 0.045 + 0.085 * v * v, tl = (u - 0.5) * 1.1;
        if (w < 0.50) { var br = 0.8 + 0.35 * q; B.lump(px, y + s * 0.22, pz, s * (1.3 + q), s * (0.45 + 0.4 * u), s * (0.7 + 0.5 * v), yaw, tl, 0.26 * br, 0.158 * br, 0.095 * br); }
        else if (w < 0.80) { var pl = 0.27 + 0.13 * q; B.lump(px, y + s * 0.16, pz, s * (1.6 + q), s * 0.32, s * (1.0 + 0.7 * v), yaw, tl * 0.8, pl, pl * 0.95, pl * 0.84); }
        else if (w < 0.93) { var st = 0.22 + 0.09 * q; B.lump(px, y + s * 0.22, pz, s * (1.0 + 0.6 * q), s * 0.7, s * (0.8 + 0.5 * u), yaw, tl, st, st * 0.95, st * 0.87); }
        else { var ln = 0.45 + 0.7 * q, pt = 0.05 + 0.34 * v; B.lump(px, y + 0.018 + ln * 0.5 * Math.sin(pt), pz, ln, 0.04, 0.045, yaw, pt, 0.085, 0.07, 0.055); }      // a beam: one end on the ground
      }
    }
    return B.geometry();
  };

  /** Levels by distance from the eye. R: full detail inside it (world units); a chunk goes back past R + HYST. */
  var LOD = CM.lod = { R: 92, HYST: 16, CLOSE: 46, FPV_R: 72, ALL: 30, PAD: 10, CAST: true, CAST_R: 30, MS: 3.5, BOOT_MS: 700, FOV: 50, every: 4, TILE: 4 };
  LOD.arm = function (S) {
    LOD.wrap(Object.getPrototypeOf(S)); LOD.wrapShadow(); CM.plainFix(S.mat); CM.on.value = 1; CM.thin(S.terrain);
    S.lod122 = { near: new Uint8Array(S.NC * S.NC), boot: true, n: 0, q: [], tiles: {}, cast: [], stat: { up: 0, down: 0, far: 0, tiles: 0, ms: 0, maxMs: 0 } };
  };
  LOD.wrap = function (P) {
    if (P._lod122) return; P._lod122 = true;
    var rebuild = P._rebuildChunk, update = P.update, clear = P.clear; LOD._stock = rebuild;
    P._rebuildChunk = function (k) {
      var L = this.lod122, c = this.chunks[k]; if (!L || !c) return rebuild.call(this, k);
      if (L.job && L.job.k === k) LOD.dropJob(this);      // (hit between the two halves of its building: it begins again)
      if (L.near[k]) {
        c.farOld = true; LOD.dropTops(this, c);      // (its shadow is the far level's, beside the eye its own as well)
        var tops = CM._topList(this, c); rebuild.call(this, k); CM._topShow(this, tops); CM._finish(this, c); CM._topMesh(this, c, tops); if (c.debOn) CM._plain(this, c, true); if (LOD.CAST) { if (c.mesh) c.mesh.castShadow = false; if (c.tops) c.tops.castShadow = false; if (!LOD._rising) LOD.refresh(this, k, c); }      // (hit while near: its shadow, and what it will look like from afar, now)
        return;
      }
      LOD.refresh(this, k, c);
    };
    P.update = function (dt, ms) { if (this.lod122) LOD.tick(this); return update.call(this, dt, ms); };
    P.clear = function () {
      var L = this.lod122; if (L) { L.job = null; for (var i = 0; i < this.chunks.length; i++) { var c = this.chunks[i]; if (c) { c.debOn = false; LOD.dropTops(this, c); LOD.dropDebris(this, c); } } for (var t in L.tiles) LOD.dropTile(this, L.tiles[t]); if (L.rw) { this.group.remove(L.rw); L.rw.geometry.dispose(); } }
      CM.groundOrder(this, false); CM.pastGone(this); this.lod122 = null; CM.on.value = 0; return clear.call(this);
    };
  };
  LOD.dropDebris = function (S, c) { if (c.deb) { S.group.remove(c.deb); c.deb.geometry.dispose(); c.deb = null; } if (c.debOn && c.mesh) CM._plain(S, c, false); c.debOn = false; };
  LOD.debris = function (S, c) { LOD.dropDebris(S, c); c.debOn = true; CM._plain(S, c, true); var g = CM.debris(S, c); if (!g) return; var m = c.deb = new THREE.Mesh(g, S.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); S.group.add(m); };
  LOD.dropTops = function (S, c) { if (c.tops) { S.group.remove(c.tops); c.tops.geometry.dispose(); c.tops = null; } };
  /** take a near chunk's meshes off the graph and out of memory */
  LOD.drop = function (S, c) {
    c.debOn = false; LOD.dropTops(S, c); LOD.dropDebris(S, c);
    if (c.mesh) { S.group.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    if (c.glass) { S.group.remove(c.glass); c.glass.geometry.dispose(); c.glass = null; }
    if (c.inner) { if (c.inner.parent) c.inner.parent.remove(c.inner); c.inner.geometry.dispose(); c.inner = null; } c.innerOk = false;
  };
  // THE FAR LEVEL IS DRAWN IN TILES of 4 x 4 chunks: a whole city in some 130 draws instead of 1,500. A tile holds every one of
  // its chunks; a chunk that is near has its triangles folded to nothing in the index (`hide`) and unfolded when it goes
  // back (`show`). A far chunk that was hit is written again behind the rest, in the slack each buffer keeps.
  LOD.tileKey = function (c) { return ((c.cz / LOD.TILE) | 0) * 4096 + ((c.cx / LOD.TILE) | 0); };
  LOD.tile = function (S, c) { var T = S.lod122.tiles, k = LOD.tileKey(c); return T[k] || (T[k] = { r: {}, mesh: null, vn: 0, ni: 0 }); };
  LOD.dropTile = function (S, t) {
    if (t.mir) { t.mir.forEach(function (M) { S.group.remove(M); M.geometry.dispose(); }); t.mir = null; }
    if (t.cast) { S.group.remove(t.cast); var l = S.lod122 && S.lod122.cast, i = l ? l.indexOf(t.cast) : -1; if (i >= 0) l.splice(i, 1); t.cast.geometry.dispose(); t.cast = null; }
    if (t.mesh) { S.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh = null; }
  };
  LOD.buildTile = function (S, t, c) {
    var L = S.lod122, x0 = ((c.cx / LOD.TILE) | 0) * LOD.TILE, z0 = ((c.cz / LOD.TILE) | 0) * LOD.TILE, x, z, k; B = B || new FB(); B.n = B.ni = 0; t.r = {};
    for (z = z0; z < Math.min(S.NC, z0 + LOD.TILE); z++) for (x = x0; x < Math.min(S.NC, x0 + LOD.TILE); x++) { k = z * S.NC + x; var q = S.chunks[k]; if (!q) continue; var a = B.ni; CM.farEmit(S, k); t.r[k] = [a, B.ni]; q.farOld = false; q.tris = (B.ni - a) / 3; if (!L.near[k]) q.dirty = false; }
    LOD.dropTile(S, t);
    t.vn = B.n; t.ni = B.ni; L.stat.tiles++; if (!B.n) return;
    var vc = Math.ceil(B.n * 1.18) + 400, ic = Math.ceil(B.ni * 1.18) + 600, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(vc * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(vc * 4), 4, true)); g.setAttribute('cw', new THREE.BufferAttribute(new Uint8Array(vc * 4), 4));
    LOD.pack(g.attributes, 0);
    t.full = new Uint32Array(ic); t.full.set(B.ix.subarray(0, B.ni)); var live = t.full.slice(); for (k in t.r) if (L.near[k]) live.fill(0, t.r[k][0], t.r[k][1]);
    g.setIndex(new THREE.BufferAttribute(live, 1)); t.vc = vc; t.ic = ic; g.setDrawRange(0, t.ni);
    var P = B.p, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (k = 0; k < B.n * 3; k += 3) for (x = 0; x < 3; x++) { if (P[k + x] < lo[x]) lo[x] = P[k + x]; if (P[k + x] > hi[x]) hi[x] = P[k + x]; }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 1);
    var m = t.mesh = new THREE.Mesh(g, CM.farMat()); m.castShadow = !LOD.CAST; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); S.group.add(m); if (CM.live && CM.live.edge) quiet(function () { CM.pastHouses(S, t, c); });
    if (!LOD.CAST) return;
    // THE SHADOW OF ALL OF IT, near chunks too: the same vertices with nothing folded away, on the graph only while the sun's map
    // is drawn (`wrapShadow`). A chunk in full detail casts with its own mesh only beside the eye (`CAST_R`).
    var h = new THREE.BufferGeometry(); for (k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(t.full, 1)); h.setDrawRange(0, t.ni); h.boundingSphere = g.boundingSphere;
    var u = t.cast = new THREE.Mesh(h, CM.farMat()); u.castShadow = true; u.receiveShadow = false; u.visible = false; u.customDepthMaterial = CM.farDepth(); u.matrixAutoUpdate = false; u.updateMatrix(); u.name = 'city122 shadow'; S.group.add(u); L.cast.push(u);
  };
  /** the builder's vertices into a tile's buffers from vertex `v0` on */
  LOD.pack = function (A, v0) {
    var n = B.n, P = A.position.array, N = A.normal.array, C = A.color.array, W = A.cw.array, p = B.p, q = B.q, c = B.c; P.set(p.subarray(0, n * 3), v0 * 3); W.set(B.w.subarray(0, n * 4), v0 * 4);
    for (var i = 0, a = 0, b = v0 * 4; i < n; i++, a += 3, b += 4) { N[b] = q[a] * 127; N[b + 1] = q[a + 1] * 127; N[b + 2] = q[a + 2] * 127; C[b] = c[a] > 1 ? 255 : c[a] * 255 + 0.5; C[b + 1] = c[a + 1] > 1 ? 255 : c[a + 1] * 255 + 0.5; C[b + 2] = c[a + 2] > 1 ? 255 : c[a + 2] * 255 + 0.5; C[b + 3] = 255; }
  };
  /** the casters are on the graph only while the sun's map is drawn: three r128 picks what the picture draws before it calls this */
  LOD.wrapShadow = function () {
    var g = window.game, SM = g && g.renderer && g.renderer.shadowMap; if (!SM || SM._city122 || !SM.render) return; SM._city122 = true; var draw = SM.render;
    SM.render = function () {
      var S = g.structures, l = S && S.lod122 && S.lod122.cast; if (!l || !l.length) return draw.apply(this, arguments);
      for (var i = 0; i < l.length; i++) l[i].visible = true;
      try { return draw.apply(this, arguments); } finally { for (i = 0; i < l.length; i++) l[i].visible = false; }
    };
  };
  /** the next upload of a buffer covers a..b, and whatever of it has not gone up yet */
  function span(at, a, b) { var u = at.updateRange; if (at.version > 0 && u.count > 0) { var lo = Math.min(u.offset, a), hi = Math.max(u.offset + u.count, b); u.offset = lo; u.count = hi - lo; } else { u.offset = a; u.count = b - a; } at.needsUpdate = true; }
  LOD.hide = function (S, k, c) { var t = LOD.tile(S, c), r = t.r[k]; if (!r || !t.mesh || r[0] === r[1]) return; var ix = t.mesh.geometry.index; ix.array.fill(0, r[0], r[1]); span(ix, r[0], r[1]); };
  LOD.show = function (S, k, c) { var t = LOD.tile(S, c), r = t.r[k]; if (!r || !t.mesh || r[0] === r[1]) return; var ix = t.mesh.geometry.index; ix.array.set(t.full.subarray(r[0], r[1]), r[0]); span(ix, r[0], r[1]); };
  /** a far chunk drawn again from the arrays */
  LOD.refresh = function (S, k, c) {
    var t = LOD.tile(S, c), L = S.lod122; if (!t.mesh) { LOD.buildTile(S, t, c); return; }
    B.n = B.ni = 0; CM.farEmit(S, k); L.stat.far++; c.dirty = false; c.farOld = false; c.tris = B.ni / 3; LOD.hide(S, k, c); var gone = t.r[k];
    if (t.vn + B.n > t.vc || t.ni + B.ni > t.ic) { LOD.buildTile(S, t, c); return; }
    if (t.cast && gone && gone[1] > gone[0]) { t.full.fill(0, gone[0], gone[1]); span(t.cast.geometry.index, gone[0], gone[1]); }
    if (!B.n) { t.r[k] = [0, 0]; return; }
    var g = t.mesh.geometry, A = g.attributes, v = t.vn, n = v + B.n, ix = g.index, i; LOD.pack(A, v); span(A.position, v * 3, n * 3); span(A.normal, v * 4, n * 4); span(A.color, v * 4, n * 4); span(A.cw, v * 4, n * 4);
    for (i = 0; i < B.ni; i++) t.full[t.ni + i] = B.ix[i] + t.vn; t.r[k] = [t.ni, t.ni + B.ni]; if (!L.near[k]) ix.array.set(t.full.subarray(t.ni, t.ni + B.ni), t.ni); else ix.array.fill(0, t.ni, t.ni + B.ni); span(ix, t.ni, t.ni + B.ni);
    if (t.cast) { span(t.cast.geometry.index, t.ni, t.ni + B.ni); t.cast.geometry.setDrawRange(0, t.ni + B.ni); }
    t.vn += B.n; t.ni += B.ni; g.setDrawRange(0, t.ni);
  };
  LOD.up = function (S, k) { var c = S.chunks[k], old = c.dirty || c.farOld; S.lod122.near[k] = 1; S.lod122.stat.up++; LOD._rising = !old; try { S._rebuildChunk(k); } finally { LOD._rising = false; } c.farOld = false; LOD.hide(S, k, c); };
  // A CHUNK IN FULL IS BUILT IN TWO TICKS, so that none is long: the stock mesh, kept off the picture (`begin`); then its colours, broken
  // tops, soot, pavements and rails, and the change of places with its far level (`finish`). The debris round the eye is a third.
  LOD.begin = function (S, k) {
    var L = S.lod122, c = S.chunks[k]; if (c.dirty || c.farOld) { LOD.up(S, k); return; }
    var tops = CM._topList(S, c); try { LOD._stock.call(S, k); } finally { CM._topShow(S, tops); } if (c.mesh) c.mesh.visible = false; if (c.glass) c.glass.visible = false; L.job = { k: k, tops: tops };
  };
  LOD.finish = function (S) {
    var L = S.lod122, j = L.job, c = S.chunks[j.k]; L.job = null; if (!c) return; CM._finish(S, c); CM._topMesh(S, c, j.tops);
    if (c.mesh) { c.mesh.visible = true; if (LOD.CAST) c.mesh.castShadow = false; } if (c.glass) c.glass.visible = true; if (c.tops && LOD.CAST) c.tops.castShadow = false; L.near[j.k] = 1; L.stat.up++; c.farOld = false; LOD.hide(S, j.k, c);
  };
  LOD.dropJob = function (S) { var L = S.lod122, j = L.job; L.job = null; if (j && S.chunks[j.k]) LOD.drop(S, S.chunks[j.k]); };
  LOD.down = function (S, k) { var c = S.chunks[k]; S.lod122.near[k] = 0; S.lod122.stat.down++; if (c.farOld || c.dirty) LOD.refresh(S, k, c); else LOD.show(S, k, c); LOD.drop(S, c); };
  LOD.eye = function () { var g = window.game, c = g && g.camera; if (!c) return null; c.updateMatrixWorld(); var e = c.matrixWorld.elements; return { x: e[12], y: e[13], z: e[14], c: c, fpv: !!g.fpv, k: Math.max(1, Math.min(2.2, Math.tan(LOD.FOV * Math.PI / 360) / Math.tan((c.fov || LOD.FOV) * Math.PI / 360))) }; };
  /** WHICH CHUNKS STAND IN FULL: within `R` of the eye AND in the picture or `PAD` beside it (of the 129 a ring round the playing
   *  camera held, it saw 36); all round it within `ALL`; in first person, where a head turns faster than a town is built, all
   *  round within `FPV_R`. They go back a little farther out than they come (`HYST`, twice `PAD`). */
  /** THE GROUND AFTER THE HOUSES (`game.groundLast122`): from above, two thirds of a city's ground lie behind walls and roofs, and its program is the dearest in the picture; drawn after them, what they hide is never worked out.
   *  Only the order within the opaque pass: 0.5 is after the houses (0) and before the foliage's carpet (1). In first person it stays first. The trench kit and the editor give the ground an order of their own (-2): then nothing is touched.
   *  Where a face lies exactly on the ground, the one drawn later used to win, and that was the face: so the ground, drawn later, has to be strictly nearer (`LessDepth`), and the picture stays what it was. */
  CM.groundOrder = function (S, last) {
    var L = S.lod122, m = S.terrain && S.terrain.mesh, v = last ? 0.5 : 0, o = m ? m.renderOrder : v; if (o !== v && (o === 0 || o === 0.5)) { m.renderOrder = o = v; m.material.depthFunc = last ? THREE.LessDepth : THREE.LessEqualDepth; }
    if (L && L.edge && L.edge.on) L.edge.on.children.forEach(function (n) { if (n.name === 'near' && n.renderOrder !== o && (o === 0 || o === 0.5)) n.renderOrder = o; });
  };
  LOD.tick = function (S) {
    var L = S.lod122, E = LOD.eye(); if (!E) return; { var gl = window.game && window.game.groundLast122 === true && !E.fpv; if (gl !== !!L.glast) { L.glast = gl; CM.groundOrder(S, gl); } } var NC = S.NC, CH = window.Structures.CHUNK, i, c, st = L.stat;
    if (L.boot || (L.n++ % LOD.every) === 0) {
      var R1 = (E.fpv ? LOD.FPV_R : LOD.R) * E.k, R2 = R1 + LOD.HYST, half = CH * TILE * 0.5, br = half * 1.5, q = L.q; q.length = 0; L.down = L.down || []; L.down.length = 0;
      var F = LOD._F || (LOD._F = new THREE.Frustum()), M4 = LOD._M || (LOD._M = new THREE.Matrix4()), sp = LOD._S || (LOD._S = new THREE.Sphere()); M4.multiplyMatrices(E.c.projectionMatrix, E.c.matrixWorldInverse); F.setFromProjectionMatrix(M4);
      for (i = 0; i < S.chunks.length; i++) {
        c = S.chunks[i]; if (!c) continue;
        if (c.wx === undefined) { c.wx = cellCenter(c.cx * CH) - TILE * 0.5 + half; c.wz = cellCenter(c.cz * CH) - TILE * 0.5 + half; }
        var dx = c.wx - E.x, dz = c.wz - E.z, d = Math.sqrt(dx * dx + dz * dz + E.y * E.y * 0.8), near = L.near[i], see = d < R2;
        if (see && !E.fpv && d > LOD.ALL + (near ? LOD.HYST : 0)) { sp.center.set(c.wx, 1.5, c.wz); sp.radius = br + LOD.PAD * (near ? 2.4 : 1); see = F.intersectsSphere(sp); }
        if (!near) { if (see && d < R1 && !(L.job && L.job.k === i)) { c.lodD = d; q.push(i); } continue; }
        if (!see) { L.down.push(i); continue; }
        if (LOD.CAST && c.mesh) { var own = d < LOD.CAST_R; if (c.mesh.castShadow !== own) c.mesh.castShadow = own; if (c.tops && c.tops.castShadow !== own) c.tops.castShadow = own; }
        if (!c.debOn && d < LOD.CLOSE * E.k) { c.lodD = d + 30; q.push(i); } else if (c.debOn && d > (LOD.CLOSE + 12) * E.k) LOD.dropDebris(S, c);
      }
      if (q.length > 1) q.sort(function (a, b) { return S.chunks[a].lodD - S.chunks[b].lodD; });
    }
    if (L.boot) { CM.railway(S); if (CM.live && CM.live.edge) quiet(function () { CM.past(S); }); }
    var t0 = performance.now(), lim = L.boot ? LOD.BOOT_MS : LOD.MS, first = true, t; L.boot = false;
    while (L.down && L.down.length) { i = L.down.pop(); if (L.near[i]) LOD.down(S, i); if (performance.now() - t0 > lim * 0.4) break; }
    while (L.job || L.q.length) {
      if (!first && performance.now() - t0 + (L.cost || 1) > lim) break;
      t = performance.now(); var what = 'finish';
      if (L.job) LOD.finish(S); else { i = L.q.shift(); c = S.chunks[i]; if (!c) continue; if (L.near[i]) { what = 'debris'; if (!c.debOn) LOD.debris(S, c); } else { what = 'begin'; LOD.begin(S, i); } }
      t = performance.now() - t; L.cost = (L.cost || 1) * 0.8 + t * 0.2; if (t > (st[what] || 0)) st[what] = t; first = false;
    }
    t = performance.now() - t0; st.ms += t; if (t > st.maxMs) st.maxMs = t;
  };
  /** the cities whose windows have no shutters (key: true): read by structures.js, `bareFront` */
  CM.BARE = {};
  /** counts for a probe: chunks near and far, triangles and bytes on the graph now */
  LOD.count = function (S) {
    S = S || game.structures; var o = { near: 0, far: 0, tris: 0, MB: 0, draws: 0, tiles: 0 }, add = function (m) { if (!m) return; var g = m.geometry, n = g.drawRange && isFinite(g.drawRange.count) ? g.drawRange.count : g.index.count; o.MB += (g.attributes.position.count * (g.attributes.cw ? 24 : 36) + g.index.count * (g.attributes.cw ? 8 : 4)) / 1e6; o.tris += n / 3; o.draws++; };
    for (var i = 0; i < S.chunks.length; i++) { var c = S.chunks[i]; if (!c) continue; if (S.lod122 && S.lod122.near[i]) { o.near++; var t = LOD.tile(S, c).r[i]; if (t) o.tris -= (t[1] - t[0]) / 3; } else o.far++; [c.mesh, c.glass, c.tops, c.deb].forEach(add); }
    if (S.lod122) for (var k in S.lod122.tiles) { o.tiles++; add(S.lod122.tiles[k].mesh); } o.MB = Math.round(o.MB); o.tris = Math.round(o.tris); return o;
  };
  CM.lodDefault = true;     // on since 25 Dec (main); `game.cityLod122` = true / false overrides
  CM.lodOn = function () { var g = window.game, v = g && g.cityLod122; return v === undefined ? CM.lodDefault : v === true; };
})();
