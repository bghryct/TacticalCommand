/* ===========================================================================
 * ARNHEM, 17-21 SEPTEMBER 1944 (round 122), to scale: 240 cells of 6 m, turned
 * 31 degrees so that the road bridge runs straight up the map. From the south
 * dike over the bridge and its ramp to the Velperplein; St. Eusebius and the
 * Markt on the left, the power station and the tram depot on the right.
 * Streets, houses, river and heights are data built by tools/citymap122/arnhem
 * (arnhem122.data.js) from RAF air photographs of that week; this file is the
 * battle and the look of a Dutch town in September.
 * Sources and the research: .claude/wip122/arnhem/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 240, X0 = -755.3, Y1 = 906, F = function (c) { return c / N; };          // a cell of the plan as a fraction of the field
  /** metres of the plan (x right, y up from the middle of the bridge) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: (x0 - X0) / 6 / N, z0: (Y1 - y1) / 6 / N, x1: (x1 - X0) / 6 / N, z1: (Y1 - y0) / 6 / N }; if (prep) o.prep = true; return o; }
  var BLOCK = 0, STREET = 1, SQUARE = 2, PARK = 3, WATER = 4, QUAY = 6, YARD = 7, LANDMARK = 8, PUBLIC = 9, RAMP0 = 120, RAMP1 = 123;      // the roadway's four cells
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  // ---- the ground of a living town: setts, brick yards, back gardens, lawns, the summer meadow ----------------------------
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, x, z, i, g, n, u;
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var cx = Math.max(0, Math.min(N - 1, x - off)), cz = Math.max(0, Math.min(N - 1, z - off)), k; i = cz * N + cx; g = z * G + x; k = K[i]; T.h[g] = C.h[i];
      if (cx !== x - off || cz !== z - off) { T.type[g] = k === WATER ? Y.water : Y.pasture; continue; }
      u = hsh(x, z, 1); n = clump(x, z, 4, 2);
      T.type[g] = k === WATER ? Y.water
        : k === STREET ? (cx >= RAMP0 && cx <= RAMP1 && cz > 72 ? Y.tarmac : cz > 158 && !C.main[i] && cz < 214 ? Y.dirttrack : Y.cobble)
        : k === SQUARE ? Y.cobble : k === QUAY ? (n < 0.34 ? Y.gravel : Y.cobble) : k === PARK ? Y.grass : k === LANDMARK || k === PUBLIC ? Y.cobble
        : k === YARD ? (n < 0.30 ? Y.gravel : n < 0.40 ? Y.cobble : n < 0.62 ? Y.grass : n < 0.74 ? Y.ploughed : Y.roughgrass) : Y.cobble;
    }
    C.areas.forEach(function (a) {
      if (!a.surf) return;
      for (var q = 0; q < N * N; q++) {
        if (!a.m[q] || (K[q] !== YARD && K[q] !== PARK)) continue;
        var ax = q % N, az = (q / N) | 0, gi = (az + off) * G + ax + off, v = clump(ax, az, 6, 5), w = hsh(ax, az, 6);
        T.type[gi] = a.surf === 'meadow' ? (v < 0.62 ? Y.pasture : v < 0.84 ? Y.grass : Y.wetmeadow) : a.surf === 'lawn' ? (v < 0.8 ? Y.grass : Y.pasture)
          : a.surf === 'garden' ? (v < 0.24 ? Y.ploughed : v < 0.72 ? Y.grass : v < 0.84 ? Y.roughgrass : Y.gravel) : a.surf === 'works' ? (v < 0.55 ? Y.gravel : v < 0.72 ? Y.cobble : w < 0.4 ? Y.ash : Y.drygrass)
          : a.surf === 'setts' ? (v < 0.44 ? Y.cobble : v < 0.56 ? Y.ash : v < 0.68 ? Y.gravel : v < 0.86 ? Y.grass : Y.roughgrass) : a.surf === 'ash' ? (v < 0.46 ? Y.ash : v < 0.66 ? Y.gravel : v < 0.8 ? Y.cobble : Y.roughgrass)
          : a.surf === 'railyard' ? (v < 0.7 ? Y.gravel : v < 0.86 ? Y.ash : Y.drygrass) : (v < 0.42 ? Y.gravel : v < 0.62 ? Y.cobble : v < 0.86 ? Y.grass : Y.drygrass);
      }
    });
    // the river's own beach on the inside of the bend, between the groynes
    for (z = 160; z < 190; z++) for (x = 1; x < N - 1; x++) { i = z * N + x; if (K[i] === YARD && (K[i - N] === WATER || K[i - 1] === WATER || K[i + 1] === WATER || (z > 1 && K[i - 2 * N] === WATER && hsh(x, z, 7) < 0.5))) T.type[(z + off) * G + x + off] = hsh(x, z, 8) < 0.6 ? Y.sand : Y.gravel; }
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
  }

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

  /** THE STONE QUAY of the Rijnkade and the Nieuwe Kade along its real line: the wall down into the water, its coping, the paved
   *  edge behind it (over the cells' steps) and a bollard every 24 metres. One mesh; drawing only. */
  function quay(S, C, off) {
    var Q = C.D.quay; if (!Q || !window.THREE || !S.mat || !S.lod122 || S.lod122.rw) return;
    var P = [], Nn = [], Cc = [], I = [], n = 0, top = Q.top * HSCALE, low = C.D.water * HSCALE - 0.45, W = function (g) { return cellCenter(g + off) - TILE * 0.5; };
    function quad(a, b, c, d, nx, ny, nz, r, g, bl) { [a, b, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Nn.push(nx, ny, nz); Cc.push(r, g, bl); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    for (var i = 2; i < Q.line.length; i += 2) {
      var ax = W(Q.line[i - 2]), az = W(Q.line[i - 1]), bx = W(Q.line[i]), bz = W(Q.line[i + 1]), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (Math.min(ax, bx) < -HALF || Math.max(ax, bx) > HALF || L < 1e-4) continue;
      var nx = -dz / L, nz = dx / L; if (nz < 0) { nx = -nx; nz = -nz; }                         // toward the river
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

  // ---- trees in leaf, garden hedges, the wrecks on the ramp -----------------------------------------------------------------
  var DAY = 19;                                                                   // which day the ground is laid for
  function dress(c, C, off) {
    var K = C.kind, S = c.STR, M = window.Structures, x, z, i, u;
    var put = function (a, b, t) { a += off; b += off; if (S && S.mask[b * c.G + a]) return; for (var e = 0; S && e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return; } c.put(a, b, t); };
    var leaf = function (a, b) { return hsh(a, b, 21) < 0.30 ? 'tree' : 'oak'; };
    var onRamp = function (a) { return a >= RAMP0 - 1 && a <= RAMP1 + 1; };
    C.areas.forEach(function (a) {
      if (!a.trees) return;
      for (var q = 0; q < N * N; q++) if (a.m[q]) {
        var ax = q % N, az = (q / N) | 0, k = K[q], v = hsh(ax, az, 22); if (onRamp(ax) && az > 70) continue;
        if (a.trees === 'rim') { if (k === SQUARE && (ax + az) % 2 === 0 && (!a.m[q - 1] || !a.m[q + 1] || !a.m[q - N] || !a.m[q + N]) && v < 0.7) put(ax, az, 'tree'); }
        else if (a.trees === 'rows') { if (k === SQUARE && ax % 3 === 0 && az % 2 === 0 && v < 0.8) put(ax, az, leaf(ax, az)); }
        else if (a.trees === 'quay') { if (k === QUAY && ax % 2 === 0 && ax < RAMP0 - 2 && (K[q - N] === STREET || K[q - 2 * N] === STREET) && v < 0.8) put(ax, az, 'oak'); }
        else if (k === PARK) { if (v < a.trees) put(ax, az, leaf(ax, az)); else if (v > 0.985) put(ax, az, 'bush'); }
      }
    });
    // the avenues: a tree every eighteen metres wherever the pavement is wide enough for one
    var AV = { 'Boulevard Heuvelink': 1, 'Westervoortsedijk': 1, 'Eusebiusbinnensingel': 1, 'Johan de Wittlaan': 1, 'Velperbinnensingel': 1, 'Jansbinnensingel': 1, 'Kastanjelaan': 1, 'Statenlaan': 1 };
    C.D.streets.forEach(function (s) { if (!AV[s[0]]) return; var p = s[3], run = 0; for (var q = 2; q < p.length; q += 2) { var dx = p[q] - p[q - 2], dz = p[q + 1] - p[q - 1], L = Math.hypot(dx, dz); for (; run < L; run += 3) for (var sd = -1; sd <= 1; sd += 2) {
      var tx = Math.floor(p[q - 2] + dx * run / L - dz / L * sd * (s[1] / 2 + 0.7)), tz = Math.floor(p[q - 1] + dz * run / L + dx / L * sd * (s[1] / 2 + 0.7)); if (tx < 1 || tz < 1 || tx > N - 2 || tz > N - 2 || onRamp(tx) || (s[0] === 'Eusebiusbinnensingel' && tz > 60 && (sd < 0 || run % 6 > 2))) continue; var tk = K[tz * N + tx]; if ((tk === YARD || tk === PARK) && hsh(tx, tz, 23) < 0.8) put(tx, tz, 'oak'); } run -= L; } });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) {
      i = z * N + x; u = hsh(x, z, 9); if (onRamp(x)) continue;
      if (K[i] === YARD) {
        var south = z > 155, t = T_(c, x + off, z + off);
        if (south) { if (z > 210 && u < 0.012) put(x, z, 'tree'); else if (u < 0.0008) put(x, z, 'haystack'); }
        else if (t === TYPE.grass || t === TYPE.roughgrass) { if (u < 0.045) put(x, z, leaf(x, z)); else if (u < 0.085) put(x, z, 'bush'); else if (u < 0.097) put(x, z, 'hedge'); }
        else if (u < 0.010) put(x, z, 'crate'); else if (u < 0.014) put(x, z, 'cart');
      } else if (K[i] === QUAY && x > RAMP1 + 2 && u < 0.05) put(x, z, u < 0.02 ? 'logstack' : u < 0.035 ? 'crate' : 'barrel');      // timber and stores on the Nieuwe Kade
    }
    // the reconnaissance battalion's column of Monday morning, on the ramp from the stairs to the bridge: two lanes stay open
    (DAY < 19 ? [[121, 99, 'rubble'], [123, 92, 'barrel']] : [[121, 112, 'tankwreck'], [123, 114, 'tankwreck'], [120, 116, 'tankwreck'], [120, 118, 'rubble'], [123, 119, 'tankwreck'], [120, 121, 'tankwreck'], [123, 122, 'oildrum'], [123, 124, 'tankwreck'], [120, 125, 'tankwreck'], [123, 127, 'tankwreck'], [120, 129, 'tankwreck'], [123, 130, 'rubble'],
     [120, 131, 'barrel'], [123, 108, 'barrel'], [120, 106, 'rubble']]).forEach(function (q) { c.put(q[0] + off, q[1] + off, q[2]); });
    // on the Marktstraat a tram left where it stopped on Sunday (a waggon's length of cars), and carts across the side streets
    [[101, 116, 'cart'], [110, 121, 'cart'], [133, 118, 'barricade'], [112, 110, 'barricade'], [134, 82, 'barricade']].forEach(function (q) { put(q[0], q[1], q[2]); });
  }
  /** kerbs are drawn along C.main: only where the street runs with the grid, or they step like a saw */
  function straight(C) {
    var m = new Uint8Array(N * N); C.D.streets.forEach(function (s) { var p = s[3], w = s[1]; for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.min(Math.abs(dx), Math.abs(dz)); if (L < 9 || t / L > 0.13) continue;
      for (var k = 0; k <= L * 2; k++) { var u = k / (L * 2), cx = p[i - 2] + dx * u, cz = p[i - 1] + dz * u; for (var z = Math.floor(cz - w); z <= cz + w; z++) for (var x = Math.floor(cx - w); x <= cx + w; x++) if (x >= 0 && z >= 0 && x < N && z < N && C.kind[z * N + x] === STREET) m[z * N + x] = 1; }
    } }); return m;
  }
  function T_(c, x, z) { return c.T.type[z * c.G + x]; }

  function layDay(day) { return function (c) { DAY = day; try { lay(c); } finally { DAY = 19; } }; }
  function lay(c) {
    var C = CM.open('arnhem'); if (!C) { console.warn('Arnhem: no data (assets/maps/arnhem122.data.js, built by tools/citymap122/arnhem)'); return; }
    C.main = C.main0 || (C.main0 = C.main);
    // a landmark nobody has built yet stands as a plain building on its own plot (the School, brigade headquarters)
    if (!C.D._stand) { C.D._stand = true; var REG = window.Landmarks122 && window.Landmarks122.REG || {}; C.D.landmarks.forEach(function (q) {
      var P = { arnhem_school: { f: 3, mat: 'brick' }, arnhem_brigade_hq: { f: 2, mat: 'stone' } }[q.id]; if (!P || REG[q.id]) return;
      var x0 = Math.round(q.x - q.w / 2), z0 = Math.round(q.z - q.d / 2), runs = []; for (var z = z0; z < z0 + q.d; z++) { runs.push(z, x0, q.w); for (var x = x0; x < x0 + q.w; x++) C.kind[z * N + x] = PUBLIC; }
      C.D.publics.push({ name: q.name, f: P.f, plan: 'rooms', mat: P.mat, state: 'light', runs: runs }); }); }
    var was = { ground: CM.ground, house: CM.house, dress: CM.dress, line: CM.line, _roof: CM._roof }; HOUSE = CM.house; CM.ground = ground; CM.house = house; CM.dress = dress;
    CM.line = function () { return 0; };                                           // no ruined fronts between the houses, no slates off the roofs
    CM._roof = function (S, cells, on, f, style, gone, r) { return style === 'flat' || gone > 0.1 ? was._roof(S, cells, on, f, style, gone, r) : roof(S, cells, on, f); };
    // on Monday morning only the house above the School and the huts by the pillbox had burnt
    var all = C.houses; if (DAY < 19) C.houses = all.map(function (h) { return h.st && !(h.x === 130 && h.z === 80) ? Object.assign({}, h, { st: 0 }) : h; });
    try { CM.lay(c, 'arnhem', { thin: 34, edge: true }); } finally { C.houses = all; for (var k in was) CM[k] = was[k]; }
    if (window.document) { C.main = straight(C); var mk = function () { quay(c.STR, C, CM.live.off); }; if (window.cosmeticScope) window.cosmeticScope(mk); else mk(); }
  }

  // ---- the battle -------------------------------------------------------------------------------------------------------------
  // Sources: en.wikipedia "Battle of Arnhem"; pegasusarchive.org; marktstraat1944.nl (the houses round the bridge one by one,
  // after Boeree's drawing); historynet.com on the School; warfarehistorynetwork.com. See .claude/wip122/arnhem/NOTES.md.
  // THE NUMBERS: ONE MAN ON THE MAP FOR EIGHT WHO WERE THERE. 740 British reached the bridge (340 of them 2nd Battalion, 110 brigade headquarters, 105 sappers, 45 of the 3rd Battalion): 92.
  // Knaust's battle group 691 men, Brinkmann's battalion taken as 400 like its sister's (no source gives it): 137. So three to two, and not the two or three to one of other towns.
  // Until 25 December these lists held 53 men against 47, and the loader's padding and the mission's second echelon made 88 against 136 of them. Every list is whole sections now: nothing is added.
  var men = function (t, n) { for (var o = []; n-- > 0;) o.push(t); return o; };
  var garrison = function (d) {      // the same men on both days
    d(105, 102, 1, ['ukofficer', 'ukramc', 'ukbren', 'ukvickers', 'sniper'].concat(men('uksten', 2), men('ukpara', 9)));                  // brigade headquarters
    d(107, 95, 1, ['ukofficer', 'ukbren', 'ukpiat', 'uksten'].concat(men('ukpara', 10)));                                                 // Frost's house
    d(104, 122, 1, ['ukofficer', 'ukbren', 'uksten', 'uksten'].concat(men('ukpara', 10))); d(100, 131, 1, ['ukpiat', 'uksten', 'uksten'].concat(men('ukpara', 10)));      // the Marktstraat
    d(126, 90, 1, ['ukbren', 'uksten'].concat(men('uksapper', 7), men('ukpara', 9)));                                                     // the School: sappers, and the 3rd Battalion's men
    d(130, 122, 1, ['ukbren', 'uksten'].concat(men('ukpara', 10)));                                                                       // the house at the underpass
    d(105, 113, 1, ['qf6pdr', 'ukmortar3']); d(111, 107, 1, ['qf6pdr', 'ukpara']);
  };
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Arnhem 1944 — to scale', serves122: ['market122:arnhem'], era: 'Market Garden', seed: 17944, relief: 0, fold: 0, grid: N, city122: 'arnhem', fixedSize: true, air122: 0.45, ready: false, toe122: true,
    wrecks122: ['sdkfz222', 'stummel', 'puma', 'stummel', 'opelblitz', 'sdkfz222', 'stummel'],            // what burnt on the ramp: Graebner's armoured cars, half-tracks and lorries
    credits: '© OpenStreetMap contributors (ODbL) · laid on RAF air photographs of September 1944 (Nationaal Archief) and the German Army plan of Arnhem (Rijksmuseum)',
    brief: {
      op: 'MARKET GARDEN', date: '19 September 1944', hour: 13 * 60 + 30, clock: 40,
      place: 'Arnhem · the north end of the road bridge',
      weather: 'overcast', player: 1, attacker: 2,
      situation: 'Third day. Some seven hundred of us reached the ramp on Sunday evening: 2nd Parachute Battalion, brigade headquarters, sappers, a few guns. Yesterday the SS reconnaissance battalion tried to rush the bridge from the south and its armoured cars are still burning on the ramp. The Kadestraat is gone. No one else has got through to us, and the wounded lie in the cellars of brigade headquarters.',
      mission: 'Hold the houses either side of the ramp until the Second Army comes up from Nijmegen. While we have the School, the Marktstraat and brigade headquarters, nothing German crosses this bridge.',
      intel: 'Brinkmann’s battle group of 10. SS-Panzer in the streets round us, Knaust’s training battalion with old Panzer III and IV on the Westervoortsedijk and the Boulevard Heuvelink, guns on the far bank and at the Markt. They have stopped rushing us: they stand off and take one house at a time with tank guns, then burn it. Heavy tanks are said to be on the way.',
      history: 'The houses went one by one. On Wednesday afternoon two hundred and eighty wounded were handed over under a truce while the headquarters burned; by five on Thursday morning it was over. They had been asked to hold for two days, and had held for three days and four nights. (Street plan © OpenStreetMap contributors, laid on RAF photographs of 13 and 19 September 1944.)',
    },
    hist122: {
      type: 'laststand', attacker: 2, clockMin: 60, date: '19 September 1944',
      zones: {
        1: [r(-190, 100, -38, 205, true), r(-150, 224, -78, 400, true), r(-9, 100, 46, 214, true), r(-9, 240, 44, 440, true)],
        2: [r(-430, 535, -170, 820), r(60, 505, 330, 800), r(230, 80, 560, 300), r(-560, 70, -300, 300), r(-34, -520, -13, -380), r(-200, -520, 160, -400)],
      },
      forces: {
        // whole companies less what was not there (`off`, `lost`): the setup screen would cut the guns lent to "so many platoons" (`n`)
        1: { id: 'uk_para_44', n: 0, off: { 3: 1 }, lost: { '2:3': 1, 'a.uk_mmg.0:1': 1, 'a.uk_3in.0:1': 1 }, name: '2nd Parachute Battalion and brigade headquarters', att: { uk_6pdr: 2, uk_re: 1, uk_mmg: 1, uk_3in: 1, uk_snip: 1 } },
        2: { id: 'ger_gren_44', n: 0, off: { 3: 1 }, name: 'Kampfgruppen Knaust and Brinkmann', att: { ger_zug: 1, ger_pion: 1, ger_8cm: 1, ger_pak40: 1, ger_snip: 1, ger_pzaus: 1 } },
      },
    },
    terrain: layDay(19),
    objectives: function (o) {
      var C = CM.open('arnhem'); if (!C) return;
      C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: q[0] === 'F' ? 1.3 : 1.0 }); });
    },
    // The one thing that was asked of them.
    win: { kind: 'hold', team: 1, flags: ['Brigade Headquarters', 'Van Limburg Stirum School'], until: 40 * 60,
      win: 'Still there. The ramp is choked with their wrecks and no one has driven over it. Nijmegen is eleven miles away, and it might as well be a hundred.',
      lose: 'The last houses are burning and the ammunition is gone. By morning they will have cleared the wrecks and their tanks will be rolling south to meet Second Army on the road.' },
    deploy: function (o) {
      var deploy = o.deploy, gx = o.gx, d = function (x, z, t, l) { deploy(gx(F(x)), gx(F(z)), t, l); };
      garrison(d);
      // Knaust on the Westervoortsedijk and the Boulevard Heuvelink; Brinkmann round the Markt; a post at the far end of the bridge. The missions read the ring and its front from
      // these nine places and the men at each (`frame`): each keeps the share of his side it had
      d(168, 113, 2, ['gerofficer', 'gersani', 'mg42', 'mg42', 'panzerfaust'].concat(men('germp40', 4), men('gergren', 15))); d(176, 113, 2, ['panzer3', 'panzer3', 'panzer3']);
      d(150, 64, 2, ['gersani', 'mg42', 'mg42', 'panzerfaust'].concat(men('germp40', 4), men('gergren', 14))); d(156, 58, 2, ['panzer3', 'panzer4']);
      d(74, 112, 2, ['gerofficer', 'mg42', 'mg42'].concat(men('germp40', 4), men('gergren', 15))); d(66, 128, 2, ['pak75', 'mg42', 'gersniper'].concat(men('germp40', 4), men('gergren', 14)));
      d(96, 60, 2, ['gerofficer', 'gersani', 'mg42', 'mg42'].concat(men('germp40', 4), men('gergren', 15))); d(84, 52, 2, ['germortar', 'germortar', 'gerflame'].concat(men('gerengineer', 7)));
      d(121, 226, 2, ['gersani', 'mg34', 'mg42', 'mg42'].concat(men('germp40', 3), men('gergren', 9)));
    },
  });

  // ---- the second battle on the same ground: Monday morning, the reconnaissance battalion comes back over the bridge -----------
  (function () {
    var base = window.CITY_MAPS122[window.CITY_MAPS122.length - 1];
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Arnhem 1944 — the bridge rush', seed: 18944, toe122: false,          // opens with its own column, vehicle by vehicle
      brief: {
        op: 'MARKET GARDEN', date: '18 September 1944', hour: 9 * 60 + 20, clock: 25,
        place: 'Arnhem · the road bridge',
        weather: 'clear', player: 1, attacker: 2,
        situation: 'Monday morning. We have the houses at the top of the bridge and nobody has the bridge itself. The SS reconnaissance battalion went south over it yesterday, an hour before we came. Now there are engines on the far side.',
        mission: 'Let the head of the column come up the ramp, then stop it there. Nothing gets past the School. A Gammon bomb from an upstairs window is as good as a gun at this range.',
        intel: 'Graebner’s reconnaissance battalion of 9. SS-Panzer: some two dozen armoured cars and half-tracks, and lorries with infantry behind them. They will come fast, in single file, between two parapets, with nowhere to turn.',
        history: 'The first cars were through before anyone fired. Then twelve of the twenty-two that followed were burnt on the ramp in two hours, and their commander with them. The wrecks stayed where they stood until Thursday, and kept the ramp shut to German tanks.',
      },
      hist122: {
        type: 'ambush', attacker: 2, clockMin: 25, date: '18 September 1944',
        zones: {
          1: [r(-190, 100, -38, 205, true), r(-150, 224, -78, 400, true), r(-9, 100, 46, 214, true), r(-9, 240, 44, 440, true)],
          2: [r(-34, -520, -13, -120), r(-200, -520, 160, -400)],
        },
        forces: { 1: base.hist122.forces[1], 2: { id: 'ger_pzgren_gp', name: 'SS-Panzer-Aufklärungs-Abteilung 9', att: { ger_pzspaeh: 2 } } },
      },
      terrain: layDay(18),
      win: { kind: 'hold', team: 1, flags: ['The ramp'], until: 20 * 60,
        win: 'Twelve of them are burning between the parapets and the rest have gone back over the river. The bridge is shut, from both ends.',
        lose: 'They are through. The road into the town is open, and the houses at the bridge are cut in two.' },
      deploy: function (o) {
        var deploy = o.deploy, gx = o.gx, d = function (x, z, t, l) { deploy(gx(F(x)), gx(F(z)), t, l); };
        garrison(d);
        d(121, 178, 2, ['puma', 'sdkfz222']); d(121, 190, 2, ['sdkfz222', 'gerhalftrack', 'gerhalftrack']); d(121, 204, 2, ['stummel', 'gerhalftrack', 'gerhalftrack']); d(121, 218, 2, ['gerhalftrack', 'gertruck', 'gertruck']);
        d(118, 228, 2, ['gerofficer', 'gersani', 'germp40', 'germp40', 'mg42', 'panzerfaust'].concat(men('gerss', 7))); d(126, 230, 2, ['germp40', 'germp40', 'mg42', 'germortar'].concat(men('gerss', 7)));
      },
    }));
  })();
})();
