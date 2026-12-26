/* ===========================================================================
 * COLOGNE, 5-7 MARCH 1945 (round 122), to scale: 360 cells of 6 m, north up,
 * from the ring roads to the Deutz bank. The streets, blocks and the river are
 * data built by tools/citymap122 (cologne122.data.js); this file is the battle.
 * Sources and the research: .claude/wip122/cologne/NOTES.md.
 * ======================================================================== */
(function () {
  'use strict';
  var CM = window.CityMap122; if (!CM) return;
  var N = 360, F = function (c) { return c / N; };          // a cell of the plan as a fraction of the field
  /** metres of the plan (x east, y north from the cathedral quarter) -> a rectangle in fractions of the field */
  function r(x0, y0, x1, y1, prep, part) { var o = { x0: (x0 + 1024) / 6 / N, z0: (1088 - y1) / 6 / N, x1: (x1 + 1024) / 6 / N, z1: (1088 - y0) / 6 / N }; if (prep) o.prep = true; if (part) o.part = part; return o; }
  (window.CITY_MAPS122 = window.CITY_MAPS122 || []).push({
    name: 'Cologne, March 1945', era: 'Germany 1945', seed: 3645, relief: 0, fold: 0, grid: N, city122: 'cologne', fixedSize: true, air122: 0.28, ready: false, toe122: true,   // toe122: the setup opens with `hist122.forces` (whole squads), not with the men of `deploy`
    credits: '© OpenStreetMap contributors (ODbL) · checked against the 1951 photo map of Cologne (Landesarchiv NRW, CC BY-SA 4.0)',
    // Sources for the battle: MacDonald, The Last Offensive (US Army, ch. X); the 3rd Armored's route and the tanks' places
    // from the published reconstruction of the Signal Corps film (F Company, 32nd Armored: Venloer Strasse, Friesenplatz,
    // Friesenstrasse, Zeughausstrasse, Komoedienstrasse; E Company with the Pershing: Gereonstrasse, An den Dominikanern;
    // the Panther under the station bridge in the Trankgasse). See .claude/wip122/cologne/NOTES.md.
    brief: {
      op: 'LUMBERJACK', date: '6 March 1945', hour: 14 * 60, clock: 30,
      place: 'Cologne · from the ring roads to the Rhine',
      weather: 'overcast', player: 1, attacker: 1,
      situation: 'Third Armored broke through the northern suburbs yesterday and the 104th Division came in from the west. The ring roads are ours. In front of you lies the old town: nine houses in ten burnt out or down, the lanes choked with brick, a cleared track down the main streets, and the cathedral standing over all of it.',
      mission: 'Clear the inner city to the river. The tanks go by the Friesenstrasse and the Gereonstrasse, the infantry through the houses either side of them. Take the station and the cathedral square, and reach the Hohenzollern Bridge.',
      intel: 'What is left of 9. Panzer-Division holds the station quarter with a handful of tanks; a Panther was seen under the railway bridge by the cathedral. With them are Volksgrenadiers of the 363rd, police, flak men without guns and the Volkssturm, a few to a cellar. Expect a Panzerfaust at every corner and machine guns upstairs.',
      history: 'The bridge went into the river at midday. In the afternoon the rubble in the Komödienstrasse stopped two Shermans in sight of the cathedral, and a Panther by the station hit them. A Pershing of the 32nd Armored Regiment came up the next street and burnt it at a hundred metres while a Signal Corps camera ran. By noon on 7 March the west bank was clear. (Street plan © OpenStreetMap contributors, checked against the 1951 photo map of Cologne, Landesarchiv NRW.)',
    },
    // the deployment zones in fractions of the field (`r`: metres of the plan, west, south, east, north)
    hist122: {
      type: 'urban', attacker: 1, clockMin: 90, date: '6 March 1945',
      zones: {
        // The afternoon of 6 March: the Americans are on the ring roads and outside them, at the Friesenplatz and on the
        // Kaiser-Wilhelm-Ring by the Christophstrasse (the 3rd Armored's sector; the Rudolfplatz was the 104th Division's). The
        // garrison's front is one or two blocks inside, 160 to 220 m off, and it stands in depth from there; posts of its own hold the
        // station and the cathedral square, the Neumarkt and the Eigelstein Gate. All seven objectives are its own at the start.
        // AN OUTPOST (main, 25 Dec; before it the first shot fell after three minutes): the machine-gun group in the one house of 82 along the
        // Friesenstrasse with windows that look down it (`house`; the one it had before, a hundred metres farther out, has none on the street, and never fired first), sixteen
        // metres in front of the line and 186 m outside the American start area. That there were such posts, snipers and roadblocks in the ruins in front
        // of a thin line, is the source's; this house is ours. Who (`who`), where (the zone), which way it looks (`face`, radians). It holds the house (`stay`): it leaves
        // only when the enemy is in it or it burns.
        // NOBODY STARTS IN ITS SIGHT WITHOUT HAVING CHOSEN TO (main): the Friesenplatz and the mouth of the street, 36 m from north to south, are no part of
        // the start area, which lies on both sides of them; from no window of that house is a cell of it seen (tools/test_round122_cologne.js).
        1: [r(-1010, -70, -860, 120), r(-1010, -200, -860, -106), r(-1010, 120, -720, 520)],
        2: [r(-556, -220, 700, 330, true), r(-640, -220, -556, -40, true),
          Object.assign(r(-690, -116, -641, -67, true, 'outpost'), { who: 'MG-Gruppe', face: -1.571, stay: true, house: r(-674, -100, -656, -82) }), r(140, -80, 420, 170, true, 'flank'), r(-480, -720, -280, -560, true, 'flank'), r(180, 700, 340, 855, true, 'flank')],
      },
      // WHO FOUGHT HERE: 135 men and 8 tanks against 58, a PaK and a Panther (main, 25 Dec: two to three attackers for a defender of a held town; it was
      // 62 against 94, and the attack took nothing in eleven battles). The sources give the garrison as about two weak regiments in the whole
      // city and an American corps against them, and no strength for these streets: which number is sourced and which is ours is in
      // .claude/wip122/cityb/NOTES.md, COLOGNE'S FORCES. Two platoons, the company's headquarters, a squad of engineers, two 81 mm mortars, an
      // observer, seven Shermans and the Pershing; against them a weak assault platoon, a platoon of Volkssturm, one Panther, one PaK, two
      // Panzerschrecks, no mortar. The half-tracks and the 57 mm guns stay outside the ring.
      // Each is a whole company with what is not here left out (`off`, `lost`), NOT "so many platoons" (`n`): from a number of platoons the
      // setup screen cuts what is lent (`Toe122.shareAtt`), and the player would get six tanks where a test had eight.
      // The same two lines stand in assets/toe122.js (THERE); tools/test_round122_cologne.js holds the two together, and `deploy` below with them.
      forces: {
        1: { id: 'us_armd_43', n: 0, ride: false, off: { 3: 1, 4: 1 }, name: '36th Armored Infantry with tanks of the 32nd Armored', att: { us_tanks: 1.4, us_persh: 1, us_eng: 1, us_81: 1, us_fo: 1 } },
        2: { id: 'ger_vg_44', n: 0, str: 0.6, off: { 0: 1, 3: 1, 4: 1 }, lost: { '1:1': 1, '1:2': 1, '5:1': 1, '5:2': 1 }, name: 'Volksgrenadiers and 9. Panzer remnants', att: { ger_vspl: 1, ger_panth: 0.25, ger_schreck: 2, ger_pak40: 1 } },
      },
    },
    terrain: function (c) {
      CM.lay(c, 'cologne', {
        bombs: 46, edge: { bank: true, rails: true },      // (past the east rim: the far bank of the Rhine, not the sheet mirrored: `CM.midRiver`; past the west rim the goods yard's tracks go on: `CM.railsPast`)
        // burnt tram cars, pushed to one side as roadblocks (metres of the plan, degrees)
        // Roadblocks there were; no source says where, so these places are ours. Each stands at a kerb and leaves a lane (.claude/wip122/cityb/trams.js).
        // None on the ring roads, American since the morning, nor on the two streets the tanks came by (Friesenstrasse to Komoedienstrasse,
        // Christophstrasse to An den Dominikanern): there were eight, and every tank's way out ran through one, with its track at stake.
        trams: [[209, 308, -100], [262, 744, 84], [-445, -582, -3], [304, -582, 3], [513, -489, -86], [-564, 525, -143]].map(function (t) { return [(t[0] + 1024) / 6, (1088 - t[1]) / 6, t[2]]; }),
        // the rubble that stopped F Company's two Shermans in the Komoedienstrasse, some 120 m short of the cathedral square
        dress: function (c2, C, off) {
          // a cleared track down the tanks' two streets: the four piles that chance had laid on them (cells of the plan) are gone
          [[111, 192], [101, 145], [78, 138], [59, 131]].forEach(function (q) { c2.clear(q[0] + off, q[1] + off); });
          for (var x = 112; x <= 126; x += 6) for (var y = -14; y <= 22; y += 6) { var gx = Math.floor((x + 1024) / 6), gz = Math.floor((1088 - y) / 6); if (C.kind[gz * C.N + gx] !== 1) continue; c2.T.type[(gz + off) * c2.G + gx + off] = TYPE.cityrubble; c2.T.h[(gz + off) * c2.G + gx + off] += x === 118 ? 0.34 : 0.16; if (x === 118) c2.put(gx + off, gz + off, 'rubble'); }
        },
      });
    },
    deploy: function (o) {
      var deploy = o.deploy, gx = o.gx, at = function (x, z) { return [gx(F(x)), gx(F(z))]; };
      var d = function (x, z, t, l) { var p = at(x, z); deploy(p[0], p[1], t, l); };
      // F Company, 32nd Armored and the 36th Armored Infantry at the Friesenplatz; E Company with the Pershing at the
      // Christophstrasse; the reserve and the mortars behind them.
      // (These lines also tell a mission where each side's front is: assets/missions122.js `frame` weighs them by men and takes the
      // most forward one past the middle of the two sides. So the garrison's weight stands on the first streets inside the ring.)
      // (The same men as `hist122.forces`, squad for squad. The loader pads the riflemen of a list to whole sections, 12 American, 9 German:
      // `Game._atEstablishment`. Posts of five and six became nine each, 57 Germans 94. So every list here has as many riflemen as stay as
      // they are: a multiple of the section and less than half of one more, or a single one. fallback: .claude/wip122/cityb/forces/fallback.js)
      var men = function (t, n) { for (var o = []; n-- > 0;) o.push(t); return o; }, sq1 = ['usofficer', 'sniper', 'bazooka'].concat(men('usrifle', 8)), lmg = ['us30cal', 'us30cal'].concat(men('usrifle', 9)),
        two = ['bazooka', 'bazooka', 'us60mm'].concat(men('usrifle', 26));                      // two rifle squads and the mortar squad
      d(20, 185, 1, sq1.concat(lmg));                                                           // 1st Platoon, on both sides of the Friesenplatz, not on it: the outpost looks down the street
      d(22, 208, 1, two);
      d(17, 187, 1, men('sherman', 4));                                                         // F Company, 32nd Armored
      d(47, 122, 1, sq1.concat(lmg, men('usengineer', 4), men('usrifle', 8)));                  // 2nd Platoon with the engineers, by the Christophstrasse
      d(40, 108, 1, two);
      d(42, 126, 1, ['pershing'].concat(men('sherman', 3)));                                    // E Company and the Pershing
      d(11, 175, 1, ['usofficer', 'usmedic', 'usfo', 'ussmg', 'ussmg', 'usmortar', 'usmortar'].concat(men('usrifle', 14)));      // headquarters, the observer, the 81 mm mortars
      // the garrison: the Volksgrenadiers on the Christophstrasse and the Friesenstrasse, the Volkssturm at the Zeughaus and the courts, at the
      // station and the cathedral, a post at the Eigelstein Gate, and the outpost on the Friesenstrasse (it was the Neumarkt's)
      d(86, 138, 2, ['germp40', 'gersani', 'schreck', 'pak75', 'gervolks'].concat(men('gerstg44', 7)));                          // the platoon's headquarters, a group, a Panzerschreck, the PaK
      d(72, 204, 2, ['mg42', 'mg42', 'schreck', 'panzerfaust', 'gersniper'].concat(men('gerstg44', 6), men('gervolks', 5)));     // the other group and the machine guns
      d(108, 192, 2, ['germp40', 'germp40', 'gersani', 'mg34', 'panzerfaust', 'panzerfaust'].concat(men('gervolks', 7)));
      d(216, 178, 2, men('gervolks', 10));
      d(240, 175, 2, ['panther']);                                                              // by the station bridge in the Trankgasse
      d(59, 196, 2, ['germp40', 'mg34', 'panzerfaust', 'panzerfaust']);                         // the outpost, in its house (`hist122.zones`)
      d(212, 48, 2, ['germp40', 'mg34', 'panzerfaust', 'panzerfaust']);
    },
    objectives: function (o) {
      var C = CM.open('cologne'); if (!C) return;
      C.D.objectives.forEach(function (q) { o.flag((q[2] + 0) / N, (q[3] + 0) / N, q[1], { tag: q[0] }); });
    },
  });
})();
