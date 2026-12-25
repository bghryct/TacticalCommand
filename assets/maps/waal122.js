/* THE WAAL BELOW NIJMEGEN, 20 September 1944, three in the afternoon (round 122): the second map of the Nijmegen pair, 1,920 m a
 * side at 6 m a cell, to scale from the air photographs of 1943 and 1944 and the survey of 1940. The paratroopers go over in
 * canvas boats from the power station; the sand, the flood meadow and the dike lie before them, the old moated fort behind the
 * dike, and at the end of it the north foot of the railway bridge.
 *
 * Data: assets/maps/waal122.data.js (tools/citymap122/nijmegen/waal.py and build_waal.py). Houses, roofs and rooms come from the
 * first map (nijmegen122.js, `DutchTown122`). Notes and sources: .claude/wip122/nijmegen/NOTES.md. */
(function () {
  'use strict';
  var CM = window.CityMap122, DT = window.DutchTown122; if (!CM || !DT) return;
  var N = 320, X0 = -2400, Y1 = 2250, STREET = 1, PARK = 3, WATER = 4, RAIL = 5, YARD = 7, F = function (c) { return c / N; };
  var cx = function (x) { return Math.floor((x - X0) / 6); }, cz = function (y) { return Math.floor((Y1 - y) / 6); }, hsh = DT.hsh, clump = DT.clump, IRON = null, FORD = null;
  /** a rectangle of ground, given in metres of the plan, as fractions of the field */
  function r(x0, y0, x1, y1, prep) { var o = { x0: (x0 - X0) / 6 / N, z0: (Y1 - y1) / 6 / N, x1: (x1 - X0) / 6 / N, z1: (Y1 - y0) / 6 / N }; if (prep) o.prep = true; return o; }
  function open() { var C = CM.open('waal'); if (C && !C.iron) { C.iron = DT.unrle(C.D.iron); C.ford = DT.unrle(C.D.ford); C.stone = DT.unrle(C.D.stone); C.wet = new Uint8Array(N * N); } if (C) { IRON = C.iron; FORD = C.ford; } return C; }

  var METAL = { 'Weurtseweg': 1, 'Dijkstraat': 1, 'Waalbandijk': 1, 'De Biezen': 1, 'Rivierstraat': 1, 'Winselingseweg': 1, 'Station ramp': 1 }, BRICK = { 'Oosterhoutsedijk': 1, 'Quay road': 1, 'Coal road': 1, 'Havenweg': 1 };
  function ground(c, C, off) {
    CM.surface(); var T = c.T, G = c.G, K = C.kind, Y = TYPE, x, z, i, g, road = new Uint8Array(N * N);
    C.D.streets.forEach(function (s) { var t = METAL[s[0]] ? 1 : BRICK[s[0]] ? 2 : /straat|plein/.test(s[0]) ? 1 : 3, p = s[3]; for (var q = 2; q < p.length; q += 2) { var L = Math.max(1, Math.hypot(p[q] - p[q - 2], p[q + 1] - p[q - 1])); for (var k = 0; k <= L * 3; k++) { var a = Math.floor(p[q - 2] + (p[q] - p[q - 2]) * k / (L * 3)), b = Math.floor(p[q - 1] + (p[q + 1] - p[q - 1]) * k / (L * 3));
      for (var j = -1; j <= 1; j++) for (var m = -1; m <= 1; m++) { var u = a + m, v = b + j; if (u < 0 || v < 0 || u >= N || v >= N) continue; if ((!j && !m) || !road[v * N + u]) road[v * N + u] = t; } } } });
    for (z = 0; z < G; z++) for (x = 0; x < G; x++) {
      var ax = Math.max(0, Math.min(N - 1, x - off)), az = Math.max(0, Math.min(N - 1, z - off)), k; i = az * N + ax; g = z * G + x; k = K[i]; T.h[g] = C.h[i];
      if (ax !== x - off || az !== z - off) { T.type[g] = k === WATER ? Y.water : Y.pasture; continue; }
      T.type[g] = FORD[i] ? Y.ford : k === WATER ? Y.water : IRON[i] || k === RAIL ? (clump(x, z, 4, 2) < 0.8 ? Y.gravel : Y.ash) : k === STREET ? (road[i] === 1 ? Y.cobble : road[i] === 2 ? Y.gravel : Y.dirttrack) : k === PARK ? Y.grass : k === YARD ? Y.grass : Y.cobble;
    }
    C.areas.forEach(function (a) {
      if (!a.surf) return;
      for (var q = 0; q < N * N; q++) {
        if (!a.m[q] || (K[q] !== YARD && K[q] !== PARK)) continue;
        var ax = q % N, az = (q / N) | 0, gi = (az + off) * G + ax + off, v = clump(ax, az, 6, 5), w = hsh(ax, az, 6), s = a.surf;
        T.type[gi] = s === 'meadow' ? (v < 0.62 ? Y.pasture : v < 0.86 ? Y.grass : Y.wetmeadow) : s === 'rough' ? (v < 0.45 ? Y.roughgrass : v < 0.75 ? Y.grass : Y.drygrass) : s === 'orchard' ? (v < 0.6 ? Y.grass : v < 0.85 ? Y.pasture : Y.roughgrass)
          : s === 'beach' ? (v < 0.82 ? Y.sand : v < 0.93 ? Y.gravel : Y.drygrass) : s === 'sand' ? (v < 0.5 ? Y.sand : v < 0.8 ? Y.gravel : Y.ash) : s === 'market' ? DT.plot(ax, az, Y) : (v < 0.50 ? Y.gravel : v < 0.70 ? Y.cobble : v < 0.84 ? (w < 0.5 ? Y.ash : Y.muddytrack) : Y.roughgrass);
      }
    });
    for (i = 0; i < N * N; i++) if (C.stone[i]) T.type[(((i / N) | 0) + off) * G + i % N + off] = hsh(i % N, (i / N) | 0, 47) < 0.7 ? Y.cobble : Y.gravel;      // the groynes, pitched with stone
    T._levelLock = { y: C.D.water * HSCALE, of: window.game && window.game.mapDef };
    boats(off);
  }
  /** THE FORDS ARE THE BOATS' COURSES: men go over, vehicles do not. Every cell of them gets class 1 in the layer the bridges' decks use
   *  (`Bridges120.cap`: `Pathfinder.passable` refuses a vehicle of a higher class, men have none), so a tank sent north drives to the bank and
   *  holds there. The Guards' tanks stood on the south shore and fired across. `Bridges120.clear` takes it away with the map. */
  function boats(off) {
    var B = window.Bridges120, g = window.game, n = 0; if (!B || !B._ensure || !g || !g.pathfinder || !FORD) return;
    B._ensure(g); for (var i = 0; i < N * N; i++) if (FORD[i]) { B.cap[(((i / N) | 0) + off) * GRID + i % N + off] = 1; n++; }
    if (n) { B.any = true; B.minCls = 1; g.pathfinder.deck120 = B.cap; }
  }

  function dress(c, C, off) {
    var K = C.kind, S = c.STR, M = window.Structures, T = c.T, G = c.G, x, z, i, u;
    var put = function (a, b, t, over) { if (a < 1 || b < 1 || a > N - 2 || b > N - 2 || IRON[b * N + a] || K[b * N + a] === WATER) return; a += off; b += off; if (S && S.mask[b * G + a]) return; for (var e = 0; S && e < 4; e++) { var k = S.wallKind(a, b, 0, e); if (S.wallMat(a, b, 0, e) && (k === M.K_DOOR || k === M.K_ARCH)) return; } if (over && c.clear) c.clear(a, b); c.put(a, b, t); };
    var walk = function (p, step, f) { for (var q = 2, run = 0; q < p.length; q += 2) { var dx = p[q] - p[q - 2], dz = p[q + 1] - p[q - 1], L = Math.hypot(dx, dz) || 1; for (; run < L; run += step) f(p[q - 2] + dx * run / L, p[q - 1] + dz * run / L, dx / L, dz / L); run -= L; } };
    C.areas.forEach(function (a) { for (var q = 0; q < N * N; q++) if (a.m[q]) { var ax = q % N, az = (q / N) | 0, v = hsh(ax, az, 22);
      if (a.surf === 'orchard') { if (K[q] === YARD && ax % 3 === 0 && az % 2 === 0 && v < 0.93) put(ax, az, 'tree'); } else if (a.trees > 0 && K[q] === PARK) { if (v < a.trees) put(ax, az, v < a.trees * 0.5 ? 'tree' : 'oak'); else if (v > 0.94) put(ax, az, 'bush'); } } });
    // rows of trees where the survey draws them: both sides of the Weurtseweg and the station's ramp, one along the lanes behind the dike
    C.D.streets.forEach(function (s) { var two = s[0] === 'Weurtseweg' || s[0] === 'Station ramp', one = s[0] === 'Lane to the Griftdijk' || s[0] === 'Field lane' || s[0] === 'De Biezen'; if (!two && !one) return;
      walk(s[3], two ? 3 : 4, function (px, pz, dx, dz) { for (var sd = -1; sd <= (two ? 1 : -1); sd += 2) { var tx = Math.floor(px - dz * sd * (s[1] / 2 + 1)), tz = Math.floor(pz + dx * sd * (s[1] / 2 + 1)); if (tx < 1 || tz < 1 || tx > N - 2 || tz > N - 2) continue; if (K[tz * N + tx] === YARD && hsh(tx, tz, 23) < 0.8) put(tx, tz, 'oak'); } }); });
    for (z = 1; z < N - 1; z++) for (x = 1; x < N - 1; x++) { i = z * N + x; if (K[i] !== YARD) continue; u = hsh(x, z, 9); var t = T.type[(z + off) * G + x + off];
      if (t === TYPE.pasture && u < 0.0010) put(x, z, u < 0.0004 ? 'haystack' : 'bush'); else if (t === TYPE.wetmeadow && u < 0.010) put(x, z, 'bush'); else if (t === TYPE.roughgrass && u < 0.05) put(x, z, 'bush'); else if (t === TYPE.crops && u < 0.004) put(x, z, 'bush'); else if ((t === TYPE.ash || t === TYPE.muddytrack) && u < 0.06) put(x, z, u < 0.03 ? 'crate' : 'logstack'); }
    for (i = 0; i < N * N; i++) if (C.stone[i] && hsh(i % N, (i / N) | 0, 48) < 0.3) put(i % N, (i / N) | 0, 'rock');      // blocks the floods have shifted: a man can lie behind them
    fieldworks(put, C, c, off, walk);
  }
  /** WHO HAD DUG WHERE: rifle pits on the river side of the dike, machine guns at its bends, the light guns on the fort's rampart;
   *  the low banks across the meadow were nobody's work and everybody's cover. The boats lie on the station's quay. */
  function fieldworks(put, C, c, off, walk) {
    var dike = null; C.D.streets.forEach(function (s) { if (s[0] === 'Oosterhoutsedijk' && !dike) dike = s[3]; });
    if (dike) walk(dike, 7, function (px, pz, dx, dz) { if (pz < 60 || pz > 226) return; var a = Math.floor(px + dz * 1.6), b = Math.floor(pz - dx * 1.6), w = Math.floor(px - dz * 1.6), e = Math.floor(pz + dx * 1.6), west = a < w ? [a, b] : [w, e], v = hsh(west[0], west[1], 41); if (v < 0.62) put(west[0], west[1], v < 0.5 ? 'foxhole' : 'sandbags'); });
    [[-1156, 1826], [-1010, 1494], [-918, 1372], [-790, 1170], [-748, 1040]].forEach(function (q) { for (var k = -1; k <= 1; k++) put(cx(q[0] - 7), cz(q[1]) + k, 'sandbags', true); });
    // the fort: earth walls with two emplacements, and what is left of its wire
    [[-920, 1607], [-842, 1605], [-916, 1539], [-850, 1535]].forEach(function (q, k) { put(cx(q[0]), cz(q[1]), k < 2 ? 'emplacement' : 'sandbags', true); }); for (var i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2; if (hsh(i, 5, 43) < 0.7) put(cx(-884 + 126 * Math.cos(a)), cz(1573 + 122 * Math.sin(a)), 'wire'); }
    // wire along the foot of the dike where the meadow is widest
    [[-1168, 1760], [-1124, 1640], [-1070, 1530], [-1010, 1440], [-950, 1346]].forEach(function (q) { for (var k = -4; k <= 4; k++) if (hsh(q[0], k, 44) < 0.8) put(cx(q[0] - 8 + 2 * k), cz(q[1] - 6 * k), 'wire'); });
    // what lay on the southern bank that afternoon: stores behind the works, the wall of the yard, two carriers' worth of boxes
    [[-1716, 1132], [-1746, 1168], [-1772, 1200], [-1810, 1246], [-1834, 1282], [-1650, 1050], [-1618, 1004]].forEach(function (q, k) { put(cx(q[0] - 14), cz(q[1] - 10), k % 2 ? 'crate' : 'supplies', true); put(cx(q[0] - 22), cz(q[1] - 14), 'ammocrates'); });
    // the bunker the Dutch army had built by the railway in 1936
    put(cx(-566), cz(918), 'pillbox', true);
  }
  function lay(c) {
    var C = open(); if (!C) { console.warn('The Waal: no data (assets/maps/waal122.data.js, built by tools/citymap122/nijmegen/build_waal.py)'); return; }
    C.main = C.main0 || (C.main0 = C.main); DT.lend(c, 'waal', { ground: ground, dress: dress }); c.T._dryEdge122 = c.T._dryWay122 = window.game && window.game.mapDef;      // a course across the river runs athwart the grid and its edge is a stair: nobody steps out of the shallow water into the deep (`Unit._dryStep122`)
    if (window.document) C.main = new Uint8Array(N * N);                            // no kerbs on a dike
  }

  // ---- the battle: sources in NOTES.md (C. B. MacDonald, The Siegfried Line Campaign, 1963, ch. VIII, and the photographs) ----
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Nijmegen 1944 — the river', era: 'Market Garden', seed: 20945, relief: 0, fold: 0, grid: N, city122: 'waal', fixedSize: true, air122: 0.40, damp122: true, ready: false, serves122: ['market122:waal'], wrecks122: [],
    credits: '© OpenStreetMap contributors (ODbL) · laid on the air photographs of 16 August 1943 (Regionaal Archief Nijmegen, CC BY-SA 4.0) and 19 September 1944 (Nationaal Archief), the survey of 1940 (Kadaster) and the heights of the AHN',
    brief: {
      op: 'MARKET GARDEN', date: '20 September 1944', hour: 15 * 60, clock: 50, place: 'The Waal · a mile below the bridges', weather: 'overcast', player: 1, attacker: 1,
      situation: 'Nobody is getting over the road bridge from the south alone. So a battalion of the 504th is to cross the river in daylight, a mile downstream, in canvas boats that came up on lorries twenty minutes before they were needed. The Guards’ tanks stand on the dike by the power station to shoot them over. The river is three hundred yards wide here and it runs fast.',
      mission: 'Get off the sand. Cross the meadow, take the dike and the old fort behind it, then turn along the dike to the railway and seize the north end of the bridge.',
      intel: 'Railway guards, engineers and a scratch company of boys and old men hold the dike with machine guns, a quarter of a mile from the water. Light anti-aircraft guns stand on the ramparts of the fort and can sweep the whole meadow. The orchards behind, where their mortars stood, have been shelled since half past two.',
      history: 'About half the boats of the first wave came back for the second. The men who reached the sand rested a moment behind a low bank in the grass, then went for the dike with bayonets and grenades. The fort fell from behind, over its own causeway. Before dark the paratroopers held the north end of the railway bridge, and the first tanks were rolling over the other one. (Street plan © OpenStreetMap contributors.)',
    },
    hist122: {
      type: 'assault', attacker: 1, clockMin: 50, date: '20 September 1944',
      zones: {
        1: [r(-1896, 1170, -1806, 1242), r(-1872, 1110, -1740, 1152), r(-1800, 1044, -1710, 1104), r(-1764, 978, -1668, 1038), r(-1950, 1050, -1800, 1170)],      // on the bank, none of it in the water
        2: [r(-1200, 1540, -1040, 1900, true), r(-1060, 1320, -900, 1560, true), r(-964, 1523, -804, 1643, true), r(-930, 1060, -720, 1330, true), r(-800, 860, -540, 1070, true), r(-900, 1380, -660, 1560)],
      },
      forces: {
        1: { id: 'us_para_44', name: '3rd Battalion, 504th Parachute Infantry', att: { us_hmg: 2, us_81: 1, us_eng: 2, us_baz: 1, uk_sherman: 1, us_plt: 2 } },
        2: { id: 'ger_rifle_40', name: 'Railway guards and engineers', str: 0.55, att: { ger_smgs: 2, ger_f20: 2 } },
      },
    },
    terrain: lay,
    objectives: function (o) { var C = open(); if (!C) return; C.D.objectives.forEach(function (q) { o.flag(q[2] / N, q[3] / N, q[1], { tag: q[0], r: q[0] === 'D' ? 1.2 : 1.0 }); }); },
    win: { kind: 'seize', team: 1, flags: ['The fort', 'Railway bridge, north end'], before: 50 * 60,
      win: 'The fort is quiet and there are paratroopers under the girders on the north bank. From the far side of the river somebody fires a flare, and the tanks start up.',
      lose: 'What is left of the first wave is lying behind a bank of grass with the river at its back. It is getting dark. Nobody is going to bring the boats over again tonight.' },
    deploy: function (o) {
      var deploy = o.deploy, gx = o.gx, d = function (x, y, t, l) { deploy(gx(F(cx(x))), gx(F(cz(y))), t, l); };
      d(-1800, 1134, 1, ['usofficer', 'usmedic', 'ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal', 'bazooka']); d(-1748, 1150, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal']); d(-1812, 1222, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'bazooka']);
      d(-1728, 1074, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'us30cal']); d(-1734, 1126, 1, ['ussmg', 'uspara', 'uspara', 'uspara', 'uspara', 'uspara', 'bazooka', 'sniper']); d(-1840, 1204, 1, ['us60mm', 'us60mm', 'uspara', 'uspara']); d(-1862, 1150, 1, ['uksherman', 'uksherman', 'uksherman', 'uksherman']);
      d(-1128, 1768, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'mg42']); d(-1040, 1580, 2, ['gerofficer', 'gersani', 'gergren', 'gergren', 'gergren', 'mg42']); d(-990, 1486, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42']); d(-890, 1330, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'mg42']);
      d(-884, 1549, 2, ['flak38', 'flak38', 'gergren', 'gergren']); d(-770, 1150, 2, ['germp40', 'gerengineer', 'gerengineer', 'gerengineer', 'mg42']); d(-640, 910, 2, ['germp40', 'gerengineer', 'gerengineer', 'mg42', 'panzerfaust']); d(-790, 1470, 2, ['germp40', 'gergren', 'gergren', 'mg42']);
    },
  });
})();
