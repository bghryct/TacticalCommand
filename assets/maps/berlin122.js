/* ===========================================================================
 * BERLIN, 28 APRIL - 2 MAY 1945 (round 122), to scale: 240 cells of 6 m, north
 * up. The bend of the Spree from the Lehrter station and the Moltke Bridge to
 * the Reichstag, the Kroll Opera and the Brandenburg Gate. Streets, blocks and
 * banks are data built by tools/citymap122/berlin (berlin122.data.js); every
 * building stands, burnt out or down as the survey of 1945 has it. This file is
 * the battle, and what the ground of the Koenigsplatz had become.
 * Sources and the research: .claude/wip122/berlin/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 240, X0 = -860, Y1 = 860, F = function (c) { return c / N; };            // a cell of the plan as a fraction of the field
  /** metres of the plan (x east, y north of the Reichstag) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: (x0 - X0) / 6 / N, z0: (Y1 - y1) / 6 / N, x1: (x1 - X0) / 6 / N, z1: (Y1 - y0) / 6 / N }; if (prep) o.prep = true; return o; }
  var cx = function (x) { return Math.floor((x - X0) / 6); }, cz = function (y) { return Math.floor((Y1 - y) / 6); };
  var BLOCK = 0, STREET = 1, SQUARE = 2, PARK = 3, WATER = 4, YARD = 7;
  function hsh(x, z, k) { var h = (x * 374761393 + z * 668265263 + (k | 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function clump(x, z, s, k) { var u = x / s, v = z / s, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); return (hsh(i, j, k) * (1 - a) + hsh(i + 1, j, k) * a) * (1 - b) + (hsh(i, j + 1, k) * (1 - a) + hsh(i + 1, j + 1, k) * a) * b; }

  // ---- the ground of late April 1945 --------------------------------------------------------------------------------------
  /** The square ploughed up by shells and diggings, the quarter Speer had cleared, a park cut for firewood and shot through. */
  function repaint(c, C, off) {
    var T = c.T, G = c.G, K = C.kind, Y = TYPE;
    C.areas.forEach(function (a) {
      if (!a.surf) return;
      for (var q = 0; q < N * N; q++) {
        if (!a.m[q] || (K[q] !== YARD && K[q] !== PARK)) continue;
        var x = q % N, z = (q / N) | 0, g = (z + off) * G + x + off, v = clump(x, z, 6, 5), w = hsh(x, z, 6);
        if (a.surf === 'field') { T.type[g] = v < 0.40 ? Y.mud : v < 0.54 ? Y.ploughed : v < 0.64 ? Y.ash : v < 0.82 ? (w < 0.12 ? Y.roughgrass : Y.heath) : w < 0.6 ? Y.gravel : Y.cityrubble; }
        // the Alsen quarter, pulled down before the war: bare building land. No rubble on it (that ground gives cover, and no source shows any here)
        else if (a.surf === 'cleared') T.type[g] = v < 0.34 ? Y.gravel : v < 0.62 ? Y.dirttrack : v < 0.78 ? Y.mud : Y.heath;
        else if (a.surf === 'wood') T.type[g] = v < 0.26 ? Y.mud : v < 0.52 ? Y.heath : v < 0.70 ? Y.pinefloor : v < 0.81 ? Y.roughgrass : v < 0.93 ? Y.mud : Y.ash;
        else if (a.surf === 'lawn') T.type[g] = v < 0.44 ? Y.roughgrass : v < 0.70 ? Y.heath : v < 0.88 ? Y.mud : Y.gravel;
        else if (a.surf === 'setts') T.type[g] = v < 0.52 ? Y.cobble : v < 0.68 ? Y.gravel : v < 0.84 ? Y.cityrubble : Y.ash;
      }
    });
  }

  /** what stands along the edge once more behind it, mirrored as the ground is there (citymap122.js, `CM.past`, a map laid with `edge`): plain arrays, added to in place; far: how much of it, in world units */
  function echo(P, Q, C, I, far) {
    var lo = cellCenter(0), hi = cellCenter(GRID - 1), n0 = I.length;
    [[0, lo], [0, hi], [2, lo], [2, hi]].forEach(function (e) {
      var w = e[0], at = e[1], id = {}; for (var t = 0; t < n0; t += 3) {
        var v = [I[t], I[t + 2], I[t + 1]]; if (Math.abs((P[v[0] * 3 + w] + P[v[1] * 3 + w] + P[v[2] * 3 + w]) / 3 - at) > far) continue;
        for (var k = 0; k < 3; k++) { var q = v[k]; if (id[q] === undefined) { id[q] = P.length / 3; for (var c = 0; c < 3; c++) { P.push(c === w ? 2 * at - P[q * 3 + c] : P[q * 3 + c]); Q.push(c === w ? -Q[q * 3 + c] : Q[q * 3 + c]); C.push(C[q * 3 + c]); } } I.push(id[q]); }
      }
    });
  }
  /** plain arrays for a mesh of quads, each facing the way its normal says */
  function sheet() {
    var P = [], Q = [], C = [], I = [], n = 0;
    return {
      quad: function (a, b, c, d, nx, ny, nz, r, g, bl) {
        [a, b, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Q.push(nx, ny, nz); C.push(r, g, bl); }); var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz < 0) I.push(n, n + 2, n + 1, n, n + 3, n + 2); else I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
      },
      /** hung on the tracks' own mesh and taken down with it; its margin once more past the edge of the sheet */
      hang: function (S, key) {
        if (!n) return; if (CM.past && CM.live && CM.live.edge) echo(P, Q, C, I, 34 * TILE); var rw = S.lod122.rw, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Q), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
        g.setIndex(new THREE.BufferAttribute(new (P.length > 196605 ? Uint32Array : Uint16Array)(I), 1)); g.computeBoundingSphere(); var M = rw[key] = new THREE.Mesh(g, S.mat); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); rw.add(M);
        var gone = function () { rw.geometry.removeEventListener('dispose', gone); g.dispose(); }; if (rw.geometry.addEventListener) rw.geometry.addEventListener('dispose', gone);
      }
    };
  }
  /** THE EMBANKMENTS OF THE SPREE along their real lines: the wall down into the water, its coping, the paved edge behind it.
   *  One mesh, hung on the tracks' own and taken down with it (as Nijmegen's: drawn in `lod122.rw` itself it kept the yard's seven
   *  tracks from being laid); drawing only. Each line runs with the water on its left (tools/citymap122/berlin/build.py). */
  function quays(S, C, off) {
    var Q = C.D.quays, rw = S.lod122 && S.lod122.rw; if (!Q || !window.THREE || !S.mat || !rw || rw._quay) return;
    var B = sheet(), quad = B.quad, low = C.D.water * HSCALE - 0.45, W = function (g) { return cellCenter(g + off) - TILE * 0.5; };
    Q.forEach(function (L) {
      for (var i = 3; i < L.length; i += 3) {
        var ax = W(L[i - 3]), az = W(L[i - 2]), ta = L[i - 1] * HSCALE, bx = W(L[i]), bz = W(L[i + 1]), tb = L[i + 2] * HSCALE, dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 1e-4 || Math.max(Math.abs(ax), Math.abs(bx), Math.abs(az), Math.abs(bz)) > HALF) continue;
        var nx = dz / l, nz = -dx / l, t = 0.94 + 0.12 * hsh(i, L.length, 5), f = function (x, z, o, y) { return [x + nx * o, y, z + nz * o]; };
        quad(f(ax, az, 0, low), f(bx, bz, 0, low), f(bx, bz, 0, tb - 0.02), f(ax, az, 0, ta - 0.02), nx, 0, nz, 0.150 * t, 0.138 * t, 0.118 * t);
        quad(f(ax, az, 0.03, ta - 0.05), f(bx, bz, 0.03, tb - 0.05), f(bx, bz, 0.03, tb + 0.04), f(ax, az, 0.03, ta + 0.04), nx * 0.5, 0, nz * 0.5, 0.128 * t, 0.120 * t, 0.106 * t);
        quad(f(ax, az, 0.03, ta + 0.04), f(bx, bz, 0.03, tb + 0.04), f(bx, bz, -0.12, tb + 0.04), f(ax, az, -0.12, ta + 0.04), 0, 0.5, 0, 0.150 * t, 0.142 * t, 0.127 * t);
        quad(f(ax, az, -0.12, ta + 0.012), f(bx, bz, -0.12, tb + 0.012), f(bx, bz, -2.6, tb + 0.012), f(ax, az, -2.6, ta + 0.012), 0, 0.5, 0, 0.112 * t, 0.106 * t, 0.097 * t);
      }
    });
    B.hang(S, '_quay');
  }
  /** THE STADTBAHN ON ITS VIADUCT as it looks: a brick face to each side along the real line, an arch every nine metres (many had been walled up for workshops), a parapet, the bed with its
   *  four tracks between. The cells' own walls step with the grid and stood along the line like black teeth: they are what stops a man and a round, and lie behind this face. Drawing only.
   *  C.D.viaduct: [[cells wide, [gx, gz, ...] a point every nine metres], ...] (tools/citymap122/berlin/build.py, from L['rail']) */
  function viaduct(S, C, off) {
    var V = C.D.viaduct, rw = S.lod122 && S.lod122.rw, T = S.terrain, K = C.kind; if (!V || !window.THREE || !S.mat || !rw || rw._via) return;
    var B = sheet(), quad = B.quad, W = function (g) { return cellCenter(g + off) - TILE * 0.5; }, SOOT = [0.022, 0.020, 0.018], up = function (x, z) { var a = worldToCell(x) - off, b = worldToCell(z) - off; return a >= 0 && b >= 0 && a < N && b < N && K[b * N + a] === 5; };
    V.forEach(function (L, no) {
      var p = L[1], n = p.length / 2, w = L[0] * 0.75 + 0.92, X = [], Z = [], U = [], D = [], on = [], k, s, i;
      for (k = 0; k < n; k++) { X.push(W(p[k * 2])); Z.push(W(p[k * 2 + 1])); }
      for (k = 0; k < n; k++) { var a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1; U.push([-dz / l, dx / l]); on.push(up(X[k], Z[k])); D.push(T.heightAt(X[k], Z[k])); }
      var at = function (k, o, y) { return [X[k] + U[k][0] * o, y, Z[k] + U[k][1] * o]; };
      for (k = 0; k + 1 < n; k++) {
        if (!on[k] || !on[k + 1] || !up((X[k] + X[k + 1]) / 2, (Z[k] + Z[k + 1]) / 2)) continue; var ya = D[k] + 0.02, yb = D[k + 1] + 0.02, t = 0.88 + 0.24 * hsh(k, no, 21), m = function (u, o, y) { var q = at(k, o, 0), r = at(k + 1, o, 0); return [q[0] + (r[0] - q[0]) * u, y, q[2] + (r[2] - q[2]) * u]; };
        // the bed and its four tracks
        quad(at(k, -w, ya), at(k + 1, -w, yb), at(k + 1, w, yb), at(k, w, ya), 0, 0.5, 0, 0.158 * t, 0.146 * t, 0.124 * t);
        [-1.65, -0.55, 0.55, 1.65].forEach(function (c, r) { if (hsh(k, r + no * 5, 22) < 0.07) return; [[0.32, 0.012, 0.105, 0.09, 0.075, 0], [0.012, 0.028, 0.24, 0.20, 0.17, -0.18], [0.012, 0.028, 0.24, 0.20, 0.17, 0.18]].forEach(function (z) { quad(at(k, c + z[5] - z[0], ya + z[1]), at(k + 1, c + z[5] - z[0], yb + z[1]), at(k + 1, c + z[5] + z[0], yb + z[1]), at(k, c + z[5] + z[0], ya + z[1]), 0, 0.5, 0, z[2], z[3], z[4]); }); });
        for (s = -1; s <= 1; s += 2) {
          var nx = (U[k][0] + U[k + 1][0]) / 2 * s, nz = (U[k][1] + U[k + 1][1]) / 2 * s, l2 = Math.hypot(nx, nz), o = w * s, g0 = T.heightAt.apply(T, [at(k, (w + 0.7) * s, 0)[0], at(k, (w + 0.7) * s, 0)[2]]), g1 = T.heightAt.apply(T, [at(k + 1, (w + 0.7) * s, 0)[0], at(k + 1, (w + 0.7) * s, 0)[2]]); nx /= l2; nz /= l2;
          var lo = Math.min(g0, g1), h = (ya + yb) / 2 - lo; if (h < 0.35) continue; var br = [0.205 * t, 0.112 * t, 0.072 * t];
          quad(at(k, o, g0 - 0.3), at(k + 1, o, g1 - 0.3), at(k + 1, o, yb), at(k, o, ya), nx, 0, nz, br[0], br[1], br[2]);
          // the arch: a ring of cut brick, and what is under it: a dark vault or a wall of later brick with a window in it
          if (h > 0.9) {
            var shut = hsh(k, s + 3 + no, 23) < 0.34, col = shut ? [0.150 * t, 0.096 * t, 0.070 * t] : SOOT, sp = lo + h * 0.42, rise = h * 0.40, ring = 0.07, F = 8, y = function (v, r) { return sp + Math.sqrt(Math.max(0, 1 - v * v)) * (rise + r); }, pt = function (v, r, e) { return m(0.5 + v * (0.36 + (r ? 0.03 : 0)), o + e * s, y(v, r)); };
            for (i = 0; i < F; i++) { var v0 = -1 + 2 * i / F, v1 = -1 + 2 * (i + 1) / F, q0 = pt(v0, 0, 0.012), q1 = pt(v1, 0, 0.012); quad([q0[0], g0 - 0.2, q0[2]], [q1[0], g1 - 0.2, q1[2]], q1, q0, nx * 0.5, 0, nz * 0.5, col[0], col[1], col[2]); quad(pt(v0, 0, 0.03), pt(v1, 0, 0.03), pt(v1, ring, 0.03), pt(v0, ring, 0.03), nx * 0.5, 0, nz * 0.5, 0.170 * t, 0.128 * t, 0.092 * t); }
            if (shut) quad(m(0.40, o + 0.02 * s, lo + h * 0.30), m(0.60, o + 0.02 * s, lo + h * 0.30), m(0.60, o + 0.02 * s, lo + h * 0.58), m(0.40, o + 0.02 * s, lo + h * 0.58), nx * 0.5, 0, nz * 0.5, 0.03, 0.03, 0.032);
          }
          // the cornice and the parapet, shot away here and there
          quad(at(k, o + 0.05 * s, ya - 0.10), at(k + 1, o + 0.05 * s, yb - 0.10), at(k + 1, o + 0.05 * s, yb), at(k, o + 0.05 * s, ya), nx * 0.5, 0, nz * 0.5, 0.190 * t, 0.176 * t, 0.150 * t); quad(at(k, o + 0.05 * s, ya), at(k + 1, o + 0.05 * s, yb), at(k + 1, o - 0.12 * s, yb), at(k, o - 0.12 * s, ya), 0, 0.5, 0, 0.190 * t, 0.176 * t, 0.150 * t);
          if (hsh(k, s + 7 + no, 24) < 0.13) continue; var pa = 0.25;
          quad(at(k, o, ya), at(k + 1, o, yb), at(k + 1, o, yb + pa), at(k, o, ya + pa), nx, 0, nz, br[0], br[1], br[2]); quad(at(k, o - 0.1 * s, ya), at(k + 1, o - 0.1 * s, yb), at(k + 1, o - 0.1 * s, yb + pa), at(k, o - 0.1 * s, ya + pa), -nx, 0, -nz, br[0], br[1], br[2]); quad(at(k, o + 0.02 * s, ya + pa), at(k + 1, o + 0.02 * s, yb + pa), at(k + 1, o - 0.12 * s, yb + pa), at(k, o - 0.12 * s, ya + pa), 0, 0.5, 0, 0.170 * t, 0.158 * t, 0.136 * t);
        }
        // the ends, at a street and at the harbour
        [[k, k - 1, -1], [k + 1, k + 2, 1]].forEach(function (e) { if (on[e[1]] && (e[1] < 1 || up((X[e[0]] + X[e[1]]) / 2, (Z[e[0]] + Z[e[1]]) / 2))) return; var q = e[0], y0 = Math.min(T.heightAt(at(q, w + 0.7, 0)[0], at(q, w + 0.7, 0)[2]), T.heightAt(at(q, -w - 0.7, 0)[0], at(q, -w - 0.7, 0)[2])) - 0.3; quad(at(q, -w, y0), at(q, w, y0), at(q, w, D[q] + 0.02), at(q, -w, D[q] + 0.02), U[q][1] * e[2], 0, -U[q][0] * e[2], 0.19, 0.105, 0.068); });
      }
    });
    B.hang(S, '_via');
  }
  /** THE ROADWAY OF THE TWO BRIDGES IN SETTS, as the quays have it: the landmark's own deck is one flat grey. The carriageway between the pavements once more, in the ground's own material, every
   *  point with the data of some paved cell of the town; left out where the western side has fallen in. Drawing only. That it was paved with setts is a GUESS: no source here says what lay on it. */
  function paving(S) {
    var T = S.terrain, m = T && T.mesh, A = m && m.geometry && m.geometry.attributes, rw = S.lod122 && S.lod122.rw, G = GRID, Y = TYPE.cobble, from = [], L = window.Landmarks122; if (!A || !A.splatA || !rw || rw._pave || !L || !L.list) return;
    for (var g = G + 1; g < G * G - G - 1 && from.length < 400; g += 7) { for (var q = 0, ok = true; q < 9 && ok; q++) ok = T.type[g + (q % 3 - 1) + (((q / 3) | 0) - 1) * G] === Y; if (ok) from.push(g); } if (from.length < 20) return;
    var P = [], F = [], I = [], X = [5.85, 8.9, 11.95, 15, 18.05, 21.1, 24.15], n = 0;
    L.list.forEach(function (r, no) {
      if (r.id !== 'moltke_bridge' || r.S !== S || !r.opts.paved) return; var th = -r.turn * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), y = Math.max((T.waterY === undefined ? 0 : T.waterY) + 0.375, +r.opts.deckH * HSCALE) + 0.004, n0 = n, k, i;
      for (k = 0; k <= 28; k++) for (i = 0; i < 7; i++) { var a = X[i] - 15, b = -1 + k * 80 / 28 - 39; P.push(r.mid[0] + (a * c - b * s) * 0.25, y, r.mid[1] + (a * s + b * c) * 0.25); F.push(from[(hsh(i + no * 9, k, 41) * from.length) | 0]); n++; }
      for (k = 0; k < 28; k++) for (i = 0; i < 6; i++) { if (i < 2 && r.ruin > 0.2 && k > 4 && k < 10) continue; var v = n0 + k * 7 + i; I.push(v, v + 7, v + 1, v + 1, v + 7, v + 8); }
    });
    if (!n) return; var geo = new THREE.BufferGeometry(); Object.keys(A).forEach(function (name) { var w = A[name].itemSize, src = A[name].array, o = new src.constructor(n * w); for (var v = 0; v < n; v++) for (var q = 0; q < w; q++) o[v * w + q] = name === 'position' ? P[v * 3 + q] : name === 'normal' ? (q === 1 ? 1 : 0) : src[F[v] * w + q]; geo.setAttribute(name, new THREE.BufferAttribute(o, w, A[name].normalized)); });
    geo.setIndex(I); geo.computeBoundingSphere(); var M = rw._pave = new THREE.Mesh(geo, m.material); Object.defineProperty(M, 'material', { get: function () { return m.material; }, set: function () { } }); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); rw.add(M);
    var gone = function () { rw.geometry.removeEventListener('dispose', gone); geo.dispose(); }; if (rw.geometry.addEventListener) rw.geometry.addEventListener('dispose', gone);
  }
  if (CM.BARE) CM.BARE.berlin = true;                                              // no shutters: a tenement of the Moabit had none
  var tracks = CM.railway; CM.railway = function (S) {
    tracks.call(CM, S); var V = CM.live; if (!V || V.key !== 'berlin') return;
    // (flush: the country past the edge copies the ground's colours, and the last of them, `drawn`, must be in them)
    var mk = function () { if (CM.live.edge && S.terrain && S.terrain.flush) S.terrain.flush(); quays(S, V.C, V.off); viaduct(S, V.C, V.off); paving(S); }; if (window.cosmeticScope) window.cosmeticScope(mk); else mk();
  };

  // ---- barricades, wrecks, the crossings of the cutting ---------------------------------------------------------------------
  function dress(c, C, off) {
    var K = C.kind, S = c.STR, T = c.T, G = c.G, M = window.Structures, i;
    var put = function (x, y, t, soft) { var a = cx(x), b = cz(y); if (a < 1 || b < 1 || a > N - 2 || b > N - 2 || K[b * N + a] === WATER) return; a += off; b += off; if (S && S.mask[b * G + a]) return; for (var e = 0; S && e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return; } if (c.clear && !soft) c.clear(a, b); c.put(a, b, t); };
    // the Tiergarten: trunks down among the standing ones, scrub between the holes (the runtime puts the dead trees)
    for (i = 0; i < N * N; i++) if (K[i] === PARK) { var u = hsh(i % N, (i / N) | 0, 33); if (u < 0.024) put(X0 + (i % N) * 6 + 3, Y1 - ((i / N) | 0) * 6 - 3, u < 0.015 ? 'log' : 'bush', true); }
    // Unter den Linden: what is left of its two middle rows
    for (i = 0; i < 31; i++) for (var sd = -1; sd <= 1; sd += 2) if (hsh(i, sd, 34) < 0.42) put(226 + i * 12, -239 + i * 12 * 0.112 + sd * 9, hsh(i, sd, 35) < 0.8 ? 'deadtree' : 'log', true);
    // THE FLOODED CUTTING was bridged with planks and pipes under fire: two crossings a man wide each, no tank's
    [[96, 1], [14, 1]].forEach(function (q) { for (var x = cx(-262); x <= cx(-222); x++) { var z = cz(q[0]), g = (z + off) * G + x + off; if (K[z * N + x] === WATER) { T.type[g] = TYPE.dirttrack; T.h[g] = Math.max(T.h[g], C.D.water + 0.34); } } });
    // the Moltke Bridge: the barricades at both ends, broken through at one side, and what was hit on it
    [[-548, 416, 'barricade'], [-552, 404, 'barricade'], [-540, 408, 'barricade'], [-541, 391, 'rubble'], [-474, 344, 'barricade'], [-466, 340, 'barricade'], [-462, 334, 'rubble'], [-503, 357, 'tankwreck'], [-520, 384, 'wreckedcar'], [-489, 352, 'rubble']].forEach(function (q) { put(q[0], q[1], q[2]); });
    // the streets of the government quarter, shut
    for (i = 0; i < 4; i++) { put(-372 + i * 6, 240, i === 1 ? 'rubble' : 'barricade'); put(-488 + i * 5, 130, 'barricade'); put(50 + i * 6, -92, i === 2 ? 'rubble' : 'barricade'); put(82 + i * 5, -226 - i * 14, 'barricade'); }
    // the square: guns dug in before the Reichstag and by the Opera, wire, a few holes, what the first rushes left lying
    [[-150, 44], [-142, -30], [-190, -56], [-402, 60], [-410, -44], [-120, 84]].forEach(function (q, k) { for (var e = 0; e < 7; e++) { var a = (e / 7) * 4.4 + (q[0] < -300 ? 0.9 : 0.9) + (k & 1) * 0.3; put(q[0] - Math.cos(a - 1.3) * 11, q[1] + Math.sin(a - 1.3) * 11, 'sandbags'); } });
    for (i = 0; i < 26; i++) { if (hsh(i, 1, 71) < 0.8) put(-168 - 5 * hsh(i, 2, 71), 96 - i * 6.4, 'wire'); if (hsh(i, 3, 71) < 0.5) put(-118 + 9 * hsh(i, 4, 71), 88 - i * 6.6, 'foxhole'); }
    [[-262, 224, 'tankwreck'], [-206, 218, 'tankwreck'], [-300, 60, 'wreckedcar'], [-352, 100, 'tankwreck'], [-215, -66, 'tankwreck'], [-130, 60, 'tankwreck'], [-90, -76, 'wreckedcar'], [66, 40, 'wreckedcar'], [-440, -86, 'tankwreck'], [-60, -262, 'wreckedcar'], [-180, -270, 'wreckedcar'], [150, -226, 'tankwreck'], [300, -236, 'wreckedcar']].forEach(function (q) { put(q[0], q[1], q[2]); });
  }

  /** a public building's roof (after ARNHEM's): a gable down each wing, several side by side over a hall; what burnt is open in
   *  whole bays, not cell by cell */
  function roof(S, cells, on, f, gone) {
    var M = window.Structures, G = GRID, run = function (k, d) { var n = 0; while (on[k + d * (n + 1)]) n++; return n; };
    for (var i = 0; i < cells.length; i += 2) {
      var a = cells[i], b = cells[i + 1], k = b * G + a, w = run(k, -1), e = run(k, 1), n = run(k, -G), s = run(k, G), up = w + e <= n + s, span = up ? w + e + 1 : n + s + 1, p = up ? w : n;
      if (gone > 0.1 && clump(a, b, 4.5, 61) < gone * 0.95) continue;
      if (span > 5) { var nb = Math.round(span / 4), bay = Math.floor(p * nb / span), p0 = Math.ceil(bay * span / nb), p1 = Math.ceil((bay + 1) * span / nb) - 1; p -= p0; span = p1 - p0 + 1; }
      var q = span - 1 - p, R = Math.min(p, q); S.setRoof(a, b, f - 1, M.M_TILE, p === q ? (up ? M.R_RIDGE_Z : M.R_RIDGE_X) : p < q ? (up ? 4 : 1) : (up ? 2 : 3), Math.min(7, R));
    }
  }
  /** kerbs are drawn along C.main: only where the street runs with the grid, or they step like a saw */
  function straight(C) {
    var m = new Uint8Array(N * N); C.D.streets.forEach(function (s) { var p = s[3], w = s[1]; for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.min(Math.abs(dx), Math.abs(dz)); if (L < 9 || t / L > 0.13) continue;
      for (var k = 0; k <= L * 2; k++) { var u = k / (L * 2), ax = p[i - 2] + dx * u, az = p[i - 1] + dz * u; for (var z = Math.floor(az - w); z <= az + w; z++) for (var x = Math.floor(ax - w); x <= ax + w; x++) if (x >= 0 && z >= 0 && x < N && z < N && C.kind[z * N + x] === STREET) m[z * N + x] = 1; }
    } }); return m;
  }

  /** WHAT IS ONLY DRAWN (`Terrain._drawOv120`, as Groesbeek's crops): grass is grass for the man who lies in it, and is painted trodden, dusty, half burnt: fresh green shone like
   *  lime among the ruins. And the banks inside the water's own cells are mud: the surface `water` is painted blue and stood along the flooded cutting as a rim. */
  function drawn(c, C, off) {
    var T = c.T, G = c.G, Y = TYPE, I = [], W = [], O = []; if (!T) return; var put = function (g, to) { I.push(g); W.push(T.type[g]); O.push(to); };
    for (var z = 1; z < N - 1; z++) for (var x = 1; x < N - 1; x++) {
      var g = (z + off) * G + x + off, t = T.type[g], u = clump(x, z, 3.5, 9), a, b, dry = false;
      if (t === Y.roughgrass) put(g, u < 0.56 ? Y.heath : u < 0.84 ? Y.pinefloor : Y.dirttrack); else if (t === Y.drygrass) put(g, u < 0.55 ? Y.heath : Y.dirttrack);
      else if (t === Y.water) { for (b = -1; b < 2 && !dry; b++) for (a = -1; a < 2; a++) if (T.type[g + b * G + a] !== Y.water) { dry = true; break; } if (dry) put(g, Y.mud); }
    }
    T._drawOv120 = I.length ? { idx: Int32Array.from(I), was: Uint8Array.from(W), to: Uint8Array.from(O) } : null; T.colorsDirty = true;
  }

  /** WHAT GROWS, sown by hand. Left to itself the page sows heather on `heath` and bracken on `pinefloor`, and the eastern front's plants make feather grass of the one: a grass of the steppe,
   *  and it shone white before the Reichstag. At the end of April 1945 that square is churned earth, and between the stumps of the Tiergarten there is low trodden grass. Nothing else: a cell
   *  that has a plant and no density is bare, and neither the sowing nor the flora touches it again. */
  function sow(c, C, off) {
    var f = window.game && window.game.foliage, F = window.Foliage, T = c.T, G = c.G, Y = TYPE, p = F && F.byId && F.byId('clover'); if (!f || !f.kind || !f.dens || !p) return;
    for (var z = 0; z < N; z++) for (var x = 0; x < N; x++) {
      var g = (z + off) * G + x + off, t = T.type[g], w = t === Y.roughgrass ? 0.62 : t === Y.pinefloor ? 0.40 : t === Y.heath ? 0.34 : 0, v = clump(x, z, 4.5, 15); if (!w && t !== Y.mud && t !== Y.rubble && t !== Y.drygrass) continue;
      f.kind[g] = p.index + 1; f.dens[g] = w && v > 0.40 ? Math.round(255 * w * Math.min(1, (v - 0.40) * 2.4) * (0.7 + 0.3 * hsh(x, z, 16))) : 0;
    }
  }

  function lay(c) {
    var C = CM.open('berlin'); if (!C) { console.warn('Berlin: no data (assets/maps/berlin122.data.js, built by tools/citymap122/berlin)'); return; }
    C.main = C.main0 || (C.main0 = C.main); C.D.landmarks.forEach(function (q) { if (q.id === 'moltke_bridge') q.opts.paved = true; });
    var was = { ground: CM.ground, line: CM.line, _roof: CM._roof }; CM.ground = function (c2, C2, off) { was.ground(c2, C2, off); repaint(c2, C2, off); };
    var dress0 = dress, dressed = function (c2, C2, off) { dress0(c2, C2, off); sow(c2, C2, off); drawn(c2, C2, off); };      // last: the crossings of the cutting and the craters are laid by then
    CM.line = function () { return 0; };                                           // every house is the survey's: no other fronts along the streets
    CM._roof = function (S, cells, on, f, style, gone, r) { return style === 'flat' ? was._roof(S, cells, on, f, style, gone, r) : roof(S, cells, on, f, gone); };
    try { CM.lay(c, 'berlin', { bombs: 60, edge: true, dress: dressed, trams: [[-640, 437, -13], [-420, 288, -44], [238, 330, 92], [120, 424, 15], [170, -72, 9]].map(function (t) { return [(t[0] - X0) / 6, (Y1 - t[1]) / 6, t[2]]; }) }); } finally { for (var k in was) CM[k] = was[k]; }
    c.T._dryEdge122 = window.game && window.game.mapDef;                              // nobody walks off the edge of the two diagonal decks (`Unit._dryStep122`)
    if (window.document) C.main = straight(C);
  }

  // (the night battle's own places: the houses that were fought for, by the plan, the small ones before the Legation; Himmler's House by its corner on the
  // embankment, all they had of it by morning; and the street the garrison's reserve comes by)
  var NIGHT = [['Moltke Bridge', -510, 371, 'A'], ['The corner houses', -380, 398, 'B', 1.2], ['The small houses', -338, 308, 'C', 0.7], ['Swiss Legation', -330, 250, 'D', 0.8],
    ['Himmler\'s House, the corner', -458, 292, 'E'], ['Herwarthstrasse', -497, 212, 'F'], ['Alsenstrasse', -256, 226, 'G']];
  // ---- the battle -------------------------------------------------------------------------------------------------------------
  // Sources: en.wikipedia "Battle in Berlin", "Moltke Bridge"; Beevor, Berlin, ch. 26; warhistory.org "Final Assault on the
  // Reichstag"; berliner-kurier.de, day by day. See .claude/wip122/berlin/NOTES.md, with what they disagree on.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Berlin 1945 — the Reichstag', era: 'The Eastern Front', seed: 30445, relief: 0, fold: 0, grid: N, city122: 'berlin', fixedSize: true, air122: 0.55, ready: false, toe122: true,   // toe122: the setup opens with `hist122.forces` (whole squads), not with the men of `deploy`
    wrecks122: ['t3485', 't3485', 'stug', 'panther', 'opelblitz', 'sdkfz222', 'panzer4'],
    credits: 'Every building\'s state from the survey "Gebäudeschäden 1945", plan from the air photographs of 1928 and "Berlin um 1940": Geoportal Berlin, Datenlizenz Deutschland – Zero – Version 2.0 · streets © OpenStreetMap contributors (ODbL) · who held the bridge and the Swiss Legation that afternoon: Russian Wikipedia, “Штурм Рейхстага” (CC BY-SA 4.0), and the Swiss National Museum, “The Swiss Embassy in Berlin”',
    brief: {
      op: 'BERLIN', date: '29 April 1945', hour: 15 * 60, clock: 60,
      place: 'Berlin · from the Moltke Bridge to the Reichstag',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'We are over the Spree. The bridge was mined and they fired the charges at dusk, but the middle held, and by midnight two divisions had a foothold in the corner houses on the far side. This morning two companies cleared the Swiss Legation, the last house before the open ground. Across the street from it stands the Ministry of the Interior, which the men call Himmler’s House; they have been trying to break into it since seven. South of both is an open square, and on the other side of the square the building the whole army has been told to take.',
      mission: 'Hold the bridge and the Legation. Clear Himmler’s House, cross the square, and take the Reichstag. Get the guns and the assault guns over the bridge first: its walls are thicker than anything a rifle company carries.',
      intel: 'About a thousand men in and round the Reichstag: SS, sailors who were flown in, flak crews, boys and old men with Panzerfausts. Machine guns in the Kroll Opera look along the whole square. A cutting for a tunnel runs across the middle of it and has filled from the river. The big guns on the Zoo flak tower, two kilometres away, can reach anything that moves in daylight.',
      history: 'The Ministry fell at four in the morning on 30 April after a day and a night, room by room. Two rushes over the square that morning failed in the fire from the Opera; the third was stopped at the flooded cutting by the flak tower. At six in the evening, with ninety guns firing on the building, three regiments got up the steps. The fight on the stairs and in the cellars went on for two more days. (Every building stands here as the city’s survey of 1945 records it.)',
    },
    hist122: {
      type: 'urban', attacker: 1, clockMin: 90, date: '29 April 1945', key: 'Reichstag',
      // THE BRIDGE AND THE LEGATION ARE SOVIET THAT AFTERNOON. Russian Wikipedia, "Shturm reykhstaga": the embassy facing the square was
      // cleared on the morning of the 29th by the companies of Pankratov and Grankin; the Swiss National Museum, from the Foreign Ministry's
      // papers: the assault of the 30th set out from it. Five of the seven are left to take.
      held122: { 1: ['Moltke Bridge', 'Swiss Legation'] },
      zones: {
        // The bridgehead: the northern courts of the quarter of corner houses at the bridge, standing in 1940 and destroyed by 1945. Drawn to what is
        // hidden (.claude/wip122/berlin/drivers/sight_mx.js: who sees whom, cell by cell) and tried on six seeds: nobody hit in the first twenty
        // seconds. The Legation is Soviet by its flag alone: with men in its courts at Begin somebody was hit on every seed, by the machine guns in
        // the Ministry and the guns on the square. What the quarter cannot hold waits across the river, the guns and all the armour with it, and
        // comes over the bridge as the second wave.
        // A START GROUND MUST HOLD ITS SECTIONS, ten units apart, with half as much again to spare, in rectangles of thirteen units and more:
        // MISSIONS drops a thinner one. Each is given ONCE: a side is shared out by the root of its rectangles' size, and a block given twice was
        // dealt more sections than it holds. No more than two samples of street in either, or tanks are put there.
        // THE GUNS ON THE QUAY FROM BEGIN: guns were rolled on to the embankment to fire over open sights at what covered the bridge (Shatilov, who commanded
        // the 150th Division, "Znamya nad reykhstagom", ch. 8), and they fired again before the assault on the Ministry (warhistory.org, "Final Assault on the
        // Reichstag"). Of the 139 windows that look on to a quarter of the bridge and more the assault guns see 91 to 94 from there, from the station yard
        // they saw none; the field gun, 60 m behind them, 84. Both stand beside the one lane by which the 8.8 cm on the square sees the quay
        // (.claude/wip122/berlin/drivers/quay_map.js; the placing by the mission itself: .claude/wip122/berlin/quay/place_off.js).
        1: [r(-414, 388, -346, 440), r(-820, 420, -602, 632), Object.assign(r(-542, 410, -488, 464), { who: 'ISU-152', face: 0.42 }), Object.assign(r(-584, 470, -530, 524), { who: 'ZiS-3', face: 0.3 })],
        // (main, 26 Dec: south of y 200 in the Ministry, and north of y 388 on the corner: with y 230 and 378 a man was hit in the first twenty seconds on six seeds
        // of six, by a machine gun at the Ministry's north-eastern windows and from the Reichstag, 624 m off; now on one of six. `.claude/wip122/main/start/MARKS.md`)
        // The Ministry's southern and western rooms: no window there sees the start ground, while from the north-eastern corner an MG 42 hit the
        // first man after a second and a half (what is left of the house lies between the two sides); the Opera and the Zelten; the square up to the
        // Reichstag's own front (a gun in the strip north of that sees the corner quarter); the government quarter and the Gate; the Tiergarten
        2: [r(-482, 142, -412, 200, true), r(-600, -90, -484, 110, true), r(-480, -90, 62, 64, true), r(62, -400, 330, 60, true), r(-480, -330, 90, -90)],
      },
      // WHO FOUGHT HERE: 130 men and 7 tanks and assault guns against 45 and two StuG (main, 25 Dec: two to three attackers for each defender of a
      // held town; it was 102 against 78, and the attack took one to three of seven). The sources give about a thousand men in and round the
      // Reichstag and two rifle divisions against them, and no strength for a single street: the numbers here are a model, the kinds are sourced.
      // Three storm groups with their sappers, Maxims and a ZiS-3 for open sights; against them two groups of the SS guards, two groups of
      // Volkssturm, one of the 8.8 cm guns before the Reichstag, a sniper pair. No mortars on either side: no source has any here.
      // Whole companies with what is not here left out (`off`, `lost`), NOT "so many platoons" (`n`): see cologne122.js.
      forces: {
        1: { id: 'sov_storm_45', n: 0, name: '150th and 171st Rifle Divisions, 79th Rifle Corps', att: { sov_isus: 1, sov_heavy: 1, sov_t34s: 1, sov_zis: 1, sov_snip: 1, sov_sap: 1 } },
        2: { id: 'ger_ss_44', n: 0, str: 0.7, off: { 0: 1, 2: 1, 3: 1, 4: 1 }, lost: { '1:3': 1, 'a.ger_vspl.0:3': 1 }, name: 'The garrison of the government quarter', att: { ger_vspl: 1, ger_88: 1, ger_snip: 1, ger_stugs: 0.67 } },
      },
    },
    terrain: lay,
    objectives: function (o) {
      var C = CM.open('berlin'); if (!C) return;
      C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: q[0] === 'F' ? 1.6 : q[0] === 'D' ? 1.3 : 1.0 }); });
    },
    win: { kind: 'seize', team: 1, flags: ['Himmler\'s House', 'Reichstag'], before: 60 * 60,
      win: 'There is a flag on the roof and there are still Germans in the cellars. They will come up on the second of May, when the whole city does. The men are writing their names on the pillars.',
      lose: 'The square is still theirs. Everything that has tried to cross it is lying in it, and at first light the flak tower will begin again.' },
    deploy: function (o) {
      var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F((x - X0) / 6)), gx(F((Y1 - y) / 6)), t, l); };
      // The same men as `hist122.forces`. The loader pads the riflemen of a list to whole sections of nine (`Game._atEstablishment`):
      // 50 Germans in small posts stood there as 78. So every list has as many riflemen as stay as they are: a multiple of the section and less than
      // half of one more, or a single one, or none (submachine gunners and light machine gunners count as riflemen). Where they stand also tells a mission where each side's front is (`frame`).
      var men = function () { for (var o = [], i = 0; i < arguments.length; i += 2) for (var n = arguments[i]; n-- > 0;) o.push(arguments[i + 1]); return o; };
      var storm = men(13, 'sovppsh', 4, 'sovsapper'), fire = men(2, 'sovppsh', 3, 'sovsapper', 2, 'sovdp28', 9, 'sovrifle', 1, 'maxim');
      d(-398, 384, 1, storm); d(-372, 410, 1, fire);                                                                      // the first storm group, in the courts of the corner houses
      d(-392, 432, 1, storm); d(-360, 396, 1, fire);                                                                      // the second, beside it
      d(-650, 470, 1, storm); d(-690, 474, 1, fire);                                                                      // the third and all the armour, across the river
      d(-700, 520, 1, men(17, 'sovrifle', 1, 'sovppsh', 3, 'sovsapper')); d(-404, 398, 1, men(2, 'sovofficer', 1, 'sovppsh', 2, 'sovsanin', 1, 'sovsniper')); d(-656, 500, 1, ['zis3']);
      d(-634, 444, 1, ['isu152', 'isu152']); d(-664, 462, 1, ['is2', 'is2']); d(-640, 524, 1, ['t3485', 't3485', 't3485']);
      // Himmler's House; the Reichstag; the Opera; the gun on the square; the Gate; the StuG by the Reichstag's corner
      d(-440, 186, 2, men(1, 'gerofficer', 1, 'gersani', 1, 'germp40', 2, 'mg42', 9, 'gerss'));
      d(-8, 0, 2, men(2, 'germp40', 1, 'gersani', 2, 'mg42', 5, 'gerss', 2, 'gervolks', 1, 'schreck', 1, 'gersniper'));
      d(-540, 6, 2, men(1, 'germp40', 1, 'mg34', 2, 'panzerfaust', 8, 'gervolks')); d(-142, 40, 2, ['flak88']);
      d(80, -190, 2, men(1, 'germp40', 1, 'mg34', 2, 'panzerfaust')); d(64, 10, 2, ['stug']); d(-20, -70, 2, ['stug']);
    },
  });

  // ---- the second battle on the same ground: the crossing, the night of 28 to 29 April -------------------------------------------------
  // After V. M. Shatilov, who commanded the 150th Division, "Znamya nad reykhstagom", ch. 8: in the evening the guns fired at whatever covered the bridge, a
  // platoon was stopped before the first barricade, the charges went and the deck sagged and held, a company got over; the rest of the regiment, the first guns
  // and tanks and men of the 171st followed in the dark; the small houses beside the Swiss Legation first, then the Legation room by room, and no more than
  // one corner of the Ministry until morning; the Germans came along the embankment and were thrown back. English Wikipedia ("Moltke Bridge") and warhistory.org
  // have the barricades broken after midnight. No smoke is told of. The hour is Berlin's summer time: sunset was at twenty past eight, full dark at ten, the
  // moon two days past full (computed). More of it, and where the sources disagree: .claude/wip122/berlin/NOTES.md.
  (function () {
    var base = window.CITY_MAPS122[window.CITY_MAPS122.length - 1];
    window.CITY_MAPS122.push(Object.assign({}, base, {
      name: 'Berlin 1945 — the Moltke Bridge', seed: 28445,
      credits: base.credits.replace(/ · who held the bridge.*$/, '') + ' · the order of the crossing after V. M. Shatilov, “Знамя над рейхстагом”, ch. 8',
      brief: {
        op: 'BERLIN', date: '28 April 1945', hour: 22 * 60 + 30, clock: 45,
        place: 'Berlin · the Moltke Bridge and the houses beyond it',
        weather: 'overcast', player: 1, attacker: 1,
        situation: 'There is no other way over. The river is fifty metres wide between granite walls, and nothing can be floated on it. They fired their charges at dusk; the middle of the bridge sagged and stayed where it was. The first platoon to try it lay down in front of the barricade. Then a company got across, and since dark it has been sitting in what is left of the small houses at the far corner. Everybody else is still on this bank.',
        mission: 'Take the battalion over in the dark and join the company at the corner. Then clear the Swiss Legation before it is light: the men call it the white house, and whoever has its windows can shoot into the red one across the street. A corner of that would be enough for one night.',
        intel: 'Waffen-SS in the Ministry of the Interior and the houses along the embankment, old men of the Volkssturm behind them; how many, nobody can say. There is a barricade at each end of the bridge. They will come along the embankment and try to throw the company into the river. Nobody sees further than across a street tonight, and neither do their machine guns.',
        history: 'The rest of the regiment went over that night, and men of the division on its left by the same bridge. By morning most of the Legation was theirs, and of the red house one corner on the ground floor. At seven every gun that could be brought to bear opened on the Ministry. The Reichstag was less than four hundred metres from the Legation, and it took two more days.',
      },
      // The Germans have their battalion's mortars and no more: at seven in the evening fifty-nine guns of the division had fired at the batteries that covered the bridge (Shatilov)
      support122: { 1: { fs_mortar120: 2, fs_arty105: 2 }, 2: { fs_mortar8cm: 2 } },
      dark122: true,                                                                                 // the dark hides a man from their commander as it does from every man's own eye (`Game._knowMul119`)
      hist122: {
        type: 'urban', attacker: 1, clockMin: 60, date: '28 April 1945', key: 'Swiss Legation',
        held122: { 0: ['Moltke Bridge'], 1: ['The corner houses'] },      // (0: nobody has the bridge itself)
        zones: {
          // The company at the corner, two sections by name (the first of each name): one in the rooms of the corner houses, the sappers behind them, by the game's
          // own line of sight from the garrison's windows (.claude/wip122/berlin/night/losmap2.js). They lie low until the others are over the bridge (`wait`,
          // seconds); the regiment in the north of the yard, beyond the reach of the machine guns over there; the tanks before it, so that nobody stands between
          // them and the river: Shatilov has the first of them over in the dark, others not before the morning of the 30th; the gun on the quay beside them
          1: [r(-790, 556, -480, 650),
            Object.assign(r(-402, 351, -352, 401), { who: 'Shturmovoye Otd. 2', face: 0.4, wait: 150 }), Object.assign(r(-404, 428, -350, 478), { who: 'Sapyory', face: 0.4, wait: 150 }),
            Object.assign(r(-756, 440, -702, 494), { who: 'Tanki', face: 1.3 }), Object.assign(r(-664, 414, -610, 468), { who: 'ZiS-3', face: 0.3 })],
          // The Ministry up to its own north front, the houses on the river, the Legation; what comes along the embankment starts south-east of them. Four have
          // posts by name: a section in the Legation, one in the house on the river, one in the Ministry's corner on the embankment, which looks on to the south
          // end of the bridge, and a machine gun in one of the small houses beside the Legation, the first that were fought for
          2: [r(-466, 160, -376, 302, true), r(-552, 150, -490, 260, true), r(-362, 226, -296, 306, true), r(-254, 90, -140, 250),
            Object.assign(r(-362, 226, -296, 306, true), { part: 'outpost', who: '1. Gruppe', stay: true, face: 3.14, house: r(-338, 263, -320, 281) }),
            Object.assign(r(-552, 170, -490, 260, true), { part: 'outpost', who: '2. Gruppe', stay: true, face: 3.14, house: r(-500, 206, -488, 236) }),
            Object.assign(r(-466, 250, -414, 302, true), { part: 'outpost', who: '3. Gruppe', stay: true, face: -2.36 }),
            Object.assign(r(-352, 264, -300, 314, true), { part: 'outpost', who: 's.M.G.-Trupp 1', stay: true, face: 3.14, house: r(-332, 296, -320, 314) })],
        },
        // The same model as the next day's: two to three attackers for each defender. No tank, no 8.8 and no sniper on the German side: at night they see nothing
        forces: {
          1: { id: 'sov_storm_45', n: 0, name: '756th Rifle Regiment, 150th Rifle Division', att: { sov_t34s: 1, sov_zis: 1, sov_sap: 1 } },
          2: { id: 'ger_ss_44', n: 0, str: 0.7, off: { 0: 1, 2: 1, 3: 1, 4: 1 }, lost: { 'a.ger_vspl.0:3': 1 }, name: 'The garrison of the bridge and the Ministry', att: { ger_vspl: 1, ger_smgs: 1 } },
        },
      },
      objectives: function (o) { NIGHT.forEach(function (q) { o.flag((q[1] - X0) / 6 / N, (Y1 - q[2]) / 6 / N, q[0], { tag: q[3], r: q[4] || 1 }); }); },
      win: { kind: 'seize', team: 1, flags: ['Moltke Bridge', 'Swiss Legation'], before: 45 * 60,
        win: 'The Legation is quiet from the cellar to the roof. Across the street they are still knocking bricks out of the windows to shoot through, and behind you there is a gun on the bridge, being pulled over by hand.',
        lose: 'It is getting light. The company at the corner has stopped answering, and the bridge lies there with nobody on it who can move.' },
      deploy: function (o) {
        var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F((x - X0) / 6)), gx(F((Y1 - y) / 6)), t, l); };
        var men = function () { for (var o = [], i = 0; i < arguments.length; i += 2) for (var n = arguments[i]; n-- > 0;) o.push(arguments[i + 1]); return o; };      // the same men as `hist122.forces`, in lists the loader does not pad: see above
        var storm = men(13, 'sovppsh', 4, 'sovsapper'), fire = men(2, 'sovppsh', 3, 'sovsapper', 2, 'sovdp28', 9, 'sovrifle', 1, 'maxim');
        d(-377, 376, 1, storm); d(-377, 453, 1, fire);                                                                      // the company, in the corner houses and behind them
        d(-540, 600, 1, storm); d(-580, 610, 1, fire); d(-520, 580, 1, storm); d(-570, 570, 1, fire);                       // the battalion in the yard
        d(-620, 580, 1, men(16, 'sovrifle', 2, 'sovppsh', 3, 'sovsapper')); d(-600, 600, 1, men(2, 'sovofficer', 2, 'sovsanin'));
        d(-637, 441, 1, ['zis3']); d(-729, 467, 1, ['t3485', 't3485', 't3485']);
        // the Ministry, the river houses, the Legation; the Volkssturm south-east of them
        d(-440, 250, 2, men(1, 'gerofficer', 1, 'gersani', 2, 'germp40', 3, 'mg42', 7, 'gerss')); d(-500, 200, 2, men(1, 'germp40', 2, 'mg42', 8, 'gerss'));
        d(-330, 270, 2, men(2, 'germp40', 3, 'mg42', 10, 'gerss', 1, 'schreck')); d(-200, 170, 2, men(3, 'germp40', 2, 'mg34', 4, 'panzerfaust', 10, 'gervolks', 1, 'gersani'));
      },
    }));
  })();
})();
