/* ===========================================================================
 * far122.js — round 122: WHAT IS SMALL ON THE SCREEN IS DRAWN SMALL.
 *
 * 1. A HEDGE HAS A FAR LEVEL (`game.farProps122`). A cell of hedge is five to
 *    seven hundred triangles, whatever it covers: at the playing camera thirty
 *    pixels, zoomed out seven. Trees have had three levels since round 120;
 *    hedges, which stand in their thousands round the gardens and fields of the
 *    maps laid from old photographs, had one, and were two thirds of the
 *    triangles of a frame there. A batch of them (PropBatcher.bake) gets two
 *    coarser shapes, made from its own at the first use: the bank keeps its
 *    corners, every corner of the crown goes to the mean of its cell in a coarse
 *    grid, colour, light and sway with it, so the coarse one has the same mass,
 *    the same green and the same leafy edge (the leaves are cut in the shader,
 *    not in the shape). `pack` stands in for the plain packing in
 *    PropBatcher.cull: the same instances, sorted by the size they have on the
 *    screen; a coarse shape is one draw for the whole map, not one a quarter.
 *
 * 2. A MAN FOUR PIXELS TALL IS A MINIATURE, however few there are and in a
 *    house too (`game.farMen122`). CrowdLod (round 107) drew them so only when
 *    more than eighty stood on the screen, and never a man in a room, because
 *    his outline through the walls (round 115) hangs on his own skeleton: each
 *    of those was three skinned draws of 4,600 triangles for a mark of a few
 *    pixels, and in a battle fought in houses that is most of the men. His
 *    outline is a miniature's too now (`men.push`), one draw a pose.
 *
 * Drawing only; nothing of a battle reads either.
 * ======================================================================== */
(function (root) {
  'use strict';
  var F = root.Far122 = {
    PX: [46, 20],                                                                 // the width on the screen (CSS pixels, without the sway's margin) under which the first and the second coarse shape stand in
    GRID: [{ 0: null, 1: [8, 4, 4], 2: [6, 2, 2] }, { 0: [2, 3, 6], 1: [4, 3, 2], 2: [3, 2, 2], along: true }],   // for each: the cells along, up and across a kind (0 the bank, 1 the crown, 2 the verge) is gathered in; null = its own corners; along: a row's bank and verge lit evenly
    LEAST: 240                                                                    // triangles: a shape with fewer is not worth a second
  };
  F.ALONG = true;
  var DRESS = function (f) { return root.cosmeticScope ? root.cosmeticScope(f) : f(); };   // three.js gives every new object a name from Math.random: never from the battle's
  var SWAY = 0.6;                                                                 // PB_SWAY: what PropBatcher adds to a bound for the wind

  /** `geo` (corners not shared, kinds in `hedge.x`) with its corners gathered in `G` cells a side: indexed, the same attributes */
  F.coarse = function (geo, G) {
    var T = root.THREE, A = geo.attributes, P = A.position.array, n = A.position.count, H = A.hedge ? A.hedge.array : null, names = Object.keys(A).filter(function (k) { return A[k].array.length === n * A[k].itemSize && !A[k].isInstancedBufferAttribute; });
    var kind = function (i) { return H ? H[i * 3] : 0; }, box = {}, i, a, k, j; if (geo.index) return null;
    for (i = 0; i < n; i++) { k = kind(i); var b = box[k] || (box[k] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (a = 0; a < 3; a++) { b[a] = Math.min(b[a], P[i * 3 + a]); b[a + 3] = Math.max(b[a + 3], P[i * 3 + a]); } }
    var cell = new Map(), of = new Int32Array(n), sum = [], w = [], rows = [], stride = 0, at = {}; names.forEach(function (q) { at[q] = stride; stride += A[q].itemSize; });
    var area = function (t) { var x = t * 3, y = x + 3, z = x + 6, ux = P[y] - P[x], uy = P[y + 1] - P[x + 1], uz = P[y + 2] - P[x + 2], vx = P[z] - P[x], vy = P[z + 1] - P[x + 1], vz = P[z + 2] - P[x + 2]; return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); };
    for (i = 0; i < n; i++) {
      k = kind(i); b = box[k]; var g = G[k], id = k; if (!g) id = k + '|' + P[i * 3].toFixed(3) + '|' + P[i * 3 + 1].toFixed(3) + '|' + P[i * 3 + 2].toFixed(3); else for (a = 0; a < 3; a++) id = id * 16 + Math.min(g[a] - 1, Math.floor((P[i * 3 + a] - b[a]) / Math.max(1e-6, b[a + 3] - b[a]) * g[a]));
      var row = id; if (g) row = (k * 16 + Math.floor(id / 16) % 16) * 16 + id % 16;
      j = cell.get(id); if (j === undefined) { j = w.length; cell.set(id, j); w.push(0); sum.push(new Float64Array(stride)); rows.push(g && G.along && k !== 1 ? row : -1); } of[i] = j; var m = area((i / 3 | 0) * 3) + 1e-7; w[j] += m;
      names.forEach(function (q) { var s = A[q].itemSize, V = A[q].array, o = at[q]; for (var e = 0; e < s; e++) sum[j][o + e] += V[i * s + e] * m; });
    }
    // the bank and the verge of a shape of two cells take their light, colour and rim from the whole length of the row: gathered each in its half, the two ends of a cell faced
    // two ways, and with the sun low a row of them was a dashed line
    if (G.along) { var RW = new Map(); for (j = 0; j < w.length; j++) { if (rows[j] < 0) continue; var rw = RW.get(rows[j]); if (!rw) RW.set(rows[j], rw = { s: new Float64Array(stride), w: 0, l: [] }); rw.w += w[j]; rw.l.push(j); for (a = 0; a < stride; a++) rw.s[a] += sum[j][a]; }
      RW.forEach(function (rw) { rw.l.forEach(function (j) { names.forEach(function (q) { if (q === 'position') return; var o = at[q], e; for (e = 0; e < A[q].itemSize; e++) sum[j][o + e] = rw.s[o + e] / rw.w * w[j]; if (q === 'normal' || q === 'hedgeRim') sum[j][o] = 0; }); }); }); }
    var out = new T.BufferGeometry(), nv = w.length, arr = {}; names.forEach(function (q) { arr[q] = new Float32Array(nv * A[q].itemSize); });
    for (j = 0; j < nv; j++) names.forEach(function (q) { var s = A[q].itemSize, o = at[q], V = arr[q], e, l = 0; for (e = 0; e < s; e++) { V[j * s + e] = sum[j][o + e] / w[j]; l += V[j * s + e] * V[j * s + e]; } if ((q === 'normal' || q === 'hedgeRim') && l > 1e-9) for (l = Math.sqrt(l), e = 0; e < s; e++) V[j * s + e] /= l; if (q === 'hedge') V[j * s] = Math.round(V[j * s]); });
    // a mean lies inside what it is the mean of: the coarse one is let out again to the old one's box, kind by kind
    var K2 = new Int32Array(nv), nb = {}; for (i = 0; i < n; i++) K2[of[i]] = kind(i); for (j = 0; j < nv; j++) { b = nb[K2[j]] || (nb[K2[j]] = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (a = 0; a < 3; a++) { b[a] = Math.min(b[a], arr.position[j * 3 + a]); b[a + 3] = Math.max(b[a + 3], arr.position[j * 3 + a]); } }
    for (j = 0; j < nv; j++) { if (!G[K2[j]]) continue; var o0 = box[K2[j]], o1 = nb[K2[j]]; for (a = 0; a < 3; a++) { var full = a === 0 ? 1 : 0.94, c0 = (o0[a] + o0[a + 3]) / 2, h0 = (o0[a + 3] - o0[a]) / 2 * full, c1 = (o1[a] + o1[a + 3]) / 2, h1 = Math.max(1e-6, (o1[a + 3] - o1[a]) / 2); if (a === 1) { c0 = o0[1] + h0; } arr.position[j * 3 + a] = c0 + (arr.position[j * 3 + a] - c1) / h1 * h0; } }
    var ix = [], seen = new Set(); for (i = 0; i < n; i += 3) { var x = of[i], y = of[i + 1], z = of[i + 2]; if (x === y || y === z || x === z) continue; var r = x < y && x < z ? [x, y, z] : y < z ? [y, z, x] : [z, x, y], key = (r[0] * 4096 + r[1]) * 4096 + r[2]; if (seen.has(key)) continue; seen.add(key); ix.push(r[0], r[1], r[2]); }
    names.forEach(function (q) { out.setAttribute(q, new T.BufferAttribute(arr[q], A[q].itemSize)); }); out.setIndex(ix); out.computeBoundingSphere(); return out;
  };
  /** the coarse shapes of a prop's, made once; null for one that is not worth them */
  F.levels = function (geo) {
    var u = geo.userData; if (u.far122 !== undefined) return u.far122; var A = geo.attributes; u.far122 = null;
    if (geo.index || !A.hedge || !A.hedgeRim || u.draped || u.t120 || A.position.count < F.LEAST * 3) return null; var K = A.hedge.array, leaf = 0; for (var i = 0; i < K.length; i += 3) { if (K[i] > 2.5) return null; if (K[i] > 0.5 && K[i] < 1.5) leaf++; } if (leaf < K.length / 9) return null;   // hedges and nothing else: a bank or none, a crown, a verge; no bark and no stone
    u.far122 = F.GRID.map(function (g) { return F.coarse(geo, g); }); return u.far122[0] ? u.far122 : (u.far122 = null);
  };
  var BEFORE = function () { var C = this.userData.cull; if (C && C.split) this.count = C.nv; }, AFTER = function () { var C = this.userData.cull; if (C && C.split) this.count = C.ns; };
  /** PropBatcher.bake: a batch just made; its coarse sets hang on the batcher, one a shape for the whole map */
  F.batch = function (B, im, b) {
    var L = F.levels(b.geo); if (!L) return; var S = B._far122 || (B._far122 = new Map()), key = b.geo.uuid + '|' + b.mat.uuid + '|' + (b.cast ? 1 : 0) + (b.recv ? 1 : 0), s = S.get(key);
    if (!s) S.set(key, s = { geo: L, mat: b.mat, cast: b.cast, recv: b.recv, cap: 0, mesh: null, out: [[[], []], [[], []]] }); s.cap += b.mats.length; im.userData.cull.far122 = s; s.mesh = null;
  };
  /** after the last batch: the coarse sets' own instanced meshes, taken down with the batches */
  F.baked = function (B) {
    var S = B._far122; if (!S) return; S.forEach(function (s, key) {
      if (!s.cap) { S.delete(key); return; }
      s.mesh = s.geo.map(function (g) { var m = new THREE.InstancedMesh(g, s.mat, s.cap); m.castShadow = s.cast; m.receiveShadow = s.recv; if (s.mat._canopyDepth) m.customDepthMaterial = s.mat._canopyDepth; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false;
        m.userData.propBatch = true; m.userData.cull = { t120child: true, far122child: true, nv: 0, ns: 0, split: false }; m.onBeforeRender = BEFORE; m.onAfterRender = AFTER; m.name = 'far122'; B.scene.add(m); B.batches.push(m); return m; }); s.cap = 0; });
  };
  var S1 = null, S2 = null, L0 = [[], []];
  /** PropBatcher.cull for one batch: the instances the picture or a shadow in it can show, by the size they have there. Returns how many */
  F.pack = function (im, C, F1, F2, cast, down, Ld, camera, split) {
    var e_ = camera.matrixWorld.elements, eye = { x: e_[12], y: e_[13], z: e_[14] }, g = root.game, focal = ((g && g.renderer && g.renderer.domElement.clientHeight) || 768) / (2 * Math.tan((camera.fov || 50) * Math.PI / 360));
    S1 = S1 || new THREE.Sphere(); S2 = S2 || new THREE.Sphere(); var s = C.far122, sp = C.sph, n = C.n, drawn = 0, i; L0[0].length = L0[1].length = 0;
    for (i = 0; i < n; i++) {
      var r = sp[i * 4 + 3]; if (r < 0) continue; S1.center.set(sp[i * 4], sp[i * 4 + 1], sp[i * 4 + 2]); S1.radius = r; var inC = F1.intersectsSphere(S1), inS = false;
      if (cast && F2.intersectsSphere(S1)) { if (inC) inS = true; else { var t = Math.min(200, Math.max(0, S1.center.y + r - (C.gy ? C.gy[i] : -50)) / down) * 0.5; S2.center.set(S1.center.x + Ld.x * t, S1.center.y + Ld.y * t, S1.center.z + Ld.z * t); S2.radius = r + t + 4; inS = F1.intersectsSphere(S2); } }
      if (!inC && !inS) continue; drawn++; var px = 2 * Math.max(0.1, r - SWAY) * focal / Math.max(1e-3, Math.hypot(S1.center.x - eye.x, S1.center.y - eye.y, S1.center.z - eye.z)), k = inS || !split ? 0 : 1;
      if (px >= F.PX[0]) L0[k].push(i); else s.out[px >= F.PX[1] ? 0 : 1][k].push(C.all, i);
    }
    F.write(im, L0[0], L0[1], C.all, split, C.casts); return drawn;
  };
  F.write = function (m, a, b, all, split, casts) {
    var M = m.instanceMatrix, A = M.array, C = m.userData.cull, j = 0, q, e, i; var one = function (S, i) { for (e = 0; e < 16; e++) A[j * 16 + e] = S[i * 16 + e]; j++; }, put = function (L) { if (all) for (q = 0; q < L.length; q++) one(all, L[q]); else for (q = 0; q < L.length; q += 2) one(L[q], L[q + 1]); };
    put(a); var ns = j; put(b); C.nv = j; C.ns = ns; C.split = split; if (split && m.onBeforeRender !== BEFORE) { m.onBeforeRender = BEFORE; m.onAfterRender = AFTER; }
    m.count = split ? ns : j; m.castShadow = !!casts && (!split || ns > 0); m.visible = j > 0; M.updateRange.offset = 0; M.updateRange.count = j * 16; M.needsUpdate = true;
  };
  // ---- 2. the men
  var M = F.men = { PX: 4.5, IN: 9, on: false, n: [], mesh: [], mat: null };        // PX: a man's height on the screen (CSS pixels) under which he is a miniature however few there are; IN: under which one in a room is, on a crowded screen
  M.material = function () {
    var m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, depthTest: true, toneMapped: false, fog: false }); m.depthFunc = THREE.GreaterDepth;   // Game._makeXray's, for an instance
    m.onBeforeCompile = function (sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vXrN;\nvarying vec3 vXrV;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvXrN = normalMatrix * (mat3(instanceMatrix) * normal);\nvXrV = -mvPosition.xyz;\nmvPosition.xyz -= normalize(mvPosition.xyz) * ' + M.PULL.toFixed(4) + ';\ngl_Position = projectionMatrix * mvPosition;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vXrN;\nvarying vec3 vXrV;')
        .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'float xrR = 1.0 - abs(dot(normalize(vXrN), normalize(vXrV)));\ngl_FragColor = vec4(diffuseColor.rgb * (0.75 + 0.6 * xrR), (0.28 + 0.72 * xrR * xrR) * opacity);');
    };
    m.customProgramCacheKey = function () { return 'xray122'; }; return m;
  };
  M.PULL = 0.06; M.HEX = [0, 0x63d2ff, 0xff5a36, 0x9fe36b]; var COL = null;
  M.begin = function () { for (var p = 0; p < M.n.length; p++) M.n[p] = 0; M.on = true; };
  /** a man in a room, seen through its walls: `kind` 1 his own side's, 2 an enemy, 3 an ally (`u._xrayWant`) */
  M.push = function (CL, pose, matrix, kind) {
    var n = M.n[pose] || 0, m = M.mesh[pose]; COL = COL || new THREE.Color();
    if (!m || n >= m.userData.cap) DRESS(function () { var cap = Math.max(32, n * 2), w = new THREE.InstancedMesh(CL.sets[pose].geo, M.mat || (M.mat = M.material()), cap); w.instanceMatrix.setUsage(THREE.DynamicDrawUsage); w.setColorAt(0, COL.setHex(0xffffff)); w.instanceColor.setUsage(THREE.DynamicDrawUsage); w.frustumCulled = false; w.matrixAutoUpdate = false; w.castShadow = w.receiveShadow = false; w.renderOrder = 20; w.name = 'crowd:outline'; w.userData.cap = cap; w.raycast = function () {};
      if (m) { w.instanceMatrix.array.set(m.instanceMatrix.array.subarray(0, n * 16)); w.instanceColor.array.set(m.instanceColor.array.subarray(0, n * 3)); if (m.parent) m.parent.remove(m); if (m.dispose) m.dispose(); } m = M.mesh[pose] = w; });
    m.setMatrixAt(n, matrix); m.setColorAt(n, COL.setHex(M.HEX[kind] || M.HEX[1])); M.n[pose] = n + 1;
  };
  M.end = function (scene) { M.mesh.forEach(function (m, p) { if (!m) return; if (m.parent !== scene) scene.add(m); m.count = M.n[p]; m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }); };
  M.idle = function () { if (!M.on) return; M.on = false; M.mesh.forEach(function (m, p) { M.n[p] = 0; if (m) { m.count = 0; m.visible = false; } }); };

  /** after the last batch of `cull` */
  F.end = function (B, split) { var S = B._far122; if (S) S.forEach(function (s) { if (!s.mesh) return; s.mesh.forEach(function (m, l) { F.write(m, s.out[l][0], s.out[l][1], null, split && s.cast, s.cast); s.out[l][0].length = s.out[l][1].length = 0; }); }); };
})(window);
