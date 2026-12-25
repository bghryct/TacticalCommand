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
    name: 'Cologne, March 1945', era: 'Germany 1945', seed: 3645, relief: 0, fold: 0, grid: N, city122: 'cologne', fixedSize: true, air122: 0.28, ready: false,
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
        1: [r(-1010, -200, -860, 120), r(-1010, 120, -720, 520)],
        2: [r(-556, -220, 700, 330, true), r(-640, -220, -556, -40, true), r(140, -80, 420, 170, true, 'flank'), r(-480, -720, -280, -560, true, 'flank'), r(180, 700, 340, 855, true, 'flank')],
      },
      forces: {
        // (whole companies: a platoon a side is lost in two kilometres of town)
        1: { id: 'us_armd_43', size: 'company', name: '36th Armored Infantry with tanks of the 32nd Armored', att: { us_tanks: 2, us_persh: 1, us_eng: 1, us_81: 1, us_snip: 1, us_fo: 1 } },
        2: { id: 'ger_vg_44', size: 'company', name: 'Volksgrenadiers and 9. Panzer remnants', str: 0.6, att: { ger_vspl: 2, ger_panth: 0.5, ger_schreck: 2, ger_pak40: 1, ger_smgs: 2, ger_snip: 1 } },
      },
    },
    terrain: function (c) {
      CM.lay(c, 'cologne', {
        bombs: 46,
        // burnt tram cars, pushed to one side as roadblocks (metres of the plan, degrees)
        // their places are ours, no source names one; each stands at a kerb and leaves a lane (four shut their street until 25 Dec: .claude/wip122/cityb/trams.js)
        trams: [[-908, -84, 80], [-572, 258, -22], [-315, 168, -18], [-29, 111, 9], [97, 123, 2], [209, 308, -100], [262, 744, 84], [-402, -45, 168], [-445, -582, -3], [304, -582, 3], [513, -489, -86], [-707, 339, -30], [-564, 525, -143], [-958, -338, -98]].map(function (t) { return [(t[0] + 1024) / 6, (1088 - t[1]) / 6, t[2]]; }),
        // the rubble that stopped F Company's two Shermans in the Komoedienstrasse, some 120 m short of the cathedral square
        dress: function (c2, C, off) {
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
      d(20, 196, 1, ['usofficer', 'usfo', 'usmedic', 'ussmg', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'us30cal', 'bazooka']);
      d(17, 192, 1, ['sherman76', 'sherman', 'sherman']);
      d(47, 122, 1, ['ussmg', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'us30cal', 'bazooka']);
      d(42, 126, 1, ['pershing', 'sherman', 'sherman76']);
      d(24, 150, 1, ['ussmg', 'usrifle', 'usrifle', 'usbar', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usengineer', 'usmedic']);
      d(11, 175, 1, ['usmortar', 'usmortar', 'us30cal', 'sherman']);
      d(40, 108, 1, ['ussmg', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'usrifle', 'bazooka', 'usengineer', 'usmedic']);
      d(36, 112, 1, ['stuart', 'sherman']);
      // the garrison: the Christophstrasse and the Friesenstrasse, the Zeughaus and the courts on the Appellhofplatz; the station and
      // the cathedral, the bridgehead; posts at the Neumarkt and the Eigelstein Gate
      d(86, 138, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'mg42', 'panzerfaust', 'panzerfaust']);
      d(87, 146, 2, ['gerofficer', 'gergren', 'gergren', 'gergren', 'gergren', 'mg42', 'pak75', 'gersani']);
      d(72, 204, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'gervolks', 'mg42', 'panzerfaust', 'panzerfaust']);
      d(108, 192, 2, ['germp40', 'gervolks', 'gervolks', 'gervolks', 'mg42', 'panzerfaust']);
      d(150, 188, 2, ['gergren', 'gergren', 'gergren', 'gersniper', 'germortar', 'flak38']);
      d(216, 178, 2, ['germp40', 'gergren', 'gergren', 'gergren', 'mg42']);
      d(240, 175, 2, ['panther']); d(206, 172, 2, ['panther']);      // a Halbzug: by the station bridge in the Trankgasse, and at the Marzellenstrasse crossing
      d(272, 186, 2, ['gerengineer', 'gerengineer']);
      d(118, 284, 2, ['germp40', 'gervolks', 'gervolks', 'mg42', 'panzerfaust']);
      d(212, 48, 2, ['germp40', 'gervolks', 'gervolks', 'mg42', 'panzerfaust']);
    },
    objectives: function (o) {
      var C = CM.open('cologne'); if (!C) return;
      C.D.objectives.forEach(function (q) { o.flag((q[2] + 0) / N, (q[3] + 0) / N, q[1], { tag: q[0] }); });
    },
  });
})();
