/* =============================================================================
 * MISSIONS (round 122) — battles with orders.
 * =============================================================================
 *
 * The owner: "there should be different types of engagements like meeting where both are attacking, defense, attack,
 * recon, fighting retreat, etc." This file holds what each engagement IS: the two roles, the ground each side may
 * deploy on, what it is sent to do, how long it has, how it wins, what it has been told of the enemy — and how the
 * computer's commander fights each role.
 *
 *   game.missions122            the switch (default OFF until main flips it): the setup screen shows the mission row.
 *   game.mission122 === null    no mission: today's battle, byte for byte. Probes, tests, the campaign and the Forge
 *                               never set one; only the player's own path (the setup screen) does.
 *
 * THE MANUALS the engagements are written from (named beside each type below):
 *   US      FM 100-5 Operations (June 1944); FM 7-10 Rifle Company (March 1944); FM 7-20 Infantry Battalion (October
 *           1944); FM 31-50 Attack on a Fortified Position and Combat in Towns (January 1944); FM 21-75 Scouting,
 *           Patrolling and Sniping (February 1944); FM 17-33 Tank Battalion (December 1944); FM 2-20 Cavalry
 *           Reconnaissance Troop, Mechanized (February 1944)
 *   German  HDv 300/1 Truppenfuehrung (1933); HDv 130/2a Die Schuetzenkompanie (1941)
 *   Soviet  the infantry regulations of November 1942 (BUP-42) and the draft field regulations of 1943 (PU-43)
 *   British Infantry Training Part VIII, Fieldcraft, Battle Drill, Section and Platoon Tactics (1944); Military
 *           Training Pamphlet 23, Operations; MTP 55, Fighting in Built-up Areas (1943)
 *
 * SCALE: 1 world unit = 4 m. A man walks about 0.35 u/s.
 *
 * THE SHAPE OF game.mission122 is in .claude/wip122/DESIGN.md. Beyond the contract it carries:
 *   type, attacker, roles, zones, objectives, exits, clock, rules, intel, hist, plus
 *   axis {ox, oz, fx, fz, lx, lz}   the frame of the battle: origin, unit vector attacker -> defender, unit vector to
 *                                   the attacker's right
 *   front {a, d, gap}               each side's forward line along the axis, and the ground between
 *   route                           the road the column takes (ambush), a list of {x, z}
 *   intelMarks {1: [], 2: []}       what side T has been told of the enemy: [{x, z, kind, conf}]
 *   st                              the running state (`tick`), made at the first step of the battle
 * ========================================================================== */
(function () {
  'use strict';

  var A = null;              // what the main file hands over (`use` / `install`)
  var installed = false;
  var U_M = 4;               // metres in a world unit
  var WALK = 0.35;           // u/s, a man's march

  // ---------------------------------------------------------------------------
  // THE ENGAGEMENTS
  // ---------------------------------------------------------------------------
  // `att` / `def`: the role of the side called "attacker" (the one with the move) and of the other. `sym`: nobody is
  // the attacker (attacker 0, both 'meet'). `base`: minutes of fighting; the march to contact is added (`clockFor`).
  // `who`: how the setup screen words the two choices of side: [you are the attacker, you are the other].
  var TYPES = [
    { id: 'meeting', name: 'Meeting engagement', short: 'Meeting', att: 'meet', def: 'meet', sym: true, base: 35,
      who: ['Both sides attack'], src: 'FM 100-5; HDv 300/1, Begegnungsgefecht',
      desc: 'Both sides are on the march and neither is dug in. The advance guards race for the ground that matters; the first there makes the other attack.' },
    { id: 'assault', name: 'Deliberate attack', short: 'Attack', att: 'attack', def: 'defend', base: 45,
      who: ['You attack', 'You defend'], src: 'FM 7-20; FM 31-50; HDv 300/1, Angriff and Verteidigung',
      desc: 'A planned attack on a prepared defence: outposts forward, a main line in depth, guns sited for flanking fire, a reserve held back to counter-attack.' },
    { id: 'hasty', name: 'Hasty attack', short: 'Hasty attack', att: 'attack', def: 'defend', base: 28,
      who: ['You attack', 'You defend'], src: 'FM 100-5; HDv 300/1',
      desc: 'Off the line of march at an enemy who has only just stopped. Nobody has dug in; time is on his side, not the attacker’s.' },
    { id: 'recon', name: 'Reconnaissance', short: 'Recon', att: 'recon', def: 'screen', base: 25,
      who: ['You reconnoitre', 'You screen'], src: 'FM 2-20; FM 21-75; HDv 300/1, Aufklaerung',
      desc: 'Find where he is and in what strength, and bring it back. The screen’s job is to see that nobody looks for nothing.' },
    { id: 'delay', name: 'Fighting retreat', short: 'Retreat', att: 'pursue', def: 'delay', base: 12,
      who: ['You pursue', 'You withdraw fighting'], src: 'FM 100-5, delaying action in successive positions; HDv 300/1, Hinhaltender Widerstand',
      desc: 'Trade ground for time through positions one behind the other, and bring the force away whole. The pursuer goes round what holds him up. Getting away is the harder task.' },
    { id: 'counter', name: 'Counter-attack', short: 'Counter-attack', att: 'attack', def: 'defend', base: 24,
      who: ['You counter-attack', 'You hold what you took'], src: 'HDv 300/1, Gegenangriff; FM 7-20',
      desc: 'The position was lost within the hour. Take it back before the men on it have dug in and their guns are up.' },
    { id: 'breakthrough', name: 'Breakthrough', short: 'Breakthrough', att: 'attack', def: 'defend', base: 42,
      who: ['You break through', 'You hold the front'], src: 'FM 100-5; FM 17-33; PU-43',
      desc: 'Everything on a narrow front: the infantry makes the hole, the armour goes through it and off the far edge of the field.' },
    { id: 'ambush', name: 'Ambush', short: 'Ambush', att: 'column', def: 'ambush', base: 16,
      who: ['You march the column', 'You lay the ambush'], src: 'FM 21-75; BUP-42',
      desc: 'A column on a road, and men hidden along it. Fire is held until the head is in the far end of the killing ground, then everything fires at once. Getting away afterwards is the harder task.' },
    { id: 'relief', name: 'Relief', short: 'Relief', att: 'relieve', def: 'encircle', base: 45,
      who: ['You relieve the pocket', 'You keep the ring shut'], src: 'FM 100-5; HDv 300/1',
      desc: 'Part of the force is cut off beyond the enemy’s line. Open the road to it before it is finished.' },
    { id: 'breakout', name: 'Breakout', short: 'Breakout', att: 'breakout', def: 'encircle', base: 35,
      who: ['You break out', 'You hold the ring'], src: 'FM 100-5; HDv 300/1',
      desc: 'Surrounded, and nobody is coming. Break the ring at one place and get the force off the field.' },
    { id: 'crossing', name: 'River crossing', short: 'Crossing', att: 'attack', def: 'defend', base: 45,
      who: ['You cross', 'You hold the far bank'], src: 'FM 100-5, attack of a river line; HDv 300/1, Kampf um Fluesse',
      desc: 'Get over the water and hold enough of the far bank that the bridge can stand. The defence is fire on the river and a reserve for whoever gets across.' },
    { id: 'urban', name: 'House clearing', short: 'House clearing', att: 'attack', def: 'defend', base: 50,
      who: ['You clear the town', 'You hold the town'], src: 'FM 31-50; MTP 55; BUP-42',
      desc: 'Block by block and room by room: fire on the windows, smoke in the street, a grenade, then in. The defence is houses that cover each other.' },
    { id: 'laststand', name: 'Last stand', short: 'Last stand', att: 'attack', def: 'garrison', base: 35,
      who: ['You finish the pocket', 'You hold until relieved'], src: 'HDv 300/1; FM 7-20, all-round defence',
      desc: 'Surrounded, with relief on the way. The garrison holds a small ring and its middle until the clock runs out; the other side has until then.' },
    { id: 'raid', name: 'Raid', short: 'Raid', att: 'raid', def: 'guard', base: 20,
      who: ['You raid', 'You guard'], src: 'FM 21-75, raids; Infantry Training Part VIII',
      desc: 'In quietly, destroy the one thing worth coming for, and out the way you came. Nobody is there to hold ground.' },
    { id: 'armour', name: 'Armoured clash', short: 'Armour', att: 'attack', def: 'defend', sym0: true, base: 28,
      who: ['You attack', 'You wait hull-down', 'Both sides attack'], src: 'FM 17-33; HDv 300/1; PU-43',
      desc: 'Tanks against tanks: hull-down, one troop shooting while the next moves, flanks and not fronts, and never one tank alone.' },
  ];
  var BY_ID = {};
  TYPES.forEach(function (t) { t.roles = { attacker: t.att, defender: t.def }; BY_ID[t.id] = t; });

  // the roles whose side holds ground: `Game._defendingSide` while a mission is set
  var HOLDS = { defend: 1, delay: 1, garrison: 1, guard: 1, ambush: 1 };
  // …and what each role is called, for a side's heading
  var ROLE_NAME = {
    attack: 'attacks', defend: 'defends', meet: 'advances', recon: 'reconnoitres', screen: 'screens', delay: 'withdraws fighting',
    pursue: 'pursues', ambush: 'lies in ambush', column: 'marches the column', relieve: 'relieves', garrison: 'holds the pocket',
    encircle: 'holds the ring', breakout: 'breaks out', raid: 'raids', guard: 'guards',
  };
  var CARDINAL = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];

  // ---------------------------------------------------------------------------
  // WHAT HAPPENED ON EACH MAP — the default engagement and who had the move. `hist122` on a map wins over this; a map
  // in neither is read off its briefing (`ownOf`). It is offered, marked, and never chosen for the player.
  // ---------------------------------------------------------------------------
  var HIST = {
    'Open Steppe': ['meeting', 0], 'River Line': ['crossing', 1], 'Ruined Town': ['urban', 1], 'Bocage': ['hasty', 1],
    'Hilltop Redoubt': ['assault', 1], 'Kursk Steppe': ['armour', 0], 'Normandy Ridge': ['assault', 1], 'Winter Crossroads': ['meeting', 0],
    'Stalingrad Factory': ['urban', 2], 'Ardennes Forest': ['breakthrough', 2], 'El Alamein': ['assault', 1], 'Carentan Causeway': ['crossing', 1],
    'Seelow Heights': ['assault', 1], 'Village': ['meeting', 0],
    'Vierville Draw': ['assault', 1], 'Pointe du Hoc': ['raid', 1], 'Purple Heart Lane': ['crossing', 1], 'Bloody Gulch': ['counter', 2],
    'Villers-Bocage': ['ambush', 1], 'Hedgerow Hell': ['assault', 1], 'Hill 192': ['assault', 1], 'Martinville Ridge': ['assault', 1],
    'Cobra Breach': ['breakthrough', 1], 'Hill 314, Mortain': ['laststand', 2], 'Hill 112': ['assault', 1], 'Bourguébus Ridge': ['breakthrough', 1],
    'Colombelles Steelworks': ['urban', 1], 'Saint-Lô: the Ruins': ['urban', 1], 'Carpiquet Airfield': ['assault', 1], 'Chambois Corridor': ['breakout', 2],
    'Merville Battery': ['raid', 1], 'Pegasus Bridge': ['crossing', 1], 'Cobra: the Breakout': ['breakthrough', 1], 'Ponyri Station': ['assault', 2],
    'Gembloux Gap': ['assault', 2], 'Stonne': ['counter', 1], 'Bir Hakeim': ['laststand', 2], 'Takrouna': ['assault', 1],
    'Betio — Red Beach 2': ['assault', 1], 'Edson’s Ridge': ['assault', 2], 'Khalkhin Gol': ['breakthrough', 1], 'Rzhev — the Winter Road': ['assault', 1],
    'Vierzon Crossroads': ['meeting', 0], 'The Sangro Ford': ['crossing', 1], 'Arnhem Bridge': ['laststand', 2], 'Hell’s Highway': ['ambush', 1],
    'Ortona': ['urban', 1], 'Monte Cassino': ['assault', 1], 'Kasserine Pass': ['breakthrough', 2], 'Peleliu — Bloody Nose Ridge': ['assault', 1],
    'Prokhorovka': ['armour', 1], 'Noville': ['delay', 2], 'Hill 262 — the Mace': ['laststand', 2], 'Remagen — the Ludendorff Bridge': ['crossing', 1],
    'Valkenswaard Road': ['breakthrough', 1], 'Son Bridge': ['hasty', 1], 'Best': ['hasty', 2], 'Groesbeek Heights': ['hasty', 2],
    'The Waal Crossing': ['crossing', 1], 'Nijmegen Road Bridge': ['assault', 1], 'Elst — the Island': ['relief', 1], 'Oosterbeek Perimeter': ['laststand', 2],
    'Driel and the Ferry': ['crossing', 1], 'Brest Fortress': ['urban', 2], 'The Smolensk Road': ['breakthrough', 2], 'Yelnya Salient': ['assault', 1],
    'Volokolamsk Highway': ['assault', 2], 'Pavlov’s House': ['laststand', 2], 'The Grain Elevator': ['urban', 2], 'Kotelnikovo': ['relief', 2],
    'Oboyan Road': ['breakthrough', 2], 'The Minsk Highway': ['crossing', 1], 'The Vistula Bridgehead': ['breakthrough', 1], 'Narva — the Blue Hills': ['assault', 1],
    'Berlin — the Zoo Flak Tower': ['urban', 1], 'Sidi Rezegh': ['relief', 1], 'Alam Halfa Ridge': ['armour', 2], 'Tobruk — the Perimeter': ['assault', 2],
    'Longstop Hill': ['assault', 1], 'Salerno — the Beach': ['counter', 2], 'San Pietro': ['assault', 1], 'The Rapido': ['crossing', 1],
    'Anzio — the Wadis': ['assault', 2], 'The Abbey Hill': ['assault', 1], 'The Gothic Line — Gemmano': ['assault', 1], 'The Argenta Gap': ['breakthrough', 1],
    'Takrouna — the Climb': ['assault', 1], 'Hannut': ['delay', 2], 'Sedan — the Bulson Ridge': ['counter', 1], 'Arras': ['counter', 1],
    'Montcornet': ['counter', 1], 'The Dunkirk Perimeter': ['laststand', 2], 'The Somme — Hedgehogs': ['laststand', 2], 'Saumur — the Cadets': ['crossing', 2],
    'The Maginot Casemate': ['assault', 2], 'Abbeville Bridgehead': ['assault', 1],
  };
  function plainName(n) { return String(n || '').replace(/[’']/g, '’'); }

  /** The engagement a map is fought as when nobody says otherwise: its own `hist122`, the table above, or its
   *  briefing (who attacks, what the map calls winning, the words of the orders). No briefing: a meeting. */
  function ownOf(md) {
    if (!md) return { type: 'meeting', attacker: 0 };
    var h = md.hist122;
    if (h && BY_ID[h.type]) return { type: h.type, attacker: BY_ID[h.type].sym ? 0 : h.attacker == null ? 1 : h.attacker };
    var k = HIST[plainName(md.name)];
    if (k) return { type: k[0], attacker: k[1] };
    var b = md.brief || {}, a = b.attacker;
    if (a !== 1 && a !== 2) return { type: 'meeting', attacker: 0 };
    var win = [].concat(md.win || []), txt = ((b.mission || '') + ' ' + (b.situation || '')).toLowerCase();
    var has = function (kind, team) { return win.some(function (c) { return c.kind === kind && (team == null || (c.team || 1) === team); }); };
    var type = 'assault';
    if (has('breakthrough', a)) type = 'breakthrough';
    else if (has('destroy', a)) type = 'raid';
    else if (/delay|trade ground|fall back|withdraw/.test(txt)) type = 'delay';
    else if (/surrounded|until relieved|encircled|pocket/.test(txt)) type = 'laststand';
    else if (/cross the (river|canal)|far bank|bridgehead/.test(txt)) type = 'crossing';
    else if (/street|house to house|house by house|block by block/.test(txt)) type = 'urban';
    else if (/counter-?attack|retake/.test(txt)) type = 'counter';
    return { type: type, attacker: a };
  }
  /** Is this choice the map's own? */
  function isHist(md, type, attacker) {
    var d = ownOf(md);
    var named = !!(md && (md.hist122 || HIST[plainName(md.name)] || (md.brief && md.brief.attacker)));
    return named && d.type === type && d.attacker === attacker;
  }

  // ---------------------------------------------------------------------------
  // THE GROUND — start lines, the axis, and the zones
  // ---------------------------------------------------------------------------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  function half() { return A.grid() * (A.TILE || 1.5) / 2; }
  function cc(g) { return A.cellCenter(g); }
  function wc(w) { return A.worldToCell(w); }

  /** Where each side starts, in world units: the map's own `deploy()` run with a recording stub (as the battle setup
   *  reads it), else the men on the field. */
  function startLines(game, T) {
    var md = game.mapDef, G = A.grid(), z = {};
    try { if (window.BattleSetup && window.BattleSetup.harvestZones) z = window.BattleSetup.harvestZones(md, G) || {}; } catch (e) { z = {}; }
    var src = (z[T] || []).map(function (p) { return { x: cc(clamp(Math.round(p.cx), 0, G - 1)), z: cc(clamp(Math.round(p.cz), 0, G - 1)), w: p.w || 1 }; });
    if (src.length) return src;
    var us = (game.units || []).filter(function (u) { return u.alive && u.team === T && u.pos; });
    if (us.length) {
      us = us.slice().sort(function (a, b) { return a.pos.x - b.pos.x; });
      var k = Math.min(3, Math.max(1, Math.round(us.length / 8))), out = [];
      for (var i = 0; i < k; i++) {
        var part = us.slice(Math.floor(i * us.length / k), Math.floor((i + 1) * us.length / k)), x = 0, zz = 0;
        if (!part.length) continue;
        part.forEach(function (u) { x += u.pos.x; zz += u.pos.z; });
        out.push({ x: x / part.length, z: zz / part.length, w: part.length });
      }
      return out;
    }
    var H = half();
    return [-0.35, 0, 0.35].map(function (f) { return { x: f * H, z: (T === 1 ? 0.7 : -0.7) * H, w: 1 }; });
  }
  function centre(ls) {
    var x = 0, z = 0, w = 0;
    ls.forEach(function (p) { x += p.x * p.w; z += p.z * p.w; w += p.w; });
    return { x: x / w, z: z / w };
  }
  /** Are the outer side's lines on both sides of the inner one? The widest gap between the bearings from the middle to
   *  them is under 200 degrees when they are all round it. */
  function surrounds(outer, inner) {
    var c = centre(inner), b = [];
    outer.forEach(function (p) { if (hyp(p.x - c.x, p.z - c.z) > 12) b.push(Math.atan2(p.z - c.z, p.x - c.x)); });
    if (b.length < 2) return false;
    b.sort(function (p, q) { return p - q; });
    var gap = 0;
    for (var i = 0; i < b.length; i++) { var d = (i + 1 < b.length ? b[i + 1] : b[0] + Math.PI * 2) - b[i]; if (d > gap) gap = d; }
    return gap < 200 / 57.2958;
  }
  /** The frame of the battle: its origin (the attacker's lines), the way he goes, and where each side's front is. The
   *  axis is taken square to the map when it is within 16 degrees of it, so that the zones are plain rectangles. */
  function frame(game, AT, DT) {
    var la = startLines(game, AT), ld = startLines(game, DT), ca = centre(la), cd = centre(ld), H = half();
    var ring = surrounds(la, ld) ? DT : surrounds(ld, la) ? AT : 0;     // whoever is surrounded
    var fx = cd.x - ca.x, fz = cd.z - ca.z, L = hyp(fx, fz);
    if (L < 20) {                                  // the two are mixed: along the longer way between the outermost lines
      var best = null, bd = -1;
      la.forEach(function (p) { ld.forEach(function (q) { var d = hyp(p.x - q.x, p.z - q.z); if (d > bd) { bd = d; best = [p, q]; } }); });
      if (best && bd > 1) { fx = best[1].x - best[0].x; fz = best[1].z - best[0].z; L = bd; } else { fx = 0; fz = AT === 1 ? -1 : 1; L = 1; }
    }
    fx /= L; fz /= L;
    if (Math.abs(fx) > Math.cos(16 / 57.2958)) { fx = Math.sign(fx); fz = 0; }
    else if (Math.abs(fz) > Math.cos(16 / 57.2958)) { fz = Math.sign(fz); fx = 0; }
    var F = { ox: ca.x, oz: ca.z, fx: fx, fz: fz, lx: -fz, lz: fx };
    var s = function (p) { return (p.x - F.ox) * fx + (p.z - F.oz) * fz; }, t = function (p) { return (p.x - F.ox) * F.lx + (p.z - F.oz) * F.lz; };
    var span = function (ls, f) { var a = Infinity, b = -Infinity; ls.forEach(function (p) { var v = f(p); if (v < a) a = v; if (v > b) b = v; }); return [a, b]; };
    var as = span(la, s), ds = span(ld, s), at = span(la, t), dt = span(ld, t);
    // each side's FRONT is its most forward line — but lines past the middle of the two are not its front (a gun line
    // out on a flank, a second landing beach, the far side of a ring)
    var ms = s(cd) / 2;
    var fa = -Infinity, fd = Infinity;
    la.forEach(function (p) { var v = s(p); if (v < ms - 8 && v > fa) fa = v; });
    ld.forEach(function (p) { var v = s(p); if (v > ms + 8 && v < fd) fd = v; });
    if (!isFinite(fa)) fa = Math.min(0, ms - 20);
    if (!isFinite(fd)) fd = Math.max(s(cd), ms + 20);
    // where the map ends along the axis, behind each side
    var e0 = Infinity, e1 = -Infinity;
    [[-H, -H], [H, -H], [-H, H], [H, H]].forEach(function (c) { var v = s({ x: c[0], z: c[1] }); if (v < e0) e0 = v; if (v > e1) e1 = v; });
    return { F: F, la: la, ld: ld, ca: ca, cd: cd, ring: ring, fa: fa, fd: fd, gap: Math.max(30, fd - fa), as: as, ds: ds, at: at, dt: dt, e0: e0, e1: e1,
      s: s, t: t, at0: function (sv, tv) { return { x: F.ox + fx * sv + F.lx * tv, z: F.oz + fz * sv + F.lz * tv }; } };
  }

  /** A band of the battle's frame — from `s0` to `s1` along the axis, `t0` to `t1` across it — as world rectangles.
   *  Square to the map it is one; on a slant it is a stair of strips. */
  function bandRects(fr, b) {
    var F = fr.F, lim = half() - 4, out = [], t0 = b.t0 == null ? -1e6 : b.t0, t1 = b.t1 == null ? 1e6 : b.t1;
    if (b.s1 - b.s0 < 4 || t1 - t0 < 4) return out;
    var byX = Math.abs(F.fz) >= Math.abs(F.fx), square = F.fx === 0 || F.fz === 0, N = square ? 1 : 18;
    var push = function (r) {
      if (r.x1 - r.x0 < 4 || r.z1 - r.z0 < 4) return;
      r.part = b.part; if (b.prep) r.prep = true;
      out.push(r);
    };
    if (square) {
      var p = fr.at0(b.s0, Math.max(t0, -4 * lim)), q = fr.at0(b.s1, Math.min(t1, 4 * lim));
      push({ x0: clamp(Math.min(p.x, q.x), -lim, lim), z0: clamp(Math.min(p.z, q.z), -lim, lim), x1: clamp(Math.max(p.x, q.x), -lim, lim), z1: clamp(Math.max(p.z, q.z), -lim, lim) });
      return out;
    }
    var w = 2 * lim / N, last = null;
    for (var i = 0; i < N; i++) {
      var u0 = -lim + i * w, u = u0 + w / 2, lo = -lim, hi = lim;
      // s = (x - ox) fx + (z - oz) fz and t = (x - ox) lx + (z - oz) lz, at this strip's middle, solved for the other axis
      var cut = function (ku, kv, k0, a, c) {       // a <= ku*u + kv*v + k0 <= c
        if (Math.abs(kv) < 1e-6) { var val = ku * u + k0; if (val < a || val > c) hi = lo - 1; return; }
        var v0 = (a - k0 - ku * u) / kv, v1 = (c - k0 - ku * u) / kv;
        if (v0 > v1) { var m = v0; v0 = v1; v1 = m; }
        lo = Math.max(lo, v0); hi = Math.min(hi, v1);
      };
      var ks = -(F.ox * F.fx + F.oz * F.fz), kt = -(F.ox * F.lx + F.oz * F.lz);
      if (byX) { cut(F.fx, F.fz, ks, b.s0, b.s1); cut(F.lx, F.lz, kt, t0, t1); } else { cut(F.fz, F.fx, ks, b.s0, b.s1); cut(F.lz, F.lx, kt, t0, t1); }
      if (hi - lo < 5) { last = null; continue; }
      var r = byX ? { x0: u0, x1: u0 + w, z0: lo, z1: hi } : { z0: u0, z1: u0 + w, x0: lo, x1: hi };
      var a0 = byX ? 'z0' : 'x0', a1 = byX ? 'z1' : 'x1', e1 = byX ? 'x1' : 'z1';
      if (last && Math.abs(last[a0] - r[a0]) < 0.75 && Math.abs(last[a1] - r[a1]) < 0.75) { last[e1] = r[e1]; continue; }
      push(r); last = out[out.length - 1] === r ? r : null;
    }
    return out;
  }
  function rectsHave(rs, x, z) {
    for (var i = 0; i < rs.length; i++) { var r = rs[i]; if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r; }
    return null;
  }

  // ---- what the ground is -----------------------------------------------------
  function kinAt(game, gx, gz) { var T = game.terrain; return A.typeKin && T ? A.typeKin(T.typeAt ? T.typeAt(gx, gz) : T.type[gz * A.grid() + gx]) : 'grass'; }
  function passable(game, gx, gz) { var G = A.grid(); return gx >= 0 && gz >= 0 && gx < G && gz < G && !!(game.pathfinder && game.pathfinder.passable(gx, gz)); }
  /** Where the water lies along the axis: the stretch between the two sides whose cross-section is mostly water. */
  function riverOf(game, fr) {
    var best = null, step = 3, H = half(), n = 0;
    for (var s = fr.fa - 20; s <= fr.fd + 20; s += step) {
      var wet = 0, all = 0;
      for (var t = -H; t <= H; t += 6) {
        var p = fr.at0(s, t);
        if (Math.abs(p.x) > H - 4 || Math.abs(p.z) > H - 4) continue;
        all++;
        var k = kinAt(game, wc(p.x), wc(p.z));
        if (k === 'water' || k === 'ford' || k === 'ice') wet++;
      }
      if (!all) continue;
      n++;
      if (wet / all > 0.45 && (!best || wet / all > best.f)) best = { s: s, f: wet / all };
    }
    if (!best) return null;
    // …and how far it runs either side of that line, where it is wet at all
    var lo = best.s, hi = best.s;
    var frac = function (sv) {
      var w = 0, a = 0;
      for (var tv = -H; tv <= H; tv += 6) { var q = fr.at0(sv, tv); if (Math.abs(q.x) > H - 4 || Math.abs(q.z) > H - 4) continue; a++; if (kinAt(game, wc(q.x), wc(q.z)) === 'water') w++; }
      return a ? w / a : 0;
    };
    while (lo > best.s - 45 && frac(lo - step) > 0.12) lo -= step;
    while (hi < best.s + 45 && frac(hi + step) > 0.12) hi += step;
    return { s: best.s, s0: lo, s1: hi };
  }
  /** THE ROAD A COLUMN TAKES, from its start to the far edge: the cheapest way on a coarse grid where a road costs a
   *  third of a field and water, walls and buildings cannot be crossed. World points every few units. */
  function roadRoute(game, from, fr) {
    var G = A.grid(), S = 3, W = Math.ceil(G / S), n = W * W, cost = new Float32Array(n), dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
    for (var cz = 0; cz < W; cz++) for (var cx = 0; cx < W; cx++) {
      var road = 0, ok = 0;
      for (var dz = 0; dz < S; dz++) for (var dx = 0; dx < S; dx++) {
        var gx = Math.min(G - 1, cx * S + dx), gz = Math.min(G - 1, cz * S + dz);
        if (!passable(game, gx, gz)) continue;
        ok++;
        var k = kinAt(game, gx, gz);
        if (k === 'road' || k === 'cobble' || k === 'gravel') road++;
      }
      cost[cz * W + cx] = ok < 3 ? -1 : road ? 1 : 3.4;
    }
    var near = function (p) {
      var x = clamp(Math.floor(wc(p.x) / S), 0, W - 1), z = clamp(Math.floor(wc(p.z) / S), 0, W - 1);
      for (var r = 0; r < W; r++) for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        var a = x + i, b = z + j;
        if (a >= 0 && b >= 0 && a < W && b < W && cost[b * W + a] > 0) return b * W + a;
      }
      return -1;
    };
    var s0 = near(from), s1 = -1;
    if (s0 < 0) return [];
    // …from the nearest road to where it stands, if there is one close
    (function () {
      var x = s0 % W, z = (s0 / W) | 0;
      for (var r = 0; r < 14; r++) for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        var a = x + i, b = z + j;
        if (a >= 0 && b >= 0 && a < W && b < W && cost[b * W + a] === 1) { s0 = b * W + a; return; }
      }
    })();
    var heap = [[0, s0]];
    dist[s0] = 0;
    var up = function (i) { while (i) { var p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; var t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
    var down = function () { var i = 0; for (;;) { var l = i * 2 + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; var t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } };
    while (heap.length) {
      var top = heap[0], lastH = heap.pop();
      if (heap.length) { heap[0] = lastH; down(); }
      if (top[0] > dist[top[1]]) continue;
      var x0 = top[1] % W, z0 = (top[1] / W) | 0;
      for (var d = 0; d < 8; d++) {
        var x1 = x0 + [1, -1, 0, 0, 1, 1, -1, -1][d], z1 = z0 + [0, 0, 1, -1, 1, -1, 1, -1][d];
        if (x1 < 0 || z1 < 0 || x1 >= W || z1 >= W) continue;
        var i1 = z1 * W + x1;
        if (cost[i1] < 0) continue;
        var nd = top[0] + cost[i1] * (d < 4 ? 1 : 1.414);
        if (nd < dist[i1]) { dist[i1] = nd; prev[i1] = top[1]; heap.push([nd, i1]); up(heap.length - 1); }
      }
    }
    // the far end: of the ground it can reach, the furthest along the axis (and of that, the quickest)
    var smax = -Infinity, sv = function (i) { return fr.s({ x: cc(clamp((i % W) * S + 1, 0, G - 1)), z: cc(clamp(((i / W) | 0) * S + 1, 0, G - 1)) }); };
    for (var i2 = 0; i2 < n; i2++) if (isFinite(dist[i2])) { var v2 = sv(i2); if (v2 > smax) smax = v2; }
    for (i2 = 0; i2 < n; i2++) if (isFinite(dist[i2]) && sv(i2) > smax - 10 && (s1 < 0 || dist[i2] < dist[s1])) s1 = i2;
    if (s1 < 0) return [];
    var out = [];
    for (var q = s1; q >= 0; q = prev[q]) out.push({ x: cc(clamp((q % W) * S + 1, 0, G - 1)), z: cc(clamp(((q / W) | 0) * S + 1, 0, G - 1)) });
    return out.reverse();
  }
  function alongOf(route) {
    var L = [0];
    for (var i = 1; i < route.length; i++) L.push(L[i - 1] + hyp(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z));
    return L;
  }
  /** Concealment near a point: how much of the ground 10 to 45 units off it hides a man (woods, crops, hedges, walls). */
  function hiding(game, x, z) {
    var n = 0, h = 0, O = game.obstacles;
    for (var a = 0; a < 16; a++) for (var r = 10; r <= 45; r += 7) {
      var px = x + Math.cos(a * 0.3927) * r, pz = z + Math.sin(a * 0.3927) * r, gx = wc(px), gz = wc(pz), G = A.grid();
      if (gx < 1 || gz < 1 || gx >= G - 1 || gz >= G - 1) continue;
      n++;
      var k = kinAt(game, gx, gz);
      if (k === 'forest' || k === 'crops' || k === 'trench' || k === 'rubble') h++;
      else if (O && O.occupied && O.occupied[gz * G + gx]) h++;
    }
    return n ? h / n : 0;
  }

  // ---------------------------------------------------------------------------
  // SETUP
  // ---------------------------------------------------------------------------
  function clockFor(type, gap) {
    var march = (gap * 0.75) / WALK / 60;                 // most of the ground between, at a walk
    if (type.id === 'meeting' || type.id === 'armour') march *= 0.6;      // both sides close it
    return Math.max(15, Math.round((type.base + march) / 5) * 5);
  }

  /** The deployment ground of every engagement, as bands of the battle's frame. `a`: the side with the move. */
  function zonesFor(game, type, fr) {
    var g = fr.gap, fa = fr.fa, fd = fr.fd, e0 = fr.e0, e1 = fr.e1, a = [], d = [], ex = { a: null, d: null }, extra = {};
    var back = 150;                                          // how far behind its own front a side may deploy
    var A0 = Math.max(e0, fa - back), D1 = Math.min(e1, fd + back);
    var B = function (list, part, s0, s1, prep, t0, t1) { if (s1 - s0 >= 4) list.push({ part: part, s0: s0, s1: s1, prep: !!prep, t0: t0, t1: t1 }); };
    // the edges a side leaves by: a strip of the map behind the other side, or behind its own
    var farEdge = { part: 'exit', s0: e1 - 26, s1: e1 }, ownEdge = { part: 'exit', s0: e0, s1: e0 + 26 }, dEdge = { part: 'exit', s0: e1 - 26, s1: e1 };
    switch (type.id) {
      case 'meeting':
        B(a, 'main', A0, fa + 0.06 * g); B(d, 'main', fd - 0.06 * g, D1);
        break;
      case 'armour':
        B(a, 'main', A0, fa + 0.05 * g); B(d, 'main', fd - 0.12 * g, D1);
        break;
      case 'hasty':
        B(a, 'assembly', A0, fa + 0.22 * g); B(d, 'main', fd - 0.14 * g, Math.min(D1, fd + 90));
        break;
      case 'counter':
        B(a, 'assembly', A0, fa + 0.16 * g); B(d, 'main', fd - 0.12 * g, Math.min(D1, fd + 70));
        break;
      case 'recon':
        B(a, 'start', A0, fa + 0.10 * g);
        B(d, 'outpost', fd - 0.42 * g, fd - 0.08 * g, true); B(d, 'main', fd - 0.08 * g, D1, true);
        ex.a = ownEdge;
        break;
      case 'delay': {
        B(a, 'assembly', A0, Math.max(A0 + 24, Math.min(fa + 0.14 * g, fd - 0.32 * g - 118)));
        B(d, 'first', fd - 0.50 * g, fd - 0.14 * g, true); B(d, 'depth', fd - 0.14 * g, D1);
        ex.d = dEdge;
        break;
      }
      case 'breakthrough':
        B(a, 'assembly', A0, fa + 0.10 * g);
        B(d, 'outpost', fd - 0.34 * g, fd - 0.12 * g, true); B(d, 'main', fd - 0.12 * g, Math.min(e1 - 30, D1), true);
        ex.a = farEdge;
        break;
      case 'crossing': {
        var rv = riverOf(game, fr);
        extra.river = rv;
        if (rv && rv.s0 - 8 > A0 + 20 && rv.s1 + 8 < D1 - 20) {
          B(a, 'near bank', A0, Math.min(rv.s0 - 8, Math.max(fa + 0.1 * g, rv.s0 - 45))); B(d, 'far bank', rv.s1 + 5, D1, true);
        } else { B(a, 'assembly', A0, fa + 0.10 * g); B(d, 'main', fd - 0.30 * g, D1, true); }
        break;
      }
      case 'urban':
        B(a, 'assembly', A0, fa + 0.16 * g); B(d, 'main', fd - 0.30 * g, D1, true);
        break;
      case 'laststand': {
        var c = { s: fr.s(fr.cd), t: fr.t(fr.cd) }, spread = 0, keepV = null, kd = 95;
        (game.victoryPoints || []).forEach(function (v) { var dk = hyp(v.x - fr.cd.x, v.z - fr.cd.z) - (v.label ? 12 : 0); if (dk < kd) { kd = dk; keepV = v; } });
        if (fr.keyV) keepV = fr.keyV;
        if (keepV) c = { s: fr.s(keepV), t: fr.t(keepV) };
        fr.ld.forEach(function (p) { spread = Math.max(spread, hyp(p.x - fr.cd.x, p.z - fr.cd.z)); });
        var R = clamp(spread + 18, 48, 95), off = R + 45;
        B(d, 'perimeter', Math.max(e0 + 6, c.s - R), Math.min(e1 - 4, c.s + R), true, c.t - R * 1.15, c.t + R * 1.15);
        B(a, 'assembly', Math.max(e0, c.s - off - 130), c.s - off);
        if (fr.ring) {      // …and the ring where his lines lie all round it
          B(a, 'flank', c.s - off, c.s + off, false, c.t + off, c.t + off + 120); B(a, 'flank', c.s - off, c.s + off, false, c.t - off - 120, c.t - off);
          B(a, 'rear', c.s + off, Math.min(e1, c.s + off + 120));
        }
        extra.keep = { x: keepV ? keepV.x : fr.cd.x, z: keepV ? keepV.z : fr.cd.z, R: R };
        break;
      }
      case 'relief': {
        // the pocket lies beyond the enemy's line, as near the far edge as leaves a ring to break
        var p1 = Math.min(e1 - 5, fd + 190), p0 = p1 - Math.min(58, 0.24 * (p1 - fa));
        var pt = clamp((fr.t(fr.cd) + 0) / 2, -half() * 0.6, half() * 0.6), r1 = p0 - 24, r0 = Math.min(fd - 0.16 * g, r1 - 46);
        B(a, 'assembly', A0, Math.min(fa + 0.12 * g, r0 - 60)); B(a, 'pocket', p0, p1, true, pt - 48, pt + 48);
        B(d, 'ring', Math.max(r0, fa + 0.36 * (p0 - fa)), r1, true);
        extra.pocket = { s: (p0 + p1) / 2, t: pt };
        break;
      }
      case 'breakout': {
        var ac = { s: fr.s(fr.ca), t: fr.t(fr.ca) }, sp = 0;
        fr.la.forEach(function (p) { sp = Math.max(sp, hyp(p.x - fr.ca.x, p.z - fr.ca.z)); });
        var Rb = clamp(sp + 22, 55, 130);
        B(a, 'pocket', Math.max(e0, ac.s - Rb), Math.min(ac.s + Rb, fa + 0.10 * g), true, ac.t - Rb * 1.2, ac.t + Rb * 1.2);
        B(d, 'block', fd - 0.20 * g, Math.min(e1 - 30, D1), true);
        B(d, 'flank', ac.s - Rb, fd - 0.20 * g, true, ac.t + Rb * 1.2 + 55, ac.t + Rb * 1.2 + 150); B(d, 'flank', ac.s - Rb, fd - 0.20 * g, true, ac.t - Rb * 1.2 - 150, ac.t - Rb * 1.2 - 55);
        ex.a = farEdge;
        break;
      }
      case 'raid':
        B(a, 'start', A0, fa + 0.14 * g);
        B(d, 'outpost', fd - 0.28 * g, fd - 0.05 * g, true); B(d, 'main', fd - 0.05 * g, D1, true);
        ex.a = ownEdge;
        break;
      case 'ambush': {
        // the column on its road at this end; the ambush on both sides of the stretch that hides it best
        // …from as far back as the map lets it form up, or from its start line where the ground behind is cut off
        var rt = roadRoute(game, fr.at0(Math.max(e0 + 10, -75), 0), fr);
        if (!rt.length || fr.s(rt[rt.length - 1]) < fd || fr.s(rt[0]) > 20) rt = roadRoute(game, fr.ca, fr);
        var al = alongOf(rt), Lr = al[al.length - 1] || 0;
        extra.route = rt;
        ex.a = farEdge;
        if (rt.length > 8 && Lr > 90) {
          var kz = Math.min(80, Lr * 0.26), bi = 0, bh = -1;
          for (var i = 0; i < rt.length; i++) {
            if (al[i] < Lr * 0.42 || al[i] + kz > Lr * 0.84) continue;
            var sum = 0, cn = 0;
            for (var j = i; j < rt.length && al[j] <= al[i] + kz; j += 2) { sum += hiding(game, rt[j].x, rt[j].z); cn++; }
            if (cn && sum / cn > bh + 0.01) { bh = sum / cn; bi = i; }
          }
          var bj = bi;
          while (bj < rt.length - 1 && al[bj] < al[bi] + kz) bj++;
          extra.kill = { i0: bi, i1: bj, x0: rt[bi].x, z0: rt[bi].z, x1: rt[bj].x, z1: rt[bj].z };
          // …as bands beside that stretch, in the frame, clear of the road itself
          var ps = [], pts = [];
          for (var m = bi; m <= bj; m++) { ps.push(fr.s(rt[m])); pts.push(fr.t(rt[m])); }
          var s0 = Math.min.apply(null, ps) - 14, s1 = Math.max.apply(null, ps) + 14, t0 = Math.min.apply(null, pts), t1 = Math.max.apply(null, pts);
          B(d, 'ambush', s0, s1, true, t1 + 9, t1 + 75); B(d, 'ambush', s0, s1, true, t0 - 75, t0 - 9);
          var ch = 0;
          while (ch < rt.length - 1 && al[ch] < Lr * 0.26) ch++;
          var cs = [], ct = [];
          for (var q = 0; q <= ch; q++) { cs.push(fr.s(rt[q])); ct.push(fr.t(rt[q])); }
          B(a, 'column', Math.max(e0, Math.min.apply(null, cs) - 18), Math.min(Math.max.apply(null, cs) + 8, s0 - 80), false, Math.min.apply(null, ct) - 28, Math.max.apply(null, ct) + 28);
        }
        if (!a.length) B(a, 'column', A0, fa);
        if (!d.length) B(d, 'ambush', fd - 0.25 * g, fd + 60, true);
        break;
      }
      default:   // assault, and anything new
        B(a, 'assembly', A0, fa + 0.10 * g);
        B(d, 'outpost', fd - 0.34 * g, fd - 0.12 * g, true); B(d, 'main', fd - 0.12 * g, D1, true);
    }
    return { a: a, d: d, exits: ex, extra: extra };
  }

  /** Rectangles given with a map (`hist122.zones`): world units, or fractions of the field (0..1, as a map's own
   *  `gx`), or cells when the rect says `cells: true`. */
  function givenRects(list) {
    var H = half(), W = H * 2, G = A.grid();
    return (list || []).map(function (r) {
      var o = { x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1 }, k;
      if (r.cells) for (k in o) o[k] = o[k] / G * W - H;
      else if (Math.max(r.x0, r.z0, r.x1, r.z1) <= 1 && Math.min(r.x0, r.z0, r.x1, r.z1) >= 0) for (k in o) o[k] = o[k] * W - H;
      var x0 = Math.min(o.x0, o.x1), x1 = Math.max(o.x0, o.x1), z0 = Math.min(o.z0, o.z1), z1 = Math.max(o.z0, o.z1);
      return { x0: clamp(x0, -H + 4, H - 4), z0: clamp(z0, -H + 4, H - 4), x1: clamp(x1, -H + 4, H - 4), z1: clamp(z1, -H + 4, H - 4), part: r.part || 'main', prep: !!r.prep, stay: !!r.stay, who: r.who || null, face: r.face == null ? null : r.face, wait: r.wait || 0, house: r.house ? givenRects([r.house])[0] : null };
    });
  }

  /** THE OBJECTIVES IN ORDER OF WORTH to this engagement: the flags the map has, the key one first. */
  /** WHAT THE MAP SAYS THE BATTLE IS ABOUT: `hist122.key`, an objective by its name or its label. The keep of a last stand and the
   *  decisive objective of everything else, in the map's own engagement (Stalingrad's keep came out as the Mill, and the garrison
   *  was drawn in from Pavlov's House to hold it). Null when the map names none, or none that is there. */
  function keyFlag(game, md, hist) {
    var q = hist && md && md.hist122 && md.hist122.key, n = function (a) { return String(a || '').toLowerCase().replace(/^the /, ''); };
    return q ? (game.victoryPoints || []).filter(function (v) { return n(v.name) === n(q) || n(v.label) === n(q); })[0] || null : null;
  }
  function rankFlags(game, type, fr, keep) {
    var vps = game.victoryPoints || [], H = half();
    var want = type.id === 'counter' || type.id === 'hasty' ? fr.fd : type.id === 'crossing' ? fr.fd - 0.15 * fr.gap : fr.fd + 10;
    if (type.sym || (type.id === 'armour')) want = (fr.fa + fr.fd) / 2;
    if (type.id === 'laststand') want = keep ? fr.s(keep) : fr.s(fr.cd);
    var ct = type.id === 'laststand' && keep ? fr.t(keep) : (type.sym ? (fr.t(fr.ca) + fr.t(fr.cd)) / 2 : fr.t(fr.cd));
    // A BATTLE NAMED FOR A PLACE IS FOUGHT FOR IT: "Berlin 1945 — the Reichstag" came out with the Kroll Opera as its key
    var ttl = String((game.mapDef && game.mapDef.name) || '').toLowerCase(), named = function (v) { return [v.label, v.name].some(function (q) { q = String(q || '').toLowerCase().replace(/^the /, ''); return q.length > 3 && ttl.indexOf(q) >= 0; }); };
    return vps.map(function (v, i) {
      var s = fr.s(v), t = fr.t(v), built = 0;
      // ground with buildings on it is worth more; it is what a village or a farm is fought for
      var S = game.structures;
      if (S && S.has) for (var a = 0; a < 12; a++) for (var r = 3; r <= 15; r += 6) if (S.has(wc(v.x + Math.cos(a * 0.5236) * r), wc(v.z + Math.sin(a * 0.5236) * r))) built++;
      var sy = type.sym || type.id === 'armour';
      return { i: i, v: v, s: s, t: t, k: Math.abs(s - want) / Math.max(40, fr.gap) * (sy ? 2.4 : 1) + Math.abs(t - ct) / (H * 1.6) - Math.min(built, 18) / (sy ? 150 : 60) - (v.label ? 0.04 : 0) - (!sy && named(v) ? 1 : 0) - (fr.keyV === v ? 5 : 0) };
    }).sort(function (p, q) { return p.k - q.k || p.i - q.i; });
  }

  /** WHOSE GROUND AN OBJECTIVE IS WHEN THE BATTLE OPENS. A meeting: nobody's. Otherwise the side that holds ground owns
   *  what lies in its zones or nearer to them than to the other side's; the side with the move owns only what lies in
   *  a pocket of its own. */
  function rectDist(rs, x, z) {
    var b = Infinity;
    (rs || []).forEach(function (r) { var dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - z, 0, z - r.z1); b = Math.min(b, hyp(dx, dz)); });
    return b;
  }
  function ownerOf(M, fr, o) {
    if (M.held) for (var T in M.held) if (M.held[T].indexOf(o.v.label) >= 0 || M.held[T].indexOf(o.v.name) >= 0) return +T;      // who had it that day, where the sources say so: `hist122.held122`
    if (M.attacker === 0 || M.type === 'ambush') return 0;
    var x = o.v.x, z = o.v.z, dd = rectDist(M.zones[M.dt], x, z), da = rectDist(M.zones[M.at], x, z);
    var pk = (M.zones[M.at] || []).filter(function (r) { return r.part === 'pocket'; });
    if (pk.length && rectDist(pk, x, z) < 6) return M.at;
    if (M.type === 'crossing' && M.river) return o.s > M.river.s ? M.dt : 0;
    if (M.type === 'laststand') return dd < 4 ? M.dt : M.at;
    if (M.type === 'delay') return o.s > M.front.a + 0.2 * M.front.gap ? M.dt : 0;
    return dd < 1 || dd < da * 0.8 ? M.dt : 0;
  }

  // `share`: how much of the ground the other side holds at the start an attack has to have, all at once, to win
  /** AN ENGAGEMENT TURNED ROUND NEEDS ITS OBJECTIVES ON THE OTHER SIDE. A map's seven are laid for the battle that was
   *  fought on it; when the side that held it attacks instead, they lie behind his own start line and there is nothing to
   *  send him for (Arnhem Bridge with the British attacking south: one of seven on German ground). So where the side that
   *  holds ground holds fewer than `want` of them, the ones furthest behind the attacker move to the best ground on the
   *  other side, scored as the map's own were (`Game._autoObjectives`). Undone when the mission is cleared. */
  function relocate(game, M, fr, want) {
    var vps = game.victoryPoints || [], theirs = function () { return vps.filter(function (v) { return ownerOf(M, fr, { v: v, s: fr.s(v) }) === M.dt; }); };
    var need = want - theirs().length;
    if (need <= 0 || vps.length < 3 || !game._autoObjectives) return 0;
    var C = game._autoObjectives({ candidates: true }) || {}, lo = Infinity, h = game.terrain.h;
    for (var i = 0; h && i < h.length; i += 7) if (h[i] < lo) lo = h[i];
    var S = game.structures, zs = M.zones[M.dt], H = half() - 16, sites = [];
    (C.cand || []).forEach(function (c) {
      var n = game.pathfinder.nearestPassable(wc(c.x), wc(c.z), 8);
      if (!n) return;
      var x = cc(n.x), z = cc(n.z);
      if (Math.abs(x) > H || Math.abs(z) > H || !rectsHave(zs, x, z) || (S && S.any && S.insideAt && S.insideAt(n.x, n.z, 0) > 0)) return;
      sites.push({ x: x, z: z, s: (c.raw != null ? c.raw : c.s) * (1 - Math.min(0.6, Math.max(0, fr.s({ x: x, z: z }) - fr.fd) / 200)), c: c });
    });
    sites.sort(function (a, b) { return b.s - a.s; });
    // the ones to give up: furthest back on the attacker's side first
    var give = vps.filter(function (v) { return ownerOf(M, fr, { v: v, s: fr.s(v) }) !== M.dt; }).sort(function (a, b) { return fr.s(a) - fr.s(b); }), n0 = 0;
    M.flags0 = M.flags0 || [];
    sites.forEach(function (st) {
      if (n0 >= need || !give.length) return;
      var v = give[0];
      if (vps.some(function (q) { return q !== v && hyp(q.x - st.x, q.z - st.z) < 36; })) return;
      give.shift(); n0++;
      M.flags0.push({ v: v, x: v.x, z: v.z, label: v.label });
      v.x = st.x; v.z = st.z; v.label = game._vp116Label ? game._vp116Label(st.c, lo) : 'the position';
      flagMoved(game, v);
    });
    return n0;
  }
  function flagMoved(game, v) {
    if (v._grp) { v._grp.position.set(v.x, game.terrain.heightAt(v.x, v.z), v.z); if (game._vpRingGeo && v._ring) (A.cosmeticScope || function (f, s, a) { return f.apply(s, a); })(function () { v._ring.geometry.dispose(); v._ring.geometry = game._vpRingGeo(v, v.r - 0.5, v.r); }, null, []); }
  }
  function winRules(type, M, n) {
    var r = { };
    switch (type.id) {
      case 'meeting': r = { kind: 'seconds' }; break;
      case 'assault': r = { kind: 'take', need: Math.max(2, Math.ceil(n * 0.57)), share: 0.6, key: 1, holdS: 180 }; break;
      case 'hasty': r = { kind: 'take', need: Math.max(1, Math.ceil(n * 0.43)), share: 0.5, key: 1, holdS: 150 }; break;
      case 'counter': r = { kind: 'take', need: Math.max(1, Math.ceil(n * 0.43)), share: 0.5, key: 1, holdS: 120 }; break;
      case 'crossing': r = { kind: 'take', need: Math.max(1, Math.ceil(n * 0.36)), share: 0.45, key: 0, holdS: 180, across: true }; break;
      case 'urban': r = { kind: 'take', need: Math.max(2, Math.ceil(n * 0.57)), share: 0.6, key: 1, holdS: 180 }; break;
      case 'laststand': r = { kind: 'keep', key: 1, holdS: 90 }; break;
      case 'breakthrough': r = { kind: 'exit', frac: 0.3 }; break;
      case 'breakout': r = { kind: 'exit', frac: 0.33 }; break;
      case 'ambush': r = { kind: 'column', frac: 0.5, away: 0.6 }; break;
      case 'delay': r = { kind: 'delay', away: 0.5 }; break;
      case 'recon': r = { kind: 'recon', see: 0.4, back: 0.5 }; break;
      case 'relief': r = { kind: 'link', holdS: 60, r: 26 }; break;
      case 'raid': r = { kind: 'raid', back: 0.5 }; break;
      case 'armour': r = { kind: 'armour', frac: 0.6 }; break;
    }
    return r;
  }
  var INTEL = {   // what [the side with the move, the other] knows at the start
    meeting: ['none', 'none'], assault: ['partial', 'none'], hasty: ['partial', 'partial'], recon: ['none', 'none'], delay: ['partial', 'partial'],
    counter: ['full', 'partial'], breakthrough: ['partial', 'none'], ambush: ['none', 'full'], relief: ['partial', 'partial'], breakout: ['partial', 'full'],
    crossing: ['partial', 'none'], urban: ['partial', 'none'], laststand: ['full', 'partial'], raid: ['full', 'none'], armour: ['partial', 'partial'],
  };

  /** A DEFENCE STANDS ON THE GROUND IT IS THERE TO HOLD. Where a map's lines are only where a side starts (no briefing of
   *  its own, or its battle turned round), the farms and the village lie in front of them, and a position dug on the start
   *  line left them to the attacker: Village's defence stood forty units behind the farm it was told to keep. The front
   *  comes forward to the best of the objectives on its own half. A map with a briefing has its defence where its
   *  trenches are. */
  function anchor(game, fr) {
    var best = null, bs = -1e9, S = game.structures, d0 = fr.fd;
    (game.victoryPoints || []).forEach(function (v) {
      var s = fr.s(v), b = 0;
      if (s < fr.fa + 0.52 * fr.gap || s > d0 - 8) return;
      if (S && S.has) for (var a = 0; a < 12; a++) for (var r = 3; r <= 21; r += 6) if (S.has(wc(v.x + Math.cos(a * 0.5236) * r), wc(v.z + Math.sin(a * 0.5236) * r))) b++;
      var k = Math.min(b, 20) / 20 + (v.label ? 0.25 : 0) - (d0 - s) / fr.gap * 1.1 - Math.abs(fr.t(v) - fr.t(fr.cd)) / half() * 0.4;
      if (k > bs) { bs = k; best = s; }
    });
    if (best == null) return 0;
    fr.fd = best + 6; fr.gap = Math.max(30, fr.fd - fr.fa);
    return d0 - fr.fd;
  }

  /** (`startLine122`) AN ATTACK BEGINS AT ITS START LINE, NOT AT THE EDGE OF THE MAP. The start areas are shares of the distance the two sides had on the map, and on the large ones that is 200 to 300 u: at
   *  Hedgerow Hell (seed 502) the first section came within 360 m of an enemy after 20 minutes and the first round hit somebody after 46 of the 60. The line of departure of a planned attack lay 300 to 800 m from the
   *  position, in the last cover, and the march to it belongs before H-hour. So the attacker's front comes up to START of the defender's; everything measured from it comes along. A side whose ground the map itself gives keeps it. */
  var START = { GAP: 130, WAVE: 80, FOR: { assault: 1, hasty: 1, counter: 1, urban: 1, crossing: 1, breakthrough: 1, relief: 1 } };
  /** How much of the line across the field at `s` is deep water (0 to 1). */
  function wetLine(game, fr, s) {
    var H = half(), w = 0, n = 0;
    if (!game.terrain) return 0;
    for (var t = -H; t <= H; t += 6) { var p = fr.at0(s, t); if (Math.abs(p.x) > H - 4 || Math.abs(p.z) > H - 4) continue; n++; if (kinAt(game, wc(p.x), wc(p.z)) === 'water') w++; }
    return n ? w / n : 0;
  }
  function startLine(game, type, fr, given) {
    if (game.startLine122 !== true || given || !START.FOR[type.id] || fr.fd - fr.fa <= START.GAP) return 0;
    // …but never into a river or over one: its near bank is as far as anybody forms up. (The Waal is 184 u wide: the line lay in the water, the company stood on the open beach waiting for its smoke, and one gun across the river
    // killed 28 of 56 in three minutes; none of its waves found a place to land.) A crossing keeps its own bank and its own distance from it.
    var a0 = fr.fa, to = fr.fd - START.GAP, s;
    for (s = a0; s <= to; s += 4) if (wetLine(game, fr, s) > 0.45) { if (type.id === 'crossing') return 0; to = s - 14; break; }
    if (to <= a0 + 4) return 0;
    fr.fa = to; fr.gap = Math.max(30, fr.fd - to);
    return fr.fa - a0;
  }

  /** Build `game.mission122` for the loaded map. `o`: { type, attacker } — null or type 'open' clears it. Called before
   *  the forces are laid (the zones are where they go), after the map has loaded (its flags and its ground are read).
   *  Returns the mission or null. */
  /** A RAID IS MADE BY NIGHT (`game.raidNight122`, main, 26 Dec; FM 21-75: small, quiet, in the dark). By day, against a garrison wide awake, the computer's raiding party had lost all of twelve. A raid chosen on a map whose own
   *  battle is another begins at half past two in the morning; a map that is itself a raid keeps its hour (Pointe du Hoc ten past seven, the Merville Battery half past four). In the dark a man is made out at three tenths of
   *  the distance, by the commander too (`Game._knowMul119` reads `dark122`). Another kind of battle chosen after it has its own hour back, and an hour the player has set stays (`raidHour122`; `Game.loadMap` forgets it). */
  var LAID = { 'Pointe du Hoc': 2, 'Merville Battery': 2 };      // coast batteries, whatever the battle is called: laid on beaches miles off, they do not fire on men at their own wire (62 of 84 Rangers fell to the very 15.5 cm guns they were climbing to)
  function nightOf(game, M) {
    if (game.raidNight122 === true && game.mapDef && LAID[game.mapDef.name]) M.laid122 = LAID[game.mapDef.name];
    var b = game.raidHour122, on = M.type === 'raid' && game.raidNight122 === true && !!game.setTimeOfDay, mine = b && Math.abs(game.timeOfDay - 2.5) < 0.2;
    if (b && !on) { if (mine) { game.setTimeOfDay(b.h); game._todByMap = b.by; } game.raidHour122 = null; }
    if (!on) return;
    if (!M.hist && !b) { game.raidHour122 = { h: game.timeOfDay, by: game._todByMap }; game.setTimeOfDay(2.5); game._todByMap = true; }
    M.dark122 = true;
    M.laid122 = M.dt;      // …AND THE BATTERY DOES NOT FIRE ON THEM. The very guns the raid was for had killed 45 of 60 raiders at 400 to 1,000 metres, in the dark (`stal/RAID.md`): they are laid on a sector miles off, and no howitzer reaches 500 m over a hedge (`Unit._rangeWait122`)
  }
  /** TIME TO GO THERE AND BACK, on foot in the dark, once it is known what they come for: twelve minutes and twice the way at 55 m a minute. (At Hedgerow Hell the gun is 1,460 m from the start line: all 51 lay before it unseen
   *  when the 35 minutes ran out.) Not where the map gives its own clock, nor over one the player has set. */
  function raidClock(game, m) {
    var t = m.rules.target, z = (m.zones[m.at] || [])[0], h = game.mapDef && game.mapDef.hist122; if (!m.dark122 || !t || !z || (m.hist && h && h.clockMin)) return;
    var c = Math.round(12 + 8 * hyp((z.x0 + z.x1) / 2 - t.x, (z.z0 + z.z1) / 2 - t.z) / 55); if (!(c > m.clock)) return;
    if (game.battleDuration === m.clock * 60) game.battleDuration = c * 60;
    m.clock = c; if (game.ui && game.ui.syncTopBar) { try { game.ui.syncTopBar(); } catch (e) { /* no top bar in a test */ } }
  }
  function setup(game, o) {
    clear(game);
    askWaves(game, o);
    var type = o && BY_ID[o.type];
    if (!type || !game || !game.terrain) return null;
    askSiege(game, type.id);
    var att = type.sym ? 0 : (o.attacker === 0 && type.sym0) ? 0 : o.attacker === 2 ? 2 : 1;
    var AT = att || 1, DT = AT === 1 ? 2 : 1, md = game.mapDef || {};
    var fr = frame(game, AT, DT), hist = isHist(md, type.id, att), h122 = md.hist122, fwd = 0;
    if (!type.sym && att && type.id !== 'laststand' && type.id !== 'ambush' && type.id !== 'delay' && !(hist && md.brief && md.brief.attacker)) fwd = anchor(game, fr);
    fr.keyV = keyFlag(game, md, hist);
    var up9 = att ? startLine(game, type, fr, !!(hist && h122 && h122.zones && h122.zones[AT] && h122.zones[AT].length)) : 0;
    var Z = zonesFor(game, type, fr), M = {
      type: type.id, attacker: att, roles: {}, zones: {}, objectives: [], exits: { 1: null, 2: null }, clock: 0, rules: {}, intel: {}, hist: hist,
      axis: fr.F, front: { a: fr.fa, d: fr.fd, gap: fr.gap, e0: fr.e0, e1: fr.e1 }, at: AT, dt: DT, ring: fr.ring,
      route: Z.extra.route || null, kill: Z.extra.kill || null, river: Z.extra.river || null, keep: Z.extra.keep || null, pocket: null, intelMarks: { 1: [], 2: [] }, st: null,
    };
    if (Z.extra.pocket) { var pk = fr.at0(Z.extra.pocket.s, Z.extra.pocket.t); M.pocket = { x: pk.x, z: pk.z, r: 40 }; }
    var both = att === 0;
    M.roles[AT] = both ? 'meet' : type.att; M.roles[DT] = both ? 'meet' : type.def;
    var flat = function (bands) { var out = []; bands.forEach(function (b) { bandRects(fr, b).forEach(function (r) { out.push(r); }); }); return out; };
    M.zones[AT] = flat(Z.a); M.zones[DT] = flat(Z.d);
    if (h122 && h122.zones && hist) { M.given = {}; [1, 2].forEach(function (T) { if (h122.zones[T] && h122.zones[T].length) { M.zones[T] = givenRects(h122.zones[T]); M.given[T] = true; } }); }
    M.trimmed = apart(game, M.zones[AT], M.zones[DT]);
    // …and where the map gives a side its ground, that ground's edge toward the enemy is its front, not where the old list of
    // men happened to stand (Cologne: 600 m out)
    if (M.given) [AT, DT].forEach(function (T) {
      if (!M.given[T]) return;
      var a = 0, w = 0;
      M.zones[T].forEach(function (r) { if (r.who && T === AT) return; var q = [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1]].map(function (p) { return sOf(M, { x: p[0], z: p[1] }); }), k = (r.x1 - r.x0) * (r.z1 - r.z0); a += (T === AT ? Math.max.apply(null, q) : Math.min.apply(null, q)) * k; w += k; });
      if (w > 0) M.front[T === AT ? 'a' : 'd'] = a / w;
    });
    if (M.given) { if (M.front.d - M.front.a < 38) { var mid9 = (M.front.a + M.front.d) / 2; M.front.a = mid9 - 19; M.front.d = mid9 + 19; } M.front.gap = M.front.d - M.front.a; }
    [1, 2].forEach(function (T) { M.zones[T] = usable(game, M.zones[T], T === AT ? fr.la : fr.ld, M.given && M.given[T]); });
    if (Z.exits.a) M.exits[AT] = biggest(bandRects(fr, Z.exits.a));
    if (type.id === 'ambush' && M.route && M.route.length) { var re = M.route[M.route.length - 1], Hx = half() - 2; M.exits[AT] = { x0: clamp(re.x - 18, -Hx, Hx), z0: clamp(re.z - 18, -Hx, Hx), x1: clamp(re.x + 18, -Hx, Hx), z1: clamp(re.z + 18, -Hx, Hx) }; }
    if (Z.exits.d) M.exits[DT] = biggest(bandRects(fr, Z.exits.d));
    // the clock: the map's own for its own battle, else the engagement's and the march
    M.clock = h122 && h122.clockMin && hist ? h122.clockMin : clockFor(type, fr.gap);
    M.cut = hist && h122 && h122.cut122 && h122.cut122.length ? h122.cut122.slice() : null;      // the sides that were cut off that day: `hist122.cut122: [team]`; no bombs come up to their tubes (`Game._ammoTrain`)
    M.held = hist && h122 && h122.held122 || null;      // ground a side already has when the map's own battle opens: `hist122.held122: { team: [names of its flags] }`; the attacker's own there do not count toward a win
    if (!both && type.id !== 'ambush') M.moved = relocate(game, M, fr, type.id === 'laststand' ? 1 : 3);
    var ranked = rankFlags(game, type, fr, M.keep);
    M.rules = winRules(type, M, ranked.length);
    nightOf(game, M);
    // an ambush laid from houses that must be kept (`hist122.stay`: the bridge at Arnhem, 18 September) does not leave them when it is over
    if (type.id === 'ambush' && hist && h122 && h122.stay) M.rules.stay = true;
    ranked.forEach(function (o2) {
      M.objectives.push({ kind: 'flag', i: o2.i, name: o2.v.name, label: o2.v.label || null, x: o2.v.x, z: o2.v.z, r: o2.v.r, s: o2.s, own: ownerOf(M, fr, o2), key: false });
    });
    // the ground the other side holds is what an attack is sent for; the key to it is the best-ranked of that
    var theirs = M.objectives.filter(function (o3) { return o3.own === DT; }), pool = theirs.length ? theirs : M.objectives;
    if (M.rules.kind === 'take' && theirs.length) M.rules.need = clamp(Math.ceil(theirs.length * (M.rules.share || 0.6)), 1, theirs.length);
    if (pool.length) { var k0 = pool[0]; k0.key = true; M.objectives.splice(M.objectives.indexOf(k0), 1); M.objectives.unshift(k0); }
    M._fr = fr; M.fwd = fwd; M.startUp = Math.round(up9);
    if (type.id === 'delay') M.lines = linesFor(M);
    if (type.id === 'recon') observationPoints(game, M).forEach(function (o4, q) { M.objectives.push({ kind: 'op', i: -1, name: 'OP ' + (q + 1), label: 'observation point ' + (q + 1), x: o4.x, z: o4.z, r: 10, s: o4.s, own: 0, key: false }); });
    var it = INTEL[type.id] || ['none', 'none'];
    M.intel[AT] = it[0]; M.intel[DT] = both ? it[0] : it[1];
    game.mission122 = M;
    M.saved = { battleDuration: game.battleDuration, clockByMap: game._clockByMap };
    game.battleDuration = M.clock * 60;
    if (game.ui && game.ui.syncTopBar) { try { game.ui.syncTopBar(); } catch (e) { /* no top bar in a test */ } }
    drawMarks(game);
    if (window.Missions122.onSetup) window.Missions122.onSetup(game, M);
    return M;
  }
  /** No mission: the battle clock goes back to what it was. */
  function clear(game) {
    askWaves(game, null);
    askSiege(game, null);
    if (game) game._chosen122 = null;      // (`waves122`) what was picked by hand is written down again by the setup screen, after this
    if (game && game.mission122) reserveRow(game, game.mission122, null, 0);
    if (!game || !game.mission122) { if (game) game.mission122 = null; return; }
    var s = game.mission122.saved;
    if (s && game.battleDuration === game.mission122.clock * 60) game.battleDuration = s.battleDuration;
    clearMarks(game);
    (game.mission122.flags0 || []).slice().reverse().forEach(function (f) { if ((game.victoryPoints || []).indexOf(f.v) < 0) return; f.v.x = f.x; f.v.z = f.z; f.v.label = f.label; flagMoved(game, f.v); });
    game.mission122 = null;
    if (game.ui && game.ui.syncTopBar) { try { game.ui.syncTopBar(); } catch (e) { /* no top bar in a test */ } }
  }
  function biggest(rs) {
    if (!rs.length) return null;
    if (rs.length === 1) return { x0: rs[0].x0, z0: rs[0].z0, x1: rs[0].x1, z1: rs[0].z1 };
    // a slanted edge: the largest of its strips
    var a = rs.slice().sort(function (p, q) { return (q.x1 - q.x0) * (q.z1 - q.z0) - (p.x1 - p.x0) * (p.z1 - p.z0); })[0];
    return { x0: a.x0, z0: a.z0, x1: a.x1, z1: a.z1 };
  }
  /** NOBODY STARTS WITHIN A HUNDRED AND FIFTY METRES OF THE ENEMY in the open: where two rectangles overlap or come closer than
   *  `APART` with no building between them, each gives back half of it on the side that costs least (Cologne's overlapped by
   *  60 by 280 m, and the first man died at 2.8 s from 32 m). A sliver left over is dropped if its side has other ground.
   *  Returns how many were cut. The lists are changed in place. */
  var APART = 37.5;
  function apart(game, a, b) {
    var S = game.structures, cut = 0;
    var walled = function (p, q) {      // a house on the line between the nearest points of the two
      if (!S || !S.has) return false;
      var x0 = clamp((q.x0 + q.x1) / 2, p.x0, p.x1), z0 = clamp((q.z0 + q.z1) / 2, p.z0, p.z1), x1 = clamp(x0, q.x0, q.x1), z1 = clamp(z0, q.z0, q.z1), L = hyp(x1 - x0, z1 - z0), n = 0;
      for (var d = 0; d <= L; d += 1.5) { var gx = wc(x0 + (x1 - x0) * d / (L || 1)), gz = wc(z0 + (z1 - z0) * d / (L || 1)); if (S.insideAt ? S.insideAt(gx, gz, 0) > 0 : S.has(gx, gz)) n++; }
      return L > 9 && n > 0;
    };
    for (var pass = 0; pass < 4; pass++) {
      var again = false;
      a.forEach(function (p) {
        if (p.part === 'pocket') return;
        b.forEach(function (q) {
          var gx = Math.max(q.x0 - p.x1, p.x0 - q.x1), gz = Math.max(q.z0 - p.z1, p.z0 - q.z1), g = gx > 0 && gz > 0 ? hyp(gx, gz) : Math.max(gx, gz);
          if (g >= APART - 0.01 || walled(p, q)) return;
          // along whichever way they already stand furthest apart
          var alongX = gx >= gz, need = APART - (alongX ? gx : gz), left = alongX ? (p.x0 + p.x1) < (q.x0 + q.x1) : (p.z0 + p.z1) < (q.z0 + q.z1), h = need / 2, lo = alongX ? 'x0' : 'z0', hi = alongX ? 'x1' : 'z1';
          if (left) { p[hi] -= h; q[lo] += h; } else { p[lo] += h; q[hi] -= h; }
          cut++; again = true;
        });
      });
      [a, b].forEach(function (l) { for (var i = l.length - 1; i >= 0; i--) if ((l[i].x1 - l[i].x0 < 12 || l[i].z1 - l[i].z0 < 12) && l.length > 1) l.splice(i, 1); });
      if (!again) break;
    }
    return cut;
  }
  /** A zone nobody can stand in is no zone: each side gets the ground round its own start lines if what the frame gave
   *  has too little of it (a map whose sides start on an island, in a corner, across a cliff). A zone the MAP drew stands however
   *  small it is (`given`; Berlin's start line, half of it river and ruins, was padded with squares of 272 m), unless nobody at all can
   *  stand in it. */
  function usable(game, rs, lines, given) {
    var n = 0;
    rs.forEach(function (r) {
      for (var gz = wc(r.z0); gz <= wc(r.z1); gz += 3) for (var gx = wc(r.x0); gx <= wc(r.x1); gx += 3) if (passable(game, gx, gz)) n++;
    });
    if (n >= (given ? 1 : 60)) return rs;
    var H = half() - 4;
    lines.forEach(function (p) { rs.push({ x0: clamp(p.x - 34, -H, H), z0: clamp(p.z - 34, -H, H), x1: clamp(p.x + 34, -H, H), z1: clamp(p.z + 34, -H, H), part: 'main', prep: !!(rs[0] && rs[0].prep) }); });
    return rs;
  }

  /** THE OPENING, once the forces are down (`Game._prepareDefence`): each objective its holder's, and every man of a side
   *  whose doctrine gives him time to dig, in his hole if he stands on prepared ground. */
  function prepare(game) {
    var m = game.mission122;
    if (!m) return;
    reset(m);
    // (with the deployment phase off nobody else places the sides: both by doctrine, here)
    if (game.missions122 === true && game.deploy122 !== true && !m.placed) { autoDeploy(game, 1); autoDeploy(game, 2); }
    (game.victoryPoints || []).forEach(function (vp, i) {
      var o = null;
      m.objectives.forEach(function (p) { if (p.kind === 'flag' && p.i === i) o = p; });
      vp.owner = o ? o.own : 0; vp.capTeam = 0; vp.cap = 0; vp._startOwner = o && o.own === m.dt ? m.dt : 0;
      if (game._vpApplyColors) { game._vpApplyColors(vp); game._vpUpdateVisual(vp); }
    });
    (game.units || []).forEach(function (u) {
      if (!u.alive || !m.roles[u.team] || !u.def || u.def.vehicle || u.dugin) return;
      var r = rectsHave(m.zones[u.team] || [], u.pos.x, u.pos.z);
      if (!r || !r.prep) return;
      u.dugin = 0.85; u.digT = -1;
      var S = game.structures, indoors = u.garrison || (u.lvl || 0) > 0 || (S && S.any && S.insideAt && S.insideAt(wc(u.pos.x), wc(u.pos.z), u.lvl || 0) > 0);
      if (!indoors && u._foxClaim && (u._foxSlot === undefined || u._foxSlot < 0)) u._foxSlot = u._foxClaim();
      u.posture = u.posture === 'ambush' ? 'ambush' : 'defend'; u.hold = true; u.anchor.copy(u.pos);
    });
    // A SIDE THAT HOLDS GROUND IT HAS HAD NO TIME TO DIG STARTS DIGGING NOW, and lies down: nothing here is prepared, and
    // nobody stands about on it waiting either (a hasty defence, ground just taken)
    (game.units || []).forEach(function (u) {
      if (!u.alive || u.dugin || !u.def || u.def.vehicle || u.def.towed || m.roles[u.team] !== 'defend' || u.garrison || u._strSpot != null) return;
      if (u.posture === 'normal') u.posture = 'defend';
      u.hold = true; if (u.anchor && u.pos) u.anchor.copy(u.pos);
      if (u.orderDigIn && !(u.digT > 0)) u.orderDigIn();
    });
    if (m.rules.kind === 'raid') { pickTarget(game, m); raidClock(game, m); }
    drawMarks(game);
  }

  /** Back to the first minute (a restart fights the same mission again). */
  function reset(m) {
    m.st = null; m.cur = null; m.log = []; m.ag = null; m.pats = null; m.lostT = null; m._tv = null; m._hl = null; m.wave = null; m.hs = null; m.seek = null; m.found = null; m.taken = 0; m.houseN = 0; m.houseFail = 0; m.fireIn = 0; m.houseHad = 0; m.fought = 0; m.houseBack = 0; m.houseDrop = 0; m.shells = 0; m.houseShells = 0; m.tankFire = 0; m.plans = 0; m.planEnd = null; m.gunLaid = 0; m.gunAt = 0; m.gunAim = 0; m.gunShift = 0; m.ld = null; m.lane = null; m.laneOK = false; m.laneT = 0; m.bt = null; m.bounds = 0; m.flanks = 0; m.jockey = 0; m._watch = null; m.col = null; m.colA = null; m.through = false; m.holeT = null; m.home = false; m.resPicked = false; m.keepCtr = 0;
    m.ctrs = 0; m.asl = 0; m.smokes = 0;
    (m.lines || []).forEach(function (l) { l.from = null; l.to = null; l.why = null; l.str = null; });
    m.objectives.forEach(function (o) { if (o.kind === 'op') { o.reached = 0; o.want = 0; } });
  }

  function M() { var g = A && A.game; return (g && g.mission122) || null; }
  function zoneRects(T) { var m = M(); return m && m.zones[T] ? m.zones[T] : []; }
  function inZone(T, wx, wz) { return !!rectsHave(zoneRects(T), wx, wz); }
  function roleOf(T) { var m = M(); return m && m.roles[T] ? m.roles[T] : null; }
  function defends(T) { var r = roleOf(T); return r ? !!HOLDS[r] : false; }

  // ---------------------------------------------------------------------------
  // THE BRIEFING
  // ---------------------------------------------------------------------------
  function mins(m) { return m + (m === 1 ? ' minute' : ' minutes'); }
  function placeName(o) { return o ? (o.label ? o.label : 'objective ' + o.name) : 'the objective'; }
  function dirName(m, T) {      // the compass way side T goes (north is -z)
    var f = m.axis, s = T === m.at ? 1 : -1, a = Math.atan2(f.fz * s, f.fx * s);
    return CARDINAL[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }
  var ORDERS = {
    meeting: { att: ['They are on the road as we are, and neither side is dug in. Whoever reaches {key} first makes the other man attack.',
      'Send an advance guard ahead: the scouts, a platoon, a few tanks. When it meets them it holds them; the main body goes round a flank.'] },
    assault: {
      att: ['They have had days to prepare this: outposts, wire, guns laid to cross their fire. It is taken with a plan, not with a rush.',
        'Bring everything up unseen. Fire on it first, then one weak place, then through it — and keep somebody back for when it goes wrong.'],
      def: ['You have had time to dig. Outposts forward, the main line behind them in depth, the guns where they catch armour in the flank, a quarter of the force kept back.',
        'Hold your fire until it will hurt. What you lose, take back at once, before they have a machine gun on it.'] },
    hasty: {
      att: ['They stopped here an hour ago and have scraped nothing worth calling a hole. Every minute you spend getting ready they spend digging.',
        'Go in off the march with what is up: hold them in front, hit the open flank.'],
      def: ['Nothing here is prepared. Get the machine guns down first and dig with whatever time they give you.',
        'They will come straight off the road. Make the first ten minutes expensive.'] },
    recon: {
      att: ['Find out what is there and come back and tell us. {ops} places on this ground see into their position; put eyes on them.',
        'Move by bounds and watch before you cross. A patrol that has to fight for it has already told them more than it has learned.',
        'Your men hold their fire unless they are shot at, or you order it.'],
      def: ['You are the screen. The position is behind you and they want to know where it is and what is in it.',
        'Nobody looks for nothing: see them first, shoot, step back, and do it again from the next hedge.'] },
    delay: {
      def: ['You cannot stop them here and nobody has asked you to. You are buying {clock}.',
        '{lines} positions, one behind the other. Hold each until they are close, then go back under smoke while the next one covers you.',
        'Bring your men out. A delay that loses the company has bought nothing.'],
      att: ['They are pulling back, and they want you to deploy for every hedge. Do not oblige them.',
        'Keep contact, go round what holds you up, and put the armour on the road out {dir}.'] },
    counter: {
      att: ['They took this ground within the hour. They are tired, short of ammunition and not dug in. That lasts until their reserves come up.',
        'Go now, with everything that shoots on the position and the rest in behind it. {key} first.'],
      def: ['The position is yours, and you have a few minutes before they come to take it back.',
        'Anti-tank weapons and machine guns out to the front, everybody else digging. Ammunition is what is left in the pouches.'] },
    breakthrough: {
      att: ['One narrow front, with everything on it. The infantry makes the hole; the armour goes through it and does not stop.',
        'Whatever is still holding out on the flanks is somebody else’s business. Get {n} off the {dir} edge.'],
      def: ['They are coming on a narrow front with everything they have. The shoulders matter more than the middle.',
        'Do not spend the reserve until you know where the hole is. Then put it in behind it.'] },
    ambush: {
      att: ['March the column {dir} and off the field. The road is reported clear. It is always reported clear.',
        'If they open up, get off the road on the side the fire comes from and go for them. Stopping in the middle kills everybody.'],
      def: ['There is a column coming down the road and it does not know you are here.',
        'Let the head of it reach the far end of the killing ground before anybody fires. Then everybody fires. An order from you springs it early.',
        'A minute and a half, then go. Do not be there when they come looking.'] },
    relief: {
      att: ['Our people are cut off beyond that line and will not last the day. Open the road to them.',
        'They will hold their ring and come out to meet you when they hear your guns close.'],
      def: ['You have them shut in, and somebody is coming to let them out.',
        'Two fronts: keep the pocket quiet with as little as you can, and stop the relief with the rest.'] },
    breakout: {
      att: ['The ring is closed behind us. The way out is {dir}, and it is going to cost.',
        'Assault group in front, vehicles in the middle, a rearguard to hold the door. Get {n} off the field; nothing that stays here is coming home.'],
      def: ['They are in the bag and they know it. Everything they have left will come at one place.',
        'Hold the shoulders, kill what comes down the road, and keep something moving that can shut the hole.'] },
    crossing: {
      att: ['The far bank is theirs and the water is between you. Cross on a wide front; the crossing that works is the one you reinforce.',
        'Smoke on the river, guns on the far bank. The first men over clear it so that the rest are not shot in the water.'],
      def: ['The river is your wire. Most of this defence is fire on the water.',
        'Keep a reserve for whoever gets across, and hit him before there are enough of him to stay.'] },
    urban: {
      att: ['House by house. The street is where people die: go by the gardens, the back doors and the walls.',
        'Fire on the windows, smoke in the street, a grenade through the door, then in. Clear it, hold it, then the next.'],
      def: ['Every house is a position and every position covers another. Machine guns low down the streets, riflemen high.',
        'Do not die for a house. Give it up when it is turned, and take it back while they are still counting the rooms.'] },
    laststand: {
      def: ['Nobody can reach you for {clock}. The ring is as small as it can be made and you are to be inside it when they come.',
        'Keep {key}. Everything outside it is for spending.'],
      att: ['They are surrounded and know it, and somebody is on the way to them. Finish it before he arrives.',
        'All round at once, and then all of it at the place that gives. {key} is what they cannot lose.'] },
    raid: {
      att: ['One thing here is worth coming for: {target}. Destroy it and go.',
        'In quietly, a short fight, and out the way you came. You are not here to hold anything.',
        'Nobody fires until they are found, or you give the word.'],
      def: ['{Target} has to be there in the morning.',
        'Pickets out, the guns covering the way in, and something awake and ready to move. They will come for one thing.'] },
    armour: {
      att: ['Tanks against tanks. Whoever is seen first dies first.',
        'By bounds: one troop shooting while the other moves. Work for the flank, stay together, and do not sit in the open to load.'],
      def: ['They are coming at you across open ground with armour. Let them.',
        'Hull-down, every gun laid on somebody’s flank. Shoot, back off, shoot from somewhere else.'] },
  };
  var WORDS = { 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five' };
  function fill(s, m, T) {
    var key = m.objectives[0], n = m.rules.exitN ? m.rules.exitN + ' men and vehicles' : 'enough of them';
    var tgt = m.rules.target ? m.rules.target.label : 'what they are guarding';
    return s.replace(/\{key\}/g, placeName(key)).replace(/\{clock\}/g, mins(m.clock)).replace(/\{dir\}/g, dirName(m, m.at)).replace(/\{n\}/g, n)
      .replace(/\{ops\}/g, WORDS[m.objectives.filter(function (o) { return o.kind === 'op'; }).length] || 'Several')
      .replace(/\{lines\}/g, WORDS[(m.lines || []).length] || 'Three').replace(/\{target\}/g, tgt).replace(/\{Target\}/g, tgt.charAt(0).toUpperCase() + tgt.slice(1));
  }
  /** WHO HAS THE HARDER TASK, and why: `who` 'att', 'def' or '' (neither). Said on the setup screen and in the orders (main, 25 Dec: "the briefing must say plainly who has the
   *  harder task and what counts as winning for each side"). The ratios are the planning ones (3 to 1 against a prepared position, 2.5 to 1 against a hasty one, even numbers for a
   *  counter-attack that goes in at once); the rest is what 239 recorded battles gave (ACCEPTANCE.md, "Engagements"). */
  var HARDER = {
    meeting: { who: '', why: 'Neither is dug in. Whoever has the key ground first makes the other come at him over open ground.' },
    assault: { who: 'att', why: 'Men dug in are worth three in the open: it takes three to one where the attack goes in.' },
    hasty: { who: 'att', why: 'It takes two and a half to one where the attack goes in, and more with every minute the others dig.' },
    recon: { who: 'att', why: 'Whoever is seen first is shot at first, and what was seen has to be carried home.' },
    delay: { who: 'def', why: 'Holding is easy for a while. Breaking off under fire is what costs men.' },
    counter: { who: '', why: 'For the first ten minutes even numbers are enough for the attack. After that the men on the position have dug in.' },
    breakthrough: { who: 'att', why: 'It takes three to one on the narrow front, and something left to go through the hole.' },
    ambush: { who: 'def', why: 'The first minute belongs to the ambush. Getting away afterwards does not.' },
    relief: { who: 'att', why: 'The ring expects it, and it has to be broken against the clock.' },
    breakout: { who: 'att', why: 'Every way out is watched, and nobody brings up more men.' },
    crossing: { who: 'att', why: 'It takes three to one, and nobody has cover on the water.' },
    urban: { who: 'att', why: 'Nothing is harder to take than houses: three to one at the least where the attack goes in, and it takes time.' },
    laststand: { who: 'def', why: 'The garrison has nowhere to go and nobody is coming before the time is up.' },
    raid: { who: 'att', why: 'A few men go in against a whole position, and they have to come out again.' },
    armour: { who: 'att', even: 'Neither waits for the other. Whoever sees first and shoots from cover has it.', why: 'The tanks that come on are seen first. The others wait hull-down.' },
  };
  function harder(type, mine, sym) {      // `mine`: this side has the move
    var h = HARDER[type], who = h && (sym ? '' : h.who);
    return !h ? null : { yours: who ? (who === 'att') === !!mine : null, why: sym && h.even ? h.even : h.why };
  }
  /** How the OTHER side wins, as side T is told it. */
  function theirLine(T) {
    var m = M();
    if (!m) return '';
    var r = m.rules, a = T === m.at, k = placeName(m.objectives[0]), c = mins(m.clock), hm = Math.round((r.holdS || 0) / 60 * 10) / 10;
    switch (r.kind) {
      case 'seconds': case 'armour': return 'They win the same way.';
      case 'take': {
        var th = m.objectives.filter(function (o) { return o.own === m.dt; }).length || m.objectives.length;
        return a ? 'They win if you have not done it when the ' + c + ' are up.' : 'They win by holding ' + (r.key ? (r.need > 1 ? k + ' and ' + (r.need - 1) + ' more of the ' : k + ', of the ') : r.need + ' of the ') + th + ' at once for ' + hm + ' minutes.';
      }
      case 'keep': return a ? 'They win if ' + k + ' is still theirs when the ' + c + ' are up.' : 'They win by taking ' + k + ' and holding it for ' + r.holdS + ' seconds.';
      case 'exit': return a ? 'They win if fewer get away.' : 'They win by getting ' + Math.round(r.frac * 100) + '% of their force off the ' + dirName(m, m.at) + ' edge.';
      case 'column': return a ? 'They win by stopping more than half of it' + (r.stay ? '.' : ' and getting away themselves.') : 'They win by getting half the column off the ' + dirName(m, m.at) + ' edge.';
      case 'delay': return a ? 'They win if you have not, and half their force is still in being.' : 'They win by reaching your last position before that, or by catching half your force.';
      case 'recon': return a ? 'They win if you go home without it, or do not go home.' : 'They win by finding two fifths of your position and getting home with it.';
      case 'link': return a ? 'They win if the pocket is still shut, or finished, by then.' : 'They win when the relief has stood with the pocket for a minute.';
      case 'raid': return a ? 'They win if it still stands by then, or if you do not get home.' : 'They win by destroying it and getting half their party home.';
    }
    return '';
  }
  /** The orders for side T: two or three lines, who has the harder task, then how each side wins. */
  function briefing(T) {
    var m = M();
    if (!m || !m.roles[T]) return [];
    var O = ORDERS[m.type], side = T === m.at ? 'att' : 'def', l = (O[side] || O.att).map(function (s) { return fill(s, m, T); });
    var md = A.game.mapDef, b = md && md.brief;
    // on the map's own battle its own orders come first, for the side they were written to
    if (m.hist && b && b.mission && (b.player || 1) === T) l.unshift(b.mission);
    if (m.laid122 && l.length) l[Math.min(1, l.length - 1)] += (m.dark122 && A.game._daylight < 0.5 ? ' It is dark: a man is made out at a third of the distance.' : '') + (T === m.laid122 ? ' Your heavy guns are laid on targets miles away and will not fire on raiders by themselves.' : ' Their heavy guns are laid on targets miles away.');
    var hd = harder(m.type, T === m.at, m.at === 0 || !m.attacker);
    return l.slice(0, 2).concat([(hd.yours == null ? 'Neither side has the harder task. ' : hd.yours ? 'You have the harder task. ' : 'They have the harder task. ') + hd.why + (A.game.waves122 === true && !A.game.campaign ? ' ' + oddsLine(m.type, m.attacker ? m.at : 0, T, onField(A.game), A.game._forceScale) : ''), winLine(T) + ' ' + theirLine(T)]);
  }
  /** How side T wins, in a sentence. */
  function winLine(T) {
    var m = M();
    if (!m) return '';
    var r = m.rules, a = T === m.at, k = placeName(m.objectives[0]), c = mins(m.clock), hm = Math.round((r.holdS || 0) / 60 * 10) / 10;
    switch (r.kind) {
      case 'seconds': return 'You win by holding more of the ground for longer, counted from first contact, when ' + c + ' are up — or by destroying them.';
      case 'take': {
        var th = m.objectives.filter(function (o) { return o.own === m.dt; }).length || m.objectives.length;
        var what = r.key ? (r.need > 1 ? k + ' and ' + (r.need - 1) + ' more of the ' : k + ', of the ') : r.need + ' of the ';
        return a ? 'You win by holding ' + what + th + ' objectives they hold now, all at once, for ' + hm + ' minutes inside ' + c + '.' + (graded(A.game) ? ' Short of that, most of them at the end is a small victory, and a foothold is nobody’s battle.' : '')
          : 'You win if they never have ' + what + th + ' objectives you hold now, all at once, for ' + hm + ' minutes before ' + c + ' are up.' + (graded(A.game) ? ' Most of them in their hands at the end is a small victory for them, a foothold nobody’s battle.' : '');
      }
      case 'keep': return a ? 'You win by taking ' + k + ' and holding it for ' + r.holdS + ' seconds inside ' + c + '.' : 'You win if ' + k + ' is still yours when ' + c + ' are up.';
      case 'exit': return (a ? 'You win by getting ' + Math.round(r.frac * 100) + '% of your force off the ' + dirName(m, m.at) + ' edge inside ' + c + '.'
        : 'You win if fewer than ' + Math.round(r.frac * 100) + '% of them get off the ' + dirName(m, m.at) + ' edge in ' + c + '.') + (graded(A.game) ? ' With half of those out it is nobody’s battle.' : '');
      case 'column': return a ? 'You win by getting half the column off the ' + dirName(m, m.at) + ' edge.' : 'You win by stopping more than half the column' + (r.stay ? ' from the houses you hold. Stay in them: nobody leaves when it is over.' : ' and getting ' + Math.round(r.away * 100) + '% of your own men away.');
      case 'delay': return a ? 'You win by reaching their last position inside ' + c + ', or by catching half their force before it gets away.'
        : 'You win if they have not reached your last position when ' + c + ' are up, with at least half your force still in being.';
      case 'recon': return a ? 'You win by finding two fifths of their position and bringing it back over your own start line inside ' + c + ', with half your force still in being. A vehicle or a headquarters has a wireless and reports from where it is.'
        : 'You win if they go home without having found two fifths of your position — or do not go home.';
      case 'link': return a ? 'You win when the relief has stood with the pocket for a minute, inside ' + c + '.' : 'You win if the pocket is still shut, or finished, when ' + c + ' are up.';
      case 'raid': return a ? 'You win by destroying ' + (r.target ? r.target.label : 'the target') + ' and getting half your force back over the start line inside ' + c + '.'
        : 'You win if ' + (r.target ? r.target.label : 'it') + ' is still standing when ' + c + ' are up, or if the raiders do not get home.';
      case 'armour': return 'You win by destroying ' + Math.round(r.frac * 100) + '% of their armour before they do it to you; when ' + c + ' are up, whoever has knocked out more has it.';
    }
    return '';
  }

  // ---------------------------------------------------------------------------
  // THE SETUP SCREEN'S ROW — the choice lives in `st.mission` = {type, attacker}
  // ---------------------------------------------------------------------------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /** THE STANDARD BATTLE IS NO MISSION AT ALL: `st.mission` null, so the setup screen, the forces and the battle go the way they
   *  go with `game.missions122` off (same Det fingerprints). It is the default everywhere; the fifteen are chosen by hand, and
   *  the setup remembers the choice for the map with the rest of what was set. */
  var STANDARD = { type: 'open', attacker: 0 };
  function choiceOf(st) { return st && st.mission && BY_ID[st.mission.type] ? st.mission : STANDARD; }
  /** WHAT EACH SIDE IS ASKED TO DO, before the battle is built: [the side with the move, the other], or one line for both. The
   *  figures are the rules' own (`winRules`); the briefing gives them again with this map's names (`winLine`). */
  // (in words that read the same behind "You" and behind "They")
  var ASKS = {
    meeting: ['Reach the key ground first, then hold more of the field for longer than the enemy.'],
    assault: ['Take the main objective and more than half of the enemy’s ground, and keep it all at once for 3 minutes.', 'Hold from prepared positions, and win back at once what is lost.'],
    hasty: ['Attack straight off the march, before the enemy has dug in, and keep what is taken for 2½ minutes.', 'Only just halted here: dig, and hold.'],
    recon: ['Find two fifths of the enemy’s position and bring it home, without being drawn into a fight.', 'Stay unseen, or see that the patrols do not get home.'],
    delay: ['Reach the last position, or catch half the force, before it gets away.', 'Fall back from line to line, trade ground for time, and keep half the force.'],
    counter: ['Take back the ground just lost before the enemy can dig in, and keep it for 2 minutes.', 'Hold what has just been taken. Nothing is dug yet.'],
    breakthrough: ['Make a hole on a narrow front and get 30% of the force off the far edge.', 'Stop it in depth: fewer than 30% may get past.'],
    ambush: ['Get half the column through to the far edge.', 'Lie still until the column is in it. Stop more than half of it and get 60% of the men away.'],
    relief: ['Break through to the pocket and stand with it for a minute.', 'Keep the pocket shut until the time is up.'],
    breakout: ['Get a third of the force out through the ring and off the edge.', 'Keep the ring shut.'],
    crossing: ['Get over the water, take the far bank and keep it for 3 minutes.', 'Hold the bank, and hit the crossing while it is on the water.'],
    urban: ['Clear the town house by house: the main objective and more than half the rest, all at once for 3 minutes.', 'Hold the strongpoints, and take back a house as soon as it is lost.'],
    laststand: ['Take the keep and hold it for 90 seconds.', 'Still be in the keep when the time is up.'],
    raid: ['Get in, destroy the target, and bring half the force home.', 'Keep it standing, or see that the raiders do not get home.'],
    armour: ['Knock out 60% of the enemy’s armour before losing as much.'],
  };
  function renderRow(st, game) {
    injectStyles();
    askWaves(game, choiceOf(st));
    var c = choiceOf(st), md = game && game.mapDef, pt = (game && game.playerTeam) || 1, h = '', t = BY_ID[c.type], d = ownOf(md), own = isHist(md, d.type, d.attacker) ? BY_ID[d.type] : null;
    h += '<div class="m122"><div class="m122-h"><span>Kind of battle</span></div><div class="m122-t">';
    h += '<i data-m122="type:open" class="std' + (t ? '' : ' on') + '" title="No orders: both sides fight for the objectives on the clock, as always.">Standard battle</i>';
    TYPES.forEach(function (ty) {
      var his = d.type === ty.id && isHist(md, d.type, d.attacker);
      h += '<i data-m122="type:' + ty.id + '" class="' + (c.type === ty.id ? 'on' : '') + (his ? ' his' : '') + '" title="' + esc(ty.desc + (his ? ' (What happened here.)' : '')) + '">' + esc(ty.short) + '</i>';
    });
    h += '</div>';
    if (t) {
      h += '<div class="m122-s">';
      if (!t.sym) {
        h += '<i data-m122="att:' + pt + '" class="' + (c.attacker === pt ? 'on' : '') + '">' + esc(t.who[0]) + '</i>'
          + '<i data-m122="att:' + (pt === 1 ? 2 : 1) + '" class="' + (c.attacker && c.attacker !== pt ? 'on' : '') + '">' + esc(t.who[1]) + '</i>';
        if (t.sym0) h += '<i data-m122="att:0" class="' + (!c.attacker ? 'on' : '') + '">' + esc(t.who[2]) + '</i>';
      }
      if (waveRatio(t.id) && !(game && game.campaign)) h += '<i data-m122="waves" class="m122-w' + (c.waves === true ? ' on' : '') + '" title="More men follow the first attack, up to four waves three minutes apart, until it is about ' + waveRatio(t.id) + ' to one. Not for a force you picked man by man. New and still being tested.">' + (c.waves === true ? '\u2611' : '\u2610') + ' Attack in waves (in testing)</i>';
      h += '<b>' + esc(t.name) + (isHist(md, c.type, c.attacker) ? '<em>what happened here</em>' : '') + '</b><span>' + esc(t.desc) + '</span></div>';
      var k = ASKS[t.id], me = c.attacker && c.attacker !== pt ? 1 : 0, fs = st.sides && st.sides[pt === 1 ? 2 : 1];
      // (a computer's attack is brought up to its odds, `echelon`, unless its force was chosen here)
      var more = me === 1 && ODDS[t.id] > 1 && !(fs && fs.mode && fs.mode !== 'map');
      h += '<div class="m122-k">' + (k.length < 2 ? '<u>Both sides</u><span>' + esc(k[0]) + '</span>' : '<u>You</u><span>' + esc(k[me]) + '</span><u>They</u><span>' + esc(k[1 - me]) + (more && !(game.waves122 === true && waveRatio(t.id)) ? ' <em>They may come in more men than are listed below.</em>' : '') + '</span>');
      var hd = harder(t.id, !me, k.length < 2 && !c.attacker);
      h += '<u>Harder</u><span>' + (hd.yours == null ? 'For neither. ' : hd.yours ? '<b>For you.</b> ' : '<b>For them.</b> ') + esc(hd.why) + '</span>';
      var od = game && game.waves122 === true ? oddsLine(t.id, c.attacker || 0, pt, onScreen(st, game), game._forceScale) : '';
      h += (od ? '<u>Odds</u><span>' + esc(od) + '</span>' : '') + '</div>';
    } else h += '<div class="m122-s"><b>Standard battle</b><span>No orders: both sides fight for the objectives on the clock, as always. Choose a kind of battle and who attacks, and each side gets a task, its own ground to deploy on and its own way to win.' + (own ? ' <em>Underlined: what happened here (' + esc(own.name.toLowerCase()) + ').</em>' : '') + '</span></div>';
    return h + '</div>';
  }
  /** A click on the setup screen: true when it was ours (the caller renders again). */
  function onSetupClick(el, st, game) {
    var b = el && el.closest ? el.closest('[data-m122]') : null;
    if (!b) return false;
    var c = choiceOf(st), k = String(b.dataset.m122).split(':');
    if (k[0] === 'type') {
      var d = ownOf(game && game.mapDef), t = BY_ID[k[1]];
      if (!t) { st.mission = null; return true; }
      // the same side keeps the move when the engagement changes; the map's own engagement brings its own
      var a = d.type === t.id ? d.attacker : t.sym ? 0 : c.attacker || d.attacker || 1;
      st.mission = { type: t.id, attacker: a };
    } else if (k[0] === 'att') st.mission = { type: c.type, attacker: +k[1] };
    else if (k[0] === 'waves') st.mission = { type: c.type, attacker: c.attacker | 0 };
    if (st.mission && BY_ID[st.mission.type] && waveRatio(st.mission.type) && (k[0] === 'waves') !== (c.waves === true)) st.mission.waves = true;      // (kept when the engagement or the side changes)
    askWaves(game, st.mission);
    return true;
  }
  function injectStyles() {
    if (typeof document === 'undefined' || !document.head || document.getElementById('m122Css')) return;
    var s = document.createElement('style');
    s.id = 'm122Css';
    s.textContent = [
      '.m122{padding:8px 22px 9px;border-bottom:1px solid #22303d;flex:none}',
      '.m122-h{font:10px/1 ui-monospace,Menlo,monospace;letter-spacing:2.4px;text-transform:uppercase;color:#c8a060;margin:2px 0 6px}',
      '.m122-t{display:flex;flex-wrap:wrap;gap:5px}',
      '.m122 i{font:10px/1 ui-monospace,Menlo,monospace;letter-spacing:.4px;font-style:normal;padding:5px 8px;border:1px solid #2f4050;border-radius:4px;color:#9fb3c4;cursor:pointer;user-select:none;flex:none}',
      '.m122 i:hover{border-color:#c8a060;color:#e2c088}',
      '.m122 i.on{border-color:#c8a060;color:#e2c088;background:rgba(200,160,96,.13)}',
      '.m122 i.his{border-bottom:2px solid #c8a060}',
      '.m122-s{display:flex;flex-wrap:wrap;align-items:baseline;gap:7px 8px;margin-top:8px;font-size:12.5px;line-height:1.4;color:#93a7b8}',
      '.m122-s b{color:#e8dcc4;font-size:13.5px}',
      '.m122-s .m122-w{margin:0 10px 0 14px}',      // (a switch, not a third side)
      '.m122-s em{font:9.5px/1 ui-monospace,Menlo,monospace;font-style:normal;color:#c8a060;letter-spacing:.6px;margin-left:8px}',
      '.m122-s span{flex:1 1 320px;min-width:0}',
      '.m122 i.std{margin-right:7px}',
      '#m122Res{position:sticky;bottom:0;background:#0e141b;border-top:1px solid #223040}#sqPanel.sq-fold #m122Res{display:none!important}',
      '.m122-r{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:2px 8px 6px;font-size:10.5px;line-height:1.35;color:#9fb3c4}.m122-r b{color:#e8dcc4}',
      '.m122-r i{font-style:normal;flex:none;padding:3px 8px;border:1px solid #c8a060;border-radius:3px;color:#e2c088;cursor:pointer}.m122-r i:hover{background:rgba(200,160,96,.18)}',
      '.m122-k{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:3px 10px;margin-top:6px;font-size:12px;line-height:1.4;color:#b9c7d3}',
      '.m122-k u{text-decoration:none;color:#c8a060}.m122-k b{font-weight:600;color:#e8dcc4}',
      '.m122-k em,.m122-s span em{font:inherit;font-style:normal;color:#c8a060;margin-left:0;letter-spacing:0}',
      'body.ui117.u7m #bsetup .m122 .m122-t i{padding:5px 6px}body.ui117.u7m #bsetup .m122 .m122-t i.his{box-shadow:inset 0 -3px 0 var(--u7-khaki)}',
      'body.ui117.u7m #bsetup .m122-s span em,body.ui117.u7m #bsetup .m122-k em{font:inherit;color:var(--u7-khaki)}',
      'body.ui117.u7m #bsetup .m122-k{color:var(--u7-text)}body.ui117.u7m #bsetup .m122-k u{color:var(--u7-khaki)}',
    ].join('\n');
    document.head.appendChild(s);
  }

  // ---------------------------------------------------------------------------
  // PLACING A SIDE (`autoDeploy`) — v1: by platoons across the zone; the doctrine of each role follows
  // ---------------------------------------------------------------------------
  function squadsOf(game, T) {
    return (game.squads || []).filter(function (sq) { var m = sq.members || []; for (var i = 0; i < m.length; i++) if (m[i].alive) return m[i].team === T; return false; });
  }
  /** Put a whole squad down in formation round (x, z), facing `face`: DEPLOY's `Deploy122.place` when it is there. */
  function place(game, sq, x, z, o) {
    o = o || {};
    if (window.Deploy122 && window.Deploy122.place) return !!window.Deploy122.place(game, sq, x, z, o);
    var men = (sq.members || []).filter(function (u) { return u.alive; }), face = o.face == null ? 0 : o.face, n = men.length;
    if (!n) return false;
    var c = game.pathfinder.nearestPassable(wc(x), wc(z), 12);
    if (!c) return false;
    x = cc(c.x); z = cc(c.z);
    var fx = Math.sin(face), fz = Math.cos(face), taken = {};
    men.forEach(function (u, i) {
      var row = Math.floor(i / 6), col = (i % 6) - 2.5, sp = u.def && u.def.vehicle ? 7 : 2.6;
      var px = x + (-fz) * col * sp - fx * row * sp, pz = z + fx * col * sp - fz * row * sp;
      var gx = wc(px), gz = wc(pz), put = null;
      for (var r = 0; r < 10 && !put; r++) for (var dz = -r; dz <= r && !put; dz++) for (var dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        var k = (gz + dz) * 4096 + gx + dx;
        if (!taken[k] && passable(game, gx + dx, gz + dz)) { put = { x: gx + dx, z: gz + dz }; taken[k] = 1; break; }
      }
      if (!put) return;
      u.path = []; u.queue = []; u.pathIdx = 0; u.state = 'idle'; u.explicit = false;
      u.pos.x = cc(put.x); u.pos.z = cc(put.z); u.pos.y = game.terrain.heightAt(u.pos.x, u.pos.z);
      if (u.anchor && u.anchor.copy) u.anchor.copy(u.pos);
      u.face = u.targetFace = face;
      if (u.mesh) { u.mesh.position.copy(u.pos); u.mesh.rotation.y = face; }
      if (o.dig && u.def && !u.def.vehicle) { u.dugin = 0.85; u.digT = -1; u.posture = 'defend'; u.hold = true; }
      else if (u.dugin) { u.dugin = 0; if (u._clearDigIn) u._clearDigIn(); }
      if (o.posture) u.posture = o.posture;
    });
    return true;
  }
  /** Which way side T looks, as a facing angle (0 = +z, as `Unit.face`). */
  function faceOf(m, T) { var s = T === m.at ? 1 : -1; return Math.atan2(m.axis.fx * s, m.axis.fz * s); }
  // ---------------------------------------------------------------------------
  // THE BATTLE — what each side has done so far, and who has won
  // ---------------------------------------------------------------------------
  /** Still a fighting man (as `Game._vp116Judge` counts one). */
  function fit(u) { return u.alive && !u.downed && !u.surrendered && !u.crewBailed && !(u.def && u.def.tanker) && u.ccState !== 'routed'; }
  function wt(u) { return u.def && u.def.vehicle ? 4 : 1; }
  /** …and the men and vehicles themselves, one each: a rearguard that has lost its tanks and kept its men has not been caught
   *  (Salerno: given up at 149 s with 43 of 75 men standing, because a vehicle counts four in `power`). */
  function heads(game, T) { var s = 0, U = game.units; for (var i = 0; i < U.length; i++) if (U[i].team === T && fit(U[i])) s++; return s; }
  function power(game, T) { var s = 0, U = game.units; for (var i = 0; i < U.length; i++) if (U[i].team === T && fit(U[i])) s += wt(U[i]); return s; }
  function sOf(m, p) { return (p.x - m.axis.ox) * m.axis.fx + (p.z - m.axis.oz) * m.axis.fz; }
  function tOf(m, p) { return (p.x - m.axis.ox) * m.axis.lx + (p.z - m.axis.oz) * m.axis.lz; }
  function at(m, s, t) { return { x: m.axis.ox + m.axis.fx * s + m.axis.lx * t, z: m.axis.oz + m.axis.fz * s + m.axis.lz * t }; }
  function inRect(r, x, z) { return !!r && x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1; }
  function note(m, game, ev, o) { (m.log || (m.log = [])).push(Object.assign({ t: +(game.battleClock || 0).toFixed(1), ev: ev }, o || {})); }
  function say(game, T, text) { if (game.playerTeam === T && game.ui && game.ui.toast) game.ui.toast(text); }

  /** (`waves122`) AN ATTACK HAS SOMETHING BEHIND IT (main, 26 Dec: "the ratio at the point ... the attacker's second echelon arriving in waves, never more than about 140 men on the big side at one time"). With what the maps give
   *  him, 0.8 to 1.9 to one, the attacker won 5 of 73 recorded battles of these seven kinds: that is not a battle, it is a lesson. The manuals ask for three to one where a prepared position or a town is attacked, two to one where it
   *  is a hasty one or a ring with its back turned; the men come up by the company, not all at once (FM 7-20: the reserve; Gefechtsgliederung in der Tiefe). So whoever attacks, player or computer, is brought up to RATIO times what
   *  the defender began with, in up to three or four waves out of the sections he began with: the first at FIRST, each EVERY seconds after the last, at the back of his own ground and out of sight, as long as there are no more than
   *  FIELD men of his on the field. No more than MOST times his own first strength, none after END of the clock, none for a force somebody picked by hand (`_chosen122`, battlesetup.js: "no more and no less"), none in a campaign, whose
   *  men are counted. It is not a reinforcement of the computer's: it is the attack the orders tell of, and what the setup screen used to put on the field in the first minute. THE PLAYER'S WAVES ARE HIS: announced a minute ahead with the
   *  place, in the roll as his reserve (`reserveRow`), and if he holds them back they wait at the edge until he orders them (`holdBack`).
   *  With three to one the attacker won nearly everything he was given time for; these numbers, set by sixty-four battles, leave it open (attacker 55 %, 31 % without). */
  var WAVE = { RATIO: { assault: 2.1, urban: 2.1, crossing: 3, breakthrough: 2.1, hasty: 1.6, relief: 2.2, breakout: 1.6, laststand: 1.4 }, FIELD: 140, FIRST: 180, EVERY: 180, MIN: 24, MAX: 60, MOST: 2, END: 0.6, SAY: 60 };
  function waveRatio(type) { return WAVE.RATIO[type] || 0; }
  /** What follows an attack of strength `a` on one of `d` (a man 1, a vehicle 4): { all, n, size }, or null. */
  function wavesFor(type, a, d, big) {
    var k = waveRatio(type), want = Math.round(Math.min(d * k, a * (1 + WAVE.MOST)) - a), sc = big || 1;
    if (!k || !(a > 0) || !(d > 0) || want < 8) return null;
    var n = Math.max(1, Math.round(want / clamp(want / 3, WAVE.MIN * sc, WAVE.MAX * sc)));
    return { all: want, n: n, size: want / n };
  }
  /** (26 Dec) THE PLAYER MAY ASK FOR THE WAVES. They met every mark of their sixty-four battles but one, what they cost to compute, so they are not the rule; on the setup screen an attack can be fought with them, marked as what it is,
   *  in testing (the user, 25 Dec: "don't hide them it's fine to keep testing but I'd like them to be accesible in the meantime"). The three rules of the package go on for that battle, and off with the next one. */
  var WAVY = ['waves122', 'startLine122', 'mainEffort122'];
  function askWaves(game, mi) {
    var on = !!(game && mi && mi.waves === true && waveRatio(mi.type) && !game.campaign);
    if (!game || on === !!game._asked122) return;
    WAVY.forEach(function (k) { if (on) game[k] = true; else delete game[k]; });
    game._asked122 = on;
  }
  /** A LAST STAND IS FOUGHT FROM THE HOUSES, AND TAKEN HOUSE BY HOUSE (round 122, main, `game.siege122`). Five rules written for it had to pass or fall as rules of every battle; here they
   *  belong to this one kind: the garrison keeps its houses and does not run to every noise (`garrison122`), goes to the cellar under shells (`cellar122`), and whoever attacks shells a held
   *  house before he rushes it, comes by the backs, and stops a rush that costs too much (`shellFirst122`, `wayIn122`, `breakOff122`). At Arnhem without them 73 of 90 of the garrison's dead lay
   *  in the street, and the bridge was lost in eight minutes of sixty. Set for this battle, taken back with the next. */
  var SIEGE = ['garrison122', 'cellar122', 'shellFirst122', 'wayIn122', 'breakOff122'];
  function askSiege(game, type) {
    var on = !!(game && game.siege122 === true && type === 'laststand');
    if (!game || on === !!game._siege122) return;
    SIEGE.forEach(function (k) { if (on) game[k] = true; else delete game[k]; });
    game._siege122 = on;
  }
  function coming(game, st, now) { return !!(st.wave && st.wave.left >= 4 && now < (game.battleDuration || 1800) * WAVE.END); }
  function nth(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }
  function whereOf(p) { return 'at the ' + CARDINAL[((Math.round(Math.atan2(p.z, p.x) / (Math.PI / 4)) % 8) + 8) % 8] + ' edge'; }      // (north is -z)
  /** A SECOND ECHELON COMES ON AT STRENGTH. Where a map gives its own men, rifle sections stand at two to seven of them, and copied as they stand they may take no house
   *  (`assaulter`) and wait behind the platoon. A rifle section under eight men is filled up with its own riflemen; every one of them comes out of the strength of the
   *  wave, so there are fewer sections and no more men. */
  function atStrength(q, L) {
    var ri = L.filter(function (u) { return riflesIn({ live: [u] }) > 0; }), n = 0;
    if (ri.length >= 2) while (q.types.length < 8) { q.types.push(ri[n++ % ri.length].type); q.str++; }
    return q;
  }
  function waveOrder(game, m, T) {      // two rifle sections, a troop, a section of heavy weapons, and round again: what the attack is made of
    var R = [], V = [], O = [], out = [];
    squadsOf(game, T).forEach(function (sq) {
      var L = sq.members.filter(function (u) { return u.alive; }), k = kindOf(sq);
      var w = sq.arm122, other = !!w && w !== 'infantry' && w !== 'engineers';      // (the order of battle's own word: a machine-gun section is one gun and five men with rifles)
      if (!L.length || w === 'hq' || L.some(function (u) { return u.def.towed || u.def.kind === 'atgun' || u.def.kind === 'artillery' || u.def.kind === 'mortar'; }) || (L.length <= 6 && L.some(function (u) { return u.def.kind === 'officer'; }) && k !== 'armour')) return;
      if (L.some(function (u) { return u.def.vehicle; })) { if (m.type === 'crossing') return; V.push(sq); } else if (other || k === 'mg' || k === 'gun' || k === 'at' || (L.length < 5 && riflesIn({ live: L }) < 2)) O.push(sq); else R.push(sq);
    });
    if (!R.length) R = O.splice(0, O.length);
    var pack = function (sq) { var L = sq.members.filter(function (u) { return u.alive; }); var q = { make: sq.constructor, types: L.map(function (u) { return u.type; }), str: sqPower(sq), group: sq.group, vet: sq.vet, name: sq.name, of: sq.formationName || null, arm: sq.arm122 }; return R.indexOf(sq) >= 0 ? atStrength(q, L) : q; };
    for (var i = 0, v = 0, o = 0; i < R.length; i += 2) { out.push(pack(R[i])); if (R[i + 1]) out.push(pack(R[i + 1])); if (v < V.length) out.push(pack(V[v++])); if (o < O.length) out.push(pack(O[o++])); }
    if (!R.length) V.concat(O).forEach(function (sq) { out.push(pack(sq)); });
    return out;
  }
  /** Where a wave comes on: at the back of its own ground, out of his sight, behind the main effort. */
  function comesOn(game, m, T, fine) {
    var N9 = fine ? 24 : 6, best = null, bs = -1e9, k = m.objectives[0], kt = k ? clamp(tOf(m, k), -half() * 0.6, half() * 0.6) : 0, sg = T === m.at ? 1 : -1, foe = game.units.filter(function (u) { return u.alive && u.team !== T; });
    (m.zones[T] || []).forEach(function (r) {
      if (r.part === 'pocket' && m.type !== 'breakout') return;      // (whoever is relieved gets nobody; whoever breaks out goes group after group, out of the pocket)
      for (var a = 0; a < N9; a++) for (var b = 0; b < N9; b++) {
        var x = r.x0 + (r.x1 - r.x0) * (a + 0.5) / N9, z = r.z0 + (r.z1 - r.z0) * (b + 0.5) / N9, near9 = 1e9;
        if (!passable(game, wc(x), wc(z))) continue;
        foe.forEach(function (u) { near9 = Math.min(near9, hyp(u.pos.x - x, u.pos.z - z)); });
        var s9 = hidden(game, m, T, x, z) * 2 - (near9 < 60 ? 4 : 0) - (game.startLine122 === true && m.startUp ? Math.abs(sOf(m, { x: x, z: z }) - (m.front.a - START.WAVE)) : sg * sOf(m, { x: x, z: z })) * 0.012 - Math.abs(tOf(m, { x: x, z: z }) - kt) * 0.006;
        if (s9 > bs) { bs = s9; best = { x: x, z: z }; }
      }
    });
    return best || (fine ? null : comesOn(game, m, T, true));      // (a strip of bank between two marshes slips through a coarse net)
  }
  function bringUp(game, m, st, now) {
    var a = m.at, W = st.wave, sc = game._forceScale || 1, mine = a === game.playerTeam;
    if (W === null || !a || game.campaign) return;
    if (!W) {
      st.wave = null;
      var p = game._chosen122 && game._chosen122[a] ? null : wavesFor(m.type, st.str0[a], st.str0[m.dt], sc), src = p ? waveOrder(game, m, a) : [];
      if (!src.length) return;
      st.wave = Object.assign(p, { left: p.all, up: 0, sent: 0, next: WAVE.FIRST, src: src, i: 0, goal: 0, part: 0, men: 0, veh: 0, k: 0, at: null, ring: null, mine: [] });
      note(m, game, 'second echelon', { str: p.all, waves: p.n, began: st.str0[a], against: st.str0[m.dt] });
      return;
    }
    if (mine) reserveRow(game, m, st, now);
    if (!coming(game, st, now)) { if (!W.over && W.left >= 4) { W.over = 1; note(m, game, 'no more waves', { left: Math.round(W.left) }); } return; }
    if (!W.at && now >= W.next - WAVE.SAY) {
      W.at = comesOn(game, m, a);
      if (!W.at) { note(m, game, 'no place for a wave', { left: Math.round(W.left) }); W.left = 0; return; }
      W.ring = { x: W.at.x, z: W.at.z, n: W.up + 2, t: now };
      say(game, a, '⏱ Your ' + nth(W.up + 2) + ' wave is up in a minute, ' + whereOf(W.at) + ' (ring on the map)');
    }
    if (now < W.next || st.hold) return;
    // a section every half second at most: nobody notices forty men being made. A wave waits until there is room for the better part of it
    var men = heads(game, a), room = WAVE.FIELD * sc - men, s0 = null, i, G = A.grid(), us = [];
    if (!W.goal) { if (room < Math.min(W.left, W.size) * 0.6) return; W.goal = Math.min(W.left, W.size); }
    for (i = 0; i < W.src.length && !s0; i++) { var q = W.src[(W.i + i) % W.src.length]; if (q.str <= (W.goal - W.part) * 1.5 + 2 && q.types.length <= room) { s0 = q; W.i += i; } }
    if (s0) {
      var gx = wc(W.at.x), gz = wc(W.at.z);
      s0.types.forEach(function (ty) {
        for (var r = 0; r < 26; r++) for (var c = 0; c < Math.max(1, r * 6); c++) {
          var an = c / Math.max(1, r * 6) * 6.2832, x = Math.round(gx + Math.cos(an) * r * 1.6), z = Math.round(gz + Math.sin(an) * r * 1.6);
          if (x < 2 || z < 2 || x > G - 3 || z > G - 3 || !passable(game, x, z) || game.unitAtCell(x, z) || !inZone(a, cc(x), cc(z))) continue;
          var u = game.addUnit(x, z, a, ty); if (u) { u._wave122 = W.up + 1; us.push(u); }
          return;
        }
      });
      W.i++;
      if (us.length) {
        var sq = new s0.make(game, us), str = us.reduce(function (n, u) { return n + wt(u); }, 0), P = 90 + W.up;
        if (sq.ccInit) sq.ccInit();
        // (all four, or `Toe122.groups` puts every section of his side into new platoons in the middle of the battle)
        sq.group = s0.group; sq.vet = s0.vet; sq.name = s0.name; sq.arm122 = s0.arm; sq.platoon = P; sq.platoonName = nth(W.up + 2) + ' wave'; sq.formationName = s0.of || 'Reserve'; sq.uid = 'T' + a + '-' + P + '-' + (++W.k); sq.initial = us.length; sq.wave122 = W.up + 1;
        if (game.squads.indexOf(sq) < 0) game.squads.push(sq);
        W.left -= str; W.part += str; st.str0[a] += str; st.heads0[a] = (st.heads0[a] || 0) + us.length;
        us.forEach(function (u) { if (u.def.vehicle) { W.veh++; if (st.veh0[a] != null) st.veh0[a]++; } else W.men++; });
        if (mine) { W.mine = W.mine.concat(us); if (m.holdBack || !game.autoCommand) waitThere(game, us); }
      }
    }
    if (s0 && us.length && W.part < W.goal - 3 && W.left >= 4) return;      // more of this one in half a second
    if (!W.part) { W.left = 0; return; }                              // nothing that fits, or no ground to stand on: that was all
    W.up++; W.sent += W.men + W.veh; if (W.left < 8) W.left = 0;
    note(m, game, 'wave', { n: W.up, men: W.men, veh: W.veh, left: Math.round(W.left), field: heads(game, a), x: +W.at.x.toFixed(0), z: +W.at.z.toFixed(0) });
    say(game, a, '▶ Your ' + nth(W.up + 1) + ' wave is up ' + whereOf(W.at) + ': ' + men9(W.men, W.veh) + (m.holdBack ? '. They wait for you' : ''));
    W.next = now + WAVE.EVERY; W.goal = 0; W.part = 0; W.men = 0; W.veh = 0; W.at = null; if (W.ring) W.ring.t = now;
  }
  function men9(h, v) { return h + (h === 1 ? ' man' : ' men') + (v ? ' and ' + v + (v === 1 ? ' vehicle' : ' vehicles') : ''); }
  /** An order of the player's own, as the game keeps them (`Unit._pOrdLive`: standing, until he gives another or hands them back to Auto): stay where you are. */
  function waitThere(game, us) { var o = { k: 'hold', t: game.time, tgt: null, men: us.slice(), m122w: true }; us.forEach(function (u) { u._pOrd = o; u._pOrdOffT = 0; u._lastOrderT = game.time; }); }
  function atEdge(W) { return W ? W.mine.filter(function (u) { return u.alive && u._pOrd && u._pOrd.m122w; }) : []; }
  /** HOLD THEM BACK, or send them in: the button in the roll. Whoever waits at the edge waits until he is ordered or sent. */
  function holdBack(on) {
    var g = A && A.game, m = M(), st = m && m.st, W = st && st.wave;
    if (!W || m.at !== g.playerTeam) return false;
    m.holdBack = on == null ? !m.holdBack : !!on;
    if (!m.holdBack) {
      atEdge(W).forEach(function (u) { u._pOrd = null; u._lastOrderT = -99; u.explicit = false; });
      say(g, m.at, g.autoCommand ? '▶ Your reserve goes in with the attack' : 'Auto is off: your reserve waits for your order');
    } else say(g, m.at, 'Your reserve waits at the edge until you send it');
    note(m, g, m.holdBack ? 'reserve held' : 'reserve sent');
    reserveRow(g, m, st, g.battleClock || 0);
    return true;
  }
  /** His reserve in the roll (`#sqPanel`, the order of battle): what is still to come, when and where, and who waits at the edge. An element of this module's own under the list of the sections. */
  function reserveRow(game, m, st, now) {
    if (typeof document === 'undefined' || !document.getElementById) return;
    var P = document.getElementById('sqPanel'), el = document.getElementById('m122Res'), W = st && st.wave, on = W && !game.battleOver && m.at === game.playerTeam, w = on ? atEdge(W) : [], more = on && coming(game, st, now);
    if (!P || !on || (!more && !w.length)) { if (el) el.style.display = 'none'; return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'm122Res'; P.appendChild(el);
      el.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('[data-m122w]')) holdBack(); e.stopPropagation(); });
    }
    var t = Math.max(0, Math.ceil(W.next - now)), n = Math.max(1, Math.round(W.left / W.size)), h = '<div class="sq-pl">Reserve</div><div class="m122-r"><span>';
    if (more) h += '<b>' + nth(W.up + 2) + ' wave</b> ' + (t ? 'in ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') : 'as soon as there is room for it') + ', about ' + Math.round(Math.min(W.left, W.size)) + (W.at ? ' ' + whereOf(W.at) : '') + (n > 1 ? '; ' + (n - 1) + ' more after it' : '') + '. ';
    if (w.length) h += w.length + ' wait at the edge. ';
    h += '</span><i data-m122w="1" title="' + (m.holdBack ? 'They go in with the attack (Auto), or wait for your order if Auto is off' : 'They stay at the edge, under your command, until you order them or send them in') + '">' + (m.holdBack || w.length ? 'Send in' : 'Hold back') + '</i></div>';
    if (el._h !== h) { el._h = h; el.innerHTML = h; }
    el.style.display = '';
  }
  // What a kind of battle asks of the side that moves, to call the odds by: the planning ratios, and what the recorded battles gave where nobody follows in waves
  var FAIR = { counter: 1.7, delay: 1.8, ambush: 1.1, recon: 1.3, raid: 1, meeting: 1, armour: 1 };      // (a kind with waves: what they bring it up to, WAVE.RATIO, set so that either side can win)
  /** THE ODDS, SAID PLAINLY (main, 26 Dec: "You attack with 60 against 70: hard"). `s`: { 1: { men, veh, picked }, 2: ... }, `at` the side with the move or 0. */
  function oddsLine(type, at, T, s, big) {
    var foe = T === 1 ? 2 : 1, w = function (x) { return x.men + 4 * x.veh; }, D = at === 1 ? 2 : 1;
    if (!s || !s[1] || !s[2] || !w(s[1]) || !w(s[2])) return '';
    var p = !at || s[at].picked ? null : wavesFor(type, w(s[at]), w(s[D]), big), q = at ? (w(s[at]) + (p ? p.all : 0)) / w(s[D]) / (waveRatio(type) || FAIR[type] || 1) : w(s[T]) / w(s[foe]);
    if (at && T !== at) q = 1 / q;
    var word = q >= 1.35 ? 'in your favour' : q >= 0.75 ? 'even' : q >= 0.35 ? 'hard' : 'very hard', X = function (x) { return men9(x.men, x.veh); };
    var more = p ? ' and ' + (p.n === 1 ? 'one more wave' : WORDS[p.n].toLowerCase() + ' more waves') + ' of about ' + Math.round(p.size) : '';
    var none = p || !at || !waveRatio(type) ? '' : s[at].picked ? ' No waves follow a force picked by hand.' : ' No waves follow: ' + (T === at ? 'you are' : 'they are') + ' already strong enough.';
    return (!at ? 'You have ' + X(s[T]) + ' against ' + X(s[foe]) : T === at ? 'You attack with ' + X(s[T]) + more + ' against ' + X(s[foe]) : 'They attack with ' + X(s[foe]) + more + ' against your ' + X(s[T])) + ': ' + word + '.' + none;
  }
  function onField(game) { var o = { 1: { men: 0, veh: 0 }, 2: { men: 0, veh: 0 } }, c = game._chosen122; game.units.forEach(function (u) { if (o[u.team] && fit(u)) o[u.team][u.def.vehicle ? 'veh' : 'men']++; }); [1, 2].forEach(function (T) { o[T].picked = !!(c && c[T]); }); return o; }
  function onScreen(st, game) {      // the same off the setup screen's lists
    var B = typeof window !== 'undefined' && window.BattleSetup;
    if (!B || !B.weighSide || !B.handPicked || !st || !st.sides || !st.sides[1] || !st.sides[2]) return null;
    try { var o = {}; [1, 2].forEach(function (T) { if (st.sides[T].mode === 'map') { o[T] = onField(game)[T]; o[T].picked = false; return; }      // (the map's own men are those that stand there: the screen's own count, off the map's lists, was 61 for 87 at Stalingrad)
        var h = B.headsSide(game, st, T), v = Math.max(0, Math.round((B.weighSide(game, st, T) - h) / 3)); o[T] = { men: h - v, veh: v, picked: B.handPicked(st, T) }; }); return o; } catch (e) { return null; }
  }
  function begin(game, m) {
    var st = m.st = { last: game.battleClock || 0, str0: { 1: power(game, 1), 2: power(game, 2) }, heads0: { 1: heads(game, 1), 2: heads(game, 2) }, veh0: { 1: 0, 2: 0 }, out: { 1: 0, 2: 0 }, outN: { 1: 0, 2: 0 }, hold: 0, past: 0, link: 0, seen: [], sprung: null, done: null };
    game.units.forEach(function (u) { if (fit(u) && u.def.vehicle && st.veh0[u.team] != null) st.veh0[u.team]++; });
    // the side a reconnaissance is looking at, element by element
    st.els = squadsOf(game, m.dt).map(function (sq) { return { sq: sq, kind: kindOf(sq), seenT: null, by: null, back: false }; });
    if (m.rules.kind === 'raid') { pickTarget(game, m); raidClock(game, m); rest(game, m); }
    if (m.pocket) squadsOf(game, m.at).forEach(function (sq) { var c = sq.centroid ? sq.centroid() : null; if (c) sq._m122g = hyp(c.x - m.pocket.x, c.z - m.pocket.z) < m.pocket.r + 8; });
    if (m.type === 'breakthrough' || m.type === 'breakout') m.rules.exitN = Math.ceil(st.str0[m.at] * m.rules.frac);
    note(m, game, 'begin', { str: [st.str0[1], st.str0[2]] });
  }

  /** WHAT A RAID IS FOR: the guns the map's own orders name, else the defender's guns, else his headquarters. */
  function pickTarget(game, m) {
    if (m.rules.target) return m.rules.target;
    var D = m.dt, us = game.units.filter(function (u) { return u.alive && u.team === D; }), md = game.mapDef || {}, named = null;
    [].concat(md.win || []).forEach(function (c) { if (c.kind === 'destroy' && c.types) named = c.types; });
    var pool = named ? us.filter(function (u) { return named.indexOf(u.type) >= 0; }) : [], label = 'the guns';
    if (!pool.length) pool = us.filter(function (u) { return u.def.kind === 'artillery'; });
    if (!pool.length) { pool = us.filter(function (u) { return u.def.kind === 'atgun'; }); label = pool.length === 1 ? 'the anti-tank gun' : 'the anti-tank guns'; }
    if (!pool.length) { pool = us.filter(function (u) { return u.def.kind === 'mortar'; }); label = 'the mortars'; }
    if (!pool.length) { pool = us.filter(function (u) { return u.def.kind === 'officer' || u.def.aura; }); label = 'their headquarters'; }
    if (!pool.length) { pool = us.slice(0, 1); label = 'their headquarters'; }
    if (pool.length === 1 && label === 'the guns') label = 'the gun';
    var x = 0, z = 0;
    // the thickest of them: one place, not everything of that kind on the field
    var best = null, bn = -1;
    pool.forEach(function (u) { var n = pool.filter(function (v) { return hyp(u.pos.x - v.pos.x, u.pos.z - v.pos.z) < 45; }).length; if (n > bn) { bn = n; best = u; } });
    if (best && !named) pool = pool.filter(function (v) { return hyp(best.pos.x - v.pos.x, best.pos.z - v.pos.z) < 45; });
    pool.forEach(function (u) { x += u.pos.x; z += u.pos.z; });
    var t = { units: pool, n: pool.length, label: label, x: x / Math.max(1, pool.length), z: z / Math.max(1, pool.length) };
    if (pool.length) m.rules.target = t;
    return t;
  }
  function targetLeft(m) { var t = m.rules.target; return t ? t.units.filter(function (u) { return u.alive && !u.crewBailed && u.team === m.dt; }).length : 0; }

  /** Men and vehicles that have reached the edge they were sent to leave by are off the field: they got away. */
  function exits(game, m, st) {
    [1, 2].forEach(function (T) {
      var r = m.exits[T], role = m.roles[T];
      if (!r) return;
      var leaves = role === 'column' || role === 'breakout' || (role === 'attack' && m.type === 'breakthrough');
      if (!leaves && !(role === 'delay' && st.evac)) return;
      game.units.slice().forEach(function (u) {
        if (u.team !== T || !fit(u) || u.embarkedIn || !inRect(r, u.pos.x, u.pos.z)) return;
        if (!leaves && !(u.squad && u.squad._m122 && u.squad._m122.evac)) return;
        var n = wt(u) + (u.def.capacity && game._ridersOf ? game._ridersOf(u) : 0);
        st.out[T] += n; st.outN[T]++;
        if (st.outN[T] === 1 || st.outN[T] % 8 === 0) { note(m, game, 'out', { team: T, str: st.out[T] }); say(game, T, '→ ' + st.outN[T] + ' away. Keep them coming.'); }
        game.removeUnit(u); u.alive = false;      // off the field: nobody goes on aiming at the place he left by
      });
    });
  }

  /** Which of the other side's elements a reconnaissance has seen, by whom, and whether that patrol is back with it. A
   *  headquarters or a vehicle has a wireless and reports from where it is. */
  // units: what a man with field glasses can put a name and a number to — 420 m on a big field, nearer on a small one,
  // where the start lines themselves are inside it
  function identify(m) { return clamp(m.front.gap * 0.45, 45, 105); }
  function sightings(game, m, st) {
    var A0 = m.at, now = game.time, us = null;
    st.els.forEach(function (e) {
      if (e.back) return;
      if (e.seenT == null) {
        var seen = null;
        (e.sq.members || []).forEach(function (u) {
          if (seen || !u.alive || u.team !== m.dt) return;
          var c = u._contactT && u._contactT[A0], p = game.playerTeam === A0 ? u._seenT : null;
          if ((c != null && now - c < 2.2) || (p != null && now - p < 1.5)) seen = u;
        });
        if (!seen) return;
        us = us || game.units.filter(function (u) { return u.team === A0 && fit(u); });
        var b = null, bd = 1e9;
        us.forEach(function (u) { var d = hyp(u.pos.x - seen.pos.x, u.pos.z - seen.pos.z); if (d < bd) { bd = d; b = u; } });
        if (!b || bd > identify(m) * (b.path && b.path.length ? 1 : 1.5) || inZone(A0, b.pos.x, b.pos.z)) return;      // a flash on a hillside is not a report
        e.seenT = game.battleClock || 0; e.by = b.squad; e.wireless = !!(b.def.vehicle || b.def.aura || b.def.kind === 'officer');
        note(m, game, 'seen', { kind: e.kind, wireless: e.wireless });
        say(game, A0, '👁 ' + (e.kind === 'armour' ? 'Armour' : e.kind === 'gun' ? 'An anti-tank gun' : e.kind === 'mortar' ? 'Mortars' : e.kind === 'mg' ? 'A machine-gun post' : 'Infantry') + ' found' + (e.wireless ? ' — reporting it.' : ' — bring it back.'));
        return;
      }
      var home = false;
      if (e.wireless) { if ((game.battleClock || 0) - e.seenT > 40 && ((e.by && e.by.members) || []).some(function (u) { return u.team === A0 && fit(u); })) { e.back = true; note(m, game, 'reported', { kind: e.kind, wireless: true }); } return; }
      ((e.by && e.by.members) || []).forEach(function (u) { if (!home && u.team === A0 && fit(u) && inZone(A0, u.pos.x, u.pos.z)) home = true; });
      if (home) { e.back = true; note(m, game, 'reported', { kind: e.kind }); }
    });
  }

  /** NOBODY IS BEATEN BY HIS OWN LOSSES ALONE, while there is hardly anybody left to beat him. Every verdict that counts what a side has left
   *  asks this too (Stalingrad, the storm groups, seed 7: thirty men in the house they came for, one German left, and the battle ended "the
   *  attack is spent" because thirty of seventy-seven is under two fifths). An attack is as good as unopposed at two to one; a defence,
   *  which only has to stay, when it is the stronger. (With those of his who are off the field and away.) */
  function unopposed(game, m, T) { var E = T === 1 ? 2 : 1, own = power(game, T) + ((m.st && m.st.out && m.st.out[T]) || 0), his = power(game, E); return own > 0 && (T === m.at ? own >= 2 * his : own > his); }
  /** Does the attack hold what it came for: the key objective, or most of those that were his? */
  function hasGround(game, m) {
    var L = m.objectives.filter(function (o) { return o.kind === 'flag' && o.own === m.dt && game.victoryPoints[o.i]; }), got = L.filter(function (o) { return game.victoryPoints[o.i].owner === m.at; });
    return got.length * 2 > L.length || got.some(function (o) { return o.key || o === m.objectives[0]; });
  }
  /** (`grade122`) WHAT THE ATTACK HAS WHEN IT ENDS IS WORTH SOMETHING (main, 25 Dec: "scoring that pays for a foothold and for ground taken, not only for all places"). Of 103 attacks that
   *  did not win, 23 held two or more of his places at the end, three of them the very one they came for, and every one was a defeat like the ones that took nothing. The key place counts double.
   *  Three fifths of what the order asked for, by a force that is still one: part of the task is done, and it is the attacker's. The key place alone or two others (one, if he was sent for no more than two): a
   *  foothold, and nobody's battle, as in the campaign (`Op122.FOOT`). Less is a defeat. A battle OF a campaign is left to the campaign: it counts the ground on its own scale, and would read a part as the whole
   *  (`tally`, oplive122.js: five of seven for whoever "won" as the attacker). */
  function graded(game) { return game.grade122 === true && !game.campaign; }
  function partOf(game, m, st, lead) {
    if (!graded(game)) return null;
    var r = m.rules, k = m.objectives[0], h = 0, n = 0, key = false;
    m.objectives.forEach(function (o) { var v = o.kind === 'flag' && o.own === m.dt && game.victoryPoints[o.i]; if (!v || v.owner !== m.at) return; n++; if (o === k) key = true; h += o === k ? 2 : 1; });
    var f = h / Math.max(1, r.need + (r.key ? 1 : 0)), whole = st.str0[m.at] > 0 && (power(game, m.at) + st.out[m.at]) / st.str0[m.at] >= 0.4, what = (key ? placeName(k) + (n > 1 ? ' and ' + (n - 1) + ' more' : '') : n + (n === 1 ? ' place' : ' places')) + ' of what it was sent for';
    if (f >= 0.6 && whole) return { team: m.at, how: 'partial', text: lead + 'The attack has ' + what + '. Not all of it, but it stays, and it goes on from there.' };
    if (key || n >= (r.need > 2 ? 2 : 1)) return { team: 0, how: 'foothold', text: lead + 'The attack has a foothold: ' + what + '. Neither side has what it wanted.' };
    return null;
  }
  // --- the verdicts: each returns null while the battle goes on, else { team, how, text }
  function timeUp(game) { return game.battleDuration > 0 && (game.battleClock || 0) >= game.battleDuration; }
  function flagsOf(game, m, f) { var n = 0; m.objectives.forEach(function (o) { if (o.kind !== 'flag') return; var v = game.victoryPoints[o.i]; if (v && f(o, v)) n++; }); return n; }
  var JUDGE = {
    take: function (game, m, st, dt) {
      var a = m.at, r = m.rules, any = flagsOf(game, m, function (o) { return o.own === m.dt; }) > 0;
      var got = flagsOf(game, m, function (o, v) { return (!any || o.own === m.dt) && v.owner === a; }), k = m.objectives[0], kv = k && game.victoryPoints[k.i];
      var ok = got >= r.need && (!r.key || (kv && kv.owner === a));
      st.got = got;
      if (ok && !st.hold) { note(m, game, 'taken', { got: got }); say(game, a, '⚑ The ground is yours. Hold it.'); say(game, m.dt, '⚠ They have the ground they came for. Throw them off it.'); }
      st.hold = ok ? st.hold + dt : 0;
      if (st.hold >= r.holdS) return { team: a, how: 'taken', text: placeName(k) + ' is taken and held. The position has fallen.' };
      if (timeUp(game)) return partOf(game, m, st, 'Time. ') || (ok ? { team: 0, how: 'contested', text: 'Time. They are on the ground but have not made it theirs.' } : { team: m.dt, how: 'held', text: got ? 'Time. The attack took ' + got + ' of what it was sent for and no more. The position holds.' : 'Time. The position holds.' });
      return null;
    },
    keep: function (game, m, st, dt) {
      var k = m.objectives[0], v = k && game.victoryPoints[k.i], lost = !!v && v.owner === m.at;
      st.hold = lost ? st.hold + dt : 0;
      if (st.hold >= m.rules.holdS) return { team: m.at, how: 'taken', text: placeName(k) + ' is lost, and the garrison with it.' };
      if (timeUp(game)) return lost ? { team: 0, how: 'contested', text: 'Time. The relief finds them fighting for ' + placeName(k) + '.' } : { team: m.dt, how: 'relieved', text: 'The relief is through, and ' + placeName(k) + ' is still held.' };
      return null;
    },
    exit: function (game, m, st) {
      var a = m.at, need = m.rules.exitN || Math.ceil(st.str0[a] * m.rules.frac), left = power(game, a) + st.out[a];
      if (left < need && unopposed(game, m, a)) need = Math.max(1, Math.floor(left * 0.8));      // too few for the order, and nobody to stop them
      if (st.out[a] >= need) return { team: a, how: 'away', text: m.type === 'breakout' ? st.outN[a] + ' got out. The ring did not hold them.' : 'Through. ' + st.outN[a] + ' men and vehicles are off the field and going.' };
      if (left < need) return { team: m.dt, how: 'stopped', text: m.type === 'breakout' ? 'The breakout is finished. ' + st.outN[a] + ' got away.' : 'The attack has nothing left to go through the hole with.' };
      if (timeUp(game) && graded(game) && st.out[a] >= need * 0.5) return { team: 0, how: 'partial', text: 'Time. ' + st.outN[a] + ' of them got through: half of what was asked for, and too many for the other side.' };
      if (timeUp(game)) return { team: m.dt, how: 'held', text: 'Time. ' + st.outN[a] + ' of them got through. Not enough.' };
      return null;
    },
    column: function (game, m, st) {
      var a = m.at, d = m.dt, need = Math.ceil(st.str0[a] * m.rules.frac), left = power(game, a) + st.out[a], own = power(game, d) + st.out[d];
      if (st.out[a] >= need) return { team: a, how: 'through', text: 'The column is through. ' + st.outN[a] + ' men and vehicles made it off the road.' };
      if (left < need && unopposed(game, m, a)) need = Math.max(1, Math.floor(left * 0.8));
      // …AND A COLUMN THAT STANDS IS STOPPED, whatever is left of it: the computer's, sprung, nobody in it moving or with a target for ninety seconds
      if (st.sprung && !st.broken && a !== game.playerTeam) {
        var cx = 0, cz = 0, cn = 0, busy = false, tn = game.battleClock || 0;
        game.units.forEach(function (u) { if (u.team !== a || !fit(u)) return; cx += u.pos.x; cz += u.pos.z; cn++; if (u.target && u.target.alive) busy = true; });
        cx /= cn || 1; cz /= cn || 1;
        if (!st.halt || busy || hyp(cx - st.halt.x, cz - st.halt.z) > 5) st.halt = { x: cx, z: cz, t: tn };
        else if (cn && tn - st.halt.t > 90) need = left + 1;
      }
      var stay = !!m.rules.stay;
      if (left < need && !st.broken) { st.broken = game.battleClock || 0; note(m, game, 'column stopped', { left: left }); say(game, d, stay ? '✹ The column is stopped. Stay in the houses.' : '✹ The column is stopped. Get away from the road.'); }
      if (stay && st.broken && (game.battleClock || 0) - st.broken > 30) return { team: d, how: 'ambush', text: 'The column is stopped on the road, and the houses are still ours.' };
      var want = st.str0[d] * (stay ? 0.3 : m.rules.away), off = 0;
      if (own < want && !(unopposed(game, m, d) && power(game, a) > 0)) return { team: st.broken ? 0 : a, how: 'costly', text: st.broken ? 'The column is stopped, but the ambush stayed too long to get away.' : 'The ambush is broken up on the road it was laid along.' };
      if (st.broken) game.units.forEach(function (u) { if (u.team === d && fit(u) && routeIdx(m, u.pos.x, u.pos.z).d > 55) off += wt(u); });
      // (round 122, `colHead122`, second version) …AND IT ENDS WHEN IT IS OVER. The men to get away were counted against the ambush as it was laid: with half of them down EVERY man left had to be clear of the road, one gun
      // that could not be moved kept a battle with four of a hundred of the column alive going for a quarter of an hour (Ponyri Station, seed 2). So: seven in ten of those still on their feet; and two minutes after it is stopped, with nobody of it left who fights.
      if (game.colHead122 === true && st.broken) {
        want = Math.min(want, own * 0.7);
        if (off < want && (game.battleClock || 0) - st.broken > 120 && left - st.out[a] <= Math.max(6, st.str0[a] * 0.1)) return { team: d, how: 'ambush', text: 'The column is destroyed on the road.' };
      }
      if ((st.broken && off >= want) || timeUp(game)) return { team: d, how: 'ambush', text: st.broken ? 'The column is stopped on the road, and the men who stopped it are away.' : 'Time. The column never got through.' };
      return null;
    },
    delay: function (game, m, st, dt) {
      var a = m.at, d = m.dt, L = m.lines && m.lines[m.lines.length - 1], own = power(game, d) + st.out[d], past = 0;
      if (L) game.units.forEach(function (u) { if (u.team === a && fit(u) && sOf(m, u.pos) > L.s) past += wt(u); });
      st.pastN = past;
      if (d === game.playerTeam && !game.autoCommand && m.lines) {
        var ss = game.units.filter(function (u) { return u.team === d && fit(u); }).map(function (u) { return sOf(m, u.pos); }).sort(function (p, q) { return p - q; }), s10 = ss[Math.floor(ss.length * 0.15)], c0 = 0;
        for (var q = 0; q < m.lines.length; q++) if (s10 != null && m.lines[q].s < s10 - 14) c0 = Math.min(m.lines.length - 1, q + 1);
        m.cur = c0;
      }
      st.past = past >= Math.max(4, st.str0[a] * 0.2) ? st.past + dt : 0;
      if (own < st.str0[d] * m.rules.away && heads(game, d) + st.outN[d] < (st.heads0 || {})[d] * m.rules.away && !unopposed(game, m, d)) return { team: a, how: 'caught', text: 'The rearguard was caught. Less than half of it is still a force.' };
      if (st.past >= 20) return { team: a, how: 'overrun', text: 'The last position is overrun ahead of time. The road is open.' };
      if (timeUp(game)) return { team: d, how: 'delayed', text: 'Time bought, and ' + Math.round(own / Math.max(1, st.str0[d]) * 100) + '% of the force to fight with tomorrow.' };
      return null;
    },
    recon: function (game, m, st) {
      sightings(game, m, st);
      var n = st.els.length || 1, back = st.els.filter(function (e) { return e.back; }).length, own = power(game, m.at) / Math.max(1, st.str0[m.at]);
      st.back = back; st.found = st.els.filter(function (e) { return e.seenT != null; }).length;
      if (own < m.rules.back) return { team: m.dt, how: 'lost', text: 'The patrol did not come home. Whatever it saw, nobody was told.' };
      if (back / n >= m.rules.see) return { team: m.at, how: 'reported', text: 'Reported: ' + back + ' of their ' + n + ' positions, and the patrol is in.' };
      if (timeUp(game) && graded(game) && back >= Math.max(2, n * m.rules.see * 0.5)) return { team: 0, how: 'partial', text: 'Time. Part of the picture: ' + back + ' of their ' + n + ' positions are on the map.' };
      if (timeUp(game)) return { team: m.dt, how: 'blind', text: 'Time. They went home with ' + back + ' of ' + n + ' positions on the map.' };
      return null;
    },
    link: function (game, m, st, dt) {
      var a = m.at, P = m.pocket, out = 0, inn = 0;
      game.units.forEach(function (u) {
        if (u.team !== a || !fit(u)) return;
        var g = u.squad && u.squad._m122g, near = P && hyp(u.pos.x - P.x, u.pos.z - P.z) < P.r + m.rules.r;
        if (g) inn += wt(u); else if (near) out += wt(u);
      });
      st.inn = inn;
      if (st.inn0 == null) st.inn0 = inn;
      st.link = out >= 4 && inn > 0 ? st.link + dt : 0;
      if (st.link >= m.rules.holdS) return { team: a, how: 'linked', text: 'The road to the pocket is open. They held, and you came.' };
      if (st.inn0 > 0 && inn === 0) return { team: m.dt, how: 'reduced', text: 'The pocket is finished. There is nobody left to relieve.' };
      if (timeUp(game)) return { team: m.dt, how: 'shut', text: 'Time. The ring is still shut.' };
      return null;
    },
    raid: function (game, m, st) {
      var a = m.at, own = power(game, a), left = targetLeft(m), home = 0;
      if (!left && !st.blown) { st.blown = true; note(m, game, 'target'); say(game, a, '✹ That is what we came for. Get out.'); say(game, m.dt, '⚠ They have destroyed ' + m.rules.target.label + '. Do not let them home.'); }
      // (main, 26 Dec) HOME IS THE START LINE AND FORTY METRES BEFORE IT: a section that is back lies on both sides of the line its middle stands on. At Village the gun was blown after 403 s, everybody was back at 760, and at 1,500 it still read "the raiders are still out there", for want of one man
      var hz9 = m.zones[a] || [], back9 = function (x, z) { return hz9.some(function (r) { return x > r.x0 - 10 && x < r.x1 + 10 && z > r.z0 - 10 && z < r.z1 + 10; }); };
      game.units.forEach(function (u) { if (u.team === a && fit(u) && (inZone(a, u.pos.x, u.pos.z) || back9(u.pos.x, u.pos.z))) home += wt(u); });
      st.home = home;
      if (own < st.str0[a] * m.rules.back && !unopposed(game, m, a)) return left ? { team: m.dt, how: 'beaten', text: 'The raid is broken up and ' + m.rules.target.label + ' still stands.' } : { team: 0, how: 'costly', text: 'They destroyed what they came for and paid for it with the raiding party.' };
      if (!left && home >= Math.min(st.str0[a] * m.rules.back, Math.max(1, own * 0.8))) return { team: a, how: 'raided', text: 'Destroyed, and home again.' };
      if (timeUp(game)) return left ? { team: m.dt, how: 'guarded', text: 'Time. ' + m.rules.target.label.charAt(0).toUpperCase() + m.rules.target.label.slice(1) + ' still stands.' } : { team: 0, how: 'costly', text: 'Destroyed, but the raiders are still out there.' };
      return null;
    },
    armour: function (game, m, st) {
      var v = { 1: 0, 2: 0 };
      game.units.forEach(function (u) { if (fit(u) && u.def.vehicle && v[u.team] != null) v[u.team]++; });
      var lost = {};
      [1, 2].forEach(function (T) { lost[T] = 1 - v[T] / Math.max(1, st.veh0[T]); });
      st.lost = lost;
      for (var T = 1; T <= 2; T++) { var F = T === 1 ? 2 : 1; if (lost[F] >= m.rules.frac && lost[F] > lost[T] && v[F] <= v[T]) return { team: T, how: 'armour', text: Math.round(lost[F] * 100) + '% of their armour is burning. They will not come again today.' }; }
      if (timeUp(game)) { var g = lost[2] - lost[1]; return Math.abs(g) < 0.1 ? { team: 0, how: 'even', text: 'Time. Both sides have burned about the same.' } : { team: g > 0 ? 1 : 2, how: 'armour', text: 'Time. The other side has lost more of its tanks.' }; }
      return null;
    },
  };
  /** What the battle was, in a line, for the end of it. */
  function recap(m) {
    var L = m.log || [], mmss = function (s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    if (m.type === 'delay') { var h = L.filter(function (l) { return l.ev === 'line'; }).map(function (l) { return 'position ' + (l.i + 1) + ' for ' + mmss(l.to - l.from); }); return h.length ? 'Held ' + h.join(', ') + '.' : ''; }
    if (m.type === 'ambush') { var s = L.filter(function (l) { return l.ev === 'sprung'; })[0]; return s ? (s.why === 'found' ? 'The ambush was found' : 'It opened') + ' at ' + mmss(s.t) + ', with ' + Math.round(s.inKill * 100) + '% of the column in the killing ground.' : ''; }
    if (m.type === 'recon') {
      var n = {}, W = { armour: ['armour', 'armour'], gun: ['an anti-tank gun', 'anti-tank guns'], mortar: ['a mortar', 'mortars'], mg: ['a machine-gun post', 'machine-gun posts'], at: ['an anti-tank team', 'anti-tank teams'], infantry: ['an infantry position', 'infantry positions'] };
      L.filter(function (l) { return l.ev === 'reported'; }).forEach(function (l) { n[l.kind] = (n[l.kind] || 0) + 1; });
      var o = Object.keys(n).map(function (k) { return n[k] > 1 && k !== 'armour' ? n[k] + ' ' + (W[k] || [k, k])[1] : (W[k] || [k, k])[0]; });
      return o.length ? 'Reported: ' + o.join(', ') + '.' : '';
    }
    var W = m.st && m.st.wave; if (W && (W.up || W.left >= 4)) return 'The attack ' + (W.up ? 'was fed by ' + (W.up === 1 ? 'one more wave' : (WORDS[W.up] || W.up + '').toLowerCase() + ' more waves') + ', ' + W.sent + ' strong' : 'got no second wave') + (W.left >= 4 ? '; ' + Math.round(W.left) + ' never came up.' : '.');
    return '';
  }
  /** (`meetEnd122`) A MEETING IS OVER WHEN ONE SIDE HAS HAD ENOUGH. The general rules count who holds the field to the end of the clock, and both sides have orders to attack: at Village (seed 401, 25 Dec) one of them was
   *  down to two fifths after eight minutes, and the battle went on for thirty-two more with nobody left to fight it. A computer's side under two fifths of what it came with, against half as much again, and not on the
   *  key ground, has lost the encounter: it goes back the way it came (`doMeet`), and after a minute with nothing in its hands, or four with something, it is over. The player's own side goes on as long as he likes. */
  function meetOver(game, m, st, now) {
    var k = m.objectives[0], kv = k && k.kind === 'flag' && game.victoryPoints[k.i], r = null, sp = st.beat || (st.beat = { 1: 0, 2: 0 });
    [1, 2].forEach(function (T) {
      var F = T === 1 ? 2 : 1, p = power(game, T), own = m.objectives.filter(function (o) { var v = o.kind === 'flag' && game.victoryPoints[o.i]; return v && v.owner === T; }).length;
      if (T === game.playerTeam || !(st.str0[T] > 0) || p >= 0.4 * st.str0[T] || power(game, F) < 1.5 * p || (kv && kv.owner === T)) { sp[T] = 0; return; }
      if (!sp[T]) { sp[T] = now || 0.01; note(m, game, 'side beaten', { team: T, str: p, held: own }); }
      if (!r && now - sp[T] > (own ? 240 : 60)) r = { team: F, how: 'broken off', text: 'They have had enough, and are going back the way they came. The field is ours.' };
    });
    return r;
  }
  // ---- THE TUBES --------------------------------------------------------------------
  /** (`tubes122`) A MORTAR THAT FIRES GIVES ITSELF AWAY. In 46 recorded attacks on towns two crews of the defence ever lost a man, and their bombs did a quarter to a third of the attacker's losses (in the open nearly half):
   *  nobody saw them, so nobody fired at them (the page's own note says it: "in reach half the time and seen essentially never … real counter-battery work needed sound ranging"). Both armies had men for nothing else by
   *  1943: hostile mortars are found by their sound, their flash and the craters (FM 6-20; the Schallmesstrupp). After `N` rounds from one place the other side has it to within `E1`, after `N2` to within `E2`: a REPORTED
   *  contact with that much error in it, which stands as long as the tube goes on firing from there. A tube that moves must be found again. */
  var TUBE = { N: 8, N2: 20, E1: 11, E2: 5, FRESH: 60, SHOOT: 50, REST: 110, GUNS: 3, STAY: 200, SIDE: 26, BATT: 2 };
  function whereIs(m, p) {
    var b = null, bd = 1e9; m.objectives.forEach(function (o) { var d = hyp(o.x - p.x, o.z - p.z); if (o.kind === 'flag' && d < bd) { bd = d; b = o; } });
    return !b ? '' : bd < 12 ? 'at ' + placeName(b) : Math.max(50, Math.round(bd * U_M / 50) * 50) + ' m ' + CARDINAL[((Math.round(Math.atan2(p.z - b.z, p.x - b.x) / (Math.PI / 4)) % 8) + 8) % 8] + ' of ' + placeName(b);
  }
  function listen(game, m) {
    var L = m.tubes || (m.tubes = new Map()), now = game.time, U = game.units, H = half() - 6;
    for (var i = 0; i < U.length; i++) {
      var u = U[i], s = u._shot119;
      if (!u.alive || s == null || now - s > 1.2 || !(u.def.kind === 'mortar' || u.def.kind === 'artillery') || u.def.vehicle || (u.team !== 1 && u.team !== 2)) continue;
      var q = L.get(u), F = u.team === 1 ? 2 : 1;
      if (!q || hyp(u.pos.x - q.x, u.pos.z - q.z) > 8) L.set(u, q = { u: u, x: u.pos.x, z: u.pos.z, n: 0, s: null, at: null, err: 99, t: now, fireT: null });
      if (q.s === s) continue;
      q.s = s; q.n++; q.t = now;
      var e = q.n >= TUBE.N2 ? TUBE.E2 : q.n >= TUBE.N ? TUBE.E1 : 0;
      if (!e) continue;
      if (e < q.err) {
        // (its own seeded numbers: where he thinks they are must not move the dice of the battle)
        var R9 = rng(((game.mapDef && game.mapDef.seed) || 7) * 31 + Math.round(u.pos.x * 13) * 7919 + Math.round(u.pos.z * 13) * 10473 + q.n), a = R9() * 6.2832, d = e * Math.sqrt(R9()), first = !q.at;
        q.err = e; q.at = { x: clamp(u.pos.x + Math.cos(a) * d, -H, H), z: clamp(u.pos.z + Math.sin(a) * d, -H, H) };
        note(m, game, 'mortar found', { by: F, n: q.n, off: +(d * U_M).toFixed(0) });
        if (first) { say(game, F, '✹ Their ' + (u.def.kind === 'mortar' ? 'mortars' : 'guns') + ' are firing from ' + whereIs(m, q.at) + '. Put something on them.'); say(game, u.team, '⚠ They have found our ' + (u.def.kind === 'mortar' ? 'mortars' : 'guns') + ' ' + whereIs(m, q) + '. Move them before it falls.'); }
        if (F === game.playerTeam && m.zones) drawMarks(game);
      }
      var c = u._contactT && u._contactT[F];
      if (c == null || now - c > 1.5) { (u._contactT || (u._contactT = {}))[F] = now; (u._contactAt || (u._contactAt = {}))[F] = { x: q.at.x, z: q.at.z }; }      // reported, not seen: what a real sighting of him says stands
    }
  }
  /** …AND IS FIRED AT: up to three tubes in reach put `SHOOT` seconds on it, and a battery once it is worth one (two missions a battle; the player's batteries are his own). The crew that has been found and is under fire packs up
   *  and goes a hundred metres to one side: until it is found again that is two minutes without its bombs. */
  function tubeWork(C) {
    var g = C.g, m = C.m, now = g.time, T = C.T, L = m.tubes, foe = [], guns = [];
    if (!L) return;
    C.recs.forEach(function (r) {
      if (r.arm !== 'indirect' || r.taken) return;
      var j = J(r), mv = j.tubeTo;
      if (mv) { if (hyp(r.cx - mv.x, r.cz - mv.z) < 6 || now - mv.t > 100) j.tubeTo = null; else { go(C, r, mv.x, mv.z, { then: 'defend', label: 'Changing position' }); return; } }
      if (!r.live.some(function (u) { return u.def.towed || u.def.vehicle; }) && now - (j.tubeT == null ? -999 : j.tubeT) > TUBE.STAY && r.live.some(function (u) { var q = L.get(u); return q && q.at && (now - (u._attackedT == null ? -99 : u._attackedT) < 6 || (u._incomingT || 0) > now || (u.suppression || 0) > 0.3); })) {
        var b = null, bs = -1e9, G = A.grid();
        for (var i = 0; i < 12; i++) {
          var a = i * 0.5236, x = r.cx + Math.cos(a) * TUBE.SIDE, z = r.cz + Math.sin(a) * TUBE.SIDE, gx = wc(x), gz = wc(z);
          if (gx < 2 || gz < 2 || gx > G - 3 || gz > G - 3 || !passable(g, gx, gz) || (g.structures && g.structures.has && g.structures.has(gx, gz))) continue;
          var sc = hidden(g, m, T, x, z) * 2.4 + g._coverAtCell(gx, gz) - near(C.K90, x, z, 60) * 0.4 + ((T === m.at ? -1 : 1) * (sOf(m, { x: x, z: z }) - sOf(m, { x: r.cx, z: r.cz }))) * 0.015;
          if (sc > bs) { bs = sc; b = { x: x, z: z }; }
        }
        if (b) { j.tubeTo = { x: b.x, z: b.z, t: now }; j.tubeT = now; m.tubeMoves = (m.tubeMoves || 0) + 1; note(m, g, 'mortars move', { team: T }); go(C, r, b.x, b.z, { then: 'defend', label: 'Changing position' }); return; }
      }
      r.live.forEach(function (u) { if ((u.def.kind === 'mortar' || u.def.kind === 'artillery') && !(u.def.towed && (u.limbered || u.setupT > 0))) guns.push(u); });
    });
    guns.forEach(function (u) { var w = u._cb122; if (w && (now > w.until || !u.groundAtk || u.groundAtk.x !== w.x)) { if (u.groundAtk && u.groundAtk.x === w.x) { u.groundAtk = null; u.state = 'idle'; } u._cb122 = null; } });
    L.forEach(function (q, u) { if (u.team === C.foe && u.alive && !u.downed && q.at && now - q.t < TUBE.FRESH && hyp(u.pos.x - q.x, u.pos.z - q.z) < 8 && !(q.fireT != null && now - q.fireT < TUBE.REST)) foe.push(q); });
    foe.sort(function (a, b) { return b.n - a.n; });
    foe.forEach(function (q) {
      if (foe.some(function (p) { return p !== q && p.fireT === now && hyp(p.at.x - q.at.x, p.at.z - q.at.z) < 9; })) { q.fireT = now; return; }      // two tubes in one pit are one target
      var n = 0, bt = null;
      guns.forEach(function (u) {
        var d = hyp(u.pos.x - q.at.x, u.pos.z - q.at.z);
        if (n >= TUBE.GUNS || u._cb122 || u.explicit || d > (u.def.rng || 0) * 0.94 || d < (u.def.minRng || 0) || (u.ammo != null && u.ammo <= 0)) return;
        u.orderAttackGround(q.at.x, q.at.z, true);
        if (u.groundAtk) { u._cb122 = { x: u.groundAtk.x, until: now + TUBE.SHOOT }; n++; }
      });
      m.tubeB = m.tubeB || { 1: 0, 2: 0 };
      if (T !== g.playerTeam && m.tubeB[T] < TUBE.BATT && q.n >= TUBE.N + 4 && g.supportOptions && g.callFireMission) {
        var big = q.err > 8, ready = g.supportOptions(T).filter(function (o) { return o.cd <= 0 && o.n > 0 && (o.def.kind === 'mortar' || o.def.kind === 'shell') && o.def.rp <= 18; }).sort(function (a, b) { return big ? b.def.rp - a.def.rp : a.def.rp - b.def.rp; });
        ready.some(function (o) { if (g._ownUnder122 && g._ownUnder122(T, q.at.x, q.at.z, o.def, false)) return false; bt = o.key; return true; });
        if (bt && g.callFireMission(T, bt, q.at.x, q.at.z, { observed: false, safe: true })) m.tubeB[T]++; else bt = null;
      }
      if (n || bt) { q.fireT = now; note(m, g, 'fire on mortars', { team: T, tubes: n, battery: bt, off: +(hyp(q.x - q.at.x, q.z - q.at.z) * U_M).toFixed(0) }); }
    });
  }
  /** `Game._checkVictory`, every half second while a mission is set. True: this is the mission's to decide, and the
   *  general rules are not asked. */
  function judge(game, sub) {
    var m = game.mission122;
    if (!m) return false;
    if (!m.st) begin(game, m);
    var st = m.st, now = game.battleClock || 0, dt = clamp(now - st.last, 0, 2), kind = m.rules.kind;
    st.last = now;
    if (game.waves122 === true) bringUp(game, m, st, now);
    exits(game, m, st);
    trigger(game, m, st);
    if (game.tubes122 === true) listen(game, m);
    // every objective that changes hands, for the after-action (and the probes)
    if (!st.own) st.own = {};
    m.objectives.forEach(function (o) { if (o.kind !== 'flag') return; var v = game.victoryPoints[o.i], w = v ? v.owner || 0 : 0; if (st.own[o.i] == null) st.own[o.i] = w; else if (st.own[o.i] !== w) { note(m, game, 'flag', { name: o.name, key: !!o.key, from: st.own[o.i], to: w }); st.own[o.i] = w; } });
    var over = kind === 'seconds' && m.type === 'meeting' && game.meetEnd122 === true ? meetOver(game, m, st, now) : null;
    if (!over && (kind === 'seconds' || !JUDGE[kind] || (kind === 'armour' && (st.veh0[1] < 2 || st.veh0[2] < 2)))) return false;
    var r = over || JUDGE[kind](game, m, st, dt);
    // A SPENT ATTACK IS OVER (Stalingrad: 149 men down to 24, nothing taken, and forty-five empty minutes to come). Below two
    // fifths of what it started with, a computer's attack stops and digs in where it is (`doctrine`); with nothing taken it breaks
    // off after a minute, with something taken it is judged after four. It is not spent while it holds the key or most of what it was sent
    // for, nor while hardly anybody is left to stop it. The player's own goes on for as long as he likes: he has more men to call.
    if (!r && (kind === 'take' || kind === 'keep' || kind === 'link') && st.str0[m.at] > 0) {
      var got9 = m.objectives.filter(function (o) { var v = o.kind === 'flag' && game.victoryPoints[o.i]; return v && o.own === m.dt && v.owner === m.at; }).length;
      if ((power(game, m.at) + st.out[m.at]) / st.str0[m.at] >= 0.4 || coming(game, st, now) || unopposed(game, m, m.at) || hasGround(game, m)) st.spent = 0; else if (!st.spent) {
        st.spent = now || 0.01; note(m, game, 'attack spent', { got: got9 });
        // (the player is told: his sections dig in by themselves from here on, and every one of them read "Holding where it stands" without a word why)
        if (m.at === game.playerTeam && !(now - (st.spentSaid == null ? -999 : st.spentSaid) < 300)) { st.spentSaid = now; var n9 = game.units.filter(function (u) { return u.team === m.at && fit(u); }).length; say(game, m.at, 'The attack is spent: ' + n9 + ' of yours still fight. They dig in where they stand. Order them on yourself, or call for more men'); }
      }
      if (st.spent && m.at !== game.playerTeam && !st.hold && !st.link && now - st.spent > (got9 ? 240 : 60)) r = (kind === 'take' && partOf(game, m, st, 'The attack is spent. ')) || { team: m.dt, how: 'broken off', text: got9 ? 'The attack is spent. It has ' + got9 + ' of the objectives it was sent for and cannot go on.' : 'The attack has broken off. It took nothing.' };
    }
    // a force destroyed to the last man ends any battle
    if (!r) [1, 2].forEach(function (T) { var F = T === 1 ? 2 : 1; if (!r && st.str0[T] > 0 && power(game, T) === 0 && !st.out[T]) r = { team: F, how: 'annihilation', text: 'Not a fighting man left on the other side.' }; });
    if (!r) return true;
    st.done = r; game.battleOver = true; if (st.wave) reserveRow(game, m, st, now);
    game.battleResult = { team: r.team, how: r.how, mission: m.type, clock: now, waves: st.wave ? { up: st.wave.up, sent: st.wave.sent, left: Math.round(st.wave.left) } : undefined, score: Object.assign({}, game.vpScore), str: { 1: power(game, 1) + st.out[1], 2: power(game, 2) + st.out[2] }, str0: st.str0 };
    note(m, game, 'end', { team: r.team, how: r.how });
    if (game.ui && game.ui.showBanner) { var rc = recap(m); game.ui.showBanner(!r.team ? 'draw' : r.team === game.playerTeam ? 'win' : 'lose', r.text + (rc ? ' ' + rc : '') + (sub ? ' ' + sub : '')); }
    return true;
  }
  /** How it stands, for the strip at the top of the screen: a few words for side T. */
  function status(T) {
    var m = M(), st = m && m.st;
    if (!m) return '';
    var a = T === m.at, r = m.rules, nm = BY_ID[m.type].name;
    if (!st) return nm;
    var mmss = function (s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    switch (r.kind) {
      case 'take': return nm + ' · ' + (a ? 'taken ' : 'lost ') + (st.got || 0) + ' of ' + r.need + (st.hold ? ' · held ' + mmss(st.hold) + ' of ' + mmss(r.holdS) : '');
      case 'keep': return nm + ' · ' + (st.hold ? placeName(m.objectives[0]) + ' lost ' + mmss(st.hold) : placeName(m.objectives[0]) + (a ? ' still holds' : ' holds'));
      case 'exit': return nm + ' · ' + st.out[m.at] + ' of ' + (r.exitN || 0) + ' away';
      case 'column': return nm + ' · ' + st.out[m.at] + ' of ' + Math.ceil(st.str0[m.at] * r.frac) + ' through' + (!a && !st.sprung ? ' · holding fire' : '');
      case 'delay': return nm + ' · position ' + (Math.min((m.cur || 0) + 1, (m.lines || [0]).length)) + ' of ' + (m.lines || [0]).length + ' · force ' + Math.round(Math.max((power(A.game, m.dt) + st.out[m.dt]) / Math.max(1, st.str0[m.dt]), (heads(A.game, m.dt) + st.outN[m.dt]) / Math.max(1, (st.heads0 || {})[m.dt] || 1)) * 100) + '%';
      case 'recon': return nm + ' · seen ' + (st.found || 0) + ', reported ' + (st.back || 0) + ' of ' + Math.ceil(st.els.length * r.see);
      case 'link': return nm + ' · ' + (st.link ? 'linked ' + mmss(st.link) : a ? 'the pocket holds' : 'the ring is shut');
      case 'raid': return nm + ' · ' + (st.blown ? 'target destroyed — ' + (a ? 'get home' : 'stop them') : 'target: ' + (r.target ? r.target.label : ''));
      case 'armour': return nm + ' · tanks lost ' + Math.round(((st.lost || {})[T] || 0) * 100) + '% / ' + Math.round(((st.lost || {})[T === 1 ? 2 : 1] || 0) * 100) + '%';
    }
    return nm;
  }

  // ---------------------------------------------------------------------------
  // THE AMBUSH'S TRIGGER, and who holds his fire
  // ---------------------------------------------------------------------------
  /** Where along the road a point is: the index of the nearest point of the route. */
  function routeIdx(m, x, z) { var R = m.route || [], b = 0, bd = 1e9; for (var i = 0; i < R.length; i++) { var d = (R[i].x - x) * (R[i].x - x) + (R[i].z - z) * (R[i].z - z); if (d < bd) { bd = d; b = i; } } return { i: b, d: Math.sqrt(bd) }; }
  /** The ambush opens when the head of the column is at the far end of the killing ground, when most of it is inside, or
   *  when it has been found: a man of it shot at, a man of it given an order to fire, or the column on top of it. */
  /** ONE SECTION IN THREE ON WATCH, THE REST ASLEEP (`game.raidNight122`, main, 26 Dec). At half past two in the morning assault guns, half-tracks and mortars were manned within seconds of the first shot, and the raiders lost
   *  eight of ten. Awake are the pickets, the sections on foot nearest the raiders' start line. The others neither see (`Unit._visMul`), nor fire (`holds`), nor are led (`doctrine`) until the alarm: a third of a minute to a
   *  minute after it the sections stand to, the tubes after two and a half, tanks after four; shells from behind come three minutes after it (`noFire`). Whoever is hit himself, or is given an order by the player, is up at once with his section. */
  var REST = { SHARE: 1 / 3, DIM: 0.12, FOOT: 20, STEP: 10, FOOTMAX: 60, TUBE: 150, TANK: 240, GUNS: 180 };
  function rest(game, m) {
    if (game.raidNight122 !== true || m.type !== 'raid' || !m.dark122 || m.asleep) return;
    var z = (m.zones[m.at] || [])[0], by = new Map(), foot = [], other = []; if (!z) return;
    game.units.forEach(function (u) { if (u.team !== m.dt || !fit(u)) return; var k = u.squad || u; if (!by.has(k)) by.set(k, []); by.get(k).push(u); });
    by.forEach(function (us, k) {
      var x = 0, y = 0, d = us[0].def, e = { sq: us[0].squad === k ? k : null, us: us, kind: d.vehicle ? 'tank' : d.kind === 'mortar' || d.kind === 'artillery' || d.kind === 'atgun' ? 'tube' : 'foot' };
      us.forEach(function (u) { x += u.pos.x / us.length; y += u.pos.z / us.length; }); e.d = hyp(Math.max(z.x0 - x, 0, x - z.x1), Math.max(z.z0 - y, 0, y - z.z1)); (e.kind === 'foot' ? foot : other).push(e);
    });
    foot.sort(function (a, b) { return a.d - b.d; });
    m.asleep = foot.slice(Math.max(1, Math.ceil(foot.length * REST.SHARE))).concat(other);
    m.asleep.forEach(function (e, i) { e.wait = e.kind === 'tank' ? REST.TANK : e.kind === 'tube' ? REST.TUBE : Math.min(REST.FOOTMAX, REST.FOOT + i * REST.STEP); if (e.sq) e.sq.task = 'Asleep'; e.us.forEach(function (u) { u._sleep122 = true; u._vis9 = u._visMul; u._visMul = REST.DIM; }); });
    if (m.asleep.length) say(game, m.dt, '☾ One section in three is on watch, the rest are asleep. The alarm wakes them, or an order from you.');
  }
  function stir(game, m, st) {
    var now = game.time;
    if ((st.assault || st.blown) && m.alarmT == null) { m.alarmT = now; say(game, m.dt, '⚠ Raiders! Stand to!'); }
    m.asleep = m.asleep.filter(function (e) {
      if (!(m.alarmT != null && now - m.alarmT >= e.wait) && !e.us.some(function (u) { return u.alive && (now - (u._attackedT == null ? -99 : u._attackedT) < 2 || (u.explicit && u.team === game.playerTeam)); })) { e.us.forEach(function (u) { if (u.path && u.path.length) { u.path = []; u.pathIdx = 0; } }); return true; }      // (whatever other part of the commander sends him, he sleeps on)
      e.us.forEach(function (u) { u._sleep122 = false; u._visMul = u._vis9; if (u.game && u.path) { u.path = []; u.pathIdx = 0; } }); if (e.sq && e.sq.task === 'Asleep') e.sq.task = 'Standing to';
      return false;
    });
  }
  function trigger(game, m, st) {
    if (m.asleep && m.asleep.length) stir(game, m, st);
    if (m.type === 'raid' && !st.assault && !st.blown) {
      var loud = game.units.some(function (u) { return u.team === m.at && fit(u) && (game.time - (u._attackedT == null ? -99 : u._attackedT) < 2 || (u.team === game.playerTeam && u.explicit && (u.target || u.groundAtk))); });
      // (`raid122`) A SHOT AT ONE MAN FAR OUT IS NOT "FOUND": two of five raids on 25 Dec were given away in the first minute, by a machine gun four hundred metres off, and from then on all of them charged. They are found when two of them
      // have been under fire within ten seconds and they are close enough for it to matter; until then they get out of the way of it and go on
      if (loud && game.raid122 === true && m.at !== game.playerTeam && m.rules.target) { var tq = m.rules.target, hit9 = 0, nr9 = 1e9; game.units.forEach(function (u) { if (u.team !== m.at || !fit(u)) return; nr9 = Math.min(nr9, hyp(u.pos.x - tq.x, u.pos.z - tq.z)); if (game.time - (u._attackedT == null ? -99 : u._attackedT) < 10) hit9++; }); loud = hit9 >= 2 && nr9 < (game.raidNight122 === true && game._daylight < 0.5 ? 40 : 75); }
      if (loud) { st.assault = game.battleClock || 0.01; note(m, game, 'raid found'); say(game, m.at, '⚠ They know we are here. Get it done.'); }
    }
    if (m.type !== 'ambush' || st.sprung || !m.kill) return;
    var inn = 0, tot = 0, head = -1, D = [], why = null, now = game.time;
    game.units.forEach(function (u) {
      if (!fit(u)) return;
      if (u.team === m.dt) { D.push(u); if (!u.path.length && (u.posture === 'hide' || u.posture === 'ambush')) { u._stealthUntil = now + 1.5; u._stealthFieldMul = 0.42; u._m122Lurk = now + 1.5; } if (now - (u._attackedT == null ? -99 : u._attackedT) < 2) { if (!why) { why = 'found'; st.foundBy = { type: u.type, s: +sOf(m, u.pos).toFixed(0), t: +tOf(m, u.pos).toFixed(0), by: u._lastHitBy && u._lastHitBy.type, post: u.posture, st: +u._stealthMul().toFixed(2) }; } } if (u.team === game.playerTeam && u.explicit && (u.target || u.groundAtk)) why = why || 'ordered'; return; }
      if (u.team !== m.at) return;
      var r = routeIdx(m, u.pos.x, u.pos.z); tot += wt(u);
      if (r.d < 45 && r.i >= m.kill.i0 && r.i <= m.kill.i1) inn += wt(u);
      if (r.d < 45 && r.i > head) head = r.i;
    });
    if (!why && head >= m.kill.i1) why = 'the head is through';
    if (!why && tot && inn / tot >= clamp(0.85 - 0.3 * dial(game, m.dt, 'openFire', 0.9), 0.45, 0.7)) why = 'the column is in';
    if (!why) game.units.forEach(function (u) { if (why || u.team !== m.at || !fit(u)) return; for (var i = 0; i < D.length; i++) if (hyp(D[i].pos.x - u.pos.x, D[i].pos.z - u.pos.z) < 9) { why = 'on top of them'; break; } });
    if (!why) return;
    st.sprung = game.battleClock || 0.01; st.sprungG = now; st.killIn = tot ? +(inn / tot).toFixed(2) : 0; st.why = why;
    note(m, game, 'sprung', { why: why, inKill: st.killIn, head: head, kill: [m.kill.i0, m.kill.i1], found: st.foundBy || null });
    D.forEach(function (u) { if (u.posture === 'ambush' || u.posture === 'hide') u.posture = 'defend'; u._stealthUntil = 0; u._m122Lurk = 0; u._stlT = undefined; });
    say(game, m.dt, '✹ NOW — everything fires.'); say(game, m.at, '⚠ AMBUSH — off the road and at them!');
  }
  /** `Unit._holdsFire` asks this first while a mission is set: true = he keeps his finger off the trigger. */
  function holds(u, target, d) {
    var g = u.game, m = g.mission122, role = m && m.roles[u.team], hit = g.time - (u._attackedT == null ? -99 : u._attackedT);
    if (!role) return false;
    if (u.explicit && (u.team === g.playerTeam)) return false;              // his own order outranks the plan
    if (role === 'ambush') return !!(m.kill && !(m.st && m.st.sprung) && hit > 3);
    if (role === 'guard' && u._sleep122 === true) return true;              // he is asleep (`rest`)
    if (role === 'recon') return !u.def.vehicle && hit > 6 && d > 14 && !(u.squad && u.squad._m122 && u.squad._m122.fight > g.time);
    if (role === 'raid' && g.raidNight122 === true && u.def.vehicle && !(m.st && m.st.blown)) return hit > 6;      // the tanks at the start line only answer, till it is done
    if (role === 'raid') return !(m.st && (m.st.blown || m.st.assault)) && hit > 6 && d > (g.raidNight122 === true && g._daylight < 0.5 ? 8 : 18);      // (by night not before thirty metres)
    if (role === 'screen') return !!(u.squad && u.squad._m122 && u.squad._m122.job !== 'outpost') && u.team !== g.playerTeam && hit > 6 && d > 34;
    return false;
  }
  /** THE HOUSE A TANK IS SHELLING (`Unit._tankAreaFire`): the held house of the clearing nearest the point it was given, seen
   *  held in the last minute and a half — its own acquisition forgets a man at a window in twenty seconds. */
  function heldHouse(u, x, z) {
    var m = u.game.mission122, b = null, bd = 1e9;
    if (!m || !m.hs || u.team !== m.at) return null;
    m.hs.forEach(function (h) { if (!h.foe) return; var d = hyp(h.x - x, h.z - z) - h.rad; if (d < 5 && d < bd) { bd = d; b = h; } });
    return b;
  }
  /** THE COUNT of what the tanks and guns of the side with the move have fired (`Projectiles.fireShell`, every round of a main gun, whatever it was
   *  laid by): `shells`, and of those `houseShells`, at a house of the plan that is not ours. It was counted where a window was chosen, which a
   *  tank shooting at a man it can see never asks for: ten rounds in a battle, and the count at nought. Read-only: nothing in the fight asks it. */
  function shell(game, u, x, z) {
    var m = game.mission122;
    if (!m || !u || !u.def || u.team !== m.at || !(u.def.vehicle || isGun(u))) return;
    m.shells = (m.shells || 0) + 1;
    if (m.hs && m.hs.some(function (h) { return h.st !== 'taken' && hyp(h.x - x, h.z - z) < h.rad + 2.5; })) m.houseShells = (m.houseShells || 0) + 1;
    if (m.hsB && m.hs) m.hs.forEach(function (h) { if (h.wantT == null || hyp(h.x - x, h.z - z) >= h.rad + 2.5) return; if (h.shW !== h.wantT) { h.shW = h.wantT; h.shN = 0; } h.shN++; });      // (round 122, `shellFirst122`) five since it was wanted, whoever's gun it is, and it is shelled (`ready`)
  }
  /** …AND WHERE ON IT: a window on the side he can see, one storey after another from the ground up (FM 17-33: the tank fires
   *  the infantry into the house, floor by floor). World point and height, or null. */
  function windowFor(u, x, z) {
    var h = heldHouse(u, x, z), B = window.Buildings122, g = u.game, L, best = null, bd = 1e9;
    if (!h || !B || !B.buildingAt || !B._spots) return null;
    if (!h.sp || g.time - h.spT > 20) { var b = B.buildingAt(h.x, h.z, 3); h.sp = b && b.cells && !b.prop ? B._spots(g, b) : []; h.spT = g.time; }
    if (!h.sp.length) return null;
    u._m122L = u._m122L == null ? 0 : u._m122L + 1; L = Math.floor(u._m122L / 2) % Math.max(1, h.fl);
    h.sp.forEach(function (p) {
      var dx = u.pos.x - p.ox, dz = u.pos.z - p.oz, d = hyp(dx, dz) || 1, out = (p.e === 0 ? -dz : p.e === 1 ? dx : p.e === 2 ? dz : -dx) / d;
      if (out < 0.25) return;                               // on the side of the house he cannot see
      var k = d + Math.abs(p.L - L) * 40 + (p.key === u._m122W ? 12 : 0);
      if (k < bd) { bd = k; best = p; }
    });
    if (!best) return null;
    u._m122W = best.key;
    var q = hyp(u.pos.x - best.ox, u.pos.z - best.oz) || 1;      // half a metre in, on the line from the gun through the opening
    return { x: best.ox - (u.pos.x - best.ox) / q * 0.14, z: best.oz - (u.pos.z - best.oz) / q * 0.14, y: best.oy };
  }
  /** CAN THIS GUNNER MAKE HIM OUT? A tank's guns took the nearest man they had a line to, however he lay (`Unit._coaxPick`,
   *  `_shellPick`, `_gunPick`): on Village a Sherman's coax opened on a rifleman hidden and dug in at four hundred metres in
   *  the first second of an ambush. Under a mission they see what a man of theirs would (`Unit.think`: reach x his
   *  concealment), what has just fired, and what their side has had eyes on in the last few seconds. */
  function spots(o, u, d) {
    if (d <= (o._reach ? o._reach() : 60) * u._stealthMul()) return true;
    var c = u._contactT && u._contactT[o.team];
    return c != null && o.game.time - c < 4 && d <= (o._reach ? o._reach() : 60) * Math.min(1, u._stealthMul() * 2);
  }
  /** `Unit.think`: a man under orders to GO — breaking contact, marching in the column, making for the way out — does not
   *  stop for a target, a hedge or a noise. */
  function going(u) {
    if (u.game.time >= u._m122Go || !u.path.length || u.explicit) { if (u.explicit || u.game.time >= u._m122Go) u._m122Go = 0; return false; }
    // a tank halts to shoot, unless it is on its way out and stopping is what kills it
    if (u.def.vehicle) { var t = u.squad && u.squad._task; if (!(t && t.push)) return false; }
    // (`game.homeward122`) what laid him flat has lifted (AICFG.calmSupp, 0.32): he gets up. `Unit._survival` does it for everybody else, but `Unit.think` comes back from
    // here before that is asked, and a man pinned once on his way crawled the rest of it
    else if (u.game.homeward122 === true && u._proneReflex && u.suppState !== 'Pinned' && u.suppression < 0.32 && !((u._incomingT || 0) > u.game.time)) u._reflexUp();
    u.target = null;
    return true;
  }
  /** ON FOOT, UPRIGHT, UNTIL THERE IS A REASON NOT TO BE. A man the cover rule has put flat (`Game._hugCoverOne`: any
   *  enemy within 480 m) crawls every leg he is given after it, a third of a walk; an advance guard and a pursuit walk
   *  until they are shot at, and bound after that (`Game._squadRun`, the commander's own drill). */
  /** (`game.interval122`, main) THE INTERVAL ON THE MARCH. Valkenswaard, 26 Dec: six sections went up one road in one heap, twenty-eight metres by forty-eight, and ONE mortar bomb took
   *  seventeen men of six sections; two German tubes made 90 of the 123 British dead (1.7 a bomb that hit), while the defence, spread out and dug in, lost nine to 149 bombs. Every manual of
   *  the war keeps fifty metres and more between sections on the march and a hundred between platoons, for exactly this. So: a section that comes up on another one going the same way halts
   *  and goes to ground until the gap is open again. Never the one in front; never in contact or under fire (nobody waits in a beaten zone); never close to its goal; and not for ever. */
  var GAP = { NEAR: 13, OPEN: 18, WAIT: 90, REST: 25, END: 22 };
  function keepGap(C, r, x, z) {
    if (C.g.interval122 !== true || r.arm === 'armour') return false;
    var j = J(r), now = C.g.time, me = hyp(x - r.cx, z - r.cz), lim = j.gapT != null ? GAP.OPEN : GAP.NEAR, f = false;
    if (me < GAP.END || C.g._directContact(r) || r.supp > 0.14 || (j.gapR != null && now < j.gapR)) { j.gapT = null; return false; }
    if (j.gapT != null && now - j.gapT > GAP.WAIT) { j.gapT = null; j.gapR = now + GAP.REST; return false; }
    for (var i = 0; i < C.recs.length && !f; i++) {
      var q = C.recs[i], t = q.sq._task, d = hyp(q.cx - r.cx, q.cz - r.cz), a;
      if (q === r || q.arm === 'armour' || !(q.str > 0) || d > lim || !t || !((t.go122 && !t.there) || J(q).gapT != null)) continue;      // only one that is on the march too, or waiting as this one does
      a = hyp(x - q.cx, z - q.cz);
      f = a < me - 0.5 || (a <= me + 0.5 && String(q.sq.uid) < String(r.sq.uid));      // it is ahead on the way to where this one goes
    }
    if (!f) { j.gapT = null; return false; }
    if (j.gapT == null) { j.gapT = now; C.m.gapN = (C.m.gapN || 0) + 1; }
    holdHere(C, r, 'the interval'); return true;
  }
  /** (`game.spread122`, main) AT THE HALT, TOO, SECTIONS KEEP THEIR DISTANCE. At the Reichstag one shell of an assault gun six hundred metres off took twelve and seventeen men: four sections stood in one
   *  heap where the bridge comes out, two of them only waiting there. A section that halts goes off the road and to a flank (FM 7-10: forty to a hundred yards between platoons in an assembly position; HDv. 130/2a:
   *  "Auflockerung"). So: of two that are halted with nothing to do within forty metres of one another, out of contact and not in a house, the later in the roll goes to the best cover near by that is nobody's. */
  var SPREAD = { NEAR: 10, OPEN: 13, EVERY: 40, GO: 28 };
  function atHalt(C, r) {
    var t = r.sq._task, n = 0;
    if (r.arm === 'armour' || !(r.str > 0) || !t || r.sq._m122g || r.sq.state === 'broken' || J(r).house || !(t.kind === 'reserve' || t.kind === 'hold' || (t.go122 && t.there)) || C.g._directContact(r) || r.supp > 0.14) return false;
    r.live.forEach(function (u) { if (u._inRoom && u._inRoom()) n++; });
    return n * 2 < r.live.length;
  }
  function placeApart(C, r) {
    var g = C.g, T0 = g.terrain, K = C.K90.slice(0, 6), H = half() - 8, vp = C.cmd.vpTarget, best = null, bs = -1e9;
    for (var a = 0; a < 16; a++) for (var d = 10; d <= 26; d += 8) {
      var x = r.cx + Math.cos(a * Math.PI / 8) * d, z = r.cz + Math.sin(a * Math.PI / 8) * d, cx = wc(x), cz = wc(z), near1 = 1e9, e = 0;
      if (Math.abs(x) > H || Math.abs(z) > H || !passable(g, cx, cz) || (g.structures && g.structures.any && g._houseId119(cx, cz))) continue;
      C.recs.forEach(function (o) { if (o === r) return; var s = J(o).spr; near1 = Math.min(near1, hyp((s ? s.x : o.cx) - x, (s ? s.z : o.cz) - z)); });
      if (near1 < SPREAD.OPEN) continue;
      K.forEach(function (k) { if (g.sightClear(k.x, T0.heightAt(k.x, k.z) + 0.4, k.z, x, T0.heightAt(x, z) + 0.35, z)) e++; });
      var fwd = vp ? hyp(vp.x - r.cx, vp.z - r.cz) - hyp(vp.x - x, vp.z - z) : 0, sc = g._coverAtCell(cx, cz) * 1.2 - e * 1.5 - d * 0.04 - Math.max(0, fwd - 6) * 0.15 - (kinAt(g, cx, cz) === 'road' ? 0.8 : 0);
      if (sc > bs) { bs = sc; best = { x: x, z: z }; }
    }
    return best;
  }
  function spreadOut(C) {
    if (C.g.spread122 !== true) return;
    var now = C.g.time, S = [], n = 0;
    C.recs.forEach(function (r) {
      var j = J(r), s = j.spr;
      if (s && (now > s.until || hyp(r.cx - s.x, r.cz - s.z) < 5 || C.g._directContact(r) || r.supp > 0.25)) s = j.spr = null;
      if (s) { if (!r.taken) go(C, r, s.x, s.z, { mode: 'normal', then: 'defend', form: 'loose', label: 'Spreading out' }); return; }
      if (!r.taken && atHalt(C, r)) S.push(r);
    });
    for (var i = 1; i < S.length && n < 2; i++) {
      var r1 = S[i], j1 = J(r1), by = false; if (j1.sprT != null && now - j1.sprT < SPREAD.EVERY) continue;
      for (var k = 0; k < i && !by; k++) by = !J(S[k]).spr && hyp(S[k].cx - r1.cx, S[k].cz - r1.cz) < SPREAD.NEAR;
      if (!by) continue;
      j1.sprT = now; var p = placeApart(C, r1); if (!p) continue;
      j1.spr = { x: p.x, z: p.z, until: now + SPREAD.GO }; n++; C.m.sprN = (C.m.sprN || 0) + 1;
      go(C, r1, p.x, p.z, { mode: 'normal', then: 'defend', form: 'loose', label: 'Spreading out' });
    }
  }
  function advance(C, r, x, z, o) {
    var hot = C.g._directContact(r) || r.supp > 0.14, ne = nearest(C.K, r.cx, r.cz), d = hyp(x - r.cx, z - r.cz) || 1, leg = 46;
    if (r.arm !== 'armour' && (hot || (ne && ne.d < 42))) return task(C, r, 'bound', x, z);
    if (keepGap(C, r, x, z)) return null;      // (round 122, main)
    var k = Math.min(1, leg / d);
    if (o && o.via) return go(C, r, x, z, Object.assign({ mode: ne && ne.d < 95 ? 'fast' : 'normal', then: 'go', form: 'loose' }, o));
    return go(C, r, r.cx + (x - r.cx) * k, r.cz + (z - r.cz) * k, Object.assign({ mode: ne && ne.d < 95 ? 'fast' : 'normal', then: 'go', form: r.arm === 'armour' ? 'wedge' : 'loose', label: 'Pressing on' }, o || {}));
  }
  /** Is the mission driving this vehicle (so the armour doctrine leaves it alone)? */
  function drives(u) { var t = u.squad && u.squad._task; return !!(t && (t.go122 || (t.m122 && t.inPlace))); }

  // ---------------------------------------------------------------------------
  // THE DOCTRINE OF EACH ROLE — called by the commander (`Game._aiSquadDoctrine`) before its own playbook. What a role
  // here speaks for is `taken`; the rest falls through to the company attack and defence of rounds 16-119 unchanged.
  // ---------------------------------------------------------------------------
  /** THE ENEMY AS THIS SIDE KNOWS HIM: every contact seen in the last `age` seconds, where he was seen. */
  var LIVE = { };             // the module's switches for a probe's arms (none ship off)
  function known(game, T, age) {
    var out = [], now = game.time, U = game.units;
    for (var i = 0; i < U.length; i++) {
      var e = U[i];
      if (!e.alive || e.downed || e.surrendered || e.team === T || !(e.team > 0) || !A.areHostile(T, e.team)) continue;
      var c = e._contactT && e._contactT[T];
      if (c == null || now - c > age) continue;
      var p = (e._contactAt && e._contactAt[T]) || e.pos;
      out.push({ x: p.x, z: p.z, w: wt(e), veh: !!e.def.vehicle, u: e, t: c });
    }
    return out;
  }
  function near(list, x, z, r) { var s = 0; for (var i = 0; i < list.length; i++) if (hyp(list[i].x - x, list[i].z - z) <= r) s += list[i].w; return s; }
  function nearest(list, x, z) { var b = null, bd = 1e9; for (var i = 0; i < list.length; i++) { var d = hyp(list[i].x - x, list[i].z - z); if (d < bd) { bd = d; b = list[i]; } } return b ? { e: b, d: bd } : null; }

  function claim(C, r) { r.taken = true; for (var i = 0; i < r.live.length; i++) C.claimed.add(r.live[i]); }
  /** Give a section a task of the commander's own vocabulary. `inPlace` and `go122` are always written: a task of the
   *  same kind is updated in place (`_squadTask`) and would keep the last one's. */
  function task(C, r, kind, x, z, o) {
    claim(C, r);
    var H = half() - 5, sq = r.sq;
    // A TANK NEVER ASSAULTS: sent against a house or a flag it goes to where it can fire on it, behind the infantry (FM 17-33)
    if (r.arm === 'armour' && (kind === 'assault' || kind === 'counter')) return tankTo(C, r, x, z);
    // THE FIRST ORDER KEEPS THE SEATS. `_squadTask` gives a section's window claims back when its work changes, and with no
    // work before it every first order counted as a change: the houses manned at deployment were empty by the end of it
    // (Cologne: 20 of 21). A hold given to men already at their windows is entered as the work they are doing.
    if (kind === 'hold' && !sq._task && r.live.some(function (u) { return u._strSpot != null; })) sq._task = { kind: 'hold', x: x, z: z, t: C.g.time, boundT: 0, half: 0, slots: null, slotAt: null };
    return C.g._squadTask(r, kind, clamp(x, -H, H), clamp(z, -H, H), Object.assign({ inPlace: false, go122: null, m122: true }, o || {}));
  }
  /** (`game.backHome122`) A SECTION THAT IS GIVING GROUND IS LET ALONE, as the broken are, until it is out of his sight and has had its time there. The commander gave the
   *  order and its clock is his (`Game._homeStands122`): it is asked here, not kept a second time. */
  function givesGround(C, r) { var g = C.g, q = r.sq; return g.backHome122 === true && !!q._home122 && !!q._task && g._homeStands122(r); }
  /** …and one of this module's: every man straight to his place there (`march`, below). */
  function go(C, r, x, z, o) {
    var was = r.sq._m122Goal, fresh = !was || hyp(was.x - x, was.z - z) > 4;
    if (fresh) r.sq._m122Goal = { x: x, z: z };
    if (fresh && !(o && o.home)) J(r).house = undefined;            // it is leaving the house it was given
    var t = task(C, r, 'withdraw', x, z, Object.assign({ go122: 'march', mode: 'fast', smoked: true, then: null, form: null, label: null, push: false, via: false, way: null }, o || {}));
    if (t && fresh) t.there = false;
    return t;
  }
  /** THE HOUSE A SECTION WAS GIVEN: where most of its men have their windows, seated at deployment or since. Asked once; null
   *  when it has none. It is the section's until it falls (`houseLost`) or the section is ordered away (`go`). */
  function homeOf(C, r) {
    var j = J(r), B = window.Buildings122, now = C.g.time, N = typeof GRID === 'number' ? GRID : 256, by = {}, best = null, n = 0;
    if (j.house || (j.house === null && now - (j.houseT || 0) < 30)) return j.house;
    j.houseT = now; j.house = null;
    if (!B || !B.buildingAt) return null;
    r.live.forEach(function (u) {
      if (u._strSpot == null) return;
      var b = B.buildingAt(cc(u._strSpot % N), cc(Math.floor(u._strSpot / N) % N), 0);
      if (!b || b.prop) return;
      by[b.id] = (by[b.id] || 0) + 1; if (by[b.id] > n) { n = by[b.id]; best = b; }
    });
    if (best && n >= Math.max(2, r.live.length * 0.4)) j.house = { id: best.id, x: best.cx, z: best.cz, rad: Math.max(best.x1 - best.x0, best.z1 - best.z0) / 2 || 4 };
    return j.house;
  }
  /** Fallen: he is in it and none of ours is, or there is no house there any more. */
  function houseLost(C, r, h) {
    var inn = 0, B = window.Buildings122;
    r.live.forEach(function (u) { if (Math.abs(u.pos.x - h.x) < h.rad + 2 && Math.abs(u.pos.z - h.z) < h.rad + 2) inn++; });
    if (!inn && near(C.K, h.x, h.z, h.rad + 2) > 0) return true;
    if (C.g.time - (h.chk || -99) > 10) { h.chk = C.g.time; h.gone = !!(B && B.buildingAt && !B.buildingAt(h.x, h.z, 2)); }
    return !!h.gone;
  }
  function holdHere(C, r, label) {
    var rad = 6, h = r.arm === 'armour' ? null : homeOf(C, r);
    if (h && houseLost(C, r, h)) { J(r).house = null; J(r).houseT = C.g.time; h = null; }
    // in its house, wherever its men happen to have been pushed: the task stands at the house, and whoever is without a window
    // is given one there first (`_udOccupy119`, `house122`)
    if (h) return task(C, r, 'hold', h.x, h.z, { r: clamp(h.rad + 2, 6, 20), label: label || 'its house', inPlace: true, house122: h.id });
    r.live.forEach(function (u) { rad = Math.max(rad, hyp(u.pos.x - r.cx, u.pos.z - r.cz) + 2); });
    return task(C, r, 'hold', r.cx, r.cz, { r: Math.min(rad, 20), label: label || 'its position', inPlace: true, house122: 0 });
  }
  /** Can the tanks of `r` put a shell on the side of (x, z) that faces them? The point just short of it is what must be clear. */
  function bears(C, px, pz, x, z, rad) {
    var g = C.g, T0 = g.terrain, d = hyp(x - px, z - pz) || 1, k = Math.min(d * 0.5, rad + 0.8), qx = x + (px - x) / d * k, qz = z + (pz - z) / d * k;
    return g.sightClear(px, T0.heightAt(px, pz) + 0.55, pz, qx, T0.heightAt(qx, qz) + 0.5, qz);
  }
  /** A FIRING POSITION FOR TANKS ON (x, z): 90 to 220 metres off, with a clear line to it, no nearer to it than the nearest rifle
   *  section, on a road if there is one, the least drive from where they are. */
  function gunSpot(C, r, x, z, rad, f) {
    var j = J(r), now = C.g.time, best = null, bs = 1e9, fd = 1e9, a0 = f ? Math.atan2(f.cz - z, f.cx - x) : Math.atan2(r.cz - z, r.cx - x), H = half() - 6, hi = 55 + rad;
    C.recs.forEach(function (e) { if ((e.arm === 'rifle' || e.arm === 'assault') && e.str > 0) fd = Math.min(fd, hyp(e.cx - x, e.cz - z)); });
    if (fd > 1e8) fd = 0;                                // no infantry left to wait for
    if (fd + 4 > hi) return null;                        // the infantry first
    if (j.gsN && now - j.gsN.t < 8 && hyp(j.gsN.x - x, j.gsN.z - z) < 4) return null;
    var bad = (j.bad || []).filter(function (q) { return now - q.t < 180; });
    for (var a = -1.2; a <= 1.21; a += 0.3) for (var q = Math.max(22 + rad, fd + 4); q <= hi; q += 8) {
      var px = x + Math.cos(a0 + a) * q, pz = z + Math.sin(a0 + a) * q;
      if (Math.abs(px) > H || Math.abs(pz) > H || !passable(C.g, wc(px), wc(pz))) continue;
      if (bad.some(function (e) { return hyp(e.x - px, e.z - pz) < 12; })) continue;
      var k = kinAt(C.g, wc(px), wc(pz)), s = hyp(px - r.cx, pz - r.cz) + Math.abs(a) * 8 - (k === 'road' || k === 'cobble' || k === 'gravel' ? 8 : 0);
      if (s < bs && bears(C, px, pz, x, z, rad)) { bs = s; best = { x: px, z: pz }; }
    }
    j.gsN = best ? null : { x: x, z: z, t: now };
    return best;
  }
  function isGun(u) { return u.def.kind === 'atgun' || !!(u.def.towed && u.def.kind !== 'mortar' && u.def.kind !== 'artillery'); }
  function gunRec(r) { return r.arm !== 'armour' && r.live.some(isGun); }
  function hpOf(r) { return r.live.reduce(function (a, u) { return a + (u.hp > 0 ? u.hp : 0); }, 0); }
  /** A FIRING POSITION IS KEPT. A troop was told to a firing position, then behind the infantry, then to wait for it, within five
   *  to twenty-five seconds, by where everybody happened to stand that second: 160 orders in nine minutes and not a shell
   *  (Stalingrad, CITY-A's trace). Where the infantry is decides where the position is, once (`gunSpot`); after that the section
   *  drives there and fires until the house has fallen or nobody has been known in it for a minute, until it is hit (a vehicle
   *  or a tenth of what they can take), until a minute and a half after it got there, or until it proves to bear on nothing, not to
   *  be reached, or to be in front of everybody. `h`: {x, z, rad, foe, st}. Towed guns have their own rule (`gunWork`). */
  function planFor(C, r, h, f, o) {
    o = o || {};
    var p = o.here ? { x: r.cx, z: r.cz } : gunSpot(C, r, h.x, h.z, h.rad || 3, f), now = C.g.time;
    if (!p) return false;
    J(r).fp = { x: p.x, z: p.z, h: h, t: now, at: o.here ? now : 0, ok: 0, seen: now, str: r.str, hp: hpOf(r) };
    C.m.plans = (C.m.plans || 0) + 1;
    return runPlan(C, r);
  }
  function runPlan(C, r) {
    var j = J(r), p = j.fp, now = C.g.time, why = null, h, d, dh, lead = 1e9;
    if (!p) return false;
    h = p.h; d = hyp(r.cx - p.x, r.cz - p.z); dh = hyp(r.cx - h.x, r.cz - h.z);
    C.recs.forEach(function (e) { if ((e.arm === 'rifle' || e.arm === 'assault') && e.str > 0) lead = Math.min(lead, hyp(e.cx - h.x, e.cz - h.z)); });
    if (h.foe) p.seen = now;
    if (!p.at && (d < 9 || (d < 24 && now - p.t > 6 && r.live.every(function (u) { return !u.path.length; })))) p.at = now;
    if (p.at && !p.ok && r.live.some(function (u) { return u.def.vehicle && bears(C, u.pos.x, u.pos.z, h.x, h.z, h.rad || 3); })) p.ok = now;
    if (h.st === 'taken') why = 'fallen';
    else if (now - p.seen > 60) why = 'nobody there';
    else if (r.str < p.str || hpOf(r) < p.hp * 0.9) why = 'hit';
    else if (p.at && now - p.at > 90) why = 'time';
    else if (!p.at && now - p.t > 160) why = 'not reached';
    else if (p.at && !p.ok && now - p.at > 20) why = 'no line';
    else if (lead < 1e8 && dh < lead - 14) why = 'in front';
    if (why) {
      var E = C.m.planEnd || (C.m.planEnd = {}); E[why] = (E[why] || 0) + 1;
      if (why === 'hit' || why === 'not reached' || why === 'no line') { j.bad = (j.bad || []).filter(function (q) { return now - q.t < 180; }); j.bad.push({ x: p.x, z: p.z, t: now }); }
      j.fp = null; return false;
    }
    if (!p.at) { go(C, r, p.x, p.z, { mode: 'normal', then: 'defend', form: 'column', label: 'To a firing position' }); return true; }
    task(C, r, 'fire', h.x, h.z, { firm: true });
    return true;
  }
  /** WHAT A PLACE LOOKS OUT ON: the house fronts of `list` a gun standing at (px, pz) can put a shell on, no nearer than `lo` and
   *  no further than `hi`. */
  function outlook(C, px, pz, list, lo, hi) {
    var o = { w: 0, see: [] };
    list.forEach(function (q) { var d = hyp(q.h.x - px, q.h.z - pz) - q.h.rad; if (d > lo && d < hi && bears(C, px, pz, q.h.x, q.h.z, q.h.rad)) { o.w += q.w; o.see.push(q.h); } });
    return o;
  }
  /** THE FRONTS THAT MATTER round `c`: a house being assaulted, one he is known to hold, one he was last seen in, one the briefing puts
   *  him in, then every other house that is not ours yet. Ten at the most. */
  function frontsOf(C, H, targets, c) {
    var L = [], now = C.g.time;
    H.forEach(function (q) {
      var d = hyp(q.x - c.x, q.z - c.z);
      if (d <= 45 && q.st !== 'taken') L.push({ h: q, d: d, w: targets.indexOf(q) >= 0 ? 4 : q.foe ? 3 : now - (q.fT == null ? -999 : q.fT) < 300 ? 2.5 : q.sus ? 2 : 1 });
    });
    L.sort(function (a, b) { return b.w - a.w || a.d - b.d; });
    return L.slice(0, 10);
  }
  /** A gun's place against `c`: of the ground within its range and behind the infantry, what looks out on the most of those fronts for the
   *  least hauling (a held house is worth three others; seeing all of them is worth sixty units of road). Where it stands, if that will do. */
  function gunGround(C, r, u, c, list, f, lead, lo, hi) {
    var j = J(r), now = C.g.time, W = 0, H = half() - 6, a0 = Math.atan2(f.cz - c.z, f.cx - c.x), cand = [], best = null, bs = -1e9, d0 = hyp(u.pos.x - c.x, u.pos.z - c.z);
    if (j.gsN && now - j.gsN.t < 20 && hyp(j.gsN.x - c.x, j.gsN.z - c.z) < 8) return null;
    var bad = (j.bad || []).filter(function (q) { return now - q.t < 180; }), ok = function (x, z) { return !bad.some(function (e) { return hyp(e.x - x, e.z - z) < 6; }); };
    list.forEach(function (q) { W += q.w; });
    if (!u.path.length && !u.limbered && d0 > lead - 4 && ok(u.pos.x, u.pos.z)) cand.push({ x: u.pos.x, z: u.pos.z, k: -15 });
    for (var a = -1.2; a <= 1.21; a += 0.3) for (var q = Math.max(lo + 12, lead + 2); q <= hi; q += 8) {
      var px = c.x + Math.cos(a0 + a) * q, pz = c.z + Math.sin(a0 + a) * q;
      if (Math.abs(px) > H || Math.abs(pz) > H || !passable(C.g, wc(px), wc(pz)) || !ok(px, pz)) continue;
      var k = kinAt(C.g, wc(px), wc(pz));
      cand.push({ x: px, z: pz, k: hyp(px - u.pos.x, pz - u.pos.z) * 0.6 + Math.abs(a) * 8 - (k === 'road' || k === 'cobble' || k === 'gravel' ? 8 : 0) });
    }
    cand.sort(function (p, q) { return p.k - q.k; });
    for (var i = 0; i < cand.length && i < 40 && !(best && 60 - cand[i].k <= bs); i++) {
      var o = outlook(C, cand[i].x, cand[i].z, list, lo, hi), s = 60 * o.w / W - cand[i].k;
      if (o.w >= Math.min(3, W) && s > bs) { bs = s; best = { x: cand[i].x, z: cand[i].z, n: o.see.length }; }
    }
    j.gsN = best ? null : { x: c.x, z: c.z, t: now };
    return best;
  }
  /** Lay a gun on a house and keep it laid (null: cease fire, and stay ready). Whatever it has in its own sights comes first, as long as it
   *  is shooting at it. An order of the computer's onto ground where nobody has been seen for twenty seconds is refused, and ends (round
   *  94's fire discipline); a man at a window shows himself less often than that, so the order is renewed here while it stands, and
   *  never given over our own men's heads. */
  function lay(C, u, h) {
    var now = C.g.time, ga = u.groundAtk, tg = u.target && u.target.alive && !u.target.downed ? u.target : null;
    if (u.path.length || !u.orderAttackGround) return;
    if (tg !== u._m122Tg) { u._m122Tg = tg; u._m122TgT = now; }
    if (tg && ((tg.def && tg.def.vehicle) || now - u._m122TgT < 12 || now - (u._lastShotT == null ? -99 : u._lastShotT) < 12)) return;
    if (!h) { if (ga && ga.m122) { u.groundAtk = null; if (u.state === 'attack') u.state = 'idle'; } return; }
    if (ga && hyp(ga.x - h.x, ga.z - h.z) < 3) { ga._chkT = now + 4; ga.m122 = true; return; }
    u.orderAttackGround(h.x, h.z, true); ga = u.groundAtk;
    if (!(ga && hyp(ga.x - h.x, ga.z - h.z) < 3)) {
      if (hyp(u.pos.x - h.x, u.pos.z - h.z) >= (u.def.rng || 0) * 0.95 || (u._friendlyNearPoint && u._friendlyNearPoint(h.x, h.z, u._dangerClose()))) return;
      ga = u.groundAtk = { x: h.x, z: h.z, fired: false }; u.target = null; u.state = 'attack'; u.hold = false; u.path = [];
    }
    ga._chkT = now + 4; ga.m122 = true; C.m.gunLaid = (C.m.gunLaid || 0) + 1;
  }
  /** A TOWED GUN IN THE TOWN. It costs a minute to hitch up, haul and lay, so it is not sent after the one man who shows himself (Stalingrad:
   *  three positions reached, each left after ten seconds for want of a line to that house, and not a round in the battle). Its
   *  place is chosen by the ground it looks out on (`gunGround`): the fronts of the houses round the one its infantry is at, or round the
   *  objective once they are near it, inside its own range and behind them. There it stays four minutes at the least with nothing in sight,
   *  and as long as there is anything to do from there: it fires at the house a section has been ordered to take, else at one he is known
   *  to hold, else, a few rounds at a time, where he was last seen; else it waits, laid. If the last steps cost it the line it is
   *  manhandled to where it has one. It leaves when it is hit hard, when it is in front of everybody, when all of that is ours, or when
   *  the infantry has gone on. */
  function gunWork(C, r, vp, H, targets, foot) {
    var g = C.g, m = C.m, now = g.time, j = J(r), p = j.gp, u = r.live.filter(isGun)[0], f = null, fd = 1e9, why = null;
    if (!u || !foot.length) return false;
    var hi = Math.min(105, (u.def.rng || 60) * 0.92), lo = Math.max(10, (u.def.minRng || 0) + 2), still = !u.path.length, leadTo = function (c) { var b = 1e9; foot.forEach(function (q) { b = Math.min(b, hyp(q.cx - c.x, q.cz - c.z)); }); return b; };
    foot.forEach(function (q) { var e = hyp(q.cx - u.pos.x, q.cz - u.pos.z); if (e < fd) { fd = e; f = q; } });
    if (p) {
      var L = frontsOf(C, H, targets, p.c), dt = Math.max(0, now - p.last), lead = leadTo(p.c), tk = r.sq._task;
      p.last = now;
      if (!p.at && still && (hyp(u.pos.x - p.x, u.pos.z - p.z) < 4 || (now - p.t > 4 && tk && tk.go122 && tk.there))) { p.at = now; p.seeT = -99; if (!p.at0) p.at0 = now; }
      if (hyp(u.pos.x - p.c.x, u.pos.z - p.c.z) < lead - 14) { if (!p.frT) p.frT = now; } else p.frT = 0;
      if (hpOf(r) < p.hp * 0.6) why = 'hit';
      else if (!L.length) why = 'fallen';
      else if (!p.at && now - p.t > p.due) why = 'not reached';
      else if (p.frT && now - p.frT > 20) why = 'in front';
      else if (p.at) {
        if (now - p.seeT > 15) { p.see = outlook(C, u.pos.x, u.pos.z, L, lo, hi).see; p.seeT = now; }
        m.gunAt = (m.gunAt || 0) + dt;
        // the house: what a section has been told to take, then what he is known to hold, then where he was last; never one our men are at
        var a = null, av = 0;
        p.see.forEach(function (h) {
          var or = targets.indexOf(h) >= 0, v = h.foe ? 5 : now - (h.fT == null ? -999 : h.fT) < 300 ? 3 : 0, few = (p.pre[h.id] || 0) < 24;
          if (h.st === 'taken') return;
          if (or) v += v ? 4 : few ? (h.sus ? 3 : 1.5) : 0; else if (!v && h.sus && few) v = 1;
          if (v && h === p.aim) v += 0.5;
          if (v > av && !(u._friendlyNearPoint && u._friendlyNearPoint(h.x, h.z, u._dangerClose()))) { av = v; a = h; }
        });
        // seen in the last minute and a half: steady fire. Not since: three or four rounds of every forty-five seconds. Never seen: five in all
        var on = a && (a.foe || (now - p.at) % 45 < 18);
        if (on && !a.foe && a.fT == null) p.pre[a.id] = (p.pre[a.id] || 0) + dt;
        if (a) { p.busy = now; m.gunAim = (m.gunAim || 0) + dt; }
        p.aim = a;
        var gone = hyp(vp.x - p.c.x, vp.z - p.c.z) > 50 && !targets.some(function (h) { return hyp(h.x - p.c.x, h.z - p.c.z) < 45; });
        if (!p.see.length) {
          // the last steps cost it the line: by hand, to where it has one
          var b = null, bw = 0;
          if (p.sh < 2) for (var q = 0; q < 16; q++) { var R = q < 8 ? 6 : 12, x = u.pos.x + Math.cos(q * 0.7854) * R, z = u.pos.z + Math.sin(q * 0.7854) * R; if (!passable(g, wc(x), wc(z))) continue; var o = outlook(C, x, z, L, lo, hi); if (o.w - R * 0.05 > bw) { bw = o.w - R * 0.05; b = { x: x, z: z }; } }
          if (b) { p.sh++; p.x = b.x; p.z = b.z; p.at = 0; p.t = now; p.due = 90; m.gunShift = (m.gunShift || 0) + 1; }
          else why = 'no line';
        } else if (now - p.busy > 60 && now - p.at0 > (gone ? 90 : 240)) why = 'time';
        if (!why && p.at) {
          task(C, r, 'hold', r.cx, r.cz, { r: 8, label: a ? 'In action' : 'Laid and waiting', inPlace: true, house122: 0 });
          r.live.forEach(function (w) { if (isGun(w)) lay(C, w, on ? a : null); });
          return true;
        }
      }
      if (!why) { go(C, r, p.x, p.z, { mode: 'normal', then: 'defend', form: 'column', label: 'To a firing position' }); return true; }
      var E = m.planEnd || (m.planEnd = {}); E['gun: ' + why] = (E['gun: ' + why] || 0) + 1;
      if (why === 'hit' || why === 'not reached' || why === 'no line') { j.bad = (j.bad || []).filter(function (e) { return now - e.t < 180; }); j.bad.push({ x: p.x, z: p.z, t: now }); }
      r.live.forEach(function (w) { if (isGun(w)) lay(C, w, null); });
      j.gp = null;
    }
    // a new place: against the house its infantry is at, else against the objective once they are near it
    var c = null, cd = 80;
    targets.forEach(function (h) { var e = hyp(h.x - f.cx, h.z - f.cz) - 30; if (e < cd) { cd = e; c = h; } });
    H.forEach(function (h) { if (!h.foe || h.st === 'taken') return; var e = hyp(h.x - f.cx, h.z - f.cz); if (e < cd) { cd = e; c = h; } });
    if (!c && hyp(vp.x - f.cx, vp.z - f.cz) < 80) c = vp;
    if (!c) return false;
    var L1 = frontsOf(C, H, targets, c), s = L1.length ? gunGround(C, r, u, c, L1, f, leadTo(c), lo, hi) : null;
    if (!s) return false;
    var far = hyp(u.pos.x - s.x, u.pos.z - s.z);
    j.gp = { x: s.x, z: s.z, c: { x: c.x, z: c.z }, t: now, at: 0, at0: 0, last: now, busy: now, hp: hpOf(r), due: 60 + far * 4.5, see: [], seeT: -99, sh: 0, aim: null, pre: {}, frT: 0, n: s.n };
    m.plans = (m.plans || 0) + 1;
    if (far < 3) task(C, r, 'hold', r.cx, r.cz, { r: 8, label: 'Laid and waiting', inPlace: true, house122: 0 });
    else go(C, r, s.x, s.z, { mode: 'normal', then: 'defend', form: 'column', label: 'To a firing position' });
    return true;
  }
  /** The tanks against a place that is no house of the clearing (a flag, the killing ground, a house lost): the same. */
  function tankTo(C, r, x, z, rad, f) {
    var j = J(r), p = j.fp, d = hyp(r.cx - x, r.cz - z), lead = 1e9; rad = rad || 3;
    if (p && hyp(p.h.x - x, p.h.z - z) > 8) j.fp = null;
    if (runPlan(C, r)) return r.sq._task;
    C.recs.forEach(function (e) { if ((e.arm === 'rifle' || e.arm === 'assault') && e.str > 0) { var q = hyp(e.cx - x, e.cz - z); if (q < lead) { lead = q; if (!f) f = e; } } });
    var h = { x: x, z: z, rad: rad, foe: 1, st: null };
    if (planFor(C, r, h, f, { here: d < 62 + rad && (d > lead || lead > 1e8) && bears(C, r.cx, r.cz, x, z, rad) })) return r.sq._task;
    return holdHere(C, r, 'behind the infantry');
  }
  function J(r) { return r.sq._m122 || (r.sq._m122 = {}); }
  function strOf(r) { return r.str; }

  /** One leg of a way back that he cannot see into: of five ways on, the one least looked into from where he is known to
   *  be, that still gets nearer. */
  function coveredLeg(game, rec, t) {
    var K = known(game, rec.live[0].team, 30).slice(0, 8), d0 = hyp(t.x - rec.cx, t.z - rec.cz), T0 = game.terrain, a0 = Math.atan2(t.z - rec.cz, t.x - rec.cx), best = null, bs = -1e9, L = Math.min(32, d0), H = half() - 6;
    if (!K.length || d0 < 24) return { x: t.x, z: t.z };
    for (var q = -2; q <= 2; q++) {
      var a = a0 + q * 0.5, x = rec.cx + Math.cos(a) * L, z = rec.cz + Math.sin(a) * L, e = 0;
      if (Math.abs(x) > H || Math.abs(z) > H || !passable(game, wc(x), wc(z))) continue;
      [0.5, 1].forEach(function (f) { var px = rec.cx + (x - rec.cx) * f, pz = rec.cz + (z - rec.cz) * f, y = T0.heightAt(px, pz) + 0.35; K.forEach(function (k) { if (game.sightClear(k.x, T0.heightAt(k.x, k.z) + 0.4, k.z, px, y, pz)) e += k.veh ? 1.6 : 1; }); });
      var sc = (d0 - hyp(t.x - x, t.z - z)) / L * 1.1 - e / (K.length * 2) * 1.6 + game._coverAtCell(wc(x), wc(z)) * 0.3;
      if (sc > bs) { bs = sc; best = { x: x, z: z }; }
    }
    return best || { x: t.x, z: t.z };
  }
  /** Men on their feet and going, with the leg protected from everything that would stop it (`going`). */
  function march(game, rec, t0) {
    var sq = rec.sq, t = t0;
    if (t0.way) return walkWay(game, rec, t0);
    if (t0.via && hyp(t0.x - rec.cx, t0.z - rec.cz) > 20) {
      var v = sq._m122V;
      if (!v || hyp(v.gx - t0.x, v.gz - t0.z) > 4 || hyp(v.x - rec.cx, v.z - rec.cz) < 9 || game.time - v.t > 45) { v = coveredLeg(game, rec, t0); v.gx = t0.x; v.gz = t0.z; v.t = game.time; sq._m122V = v; }
      t = { x: v.x, z: v.z, mode: t0.mode, form: t0.form, then: 'go', label: t0.label };
      marchTo(game, rec, t);
      return false;
    }
    return marchTo(game, rec, t);
  }
  function marchTo(game, rec, t) {
    var sq = rec.sq, now = game.time, men = rec.live, mode = t.mode || 'fast', gl = sq._m122S;
    if (!gl || hyp(gl.x - t.x, gl.z - t.z) > 4 || gl.n !== men.length) {
      var ang = Math.atan2(t.x - rec.cx, t.z - rec.cz), veh = men.some(function (u) { return u.def.vehicle || u.def.towed; });
      gl = sq._m122S = { x: t.x, z: t.z, n: men.length, s: game._formationSlots(men.length, t.x, t.z, ang, t.form || (mode === 'normal' ? 'column' : 'loose'), !veh) };
    }
    var there = 0;
    for (var i = 0; i < men.length; i++) {
      var u = men[i], s = (gl.m && gl.m.get(u)) || gl.s[i % gl.s.length] || gl;
      if (u.embarkedIn || u.immobilized || u.garrison || u.ccState === 'routed') { there++; continue; }
      if (hyp(u.pos.x - s.x, u.pos.z - s.z) < (u.def.vehicle ? 7 : gl.tol || 3.2) || (u._m122At && hyp(u.pos.x - u._m122At.x, u.pos.z - u._m122At.z) < 2 && hyp(s.x - u._m122At.gx, s.z - u._m122At.gz) < 2)) { there++; if (u._m122Go) arrive(game, u, t); continue; }
      if (u.path.length && now < (u._m122Go || 0)) continue;
      if (now - (u._m122P == null ? -99 : u._m122P) < 1.3) continue;
      if (u._cc && u._cc().rank >= 3 && u._cc().rank < 6) continue;      // face down: he goes when it lifts
      u._m122P = now;
      if (isGun(u) && !u.limbered && hyp(u.pos.x - s.x, u.pos.z - s.z) > 16) { u.limbered = true; u.setupT = 2; u.target = null; u.groundAtk = null; continue; }
      if (isGun(u) && u.setupT > 0) continue;
      loosen(u);
      u._setPathTo(s.x, s.z);
      if (!u.path.length) { u._m122At = { x: u.pos.x, z: u.pos.z, gx: s.x, gz: s.z }; continue; }
      if (u._pathPartial) u._m122At = null;
      u._commitMove(8); u.state = 'advance'; u.explicit = false; u._aiLeg = false; u._bound = null;
      u.moveMode = u.fatState === 'Winded' && mode === 'fast' ? 'normal' : mode;
      u._m122Go = now + 12; u._m122At = null;
    }
    sq.task = t.label || (mode === 'sneak' ? 'Moving up unseen' : mode === 'normal' ? 'On the march' : 'Falling back');
    return there >= Math.max(1, Math.ceil(men.length * 0.7));
  }
  /** A WAY THAT WAS LOOKED FOR (`wayHome`), walked as it was found: every man down to the door it leaves by, then point by point. His own search
   *  would take the shortest route, and from a house on the enemy's street that is the street. */
  function walkWay(game, rec, t) {
    var W = t.way, now = game.time, men = rec.live, there = 0;
    men.forEach(function (u) {
      var P = (W.per && W.per.get(u)) || W.pts, end = P[P.length - 1];      // (round 122, `wayIn122`: each has his own place in the file)
      if (u.embarkedIn || u.immobilized || u.garrison || u.ccState === 'routed') { there++; return; }
      if (hyp(u.pos.x - end.x, u.pos.z - end.z) < (W.per ? 1.6 : 4.5)) { there++; if (u._m122Go) arrive(game, u, t); return; }
      if (u.path.length && now < (u._m122Go || 0)) return;
      if (now - (u._m122P == null ? -99 : u._m122P) < 1.3) return;
      if (u._cc && u._cc().rank >= 3 && u._cc().rank < 6) return;        // face down: he goes when it lifts
      u._m122P = now;
      if (isGun(u) && !u.limbered) { u.limbered = true; u.setupT = 2; u.target = null; u.groundAtk = null; return; }
      if (isGun(u) && u.setupT > 0) return;
      loosen(u);
      // the point of it nearest to him; a man still in the house goes to its door, whatever lies nearer through the wall
      var k = 0, bd = 1e9; P.forEach(function (p, n) { var d = hyp(p.x - u.pos.x, p.z - u.pos.z); if (d < bd) { bd = d; k = n; } });
      if (W.next && k + 1 < P.length && hyp(P[k + 1].x - u.pos.x, P[k + 1].z - u.pos.z) <= hyp(P[k + 1].x - P[k].x, P[k + 1].z - P[k].z)) k++;      // (round 122, `wayIn122`) past it already
      if ((u.lvl | 0) > 0 || (W.house && houseAt(game, u.pos.x, u.pos.z) === W.house)) k = 0;
      u._setPathTo(P[k].x, P[k].z, 0);
      if (!u.path.length && hyp(P[k].x - u.pos.x, P[k].z - u.pos.z) > 1.6) return;
      u.path = u.path.concat(P.slice(k + 1).map(function (p) { return { x: p.x, z: p.z, lvl: 0 }; })); u.pathIdx = 0;
      if (!u.path.length) return;
      u._m122Go = now + 8 + W.len * (A.TILE || 1.5) / 0.3; u._m122At = null; u._commitMove(u._m122Go - now);
      u.state = 'advance'; u.explicit = false; u._aiLeg = false; u._bound = null; u.moveMode = u.fatState === 'Winded' ? 'normal' : t.mode || 'fast';
    });
    rec.sq.task = t.label || 'Falling back';
    return there >= Math.max(1, Math.ceil(men.length * 0.7));
  }
  function loosen(u) {
    u.hold = false; u._strSpot = null; u._gunSpot = null; u.groundAtk = null; if (!u.def.vehicle) u.target = null;
    if (u.posture !== 'normal') { if (u._setPosture) u._setPosture('normal'); else u.posture = 'normal'; }
    if (u.dugin) { u.dugin = 0; if (u._clearDigIn) u._clearDigIn(); }
    if (u.digT > 0 && u._clearDigIn) u._clearDigIn();
  }
  function arrive(game, u, t) {
    u._m122Go = 0; u._m122At = { x: u.pos.x, z: u.pos.z, gx: u.pos.x, gz: u.pos.z };
    u.path = []; if (u._releaseMove) u._releaseMove();
    if ((u.def.towed || isGun(u)) && u.limbered) { u.limbered = false; u.setupT = 3; }
    if (t.then === 'go') return;
    u.hold = true; u.anchor.copy(u.pos); u.state = 'idle';
    if (t.then === 'watch') u.posture = 'hide';
    else if (t.then === 'ambush') u.posture = 'ambush';
    else { u.posture = 'defend'; if (t.then === 'dig' && !u.def.vehicle && !u.def.towed && !u.dugin && !(u.digT > 0) && u.orderDigIn) u.orderDigIn(); }
  }
  // ---------------------------------------------------------------------------
  // THE WAY HOME OF A POST (main, 25 Dec; CITY-B's three battles at Cologne: eleven of fifteen fell, every one of them in the street, thirty-nine to
  // sixty-four seconds after they had been called in, and nobody in the house). An outpost goes back unseen, or by day it does not go: FM 7-10 and
  // HDv 300 both have the way back reconnoitred before the post is manned. So it asks for one: over the ground a man on foot can walk, by the doors
  // and breaches there are, never through a place that an enemy known in the last minute and a half can see from where he was last seen. The eyes
  // are the game's own (`sightClear`: walls, crops, mist and smoke), as far as they carry in this light. A room is out of sight. Where there is no such way,
  // the wall of the next house is asked for one: men at Ortona and Stalingrad went from house to house through it (`Game._mouseHole119`, twenty seconds).
  // HID: so many cells unseen, sixty metres, or no way. LOOK: lines of sight a tick. FOES: eyes. AGAIN: seconds until it is asked again.
  // AND NOT ALONG THE STREET HE WILL COME UP (second version, CITY-B's three battles of 14:20: 204 m of Friesenstrasse, because nobody stood in it yet; two men of
  // fifteen lived). Two hundred metres are two minutes and more, and he does not stay where he was seen: the COME nearest are followed up to the house by the way
  // a man on foot takes, and they look from there as well, twelve and sixty metres before its wall. DOOR: with one of them within forty metres nobody turns his back on him.
  // ---------------------------------------------------------------------------
  var WAY = { HID: 10, MAX: 60, CELLS: 2500, LOOK: 240, FOES: 8, NEAR: 4, HOLE: 14, AGAIN: 20, SMOKE: 6, COME: 3, DOOR: 10 };
  function houseAt(g, x, z) { var S = g.structures; return S && S.any && g._houseId119 && S.has(wc(x), wc(z)) ? g._houseId119(wc(x), wc(z)) || 0 : 0; }
  /** A man on foot can stand there: ground he can walk, nothing in it that stops him, and in a building a floor. */
  function footing(g, x, z) {
    var G = A.grid(), S = g.structures, O = g.obstacles, T0 = g.terrain; if (x < 1 || z < 1 || x >= G - 1 || z >= G - 1) return false;
    if (T0.typePassable) { if (!T0.typePassable(x, z)) return false; if (O && O.blocked && O.blocked(x, z) && !(O.footThrough && O.footThrough(x, z))) return false; } else if (!passable(g, x, z)) return false;
    return !S || !S.any || !S.has(x, z) || S.standable(x, z, 0);
  }
  /** Where he stands when he comes up to house `id` by the way P: two cells before its wall, and ten. */
  function comesUp(g, P, id) {
    var out = [], n = 0, a = null, T1 = A.TILE || 1.5;
    for (var i = P.length - 1; i >= 0 && n < 10; i--) {
      var q = P[i], b = { x: q.gx != null ? cc(q.gx) : q.x, z: q.gz != null ? cc(q.gz) : q.z }, k = a ? Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z)) / T1)) : 1;
      for (var s = 1; s <= k && n < 10; s++) { var p = a ? { x: a.x + (b.x - a.x) * s / k, z: a.z + (b.z - a.z) * s / k } : b; if (id && houseAt(g, p.x, p.z) === id) continue; n++; if (n === 2 || n === 10) out.push(p); }
      a = b;
    }
    return out;
  }
  /** Put the question: who looks, from where the men go, and where home is. */
  function askWay(C, r, noHole) {
    var g = C.g, m = C.m, S = g.structures, B = window.Buildings122, T0 = g.terrain, G = A.grid(), vis = g.visScale ? g.visScale() : 1, by = {}, ids = {}, s0 = sOf(m, { x: r.cx, z: r.cz }), F = m.front,
      Q = { foes: [], hot: null, k: [], v: [], l: new Map(), p: new Map(), done: new Set(), seen: new Map(), hole: new Map(), eyes: {}, best: -1, bs: -1e9, n: 0, s0: s0, goal: s0 + clamp(F.d + 2 - s0, 15, 45), way: null };
    C.K90.map(function (e) { return { e: e, d: hyp(e.x - r.cx, e.z - r.cz) }; }).sort(function (a, b) { return a.d - b.d || (a.e.u.id || 0) - (b.e.u.id || 0); }).forEach(function (q) {
      var e = q.e, u = e.u, k = (wc(e.z) >> 1) * 4096 + (wc(e.x) >> 1); if (by[k] || Q.foes.length >= WAY.FOES) return; by[k] = 1;
      var here = hyp(u.pos.x - e.x, u.pos.z - e.z) < 1.5 && u.pos.y != null;                              // upstairs, if that is where he was seen
      Q.foes.push({ x: e.x, z: e.z, y: (here ? u.pos.y : T0.heightAt(e.x, e.z)) + ((e.veh && u.def.eyeH) || 0.4), r: (u._reach ? u._reach() : 75) * vis });
    });
    var PF = g.pathfinder, hm = J(r).house || { x: r.cx, z: r.cz, id: 0 };
    if (PF && PF.find) Q.foes.slice(0, WAY.COME).forEach(function (e) {
      // (`postWay122`) the game's search gives a way without the place it begins at: the leg from him to his first corner was missing, and nothing was ever found
      // (CITY-B, 25 Dec: 115 questions, not one point)
      var up = PF.find(wc(e.x), wc(e.z), wc(hm.x), wc(hm.z)) || []; if (g.postWay122 === true && up.length) up = [{ x: e.x, z: e.z }].concat(up);
      comesUp(g, up, hm.id).forEach(function (p) { if (!Q.foes.some(function (o) { return hyp(o.x - p.x, o.z - p.z) < 4.5; })) Q.foes.push({ x: p.x, z: p.z, y: T0.heightAt(p.x, p.z) + 0.4, r: e.r, come: true }); });
    });
    if (S && S.fires) S.fires.forEach(function (f) { if (!f.L) for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) Q.seen.set((f.gz + j) * G + f.gx + i, 1); });
    var put = function (x, z, l, hole) { var k = z * G + x; if (Q.l.has(k) && Q.l.get(k) <= l) return; Q.l.set(k, l); Q.p.set(k, -1); if (hole) Q.hole.set(k, hole); else Q.hole.delete(k); push(Q, l + ahead(Q, m, x, z), k); };
    r.live.forEach(function (u) {
      if (u.def.vehicle) return; var b = houseAt(g, u.pos.x, u.pos.z) && B && B.buildingAt ? B.buildingAt(u.pos.x, u.pos.z, 0) : null;
      if (!b || b.prop || !b.cells) { if (footing(g, wc(u.pos.x), wc(u.pos.z))) put(wc(u.pos.x), wc(u.pos.z), 0); return; }
      if (ids[b.id]) return; ids[b.id] = 1; Q.house = b.id;
      b.cells.forEach(function (c) { if (footing(g, c.x, c.z)) put(c.x, c.z, 0); });
    });
    // …and through a wall it shares with the next house: a pick and twenty seconds, if nobody is known in there
    if (Q.house && !noHole && g.mousehole119 === true && g._mouseHole119 && S.wallKind && window.Structures) (B.buildingAt(r.cx, r.cz, 3) || { cells: [] }).cells.forEach(function (c) {
      [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(function (d, e) {
        var x = c.x + d[0], z = c.z + d[1], h = houseAt(g, cc(x), cc(z)); if (!h || h === Q.house || !footing(g, x, z) || !S.wallMat(c.x, c.z, 0, e) || S.wallKind(c.x, c.z, 0, e) !== window.Structures.K_SOLID || near(C.K90, cc(x), cc(z), 7) > 0) return;
        put(x, z, WAY.HOLE, { a: Q.house, b: h, x: c.x, z: c.z });
      });
    });
    return Q;
  }
  function ahead(Q, m, x, z) { return Math.max(0, (Q.goal - sOf(m, { x: cc(x), z: cc(z) })) / (A.TILE || 1.5)); }
  function push(Q, k, v) { var K = Q.k, V = Q.v, a = K.length; K.push(k); V.push(v); while (a) { var b = (a - 1) >> 1; if (K[b] <= k) break; K[a] = K[b]; V[a] = V[b]; a = b; } K[a] = k; V[a] = v; }
  function pop(Q) { var K = Q.k, V = Q.v, v = V[0], k = K.pop(), w = V.pop(), n = K.length, a = 0; if (n) { for (;;) { var b = a * 2 + 1; if (b >= n) break; if (b + 1 < n && K[b + 1] < K[b]) b++; if (K[b] >= k) break; K[a] = K[b]; V[a] = V[b]; a = b; } K[a] = k; V[a] = w; } return v; }
  /** A bit of the search. True when it is over: `Q.way`, or none. The cell nearest home first, and none that is looked at. */
  function seekWay(C, Q, lines) {
    var g = C.g, m = C.m, S = g.structures, T0 = g.terrain, G = A.grid(), end = -1;
    while (Q.k.length && end < 0) {
      if (lines <= 0) return false;
      var c = pop(Q); if (Q.done.has(c)) continue; var x = c % G, z = Math.floor(c / G), l = Q.l.get(c), px = cc(x), pz = cc(z), start = Q.p.get(c) === -1;
      if (Q.seen.get(c)) continue;
      if (!start && !houseAt(g, px, pz)) {
        var y = T0.heightAt(px, pz) + 0.35, who = -1;
        for (var i = 0; i < Q.foes.length && who < 0; i++) { var e = Q.foes[i], d = hyp(e.x - px, e.z - pz); if (d < WAY.NEAR) who = i; else if (d <= e.r) { lines--; if (g.sightClear(e.x, e.y, e.z, px, y, pz)) who = i; } }
        if (who >= 0) { Q.seen.set(c, 1); if (l <= 5) Q.eyes[who] = (Q.eyes[who] || 0) + 1; continue; }
      }
      Q.done.add(c); Q.n++; var s = sOf(m, { x: px, z: pz });
      if (s >= Q.goal && !start) { end = c; break; }
      if (l >= WAY.HID && s >= Q.s0 - 6 && s > Q.bs) { Q.bs = s; Q.best = c; }
      if (l >= WAY.MAX || Q.n >= WAY.CELLS) continue;
      for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; var a = x + dx, b = z + dz, k = b * G + a; if (Q.done.has(k) || Q.seen.get(k) || !footing(g, a, b)) continue;
        if (S && S.any && !S.canCross(x, z, 0, dx, dz)) continue; if (dx && dz && (!footing(g, a, z) || !footing(g, x, b))) continue;
        var n = l + (dx && dz ? 1.414 : 1); if (Q.l.has(k) && Q.l.get(k) <= n) continue; Q.l.set(k, n); Q.p.set(k, c); push(Q, n + ahead(Q, m, a, b), k);
      }
    }
    if (end < 0) end = Q.best; if (end < 0) return true;
    var L = [], q = end; while (q >= 0) { L.push(q); q = Q.p.get(q); } L.reverse();
    var pts = [], lx = 0, lz = 0; L.forEach(function (v, n) { var vx = v % G, vz = Math.floor(v / G), ux = n ? vx - L[n - 1] % G : 0, uz = n ? vz - Math.floor(L[n - 1] / G) : 0; if (pts.length > 1 && ux === lx && uz === lz) pts.pop(); pts.push({ x: cc(vx), z: cc(vz) }); lx = ux; lz = uz; });      // (the turns only)
    Q.way = { pts: pts, len: Q.l.get(end), cells: L.length, home: end !== Q.best, house: houseAt(g, pts[0].x, pts[0].z), hole: Q.hole.get(L[0]) || null };
    return true;
  }
  /** THE POST'S QUESTION, asked while it wants to come in: the way, or null, and then it stays and fights and asks again. `atOnce`: he is in the house. */
  function wayHome(C, r, j, atOnce) {
    var g = C.g, now = g.time, W;
    if (j.way && now - j.way.t < 8) return j.way; j.way = null;
    if (!j.ask) { if (!atOnce && j.askT != null && now - j.askT < j.askIn) return null; j.ask = askWay(C, r, j.noHole); C.m.asks = (C.m.asks || 0) + 1; }
    if (!seekWay(C, j.ask, atOnce ? 2500 : WAY.LOOK)) return null;
    var Q = j.ask; W = Q.way; j.ask = null; j.askT = now; j.askIn = W ? 0 : WAY.AGAIN;       // (a way found and not taken, for want of a lull, is looked at again when it is eight seconds old)
    if (W && W.hole) {
      // the hole first: one man at the wall, the others at their windows; asked again as soon as it is through
      var u = r.live.filter(function (q) { return !q.downed && houseAt(g, q.pos.x, q.pos.z) === W.hole.a; }).sort(function (a, b) { return hyp(a.pos.x - cc(W.hole.x), a.pos.z - cc(W.hole.z)) - hyp(b.pos.x - cc(W.hole.x), b.pos.z - cc(W.hole.z)); })[0];
      if (u && !atOnce && g._mouseHole119(u, W.hole.a, W.hole.b, -1)) { j.askIn = 2; if (!j.holeT) { j.holeT = now; note(C.m, g, 'post hole', { a: W.hole.a, b: W.hole.b }); } if (now - j.holeT > 90) j.noHole = true; }
      else if (!atOnce) { j.noHole = true; j.askIn = 0; }                     // (no such wall, or nobody to make it: asked again at once, by the doors alone)
      return null;
    }
    if (W) { W.t = now; return (j.way = W); }
    if (!j.stays) { j.stays = 1; note(C.m, g, 'post stays', { looked: Q.n, eyes: Q.foes.length }); say(g, C.T, '⌂ No way back for the outpost that the enemy does not see: it fights from its house.'); }
    // smoke makes one: between the door and whoever looks at it
    var at0 = null; for (var i in Q.eyes) if (!Q.foes[i].come && (at0 == null || Q.eyes[i] > Q.eyes[at0])) at0 = i;      // (not where nobody is yet)
    if (!atOnce && at0 != null && (j.smk | 0) < 2 && smoke(C, r, Q.foes[at0].x, Q.foes[at0].z)) { j.smk = (j.smk | 0) + 1; j.askIn = WAY.SMOKE; }
    return null;
  }
  /** The post cannot stay: he is in its house, or it burns, or it is down. In the open: he is on top of it. */
  function postLost(C, r, j) {
    var g = C.g, h = j.house, S = g.structures; if (!h) return near(C.K, r.cx, r.cz, 5) > 0; if (h.gone) return true;
    if (S && S.fires && S.fires.some(function (f) { return Math.abs(cc(f.gx) - h.x) <= h.rad + 1 && Math.abs(cc(f.gz) - h.z) <= h.rad + 1; })) return true;
    return C.K.some(function (e) { return !e.veh && Math.abs(e.x - h.x) <= h.rad + 1 && Math.abs(e.z - h.z) <= h.rad + 1 && houseAt(g, e.x, e.z) === h.id; });
  }

  /** `Game._squadRun` hands over a section whose task is this module's (`go122`). */
  function run(game, rec, t) {
    if (t.go122 === 'lurk') {
      // LYING UP: nobody moves, nobody is fetched or sent to a window, and the position is camouflaged — a halt with a
      // column coming, not a defence. Fire is held in `holds`
      rec.sq._closeDue = game.time + 4; rec.sq.task = 'Lying in wait';
      rec.live.forEach(function (u) {
        if (u.path.length) { u.path = []; if (u._releaseMove) u._releaseMove(); u.state = 'idle'; }
        u._bound = null; u.hold = true; u.groundAtk = null; if (u.posture !== 'hide') u.posture = 'hide';
        u._stealthUntil = game.time + 1.5; u._stealthFieldMul = 0.42; u._m122Lurk = game.time + 1.5;
      });
      return;
    }
    if (t.go122 === 'march') { if (march(game, rec, t) && !t.there) { t.there = true; t.thereT = game.time; } return; }
  }
  /** A SCREEN, for a section that is leaving: three puffs across its front (one covers three or four men of ten), each from
   *  a different man, laid before anybody gets up. */
  function screen(C, r, fx, fz) {
    var g = C.g, men = r.live.filter(function (u) { return u.smokeAmmo > 0 && !u.def.vehicle; }), dx = fx - r.cx, dz = fz - r.cz, L = hyp(dx, dz) || 1, n = 0;
    if (!g.smoke) return 0;
    [0, 1, -1].forEach(function (k, i) {
      var s = men[Math.floor(i * men.length / 3)];
      if (!s || s.smokeAmmo <= 0) return;
      s.smokeAmmo -= 1; n++;
      g.projectiles.fireSmoke(s, r.cx + dx / L * Math.min(15, L * 0.4) - dz / L * k * 11, r.cz + dz / L * Math.min(15, L * 0.4) + dx / L * k * 11);
    });
    if (n) { C.m.smokes = (C.m.smokes || 0) + n; r.sq._m122Sm = g.time; return n; }
    return smoke(C, r, fx, fz) ? 1 : 0;
  }
  /** Smoke between a section and the enemy, from a man of it who has some — or a mortar of the side's. */
  function smoke(C, r, fx, fz) {
    var g = C.g, sq = r.sq;
    if (!g.smoke || g.time - (sq._m122Sm == null ? -99 : sq._m122Sm) < 25) return false;
    var s = r.live.filter(function (u) { return u.smokeAmmo > 0 && !u.def.vehicle; })[0];
    var dx = fx - r.cx, dz = fz - r.cz, L = hyp(dx, dz) || 1, d = Math.min(14, L * 0.45), x = r.cx + dx / L * d, z = r.cz + dz / L * d;
    if (!s) C.recs.forEach(function (q) { if (!s && q.arm === 'indirect') s = q.live.filter(function (u) { return u.smokeAmmo > 0; })[0]; });
    if (!s) return false;
    sq._m122Sm = g.time; s.smokeAmmo -= 1; g.projectiles.fireSmoke(s, x, z);
    C.m.smokes = (C.m.smokes || 0) + 1;
    return true;
  }

  /** GOOD GROUND NEAR A POINT to fight from, looking `dir` along the axis (+1 the attacker's way, -1 the defender's):
   *  cover, a view of the ground in front to 30, 60 and 90 units, and not a street or a bare crest. Asked once a place. */
  function ground(game, m, s, t, dir, R, rev) {
    // `rev`: A REVERSE SLOPE. Against a stronger enemy with tanks a long view is a long time to be shot at in: sixty units of
    // field and nothing beyond a hundred and ten (a delay's positions; measured, a view to 90 u cost it a man every ten seconds)
    var key = Math.round(s / 4) + ',' + Math.round(t / 4) + ',' + dir + ',' + R + (rev ? 'r' : ''), K = m._gr || (m._gr = {});
    if (K[key]) return K[key];
    var best = null, bs = -1e9, H = half() - 6, T0 = game.terrain, S = game.structures;
    for (var a = -R; a <= R; a += 4) for (var b = -R; b <= R; b += 4) {
      var p = at(m, s + a, t + b), gx = wc(p.x), gz = wc(p.z);
      if (Math.abs(p.x) > H || Math.abs(p.z) > H || !passable(game, gx, gz)) continue;
      var c = game._coverAtCell(gx, gz), k = kinAt(game, gx, gz), v = 0;
      if (S && S.any && S.insideAt(gx, gz, 0) > 0.4) c = Math.max(c, 0.75);
      var y = T0.heightAt(p.x, p.z) + 0.35;
      if (rev) for (var f0 = 110; f0 <= 170; f0 += 30) for (var l0 = -40; l0 <= 40; l0 += 40) { var q9 = at(m, s + a + dir * f0, t + b + l0); if (Math.abs(q9.x) <= H && Math.abs(q9.z) <= H && game.sightClear(p.x, y, p.z, q9.x, T0.heightAt(q9.x, q9.z) + 0.6, q9.z)) v -= 0.34; }
      for (var f = 30; f <= (rev ? 60 : 90); f += 30) { var q = at(m, s + a + dir * f, t + b); if (Math.abs(q.x) > H || Math.abs(q.z) > H) continue; if (game.sightClear(p.x, y, p.z, q.x, T0.heightAt(q.x, q.z) + 0.3, q.z)) v += f === 60 ? 1.2 : 0.8; }
      var sc = c * 2.6 + v * 0.75 - (Math.abs(a) + Math.abs(b)) * 0.022 - (k === 'road' || k === 'cobble' ? 0.5 : 0);
      if (sc > bs) { bs = sc; best = { x: p.x, z: p.z, s: s + a, t: t + b, sc: sc }; }
    }
    if (!best) { var q0 = at(m, s, t), n0 = game.pathfinder.nearestPassable(wc(q0.x), wc(q0.z), 20); best = n0 ? { x: cc(n0.x), z: cc(n0.z), s: s, t: t, sc: 0 } : { x: q0.x, z: q0.z, s: s, t: t, sc: 0 }; }
    K[key] = best; m._grN = (m._grN || 0) + 1;
    return best;
  }

  // ---- the fighting retreat ----------------------------------------------------
  /** Three or four positions from the first one to the last (FM 100-5: far enough apart that he has to form up again for
   *  each). Laid down at setup: they are in the orders. */
  function linesFor(m) {
    var F = m.front, s0 = F.d - 0.32 * F.gap, s1 = Math.min(F.e1 - 30, F.d + 115), n = clamp(Math.round((s1 - s0) / 58) + 1, 3, 4), out = [];
    if (s1 < s0 + 60) s1 = Math.min(F.e1 - 14, s0 + 60);
    for (var i = 0; i < n; i++) { var s = s0 + (s1 - s0) * i / (n - 1), p = at(m, s, 0); out.push({ s: s, x: p.x, z: p.z, from: null, to: null }); }
    return out;
  }
  function doDelay(C) {
    var g = C.g, m = C.m, st = m.st || {}, L = m.lines, now = g.battleClock || 0, last = L.length - 1, K = C.K;
    if (m.cur == null) m.cur = 0;
    // who stands where: every other section on the first position, the rest (and the guns) on the second
    var foot = C.recs.filter(function (r) { return J(r).line == null; });
    foot.sort(function (a, b) { return tOf(m, { x: a.cx, z: a.cz }) - tOf(m, { x: b.cx, z: b.cz }); });
    var k = 0;
    foot.forEach(function (r) {
      var j = J(r), s = sOf(m, { x: r.cx, z: r.cz }), at0 = 0;
      for (var i = 1; i <= last; i++) if (Math.abs(L[i].s - s) < Math.abs(L[at0].s - s)) at0 = i;
      j.line = r.arm === 'indirect' ? Math.max(1, at0) : at0; j.t = tOf(m, { x: r.cx, z: r.cz }); j.str = r.str; j.k = k++;
    });
    for (var i = 0; i <= last; i++) if (!L[i].from && i === m.cur) L[i].from = now || 0.01;
    // the next positions are walked over before they are wanted, two sections' worth a tick: asked for all at once, on the
    // tick a line is given up, the ground search (`ground`: 243 sightlines a section) would be a stutter
    var ask = 2;
    for (var q0 = m.cur + 1; q0 <= last && ask; q0++) for (var q1 = 0; q1 < C.recs.length && ask; q1++) { var jr = J(C.recs[q1]); if (jr.t == null || C.recs[q1].arm === 'indirect') continue; var n0 = m._grN || 0; ground(g, m, L[q0].s + (C.recs[q1].arm === 'armour' ? 4 : 0), clamp(jr.t, -half() * 0.8, half() * 0.8), -1, 20, C.recs[q1].arm !== 'at'); if ((m._grN || 0) > n0) ask--; }
    if (L[m.cur].str == null) L[m.cur].str = power(g, C.T);
    // …each section: hold, or go
    var here = C.recs.filter(function (r) { return J(r).line === m.cur && !J(r).going; }), press = null;
    here.forEach(function (r) {
      if (press || r.arm === 'indirect') return;
      var close = near(K, r.cx, r.cz, 36), wide = near(K, r.cx, r.cz, 60), s = sOf(m, { x: r.cx, z: r.cz }), past = 0;
      for (var q = 0; q < K.length; q++) if (sOf(m, K[q]) > s + 6 && Math.abs(tOf(m, K[q]) - J(r).t) < 75) past += K[q].w;
      if (close >= Math.max(2, r.str * 0.6)) press = 'close';
      else if (r.str < J(r).str * 0.72 && wide > 0) press = 'losses';
      else if (past >= Math.max(5, r.str * 0.5)) press = 'turned';
      else if (r.supp > 0.6 && near(K, r.cx, r.cz, 48) >= r.str * 0.8) press = 'under fire';
    });
    // A POSITION HAS A PRICE. A twelfth of the force, with him inside six hundred metres, is as much as one line of three or
    // four is worth: at an eighth each, and the men lost going back between them, half of it was gone by the last (six battles
    // of six on three maps, 47-48% left)
    if (!press && K.length && near(K, at(m, L[m.cur].s, 0).x, at(m, L[m.cur].s, 0).z, 150) > 0 && power(g, C.T) < L[m.cur].str * 0.92) press = 'the price of it';
    // the position is empty (everybody hit): the next one is the front
    if (!here.length && m.cur < last && !C.recs.some(function (r) { return J(r).line === m.cur; })) press = 'gone';
    if (press && m.cur < last && now - (L[m.cur].from || 0) > (press === 'gone' ? 0 : 40)) {
      var cur = m.cur, nxt = Math.min(last, cur + (C.recs.some(function (r) { return J(r).line === cur + 1; }) ? 2 : 1));
      L[cur].to = now; L[cur].why = press; L[cur].n = here.length;
      note(m, g, 'line', { i: cur, from: +(L[cur].from || 0).toFixed(0), to: +now.toFixed(0), why: press, sections: here.length, str: +power(g, C.T).toFixed(0) });
      // THINNED OUT, NOT EMPTIED: every other section goes first, the rest keep shooting for a quarter of a minute more
      here.sort(function (a, b) { return J(a).t - J(b).t; });
      here.forEach(function (r, i) { var j = J(r); j.line = nxt; j.going = true; j.str = r.str; j.goT = g.time; j.wait = g.time + (i % 2 ? 20 : 6); j.smoked = false; j.via = null; });
      m.cur = cur + 1;
      if (!L[m.cur].from) L[m.cur].from = now;
      L[m.cur].str = power(g, C.T);
      say(g, C.T, '↩ Position ' + (cur + 1) + ' given up. Position ' + (m.cur + 1) + ' is the front.');
    }
    // the last position pressed with half the force gone, or the clock nearly out: away
    var left = power(g, C.T) + (st.out ? st.out[C.T] : 0), frac = left / Math.max(1, st.str0 ? st.str0[C.T] : left);
    if (m.cur === last && !st.evac && press && frac < 0.74) { st.evac = true; note(m, g, 'evac', { str: left }); }
    C.recs.forEach(function (r) {
      var j = J(r), ln = L[j.line], x0 = m.exits[C.T];
      if (st.evac && x0) { j.evac = true; go(C, r, clamp(r.cx, x0.x0 + 6, x0.x1 - 6), (x0.z0 + x0.z1) / 2, { label: 'Away' }); return; }
      var tt = clamp(j.t, -half() * 0.8, half() * 0.8), sp = r.arm === 'indirect' ? ground(g, m, Math.min(ln.s + 26, m.front.e1 - 12), tt, -1, 12) : ground(g, m, ln.s + (r.arm === 'armour' ? 4 : 0), tt, -1, 20, r.arm !== 'at');
      var d = hyp(r.cx - sp.x, r.cz - sp.z);
      if (j.going) {
        var nf = nearest(K, r.cx, r.cz);
        if (!j.smoked && nf && nf.d < 110 + 70 * dial(g, C.T, 'smokeToBreak', 0.6) && j.wait - g.time < 8) j.smoked = screen(C, r, nf.e.x, nf.e.z) > 0;
        if (g.time < j.wait) { holdHere(C, r, 'covering the others back'); return; }
        var tk = d > 26 ? go(C, r, sp.x, sp.z, { then: 'go', via: true, label: 'Falling back to position ' + (j.line + 1) }) : go(C, r, sp.x, sp.z, { then: 'dig', label: 'Falling back to position ' + (j.line + 1) });
        if ((tk && tk.there) || d < 9) { j.going = false; j.smoked = false; j.str = r.str; j.t = sp.t; holdHere(C, r, 'position ' + (j.line + 1)); }
        else if (g.time - j.goT > 240) { j.going = false; }
        return;
      }
      if (j.line > m.cur && d > 26 && !j.set) { go(C, r, sp.x, sp.z, { mode: 'normal', then: 'dig', label: 'Preparing position ' + (j.line + 1) }); if (d < 9) j.set = true; return; }
      if (r.arm === 'indirect') return;       // the tubes fire from where they are, by the commander's own rules
      holdHere(C, r, 'position ' + (j.line + 1));
    });
    return true;
  }

  // ---- the pursuit --------------------------------------------------------------
  /** Contact kept by few, resistance gone round by the rest, the armour on the way out (HDv 300/1: the pursuit goes for
   *  the enemy's rear, not after his rearguard). */
  function doPursue(C) {
    var g = C.g, m = C.m, K = C.K, L = m.lines, W = half() * 0.82, goalS = Math.min(m.front.e1 - 12, L[L.length - 1].s + 24);
    var foot = C.recs.filter(function (r) { return !r.taken && r.arm !== 'indirect' && r.arm !== 'support' && r.arm !== 'at'; });
    foot.sort(function (a, b) { return sOf(m, { x: b.cx, z: b.cz }) - sOf(m, { x: a.cx, z: a.cz }); });
    var fix = 0, maxFix = Math.max(1, Math.round(foot.length * 0.34));
    foot.forEach(function (r) {
      var j = J(r), s = sOf(m, { x: r.cx, z: r.cz }), t = tOf(m, { x: r.cx, z: r.cz }), ahead = K.filter(function (e) { var es = sOf(m, e); return es > s - 10 && es < s + 95 && Math.abs(tOf(m, e) - t) < 45; });
      var w = ahead.reduce(function (a, e) { return a + e.w; }, 0);
      if (r.sq.state === 'broken') return;                         // the commander takes the broken out of it
      if (w > 0 && !j.by && fix < maxFix && r.arm !== 'armour') {
        // …the nearest few hold him by the nose
        fix++;
        var ne = nearest(ahead, r.cx, r.cz);
        task(C, r, ne.d > 62 ? 'bound' : 'fire', ne.e.x, ne.e.z, ne.d > 62 ? null : { firm: true });
        return;
      }
      if (w > 0 || (j.by && g.time < j.by.until)) {
        if (!j.by || g.time >= j.by.until) {
          // round the side with least of him on it, and past him
          var best = null;
          for (var q = -2; q <= 2; q++) {
            var off = q === 0 ? 0 : q * 48, tl = clamp(t + off, -W, W), cost = Math.abs(off) * 0.12 + (q === 0 ? w * 3 : 0);
            K.forEach(function (e) { var es = sOf(m, e); if (es > s - 15 && es < s + 120) { var dl = Math.abs(tOf(m, e) - tl); if (dl < 48) cost += e.w * (1 - dl / 48) * 6; } });
            if (!best || cost < best.c) best = { c: cost, t: tl };
          }
          j.by = { t: best.t, s: Math.min(goalS, s + 85), until: g.time + 75 };
          j.byN = (j.byN || 0) + 1;
        }
        var via = Math.abs(t - j.by.t) > 14 && s < j.by.s - 30 ? at(m, Math.max(s + 8, j.by.s - 60), j.by.t) : at(m, j.by.s, j.by.t);
        if (s > j.by.s - 8) j.by = null;
        else { advance(C, r, via.x, via.z, { via: true, label: 'Going round them' }); return; }
      }
      if (r.arm === 'armour') {
        var lead = -1e9; foot.forEach(function (q) { if (q.arm !== 'armour') lead = Math.max(lead, sOf(m, { x: q.cx, z: q.cz })); });
        if (lead > -1e9 && s > lead + 38 && near(K, r.cx, r.cz, 150) > 0) { claim(C, r); C.g._squadTask(r, 'reserve', r.cx, r.cz, { inPlace: false, go122: null, sneak: false }); return; }
      }
      // nobody in the way: on, each in his own lane; the armour by the road to the last position
      var tl2 = clamp(j.lane == null ? (j.lane = clamp(t, -W, W)) : j.lane, -W, W), p = at(m, Math.min(goalS, s + 110), r.arm === 'armour' ? tl2 * 0.5 : tl2);
      if (s > goalS - 6) { task(C, r, 'hold', r.cx, r.cz, { r: 12, label: 'the road out' }); return; }
      advance(C, r, p.x, p.z);
    });
    return false;           // the guns, the mortars and the machine guns by the commander's own rules
  }

  // ---- the meeting engagement ---------------------------------------------------
  function doMeet(C) {
    var g = C.g, m = C.m, key = m.objectives[0], K = C.K, S0 = (m.st && m.st.str0 && m.st.str0[C.T]) || 1;
    if (!key) return false;
    if (g.meetEnd122 === true && m.st && m.st.beat && m.st.beat[C.T]) {      // it has had enough: off the field, each section by the way it came, the tubes and the guns too
      var zb = (m.zones[C.T] || [])[0];
      if (zb) { C.recs.forEach(function (r) { if (!givesGround(C, r)) go(C, r, clamp(r.cx, zb.x0 + 6, zb.x1 - 6), clamp(r.cz, zb.z0 + 6, zb.z1 - 6), { label: 'Breaking off' }); }); return true; }
    }
    var A0 = m.ag || (m.ag = {}), ag = A0[C.T];
    if (!ag) {
      // THE ADVANCE GUARD: the scouts, the quickest vehicles, a platoon — a quarter to a third of the force
      ag = A0[C.T] = { set: new Set(), t0: g.battleClock || 0, there: null, done: false };
      var ord = C.recs.filter(function (r) { return ['recon', 'armour', 'rifle', 'assault'].indexOf(r.arm) >= 0; }).map(function (r) {
        var spd = r.live.reduce(function (a, u) { return a + (u.def.spd || 1); }, 0) / r.live.length;
        return { r: r, k: hyp(r.cx - key.x, r.cz - key.z) * 0.6 - (r.arm === 'recon' ? 400 : 0) - spd * 6 };
      }).sort(function (a, b) { return a.k - b.k; });
      var tot = C.recs.reduce(function (a, r) { return a + r.str; }, 0), w = 0, veh = 0;
      ord.forEach(function (o) {
        if (w >= tot * 0.3 || (o.r.arm === 'armour' && veh >= Math.max(1, Math.round(ord.filter(function (q) { return q.r.arm === 'armour'; }).length * 0.4)))) return;
        if (o.r.arm === 'armour') veh++;
        w += o.r.str; ag.set.add(o.r.sq); J(o.r).job = 'advance guard';
      });
      note(m, g, 'advance guard', { team: C.T, sections: ag.set.size, str: +w.toFixed(0), of: +tot.toFixed(0) });
    }
    var vp = g.victoryPoints[key.i], mine = C.recs.filter(function (r) { return ag.set.has(r.sq); }), d0 = 1e9;
    mine.forEach(function (r) { d0 = Math.min(d0, hyp(r.cx - key.x, r.cz - key.z)); });
    if (ag.there == null && d0 < key.r * 1.4) {
      var bd = 1e9; C.recs.forEach(function (r) { if (!ag.set.has(r.sq)) bd = Math.min(bd, hyp(r.cx - key.x, r.cz - key.z)); });
      ag.there = g.battleClock || 0; note(m, g, 'key reached', { team: C.T, by: 'advance guard', body: +bd.toFixed(0) });
    }
    var fight = K.length > 0 && near(K, key.x, key.z, 110) > 0;
    if (fight && !ag.contact) { ag.contact = g.battleClock || 0; note(m, g, 'contact', { team: C.T }); }
    mine.forEach(function (r) {
      if (r.sq.state === 'broken' || givesGround(C, r)) return;
      var d = hyp(r.cx - key.x, r.cz - key.z), ne = nearest(K, r.cx, r.cz);
      // on the key ground it stays there; short of it with the enemy in front, it fixes him; otherwise it runs for it
      if (d < key.r * 1.6) task(C, r, 'hold', key.x, key.z, { r: key.r, label: key.label || key.name });
      else if (ne && ne.d < 70 && r.engaged) task(C, r, 'fire', ne.e.x, ne.e.z, { firm: true });
      else if (r.arm === 'armour' && ne && ne.d < 120) return;
      else advance(C, r, key.x, key.z, { label: 'Advance guard: for ' + placeName(key) });
    });
    if (!fight && !(vp && vp.owner === C.foe)) {
      // the main body on the road behind it, sixty units back, in lanes
      var H = [], cs = 0, n = 0;
      mine.forEach(function (r) { cs += sOf(m, { x: r.cx, z: r.cz }); n++; });
      cs = n ? cs / n : null;
      var dir = C.T === m.at ? 1 : -1, ks = sOf(m, key), kt = tOf(m, key);
      C.recs.forEach(function (r) { if (!r.taken && !givesGround(C, r) && ['rifle', 'assault', 'support', 'armour', 'at', 'recon'].indexOf(r.arm) >= 0) H.push(r); });
      H.forEach(function (r, i) {
        var lane = ((i % 5) - 2) * 26, want = cs == null ? ks - dir * 40 : cs - dir * 55, s = sOf(m, { x: r.cx, z: r.cz });
        want = dir > 0 ? Math.min(want, ks - 22) : Math.max(want, ks + 22);
        if ((want - s) * dir < 6) { task(C, r, 'reserve', r.cx, r.cz); return; }
        var p = at(m, want, kt + lane);
        advance(C, r, p.x, p.z, { mode: 'normal', form: 'column', label: 'Main body' });
      });
    }
    return false;           // once it is a fight, the main body is the company attack: a flank, not a queue
  }

  // ---- the prepared defence -----------------------------------------------------
  function doDefend(C) {
    var g = C.g, m = C.m, K = C.K, now = g.time, F = m.front;
    C.recs.forEach(function (r) {           // jobs: given at the deployment, or read off where a section stands
      var j = J(r);
      if (j.job) return;
      var z = rectsHave(m.zones[C.T] || [], r.cx, r.cz);
      j.job = z && z.part === 'outpost' ? 'outpost' : 'main'; j.str = r.str;
      if (z && z.who && j.job === 'outpost') { j.post = true; j.stay = !!z.stay; }
    });
    if (!m.resPicked) {
      m.resPicked = true;
      // THE RESERVE: a quarter of the riflemen and a tank or two, the furthest back of them, if the deployment left none
      var rf = C.recs.filter(function (r) { return (r.arm === 'rifle' || r.arm === 'assault' || r.arm === 'armour') && J(r).job === 'main'; });
      if (!C.recs.some(function (r) { return J(r).job === 'reserve'; }) && rf.length >= 3) {
        rf.sort(function (a, b) { return sOf(m, { x: b.cx, z: b.cz }) - sOf(m, { x: a.cx, z: a.cz }); });
        var need = C.recs.reduce(function (a, r) { return a + r.str; }, 0) * 0.22, w = 0;
        rf.forEach(function (r) { if (w >= need || rf.length - 1 <= C.recs.filter(function (q) { return J(q).job === 'reserve'; }).length) return; J(r).job = 'reserve'; w += r.str; });
      }
    }
    var kf = m.objectives[0], ks = kf ? sOf(m, kf) : F.d, kt = kf ? tOf(m, kf) : 0;
    // what has been lost, and is not being taken back already
    var lost = [];
    // (`reserve122`) …AND A PLACE IN FRONT OF THE LINE IS TAKEN BACK WHILE FEW OF THEM ARE ON IT (Gegenstoss; FM 7-20: the reserve strikes an enemy who has just taken ground, before he is organised). In 172
    // attacks he lost 138 places and went for one of them 54 times, 42 of those at one house in Cologne: in 86 of 95 battles in which he lost ground nobody moved, for the places that fall are the ones in front, and
    // those were not "fought for". Now: when it is really his, within six hundred metres of the reserve, held by no more than four fifths of the reserve's own strength as far as is known, and the key place is not in danger
    var rs122 = g.reserve122 === true && kf ? C.recs.filter(function (r) { return J(r).job === 'reserve' && r.sq.state !== 'broken' && r.str > 2; }) : [], ps122 = rs122.reduce(function (a, r) { return a + r.str; }, 0);
    var forward = function (v) { return ps122 >= 5 && v.owner === C.foe && near(K, kf.x, kf.z, 55) < 3 && near(C.K90, v.x, v.z, (v.r || 10) + 20) <= ps122 * 0.8 && rs122.some(function (r) { return hyp(r.cx - v.x, r.cz - v.z) < 150; }); };
    // (the outposts' ground is not fought for: only what lies in the main position, and the key wherever it is)
    m.objectives.forEach(function (o) { var v = g.victoryPoints[o.i]; if (o.kind === 'flag' && o.own === C.T && v && (o.key || (o.s != null ? o.s : sOf(m, v)) >= F.d - 0.18 * F.gap || forward(v)) && (v.owner === C.foe || (v.capTeam === C.foe && v.cap > 0.35))) lost.push(v); });
    // …and what a guard is there to guard, the moment anybody is at it
    var tgt = m.roles[C.T] === 'guard' && m.rules.target;
    if (tgt && targetLeft(m) && near(K, tgt.x, tgt.z, 48) >= 2) lost.unshift(m._tv && hyp(m._tv.x - tgt.x, m._tv.z - tgt.z) < 6 ? m._tv : (m._tv = { x: tgt.x, z: tgt.z, r: 12, name: 'the target', owner: C.foe }));
    var hl = g.lostAt && g.lostAt[C.T];
    if (hl && hl.house119 && now - hl.t < 25) lost.push(m._hl && m._hl.t0 === hl.t ? m._hl : (m._hl = { x: hl.x, z: hl.z, r: 10, name: 'the house', owner: C.foe, t0: hl.t, house: true }));
    lost.sort(function (a, b) { return (b === g.victoryPoints[kf && kf.i] ? 1 : 0) - (a === g.victoryPoints[kf && kf.i] ? 1 : 0); });
    C.recs.forEach(function (r) {
      if (givesGround(C, r)) return;
      var j = J(r), s = sOf(m, { x: r.cx, z: r.cz }), t = tOf(m, { x: r.cx, z: r.cz });
      if (j.job === 'outpost') {
        if (r.arm === 'indirect') return;
        var close = near(K, r.cx, r.cz, 40), wide = near(K, r.cx, r.cz, 65);
        // A POST THE MAP NAMES has its own reason to be there: three men known a hundred and sixty metres off are none to leave it. It comes in
        // when it has done its work: three quarters of a minute after its first shot, or when one of them is within sixty metres. NOT BECAUSE IT IS SHOT AT
        // (main; it was so until 10:40, and four of five fell to mortars in the street in front of the house that would have kept them): whatever the
        // reason, it slips away in a lull, five seconds without a round at it; after seventy-five seconds, or with the enemy at the door, it goes all the same
        // (the first shot: `_shot119` is stamped by every round of `Projectiles.fire*`, rifles and machine guns too; `_lastShotT` only by the big guns)
        if (j.post && j.shotT == null && r.live.some(function (u) { return now - Math.max(u._shot119 == null ? -99 : u._shot119, u._lastShotT == null ? -99 : u._lastShotT) < 5; })) j.shotT = now;
        var due = j.post ? near(K, r.cx, r.cz, 15) > 0 || (j.shotT != null && now - j.shotT >= 45) : close >= Math.max(2, r.str * 0.75), why = due || (r.supp > 0.35 && wide > 1) || (r.str < j.str * 0.7 && wide > 0);
        if (j.post && !j.back) {
          var hot = r.live.some(function (u) { return (u._attackedT != null && now - u._attackedT < 5) || (u._incomingT || 0) > now; });
          if (!why) j.wantT = null; else if (j.wantT == null) j.wantT = now;
          // AND ONLY BY A WAY THAT NOBODY LOOKS DOWN (`wayHome`; main, 13:32): with none it stays, fights from its house and asks again, until he is
          // in the house or it burns
          // (`postStay122`: a post the map tells to `stay` holds its house whatever way there is, until it is lost)
          if (why) { var cannot = postLost(C, r, j), w0 = wayHome(C, r, j, cannot), wayBack = j.stay && g.postStay122 === true ? null : w0; if (!cannot && (!wayBack || near(K, r.cx, r.cz, WAY.DOOR) > 0 || (hot && now - j.wantT < 75))) why = false; } else { j.way = j.ask = null; }
          r.live.forEach(function (u) { u._garT122 = now; u._post122 = !why; });       // …and until then nothing sends them out of their house (`Unit._keepsIn122`)
        }
        if (!j.back && why) {
          j.back = true; j.goT = now; note(m, g, 'outpost in', Object.assign({ s: +s.toFixed(0), str: r.str }, j.post ? { way: j.way ? +(j.way.len * (A.TILE || 1.5)).toFixed(0) : 0, home: j.way ? j.way.home : undefined } : null)); say(g, C.T, '↩ The outposts are coming in.');
          var ne = nearest(K, r.cx, r.cz); if (ne && !j.way) smoke(C, r, ne.e.x, ne.e.z);       // (unseen, it does not show itself by a screen)
        }
        if (j.back && j.way) {
          var we = j.way.pts[j.way.pts.length - 1], tw = go(C, r, we.x, we.z, { way: j.way, then: 'go', label: 'The outposts are coming in' });
          if ((tw && tw.there) || now - j.goT > 20 + j.way.len * (A.TILE || 1.5) / 0.3) { j.way = null; j.goT = now; }
          return;
        }
        if (j.back) {
          var bk = ground(g, m, Math.max(F.d + 6, ks + 12), t, -1, 14), tk = go(C, r, bk.x, bk.z, { then: 'dig', label: 'The outposts are coming in' });
          if ((tk && tk.there) || hyp(r.cx - bk.x, r.cz - bk.z) < 9 || now - j.goT > 200) { j.job = 'reserve'; j.str = r.str; j.home = { x: r.cx, z: r.cz }; }
        } else holdHere(C, r, 'the outpost');
        return;
      }
      if (j.job === 'reserve') {
        if (!j.home) { var h0 = r.arm === 'armour' ? null : homeOf(C, r); j.home = h0 ? { x: h0.x, z: h0.z } : { x: r.cx, z: r.cz }; }
        if (r.sq.state === 'broken') return;
        // a house retaken (or empty): back into its own, and ready again
        if (j.ctr && j.ctr.v.house) {
          var hv = j.ctr.v, hd = hyp(r.cx - hv.x, r.cz - hv.z), he = near(K, hv.x, hv.z, 13);
          if (now - j.ctr.t > 80 || r.str < j.ctr.str * 0.6 || (hd < 14 && !he)) { j.ctr = null; j.back2 = now; if (hd < 14 && !he) { m.houseBack = (m.houseBack || 0) + 1; note(m, g, 'house retaken', {}); } }
          else { task(C, r, hd < 34 ? 'assault' : 'counter', hv.x, hv.z, { r: 8 }); return; }
        }
        if (j.back2) { var hb = hyp(r.cx - j.home.x, r.cz - j.home.z); if (hb < 9 || now - j.back2 > 90) j.back2 = 0; else { go(C, r, j.home.x, j.home.z, { then: 'defend', via: true, home: true, label: 'Back to its house' }); return; } }
        if (j.ctr) {
          var v = j.ctr.v, d = hyp(r.cx - v.x, r.cz - v.z);
          if (v.owner === C.T && !(v.capTeam === C.foe) && d < v.r + 6) { task(C, r, 'hold', v.x, v.z, { r: v.r, label: v.label || v.name }); if (now - j.ctr.t > 150) { j.ctr = null; j.job = 'main'; } return; }
          if (now - j.ctr.t > 260 || r.str < j.ctr.str * 0.5 || (v === m._tv && !near(K, v.x, v.z, 60))) {
            // it did not come off: back to its own place, and not at the same thing again for five minutes, nor a third time
            j.no = j.no || {}; j.noN = j.noN || {}; j.noN[v.name] = (j.noN[v.name] || 0) + 1; j.no[v.name] = j.noN[v.name] > 1 ? 1e9 : now + 300;
            j.ctr = null; j.back2 = now; holdHere(C, r, 'in reserve'); return;
          }
          else { task(C, r, d < 34 ? 'assault' : 'counter', v.x, v.z); return; }
        }
        if (!lost.length) m.lostT = null; else if (m.lostT == null) m.lostT = now;
        // a house just lost goes to ONE section, the nearest of the reserve, if it is near and there are not too many in it
        var mine2 = lost.filter(function (q) { if (!q.house) return !(j.no && j.no[q.name] > now); var dq = hyp(r.cx - q.x, r.cz - q.z); return dq < 55 && !(q.gone && q.gone !== r.sq) && near(K, q.x, q.z, 13) <= r.str * 1.3 && assaulter(r); });
        if (mine2.length && r.sq.state !== 'pinned' && now - m.lostT >= (1 - dial(g, C.T, 'counterAttack', 0.7)) * 60) {
          // THE COUNTER-ATTACK goes in at once, with the reserve and nobody out of the line (Gegenstoss)
          var tv = mine2[0], bd = hyp(r.cx - tv.x, r.cz - tv.z);
          mine2.forEach(function (q) { var dq = hyp(r.cx - q.x, r.cz - q.z); if (dq < bd - 25) { bd = dq; tv = q; } });
          if (tv.house) tv.gone = r.sq;
          j.ctr = { v: tv, t: now, str: r.str }; m.ctrs = (m.ctrs || 0) + 1;
          note(m, g, 'counter-attack', { on: tv.name, str: r.str });
          task(C, r, 'counter', tv.x, tv.z); return;
        }
        if (r.arm === 'armour') return;         // the armour doctrine places it until it is wanted
        // IT WAITS WHERE IT IS, in its house if it has one: `reserve` is another kind of task, and `_squadTask` takes a section's
        // window claims away when the kind changes (the garrison of Cologne was put out into the street by its own orders)
        if (hyp(r.cx - j.home.x, r.cz - j.home.z) > 24) { go(C, r, j.home.x, j.home.z, { mode: 'normal', then: 'defend', home: true, label: 'Back into reserve' }); return; }
        holdHere(C, r, 'in reserve'); return;
      }
      // the main line stays in its holes; the machine guns and the tubes are left to the final protective fire
      if (r.arm === 'rifle' || r.arm === 'assault' || r.arm === 'recon' || r.arm === 'at' || (r.arm === 'support' && m.roles[C.T] === 'encircle')) holdHere(C, r, 'the line');
    });
    return false;
  }

  // ---- reconnaissance and the screen --------------------------------------------
  /** OBSERVATION POINTS: places outside his position that see into it — cover, height, and how much of his ground is in
   *  view from there. Up to four, spread across the front. */
  function observationPoints(game, m) {
    var F = m.front, H = half() - 8, T0 = game.terrain, zs = (m.zones[m.dt] || []).filter(function (r) { return r.part !== 'outpost'; }), smp = [], c = [];
    if (!zs.length) zs = m.zones[m.dt] || [];
    zs.forEach(function (r) { for (var i = 1; i <= 5; i++) for (var j = 1; j <= 4; j++) { var x = r.x0 + (r.x1 - r.x0) * i / 6, z = r.z0 + (r.z1 - r.z0) * j / 5; if (sOf(m, { x: x, z: z }) < F.d + 75) smp.push({ x: x, z: z, y: T0.heightAt(x, z) + 0.35 }); } });
    m.objectives.forEach(function (o) { if (o.kind === 'flag' && o.own === m.dt) smp.push({ x: o.x, z: o.z, y: T0.heightAt(o.x, o.z) + 0.35 }); });
    for (var s = Math.max(F.a + 0.2 * F.gap, F.d - Math.min(105, 0.6 * F.gap)); s <= F.d - Math.min(38, 0.2 * F.gap); s += 9) for (var t = -H; t <= H; t += 22) {
      var p = at(m, s, t), gx = wc(p.x), gz = wc(p.z);
      if (Math.abs(p.x) > H || Math.abs(p.z) > H || !passable(game, gx, gz)) continue;
      var y = T0.heightAt(p.x, p.z) + 0.4, v = 0, n = 0;
      smp.forEach(function (q) { var d = hyp(q.x - p.x, q.z - p.z); if (d > 115) return; n++; if (game.sightClear(p.x, y, p.z, q.x, q.y, q.z)) v += d < 80 ? 1 : 0.6; });
      if (!v) continue;
      c.push({ x: p.x, z: p.z, s: s, t: t, v: v, k: v * 0.5 + game._coverAtCell(gx, gz) * 3 + (y - T0.heightAt(p.x, p.z)) + Math.min(3, y) * 0.25 });
    }
    c.sort(function (a, b) { return b.k - a.k; });
    var out = [];
    c.forEach(function (o) { if (out.length < 4 && out.every(function (q) { return hyp(q.x - o.x, q.z - o.z) > 48; })) out.push(o); });
    if (!out.length) [-0.4, 0, 0.4].forEach(function (f) { var q = ground(game, m, F.d - 0.25 * F.gap, f * H, 1, 18); out.push({ x: q.x, z: q.z, s: q.s, t: q.t, v: 0 }); });
    return out;
  }
  /** Bounds with somebody always still and watching; sneak to the place, look, and go home with it. Contact is broken,
   *  not fought (FM 2-20; HDv 300/1: to see without being seen). */
  function doRecon(C) {
    var g = C.g, m = C.m, st = m.st || {}, K = C.K, now = g.time, clk = g.battleClock || 0, ops = m.objectives.filter(function (o) { return o.kind === 'op'; });
    if (!ops.length) return false;
    var left = power(g, C.T) / Math.max(1, st.str0 ? st.str0[C.T] : 1), n = (st.els || []).length || 1, found = (st.els || []).filter(function (e) { return e.seenT != null; }).length;
    var dur = g.battleDuration || 1800, all = found / n >= m.rules.see + (g.recon122 === true ? 0 : 0.05), late = clk > dur * (g.recon122 === true ? 0.68 : 0.62);
    if ((all || late || left < 0.72) && !m.home) { m.home = true; note(m, g, 'home', { why: all ? 'seen enough' : late ? 'the clock' : 'losses', found: found, of: n }); }
    if (!m.pats) {
      // THE PATROLS: one to each observation point, the scouts first, then the smallest sections; the rest are the base
      // they go out from and come back to
      var rk = function (r) { return r.arm === 'recon' ? 0 : r.arm === 'rifle' || r.arm === 'assault' ? 1 + r.live.length / 30 : r.arm === 'armour' && r.live.every(function (u) { return u.def.role === 'recon' || u.def.scout || u.def.lightArmor; }) ? 0.5 : 9; };
      var ok = C.recs.filter(function (r) { return rk(r) < 9; }).sort(function (a, b) { return rk(a) - rk(b); });
      // (`recon122`) HALF OF THE FORCE, two patrols to a point if there are so many: four of fourteen went, ten lay on the start line, and in three battles out of three they had seen three positions of twelve when the time came to go home
      m.pats = new Set(ok.slice(0, clamp(Math.round(C.recs.length * 0.5), Math.min(2, ok.length), ops.length * (g.recon122 === true ? 2 : 1))).map(function (r) { return r.sq; }));
      note(m, g, 'patrols', { n: m.pats.size, of: C.recs.length, ops: ops.length });
    }
    var shotAt = function (r) { var n = 0; r.live.forEach(function (u) { if (now - (u._directT == null ? -99 : u._directT) < 4) n++; }); return n >= Math.max(1, Math.ceil(r.live.length * 0.2)); };
    C.recs.forEach(function (r) { if (!m.pats.has(r.sq)) { if (r.arm === 'indirect' && m.home) return; task(C, r, 'hold', r.cx, r.cz, { r: 16, inPlace: true, label: 'the start line' }); } });
    var pats = C.recs.filter(function (r) { return m.pats.has(r.sq); });
    pats.sort(function (a, b) { return tOf(m, { x: a.cx, z: a.cz }) - tOf(m, { x: b.cx, z: b.cz }); });
    pats.forEach(function (r, i) {
      var j = J(r);
      if (j.op == null && !j.home0) {
        j.home0 = { x: r.cx, z: r.cz };
        {
          var b = 0, bd = 1e9;
          ops.forEach(function (o, q) { var d = Math.abs(tOf(m, o) - tOf(m, { x: r.cx, z: r.cz })) + (o.want || 0) * 60; if (d < bd) { bd = d; b = q; } });
          j.op = b; ops[b].want = (ops[b].want || 0) + 1; j.leg = i % 2;
        }
      }
      var ne = nearest(K, r.cx, r.cz), hot = shotAt(r) || r.supp > 0.28 || (ne && ne.d < 18), fewer = j.men9 != null && r.live.length < j.men9;
      j.men9 = r.live.length;
      // (`recon122`) SHOT AT FROM FAR OFF IS NOT FOUND OUT. Of forty-one patrols that gave up their way in fifteen minutes on Normandy Ridge forty had been shot at from
      // four hundred metres, with nobody hit and nobody's head down: each went forty units back and tried the next point, and one of seven ever stood on one. Such a patrol
      // gets out of his sight at a run and goes on; it goes back when it is pinned, when it has lost a man, or when he is close
      if (hot && g.recon122 === true && !fewer && !(r.supp > 0.28) && !(ne && ne.d < 45)) { hot = false; if (!(now - j.dash < 15)) { if (!j.dash) note(m, g, 'under long fire', {}); j.dash = now; j.b = null; } }
      // FIXED: smoke, and out of it the way they came, then round another way
      if (hot && !(j.brk && now < j.brk.until)) {
        j.brk = { until: now + 28, x: r.cx + (j.home0.x - r.cx) * 0.3, z: r.cz + (j.home0.z - r.cz) * 0.3 };
        var L = hyp(j.home0.x - r.cx, j.home0.z - r.cz) || 1, k = Math.min(1, 42 / L);
        j.brk.x = r.cx + (j.home0.x - r.cx) * k; j.brk.z = r.cz + (j.home0.z - r.cz) * k;
        j.brks = (j.brks || 0) + 1; if (ne) smoke(C, r, ne.e.x, ne.e.z);
        note(m, g, 'break contact', { n: j.brks });
        if (j.brks > 1) { var q2 = (j.op + 1) % ops.length; j.op = q2; j.at = null; }
      }
      if (j.brk) j.b = null;
      if (j.brk && now < j.brk.until) { go(C, r, j.brk.x, j.brk.z, { then: 'defend', label: 'Breaking contact' }); return; }
      if (m.home) { var hz = m.zones[C.T][0], hx = clamp(j.home0.x, hz.x0 + 5, hz.x1 - 5), h2 = clamp(j.home0.z, hz.z0 + 5, hz.z1 - 5); go(C, r, hx, h2, { mode: ne && ne.d < 90 ? 'fast' : 'normal', then: 'defend', label: 'Bringing it back' }); return; }
      var o = ops[j.op], d = hyp(r.cx - o.x, r.cz - o.z);
      if (j.at || d < 10) {
        if (!j.at) { j.at = now; o.reached = o.reached || clk; note(m, g, 'op', { i: j.op, engaged: !!r.engaged }); say(g, C.T, '👁 On the observation point.'); }
        go(C, r, o.x, o.z, { mode: 'sneak', then: 'watch', label: 'Observing' });
        if (now - j.at > 75) { var nx = -1; ops.forEach(function (p, q) { if (!p.reached && nx < 0) nx = q; }); j.at = null; if (nx < 0) j.op = (j.op + 1) % ops.length; else { j.op = nx; ops[nx].reached = 0; } }
        return;
      }
      // THE BOUNDS: out to the end of this one, down and watch while the neighbour goes, then the next
      var b = j.b;
      if (b && !b.done && (hyp(r.cx - b.x, r.cz - b.z) < 8 || (r.sq._task && r.sq._task.there) || now - b.t > 150)) { b.done = true; b.at = now; j.was = { x: b.x0, z: b.z0 }; }
      if (!b || (b.done && now - b.at > (b.exp > 0.3 ? 9 : 4))) {
        var busy = 0; pats.forEach(function (q) { var jb = J(q).b; if (q !== r && jb && !jb.done && hyp(q.cx - r.cx, q.cz - r.cz) < 60) busy++; });
        if (busy && b && now - b.at < 40) { go(C, r, b.x, b.z, { mode: 'sneak', then: 'watch', label: 'Watching while they go' }); return; }
        var n1 = covert(C, r, j, o, now - j.dash < 3 ? 26 : d > 110 ? 46 : 30);
        b = j.b = { x: n1.x, z: n1.z, x0: r.cx, z0: r.cz, exp: n1.exp, t: now, done: false };
      }
      go(C, r, b.x, b.z, { mode: now - j.dash < 12 && !b.done ? 'fast' : b.exp > 0.22 ? 'sneak' : 'normal', then: 'watch', label: b.done ? 'Watching' : 'Moving up by bounds' });
    });
    return true;
  }
  /** THE NEXT BOUND OF A PATROL, by the ground: of seven ways on, the one that is not looked into from where he is known or
   *  expected to be (his outposts' ground, from the briefing; every man seen), that has cover at the end of it, and that
   *  still gets there. Where nobody can see it, it is walked; where somebody can, it is crawled. */
  function covert(C, r, j, o, len) {
    var g = C.g, m = C.m, T0 = g.terrain, W = [], H = half() - 8;
    if (!m._watch) {
      m._watch = [];
      (m.zones[m.dt] || []).forEach(function (z) { [0.2, 0.5, 0.8].forEach(function (f) { var x = Math.abs(m.axis.lx) > 0.5 ? z.x0 + (z.x1 - z.x0) * f : (z.x0 + z.x1) / 2, y = Math.abs(m.axis.lz) > 0.5 ? z.z0 + (z.z1 - z.z0) * f : (z.z0 + z.z1) / 2; m._watch.push({ x: x, z: y }); }); });
    }
    W = m._watch.slice().sort(function (a, b) { return hyp(a.x - r.cx, a.z - r.cz) - hyp(b.x - r.cx, b.z - r.cz); }).slice(0, 5).concat(C.K.slice(0, 5));
    var seen = function (x, z) { var n = 0, y = T0.heightAt(x, z) + 0.35; W.forEach(function (w) { var d = hyp(w.x - x, w.z - z); if (d < 170 && g.sightClear(w.x, T0.heightAt(w.x, w.z) + 0.4, w.z, x, y, z)) n += d < 80 ? 1.4 : 1; }); return n / Math.max(3, W.length); };
    var d0 = hyp(o.x - r.cx, o.z - r.cz), a0 = Math.atan2(o.z - r.cz, o.x - r.cx), best = null, bs = -1e9;
    for (var q = -3; q <= 3; q++) {
      var a = a0 + q * 0.42, L = Math.min(len, d0), x = r.cx + Math.cos(a) * L, z = r.cz + Math.sin(a) * L, gx = wc(x), gz = wc(z);
      if (Math.abs(x) > H || Math.abs(z) > H || !passable(g, gx, gz)) continue;
      if (j.was && hyp(x - j.was.x, z - j.was.z) < L * 0.6) continue;
      var e = seen(x, z), e2 = seen((x + r.cx) / 2, (z + r.cz) / 2), sc = (d0 - hyp(o.x - x, o.z - z)) / len * 1.25 - e * 1.5 - e2 * 1.1 + g._coverAtCell(gx, gz) * 0.6;
      if (sc > bs) { bs = sc; best = { x: x, z: z, exp: Math.max(e, e2) }; }
    }
    return best || { x: o.x, z: o.z, exp: 1 };
  }
  function doScreen(C) {
    var g = C.g, m = C.m, K = C.K, now = g.time, F = m.front;
    C.recs.forEach(function (r) {
      var j = J(r);
      if (!j.job) { var z = rectsHave(m.zones[C.T] || [], r.cx, r.cz); j.job = z && z.part === 'outpost' ? 'outpost' : 'main'; j.s = sOf(m, { x: r.cx, z: r.cz }); j.t = tOf(m, { x: r.cx, z: r.cz }); j.str = r.str; }
      if (r.arm === 'indirect') return;
      if (j.job === 'main') { holdHere(C, r, 'the main position'); return; }
      // REPORT AND STEP BACK: shoot, then the next hedge, forty units at a time, until the main position is behind him
      var close = near(K, r.cx, r.cz, 38);
      if (!j.going && (close >= Math.max(3, r.str * 0.8) || (r.supp > 0.35 && near(K, r.cx, r.cz, 65) > 0)) && j.s < F.d + 4) {
        j.s = Math.min(F.d + 8, j.s + 40); j.going = now; j.backs = (j.backs || 0) + 1;
        var ne = nearest(K, r.cx, r.cz); if (ne) smoke(C, r, ne.e.x, ne.e.z);
        note(m, g, 'screen back', { s: +j.s.toFixed(0) });
      }
      var sp = ground(g, m, j.s, j.t, -1, 14);
      if (j.going) { var tk = go(C, r, sp.x, sp.z, { then: 'defend', label: 'The screen steps back' }); if ((tk && tk.there) || hyp(r.cx - sp.x, r.cz - sp.z) < 9 || now - j.going > 150) j.going = 0; return; }
      holdHere(C, r, 'the screen');
    });
    return true;
  }

  // ---- the ambush and the column ------------------------------------------------
  function doAmbush(C) {
    var g = C.g, m = C.m, st = m.st || {}, now = g.battleClock || 0;
    if (!st.sprung) {
      C.recs.forEach(function (r) { task(C, r, 'hold', r.cx, r.cz, { r: 16, label: 'the ambush', inPlace: true, go122: 'lurk' }); });
      return true;
    }
    var left = power(g, m.at) + st.out[m.at], own = power(g, C.T), t = now - st.sprung;
    // A MINUTE AND A HALF, THEN GO — sooner if it is costing too much or there is nothing left to stay for; not while the
    // column is still driving through unhurt
    if (!st.away && !m.rules.stay && (own < st.str0[C.T] * 0.72 || t > 180 || (t > 90 && left < st.str0[m.at] * (m.rules.frac || 0.5)) || (st.broken && t > 45) || left < st.str0[m.at] * 0.3)) { st.away = now; note(m, g, 'away', { after: +t.toFixed(0), own: own, column: left }); say(g, C.T, '↩ That will do. Away.'); }
    C.recs.forEach(function (r) {
      var j = J(r);
      if (st.away) {
        if (!j.out) {
          // off the road on its own side, and back towards its own lines
          var ri = routeIdx(m, r.cx, r.cz), rp = m.route[ri.i], sd = Math.sign(tOf(m, { x: r.cx, z: r.cz }) - tOf(m, rp)) || 1;
          var s = Math.min(m.front.e1 - 16, sOf(m, { x: r.cx, z: r.cz }) + 40), tt = tOf(m, rp) + sd * 130, W = half() - 14, p = at(m, s, tt);
          j.out = { x: clamp(p.x, -W, W), z: clamp(p.z, -W, W) };
          var ne = nearest(C.K, r.cx, r.cz); if (ne && ne.d < 90) smoke(C, r, ne.e.x, ne.e.z);
        }
        go(C, r, j.out.x, j.out.z, { then: 'defend', label: 'Away' });
        return;
      }
      if (r.arm === 'indirect') return;
      if (r.arm === 'armour' && m.kill && m.route) { var kq = m.route[Math.round((m.kill.i0 + m.kill.i1) / 2)]; r.live.forEach(function (u) { if (u.posture === 'hide' || u.posture === 'ambush') u.posture = 'normal'; }); tankTo(C, r, kq.x, kq.z, 2, r); return; }
      holdHere(C, r, 'the killing ground');
      r.live.forEach(function (u) { if (u.posture === 'hide' || u.posture === 'ambush') u.posture = 'defend'; });
    });
    return true;
  }
  function doColumn(C) {
    var g = C.g, m = C.m, st = m.st || {}, K = C.K, R = m.route, now = g.battleClock || 0;
    if (!R || R.length < 4) return false;
    if (!m.col) {
      // THE ORDER OF MARCH: scouts and a tank or two in front, then the infantry, the rest of the armour and the guns
      var rk = function (r) { return r.arm === 'recon' ? 0 : r.arm === 'armour' ? 1 + (r.live[0].def.capacity ? 3 : 0) : r.arm === 'rifle' || r.arm === 'assault' ? 2 : 4; };
      m.colA = alongOf(R);
      // (round 122, OOSTERBEEK's find: `colHead122`) THE HEAD OF THE COLUMN IS WHO STANDS FURTHEST ALONG THE ROAD, as `depColumn` has placed them. Measured from the road's beginning the LAST
      // troop was number one, the real head kept its distance behind it, and on a road nobody can leave sixteen tanks stood there till the clock ran out (Neerpelt).
      var far = function (r) { var i = routeIdx(m, r.cx, r.cz); return i.d < 60 ? m.colA[i.i] : -i.d; };
      m.col = C.recs.slice().sort(g.colHead122 === true ? function (a, b) { return far(b) - far(a); } : function (a, b) { return rk(a) - rk(b) || hyp(a.cx - R[0].x, a.cz - R[0].z) - hyp(b.cx - R[0].x, b.cz - R[0].z); }).map(function (r) { return r.sq; });
    }
    // (the order of march is the living's: with the leading sections dead everybody kept his distance from nobody, seventeen minutes long)
    var hit = st.sprung && now - st.sprung < 240 && near(K, C.cx, C.cz, 120) > 0, order = m.col.filter(function (sq) { return C.recs.some(function (r) { return r.sq === sq; }); }), len = m.colA[m.colA.length - 1];
    // how far along the head is: the others keep their distance behind it
    var pos = {}, headA = 0;
    C.recs.forEach(function (r) { var i = routeIdx(m, r.cx, r.cz); pos[r.sq.id] = { a: m.colA[i.i], d: i.d }; if (i.d < 60) headA = Math.max(headA, m.colA[i.i]); });
    C.recs.forEach(function (r) {
      var k = order.indexOf(r.sq); if (k < 0) k = order.length;
      var me = pos[r.sq.id], ne = nearest(K, r.cx, r.cz), j = J(r);
      if (r.arm === 'indirect' && hit) return;
      if (hit && ne && ne.d < 110) {
        var veh = r.arm === 'armour', lead = k < Math.max(1, order.length * 0.3);
        if (veh && me.a > m.colA[m.kill.i1] - 30) { /* past the worst of it: keep going, below */ }
        else if (veh) { claim(C, r); C.g._squadTask(r, 'fire', ne.e.x, ne.e.z, { firm: true, inPlace: false, go122: null }); return; }
        else if (lead) { task(C, r, 'fire', ne.e.x, ne.e.z, { firm: true }); return; }
        // THE REST GO FOR THE NEAR SIDE OF IT: into the men who are shooting, not along the road
        else if (r.arm === 'rifle' || r.arm === 'assault' || r.arm === 'recon') { if (!j.asl) { j.asl = true; m.asl = (m.asl || 0) + 1; note(m, g, 'column assaults', { d: +ne.d.toFixed(0) }); } task(C, r, ne.d < 34 ? 'assault' : 'counter', ne.e.x, ne.e.z); return; }
        else { task(C, r, 'fire', ne.e.x, ne.e.z); return; }
      }
      var gap = 15, want = Math.min(len, Math.max(headA - k * gap, me.a) + (k === 0 ? 42 : 34)), i = 0;
      if (k > 0 && !hit) want = Math.min(want, Math.max(me.a + 2, headA - k * gap * 0.8));
      while (i < R.length - 1 && m.colA[i] < want) i++;
      if (want >= len - 2) { var x0 = m.exits[C.T]; if (x0) { go(C, r, clamp(R[i].x, x0.x0 + 5, x0.x1 - 5), clamp(R[i].z, x0.z0 + 5, x0.z1 - 5), { mode: 'normal', then: 'go', push: true, form: 'column', label: 'On the march' }); return; } }
      go(C, r, R[i].x, R[i].z, { mode: hit ? 'fast' : 'normal', then: 'go', push: hit && me.a > m.colA[m.kill.i0], form: 'column', label: 'On the march' });
    });
    return true;
  }

  // ---- breakthrough, breakout, relief, raid, last stand -------------------------
  /** Once there is a hole, whatever can go goes: the vehicles first, then the men, by the nearest lane that nobody is
   *  known to be holding. The hole is a stretch of his line with nobody known within thirty units of it. */
  function hole(C) {
    var m = C.m, F = m.front, W = half() * 0.8, best = null, vpS = 0;
    for (var t = -W; t <= W; t += 14) {
      var w = 0;
      C.K90.forEach(function (e) { var es = sOf(m, e); if (es > F.d - 0.2 * F.gap - 10) { var dl = Math.abs(tOf(m, e) - t); if (dl < 34) w += e.w * (1 - dl / 34); } });
      var reach = 1e9; C.recs.forEach(function (r) { reach = Math.min(reach, Math.abs(tOf(m, { x: r.cx, z: r.cz }) - t) + Math.max(0, F.d - sOf(m, { x: r.cx, z: r.cz })) * 0.6); });
      var c = w * 10 + reach * 0.35 + vpS;
      if (!best || c < best.c) best = { c: c, t: t, w: w };
    }
    return best;
  }
  /** Ground near (s, t) that his front cannot see into. */
  function hide(C, s, t, R) {
    var g = C.g, m = C.m, best = null, bs = -1e9, H = half() - 6;
    for (var a = -R; a <= R; a += 6) for (var b = -R; b <= R; b += 6) {
      var p = at(m, s + a, t + b), gx = wc(p.x), gz = wc(p.z);
      if (Math.abs(p.x) > H || Math.abs(p.z) > H || !passable(g, gx, gz)) continue;
      var sc = hidden(g, m, C.T, p.x, p.z) * 2.4 + g._coverAtCell(gx, gz) * 1.2 - (Math.abs(a) + Math.abs(b)) * 0.015;
      if (sc > bs) { bs = sc; best = p; }
    }
    return best || at(m, s, t);
  }
  /** THE NARROW FRONT (Schwerpunkt): one lane, two sections abreast in front, the next wave forty units behind them, all
   *  of it pointed at the same hundred metres of his line; the guns and the tanks shoot it in by the commander's own rules.
   *  The lane is where least of him is known to be, near the road the vehicles will want and near where the force stands. */
  function doNarrow(C) {
    var g = C.g, m = C.m, F = m.front, W = half() * 0.75, foot = C.recs.filter(function (r) { return !r.taken && (r.arm === 'rifle' || r.arm === 'assault' || r.arm === 'recon') && r.sq.state !== 'broken' && !r.sq._m122g; });
    if (!foot.length) return;
    if (m.lane == null || (!m.laneOK && g.time - m.laneT > 45 && C.K90.length)) {
      var rd = armourRoad(g, m), h = hole(C), t0 = h ? h.t : 0;
      // …looked at again once, when there is something known of him; after that the attack is where it is
      if (m.lane != null) m.laneOK = true;
      m.lane = clamp(rd != null && Math.abs(rd - t0) < 60 ? (rd + t0) / 2 : t0, -W, W); m.laneT = g.time;
      note(m, g, 'the main effort', { lane: +m.lane.toFixed(0) });
    }
    foot.sort(function (a, b) { return (sOf(m, { x: b.cx, z: b.cz }) - Math.abs(tOf(m, { x: b.cx, z: b.cz }) - m.lane) * 0.5) - (sOf(m, { x: a.cx, z: a.cz }) - Math.abs(tOf(m, { x: a.cx, z: a.cz }) - m.lane) * 0.5); });
    var n1 = Math.max(1, Math.min(3, Math.round(foot.length * 0.4))), lead = 0;
    foot.slice(0, n1).forEach(function (r) { lead += sOf(m, { x: r.cx, z: r.cz }); }); lead /= n1;
    // THE LINE OF DEPARTURE: out of his sight, three hundred metres short. The leading sections lie up there until the guns
    // and the machine guns have been at him for a while (or there is no more time for it), and go in together behind smoke
    var ld = m.ld || (m.ld = { go: 0, at: 0, t0: g.time, sp: {} }), up = 0;
    foot.slice(0, n1).forEach(function (r) { var q = J(r).ldp; if (q && hyp(r.cx - q.x, r.cz - q.z) < 14) up++; });
    if (!ld.at && up >= Math.max(1, Math.ceil(n1 * 0.6))) ld.at = g.time;
    if (!ld.go && ((ld.at && g.time - ld.at > 25 && (C.cmd.dominance == null || C.cmd.dominance > 0.25 || g.time - ld.at > 75)) || g.time - ld.t0 > (g.battleDuration || 1800) * 0.3)) { ld.go = g.time; note(m, g, 'in they go', { up: up, of: n1 }); }
    foot.forEach(function (r, i) {
      var s = sOf(m, { x: r.cx, z: r.cz }), ne = nearest(C.K, r.cx, r.cz), p, j = J(r);
      if (i < n1) {
        if (!ld.go) {
          if (!j.ldp) j.ldp = hide(C, F.d - Math.min(78, F.gap * 0.42), m.lane + (i - (n1 - 1) / 2) * 30, 22);
          if (hyp(r.cx - j.ldp.x, r.cz - j.ldp.z) < 12) { task(C, r, 'reserve', r.cx, r.cz, { sneak: true }); return; }
          advance(C, r, j.ldp.x, j.ldp.z, { via: true, label: 'For the start line' }); return;
        }
        p = at(m, F.d + 14, m.lane + (i - (n1 - 1) / 2) * 24);
        if (ne && ne.d < 85) smoke(C, r, ne.e.x, ne.e.z);
        if (ne && ne.d < 34) { task(C, r, 'assault', ne.e.x, ne.e.z); return; }
        if (g.time - ld.go < 45 || !C.g._directContact(r)) go(C, r, p.x, p.z, { mode: 'fast', then: 'go', via: true, form: 'loose', label: 'The main effort' });
        else task(C, r, 'bound', p.x, p.z);
        return;
      }
      p = at(m, Math.min(F.d + 4, lead - 36 - Math.floor((i - n1) / 3) * 26), m.lane + (((i - n1) % 3) - 1) * 26);
      if (sOf(m, p) < s + 6) { task(C, r, 'reserve', r.cx, r.cz); return; }
      advance(C, r, p.x, p.z, { mode: 'normal', via: true, label: 'Following up' });
    });
  }
  function doExploit(C) {
    var g = C.g, m = C.m, F = m.front, st = m.st || {}, x0 = m.exits[C.T], K = C.K;
    if (!x0) return false;
    var adv = 0, tot = 0;
    C.recs.forEach(function (r) { tot += r.str; if (sOf(m, { x: r.cx, z: r.cz }) > F.d - 0.14 * F.gap) adv += r.str; });
    var own = flagsOf(g, m, function (o, v) { return o.own === C.foe && v.owner === C.T; }), clk = (g.battleClock || 0) / Math.max(1, g.battleDuration || 1800);
    if (!m.through && ((own >= 1 && adv > tot * 0.2) || adv > tot * 0.4 || clk > (m.type === 'breakout' ? 0.35 : 0.6))) { m.through = true; note(m, g, 'the hole', { flags: own, adv: +(adv / Math.max(1, tot)).toFixed(2), clock: +clk.toFixed(2) }); say(g, C.T, '→ There is the hole. Everything that can move, through it.'); }
    if (!m.through) { doNarrow(C); return false; }
    var h = m.holeT && g.time - m.holeT.at < 25 ? m.holeT : (m.holeT = Object.assign({ at: g.time }, hole(C)));
    var fixN = 0, maxFix = Math.max(1, Math.round(C.recs.length * 0.25));
    C.recs.slice().sort(function (a, b) { return (b.arm === 'armour' ? 1 : 0) - (a.arm === 'armour' ? 1 : 0); }).forEach(function (r) {
      if (r.taken || r.arm === 'indirect' || r.sq.state === 'broken') return;
      var s = sOf(m, { x: r.cx, z: r.cz }), ne = nearest(K, r.cx, r.cz);
      // the shoulders: whoever is in the thick of it keeps him busy while the others go
      if (r.arm !== 'armour' && C.g._directContact(r) && ne && ne.d < 60 && s < F.d + 10 && fixN < maxFix) { fixN++; task(C, r, 'fire', ne.e.x, ne.e.z, { firm: true }); return; }
      var p = s < F.d + 8 ? at(m, F.d + 26, h.t) : null, q = at(m, F.e1 - 12, clamp(h.t, tOf(m, { x: x0.x0, z: x0.z0 }), tOf(m, { x: x0.x1, z: x0.z1 })) || h.t);
      if (!p || hyp(p.x - r.cx, p.z - r.cz) < 14) p = { x: clamp(q.x, x0.x0 + 6, x0.x1 - 6), z: clamp(q.z, x0.z0 + 6, x0.z1 - 6) };
      go(C, r, p.x, p.z, { mode: ne && ne.d < 80 ? 'fast' : 'normal', then: 'go', push: s > F.d - 0.1 * F.gap, label: 'Through the hole' });
    });
    return false;
  }
  function doGarrison(C) {
    var g = C.g, m = C.m, k = m.objectives[0], v = k && g.victoryPoints[k.i], K = C.K, now = g.time;
    if (!v) return doDefend(C);
    // (round 122, `garrison122`) the keep is retaken by the two sections nearest to it, not by every one within a hundred and fifty metres of streets; and a section that fights
    // from its house stays in it: of twenty men who came out to draw the ring in eleven fell on the way (INTEGRATE2, eight battles)
    var two122 = g.garrison122 === true, ctr = two122 ? C.recs.filter(function (r) { return r.arm !== 'indirect' && r.arm !== 'at' && r.arm !== 'support' && r.sq.state !== 'broken' && hyp(r.cx - v.x, r.cz - v.z) < 95; }).sort(function (a, b) { return hyp(a.cx - v.x, a.cz - v.z) - hyp(b.cx - v.x, b.cz - v.z) || a.sq.id - b.sq.id; }).slice(0, 2) : null;
    // the ring draws in: a section pressed on the outside comes back beside the keep, and the keep is retaken at once
    C.recs.forEach(function (r) {
      var j = J(r), d = hyp(r.cx - v.x, r.cz - v.z);
      if (j.str == null) j.str = r.str;
      if (r.arm === 'indirect' || r.sq.state === 'broken') return;
      if (v.owner === C.foe || (v.capTeam === C.foe && v.cap > 0.3)) { if (d < 95 && r.arm !== 'at' && r.arm !== 'support' && (!ctr || ctr.indexOf(r) >= 0)) { if (!m.keepCtr || now - m.keepCtr > 60) { m.keepCtr = now; note(m, g, 'the keep retaken', {}); } task(C, r, d < 34 ? 'assault' : 'counter', v.x, v.z); return; } }
      // (a section in the house at another objective IS a strongpoint: it is not called in while it is a section)
      if (!j.inn && !(two122 && r.live.some(function (u) { return u._garT122 !== undefined && u._inRoom(); })) && d > 26 && (j.obj == null || r.str < j.str * 0.35) && (near(K, r.cx, r.cz, 30) >= r.str * 0.9 || r.str < j.str * 0.6)) { j.inn = true; j.goT = now; note(m, g, 'ring in', { d: +d.toFixed(0) }); var ne = nearest(K, r.cx, r.cz); if (ne) smoke(C, r, ne.e.x, ne.e.z); }
      if (j.inn && !j.set) {
        var a = Math.atan2(r.cz - v.z, r.cx - v.x), tk = go(C, r, v.x + Math.cos(a) * 13, v.z + Math.sin(a) * 13, { then: 'dig', label: 'Drawing in' });
        if ((tk && tk.there) || d < 17 || now - j.goT > 120) j.set = true;
        return;
      }
      if (r.arm === 'armour') return;
      holdHere(C, r, 'the ring');
    });
    return false;
  }
  /** THROUGH THE GAPS (`game.raidNight122`, main, 26 Dec). A raid is scouted the night before: they know where the posts are, and which way goes between them. The cheapest way over squares of 32 m from where they start to a
   *  place 150 m from the target, dear within 180 m of a section on watch, dearer the nearer; worked out once, when they set off. Without it the computer's raiders walked into a picket 400 m out in eight raids of ten. */
  function wayOfRaid(C) {
    var g = C.g, m = C.m, tg = m.rules.target; if (m.way9) return m.way9;
    var H = half() - 8, S = 8, n = Math.floor(2 * H / S) + 1, N = n * n, P = [], W = function (i) { return i * S - H; }, I = function (v) { return clamp(Math.round((v + H) / S), 0, n - 1); }, x0 = 0, z0 = 0, k = 0;
    var by = new Map(); g.units.forEach(function (u) { if (!fit(u)) return; if (u.team === m.at && !u.def.vehicle) { x0 += u.pos.x; z0 += u.pos.z; k++; } if (u.team !== m.dt || u._sleep122) return; var q = u.squad || u; if (!by.has(q)) by.set(q, []); by.get(q).push(u); });
    by.forEach(function (L) { P.push({ x: L.reduce(function (a, u) { return a + u.pos.x; }, 0) / L.length, z: L.reduce(function (a, u) { return a + u.pos.z; }, 0) / L.length }); });
    var risk = function (x, z) { var r = 0; P.forEach(function (p) { var d = hyp(p.x - x, p.z - z); r += d < 20 ? 14 : d < 32 ? 5 : d < 46 ? 1.2 : 0; }); return r; };
    var c = new Float32Array(N), D = new Float32Array(N).fill(1e9), B = new Int32Array(N).fill(-1), done = new Uint8Array(N), hp = [], i, j;
    for (i = 0; i < N; i++) { var x = W(i % n), z = W((i / n) | 0); c[i] = (passable(g, wc(x), wc(z)) ? 1 : 9) + risk(x, z); }
    var up = function (a) { hp.push(a); for (var q = hp.length - 1; q > 0;) { var p = (q - 1) >> 1; if (D[hp[p]] <= D[hp[q]]) break; var t = hp[p]; hp[p] = hp[q]; hp[q] = t; q = p; } };
    var pop = function () { var r = hp[0], l = hp.pop(); if (hp.length) { hp[0] = l; for (var q = 0; ;) { var a = 2 * q + 1, b = a + 1, s = q; if (a < hp.length && D[hp[a]] < D[hp[s]]) s = a; if (b < hp.length && D[hp[b]] < D[hp[s]]) s = b; if (s === q) break; var t = hp[s]; hp[s] = hp[q]; hp[q] = t; q = s; } } return r; };
    var s0 = I(z0 / Math.max(1, k)) * n + I(x0 / Math.max(1, k)); D[s0] = 0; up(s0);
    while (hp.length) { var a = pop(); if (done[a]) continue; done[a] = 1; var ax = a % n, az = (a / n) | 0; for (i = -1; i <= 1; i++) for (j = -1; j <= 1; j++) { if (!i && !j || ax + i < 0 || az + j < 0 || ax + i >= n || az + j >= n) continue; var b = a + i + j * n, d = D[a] + (i && j ? 1.414 : 1) * (c[a] + c[b]) / 2; if (d < D[b]) { D[b] = d; B[b] = a; up(b); } } }
    var best = null; for (i = 0; i < 16; i++) { var px = clamp(tg.x + Math.cos(i * Math.PI / 8) * 38, -H, H), pz = clamp(tg.z + Math.sin(i * Math.PI / 8) * 38, -H, H), v = D[I(pz) * n + I(px)] + 2 * risk(px, pz); if (passable(g, wc(px), wc(pz)) && (!best || v < best.v)) best = { v: v, x: px, z: pz }; }
    if (!best) return m.way9 = { pts: [], risk: risk };
    var pts = [{ x: best.x, z: best.z }], e = B[I(best.z) * n + I(best.x)], step = 0; while (e >= 0 && e !== s0) { if (++step % 3 === 0) pts.unshift({ x: W(e % n), z: W((e / n) | 0) }); e = B[e]; }
    return m.way9 = { pts: pts, risk: risk };
  }
  function doRaid(C) {
    var g = C.g, m = C.m, st = m.st || {}, tg = m.rules.target, K = C.K, now = g.time;
    if (!tg) return false;
    var left = targetLeft(m), live = tg.units.filter(function (u) { return u.alive && u.team === m.dt; });
    if (live.length) { tg.x = live.reduce(function (a, u) { return a + u.pos.x; }, 0) / live.length; tg.z = live.reduce(function (a, u) { return a + u.pos.z; }, 0) / live.length; }
    var ps = C.recs.filter(function (r) { return r.arm !== 'indirect' && !(g.raidNight122 === true && (r.arm === 'armour' || gunRec(r))); }), hz = m.zones[C.T][0];
    if (!st.blown && left) {
      // (`raidNight122`) NO TANK CREEPS UP ON ANYBODY: a Sherman shot the gun at Ortona from 340 m in the third minute, another one at Hedgerow Hell from 1,500. They stay at the start line, answer who fires at them (`holds`), and cover the way home
      if (g.raidNight122 === true) C.recs.forEach(function (r) { if (r.arm === 'armour' || gunRec(r)) holdHere(C, r, 'the way home'); });
      // a covering group on one side of it, the assault group in from the other; nothing fires until they are there
      var fr0 = sOf(m, tg), tt = tOf(m, tg), up = 0;
      ps.sort(function (a, b) { return (a.arm === 'support' || a.arm === 'at' ? 0 : 1) - (b.arm === 'support' || b.arm === 'at' ? 0 : 1); });
      var nc = Math.max(1, Math.round(ps.length * 0.34));
      // (`raidNight122`) A THIRD OF THE MEN COVER, NOT A THIRD OF THE SECTIONS: at Hedgerow Hell two platoons of fifteen fired and seventeen men went in. The weapons first, then the smallest
      if (g.raidNight122 === true && ps.length > 1) { ps.sort(function (a, b) { return (a.arm === 'support' || a.arm === 'at' ? 0 : 1) - (b.arm === 'support' || b.arm === 'at' ? 0 : 1) || a.live.length - b.live.length || (a.sq.uid || 0) - (b.sq.uid || 0); }); var all9 = ps.reduce(function (n, r) { return n + r.live.length; }, 0), in9 = 0; nc = 0; while (nc < ps.length - 1 && (nc === 0 || Math.abs(in9 + ps[nc].live.length - all9 * 0.34) < Math.abs(in9 - all9 * 0.34))) in9 += ps[nc++].live.length; }
      ps.forEach(function (r, i) {
        var j = J(r), cov = i < nc && ps.length > 1, nt = g.raidNight122 === true && g._daylight < 0.5, sp = cov ? ground(g, m, fr0 - (nt ? 42 : 58), tt + (nt ? 20 : 26), 1, 16) : ground(g, m, fr0 - (nt ? 24 : 34), tt - (nt ? 18 : 30), 1, 14), d = hyp(r.cx - sp.x, r.cz - sp.z), out9 = g.raidNight122 === true && st.assault;      // (in the dark both places are nearer; once they are found nobody creeps any more)
        j.cov = cov;
        if (d < 12) { up++; j.up = true; }
        var hot = C.g._directContact(r);
        // (`raidNight122`) A PICKET IN THE WAY IS FOUGHT. They ran into the outposts 400 m before the Merville Battery and lost eighteen men at forty paces, "working in quietly": whoever is shot at from close by, away from the target, fires or goes for him; the raid is found then. (By night to SEE him is not to be found by him: they go round, or on)
        if (g.raidNight122 === true && hyp(r.cx - tg.x, r.cz - tg.z) > 40) {
          var pk9 = nearest(K, r.cx, r.cz);
          if (pk9 && pk9.d < 42 && ((hot && !nt) || r.live.some(function (u) { return now - (u._attackedT == null ? -99 : u._attackedT) < 8; }))) {
            if (!st.assault) { st.assault = now; note(m, g, 'raid found', { picket: true }); }
            j.rb = null; if (cov) task(C, r, 'fire', pk9.e.x, pk9.e.z); else task(C, r, pk9.d < 34 ? 'assault' : 'counter', pk9.e.x, pk9.e.z);
            return;
          }
        }
        // (`raidNight122`) in by the way between the posts, all of them to one place, and from there together
        if (nt && !out9 && !st.assault && wayOfRaid(C).pts.length) {
          var R9 = m.way9.pts, q9; if (j.ri == null) j.ri = 0;
          while (j.ri < R9.length - 1 && hyp(r.cx - R9[j.ri].x, r.cz - R9[j.ri].z) < 11) j.ri++;
          q9 = R9[j.ri]; if (d < 12) up--; j.up = false;
          if (j.ri === R9.length - 1 && hyp(r.cx - q9.x, r.cz - q9.z) < 15 && r.live.filter(function (u) { return hyp(u.pos.x - q9.x, u.pos.z - q9.z) < 18; }).length >= r.live.length * 0.7) { up++; j.up = true; if (st.place9 == null) st.place9 = now; }
          // ALL THERE: AND STILL NOBODY RUNS. The covering party crawls to where it can fire, the others on towards the gun, until they are found or sixty metres from it. (Fifty-one men lay unseen 145 m from the gun at Hedgerow Hell, got up,
          // and ran at a garrison that then had two minutes to shoot them: nought of twenty-four on the three open maps)
          if (st.creep9 != null) {
            var dg9 = r.live.reduce(function (b, u) { return Math.min(b, hyp(u.pos.x - tg.x, u.pos.z - tg.z)); }, 1e9); up = 0;
            if (cov) go(C, r, sp.x, sp.z, { mode: 'sneak', then: 'watch', label: 'Covering, quietly' });
            else {
              if (dg9 < 13 || now - st.creep9 > 540) { st.assault = now; note(m, g, 'raid goes in', { creep: Math.round(dg9) }); }
              // LINE BY LINE, SIDE BY SIDE: 120 m, 90, 60 from the gun, and nobody goes on before the others are up. (They crept in a file: when the first man was seen at 80 m, the last platoon lay 240 m back and had a minute and a half to run)
              var L9 = st.line9 || (st.line9 = { d: 30, t: now }), e9 = R9[R9.length - 1], ex = e9.x - tg.x, ez = e9.z - tg.z, el = hyp(ex, ez) || 1, k9 = (i - nc - (ps.length - nc - 1) / 2) * 9, px = tg.x + ex / el * L9.d - ez / el * k9, pz = tg.z + ez / el * L9.d + ex / el * k9;
              if (!passable(g, wc(px), wc(pz))) { px = tg.x + ex / el * L9.d; pz = tg.z + ez / el * L9.d; }
              if (r.live.filter(function (u) { return hyp(u.pos.x - px, u.pos.z - pz) < 13; }).length >= r.live.length * 0.7) L9.up = (L9.up || 0) + 1;
              go(C, r, px, pz, { mode: 'sneak', then: 'watch', form: 'loose', label: 'Creeping up' });
            }
            return;
          }
          go(C, r, q9.x, q9.z, { mode: j.ri === R9.length - 1 || m.way9.risk(r.cx, r.cz) > 0 ? 'sneak' : 'normal', then: 'watch', form: 'loose', label: 'Working in quietly' });
          return;
        }
        // (`raid122`) the assault goes in from where it can be made: whoever is farther off than that comes up first, by the ground nobody looks at, at the pace the ground allows
        if (g.raid122 === true && hyp(r.cx - tg.x, r.cz - tg.z) > (nt && !out9 ? (cov ? 58 : 40) : cov ? 80 : 60)) {
          var ne = nearest(K, r.cx, r.cz), bl = j.rb, seen9 = r.live.some(function (u) { return now - (u._attackedT == null ? -99 : u._attackedT) < 5; });
          if ((seen9 || out9) && ne) smoke(C, r, ne.e.x, ne.e.z);
          if (!bl || hyp(r.cx - bl.x, r.cz - bl.z) < 8 || now - bl.t > 75) { var nb = covert(C, r, j, sp, 40); j.was = { x: r.cx, z: r.cz }; bl = j.rb = { x: nb.x, z: nb.z, exp: nb.exp, t: now }; }
          go(C, r, bl.x, bl.z, { mode: seen9 || out9 ? 'fast' : bl.exp > 0.3 && hyp(r.cx - tg.x, r.cz - tg.z) < 110 ? 'sneak' : 'normal', then: 'watch', form: 'loose', label: out9 ? 'Going in' : 'Working in quietly' });
          return;
        }
        if (st.assault || (hot && hyp(r.cx - tg.x, r.cz - tg.z) < 90)) {
          if (!st.assault) { st.assault = now; note(m, g, 'raid goes in', { early: true }); }
          if (cov && nt) r.live.forEach(function (u) { if (u.moveMode === 'sneak') u.moveMode = 'normal'; });      // (who crawls does not fire: the covering party had not fired a shot)
          if (cov) task(C, r, 'fire', tg.x, tg.z); else { var dt = hyp(r.cx - tg.x, r.cz - tg.z); if (nt && dt > 12 && !(r.supp > 0.7)) { r.live.forEach(function (u) { u._nightT122 = now + 5; }); go(C, r, tg.x, tg.z, { mode: 'fast', then: null, form: 'loose', label: 'Going in' }); } else task(C, r, dt < 34 ? 'assault' : 'counter', tg.x, tg.z); }      // (by night at a run: the sections stand to within the minute)
          return;
        }
        go(C, r, sp.x, sp.z, { mode: d < 130 ? 'sneak' : 'normal', then: 'watch', label: 'Working in quietly' });
      });
      if (st.line9 && !st.assault) { var l9 = st.line9; if ((l9.up || 0) >= ps.length - nc || now - l9.t > 80) { if (l9.d > 15) { l9.d = Math.max(14, l9.d - 8); l9.t = now; } else { st.assault = now; note(m, g, 'raid goes in', { creep: l9.d }); } } l9.up = 0; }
      if (!st.assault && (up >= Math.max(1, ps.length * 0.7) || (st.place9 != null && up >= (now - st.place9 > 300 ? 1 : now - st.place9 > 120 ? ps.length / 2 : 1e9)))) { if (g.raidNight122 === true && g._daylight < 0.5 && ps.length > 1 && m.way9 && m.way9.pts.length) { if (st.creep9 == null) { st.creep9 = now; note(m, g, 'raid creeps up', { up: up }); } } else { st.assault = now; note(m, g, 'raid goes in', { early: false }); } }
      return true;
    }
    // done: smoke, and home
    C.recs.forEach(function (r) {
      var j = J(r), ne = nearest(K, r.cx, r.cz);
      if (!j.sm && ne && ne.d < 90) j.sm = smoke(C, r, ne.e.x, ne.e.z);
      go(C, r, clamp(r.cx, Math.min(hz.x0 + 14, (hz.x0 + hz.x1) / 2), Math.max(hz.x1 - 14, (hz.x0 + hz.x1) / 2)), clamp(r.cz, Math.min(hz.z0 + 14, (hz.z0 + hz.z1) / 2), Math.max(hz.z1 - 14, (hz.z0 + hz.z1) / 2)), { then: 'defend', label: 'Home' });
    });
    return true;
  }
  /** The pocket of a relief holds its ring until the guns are close, then comes out to meet them. */
  function doPocket(C) {
    var g = C.g, m = C.m, P = m.pocket;
    if (!P) return;
    var out = 1e9;
    C.recs.forEach(function (r) { if (!r.sq._m122g) out = Math.min(out, hyp(r.cx - P.x, r.cz - P.z)); });
    C.recs.forEach(function (r) {
      if (!r.sq._m122g) return;
      if (out < 95 && r.arm !== 'indirect' && r.str > 2 && J(r).out !== false) { if (!J(r).out) { J(r).out = true; note(m, g, 'pocket comes out', {}); } var q = at(m, sOf(m, P) - 42, tOf(m, P)); task(C, r, 'bound', q.x, q.z); return; }
      holdHere(C, r, 'the pocket');
    });
  }
  /** The ring round a pocket or a breakout: the most of it toward whoever is coming, the rest watching the pocket. */
  function doEncircle(C) {
    return doDefend(C);
  }

  // ---- clearing a town ------------------------------------------------------------
  /** THE HOUSES OF THE FIGHT, read once: every house between the two fronts and past his, on the ground the attack goes over.
   *  `st`: null, 'taken', or 'failed' (until `at`). Cologne has some eight thousand, so each tick looks only at those near a
   *  section or the objective (`local`). */
  function houses(C) {
    var m = C.m, B = window.Buildings122, F = m.front, ids = new Set();
    if (m.hs) return m.hs;
    m.hs = [];
    if (!B || !B.inRect) return m.hs;
    bandRects(m._fr, { s0: F.a + 0.05 * F.gap, s1: F.d + 160, t0: -half() * 0.95, t1: half() * 0.95 }).concat(m.zones[m.dt] || []).forEach(function (r) {
      (B.inRect(r) || []).forEach(function (b) {
        if (b.prop || (b.w || 1) * (b.d || 1) < 4 || ids.has(b.id)) return;
        ids.add(b.id);
        m.hs.push({ id: b.id, x: b.cx, z: b.cz, s: sOf(m, { x: b.cx, z: b.cz }), rad: Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2 || 4, fl: b.floors || 1, st: null, at: 0, by: null, foe: 0, sus: false });
      });
    });
    // what the briefing says of him, for a start
    ((m.intelMarks || {})[C.T] || []).forEach(function (k) { if (k.kind === 'armour' || k.kind === 'mortar') return; var n = null, nd = 14; m.hs.forEach(function (h) { var d = hyp(h.x - k.x, h.z - k.z) - h.rad; if (d < nd) { nd = d; n = h; } }); if (n) n.sus = true; });
    return m.hs;
  }
  /** WHO TAKES HOUSES: a rifle or assault section with enough men for a covering party and a party to go in. Never a
   *  headquarters, an observer's party, snipers, anti-tank teams or the crew of anything. */
  function assaulter(r) { return r.live.length >= 5 && rifleSection(r) && riflesIn(r) >= 4; }
  function rifleSection(r) {
    var sq = r.sq, g = sq.group, j = sq._m122 && sq._m122.job;
    if (sq.arm122 && sq.arm122 !== 'infantry' && sq.arm122 !== 'engineers') return false;      // (TOE's own word for what it is)
    if ((r.arm !== 'rifle' && r.arm !== 'assault') || j === 'hq') return false;
    return !g || g === 'rifle' || g === 'assault' || g === 'engineer' || g === 'engineers';
  }
  function riflesIn(r) { var n = 0; r.live.forEach(function (u) { var k = u.def.kind; if ((k === 'rifle' || k === 'engineer' || k === 'flame') && !u.def.scout && !u.def.observer && !/fo$|observer/.test(u.type || '')) n++; }); return n; }
  /** WORN SECTIONS (`game.worn122`). With fewer than five men or four rifles a section takes no house, and it used to go with the headquarters and the observers,
   *  thirty units behind, with nothing to do until the end. A section at half strength has just five and four: its first casualty took it out of the battle.
   *  (CAMPAIGN, Arnhem on the third day: 4 of 24 sections attacked; 35 of 99 dead fell waiting.) What a company did was to make one section of what was left of
   *  two, on the start line or in the last house taken. So two that stand together and are not being shot at (in the same house also when they are) go under one
   *  leader, up to a whole section; the one that finds nobody fires the others in, before a whole section is taken for it, or follows as the second wave.
   *  It never goes at a held house alone. */
  var WORN = { REACH: 30, HOT: 12, CAP: 12 };
  function worn(r) { return r.live.length > 0 && !assaulter(r) && rifleSection(r) && riflesIn(r) * 2 >= r.live.length; }
  /** May the commander put it together with another: all of it is his to order, and nobody of it is on a vehicle? */
  function whole(C, r) {
    var g = C.g, sq = r.sq, n = 0;
    (sq.members || []).forEach(function (u) { if (u.alive && !u.downed) n++; });
    return n === r.live.length && !sq._arr122 && !(C.T === g.playerTeam && sq._byHand122);
  }
  function joinWorn(C, up) {
    var g = C.g, m = C.m, may = function (r) { return !r.taken && up(r) && !J(r).hs && whole(C, r); };
    C.recs.filter(function (r) { return may(r) && worn(r); }).sort(function (a, b) { return a.live.length - b.live.length || a.sq.id - b.sq.id; }).forEach(function (a) {
      if (a.taken) return;
      var best = null, bk = 1e9, hot = g._directContact(a);
      C.recs.forEach(function (b) {
        if (b === a || !may(b) || b.live.length < a.live.length || a.live.length + b.live.length > WORN.CAP || (a.sq.arm122 || '') !== (b.sq.arm122 || '') || !(worn(b) || assaulter(b))) return;
        var d = hyp(a.cx - b.cx, a.cz - b.cz);
        if (d > (hot || g._directContact(b) ? WORN.HOT : WORN.REACH)) return;
        var k = d + (a.sq.formationName === b.sq.formationName ? 0 : 12) + (a.sq.platoon === b.sq.platoon ? 0 : 6) + (worn(b) ? 0 : 15);      // his own platoon first, and two worn ones before a worn and a whole one
        if (k < bk) { bk = k; best = b; }
      });
      if (!best) return;
      // (as `_amalgamate` does it: a flag of the old section does not go with the man)
      a.live.slice().forEach(function (u) { u._overwatch = false; u.hold = false; u._elem = undefined; u._owStart = 0; best.sq.add(u); });
      best.sq._elemSig = null; a.sq._task = null; a.sq._coverBy = null; a.sq._covering = null;
      m.joined = (m.joined || 0) + 1; note(m, g, 'joined', { n: a.live.length, to: best.live.length, d: +hyp(a.cx - best.cx, a.cz - best.cz).toFixed(0) });
      claim(C, a); claim(C, best);                          // it gets its orders as one section at the next look
    });
  }
  /** (`worn122`) AN ATTACK THAT IS GIVEN UP KEEPS NO HOUSE. With no section left to send, no town at the objective or the attack spent, nobody looks after the houses
   *  that were given out, and three of 295 stayed reserved to the end of the battle for sections breaking contact (first hearing, Stalingrad, 162 to 235 s). No failure
   *  goes on the house's account: if the attack goes on after all, whoever comes first may have it at once. */
  function quit(C) {
    if (C.g.worn122 === true) (C.m.hs || []).forEach(function (h) { if (!h.by) return; if (h.by._m122 && h.by._m122.hs === h) h.by._m122.hs = null; h.by = null; C.m.houseFree = (C.m.houseFree || 0) + 1; });
    return false;
  }
  /** AN ATTACK THAT COSTS TOO MUCH STOPS (`game.breakOff122`). A section went on at a held house until it had lost nearly half, was given the next house in the
   *  same second, and went on so to its last man (Arnhem's bridge, seed 7: three sections of eleven gone to a man, 78 of 138 in ten minutes); what was too weak to
   *  assault stood in the street sixty to a hundred metres before the windows, "behind the platoon", and a quarter of all the dead fell there. A commander stops
   *  before that and lets his guns work: a rush that has lost LOST of its men, with nobody in the house yet, goes back into a house nobody holds, stays there REST seconds, and
   *  the house it failed at is not tried again until it has had SHELL seconds of the guns' fire (or WAIT seconds have gone by, where no gun bears on it). At half
   *  its first strength a section fires from cover and is sent into no more houses. Whoever is not fit to assault keeps out of sight of the windows.
   *  STORM (`game.shellFirst122`): so many houses are stormed at a time. A house was given to every section there was, four in the first minute and eleven in the first five: 63 of 84 attackers and 53 of 85
   *  defenders fell in the first quarter of an hour, and then forty men were left on either side for the rest of it (Arnhem, seeds 7 and 109). Two, and everybody else fires them in or keeps under cover.
   *  IN WAVES (`game.breakOff122`). The attack had no end: section after section went in until there was nobody left who could, 57 and 62 % of them in twenty minutes, whatever their way and however well covered
   *  (round r_). No company commander does that. He attacks, and when WAVE of the men he began with are down since this attack began he calls it off: whoever is not in his house by then goes back under cover,
   *  and for PAUSE seconds only the guns, the mortars and the machine guns work. Then the next one. When CULM of them are gone he attacks no more: he holds what he has and leaves the rest to his guns. */
  var BACK = { LOST: 0.67, REST: 45, SHELL: 25, WAIT: 120, SEEN: 75, REACH: 48, NEAR: 95, STORM: 2, WAVE: 0.1, CULM: 0.28, PAUSE: 300 };
  /** Whoever of it is still on the rush, at the door or on his way to a window of that house is let go of it: an assault is on the MEN (`Unit._assault`), and went on whatever the section was told. */
  function recall(r, who) {
    r.live.forEach(function (u) {
      if (u.def.vehicle || u._playerAssault || (who && !who(u))) return;
      if (u._assault) { u.explicit = false; u._lastOrderT = -99; }
      u._assault = null; u._stack = null; u._strSpot = null; u._bound = null; u.hold = false; u.path = []; u._m122Go = 0; u._m122At = null; u._m122P = null; u._releaseMove();
    });
    r.sq._m122S = null;
  }
  /** The houses a section may be given (as in `doClear`, the next houses): only for one of these does it wait. */
  function mayTake(h, r, toVp) { var d = hyp(h.x - r.cx, h.z - r.cz); return !!(h.foe || h.sus) && d <= (h.foe ? 88 : 60) && toVp(h.x, h.z) <= Math.max(toVp(r.cx, r.cz) + 22, 36); }
  /** MAY IT BE RUSHED (`game.shellFirst122`)? A house he is not known or said to be in at any time; one he holds when it has had SHELL seconds of the guns' fire; and where no gun, tank or
   *  mortar can reach it, WAIT seconds after it was first wanted, under machine-gun fire on its windows, with smoke; twice as long while a tank is laid on it or on its way to a place from where it can be. */
  function ready(h, now) { return !(h.foe || h.sus) || h.shelled >= BACK.SHELL || (h.wantT != null && h.shW === h.wantT && h.shN >= 5) || (h.wantT != null && now - h.wantT > BACK.WAIT * (h.tk ? 2 : 1)); }
  function breakOff(C, r, h) {
    var j = J(r), now = C.g.time, m = C.m;
    h.n = (h.n || 0) + 1; h.st = 'failed'; h.at = now + BACK.WAIT; h.by = null; h.wantT = now; h.shelled = 0;
    j.hs = null; j.back = { t: now, q: null };
    m.brokeOff = (m.brokeOff || 0) + 1; note(m, C.g, 'broke off', { n: m.brokeOff, s: +h.s.toFixed(0), left: r.live.length });
    if (r.sq._task && r.sq._task.kind === 'assault') r.sq._task = null;
    recall(r); smoke(C, r, h.x, h.z);
  }
  /** Is a wave on (`BACK`, in waves)? Counted in men on foot, all sections of his; who joins later counts from then on. */
  function waves(C, foot) {
    var m = C.m, g = C.g, now = g.time, w = m.wave, men = 0;
    C.recs.forEach(function (r) { if (r.arm !== 'armour' && !gunRec(r)) men += r.live.length; });
    if (!w) w = m.wave = { n: 1, on: true, over: false, t: now, men0: men, at: men, last: men };
    if (men > w.last) { w.men0 += men - w.last; w.at += men - w.last; } w.last = men;
    if (w.on && men <= w.at - w.men0 * BACK.WAVE) {
      w.on = false; w.t = now; w.over = men <= w.men0 * (1 - BACK.CULM); note(m, g, w.over ? 'no more attacks' : 'attack called off', { n: w.n, men: men, of: w.men0 });
      foot.forEach(function (r) {
        var j = J(r), h = j.hs, d = r.sq._dr122, inn = 0; if (!h) return;
        r.live.forEach(function (u) { if (u._strSpot != null && hyp(u.pos.x - h.x, u.pos.z - h.z) < h.rad + 2) inn++; });
        if (inn >= 2 || (d && d.b && d.b.id === h.id && !d.over && (d.phase === 'in' || d.phase === 'held'))) return;      // (they are in: they finish it)
        h.by = null; j.hs = null; j.at = null; j.road = null; j.back = { t: now, q: null }; if (r.sq._task && r.sq._task.kind === 'assault') r.sq._task = null;
        recall(r); if (!C.hid || !C.hid(r)) smoke(C, r, h.x, h.z);      // (`C.hid`, of `wayIn122`: who lies out of his sight needs none)
      });
    } else if (!w.on && !w.over && now - w.t >= BACK.PAUSE) { w.on = true; w.n++; w.at = men; w.t = now; note(m, g, 'next attack', { n: w.n, men: men }); }
    return w.on;
  }
  /** Does it keep under cover: back from a rush a moment ago, or at half its first strength? */
  function spent(C, r) { var j = J(r); return !!(j.back && C.g.time - j.back.t < BACK.REST) || r.live.length * 2 <= (j.n0 || 0); }
  /** A HOUSE NOBODY HOLDS to go back to: near, on its own side rather than nearer the objective, one of ours before a strange one, with none of them known beside it. */
  function shelter(C, r, all, vp) {
    var best = null, bk = 1e9, r0 = hyp(r.cx - vp.x, r.cz - vp.z);
    all.forEach(function (q) {
      if (q.foe || q.st === 'failed' || (q.sus && q.st !== 'taken')) return;
      var d = hyp(q.x - r.cx, q.z - r.cz) - q.rad; if (d > BACK.REACH) return;
      var k = Math.max(0, d) + Math.max(0, r0 - hyp(q.x - vp.x, q.z - vp.z)) * 1.5 - (q.st === 'taken' ? 15 : 0);
      C.K.forEach(function (e) { if (hyp(e.x - q.x, e.z - q.z) < q.rad + 8) k += 25; });
      if (k < bk) { bk = k; best = q; }
    });
    return best;
  }
  /** THE FLOOR OF THAT HOUSE, the middle of it first, looked at again when it is half a minute old. Under cover is under a roof: the order used to draw a loose formation round the middle of the
   *  house, and it counted a section as in when it was within twenty metres of the walls. Of the men "back under cover" 18 % were, of those "waiting for the guns" 56, and in four battles 81 of 304
   *  dead of the attack had been told to keep back, 67 of them in the street (Arnhem, seeds 7 and 109). */
  function roomsOf(C, q) {
    var now = C.g.time, B = window.Buildings122, b, R = [];
    if (q.rooms && now - q.roomsT < 30 && now >= q.roomsT) return q.rooms;
    b = B && B.buildingAt ? B.buildingAt(q.x, q.z, 3) : null;
    if (b && b.id === q.id && b.cells) b.cells.forEach(function (c) { if (B._stands(C.g, c.x, c.z, 0)) R.push({ x: cc(c.x), z: cc(c.z) }); });
    R.sort(function (a, d) { return hyp(a.x - q.x, a.z - q.z) - hyp(d.x - q.x, d.z - q.z) || a.x - d.x || a.z - d.z; });
    q.roomsT = now; return (q.rooms = R);
  }
  /** Its orders while it keeps back: into that house, and to its windows. False: there is no such house (it holds where it is, as before). */
  function keepBack(C, r, all, vp, label) {
    var j = J(r), b = j.back || (j.back = { t: -999, q: null }), now = C.g.time, B = window.Buildings122;
    if (r.live.some(function (u) { return u._assault && !u._playerAssault; })) recall(r);
    if (C.held && !b.in && !(b.q && b.base === b.q.id)) {      // (round 122, `wayIn122`) none of his windows looks here: it lies there; one does: to the nearest place where none does, no run through the street to a house
      if (haven(C, r, label || 'under cover')) { b.to = 'haven'; b.seen = now; b.out = null; return true; }
      if (outOfSight(C, r)) { if (b.to !== 'hid') recall(r, function (u) { return hyp(u.pos.x - r.cx, u.pos.z - r.cz) < 8; }); b.to = 'hid'; b.seen = now; b.out = null; C.m.keptHid = (C.m.keptHid || 0) + 1; return lieUp(C, r, label || 'under cover'); }
      if (!b.out || now - b.outT > 10 || seenFrom(C, C.m, C.held, wc(b.out.x), wc(b.out.z))) { b.out = hideout(C, r); b.outT = now; }
      if (b.out !== undefined) b.askT = null; else { C.m.hidLate = (C.m.hidLate || 0) + 1; if (b.askT == null) b.askT = now; if (now - b.askT < IN.ASK) { claim(C, r); return true; } }      // (not looked through yet: two seconds and a half, then into a house as before)
      if (b.out) { if (b.to !== 'out' || now - b.seen > 5) { recall(r); C.m.toHide = (C.m.toHide || 0) + 1; veil(C, r); } b.to = 'out'; b.seen = now; eachTo(C, r, b.out.P, b.out.x, b.out.z, { mode: 'fast', then: 'watch', form: 'loose', label: 'Out of his sight' }); return true; }
    }
    if (!b.q || b.q.foe || (b.qT && now - b.qT > 90 && !b.in)) { b.q = shelter(C, r, all, vp); b.qT = now; b.in = false; }
    if (!b.q) return false;
    var q = b.q, R = roomsOf(C, q), S9 = R.length, inn = 0, isIn = function (u) { return S9 ? !!(B && B.inHouse(C.g, u, q.id)) : hyp(u.pos.x - q.x, u.pos.z - q.z) < q.rad + 5; };
    // (an order that begins, or begins again: nobody finishes the march he was on, which led somewhere else)
    if (b.to !== q.id || now - b.seen > 5) recall(r, function (u) { return !isIn(u); });
    b.to = q.id; b.seen = now;
    r.live.forEach(function (u) { if (isIn(u)) inn++; });
    b.in = inn >= Math.ceil(r.live.length * (b.in ? 0.5 : 0.7));
    if (!b.in) { go(C, r, q.x, q.z, { mode: 'fast', then: 'defend', form: 'loose', label: 'Back under cover' }); if (S9) r.sq._m122S = { x: q.x, z: q.z, n: r.live.length, s: R, tol: 0.9 }; }      // (each to a place in it, `marchTo`; within thirteen metres of it, as on a march, was outside the door)
    else task(C, r, 'hold', q.x, q.z, { r: clamp(q.rad + 2, 6, 20), label: label || 'under cover', inPlace: true, house122: q.id });
    C.m.keptBack = (C.m.keptBack || 0) + 1;
    return true;
  }
  /** BY THE BACKS (`game.wayIn122`; only whoever attacks a last stand; FM 31-50 1944: covered routes, smoke on every street that has to be crossed, and across it at a run). A section was given a
   *  house as the crow flies and sent there leg by leg, each leg the best of five directions within a radian of the straight line (`coveredLeg`), or along the shortest way, and at Arnhem half of the
   *  attackers' dead fell on it, to men at windows 116 m off at the median. Measured (seeds 7 and 109, thirty approaches, the windows held at the start): the shortest way lies in sight for
   *  112 and 123 m, the least-seen one for 36 and 65, and it is 6 and 13 % longer; what is left is one stretch of 36 and 54 m, and one screen of smoke hides all but its last steps. Laid by what
   *  he only SUSPECTS (16 of 19 such houses are held) it is as good. So: over the ground and through the rooms a man can walk, from his place to the first door of a house he may take, a cell in
   *  sight costs as much as SEEN out of it, DRY where no smoke is left for it (main: the shortest gap then). In sight is what a window of a house the enemy is known or said to be in has a line to
   *  (three openings a side and storey stand for a house, four where the side is long, and always the two at the corners, which see farthest along the wall: of eight men shot from a house whose openings were said not to see them the window was another one; asked once for a house and a patch of two cells a side, and only where the search comes). EDGE: that much of the price
   *  for a patch beside one in sight: nine men are thirty metres wide, and of 32 shot on their way 18 fell a few steps beside a way that was hidden itself. SHY: so many cells before the edge they halt.
   *  THE BUDGET: one search at a time for a side, NODES cells or LINES lines of sight a slice, one slice a step (twenty a second), MOST cells in all; a section asks at most every NEXT seconds, every
   *  AGAIN where nothing has changed, and a house that was too far or too open is not asked for again in NOT; at once only when he shows himself in a house that looks onto what is left of its way.
   *  The rest of the price is the time it takes: the ground's speed, a room (ROOM), a doorway nine men go through one by one (DOOR); burning ground is not gone over. LEAD: the search leans toward
   *  the houses, or it looked at half the town before it took the one gap there is (30 of its first 71 questions found nothing within the budget).
   *  THE PACE. At a walk, leg after leg, a section made 0.5 to 0.9 m/s: nobody rests, and after three and a half minutes seven of nine were winded. A man runs for thirty-six seconds before he is, and
   *  has his breath back after ten of standing still. So, bound by bound, as the manuals have it: LEG at a run, close up, breathe, on.
   *  LEG: how far they go before they close up, counted as ground where a man runs freely (rubble takes him twice the time and the breath); the halt ends with three men of four up, or after UP
   *  seconds from the first of them, and then they breathe: until two of three have it back (FRESH, a man's `fatigue`; he is "winded" from 0.6, and one who sets off again at 0.55 runs four seconds:
   *  the first battle fought with these bounds was marched like that, winded from the end of the first one to the last, at 0.7 m/s), REST seconds at most. STUCK: so long without a step, and each finds his own way. OPEN: more than that in sight before the last stretch, LAST: a longer last stretch,
   *  or RATIO times the straight distance: not this section's house. GAIN, PACE: so long on one leg, and the house is somebody else's.
   *  AT THE START LINE they wait for the guns (LINE), and until fewer than `BACK.STORM` houses are being stormed; then smoke on the last stretch as on every other, and in; a storm that is not in after STORM
   *  seconds is over. (LAST was a hundred and eighty metres, and no smoke on it: that belonged to HOUSE's drill, which is not in the package. The rush starts from the last cover and is eighty metres at most.) */
  var IN = { LOOK: 75, SEEN: 12, DRY: 40, ROOM: 2.5, DOOR: 4, FENCE: 3, LEAD: 2, EDGE: 0.15, SHY: 3, LEG: 26, REST: 10, FRESH: 0.2, STUCK: 25, RATIO: 2.5, MIN: 40, OPEN: 30, LAST: 20, NODES: 160, LINES: 160, MOST: 24000, GAIN: 60, PACE: 3, AGAIN: 60, NEXT: 20, NOT: 180, FAR: 62, BASE: 50, PAIRS: 14, NEW: 4,
    HIDE: 1600, STEPS: 22, HLINES: 1000, ASK: 2.5, PATCH: 5, OFF: 6, PUFF: 4.8, BOMB: 12, PUFFS: 3, SMOKE: 5, WAIT: 45, UP: 20, PAST: 5, FILE: 2.2, CLOSE: 1.25, TAIL: 12, INSIGHT: 5, FLEE: 45, NEAR: 14, LINE: 45, STORM: 180, MORE: 2, OLD: 150, SIDE: [[0, -1], [1, 0], [0, 1], [-1, 0]] };
  /** What stands for house `h`: `eyes`, the openings somebody could look out of; `doors`, the cells before it from which a man steps into it; `map`, what is in sight of it (0 not asked, 1 yes, 2 no). */
  function townOf(C, h) {
    var g = C.g, now = g.time, B = window.Buildings122, S = g.structures, b, by = {}, G = A.grid();
    if (h.eyes && now - h.eyesT < IN.OLD && now >= h.eyesT) return h;
    h.eyesT = now; h.eyes = []; h.doors = []; h.map = new Int8Array((G >> 1) * (G >> 1)); h.on = {};
    b = B && B.buildingAt ? B.buildingAt(h.x, h.z, 3) : null; if (!b || b.id !== h.id || !b.cells) return h;
    B._spots(g, b).forEach(function (p) { var k = p.L * 4 + p.e; (by[k] = by[k] || []).push(p); });
    Object.keys(by).forEach(function (k) { var L = by[k], n9 = L.length; (n9 > 6 ? [0, Math.floor(n9 / 3), Math.floor(n9 * 2 / 3), n9 - 1] : [0, n9 >> 1, n9 - 1]).filter(function (n, i, Z) { return Z.indexOf(n) === i; }).forEach(function (n) { var p = L[n]; h.eyes.push({ x: p.px, y: g.groundYAt(p.px, p.pz, p.L) + 0.4, z: p.pz, ox: p.ox, oz: p.oz, e: p.e }); }); });
    b.cells.forEach(function (c) { if (!B._stands(g, c.x, c.z, 0)) return; IN.SIDE.forEach(function (d) { var x = c.x + d[0], z = c.z + d[1]; if (g._houseId119(x, z) !== h.id && footing(g, x, z) && S.canCross(x, z, 0, -d[0], -d[1])) h.doors.push(z * G + x); }); });
    return h;
  }
  /** Does opening `w` look at (x, z), as far as its wall and the distance go? */
  function faces(w, x, z) { var dx = x - w.ox, dz = z - w.oz, l = hyp(dx, dz) || 1, e = IN.SIDE[w.e]; return l <= IN.LOOK && (e[0] * dx + e[1] * dz) / l >= 0.2; }
  /** Is the patch round cell (x, z) in sight of house `h`? `Q.lines` counts the lines of sight. */
  function inSight(C, Q, h, x, z) {
    var g = C.g, G = A.grid(), a = x >> 1, b = z >> 1, i = b * (G >> 1) + a, v = townOf(C, h).map[i];
    if (!v) {
      var px = (cc(a * 2) + cc(a * 2 + 1)) / 2, pz = (cc(b * 2) + cc(b * 2 + 1)) / 2, on = false;
      if (hyp(px - h.x, pz - h.z) <= IN.LOOK + h.rad) for (var k = 0, y = g.terrain.heightAt(px, pz) + 0.31; k < h.eyes.length && !on; k++) if (faces(h.eyes[k], px, pz)) { var w = h.eyes[k]; Q.lines = (Q.lines || 0) + 1; on = !!g.sightClear(w.x, w.y, w.z, px, y, pz); }
      v = h.map[i] = on ? 1 : 2;
    }
    return v === 1;
  }
  /** In sight of any of the houses in `F`; a man in a room is not. */
  function seenFrom(C, Q, F, x, z) { var g = C.g; if (g.structures && g.structures.any && g.structures.has(x, z) && g._houseId119(x, z)) return false; for (var i = 0; i < F.length; i++) if (inSight(C, Q, F[i], x, z)) return true; return false; }
  /** What a cell costs for being looked at: the price in sight, EDGE of it a patch beside one, nothing in a room. */
  function expose(C, Q, x, z) {
    var g = C.g, G = A.grid(); if (g.structures && g.structures.any && g.structures.has(x, z) && g._houseId119(x, z)) return 0;
    if (seenFrom(C, Q, Q.F, x, z)) return Q.price;
    for (var i = 0; i < 4; i++) { var a = x + IN.SIDE[i][0] * 2, b = z + IN.SIDE[i][1] * 2; if (a >= 0 && b >= 0 && a < G && b < G && seenFrom(C, Q, Q.F, a, b)) return Q.price * IN.EDGE; }
    return 0;
  }
  /** Out of sight as it stands: the man in the middle of it, the first and the last. */
  function outOfSight(C, r) {
    var u = null, bd = 1e9; r.live.forEach(function (v) { var d = hyp(v.pos.x - r.cx, v.pos.z - r.cz); if (d < bd) { bd = d; u = v; } });
    return !!C.held && [u, r.live[0], r.live[r.live.length - 1]].every(function (v) { return !v || !seenFrom(C, C.m, C.held, wc(v.pos.x), wc(v.pos.z)); });
  }
  /** Is (x, z) the floor of a house he may be in? */
  function hisFloor(C, x, z) { var g = C.g, id = g.structures && g.structures.any && g.structures.has(x, z) ? g._houseId119(x, z) || 0 : 0; return !!id && C.held.some(function (h) { return h.id === id; }); }
  /** ROOM FOR `n` MEN round cell (x0, z0), out of sight: a cell to a man and none beside another, as on a chessboard, eight metres apart (one bomb lay among six of nine men, fifteen metres from the
   *  middle of them), each reached from the middle without coming out of cover. */
  function hiddenPatch(C, x0, z0, n) {
    var g = C.g, G = A.grid(), S = g.structures, on = S && S.any, seen = {}, L = [[x0, z0]], P = [], i, d; seen[z0 * G + x0] = 1;
    for (i = 0; i < L.length && P.length < n; i++) {
      var x = L[i][0], z = L[i][1]; if (!((x - x0 + z - z0) & 1)) P.push({ x: cc(x), z: cc(z) });
      for (d = 0; d < 4; d++) {
        var a = x + IN.SIDE[d][0], b = z + IN.SIDE[d][1], k = b * G + a;
        if (seen[k] || Math.abs(a - x0) > IN.PATCH || Math.abs(b - z0) > IN.PATCH || !footing(g, a, b) || (on && !S.canCross(x, z, 0, IN.SIDE[d][0], IN.SIDE[d][1])) || hisFloor(C, a, b) || seenFrom(C, C.m, C.held, a, b)) continue;
        seen[k] = 1; L.push([a, b]);
      }
    }
    return P;
  }
  /** THE NEAREST PLACE NONE OF HIS WINDOWS LOOKS AT, by the steps a man takes to it, with room for most of them. Of 83 who fell in one attack 29 had been told to go back under cover and 20 to wait
   *  behind the platoon: a run of a hundred metres down the street to the next empty house, or no such house and a halt in the middle of it (Arnhem, seed 7). One a little further that has no window
   *  beside it is better; not at the foot of a wall he is behind (OFF). `undefined`: the lines of sight of this second are used up, ask again (what was asked is kept); null: there is none within STEPS cells of him. */
  function hideout(C, r) {
    var g = C.g, G = A.grid(), S = g.structures, on = S && S.any, m = C.m, u = middleOf(r), n = Math.min(6, r.live.length), first = null, L, seen = {}, i, d; if (!u) return null;
    if (m.hidT !== g.time) { m.hidT = g.time; m.hidL = m.lines || 0; }
    L = [[wc(u.pos.x), wc(u.pos.z), 0]]; seen[L[0][1] * G + L[0][0]] = 1;
    for (i = 0; i < L.length && i < IN.HIDE; i++) {
      if ((m.lines || 0) - m.hidL > IN.HLINES) return first || undefined;
      var x = L[i][0], z = L[i][1], s = L[i][2]; if (s > IN.STEPS || (first && s > first.s + 5)) break;
      if (!seenFrom(C, m, C.held, x, z) && !hisFloor(C, x, z) && !C.held.some(function (h) { return hyp(cc(x) - h.x, cc(z) - h.z) < h.rad + IN.OFF; })) {
        var edge = IN.SIDE.some(function (e) { return seenFrom(C, m, C.held, x + e[0] * 2, z + e[1] * 2); });
        if (!first || !edge) { var P = hiddenPatch(C, x, z, r.live.length); if (P.length >= n) { P = { x: cc(x), z: cc(z), s: s, P: P }; if (!edge) return P; first = P; } }
      }
      for (d = 0; d < 4; d++) { var a = x + IN.SIDE[d][0], b = z + IN.SIDE[d][1], k = b * G + a; if (seen[k] || !footing(g, a, b) || (on && !S.canCross(x, z, 0, IN.SIDE[d][0], IN.SIDE[d][1])) || (hisFloor(C, a, b) && !hisFloor(C, x, z))) continue; seen[k] = 1; L.push([a, b, s + 1]); }
    }
    return first;
  }
  /** The man of it who stands nearest its middle, on ground one can stand on. */
  function middleOf(r) { var u = null, bd = 1e9; r.live.forEach(function (v) { if (v.downed || v.def.vehicle) return; var d = hyp(v.pos.x - r.cx, v.pos.z - r.cz); if (d < bd) { bd = d; u = v; } }); return u; }
  /** Every man to the nearest of those places that is free, and he keeps it. */
  function eachTo(C, r, P, x, z, o) {
    var M = new Map(), left = P.slice(), t; r.live.forEach(function (u) { var b = -1, bd = 1e9; left.forEach(function (p, i) { var d = hyp(p.x - u.pos.x, p.z - u.pos.z); if (d < bd) { bd = d; b = i; } }); if (b >= 0) M.set(u, left.splice(b, 1)[0]); });
    t = go(C, r, x, z, o); r.sq._m122S = { x: x, z: z, n: r.live.length, s: P, m: M, tol: 0.9 }; return t;
  }
  /** THE HOUSE IT KEEPS BACK IN: one choice, and it stays there until it is given a house to take. In seven attacks on the ring (Arnhem, seeds 7 and 109) as many men fell between the attacks and after the last one as in them (25 to 45 of 138), and three of four on a path: a section was sent out of his sight, then into a
   *  house, then after the platoon, then out of his sight again because one man of it could be seen, a hundred and fifty times and more in a battle. So: the cheapest way through the ground from the middle of the section, a cell in his sight costs INSIGHT others, FLEE at most in all, to the first house with floor for them that he
   *  is not in, NEAR and more from the ones he is in (across a street the men in the rooms were shot through the windows), and that is not full of others of ours; every man gets the cells to a room of his own, the rooms with a window last. `undefined`: the lines of sight of this second are used up (what was asked is kept); null: there is none. */
  function refuge(C, r, lines) {
    var g = C.g, G = A.grid(), S = g.structures, m = C.m, B = window.Buildings122, u = middleOf(r), n = r.live.length, need = Math.max(2, Math.ceil(n * 0.6)), Q = { k: [], v: [] }, cost = {}, par = {}, done = {}, by = {}, win = {}, occ = {}, best = 0, lim = IN.FLEE, i = 0, d, way, Z;
    if (!u || !S || !S.any) return null;
    if (m.hidT !== g.time) { m.hidT = g.time; m.hidL = m.lines || 0; }
    C.recs.forEach(function (q) { if (q === r) return; q.live.forEach(function (v) { occ[wc(v.pos.z) * G + wc(v.pos.x)] = 1; }); var f = q.sq._m122 && q.sq._m122.haven; if (f && f.way && g.time - f.seen < 20) f.way.per.forEach(function (P) { var e = P[P.length - 1]; occ[wc(e.z) * G + wc(e.x)] = 1; }); });
    var c0 = wc(u.pos.z) * G + wc(u.pos.x), fires = S.fires || []; cost[c0] = 0; par[c0] = -1; push(Q, 0, c0);
    while (Q.k.length && i++ < IN.HIDE) {
      if ((m.lines || 0) - m.hidL > lines) return undefined;
      var c = pop(Q); if (done[c]) continue; done[c] = 1; var s = cost[c], x = c % G, z = Math.floor(c / G), id = S.has(x, z) ? g._houseId119(x, z) || 0 : 0; if (s > lim) break;
      if (id && !occ[c] && (!S.overhead122 || S.overhead122(x, z, 0)) && !fires.some(function (f) { return Math.abs(f.gx - x) < 3 && Math.abs(f.gz - z) < 3; }) && !C.held.some(function (h) { return hyp(cc(x) - h.x, cc(z) - h.z) < h.rad + IN.NEAR; })) {
        if (!win[id]) { win[id] = {}; var b9 = B && B.buildingAt ? B.buildingAt(cc(x), cc(z), 3) : null; if (b9 && b9.id === id && B._spots) B._spots(g, b9).forEach(function (p) { if (!p.L) win[id][wc(p.pz) * G + wc(p.px)] = 1; }); by[id] = []; by[id].in = 0; }
        Z = by[id]; Z.push(c); if (!win[id][c]) Z.in++;
        if (!best && Z.length >= need) { best = id; lim = Math.min(IN.FLEE + 8, s + 8); } if (id === best && Z.in >= n) break;
      }
      for (d = 0; d < 4; d++) {
        var a = x + IN.SIDE[d][0], b = z + IN.SIDE[d][1], k = b * G + a, w; if (done[k] || !footing(g, a, b) || !S.canCross(x, z, 0, IN.SIDE[d][0], IN.SIDE[d][1]) || hisFloor(C, a, b)) continue;
        w = s + (seenFrom(C, m, C.held, a, b) ? IN.INSIGHT : 1); if (cost[k] == null || w < cost[k]) { cost[k] = w; par[k] = c; push(Q, w, k); }
      }
    }
    if (!best) return null;
    Z = by[best].filter(function (c) { return !win[best][c]; }).concat(by[best].filter(function (c) { return win[best][c]; }));
    way = { per: new Map(), pts: null, len: 0, next: true, id: best };
    r.live.forEach(function (v, q) { var P = [], e = Z[q % Z.length]; for (; e >= 0; e = par[e]) P.unshift({ x: cc(e % G), z: cc(Math.floor(e / G)) }); way.per.set(v, P); if (P.length > way.len) { way.len = P.length; way.pts = P; } });
    way.x = way.pts[way.pts.length - 1].x; way.z = way.pts[way.pts.length - 1].z; return way;
  }
  /** Smoke between it and the nearest house that looks at it. */
  function veil(C, r) { var w = null, bd = 1e9; C.held.forEach(function (h) { var d = hyp(h.x - r.cx, h.z - r.cz); if (d < bd && inSight(C, C.m, h, wc(r.cx), wc(r.cz))) { bd = d; w = h; } }); if (w) smoke(C, r, w.x, w.z); }
  /** Its orders for that: ask, go, stay. False: there is no such house (then the nearest place none of his windows looks at, `hideout`). A house he comes into, or that burns, is left for another. */
  function haven(C, r, label) {
    var j = J(r), g = C.g, now = g.time, f = j.haven, n = r.live.length, inn = 0, seen, o;
    if (f && (now - f.seen > 20 || C.held.some(function (h) { return h.id === f.id; }))) f = null;
    if (!f) f = j.haven = { st: 'ask', t: now, id: 0, way: null, bad: 0 }; f.seen = now;
    if (f.st === 'none') { if (now - f.t < 45) return false; f.st = 'ask'; f.t = now; }
    if (f.st === 'ask') {
      seen = !outOfSight(C, r); o = refuge(C, r, seen ? IN.HLINES : IN.HLINES * 0.4);
      if (o === undefined && now - f.t < (seen ? IN.ASK : 15)) { C.m.hidLate = (C.m.hidLate || 0) + 1; if (seen) { claim(C, r); return true; } return lieUp(C, r, label); }
      if (!o) { f.st = 'none'; f.t = now; C.m.noRoof = (C.m.noRoof || 0) + 1; return false; }
      f.id = o.id; f.way = o; f.st = 'go'; f.t = now; C.m.roofs = (C.m.roofs || 0) + 1; recall(r); if (seen) veil(C, r);
    }
    r.live.forEach(function (u) { if (g._houseId119(wc(u.pos.x), wc(u.pos.z)) === f.id) inn++; });
    if (f.st === 'go') {
      if (inn < n && now - f.t < (inn * 4 < n * 3 ? 75 : 40)) { go(C, r, f.way.x, f.way.z, { way: f.way, then: 'watch', form: 'loose', mode: 'fast', label: 'Into a house out of his sight' }); return true; }
      if (inn * 2 < n) { f.st = ++f.bad > 1 ? 'none' : 'ask'; f.t = now; claim(C, r); return true; }
      f.st = 'in'; f.t = now; C.m.roofed = (C.m.roofed || 0) + 1;
    }
    // (his post is here now: a man goes back to where he was told to stand, `_returnToAnchor`, and that was the last place, a hundred and eighty metres off)
    r.live.forEach(function (u) { if (u.anchor && hyp(u.anchor.x - f.way.x, u.anchor.z - f.way.z) > 15) { var P = f.way.per.get(u), e = P ? P[P.length - 1] : f.way; u.anchor.x = e.x; u.anchor.z = e.z; } });
    if (inn * 3 < n || (g.structures.fires || []).some(function (q) { return Math.abs(cc(q.gx) - r.cx) < 4 && Math.abs(cc(q.gz) - r.cz) < 4; })) { j.haven = null; C.m.outAgain = (C.m.outAgain || 0) + 1; claim(C, r); return true; }
    task(C, r, 'hold', f.way.x, f.way.z, { r: 10, label: label, inPlace: true, house122: 0, hid122: now }); return true;
  }
  /** IT WAITS THERE OUT OF SIGHT AND APART, and nobody goes to a window (`hid122`: a section that holds its ground was given the windows round it, one man after another). */
  function lieUp(C, r, label) {
    var j = J(r), l = j.lie, now = C.g.time, t;
    if (!l || now - l.seen > 5 || hyp(l.x - r.cx, l.z - r.cz) > 12) { var u = middleOf(r); l = j.lie = { t: now, x: r.cx, z: r.cz, done: false, P: u && C.held ? hiddenPatch(C, wc(u.pos.x), wc(u.pos.z), r.live.length) : [] }; }
    l.seen = now;
    if (!l.done && l.P.length > 2 && now - l.t < 14) { t = eachTo(C, r, l.P, l.x, l.z, { mode: 'normal', then: 'watch', form: 'loose', label: label }); if (t && t.there && now > l.t) l.done = true; else return true; }
    l.done = true; C.m.lain = (C.m.lain || 0) + 1; task(C, r, 'hold', r.cx, r.cz, { r: 10, label: label, inPlace: true, house122: 0, hid122: now }); return true;
  }
  /** Who has smoke to throw; and whether any mortar of the side's has a round of it (`now9`: laid and ready, to reach (x, z)). */
  function throwers(r) { return r.live.filter(function (u) { return u.smokeAmmo > 0 && !u.def.vehicle && !u.downed && !u.embarkedIn; }); }
  function tubeOf(C, x, z, now9) { var b = null; C.recs.forEach(function (q) { if (!b && q.arm === 'indirect') b = q.live.filter(function (u) { if (!(u.smokeAmmo > 0) || u.downed || u.def.kind !== 'mortar') return false; var d = hyp(u.pos.x - x, u.pos.z - z); return !now9 || (!u.limbered && !(u.setupT > 0) && d <= (u.def.rng || 0) && d >= (u.def.minRng || 0)); })[0] || null; }); return b; }
  /** Put the question for section `r`: the cheapest way to a door of one of the houses `T` ([house, what it costs him to be given that one]), out of sight of the houses `F`. */
  function askRoad(C, r, T, F, kind) {
    var g = C.g, G = A.grid(), u = null, bd = 1e9, own, dry = !throwers(r).length && !tubeOf(C, 0, 0, false), Q = { r: r.sq, kind: kind, dry: dry, price: dry ? IN.DRY : IN.SEEN, T: [], F: F, k: [], v: [], l: new Map(), p: new Map(), done: new Set(), goal: new Map(), shut: {}, lines: 0, n: 0, best: -1, bs: 1e9, h: null, t: g.time, over: false, way: null };
    r.live.forEach(function (v) { if (v.downed || v.def.vehicle) return; var d = hyp(v.pos.x - r.cx, v.pos.z - r.cz); if (d < bd && footing(g, wc(v.pos.x), wc(v.pos.z))) { bd = d; u = v; } });
    if (!u) return null;
    own = g._houseId119(wc(u.pos.x), wc(u.pos.z)); F.forEach(function (h) { if (h.id !== own) Q.shut[h.id] = 1; });                       // (nobody walks through a house he may be in)
    T.forEach(function (q) { var h = townOf(C, q[0]); if (!h.doors.length) return; Q.T.push(h); h.doors.forEach(function (c) { var w = Q.goal.get(c); if (!w || q[1] < w[1]) Q.goal.set(c, [h, q[1]]); }); });
    if (!Q.T.length) return null;
    var c0 = wc(u.pos.z) * G + wc(u.pos.x); Q.fire = g.groundFires && g.groundFires.length && g._burnGrid118 ? g._burnGrid118() : null; Q.l.set(c0, 0); Q.p.set(c0, -1); push(Q, 0, c0);
    C.m.roads = (C.m.roads || 0) + 1; if (dry) C.m.roadsDry = (C.m.roadsDry || 0) + 1;
    return Q;
  }
  /** A slice of it, `nodes` cells or `lines` lines of sight. True when it is over: `Q.h` the house, `Q.way` the cells of the way, or none. */
  function seekRoad(C, Q, nodes, lines) {
    var g = C.g, S = g.structures, G = A.grid(), stop = Q.lines + lines, n0 = Q.n + nodes, on = S && S.any, T0 = g.terrain, O = g.obstacles;
    var left = function (x, z) { var b = 1e9, px = cc(x), pz = cc(z); for (var i = 0; i < Q.T.length; i++) b = Math.min(b, hyp(Q.T[i].x - px, Q.T[i].z - pz) - Q.T[i].rad * 1.5 - 3); return Math.max(0, b) / (A.TILE || 1.5); };
    while (Q.k.length) {
      if (Q.k[0] >= Q.bs || Q.n >= IN.MOST) break;                        // (nothing cheaper can come)
      if (Q.n >= n0 || Q.lines >= stop) return false;
      var c = pop(Q); if (Q.done.has(c)) continue; Q.done.add(c); Q.n++;
      var x = c % G, z = Math.floor(c / G), l = Q.l.get(c), w = Q.goal.get(c), id0 = on && S.has(x, z) ? g._houseId119(x, z) || 0 : 0;
      if (w && l + w[1] < Q.bs) { Q.bs = l + w[1]; Q.best = c; Q.h = w[0]; }
      for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; var a = x + dx, b = z + dz, k = b * G + a; if (Q.done.has(k) || !footing(g, a, b)) continue;
        var id = on && S.has(a, b) ? g._houseId119(a, b) || 0 : 0; if (id && Q.shut[id]) continue;
        if (on && !S.canCross(x, z, 0, dx, dz)) continue; if (dx && dz && (!footing(g, a, z) || !footing(g, x, b))) continue;
        if (Q.fire && Q.fire[k] === 1) continue;
        var n = l + (dx && dz ? 1.414 : 1) * (id ? IN.ROOM : 1 / Math.max(0.3, T0.speedAt ? T0.speedAt(a, b) : 1) + expose(C, Q, a, b)) + (id !== id0 ? IN.DOOR : 0) + (O && O.occupied && O.occupied[k] >= 3 ? IN.FENCE : 0);
        if (Q.l.has(k) && Q.l.get(k) <= n) continue; Q.l.set(k, n); Q.p.set(k, c); push(Q, n + left(a, b) * IN.LEAD, k);
      }
    }
    Q.over = true; Q.k.length = Q.v.length = 0;
    if (Q.best >= 0) { var L = [], q = Q.best; while (q >= 0) { L.push(q); q = Q.p.get(q); } Q.way = L.reverse(); }
    Q.l = Q.p = Q.done = Q.goal = null;
    return true;
  }
  /** The way as it is walked: legs of LEG at most where nobody looks, each stretch in sight as one leg, and, for a house to be taken, the last of these, at its door, left to the drill (`line`: where
   *  it begins). */
  function layRoad(C, Q) {
    var G = A.grid(), T1 = A.TILE || 1.5, T9 = C.g.terrain, W = Q.way, R = [], s = 0, s0 = 0, w = 0, take = Q.kind === 'take', q = { h: Q.h, kind: Q.kind, dry: Q.dry, t: C.g.time, R: R, legs: [], i: 0, F: Q.F.map(function (h) { return h.id; }), open: 0, last: 0, n: Q.n, lines: Q.lines };
    W.forEach(function (c, i) { var x = c % G, z = Math.floor(c / G); if (i) { var p = W[i - 1]; s += (x !== p % G && z !== Math.floor(p / G) ? 1.414 : 1) * T1; } w += i ? (s - s0) / Math.max(0.3, T9.speedAt ? T9.speedAt(x, z) : 1) : 0; s0 = s; R.push({ x: cc(x), z: cc(z), cx: x, cz: z, s: s, w: w, v: i > 0 && seenFrom(C, Q, Q.F, x, z) }); });
    q.len = s; q.bare = seenFrom(C, Q, Q.F, R[0].cx, R[0].cz); var n = R.length, i, k, cut = [];
    for (i = 1; i + 1 < n; i++) if (!R[i].v && R[i - 1].v && R[i + 1].v) R[i].v = true;                    // (one cell of cover does not end a stretch)
    for (i = 0; i < n; i++) if (R[i].v && (!i || !R[i - 1].v)) { for (k = i; k + 1 < n && R[k + 1].v; k++); cut.push([Math.max(0, i - 1), Math.min(n - 1, k + 1), R[k].s - R[i].s + T1]); i = k; }
    var z9 = take && cut.length && cut[cut.length - 1][1] >= n - 2 ? cut.pop() : null, end = !take ? n - 1 : z9 ? z9[0] : Math.max(0, n - 3), at = 0;
    var shy = function (e, low) { for (var k = 0; k < IN.SHY && e > low && !R[e - 1].v; k++) e--; return e; }; end = z9 ? shy(end, cut.length ? cut[cut.length - 1][1] : 0) : end;
    q.last = z9 ? z9[2] : 0; q.line = R[end].s; q.end = end; cut.forEach(function (c) { q.open += c[2]; });
    var leg = function (a, b, open) { if (b <= a) return; var P = [], lx = 0, lz = 0, run = 0; for (var i = a; i <= b; i++) { var ux = i > a ? R[i].cx - R[i - 1].cx : 0, uz = i > a ? R[i].cz - R[i - 1].cz : 0; if (P.length > 1 && ux === lx && uz === lz && run < 3) { P.pop(); run++; } else run = 0; P.push({ x: R[i].x, z: R[i].z }); lx = ux; lz = uz; } q.legs.push({ a: a, b: b, open: open, way: { pts: P.length > 1 ? P.slice(1) : P, len: Math.max(1, (R[b].s - R[a].s) / T1), house: null, next: true } }); };
    var hidden = function (a, b) { while (a < b) { var e = a + 1; while (e < b && R[e].w - R[a].w < IN.LEG) e++; if (R[b].w - R[e].w < IN.LEG * 0.4) e = b; leg(a, e, false); a = e; } };
    // a man stops four and a half units short of the end of a leg (`walkWay`): the leg across a gap goes PAST units on, and two gaps with less than that between them are one
    for (i = 0; i < cut.length; i++) while (cut[i + 1] && R[cut[i + 1][0]].s - R[cut[i][1]].s < IN.PAST) { cut[i][1] = cut[i + 1][1]; cut.splice(i + 1, 1); }
    cut.forEach(function (c, ci) { if (c[0] >= end) return; c[0] = shy(c[0], at); var b = c[1], nx = cut[ci + 1], lim = nx ? nx[0] - IN.SHY : end; while (b < end && (R[b].s - R[c[1]].s < IN.PAST || (b < lim && R[b].s - R[c[1]].s < IN.TAIL))) b++; b = Math.min(end, b); hidden(at, c[0]); leg(Math.max(at, c[0]), b, true); at = b; }); hidden(at, end);
    return q;
  }
  /** One slice a step at most, between the commanders' own (`Game._docQ`): the search of the section whose turn it is. */
  function sliceRoad(C) {
    var g = C.g, m = C.m; if (!g._docQ) g._docQ = [];
    g._docQ.push(function () { var Q = m.seek; if (!Q || g.mission122 !== m) return; m.roadSlices = (m.roadSlices || 0) + 1; if (!seekRoad(C, Q, IN.NODES, IN.LINES)) { sliceRoad(C); return; } m.seek = null; m.roadLines = (m.roadLines || 0) + Q.lines; m.roadNodes = (m.roadNodes || 0) + Q.n; m.found = Q; });
  }
  /** The guns have done with it: so long under their fire, or five shells, since it was wanted. */
  function shelled(h) { return (h.shelled || 0) >= BACK.SHELL || (h.wantT != null && h.shW === h.wantT && h.shN >= 5); }
  function giveHouse(C, r, h) {
    var j = J(r), now = C.g.time, m = C.m, t = r.sq._task;
    j.hs = h; j.hsT = j.hsP = j.legT = now; j.hsD = 1e9; j.hsA = 0; j.legI = -1; j.hsStr = r.str; j.heldT = 0; j.at = null; j.smk = j.smW = null; j.base = null; h.by = r.sq; h.had = !!h.foe; if (h.wantT == null) { h.wantT = now; h.shelled = 0; }
    r.sq._dr122 = null; if (t && t.kind === 'assault') r.sq._task = null;
    m.houseN = (m.houseN || 0) + 1; if (h.foe) m.houseHad = (m.houseHad || 0) + 1;
  }
  /** A HOUSE KEPT FOR NOBODY. Only a section fit to assault was ever asked for its house again: one shot down below five men on its way kept it to the end of the battle (Arnhem, seed 7: five
   *  houses, seed 109: three), closed to everybody else. The few who are at its door or in it go on; when they hold it, it is taken. */
  function freeHouses(C, foot, H) {
    var m = C.m, now = C.g.time;
    H.forEach(function (h) {
      var s = h.by; if (!s || foot.some(function (r) { return r.sq === s && J(r).hs === h; })) return;
      var d = s._dr122, at = d && d.b && d.b.id === h.id && !d.over && now - d.at < 3 ? d.phase : null;
      if (at === 'rush' || at === 'in' || (at === 'held' && now - d.t <= 9)) return;
      if (s._m122) { s._m122.hs = null; s._m122.at = null; } h.by = null; m.houseFree = (m.houseFree || 0) + 1;
      if (at === 'held') { h.st = 'taken'; h.at = now; m.taken = (m.taken || 0) + 1; note(m, C.g, 'house taken', { n: m.taken, s: +h.s.toFixed(0), held: !!h.had }); return; }
      h.n = (h.n || 0) + 1; h.st = 'failed'; h.at = now + 60;
    });
  }
  function refuse(C, r, h) { var j = J(r); (j.no = j.no || {})[h.id] = C.g.time; }
  function letGo(C, r, h, why) { var j = J(r); if (h) { if (h.by === r.sq) h.by = null; refuse(C, r, h); } j.hs = null; j.at = null; j.road = null; note(C.m, C.g, why, { s: h ? +h.s.toFixed(0) : null, left: r.live.length }); }
  /** Does house `s` bear on house `w`: a line from one of its openings to the wall of the other? Asked once for a pair; null: not asked yet, and enough asked for now. */
  function bearsOn(C, s, w) {
    var g = C.g, v; townOf(C, s); v = s.on[w.id]; if (v != null) return v; if (C.pairs >= IN.PAIRS) return null; C.pairs = (C.pairs || 0) + 1;
    return (s.on[w.id] = s.eyes.some(function (p) { var d = hyp(w.x - p.x, w.z - p.z) || 1, k = Math.min(d * 0.5, w.rad + 0.8), x = w.x + (p.x - w.x) / d * k, z = w.z + (p.z - w.z) / d * k; return faces(p, x, z) && g.sightClear(p.x, p.y, p.z, x, g.terrain.heightAt(x, z) + 0.5, z); }));
  }
  /** The houses that want fire: those that look at a gap first (`eyeT`), then those somebody goes for. */
  function wantFire(C, H) { var now = C.g.time; return H.filter(function (h) { return h.st !== 'taken' && (h.foe || h.sus) && (h.by || (h.eyeT != null && now - h.eyeT < 60)); }); }
  /** Where section `r` could fire them in from: houses nobody holds or is given, with an opening that bears on one of `W`, the eight nearest. */
  function basesFor(C, r, all, W, foot) {
    var L = [], used = {}, now = C.g.time; foot.forEach(function (x) { var b = J(x).base; if (x !== r && b) used[b.h.id] = 1; });
    all.forEach(function (s) { if (!s.foe && !(s.sus && s.st !== 'taken') && !s.by && s.st !== 'failed' && !used[s.id]) { var d = hyp(s.x - r.cx, s.z - r.cz); if (d < 110) L.push([s, 0, d]); } });
    L.sort(function (a, b) { return a[2] - b[2] || a[0].id - b[0].id; });
    return L.filter(function (q) { var s = q[0], k = null; W.forEach(function (w) { if (w === s || k === 0 || hyp(w.x - s.x, w.z - s.z) - s.rad - w.rad > IN.BASE || !bearsOn(C, s, w)) return; k = w.eyeT != null && now - w.eyeT < 60 ? 0 : 8; }); q[1] = k; return k !== null; }).slice(0, 8);
  }
  /** Whose house is which: one question at a time (`askRoad`), the section nearest to an open house first; the house at the end of its way is its. Then the ways of those who fire them in. How many
   *  places for an assault of `room` are used. */
  function giveByWay(C, foot, all, H, vp, room, b122, s122) {
    var g = C.g, m = C.m, now = g.time, used = 0, hand = function (r) { return C.T === g.playerTeam && r.sq._byHand122; }, F = H.filter(function (h) { return (h.foe || h.sus) && h.st !== 'taken'; });
    freeHouses(C, foot, H); C.pairs = 0;
    foot.forEach(function (r) {
      var j = J(r), h = j.hs, q = h ? j.road : j.base; if (r.taken || !q || (h && (q.h !== h || j.at === 'drill')) || hand(r)) return;
      var L = q.legs[q.i], late; if (j.at === 'line' || q.i !== j.legI) { j.legI = q.i; j.legT = now; }
      late = L && now - j.legT > IN.GAIN + L.way.len * 1.5 * IN.PACE;
      if (late && h) { letGo(C, r, h, 'no ground gained'); used--; m.wayBack = (m.wayBack || 0) + 1; return; }
      if (late) { refuse(C, r, q.h); j.base = null; return; }
      // he has shown himself in a house the way was not laid for, and it looks onto what is left of it
      if (L) F.forEach(function (f) {
        if (q.F.indexOf(f.id) >= 0 || f === h) return; q.F.push(f.id); var n = 0; for (var i = L.b; i < q.R.length; i++) if (!q.R[i].v && seenFrom(C, m, [f], q.R[i].cx, q.R[i].cz)) n++;
        if (n >= IN.NEW) { q.anew = true; m.wayNew = (m.wayNew || 0) + 1; }
      });
    });
    var Q = m.found, r0 = null; m.found = null;
    if (Q) foot.forEach(function (r) { if (r.sq === Q.r) r0 = r; });
    if (r0) {
      var j0 = J(r0), h0 = j0.hs, f0 = Q.h, q0 = f0 && Q.way ? layRoad(C, Q) : null; j0.askT = now;
      if (q0 && (q0.open > IN.OPEN || q0.last > IN.LAST || (q0.len > IN.MIN && q0.len > IN.RATIO * Math.max(6, hyp(f0.x - r0.cx, f0.z - r0.cz) - f0.rad)))) { refuse(C, r0, f0); q0 = null; m.wayFar = (m.wayFar || 0) + 1; }
      // (none found, or none within the budget: the nearest of those it asked for is not asked for again for a while)
      if (!f0) { var n0 = null, d0 = 1e9; Q.T.forEach(function (h) { var d = hyp(h.x - r0.cx, h.z - r0.cz); if (h !== h0 && d < d0) { d0 = d; n0 = h; } }); if (n0) refuse(C, r0, n0); m.wayNone = (m.wayNone || 0) + 1; }
      if (Q.kind === 'base') { if (q0 && !h0 && !f0.foe && !f0.by) { j0.base = q0; q0.useT = now; j0.legI = -1; m.bases = (m.bases || 0) + 1; } else if (!h0 && j0.base) j0.base.anew = false; }
      else if (h0 && j0.road) { j0.road.anew = false; if (q0 && f0 === h0) { j0.road = q0; j0.legI = -1; } else if (q0 && !f0.by && !f0.st) { h0.by = null; giveHouse(C, r0, f0); j0.road = q0; m.waySwap = (m.waySwap || 0) + 1; } }
      else if (q0 && s122 && q0.bare && !q0.legs.length && (f0.foe || f0.sus) && !shelled(f0)) { if (f0.wantT == null) { f0.wantT = now; f0.shelled = 0; } m.wayWait = (m.wayWait || 0) + 1; }      // (in sight as it stands, and the house not shelled: not yet)
      else if (q0 && !h0 && !f0.by && !f0.st && room - used > 0 && !r0.taken) { giveHouse(C, r0, f0); j0.road = q0; used++; }
    }
    if (m.seek) return used;
    var best = null, bk = 1e9, kind = null, open = H.filter(function (h) { return !h.by && !h.st && (h.foe || h.sus || hyp(h.x - vp.x, h.z - vp.z) < 34); }), W = wantFire(C, H), T = null;
    var goals = function (r) { var j = J(r), no = j.no || {}, by9 = hyp(r.cx - vp.x, r.cz - vp.z) < 62; return open.filter(function (h) { return (h.foe || h.sus || by9) && !(now - no[h.id] < IN.NOT); }); };      // (one with nobody known in it only from near the objective, as before)
    var early = function (j, key) { return j.askT != null && now - j.askT < (j.askK === key ? IN.AGAIN : IN.NEXT); };
    foot.forEach(function (r) {
      var j = J(r), k = 1e9, L; if (hand(r) || r.sq.state === 'pinned') return;
      if (j.hs || j.base) { var q = j.hs ? j.road : j.base; if (q && q.anew && q.legs[q.i] && j.at !== 'drill' && !early(j, null)) { best = r; bk = -1; kind = j.hs ? 'take' : 'base'; } return; }
      if (r.taken || room - used <= 0 || (b122 && spent(C, r))) return; L = goals(r); if (!L.length || early(j, 't' + L.map(function (h) { return h.id; }).join())) return;
      L.forEach(function (h) { k = Math.min(k, hyp(h.x - r.cx, h.z - r.cz)); }); if (k < bk || (k === bk && best && r.sq.id < best.sq.id)) { bk = k; best = r; kind = 'take'; }
    });
    if (!best && W.length) foot.forEach(function (r) {
      var j = J(r); if (best || hand(r) || r.taken || j.hs || j.base || r.sq.state === 'pinned' || (b122 && spent(C, r)) || (j.baseT != null && now - j.baseT < IN.AGAIN)) return;
      j.baseT = now; T = basesFor(C, r, all, W, foot); if (!T.length) { if (C.pairs >= IN.PAIRS) j.baseT = now - IN.AGAIN + 2; return; }
      // (it stands in such a house already)
      var id = 0, n = 0, by = {}; r.live.forEach(function (u) { var i = g._houseId119(wc(u.pos.x), wc(u.pos.z)); if (i) { by[i] = (by[i] || 0) + 1; if (by[i] > n) { n = by[i]; id = i; } } });
      var hm = n * 2 >= r.live.length ? T.filter(function (q) { return q[0].id === id; })[0] : null; if (hm) { j.base = { h: hm[0], kind: 'base', R: [], legs: [], i: 0, F: [], open: 0, last: 0, t: now, useT: now }; m.bases = (m.bases || 0) + 1; return; }
      best = r; kind = 'base';
    });
    if (best) {
      var jb = J(best); if (kind === 'take') { var L9 = goals(best); jb.askK = 't' + L9.map(function (h) { return h.id; }).join(); T = L9.map(function (h) { return [h, h.foe ? 0 : h.sus ? 4 : 25]; }); if (jb.hs) T.push([jb.hs, 0]); } else if (jb.base) T = [[jb.base.h, 0]];
      jb.askT = now; m.seek = T && T.length ? askRoad(C, best, T, F.filter(function (h) { return hyp(h.x - best.cx, h.z - best.cz) < 170; }), kind) : null; if (m.seek) sliceRoad(C);
    }
    return used;
  }
  /** The houses that look at the stretch from `a` to `b` of the way: whoever has no house of its own fires at these first (`bySide`, `basesFor`). */
  function markEyes(C, q, a, b) {
    (C.hs || []).forEach(function (h) { if (q.F.indexOf(h.id) < 0 || h.st === 'taken' || (h.eyeT != null && C.g.time - h.eyeT < 2)) return; for (var i = a; i <= b; i++) if (q.R[i].v && inSight(C, C.m, h, q.R[i].cx, q.R[i].cz)) { h.eyeT = C.g.time; return; } });
  }
  /** SMOKE ON THE GAP, what the section carries first: where a cloud hides most of the stretch from the openings that look at it, one after the other till it is hidden (PUFFS at most), each from
   *  another man and no farther than he can put it; with none left, one bomb of a mortar's. In how many seconds it stands: 0 nobody looks there any more, -1 there is no smoke for it, null: a mortar
   *  of the company's has some and cannot fire it yet. */
  function gapSmoke(C, r, q, L) {
    var g = C.g, m = C.m, men = throwers(r), P = [], n = 0, i, T0 = g.terrain;
    if (!g.smoke) return -1;
    for (i = L.a; i <= L.b; i++) if (q.R[i].v) { var p = q.R[i], E = []; (C.hs || []).forEach(function (h) { if (q.F.indexOf(h.id) >= 0 && h.st !== 'taken' && inSight(C, m, h, p.cx, p.cz)) h.eyes.forEach(function (w) { if (faces(w, p.x, p.z)) E.push(w); }); }); P.push({ x: p.x, z: p.z, E: E }); }
    if (!P.some(function (p) { return p.E.length; })) return 0;
    // (a line is cut that passes within `R` of the middle of the cloud)
    var hides = function (o, w, p, R) { var dx = p.x - w.x, dz = p.z - w.z, k = Math.max(0, Math.min(1, ((o.x - w.x) * dx + (o.z - w.z) * dz) / (dx * dx + dz * dz || 1))); return hyp(w.x + dx * k - o.x, w.z + dz * k - o.z) < R; };
    var place = function (R, reach) {
      var best = null, bs = 0; P.forEach(function (p) { for (var a = -8; a <= 8; a += 4) for (var b = -8; b <= 8; b += 4) { var o = { x: p.x + a, z: p.z + b }, s = 0; o.u = reach(o); if (!o.u) continue; P.forEach(function (e) { if (!e.E.length) return; var c = 0; e.E.forEach(function (w) { if (hides(o, w, e, R)) c++; }); s += c === e.E.length ? 2 : c / e.E.length; }); if (s > bs + 1e-6) { bs = s; best = o; } } });
      if (best) { best.u.smokeAmmo -= 1; g.projectiles.fireSmoke(best.u, best.x, best.z); P.forEach(function (e) { e.E = e.E.filter(function (w) { return !hides(best, w, e, R); }); }); }
      return best;
    };
    while (n < IN.PUFFS && men.length && P.some(function (p) { return p.E.length; })) {
      var o = place(IN.PUFF, function (o) { for (var i = 0; i < men.length; i++) if (hyp(men[i].pos.x - o.x, men[i].pos.z - o.z) <= (men[i]._smokeReach ? men[i]._smokeReach() : 7.5)) return men[i]; return null; });
      if (!o) break; men.splice(men.indexOf(o.u), 1); n++;
    }
    var s = IN.SMOKE;
    if (!n) {
      var mid = P[P.length >> 1], tb = tubeOf(C, mid.x, mid.z, true), b9 = tb ? place(IN.BOMB, function (o) { var d = hyp(tb.pos.x - o.x, tb.pos.z - o.z); return d <= (tb.def.rng || 0) && d >= (tb.def.minRng || 0) ? tb : null; }) : null;
      if (!b9) return tubeOf(C, 0, 0, false) ? null : -1;
      n = 1; s += Math.sqrt(2 * hyp(tb.pos.x - b9.x, tb.pos.z - b9.z) / 2.45); m.smokeTube = (m.smokeTube || 0) + 1;
    }
    m.smokes = (m.smokes || 0) + n; m.gaps = (m.gaps || 0) + 1; r.sq._m122Sm = g.time;
    return s;
  }
  /** NOT IN A BUNCH (FM 22-5 has five yards from man to man, and more where shells fall: a bomb puts down six of ten in the open as far as fifteen metres from it, so it is nine metres here). Everybody ran for the same end of a leg and closed up there, nine men within eighteen metres: seven bombs of the garrison's mortars put down
   *  seventeen of them on their way (Arnhem, seeds 7 and 109). So the file stays a file: who is ahead stays ahead, FILE from man to man along the way, and at the end of a leg each lies where his place in it is,
   *  as far back as the ground is out of sight; behind a gap they come TAIL on, so that the last is over it too, and before and behind one they are
   *  close, five metres: strung out over seventy they were still crossing when the smoke had gone (thirty-eight fell in the gaps of three battles, two a battle before). */
  function strung(q, L, men) {
    var R = q.R, M = new Map(), lo = L.b, n = men.length, gap; while (lo > 0 && !R[lo - 1].v && !R[lo].v) lo--;
    gap = Math.min(L.open || (q.legs && q.legs[q.legs.indexOf(L) + 1] || {}).open ? IN.CLOSE : IN.FILE, Math.max(0, R[L.b].s - R[lo].s - 2) / Math.max(1, n - 1));
    men.map(function (u) { var k = 0, bd = 1e9; for (var i = Math.max(0, L.a - 24); i <= L.b; i++) { var d = hyp(R[i].x - u.pos.x, R[i].z - u.pos.z); if (d < bd) { bd = d; k = i; } } return { u: u, k: k, s: R[k].s - bd * 0.01 }; }).sort(function (a, b) { return b.s - a.s; }).forEach(function (e, rank) {
      var to = L.b, P = [], i; while (to > lo && R[to].s > R[L.b].s - rank * gap + 0.01) to--; if (to < e.k) to = Math.min(e.k, L.b);      // (nobody goes back)
      for (i = e.k + 1; i < to; i += 3) P.push({ x: R[i].x, z: R[i].z }); P.push({ x: R[to].x, z: R[to].z }); M.set(e.u, P);
    });
    return M;
  }
  /** On its way, leg by leg; false when there is none left. Three of four up, or UP seconds after the first of them, before the next one; at the edge of a stretch in sight smoke first, and across it
   *  at a run; with no smoke and none to be had, across it all the same, and it says so. */
  function walkRoad(C, r, q) {
    var m = C.m, now = C.g.time, t = r.sq._task, L = q.legs[q.i], N = r.live.length, n = 0, tired = 0, e, s, up, stand = function (l) { task(C, r, 'hold', r.cx, r.cz, { r: 8, label: l, inPlace: true, house122: 0, hid122: now }); return true; };
    if (L && L.at != null) {
      e = L.way.pts[L.way.pts.length - 1]; var own9 = L.own ? null : L.way.per; r.live.forEach(function (u) { var p = own9 && own9.get(u); p = p ? p[p.length - 1] : e; if (hyp(u.pos.x - p.x, u.pos.z - p.z) < (own9 ? 2 : 4.6)) n++; if ((u.fatigue || 0) > IN.FRESH) tired++; });
      up = L.all != null || (t && t.there && t.way === L.way) || n * 4 >= N * 3; if (L.up == null && (up || n * 3 >= N)) L.up = now; if (up && L.all == null) L.all = now;
      if (up ? tired * 3 <= N || now - L.all >= IN.REST : L.up != null && now - L.up >= IN.UP) { if (!up) m.upLate = (m.upLate || 0) + 1; m.legs = (m.legs || 0) + 1; m.legT = (m.legT || 0) + now - L.at; q.i++; L = q.legs[q.i]; }
      else if (L.px == null || hyp(r.cx - L.px, r.cz - L.pz) > 3) { L.px = r.cx; L.pz = r.cz; L.pT = now; }
      else if (!L.own && L.up == null && now - L.pT > IN.STUCK) { L.own = true; m.ownLeg = (m.ownLeg || 0) + 1; r.live.forEach(function (u) { u.path = []; u._m122Go = 0; u._m122At = null; }); }
    }
    if (!L) return false;
    e = L.way.pts[L.way.pts.length - 1];
    if (L.open) {
      markEyes(C, q, L.a, L.b);
      if (C.on === false && L.go == null) { J(r).legT = now; m.paused = (m.paused || 0) + 1; return lieUp(C, r, 'under cover until the next attack'); }
      if (L.go == null) {
        if (L.t0 == null) L.t0 = now; s = gapSmoke(C, r, q, L);
        if (s === null && now - L.t0 < IN.WAIT) { m.smokeWait = (m.smokeWait || 0) + 1; return stand('Waiting for the mortars’ smoke'); }
        L.go = now + Math.max(0, s || 0); L.bare = s === null || s < 0; if (L.bare) { m.noSmoke = (m.noSmoke || 0) + 1; note(m, C.g, 'no smoke left', { left: N, m: Math.round((q.R[L.b].s - q.R[L.a].s) * 4) }); }
      }
      if (now < L.go) return stand('At the edge: smoke first');
    }
    if (L.at == null) { L.at = now; L.way.per = strung(q, L, r.live); }
    go(C, r, e.x, e.z, { way: L.own ? null : L.way, then: 'go', form: 'loose', mode: 'fast', label: L.open ? (L.bare ? 'No smoke left: across the shortest gap' : 'Across the gap') : q.kind === 'base' ? 'By the backs, to fire them in' : 'By the way in' });
    return true;
  }
  /** Section `r` and its house: the way there, the start line until the guns have done, then HOUSE's drill, and nobody marches on with his eyes shut (`going`). */
  function wayIn(C, r, h, s122) {
    var j = J(r), q = j.road, now = C.g.time;
    if (j.at !== 'drill' && walkRoad(C, r, q)) { j.at = 'way'; return; }
    markEyes(C, q, Math.max(0, q.end), q.R.length - 1);
    if (j.at !== 'drill' && C.on === false) { j.at = 'line'; j.legT = j.lineT = now; j.smk = j.smW = null; C.m.paused = (C.m.paused || 0) + 1; lieUp(C, r, 'at the start line until the next attack'); return; }
    if (j.at !== 'drill' && s122) {
      if (j.at !== 'line') { j.at = 'line'; j.lineT = now; C.m.starts = (C.m.starts || 0) + 1; }
      if ((h.foe || h.sus) && !shelled(h) && (now - (h.wantT == null ? now : h.wantT) < BACK.WAIT * (h.tk ? 2 : 1) || now - j.lineT < IN.LINE)) { lieUp(C, r, 'At the start line: the guns first'); return; }
      var wait = function (l) { task(C, r, 'hold', r.cx, r.cz, { r: 8, label: l, inPlace: true, house122: 0, hid122: now }); };
      if (j.smk == null && C.storm >= BACK.STORM) { C.m.queued = (C.m.queued || 0) + 1; lieUp(C, r, 'At the start line: two houses at a time'); return; }
      if (j.smk == null) {
        if (j.smW == null) { j.smW = now; C.storm = (C.storm || 0) + 1; } var s9 = gapSmoke(C, r, q, { a: q.end, b: q.R.length - 1 });
        if (s9 === null && now - j.smW < IN.WAIT) { C.m.smokeWait = (C.m.smokeWait || 0) + 1; wait('Waiting for the mortars’ smoke'); return; }
        j.smk = now + Math.max(0, s9 || 0); if (s9 === null || s9 < 0) C.m.noSmoke = (C.m.noSmoke || 0) + 1; else if (s9 > 0) C.m.lastSmoke = (C.m.lastSmoke || 0) + 1;
      }
      if (now < j.smk) { wait('At the start line: smoke first'); return; }
    }
    if (j.at !== 'drill') { j.at = 'drill'; if (!s122) C.storm = (C.storm || 0) + 1; j.hsT = now; r.live.forEach(function (u) { if (!u.def.vehicle) { u._m122Go = 0; u._m122At = null; } }); }
    task(C, r, 'assault', h.x, h.z, { r: Math.max(6, h.rad) });
  }
  /** Who has no house: to a house that bears on the ones which look at the gaps, by the backs like the others, and to its windows; in sight and no such house, under cover; out of sight it fires from
   *  where it is, if it can, or waits its turn there. That is work, and counted as such (`m.fireWay`). */
  function bySide(C, r, H, targets, all, vp, b122) {
    var j = J(r), q = j.base, now = C.g.time, m = C.m, b = null, bk = 1e9;
    if (C.T === C.g.playerTeam && r.sq._byHand122) return false;
    if (q && (q.h.foe || q.h.by || q.h.st === 'failed')) q = j.base = null;
    if (q && walkRoad(C, r, q)) return true;
    if (q && b122) {
      if (wantFire(C, H).some(function (w) { return bearsOn(C, q.h, w); })) q.useT = now; else if (now - q.useT > IN.AGAIN) { j.base = null; j.baseT = null; }
      var k9 = j.back || (j.back = { t: -999, q: null }); if (k9.q !== q.h) { k9.q = q.h; k9.in = false; k9.to = null; } k9.qT = now; k9.base = q.h.id;
      if (keepBack(C, r, all, vp, 'firing them in')) { m.fireWay = (m.fireWay || 0) + 1; return true; }
    }
    if (b122 && !outOfSight(C, r) && !(j.back && j.back.q === null && now - (j.back.qT || 0) < 20) && keepBack(C, r, all, vp, 'under cover')) return true;
    H.forEach(function (h) {
      var eye = h.eyeT != null && now - h.eyeT < 12; if (h.st === 'taken' || !(h.foe || (h.sus && (eye || h.wantT != null)))) return; var d = hyp(h.x - r.cx, h.z - r.cz), k = d - (eye ? 45 : targets.indexOf(h) >= 0 ? 30 : h.wantT != null ? 15 : 0);
      if (d <= IN.FAR && k < bk && bears(C, r.cx, r.cz, h.x, h.z, h.rad)) { bk = k; b = h; }
    });
    if (b) { task(C, r, 'fire', b.x, b.z, { firm: true }); m.fireWay = (m.fireWay || 0) + 1; return true; }
    m.turn = (m.turn || 0) + 1; return lieUp(C, r, 'waiting its turn, out of sight');
  }
  /** INTO THE TOWN (FM 31-50; MTP 55): along the streets toward the objective until he shows himself, then house by house. A
   *  house is assaulted when somebody has been seen in it (or the briefing puts him there), and at the objective itself when
   *  nobody has; what shows nothing on the way is passed. One section takes it, by BUILDINGS' house drill
   *  (`Buildings122.assaultHouse`, entered through the `assault` task), a second fires it in; the tanks behind them; the next
   *  house from the one just taken. True when there is a town at the objective. */
  function doClear(C) {
    var g = C.g, m = C.m, all = houses(C), now = g.time, vp = C.cmd.vpTarget, W = half() * 0.95;
    if (!vp || all.length < 3) return quit(C);
    var toVp = function (x, z) { return hyp(x - vp.x, z - vp.z); }, near42 = 0;
    all.forEach(function (h) { if (toVp(h.x, h.z) < 42) near42++; });
    if (near42 < (m.type === 'urban' ? 2 : 4)) return quit(C);
    var up = function (r) { return !r.taken && !r.sq._m122g && r.sq.state !== 'broken' && !givesGround(C, r) && !r.live.some(function (u) { return u._echelon && !C.cmd._echGo; }); };
    // `worn122`: what is left of two sections goes together; and a section that is at a house stays in the count until that is over
    var w122 = g.worn122 === true; if (w122) joinWorn(C, up);
    var foot = C.recs.filter(function (r) { return up(r) && (assaulter(r) || (w122 && J(r).hs && rifleSection(r))); });
    if (!foot.length) return quit(C);
    var last = m.type === 'laststand' && C.T === m.at, b122 = last && g.breakOff122 === true, s122 = last && g.shellFirst122 === true, w2 = last && g.wayIn122 === true, dtB = b122 || s122 ? clamp(now - (m.clrT == null ? now : m.clrT), 0, 5) : 0; if (b122 || s122) { m.clrT = now; m.hsB = true; C.recs.forEach(function (r) { var j = J(r); if (j.n0 == null || r.live.length > j.n0) j.n0 = r.live.length; }); }
    var H = all.filter(function (h) { return h.by || toVp(h.x, h.z) < 60 || foot.some(function (r) { return Math.abs(r.cx - h.x) < 95 && Math.abs(r.cz - h.z) < 95; }); });
    H.forEach(function (h) { h.foe = 0; C.K90.forEach(function (e) { if (!e.veh && Math.abs(e.x - h.x) < h.rad + 3 && Math.abs(e.z - h.z) < h.rad + 3) h.foe += e.w; }); if (h.foe) h.fT = now; if (h.st === 'failed' && (now > h.at || (b122 && h.wantT && h.shelled >= BACK.SHELL && now - h.wantT > BACK.REST))) h.st = null; if (h.st === 'taken' && h.foe > 1) h.st = null; if (s122) { if (h.st === 'taken') h.wantT = null; else if (h.wantT == null && (h.foe || h.sus) && foot.some(function (r) { return hyp(r.cx - h.x, r.cz - h.z) < BACK.NEAR; })) { h.wantT = now; h.shelled = 0; } } });
    // (round 122, `cityTanks122`) THE TANKS KEEP THEIR OWN BOOKS: so many seconds of a gun laid on it, or five shells since it was wanted
    if ((b122 || s122) && g.cityTanks122 === true && window.Tanks122 && window.Tanks122.at) H.forEach(function (h) {
      if (h.wantT == null || h.st === 'taken') { h.tk = 0; return; }
      var q = window.Tanks122.at(g, C.T, h.id, h.wantT); if (q.on) h.shelled = (h.shelled || 0) + dtB; if (q.shells >= 5) h.shelled = Math.max(h.shelled || 0, BACK.SHELL); h.tk = q.on + q.coming;
    });
    // (`worn122`) A HOUSE KEPT FOR NOBODY: only a section fit to assault ever gave its house back, so one that was shot down before the door, broke or died kept it
    // from everybody else to the end of the battle
    // (`houseFree122`, main, 26 Dec: this one line without the rest of `worn122`, which lost its hearings) the player's Cologne: two squads of three and four men kept two houses for 25 minutes
    if (w122 || g.houseFree122 === true) H.forEach(function (h) { if (!h.by || foot.some(function (r) { return r.sq === h.by && J(r).hs === h; })) return; if (h.by._m122) h.by._m122.hs = null; h.by = null; h.n = (h.n || 0) + 1; h.st = 'failed'; h.at = now + 60; m.houseFree = (m.houseFree || 0) + 1; });
    // each section's own house: gone on with, finished, or given up
    foot.forEach(function (r) {
      var j = J(r), h = j.hs;
      if (!h) return;
      var d = r.sq._dr122, mine = d && d.b && d.b.id === h.id, inn = 0;
      r.live.forEach(function (u) { if (u._strSpot != null && hyp(u.pos.x - h.x, u.pos.z - h.z) < h.rad + 2) inn++; });
      // (`worn122`) A HOUSE BELONGS TO THE SECTION THAT IS GETTING THERE (main, 25 Dec): after a minute in which nobody of it was within forty metres of the walls
      // and it came no nearer, somebody else may have it. Nearer counts, for a section walks eighty metres in a minute and houses are given out over 240 (one with
      // nobody seen in it was given up after ninety seconds, half-way there, and for good at the second time). The time at the house counts from the assault
      var dh = hyp(r.cx - h.x, r.cz - h.z) - h.rad;
      if (w122) { if (!j.hsA && r.sq._task && r.sq._task.kind === 'assault') j.hsA = now; if (dh < j.hsD - 2) { j.hsD = dh; j.hsP = now; } else if (r.live.some(function (u) { return hyp(u.pos.x - h.x, u.pos.z - h.z) < h.rad + 10; })) j.hsP = now; }
      var late = !w122 ? now - j.hsT > 300 || (!h.had && !h.foe && now - j.hsT > 90) : now - j.hsP > 60 || now - j.hsT > 600 || (j.hsA && now - j.hsA > (h.had || h.foe ? 300 : 90));
      if (w2 && (j.at === 'way' || j.at === 'line')) late = false; else if (w2 && s122 && j.at === 'drill' && j.hsT != null && !inn && now - j.hsT > IN.STORM) late = true;      // (round 122, `wayIn122`) its own clock: ground gained; and three minutes for the storm
      if (mine && d.phase === 'held') { if (!j.heldT) j.heldT = now; } else if (!mine && inn >= 2 && !h.foe) { if (!j.heldT) j.heldT = now; } else j.heldT = 0;
      // (a house that showed nothing is looked through and left: the drill's own hold of it is long enough)
      if (b122 && inn < 2 && (h.foe || h.had) && r.str <= j.hsStr * BACK.LOST) { breakOff(C, r, h); return; }      // (round 122) a third gone and nobody in: back, and shell it first
      if (j.heldT && now - j.heldT > (mine ? (h.had ? 9 : 3) : 12)) { h.st = 'taken'; h.at = now; m.taken = (m.taken || 0) + 1; if (h.had) m.fought = (m.fought || 0) + 1; j.last = h; j.hs = null; h.by = null; note(m, g, 'house taken', { n: m.taken, s: +h.s.toFixed(0), held: !!h.had }); }
      else if ((mine && d.over && now - j.hsT > 20) || late || r.str < j.hsStr * 0.55 || (w122 && !inn && h.foe && !assaulter(r))) { if (!w122 || j.hsA) h.n = (h.n || 0) + 1; h.st = 'failed'; h.at = (h.n >= 2 && !h.foe) || h.n >= 4 ? 1e9 : now + 100; h.by = null; j.hs = null; if (b122 || s122) { h.wantT = h.foe || h.sus ? now : null; h.shelled = 0; if (!inn) recall(r); } m.houseFail = (m.houseFail || 0) + 1; if (h.at === 1e9) m.houseDrop = (m.houseDrop || 0) + 1; }      // twice with nobody seen in it: there is no way in, or nothing to go in for
    });
    // THE NEXT HOUSES, the nearest to each free section: one he has been seen in, then one he is said to be in, and at the
    // objective whatever stands on it. On the way there, not behind it, whichever side of the ring the section is on
    if (w2) { C.hs = H; C.held = H.filter(function (h) { return (h.foe || h.sus) && h.st !== 'taken'; }); C.hid = function (r) { return outOfSight(C, r); }; C.storm = foot.filter(function (r) { var j = J(r); return j.hs && (j.at === 'drill' || j.smW != null); }).length; }      // (round 122, `wayIn122`) whose windows count
    if (b122) foot.forEach(function (r) { if (!r.taken && !J(r).hs && spent(C, r) && !keepBack(C, r, all, vp)) holdHere(C, r, 'under cover'); });
    var free = foot.filter(function (r) { return !J(r).hs && r.sq.state !== 'pinned' && !(b122 && (r.taken || spent(C, r))) && (!w122 || (!r.taken && assaulter(r))); }), going = foot.filter(function (r) { return J(r).hs; }).length, room = Math.max(1, Math.min(s122 && g.wayIn122 !== true ? BACK.STORM : 4, Math.ceil(foot.length / 2))) - going;
    var on = C.on = !b122 || waves(C, foot); if (!on) { room = 0; free = foot.filter(function (r) { return !J(r).hs && r.sq.state !== 'pinned' && !r.taken && !spent(C, r); }); }      // (round 122, `breakOff122`) between two waves
    if (w2 && on) { room += Math.min(IN.MORE, Math.floor(foot.length / 4)); room -= giveByWay(C, foot, all, H, vp, room, b122, s122); free = foot.filter(function (r) { return !J(r).hs && r.sq.state !== 'pinned' && !(b122 && (r.taken || spent(C, r))); }); room = 0; }      // (round 122) by the ways, never by the straight line
    // (`sweep122`, main, 26 Dec) NOBODY FIGHTS: EVERY SECTION BUT ONE HAS A HOUSE. Half of them at a time is the drill for houses that are held, a second
    // section firing each one in. At Cologne ninety-six men looked through empty houses two by two for ten minutes with fifteen of his left in the whole town
    var sweep = g.sweep122 === true && !last;
    if (sweep && !foot.some(function (r) { var q = J(r).hs; return g._directContact(r) || (q && (q.foe || q.had)); })) room = Math.max(room, Math.min(6, foot.length - (foot.length > 3 ? 1 : 0)) - going);
    while (room > 0 && free.length) {
      var best = null;
      free.forEach(function (r) {
        var from = J(r).last || { x: r.cx, z: r.cz }, dr = toVp(r.cx, r.cz);
        H.forEach(function (h) {
          if (h.st || h.by || (s122 && !ready(h, now))) return;
          var dv = toVp(h.x, h.z), d = hyp(h.x - r.cx, h.z - r.cz), obj = dv < 34;
          if (!(h.foe || (h.sus && d < 60) || (obj && dr < 62)) || dv > Math.max(dr + 22, 36) || d > (h.foe ? 88 : 60)) return;
          var k = d + hyp(h.x - from.x, h.z - from.z) * 0.3 - (h.foe ? 40 + Math.min(6, h.foe) * 2 : h.sus ? 15 : 0);
          if (!best || k < best.k) best = { k: k, r: r, h: h };
        });
      });
      if (!best) break;
      var jb = J(best.r), bh = best.h; jb.hs = bh; jb.hsT = jb.hsP = now; jb.hsD = 1e9; jb.hsA = 0; jb.hsStr = best.r.str; jb.heldT = 0; bh.by = best.r.sq; bh.had = !!bh.foe; best.r.sq._dr122 = null; if (best.r.sq._task && best.r.sq._task.kind === 'assault') best.r.sq._task = null;   // a new house is a new task (`assaultHouse` reads its house once)
      m.houseN = (m.houseN || 0) + 1; if (bh.foe) m.houseHad = (m.houseHad || 0) + 1; free.splice(free.indexOf(best.r), 1); room--;
    }
    // the assaults
    var targets = [];
    foot.forEach(function (r) {
      var j = J(r), h = j.hs;
      if (!h) return;
      targets.push(h); if (h.foe) h.had = true;
      if (w2 && J(r).road && J(r).road.h === h) { wayIn(C, r, h, s122); return; }      // (round 122)
      var d = hyp(r.cx - h.x, r.cz - h.z) - h.rad;
      if (s122 && h.foe && d < 34) smoke(C, r, h.x, h.z);      // (round 122)
      if (d < 22 || (C.g._directContact(r) && d < 45)) { task(C, r, 'assault', h.x, h.z, { r: Math.max(6, h.rad) }); return; }
      if (keepGap(C, r, h.x, h.z)) return;      // (round 122, main)
      go(C, r, h.x + (r.cx - h.x) / (d + h.rad) * (h.rad + 14), h.z + (r.cz - h.z) / (d + h.rad) * (h.rad + 14), { mode: h.foe ? 'fast' : 'normal', then: 'defend', via: true, form: 'loose', label: 'For the next house' });
    });
    var behind = function (x, z, back) { var q = toVp(x, z) || 1; return { x: clamp(x + (x - vp.x) / q * back, -W, W), z: clamp(z + (z - vp.z) / q * back, -W, W) }; };
    // …each with somebody firing it in: the nearest free section, and the machine guns
    var wanted = s122 ? H.filter(function (h) { return h.wantT != null && !h.by && !h.st && !ready(h, now); }).sort(function (p, q) { return toVp(p.x, p.z) - toVp(q.x, q.z); }).slice(0, 3) : [];
    var sup = free.concat(C.recs.filter(function (r) { return up(r) && (r.arm === 'support' || r.arm === 'at' || (w122 && worn(r) && !J(r).hs)) && !gunRec(r); }));
    targets.concat(wanted).forEach(function (h) {
      if (!h.foe && !(s122 && h.sus)) return;
      var only = wanted.indexOf(h) >= 0;
      var b = null, bd = 95;
      sup.forEach(function (r) { if (r.taken || (only && free.indexOf(r) >= 0)) return; var d = hyp(r.cx - h.x, r.cz - h.z) - (r.arm === 'support' ? 12 : w122 && worn(r) ? 20 : 0); if (d < bd) { bd = d; b = r; } });
      if (b) { task(C, b, 'fire', h.x, h.z, { firm: bd < 55 }); m.fireIn = (m.fireIn || 0) + 1; }
    });
    // HEADQUARTERS, OBSERVERS AND TEAMS follow the nearest rifle section, thirty units back: nobody asks them to take anything
    C.recs.forEach(function (r) {
      if (!up(r) || gunRec(r) || r.arm === 'armour' || r.arm === 'support' || r.arm === 'indirect' || r.arm === 'at' || foot.indexOf(r) >= 0) return;
      if (b122 && !r.taken) { var nk = nearest(C.K, r.cx, r.cz); if (((nk && nk.d < BACK.SEEN) || C.g._directContact(r)) && keepBack(C, r, all, vp, 'behind the platoon')) return; }      // (round 122) not in the street before the windows
      var f = null, fd = 1e9; foot.forEach(function (q) { var e = hyp(q.cx - r.cx, q.cz - r.cz); if (e < fd) { fd = e; f = q; } });
      if (fd > 46 && !C.g._directContact(r)) { var q9 = behind(f.cx, f.cz, 30); advance(C, r, q9.x, q9.z, { mode: 'normal', via: true, label: w122 && worn(r) ? 'The second wave' : 'Following the platoon' }); } else holdHere(C, r, w122 && worn(r) ? 'the second wave' : 'behind the platoon');
    });
    // THE REST GO ON up the streets toward the objective, abreast, thirty units apart; behind a section that is fighting for a
    // house near them they close up instead and wait their turn
    free.forEach(function (r, i) {
      if (r.taken) return;
      var h = null, hd = 1e9;
      if (!on && !(J(r).base && (!m.wave.over || !J(r).base.legs[J(r).base.i]))) { var lb = m.wave.over ? 'under cover: the guns go on' : 'between two attacks'; if (J(r).base) J(r).base = null; if (!keepBack(C, r, all, vp, lb)) holdHere(C, r, lb); return; }      // (round 122) who fires them in from a house goes on with it, and who is on his way to one
      if (w2 && bySide(C, r, H, targets, all, vp, b122)) return;      // (round 122) it fires them in, or waits out of sight
      if (b122 || s122) {      // (round 122) nobody waits in the street before the windows: into a house, until the guns have done with one of theirs
        var jw = J(r), nk2 = nearest(C.K, r.cx, r.cz), wt = (nk2 && nk2.d < BACK.SEEN) || H.some(function (q) { return q.st !== 'taken' && mayTake(q, r, toVp); });
        if (!wt || (jw.waitT != null && now - jw.waitT > BACK.WAIT + 90)) jw.waitT = null; else if (jw.waitT == null) jw.waitT = now;
        if (jw.waitT != null && now - jw.waitT < BACK.WAIT + 30 && keepBack(C, r, all, vp, 'waiting for the guns')) return;      // two minutes and a half at most: then it goes on as before
      }
      targets.forEach(function (q) { if (sweep && !q.foe && !q.had) return; var e = hyp(q.x - r.cx, q.z - r.cz); if (e < hd) { hd = e; h = q; } });      // (`sweep122`) it waits behind a fight, not behind a house nobody was seen in
      if (h && hd < 48) { task(C, r, 'reserve', r.cx, r.cz); return; }
      if (h && hd < 95 && h.foe) { var p = behind(h.x, h.z, 30); advance(C, r, p.x, p.z, { mode: 'normal', via: true, label: 'Closing up' }); return; }
      var dr = toVp(r.cx, r.cz) || 1, ux = (vp.x - r.cx) / dr, uz = (vp.z - r.cz) / dr, off = ((i % 3) - 1) * Math.min(30, dr * 0.3);
      if (dr < 16) { task(C, r, 'hold', vp.x, vp.z, { r: vp.r || 10, label: vp.label || vp.name || 'the objective' }); return; }
      advance(C, r, vp.x - uz * off, vp.z + ux * off, { via: true, label: 'Up the street' });
    });
    // TANKS AND GUNS BEHIND THE INFANTRY NEAREST THEM: a held house in front of it gets their shells from a position they keep
    // (`planFor`); with none known they come along behind, and are never left on the start line because the fight is on the
    // other side of the ring. Towed guns come up hitched on and are put where they look out on the fight (`gunWork`)
    C.recs.forEach(function (r) {
      var gun = gunRec(r), j = J(r);
      if (r.taken || (r.arm !== 'armour' && !gun)) return;
      if (gun ? gunWork(C, r, vp, H, targets, foot) : runPlan(C, r)) { m.tankFire = (m.tankFire || 0) + 1; if (b122 || s122) { var sh = gun ? j.gp && j.gp.at && j.gp.aim : j.fp && j.fp.ok && j.fp.h; if (sh && sh.wantT != null) sh.shelled = (sh.shelled || 0) + dtB; } return; }
      var f = null, fd = 1e9, h = null, hd = 1e9, me = toVp(r.cx, r.cz);
      foot.forEach(function (q) { var e = hyp(q.cx - r.cx, q.cz - r.cz); if (e < fd) { fd = e; f = q; } });
      // the house for the tanks: one being assaulted, else any he is known to hold in front of our infantry
      if (!gun) H.forEach(function (q) {
        if (!(q.foe || (s122 && q.sus && q.wantT != null && !(q.shelled >= BACK.SHELL))) || q.st === 'taken') return;
        var e = hyp(q.x - r.cx, q.z - r.cz), near9 = 1e9; foot.forEach(function (t) { near9 = Math.min(near9, hyp(t.cx - q.x, t.cz - q.z)); });
        if (near9 > 72 || e > 130) return;
        var k = e - (targets.indexOf(q) >= 0 ? 40 : 0) - ((b122 || s122) && q.wantT != null && !(q.shelled >= BACK.SHELL) ? 50 : 0);
        if (k < hd) { hd = k; h = q; }
      });
      if (h) {
        var e9 = hyp(h.x - r.cx, h.z - r.cz), l9 = 1e9; foot.forEach(function (t) { l9 = Math.min(l9, hyp(t.cx - h.x, t.cz - h.z)); });
        if (planFor(C, r, h, f, { here: e9 < 58 + h.rad && e9 > l9 && !r.live.some(function (u) { return u.path.length; }) && bears(C, r.cx, r.cz, h.x, h.z, h.rad) })) { m.tankFire = (m.tankFire || 0) + 1; return; }
      }
      // …else along behind, one leg at a time: a leg begun is finished
      var ahead = me < toVp(f.cx, f.cz) - 12, slack = gun ? 75 : 34, lag = gun ? 45 : 24;
      if (j.leg && now - j.leg.t < 60 && hyp(r.cx - j.leg.x, r.cz - j.leg.z) > 9 && !(ahead && fd < 45)) { go(C, r, j.leg.x, j.leg.z, { mode: 'normal', then: 'defend', form: 'column', label: 'Following the infantry' }); return; }
      j.leg = null;
      if (!(ahead && fd < 60) && (fd > slack || ahead)) { var p2 = behind(f.cx, f.cz, lag); j.leg = { x: p2.x, z: p2.z, t: now }; go(C, r, p2.x, p2.z, { mode: 'normal', then: 'defend', form: 'column', label: 'Following the infantry' }); return; }
      holdHere(C, r, ahead ? 'waiting for the infantry' : 'behind the infantry');
    });
    return true;
  }

  // ---- the armoured clash --------------------------------------------------------
  /** BY TROOPS AND BY BOUNDS (FM 17-33): one troop still, laid on the ground ahead, while the other goes sixty units on, to
   *  the side of him rather than at him; in contact both shoot, and the one he is not shooting at goes for the flank. The
   *  side that waits does it from hull-down ground and does not stay there once it has been found. */
  function doArmour(C) {
    var g = C.g, m = C.m, F = m.front, now = g.time, role = m.roles[C.T], tk = C.recs.filter(function (r) { return !r.taken && r.arm === 'armour'; }), dir = C.T === m.at ? 1 : -1;
    if (!tk.length) return;
    var ev = C.K90.filter(function (e) { return e.veh; }), key = m.objectives[0], ks = key ? sOf(m, key) : (F.a + F.d) / 2, kt = key ? tOf(m, key) : 0, W = half() * 0.78;
    tk.sort(function (a, b) { return tOf(m, { x: a.cx, z: a.cz }) - tOf(m, { x: b.cx, z: b.cz }); });
    var es = null, et = 0;
    if (ev.length) { es = 0; ev.forEach(function (e) { es += sOf(m, e); et += tOf(m, e); }); es /= ev.length; et /= ev.length; }
    tk.forEach(function (r, i) {
      var j = J(r), s = sOf(m, { x: r.cx, z: r.cz }), t = tOf(m, { x: r.cx, z: r.cz }), reach = r.live.reduce(function (a, u) { return Math.max(a, u.def.rng || 0); }, 0), ne = nearest(ev.length ? ev : C.K, r.cx, r.cz);
      if (j.troop == null) j.troop = i % 2;
      var hit = r.live.some(function (u) { return now - (u._attackedT == null ? -99 : u._attackedT) < 5; }), engaged = r.live.some(function (u) { return u.target && u.target.alive && u.target.def.vehicle; });
      if (role === 'defend') {
        // HULL-DOWN, SHOOT, AND NOT TWICE FROM THE SAME PLACE
        if (j.pos == null) { j.pos = 0; j.s0 = s; j.t0 = t; }
        if (hit && now - (j.moved || -99) > 24) { j.pos++; j.moved = now; m.jockey = (m.jockey || 0) + 1; }
        var p = ground(g, m, j.s0 + (j.pos % 3 === 2 ? 16 : 0), clamp(j.t0 + (j.pos % 2 ? 22 : 0) * (i % 2 ? 1 : -1), -W, W), dir, 12);
        if (hyp(r.cx - p.x, r.cz - p.z) > 9 && now - (j.moved || -99) < 40) go(C, r, p.x, p.z, { mode: 'normal', then: 'defend', form: 'line', label: 'Shifting position' });
        else holdHere(C, r, 'hull-down');
        return;
      }
      if (ne && ne.d < reach * 0.85 && (engaged || hit)) {
        // the troop he is shooting at keeps him busy; the other goes round
        var other = tk.some(function (q) { return q !== r && J(q).troop !== j.troop && q.live.some(function (u) { return u.target && u.target.def && u.target.def.vehicle; }); });
        if (!hit && other && !(j.fl && now < j.fl.until)) { var sd = t >= et ? 1 : -1; j.fl = { until: now + 60, s: es == null ? s + dir * 40 : es - dir * 12, t: clamp((es == null ? t : et) + sd * 85, -W, W) }; m.flanks = (m.flanks || 0) + 1; note(m, g, 'troop to the flank', { team: C.T }); }
        if (!(j.fl && now < j.fl.until)) { task(C, r, 'fire', ne.e.x, ne.e.z, { firm: true }); return; }
      }
      if (j.fl && now < j.fl.until) { var f = at(m, j.fl.s, j.fl.t); if (hyp(f.x - r.cx, f.z - r.cz) > 12) { go(C, r, f.x, f.z, { mode: 'normal', then: 'defend', form: 'wedge', label: 'For the flank' }); return; } j.fl = null; }
      // the bound: it is this troop's turn when the other one is still
      var turn = m.bt && m.bt[C.T]; if (!turn) { m.bt = m.bt || {}; turn = m.bt[C.T] = { who: 0, t: now }; }
      var movers = tk.filter(function (q) { return J(q).troop === turn.who; }), done = movers.length && movers.every(function (q) { return !J(q).b || J(q).b.done; });
      if (now - turn.t > 50 || (done && now - turn.t > 14) || !movers.length) { turn.who ^= 1; turn.t = now; movers.forEach(function (q) { J(q).b = null; }); if (turn.who === j.troop) j.b = null; }
      if (tk.length > 1 && turn.who !== j.troop) { holdHere(C, r, 'overwatch'); return; }
      var goalS = es != null ? es - dir * reach * 0.45 : ks, goalT = es != null ? et + (t >= et ? 1 : -1) * 45 : kt + (i - (tk.length - 1) / 2) * 26;
      if (!j.b) { var L = hyp(goalS - s, goalT - t) || 1, k = Math.min(1, 62 / L), q3 = ground(g, m, s + (goalS - s) * k, clamp(t + (goalT - t) * k, -W, W), dir, 12); j.b = { x: q3.x, z: q3.z, done: false }; m.bounds = (m.bounds || 0) + 1; }
      if (hyp(j.b.x - r.cx, j.b.z - r.cz) < 9) j.b.done = true;
      if (j.b.done) { holdHere(C, r, 'overwatch'); return; }
      go(C, r, j.b.x, j.b.z, { mode: 'normal', then: 'defend', form: 'wedge', label: 'Bounding' });
    });
  }

  // EACH ARMY IN ITS OWN DIALECT: the numbers of the main file's DOCTRINE table, read where a role turns on them —
  //   depth          how much of a defence is kept back (Germany 1.25, the Red Army 0.55)          `depDefend`
  //   counterAttack  how long before the reserve goes in: at once (1.0), or after a plan (0.35)    `doDefend`
  //   smokeToBreak   from how far off a section screens itself before it goes back                 `doDelay`
  //   openFire       how much of a column an ambush lets in before it opens                        `trigger`
  function dial(game, T, k, d) { var D = game._doctrineOf ? game._doctrineOf(T) : null; return D && D[k] != null ? D[k] : d; }

  /** A SECTION THE MAP TELLS TO WAIT (`wait`, seconds, in the start ground that names it: the company that was over the Moltke Bridge before the others, 28 April 1945). It lies low where it
   *  is and holds its fire, instead of storming the next house alone in the first second; the time, a shot at it or somebody within thirty metres ends that, and it is a section like any other. */
  function waiting(C) {
    var now = C.g.battleClock || 0;
    C.recs.forEach(function (r) {
      var j = r.sq._m122;
      if (!j || !(j.wait > 0)) return;
      if (now < j.wait && !(near(C.K, r.cx, r.cz, 8) > 0) && !r.live.some(function (u) { return C.g.time - (u._attackedT == null ? -99 : u._attackedT) < 4; })) { task(C, r, 'hold', r.cx, r.cz, { r: 16, label: 'waiting for the others', inPlace: true, go122: 'lurk' }); return; }
      j.wait = 0; note(C.m, C.g, 'waited', { T: C.T, at: +now.toFixed(0) });
      r.live.forEach(function (u) { if (u.posture === 'hide') u._setPosture('normal'); u.hold = false; u._stealthUntil = 0; u._m122Lurk = 0; u._stlT = undefined; });
    });
  }
  /** ONE SIDE'S TICK. True: every section has been spoken for and the commander's own playbook is not needed. */
  function doctrine(game, T, foe, cmd, o) {
    var m = game.mission122, role = m && m.roles[T];
    if (!role || LIVE.doctrine === false) return false;
    if (!m.st) begin(game, m);
    var C = { g: game, m: m, T: T, foe: foe, cmd: cmd, recs: m.asleep && m.asleep.length && T === m.dt ? o.recs.filter(function (r) { return !(r.live[0] && r.live[0]._sleep122); }) : o.recs, claimed: o.claimed, guards: o.guards, K: known(game, T, 25), K90: known(game, T, 90) }, x = 0, z = 0;
    C.recs.forEach(function (r) { x += r.cx; z += r.cz; });
    C.cx = x / Math.max(1, C.recs.length); C.cz = z / Math.max(1, C.recs.length);
    // spent: it stops where it is and digs, whichever it was (`judge` ends it)
    if (T === m.at && m.st.spent) {
      quit(C);
      C.recs.forEach(function (r) { holdHere(C, r, 'where it stands'); r.live.forEach(function (u) { if (!u.def.vehicle && !u.def.towed && !u.dugin && !(u.digT > 0) && u._strSpot == null && !u.path.length && u.orderDigIn) u.orderDigIn(); }); });
      return true;
    }
    if (game.tubes122 === true && !noFire(game, T)) tubeWork(C);
    waiting(C);
    if (role === 'attack' || role === 'breakout' || role === 'relieve' || role === 'meet' || role === 'pursue') spreadOut(C);
    if (m.type === 'armour') doArmour(C);
    switch (role) {
      case 'delay': return doDelay(C);
      case 'pursue': return doPursue(C);
      case 'meet': return m.type === 'armour' ? false : doMeet(C);
      case 'defend': return doDefend(C);
      case 'guard': return doDefend(C);
      case 'encircle': return doEncircle(C);
      case 'garrison': return doGarrison(C);
      case 'recon': return doRecon(C);
      case 'screen': return doScreen(C);
      case 'ambush': return doAmbush(C);
      case 'column': return doColumn(C);
      case 'raid': return doRaid(C);
      case 'relieve': doPocket(C); return false;
      case 'breakout': return doExploit(C);
      case 'attack': if (m.type === 'breakthrough') return doExploit(C); doClear(C); return false;      // where there is a town at the objective, house by house; elsewhere the company attack
    }
    return false;
  }
  /** What the commander is fighting for this tick (`Game._aiObjectives`): null leaves the choice to him, a Set (the men
   *  detailed to flags: none) is the mission's answer, with `cmd.vpTarget` and `cmd.desperate` written. */
  function objectivesFor(game, T, foe, ai, cmd) {
    var m = game.mission122, role = m && m.roles[T];
    if (!role) return null;
    var G = new Set(), clk = (game.battleClock || 0) / Math.max(1, game.battleDuration || 1e9), vps = game.victoryPoints || [];
    cmd.desperate = false; cmd.vpTarget = null; cmd.seeking = false; cmd.culminated = false;
    var c = game._teamCentroid(T) || { x: 0, z: 0 };
    if (role === 'attack' || role === 'relieve' || role === 'breakout') {
      if (m.st && m.st.wave && m.st.wave.up && cmd._m122w !== m.st.wave.up) { cmd._m122w = m.st.wave.up; cmd._culmT = 0; cmd._str0 = null; }      // (`waves122`) fresh men are a fresh attack: what the first ones lost is not held against them
      cmd.culminated = game._culminate !== false && game._culminated(T, foe, cmd) && m.type !== 'breakout';
      if (cmd.culminated) return G;
      if (role === 'relieve' && m.pocket) { cmd.vpTarget = nextGround(game, m, T, foe, c, cmd, m.pocket) || { x: m.pocket.x, z: m.pocket.z, r: 20, label: 'the pocket', owner: foe, _seek: true }; }
      else cmd.vpTarget = nextGround(game, m, T, foe, c, cmd);
      if (!cmd.vpTarget && m.exits[T]) cmd.vpTarget = { x: (m.exits[T].x0 + m.exits[T].x1) / 2, z: (m.exits[T].z0 + m.exits[T].z1) / 2, r: 20, label: 'the way out', owner: 0, _seek: true };
      cmd.desperate = clk > 0.72 && m.rules.kind !== 'seconds' && !(m.st && m.st.hold > 0);
      return G;
    }
    if (role === 'pursue') { var L = m.lines && m.lines[m.lines.length - 1]; cmd.vpTarget = L ? { x: L.x, z: L.z, r: 20, label: 'their last position', owner: foe, _seek: true } : null; return G; }
    if (role === 'meet') return null;
    return G;                 // the holding roles, the patrol, the ambush, the column, the raid: no flag to go for
  }
  /** The decisive objective, as long as the enemy has it. */
  function keyGround(game, m, T) {
    var o = m.objectives.filter(function (q) { return q.kind === 'flag' && q.key; })[0], v = o && game.victoryPoints[o.i];
    return v && v.owner !== T ? v : null;
  }
  /** The next piece of ground of his to take: the nearest, less what is known to be standing on it, kept until it is
   *  taken; the key itself last unless it is on the way. */
  function nextGround(game, m, T, foe, c, cmd, way) {
    // (`mainEffort122`) THE MAIN EFFORT GOES FOR THE DECISIVE PLACE, and takes what lies in its lane; what is beside it falls afterwards, from behind. By "the nearest first" the attack at Hedgerow Hell took the outer
    // farm, then marched a thousand seconds along the enemy's front to the next nearest one, and never went for the village it had been told to take.
    if (!way && game.mainEffort122 === true) { var kv = keyGround(game, m, T); if (kv) way = { x: kv.x, z: kv.z }; }
    var K = known(game, T, 60), best = null, held = cmd._m122V, list = [];
    m.objectives.forEach(function (o) {
      if (o.kind !== 'flag') return;
      var v = game.victoryPoints[o.i];
      if (!v || v.owner === T || (o.own !== foe && v.owner !== foe)) return;
      if (way) {      // only what lies on the way there
        var wx = way.x - c.x, wz = way.z - c.z, wl = hyp(wx, wz) || 1, al = ((v.x - c.x) * wx + (v.z - c.z) * wz) / wl;
        if (al < 5 || al > wl + 5 || Math.abs((v.x - c.x) * wz - (v.z - c.z) * wx) / wl > 48) return;
      }
      list.push({ v: v, k: hyp(v.x - c.x, v.z - c.z) + near(K, v.x, v.z, 34) * 5 + (o.key ? -12 : 0) });
    });
    list.sort(function (a, b) { return a.k - b.k; });
    best = list[0];
    if (!best) return null;
    var h = held && list.filter(function (q) { return q.v === held; })[0];
    if (h && h.k <= best.k * 1.4) return held;
    cmd._m122V = best.v;
    return best.v;
  }
  /** Small elements off to every free flag win objective-seconds; they do not win a mission that is not a count of them. */
  function noDetach(game, T) { var m = game.mission122; return !!m && m.rules.kind !== 'seconds'; }
  /** How hard a side presses (`Game._urgency`'s floor): a hasty attack and a pursuit do not wait to be sure. */
  function urgencyFloor(game, T) {
    var m = game.mission122, r = m && m.roles[T];
    return !r ? 0 : r === 'pursue' ? 0.62 : r === 'attack' && (m.type === 'hasty' || m.type === 'counter') ? 0.5 : r === 'breakout' ? 0.6 : 0;
  }
  /** No fire called on ground whose garrison is not to know anybody is coming — and a column on the march has no fire
   *  plan until it has been hit. */
  function noFire(game, T) { var m = game.mission122, r = m && m.roles[T], st = m && m.st; return r === 'recon' || ((r === 'raid' || (r === 'guard' && game.raidNight122 === true)) && !(st && (st.assault || st.blown))) || (r === 'guard' && !!m.dark122 && m.alarmT != null && game.time - m.alarmT < REST.GUNS) || ((r === 'ambush' || r === 'column') && !(st && st.sprung)); }
  /** A delay and a screen OPEN AT LONG RANGE: the point is to make him stop and form up, not to kill him (FM 100-5). */
  function opensEarly(T, u) {
    var r = roleOf(T), d = u && u.def, j = u && u.squad && u.squad._m122;
    return r === 'delay' || (r === 'screen' && !!d && (d.kind === 'hmg' || !!d.heavyMg)) || !!(j && j.post && j.job === 'outpost' && !j.back);      // (…and a post the map names, until it is called in)
  }

  // ---------------------------------------------------------------------------
  // PLACING A SIDE BY DOCTRINE (`autoDeploy`)
  // ---------------------------------------------------------------------------
  function sqPower(sq) { var s = 0; (sq.members || []).forEach(function (u) { if (u.alive) s += wt(u); }); return s; }
  function armOf(game, sq) {
    var live = (sq.members || []).filter(function (u) { return u.alive; }), a = game._squadArm ? game._squadArm(sq, live) : kindOf(sq);
    if (a === 'armour' && live.every(function (u) { return u.def.capacity && u.def.kind !== 'tank'; })) return 'transport';
    if (live.length && live.length <= 6 && live.some(function (u) { return u.def.kind === 'officer'; }) && a !== 'armour' && a !== 'support' && a !== 'indirect') return 'hq';
    return a;
  }
  /** The side's sections by what they are for, each arm in platoon order so that a platoon stays together. */
  function byArm(game, T) {
    var o = { rifle: [], support: [], at: [], indirect: [], armour: [], recon: [], hq: [], transport: [] };
    squadsOf(game, T).forEach(function (sq) { sq._m122 = null; sq._m122g = false; var a = armOf(game, sq); if (a === 'assault') a = 'rifle'; (o[a] || o.rifle).push(sq); });
    for (var k in o) o[k].sort(function (a, b) { return (a.platoon == null ? 99 : a.platoon) - (b.platoon == null ? 99 : b.platoon) || (a.id || 0) - (b.id || 0); });
    return o;
  }
  function deployer(game, m, T) {
    var used = [], zs = m.zones[T], dir = T === m.at ? 1 : -1, face = faceOf(m, T), P = { n: 0, miss: 0, used: used, missed: [], wish: new Map(), finer: 0 };
    var clear = function (x, z, gap) { for (var i = 0; i < used.length; i++) if (hyp(used[i].x - x, used[i].z - z) < Math.min(gap, used[i].g)) return false; return true; };
    /** One section to (s, t) of the frame, or the nearest place to it that is in the zone, dry and free. `o.house`: into
     *  a house if one stands within that many units. */
    P.put = function (sq, s, t, o) {
      o = o || {};
      var gap = o.gap || 13, f = o.face == null ? face : o.face, S0 = null;
      for (var r = 0; r <= (o.reach || 60); r += 6) {
        var n = r === 0 ? 1 : 10;
        for (var a = 0; a < n; a++) {
          var p = at(m, s + Math.sin(a * 0.6283) * r, t + Math.cos(a * 0.6283) * r);
          var z = rectsHave(o.part ? zs.filter(function (q) { return q.part === o.part; }) : zs, p.x, p.z);
          if (!z || !passable(game, wc(p.x), wc(p.z)) || !clear(p.x, p.z, gap)) continue;
          if (o.house && window.Buildings122 && window.Buildings122.buildingAt) {
            var b = houseNear(m, zs, p.x, p.z, o.house, used, (sq.members || []).filter(function (u) { return u.alive; }).length);
            if (b && place(game, sq, b.cx, b.cz, { face: f, lvl: o.lvl == null ? -1 : o.lvl, dig: !!z.prep })) { b._m122 = true; S0 = { x: b.cx, z: b.cz }; P.houses = (P.houses || 0) + 1; }
          }
          if (!S0 && place(game, sq, p.x, p.z, { face: f, dig: !!z.prep && !o.noDig, posture: o.posture || null })) S0 = p;
          if (S0) { used.push({ x: S0.x, z: S0.z, g: gap }); P.n++; sq._m122 = Object.assign({ str: sqPower(sq) }, o.job ? { job: o.job } : null, o.j || null); return S0; }
        }
      }
      P.miss++; P.missed.push(sq); P.wish.set(sq, { p: at(m, s, t), o: o });
      return null;
    };
    /** One section into THIS house, and nobody else after it. */
    P.into = function (sq, b, o) {
      if ((houseUsed && houseUsed[b.id]) || !place(game, sq, b.cx, b.cz, { face: o.face, lvl: -1, dig: !!o.prep })) return null;
      b._m122 = true; if (houseUsed) houseUsed[b.id] = true; P.houses = (P.houses || 0) + 1; used.push({ x: b.cx, z: b.cz, g: 13 }); P.n++;
      sq._m122 = Object.assign({ str: sqPower(sq) }, { job: o.job }, o.j || null); return b;
    };
    /** WHOEVER DID NOT FIT goes on the first good ground of any part of the zone, walked over from the largest part to the
     *  smallest; a section still without a place is counted, and the player is told (`autoDeploy`). */
    P.sweep = function () {
      var left = P.missed.slice(), rs = zs.filter(function (r) { return r.part !== 'pocket'; }).sort(function (a, b) { return (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0); });
      P.missed = [];
      left.forEach(function (sq) {
        for (var i = 0; i < rs.length; i++) for (var gap = 11; gap >= 6; gap -= 5) for (var x = rs[i].x0 + 7; x < rs[i].x1 - 5; x += 11) for (var z = rs[i].z0 + 7; z < rs[i].z1 - 5; z += 11) {
          if (!passable(game, wc(x), wc(z)) || !clear(x, z, gap)) continue;
          if (place(game, sq, x, z, { face: face, dig: false })) { used.push({ x: x, z: z, g: gap }); P.n++; P.miss--; sq._m122 = { str: sqPower(sq) }; return; }
        }
        P.missed.push(sq);
      });
      if (P.missed.length) finer();
      return P.missed.length;
    };
    /** …AND WHOEVER THAT WALK MISSED. A try every eleven units, seven in from the edge, gives a strip of twelve none at all and one of twenty-three
     *  a single row: at Berlin 8 of 9 Soviet sections began the battle where the map had stood them, far from their arrows. So: a try every three
     *  units, as near the edge as the width of the section itself allows, the place nearest to where it was wanted first; at last closed up, as long
     *  as each of its men has a cell of his own (`Deploy122.place`). Nobody comes here when the walk above placed everybody. */
    function finer() {
      var left = P.missed;
      P.missed = [];
      left.forEach(function (sq) {
        var men = (sq.members || []).filter(function (u) { return u.alive; }), hulls = men.filter(function (u) { return u.def.vehicle; }).length, w = P.wish.get(sq) || { p: null, o: {} }, o = w.o, L = [];
        var wide = hulls ? 2 + (hulls - 1) * 2.5 : clamp(men.length * 0.4, 1, 4);
        zs.forEach(function (r) {
          if (r.part === 'pocket' && o.part !== 'pocket') return;
          var ex = Math.min(wide, (r.x1 - r.x0) / 2), ez = Math.min(wide, (r.z1 - r.z0) / 2);
          for (var x = r.x0 + ex; x <= r.x1 - ex + 0.01; x += 3) for (var z = r.z0 + ez; z <= r.z1 - ez + 0.01; z += 3) if (passable(game, wc(x), wc(z))) L.push({ x: x, z: z, r: r, d: w.p ? hyp(x - w.p.x, z - w.p.z) : 0 });
        });
        L.sort(function (a, b) { return a.d - b.d || a.x - b.x || a.z - b.z; });
        for (var gap = 11; gap > 0; gap -= 5) for (var i = 0, tries = 0; i < L.length && tries < 250; i++) {
          if (!clear(L[i].x, L[i].z, gap)) continue;
          tries++;
          if (!place(game, sq, L[i].x, L[i].z, { face: o.face == null ? face : o.face, dig: !!L[i].r.prep && !o.noDig, posture: o.posture || null })) continue;
          used.push({ x: L[i].x, z: L[i].z, g: gap }); P.n++; P.miss--; P.finer++;
          sq._m122 = Object.assign({ str: sqPower(sq) }, o.job ? { job: o.job } : null, o.j || null);
          return;
        }
        P.missed.push(sq);
      });
    }
    P.dir = dir; P.face = face;
    return P;
  }
  var houseUsed = null;
  function houseNear(m, zs, x, z, R, used, men) {
    var B = window.Buildings122, best = null, bd = R;
    var L = B.inRect ? B.inRect({ x0: x - R, z0: z - R, x1: x + R, z1: z + R }) || [] : [];
    L.forEach(function (b) {
      if (houseUsed && houseUsed[b.id]) return;
      if ((b.w || 1) * (b.d || 1) < (men > 5 ? 8 : men > 2 ? 4 : 1) || !rectsHave(zs, b.cx, b.cz)) return;      // a cottage takes a gun team, not a section
      for (var i = 0; i < used.length; i++) if (hyp(used[i].x - b.cx, used[i].z - b.cz) < 9) return;
      var d = hyp(b.cx - x, b.cz - z) - Math.min(4, (b.floors || 1)) * 1.5;
      // …AND IT SEATS THEM: a floor plan is not windows. A house with fewer openings than two men in three leaves the rest in the
      // street (Ortona: 7 of 32 men indoors at the start), so it is worth thirty metres' walk to one that has them
      var need = Math.ceil(men * 0.67), seats = typeof b.spots === 'number' ? b.spots : need;
      if (seats < need) { if (seats < need * 0.5) return; d += 8 + (need - seats) * 1.5; }
      // STRONGPOINTS THAT COVER EACH OTHER: a house another of ours can shoot past (seventy to two hundred metres off) is
      // worth a detour, one beside another of ours is one target, and brick and stone stop what timber lets through
      if (used.some(function (q) { var e = hyp(q.x - b.cx, q.z - b.cz); return e >= 18 && e <= 52; })) d -= 6;
      if (b.mat === 'wood' || b.mat === 'timber') d += 6;
      if (d < bd) { bd = d; best = b; }
    });
    if (best && houseUsed) houseUsed[best.id] = true;
    return best;
  }
  /** Is this place hidden from the other side's front? (0 seen from everywhere .. 1 seen from nowhere) */
  function hidden(game, m, T, x, z, tall) {
    var y = game.terrain.heightAt(x, z) + (tall || 0.35), n = 0, h = 0, es = T === m.at ? m.front.d : m.front.a;
    for (var t = -90; t <= 90; t += 45) { var q = at(m, es, tOf(m, { x: x, z: z }) + t); n++; if (Math.abs(q.x) > half() - 4 || Math.abs(q.z) > half() - 4 || !game.sightClear(q.x, game.terrain.heightAt(q.x, q.z) + 0.4, q.z, x, y, z)) h++; }
    return h / n;
  }
  /** Cover from view near a point of the frame, for an assembly area. */
  function lyingUp(game, m, T, s, t, R, tall) {
    var best = null, bs = -1e9;
    for (var a = -R; a <= R; a += 7) for (var b = -R; b <= R; b += 7) {
      var p = at(m, s + a, t + b), gx = wc(p.x), gz = wc(p.z);
      if (!passable(game, gx, gz) || !rectsHave(m.zones[T], p.x, p.z)) continue;
      var sc = hidden(game, m, T, p.x, p.z, tall) * (tall ? 3.4 : 2) + game._coverAtCell(gx, gz) * 1.4 - (Math.abs(a) + Math.abs(b)) * 0.02;
      if (sc > bs) { bs = sc; best = { s: s + a, t: t + b }; }
    }
    return best || { s: s, t: t };
  }
  /** THE START LINE IS NOT A PARADE (FM 7-20: the assembly area and the line of departure are out of the enemy's sight, the men
   *  dispersed). A section put down in formation stood in sixteen metres by four in the open, and one bomb took six of it
   *  (Stalingrad, seed 11). Each man of it on foot takes his own place within forty metres: what his side of the front cannot see
   *  first, then cover or a building, eight metres from the next man (six if there is no room). Seated men stay at their windows. */
  function disperse(game, m, T, sq) {
    var men = sq.members.filter(function (u) { return u.alive && !u.def.vehicle && !u.def.towed && u._strSpot == null && !u.garrison && !u.embarkedIn && !(u.dugin > 0); }), n = men.length, S = game.structures, T0 = game.terrain, zs = m.zones[T];
    if (n < 2) return 0;
    var cx = men.reduce(function (a, u) { return a + u.pos.x; }, 0) / n, cz = men.reduce(function (a, u) { return a + u.pos.z; }, 0) / n, es = T === m.at ? m.front.d : m.front.a, t0 = tOf(m, { x: cx, z: cz }), eye = [-60, 0, 60].map(function (d) { var q = at(m, es, t0 + d); q.y = T0.heightAt(q.x, q.z) + 0.6; return q; }), H = half() - 4, L = [];
    for (var a = -10.5; a <= 10.5; a += 1.5) for (var b = -10.5; b <= 10.5; b += 1.5) {
      var x = cx + a, z = cz + b, gx = wc(x), gz = wc(z), d = hyp(a, b);
      if (d > 10.6 || Math.abs(x) > H || Math.abs(z) > H || !passable(game, gx, gz) || !rectsHave(zs, x, z)) continue;
      var y = T0.heightAt(x, z) + 0.3, seen = 0, inn = S && S.any && S.insideAt && S.insideAt(gx, gz, 0) > 0.5;
      eye.forEach(function (q) { if (Math.abs(q.x) < half() && Math.abs(q.z) < half() && game.sightClear(q.x, q.y, q.z, x, y, z)) seen++; });
      L.push({ x: cc(gx), z: cc(gz), k: -seen * 1.1 + game._coverAtCell(gx, gz) * 1.4 + (inn ? 0.9 : 0) - d * 0.05 });
    }
    L.sort(function (p, q) { return q.k - p.k || p.x - q.x || p.z - q.z; });
    var pick = [];
    [2, 1.5].forEach(function (gap) { for (var i = 0; i < L.length && pick.length < n; i++) if (!pick.some(function (p) { return hyp(p.x - L[i].x, p.z - L[i].z) < gap; })) pick.push(L[i]); });
    if (pick.length < n) return 0;
    // the nearest man to each place, so nobody is carried across the section
    pick.forEach(function (p) {
      var u = null, bd = 1e9; men.forEach(function (q) { if (q._m122D === m) return; var e = hyp(q.pos.x - p.x, q.pos.z - p.z); if (e < bd) { bd = e; u = q; } });
      if (!u) return;
      u._m122D = m; u.path = []; u.queue = []; u.pathIdx = 0; u.state = 'idle'; u.pos.x = p.x; u.pos.z = p.z; u.pos.y = T0.heightAt(p.x, p.z);
      if (u.anchor && u.anchor.copy) u.anchor.copy(u.pos);
      if (u.mesh) u.mesh.position.copy(u.pos);
    });
    men.forEach(function (u) { u._m122D = undefined; });
    return n;
  }
  /** Where the road the armour must use comes through the ground in front of a defence: its lateral place. */
  function armourRoad(game, m) {
    var F = m.front, tally = {}, W = half() - 8, best = 0, bn = -1;
    for (var s = F.a + 0.15 * F.gap; s <= F.d; s += 6) for (var t = -W; t <= W; t += 6) {
      var p = at(m, s, t); if (Math.abs(p.x) > W || Math.abs(p.z) > W) continue;
      var k = kinAt(game, wc(p.x), wc(p.z));
      if (k === 'road' || k === 'cobble' || k === 'gravel') { var q = Math.round(t / 24); tally[q] = (tally[q] || 0) + 1; }
    }
    for (var c in tally) if (tally[c] > bn) { bn = tally[c]; best = +c * 24; }
    return bn > 2 ? best : null;
  }
  function spread(list, W, f) { var n = list.length; list.forEach(function (sq, i) { f(sq, n === 1 ? 0 : (i / (n - 1) - 0.5) * W, i, n); }); }

  /** A DEFENCE IN DEPTH: outposts out; the main line in houses and holes, one platoon behind two; the machine guns on the
   *  flanks of the line and laid across its front; the guns off to one side of the road the armour has to use; tubes and
   *  headquarters behind; a quarter of the riflemen and the tanks back as the counter-attack (FM 7-20; HDv 300/1). */
  function depDefend(game, m, T, G, P) {
    var F = m.front, k = m.objectives[0], own = m.objectives.filter(function (o) { return o.kind === 'flag' && o.own === T; }), w0 = 1e9, w1 = -1e9;
    own.forEach(function (o) { var t = tOf(m, o); w0 = Math.min(w0, t); w1 = Math.max(w1, t); });
    if (!own.length) { w0 = -50; w1 = 50; }
    var nR = G.rifle.length, W = clamp(45 + power(game, T) * 1.9, 70, half() * 1.6), mid = clamp((k ? tOf(m, k) * 0.7 : 0) + (w0 + w1) / 2 * (k ? 0.3 : 1), -half() * 0.6, half() * 0.6), town = m.type === 'urban' || m.type === 'laststand' ? 34 : 28;
    // A POST THE MAP NAMES: who holds it (`who`, the start of a section's name), where (the middle of its zone), and which way it looks (`face`)
    m.zones[T].forEach(function (r) {
      if (r.part !== 'outpost' || !r.who) return;
      for (var a in G) for (var i = 0; i < G[a].length; i++) if (String(G[a][i].name || '').indexOf(r.who) === 0) {
        var c = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, o = { part: 'outpost', job: 'outpost', house: 12, j: { post: true, stay: !!r.stay } };
        if (r.face != null) o.face = r.face;
        // …IN THE HOUSE THE MAP SAYS (`house`). Left to itself a post takes the house nearest the middle of its zone, a tall one before a low one, whatever its windows look at: at Cologne one that looks away from the
        // street the enemy comes by, where of 82 houses along it one looks down it (25 Dec; missions/off/post_street.js)
        var hr = r.house, hb = hr && window.Buildings122 && window.Buildings122.buildingAt && window.Buildings122.buildingAt((hr.x0 + hr.x1) / 2, (hr.z0 + hr.z1) / 2, 1);
        if (hb && !hb.prop && P.into(G[a][i], hb, { face: r.face, prep: r.prep, job: 'outpost', j: o.j })) G[a].splice(i, 1);
        else P.put(G[a].splice(i, 1)[0], sOf(m, c), tOf(m, c), o);
        nR = G.rifle.length;
        return;
      }
    });
    var hasOut = m.zones[T].some(function (r) { return r.part === 'outpost' && !r.who; }), out = [], main = G.rifle.slice(), res = [];
    if (hasOut) { out = G.recon.splice(0, 2); if (!out.length && nR >= 3) out = main.splice(0, nR >= 7 ? 2 : 1); }
    var nres = nR >= 3 ? clamp(Math.round(nR * 0.25 * dial(game, T, 'depth', 1)), 1, Math.max(1, Math.floor(nR * 0.4))) : 0;
    res = main.splice(main.length - nres, nres);
    var line = F.d - 0.05 * F.gap, fl = m.zones[T].filter(function (r) { return r.part === 'flank'; });
    if (fl.length && main.length >= 4) main.splice(-Math.max(1, Math.round(main.length * 0.25))).forEach(function (sq, i) { var r = fl[i % fl.length], c = m._fr.ca, x = clamp(c.x, r.x0 + 8, r.x1 - 8), z = clamp(c.z, r.z0 + 8, r.z1 - 8); P.put(sq, sOf(m, { x: x, z: z }), tOf(m, { x: x, z: z }), { job: 'main', part: 'flank', house: 14, face: Math.atan2(c.x - x, c.z - z) }); });
    spread(out, W * 0.7, function (sq, t) { var g = ground(game, m, F.d - 0.24 * F.gap, mid + t, -1, 18); P.put(sq, g.s, g.t, { part: 'outpost', job: 'outpost', house: 12 }); });
    if (town && m.zones[T].some(function (r) { return r.prep; })) onObjectives(game, m, T, main, P, 'main');
    // two up, one back: every third section of the main line a bound behind the others, between them
    spread(main, W, function (sq, t, i) { var back = i % 3 === 2 ? 34 : 0, g = ground(game, m, line + back, mid + t, -1, 16); P.put(sq, g.s, g.t, { job: 'main', house: town }); });
    spread(G.support, W * 0.92, function (sq, t, i, n) {
      var sd = t >= 0 ? 1 : -1, g = ground(game, m, line + 5, mid + t, -1, 16);
      // laid inward, across the front of the next section, not straight ahead
      P.put(sq, g.s, g.t, { job: 'main', house: town, lvl: 0, face: P.face + sd * 0.45 * (P.dir < 0 ? 1 : -1), gap: 9 });
    });
    var rt = armourRoad(game, m);
    spread(G.at, Math.min(W * 0.7, 120), function (sq, t, i) {
      var tr = rt == null ? mid + t : rt + (i % 2 ? 1 : -1) * (38 + 14 * Math.floor(i / 2)), g = ground(game, m, line + 4 + (i % 3) * 10, tr, -1, 16);
      var to = at(m, F.d - 0.45 * F.gap, rt == null ? tr : rt), fr0 = at(m, g.s, g.t);
      P.put(sq, g.s, g.t, { job: 'main', gap: 9, face: Math.atan2(to.x - fr0.x, to.z - fr0.z) });
    });
    var rs = Math.min(F.e1 - 14, line + 58);
    spread(res, W * 0.4, function (sq, t) { var l = lyingUp(game, m, T, rs, mid + t, 14); P.put(sq, l.s, l.t, { job: 'reserve' }); });
    spread(G.armour, W * 0.55, function (sq, t, i) { var l = lyingUp(game, m, T, rs - 6, mid + t, 14); P.put(sq, l.s, l.t, { job: i < Math.ceil(G.armour.length / 2) ? 'reserve' : 'main', gap: 16 }); });
    spread(G.indirect, W * 0.4, function (sq, t) { var l = lyingUp(game, m, T, Math.min(F.e1 - 10, rs + 14), mid + t, 14); P.put(sq, l.s, l.t, { job: 'main', gap: 10 }); });
    spread(G.recon, W * 0.9, function (sq, t) { var g = ground(game, m, line, mid + t, -1, 16); P.put(sq, g.s, g.t, { job: 'main', house: 12 }); });
    spread(G.hq.concat(G.transport), W * 0.35, function (sq, t) { P.put(sq, Math.min(F.e1 - 12, line + 48), mid + t, { job: 'hq', house: 18, gap: 9 }); });
  }
  /** ASSEMBLY AREAS BY PLATOON, out of sight: two platoons up and one back, the machine guns and anti-tank weapons where
   *  they can see the other side's line, the tubes behind, the armour behind the infantry it is going to support. */
  function depAttack(game, m, T, G, P) {
    var F = m.front, k = m.objectives[0], dir = P.dir, fs = T === m.at ? F.a : F.d, kt = k ? clamp(tOf(m, k), -half() * 0.6, half() * 0.6) : 0, zs = m.zones[T], front = null;
    zs.forEach(function (r) { [[r.x0, r.z0], [r.x1, r.z1], [r.x0, r.z1], [r.x1, r.z0]].forEach(function (c) { if (r.part === 'pocket') return; var s = sOf(m, { x: c[0], z: c[1] }); if (front == null || (s - front) * dir > 0) front = s; }); });
    if (front == null) front = fs;
    if (m.type === 'laststand' && m.ring && zs.length > 1) {
      // ALL ROUND AT ONCE: the sections dealt round the ring, half of them on the side he expects, each at the inner edge
      var k0 = m.keep, order = zs.concat(zs.filter(function (r) { return r.part === 'assembly'; })), nIn = order.map(function () { return 0; });
      G.rifle.concat(G.recon).forEach(function (sq, i) {
        var q = i % order.length, r = order[q], x = clamp(k0.x, r.x0 + 10, r.x1 - 10), z = clamp(k0.z, r.z0 + 10, r.z1 - 10), n = nIn[q]++, off = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 24, wide = r.x1 - r.x0 > r.z1 - r.z0;
        if (wide) x = clamp(x + off, r.x0 + 8, r.x1 - 8); else z = clamp(z + off, r.z0 + 8, r.z1 - 8);
        P.put(sq, sOf(m, { x: x, z: z }), tOf(m, { x: x, z: z }), { job: 'assault', noDig: true, face: Math.atan2(k0.x - x, k0.z - z) });
      });
      G.rifle = []; G.recon = [];
    }
    var narrow = m.type === 'breakthrough' || m.type === 'breakout' ? 0.6 : 1, nR = G.rifle.length, W = clamp(nR * 24 * narrow, 50, half() * 1.3), up = Math.ceil(nR * 0.67);
    // weighted toward the main effort, but starting from where the map's lines are
    var mid = clamp(kt * 0.6, -half() * 0.5, half() * 0.5);
    spread(G.rifle.slice(0, up), W, function (sq, t) { var l = lyingUp(game, m, T, front - dir * 20, mid + t, 21); P.put(sq, l.s, l.t, { job: 'assault', noDig: true }); });
    spread(G.rifle.slice(up), W * 0.6, function (sq, t) { var l = lyingUp(game, m, T, front - dir * 48, mid + t, 21); P.put(sq, l.s, l.t, { job: 'reserve', noDig: true }); });
    spread(G.recon, W * 1.2, function (sq, t) { P.put(sq, front - dir * 8, mid + t, { job: 'recon', noDig: true }); });
    spread(G.support, W * 0.9, function (sq, t) { var g = ground(game, m, front - dir * 14, mid + t, dir, 14); P.put(sq, g.s, g.t, { job: 'base', noDig: true, gap: 9 }); });
    // THE GUNS AND THE TANKS UNDER COVER TOO: a tank's gun and an anti-tank gun carry eight hundred metres, which is most of the
    // way across; in view on their start line they had killed a quarter of a defence before a man had stood up
    spread(G.at, W, function (sq, t) { var g = lyingUp(game, m, T, front - dir * 22, mid + t, 21, 0.5); P.put(sq, g.s, g.t, { job: 'base', noDig: true, gap: 9 }); });
    spread(G.armour, W * 1.1, function (sq, t) { var g = lyingUp(game, m, T, front - dir * 40, mid + t, 28, 0.75); P.put(sq, g.s, g.t, { job: 'armour', noDig: true, gap: 16 }); });
    spread(G.indirect, W * 0.5, function (sq, t) { P.put(sq, front - dir * 62, mid + t, { job: 'base', noDig: true, gap: 10 }); });
    spread(G.hq.concat(G.transport), W * 0.5, function (sq, t) { P.put(sq, front - dir * 52, mid + t, { job: 'hq', noDig: true, gap: 9 }); });
  }
  function depDelay(game, m, T, G, P) {
    var L = m.lines, all = G.rifle.concat(G.recon), a = [], b = [], W = clamp(55 + power(game, T) * 2.2, 80, half() * 1.5);
    all.forEach(function (sq, i) { (i % 2 ? b : a).push(sq); });
    [a, b].forEach(function (g, q) { var ln = L[Math.min(q, L.length - 1)]; spread(g, W * 0.86, function (sq, t) { var p = ground(game, m, ln.s, t, -1, 20, true); P.put(sq, p.s, p.t, { house: 26, j: { line: q, t: p.t, k: q } }); }); });
    spread(G.support, W * 0.8, function (sq, t, i) { var q = i % 2, p = ground(game, m, L[q].s + 3, t, -1, 20, true); P.put(sq, p.s, p.t, { house: 14, lvl: 0, gap: 9, j: { line: q, t: p.t } }); });
    var rt = armourRoad(game, m);
    spread(G.at, W * 0.6, function (sq, t, i) { var q = i % 2, p = ground(game, m, L[q].s + 4, rt == null ? t : rt + (i % 2 ? 34 : -34), -1, 16), to = at(m, L[q].s - 70, rt == null ? t : rt), fr0 = at(m, p.s, p.t); P.put(sq, p.s, p.t, { gap: 9, face: Math.atan2(to.x - fr0.x, to.z - fr0.z), j: { line: q, t: p.t } }); });
    spread(G.armour, W * 0.6, function (sq, t) { var p = ground(game, m, L[1].s + 6, t, -1, 20, true); P.put(sq, p.s, p.t, { gap: 16, j: { line: 1, t: p.t } }); });
    spread(G.indirect.concat(G.hq, G.transport), W * 0.4, function (sq, t) { P.put(sq, Math.min(m.front.e1 - 14, L[1].s + 34), t, { gap: 10, j: { line: 1, t: t } }); });
  }
  /** Along the road in the killing ground, on the side that hides them best: a machine gun and an anti-tank weapon to stop
   *  the head, the same to shut the tail, the riflemen between them twenty to forty units off (FM 21-75). */
  function depAmbush(game, m, T, G, P) {
    var R = m.route, K = m.kill;
    if (!R || !K) { depDefend(game, m, T, G, P); return; }
    var side = function (sd) { var h = 0, n = 0; for (var i = K.i0; i <= K.i1; i += 3) { var p = off(i, sd * 26); n++; if (p) h += game._coverAtCell(wc(p.x), wc(p.z)) + (passable(game, wc(p.x), wc(p.z)) ? 0.4 : -0.5) + hiding(game, p.x, p.z) * 0.5; } return n ? h / n : -9; };
    function off(i, d) { var a = R[Math.max(0, i - 2)], b = R[Math.min(R.length - 1, i + 2)], dx = b.x - a.x, dz = b.z - a.z, l = hyp(dx, dz) || 1; return { x: R[i].x - dz / l * d, z: R[i].z + dx / l * d }; }
    var sd = side(1) >= side(-1) ? 1 : -1, n = K.i1 - K.i0;
    var post = function (sq, f, d, o) {
      var i = clamp(Math.round(K.i0 + n * f), 0, R.length - 1), p = off(i, sd * d), aim = R[clamp(i - Math.round(n * (o && o.back || 0)), 0, R.length - 1)];
      // the nearest cover to that place that sees the road below it and cannot be seen from the road before it
      var best = p, bs = -1e9, T0 = game.terrain, big = o && o.x && o.x.gap >= 16, Rg = big ? 26 : 10, yOf = function (q, h) { return T0.heightAt(q.x, q.z) + h; };
      for (var a = -Rg; a <= Rg; a += 4) for (var b = -Rg; b <= Rg; b += 4) {
        var x = p.x + a, z = p.z + b;
        if (!passable(game, wc(x), wc(z)) || !rectsHave(m.zones[T], x, z)) continue;
        var sc = game._coverAtCell(wc(x), wc(z)) * 2 - (Math.abs(a) + Math.abs(b)) * 0.03, me = { x: x, z: z };
        (big ? [0.25, 0.4, 0.55, 0.7, 0.85, 1] : [0.25, 0.5, 0.75, 0.92]).forEach(function (f2) { var q = R[Math.round(K.i0 * f2)]; if (q && game.sightClear(q.x, yOf(q, 0.5), q.z, x, yOf(me, big ? 0.5 : 0.25), z)) sc -= big ? 1.1 : 0.45; });
        // (a hull seen from the road is an ambush found: it waits where it sees nothing, and comes up to fire when it opens)
        if (game.sightClear(x, yOf(me, big ? 0.6 : 0.35), z, aim.x, yOf(aim, big ? 0.6 : 0.3), aim.z)) sc += big ? -1.1 : 1.1;
        if (routeIdx(m, x, z).d < 20) sc -= 1.6;          // eighty metres: near enough to kill, far enough not to be walked into
        if (sc > bs) { bs = sc; best = me; }
      }
      P.put(sq, sOf(m, best), tOf(m, best), Object.assign({ face: Math.atan2(aim.x - best.x, aim.z - best.z), job: 'ambush', posture: 'hide', gap: 9, reach: 40 }, o && o.x));
    };
    G.at.forEach(function (sq, i) { post(sq, i % 2 ? 0.08 : 0.96, 27 + i * 3, { back: i % 2 ? 0 : 0.1 }); });
    G.support.forEach(function (sq, i) { post(sq, i % 2 ? 0.05 : 1, 29 + i * 3, { back: i % 2 ? -0.35 : 0.45 }); });
    spread(G.rifle.concat(G.recon), 1, function (sq, t) { post(sq, 0.5 + t * 0.78, 30); });
    spread(G.armour, 1, function (sq, t) { post(sq, 0.6 + t * 0.5, 46, { x: { gap: 16 } }); });
    spread(G.indirect.concat(G.hq, G.transport), 1, function (sq, t) { post(sq, 0.5 + t * 0.6, 62); });
    // dug in and DOWN: digging a man in stands him to (`defend`), and a man standing to is seen at four hundred metres
    squadsOf(game, T).forEach(function (sq) { sq.members.forEach(function (u) { if (u.alive) { u.posture = 'hide'; u.hold = true; u.target = null; u._stlT = undefined; } }); });
  }
  function depColumn(game, m, T, G, P) {
    var R = m.route;
    if (!R || R.length < 6) { depAttack(game, m, T, G, P); return; }
    var al = alongOf(R), ord = G.recon.concat(G.armour.slice(0, 2), G.rifle, G.support, G.armour.slice(2), G.at, G.hq, G.transport, G.indirect), room = 0, zs = m.zones[T];
    for (var i = 0; i < R.length; i++) if (rectsHave(zs, R[i].x, R[i].z)) room = i;
    var len = al[room] || 60, gap = Math.min(16, len / Math.max(1, ord.length));
    ord.forEach(function (sq, k) {
      var want = Math.max(2, len - 4 - k * gap), i = 0; while (i < R.length - 1 && al[i] < want) i++;
      var a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)];
      P.put(sq, sOf(m, R[i]), tOf(m, R[i]), { face: Math.atan2(b.x - a.x, b.z - a.z), job: 'column', noDig: true, gap: Math.min(9, gap * 0.8) });
    });
  }
  /** A PREPARED DEFENCE OF A TOWN STANDS IN WHAT IT DEFENDS: a rifle section into the house at each objective of its own, the key one
   *  first (and two there when there are eight or more), before anybody is spread along a line. Takes them out of `list`. */
  function onObjectives(game, m, T, list, P, job) {
    var own = m.objectives.filter(function (o) { return o.kind === 'flag' && o.own === T; }), n = Math.min(own.length, Math.max(1, Math.floor(list.length * 0.75)));
    if (!own.length || list.length < 2) return;
    own.sort(function (a, b) { return (b === m.objectives[0]) - (a === m.objectives[0]); });
    if (list.length >= 8) own.splice(1, 0, own[0]);
    own.slice(0, n).forEach(function (o, i) { var sq = list.shift(), p = sq && P.put(sq, sOf(m, o), tOf(m, o) + (i === 1 && own[1] === own[0] ? 12 : 0), { job: job, house: 22, gap: 8, reach: 30, j: { obj: o.i } }); if (sq && !p) { P.missed.pop(); P.miss--; list.push(sq); } });
  }
  function depGarrison(game, m, T, G, P) {
    var k = m.objectives[0], ks = sOf(m, k), kt = tOf(m, k), R = clamp((m.keep ? m.keep.R : 60) * 0.62, 26, 58), ring = G.rifle.slice(), mid = ring.splice(ring.length - Math.max(1, Math.round(ring.length * 0.2)), 9);
    onObjectives(game, m, T, ring, P, 'ring');
    ring.forEach(function (sq, i) { var a = i / ring.length * 6.2832 + Math.PI, s = ks + Math.cos(a) * R, t = kt + Math.sin(a) * R, p = at(m, s, t), c = at(m, ks, kt); P.put(sq, s, t, { job: 'ring', house: 18, face: Math.atan2(p.x - c.x, p.z - c.z) }); });
    G.support.concat(G.at).forEach(function (sq, i, L) { var a = (i + 0.5) / L.length * 6.2832 + Math.PI, s = ks + Math.cos(a) * R * 0.75, t = kt + Math.sin(a) * R * 0.75, p = at(m, s, t), c = at(m, ks, kt); P.put(sq, s, t, { job: 'ring', house: 14, lvl: 0, gap: 8, face: Math.atan2(p.x - c.x, p.z - c.z) }); });
    mid.concat(G.recon).forEach(function (sq, i) { P.put(sq, ks + (i % 2 ? 9 : -9), kt + (i % 3 - 1) * 9, { job: 'keep', house: 22, gap: 8 }); });
    G.armour.forEach(function (sq, i) { P.put(sq, ks + (i % 2 ? 16 : -16), kt + (i - G.armour.length / 2) * 14, { job: 'reserve', gap: 13 }); });
    G.indirect.concat(G.hq, G.transport).forEach(function (sq, i) { P.put(sq, ks + 6, kt + (i % 4 - 1.5) * 9, { job: 'keep', gap: 7 }); });
  }
  function depMeet(game, m, T, G, P) {
    // on the road: the advance guard at the front of the zone, the main body in two columns behind it, guns at the tail
    var dir = P.dir, front = null, k = m.objectives[0], kt = clamp(tOf(m, k), -half() * 0.6, half() * 0.6), own = T === m.at ? 0 : tOf(m, m._fr.cd), mid = own + (kt - own) * 0.35;
    m.zones[T].forEach(function (r) { [[r.x0, r.z0], [r.x1, r.z1], [r.x0, r.z1], [r.x1, r.z0]].forEach(function (c) { var s = sOf(m, { x: c[0], z: c[1] }); if (front == null || (s - front) * dir > 0) front = s; }); });
    var ag = G.recon.concat(G.armour.splice(0, Math.max(G.armour.length ? 1 : 0, Math.round(G.armour.length * 0.35))), G.rifle.splice(0, Math.max(1, Math.round(G.rifle.length * 0.25))));
    spread(ag, Math.min(90, ag.length * 26), function (sq, t) { P.put(sq, front - dir * 10, mid + t, { job: 'advance guard', noDig: true, gap: 13 }); });
    var body = G.rifle.concat(G.support, G.armour, G.at, G.hq, G.indirect, G.transport);
    body.forEach(function (sq, i) { P.put(sq, front - dir * (36 + Math.floor(i / 3) * 17), mid + (i % 3 - 1) * 32, { job: 'main body', noDig: true, gap: 11 }); });
  }
  // How many times the other side's strength an attack of the computer's is brought up to (`Game._deployEchelon`'s rule,
  // by engagement): three to one was the rule for a prepared position, less for a rearguard or men who have just stopped.
  var ODDS = { assault: 2.5, hasty: 1.7, counter: 1.6, breakthrough: 2.7, crossing: 2.4, urban: 2.4, laststand: 2.1, relief: 2.1, breakout: 1.4, delay: 1.7, armour: 1.2 };
  /** THE SECOND ECHELON, by the mission's roles: a computer's side that attacks gets it, from its own order of battle,
   *  section for section; one that defends loses the one the map gave it to attack with. A force somebody chose on the
   *  setup screen is left as it was chosen. Reinforcements stay the player's alone: this is on the field at the start. */
  function echelon(game, T) {
    var m = game.mission122, foe = T === 1 ? 2 : 1, k = m && m.attacker === T ? ODDS[m.type] : 0;
    if (!m || T === game.playerTeam || m.ech && m.ech[T] != null) return 0;
    m.ech = m.ech || {}; m.ech[T] = 0;
    var mine = squadsOf(game, T), chosen = mine.filter(function (sq) { return sq.tmpl; }).length > mine.length / 2;
    // the second wave the MAP gave it (`Game._deployEchelon`: 2.5 to one, whatever the battle) goes first, then the
    // engagement's own: a rearguard of 38 at Arnhem was being chased by 102
    game.units.slice().forEach(function (u) { if (u.team === T && u._echelon) { game.removeUnit(u); m.ech[T]--; } });
    if (!k || (game.waves122 === true && WAVE.RATIO[m.type] && !game.campaign)) return m.ech[T];      // (`waves122`: it comes in waves, see `waves`)
    mine = squadsOf(game, T);
    if (chosen || game._echelon === false) return 0;
    var pa = power(game, T), target = Math.min(power(game, foe) * k, pa * 2.6), n0 = game.units.length, cap = 70 * (game._forceScale || 1), field = 230 * (game._forceScale || 1);
    var src = mine.filter(function (sq) { return !sq.members.some(function (u) { return u.alive && (u.def.towed || u.def.kind === 'artillery'); }); }), z = m.zones[T][0], G = A.grid();
    for (var i = 0; src.length && pa < target - 3 && i < 24 && game.units.length - n0 < cap && game.units.length < field; i++) {
      var s0 = src[i % src.length];
      if (sqPower(s0) > (target - pa) * 1.5 + 2) { if (!src.some(function (q) { return sqPower(q) <= (target - pa) * 1.5 + 2; })) break; continue; }
      var types = s0.members.filter(function (u) { return u.alive; }).map(function (u) { return u.type; }), us = [], gx = wc((z.x0 + z.x1) / 2), gz = wc((z.z0 + z.z1) / 2);
      types.forEach(function (ty) {
        for (var r = 0; r < 60; r++) for (var a = 0; a < Math.max(1, r * 6); a++) {
          var an = a / Math.max(1, r * 6) * 6.2832, x = Math.round(gx + Math.cos(an) * r * 1.6), y = Math.round(gz + Math.sin(an) * r * 1.6);
          if (x < 2 || y < 2 || x > G - 3 || y > G - 3 || !passable(game, x, y) || game.unitAtCell(x, y)) continue;
          var u = game.addUnit(x, y, T, ty); if (u) { u._echelon = true; us.push(u); pa += wt(u); }
          return;
        }
      });
      if (!us.length) continue;
      var sq = new s0.constructor(game, us);
      if (sq.ccInit) sq.ccInit();
      sq.group = s0.group; sq.vet = s0.vet; sq.name = s0.name; sq.platoon = null; sq.platoonName = null; sq.formationName = s0.formationName || null; sq.initial = us.length;
      if (game.squads.indexOf(sq) < 0) game.squads.push(sq);
    }
    m.ech[T] += game.units.length - n0;
    if (game.units.length !== n0 && game._newBattleStamp) game._newBattleStamp();
    return m.ech[T];
  }

  /** A START GROUND THE MAP GIVES TO ONE SECTION BY NAME (`who`, the start of its name, and `face`: read as for a post, `depDefend`), for the side that
   *  attacks: Berlin's assault guns on the quay, over open sights, with the infantry still behind the houses. The section stands in the middle of it, and
   *  nobody else is dealt there. Returns the rectangles that are everybody's. */
  function ownGround(game, m, T, G, P, rs) {
    return rs.filter(function (r) {
      if (!r.who) return true;
      for (var a in G) for (var i = 0; i < G[a].length; i++) if (String(G[a][i].name || '').indexOf(r.who) === 0) {
        var c = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }, o = { job: a === 'armour' ? 'armour' : 'base', noDig: true, gap: a === 'armour' ? 14 : 10 };
        if (r.face != null) o.face = r.face;
        if (r.wait) o.j = { wait: r.wait };
        P.put(G[a].splice(i, 1)[0], sOf(m, c), tOf(m, c), o);
        return false;
      }
      return false;
    });
  }
  /** A CITY MAP'S ZONE IS SEVERAL RECTANGLES round its edge (Cologne: four, from the ring road in the west to the northern
   *  suburbs), and a line laid out along the battle's axis falls outside most of them: 3 of 32 American sections were placed.
   *  Each rectangle takes its share of every arm by its size, and is laid out on its own: riflemen, scouts and the weapons
   *  that shoot them in along the edge that faces the enemy, tanks behind them (on the rectangles with a road first), then
   *  the reserve, the tubes and the headquarters. */
  function depRects(game, m, T, G, P, rs) {
    var foe = { x: 0, z: 0 }, fw = 0;
    (m.zones[T === 1 ? 2 : 1] || []).forEach(function (r) { var w = (r.x1 - r.x0) * (r.z1 - r.z0); foe.x += (r.x0 + r.x1) / 2 * w; foe.z += (r.z0 + r.z1) / 2 * w; fw += w; });
    foe.x /= fw || 1; foe.z /= fw || 1;
    var Q = rs.map(function (r) {
      var road = 0;
      for (var x = r.x0 + 3; x < r.x1; x += 6) for (var z = r.z0 + 3; z < r.z1; z += 6) { var k = kinAt(game, wc(x), wc(z)); if (k === 'road' || k === 'cobble' || k === 'gravel') road++; }
      return { r: r, w: Math.sqrt((r.x1 - r.x0) * (r.z1 - r.z0)), road: road, G: { rifle: [], support: [], at: [], indirect: [], armour: [], recon: [], hq: [], transport: [] }, n: 0 };
    });
    var deal = function (list, k, wt2) { list.forEach(function (sq) { var b = null; Q.forEach(function (q) { var v = (q.G[k].length + 1) / Math.max(0.01, wt2(q)); if (!b || v < b.v) b = { v: v, q: q }; }); b.q.G[k].push(sq); }); };
    for (var k in G) deal(G[k], k, k === 'armour' || k === 'transport' ? function (q) { return q.road > 2 ? q.w : 0.05 * q.w; } : function (q) { return q.w; });
    Q.forEach(function (q) {
      var r = q.r, dx = foe.x - (r.x0 + r.x1) / 2, dz = foe.z - (r.z0 + r.z1) / 2, alongX = Math.abs(dx) > Math.abs(dz), sg = Math.sign(alongX ? dx : dz) || 1, deep = alongX ? r.x1 - r.x0 : r.z1 - r.z0, wide = alongX ? r.z1 - r.z0 : r.x1 - r.x0;
      var nUp = Math.ceil(q.G.rifle.length * 0.67), rows = [q.G.recon.concat(q.G.rifle.slice(0, nUp)), q.G.support.concat(q.G.at), q.G.armour, q.G.rifle.slice(nUp), q.G.hq.concat(q.G.indirect, q.G.transport)].filter(function (l) { return l.length; });
      var per = Math.max(1, Math.floor((wide - 12) / 17)), lines = [];
      rows.forEach(function (l) { for (var i = 0; i < l.length; i += per) lines.push(l.slice(i, i + per)); });
      var step = Math.min(17, (deep - 16) / Math.max(1, lines.length));
      lines.forEach(function (l, j) {
        l.forEach(function (sq, i) {
          var d = 9 + j * step, w = (i + 0.5) / l.length * (wide - 12) + 6, x = alongX ? (sg > 0 ? r.x1 - d : r.x0 + d) : r.x0 + w, z = alongX ? r.z0 + w : (sg > 0 ? r.z1 - d : r.z0 + d), a = G.armour.indexOf(sq) >= 0;
          if (!a) { var l9 = lyingUp(game, m, T, sOf(m, { x: x, z: z }), tOf(m, { x: x, z: z }), 14), q9 = at(m, l9.s, l9.t); x = q9.x; z = q9.z; }
          P.put(sq, sOf(m, { x: x, z: z }), tOf(m, { x: x, z: z }), { job: a ? 'armour' : G.support.indexOf(sq) >= 0 || G.at.indexOf(sq) >= 0 || G.indirect.indexOf(sq) >= 0 ? 'base' : 'assault', noDig: true, gap: a ? 14 : 10, face: alongX ? sg * Math.PI / 2 : sg > 0 ? 0 : Math.PI, reach: 40 });
        });
      });
    });
  }

  /** `Missions122.autoDeploy(game, T)`: side T on the ground by its role's doctrine. Returns the sections placed. */
  function autoDeploy(game, T) {
    var m = game.mission122;
    if (!m || !m.zones[T] || !m.zones[T].length) return 0;
    echelon(game, T);
    var G = byArm(game, T), P = deployer(game, m, T), role = m.roles[T];
    houseUsed = {};
    if (!m._fr) m._fr = frame(game, m.at, m.dt);
    try {
      if (role === 'relieve' && m.pocket) {
        // the garrison of the pocket: the rifle sections with the least transport, a machine gun, up to a third
        var n = Math.max(1, Math.round(G.rifle.length * 0.34)), pk = G.rifle.splice(G.rifle.length - n, n).concat(G.support.length > 1 ? G.support.splice(-1, 1) : []);
        pk.forEach(function (sq, i) { var a = i / pk.length * 6.2832; P.put(sq, sOf(m, m.pocket) + Math.cos(a) * 17, tOf(m, m.pocket) + Math.sin(a) * 24, { part: 'pocket', job: 'pocket', house: 14, gap: 9 }); sq._m122g = true; });
      }
      switch (role) {
        case 'delay': depDelay(game, m, T, G, P); break;
        case 'defend': case 'guard': case 'encircle': case 'screen': depDefend(game, m, T, G, P); break;
        case 'garrison': depGarrison(game, m, T, G, P); break;
        case 'ambush': depAmbush(game, m, T, G, P); break;
        case 'column': depColumn(game, m, T, G, P); break;
        case 'meet': depMeet(game, m, T, G, P); break;
        default: {
          var parts = m.given && m.given[T] ? ownGround(game, m, T, G, P, m.zones[T].filter(function (r) { return r.part !== 'pocket'; })) : [];
          if (parts.length > 1) depRects(game, m, T, G, P, parts); else depAttack(game, m, T, G, P);
        }
      }
      if (P.missed.length) P.sweep();
      // whoever has the move starts dispersed and out of sight (the column of an ambush is on its road, and stays there)
      if (!HOLDS[m.roles[T]] && m.roles[T] !== 'column') { P.spreadN = 0; squadsOf(game, T).forEach(function (sq) { P.spreadN += disperse(game, m, T, sq); }); }
    } finally { houseUsed = null; }
    if (m.rules.kind === 'raid' && T === m.dt) { m.rules.target = null; pickTarget(game, m); }
    m.placed = m.placed || {}; m.placed[T] = { n: P.n, miss: P.miss, houses: P.houses || 0 };
    if (P.finer) m.placed[T].finer = P.finer;                       // (these the walk at elevens left behind)
    if (P.missed.length) {
      m.placed[T].left = P.missed.map(function (sq) { return sq.name || 'a section'; });
      say(game, T, (P.missed.length === 1 ? 'One section has' : P.missed.length + ' sections have') + ' no room in the zone and ' + (P.missed.length === 1 ? 'stays' : 'stay') + ' where ' + (P.missed.length === 1 ? 'it is' : 'they are') + ': ' + m.placed[T].left.slice(0, 3).join(', ') + (P.missed.length > 3 ? '…' : '') + '. Put ' + (P.missed.length === 1 ? 'it' : 'them') + ' down by hand.');
    }
    buildIntel(game, T === 1 ? 2 : 1);
    return P.n;
  }

  // ---------------------------------------------------------------------------
  // INTELLIGENCE — what side T has been told of the enemy, errors and all
  // ---------------------------------------------------------------------------
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function kindOf(sq) {
    var live = (sq.members || []).filter(function (u) { return u.alive; }), n = live.length || 1, veh = 0, gun = 0, mor = 0, mg = 0, at = 0;
    live.forEach(function (u) { var d = u.def || {}; if (d.vehicle) veh++; else if (d.kind === 'atgun') gun++; else if (d.kind === 'mortar' || d.kind === 'artillery') mor++; else if (d.kind === 'hmg') mg++; else if (d.kind === 'rocket') at++; });
    return veh >= n * 0.5 ? 'armour' : gun ? 'gun' : mor ? 'mortar' : mg >= n * 0.4 ? 'mg' : at >= n * 0.5 ? 'at' : 'infantry';
  }
  /** `mission122.intelMarks[T]`: partial intelligence is half of what is there, up to 26 units out, with one or two
   *  marks where there is nothing; full is most of it, close; none is nothing. Its own seeded numbers. */
  function buildIntel(game, T) {
    var m = game.mission122;
    if (!m) return [];
    var foe = T === 1 ? 2 : 1, lv = m.intel[T] || 'none', out = [], seed = ((game.mapDef && game.mapDef.seed) || 7) * 31 + T * 977, R = rng(seed + (game._docStamp | 0));
    var p = lv === 'full' ? 0.85 : lv === 'partial' ? 0.5 : 0, err = lv === 'full' ? 7 : 26, H = half() - 6;
    squadsOf(game, foe).forEach(function (sq) {
      var live = sq.members.filter(function (u) { return u.alive; }), x = 0, z = 0;
      live.forEach(function (u) { x += u.pos.x; z += u.pos.z; });
      x /= live.length; z /= live.length;
      var k = kindOf(sq), roll = R(), a = R() * 6.2832, e = (0.25 + 0.75 * R()) * err, take = p * (k === 'gun' || k === 'armour' ? 1.2 : k === 'mortar' ? 0.6 : 1);
      if (roll > take) return;
      out.push({ x: clamp(x + Math.cos(a) * e, -H, H), z: clamp(z + Math.sin(a) * e, -H, H), kind: k, conf: +(lv === 'full' ? 0.75 + 0.2 * R() : 0.35 + 0.35 * R()).toFixed(2) });
    });
    if (lv === 'partial') {
      var zr = m.zones[foe] || [], n = 1 + (R() > 0.5 ? 1 : 0);
      for (var i = 0; i < n && zr.length; i++) { var r = zr[Math.floor(R() * zr.length)]; out.push({ x: r.x0 + (r.x1 - r.x0) * R(), z: r.z0 + (r.z1 - r.z0) * R(), kind: R() > 0.5 ? 'infantry' : 'mg', conf: +(0.2 + 0.2 * R()).toFixed(2), wrong: true }); }
    }
    m.intelMarks[T] = out;
    return out;
  }

  // ---------------------------------------------------------------------------
  // THE MISSION ON THE GROUND AND ON THE MAP — the player's own only, faint, as the objective rings are: his next
  // positions on a delay, the observation points, the killing ground and its road, the pocket, the target, the way out
  // ---------------------------------------------------------------------------
  function marksOf(m, T) {
    var out = [], role = m.roles[T], W = half() - 8, x0 = m.exits[T];
    if (!role) return out;
    var line = function (s, o) { var a = at(m, s, -W), b = at(m, s, W); a.x = clamp(a.x, -W, W); a.z = clamp(a.z, -W, W); b.x = clamp(b.x, -W, W); b.z = clamp(b.z, -W, W); out.push(Object.assign({ k: 'line', pts: [a, b] }, o)); };
    var W9 = T === m.at && m.st && m.st.wave, g9 = A && A.game; if (W9 && W9.ring && g9 && T === g9.playerTeam && ((g9.battleClock || 0) - W9.ring.t < 90 || atEdge(W9).length)) out.push({ k: 'ring', x: W9.ring.x, z: W9.ring.z, r: 9, name: nth(W9.ring.n) + ' wave' });
    if (role === 'delay' && m.lines) m.lines.forEach(function (l, i) { line(l.s, { name: String(i + 1), dash: i < m.lines.length - 1 }); });
    if (role === 'recon') m.objectives.forEach(function (o, i) { if (o.kind === 'op') out.push({ k: 'ring', x: o.x, z: o.z, r: o.r, name: o.name }); });
    if (role === 'ambush' && m.route && m.kill) out.push({ k: 'line', pts: m.route.slice(m.kill.i0, m.kill.i1 + 1), dash: false, name: 'killing ground' });
    if (role === 'column' && m.route) out.push({ k: 'line', pts: m.route, dash: true });
    if (role === 'relieve' && m.pocket) out.push({ k: 'ring', x: m.pocket.x, z: m.pocket.z, r: m.pocket.r, name: 'the pocket' });
    if ((role === 'raid' || role === 'guard') && m.rules.target) out.push({ k: 'ring', x: m.rules.target.x, z: m.rules.target.z, r: 14, name: m.rules.target.label });
    if (m.tubes && A.game && A.game.tubes122 === true) m.tubes.forEach(function (q, u) { if (u.team !== T && q.at && u.alive && hyp(u.pos.x - q.x, u.pos.z - q.z) < 8) out.push({ k: 'ring', x: q.at.x, z: q.at.z, r: q.err, name: u.def.kind === 'mortar' ? 'mortars' : 'guns' }); });
    if (x0 && role !== 'delay') out.push({ k: 'rect', r: x0, name: role === 'recon' || role === 'raid' ? 'home' : 'the way out' });
    return out;
  }
  function clearMarks(game) {
    var g = game && game._m122Marks;
    if (!g) return;
    if (g.parent) g.parent.remove(g);
    g.children.forEach(function (c) { c.geometry.dispose(); }); if (g.children[0]) g.children[0].material.dispose();
    game._m122Marks = null;
  }
  function drawMarks(game) {
    clearMarks(game);
    var m = game.mission122, TH = window.THREE;
    if (!m || !TH || !game.scene || !game.scene.add || !m.roles[game.playerTeam]) return;
    var list = marksOf(m, game.playerTeam);
    if (!list.length) return;
    // (three.js rolls four of `Math.random` for every object it makes: on the cosmetic stream)
    (A.cosmeticScope || function (f, s, a) { return f.apply(s, a); })(function () {
      var pos = [], idx = [], T0 = game.terrain, w = 0.32;
      var quad = function (a, b) {
        var dx = b.x - a.x, dz = b.z - a.z, L = hyp(dx, dz) || 1, nx = -dz / L * w, nz = dx / L * w, n = pos.length / 3;
        [[a.x + nx, a.z + nz], [a.x - nx, a.z - nz], [b.x + nx, b.z + nz], [b.x - nx, b.z - nz]].forEach(function (p) { pos.push(p[0], T0.heightAt(p[0], p[1]) + 0.16, p[1]); });
        idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      };
      var run = function (pts, dash) {
        var on = 0;
        for (var i = 1; i < pts.length; i++) { var a = pts[i - 1], b = pts[i], L = hyp(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 2.5)); for (var q = 0; q < n; q++) { on++; if (dash && on % 3 === 0) continue; quad({ x: a.x + (b.x - a.x) * q / n, z: a.z + (b.z - a.z) * q / n }, { x: a.x + (b.x - a.x) * (q + 1) / n, z: a.z + (b.z - a.z) * (q + 1) / n }); } }
      };
      list.forEach(function (k) {
        if (k.k === 'line') run(k.pts, k.dash);
        else if (k.k === 'ring') { var p = []; for (var i = 0; i <= 40; i++) p.push({ x: k.x + Math.cos(i / 40 * 6.2832) * k.r, z: k.z + Math.sin(i / 40 * 6.2832) * k.r }); run(p, true); }
        else if (k.k === 'rect') { var r = k.r; run([{ x: r.x0, z: r.z0 }, { x: r.x1, z: r.z0 }, { x: r.x1, z: r.z1 }, { x: r.x0, z: r.z1 }, { x: r.x0, z: r.z0 }], true); }
      });
      var geo = new TH.BufferGeometry();
      geo.setAttribute('position', new TH.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      var mat = new TH.MeshBasicMaterial({ color: 0xd9b36a, transparent: true, opacity: 0.42, depthWrite: false, side: TH.DoubleSide }), mesh = new TH.Mesh(geo, mat), G = new TH.Group();
      mesh.renderOrder = 5; mesh.frustumCulled = false;
      mesh.onBeforeRender = function () { mat.opacity = game.fpv ? 0 : 0.42; };       // in first person the map says it
      G.add(mesh); game.scene.add(G); game._m122Marks = G;
    }, null, []);
  }
  /** `UI._drawMinimap`: the same, on the map. `k` pixels a unit, `H` half the field. */
  function mini(ctx, T, k, H) {
    var m = M();
    if (!m || !m.roles[T]) return;
    var px = function (p) { return [(p.x + H) * k, (p.z + H) * k]; };
    ctx.save();
    ctx.strokeStyle = 'rgba(217,179,106,0.85)'; ctx.fillStyle = '#e6c98d'; ctx.lineWidth = 1; ctx.font = '600 7px sans-serif';
    marksOf(m, T).forEach(function (q) {
      ctx.setLineDash(q.dash === false ? [] : [3, 2]);
      ctx.beginPath();
      var lx, ly;
      if (q.k === 'line') { q.pts.forEach(function (p, i) { var a = px(p); if (i) ctx.lineTo(a[0], a[1]); else ctx.moveTo(a[0], a[1]); }); var e = px(q.pts[q.pts.length >> 1]); lx = e[0] + 3; ly = e[1] - 2; if (q.pts.length === 2) { lx = Math.min(px(q.pts[0])[0], px(q.pts[1])[0]) + 3; ly = px(q.pts[0])[1] - 2; } }
      else if (q.k === 'ring') { var c = px(q); ctx.arc(c[0], c[1], Math.max(3, q.r * k), 0, 6.2832); lx = c[0] + Math.max(3, q.r * k) + 2; ly = c[1] + 2; }
      else { var a0 = px({ x: q.r.x0, z: q.r.z0 }), a1 = px({ x: q.r.x1, z: q.r.z1 }); ctx.rect(a0[0], a0[1], a1[0] - a0[0], a1[1] - a0[1]); lx = a0[0] + 3; ly = a0[1] + 7; }
      ctx.stroke();
      // (an objective's own name is printed beside it: one of ours that would land on it goes above)
      if (q.name) ((A && A.game && A.game.victoryPoints) || []).forEach(function (v) { var b = px(v); if (Math.abs(b[1] - ly + 2) < 8 && Math.abs(b[0] - lx) < 62) ly = b[1] - 9; });
      if (q.name) { ctx.textAlign = lx > 120 ? 'right' : 'left'; ctx.setLineDash([]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(8,10,14,0.9)'; ctx.strokeText(q.name, clamp(lx, 2, 166), clamp(ly, 7, 166)); ctx.fillText(q.name, clamp(lx, 2, 166), clamp(ly, 7, 166)); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(217,179,106,0.85)'; }
    });
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  function use(api) { A = api; return true; }
  function install(api) {
    if (installed) return true;
    use(api);
    injectStyles();
    installed = true;
    return true;
  }

  window.Missions122 = {
    install: install, use: use,
    TYPES: TYPES, byId: BY_ID, ROLE_NAME: ROLE_NAME, HIST: HIST,
    // What the setup screen opens with: the standard battle, no mission; a map drawn to scale (25 Dec, CITY-A) opens with its OWN battle, the one its briefing tells
    // of and the one every judged battle on it was. What the player last fought there goes first either way (`firstMission`, battlesetup.js).
    defaultFor: function (md) { var h = md && md.city122 && md.hist122; return h && BY_ID[h.type] ? { type: h.type, attacker: h.attacker | 0 } : null; },
    ownOf: ownOf, START: START, ASKS: ASKS, HARDER: HARDER, WAVE: WAVE, waveRatio: waveRatio, wavesFor: wavesFor, oddsLine: oddsLine, holdBack: holdBack, askWaves: askWaves, askSiege: askSiege, theirLine: theirLine, isHist: isHist, setup: setup, clear: clear, zoneRects: zoneRects, inZone: inZone, roleOf: roleOf, defends: defends,
    prepare: prepare, briefing: briefing, winLine: winLine, renderRow: renderRow, onSetupClick: onSetupClick, autoDeploy: autoDeploy, echelon: echelon, buildIntel: buildIntel,
    // the commander's hooks and the verdicts (tactical_command.html calls these only while a mission is set)
    shell: shell, LIVE: LIVE, judge: judge, status: status, holds: holds, heldHouse: heldHouse, windowFor: windowFor, spots: spots, going: going, drives: drives, run: run, doctrine: doctrine, objectivesFor: objectivesFor, noDetach: noDetach, noFire: noFire,
    urgencyFloor: urgencyFloor, opensEarly: opensEarly, reset: reset, marksOf: marksOf, drawMarks: drawMarks, mini: mini, fit: fit, power: power,
    // the parts, for the tests
    _spread: { out: spreadOut, halt: atHalt, place: placeApart, K: SPREAD, J: J, gap: keepGap, GAP: GAP }, _startLine: startLine, _comesOn: comesOn, _waveOrder: waveOrder, _atStrength: atStrength, _nextGround: nextGround, _frame: frame, _bandRects: bandRects, _zonesFor: zonesFor, _surrounds: surrounds, _roadRoute: roadRoute, _place: place, _squadsOf: squadsOf, _kindOf: kindOf, _apart: apart, _ownerOf: ownerOf,
  };
})();
