/* ===========================================================================
 * NIJMEGEN, 17-20 SEPTEMBER 1944 (round 122), to scale: 320 cells of 6 m,
 * turned 17.9 degrees so that the road bridge runs straight up the map. Both
 * bridges over the Waal, the old town on its hill between them, the Valkhof,
 * the Hunner Park, the two great squares, and the dike of Lent on the far bank.
 * Streets, houses, river and heights are data built by tools/citymap122/nijmegen
 * (nijmegen122.data.js) from the RAF air photograph of 19 September 1944; this
 * file is the battle, and the look of the town in that week.
 * Sources and the research: .claude/wip122/nijmegen/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 320, X0 = -1290, Y1 = 960, F = function (c) { return c / N; };          // a cell of the plan as a fraction of the field
  /** metres of the plan (x right, y up from the middle of the river) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: (x0 - X0) / 6 / N, z0: (Y1 - y1) / 6 / N, x1: (x1 - X0) / 6 / N, z1: (Y1 - y0) / 6 / N }; if (prep) o.prep = true; return o; }
  var cx = function (x) { return Math.floor((x - X0) / 6); }, cz = function (y) { return Math.floor((Y1 - y) / 6); };
  var BLOCK = 0, STREET = 1, SQUARE = 2, PARK = 3, WATER = 4, RAIL = 5, QUAY = 6, YARD = 7, LANDMARK = 8, PUBLIC = 9;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }


  // ---- the ground of September: setts and brick yards, lawns, the cleared ground of the February raid, orchards, meadow, river sand ---
  var DECK = null, IRON = null;                                                   // the two roadways over the river: the road bridge's cells, a mask of the railway's
  function decks(C) { var D = C.D; DECK = D.deck[0]; if (!C.iron) { C.iron = unrle(D.iron); C.wet = unrle(D.deckwet); } IRON = C.iron; }
  function unrle(s) { var b = atob(s), a = new Uint8Array(N * N), p = 0; for (var i = 0; i < b.length; i += 2) { var v = b.charCodeAt(i), n = b.charCodeAt(i + 1); if (v) for (var k = 0; k < n; k++) a[p + k] = v; p += n; } return a; }
  var onDeck = function (x, z) { return x >= DECK[0] && x < DECK[0] + DECK[2] && z >= DECK[1] && z < DECK[1] + DECK[3]; };
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, x, z, i, g, n;
    var laid = built('nijmegen_bridge');                                          // the bridge lays its own roadway: the river runs on under it
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var ax = Math.max(0, Math.min(N - 1, x - off)), az = Math.max(0, Math.min(N - 1, z - off)), k, t; i = az * N + ax; g = z * G + x; k = K[i]; T.h[g] = C.h[i];
      if (ax !== x - off || az !== z - off) { T.type[g] = k === WATER ? Y.water : Y.pasture; continue; }
      if (laid && C.wet[i]) { T.type[g] = Y.water; T.h[g] = C.D.water - 1.4; continue; }
      n = clump(x, z, 4, 2); t = az < 190 && !C.main[i];
      T.type[g] = k === WATER ? Y.water : IRON[i] ? Y.gravel : k === RAIL ? (n < 0.8 ? Y.gravel : Y.ash)
        : k === STREET ? (onDeck(ax, az) || (ax > 196 && ax < 222 && (az < 100 || (az >= 208 && az < 264))) ? Y.tarmac : t && az < 180 ? Y.dirttrack : Y.cobble)
        : k === SQUARE ? Y.cobble : k === QUAY ? (n < 0.30 ? Y.gravel : Y.cobble) : k === PARK ? Y.grass : k === LANDMARK || k === PUBLIC ? Y.cobble
        : k === YARD ? (n < 0.30 ? Y.gravel : n < 0.40 ? Y.cobble : n < 0.62 ? Y.grass : n < 0.74 ? Y.ploughed : Y.roughgrass) : Y.cobble;
    }
    C.areas.forEach(function (a) {
      if (!a.surf) return;
      for (var q = 0; q < N * N; q++) {
        if (!a.m[q] || (K[q] !== YARD && K[q] !== PARK && K[q] !== QUAY) || (laid && C.wet[q])) continue;
        var ax = q % N, az = (q / N) | 0, gi = (az + off) * G + ax + off, v = clump(ax, az, 6, 5), w = hsh(ax, az, 6), s = a.surf;
        if (K[q] === QUAY && s !== 'beach') continue;
        T.type[gi] = s === 'meadow' ? (v < 0.62 ? Y.pasture : v < 0.84 ? Y.grass : Y.wetmeadow) : s === 'lawn' ? (v < 0.8 ? Y.grass : Y.pasture) : s === 'rough' ? (v < 0.45 ? Y.roughgrass : v < 0.75 ? Y.grass : Y.drygrass)
          : s === 'bank' ? (v < 0.6 ? Y.grass : v < 0.85 ? Y.roughgrass : Y.pasture) : s === 'orchard' ? (v < 0.6 ? Y.grass : v < 0.85 ? Y.pasture : Y.roughgrass) : s === 'beach' ? (v < 0.74 ? Y.sand : v < 0.9 ? Y.gravel : Y.drygrass) : s === 'sand' ? (v < 0.6 ? Y.gravel : v < 0.8 ? Y.sand : Y.drygrass)
          : s === 'market' ? plot(ax, az, Y) : s === 'works' ? (v < 0.50 ? Y.gravel : v < 0.70 ? Y.cobble : v < 0.84 ? (w < 0.5 ? Y.ash : Y.muddytrack) : Y.roughgrass)
          : s === 'cleared' ? (v < 0.42 ? Y.cityrubble : v < 0.58 ? Y.gravel : v < 0.72 ? Y.rubble : v < 0.80 ? (w < 0.5 ? Y.ash : Y.rubble) : v < 0.90 ? Y.muddytrack : Y.heath) : (v < 0.42 ? Y.gravel : v < 0.62 ? Y.cobble : v < 0.86 ? Y.grass : Y.roughgrass);
      }
    });
    // river sand where the water laps the meadow
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) { i = z * N + x; if (K[i] === YARD && (K[i - N] === WATER || K[i + N] === WATER || K[i - 1] === WATER || K[i + 1] === WATER) && z < 170) T.type[(z + off) * G + x + off] = hsh(x, z, 8) < 0.66 ? Y.sand : Y.gravel; }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }
  /** kitchen gardens and market plots: strips of one crop, thirty metres by eighteen, a path between */
  function plot(x, z, Y) { var u = hsh((x / 5) | 0, (z / 3) | 0, 71); return x % 5 === 4 && u < 0.5 ? Y.dirttrack : u < 0.34 ? Y.crops : u < 0.56 ? Y.ploughed : u < 0.8 ? Y.grass : u < 0.9 ? Y.pasture : Y.roughgrass; }
  function built(id) { var L = window.Landmarks122; return !!(L && L.REG && (L.REG[id] || (id === 'nijmegen_bridge' && L.REG.arnhem_bridge)) && window.Bridges120 && window.document); }

  // ---- a Dutch house that stands: brick, or brick under white and cream plaster; a tiled gable or a hipped roof --------------
  var HOUSE = null;                                                               // the pipeline's own, for the burnt ones
  function look(h, x, z) {
    // `WALL_LOOK.brick` in structures.js: 1-3 bare brick, 4 cream, 6 pale, 7 grey, 5 ochre
    var u = hsh(x, z, 31), v = hsh(x, z, 32), a = h.m === 1 ? (u < 0.44 ? 4 : u < 0.78 ? 6 : u < 0.92 ? 7 : 5) : (u < 0.52 ? 1 : u < 0.72 ? 3 : u < 0.92 ? 2 : 4);
    return a + 9 * (2 + ((v * 97) | 0) % 24);
  }
  function house(S, h, off, r) {
    if (h.st) return HOUSE(S, h, off, r);
    var M = window.Structures, x = h.x + off, z = h.z + off;
    S.build({ gx: x, gz: z, w: h.w, d: h.d, preset: 'townhouse', mat: M.M_BRICK, floorMat: M.M_WOOD, stairMat: M.M_WOOD, floors: h.f, seed: (h.s * 7919 + x * 104729 + z * 1299709) >>> 0, _part: true, _noFlush: true, flatten: false, rooms: 0,
      roof: h.w === h.d && hsh(x, z, 34) < 0.3 ? 'hip' : 'gable', ridge: ((h.e & 1) === 0) !== !!h.g ? 'x' : 'z', doorEdge: h.e, backDoor: true, winEvery: 1, winCorners: true, ruin: 0, look: look(h, x, z) });
    var wall = rooms(S, h, x, z);
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
    if (wall) doorways(S, h, x, z, wall);
  }
  /** NO ROOM WITHOUT A WAY IN. The gap the partition leaves at the stairs is the flight itself, and nobody walks under a flight
   *  (`Structures.underFlight`, which the path search keeps): 421 houses had rooms no route led to, and sections stood shut up in
   *  them for a whole battle. The house is walked as the search walks it, from outside; where a piece of the partition parts a
   *  room that is reached from one that is not, that piece becomes a doorway. */
  function doorways(S, h, x, z, wall) {
    var M = window.Structures, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], W = h.w + 2, H = h.d + 2, inn = function (a, b) { return a >= x && b >= z && a < x + h.w && b < z + h.d; }, id = function (a, b, L) { return (L * H + b - z + 1) * W + a - x + 1; };
    for (var turn = 0; turn <= wall.length; turn++) {
      var seen = {}, q = [], a, b, L, i, d, p, k;
      for (a = x - 1; a <= x + h.w; a++) for (b = z - 1; b <= z + h.d; b++) if (!inn(a, b)) { seen[id(a, b, 0)] = 1; q.push([a, b, 0]); }
      for (i = 0; i < q.length; i++) {
        a = q[i][0]; b = q[i][1]; L = q[i][2];
        for (d = 0; d < 4; d++) { var dx = D4[d][0], dz = D4[d][1], m = a + dx, n = b + dz; if (!inn(m, n) || seen[k = id(m, n, L)] || !S.standable(m, n, L) || !S.canCross(a, b, L, dx, dz) || (S.underFlight && S.underFlight(a, b, L, dx, dz))) continue; seen[k] = 1; q.push([m, n, L]); }
        if (inn(a, b)) for (d = 0; d < 2; d++) { p = d ? S.portalDown(a, b, L) : S.portalUp(a, b, L); if (p && inn(p.x, p.z) && !seen[k = id(p.x, p.z, p.L)]) { seen[k] = 1; q.push([p.x, p.z, p.L]); } }
      }
      for (i = 0, p = null; i < wall.length && !p; i++) { var w = wall[i], c = w[3] === 1 ? [w[0] + 1, w[1]] : [w[0], w[1] + 1]; if (w[4] || !S.standable(w[0], w[1], w[2]) || !S.standable(c[0], c[1], w[2]) || !seen[id(w[0], w[1], w[2])] === !seen[id(c[0], c[1], w[2])] || (S.underFlight && S.underFlight(w[0], w[1], w[2], c[0] - w[0], c[1] - w[1]))) continue; p = w; }
      if (!p) return;
      p[4] = 1; S.setWall(p[0], p[1], p[2], p[3], M.M_BRICK, M.K_DOOR);
    }
  }
  /** FRONT ROOM AND BACK ROOM: the brick wall that carries the floors runs along the house behind its front rooms, with a doorway
   *  in it, and stops at the stairs; so a man driven from the street windows has a room to fall back to, and a grenade one to
   *  burst in. The flight, its foot and its landing stay open on every storey. */
  function rooms(S, h, x, z) {
    var M = window.Structures, up = h.e === 1 || h.e === 3, n = up ? h.d : h.w, deep = up ? h.w : h.d, k = h.e === 0 || h.e === 3 ? 0 : deep - 2, e = up ? 1 : 2, L, c, a, b, free, door;
    var laid = []; if (hsh(x, z, 36) > 0.86) return null;                         // a shop: one room from the street to the yard
    for (L = 0; L < h.f; L++) {
      free = []; for (c = 0; c < n; c++) {
        a = up ? x + k : x + c; b = up ? z + c : z + k; var a2 = up ? a + 1 : a, b2 = up ? b : b + 1, open = false;
        for (var l = Math.max(0, L - 1); l <= L; l++) if (S.featAt(a, b, l) || S.featAt(a2, b2, l)) open = true;
        if (!open) free.push([a, b]);
      }
      door = free.length > 1 || free.length === n ? (hsh(x, z, 37 + L) * free.length) | 0 : -1;
      free.forEach(function (q, i) { S.setWall(q[0], q[1], L, e, M.M_BRICK, i === door ? M.K_DOOR : M.K_SOLID); laid.push([q[0], q[1], L, e, i === door ? 1 : 0]); });
    }
    return laid;
  }

  /** a public building's roof: a gable down each wing; a hall wider than five cells gets several side by side, as works have */
  function roof(S, cells, on, f) {
    var M = window.Structures, G = GRID, run = function (k, d) { var n = 0; while (on[k + d * (n + 1)]) n++; return n; };
    for (var i = 0; i < cells.length; i += 2) {
      var a = cells[i], b = cells[i + 1], k = b * G + a, w = run(k, -1), e = run(k, 1), n = run(k, -G), s = run(k, G), up = w + e <= n + s, span = up ? w + e + 1 : n + s + 1, p = up ? w : n;
      if (span > 5) { var nb = Math.round(span / 4), bay = Math.floor(p * nb / span), p0 = Math.ceil(bay * span / nb), p1 = Math.ceil((bay + 1) * span / nb) - 1; p -= p0; span = p1 - p0 + 1; }
      var q = span - 1 - p, R = Math.min(p, q); S.setRoof(a, b, f - 1, M.M_TILE, p === q ? (up ? M.R_RIDGE_Z : M.R_RIDGE_X) : p < q ? (up ? 4 : 1) : (up ? 2 : 3), Math.min(7, R));
    }
  }

  /** THE WALLS IN THE WATER along their real lines, the stone quay of the Waalkade and the harbour mole all round: the wall down
   *  into the river, its coping, the paved edge behind it (over the cells' steps) and a bollard every 24 metres. The water lies on
   *  the left of each line (tools/citymap122/nijmegen/build.py). And THE RAILWAY'S DECKS where a street passes beneath: two plate
   *  girders, the floor between them, a stone bearing at each end and the two tracks, level from bank to bank. One mesh, hung on
   *  the tracks' own and taken down with it; drawing only. */
  function quay(S, C, off) {
    var Q = C.D.quays, rw = S.lod122 && S.lod122.rw; if (!Q || !window.THREE || !S.mat || !rw || rw._quay) return;
    var P = [], Nn = [], Cc = [], I = [], n = 0, low = C.D.water * HSCALE - 0.45, W = function (g) { return cellCenter(g + off) - TILE * 0.5; };
    function quad(a, b, c, d, nx, ny, nz, r, g, bl) { [a, b, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Nn.push(nx, ny, nz); Cc.push(r, g, bl); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    Q.forEach(function (q) {
      var A = q.line, top = q.top * HSCALE, back = -q.w * TILE / 6, up = top + 0.075, on = top + 0.05, rowsN = Math.max(2, Math.round(q.w / 1.7));
      for (var i = 2; i < A.length; i += 2) {
        var ax = W(A[i - 2]), az = W(A[i - 1]), bx = W(A[i]), bz = W(A[i + 1]), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < 1e-4 || Math.max(Math.abs(ax), Math.abs(bx), Math.abs(az), Math.abs(bz)) > HALF) continue;
        var nx = dz / L, nz = -dx / L, f = function (x, z, o, y) { return [x + nx * o, y, z + nz * o]; }, t = 0.95 + 0.1 * hsh(i, 3, 5);
        quad(f(ax, az, 0, low), f(bx, bz, 0, low), f(bx, bz, 0, top - 0.02), f(ax, az, 0, top - 0.02), nx, 0, nz, 0.335 * t, 0.325 * t, 0.30 * t);
        quad(f(ax, az, 0.03, top - 0.04), f(bx, bz, 0.03, top - 0.04), f(bx, bz, 0.03, up), f(ax, az, 0.03, up), nx * 0.5, 0, nz * 0.5, 0.235 * t, 0.23 * t, 0.215 * t);
        quad(f(ax, az, 0.03, up), f(bx, bz, 0.03, up), f(bx, bz, -0.13, up), f(ax, az, -0.13, up), 0, 0.5, 0, 0.25 * t, 0.245 * t, 0.228 * t);
        // the apron: slabs of stone in courses, broken from course to course, and the kerb where the setts begin
        for (var ro = 0; ro < rowsN; ro++) { var r0 = -0.13 + (back + 0.13) * ro / rowsN, r1 = -0.13 + (back + 0.13) * (ro + 1) / rowsN + 0.012, sl = Math.max(2, Math.round(L / 0.6)); for (var sk = 0; sk < sl; sk++) { var u0 = Math.max(0, (sk - (ro % 2) * 0.5) / sl), u1 = sk === sl - 1 ? 1 : (sk + 1 - (ro % 2) * 0.5) / sl - 0.012 / L, tt = 0.90 + 0.18 * hsh(i * 9 + sk, ro, 6);
          quad(f(ax + dx * u0, az + dz * u0, r0, on), f(ax + dx * u1, az + dz * u1, r0, on), f(ax + dx * u1, az + dz * u1, r1, on), f(ax + dx * u0, az + dz * u0, r1, on), 0, 0.5, 0, 0.185 * tt, 0.176 * tt, 0.158 * tt); } }
        quad(f(ax, az, back, on), f(bx + dx * 0.02, bz + dz * 0.02, back, on), f(bx + dx * 0.02, bz + dz * 0.02, back, top - 0.06), f(ax, az, back, top - 0.06), -nx * 0.3, 0.55, -nz * 0.3, 0.165 * t, 0.158 * t, 0.142 * t);
        if ((i >> 1) % 2 === 0) { var cx = ax - nx * 0.24, cz = az - nz * 0.24, R = 0.052, H = 0.115; for (var k = 0; k < 6; k++) { var u = k / 6 * 6.2832, v = (k + 1) / 6 * 6.2832, m = (u + v) / 2, cu = Math.cos(u) * R, su = Math.sin(u) * R, cv = Math.cos(v) * R, sv = Math.sin(v) * R;
          quad([cx + cv, on, cz + sv], [cx + cu, on, cz + su], [cx + cu * 1.25, on + H, cz + su * 1.25], [cx + cv * 1.25, on + H, cz + sv * 1.25], Math.cos(m) * 0.5, 0, Math.sin(m) * 0.5, 0.075, 0.078, 0.08); quad([cx, on + H, cz], [cx + cv * 1.25, on + H, cz + sv * 1.25], [cx + cu * 1.25, on + H, cz + su * 1.25], [cx, on + H, cz], 0, 0.5, 0, 0.11, 0.112, 0.115); } }
      }
    });
    (C.D.girders || []).forEach(function (q) {
      var ax = W(q.line[0]), az = W(q.line[1]), bx = W(q.line[2]), bz = W(q.line[3]), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = -uz, nz = ux, top = q.top * HSCALE + 0.035;
      var at = function (s, o, y) { return [ax + ux * s + nx * o, y, az + uz * s + nz * o]; };
      var box = function (s0, s1, o0, o1, y0, y1, r, g, b) {                                // along, across, up
        quad(at(s0, o0, y1), at(s1, o0, y1), at(s1, o1, y1), at(s0, o1, y1), 0, 0.5, 0, r, g, b); quad(at(s0, o0, y0), at(s1, o0, y0), at(s1, o1, y0), at(s0, o1, y0), 0, -0.5, 0, r * 0.55, g * 0.55, b * 0.55);
        quad(at(s0, o0, y0), at(s1, o0, y0), at(s1, o0, y1), at(s0, o0, y1), -nx * 0.5, 0, -nz * 0.5, r * 0.94, g * 0.94, b * 0.94); quad(at(s0, o1, y0), at(s1, o1, y0), at(s1, o1, y1), at(s0, o1, y1), nx * 0.5, 0, nz * 0.5, r * 0.94, g * 0.94, b * 0.94);
        quad(at(s0, o0, y0), at(s0, o1, y0), at(s0, o1, y1), at(s0, o0, y1), -ux * 0.5, 0, -uz * 0.5, r * 0.9, g * 0.9, b * 0.9); quad(at(s1, o0, y0), at(s1, o1, y0), at(s1, o1, y1), at(s1, o0, y1), ux * 0.5, 0, uz * 0.5, r * 0.9, g * 0.9, b * 0.9); };
      box(0, L, -1.25, 1.25, top - 0.10, top, 0.115, 0.10, 0.085);                                                  // the floor, ballasted
      [-1.31, 1.31].forEach(function (o) { box(0, L, o - 0.035, o + 0.035, top - 0.30, top + 0.36, 0.165, 0.195, 0.172); box(0, L, o - 0.09, o + 0.09, top + 0.35, top + 0.385, 0.185, 0.215, 0.19); box(0, L, o - 0.09, o + 0.09, top - 0.325, top - 0.29, 0.165, 0.19, 0.17); });      // plate girders and their flanges
      for (var s = 0.6; s < L - 0.3; s += 1.2) { box(s, s + 0.06, -1.25, 1.25, top - 0.26, top - 0.10, 0.13, 0.15, 0.135); [-1.31, 1.31].forEach(function (o) { box(s, s + 0.03, o - 0.075, o + 0.075, top - 0.29, top + 0.35, 0.15, 0.178, 0.157); }); }      // cross girders, stiffeners
      [0, L].forEach(function (e, k) { box(e - (k ? 0.5 : 0.7), e + (k ? 0.7 : 0.5), -1.4, 1.4, top - 0.8, top - 0.325, 0.30, 0.28, 0.24); });                                                                                      // the stone bearings
      [-0.5, 0.5].forEach(function (o) { box(0, L, o - 0.32, o + 0.32, top, top + 0.018, 0.105, 0.09, 0.075); [-0.18, 0.18].forEach(function (w) { box(0, L, o + w - 0.012, o + w + 0.012, top + 0.018, top + 0.05, 0.24, 0.20, 0.17); }); });
    });
    if (!n) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    // every face looks the way its normal says, whichever way the bank ran
    for (var q = 0; q < I.length; q += 3) { var a = I[q] * 3, b = I[q + 1] * 3, c = I[q + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (cr[0] * Nn[a] + cr[1] * Nn[a + 1] + cr[2] * Nn[a + 2] < 0) { var s = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = s; } }
    g.setIndex(I); g.computeBoundingSphere(); var M = rw._quay = new THREE.Mesh(g, S.mat); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); rw.add(M);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); g.dispose(); }; rw.geometry.addEventListener('dispose', gone);
  }
  // drawn with the tracks, once the ground is as it finally is, and taken down with them
  var tracks = CM.railway; CM.railway = function (S) {
    var V = CM.live; if (!V || V.key !== 'nijmegen') return tracks.call(CM, S);
    var D = V.C.D, all = D.tracks; if (built('nijmegen_railbridge')) D.tracks = offBridge(V.C); try { tracks.call(CM, S); } finally { D.tracks = all; }
    var mk = function () { quay(S, V.C, V.off); sink(V.C, V.off); }; if (window.cosmeticScope) window.cosmeticScope(mk); else mk();
  };
  /** the tracks without the pieces on the railway bridge, which lays its own two on the same lines */
  function offBridge(C) {
    var out = []; decks(C); (C.D.tracks || []).forEach(function (p) { var run = []; for (var i = 0; i < p.length; i += 2) { var a = Math.floor(p[i]), b = Math.floor(p[i + 1]); if (a >= 0 && b >= 0 && a < N && b < N && IRON[b * N + a]) { if (run.length > 2) out.push(run); run = []; } else run.push(p[i], p[i + 1]); } if (run.length > 2) out.push(run); }); return out;
  }
  /** THE GROUND BEHIND THE WALLS is one point a cell: where that point lies close to a wall its slope came out in front of it. Those
   *  cells (`D.quaylow`, build.py) are drawn under the water, where the slabs hide them; the simulation keeps their height. */
  function sink(C, off) {
    var B = window.Bridges120, L = window.Landmarks122, g = window.game, q = C.D.quaylow, low = C.D.water - 0.2; if (!q || !L || !g || !B || !B._applyDrawn || !B.list || !B.list.length) return;
    var at = function (i) { return (((i / N) | 0) + off) * GRID + i % N + off; }, first = at(q[0]); if ((L.low || []).some(function (e) { return e[0] === first; })) return;
    L.low = (L.low || []).concat(q.map(function (i) { return [at(i), low, 1]; })); if (B._drawn) B._applyDrawn(g);
  }


  // ---- trees in leaf, fieldworks, what yesterday's attack left --------------------------------------------------------------
  function dress(c, C, off) {
    var K = C.kind, S = c.STR, M = window.Structures, x, z, i, u, T = c.T, G = c.G;
    var put = function (a, b, t, over) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2 || onDeck(a, b) || IRON[b * N + a] || K[b * N + a] === WATER) return; a += off; b += off; if (S && S.mask[b * G + a]) return; for (var e = 0; S && e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return; } if (over && c.clear) c.clear(a, b); c.put(a, b, t); };
    var leaf = function (a, b) { return hsh(a, b, 21) < 0.30 ? 'tree' : 'oak'; };
    // open ground round the chapel, two cells, and one round the Belvedere: under the crowns nobody saw either
    var plain = put, OPEN = [[177, 202, 182, 207], [205, 226, 207, 228]], GREEN = { tree: 1, oak: 1, pine: 1, bush: 1, hedge: 1 };
    put = function (a, b, t, f) { if (GREEN[t]) for (var o = 0; o < 2; o++) { var q = OPEN[o]; if (a >= q[0] && a <= q[2] && b >= q[1] && b <= q[3]) return; } plain(a, b, t, f); };
    C.areas.forEach(function (a) {
      if (!a.trees && a.surf !== 'orchard') return;
      for (var q = 0; q < N * N; q++) if (a.m[q]) {
        var ax = q % N, az = (q / N) | 0, k = K[q], v = hsh(ax, az, 22);
        if (a.surf === 'orchard') { if (k === YARD && ax % 3 === 0 && az % 2 === 0 && v < 0.93) put(ax, az, 'tree'); }      // standards in rows, a lane of grass between
        else if (a.trees === 'rim') { if (k === SQUARE && (ax + az) % 2 === 0 && (!a.m[q - 1] || !a.m[q + 1] || !a.m[q - N] || !a.m[q + N]) && v < 0.6) put(ax, az, 'tree'); }
        else if (k === PARK) { if (v < a.trees) put(ax, az, leaf(ax, az)); else if (v > 0.985) put(ax, az, 'bush'); }
      }
    });
    // the avenues: a tree every eighteen metres wherever the pavement is wide enough for one
    var AV = { 'Oranjesingel': 1, 'St. Canisiussingel': 1, 'Nassausingel': 1, 'Kronenburgersingel': 1, 'Van Schaeck Mathonsingel': 1, 'Bijleveldsingel': 1, 'Wilhelminasingel': 1, 'Prins Bernhardstraat': 1, 'Sint Annastraat': 1, 'Groesbeekseweg': 1, 'Berg en Dalseweg': 1, 'Ubbergseweg': 1, 'Mariaplein': 1, 'Graafseweg': 1 };
    C.D.streets.forEach(function (s) { if (!AV[s[0]]) return; var p = s[3], run = 0; for (var q = 2; q < p.length; q += 2) { var dx = p[q] - p[q - 2], dz = p[q + 1] - p[q - 1], L = Math.hypot(dx, dz); for (; run < L; run += 3) for (var sd = -1; sd <= 1; sd += 2) {
      var tx = Math.floor(p[q - 2] + dx * run / L - dz / L * sd * (s[1] / 2 + 0.7)), tz = Math.floor(p[q - 1] + dz * run / L + dx / L * sd * (s[1] / 2 + 0.7)); if (tx < 1 || tz < 1 || tx > N - 2 || tz > N - 2) continue; var tk = K[tz * N + tx]; if ((tk === YARD || tk === PARK) && hsh(tx, tz, 23) < 0.8) put(tx, tz, 'oak'); } run -= L; } });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; u = hsh(x, z, 9); var far = z < 140 || x > 232 && z < 260, t = T.type[(z + off) * G + x + off];
      if (K[i] === YARD) {
        if (far) { if (t === TYPE.pasture && u < 0.0014) put(x, z, u < 0.0006 ? 'haystack' : 'tree'); else if (t === TYPE.sand) continue; else if (t === TYPE.crops && u < 0.004) put(x, z, 'bush'); }
        else if (t === TYPE.cityrubble) { if (u < 0.09) put(x, z, 'rubble'); else if (u < 0.115) put(x, z, 'brickwall'); else if (u < 0.12) put(x, z, 'log'); }
        else if (t === TYPE.grass || t === TYPE.roughgrass) { if (u < 0.040) put(x, z, leaf(x, z)); else if (u < 0.080) put(x, z, 'bush'); else if (u < 0.092) put(x, z, 'hedge'); }
        else if (u < 0.008) put(x, z, 'crate'); else if (u < 0.012) put(x, z, 'cart');
      } else if (K[i] === QUAY && u < 0.030) put(x, z, u < 0.010 ? 'logstack' : u < 0.022 ? 'crate' : 'barrel');
    }
    fieldworks(put, c, C, off);
  }
  /** THE STRONGPOINTS as the photograph of 19 September shows them: trenches in zigzag round the villa on its hill, rifle pits
   *  under the trees of the Hunner Park, guns behind sandbags on the approaches; and the four tanks the first attack lost. */
  function fieldworks(put, c, C, off) {
    // a line of the plan (cells) laid without a gap: a trench is dug into the ground, wire stands on it
    var line = function (q, t, p) { var done = {}; for (var i = 1; i < q.length; i++) { var L = Math.max(Math.abs(q[i][0] - q[i - 1][0]), Math.abs(q[i][1] - q[i - 1][1])), n = Math.max(1, Math.ceil(L * 3)); for (var k = 0; k <= n; k++) {
      var a = Math.floor(q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k / n), b = Math.floor(q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k / n), key = b * N + a, kd = C.kind[key]; if (done[key] || (kd !== PARK && kd !== YARD) || hsh(a, b, 51) >= (p || 1)) continue; done[key] = 1;
      if (t === 'trenchseg') { if (c.STR && c.STR.mask[(b + off) * c.G + a + off]) continue; c.T.type[(b + off) * c.G + a + off] = TYPE.trench; } put(a, b, t, t === 'trenchseg'); } } };
    // the villa on its hill: the trench round it with its spurs, the zigzag before its garden front, wire down the slope
    line([[219.2, 272.5], [216.5, 272.8], [215.5, 274.4], [215.4, 277.6], [216.5, 279.2], [217.4, 280.4], [218.6, 278.6], [216.9, 278.4]], 'trenchseg'); line([[218.6, 278.6], [221.4, 279.4], [222.5, 277.4], [223.2, 274.4], [224.7, 275.6], [225.2, 277.6], [224.6, 279.6], [222.8, 280.7], [220.2, 281.2]], 'trenchseg');
    line([[210.5, 278], [213, 282.5], [216.5, 285], [221, 285.8], [225.5, 284.6], [228.6, 281.4], [229.6, 277.4]], 'wire', 0.86);
    // the Hunner Park: a trench on the edge toward the town, another above the circle; wire before both
    line([[180.4, 237.6], [181.4, 239.4], [181, 241.2], [183, 242.6], [183.2, 244.4], [185.4, 245.6]], 'trenchseg'); line([[191.4, 253.2], [193, 254.6], [195, 254.4], [196.4, 256], [198.6, 256.2], [200.2, 257.8], [202, 257.6]], 'trenchseg'); line([[184, 249], [187, 253], [190, 257], [194, 259.4], [198, 260.4]], 'wire', 0.8);
    // the Valkhof: along the brow above the Voerweg
    line([[174.5, 211.4], [176, 210.4], [178.2, 211], [180.2, 209.6], [182.4, 210.2]], 'trenchseg');
    [[-150, -540], [-104, -560], [-60, -540], [-44, -500], [-28, -470]].forEach(function (q, k) { for (var j = -1; j <= 1; j++) put(cx(q[0] + 9 * j), cz(q[1] + 5 * j), j ? 'foxhole' : 'sandbags'); });
    [[-226, -440], [-236, -420], [-150, -400], [-118, -388], [-280, -330], [-270, -300], [-262, -260]].forEach(function (q) { put(cx(q[0]), cz(q[1]), 'foxhole'); put(cx(q[0] + 7), cz(q[1] - 2), 'sandbags'); });
    // guns: on the circle's north side, at the fork of the approach, by the abutment, before the villa
    [[-52, -628, 250], [16, -474, 260], [-26, -322, 200], [92, -646, 300], [-214, -486, 215]].forEach(function (q) { for (var e = 0; e < 5; e++) { var a = (q[2] - 60 + e * 30) * Math.PI / 180; put(cx(q[0] + Math.cos(a) * 11), cz(q[1] + Math.sin(a) * 11), 'sandbags', true); } });
    // the streets that lead to the circle, shut; carts and a tram pole across the side streets
    [[-150, -574], [-141, -586], [-318, -404], [-312, -416], [-116, -724], [-104, -724], [-44, -724], [150, -668], [-268, -728], [-262, -716]].forEach(function (q, k) { put(cx(q[0]), cz(q[1]), k % 4 === 3 ? 'cart' : 'barricade', true); });
    // what the afternoon of the 19th left on the way to the circle
    [[-112, -786, 'tankwreck'], [-238, -724, 'tankwreck'], [-30, -752, 'tankwreck'], [-176, -704, 'tankwreck'], [-116, -748, 'wreckedcar'], [-420, -758, 'wreckedcar'], [-330, -462, 'wreckedcar'], [-470, -436, 'wreckedcar'], [-1010, -716, 'wreckedcar'], [-560, 42, 'wreckedcar'], [-1068, 118, 'wreckedcar']].forEach(function (q) { put(cx(q[0]), cz(q[1]), q[2], true); });
    // the railway bridge's southern foot: wire and sandbags among the goods sidings
    for (var i = 0; i < 16; i++) { var u = i / 15; if (hsh(i, 2, 53) < 0.75) put(cx(-1128 + 118 * u), cz(150 + 90 * u - 26), 'wire'); } [[-1066, 226], [-1050, 246], [-1030, 262], [-1078, 208]].forEach(function (q) { put(cx(q[0]), cz(q[1]), 'sandbags', true); });
    // the bunkers the Dutch army built in 1936 against a crossing the other way
    [[1, 748], [314, 549], [-532, 940]].forEach(function (q) { put(cx(q[0] + 26), cz(q[1]), 'pillbox', true); });
  }
  /** kerbs are drawn along C.main: only where the street runs with the grid, or they step like a saw */
  function straight(C) {
    var m = new Uint8Array(N * N); C.D.streets.forEach(function (s) { var p = s[3], w = s[1]; for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.min(Math.abs(dx), Math.abs(dz)); if (L < 9 || t / L > 0.13) continue;
      for (var k = 0; k <= L * 2; k++) { var u = k / (L * 2), cx = p[i - 2] + dx * u, cz = p[i - 1] + dz * u; for (var z = Math.floor(cz - w); z <= cz + w; z++) for (var x = Math.floor(cx - w); x <= cx + w; x++) if (x >= 0 && z >= 0 && x < N && z < N && C.kind[z * N + x] === STREET) m[z * N + x] = 1; }
    } }); return m;
  }

  /** a landmark nobody has built yet stands as a plain building on its own plot, and the great bridge as three of Arnhem's */
  var PLAIN = { st_steven: { f: 3, mat: 'stone', plan: 'nave', state: 'gutted' }, belvedere: { f: 3, mat: 'stone', plan: 'rooms', state: 'light' }, valkhof_chapel: { f: 2, mat: 'stone', plan: 'nave', state: 'light' } };
  function standIn(C) {
    if (C.D._stand) return; C.D._stand = true; var REG = window.Landmarks122 && window.Landmarks122.REG || {}, more = [];
    C.D.landmarks.forEach(function (q) {
      if (REG[q.id]) return; var P = PLAIN[q.id];
      if (P) { var x0 = Math.round(q.x - q.w / 2), z0 = Math.round(q.z - q.d / 2), runs = []; for (var z = z0; z < z0 + q.d; z++) { runs.push(z, x0, q.w); for (var x = x0; x < x0 + q.w; x++) C.kind[z * N + x] = PUBLIC; } C.D.publics.push({ name: q.name, f: P.f, plan: P.plan, mat: P.mat, state: P.state, runs: runs }); }
      else if (q.id === 'nijmegen_bridge' && REG.arnhem_bridge) for (var k = 0; k < 3; k++) more.push({ id: 'arnhem_bridge', name: q.name, x: q.x, z: 117.5 + 36 * k, w: 4, d: 37, opts: { rot: 0, deckH: q.opts.deckH } });
    });
    C.D.landmarks = C.D.landmarks.concat(more);
  }
  /** the city engine lays `key` with this file's houses, roofs and doors, and with the caller's ground and planting */
  function lend(c, key, my) {
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof, viaduct: CM.viaduct, access: CM.access }; HOUSE = CM.house; CM.ground = my.ground; CM.house = house; CM.dress = my.dress;
    CM.line = function () { return 0; };                                           // no ruined fronts between the houses, no slates off the roofs
    CM._roof = function (S, cells, on, f, style, gone, rr) { return style === 'flat' || gone > 0.1 ? was._roof(S, cells, on, f, style, gone, rr) : roof(S, cells, on, f); };
    CM.viaduct = function () {};                                                     // the railway runs on a bank of earth; its decks over the streets are drawn with the quay
    // the pass that gives every room a way in, once the whole town stands, keeps the stairs' rule here: no way leads under a flight, and a
    // wall there is no place for a door (a neighbour built later can wall up the very door `doorways` counted on)
    CM.access = function (S, T, start) {
      var cross = S.canCross, mat = S.wallMat, E4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      S.canCross = function (x, z, L, dx, dz) { return cross.call(S, x, z, L, dx, dz) && !S.underFlight(x, z, L, dx, dz); };
      S.wallMat = function (x, z, L, e) { return S.underFlight(x, z, L, E4[e][0], E4[e][1]) ? 0 : mat.call(S, x, z, L, e); };
      try { return was.access.call(CM, S, T, start); } finally { delete S.canCross; delete S.wallMat; }
    };
    try { CM.lay(c, key); } finally { for (var k in was) CM[k] = was[k]; }
  }
  function lay(c) {
    var C = CM.open('nijmegen'); if (!C) { console.warn('Nijmegen: no data (assets/maps/nijmegen122.data.js, built by tools/citymap122/nijmegen)'); return; }
    C.main = C.main0 || (C.main0 = C.main); decks(C); standIn(C);
    lend(c, 'nijmegen', { ground: ground, dress: dress });
    c.T._dryEdge122 = window.game && window.game.mapDef;                              // nobody walks off a deck or the quay (`Unit._dryStep122`)
    if (window.document) C.main = straight(C);
  }

  window.DutchTown122 = { lend: lend, hsh: hsh, clump: clump, unrle: unrle, plot: plot };            // for the river's map (waal122.js)

  // ---- the battle -------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (US Army, 1963), ch. VIII; en.wikipedia "Battle of Nijmegen"; the air
  // photographs themselves. See .claude/wip122/nijmegen/NOTES.md, with what they disagree on.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Nijmegen 1944 — the road bridge', era: 'Market Garden', seed: 20944, relief: 0, fold: 0, grid: N, city122: 'nijmegen', fixedSize: true, air122: 0.45, damp122: true, ready: false, serves122: ['market122:nijmegen'],
    wrecks122: ['uksherman', 'uksherman', 'opelblitz', 'uksherman', 'uksherman'],
    credits: '© OpenStreetMap contributors (ODbL) · laid on the RAF air photograph of 19 September 1944 (Nationaal Archief) and those of 26 March and 23 September 1944 (Regionaal Archief Nijmegen, CC BY-SA 4.0), the survey of 1940 (Kadaster) and the heights of the AHN',
    brief: {
      op: 'MARKET GARDEN', date: '20 September 1944', hour: 15 * 60 + 30, clock: 50,
      place: 'Nijmegen · the south end of the road bridge',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'Fourth day. The road bridge still stands, and the men at Arnhem are waiting ten miles beyond it. Yesterday tanks and paratroopers went straight up the avenues at the traffic circle and were stopped a hundred yards short, with four tanks burnt. So today it is being done house by house: since half past eight the Guards and the 505th have worked through the gardens and over the roofs toward the park.',
      mission: 'Take the circle, the Hunner Park and the Valkhof, then put a troop of tanks over the bridge before anyone can blow it. Seize the circle and the bridge and the day is won.',
      intel: 'About five hundred SS pioneers and panzer grenadiers of Euling’s battle group, dug in round the bridgehead: a heavy gun at the circle, lighter ones in the park, machine guns in the old brick tower and in the villa on its hill, which is ringed with trenches and wire. Mortars and guns fire from the far bank. Henke’s mixed companies hold the railway bridge and the park beside it, a mile to the west.',
      history: 'A mile downstream the 504th crossed the river in canvas boats that same afternoon. Toward evening the Valkhof and the park fell together, and a little after six four Shermans ran the length of the bridge under fire. The charges did not go off. Lent was reached in the dark, and there the advance stopped for the night. (Street plan © OpenStreetMap contributors, laid on the air photograph of the day before.)',
    },
    hist122: {
      type: 'assault', attacker: 1, clockMin: 50, date: '20 September 1944',
      zones: {
        1: [r(-560, -955, -90, -768), r(-90, -955, 110, -830), r(-560, -770, -345, -560), r(-560, -430, -350, -250), r(-900, -955, -600, -810)],
        2: [r(-300, -425, -80, -215, true), r(-230, -640, 95, -425, true), r(-92, -426, 24, -296), r(-150, -700, 170, -585, true), r(-48, -780, 100, -640, true), r(-62, 250, 62, 480, true), r(-430, 370, -60, 560), r(-1130, 60, -1010, 320, true), r(-1140, -390, -1005, -20, true)],
      },
      forces: {
        1: { id: 'uk_rifle_44', name: 'Grenadier Guards, with the 505th Parachute Infantry', att: { uk_sherman: 2, uk_plt: 1, us_plt: 1, uk_mmg: 1, uk_3in: 1, uk_piat: 1, uk_re: 1, uk_6pdr: 1, uk_snip: 1 } },
        2: { id: 'ger_ss_44', name: 'Kampfgruppe Euling', str: 0.5, att: { ger_88: 1, ger_f20: 1, ger_8cm: 1, ger_pion: 1, ger_smgs: 1, ger_schreck: 1, ger_snip: 1 } },
      },
    },
    terrain: lay,
    objectives: function (o) {
      var C = CM.open('nijmegen'); if (!C) return;
      C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: q[0] === 'D' ? 1.2 : 1.0 }); });
    },
    // The circle, and the far end of the bridge: with both, the road to Arnhem is open.
    win: { kind: 'seize', team: 1, flags: ['Keizer Lodewijkplein', 'Road bridge'], before: 50 * 60,
      win: 'The tanks are across and the span is whole behind them. Ten miles of raised road lead to Arnhem, and it is getting dark.',
      lose: 'The light is going and the park is still theirs. The bridge stands, but nobody is driving over it tonight, and at Arnhem they are counting cartridges.' },
    deploy: function (o) {
      var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F(cx(x))), gx(F(cz(y))), t, l); };
      // the Guards from the west, along the Burchtstraat and through the burnt block; the paratroopers from the south; the tanks on the avenues
      d(-402, -392, 1, ['ukofficer', 'ukramc', 'uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'ukpiat']); d(-444, -384, 1, ['uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'uksapper', 'uksapper']);
      d(-390, -588, 1, ['uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'ukvickers']); d(-420, -650, 1, ['ukmortar3', 'ukrifle', 'ukrifle', 'sniper']); d(-348, -684, 1, ['uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'ukpiat']);
      d(-342, -834, 1, ['usofficer', 'usmedic', 'ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'bazooka']); d(-160, -850, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'us60mm']); d(28, -860, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'bazooka']); d(-250, -850, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'bazooka']);
      d(-496, -756, 1, ['uksherman', 'uksherman', 'firefly']); d(-129, -915, 1, ['uksherman', 'uksherman', 'uksherman']);
      // Euling: the park and the tower, the Valkhof, the villa, the houses at the circle; guns; the far bank; Henke at the railway
      d(-176, -452, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(-100, -520, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'schreck']); d(-196, -320, 2, ['germp40', 'gerengineer', 'gerengineer', 'gerengineer', 'mg42']);
      d(26, -676, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'mg42', 'gersniper']); d(-20, -648, 2, ['flak88']); d(16, -466, 2, ['gerpak38', 'gerss']); d(-30, -326, 2, ['flak38', 'gerss', 'gerss']);
      d(0, 300, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'mg42']); d(-140, 450, 2, ['germortar', 'germortar', 'gerss', 'gerss']);
      d(-1066, 236, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'mg42', 'flak38']);
    },
  });
})();
