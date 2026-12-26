/* ===========================================================================
 * assets/landmarks122.js — round 122: LANDMARKS, the famous buildings of the city maps.
 *
 *   Landmarks122.REG[id] = { name, city, w, d (cells of 6 m), h (m), fig (published figures), build(S, x, z, opts) }
 *   c.landmark(id, x, z, { rot, ruin, corner })      the map helper (beside c.build / c.town in Game.loadMap)
 *
 * WHERE: (x, z) is the MIDDLE of the footprint, in cells, or in fractions of the field when both are <= 1;
 *   `corner: true` makes it the footprint's north-west cell. `rot` is quarter turns clockwise seen from above (0-3, or
 *   degrees 90 / 180 / 270): 0 is the way the real building stands, north up. A turn swaps w and d
 *   (`Landmarks122.size(id, opts)` answers what a placement takes, `entrances(rec)` where its doors are).
 * `ruin`: 0 intact .. 1 as wrecked as it gets; left out, the state it was in for its battle (`REG[id].ruin`).
 *
 * THE SIMULATION sees an ordinary building (assets/structures.js): walls on cell edges, doors, windows, floor slabs,
 *   stairs, roofs. Sight, rounds, cover, shell holes, breaches, collapse, the search and the AI's garrisons all work on it
 *   with no rule of their own. A hall (a nave, a train shed) is a storey whose walls go up four storeys and which has no
 *   floors over it.
 * THE DRAWING is this file's: the building layer is told to skip a landmark's cells (`skip118`, as the bunkers do), and
 *   its walls are drawn here from the same wall grid, storey by storey, in the landmark's own fabric (so a shell hole, a
 *   breach or a fallen wall shows), with what stands over the fourth storey, the roofs, the towers and the ornament as
 *   models on top. One material: the buildings' own (`Structures.mat`: brick, stone, slate, boards off the vertex
 *   colour), so a landmark wets, snows over, burns black and takes the light as the street beside it does.
 *   Occlusion is worked out once a landmark, over a voxel grid of its own geometry, into the vertex colours.
 * Nothing drawn is read by the simulation, and it is all built on the cosmetic stream (`cosmeticScope`).
 * ======================================================================== */
(function (root) {
  'use strict';
  const CELL = 6, FL = 3, U = 0.25;                      // metres a cell, a storey; world units a metre
  const ED = [[0, -1], [1, 0], [0, 1], [-1, 0]];          // N, E, S, W — Structures' EDGE_D
  const K_SOLID = 0, K_DOOR = 1, K_WINDOW = 2, K_RUBBLE = 3, K_ARCH = 4;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  /** 0..1 from up to four integers: the same stone in the same place every time, no stream drawn. */
  const hsh = (a, b, c, d) => { let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((b | 0) + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul((c | 0) + 0x165667b1, 0x27d4eb2f) ^ Math.imul((d | 0) + 0x2545f491, 0x9e3779b1);
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  const hex = (h, k) => { k = k === undefined ? 1 : k; return [((h >> 16) & 255) / 255 * k, ((h >> 8) & 255) / 255 * k, (h & 255) / 255 * k]; };
  const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  /** THE FABRICS, as the buildings' material reads them off a vertex colour (assets/fabric.js): red over 0.35 is brick,
   *  0.18-0.35 boards, grey is coursed stone, over 0.5 bright is render; on a pitch, blue-grey is slate. */
  const COL = {
    trachyte: hex(0x665f53),     // Cologne cathedral: trachyte and sandstone, black with a century of the station's smoke
    trachyteD: hex(0x3f3c37),
    tuff: hex(0x8a8068),         // Romanesque Cologne: tuff and basalt
    sand: hex(0x86795f),         // Silesian and Main sandstone
    sandD: hex(0x5d5443),
    redsand: hex(0x6e4434),
    brick: hex(0x601c0c), brickD: hex(0x451408), brickP: hex(0x6a2412), brickY: hex(0x7a5a34),
    render: hex(0x8f8a7c), renderW: hex(0xb9b3a2), renderY: hex(0x9d8a62),
    conc: hex(0x8e8b83), concD: hex(0x6b6963),
    slate: hex(0x2f343b), lead: hex(0x4c5257), copper: hex(0x46655a), tile: hex(0x3f1a10), zinc: hex(0x565b5e),
    iron: hex(0x24272a), rust: hex(0x3a251b), steel: hex(0x3d4749),
    wood: hex(0x574227), woodD: hex(0x3a2c1a),
    char: hex(0x16130f), glass: hex(0x10151a), dark: hex(0x0a0b0c), lime: hex(0xa39c8b), deep: hex(0x0b110d), dust: hex(0x6d6558), bronze: hex(0x3a4a3a),
  };

  // =========================================================================================== GEOMETRY, IN METRES
  /** A growing triangle soup in the landmark's own metres: x along its width, z along its depth, y up; flat normals. */
  class Geo {
    constructor(n, lod) {
      this.lod = lod | 0; this.cap = n || 4096; this.n = 0; this.ni = 0; this.icap = this.cap * 2;
      this.P = new Float32Array(this.cap * 3); this.N = new Float32Array(this.cap * 3); this.C = new Float32Array(this.cap * 3);
      this.I = new Uint32Array(this.icap); this.M = null; this.det = 1; this.nk = 1; this.lit = 1;
    }
    _need(v, i) {
      if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap *= 2; for (const k of ['P', 'N', 'C']) { const a = new Float32Array(this.cap * 3); a.set(this[k]); this[k] = a; } }
      if (this.ni + i > this.icap) { while (this.ni + i > this.icap) this.icap *= 2; const a = new Uint32Array(this.icap); a.set(this.I); this.I = a; }
    }
    /** Everything until `pop` is laid through this frame: turned `yaw` about y (as three.js turns), scaled, moved. */
    push(x, y, z, yaw, sx, sy, sz) {
      const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), a = sx === undefined ? 1 : sx, b = sy === undefined ? a : sy, e = sz === undefined ? a : sz;
      const m = [c * a, 0, s * e, x, 0, b, 0, y, -s * a, 0, c * e, z];
      (this.S || (this.S = [])).push(this.M); this.M = this.M ? mul34(this.M, m) : m;
      this.det = this.M ? Math.sign(det3(this.M)) || 1 : 1; return this;
    }
    /** …or through a frame of its own: axes X, Y, Z (each [x, y, z]) at origin O. */
    frame(O, X, Y, Z) {
      const m = [X[0], Y[0], Z[0], O[0], X[1], Y[1], Z[1], O[1], X[2], Y[2], Z[2], O[2]];
      (this.S || (this.S = [])).push(this.M); this.M = this.M ? mul34(this.M, m) : m; this.det = Math.sign(det3(this.M)) || 1; return this;
    }
    /** Draw what `f` lays in its plain colour, with no courses, tiles or boards on it (a short normal: assets/fabric.js). */
    plain(f) { const q = this.nk; this.nk = 0.5; f(this); this.nk = q; return this; }
    /** …as a road: lit as level ground, and left out of the occlusion. */
    deck(f) { const a = this.n, d = this.road; this.road = true; f(this); this.road = d; for (let i = a; i < this.n; i++) if (this.N[i * 3 + 1] > 0) { this.N[i * 3] = 0; this.N[i * 3 + 1] = this.nk; this.N[i * 3 + 2] = 0; } (this.bare || (this.bare = [])).push(a, this.n); return this; }
    pop() { this.M = this.S.pop(); this.det = this.M ? Math.sign(det3(this.M)) || 1 : 1; return this; }
    _v(p, nx, ny, nz, c) {
      const k = this.n * 3, M = this.M; let x = p[0], y = p[1], z = p[2];
      if (M) { const X = M[0] * x + M[1] * y + M[2] * z + M[3], Y = M[4] * x + M[5] * y + M[6] * z + M[7]; z = M[8] * x + M[9] * y + M[10] * z + M[11]; x = X; y = Y; }
      const q = this.nk; this.P[k] = x; this.P[k + 1] = y; this.P[k + 2] = z; this.N[k] = nx * q; this.N[k + 1] = ny * q; this.N[k + 2] = nz * q;
      this.C[k] = c[0]; this.C[k + 1] = c[1]; this.C[k + 2] = c[2]; return this.n++;
    }
    /** A flat polygon (3 or 4 corners, counter-clockwise from outside), one colour or one a corner. */
    poly(pts, col) {
      const q = pts.length; this._need(q, (q - 2) * 3);
      const tp = this.M ? pts.map(p => apply34(this.M, p)) : pts;
      const a = tp[0], b = tp[1], c = tp[2]; let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      if (q === 4) { const d = tp[3]; ux = c[0] - a[0]; uy = c[1] - a[1]; uz = c[2] - a[2]; vx = d[0] - b[0]; vy = d[1] - b[1]; vz = d[2] - b[2]; }
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (!(l > 1e-9)) return this;
      const f = this.det / l; nx *= f; ny *= f; nz *= f;
      const many = Array.isArray(col[0]), b0 = this.n, m = this.M; this.M = null;
      if (ny > 0.45 && q < 5 && !this.road && l / 2 < 4.2 * edgeOfMost(tp)) col = many ? col.map(k => weathered(k, ny)) : weathered(col, ny);
      for (let i = 0; i < q; i++) this._v(tp[i], nx, ny, nz, many ? col[i] : col);
      this.M = m;
      for (let i = 1; i < q - 1; i++) { const o = this.ni; this.I[o] = b0; this.I[o + 1] = this.det > 0 ? b0 + i : b0 + i + 1; this.I[o + 2] = this.det > 0 ? b0 + i + 1 : b0 + i; this.ni += 3; }
      return this;
    }
    quad(a, b, c, d, col) { return this.poly([a, b, c, d], col); }
    tri(a, b, c, col) { return this.poly([a, b, c], col); }
    /** …seen from both sides (a sheet: a flag, a broken pane, a bent plate). */
    sheet(pts, col) { this.poly(pts, col); return this.poly(pts.slice().reverse(), col); }
    /** An axis box; `f` the faces drawn: 1 +z, 2 -z, 4 +x, 8 -x, 16 +y, 32 -y (63 all). */
    box(x0, y0, z0, x1, y1, z1, col, f) {
      if (f === undefined) f = 63; const t = col.top || null, c = t ? col.c : col;
      if (f & 1) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c);
      if (f & 2) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], c);
      if (f & 4) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], c);
      if (f & 8) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c);
      if (f & 16) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], t || c);
      if (f & 32) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c);
      return this;
    }
    /** A box about a point, turned: centre, half sizes, yaw (about y), pitch (about its own x). */
    obox(c, h, yaw, col, pitch, f) {
      const cy = Math.cos(yaw || 0), sy = Math.sin(yaw || 0), cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
      const X = [cy, 0, -sy], Y = [sy * sp, cp, cy * sp], Z = [sy * cp, -sp, cy * cp];
      this.frame(c, X, Y, Z); this.box(-h[0], -h[1], -h[2], h[0], h[1], h[2], col, f); return this.pop();
    }
    /** A bar from a to b, `w` across and `t` deep (a truss member, a rail, a mullion). */
    bar(a, b, w, t, col, up) { const q = this.nk; this.nk = 0.5; this.bar1(a, b, w, t, col, up); this.nk = q; return this; }
    bar1(a, b, w, t, col, up) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-6) return this;
      const Z = [d[0] / L, d[1] / L, d[2] / L]; let R = up || (Math.abs(Z[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
      let X = cross(R, Z), l = Math.hypot(X[0], X[1], X[2]); X = [X[0] / l, X[1] / l, X[2] / l]; const Y = cross(Z, X);
      this.frame([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], X, Y, Z); this.box(-w / 2, -t / 2, -L / 2, w / 2, t / 2, L / 2, col, 63); return this.pop();
    }
    /** A frustum of `n` sides about (cx, cz): radius r0 at y0 to r1 at y1. `ph` turns it, `cap` 1 top, 2 bottom. */
    frustum(cx, cz, y0, y1, r0, r1, n, col, ph, cap) {
      ph = ph === undefined ? Math.PI / n : ph; const a = [], b = [];
      for (let i = 0; i < n; i++) { const t = ph + i / n * TAU, c = Math.cos(t), s = Math.sin(t); a.push([cx + c * r0, y0, cz + s * r0]); b.push([cx + c * r1, y1, cz + s * r1]); }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (r1 < 1e-4) this.tri(a[j], a[i], b[i], col); else if (r0 < 1e-4) this.tri(a[i], b[i], b[j], col); else this.quad(a[j], a[i], b[i], b[j], col); }
      if (cap & 1) for (let i = 1; i < n - 1; i++) this.tri(b[0], b[i + 1], b[i], col);
      if (cap & 2) for (let i = 1; i < n - 1; i++) this.tri(a[0], a[i], a[i + 1], col);
      return this;
    }
    /** A profile [[r, y], ...] turned about (cx, cz). */
    lathe(cx, cz, prof, n, col, ph) { for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1]; if (Math.abs(a[1] - b[1]) + Math.abs(a[0] - b[0]) > 1e-5) this.ring(cx, cz, a[1], b[1], a[0], b[0], n, col, ph); } return this; }
    ring(cx, cz, y0, y1, r0, r1, n, col, ph) {
      ph = ph === undefined ? Math.PI / n : ph;
      for (let i = 0; i < n; i++) {
        const t = ph + i / n * TAU, u = ph + (i + 1) / n * TAU, c = Math.cos(t), s = Math.sin(t), c2 = Math.cos(u), s2 = Math.sin(u);
        const A = [cx + c * r0, y0, cz + s * r0], B = [cx + c2 * r0, y0, cz + s2 * r0], D = [cx + c * r1, y1, cz + s * r1], E = [cx + c2 * r1, y1, cz + s2 * r1];
        if (r1 < 1e-4) this.tri(B, A, D, col); else if (r0 < 1e-4) this.tri(A, D, E, col); else this.quad(B, A, D, E, col);
      }
      return this;
    }
    /** A modelled piece (assets/landmarks122.pack.js, `unpackCompact`): laid through the frame in force, tinted. */
    piece(m, col) {
      if (!m) return this; const n = m.n; this._need(n, n); const M = this.M, det = this.det, R = M ? [M[0], M[1], M[2], M[4], M[5], M[6], M[8], M[9], M[10]] : null, b0 = this.n;
      let ci = null; if (R) ci = cof3(R);
      for (let i = 0; i < n; i++) {
        const k = i * 3; let nx = m.N[k], ny = m.N[k + 1], nz = m.N[k + 2];
        if (ci) { const X = ci[0] * nx + ci[1] * ny + ci[2] * nz, Y = ci[3] * nx + ci[4] * ny + ci[5] * nz; nz = ci[6] * nx + ci[7] * ny + ci[8] * nz; nx = X * det; ny = Y * det; nz *= det; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l; }
        this._v([m.P[k], m.P[k + 1], m.P[k + 2]], nx, ny, nz, col ? [col[0] * m.C[k], col[1] * m.C[k + 1], col[2] * m.C[k + 2]] : [m.C[k], m.C[k + 1], m.C[k + 2]]);
      }
      for (let t = 0; t < n; t += 3) { const o = this.ni; this.I[o] = b0 + t; this.I[o + 1] = b0 + t + (det > 0 ? 1 : 2); this.I[o + 2] = b0 + t + (det > 0 ? 2 : 1); this.ni += 3; }
      return this;
    }
    get tris() { return this.ni / 3; }
  }
  /** STONE THAT LIES OPEN TO THE SKY IS DARK: a coping, a cornice, a sill, the top of a broken wall carries soot, moss and dust. Drawn
   *  in its wall's own colour (0.4-0.6) it burned white from the tactical camera, St Gereon's ring brighter than the fires (round 122).
   *  Taken in `poly` for what faces up, is under 4.2 m wide and has the colour of stone or plaster (brick, timber, slate, lead and
   *  everything laid as a road keep theirs): 0.6 -> 0.18, 0.3 -> 0.14, and half-way for a gable's sloping coping. */
  const weathered = (c, ny) => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; if (l < 0.117 || c[0] > c[2] * 1.6 || c[2] > c[0]) return c; const t = clamp((ny - 0.45) / 0.4, 0, 1), k = 1 + ((0.1 + 0.14 * l) / l - 1) * t; return [c[0] * k, c[1] * k, c[2] * k]; };
  const edgeOfMost = P => { let m = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d > m) m = d; } return m; };
  const mul34 = (a, b) => { const r = new Array(12); for (let i = 0; i < 3; i++) { const p = a[i * 4], q = a[i * 4 + 1], s = a[i * 4 + 2]; r[i * 4] = p * b[0] + q * b[4] + s * b[8]; r[i * 4 + 1] = p * b[1] + q * b[5] + s * b[9]; r[i * 4 + 2] = p * b[2] + q * b[6] + s * b[10]; r[i * 4 + 3] = p * b[3] + q * b[7] + s * b[11] + a[i * 4 + 3]; } return r; };
  const apply34 = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2] + M[3], M[4] * p[0] + M[5] * p[1] + M[6] * p[2] + M[7], M[8] * p[0] + M[9] * p[1] + M[10] * p[2] + M[11]];
  const det3 = m => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]);
  const cof3 = r => [r[4] * r[8] - r[5] * r[7], r[5] * r[6] - r[3] * r[8], r[3] * r[7] - r[4] * r[6], r[2] * r[7] - r[1] * r[8], r[0] * r[8] - r[2] * r[6], r[1] * r[6] - r[0] * r[7], r[1] * r[5] - r[2] * r[4], r[2] * r[3] - r[0] * r[5], r[0] * r[4] - r[1] * r[3]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // ------------------------------------------------------------------------------------------- a wall with openings
  /** An opening's outline in the wall's plane (s along, y up), counter-clockwise from its foot: `{ s, w, y0, y1, top }`,
   *  `top` 'flat', 'round' (a half circle), 'seg' (a flat arc), 'point' (two arcs struck from the far springing). y1 is the
   *  crown's height. */
  function outline(o, seg) {
    const a = o.s - o.w / 2, b = o.s + o.w / 2, h = o.w / 2, out = [[a, o.y0], [b, o.y0]], n = seg || 6, top = o.top || 'flat';
    if (top === 'round') { const c = o.y1 - h; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI; out.push([o.s + Math.cos(t) * h, c + Math.sin(t) * h]); } }
    else if (top === 'seg') { const r = o.w * 0.16, R = (h * h + r * r) / (2 * r), c = o.y1 - R, t0 = Math.asin(h / R); for (let i = 0; i <= n; i++) { const t = t0 - i / n * 2 * t0; out.push([o.s + Math.sin(t) * R, c + Math.cos(t) * R]); } }
    else if (top === 'point') { const rise = o.w * 0.866 * (o.k || 1), sp = o.y1 - rise, m = Math.max(2, Math.ceil(n / 2)), R = (h * h + rise * rise) / (2 * h), t1 = Math.asin(clamp(rise / R, -1, 1));
      for (let i = 0; i <= m; i++) { const t = i / m * t1; out.push([b - R + Math.cos(t) * R, sp + Math.sin(t) * R]); } for (let i = m - 1; i >= 0; i--) { const t = i / m * t1; out.push([a + R - Math.cos(t) * R, sp + Math.sin(t) * R]); } }
    else out.push([b, o.y1], [a, o.y1]);
    return out;
  }
  /** How high an opening stands at `x` along the wall (its outline's upper chain). */
  function crown(L, x) { for (let i = 2; i < L.length - 1; i++) { const a = L[i], b = L[i + 1]; if (x <= a[0] + 1e-6 && x >= b[0] - 1e-6) { const d = a[0] - b[0]; return d < 1e-6 ? Math.max(a[1], b[1]) : b[1] + (a[1] - b[1]) * (x - b[0]) / d; } } return x >= L[2][0] ? L[2][1] : L[L.length - 1][1]; }
  /** The wall face [s0, s1] x [y0, y1] less its openings, at depth t (out along the frame's +z): upright strips between the
   *  corners of the openings, each cut at the sills and crowns it meets. `back` turns it round. */
  function face(G, s0, s1, y0, y1, ops, t, col, back, seg) {
    const put = q => { const p = q.filter((v, i) => { const w = q[(i + q.length - 1) % q.length]; return Math.abs(v[0] - w[0]) + Math.abs(v[1] - w[1]) > 1e-5; }).map(v => [v[0], v[1], t]); if (p.length > 2) G.poly(back ? p.reverse() : p, col); };
    if (!ops || !ops.length) { put([[s0, y0], [s1, y0], [s1, y1], [s0, y1]]); return G; }
    const L = ops.map(o => outline(o, seg)), xs = [s0, s1]; for (const l of L) for (const p of l) if (p[0] > s0 && p[0] < s1) xs.push(p[0]); xs.sort((a, b) => a - b);
    // where no opening is, neighbouring strips are one
    for (let i = 0; i < xs.length - 1; i++) {
      const a = xs[i]; let b = xs[i + 1]; if (b - a < 1e-5) continue; const m = (a + b) / 2, cut = [];
      for (let k = 0; k < ops.length; k++) { const o = ops[k]; if (m <= o.s - o.w / 2 || m >= o.s + o.w / 2) continue; cut.push([o.y0, crown(L[k], a), crown(L[k], b)]); }
      cut.sort((p, q) => p[0] - q[0]); let ya = y0, yb = y0;
      for (const c of cut) { if (c[0] > Math.max(ya, yb) + 1e-5 || c[0] > ya + 1e-5) put([[a, ya], [b, yb], [b, c[0]], [a, c[0]]]); ya = Math.max(ya, c[1]); yb = Math.max(yb, c[2]); }
      if (ya < y1 - 1e-5 || yb < y1 - 1e-5) put([[a, ya], [b, yb], [b, y1], [a, y1]]);
    }
    return G;
  }
  /** The reveal of an opening: its sides, sill and head from depth t0 (inner) to t1 (outer). */
  function reveal(G, o, t0, t1, col, seg) { const L = outline(o, seg), n = L.length; for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n]; if (o.y0 <= (o.foot === undefined ? -1e9 : o.foot) && i === 0) continue; G.quad([a[0], a[1], t1], [b[0], b[1], t1], [b[0], b[1], t0], [a[0], a[1], t0], col); } return G; }
  /** A moulding round an opening: the outline grown by `g`, standing `d` proud of the face at t. */
  function hood(G, o, g, t, d, col, seg, jambs) {
    if (G.lit !== 1) col = mulc(col, G.lit);
    const L = outline(o, seg), n = L.length, cx = o.s, cy = (o.y0 + o.y1) / 2, k0 = jambs === false ? 2 : 1, P = [];
    for (let i = k0; i <= n; i++) { const p = L[i % n], q = L[(i + n - 1) % n], r = L[(i + 1) % n]; let nx, ny;
      if (i === k0) { nx = 1; ny = 0; } else if (i === n) { nx = -1; ny = 0; } else { const e1 = [p[0] - q[0], p[1] - q[1]], e2 = [r[0] - p[0], r[1] - p[1]], l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1; nx = e1[1] / l1 + e2[1] / l2; ny = -e1[0] / l1 - e2[0] / l2; const l = Math.hypot(nx, ny) || 1; const c = Math.max(0.5, (nx / l * e1[1] / l1 - ny / l * e1[0] / l1)); nx = nx / l / c; ny = ny / l / c; }
      P.push([p[0], p[1], p[0] + nx * g, p[1] + ny * g]); }
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1];
      G.quad([a[0], a[1], t + d], [a[2], a[3], t + d], [b[2], b[3], t + d], [b[0], b[1], t + d], col);
      G.quad([a[2], a[3], t], [b[2], b[3], t], [b[2], b[3], t + d], [a[2], a[3], t + d], col);
      G.quad([a[0], a[1], t + d], [b[0], b[1], t + d], [b[0], b[1], t], [a[0], a[1], t], col); }
    return G;
  }

  // ================================================================================================= THE PLACEMENT
  const L122 = root.Landmarks122 = {
    REG: {}, COL: COL, CELL: CELL, FL: FL, Geo: Geo, geo: { outline, face, reveal, hood, hsh, hex, mulc, mixc },
    list: [], any: false, /** a landmark on this map carries a road over lower ground */ decks: false, _meshes: [], stats: { n: 0, tris: 0, draws: 0, ms: 0 },
    /** false: the building layer draws a landmark's walls as it draws a house's, and nothing stands on them. */
    MODEL: true,
  };

  /** Add a landmark to the registry. `def.plan` is its floor plan (see `lay`), `def.model(m)` its drawing. */
  L122.define = function (id, def) {
    def.id = id; if (def.ruin === undefined) def.ruin = 0;
    def.build = function (S, x, z, opts) { return L122.build(S, id, x, z, opts); };
    L122.REG[id] = def; return def;
  };
  const quarter = r => { r = +r || 0; if (Math.abs(r) >= 4) r = Math.round(r / 90); return ((r % 4) + 4) % 4; };
  /** The definition as this placement takes it: a parametric landmark (a block of flats) makes its plan from the options. */
  function resolve(id, o) { const D = L122.REG[id]; if (!D) return null; return D.param ? Object.assign(Object.create(D), D.param(o || {}), { id }) : D; }
  /** What a placement covers, in cells, turned as it is asked for: { w, d }. */
  L122.size = function (id, opts) { const D = resolve(id, opts); if (!D) return null; const r = (quarter(opts && opts.rot) + (D.rot0 | 0)) & 3; return r & 1 ? { w: D.d, d: D.w } : { w: D.w, d: D.d }; };

  /** Local cell (u, v) and edge -> the grid's, for a record. */
  function cellOf(r, u, v) { return r.rot === 0 ? [r.x0 + u, r.z0 + v] : r.rot === 1 ? [r.x0 + r.D.d - 1 - v, r.z0 + u] : r.rot === 2 ? [r.x0 + r.D.w - 1 - u, r.z0 + r.D.d - 1 - v] : [r.x0 + v, r.z0 + r.D.w - 1 - u]; }
  function localOf(r, gx, gz) { const a = gx - r.x0, b = gz - r.z0; return r.rot === 0 ? [a, b] : r.rot === 1 ? [b, r.D.d - 1 - a] : r.rot === 2 ? [r.D.w - 1 - a, r.D.d - 1 - b] : [r.D.w - 1 - b, a]; }
  const edgeOf = (r, e) => (e + r.rot) & 3;

  /** What a room is, off the definition's `rooms`: 'F3' three storeys with floors; 'H4' a hall four storeys high; 'O' a yard. */
  const ROOM_OF = new WeakMap();                                                  // read a few million times while a big one is laid: each letter of a plan once
  function roomOf(D, c) {
    if (!c || c === '.' || c === ' ') return null; let m = ROOM_OF.get(D); if (!m) ROOM_OF.set(D, m = new Map()); let q = m.get(c); if (q) return q;
    const s = (D.rooms && D.rooms[c]) || D.defRoom || 'F2', k = s[0], n = +s.slice(1) || 1;
    m.set(c, q = { c, k, n: Math.min(4, n), yard: k === 'O' }); return q;
  }
  const at = (D, u, v) => v < 0 || v >= D.plan.length || u < 0 || u >= D.plan[v].length ? '.' : D.plan[v][u];
  /** Does cell (u, v) hold anything at storey L? */
  const vol = (D, u, v, L) => { const r = roomOf(D, at(D, u, v)); return !!r && !r.yard && L < r.n; };

  /** Build it: the walls, the floors, the stairs and the roof into the building layer; the drawing asked for. */
  L122.build = function (S, id, x, z, opts) {
    opts = opts || {}; const D = resolve(id, opts), W = root.Structures, g = S && S.game;
    if (!D || !S || !W) { if (!D) console.warn('landmarks122: no landmark "' + id + '"'); return null; }
    const N = GRID, rot = (quarter(opts.rot) + (D.rot0 | 0)) & 3, w = rot & 1 ? D.d : D.w, d = rot & 1 ? D.w : D.d;
    if (x > 0 && z > 0 && x <= 1 && z <= 1) { x = x * N; z = z * N; }
    // DRAWN ONLY, AT ANY ANGLE: (x, z) the middle (fractions of a cell are kept), `turn` degrees anticlockwise from east of
    // its long axis, `level` the height units its foot stands at. No walls, no floors, no levelling: the map lays those.
    if (opts.drawOnly) {
      const T = S.terrain, lv = opts.level !== undefined ? +opts.level : T.height(clamp(Math.round(x), 0, N - 1), clamp(Math.round(z), 0, N - 1)), R0 = D.reach || Math.hypot(D.w, D.d) / 2;
      const r = { id, D, name: D.name, drawOnly: true, turn: +opts.turn || quarter(opts.rot) * -90, rot: 0, ruin: opts.ruin === undefined || opts.ruin === null ? D.ruin : +opts.ruin, seed: opts.seed === undefined ? 7 : opts.seed >>> 0, opts, S, doors: [], x0: Math.round(x - R0), z0: Math.round(z - R0), w: Math.round(2 * R0), d: Math.round(2 * R0), baseH: lv, baseY: lv * HSCALE };
      r.mid = [(x - 0.5) * TILE - HALF + TILE / 2, (z - 0.5) * TILE - HALF + TILE / 2]; L122.list.push(r); L122.any = true; hook(S); if (g && g.scene && L122.MODEL !== false) L122._want(g); return r;
    }
    const x0 = opts.corner ? Math.round(x) : Math.round(x - w / 2), z0 = opts.corner ? Math.round(z) : Math.round(z - d / 2);
    if (x0 < 1 || z0 < 1 || x0 + w >= N - 1 || z0 + d >= N - 1) { console.warn('landmarks122: "' + id + '" does not fit the field at ' + x0 + ',' + z0); return null; }
    const r = { id, D, name: D.name, x0, z0, w, d, rot, ruin: opts.ruin === undefined || opts.ruin === null ? D.ruin : +opts.ruin, seed: opts.seed === undefined ? (x0 * 7919 + z0 * 104729) >>> 0 : opts.seed >>> 0, opts, S, doors: [] };
    r.mid = [cellCenter(x0) + (w - 1) * TILE / 2, cellCenter(z0) + (d - 1) * TILE / 2];
    if (D.plan) lay(S, r); else if (D.lay) { D.lay(S, r, L122); hook(S); }
    L122.list.push(r); L122.any = true; if (D.deckSides) L122.decks = true;
    if (S.flush) S.flush();
    if (g && g.scene && L122.MODEL !== false) L122._want(g);
    return r;
  };
  /** c.landmark: the plot cleared, the landmark built, its rubble laid with the map's own `put`. */
  L122.place = function (game, id, x, z, opts) {
    const S = game.structures; if (!S) return null;
    const sz = L122.size(id, opts); if (!sz) { console.warn('landmarks122: no landmark "' + id + '"'); return null; }
    const r = L122.build(S, id, x, z, opts); if (!r) return null;
    if (r.drawOnly) return { id, x: r.x0, z: r.z0, w: 0, d: 0, cx: x, cz: z, rot: 0, turn: r.turn, rec: r, doors: [] };
    return { id, x: r.x0, z: r.z0, w: r.w, d: r.d, cx: r.x0 + r.w / 2, cz: r.z0 + r.d / 2, rot: r.rot, rec: r, doors: r.doors };
  };
  /** The heaps its own collapse left, inside and round it, as the map's props (`put` keeps them off doors and stairs). */
  L122.rubble = function (r, put) { if (r && r.heaps) for (const h of r.heaps) put(h[0], h[1], h[2] || 'rubble'); };
  /** The street doors of a placed landmark: [{ x, z, e, wx, wz }] — the cell outside each and its middle. */
  L122.entrances = function (r) { r = r && r.rec || r; return r ? r.doors : []; };
  L122.at = function (gx, gz) { for (const r of L122.list) if (!r.drawOnly && gx >= r.x0 && gz >= r.z0 && gx < r.x0 + r.w && gz < r.z0 + r.d) { const q = localOf(r, gx, gz); if (r.D.plan && at(r.D, q[0], q[1]) !== '.') return r; } return null; };

  /** THE SIDES OF A DECK ARE WALLS. The map loader raises a street cell beside a higher road until a tank could drive up
   *  (tactical_command.html, "GRADE THE ROAD"): along a viaduct that heaped the street against the retaining wall and buried
   *  the underpass. The pairs it must leave alone, as low cell * G * G + high cell; null when no landmark carries a road. */
  L122.walls = function () {
    const N = GRID, out = new Set(); for (const r of this.list) { if (!r.D.deckSides || r.drawOnly) continue; for (let v = 0; v < r.D.d; v++) for (const u of [0, r.D.w - 1]) { const a = cellOf(r, u, v), b = cellOf(r, u ? u + 1 : -1, v); if (b[0] < 0 || b[1] < 0 || b[0] >= N || b[1] >= N) continue; out.add((b[1] * N + b[0]) * N * N + a[1] * N + a[0]); } }
    return out.size ? out : null;
  };
  /** Every map load starts here. */
  L122.clear = function (g) {
    this._undraw(g); const S = g && g.structures;
    if (S && S.skip118) for (const r of this.list) if (r.S === S && r.skipped) for (const c of r.skipped) S.skip118[c] = 0;
    this.list.length = 0; this.any = false; this.decks = false; this.live = false; this._stale = false; this._due = null; this.low = null; this.hulls122 = null;
  };

  /** THE MASONRY OF A LANDMARK is a metre and more thick; a house's is a brick or two. Two more materials, added to the
   *  building layer's table the first time a landmark is laid (after the editor's palette is built). */
  let _mats = null;
  function mats() {
    const W = root.Structures; if (_mats) return _mats; const M = W.MATS, add = o => { for (let i = 1; i < M.length; i++) if (M[i].id === o.id) return i; M.push(o); return M.length - 1; };
    _mats = { wood: W.M_WOOD, plank: W.M_PLANK, brick: W.M_BRICK, stone: W.M_STONE, concrete: W.M_CONCRETE, tile: W.M_TILE, metal: W.M_METAL,
      ashlar: add({ id: 'ashlar', name: 'Dressed stone', color: 0x77736a, hp: 2200, fire: 0, cover: 0.86, pen: 0, sound: 'stone', ruin: true, crush: 0, track: 0.42 }),
      bigstone: add({ id: 'bigstone', name: 'Cathedral masonry', color: 0x77736a, hp: 4200, fire: 0, cover: 0.9, pen: 0, sound: 'stone', ruin: true, crush: 0, track: 0.45 }),
      thickbrick: add({ id: 'thickbrick', name: 'Thick brick', color: 0x5a1c0e, hp: 850, fire: 0, cover: 0.82, pen: 0, sound: 'stone', ruin: true, crush: 0, track: 0.34 }) };
    return _mats;
  }
  L122.mats = mats;

  // ------------------------------------------------------------------------------------------------- the floor plan
  /** THE PLAN: `D.plan` rows of letters, one a cell (north row first), '.' outside. A wall stands between two letters and
   *  round the outside; `D.rooms[letter]` says what the letter is ('F3', 'H4', 'O'). `D.doors` [[u, v, edge, 'door'|'arch'|'open']],
   *  `D.stairs` [[u, v, dir, from, to]], `D.win(u, v, e, L, run)` an outside panel's kind (default: a window in every bay). */
  function lay(S, r) {
    const D = r.D, g = S.game, W = root.Structures, M = mats(), T = S.terrain, N = GRID, w = D.w, d = D.d;
    const wm = M[D.mat || 'stone'], im = M[D.inner || (D.mat === 'thickbrick' ? 'brick' : D.mat === 'ashlar' ? 'stone' : D.mat) || 'stone'], fm = M[D.floor || 'concrete'], rm = M[D.roofMat || 'tile'];
    const each = f => { for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) { const c = roomOf(D, at(D, u, v)); if (c) f(u, v, c); } };
    // ---- the plot: level at the ground its doors open onto, the skirt round it eased to the field
    let hs = 0, hn = 0, hM = -1e9;
    each((u, v) => { const c = cellOf(r, u, v), h = T.height(c[0], c[1]); hM = Math.max(hM, h); hs += h; hn++; });
    const base = r.opts.level !== undefined ? +r.opts.level : D.sink ? hs / hn : hM;
    r.baseH = base; r.baseY = base * HSCALE;
    if (g && g._structureFlatten) {
      each((u, v) => { const c = cellOf(r, u, v); if (Math.abs(T.height(c[0], c[1]) - base) > 1e-4 || g.obstacles.blocked(c[0], c[1]) || (g.foliage && g.foliage.kind && g.foliage.kind[c[1] * N + c[0]])) g._structureFlatten(c[0], c[1], 1, 1, base); });
      apron(S, r, base);
    }
    S._ensure();
    const id = 1 + ((r.seed >>> 0) % 255);
    each((u, v, c) => { if (c.yard) return; const q = cellOf(r, u, v), i = q[1] * N + q[0]; S.mask[i] = 1; S.baseY[i] = r.baseY; S.bid[i] = id; S.look[i] = 0; });
    S.any = true;
    // ---- floors, walls
    const kindAt = (u, v, e, L, run) => { let k = D.win ? D.win(u, v, e, L, run, r) : undefined; if (k === undefined) k = K_WINDOW; return k; };
    each((u, v, c) => {
      if (c.yard) return; const q = cellOf(r, u, v);
      if (c.k === 'F') for (let L = 1; L < c.n; L++) S.setFloor(q[0], q[1], L, fm);
      for (let L = 0; L < c.n; L++) for (let e = 0; e < 4; e++) {
        const nu = u + ED[e][0], nv = v + ED[e][1], nc = roomOf(D, at(D, nu, nv)), same = nc && nc.c === c.c;
        if (same) continue;
        const solid = nc && !nc.yard && L < nc.n;                       // a wall between two rooms: laid once, from the north or west side
        if (solid && (e === 1 || e === 2)) continue;
        let k = solid ? K_SOLID : kindAt(u, v, e, L, runOf(D, u, v, e));
        if (k === null) continue;                                       // open: no wall at all (an arcade the model carries)
        S.setWall(q[0], q[1], L, edgeOf(r, e), solid ? im : wm, k);
      }
    });
    for (const o of D.doors || []) {
      const q = cellOf(r, o[0], o[1]), e = edgeOf(r, o[2]), L = o[4] || 0, m = S.wallMat(q[0], q[1], L, e) || im;
      if (o[3] === 'open') S.setWall(q[0], q[1], L, e, 0, 0); else S.setWall(q[0], q[1], L, e, m, o[3] === 'arch' ? K_ARCH : K_DOOR);
      const a = roomOf(D, at(D, o[0] + ED[o[2]][0], o[1] + ED[o[2]][1]));
      if (!L && (!a || a.yard)) { const dd = ED[e], ox = q[0] + dd[0], oz = q[1] + dd[1]; r.doors.push({ x: ox, z: oz, e, wx: cellCenter(ox), wz: cellCenter(oz) }); }
    }
    // ---- stairs: a flight a storey, stacked, its landing kept and the wall between them opened
    for (const s of D.stairs || []) {
      const q = cellOf(r, s[0], s[1]), dir = edgeOf(r, s[2]), dd = ED[dir], lx = q[0] + dd[0], lz = q[1] + dd[1];
      const c = roomOf(D, at(D, s[0], s[1])), from = s[3] || 0, to = s[4] === undefined ? (c ? c.n - 1 : 1) : s[4];
      for (let L = from; L < to; L++) {
        S.setFeature(q[0], q[1], L, W.F_STAIR, dir, W.P_SINGLE, M[D.stairMat || 'concrete']);
        S.setFloor(q[0], q[1], L + 1, 0); S.setWall(q[0], q[1], L, dir, 0, 0); S.setWall(q[0], q[1], L + 1, dir, 0, 0); S.setFloor(lx, lz, L + 1, fm);
      }
    }
    for (const s of D.ladders || []) { const q = cellOf(r, s[0], s[1]); for (let L = s[2] || 0; L < (s[3] || 1); L++) S.setFeature(q[0], q[1], L, W.F_LADDER, edgeOf(r, s[4] || 0), W.P_SINGLE, M.metal); }
    // ---- the roof: over the top storey; a hall's also over its ground floor, where a round falling through the nave stops
    const noRoof = D.roofless === true || (typeof D.roofless === 'function' ? D.roofless : null);
    each((u, v, c) => {
      if (c.yard) return; const q = cellOf(r, u, v); if (noRoof === true || (noRoof && noRoof(u, v, c.c, r))) return;
      S.setRoof(q[0], q[1], c.n - 1, rm, W.R_FLAT, 0); if (c.k === 'H' && c.n > 1) S.setRoof(q[0], q[1], 0, rm, W.R_FLAT, 0);
    });
    // ---- what stands over the wall grid's four storeys, metres over the base (`high`)
    r.tall = null; r.tallest = 0; if (D.tall) each((u, v, c) => { const h = +D.tall(u, v, c.c, r) || 0; if (h <= 4 * FL || (c.yard && !D.overYard)) return; const q = cellOf(r, u, v); (r.tall || (r.tall = new Float32Array(r.w * r.d)))[(q[1] - r.z0) * r.w + (q[0] - r.x0)] = h * U; r.tallest = Math.max(r.tallest, h * U); });
    if (D.after) D.after(S, r, API(S, r));
    if (r.ruin > 0) ruinate(S, r);
    connect(S, r, im);
    // ---- drawn here, not by the building layer
    hook(S);
    if (L122.MODEL !== false) { if (!S.skip118 || S.skip118.length !== N * N) S.skip118 = new Uint8Array(N * N); r.skipped = []; each((u, v, c) => { if (c.yard) return; const q = cellOf(r, u, v), i = q[1] * N + q[0]; S.skip118[i] = 1; r.skipped.push(i); S.markDirty(q[0], q[1]); for (const e of ED) S.markDirty(q[0] + e[0], q[1] + e[1]); }); }
  }
  /** The straight run of outside wall a panel belongs to: { i: this bay, n: bays } — for a front's rhythm. */
  function runOf(D, u, v, e) {
    const du = e === 0 || e === 2 ? 1 : 0, dv = 1 - du, c = at(D, u, v), ou = ED[e][0], ov = ED[e][1];
    const same = (a, b) => at(D, a, b) !== '.' && at(D, a, b) === c && at(D, a + ou, b + ov) !== c && !vol(D, a + ou, b + ov, 0);
    let i = 0, n = 1; while (same(u - du * (i + 1), v - dv * (i + 1))) i++; let k = 1; while (same(u + du * k, v + dv * k)) k++; n = i + k; return { i, n };
  }
  /** THE GROUND ROUND IT: three cells of slope from the plot to the field, so no door opens onto a cliff. */
  function apron(S, r, base) {
    const T = S.terrain, N = GRID, g = S.game, R = r.D.apron === undefined ? 3 : r.D.apron; if (!R) return;
    const on = new Uint8Array((r.w + 2 * R + 2) * (r.d + 2 * R + 2)), W2 = r.w + 2 * R + 2;
    for (let v = 0; v < r.D.d; v++) for (let u = 0; u < r.D.w; u++) if (roomOf(r.D, at(r.D, u, v))) { const q = cellOf(r, u, v); on[(q[1] - r.z0 + R + 1) * W2 + (q[0] - r.x0 + R + 1)] = 1; }
    let ch = false;
    for (let gz = r.z0 - R; gz < r.z0 + r.d + R; gz++) for (let gx = r.x0 - R; gx < r.x0 + r.w + R; gx++) {
      if (gx < 1 || gz < 1 || gx >= N - 1 || gz >= N - 1) continue; if (on[(gz - r.z0 + R + 1) * W2 + (gx - r.x0 + R + 1)]) continue;
      let best = 99; for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const X = gx - r.x0 + R + 1 + a, Z = gz - r.z0 + R + 1 + b; if (X < 0 || Z < 0 || X >= W2 || Z >= r.d + 2 * R + 2 || !on[Z * W2 + X]) continue; best = Math.min(best, Math.max(Math.abs(a), Math.abs(b))); }
      if (best > R) continue; const h = T.height(gx, gz), i = gz * N + gx; if (typeof TYPE !== 'undefined' && T.type[i] === TYPE.water) continue; if (S.has(gx, gz)) continue;
      const k = 1 - best / (R + 1), nh = h + (base - h) * k; if (Math.abs(nh - h) > 0.02) { T.setHeight(gx, gz, nh); ch = true; }
    }
    if (ch) { T.flush(); g.obstacles.refreshHeights(); }
  }
  /** A finished plan every part of which a man can walk to: flooded from the street doors through every storey; what the
   *  flood does not reach gets a doorway from a room it did, or a ladder from the floor under it. */
  function connect(S, r, im) {
    const D = r.D, W = root.Structures, w = D.w, d = D.d, key = (u, v, L) => (L * d + v) * w + u;
    const inP = (u, v) => { const c = roomOf(D, at(D, u, v)); return !!c && !c.yard; }, yard = (u, v) => { const c = roomOf(D, at(D, u, v)); return !!c && c.yard; };
    const stand = (u, v, L) => { if (L === 0 && yard(u, v)) return true; if (!inP(u, v)) return false; if (L === 0) return true; const q = cellOf(r, u, v); return S.standable(q[0], q[1], L); };
    r.added = 0;
    for (let guard = 0; guard < 400; guard++) {
      const seen = new Uint8Array(w * d * 4), q = [];
      const add = (u, v, L) => { const k = key(u, v, L); if (!seen[k]) { seen[k] = 1; q.push(u, v, L); } };
      // in from the street: over any side with no plan across it that is open; a yard is ground like the rest, once reached
      for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) if (inP(u, v) || yard(u, v)) for (let e = 0; e < 4; e++) { const nu = u + ED[e][0], nv = v + ED[e][1]; if (inP(nu, nv) || yard(nu, nv)) continue; const c = cellOf(r, u, v); if (S.wallMat(c[0], c[1], 0, edgeOf(r, e)) ? !S.edgeBlocks(c[0], c[1], 0, edgeOf(r, e)) : true) add(u, v, 0); }
      for (let h = 0; h < q.length; h += 3) {
        const u = q[h], v = q[h + 1], L = q[h + 2], c = cellOf(r, u, v);
        for (let e = 0; e < 4; e++) { const nu = u + ED[e][0], nv = v + ED[e][1]; if (nu < 0 || nv < 0 || nu >= w || nv >= d || !stand(nu, nv, L)) continue; const e2 = edgeOf(r, e), dd = ED[e2]; if (S.edgeBlocks(c[0], c[1], L, e2)) continue; if (S.underFlight && S.underFlight(c[0], c[1], L, dd[0], dd[1])) continue; add(nu, nv, L); }
        for (const p of [S.portalUp(c[0], c[1], L), S.portalDown(c[0], c[1], L)]) if (p) { const l = localOf(r, p.x, p.z); if (inP(l[0], l[1])) add(l[0], l[1], p.L); }
      }
      let done = true;
      // first a doorway, storey by storey; then a ladder
      pass: for (let mode = 0; mode < 2; mode++) for (let L = 0; L < 4; L++) for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) {
        if (seen[key(u, v, L)] || !stand(u, v, L)) continue; const c = cellOf(r, u, v);
        if (mode === 0) { for (let e = 0; e < 4; e++) { const nu = u + ED[e][0], nv = v + ED[e][1]; if (nu < 0 || nv < 0 || nu >= w || nv >= d || !stand(nu, nv, L) || !seen[key(nu, nv, L)]) continue; const e2 = edgeOf(r, e), m = S.wallMat(c[0], c[1], L, e2); if (!m) continue; S.setWall(c[0], c[1], L, e2, m, K_DOOR); r.added++; done = false; break pass; } }
        else if (L > 0 && seen[key(u, v, L - 1)] && !S.featAt(c[0], c[1], L - 1)) { S.setFeature(c[0], c[1], L - 1, W.F_LADDER, 0, W.P_SINGLE, W.M_WOOD); r.added++; done = false; break pass; }
      }
      if (done) { for (let L = 3; L > 0; L--) for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) if (!seen[key(u, v, L)] && stand(u, v, L)) { const c = cellOf(r, u, v); S.setFloor(c[0], c[1], L, 0); if (S.featAt(c[0], c[1], L)) S.setFeature(c[0], c[1], L, 0, 0, 0, 0); r.cut = (r.cut || 0) + 1; } break; }
    }
  }
  /** The few calls a definition's `after` makes, in its own cells: wall(u, v, e, L, kind), floor(u, v, L, on), roof(…). */
  function API(S, r) {
    const W = root.Structures, D = r.D, M = mats();
    return { M, r, S, cell: (u, v) => cellOf(r, u, v), edge: e => edgeOf(r, e),
      wall: (u, v, e, L, kind, mat) => { const q = cellOf(r, u, v); if (kind === null) S.setWall(q[0], q[1], L, edgeOf(r, e), 0, 0); else S.setWall(q[0], q[1], L, edgeOf(r, e), M[mat] || S.wallMat(q[0], q[1], L, edgeOf(r, e)) || M[D.mat || 'stone'], kind); },
      hole: (u, v, e, L, bits) => { const q = cellOf(r, u, v), i = S.li(q[0], q[1], L) * 4 + edgeOf(r, e); if (!S.wallM[i]) return; hole(S, q[0], q[1], L, edgeOf(r, e), bits); },
      floor: (u, v, L, on, mat) => { const q = cellOf(r, u, v); S.setFloor(q[0], q[1], L, on === false ? 0 : (M[mat] || M[D.floor || 'concrete'])); },
      roof: (u, v, L, on) => { const q = cellOf(r, u, v); S.setRoof(q[0], q[1], L, on === false ? 0 : M[D.roofMat || 'tile'], W.R_FLAT, 0); } };
  }
  /** Shell holes in a panel (bits of its 4 x 2 grid), on both its addresses, as `punchHole` leaves them. */
  function hole(S, gx, gz, L, e, bits) {
    const W = root.Structures, i = S.li(gx, gz, L) * 4 + e, dd = ED[e], nx = gx + dd[0], nz = gz + dd[1], j = S.inb(nx, nz, L) ? S.li(nx, nz, L) * 4 + ((e + 2) & 3) : -1, k = S.wallK[i] & 7;
    const b = (bits & 15) && (k === K_SOLID || k === K_WINDOW) ? W.K_BREACH : 0; S.wallHole[i] = bits; S.wallK[i] = k | b; if (j >= 0) { S.wallHole[j] = bits; S.wallK[j] = k | b; } S.markDirty(gx, gz);
  }
  /** WHAT THE WAR DID TO IT, off the record's seed: the roof burnt, floors through, panels holed, the tops of walls down.
   *  `D.war` {roof, floor, wall, hole} weights it (1 as a house of the building layer is shelled). */
  function ruinate(S, r) {
    const D = r.D, K = Object.assign({ roof: 1, floor: 1, wall: 1, hole: 1 }, D.war || {}), a = r.ruin, W = root.Structures;
    for (let v = 0; v < D.d; v++) for (let u = 0; u < D.w; u++) {
      const c = roomOf(D, at(D, u, v)); if (!c || c.yard) continue; const q = cellOf(r, u, v);
      for (let L = c.n - 1; L >= 0; L--) {
        const lift = 0.6 + L * 0.35, i = S.li(q[0], q[1], L);
        // whole bays go together: the roll is taken over 2 x 2 cells
        const bay = hsh(u >> 1, v >> 1, L, r.seed), fine = hsh(u, v, L * 7 + 3, r.seed);
        if (S.roofM[i] && c.k === 'F' && bay < a * 0.95 * K.roof) S.setRoof(q[0], q[1], L, 0, 0, 0);
        if (S.floorM[i] && !S.feat[S.li(q[0], q[1], Math.max(0, L - 1))] && !landing(S, q[0], q[1], L) && bay * 0.7 + fine * 0.3 < a * 0.42 * lift * K.floor) S.setFloor(q[0], q[1], L, 0);
        for (let e = 0; e < 4; e++) {
          const e2 = edgeOf(r, e), j = i * 4 + e2, m = S.wallM[j]; if (!m) continue; const out = !vol(D, u + ED[e][0], v + ED[e][1], L); if (!out && (e === 1 || e === 2)) continue;
          const h = hsh(u * 5 + e, v, L, r.seed + 91), kd = S.wallK[j] & 7; if (kd === K_DOOR || kd === K_ARCH || kd === K_RUBBLE) continue;
          if (h < a * 0.16 * lift * K.wall && L >= c.n - 2 && c.n > 1) { fell(S, r, u, v, e, L, c.n); }
          else if (h < a * (0.16 * lift * K.wall + 0.22 * K.hole)) { const s = (hsh(u, v * 3 + e, L, r.seed + 7) * 4) | 0, up = hsh(u, v, e * 11 + L, r.seed + 13); let bits = 1 << (4 + s); if (up < 0.55) bits |= 1 << (4 + ((s + 1) & 3)); if (L === 0 && up < 0.3) bits |= (1 << s); else if (up > 0.8) bits |= 1 << s; hole(S, q[0], q[1], L, e2, bits); }
        }
      }
    }
  }
  function landing(S, gx, gz, L) { return L > 0 && !!S.portalDown(gx, gz, L); }
  /** A panel and all that stood on it, down. */
  function fell(S, r, u, v, e, L, top) { const q = cellOf(r, u, v), e2 = edgeOf(r, e); for (let l = L; l < top; l++) if (S.wallMat(q[0], q[1], l, e2)) S.setWall(q[0], q[1], l, e2, 0, 0); }
  Object.assign(L122, { cellOf, localOf, edgeOf, roomOf, vol, planAt: at, quarter, resolve, hole });

  // =================================================================================================== THE DRAWING
  /** The building layer rebuilds a chunk when a piece in it is hurt: the landmark's walls in that chunk with it. */
  function hook(S) {
    if (S._lm122) return; S._lm122 = true;
    const mark = S.markDirty; S.markDirty = function (gx, gz) { if (L122.live) L122._mark(this, gx, gz); return mark.call(this, gx, gz); };
    // A ROUND AT A TOWER OR COMING DOWN ON A HALL meets it at its real height (the cathedral's vault is 43 m up): the wall
    // grid ends at four storeys, so what stands over them is the plan's word (`tall`), the same whether it is drawn or not.
    const upd = S.update; S.update = function (dt, ms) { if (L122.any) L122.tick(this.game); return upd.call(this, dt, ms); };
    const ray = S.raySegment;
    S.raySegment = function (x0, y0, z0, x1, y1, z1) {
      const h = ray.call(this, x0, y0, z0, x1, y1, z1); if (!L122.any) return h;
      const f = high(this, x0, y0, z0, x1, y1, z1); return f && (!h || f.t <= along(h, x0, y0, z0, x1, y1, z1)) ? f : h;
    };
  }
  /** How far along a step (0..1) a piece it struck lies. */
  function along(h, x0, y0, z0, x1, y1, z1) { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, q = dx * dx + dy * dy + dz * dz; return q > 0 ? ((h.x - x0) * dx + (h.y - y0) * dy + (h.z - z0) * dz) / q : 0; }
  /** The masonry over a landmark's fourth storey that a step runs into, as the roof of its cell; null when it meets none.
   *  A cell whose top storey is gone (no wall, no floor, no roof left in it) carries nothing over it either. */
  function high(S, x0, y0, z0, x1, y1, z1) {
    const hi = Math.max(y0, y1); let best = null;
    for (const r of L122.list) {
      if (r.S !== S || !r.tall) continue; const b = r.baseY + 4 * FL * U; if (hi <= b || Math.min(y0, y1) >= r.baseY + r.tallest) continue;
      const mx = (x0 + x1) / 2 - r.mid[0], mz = (z0 + z1) / 2 - r.mid[1]; if (Math.abs(mx) > r.w * TILE / 2 + Math.abs(x1 - x0) / 2 || Math.abs(mz) > r.d * TILE / 2 + Math.abs(z1 - z0) / 2) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 0.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n, y = y0 + (y1 - y0) * t; if (y <= b) continue; const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, gx = worldToCell(x), gz = worldToCell(z);
        if (gx < r.x0 || gz < r.z0 || gx >= r.x0 + r.w || gz >= r.z0 + r.d) continue; const h = r.tall[(gz - r.z0) * r.w + (gx - r.x0)]; if (!(h > 0) || y >= r.baseY + h) continue;
        const i = S.li(gx, gz, 3); if (!(S.roofM[i] || S.floorM[i] || S.wallM[i * 4] || S.wallM[i * 4 + 1] || S.wallM[i * 4 + 2] || S.wallM[i * 4 + 3])) continue;
        const m = S.roofM[i] || S.wallM[i * 4] || S.wallM[i * 4 + 1] || S.wallM[i * 4 + 2] || S.wallM[i * 4 + 3] || S.floorM[i]; if (!best || t < best.t) best = { kind: 'roof', gx, gz, L: 3, mat: m, x, y, z, t }; break;
      }
    }
    return best;
  }

  /** Every frame, from the building layer's update: a piece the strategic camera has got inside of is left out of the
   *  picture (its walls would be all there was to see); in first person nothing is. */
  L122.tick = function (g) {
    if (this._due && this._due === g && this.any && this._ready()) this.redraw(g);
    if (this._stale && g && g.lmStep122 === true) this._steps(g);
    else if (this._stale) { let left = false, t0 = performance.now(); for (const r of this.list) if (r.stale) { for (const k of r.stale) { if (performance.now() - t0 > 2) { left = true; break; } r.stale.delete(k); if (r.drawn && r.S === g.structures) this._remake(r.S, r, k); } if (!r.stale.size) r.stale = null; } this._stale = left; }
    const cam = g && g.camera, fp = this.SHOW_ALL === true || !!(g && g.fpv && g.fpv.unit); if (!cam) return; const p = cam.position; for (const r of this.list) if (r.sort) r.sort(cam);
    for (const m of this._meshes) { const b = m.userData.box; if (!b) continue; const h = !fp && p.x > b[0] && p.x < b[3] && p.y > b[1] && p.y < b[4] && p.z > b[2] && p.z < b[5]; if (m.visible === h) m.visible = !h; }
  };
  let _want = null;
  /** The drawing is due: as soon as the loader has returned, or with the first update of the building layer if that comes before
   *  any timer does (a second load of a map stepped straight on, a hidden page whose timers wait a second). */
  L122._want = function (g) { this._due = g; if (_want) return; _want = setTimeout(() => { _want = null; const d = L122._due; if (d && root.game === d && L122.any) L122.redraw(d); }, 0); };
  /** Resolves once every landmark on the map is drawn. */
  L122.ready = function () { return new Promise(res => { const t0 = performance.now(); (function poll() { if (!L122.any || L122.list.every(r => r.drawn) || performance.now() - t0 > 30000) return res(L122.stats); setTimeout(poll, 40); })(); }); };
  const cosmetic = f => (typeof cosmeticScope === 'function' ? cosmeticScope(f) : f());
  L122._undraw = function () {
    for (const m of this._meshes) { if (m.parent) m.parent.remove(m); m.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); if (o.isInstancedMesh && o.dispose) o.dispose(); }); }
    this._meshes.length = 0; this.live = false; this._job = null; for (const r of this.list) { r.sort = null; r.parts = null; r.chunks = null; r.drawn = false; r.stale = null; }
  };
  L122.redraw = function (g) {
    if (!g || !g.scene || this.MODEL === false) return; if (!this._ready() && !this._pack()) return; this._due = null;
    cosmetic(() => {
      const t0 = performance.now(); this._undraw();
      const st = this.stats; st.n = this.list.length; st.tris = 0; st.trisLo = 0; st.draws = 0; st.each = {};
      for (const r of this.list) { const a = performance.now(); drawAll(g, r); st.each[r.id] = { tris: r.tris, mid: r.trisMid, lo: r.trisLo, draws: r.draws, ms: +(performance.now() - a).toFixed(1) }; st.tris += r.tris; st.trisLo += r.trisLo; st.draws += r.draws; }
      this.live = this.list.length > 0; st.ms = +(performance.now() - t0).toFixed(1);
    });
  };
  /** The modelled ornament (tools/landmarks122 -> assets/landmarks122.pack.js), fetched the first time a map has a landmark;
   *  `true` once it is here, or if there is none to be had (the code's own shapes stand in). */
  L122.PACK_URL = 'assets/landmarks122.pack.js';
  /** Nothing to wait for: the ornament is here (or not to be had), or nothing on this map wants any (a field of gliders). */
  L122._ready = function () { return !!(root.LANDMARKS122PACK || this._noPack) || this.list.every(r => r.D.lay122); };
  L122._pack = function () {
    if (root.LANDMARKS122PACK || this._noPack) return true;
    if (!this._packWait && typeof document !== 'undefined' && document.head) {
      this._packWait = true; const sc = document.createElement('script'); sc.src = this.PACK_URL;
      sc.onload = () => { if (root.game && L122.any) L122.redraw(root.game); }; sc.onerror = () => { L122._noPack = true; if (root.game && L122.any) L122.redraw(root.game); };
      document.head.appendChild(sc);
    }
    return false;
  };
  const _pc = {};
  /** A modelled piece by name (null without the pack). */
  const kit = (name, i) => { const P = root.LANDMARKS122PACK, a = P && P[name]; if (!a || !root.unpackCompact) return null; const k = name + ':' + (i = (i || 0) % a.length); return _pc[k] || (_pc[k] = root.unpackCompact(a[i])); };
  L122.kit = kit;

  // ------------------------------------------------------------------------------- occlusion, over a landmark's voxels
  const DIRS = (() => { const o = []; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); o.push([x / l, y / l, z / l]); } return o; })();
  class Vox {
    constructor(x0, y0, z0, x1, y1, z1) { this.o = [x0 - 6, y0 - 1, z0 - 6]; let s = 1; const size = [x1 - x0 + 12, y1 - y0 + 5, z1 - z0 + 12]; while (size[0] * size[1] * size[2] / (s * s * s) > 3.2e6) s *= 1.15; this.s = s; this.n = size.map(v => Math.ceil(v / s) + 1); this.a = new Uint8Array(this.n[0] * this.n[1] * this.n[2]); }
    add(G) {
      const s = this.s, o = this.o, n = this.n, a = this.a, P = G.P, I = G.I;
      for (let t = 0; t < G.ni; t += 3) {
        const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3, ax = P[i], ay = P[i + 1], az = P[i + 2], ux = P[j] - ax, uy = P[j + 1] - ay, uz = P[j + 2] - az, vx = P[k] - ax, vy = P[k + 1] - ay, vz = P[k + 2] - az;
        const m = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / (s * 0.9)));
        for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) { const f = p / m, g = q / m, X = ((ax + ux * f + vx * g - o[0]) / s) | 0, Y = ((ay + uy * f + vy * g - o[1]) / s) | 0, Z = ((az + uz * f + vz * g - o[2]) / s) | 0; if (X >= 0 && Y >= 0 && Z >= 0 && X < n[0] && Y < n[1] && Z < n[2]) a[(Y * n[2] + Z) * n[0] + X] = 1; }
      }
    }
    /** The share of the sky and the field a point facing (nx, ny, nz) sees, 0..1. */
    open(x, y, z, nx, ny, nz) {
      const s = this.s, o = this.o, n = this.n, a = this.a; let sum = 0, w = 0;
      for (const d of DIRS) {
        const c = d[0] * nx + d[1] * ny + d[2] * nz; if (c < 0.25) continue; const k = c * (d[1] > 0 ? 1 : 0.55); w += k; let hit = 0;
        for (let q = 1.3; q < 13; q *= 1.55) { const f = q * s, X = ((x + nx * 0.7 * s + d[0] * f - o[0]) / s) | 0, Y = (y + ny * 0.7 * s + d[1] * f - o[1]) / s, Z = ((z + nz * 0.7 * s + d[2] * f - o[2]) / s) | 0;
          if (Y < 1 / s) { hit = 0.55; break; } const Yi = Y | 0; if (X < 0 || Z < 0 || X >= n[0] || Z >= n[2] || Yi >= n[1]) break; if (a[(Yi * n[2] + Z) * n[0] + X]) { hit = 1 - Math.pow(q / 13, 1.4) * 0.8; break; } }
        sum += k * (1 - hit);
      }
      return w ? sum / w : 1;
    }
    /** Every vertex's colour by what it sees; within a voxel, facing the same way, once (`cache`, kept for the first build). */
    shade(G, st) {
      const P = G.P, N = G.N, C = G.C, K = this.cache, s = this.s, o = this.o, n = this.n, B = G.bare, H = st ? st.table : null; let bi = st ? st.bi : 0, left = st ? st.n : 0;
      for (let i = st ? st.at : 0; i < G.n; i++) {
        if (st && left-- <= 0) { st.at = i; st.bi = bi; return false; }
        if (B && bi < B.length && i >= B[bi]) { i = Math.max(i, B[bi + 1]); bi += 2; if (i >= G.n) break; }
        const j = i * 3; let nx = N[j], ny = N[j + 1], nz = N[j + 2]; const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl; let a, k = -1, h = 0;
        if (K || H) { const X = ((P[j] + nx * 0.4 - o[0]) / s) | 0, Y = ((P[j + 1] + ny * 0.4 - o[1]) / s) | 0, Z = ((P[j + 2] + nz * 0.4 - o[2]) / s) | 0; if (X >= 0 && Y >= 0 && Z >= 0 && X < n[0] && Y < n[1] && Z < n[2]) { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), f = ay > ax && ay > az ? (ny > 0 ? 0 : 1) : ax > az ? (nx > 0 ? 2 : 3) : (nz > 0 ? 4 : 5); k = ((Y * n[2] + Z) * n[0] + X) * 6 + f; if (K) { if (K[k]) a = K[k] / 240; } else { h = Math.imul(k, 0x9E3779B1) >>> 16; if (H.k[h] === k + 1) a = H.v[h] / 240; } } }
        if (a === undefined) { a = clamp(0.38 + 0.77 * this.open(P[j], P[j + 1], P[j + 2], nx, ny, nz), 0.42, 1.04); if (k >= 0) { const q = Math.max(1, Math.round(a * 240)); if (K) K[k] = q; else { H.k[h] = k + 1; H.v[h] = q; } } }
        C[j] *= a; C[j + 1] *= a; C[j + 2] *= a;
      }
      return true;
    }
  }

  // ---------------------------------------------------------------------------------------------------- the meshes
  /** The soup in world units about the record's middle, turned to its placement. Its middle is taken off by hand (`mount`):
   *  three r128's `translate` runs `applyMatrix4`, which writes every normal back at unit length — into bytes that is 0 or
   *  1 of 127, a black face, and into floats it undoes the short normals of `Geo.plain`. */
  function toWorld(r, G) {
    const T = root.THREE, n = G.n, P = new Float32Array(n * 3), N = new Int8Array(n * 3), C = new Uint8Array(n * 3), hw = r.D.w * CELL / 2, hd = r.D.d * CELL / 2, th = r.turn ? -r.turn * Math.PI / 180 : r.rot * Math.PI / 2, c = r.turn ? Math.cos(th) : [1, 0, -1, 0][r.rot], s = r.turn ? Math.sin(th) : [0, 1, 0, -1][r.rot], gp = G.P, gn = G.N, gc = G.C;
    for (let j = 0, e = n * 3; j < e; j += 3) {
      const x = (gp[j] - hw) * U, z = (gp[j + 2] - hd) * U, a = gn[j], b = gn[j + 2];
      P[j] = x * c - z * s; P[j + 1] = gp[j + 1] * U; P[j + 2] = x * s + z * c; N[j] = Math.round((a * c - b * s) * 127); N[j + 1] = Math.round(gn[j + 1] * 127); N[j + 2] = Math.round((a * s + b * c) * 127);
      const q = gc[j] * 255, u = gc[j + 1] * 255, v = gc[j + 2] * 255; C[j] = q > 255 ? 255 : q; C[j + 1] = u > 255 ? 255 : u; C[j + 2] = v > 255 ? 255 : v;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3, true)); g.setAttribute('color', new T.BufferAttribute(C, 3, true));
    g.setIndex(new T.BufferAttribute(n > 65535 ? G.I.slice(0, G.ni) : new Uint16Array(G.I.subarray(0, G.ni)), 1)); g.computeBoundingSphere(); return g;
  }
  /** A piece of a landmark at its levels (near, middling, far; a missing one is skipped) -> one THREE.LOD in the scene. */
  function mount(g, r, lv, name) {
    const T = root.THREE, mat = r.S.mat, lod = new T.LOD(); if (!lv[0].ni && !(lv[2] && lv[2].ni)) return null;
    const world = q => q.world || toWorld(r, q), g0 = world(lv[0].ni ? lv[0] : lv[2]), c = g0.boundingSphere.center.clone(), R = g0.boundingSphere.radius, at = r.D.lodAt || L122.LOD_AT;
    const mk = geo => { const P = geo.attributes.position.array; for (let i = 0; i < P.length; i += 3) { P[i] -= c.x; P[i + 1] -= c.y; P[i + 2] -= c.z; } geo.computeBoundingSphere(); const m = new T.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.name = 'landmark122:' + r.id + ':' + name; m.matrixAutoUpdate = false; m.raycast = function () {}; return m; };
    lod.addLevel(mk(g0), 0); if (lv[0].ni) for (let k = 1; k < 3; k++) if (lv[k] && (lv[k].ni || k === 2)) lod.addLevel(lv[k].ni ? mk(world(lv[k])) : new T.Object3D(), R + at[k]);
    lod.position.set(r.mid[0] + c.x, r.baseY + c.y, r.mid[1] + c.z); lod.name = 'landmark122:' + r.id + ':' + name; lod.matrixAutoUpdate = false; lod.updateMatrix();
    { const P = g0.attributes.position.array, b = lod.userData.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], o = lod.position, q = [o.x, o.y, o.z]; for (let i = 0; i < P.length; i++) { const k = i % 3, v = P[i] + q[k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } for (let k = 0; k < 6; k++) b[k] += k < 3 ? -0.8 : 0.8; if (r.D.low) lod.userData.box = null; }      // (`low`: things lying about a field; the camera is over them, never in one)
    if (!L122.group || L122.group.parent !== g.scene) { L122.group = new T.Group(); L122.group.name = 'landmarks122'; L122.group.matrixAutoUpdate = false; g.scene.add(L122.group); }   // (one root: `Landmarks122.group.visible = false` hides the lot, for an A/B)
    L122.group.add(lod); lod.updateMatrixWorld(true); L122._meshes.push(lod); return lod;
  }
  L122.LOD_AT = [0, 14, 52];     // world units past a piece's own bound to where its middling and its far level take over

  function drawAll(g, r) {
    const D = r.D, S = r.S; if (D.seat) D.seat(r, S.terrain); r.tris = 0; r.trisLo = 0; r.draws = 0; r.chunks = {}; r.parts = []; r.vox = null; if (D.lay122 && D.lay122(g, r)) { r.drawn = true; return; }
    const M = L122._ctx(r);
    // everything's near level first, so the occlusion has all of it to look at
    const parts = (D.parts ? D.parts(r, M) : []).map(p => { const hi = new Geo(8192), mid = new Geo(4096, 1), lo = new Geo(2048, 2); p[1](hi, 0); p[1](mid, 1); p[1](lo, 2); return { name: p[0], hi, mid, lo }; });
    const keys = new Set(); if (D.plan && !r.drawOnly) for (let v = 0; v < D.d; v++) for (let u = 0; u < D.w; u++) { const c = roomOf(D, at(D, u, v)); if (!c || c.yard) continue; const q = cellOf(r, u, v); keys.add(((q[1] / 8) | 0) * S.NC + ((q[0] / 8) | 0)); }
    r.one = D.w * D.d <= 72; const ch = []; for (const k of r.one ? [-1] : keys) { if (r.one && !keys.size) break; const hi = new Geo(8192), mid = new Geo(4096, 1), lo = new Geo(2048, 2); fabric(r, k, hi, 0, M); fabric(r, k, mid, 1, M); fabric(r, k, lo, 2, M); ch.push({ k, hi, mid, lo }); }
    const all = parts.concat(ch), b0 = [0, 0, 0], b1 = [D.w * CELL, 12, D.d * CELL]; for (const p of all) for (let i = 0, P = p.hi.P, e = p.hi.n * 3; i < e; i += 3) for (let k = 0; k < 3; k++) { const v = P[i + k]; if (v < b0[k]) b0[k] = v; if (v > b1[k]) b1[k] = v; }
    if (!D.flat) { const V = r.vox = new Vox(b0[0], 0, b0[2], b1[0], b1[1], b1[2]); for (const p of all) V.add(p.hi); V.cache = new Uint8Array(V.a.length * 6); for (const p of all) for (const k of ['hi', 'mid', 'lo']) if (p[k]) V.shade(p[k]); V.cache = null; }
    r.trisMid = 0;
    for (const p of parts) { const m = mount(g, r, [p.hi, p.mid, p.lo], p.name); if (m) { r.parts.push(m); r.tris += p.hi.tris; r.trisMid += p.mid.tris; r.trisLo += p.lo.tris; r.draws++; } }
    for (const c of ch) { const m = mount(g, r, [c.hi, c.mid, c.lo], 'c' + c.k); r.chunks[c.k] = m; r.tris += c.hi.tris; r.trisMid += c.mid.tris; r.trisLo += c.lo.tris; r.draws++; }
    r.drawn = true;
  }
  /** A piece of the wall grid changed at (gx, gz): the walls it is drawn in are laid again, one piece a frame. */
  L122._mark = function (S, gx, gz) {      // (a model that is drawn only has no walls of its own to lay again: a house beside Veghel's drawbridge was hit, and every frame after it threw in `at`)
    for (const r of this.list) { if (r.S !== S || !r.drawn || !r.chunks || r.drawOnly || !r.D.plan || gx < r.x0 - 1 || gz < r.z0 - 1 || gx > r.x0 + r.w || gz > r.z0 + r.d) continue; const D = r.stale || (r.stale = new Set()); this._stale = true; if (r.one) { D.add(-1); continue; } for (const q of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (((gz + q[1]) / 8) | 0) * S.NC + (((gx + q[0]) / 8) | 0); if (k in r.chunks) D.add(k); } }
  };
  L122._remake = function (S, r, k) {
    cosmetic(() => {
      const M = L122._ctx(r), hi = new Geo(8192), mid = new Geo(4096, 1), lo = new Geo(2048, 2), g = S.game; fabric(r, k, hi, 0, M); fabric(r, k, mid, 1, M); fabric(r, k, lo, 2, M); r.vox.shade(hi); r.vox.shade(mid); r.vox.shade(lo);
      const old = r.chunks[k]; if (old) { if (old.parent) old.parent.remove(old); old.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); const i = L122._meshes.indexOf(old); if (i >= 0) L122._meshes.splice(i, 1); }
      r.chunks[k] = mount(g, r, [hi, mid, lo], 'c' + k);
    });
  };
  /** A HURT PIECE DRAWN AGAIN IN STEPS (round 122, `game.lmStep122`). Drawing one again took 45-80 ms in one frame, the School by
   *  the bridge at every shell: 44,000 vertices, each looking seventeen ways for what darkens it. Now the walls, their shading and
   *  the meshes are done a few cells and a couple of thousand vertices at a time, two milliseconds a frame, and what a voxel's face
   *  sees is looked up once (`table`). The old piece stands until the new one is whole, about a quarter of a second behind the burst; a
   *  hit in the meantime has the piece done once more. -> true when it is in its place. */
  L122._step122 = function (j) {
    const r = j.r, k = j.k, V = r.vox, ST = [6, 12, 24];
    if (!j.g) { const t = this._table || (this._table = { k: new Int32Array(65536), v: new Uint8Array(65536) }); if (t.of !== V) { t.k.fill(0); t.of = V; } j.g = [new Geo(8192), new Geo(4096, 1), new Geo(2048, 2)]; j.n = 0; j.st = { at: 0, n: 0, bi: 0, table: t }; j.M = L122._ctx(r); }
    const lv = j.n % 3, G = j.g[lv], next = () => { j.n++; j.st.at = 0; j.st.bi = 0; };
    if (j.n < 3) { j.st.n = ST[lv]; if (fabric(r, k, G, lv, j.M, j.st)) next(); return false; }
    if (j.n < 6) { j.st.n = 1500; if (V.shade(G, j.st)) next(); return false; }
    if (j.n < 9) { if (G.ni) G.world = toWorld(r, G); next(); return false; }
    this._place(j.S, r, k, j.g); return true;
  };
  L122._place = function (S, r, k, lv) {
    const g = S.game, old = r.chunks[k]; if (old) { if (old.parent) old.parent.remove(old); old.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); const i = L122._meshes.indexOf(old); if (i >= 0) L122._meshes.splice(i, 1); }
    r.chunks[k] = mount(g, r, lv, 'c' + k);
  };
  /** …two milliseconds of it a frame. */
  L122._steps = function (g) {
    const t0 = performance.now(); if (this._job && (this._job.S !== g.structures || !this._job.r.drawn || this._job.V !== this._job.r.vox)) this._job = null;      // (another map, or all of it drawn again)
    cosmetic(() => { do {
      if (!this._job) { for (const r of this.list) { if (!r.stale) continue; if (!r.stale.size || !r.drawn || r.S !== g.structures) { r.stale = null; continue; } const k = r.stale.values().next().value; r.stale.delete(k); this._job = { S: r.S, r, k, V: r.vox }; break; } if (!this._job) { this._stale = false; return; } }
      if (this._step122(this._job)) this._job = null;
    } while (performance.now() - t0 < 2); });
  };
  /** The colours a definition draws in, once a record: `D.pal` over the defaults. */
  L122._ctx = function (r) { return r.ctx || (r.ctx = Object.assign({ wall: COL.sand, inner: COL.render, trim: COL.sand, floor: COL.concD, roof: COL.slate, soot: 0, r, D: r.D, COL, kit, hsh: (a, b, c) => hsh(a, b, c, r.seed) }, typeof r.D.pal === 'function' ? r.D.pal(r) : r.D.pal || {})); };

  // -------------------------------------------------------------------------------- the walls, off the wall grid
  /** One chunk of a landmark's fabric: each wall panel, slab, flight and roof cell whose cell is in the chunk. A wall is
   *  drawn once, from the cell that is inside (the north or west one of two rooms). */
  function fabric(r, k, G, lod, M, st) {      // (`st`: some of the cells and the rest another time, see `_step122`)
    const S = r.S, D = r.D, N = GRID, cx = k % S.NC, cz = (k / S.NC) | 0, all = k < 0; let nth = 0;
    for (let gz = all ? r.z0 : cz * 8, ze = all ? r.z0 + r.d : Math.min(N, cz * 8 + 8); gz < ze; gz++) for (let gx = all ? r.x0 : cx * 8, xe = all ? r.x0 + r.w : Math.min(N, cx * 8 + 8); gx < xe; gx++) {
      if (gx < r.x0 || gz < r.z0 || gx >= r.x0 + r.w || gz >= r.z0 + r.d) continue;
      if (st) { const q = nth++; if (q < st.at) continue; if (q >= st.at + st.n) { st.at = q; return false; } }
      const l = localOf(r, gx, gz), u = l[0], v = l[1], c = roomOf(D, at(D, u, v)); if (!c || c.yard) continue;
      const X = u * CELL, Z = v * CELL;
      for (let L = 0; L < 4; L++) {
        const i = S.li(gx, gz, L), y = L * FL;
        for (let e = 0; e < 4; e++) {
          const e2 = edgeOf(r, e), m = S.wallM[i * 4 + e2], nu = u + ED[e][0], nv = v + ED[e][1], nc = roomOf(D, at(D, nu, nv)), room = nc && !nc.yard, was = L < c.n && (!nc || nc.c !== c.c);
          if (room && (e === 1 || e === 2) && !(L >= nc.n)) continue;                    // two rooms' wall: its other cell draws it
          if (!m && !was) continue;
          const p = { u, v, e, L, m, kind: S.wallK[i * 4 + e2] & 7, holes: S.wallHole[i * 4 + e2], hp: S.wallH[i * 4 + e2] / 255, out: !(room && L < nc.n), c: c.c, nc: nc ? nc.c : '.', n: c.n, hall: c.k === 'H', y, seed: (hsh(u * 4 + e, v, L, r.seed) * 1e6) | 0, r };
          p.up = L + 1 < 4 && !!S.wallM[S.li(gx, gz, L + 1) * 4 + e2]; p.down = L > 0 ? !!S.wallM[S.li(gx, gz, L - 1) * 4 + e2] : true; p.want = c.n; p.run = p.out ? runOf(D, u, v, e) : { i: 0, n: 1 };
          p.roofed = !!S.roofM[S.li(gx, gz, c.n - 1)];
          const d = ED[e]; p.cp = p.out && !vol(D, u + d[1], v - d[0], L) && !vol(D, u + d[1] + d[0], v - d[0] + d[1], L); p.cm = p.out && !vol(D, u - d[1], v + d[0], L) && !vol(D, u - d[1] + d[0], v + d[0] + d[1], L); G.frame([X + CELL / 2 + d[0] * CELL / 2, y, Z + CELL / 2 + d[1] * CELL / 2], [d[1], 0, -d[0]], [0, 1, 0], [d[0], 0, d[1]]);
          // (x runs to the right of a man outside looking at the wall; z is out)
          if (m) (p.out ? (D.skin || skin) : (D.inside || inside))(G, p, lod, M);
          else if (D.gap) D.gap(G, p, lod, M); else gap(G, p, lod, M);
          if (m && p.out && L === c.n - 1 && p.kind !== K_RUBBLE && D.above) D.above(G, p, lod, M);
          G.pop();
        }
        if (S.floorM[i]) (D.slab || slab)(G, r, u, v, L, X, y, Z, lod, M, S, gx, gz);      // (`slab`: a round tower's floors are no squares)
        if (S.feat[i]) flight(G, S.feat[i], r, X + 3, y, Z + 3, M);
        if (S.roofM[i] && (L > 0 || c.n === 1)) { if (D.roofCell) D.roofCell(G, { u, v, L, c: c.c, X, y: y + FL, Z, r, hp: S.roofH[i] / 255 }, lod, M); else flatRoof(G, r, u, v, X, y + FL, Z, lod, M, c); }
      }
      // the ground floor
      const fc = D.ground ? D.ground(u, v, c.c, r) : M.ground || mulc(COL.concD, 0.8); if (fc) G.quad([X, 0.07, Z + CELL], [X + CELL, 0.07, Z + CELL], [X + CELL, 0.07, Z], [X, 0.07, Z], mulc(fc, 0.92 + hsh(u, v, 5, r.seed) * 0.12));
      if (r.ruin > 0 && lod === 0 && D.debris !== false) debris(G, r, u, v, X, Z, M, c, S, gx, gz);
    }
    return true;
  }
  L122._fabric = fabric;
  /** The two windows a panel of the wall grid has (a quarter of the bay each side), as wide and tall as a front wants to draw
   *  them round the opening a round goes through (1.12 x 1.15 m, its sill 1.06 m up). */
  const PAIR = (w, y0, y1, top) => [{ s: -1.5, w: w || 1.3, y0: y0 === undefined ? 0.95 : y0, y1: y1 || 2.4, top: top || 'flat' }, { s: 1.5, w: w || 1.3, y0: y0 === undefined ? 0.95 : y0, y1: y1 || 2.4, top: top || 'flat' }];
  const DOOR = [{ s: 0, w: 1.0, y0: 0, y1: 2.12, top: 'flat', foot: 0 }], ARCH = [{ s: 0, w: 4.08, y0: 0, y1: 2.56, top: 'flat', foot: 0 }];
  L122.PAIR = PAIR;
  /** The openings of a panel by its kind. `o.win`, `o.door`, `o.arch` replace the plain ones. */
  function opsOf(p, o) { return p.kind === K_WINDOW ? (o.win || PAIR()) : p.kind === K_DOOR ? (o.door || DOOR) : p.kind === K_ARCH ? (o.arch || ARCH) : null; }
  /** THE PANEL: 6 m of wall, 3 m of it, from `t0` (inside) to `t1` (outside); its openings with their reveals; holed, the
   *  strips between what is blown out; a ragged top where the wall over it has gone. */
  function wall(G, p, o, lod) {
    const t0 = o.t0 === undefined ? -0.16 : o.t0, t1 = o.t1 === undefined ? 0.34 : o.t1, H = o.H || FL, col = o.col, ic = o.ic || mulc(col, 0.9), y0 = o.y0 || 0;
    if (p.kind === K_RUBBLE) { stub(G, p, o, lod); return; }
    if (o.plain && o.plainIn === undefined) { const q = G.nk; G.nk = 0.5; wall(G, p, Object.assign({}, o, { plain: 0 }), lod); G.nk = q; return; }
    const nk = G.nk, inn = () => { if (o.plainIn) G.nk = 0.5; }, out = () => { G.nk = nk; };
    const ops = opsOf(p, o);
    if (lod > 1) {  // far off: the two faces and a dark opening
      face(G, -3, 3, y0, H, null, t1, col); inn(); G.quad([3, y0, t0], [-3, y0, t0], [-3, H, t0], [3, H, t0], ic); out();
      if (ops) for (const q of ops) { const k = q.top === 'point' || q.top === 'round' ? 0.9 : 1; G.quad([q.s - q.w / 2, q.y0, t1 + 0.04], [q.s + q.w / 2, q.y0, t1 + 0.04], [q.s + q.w / 2, q.y0 + (q.y1 - q.y0) * k, t1 + 0.04], [q.s - q.w / 2, q.y0 + (q.y1 - q.y0) * k, t1 + 0.04], COL.dark); }
    } else if (p.holes) strips(G, p, ops, t0, t1, H, col, ic);
    else { face(G, -3, 3, y0, H, ops, t1, col, false, o.seg); inn(); face(G, -3, 3, y0, H, ops, t0, ic, true, o.seg); out(); if (ops) for (const q of ops) reveal(G, q, t0, t1, mulc(col, 0.82), o.seg); }
    if (p.cp || p.cm) corner(G, p, y0, H, t1, col);
    if (!p.up && (p.L < p.want - 1 || (!p.roofed && o.ragged !== false))) crest(G, p, t0, t1, H, col, lod);
  }
  /** The face of an outside corner's post, each front its own: from y0 to y1 at depth t. */
  function corner(G, p, y0, y1, t, col) { if (p.cp) G.quad([3, y0, t], [3 + t, y0, t], [3 + t, y1, t], [3, y1, t], col); if (p.cm) G.quad([-3 - t, y0, t], [-3, y0, t], [-3, y1, t], [-3 - t, y1, t], col); }
  /** The strips of a holed panel (as the building layer cuts them): every blown cell of the 4 x 2 grid, its edge ragged. */
  function strips(G, p, ops, t0, t1, H, col, ic) {
    const cut = []; for (const q of ops || []) cut.push([q.s - q.w / 2, q.s + q.w / 2, q.y0, q.y1]);
    const flip = needFlip(p); for (let b = 0; b < 8; b++) if (p.holes & (1 << b)) { let c = b % 4; if (flip) c = 3 - c; const row = b >> 2, j = k => hsh(p.seed, b, k, 3) * 0.28; cut.push([-3 + c * 1.5 + 0.02 - j(0) * 0.7, -1.5 + c * 1.5 - 0.02 + j(1) * 0.7, row * 1.5 - (row ? j(2) : 0), row * 1.5 + 1.5 + (row ? -j(3) : j(3))]); }
    const xs = [-3, 3]; for (const c of cut) xs.push(clamp(c[0], -3, 3), clamp(c[1], -3, 3)); xs.sort((a, b) => a - b); const bk = mulc(col, 0.72);
    for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1]; if (b - a < 0.01) continue; const m = (a + b) / 2, seg = cut.filter(c => c[0] <= m && c[1] >= m).map(c => [Math.max(0, c[2]), Math.min(H, c[3])]).sort((q, s) => q[0] - s[0]); let y = 0;
      for (let k = 0; k <= seg.length; k++) { const c0 = k < seg.length ? seg[k][0] : H; if (c0 > y + 0.01) { G.quad([a, y, t1], [b, y, t1], [b, c0, t1], [a, c0, t1], col); G.quad([b, y, t0], [a, y, t0], [a, c0, t0], [b, c0, t0], ic); if (y > 0.01) G.quad([a, y, t0], [b, y, t0], [b, y, t1], [a, y, t1], bk); if (c0 < H - 0.01) G.quad([a, c0, t1], [b, c0, t1], [b, c0, t0], [a, c0, t0], bk); } if (k < seg.length) y = Math.max(y, seg[k][1]); } }
    // the broken sides of each hole
    for (const c of cut) { const y0 = Math.max(0, c[2]), y1 = Math.min(H, c[3]); if (c[0] > -3) G.quad([c[0], y0, t1], [c[0], y0, t0], [c[0], y1, t0], [c[0], y1, t1], bk); if (c[1] < 3) G.quad([c[1], y0, t0], [c[1], y0, t1], [c[1], y1, t1], [c[1], y1, t0], bk); }
    if ((p.holes & 15) && p.L === 0) heap(G, 0, 0, t1 + 0.9, 1.5, 0.45, mulc(col, 0.7), p.seed);
  }
  /** The hole grid's columns count from the edge's start in the WORLD; a panel's s runs to the right of a man outside. */
  function needFlip(p) { const w = edgeOf(p.r, p.e); return w === 0 || w === 1; }
  /** A ragged top: the masonry over a broken wall, off in steps of a few courses, up to a man's height. */
  function crest(G, p, t0, t1, H, col, lod) {
    const n = lod ? 3 : 8, d = 6 / n, h = i => { const c = hsh(p.seed, i >> 2, 17, 1) * 0.6 + hsh(p.seed, i >> 1, 18, 1) * 0.28 + hsh(p.seed, i, 19, 1) * 0.12; return Math.round(Math.pow(c, 1.5) * 10) * 0.16; };
    for (let i = 0; i < n; i++) { const a = h(i); if (a > 0.05) G.box(-3 + i * d, H, t0, -3 + (i + 1) * d, H + a, t1, col, 1 | 2 | 16 | (i === 0 || a > h(i - 1) ? 8 : 0) | (i === n - 1 || a > h(i + 1) ? 4 : 0)); }
  }
  /** What is left of a panel that came down: the foot of the wall, broken off at the knee, and its spoil. */
  function stub(G, p, o, lod) {
    const t0 = o.t0 === undefined ? -0.16 : o.t0, t1 = o.t1 === undefined ? 0.34 : o.t1, n = lod ? 2 : 6, d = 6 / n, c = mulc(o.col, 0.86);
    for (let i = 0; i < n; i++) { const a = -3 + i * d, h = 0.14 + hsh(p.seed, i, 21, 1) * 0.42; G.box(a, 0, t0, a + d, h, t1, c, 1 | 2 | 16 | 4 | 8); }
    if (!p.L && !lod) { heap(G, -1.4, 0, 0.6, 1.7, 0.5, c, p.seed); heap(G, 1.5, 0, 0.1, 1.5, 0.4, c, p.seed + 1); }
  }
  /** Where a wall of the plan is gone entirely, storey over storey: nothing but the broken edge of the slab. */
  function gap() {}
  /** A heap of broken masonry: a slumped cone in two rings of facets, blocks and bricks lying over it, more at its foot. */
  function heap(G, x, y, z, R, h, col, seed) { G.plain(() => (R > 1.1 && !G.lod ? mound : heap1)(G, x, y, z, R, h, col, seed)); }
  /** WHAT A HEAP IS MADE OF, piece by piece, in the proportions of the city's own street debris (`CM.debris`, assets/maps/
   *  citymap122.js): brick, plaster, stone. `col` is the building's rubble: a brick one gives half brick, a stone one its own
   *  stone and a little brick. `w` chooses, `q` shades. */
  function bit(col, w, q) {
    const lum = (col[0] + col[1] + col[2]) / 3 || 0.3, red = !col.stone && (col[0] - col[2]) / (col[0] || 1) > 0.36, b = col.stone ? 0.02 : red ? 0.5 : 0.14, pl = red ? 0.8 : col.stone ? 0.12 : 0.36;
    if (w < b) { const k = 0.8 + 0.42 * q; return [0.26 * k, 0.158 * k, 0.095 * k]; } if (w < pl) { const k = 0.26 + 0.14 * q; return [k, k * 0.95, k * 0.84]; }
    if (red) { const k = 0.2 + 0.1 * q; return [k, k * 0.95, k * 0.87]; } const k = (0.23 + 0.12 * q) / lum; return [col[0] * k, col[1] * k, col[2] * k];
  }
  /** …and what lies on it: loose bricks, slabs of plaster, stones, splintered beams, one end up. `at(q)` the heap's height at q. */
  function loose(G, x, y, z, R, col, seed, n, at) {
    for (let i = 0; i < n; i++) {
      const t = hsh(seed, i, 34, 1) * TAU, u = Math.sqrt(hsh(seed, i, 35, 1)) * 1.16, v = hsh(seed, i, 36, 1), w = hsh(seed, i, 37, 1), q = hsh(seed, i, 38, 1), a = hsh(seed, i, 39, 1), d = R * u, X = x + Math.cos(t) * d, Z = z + Math.sin(t) * d, Y = y + at(d), yaw = q * TAU, tilt = (a - 0.5) * 1.1, k = 0.09 + 0.17 * v * v, c = bit(col, w, a);
      if (w > 0.93) { const L = 0.9 + 1.4 * q, up = 0.08 + 0.5 * v; G.bar([X - Math.cos(yaw) * L, Y - 0.12, Z - Math.sin(yaw) * L], [X + Math.cos(yaw) * L, Y - 0.12 + 2 * L * Math.sin(up), Z + Math.sin(yaw) * L], 0.15, 0.17, [0.085, 0.07, 0.055]); continue; }
      const slab = w >= 0.5 && w < 0.8; G.obox([X, Y + k * (slab ? 0.3 : 0.45), Z], slab ? [k * (1.6 + q), k * 0.32, k * (1.0 + 0.7 * v)] : [k * (1.3 + q), k * (0.45 + 0.4 * u), k * (0.7 + 0.5 * v)], yaw, c, tilt, 31);
    }
  }
  /** A heap seen from beside it: broken ground at half a metre, each facet its own stuff, and the loose of it on top. */
  function mound(G, x, y, z, R, h, col, seed) {
    const n = clamp(Math.round(R * 5), 9, 22), m = clamp(Math.round(R * 1.7), 3, 7), at = q => h * (1 - Math.pow(clamp(q / R, 0, 1), 1.35)), V = [];
    for (let k = 0; k <= m; k++) V.push(Array.from({ length: n }, (_, i) => { const f = k / m, t = (i + (k & 1) * 0.5) / n * TAU, q = R * (1 - f) * (0.84 + hsh(seed, i, 31, k) * 0.32); return [x + Math.cos(t) * q, k ? y + at(q) * (0.78 + hsh(seed, i, 41, k) * 0.42) : y - 0.06, z + Math.sin(t) * q]; }));
    const sh = (i, k) => bit(col, hsh(seed, i, 51, k), hsh(seed, i, 52, k) * 0.8);
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = V[k], B = V[k + 1]; if (k & 1) { G.tri(A[j], A[i], B[j], sh(i, k)); G.tri(A[i], B[i], B[j], sh(i, k + 20)); } else { G.tri(A[j], A[i], B[i], sh(i, k)); G.tri(A[j], B[i], B[j], sh(i, k + 20)); } }
    loose(G, x, y, z, R, col, seed, Math.min(56, Math.round(10 + R * R * 4.6)), at);
  }
  function heap1(G, x, y, z, R, h, col, seed) {
    const n = R > 2.4 ? 11 : 7, ring = (f, hy, k) => Array.from({ length: n }, (_, i) => { const t = (i + (k & 1) * 0.5) / n * TAU, q = R * f * (0.74 + hsh(seed, i, 31 + k, 1) * 0.5); return [x + Math.cos(t) * q, y + h * hy * (k ? 0.7 + hsh(seed, i, 41 + k, 1) * 0.55 : 1) - (k ? 0 : 0.05), z + Math.sin(t) * q]; });
    const A = ring(1, 0, 0), B = ring(0.62, 0.52, 1), C = R > 1.4 ? ring(0.28, 0.9, 2) : null, top = [x + (hsh(seed, 1, 2, 3) - 0.5) * R * 0.2, y + h, z + (hsh(seed, 1, 4, 3) - 0.5) * R * 0.2], sh = (i, k) => bit(col, hsh(seed, i, k, 1), hsh(seed, i, k, 2) * 0.8);
    const band = (P, Q, k) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n, c = sh(i, 50 + k), d = sh(i, 60 + k); if (k & 1) { G.tri(P[j], P[i], Q[i], c); G.tri(P[j], Q[i], Q[j], d); } else { G.tri(P[i], Q[(i + n - 1) % n], Q[i], c); G.tri(P[j], P[i], Q[i], d); } } };
    band(A, B, 1); if (C) band(B, C, 2); const last = C || B; for (let i = 0; i < n; i++) G.tri(last[(i + 1) % n], last[i], top, sh(i, 70));
    if (G.lod < 2) loose(G, x, y, z, R, col, seed, Math.min(G.lod ? 9 : 26, Math.round(4 + R * R * 1.5)), q => { const u = q / R; return h * (u < 0.62 ? lerp(1, 0.52, u / 0.62) : Math.max(0, lerp(0.52, 0, (u - 0.62) / 0.38))) * 0.92; });
  }
  L122.heap = heap;
  /** The plain outside: a wall with its windows framed, a string course at each storey, a plinth. */
  function skin(G, p, lod, M) {
    const o = { col: M.wall, ic: M.inner, win: M.win, t1: M.t1 }; wall(G, p, o, lod); if (p.kind === K_RUBBLE) return; const t = o.t1 === undefined ? 0.34 : o.t1;
    if (!lod && !p.holes && p.kind === K_WINDOW) for (const q of o.win || PAIR()) { G.box(q.s - q.w / 2 - 0.12, q.y0 - 0.16, t, q.s + q.w / 2 + 0.12, q.y0, t + 0.12, M.trim, 1 | 4 | 8 | 16 | 32); if (M.hood !== false) hood(G, q, 0.16, t, 0.06, M.trim); if (M.pane !== false) pane(G, q, t - 0.28, M, p); }
    if (p.L === 0 && p.kind !== K_DOOR && p.kind !== K_ARCH && !(p.holes & 15)) G.box(-3, 0, t, 3, 0.7, t + 0.08, M.trim, 1 | 16);
    if (!p.holes) G.box(-3, FL - 0.2, t, 3, FL, t + 0.1, M.trim, 1 | 16 | 32);
  }
  /** The plain inside wall between two rooms. */
  function inside(G, p, lod, M) { if (lod > 1 && !(p.r.ruin > 0.15)) return; wall(G, p, { col: M.inner, ic: M.inner, t0: -0.14, t1: 0.14 }, lod); }
  /** A window's joinery: whole, or what the blast and the fire left of it. */
  function pane(G, o, t, M, p) {
    const s = hsh(p.seed, (o.s * 8) | 0, 41, 1), a = o.s - o.w / 2, b = o.s + o.w / 2; if (M.panes === 0 || s > (M.panes === undefined ? 0.5 : M.panes)) return; const c = M.frame || COL.woodD;
    G.box(a, o.y0, t, a + 0.08, o.y1, t + 0.07, c, 1 | 2 | 4); G.box(b - 0.08, o.y0, t, b, o.y1, t + 0.07, c, 1 | 2 | 8); G.box(a, o.y0, t, b, o.y0 + 0.08, t + 0.07, c, 1 | 2 | 16); G.box(o.s - 0.03, o.y0, t, o.s + 0.03, o.y1, t + 0.05, c, 1 | 2 | 4 | 8);
    if (s < 0.3) G.box(a, lerp(o.y0, o.y1, 0.62), t, b, lerp(o.y0, o.y1, 0.62) + 0.05, t + 0.05, c, 1 | 2 | 16 | 32);
  }
  /** A slab of a storey: its top, its underside, and a broken lip where the next bay's is gone. */
  function slab(G, r, u, v, L, X, y, Z, lod, M, S, gx, gz) {
    const c = mulc(M.floor, 0.94 + hsh(u, v, L, r.seed) * 0.1), t = 0.26; let x0 = X, x1 = X + CELL, z0 = Z, z1 = Z + CELL;
    G.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c); G.quad([x0, y - t, z0], [x1, y - t, z0], [x1, y - t, z1], [x0, y - t, z1], mulc(c, 0.9));
    for (let e = 0; e < 4; e++) { const q = cellOf(r, u + ED[e][0], v + ED[e][1]); if (S.inb(q[0], q[1], L) && S.floorM[S.li(q[0], q[1], L)]) continue; const d = ED[e];
      if (d[1]) { const z = d[1] > 0 ? z1 : z0; G.quad(d[1] > 0 ? [x0, y - t, z] : [x1, y - t, z], d[1] > 0 ? [x1, y - t, z] : [x0, y - t, z], d[1] > 0 ? [x1, y, z] : [x0, y, z], d[1] > 0 ? [x0, y, z] : [x1, y, z], c); }
      else { const x = d[0] > 0 ? x1 : x0; G.quad(d[0] > 0 ? [x, y - t, z1] : [x, y - t, z0], d[0] > 0 ? [x, y - t, z0] : [x, y - t, z1], d[0] > 0 ? [x, y, z0] : [x, y, z1], d[0] > 0 ? [x, y, z1] : [x, y, z0], c); }
      if (r.ruin > 0 && !lod && vol(r.D, u + ED[e][0], v + ED[e][1], L) && !S.wallM[S.li(gx, gz, L) * 4 + edgeOf(r, e)] && !S.feat[S.li(q[0], q[1], L - 1)]) for (let k = 0; k < 5; k++) { const s = hsh(u * 9 + k, v * 7 + e, L, r.seed), a = 0.5 + k * 1.25, g = 0.25 + s * 1.1; if (s < 0.25) continue; const P = d[1] ? [X + a, y - 0.13, d[1] > 0 ? z1 : z0] : [d[0] > 0 ? x1 : x0, y - 0.13, Z + a]; G.bar(P, [P[0] + d[0] * g, P[1] - g * (s - 0.2) * 0.5, P[2] + d[1] * g], 0.16, 0.18, M.joist || COL.woodD); }
    }
  }
  function flatRoof(G, r, u, v, X, y, Z, lod, M, c) { const k = mulc(M.roof, 0.94 + hsh(u, v, 77, r.seed) * 0.1); G.quad([X, y + 0.3, Z + CELL], [X + CELL, y + 0.3, Z + CELL], [X + CELL, y + 0.3, Z], [X, y + 0.3, Z], k); if (!lod) G.quad([X, y, Z], [X + CELL, y, Z], [X + CELL, y, Z + CELL], [X, y, Z + CELL], mulc(M.inner, 0.9)); }
  /** A flight (or a ladder), as the building layer has it: nine treads up the cell in the direction of the climb. */
  function flight(G, f, r, x, y, z, M) {
    const kind = f & 7, dir = ((f >> 3) & 3) - r.rot & 3, d = ED[dir], c = M.stair || COL.concD, W = root.Structures;
    if (kind === W.F_LADDER) { const lx = x - d[0] * 2.4, lz = z - d[1] * 2.4, ax = d[1] ? 1 : 0, az = 1 - ax; for (const s of [-1, 1]) G.box(lx + ax * s * 0.3 - 0.04, y, lz + az * s * 0.3 - 0.04, lx + ax * s * 0.3 + 0.04, y + 3.4, lz + az * s * 0.3 + 0.04, COL.wood); for (let i = 0; i < 9; i++) G.box(lx - ax * 0.3 - az * 0.03, y + 0.3 + i * 0.34, lz - az * 0.3 - ax * 0.03, lx + ax * 0.3 + az * 0.03, y + 0.35 + i * 0.34, lz + az * 0.3 + ax * 0.03, COL.wood); return; }
    const n = 12; for (let i = 0; i < n; i++) { const a = -3 + i * 0.5, h = (i + 1) * 0.25, w = 1.5; const p = (s, t) => d[0] ? [x + d[0] * s, z + t] : [x + t, z + d[1] * s]; const A = p(a, -w), B = p(a + 0.5, w), x0 = Math.min(A[0], B[0]), x1 = Math.max(A[0], B[0]), z0 = Math.min(A[1], B[1]), z1 = Math.max(A[1], B[1]); G.box(x0, y + Math.max(0, h - 0.45), z0, x1, y + h, z1, mulc(c, 0.92 + (i & 1) * 0.08)); }
  }
  /** What a burnt floor and a fallen roof left on the ground floor: plaster, brick and charred joists, low enough to walk. */
  function debris(G, r, u, v, X, Z, M, c, S, gx, gz) {
    if (S.feat[S.li(gx, gz, 0)]) return; const k = hsh(u, v, 51, r.seed); if (k > r.ruin * 0.9) return; const x = X + 1.2 + hsh(u, v, 52, r.seed) * 3.6, z = Z + 1.2 + hsh(u, v, 53, r.seed) * 3.6;
    heap(G, x, 0.05, z, 1.2 + k * 1.6, 0.18 + hsh(u, v, 54, r.seed) * 0.28, mulc(M.rubble || mixc(M.wall, COL.dust, 0.5), 0.9), (u * 97 + v * 31 + r.seed) | 0);
    if (hsh(u, v, 55, r.seed) < 0.5) { const t = hsh(u, v, 56, r.seed) * TAU; G.bar([x - Math.cos(t) * 1.6, 0.12, z - Math.sin(t) * 1.6], [x + Math.cos(t) * 1.6, 0.5 + hsh(u, v, 57, r.seed) * 0.8, z + Math.sin(t) * 1.6], 0.16, 0.2, COL.char); }
  }
  Object.assign(L122.geo, { wall, skin, inside, pane, strips, crest, heap, slab, flight, flatRoof, opsOf, PAIR, runOf });
  // ==================================================================================================== THE GOTHIC KIT
  /** Crockets climbing an edge from a to b: `n` knops of size s, leaning `out` of it. */
  function crockets(G, a, b, n, s, col, out) { return G.plain(() => crockets1(G, a, b, n, s, col, out)); }
  function crockets1(G, a, b, n, s, col, out) {
    if (G.lit !== 1) col = mulc(col, G.lit);
    const k = kit('crocket'); for (let i = 1; i <= n; i++) { const t = i / (n + 1), p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], q = s * (1 - t * 0.35), ya = Math.atan2(out[0], out[2]);
      if (k) { G.push(p[0], p[1], p[2], ya, q); G.piece(k, col); G.pop(); }
      else { G.push(p[0], p[1], p[2], ya); G.tri([-q * 0.4, 0, 0], [q * 0.4, 0, 0], [0, q * 0.55, q], col); G.tri([q * 0.4, 0, 0], [0, q * 0.95, 0], [0, q * 0.55, q], col); G.tri([0, q * 0.95, 0], [-q * 0.4, 0, 0], [0, q * 0.55, q], col); G.pop(); } }
    return G;
  }
  /** The cross-flower on a gable, a pinnacle or a spire: a stalk, two tiers of leaves, a bud. */
  function finial(G, x, y, z, s, col, lod) { G.plain(() => finial1(G, x, y, z, s, col, lod)); }
  function finial1(G, x, y, z, s, col, lod) {
    if (G.lit !== 1) col = mulc(col, G.lit);
    if (lod) { G.frustum(x, z, y, y + s * 1.5, s * 0.3, 0, 4, col, 0); return; } const k = kit('finial'); if (k) { G.push(x, y, z, 0, s); G.piece(k, col); G.pop(); return; }
    G.frustum(x, z, y, y + s * 0.42, s * 0.12, s * 0.1, 3, col); G.frustum(x, z, y + s * 0.34, y + s * 0.52, s * 0.08, s * 0.42, 4, col, 0); G.frustum(x, z, y + s * 0.52, y + s * 1.55, s * 0.42, 0, 4, col, 0); G.frustum(x, z, y + s * 0.98, y + s * 1.12, s * 0.26, 0.02, 4, col, Math.PI / 4, 2);
  }
  /** A pinnacle: a square shaft with a gablet on each face, a crocketed spirelet, its finial. `h` from y to the tip. */
  function fiale(G, x, y, z, w, h, col, lod) {
    const a = h * 0.42, r = w / 2; if (lod) { G.box(x - r, y, z - r, x + r, y + a, z + r, col, 15); G.frustum(x, z, y + a, y + h, r * 1.3, 0, 4, col, Math.PI / 4); return; }
    const k = kit('fiale'); if (k) { G.push(x, y, z, 0, w, h, w); G.piece(k, col); G.pop(); return; }
    G.box(x - r, y, z - r, x + r, y + a, z + r, col, 15); const d = mulc(col, 0.55);
    for (let i = 0; i < 4; i++) { G.push(x, y, z, i * Math.PI / 2); G.quad([-r * 0.45, h * 0.04, r + 0.01], [r * 0.45, h * 0.04, r + 0.01], [r * 0.45, a * 0.8, r + 0.01], [-r * 0.45, a * 0.8, r + 0.01], d); G.tri([-r * 1.15, a * 0.86, r * 1.12], [r * 1.15, a * 0.86, r * 1.12], [0, a * 1.32, r * 1.12], col); G.tri([r * 1.15, a * 0.86, r * 1.12], [r * 0.6, a * 1.1, 0], [0, a * 1.32, r * 1.12], col); G.tri([-r * 0.6, a * 1.1, 0], [-r * 1.15, a * 0.86, r * 1.12], [0, a * 1.32, r * 1.12], col); G.pop(); }
    G.frustum(x, z, y + a, y + h * 0.96, r * 1.15, r * 0.1, 4, col, Math.PI / 4);
    for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(t), s = Math.sin(t); crockets(G, [x + c * r * 1.15, y + a, z + s * r * 1.15], [x + c * r * 0.1, y + h * 0.96, z + s * r * 0.1], h > 8 ? 4 : 3, r * 0.45, col, [c, 0, s]); }
    finial(G, x, y + h * 0.93, z, r * 0.9, col, 0);
  }
  /** A crocketed gable over an opening, in the frame's plane: feet at +-w/2, its point h over them, `d` thick. */
  function wimperg(G, s, y, w, h, t, d, col, lod, solid) {
    const a = [s - w / 2, y, t], b = [s + w / 2, y, t], c = [s, y + h, t], m = lod ? 0.5 : w * 0.055 + 0.12, back = mulc(col, solid ? 0.8 : 0.55), rim = mulc(col, G.lit);
    G.tri(a, b, c, back); if (!lod) G.tri(b, a, c, back);
    for (const q of [[a, 1], [b, -1]]) { const p = q[0], l = Math.hypot(w / 2, h), nx = -q[1] * h / l * m, ny = w / 2 / l * m; const A = [p[0], p[1], t + d], B = [c[0], c[1], t + d], A2 = [p[0] - nx, p[1] - ny, t + d], B2 = [c[0], c[1] - m * l / (w / 2), t + d];
      if (q[1] > 0) { G.quad(A2, B2, B, A, rim); G.quad(A, B, [B[0], B[1], t - d * 0.3], [A[0], A[1], t - d * 0.3], col); } else { G.quad(B2, A2, A, B, rim); G.quad(B, A, [A[0], A[1], t - d * 0.3], [B[0], B[1], t - d * 0.3], col); }
      if (!lod) crockets(G, A, B, Math.max(3, Math.round(l / 1.1)), Math.min(0.75, 0.25 + w * 0.05), col, [-q[1] * 0.9, 0, 0.35]); }
    if (!lod && !solid) { const r = Math.min(w * 0.16, h * 0.17), cy = y + h * 0.34; circle(G, s, cy, r, 0.16 + w * 0.012, t + d * 0.7, rim, 12); for (const k of [-1, 1]) G.bar([s + k * r * 0.9, cy - r * 0.6, t + d * 0.6], [s + k * w * 0.36, y + 0.1, t + d * 0.6], 0.2, 0.2, rim, [0, 0, 1]); }
    finial(G, s, y + h - 0.2, t + d * 0.4, Math.min(1.7, 0.7 + w * 0.12), col, lod);
  }
  /** A stone ring in the frame's plane. */
  function circle(G, s, y, r, m, t, col, n) { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (q, u) => [s + Math.cos(q) * u, y + Math.sin(q) * u, t]; G.quad(p(a, r - m), p(a, r + m), p(b, r + m), p(b, r - m), col); if (n > 9) { const i0 = p(a, r - m), i1 = p(b, r - m); G.quad(i1, [i1[0], i1[1], t - 0.25], [i0[0], i0[1], t - 0.25], i0, mulc(col, 0.7)); } } }
  /** An arc of stone (a tracery rib): the pointed or round head of a light, w wide, springing at y. */
  function headRib(G, s, y, w, m, t, col, n, k) { const h = w / 2, rise = w * 0.866 * (k || 1), R = (h * h + rise * rise) / (2 * h), t1 = Math.asin(clamp(rise / R, -1, 1)); for (const q of [-1, 1]) for (let i = 0; i < n; i++) { const a = i / n * t1, b = (i + 1) / n * t1, p = (u, v) => [s + q * (h - R + Math.cos(u) * (R + v)), y + Math.sin(u) * (R + v), t], P = [p(a, -m), p(a, m), p(b, m), p(b, -m)]; G.poly(q > 0 ? P : P.reverse(), col); } }
  /** A TRACERIED WINDOW in the frame's plane: `lights` lights between mullions, each with its own pointed head, a rose over
   *  them, the great head round all. The wall's face is at t, the tracery set back in the reveal. */
  function tracery(G, o, lights, t, col, lod) { G.plain(() => tracery1(G, o, lights, t, col, lod)); }
  function tracery1(G, o, lights, t, col, lod) {
    col = mulc(col, G.lit === 1 ? 1.15 : G.lit);
    const w = o.w, a = o.s - w / 2, rise = w * 0.866 * (o.k || 1), sp = o.y1 - rise, tr = t - 0.42, gl = t - 0.62, dk = COL.glass, n = lights;
    G.quad([a, o.y0, gl], [a + w, o.y0, gl], [a + w, sp, gl], [a, sp, gl], dk);
    const top = outline(o, lod ? 4 : 8).slice(2); for (let i = 0; i < top.length - 1; i++) G.tri([o.s, sp, gl], [top[i][0], top[i][1], gl], [top[i + 1][0], top[i + 1][1], gl], dk);
    if (lod > 1) return; const lw = w / n, m = lod ? 0.16 : Math.max(0.13, w * 0.022), y1 = sp - lw * 0.15;
    for (let i = 1; i < n; i++) { const s = a + i * lw, g = (n % 2 === 0 && i === n / 2) ? 1.5 : 1; G.box(s - m * g, o.y0, tr - 0.12, s + m * g, y1 + (g > 1 ? lw * 0.5 : 0), tr + 0.14, col, lod ? 1 : 13); }
    if (lod) { circle(G, o.s, sp + rise * (n >= 4 ? 0.46 : 0.34), w * 0.19, m * 1.3, tr + 0.13, col, 6); return; }
    for (let i = 0; i < n; i++) headRib(G, a + (i + 0.5) * lw, y1 - lw * 0.75, lw * 0.94, m * 0.8, tr + 0.1, col, 3);
    if (n >= 4) for (const k of [-1, 1]) { headRib(G, o.s + k * w / 4, y1 - lw * 0.1, w / 2 * 0.96, m * 1.1, tr + 0.12, col, 4); circle(G, o.s + k * w / 4, y1 + w * 0.12, w * 0.085, m * 0.9, tr + 0.11, col, 8); }
    const cr = w * (n >= 4 ? 0.19 : 0.2), cy = sp + rise * (n >= 4 ? 0.46 : 0.34); circle(G, o.s, cy, cr, m * 1.2, tr + 0.13, col, 12);
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2 + Math.PI / 4; circle(G, o.s + Math.cos(q) * cr * 0.5, cy + Math.sin(q) * cr * 0.5, cr * 0.4, m * 0.65, tr + 0.09, col, 6); }
    for (let k = 1; k < Math.floor((y1 - o.y0) / 3.2); k++) G.box(a, o.y0 + k * 3.2, tr - 0.05, a + w, o.y0 + k * 3.2 + 0.07, tr + 0.05, COL.iron, 1);   // the saddle bars that held the glass
  }
  /** A pierced parapet from p to q (plan points) at height y, `h` high, facing left of the run. */
  function parapet(G, p, q, y, h, col, lod) { G.plain(() => parapet1(G, p, q, y, h, col, lod)); }
  function parapet1(G, p, q, y, h, col, lod) {
    if (G.lit !== 1) col = mulc(col, G.lit);
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.1) return; const X = [(q[0] - p[0]) / L, 0, (q[1] - p[1]) / L], Z = [-X[2], 0, X[0]];
    G.frame([p[0], y, p[1]], X, [0, 1, 0], [-Z[0], 0, -Z[2]].map(v => -v)); // z: out of the run's left
    if (lod > 1) { G.quad([0, 0, 0], [L, 0, 0], [L, h, 0], [0, h, 0], mulc(col, 0.8)); }
    else if (lod) { G.quad([0, 0, 0.1], [L, 0, 0.1], [L, h, 0.1], [0, h, 0.1], mulc(col, 0.8)); G.quad([L, 0, -0.1], [0, 0, -0.1], [0, h, -0.1], [L, h, -0.1], mulc(col, 0.8)); G.quad([0, h, 0.1], [L, h, 0.1], [L, h, -0.1], [0, h, -0.1], col); }
    else { G.box(0, 0, -0.14, L, 0.2, 0.14, col, 1 | 2 | 16); G.box(0, h - 0.2, -0.16, L, h, 0.16, col, 63 & ~12); const n = Math.max(1, Math.round(L / 1.5)), d = L / n, y0 = h / 2, rx = d * 0.36, ry = h / 2 - 0.24, g = 0.11; for (let i = 0; i <= n; i++) G.box(i * d - 0.08, 0.2, -0.09, i * d + 0.08, h - 0.2, 0.09, col, 13); for (let i = 0; i < n; i++) { const c = (i + 0.5) * d, P = [[c + rx, y0], [c, y0 + ry], [c - rx, y0], [c, y0 - ry]]; for (let k = 0; k < 4; k++) { const a = P[k], b = P[(k + 1) & 3], q = v => [c + (v[0] - c) * (1 - g / rx), y0 + (v[1] - y0) * (1 - g / ry), 0]; G.sheet([[a[0], a[1], 0], [b[0], b[1], 0], q(b), q(a)], col); } } }
    G.pop();
  }
  /** A flying buttress from the pier (z0, y0) to the vault wall (z1, y1), in the plane x: a raking coping and the arch under. */
  function flyer(G, x, w, z0, y0, z1, y1, d, col, lod) {
    const n = lod ? 2 : 6, q = []; for (let i = 0; i <= n; i++) { const t = i / n, z = lerp(z0, z1, t), y = lerp(y0, y1, t), sag = Math.sin(Math.min(1, t * 1.05) * Math.PI / 2); q.push([z, y, y - d - (1 - sag) * (y1 - y0) * 0.0 - Math.pow(1 - t, 2) * d * 2.4]); }
    const s = Math.sign(z1 - z0); for (let i = 0; i < n; i++) { const a = q[i], b = q[i + 1], A = [[x - w / 2, a[1], a[0]], [x + w / 2, a[1], a[0]], [x + w / 2, b[1], b[0]], [x - w / 2, b[1], b[0]]]; G.poly(s < 0 ? A : A.slice().reverse(), mulc(col, 1.05));
      const B = [[x - w / 2, a[2], a[0]], [x + w / 2, a[2], a[0]], [x + w / 2, b[2], b[0]], [x - w / 2, b[2], b[0]]]; G.poly(s < 0 ? B.reverse() : B, mulc(col, 0.8));
      const F = [[x + w / 2, a[2], a[0]], [x + w / 2, b[2], b[0]], [x + w / 2, b[1], b[0]], [x + w / 2, a[1], a[0]]]; G.poly(s < 0 ? F : F.slice().reverse(), col); const H = F.map(p => [x - w / 2, p[1], p[2]]); G.poly(s < 0 ? H.reverse() : H, col); }
    if (!lod) for (let i = 1; i < 5; i++) { const t = i / 5, c = [x, lerp(y0, y1, t), lerp(z0, z1, t)]; G.box(c[0] - 0.13, c[1], c[2] - 0.2, c[0] + 0.13, c[1] + 0.45, c[2] + 0.2, col, 31); }
  }
  /** Points of a regular polygon's corners from angle a0 to a1 (plan, about cx, cz). */
  const arcPts = (cx, cz, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a0, a1, i / n); return [cx + Math.cos(t) * r, cz + Math.sin(t) * r]; });
  /** An upright wall between two plan points, facing right of the run a -> b: run it inside `on(G, a, b, y, f)` with x along,
   *  y up, z out. */
  function on(G, a, b, y, f) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), X = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L]; G.frame([(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2], X, [0, 1, 0], [-X[2], 0, X[0]]); f(L); G.pop(); }
  Object.assign(L122.geo, { crockets, finial, fiale, wimperg, circle, headRib, tracery, parapet, flyer, on, arcPts });
  // ------------------------------------------------------------------------------------------- COLOGNE CATHEDRAL, drawn
  // Metres in the plan's own frame: x 0 the west front .. 144 the apse, z 0 the north transept front .. 84 the south; the
  // axis at z 42. Heights off the published figures: aisles 20, main eaves 45, ridge 61.1, transept gables 69.95, fleche
  // 109, towers 157.4 (their storeys breaking at 20, 44.5, 70 and 100).
  const DOM = { ax: 42, eave: 45, ridge: 61.1, aisle: 20, cx: 121, cr: 7.6 };
  /** A buttress pier in the frame's plane: `w` wide, standing `d` out of the wall at t, setting back at each of `off` heights. */
  function buttress(G, s, w, t, d, off, col, lod) {
    let y = 0, q = d; for (let i = 0; i < off.length; i++) { const y1 = off[i], n = i === off.length - 1 ? 0 : 1, q1 = n ? q * 0.82 : q; G.box(s - w / 2, y, t - 0.2, s + w / 2, y1, t + q, col, 1 | 4 | 8);
      if (!lod && y1 - y > 3) { G.quad([s - w * 0.28, y + 0.9, t + q + 0.012], [s + w * 0.28, y + 0.9, t + q + 0.012], [s + w * 0.28, y1 - 1.0, t + q + 0.012], [s - w * 0.28, y1 - 1.0, t + q + 0.012], mulc(col, 0.72)); G.box(s - 0.07, y + 0.9, t + q, s + 0.07, y1 - 1.0, t + q + 0.1, col, 1 | 4 | 8); }
      if (n) { G.quad([s - w / 2 - 0.08, y1 - 0.05, t + q + 0.08], [s + w / 2 + 0.08, y1 - 0.05, t + q + 0.08], [s + w / 2, y1 + (q - q1) * 1.6, t + q1], [s - w / 2, y1 + (q - q1) * 1.6, t + q1], mulc(col, 1.1 * G.lit)); if (!lod) G.box(s - w / 2 - 0.08, y1 - 0.25, t, s + w / 2 + 0.08, y1 - 0.05, t + q + 0.08, col, 1 | 4 | 8 | 32); }
      y = y1; q = q1; }
    return q;
  }
  /** One bay of a high wall: its tracery window, jambs moulded, wall round it. */
  function bay(G, w, y0, y1, o, lights, t, col, lod, back) {
    if (lod > 1) { G.quad([-w / 2, y0, t], [w / 2, y0, t], [w / 2, y1, t], [-w / 2, y1, t], col); const r = o.w * 0.8; G.quad([-o.w / 2, o.y0, t + 0.05], [o.w / 2, o.y0, t + 0.05], [o.w / 2, o.y1 - r, t + 0.05], [-o.w / 2, o.y1 - r, t + 0.05], COL.glass); G.tri([-o.w / 2, o.y1 - r, t + 0.05], [o.w / 2, o.y1 - r, t + 0.05], [0, o.y1, t + 0.05], COL.glass); if (back) G.quad([w / 2, y0, t - 0.75], [-w / 2, y0, t - 0.75], [-w / 2, y1, t - 0.75], [w / 2, y1, t - 0.75], mulc(col, 0.7)); for (let i = 1; i < 3; i++) G.quad([-o.w / 2 + o.w * i / 3 - 0.13, o.y0, t + 0.08], [-o.w / 2 + o.w * i / 3 + 0.13, o.y0, t + 0.08], [-o.w / 2 + o.w * i / 3 + 0.13, o.y1 - r * 0.6, t + 0.08], [-o.w / 2 + o.w * i / 3 - 0.13, o.y1 - r * 0.6, t + 0.08], col); return; }
    if (lod) { face(G, -w / 2, w / 2, y0, y1, [o], t, col, false, 4); reveal(G, o, t - 0.62, t, mulc(col, 0.78), 4); tracery(G, o, Math.min(4, lights), t, col, 1); if (back) face(G, -w / 2, w / 2, y0, y1, [o], t - 0.75, mulc(col, 0.85), true, 4); return; }
    face(G, -w / 2, w / 2, y0, y1, [o], t, col, false, 8); reveal(G, o, t - 0.7, t, mulc(col, 0.78), 8); hood(G, o, 0.22, t, 0.16, mulc(col, 1.06), 8); tracery(G, o, lights, t, col, 0);
    if (back) face(G, -w / 2, w / 2, y0, y1, [o], t - 0.75, mulc(col, 0.85), true, 8);
  }
  /** One face of a west tower, a storey of it: two bays between piers. x along -12..12, z out. */
  function towerFace(G, st, col, lod, r, side) {
    const T = [[0, 20, 0], [20, 44.5, 0.35], [44.5, 70, 0.9]][st], y0 = T[0], y1 = T[1], t = 0.35 - T[2];
    for (const k of [-1, 1]) {
      if (st === 0) { G.push(k * 3, 0, 0); bay(G, 6, 12, y1, { s: 0, w: 3.9, y0: 12.001, y1: 17.4, top: 'point' }, 4, t, col, lod, true); G.pop(); G.quad([k > 0 ? 6 : -12, 12, t], [k > 0 ? 12 : -6, 12, t], [k > 0 ? 12 : -6, y1, t], [k > 0 ? 6 : -12, y1, t], col); wimperg(G, k * 3, 15.6, 5.4, 7.4, t + 0.12, 0.3, col, lod); }
      else { G.push(k * 3.35, 0, 0); bay(G, 6.7, y0, y1, { s: 0, w: st === 1 ? 4.7 : 4.1, y0: y0 + (st === 1 ? 2.2 : 3.4), y1: y1 - (st === 1 ? 3.4 : 4.2), top: 'point' }, 4, t, col, lod, true); G.pop(); const a = k > 0 ? 6.7 : T[2] - 12, b = k > 0 ? 12 - T[2] : -6.7; G.quad([a, y0, t], [b, y0, t], [b, y1, t], [a, y1, t], col); if (lod < 2) G.quad([b, y0, t - 0.75], [a, y0, t - 0.75], [a, y1, t - 0.75], [b, y1, t - 0.75], mulc(col, 0.85)); }
      if (st > 0) wimperg(G, k * 3.35, y1 - (st === 1 ? 6.4 : 7), 6.0, st === 1 ? 8.6 : 9.2, t + 0.15, 0.35, col, lod);
      // the corner pier: wide, stepped, its own pinnacles at the storey's head
      const wp = 5.0 - st * 0.35, d = [2.0, 1.5, 1.0][st], q = 12 - T[2];
      G.push(0, y0, 0); buttress(G, k * (q - wp / 2 + 0.6), wp, t - 0.1, d, st === 0 ? [7, 14, y1 - y0] : [(y1 - y0) * 0.45, y1 - y0], col, lod); G.pop();
      if (!lod) for (const j of [-0.32, 0.32]) fialeWall(G, k * (q - wp / 2 + 0.6) + j * wp, y1 - 9.5, t + d * 0.72, wp * 0.3, 11, col);
      fiale(G, k * (q - wp / 2 + 0.6), y1 - 1, t + d * 0.35, wp * 0.42, st === 2 ? 15 : 9.5, col, lod);
    }
    G.push(0, y0, 0); buttress(G, 0, 1.9, t - 0.1, [1.5, 1.2, 0.9][st], [(y1 - y0) * 0.5, y1 - y0], col, lod); G.pop(); fiale(G, 0, y1 - 1.5, t + 0.6, 1.05, 9, col, lod);
    G.box(-12 + T[2], y1 - 0.5, t, 12 - T[2], y1, t + 0.45, mulc(col, 1.05), 1 | 16 | 32); parapet(G, [-12 + T[2], t + 0.3], [12 - T[2], t + 0.3], y1, 1.5, col, lod);
  }
  /** A slender blind pinnacle on a pier's face. */
  function fialeWall(G, s, y, t, w, h, col) { G.box(s - w / 2, y, t - 0.1, s + w / 2, y + h * 0.55, t + w * 0.6, col, 1 | 4 | 8); G.tri([s - w * 0.7, y + h * 0.5, t + w * 0.66], [s + w * 0.7, y + h * 0.5, t + w * 0.66], [s, y + h * 0.72, t + w * 0.66], mulc(col, 1.05)); G.push(s, 0, t + w * 0.2); G.frustum(0, 0, y + h * 0.55, y + h, w * 0.6, 0, 4, col, Math.PI / 4); G.pop(); }
  /** The octagon and the pierced spire of a west tower, about (x, z). */
  function spire(G, x, z, tip, col, lod, r) {
    const R0 = 9.6, y0 = 70, y1 = 100, c8 = Math.cos(Math.PI / 8), pt = (rad, i, y) => { const a = Math.PI / 8 + i * Math.PI / 4; return [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad]; };
    for (let i = 0; i < 8; i++) {
      const a = pt(R0, i, 0), b = pt(R0, i + 1, 0);   // clockwise seen from above with z down: the outside is right of a -> b ... turned below
      on(G, [b[0], b[2]], [a[0], a[2]], 0, L => { bay(G, L, y0, y1, { s: 0, w: 4.0, y0: y0 + 3, y1: y1 - 5, top: 'point' }, 2, 0, col, lod, true); wimperg(G, 0, y1 - 8, 5.6, 10.5, 0.15, 0.35, col, lod); if (!lod) G.box(-L / 2, y1 - 0.5, 0, L / 2, y1, 0.5, col, 1 | 16 | 32); parapet(G, [-L / 2, 0.3], [L / 2, 0.3], y1, 1.4, col, lod); });
      const c = pt(R0 + 0.45, i, 0); G.push(c[0], 0, c[2], -Math.PI / 8 - i * Math.PI / 4 + Math.PI / 2); G.box(-0.6, y0, -0.6, 0.6, y1 - 3, 0.7, col, 15); G.pop(); fiale(G, c[0], y1 - 4, c[2], 1.1, 12, col, lod);
    }
    // the four corner towers that carry the square into the octagon
    for (const k of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = x + k[0] * 9.2, Z = z + k[1] * 9.2; G.box(X - 1.5, y0 - 1, Z - 1.5, X + 1.5, y0 + 13, Z + 1.5, col, 15); if (!lod) for (let e = 0; e < 4; e++) { G.push(X, 0, Z, e * Math.PI / 2); G.quad([-0.8, y0 + 1.5, 1.52], [0.8, y0 + 1.5, 1.52], [0.8, y0 + 11, 1.52], [-0.8, y0 + 11, 1.52], mulc(col, 0.45)); G.box(-0.09, y0 + 1.5, 1.5, 0.09, y0 + 11, 1.66, col, 13); wimperg(G, 0, y0 + 10, 3.0, 5, 1.55, 0.2, col, 0); G.pop(); fiale(G, X + (e < 2 ? -1 : 1) * 1.5, y0 + 11.5, Z + (e % 3 ? 1 : -1) * 1.5, 0.7, 7, col, 0); } G.frustum(X, Z, y0 + 13, y0 + 27, 2.0, 0.12, 4, col, Math.PI / 4); if (!lod) for (let e = 0; e < 4; e++) { const t = Math.PI / 4 + e * Math.PI / 2; crockets(G, [X + Math.cos(t) * 2, y0 + 13, Z + Math.sin(t) * 2], [X, y0 + 27, Z], 7, 0.55, col, [Math.cos(t), 0, Math.sin(t)]); } finial(G, X, y0 + 26.3, Z, 1.2, col, lod); }
    // the spire: eight crocketed ribs, rings, and tracery between them you can see the sky through
    const sr = y => lerp(8.3, 0.75, (y - y1) / (tip - 8 - y1)), ys = tip - 8; if (lod > 1) { G.frustum(x, z, y1, ys, sr(y1), sr(ys), 8, mulc(col, 0.62), Math.PI / 8); finial(G, x, ys, z, 5.2, col, 1); return; }
    const tiers = 9, yt = i => y1 + (ys - y1) * (1 - Math.pow(1 - i / tiers, 1.25));
    for (let i = 0; i < 8; i++) { const A = pt(sr(y1), i, y1), B = pt(sr(ys), i, ys); G.bar(A, B, 0.62, 0.55, col, [Math.cos(Math.PI / 8 + i * Math.PI / 4), 0, Math.sin(Math.PI / 8 + i * Math.PI / 4)]); if (!lod) crockets(G, pt(sr(y1) + 0.25, i, y1), pt(sr(ys) + 0.2, i, ys), 24, 0.78, col, [Math.cos(Math.PI / 8 + i * Math.PI / 4), 0, Math.sin(Math.PI / 8 + i * Math.PI / 4)]); }
    for (let k = 0; k < tiers; k++) { const ya = yt(k), yb = yt(k + 1); for (let i = 0; i < 8; i++) { const a = pt(sr(ya), i, ya), b = pt(sr(ya), i + 1, ya), c = pt(sr(yb), i + 1, yb), d = pt(sr(yb), i, yb), m = [(a[0] + b[0] + c[0] + d[0]) / 4, (ya + yb) / 2, (a[2] + b[2] + c[2] + d[2]) / 4];
      G.bar(a, b, 0.32, 0.4, col); const w = Math.hypot(b[0] - a[0], b[2] - a[2]), X = [(b[0] - a[0]) / w, 0, (b[2] - a[2]) / w], up = [(d[0] + c[0] - a[0] - b[0]) / 2, yb - ya, (d[2] + c[2] - a[2] - b[2]) / 2], H = Math.hypot(up[0], up[1], up[2]), Y = up.map(v => v / H), Z = cross(X, Y);
      G.frame(m, X, Y, Z); const w2 = lerp(sr(ya), sr(yb), 0.5) * 0.765, r0 = Math.min(w2, H) * 0.36, n = lod ? 6 : 8; for (let q = 0; q < n; q++) { const s = q / n * TAU, u = (q + 1) / n * TAU, g = 0.11 + w2 * 0.018; G.sheet([[Math.cos(s) * r0, Math.sin(s) * r0, 0], [Math.cos(s) * (r0 + g), Math.sin(s) * (r0 + g), 0], [Math.cos(u) * (r0 + g), Math.sin(u) * (r0 + g), 0], [Math.cos(u) * r0, Math.sin(u) * r0, 0]], col); }
      const g2 = 0.08 + w2 * 0.012; for (const q of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p0 = [q[0] * r0 * 0.74, q[1] * r0 * 0.74], p1 = [q[0] * w2 / 2 * (q[1] < 0 ? 1.06 : 0.94), q[1] * H / 2]; const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, nx = -(p1[1] - p0[1]) / l * g2, ny = (p1[0] - p0[0]) / l * g2; G.sheet([[p0[0] - nx, p0[1] - ny, 0], [p0[0] + nx, p0[1] + ny, 0], [p1[0] + nx, p1[1] + ny, 0], [p1[0] - nx, p1[1] - ny, 0]], col); }
      if (w2 > 2.4) { G.sheet([[-g2, -r0, 0], [g2, -r0, 0], [g2, r0, 0], [-g2, r0, 0]], col); G.sheet([[-r0, -g2, 0], [r0, -g2, 0], [r0, g2, 0], [-r0, g2, 0]], col); } G.pop(); } }
    finial(G, x, ys - 0.4, z, 5.4, col, lod);
  }
  /** A portal: orders of archivolts stepping back into the wall, the tympanum, two leaves, saints in the jambs. */
  function portal(G, s, w, h, t, d, col, lod, leaf, ks) {
    ks = ks || 0.24; const n = lod ? 1 : 4, st = (w * ks) / n; for (let i = 0; i < n; i++) { const o = { s, w: w - i * 2 * st, y0: 0, y1: h - i * st * 1.3, top: 'point' }, o2 = { s, w: o.w - 2 * st, y0: 0, y1: o.y1 - st * 1.3, top: 'point' }, a = outline(o, 10), b = outline(o2, 10), t0 = t + d * (1 - i / n), t1 = t + d * (1 - (i + 1) / n), c = mulc(col, (0.98 - i * 0.06) * (G.lit === 1 ? 1 : 1.25));
      for (let k = 1; k < a.length; k++) { const p = a[k], q = a[(k + 1) % a.length], u = b[k], v = b[(k + 1) % b.length]; if (k === a.length - 1) { continue; } G.quad([p[0], p[1], t0], [q[0], q[1], t0], [q[0], q[1], t1 + (t0 - t1) * 0.35], [p[0], p[1], t1 + (t0 - t1) * 0.35], mulc(c, 0.85)); G.quad([p[0], p[1], t1 + (t0 - t1) * 0.35], [q[0], q[1], t1 + (t0 - t1) * 0.35], [v[0], v[1], t1], [u[0], u[1], t1], c); } const L = a[a.length - 1], F = a[0], l2 = b[b.length - 1], f2 = b[0]; G.quad([L[0], L[1], t0], [F[0], F[1], t0], [F[0], F[1], t1], [L[0], L[1], t1], mulc(c, 0.85)); G.quad([L[0], L[1], t1], [F[0], F[1], t1], [f2[0], f2[1], t1], [l2[0], l2[1], t1], c); }
    const wi = w - 2 * w * ks, hi = h - w * ks * 1.3, sp = hi - wi * 0.866, o = { s, w: wi, y0: 0, y1: hi, top: 'point' }, H = Math.min(sp, 4.6);
    const top = outline(o, 8).slice(2); for (let i = 0; i < top.length - 1; i++) G.tri([s, H, t + 0.02], [top[i][0], Math.max(H, top[i][1]), t + 0.02], [top[i + 1][0], Math.max(H, top[i + 1][1]), t + 0.02], mulc(col, 0.8)); G.quad([s - wi / 2, H, t + 0.02], [s + wi / 2, H, t + 0.02], [s + wi / 2, Math.max(H, sp), t + 0.02], [s - wi / 2, Math.max(H, sp), t + 0.02], mulc(col, 0.8));
    if (!lod) { for (let k = 1; k < 3; k++) { const y = lerp(H, hi, k / 3.1); G.box(s - wi * 0.42 * (1 - k * 0.22), y, t, s + wi * 0.42 * (1 - k * 0.22), y + 0.16, t + 0.22, col, 63); } if (leaf !== false) G.box(s - 0.35, 0, t - 0.1, s + 0.35, H, t + 0.45, col, 13); G.box(s - wi / 2, H - 0.35, t - 0.1, s + wi / 2, H, t + 0.3, mulc(col, 1.05), 1 | 16 | 32);
      const sk = kit('saint'); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const z = t + d * (0.14 + i * 0.22), x = s + q * (wi / 2 + w * ks * (0.12 + i * 0.22)); G.box(x - 0.3, 1.6, z - 0.3, x + 0.3, 2.3, z + 0.3, col, 63); if (sk) { G.push(x, 2.3, z, -q * 0.6, 1.15); G.piece(sk, mulc(col, 1.1)); G.pop(); } else { G.frustum(x, z, 2.3, 3.9, 0.3, 0.2, 6, mulc(col, 1.05)); G.frustum(x, z, 3.9, 4.3, 0.16, 0.1, 6, mulc(col, 1.05), 0, 1); } G.frustum(x, z, 4.7, 5.9, 0.36, 0.02, 4, col, Math.PI / 4, 2); } }
  }
  /** What the bombs left of a run of roof: `f(u, k)` says whether the panel at bay u, course k still lies there. */
  function gable2(G, a, b, half, y0, y1, bays, courses, col, r, lod, axis, key, a2, b2) {
    // a, b along the ridge; axis 'x' or 'z'; half the span; the panels of both slopes, the iron trusses under the gaps
    const P = (s, q, k) => { const w = half * (1 - k / courses) * q, y = lerp(y0, y1, k / courses); return axis === 'x' ? [s, y, G._c + w] : [G._c + w, y, s]; };
    const L = (b - a) / bays; for (let i = 0; i < bays; i++) for (const q of [-1, 1]) for (let k = 0; k < courses; k++) {
      const gone = r.ruin > 0 && hsh(i + key, k * 2 + (q > 0 ? 1 : 0), key, r.seed) < r.ruin * 0.62 && !lod, s0 = a + i * L, s1 = s0 + L;
      if (gone) continue; const p = [P(s0, q, k), P(s1, q, k), P(s1, q, k + 1), P(s0, q, k + 1)], c = mulc(col, 0.96 + hsh(i, k, q + key, 5) * 0.08), out = (axis === 'x') === (q > 0); G.poly(out ? p : p.slice().reverse(), c); if (!lod) G.poly(out ? p.slice().reverse() : p, mulc(c, 0.4)); }
    if (!lod) { for (let i = 0; i <= bays; i++) { const s = a + i * L; for (const q of [-1, 1]) { G.push(0, -0.75, 0); G.bar(P(s, q * 0.96, 0), P(s, q * 0.96, courses), 0.22, 0.3, COL.iron); G.bar(P(s, q * 0.9, courses * 0.33), P(s, -q * 0.2, courses * 0.33), 0.12, 0.14, COL.iron); G.pop(); } } G.push(0, -0.5, 0); for (let k = 1; k < courses; k++) for (const q of [-1, 1]) G.bar(P(a, q * 0.96, k), P(b, q * 0.96, k), 0.14, 0.16, COL.iron); G.pop(); }
    const rp = [P(a, 1, courses), P(b, 1, courses)]; G.bar([rp[0][0], y1 + 0.1, rp[0][2]], [rp[1][0], y1 + 0.1, rp[1][2]], 0.5, 0.5, mulc(col, 0.8));
  }
  /** A high wall of the main vessel (nave, choir, transept): bays of clerestory window and triforium, gablets, pinnacles. */
  function highWall(G, a, b, bays, col, lod, r) {
    on(G, a, b, 0, L => { const w = L / bays; for (let i = 0; i < bays; i++) { G.push(-L / 2 + (i + 0.5) * w, 0, 0); bay(G, w, 20.5, DOM.eave, { s: 0, w: w * 0.7, y0: 26.8, y1: 43.4, top: 'point' }, 4, 0, col, lod, true);
        if (!lod) { for (let k = 0; k < 4; k++) { const s = (k - 1.5) * w * 0.175; G.quad([s - w * 0.07, 21.8, 0.02], [s + w * 0.07, 21.8, 0.02], [s + w * 0.07, 25.2, 0.02], [s - w * 0.07, 25.2, 0.02], COL.glass); headRib(G, s, 25.2, w * 0.15, 0.08, 0.06, col, 3); } G.box(-w / 2, 26, 0, w / 2, 26.3, 0.2, col, 1 | 16 | 32); }
        wimperg(G, 0, 41.2, w * 0.84, 8.2, 0.15, 0.3, col, lod); G.pop(); if (i < bays) { fiale(G, -L / 2 + i * w, DOM.eave - 1, 0.35, 0.8, 7.5, col, lod); } }
      G.box(-L / 2, DOM.eave - 0.55, 0, L / 2, DOM.eave, 0.5, mulc(col, 1.05), 1 | 16 | 32); parapet(G, [-L / 2, 0.35], [L / 2, 0.35], DOM.eave, 1.35, col, lod); });
  }
  /** The pier towers and the two tiers of flying buttresses at x along a wall run north-south (dz the way to the vessel). */
  function flyers(G, x, zo, zi, zc, col, lod, w) {
    // zo the outer pier (on the aisle wall), zi the pier between the aisles, zc the vessel's wall
    const s = Math.sign(zc - zo), q = w || 1.3; const pier = (z, y0, y1, d, tip) => { G.box(x - q / 2, y0, z - d / 2, x + q / 2, y1, z + d / 2, col, 15); if (!lod) { for (const k of [-1, 1]) G.quad(k > 0 ? [x + q / 2 + 0.01, y0 + 1, z + d * 0.28] : [x - q / 2 - 0.01, y0 + 1, z - d * 0.28], k > 0 ? [x + q / 2 + 0.01, y0 + 1, z - d * 0.28] : [x - q / 2 - 0.01, y0 + 1, z + d * 0.28], k > 0 ? [x + q / 2 + 0.01, y1 - 2, z - d * 0.28] : [x - q / 2 - 0.01, y1 - 2, z + d * 0.28], k > 0 ? [x + q / 2 + 0.01, y1 - 2, z + d * 0.28] : [x - q / 2 - 0.01, y1 - 2, z - d * 0.28], mulc(col, 0.62)); fiale(G, x, y1 - 1.2, z - d * 0.28, q * 0.66, 6, col, 0); fiale(G, x, y1 - 1.2, z + d * 0.28, q * 0.66, 6, col, 0); } fiale(G, x, y1 - 0.4, z, q * 1.0, tip, col, lod); };
    pier(zo, 17, 32.5, 2.6, 11); pier(zi, 20, 37, 2.6, 13);
    flyer(G, x, 0.75, zo + s * 1.2, 26.2, zi - s * 1.2, 29.6, 1.0, col, lod); flyer(G, x, 0.75, zi + s * 1.2, 27.4, zc, 31.6, 1.05, col, lod); flyer(G, x, 0.75, zi + s * 1.2, 34.6, zc, 39.8, 1.05, col, lod); if (!lod) flyer(G, x, 0.7, zo + s * 1.2, 30.6, zi - s * 1.2, 33.8, 0.8, col, 0);
  }
  /** A low aisle roof between a wall head and the vessel. */
  const leanTo = (G, x0, x1, z0, z1, y0, y1, c) => { const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]]; G.poly(z1 < z0 ? p : p.reverse(), c); };

  const DOM_LIT = 1.6;
  function domParts(r, M) { return domParts1(r, M).map(p => [p[0], (G, lod) => { G.lit = p[0] === 'within' ? 1.15 : DOM_LIT; p[1](G, lod); G.lit = 1; }]); }
  function domParts1(r, M) {
    const c = COL.trachyte, cd = mulc(c, 0.92), A = DOM, rf = COL.lead;
    const west = (G, lod) => {
      for (const Z of [24, 60]) { const north = Z < 42, tip = north ? 157.38 : 157.31;
        for (let st = 0; st < 3; st++) {
          on(G, [0, Z - 12], [0, Z + 12], 0, () => towerFace(G, st, c, lod, r, 'w'));
          if (st || north) on(G, [24, Z - 12], [0, Z - 12], 0, () => towerFace(G, st, c, lod, r, 'n'));       // north
          if (st || !north) on(G, [0, Z + 12], [24, Z + 12], 0, () => towerFace(G, st, c, lod, r, 's'));       // south
          if (st) on(G, [24, Z + 12], [24, Z - 12], 0, () => towerFace(G, st, c, lod, r, 'e'));
        }
        G.quad([0, 70, Z + 12], [24, 70, Z + 12], [24, 70, Z - 12], [0, 70, Z - 12], cd); spire(G, 12, Z, tip, c, lod, r); }
      // the middle of the front: the great portal, the west window, the gable between the towers
      on(G, [0, 36], [0, 48], 0, () => { bay(G, 12, 20, 53, { s: 0, w: 8.6, y0: 23, y1: 48, top: 'point' }, 6, 0.25, c, lod, true); wimperg(G, 0, 51, 11.4, 17.5, 0.35, 0.5, c, lod, true); G.box(-6, 19.4, 0.2, 6, 20, 0.8, c, 1 | 16 | 32); parapet(G, [-6, 0.6], [6, 0.6], 20, 1.4, c, lod);
        portal(G, 0, 11, 15.5, 0.36, 2.1, c, lod, true, 0.11); wimperg(G, 0, 12.4, 11.6, 15.2, 2.2, 0.4, c, lod); for (const k of [-1, 1]) { fiale(G, k * 5.9, 9, 2.0, 1.2, 14.5, c, lod); G.box(k * 5.9 - 0.7, 0, 0.3, k * 5.9 + 0.7, 9.4, 2.7, c, 13); } });
      for (const q of [[33, 1], [51, -1]]) on(G, [0, q[0] - 3], [0, q[0] + 3], 0, () => { portal(G, 0, 5.2, 10.4, 0.36, 1.7, c, lod, false); wimperg(G, 0, 8.6, 5.8, 9.2, 1.75, 0.3, c, lod); });
      // the brick plug in the north tower's pier, where a bomb of 3 November 1943 bit it (27,500 bricks)
      on(G, [0, 12], [0, 16.6], 0, () => { for (let i = 0; i < (lod ? 1 : 6); i++) { const w = lod ? 2.5 : [2.0, 2.35, 2.3, 2.4, 2.1, 1.5][i], h = lod ? 9 : 1.6; G.box(-w, 5.5 + i * 1.6, 1.4, w * 0.92, 5.5 + i * 1.6 + h, 2.42, COL.brickP, 1 | 4 | 8 | 16 | 32); } });
      // the roof between the towers
      G.quad([0, 53, 48], [24, 53, 48], [24, 61, 42], [0, 61, 42], rf); G.quad([24, 53, 36], [0, 53, 36], [0, 61, 42], [24, 61, 42], rf);
    };
    const nave = (G, lod) => {
      for (const q of [-1, 1]) { const zc = 42 + q * 7.4, zo = 42 + q * 24.6, zi = 42 + q * 15.8; highWall(G, q > 0 ? [24, zc] : [60, zc], q > 0 ? [60, zc] : [24, zc], 6, c, lod, r); for (let i = 1; i < 6; i++) flyers(G, 24 + i * 6, zo, zi, zc, c, lod); leanTo(G, 24, 60, 42 + q * 24, zi, 20.3, 22.4, rf); leanTo(G, 24, 60, zi, zc, 20.6, 22.8, rf); G.box(24, 20, zi - 0.4, 60, 22, zi + 0.4, cd, 3 | 16); }
      G._c = 42; gable2(G, 24, 74, 7.7, 45.4, A.ridge, 8, 5, rf, r, lod, 'x', 3);
    };
    const choir = (G, lod) => {
      for (const q of [-1, 1]) { const zc = 42 + q * 7.4, zo = 42 + q * 24.6, zi = 42 + q * 15.8; highWall(G, q > 0 ? [102, zc] : [120.6, zc], q > 0 ? [120.6, zc] : [102, zc], 3, c, lod, r); for (let i = 1; i < 4; i++) flyers(G, 102 + i * 6.1, zo, zi, zc, c, lod); leanTo(G, 102, 121, 42 + q * 24, zi, 20.3, 22.4, rf); leanTo(G, 102, 121, zi, zc, 20.6, 22.8, rf); G.box(102, 20, zi - 0.4, 121, 22, zi + 0.4, cd, 3 | 16); }
      G._c = 42; gable2(G, 88, 121, 7.7, 45.4, A.ridge, 5, 5, rf, r, lod, 'x', 9);
      // the apse: seven sides, its roof a half cone, the flyers standing round it like spokes
      const X = A.cx, n = 7, pts = arcPts(X, 42, A.cr, -Math.PI / 2, Math.PI / 2, n);
      for (let i = 0; i < n; i++) { const a = pts[i + 1], b = pts[i]; on(G, a, b, 0, L => { bay(G, L, 20.5, 45, { s: 0, w: L * 0.7, y0: 26.8, y1: 43.4, top: 'point' }, 2, 0, c, lod, true); wimperg(G, 0, 41.2, L * 0.86, 7.4, 0.15, 0.3, c, lod); G.box(-L / 2, 44.4, 0, L / 2, 45, 0.5, c, 1 | 16 | 32); parapet(G, [-L / 2, 0.35], [L / 2, 0.35], 45, 1.35, c, lod); }); G.tri([b[0] + (b[0] - X) * 0.03, 45.4, b[1] + (b[1] - 42) * 0.03], [X, A.ridge, 42], [a[0] + (a[0] - X) * 0.03, 45.4, a[1] + (a[1] - 42) * 0.03].map(v => v), mulc(rf, 0.92 + (i & 1) * 0.1)); }
      finial(G, X, A.ridge - 0.3, 42, 3.2, COL.lead, lod);
      for (let i = 1; i < n; i++) { const t = -Math.PI / 2 + i / n * Math.PI; G.push(X, 0, 42, -t + Math.PI / 2); /* local +z looks outward along t */ flyersR(G, 23.6, 15.8, A.cr, c, lod); G.pop(); fiale(G, pts[i][0], 44, pts[i][1], 0.8, 7, c, lod); }
      for (const q of [-1, 1]) { const Z = 42 + q * 24; on(G, q > 0 ? [119.9, Z] : [123.4, Z], q > 0 ? [123.4, Z] : [119.9, Z], 0, L => { G.quad([-L / 2, 0, 0.3], [L / 2, 0, 0.3], [L / 2, 20, 0.3], [-L / 2, 20, 0.3], c); G.quad([L / 2, 0, -0.4], [-L / 2, 0, -0.4], [-L / 2, 20, -0.4], [L / 2, 20, -0.4], cd); }); }
      // the crown of chapels
      const m = 7; for (let i = 0; i < m; i++) { const t = -Math.PI / 2 + (i + 0.5) / m * Math.PI, px = X + Math.cos(t) * 17.4, pz = 42 + Math.sin(t) * 17.4; const q = arcPts(px, pz, 5.6, t - 1.75, t + 1.75, 5);
        for (let k = 0; k < 5; k++) { const a = q[k + 1], b = q[k]; on(G, a, b, 0, L => { if (lod) { G.quad([-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, 20, 0], [-L / 2, 20, 0], c); G.quad([-L * 0.3, 4.4, 0.05], [L * 0.3, 4.4, 0.05], [L * 0.3, 17, 0.05], [-L * 0.3, 17, 0.05], COL.glass); } else { bay(G, L, 0, 20, { s: 0, w: L * 0.62, y0: 4.2, y1: 17.6, top: 'point' }, 2, 0, c, 0, true); G.box(-L / 2, 0, 0, L / 2, 1.3, 0.25, c, 1 | 16); G.box(-L / 2, 19.5, 0, L / 2, 20, 0.4, c, 1 | 16 | 32); } parapet(G, [-L / 2, 0.25], [L / 2, 0.25], 20, 1.3, c, lod); });
          if (k && !lod) { const p = q[k]; G.push(p[0], 0, p[1], -Math.atan2(p[1] - pz, p[0] - px) + Math.PI / 2); buttress(G, 0, 0.9, 0, 1.3, [6.5, 13, 19], c, 0); G.pop(); fiale(G, p[0] + (p[0] - px) * 0.1, 18.4, p[1] + (p[1] - pz) * 0.1, 0.7, 6, c, 0); }
          G.tri([b[0], 20.4, b[1]], [px, 27, pz], [a[0], 20.4, a[1]], mulc(rf, 0.9 + (k & 1) * 0.12)); } G.poly([[q[0][0], 20.4, q[0][1]], [X + Math.cos(t) * 8, 22.8, 42 + Math.sin(t) * 8], [q[5][0], 20.4, q[5][1]]].reverse(), rf); }
    };
    const transept = (G, lod) => {
      for (const q of [-1, 1]) for (const X of [73.6, 88.4]) { const west = X < 81, z0 = q < 0 ? 0.5 : 49.4, z1 = q < 0 ? 34.6 : 83.5; highWall(G, west ? [X, z0] : [X, z1], west ? [X, z1] : [X, z0], 5, c, lod, r); const xo = west ? 60 : 102, zs = q < 0 ? [6, 12] : [72, 78];
        for (const z of zs) { G.push(0, 0, 0, west ? -Math.PI / 2 : Math.PI / 2); /* x -> z */ flyersT(G, X, xo, z, west, c, lod); G.pop(); } leanTo2(G, west ? xo : X, west ? X : xo, q < 0 ? 0.5 : 66, q < 0 ? 18 : 83.5, west ? 20.3 : 22.8, west ? 22.8 : 20.3, rf); }
      G._c = 81; gable2(G, 0.8, 42, 7.7, 45.4, A.ridge, 7, 5, rf, r, lod, 'z', 21); gable2(G, 42, 83.2, 7.7, 45.4, A.ridge, 7, 5, rf, r, lod, 'z', 33);
      for (const q of [[[102, 0], [60, 0]], [[60, 84], [102, 84]]]) on(G, q[0], q[1], 0, () => {
        const t = 0.35; bay(G, 15, 20, 47, { s: 0, w: 10.4, y0: 22.5, y1: 43.5, top: 'point' }, 6, t, c, lod, true); wimperg(G, 0, 46, 15.6, 23.9, t + 0.1, 0.5, c, lod, true); if (!lod) { circle(G, 0, 54.5, 2.5, 0.3, t + 0.4, c, 18); circle(G, 0, 54.5, 1.2, 0.2, t + 0.38, c, 12); for (let k = -3; k <= 3; k++) G.box(k * 1.6 - 0.12, 46.4, t + 0.1, k * 1.6 + 0.12, 51 - Math.abs(k) * 1.1, t + 0.4, c, 13); }
        portal(G, 0, 9.4, 14.4, t, 1.9, c, lod); wimperg(G, 0, 11.6, 10.4, 14.6, 2.0, 0.4, c, lod);
        for (const k of [-1, 1]) { portal(G, k * 12, 6.2, 11, t, 1.6, c, lod); wimperg(G, k * 12, 9.2, 7, 9.8, 1.7, 0.3, c, lod);
          for (const s of [[7.4, 2.2, 55], [16.4, 1.7, 33], [20.2, 2.0, 33]]) { G.push(k * s[0], 0, 0); buttress(G, 0, s[1], t - 0.1, 2.0, s[2] > 50 ? [12, 24, 36, 46] : [9, 20, 27], c, lod); fiale(G, 0, s[2] > 50 ? 44.5 : 25.5, 0.9, s[1] * 0.8, s[2] > 50 ? 20 : 13, c, lod); G.pop(); }
          G.push(k * 12, 0, 0); bay(G, 7.4, 20, 27.2, { s: 0, w: 4, y0: 20.8, y1: 26.4, top: 'point' }, 3, t, c, lod, true); G.pop(); G.box(k * 14.4 - 6.9, 26.8, t - 0.4, k * 14.4 + 6.9, 27.2, t + 0.5, c, 49); parapet(G, k > 0 ? [7.5, t + 0.3] : [-21, t + 0.3], k > 0 ? [21, t + 0.3] : [-7.5, t + 0.3], 27.2, 1.4, c, lod); }
        if (!lod) G.box(-21, 19.5, t, 21, 20, t + 0.5, c, 1 | 16 | 32); });
      // the fleche over the crossing
      const F = (y0, y1, a, b, col) => G.frustum(81, 42, y0, y1, a, b, 8, col, Math.PI / 8); F(57, 66, 4.7, 4.5, mulc(COL.lead, 0.9)); for (let i = 0; i < 8; i++) { const t = Math.PI / 8 + i * Math.PI / 4, X = 81 + Math.cos(t) * 4.1, Z = 42 + Math.sin(t) * 4.1; G.bar([X, 66, Z], [81 + Math.cos(t) * 3.6, 79, 42 + Math.sin(t) * 3.6], 0.55, 0.55, COL.lead); if (!lod) { fiale(G, 81 + Math.cos(t) * 4.6, 64, 42 + Math.sin(t) * 4.6, 0.5, 8, COL.lead, 0); fiale(G, 81 + Math.cos(t) * 3.9, 77.5, 42 + Math.sin(t) * 3.9, 0.45, 6.5, COL.lead, 0); const u = t + Math.PI / 4; G.push(81, 0, 42, -(t + u) / 2 + Math.PI / 2); wimperg(G, 0, 77.5, 2.9, 5, 3.45, 0.2, COL.lead, 0); G.pop(); } }
      F(66, 66.3, 4.7, 4.7, COL.lead); F(78.6, 79.4, 4.0, 3.9, COL.lead); F(79.4, 104.5, 3.4, 0.22, COL.lead); if (!lod) for (let i = 0; i < 8; i++) { const t = Math.PI / 8 + i * Math.PI / 4; crockets(G, [81 + Math.cos(t) * 3.4, 79.4, 42 + Math.sin(t) * 3.4], [81, 104.5, 42], 15, 0.5, COL.lead, [Math.cos(t), 0, Math.sin(t)]); } finial(G, 81, 103.6, 42, 3.4, COL.lead, lod);
    };
    /** …flyers in a frame whose +z looks outward (the apse's spokes). */
    function flyersR(G, zo, zi, zc, col, lod) { flyers(G, 0, zo, zi, zc, col, lod, 1.1); }
    /** …and the transept's, across x: one pier on the arm's outer wall, two tiers to the vessel. */
    function flyersT(G, xc, xo, z, west, col, lod) { // local frame: x' = +-z, z' = -+x
      const q = west ? 1 : -1, X = q * z, zo = -q * (xo + (west ? 0.6 : -0.6)), zc = -q * xc, s = Math.sign(zc - zo); G.box(X - 0.65, 17, Math.min(zo, zo + s * 2.4), X + 0.65, 33, Math.max(zo, zo + s * 2.4), col, 15); fiale(G, X, 32.6, zo + s * 1.2, 1.3, 11, col, lod); if (!lod) { fiale(G, X, 31.4, zo + s * 0.4, 0.8, 6, col, 0); fiale(G, X, 31.4, zo + s * 2.0, 0.8, 6, col, 0); } flyer(G, X, 0.75, zo + s * 2.2, 26.6, zc, 31.8, 1.1, col, lod); flyer(G, X, 0.75, zo + s * 2.2, 31.8, zc, 39.8, 1.1, col, lod); }
    function leanTo2(G, x0, x1, z0, z1, y0, y1, k) { G.quad([x0, y0, z1], [x1, y1, z1], [x1, y1, z0], [x0, y0, z0], k); }
    /** Inside: the piers of five aisles, the arcades, the vaults (some bays down), seen from the floor. */
    const within = (G, lod) => {
      if (lod) return; const s = mulc(COL.sand, 0.9), v = mulc(COL.lime, 0.82), pier = (x, z, R, h) => { G.frustum(x, z, 0, 0.7, R * 1.35, R * 1.2, 8, s); G.frustum(x, z, 0.7, h - 1, R, R, 8, s); G.frustum(x, z, h - 1, h, R, R * 1.45, 8, s); for (let i = 0; i < 4; i++) { const t = i * Math.PI / 2; G.frustum(x + Math.cos(t) * R, z + Math.sin(t) * R, 0.7, h - 0.8, R * 0.3, R * 0.3, 5, mulc(s, 1.06)); } };
      const arch = (x0, x1, z, y0, y1, w, axis) => { const n = 6, m = (x0 + x1) / 2, h = (x1 - x0) / 2; for (const q of [-1, 1]) for (let i = 0; i < n; i++) { const f = u => [m + q * h * (1 - Math.pow(u, 1.7)), lerp(y0, y1, Math.sin(u * Math.PI / 2))], a = f(i / n), b = f((i + 1) / n); for (const k of [-1, 1]) { const p = axis ? [[z + k * w, a[1], a[0]], [z + k * w, a[1] + 1, a[0]], [z + k * w, b[1] + 1, b[0]], [z + k * w, b[1], b[0]]] : [[a[0], a[1], z + k * w], [a[0], a[1] + 1, z + k * w], [b[0], b[1] + 1, z + k * w], [b[0], b[1], z + k * w]]; G.poly((q * k > 0) !== !!axis ? p.reverse() : p, s); } const p = axis ? [[z - w, a[1], a[0]], [z + w, a[1], a[0]], [z + w, b[1], b[0]], [z - w, b[1], b[0]]] : [[a[0], a[1], z + w], [a[0], a[1], z - w], [b[0], b[1], z - w], [b[0], b[1], z + w]]; G.poly(q > 0 ? p.reverse() : p, mulc(s, 0.85)); } };
      for (const R of [[24, 60, 6], [102, 120, 3]]) for (let i = 0; i <= R[2]; i++) { const x = R[0] + i * (R[1] - R[0]) / R[2]; for (const q of [-1, 1]) { pier(x, 42 + q * 7, 1.05, 14); pier(x, 42 + q * 15.8, 0.8, 11.5); if (i < R[2]) { const x1 = x + (R[1] - R[0]) / R[2]; arch(x, x1, 42 + q * 7, 14, 19.4, 0.6); arch(x, x1, 42 + q * 15.8, 11.5, 16.4, 0.45);
            // the vault of the vessel, bay by bay
            const down = r.ruin > 0 && hsh(i, R[0], 71, r.seed) < r.ruin * 0.8; if (q > 0 && !down) for (let k = 0; k < 8; k++) { const f = u => { const w = -1 + 2 * u; return [42 + w * 6.9, 29 + 14.3 * Math.pow(1 - Math.pow(Math.abs(w), 2.1), 0.62)]; }, a = f(k / 8), b = f((k + 1) / 8); G.quad([x, a[1], a[0]], [x1, a[1], a[0]], [x1, b[1], b[0]], [x, b[1], b[0]], v); if (!(k & 1)) G.bar([x, a[1] - 0.1, a[0]], [x, f((k + 2) / 8)[1] - 0.1, f((k + 2) / 8)[0]], 0.4, 0.4, s); }
            else if (q > 0) heap(G, (x + x1) / 2, 0, 42, 4.6, 1.15, mulc(s, 0.85), i * 31 + 7);
            { const zA = 42 + Math.min(q * 15.8, q * 24), zB = 42 + Math.max(q * 15.8, q * 24); G.quad([x, 16.6, zA], [x1, 16.6, zA], [x1, 16.6, zB], [x, 16.6, zB], v); } G.quad(q > 0 ? [x, 19.3, 42 + q * 7] : [x1, 19.3, 42 + q * 7], q > 0 ? [x1, 19.3, 42 + q * 7] : [x, 19.3, 42 + q * 7], q > 0 ? [x1, 17.2, 42 + q * 15.8] : [x, 17.2, 42 + q * 15.8], q > 0 ? [x, 17.2, 42 + q * 15.8] : [x1, 17.2, 42 + q * 15.8], v); } } }
      for (const X of [74, 88]) for (const q of [-1, 1]) for (let i = 1; i < 4; i++) pier(X, 42 + q * (7 + i * 8.3), 1.05, 14);
      for (let i = 0; i < 7; i++) { const t = -Math.PI / 2 + (i + 0.5) / 7 * Math.PI; pier(121 + Math.cos(t) * 7.2, 42 + Math.sin(t) * 7.2, 0.75, 14); }
      for (let i = 0; i < 7; i++) { const t = -Math.PI / 2 + (i + 0.5) / 7 * Math.PI, a = [121 + Math.cos(t - 0.225) * 21.2, 42 + Math.sin(t - 0.225) * 21.2], b = [121 + Math.cos(t + 0.225) * 21.2, 42 + Math.sin(t + 0.225) * 21.2]; on(G, a, b, 0, L => { face(G, -L / 2, L / 2, 0, 17, [{ s: 0, w: 2.6, y0: 4.2, y1: 15, top: 'point' }], 0, s, false, 6); }); G.poly([[121, 19, 42], [a[0], 17, a[1]], [b[0], 17, b[1]]], v); }
      // the high altar's steps
      G.box(112, 0.07, 37, 121, 0.45, 47, s, 31); G.box(115.5, 0.45, 40, 118.5, 1.5, 44, mulc(COL.renderW, 0.9), 31);
    };
    return [['west', west], ['nave', nave], ['choir', choir], ['transept', transept], ['within', within]];
  }
  /** A panel of the cathedral's lower wall (0-12 m), sliced out of the 20 m aisle bay. */
  function domSkin(G, p, lod, M) { G.lit = DOM_LIT; domSkin1(G, p, lod, M); G.lit = 1; }
  function domSkin1(G, p, lod, M) {
    if (p.u >= 20) return;                                          // the crown of chapels is drawn whole (`choir`)
    const c = M.wall, tower = p.u < 4, front = (p.e === 0 && p.v === 0) || (p.e === 2 && p.v === 13), t = 0.35, open = p.kind === K_WINDOW, ops = p.kind === K_DOOR ? [{ s: 0, w: 1.6, y0: 0, y1: 2.6, top: 'flat', foot: 0 }] : p.kind === K_ARCH ? [{ s: 0, w: 4.2, y0: 0, y1: 2.95, top: 'flat', foot: 0 }] : null;
    if (p.holes || p.kind === K_RUBBLE) { wall(G, p, { col: c, ic: M.inner, t1: t, win: PAIR(1.3, 0.2, 2.8) }, lod); }
    else if (open) { const w = tower ? 3.9 : 4.2, y0 = p.L === 1 ? 1.1 : 0, o = { s: 0, w, y0, y1: FL, top: 'flat' };
      if (lod > 1) { G.quad([-3, 0, t], [3, 0, t], [3, FL, t], [-3, FL, t], c); G.quad([-w / 2, y0, t + 0.04], [w / 2, y0, t + 0.04], [w / 2, FL, t + 0.04], [-w / 2, FL, t + 0.04], COL.glass); }
      else { G.quad([-3, 0, t], [-w / 2, 0, t], [-w / 2, FL, t], [-3, FL, t], c); G.quad([w / 2, 0, t], [3, 0, t], [3, FL, t], [w / 2, FL, t], c); if (y0) G.quad([-w / 2, 0, t], [w / 2, 0, t], [w / 2, y0, t], [-w / 2, y0, t], c); for (const k of [-1, 1]) { G.quad(k > 0 ? [w / 2, y0, t] : [-w / 2, y0, t - 0.7], k > 0 ? [w / 2, y0, t - 0.7] : [-w / 2, y0, t], k > 0 ? [w / 2, FL, t - 0.7] : [-w / 2, FL, t], k > 0 ? [w / 2, FL, t] : [-w / 2, FL, t - 0.7], mulc(c, 0.78)); G.box(k * (w / 2 + 0.11) - 0.11, y0, t, k * (w / 2 + 0.11) + 0.11, FL, t + 0.16, mulc(c, G.lit), 13); }
        if (y0) { G.quad([-w / 2, y0, t], [w / 2, y0, t], [w / 2, y0 + 0.35, t - 0.5], [-w / 2, y0 + 0.35, t - 0.5], mulc(c, 1.05)); } for (let i = 1; i < 4; i++) { const s = -w / 2 + i * w / 4, m = i === 2 ? 0.17 : 0.11; G.box(s - m, y0, t - 0.55, s + m, FL, t - 0.28, mulc(c, G.lit), 15); } if (!lod) G.box(-w / 2, 1.5, t - 0.46, w / 2, 1.57, t - 0.4, COL.iron, 3);
        if (!lod) for (let i = 0; i < 8; i++) if (hsh(p.seed, i, 3, 9) < 0.3) { const s = -w / 2 + (i % 4) * w / 4, yy = i > 3 ? 1.6 : Math.max(0.1, y0 + 0.4); G.sheet([[s + 0.15, yy, t - 0.43], [s + w / 4 - 0.15, yy, t - 0.43], [s + w / 4 - 0.15, yy + 1.2, t - 0.43], [s + 0.15, yy + 1.2, t - 0.43]], COL.glass); }
        G.quad([-w / 2, y0, t - 0.71], [-3, y0, t - 0.71], [-3, FL, t - 0.71], [-w / 2, FL, t - 0.71], M.inner); G.quad([3, y0, t - 0.71], [w / 2, y0, t - 0.71], [w / 2, FL, t - 0.71], [3, FL, t - 0.71], M.inner); if (y0) G.quad([3, 0, t - 0.71], [-3, 0, t - 0.71], [-3, y0, t - 0.71], [3, y0, t - 0.71], M.inner); } }
    else { face(G, -3, 3, 0, FL, lod > 1 ? null : ops, t, c); face(G, -3, 3, 0, FL, lod > 1 ? null : ops, t - 0.71, M.inner, true); if (ops) for (const o of ops) { if (lod > 1) G.quad([o.s - o.w / 2, 0, t + 0.03], [o.s + o.w / 2, 0, t + 0.03], [o.s + o.w / 2, o.y1, t + 0.03], [o.s - o.w / 2, o.y1, t + 0.03], COL.dark); else reveal(G, o, t - 0.7, t, mulc(c, 0.75)); } }
    if (p.L === 0 && !ops && !(p.holes & 15) && !lod) { G.box(-3, 0, t, 3, 1.1, t + 0.3, c, 1); G.quad([-3, 1.1, t + 0.3], [3, 1.1, t + 0.3], [3, 1.4, t], [-3, 1.4, t], mulc(c, 1.08)); }
    // the piers between the bays, half to each panel
    if (!tower && !front) { const d = p.L < 2 ? 2.1 : 1.75, h = 0.8; for (const k of [-1, 1]) { G.box(k > 0 ? 3 - h : -3, 0, t, k > 0 ? 3 : -3 + h, FL, t + d, c, 1 | (k > 0 ? 8 : 4)); if (!lod && p.L === 1) G.quad([k > 0 ? 3 - h - 0.05 : -3, FL - 0.02, t + 2.18], [k > 0 ? 3 : -3 + h + 0.05, FL - 0.02, t + 2.18], [k > 0 ? 3 : -3 + h + 0.05, FL + 0.5, t + 1.74], [k > 0 ? 3 - h - 0.05 : -3, FL + 0.5, t + 1.74], mulc(c, 1.1)); } }
  }
  /** 12 m to the parapet of the aisles: the window's head, the piers up to the roof. */
  function domAbove(G, p, lod, M) { G.lit = DOM_LIT; domAbove1(G, p, lod, M); G.lit = 1; }
  function domAbove1(G, p, lod, M) {
    if (p.u < 4 || p.u >= 20 || (p.e === 0 && p.v === 0) || (p.e === 2 && p.v === 13)) return; const c = M.wall, t = 0.35; G.push(0, FL, 0);
    bay(G, 6, 0, 8, { s: 0, w: 4.2, y0: 0.001, y1: 6.2, top: 'point' }, 4, t, c, lod, true); for (const k of [-1, 1]) G.box(k > 0 ? 2.2 : -3, 0, t, k > 0 ? 3 : -2.2, 6.4, t + 1.45, c, 1 | 16 | (k > 0 ? 8 : 4)); if (!lod) { wimperg(G, 0, 4.2, 5.2, 6.8, t + 0.1, 0.25, c, 0); fiale(G, 3, 5.6, t + 0.8, 0.9, 6, c, 0); } G.box(-3, 7.5, t, 3, 8, t + 0.45, mulc(c, 1.05), 1 | 16 | 32); parapet(G, [-3, t + 0.3], [3, t + 0.3], 8, 1.3, c, lod); G.pop();
  }
  // ======================================================================================= FRONTS, SHEDS AND BROKEN WALLS
  /** A STOREY OF A FRONT in the frame's plane, from -L/2 to L/2: `o.n` bays each with an opening { w, sill, head, top }.
   *  o: th the wall's thickness, frame a surround (its width), key a keystone, sillD a sill's depth, mull mullions, tran a
   *  transom's height, brick 0..1 how much of the opening was walled up (a firing slit left), gone(i) a bay fallen,
   *  line a string course at its head, col2 the inside's colour. */
  function storey(G, L, y0, y1, o, t, col, lod, r, key) {
    const n = o.n || Math.max(1, Math.round(L / (o.bay || 3))), b = L / n, th = o.th || 0.7, ic = o.col2 || mulc(col, 0.85), sd = r ? r.seed : 5, rnd = (i, k) => hsh(i, k, key || 0, sd);
    for (let i = 0; i < n; i++) {
      if (o.gone && o.gone(i, n)) continue; const c = -L / 2 + (i + 0.5) * b, op = o.w ? { s: 0, w: o.w, y0: y0 + (o.sill || 0), y1: y0 + o.head, top: o.top || 'flat' } : null; if (op && !o.sill) op.foot = op.y0;
      const blind = o.blind && o.blind(i, n); G.push(c, 0, 0);
      if (lod > 1) { G.quad([-b / 2, y0, t], [b / 2, y0, t], [b / 2, y1, t], [-b / 2, y1, t], col); if (op && !blind) { const k = op.top === 'flat' ? op.y1 : op.y1 - op.w * 0.2; G.quad([-op.w / 2, op.y0, t + 0.05], [op.w / 2, op.y0, t + 0.05], [op.w / 2, k, t + 0.05], [-op.w / 2, k, t + 0.05], o.dark || COL.dark); } if (o.back !== false) G.quad([b / 2, y0, t - th], [-b / 2, y0, t - th], [-b / 2, y1, t - th], [b / 2, y1, t - th], ic); G.pop(); continue; }
      const ops = op ? [op] : null, seg = lod ? 5 : 10; face(G, -b / 2, b / 2, y0, y1, ops, t, col, false, seg); if (o.back !== false) face(G, -b / 2, b / 2, y0, y1, ops, t - th, ic, true, seg); if (op) reveal(G, op, t - th, t, mulc(col, 0.8), seg);
      if (blind) G.quad([-op.w / 2, op.y0, t - 0.25], [op.w / 2, op.y0, t - 0.25], [op.w / 2, op.y1 - (op.top === 'flat' ? 0 : op.w * 0.15), t - 0.25], [-op.w / 2, op.y1 - (op.top === 'flat' ? 0 : op.w * 0.15), t - 0.25], mulc(col, 0.9));
      else if (op && !lod) {
        const wall = o.brick && rnd(i, 3) < o.brick;
        if (wall) { const bc = mulc(COL.brick, 0.95 + rnd(i, 4) * 0.2), ys = Math.min(op.y1 - 1.0, op.y0 + 1.25), h = op.top === 'flat' ? op.y1 : op.y1 - op.w * 0.32, q = Math.min(0.5, op.w * 0.2); G.box(-op.w / 2, op.y0, t - 0.5, op.w / 2, ys, t - 0.2, bc, 3 | 16); G.box(-op.w / 2, ys, t - 0.5, -q, ys + 0.7, t - 0.2, bc, 3 | 4); G.box(q, ys, t - 0.5, op.w / 2, ys + 0.7, t - 0.2, bc, 3 | 8); if (h > ys + 0.8) G.box(-op.w / 2, ys + 0.7, t - 0.5, op.w / 2, h, t - 0.2, bc, 3 | 32); }
        else if (o.mull) { const m = o.mm || 0.09, d = t - Math.min(0.3, th * 0.5), gone = o.glassy === undefined ? 0.45 : o.glassy; if (rnd(i, 5) < gone) { const hY = op.top === 'flat' ? op.y1 : op.y1 - op.w * 0.3; for (let k = 1; k < o.mull; k++) { const s = -op.w / 2 + k * op.w / o.mull; G.box(s - m / 2, op.y0, d - 0.06, s + m / 2, hY, d + 0.06, o.join || COL.woodD, 15); } if (o.tran) G.box(-op.w / 2, y0 + o.tran, d - 0.07, op.w / 2, y0 + o.tran + 0.12, d + 0.07, o.join || COL.woodD, 1 | 2 | 16 | 32); } }
        if (o.frame) hood(G, op, o.frame, t, o.proud || 0.12, o.trim || mulc(col, 1.12), seg);
        if (o.sillD && o.sill) G.box(-op.w / 2 - 0.2, op.y0 - 0.18, t - 0.1, op.w / 2 + 0.2, op.y0, t + o.sillD, o.trim || mulc(col, 1.12), 1 | 4 | 8 | 16 | 32);
        if (o.key) G.box(-0.2, op.y1 - 0.12, t, 0.2, op.y1 + 0.5, t + 0.24, o.trim || mulc(col, 1.12), 1 | 4 | 8 | 32);
        if (o.ped) { const w = op.w * 0.5 + 0.45, y = op.y1 + 0.28; G.box(-w, y, t, w, y + 0.18, t + 0.34, o.trim || mulc(col, 1.12), 1 | 4 | 8 | 16 | 32); if (o.ped === 2 ? (i & 1) : true) { G.tri([-w, y + 0.18, t + 0.3], [w, y + 0.18, t + 0.3], [0, y + 0.18 + w * 0.42, t + 0.3], o.trim || mulc(col, 1.12)); G.quad([-w, y + 0.18, t + 0.3], [0, y + 0.18 + w * 0.42, t + 0.3], [0, y + 0.18 + w * 0.42, t], [-w, y + 0.18, t], mulc(col, 1.2)); G.quad([0, y + 0.18 + w * 0.42, t + 0.3], [w, y + 0.18, t + 0.3], [w, y + 0.18, t], [0, y + 0.18 + w * 0.42, t], mulc(col, 1.2)); } }
      }
      if (o.pil) G.box(b / 2 - o.pil / 2, y0, t, b / 2 + o.pil / 2, y1, t + (o.pilD || 0.22), o.pcol || mulc(col, 1.06), 1 | 4 | 8);
      if (o.soot && !lod && op && rnd(i, 8) < o.soot) { const w = op.w * 0.42, y = op.y1 + (o.frame || 0) + 0.1; G.quad([-w, y, t + 0.012], [w, y, t + 0.012], [w * 0.6, Math.min(y1 - 0.05, y + 1.7), t + 0.012], [-w * 0.7, Math.min(y1 - 0.05, y + 1.5), t + 0.012], mulc(col, 0.42)); }
      G.pop();
    }
    if (o.line && !(o.gone)) G.box(-L / 2, y1 - 0.28, t, L / 2, y1, t + (o.lineD || 0.2), o.trim || mulc(col, 1.12), 1 | 16 | 32);
    else if (o.line) for (let i = 0; i < n; i++) if (!o.gone(i, n)) G.box(-L / 2 + i * b, y1 - 0.28, t, -L / 2 + (i + 1) * b, y1, t + (o.lineD || 0.2), o.trim || mulc(col, 1.12), 1 | 16 | 32 | 4 | 8);
  }
  /** A cornice on its brackets. */
  function cornice(G, L, y, t, h, d, col, lod, brk) { G.box(-L / 2 - d * 0.6, y + h * 0.55, t - 0.2, L / 2 + d * 0.6, y + h, t + d, col, 63 & ~2); G.box(-L / 2, y, t, L / 2, y + h * 0.55, t + d * 0.45, mulc(col, 0.95), 1 | 4 | 8 | 32); if (!lod && brk) { const n = Math.round(L / brk); for (let i = 0; i <= n; i++) { const s = -L / 2 + i * L / n; G.box(s - 0.13, y + h * 0.1, t + d * 0.4, s + 0.13, y + h * 0.55, t + d * 0.9, col, 1 | 4 | 8 | 32); } } }
  /** The top of a wall left standing: masonry broken off in steps, `hi` at most, falling away from where it holds. */
  function broken(G, L, y, t, th, hi, col, lod, r, key, prof) {
    const n = Math.max(2, Math.round(L / (lod ? 2.4 : 0.85))), d = L / n, H = i => { const u = clamp((i + 0.5) / n, 0, 1), a = prof ? prof(u) : 1; const c = hsh(Math.floor(i / 4), key, 3, r.seed) * 0.6 + hsh(Math.floor(i / 2), key, 4, r.seed) * 0.28 + hsh(i, key, 5, r.seed) * 0.12; return Math.max(0, a * hi * c); };
    for (let i = 0; i < n; i++) { const h = H(i), a = -L / 2 + i * d; if (h < 0.05) continue; G.box(a, y, t - th, a + d, y + h, t, col, 1 | 2 | 16 | (h > H(i - 1) || i === 0 ? 8 : 0) | (h > H(i + 1) || i === n - 1 ? 4 : 0)); }
  }
  /** A run of burnt roof: the bare rafters and purlins of a pitched frame, some down. Along x, z0 eaves to zr ridge. */
  function rafters(G, x0, x1, z0, y0, zr, y1, gap, col, r, key, w) { const n = Math.max(1, Math.round((x1 - x0) / gap)); for (let i = 0; i <= n; i++) { const h = hsh(i, key, 11, r.seed), x = x0 + (x1 - x0) * i / n; if (h < 0.28) continue; const k = h < 0.5 ? 0.35 + h : 1; G.bar([x, y0, z0], [x, lerp(y0, y1, k), lerp(z0, zr, k)], w || 0.18, (w || 0.18) * 1.3, col); } }
  /** A long bank of rubble against or below something: overlapping heaps along a run. */
  function bank(G, x0, x1, z, R, h, col, key) { const n = Math.max(1, Math.round((x1 - x0) / (R * 1.1))); for (let i = 0; i <= n; i++) heap(G, lerp(x0, x1, i / n) + (hsh(i, key, 61, 3) - 0.5) * R * 0.6, 0, z + (hsh(i, key, 62, 3) - 0.5) * R * 0.5, R * (0.75 + hsh(i, key, 63, 3) * 0.5), h * (0.55 + hsh(i, key, 64, 3) * 0.6), mulc(col, 0.85 + hsh(i, key, 65, 3) * 0.3), (key * 131 + i * 7) | 0); }
  Object.assign(L122.geo, { storey, cornice, broken, rafters, bank });

  // ------------------------------------------------------------------------------- COLOGNE MAIN STATION, March 1945
  /** The trusses of the great hall, origin at the middle of the rails' level: 64 m span, 24 m to the crown, 30 two-hinged
   *  lattice arches 8.5 m apart, the side halls (13.4 m) outside its columns; the glass gone, the iron standing. */
  const HBF = { L: 255, S: 32, H: 24, side: 13.4, n: 30 };
  const shedY = (u, S, H) => H * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u) / S, 2.55)), 0.6);
  function shedArch(G, x, S, H, d, lod, col, z0) {
    const n = lod > 1 ? 8 : lod ? 14 : 24, P = (i, k) => { const a = Math.PI * (1 - i / n), u = Math.cos(a), z = u * S; let y = shedY(z, S, H); const e = d * (0.75 + 0.55 * Math.abs(u)), nx = u * 0.9, ny = 0.45 + Math.sin(a) * 0.55, l = Math.hypot(nx, ny); return [x, y - k * e * ny / l + (k ? 0 : 0), (z0 || 0) + z - k * e * nx / l]; };
    for (let i = 0; i < n; i++) { const a = P(i, 0), b = P(i + 1, 0), c = P(i, 1), e = P(i + 1, 1);
      if (lod > 1) { G.sheet([a, b, e, c], col); continue; }
      G.bar(a, b, 0.42, 0.16, col, [1, 0, 0]); G.bar(c, e, 0.36, 0.14, col, [1, 0, 0]); if (!lod) { G.bar(i & 1 ? a : c, i & 1 ? e : b, 0.13, 0.13, col, [1, 0, 0]); G.bar(a, c, 0.12, 0.12, col, [1, 0, 0]); } else G.sheet([a, i & 1 ? e : b, i & 1 ? e : b, c].slice(0, 2).concat([[x, (i & 1 ? e : b)[1] - 0.12, (i & 1 ? e : b)[2]], [x, a[1] - 0.12, a[2]]]), col); }
  }
  function shedPart(G, lod, k0, k1, r, front) {
    const h = HBF, x = i => -h.L / 2 + i * h.L / h.n, c = COL.iron, c2 = mulc(COL.rust, 0.95), end = h.n;
    for (let i = k0; i <= k1; i++) { const X = x(i); shedArch(G, X, h.S, h.H, 1.75, lod, i & 1 ? c : c2, 0);
      if (i < k1 || i === end) for (const q of [-1, 1]) { const Z = q * (h.S + h.side / 2); shedArch(G, X, h.side / 2, 8.6, 0.6, lod ? 2 : 1, c, Z); G.box(X - 0.28, -0.1, q * h.S - 0.28, X + 0.28, 8.8, q * h.S + 0.28, c, lod > 1 ? 5 | 8 : 15); if (!lod) G.box(X - 0.45, 0, q * h.S - 0.45, X + 0.45, 0.9, q * h.S + 0.45, COL.sandD, 31); } }
    // purlins and the glazing bars that held the glass, bay by bay; some sheets of the roof still up near the crown
    const m = lod > 1 ? 7 : lod ? 11 : 17; for (let i = k0; i < k1; i++) { const a = x(i), b = x(i + 1); for (let j = 0; j <= m; j++) { const t = Math.PI * (1 - (j + 0.5) / (m + 1)), z = Math.cos(t) * h.S * 0.995, y = shedY(z, h.S, h.H) + 0.12; if (lod > 1) G.sheet([[a, y, z], [b, y, z], [b, y - 0.35, z], [a, y - 0.35, z]], c); else G.bar([a, y, z], [b, y, z], 0.16, 0.24, c, [0, 1, 0]);
        const w = hsh(i, j, 7, r.seed), t2 = Math.PI * (1 - (j + 1.5) / (m + 1)), z2 = Math.cos(t2) * h.S * 0.995, y2 = shedY(z2, h.S, h.H) + 0.12; if (j < m && Math.abs(z + z2) / 2 < 25 && w < 0.13) { const g = mulc(COL.zinc, 0.55 + w * 2); G.sheet([[a, y + 0.1, z], [b, y + 0.1, z], [b, y2 + 0.1, z2], [a, y2 + 0.1, z2]], g); }
        else if (j < m && !lod && w > 0.3) for (let g = 1; g < 4; g++) { const X = lerp(a, b, g / 4); G.bar([X, y + 0.05, z], [X, y2 + 0.05, z2], 0.07, 0.07, c2); } } }
    // the ends: an apron of iron and glass hung under the first and last arch, its panes out
    for (const e of [0, end]) if ((e === k0 && k0 === 0) || (e === k1 && k1 === end)) { const X = x(e) + (e ? 0.3 : -0.3), nn = lod > 1 ? 7 : lod ? 15 : 27; for (let i = 1; i < nn; i++) { const z = -h.S + 2 * h.S * i / nn, y = shedY(z, h.S, h.H) - 0.4, y0 = Math.max(7.2, y * 0.42); if (y > y0 + 0.4) G.bar([X, y0, z], [X, y, z], 0.14, 0.2, c, [1, 0, 0]); } for (const y of lod > 1 ? [7.2, 16] : [7.2, 10, 13, 16, 19]) { const z = h.S * Math.pow(1 - Math.pow((y + 0.4) / h.H, 1 / 0.6), 1 / 2.55); G.bar([X, y, -z], [X, y, z], 0.16, 0.24, c, [1, 0, 0]); } if (!lod) for (let i = 0; i < 40; i++) { const z = (hsh(i, e, 1, 7) - 0.5) * 2 * h.S * 0.9, y = 7.6 + hsh(i, e, 2, 7) * 12; if (y < shedY(z, h.S, h.H) - 2.5) G.sheet([[X, y, z], [X, y, z + 1.8], [X, y + 1.6 + hsh(i, e, 3, 7), z + 1.7], [X, y + 2.2, z + 0.2]], mulc(COL.zinc, 0.45)); } }
    if (lod > 1) { G.quad([x(k0), 0.06, h.S + h.side], [x(k1), 0.06, h.S + h.side], [x(k1), 0.06, -h.S - h.side], [x(k0), 0.06, -h.S - h.side], mulc(COL.concD, 0.36)); return; }
    platforms(G, x(k0), x(k1), lod, r, k0);
  }
  /** Platforms and rails at the rails' level, from x0 to x1: ten tracks between them, a truck or two burnt out on theirs. */
  function platforms(G, x0, x1, lod, r, key) {
    const W = HBF.S + HBF.side, P = [-41, -26.5, -12, 2.5, 17, 31.5, 43]; G.quad([x0, 0.05, W], [x1, 0.05, W], [x1, 0.05, -W], [x0, 0.05, -W], mulc(COL.dust, 0.32));
    for (const z of P) { const w = Math.abs(z) > 40 ? 3.2 : 6.2; G.box(x0, 0.05, z - w / 2, x1, 0.42, z + w / 2, { c: mulc(COL.concD, 0.6), top: mulc(COL.concD, 0.42) }, 1 | 2 | 16); }
    if (lod) return; for (let i = 0; i < P.length - 1; i++) { const a = P[i] + (Math.abs(P[i]) > 40 ? 1.6 : 3.1), b = P[i + 1] - (Math.abs(P[i + 1]) > 40 ? 1.6 : 3.1); for (const f of [0.28, 0.72]) { const z = lerp(a, b, f); if (hsh(i, f * 10, key, r.seed) < 0.12) continue; for (const q of [-0.72, 0.72]) G.box(x0, 0.05, z + q - 0.04, x1, 0.2, z + q + 0.04, COL.rust, 1 | 2 | 16); } }
  }
  /** The canopies beyond the hall's end, toward the bridge: a line of posts under two wings of bare purlins each platform. */
  function canopies(G, lod, r) {
    const x0 = -HBF.L / 2 - 105, x1 = -HBF.L / 2 - 1; for (const z of [-26.5, -12, 2.5, 17, 31.5]) { const a = x0 + hsh(z | 0, 1, 2, r.seed) * 24, n = Math.round((x1 - a) / 9); for (let i = 0; i <= n; i++) { const X = lerp(a, x1, i / n), h = hsh(i, z | 0, 5, r.seed); if (h < 0.12) continue; G.box(X - 0.16, 0.4, z - 0.16, X + 0.16, 4.3, z + 0.16, COL.iron, 15); if (lod < 2) for (const q of [-1, 1]) G.bar([X, 4.0, z], [X, 4.9, z + q * 3.9], 0.14, 0.26, COL.iron); if (i < n) for (const q of [-1, 1]) { const g = hsh(i, q + 3, z | 0, r.seed), X2 = lerp(a, x1, (i + 1) / n), p = [[X, 4.1, z], [X2, 4.1, z], [X2, 5.0, z + q * 4], [X, 5.0, z + q * 4]]; if (g < 0.42) G.sheet(p, mulc(COL.zinc, 0.7 + g * 0.5)); else if (lod < 2) for (const f of [0.33, 0.66, 1]) G.bar([X, lerp(4.1, 5, f), z + q * 4 * f], [X2, lerp(4.1, 5, f), z + q * 4 * f], 0.1, 0.14, COL.woodD); } } }
    platforms(G, x0 - 4, -HBF.L / 2, lod, r, 77);
  }
  /** The station's front, Frentzen's sandstone: the entrance hall under its great arched window between two turrets, long
   *  wings of arches, the clock tower; the roofs burnt off, one wing's end down. Faces -z; s runs to the right of a man
   *  before it. */
  function hbfFront(G, lod, r, xm, zf, depth) {
    const c = COL.sand, ic = mulc(COL.brick, 0.95), tr = mulc(COL.sand, 1.16), th = 0.75;
    // the wings: [middle, length]; the right one's end has come down
    for (const w of [[-46, 52, 0], [46, 52, 1]]) {
      const gone = (i, n) => w[2] === 1 && i > n - 3, gone2 = (i, n) => w[2] === 1 ? i > n - 5 : i < 1;
      on(G, [xm - w[0] + w[1] / 2, zf], [xm - w[0] - w[1] / 2, zf], 0, L => {
        storey(G, L, 0, 6.4, { n: 10, w: 3.3, head: 5.1, sill: w[2] ? 0.01 : 0.01, top: 'round', th, frame: 0.35, key: 1, trim: tr, line: 1, lineD: 0.35, col2: ic, mull: 3, tran: 3.2, soot: 0.6, gone }, 0, c, lod, r, 31 + w[2]);
        storey(G, L, 6.4, 12.4, { n: 20, w: 1.35, sill: 1.35, head: 4.6, top: 'round', th: 0.6, frame: 0.22, sillD: 0.22, trim: tr, col2: ic, mull: 2, tran: 3.0, soot: 0.5, gone: (i, n) => gone2(i >> 1, n >> 1) }, 0, c, lod, r, 41 + w[2]);
        const l0 = w[2] ? -L / 2 : -L / 2 + 5.2, l1 = w[2] ? L / 2 - 26 : L / 2; G.push((l0 + l1) / 2, 0, 0); cornice(G, l1 - l0, 12.4, 0, 1.1, 0.8, tr, lod, 1.3); broken(G, l1 - l0, 13.5, 0.1, 0.5, 1.6, c, lod, r, 51 + w[2]); G.pop(); if (w[2]) { G.push(L / 2 - 20.8, 0, 0); broken(G, 10.4, 6.4, 0, th, 5.6, c, lod, r, 57, u => 1.2 - u); G.pop(); } });
      // the back wall toward the tracks and the cross walls
      on(G, [xm - w[0] - w[1] / 2, zf + depth], [xm - w[0] + w[1] / 2, zf + depth], 0, L => { storey(G, L, 0, 12.4, { n: 10, w: 2.2, sill: 7.6, head: 11, top: 'seg', th: 0.6, col2: ic, gone: (i, n) => w[2] === 1 && i < 2 }, 0, ic, lod, r, 61); });
      if (lod < 2) for (const e of [0.18, 0.42, 0.66, 0.9]) { const X = xm - w[0] + w[1] / 2 - w[1] * e; if (w[2] === 1 && e > 0.8) continue; on(G, [X, zf + 0.5], [X, zf + depth - 0.5], 0, L => { G.box(-L / 2, 0, -0.2, L / 2, 9 + hsh(e * 100, w[2], 4, r.seed) * 3, 0.2, ic, 1 | 2 | 16); }); }
      if (!lod) { rafters(G, xm - w[0] - w[1] / 2 + 2, xm - w[0] + w[1] / 2 - 2, zf + 1, 12.6, zf + depth / 2, 19.5, 2.2, COL.char, r, 71 + w[2]); rafters(G, xm - w[0] - w[1] / 2 + 2, xm - w[0] + w[1] / 2 - 2, zf + depth - 1, 12.6, zf + depth / 2, 19.5, 2.2, COL.char, r, 73 + w[2]); }
    }
    bank(G, xm - 74, xm - 60, zf - 1.5, 3.4, 2.3, mulc(c, 0.85), 81); if (lod < 2) { bank(G, xm - 73, xm - 58, zf + 8, 4, 2.4, mixc(c, COL.brick, 0.35), 82); bank(G, xm - 56, xm + 60, zf - 1.2, 1.7, 0.7, mulc(c, 0.8), 83); }
    // the entrance hall
    on(G, [xm + 20, zf - 3], [xm - 20, zf - 3], 0, L => {
      storey(G, 24, 0, 6.8, { n: 3, w: 4.6, sill: 0.01, head: 5.6, top: 'round', th: 1, frame: 0.5, key: 1, trim: tr, col2: ic }, 0, c, lod, r, 91); storey(G, 24, 6.8, 22, { n: 1, w: 17.5, sill: 1.6, head: 12.4, top: 'round', th: 1, frame: 0.8, key: 1, trim: tr, col2: ic, mull: 7, mm: 0.42, tran: 5.2, join: tr, glassy: 1 }, 0, c, lod, r, 92); G.box(-12, 6.5, 0, 12, 6.9, 0.5, tr, 49);
      for (const k of [-1, 1]) { G.push(k * 16, 0, 0); storey(G, 8, 0, 6.8, { n: 1, w: 2.6, sill: 1.2, head: 5, top: 'round', th: 1, frame: 0.35, trim: tr, col2: ic }, 0.9, c, lod, r, 93); storey(G, 8, 6.8, 14, { n: 1, w: 2.4, sill: 1.6, head: 5.4, top: 'round', th: 1, frame: 0.35, trim: tr, col2: ic, sillD: 0.3 }, 0.9, c, lod, r, 94); storey(G, 8, 14, 22, { n: 2, w: 1.4, sill: 2, head: 5.6, top: 'round', th: 1, frame: 0.25, trim: tr, col2: ic }, 0.9, c, lod, r, 95); G.box(-4, 0, -7, 4, 25.5, 0.89, c, 4 | 8); G.box(-4, 22, -7, 4, 25.5, 0.89, c, 3); cornice(G, 8, 21.4, 0.9, 0.9, 0.6, tr, lod, 1); cornice(G, 8, 25, 0.9, 0.8, 0.6, tr, lod, 1);
        // the turrets' helms: one stands, of one the ribs are left
        const y = 25.8; if (k < 0) { G.push(0, 0, -3); G.frustum(0, 0, y, y + 8.5, 5.2, 0.4, 4, COL.slate, Math.PI / 4); finial(G, 0, y + 8.2, 0, 1.4, COL.copper, lod); G.pop(); } else if (lod < 2) for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2; G.bar([Math.cos(t) * 5.1, y, -3 + Math.sin(t) * 5.1], [0, y + 8.5, -3], 0.26, 0.3, COL.char); } G.pop(); }
      cornice(G, 24, 22, 0, 1.3, 0.9, tr, lod, 1.3); G.push(0, 0, 0); G.tri([-12, 23.3, 0.1], [12, 23.3, 0.1], [0, 29.2, 0.1], c); G.tri([12, 23.3, -0.8], [-12, 23.3, -0.8], [0, 29.2, -0.8], ic); G.pop(); });
    on(G, [xm - 20, zf + depth], [xm + 20, zf + depth], 0, L => storey(G, L, 0, 20, { n: 5, w: 5, sill: 0.01, head: 7, top: 'round', th: 1, col2: ic }, 0, ic, lod, r, 96)); for (const k of [-1, 1]) on(G, k > 0 ? [xm + 20, zf + depth] : [xm - 20, zf - 3], k > 0 ? [xm + 20, zf - 3] : [xm - 20, zf + depth], 0, L => { G.quad([-L / 2, 12.4, 0], [L / 2, 12.4, 0], [L / 2, 21, 0], [-L / 2, 21, 0], c); G.quad([L / 2, 0, -0.8], [-L / 2, 0, -0.8], [-L / 2, 21, -0.8], [L / 2, 21, -0.8], ic); });
    if (lod < 2) { for (let i = 0; i <= 8; i++) { const X = xm - 19 + i * 4.75; if (hsh(i, 5, 5, r.seed) < 0.2) continue; for (const q of [[zf - 2, 1], [zf + depth - 1, -1]]) G.bar([X, 21.5, q[0]], [X, 31.5, zf + depth / 2 - 1.5], 0.24, 0.34, COL.iron); } G.bar([xm - 19, 31.5, zf + depth / 2 - 1.5], [xm + 14, 31.5, zf + depth / 2 - 1.5], 0.3, 0.34, COL.iron); }
    // the clock tower, by the entrance's left hand
    const tx = xm + 25, tz = zf + 4.2, a = 4; for (let e = 0; e < 4; e++) { G.push(tx, 0, tz, e * Math.PI / 2); storey(G, 8, 0, 14, { n: 1, w: 1.5, sill: 8, head: 11.4, top: 'round', th: 0.8, frame: 0.25, trim: tr, back: false }, a, c, lod, r, 97 + e); storey(G, 8, 14, 27, { n: 1, w: 1.3, sill: 3, head: 9, top: 'round', th: 0.8, frame: 0.22, trim: tr, back: false }, a, c, lod, r, 101 + e); storey(G, 8, 27, 36, { n: 2, w: 1.6, sill: 5.2, head: 8.4, top: 'round', th: 0.8, frame: 0.2, trim: tr }, a, c, lod, r, 105 + e); G.push(0, 0, 0); cornice(G, 8, 13.4, a, 0.6, 0.35, tr, lod); cornice(G, 8, 26.6, a, 0.7, 0.5, tr, lod, 1); cornice(G, 8, 36, a, 1.0, 0.8, tr, lod, 1); circle(G, 0, 29.6, 1.62, 0.26, a + 0.16, tr, lod ? 10 : 20); G.pop(); if (lod < 2) { const n = 18; for (let i = 0; i < n; i++) { const p = i / n * TAU, q = (i + 1) / n * TAU; G.tri([0, 29.6, a + 0.08], [Math.cos(p) * 1.4, 29.6 + Math.sin(p) * 1.4, a + 0.08], [Math.cos(q) * 1.4, 29.6 + Math.sin(q) * 1.4, a + 0.08], COL.renderW); } if (!lod) { G.bar([0, 29.6, a + 0.14], [0.55, 30.2, a + 0.14], 0.12, 0.05, COL.dark, [0, 0, 1]); G.bar([0, 29.6, a + 0.14], [-0.2, 28.4, a + 0.14], 0.09, 0.05, COL.dark, [0, 0, 1]); } } G.pop(); }
    if (lod < 2) for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2; G.bar([tx + Math.cos(t) * 5.4, 37, tz + Math.sin(t) * 5.4], [tx, 48, tz], 0.24, 0.3, COL.char); if (!lod) for (const f of [0.35, 0.68]) { const u = t + Math.PI / 2, R = 5.4 * (1 - f); G.bar([tx + Math.cos(t) * R, lerp(37, 48, f), tz + Math.sin(t) * R], [tx + Math.cos(u) * R, lerp(37, 48, f), tz + Math.sin(u) * R], 0.16, 0.16, COL.char); } }
  }
  function hbfParts(r, M) {
    const D = r.D, X = D.w * CELL / 2, Z = r.drawOnly ? D.d * CELL / 2 : 69, up = r.opts.tracks === undefined ? 6 : +r.opts.tracks, out = [];
    for (let k = 0; k < 5; k++) out.push(['shed' + k, (G, lod) => { G.push(X, up, Z); shedPart(G, lod, k * 6, k * 6 + 6, r); G.pop(); }]);
    if (r.drawOnly) { out.push(['canopies', (G, lod) => { G.push(X, up, Z); canopies(G, lod, r); G.pop(); }]); out.push(['front', (G, lod) => { G.push(X, 0, Z); hbfFront(G, lod, r, -20.7, -73, 26); G.pop(); }]); }
    return out;
  }
  // --------------------------------------------------------------- THE HOHENZOLLERN BRIDGE, blown on 6 March 1945
  // Three bridges side by side (two for the railway, one for the road and the trams), each of three trussed arches with
  // their decks slung between them: 118.88, 167.75 and 122.56 m. y 0 is the water. The charges took the two river piers: the
  // shore arches tipped into the Rhine nearly whole, the middle span lay in the stream a wreck (rheinische-industriekultur.de:
  // "kippten die uferseitigen Boegen nur wenig beschaedigt in den Rhein"; they were lifted back for the bridge of 1948).
  const HZ = { x0: 5.4, spans: [118.88, 167.75, 122.56], w: 7.6, off: [-10.4, 0, 10.4] };
  /** The arch over one span, its feet at the deck's ends: heights over the deck of the lower and upper chord. */
  const archLo = (t, L) => 4 * L * 0.148 * t * (1 - t) - 1.2, archHi = (t, L) => archLo(t, L) + 7.6 - 3.0 * Math.sin(t * Math.PI);
  /** One of the three bridges over one span from t0 to t1 of it, in a frame: x along from the span's west end, y 0 the deck.
   *  `torn` ends bristle. */
  function archSpan(G, L, t0, t1, lod, col, r, key) {
    const n = Math.max(2, Math.round((lod > 1 ? 9 : lod ? 14 : 22) * (t1 - t0) * L / 150)), w = HZ.w / 2, c2 = mulc(col, 0.8), rst = COL.rust;
    for (const s of [-1, 1]) {
      const z = s * w, P = (i, f) => { const t = lerp(t0, t1, i / n); return [t * L, f(t, L), z]; };
      for (let i = 0; i < n; i++) { const a = P(i, archLo), b = P(i + 1, archLo), c = P(i, archHi), d = P(i + 1, archHi), k = mixc(col, rst, hsh(i, s + 3, key, r.seed) * 0.55);
        if (lod > 1) { const S = (u, v, g) => G.sheet([[u[0], u[1] - g, z], [v[0], v[1] - g, z], [v[0], v[1] + g, z], [u[0], u[1] + g, z]], c2), V = (u, v, g) => G.sheet([[u[0] - g, u[1], z], [u[0] + g, u[1], z], [v[0] + g, v[1], z], [v[0] - g, v[1], z]], c2); S(a, b, 0.45); S(c, d, 0.42); V(a, c, 0.25); V(i & 1 ? a : c, i & 1 ? d : b, 0.22); G.sheet([[a[0], -1.3, z], [b[0], -1.3, z], [b[0], 0.3, z], [a[0], 0.3, z]], col); if (a[1] > 0.6) V([a[0], 0], a, 0.14); continue; }
        G.bar(a, b, 0.62, 0.75, k, [0, 0, 1]); G.bar(c, d, 0.62, 0.7, k, [0, 0, 1]); G.bar(a, c, 0.34, 0.4, col, [0, 0, 1]); G.bar(i / n < 0.5 ? c : a, i / n < 0.5 ? b : d, 0.3, 0.4, col, [0, 0, 1]);
        // the hangers and the deck's edge girder
        if (a[1] > 0.6 && hsh(i, s, key + 9, r.seed) > 0.12) G.bar([a[0], 0, z], [a[0], a[1], z], 0.2, 0.26, c2, [0, 0, 1]); G.bar([a[0], -0.5, z], [b[0], -0.5, z], 0.36, 1.7, k);
        if (!lod) for (const f of [0.33, 0.66]) { const X = lerp(a[0], b[0], f), ya = lerp(a[1], b[1], f), yb = lerp(c[1], d[1], f); G.bar([X, ya, z], [X, yb, z], 0.14, 0.16, c2, [0, 0, 1]); }
      }
    }
    // the deck: cross girders, stringers, plating torn off in places; the bracing between the arches
    for (let i = 0; i <= n; i++) { const t = lerp(t0, t1, i / n), X = t * L, h = hsh(i, 4, key, r.seed); if (lod < 2) G.bar([X, -0.6, -w], [X, -0.6, w], 0.35, 1.0, c2); if (lod < 2 && archHi(t, L) > 9 && (i & 1)) { G.bar([X, archHi(t, L), -w], [X, archHi(t, L), w], 0.4, 0.5, col); if (i + 2 <= n) { const t2 = lerp(t0, t1, (i + 2) / n); if (!lod) { G.bar([X, archHi(t, L), -w], [t2 * L, archHi(t2, L), w], 0.22, 0.26, c2); G.bar([X, archHi(t, L), w], [t2 * L, archHi(t2, L), -w], 0.22, 0.26, c2); } } }
      if (i < n && h > (lod > 1 ? 0 : 0.22)) { const X2 = lerp(t0, t1, (i + 1) / n) * L; G.box(X, -0.25, -w + 0.3, X2, 0, w - 0.3, { c: c2, top: mulc(COL.concD, 0.55) }, 16 | 32 | (lod ? 0 : 3)); if (!lod) for (const q of [-2.2, -0.75, 0.75, 2.2]) G.box(X, 0, q - 0.06, X2, 0.2, q + 0.06, rst, 1 | 2 | 16); } }
    if (!lod) for (const e of [[t0, -1], [t1, 1]]) if (e[0] > 0.02 && e[0] < 0.98) for (let i = 0; i < 9; i++) { const X = e[0] * L, s = i & 1 ? 1 : -1, y = i % 3 === 0 ? -0.5 : i % 3 === 1 ? archLo(e[0], L) : archHi(e[0], L); G.bar([X, y, s * w], [X + e[1] * (1 + hsh(i, 5, key, 3) * 3.5), y + (hsh(i, 6, key, 3) - 0.6) * 3.4, s * w + (hsh(i, 7, key, 3) - 0.5) * 2.6], 0.3, 0.12, rst); }
  }
  /** A piece of a span laid from one point to another: its deck's end at t0 at A, running toward B, rolled by `roll`. */
  function lay3(G, L, t0, t1, A, B, roll, lod, col, r, key) {
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(d[0], d[1], d[2]), X = d.map(v => v / l); let Z = cross(X, [0, 1, 0]); const zl = Math.hypot(Z[0], Z[1], Z[2]); Z = Z.map(v => v / zl); let Y = cross(Z, X); const c = Math.cos(roll), s = Math.sin(roll), Y2 = Y.map((v, i) => v * c + Z[i] * s), Z2 = Z.map((v, i) => v * c - Y[i] * s);
    G.frame([A[0] - X[0] * t0 * L, A[1] - X[1] * t0 * L, A[2] - X[2] * t0 * L], X, Y2, Z2); archSpan(G, L, t0, t1, lod, col, r, key); G.pop();
  }
  /** A river pier: basalt and tuff, a cutwater up- and downstream, its head smashed by the charge. */
  function pier(G, x, h, lod, r, key) {
    const c = mulc(COL.tuff, 0.56), n = lod > 1 ? 4 : 8, hw = 5.2, z0 = 0.5, z1 = 35.5, ring = (k, y) => { const p = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + i / n * Math.PI; p.push([x + Math.sin(t) * hw * k, y, z1 + Math.cos(t) * hw * 1.1 * k]); } for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + i / n * Math.PI; p.push([x + Math.sin(t) * hw * k, y, z0 + Math.cos(t) * hw * 1.1 * k]); } return p; };
    const lv = [[1.12, -6], [1.07, -0.1], [1.06, 1.0], [1, 1.4], [0.95, h - 1.4], [1.05, h - 1.1], [1.05, h]]; for (let i = 0; i < lv.length - 1; i++) { const a = ring(lv[i][0], lv[i][1]), b = ring(lv[i + 1][0], lv[i + 1][1]), m = a.length; for (let k = 0; k < m; k++) G.quad(a[k], a[(k + 1) % m], b[(k + 1) % m], b[k], i ? mulc(c, i === 5 ? 1.15 : i < 3 ? 0.62 : 1) : COL.deep); }
    const t = ring(1.05, h); for (let k = 1; k < t.length - 1; k++) G.tri(t[0], t[k], t[k + 1], mulc(c, 0.8)); if (lod > 1) return;
    for (let i = 0; i < 5; i++) heap(G, x + (hsh(i, key, 1, 3) - 0.5) * 6, h - 0.1, 3 + i * 7.5, 3.0, 1.8 + hsh(i, key, 2, 3) * 1.6, mulc(c, 0.9), key * 7 + i);
  }
  function hohenParts(r) {
    const h = r.deck, S = HZ.spans, X0 = HZ.x0, X1 = X0 + S[0], X2 = X1 + S[1], X3 = X2 + S[2], c = COL.steel, mid = 18, out = [];
    out.push(['west', (G, lod) => HZ.off.forEach((o, k) => { const j = q => hsh(k, q, 71, r.seed); lay3(G, S[0], 0, 0.93 + j(1) * 0.06, [X0, h - 0.4, mid + o], [X1 - 5 + j(2) * 3, -3.2 - j(3) * 4, mid + o + (j(4) - 0.5) * 5], (j(5) - 0.5) * 0.14, lod, c, r, 11 + k); })]);
    // the middle span lay in the stream in pieces, its lattice twisted, some of it on its side, most of it under water
    const wreck = (G, lod, a, b, key) => HZ.off.forEach((o, k) => { const L = S[1], n = 2; for (let i = 0; i < n; i++) { const j = q => hsh(k * 5 + i, q, key, r.seed), t0 = lerp(a, b, i / n) + 0.012, t1 = lerp(a, b, (i + 1) / n) - 0.012 - j(1) * 0.03, tm = (t0 + t1) / 2, y = -archLo(tm, L) + lerp(-5.5, 3.5, j(2)), p = (j(3) - 0.5) * 9, z = mid + o + (j(4) - 0.5) * 7; lay3(G, L, t0, t1, [X1 + t0 * L + (j(5) - 0.5) * 5, y + p, z + (j(6) - 0.5) * 7], [X1 + t1 * L + (j(5) - 0.5) * 5, y - p, z - (j(6) - 0.5) * 7], (j(7) - 0.5) * 1.5, lod, c, r, key + k * 3 + i); } });
    out.push(['midw', (G, lod) => wreck(G, lod, 0.03, 0.5, 73)]); out.push(['mide', (G, lod) => wreck(G, lod, 0.5, 0.97, 79)]);
    out.push(['east', (G, lod) => HZ.off.forEach((o, k) => { const j = q => hsh(k, q, 83, r.seed); lay3(G, S[2], 0.03 + j(1) * 0.05, 1, [X2 + 5.5 + j(2) * 3, -2.5 - j(3) * 5, mid + o + (j(4) - 0.5) * 5], [X3, h - 0.4, mid + o], (j(5) - 0.5) * 0.14, lod, c, r, 41 + k); })]);
    out.push(['piers', (G, lod) => { pier(G, X1, 2.6, lod, r, 5); pier(G, X2, 3.4, lod, r, 6); }]);
    for (const e of [0, 1]) out.push([e ? 'gatee' : 'gatew', (G, lod) => { G.push(e ? 420 : 0, 0, 0); gate(G, e ? -1 : 1, h, lod, r); G.pop(); }]);
    return out;
  }
  /** The abutment and its gate at one end: `q` +1 at the west bank (the river to the east). x 0 the outer edge of the plan. */
  function gate(G, q, h, lod, r) {
    const c = COL.tuff, d = mulc(c, 0.86), X = v => q * v, bx = (a, b, y0, y1, z0, z1, k, f) => { const x0 = Math.min(X(a), X(b)), x1 = Math.max(X(a), X(b)); G.box(x0, y0, z0, x1, y1, z1, k, f); };
    // the abutment, down to the bed, its face to the river; the deck's end broken off on it
    bx(-1, 5.6, -7, h - 1.0, 0, 36, d, 63 & ~32); if (!lod) for (let i = 0; i < 6; i++) bx(5.6, 6.0, -7, h - 2.2, 1 + i * 6.4, 2.6 + i * 6.4, c, 63); bx(-1, 6.1, h - 1.0, h - 0.4, -0.4, 36.4, mulc(c, 1.12), 63);
    // two arches over the tracks and one over the road, from tower to tower, a crenellated walk on them
    const z0 = 0.2, z1 = 35.8, y1 = h + 13.4, t = 1.6, on2 = f => on(G, q > 0 ? [X(-6), z1] : [X(-6), z0], q > 0 ? [X(-6), z0] : [X(-6), z1], 0, f), ops = [-12, 0, 12].map(s => ({ s, w: 9.0, y0: h - 0.6, y1: h + 9.6, top: 'round', foot: h - 0.6 }));
    for (const s of [0, 1]) { on(G, (q > 0) === !!s ? [X(-6 + (s ? t : -t) * 1), z0] : [X(-6 + (s ? t : -t)), z1], (q > 0) === !!s ? [X(-6 + (s ? t : -t)), z1] : [X(-6 + (s ? t : -t)), z0], 0, L => { if (lod > 1) { G.quad([-L / 2, h + 7, 0], [L / 2, h + 7, 0], [L / 2, y1, 0], [-L / 2, y1, 0], c); for (const o of [-18, -6, 6, 18]) G.quad([o - 1.6, h - 1, 0], [o + 1.6, h - 1, 0], [o + 1.6, h + 7, 0], [o - 1.6, h + 7, 0], c); } else { face(G, -L / 2, L / 2, h - 0.6, y1, ops, 0, c, false, 10); for (const o of ops) { hood(G, o, 0.7, 0, 0.22, mulc(c, 1.12), 10); reveal(G, o, -t, 0, d, 10); } G.box(-L / 2, y1 - 1.7, 0, L / 2, y1 - 1.35, 0.35, mulc(c, 1.12), 1 | 16 | 32); const m = 24; for (let i = 0; i < m; i++) if (!(i & 1)) G.box(-L / 2 + i * L / m, y1, -0.5, -L / 2 + (i + 1) * L / m, y1 + 1.0, 0, c, 31); } }); }
    bx(-6 - t, -6 + t, y1 - 0.01, y1, z0, z1, mulc(c, 0.8), 16);
    // the emperor on his horse, on a pedestal each side of the way out over the river
    for (const z of [3.2, 32.8]) { bx(1.4, 5.0, h - 0.6, h + 4.6, z - 1.5, z + 1.5, c, 31); bx(1.1, 5.3, h + 4.2, h + 4.8, z - 1.8, z + 1.8, mulc(c, 1.12), 63); const k = kit('rider'); if (k) { G.push(X(3.2), h + 4.8, z, q > 0 ? Math.PI / 2 : -Math.PI / 2, 1.9); G.piece(k, COL.bronze); G.pop(); } else if (lod < 2) { G.box(X(3.2) - 1.6, h + 6.4, z - 0.45, X(3.2) + 1.6, h + 7.9, z + 0.45, COL.bronze, 63); for (const a of [-1.2, 1.2]) for (const b of [-0.3, 0.3]) G.box(X(3.2) + a - 0.15, h + 4.8, z + b - 0.15, X(3.2) + a + 0.15, h + 6.4, z + b + 0.15, COL.bronze, 15); G.box(X(3.2) - 0.35, h + 7.9, z - 0.35, X(3.2) + 0.35, h + 9.8, z + 0.35, COL.bronze, 31); } }
  }
  /** One of the four towers: a 12 m square of tuff four storeys high for the wall grid, eleven metres more over it, a parapet
   *  on corbels and a steep slated roof, burnt off three of them. */
  function towerSkin(G, p, lod, M) {
    const o = { col: M.wall, ic: M.inner, t1: 0.4, win: PAIR(1.05, 0.9, 2.5, 'round') }; wall(G, p, o, lod); if (lod || p.kind === K_RUBBLE) return; const t = 0.4;
    if (p.L === 0) { G.box(-3, 0, t, 3, 1.0, t + 0.25, M.trim, 1); G.quad([-3, 1.0, t + 0.25], [3, 1.0, t + 0.25], [3, 1.25, t], [-3, 1.25, t], M.trim); } if (p.kind === K_WINDOW && !p.holes) for (const q of o.win) hood(G, q, 0.22, t, 0.1, M.trim, 8);
    const s = p.run.i === 0 ? -1 : 1; for (let i = 0; i < 3; i++) G.box(s > 0 ? 3.0 - (i & 1 ? 0.55 : 0.9) : -3.4, i * 1.0 + 0.04, t, s > 0 ? 3.4 : -3.0 + (i & 1 ? 0.55 : 0.9), i * 1.0 + 0.96, t + 0.14, mulc(M.trim, 0.96), 1 | 4 | 8 | 16 | 32);
  }
  function towerParts(r, M) {
    const c = M.wall, k = Math.floor(hsh(r.x0, r.z0, 3, 1) * 4); return [['top', (G, lod) => {
      for (let e = 0; e < 4; e++) { G.push(6, 0, 6, e * Math.PI / 2); storey(G, 12, 12, 17, { n: 4, w: 1.1, sill: 1.4, head: 3.4, top: 'round', th: 0.9, frame: 0.2, trim: M.trim, line: 1 }, 6.4, c, lod, r, 201 + e); storey(G, 12, 17, 21.4, { n: 6, w: 0.9, sill: 1.2, head: 3.2, top: 'round', th: 0.9, frame: 0.16, trim: M.trim }, 6.4, c, lod, r, 211 + e); if (!lod) { for (let i = 0; i < 12; i++) G.box(-5.9 + i * 1.07 - 0.2, 20.7, 6.4, -5.9 + i * 1.07 + 0.2, 21.6, 6.95, M.trim, 13 | 32); } G.box(-7, 21.5, 6.2, 7, 22.0, 7.0, M.trim, 1 | 16 | 32); G.box(-7, 22, 6.55, 7, 22.7, 7.0, c, 1 | 2 | 16); for (let i = 0; i < 7; i++) G.box(-7 + i * 2, 22.7, 6.55, -5.8 + i * 2, 23.6, 7.0, c, 31); G.pop(); }
      G.quad([0, 21.6, 12], [12, 21.6, 12], [12, 21.6, 0], [0, 21.6, 0], mulc(COL.concD, 0.7));
      if (r.ruin < 0.2 || k === 0) { G.frustum(6, 6, 22, 31.5, 8.2, 0.6, 4, COL.slate, Math.PI / 4); finial(G, 6, 31.2, 6, 1.6, COL.copper, lod); } else if (lod < 2) { for (let i = 0; i < 4; i++) { const t = Math.PI / 4 + i * Math.PI / 2, u = t + Math.PI / 2; G.bar([6 + Math.cos(t) * 8, 22, 6 + Math.sin(t) * 8], [6, 31.5, 6], 0.28, 0.34, COL.char); if (!lod) for (const f of [0.3, 0.6]) { const R = 8 * (1 - f); G.bar([6 + Math.cos(t) * R, lerp(22, 31.5, f), 6 + Math.sin(t) * R], [6 + Math.cos(u) * R, lerp(22, 31.5, f), 6 + Math.sin(u) * R], 0.18, 0.18, COL.char); } } }
    }]];
  }
  // --------------------------------------------------------------------------------- GROSS ST. MARTIN, March 1945
  // x 0 the west front .. 48 the east conch, z 0..36, the crossing 24-36 x 12-24. Its tower (75 m to the cross) had lost
  // its helm in 1942; the raids of early 1945 brought down the nave's vaults, the south conch's front and two turrets.
  /** A round of Romanesque wall from angle a0 to a1 about (cx, cz): blind arcade, windows, dwarf gallery, eaves. */
  function conch(G, cx, cz, R, a0, a1, n, H, c, tr, lod, r, key, hurt) {
    const pts = arcPts(cx, cz, R, a0, a1, n); for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, down = hurt ? hurt(u) : 1, top = H * down; if (top < 1) continue; const a = pts[i + 1], b = pts[i];
      on(G, a, b, 0, L => { const th = 1.0, full = down > 0.999, o = { n: 1, th, col2: mulc(c, 0.8), trim: tr };
        const y1 = Math.min(6.6, top); storey(G, L, 0, y1, Object.assign({}, o, y1 > 5.6 ? { w: L * 0.74, sill: 1.2, head: 5.6, top: 'round', blind: () => true, frame: 0.14 } : {}), 0, c, lod, r, key); G.box(-L / 2 - 0.02, 0, 0, L / 2 + 0.02, 0.9, 0.22, tr, 1 | 16);
        if (top > 6.6) { const y2 = Math.min(13.6, top); storey(G, L, 6.6, y2, Object.assign({}, o, y2 > 13 ? { w: i & 1 ? L * 0.5 : L * 0.7, sill: 1.1, head: 5.7, top: 'round', blind: () => !(i & 1), frame: 0.2, mull: 2 } : {}), 0, c, lod, r, key + 1); G.box(-L / 2 - 0.03, 6.4, 0, L / 2 + 0.03, 6.8, 0.25, tr, 1 | 16 | 32); }
        if (top > 16.8) { if (lod > 1) G.quad([-L / 2, 13.6, 0], [L / 2, 13.6, 0], [L / 2, 17, 0], [-L / 2, 17, 0], mulc(c, 0.75)); else { storey(G, L, 13.6, 17, { n: 3, w: L / 3 - 0.24, sill: 0.75, head: 2.7, top: 'round', th: 0.35, back: false }, 0, c, lod ? 1 : 0, r, key + 2); G.quad([-L / 2, 13.6, -1.1], [L / 2, 13.6, -1.1], [L / 2, 17, -1.1], [-L / 2, 17, -1.1], mulc(c, 0.35)); G.quad([L / 2, 13.6, -1.15], [-L / 2, 13.6, -1.15], [-L / 2, 17, -1.15], [L / 2, 17, -1.15], mulc(c, 0.7)); if (!lod) for (let k = 0; k < 3; k++) { const s = -L / 2 + (k + 0) * L / 3; G.push(s, 0, 0.02); G.frustum(0, 0, 14.4, 15.8, 0.11, 0.1, 6, tr); G.pop(); } } G.box(-L / 2 - 0.05, 13.4, 0, L / 2 + 0.05, 13.7, 0.25, tr, 1 | 16 | 32); G.box(-L / 2 - 0.08, 16.9, -1.1, L / 2 + 0.08, 17.5, 0.55, tr, 1 | 2 | 16 | 32); }
        else broken(G, L, top, 0, th, 2.6, c, lod, r, key + 7 + i); });
      const p = b, t = Math.atan2(p[1] - cz, p[0] - cx); if (i && lod < 2 && down > 0.4) { G.push(p[0], 0, p[1], -t + Math.PI / 2); G.box(-0.32, 0, -0.1, 0.32, Math.min(13.4, top), 0.3, tr, 1 | 4 | 8); G.pop(); }
    }
    return pts;
  }
  function martinParts(r, M) {
    const c = COL.tuff, tr = mulc(COL.tuff, 1.16), bs = mulc(COL.tuff, 0.7), cx = 30, cz = 18, hf = 6.6;
    const tower = (G, lod) => {
      // the shaft over the crossing: three storeys of blind arcade and paired windows, then nothing but broken wall
      const faces = [[0, 1], [1, 0.62], [2, 0.8], [3, 0.95]];
      for (const f of faces) { G.push(cx, 0, cz, -f[0] * Math.PI / 2); const L = 2 * hf, z = hf, o = { th: 1.5, col2: mulc(c, 0.75), trim: tr };
        storey(G, L, 16.5, 25, Object.assign({ n: 3, w: 2.9, sill: 1.2, head: 7.1, top: 'round', blind: () => true, frame: 0.2, line: 1, lineD: 0.3 }, o), z, c, lod, r, 301 + f[0]);
        storey(G, L, 25, 33.5, Object.assign({ n: 3, w: 2.0, sill: 1.6, head: 6.6, top: 'round', frame: 0.28, mull: 2, line: 1, lineD: 0.3 }, o), z, c, lod, r, 311 + f[0]);
        if (f[1] > 0.7) { storey(G, L, 33.5, 41.5, Object.assign({ n: 3, w: 2.0, sill: 1.4, head: 6.2, top: 'round', frame: 0.28, gone: (i, n) => f[1] < 0.9 && i === 2 }, o), z, c, lod, r, 321 + f[0]); if (f[1] > 0.9) broken(G, L, 41.5, z, 1.5, 6.5, c, lod, r, 331 + f[0]); else { G.push(-L / 6, 0, 0); broken(G, L * 0.667, 41.5, z, 1.5, 4, c, lod, r, 335, u => 1 - u * 0.8); G.pop(); G.push(L / 3, 0, 0); broken(G, L / 3, 33.5, z, 1.5, 5, c, lod, r, 336); G.pop(); } }
        else broken(G, L, 33.5, z, 1.5, 7, c, lod, r, 341 + f[0]);
        for (const k of [-1, 1]) G.box(k * (L / 2 - 0.6) - 0.6, 16.5, z, k * (L / 2 - 0.6) + 0.6, f[1] > 0.9 ? 41.5 : 33.5, z + 0.32, tr, 1 | 4 | 8); G.pop(); }
      // the four stair turrets at its corners: two stand to their galleries, two are snapped
      for (const t of [[-1, -1, 46, 1], [1, -1, 48.5, 1], [1, 1, 31, 0], [-1, 1, 37.5, 0]]) { const X = cx + t[0] * 7.4, Z = cz + t[1] * 7.4, R = 2.35, n = 8;
        for (let i = 0; i < n; i++) { const a = arcPts(X, Z, R, (i + 1) / n * TAU, i / n * TAU, 1); on(G, a[0], a[1], 0, L => { let y = 0; for (const y1 of [17, 25, 33, 41, 49]) { const e = Math.min(y1, t[2]); if (e <= y) break; storey(G, L, y, e, e - y > 7 ? { n: 1, w: 0.55, sill: 3.4, head: 5.6, top: 'round', th: 0.55, blind: () => !!((i + y1) & 1), back: false } : { n: 1, th: 0.55, back: false }, 0, c, lod > 1 ? 2 : lod, r, 351); if (e === y1) G.box(-L / 2 - 0.05, e - 0.35, 0, L / 2 + 0.05, e, 0.18, tr, 1 | 16 | 32); y = e; } if (!t[3]) broken(G, L, t[2], 0, 0.55, 2.4, c, lod, r, 361 + i); }); }
        if (t[3]) { G.ring(X, Z, t[2], t[2] + 0.6, R + 0.2, R + 0.35, 8, tr, 0); G.frustum(X, Z, t[2] + 0.6, t[2] + 1.4, R + 0.3, R - 0.2, 8, mulc(c, 0.8), 0, 1); if (lod < 2) for (let i = 0; i < 8; i++) { if (hsh(i, t[2], 1, r.seed) < 0.35) continue; const a = i / 8 * TAU; G.bar([X + Math.cos(a) * 2, t[2] + 1.2, Z + Math.sin(a) * 2], [X, t[2] + 8, Z], 0.16, 0.2, COL.char); } } else G.frustum(X, Z, t[2] - 3, t[2] - 2.9, R - 0.4, R - 0.4, 8, COL.dark, 0, 1); }
      // the crossing's piers and the arches between them, seen from the nave
      if (lod < 2) for (const k of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = cx + k[0] * 5.6, Z = cz + k[1] * 5.6; G.box(X - 1.3, 0, Z - 1.3, X + 1.3, 11.6, Z + 1.3, mulc(c, 0.85), 15); G.box(X - 1.5, 11.3, Z - 1.5, X + 1.5, 11.9, Z + 1.5, tr, 63); }
      for (let e = 0; e < 4; e++) { G.push(cx, 0, cz, e * Math.PI / 2); for (const b of [0, 1]) face(G, -6.6, 6.6, 11.9, 17, [{ s: 0, w: 8.4, y0: 11.9, y1: 16.2, top: 'round' }], b ? 6.5 : 5.1, mulc(c, 0.85), !b, lod ? 4 : 10); reveal(G, { s: 0, w: 8.4, y0: 11.9, y1: 16.2, top: 'round', foot: 11.9 }, 5.1, 6.5, mulc(c, 0.75), lod ? 4 : 10); G.pop(); }
    };
    const arms = (G, lod) => {
      const N = conch(G, cx, 9.4, 7.2, -Math.PI, 0, 8, 17.5, c, tr, lod, r, 401); const E = conch(G, 38.6, cz, 7.2, -Math.PI / 2, Math.PI / 2, 8, 17.5, c, tr, lod, r, 421, u => u > 0.72 ? 0.52 : 1);
      conch(G, cx, 26.6, 7.2, 0, Math.PI, 8, 17.5, c, tr, lod, r, 441, u => u < 0.3 ? 0.86 : u < 0.62 ? 0.16 : u < 0.76 ? 0.4 : 0.7);
      // the straight bays between the conches and the crossing
      for (const q of [[[cx - 7.2, 9.4], [cx - 7.2, 12.4]].reverse(), [[cx + 7.2, 9.4], [cx + 7.2, 12.4]], [[cx + 7.2, 23.6], [cx + 7.2, 26.6]], [[cx - 7.2, 26.6], [cx - 7.2, 23.6]].reverse(), [[36.6, cz - 7.2], [38.6, cz - 7.2]].reverse(), [[36.6, cz + 7.2], [38.6, cz + 7.2]]]) { const f = q[0][0] === q[1][0] ? (q[0][0] < cx ? [q[0][1] < q[1][1] ? q[0] : q[1], q[0][1] < q[1][1] ? q[1] : q[0]] : [q[0][1] > q[1][1] ? q[0] : q[1], q[0][1] > q[1][1] ? q[1] : q[0]]) : (q[0][1] < cz ? [q[0][0] > q[1][0] ? q[0] : q[1], q[0][0] > q[1][0] ? q[1] : q[0]] : [q[0][0] < q[1][0] ? q[0] : q[1], q[0][0] < q[1][0] ? q[1] : q[0]]); on(G, f[0], f[1], 0, L => { storey(G, L, 0, 17.5, { n: 1, th: 1, col2: mulc(c, 0.8) }, 0, c, lod, r, 461); }); }
      // the north conch keeps its half cone of slate; the east one the rafters
      for (let i = 0; i < 8; i++) { const a = N[i], b = N[i + 1], k = q => [cx + (q[0] - cx) * 1.08, 17.5, 9.4 + (q[1] - 9.4) * 1.08], g = hsh(i, 3, 3, r.seed); if (g > 0.2) { G.tri(k(b), k(a), [cx, 23.5, 9.9], mulc(COL.slate, 0.9 + g * 0.2)); if (lod < 2) G.tri(k(a), k(b), [cx, 23.5, 9.9], COL.dark); } if (lod < 2) { const e = E[i], q = hsh(i, 5, 3, r.seed); if (q > 0.35 && i < 6) G.bar([e[0], 17.5, e[1]], [38, 23, cz], 0.18, 0.24, COL.char); } }
      G.quad([cx - 7.6, 17.5, 12.6], [cx, 23.5, 12.6], [cx, 23.5, 9.9], [cx - 7.8, 17.5, 9.4], mulc(COL.slate, 0.9)); G.quad([cx, 23.5, 12.6], [cx + 7.6, 17.5, 12.6], [cx + 7.8, 17.5, 9.4], [cx, 23.5, 9.9], mulc(COL.slate, 0.95));
      bank(G, cx - 5, cx + 6, 35.4, 3.0, 2.3, mulc(c, 0.9), 471); if (lod < 2) { bank(G, cx - 3, cx + 4, 30.5, 3.0, 1.0, mulc(c, 0.85), 472); bank(G, 45, 47, 24, 2.4, 1.5, mulc(c, 0.9), 473); }
    };
    const nave = (G, lod) => {
      // the clerestory on its arcades: the north wall stands to the eaves, the south to the window sills and less
      for (const q of [-1, 1]) { const Z = cz + q * 5.4, a = q < 0 ? [23.4, Z] : [0.4, Z], b = q < 0 ? [0.4, Z] : [23.4, Z]; on(G, a, b, 0, L => { const o = { n: 4, th: 0.9, col2: mulc(c, 0.85), trim: tr }; storey(G, L, 0, 8.2, Object.assign({ w: 3.7, sill: 0.01, head: 6.6, top: 'round' }, o), 0, mulc(c, 0.95), lod, r, 481 + q); storey(G, L, 8.2, 13, Object.assign({}, o, { gone: i => q > 0 && i > 1 }), 0, c, lod, r, 483 + q); if (q < 0) { storey(G, L, 13, 19.5, Object.assign({ w: 1.7, sill: 1.2, head: 5, top: 'round', frame: 0.24, mull: 2, line: 1 }, o), 0, c, lod, r, 485); broken(G, L, 19.5, 0, 0.9, 1.4, c, lod, r, 487); } else { G.push(-L / 4, 0, 0); broken(G, L / 2, 13, 0, 0.9, 5, c, lod, r, 489, u => 1 - u * 0.9); G.pop(); G.push(L / 4, 0, 0); broken(G, L / 2, 8.2, 0, 0.9, 4.4, c, lod, r, 491, u => 1 - u * 0.6); G.pop(); } }); }
      // the west gable, split to its window
      on(G, [0, 12], [0, 24], 0, L => { storey(G, L, 12, 19, { n: 1, w: 3.4, sill: 0.6, head: 6.2, top: 'round', th: 1, frame: 0.35, trim: tr, col2: mulc(c, 0.85), mull: 3 }, 0.4, c, lod, r, 495); const n = lod ? 4 : 12; for (let i = 0; i < n; i++) { const s = -L / 2 + (i + 0.5) * L / n, k = 1 - Math.abs(s) / (L / 2), h = 7.6 * k * (s > 1.5 ? 0.45 + hsh(i, 1, 1, 9) * 0.3 : 0.92 + hsh(i, 2, 1, 9) * 0.08); if (h > 0.2) G.box(s - L / n / 2, 19, -0.6, s + L / n / 2, 19 + h, 0.4, c, 31); } G.box(-L / 2, 11.8, 0.4, L / 2, 12.2, 0.7, tr, 1 | 16 | 32); });
      // the aisles' roofs are gone but for their plates and a few rafters; the vaults lie on the floor
      if (!lod) { for (const q of [-1, 1]) for (let i = 0; i < 9; i++) { if (hsh(i, q + 2, 4, r.seed) < 0.45) continue; const X = 1.5 + i * 2.6; G.bar([X, 12.1, cz + q * 11.6], [X, 14.6, cz + q * 6.2], 0.16, 0.22, COL.char); } bank(G, 4, 21, cz, 3.2, 1.2, mulc(c, 0.85), 501); bank(G, 3, 22, cz + 8.6, 2.2, 0.9, mulc(c, 0.85), 502); bank(G, 6, 20, cz - 8.8, 1.8, 0.6, mulc(c, 0.85), 503); }
    };
    return [['tower', tower], ['arms', arms], ['nave', nave]];
  }
  /** The aisles' walls and the west front, off the wall grid; the conches are drawn whole. */
  function martinSkin(G, p, lod, M) {
    if (p.u >= 4) return; const t = 0.35, arch = p.kind === K_ARCH, o = { col: M.wall, ic: M.inner, t1: t, t0: -0.35, win: p.L === 1 ? PAIR(1.25, 0.75, 2.95, 'round') : PAIR(0.7, 1.1, 2.3, 'round'), arch: [{ s: 0, w: 3.4, y0: 0, y1: 2.96, top: 'flat', foot: 0 }] };
    wall(G, p, o, lod); if (p.kind === K_RUBBLE || lod) return; if (p.L === 0 && !arch) G.box(-3, 0, t, 3, 0.8, t + 0.2, M.trim, 1 | 16);
    if (p.kind === K_WINDOW && !p.holes) for (const q of o.win) hood(G, q, 0.18, t, 0.1, M.trim, 8);
    for (const s of [-3, 0]) if (p.L < 3 && (s || !arch)) G.box(s - (s ? 0 : 0.3), 0, t, s + (s ? 0.35 : 0.3), FL, t + 0.16, M.trim, 1 | 4 | 8); G.box(2.65, 0, t, 3, FL, t + 0.16, M.trim, 1 | 8);
    if (p.L === 3) { for (let i = 0; i < 8; i++) { const s = -2.6 + i * 0.75; circleArc(G, s, 1.9, 0.33, 0.08, t + 0.16, M.trim); } G.box(-3, 2.3, t, 3, 2.75, t + 0.3, M.trim, 1 | 16 | 32); }
    if (p.L === 2 || p.L === 0) G.box(-3, FL - 0.18, t, 3, FL, t + 0.22, M.trim, 1 | 16 | 32);
  }
  /** A round-arched frieze's little arch. */
  function circleArc(G, s, y, r, m, t, col) { for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI, b = (i + 1) / 4 * Math.PI, p = (q, u) => [s + Math.cos(q) * u, y + Math.sin(q) * u, t]; G.quad(p(a, r - m), p(a, r + m), p(b, r + m), p(b, r - m), col); } G.quad([s - r - m, y, t], [s + r + m, y, t], [s + r + m, y - 0.02, t], [s - r - m, y - 0.02, t], col); }
  // --------------------------------------------------------------------- THE BOMBED TENEMENT (block5), house by house
  const RENDERS = [0x6e6450, 0x5f5a4d, 0x776e5b, 0x575345, 0x6f5f45, 0x625444, 0x5b6358, 0x6d5247, 0x59606a, 0x7a7160], ROOMS = [0x7d8a86, 0x8d8a6a, 0x9a8878, 0x7a7f8c, 0x9c9582, 0x86786a, 0x6f7f6d];
  /** A house's own face, off its letter and the block's seed. */
  const BRICKS = [0x5c2a17, 0x552818, 0x64321d, 0x4a2214, 0x601c0c, 0x5a3220];
  function houseOf(r, c) {
    const H = r.houses || (r.houses = {}); if (H[c]) return H[c]; const i = c.charCodeAt(0) - 65, q = k => hsh(i, k, 5, r.seed), os = r.opts.style, st = os === 'brick' ? 1 : os === 'stone' ? 2 : os === 'render' ? 0 : q(1) < 0.42 ? 0 : q(1) < 0.72 ? 1 : 2, fl = (r.D.high && r.D.high[c]) || r.D.storeys || 5, up = Math.max(0, fl - 4), col = st === 1 ? hex(BRICKS[(q(9) * BRICKS.length) | 0], 0.86 + q(2) * 0.26) : st === 2 ? mulc(q(9) < 0.5 ? COL.sand : COL.tuff, 0.72 + q(2) * 0.2) : hex(RENDERS[(q(2) * RENDERS.length) | 0], 0.9 + q(9) * 0.25);
    return (H[c] = { i, st, col, trim: st === 1 ? mulc(COL.sand, 0.8 + q(3) * 0.2) : mulc(col, 1.2), fl, base: Math.min(4, fl) * FL, up: r.ruin > 0.15 ? (q(4) < r.ruin * 0.75 ? 0 : up) : up, upAll: up, ped: q(5) < 0.5 ? 1 : 2, orl: q(6) < 0.35, u0: 99, u1: -1, burnt: r.ruin > 0.15 && q(7) < 0.5 + r.ruin * 0.5, shop: q(8) < 0.6 });
  }
  /** Which way a panel of a block looks: 'f' a street, 'b' the yard, 'g' the blind end of a row. */
  const blockSide = (D, u, v, e) => { const k = D.deep; if (!k) return e === 2 ? 'f' : e === 0 ? 'b' : 'g'; if (e === 2) return 'f'; if (e === 1) return 'f'; if (e === 3) return u === 0 && v >= D.d - k ? 'g' : 'b'; return v === 0 && u >= D.w - k ? 'g' : 'b'; };
  function blockSkin(G, p, lod, M) {
    const h = houseOf(p.r, p.c), sd = blockSide(p.r.D, p.u, p.v, p.e), front = sd === 'f', back = sd === 'b', col = front ? h.col : mulc(COL.brick, 0.9 + (h.i % 5) * 0.06), tr = h.trim, t = 0.34;
    if (!front && !back) { wall(G, p, { col: mulc(COL.brick, 0.95), ic: roomTint(p), plainIn: 1, t1: 0.22, t0: -0.22 }, lod); return; }                                   // a gable end: bare brick
    if (front && p.L === 0) {   // the street: shops under wide flat heads, or rusticated bays, the house door between
      const shop = h.shop && p.kind === K_WINDOW && !p.holes, o = { col: mulc(h.st === 1 ? tr : col, 0.92), ic: roomTint(p), win: shop ? [{ s: -1.45, w: 2.2, y0: 0.55, y1: 2.62, top: 'flat' }, { s: 1.45, w: 2.2, y0: 0.55, y1: 2.62, top: 'flat' }] : PAIR(1.2, 0.85, 2.5, 'seg'), door: [{ s: 0, w: 1.5, y0: 0, y1: 2.55, top: 'round', foot: 0 }], t1: t, plain: h.st === 0 };
      wall(G, p, o, lod); if (lod || p.kind === K_RUBBLE || p.holes) return; if (!shop) for (let k = 0; k < 5; k++) G.box(-3, 0.5 + k * 0.5, t, 3, 0.53 + k * 0.5, t + 0.012, mulc(o.col, 0.6), 1);
      if (shop) { for (const w of o.win) { const g = hsh(p.seed, w.s > 0 ? 1 : 2, 3, 4); if (g < 0.5) for (let k = 0; k < 3; k++) if (hsh(p.seed, k, w.s > 0 ? 5 : 6, 4) < 0.6) G.box(w.s - 1.1, 0.6 + k * 0.62, t - 0.24, w.s + 1.1, 1.14 + k * 0.62, t - 0.18, mulc(COL.wood, 0.8 + g * 0.6), 3 | 16 | 32); G.box(w.s - 0.04, w.y0, t - 0.2, w.s + 0.04, w.y1, t - 0.1, COL.iron, 13); } G.box(-2.9, 2.62, t, 2.9, 2.94, t + 0.14, hsh(h.i, 3, 3, p.r.seed) < 0.5 ? mulc(COL.woodD, 0.9) : COL.zinc, 1 | 16 | 32); }
      else for (const q of opsOf(p, o) || []) hood(G, q, 0.2, t, 0.1, tr, 8); G.box(-3, FL - 0.1, t, 3, FL + 0.12, t + 0.3, tr, 1 | 16 | 32 | (p.run.i === 0 ? 8 : 0) | (p.run.i === p.run.n - 1 ? 4 : 0)); return;
    }
    // an oriel over the door of some: three storeys of it, standing out over the pavement
    const or = front && h.orl && p.L > 0 && p.run.i === Math.floor(p.run.n / 2) && !p.holes && p.kind === K_WINDOW, o = { col, plain: h.st === 0 && front, plainIn: h.st === 0 && front ? undefined : 1, ic: roomTint(p), t1: t, win: front ? PAIR(1.16, 0.7, 2.66, h.st === 2 ? 'seg' : 'flat') : PAIR(1.05, 0.8, 2.45, 'seg') };
    wall(G, p, o, lod); if (p.kind === K_RUBBLE) return;
    if (or) { const d = 0.95, y = p.y; G.poly([[-2.5, 0, t], [-1.9, 0, t + d], [-1.9, FL, t + d], [-2.5, FL, t]], col); G.poly([[1.9, 0, t + d], [2.5, 0, t], [2.5, FL, t], [1.9, FL, t + d]], col); if (lod > 1) { G.quad([-1.9, 0, t + d], [1.9, 0, t + d], [1.9, FL, t + d], [-1.9, FL, t + d], col); for (const s of [-0.95, 0.95]) G.quad([s - 0.5, 0.7, t + d + 0.03], [s + 0.5, 0.7, t + d + 0.03], [s + 0.5, 2.6, t + d + 0.03], [s - 0.5, 2.6, t + d + 0.03], COL.dark); } else { const w = [{ s: -0.95, w: 1.05, y0: 0.7, y1: 2.6, top: 'flat' }, { s: 0.95, w: 1.05, y0: 0.7, y1: 2.6, top: 'flat' }]; face(G, -1.9, 1.9, 0, FL, w, t + d, col); for (const q of w) { reveal(G, q, t + d - 0.3, t + d, mulc(col, 0.75)); hood(G, q, 0.13, t + d, 0.07, tr); } G.box(-2.0, FL - 0.18, t + d - 0.1, 2.0, FL, t + d + 0.1, tr, 63); } if (p.L === 1) G.poly([[-2.5, 0, t], [2.5, 0, t], [1.9, 0, t + d], [-1.9, 0, t + d]], mulc(col, 0.7)); if (p.L === 3) { G.poly([[-1.9, FL, t + d], [1.9, FL, t + d], [2.5, FL + 0.7, t], [-2.5, FL + 0.7, t]], COL.slate); } return; }
    if (lod || p.holes) return;
    if (p.kind === K_WINDOW) for (const q of o.win) { const s = hsh(p.seed, q.s > 0 ? 1 : 2, 41, 1);
      if (front) { hood(G, q, 0.16, t, 0.09, tr, 8); G.box(q.s - 0.85, q.y0 - 0.16, t, q.s + 0.85, q.y0, t + 0.2, tr, 1 | 4 | 8 | 16 | 32); if (p.L < 3 && h.st === 0) { const pd = h.ped === 1 ? p.L === 1 : (p.run.i + (q.s > 0 ? 1 : 0)) & 1, y = q.y1 + 0.18; G.box(q.s - 0.86, y, t, q.s + 0.86, y + 0.1, t + 0.24, tr, 1 | 4 | 8 | 16 | 32); if (pd) { G.tri([q.s - 0.86, y + 0.1, t + 0.2], [q.s + 0.86, y + 0.1, t + 0.2], [q.s, y + 0.34, t + 0.2], tr); } } else if (h.st === 1) for (const k of [-1, 1]) for (let j = 0; j < 3; j++) G.box(q.s + k * 0.72 - 0.14, q.y0 + 0.25 + j * 0.62, t, q.s + k * 0.72 + 0.14, q.y0 + 0.52 + j * 0.62, t + 0.1, tr, 1 | 4 | 8 | 16 | 32); }
      else G.box(q.s - 0.66, q.y0 - 0.1, t, q.s + 0.66, q.y0, t + 0.12, tr, 1 | 16 | 32);
      if (s < (h.burnt ? 0.12 : 0.6)) pane(G, q, t - 0.26, { panes: 1, frame: mulc(COL.renderW, 0.8) }, p);
      if (h.burnt && s > 0.35) { const y = q.y1 + 0.02; G.plain(() => G.poly([[q.s - 0.5, y, t + 0.1], [q.s + 0.5, y, t + 0.1], [q.s + 0.3, Math.min(FL, y + 0.55), t + 0.1], [q.s - 0.36, Math.min(FL, y + 0.5), t + 0.1]], mulc(col, 0.3))); } }
    G.box(-3, FL - 0.16, t, 3, FL, t + (p.L === 0 || p.L === 3 ? 0.22 : 0.12), front ? tr : mulc(col, 0.9), 1 | 16 | 32);
    if (front && (p.run.i === 0 || p.run.i === p.run.n - 1)) { const s = p.run.i === 0 ? -1 : 1; for (let i = 0; i < 4; i++) G.box(s > 0 ? 3 - (i & 1 ? 0.35 : 0.6) : -3, i * 0.75 + 0.03, t, s > 0 ? 3 : -3 + (i & 1 ? 0.35 : 0.6), i * 0.75 + 0.7, t + 0.07, tr, 1 | (s > 0 ? 8 : 4)); }
  }
  /** What colour the room behind a panel was: every flat had its own paint, and the shell shows them all. */
  function roomTint(p) { const k = hsh(p.c.charCodeAt(0), p.L, (p.u * 3 + p.v) >> 1, p.r.seed), c = hex(ROOMS[(k * 7) | 0], 0.85); return p.r.ruin > 0.15 ? mulc(c, 0.42 + 0.5 * hsh(p.L, p.c.charCodeAt(0), 9, p.r.seed)) : c; }
  /** Two houses' party wall, or a cross wall: brick, with each storey's plaster still on it and the flues' black. */
  function blockInside(G, p, lod, M) {
    const h = houseOf(p.r, p.c), a = roomTint(p), b = roomTint(Object.assign({}, p, { c: p.nc })); wall(G, p, { col: a, ic: b, plain: 1, t0: -0.2, t1: 0.2 }, lod); if (lod || p.kind === K_RUBBLE || p.holes) return;
    for (const q of [1, -1]) { const k = hsh(p.seed, q + 2, 7, 1); if (k < 0.45) { G.push(0, 0, 0, q > 0 ? 0 : Math.PI); const s = -2 + k * 6; G.box(s - 0.5, 0, 0.2, s + 0.5, FL, 0.42, mulc(COL.brick, 0.9), 1 | 4 | 8); G.plain(() => G.quad([s - 0.28, 0.05, 0.43], [s + 0.28, 0.05, 0.43], [s + 0.22, 0.85, 0.43], [s - 0.22, 0.85, 0.43], COL.char)); G.pop(); } else if (p.r.ruin > 0.15) { G.push(0, 0, 0, q > 0 ? 0 : Math.PI); const x = -2.4 + k * 3, w = 1.2 + k * 2; G.poly([[x, 0.4, 0.206], [x + w, 0.2, 0.206], [x + w * 0.9, 1.9, 0.206], [x + w * 0.3, 2.5, 0.206]], mulc(COL.brick, 0.9)); G.pop(); } }
  }
  /** The storeys over the wall grid's fourth, on each front that still stands so high. */
  function blockAbove(G, p, lod, M) {
    const h = houseOf(p.r, p.c), sd = blockSide(p.r.D, p.u, p.v, p.e), front = sd === 'f'; if (sd === 'g') return; if (h.st === 0 && front) G.nk = 0.5; const col = front ? h.col : mulc(COL.brick, 0.9 + (h.i % 5) * 0.06), n = h.up, r = p.r; G.push(0, FL, 0);
    for (let k = 0; k < n; k++) { storey(G, 6, k * FL, (k + 1) * FL, { n: 2, w: 1.1, sill: 0.75, head: 2.45, top: front ? 'round' : 'seg', th: 0.45, frame: front ? 0.14 : 0, trim: h.trim, col2: roomTint(Object.assign({}, p, { L: 4 + k })), sillD: 0.16, mull: 2, glassy: h.burnt ? 0.05 : 0.6, line: 1, lineD: 0.16, join: mulc(COL.renderW, 0.8) }, 0.34, col, lod, r, p.seed); }
    if (n) corner(G, p, 0, n * FL, 0.34, col); G.nk = 1;
    if (n === h.upAll && (front || !h.burnt)) cornice(G, 6, n * FL, 0.34, 0.6, front ? 0.55 : 0.25, h.trim, lod, front ? 1.0 : 0); else { if (h.st === 0 && front) G.nk = 0.5; broken(G, 6, n * FL, 0.34, 0.5, r.ruin > 0.15 ? 2.6 : 0.01, col, lod, r, p.seed); G.nk = 1; } G.pop();
  }
  /** The party walls over the wall grid with their chimneys, and the roofs, or their bones: row by row, each in a frame of
   *  its own (x along the row, z out to the street). */
  function blockParts(r, M) {
    const D = r.D, k = D.deep, out = [], row = (G, lod, L, hs, dp, first, last) => hs.forEach((hh, i) => blockTop(G, lod, r, hh, dp, i === 0 && first, i === hs.length - 1 && last));
    out.push(['roof', (G, lod) => {
      if (!k) { row(G, lod, D.w * CELL, D.houses, D.d * CELL, true, true); return; }
      const W = D.w * CELL, H = D.d * CELL, dp = k * CELL; G.push(0, 0, H - dp); row(G, lod, W - dp, D.south, dp, true, false); G.pop();
      G.frame([W - dp, 0, H - dp], [0, 0, -1], [0, 1, 0], [1, 0, 0]); row(G, lod, H - dp, D.east, dp, false, true); G.pop(); cornerTop(G, lod, r, W, H, dp);
    }]); return out;
  }
  function blockTop(G, lod, r, hh, dp, first, last) {
    const c = hh[2], i = c.charCodeAt(0) - 65, h = houseOf(r, c), yb = h.base, x0 = hh[0] * CELL, x1 = x0 + hh[1] * CELL, y0 = yb + h.upAll * FL, sound = r.ruin <= 0.15 || (!h.burnt && h.up === h.upAll), yr = y0 + Math.min(6.2, dp * 0.33), zr = dp / 2, slate = hsh(i, 9, 9, r.seed) < 0.5 ? COL.slate : COL.tile;
    // the party wall to the next house (and the row's free end): a gable of brick, its stacks over the ridge
    for (const e of [0, 1]) { if (e && !last) continue; const X = e ? x1 : x0, n = lod ? 5 : 14, th = 0.24, top = z => y0 + (1 - Math.abs(z - zr) / zr) * (yr - y0) + 0.35; for (let k = 0; k < n; k++) { const a = dp * k / n, b = dp * (k + 1) / n, m = (a + b) / 2, f = r.ruin > 0.15 ? 1 - r.ruin * (0.15 + 0.75 * Math.pow(Math.abs(m - zr) / zr, 0.8)) * (0.45 + hsh(i * 2 + e, k >> 1, 5, r.seed) * 0.9) : 1, t = yb + (top(m) - yb) * clamp(f, 0.04, 1); G.box(X - th, yb, a, X + th, t, b, mulc(COL.brick, 0.92 + hsh(k, i, 6, r.seed) * 0.12), 4 | 8 | 16 | 1 | 2); }
      for (const z of [zr - 1.7, zr + 2.4]) if (hsh(i, z | 0, 8 + e, r.seed) > r.ruin * 0.35) { const tY = yr + 1.5 + hsh(i, z | 0, 7, r.seed); G.box(X - 0.34, yb, z - 0.55, X + 0.34, tY, z + 0.55, mulc(COL.brick, 1.05), 31); if (!lod) { G.box(X - 0.42, tY - 0.35, z - 0.63, X + 0.42, tY - 0.12, z + 0.63, mulc(COL.brick, 1.15), 63); for (const q of [-0.3, 0.1]) G.frustum(X, z + q, tY, tY + 0.45, 0.13, 0.11, 6, COL.tile); } } }
    const slope = (za, zb, col) => { const nn = Math.max(2, Math.round((x1 - x0) / 3)); for (let k = 0; k < nn; k++) for (let j = 0; j < 2; j++) { if (r.ruin > 0.15 && hsh(k + i * 7, j * 3 + (za > zb ? 1 : 0), 13, r.seed) < r.ruin * 0.5) continue; const a = x0 + (x1 - x0) * k / nn, b = x0 + (x1 - x0) * (k + 1) / nn, z0 = lerp(za, zb, j / 2), z1 = lerp(za, zb, (j + 1) / 2), q0 = lerp(y0, yr, j / 2), q1 = lerp(y0, yr, (j + 1) / 2), P = [[a, q0 + 0.25, z0], [b, q0 + 0.25, z0], [b, q1 + 0.25, z1], [a, q1 + 0.25, z1]]; G.poly(za > zb ? P : P.slice().reverse(), col); G.poly(za > zb ? P.slice().reverse() : P, COL.woodD); } };
    if (sound) { slope(dp + 0.45, zr, slate); slope(-0.35, zr, slate); if (lod < 2) for (let k = 0; k < hh[1]; k++) { const X = x0 + 3 + k * CELL, z = dp - 1.4; if (hsh(k, i, 15, r.seed) < 0.3) continue; G.box(X - 0.75, y0 + 0.9, z - 3, X + 0.75, y0 + 2.7, z, { c: slate, top: slate }, 4 | 8); G.quad([X - 0.75, y0 + 0.9, z], [X + 0.75, y0 + 0.9, z], [X + 0.75, y0 + 2.7, z], [X - 0.75, y0 + 2.7, z], h.trim); G.quad([X - 0.45, y0 + 1.2, z + 0.02], [X + 0.45, y0 + 1.2, z + 0.02], [X + 0.45, y0 + 2.4, z + 0.02], [X - 0.45, y0 + 2.4, z + 0.02], COL.dark); G.quad([X - 0.95, y0 + 2.65, z + 0.2], [X + 0.95, y0 + 2.65, z + 0.2], [X + 0.95, y0 + 3.2, z - 3], [X - 0.95, y0 + 3.2, z - 3], slate); } }
    if ((!sound || r.ruin > 0.15) && lod < 2 && h.up === h.upAll && hsh(i, 17, 1, r.seed) < 0.6) { rafters(G, x0 + 0.8, x1 - 0.8, dp - 0.2, y0, zr, yr, 1.5, COL.char, r, i * 3 + 200); rafters(G, x0 + 0.8, x1 - 0.8, 0.2, y0, zr, yr, 1.5, COL.char, r, i * 3 + 201); }
    if (r.ruin > 0.15 && (h.up < h.upAll || h.burnt)) { bank(G, x0 + 1.5, x1 - 1.5, dp + 1.0, 1.7 + r.ruin * 0.8, 0.5 + r.ruin * 1.1 * hsh(i, 19, 1, r.seed), mulc(mixc(COL.brick, COL.dust, 0.62), 0.78), i * 5 + r.seed % 97); if (lod < 2) bank(G, x0 + 1.5, x1 - 1.5, -0.9, 1.6, 0.8, mulc(mixc(COL.brick, COL.dust, 0.62), 0.78), i * 5 + 3 + r.seed % 97); }
  }
  /** The corner house: a round turret hung on its corner from the first floor up, a helm on it, or what the fire left. */
  function cornerTop(G, lod, r, W, H, dp) {
    const h = houseOf(r, r.D.cornerH), y0 = h.base + h.upAll * FL, sound = r.ruin <= 0.15 || (!h.burnt && h.up === h.upAll), R = 2.0, X = W - 0.35, Z = H - 0.35, top = h.base + h.up * FL + (sound ? 2.2 : 0), n = lod > 1 ? 6 : 10, sl = hsh(3, 9, 9, r.seed) < 0.6 ? COL.slate : COL.copper, nk = G.nk; if (h.st === 0) G.nk = 0.5;
    const pts = arcPts(X, Z, R, -Math.PI / 2 - 0.35, Math.PI + 0.35, n); for (let y = FL, k = 0; y < top - 0.5; y += FL, k++) { const y1 = Math.min(top, y + FL); for (let i = 0; i < n; i++) on(G, pts[i + 1], pts[i], 0, L => storey(G, L, y, y1, y1 - y > 2.5 && (i % 2 === 1) ? { n: 1, w: L * 0.62, sill: 0.75, head: 2.55, top: 'flat', th: 0.35, frame: 0.12, trim: h.trim, col2: hex(ROOMS[k % 7], 0.5) } : { n: 1, th: 0.35 }, 0, h.col, lod, r, 600 + k)); if (lod < 2) G.ring(X, Z, y1 - 0.16, y1, R + 0.16, R + 0.16, n + 4, h.trim); }
    G.nk = nk; G.frustum(X, Z, FL - 1.5, FL, 0.4, R + 0.05, lod > 1 ? 6 : 12, h.trim); if (sound) { G.ring(X, Z, top, top + 0.4, R + 0.3, R + 0.3, 12, h.trim); G.frustum(X, Z, top + 0.4, top + 5.4, R + 0.35, 0.1, lod > 1 ? 6 : 12, sl); finial(G, X, top + 5.2, Z, 0.9, COL.copper, lod); } else if (lod < 2) for (let i = 0; i < n; i++) on(G, pts[i + 1], pts[i], 0, L => broken(G, L, top, 0, 0.35, 1.6, h.col, lod, r, 620 + i));
    if (sound) { const a = W - dp - 0.3, b = W + 0.4, c = H - dp - 0.3, d = H + 0.4, P = [(a + b) / 2, y0 + 5.2, (c + d) / 2]; G.tri([a, y0 + 0.25, d], [b, y0 + 0.25, d], P, sl === COL.copper ? COL.slate : sl); G.tri([b, y0 + 0.25, d], [b, y0 + 0.25, c], P, COL.slate); G.tri([b, y0 + 0.25, c], [a, y0 + 0.25, c], P, COL.slate); G.tri([a, y0 + 0.25, c], [a, y0 + 0.25, d], P, COL.slate); }
    else { bank(G, W - dp + 1, W - 1, H + 1.1, 2.0, 1.0, mulc(mixc(COL.brick, COL.dust, 0.62), 0.78), 631); if (lod < 2) for (let i = 0; i < 3; i++) heap(G, W + 1.2, 0, H - dp + 1.5 + i * dp / 3.2, 1.8, 0.9, mulc(mixc(COL.brick, COL.dust, 0.62), 0.78), 640 + i); }
  }
  // ============================================================================================ ARNHEM, September 1944
  // THE ROAD BRIDGE (1935): a Langer arch of 120 m between side spans of 49.98 m, 23.2 m wide (structurae.net/john-frostbrug).
  // Along z: 0 the north abutment (the town), 222 the south; x across, its middle at 12. y 0 is the water; the deck at h.
  const ARN = { span: 120, side: 49.98, w: 23.2, rise: 17.4, ax: 6.7 };
  function arnhemParts(r) {
    const h = r.deck, c = mulc(COL.steel, 1.05), cd = mulc(COL.steel, 0.75), z1 = 1 + ARN.side, z2 = z1 + ARN.span, z3 = z2 + ARN.side, X = 12, W = ARN.w / 2, conc = mulc(COL.conc, 0.6);
    const Y = r.lineY, dy = z => h + (Y ? Y(z) : 0);
    const rail = (G, za, zb, lod) => { for (const s of [-1, 1]) { const x = X + s * (W - 0.15); if (lod > 1) { G.sheet([[x, h + 0.2, za], [x, h + 0.2, zb], [x, h + 1.15, zb], [x, h + 1.15, za]], cd); continue; } G.bar([x, h + 1.12, za], [x, h + 1.12, zb], 0.1, 0.09, c); G.bar([x, h + 0.65, za], [x, h + 0.65, zb], 0.05, 0.06, c); const n = Math.round((zb - za) / 2.0); for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n); G.box(x - 0.05, h, z - 0.05, x + 0.05, h + 1.12, z + 0.05, c, 15); } if (!lod) for (let i = 0; i < n; i++) for (let k = 1; k < 6; k++) { const z = lerp(za, zb, (i + k / 6) / n); G.sheet([[x, h + 0.12, z - 0.012], [x, h + 0.12, z + 0.012], [x, h + 1.1, z + 0.012], [x, h + 1.1, z - 0.012]], cd); } } };
    /** The deck from za to zb: the road between the arches, the cycle and foot paths outside them, the girders under it. */
    const deck = (G, za, zb, dep, lod) => {
      G.box(X - 5.9, h - 0.3, za, X + 5.9, h, zb, cd, 32); G.deck(() => G.quad([X - 5.9, h, zb], [X + 5.9, h, zb], [X + 5.9, h, za], [X - 5.9, h, za], mulc(COL.concD, 0.42))); for (const s of [-1, 1]) { const a = X + s * 7.4, b = X + s * W, x0 = Math.min(a, b), x1 = Math.max(a, b); G.box(x0, h - 0.2, za, x1, h + 0.16, zb, { c: cd, top: mulc(COL.brick, 0.8) }, 63 & ~3); G.box(X + s * ARN.ax - 0.35, h - dep, za, X + s * ARN.ax + 0.35, h + 0.55, zb, c, 63 & ~3); G.box(x0, h - 0.75, za, x1, h - 0.2, zb, cd, 4 | 8 | 32); }
      if (lod > 1) return; const n = Math.round((zb - za) / 6); for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n); G.box(X - W + 0.3, h - 1.25, z - 0.18, X + W - 0.3, h - 0.3, z + 0.18, cd, 3 | 32); if (!lod) for (const s of [-1, 1]) G.box(X + s * ARN.ax + s * 0.36 - 0.05, h - dep, z - 0.09, X + s * ARN.ax + s * 0.36 + 0.05, h + 0.5, z + 0.09, c, 63); }
      if (!lod) for (const s of [-3.6, 0, 3.6]) G.box(X + s - 0.12, h - 0.9, za, X + s + 0.12, h - 0.3, zb, cd, 4 | 8 | 32); for (const s of [-1, 1]) if (!lod) G.box(X + s * 5.9 - 0.12, h, za, X + s * 5.9 + 0.12, h + 0.18, zb, conc, 63);
    };
    const arch = (G, lod) => {
      deck(G, z1, z2, 2.4, lod); rail(G, z1, z2, lod); const n = lod > 1 ? 10 : lod ? 16 : 32, yA = t => h + 0.5 + 4 * ARN.rise * t * (1 - t);
      for (const s of [-1, 1]) { const x = X + s * ARN.ax; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, p = [x, yA(a), lerp(z1, z2, a)], q = [x, yA(b), lerp(z1, z2, b)]; G.bar(p, q, 0.95, 1.15, c, [1, 0, 0]); }
        for (let i = 1; i < 16; i++) { const t = i / 16, z = lerp(z1, z2, t); if (lod > 1 && (i & 1)) continue; G.bar([x, h + 0.5, z], [x, yA(t), z], lod > 1 ? 0.35 : 0.24, 0.3, c, [0, 0, 1]); } }
      // the wind bracing over the road, where the arches leave it headroom
      const m = 8; for (let i = 0; i <= m; i++) { const t = lerp(0.2, 0.8, i / m), z = lerp(z1, z2, t), y = yA(t); G.bar([X - ARN.ax, y, z], [X + ARN.ax, y, z], 0.5, 0.6, c); if (i < m && lod < 2) { const u = lerp(0.2, 0.8, (i + 1) / m), z4 = lerp(z1, z2, u), y4 = yA(u), M = [X, (y + y4) / 2, (z + z4) / 2]; for (const s of [-1, 1]) { G.bar([X + s * ARN.ax, y, z], M, 0.3, 0.34, cd); G.bar([X + s * ARN.ax, y4, z4], M, 0.3, 0.34, cd); } } }
    };
    const sides = (G, lod) => { for (const e of [[1, z1], [z2, z3]]) { deck(G, e[0], e[1], 2.0, lod); rail(G, e[0], e[1], lod); if (lod < 2) for (const s of [-1, 1]) { const x = X + s * ARN.ax, zp = e[0] < 10 ? e[1] : e[0], q = e[0] < 10 ? -1 : 1; for (let i = 0; i < 6; i++) { const a = i * 2.2, b = (i + 1) * 2.2, d = k => 2.0 + 1.9 * Math.pow(1 - k / 13.2, 2); G.quad(...[[x + 0.36, h - d(a), zp + q * a], [x + 0.36, h - d(b), zp + q * b], [x + 0.36, h - 2, zp + q * b], [x + 0.36, h - 2, zp + q * a]][q > 0 ? 'reverse' : 'slice'](), c); G.quad(...[[x - 0.36, h - d(a), zp + q * a], [x - 0.36, h - d(b), zp + q * b], [x - 0.36, h - 2, zp + q * b], [x - 0.36, h - 2, zp + q * a]][q > 0 ? 'slice' : 'reverse'](), c); G.quad(...[[x - 0.36, h - d(a), zp + q * a], [x + 0.36, h - d(a), zp + q * a], [x + 0.36, h - d(b), zp + q * b], [x - 0.36, h - d(b), zp + q * b]][q > 0 ? 'slice' : 'reverse'](), cd); } } } };
    const piers = (G, lod) => {
      for (const z of [z1, z2]) { const n = lod > 1 ? 4 : 10, hw = 2.6, ring = (k, y) => { const p = []; for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + i / n * Math.PI; p.push([X + 11 + Math.cos(t) * hw * k, y, z + Math.sin(t) * hw * k]); } for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + i / n * Math.PI; p.push([X - 11 + Math.cos(t) * hw * k, y, z + Math.sin(t) * hw * k]); } return p; };
        const lv = [[1.25, -7], [1.16, -0.1], [1.15, 1.2], [1, 1.5], [0.92, h - 5.4], [1.08, h - 4.9], [1.08, h - 4.1]]; for (let i = 0; i < lv.length - 1; i++) { const a = ring(...lv[i]), b = ring(...lv[i + 1]), m = a.length; for (let k = 0; k < m; k++) G.quad(a[(k + 1) % m], a[k], b[k], b[(k + 1) % m], i ? mulc(conc, i < 3 ? 0.7 : i > 3 ? 1.1 : 1) : COL.deep); } const t = ring(1.08, h - 4.1); for (let k = 1; k < t.length - 1; k++) G.tri(t[0], t[k + 1], t[k], conc); for (const s of [-1, 1]) G.box(X + s * ARN.ax - 0.8, h - 4.1, z - 0.8, X + s * ARN.ax + 0.8, h - 3.8, z + 0.8, cd, 31); }
      // the abutments: concrete faced with stone, a squat pylon each side of the road with a lamp on it
      for (const e of [[1, -1], [z3, 1]]) { const za = e[1] < 0 ? -5 : z3 - 2.5, zb = e[1] < 0 ? 3.5 : z3 + 5; G.box(-0.6, -7, za, 24.6, h - 0.32, zb, conc, 63 & ~32); for (const s of [-1, 1]) { const x = X + s * (W - 0.6); G.box(x - 1.3, h - 0.4, za + 0.6, x + 1.3, h + 3.6, zb - 0.6, conc, 31); G.box(x - 1.5, h + 3.3, za + 0.4, x + 1.5, h + 3.7, zb - 0.4, mulc(conc, 1.1), 63); if (lod < 2) { G.box(x - 0.09, h + 3.7, (za + zb) / 2 - 0.09, x + 0.09, h + 7.2, (za + zb) / 2 + 0.09, COL.iron, 15); G.frustum(x, (za + zb) / 2, h + 7.2, h + 7.9, 0.2, 0.34, 6, COL.zinc, 0, 3); } } if (!lod) for (let i = 0; i < 6; i++) { const y = 0.6 + i * 1.2; if (y > h - 1) break; const z = e[1] < 0 ? 3.52 : z3 - 2.52; G.box(-0.6, y, z - 0.03, 24.6, y + 0.06, z + 0.03, mulc(conc, 0.7), 3); } }
      if (lod < 2) for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const z = 14 + i * 21.5, x = X + s * (W - 0.5); G.box(x - 0.07, h, z - 0.07, x + 0.07, h + 6.4, z + 0.07, COL.iron, 15); G.bar([x, h + 6.4, z], [x - s * 1.6, h + 6.9, z], 0.08, 0.08, COL.iron); }
    };
    return [['arch', arch], ['sides', sides], ['piers', piers]];
  }
  /** The deck in the simulation: the bridge layer's (assets/bridges120.js), under a kind of its own that draws nothing —
   *  a road the search, the vehicles and the parapet cover know, the bed drawn under it and the water over that. */
  /** The bridge layer taught two things: a deck whose drawing is somebody else's, and ground drawn lower than it is. */
  function teachBridges(B) {
    if (B.KINDS.landmark122) return; B.KINDS.landmark122 = { name: 'Road bridge', cls: 3, cells: 4, cover: 0.25, clear: 1, max: 600, surf: 'road', color: 0x4d5a55 };
    const a0 = B._applyDrawn, b0 = B._build, w0 = B._walls; if (w0) B._walls = function (gm, rec, mat) { return rec.kind === 'landmark122' ? null : w0.call(this, gm, rec, mat); };
    B._applyDrawn = function (gm) { a0.call(this, gm); let any = false; for (const rec of this.list) if (rec.land122) for (const q of rec.land122) { const H = gm.terrain.h; this.drawH[q[0]] = Math.min(H[q[0]], lerp(H[q[1]], H[q[2]], q[3])); this.wet[q[0]] = 0; any = true; } for (const q of L122.low || []) { this.drawH[q[0]] = q[1]; this.wet[q[0]] = q[2] ? 1 : 0; any = true; } if (any) touchLow(gm); };
    // (its redraw drops every drawn height; with no bridge of its own on the map it would not come back for ours)
    const rd = B.redraw; B.redraw = function (gm) { const q = rd.call(this, gm); if (!this.list.length && L122.low && L122.low.length && gm && gm.terrain) applyLow(gm); return q; };
    B._build = function (gm, rec) { const P = root.BRIDGES120PACK; if (rec.kind === 'landmark122' && P && !P.kinds.landmark122) P.kinds.landmark122 = { meta: { mode: 'stretch', W: 24, S0: 60, pierW: 0, smax: 1e6, smin: 1 }, pieces: {} }; return b0.call(this, gm, rec); };
  }
  const touchLow = g => { const T = g.terrain, N = GRID, seen = new Set(); for (const q of (L122.low || []).concat(...root.Bridges120.list.map(r => r.land122 || []))) { const x = q[0] % N, z = (q[0] / N) | 0, k = (z >> 2) * N + (x >> 2); if (seen.has(k)) continue; seen.add(k); T._touch(x, z, 4); if (g.foliage && g.foliage._touch) g.foliage._touch(x, z); } T.heightsDirty = T.colorsDirty = true; if (T._hasWater && T._maskWater) { T._maskWater(); T._updateWaterColors(); } };
  /** Cells [index, height units] whose ground is DRAWN at that height (the simulation's stays): under a viaduct. */
  function lower(g, cells) {
    const B = root.Bridges120, T = g.terrain; if (!B || !B._ensure || !T || !T._touch) return; teachBridges(B); L122.low = (L122.low || []).concat(cells);
    if (B.list.length) { if (B._drawn) B._applyDrawn(g); return; }
    applyLow(g);
  }
  function applyLow(g) { const B = root.Bridges120, T = g.terrain; B._ensure(g); B.drawH.fill(NaN); B.wet.fill(0); for (const q of L122.low) { B.drawH[q[0]] = q[1]; if (q[2]) B.wet[q[0]] = 1; } T._drawH120 = B.drawH; T._wet120 = B.wet; touchLow(g); }
  /** The map's own roadway under a bridge drawn at an angle: every cell of it inside the bridge's outline is drawn at the
   *  level of the first cell beside the roadway, river bed and water where that is the river. */
  function turnedDeck(r) {
    if (r._lowered) return; r._lowered = true; const T = r.S.terrain, N = GRID, D = r.D, th = -r.turn * Math.PI / 180, C = Math.cos(th), s = Math.sin(th), W = D.w * CELL, L = D.d * CELL, H = r.deckH, out = [], wt = typeof TYPE !== 'undefined' ? TYPE.water : -1;
    const R = Math.ceil(Math.hypot(W, L) / 2 / CELL) + 2, mx = worldToCell(r.mid[0]), mz = worldToCell(r.mid[1]), side = (x, z, q) => { for (let k = 1; k < 9; k++) { const gx = worldToCell(cellCenter(x) + q * C * TILE * k * 0.9), gz = worldToCell(cellCenter(z) + q * s * TILE * k * 0.9); if (gx < 0 || gz < 0 || gx >= N || gz >= N) return null; const i = gz * N + gx; if (T.type[i] === wt || Math.abs(T.h[i] - H) > 0.5) return { h: T.h[i], w: T.type[i] === wt, k }; } return null; };
    // (a cell the map's own smoothing left half way up between the roadway and the field: over every neighbour that is no roadway; it stood under the bridge as a cone)
    const spur = (x, z, i) => { const h = T.h[i]; if (h > H) return false; let by = 0, top = -1e9; for (let k = 0; k < 9; k++) { const a = x + k % 3 - 1, b = z + (k / 3 | 0) - 1; if (k === 4 || a < 0 || b < 0 || a >= N || b >= N) continue; const j = b * N + a; if (T.type[j] !== wt && Math.abs(T.h[j] - H) <= 0.4) by++; else top = Math.max(top, T.h[j]); } return by > 0 && h - top > 1.2; };
    for (let z = mz - R; z <= mz + R; z++) for (let x = mx - R; x <= mx + R; x++) { if (x < 0 || z < 0 || x >= N || z >= N) continue; const i = z * N + x, dx = (cellCenter(x) - r.mid[0]) / U, dz = (cellCenter(z) - r.mid[1]) / U, a = dx * C + dz * s, b = dz * C - dx * s; if (Math.abs(a) > W / 2 + 6 || Math.abs(b) > L / 2 - 1.5 || T.type[i] === wt || Math.abs(T.h[i] - H) > 0.4 && !spur(x, z, i)) continue; const p = side(x, z, -1), q = side(x, z, 1), n = !p ? q : !q ? p : p.k <= q.k ? p : q; if (n) out.push([i, n.h, n.w ? 1 : 0]); }
    if (out.length) lower(r.S.game, out);
  }
  /** The ground as it is DRAWN at a world point: under a deck the street's, not the road's (`T.heightAt` is the simulation's).
   *  For whatever lies on the ground beside or beneath one: pavements, tram rails, grass (assets/foliage.js reads it while
   *  `decks` is true, and plants by `T.heightAt` on every other map). */
  L122.groundAt = function (T, x, z) { const B = root.Bridges120; return T._drawH120 && B && B._drawnY ? B._drawnY(T, x, z) : T.heightAt(x, z); };
  function layDeck(S, r, u0, u1, v0, v1, along) {
    const B = root.Bridges120, g = S.game, T = S.terrain, N = GRID; if (!B || !B.on || !B.on(g) || r.opts.deckSim === false) return; teachBridges(B);
    const cs = []; for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) cs.push(cellOf(r, u, v)); const xs = cs.map(c => c[0]), zs = cs.map(c => c[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), zA = Math.min(...zs), zB = Math.max(...zs), ax = (r.rot & 1) === (along === 'z' ? 1 : 0) ? 'x' : 'z';
    // the deck runs level at its height over the water; its ends are the two banks
    const surf = TYPE.road, land = []; for (let z = zA; z <= zB; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x; if (T.type[i] !== TYPE.water) { const l = localOf(r, x, z), a = cellOf(r, u0 - 1, l[1]), b = cellOf(r, u1 + 1, l[1]), I2 = c => clamp(c[1], 0, N - 1) * N + clamp(c[0], 0, N - 1); land.push([i, I2(a), I2(b), (l[0] - u0 + 0.5) / (u1 - u0 + 1)]); } T.h[i] = r.deckH; T.type[i] = surf; if (g.obstacles && g.obstacles.at && g.obstacles.at(x, z)) g.obstacles.remove(x, z); }
    const rec = ax === 'x' ? { kind: 'landmark122', ax, s0: x0, s1: x1, c0: zA, c1: zB, lo: zA, hi: zB, site: false } : { kind: 'landmark122', ax, s0: zA, s1: zB, c0: x0, c1: x1, lo: x0, hi: x1, site: false }; rec.land122 = land; B.register(g, rec); r.deckRec = rec;
  }

  // ------------------------------------------------------------------------------ THE NORTHERN RAMP AND ITS UNDERPASS
  /** The viaduct that carries the road down into the town: along z, its south end at the bridge (v = d - 1), its walls
   *  following the road the map laid (each side of a strip `w` cells wide), the street's underpass `at` metres from its
   *  north end: a portal each side, ten metres wide, its slab and the dark under it. */
  function rampParts(r) {
    const D = r.D, W = D.w * CELL, L = D.d * CELL, T = r.S.terrain, N = GRID, c = mulc(COL.conc, 0.6), tr = mulc(COL.conc, 0.75), dk = mulc(COL.concD, 0.42), open = D.open || 0, at0 = open ? -1e4 : r.opts.under === undefined ? L * 0.62 : +r.opts.under, uw = 11;
    const H = (u, v) => { const q = cellOf(r, clamp(u, -1, D.w), clamp(v, -1, D.d)); return T.h[clamp(q[1], 0, N - 1) * N + clamp(q[0], 0, N - 1)] * HSCALE / U - r.baseY / U; };
    // the road's height along the ramp (its middle lanes), the street's beside it
    const mid = (D.w - 1) / 2, road = z => { const v = z / CELL - 0.5, a = Math.floor(v), f = v - a, h = k => (H(Math.floor(mid), k) + H(Math.ceil(mid), k)) / 2; return lerp(h(a), h(a + 1), f); }, low = (s, z) => { const v = clamp(z / CELL - 0.5, 0, D.d - 1), a = Math.floor(v), f = v - a, h = k => H(s > 0 ? D.w : -1, k); return Math.min(road(z), lerp(h(a), h(a + 1), f)); };
    if (!r._lowered) { r._lowered = true; const cells = []; for (let v = 1; v < D.d - 1; v++) for (let u = 0; u < D.w; u++) { const q = cellOf(r, u, v), g = (u + 0.5) / D.w, y = lerp(low(-1, (v + 0.5) * CELL), low(1, (v + 0.5) * CELL), g); if (road((v + 0.5) * CELL) - y > 0.8) cells.push([q[1] * N + q[0], (y * U + r.baseY) / HSCALE - 0.04]); } if (cells.length) lower(r.S.game, cells); }
    return [['ramp', (G, lod) => {
      const n = Math.round(L / (lod > 1 ? 12 : 3)), x0 = -0.2, x1 = W + 0.2, slab = 1.0, AB = 10; for (let i = 0; i < n; i++) {
        const za = L * i / n, zb = L * (i + 1) / n, ya = road(za), yb = road(zb), m = (za + zb) / 2, hole = open ? m > AB && m < L - AB : Math.abs(m - at0) < uw / 2, up = road(m) - Math.min(low(-1, m), low(1, m)); if (up < 0.5) continue; const o = 0.05;
        G.deck(() => G.quad([x0 + 1.9, yb + o, zb], [x1 - 1.9, yb + o, zb], [x1 - 1.9, ya + o, za], [x0 + 1.9, ya + o, za], dk)); for (const s of [-1, 1]) { const a = s < 0 ? x0 : x1 - 1.9, b = s < 0 ? x0 + 1.9 : x1; G.quad([a, yb + 0.2, zb], [b, yb + 0.2, zb], [b, ya + 0.2, za], [a, ya + 0.2, za], mulc(COL.brick, 0.8)); const k = s < 0 ? b : a; G.poly(s < 0 ? [[k, ya + o, za], [k, yb + o, zb], [k, yb + 0.2, zb], [k, ya + 0.2, za]].reverse() : [[k, ya + o, za], [k, yb + o, zb], [k, yb + 0.2, zb], [k, ya + 0.2, za]], tr); }
        for (const s of [-1, 1]) { const x = s > 0 ? x1 : x0, fa = low(s, za) - 0.4, fb = low(s, zb) - 0.4, q = (P, k) => G.poly(s > 0 ? P.slice().reverse() : P, k); // the outer wall, or over the street the slab's edge
          if (hole) { q([[x, ya - slab, za], [x, yb - slab, zb], [x, yb + 0.2, zb], [x, ya + 0.2, za]], c); } else if (yb + 0.2 - fb > 0.3) q([[x, fa, za], [x, fb, zb], [x, yb + 0.2, zb], [x, ya + 0.2, za]], mulc(c, 0.95 + hsh(i, s + 2, 1, 4) * 0.08));
          // the parapet
          const i0 = x - s * 0.34; q([[x, ya + 0.2, za], [x, yb + 0.2, zb], [x, yb + 1.15, zb], [x, ya + 1.15, za]], tr); G.poly(s > 0 ? [[i0, ya + 0.2, za], [i0, yb + 0.2, zb], [i0, yb + 1.15, zb], [i0, ya + 1.15, za]] : [[i0, ya + 0.2, za], [i0, yb + 0.2, zb], [i0, yb + 1.15, zb], [i0, ya + 1.15, za]].reverse(), tr); const a = Math.min(x, i0), b = Math.max(x, i0); G.quad([a, yb + 1.15, zb], [b, yb + 1.15, zb], [b, ya + 1.15, za], [a, ya + 1.15, za], mulc(tr, 1.12));
          if (lod < 2 && i % 2 === 0 && !hole && ya - fa > 1.4) G.box(Math.min(x, x + s * 0.3), fa, za - 0.4, Math.max(x, x + s * 0.3), ya + 0.2, za + 0.4, tr, 1 | 2 | (s > 0 ? 4 : 8)); if (lod < 2 && !hole) q([[x + s * 0.06, ya - 0.55, za], [x + s * 0.06, yb - 0.55, zb], [x + s * 0.06, yb - 0.3, zb], [x + s * 0.06, ya - 0.3, za]], mulc(tr, 1.12)); }
        if (hole) G.quad([x0, ya - slab, za], [x1, ya - slab, za], [x1, yb - slab, zb], [x0, yb - slab, zb], mulc(c, 0.7)); }
      // open below: a row of columns under a cross beam every `open` metres, the slab's ribs from one to the next
      if (open) { for (const q of [0, 1]) { const z = q ? L - AB : AB, y = road(z) - slab + 0.1, f = Math.min(low(-1, z), low(1, z)) - 0.5; if (y - f > 0.5) { G.box(x0, f, z - 0.5, x1, y, z + 0.5, c, 63 & ~48); G.box(x0 - 0.25, y - 0.7, z - 0.7, x1 + 0.25, y, z + 0.7, tr, 63); for (const s of [-1, 1]) { const x = s > 0 ? x1 : x0; G.box(x - 0.45, f, z - 0.6, x + 0.45, road(z) + 1.35, z + 0.6, tr, 31); } } }
        const m = Math.max(1, Math.round((L - 2 * AB) / open)); for (let k = 1; k < m; k++) { const z = AB + (L - 2 * AB) * k / m, y = road(z) - slab, f = Math.min(low(-1, z), low(1, z)) - 0.4; if (y - f < 1.2) continue; G.box(x0 + 0.4, y - 1.1, z - 0.7, x1 - 0.4, y, z + 0.7, tr, 63); for (const u of lod > 1 ? [0.2, 0.8] : [0.12, 0.373, 0.627, 0.88]) { const x = lerp(x0, x1, u); G.box(x - 0.5, f, z - 0.55, x + 0.5, y - 1.1, z + 0.55, c, 15); G.box(x - 0.75, f, z - 0.8, x + 0.75, f + 0.9, z + 0.8, mulc(c, 0.85), 31); } } if (lod < 2) for (const u of [0.12, 0.373, 0.627, 0.88]) { const x = lerp(x0, x1, u); for (let i = 0; i < n; i++) { const za = L * i / n, zb = L * (i + 1) / n; if (road((za + zb) / 2) - Math.min(low(-1, za), low(1, za)) < 1.6) continue; G.bar1([x, road(za) - slab - 0.35, za], [x, road(zb) - slab - 0.35, zb], 0.45, 0.8, mulc(c, 0.85)); } } }
      for (const z of [0, L]) { const y = road(z) + 0.02, f = Math.min(low(-1, z), low(1, z)) - 0.4; if (y - f > 0.6) G.box(x0, f, z - 0.3, x1, y, z + 0.3, c, 63 & ~32); }
      // stairs from the street up both sides of its north end
      const st = r.opts.stairs === undefined ? (open ? null : 5) : r.opts.stairs; if (st !== null && lod < 2) for (const s of [-1, 1]) { const x = s > 0 ? x1 : x0, yT = road(+st) + 0.2, y0 = low(s, +st + 4) - 0.2, h = yT - y0; if (h < 1 || h > 9) continue; const k = Math.ceil(h / 0.17), run = 0.3; for (let i = 0; i < k; i++) { const z = +st + (k - i) * run; G.box(Math.min(x, x + s * 2.2), y0 - 0.3, z - run, Math.max(x, x + s * 2.2), y0 + (i + 1) * h / k, z, { c: mulc(tr, 0.9), top: mulc(tr, 1.05) }, 1 | 16 | (s > 0 ? 4 : 8)); } G.box(Math.min(x, x + s * 2.2), y0 - 0.3, +st - 1.6, Math.max(x, x + s * 2.2), yT, +st, { c: tr, top: mulc(tr, 1.05) }, 31); G.box(Math.min(x + s * 2.2, x + s * 2.45), y0 - 0.3, +st - 1.6, Math.max(x + s * 2.2, x + s * 2.45), yT + 1, +st, tr, 31); }
      // the street's passage through it: its two side walls, the beams across, the portals' posts
      if (!open) for (const q of [-1, 1]) { const z = at0 + q * uw / 2, y = road(z) - slab, f = Math.min(low(-1, z), low(1, z)) - 0.4; if (y - f < 2) continue; if (q > 0) G.quad([x1, f, z], [x0, f, z], [x0, y, z], [x1, y, z], mulc(c, 0.85)); else G.quad([x0, f, z], [x1, f, z], [x1, y, z], [x0, y, z], mulc(c, 0.85)); for (const s of [-1, 1]) { const x = s > 0 ? x1 : x0; G.box(x - 0.5, f, z - 0.6, x + 0.5, road(z) + 1.3, z + 0.6, tr, 31); } }
      if (lod < 2 && !open) for (let k = 1; k < 5; k++) { const x = lerp(x0, x1, k / 5), a = at0 - uw / 2, b = at0 + uw / 2, y = Math.min(road(a), road(b)) - slab; G.box(x - 0.25, y - 0.5, a, x + 0.25, y + 0.2, b, mulc(c, 0.8), 4 | 8 | 32); }
    }]];
  }

  // ------------------------------------------------------------------------------------------------- ST. EUSEBIUS, ARNHEM
  // x 0 the tower's west face .. 84 the choir's end, the axis at z 21. A late-Gothic cross basilica in tuff and brick; its
  // tower stood 93 m. Burnt in the battle: the roofs and the tower's lantern are bare timber and iron.
  function eusebiusParts(r, M) {
    const c = M.wall, tr = M.trim, cz = 21, burnt = r.ruin > 0.25;
    const tower = (G, lod) => { G.lit = 1.15;
      for (let e = 0; e < 4; e++) { G.push(9, 0, cz, e * Math.PI / 2); const t = 8.0, L = 16; G.quad([-9.4, 11.95, 9.4], [9.4, 11.95, 9.4], [8, 13.2, 8.02], [-8, 13.2, 8.02], tr);
        for (const st of [[12, 24, 4], [24, 40, 4], [40, 55, 2]]) { const y0 = st[0], y1 = st[1]; G.push(0, 0, 0); for (const k of [-1, 1]) { G.push(k * 3.3, 0, 0); bay(G, 6.6, y0, y1, { s: 0, w: 3.6, y0: y0 + 1.6, y1: y1 - 1.6, top: 'point' }, st[2] > 2 ? 2 : 2, t, c, lod, true); G.pop(); } for (const k of [-1, 1]) G.box(k * 7.3 - 0.7, y0, t - 0.2, k * 7.3 + 0.7, y1, t, c, 1); if (lod < 2) { G.box(-0.45, y0, t, 0.45, y1, t + 0.5, tr, 13); G.box(-L / 2, y1 - 0.5, t, L / 2, y1, t + 0.4, tr, 1 | 16 | 32); } G.pop(); }
        for (const k of [-1, 1]) { G.push(k * 7.0, 0, 0); buttress(G, 0, 2.2, t, 2.0, [12, 24, 40, 53], c, lod); fiale(G, 0, 52, t + 0.7, 1.3, 9, c, lod); G.pop(); } parapet(G, [-L / 2, t + 0.2], [L / 2, t + 0.2], 55, 1.4, c, lod); G.pop(); }
      G.quad([1, 55, cz + 8], [17, 55, cz + 8], [17, 55, cz - 8], [1, 55, cz - 8], mulc(c, 0.7));
      // the octagon, then the lantern
      const R = 6.3; for (let i = 0; i < 8; i++) { const a = arcPts(9, cz, R, (i + 1.5) / 8 * TAU, (i + 0.5) / 8 * TAU, 1); on(G, a[0], a[1], 0, L => { bay(G, L, 55, 71, { s: 0, w: L * 0.62, y0: 57, y1: 69, top: 'point' }, 2, 0, c, lod, true); parapet(G, [-L / 2, 0.2], [L / 2, 0.2], 71, 1.2, c, lod); }); if (lod < 2) fiale(G, a[1][0], 69, a[1][1], 0.8, 7, c, lod); }
      if (!burnt) { G.ring(9, cz, 71, 76, 4.6, 4.2, 8, COL.lead); G.lathe(9, cz, [[4.8, 76], [5.1, 78], [4.2, 80.5], [2.4, 82], [2.0, 86], [2.6, 87.5], [1.2, 89.5], [0.2, 92]], 8, COL.lead); finial(G, 9, 91.4, cz, 1.2, COL.copper, lod); }
      else if (lod < 2) for (let i = 0; i < 8; i++) { const t = i / 8 * TAU, C = Math.cos(t), s = Math.sin(t); G.bar([9 + C * 4.8, 71, cz + s * 4.8], [9 + C * 3.6, 81, cz + s * 3.6], 0.3, 0.34, COL.char); if (hsh(i, 3, 3, r.seed) > 0.3) G.bar([9 + C * 3.6, 81, cz + s * 3.6], [9 + C * 0.5, 90.5, cz + s * 0.5], 0.24, 0.28, COL.char); const u = (i + 1) / 8 * TAU; G.bar([9 + C * 3.6, 81, cz + s * 3.6], [9 + Math.cos(u) * 3.6, 81, cz + Math.sin(u) * 3.6], 0.24, 0.24, COL.char); }
      G.lit = 1; };
    const vessel = (G, lod) => { G.lit = 1.15; const eave = 24, ridge = 36, hw = 5.6, A = [18, 42], B = [54, 72];
      const hi = (a, b, n) => on(G, a, b, 0, L => { const w = L / n; for (let i = 0; i < n; i++) { G.push(-L / 2 + (i + 0.5) * w, 0, 0); bay(G, w, 13, eave, { s: 0, w: w * 0.56, y0: 15.2, y1: 22.8, top: 'point' }, 3, 0, c, lod, true); G.pop(); } G.box(-L / 2, eave - 0.45, 0, L / 2, eave, 0.4, tr, 1 | 16 | 32); if (lod < 2) for (let i = 0; i <= n; i++) { G.box(-L / 2 + i * w - 0.35, 13, 0, -L / 2 + i * w + 0.35, eave, 0.6, c, 13); } });
      for (const q of [-1, 1]) { const z = cz + q * hw; hi(q > 0 ? [A[0], z] : [A[1], z], q > 0 ? [A[1], z] : [A[0], z], 4); hi(q > 0 ? [B[0], z] : [B[1], z], q > 0 ? [B[1], z] : [B[0], z], 3); if (lod < 2) for (const R of [A, B]) for (let i = 1; i < (R === A ? 4 : 3); i++) { const X = lerp(R[0], R[1], i / (R === A ? 4 : 3)); flyer(G, X, 0.7, cz + q * 15.2, 14.6, z, 20.5, 0.9, c, lod); fiale(G, X, 11.5, cz + q * 15.4, 1.0, 6.5, c, lod); }
        // the aisles' roofs: tiles, or the rafters
        for (const R of [A, B]) { if (!burnt) leanTo(G, R[0], R[1], cz + q * 15, cz + q * hw, 12.4, 14.8, COL.slate); else if (!lod) for (let i = 0; i < 9; i++) { const X = lerp(R[0], R[1], (i + 0.5) / 9); if (hsh(i, q + 2, R[0], r.seed) < 0.4) continue; G.bar([X, 12.2, cz + q * 14.8], [X, 14.8, cz + q * hw], 0.16, 0.22, COL.char); } } }
      // the transept: its two fronts and clerestory
      for (const q of [-1, 1]) { const zf = cz + q * 21; on(G, q > 0 ? [42, zf] : [54, zf], q > 0 ? [54, zf] : [42, zf], 0, L => { bay(G, L, 12, eave + 1, { s: 0, w: 6.4, y0: 12.001, y1: 23, top: 'point' }, 4, 0.35, c, lod, true); wimperg(G, 0, eave + 1, L + 0.6, 12.4, 0.3, 0.4, c, lod, true); for (const k of [-1, 1]) { G.push(k * (L / 2 - 0.6), 0, 0); buttress(G, 0, 1.6, 0.3, 1.5, [10, 20], c, lod); fiale(G, 0, 19, 1.0, 1.1, 9, c, lod); G.pop(); } });
        for (const X of [42, 54]) { const w = X === 42; hi(w ? [X, q > 0 ? cz + hw : zf] : [X, q > 0 ? zf : cz - hw], w ? [X, q > 0 ? zf : cz - hw] : [X, q > 0 ? cz + hw : zf], 2); } }
      // the choir's end: five sides, high, and the ambulatory round it
      const ap = arcPts(72, cz, hw, -Math.PI / 2, Math.PI / 2, 5); for (let i = 0; i < 5; i++) { const a = ap[i + 1], b = ap[i]; on(G, a, b, 0, L => { bay(G, L, 13, eave, { s: 0, w: L * 0.6, y0: 15.2, y1: 22.8, top: 'point' }, 2, 0, c, lod, true); G.box(-L / 2, eave - 0.45, 0, L / 2, eave, 0.4, tr, 1 | 16 | 32); }); if (!burnt) { G.tri([b[0], eave, b[1]], [72, ridge, cz], [a[0], eave, a[1]], COL.slate); if (lod < 2) G.tri([a[0], eave - 0.6, a[1]], [72, 23.4, cz], [b[0], eave - 0.6, b[1]], mulc(COL.renderW, 0.62)); } }
      const am = arcPts(69, cz, 15, -Math.PI / 2, Math.PI / 2, 7); for (let i = 0; i < 7; i++) { const a = am[i + 1], b = am[i]; on(G, a, b, 0, L => { bay(G, L, 0, 12.4, { s: 0, w: L * 0.5, y0: 3.4, y1: 10.8, top: 'point' }, 3, 0, c, lod, true); G.box(-L / 2, 11.9, 0, L / 2, 12.4, 0.35, tr, 1 | 16 | 32); G.box(-L / 2, 0, 0, L / 2, 1.1, 0.22, tr, 1 | 16); }); if (lod < 2) { G.push(b[0], 0, b[1], -Math.atan2(b[1] - cz, b[0] - 69) + Math.PI / 2); buttress(G, 0, 1.0, 0, 1.3, [6, 12], c, lod); G.pop(); } if (!burnt) G.quad([b[0], 12.4, b[1]], [ap[Math.min(5, Math.round(i * 5 / 7))][0], 14.8, ap[Math.min(5, Math.round(i * 5 / 7))][1]], [ap[Math.min(5, Math.round((i + 1) * 5 / 7))][0], 14.8, ap[Math.min(5, Math.round((i + 1) * 5 / 7))][1]], [a[0], 12.4, a[1]], COL.slate); }
      if (!burnt) { G._c = cz; gable2(G, 17, 72, hw + 0.3, eave, ridge, 9, 3, COL.slate, { ruin: 0, seed: 1 }, lod, 'x', 5); G._c = 48; gable2(G, 0.5, 41.5, hw + 0.7, eave, ridge, 7, 3, COL.slate, { ruin: 0, seed: 1 }, lod, 'z', 6); }
      else { rafters(G, 18, 72, cz - hw, eave, cz, ridge, 2.0, COL.char, r, 701); rafters(G, 18, 72, cz + hw, eave, cz, ridge, 2.0, COL.char, r, 702); }
      if (!burnt && lod < 2) { // the pointed vault of the high vessel and the aisles' ceilings, plaster, with their ribs
        const pl = mulc(COL.renderW, 0.62), n = lod ? 6 : 10, V = k => { const t = -1 + 2 * k / n; return [cz + t * hw, 17.4 + 6.2 * Math.pow(1 - Math.pow(Math.abs(t), 1.7), 0.72)]; }; for (let i = 0; i < 9; i++) { const xa = 18 + i * 6, xb = xa + 6; for (let k = 0; k < n; k++) { const a = V(k), b = V(k + 1); G.quad([xa, a[1], a[0]], [xb, a[1], a[0]], [xb, b[1], b[0]], [xa, b[1], b[0]], mulc(pl, 0.94 + (k & 1) * 0.06)); if (!lod) G.bar([xa, a[1] - 0.1, a[0]], [xa, b[1] - 0.1, b[0]], 0.32, 0.36, tr); } }
        for (const q of [-1, 1]) for (const R of [[18, 42], [54, 72]]) { const z0 = cz + q * hw, z1 = cz + q * 14.7, A = Math.min(z0, z1), B = Math.max(z0, z1); G.quad([R[0], 11.7, A], [R[1], 11.7, A], [R[1], 11.7, B], [R[0], 11.7, B], pl); } }
      if (!lod) { for (const R of [[18, 42, 4], [54, 72, 3]]) for (let i = 0; i <= R[2]; i++) for (const q of [-1, 1]) { const X = lerp(R[0], R[1], i / R[2]), Z = cz + q * hw; G.frustum(X, Z, 0, 0.6, 1.0, 0.85, 8, tr); G.frustum(X, Z, 0.6, 9.4, 0.62, 0.62, 10, mulc(c, 1.05)); G.frustum(X, Z, 9.4, 10, 0.62, 0.95, 8, tr); } for (const R of [[18, 42, 4], [54, 72, 3]]) for (const q of [-1, 1]) for (const k of [0, 1]) { const Z = cz + q * hw + (k ? 0.4 : -0.4); on(G, k ? [R[0], Z] : [R[1], Z], k ? [R[1], Z] : [R[0], Z], 0, L => face(G, -L / 2, L / 2, 10, 13, Array.from({ length: R[2] }, (_, i) => ({ s: -L / 2 + (i + 0.5) * L / R[2], w: L / R[2] - 1.5, y0: 10, y1: 12.7, top: 'seg' })), 0, mulc(c, 0.95), false, 8)); }
        if (burnt) { bank(G, 22, 40, cz, 3.0, 1.0, mulc(M.rubble, 0.8), 711); bank(G, 56, 70, cz, 2.8, 0.9, mulc(M.rubble, 0.8), 712); } }
      G.lit = 1; };
    return [['tower', tower], ['vessel', vessel]];
  }
  /** The aisles' and the tower's walls off the wall grid (0-12 m): pointed windows between buttresses. */
  function eusebiusSkin(G, p, lod, M) {
    if (p.u >= 12 || (p.u === 11 && p.e === 1)) return; /* the choir's end is drawn whole */ const c = M.wall, t = 0.35, tw = p.u < 3, ends = (p.v === 0 && p.e === 0) || (p.v === 6 && p.e === 2), ops = p.kind === K_DOOR ? [{ s: 0, w: 1.6, y0: 0, y1: 2.6, top: 'flat', foot: 0 }] : p.kind === K_ARCH ? [{ s: 0, w: 3.6, y0: 0, y1: 2.9, top: 'flat', foot: 0 }] : null;
    if (p.holes || p.kind === K_RUBBLE) { wall(G, p, { col: c, ic: M.inner, t1: t, t0: -0.4, win: PAIR(1.2, 0.2, 2.8) }, lod); return; }
    if (p.kind === K_WINDOW) { const w = 3.0, top = p.L === 3, y0 = p.L === 1 ? 0.7 : 0, o = { s: 0, w, y0: y0 || 0.0001, y1: top ? 2.2 : FL, top: top ? 'point' : 'flat', k: top ? 0.72 : 1 }; if (top && lod < 2) { bay(G, 6, 0, FL, o, 3, t, c, lod, false); face(G, -3, 3, 0, FL, null, t - 0.75, M.inner, true); } else { for (const k of [-1, 1]) G.quad([k > 0 ? w / 2 : -3, 0, t], [k > 0 ? 3 : -w / 2, 0, t], [k > 0 ? 3 : -w / 2, FL, t], [k > 0 ? w / 2 : -3, FL, t], c); if (lod > 1) G.quad([-w / 2, y0, t + 0.02], [w / 2, y0, t + 0.02], [w / 2, FL, t + 0.02], [-w / 2, FL, t + 0.02], COL.glass); else { for (const k of [-1, 1]) G.box(k * (w / 2 + 0.1) - 0.1, y0, t, k * (w / 2 + 0.1) + 0.1, FL, t + 0.14, M.trim, 13); for (const k of [-0.5, 0.5]) G.plain(() => G.box(k - 0.08, y0, t - 0.5, k + 0.08, FL, t - 0.26, M.trim, 15)); for (const k of [-1, 1]) G.quad(k > 0 ? [w / 2, y0, t] : [-w / 2, y0, t - 0.7], k > 0 ? [w / 2, y0, t - 0.7] : [-w / 2, y0, t], k > 0 ? [w / 2, FL, t - 0.7] : [-w / 2, FL, t], k > 0 ? [w / 2, FL, t] : [-w / 2, FL, t - 0.7], mulc(c, 0.78)); for (const k of [-1, 1]) G.quad([k > 0 ? 3 : -w / 2, 0, t - 0.75], [k > 0 ? w / 2 : -3, 0, t - 0.75], [k > 0 ? w / 2 : -3, FL, t - 0.75], [k > 0 ? 3 : -w / 2, FL, t - 0.75], M.inner); } if (y0) { G.quad([-w / 2, 0, t], [w / 2, 0, t], [w / 2, y0, t], [-w / 2, y0, t], c); G.quad([-w / 2, y0, t], [w / 2, y0, t], [w / 2, y0 + 0.3, t - 0.5], [-w / 2, y0 + 0.3, t - 0.5], M.trim); G.quad([w / 2, 0, t - 0.75], [-w / 2, 0, t - 0.75], [-w / 2, y0, t - 0.75], [w / 2, y0, t - 0.75], M.inner); } } }
    else { face(G, -3, 3, 0, FL, lod > 1 ? null : ops, t, c); face(G, -3, 3, 0, FL, lod > 1 ? null : ops, t - 0.75, M.inner, true); if (ops) for (const o of ops) lod > 1 ? G.quad([-o.w / 2, 0, t + 0.03], [o.w / 2, 0, t + 0.03], [o.w / 2, o.y1, t + 0.03], [-o.w / 2, o.y1, t + 0.03], COL.dark) : reveal(G, o, t - 0.75, t, mulc(c, 0.75)); if (ops && !lod && p.kind === K_ARCH) { portal(G, 0, 5.4, 7.4, t + 0.01, 1.1, c, lod, false, 0.12); } }
    if (p.L === 0 && !ops && !lod) { G.box(-3, 0, t, 3, 1.0, t + 0.24, M.trim, 1 | 16); } if (p.L === 3 && !tw) G.box(-3, FL - 0.35, t, 3, FL + 0.1, t + 0.35, M.trim, 1 | 16 | 32);
    if (!tw && !ends) for (const k of [-1, 1]) G.box(k > 0 ? 2.45 : -3, 0, t, k > 0 ? 3 : -2.45, FL, t + (p.L < 2 ? 1.3 : 1.0), c, 1 | (k > 0 ? 8 : 4) | (p.L === 3 ? 16 : 0));
  }
  // ================================================================================================= BERLIN, April 1945
  /** Where splinters and small shells have flaked a stone face: ragged pale patches, a dark pit in the middle of some. */
  function scars(G, w, h, t, n, seed, col, y0, off) { G.plain(() => { for (let i = 0; i < n; i++) { let x = (hsh(seed, i, 201, 1) - 0.5) * w; if (off) x = Math.sign(x || 1) * (off + (Math.abs(x) / (w / 2)) * (3 - off - 0.12)); const y = (y0 || 0) + hsh(seed, i, 202, 1) * h, R = (off ? 0.75 : 1) * 0.1 + Math.pow(hsh(seed, i, 203, 1), 3) * 0.42, m = 6, a = []; for (let k = 0; k < m; k++) { const q = k / m * TAU + hsh(seed, i, k, 2), r = R * (0.6 + hsh(seed, i, k, 3) * 0.6); a.push([x + Math.cos(q) * r, y + Math.sin(q) * r * 0.9, t]); } for (let k = 1; k < m - 1; k++) G.tri(a[0], a[k], a[k + 1], col); if (R > 0.24) { const d = mulc(col, 0.5); for (let k = 1; k < m - 1; k++) G.tri(...[a[0], a[k], a[k + 1]].map(p => [x + (p[0] - x) * 0.45, y + (p[1] - y) * 0.45, t + 0.008]), d); } } }); }
  /** Half a round column standing against a wall at s, its flat side the wall. */
  const halfCol = (G, s, y0, y1, r, t, col, lod) => { const n = lod ? 3 : 7; for (let i = 0; i < n; i++) { const p = q => { const a = Math.PI - q / n * Math.PI; return [s + Math.cos(a) * r, t + Math.sin(a) * r]; }, A = p(i), B = p(i + 1); G.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], col); } };
  /** A big window walled up in brick for the battle, but for the two loopholes the wall grid has. */
  function walled(G, o, t, seed, lod, y0) { if (lod > 1) return; const c = mulc(hex(0x552818), 0.72 + hsh(seed, 1, 1, 7) * 0.2), w = o.w / 2, ops = [-1.5, 1.5].filter(s => Math.abs(s) + 0.45 < w).map(s => ({ s, w: 0.84, y0: Math.max(o.y0 + 0.1, 1.06), y1: Math.min(2.2, o.y1 - 0.1), top: 'flat' })); face(G, -w, w, o.y0, o.y1, ops, t - 0.42, c); face(G, -w, w, o.y0, o.y1, ops, t - 0.66, mulc(c, 0.8), true); for (const q of ops) reveal(G, q, t - 0.66, t - 0.42, mulc(c, 0.6)); }

  // -------------------------------------------------------------------------------------------------- THE REICHSTAG
  // x 6 the west front (the portico out to 0) .. 102 the east, z 0 the north end .. 138 the south. Cornice 24 m, corner
  // towers 41, the dome's iron 75 to the tip of its lantern. Burnt out since 1933, its windows walled up with loopholes.
  function reichSkin(G, p, lod, M) {
    const c = M.wall, tr = M.trim, t = 0.45, court = p.nc === 'o' || p.nc === 'q', win = p.kind === K_WINDOW, base = p.L < 2;
    if (p.kind === K_RUBBLE || p.holes) { wall(G, p, { col: c, ic: M.inner, t1: t, t0: -0.45, win: PAIR(1.1, 0.95, 2.3) }, lod); if (!lod) scars(G, 5.4, 2.8, t + 0.012, 5, p.seed, M.scar); return; }
    const w = court ? 2.6 : p.L === 0 ? 4.0 : 4.2, o = p.L === 0 ? { s: 0, w, y0: 0.95, y1: 2.55, top: 'seg' } : p.L === 1 ? { s: 0, w, y0: 0.5, y1: 2.6, top: 'flat' } : p.L === 2 ? { s: 0, w, y0: 0.9, y1: FL - 0.0001, top: 'flat' } : { s: 0, w, y0: 0.0001, y1: FL - 0.0001, top: 'flat' };
    const ops = win ? [o] : p.kind === K_DOOR ? [{ s: 0, w: 1.8, y0: 0, y1: 2.6, top: 'flat', foot: 0 }] : p.kind === K_ARCH ? [{ s: 0, w: 4.2, y0: 0, y1: 2.95, top: 'flat', foot: 0 }] : null;
    if (lod > 1) { G.quad([-3, 0, t], [3, 0, t], [3, FL, t], [-3, FL, t], c); G.quad([3, 0, -0.45], [-3, 0, -0.45], [-3, FL, -0.45], [3, FL, -0.45], M.inner); if (ops) for (const q of ops) G.quad([-q.w / 2, q.y0, t + 0.04], [q.w / 2, q.y0, t + 0.04], [q.w / 2, q.y1, t + 0.04], [-q.w / 2, q.y1, t + 0.04], win ? mulc(COL.brick, 0.55) : COL.dark); }
    else { face(G, -3, 3, 0, FL, ops, t, c, false, 8); face(G, -3, 3, 0, FL, ops, -0.45, M.inner, true, 8); if (ops) for (const q of ops) reveal(G, q, win ? t - 0.66 : -0.45, t, mulc(c, 0.75), 8); if (win) walled(G, o, t, p.seed, lod); if (lod) ; else if (base) { for (let k = 0; k < 5; k++) { const y = 0.6 * (k + 1); if (ops && y > ops[0].y0 && y < ops[0].y1) { for (const q of [-1, 1]) G.box(q > 0 ? ops[0].w / 2 : -3, y - 0.05, t, q > 0 ? 3 : -ops[0].w / 2, y, t + 0.012, mulc(c, 0.5), 1); } else G.box(-3, y - 0.05, t, 3, y, t + 0.012, mulc(c, 0.5), 1); } }
      else if (!court) { for (const k of [-1, 1]) G.box(k * (w / 2 + 0.22) - 0.22, o.y0 - (p.L === 2 ? 0 : 0), t, k * (w / 2 + 0.22) + 0.22, FL, t + 0.16, tr, 13); if (p.L === 2) { G.box(-w / 2 - 0.5, 0.66, t, w / 2 + 0.5, 0.9, t + 0.4, tr, 63 & ~2); for (let i = 0; i < 9; i++) G.box(-1.9 + i * 0.46, 0.1, t, -1.78 + i * 0.46, 0.66, t + 0.24, tr, 13); } }
      if (!lod) scars(G, 5.6, 2.8, t + 0.014, court ? 1 : 4, p.seed, M.scar, 0, win ? w / 2 + 0.1 : 0); }
    corner(G, p, 0, FL, t, c); if (p.L === 1) G.box(-3, FL - 0.4, t, 3, FL + 0.05, t + 0.45, tr, 1 | 16 | 32); if (p.L === 0) G.box(-3, 0, t, 3, 0.55, t + 0.3, tr, 1 | 16);
    if (!court && !base) { halfCol(G, -3, 0, FL, 0.8, t, tr, lod); if (p.run.i === p.run.n - 1) halfCol(G, 3, 0, FL, 0.8, t, tr, lod); }
  }
  /** 12 m to the balustrade: the arched head of the great window, the small windows over it, entablature, attic. */
  function reichAbove(G, p, lod, M) {
    const c = M.wall, tr = M.trim, t = 0.45, court = p.nc === 'o' || p.nc === 'q', r = p.r; G.push(0, FL, 0);
    if (court) { storey(G, 6, 0, 12, { n: 1, w: 2.6, sill: 1.2, head: 5.5, top: 'round', th: 0.9, col2: M.inner, brick: 0.5 }, t, c, lod, r, p.seed); G.box(-3, 11.5, t, 3, 12, t + 0.4, tr, 1 | 16 | 32); G.pop(); return; }
    const o = { s: 0, w: 4.2, y0: 0.0001, y1: 4.0, top: 'round' }; if (lod > 1) { G.quad([-3, 0, t], [3, 0, t], [3, 13.4, t], [-3, 13.4, t], c); G.quad([-2.1, 0, t + 0.04], [2.1, 0, t + 0.04], [1.6, 3.4, t + 0.04], [-1.6, 3.4, t + 0.04], mulc(COL.brick, 0.55)); G.quad([3, 0, t - 0.9], [-3, 0, t - 0.9], [-3, 13.4, t - 0.9], [3, 13.4, t - 0.9], M.inner); }
    else { face(G, -3, 3, 0, 7.4, [o, { s: 0, w: 2.4, y0: 5.2, y1: 6.7, top: 'flat' }], t, c, false, lod ? 6 : 12); reveal(G, o, t - 0.66, t, mulc(c, 0.75), 12); if (!lod) reveal(G, { s: 0, w: 2.4, y0: 5.2, y1: 6.7, top: 'flat' }, t - 0.66, t, mulc(c, 0.75)); face(G, -3, 3, 0, 7.4, [o, { s: 0, w: 2.4, y0: 5.2, y1: 6.7, top: 'flat' }], t - 0.9, M.inner, true, 6); if (!lod) hood(G, o, 0.44, t, 0.16, tr, 12, false); G.box(-0.35, 3.7, t, 0.35, 4.7, t + 0.5, tr, 13 | 32); if (hsh(p.seed, 3, 3, 3) < 0.7) { const q = outline(o, 8).slice(2), sp = o.y1 - o.w / 2, bk = hex(0x552818, 0.82); G.quad([-o.w / 2, 0, t - 0.42], [o.w / 2, 0, t - 0.42], [o.w / 2, sp, t - 0.42], [-o.w / 2, sp, t - 0.42], bk); for (let i = 0; i < q.length - 1; i++) G.tri([0, sp, t - 0.42], [q[i][0], q[i][1], t - 0.42], [q[i + 1][0], q[i + 1][1], t - 0.42], bk); }
      G.quad([-3, 7.4, t], [3, 7.4, t], [3, 13.4, t], [-3, 13.4, t], c); G.quad([3, 7.4, t - 0.9], [-3, 7.4, t - 0.9], [-3, 13.4, t - 0.9], [3, 13.4, t - 0.9], M.inner); if (!lod) scars(G, 5.6, 2.6, t + 0.014, 4, p.seed + 7, M.scar, 0, 2.6); if (!lod) scars(G, 5.4, 0.9, t + 0.815, 2, p.seed + 9, M.scar, 8.4); }
    for (const s of p.run.i === p.run.n - 1 ? [-3, 3] : [-3]) { halfCol(G, s, 0, 6.5, 0.78, t, tr, lod); if (lod < 2) { for (const q of [[6.5, 6.75, 0.85], [6.75, 7.15, 1.0], [7.15, 7.5, 1.12]]) G.box(s - q[2], q[0], t, s + q[2], q[1], t + q[2], tr, 1 | 4 | 8 | 16 | 32); } }
    G.box(-3, 7.5, t, 3, 8.3, t + 0.95, tr, 1 | 16 | 32); G.box(-3, 8.3, t, 3, 9.4, t + 0.8, c, 1); G.box(-3, 9.4, t, 3, 9.75, t + 1.15, tr, 1 | 16 | 32); G.box(-3, 9.75, t - 0.9, 3, 10.4, t + 1.6, tr, 1 | 16 | 32); if (!lod) for (let i = 0; i < 8; i++) G.box(-2.8 + i * 0.75, 9.4, t + 0.9, -2.5 + i * 0.75, 9.75, t + 1.45, tr, 13 | 32);
    corner(G, p, 0, 10.4, t, c); // the balustrade of the attic, knocked about
    if (hsh(p.seed, 5, 5, r.seed) > r.ruin * 0.5) { G.box(-3, 10.4, t - 0.2, 3, 10.8, t + 0.5, tr, 1 | 2 | 16); if (lod < 2) for (let i = 0; i < 9; i++) G.box(-2.86 + i * 0.68, 10.8, t, -2.62 + i * 0.68, 11.7, t + 0.26, tr, 15); G.box(-3, 11.7, t - 0.1, 3, 12.0, t + 0.42, tr, 63 & ~12); } G.pop();
  }
  const LET = { D: '0001 0161 6197 9793 9360 6000', E: '0001 0181 0565 0080', M: '0001 0154 5491 9190', U: '0102 0230 3060 6092 9291', T: '0191 5150', S: '8861 6121 2108 0826 2674 7482 8260 6020 2002', C: '9861 6131 3107 0703 0330 3060 6092', H: '0001 9091 0595', N: '0001 0190 9091', V: '0150 5091', O: '3161 6197 9793 9360 6030 3003 0307 0731', L: '0100 0080', K: '0001 0491 3690' };
  /** Letters on a wall, `h` high, about s = 0: strokes on a ten by ten grid ("0161": from (0, 1.0) to (0.6, 1.0); a 1 is the top). */
  function letters(G, text, y, t, h, step, col, keep) {
    const g = c => c === '1' ? 1 : +c / 10; G.plain(() => { for (let i = 0; i < text.length; i++) { const q = LET[text[i]]; if (!q || (keep && !keep(i))) continue; const x = (i - (text.length - 1) / 2) * step - 0.42 * h; for (const k of q.split(' ')) G.bar1([x + g(k[0]) * h * 0.94, y + g(k[1]) * h, t], [x + g(k[2]) * h * 0.94, y + g(k[3]) * h, t], h * 0.16, 0.07, col, [0, 0, 1]); } });
  }
  function reichParts(r, M) {
    const c = M.wall, tr = M.trim, ir = mulc(COL.iron, 1.2);
    const towers = (k) => (G, lod) => { for (const T of k) { const X = T[0], Z = T[1]; // 24 m square
      for (let e = 0; e < 4; e++) { G.push(X, 0, Z, e * Math.PI / 2); const t = 11.4; storey(G, 22.8, 24, 26.4, { n: 1, th: 1 }, t, c, lod, r, 801 + e); storey(G, 22.8, 26.4, 34.6, { n: 3, w: 3.4, sill: 1.6, head: 6.6, top: 'round', th: 1, frame: 0.36, key: 1, trim: tr, brick: 0.6, col2: M.inner, pil: 1.3, pilD: 0.5, pcol: tr }, t, c, lod, r, 805 + e); G.box(-11.4, 26.4, t, -9.6, 34.6, t + 0.5, tr, 1 | 4 | 8); G.box(9.6, 26.4, t, 11.4, 34.6, t + 0.5, tr, 1 | 4 | 8); cornice(G, 22.8, 34.6, t, 1.9, 1.5, tr, lod, 1.1); storey(G, 21.6, 36.5, 38.8, { n: 3, w: 2.6, sill: 0.5, head: 1.8, top: 'seg', th: 0.8, trim: tr }, t - 0.6, c, lod, r, 809 + e); G.box(-11, 38.8, t - 1.6, 11, 39.4, t + 0.1, tr, 1 | 2 | 16 | 32); if (!lod) scars(G, 21, 12, t + 0.013, 18, T[2] * 31 + e, M.scar, 24.5); G.pop(); }
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { if (hsh(a, b, 33, T[2]) < r.ruin * 0.35) continue; const p = X - 10.5 + a * 7, q = Z - 10.5 + b * 7; G.quad([p, 38.9, q + 7], [p + 7, 38.9, q + 7], [p + 7, 38.9, q], [p, 38.9, q], mixc(mulc(COL.zinc, 0.5), COL.rust, hsh(a, b, 34, T[2]) * 0.6)); } const gk = kit('group'); for (let e = 0; e < 4; e++) { const sx = e === 0 || e === 3 ? -1 : 1, sz = e < 2 ? -1 : 1; if (hsh(T[2], e, 3, r.seed) < r.ruin * 0.4) continue; G.box(X + sx * 9.6 - 1.2, 38.8, Z + sz * 9.6 - 1.2, X + sx * 9.6 + 1.2, 40.0, Z + sz * 9.6 + 1.2, tr, 31); if (gk && lod < 2) { G.push(X + sx * 9.6, 40.0, Z + sz * 9.6, Math.atan2(sx, sz), 1.35); G.plain(() => G.piece(gk, mulc(tr, 0.9))); G.pop(); } } } };
    const dome = (G, lod) => {
      const X = 54, Z = 69, hx = 17.5, hz = 19, y0 = 33, y1 = 65, n = lod > 1 ? 5 : lod ? 7 : 12;
      for (let e = 0; e < 4; e++) { G.push(X, 0, Z, e * Math.PI / 2); const L = e & 1 ? 2 * hz : 2 * hx, t = e & 1 ? hx : hz; storey(G, L, 23.5, 32, { n: 5, w: 4, sill: 1.6, head: 6.4, top: 'round', th: 0.9, frame: 0.3, trim: tr, col2: M.inner, pil: 1.1, pilD: 0.45, pcol: tr }, t, c, lod, r, 821 + e); cornice(G, L, 31.6, t, 1.5, 1.0, tr, lod, 1.2); G.pop(); }
      // the ribs of the cloister vault, its rings, and the plates still hanging on them
      const K = u => Math.pow(1 - Math.pow(u, 1.9), 0.62), P = (sx, sz, u) => { const k = lerp(0.2, 1, K(u)); return [X + sx * hx * k, lerp(y0, y1, u), Z + sz * hz * k]; };
      const rib = (sx, sz, w) => { for (let i = 0; i < n; i++) if (lod > 1 && w < 0.5) { const a = P(sx, sz, i / n), b = P(sx, sz, (i + 1) / n), f = Math.abs(sx) === 1 ? [0, 0.28] : [0.28, 0]; G.sheet([[a[0] - f[0], a[1], a[2] - f[1]], [a[0] + f[0], a[1], a[2] + f[1]], [b[0] + f[0], b[1], b[2] + f[1]], [b[0] - f[0], b[1], b[2] - f[1]]], ir); } else G.bar(P(sx, sz, i / n), P(sx, sz, (i + 1) / n), w, w * 1.3, ir, [sx, 0, sz]); };
      for (const s of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rib(s[0], s[1], 0.85); for (let i = 1; i < 5; i++) { const q = -1 + i * 0.4; for (const f of [-1, 1]) { if (hsh(i, f + 2, 3, r.seed) > 0.12) rib(q, f, 0.42); if (hsh(i, f + 5, 3, r.seed) > 0.12) rib(f, q, 0.42); } }
      for (let i = 1; i <= (lod > 1 ? 5 : 8); i++) { const u = i / (lod > 1 ? 5.2 : 8.2), a = P(-1, -1, u), b = P(1, -1, u), d = P(1, 1, u), e = P(-1, 1, u); for (const q of [[a, b], [b, d], [d, e], [e, a]]) if (hsh(i, q[0][0] | 0, q[0][2] | 0, r.seed) > 0.08) G.bar(q[0], q[1], 0.32, 0.4, ir); }
      if (!lod) for (let i = 0; i < 26; i++) { const f = (hsh(i, 1, 5, r.seed) * 4) | 0, q = -1 + ((hsh(i, 2, 5, r.seed) * 5) | 0) * 0.4, u = ((hsh(i, 3, 5, r.seed) * 7) | 0) / 8.2, g = v => f < 2 ? P(v, f ? 1 : -1, u) : P(f === 2 ? -1 : 1, v, u), g2 = v => f < 2 ? P(v, f ? 1 : -1, u + 1 / 8.2) : P(f === 2 ? -1 : 1, v, u + 1 / 8.2); G.sheet([g(q), g(q + 0.4), g2(q + 0.4), g2(q)], mulc(COL.copper, 0.6 + hsh(i, 4, 5, 3) * 0.5)); }
      // the lantern: columns, a ring, a crown of iron
      G.ring(X, Z, y1 - 0.6, y1 + 0.6, 5.0, 5.0, 8, ir); for (let i = 0; i < 8; i++) { const t = i / 8 * TAU, p = (R, y) => [X + Math.cos(t) * R, y, Z + Math.sin(t) * R]; G.bar(p(3.6, y1 + 0.4), p(3.3, y1 + 5.4), 0.36, 0.36, ir); if (lod < 2) G.bar(p(3.4, y1 + 5.6), p(0.4, y1 + 9.2), 0.22, 0.26, ir); } G.ring(X, Z, y1 + 5.3, y1 + 5.9, 3.9, 3.9, 8, ir); G.frustum(X, Z, y1 + 8.6, 75, 0.5, 0.05, 6, ir);
    };
    const front = (G, lod) => {
      // the portico: six columns, the frieze for its inscription, the pediment; the steps and the two ramps' walls
      const z0 = 54, z1 = 84, xc = 1.6; for (let i = 0; i < 6; i++) { const z = 56.2 + i * 5.12, n = lod > 1 ? 6 : lod ? 9 : 14; G.box(xc - 1.15, 1.1, z - 1.15, xc + 1.15, 1.8, z + 1.15, tr, 31); G.lathe(xc, z, [[1.05, 1.8], [0.92, 2.3], [0.92, 8], [0.78, 16.4]], n, tr); if (lod < 2) { G.lathe(xc, z, [[0.8, 16.4], [0.95, 17.0], [1.1, 17.6], [1.3, 18.3]], n, tr); G.box(xc - 1.3, 18.3, z - 1.3, xc + 1.3, 18.7, z + 1.3, tr, 63); } else G.box(xc - 1.2, 16.4, z - 1.2, xc + 1.2, 18.7, z + 1.2, tr, 31); if (!lod) for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (hsh(i, k, 9, 1) - 0.5) * 2.2, y = 3 + hsh(i, k, 10, 1) * 12; G.plain(() => G.obox([xc + Math.sin(a) * -0.86, y, z + Math.cos(a) * 0.0 + (hsh(i, k, 11, 1) - 0.5) * 0.9], [0.12, 0.2, 0.18], 0, M.scar)); } }
      G.box(-0.2, 18.7, z0 + 0.4, 6.4, 20.9, z1 - 0.4, c, 63); G.box(-0.7, 20.9, z0, 6.4, 21.8, z1, tr, 63); on(G, [-0.2, z0 + 0.4], [-0.2, z1 - 0.4], 0, L => { const o = { w: L, h: 5.6 }; G.tri([-L / 2, 21.8, 0], [L / 2, 21.8, 0], [0, 21.8 + o.h, 0], mulc(c, 0.9)); for (const k of [-1, 1]) { const A = [k * L / 2, 21.8, 0.6], B = [0, 21.8 + o.h, 0.6]; G.bar1(A, B, 0.9, 0.7, tr, [0, 0, 1]); } if (!lod) { const g = kit('group'); if (g) for (const q of [[-5, 0.8], [0, 1.25], [5, 0.8]]) { G.push(q[0], 21.8, 0.35, 0, q[1]); G.plain(() => G.piece(g, mulc(tr, 0.95))); G.pop(); } letters(G, 'DEM DEUTSCHEN VOLKE', 19.45, 0.04, 0.62, 0.92, mulc(COL.bronze, 0.55), i => hsh(i, 3, 152, 7) > r.ruin * 0.12); scars(G, L * 0.9, 2, 0.02, 14, 77, M.scar, 18.8); } }); G.poly([[-0.5, 21.8, z0], [6.4, 21.8, z0], [6.4, 27.4, 69], [-0.5, 27.4, 69]].reverse(), COL.zinc); G.poly([[-0.5, 21.8, z1], [6.4, 21.8, z1], [6.4, 27.4, 69], [-0.5, 27.4, 69]], COL.zinc);
      G.box(-1.0, 0, z0, 5.6, 1.1, z1, { c: tr, top: mulc(tr, 0.8) }, 31); for (let i = 0; i < (lod > 1 ? 3 : 7); i++) { const n = lod > 1 ? 3 : 7, h = 1.1 * (n - i) / (n + 1), x = -1.0 - i * 5 / n; G.box(x - 5 / n, 0, z0 + 2, x, h, z1 - 2, { c: tr, top: mulc(tr, 0.82) }, 8 | 16 | 3); } for (const z of [z0 - 0.4, z1 - 1.6]) G.box(-6.4, 0, z, -1, 1.9, z + 2, tr, 31);
      if (lod < 2) { bank(G, -4, 4, z0 - 4, 2.6, 1.3, M.rubble, 841); bank(G, -3, 5, z1 + 4, 2.8, 1.5, M.rubble, 842); }
      // the roofs behind the attic: flat, holed, their frames showing
      const D = r.D; for (let v = 0; v < D.d; v++) for (let u = 0; u < D.w; u++) { const q = roomOf(D, at(D, u, v)); if (!q || q.yard || q.c === 'P') continue; const tw = (u < 5 || u > 12) && (v < 4 || v > 18); if (tw) continue; if (hsh(u >> 1, v >> 1, 31, r.seed) < r.ruin * 0.42) { if (!lod) for (let k = 0; k < 3; k++) G.bar([u * 6 + 1 + k * 2, 23.4, v * 6], [u * 6 + 1 + k * 2, 23.4 - hsh(u, v, k, 3), v * 6 + 6], 0.2, 0.34, ir); continue; } G.quad([u * 6, 23.6, v * 6 + 6], [u * 6 + 6, 23.6, v * 6 + 6], [u * 6 + 6, 23.6, v * 6], [u * 6, 23.6, v * 6], mixc(mulc(COL.zinc, 0.5), COL.rust, hsh(u >> 1, v >> 1, 6, 3) * 0.6)); if (!lod) G.quad([u * 6, 23.3, v * 6], [u * 6 + 6, 23.3, v * 6], [u * 6 + 6, 23.3, v * 6 + 6], [u * 6, 23.3, v * 6 + 6], COL.concD); }
      // the plenary hall: its walls up to the dome
      for (let e = 0; e < 4; e++) { G.push(54, 0, 69, e * Math.PI / 2); const t = -(e & 1 ? 18 : 15), L = e & 1 ? 30 : 36; G.push(0, 0, 0, Math.PI); storey(G, L, 12, 23.5, { n: 5, w: 3.6, sill: 1, head: 8, top: 'round', th: 0.5, back: false }, t, mulc(M.inner, 0.9), lod, r, 851 + e); G.pop(); G.pop(); }
    };
    return [['towersn', towers([[18, 12, 1], [90, 12, 2]])], ['towerss', towers([[18, 126, 3], [90, 126, 4]])], ['dome', dome], ['front', front]];
  }
  // ------------------------------------------------------------------------------- PUBLIC BUILDINGS ROUND A COURT
  /** The plan of a block round a yard: rooms two cells deep on the street side, a corridor on the yard's, a staircase in each
   *  corner. `cut` splits the yard with a cross wing. Returns { plan, rooms, stairs }. */
  function ringPlan(w, d, o) {
    o = o || {}; const g = Array.from({ length: d }, () => new Array(w).fill('.')), rooms = {}, stairs = [], L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijlmnpqrstuvxyz'; let li = 0; const next = () => { const c = L[li++ % L.length]; rooms[c] = 'F' + (o.floors || 4); return c; };
    const deep = 3; for (let v = 0; v < d; v++) for (let u = 0; u < w; u++) { const m = Math.min(u, v, w - 1 - u, d - 1 - v); g[v][u] = m < deep - 1 ? '?' : m === deep - 1 ? 'k' : 'o'; } rooms.k = 'F' + (o.floors || 4); rooms.o = 'O';
    if (o.cut) { const u0 = w > d ? (w >> 1) - 1 : deep, u1 = w > d ? u0 + 1 : w - deep - 1, v0 = w > d ? deep : (d >> 1) - 1, v1 = w > d ? d - deep - 1 : v0 + 1; const c = next(); rooms[c] = 'F' + (o.floors || 4); for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) g[v][u] = c; }
    // the rooms: corners first, then runs of three or four along each side
    const fill = (u0, v0, u1, v1) => { const c = next(); for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) if (g[v][u] === '?') g[v][u] = c; };
    fill(0, 0, 1, 1); fill(w - 2, 0, w - 1, 1); fill(w - 2, d - 2, w - 1, d - 1); fill(0, d - 2, 1, d - 1);
    const runs = (n, f) => { let a = 2; while (a < n - 2) { let k = Math.min(n - 2 - a, hsh(a, n, o.seed | 0, 3) < 0.5 ? 3 : 4); if (n - 2 - a - k === 1) k++; f(a, a + k - 1); a += k; } };
    runs(w, (a, b) => fill(a, 0, b, 1)); runs(w, (a, b) => fill(a, d - 2, b, d - 1)); runs(d, (a, b) => fill(0, a, 1, b)); runs(d, (a, b) => fill(w - 2, a, w - 1, b));
    stairs.push([2, 3, 2], [w - 3, d - 4, 0]); if (w > 9) stairs.push([w - 4, 2, 3], [3, d - 3, 1]); return { plan: g.map(r => r.join('')), rooms, stairs };
  }
  /** THE FRONT OF A PUBLIC BUILDING, by its style: `D.style` { ground, col, trim, win, top, order, frame, ped, brick, storeys,
   *  cor }. Four storeys off the wall grid, `storeys` - 4 more over them, a cornice, what is left of a roof. */
  function publicSkin(G, p, lod, M) {
    const s = p.r.D.style, court = p.nc === 'o' || p.nc === 'q', t = 0.4, g = p.L < (s.base || 1), col = court ? M.court || mulc(M.wall, 0.9) : g ? M.base || M.wall : M.wall, W2 = court ? PAIR(1.1, 0.8, 2.45, 'seg') : s.one && !g ? [{ s: 0, w: s.w || 3.9, y0: 0.7, y1: 2.72, top: 'flat' }] : PAIR(s.w2 || 1.2, 0.75, 2.62, g ? 'seg' : s.top || 'flat');
    const o = { col, ic: M.inner, plainIn: 1, plain: !court && s.plain && !g ? 1 : 0, t1: t, t0: -0.35, win: W2, arch: [{ s: 0, w: 4.0, y0: 0, y1: 2.9, top: 'seg', foot: 0 }], door: [{ s: 0, w: 1.6, y0: 0, y1: 2.6, top: 'flat', foot: 0 }] }; if (!o.plain) delete o.plain; wall(G, p, o, lod); if (p.kind === K_RUBBLE) return; if (!lod && !court) { const m = s.scars === undefined ? 4 : s.scars; if (p.kind === K_WINDOW) scars(G, 5.6, 0.6, t + 0.014, m, p.seed, M.scar || mulc(col, 1.35), 0.02); else scars(G, 5.6, 2.8, t + 0.014, m + 2, p.seed, M.scar || mulc(col, 1.35)); } if (p.holes) return;
    if (p.kind === K_WINDOW && !lod) for (const q of W2) { const h = hsh(p.seed, q.s > 0 ? 1 : 2, 41, 1); if (s.brick && h < s.brick * p.r.ruin * 1.4) { if (q.w > 3) walled(G, q, t, p.seed, 0); else { G.box(q.s - q.w / 2, q.y0, t - 0.5, q.s + q.w / 2, 1.05, t - 0.22, mulc(COL.brick, 1.1), 3 | 16); G.box(q.s - q.w / 2, 2.22, t - 0.5, q.s + q.w / 2, q.y1, t - 0.22, mulc(COL.brick, 1.1), 3 | 32); } } else if (!s.bare && h > 0.55 + p.r.ruin * 0.35) pane(G, q, t - 0.26, { panes: 1, frame: mulc(COL.renderW, 0.7) }, p); if (!court) { if (!g) hood(G, q, 0.18, t, 0.1, M.trim, 8); G.box(q.s - q.w / 2 - 0.18, q.y0 - 0.16, t, q.s + q.w / 2 + 0.18, q.y0, t + 0.2, M.trim, 1 | 4 | 8 | 16 | 32); if (s.ped && p.L === (s.base || 1)) { const y = q.y1 + 0.2; G.box(q.s - q.w / 2 - 0.3, y, t, q.s + q.w / 2 + 0.3, y + 0.1, t + 0.28, M.trim, 1 | 4 | 8 | 16 | 32); G.tri([q.s - q.w / 2 - 0.3, y + 0.1, t + 0.24], [q.s + q.w / 2 + 0.3, y + 0.1, t + 0.24], [q.s, y + 0.46, t + 0.24], M.trim); } }
        if (p.r.ruin > 0.4 && h > 0.3 && !s.nosoot) G.plain(() => G.poly([[q.s - q.w * 0.42, q.y1 + 0.03, t + 0.105], [q.s + q.w * 0.42, q.y1 + 0.03, t + 0.105], [q.s + q.w * 0.25, Math.min(FL - 0.02, q.y1 + 0.5), t + 0.105], [q.s - q.w * 0.3, Math.min(FL - 0.02, q.y1 + 0.45), t + 0.105]], mulc(col, 0.35))); }
    if (court) { if (p.L === 3 || p.L === 0) G.box(-3, FL - 0.16, t, 3, FL, t + 0.12, M.trim, 1 | 16 | 32); return; }
    if (g && !lod) for (let k = 1; k < 5; k++) { const y = k * 0.6; if (p.kind === K_WINDOW && y > 0.7 && y < 2.64) { const a = W2[0].w / 2; for (const q of [[-3, -1.5 - a], [-1.5 + a, 1.5 - a], [1.5 + a, 3]]) G.box(q[0], y - 0.05, t, q[1], y, t + 0.012, mulc(col, 0.5), 1); } else if (p.kind === K_SOLID) G.box(-3, y - 0.05, t, 3, y, t + 0.012, mulc(col, 0.5), 1); }
    if (p.L === (s.base || 1) - 1) G.box(-3, FL - 0.24, t, 3, FL + 0.05, t + 0.34, M.trim, 1 | 16 | 32); else if (s.line && !g) G.box(-3, FL - 0.14, t, 3, FL, t + 0.12, M.trim, 1 | 16 | 32); if (p.L === 0) G.box(-3, 0, t, 3, 0.6, t + 0.2, M.trim, 1 | 16);
    if (s.order && !g) for (const q of p.run.i === p.run.n - 1 ? [-3, 3] : [-3]) G.box(q - 0.42, 0, t, q + 0.42, FL, t + 0.26, M.trim, 13);
  }
  function publicAbove(G, p, lod, M) {
    const s = p.r.D.style, court = p.nc === 'o' || p.nc === 'q', r = p.r, n = s.up && s.up[p.c] !== undefined ? s.up[p.c] : Math.max(0, (s.storeys || 5) - 4), blind = !!(s.blind && s.blind.indexOf(p.c) >= 0), t = 0.4, col = blind ? mulc(COL.brick, 1.05) : court ? M.court || mulc(M.wall, 0.9) : M.wall, nk = G.nk; G.push(0, FL, 0);
    const bay2 = Math.floor((p.u + p.v) / 2), gone = r.ruin > 0.15 && hsh(bay2, p.e, 61, r.seed) < r.ruin * (s.fall === undefined ? 0.45 : s.fall); let k = 0; if (!court && s.plain) G.nk = 0.5;
    for (; k < n; k++) { if (gone && hsh(bay2, p.e, 62 + k, r.seed) < 0.6) break; storey(G, 6, k * FL, (k + 1) * FL, blind ? { n: 1, th: 0.75, col2: M.inner } : { n: s.one && !court ? 1 : 2, w: s.one && !court ? s.w || 3.9 : court ? 1.05 : s.w2 || 1.2, sill: 0.75, head: 2.6, top: s.topU || s.top || 'flat', th: 0.75, frame: court ? 0 : 0.18, trim: M.trim, col2: M.inner, brick: s.brick ? s.brick * r.ruin * 0.6 : 0, sillD: 0.2, mull: 2, glassy: s.bare ? 0 : r.ruin > 0.3 ? 0.08 : 0.8, soot: r.ruin > 0.4 ? 0.6 : 0, line: s.line ? 1 : 0, lineD: 0.12 }, t, col, lod, r, p.seed + k); if (s.order && !court) for (const q of p.run.i === p.run.n - 1 ? [-3, 3] : [-3]) G.box(q - 0.42, k * FL, t, q + 0.42, (k + 1) * FL, t + 0.26, M.trim, 13); }
    if (k) corner(G, p, 0, k * FL, t, col); G.nk = nk; const y = k * FL; if (blind && k === n) { G.pop(); return; } if (k === n && !gone) { cornice(G, 6, y, t, court ? 0.5 : s.cor || 1.1, court ? 0.3 : (s.cor || 1.1) * 0.8, M.trim, lod, court ? 0 : 1.0); if (s.attic && !court) { storey(G, 6, y + (s.cor || 1.1), y + (s.cor || 1.1) + s.attic, { n: 1, th: 0.5 }, t - 0.1, col, lod, r, 5); G.box(-3, y + (s.cor || 1.1) + s.attic - 0.25, t - 0.6, 3, y + (s.cor || 1.1) + s.attic, t + 0.1, M.trim, 1 | 2 | 16 | 32); } } else broken(G, 6, y, t, 0.75, 2.8, col, lod, r, p.seed); G.pop();
  }
  /** Its roofs, over the drawn eaves: slopes toward street and yard, whole, holed or rafters only. */
  function publicRoof(r, M) {
    const D = r.D, s = D.style, e = (Math.max(4, s.storeys || 5)) * FL + (s.cor || 1.1), rise = s.rise === undefined ? 5.2 : s.rise; return ['roof', (G, lod) => {
      const flat = rise < 0.6, one = (O, X, L, dp, key) => { G.frame(O, X, [0, 1, 0], [-X[2], 0, X[0]]); // x along the wing, z from its yard side out to the street
        const n = Math.round(L / 6); for (let i = 0; i < n; i++) for (const q of [0, 1]) { const x0 = L * i / n, x1 = L * (i + 1) / n, gone = r.ruin > 0.15 && hsh(i >> 1, q + key, 71, r.seed) < r.ruin * 0.85, z0 = q ? dp + 0.5 : -0.4, zr = dp / 2, P = [[x0, e, z0], [x1, e, z0], [x1, e + rise, zr], [x0, e + rise, zr]]; if (gone) { if (!lod && !flat) rafters(G, x0, x1, z0, e, zr, e + rise, 1.5, COL.char, r, key * 7 + i * 2 + q); continue; } const c = mulc(s.roof || COL.slate, 0.92 + hsh(i, q, key, 3) * 0.14); G.poly(q ? P : P.slice().reverse(), c); if (lod < 2) G.poly(q ? P.slice().reverse() : P, COL.woodD); if (!lod && !flat && s.dormer && q && hsh(i, key, 73, r.seed) < 0.7) { const X2 = (x0 + x1) / 2, z = dp - 1.2, y = e + 0.9; G.box(X2 - 0.8, y, z - 2.6, X2 + 0.8, y + 1.9, z, { c: s.roof || COL.slate }, 4 | 8); G.quad([X2 - 0.8, y, z], [X2 + 0.8, y, z], [X2 + 0.8, y + 1.9, z], [X2 - 0.8, y + 1.9, z], M.trim); G.quad([X2 - 0.5, y + 0.3, z + 0.02], [X2 + 0.5, y + 0.3, z + 0.02], [X2 + 0.5, y + 1.6, z + 0.02], [X2 - 0.5, y + 1.6, z + 0.02], COL.dark); G.quad([X2 - 1, y + 1.85, z + 0.2], [X2 + 1, y + 1.85, z + 0.2], [X2 + 1, y + 2.4, z - 2.6], [X2 - 1, y + 2.4, z - 2.6], s.roof || COL.slate); } } G.pop(); };
      const W = D.w * CELL, H = D.d * CELL, dp = 18; one([0, 0, H - dp], [1, 0, 0], W, dp, 1); one([W, 0, dp], [-1, 0, 0], W, dp, 2); one([W - dp, 0, H - dp], [0, 0, -1], H - 2 * dp, dp, 3); one([dp, 0, dp], [0, 0, 1], H - 2 * dp, dp, 4);
      if (r.ruin > 0.2) for (let i = 0; i < 14; i++) { const k = hsh(i, 1, 81, r.seed), sd = i & 3, a = k * ((sd & 1) ? H : W); if (hsh(i, 2, 81, r.seed) > r.ruin) continue; const p = sd === 0 ? [a, -1.4] : sd === 1 ? [W + 1.4, a] : sd === 2 ? [a, H + 1.4] : [-1.4, a]; heap(G, p[0], 0, p[1], 1.6 + k * 1.6, 0.7 + hsh(i, 3, 81, r.seed) * 1.3, M.rubble, 900 + i); }
    }];
  }
  // ------------------------------------------------------------------------------------- THE KROLL OPERA, THE MOLTKE BRIDGE
  /** The Kroll Opera over the wall grid: the stage house (30 m), the auditorium's bare walls, the porch on the square. */
  function krollParts(r, M) {
    const c = M.wall, tr = M.trim; return [['stage', (G, lod) => {
      // the stage tower's top: ragged, its grid iron hanging in it
      for (let e = 0; e < 4; e++) { G.push(15, 0, 57, e * Math.PI / 2); const L = e & 1 ? 42 : 30, t = e & 1 ? 15.3 : 21.3; storey(G, L, 12, 24, { n: Math.round(L / 6), th: 0.8, col2: M.inner, pil: 0.9, pilD: 0.25 }, t, mulc(COL.brick, 1.05), lod, r, 1031 + e); storey(G, L, 24, 28.5, { n: Math.round(L / 6), w: 1.6, sill: 1.2, head: 3.2, top: 'round', th: 0.8, line: 1, col2: M.inner, trim: tr, gone: i => hsh(i, e, 91, r.seed) < r.ruin * 0.35 }, t, mulc(COL.brick, 1.05), lod, r, 1001 + e); G.pop(); }
      if (lod < 2) for (let i = 0; i < 7; i++) { const z = 38 + i * 6.2; G.bar([-0.3, 25, z], [27, 25 - hsh(i, 1, 1, r.seed) * 7, z + (hsh(i, 2, 1, r.seed) - 0.5) * 5], 0.4, 0.6, COL.iron); } bank(G, 3, 27, 57, 4.2, 1.6, M.rubble, 1011); bank(G, 34, 62, 57, 4, 1.3, M.rubble, 1012);
      if (lod < 2) for (let i = 0; i < 9; i++) { const X = 32 + i * 4; if (hsh(i, 7, 1, r.seed) < r.ruin * 0.6) { G.bar([X, 16.5, 37], [X + 1, 3 + hsh(i, 8, 1, r.seed) * 8, 48 + hsh(i, 9, 1, r.seed) * 16], 0.3, 0.5, COL.iron); continue; } G.bar([X, 17, 36.5], [X, 21, 57], 0.3, 0.5, COL.iron); G.bar([X, 21, 57], [X, 17, 77.5], 0.3, 0.5, COL.iron); }
    }], ['porch', (G, lod) => {
      // the carriage porch before the foyer, toward the Koenigsplatz: three arches, a balcony on them
      const x0 = 90, x1 = 95.6; on(G, [x1, 69], [x1, 45], 0, L => { storey(G, L, 0, 5.4, { n: 4, w: 4.2, sill: 0.001, head: 4.6, top: 'round', th: 0.9, frame: 0.35, key: 1, trim: tr }, 0, c, lod, r, 1021); G.box(-L / 2 - 0.3, 5.2, -5.6, L / 2 + 0.3, 5.7, 0.5, tr, 63); if (lod < 2) for (let i = 0; i <= 30; i++) if (hsh(i, 1, 2, r.seed) > r.ruin * 0.4) G.box(-L / 2 + i * L / 30 - 0.1, 5.7, 0, -L / 2 + i * L / 30 + 0.1, 6.6, 0.25, tr, 15); G.box(-L / 2, 6.55, -0.1, L / 2, 6.8, 0.35, tr, 63); }); for (const z of [45, 69]) on(G, z === 45 ? [x1, z] : [x0, z], z === 45 ? [x0, z] : [x1, z], 0, L => storey(G, L, 0, 5.4, { n: 1, w: 3.6, sill: 0.001, head: 4.4, top: 'round', th: 0.9, trim: tr, frame: 0.3 }, 0, c, lod, r, 1025));
    }], publicRoof2(r, M, [[[90, 0, 0], 36, 42], [[90, 0, 36], 42, 24, undefined, 17.0, 4.2], [[90, 0, 78], 36, 42], [[0, 0, 24], 48, 12, 'n'], [[0, 0, 78], 48, 12, 's']])];
  }
  /** The opera's front to the Koenigsplatz: over the porch seven arched windows six metres high between giant pilasters, square
   *  windows over them; everywhere else a public building's wall. */
  function krollSkin(G, p, lod, M) {
    if (p.c !== 'F' || p.e !== 1 || !p.L || p.holes || p.kind === K_RUBBLE) { publicSkin(G, p, lod, M); return; } const c = M.wall, tr = M.trim, t = 0.4, w = 3.3, o = p.L === 1 ? { s: 0, w, y0: 0.7, y1: FL - 0.0001, top: 'flat' } : p.L === 2 ? { s: 0, w, y0: 0.0001, y1: 2.55, top: 'round' } : null, ops = o ? [o] : [{ s: -1.05, w: 1.15, y0: 0.95, y1: 2.1, top: 'flat' }, { s: 1.05, w: 1.15, y0: 0.95, y1: 2.1, top: 'flat' }];
    if (lod > 1) { G.quad([-3, 0, t], [3, 0, t], [3, FL, t], [-3, FL, t], c); G.quad([3, 0, -0.35], [-3, 0, -0.35], [-3, FL, -0.35], [3, FL, -0.35], M.inner); for (const q of ops) G.quad([q.s - q.w / 2, q.y0, t + 0.04], [q.s + q.w / 2, q.y0, t + 0.04], [q.s + q.w / 2, q.y1, t + 0.04], [q.s - q.w / 2, q.y1, t + 0.04], COL.dark); }
    else { const sg = lod ? 6 : 12; face(G, -3, 3, 0, FL, ops, t, c, false, sg); face(G, -3, 3, 0, FL, ops, -0.35, M.inner, true, sg); for (const q of ops) reveal(G, q, -0.35, t, mulc(c, 0.75), sg); if (o) { for (const k of [-1, 1]) G.box(k * (w / 2 + 0.2) - 0.2, o.y0, t, k * (w / 2 + 0.2) + 0.2, p.L === 1 ? FL : 0.9, t + 0.14, tr, 13); if (p.L === 2) { hood(G, o, 0.42, t, 0.16, tr, sg, false); G.box(-0.25, 2.5, t, 0.25, FL, t + 0.34, tr, 13); } if (!lod) { const gone = hsh(p.v, 5, 5, p.r.seed) < p.r.ruin * 0.8; if (!gone) for (const s of [-0.55, 0.55]) G.plain(() => G.box(s - 0.06, o.y0, 0.02, s + 0.06, p.L === 1 ? FL : 2.0, 0.16, COL.woodD, 15)); } if (p.L === 1) G.box(-w / 2 - 0.6, 0.45, t, w / 2 + 0.6, 0.72, t + 0.4, tr, 63 & ~2); } else if (!lod) for (const q of ops) hood(G, q, 0.18, t, 0.1, tr, 4); if (!lod) scars(G, 5.4, 0.5, t + 0.014, 4, p.seed, M.scar, 0.02); }
    for (const q of p.run.i === p.run.n - 1 ? [-3, 3] : [-3]) { G.box(q - 0.5, 0, t, q + 0.5, FL, t + 0.34, tr, 13); if (p.L === 3 && lod < 2) { G.box(q - 0.66, 2.35, t, q + 0.66, 2.6, t + 0.46, tr, 63 & ~2); G.box(q - 0.58, 1.7, t, q + 0.58, 2.35, t + 0.42, mulc(tr, 0.92), 13); } }
    if (p.L === 3) G.box(-3, FL - 0.35, t, 3, FL, t + 0.5, tr, 1 | 16 | 32); if (p.L === 2) G.box(-3, FL - 0.1, t, 3, FL + 0.12, t + 0.14, tr, 1 | 16 | 32);
  }
  /** The heaps its fronts dropped into the street, along an outline of any shape: `P` its corners clockwise from above. */
  function heapsRound(r, M, P, n) {
    return ['heaps', (G, lod) => { if (!(r.ruin > 0.2)) return; const S = P.map((a, i) => { const b = P[(i + 1) % P.length]; return [a, b, Math.hypot(b[0] - a[0], b[1] - a[1])]; }), all = S.reduce((q, s) => q + s[2], 0);
      for (let i = 0; i < n; i++) { const k = hsh(i, 1, 81, r.seed); if (hsh(i, 2, 81, r.seed) > r.ruin) continue; let t = (i + k) / n * all, j = 0; while (t > S[j][2] && j < S.length - 1) t -= S[j++][2]; const [a, b, L] = S[j], x = (b[0] - a[0]) / L, z = (b[1] - a[1]) / L; heap(G, a[0] + x * t + z * 1.4, 0, a[1] + z * t - x * 1.4, 1.6 + k * 1.6, 0.7 + hsh(i, 3, 81, r.seed) * 1.3, M.rubble, 900 + i); } }];
  }
  /** Roofs over single wings: `[corner, length, depth, along]`; 'e' (left out) a wing north-south, 'n'/'s' east-west, `[x, z]`
   *  any direction (its other side to the right of it). */
  function publicRoof2(r, M, wings) { const s = r.D.style, e = Math.max(4, s.storeys || 5) * FL + (s.cor || 1.1); return ['wings', (G, lod) => { wings.forEach((w, k) => { const L = w[1], dp = w[2], y = w[4] === undefined ? e : w[4], rise = w[5] === undefined ? 4.6 : w[5], a = !w[3] ? [0, 1] : typeof w[3] === 'string' ? [1, 0] : w[3]; G.frame(w[0], [a[0], 0, a[1]], [0, 1, 0], [-a[1], 0, a[0]]); const n = Math.max(1, Math.round(L / 6)); for (let i = 0; i < n; i++) for (const q of [0, 1]) { const x0 = L * i / n, x1 = L * (i + 1) / n, z0 = q ? dp + 0.4 : -0.4, zr = dp / 2, P = [[x0, y, z0], [x1, y, z0], [x1, y + rise, zr], [x0, y + rise, zr]]; if (r.ruin > 0.15 && hsh(i, q + k * 3, 95, r.seed) < r.ruin * (s.burn || 0.95)) { if (!lod && hsh(i, q + k * 3, 96, r.seed) > (s.burn || 0) * 0.3) rafters(G, x0, x1, z0, y, zr, y + rise, 1.6, COL.char, r, 1100 + k * 9 + i * 2 + q); continue; } const c = mulc(s.roof || COL.slate, 0.92 + hsh(i, q, k, 3) * 0.14); G.poly(q ? P : P.slice().reverse(), c); if (lod < 2) G.poly(q ? P.slice().reverse() : P, COL.woodD); } G.pop(); }); }]; }

  /** A MASONRY ARCH BRIDGE along z: `B` { x0, x1 (its faces), spans [[z0, z1, rise]], pier (thickness), spring (over the
   *  water), h (the road), col, trim, bite: [z0, z1, side] where the charge took a corner of it off }. */
  function archBridge(G, B, lod, r) {
    const { x0, x1, spans, h, col, trim } = B, zA = B.z0, zB = B.z1, n = lod > 1 ? 5 : lod ? 9 : 16, arc = s => { const w = s[1] - s[0], R = (w * w / 4 + s[2] * s[2]) / (2 * s[2]), yc = B.spring + s[2] - R, a0 = Math.asin(w / 2 / R); return Array.from({ length: n + 1 }, (_, i) => { const a = lerp(-a0, a0, i / n); return [(s[0] + s[1]) / 2 + Math.sin(a) * R, yc + Math.cos(a) * R]; }); };
    const bd = B.bite, sd = bd ? bd[2] : 0, bit = z => bd && z > bd[0] && z < bd[1], core = mulc(col, 0.55);
    const cut = z => !bit(z) ? 0 : 8.4 * Math.pow(Math.sin((z - bd[0]) / (bd[1] - bd[0]) * Math.PI), 0.65) * (0.78 + 0.4 * hsh(Math.round(z * 1.4), 3, 1, 3)), L0 = z => x0 + (sd < 0 ? cut(z) : 0), L1 = z => x1 - (sd > 0 ? cut(z) : 0);
    for (const s of spans) { const A = arc(s); for (let i = 0; i < n; i++) { const a = A[i], b = A[i + 1], m = (a[0] + b[0]) / 2, X0 = L0(m), X1 = L1(m); if (bd && i < n - 1) { const e = (b[0] + A[i + 2][0]) / 2, u0 = sd < 0 ? X0 : X1, u1 = sd < 0 ? L0(e) : L1(e); if (Math.abs(u0 - u1) > 0.05) G.sheet([[u0, b[1], b[0]], [u1, b[1], b[0]], [u1, h, b[0]], [u0, h, b[0]]], core); } G.quad([X0, a[1], a[0]], [X1, a[1], a[0]], [X1, b[1], b[0]], [X0, b[1], b[0]], mulc(col, 0.62));
        for (const f of [[X0, -1], [X1, 1]]) { const P = [[f[0], a[1], a[0]], [f[0], b[1], b[0]], [f[0], h, b[0]], [f[0], h, a[0]]]; G.poly(f[1] > 0 ? P.reverse() : P, f[0] === (f[1] < 0 ? x0 : x1) ? col : core); if (lod < 2 && f[0] === (f[1] < 0 ? x0 : x1)) { const dx = f[1] * 0.18, U1 = [(a[0] - (s[0] + s[1]) / 2) * 0.03, 0.95], q = [[f[0] + dx, a[1], a[0]], [f[0] + dx, b[1], b[0]], [f[0] + dx, b[1] + 0.95, b[0] * 1 + (b[0] - (s[0] + s[1]) / 2) * 0.05], [f[0] + dx, a[1] + 0.95, a[0] + (a[0] - (s[0] + s[1]) / 2) * 0.05]]; G.poly(f[1] > 0 ? q.reverse() : q, mulc(trim, 0.92 + (i & 1) * 0.12)); } } } }
    // the piers, their cutwaters, the abutments
    const ends = [[zA, spans[0][0]]].concat(spans.slice(0, -1).map((s, i) => [s[1], spans[i + 1][0]])).concat([[spans[spans.length - 1][1], zB]]);
    const cap = Math.min(B.spring + 2.6, h - 0.25), cw = Math.max(0.3, Math.min(B.spring + 1.0, cap - 0.7)); ends.forEach((e, k) => { const inner = k > 0 && k < ends.length - 1, w = e[1] - e[0], zc = (e[0] + e[1]) / 2; G.box(x0, -0.1, e[0], x1, h, e[1], col, 15); G.box(x0, -7, e[0], x1, -0.1, e[1], COL.deep, 15); if (inner) for (const f of [[x0, -1], [x1, 1]]) { const m = lod > 1 ? 3 : 7, R = w * 0.72; for (const y of [[-7, -0.1, 1, 1], [-0.1, cw, 1, 1], [cw, cap, 1, 0.1]]) for (let i = 0; i < m; i++) { const p = (j, q) => { const a = -Math.PI / 2 + j / m * Math.PI; return [f[0] + f[1] * Math.cos(a) * R * 1.3 * q, zc + Math.sin(a) * R * q]; }, a = p(i, y[2]), b = p(i + 1, y[2]), c = p(i, y[3]), d = p(i + 1, y[3]); const Q = [[a[0], y[0], a[1]], [b[0], y[0], b[1]], [d[0], y[1], d[1]], [c[0], y[1], c[1]]]; G.poly(f[1] > 0 ? Q.reverse() : Q, y[1] < 0 ? COL.deep : y[3] < 1 ? trim : mulc(col, 0.85)); } if (lod < 2) { G.box(Math.min(f[0], f[0] + f[1] * 1.0), Math.min(B.spring + 2.2, cap - 0.4), zc - 1.1, Math.max(f[0], f[0] + f[1] * 1.0), h + 0.6, zc + 1.1, trim, 63 & ~32); } } });
    // the road, its pavements, the parapets with their panels
    if (bd) { const q = lod > 1 ? 4 : 12; for (let i = 0; i < q; i++) { const a = lerp(bd[0], bd[1], i / q), b = lerp(bd[0], bd[1], (i + 1) / q), c = (a + b) / 2, X0 = L0(c), X1 = L1(c), k = sd < 0 ? X0 : X1; G.deck(() => G.quad([X0, h, b], [X1, h, b], [X1, h, a], [X0, h, a], mulc(COL.concD, 0.45))); G.sheet([[k, h - 0.7, a], [k, h - 0.7, b], [k, h, b], [k, h, a]], core); } }
    const m = Math.round((zB - zA) / 3), y = h - (B.sink || 0); for (let i = 0; i < m; i++) { const a = lerp(zA, zB, i / m), b = lerp(zA, zB, (i + 1) / m), c = (a + b) / 2, X0 = x0, X1 = x1; if (!bd || b <= bd[0] || a >= bd[1]) G.deck(() => G.quad([X0, y, b], [X1, y, b], [X1, y, a], [X0, y, a], mulc(COL.concD, 0.45))); else { if (a < bd[0]) G.deck(() => G.quad([X0, y, bd[0]], [X1, y, bd[0]], [X1, y, a], [X0, y, a], mulc(COL.concD, 0.45))); if (b > bd[1]) G.deck(() => G.quad([X0, y, b], [X1, y, b], [X1, y, bd[1]], [X0, y, bd[1]], mulc(COL.concD, 0.45))); } if (lod < 2) for (const f of [[x0, 1], [x1, -1]]) { if (bit(c) && (f[1] > 0) === (sd < 0)) continue; const p0 = Math.min(f[0], f[0] + f[1] * 4.2), p1 = Math.max(f[0], f[0] + f[1] * 4.2); G.box(p0, h, a, p1, h + 0.16, b, { c: trim, top: mulc(COL.concD, 0.62) }, 16 | 4 | 8); }
      for (const f of [[x0, 1], [x1, -1]]) { if (bit(c) && (f[1] > 0) === (sd < 0)) continue; if (r.ruin > 0.2 && hsh(i, f[1] + 2, 5, r.seed) < r.ruin * 0.22) continue; const p0 = Math.min(f[0] - f[1] * 0.15, f[0] + f[1] * 0.35), p1 = Math.max(f[0] - f[1] * 0.15, f[0] + f[1] * 0.35); G.box(p0, h, a, p1, h + 1.1, b, col, 4 | 8 | 1 | 2); G.box(p0 - 0.08, h + 1.0, a, p1 + 0.08, h + 1.22, b, trim, 63); if (!lod && (i & 1)) G.box(p0 - 0.1, h, a - 0.3, p1 + 0.1, h + 1.35, a + 0.3, trim, 31); } }
    if (B.bite && lod < 2) { const sc = mulc(col, 0.85); sc.stone = true; for (let i = 0; i < 7; i++) heap(G, sd < 0 ? x0 + 2 + hsh(i, 1, 2, 3) * 5 : x1 - 2 - hsh(i, 1, 2, 3) * 5, -0.6, lerp(B.bite[0], B.bite[1], (i + 0.5) / 7), 2.4, Math.min(1.6, h * 0.4), sc, 1200 + i); }
  }
  const MOLTKE = { x0: 1.65, x1: 28.35, z0: -1, z1: 79, spring: 1.6, spans: [[3, 10.5, 2.4], [13.5, 29.5, 3.6], [32, 46, 3.4], [48.5, 64.5, 3.6], [67.5, 75, 2.4]], bite: [16, 27, -1] };
  /** The spans of an arch bridge for a deck `h` over the water: sprung 5.6 m under it, or just over the river, their crowns at
   *  least 1.3 m under the road. */
  const underDeck = (h, spans, rise) => { const spring = Math.max(0.5, h - 5.6), k = clamp((h - 1.3 - spring) / rise, 0.12, 1); return { spring, spans: spans.map(q => [q[0], q[1], q[2] * k]) }; };
  function moltkeParts(r) { const c = mulc(COL.redsand, 0.62), tr = mulc(COL.redsand, 0.8); return [['span', (G, lod) => { G.nk = 0.5; archBridge(G, Object.assign({}, MOLTKE, underDeck(r.deck, MOLTKE.spans, 3.6), { h: r.deck, sink: r.opts.paved ? 0.2 : 0, col: c, trim: tr, bite: r.ruin > 0.2 ? MOLTKE.bite : null }), lod, r); // (`paved`: the map lays the roadway itself, in its ground's own setts) the lamps, and trophies on the end piers
      if (lod > 1) return; const k = kit('group'); for (const z of [1, 77]) for (const x of [1.9, 28.1]) { G.box(x - 1.1, r.deck, z - 1.1, x + 1.1, r.deck + 2.4, z + 1.1, tr, 31); if (k) { G.push(x, r.deck + 2.4, z, x < 15 ? -Math.PI / 2 : Math.PI / 2, 1.0); G.plain(() => G.piece(k, mulc(tr, 0.9))); G.pop(); } } for (const z of [12, 30.7, 47.2, 66]) for (const x of [1.8, 28.2]) { G.box(x - 0.1, r.deck + 1.2, z - 0.1, x + 0.1, r.deck + 5, z + 0.1, COL.iron, 15); G.frustum(x, z, r.deck + 5, r.deck + 5.6, 0.18, 0.28, 6, COL.iron, 0, 3); } }]].map(q => [q[0], (G, lod) => { q[1](G, lod); G.nk = 1; }]); }

  // ============================================================================================ STALINGRAD, autumn 1942
  /** A dead crocodile and six children dancing round it: the fountain on the station square. */
  function fountain(G, lod, X, Z, r) {
    const st = mulc(COL.lime, 0.85), wh = mulc(COL.renderW, 0.95), n = lod > 1 ? 10 : 24; G.ring(X, Z, 0, 0.65, 5.6, 5.5, n, st); G.ring(X, Z, 0.65, 0.66, 5.5, 4.9, n, mulc(st, 1.1)); for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; G.quad([X + Math.cos(a) * 4.9, 0.12, Z + Math.sin(a) * 4.9], [X + Math.cos(b) * 4.9, 0.12, Z + Math.sin(b) * 4.9], [X + Math.cos(b) * 4.9, 0.66, Z + Math.sin(b) * 4.9], [X + Math.cos(a) * 4.9, 0.66, Z + Math.sin(a) * 4.9], mulc(st, 0.8)); G.tri([X, 0.12, Z], [X + Math.cos(b) * 4.9, 0.12, Z + Math.sin(b) * 4.9], [X + Math.cos(a) * 4.9, 0.12, Z + Math.sin(a) * 4.9], mulc(COL.dust, 0.5)); }
    G.frustum(X, Z, 0.1, 0.75, 2.4, 2.2, 8, st, 0, 1); G.plain(() => { const ch = kit('child'), cr = kit('croc'); if (cr) { G.push(X, 0.75, Z, 0.4, 1.25); G.piece(cr, mulc(wh, 0.85)); G.pop(); } for (let i = 0; i < 6; i++) { if (r.ruin > 0.2 && hsh(i, 3, 1, r.seed) < r.ruin * 0.2) continue; const a = i / 6 * TAU + 0.3, x = X + Math.cos(a) * 1.72, z = Z + Math.sin(a) * 1.72; if (ch) { G.push(x, 0.75, z, Math.PI / 2 - a, 1.18); G.piece(ch, wh); G.pop(); } else G.box(x - 0.15, 0.75, z - 0.15, x + 0.15, 2.1, z + 0.15, wh, 31); } }); if (lod < 2) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; G.plain(() => G.obox([X + Math.cos(a) * 5.2, 0.76, Z + Math.sin(a) * 5.2], [0.2, 0.1, 0.24], -a, mulc(COL.copper, 0.8))); }
  }
  /** The station's middle: the hall's great arched window between two square turrets (Stalingrad I, rebuilt 1927-31). */
  function stationParts(r, M) { const c = M.wall, tr = M.trim, Z = r.D.d * CELL, zm = Z / 2; return [['hall', (G, lod) => {
      for (const f of [[[45, Z + 0.02], [75, Z + 0.02]], [[75, -0.02], [45, -0.02]]]) on(G, f[0], f[1], 0, L => { storey(G, 18, 12, 19.5, { n: 1, w: 12, sill: 0.001, head: 6.2, top: 'round', th: 0.9, frame: 0.5, trim: tr, col2: M.inner, mull: 6, mm: 0.24, join: tr, glassy: 1 }, 0.4, c, lod, r, 1301); for (const k of [-1, 1]) { G.push(k * 12, 0, 0); storey(G, 6, 12, 21, { n: 1, w: 2.2, sill: 1.5, head: 6.4, top: 'round', th: 0.9, frame: 0.3, trim: tr, col2: M.inner }, 0.6, c, lod, r, 1303); cornice(G, 6, 21, 0.6, 0.9, 0.6, tr, lod, 1); G.pop(); } G.push(0, 0, 0); cornice(G, 18, 19.5, 0.4, 1.0, 0.7, tr, lod, 1.1); broken(G, 18, 20.5, 0.4, 0.8, 2.2, c, lod, r, 1305); G.pop(); }); for (const X of [45, 75]) on(G, X === 45 ? [X, 0] : [X, Z], X === 45 ? [X, Z] : [X, 0], 0, L => storey(G, L, 12, 17, { n: 5, w: 1.6, sill: 1.2, head: 3.6, top: 'round', th: 0.8, col2: M.inner, gone: i => hsh(i, X, 3, r.seed) < r.ruin * 0.4 }, 0.3, c, lod, r, 1307));
      if (lod < 2) { rafters(G, 46, 74, 1, 17, zm, 25, 3, COL.iron, r, 1311, 0.3); rafters(G, 46, 74, Z - 1, 17, zm, 25, 3, COL.iron, r, 1312, 0.3); bank(G, 50, 70, zm, 3, 1.1, M.rubble, 1313); }
    }], publicRoof2(r, M, [[[0, 0, 0], 45, Z, 'n', 12.6, 5], [[75, 0, 0], 45, Z, 'n', 12.6, 5]])]; }
  /** The station's long fronts: the two lower storeys share one arched window a bay, 4.2 m wide and 4.5 high, its iron bars
   *  mostly blown out; pilasters between. The storeys over them, its ends and doorways are a public building's. */
  function stationSkin(G, p, lod, M) {
    if (p.L > 1 || !p.out || (p.e & 1) || p.holes || p.kind !== K_WINDOW) { publicSkin(G, p, lod, M); return; } const c = p.L ? M.wall : M.base || M.wall, tr = M.trim, t = 0.4, w = 4.2, o = p.L ? { s: 0, w, y0: 0.0001, y1: 2.35, top: 'round' } : { s: 0, w, y0: 0.9, y1: FL - 0.0001, top: 'flat' };
    if (lod > 1) { G.quad([-3, 0, t], [3, 0, t], [3, FL, t], [-3, FL, t], c); G.quad([3, 0, -0.35], [-3, 0, -0.35], [-3, FL, -0.35], [3, FL, -0.35], M.inner); G.quad([-w / 2, o.y0, t + 0.04], [w / 2, o.y0, t + 0.04], [w / 2 - (p.L ? 0.5 : 0), p.L ? 1.9 : FL, t + 0.04], [-w / 2 + (p.L ? 0.5 : 0), p.L ? 1.9 : FL, t + 0.04], COL.dark); }
    else { const sg = lod ? 6 : 12; face(G, -3, 3, 0, FL, [o], t, c, false, sg); face(G, -3, 3, 0, FL, [o], -0.35, M.inner, true, sg); reveal(G, o, -0.35, t, mulc(c, 0.75), sg); if (p.L) { hood(G, o, 0.34, t, 0.14, tr, sg, false); G.box(-0.22, 2.3, t, 0.22, 2.86, t + 0.3, tr, 13); } else { for (const k of [-1, 1]) G.box(k * (w / 2 + 0.16) - 0.16, 0.9, t, k * (w / 2 + 0.16) + 0.16, FL, t + 0.12, tr, 13); G.box(-w / 2 - 0.4, 0.7, t, w / 2 + 0.4, 0.92, t + 0.32, tr, 63 & ~2); }
      if (!lod) { G.plain(() => { for (let k = 0; k < 4; k++) { const x = -1.05 * 1.5 + k * 1.05; if (hsh(p.u, k, p.e + 7, p.r.seed) < p.r.ruin * 0.9) continue; G.box(x - 0.05, o.y0, 0, x + 0.05, p.L ? 1.6 : FL, 0.12, COL.iron, 15); } if (hsh(p.u, p.L, 9, p.r.seed) > p.r.ruin * 0.7) G.box(-w / 2, 1.4, 0, w / 2, 1.5, 0.12, COL.iron, 3 | 16 | 32); }); scars(G, 5.6, 2.4, t + 0.014, 3, p.seed, M.scar, 0.3, w / 2 + 0.36); } }
    for (const q of p.run.i === p.run.n - 1 ? [-3, 3] : [-3]) G.box(q - 0.42, 0, t, q + 0.42, FL, t + 0.26, tr, 13); if (p.L) G.box(-3, FL - 0.16, t, 3, FL + 0.04, t + 0.3, tr, 1 | 16 | 32); else G.box(-3, 0, t, 3, 0.6, t + 0.2, tr, 1 | 16);
  }
  /** The mill's loft and what the shells left of its upper storeys. */
  const millStyle = { bare: 1, storeys: 5, base: 0, order: 1, line: 1, brick: 0.25, cor: 0.7, top: 'seg', topU: 'seg', w2: 1.35, scars: 4, fall: 0.8, roof: COL.rust, rise: 0.4 };
  /** THE GRAIN ELEVATOR: thirty concrete silos in three rows under a gallery, the lift tower at their north end. */
  function elevatorParts(r, M) {
    const c = M.wall, tr = mulc(c, 1.08), H = 30, W = 24; return [['silos', (G, lod) => {
      const n = lod > 1 ? 5 : lod ? 7 : 12, R = 4; for (const side of [0, W]) for (let i = 0; i < 9; i++) { const z = 28 + i * 8, s = side ? 1 : -1; for (let k = 0; k < n; k++) { const p = j => { const a = -Math.PI / 2 + j / n * Math.PI; return [side + s * (Math.cos(a) * R - 2.6), z + Math.sin(a) * R]; }, a = p(k), b = p(k + 1); const Q = [[a[0], 3.2, a[1]], [b[0], 3.2, b[1]], [b[0], H, b[1]], [a[0], H, a[1]]]; G.poly(s > 0 ? Q.slice().reverse() : Q, mulc(c, 0.95 + hsh(i, side, 1, 4) * 0.1)); } }
      G.box(-0.2, H, 23.8, W + 0.2, H + 0.7, 96.2, tr, 63); G.box(4, H + 0.7, 24, W - 4, H + 5.4, 95, c, 31); if (lod < 2) for (const f of [[[4, 24], [4, 95]], [[20, 95], [20, 24]]]) on(G, f[0], f[1], 0, L => { for (let i = 0; i < 16; i++) G.quad([-L / 2 + 1.6 + i * 4.4, H + 2.1, 0.02], [-L / 2 + 4.2 + i * 4.4, H + 2.1, 0.02], [-L / 2 + 4.2 + i * 4.4, H + 4.2, 0.02], [-L / 2 + 1.6 + i * 4.4, H + 4.2, 0.02], COL.dark); }); on(G, [W, 96], [0, 96], 0, L => { }); on(G, [0, 96], [W, 96], 0, L => { storey(G, L, 3.2, H, { n: 1, th: 0.6 }, 0, c, lod, r, 1401); });
      // where shells opened the walls: black holes with the bars bent out of them
      for (let i = 0; i < 11; i++) { const side = hsh(i, 1, 2, r.seed) < 0.5 ? 0 : 1, z = 28 + ((hsh(i, 2, 2, r.seed) * 9) | 0) * 8 + (hsh(i, 3, 2, r.seed) - 0.5) * 3, y = 6 + hsh(i, 4, 2, r.seed) * 21, q = 0.6 + hsh(i, 5, 2, r.seed) * 1.3, x = side ? W + 1.43 : -1.43, s = side ? 1 : -1, P = Array.from({ length: 8 }, (_, k) => { const a = k / 8 * TAU, m = q * (0.7 + hsh(i, k, 6, 2) * 0.5); return [x, y + Math.sin(a) * m, z + Math.cos(a) * m]; }); G.plain(() => { for (let k = 1; k < 7; k++) G.sheet([P[0], P[k], P[k + 1]], COL.dark); }); if (!lod) for (let k = 0; k < 6; k++) G.bar(P[k], [x + s * (0.4 + hsh(i, k, 7, 2) * 0.7), P[k][1] * 0.8 + y * 0.2 - 0.2, P[k][2] * 0.7 + z * 0.3], 0.05, 0.05, COL.rust); }
    }], ['tower', (G, lod) => {
      for (let e = 0; e < 4; e++) { G.push(12, 0, 12, e * Math.PI / 2); storey(G, 24, 12, H, { n: 4, w: 1.8, sill: 1.2, head: 3.4, top: 'flat', th: 0.6, back: false }, 12.3, c, lod, r, 1411 + e); for (const y of [18, 24, 30, 36]) { storey(G, 24, y, y + (y === 36 ? 5 : 6), { n: 4, w: y > 30 ? 2.6 : 1.8, sill: 1.4, head: 3.6, top: 'flat', th: 0.6, col2: mulc(c, 0.7), soot: 0.4, gone: i => y === 36 && hsh(i, e, 3, r.seed) < r.ruin * 0.4 }, 12.32, c, lod, r, 1415 + e + y); } for (const s of [-12, -6, 0, 6, 12]) G.box(s - 0.45, 0, 12.3, s + 0.45, 36, 12.72, tr, 13); G.box(-12.4, 41, 11.6, 12.4, 41.8, 12.9, tr, 1 | 2 | 16 | 32); G.pop(); }
      G.quad([0, 41.2, 24], [24, 41.2, 24], [24, 41.2, 0], [0, 41.2, 0], mulc(COL.concD, 0.6)); bank(G, -2, 26, -2.2, 2.6, 1.3, M.rubble, 1421); if (lod < 2) for (let i = 0; i < 6; i++) heap(G, i & 1 ? 26.4 : -2.4, 0, 30 + i * 11, 2.2, 1.0, M.rubble, 1430 + i);
    }]];
  }
  /** Hipped roofs over rectangles [x0, x1, z0, z1, eaves, rise] and the chimneys through them [x, z]: some slopes holed or
   *  burnt to the rafters by the record's ruin. */
  function hipRoof(r, M, rects, stacks) {
    const col = r.D.style.roof || COL.slate; return ['hips', (G, lod) => { rects.forEach((q, k) => {
      const x0 = q[0] - 0.4, x1 = q[1] + 0.4, z0 = q[2] - 0.4, z1 = q[3] + 0.4, y = q[4], h = q[5], w = x1 - x0, d = z1 - z0, m = Math.min(w, d) / 2, A = [x0, y, z0], B = [x1, y, z0], C = [x1, y, z1], E = [x0, y, z1], P = w >= d ? [x0 + m, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z0 + m], Q = w >= d ? [x1 - m, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z1 - m];
      const S4 = w >= d ? [[E, C, Q, P], [B, A, P, Q], [C, B, Q], [A, E, P]] : [[A, E, Q, P], [C, B, P, Q], [B, A, P], [E, C, Q]];
      S4.forEach((f, i) => { const n = lod > 1 ? 1 : Math.max(2, Math.round(Math.hypot(f[1][0] - f[0][0], f[1][2] - f[0][2]) / 4)), L = t => f[0].map((v, j) => lerp(v, f[1][j], t)), top = t => f.length === 3 ? f[2] : f[3].map((v, j) => lerp(v, f[2][j], t)); for (let j = 0; j < n; j++) for (let g = 0; g < (lod > 1 ? 1 : 2); g++) { const G2 = lod > 1 ? 1 : 2, a = j / n, b = (j + 1) / n, p = (t, u) => { const lo = L(t), hi = top(t); return lo.map((v, c) => lerp(v, hi[c], u)); }, R4 = [p(a, g / G2), p(b, g / G2), p(b, (g + 1) / G2), p(a, (g + 1) / G2)]; if (r.ruin > 0.12 && lod < 2 && hsh(j + i * 9, g + k * 5, 121, r.seed) < r.ruin * 1.1) { if (!lod) for (const t of [0.15, 0.5, 0.85]) G.bar(p(lerp(a, b, t), g / G2), p(lerp(a, b, t), (g + 1) / G2), 0.14, 0.2, COL.char); continue; } const c = mulc(col, 0.93 + hsh(j, i, g + k, 3) * 0.12); G.poly(R4, c); if (lod < 2) G.poly(R4.slice().reverse(), COL.woodD); } });
    }); for (const c of stacks || []) { const y = rects[0][4] - 0.5; G.box(c[0] - 0.45, y, c[1] - 0.45, c[0] + 0.45, rects[0][4] + rects[0][5] + 1.3, c[1] + 0.45, mulc(COL.brick, 1.05), 31); if (!lod) G.box(c[0] - 0.55, rects[0][4] + rects[0][5] + 0.9, c[1] - 0.55, c[0] + 0.55, rects[0][4] + rects[0][5] + 1.1, c[1] + 0.55, mulc(COL.brick, 1.2), 63); } }];
  }
  // --------------------------------------------------------------------------------- THE BRANDENBURG GATE, 1791 (30 April 1945)
  // x 0 the west (the Tiergarten) .. 12 the east (Pariser Platz), the gatehouses out to 18; z 0 the north end .. 66, the middle
  // of the middle passage at 33. Six rows of wall between two Doric columns, five passages; 11 m deep, 20.3 m to the attic's
  // top, 26 m to the Quadriga's. The rows stand within 0.7 m of the wall grid's edges.
  const BBG = { row: [18.25, 23.78, 29.31, 36.69, 42.22, 47.75], x0: 0.5, x1: 11.5, col: 13.5, r: 0.865 };
  /** A Doric column: drum tapering with a little swell, echinus, abacus. `cut` metres stand of a broken one. */
  function doric(G, x, z, y, h, r, col, lod, cut) {
    const n = lod > 1 ? 6 : lod ? 10 : 20, H = cut || h - r * 0.62; G.lathe(x, z, cut ? [[r, y], [r * 0.985, y + H * 0.5], [r * 0.96, y + H]] : [[r, y], [r * 0.975, y + H * 0.35], [r * 0.9, y + H * 0.7], [r * 0.8, y + H]], n, col); if (cut) { G.frustum(x, z, y + H - 0.02, y + H + 0.5, r * 0.9, r * 0.2, 7, mulc(col, 0.8), 0.3); return; }
    if (lod < 2) { G.lathe(x, z, [[r * 0.82, y + H], [r * 1.0, y + H + r * 0.16], [r * 1.16, y + H + r * 0.3]], n, mulc(col, 1.05)); if (!lod) for (let i = 0; i < n; i += 1) { const a = (i + 0.5) / n * TAU; if (i & 1) continue; G.plain(() => { const p = (q, R, yy) => [x + Math.cos(q) * R, yy, z + Math.sin(q) * R], w = 0.09; G.quad(p(a + w, r * 0.995, y + 0.3), p(a - w, r * 0.995, y + 0.3), p(a - w, r * 0.815, y + H * 0.98), p(a + w, r * 0.815, y + H * 0.98), mulc(col, 0.72)); }); } }
    G.box(x - r * 1.2, y + H + r * 0.28, z - r * 1.2, x + r * 1.2, y + h, z + r * 1.2, mulc(col, 1.05), 63);
  }
  /** The Doric entablature along a run (its face at t): architrave, triglyphs and metopes, cornice. y to y + 3.4. */
  function doricBand(G, L, y, t, col, lod, k) {
    const tr = mulc(col, 1.08); G.quad([-L / 2, y, t], [L / 2, y, t], [L / 2, y + 1.15 * k, t], [-L / 2, y + 1.15 * k, t], col); G.box(-L / 2, y + 1.05 * k, t, L / 2, y + 1.2 * k, t + 0.12 * k, tr, 1 | 16 | 32); G.quad([-L / 2, y + 1.2 * k, t], [L / 2, y + 1.2 * k, t], [L / 2, y + 2.6 * k, t], [-L / 2, y + 2.6 * k, t], mulc(col, 0.88));
    if (lod < 2) { const n = Math.max(1, Math.round(L / (1.85 * k))), w = L / n; for (let i = 0; i <= n; i++) { const s = clamp(-L / 2 + i * w, -L / 2 + 0.36 * k, L / 2 - 0.36 * k); if (lod) G.box(s - 0.36 * k, y + 1.2 * k, t, s + 0.36 * k, y + 2.55 * k, t + 0.1 * k, tr, 13); else for (let j = -1; j < 2; j++) G.box(s + j * 0.25 * k - 0.1 * k, y + 1.2 * k, t, s + j * 0.25 * k + 0.1 * k, y + 2.55 * k, t + 0.11 * k, tr, 13); } }
    G.box(-L / 2 - 0.5 * k, y + 2.6 * k, t, L / 2 + 0.5 * k, y + 2.95 * k, t + 0.45 * k, tr, 63 & ~2); G.box(-L / 2 - 0.8 * k, y + 2.95 * k, t - 0.3, L / 2 + 0.8 * k, y + 3.4 * k, t + 0.8 * k, tr, 63); if (!lod) { const n = Math.round(L / (0.92 * k)); for (let i = 0; i < n; i++) { const s = -L / 2 + (i + 0.5) * L / n; G.box(s - 0.25 * k, y + 2.8 * k, t + 0.4 * k, s + 0.25 * k, y + 2.95 * k, t + 0.75 * k, tr, 13 | 32); } }
  }
  function bbgParts(r, M) {
    const c = M.wall, tr = M.trim, B = BBG, war = r.ruin > 0.2, cx = 6, cz = 33, za = B.row[0] - 1.05, zb = B.row[5] + 1.05, y1 = B.col;
    const body = (G, lod) => {
      B.row.forEach((z, i) => { const cutE = war && i === 4, wall = [B.x0 + 1.75, B.x1 - 1.75]; doric(G, B.x0 + B.r, z, 0, y1, B.r, c, lod); doric(G, B.x1 - B.r, z, 0, y1, B.r, c, lod, cutE ? 5.2 : 0);
        G.box(wall[0], 0, z - 0.7, wall[1], y1, z + 0.7, c, 15); G.box(wall[0] - 0.12, 0, z - 0.82, wall[1] + 0.12, 1.0, z + 0.82, tr, 31); if (lod < 2) for (const q of [-1, 1]) { const Z = z + q * 0.71; on(G, q > 0 ? [wall[0], Z] : [wall[1], Z], q > 0 ? [wall[1], Z] : [wall[0], Z], 0, L => { G.box(-L / 2 + 0.6, 6.4, 0, L / 2 - 0.6, 6.6, 0.12, tr, 1 | 16 | 32); G.box(-L / 2 + 0.6, 9.9, 0, L / 2 - 0.6, 10.1, 0.12, tr, 1 | 16 | 32); if (!lod) scars(G, L * 0.9, 9, 0.015, 9, i * 7 + q + 2, M.scar, 0.8); }); } });
      if (war && r.opts.walled !== false) for (const i of [0, 1, 3, 4]) on(G, [B.x0 + 0.5, B.row[i] + 0.8], [B.x0 + 0.5, B.row[i + 1] - 0.8], 0, L => { const k = hex(0x552818, 0.95), H = 2.9 + (i & 1) * 0.3, o = [-1, 1].map(q => ({ s: q * 1.05, w: 0.6, y0: 1.05, y1: 1.75, top: 'flat' })); if (lod > 1) { G.quad([-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, H, 0], [-L / 2, H, 0], k); G.quad([L / 2, 0, -0.4], [-L / 2, 0, -0.4], [-L / 2, H, -0.4], [L / 2, H, -0.4], k); return; } face(G, -L / 2, L / 2, 0, H, o, 0, k); face(G, -L / 2, L / 2, 0, H, o, -0.45, mulc(k, 0.9), true); for (const q of o) reveal(G, q, -0.45, 0, mulc(k, 0.6)); G.box(-L / 2, H - 0.02, -0.45, L / 2, H, 0, mulc(k, 1.1), 16); if (!lod) for (let j = 0; j < 5; j++) if (hsh(i, j, 161, r.seed) < 0.6) G.obox([-L / 2 + (j + 0.5) * L / 5, H + 0.1, -0.22], [0.22, 0.1, 0.2], hsh(i, j, 162, 1) - 0.5, k, 0); });
      // the ceiling of the passages, and the beams between the columns
      G.quad([B.x0 + 0.2, y1, za], [B.x1 - 0.2, y1, za], [B.x1 - 0.2, y1, zb], [B.x0 + 0.2, y1, zb], mulc(c, 0.62)); if (lod < 2) for (const x of [B.x0 + B.r, B.x1 - B.r]) for (let i = 0; i < 5; i++) if (!(war && x > 6 && i === 3)) G.box(x - 0.75, y1 - 0.35, B.row[i] + 0.9, x + 0.75, y1, B.row[i + 1] - 0.9, mulc(c, 0.9), 63);
      const Lz = zb - za, m = (za + zb) / 2; for (const f of [[[B.x1, zb], [B.x1, za]], [[B.x0, za], [B.x0, zb]]]) on(G, f[0], f[1], 0, L => { doricBand(G, L, y1, 0, c, lod, 1); if (!lod) scars(G, L * 0.95, 3.0, 0.13, 16, 31, M.scar, y1 + 0.1); }); for (const f of [[[B.x0, zb], [B.x1, zb]], [[B.x1, za], [B.x0, za]]]) on(G, f[0], f[1], 0, L => doricBand(G, L, y1, 0, c, lod, 1));
      // the attic: a long low block, the middle of it raised for the Quadriga, a relief on the city's side
      const ya = y1 + 3.4; G.box(B.x0 + 0.6, ya, za + 1.4, B.x1 - 0.6, ya + 1.15, zb - 1.4, c, 31); G.box(B.x0 + 1.1, ya + 1.15, za + 3.8, B.x1 - 1.1, ya + 2.1, zb - 3.8, c, 31); G.box(B.x0 + 1.5, ya + 2.1, 24.5, B.x1 - 1.5, 20.3, 41.5, c, 31); G.box(B.x0 + 1.2, 19.95, 24.2, B.x1 - 1.2, 20.3, 41.8, tr, 63); if (lod < 2) { G.box(B.x1 - 1.12, ya + 0.35, 25.2, B.x1 - 0.95, 19.6, 40.8, mulc(c, 0.86), 13 | 4); const g = kit('group'); if (g && !lod) for (let i = 0; i < 7; i++) { G.push(B.x1 - 0.95, ya + 0.35, 26.4 + i * 2.2, Math.PI / 2, 0.92 + (i & 1) * 0.06, undefined, 0.5); G.plain(() => G.piece(g, mulc(tr, 0.92))); G.pop(); } }
      if (war && lod < 2) { heap(G, 13.6, 0, 42.4, 2.6, 1.3, M.rubble, 2101); heap(G, 14.2, 0, 26, 2.1, 0.8, M.rubble, 2102); heap(G, -1.2, 0, 39.8, 2.2, 0.9, M.rubble, 2103); G.obox([13.9, 0.75, 45.6], [0.75, 0.75, 2.3], 0.5, c, 0.1); G.obox([15.6, 0.7, 40.9], [0.7, 0.7, 1.1], 1.4, c, 0); }
    };
    // THE QUADRIGA (copper): four horses and the chariot of Victory, looking into the city; in 1945 a tangle, one horse whole
    const quad = (G, lod) => {
      if (lod > 1) { G.box(5, 20.3, 30, 9, war ? 22.4 : 24, 36, mulc(COL.copper, 0.7), 31); return; } const h = kit('horse'), sf = kit('saint'), cu = mulc(COL.copper, 0.62), y = 20.3; G.box(4.2, y, 29.6, 10.6, y + 0.35, 36.4, tr, 31); G.plain(() => {
        const at = [[-2.35, 0], [-0.8, 1], [0.8, 2], [2.35, 3]]; if (h) for (const q of at) { const z = cz + q[0], k = 1.22; if (!war) { G.push(8.6, y + 0.35, z, Math.PI / 2, k); G.piece(h, cu); G.pop(); continue; }
          if (q[1] === 1) continue; if (q[1] === 2) { G.push(8.6, y + 0.35, z, Math.PI / 2, k); G.piece(h, cu); G.pop(); } else if (q[1] === 0) { const s = Math.sin(1.35), C = Math.cos(1.35); G.frame([8.2, y + 0.95, z - 0.6], [0, C * k, -s * k], [0, s * k * 0.2, C * k], [k, 0, 0]); G.piece(h, mulc(cu, 0.8)); G.pop(); } else { const s = Math.sin(0.5), C = Math.cos(0.5); G.frame([8.9, y + 0.1, z + 0.3], [0, 0, -k], [-s * k, C * k, 0], [C * k, s * k, 0]); G.piece(h, mulc(cu, 0.85)); G.pop(); } }
        // the chariot: two wheels, the curved front, the pole
        for (const z of [cz - 0.95, cz + 0.95]) { const R = 0.72, X = 5.3, Y = y + 0.35 + R - (war && z > cz ? 0.3 : 0), n = 10; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; if (war && z > cz && i < 4) continue; G.bar1([X + Math.cos(a) * R, Y + Math.sin(a) * R, z], [X + Math.cos(b) * R, Y + Math.sin(b) * R, z], 0.1, 0.12, cu); if (i % 2 === 0) G.bar1([X, Y, z], [X + Math.cos(a) * R, Y + Math.sin(a) * R, z], 0.05, 0.06, cu); } }
        G.box(4.7, y + 1.0, cz - 0.7, 6.1, y + 1.15, cz + 0.7, cu, 63); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI, b = a + Math.PI / 5; G.sheet([[5.5 + Math.cos(a) * 0.7, y + 1.1, cz + Math.sin(a) * 0.7], [5.5 + Math.cos(b) * 0.7, y + 1.1, cz + Math.sin(b) * 0.7], [5.5 + Math.cos(b) * 0.78, y + 2.1, cz + Math.sin(b) * 0.78], [5.5 + Math.cos(a) * 0.78, y + 2.1, cz + Math.sin(a) * 0.78]], cu); } G.bar1([6.1, y + 1.0, cz], [8.4, y + 1.5, cz], 0.1, 0.1, cu);
        if (!war) { if (sf) { G.push(5.3, y + 1.15, cz, Math.PI / 2, 1.75); G.piece(sf, cu); G.pop(); } for (const q of [-1, 1]) G.sheet([[5.1, y + 3.4, cz + q * 0.25], [4.7, y + 2.6, cz + q * 0.9], [4.3, y + 3.3, cz + q * 1.7], [4.6, y + 4.4, cz + q * 1.1]], cu); G.bar1([5.9, y + 1.6, cz + 0.55], [5.9, y + 5.2, cz + 0.55], 0.08, 0.08, cu); G.ring(5.9, cz + 0.55, y + 4.5, y + 4.62, 0.42, 0.42, 10, cu); G.box(5.8, y + 5.1, cz + 0.2, 6.0, y + 5.7, cz + 0.9, cu, 63); } else { G.bar1([5.3, y + 1.2, cz + 0.2], [4.4, y + 3.6, cz - 0.9], 0.16, 0.16, cu); G.bar1([5.6, y + 1.2, cz - 0.3], [6.9, y + 3.1, cz + 0.8], 0.08, 0.08, cu); G.sheet([[6.4, y + 0.6, cz - 2.6], [7.8, y + 0.4, cz - 3.2], [8.3, y + 1.6, cz - 2.9], [6.8, y + 1.5, cz - 2.2]], mulc(cu, 0.8)); }
      });
    };
    // the gatehouses: a low Doric portico on the city's side and toward the gate, their walls off the grid
    const houses = (G, lod) => { for (const q of [0, 1]) { const Z0 = q ? 49.6 : 0.4, Z1 = q ? 65.6 : 16.4, gone = war && q; for (let i = 0; i < 5; i++) { if (gone && i === 3) continue; doric(G, 19.6, lerp(Z0 + 0.8, Z1 - 0.8, i / 4), 0, 8.4, 0.55, c, lod, gone && i === 2 ? 3.1 : 0); } if (!gone) { G.box(18, 8.4, Z0, 20.3, 9, Z1, c, 32 | 16 | 3); on(G, [20.3, Z1], [20.3, Z0], 0, L => doricBand(G, L, 8.4, 0, c, lod, 0.62)); } else if (lod < 2) heap(G, 20.4, 0, Z0 + 11, 2.8, 1.4, M.rubble, 2111); G.box(18, 0, Z0, 20.6, 0.35, Z1, tr, 29);
        if (!war) { G.quad([-0.3, 10.6, Z1 + 0.2], [9, 13, Z1 + 0.2], [9, 13, Z0 - 0.2], [-0.3, 10.6, Z0 - 0.2], COL.zinc); G.quad([9, 13, Z1 + 0.2], [20.6, 10.6, Z1 + 0.2], [20.6, 10.6, Z0 - 0.2], [9, 13, Z0 - 0.2], COL.zinc); for (const z of [Z0 - 0.2, Z1 + 0.2]) G.sheet([[-0.3, 10.6, z], [20.6, 10.6, z], [9, 13, z]], c); } else if (!lod) { rafters(G, 0, 18, Z0, 10.4, (Z0 + Z1) / 2, 13, 1.8, COL.char, r, 2115 + q); bank(G, 3, 15, (Z0 + Z1) / 2, 2.6, 0.9, M.rubble, 2120 + q); } } };
    return [['body', body], ['quadriga', quad], ['houses', houses]];
  }
  // ------------------------------------------------------------------------ THE SMALLER MARKS OF COLOGNE, March 1945
  // A GATE OF THE MEDIEVAL WALL (the Hahnentorburg, about 1240): two round-fronted towers of tuff and basalt either side of a
  // pointed passage. Field side west at rot 0; the fronts bulge 2.6 m over the wall grid's edge.
  const gateOut = s => 2.6 * Math.sqrt(Math.max(0, 1 - s * s / 36));
  const gateCurve = (G, s0, s1, y0, y1, t, k, col, n) => { for (let i = 0; i < n; i++) { const a = lerp(s0, s1, i / n), b = lerp(s0, s1, (i + 1) / n), A = [a - k, t + gateOut(a)], B = [b - k, t + gateOut(b)]; G.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], col); } };
  const gateHalf = p => p.v === 0 || p.v === 3 ? -3 : 3;         // which half of its tower's 12 m front a west panel is
  function gateSkin(G, p, lod, M) {
    const c = M.wall, tr = M.trim, t = 0.3, pass = p.c === 'P', way = pass && (p.e === 1 || p.e === 3), bs = mulc(c, 0.62), low = p.L === 0;
    if (p.e === 3 && !pass && !p.holes && p.kind !== K_RUBBLE) {
      const k = gateHalf(p), n = lod > 1 ? 2 : lod ? 4 : 7; gateCurve(G, k - 3, k + 3, 0, FL, t, k, low ? bs : c, n); face(G, -3, 3, 0, FL, null, t - 0.7, M.inner, true); gateCurve(G, k - 3, k + 3, FL - 0.22, FL, t + 0.1, k, tr, n); if (low) gateCurve(G, k - 3, k + 3, 0, 0.9, t + 0.22, k, bs, n);
      if (p.kind === K_WINDOW) for (const s of [-1.5, 1.5]) { const d = 0.17, a = k + s, o = t + 0.02; G.plain(() => { G.quad([s - d, 0.8, o + gateOut(a - d)], [s + d, 0.8, o + gateOut(a + d)], [s + d, 2.3, o + gateOut(a + d)], [s - d, 2.3, o + gateOut(a - d)], COL.dark); if (!lod) for (const q of [-1, 1]) G.quad([s + q * d - 0.14, 0.7, o + 0.02 + gateOut(a + q * d - 0.14)], [s + q * d + 0.14, 0.7, o + 0.02 + gateOut(a + q * d + 0.14)], [s + q * d + 0.14, 2.45, o + 0.02 + gateOut(a + q * d + 0.14)], [s + q * d - 0.14, 2.45, o + 0.02 + gateOut(a + q * d - 0.14)], tr); }); }
      return;
    }
    const arch = [{ s: 0, w: 4.6, y0: 0, y1: 3, top: 'flat', foot: 0 }], o = { col: low ? bs : c, ic: M.inner, t1: t, t0: -0.4, win: way && p.L === 1 ? [{ s: 0, w: 4.6, y0: 0.0001, y1: 2.7, top: 'point' }] : PAIR(pass ? 0.9 : 0.5, 0.9, 2.3, pass ? 'round' : 'flat'), arch, door: [{ s: 0, w: 1.6, y0: 0, y1: 2.5, top: 'round', foot: 0 }] };
    wall(G, way && p.L === 1 ? Object.assign({}, p, { kind: p.kind === K_SOLID ? K_WINDOW : p.kind }) : p, o, lod); if (p.kind === K_RUBBLE || lod) return; G.box(-3, FL - 0.22, t, 3, FL, t + 0.1, tr, 1 | 16 | 32); if (low && !way) G.box(-3, 0, t, 3, 0.9, t + 0.2, bs, 1 | 16); if (p.kind === K_WINDOW && !p.holes) for (const q of o.win) hood(G, q, 0.2, t, 0.08, tr, 8);
  }
  /** Merlons along a straight run (`f(s)` its depth) at y. */
  function merlons(G, L, y, t, col, lod, f, k, r, key) { const n = Math.max(1, Math.round(L / 1.9)), w = L / n; for (let i = 0; i < n; i++) { if (r.ruin > 0.2 && hsh(i, key, 141, r.seed) < r.ruin * 0.7) continue; const a = -L / 2 + (i + 0.22) * w, b = -L / 2 + (i + 0.82) * w, d = f ? f((a + b) / 2 + k) : 0; G.box(a, y, t + d - 0.55, b, y + 1.3, t + d, col, 63 & ~32); if (!lod) G.box(a - 0.06, y + 1.3, t + d - 0.62, b + 0.06, y + 1.45, t + d + 0.07, mulc(col, 1.15), 63); } }
  function gateAbove(G, p, lod, M) {
    const c = M.wall, tr = M.trim, t = 0.3, pass = p.c === 'P', H = pass ? 3.4 : 9.2, r = p.r, hurt = !pass && p.c === 'B' && r.ruin > 0.3; G.push(0, FL, 0);
    const y1 = hurt ? 4.6 : H, key = p.seed & 255; if (p.e === 3 && !pass) { const k = gateHalf(p), n = lod > 1 ? 2 : lod ? 4 : 7; gateCurve(G, k - 3, k + 3, 0, y1, t, k, c, n); face(G, -3, 3, 0, y1, null, t - 0.7, M.inner, true); if (!hurt) { gateCurve(G, k - 3, k + 3, H - 1.2, H, t + 0.35, k, tr, n); merlons(G, 6, H, t + 0.35, c, lod, gateOut, k, r, key); } if (!lod) for (const q of [2.2, 6.2]) if (q < y1 - 1) { const o = t + 0.02, d = 0.17; G.plain(() => G.quad([-d, q, o + gateOut(k - d)], [d, q, o + gateOut(k + d)], [d, q + 1.4, o + gateOut(k + d)], [-d, q + 1.4, o + gateOut(k - d)], COL.dark)); } }
    else { storey(G, 6, 0, Math.min(y1, pass ? 3.4 : 4.6), { n: 2, w: 0.7, sill: 1.2, head: 2.8, top: 'round', th: 0.7, col2: M.inner, trim: tr, frame: 0.16, line: 1 }, t, c, lod, r, key); if (!pass && !hurt) storey(G, 6, 4.6, H, { n: 2, w: 0.7, sill: 1.0, head: 2.8, top: 'round', th: 0.7, col2: M.inner, trim: tr, frame: 0.16 }, t, c, lod, r, key + 3); if (!hurt) { G.box(-3, H - 0.4, t, 3, H, t + 0.35, tr, 1 | 16 | 32); merlons(G, 6, H, t + 0.35, c, lod, null, 0, r, key + 5); } }
    if (hurt) broken(G, 6, y1, t, 0.7, 3.4, c, lod, r, key + 9); G.pop();
  }
  function gateParts(r, M) { return [['decks', (G, lod) => { const f = mulc(COL.concD, 0.5), T = [[0, 21.0], [18, r.ruin > 0.3 ? 0 : 21.0]]; for (const q of T) if (q[1]) { G.quad([0, q[1], q[0] + 12], [12, q[1], q[0] + 12], [12, q[1], q[0]], [0, q[1], q[0]], f); const n = lod ? 4 : 8; for (let i = 0; i < n; i++) { const a = lerp(-6, 6, i / n), b = lerp(-6, 6, (i + 1) / n); G.quad([-gateOut(b), q[1], q[0] + 6 + b], [0, q[1], q[0] + 6 + b], [0, q[1], q[0] + 6 + a], [-gateOut(a), q[1], q[0] + 6 + a], f); } }
      G.quad([6, 15.3, 18], [18, 15.3, 18], [18, 15.3, 12], [6, 15.3, 12], f); if (r.ruin > 0.3 && lod < 2) { bank(G, 2, 12, 31.4, 2.6, 1.5, M.rubble, 1501); heap(G, 5, 12, 24, 3.4, 1.4, M.rubble, 1502); }
      for (const x of [6.4, 17.6]) { G.push(x, 0, 15, x < 10 ? -Math.PI / 2 : Math.PI / 2); reveal(G, { s: 0, w: 4.6, y0: 3, y1: 5.7, top: 'point', foot: 3 }, -4.4, 0.2, mulc(M.inner, 0.8), lod ? 5 : 10); G.pop(); } }]]; }

  /** A plain Romanesque wall on the grid: round windows between lesenes, an arched frieze under the top. */
  function romanSkin(G, p, lod, M) {
    const t = 0.35, tw = p.r.D.rooms[p.c] === 'F4', o = { col: M.wall, ic: M.inner, t1: t, t0: -0.35, win: PAIR(tw ? 0.7 : 1.3, 0.8, 2.7, 'round'), arch: [{ s: 0, w: 3.6, y0: 0, y1: 2.95, top: 'flat', foot: 0 }], door: [{ s: 0, w: 1.6, y0: 0, y1: 2.6, top: 'round', foot: 0 }] }; wall(G, p, o, lod); if (p.kind === K_RUBBLE || lod) return;
    if (p.L === 0 && p.kind !== K_ARCH && p.kind !== K_DOOR) G.box(-3, 0, t, 3, 0.8, t + 0.2, M.trim, 1 | 16); if (p.kind === K_WINDOW && !p.holes) for (const q of o.win) hood(G, q, 0.18, t, 0.1, M.trim, 8); if (p.kind === K_ARCH && !p.holes) hood(G, { s: 0, w: 3.6, y0: 0, y1: 2.95, top: 'seg' }, 0.4, t, 0.2, M.trim, 8, true);
    if (p.L) G.box(-3, 0, t, -2.7, FL, t + 0.16, M.trim, 13); G.box(2.7, 0, t, 3, FL, t + 0.16, M.trim, 13); if (p.L === 3) for (let i = 0; i < 8; i++) circleArc(G, -2.6 + i * 0.75, 2.2, 0.33, 0.08, t + 0.14, M.trim); if (p.L & 1) G.box(-3, FL - 0.2, t, 3, FL, t + 0.24, M.trim, 1 | 16 | 32);
  }
  /** ST. GEREON over the wall grid: the decagon (1227), the long choir, its two east towers. The decagon and the apse are drawn
   *  whole (their sides run across the cells). x 0 the vestibule .. 78, the axis at z 12. */
  const GER = { cx: 27, cz: 12, rx: 15.2, rz: 12.4 };
  function gereonParts(r, M) {
    const c = M.wall, tr = M.trim, V = k => { const a = (k + 0.5) / 10 * TAU; return [GER.cx + Math.cos(a) * GER.rx, GER.cz + Math.sin(a) * GER.rz]; };
    const deca = (G, lod) => { for (let k = 0; k < 10; k++) { const a = V(k + 1), b = V(k), gone = r.ruin > 0.3 && k === 6; if (k === 4 || k === 9) on(G, a, b, 0, L => { storey(G, L, k === 9 ? 17 : 7, 34, { n: 1, th: 1.3, col2: M.inner }, 0, c, lod, r, 1600 + k); });
        else on(G, a, b, 0, L => { // niches; round windows; tall paired lancets; the dwarf gallery under the eaves
          const o = { th: 1.3, col2: M.inner, trim: tr }; storey(G, L, 0, 7, Object.assign({ n: 1, w: L * 0.5, sill: 2.4, head: 5.6, top: 'round', frame: 0.24, mull: 2 }, o), 0, c, lod, r, 1610 + k); storey(G, L, 7, 14, Object.assign({ n: 1, w: L * 0.42, sill: 1.6, head: 4.6, top: 'round', frame: 0.3 }, o), 0, c, lod, r, 1620 + k); G.box(-L / 2 - 0.1, 6.7, 0, L / 2 + 0.1, 7.1, 0.35, tr, 1 | 16 | 32); if (gone) { broken(G, L, 14, 0, 1.3, 7, c, lod, r, 1630); return; }
          storey(G, L, 14, 28.5, Object.assign({ n: 2, w: 1.7, sill: 1.6, head: 12.6, top: 'point', frame: 0.26, mull: 2 }, o), 0, c, lod, r, 1640 + k); G.box(-L / 2 - 0.1, 13.7, 0, L / 2 + 0.1, 14.1, 0.35, tr, 1 | 16 | 32); storey(G, L, 28.5, 32.6, { n: 5, w: L / 5 - 0.3, sill: 0.7, head: 3.2, top: 'round', th: 0.4, back: false }, 0, c, lod > 1 ? 2 : lod, r, 1650); G.quad([-L / 2, 28.5, -1.2], [L / 2, 28.5, -1.2], [L / 2, 32.6, -1.2], [-L / 2, 32.6, -1.2], mulc(c, 0.35)); G.box(-L / 2 - 0.2, 32.6, -1.3, L / 2 + 0.2, 34, 0.5, tr, 1 | 2 | 16 | 32); });
        if (lod < 2 && !(k === 4 || k === 9)) { const t = Math.atan2((b[1] - GER.cz) / GER.rz, (b[0] - GER.cx) / GER.rx); G.push(b[0], 0, b[1], -t + Math.PI / 2); G.box(-0.7, 0, -0.2, 0.7, gone ? 14 : 28, 1.3, c, 1 | 4 | 8 | 16); G.pop(); }
        if (r.ruin < 0.25) G.tri([b[0], 34, b[1]], [GER.cx, 46, GER.cz], [a[0], 34, a[1]], mulc(COL.slate, 0.92 + (k % 3) * 0.06)); else if (lod < 2 && !gone) { G.bar([b[0], 34, b[1]], [GER.cx + (b[0] - GER.cx) * 0.1, 45, GER.cz + (b[1] - GER.cz) * 0.1], 0.3, 0.4, COL.char); if (hsh(k, 1, 2, r.seed) > 0.4) { const T3 = [[b[0], 34, b[1]], [lerp(b[0], GER.cx, 0.55), 40.4, lerp(b[1], GER.cz, 0.55)], [a[0], 34, a[1]]]; G.sheet(T3, mulc(COL.slate, 0.8)); } } }
      if (r.ruin >= 0.25 && lod < 2) { bank(G, 18, 36, 12, 3.6, 1.5, M.rubble, 1660); bank(G, 14, 22, -1.6, 2.8, 1.8, M.rubble, 1661); } };
    const choir = (G, lod) => {
      for (const q of [-1, 1]) { const z = 12 + q * 6.35; on(G, q > 0 ? [42, z] : [72, z], q > 0 ? [72, z] : [42, z], 0, L => { storey(G, L, 12, 18, { n: 5, w: 1.6, sill: 0.001, head: 4.4, top: 'point', th: 0.9, col2: M.inner, trim: tr, frame: 0.2, mull: 2 }, 0, c, lod, r, 1671); G.box(-L / 2, 17.6, 0, L / 2, 18.1, 0.35, tr, 1 | 16 | 32); }); }
      if (r.ruin < 0.25) { G.quad([42, 18, 18.7], [72, 18, 18.7], [72, 26, 12], [42, 26, 12], COL.slate); G.quad([72, 18, 5.3], [42, 18, 5.3], [42, 26, 12], [72, 26, 12], COL.slate); } else { rafters(G, 43, 72, 5.6, 18, 12, 26, 1.8, COL.char, r, 1673); rafters(G, 43, 72, 18.4, 18, 12, 26, 1.8, COL.char, r, 1674); if (lod < 2) bank(G, 46, 68, 12, 2.8, 1.0, M.rubble, 1675); }
      const A = conch(G, 72, 12, 6.4, -Math.PI / 2, Math.PI / 2, 7, 17.5, c, tr, lod, r, 1681); if (r.ruin < 0.25) for (let i = 0; i < 7; i++) G.tri([A[i + 1][0], 17.5, A[i + 1][1]], [A[i][0], 17.5, A[i][1]], [72, 23, 12], COL.slate);
      for (const q of [-1, 1]) { const z = q < 0 ? 3 : 21, top = r.ruin > 0.3 && q > 0 ? 27 : 36; for (let e = 0; e < 4; e++) { G.push(69, 0, z, e * Math.PI / 2); const t = 3.5; storey(G, 7, 12, 20, { n: 1, w: 0.7, sill: 3, head: 5.4, top: 'round', th: 0.8, col2: M.inner, line: 1, trim: tr }, t, c, lod, r, 1690 + e); storey(G, 7, 20, top, { n: 2, w: 1.5, sill: 1.6, head: 5.2, top: 'round', th: 0.8, col2: M.inner, frame: 0.2, trim: tr, mull: 2 }, t, c, lod, r, 1700 + e); if (top > 30) cornice(G, 7, top, t, 0.8, 0.5, tr, lod, 0.8); else broken(G, 7, top, t, 0.8, 4, c, lod, r, 1710 + e); for (const k of [-1, 1]) G.box(k * 3.1 - 0.4, 12, t, k * 3.1 + 0.4, top, t + 0.22, tr, 13); G.pop(); } if (r.ruin < 0.25) G.frustum(69, z, top + 0.8, top + 13, 5.2, 0, 4, COL.slate, Math.PI / 4); }
    };
    return [['decagon', deca], ['choir', choir]];
  }
  /** ST. APOSTELN over the wall grid: the west tower (67 m with its helm), the west transept, the basilica's nave, the trefoil
   *  choir with its eight-sided cupola and two stair towers. x 0 the tower .. 78, the axis at z 18. */
  function apostelnParts(r, M) {
    const c = M.wall, tr = M.trim, cz = 18, whole = r.ruin < 0.25;
    const tower = (G, lod) => { const top = whole ? 48 : 43; for (let e = 0; e < 4; e++) { G.push(6, 0, cz, e * Math.PI / 2); const t = 6.35, o = { th: 1.2, col2: M.inner, trim: tr, line: 1, lineD: 0.25 }; storey(G, 12.7, 12, 22, Object.assign({ n: 3, w: 2.4, sill: 2, head: 7.6, top: 'round', blind: () => true, frame: 0.18 }, o), t, c, lod, r, 1801 + e); storey(G, 12.7, 22, 31, Object.assign({ n: 3, w: 2.4, sill: 1.6, head: 6.6, top: 'round', blind: i => i !== 1, frame: 0.18 }, o), t, c, lod, r, 1805 + e); storey(G, 12.7, 31, top, Object.assign({ n: 3, w: 2.2, sill: 2, head: 8, top: 'round', frame: 0.25, mull: 2 }, o), t, c, lod, r, 1809 + e); for (const k of [-1, 1]) G.box(k * 5.75 - 0.6, 12, t, k * 5.75 + 0.6, top, t + 0.3, tr, 13); if (whole) G.tri([-6.35, top, t], [6.35, top, t], [0, top + 7, t], c); else broken(G, 12.7, top, t, 1.2, 5, c, lod, r, 1813 + e); G.pop(); }
      if (whole) { const P = [6, 67, cz]; for (const q of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) G.sheet([[6 + q[0] * 6.35, top, cz + q[1] * 6.35], [6 + q[0] * 6.35, top + 7, cz], P, [6, top + 7, cz + q[1] * 6.35]], COL.slate); } else if (lod < 2) heap(G, 6, 12.1, cz, 4, 1.2, M.rubble, 1821); };
    const nave = (G, lod) => { const eav = 20, hw = 6.2; for (const q of [-1, 1]) { const z = cz + q * hw; on(G, q > 0 ? [30, z] : [54, z], q > 0 ? [54, z] : [30, z], 0, L => { storey(G, L, 12, eav, { n: 6, w: 1.6, sill: 2.4, head: 5.8, top: 'round', th: 0.9, col2: M.inner, trim: tr, frame: 0.2, line: 1, gone: whole ? null : i => hsh(i, q, 6, r.seed) < r.ruin * 0.35 }, 0, c, lod, r, 1831); }); if (whole) leanTo(G, 30, 54, cz + q * 12.3, z, 11.6, 15.4, COL.slate); else if (lod < 2) for (let i = 0; i < 12; i++) if (hsh(i, q, 7, r.seed) > 0.45) G.bar([31 + i * 2, 12, cz + q * 12], [31 + i * 2, 15.2, z], 0.16, 0.22, COL.char); }
      for (const q of [-1, 1]) { const zf = cz + q * 18.35; on(G, q > 0 ? [12, zf] : [30, zf], q > 0 ? [30, zf] : [12, zf], 0, L => { storey(G, L, 12, eav, { n: 3, w: 2, sill: 1.4, head: 5.8, top: 'round', th: 0.9, col2: M.inner, trim: tr, frame: 0.2, line: 1 }, 0, c, lod, r, 1841); if (whole || q < 0) { G.tri([-L / 2, eav, 0], [L / 2, eav, 0], [0, eav + 8, 0], c); G.tri([L / 2, eav, -0.9], [-L / 2, eav, -0.9], [0, eav + 8, -0.9], M.inner); } else broken(G, L, eav, 0, 0.9, 5, c, lod, r, 1843); }); for (const x of [11.65, 30.35]) { const s = q > 0 ? [cz + 6.3, cz + 18.3] : [cz - 18.3, cz - 6.3], w = x < 20; on(G, w ? [x, s[0]] : [x, s[1]], w ? [x, s[1]] : [x, s[0]], 0, L => storey(G, L, 12, eav, { n: 2, w: 1.6, sill: 2, head: 5.6, top: 'round', th: 0.9, col2: M.inner, trim: tr, frame: 0.2, line: 1 }, 0, c, lod, r, 1845)); } }
      if (whole) { G._c = 21; gable2(G, 0, 36, 9.3, eav, eav + 8, 6, 3, COL.slate, { ruin: 0, seed: 1 }, lod, 'z', 7); G._c = cz; gable2(G, 21, 54, hw + 0.3, eav, eav + 6.5, 6, 3, COL.slate, { ruin: 0, seed: 1 }, lod, 'x', 8); } else { rafters(G, 30, 54, cz - hw, eav, cz, eav + 6.5, 1.8, COL.char, r, 1851); rafters(G, 30, 54, cz + hw, eav, cz, eav + 6.5, 1.8, COL.char, r, 1852); if (lod < 2) { bank(G, 32, 52, cz, 3.2, 1.3, M.rubble, 1853); bank(G, 15, 28, 8, 3, 1.1, M.rubble, 1854); } }
      if (lod < 2) for (let i = 0; i <= 4; i++) for (const q of [-1, 1]) { const X = 30 + i * 6, Z = cz + q * hw; G.box(X - 0.7, 0, Z - 0.7, X + 0.7, 8.6, Z + 0.7, mulc(c, 0.9), 15); G.box(X - 0.9, 8.4, Z - 0.9, X + 0.9, 9, Z + 0.9, tr, 63); if (i < 4) on(G, q > 0 ? [X, Z - 0.5] : [X + 6, Z + 0.5], q > 0 ? [X + 6, Z - 0.5] : [X, Z + 0.5], 0, L => { const o = { s: 0, w: 4.4, y0: 9, y1: 11.4, top: 'round' }; face(G, -L / 2, L / 2, 9, 12, [o], 1.0, mulc(c, 0.9), false, lod ? 5 : 10); face(G, -L / 2, L / 2, 9, 12, [o], 0, mulc(c, 0.9), true, lod ? 5 : 10); reveal(G, Object.assign({ foot: 9 }, o), 0, 1.0, mulc(c, 0.7), lod ? 5 : 10); }); } };
    const choir = (G, lod) => { const X = 60, hurt = whole ? null : u => u > 0.35 && u < 0.62 ? 0.42 : 1, N = conch(G, X, 7.2, 7.0, -Math.PI, 0, 8, 17.5, c, tr, lod, r, 1861), S = conch(G, X, 28.8, 7.0, 0, Math.PI, 8, 17.5, c, tr, lod, r, 1871), E = conch(G, 70.6, cz, 7.0, -Math.PI / 2, Math.PI / 2, 8, 17.5, c, tr, lod, r, 1881, hurt);
      for (const q of [[N, 7.2, X], [S, 28.8, X], [E, cz, 70.6]]) for (let i = 0; i < 8; i++) { const a = q[0][i], b = q[0][i + 1]; if (!whole && hsh(i, q[1] | 0, 9, r.seed) < (q[0] === E ? 0.8 : 0.35)) { if (!lod) G.bar([a[0], 17.5, a[1]], [q[2], 23, q[1]], 0.16, 0.22, COL.char); continue; } G.tri([b[0], 17.5, b[1]], [a[0], 17.5, a[1]], [q[2], 23, q[1]], mulc(COL.slate, 0.9 + (i & 1) * 0.12)); if (lod < 2) G.tri([a[0], 17.5, a[1]], [b[0], 17.5, b[1]], [q[2], 23, q[1]], COL.dark); }
      for (const f of [[[X + 7, cz - 7], [X + 7, 7.2]], [[X - 7, 7.2], [X - 7, cz - 7]], [[X + 7, 28.8], [X + 7, cz + 7]], [[X - 7, cz + 7], [X - 7, 28.8]], [[70.6, cz - 7], [X + 7, cz - 7]], [[X + 7, cz + 7], [70.6, cz + 7]]]) on(G, f[0], f[1], 0, L => storey(G, L, 0, 17.5, { n: 1, th: 1, col2: mulc(c, 0.8) }, 0, c, lod, r, 1891));
      const O = arcPts(X, cz, 6.6, 0.3927, 0.3927 + TAU, 8); for (let i = 0; i < 8; i++) { const a = O[i + 1], b = O[i]; on(G, a, b, 0, L => { storey(G, L, 20, 27, { n: 2, w: 1.3, sill: 1.6, head: 5.4, top: 'round', th: 0.9, col2: M.inner, trim: tr, frame: 0.2, line: 1, lineD: 0.35 }, 0, c, lod, r, 1901 + i); }); if (whole || i > 2) G.tri([b[0], 27, b[1]], [X, 32.5, cz], [a[0], 27, a[1]], COL.slate); } G.box(X - 7, 17.4, cz - 7, X + 7, 20, cz + 7, c, 15); if (whole) { G.ring(X, cz, 32, 35, 1.5, 1.4, 8, tr); G.frustum(X, cz, 35, 38, 1.7, 0.1, 8, COL.slate); }
      for (const q of [-1, 1]) { const px = 69.6, pz = cz + q * 8.6, top = !whole && q > 0 ? 24 : 32, R = 2.1; for (let i = 0; i < 8; i++) { const a = arcPts(px, pz, R, (i + 1) / 8 * TAU, i / 8 * TAU, 1); on(G, a[0], a[1], 0, L => { let y = 0; for (const e of [12, 20, 26, 32]) { if (e > top + 0.1) break; storey(G, L, y, e, { n: 1, w: 0.6, sill: 2.6, head: 4.6, top: 'round', th: 0.5, blind: () => !!((i + e) & 1), back: false, line: 1, lineD: 0.16, trim: tr }, 0, c, lod > 1 ? 2 : lod, r, 1911); y = e; } if (top < 30) broken(G, L, y, 0, 0.5, 2.4, c, lod, r, 1921 + i); }); } if (top > 30) G.frustum(px, pz, 32, 38, R + 0.3, 0.05, 8, COL.slate); } };
    return [['tower', tower], ['nave', nave], ['choir', choir]];
  }
  /** THE HANSAHOCHHAUS (1925): seventeen storeys of dark brick, 65 m, its piers running up unbroken. */
  function hansaParts(r, M) {
    const c = M.wall, tr = M.trim, n = 13, y0 = 12, H = 61.5, h = (H - y0) / n; return [['shaft', (G, lod) => { for (let e = 0; e < 4; e++) { G.push(9, 0, 9, e * Math.PI / 2); const L = 18.7, t = 9.35; for (let k = 0; k < n; k++) storey(G, L, y0 + k * h, y0 + (k + 1) * h, lod > 1 ? { n: 6, w: 1.5, sill: 1.1, head: 3.0, th: 0.6 } : { n: 6, w: 1.5, sill: 1.1, head: 3.0, th: 0.6, col2: M.inner, mull: 2, glassy: r.ruin > 0.2 ? 0.2 : 0.9, sillD: 0.12, trim: tr, soot: r.ruin > 0.2 ? 0.25 : 0 }, t, c, lod, r, 1950 + k * 7 + e);
        for (let i = 0; i <= 6; i++) { const s = -L / 2 + i * L / 6, d = i % 3 ? 0.34 : 0.62; G.box(s - 0.3, 0, t, s + 0.3, H + (i % 3 ? 0.8 : 2.2), t + d, mulc(c, 1.08), 1 | 4 | 8 | 16); if (!lod) { G.push(s, 0, t + d); G.box(-0.12, 0, 0, 0.12, H, 0.14, mulc(c, 1.2), 13); G.pop(); } } G.box(-L / 2, H, t - 0.7, L / 2, H + 1.4, t + 0.3, mulc(c, 1.05), 1 | 2 | 16); G.pop(); }
      G.quad([0, H + 0.1, 18], [18, H + 0.1, 18], [18, H + 0.1, 0], [0, H + 0.1, 0], mulc(COL.concD, 0.5)); G.box(5, H, 5, 13, H + 3.4, 13, c, 31); }]]; }
  // ==================================================================================================== THE REGISTRY
  /** rows of a plan from runs: R('4A 2. 6B') -> 'AAAA..BBBBBB' */
  const R = s => s.trim().split(/\s+/).map(t => { const m = /^(\d*)(.)$/.exec(t); return m[2].repeat(+m[1] || 1); }).join('');
  const rep = (n, row) => Array.from({ length: n }, () => row);
  /** Which side of its landmark a panel is on, and along it. */
  const W = k => (u, v, e, L) => k[Math.min(L, k.length - 1)] === 's' ? K_SOLID : k[Math.min(L, k.length - 1)] === 'n' ? null : K_WINDOW;

  // ------------------------------------------------------------------------------------------------ COLOGNE, March 1945
  /** A row's houses, two or three cells wide, by the seed: [first cell, cells, letter]. */
  function rowHouses(w, sd, from) { const hs = []; let u = 0, i = 0; while (u < w) { let k = w - u <= 3 ? w - u : (hsh(sd, i, 1) < 0.62 ? 2 : 3); if (w - u - k === 1) k++; k = Math.min(k, w - u); hs.push([u, k, String.fromCharCode(65 + (from + i) % 26)]); u += k; i++; } return hs; }
  /** How high each house stands, off the seed: `fl` storeys, one in four a storey less, never fewer than three (or `fl`). */
  function rowHigh(hs, fl, sd, rooms, high) { hs.forEach((h, i) => { const f = hsh(sd, i, 77) < 0.25 ? Math.max(Math.min(3, fl), fl - 1) : fl; high[h[2]] = f; rooms[h[2]] = 'F' + Math.min(4, f); }); }
  const BLOCK = {
    city: 'cologne', ruin: 0.75, any: true, fig: { storeys: '3-5', note: 'a Cologne Gruenderzeit front: plots 12-18 m wide on the 6 m grid, storeys of 3 m (the wall grid\'s), 15 m to the eaves at five' },
    mat: 'brick', inner: 'brick', floor: 'wood', roofMat: 'tile', stairMat: 'stone', war: { roof: 1.35, floor: 1.15, wall: 0.8, hole: 0.7 },
    win: (u, v, e, L, run, r) => blockSide(r.D, u, v, e) === 'g' ? K_SOLID : K_WINDOW,
    pal: { wall: COL.render, inner: COL.render, trim: COL.sand, floor: mulc(COL.woodD, 1.1), ground: mulc(COL.dust, 0.55), rubble: mixc(COL.brick, COL.dust, 0.55), joist: COL.char, stair: COL.concD },
    skin: blockSkin, inside: blockInside, above: blockAbove, parts: blockParts, roofCell: () => {}, lodAt: [0, 10, 34],
  };
  /** THE TENEMENT ROW: `{ w, d, floors, ruin, seed, style }`. w cells of street front (2 and up), d deep (2-4), 3-5 storeys
   *  (six at most), ruin 0 whole .. 1 gutted, `seed` its houses, their colours, their damage; style 'render', 'brick',
   *  'stone' (left out: a mixture). The street front is its south side at rot 0, the yard its north. */
  const upTo = (u, v, c, r) => { const h = houseOf(r, c); return h.base + h.up * FL; };       // a tenement's drawn storeys over the fourth
  L122.define('block5', Object.assign({ name: 'Tenement row', tall: upTo, w: 8, d: 3, h: 21, param: o => {
    const w = Math.max(2, Math.round(o.w || 8)), d = Math.max(2, Math.min(4, Math.round(o.d || 3))), fl = clamp(Math.round(o.floors || 5), 2, 6), sd = (o.seed === undefined ? w * 31 + d * 17 : o.seed) | 0;
    const hs = rowHouses(w, sd, 0), row = hs.map(h => h[2].repeat(h[1])).join(''), rooms = {}, high = {}, doors = [], stairs = []; rowHigh(hs, fl, sd, rooms, high);
    for (const h of hs) { stairs.push([h[0] + h[1] - 1, 0, 2]); doors.push([h[0], d - 1, 2, 'door'], [h[0], 0, 0, 'door']); }
    return { w, d, h: fl * 3 + 6, plan: rep(d, row), rooms, doors, stairs, houses: hs, storeys: fl, high };
  } }, BLOCK));
  /** THE CORNER OF TWO STREETS: `{ w, d, deep, ... }` as the row; two rows meeting in a corner house with a turret, streets
   *  on its south and east sides at rot 0, `deep` cells deep (2 or 3), the yard in its north-west. */
  L122.define('corner5', Object.assign({ name: 'Tenement corner', tall: upTo, w: 7, d: 7, h: 24, param: o => {
    const k = clamp(Math.round(o.deep || 2), 2, 3), w = Math.max(k + 2, Math.round(o.w || 7)), d = Math.max(k + 2, Math.round(o.d || 7)), fl = clamp(Math.round(o.floors || 5), 2, 6), sd = (o.seed === undefined ? w * 31 + d * 17 : o.seed) | 0;
    const south = rowHouses(w - k, sd, 0), east = rowHouses(d - k, sd + 5, south.length), C = String.fromCharCode(65 + (south.length + east.length) % 26), rooms = {}, high = {}, doors = [], stairs = [];
    rowHigh(south, fl, sd, rooms, high); rowHigh(east, fl, sd + 5, rooms, high); high[C] = fl; rooms[C] = 'F' + Math.min(4, fl);
    const plan = []; for (let v = 0; v < d; v++) { let s = ''; for (let u = 0; u < w; u++) { if (v >= d - k) s += u >= w - k ? C : south.find(h => u >= h[0] && u < h[0] + h[1])[2]; else s += u >= w - k ? east.find(h => d - k - 1 - v >= h[0] && d - k - 1 - v < h[0] + h[1])[2] : '.'; } plan.push(s); }
    for (const h of south) { stairs.push([h[0] + h[1] - 1, d - k, 2]); doors.push([h[0], d - 1, 2, 'door'], [h[0], d - k, 0, 'door']); }
    for (const h of east) { const v0 = d - k - h[0] - h[1]; stairs.push([w - k, v0, 1]); doors.push([w - 1, v0 + h[1] - 1, 1, 'door'], [w - k, v0 + h[1] - 1, 3, 'door']); }
    stairs.push([w - k, d - k, 1]); doors.push([w - 1, d - 2, 1, 'door'], [w - 2, d - 1, 2, 'door']);
    return { w, d, deep: k, h: fl * 3 + 9, plan, rooms, doors, stairs, south, east, cornerH: C, storeys: fl, high };
  } }, BLOCK));

  // plans whose drawing is still to come stand as plain masonry with their real footprint, height and doors
  L122.define('dom', {
    name: 'Cologne Cathedral', city: 'cologne', w: 24, d: 14, h: 157.4, ruin: 0.25,
    tall: (u, v, c) => c === 'A' || c === 'B' ? 100 : v === 6 || v === 7 || (u > 11 && u < 15) ? 52 : 20,
    fig: { length: 144.58, width: 86.25, westFront: 61.54, transeptFront: 39.95, naveInside: 45.19, northTower: 157.38, southTower: 157.31, ridge: 61.10, vault: 43.35, fleche: 109.0, src: 'koelner-dom.de, Der Dom in Zahlen' },
    // north up, the west front (the towers) on the left, the choir on the right, toward the Rhine
    plan: [
      R('10. 7N 7.'), R('10. 7N 7.'),
      R('4A 6. 7N 7.'),
      R('4A 6N 7N 4N 3.'), R('4A 6N 7N 6N 1.'), R('4A 6N 7N 7N'),
      R('4N 6N 7N 7N'), R('4N 6N 7N 7N'),
      R('4B 6N 7N 7N'), R('4B 6N 7N 6N 1.'), R('4B 6N 7N 4N 3.'),
      R('4B 6. 7N 7.'),
      R('10. 7N 7.'), R('10. 7N 7.'),
    ],
    rooms: { N: 'H4', A: 'F4', B: 'F4' }, mat: 'bigstone', inner: 'ashlar', floor: 'stone', roofMat: 'metal',
    win: (u, v, e, L) => { if (L === 0) return K_SOLID; if (u < 4 && !(v === 6 || v === 7)) { const k = e === 3 || e === 1 ? (v < 6 ? v - 2 : v - 8) : u; return k === 1 || k === 2 ? K_WINDOW : K_SOLID; } if ((e === 3 && u === 0) || (v === 0 && e === 0) || (v === 13 && e === 2)) return K_SOLID; return K_WINDOW; },
    doors: [[0, 6, 3, 'arch'], [0, 7, 3, 'arch'], [0, 4, 3, 'door'], [0, 9, 3, 'door'], [13, 0, 0, 'arch'], [11, 0, 0, 'door'], [15, 0, 0, 'door'], [13, 13, 2, 'arch'], [11, 13, 2, 'door'], [15, 13, 2, 'door'], [3, 5, 2, 'arch'], [3, 8, 0, 'arch'], [3, 4, 1, 'arch'], [3, 9, 1, 'arch']],
    stairs: [[1, 3, 1], [1, 10, 1]], war: { roof: 0, floor: 0.1, wall: 0, hole: 0.12 },
    pal: { wall: COL.trachyte, inner: mulc(COL.sand, 0.95), trim: COL.trachyte, floor: COL.conc, ground: mulc(COL.concD, 0.9), rubble: mulc(COL.sand, 0.8) },
    parts: domParts, skin: domSkin, above: domAbove, roofCell: () => {}, debris: false,
    ground: (u, v) => u >= 20 && Math.hypot(u * 6 + 3 - 121, v * 6 + 3 - 42) > 18.5 ? null : mulc(COL.concD, 0.9),
  });
  L122.define('koeln_hbf', {
    name: 'Cologne main station', city: 'cologne', w: 42, d: 19, h: 48, ruin: 0.55, reach: 45,
    fig: { hallLength: 255, hallSpan: 64, hallHeight: 24, sideHalls: 13.4, trusses: 30, opened: 1894, src: 'ICOMOS Hefte (Krings), KuLaDig KLD-330526; Frentzen 1890-94' },
    // On the grid: the train shed (the tracks 6 m over the street, on vaults) with the station front along its north side.
    // As it stands in Cologne it lies at 123.5 degrees: { turn: 123.5, drawOnly: true, level }, the middle of the great hall
    // at (x, z), the front on its south-west side, `level` the street's height; `tracks` metres of the rails over it (6).
    plan: rep(4, R('6. 8E 14V 8W 6.')).concat(rep(15, R('42P'))),
    rooms: { P: 'F3', E: 'F4', V: 'H4', W: 'F4' }, mat: 'ashlar', inner: 'brick', floor: 'concrete', roofMat: 'metal',
    win: (u, v, e, L) => v > 3 && L === 2 ? null : K_WINDOW, roofless: (u, v, c) => c === 'P',
    doors: [[18, 0, 0, 'arch'], [20, 0, 0, 'arch'], [21, 0, 0, 'arch'], [23, 0, 0, 'arch'], [9, 0, 0, 'door'], [32, 0, 0, 'door'], [20, 18, 2, 'arch'], [21, 18, 2, 'arch'], [8, 18, 2, 'door'], [33, 18, 2, 'door'], [20, 4, 0, 'arch'], [21, 4, 0, 'arch'], [10, 4, 0, 'door'], [31, 4, 0, 'door'], [0, 11, 3, 'door'], [41, 11, 1, 'door']],
    stairs: [[8, 2, 1], [31, 2, 3], [17, 11, 1, 0, 2], [24, 11, 3, 0, 2]], war: { roof: 1.2, floor: 0.12, wall: 0.5, hole: 0.8 },
    pal: { wall: COL.sand, inner: mulc(COL.brick, 1.1), trim: mulc(COL.sand, 1.15), floor: COL.concD, ground: mulc(COL.concD, 0.8) },
    parts: hbfParts, lodAt: [0, 16, 60],
  });
  L122.define('gross_st_martin', {
    name: 'Gross St. Martin', city: 'cologne', w: 8, d: 6, h: 75, ruin: 0.8, tall: (u, v, c, r) => u > 3 && u < 6 && v > 1 && v < 4 ? (r.ruin > 0.3 ? 45 : 57) : 0,
    fig: { tower: 75, plan: '45 x 30 m on the city plan (OSM outline)', src: 'KuLaDig O-13591-20110718-18; romanische-kirchen-koeln.de' },
    // the nave west, then the trefoil: a conch north, south and east of the crossing the tower stands on
    plan: [R('4. 2N 2.'), R('4N 2N 2.'), R('8N'), R('8N'), R('4N 2N 2.'), R('4. 2N 2.')],
    rooms: { N: 'H4' }, mat: 'ashlar', inner: 'stone', floor: 'stone', roofMat: 'tile',
    win: W('sww'), doors: [[0, 2, 3, 'arch'], [0, 3, 3, 'arch'], [2, 1, 0, 'door'], [2, 4, 2, 'door']], war: { roof: 1.3, floor: 1, wall: 0.9, hole: 0.9 },
    pal: { wall: COL.tuff, inner: mulc(COL.tuff, 0.85), trim: mulc(COL.tuff, 1.16), floor: COL.concD, ground: mulc(COL.concD, 0.75), rubble: mulc(COL.tuff, 0.9) },
    skin: martinSkin, parts: martinParts, roofCell: () => {}, ground: (u, v) => u >= 4 && ((u + 0.5) * 6 - 30) ** 2 + ((v + 0.5) * 6 - 18) ** 2 > 210 ? null : mulc(COL.concD, 0.75),
  });
  // The great bridge lies in the river and carries nobody: x along the crossing (the west bank left), its middle over the
  // water. `deck` metres of the roadway over the water (left out: the ground at its west end). Its four gate towers are
  // buildings of their own, two cells square, laid on the bank beyond each corner where there is land (`towers: false`: not).
  L122.define('hohenzollern_tower', {
    name: 'Bridge tower', city: 'cologne', w: 2, d: 2, h: 32, ruin: 0.35, tall: () => 26, plan: ['AA', 'AA'], rooms: { A: 'F4' }, mat: 'ashlar', inner: 'stone', floor: 'concrete', roofMat: 'concrete', apron: 1,
    fig: { note: 'the bridge gates by Franz Schwechten, 1911; taken down 1958' }, doors: [[0, 1, 2, 'door'], [1, 0, 0, 'door']], stairs: [[0, 0, 1]], win: (u, v, e, L) => L ? K_WINDOW : K_SOLID,
    war: { roof: 0, floor: 0, wall: 0.2, hole: 0.7 }, pal: { wall: COL.tuff, inner: mulc(COL.tuff, 0.8), trim: mulc(COL.tuff, 1.15), floor: COL.concD, ground: mulc(COL.concD, 0.8) }, skin: towerSkin, roofCell: () => {}, parts: towerParts, debris: false,
  });
  L122.define('hohenzollern', {
    name: 'Hohenzollern Bridge', city: 'cologne', w: 70, d: 6, h: 38, ruin: 1, bridge: true,
    fig: { length: 409.19, spans: [118.88, 167.75, 122.56], width: 29.5, blown: '6 March 1945', src: 'structurae.net/hohenzollernbruecke; stadt-koeln.de' },
    lay: (S, r) => {
      const T = S.terrain, wl = T.waterY === undefined ? 0 : T.waterY, q = cellOf(r, -1, 3), land = T.height(clamp(q[0], 0, GRID - 1), clamp(q[1], 0, GRID - 1)) * HSCALE;
      r.landY = land; r.baseY = wl; r.baseH = wl / HSCALE; r.deck = r.opts.deck !== undefined ? +r.opts.deck : clamp((land - wl) / U, 7, 18);
      if (r.opts.towers === false) return; const lv = (wl + (r.deck - 0.4) * U) / HSCALE;
      for (const c of [[-3, -2], [-3, 6], [71, -2], [71, 6]]) { const a = cellOf(r, c[0], c[1]), b = cellOf(r, c[0] + 1, c[1] + 1), x = Math.min(a[0], b[0]), z = Math.min(a[1], b[1]); let ok = x > 2 && z > 2 && x < GRID - 4 && z < GRID - 4; for (let i = 0; ok && i < 4; i++) { const g = (z + (i >> 1)) * GRID + x + (i & 1); if (T.type[g] === TYPE.water || S.has(x + (i & 1), z + (i >> 1))) ok = false; } if (ok) (r.towers || (r.towers = [])).push(L122.build(S, 'hohenzollern_tower', x, z, { corner: true, rot: r.rot, level: r.opts.towerLevel === undefined ? undefined : r.opts.towerLevel, ruin: r.opts.towerRuin })); }
    },
    seat: (r, T) => { if (T.waterY === undefined) return; r.baseY = T.waterY; if (r.opts.deck === undefined && r.landY !== undefined) r.deck = clamp((r.landY - T.waterY) / U, 7, 20); },
    parts: hohenParts, lodAt: [0, 18, 60],
  });

  // ---- the smaller marks of the city: outlines from OpenStreetMap, heights as given there or estimated
  const ROM = { mat: 'ashlar', inner: 'stone', floor: 'stone', roofMat: 'tile', roofCell: () => {}, pal: { wall: mulc(COL.tuff, 0.95), inner: mulc(COL.tuff, 0.8), trim: mulc(COL.tuff, 1.14), floor: COL.concD, ground: mulc(COL.concD, 0.7), rubble: mulc(COL.tuff, 0.85) } };
  /** THE HAHNENTORBURG, the field side west at rot 0. The Eigelsteintorburg is its sister: the same with rot 1 (field side north). */
  L122.define('hahnentor', Object.assign({
    name: 'Hahnentorburg', city: 'cologne', w: 3, d: 5, h: 23, ruin: 0.45, fig: { built: 'about 1235-1240', outline: '27 x 15 m (OpenStreetMap)', note: 'two half-round towers; about 22 m high, estimated' }, tall: (u, v, c, r) => c === 'P' ? 15 : c === 'B' && r.ruin > 0.3 ? 16 : 21,
    plan: [R('2A 1.'), R('2A 1.'), R('1. 2P'), R('2B 1.'), R('2B 1.')], rooms: { A: 'F4', B: 'F4', P: 'F4' }, doors: [[1, 2, 3, 'arch'], [2, 2, 1, 'arch'], [1, 1, 2, 'door'], [1, 3, 0, 'door'], [1, 1, 2, 'door', 2], [1, 3, 0, 'door', 2]], stairs: [[0, 1, 0], [0, 3, 2]],
    win: (u, v, e, L, run, r) => L === 0 ? K_SOLID : v === 2 && (e === 1 || e === 3) && L === 1 ? K_SOLID : K_WINDOW, after: (S, r, A) => { A.floor(1, 2, 1, false); A.floor(2, 2, 1, false); }, war: { roof: 0, floor: 0.2, wall: 0.15, hole: 0.5 }, skin: gateSkin, above: gateAbove, parts: gateParts,
  }, ROM));
  L122.define('st_gereon', Object.assign({
    name: 'St. Gereon', city: 'cologne', w: 13, d: 4, h: 46, ruin: 0.6, fig: { decagon: '1219-1227', outline: '79 x 40 m with its annexes (OpenStreetMap)', note: 'the decagon about 34 m to the eaves, estimated' }, tall: (u, v, c, r) => c === 'D' ? 34 : c === 'N' ? 36 : c === 'S' ? (r.ruin > 0.3 ? 27 : 36) : c === 'C' ? 18 : 0,
    plan: [R('3. 3D 5. 1N 1.'), R('2V 5D 6C'), R('2V 5D 6C'), R('3. 3D 5. 1S 1.')], rooms: { D: 'H4', C: 'H4', V: 'H2', N: 'F4', S: 'F4' }, roofless: (u, v, c, r) => r.ruin > 0.25 && 'DC'.indexOf(c) >= 0,
    doors: [[0, 1, 3, 'arch'], [0, 2, 3, 'door'], [1, 1, 1, 'arch'], [1, 2, 1, 'arch'], [6, 1, 1, 'open'], [6, 2, 1, 'open'], [11, 1, 0, 'door'], [11, 2, 2, 'door'], [8, 2, 2, 'door'], [4, 3, 2, 'door']], ladders: [[11, 0, 0, 3, 0], [11, 3, 0, 3, 2]], war: { roof: 0, floor: 0.1, wall: 0.1, hole: 0.4 },
    win: (u, v, e, L) => L ? K_WINDOW : K_SOLID, skin: (G, p, lod, M) => { if (p.c !== 'D' && p.u !== 12) romanSkin(G, p, lod, M); }, parts: gereonParts,
  }, ROM));
  L122.define('st_aposteln', Object.assign({
    name: 'St. Aposteln', city: 'cologne', w: 13, d: 6, h: 67, ruin: 0.55, fig: { tower: 67, outline: '80 x 39 m (OpenStreetMap)', note: 'a Romanesque basilica with a trefoil choir; eaves and cupola estimated' }, tall: (u, v, c, r) => c === 'W' ? (r.ruin < 0.25 ? 55 : 43) : c === 'T' ? 20 : u > 8 ? (u < 11 && v > 1 && v < 4 ? 27 : 17) : v === 2 || v === 3 ? 20 : 0,
    plan: [R('2. 3T 4. 2N 2.'), R('2. 3T 6N 2.'), R('2W 3T 8N'), R('2W 3T 8N'), R('2. 3T 6N 2.'), R('2. 3T 4. 2N 2.')], rooms: { W: 'F4', T: 'H4', N: 'H4' }, roofless: (u, v, c, r) => r.ruin > 0.25 && c !== 'W',
    doors: [[0, 2, 3, 'arch'], [1, 2, 1, 'arch'], [1, 3, 1, 'arch'], [4, 1, 1, 'open'], [4, 2, 1, 'open'], [4, 3, 1, 'open'], [4, 4, 1, 'open'], [6, 1, 0, 'arch'], [6, 4, 2, 'arch'], [3, 0, 0, 'door'], [3, 5, 2, 'door']], stairs: [[0, 3, 0]], war: { roof: 0, floor: 0.2, wall: 0.25, hole: 0.5 },
    win: (u, v, e, L) => L ? K_WINDOW : K_SOLID, skin: (G, p, lod, M) => { if (!(p.u >= 9 && (p.v === 0 || p.v === 5 || p.u > 10))) romanSkin(G, p, lod, M); }, parts: apostelnParts,
  }, ROM));
  L122.define('hansahochhaus', {
    name: 'The Hansa tower', city: 'cologne', w: 3, d: 3, h: 65, ruin: 0.25, fig: { height: 65, storeys: 17, built: '1924-1925', src: 'OpenStreetMap (17 storeys, 65 m); 18 x 20 m on the plan' }, tall: () => 61, plan: ['ABB', 'AAB', 'CCC'], rooms: { A: 'F4', B: 'F4', C: 'F4' }, mat: 'thickbrick', inner: 'brick', floor: 'concrete', roofMat: 'concrete',
    doors: [[1, 2, 2, 'arch'], [0, 1, 3, 'door'], [2, 0, 1, 'door'], [1, 1, 2, 'door'], [1, 0, 3, 'door'], [2, 2, 0, 'door']], stairs: [[1, 1, 3]], win: () => K_WINDOW, war: { roof: 0, floor: 0.3, wall: 0, hole: 0.5 }, skin: (G, p, lod, M) => { const o = { col: M.wall, ic: M.inner, t1: 0.35, t0: -0.35, win: PAIR(1.5, 0.85, 2.5), arch: [{ s: 0, w: 3.6, y0: 0, y1: 2.9, top: 'flat', foot: 0 }] }; wall(G, p, o, lod); if (!lod && p.kind === K_WINDOW && !p.holes) for (const q of o.win) { G.box(q.s - 0.9, q.y0 - 0.14, 0.35, q.s + 0.9, q.y0, 0.5, M.trim, 1 | 4 | 8 | 16 | 32); pane(G, q, 0.08, { panes: 1, frame: COL.iron }, p); } },
    roofCell: () => {}, parts: hansaParts, pal: { wall: hex(0x4a2416), inner: mulc(COL.render, 0.6), trim: mulc(COL.sandD, 1.1), floor: mulc(COL.concD, 0.6), ground: mulc(COL.concD, 0.5), rubble: mixc(COL.brick, COL.dust, 0.5) },
  });
  /** What the public buildings share (publicSkin draws them, by each one's `style`). */
  const PUB = { mat: 'thickbrick', inner: 'brick', floor: 'concrete', roofMat: 'metal', skin: publicSkin, above: publicAbove, roofCell: () => {}, lodAt: [0, 12, 44] };
  // --------------------------------------------------------------------------------------------- ARNHEM, 17-21 September 1944
  /** THE ROAD BRIDGE, its long axis north-south at rot 0 (the town at the north end): x, z the middle of the river span. Lay
   *  it after the river and the ramps: its deck runs level at `deckH` height units (left out: the higher of the two banks it
   *  meets) and carries everything (assets/bridges120.js); men and vehicles cross on it, water and quay are drawn beneath. */
  L122.define('arnhem_bridge', {
    name: 'Arnhem road bridge', city: 'arnhem', w: 4, d: 37, h: 32, ruin: 0, bridge: true,
    fig: { spans: [49.98, 120, 49.98], width: 23.2, opened: 1935, type: 'steel Langer arch', src: 'structurae.net/john-frostbrug (rise estimated 1/7 of the span: 17.4 m)' },
    lay: (S, r) => {
      const T = S.terrain, hN = q => T.height(clamp(q[0], 0, GRID - 1), clamp(q[1], 0, GRID - 1)), a = hN(cellOf(r, 1, -1)), b = hN(cellOf(r, 1, 37)); r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : Math.max(a, b);
      layDeck(S, r, 0, 3, 0, 36, 'z'); r.baseY = 0; r.deck = 12;
    },
    seat: (r, T) => { r.baseY = T.waterY === undefined ? 0 : T.waterY; r.deck = Math.max(4, (r.deckH * HSCALE - r.baseY) / U); },
    parts: arnhemParts, lodAt: [0, 14, 60], deckSides: true,
  });
  /** ITS NORTHERN RAMP: `{ len }` cells of concrete viaduct (default 16), `w` wide (4), along the road the map has raised (lay
   *  that first), its south end at the bridge; the street's underpass is `under` metres from its north end. The road and
   *  walls follow the map's heights and the ground under them is DRAWN at the street's level, so one sees through the
   *  passage; in the simulation the raised road is solid ground: nobody walks under it. `flood: true` is `arnhem_viaduct`. */
  L122.define('arnhem_ramp', {
    name: 'The bridge ramp', city: 'arnhem', w: 4, d: 16, h: 14, ruin: 0, bridge: true, param: o => ({ w: Math.max(3, Math.round(o.w || 4)), d: Math.max(6, Math.round(o.len || 16)), open: o.flood ? +o.open || 24 : 0 }),
    fig: { note: 'the approach viaduct of 1934 with the underpass; its length and slope are the map\'s' }, lay: (S, r) => { r.baseY = 0; r.baseH = 0; }, parts: rampParts, lodAt: [0, 14, 60], flat: true, deckSides: true,
  });
  /** THE SOUTHERN APPROACH over the flood meadows: `{ len }` cells (default 42) of the same road on columns, open below, a row
   *  every `open` metres (24). As the ramp: lay the raised road first; to the simulation it is solid ground. */
  L122.define('arnhem_viaduct', {
    name: 'The flood viaduct', city: 'arnhem', w: 4, d: 42, h: 14, ruin: 0, bridge: true, param: o => ({ w: Math.max(3, Math.round(o.w || 4)), d: Math.max(6, Math.round(o.len || 42)), open: +o.open || 24 }),
    fig: { note: 'the flood spans south of the bridge, piers about every 24 m' }, lay: (S, r) => { r.baseY = 0; r.baseH = 0; }, parts: rampParts, lodAt: [0, 14, 70], flat: true, deckSides: true,
  });
  const DUTCH = { wall: hex(0x5e2114), base: hex(0x521c10), trim: mulc(COL.sand, 0.9), inner: mulc(COL.render, 0.62), scar: hex(0x83402c), floor: COL.woodD, ground: mulc(COL.concD, 0.45), rubble: mixc(COL.brick, COL.dust, 0.5), joist: COL.char, frame: mulc(COL.renderW, 0.85) };
  /** THE VAN LIMBURG STIRUM SCHOOL beside the ramp (the front to the east at rot 0): three storeys of brick under a hipped
   *  roof, a low annexe on its south side; the engineers held it until it burnt round them. */
  L122.define('arnhem_school', Object.assign({
    name: 'The school by the ramp', city: 'arnhem', w: 5, d: 6, h: 15, ruin: 0.35, fig: { note: 'main block 30 x 24 m, three storeys; one-storey annexe 14 m deep (ARNHEM\'s layout, from the city plan)' },
    plan: [R('2A 1k 2B'), R('2A 1k 2B'), R('2C 1k 2D'), R('2C 1k 2D'), R('5E'), R('5E')], rooms: { A: 'F3', B: 'F3', C: 'F3', D: 'F3', k: 'F3', E: 'F1' }, doors: [[4, 2, 1, 'arch'], [2, 0, 0, 'door'], [0, 3, 3, 'door'], [2, 3, 2, 'door'], [2, 5, 2, 'door'], [4, 4, 1, 'door'], [1, 1, 1, 'door'], [2, 1, 1, 'door'], [1, 2, 1, 'door'], [2, 2, 1, 'door']],
    stairs: [[2, 1, 2]], war: { roof: 0.9, floor: 0.35, wall: 0.4, hole: 0.9 }, win: () => K_WINDOW, style: { storeys: 3, base: 1, line: 1, cor: 0.6, top: 'seg', w2: 1.5, scars: 5, brick: 0, fall: 0.35, roof: COL.tile, nosoot: 0 }, pal: DUTCH,
    parts: (r, M) => [hipRoof(r, M, [[0, 30, 0, 24, 9.6, 5.4], [0, 30, 24, 36, 3.6, 0.3]], [[15, 6], [6, 18]])],
  }, PUB, { mat: 'brick', floor: 'wood', roofMat: 'tile' }));
  /** THE BRIGADE'S HEADQUARTERS: the waterways office, once the town hospital: white plaster, two storeys, an H (the front to
   *  the east, toward the ramp, at rot 0). */
  L122.define('arnhem_brigade_hq', Object.assign({
    name: 'Brigade headquarters', city: 'arnhem', w: 5, d: 6, h: 11, ruin: 0.3, fig: { built: 1848, note: 'H-plan, wings 30 x 6 m, 36 m over all (ARNHEM\'s layout, from the city plan)' },
    plan: [R('5A'), R('1. 2C 2.'), R('1. 2C 2.'), R('1. 2D 2.'), R('1. 2D 2.'), R('5B')], rooms: { A: 'F2', B: 'F2', C: 'F2', D: 'F2' }, doors: [[2, 2, 1, 'arch'], [1, 3, 3, 'door'], [4, 0, 1, 'door'], [4, 5, 1, 'door'], [2, 0, 2, 'door'], [2, 5, 0, 'door'], [1, 2, 2, 'door']], stairs: [[1, 1, 2], [2, 4, 0]],
    war: { roof: 0.9, floor: 0.4, wall: 0.4, hole: 0.8 }, win: () => K_WINDOW, style: { storeys: 2, base: 0, plain: 1, line: 1, cor: 0.6, w2: 1.15, scars: 4, brick: 0, fall: 0.3, roof: COL.slate, order: 0 }, pal: Object.assign({}, DUTCH, { wall: hex(0x8d897b), base: hex(0x8d897b), trim: hex(0x9a968a), scar: hex(0x6a4334) }),
    parts: (r, M) => [hipRoof(r, M, [[0, 30, 0, 6, 6.6, 2.6], [0, 30, 30, 36, 6.6, 2.6], [6, 18, 5, 31, 6.6, 3.4]], [[9, 3], [21, 3], [9, 33], [21, 33], [12, 18]])],
  }, PUB, { mat: 'brick', floor: 'wood', roofMat: 'tile' }));
  L122.define('st_eusebius', {
    name: 'St. Eusebius', city: 'arnhem', w: 14, d: 7, h: 93, ruin: 0.5, tall: (u, v, c, r) => c === 'T' ? 71 : r.ruin > 0.25 ? 0 : v > 1 && v < 5 ? 30 : 0,
    fig: { tower: 93, src: 'en.wikipedia.org St Eusebius\' Church (tower 93 m, three-aisled cruciform basilica); plan about 84 x 42 m, estimated from the city plan' },
    plan: [R('7. 2N 5.'), R('3. 9N 2.'), R('3T 10N 1.'), R('3T 11N'), R('3T 10N 1.'), R('3. 9N 2.'), R('7. 2N 5.')],
    rooms: { N: 'H4', T: 'F4' }, mat: 'ashlar', inner: 'stone', floor: 'stone', roofMat: 'tile', roofless: (u, v, c, r) => c === 'N' && r.ruin > 0.25,
    win: (u, v, e, L) => { if (!L) return K_SOLID; if (u < 3) return (e === 3 || e === 1 ? v === 3 : u === 1) && L > 1 ? K_WINDOW : K_SOLID; if ((v === 0 && e === 0) || (v === 6 && e === 2)) return L > 1 ? K_WINDOW : K_SOLID; return K_WINDOW; },
    doors: [[0, 3, 3, 'arch'], [2, 3, 1, 'arch'], [7, 0, 0, 'arch'], [8, 6, 2, 'arch'], [4, 5, 2, 'door'], [4, 1, 0, 'door']], stairs: [[1, 2, 1]], war: { roof: 0, floor: 0.2, wall: 0.1, hole: 0.4 },
    pal: { wall: mulc(COL.tuff, 0.82), inner: mulc(COL.renderW, 0.62), trim: mulc(COL.sand, 0.95), floor: COL.woodD, ground: mulc(COL.concD, 0.7), rubble: mixc(COL.tuff, COL.brick, 0.25) },
    skin: eusebiusSkin, parts: eusebiusParts, roofCell: () => {}, ground: (u, v) => u >= 12 && Math.hypot(u * 6 + 3 - 69, v * 6 + 3 - 21) > 13.5 ? null : mulc(COL.concD, 0.7),
  });

  // --------------------------------------------------------------------------------------------------- BERLIN, April 1945
  const REI = (() => { const w = ['aabg', 'ffbg', 'iijk', 'vvjk'], e = ['hdcc', 'hdee', 'yxww', 'yxzz'], O = 'oooooooo', Q = 'qqqqqqqq'; return ['.AAAAnnnrrsssBBBB', '.AAAAnnnrrsssBBBB', '.AAAAmmmmmmmmBBBB', '.AAAAttttuuuuBBBB', '.' + w[0] + O + e[0], '.' + w[0] + O + e[0], '.' + w[1] + O + e[1], '.' + w[1] + O + e[1], '.' + w[1] + O + e[1],
    '_XXXXLPPPPPPMZZZZ', '_XXXXLPPPPPPMZZZZ', '_XXXXLPPPPPPMZZZZ', '_XXXXLPPPPPPMZZZZ', '_XXXXLPPPPPPMZZZZ', '.' + w[2] + Q + e[2], '.' + w[2] + Q + e[2], '.' + w[2] + Q + e[2], '.' + w[3] + Q + e[3], '.' + w[3] + Q + e[3], '.CCCCTTTTUUUUDDDD', '.CCCCNNNNNNNNDDDD', '.CCCCRRRSSVVVDDDD', '.CCCCRRRSSVVVDDDD']; })();
  L122.define('reichstag', {
    name: 'The Reichstag', city: 'berlin', w: 17, d: 23, h: 75, ruin: 0.6, tall: (u, v, c) => 'ABCD'.indexOf(c) >= 0 ? 38 : c === 'P' ? 0 : 23,
    fig: { length: 138, width: 100, dome: 75, built: '1884-1894', src: 'bundestag.de (138 m long, almost 100 m wide, the dome 75 m); corner towers about 40 m, cornice 24 m: estimated from the elevations' },
    plan: REI, rooms: { X: 'H4', P: 'H4', o: 'O', q: 'O', _: 'O' }, defRoom: 'F4', mat: 'ashlar', inner: 'thickbrick', floor: 'concrete', roofMat: 'metal', roofless: (u, v, c, r) => c === 'P' && r.ruin > 0.2,
    win: (u, v, e, L, run) => K_WINDOW,
    doors: [[1, 10, 3, 'arch'], [1, 11, 3, 'arch'], [1, 12, 3, 'arch'], [8, 0, 0, 'arch'], [9, 0, 0, 'arch'], [8, 22, 2, 'arch'], [9, 22, 2, 'arch'], [16, 10, 1, 'arch'], [16, 12, 1, 'arch'], [4, 10, 1, 'arch'], [4, 12, 1, 'arch'], [5, 10, 1, 'arch'], [5, 12, 1, 'arch'], [11, 11, 1, 'arch'], [12, 11, 1, 'arch'], [5, 9, 0, 'door'], [12, 13, 2, 'door'], [5, 13, 2, 'door'], [12, 9, 0, 'door'], [3, 8, 2, 'door'], [3, 14, 0, 'door'], [14, 8, 2, 'door'], [14, 14, 0, 'door'], [4, 2, 1, 'door'], [13, 2, 3, 'door'], [4, 20, 1, 'door'], [13, 20, 3, 'door']],
    stairs: [[2, 1, 1], [15, 1, 3], [2, 21, 1], [15, 21, 3], [6, 2, 1], [11, 20, 3], [3, 5, 2], [14, 5, 2], [3, 17, 0], [14, 17, 0], [14, 10, 2]], war: { roof: 0.5, floor: 0.45, wall: 0.1, hole: 0.75 },
    pal: { wall: mulc(COL.sandD, 0.68), inner: hex(0x5a2a1a, 1.05), trim: mulc(COL.sandD, 0.82), scar: mulc(COL.sand, 0.86), floor: mulc(COL.concD, 0.5), ground: mulc(COL.concD, 0.45), rubble: mixc(COL.sandD, COL.brick, 0.3), joist: COL.rust },
    skin: reichSkin, above: reichAbove, parts: reichParts, roofCell: () => {}, lodAt: [0, 12, 50],
  });
  /** "HIMMLER'S HOUSE": the Ministry of the Interior on the Koenigsplatz, the old General Staff building. */
  L122.define('interior_ministry', Object.assign({
    name: 'Ministry of the Interior', city: 'berlin', w: 15, d: 26, h: 24, ruin: 0.55, tall: (u, v, c, r) => r.ruin > 0.15 ? 15 : 19, fig: { note: 'the General Staff building of 1871 between Koenigsplatz and Moltkestrasse: 91 x 168 m on the plan of 1940, its north-east side cut along the Moltkestrasse; the last twelve metres of the northern point, under two cells wide, are left out' },
    plan: ['AAA............', 'AAA............', 'AAAAA..........', 'BBkIII.........', 'BBkkIII........', 'BBkkkJJJ.......', 'CCkkkkkJJJ.....', 'CCkoookkLLL....', 'CCkooookkLLL...', 'DDkoooookkMMM..', 'DDkooooookkkMMM', 'DDkooooooookkNN', 'EEkoooooooookNN', 'EEkoooooooookNN', 'EEkoooooooookPP', 'FFkoooooooookPP', 'FFkXXXXXXXXXkPP', 'FFkXXXXXXXXXkQQ',
      'GGkoooooooookQQ', 'GGkoooooooookQQ', 'GGkoooooooookRR', 'HHkoooooooookRR', 'HHkoooooooookRR', 'HHkkkkkkkkkkkRR', 'SSTTTTUUUVVVVWW', 'SSTTTTUUUVVVVWW'], rooms: { o: 'O' }, defRoom: 'F4', stairs: [[2, 7, 0], [8, 9, 1], [2, 13, 2], [12, 14, 2], [5, 23, 1]],
    war: { roof: 1.1, floor: 0.6, wall: 0.4, hole: 0.9 }, win: () => K_WINDOW, doors: [[6, 25, 2, 'arch'], [7, 25, 2, 'arch'], [7, 24, 0, 'arch'], [7, 23, 0, 'arch'], [0, 13, 3, 'door'], [0, 19, 3, 'door'], [14, 12, 1, 'door'], [14, 18, 1, 'door'], [9, 6, 1, 'door'], [1, 0, 0, 'door'], [2, 2, 2, 'door'], [1, 13, 1, 'door'], [1, 19, 1, 'door'], [13, 12, 3, 'door'], [13, 18, 3, 'door'], [7, 6, 3, 'door'], [2, 15, 1, 'door'], [12, 20, 3, 'door'], [5, 16, 0, 'door'], [9, 17, 2, 'door'], [3, 16, 3, 'door'], [11, 17, 1, 'door']],
    style: { storeys: 6, base: 1, order: 0, line: 1, ped: 1, brick: 0.7, cor: 1.2, dormer: 1, top: 'seg' }, pal: { wall: mixc(COL.brickP, COL.sandD, 0.35), base: mulc(COL.sandD, 0.95), trim: mulc(COL.sandD, 1.1), inner: mulc(COL.render, 0.6), scar: mulc(COL.sand, 1.05), floor: mulc(COL.concD, 0.5), ground: mulc(COL.concD, 0.45), rubble: mixc(COL.brick, COL.dust, 0.5) }, parts: (r, M) => [publicRoof2(r, M, [[[0, 0, 0], 18, 18, 'n'], [[18, 0, 18], 120, 18], [[18, 0, 4], 92, 15, [0.784, 0.621]], [[90, 0, 66], 72, 18], [[18, 0, 96], 54, 12, 'n', undefined, 3.6], [[0, 0, 138], 90, 18, 'n']]), heapsRound(r, M, [[0, 0], [18, 4], [90, 61], [90, 156], [0, 156]], 18)],
  }, PUB));
  L122.define('kroll', Object.assign({
    name: 'The Kroll Opera', city: 'berlin', w: 15, d: 19, h: 29, ruin: 0.7, tall: (u, v, c, r) => c === 'T' ? 26 : c === 'F' ? 16 : 0, fig: { front: 114, deep: 43, note: 'opposite the Reichstag across the Koenigsplatz, its front to the east: the front building 43 m deep and 112-119 m long (LANDMARKS, off the plan of 1940 and the photographs), the old house behind it' },
    plan: rep(3, R('8. 7a')).concat([R('8. 7c'), R('8g 7c'), R('8g 7c')], rep(7, R('5T 6S 4F')), [R('8h 7e'), R('8h 7e'), R('8. 7e')], rep(3, R('8. 7b'))),
    rooms: { c: 'F4', e: 'F4', a: 'F4', b: 'F4', g: 'F4', h: 'F4', T: 'H4', S: 'H4', F: 'H4' }, roofless: (u, v, c, r) => r.ruin > 0.2 && 'TS'.indexOf(c) >= 0,
    doors: [[14, 8, 1, 'arch'], [14, 9, 1, 'arch'], [14, 10, 1, 'arch'], [11, 8, 3, 'arch'], [11, 10, 3, 'arch'], [5, 7, 3, 'arch'], [5, 11, 3, 'arch'], [11, 0, 0, 'door'], [11, 18, 2, 'door'], [5, 4, 0, 'door'], [5, 14, 2, 'door'], [12, 2, 2, 'door'], [12, 16, 0, 'door'], [7, 5, 1, 'door'], [7, 13, 1, 'door'], [8, 6, 0, 'door'], [8, 12, 2, 'door'], [13, 6, 0, 'door'], [13, 12, 2, 'door'], [2, 6, 0, 'door'], [2, 12, 2, 'door'], [0, 9, 3, 'door']],
    stairs: [[10, 1, 1], [12, 4, 3], [2, 4, 1], [2, 14, 1], [12, 14, 3], [10, 17, 1]], war: { roof: 1.2, floor: 0.7, wall: 0.35, hole: 0.8 }, win: (u, v, e, L, run, r) => K_WINDOW,
    skin: krollSkin, style: { storeys: 4, up: { T: 0, S: 1, F: 1 }, blind: 'TS', base: 1, order: 0, ped: 1, line: 1, plain: 1, top: 'flat', cor: 1.2, attic: 0.8, brick: 0.3, w2: 1.35 }, pal: { wall: hex(0x6f6757), base: hex(0x625b4d), trim: hex(0x7c7361), inner: mulc(COL.render, 0.55), scar: mulc(COL.brick, 1.1), floor: mulc(COL.concD, 0.5), ground: mulc(COL.concD, 0.42), rubble: mixc(COL.brick, COL.dust, 0.55) }, parts: krollParts,
  }, PUB, { skin: krollSkin }));
  /** THE BRANDENBURG GATE, Pariser Platz to the east at rot 0. The five passages are open ground between walls (vehicles drive
   *  through, the middle one the widest); for the battle the four side ones are walled up three metres high with loopholes
   *  (`walled: false`: not). The gatehouses at its two ends are rooms. */
  L122.define('brandenburg_gate', {
    name: 'The Brandenburg Gate', city: 'berlin', w: 3, d: 11, h: 26, ruin: 0.5, overYard: true, tall: (u, v, c) => c === 'p' ? 18 : 0,
    fig: { height: 26, building: 20.3, width: 62.5, depth: 11, columns: 13.5, columnBase: 1.73, passages: [3.8, 3.8, 5.65, 3.8, 3.8], built: '1788-1791', src: 'de.wikipedia.org Brandenburger Tor; structurae.net/brandenburger-tor' },
    plan: rep(3, 'AAA').concat(rep(5, 'pp.'), rep(3, 'BBB')), rooms: { A: 'H3', B: 'H3', p: 'O' }, mat: 'ashlar', inner: 'stone', floor: 'stone', roofMat: 'metal', roofless: (u, v, c, r) => r.ruin > 0.2,
    win: (u, v, e, L) => L ? K_SOLID : (e === 3 || (e === 1 && u === 2)) && (v === 1 || v === 9) ? K_WINDOW : K_SOLID, doors: [[2, 0, 1, 'door'], [2, 2, 1, 'arch'], [2, 8, 1, 'arch'], [2, 10, 1, 'door'], [1, 2, 2, 'door'], [1, 8, 0, 'door'], [0, 0, 0, 'door'], [0, 10, 2, 'door']],
    after: (S, r, A) => { if (r.ruin > 0.2 && r.opts.walled !== false) for (const v of [3, 4, 6, 7]) A.wall(0, v, 3, 0, K_WINDOW, 'brick'); for (const v of [2, 3, 4, 5, 6, 7]) for (const u of [0, 1]) for (let L = 0; L < 4; L++) if (!(L === 0 && u === 1 && (v === 2 || v === 7))) A.wall(u, v, 2, L, K_SOLID, 'ashlar'); }, war: { roof: 0, floor: 0, wall: 0.15, hole: 0.5 }, apron: 2,
    skin: (G, p, lod, M) => { const t = 0.4, o = { col: M.wall, ic: M.inner, t1: t, t0: -0.4, win: [{ s: 0, w: 1.7, y0: 0.7, y1: 2.8, top: 'flat' }], arch: [{ s: 0, w: 3.0, y0: 0, y1: 2.95, top: 'flat', foot: 0 }] }; wall(G, p, o, lod); if (p.kind === K_RUBBLE || lod) return; if (p.L === 0 && p.kind !== K_ARCH && p.kind !== K_DOOR) G.box(-3, 0, t, 3, 0.9, t + 0.16, M.trim, 1 | 16); scars(G, 5.4, 2.6, t + 0.014, 3, p.seed, M.scar, 0.2); },
    above: (G, p, lod, M) => { const r = p.r; if (p.nc === 'p') return; G.push(0, FL, 0); if (r.ruin > 0.2 && p.c === 'B' && hsh(p.u, p.v, p.e, r.seed) < 0.55) broken(G, 6, 0, 0.4, 0.8, 1.8, M.wall, lod, r, p.seed); else doricBand(G, 6, -0.6, 0.4, M.wall, lod, 0.62); G.pop(); },
    roofCell: () => {}, parts: bbgParts, lodAt: [0, 12, 48], pal: { wall: mulc(COL.sandD, 1.16), inner: mulc(COL.renderW, 0.5), trim: mulc(COL.sandD, 1.32), scar: mulc(COL.sand, 1.15), floor: COL.concD, ground: mulc(COL.concD, 0.62), rubble: mulc(COL.sandD, 1.05) },
  });
  /** THE MOLTKE BRIDGE over the Spree, north-south at rot 0: red sandstone, five arches, one corner blown off but the road
   *  open (28 April 1945). Its deck carries everything, at `deckH` height units (left out: the higher bank).
   *  `{ turn, drawOnly: true, deckH }`: drawn `turn` degrees anticlockwise of that, over a roadway the map has laid. */
  L122.define('moltke_bridge', { name: 'Moltke Bridge', city: 'berlin', w: 5, d: 13, h: 9, ruin: 0.5, bridge: true, fig: { width: 26.7, note: 'red sandstone, 1888-91; 78 m long with its quay arches, the openings estimated' },
    lay: (S, r) => { const T = S.terrain, hN = q => T.height(clamp(q[0], 0, GRID - 1), clamp(q[1], 0, GRID - 1)); r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : Math.max(hN(cellOf(r, 2, -1)), hN(cellOf(r, 2, 13))); layDeck(S, r, 0, 4, 0, 12, 'z'); r.baseY = 0; r.deck = 7; },
    seat: (r, T) => { if (r.deckH === undefined) r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : r.baseH; r.baseY = T.waterY === undefined ? 0 : T.waterY; r.deck = Math.max(1.5, (r.deckH * HSCALE - r.baseY) / U); if (r.drawOnly) turnedDeck(r); }, parts: moltkeParts, lodAt: [0, 14, 60], deckSides: true });

  // ------------------------------------------------------------------------------------------------ STALINGRAD, autumn 1942
  const RUS = { wall: hex(0x7a6f5a), base: hex(0x655c4b), trim: hex(0x8a7f69), inner: mulc(COL.render, 0.6), scar: mulc(COL.brick, 1.15), floor: COL.woodD, ground: mulc(COL.dust, 0.5), rubble: mixc(COL.brick, COL.dust, 0.5), joist: COL.char };
  /** PAVLOV'S HOUSE: four storeys, four staircases; 3 x 10 cells at rot 0, its north end to the square, the entrances east. */
  L122.define('pavlov_house', Object.assign({
    name: "Pavlov's House", city: 'stalingrad', w: 10, d: 3, rot0: 1, h: 15, ruin: 0.5, fig: { storeys: 4, src: 'en.wikipedia.org Pavlov\'s House (four storeys); 60 x 18 m, STALINGRAD\'s layout from the 1942 air photographs' },
    plan: rep(3, R('3A 2B 2C 3D')), rooms: { A: 'F4', B: 'F4', C: 'F4', D: 'F4' }, doors: [[1, 0, 0, 'door'], [3, 0, 0, 'door'], [6, 0, 0, 'door'], [8, 0, 0, 'door'], [4, 2, 2, 'door'], [5, 2, 2, 'door'], [2, 1, 1, 'door'], [6, 1, 1, 'door']],
    stairs: [[2, 0, 2], [4, 0, 2], [5, 0, 2], [7, 0, 2]], war: { roof: 1.3, floor: 0.8, wall: 0.7, hole: 1 }, win: (u, v, e, L) => (e === 1 || e === 3) && v === 0 ? K_SOLID : K_WINDOW,
    style: { storeys: 4, base: 1, line: 1, plain: 1, cor: 0.8, w2: 1.2, brick: 0.6, scars: 9, fall: 1.1, roof: COL.rust, burn: 1.7, bare: 1 }, pal: Object.assign({}, RUS), parts: (r, M) => [['foot', (G, lod) => { if (r.ruin < 0.2 || lod > 1) return; for (const q of [[2, 19, 2.0, 1501], [34, 47, 2.2, 1502]]) bank(G, q[0], q[1], 19.6, q[2], 1.1, M.rubble, q[3]); bank(G, 22, 40, -1.4, 1.9, 0.9, M.rubble, 1503); bank(G, 59, 61, 9, 2.6, 1.9, M.rubble, 1504); if (!lod) for (let i = 0; i < 9; i++) { const x = 3 + i * 6.6; if (hsh(i, 5, 171, r.seed) > 0.55) continue; for (let k = 0; k < 9; k++) G.plain(() => G.obox([x + (k % 3 - 1) * 0.62 + ((k / 3) | 0 & 1) * 0.2, 0.16 + ((k / 3) | 0) * 0.27, 18.95], [0.32, 0.14, 0.2], (hsh(i, k, 172, 1) - 0.5) * 0.25, mulc(hex(0x6b6048), 0.75 + hsh(i, k, 173, 1) * 0.35))); } }], publicRoof2(r, M, [[[0, 0, 0], 60, 18, 'n', 12.9, 4.4]])],
  }, PUB, { mat: 'brick', floor: 'wood' }));
  /** THE GERHARDT MILL: red brick, five storeys and a loft, gutted, its walls standing to their full height. */
  L122.define('gerhardt_mill', Object.assign({
    name: 'The Gerhardt mill', city: 'stalingrad', w: 8, d: 4, h: 18, ruin: 0.65, fig: { built: 1903, storeys: 5, src: 'preserved as a ruin beside Pavlov\'s House; 48 x 24 m, STALINGRAD\'s layout from the 1942 air photographs' },
    plan: rep(4, R('4A 4B')), rooms: { A: 'F4', B: 'F4' }, doors: [[1, 0, 0, 'arch'], [6, 0, 0, 'door'], [0, 2, 3, 'door'], [7, 1, 1, 'door'], [2, 3, 2, 'arch'], [5, 3, 2, 'door'], [3, 1, 1, 'arch'], [3, 2, 1, 'arch'], [3, 1, 1, 'arch', 1], [3, 2, 1, 'arch', 2]],
    stairs: [[1, 1, 1], [6, 2, 3]], war: { roof: 1.4, floor: 1.0, wall: 0.45, hole: 1.1 }, win: () => K_WINDOW, style: millStyle, floor: 'wood',
    pal: { wall: mulc(COL.brick, 1.05), court: COL.brick, trim: mulc(COL.brick, 1.25), inner: mulc(COL.brick, 0.95), scar: mulc(COL.brickP, 1.22), floor: COL.woodD, ground: mulc(COL.dust, 0.5), rubble: mixc(COL.brick, COL.dust, 0.35), joist: COL.char }, parts: () => [],
  }, PUB, { floor: 'wood' }));
  /** STALINGRAD I: the railway station, its long front to the square (south at rot 0), the tracks behind it. */
  L122.define('stalingrad_station', Object.assign({
    name: 'Stalingrad station', city: 'stalingrad', w: 20, d: 6, h: 25, ruin: 0.6, fig: { note: 'Stalingrad I on the station square; 120 x 36 m, STALINGRAD\'s layout from the 1942 air photographs' },
    plan: [R('4A 3B 6H 3C 4D'), R('4A 3B 6H 3C 4D'), R('7k 6H 7l'), R('7k 6H 7l'), R('4E 3F 6H 3G 4I'), R('4E 3F 6H 3G 4I')], rooms: { H: 'H4' }, defRoom: 'F4', doors: [[9, 5, 2, 'arch'], [10, 5, 2, 'arch'], [9, 0, 0, 'arch'], [10, 0, 0, 'arch'], [2, 5, 2, 'door'], [17, 5, 2, 'door'], [2, 0, 0, 'door'], [17, 0, 0, 'door'], [6, 2, 1, 'arch'], [13, 2, 3, 'arch'], [6, 3, 1, 'arch'], [13, 3, 3, 'arch'], [0, 2, 3, 'door'], [19, 3, 1, 'door']],
    stairs: [[5, 2, 3], [14, 3, 1]], war: { roof: 1.3, floor: 0.7, wall: 0.5, hole: 0.9 }, win: () => K_WINDOW, style: { storeys: 4, base: 1, order: 1, plain: 1, line: 1, top: 'round', cor: 0.9, brick: 0.2, scars: 6, fall: 0.8, roof: COL.rust, burn: 1.45, bare: 1 }, pal: Object.assign({}, RUS, { wall: hex(0x857a63), trim: hex(0x968b74) }), parts: stationParts,
  }, PUB, { skin: stationSkin }));
  /** The fountain of the dancing children on the station's square (the `Barmaley`): drawn only. */
  L122.define('children_fountain', { name: 'The children\'s fountain', city: 'stalingrad', w: 2, d: 2, h: 3, ruin: 0.3, bridge: true, fig: { note: 'six children and a crocodile, 1939; a basin about 11 m across' },
    lay: (S, r) => { const T = S.terrain, c = cellOf(r, 0, 0); r.baseH = T.height(c[0], c[1]); r.baseY = r.baseH * HSCALE; }, seat: (r, T) => { r.baseY = T.heightAt(r.mid[0], r.mid[1]); }, parts: r => [['ring', (G, lod) => fountain(G, lod, 6, 6, r)]], lodAt: [0, 10, 30] });
  /** THE UNIVERMAG, the department store on the Square of the Fallen Fighters: two wings in an angle, their corner (north-west
   *  at rot 0) and its entrances toward the streets, a yard inside the angle. */
  L122.define('univermag', Object.assign({
    name: 'The Univermag', city: 'stalingrad', w: 9, d: 9, h: 19, ruin: 0.55, fig: { storeys: 5, built: 1938, note: 'the central department store; two wings 18 m deep, 54 m long, STALINGRAD\'s layout from the 1942 air photographs' },
    plan: rep(3, R('3A 3B 3C')).concat(rep(3, R('3D 6.')), rep(3, R('3E 6.'))), rooms: {}, defRoom: 'F4', doors: [[1, 0, 0, 'arch'], [7, 0, 0, 'door'], [0, 1, 3, 'arch'], [0, 7, 3, 'door'], [1, 8, 2, 'door'], [8, 1, 1, 'door'], [5, 2, 2, 'door'], [2, 5, 1, 'door'], [2, 1, 1, 'arch'], [5, 1, 1, 'arch'], [1, 2, 2, 'arch'], [1, 5, 2, 'arch'], [2, 1, 1, 'arch', 2], [1, 2, 2, 'arch', 2]],
    stairs: [[0, 2, 0], [7, 1, 3], [1, 7, 0]], war: { roof: 1.2, floor: 0.6, wall: 0.4, hole: 0.8 }, win: () => K_WINDOW, style: { bare: 1, burn: 1.35, storeys: 5, base: 1, order: 1, one: 1, w: 3.9, plain: 1, cor: 1.2, attic: 1.2, brick: 0.25, scars: 5, fall: 0.6, rise: 0.4 }, pal: Object.assign({}, RUS, { wall: hex(0x80786a), trim: hex(0x91897a), scar: hex(0x6b5f50), floor: mulc(COL.concD, 0.5) }), parts: (r, M) => [publicRoof2(r, M, [[[18, 0, 0], 54, 18, undefined, 17.4, 0.5], [[18, 0, 0], 36, 18, 'n', 17.4, 0.5]])],
  }, PUB));
  /** A LANDING STAGE on the Volga: 12 x 54 m of planks on piles, long axis north-south at rot 0; men and light vehicles cross on
   *  it. `deckH` height units (left out: 1.2 m over the water, or the bank it starts from). */
  function landingParts(r) {
    const W = 12, L = r.D.d * CELL, h = r.deck, w1 = mulc(COL.wood, 0.62), w2 = mulc(COL.wood, 0.45); return [['stage', (G, lod) => { G.plain(() => {
      const n = lod > 1 ? 9 : lod ? 36 : 150; for (let i = 0; i < n; i++) { const a = L * i / n, b = L * (i + 1) / n - (lod ? 0 : 0.05), q = hsh(i, 1, 181, r.seed); if (r.ruin > 0.2 && !lod && q < r.ruin * 0.09) continue; const x0 = lod ? 0.2 : 0.2 - q * 0.25, x1 = lod ? W - 0.2 : W - 0.2 + hsh(i, 2, 181, r.seed) * 0.25; G.box(x0, h - 0.1, a, x1, h, b, mulc(w1, 0.72 + hsh(i, 3, 181, 1) * 0.6), lod ? 16 | 4 | 8 : 31); }
      if (lod > 1) return; for (let z = 1; z < L; z += 6) for (const x of [0.7, 4.2, 7.8, 11.3]) { G.frustum(x, z, -6, 0, 0.17, 0.17, 6, COL.deep); G.frustum(x, z, 0, h + (x < 1 || x > 11 ? 1.0 : -0.1), 0.17, 0.15, 6, w2, 0, 1); } for (let z = 1; z < L; z += 6) { G.box(0.3, h - 0.42, z - 0.14, W - 0.3, h - 0.1, z + 0.14, w2, 63); if (!lod) for (const x of [0.7, 7.8]) G.bar1([x, 0.1, z], [x + 3.4, h - 0.3, z], 0.12, 0.14, w2); }
      for (const x of [0.7, 11.3]) for (let z = 1; z < L - 6; z += 6) if (hsh(z, x | 0, 182, r.seed) > r.ruin * 0.5) G.bar1([x, h + 0.92, z], [x, h + 0.92, z + 6], 0.1, 0.1, w1); if (!lod) for (let i = 0; i < 5; i++) { const x = 2 + hsh(i, 1, 183, r.seed) * 8, z = 8 + i * 9.4, k = 0.45 + hsh(i, 2, 183, 1) * 0.25; G.obox([x, h + k * 0.7, z], [k, k * 0.7, k * 0.8], hsh(i, 3, 183, 1) * 3, mulc(COL.wood, 0.7 + hsh(i, 4, 183, 1) * 0.4)); }
    }); }]];
  }
  L122.define('volga_landing', { name: 'Landing stage', city: 'stalingrad', w: 2, d: 9, h: 3, ruin: 0.4, bridge: true, fig: { note: 'a timber stage for the river ferries, 54 x 12 m: STALINGRAD\'s layout' },
    lay: (S, r) => { const T = S.terrain, hN = q => T.height(clamp(q[0], 0, GRID - 1), clamp(q[1], 0, GRID - 1)); r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : Math.max((T.waterY === undefined ? 0 : T.waterY) / HSCALE + 0.4, Math.min(2.5, hN(cellOf(r, 0, -1)))); layDeck(S, r, 0, 1, 0, 8, 'z'); r.baseY = 0; r.deck = 2; },
    seat: (r, T) => { r.baseY = T.waterY === undefined ? 0 : T.waterY; r.deck = Math.max(0.8, (r.deckH * HSCALE - r.baseY) / U); }, parts: landingParts, lodAt: [0, 10, 40], deckSides: true });
  /** THE GRAIN ELEVATOR in the south of the city: the lift tower (the north end at rot 0) and its silos, concrete. */
  L122.define('grain_elevator', Object.assign({
    name: 'The grain elevator', city: 'stalingrad', w: 4, d: 16, h: 42, ruin: 0.45, tall: (u, v, c) => c === 'T' ? 41 : 31, fig: { note: 'the concrete elevator of 1940-41 held 17-22 September 1942; 96 x 24 m and about 40 m high, estimated from photographs\' proportions' },
    plan: rep(4, R('4T')).concat(rep(12, R('4S'))), rooms: { T: 'F4', S: 'H4' }, mat: 'concrete', doors: [[1, 0, 0, 'arch'], [0, 2, 3, 'door'], [3, 2, 1, 'door'], [1, 3, 2, 'arch'], [2, 3, 2, 'arch'], [0, 9, 3, 'door'], [3, 9, 1, 'door'], [2, 15, 2, 'door']], stairs: [[2, 1, 1], [1, 2, 3]], war: { roof: 0, floor: 0.2, wall: 0.1, hole: 0.7 }, win: (u, v, e, L) => v < 4 ? K_WINDOW : L ? K_SOLID : (v & 1) ? K_WINDOW : K_SOLID,
    style: { storeys: 4, base: 0, cor: 0.01 }, pal: { wall: mulc(COL.conc, 0.72), trim: mulc(COL.conc, 0.8), inner: mulc(COL.concD, 0.8), floor: COL.concD, ground: mulc(COL.concD, 0.6), rubble: mulc(COL.concD, 0.8) }, parts: elevatorParts, above: () => {},
  }, { inner: 'concrete', floor: 'concrete', roofMat: 'concrete', skin: (G, p, lod, M) => { if (p.c === 'S' && p.L && !p.holes && p.kind !== K_RUBBLE) return; publicSkin(G, p, lod, M); }, roofCell: () => {}, lodAt: [0, 14, 52] }));
  // ======================================================= MARKET GARDEN (LANDMARKS2): the campaign's marks, September 1944
  // Oosterbeek, Nijmegen, Grave, Son and Veghel, in the state of 17-26 September 1944. Everything of theirs is in this one
  // block, in a scope of its own. Figures and their sources: .claude/wip122/landmarks2/NOTES.md.
  (function () {
    const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    /** An opening that runs over several storeys (y0, y1 metres over the base), as storey L has it; null: none of it there. */
    const part = (o, L) => { const a = o.y0 - L * FL, b = o.y1 - L * FL; if (b < 0.03 || a > FL - 0.03) return null; const lo = a < -0.001, hi = b > FL + 0.001; return { s: o.s, w: o.w, y0: Math.max(0.0001, a), y1: hi ? FL - 0.0001 : b, top: hi ? 'flat' : o.top || 'flat', k: o.k, lo, hi, of: o }; };
    const parts = (ops, L) => (ops || []).map(o => part(o, L)).filter(Boolean);
    /** The sides of an opening's piece, its sill and head where they are in this storey. */
    function jambs(G, q, t0, t1, col, seg) { const L = outline(q, seg), n = L.length; for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n]; if (i === 0 && (q.lo || q.foot !== undefined)) continue; if (q.hi && a[1] > FL - 0.01 && b[1] > FL - 0.01) continue; G.quad([a[0], a[1], t1], [b[0], b[1], t1], [b[0], b[1], t0], [a[0], a[1], t0], col); } }
    /** A PANEL WITH THE OPENINGS IT REALLY HAS (`o.ops`, in its own storey), whatever kind the wall grid gives it; rubble, shell
     *  holes, the far level, corners and a broken top as `wall` has them. -> true while it stands whole. */
    function panel(G, p, o, lod) {
      const has = o.ops && o.ops.length, q = { col: o.col, ic: o.ic, t0: o.t0, t1: o.t1, win: o.ops, door: o.ops, arch: o.ops, ragged: o.ragged, seg: o.seg }, nk = G.nk; if (o.plain) { q.plain = 1; if (o.plainIn) q.plainIn = undefined; } else if (o.plainIn) q.plainIn = 1;
      const ce = o.ce === undefined ? o.t1 : o.ce, P = Object.assign({}, p, { kind: p.kind === K_RUBBLE ? K_RUBBLE : has ? (p.kind === K_SOLID ? K_WINDOW : p.kind) : K_SOLID, cp: false, cm: false }), post = () => { if (o.plain) G.nk = 0.5; if (p.cp) G.quad([3, 0, o.t1], [3 + ce, 0, o.t1], [3 + ce, FL, o.t1], [3, FL, o.t1], o.col); if (p.cm) G.quad([-3 - ce, 0, o.t1], [-3, 0, o.t1], [-3, FL, o.t1], [-3 - ce, FL, o.t1], o.col); G.nk = nk; };
      if (p.kind !== K_RUBBLE) post(); if (p.kind === K_RUBBLE || p.holes || lod > 1) { wall(G, P, q, lod); if (p.holes && p.kind !== K_RUBBLE && !lod) rims(G, p, o); return p.kind !== K_RUBBLE && !p.holes; }
      const t0 = o.t0, t1 = o.t1, ic = o.ic || mulc(o.col, 0.9), sg = o.seg || (lod ? 5 : 10); if (o.plain) G.nk = 0.5; face(G, -3, 3, 0, FL, o.ops, t1, o.col, false, sg); if (has) for (const k of o.ops) jambs(G, k, t0, t1, mulc(o.col, 0.82), sg); if (!p.up && (p.L < p.want - 1 || (!p.roofed && o.ragged !== false))) crest(G, p, t0, t1, FL, o.col, lod);
      if (o.plain || o.plainIn) G.nk = 0.5; face(G, -3, 3, 0, FL, o.ops, t0, ic, true, sg); G.nk = nk; return true;
    }
    /** PLASTER IS ONE EVEN SHEET. The occlusion baked over the landmark's 1 m voxels lies on the few corners of a wall and runs between
     *  them as blurred bands. What `f` draws with short normals (`plain`) on the outer side of the panel's frame, beyond depth `t`, keeps
     *  its own colour instead: undersides darker, no bands; stone, rooms and reveals keep the occlusion. `t` null: all that `f` draws. */
    function even(G, t, f) {
      const a = G.n, m = G.M, B = G.bare || (G.bare = []); f(); const P = G.P, N = G.N, C = G.C;
      for (let i = a; i < G.n; i++) { const j = i * 3, l = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; if (l > 0.75) continue; const y = N[j + 1] / l;
        if (t !== null) { const z = m ? (P[j] - m[3]) * m[2] + (P[j + 1] - m[7]) * m[6] + (P[j + 2] - m[11]) * m[10] : P[j + 2], out = m ? (N[j] * m[2] + N[j + 1] * m[6] + N[j + 2] * m[10]) / l : N[j + 2] / l; if (z < t || out < -0.3) continue; }
        const k = y < -0.6 ? 0.55 : y > 0.6 ? 1 : 0.92; C[j] *= k; C[j + 1] *= k; C[j + 2] *= k; if (B.length && B[B.length - 1] === i) B[B.length - 1] = i + 1; else B.push(i, i + 1); }
    }
    /** WHAT A SHELL LEAVES ROUND ITS HOLE: courses broken off at different lengths, and the plaster gone from the stone about it
     *  (`o.bare`). The hole itself lies where the wall grid has it (strips() of LANDMARKS). */
    function rims(G, p, o) {
      const t0 = o.t0, t1 = o.t1, flip = needFlip(p), at = (c, row) => c >= 0 && c < 4 && row >= 0 && row < 2 && !!(p.holes & (1 << (row * 4 + (flip ? 3 - c : c)))), inOp = (x, y) => (o.ops || []).some(q => Math.abs(x - q.s) < q.w / 2 + 0.05 && y > q.y0 - 0.05 && y < q.y1 + 0.05);
      const nk = G.nk, edge = mulc(o.bare || o.col, 0.78); if (o.bare) G.nk = 1;
      for (let b = 0; b < 8; b++) if (p.holes & (1 << b)) { const c = flip ? 3 - b % 4 : b % 4, row = b >> 2, j = k => hsh(p.seed, b, k, 3) * 0.28, x0 = -3 + c * 1.5 + 0.02 - j(0) * 0.7, x1 = -1.5 + c * 1.5 - 0.02 + j(1) * 0.7, y0 = Math.max(0, row * 1.5 - (row ? j(2) : 0)), y1 = Math.min(FL, row * 1.5 + 1.5 + (row ? -j(3) : j(3))), L = !at(c - 1, row), R = !at(c + 1, row);
        for (let i = 0, y = y0; y < y1 - 0.05; i++) { const h = 0.2 + hsh(p.seed, b * 9 + i, 31, 1) * 0.14, ye = Math.min(y1, y + h); for (const e of [L ? -1 : 0, R ? 1 : 0]) { if (!e) continue; const w = Math.pow(hsh(p.seed, b * 9 + i, 33 + e, 1), 1.4) * 0.34; if (w < 0.05) continue; const a = e < 0 ? Math.max(x0, -3) : Math.min(x1, 3), m = a - e * w / 2; if (inOp(m, (y + ye) / 2)) continue; G.box(Math.min(a, a - e * w), y, t0 + 0.05, Math.max(a, a - e * w), ye, t1 - 0.03, edge, 1 | 2 | 16 | 32 | (e < 0 ? 4 : 8)); } y = ye; }
        if (!at(c, row + 1) && y1 < FL - 0.02) for (let i = 0; i < 4; i++) { const a = lerp(x0, x1, i / 4), e = lerp(x0, x1, (i + 1) / 4), h = Math.pow(hsh(p.seed, b * 9 + i, 37, 1), 1.3) * 0.3; if (h > 0.05 && !inOp((a + e) / 2, y1 - h / 2)) G.box(a, y1 - h, t0 + 0.05, e, y1, t1 - 0.03, edge, 1 | 2 | 4 | 8 | 32); }
        if (!o.bare) continue; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, n = 14, P = i => { const f = (i % n) / n * TAU, X = Math.cos(f), Y = Math.sin(f), k = 1 / Math.max(Math.abs(X) / hx, Math.abs(Y) / hy), w = 0.1 + hsh(p.seed, b * 17 + i % n, 39, 1) * 0.42; return [[cx + X * k, cy + Y * k], [clamp(cx + X * (k + w), -3, 3), clamp(cy + Y * (k + w), 0.01, FL)]]; };
        for (let i = 0; i < n; i++) { const A = P(i), B = P(i + 1), mx = (A[1][0] + B[1][0] + A[0][0] + B[0][0]) / 4, my = (A[1][1] + B[1][1] + A[0][1] + B[0][1]) / 4; if (inOp(mx, my) || at(Math.floor((mx + 3) / 1.5), Math.floor(my / 1.5)) || my < 0.05 && !row) continue; G.sheet([[A[0][0], A[0][1], t1 + 0.012], [A[1][0], A[1][1], t1 + 0.012], [B[1][0], B[1][1], t1 + 0.012], [B[0][0], B[0][1], t1 + 0.012]], o.bare); } }
      G.nk = nk;
    }
    /** The joinery of an opening's piece: posts at its sides, `n` lights, a bar every `dy` metres, a rail at its foot or head
     *  where the opening ends; `glass`: the panes still in it. */
    function joinery(G, q, t, c, o) { G.plain(() => {
      const a = q.s - q.w / 2, b = q.s + q.w / 2, h = q.top === 'round' ? q.w / 2 * 0.75 : q.top === 'point' ? q.w * 0.6 : 0, y1 = q.y1 - h, m = o.m || 0.05, d = 0.07; G.box(a, q.y0, t - d, a + 0.07, y1, t, c, 13); G.box(b - 0.07, q.y0, t - d, b, y1, t, c, 13); const L = h ? outline(q, 8) : null; for (let i = 1; i < (o.n || 2); i++) { const s = lerp(a, b, i / (o.n || 2)); G.box(s - m / 2, q.y0, t - d, s + m / 2, h ? crown(L, s) - 0.02 : q.y1, t, c, 15); }
      if (!q.lo) G.box(a, q.y0, t - d, b, q.y0 + 0.08, t, c, 1 | 2 | 16); if (!q.hi) G.box(a, y1 - 0.07, t - d, b, y1, t, c, 1 | 2 | 16 | 32); if (o.dy) for (let y = (Math.floor(q.y0 / o.dy) + 1) * o.dy; y < y1 - 0.15; y += o.dy) G.box(a, y - m / 2, t - d, b, y + m / 2, t, c, 1 | 2 | 16 | 32);
      if (o.glass) { const top = outline(q, 6); G.nk = 0.5; for (let i = 1; i < top.length - 1; i++) G.sheet([[top[0][0], top[0][1], t - 0.04], [top[i][0], top[i][1], t - 0.04], [top[i + 1][0], top[i + 1][1], t - 0.04]], COL.glass); }
    }); }
    /** PITCHED ROOFS OFF THEIR FACES, each [eaves left, eaves right, ridge right, ridge left] as a man outside sees it (three points:
     *  a hip): laid in panels, some gone by the record's ruin (`share` of it) with the rafters showing, boards on the underside. */
    function slopes(G, lod, r, faces, col, o) {
      o = o || {}; const key = o.key || 0, sh = (o.share === undefined ? 1.1 : o.share) * r.ruin, rows = lod > 1 ? 1 : o.rows || 2;
      faces.forEach((f, k) => { const len = Math.hypot(f[1][0] - f[0][0], f[1][2] - f[0][2]), n = lod > 1 ? 1 : Math.max(1, Math.round(len / (o.bay || 3.2))), P = (t, u) => lerp3(lerp3(f[0], f[1], t), f.length === 3 ? f[2] : lerp3(f[3], f[2], t), u);
        for (let j = 0; j < n; j++) for (let g = 0; g < rows; g++) { const a = j / n, b = (j + 1) / n, u = g / rows, v = (g + 1) / rows, tip = f.length === 3 && g === rows - 1;
          if (r.ruin > 0.12 && lod < 2 && hsh(j + k * 11, g + key * 5, 121, r.seed) < sh) { if (!lod && o.frame !== false) for (const q of [0.12, 0.5, 0.88]) if (hsh(j * 3 + k, g * 7 + ((q * 9) | 0), key + 122, r.seed) > sh * 0.4) G.bar(P(lerp(a, b, q), u), P(lerp(a, b, q), v), 0.14, 0.2, COL.char); continue; }
          const Q = tip ? [P(a, u), P(b, u), f[2]] : [P(a, u), P(b, u), P(b, v), P(a, v)], c = mulc(col, 0.93 + hsh(j, g + k, key, 3) * 0.12); G.poly(Q, c); if (lod < 2) G.poly(Q.slice().reverse(), COL.woodD); } });
    }
    /** A stone urn or knob on a gable: a turned profile `h` high. */
    const urn = (G, x, y, z, h, col, lod) => { if (lod > 1) return; const k = h, n = lod ? 5 : 8; G.plain(() => G.lathe(x, z, [[0.17 * k, y], [0.17 * k, y + 0.1 * k], [0.09 * k, y + 0.16 * k], [0.24 * k, y + 0.36 * k], [0.26 * k, y + 0.52 * k], [0.11 * k, y + 0.66 * k], [0.13 * k, y + 0.74 * k], [0.0001, y + k]], n, col)); };
    /** A balustrade between two plan points at height y: a post at each end, turned balusters under a rail. */
    function balustrade(G, a, b, y, h, col, lod, o) { o = o || {}; on(G, a, b, y, L => { const top = mulc(col, 1.08); if (lod > 1) { G.sheet([[-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, h, 0], [-L / 2, h, 0]], mulc(col, 0.8)); return; } if (o.posts !== false) for (const k of [-1, 1]) G.box(k * (L / 2 - 0.16) - 0.17, 0, -0.17, k * (L / 2 - 0.16) + 0.17, h + 0.06, 0.17, col, 31); G.box(-L / 2, 0, -0.12, L / 2, 0.12, 0.12, col, 1 | 2 | 16); G.box(-L / 2, h - 0.12, -0.14, L / 2, h, 0.14, top, 63 & ~12);
      if (lod) { G.sheet([[-L / 2, 0.12, 0], [L / 2, 0.12, 0], [L / 2, h - 0.12, 0], [-L / 2, h - 0.12, 0]], mulc(col, 0.62)); return; } const n = Math.max(1, Math.round((L - 0.5) / 0.3)); G.plain(() => { for (let i = 0; i < n; i++) { const s = -L / 2 + 0.25 + (i + 0.5) * (L - 0.5) / n; if (o.gone && o.gone(i)) continue; G.lathe(s, 0, [[0.05, 0.12], [0.095, 0.12 + (h - 0.24) * 0.36], [0.045, 0.12 + (h - 0.24) * 0.72], [0.07, h - 0.12]], 4, col, Math.PI / 4); } }); }); }
    /** A dormer standing on a slope: its front `w` wide at (x, z), facing `yaw` (0 south), from y up `h`, running back `d`; a flat lead top. */
    function dormer(G, lod, x, z, yaw, y, w, h, d, c, roof) { const nk = G.nk; G.nk = 0.5; dormer1(G, lod, x, z, yaw, y, w, h, d, c, roof); G.nk = nk; }
    function dormer1(G, lod, x, z, yaw, y, w, h, d, c, roof) { G.push(x, y, z, yaw); G.box(-w / 2, 0, -d, w / 2, h, 0, c, 4 | 8); face(G, -w / 2, w / 2, 0, h, [{ s: 0, w: w - 0.4, y0: 0.2, y1: h - 0.2, top: 'flat' }], 0, c); G.quad([-w / 2 + 0.2, 0.2, -0.12], [w / 2 - 0.2, 0.2, -0.12], [w / 2 - 0.2, h - 0.2, -0.12], [-w / 2 + 0.2, h - 0.2, -0.12], COL.glass); G.box(-w / 2 - 0.15, h, -d, w / 2 + 0.15, h + 0.14, 0.2, roof, 63 & ~2); if (!lod) G.plain(() => G.box(-0.04, 0.2, -0.12, 0.04, h - 0.2, -0.04, c, 13)); G.pop(); }
    /** A moulding along a panel, turned at the corners it ends on: y0 to y1, `d` proud of the face at t. */
    const band = (G, p, y0, y1, t, d, col, f) => { const a = -3 - (p.cm ? t + d : 0), b = 3 + (p.cp ? t + d : 0); G.box(a, y0, t, b, y1, t + d, col, f || (1 | 4 | 8 | 16 | 32)); };
    /** The sides of a panel that stands proud of its neighbours on the same front. */
    const cheeks = (G, p, z0, t, y0, y1, col) => { if (!p.cp) G.quad([3, y0, t], [3, y0, z0], [3, y1, z0], [3, y1, t], col); if (!p.cm) G.quad([-3, y0, z0], [-3, y0, t], [-3, y1, t], [-3, y1, z0], col); };
    /** A moulding at the wall's foot, broken where an opening comes down to the ground. */
    const plinth = (G, p, y1, t, d, col, ops) => { const cut = (ops || []).filter(o => o.y0 < y1 - 0.05).sort((a, b) => a.s - b.s); let a = -3 - (p.cm ? t + d : 0); for (const o of cut) { G.box(a, 0, t, o.s - o.w / 2, y1, t + d, col, 1 | 4 | 8 | 16); a = o.s + o.w / 2; } G.box(a, 0, t, 3 + (p.cp ? t + d : 0), y1, t + d, col, 1 | 4 | 8 | 16); };
    /** What the wall grid holds at an edge of a placed landmark: { m, kind, holes }. */
    const stateOf = (r, u, v, e, L) => { const q = cellOf(r, u, v), i = r.S.li(q[0], q[1], L) * 4 + edgeOf(r, e); return { m: r.S.wallM[i], kind: r.S.wallK[i] & 7, holes: r.S.wallHole[i] }; };
    const standsWhole = (r, u, v, e, L) => { const q = stateOf(r, u, v, e, L); return !!q.m && q.kind !== K_RUBBLE && !q.holes; };
    /** Louvred shutters thrown back either side of an opening's piece. */
    function shutters(G, q, t, col, seed) { const w = q.w * 0.46; for (const k of [-1, 1]) { const h = hsh(seed, k + 2, (q.s * 4) | 0, 9); if (h < 0.22) continue; const x = q.s + k * (q.w / 2 + 0.07 + w / 2), y0 = q.lo ? q.y0 : q.y0 + 0.02, y1 = q.hi ? q.y1 : q.y1 - 0.02; G.plain(() => { G.box(x - w / 2, y0, t, x + w / 2, y1, t + 0.05, col, 13 | (q.lo ? 0 : 32) | (q.hi ? 0 : 16)); for (let y = y0 + 0.12; y < y1 - 0.1; y += 0.2) G.quad([x - w * 0.36, y, t + 0.055], [x + w * 0.36, y, t + 0.055], [x + w * 0.36, y + 0.09, t + 0.055], [x - w * 0.36, y + 0.09, t + 0.055], mulc(col, 0.6)); }); } }
    /** A STRETCH OF WALL THAT DOES NOT LIE ON THE GRID'S EDGE (an apse, a chamfer): `segs` [[a, b, openings], ...], the points [s, t] in
     *  the panel's own plan from left to right as a man outside sees them, `th` thick. Shell holes and rubble as the grid has them.
     *  An opening with `deep` is a blind arch that deep, with `win`, a window, in its back or with none. */
    function bent(G, p, segs, th, o, lod) {
      const col = o.col, ic = o.ic || mulc(col, 0.85), sg = lod ? 5 : 9; segs.forEach((q, k) => { const a = q[0], b = q[1]; on(G, a, b, 0, L => {
        if (p.kind === K_RUBBLE) { broken(G, L, 0, 0, th, 1.0, mulc(col, 0.86), lod, p.r, (p.seed + k) % 997); return; }
        const ops = (q[2] || []).slice(); if (p.holes && lod < 2) { const flip = needFlip(p); for (let i = 0; i < 8; i++) if (p.holes & (1 << i)) { let c = i % 4; if (flip) c = 3 - c; const s = -3 + c * 1.5 + 0.75, f = (s - a[0]) / ((b[0] - a[0]) || 1e-6), row = i >> 2, j = n => hsh(p.seed, i, n, 3) * 0.28; if (f < 0 || f >= 1) continue; ops.push({ s: clamp((f - 0.5) * L, -L / 2 + 0.7, L / 2 - 0.7), w: 1.3 - j(0), y0: row ? 1.5 - j(1) : 0.0001, y1: row ? 2.95 - j(2) : 1.5 + j(3), top: 'flat', lo: !row, hole: 1 }); } }
        G.nk = o.plain ? 0.5 : 1; if (lod > 1) { G.quad([-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, FL, 0], [-L / 2, FL, 0], col); G.quad([L / 2, 0, -th], [-L / 2, 0, -th], [-L / 2, FL, -th], [L / 2, FL, -th], ic); for (const y of ops) { const z = y.deep ? y.win : y; if (z) G.quad([z.s - z.w / 2, z.y0, 0.04], [z.s + z.w / 2, z.y0, 0.04], [z.s + z.w / 2, z.hi ? FL : z.y1 - z.w * 0.3, 0.04], [z.s - z.w / 2, z.hi ? FL : z.y1 - z.w * 0.3, 0.04], COL.dark); } G.nk = 1; return; }
        const thru = ops.map(z => z.deep ? z.win : z).filter(Boolean); face(G, -L / 2, L / 2, 0, FL, ops, 0, col, false, sg); face(G, -L / 2, L / 2, 0, FL, thru, -th, ic, true, sg); for (const z of ops) { if (!z.deep) { jambs(G, z, -th, 0, mulc(col, z.hole ? 0.7 : 0.8), sg); continue; } jambs(G, z, -z.deep, 0, mulc(col, 0.8), sg); face(G, z.s - z.w / 2, z.s + z.w / 2, z.y0, Math.min(FL, z.y1 + 0.01), z.win ? [z.win] : null, -z.deep, z.col || col, false, sg); if (z.win) jambs(G, z.win, -th, -z.deep, mulc(col, 0.8), sg); } G.nk = 1; if (o.dress && !lod) o.dress(ops, L, k); }); });
      return p.kind !== K_RUBBLE && !p.holes;
    }
    /** A wall's top cut to a gable: from the eaves at y0 (half width `w`) to the ridge at y1, `th` thick, its face at t; `cut(s)` 0..1 of it stands. */
    function gableTop(G, w, y0, y1, t, th, col, lod, ops, cut) { const n = lod > 1 ? 2 : lod ? 6 : 14, H = s => (y0 + (y1 - y0) * (1 - Math.abs(s) / w)) * 1, xs = []; for (let i = 0; i <= n; i++) xs.push(-w + 2 * w * i / n); for (let i = 0; i < n; i++) { const a = xs[i], b = xs[i + 1], m = (a + b) / 2, k = cut ? clamp(cut(m), 0, 1) : 1, ha = lerp(y0 - 0.02, H(a), k), hb = lerp(y0 - 0.02, H(b), k); G.poly([[a, y0 - 0.02, t], [b, y0 - 0.02, t], [b, hb, t], [a, ha, t]], col); G.poly([[b, y0 - 0.02, t - th], [a, y0 - 0.02, t - th], [a, ha, t - th], [b, hb, t - th]], mulc(col, 0.85)); G.quad([a, ha, t], [b, hb, t], [b, hb, t - th], [a, ha, t - th], mulc(col, 1.05)); if (cut) { G.quad([a, y0, t - th], [a, y0, t], [a, ha, t], [a, ha, t - th], mulc(col, 0.8)); G.quad([b, y0, t], [b, y0, t - th], [b, hb, t - th], [b, hb, t], mulc(col, 0.8)); } } }

    // ------------------------------------------------------------------------------------- OOSTERBEEK, 17-26 September 1944
    // HARTENSTEIN, the hotel in its park, headquarters of the 1st Airborne Division (the street and its front to the north at
    // rot 0). The front 17.7 m, 10.1 m to the cornice, 13.3 to the flat top of its roof. ITS GROUND FLOOR IS TWO OF THE WALL GRID'S STOREYS
    // HIGH, as the house has it (the floors over the rooms are at 6 m), and the men fire from the lower half of its windows.
    const HT = { str: 5.3, eave: 10.1, top: 13.3, a: 3.15, b: 14.85, n: 3.15, s: 12.7 };
    const htSide = p => p.e === 0 && p.c !== 'K' ? 'f' : p.e === 2 && p.c !== 'K' ? 'b' : 's';
    /** The openings of one of its outside panels, metres over the ground floor. */
    function htOps(p) {
      if (p.c === 'K') return p.e === 0 ? [{ s: 0, w: 4.5, y0: 0.9, y1: 4.35 }] : p.e === 1 && p.v === 1 ? [{ s: 0, w: 1.7, y0: 0, y1: 4.35 }] : PAIR(1.7, p.e === 1 ? 0.62 : 0.9, 4.35);
      if (p.L === 3) return p.e === 0 ? [{ s: -1.75, w: 1.12, y0: 10.15, y1: 11.25 }, { s: 0, w: 1.2, y0: 10.15, y1: 11.96, top: 'round' }, { s: 1.75, w: 1.12, y0: 10.15, y1: 11.25 }] : p.e === 2 ? PAIR(1.1, 10.15, 11.35) : [];
      if (p.L === 2) return p.e === 2 && p.u === 1 ? PAIR(1.25, 6.05, 8.65) : p.e === 0 && p.u === 1 ? [{ s: -1.75, w: 1.12, y0: 6.75, y1: 8.6 }, { s: 0, w: 1.3, y0: 6.05, y1: 8.6 }, { s: 1.75, w: 1.12, y0: 6.75, y1: 8.6 }] : PAIR(1.25, 6.75, 8.65);
      if (p.u === 1 && p.e === 0) return [{ s: 0, w: 4.08, y0: 0, y1: 4.5 }];
      if (p.u === 1 && p.e === 2) return p.L ? PAIR(1.15, 3.95, 5.15) : [{ s: 0, w: 1.4, y0: 0, y1: 2.5 }];
      return PAIR(1.3, 0.95, p.e === 2 && p.u === 2 ? 2.8 : 4.45);        // (the east end of the garden side has its windows under the verandah)
    }
    // it is plastered all over: nothing of it shows courses but the brick under its holes and the chimneys
    function hartSkin(G, p, lod, M) { const nk = G.nk; G.nk = 0.5; even(G, 0.15, () => hartWall(G, p, lod, M)); G.nk = nk; }
    function hartWall(G, p, lod, M) {
      if (p.L === 3 && (p.e & 1)) { wall(G, p, { col: COL.woodD, ic: mulc(COL.wood, 0.7), t0: -0.08, t1: 0.02, plain: 1, ragged: false }, lod); return; }     // the attic's boards, inside the roof
      const sd = htSide(p), ops = parts(htOps(p), p.L), mid = sd === 'f' && p.u === 1, t = p.c === 'K' ? 0.22 : mid ? 0.52 : sd === 'b' && p.u !== 1 ? 0.46 : 0.34, tr = M.trim, k = p.L * FL, B = (a, b, d, c) => band(G, p, a - k, b - k, t, d, c || tr);
      const whole = panel(G, p, { col: M.wall, ic: M.inner, t0: -0.16, t1: t, ops, plain: 1, ragged: false, bare: M.scar }, lod); if (p.kind === K_RUBBLE) return; if (t > 0.3 && lod < 2) cheeks(G, p, 0.1, t, 0, FL, M.wall);
      const holed = p.holes; if (p.L === 0 && !(holed & 15) && !mid) { plinth(G, p, 0.72, t, 0.09, M.base, ops); if (!lod && whole && p.kind === K_WINDOW) for (const s of [-1.5, 1.5]) { G.quad([s - 0.45, 0.2, t + 0.1], [s + 0.45, 0.2, t + 0.1], [s + 0.45, 0.52, t + 0.1], [s - 0.45, 0.52, t + 0.1], COL.dark); for (const q of [-0.2, 0.2]) G.box(s + q - 0.02, 0.2, t + 0.1, s + q + 0.02, 0.52, t + 0.13, COL.iron, 13); } }
      if (p.L === 1) { if (p.c === 'K') { B(4.9, 5.15, 0.16); B(5.15, 5.95, 0.02); B(5.95, 6.08, 0.1); if (!lod && whole) for (let i = -2; i < 3; i++) G.box(i * 1.2 - 0.46, 5.25 - k, t, i * 1.2 + 0.46, 5.85 - k, t + 0.05, mulc(M.wall, 1.04), 13 | 16 | 32); } else { B(HT.str, HT.str + 0.32, 0.17); if (!lod) B(HT.str - 0.16, HT.str, 0.08); } }
      if (sd === 'f' && !mid && !lod && !holed && p.L < 3) { const e = p.u ? -1 : 1; if (p.L !== 1) G.box(e * 2.95 - 0.24, 0, t, e * 2.95 + 0.24, FL, t + 0.07, tr, 13); else for (const q of [[0, HT.str - 0.16 - k], [HT.str + 0.32 - k, FL]]) G.box(e * 2.95 - 0.24, q[0], t, e * 2.95 + 0.24, q[1], t + 0.07, tr, 13); }
      if (mid) hartMiddle(G, p, lod, M, t, whole);
      if (p.L === 3) { if (sd === 'f') hartEaves(G, p, lod, M, t, -FL); return; }
      if (!whole || lod) return;
      // plasterwork and joinery: frames, sills, a cartouche over each window, shutters on the sides
      for (const q of ops) { const bow = q.of.y0 < 0.01; if (p.c !== 'K') { if (!q.lo && !bow) G.box(q.s - q.w / 2 - 0.2, q.y0 - 0.16, t, q.s + q.w / 2 + 0.2, q.y0, t + 0.16, tr, 1 | 4 | 8 | 16 | 32); for (const e of [-1, 1]) G.box(q.s + e * (q.w / 2 + 0.09) - 0.09, q.y0, t, q.s + e * (q.w / 2 + 0.09) + 0.09, q.y1, t + 0.07, tr, 13); if (!q.hi) { G.box(q.s - q.w / 2 - 0.18, q.y1, t, q.s + q.w / 2 + 0.18, q.y1 + 0.18, t + 0.09, tr, 1 | 4 | 8 | 16 | 32); if (p.L && !(p.u === 1 && p.e === 2)) G.plain(() => { const y = q.y1 + 0.2, a = [[-0.5, 0], [-0.24, 0.1], [0, 0], [0.24, 0.1], [0.5, 0], [0.3, 0.3], [0, 0.42], [-0.3, 0.3]]; for (let i = 0; i < a.length; i++) { const e = a[i], f = a[(i + 1) % a.length]; G.tri([q.s, y + 0.18, t + 0.12], [q.s + e[0], y + e[1], t + 0.03], [q.s + f[0], y + f[1], t + 0.03], mulc(tr, 1.04)); } }); } }
        const id = p.u * 37 + p.v * 11 + p.e * 5 + (q.of.y0 > 5 ? 500 : 0); if (hsh(id, (q.s * 8) | 0, 41, p.r.seed) < (p.r.ruin > 0.2 ? 0.62 : 0.98)) joinery(G, q, t - 0.2, M.frame, { n: p.c === 'K' && p.e === 0 ? 4 : 2, dy: q.of.y1 > 8 ? 0.62 : 0.86, glass: p.r.ruin < 0.2 || hsh(id, (q.s * 8) | 0, 43, p.r.seed) < 0.3 });
        if (p.L < 3 && p.c !== 'K' && sd !== 'f' && !bow && p.u !== 1) shutters(G, q, t + 0.02, M.shut, p.seed + (p.L > 1 ? 7 : 0) * 1); }
      if (p.r.ruin > 0.12) { scars(G, 6, FL - 0.4, t + 0.012, 5 + (p.r.ruin * 8 | 0), p.seed, M.scar, 0.2, ops.length ? 2.3 : 0); }
    }
    /** The middle of the front: the bay before the hall with its three French windows, the balcony on it, the gable over all. */
    function hartMiddle(G, p, lod, M, t, whole) {
      const r = p.r, L = p.L, k = L * FL, tr = M.trim, col = mulc(M.wall, 1.02), bay = [[-3.35, 0.3], [-1.8, 2.0], [1.8, 2.0], [3.35, 0.3]], seg = lod ? 5 : 10;
      if (L < 2) { const q1 = stateOf(r, p.u, p.v, p.e, 1), ok = standsWhole(r, p.u, p.v, p.e, 0) && !!q1.m && q1.kind !== K_RUBBLE;        // (nobody stands behind its upper half: a loophole there does not bring it down)
       
        for (let i = 0; i < 3; i++) on(G, bay[i], bay[i + 1], 0, q => { G.nk = 0.5; if (!ok) { if (!L) broken(G, q, 0, 0, 0.35, i === 1 ? 1.2 : 2.6, col, lod, r, 701 + i, i === 0 ? u => 1 - u * 0.7 : i === 2 ? u => 0.3 + u * 0.7 : null); G.nk = 0.5; return; }
          const w = i === 1 ? 1.7 : 1.3, o = parts([{ s: 0, w, y0: i === 1 ? 0 : 0.02, y1: 4.45, top: 'round' }], L); if (lod > 1) { face(G, -q / 2, q / 2, 0, L ? HT.str + 0.32 - k : FL, null, 0, col); for (const z of o) G.quad([-w / 2, z.y0, 0.04], [w / 2, z.y0, 0.04], [w / 2, z.hi ? FL : z.y1 - 0.2, 0.04], [-w / 2, z.hi ? FL : z.y1 - 0.2, 0.04], COL.dark); G.nk = 0.5; return; }
          const H = L ? HT.str + 0.32 - k : FL; face(G, -q / 2, q / 2, 0, H, o, 0, col, false, seg); face(G, -q / 2 + 0.05, q / 2 - 0.05, 0, H, o, -0.3, M.inner, true, seg); for (const z of o) jambs(G, z, -0.3, 0, mulc(col, 0.82), seg); G.nk = 0.5;
          if (!lod) { for (const e of [-1, 1]) G.box(e * (q / 2 - 0.2) - 0.17, 0, 0, e * (q / 2 - 0.2) + 0.17, H, 0.08, tr, 13); for (const z of o) { if (L) hood(G, z, 0.16, 0, 0.08, tr, seg); else for (const e of [-1, 1]) G.box(e * (w / 2 + 0.08) - 0.08, 0, 0, e * (w / 2 + 0.08) + 0.08, FL, 0.08, tr, 13); if (L && hsh(i, 5, 1, r.seed) < (r.ruin > 0.2 ? 0.7 : 1)) joinery(G, z, -0.14, M.frame, { n: 2, dy: 5 }); } if (L) { G.box(-w / 2, 0, -0.2, w / 2, 0.1, -0.08, M.frame, 63); G.box(-0.16, 1.42, 0, 0.16, 1.98, 0.17, tr, 13 | 32); } if (r.ruin > 0.12) scars(G, q * 0.9, 2.4, 0.012, 5, 733 + i + L * 5, M.scar, 0.3); }
          if (L) { G.box(-q / 2 - 0.06, H - 0.34, 0, q / 2 + 0.06, H, 0.2, tr, 1 | 4 | 8 | 16 | 32); if (!lod) G.box(-q / 2, H - 0.5, 0, q / 2, H - 0.34, 0.09, tr, 1 | 32); } });
        if (ok && L) { const y = HT.str + 0.32 - k, top = [bay[1], bay[2], bay[3], bay[0]].map(q => [q[0], y, q[1]]); G.poly(top, mulc(COL.lead, 0.9)); if (lod < 2) G.poly(top.map(q => [q[0], y - 0.3, q[2]]).reverse(), M.inner); const s = bay.map(q => [q[0] * 0.94, q[1] - 0.14]); for (let i = 0; i < 3; i++) balustrade(G, s[i], s[i + 1], y, 0.95, tr, lod, { gone: r.ruin > 0.2 ? j => hsh(j, i, 711, r.seed) < 0.2 : null }); }
        if (!ok && !L) { heap(G, 0, 0, 1.5, 2.6, 0.9, M.rubble, 715 + r.seed % 97); heap(G, -1.9, 0, 1.0, 1.6, 0.6, M.rubble, 716); }
        return; }
      if (!whole || lod > 1) return;
      if (L === 2) { for (const s of [-2.78, -0.92, 0.92, 2.78]) { G.box(s - 0.17, 0, t, s + 0.17, FL, t + 0.1, tr, 13); if (!lod) { G.box(s - 0.23, 2.62, t, s + 0.23, 2.8, t + 0.16, tr, 63 & ~2); G.box(s - 0.22, 0, t, s + 0.22, 0.24, t + 0.14, tr, 13 | 16); } } if (!lod) { G.plain(() => { const y = 2.66, w = 0.95; for (let i = 0; i < 6; i++) { const q = j => [-w + 2 * w * j / 6, y + 0.32 * (1 - Math.pow(j / 3 - 1, 2))]; const a = q(i), b = q(i + 1); G.quad([a[0], a[1] - 0.12, t + 0.24], [b[0], b[1] - 0.12, t + 0.24], [b[0], b[1] + 0.05, t + 0.24], [a[0], a[1] + 0.05, t + 0.24], tr); G.quad([a[0], a[1] + 0.05, t + 0.24], [b[0], b[1] + 0.05, t + 0.24], [b[0], b[1] + 0.05, t], [a[0], a[1] + 0.05, t], mulc(tr, 1.05)); } }); } }
      if (L === 3) { for (const e of [-1, 1]) { G.box(e > 0 ? 3 : -3.55, 1.1, t - 0.5, e > 0 ? 3.55 : -3, 2.9, t, col, 63 & ~32); if (!lod) { G.box(e * 3.28 - 0.22, 1.1, t, e * 3.28 + 0.22, 2.9, t + 0.1, tr, 13); } } if (!lod) for (const s of [-0.88, 0.88]) G.box(s - 0.11, 1.1, t, s + 0.11, 2.78, t + 0.08, tr, 13); }
    }
    /** Frieze, dentils and cornice, from the first floor's ceiling (y = 0 of the frame) up; `y` moves the lot. */
    function hartEaves(G, p, lod, M, t, y) { const tr = M.trim; y = y + FL; if (lod > 1) { band(G, p, y, y + 1.1, t, 0.35, tr); return; } band(G, p, y, y + 0.12, t, 0.1, tr); band(G, p, y + 0.12, y + 0.55, t, 0.02, mulc(M.wall, 0.96)); band(G, p, y + 0.55, y + 0.72, t, 0.2, tr); band(G, p, y + 0.72, y + 0.86, t, 0.12, mulc(tr, 0.9)); band(G, p, y + 0.86, y + 1.1, t, 0.55, tr); if (!lod) for (let i = 0; i < 12; i++) G.box(-2.88 + i * 0.5, y + 0.6, t + 0.1, -2.64 + i * 0.5, y + 0.86, t + 0.44, tr, 1 | 4 | 8 | 32); }
    function hartAbove(G, p, lod, M) { const nk = G.nk; G.nk = 0.5; hartHead(G, p, lod, M); G.nk = nk; }
    function hartHead(G, p, lod, M) {
      const sd = htSide(p), t = sd === 'f' && p.u === 1 ? 0.52 : sd === 'b' && p.u !== 1 ? 0.46 : 0.34, tr = M.trim; if (p.c === 'K') return;
      if (p.c !== 'H') { G.push(0, FL, 0); hartEaves(G, p, lod, M, t, -FL); G.pop(); return; }
      if (p.e & 1) return; if (p.e === 2) { G.box(-3.1, FL - 0.05, -0.2, 3.1, FL + 0.12, t + 0.25, mulc(COL.zinc, 0.9), 63 & ~2); return; }
      // the gable's head: straight shoulders with a cresting, a bell-shaped pediment over the arched window, an urn on each pier and on the crown
      G.push(0, FL, 0); const col = M.wall, d = 0.42, n = lod > 1 ? 2 : lod ? 3 : 7, half = [[3.45, 0.16], [1.98, 0.16]]; for (let i = 1; i <= n; i++) { const a = i / n * Math.PI / 2.3; half.push([1.98 - 0.5 * Math.sin(a), 0.16 + 0.42 * (1 - Math.cos(a))]); } for (let i = 0; i <= n; i++) { const a = 0.35 + i / n * (Math.PI / 2 - 0.62); half.push([0.02 + 1.43 * Math.cos(a), 0.0 + 1.4 * Math.sin(a)]); } half.push([0.4, 1.42], [0.399, 1.5]); const up = half.map(q => [-q[0], q[1]]).concat(half.slice().reverse());
      const war = p.r.ruin > 0.55, cut = x => war ? 0.9 - 0.8 * hsh((x * 1.6) | 0, 3, 717, p.r.seed) : 1; G.plain(() => { for (let i = 0; i < up.length - 1; i++) { const a = up[i], b = up[i + 1]; if (b[0] - a[0] < 1e-4) continue; const h0 = a[1] * cut(a[0]), h1 = b[1] * cut(a[0]); G.poly([[a[0], -0.02, t], [b[0], -0.02, t], [b[0], h1, t], [a[0], h0, t]], col); G.poly([[b[0], -0.02, t - d], [a[0], -0.02, t - d], [a[0], h0, t - d], [b[0], h1, t - d]], mulc(col, 0.8)); if (!war) { G.quad([a[0], h0, t + 0.12], [b[0], h1, t + 0.12], [b[0], h1, t - d], [a[0], h0, t - d], mulc(tr, 1.05)); if (lod < 2) { G.quad([a[0], h0 - 0.16, t + 0.12], [b[0], h1 - 0.16, t + 0.12], [b[0], h1, t + 0.12], [a[0], h0, t + 0.12], tr); G.quad([b[0], h1 - 0.16, t + 0.12], [a[0], h0 - 0.16, t + 0.12], [a[0], h0 - 0.16, t], [b[0], h1 - 0.16, t], tr); } } } }); if (!lod && !war) scars(G, 3.4, 1.0, t + 0.012, 3, 723, M.scar, 0.1);
      if (!war) { for (const e of [-1, 1]) { G.box(e * 3.28 - 0.26, -0.1, t - 0.42, e * 3.28 + 0.26, 0.3, t + 0.14, tr, 63); urn(G, e * 3.28, 0.3, t - 0.14, 0.95, tr, lod); if (!lod) for (let i = 0; i < 4; i++) { const s = e * (2.86 - i * 0.24), h = 0.2 + (i & 1) * 0.12; G.plain(() => { G.box(s - 0.09, 0.16, t - 0.2, s + 0.09, 0.16 + h, t - 0.06, tr, 31); }); } } urn(G, 0, 1.5, t - 0.14, 1.15, tr, lod); } G.pop();
    }
    function hartParts(r, M) {
      // a hipped roof of slate at 40 degrees round a flat top, 11.7 x 9.5 m of lead
      const sl = COL.slate, E = HT.eave, T = HT.top, x0 = -0.75, x1 = 18.75, z0 = -0.75, z1 = 18.75, ld = mulc(COL.lead, 0.8), P = (x, y, z) => [x, y, z], fz = y => z0 + (y - E) / (T - E) * (HT.n - z0), bz = y => z1 - (y - E) / (T - E) * (z1 - HT.s), A = HT.a, B = HT.b, N = HT.n, S2 = HT.s;
      return [['roof', (G, lod) => {
        const g0 = 11.75, g1 = 13.2, w = x => 18 - x, two = (q, c) => { G.poly(q, c); if (lod < 2) G.poly(q.slice().reverse(), COL.woodD); }, L = 5.7, dz = bz(12.05);
        slopes(G, lod, r, [[P(L, E, z0), P(x0, E, z0), P(A, T, N), P(L, T, N)], [P(x1, E, z0), P(w(L), E, z0), P(w(L), T, N), P(B, T, N)], [P(x0, E, z1), P(6, E, z1), P(6, T, S2), P(A, T, S2)], [P(12, E, z1), P(x1, E, z1), P(B, T, S2), P(12, T, S2)], [P(x0, E, z0), P(x0, E, z1), P(A, T, S2), P(A, T, N)], [P(x1, E, z1), P(x1, E, z0), P(B, T, N), P(B, T, S2)]], sl, { key: 3, rows: 2 });
        slopes(G, lod, r, [[P(A, T, S2), P(B, T, S2), P(B, T, N), P(A, T, N)]], ld, { key: 5, rows: 3, share: 0.9 });
        // the front slope over the gable's roof, the back one over the dormer
        two([P(9, g1, fz(g1)), P(L, g0, fz(g0)), P(L, T, N), P(9, T, N)], mulc(sl, 1.02)); two([P(w(L), g0, fz(g0)), P(9, g1, fz(g1)), P(9, T, N), P(w(L), T, N)], mulc(sl, 0.97)); two([P(6, 12.05, dz), P(12, 12.05, dz), P(12, T, S2), P(6, T, S2)], sl);
        if (lod < 2) { for (const q of [[P(x0, E, z0), P(A, T, N)], [P(x0, E, z1), P(A, T, S2)], [P(x1, E, z0), P(B, T, N)], [P(x1, E, z1), P(B, T, S2)]]) G.bar(q[0], q[1], 0.22, 0.2, ld); for (const q of [[A, N, B, N], [A, S2, B, S2], [A, N, A, S2], [B, N, B, S2]]) G.bar([q[0], T, q[1]], [q[2], T, q[3]], 0.24, 0.22, ld); }
        // the gable's roof runs back into the slope, its cheeks boarded; the back dormer flat
        two([P(w(L), g0, -0.1), P(w(L), g0, fz(g0)), P(9, g1, fz(g1)), P(9, g1, -0.1)].reverse(), sl); two([P(L, g0, fz(g0)), P(L, g0, -0.1), P(9, g1, -0.1), P(9, g1, fz(g1))].reverse(), mulc(sl, 0.95));
        for (const s of [-1, 1]) { const X = 9 + s * 3.3, q = [P(X, E, z0 + 0.5), P(X, g0, -0.1), P(X, g0, fz(g0))]; two(s > 0 ? q : q.slice().reverse(), mulc(COL.zinc, 0.8)); const Y = 9 + s * 3.05, k = [P(Y, E, z1 - 0.5), P(Y, 12.05, 18.2), P(Y, 12.05, dz)]; two(s > 0 ? k.slice().reverse() : k, mulc(COL.zinc, 0.75)); }
        G.quad([5.9, 12.1, 18.6], [12.1, 12.1, 18.6], [12.1, 12.1, dz - 0.1], [5.9, 12.1, dz - 0.1], mulc(COL.zinc, 0.85)); if (lod < 2) G.quad([5.9, 12.0, dz], [12.1, 12.0, dz], [12.1, 12.0, 18.2], [5.9, 12.0, 18.2], COL.woodD);
        // the gutter behind the cornice
        for (const q of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [12.4, z0]], [[5.6, z0], [x0, z0]], [[x0, z0], [x0, z1]]]) on(G, q[0], q[1], E, L => G.box(-L / 2, -0.02, -0.5, L / 2, 0.02, 0.16, mulc(COL.lead, 0.8), 1 | 16));
        for (const q of [[x0 + 0.6, 5.2, -1], [x0 + 0.6, 9.6, -1], [x1 - 0.6, 4.6, 1], [x1 - 0.6, 9.2, 1], [x1 - 0.6, 14.2, 1]]) dormer(G, lod, q[0], q[1], q[2] * Math.PI / 2, E + 0.35, 1.9, 1.25, 1.9, M.wall, mulc(COL.zinc, 0.85));
        // its chimneys: a broad one behind the gable's east shoulder, a tall one on the west wall to the rear, one over the garden rooms
        const st = (x, z, w2, d, y0, y1) => { const c = mulc(COL.brick, 1.02); G.box(x - w2 / 2, y0, z - d / 2, x + w2 / 2, y1, z + d / 2, c, 15 | 16); if (lod < 2) { G.box(x - w2 / 2 - 0.1, y1 - 0.45, z - d / 2 - 0.1, x + w2 / 2 + 0.1, y1 - 0.22, z + d / 2 + 0.1, mulc(c, 1.12), 63); for (let i = 0, n = Math.max(1, Math.round(w2 / 0.55)); i < n; i++) G.frustum(x + (i - (n - 1) / 2) * 0.5, z, y1, y1 + 0.42, 0.14, 0.11, 6, COL.tile, 0); } };
        st(12.9, 2.9, 1.9, 0.75, 11, 14.4); st(1.0, 13.2, 0.85, 0.85, 10.3, r.ruin > 0.25 ? 13.1 : 15.0); st(13.4, 12.9, 1.3, 0.75, 11, 14.5); if (r.ruin > 0.25 && lod < 2) heap(G, 1.9, 11.0, 13.4, 0.8, 0.3, COL.brick, 741);
      }], ['grounds', (G, lod) => {
        // the terrace before the front: its balustrade, a kerb
        const tr = M.trim, kb = mulc(COL.concD, 0.62); for (const q of [[[17.4, -2.05], [12.75, -2.05]], [[5.25, -2.05], [0.2, -2.05]]]) { balustrade(G, q[0], q[1], 0.1, 0.92, tr, lod, { gone: r.ruin > 0.2 ? j => hsh(j, q[0][0] | 0, 721, r.seed) < 0.25 : null }); if (lod < 2) on(G, q[0], q[1], 0, L => G.box(-L / 2 - 0.2, -0.1, -0.3, L / 2 + 0.2, 0.11, 0.3, kb, 31)); }
        balustrade(G, [0.2, -2.05], [0.2, -0.45], 0.1, 0.92, tr, lod); if (lod < 2) { G.box(5.4, -0.1, -2.7, 12.6, 0.06, -0.3, kb, 31); G.box(6.6, -0.1, -3.3, 11.4, 0.03, -2.7, kb, 31); }
        // the garden side, as the army photographed it on 22 September: a tin canopy over the door and its iron balcony, the timber verandah along to the east corner
        const w = mulc(COL.renderW, 0.86), tin = mulc(COL.zinc, 0.7), zW = 18.44, ir = COL.iron, roof = (x0, x1, y0, y1, z1) => { G.plain(() => { G.quad([x0, y1, z1], [x1, y1, z1], [x1, y0, zW], [x0, y0, zW], tin); G.quad([x0, y0 - 0.06, zW], [x1, y0 - 0.06, zW], [x1, y1 - 0.06, z1], [x0, y1 - 0.06, z1], w); }); if (lod > 1) return; G.box(x0, y1 - 0.24, z1 - 0.05, x1, y1 + 0.02, z1 + 0.03, w, 63); if (!lod) G.plain(() => { for (let x = x0 + 0.3; x < x1; x += 0.62) G.bar([x, y0 + 0.03, zW], [x, y1 + 0.03, z1], 0.05, 0.06, tin); }); };
        roof(5.5, 12.25, 3.78, 3.3, 20.7); roof(12.25, 18.75, 3.5, 2.8, 21.0); if (lod < 2) { G.box(12.3, -0.1, zW - 0.1, 18.7, 0.07, 20.95, kb, 31); G.box(5.9, -0.1, zW - 0.1, 12.2, 0.09, 20.4, kb, 31); G.box(5.4, -0.1, 20.4, 12.3, 0.045, 21.0, kb, 31); }
        if (lod < 2) G.plain(() => { const zV = 20.78, P = [12.4, 14.45, 16.5, 18.55]; for (const x of P) { G.box(x - 0.07, 0, zV - 0.07, x + 0.07, 2.72, zV + 0.07, w, 15); if (!lod) for (const s of [-1, 1]) if (x + s * 0.5 > 12.3 && x + s * 0.5 < 18.7) G.bar([x, 2.15, zV], [x + s * 0.48, 2.62, zV], 0.07, 0.07, w); }
          for (const x of [5.75, 12.0]) G.box(x - 0.08, 0, 20.42, x + 0.08, 3.3, 20.58, w, 15); const rail = (a, b) => on(G, a, b, 0, L => { G.box(-L / 2, 0.84, -0.06, L / 2, 0.93, 0.06, w, 63); G.box(-L / 2, 0.1, -0.05, L / 2, 0.2, 0.05, w, 63); if (lod) { G.sheet([[-L / 2, 0.2, 0], [L / 2, 0.2, 0], [L / 2, 0.84, 0], [-L / 2, 0.84, 0]], mulc(w, 0.7)); return; } const n = Math.round(L / 0.19); for (let i = 0; i < n; i++) { if (r.ruin > 0.2 && hsh(i, (a[0] * 3) | 0, 743, r.seed) < 0.12) continue; const s = -L / 2 + (i + 0.5) * L / n; G.sheet([[s - 0.07, 0.2, 0], [s + 0.07, 0.2, 0], [s + 0.045, 0.5, 0], [s + 0.07, 0.84, 0], [s - 0.07, 0.84, 0], [s - 0.045, 0.5, 0]], mulc(w, 0.92)); } }); rail([12.4, zV], [18.55, zV]); rail([18.55, zV], [18.55, zW]);
          // the balcony: a stone slab on brackets, scrolls of wrought iron
          G.box(5.9, 5.72, zW, 12.1, 5.95, 19.8, w, 63 & ~2); if (!lod) for (const x of [6.3, 9, 11.7]) G.box(x - 0.12, 5.3, zW, x + 0.12, 5.72, 19.2, w, 63 & ~2); const ironRail = (a, b) => on(G, a, b, 5.95, L => { G.bar([-L / 2, 0.98, 0], [L / 2, 0.98, 0], 0.07, 0.05, ir); G.bar([-L / 2, 0.1, 0], [L / 2, 0.1, 0], 0.05, 0.04, ir); const n = Math.max(1, Math.round(L / 0.44)); if (lod) { G.sheet([[-L / 2, 0.1, 0], [L / 2, 0.1, 0], [L / 2, 0.98, 0], [-L / 2, 0.98, 0]], mulc(COL.zinc, 0.55)); return; } for (let i = 0; i <= n; i++) G.box(-L / 2 + i * L / n - 0.012, 0.1, -0.012, -L / 2 + i * L / n + 0.012, 0.98, 0.012, ir, 15); for (let i = 0; i < n; i++) for (const y of [0.33, 0.75]) { const c = -L / 2 + (i + 0.5) * L / n; for (let k = 0; k < 7; k++) { const q = j => { const f = j / 7 * TAU * 0.86 + (y > 0.5 ? 0.4 : 3.5), e = 0.19 - j * 0.008; return [c + Math.cos(f) * e, y + Math.sin(f) * e]; }, A = q(k), B = q(k + 1); G.sheet([[A[0], A[1] - 0.014, 0], [B[0], B[1] - 0.014, 0], [B[0], B[1] + 0.014, 0], [A[0], A[1] + 0.014, 0]], ir); } } });
          ironRail([5.95, 19.72], [12.05, 19.72]); ironRail([12.05, 19.72], [12.05, zW]); ironRail([5.95, zW], [5.95, 19.72]); });
      }]];
    }
    L122.define('oosterbeek_hartenstein', {
      name: 'Hartenstein', city: 'oosterbeek', w: 4, d: 3, h: 13.3, ruin: 0.3, fig: { front: 17.7, built: '1865, the front of 1905', src: 'photographs of the house (22 September 1944; RCE 1966 and 1999; reference only), the 1:25,000 sheet of 1940 and today\'s ground plan: .claude/wip122/landmarks2/NOTES.md' },
      plan: ['AHBK', 'AHBK', 'CHD.'], rooms: { A: 'F3', B: 'F3', C: 'F3', D: 'F3', H: 'F4', K: 'H2' }, mat: 'thickbrick', inner: 'brick', floor: 'wood', roofMat: 'tile', stairMat: 'wood',
      tall: (u, v) => u === 1 && v < 2 ? 13.3 : 0, stairs: [[1, 1, 2]],
      doors: [[1, 0, 0, 'arch'], [1, 2, 2, 'door'], [3, 1, 1, 'door'], [0, 0, 1, 'door'], [1, 0, 1, 'door'], [0, 1, 2, 'door'], [2, 1, 2, 'door'], [0, 2, 1, 'door'], [1, 2, 1, 'door'], [2, 1, 1, 'arch'], [0, 0, 1, 'door', 2], [1, 0, 1, 'door', 2], [0, 1, 2, 'door', 2], [2, 1, 2, 'door', 2], [0, 2, 1, 'door', 2], [1, 2, 1, 'door', 2]],
      win: (u, v, e, L) => L === 3 ? (e & 1 ? K_SOLID : K_WINDOW) : L === 1 && !(u === 1 && e === 2) ? K_SOLID : K_WINDOW, war: { roof: 0.55, floor: 0.4, wall: 0.2, hole: 0.75 },
      // the rooms of the ground floor run up through the grid's second storey: only the stairs' landing lies in it
      after: (S, r, A) => { for (const q of [[0, 0], [0, 1], [2, 0], [2, 1], [0, 2], [2, 2], [1, 0]]) A.floor(q[0], q[1], 1, false); for (let v = 0; v < 3; v++) for (const e of [1, 3]) A.wall(1, v, e, 3, K_SOLID, 'plank'); },
      pal: { wall: hex(0x99948a), base: hex(0x5a5852), trim: hex(0x9e9a8d), inner: hex(0xa49f90), scar: hex(0x6a4334), floor: mulc(COL.wood, 0.8), ground: mulc(COL.wood, 0.55), rubble: mixc(COL.brick, COL.dust, 0.5), joist: COL.woodD, frame: mulc(COL.renderW, 0.8), stair: COL.wood, shut: hex(0x222a22) },
      skin: hartSkin, above: hartAbove, parts: hartParts, lodAt: [0, 12, 44], inside: (G, p, lod, M) => wall(G, p, { col: M.inner, ic: M.inner, t0: -0.14, t1: 0.14, plain: 1 }, lod),
      roofCell: (G, q, lod, M) => { if (q.c === 'H') return; const y = q.c === 'K' ? 5.5 : q.y, k = q.c === 'K' ? mulc(COL.lead, 0.8) : COL.woodD; G.quad([q.X, y, q.Z + CELL], [q.X + CELL, y, q.Z + CELL], [q.X + CELL, y, q.Z], [q.X, y, q.Z], k); if (lod < 2) G.quad([q.X, y - 0.2, q.Z], [q.X + CELL, y - 0.2, q.Z], [q.X + CELL, y - 0.2, q.Z + CELL], [q.X, y - 0.2, q.Z + CELL], mulc(M.inner, 1.05)); },
    });

    // THE OLD CHURCH on the Benedendorpsweg, as it stood before the war went through it: the tuff tower to the west, the nave (the
    // tuff bare on its north side, plastered on the south), the great transept of the 19th century (27 m across; not rebuilt after
    // 1944) and the choir of three sides of an octagon. Its windows begin 3.8 m up: on the ground only the doors and the shell holes
    // look out. The spire stands (it does on 20 September); past `ruin` 0.6, or with `spire: false`, it has come down.
    const OC = { t: 1.1, th: 0.8, eave: 9.7, ridge: 14.7, twr: 15.2, tip: 29, cx: 32.8, tan: Math.tan(Math.PI / 8) };
    const ocSpire = r => r.opts.spire !== undefined ? !!r.opts.spire : r.ruin < 0.6;
    const LANCET = (s, y0, y1, w) => ({ s, w: w || 1.65, y0: y0 || 3.8, y1: y1 || 8.6, top: 'point' });
    function ocOps(p) {
      const u = p.u, v = p.v, e = p.e;
      if (p.c === 'T') return e === 1 ? [] : [-1.35, 1.35].map(s => ({ s, w: 0.95, y0: 10, y1: 14.3, top: 'point' }));
      if (u < 4) return e === 2 ? (u === 1 ? [{ s: 1.6, w: 1.4, y0: 4.6, y1: 6.3, top: 'seg' }] : u === 2 ? [{ s: -1.6, w: 0.74, y0: 4.6, y1: 6.2, top: 'round' }, LANCET(1.4)] : [LANCET(0.3)]) : u === 2 ? [{ s: 0, w: 4.2, y0: 0, y1: 4.7, top: 'round' }] : [-1.5, 1.5].map(s => ({ s, w: 0.85, y0: 4.5, y1: 6.0, top: 'round' }));
      if (e === 1) return [LANCET(0)]; if (e === 3) return v === 0 || v === 4 ? [LANCET(0)] : [];
      return e === 2 ? [{ s: 0, w: 1.5, y0: 0, y1: 2.85 }, LANCET(0, 4.6, 8.95, 1.35)] : [LANCET(0, 4.6, 8.95, 1.35)];
    }
    const ocCol = (p, M) => p.c === 'T' || (p.u < 4 && p.e === 0) ? M.tuff : M.wall;
    function ocGlass(G, ops, t, p, M) { for (const q of ops) { if (q.hole || !q.of || q.of.y0 < 1) continue; const id = p.u * 31 + p.v * 13 + p.e * 7 + 900, g = hsh(id, (q.s * 4) | 0, 51, p.r.seed); if (g < (p.r.ruin > 0.2 ? 0.6 : 1)) joinery(G, q, t, mulc(COL.iron, 1.6), { n: q.w > 1.2 ? 4 : 2, dy: 0.62, m: 0.03, glass: p.r.ruin < 0.2 || g < 0.14 }); } }
    const ocSkin = (G, p, lod, M) => even(G, p.u === 5 ? -9 : p.u === 4 && !(p.e & 1) ? -0.2 : 0.8, () => ocWall(G, p, lod, M)), ocAbove = (G, p, lod, M) => even(G, p.u === 5 ? -9 : p.u === 4 && !(p.e & 1) ? -0.2 : 0.8, () => ocHead(G, p, lod, M));
    function ocWall(G, p, lod, M) {
      const T = p.c === 'T', k = p.L * FL, col = ocCol(p, M), plain = col !== M.tuff ? 1 : 0;
      if (p.u === 5) {     // the choir: its walls turn the corners of an octagon, half in this panel and half in the next
        const c = 4.1 * OC.tan, w = parts([LANCET(0, 3.7, 8.4, 1.5)], p.L), S = p.e === 1 ? [[[-c, 0.9], [c, 0.9], w]] : p.e === 2 ? [[[-1.9, 1.1], [1.5, 1.1], w], [[1.5, 1.1], [3.9, -1.3], w]] : [[[-3.9, -1.3], [-1.5, 1.1], w], [[-1.5, 1.1], [1.9, 1.1], w]];
        bent(G, p, S, OC.th, { col, ic: M.inner, plain, dress: ops => { for (const q of ops) if (!q.hole && !q.hi) hood(G, q, 0.14, 0, 0.05, M.trim, 9, false); ocGlass(G, ops, -0.35, p, M); } }, lod); if (p.L === 0 && lod < 2 && p.kind !== K_RUBBLE) for (const q of S) on(G, q[0], q[1], 0, L => G.box(-L / 2 - 0.04, 0, 0, L / 2 + 0.04, 0.9, 0.12, M.base, 1 | 16)); return;
      }
      const front = p.u === 4 && !(p.e & 1), t = T ? 0.42 : front ? 0.1 : OC.t, ce = T ? 0.42 : front ? OC.t : p.u === 4 ? 0.1 : OC.t, ops = parts(ocOps(p), p.L);
      const whole = panel(G, p, { col, ic: M.inner, t0: T ? -0.5 : t - OC.th, t1: t, ce, ops, plain, plainIn: 1, ragged: false, bare: plain ? mulc(M.tuff, 0.95) : null }, lod); if (p.kind === K_RUBBLE) return; const holed = p.holes, bnd = (a, b, d, c) => { const x0 = -3 - (p.cm ? ce + d : 0), x1 = 3 + (p.cp ? ce + d : 0); G.box(x0, a - k, t, x1, b - k, t + d, c, 1 | 4 | 8 | 16 | 32); };
      if (p.L === 0 && !(holed & 15)) { const door = ops.filter(o => o.y0 < 0.1)[0], x0 = -3 - (p.cm ? ce + 0.12 : 0), x1 = 3 + (p.cp ? ce + 0.12 : 0), h = T ? 1.0 : 0.8; for (const q of door ? [[x0, door.s - door.w / 2 - 0.3], [door.s + door.w / 2 + 0.3, x1]] : [[x0, x1]]) if (q[1] > q[0]) G.box(q[0], 0, t, q[1], h, t + 0.12, M.base, 1 | 4 | 8 | 16); }
      if (T) { if (p.L === 2) bnd(6.4, 6.62, 0.1, mulc(M.tuff, 1.1)); if (p.L === 3) { bnd(9.3, 9.52, 0.12, mulc(M.tuff, 1.1)); if (lod < 2) ocPanels(G, p, t, 0.65, FL, M); } if (p.L === 2 && !lod && whole) { G.quad([-0.18, 0.45, t + 0.01], [0.18, 0.45, t + 0.01], [0.18, 1.25, t + 0.01], [-0.18, 1.25, t + 0.01], COL.dark); } if (!lod && p.L === 1 && whole && p.e !== 1) for (const s of [-1.9, 0.9]) G.quad([s - 0.08, 1.2 + s * 0.2, t + 0.01], [s + 0.08, 1.2 + s * 0.2, t + 0.01], [s + 0.08, 1.4 + s * 0.2, t + 0.01], [s - 0.08, 1.4 + s * 0.2, t + 0.01], COL.dark); if (!lod && whole && p.L === 3) for (const q of ops) louvres(G, q, t - 0.12, M); }
      if (p.e === 0 && p.u === 2 && p.L < 2 && lod < 2 && !holed) romanDoor(G, p, lod, M, t);
      if (!whole || lod) return; if (!T) { for (const q of ops) { if (q.of.y0 < 1) continue; if (!q.lo) G.box(q.s - q.w / 2 - 0.12, q.y0 - 0.14, t, q.s + q.w / 2 + 0.12, q.y0, t + 0.14, M.trim, 1 | 4 | 8 | 16 | 32); if (!q.hi && plain) hood(G, q, 0.14, t, 0.05, M.trim, 9, false); } ocGlass(G, ops, t - 0.35, p, M); }
      if (front) { for (const e of [-1, 1]) G.plain(() => G.box(e * (3 + ce - 0.42) - 0.42, 0, t, e * (3 + ce - 0.42) + 0.42, FL, t + 0.26, M.wall, 13)); if (p.e === 2 && p.L === 0) { G.box(-1.15, 2.85, t, 1.15, 3.0, t + 0.24, M.trim, 63 & ~2); for (const e of [-1, 1]) G.box(e * 0.85 - 0.1, 0, t, e * 0.85 + 0.1, 2.85, t + 0.12, M.trim, 13); leaves(G, 1.5, 2.7, t - 0.5, p, M); G.box(-1.3, -0.1, t, 1.3, 0.12, t + 0.9, COL.concD, 31); } }
      if (p.r.ruin > 0.12) scars(G, 6, FL - 0.3, t + 0.012, 4 + (p.r.ruin * 7 | 0), p.seed, plain ? M.scar : mulc(M.tuff, 0.6), 0.15, ops.length > 1 ? 2.35 : 0);
    }
    /** The tower's top storey: strips of masonry at its corners and between the bell openings, a band over them. */
    function ocPanels(G, p, t, y0, y1, M) { const c = mulc(M.tuff, 1.04), e0 = p.cm ? 0.42 : 0, e1 = p.cp ? 0.42 : 0; for (const q of [[-3 - e0, -2.45], [-0.38, 0.38], [2.45, 3 + e1]]) G.box(q[0], y0, t, q[1], y1, t + 0.11, c, 1 | 4 | 8 | 16 | 32); }
    /** Sloping boards in a bell opening, some shot away. */
    function louvres(G, q, t, M) { G.plain(() => { const y1 = q.y1 - (q.hi ? 0 : q.w * 0.75); for (let y = q.y0 + 0.1, i = 0; y < y1; y += 0.36, i++) if (hsh(i, (q.s * 3) | 0, 757, 3) > 0.3) G.obox([q.s, y + 0.1, t], [q.w / 2, 0.025, 0.19], 0, mulc(COL.wood, 0.75), 0.65); }); }
    /** Two plank leaves standing open inwards. */
    function leaves(G, w, h, t, p, M) { for (const e of [-1, 1]) { const a = 1.15 + hsh(p.seed, e + 2, 5, 1) * 0.4, X = e * w / 2, x = X - e * Math.cos(a) * w / 2; G.sheet([[X, 0.05, t], [x, 0.05, t - Math.sin(a) * w / 2], [x, h, t - Math.sin(a) * w / 2], [X, h, t]], mulc(COL.wood, 0.55)); } }
    /** THE NORTH DOORWAY, Romanesque: round orders stepping back on jambs of tuff, the imposts, a gable over a plank door. */
    function romanDoor(G, p, lod, M, t) {
      const R = [2.1, 1.72, 1.36, 1.02], sp = 2.6, k = p.L * FL, c = mulc(M.tuff, 1.12), n = lod ? 6 : 14, D = [t, t - 0.2, t - 0.4, t - 0.62], W = 0.72, H = 2.5;
      for (let i = 0; i < 3; i++) { const r0 = R[i], r1 = R[i + 1], z = D[i + 1], za = D[i], f = mulc(c, 0.98 - i * 0.05);
        if (!p.L) { for (const e of [-1, 1]) { const a = e < 0 ? -r0 : r1, b = e < 0 ? -r1 : r0; G.quad([a, 0, z], [b, 0, z], [b, sp, z], [a, sp, z], f); const x = e * r0; if (e < 0) G.quad([x, 0, za], [x, 0, z], [x, sp, z], [x, sp, za], mulc(f, 0.85)); else G.quad([x, 0, z], [x, 0, za], [x, sp, za], [x, sp, z], mulc(f, 0.85)); if (!lod) G.box(Math.min(a, b) - 0.04, sp - 0.2, z, Math.max(a, b) + 0.04, sp + 0.02, z + 0.16, mulc(c, 1.08), 63 & ~2); } }
        // the ring of the arch, in the storey it belongs to
        for (let j = 0; j < n; j++) { const a = j / n * Math.PI, b = (j + 1) / n * Math.PI, m = sp + Math.sin((a + b) / 2) * (r0 + r1) / 2; if ((m > FL) !== !!p.L) continue; const q = (g, r, zz) => [Math.cos(g) * r, sp + Math.sin(g) * r - k, zz]; G.quad(q(a, r1, z), q(a, r0, z), q(b, r0, z), q(b, r1, z), f); G.quad(q(a, r0, z), q(a, r0, za), q(b, r0, za), q(b, r0, z), mulc(f, 0.8)); } }
      const z = D[3]; if (p.L) { for (let j = 0; j < n; j++) { const a = j / n * Math.PI, b = (j + 1) / n * Math.PI, y = g => Math.max(FL, sp + Math.sin(g) * R[3]) - k; G.quad([Math.cos(b) * R[3], 0, z - 0.02], [Math.cos(a) * R[3], 0, z - 0.02], [Math.cos(a) * R[3], y(a), z - 0.02], [Math.cos(b) * R[3], y(b), z - 0.02], mulc(c, 0.9)); } return; }
      // the wall the door hangs in, its lintel and the low gable over it
      G.quad([-R[3], 0, z - 0.02], [-W, 0, z - 0.02], [-W, FL, z - 0.02], [-R[3], FL, z - 0.02], mulc(c, 0.92)); G.quad([W, 0, z - 0.02], [R[3], 0, z - 0.02], [R[3], FL, z - 0.02], [W, FL, z - 0.02], mulc(c, 0.92)); G.quad([-W, H, z - 0.02], [W, H, z - 0.02], [W, FL, z - 0.02], [-W, FL, z - 0.02], M.wall); for (const e of [-1, 1]) G.quad([e * W, 0, z - 0.02], [e * W, 0, 0.1], [e * W, H, 0.1], [e * W, H, z - 0.02], mulc(c, 0.75)), G.quad([e * W, 0, 0.1], [e * W, 0, z - 0.02], [e * W, H, z - 0.02], [e * W, H, 0.1], mulc(c, 0.75)); G.box(-W - 0.1, H, z - 0.04, W + 0.1, H + 0.12, z + 0.05, COL.wood, 63 & ~2); if (!lod) leaves(G, W * 2, H - 0.05, 0.25, p, M);
    }
    function ocHead(G, p, lod, M) {
      const r = p.r; G.push(0, FL, 0); const col = ocCol(p, M);
      if (p.c === 'T') { const t = 0.42, up = ocSpire(r), ops = parts(ocOps(p), 4), a = -3 - (p.cm ? 0.42 : 0), b = 3 + (p.cp ? 0.42 : 0), H = OC.twr - 12; if (lod > 1) { G.quad([a, 0, t], [b, 0, t], [b, H, t], [a, H, t], col); for (const q of ops) G.quad([q.s - q.w / 2, 0, t + 0.04], [q.s + q.w / 2, 0, t + 0.04], [q.s + q.w / 2, q.y1 - 0.3, t + 0.04], [q.s - q.w / 2, q.y1 - 0.3, t + 0.04], COL.dark); } else { face(G, a, b, 0, H, ops, t, col, false, lod ? 5 : 9); face(G, -3, 3, 0, H, ops, -0.5, M.inner, true, lod ? 5 : 9); for (const q of ops) { jambs(G, q, -0.5, t, mulc(col, 0.8), 9); if (!lod) louvres(G, q, t - 0.12, M); } ocPanels(G, p, t, 0, 2.7, M); G.box(a - 0.1, 2.7, t, b + 0.1, H, t + 0.11, mulc(M.tuff, 1.04), 1 | 4 | 8 | 32); } if (!up) broken(G, 6, H, t, 0.9, 1.6, col, lod, r, 760 + p.e); G.pop(); return; }
      if (p.u === 5) { const c = 4.1 * OC.tan, S = p.e === 1 ? [[[-c, 0.9], [c, 0.9]]] : p.e === 2 ? [[[-1.9, 1.1], [1.5, 1.1]], [[1.5, 1.1], [3.9, -1.3]]] : [[[-3.9, -1.3], [-1.5, 1.1]], [[-1.5, 1.1], [1.9, 1.1]]]; for (const q of S) on(G, q[0], q[1], 0, L => { G.nk = 0.5; G.box(-L / 2, 0, -OC.th, L / 2, 0.7, 0, col, 3); G.nk = 1; if (lod < 2) G.box(-L / 2 - 0.1, 0.42, 0, L / 2 + 0.1, 0.7, 0.24, M.trim, 1 | 16 | 32); }); G.pop(); return; }
      if (p.u < 4 || (p.e & 1)) { const ce = p.u === 4 ? 0.1 : OC.t, a = -3 - (p.cm ? ce : 0), b = 3 + (p.cp ? ce : 0); G.nk = col === M.tuff ? 1 : 0.5; G.box(a, 0, OC.t - OC.th, b, 0.7, OC.t, col, 3); G.nk = 1; if (lod < 2) G.box(a, 0.46, OC.t, b, 0.7, OC.t + 0.2, M.trim, 1 | 16 | 32); G.pop(); return; }
      // the transept's fronts: a gable between two piers, its coping raised over the roof, a stepped blind arch under it
      const w = 4.1, y1 = OC.ridge + 0.55 - 9, t = 0.1, war = r.ruin > 0.55; G.nk = 0.5; gableTop(G, w, 0.55, y1, t, 0.6, col, lod, null, war ? s => 0.25 + 0.75 * hsh((s * 0.8 + 9) | 0, p.e, 761, r.seed) : null); G.box(-w, 0, t - 0.6, w, 0.56, t, col, 3); G.nk = 1;
      if (lod < 2) { for (const e of [-1, 1]) { G.box(e * (w - 0.35) - 0.5, 0, t - 0.6, e * (w - 0.35) + 0.5, 1.5, t + 0.26, col, 15); G.box(e * (w - 0.35) - 0.6, 1.5, t - 0.7, e * (w - 0.35) + 0.6, 1.68, t + 0.36, M.trim, 63); G.frustum(e * (w - 0.35), t - 0.17, 1.68, 2.15, 0.72, 0.1, 4, M.trim, Math.PI / 4); if (!war) G.bar([e * (w - 0.1), 0.72, t - 0.28], [0, y1 + 0.06, t - 0.28], 0.78, 0.16, M.trim); }
        if (!war && !lod) { for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const s = e * (3.1 - i * 0.52), y = 0.75 + (3.1 - Math.abs(s)) * (y1 - 0.55) / w * 1.0; G.box(s - 0.27, y - 0.02, t, s + 0.27, y + 0.16, t + 0.09, M.trim, 1 | 4 | 8 | 16 | 32); G.box(s - e * 0.27 - 0.05, y, t, s - e * 0.27 + 0.05, y + 0.72, t + 0.09, M.trim, 13); } G.box(-0.1, y1, t - 0.4, 0.1, y1 + 0.5, t - 0.16, M.trim, 63); } }
      G.pop();
    }
    function ocParts(r, M) {
      const E = OC.eave - 0.12, R = OC.ridge, cx = OC.cx, a = 4.6, h = a * OC.tan, P = (x, y, z) => [x, y, z], tl = COL.tile, X = 27;
      return [['roof', (G, lod) => {
        // pantiles at 48 degrees: nave, the two arms and the choir meet at one height over the crossing
        const F = [[P(5.7, E, 15 + a), P(X - a, E, 15 + a), P(X, R, 15), P(5.7, R, 15)], [P(X - a, E, 15 - a), P(5.7, E, 15 - a), P(5.7, R, 15), P(X, R, 15)], [P(X - a, E, 15 + a), P(X - a, E, 29.6), P(X, R, 29.6), P(X, R, 15)], [P(X + a, E, 29.6), P(X + a, E, 15 + a), P(X, R, 15), P(X, R, 29.6)], [P(X - a, E, 0.4), P(X - a, E, 15 - a), P(X, R, 15), P(X, R, 0.4)], [P(X + a, E, 15 - a), P(X + a, E, 0.4), P(X, R, 0.4), P(X, R, 15)],
          [P(X + a, E, 15 + a), P(cx + h, E, 15 + a), P(cx, R, 15), P(X, R, 15)], [P(cx + h, E, 15 - a), P(X + a, E, 15 - a), P(X, R, 15), P(cx, R, 15)], [P(cx + h, E, 15 + a), P(cx + a, E, 15 + h), P(cx, R, 15)], [P(cx + a, E, 15 + h), P(cx + a, E, 15 - h), P(cx, R, 15)], [P(cx + a, E, 15 - h), P(cx + h, E, 15 - a), P(cx, R, 15)]];
        slopes(G, lod, r, F, tl, { key: 7, rows: 3, bay: 2.6, share: 1.0 }); const rd = mulc(COL.tile, 1.15), rb = (x0, z0, x1, z1) => G.bar([x0, R + 0.05, z0], [x1, R + 0.05, z1], 0.34, 0.24, rd); rb(5.7, 15, cx, 15); rb(X, 0.4, X, 29.6); if (lod < 2) for (const q of [[cx + h, 15 + a], [cx + a, 15 + h], [cx + a, 15 - h], [cx + h, 15 - a]]) G.bar([q[0], E + 0.05, q[1]], [cx, R + 0.05, 15], 0.26, 0.2, rd);
        // the tie beams and what is left of the ceiling under the holes
        if (!lod && r.ruin > 0.12) { for (let x = 8; x < 23; x += 2.9) G.bar([x, 9.62, 11.2], [x, 9.62, 18.8], 0.24, 0.28, COL.woodD); for (const z of [2.4, 5.6, 8.8, 21.2, 24.4, 27.6]) G.bar([23.2, 9.62, z], [30.8, 9.62, z], 0.24, 0.28, COL.woodD); }
      }], ['west', (G, lod) => {
        // the nave's west end either side of the tower, and its gable behind it; the stair turret in the south angle; the lean-to along the south wall
        for (const q of [[10.9, 11.62], [18.38, 19.1]]) { G.nk = q[0] < 12 ? 1 : 0.5; on(G, [5.95, q[0]], [5.95, q[1]], 0, L => G.quad([-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, OC.eave, 0], [-L / 2, OC.eave, 0], q[0] < 12 ? M.tuff : M.wall)); G.nk = 1; } on(G, [5.95, 10.9], [5.95, 19.1], 0, L => { G.nk = 0.5; gableTop(G, L / 2, OC.eave, OC.ridge + 0.1, 0, 0.5, M.wall, Math.max(1, lod)); G.nk = 1; });
        const x0 = 3.5, x1 = 5.98, z0 = 18.42, z1 = 20.5; G.box(x0, 0, z0, x1, 4.4, z1, M.tuff, 13); G.nk = 0.5; G.box(x0 + 0.05, 4.4, z0, x1, 5.7, z1 - 0.05, M.wall, 13); G.nk = 1; if (lod < 2) { G.box(x0 - 0.06, 0, z0, x1 + 0.06, 0.8, z1 + 0.08, M.base, 13 | 16); G.box(x0 - 0.05, 4.32, z0, x1 + 0.02, 4.46, z1 + 0.05, mulc(M.tuff, 1.1), 13 | 16); G.quad([4.6, 4.7, z1 - 0.04], [4.85, 4.7, z1 - 0.04], [4.85, 5.3, z1 - 0.04], [4.6, 5.3, z1 - 0.04], COL.dark); }
        G.quad([x0 - 0.2, 5.65, z1 + 0.2], [x1 + 0.05, 5.65, z1 + 0.2], [x1 + 0.05, 7.1, z0], [x0 - 0.2, 7.1, z0], COL.slate); G.tri([x0, 5.7, z0], [x0, 5.7, z1], [x0, 7.05, z0], M.wall);
        const s0 = 7.2, s1 = 18.2, zz = 19.12, sk = i => r.ruin > 0.25 && hsh(i * 7 + 2, r.seed & 63, 763, 5) < 0.3; for (let i = 0; i < 4; i++) { const a0 = lerp(s0, s1, i / 4), b0 = lerp(s0, s1, (i + 1) / 4); if (sk(i)) { if (!lod) G.obox([(a0 + b0) / 2, 0.35, zz + 0.9], [1.3, 0.03, 0.6], 0.2, mulc(COL.wood, 0.6), 0.45); continue; } G.quad([a0, 1.86, zz + 1.25], [b0, 1.86, zz + 1.25], [b0, 2.3, zz], [a0, 2.3, zz], mulc(COL.wood, 0.7)); G.quad([a0, 1.82, zz], [b0, 1.82, zz], [b0, 1.82, zz + 1.25], [a0, 1.82, zz + 1.25], COL.woodD); G.box(a0, 1.74, zz + 1.2, b0, 1.88, zz + 1.27, mulc(COL.wood, 0.55), 1 | 4 | 8 | 32); if (lod < 2) G.box(b0 - 0.05, 0, zz + 1.1, b0 + 0.05, 1.8, zz + 1.2, COL.woodD, 15); }
        // the choir's buttresses, in two stages, at the corners of the octagon
        for (const q of [[cx + 4.1 * OC.tan, 15 - 4.1, 3 * Math.PI / 4 + Math.PI / 8], [cx + 4.1, 15 - 4.1 * OC.tan, Math.PI / 2 + Math.PI / 8], [cx + 4.1, 15 + 4.1 * OC.tan, Math.PI / 2 - Math.PI / 8], [cx + 4.1 * OC.tan, 15 + 4.1, Math.PI / 4 - Math.PI / 8]]) { G.push(q[0], 0, q[1], q[2]); even(G, null, () => { G.nk = 0.5; buttress(G, 0, 0.75, -0.1, 1.35, [4.4, 8.3], M.base2, 1); G.nk = 1; }); G.pop(); }
      }], ['spire', (G, lod) => {
        const y0 = OC.twr, x = 3, z = 15, w = 3.95, b = 2.5, k = b * OC.tan, yb = 16.35, T0 = OC.tip, sl = hex(0x25272a); if (!ocSpire(r)) { if (lod < 2) { rafters(G, 0.4, 5.6, 12.2, y0, 15, y0 + 3.4, 1.1, COL.char, r, 765); rafters(G, 0.4, 5.6, 17.8, y0, 15, y0 + 3.4, 1.1, COL.char, r, 766); heap(G, 3, 0, 21.8, 2.4, 1.3, M.rubble, 767); heap(G, 8.6, 0, 21.6, 1.7, 0.8, M.rubble, 768); } return; }
        // out of wide eaves the square runs into an octagon, 12.6 m of slate over it
        const C = [[-1, 1], [1, 1], [1, -1], [-1, -1]], oct = i => { const q = C[i], n = C[(i + 1) & 3], mx = (q[0] + n[0]) / 2, mz = (q[1] + n[1]) / 2, tx = (n[0] - q[0]) / 2, tz = (n[1] - q[1]) / 2; return [[x + mx * b - tx * k, yb, z + mz * b - tz * k], [x + mx * b + tx * k, yb, z + mz * b + tz * k]]; };
        for (let i = 0; i < 4; i++) { const q = C[i], n = C[(i + 1) & 3], A = [x + q[0] * w, y0, z + q[1] * w], B = [x + n[0] * w, y0, z + n[1] * w], O = oct(i), O2 = oct((i + 1) & 3); G.quad(A, B, O[1], O[0], sl); G.tri(B, O2[0], O[1], mulc(sl, 0.95)); }
        G.box(x - w, y0 - 0.16, z - w, x + w, y0, z + w, mulc(COL.wood, 0.5), 15 | 32); const F = []; for (let i = 0; i < 4; i++) { const O = oct(i), N = oct((i + 1) & 3); F.push([O[0], O[1], [x, T0, z]], [O[1], N[0], [x, T0, z]]); } G.plain(() => { const nC = lod > 1 ? 1 : lod ? 6 : 24; if (r.ruin > 0.12 && !lod) slopes(G, lod, r, F, sl, { key: 9, rows: 6, share: 0.55 }); else for (const f of F) for (let i = 0; i < nC; i++) { const a = i / nC, b = (i + 1) / nC, A = lerp3(f[0], f[2], a), D = lerp3(f[1], f[2], a), E = lerp3(f[1], f[2], b), H = lerp3(f[0], f[2], b); G.poly(i === nC - 1 ? [A, D, f[2]] : [A, D, E, H], mulc(sl, 0.9 + 0.2 * hsh(i, 5, 769, 3))); } }); if (lod < 2) { if (r.ruin > 0.12) for (let i = 0; i < 4; i++) { const O = oct(i); G.bar(O[0], [x, T0 - 0.4, z], 0.16, 0.18, COL.char); } G.bar([x, T0 - 0.3, z], [x, T0 + 1.5, z], 0.07, 0.07, COL.iron); G.bar([x - 0.45, T0 + 0.7, z], [x + 0.45, T0 + 0.7, z], 0.05, 0.05, COL.iron); if (!lod) G.sheet([[x, T0 + 1.3, z], [x + 0.5, T0 + 1.25, z], [x + 0.35, T0 + 1.65, z], [x + 0.05, T0 + 1.5, z]], COL.iron); }
      }]];
    }
    L122.define('oosterbeek_old_church', {
      name: 'The Old Church, Oosterbeek', city: 'oosterbeek', w: 6, d: 5, h: 29, ruin: 0.35, fig: { tower: 15.2, spire: 29, ridge: 14.7, transept: 27, src: 'photographs of before 1944 (postcard 1905; RCE, reference only) and Rijksmonument 32432; measured against the 6 m tower: .claude/wip122/landmarks2/NOTES.md' },
      plan: ['....N.', '....N.', 'TNNNNN', '....N.', '....N.'], rooms: { T: 'F4', N: 'H3' }, mat: 'ashlar', inner: 'stone', floor: 'wood', roofMat: 'tile',
      tall: (u, v, c, r) => c === 'T' ? (ocSpire(r) ? 21 : 15.2) : r.ruin > 0.5 ? 0 : 12.6,
      win: (u, v, e, L) => u === 0 ? (L === 3 && e !== 1 ? K_WINDOW : K_SOLID) : L === 0 ? K_SOLID : u === 4 && (e === 3) && v !== 0 && v !== 4 ? K_SOLID : u < 4 && u > 0 && L === 2 && !(e === 2 && u > 1) ? K_SOLID : K_WINDOW,
      doors: [[2, 2, 0, 'door'], [4, 4, 2, 'door'], [0, 2, 1, 'door']], ladders: [[0, 2, 0, 3, 0]], war: { roof: 0.5, floor: 0.1, wall: 0.12, hole: 0.7 },
      // its walls have no window a man on the floor can use: the fighting made some
      after: (S, r, A) => { if (r.ruin < 0.2) return; for (const q of [[1, 2, 2, 64], [3, 2, 2, 34], [1, 2, 0, 32], [3, 2, 0, 96], [4, 0, 1, 32], [4, 1, 3, 64], [4, 4, 3, 32], [4, 3, 1, 68], [5, 2, 1, 96], [4, 0, 0, 32]]) A.hole(q[0], q[1], q[2], 0, q[3]); },
      pal: { wall: hex(0x857f71), tuff: mulc(COL.tuff, 0.7), base: mulc(COL.tuff, 0.5), base2: hex(0x807a6c), trim: hex(0x77715f), inner: hex(0xa7a191), scar: mulc(COL.tuff, 0.62), floor: COL.woodD, ground: mulc(COL.concD, 0.62), rubble: mixc(COL.tuff, COL.brick, 0.2), joist: COL.char, frame: COL.iron, stair: COL.wood },
      skin: ocSkin, above: ocAbove, parts: ocParts, lodAt: [0, 13, 46], roofCell: () => {},
      inside: (G, p, lod, M) => wall(G, p, { col: p.c === 'T' ? M.inner : M.inner, ic: M.inner, t0: -0.45, t1: 0.45, plain: 1 }, lod),
    });

    // THE DRIEL FERRY: two stone slips running down into the Rhine, 141 m apart at the water, with their timber landing stages, the
    // guide piles and the winch the cable was made fast to. On 20 September the ferryman cut the cable and the river took the boat: the
    // landings are empty from then on. `{ boat: 'north' | 'south' }` moors it there for an earlier day (its size is an estimate: eight
    // cars in two rows). The map gives the slips' ends in its own metres, `north: [[top], [water]]`, `south: [[water], [top]]`; without
    // them they lie as measured. The stone follows the bank as the map has it (`seat`). Drawn only: the map lays ground and river.
    const FY = { mid: [-250, -1010], north: [[-276, -912.6], [-267.9, -942.6]], south: [[-227.2, -1077.6], [-207.1, -1105.5]], w: 6 };
    function ferrySeat(r, T) {
      r.baseY = T.waterY === undefined ? 0 : T.waterY; const o = r.opts, loc = p => [p[0] - FY.mid[0] + 24, 72 - (p[1] - FY.mid[1])], N = (o.north || FY.north).map(loc), S = (o.south || FY.south).map(loc);
      r.slips = [[N[0], N[1]], [S[1], S[0]]].map((q, k) => { const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), d = [(q[1][0] - q[0][0]) / L, (q[1][1] - q[0][1]) / L], n = [-d[1], d[0]]; const s = { k, a: q[0], d, n, L };
        s.gnd = (t, x) => { const X = s.a[0] + d[0] * t + n[0] * x, Z = s.a[1] + d[1] * t + n[1] * x; return ((L122.groundAt ? L122.groundAt(T, r.mid[0] + (X - 24) * U, r.mid[1] + (Z - 72) * U) : T.heightAt(r.mid[0] + (X - 24) * U, r.mid[1] + (Z - 72) * U)) - r.baseY) / U; };
        // where the stone goes under: the slip never rises towards the river, and runs on to a metre and a half of water
        s.prof = []; let y = 1e9; for (let t = 0; t <= L + 24; t += 1.5) { let m = -1e9; for (const x of [-3, -1.5, 0, 1.5, 3]) m = Math.max(m, s.gnd(t, x)); y = Math.min(y, m + 0.05); if (t > L) y = Math.min(y, s.prof[s.prof.length - 1][1] - 0.09); s.prof.push([t, y]); if (y < -1.5) break; }
        s.y = t => { const P = s.prof, i = clamp(Math.floor(t / 1.5), 0, P.length - 2); return lerp(P[i][1], P[i + 1][1], clamp(t / 1.5 - i, 0, 1)); }; s.wl = (s.prof.find(p => p[1] < 0) || s.prof[s.prof.length - 1])[0]; return s; });
    }
    function ferryParts(r, M) {
      const wood = hex(0x342b20), old = hex(0x2a241c), iron = COL.iron, H = (i, j) => hsh(i, j, 771, r.seed), at = (G, s, f) => { G.frame([s.a[0], 0, s.a[1]], [-s.n[0], 0, -s.n[1]], [0, 1, 0], [s.d[0], 0, s.d[1]]); f(); G.pop(); };          // x to the left going down to the water, z towards it
      const out = []; (r.slips || []).forEach((s, k) => out.push([k ? 'south' : 'north', (G, lod) => at(G, s, () => {
        const W = FY.w / 2, P = s.prof, st = lod > 1 ? 4 : lod ? 2 : 1, col = i => mulc(M.ground, 0.92 + H(i, k) * 0.16);
        for (let i = 0; i < P.length - 1; i += st) { const a = P[i], b = P[Math.min(P.length - 1, i + st)], wet = b[1] < 0.12 ? 0.62 : 1; G.deck(() => { const n = lod ? 1 : 4; for (let j = 0; j < n; j++) { const p = -W + FY.w * j / n, q = -W + FY.w * (j + 1) / n; G.quad([p, b[1], b[0]], [q, b[1], b[0]], [q, a[1], a[0]], [p, a[1], a[0]], mulc(col(i * 4 + j), wet)); } });
          if (lod < 2) for (const e of [-1, 1]) { const x0 = e < 0 ? -W - 0.35 : W, x1 = e < 0 ? -W : W + 0.35; if (!lod && H(i, 40 + e + k) < 0.05) continue; G.quad([x0, b[1] + 0.08, b[0]], [x1, b[1] + 0.08, b[0]], [x1, a[1] + 0.08, a[0]], [x0, a[1] + 0.08, a[0]], mulc(M.base, wet)); const X = e < 0 ? x0 : x1; if (e > 0) G.quad([X, a[1] - 0.6, a[0]], [X, a[1] + 0.08, a[0]], [X, b[1] + 0.08, b[0]], [X, b[1] - 0.6, b[0]], mulc(M.base, 0.7 * wet)); else G.quad([X, a[1] + 0.08, a[0]], [X, a[1] - 0.6, a[0]], [X, b[1] - 0.6, b[0]], [X, b[1] + 0.08, b[0]], mulc(M.base, 0.7 * wet)); } }
        const wl = s.wl, gy = (x, z) => s.gnd(z, -x);
        // guide piles either side of the mouth, three and three, strapped together at the head
        for (const e of [-1, 1]) for (let j = 0; j < 3; j++) { const z = wl + 1.5 + j * 6.5, x = e * (W + 1.0), low = Math.min(-1.2, gy(x, z) - 0.6), t = 2.5 - j * 0.15, lean = H(j * 3 + e, 9 + k) < 0.3 ? 0.5 : 0.12; if (lod > 1) { G.box(x - 0.3, low, z - 0.3, x + 0.3, t, z + 0.3, old, 31); continue; } for (let i = 0; i < 3; i++) { const f = i / 3 * TAU + j, q = [x + Math.cos(f) * 0.62, low, z + Math.sin(f) * 0.62], p = [x + Math.cos(f) * 0.2 + e * lean, t + H(j * 5 + i, e + 2) * 0.35, z + Math.sin(f) * 0.2]; G.bar(q, p, 0.3, 0.3, mulc(old, 0.85 + H(i, j) * 0.3)); } if (!lod) { G.plain(() => G.box(x + e * lean * 0.8 - 0.42, t - 0.5, z - 0.42, x + e * lean * 0.8 + 0.42, t - 0.4, z + 0.42, iron, 63)); } }
        // the landing stage: planks on piles beside the slip, a rail on its outer side, some of it gone
        const sd = k ? 1 : -1, xa = sd * (W + 2.0), xb = sd * (W + 3.7), x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.max(0, wl - 9), z1 = wl + 9.5, yd = Math.max(1.05, gy(xa, z0) + 0.12);
        if (lod > 1) { G.box(x0, yd - 0.15, z0, x1, yd, z1, wood, 63); } else {
          for (let z = z0 + 0.4; z < z1; z += 3.1) for (const x of [x0 + 0.12, x1 - 0.12]) { const lo = Math.min(-0.8, gy(x, z) - 0.6); G.bar([x, lo, z], [x + (H(z | 0, x | 0) - 0.5) * 0.1, yd + (x * sd > (x0 + x1) / 2 * sd ? 1.0 : 0.02), z], 0.2, 0.2, old); }
          for (const x of [x0 + 0.12, x1 - 0.12]) G.bar([x, yd - 0.17, z0], [x, yd - 0.17, z1], 0.14, 0.2, old); const xr = sd > 0 ? x1 - 0.12 : x0 + 0.12; G.bar([xr, yd + 0.96, z0 + 0.4], [xr, yd + 0.94, z1 - 3.4], 0.09, 0.12, wood); if (!lod) G.bar([xr, yd + 0.5, z0 + 0.4], [xr, yd + 0.5, z1 - 6.5], 0.05, 0.12, wood);
          if (lod) G.box(x0, yd - 0.07, z0, x1, yd, z1, wood, 63); else for (let z = z0, i = 0; z < z1 - 0.2; z += 0.27, i++) { if (H(i, 50 + k) < 0.06 + r.ruin * 0.22) continue; const c = mulc(wood, 0.8 + H(i, 60) * 0.4), dy = H(i, 61) < 0.08 ? -0.25 : 0; G.box(x0 - H(i, 62) * 0.06, yd - 0.05 + dy, z, x1 + H(i, 63) * 0.06, yd, z + 0.24, c, 63 & ~32); } }
        // the winch at the head of the slip, its cable cut: it runs down the stone and ends in the water
        const xw = -sd * (W + 1.6), zw = 3.2, yg = gy(xw, zw); if (lod < 2) { G.box(xw - 0.75, yg - 0.3, zw - 0.8, xw + 0.75, yg + 0.35, zw + 0.8, M.concrete, 31); for (const e of [-1, 1]) G.bar([xw + e * 0.5, yg + 0.35, zw], [xw + e * 0.5, yg + 1.15, zw], 0.1, 0.4, iron); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU, R = 0.26, y = yg + 0.98; G.quad([xw - 0.45, y + Math.sin(a) * R, zw + Math.cos(a) * R], [xw + 0.45, y + Math.sin(a) * R, zw + Math.cos(a) * R], [xw + 0.45, y + Math.sin(b) * R, zw + Math.cos(b) * R], [xw - 0.45, y + Math.sin(b) * R, zw + Math.cos(b) * R], mulc(COL.zinc, 0.5)); } if (!lod) { G.bar([xw + 0.6, yg + 0.98, zw], [xw + 0.6, yg + 1.4, zw + 0.25], 0.05, 0.05, iron); G.bar([xw + 0.6, yg + 1.4, zw + 0.25], [xw + 0.85, yg + 1.4, zw + 0.25], 0.05, 0.05, iron); }
          let p = [xw, yg + 0.75, zw + 0.3]; const zc = Math.min(wl + 5, P[P.length - 1][0]); for (let i = 1; i <= (lod ? 5 : 14); i++) { const f = i / (lod ? 5 : 14), z = lerp(zw + 0.3, zc, f), x = lerp(xw, -sd * (W - 0.9), f) + Math.sin(f * 11) * 0.35 * f, q = [x, Math.max(gy(x, z), Math.abs(x) < W ? s.y(z) : -9) + 0.05, z]; G.bar(p, q, 0.05, 0.05, iron); p = q; } }
        // at the head: a striped boom left up, the bell post and the board with the fares
        if (lod < 2) { const yb = s.y(0.6), xb0 = -sd * (W + 0.5); G.box(xb0 - 0.14, yb - 0.4, 0.45, xb0 + 0.14, yb + 1.15, 0.75, wood, 31); const top = [xb0 + sd * 2.0, yb + 5.4, 0.6], bot = [xb0 - sd * 0.45, yb + 0.35, 0.6], n = lod ? 1 : 9; for (let i = 0; i < n; i++) G.bar(lerp3(bot, top, i / n), lerp3(bot, top, (i + 1) / n), 0.11, 0.11, lod || i & 1 ? COL.renderW : [0.3, 0.045, 0.035]); G.box(bot[0] - 0.25, bot[1] - 0.25, 0.42, bot[0] + 0.25, bot[1] + 0.25, 0.78, M.concrete, 63);
          const xp = sd * (W + 0.9), yp = gy(xp, 1.4); G.bar([xp, yp - 0.4, 1.4], [xp, yp + 3.1, 1.4], 0.16, 0.16, wood); if (!lod) { G.bar([xp, yp + 2.95, 1.4], [xp + sd * 0.6, yp + 2.95, 1.4], 0.08, 0.08, wood); G.frustum(xp + sd * 0.52, 1.4, yp + 2.58, yp + 2.88, 0.17, 0.07, 8, mulc([0.32, 0.22, 0.07], 0.8), 0, 1); G.box(xp - 0.5, yp + 1.3, 1.27, xp + 0.5, yp + 2.1, 1.33, COL.renderW, 63); for (let i = 0; i < 5; i++) G.box(xp - 0.38, yp + 1.94 - i * 0.13, 1.25, xp + 0.38 - H(i, 70) * 0.35, yp + 1.98 - i * 0.13, 1.27, iron, 2); } }
      })]));
      const bt = r.opts.boat; if (bt) out.push(['boat', (G, lod) => { const s = r.slips[bt === 'south' ? 1 : 0]; at(G, s, () => ferryBoat(G, lod, s.wl + 0.6, M)); }]); return out;
    }
    /** The boat: a flat iron pontoon, 16 x 5 m, a planked deck with flaps at both ends, low rails, the hand gear on one side. */
    function ferryBoat(G, lod, z0, M) {
      const L = 16, w = 2.5, y = 0.62, hull = [0.07, 0.085, 0.085], dk = mulc(COL.wood, 0.55), z1 = z0 + 1.6, z2 = z1 + L, tr = mulc(COL.renderW, 0.85), side = e => { const X = e * w, q = [[X, -0.5, z1 + 1.6], [X, -0.5, z2 - 1.6], [X, y, z2], [X, y, z1]]; G.poly(e > 0 ? q.reverse() : q, hull); }; G.plain(() => { side(-1); side(1); G.quad([w, -0.5, z1 + 1.6], [-w, -0.5, z1 + 1.6], [-w, y, z1], [w, y, z1], hull); G.quad([-w, -0.5, z2 - 1.6], [w, -0.5, z2 - 1.6], [w, y, z2], [-w, y, z2], hull); }); G.deck(() => G.quad([-w, y, z2], [w, y, z2], [w, y, z1], [-w, y, z1], dk)); if (lod > 1) return;
      for (const e of [-1, 1]) { G.box(e * w - 0.06, y, z1, e * w + 0.06, y + 0.18, z2, hull, 63); G.bar([e * (w - 0.05), y + 1.0, z1 + 0.6], [e * (w - 0.05), y + 1.0, z2 - 0.6], 0.06, 0.06, tr); if (!lod) { G.bar([e * (w - 0.05), y + 0.55, z1 + 0.6], [e * (w - 0.05), y + 0.55, z2 - 0.6], 0.04, 0.04, tr); for (let z = z1 + 0.6; z <= z2 - 0.5; z += 1.85) G.bar([e * (w - 0.05), y, z], [e * (w - 0.05), y + 1.0, z], 0.05, 0.05, tr); } }
      // the flaps: the shore one down on the stone, the river one up
      G.obox([0, y - 0.13, z1 - 0.95], [w - 0.3, 0.05, 1.05], 0, dk, 0.13); G.obox([0, y + 0.62, z2 + 0.3], [w - 0.3, 0.05, 0.75], 0, dk, -1.1); if (lod) return; for (let z = z1 + 0.5; z < z2; z += 0.5) G.box(-w + 0.1, y, z, w - 0.1, y + 0.012, z + 0.03, mulc(dk, 0.7), 16);
      // rollers and the crank the cable runs over, a lantern on its post
      const x = -w - 0.25; for (const z of [z1 + 2.4, z2 - 2.4]) { G.box(x - 0.18, y - 0.1, z - 0.3, x + 0.25, y + 0.35, z + 0.3, hull, 63); G.frustum(x, z, y + 0.35, y + 0.6, 0.16, 0.16, 8, mulc(COL.zinc, 0.6), 0, 1); } G.bar([x, y + 0.48, z1 + 2.4], [x, y + 0.48, z2 - 2.4], 0.05, 0.05, COL.iron); G.bar([w - 0.15, y, z2 - 0.8], [w - 0.15, y + 2.6, z2 - 0.8], 0.08, 0.08, hull); G.box(w - 0.3, y + 2.6, z2 - 0.95, w, y + 2.95, z2 - 0.65, tr, 63);
    }
    L122.define('driel_ferry', {
      name: 'The Driel ferry', city: 'oosterbeek', w: 8, d: 24, h: 6, ruin: 0.4, bridge: true, flat: true, reach: 22, fig: { waterlines: 141, slips: 6, boat: '16 x 5 m, an estimate', src: 'the survey of 1940 and the river as the map has it; the ferryman cut the cable on 20 September 1944 (Liberation Route, "The Driel ferry")' },
      lay: (S, r) => { r.baseY = 0; r.baseH = 0; }, seat: ferrySeat, parts: ferryParts, lodAt: [0, 14, 60], pal: { ground: hex(0x232220), base: hex(0x302e2b), concrete: hex(0x44423d) },
    });

    // ======================================================= NIJMEGEN, September 1944
    // Measured on the RAF's vertical of the town, the American oblique and the panorama of 28 September 1944, today's ground plans and the
    // Dutch height survey at half a metre (.claude/wip122/landmarks2/NOTES.md).
    const STEEL = hex(0x2c3a33), STEELD = mulc(STEEL, 0.7), ROAD = hex(0x2b2926), PATH = hex(0x3b352e), PIERS = hex(0x6d685e);
    /** The road (between the girders) and the raised paths outside them, from za to zb. */
    function deckTop(G, lod, o, za, zb) {
      const X = o.X, h = o.h, W = o.w / 2, ax = o.ax, rw = o.solid ? ax : ax - 0.45, m = lod > 1 ? 1 : Math.max(1, Math.round((zb - za) / (lod ? 24 : 12)));
      for (let i = 0; i < m; i++) { const a = lerp(za, zb, i / m), b = lerp(za, zb, (i + 1) / m); G.deck(() => { G.quad([X - rw, h, b], [X + rw, h, b], [X + rw, h, a], [X - rw, h, a], ROAD); for (const s of [-1, 1]) { const p = X + s * (ax + (o.solid ? 0 : 0.45)), q = X + s * W, x0 = Math.min(p, q), x1 = Math.max(p, q); G.quad([x0, h + 0.16, b], [x1, h + 0.16, b], [x1, h + 0.16, a], [x0, h + 0.16, a], PATH); } }); }
      if (o.solid) for (const s of [-1, 1]) G.box(X + s * ax - 0.12, h - 0.1, za, X + s * ax + 0.12, h + 0.17, zb, mulc(PIERS, 0.8), 63 & ~35);
    }
    /** A steel road deck along z from za to zb, its middle at o.X, its road at o.h: two plate girders at +-o.ax, `o.dep` deep, the paths
     *  outside them on brackets out to +-o.w / 2; cross girders every `o.bay` metres. */
    function steelDeck(G, lod, o, za, zb) {
      const X = o.X, h = o.h, W = o.w / 2, ax = o.ax, c = o.c, cd = mulc(c, 0.7), n = Math.max(1, Math.round((zb - za) / o.bay));
      G.plain(() => {
        G.box(X - W, h - 0.3, za, X + W, h - 0.02, zb, cd, 32);
        for (const s of [-1, 1]) { G.box(X + s * ax - 0.45, h - o.dep, za, X + s * ax + 0.45, h + 0.5, zb, c, 63 & ~3); G.box(X + s * W - 0.12, h - 1.05, za, X + s * W + 0.12, h + 0.22, zb, c, 63 & ~3); }
        if (lod < 2) for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n); G.box(X - ax + 0.4, h - o.dep + 0.35, z - 0.17, X + ax - 0.4, h - 0.3, z + 0.17, cd, 3 | 32); for (const s of [-1, 1]) { const p = X + s * (ax + 0.4), q = X + s * W; G.sheet([[p, h - o.dep + 0.4, z], [q, h - 1.0, z], [q, h - 0.24, z], [p, h - 0.24, z]], cd); if (!lod) G.box(X + s * (ax + 0.45) - 0.05, h - o.dep + 0.05, z - 0.1, X + s * (ax + 0.45) + 0.05, h + 0.45, z + 0.1, c, 63 & ~32); } }
        if (!lod) for (const s of [-3.4, 0, 3.4]) G.box(X + s - 0.12, h - 0.85, za, X + s + 0.12, h - 0.3, zb, cd, 4 | 8 | 32);
      });
      deckTop(G, lod, o, za, zb); steelRail(G, lod, o, za, zb);
    }
    /** Its railings: posts, two rails and thin uprights; far off a grey veil. */
    function steelRail(G, lod, o, za, zb) {
      const h = o.h + 0.16, c = o.c, cd = mulc(c, 0.7); for (const s of [-1, 1]) { const x = o.X + s * (o.w / 2 - 0.1); if (lod > 1) { G.plain(() => G.sheet([[x, h + 0.35, za], [x, h + 0.35, zb], [x, h + 1.05, zb], [x, h + 1.05, za]], cd)); continue; }
        G.bar([x, h + 1.08, za], [x, h + 1.08, zb], 0.1, 0.09, c); G.bar([x, h + 0.14, za], [x, h + 0.14, zb], 0.06, 0.06, c); const st = lod ? 9 : 3, n = Math.max(1, Math.round((zb - za) / st)); G.plain(() => { for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n); G.box(x - 0.06, h, z - 0.06, x + 0.06, h + 1.1, z + 0.06, c, 15); } if (!lod) for (let i = 0; i < n; i++) for (let k = 1; k < 8; k++) { const z = lerp(za, zb, (i + k / 8) / n); G.sheet([[x, h + 0.14, z - 0.014], [x, h + 0.14, z + 0.014], [x, h + 1.06, z + 0.014], [x, h + 1.06, z - 0.014]], cd); } }); }
    }
    /** AN OVAL PIER across the bridge (its long axis x): `lv` [[y, radius of its round ends, colour], ...] from the foot up; the ends' middles +-`ex` from X. */
    function ovalPier(G, lod, X, z, ex, lv, col) { const n = lod > 1 ? 4 : lod ? 7 : 12, ring = (y, R) => { const p = []; for (const s of [1, -1]) for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + i / n * Math.PI; p.push([X + s * (ex + Math.cos(t) * R), y, z + s * Math.sin(t) * R]); } return p; }; for (let i = 0; i < lv.length - 1; i++) { const a = ring(lv[i][0], lv[i][1]), b = ring(lv[i + 1][0], lv[i + 1][1]), m = a.length; for (let k = 0; k < m; k++) G.quad(a[(k + 1) % m], a[k], b[k], b[(k + 1) % m], lv[i][2] || col); } const e = lv[lv.length - 1], t = ring(e[0], e[1]); for (let k = 1; k < t.length - 1; k++) G.tri(t[0], t[k + 1], t[k], e[2] || col); }
    /** A mast of the bridge's lighting at the rail, its arm over the road. */
    function lampMast(G, lod, x, y, z, s, c) { if (lod > 1) return; G.plain(() => { G.frustum(x, z, y, y + 11, 0.13, 0.06, lod ? 3 : 6, c, 0); G.bar([x, y + 10.7, z], [x - s * 1.8, y + 10.95, z], 0.06, 0.06, c); if (!lod) { G.frustum(x - s * 1.8, z, y + 10.6, y + 10.95, 0.26, 0.09, 6, mulc(COL.zinc, 0.8), 0, 2); G.frustum(x, z, y, y + 0.7, 0.2, 0.17, 6, c, 0); } }); }

    // THE ROAD BRIDGE OVER THE WAAL, opened in 1936: 598 m of steel in five spans (72, 104, 249, 101, 72 m), the widest a trussed arch whose
    // crown stands 31 m over the road, the longest of its kind in Europe then. Its lower chord springs from the piers just over the water, its
    // upper chord comes up through the road 109 m either side of the middle. The four side spans are plate arches under the road. At each
    // end a masonry arch lets the road along the bank through. The town lies at the south end (z = d). `lay` lifts the bridge's own road over
    // water and meadow (`deckH`, height units: default the higher of its two ends). It was taken whole on 20 September 1944.
    const WB = { z: [26, 98, 202, 451, 552, 624], w: 23.5, ax: 6.9, n: 27, L: 244.1, hx: 14.4 };
    function waalParts(r) {
      const h = r.deck, X = 12, c = STEEL, cd = STEELD, Z = WB.z, W = WB.w / 2, st = PIERS, o = { X, h, w: WB.w, ax: WB.ax, bay: 6, dep: 2.3, c };
      const n = WB.n, zm = (Z[2] + Z[3]) / 2, zt = i => zm + (i / n - 0.5) * WB.L, D2 = i => { const d = (i / n - 0.5) * WB.L; return d * d; }, low0 = Math.max(1.0, h - 17.2), top = i => h + 30.7 - 0.00262 * D2(i), low = i => Math.max(low0, h + 24.5 - 0.00283 * D2(i));
      const masts = (G, lod, a, b) => { for (let z = Math.ceil(a / 27) * 27; z < b; z += 27) for (const s of [-1, 1]) lampMast(G, lod, X + s * (W - 0.3), h + 0.16, z, s, c); };
      const ribs = (i0, i1) => (G, lod) => { for (const s of [-1, 1]) { const x = X + s * WB.ax, P = (f, i) => [x, f(i), zt(i)], st2 = lod > 1 ? 3 : 1;
          for (let i = i0; i < i1; i += st2) { const j = Math.min(i1, i + st2); for (const f of [top, low]) G.bar(P(f, i), P(f, j), lod > 1 ? 0.9 : 0.8, 1.0, c, [1, 0, 0]); if (lod > 1) { const u = j <= n / 2; G.bar(P(u ? top : low, i), P(u ? low : top, j), 0.5, 0.45, cd, [1, 0, 0]); } }
          if (lod < 2) for (let i = i0; i < i1; i++) { const mid = i === (n - 1) / 2, u = i < n / 2; if (mid || u) G.bar(P(top, i), P(low, i + 1), 0.4, 0.5, c, [1, 0, 0]); if (mid || !u) G.bar(P(low, i), P(top, i + 1), 0.4, 0.5, c, [1, 0, 0]); }
          for (let i = i0; i <= i1; i++) { if (lod > 1 && (i % 3)) continue; const y0 = low(i), y1 = top(i), z = zt(i); G.bar([x, y0, z], [x, y1, z], 0.45, 0.5, c, [0, 0, 1]); if (y0 > h + 0.8) G.bar([x, h + 0.3, z], [x, y0, z], lod > 1 ? 0.4 : 0.34, 0.45, c, [0, 0, 1]); else if (y1 < h - 2.4) G.bar([x, y1, z], [x, h - 2.2, z], 0.45, 0.45, c, [0, 0, 1]);
            if (!lod) for (const f of [top, low]) { const y = f(i), k = f === top ? -1 : 1, sl = (f(i + 0.5) - f(i - 0.5)) / (WB.L / n); G.plain(() => { for (const e of [-1, 1]) { const X1 = x + e * 0.42; G.sheet([[X1, y + k * 1.5, z - 0.4], [X1, y + k * 1.5, z + 0.4], [X1, y - k * 0.5 + 1.2 * sl, z + 1.2], [X1, y - k * 0.5 - 1.2 * sl, z - 1.2]], mulc(c, 1.06)); } }); } } }
        // the bracing between the two ribs: where it leaves the road its headroom, and between the feet under the road
        const xa = X - WB.ax, xb = X + WB.ax; for (let i = i0; i <= i1; i++) { const z = zt(i), y = top(i), y0 = low(i);
          if (y > h + 7) { if (lod < 2 || !(i % 3)) G.bar([xa, y, z], [xb, y, z], 0.4, 0.5, c); if (lod < 2 && y0 > h + 6.6) G.bar([xa, y0, z], [xb, y0, z], 0.35, 0.4, cd); if (!lod && y0 > h + 6.6) for (const s of [-1, 1]) G.bar([X, y0 + 0.1, z], [X + s * WB.ax, y - 0.1, z], 0.18, 0.2, cd);
            if (i < i1 && top(i + 1) > h + 7 && lod < 2) { const z2 = zt(i + 1), y2 = top(i + 1); G.bar([xa, y, z], [xb, y2, z2], 0.24, 0.26, cd); G.bar([xb, y, z], [xa, y2, z2], 0.24, 0.26, cd); } }
          else if (y < h - 2.6 && lod < 2) { G.bar([xa, y0, z], [xb, y0, z], 0.45, 0.5, cd); if (!lod) { G.bar([xa, y0, z], [xb, h - 2.2, z], 0.24, 0.26, cd); G.bar([xb, y0, z], [xa, h - 2.2, z], 0.24, 0.26, cd); } } } };
      // the portals: a deep frame between the first posts tall enough to drive under
      const portal = (G, e) => { let i = 0; while (top(i) - 2.4 < h + 6.2) i++; const k = e ? n - i : i, z = zt(k), y = top(k) - 0.4; G.plain(() => { G.box(X - WB.ax, y - 1.9, z - 0.25, X + WB.ax, y + 0.3, z + 0.25, c, 63); for (const s of [-1, 1]) G.bar([X + s * (WB.ax - 0.2), y - 3.8, z], [X + s * (WB.ax - 2.2), y - 1.8, z], 0.3, 0.35, c); }); };
      const pier = (G, lod, z, main) => { const R = main ? 3.4 : 2.8, ex = main ? 12.1 : 11.7, dk = mulc(st, 0.55), y0 = main ? 0 : 0.6; ovalPier(G, lod, X, z, ex, [[-9, R + 2.9, COL.deep], [y0 - 0.2, R + 2.7, dk], [y0 + 1.0, R + 2.4, dk], [y0 + 1.1, R + 1.7], [h - 2.6, R + 0.05], [h - 2.5, R]], st);
        // its round ends run on up to the paths, a low cap over each
        for (const s of [-1, 1]) { const N = lod > 1 ? 4 : lod ? 7 : 12, q = (i, q2) => { const t = -Math.PI / 2 + i / N * Math.PI; return [X + s * (ex + Math.cos(t) * q2), z + s * Math.sin(t) * q2]; }; for (let i = 0; i < N; i++) { const a = q(i, R), b = q(i + 1, R), a2 = q(i, R + 0.16), b2 = q(i + 1, R + 0.16), m = [X + s * ex, z], cp = mulc(st, 1.12); G.quad([b[0], h - 2.5, b[1]], [a[0], h - 2.5, a[1]], [a[0], h + 1.0, a[1]], [b[0], h + 1.0, b[1]], st); G.quad([b2[0], h + 1.0, b2[1]], [a2[0], h + 1.0, a2[1]], [a2[0], h + 1.3, a2[1]], [b2[0], h + 1.3, b2[1]], cp); G.tri([m[0], h + 1.3, m[1]], [b2[0], h + 1.3, b2[1]], [a2[0], h + 1.3, a2[1]], cp); }
          const p = [[X + s * ex, h - 0.3, z + R], [X + s * ex, h - 0.3, z - R], [X + s * ex, h + 1.0, z - R], [X + s * ex, h + 1.0, z + R]]; G.poly(s > 0 ? p.slice().reverse() : p, mulc(st, 0.9)); }
        if (lod < 2 && main) for (const s of [-1, 1]) for (const e of [-1, 1]) if ((e > 0) === (z < zm)) G.box(X + s * WB.ax - 1.1, low0 - 2.2, z + e * 4.0 - 1.6, X + s * WB.ax + 1.1, low0 + 0.3, z + e * 4.0 + 1.3, mulc(st, 0.9), 63); };
      // A SIDE SPAN: plate arches under the girders, posts and light between only near their feet
      const side = (a, b) => (G, lod) => { steelDeck(G, lod, o, a, b); masts(G, lod, a, b); const e0 = a === Z[0] ? 0.4 : 2.9, e1 = b === Z[5] ? 0.4 : 2.9, za = a + e0, zb = b - e1, ys = Math.max(1.0, h - 14.2), yc = h - 3.4, y = t => ys + (yc - ys) * 4 * t * (1 - t), d = t => 1.0 + 0.9 * Math.abs(2 * t - 1), m = lod > 1 ? 8 : lod ? 12 : 24, gd = h - o.dep, k = Math.round((zb - za) / 6);
        for (const s of [-1, 1]) for (const q of lod ? [WB.ax] : [WB.ax, 2.3]) { const x = X + s * q, w = 0.35; G.plain(() => { for (let i = 0; i < m; i++) { const u = i / m, v = (i + 1) / m, A = lerp(za, zb, u), B = lerp(za, zb, v), l0 = y(u) - d(u) / 2, l1 = y(v) - d(v) / 2, t0 = y(u) + d(u) / 2, t1 = y(v) + d(v) / 2, f0 = gd - t0 < 2.0 ? gd + 0.1 : t0, f1 = gd - t1 < 2.0 ? gd + 0.1 : t1, full = f0 > gd && f1 > gd, u0 = full ? f0 : t0, u1 = full ? f1 : t1;
              G.quad([x + w, l1, B], [x + w, l0, A], [x + w, u0, A], [x + w, u1, B], c); G.quad([x - w, l0, A], [x - w, l1, B], [x - w, u1, B], [x - w, u0, A], c); G.quad([x - w, l0, A], [x + w, l0, A], [x + w, l1, B], [x - w, l1, B], cd); if (!full) G.quad([x - w, t1, B], [x + w, t1, B], [x + w, t0, A], [x - w, t0, A], c); } });
          for (let i = 1; i < k; i++) { const t = i / k, z = lerp(za, zb, t), yt = y(t) + d(t) / 2; if (gd - yt > 1.2 && (lod < 2 || i & 1)) G.bar([x, yt - 0.2, z], [x, gd + 0.1, z], 0.45, 0.4, c, [0, 0, 1]); else if (!lod) G.plain(() => { for (const e of [-1, 1]) G.box(x + e * 0.42 - 0.07, y(t) - d(t) / 2, z - 0.08, x + e * 0.42 + 0.07, gd, z + 0.08, c, 15); }); } }
        if (lod < 2) for (let i = 1; i < k; i++) { const t = i / k, z = lerp(za, zb, t), yy = y(t); G.bar([X - WB.ax, yy, z], [X + WB.ax, yy, z], 0.35, 0.5, cd); if (!lod && gd - yy > 3.4) for (const s of [-1, 1]) G.bar([X + s * WB.ax, yy + 0.3, z], [X - s * WB.ax, gd - 0.1, z], 0.2, 0.22, cd); } };
      const arch = (a, b, i0, i1, e) => (G, lod) => { steelDeck(G, lod, Object.assign({}, o, { bay: WB.L / n }), a, b); ribs(i0, i1)(G, lod); if (lod < 2) portal(G, e); for (let z = a + 14; z < b; z += 27) for (const s of [-1, 1]) lampMast(G, lod, X + s * (W - 0.3), h + 0.16, z, s, c); };
      // THE ENDS: a pier wall that takes the last span, a masonry arch over the road along the bank, the solid end in the embankment
      const end = k => (G, lod) => { const f = k ? 1 : -1, z0 = k ? Z[5] : Z[0], zz = q => z0 + f * q, hx = WB.hx, wd = k ? 22 : 18, pw = 4.4, E = k ? 40 : 34, dk = mulc(st, 0.62), rise = 3.4, sp = h - 6.4, m = lod > 1 ? 6 : lod ? 10 : 18, bx = (x0, y0, qa, x1, y1, qb, col, fc) => { const a = zz(qa), b = zz(qb); G.box(x0, y0, Math.min(a, b), x1, y1, Math.max(a, b), col, fc === undefined ? 63 : fc); };
        const Y = t => sp + rise * Math.sqrt(Math.max(0, 1 - (2 * t - 1) * (2 * t - 1))), top1 = h - 0.05, X0 = X - hx, X1 = X + hx;
        bx(X0, -7, 0, X1, top1, pw, st, 15); bx(X0, -7, pw + wd, X1, top1, E, st, 15);
        for (let i = 0; i < m; i++) { const u = i / m, v = (i + 1) / m, a = zz(pw + u * wd), b = zz(pw + v * wd), ya = Y(u), yb = Y(v), A = f > 0 ? [a, ya] : [b, yb], B = f > 0 ? [b, yb] : [a, ya]; G.quad([X1, B[1], B[0]], [X1, A[1], A[0]], [X1, top1, A[0]], [X1, top1, B[0]], st); G.quad([X0, A[1], A[0]], [X0, B[1], B[0]], [X0, top1, B[0]], [X0, top1, A[0]], st); G.quad([X0, A[1], A[0]], [X1, A[1], A[0]], [X1, B[1], B[0]], [X0, B[1], B[0]], dk);
          if (lod < 2) for (const s of [-1, 1]) { const x = X + s * (hx + 0.12), g = 0.9, q = (t, y) => { const nx = (2 * t - 1), l = Math.hypot(nx, 1.2) || 1; return [zz(pw + t * wd + nx / l * g), y + 1.2 / l * g]; }, p = q(u, ya), w = q(v, yb), F = [[x, ya, a], [x, yb, b], [x, w[1], w[0]], [x, p[1], p[0]]]; G.sheet(F, mulc(st, 1.14)); } }
        // the string course, the parapet of stone and the two blocks where the steel begins
        for (const s of [-1, 1]) { const xo = X + s * hx, xi = X + s * (hx - 0.5), a0 = Math.min(xo, xi), a1 = Math.max(xo, xi); bx(s > 0 ? a0 : a0 - 0.2, h - 0.5, 0, s > 0 ? a1 + 0.2 : a1, h - 0.1, E, mulc(st, 1.1), 63); bx(a0, h - 0.1, pw, a1, h + 1.0, E, st, 31); bx(a0 - 0.08, h + 1.0, pw - 0.1, a1 + 0.08, h + 1.16, E, mulc(st, 1.14), 63); const b0 = X + s * (hx - 1.0); bx(b0 - 1.15, h - 0.2, 0.05, b0 + 1.15, h + 2.4, pw, st, 31); bx(b0 - 1.3, h + 2.4, -0.1, b0 + 1.3, h + 2.7, pw + 0.15, mulc(st, 1.14), 63); }
        const O = Object.assign({}, o, { solid: 1, w: hx * 2 - 1.0 }); deckTop(G, lod, O, Math.min(zz(0), zz(E)), Math.max(zz(0), zz(E)));
        const wg = r.wings && r.wings[k]; if (wg) for (const side of wg) for (let i = 0; i < side.length - 1; i++) { const a = side[i], b = side[i + 1], y0 = Math.min(a.lo, b.lo) - 1.2, y1 = Math.max(a.hi, b.hi) + 0.9; if (y1 - y0 < 1.5) continue; const flip = (b.x - a.x < 0) === !!k; on(G, flip ? [b.x, b.z] : [a.x, a.z], flip ? [a.x, a.z] : [b.x, b.z], y0, L => { G.box(-L / 2 - 0.1, 0, -0.9, L / 2 + 0.1, y1 - y0, 0, st, 31); G.box(-L / 2 - 0.15, y1 - y0 - 0.3, -1.05, L / 2 + 0.15, y1 - y0, 0.15, mulc(st, 1.12), 63); }); } };
      return [['north end', end(0)], ['span 1', side(Z[0], Z[1])], ['span 2', side(Z[1], Z[2])], ['arch north', arch(Z[2], zm, 0, (n - 1) / 2, 0)], ['arch south', arch(zm, Z[3], (n - 1) / 2, n, 1)], ['span 4', side(Z[3], Z[4])], ['span 5', side(Z[4], Z[5])], ['south end', end(1)], ['piers', (G, lod) => { pier(G, lod, Z[1], 0); pier(G, lod, Z[2], 1); pier(G, lod, Z[3], 1); pier(G, lod, Z[4], 0); }]];
    }
    /** The water's level, the road's height over it, and the bank along the wing walls: a quarter turn outward from each corner. */
    function waalSeat(r, T) {
      r.baseY = T.waterY === undefined ? 0 : T.waterY; r.deck = Math.max(4, (r.deckH * HSCALE - r.baseY) / U); const wx = (x, z) => { const a = (x - 12) * U, b = (z - 327) * U, k = r.rot & 3; return k === 0 ? [r.mid[0] + a, r.mid[1] + b] : k === 1 ? [r.mid[0] - b, r.mid[1] + a] : k === 2 ? [r.mid[0] - a, r.mid[1] - b] : [r.mid[0] + b, r.mid[1] - a]; };
      const g = (x, z) => { const p = wx(x, z); return ((L122.groundAt ? L122.groundAt(T, p[0], p[1]) : T.heightAt(p[0], p[1])) - r.baseY) / U; };
      r.wings = [0, 1].map(k => [-1, 1].map(s => { const out = []; for (let i = 0; i <= 5; i++) { const f = i / 5 * Math.PI / 2, x = 12 + s * (WB.hx - 0.4 + 11 * (1 - Math.cos(f))), z = (k ? 664 : -8) + (k ? 1 : -1) * 15 * Math.sin(f); let lo = 1e9, hi = -1e9; for (let j = 0; j < 8; j++) { const q = j / 8 * TAU, v = g(x + Math.cos(q) * 4, z + Math.sin(q) * 4); lo = Math.min(lo, v); hi = Math.max(hi, v); } out.push({ x, z, lo, hi: Math.min(hi, r.deck + 0.2) }); } return out; }));
    }
    L122.define('nijmegen_bridge', {
      name: 'The Waal bridge, Nijmegen', city: 'nijmegen', w: 4, d: 109, h: 56, ruin: 0, bridge: true, fig: { spans: [72, 104, 249, 101, 72], arch: 'trussed, its crown 31.2 m over the road', width: 23.5, opened: 1936, src: 'the RAF\'s vertical and the panorama of 1944, OpenStreetMap and AHN: .claude/wip122/landmarks2/NOTES.md' },
      lay: (S, r) => { const T = S.terrain, hN = q => T.height(clamp(q[0], 0, GRID - 1), clamp(q[1], 0, GRID - 1)); r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : Math.max(hN(cellOf(r, 1, -1)), hN(cellOf(r, 1, 109))); layDeck(S, r, 0, 3, 0, 108, 'z'); r.baseY = 0; r.deck = 12; },
      seat: waalSeat, parts: waalParts, lodAt: [0, 16, 64], deckSides: true,
    });

    // THE RAILWAY BRIDGE, 1875-79 (J. G. van den Bergh): five lattice girders of 58 m over the northern meadow, rails on top, then three
    // openings of 136 m over the river. The two outer ones still had their curved trusses of 1879; the middle one, blown on 10 May 1940, was
    // closed that year with a light bow of 78 m made for the canal bridge at Schalkwijk, on two piers more, plate girders to the old ones.
    // At the town end P. J. H. Cuypers' bridgehead like a town gate: two brick blocks, a round tower at the outer corner of each, their top
    // floor taken off by the Germans and flak on the flat roofs. The map lays the deck, its cells and its two tracks (`drawOnly`, `turn`,
    // `deckH`: the rails, 0.4 m over the floor); local z 0 is the north end. `ruin` over 0.5: as after the frogmen's mine of 29 September,
    // the bow's town end in the river; the map has to take its cells away there.
    const RB = { z: [0, 61, 119.6, 174.9, 229, 289.9, 427.8, 448, 526, 553.7, 689.8], ax: 5.1, n: 24, end: 5.0, rise: 13.4, w: 6.3, bow: 13 }, IRON = hex(0x434a45), IROND = mulc(IRON, 0.66), GRANIT = hex(0x716c61), CUYP = [0.33, 0.135, 0.078], PLANK = hex(0x37302a);
    /** The floor of a railway deck from za to zb: planks and ballast +-w wide, dark beneath, cross girders and brackets every `bay` metres, rails at its edges. */
    function trackFloor(G, lod, X, f, w, ax, za, zb, bay, c) {
      const cd = mulc(c, 0.62), n = Math.max(1, Math.round((zb - za) / bay)), m = lod > 1 ? 1 : Math.max(1, Math.round((zb - za) / (lod ? 24 : 12)));
      for (let i = 0; i < m; i++) { const a = lerp(za, zb, i / m), b = lerp(za, zb, (i + 1) / m); G.deck(() => { for (const q of [[-w, -3.7, PLANK], [-3.7, 3.7, mulc(COL.dust, 0.42)], [3.7, w, PLANK]]) G.quad([X + q[0], f, b], [X + q[1], f, b], [X + q[1], f, a], [X + q[0], f, a], q[2]); }); }
      G.box(X - w, f - 0.22, za, X + w, f - 0.02, zb, cd, 4 | 8 | 32);
      if (lod < 2) for (let i = 0; i <= n; i++) { const z = lerp(za, zb, i / n); G.box(X - ax, f - 1.0, z - 0.14, X + ax, f - 0.22, z + 0.14, cd, 3 | 32); if (!lod) for (const s of [-1, 1]) { const p = X + s * ax, q = X + s * w; G.sheet([[p, f - 1.1, z], [q, f - 0.3, z], [q, f - 0.2, z], [p, f - 0.2, z]], cd); } }
      for (const s of [-1, 1]) { const x = X + s * (w - 0.08); if (lod > 1) { G.sheet([[x, f + 0.3, za], [x, f + 0.3, zb], [x, f + 1.0, zb], [x, f + 1.0, za]], cd); continue; } for (const y of [1.05, 0.55]) G.bar([x, f + y, za], [x, f + y, zb], 0.07, 0.07, c); const k = Math.max(1, Math.round((zb - za) / (lod ? 9 : 3))); for (let i = 0; i <= k; i++) { const z = lerp(za, zb, i / k); G.box(x - 0.05, f, z - 0.05, x + 0.05, f + 1.08, z + 0.05, c, 15); } }
    }
    /** ONE OF THE TWO TRUSSES OF 1879 (both sides): upright pairs, thin bars crossing over two panels, the upper chord a flat arch between end posts. */
    function oldTruss(G, lod, X, h, za, zb, c) {
      const f = h - 0.4, n = RB.n, ax = RB.ax, a = za + 1.8, b = zb - 1.8, zt = i => lerp(a, b, i / n), y0 = f + 0.12, top = i => y0 + RB.end + RB.rise * 4 * (i / n) * (1 - i / n), cd = mulc(c, 0.72), st = lod > 1 ? 4 : 1;
      trackFloor(G, lod, X, f, RB.w, ax, za, zb, (b - a) / n, c);
      for (const s of [-1, 1]) { const x = X + s * ax, P = (i, y) => [x, y, zt(i)]; G.box(x - 0.45, y0 - 1.7, a, x + 0.45, y0, b, c, 63);
        for (let i = 0; i < n; i += st) G.bar(P(i, top(i) - 0.45), P(i + st, top(i + st) - 0.45), 0.9, 0.95, c, [1, 0, 0]);
        for (let i = 0; i <= n; i += st) { const z = zt(i), y = top(i) - 0.8; if (!lod) { for (const k of [-0.42, 0.42]) G.box(x - 0.24, y0, z + k - 0.09, x + 0.24, y, z + k + 0.09, c, 15); for (let yy = y0 + 1.2; yy < y - 0.5; yy += 2.1) G.sheet([[x, yy - 0.5, z - 0.42], [x, yy - 0.32, z - 0.42], [x, yy + 0.5, z + 0.42], [x, yy + 0.32, z + 0.42]], cd); } else G.box(x - 0.24, y0, z - (lod > 1 ? 0.3 : 0.42), x + 0.24, y, z + (lod > 1 ? 0.3 : 0.42), c, 15);
          if (!lod && y > y0 + 7) G.box(x - 0.3, y0 + 5.6, z - 0.55, x + 0.3, y0 + 6.7, z + 0.55, c, 15); }
        const flat = (p, q, w) => { const L = Math.hypot(q[1] - p[1], q[2] - p[2]) || 1, u = (q[1] - p[1]) / L * w, v = (q[2] - p[2]) / L * w; G.sheet([[x, p[1] - v, p[2] + u], [x, q[1] - v, q[2] + u], [x, q[1] + v, q[2] - u], [x, p[1] + v, p[2] - u]], cd); };
        if (lod > 1) for (let i = 0; i < n; i += 4) { flat(P(i, y0), P(i + 4, top(i + 4) - 0.9), 0.3); flat(P(i, top(i) - 0.9), P(i + 4, y0), 0.3); }
        else { const w = lod ? 0.18 : 0.13; for (let i = 0; i < n - 1; i++) { flat(P(i, y0), P(i + 2, top(i + 2) - 0.9), w); flat(P(i, top(i) - 0.9), P(i + 2, y0), w); } flat(P(0, top(0) - 0.9), P(1, y0), w); flat(P(n, top(n) - 0.9), P(n - 1, y0), w); if (!lod) G.bar(P(2, y0 + 6.1), P(n - 2, y0 + 6.1), 0.14, 0.2, cd); } }
      // from side to side, where there is headroom for a train: struts, their knees, and the crosses that lie between the upper chords
      const xa = X - ax, xb = X + ax; for (let i = 0; i <= n; i += lod > 1 ? 4 : 1) { const z = zt(i), y = top(i) - 0.5; if (y < y0 + 7.2) continue; if (lod > 1) { G.bar([xa, y, z], [xb, y, z], 0.4, 0.5, cd); continue; } G.box(xa, y - 0.15, z - 0.15, xb, y + 0.15, z + 0.15, cd, 63 & ~12); if (!lod && y > y0 + 9) { G.box(xa, y0 + 6.3, z - 0.12, xb, y0 + 6.6, z + 0.12, cd, 63 & ~12); G.bar([xa, y0 + 6.6, z], [xb, y - 0.2, z], 0.1, 0.12, cd); G.bar([xb, y0 + 6.6, z], [xa, y - 0.2, z], 0.1, 0.12, cd); }
        const j = i + 1; if (j <= n && top(j) - 0.5 >= y0 + 7.2) { G.bar([xa, y, z], [xb, top(j) - 0.5, zt(j)], 0.14, 0.16, cd); if (!lod) G.bar([xb, y, z], [xa, top(j) - 0.5, zt(j)], 0.14, 0.16, cd); } }
    }
    /** A LATTICE GIRDER UNDER THE RAILS, both sides. */
    function underTruss(G, lod, X, h, za, zb, c) {
      const f = h - 0.4, n = 13, ax = 2.7, a = za + 0.5, b = zb - 0.5, zt = i => lerp(a, b, i / n), y1 = f - 0.35, y0 = f - 6.1, cd = mulc(c, 0.72); trackFloor(G, lod, X, f, RB.w, ax, za, zb, (b - a) / n, c);
      for (const s of [-1, 1]) { const x = X + s * ax; G.box(x - 0.3, y1 - 0.55, a, x + 0.3, y1, b, c, 63); G.box(x - 0.3, y0, a, x + 0.3, y0 + 0.5, b, c, 63); const st = lod > 1 ? 3 : 1, w = lod > 1 ? 0.26 : 0.15; for (let i = 0; i <= n; i += st) G.box(x - 0.17, y0 + 0.5, zt(i) - 0.13, x + 0.17, y1 - 0.55, zt(i) + 0.13, c, 15);
        const flat = (z0, ya, z1, yb) => { const L = Math.hypot(yb - ya, z1 - z0), u = (yb - ya) / L * w, v = (z1 - z0) / L * w; G.sheet([[x, ya - v, z0 + u], [x, yb - v, z1 + u], [x, yb + v, z1 - u], [x, ya + v, z0 - u]], cd); }; for (let i = 0; i < n; i += st) { const p = zt(i), q = zt(Math.min(n, i + st)), m = (p + q) / 2; flat(p, y0 + 0.4, q, y1 - 0.4); flat(p, y1 - 0.4, q, y0 + 0.4); if (!lod) { flat(p, (y0 + y1) / 2, m, y1 - 0.4); flat(m, y1 - 0.4, q, (y0 + y1) / 2); flat(p, (y0 + y1) / 2, m, y0 + 0.4); flat(m, y0 + 0.4, q, (y0 + y1) / 2); } } }
      if (lod < 2) for (let i = 0; i <= n; i += lod ? 3 : 1) { const z = zt(i); G.box(X - ax, y0 + 0.1, z - 0.1, X + ax, y0 + 0.35, z + 0.1, cd, 63 & ~12); if (!lod) { G.bar([X - ax, y0 + 0.3, z], [X + ax, y1 - 0.5, z], 0.1, 0.12, cd); G.bar([X + ax, y0 + 0.3, z], [X - ax, y1 - 0.5, z], 0.1, 0.12, cd); } }
    }
    /** THE BOW OF 1940: a deep plate girder with its stiffeners, a slender arch over it, uprights between; paths on brackets outside. */
    function bow1940(G, lod, X, h, za, zb, c) {
      const f = h - 0.4, ax = 3.35, n = 12, a = za + 0.6, b = zb - 0.6, zt = i => lerp(a, b, i / n), y1 = f + 0.9, y0 = f - 1.7, top = i => y1 + RB.bow * 4 * (i / n) * (1 - i / n), cd = mulc(c, 0.7), st = lod > 1 ? 2 : 1;
      trackFloor(G, lod, X, f, RB.w, ax, za, zb, (b - a) / n, c);
      for (const s of [-1, 1]) { const x = X + s * ax; G.box(x - 0.16, y0, a, x + 0.16, y1, b, c, 63); for (const y of [y0, y1 - 0.12]) G.box(x - 0.36, y, a, x + 0.36, y + 0.12, b, c, 63); if (lod < 2) { const k = lod ? 24 : 48; for (let i = 0; i <= k; i++) { const z = lerp(a, b, i / k); G.box(x + s * 0.16 - 0.17, y0 + 0.12, z - 0.05, x + s * 0.16 + 0.17, y1 - 0.12, z + 0.05, mulc(c, 1.12), 15); } }
        for (let i = 0; i < n; i += st) G.bar([x, top(i), zt(i)], [x, top(i + st), zt(i + st)], 0.75, 0.7, c, [1, 0, 0]); for (let i = 1; i < n; i += st) G.box(x - 0.22, y1, zt(i) - 0.3, x + 0.22, top(i) - 0.2, zt(i) + 0.3, c, 15); if (lod < 2) for (const y of [y1 + 3.4, y1 + 6.8]) { let i0 = 1, i1 = n - 1; while (i0 < n && top(i0) < y + 0.6) i0++; while (i1 > 0 && top(i1) < y + 0.6) i1--; if (i1 > i0) G.box(x - 0.1, y - 0.14, zt(i0), x + 0.1, y + 0.14, zt(i1), cd, 63); } }
      for (let i = 1; i < n; i += st) { const y = top(i); if (y < f + 7) continue; G.box(X - ax, y - 0.25, zt(i) - 0.2, X + ax, y + 0.25, zt(i) + 0.2, c, 63 & ~12); if (lod < 2 && i + 1 < n && top(i + 1) >= f + 7) { G.bar([X - ax, y, zt(i)], [X + ax, top(i + 1), zt(i + 1)], 0.2, 0.22, cd); G.bar([X + ax, y, zt(i)], [X - ax, top(i + 1), zt(i + 1)], 0.2, 0.22, cd); } }
    }
    const plateSpan = (G, lod, X, h, za, zb, c) => { const f = h - 0.4; trackFloor(G, lod, X, f, RB.w, 2.6, za, zb, 3.4, c); for (const s of [-1, 1]) { const x = X + s * 2.6; G.box(x - 0.3, f - 2.3, za + 0.2, x + 0.3, f - 0.24, zb - 0.2, c, 63); if (!lod) { const k = Math.round((zb - za) / 1.7); for (let i = 0; i <= k; i++) { const z = lerp(za + 0.4, zb - 0.4, i / k); G.box(x + s * 0.3 - 0.12, f - 2.2, z - 0.05, x + s * 0.3 + 0.12, f - 0.3, z + 0.05, mulc(c, 1.12), 15); } } } };

    /** A pier of 1879: a long foot with round ends, a domed shoulder, the shaft, its cap; `y1` its top, `low` for the small ones in the meadow. */
    function oldPier(G, lod, X, z, y1, low) { const c = GRANIT, dk = mulc(c, 0.55), tr = mulc(c, 1.12); if (low) { ovalPier(G, lod, X, z, 4.6, [[-1.5, 2.5, dk], [4.6, 2.3], [5.0, 1.75]], c); ovalPier(G, lod, X, z, 3.9, [[4.6, 1.8], [y1 - 0.5, 1.6], [y1 - 0.45, 1.85, tr], [y1, 1.85, tr]], c); return; }
      ovalPier(G, lod, X, z, 10.2, [[-9, 5.4, COL.deep], [-0.3, 4.8, dk], [1.0, 4.5, dk], [1.05, 4.3], [5.4, 3.9], [6.0, 3.5], [6.4, 2.6]], c); ovalPier(G, lod, X, z, 5.8, [[5.6, 2.95], [y1 - 0.55, 2.7], [y1 - 0.5, 3.0, tr], [y1, 3.0, tr]], c); }
    /** One of the two of 1940: concrete, a block on steel piling, a narrow shaft. */
    function newPier(G, lod, X, z, y1, down) { const c = mulc(COL.conc, 0.62), pc = hex(0x2a2521); G.box(X - 6.4, 1.2, z - 2.6, X + 6.4, down ? 2.6 : 4.2, z + 2.6, c, 31); if (!down) G.box(X - 4.7, 4.2, z - 1.35, X + 4.7, y1 - 0.5, z + 1.35, c, 15); if (!down) G.box(X - 5.0, y1 - 0.5, z - 1.6, X + 5.0, y1, z + 1.6, mulc(c, 1.1), 63); if (lod > 1) { G.box(X - 7.2, -8, z - 3.4, X + 7.2, 1.3, z + 3.4, pc, 31); return; }
      G.box(X - 7.0, -8, z - 3.2, X + 7.0, 1.25, z + 3.2, mulc(pc, 0.7), 31); const k = lod ? 0.9 : 0.45; for (let x = -7; x <= 7; x += k) for (const s of [-1, 1]) G.box(X + x - 0.12, -8, z + s * 3.3 - 0.12, X + x + 0.12, 1.4, z + s * 3.3 + 0.12, pc, 31); for (let q = -3; q <= 3; q += k) for (const s of [-1, 1]) G.box(X + s * 7.1 - 0.12, -8, z + q - 0.12, X + s * 7.1 + 0.12, 1.4, z + q + 0.12, pc, 31); }
    /** CUYPERS' BRIDGEHEAD: the wall that takes the last truss, a block each side of the tracks, its round tower toward the river. */
    function cuypHead(G, lod, X, h, r) {
      const c = CUYP, tr = hex(0x85796a), f = h - 0.4, z0 = 688.2, z1 = 696.4, xi = 6.3, xo = 12.4, roof = f + 7.2, par = f + 8.1, key = 1711, foot = -1;
      G.box(X - xi - 0.2, foot, 689.7, X + xi + 0.2, h - 2.6, 697.5, c, 1 | 2 | 16); G.box(X - xi, h - 2.6, 691.6, X + xi, f - 0.06, 697.5, mulc(tr, 0.8), 2 | 16); for (const s of [-1, 1]) G.box(X + s * RB.ax - 0.8, h - 2.6, 690, X + s * RB.ax + 0.8, h - 2.05, 691.4, IROND, 31); G.plain(() => { G.box(X - xi, h - 2.95, 689.5, X + xi, h - 2.6, 690.1, tr, 63); if (lod < 2) for (const y of [4.6, 8.8]) G.box(X - xi - 0.1, y, 689.56, X + xi + 0.1, y + 0.3, 689.8, tr, 1 | 2 | 16 | 32); });
      const slit = lod > 1 ? 0 : 2;
      for (const s of [-1, 1]) { const x0 = Math.min(X + s * xi, X + s * xo), x1 = Math.max(X + s * xi, X + s * xo), C = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
        for (let e = 0; e < 4; e++) { const a = C[e], b = C[(e + 1) % 4], river = e === 2, track = s > 0 ? e === 3 : e === 1; on(G, a, b, 0, L => {
            face(G, -L / 2, L / 2, foot, f - 0.5, null, 0, c); G.plain(() => { G.box(-L / 2 - 0.1, f - 0.55, -0.1, L / 2 + 0.1, f - 0.2, 0.14, tr, 1 | 4 | 8 | 16 | 32); if (lod < 2) for (const y of [4.6, 8.8]) G.box(-L / 2 - 0.08, y, -0.05, L / 2 + 0.08, y + 0.3, 0.12, tr, 1 | 4 | 8 | 16 | 32); });
            const T = { n: river ? 2 : track ? 2 : 3, w: 0.42, sill: 1.5, head: 3.0, top: 'flat', th: 0.6, col2: COL.dark, trim: tr, frame: 0.12 }; G.push(0, f - 0.2, 0); storey(G, L, 0, 3.7, slit ? Object.assign({}, T, e ? {} : { n: 2, w: 0.36 }) : { n: 0 }, 0, c, lod, r, key + e + s * 7); storey(G, L, 3.7, 7.0, slit ? Object.assign({}, T, { sill: 0.7, head: 2.2 }) : { n: 0 }, 0, c, lod, r, key + 20 + e + s * 7); G.pop();
            G.plain(() => { G.box(-L / 2 - 0.05, f + 3.4, -0.05, L / 2 + 0.05, f + 3.62, 0.09, tr, 1 | 4 | 8 | 16 | 32); }); if (!lod) for (let k = 0, n = Math.round(L / 0.8); k < n; k++) { const x = -L / 2 + (k + 0.5) * L / n; G.box(x - 0.16, roof - 0.75, 0, x + 0.16, roof - 0.05, 0.26, c, 1 | 4 | 8 | 32); }
            G.box(-L / 2 - 0.28, roof - 0.05, -0.35, L / 2 + 0.28, par - 0.5, 0.28, c, 63); merlons(G, L, par - 0.5, 0.28, c, lod, null, 0, { ruin: 0, seed: 1 }, key + 40 + e); }); }
        G.box(x0 + 0.2, roof - 0.3, z0 + 0.2, x1 - 0.2, roof, z1 - 0.2, mulc(COL.concD, 0.55), 16);
        // the way in from the track, at the back
        on(G, C[0], C[1], f, L => G.plain(() => { const d = 0; G.quad([d - 0.55, 0, 0.03], [d + 0.55, 0, 0.03], [d + 0.55, 2.1, 0.03], [d - 0.55, 2.1, 0.03], COL.dark); G.box(d - 0.75, 2.1, -0.05, d + 0.75, 2.4, 0.09, tr, 63); }));
        // the tower: cut down to the level of the roof, a ring of brick round its platform
        const tx = X + s * 12.1, tz = 688.8, R = 2.0, n = lod > 1 ? 8 : lod ? 12 : 20; G.frustum(tx, tz, foot, roof + 0.1, R * 1.06, R, n, c, 0); G.frustum(tx, tz, roof - 0.5, roof + 0.05, R, R + 0.3, n, c, 0); G.frustum(tx, tz, roof + 0.05, par - 0.5, R + 0.3, R + 0.3, n, c, 0); { const m = Math.max(5, n / 2); for (let i = 0; i < m; i++) { const q = i / m * TAU; G.push(tx + Math.cos(q) * (R + 0.06), 0, tz + Math.sin(q) * (R + 0.06), -q + Math.PI / 2); G.box(-0.42, par - 0.55, -0.24, 0.42, par + 0.75, 0.24, c, 31); G.pop(); } }
        G.poly(Array.from({ length: n }, (_, i) => { const q = -i / n * TAU; return [tx + Math.cos(q) * (R + 0.1), par - 0.75, tz + Math.sin(q) * (R + 0.1)]; }), mulc(COL.concD, 0.5)); if (lod < 2) for (const y of [3.4, 8.4, f + 1.7, f + 4.6]) for (const q of [-1.571, s > 0 ? -0.4 : -2.74]) { G.push(tx + Math.cos(q) * R * 1.045, y, tz + Math.sin(q) * R * 1.045, Math.PI / 2 - q); G.plain(() => { G.box(-0.2, 0, -0.3, 0.2, 1.35, 0.03, COL.dark, 1); G.box(-0.32, -0.16, -0.3, 0.32, 0, 0.08, tr, 63); }); G.pop(); }
        G.frustum(X + s * 12.3, 696.1, foot, roof - 0.7, 1.1, 1.05, lod ? 7 : 12, c, 0); G.plain(() => G.frustum(X + s * 12.3, 696.1, roof - 0.7, roof + 0.7, 1.25, 0.05, lod ? 7 : 12, mulc(COL.slate, 0.8), 0)); }
      const wg = r.wing; if (wg) for (const side of wg) for (let i = 0; i < side.length - 1; i++) { const a = side[i], b = side[i + 1], y0 = Math.min(a.lo, b.lo) - 1.2, y1 = Math.min(h - 0.2, Math.max(a.hi, b.hi) + 0.9); if (y1 - y0 < 1.5) continue; const flip = b.x > a.x, A = flip ? [b.x, b.z] : [a.x, a.z], B = flip ? [a.x, a.z] : [b.x, b.z]; on(G, A, B, y0, L => { G.box(-L / 2 - 0.1, 0, -0.8, L / 2 + 0.1, y1 - y0, 0, c, 31); G.plain(() => G.box(-L / 2 - 0.15, y1 - y0 - 0.2, -0.95, L / 2 + 0.15, y1 - y0 + 0.08, 0.14, tr, 63)); }); }
    }
    /** THE TWO TRACKS over the bridge, on the lines the map's own tracks keep at both ends (metres off the west edge at z): ballast up to the
     *  level men walk on, sleepers near by, the rails 11 cm over them. */
    const LINES = [[[-8, 11.84], [120, 11.57], [290, 11.19], [450, 10.76], [620, 10.3], [697, 10.0]], [[-8, 7.9], [120, 7.59], [290, 7.15], [450, 6.75], [620, 6.32], [697, 6.0]]], TIE = hex(0x2b241e), RAILC = hex(0x5b4c42);
    const lineAt = (L, z) => { let i = 1; while (i < L.length - 1 && L[i][0] < z) i++; return lerp(L[i - 1][1], L[i][1], (z - L[i - 1][0]) / (L[i][0] - L[i - 1][0])); };
    function tracks(G, lod, h, za, zb) {
      const f = h - 0.4, y = h - 0.03, bal = mulc(COL.dust, 0.4), nk = G.nk, m = lod > 1 ? 1 : Math.max(1, Math.round((zb - za) / (lod ? 46 : 15))); G.nk = 0.5;
      for (const L of LINES) for (let i = 0; i < m; i++) { const a = lerp(za, zb, i / m), b = lerp(za, zb, (i + 1) / m), xa = lineAt(L, a), xb = lineAt(L, b), q = (s0, y0, s1, y1, c) => G.quad([xb + s0, y0, b], [xb + s1, y1, b], [xa + s1, y1, a], [xa + s0, y0, a], c);
        G.deck(() => { q(-1.5, y, 1.5, y, lod ? mulc(bal, 0.8) : bal); if (lod < 2) { q(-1.95, f, -1.5, y, mulc(bal, 0.8)); q(1.5, y, 1.95, f, mulc(bal, 0.8)); } if (!lod) for (let k = Math.ceil(a / 0.65); k * 0.65 < b; k++) { const z = k * 0.65, x = lineAt(L, z), t = mulc(TIE, 0.85 + hsh(k, 5, 1, 3) * 0.35); G.quad([x - 1.27, h, z + 0.13], [x + 1.27, h, z + 0.13], [x + 1.27, h, z - 0.13], [x - 1.27, h, z - 0.13], t); }
          if (lod < 2) for (const s of [-0.75, 0.75]) { const w = lod ? 0.06 : 0.036; q(s - w, h + 0.11, s + w, h + 0.11, RAILC); if (!lod) { q(s - w, h - 0.02, s - w, h + 0.11, mulc(RAILC, 0.6)); q(s + w, h + 0.11, s + w, h - 0.02, mulc(RAILC, 0.6)); } } }); }
      G.nk = nk;
    }
    function railParts(r) {
      const h = r.deck, X = 9, Z = RB.z, c = IRON, down = r.ruin > 0.5, over = [h - 2.4, h - 6.95];
      const approach = (i0, i1) => (G, lod) => { G.nk = 0.5; for (let i = i0; i < i1; i++) underTruss(G, lod, X, h, i ? Z[i] : 0.4, i === 4 ? Z[5] - 2.6 : Z[i + 1], c); G.nk = 1; for (let i = Math.max(1, i0); i < i1 + (i1 < 5 ? 1 : 0); i++) if (i !== i0 || i0 === 0) oldPier(G, lod, X, Z[i], over[1], true);
        if (!i0) { const st = GRANIT, tr = mulc(st, 1.12), f = h - 0.4; G.box(X - 7.4, -1, -8, X + 7.4, over[1], 1.4, st, 31); G.box(X - 7.4, over[1], -8, X + 7.4, f - 0.05, -0.1, st, 31); for (const s of [-1, 1]) { G.box(X + s * 7.6 - 1.3, f - 0.4, -7.6, X + s * 7.6 + 1.3, f + 1.7, -0.2, st, 31); G.box(X + s * 7.6 - 1.45, f + 1.7, -7.75, X + s * 7.6 + 1.45, f + 2.0, -0.05, tr, 63); } G.nk = 0.5; trackFloor(G, lod, X, f, RB.w, 2.7, -8, 0.4, 4, c); G.nk = 1; } tracks(G, lod, h, i0 ? Z[i0] : -8, Z[i1]); };
      const shoes = (G, z, ax) => G.plain(() => { for (const s of [-1, 1]) G.box(X + s * ax - 0.6, over[0], z - 0.7, X + s * ax + 0.6, over[0] + 0.45, z + 0.7, IROND, 31); });
      const river = z => (G, lod) => { oldPier(G, lod, X, z, over[0]); if (lod < 2) { if (z < 600) shoes(G, z + 1.6, RB.ax); shoes(G, z - 1.6, z < 300 ? 2.7 : RB.ax); } };
      return [['meadow 1', approach(0, 2)], ['meadow 2', (G, lod) => { approach(2, 5)(G, lod); const z = Z[5], st = GRANIT; G.box(X - 4.4, 5, z - 4.6, X + 4.4, over[1], z - 1.8, st, 31); }],
        ['truss north', (G, lod) => { G.nk = 0.5; oldTruss(G, lod, X, h, Z[5] - 0.2, Z[6], c); G.nk = 1; tracks(G, lod, h, Z[5], Z[6]); river(Z[5])(G, lod); river(Z[6])(G, lod); const st = GRANIT; for (const s of [-1, 1]) { G.box(X + s * 7.9 - 1.25, over[0], Z[5] - 1.5, X + s * 7.9 + 1.25, h + 1.8, Z[5] + 1.5, st, 31); G.box(X + s * 7.9 - 1.4, h + 1.8, Z[5] - 1.65, X + s * 7.9 + 1.4, h + 2.1, Z[5] + 1.65, mulc(st, 1.12), 63); } }],
        ['middle', (G, lod) => { tracks(G, lod, h, Z[6], down ? Z[7] : Z[9]); G.nk = 0.5; plateSpan(G, lod, X, h, Z[6], Z[7], c); if (!down) { bow1940(G, lod, X, h, Z[7], Z[8], mulc(c, 1.12)); plateSpan(G, lod, X, h, Z[8], Z[9], c); } else { const q = Math.asin((h - 0.6) / 80), C = Math.cos(q), s = Math.sin(q); G.frame([0, h - 2.1, Z[7]], [1, 0, 0], [0, C, s], [0, -s, C]); bow1940(G, lod, X, 2.1, 0.8, Z[8] - Z[7] + 0.8, mulc(c, 1.12)); G.pop(); G.frame([0, h - 2.4, Z[9]], [1, 0, 0], [0, 0.72, -0.694], [0, 0.694, 0.72]); plateSpan(G, lod, X, 2.4, Z[8] - Z[9] + 4, -1.2, c); G.pop(); } G.nk = 1; newPier(G, lod, X, Z[7], over[0]); newPier(G, lod, X, Z[8], over[0], down); }],
        ['truss south', (G, lod) => { G.nk = 0.5; oldTruss(G, lod, X, h, Z[9], Z[10] + 1.4, c); G.nk = 1; tracks(G, lod, h, Z[9], 697); river(Z[9])(G, lod); }],
        ['bridgehead', (G, lod) => cuypHead(G, lod, X, h, r)]];
    }
    /** The water's level, the rails' height over it, the bank along the two walls that run down from the towers to the quay. */
    function railSeat(r, T) {
      if (r.deckH === undefined) r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : r.baseH; r.baseY = T.waterY === undefined ? 0 : T.waterY; r.deck = Math.max(9, (r.deckH * HSCALE - r.baseY) / U); if (r.drawOnly) turnedDeck(r);
      const th = r.turn ? -r.turn * Math.PI / 180 : (r.rot & 3) * Math.PI / 2, C = Math.cos(th), s = Math.sin(th), g = (x, z) => { const a = (x - 9) * U, b = (z - 345) * U, X = r.mid[0] + a * C - b * s, Z = r.mid[1] + a * s + b * C; return ((L122.groundAt ? L122.groundAt(T, X, Z) : T.heightAt(X, Z)) - r.baseY) / U; };
      r.wing = [-1, 1].map(k => { const out = []; for (let i = 0; i <= 4; i++) { const x = 9 + k * (13.4 + i * 3.4), z = 689.6 + i * 3.1; let lo = 1e9, hi = -1e9; for (let j = 0; j < 8; j++) { const q = j / 8 * TAU, v = g(x + Math.cos(q) * 3, z + Math.sin(q) * 3); lo = Math.min(lo, v); hi = Math.max(hi, v); } out.push({ x, z, lo, hi }); } return out; });
    }
    L122.define('nijmegen_railbridge', {
      name: 'The railway bridge, Nijmegen', city: 'nijmegen', w: 3, d: 115, h: 24, ruin: 0, bridge: true, fig: { spans: '5 x 58 m, then 138, 126 (20 + 78 + 28) and 136 m', truss: 'upper chord 18 m over the rails, estimated from the photograph of 30 September 1944', opened: 1879, src: 'the RAF\'s vertical of 19 September 1944, IWM B 10435, AHN: .claude/wip122/landmarks2/NOTES.md' },
      lay: (S, r) => { const T = S.terrain, hN = q => T.height(clamp(q[0], 0, GRID - 1), clamp(q[1], 0, GRID - 1)); r.deckH = r.opts.deckH !== undefined ? +r.opts.deckH : Math.max(hN(cellOf(r, 1, -1)), hN(cellOf(r, 1, 115))); layDeck(S, r, 0, 2, 0, 114, 'z'); r.baseY = 0; r.deck = 12; },
      seat: railSeat, parts: railParts, lodAt: [0, 16, 64], deckSides: true,
    });

    // ST STEPHEN'S, NIJMEGEN: a hall church on the highest ground of the lower town. Local x 0 the west front .. 80 the apse, z 24 the axis
    // (z down is south). Plan: W. J. Berghuis' survey; every height of the tower: A. W. Jansz' drawing of 3 May 1944 (walk 36.9 m, tip
    // 65.65); roofs: AHN. Under fire on 22 February 1944: the tower stands as an open stump of 28.6 m, two piers of its bell storey left
    // at the north-west corner; the south aisle is a bank of brick; the nave has lost its roof next to the tower (to x 18), the north aisle its
    // western 13 m (sky over its west wall on the photograph of March 1944); the rest keeps its slates (the RAF's vertical of 19 September). That is `ruin` over 0.25; 0 is the church as it was. The aisles are
    // 1.5 to 2.5 m wider here than in truth (cells of 6 m), the transept's length and the bays are true.
    const svOpen = (u, v) => u < 4 && v > 4 && v < 7 || u === 2 && v > 2 || u < 2 && (v === 1 || v === 2);
    const SV = { eave: 16.5, ridge: 25, t: 0.38, th: 0.95, cx: 66.4, cz: 23.4, R: 13.3 }, stDown = r => r.ruin > 0.25, GO = (s, w, y0, y1) => ({ s, w, y0, y1, top: 'point' });
    /** The openings of an outer wall, in metres over the floor, by its cell and side. */
    function stWin(u, v, e) {
      if (u === 0 && e === 3) return v === 4 ? [{ s: 0, w: 3.0, y0: 0, y1: 4.2, top: 'point', foot: 0 }, GO(0, 2.5, 5.7, 10.3)] : v === 3 ? [{ s: 0, w: 0.5, y0: 9.9, y1: 11.3, top: 'flat' }] : v === 2 ? [GO(-0.8, 1.7, 7.4, 12.0)] : v === 5 ? [GO(0.8, 1.7, 7.4, 12.0)] : [];
      if (v === 1 && e === 0) return u === 3 ? [{ s: 0, w: 1.4, y0: 0, y1: 2.7, top: 'seg', foot: 0 }, GO(0, 2.7, 6.0, 14.6)] : u < 4 || u > 7 ? [GO(0, 2.9, 5.0, 14.7)] : [];
      if (v === 0 && e === 0) return u === 5 || u === 6 ? [GO(u === 5 ? 0.3 : -0.3, 4.2, 4.8, 16.1)] : [GO(0, 2.9, 5.0, 14.8)];
      if (v === 7 && e === 2) return u === 5 || u === 6 ? [{ s: u === 5 ? 0.5 : -0.5, w: 3.0, y0: 0, y1: 4.4, top: 'point', foot: 0 }, GO(u === 5 ? 0.3 : -0.3, 4.2, 12.4, 16.1)] : [GO(0, 2.9, 5.0, 14.8)];
      if ((v === 0 || v === 7) && (e === 1 || e === 3)) return [GO(0, 2.7, 5.0, 14.6)]; if (u === 10 && v === 1 && e === 1) return [GO(0.7, 1.9, 5.4, 13.6)];
      if (v === 6 && u < 4 && e === 2) return u === 3 ? [{ s: 0, w: 1.4, y0: 0, y1: 2.7, top: 'seg', foot: 0 }, GO(0, 2.7, 6.0, 14.6)] : [GO(0, 2.9, 5.0, 14.7)];
      if (v === 6 && u > 7) return e === 1 ? [{ s: 0, w: 1.1, y0: 0, y1: 2.3, top: 'flat', foot: 0 }, { s: 0, w: 1.1, y0: 4.0, y1: 5.3, top: 'flat' }] : [-1.5, 1.5].reduce((a, s) => a.concat([{ s, w: 1.12, y0: 1.06, y1: 2.25, top: 'flat' }, { s, w: 1.12, y0: 4.06, y1: 5.25, top: 'flat' }]), []);
      return [];
    }
    const stKind = (u, v, e, L) => v === 6 && u > 7 && L < 2 ? K_WINDOW : L && stWin(u, v, e).some(o => o.y0 < L * FL + 2 && o.y1 > L * FL + 1 && o.y0 > 0) ? K_WINDOW : K_SOLID;
    /** Stone in an opening's piece: mullions and, where the arch is, its tracery; what glass the raid left. */
    function stTracery(G, q, t, lod, M, r, id) {
      if (lod > 1 || !q.of || q.of.w < 1.6 || q.of.y0 < 1) return; const o = q.of, n = o.w > 3.5 ? 4 : o.w > 2.2 ? 3 : 2, c = M.trim, top = o.y1 - o.w * 0.866, L = q.L * FL; G.plain(() => { for (let i = 1; i < n; i++) { const s = o.s - o.w / 2 + o.w * i / n, y1 = Math.min(q.y1, top + 0.1 - L); if (y1 > q.y0) G.box(s - 0.08, q.y0, t - 0.5, s + 0.08, y1, t - 0.26, c, 15); }
        if (!lod && !q.hi) for (let i = 0; i < n; i++) headRib(G, o.s - o.w / 2 + o.w * (i + 0.5) / n, top - L, o.w / n - 0.1, 0.07, t - 0.34, c, 4); if (!q.hi && !lod) circle(G, o.s, top - L + o.w * 0.42, o.w * 0.17, 0.08, t - 0.34, c, 9);
        if (!lod && hsh(id, 5, 3, r.seed) < (r.ruin > 0.25 ? 0.3 : 1)) { for (let i = 0; i < n; i++) if (hsh(id, i, 4, r.seed) < (r.ruin > 0.25 ? 0.5 : 1)) { const a = o.s - o.w / 2 + o.w * i / n + 0.08, b = a + o.w / n - 0.16, y1 = Math.min(q.y1, top - L); if (y1 > q.y0 + 0.1) G.quad([a, q.y0, t - 0.4], [b, q.y0, t - 0.4], [b, y1, t - 0.4], [a, y1, t - 0.4], COL.glass); } } });
    }
    function stSkin(G, p, lod, M) {
      if (p.u >= 11) return; const k = p.L * FL, all = stWin(p.u, p.v, p.e), ops = parts(all, p.L).map(q => Object.assign(q, { L: p.L })), an = p.v === 6 && p.u > 7, t = SV.t, c = an ? mulc(M.wall, 1.1) : M.wall;
      const whole = panel(G, p, { col: c, ic: M.inner, t0: t - SV.th, t1: t, ce: t, ops, plainIn: 1, ragged: false }, lod); if (p.kind === K_RUBBLE) return; const bnd = (y, h, d, col) => { if (y < k || y + h > k + FL) return; const x0 = -3 - (p.cm ? t + d : 0), x1 = 3 + (p.cp ? t + d : 0); for (const s of ops.length && ops.some(o => o.y0 < y - k + h && o.y1 > y - k) ? [[x0, Math.min(...ops.map(o => o.s - o.w / 2))], [Math.max(...ops.map(o => o.s + o.w / 2)), x1]] : [[x0, x1]]) if (s[1] - s[0] > 0.2) G.box(s[0], y - k, t, s[1], y - k + h, t + d, col, 1 | 4 | 8 | 16 | 32); };
      if (!(p.holes & 15)) { bnd(0, 0.7, 0.2, mulc(M.trim, 0.8)); if (!an) bnd(2.72, 0.25, 0.14, M.trim); } if (an) { if (p.L === 1) bnd(5.7, 0.28, 0.16, M.trim); }
      if (!whole || lod > 1) return; for (const q of ops) { stTracery(G, q, t, lod, M, p.r, p.u * 31 + p.v * 7 + p.e); if (!lod && q.of.y0 > 1) { if (!q.lo) G.quad([q.s - q.w / 2, q.y0 + 0.02, t], [q.s + q.w / 2, q.y0 + 0.02, t], [q.s + q.w / 2, q.y0 + 0.4, t - 0.4], [q.s - q.w / 2, q.y0 + 0.4, t - 0.4], M.trim); if (q.w > 1.3) for (const s of [-1, 1]) for (let y = Math.ceil((q.y0 + k) / 0.9) * 0.9 - k; y < Math.min(q.y1, FL) - 0.3; y += 0.9) G.quad([q.s + s * (q.w / 2 + 0.2) - 0.2, y, t + 0.012], [q.s + s * (q.w / 2 + 0.2) + 0.2, y, t + 0.012], [q.s + s * (q.w / 2 + 0.2) + 0.2, y + 0.34, t + 0.012], [q.s + s * (q.w / 2 + 0.2) - 0.2, y + 0.34, t + 0.012], M.trim); } }
      // the three doorways: moulded, and over the west one the stone frame that takes in the window
      if (!p.L && !p.holes) { const d = all.find(o => o.y0 < 0.1); if (d && d.w > 2) { const W = p.u === 0; for (const q of W ? [[3.9, 11.4, 0.22, 0.3], [3.3, 4.5, 0.18, 0.2]] : [[3.4, 4.8, 0.2, 0.26]]) hood(G, { s: d.s, w: q[0], y0: 0, y1: q[1], top: 'point' }, q[2], t, q[3], M.trim, lod ? 5 : 10); if (W) G.box(-1.9, 4.6, t, 1.9, 5.5, t + 0.12, M.trim, 1 | 4 | 8 | 16 | 32); G.box(d.s - 2.2, -0.2, t, d.s + 2.2, 0.14, t + 1.3, mulc(M.trim, 0.8), 31); } }
      if (p.r.ruin > 0.12 && !an) scars(G, 6, FL - 0.3, t + 0.012, 2 + (p.r.ruin * 4 | 0), p.seed, mulc(M.wall, 1.35), 0.15, ops.length ? 2.3 : 0);
    }
    /** 12 m to the eaves at 16.5: the heads of the windows, the string course, a moulded cornice. */
    function stAbove(G, p, lod, M) {
      if (p.u >= 11 || p.c !== 'N') return; const H = SV.eave - 12, t = SV.t, a = -3 - (p.cm ? t : 0), b = 3 + (p.cp ? t : 0), ops = stWin(p.u, p.v, p.e).filter(o => o.y1 > 12.05).map(o => ({ s: o.s, w: o.w, y0: Math.max(0.0001, o.y0 - 12), y1: o.y1 - 12, top: 'point', of: o, L: 4, lo: o.y0 < 12 })); G.push(0, FL, 0);
      if (lod > 1) { G.quad([a, 0, t], [b, 0, t], [b, H, t], [a, H, t], M.wall); for (const o of ops) G.tri([o.s - o.w / 2, 0, t + 0.04], [o.s + o.w / 2, 0, t + 0.04], [o.s, o.y1, t + 0.04], COL.glass); G.quad([3, 0, t - SV.th], [-3, 0, t - SV.th], [-3, H, t - SV.th], [3, H, t - SV.th], M.inner); }
      else { face(G, a, b, 0, H, ops, t, M.wall, false, lod ? 5 : 9); G.nk = 0.5; face(G, -3, 3, 0, H, ops, t - SV.th, M.inner, true, lod ? 5 : 9); G.nk = 1; for (const o of ops) { jambs(G, Object.assign({}, o, { hi: false }), t - SV.th, t, mulc(M.wall, 0.8), 9); stTracery(G, o, t, lod, M, p.r, p.u * 31 + p.v * 7 + p.e); if (!lod) hood(G, { s: o.s, w: o.w, y0: 0, y1: o.y1, top: 'point' }, 0.2, t, 0.08, M.trim, 9, false); } }
      G.box(a - 0.1, H - 0.42, t, b + 0.1, H, t + 0.3, M.trim, 1 | 4 | 8 | 16 | 32); G.pop();
    }
    /** The tower from 12 m up: string courses at 14.5, 21.2 and 28.6 m, two storeys of blind niches, the bell storey, the Renaissance top. */
    function stTower(G, lod, r, M) {
      const down = stDown(r), c = M.wall, tr = M.trim, qn = mulc(tr, 0.66), X = 6, Z = 24, W = 5.75, W0 = 6.38, n = lod ? 4 : 8, ty = down ? 28.6 : 36.9;
      for (let e = 0; e < 4; e++) { G.push(X, 0, Z, e * Math.PI / 2); const out = e === 3;   // (yaw 0 looks south, 1 east, 2 north, 3 west)
        G.quad([-W0, 11.95, W0], [W0, 11.95, W0], [W0, 14.5, W0], [-W0, 14.5, W0], c); if (lod < 2) G.box(-W0 - 0.12, 14.3, W0 - 0.1, W0 + 0.12, 14.62, W0 + 0.16, tr, 1 | 4 | 8 | 16 | 32); G.quad([-W0, 14.6, W0], [W0, 14.6, W0], [W, 15.1, W], [-W, 15.1, W], mulc(tr, 0.85));
        for (const s of [[15.1, 21.2, 15.4, 20.5, 1.45, 0.45], [21.5, 28.6, 21.9, 27.9, 1.55, 0.45]].concat(down ? [] : [[28.9, 36.6, 30.3, 35.8, 1.75, 1]])) { const N = [-3.1, 0, 3.1].map(x => GO(x, s[4], s[2], s[3]));
          if (lod > 1) { G.quad([-W, s[0], W], [W, s[0], W], [W, s[1], W], [-W, s[1], W], c); for (const o of N) G.quad([o.s - o.w / 2, o.y0, W + 0.04], [o.s + o.w / 2, o.y0, W + 0.04], [o.s + o.w / 2, o.y1 - 0.5, W + 0.04], [o.s - o.w / 2, o.y1 - 0.5, W + 0.04], s[5] > 0.9 ? COL.dark : mulc(c, 0.62)); }
          else { face(G, -W, W, s[0], s[1], N, W, c, false, n); for (const o of N) { reveal(G, o, W - s[5], W, mulc(c, 0.75), n); if (s[5] < 0.9) face(G, o.s - o.w / 2 - 0.05, o.s + o.w / 2 + 0.05, o.y0 - 0.05, o.y1 + 0.05, null, W - s[5], mulc(c, 0.9)); else louvres2(G, o, W - 0.3, M); if (!lod) hood(G, o, 0.16, W, 0.07, tr, n, false); if (!lod && !o.s && s[5] < 0.9) G.plain(() => G.quad([-0.22, o.y0 + 0.5, W - s[5] + 0.02], [0.22, o.y0 + 0.5, W - s[5] + 0.02], [0.22, o.y1 - 1.2, W - s[5] + 0.02], [-0.22, o.y1 - 1.2, W - s[5] + 0.02], COL.dark)); G.quad([o.s - o.w / 2, o.y0, W], [o.s + o.w / 2, o.y0, W], [o.s + o.w / 2, o.y0 + 0.5, W - s[5] + 0.02], [o.s - o.w / 2, o.y0 + 0.5, W - s[5] + 0.02], tr); } }
          G.box(-W - 0.16, s[1] - 0.05, W - 0.1, W + 0.16, s[1] + 0.32, W + 0.24, tr, 1 | 4 | 8 | 16 | 32);
          if (!lod) { G.plain(() => { for (const x of [-4.95, -1.55, 1.55, 4.95]) { const y = s[3] - 0.9; for (const q of [[0, -1.1, 0, 0], [0, 0, -0.32, 0.45], [0, 0, 0.32, 0.45]]) G.bar([x + q[0], y + q[1], W + 0.05], [x + q[2], y + q[3], W + 0.05], 0.09, 0.07, COL.iron); } }); for (const k of [-1, 1]) for (let y = s[0] + 0.3, i = 0; y < s[1] - 0.6; y += 0.85, i++) { const w = i & 1 ? 0.75 : 0.45, a = k > 0 ? W - w : -W, b = k > 0 ? W : -W + w; G.quad([a, y, W + 0.012], [b, y, W + 0.012], [b, y + 0.42, W + 0.012], [a, y + 0.42, W + 0.012], qn); } } }
        // the prints of the south aisle's vaults on it, white, where the aisle was
        if (down && e === 0) G.plain(() => { const pl = M.inner, z = W0 + 0.05; G.quad([-W0, 11.9, z], [W0, 11.9, z], [W0, 14.3, z], [-W0, 14.3, z], pl);
          for (const q of [[-4.3, 18.8, 1.45], [1.15, 17.7, 1.3]]) { const x = q[0], w = q[2]; G.poly([[x - w, 14.64, W0 + 0.02], [x + w, 14.64, W0 + 0.02], [x + w * 0.72, 15.12, W + 0.03], [x - w * 0.72, 15.12, W + 0.03]], pl); G.poly([[x - w * 0.72, 15.12, W + 0.03], [x + w * 0.72, 15.12, W + 0.03], [x + w * 0.3, 16.6, W + 0.03], [x, q[1], W + 0.03], [x - w * 0.3, 16.6, W + 0.03]], pl); }
          // the arches of the aisle's two bays, a shaft between them, and brick where the plaster has come off
          if (lod < 2) { for (const x of [-3.05, 3.05]) circleArc(G, x, 9.2, 2.85, z + 0.02, mulc(tr, 0.8), lod ? 5 : 10); G.box(-0.28, 0, z - 0.05, 0.28, 9.6, z + 0.34, mulc(tr, 0.85), 13); for (let i = 0; i < 34; i++) { const w = 0.16 + Math.pow(hsh(i, 3, 737, 5), 2) * 0.75, h = w * (0.5 + hsh(i, 4, 737, 5) * 0.7), x = -5.4 + hsh(i, 1, 737, 5) * 10.8, y = 1 + hsh(i, 2, 737, 5) * 12; G.poly(Array.from({ length: 9 }, (_, k) => { const a = k / 9 * TAU, q = 0.55 + hsh(i, k, 738, 5) * 0.6; return [x + Math.cos(a) * w * q, y + Math.sin(a) * h * q, z + 0.012]; }), i % 3 ? mulc(c, 0.9) : mulc(M.inner, 0.62)); } } });
        if (down) { G.quad([W - 0.95, 23, W - 0.95], [-W + 0.95, 23, W - 0.95], [-W + 0.95, 28.85, W - 0.95], [W - 0.95, 28.85, W - 0.95], mulc(M.inner, 0.62)); G.quad([-W, 28.85, W], [W, 28.85, W], [W - 0.95, 28.85, W - 0.95], [-W + 0.95, 28.85, W - 0.95], mulc(c, 1.15)); broken(G, W * 2, 28.85, W, 0.95, out ? 1.4 : 1.8, c, lod, r, 731 + e, out ? u => u < 0.55 ? 0 : 1 : e === 0 ? u => 1 - u : e === 1 ? u => u : null); }
        G.pop(); }
      if (down) { G.box(-0.38, -0.3, 29.2, 0.75, 14.3, 30.42, c, 15); for (let y = 0.4; lod < 2 && y < 13.8; y += 0.9) G.box(-0.4, y, 29.8, 0.35, y + 0.42, 30.44, qn, 9); }
      if (down) { G.quad([X - 5, 23.2, Z + 5], [X + 5, 23.2, Z + 5], [X + 5, 23.2, Z - 5], [X - 5, 23.2, Z - 5], mulc(M.rubble, 0.6));
        // two piers of the bell storey at the north-west corner; the timber of the fallen top across the south-east
        const s = [[X - W, Z - W, X - W + 1.0, Z - W + 2.15, 35.4], [X - W, Z - W + 3.9, X - W + 1.0, Z - W + 5.85, 34.8]]; for (const q of s) { G.box(q[0], 28.8, q[1], q[2], q[4] - 0.6, q[3], c, 15); G.box(q[0], q[4] - 0.6, q[1], q[2], q[4], q[3] - 0.7, c, 31); } G.box(X - W, 28.8, Z - W + 2.15, X - W + 1.0, 30.2, Z - W + 3.9, c, 31); G.box(X - W, 28.8, Z - W, X - W + 2.2, 31.2, Z - W + 1.0, c, 31);
        if (lod < 2) { heap(G, X, 23.2, Z, 4.2, 3.2, M.rubble, 741); for (let i = 0; i < (lod ? 9 : 22); i++) { const a = hsh(i, 1, 742, 5) * 1.5 - 0.35, L = 2.6 + hsh(i, 2, 742, 5) * 3.4, y = 27.6 + hsh(i, 3, 742, 5) * 2.8, x = X + 0.5 + hsh(i, 4, 742, 5) * 4.6, z = Z + 1 + hsh(i, 5, 742, 5) * 4; G.bar([x - Math.cos(a) * L / 2, y - 0.5 + hsh(i, 6, 742, 5), z - Math.sin(a) * L / 2], [x + Math.cos(a) * L / 2, y + hsh(i, 7, 742, 5) * 1.4, z + Math.sin(a) * L / 2], 0.24, 0.28, mulc(COL.woodD, 0.7)); } } return; }
      // the walk, the octagon with its clock faces, the dome, the lantern of the carillon, the pear
      G.box(X - 6.2, 36.7, Z - 6.2, X + 6.2, 37.05, Z + 6.2, tr, 63); const B = [[-6, -6], [6, -6], [6, 6], [-6, 6]]; for (let i = 0; i < 4; i++) balustrade(G, [X + B[(i + 1) & 3][0], Z + B[(i + 1) & 3][1]], [X + B[i][0], Z + B[i][1]], 37.05, 1.3, tr, lod); if (lod < 2) for (const q of B) { G.box(X + q[0] - 0.3, 37.05, Z + q[1] - 0.3, X + q[0] + 0.3, 38.6, Z + q[1] + 0.3, tr, 31); G.frustum(X + q[0], Z + q[1], 38.6, 41.4, 0.26, 0.05, 4, tr, Math.PI / 4); }
      const ph = Math.PI / 8, ld = mulc(COL.lead, 0.85); G.frustum(X, Z, 37, 44.0, 4.35, 4.35, 8, mulc(tr, 0.92), ph); G.frustum(X, Z, 44.0, 44.6, 4.35, 4.75, 8, tr, ph); G.plain(() => G.lathe(X, Z, [[4.7, 44.6], [4.35, 45.8], [3.5, 47.1], [2.9, 47.6]], 8, ld, ph)); for (let e = 0; e < 4; e++) { G.push(X, 0, Z, e * Math.PI / 2); const z = 4.35 * Math.cos(ph) + 0.03; G.plain(() => { const m = lod ? 8 : 20, p = Array.from({ length: m }, (_, i) => [Math.cos(i / m * TAU) * 1.55, 40.7 + Math.sin(i / m * TAU) * 1.55, z]); G.poly(p, COL.dark); if (!lod) { circle(G, 0, 40.7, 1.6, 0.1, z + 0.03, hex(0xb08a3a), 20); G.bar([0, 40.7, z + 0.05], [0.5, 41.7, z + 0.05], 0.1, 0.04, hex(0xb08a3a)); G.bar([0, 40.7, z + 0.05], [-0.7, 41.1, z + 0.05], 0.1, 0.04, hex(0xb08a3a)); } }); G.pop(); }
      G.frustum(X, Z, 47.4, 47.75, 3.1, 3.1, 8, tr, ph, 3); for (let i = 0; i < 8; i++) { const a = ph + i / 8 * TAU; G.box(X + Math.cos(a) * 2.1 - 0.2, 47.7, Z + Math.sin(a) * 2.1 - 0.2, X + Math.cos(a) * 2.1 + 0.2, 51.6, Z + Math.sin(a) * 2.1 + 0.2, tr, 15); } if (lod < 2) for (let i = 0; i < 9; i++) G.frustum(X + ((i % 3) - 1) * 1.0, Z + (((i / 3) | 0) - 1) * 1.0, 49.4, 50.3, 0.42, 0.2, 7, mulc(COL.copper, 0.7), 0, 3);
      G.frustum(X, Z, 51.5, 52, 2.5, 2.7, 8, tr, ph, 3); G.plain(() => { G.lathe(X, Z, [[2.6, 52], [2.0, 53.2], [1.2, 54.6], [1.15, 56.2]], 8, ld, ph); G.lathe(X, Z, [[1.15, 56.2], [1.95, 57.3], [2.05, 58.3], [1.5, 59.6], [0.55, 60.9], [0.16, 62.4]], lod ? 8 : 14, ld); }); G.bar([X, 62.2, Z], [X, 65.6, Z], 0.12, 0.12, COL.iron); if (lod < 2) { G.bar([X, 63.6, Z - 0.8], [X, 63.6, Z + 0.8], 0.09, 0.09, COL.iron); G.sheet([[X, 65.0, Z - 0.2], [X, 65.1, Z + 0.7], [X, 65.65, Z + 0.5], [X, 65.5, Z - 0.3]], hex(0xb08a3a)); }
    }
    /** The rib of a pointed wall arch, half a span `h` wide, springing at y. */
    function circleArc(G, s, y, h, t, col, n) { const R = h * 2, a1 = Math.acos(0.5); for (const q of [-1, 1]) for (let i = 0; i < n; i++) { const a = i / n * a1, b = (i + 1) / n * a1, p = (u, v) => [s + q * (h - R + Math.cos(u) * (R + v)), y + Math.sin(u) * (R + v), t], P = [p(a, -0.13), p(a, 0.13), p(b, 0.13), p(b, -0.13)]; G.poly(q > 0 ? P : P.reverse(), col); } }
    function louvres2(G, o, t, M) { G.plain(() => { for (let y = o.y0 + 0.3; y < o.y1 - 0.9; y += 0.8) G.obox([o.s, y + 0.2, t], [o.w / 2, 0.04, 0.42], 0, mulc(COL.wood, 0.7), 0.7); }); }
    /** THE ROOFS, the gables, the ring of chapels round the choir, the buttresses, the south porch, the inside. */
    function stParts(r, M) {
      const E = SV.eave - 0.1, R = SV.ridge, c = M.wall, tr = M.trim, sl = mulc(COL.slate, 0.95), down = stDown(r), bad = r.ruin > 0.8, P = (x, y, z) => [x, y, z], x0 = down ? 18.4 : 12, xn = down ? 13 : 0.2, up = f => { const [a, b, c] = f; return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0 ? f : f.length === 3 ? [b, a, c] : [b, a, f[3], c]; };
      const roofs = (G, lod) => {
        const F = [[P(x0, E, 29), P(31, E, 29), P(36, R, 24), P(x0, R, 24)], [P(31, E, 19), P(x0, E, 19), P(x0, R, 24), P(36, R, 24)], [P(31, E, 0.3), P(31, E, 19), P(36, R, 24), P(36, R, 0.3)], [P(41, E, 0.3), P(41, E, 19), P(36, R, 24), P(36, R, 0.3)], [P(31, E, 47.7), P(31, E, 29), P(36, R, 24), P(36, R, 47.7)], [P(41, E, 47.7), P(41, E, 29), P(36, R, 24), P(36, R, 47.7)], [P(41, E, 29), P(66.5, E, 29), P(66.5, R, 24), P(36, R, 24)], [P(66.5, E, 19), P(41, E, 19), P(36, R, 24), P(66.5, R, 24)]];
        for (const z of [[0.3, 20], [28, 47.7]]) for (const v of [[24, 27.5, 31], [41, 44.5, 48]]) F.push([P(v[0], E, z[0]), P(v[0], E, z[1]), P(v[1], 20.5, z[1]), P(v[1], 20.5, z[0])], [P(v[2], E, z[0]), P(v[2], E, z[1]), P(v[1], 20.5, z[1]), P(v[1], 20.5, z[0])]);
        const xh = down ? xn : 5; F.push([P(xn, E, 19), P(27.5, E, 19), P(27.5, 22, 13), P(xh, 22, 13)], [P(27.5, E, 6), P(xn, E, 6), P(xh, 22, 13), P(27.5, 22, 13)]); if (!down) F.push([P(xn, E, 6), P(xn, E, 19), P(xh, 22, 13)]);          // the north aisle, hipped to the west
        F.push([P(44.5, E, 19), P(66, E, 19), P(61.5, 22, 12.5), P(44.5, 22, 12.5)], [P(66, E, 6), P(44.5, E, 6), P(44.5, 22, 12.5), P(61.5, 22, 12.5)], [P(66, E, 19), P(66, E, 6), P(61.5, 22, 12.5)]);     // the choir's north side
        F.push([P(44.5, E, 36), P(66, E, 36), P(62.5, 20.5, 32.5), P(44.5, 20.5, 32.5)], [P(66, E, 29), P(44.5, E, 29), P(44.5, 20.5, 32.5), P(62.5, 20.5, 32.5)], [P(66, E, 36), P(66, E, 29), P(62.5, 20.5, 32.5)]);  // and its south
        F.push([P(47.8, 9.4, 42.6), P(66.6, 9.4, 42.6), P(66.6, 13, 36.3), P(47.8, 13, 36.3)]);                                                                                                                  // the sacristy
        const ap = arcPts(66.5, 24, 5.2, -Math.PI / 2, Math.PI / 2, 5); for (let i = 0; i < 5; i++) F.push([P(ap[i + 1][0], E, ap[i + 1][1]), P(ap[i][0], E, ap[i][1]), P(66.5, R, 24)]);
        const o = arcPts(SV.cx, SV.cz, SV.R - 0.1, -Math.PI / 2, Math.PI / 2, 7), q = arcPts(SV.cx, SV.cz, 5.4, -Math.PI / 2, Math.PI / 2, 7); for (let i = 0; i < 7; i++) { const A = o[i + 1], B = o[i], a = q[i + 1], b = q[i], m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], n = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; F.push([P(A[0], E, A[1]), P(a[0], E, a[1]), P(n[0], 20.4, n[1]), P(m[0], 19.6, m[1])], [P(B[0], E, B[1]), P(b[0], E, b[1]), P(n[0], 20.4, n[1]), P(m[0], 19.6, m[1])]); }
        if (!down) for (let i = 0; i < 4; i++) { const x = i * 6; F.push([P(x, E, 28), P(x, E, 41.8), P(x + 3, 20, 41.8), P(x + 3, 20, 28)], [P(x + 6, E, 28), P(x + 6, E, 41.8), P(x + 3, 20, 41.8), P(x + 3, 20, 28)]); }
        slopes(G, lod, r, F.map(up), sl, { key: 17, rows: 3, bay: 3.4, share: bad ? 0.75 : 0.16 }); const rd = mulc(sl, 0.8), rb = (a, b) => G.bar(a, b, 0.32, 0.26, rd); rb([x0, R, 24], [66.5, R, 24]); rb([36, R, 0.3], [36, R, 47.7]); if (lod < 2) { for (const z of [[0.3, 19], [29, 47.7]]) for (const x of [27.5, 44.5]) rb([x, 20.5, z[0]], [x, 20.5, z[1]]); rb([xh, 22, 13], [27.5, 22, 13]); rb([44.5, 22, 12.5], [61.5, 22, 12.5]); rb([44.5, 20.5, 32.5], [62.5, 20.5, 32.5]); }
        // over the crossing a slender turret; where the nave's roof ended: rafters, some hanging
        G.frustum(36, 24, R - 0.8, 28.4, 0.8, 0.75, 8, mulc(sl, 1.1), 0); G.frustum(36, 24, 28.4, 33, 1.0, 0.04, 8, sl, 0); if (down && lod < 2) { for (const q of [[18.1, 24, 5, 5, R, 0], [12.7, 13, 6, 7, 22, 9]]) for (let i = 0; i < 6; i++) { const x = q[0] - i * 0.85; for (const s of [-1, 1]) { const h = hsh(i + q[5], s + 2, 751, r.seed), k = i < 2 ? 1 : 0.25 + h * 0.75, w = s > 0 ? q[2] : q[3]; if (h < 0.25 && i > 1) continue; G.bar([x, E, q[1] + s * w], [x, lerp(E, q[4], k), q[1] + s * w * (1 - k)], 0.2, 0.24, COL.char); } } G.bar([12.6, E + 0.1, 19.2], [18.4, E + 0.1, 19.2], 0.26, 0.26, COL.char); }
        G.box(47.8, 6, 41.9, 66.6, 9.5, 42.45, mulc(c, 1.1), 1 | 2); on(G, [66.38, 42.4], [66.38, 36], 0, L => G.poly([[-L / 2, 6, 0], [L / 2, 6, 0], [L / 2, 13, 0], [-L / 2, 9.4, 0]], mulc(c, 1.1))); };
      const fronts = (G, lod) => {   // the transept's six gables, their buttresses and the two stair turrets
        for (const s of [-1, 1]) { const zf = s < 0 ? -SV.t : 48 + SV.t, at = (xa, xb, f) => on(G, s > 0 ? [xa, zf] : [xb, zf], s > 0 ? [xb, zf] : [xa, zf], 0, f);
          at(30.6, 41.4, L => { gableTop(G, L / 2, SV.eave, R + 0.9, 0, 0.7, c, lod, null, null); if (lod < 2) { for (const x of [-1.3, 1.3]) { const o = GO(x, 1.5, 18.0, 21.4 - Math.abs(x) * 0.3); G.poly(outline(o, 6).map(q => [q[0], q[1], 0.02]), mulc(c, 0.55)); if (!lod) hood(G, o, 0.14, 0, 0.06, tr, 6, false); } if (!lod) circle(G, 0, 22.7, 0.7, 0.12, 0.04, tr, 12); for (const k of [-1, 1]) G.bar([k * L / 2, SV.eave + 0.1, -0.35], [0, R + 1.05, -0.35], 0.95, 0.24, tr); finial(G, 0, R + 0.9, -0.35, 1.5, tr, lod); } });
          for (const q of [[24 - SV.t, 30.6], [41.4, 48 + SV.t]]) at(q[0], q[1], L => { gableTop(G, L / 2, SV.eave, 21.2, 0, 0.7, c, lod, null, null); if (lod < 2) { const o = GO(0, 1.3, 17.4, 19.6); G.poly(outline(o, 6).map(p => [p[0], p[1], 0.02]), mulc(c, 0.55)); for (const k of [-1, 1]) G.bar([k * L / 2, SV.eave + 0.1, -0.35], [0, 21.35, -0.35], 0.95, 0.22, tr); } });
          const yw = s > 0 ? 0 : Math.PI, bt = (x, w, d, h) => { G.push(x, 0, zf, yw); buttress(G, 0, w, -0.05, d, [h * 0.5, h], c, Math.max(1, lod)); G.pop(); }; bt(24.2, 1.2, 1.6, 15); bt(41.9, 1.2, 1.7, 17); bt(47.8, 1.2, 1.6, 15); bt(36, 1.0, 0.5, 15);
          const tz = zf + s * 0.5; G.frustum(30.2, tz, -0.5, 20.4, 1.7, 1.6, 8, c, Math.PI / 8); G.frustum(30.2, tz, 20.3, 20.7, 1.75, 1.85, 8, tr, Math.PI / 8); G.plain(() => G.frustum(30.2, tz, 20.7, 25.6, 1.95, 0.05, 8, sl, Math.PI / 8)); if (lod < 2) { for (const y of [2.72, 14.4]) G.frustum(30.2, tz, y, y + 0.25, 1.86, 1.86, 8, tr, Math.PI / 8); for (const y of [4.5, 9, 13]) G.plain(() => G.box(30.05, y, s > 0 ? tz : tz - 1.62, 30.35, y + 1.1, s > 0 ? tz + 1.62 : tz, COL.dark, s > 0 ? 1 : 2)); } }
        const bw = (x, z, yaw, d) => { G.push(x, 0, z, yaw); buttress(G, 0, 1.0, -0.05, d || 1.7, [8, 14.6], c, Math.max(1, lod)); G.pop(); }; for (const x of [6, 12, 18, 54, 60]) bw(x, 6 - SV.t, Math.PI); bw(-SV.t + 0.3, 6 - SV.t + 0.3, -Math.PI * 0.75, 2.2); bw(66 + SV.t - 0.3, 6 - SV.t + 0.3, Math.PI * 0.75, 2.0); if (!down) { for (const x of [6, 12, 18]) bw(x, 42 + SV.t, 0); bw(-SV.t + 0.3, 42 + SV.t - 0.3, -Math.PI / 4, 2.2);
          // the south aisle's four gables; the stair turret in the angle of the tower and that aisle (eaves 18.65 m, tip 23.55)
          for (let i = 0; i < 4; i++) on(G, [i * 6 - (i ? 0 : SV.t), 42 + SV.t], [i * 6 + 6, 42 + SV.t], 0, L => { gableTop(G, L / 2, SV.eave, 20.6, 0, 0.6, c, lod, null, null); if (lod < 2) { G.poly(outline(GO(0, 1.1, 17.3, 19.2), 6).map(q => [q[0], q[1], 0.02]), mulc(c, 0.55)); for (const k of [-1, 1]) G.bar([k * L / 2, SV.eave + 0.1, -0.3], [0, 20.75, -0.3], 0.85, 0.22, tr); } });
          G.frustum(1.5, 32.4, 11.5, 12.9, 0.3, 1.55, 8, c, Math.PI / 8); G.frustum(1.5, 32.4, 12.9, 18.4, 1.55, 1.55, 8, c, Math.PI / 8); G.frustum(1.5, 32.4, 18.4, 18.75, 1.6, 1.85, 8, tr, Math.PI / 8); G.plain(() => G.frustum(1.5, 32.4, 18.75, 23.55, 1.9, 0.05, 8, sl, Math.PI / 8)); }
        for (const z of [0.4, 47.6]) for (const s of [-1, 1]) { G.push(s < 0 ? 24 - SV.t : 48 + SV.t, 0, z + (z < 9 ? 0.4 : -0.4), s < 0 ? -Math.PI / 2 : Math.PI / 2); buttress(G, 0, 1.1, -0.05, 1.5, [8, 15], c, Math.max(1, lod)); G.pop(); } };
      const apse = (G, lod) => { const o = arcPts(SV.cx, SV.cz, SV.R, -Math.PI / 2, Math.PI / 2, 7); G.poly([[66, 0.03, o[0][1]]].concat(o.map(q => [q[0], 0.03, q[1]]), [[66, 0.03, o[7][1]]]), mulc(COL.concD, 0.66)); for (let i = 0; i < 7; i++) { const a = o[i + 1], b = o[i]; on(G, a, b, 0, L => { const o = GO(0, L * 0.5, 4.4, 14.4); if (lod > 1) bay(G, L, 0, SV.eave, o, 3, 0, c, lod, false); else { face(G, -L / 2, L / 2, 0, SV.eave, [o], 0, c, false, lod ? 4 : 8); reveal(G, o, -0.76, 0, mulc(c, 0.8), lod ? 4 : 8); tracery(G, o, 3, 0, tr, lod); if (!lod) { hood(G, o, 0.2, 0, 0.1, tr, 8, false); for (const k of [-1, 1]) for (let y = 4.6; y < 11.4; y += 0.9) G.quad([k * (o.w / 2 + 0.2) - 0.2, y, 0.012], [k * (o.w / 2 + 0.2) + 0.2, y, 0.012], [k * (o.w / 2 + 0.2) + 0.2, y + 0.34, 0.012], [k * (o.w / 2 + 0.2) - 0.2, y + 0.34, 0.012], tr); } } G.nk = 0.5; if (lod > 1) G.quad([L / 2, 0, -0.76], [-L / 2, 0, -0.76], [-L / 2, SV.eave, -0.76], [L / 2, SV.eave, -0.76], M.inner); else face(G, -L / 2, L / 2, 0, SV.eave, [o], -0.76, M.inner, true, lod ? 4 : 8); G.nk = 1; gableTop(G, L / 2, SV.eave, 19.9, 0, 0.6, c, lod, null, null); if (lod < 2) { for (const k of [-1, 1]) G.bar([k * L / 2, SV.eave + 0.1, -0.3], [0, 20.05, -0.3], 0.8, 0.2, tr); G.box(-L / 2, 0, 0, L / 2, 0.7, 0.2, mulc(tr, 0.8), 1 | 16); G.box(-L / 2, 2.72, 0, L / 2, 2.97, 0.14, tr, 1 | 16 | 32); G.box(-L / 2, SV.eave - 0.4, 0, L / 2, SV.eave, 0.26, tr, 1 | 16 | 32); if (!lod) finial(G, 0, 19.8, -0.3, 1.1, tr, lod); } }); }
        for (let i = 0; i <= 7; i++) { const a = -Math.PI / 2 + i / 7 * Math.PI; G.push(o[i][0], 0, o[i][1], Math.PI / 2 - a); buttress(G, 0, 0.95, -0.1, 1.9, [7, 13.2, 15.6], c, Math.max(1, lod)); if (lod < 2) fiale(G, 0, 14.8, 0.7, 0.6, 4.2, tr, Math.max(1, lod)); G.pop(); } };
      const porch = (G, lod) => { const Q = [[31.2, 48], [33.2, 53.4], [38.8, 53.4], [40.8, 48]], H = 11.2; for (let i = 0; i < 3; i++) on(G, Q[i], Q[i + 1], 0, L => { const o = GO(0, L * 0.6, 0, 7.6); o.foot = 0; if (lod > 1) { G.quad([-L / 2, 0, 0], [L / 2, 0, 0], [L / 2, H, 0], [-L / 2, H, 0], tr); G.quad([-o.w / 2, 0, 0.04], [o.w / 2, 0, 0.04], [o.w / 2, 5.6, 0.04], [-o.w / 2, 5.6, 0.04], COL.dark); } else { face(G, -L / 2, L / 2, 0, H, [o], 0, tr, false, 9); face(G, -L / 2, L / 2, 0, H, [o], -0.7, mulc(tr, 0.85), true, 9); reveal(G, o, -0.7, 0, mulc(tr, 0.8), 9); if (!lod) { hood(G, o, 0.26, 0, 0.2, mulc(tr, 1.1), 9); for (const k of [-1, 1]) { G.bar([k * o.w * 0.44, 6.2, 0.16], [0, 9.9, 0.16], 0.18, 0.18, mulc(tr, 1.1)); for (const x of [0.62, 0.86]) G.box(k * L / 2 * x - 0.06, 1.2, 0, k * L / 2 * x + 0.06, 9.6, 0.12, mulc(tr, 1.1), 13); } finial(G, 0, 9.8, 0.16, 1.4, mulc(tr, 1.1), lod); } parapet(G, [-L / 2, 0.05], [L / 2, 0.05], H, 1.1, tr, lod); } });
        if (lod < 2) for (const q of Q) { G.push(q[0], 0, Math.min(q[1], 53.4), 0); fiale(G, 0, 0, 0, 0.95, 15.2, tr, Math.max(1, lod)); G.pop(); } G.poly([Q[0], Q[1], Q[2], Q[3]].map(q => [q[0], H - 0.2, q[1]]), mulc(tr, 0.6)); G.poly([Q[0], Q[1], Q[2], Q[3]].map(q => [q[0], H - 0.5, q[1]]).reverse(), mulc(tr, 0.5)); };
      const inside = (G, lod) => { if (lod > 1) return; const pc = mulc(M.inner, 0.95), row = (a, b, n, both) => { on(G, a, b, 0, L => { const w = L / n, ops = Array.from({ length: n }, (_, i) => GO(-L / 2 + (i + 0.5) * w, w - 1.5, 8.6, 14.0)); G.nk = 0.5; for (const k of both ? [0, 1] : [0]) { G.push(0, 0, 0, k * Math.PI); face(G, -L / 2, L / 2, 8.6, SV.eave, ops, 0.4, pc, false, lod ? 3 : 6); if (!lod) for (const o of ops) reveal(G, Object.assign({}, o, { foot: 8.6 }), 0, 0.4, mulc(pc, 0.82), 6); G.pop(); } G.nk = 1; }); for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n), m = lod ? 5 : 10; G.frustum(x, z, 0, 0.7, 0.95, 0.85, m, tr); G.frustum(x, z, 0.7, 8.0, 0.62, 0.62, m, tr); G.frustum(x, z, 8.0, 8.7, 0.62, 1.0, m, mulc(tr, 1.08)); } };
        row([12.6, 19], [31, 19], 3, true); row([12.6, 29], [31, 29], 3, true); row([41, 19], [66.4, 19], 4, true); row([41, 29], [66.4, 29], 4, true); for (const x of [31, 41]) { row([x, 0.6], [x, 19], 3, true); row([x, 29], [x, 47.4], 3, true); } if (down) row([24, 30], [24, 42], 2, true);
        // vaults over what still has a roof, plaster; the choir's screen of light; the brick that came through in the nave
        const pl = mulc(M.inner, 0.72), n = lod ? 5 : 8, V = (hw, k) => { const t = -1 + 2 * k / n; return [t * hw, 13.4 + 3.6 * Math.pow(1 - Math.pow(Math.abs(t), 1.7), 0.72)]; }; G.plain(() => { const vault = (x, z, hw, len, along) => { for (let k = 0; k < n; k++) { const a = V(hw, k), b = V(hw, k + 1); if (along === 'x') G.quad([x, a[1], z + a[0]], [x + len, a[1], z + a[0]], [x + len, b[1], z + b[0]], [x, b[1], z + b[0]], pl); else G.quad([x + b[0], b[1], z], [x + b[0], b[1], z + len], [x + a[0], a[1], z + len], [x + a[0], a[1], z], pl); } }; vault(41, 24, 5, 26, 'x'); vault(36, 0.5, 5, 18.5, 'z'); vault(36, 29, 5, 18.6, 'z'); vault(31, 24, 5, 10, 'x'); vault(48, 12.5, 6.4, 17, 'x'); vault(down ? 18.6 : 12, 24, 5, down ? 12.4 : 19, 'x'); for (const x of [27.5, 44.5]) for (const z of [0.5, 29]) vault(x, z, 3.4, 18.5, 'z'); vault(down ? 13 : 0.5, 12.5, 6.4, down ? 11 : 23.5, 'x'); vault(48, 32.5, 3.4, 17.5, 'x'); });
        if (down) { bank(G, 1, 23, 42.4, 2.4, 1.9, M.rubble, 1763); for (let i = 0; i < 5; i++) heap(G, -0.1 + hsh(i, 1, 765, 3) * 0.8, 0, 32 + i * 2.2, 2.0, 1.2 + hsh(i, 2, 765, 3) * 0.6, M.rubble, 1764 + i); bank(G, 13.5, 17.5, 24, 2.6, 0.45, M.rubble, 1761); bank(G, 3, 21, 33.4, 2.7, 0.5, M.rubble, 1762); bank(G, 3, 21, 37.8, 2.7, 0.55, M.rubble, 1770); bank(G, 3, 10, 12.5, 2.6, 0.4, M.rubble, 1771); if (!lod) for (let i = 0; i < 16; i++) { const x = 5 + hsh(i, 1, 764, 3) * 16, z = 22 + hsh(i, 2, 764, 3) * 20, a = hsh(i, 3, 764, 3) * 3.1, w = z > 40; G.bar([x, 0.15 + hsh(i, 4, 764, 3) * 0.3, z], [x + Math.cos(a) * 4, w ? 1.6 : 0.35 + hsh(i, 5, 764, 3) * 0.4, z + Math.sin(a) * 4], 0.24, 0.28, COL.char); } } };
      return [['tower', (G, lod) => stTower(G, lod, r, M)], ['roofs', roofs], ['fronts', fronts], ['apse', apse], ['porch', porch], ['inside', inside]];
    }
    L122.define('st_steven', {
      name: "St. Stephen's, Nijmegen", city: 'nijmegen', w: 14, d: 9, h: 66, ruin: 0.6, fig: { tower: 65.65, stump: 28.6, ridge: 25, length: 80, transept: 49, src: 'A. W. Jansz, 3 May 1944 (tower); W. J. Berghuis (plan); AHN (roofs); the RAF\'s vertical of 19 September 1944: .claude/wip122/landmarks2/NOTES.md' },
      plan: ['....NNNN......', 'NNNNNNNNNNN...', 'NNNNNNNNNNNNN.', 'TTNNNNNNNNNNN.', 'TTNNNNNNNNNNN.', 'NNNNNNNNNNNN..', 'NNNNNNNNSSS...', '....NNNN......', '..............'], rooms: { N: 'H4', T: 'F4', S: 'F2' }, mat: 'brick', inner: 'stone', floor: 'stone', roofMat: 'tile',
      tall: (u, v, c, r) => c === 'T' ? (stDown(r) ? 28.6 : 45) : c === 'S' || (stDown(r) && svOpen(u, v)) ? 0 : v === 3 || v === 4 ? 22 : 19, roofless: (u, v, c, r) => stDown(r) && (c === 'T' || (c === 'N' && svOpen(u, v))),
      win: stKind, doors: [[0, 4, 3, 'arch'], [1, 3, 1, 'arch'], [1, 4, 1, 'arch'], [1, 3, 0, 'door'], [3, 1, 0, 'door'], [3, 6, 2, 'door'], [5, 7, 2, 'arch'], [6, 7, 2, 'arch'], [9, 5, 2, 'door'], [10, 6, 1, 'door']], ladders: [[0, 3, 0, 3, 0]], stairs: [[8, 6, 1]], war: { roof: 0.05, floor: 0.1, wall: 0.05, hole: 0.45 },
      // the south aisle of September 1944: its outer walls a bank of brick
      after: (S, r, A) => { if (!stDown(r)) return; const E = [[0, 5, 3], [0, 6, 3], [0, 6, 2], [1, 6, 2], [2, 6, 2], [3, 6, 2]]; for (const q of E) { for (let L = 1; L < 4; L++) A.wall(q[0], q[1], q[2], L, null); if (hsh(q[0], q[1] + q[2], 771, r.seed) < 0.35) A.wall(q[0], q[1], q[2], 0, null); else A.wall(q[0], q[1], q[2], 0, K_RUBBLE); } for (const q of [[1, 1, 0, 36], [6, 0, 0, 0], [4, 7, 3, 34], [7, 7, 1, 96], [2, 1, 0, 64], [9, 1, 0, 34], [0, 1, 3, 96]]) if (q[3]) A.hole(q[0], q[1], q[2], 0, q[3]); },
      pal: { wall: [0.262, 0.122, 0.068], inner: hex(0x857d6e), trim: hex(0x70685a), floor: COL.woodD, ground: mulc(COL.concD, 0.66), rubble: mixc(COL.brick, COL.dust, 0.35), joist: COL.char, frame: COL.iron, stair: COL.wood },
      skin: stSkin, above: stAbove, parts: stParts, roofCell: () => {}, ground: (u, v) => u >= 11 ? null : mulc(COL.concD, 0.66), inside: (G, p, lod, M) => wall(G, p, { col: M.inner, ic: M.inner, t0: -0.4, t1: 0.4, plain: 1 }, lod),
    });
    // ------------------------------------------------------------------------------------------- NIJMEGEN, the hill over the river
    // THE BELVEDERE: a tower of the town wall (1511), made a look-out in 1646-49: flat towards the town (local W), round towards the river,
    // an octagonal stair turret at the south end of the flat front, on top a terrace behind stone balustrades. It is 8.4 x 9 m, its roof edge
    // 10.6 m, the balustrade 11.7 and the turret's 16.3 over the path before the front (AHN heights; two photographs of the RCE of before
    // 1900). ONE cell of the wall grid, so everything stands at 0.85 of that: three storeys and the terrace, where a man looks over the rail.
    const BVO = [[-0.55, -0.55], [-0.55, 5.35], [0.65, 6.55], [3.55, 6.55], [4.0, 6.46], [5.1, 5.87], [5.51, 5.51], [6.28, 4.36], [6.55, 3], [6.28, 1.64], [5.51, 0.49], [4.36, -0.28], [3, -0.55]];
    const BVT = [[-0.55, 3.55], [-0.55, 5.35], [0.65, 6.55], [2.45, 6.55], [3.65, 5.35], [3.65, 3.55], [2.45, 2.35], [0.65, 2.35]], BVH = 4.9;
    /** A plan point as edge `e`'s panel has it; a plan drawn in towards its middle. */
    const toP = (e, q) => e === 3 ? [q[1] - 3, -q[0]] : e === 2 ? [q[0] - 3, q[1] - 6] : e === 1 ? [3 - q[1], q[0] - 6] : [3 - q[0], -q[1]];
    const ins = (P, k, cx, cz) => P.map(q => [cx + (q[0] - cx) * k, cz + (q[1] - cz) * k]);
    /** which corners of the outline each edge's panel draws between */
    const BVE = [[10, 11, 12, 0], [6, 7, 8, 9, 10], [2, 3, 4, 5, 6], [0, 1, 2]];
    const CROSS = (s, w, L) => ({ s, w: w || 1.02, y0: L === 2 ? 0.9 : 0.98, y1: L === 2 ? 2.1 : 2.32, top: 'flat', cross: 1 }), SLOT = (s, w, y0, y1, top) => ({ s, w, y0, y1, top: top || 'flat', slot: 1 }), BVD = s => ({ s, w: 1.0, y0: 0, y1: 2.12, top: 'round', lo: 1, door: 1 });
    /** The openings of face k of edge e in storey L, from the middle of that face. */
    function bvOps(e, k, L) {
      if (e === 3) return k ? (L ? [SLOT(0, 0.3, 1.5, 1.86, 'round')] : []) : L === 0 ? [SLOT(-0.95, 0.56, 1.36, 2.06), BVD(0.6), SLOT(2.1, 0.56, 1.36, 2.06)] : L === 1 ? [CROSS(-0.9), CROSS(2.1)] : [CROSS(-0.9, 0, 2), CROSS(0.6, 0, 2), CROSS(2.1, 0, 2)];
      if (e === 2) return k === 0 ? (L === 0 ? [Object.assign(BVD(0.9), { top: 'flat' })] : [SLOT(-0.6, 0.6, 1.02, 2.2)]) : k === 2 && L ? [CROSS(0, 0.92, L)] : [];
      if (e === 1) return L && (k === 0 || k === 3) ? [CROSS(0, 0.92, L)] : [];
      return !L ? [] : k === 0 ? [CROSS(0, 0.92, L)] : k === 2 ? [CROSS(-0.275, 0, L)] : [];
    }
    /** A relieving arch over a window: white blocks among the brick, on a shallow arc. */
    function relief(G, q, t, rise, th, col, n) { const h = q.w / 2 + 0.14, R = (h * h + rise * rise) / (2 * rise), y = q.y1 + 0.1 + rise - R, a1 = Math.asin(h / R); for (let i = 0; i < n; i += 2) { const a = lerp(-a1, a1, (i + 0.1) / n), b = lerp(-a1, a1, (i + 0.9) / n), P = (u, r) => [q.s + Math.sin(u) * r, y + Math.cos(u) * r, t + 0.014]; G.quad(P(a, R), P(b, R), P(b, R + th), P(a, R + th), col); } }
    /** The stone round a window or a door: sill, lintel, two blocks a side; the stone post of a window of two lights. */
    function dressed(G, q, t, col, th) {
      const a = q.s - q.w / 2, b = q.s + q.w / 2, H = q.y1 - q.y0, z = t + 0.013, B = (x0, y0, x1, y1) => G.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], mulc(col, 0.94 + hsh((x0 * 9) | 0, (y0 * 9) | 0, 5, 1) * 0.12));
      if (!q.lo) G.box(a - 0.16, q.y0 - 0.13, t, b + 0.16, q.y0, t + 0.07, col, 1 | 4 | 8 | 16 | 32); if (q.top !== 'round') B(a - 0.16, q.y1, b + 0.16, q.y1 + 0.15); else hood(G, q, 0.16, t, 0.04, col, 8, false);
      for (const f of q.lo ? [0.1, 0.42, 0.74] : [0.02, 0.62]) { B(a - 0.17, q.y0 + H * f, a, q.y0 + H * f + 0.24); B(b, q.y0 + H * f, b + 0.17, q.y0 + H * f + 0.24); }
      if (q.cross) G.box(q.s - 0.065, q.y0, t - 0.3, q.s + 0.065, q.y1, t - 0.05, col, 13); if (!q.lo && th) G.quad([a, q.y0, t - 0.36], [b, q.y0, t - 0.36], [b, q.y1, t - 0.36], [a, q.y1, t - 0.36], COL.glass);
    }
    /** The leaf-headed iron of a wall anchor. */
    function anchor(G, s, y, t, h) { const c = COL.iron; G.quad([s - 0.022, y, t], [s + 0.022, y, t], [s + 0.022, y + h * 0.6, t], [s - 0.022, y + h * 0.6, t], c); G.poly([[s, y + h * 0.5, t], [s + 0.075, y + h * 0.72, t], [s, y + h, t], [s - 0.075, y + h * 0.72, t]], c); }
    /** THE ARMS over the door: a stone frame, the shield between two beasts, the crown on top. */
    function arms(G, s, y, t, c) {
      const d = mulc(c, 0.55); G.box(s - 0.52, y, t, s + 0.52, y + 1.3, t + 0.07, d, 1 | 4 | 8 | 16 | 32); G.box(s - 0.62, y - 0.12, t, s + 0.62, y, t + 0.13, c, 1 | 4 | 8 | 16 | 32);
      G.poly([[s - 0.2, y + 0.92, t + 0.13], [s - 0.2, y + 0.5, t + 0.13], [s, y + 0.3, t + 0.13], [s + 0.2, y + 0.5, t + 0.13], [s + 0.2, y + 0.92, t + 0.13]], mulc(c, 1.1)); G.box(s - 0.17, y + 0.94, t + 0.05, s + 0.17, y + 1.16, t + 0.18, c, 31); for (const k of [-1, 0, 1]) G.box(s + k * 0.12 - 0.04, y + 1.16, t + 0.06, s + k * 0.12 + 0.04, y + 1.3 + (k ? 0 : 0.08), t + 0.16, mulc(c, 1.05), 29);
      for (const k of [-1, 1]) { G.obox([s + k * 0.35, y + 0.42, t + 0.12], [0.1, 0.32, 0.06], k * 0.3, c); G.obox([s + k * 0.33, y + 0.84, t + 0.14], [0.08, 0.1, 0.07], k * 0.4, mulc(c, 1.08)); G.box(s + k * 0.27 - 0.09, y + 0.05, t + 0.06, s + k * 0.27 + 0.09, y + 0.18, t + 0.16, c, 29); }
    }
    /** A piece of wall L long from y0 to y1, `th` thick, with its openings. */
    function shell(G, L, y0, y1, ops, th, col, ic, lod) { const sg = lod ? 4 : 8, a = -L / 2, b = L / 2; if (lod > 1) { G.quad([a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0], col); for (const q of ops) G.quad([q.s - q.w / 2, q.y0, 0.03], [q.s + q.w / 2, q.y0, 0.03], [q.s + q.w / 2, q.y1, 0.03], [q.s - q.w / 2, q.y1, 0.03], COL.dark); return; } face(G, a, b, y0, y1, ops, 0, col, false, sg); face(G, a, b, y0, y1, ops, -th, ic, true, sg); for (const q of ops) reveal(G, q, -th, 0, mulc(col, 0.8), sg); }
    /** THE TURRET over the terrace, eight sides, a small window high in each, its own balustrade; `lv` metres of it stand. */
    function bvTurret(G, lod, M, e, r) {
      const n = 8, hi = SLOT(0, 0.56, 3.5, 4.12);
      for (let k = 0; k < n; k++) on(G, toP(e, BVT[k]), toP(e, BVT[(k + 1) % n]), 0, L => {
        const ops = lod > 1 && k > 4 ? [] : [hi]; if (k === 0 || k === 2) ops.push(SLOT(0, 0.52, 1.02, 1.95, 'round')); if (k === 6) ops.push(SLOT(0, 0.8, 0.0001, 1.95)); shell(G, L, 0, BVH, ops, 0.4, M.wall, mulc(M.inner, 0.6), lod); if (lod > 1) return;
        G.box(-L / 2 - 0.05, BVH - 0.16, 0, L / 2 + 0.05, BVH, 0.13, M.trim, 1 | 16 | 32); if (lod) return; dressed(G, hi, 0, M.trim); if (k === 0 || k === 2) dressed(G, ops[1], 0, M.trim); for (const s of k & 1 ? [0] : [-0.62, 0.62]) anchor(G, s, 2.5, 0.014, 0.62);
      });
      const top = ins(BVT, 1, 1.55, 4.45).map(q => toP(e, q)); G.poly(top.map(q => [q[0], BVH, q[1]]), M.flag); const P = ins(BVT, 0.95, 1.55, 4.45); for (let k = 0; k < n; k++) { const a = toP(e, P[k]); balustrade(G, a, toP(e, P[(k + 1) % n]), BVH, 1.02, M.trim, lod, { posts: false }); if (lod < 2) G.plain(() => { G.frustum(a[0], a[1], BVH, BVH + 1.1, 0.2, 0.2, 8, M.trim, Math.PI / 8); G.ring(a[0], a[1], BVH + 1.1, BVH + 1.101, 0.2, 0.0001, 8, mulc(M.trim, 1.05), Math.PI / 8); }); }
    }
    /** THE CHIMNEY on the river side: a flat brick stack up the round wall, its stone cap, an iron crown and the weather-vane. */
    function bvChimney(G, L, lod, M) { const c = mulc(M.wall, 0.94), w = 0.42; on(G, toP(1, [5.93, 0.91]), toP(1, [5.09, 0.07]), 0, () => {
      if (L < 3) { G.box(-w, L ? 0 : -0.3, -0.1, w, FL, 0.3, c, 13); if (L === 0) G.box(-w - 0.06, -0.3, -0.1, w + 0.06, 0.6, 0.38, mulc(c, 0.85), 29); return; } G.box(-w, 0, -0.42, w, 2.35, 0.3, c, 15); G.box(-w - 0.1, 2.35, -0.52, w + 0.1, 2.52, 0.4, M.trim, 63); if (lod) return;
      for (const q of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { G.bar([q[0] * 0.36, 2.52, q[1] * 0.36 - 0.06], [q[0] * 0.42, 2.8, q[1] * 0.42 - 0.06], 0.03, 0.03, COL.iron); G.bar([q[0] * 0.42, 2.8, q[1] * 0.42 - 0.06], [0, 3.35, -0.06], 0.03, 0.03, COL.iron); } G.bar([0, 3.3, -0.06], [0, 4.5, -0.06], 0.035, 0.035, COL.iron); G.quad([0.02, 4.1, -0.06], [0.5, 4.16, -0.06], [0.5, 4.36, -0.06], [0.02, 4.3, -0.06], COL.iron); G.quad([0.5, 4.16, -0.06], [0.02, 4.1, -0.06], [0.02, 4.3, -0.06], [0.5, 4.36, -0.06], COL.iron); }); }
    function bvSkin(G, p, lod, M) {
      const e = p.e, idx = BVE[e], L = p.L, segs = []; if (p.kind === K_RUBBLE && L === 3) return;
      if (L === 3) {   // the terrace: rails round it, the turret in its corner
        const P = ins(BVO, 0.95, 3, 3).map(q => toP(e, q)), rail = (a, b, o) => balustrade(G, a, b, 0, 1.1, M.trim, lod, o);
        if (e === 3) { rail(P[0], toP(3, [-0.38, 3.5]), {}); bvTurret(G, lod, M, 3, p.r); } else for (let k = 0; k < idx.length - 1; k++) rail(e === 2 && !k ? toP(2, [2.5, 6.38]) : P[idx[k]], P[idx[k + 1]], { posts: (e === 0 && k === 2) || (e === 2 && !k) }); if (e === 1) bvChimney(G, 3, lod, M); return;
      }
      for (let k = 0; k < idx.length - 1; k++) segs.push([toP(e, BVO[idx[k]]), toP(e, BVO[idx[k + 1]]), bvOps(e, k, L)]);
      const whole = bent(G, p, segs, 0.8, { col: M.wall, ic: M.inner, dress: (ops, len, k) => {
        const own = ops.filter(q => !q.hole); for (const q of own) { if (q.slot && q.top === 'round') { hood(G, q, 0.12, 0, 0.03, M.trim, 8, false); continue; } dressed(G, q, 0, M.trim, hsh(p.seed, (q.s * 8) | 0, 6, 1) < 0.45); if (q.cross) { relief(G, q, 0, 0.26, 0.24, M.trim, 9);
          if (L === 2 && !p.holes) for (const u of e === 3 && !k && q.s < -0.5 ? [-1, 1] : [1]) { const x = q.s + u * (q.w / 2 + 0.26); if (e === 3 && !k && q.s > 1.5 && u > 0) continue; G.box(x - 0.22, q.y0 - 0.03, 0, x + 0.22, q.y1 + 0.03, 0.06, M.shut, 1 | 4 | 8 | 16 | 32); for (const y of [0.25, 0.95]) G.quad([x - 0.2, q.y0 + y, 0.066], [x + 0.2, q.y0 + y, 0.066], [x + 0.2, q.y0 + y + 0.09, 0.066], [x - 0.2, q.y0 + y + 0.09, 0.066], mulc(M.shut, 0.7)); } } }
        if (p.holes) return; if (e === 3 && !k) { if (L === 1) arms(G, 0.6, 0.92, 0, M.trim); if (L === 0) { G.box(0.3, 2.42, 0, 0.9, 2.56, 0.2, M.trim, 1 | 4 | 8 | 16 | 32); for (const y of [2.42]) for (const s of [-2.45, -0.25, 1.45]) anchor(G, s, y - 0.12, 0.014, 0.52); } if (L) for (const s of [-2.45, -0.15, 1.35]) anchor(G, s, L === 2 ? 2.22 : 2.4, 0.014, 0.54); } else for (const s of len > 2 ? [-len * 0.3, len * 0.3] : [0]) if (L && !own.some(q => q.cross && Math.abs(q.s - s) < 0.7)) anchor(G, s, 2.22, 0.014, 0.54);
      } }, lod);
      if (p.kind === K_RUBBLE) return; if (e === 1) bvChimney(G, L, lod, M); if (L === 2) for (const q of segs) on(G, q[0], q[1], 0, l => G.box(-l / 2 - 0.05, FL - 0.2, 0, l / 2 + 0.05, FL + 0.001, 0.15, M.trim, 1 | 16 | 32));
      if (!L && lod < 2) for (const q of segs) on(G, q[0], q[1], 0, l => { const d = q[2].filter(o => o.lo)[0]; for (const z of d ? [[-l / 2, d.s - d.w / 2], [d.s + d.w / 2, l / 2]] : [[-l / 2, l / 2]]) G.box(z[0], -0.4, 0, z[1], 0.35, 0.07, mulc(M.wall, 0.72), 1 | 16); if (d) G.box(d.s - 0.65, -0.3, -0.75, d.s + 0.65, 0.06, 0.35, mulc(M.trim, 0.5), 29); });
      if (!L && !lod && whole) for (const q of segs) for (const d of q[2]) if (d.lo) on(G, q[0], q[1], 0, () => { G.push(d.s - 0.48, 0, -0.74, 1.75); G.box(0, 0.05, 0, 0.94, 2.06, 0.06, M.shut, 63); for (const y of [0.35, 1.55]) G.box(0.02, y, 0.06, 0.8, y + 0.07, 0.075, COL.iron, 1); G.pop(); });
    }
    function bvSlab(G, r, u, v, L, X, y, Z, lod, M) {
      const top = L === 3, P = ins(BVO, top ? 0.99 : 0.88, 3, 3), c = top ? M.flag : mulc(M.floor, 0.94 + hsh(L, 3, 5, r.seed) * 0.1); G.poly(P.map(q => [q[0], y, q[1]]), c); G.poly(P.slice().reverse().map(q => [q[0], y - 0.24, q[1]]), mulc(M.floor, 0.8)); if (lod) return;
      for (const z of [0.9, 2.3, 3.7, 5.1]) G.box(0.1, y - 0.46, z - 0.09, 5.4, y - 0.24, z + 0.09, mulc(M.floor, 0.62), 1 | 2 | 32);
    }
    L122.define('belvedere', {
      name: 'The Belvedere, Nijmegen', city: 'nijmegen', w: 1, d: 1, h: 15, ruin: 0.08, fig: { plan: '8.4 x 9 m', roof: 10.6, balustrade: 11.7, turret: 16.3, scale: 0.85, built: '1511, look-out of 1646-49', src: 'AHN; RCE 20328199 (1894), 20328185, 20328246 (J. G. Kramer), reference only: .claude/wip122/landmarks2/NOTES.md' },
      plan: ['T'], rooms: { T: 'F4' }, mat: 'brick', inner: 'plaster', floor: 'wood', roofless: true,
      win: (u, v, e, L) => L ? K_WINDOW : K_SOLID, doors: [[0, 0, 3, 'door'], [0, 0, 2, 'door']], ladders: [[0, 0, 0, 3, 3]], war: { roof: 0, floor: 0, wall: 0.02, hole: 0.5 },
      pal: { wall: [0.3, 0.138, 0.076], inner: hex(0x8d8676), trim: hex(0x7d7667), floor: COL.woodD, flag: hex(0x4b4944), ground: null, rubble: mixc(COL.brick, COL.dust, 0.35), joist: COL.woodD, frame: COL.iron, stair: COL.wood, shut: hex(0x26352a) },
      skin: bvSkin, slab: bvSlab, roofCell: () => {}, ground: () => null, lodAt: [0, 12, 44], debris: false,
      parts: () => [['floor', (G, lod) => { G.poly(ins(BVO, 0.88, 3, 3).map(q => [q[0], 0.07, q[1]]), hex(0x4a453d)); }]],
    });

    // ST NICHOLAS' CHAPEL on the Valkhof, about 1030, repaired in brick after the castle burnt: a ring of sixteen sides 13.8 m across, two
    // storeys of blind arches with a small window in each, a slate roof up to the eight-sided core, its steep roof 18 m high; on the west a
    // porch with a gable. As it stood in 1944: without the altar niche of 1953-58. Two by two cells: the ring's corners lie on the cells'
    // edges, two sides to a panel, and the porch faces west-south-west (a sixteenth of a turn from the truth), where the grid has its door.
    const VC = { R: 6.9, th: 0.85, eave: 7.15, core: 3.65, foot: 9.4, top: 12.6, tip: 18, por: 8.45, pw: 1.95, a: 7 }, D8 = Math.PI / 8, VRC = VC.R / Math.cos(D8 / 2), VCC = VC.core / Math.cos(D8);
    const vcP = (r, k) => [6 + Math.cos(k * D8) * r, 6 + Math.sin(k * D8) * r];
    /** At which corner of the sixteen (0 east, 4 south, 8 west) a panel begins, seen from outside from left to right: it runs down to that less two. */
    const vcA = (u, v, e) => e === 3 ? (v ? 8 : -6) : e === 2 ? (u ? 4 : 6) : e === 1 ? (v ? 2 : 0) : u ? -2 : -4;
    const vcQ = (p, q) => p.e === 3 ? [q[1] - (6 * p.v + 3), 6 * p.u - q[0]] : p.e === 2 ? [q[0] - (6 * p.u + 3), q[1] - 6 * (p.v + 1)] : p.e === 1 ? [6 * p.v + 3 - q[1], q[0] - 6 * (p.u + 1)] : [6 * p.u + 3 - q[0], 6 * p.v - q[1]];
    const vcPorch = p => p.e === 3 && p.v === 1;
    /** Tufa on the north and west, brick where it was made new. */
    const vcCol = (k, L, M) => { const a = ((k % 16) + 16) % 16; return a >= 9 || a === 8 ? (hsh(a, L, 3, 5) < 0.2 ? M.wall : M.tuff) : a >= 6 && !L ? M.tuff : M.wall; };
    function vcNiche(k, L, M) { const c = vcCol(k + 1, L, M), low = !L; return { s: 0, w: 1.62, y0: low ? 0.0001 : 0.62, y1: low ? 2.86 : 2.92, top: 'round', lo: low, deep: 0.3, col: mulc(c, 0.94), win: { s: 0, w: low ? 0.62 : 0.68, y0: 1.06, y1: low ? 2.2 : 2.34, top: 'round' } }; }
    /** The iron leaves and the leaded panes. */
    function vcLead(G, q, t, seed) { const h = hsh(seed, 3, 8, 1), a = q.s - q.w / 2, b = q.s + q.w / 2; if (h < 0.75) { const L = outline(q, 6); G.plain(() => { for (let i = 1; i < L.length - 1; i++) G.tri([L[0][0], L[0][1], t], [L[i][0], L[i][1], t], [L[i + 1][0], L[i + 1][1], t], COL.glass); }); } for (const f of [0.33, 0.66]) { G.bar([lerp(a, b, f), q.y0, t + 0.03], [lerp(a, b, f), q.y1 - 0.12, t + 0.03], 0.025, 0.025, COL.iron); G.bar([a, lerp(q.y0, q.y1, f), t + 0.03], [b, lerp(q.y0, q.y1, f), t + 0.03], 0.025, 0.025, COL.iron); } }
    /** The porch's own frame: x right along its front, z out, 0 in the face of the front; the ring's corner lies 1.4 m behind. */
    function vcOnPorch(G, p, f) { const c = Math.cos(VC.a * D8), s = Math.sin(VC.a * D8), P = k => [6 + c * VC.por + s * k * VC.pw, 6 + s * VC.por - c * k * VC.pw]; on(G, vcQ(p, P(-1)), vcQ(p, P(1)), 0, f); }
    function vcPorchWall(G, p, lod, M) {
      const L = p.L, w = VC.pw, inn = 5.95 - VC.por, sg = lod ? 5 : 12, c = L ? M.tuff : mulc(M.tuff, 0.96), door = { s: 0, w: 2.44, y0: 0, y1: 2.92, top: 'round', foot: 0 }, blind = { s: 0, w: 2.2, y0: 0.72, y1: 2.94, top: 'round' }, win = { s: 0, w: 0.72, y0: 1.2, y1: 2.42, top: 'round' };
      vcOnPorch(G, p, () => {
        if (p.kind === K_RUBBLE) { broken(G, 2 * w, 0, 0, 0.9, 1.4, mulc(c, 0.9), lod, p.r, 17); return; }
        const op = L ? blind : door; for (const k of [-1, 1]) G.quad(k > 0 ? [w, 0, 0] : [-w, 0, -1.9], k > 0 ? [w, 0, -1.9] : [-w, 0, 0], k > 0 ? [w, FL, -1.9] : [-w, FL, 0], k > 0 ? [w, FL, 0] : [-w, FL, -1.9], c);
        if (lod > 1) { G.quad([-w, 0, 0], [w, 0, 0], [w, FL, 0], [-w, FL, 0], c); const q = L ? win : door; G.quad([q.s - q.w / 2, q.y0, 0.04], [q.s + q.w / 2, q.y0, 0.04], [q.s + q.w / 2, q.y1 - q.w * 0.2, 0.04], [q.s - q.w / 2, q.y1 - q.w * 0.2, 0.04], COL.dark); return; }
        face(G, -w, w, 0, FL, [op], 0, c, false, sg); const thru = L ? win : door; if (L) { reveal(G, blind, -0.3, 0, mulc(c, 0.8), sg); face(G, -1.12, 1.12, 0.7, 2.96, [win], -0.3, mulc(c, 0.92), false, sg); }
        reveal(G, thru, inn, L ? -0.3 : 0, mulc(L ? c : M.wall, 0.72), sg); face(G, -1.36, 1.36, 0, FL, [thru], inn, M.inner, true, sg); if (lod) return;
        if (L) { vcLead(G, win, -0.62, 5); for (let i = 0; i < 9; i++) { const a = (0.07 + i / 9) * Math.PI, b = (0.07 + (i + 0.72) / 9) * Math.PI, P = (t, r) => [-Math.cos(t) * r, 1.84 + Math.sin(t) * r, 0.02 + hsh(i, 5, 2, 1) * 0.05]; G.quad(P(b, 1.12), P(a, 1.12), P(a, 1.12 + 0.24), P(b, 1.12 + 0.24), mulc(c, 0.86 + hsh(i, 4, 2, 1) * 0.34)); } }
        else { hood(G, door, 0.32, 0, 0.03, M.wall, 12, false); for (const k of [-1, 1]) { G.box(k * 1.42 - 0.22, 0.95, -0.4, k * 1.42 + 0.22, 1.5, 0.05, M.trim, 1 | 4 | 8 | 16 | 32); G.box(k * 1.42 - 0.215, 0, -0.4, k * 1.42 + 0.215, 0.95, 0.03, mulc(M.trim, 0.7), 13);
          G.push(k * 1.2, 0.06, -0.5, k > 0 ? Math.PI / 2 - 0.12 : Math.PI / 2 + 0.12); for (let i = 0; i <= 5; i++) G.bar([i * 0.22, 0, 0], [i * 0.22, 1.66 + Math.sqrt(Math.max(0, 1.21 - Math.pow(1.1 - i * 0.22, 2))), 0], 0.03, 0.03, COL.iron); for (const y of [0.05, 0.45, 0.85, 1.25, 1.65]) G.bar([0, y, 0], [1.1, y, 0], 0.03, 0.03, COL.iron); G.pop(); } }
      });
    }
    function vcSkin(G, p, lod, M) {
      const a = vcA(p.u, p.v, p.e), L = p.L, porch = vcPorch(p), segs = [];
      for (let k = 0; k < 2; k++) { const A = vcP(VRC, a - k), B = vcP(VRC, a - k - 1), cut = 1.99 / 2.745; if (porch) { const C = k ? lerp3([A[0], 0, A[1]], [B[0], 0, B[1]], cut) : [A[0], 0, A[1]], D = k ? [B[0], 0, B[1]] : lerp3([A[0], 0, A[1]], [B[0], 0, B[1]], 1 - cut); segs.push([vcQ(p, [C[0], C[2]]), vcQ(p, [D[0], D[2]]), []]); } else segs.push([vcQ(p, A), vcQ(p, B), [vcNiche(a - k - 1, L, M)]]); }
      if (porch) vcPorchWall(G, p, lod, M);
      segs.forEach((q, k) => bent(G, p, [q], VC.th, { col: vcCol(a - k, L, M), ic: M.inner, dress: (ops, l) => {
        const other = vcCol(a - k, L, M) === M.wall ? M.tuff : mulc(M.wall, 0.92); if (!p.holes && ops.length) for (let i = 0; i < 2; i++) { const h = j => hsh(p.seed, i * 7 + k, j, 9), side = i & 1 ? 1 : -1, x0 = side * 0.86, x1 = side * l / 2, y = h(1) * 1.5, H = 0.7 + h(2) * 0.8, n = 3; if (h(3) < 0.6) continue; const A = [], B = []; for (let j = 0; j <= n; j++) { const yy = y + H * j / n; A.push([Math.min(x0, x1) + (side > 0 ? h(10 + j) * 0.16 : 0), yy, 0.008]); B.push([Math.max(x0, x1) - (side > 0 ? 0 : h(20 + j) * 0.16), yy, 0.008]); } for (let j = 0; j < n; j++) G.quad([A[j][0], A[j][1], 0.008], [B[j][0], B[j][1], 0.008], [B[j][0], A[j + 1][1], 0.008], [A[j][0], A[j + 1][1], 0.008], mulc(other, 0.9 + h(30 + j) * 0.2)); }
        for (const o of ops) if (o.deep) { for (let i = 0; i < 11; i++) { const t0 = (i + 0.08) / 11 * Math.PI, t1 = (i + 0.92) / 11 * Math.PI, R = o.w / 2, P = (t, r) => [-Math.cos(t) * r, o.y1 - R + Math.sin(t) * r, 0.014]; if (o.y1 + 0.2 > FL && i > 1 && i < 9 && L) { G.quad(P(t1, R), P(t0, R), P(t0, R + 0.08), P(t1, R + 0.08), mulc(M.wall, 0.82 + hsh(i, k, a + 16, 2) * 0.4)); continue; } G.quad(P(t1, R), P(t0, R), P(t0, R + 0.13), P(t1, R + 0.13), mulc(M.wall, 0.82 + hsh(i, k, a + 16, 2) * 0.4)); }
          if (o.win) { vcLead(G, o.win, -0.55, p.seed + k); G.box(-o.win.w / 2 - 0.06, o.win.y0 - 0.08, -0.32, o.win.w / 2 + 0.06, o.win.y0, -0.18, M.trim, 1 | 4 | 8 | 16); } } } }, lod));
      if (p.kind === K_RUBBLE) return; if (!L && lod < 2) segs.forEach((q, k) => on(G, q[0], q[1], 0, l => { const c = mulc(vcCol(a - k, 0, M), 0.66), n = q[2].length ? 0.81 : 0; for (const z of n ? [[-l / 2, -n], [n, l / 2]] : [[-l / 2, l / 2]]) G.box(z[0], -0.4, 0, z[1], 0.42, 0.09, c, 1 | 16); if (n) G.box(-n, -0.4, -0.3, n, 0.3, -0.2, c, 1 | 16); }));
    }
    /** Over the two storeys: the wall up to the eaves, the porch's string course and its gable. */
    function vcAbove(G, p, lod, M) {
      const a = vcA(p.u, p.v, p.e), h = VC.eave - 6; G.push(0, FL, 0); for (let k = 0; k < 2; k++) { const A = vcP(VRC, a - k), B = vcP(VRC, a - k - 1), c = hsh(a - k, 7, 3, 1) < 0.4 ? mulc(M.wall, 0.95) : vcCol(a - k, 1, M); on(G, vcQ(p, A), vcQ(p, B), 0, l => { G.quad([-l / 2, 0, 0], [l / 2, 0, 0], [l / 2, h, 0], [-l / 2, h, 0], c); G.quad([l / 2, 0, -VC.th], [-l / 2, 0, -VC.th], [-l / 2, h, -VC.th], [l / 2, h, -VC.th], M.inner); if (lod < 2) { G.box(-l / 2 - 0.03, h - 0.3, 0, l / 2 + 0.03, h, 0.14, mulc(M.wall, 0.8), 1 | 32); G.box(-l / 2 - 0.08, h - 0.06, 0, l / 2 + 0.08, h + 0.06, 0.42, COL.lead, 1 | 16 | 32); } }); }
      if (vcPorch(p)) vcOnPorch(G, p, () => {
        const w = VC.pw, c = M.tuff, y1 = 1.1, top = 4.42; G.quad([-w, 0, 0], [w, 0, 0], [w, y1, 0], [-w, y1, 0], c); for (const k of [-1, 1]) G.quad(k > 0 ? [w, 0, 0] : [-w, 0, -1.9], k > 0 ? [w, 0, -1.9] : [-w, 0, 0], k > 0 ? [w, y1, -1.9] : [-w, y1, 0], k > 0 ? [w, y1, 0] : [-w, y1, -1.9], c);
        G.box(-w - 0.1, y1, -1.2, w + 0.1, y1 + 0.17, 0.1, mulc(M.wall, 0.8), 1 | 4 | 8 | 32 | 16); G.box(-w - 0.05, y1 + 0.17, -0.62, w + 0.05, y1 + 0.5, 0.02, c, 1 | 2 | 4 | 8 | 16); gableTop(G, w - 0.12, y1 + 0.5, top, 0.02, 0.62, c, lod, null, null);
        for (const k of [-1, 1]) G.bar([k * (w - 0.02), y1 + 0.5, -0.3], [0, top + 0.07, -0.3], 0.72, 0.17, mulc(M.wall, 0.78)); if (lod) return; G.box(-0.5, y1 + 0.42, 0, 0.5, y1 + 0.56, 0.12, M.trim, 1 | 4 | 8 | 16 | 32); G.box(-0.46, y1 + 0.56, 0, 0.46, y1 + 1.76, 0.05, M.trim, 1 | 4 | 8 | 16); G.box(-0.33, y1 + 0.58, 0.02, 0.33, y1 + 1.62, 0.08, M.shut, 1 | 4 | 8 | 16); for (const y of [0.8, 1.4]) G.box(-0.3, y1 + y, 0.08, 0.2, y1 + y + 0.06, 0.1, COL.iron, 1); G.bar([0, y1 + 2.25, 0.04], [0, y1 + 2.95, 0.04], 0.05, 0.05, COL.iron);
      });
      G.pop();
    }
    function vcParts(r, M) {
      const slate = mulc(COL.slate || hex(0x4a4f57), 1), lead = hex(0x85888a), E = VRC + 0.42;
      return [['ring roof', (G, lod) => {
        const F = []; for (let k = 16; k > 0; k--) { const T = j => vcP(j & 1 ? VC.core : VCC, j), A = vcP(E, k), B = vcP(E, k - 1), C = T(k - 1), D = T(k); F.push([[A[0], VC.eave, A[1]], [B[0], VC.eave, B[1]], [C[0], VC.foot, C[1]], [D[0], VC.foot, D[1]]]); }
        slopes(G, lod, r, F, slate, { key: 41, rows: 2, bay: 3.2, share: 0.8 }); if (!lod) for (let k = 0; k < 16; k++) { const A = vcP(E, k), T = vcP(k & 1 ? VC.core : VCC, k); G.bar([A[0], VC.eave + 0.03, A[1]], [T[0], VC.foot + 0.03, T[1]], 0.13, 0.05, lead); }
        // the porch's roof runs back to the core
        const c = Math.cos(VC.a * D8), s = Math.sin(VC.a * D8), Q = (d, x, y) => [6 + c * d + s * x, y, 6 + s * d - c * x], w = VC.pw + 0.24, d0 = VC.por - 0.35, d1 = VC.core - 0.1, P = [[Q(d1, -w, 7.02), Q(d0, -w, 7.02), Q(d0, 0, 10.2), Q(d1, 0, 10.2)], [Q(d0, w, 7.02), Q(d1, w, 7.02), Q(d1, 0, 10.2), Q(d0, 0, 10.2)]];
        slopes(G, lod, r, P, slate, { key: 47, rows: 2, bay: 1.7, share: 0.7, frame: false }); if (!lod) G.bar(Q(d0, 0, 10.22), Q(d1, 0, 10.22), 0.2, 0.07, lead);
      }], ['core', (G, lod) => {
        { const P = []; for (let k = 16; k > 0; k--) { const q = vcP(VRC - 0.5, k); P.push([q[0], 0.07, q[1]]); } G.poly(P, mulc(COL.concD, 0.62)); }
        for (let k = 0; k < 8; k++) { const j = k * 2 + 2, A = vcP(VCC, j), B = vcP(VCC, j - 2), porch = j - 1 === VC.a, c = mulc(M.wall, 0.86 + hsh(k, 3, 9, 1) * 0.24); on(G, A, B, 0, l => {
          const win = { s: 0, w: 0.58, y0: VC.foot + 0.1, y1: VC.foot + 1.12, top: 'point' }, slit = { s: 0, w: 0.15, y0: 10.95, y1: 12.0, top: 'flat' }, hatch = j - 1 === VC.a - 4 ? { s: 0.1, w: 0.7, y0: 10.9, y1: 12.0, top: 'flat' } : null, ops = porch ? [] : hatch ? [win, hatch] : [win, slit];
          if (lod > 1) { G.quad([-l / 2, 5.8, 0], [l / 2, 5.8, 0], [l / 2, VC.top, 0], [-l / 2, VC.top, 0], c); return; } face(G, -l / 2, l / 2, VC.foot - 0.05, VC.top, ops, 0, c, false, lod ? 4 : 7); G.quad([-l / 2, 5.5, 0], [l / 2, 5.5, 0], [l / 2, VC.foot - 0.05, 0], [-l / 2, VC.foot - 0.05, 0], M.inner); face(G, -l / 2, l / 2, 5.5, VC.top, ops, -0.5, M.inner, true, lod ? 4 : 7); G.quad([-l / 2, 5.5, -0.5], [l / 2, 5.5, -0.5], [l / 2, 5.5, 0], [-l / 2, 5.5, 0], M.inner); for (const q of ops) reveal(G, q, -0.5, 0, mulc(c, 0.75), lod ? 4 : 7); G.box(-l / 2 - 0.03, VC.top - 0.22, 0, l / 2 + 0.03, VC.top, 0.1, mulc(c, 0.85), 1 | 32);
          if (lod) return; if (!porch) { vcLead(G, win, -0.2, k); hood(G, win, 0.14, 0, 0.03, mulc(M.wall, 1.1), 7, false); G.box(-0.42, win.y0 - 0.14, 0, 0.42, win.y0, 0.1, M.trim, 1 | 4 | 8 | 16); } if (hatch) { G.box(-0.35, 10.94, -0.1, 0.55, 12.0, -0.04, M.shut, 1); G.box(-0.35, 12.0, 0, 0.55, 12.16, 0.05, M.trim, 1 | 4 | 8 | 16 | 32); for (const x of [-0.42, 0.62]) for (const y of [10.95, 11.6]) G.box(x - 0.1, y, 0, x + 0.1, y + 0.3, 0.03, M.trim, 1 | 4 | 8 | 16 | 32); }
          for (const x of [-0.85, 0.85]) G.box(x - 0.08, 11.45, 0, x + 0.08, 11.6, 0.004, COL.dark, 1);
        }); const m = vcP(VC.core - 0.25, j - 1); if (lod < 2) { const yaw = -(j - 1) * D8; G.obox([m[0], 2.75, m[1]], [0.36, 2.75, 0.42], yaw, mulc(M.inner, 0.95)); G.obox([m[0], 0.2, m[1]], [0.46, 0.2, 0.52], yaw, mulc(M.trim, 0.8)); for (const y of [2.35, 5.35]) G.obox([m[0], y, m[1]], [0.46, 0.12, 0.52], yaw, M.trim); } }
      }], ['core roof', (G, lod) => {
        const R = VCC + 0.4, F = []; for (let k = 0; k < 8; k++) { const j = k * 2 + 2, A = vcP(R, j), B = vcP(R, j - 2); F.push([[A[0], VC.top - 0.06, A[1]], [B[0], VC.top - 0.06, B[1]], [6, VC.tip, 6]]); }
        slopes(G, lod, r, F, slate, { key: 53, rows: 3, bay: 3.4, share: 0.5 }); if (lod > 1) return; for (let k = 0; k < 8; k++) { const A = vcP(R, k * 2); G.bar([A[0], VC.top - 0.02, A[1]], [6, VC.tip + 0.05, 6], 0.13, 0.05, lead); }
        G.plain(() => G.frustum(6, 6, VC.tip - 0.45, VC.tip + 0.3, 0.26, 0.05, 8, lead)); G.bar([6, VC.tip, 6], [6, VC.tip + 2.1, 6], 0.05, 0.05, COL.iron); if (lod) return; const c = Math.cos(VC.a * D8 + Math.PI / 2), s = Math.sin(VC.a * D8 + Math.PI / 2); G.bar([6 - c * 0.55, VC.tip + 1.4, 6 - s * 0.55], [6 + c * 0.55, VC.tip + 1.4, 6 + s * 0.55], 0.045, 0.045, COL.iron); for (const k of [-1, 1]) for (const q of [-1, 1]) G.bar([6 + c * k * 0.26, VC.tip + 1.4, 6 + s * k * 0.26], [6, VC.tip + 1.4 + q * 0.26, 6], 0.03, 0.03, COL.iron);
      }]];
    }
    /** A quarter of the ring's floor for each cell. */
    function vcSlab(G, r, u, v, L, X, y, Z, lod, M) { const a = u ? (v ? 4 : 0) : v ? 8 : -4, P = [[6, 6]]; for (let k = 0; k <= 4; k++) P.push(vcP(VRC - 0.5, a - k)); const c = mulc(M.floor, 0.94 + hsh(u, v, 5, r.seed) * 0.1); G.poly(P.map(q => [q[0], y, q[1]]), c); G.plain(() => G.poly(P.slice().reverse().map(q => [q[0], y - 0.24, q[1]]), [0.5, 0.465, 0.39])); }
    L122.define('valkhof_chapel', {
      name: 'St Nicholas’ Chapel, Valkhof', city: 'nijmegen', w: 2, d: 2, h: 20, ruin: 0.1, fig: { across: 13.8, eaves: 7.2, core: 12.6, tip: 18, porch: '3.6 m wide, 1.55 m deep', sides: 16, src: 'OpenStreetMap outline 627459245; AHN; RCE 20167154 (1973), 20265864, 20265867, 20264242, reference only: .claude/wip122/landmarks2/NOTES.md' },
      plan: ['CC', 'CC'], rooms: { C: 'F2' }, mat: 'brick', inner: 'plaster', floor: 'wood', roofMat: 'slate',
      win: () => K_WINDOW, doors: [[0, 1, 3, 'door']], ladders: [[1, 0, 0, 1, 2]], war: { roof: 0.2, floor: 0, wall: 0.03, hole: 0.4 },
      pal: { wall: [0.27, 0.128, 0.074], tuff: mulc(COL.tuff, 0.66), inner: hex(0x8b8576), trim: hex(0x7d7667), floor: COL.woodD, ground: null, rubble: mixc(COL.tuff, COL.brick, 0.4), joist: COL.woodD, frame: COL.iron, stair: COL.wood, shut: hex(0x3a2c22) },
      skin: vcSkin, above: vcAbove, slab: vcSlab, parts: vcParts, roofCell: () => {}, ground: () => null, lodAt: [0, 14, 50], debris: false,
      after: null,
    });
    // --------------------------------------------------------------------------- THE LANDING GROUNDS: gliders and parachutes
    // `Landmarks122.gliders(game, [{ k, x, z, a, s, seed, run }, ...])`, once a map: k 'waco' | 'horsa' | 'chute'; x, z the place in cells
    // (fractions kept), a glider's where its wheels stand; `a` the bearing its nose points at (0 north, 90 east); s its state: waco 'open'
    // (the nose turned up, unloaded) | 'shut' | 'broken' | 'burnt', horsa 'off' (the tail taken off and swung aside, two ramps) | 'whole' |
    // 'broken' | 'burnt', chute 'white' | 'camo' | 'red' | 'blue' | 'yellow'; `run` metres of wheel tracks behind it. What is left out the seed
    // chooses. Each kind is modelled once and laid by instances, tilted to its ground: one draw a kind and level, and every glider at the level its own
    // distance asks for. No walls and no rooms: a man walks up to one, and into it, but it is no house; its hull is soft cover for whoever is
    // in its cells or beside them (`Landmarks122.hulls122`, cell -> cover, counted by `_coverValueCalc` and `_coverAtCell`).
    // MEASURES, metres. Waco CG-4A: span 25.5, length 14.7, chord 3.2, hull 1.96 wide and 2.07 high, tailplane 6.7, tread 3.56 (dimensioned
    // drawing of the PG-2A, the same airframe). Horsa I: span 26.8, length 20.4 (published); the rest off a true side view (71.6 px a metre)
    // and an oblique of Ranville, 6 June 1944: hull 2.35 round, joint of the tail at 12.05, chord 4.8 to 2.2, tailplane 9.8, tread 5.
    {
    const GP = { od: [0.104, 0.1, 0.06], odk: [0.07, 0.08, 0.05], grey: [0.15, 0.158, 0.15], white: [0.42, 0.42, 0.39], black: [0.022, 0.022, 0.024], blue: [0.035, 0.05, 0.1], red: [0.2, 0.045, 0.035], yel: [0.4, 0.29, 0.06],
      glass: [0.12, 0.15, 0.165], pane: [0.05, 0.064, 0.07], tube: [0.15, 0.155, 0.13], tyre: [0.03, 0.03, 0.03], hub: [0.16, 0.165, 0.16], ply: [0.3, 0.215, 0.12], in: [0.12, 0.115, 0.075], dark: [0.02, 0.02, 0.018], bg: [0.075, 0.092, 0.055], be: [0.17, 0.118, 0.066], night: [0.035, 0.035, 0.036], ash: [0.05, 0.047, 0.043], ash2: [0.13, 0.125, 0.118] };
    // as light as the game's own olive (its palettes are read as linear light): measured beside an armoured car in the same evening sun
    for (const k in GP) { const f = k === 'bg' || k === 'be' ? 1.08 : k === 'white' || k === 'yel' ? 1.3 : 1.5; GP[k] = GP[k].map(v => v * f); }
    /** A skin over ribs: R a list of closed rings (as many corners each, clockwise as the nose sees them), `col(i, j)` the panel's colour, null for a hole. */
    function hull(G, R, col, inn) { for (let i = 0; i + 1 < R.length; i++) { const A = R[i], B = R[i + 1], n = A.length; for (let j = 0; j < n; j++) { const k = (j + 1) % n, c = col(i, j); if (!c) continue; if (inn) G.quad(B[j], B[k], A[k], A[j], c); else G.quad(A[j], A[k], B[k], B[j], c); } } }
    /** An aerofoil through stations [z, x0, x1, y, t] (its leading and trailing edge, the height of its chord, its thickness): top(i, q) and bot(i, q) colours. */
    const FU = [[[0, 0], [0.025, 0.34], [0.1, 0.62], [0.3, 0.78], [0.62, 0.52], [1, 0.03]], [[0, 0], [0.08, 0.56], [0.32, 0.78], [1, 0.03]], [[0, 0], [0.3, 0.7], [1, 0]]], FD = [[[0, 0], [0.05, -0.17], [0.32, -0.24], [1, 0.03]], [[0, 0], [0.25, -0.24], [1, 0.03]], [[0, 0], [1, 0]]];
    function foil(G, lod, S, top, bot) {
      const U = FU[lod], D = FD[lod], at = (s, q) => [s[1] + (s[2] - s[1]) * q[0], s[3] + s[4] * q[1], s[0]];
      for (let i = 0; i + 1 < S.length; i++) { const f = S[i + 1][0] > S[i][0], A = f ? S[i] : S[i + 1], B = f ? S[i + 1] : S[i]; for (let q = 0; q + 1 < U.length; q++) G.quad(at(A, U[q]), at(B, U[q]), at(B, U[q + 1]), at(A, U[q + 1]), top(i, q)); for (let q = 0; q + 1 < D.length; q++) G.quad(at(B, D[q]), at(A, D[q]), at(A, D[q + 1]), at(B, D[q + 1]), bot(i, q)); }
    }
    /** The height of its upper face at x along the chord, at a station between two. */
    const foilY = (S, z, x) => { let i = 0; const u = Math.abs(z); while (i + 2 < S.length && Math.abs(S[i + 1][0]) < u) i++; const a = S[i], b = S[i + 1], t = clamp((u - Math.abs(a[0])) / (Math.abs(b[0]) - Math.abs(a[0])), 0, 1), x0 = lerp(a[1], b[1], t), x1 = lerp(a[2], b[2], t), f = clamp((x - x0) / (x1 - x0), 0, 1), U = FU[0]; let q = 0; while (q + 2 < U.length && U[q + 1][0] < f) q++; return lerp(a[3], b[3], t) + lerp(a[4], b[4], t) * lerp(U[q][1], U[q + 1][1], (f - U[q][0]) / (U[q + 1][0] - U[q][0])); };
    /** A fin: its outline [[x, y], ...] cut into level strips at the heights Y, `t` thick at its foot and thinner above, in the plane z = z0; col(y) its paint. */
    function plate(G, P, z0, t, Y, col, rim) {
      const n = P.length, cut = y => { let a = 1e9, b = -1e9; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]); if (y < lo - 1e-6 || y > hi + 1e-6) continue; for (const x of hi - lo < 1e-6 ? [p[0], q[0]] : [p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1])]) { a = Math.min(a, x); b = Math.max(b, x); } } return [a, b]; }, y0 = Y[0], y1 = Y[Y.length - 1], w = y => t / 2 * lerp(1, 0.4, (y - y0) / (y1 - y0)), C = Y.map(cut);
      for (let i = 0; i + 1 < Y.length; i++) { const a = Y[i], b = Y[i + 1], A = C[i], B = C[i + 1], c = col((a + b) / 2, i), p = w(a), q = w(b), e = p * 0.3, f = q * 0.3; G.quad([A[0], a, z0 + p], [A[1], a, z0 + e], [B[1], b, z0 + f], [B[0], b, z0 + q], c); G.quad([A[1], a, z0 - e], [A[0], a, z0 - p], [B[0], b, z0 - q], [B[1], b, z0 - f], c); if (!rim) continue; G.quad([A[0], a, z0 - p], [A[0], a, z0 + p], [B[0], b, z0 + q], [B[0], b, z0 - q], c); G.quad([A[1], a, z0 + e], [A[1], a, z0 - e], [B[1], b, z0 - f], [B[1], b, z0 + f], c); }
    }
    /** A flat lath from a to b lying on a face whose outward normal is n: a window bar, a seam. */
    function lath(G, a, b, w, n, col, o) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], c = cross(n, d), l = Math.hypot(c[0], c[1], c[2]) || 1, k = w / 2 / l, e = o || 0.014, p = (q, s) => [q[0] + c[0] * k * s + n[0] * e, q[1] + c[1] * k * s + n[1] * e, q[2] + c[2] * k * s + n[2] * e]; G.quad(p(a, 1), p(a, -1), p(b, -1), p(b, 1), col); }
    function wheel(G, lod, x, y, z, r, w, s) { const n = lod ? 7 : 12, R = lod ? [[r, GP.tyre]] : [[r, GP.tyre], [r * 0.52, GP.hub]]; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, P = (t, q, k) => [x + Math.cos(t) * q, y + Math.sin(t) * q, z + k * w / 2]; G.quad(P(a, r, 1), P(a, r, -1), P(b, r, -1), P(b, r, 1), GP.tyre); for (const [q, c] of R) for (const k of lod ? [s] : [-1, 1]) { const o = k * (1 + (q < r ? 0.06 : 0)); k > 0 ? G.tri([x, y, z + o * w / 2], P(a, q, o), P(b, q, o), c) : G.tri([x, y, z + o * w / 2], P(b, q, o), P(a, q, o), c); } } }
    /** A mark on a skin: `f(u, v, o)` the point u to the right and v up from its middle, o metres off the face. */
    const fan = (G, f, r, n, o, c, ph) => { for (let i = 0; i < n; i++) { const a = (ph || 0) + i / n * TAU, b = (ph || 0) + (i + 1) / n * TAU; G.tri(f(0, 0, o), f(Math.cos(a) * r, Math.sin(a) * r, o), f(Math.cos(b) * r, Math.sin(b) * r, o), c); } };
    const bars = (G, f, u0, u1, v0, v1, o, c) => G.quad(f(u0, v0, o), f(u1, v0, o), f(u1, v1, o), f(u0, v1, o), c);
    function starBar(G, f, r, lod, e = 1) { if (lod) { bars(G, f, -2 * r, 2 * r, -0.27 * r, 0.27 * r, 0.03 * e, mulc(GP.white, 0.86)); fan(G, f, r * 0.96, 6, 0.05 * e, mixc(GP.blue, GP.white, 0.45)); return; }
      for (const s of [-1, 1]) bars(G, f, s < 0 ? -2 * r : 0.8 * r, s < 0 ? -0.8 * r : 2 * r, -0.26 * r, 0.26 * r, 0.03 * e, GP.white); fan(G, f, r, 12, 0.035 * e, GP.blue); const P = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, q = i & 1 ? 0.37 * r : 0.97 * r; P.push([Math.cos(a) * q, Math.sin(a) * q]); } for (let i = 0; i < 10; i++) { const a = P[i], b = P[(i + 1) % 10]; G.tri(f(0, 0, 0.055 * e), f(a[0], a[1], 0.055 * e), f(b[0], b[1], 0.055 * e), GP.white); } }
    /** Red, white and blue: the RAF's rings, outermost first. */
    function rings(G, f, L, lod) { L.forEach((q, i) => { if (lod && i && i < L.length - 1) return; fan(G, f, q[0], lod ? 7 : 14, 0.014 + i * 0.009, q[1]); }); }
    /** Neighbours' normals shared where panels meet at less than some 45 degrees: a skin over ribs, not facets (a nail's length counts as one corner). */
    const SMH = new Int32Array(8192);
    function smooth(G) {
      const P = G.P, N = G.N, n = G.n, Q = new Int32Array(n * 3), L = new Float32Array(n), next = new Int32Array(n), O = new Float32Array(n * 3), h = SMH.fill(-1);
      for (let i = 0; i < n; i++) { const j = i * 3, a = Q[j] = Math.round(P[j] * 250), b = Q[j + 1] = Math.round(P[j + 1] * 250), c = Q[j + 2] = Math.round(P[j + 2] * 250), k = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 19; L[i] = Math.sqrt(N[j] * N[j] + N[j + 1] * N[j + 1] + N[j + 2] * N[j + 2]) || 1; next[i] = h[k]; h[k] = i; }
      for (let k = 0; k < 8192; k++) for (let i = h[k]; i >= 0; i = next[i]) {
        const a = i * 3, l = L[i], nx = N[a] / l, ny = N[a + 1] / l, nz = N[a + 2] / l; let x = 0, y = 0, z = 0;
        for (let g = h[k]; g >= 0; g = next[g]) { const b = g * 3; if (Q[a] !== Q[b] || Q[a + 1] !== Q[b + 1] || Q[a + 2] !== Q[b + 2]) continue; const m = L[g], u = N[b] / m, v = N[b + 1] / m, w = N[b + 2] / m; if (nx * u + ny * v + nz * w < 0.7) continue; x += u; y += v; z += w; }
        const e = l / (Math.sqrt(x * x + y * y + z * z) || 1); O[a] = x * e; O[a + 1] = y * e; O[a + 2] = z * e;
      }
      N.set(O);
    }

    // --- the Waco. Its own metres: x from the tip of the nose to the tail, y over the ground when it stands level on its wheels, z to port.
    // [x, belly, sill or half-way line, top, half width]
    const WT = [[0, 1.26, 1.46, 1.66, 0.56], [0.16, 1.03, 1.86, 1.9, 0.66], [0.45, 0.93, 1.88, 2.2, 0.74], [0.84, 0.86, 1.88, 2.48, 0.8], [1.24, 0.81, 1.88, 2.65, 0.85], [1.42, 0.78, 1.88, 2.72, 0.89], [3.17, 0.75, 1.94, 2.75, 0.965], [4.2, 0.73, 1.94, 2.8, 0.975], [5.2, 0.73, 1.92, 2.67, 0.955], [6.3, 0.735, 1.88, 2.49, 0.9], [8.07, 0.95, 1.9, 2.43, 0.8], [10, 1.09, 1.9, 2.36, 0.64], [12.14, 1.28, 1.92, 2.28, 0.4], [13.6, 1.41, 1.95, 2.25, 0.17], [14.4, 1.72, 2.05, 2.24, 0.06]];
    const wAt = x => { let i = 0; while (i + 2 < WT.length && WT[i + 1][0] < x) i++; const a = WT[i], b = WT[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); };
    /** Ten corners: two on the roof, then down the port side (under the roof, at the sill, at the belly), the belly, and up again. */
    const wRing = (q, lod, slant) => { const [x, yb, ys, yt, hw] = q, c = lod ? 0 : Math.min(0.13, hw * 0.3, (yt - ys) * 0.5), b = lod ? 0 : Math.min(0.09, hw * 0.3), X = y => x + (slant || 0) * (y - yb) / (yt - yb), P = (y, z) => [X(y), y, z]; return [P(yt, c - hw), P(yt, hw - c), P(yt - c, hw), P(ys, hw), P(yb + b, hw), P(yb, hw - b), P(yb, b - hw), P(yb + b, -hw), P(ys, -hw), P(yt - c, -hw)]; };
    const WS = [10, 10.35, 10.7, 11.05, 11.4, 11.75], WHINGE = [1.72, 2.72], WWHEEL = 3.94;
    function wacoNose(G, lod, smash) {
      const od = GP.od, R = [0, 1, 2, 3, 4].filter(i => !lod || i !== 3 && i !== 2 || i === 2 && lod < 2).map(i => wRing(WT[i], lod)); R.push(wRing(WT[5], lod, 0.3)); if (smash) for (const g of R) for (let j = 0; j < 10; j++) { const h = hsh(j, R.indexOf(g), 3, 8), k = 1 - clamp(g[j][0] / 1.6, 0, 1); g[j] = [g[j][0] + k * (0.5 + h * 0.4), g[j][1] - k * (h * 0.5), g[j][2] * (1 + k * 0.2) + (h - 0.5) * 0.3 * k]; }
      const n = R.length; hull(G, R, (i, j) => j === 0 || j === 1 || j === 9 ? (smash && hsh(i, j, 1, 2) < 0.5 ? null : mulc(GP.glass, 0.8 + hsh(i, j, 7, 1) * 0.5)) : (j === 2 || j === 8) && i > 0 ? (smash && j === 2 ? null : GP.pane) : mulc(od, 0.94 + hsh(i, j, 2, 1) * 0.1));
      { const F = R[0]; G.quad(F[2], F[1], F[0], F[9], mulc(od, 0.9)); G.quad(F[3], F[2], F[9], F[8], mulc(od, 0.9)); G.quad(F[4], F[3], F[8], F[7], od); G.quad(F[5], F[4], F[7], F[6], od); } if (lod > 1) return;
      // the frames of the glazing: five along, one at each rib, the sill
      const w = lod ? 0.1 : 0.065, fr = mulc(od, 0.72); for (const t of lod ? [0.5] : [0.02, 0.27, 0.5, 0.73, 0.98]) for (let i = 0; i + 1 < n; i++) { const a = lerp3(R[i][0], R[i][1], t), b = lerp3(R[i + 1][0], R[i + 1][1], t), d = [b[0] - a[0], b[1] - a[1], 0], l = Math.hypot(d[0], d[1]) || 1; lath(G, a, b, w, [-d[1] / l, d[0] / l, 0], fr); }
      for (let i = 1; i < n; i++) { const a = R[i][0], b = R[i][1], p = R[i - 1][0], d = [a[0] - p[0], a[1] - p[1]], l = Math.hypot(d[0], d[1]) || 1; lath(G, a, b, w, [-d[1] / l, d[0] / l, 0], fr, 0.02); if (lod) continue; for (const s of [2, 8]) lath(G, R[i][s], R[i][s + (s < 5 ? 1 : 0)], w, [0, 0, s < 5 ? 1 : -1], fr); }
      if (lod) return; for (const s of [3, 8]) for (let i = 1; i + 1 < n; i++) lath(G, R[i][s], R[i + 1][s], 0.06, [0, 0, s < 5 ? 1 : -1], fr, 0.018);
      G.bar([1.5, 2.72, -0.72], [0.95, 3.02, -0.66], 0.045, 0.045, GP.tube); G.bar([0.75, 2.45, -0.62], [0.95, 3.02, -0.66], 0.045, 0.045, GP.tube); G.bar([0.95, 3.02, -0.66], [0.72, 3.02, -0.66], 0.05, 0.05, GP.tube);
    }
    /** Port (s 1) or starboard wing, from station a to the tip or to the break at `to`. */
    const wWing = (s, from, to, lod) => { const Z = [[0.93, 3.17, 6.37, 2.47, 0.42], [11.3, 3.17, 6.37, 2.74, 0.38], [12.05, 3.33, 5.75, 2.77, 0.3], [12.5, 3.72, 5.1, 2.79, 0.18], [12.75, 4.25, 4.65, 2.8, 0.06]], at = z => { let i = 0; while (i + 2 < Z.length && Z[i + 1][0] < z) i++; const a = Z[i], b = Z[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); }; const cut = lod > 1 ? [11.3, 12.5] : [...(lod ? [6] : [4.2, 7.6]), 11.3, 12.05, ...(lod ? [] : [12.5]), 12.75]; const L = [from, ...cut.filter(z => z > from + 0.05 && z < to - 0.05), to].map(at); return L.map(q => [q[0] * s, q[1], q[2], q[3], q[4]]); };
    function wacoWing(G, lod, s, from, to, od) {
      const S = wWing(s, from, to, lod), top = (i, q) => mulc(od, (q === 0 ? 0.92 : 1) * (0.95 + hsh(i, q, s + 2, 4) * 0.08)); foil(G, lod, S, top, () => GP.grey); if (lod > 1) return S;
      const Y = (z, x) => foilY(S, z, x); // the aileron's gap, the spoiler's slot, the rib tapes
      const A = [Math.max(from, 6.67), Math.min(to, 11.45)]; if (A[1] - A[0] > 1) { const a = z => [5.55, Y(z, 5.55), z * s]; lath(G, a(A[0]), a(A[1]), 0.07, [0, 1, 0], mulc(od, 0.45), 0.012); for (const z of A) lath(G, [5.55, Y(z, 5.55), z * s], [6.36, Y(z, 6.36), z * s], 0.06, [0, 1, 0], mulc(od, 0.45), 0.012); }
      if (!lod) { if (from < 3.6 && to > 5.8) lath(G, [4.16, Y(3.66, 4.16), 3.66 * s], [4.16, Y(5.7, 4.16), 5.7 * s], 0.16, [0, 1, 0], mulc(od, 0.6), 0.012); for (let z = 1.55; z < Math.min(to, 11.4); z += 1.15) if (z > from) { lath(G, [3.42, Y(z, 3.42), z * s], [4.3, Y(z, 4.3), z * s], 0.05, [0, 1, 0], mulc(od, 1.16), 0.01); lath(G, [4.3, Y(z, 4.3), z * s], [6.3, Y(z, 6.3), z * s], 0.05, [0, 1, 0], mulc(od, 1.16), 0.01); } }
      if (s > 0 && to > 12 && from < 9) starBar(G, (u, v, o) => [4.62 - v, Y(10.1 - u, 4.62 - v) + o, 10.1 - u], 0.85, lod, 1.5);
      return S;
    }
    function wacoGear(G, lod, part) {
      const t = GP.tube, k = mulc(GP.od, 0.8); for (const s of [-1, 1]) { if (part !== 'struts') { wheel(G, lod, WWHEEL, 0.39, 1.78 * s, 0.39, 0.27, s); if (lod < 2) { G.bar([WWHEEL, 0.42, 1.62 * s], [WWHEEL + 0.15, 0.84, 0.93 * s], 0.09, 0.07, t); G.bar([WWHEEL, 0.45, 1.6 * s], [WWHEEL + 0.05, 2.3, 0.98 * s], 0.12, 0.1, k); } }
        if (part !== 'wheels' && !(part && part.off === s)) { const y = 2.42, a = [4.12, 0.85, 0.95 * s]; G.bar(a, [3.98, y, 5 * s], lod > 1 ? 0.2 : 0.17, 0.09, k); G.bar(a, [5.6, y - 0.02, 5 * s], lod > 1 ? 0.18 : 0.13, 0.08, k); if (lod < 2) { G.bar([4.06, 1.62, 2.95 * s], [4.0, y - 0.03, 2.95 * s], 0.07, 0.06, k); G.bar([4.85, 1.62, 2.95 * s], [5.1, y - 0.03, 2.95 * s], 0.07, 0.06, k); } } }
      if (lod > 1) return; for (const s of [-0.8, 0.8]) { G.box(1.1, 0.63, s - 0.09, 3.5, 0.69, s + 0.09, t); G.box(1.0, 0.65, s - 0.09, 1.12, 0.76, s + 0.09, t); if (!lod) { G.box(4.7, 0.6, s - 0.08, 6, 0.66, s + 0.08, t); for (const x of [1.45, 2.3, 3.2, 4.95, 5.75]) G.box(x - 0.05, 0.62, s - 0.05, x + 0.05, 0.78, s + 0.05, GP.dark); } }
    }
    const WFIN = [[9.04, 2.38], [10.16, 2.55], [11.1, 2.8], [12.14, 3.2], [12.45, 3.46], [12.62, 3.72], [12.93, 4.57], [13.12, 4.84], [13.57, 5], [13.97, 4.89], [14.26, 4.53], [14.55, 3.8], [14.7, 3], [14.71, 2.2], [14.55, 1.84], [14.2, 1.5], [13.75, 1.4], [13.5, 2.2]];
    /** The hull behind the cockpit up to x1, with door, portholes, marks; and the tail. */
    function wacoHull(G, lod, x0, x1, od, o) {
      const X = lod > 1 ? [1.42, 5.2, 10, 11.75, 14.4] : lod ? [1.42, 3.17, 4.2, 6.3, 8.07, 10, 10.35, 10.7, 11.05, 11.4, 11.75, 13.6, 14.4] : [1.42, 3.17, 3.7, 4.2, 5.2, 6.3, 8.07, 9, ...WS, 12.14, 12.9, 13.6, 14.4], L = [x0, ...X.filter(x => x > x0 + 0.05 && x < x1 - 0.05), x1], R = L.map((x, i) => wRing(wAt(x), lod, !i && x0 < 1.5 ? 0.3 : 0));
      const c = (i, j) => { const x = (L[i] + L[i + 1]) / 2, low = j > 2 && j < 8, st = x > WS[0] && x < WS[5]; if (st && low) return lod > 1 ? mixc(GP.white, GP.black, 0.42) : Math.floor((x - 10) / 0.35) & 1 ? GP.black : GP.white; if (j > 3 && j < 7) return GP.grey; if (o && o.torn && !lod && hsh(i, j, o.torn, 3) < 0.16 && x < 6) return null; return j < 3 && hsh(i, j, 5, 5) < 0.3 ? GP.odk : mulc(od, (j > 2 ? 0.9 : 1) * (0.95 + hsh(i, j, 9, 1) * 0.1)); };
      hull(G, R, c); if (o && o.torn && !lod) hull(G, R.slice(0, 6).map(g => g.map(p => [p[0], p[1] + (p[1] > 1.8 ? -0.05 : 0.05), p[2] * 0.95])), () => GP.in, true); if (lod > 1) return R; const sd = (x, y, s) => { const q = wAt(x); return [x, y, s * (q[4] + 0.004)]; };
      for (const s of [-1, 1]) { const f = (cx, cy) => (u, v, h) => { const x = cx + u * s, p = sd(x, cy + v, s); return [p[0], p[1], p[2] + s * h]; };
        for (const q of [[2.59, 2.14], [3.5, 2.12], [4.68, 2.07], [5.7, 2.0]]) if (q[0] > x0 && q[0] < x1) { if (lod) bars(G, f(q[0], q[1]), -0.15, 0.15, -0.15, 0.15, 0.012, GP.dark); else { fan(G, f(q[0], q[1]), 0.2, 8, 0.01, mulc(od, 1.3)); fan(G, f(q[0], q[1]), 0.155, 8, 0.018, GP.dark); } }
        if (x1 > 6.2 && x0 < 5) { const d = f(5.62, 1.5); bars(G, d, -0.37, 0.37, -0.68, 0.72, 0.02, o && o.shut ? mulc(od, 0.82) : GP.dark); if (!lod && o && !o.shut) for (const k of [-0.37, 0.37]) bars(G, d, k - 0.03, k + 0.03, -0.7, 0.74, 0.028, mulc(od, 1.2)); }
        if (x1 > 10 && x0 < 8) starBar(G, f(8.95, 1.72), 0.46, lod); }
      return R;
    }
    function wacoTail(G, lod, od) {
      plate(G, WFIN, 0, 0.2, [[1.42, 1.85, 2.2, 2.4, 2.58, 2.85, 3.2, 3.5, 3.95, 4.5, 4.84, 5], [1.42, 2.2, 2.42, 2.85, 3.4, 4.5, 4.92], [1.6, 2.42, 3.3, 4.9]][lod], y => mulc(y > 4.1 ? mixc(od, GP.odk, 0.6) : od, 0.96), !lod);
      // the tailplane, a rounded leading corner, struts under it
      for (const s of [-1, 1]) foil(G, Math.max(1, lod), [[0.1, 12.14, 13.95, 2.28, 0.17], [2.75, 12.14, 13.95, 2.28, 0.14], [3.15, 12.4, 13.75, 2.28, 0.1], ...(lod > 1 ? [] : [[3.35, 12.75, 13.5, 2.28, 0.05]])].map(q => [q[0] * s, q[1], q[2], q[3], q[4]]), () => od, () => GP.grey); if (lod > 1) return;
      for (const s of [-1, 1]) { lath(G, [13.02, 2.33, 0.3 * s], [13.02, 2.33, 3.1 * s], 0.05, [0, 1, 0], mulc(od, 0.5), 0.05); G.bar([13, 1.5, 0.15 * s], [13, 2.22, 1.5 * s], 0.06, 0.04, GP.tube); lath(G, [13.5, 2.3, 0.06 * s], [13.5, 4.9, 0.035 * s], 0.05, [0, 0, s], mulc(od, 0.45), 0.05); if (!lod) { for (let i = 0; i < 6; i++) { const w = 0.1 + hsh(i, s, 4, 4) * 0.08, u = 12.75 + i * 0.27; G.quad(s > 0 ? [u, 3.12, 0.12] : [u + w, 3.12, -0.12], s > 0 ? [u + w, 3.12, 0.12] : [u, 3.12, -0.12], s > 0 ? [u + w, 3.38, 0.12] : [u, 3.38, -0.12], s > 0 ? [u, 3.38, 0.12] : [u + w, 3.38, -0.12], GP.yel); } G.bar([13.1, 2.4, 1.1 * s], [13.35, 4.1, 0.05 * s], 0.025, 0.025, GP.tube); } }
      G.bar([13.25, 1.42, 0], [13.6, 1.05, 0], 0.07, 0.07, GP.tube); if (!lod) wheel(G, 1, 13.62, 1.06, 0, 0.11, 0.09, 1);
    }
    /** What a man sees through the open front: floor, frames, the benches folded away. */
    function wacoRoom(G, lod, x0, x1) { const q = wAt(3), a = 0.82, y0 = 0.86, y1 = 2.6; if (lod) { G.quad([x0 + 0.25, y0, a], [x0 + 0.25, y0, -a], [x0 + 0.45, y1, -a], [x0 + 0.45, y1, a], GP.dark); return; } G.quad([x0, y0, a], [x1, y0, a], [x1, y0, -a], [x0, y0, -a], GP.ply); G.quad([x0, y1, -a], [x1, y1 - 0.2, -a], [x1, y1 - 0.2, a], [x0, y1, a], mulc(GP.in, 0.8)); G.quad([x0, y0, -a], [x1, y0, -a], [x1, y1 - 0.2, -a], [x0, y1, -a], GP.in); G.quad([x1, y0, a], [x0, y0, a], [x0, y1, a], [x1, y1 - 0.2, a], GP.in); G.quad([x1, y0, a], [x1, y0, -a], [x1, y1 - 0.2, -a], [x1, y1 - 0.2, a].map((v, i) => v), GP.dark);
      for (const s of [-1, 1]) { for (let x = x0 + 0.3; x < x1; x += 1.05) G.bar([x, y0, s * (a - 0.03)], [x + 0.5, y1 - 0.15, s * (a - 0.03)], 0.035, 0.035, GP.tube); G.bar([x0, 1.7, s * (a - 0.03)], [x1, 1.68, s * (a - 0.03)], 0.035, 0.035, GP.tube); G.box(x0 + 0.6, 1.28, s > 0 ? a - 0.34 : -a, x1 - 0.4, 1.33, s > 0 ? a : 0.34 - a, GP.ply); } }
    /** Through a frame tipped by `p` (nose up positive) and rolled by `q` about the ground under the wheels at xw. */
    function tipped(G, xw, p, q, y, f) { const c = Math.cos(p), s = Math.sin(p), cr = Math.cos(q), sr = Math.sin(q), X = [c, -s, 0], Y = [s * cr, c * cr, sr], Z = cross(X, Y); G.frame([-xw * X[0], -xw * X[1] + (y || 0), -xw * X[2]], X, Y, Z); f(); G.pop(); }
    function turnedAt(G, x, y, a, f) { const c = Math.cos(a), s = Math.sin(a); G.frame([x - c * x + s * y, y - s * x - c * y, 0], [c, s, 0], [-s, c, 0], [0, 0, 1]); f(); G.pop(); }
    function rags(G, x, y, z, n, col, seed, w) { for (let i = 0; i < n; i++) { const h = k => hsh(i, k, seed, 6), a = h(1) * TAU, r = w * (0.3 + h(2) * 0.8), s = 0.16 + h(3) * 0.4, P = [x + Math.cos(a) * r, y + h(4) * 0.12, z + Math.sin(a) * r]; G.sheet([[P[0] - s, P[1] + 0.03, P[2] - s * h(5)], [P[0] + s * h(6), P[1] + 0.03, P[2] - s], [P[0] + s, P[1] + 0.05 + h(7) * 0.3, P[2] + s * h(8)], [P[0] - s * h(9), P[1] + 0.03, P[2] + s]], mulc(h(10) < 0.4 ? GP.grey : col, 0.7 + h(11) * 0.6)); } }
    function waco(G, lod, st, v) {
      const od = v & 1 ? GP.od : mixc(GP.od, GP.odk, 0.35), body = (x0, x1, o) => { wacoHull(G, lod, x0, x1, od, o); };
      if (st === 'burnt') { burnt(G, lod, WT[14][0], 25.5, 3.2, WWHEEL + 0.6, v, true); return; }
      if (st === 'open') { tipped(G, WWHEEL, -0.232, 0, 0, () => { body(1.42, 14.4, {}); wacoTail(G, lod, od); for (const s of [-1, 1]) wacoWing(G, lod, s, 0.93, 12.75, od); wacoGear(G, lod); wacoRoom(G, lod, 1.55, 6.2); turnedAt(G, WHINGE[0], WHINGE[1], -1.42, () => { wacoNose(G, lod); if (lod < 2) { const q = wRing(WT[5], 1, 0.3); G.quad(q[1], q[0], q[6], q[5], GP.dark); } }); if (!lod) { for (const s of [-0.7, 0.7]) G.bar([1.55, 2.6, s], [0.2, 3.6, s], 0.03, 0.03, GP.tube); } });
        if (lod < 2) for (const s of [-0.62, 0.62]) G.obox([-3.35, 0.13, s], [0.75, 0.025, 0.19], 0, GP.ply, 0); return; }
      if (st === 'shut') { tipped(G, WWHEEL, 0.098, 0, 0, () => { wacoNose(G, lod); body(1.42, 14.4, { shut: v & 2 }); wacoTail(G, lod, od); for (const s of [-1, 1]) wacoWing(G, lod, s, 0.93, 12.75, od); wacoGear(G, lod); }); return; }
      if (!(v & 2)) { // it ran into something: the cockpit stove in, off its wheels, one wing on the ground, the other broken off outside the strut
        const s = v & 1 ? 1 : -1; tipped(G, WWHEEL, -0.03, s * 0.115, -0.72, () => { wacoNose(G, lod, true); body(1.42, 14.4, { torn: 5 + v }); wacoTail(G, lod, od); wacoWing(G, lod, s, 0.93, 12.75, od); wacoWing(G, lod, -s, 0.93, 6.1, od); wacoGear(G, lod, 'struts'); if (lod < 2) for (let i = 0; i < 4; i++) G.bar([3.3 + i * 0.8, 2.5, -s * 6.05], [3.4 + i * 0.75, 2.35 + hsh(i, 1, 1, v) * 0.3, -s * (6.5 + hsh(i, 2, 1, v) * 0.7)], 0.09, 0.05, GP.ply); });
        G.push(1.6, 0, -s * 1.2, s * 0.42); G.frame([0, -2.05, 0], [1, 0, 0], [0, 1, 0.05 * s], [0, -0.05 * s, 1]); G.push(-WWHEEL, 0, 0); wacoWing(G, lod, -s, 6.4, 12.75, od); G.pop(); G.pop(); G.pop();
        if (lod < 2) { rags(G, -3.2, 0, 0, lod ? 4 : 12, od, v, 2.2); rags(G, 1, 0, -s * 6, lod ? 3 : 8, od, v + 3, 1.6); wheel(G, lod, 2.4, 0.3, -s * 1.9, 0.39, 0.27, 1); G.frame([-1.9, 0.14, s * 2.7], [1, 0, 0], [0, 0.1, -0.995], [0, 0.995, 0.1]); wheel(G, lod, 0, 0, 0, 0.39, 0.27, 1); G.pop(); }
      } else { // it went over a ditch: the hull broken behind the wing, the tail lying aside
        const s = v & 1 ? 1 : -1; tipped(G, WWHEEL, -0.16, s * 0.05, -0.45, () => { wacoNose(G, lod, true); body(1.42, 8, { torn: 9 + v }); if (lod < 2) { const q = wRing(wAt(7.9), 1); G.quad(q[0], q[1], q[5], q[6], GP.dark); for (let i = 0; i < 5; i++) { const z = (i - 2) * 0.32; G.bar([7.9, 1.1 + (i & 1) * 1.2, z], [8.5 + hsh(i, 3, v, 1) * 0.5, 1.0 + (i & 1) * 1.0, z * 1.2], 0.05, 0.05, GP.tube); } } wacoWing(G, lod, s, 0.93, 12.75, od); wacoWing(G, lod, -s, 0.93, 11.6, od); wacoGear(G, lod, 'struts'); });
        G.push(4.9, -0.62, -s * 1.0, s * 0.5); G.push(-8.2, 0, 0); wacoHull(G, lod, 8.2, 14.4, od, {}); wacoTail(G, lod, od); if (lod < 2) { const q = wRing(wAt(8.25), 1); G.quad(q[1], q[0], q[6], q[5], GP.dark); } G.pop(); G.pop(); if (lod < 2) { rags(G, 4.4, 0, 0, lod ? 4 : 11, od, v, 1.9); rags(G, -3.4, 0, 0, lod ? 3 : 7, od, v + 5, 1.8); }
      }
    }
    /** What a fire left: the scorched ground in the shape of the machine, and of a Waco its tubes. */
    function burnt(G, lod, len, span, chord, xw, v, tubes) {
      const e = (x, z, w, d, c) => { const n = lod > 1 ? 8 : 16, P = [], sq = q => Math.sign(q) * Math.pow(Math.abs(q), 0.42); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, k = 0.86 + hsh(i, v, x * 9 | 0, z * 7 | 0) * 0.28; P.push([x + sq(Math.cos(a)) * w * k, 0.05, z - sq(Math.sin(a)) * d * (0.94 + k * 0.06)]); } G.deck(() => { for (let i = 0; i < n; i++) G.tri([x, 0.07, z], P[i], P[(i + 1) % n], c); }); };
      e(len / 2 - xw, 0, len / 2, 1.5, GP.ash); for (const s of [-1, 1]) e(0.6, s * span / 4, chord * 0.5, span / 4, GP.ash); e(len - xw - 1, 0, 1.1, span * 0.17, GP.ash); e(-0.4, 0, 2, 1.9, GP.ash2); if (lod > 1) return;
      const n = lod ? 5 : 11; for (let i = 0; i < n; i++) { const h = k => hsh(i, k, v, 12), x = -3 + i * 6 / n; if (tubes) { G.bar([x, 0.1, -0.8], [x + h(1) * 0.8, 0.5 + h(2) * 1.4, -0.7 + h(3) * 0.4], 0.05, 0.05, GP.ash2); G.bar([x + h(1) * 0.8, 0.5 + h(2) * 1.4, -0.7 + h(3) * 0.4], [x + 0.8, 0.2 + h(4), 0.8], 0.05, 0.05, GP.ash2); } else G.bar([x, 0.08, h(1) * 2 - 1], [x + h(2) * 1.6, 0.12 + h(3) * 0.5, h(4) * 2 - 1], 0.14, 0.1, GP.ash); }
      for (const s of [-1, 1]) wheel(G, 1, 0.1, 0.2, s * (tubes ? 1.75 : 2.5), 0.3, 0.2, s); if (!lod && tubes) for (let i = 0; i < 5; i++) { const h = hsh(i, 9, v, 1); G.bar([len - xw - 2.6 + i * 0.55, 0.05, 0.4], [len - xw - 2.2 + i * 0.5, 0.5 + h * 0.9, 0.5 - h * 0.3], 0.04, 0.04, GP.ash2); }
    }

    // --- the Horsa, in the same way. [x, belly, top, half width] over a hull that stands 0.9 m clear.
    const HWHEEL = 8.62, HT = [[0.02, 1.68, 1.9, 0.12], [0.17, 1.4, 2.12, 0.6], [0.59, 1.18, 2.68, 0.92], [1.22, 0.96, 3.14, 1.12], [1.57, 0.9, 3.25, 1.17], [2.6, 0.9, 3.25, 1.175], [12.05, 0.9, 3.25, 1.175], [12.9, 1.03, 3.25, 1.1], [15.1, 1.33, 3.25, 0.84], [17.1, 1.6, 3.22, 0.5], [18.5, 1.76, 3.05, 0.24], [19.4, 1.88, 2.9, 0.06]], HJ = 12.05;
    const hAt = x => { let i = 0; while (i + 2 < HT.length && HT[i + 1][0] < x) i++; const a = HT[i], b = HT[i + 1], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); };
    const HN = [14, 8, 5], hRing = (x, lod) => { const q = hAt(x), n = HN[lod], R = [], cy = (q[1] + q[2]) / 2, ry = (q[2] - q[1]) / 2, ph = lod > 1 ? 0 : Math.PI / n; for (let i = 0; i < n; i++) { const a = -ph + i / n * TAU; R.push([x, cy + Math.cos(a) * ry, Math.sin(a) * q[3]]); } return R; };
    const HFIN = [[17.05, 3.2], [17.3, 3.95], [18.06, 5.75], [18.27, 6.05], [18.69, 6.25], [19.04, 6.18], [19.34, 5.9], [19.6, 5.42], [19.85, 4.8], [20.05, 4.2], [20.4, 3.1], [20.42, 2.75], [20.2, 2.24], [19.87, 1.98], [19.3, 1.86], [18.6, 1.85], [18.3, 2.6]];
    const HS = [13.7, 14.31, 14.92, 15.53, 16.14, 16.75], HWS = [4.9, 5.51, 6.12, 6.73, 7.34, 7.95];
    const camo = (i, j, q, lod) => (lod > 1 ? (i + j + q) & 1 : hsh(i, j, q, 21) < 0.48) ? GP.be : GP.bg;
    function horsaHull(G, lod, x0, x1, v, o) {
      const n = HN[lod], X = lod > 1 ? [0.59, 1.57, HJ, 14, 16.6, 18.5] : lod ? [0.17, 0.59, 1.57, 5, 9, HJ, ...HS, 18.5, 19.4] : [0.17, 0.59, 1.22, 1.57, 2.6, 4.2, 5.9, 7.6, 9.3, 10.7, HJ, 12.9, ...HS, 17.6, 18.5, 19.4], L = [x0, ...X.filter(x => x > x0 + 0.03 && x < x1 - 0.03), x1], R = L.map(x => hRing(x, lod)); if (o && o.smash) R.forEach((g, i) => { const k = 1 - clamp(L[i] / 2.7, 0, 1); if (k > 0) R[i] = g.map((p, j) => { const h = hsh(j, i, v, 8); return [p[0] + k * (0.8 + h * 0.7), p[1] - k * h * 0.75, p[2] * (1 + k * 0.25) + (h - 0.5) * 0.7 * k]; }); });
      const up = j => { const a = (j + 0.5) / n * TAU - (lod > 1 ? 0 : Math.PI / n); return Math.cos(a); };
      const col = (i, j) => { const x = (L[i] + L[i + 1]) / 2, y = up(j); if (x > HS[0] && x < HS[5]) return lod > 1 ? mixc(GP.white, GP.black, 0.35) : Math.floor((x - HS[0]) / 0.61) & 1 ? GP.black : GP.white; if (x < 1.57 && y > -0.12 && x > 0.17) return o && o.smash && hsh(i, j, v, 6) < 0.6 ? null : mulc(lod > 1 ? GP.pane : GP.glass, 0.7 + hsh(i, j, 7, 1) * 0.5); if (o && o.torn && !lod && x < 9 && hsh(i, j, o.torn, 4) < 0.2) return null; return y < -0.3 ? GP.night : mulc(lod > 1 ? camo(i, 0, v, lod) : camo((x / 2.3 | 0) + 3, y > 0.6 ? 1 : 0, v), 0.94 + hsh(i, j, 3, 2) * 0.12); };
      hull(G, R, col); if (x0 < 0.1) { const F = R[0]; for (let i = 1; i + 1 < n; i++) G.tri(F[0], F[i + 1], F[i], GP.night); } if (o && o.torn && !lod) hull(G, R.slice(0, 9).map(g => g.map(p => [p[0], 2.07 + (p[1] - 2.07) * 0.96, p[2] * 0.96])), () => mulc(GP.ply, 0.6), true);
      if (lod > 1) return; const at = (x, h, s, e) => { const q = hAt(x), cy = (q[1] + q[2]) / 2, ry = (q[2] - q[1]) / 2, t = clamp((h - cy) / ry, -1, 1), c = Math.sqrt(1 - t * t); return [x, h + t * e, s * (c * (q[3] + 0.01) + e * c)]; };
      if (x0 < 1) { const w = lod ? 0.11 : 0.06, fr = mulc(GP.bg, 0.8); for (let i = 0; i + 1 < L.length && L[i] < 1.5; i++) { for (let j = 0; j < n; j++) { const y = Math.cos(-(lod > 1 ? 0 : Math.PI / n) + j / n * TAU); if (y < -0.05 || (lod && j & 1)) continue; const a = R[i][j], b = R[i + 1][j], N = [-(b[1] - a[1]) * 0.6, y, Math.sin(-Math.PI / n + j / n * TAU)], l = Math.hypot(N[0], N[1], N[2]); lath(G, a, b, w, N.map(q => q / l), fr); } if (!lod && i > 0) for (let j = 0; j < n; j++) { const a = R[i][j], k = R[i][(j + 1) % n], y = up(j); if (y < -0.12) continue; const N = [-0.35, y, Math.sin((j + 0.5) / n * TAU - Math.PI / n)], l = Math.hypot(N[0], N[1], N[2]); lath(G, a, k, w, N.map(q => q / l), fr, 0.02); } } }
      for (const s of [-1, 1]) { for (const x of [4.76, 5.6, 6.94, 8.4, 9.76, 10.6]) if (x > x0 && x < x1) { const f = (u, w, e) => at(x + u * s, 2.22 + w, s, e); if (lod) bars(G, f, -0.14, 0.14, -0.14, 0.14, 0.012, GP.dark); else fan(G, f, 0.15, 8, 0.012, GP.dark); }
        if (x0 < 13 && x1 > 13.6) rings(G, (u, w, e) => at(12.95 + u * s, 2.12 + w, s, e), [[0.68, GP.yel], [0.6, GP.blue], [0.36, GP.white], [0.22, GP.red]], lod); }
      // the freight door to port behind the cockpit, let down as a ramp
      if (x0 < 2.5 && x1 > 5.2) { const P = (x, h, e) => at(x, h, 1, e), dk = o && o.door ? GP.dark : mulc(GP.bg, 0.6); for (let i = 0; i < 3; i++) { const a = 1.3 + i * 0.52, b = a + 0.52; if (o && o.door) G.quad(P(2.62, a, 0.015), P(4.9, a, 0.015), P(4.9, b, 0.015), P(2.62, b, 0.015), dk); } if (!(o && o.door)) for (const q of [[2.62, 1.3, 2.62, 2.86], [4.9, 1.3, 4.9, 2.86]]) for (let i = 0; i < 3; i++) lath(G, P(q[0], lerp(q[1], q[3], i / 3), 0), P(q[2], lerp(q[1], q[3], (i + 1) / 3), 0), 0.05, [0, 0.2, 0.98], dk, 0.016); }
    }
    /** Its wing: straight behind, the leading edge swept back outside the wheels; flaps let down. */
    const hWing = (s, from, to, lod) => { const Z = [[0.6, 5.9, 10.72, 2.86, 0.86], [3.4, 5.98, 10.72, 2.86, 0.84], [4.9, 6.18, 10.72, 2.93, 0.76], [8.4, 6.98, 10.72, 3.12, 0.55], [12.4, 8.2, 10.6, 3.34, 0.32], [13.1, 8.62, 10.35, 3.38, 0.2], [13.41, 9.1, 10.0, 3.4, 0.08]], at = z => { let i = 0; while (i + 2 < Z.length && Z[i + 1][0] < z) i++; const a = Z[i], b = Z[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, k) => lerp(v, b[k], t)); }; const cut = lod > 1 ? [4.9, 13.1] : [3.4, ...HWS, 10.2, 12.4, 13.1, 13.41]; return [from, ...cut.filter(z => z > from + 0.05 && z < to - 0.05), to].map(at).map(q => [q[0] * s, q[1], q[2], q[3], q[4]]); };
    function horsaWing(G, lod, s, from, to, v, full) {
      const S = hWing(s, from, to, lod), mid = i => Math.abs(S[i][0] + S[i + 1][0]) / 2, st = (z, c, on) => on && z > 4.9 && z < 7.95 ? (lod > 1 ? mixc(GP.white, GP.black, 0.35) : Math.floor((z - 4.9) / 0.61) & 1 ? GP.black : GP.white) : c;
      foil(G, lod, S, (i, q) => st(mid(i), mulc(lod > 1 ? camo(i, s > 0 ? 1 : 0, v, lod) : camo((mid(i) / 2.6 | 0) + (s > 0 ? 11 : 3), q > 2 ? 1 : 0, v + 3), q ? 1 : 0.94), full), i => st(mid(i), GP.night, true)); if (lod > 1) return; const Y = (z, x) => foilY(S, z, x);
      for (const e of [[0.95, 4.2], [4.3, 8.3], [8.5, 13]]) { const a = Math.max(from, e[0]), b = Math.min(to, e[1]); if (b - a < 0.8) continue; const x = 9.75; lath(G, [x, Y(a, x), a * s], [x, Y(b, x), b * s], 0.07, [0, 1, 0], GP.dark, 0.012); lath(G, [x, Y(b, x), b * s], [10.68, Y(b, 10.68), b * s], 0.06, [0, 1, 0], GP.dark, 0.012); if (!lod && e[0] < 8) { const p = z => { const q = hAt(0); return [[9.7, 2.72 + z * 0.02, z * s], [10.45, 2.16 + z * 0.02, z * s]]; }, A = p(a), B = p(b); G.sheet([A[0], A[1], B[1], B[0]], GP.night); } }
      if (to > 11 && from < 8) rings(G, (u, w, e) => { const z = 9.15 - u, x = 8.75 - w; return [x, Y(z, x) + e, z * s]; }, [[0.82, GP.blue], [0.36, GP.red]], lod);
    }
    function horsaTail(G, lod, v) {
      plate(G, HFIN, 0, 0.3, [[1.87, 2.24, 2.75, 3.2, 3.95, 4.8, 5.42, 5.9, 6.18, 6.25], [1.87, 2.5, 3.2, 4.4, 5.6, 6.2], [1.9, 3.2, 5.2, 6.2]][lod], y => y > (v & 1 ? 4.3 : 3.3) ? GP.bg : GP.be, !lod);
      for (const s of [-1, 1]) { foil(G, Math.max(1, lod), [[0.1, 17.42, 19.66, 4.02, 0.24], [4.4, 17.52, 19.6, 4.04, 0.18], ...(lod > 1 ? [[4.9, 17.8, 19.4, 4.04, 0.1]] : [[4.75, 17.7, 19.5, 4.04, 0.13], [4.92, 18.05, 19.2, 4.04, 0.05]])].map(q => [q[0] * s, q[1], q[2], q[3], q[4]]), i => camo(i, 6 + s, v), () => GP.night); if (lod > 1) continue;
        lath(G, [18.75, 4.14, 0.3 * s], [18.75, 4.12, 4.7 * s], 0.06, [0, 1, 0], GP.dark, 0.06); G.bar([18.05, 1.95, 0.24 * s], [17.75, 3.94, 2.3 * s], 0.13, 0.08, GP.night); G.bar([18.6, 2.0, 0.2 * s], [18.6, 3.94, 2.3 * s], 0.1, 0.07, GP.night); lath(G, [19.05, 2.7, 0.13 * s], [18.85, 6.1, 0.07 * s], 0.06, [0, 0, s], GP.dark, 0.03);
        if (!lod) for (const q of [[17.95, GP.red], [18.2, GP.white], [18.45, GP.blue]]) G.quad(s > 0 ? [q[0], 4.32, 0.17] : [q[0] + 0.24, 4.32, -0.17], s > 0 ? [q[0] + 0.24, 4.32, 0.17] : [q[0], 4.32, -0.17], s > 0 ? [q[0] + 0.24, 4.9, 0.16] : [q[0], 4.9, -0.16], s > 0 ? [q[0], 4.9, 0.16] : [q[0] + 0.24, 4.9, -0.16], q[1]); }
    }
    function horsaGear(G, lod, off) { const t = GP.night; if (!off) for (const s of [-1, 1]) { wheel(G, lod, HWHEEL, 0.44, 2.5 * s, 0.44, 0.3, s); if (lod > 1) { G.bar([HWHEEL, 0.5, 2.4 * s], [8.35, 2.5, 2.45 * s], 0.16, 0.16, t); continue; } G.bar([HWHEEL, 0.44, 2.3 * s], [8.35, 2.55, 2.4 * s], 0.15, 0.15, t); for (const x of [8.05, 9.2]) G.bar([HWHEEL, 0.46, 2.32 * s], [x, 0.98, 0.45 * s], 0.09, 0.08, t); }
      wheel(G, Math.min(1, lod), 2.05, 0.29, 0, 0.29, 0.22, 1); if (lod > 1) return; G.bar([2.05, 0.3, 0.16], [2.1, 1.0, 0.05], 0.08, 0.08, GP.tube); G.box(3.1, 0.74, -0.14, 9.6, 0.8, 0.14, t); if (!lod) for (const x of [3.4, 5.4, 7.4, 9.3]) G.box(x - 0.06, 0.78, -0.08, x + 0.06, 0.93, 0.08, t); }
    /** The mouth of a hull cut at x: a dark ring's inside, ribs and floor; `s` 1 looks to the tail, -1 to the nose. */
    function horsaMouth(G, lod, x, s) { const R = hRing(x, lod), n = R.length, q = hAt(x), cy = (q[1] + q[2]) / 2; if (lod) { for (let i = 1; i + 1 < n; i++) s > 0 ? G.tri(R[0], R[i], R[i + 1], GP.dark) : G.tri(R[0], R[i + 1], R[i], GP.dark); return; }
      const I = (d, k) => { const g = hAt(x - s * d), c = (g[1] + g[2]) / 2; return hRing(x - s * d, lod).map(p => [p[0], c + (p[1] - c) * k, p[2] * k]); }, A = s > 0 ? [I(0, 1), I(0, 0.93), I(2.6, 0.93), I(5.2, 0.9)] : [I(0, 1), I(0, 0.93), I(1.5, 0.92), I(3, 0.88)], c = [GP.ply, mulc(GP.ply, 0.55), mulc(GP.ply, 0.22)]; for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) { const k = (j + 1) % n, a = A[i], b = A[i + 1]; s > 0 ? G.quad(a[j], a[k], b[k], b[j], c[i]) : G.quad(a[k], a[j], b[j], b[k], c[i]); } const E = A[3]; for (let i = 1; i + 1 < n; i++) s > 0 ? G.tri(E[0], E[i], E[i + 1], GP.dark) : G.tri(E[0], E[i + 1], E[i], GP.dark);
      const y = q[1] + 0.32, w = 0.92 * q[3]; G.quad(...(s > 0 ? [[x - 5, y, w], [x, y, w], [x, y, -w], [x - 5, y, -w]] : [[x, y, w], [x + 2.9, y + 0.4, w * 0.68], [x + 2.9, y + 0.4, -w * 0.68], [x, y, -w]]), mulc(GP.ply, 0.8)); }
    function horsa(G, lod, st, v) {
      const full = !(v & 1), at = (f) => { G.push(-HWHEEL, 0, 0); f(); G.pop(); }; if (st === 'burnt') { burnt(G, lod, 19.4, 26.8, 4.4, HWHEEL, v, false); return; }
      const front = o => { horsaHull(G, lod, 0.02, HJ, v, o); for (const s of [-1, 1]) horsaWing(G, lod, s, 0.6, 13.41, v, full); };
      if (st === 'whole') { at(() => { horsaHull(G, lod, 0.02, 19.4, v, { door: v & 2 }); for (const s of [-1, 1]) horsaWing(G, lod, s, 0.6, 13.41, v, full); horsaTail(G, lod, v); horsaGear(G, lod); if (v & 2) ramp(); }); return; }
      function ramp() { if (lod < 2) G.sheet([[2.72, 0.05, 3.3], [4.8, 0.05, 3.3], [4.8, 1.24, 0.98], [2.72, 1.24, 0.98]], GP.ply); }
      const s = v & 2 ? 1 : -1, tail = (x, y, z, yaw, tip, roll) => { G.push(x, y, z, yaw); const c = Math.cos(tip), n = Math.sin(tip), a = Math.cos(roll || 0), b = Math.sin(roll || 0); G.frame([0, 0, 0], [c, -n, 0], [n * a, c * a, b], cross([c, -n, 0], [n * a, c * a, b])); G.push(-HJ, -0.9, 0); horsaHull(G, lod, HJ, 19.4, v); horsaTail(G, lod, v); horsaMouth(G, lod, HJ, -1); G.pop(); G.pop(); G.pop(); };
      if (st === 'off') { // eight bolts out, the control wires cut: the tail swung aside, two troughs for the jeep
        at(() => { front({ door: v & 1 }); horsaMouth(G, lod, HJ, 1); horsaGear(G, lod); if (v & 1) ramp(); if (lod < 2) for (const k of [-0.62, 0.62]) { G.quad([HJ - 0.1, 1.2, k + 0.17], [HJ + 3.7, 0.08, k + 0.17], [HJ + 3.7, 0.08, k - 0.17], [HJ - 0.1, 1.2, k - 0.17], GP.ply); for (const e of [-0.17, 0.17]) G.bar([HJ - 0.1, 1.23, k + e], [HJ + 3.7, 0.12, k + e], 0.05, 0.12, mulc(GP.ply, 0.7)); } });
        const j = hsh(v, 5, 1, 1), a = 0.3 + hsh(v, 3, 1, 1) * 0.55; tail(HJ - HWHEEL + 0.6 + j * 1.6, 0.05, s * (3.2 + j * 1.3), s * a, 0.1, 0); return; }
      // broken: the nose stove in and splintered, a wing off at the wheels, the hull parted at the joint, the tail on its side
      at(() => { G.frame([0, -0.62, 0], [1, 0.02, 0], [-0.02, 1, 0.06 * s], [0, -0.06 * s, 1]); horsaHull(G, lod, 0.02, HJ, v, { torn: 3 + v, smash: true }); if (lod < 2) horsaMouth(G, lod, HJ, 1); horsaWing(G, lod, s, 0.6, 13.41, v, full); horsaWing(G, lod, -s, 0.6, 4.1, v, full); if (lod < 2) for (let i = 0; i < 5; i++) G.sheet([[6.3 + i * 0.85, 2.6, -s * 4], [6.9 + i * 0.85, 2.9, -s * 4], [6.6 + i * 0.85, 2.6 + hsh(i, 1, v, 3) * 0.4, -s * (4.6 + hsh(i, 2, v, 3) * 0.9)]], GP.ply); G.pop(); });
      G.push(0.8, -2.55, -s * 1.6, -s * 0.3); G.push(-HWHEEL, 0, 0); horsaWing(G, lod, -s, 4.5, 13.41, v, full); G.pop(); G.pop(); tail(HJ - HWHEEL + 1.4, 1.1, s * 0.8, -s * 0.5, 0.04, s * 1.15); if (lod < 2) { rags(G, -7, 0, 0, lod ? 5 : 14, GP.ply, v, 2.4); rags(G, 4, 0, 0, lod ? 3 : 8, GP.ply, v + 2, 2); G.frame([-5.4, 0.16, s * 3], [1, 0, 0], [0, 0.1, -0.995], [0, 0.995, 0.1]); wheel(G, lod, 0, 0, 0, 0.44, 0.3, 1); G.pop(); }
    }

    // --- a parachute as it fell: 28 feet of silk drawn into a long heap of folds, its lines run out to the harness (towards -x)
    const CHUTE = { white: [[0.42, 0.42, 0.4], [0.35, 0.35, 0.335], [0.46, 0.46, 0.44]], camo: [[0.12, 0.125, 0.06], [0.075, 0.098, 0.048], [0.17, 0.142, 0.08]], red: [[0.3, 0.045, 0.035], [0.25, 0.038, 0.03], [0.34, 0.06, 0.045]], blue: [[0.05, 0.08, 0.22], [0.04, 0.066, 0.18], [0.07, 0.1, 0.26]], yellow: [[0.42, 0.29, 0.05], [0.36, 0.25, 0.04], [0.46, 0.33, 0.07]] };
    function chute(G, lod, st, v) {
      const K = CHUTE[st] || CHUTE.white, n = [7, 4, 3][lod], m = [12, 6, 2][lod], L = 2.9 - (v & 1) * 0.7, W = 1.5 + (v >> 1 & 1) * 0.5, H = 0.55 - (v & 1) * 0.12, h = (i, j) => hsh(i, j, v, 31);
      const at = (i, j) => { const u = i / n * 2 - 1, q = j / m * 2 - 1, k = lod > 1 ? 1 : 2, w = W * Math.pow(1 - Math.pow(Math.abs(u), 2.4), 0.55) * (0.8 + h(Math.round((u + 1) * 3), 1) * 0.42) + 0.12, mid = 0.55 * Math.sin(u * 2.2 + v) * (1 - u * u), e = Math.abs(q) > 0.99 || i === 0 || i === n, r = j & 1 ? 1 : 0.42;
        return [u * L + (h(j, 3) - 0.5) * (e ? 0.7 : 0.2) * (i === 0 ? 0.5 : 1), e ? 0.02 : H * Math.sqrt(1 - q * q) * (1 - 0.55 * u * u) * (lod ? 0.8 : r) * (0.72 + h(i * k, j + 40) * 0.6), mid - q * w]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = mulc(K[st === 'camo' ? h(i >> 1, (j / 2 | 0) + 20) * 3 | 0 : (j >> 1) % 3], 0.92 + h(i, j + 9) * 0.12); G.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), c); }
      if (lod) return; const E = [-L - 5.2 - h(1, 4) * 1.6, 0.05, (h(2, 4) - 0.5) * 3]; for (let i = 0; i < 6; i++) { const A = at(0, 1 + i * 2), B = [(A[0] + E[0]) / 2, 0.05, lerp(A[2], E[2], 0.5) + (h(i, 6) - 0.5) * 0.7]; A[1] = 0.05; lath(G, A, B, 0.035, [0, 1, 0], K[0]); lath(G, B, E, 0.035, [0, 1, 0], K[0]); } G.obox([E[0] - 0.1, 0.09, E[2]], [0.24, 0.09, 0.16], h(3, 4) * 3, GP.in, 0);
    }

    // --- one of each, shaded by what it stands in the light of itself, kept for the next map
    const GTPL = {}, GKIND = { waco: { f: waco, s: ['open', 'open', 'open', 'shut', 'open', 'broken', 'open', 'shut'], v: { open: [1], shut: [0], broken: [0, 3], burnt: [1] }, len: 14.7, w: 1.78 }, horsa: { f: horsa, s: ['off', 'off', 'whole', 'off', 'off', 'whole', 'broken', 'off'], v: { off: [1, 2], whole: [0], broken: [3], burnt: [0] }, len: 20.4, w: 2.5 }, chute: { f: chute, s: ['camo', 'camo', 'white', 'camo', 'white', 'camo', 'blue', 'camo', 'red', 'yellow', 'camo'], v: { camo: [0, 1] }, len: 0, w: 0 } };
    function gliderTpl(k, s, v) {
      const id = k + ':' + s + ':' + v; if (GTPL[id]) return GTPL[id]; const L = [0, 1, 2].map(l => { const G = new Geo(l ? 1024 : 6144, l); G.plain(() => GKIND[k].f(G, l, s, v)); return G; }), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = 0; i < L[0].n * 3; i++) { const q = i % 3, p = L[0].P[i]; if (p < b[q]) b[q] = p; if (p > b[q + 3]) b[q + 3] = p; }
      const V = new Vox(b[0], Math.min(0, b[1]), b[2], b[3], b[4], b[5]); V.add(L[0]); V.cache = new Uint8Array(V.a.length * 6); for (const G of L) { V.shade(G); smooth(G); } V.cache = null;
      return (GTPL[id] = L.map(G => ({ n: G.n, ni: G.ni, P: G.P.slice(0, G.n * 3), N: G.N.slice(0, G.n * 3), C: G.C.slice(0, G.n * 3), I: G.I.slice(0, G.ni) })));
    }
    /** A finished piece laid into `G` through the frame (O; X, Y, Z), its colours times k. */
    function stamp(G, t, O, X, Y, Z, k) { G._need(t.n, t.ni); const b = G.n * 3, o = G.n, P = t.P, N = t.N, C = t.C; for (let j = 0; j < t.n * 3; j += 3) { const x = P[j], y = P[j + 1], z = P[j + 2], a = N[j], c = N[j + 1], e = N[j + 2], q = b + j; for (let i = 0; i < 3; i++) { G.P[q + i] = O[i] + X[i] * x + Y[i] * y + Z[i] * z; G.N[q + i] = X[i] * a + Y[i] * c + Z[i] * e; G.C[q + i] = C[j + i] * k; } } for (let j = 0; j < t.ni; j++) G.I[G.ni + j] = t.I[j] + o; G.n += t.n; G.ni += t.ni; }
    const gliderOf = it => { const K = GKIND[it.k] || GKIND.waco, seed = it.seed === undefined ? (Math.round(it.x * 13) * 7919 + Math.round(it.z * 13) * 104729) >>> 0 : it.seed >>> 0; const s = it.s || K.s[Math.floor(hsh(seed, 1, 2, 3) * K.s.length)]; return { k: GKIND[it.k] ? it.k : 'waco', s, v: it.v !== undefined ? it.v & 3 : (l => l[Math.floor(hsh(seed, 4, 5, 6) * l.length)])(K.v[s] || [2, 3]), a: it.a === undefined ? hsh(seed, 7, 8, 9) * 360 : +it.a, seed, K }; };
    /** The cells its hull stands on, [[x, z], ...] from the nose to the tail (for whatever cover the map lays there; the wings are over a man's head). */
    L122.gliderCells = function (it) { const q = gliderOf(it), a = q.a * Math.PI / 180, d = [-Math.sin(a) / CELL, Math.cos(a) / CELL], out = []; if (!q.K.len || q.s === 'burnt') return out; const f = q.k === 'waco' ? WWHEEL : HWHEEL, end = q.s === 'off' ? HJ : q.K.len; for (let m = 0.8; m < end; m += 1.5) { const x = Math.floor(it.x + d[0] * (m - f)), z = Math.floor(it.z + d[1] * (m - f)), l = out[out.length - 1]; if (!l || l[0] !== x || l[1] !== z) out.push([x, z]); } return out; };
    const GSHOW = [{ k: 'waco', x: -4, z: -3, a: 200, s: 'open', seed: 1 }, { k: 'waco', x: 2, z: -3.4, a: 160, s: 'shut', seed: 5 }, { k: 'waco', x: 7.5, z: -3, a: 215, s: 'broken', seed: 2 }, { k: 'horsa', x: -4.5, z: 3.5, a: 190, s: 'off', seed: 1 }, { k: 'horsa', x: 1.5, z: 3.2, a: 170, s: 'whole', seed: 3 }, { k: 'horsa', x: 8, z: 3.4, a: 200, s: 'broken', seed: 2 }, { k: 'chute', x: -1.2, z: -0.2, a: 30, s: 'white', seed: 1 }, { k: 'chute', x: 0.2, z: 0.4, a: 70, s: 'camo', seed: 2 }, { k: 'chute', x: 4.6, z: 0.1, a: 110, s: 'red', seed: 3 }];
    /** How one stands: its foot O and its axes X (to the tail), Y, Z (to port), metres from the record's middle, tilted to the ground as it is drawn. */
    function gliderPose(r, it, q) {
      const T = r.S.terrain, x = (it.x - (r.opts.cx || 0)) * CELL, z = (it.z - (r.opts.cz || 0)) * CELL, gy = (u, v) => { const X = r.mid[0] + u * U, Z = r.mid[1] + v * U; return ((L122.groundAt ? L122.groundAt(T, X, Z) : T.heightAt(X, Z)) - r.baseY) / U; };
      const a = q.a * Math.PI / 180, X = [-Math.sin(a), Math.cos(a)], Z = [-Math.cos(a), -Math.sin(a)], big = q.k !== 'chute', e = big ? 5 : 1.6, f = big ? 3.5 : 1.4, p = (m, n) => gy(x + X[0] * m + Z[0] * n, z + X[1] * m + Z[1] * n), A = p(e, 0), B = p(-e, 0), C = p(0, f), D = p(0, -f), sx = (A - B) / (2 * e), sz = (C - D) / (2 * f), lx = Math.hypot(1, sx), ax = [X[0] / lx, sx / lx, X[1] / lx], k = ax[0] * Z[0] + ax[1] * sz + ax[2] * Z[1], az = [Z[0] - ax[0] * k, sz - ax[1] * k, Z[1] - ax[2] * k], lz = Math.hypot(az[0], az[1], az[2]); for (let i = 0; i < 3; i++) az[i] /= lz;
      return { O: [x, Math.max(p(0, 0), (A + B + C + D) / 4) - (big ? 0.03 : 0), z], X: ax, Y: cross(az, ax), Z: az, h: X, w: Z, gy };
    }
    /** The ruts of its wheels, over field and meadow: not on a road, not through water or a house. */
    function gliderRuts(G, r, it, q, p) {
      const run = q.k === 'chute' || q.s === 'burnt' ? 0 : it.run === undefined ? 45 + hsh(q.seed, 14, 1, 1) * 70 : +it.run; if (!run) return; const T = r.S.terrain, w = 0.17, bend = (hsh(q.seed, 15, 1, 1) - 0.5) * 0.5, O = p.O, y = (m, n) => { const c = bend * m * m / 160, x = O[0] + p.h[0] * m + p.w[0] * (n + c), z = O[2] + p.h[1] * m + p.w[1] * (n + c); return [x, p.gy(x, z) + 0.06, z]; };
      const ok = P => { const gx = worldToCell(r.mid[0] + P[0] * U), gz = worldToCell(r.mid[1] + P[2] * U); if (gx < 1 || gz < 1 || gx >= GRID - 1 || gz >= GRID - 1 || (r.S.has && r.S.has(gx, gz))) return false; if (typeof typeKin === 'undefined' || !T.type) return true; const t = T.type[gz * GRID + gx]; return t !== TYPE.muddytrack && /^(grass|mud|sand|crops|snow|marsh|ash)$/.test(typeKin(t)); };
      for (const n of q.k === 'horsa' ? [-2.5, 0, 2.5] : [-1.78, 1.78]) for (let m = 1; m < run; m += 6) { const b = Math.min(run, m + 6), P = [y(m, n + w), y(b, n + w), y(b, n - w), y(m, n - w)]; if (ok(P[0]) && ok(P[1]) && P.every(q => q[1] === q[1])) G.poly(P, mulc([0.175, 0.135, 0.083], 0.88 + hsh(q.seed, m | 0, n | 0, 2) * 0.25)); }
    }
    const GLV = { waco: [30, 100], horsa: [30, 105], chute: [13, 42] };      // world units from the eye to where the middling and the far level take over
    let GMAT = null, GRUT = null;
    /** Paint in the shade: the game leaves it a tenth of the sky it has out of doors (houses, trees and ground each lift their own), and a glider is all
     *  flank and underside. The sky's share up to five times, never above two fifths of the sun (so nothing glows at night or under cloud), and what a sunlit
     *  field throws back from below. In the vertex stage: nothing to a frame. */
    const gliderSky = s => { s.vertexShader = s.vertexShader.replace('#include <lights_lambert_vertex>', `#include <lights_lambert_vertex>
#if NUM_DIR_LIGHTS > 0
      {
        vec3 up122 = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), in122 = ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
        in122 += 0.5 * (hemisphereLights[0].skyColor + hemisphereLights[0].groundColor);
#endif
        vIndirectFront *= clamp(0.42 * dot(directionalLights[0].color, vec3(1.0)) / max(dot(in122, vec3(1.0)), 1e-4), 1.0, 5.0);
        vIndirectFront += vec3(0.30, 0.25, 0.17) * directionalLights[0].color * max(dot(directionalLights[0].direction, up122), 0.0) * (0.5 - 0.5 * dot(normalize(transformedNormal), up122));
      }
#endif`); };
    /** The field in the game. -> false where there are no instances to be had (the sheet in node and Blender: `parts` below). */
    function gliderLay(g, r) {
      const T = root.THREE, items = r.opts.items; if (!items || !T.InstancedMesh) return false;
      if (!GMAT) { const P = root.PaintedMaterial || T.MeshLambertMaterial; GMAT = new P({ vertexColors: true }); GMAT.onBeforeCompile = gliderSky; GRUT = new P({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }); }
      const kinds = new Map(), top = new T.Group(), ruts = new Geo(4096), W = CHUTE.white[0]; top.name = 'landmark122:landing_ground'; top.matrixAutoUpdate = false;
      for (const it of items) {
        const q = gliderOf(it), dyed = q.k === 'chute' && q.s !== 'camo', s = dyed ? 'white' : q.s, id = q.k + ' ' + s + ' ' + q.v, p = gliderPose(r, it, q), b = 0.9 + hsh(q.seed, 11, 12, 13) * 0.22, d = dyed ? (CHUTE[q.s] || CHUTE.white)[0] : W; gliderRuts(ruts, r, it, q, p);
        if (!kinds.has(id)) kinds.set(id, { k: q.k, s, v: q.v, a: [] }); kinds.get(id).a.push({ l: -1, c: d.map((v, i) => v / W[i] * b), m: [...p.X, 0, ...p.Y, 0, ...p.Z, 0, r.mid[0] + p.O[0] * U, r.baseY + p.O[1] * U, r.mid[1] + p.O[2] * U, 1] });
      }
      const mesh = (geo, l, n, id) => { const im = new T.InstancedMesh(geo, GMAT, n); im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); im.count = 0; im.visible = false; im.castShadow = l < 2; im.receiveShadow = true; im.frustumCulled = false; im.matrixAutoUpdate = false; im.raycast = function () {}; im.name = 'landmark122:' + id + ' ' + l; top.add(im); return im; };
      const geo = t => { const n = t.n * 3, P = new Float32Array(n), N = new Int8Array(n), C = new Uint8Array(n); for (let i = 0; i < n; i += 3) { const l = 127 / (Math.sqrt(t.N[i] * t.N[i] + t.N[i + 1] * t.N[i + 1] + t.N[i + 2] * t.N[i + 2]) || 1); for (let k = i; k < i + 3; k++) { P[k] = t.P[k] * U; N[k] = Math.round(t.N[k] * l); C[k] = Math.min(255, t.C[k] * 255); } } const o = new T.BufferGeometry(); o.setAttribute('position', new T.BufferAttribute(P, 3)); o.setAttribute('normal', new T.BufferAttribute(N, 3, true)); o.setAttribute('color', new T.BufferAttribute(C, 3, true)); o.setIndex(new T.BufferAttribute(new Uint16Array(t.I), 1)); return o; };
      r.tris = r.trisMid = r.trisLo = r.draws = 0; for (const [id, K] of kinds) { const t = gliderTpl(K.k, K.s, K.v), n = K.a.length; K.im = t.map((q, l) => mesh(geo(q), l, n, id)); r.tris += t[0].ni / 3 * n; r.trisMid += t[1].ni / 3 * n; r.trisLo += t[2].ni / 3 * n; r.draws++; }
      if (ruts.ni) { for (let i = 0; i < ruts.n; i++) { ruts.P[i * 3] += r.D.w * CELL / 2; ruts.P[i * 3 + 2] += r.D.d * CELL / 2; } const m = new T.Mesh(toWorld(r, ruts), GRUT); m.position.set(r.mid[0], r.baseY, r.mid[1]); m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.raycast = function () {}; m.name = 'landmark122:ruts'; top.add(m); r.draws++; }
      /** Every glider to the level of its distance, a tenth of it to spare before it goes back; looked at again when the eye has moved four metres. */
      let was = null; r.kinds = kinds; r.sort = cam => {
        const p = cam && cam.position, fix = r.opts.lod | 0; if (p) { if (was && Math.abs(p.x - was[0]) + Math.abs(p.y - was[1]) + Math.abs(p.z - was[2]) < 1) return; was = [p.x, p.y, p.z]; }
        for (const K of kinds.values()) {
          const [d1, d2] = GLV[K.k]; let turn = false; for (const e of K.a) { const d = p ? Math.hypot(e.m[12] - p.x, e.m[13] - p.y, e.m[14] - p.z) : 0, l = !p ? fix : d < d1 * (e.l === 0 ? 1.1 : 1) ? 0 : d < d2 * (e.l === 0 || e.l === 1 ? 1.1 : 1) ? 1 : 2; if (l !== e.l) { e.l = l; turn = true; } } if (!turn) continue;
          const n = [0, 0, 0]; for (const e of K.a) { const i = n[e.l]++, im = K.im[e.l]; im.instanceMatrix.array.set(e.m, i * 16); im.instanceColor.array.set(e.c, i * 3); } K.im.forEach((im, l) => { im.count = n[l]; im.visible = n[l] > 0; if (n[l]) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } });
        }
      };
      if (!L122.group || L122.group.parent !== g.scene) { L122.group = new T.Group(); L122.group.name = 'landmarks122'; L122.group.matrixAutoUpdate = false; g.scene.add(L122.group); } L122.group.add(top); top.updateMatrixWorld(true); L122._meshes.push(top); r.chunks = null; r.sort(g.camera); return true;
    }
    L122.define('landing_ground', {
      name: 'Landing ground', city: 'groesbeek', w: 2, d: 2, h: 6.3, ruin: 0.5, flat: true, low: true, reach: 14, lodAt: [0, 10, 75], lay122: gliderLay, seat: r => { if (!isFinite(r.baseY)) r.baseY = r.baseH = 0; },
      fig: { wacoSpan: 25.5, wacoLength: 14.7, wacoChord: 3.2, wacoHull: '1.96 x 2.07', horsaSpan: 26.8, horsaLength: 20.4, horsaHull: 2.35, canopy: 'a flat circle of 8.5 m, fallen in', src: 'PG-2A three-view (USAF, public domain); Airspeed Horsa DP726 from the side; IWM oblique of Ranville, 6 June 1944: .claude/wip122/landmarks2/NOTES.md' },
      parts: r => [['field', (G, lod) => { const h = r.D.w * CELL / 2; for (const it of r.opts.items || GSHOW) { const q = gliderOf(it), p = gliderPose(r, it, q); G.push(h, 0, h); if (!lod) G.deck(() => gliderRuts(G, r, it, q, p)); G.pop(); stamp(G, gliderTpl(q.k, q.s, q.v)[lod], [p.O[0] + h, p.O[1], p.O[2] + h], p.X, p.Y, p.Z, 0.9 + hsh(q.seed, 11, 12, 13) * 0.22); } }]],
    });
    /** A landing ground: every glider and canopy of the map in one call (cells), WHERE THE MAP LAYS ITS HOUSES, not where it draws (a hull is cover).
     *  -> the record, or null when there is nothing to lay. `cover: false` in `opts`: drawn only. */
    L122.gliders = function (game, items, opts) {
      const L = (items || []).filter(q => q && isFinite(q.x) && isFinite(q.z)); if (!L.length) return null; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of L) { a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.z); d = Math.max(d, q.z); }
      const cx = Math.max(1.5, (a + b) / 2), cz = Math.max(1.5, (c + d) / 2), p = L122.place(game, 'landing_ground', cx, cz, { drawOnly: true, turn: 0, level: 0, items: L, cx, cz }); if (!p) return null;
      if (!opts || opts.cover !== false) { const H = L122.hulls122 || (L122.hulls122 = new Map()); for (const it of L) { const v = it.k === 'horsa' ? 0.32 : 0.28; for (const [x, z] of L122.gliderCells(it)) for (const e of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + e[0], Z = z + e[1], i = Z * GRID + X; if (X >= 0 && Z >= 0 && X < GRID && Z < GRID) H.set(i, Math.max(H.get(i) || 0, v)); } } }
      return p.rec;
    };
    }
  })();
  // ======================================================= END MARKET GARDEN
})(window);
