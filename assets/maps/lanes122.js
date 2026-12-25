/* ===========================================================================
 * lanes122.js — round 122: A LANE IS DRAWN ALONG ITS LINE, NOT CELL BY CELL.
 *
 * The ground takes its colour from one sample a cell, and a cell is six metres.
 * A lane one cell wide therefore faded into the fields on both sides: from the
 * playing camera the Breedeweg could not be seen between its own houses, and
 * roads are what a player steers by.
 *
 * A map that knows the lines of its lanes hands them over (`lay`), each with
 * its class. Two pictures are made of them: how far a point lies from the EDGE
 * of the nearest lane (a byte, 0.03 m a step, about a metre a texel; the edge
 * stays sharp, because the distance runs evenly between two texels) and what
 * kind of lane that is. The ground's own material (groundsplat.js) reads both
 * and hands the pixel to the road: the colour of the class, its surface, two
 * wheel ruts, grass between them, a verge on either side.
 *
 * Drawing only. The battle walks on the cells as before; a shell hole, whose
 * cells turn to earth, takes the lane away where it lies. No draw call more:
 * one fetch a pixel of ground, on the maps that call it. Everywhere else the
 * ground's program is the one it was (`off`, at every map load).
 *
 *     Lanes122.lay(terrain, { lanes: [[class, [x, z, x, z, ...]], ...],
 *                             x0, z0, cell, n })   // points in plan cells
 *     classes: 0 paved, 1 metalled, 2 sand lane, 3 ride in a wood, 4 path
 * ======================================================================== */
(function (root) {
  'use strict';
  var IN = 3, OUT = 5, METRES = 4;                                                // what a byte can say: metres inside the edge, metres outside it; metres a world unit
  var L = root.Lanes122 = {
    on: false, CLASSES: ['paved', 'metalled', 'sand', 'ride', 'path'],
    CUT: 0.24, FAR: [0.13, 0.20],                                                // the ground in the distance, see `code` and `far`: the share below which a surface is not read, and the units a pixel covers from which its tile is only its mean
    HALF: [2.5, 2.0, 1.5, 1.3, 0.8],                                             // half the width, metres. A sheet of 1:25,000 gives the class and not the metres: these are the usual ones for the class
    FAVOUR: [1.5, 1.0, 0.5, 0.2, 0]                                              // where two lanes meet the better surface runs through
  };

  /** the corners of a surveyed line, rounded: never more than a metre off the point */
  L.soft = function (p) {
    var o = [p[0], p[1]], n = p.length / 2;
    for (var i = 1; i < n - 1; i++) {
      var x = p[i * 2], z = p[i * 2 + 1], ax = p[i * 2 - 2] - x, az = p[i * 2 - 1] - z, bx = p[i * 2 + 2] - x, bz = p[i * 2 + 3] - z, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
      if (la < 0.5 || lb < 0.5) { o.push(x, z); continue; }
      var turn = Math.PI - Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / la / lb))); if (turn < 0.05) { o.push(x, z); continue; }
      var c = Math.min(12, 0.4 * la, 0.4 * lb, 2 / Math.sin(turn / 2)), x0 = x + ax / la * c, z0 = z + az / la * c, x1 = x + bx / lb * c, z1 = z + bz / lb * c;
      for (var k = 0; k <= 4; k++) { var t = k / 4, u = 1 - t; o.push(u * u * x0 + 2 * u * t * x + t * t * x1, u * u * z0 + 2 * u * t * z + t * t * z1); }
    }
    o.push(p[n * 2 - 2], p[n * 2 - 1]); return o;
  };

  /** every texel (side `s`, `n` a side) within `R` of the segment: f(index, metres from the segment) */
  function near(n, s, R, x0, z0, x1, z1, f) {
    var dx = x1 - x0, dz = z1 - z0, q = dx * dx + dz * dz || 1e-9, len = Math.sqrt(q), lo = Math.min(x0, x1) - R, hi = Math.max(x0, x1) + R;
    for (var r = Math.max(0, Math.floor((Math.min(z0, z1) - R) / s - 0.5)), e = Math.min(n - 1, Math.ceil((Math.max(z0, z1) + R) / s - 0.5)); r <= e; r++) {
      var pz = (r + 0.5) * s, a = lo, b = hi; if (Math.abs(dz) > 1e-6) { var xc = x0 + (pz - z0) / dz * dx, w = R * len / Math.abs(dz); a = Math.max(a, xc - w); b = Math.min(b, xc + w); }
      for (var c = Math.max(0, Math.floor(a / s - 0.5)), ce = Math.min(n - 1, Math.ceil(b / s - 0.5)); c <= ce; c++) {
        var px = (c + 0.5) * s, t = Math.max(0, Math.min(1, ((px - x0) * dx + (pz - z0) * dz) / q)), d = Math.hypot(px - x0 - t * dx, pz - z0 - t * dz); if (d <= R) f(r * n + c, d); } }
  }
  /** lanes: [[class, [x, z, ...]], ...] in metres from the corner of a box `side` metres wide -> { sd: n x n bytes, metres from the edge; cl: k x k x 4 bytes, which of the first four classes (none: a path) } */
  L.field = function (lanes, side, n, k) {
    var D = new Float32Array(n * n).fill(OUT), B = new Float32Array(k * k).fill(1e9), cl = new Uint8Array(k * k * 4), sd = new Uint8Array(n * n), i; for (i = 2; i < cl.length; i += 4) cl[i] = 255;
    lanes.forEach(function (l) {
      var c = l[0], h = L.HALF[c], v = L.FAVOUR[c], p = L.soft(l[1]);
      var a = function (j, d) { if (d - h < D[j]) D[j] = d - h; }, b = function (j, d) { d -= h + v; if (d < B[j]) { B[j] = d; j *= 4; cl[j] = cl[j + 1] = cl[j + 2] = cl[j + 3] = 0; if (c < 4) cl[j + c] = 255; } };
      for (var q = 0; q + 3 < p.length; q += 2) { near(n, side / n, h + OUT, p[q], p[q + 1], p[q + 2], p[q + 3], a); near(k, side / k, h + OUT + 2 * side / k, p[q], p[q + 1], p[q + 2], p[q + 3], b); }
    });
    for (i = 0; i < D.length; i++) sd[i] = Math.round((Math.max(-IN, Math.min(OUT, D[i])) + IN) / (IN + OUT) * 255);
    return { sd: sd, cl: cl };
  };

  // ---- the ground's material ------------------------------------------------------------------------------------------------------------
  var A1 = 'gw[19] = vGSplatE.w;', A2 = '#include <color_fragment>', A3 = 'if (w > 0.01) {', A4 = 'float gFw = gFarW * uGFarL[i];', f = function (v) { return v.toFixed(3); }, v3 = function (a) { return 'vec3(' + a.map(f).join(', ') + ')'; };
  /** colours as the surfaces of the ground have them (TYPE_DEF), before the ground's own darkening */
  L.LOOK = { paved: [0.450, 0.350, 0.300], metalled: [0.640, 0.605, 0.530], sand: [0.740, 0.640, 0.455], ride: [0.470, 0.390, 0.280], path: [0.650, 0.560, 0.400], rut: 0.74, verge: [0.330, 0.390, 0.170], litter: [0.300, 0.260, 0.170], wide: 1.25, dark: 0.62 };
  var PARS = 'uniform sampler2D uLnSd; uniform sampler2D uLnCl; uniform vec3 uLnBox; uniform vec3 uLnFar;\nvec3 lnCol = vec3(0.0); vec3 lnDet = vec3(1.0); float lnM = 0.0;\n';
  var code = function () {
    var K = L.LOOK, H = L.HALF; return '\n' + [
      // A SURFACE COSTS FOUR TO SEVEN TEXTURE READS A PIXEL, however little of it is there. Where a pixel covers half a metre and more its detail is gone and only its colour is left, which the vertices carry:
      // there a surface with less than a quarter of the pixel is not read (the shares are summed again after it, so nothing gets darker)
      '  float lnPx = length(fwidth(vGPos.xz)), lnCut = mix(0.01, uLnFar.z, smoothstep(0.028, 0.15, lnPx)), lnFade = smoothstep(uLnFar.x, uLnFar.y, lnPx); vec2 lnDx = dFdx(vGPos.xz), lnDy = dFdy(vGPos.xz);',
      '  {',
      '    vec2 lnU = (vGPos.xz - uLnBox.xy) * uLnBox.z;',
      '    float lnP = length(fwidth(vGPos.xz)) * 2.83;                             // metres of ground a pixel covers',
      '    float lnE = texture2D(uLnSd, lnU).r * ' + f(IN + OUT) + ' - ' + f(IN) + ';                    // metres from the edge of the lane, less than nothing on it',
      '    if (lnE < 3.4) {',
      '      vec4 lnW = textureLod(uLnCl, lnU, 0.0); float lnPa = max(0.0, 1.0 - dot(lnW, vec4(1.0)));',
      '      float lnH = dot(lnW, vec4(' + H.slice(0, 4).map(f).join(', ') + ')) + lnPa * ' + f(H[4]) + ', lnFi = clamp(1.35 - lnP * 1.1, 0.0, 1.0);',
      '      float lnN = lnFi > 0.0 ? gVNoise(vGPos.xz * 2.6 + 3.1) : 0.5;',
      '      float lnEe = lnE + (lnN - 0.5) * 0.8 * lnFi, lnAa = max(0.15, lnP * 0.6);',
      '      float lnR = 1.0 - smoothstep(-lnAa, lnAa, lnEe - lnP * 0.4);             // the road; a pixel in the distance is wider than its edge, so it keeps a little more',
      '      float lnV = (1.0 - smoothstep(' + f(K.wide - 0.3) + ', ' + f(K.wide + 0.9) + ' + lnP * 0.5, lnEe)) * (0.92 - 0.75 * lnPa);   // the verge',
      '      float lnC = max(0.0, lnH + lnE), lnRu = smoothstep(0.46, 0.12, abs(lnC - 0.74)) * lnFi, lnCr = smoothstep(0.50, 0.12, lnC) * lnFi;   // from the middle: the wheels, and what grows between them',
      '      vec3 lnB = ' + v3(K.paved) + ' * lnW.x + ' + v3(K.metalled) + ' * lnW.y + ' + v3(K.sand) + ' * lnW.z + ' + v3(K.ride) + ' * lnW.w + ' + v3(K.path) + ' * lnPa;',
      '      vec3 lnG = mix(' + v3(K.verge) + ', ' + v3(K.litter) + ', lnW.w);',
      '      lnB *= mix(1.0, ' + f(K.rut) + ', lnRu * (lnW.z + lnW.w * 0.8 + lnW.y * 0.45 + lnW.x * 0.15));',
      '      lnB = mix(lnB, lnG, lnCr * (0.35 + 0.65 * lnN) * (lnW.z * 0.75 + lnW.w * 0.6 + lnW.y * 0.12));',
      '      lnB *= 1.0 - 0.24 * (1.0 - smoothstep(0.0, 0.42, abs(lnE + 0.12))) * lnFi;   // the furrow along its edge',
      '      lnM = lnR + (1.0 - lnR) * lnV; lnM *= 1.0 - smoothstep(0.55, 0.90, gw[1] + gw[7] + gw[14]);   // a shell hole has no road in it',
      '      lnCol = mix(lnG * (0.86 + 0.28 * lnN), lnB, lnR) * ' + f(K.dark) + ';',
      '      for (int i = 0; i < 20; i++) gw[i] *= 1.0 - lnM;',
      '      float lnQ = lnM * lnR; gw[8] += lnQ * lnW.x; gw[9] += lnQ * lnW.y; gw[16] += lnQ * (lnW.z + lnPa); gw[18] += lnQ * lnW.w; gw[11] += lnM - lnQ;',
      '    }',
      '  }'].join('\n') + '\n'; };
  // THE TILE IN THE DISTANCE. A surface is read three times a pixel (so that its tile does not show) and once more at six times the size. Where a pixel covers half a metre the three have run together
  // into the tile's mean: there they are not read, the mean stands in for them, and one read a surface is left of four. The two go over into each other between FAR[0] and FAR[1], so no line shows, and the one read counts for half as much again, so that a field keeps its grain.
  var far = '\n      if (lnPx > uLnFar.y) {\n        float lnFw = min(1.0, gFarW * uGFarL[i] * 1.5), lnHh = 0.5; vec3 lnA = uGMean[i];\n        if (lnFw > 0.0) { vec4 lnAf = textureGrad(uGAlb, vec3(mat2(0.799, -0.602, 0.602, 0.799) * (vGPos.xz * uGScale[i]) * uGFar + vec2(0.37, 0.61), float(i)), lnDx * uGScale[i] * uGFar, lnDy * uGScale[i] * uGFar);\n          lnA = mix(lnA, gLin(lnAf.rgb), lnFw); lnHh = mix(0.5, lnAf.a, lnFw); }\n        float lnX = 0.15 + lnHh, lnX2 = lnX * lnX, lnBb = w * lnX2 * lnX2 * lnX;\n        ga += lnBb * lnA / uGMean[i]; gMac += lnBb * mix(uGMacLo[i], uGMacHi[i], gMv); gh += lnBb * lnHh; gs += lnBb; continue;\n      }\n';
  var fade = 'if (lnFade > 0.0) at = mix(at, vec4(pow(uGMean[i], vec3(0.4545)), 0.5), lnFade);\n      ';
  // what the vertices know and a lane does not (scorched earth) still darkens it
  var CODE2 = '\nif (lnM > 0.0) {\n  float lnS = 1.0;\n#ifdef USE_COLOR\n  lnS = clamp(dot(vColor.rgb, vec3(3.3333)), 0.35, 1.0);\n#endif\n  diffuseColor.rgb = mix(diffuseColor.rgb, lnDet * lnCol * lnS, lnM);\n}\n';
  var U = L.U = { uLnSd: { value: null }, uLnCl: { value: null }, uLnBox: { value: null }, uLnFar: { value: null } };
  L.shader = function (fs) { return fs.indexOf(A1) < 0 || fs.indexOf(A2) < 0 || fs.indexOf(A3) < 0 || fs.indexOf(A4) < 0 || fs.indexOf('float gVNoise(') < 0 ? null : PARS + fs.replace(A1, A1 + code()).replace(A3, 'if (w > lnCut) {' + far).replace(A4, fade + 'float gFw = min(1.0, gFarW * uGFarL[i] * (1.0 + 0.5 * lnFade));').replace(A2, 'lnDet = diffuseColor.rgb;\n' + A2 + CODE2); };

  function patch(mat) {
    if (!mat || mat._ln122) return; mat._ln122 = true; var prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      Object.assign(sh.uniforms, U);                                              // whether the code goes in or not: r128 hands one set of uniforms to every program of a material (weather119.js)
      if (!L.on) return; var s = L.shader(sh.fragmentShader); L.drawn = !!s; if (s) sh.fragmentShader = s;
    };
    // composed with the grade's key, as groundsplat.js and weather119.js do
    var had = mat._gradePrevKey !== undefined, base = had ? mat._gradePrevKey : mat.customProgramCacheKey, mine = function () { return (base ? base.call(this) : '') + (L.on ? '|lanes122' : ''); };
    if (had) { mat._gradePrevKey = mine; mat.customProgramCacheKey = function () { return mine.call(this) + '|g' + ((root.Grade && root.Grade._ver) || 0); }; } else mat.customProgramCacheKey = mine;
  }
  function picture(a, n, format) {
    var T = root.THREE, t = new T.DataTexture(a, n, n, format, T.UnsignedByteType); t.wrapS = t.wrapT = T.MirroredRepeatWrapping;       // the country past the edge is the field mirrored (`beyond` in the maps): so are its lanes
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }

  /** the lanes of the map that is being laid */
  L.lay = function (T, o) {
    L.off(); if (!root.document || !root.THREE || !T || !T.mesh || !o.lanes || !o.lanes.length) return false; var t0 = root.performance.now(), u = o.cell * METRES;
    var F = L.field(o.lanes.map(function (l) { return [l[0], l[1].map(function (v) { return v * u; })]; }), o.n * u, 2048, 512);
    U.uLnSd.value = picture(F.sd, 2048, root.THREE.RedFormat); U.uLnCl.value = picture(F.cl, 512, root.THREE.RGBAFormat); U.uLnBox.value = new root.THREE.Vector3(o.x0, o.z0, 1 / (o.n * o.cell)); U.uLnFar.value = new root.THREE.Vector3(L.FAR[0], L.FAR[1], L.CUT); L.on = true; L.T = T;
    var go = function () { if (!L.on || L.T !== T || !T.mesh || !T.mesh.material) return; patch(T.mesh.material); L.mat = T.mesh.material; L.mat.needsUpdate = true; };
    if (root.GroundSplat && root.GroundSplat.whenReady) root.GroundSplat.whenReady(go); else go(); L.ms = Math.round(root.performance.now() - t0); return true;
  };
  /** no lanes: at every map load, before the ground is laid */
  L.off = function () { if (!L.on) return; L.on = false; [U.uLnSd, U.uLnCl].forEach(function (q) { if (q.value) q.value.dispose(); q.value = null; }); if (L.mat) L.mat.needsUpdate = true; L.mat = L.T = null; };
  if (root.Bridges120 && root.Bridges120.clear) { var clear_ = root.Bridges120.clear; root.Bridges120.clear = function () { L.off(); return clear_.apply(this, arguments); }; }
})(typeof window !== 'undefined' ? window : globalThis);
