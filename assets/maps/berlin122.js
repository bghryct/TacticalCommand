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

  /** THE EMBANKMENTS OF THE SPREE along their real lines: the wall down into the water, its coping, the paved edge behind it.
   *  One mesh; drawing only. Each line runs with the water on its left (tools/citymap122/berlin/build.py). */
  function quays(S, C, off) {
    var Q = C.D.quays; if (!Q || !window.THREE || !S.mat || !S.lod122 || S.lod122.rw) return;
    var P = [], Nn = [], Cc = [], I = [], n = 0, low = C.D.water * HSCALE - 0.45, W = function (g) { return cellCenter(g + off) - TILE * 0.5; };
    function quad(a, b, c, d, nx, ny, nz, r, g, bl) { [a, b, c, d].forEach(function (v) { P.push(v[0], v[1], v[2]); Nn.push(nx, ny, nz); Cc.push(r, g, bl); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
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
    if (!n) return; var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
    for (var q = 0; q < I.length; q += 3) { var a = I[q] * 3, b = I[q + 1] * 3, c = I[q + 2] * 3, e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (cr[0] * Nn[a] + cr[1] * Nn[a + 1] + cr[2] * Nn[a + 2] < 0) { var s = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = s; } }
    g.setIndex(I); g.computeBoundingSphere(); var M = S.lod122.rw = new THREE.Mesh(g, S.mat); M.receiveShadow = true; M.matrixAutoUpdate = false; M.updateMatrix(); S.group.add(M);        // `lod122.rw`: taken down with the map
  }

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

  function lay(c) {
    var C = CM.open('berlin'); if (!C) { console.warn('Berlin: no data (assets/maps/berlin122.data.js, built by tools/citymap122/berlin)'); return; }
    C.main = C.main0 || (C.main0 = C.main);
    var was = { ground: CM.ground, line: CM.line, _roof: CM._roof }; CM.ground = function (c2, C2, off) { was.ground(c2, C2, off); repaint(c2, C2, off); };
    CM.line = function () { return 0; };                                           // every house is the survey's: no other fronts along the streets
    CM._roof = function (S, cells, on, f, style, gone, r) { return style === 'flat' ? was._roof(S, cells, on, f, style, gone, r) : roof(S, cells, on, f, gone); };
    try { CM.lay(c, 'berlin', { bombs: 60, dress: dress, trams: [[-640, 437, -13], [-420, 288, -44], [238, 330, 92], [120, 424, 15], [170, -72, 9]].map(function (t) { return [(t[0] - X0) / 6, (Y1 - t[1]) / 6, t[2]]; }) }); } finally { for (var k in was) CM[k] = was[k]; }
    c.T._dryEdge122 = window.game && window.game.mapDef;                              // nobody walks off the edge of the two diagonal decks (`Unit._dryStep122`)
    if (window.document) { C.main = straight(C); var mk = function () { quays(c.STR, C, CM.live.off); }; if (window.cosmeticScope) window.cosmeticScope(mk); else mk(); }
  }

  // ---- the battle -------------------------------------------------------------------------------------------------------------
  // Sources: en.wikipedia "Battle in Berlin", "Moltke Bridge"; Beevor, Berlin, ch. 26; warhistory.org "Final Assault on the
  // Reichstag"; berliner-kurier.de, day by day. See .claude/wip122/berlin/NOTES.md, with what they disagree on.
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Berlin 1945 — the Reichstag', era: 'The Eastern Front', seed: 30445, relief: 0, fold: 0, grid: N, city122: 'berlin', fixedSize: true, air122: 0.55, ready: false,
    wrecks122: ['t3485', 't3485', 'stug', 'panther', 'opelblitz', 'sdkfz222', 'panzer4'],
    credits: 'Every building\'s state from the survey "Gebäudeschäden 1945", plan from the air photographs of 1928 and "Berlin um 1940": Geoportal Berlin, Datenlizenz Deutschland – Zero – Version 2.0 · streets © OpenStreetMap contributors (ODbL)',
    brief: {
      op: 'BERLIN', date: '29 April 1945', hour: 15 * 60, clock: 60,
      place: 'Berlin · from the Moltke Bridge to the Reichstag',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'We are over the Spree. The bridge was mined and they fired the charges at dusk, but the middle held, and by midnight two divisions had a foothold in the corner houses on the far side. Across the street from them stands the Ministry of the Interior, which the men call Himmler’s House; they have been trying to break into it since seven this morning. Beyond it is an open square, and on the other side of the square the building the whole army has been told to take.',
      mission: 'Clear Himmler’s House and the legations, cross the square, and take the Reichstag. Get the guns and the assault guns over the bridge first: its walls are thicker than anything a rifle company carries.',
      intel: 'About a thousand men in and round the Reichstag: SS, sailors who were flown in, flak crews, boys and old men with Panzerfausts. Machine guns in the Kroll Opera look along the whole square. A cutting for a tunnel runs across the middle of it and has filled from the river. The big guns on the Zoo flak tower, two kilometres away, can reach anything that moves in daylight.',
      history: 'The Ministry fell at four in the morning on 30 April after a day and a night, room by room. Two rushes over the square that morning failed in the fire from the Opera; the third was stopped at the flooded cutting by the flak tower. At six in the evening, with ninety guns firing on the building, three regiments got up the steps. The fight on the stairs and in the cellars went on for two more days. (Every building stands here as the city’s survey of 1945 records it.)',
    },
    hist122: {
      type: 'urban', attacker: 1, clockMin: 90, date: '29 April 1945', key: 'Reichstag',
      zones: {
        // The bridgehead of the 29th is the block of corner houses at the bridge, standing in 1940 and destroyed by 1945: its courts are seen by none to
        // three of the defenders' windows, the bare building land east of it by nine and more. What it cannot hold waits across the river, the guns and
        // all the armour with it, and comes over the bridge as the second wave.
        // THE START GROUND MUST HOLD EVERY SECTION, ten units apart, with half as much again to spare, in rectangles of thirteen units and more:
        // MISSIONS drops a thinner one, and a zone with room for twelve left eight of seventeen where the map had put them, one with room for
        // twenty-four still one (test_round122_berlin.js counts the room).
        // The block is given ONCE: a side is shared out by the root of its rectangles' size, and given twice it was dealt more sections than it holds
        // (one of seventeen was left out on seeds 7, 11 and 23). No more than two samples of street in it, or tanks are put there.
        1: [r(-426, 354, -330, 438), r(-800, 420, -608, 600)],
        // the Ministry, the legations, the Opera and the Zelten, the square and the Reichstag, the government quarter, the Gate
        2: [r(-482, 142, -380, 312, true), r(-344, 246, -60, 300, true), r(-600, -90, -484, 140, true), r(-480, -90, 62, 140, true), r(62, -400, 330, 60, true), r(-480, -330, 90, -90)],
      },
      forces: {
        1: { id: 'sov_storm_45', name: '150th and 171st Rifle Divisions, 79th Rifle Corps', att: { sov_isus: 1, sov_heavy: 1, sov_t34s: 1, sov_sus: 1, sov_zis: 2, sov_smgs: 1, sov_82: 1, sov_snip: 1 } },
        2: { id: 'ger_vsturm_45', name: 'The garrison of the government quarter', att: { ger_zug: 2, ger_smgs: 2, ger_f20: 2, ger_88: 1, ger_schreck: 2, ger_pion: 1, ger_snip: 2, ger_stugs: 0.67 } },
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
      // the first wave in the courts of the corner houses; the second, the guns and the armour across the river
      d(-398, 384, 1, ['sovofficer', 'sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovdp28', 'sovsapper', 'sovsapper', 'sovsanin']);
      d(-404, 398, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim', 'sovsniper']);
      d(-392, 420, 1, ['sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sovsapper', 'sovsapper']);
      d(-388, 376, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovdp28', 'sovdp28']);
      d(-352, 420, 1, ['sovofficer', 'sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovdp28', 'sovsapper', 'sovsapper', 'sovsanin']);
      d(-692, 474, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim']);
      d(-634, 480, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim']);
      d(-372, 428, 1, ['sovppsh', 'sovppsh', 'sovppsh', 'sovppsh', 'sovrifle', 'sovrifle', 'sovdp28', 'maxim']); d(-384, 396, 1, ['sovppsh', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovrifle', 'sovdp28', 'sovsniper']);
      d(-656, 500, 1, ['zis3', 'zis3', 'sovmortar', 'sovmortar', 'sovsapper']);
      d(-634, 444, 1, ['isu152', 'isu152', 't3485']); d(-664, 462, 1, ['is2', 't3485', 't3485']); d(-632, 524, 1, ['su76', 'su76']);
      // Himmler's House; the legations; the Opera; the square; the Reichstag; the Gate and the Tiergarten
      d(-430, 190, 2, ['gerofficer', 'gersani', 'germp40', 'gerss', 'gerss', 'gerss', 'gerss', 'gerss', 'mg42', 'panzerfaust']); d(-464, 268, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'panzerfaust']);
      d(-330, 274, 2, ['germp40', 'gervolks', 'gervolks', 'mg42']);
      d(-540, 6, 2, ['germp40', 'gerss', 'gerss', 'mg42', 'mg42', 'schreck']); d(-410, 40, 2, ['flak38', 'gervolks']);
      d(-8, 0, 2, ['gerofficer', 'gersani', 'germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'mg42', 'panzerfaust', 'gersniper']); d(-142, 40, 2, ['flak88', 'gervolks']); d(-140, -36, 2, ['pak75', 'gervolks']);
      d(64, 10, 2, ['stug']); d(80, -190, 2, ['germp40', 'gerss', 'gerss', 'mg42']); d(-120, -276, 2, ['germortar', 'gervolks']);
    },
  });
})();
