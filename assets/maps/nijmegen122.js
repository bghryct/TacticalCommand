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
      T.type[g] = k === WATER ? Y.water : IRON[i] ? Y.gravel : k === RAIL ? (n < 0.7 ? Y.gravel : n < 0.86 ? Y.ash : Y.drygrass)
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
          : s === 'market' ? plot(ax, az, Y) : s === 'works' ? (v < 0.55 ? Y.gravel : v < 0.72 ? Y.cobble : w < 0.4 ? Y.ash : Y.drygrass)
          : s === 'cleared' ? (v < 0.24 ? Y.cityrubble : v < 0.52 ? Y.gravel : v < 0.70 ? Y.ash : v < 0.86 ? Y.drygrass : Y.roughgrass) : (v < 0.42 ? Y.gravel : v < 0.62 ? Y.cobble : v < 0.86 ? Y.grass : Y.drygrass);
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
    rooms(S, h, x, z);
    if (h.f > 1 && S._ensureUpward) S._ensureUpward(x, z, x + h.w - 1, z + h.d - 1, h.f, {});
  }
  /** FRONT ROOM AND BACK ROOM: the brick wall that carries the floors runs along the house behind its front rooms, with a doorway
   *  in it, and stops at the stairs; so a man driven from the street windows has a room to fall back to, and a grenade one to
   *  burst in. The flight, its foot and its landing stay open on every storey. */
  function rooms(S, h, x, z) {
    var M = window.Structures, up = h.e === 1 || h.e === 3, n = up ? h.d : h.w, deep = up ? h.w : h.d, k = h.e === 0 || h.e === 3 ? 0 : deep - 2, e = up ? 1 : 2, L, c, a, b, free, door;
    if (hsh(x, z, 36) > 0.86) return;                                             // a shop: one room from the street to the yard
    for (L = 0; L < h.f; L++) {
      free = []; for (c = 0; c < n; c++) {
        a = up ? x + k : x + c; b = up ? z + c : z + k; var a2 = up ? a + 1 : a, b2 = up ? b : b + 1, open = false;
        for (var l = Math.max(0, L - 1); l <= L; l++) if (S.featAt(a, b, l) || S.featAt(a2, b2, l)) open = true;
        if (!open) free.push([a, b]);
      }
      door = free.length > 1 || free.length === n ? (hsh(x, z, 37 + L) * free.length) | 0 : -1;
      free.forEach(function (q, i) { S.setWall(q[0], q[1], L, e, M.M_BRICK, i === door ? M.K_DOOR : M.K_SOLID); });
    }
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

  /** THE STONE QUAY of the Waalkade along its real line: the wall down into the water, its coping, the paved edge behind it (over
   *  the cells' steps) and a bollard every 24 metres. One mesh; drawing only. */
  function quay(S, C, off) {
    var Q = C.D.quay; if (!Q || !window.THREE || !S.mat || !S.lod122 || S.lod122.rw) return;
    var P = [], Nn = [], Cc = [], I = [], n = 0, top = Q.top * HSCALE, low = C.D.water * HSCALE - 0.45, W = function (g) { return cellCenter(g + off) - TILE * 0.5; };
    function quad(a, b, c, d, nx, ny, nz, r, g, bl) { [a, b, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Nn.push(nx, ny, nz); Cc.push(r, g, bl); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    for (var i = 2; i < Q.line.length; i += 2) {
      var ax = W(Q.line[i - 2]), az = W(Q.line[i - 1]), bx = W(Q.line[i]), bz = W(Q.line[i + 1]), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (Math.min(ax, bx) < -HALF || Math.max(ax, bx) > HALF || L < 1e-4) continue;
      var nx = -dz / L, nz = dx / L; if (nz > 0) { nx = -nx; nz = -nz; }                         // toward the river
      var f = function (x, z, o, y) { return [x + nx * o, y, z + nz * o]; }, t = 0.95 + 0.1 * hsh(i, 3, 5), up = top + 0.045, on = top + 0.014;
      quad(f(ax, az, 0, low), f(bx, bz, 0, low), f(bx, bz, 0, top - 0.02), f(ax, az, 0, top - 0.02), nx, 0, nz, 0.335 * t, 0.325 * t, 0.30 * t);
      quad(f(ax, az, 0.03, top - 0.04), f(bx, bz, 0.03, top - 0.04), f(bx, bz, 0.03, up), f(ax, az, 0.03, up), nx * 0.5, 0, nz * 0.5, 0.235 * t, 0.23 * t, 0.215 * t);
      quad(f(ax, az, 0.03, up), f(bx, bz, 0.03, up), f(bx, bz, -0.13, up), f(ax, az, -0.13, up), 0, 0.5, 0, 0.25 * t, 0.245 * t, 0.228 * t);
      quad(f(ax, az, -0.13, on), f(bx, bz, -0.13, on), f(bx, bz, -2.9, on), f(ax, az, -2.9, on), 0, 0.5, 0, 0.165 * t, 0.156 * t, 0.142 * t);
      if ((i >> 1) % 2 === 0) { var cx = ax - nx * 0.24, cz = az - nz * 0.24, R = 0.052, H = 0.115; for (var k = 0; k < 6; k++) { var u = k / 6 * 6.2832, v = (k + 1) / 6 * 6.2832, m = (u + v) / 2, cu = Math.cos(u) * R, su = Math.sin(u) * R, cv = Math.cos(v) * R, sv = Math.sin(v) * R;
        quad([cx + cv, on, cz + sv], [cx + cu, on, cz + su], [cx + cu * 1.25, on + H, cz + su * 1.25], [cx + cv * 1.25, on + H, cz + sv * 1.25], Math.cos(m) * 0.5, 0, Math.sin(m) * 0.5, 0.075, 0.078, 0.08); quad([cx, on + H, cz], [cx + cv * 1.25, on + H, cz + sv * 1.25], [cx + cu * 1.25, on + H, cz + su * 1.25], [cx, on + H, cz], 0, 0.5, 0, 0.11, 0.112, 0.115); } }
    }
    if (!n) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    // every face looks the way its normal says, whichever way the bank ran
    for (var q = 0; q < I.length; q += 3) { var a = I[q] * 3, b = I[q + 1] * 3, c = I[q + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (cr[0] * Nn[a] + cr[1] * Nn[a + 1] + cr[2] * Nn[a + 2] < 0) { var s = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = s; } }
    g.setIndex(I); g.computeBoundingSphere(); var M = S.lod122.rw = new THREE.Mesh(g, S.mat); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); S.group.add(M);        // `lod122.rw`: taken down with the map
  }


  // ---- trees in leaf, fieldworks, what yesterday's attack left --------------------------------------------------------------
  function dress(c, C, off) {
    var K = C.kind, S = c.STR, M = window.Structures, x, z, i, u, T = c.T, G = c.G;
    var put = function (a, b, t, over) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2 || onDeck(a, b) || IRON[b * N + a] || K[b * N + a] === WATER) return; a += off; b += off; if (S && S.mask[b * G + a]) return; for (var e = 0; S && e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return; } if (over && c.clear) c.clear(a, b); c.put(a, b, t); };
    var leaf = function (a, b) { return hsh(a, b, 21) < 0.30 ? 'tree' : 'oak'; };
    C.areas.forEach(function (a) {
      if (!a.trees && a.surf !== 'orchard') return;
      for (var q = 0; q < N * N; q++) if (a.m[q]) {
        var ax = q % N, az = (q / N) | 0, k = K[q], v = hsh(ax, az, 22);
        if (a.surf === 'orchard') { if (k === YARD && ax % 2 === 0 && az % 2 === 0 && v < 0.62) put(ax, az, 'tree'); }
        else if (a.trees === 'rim') { if (k === SQUARE && (ax + az) % 2 === 0 && (!a.m[q - 1] || !a.m[q + 1] || !a.m[q - N] || !a.m[q + N]) && v < 0.6) put(ax, az, 'tree'); }
        else if (k === PARK) { if (v < a.trees) put(ax, az, leaf(ax, az)); else if (v > 0.985) put(ax, az, 'bush'); }
      }
    });
    // the avenues: a tree every eighteen metres wherever the pavement is wide enough for one
    var AV = { 'Oranjesingel': 1, 'St. Canisiussingel': 1, 'Nassausingel': 1, 'Kronenburgersingel': 1, 'Van Schaeck Mathonsingel': 1, 'Bijleveldsingel': 1, 'Wilhelminasingel': 1, 'Prins Bernhardstraat': 1, 'Sint Annastraat': 1, 'Groesbeekseweg': 1, 'Berg en Dalseweg': 1, 'Ubbergseweg': 1, 'Mariaplein': 1, 'Graafseweg': 1, 'Bridge approach, north': 1 };
    C.D.streets.forEach(function (s) { if (!AV[s[0]]) return; var p = s[3], run = 0; for (var q = 2; q < p.length; q += 2) { var dx = p[q] - p[q - 2], dz = p[q + 1] - p[q - 1], L = Math.hypot(dx, dz); for (; run < L; run += 3) for (var sd = -1; sd <= 1; sd += 2) {
      var tx = Math.floor(p[q - 2] + dx * run / L - dz / L * sd * (s[1] / 2 + 0.7)), tz = Math.floor(p[q - 1] + dz * run / L + dx / L * sd * (s[1] / 2 + 0.7)); if (tx < 1 || tz < 1 || tx > N - 2 || tz > N - 2) continue; var tk = K[tz * N + tx]; if ((tk === YARD || tk === PARK) && hsh(tx, tz, 23) < 0.8) put(tx, tz, 'oak'); } run -= L; } });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; u = hsh(x, z, 9); var far = z < 140 || x > 232 && z < 260, t = T.type[(z + off) * G + x + off];
      if (K[i] === YARD) {
        if (far) { if (t === TYPE.pasture && u < 0.0014) put(x, z, u < 0.0006 ? 'haystack' : 'tree'); else if (t === TYPE.sand) continue; else if (t === TYPE.crops && u < 0.004) put(x, z, 'bush'); }
        else if (t === TYPE.cityrubble) { if (u < 0.05) put(x, z, 'rubble'); else if (u < 0.065) put(x, z, 'brickwall'); }
        else if (t === TYPE.grass || t === TYPE.roughgrass) { if (u < 0.040) put(x, z, leaf(x, z)); else if (u < 0.080) put(x, z, 'bush'); else if (u < 0.092) put(x, z, 'hedge'); }
        else if (u < 0.008) put(x, z, 'crate'); else if (u < 0.012) put(x, z, 'cart');
      } else if (K[i] === QUAY && u < 0.030) put(x, z, u < 0.010 ? 'logstack' : u < 0.022 ? 'crate' : 'barrel');
    }
    fieldworks(put);
  }
  /** THE STRONGPOINTS as the photograph of 19 September shows them: trenches in zigzag round the villa on its hill, rifle pits
   *  under the trees of the Hunner Park, guns behind sandbags on the approaches; and the four tanks the first attack lost. */
  function fieldworks(put) {
    var ring = function (x, y, R, a0, a1, t, n, p) { for (var i = 0; i < n; i++) { var a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180, q = 1 + 0.10 * (i % 2 ? 1 : -1); if (hsh(i, (x + y) | 0, 51) < (p || 1)) put(cx(x + Math.cos(a) * R * q), cz(y + Math.sin(a) * R * q), t); } };
    ring(28, -696, 34, 150, 395, 'trench', 26, 0.8); ring(28, -696, 58, 170, 380, 'wire', 34, 0.7);                              // the villa: trench, then wire down the slope
    [[-196, -470], [-176, -505], [-150, -540], [-126, -575], [-104, -596], [-60, -588], [-44, -552], [-28, -520]].forEach(function (q, k) { for (var j = -1; j <= 1; j++) put(cx(q[0] + 9 * j), cz(q[1] + 5 * j), j ? 'foxhole' : k % 3 ? 'sandbags' : 'trench'); });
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
  function lay(c) {
    var C = CM.open('nijmegen'); if (!C) { console.warn('Nijmegen: no data (assets/maps/nijmegen122.data.js, built by tools/citymap122/nijmegen)'); return; }
    C.main = C.main0 || (C.main0 = C.main); decks(C); standIn(C);
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof, viaduct: CM.viaduct }; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress;
    CM.line = function () { return 0; };                                           // no ruined fronts between the houses, no slates off the roofs
    CM._roof = function (S, cells, on, f, style, gone, rr) { return style === 'flat' || gone > 0.1 ? was._roof(S, cells, on, f, style, gone, rr) : roof(S, cells, on, f); };
    CM.viaduct = function (c2, S, C2, off) { var K = C2.kind, i; for (i = 0; i < N * N; i++) if (IRON[i]) K[i] = LANDMARK; try { was.viaduct(c2, S, C2, off); } finally { for (i = 0; i < N * N; i++) if (IRON[i]) K[i] = RAIL; } };       // the iron bridge has no brick walls
    try { CM.lay(c, 'nijmegen'); } finally { for (var k in was) CM[k] = was[k]; }
    c.T._dryEdge122 = window.game && window.game.mapDef;                              // nobody walks off a deck or the quay (`Unit._dryStep122`)
    if (window.document) { C.main = straight(C); var mk = function () { quay(c.STR, C, CM.live.off); }; if (window.cosmeticScope) window.cosmeticScope(mk); else mk(); }
  }

  // ---- the battle -------------------------------------------------------------------------------------------------------------
  // Sources: C. B. MacDonald, The Siegfried Line Campaign (US Army, 1963), ch. VIII; en.wikipedia "Battle of Nijmegen"; the air
  // photographs themselves. See .claude/wip122/nijmegen/NOTES.md, with what they disagree on.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Nijmegen 1944 — the road bridge', era: 'Market Garden', seed: 20944, relief: 0, fold: 0, grid: N, city122: 'nijmegen', fixedSize: true, air122: 0.45, ready: false, serves122: ['market122:nijmegen'],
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
        1: [r(-560, -955, -90, -800), r(-90, -955, 110, -830), r(-560, -770, -345, -560), r(-560, -430, -350, -250), r(-900, -955, -600, -810)],
        2: [r(-300, -425, -80, -215, true), r(-230, -640, 95, -425, true), r(-150, -700, 170, -625, true), r(-48, -780, 100, -640, true), r(-40, 250, 40, 480, true), r(-430, 370, -60, 560), r(-1130, 60, -1010, 320, true), r(-1140, -390, -1005, -20, true)],
      },
      forces: {
        1: { id: 'uk_rifle_44', name: 'Grenadier Guards, with the 505th Parachute Infantry', att: { uk_sherman: 2, uk_mmg: 1, uk_3in: 1, uk_piat: 1, uk_re: 1, uk_6pdr: 1, uk_snip: 1 } },
        2: { id: 'ger_ss_44', name: 'Kampfgruppe Euling', att: { ger_88: 1, ger_f20: 1, ger_8cm: 2, ger_pion: 2, ger_smgs: 2, ger_schreck: 1, ger_snip: 1 } },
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
      d(-402, -392, 1, ['ukofficer', 'ukramc', 'uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'ukpiat']); d(-396, -330, 1, ['uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'uksapper', 'uksapper']);
      d(-390, -588, 1, ['uksten', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukrifle', 'ukbren', 'ukvickers']); d(-420, -650, 1, ['ukmortar3', 'ukrifle', 'ukrifle', 'sniper']);
      d(-330, -826, 1, ['usofficer', 'usmedic', 'ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'bazooka']); d(-160, -850, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'us60mm']); d(28, -860, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'bazooka']);
      d(-470, -812, 1, ['uksherman', 'uksherman', 'firefly']); d(-112, -900, 1, ['uksherman', 'uksherman', 'uksherman']);
      // Euling: the park and the tower, the Valkhof, the villa, the houses at the circle; guns; the far bank; Henke at the railway
      d(-176, -452, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(-100, -520, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'schreck']); d(-196, -320, 2, ['germp40', 'gerengineer', 'gerengineer', 'gerengineer', 'gerengineer', 'mg42', 'mg42']);
      d(26, -676, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'mg42', 'gersniper']); d(-96, -606, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(-20, -648, 2, ['flak88']); d(16, -466, 2, ['gerpak38', 'gerss']); d(-30, -326, 2, ['flak38', 'gerss', 'gerss']);
      d(0, 300, 2, ['germp40', 'gerss', 'gerss', 'gerss', 'mg42']); d(-140, 450, 2, ['germortar', 'germortar', 'gerss', 'gerss']);
      d(-1066, 236, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'flak38']); d(-1040, -150, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']);
    },
  });
})();
