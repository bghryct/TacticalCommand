/* =============================================================================
 * BATTLE SETUP (round 111) — what each side fights with, chosen before every
 * battle.
 * =============================================================================
 *
 * Opened by the player's own ways into a new battle — Play (or Tab) out of the
 * editor, a map off the picker, a new battle size, Reset, ↺ Battle and the
 * banner's Restart — and never by `setMode('play')` itself, which the probes,
 * the tests, the campaign and the Forge all call directly. The campaign keeps
 * its own requisition and never sees this.
 *
 * For each side:
 *   · the ARMY it is built on — the seven with squad templates
 *     (assets/squads.js) — whose presets and batteries it starts from;
 *   · (round 114) ANY OTHER ARMY OF ITS ALLIANCE beside it. The list holds the
 *     whole alliance, an army filter narrows it (All by default), and one
 *     force may draw on all of them: a Sherman beside a T-34 and Tommies. The
 *     line is `ALLIANCES` below, for both sides alike: nothing crosses between
 *     the Allies and the Axis. There are no points here, only MAX_SQUADS a row;
 *   · the MAP'S OWN FORCES (what the map deployed, or what the editor put on
 *     the field), or a list of squad templates — the same atoms the campaign
 *     requisitions — by preset or one at a time;
 *   · FIRE SUPPORT — the FIRE_SUPPORT batteries that army called on, as many
 *     missions of each as asked. The map's grant (`_grantMapSupport`: the
 *     battalion mortars twice, the divisional 105s once or twice) is where it
 *     starts.
 *
 * Squads chosen here land on the MAP'S OWN START LINES, harvested from its
 * `deploy()` with a recording stub as the campaign does (`_deploySquads`): the
 * HQ behind the centre, the rifle squads dealt across the lines, mortars and
 * guns set back, armour on the flanks behind the infantry, all in open order
 * (`spawnSquad`'s `spacing`, two cells a man — round 110's rule for a stock
 * map's deploy).
 *
 * Remembered per map (localStorage, per viewer). Enter starts; Esc keeps the
 * field exactly as it is. The game is paused while the screen is up.
 * ========================================================================== */
(function () {
  'use strict';

  var A = null;              // what the main file hands over (`use` / `install`)
  var installed = false;
  var STORE = 'tc_battleSetup';

  var NATIONS = [
    ['us', 'United States'], ['uk', 'Britain'], ['sov', 'Soviet Union'], ['fr', 'France'],
    ['ger', 'Germany'], ['it', 'Italy'], ['jp', 'Japan'],
  ];
  var NAT_NAME = {};
  NATIONS.forEach(function (n) { NAT_NAME[n[0]] = n[1]; });
  var BLOC = { us: 'allied', uk: 'allied', fr: 'allied', ger: 'axis', it: 'axis', jp: 'axis', sov: 'soviet' };
  // (round 114) WHO MAY FIGHT IN ONE FORCE. `BLOC` above is whose batteries an
  // army calls on, and there the Red Army stands alone; here it is an Ally.
  var ALLIANCES = [
    ['allied', 'Allies', ['us', 'uk', 'sov', 'fr']],
    ['axis', 'Axis', ['ger', 'it', 'jp']],
  ];
  var ALLIANCE = {};
  ALLIANCES.forEach(function (a) { a[2].forEach(function (id) { ALLIANCE[id] = a; }); });
  // the short name on a row of the list and on the army filter
  var TAG = { us: 'US', uk: 'UK', sov: 'USSR', fr: 'FR', ger: 'GER', it: 'ITA', jp: 'JPN' };
  // (round 115) AN ARMY THE TEMPLATES NAME THAT THE TABLES ABOVE DO NOT — a
  // roster added after them — joins the alliance its men fight for (`nationOf`
  // of its first man) under its own code, rather than dropping off this screen
  // unseen. The lists are the templates'; these tables only give them names.
  var armiesSeen = -1;
  function syncArmies() {
    var all = TPL(), ids = Object.keys(all);
    if (ids.length === armiesSeen || !(A && A.nationOf)) return;
    armiesSeen = ids.length;
    ids.forEach(function (id) {
      var t = all[id], nat = t && t.nation;
      if (!nat || ALLIANCE[nat] || !t.men || !t.men.length) return;
      var b = A.nationOf(t.men[0]), al = ALLIANCES[b === 'axis' ? 1 : 0], code = String(nat).toUpperCase();
      al[2].push(nat); ALLIANCE[nat] = al;
      NAT_NAME[nat] = t.nationName || code; TAG[nat] = code.slice(0, 4);
      BLOC[nat] = b === 'axis' || b === 'soviet' ? b : 'allied';
      NATIONS.push([nat, NAT_NAME[nat]]);
    });
  }
  // FIRE_SUPPORT marks a battery 'us', 'ger' or 'both'. The Commonwealth and
  // the French called on the allied list, Italy and Japan on the German one; the Red
  // Army's own — the 120 mm mortar, the guns, the rockets — are the 'both' rows.
  var FS_NATION = { allied: 'us', axis: 'ger', soviet: null };
  // the battalion mortars every side has, as `Game._grantMapSupport` gives them
  var MORTAR = { allied: 'fs_mortar81', axis: 'fs_mortar8cm', soviet: 'fs_mortar120' };

  var CATS = [
    ['command', 'Headquarters'], ['rifle', 'Infantry'], ['mg', 'Machine guns'], ['at', 'Anti-tank teams'],
    ['recon', 'Reconnaissance'], ['mortar', 'Mortars'], ['atgun', 'Anti-tank guns'], ['arty', 'Artillery'],
    ['transport', 'Transport'], ['armour', 'Armour'],
  ];
  var CAT_NAME = {}, CAT_ORDER = {};
  CATS.forEach(function (c, i) { CAT_NAME[c[0]] = c[1]; CAT_ORDER[c[0]] = i; });
  // Templates rarer than this (`w`, how common the type was — the paper
  // panzers are 0.1) wait behind "more" so the common choices are on screen.
  var COMMON_W = 0.5;
  var MAX_SQUADS = 40, MAX_MISSIONS = 20;

  var PRESETS = [
    // (round 118, `game.snipers118`) the owner: snipers never showed up — no preset had one. A pair (the shot and
    // his observer) in the platoon and the company, each army's own where it has one (`baseOf` 'sniper').
    { id: 'platoon', name: 'Rifle platoon', note: 'An HQ, three rifle squads, a machine gun, a mortar, an anti-tank team and a sniper pair.',
      parts: [['command', 1], ['rifle', 3], ['mg', 1], ['mortar', 1], ['at', 1], ['recon', 1, 'sniper', 'r118']] },
    { id: 'company', name: 'Rifle company', note: 'An HQ, six rifle squads, two machine guns, two mortars, two anti-tank teams, scouts and a sniper pair.',
      parts: [['command', 1], ['rifle', 6], ['mg', 2], ['mortar', 2], ['at', 2], ['recon', 1, 'foot'], ['recon', 1, 'sniper', 'r118']] },
    { id: 'combined', name: 'Combined arms', note: 'A rifle platoon with an anti-tank gun and two tanks.',
      parts: [['command', 1], ['rifle', 3], ['mg', 1], ['mortar', 1], ['at', 1], ['atgun', 1], ['armour', 2]] },
    { id: 'armour', name: 'Armoured', note: 'Five tanks, two rifle squads to clear the hedges and a scout car.',
      parts: [['command', 1], ['rifle', 2], ['armour', 5], ['recon', 1, 'veh']] },
  ];

  // ---------------------------------------------------------------------------
  // THE PLANNING — no DOM, so tools/test_round111.js can run it in node.
  // ---------------------------------------------------------------------------
  function TPL() { return (window.Squads && window.Squads.TEMPLATES) || {}; }
  function DEF(t) { return (A && A.UNIT_DEFS && A.UNIT_DEFS[t]) || null; }
  function isVeh(t) { var d = DEF(t); return !!(d && d.vehicle); }
  function isGun(t) { var d = DEF(t); return !!(d && !d.vehicle && (d.kind === 'atgun' || d.kind === 'artillery')); }
  function clampI(v, a, b) { v = Math.round(+v || 0); return v < a ? a : v > b ? b : v; }

  /** The army a unit id belongs to, by the prefix every id is spelled with;
   *  the unprefixed ones (sherman, stug, mg42…) by `nationOf`. */
  function armyOf(type) {
    var t = String(type || '');
    if (/^us/.test(t)) return 'us';
    if (/^uk/.test(t)) return 'uk';      // not 'br' — that is the Brummbär
    if (/^ger/.test(t)) return 'ger';
    if (/^sov/.test(t)) return 'sov';
    if (/^fr/.test(t)) return 'fr';
    if (/^it/.test(t)) return 'it';
    if (/^jp/.test(t)) return 'jp';
    var n = A && A.nationOf ? A.nationOf(t) : 'allied';
    return n === 'axis' ? 'ger' : n === 'soviet' ? 'sov' : n === 'allied' ? 'us' : null;
  }
  /** The army most of a side's men belong to. */
  function sideArmy(units, team) {
    var tally = {}, best = null, bn = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== team) continue;
      var a = armyOf(u.type);
      if (!a) continue;
      tally[a] = (tally[a] || 0) + 1;
      if (tally[a] > bn) { bn = tally[a]; best = a; }
    }
    return best;
  }
  /** (round 122) The squads written for the establishments (`toe: 1`, assets/squads.js) are the formations' own:
   *  with `game.toe122` off this screen does not know them, and nothing it guesses is ever one of them. */
  function toeOn() { var g = root118(); return !!(g && g.toe122 === true); }
  /** The day and front the lists keep to ({ date, front }), or null for no limits. Set by the screen. */
  var DAY = null;
  function ofTheDay(id) { return !DAY || !toeOn() || !window.Toe122 || window.Toe122.existed(id, DAY.date, DAY.front); }
  /** An army's templates: by arm, the commonest first. */
  function templatesOf(nation) {
    var all = TPL(), out = [], toe = toeOn();
    for (var k in all) if (all[k].nation === nation && (toe || !all[k].toe)) out.push(all[k]);
    var hq = function (t) { return /_hq$/.test(t.id) ? 0 : 1; };   // the company HQ heads its arm
    out.sort(function (a, b) {
      return (CAT_ORDER[a.cat] - CAT_ORDER[b.cat]) || (hq(a) - hq(b)) || (b.w - a.w) || (a.rp - b.rp) || (a.id < b.id ? -1 : 1);
    });
    return out;
  }
  /** (round 114) An army and the others of its alliance, it first. */
  function comrades(nation) {
    var al = ALLIANCE[nation];
    return al ? [nation].concat(al[2].filter(function (a) { return a !== nation; })) : [nation];
  }
  /** Can these two armies stand in one force? */
  function sameSide(a, b) { return !!ALLIANCE[a] && ALLIANCE[a] === ALLIANCE[b]; }
  /** What a side's list holds: the whole alliance, its lead army's rows first
   *  in each arm, or the one army `view` names. A view across the line is not
   *  a view: it gets the alliance. */
  function rosterOf(nation, view) {
    if (sameSide(nation, view)) return templatesOf(view);
    var out = [];
    comrades(nation).forEach(function (a) { out = out.concat(templatesOf(a)); });
    return out;
  }
  /** Squads of each army in a set of template counts. */
  function perArmy(counts) {
    var all = TPL(), o = {};
    for (var id in (counts || {})) {
      var t = all[id], n = counts[id] | 0;
      if (t && n > 0) o[t.nation] = (o[t.nation] || 0) + n;
    }
    return o;
  }
  /** The commonest template of an arm — what a preset means by "a rifle
   *  squad". The headquarters is the `_hq` one, not the observer or the aid
   *  post; `want` picks a recon car ('veh') or men on foot ('foot'), or (round 118) a sniper pair ('sniper'):
   *  the one whose shot is of the army's own kit first — the Scharfschütze with the Kar 98k, not the German
   *  template that borrowed the American sniper. */
  function baseOf(nation, cat, want) {
    var best = null, bestOwn = 0, all = TPL();
    for (var k in all) {
      var t = all[k];
      if (t.nation !== nation || t.cat !== cat || t.toe || !ofTheDay(k)) continue;
      if (cat === 'command' && !/_hq$/.test(k)) continue;
      if (want === 'veh' && !isVeh(t.men[0])) continue;
      if (want === 'foot' && isVeh(t.men[0])) continue;
      if (want === 'sniper') { var d0 = DEF(t.men[0]); if (!d0 || d0.kind !== 'sniper') continue; }
      var own = want === 'sniper' && armyOf(t.men[0]) === nation ? 1 : 0;
      if (best && own < bestOwn) continue;
      // a tie goes to the dearer — the armoured car, not the jeep, scouts for tanks
      if (!best || own > bestOwn || t.w > best.w || (t.w === best.w && (t.rp > best.rp || (t.rp === best.rp && t.id < best.id)))) { best = t; bestOwn = own; }
    }
    return best ? best.id : null;
  }
  function preset(nation, id) {
    var c = {};
    for (var i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id !== id) continue;
      PRESETS[i].parts.forEach(function (p) {
        if (p[3] === 'r118' && root118() && root118().snipers118 === false) return;   // (round 118) OFF: the old presets
        var t = baseOf(nation, p[0], p[2]);
        if (t) c[t] = (c[t] || 0) + p[1];
      });
    }
    return c;
  }
  /** THE MAP'S FORCE, IN TEMPLATES — where the counts start when the player
   *  begins to change a side that was the map's own, so "two more tanks" is
   *  two more than the map had rather than two on an empty field. Each
   *  template has a KEY man, the first who is not a plain rifle-squad man: the
   *  officer of an HQ, the gun of a gun team, the hull of a tank. Each key man
   *  on the field is one of the commonest template he keys, which takes its
   *  bearers out of the pool; what is left of the riflemen is rifle squads. */
  function approxOne(units, team, nation) {
    var all = TPL(), list = templatesOf(nation).filter(function (t) { return !t.toe; }), counts = {}, pool = {};
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (u.alive && u.team === team) pool[u.type] = (pool[u.type] || 0) + 1;
    }
    var rifle = baseOf(nation, 'rifle'), rifleMen = {};
    if (rifle) all[rifle].men.forEach(function (m) { rifleMen[m] = true; });
    var byKey = {};
    list.forEach(function (t) {
      if (t.id === rifle) return;
      var key = null;
      for (var j = 0; j < t.men.length; j++) if (!rifleMen[t.men[j]]) { key = t.men[j]; break; }
      if (!key) return;
      var o = byKey[key];
      if (!o || CAT_ORDER[t.cat] < CAT_ORDER[o.cat] || (t.cat === o.cat && t.w > o.w)) byKey[key] = t;
    });
    // headquarters first, so the HQ's own aid man is not counted a second time
    // as an aid post of his own
    var keys = Object.keys(pool).filter(function (k) { return byKey[k]; });
    keys.sort(function (a, b) { return CAT_ORDER[byKey[a].cat] - CAT_ORDER[byKey[b].cat]; });
    keys.forEach(function (type) {
      if (!(pool[type] > 0)) return;
      var t = byKey[type];
      var per = t.men.filter(function (m) { return m === type; }).length || 1;
      var n = Math.max(1, Math.round(pool[type] / per));
      counts[t.id] = (counts[t.id] || 0) + n;
      for (var j = 0; j < n; j++) t.men.forEach(function (m) { if (m !== type && pool[m] > 0) pool[m]--; });
      pool[type] = 0;
    });
    if (rifle) {
      var left = 0;
      for (var k in pool) if (rifleMen[k]) left += pool[k];
      var size = all[rifle].men.length, nR = Math.round(left / size);
      if (!nR && left >= Math.ceil(size / 3)) nR = 1;
      if (nR) counts[rifle] = (counts[rifle] || 0) + nR;
    }
    return counts;
  }
  /** (round 114) …and the same of a side that mixes armies, as a few maps' do:
   *  each man goes to the army of the alliance that fields him, the lead army
   *  first, so a British Firefly on an American map stays when the player
   *  starts to change that side. */
  function approx(units, team, nation) {
    var order = comrades(nation), home = {}, parts = {}, out = {}, i, a, id;
    for (i = order.length - 1; i >= 0; i--) {   // last write wins: the lead army last
      templatesOf(order[i]).forEach(function (t) { if (!t.toe) t.men.forEach(function (m) { home[m] = t.nation; }); });
    }
    for (i = 0; i < units.length; i++) {
      if (units[i].team !== team) continue;
      a = home[units[i].type] || nation;
      (parts[a] || (parts[a] = [])).push(units[i]);
    }
    for (a in parts) {
      var c = approxOne(parts[a], team, a);
      for (id in c) out[id] = (out[id] || 0) + c[id];
    }
    return out;
  }
  /** Squads, men, guns and vehicles in a set of template counts. */
  function counted(counts) {
    var o = { squads: 0, men: 0, guns: 0, vehicles: 0 }, all = TPL();
    for (var id in counts) {
      var n = counts[id] | 0, t = all[id];
      if (n <= 0 || !t) continue;
      o.squads += n;
      t.men.forEach(function (m) { if (isVeh(m)) o.vehicles += n; else if (isGun(m)) o.guns += n; else o.men += n; });
    }
    return o;
  }
  /** …and the same of what a side has on the field. */
  function onField(units, team) {
    var o = { men: 0, guns: 0, vehicles: 0, types: {} };
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (!u.alive || u.team !== team) continue;
      if (isVeh(u.type)) o.vehicles++; else if (isGun(u.type)) o.guns++; else o.men++;
      o.types[u.type] = (o.types[u.type] || 0) + 1;
    }
    return o;
  }
  /** The batteries an army called on, and (round 114) with `counts`, those of
   *  every other army with men in the force: a Soviet force with a Sherman in
   *  it has somebody to ask for the American guns. */
  function supportFor(nation, counts) {
    var FS = (A && A.FIRE_SUPPORT) || {}, who = perArmy(counts), own = {}, out = [];
    who[nation] = 1;
    for (var a in who) { var o = FS_NATION[BLOC[a] || 'allied']; if (o) own[o] = true; }
    for (var k in FS) { var n = FS[k].nation; if (n === 'both' || own[n]) out.push(k); }
    // (round 122) …and what those armies had by then: no napalm before July 1944, no 120 mm mortars for an American
    if (DAY && toeOn() && window.Toe122) out = out.filter(function (k) { return window.Toe122.fireOk(k, Object.keys(who), DAY.date, DAY.front); });
    return out;
  }
  /** What `_grantMapSupport` would give this army. */
  function defaultSupport(nation, defending) {
    var o = {}, m = MORTAR[BLOC[nation] || 'allied'];
    if (m) o[m] = 2;
    o.fs_arty105 = defending ? 1 : 2;
    return o;
  }
  /** A side's missions carried over to another army: what it can still call
   *  is kept, and its battalion mortars become the new army's. */
  function adaptSupport(sup, nation, counts) {
    var ok = {}, out = {};
    supportFor(nation, counts).forEach(function (k) { ok[k] = true; });
    var mort = MORTAR[BLOC[nation] || 'allied'];
    for (var k in sup) {
      var n = sup[k] | 0;
      if (n <= 0) continue;
      var to = ok[k] ? k : (/^fs_mortar(81|8cm)$/.test(k) ? mort : null);
      if (to) out[to] = Math.max(out[to] || 0, n);
    }
    return out;
  }
  /** Where a map puts each side: its own `deploy()` run with a recording stub,
   *  as the campaign harvests it (`_deploySquads`). */
  function harvestZones(mapDef, G) {
    var zones = {};
    if (!mapDef || typeof mapDef.deploy !== 'function') return zones;
    try {
      mapDef.deploy({
        gx: function (f) { return Math.round(G * f); },
        deploy: function (cx, cz, team, list) {
          (zones[team] || (zones[team] = [])).push({ cx: cx, cz: cz, w: (list && list.length) || 1 });
        },
      });
    } catch (e) { return {}; }
    return zones;
  }
  /** A side's start lines read off its men when the map has none to give (an
   *  imported field): up to three, left to right, or a line across its half. */
  function fieldZones(units, team, G) {
    var pts = [];
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (u.alive && u.team === team && u.pos) pts.push({ x: A.worldToCell(u.pos.x), z: A.worldToCell(u.pos.z) });
    }
    if (!pts.length) {
      var zz = Math.round(G * (team === 1 ? 0.85 : team === 2 ? 0.15 : 0.5));
      return [0.3, 0.5, 0.7].map(function (f) { return { cx: Math.round(G * f), cz: zz, w: 1 }; });
    }
    pts.sort(function (a, b) { return a.x - b.x; });
    var k = Math.min(3, Math.max(1, Math.round(pts.length / 6))), out = [];
    for (var g = 0; g < k; g++) {
      var part = pts.slice(Math.floor(g * pts.length / k), Math.floor((g + 1) * pts.length / k));
      if (!part.length) continue;
      var cx = 0, cz = 0;
      part.forEach(function (p) { cx += p.x; cz += p.z; });
      out.push({ cx: Math.round(cx / part.length), cz: Math.round(cz / part.length), w: part.length });
    }
    return out;
  }
  function centroid(zs) {
    var x = 0, z = 0;
    zs.forEach(function (q) { x += q.cx; z += q.cz; });
    return { x: x / zs.length, z: z / zs.length };
  }
  /** The way a side faces: from its lines toward the enemy's. */
  function facing(own, foe, team) {
    var dx = foe.x - own.x, dz = foe.z - own.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 1) return { x: 0, z: team === 2 ? 1 : -1 };
    return { x: dx / d, z: dz / d };
  }
  /** Template counts as one squad per entry, by arm. */
  function expand(counts) {
    var all = TPL(), list = [];
    Object.keys(counts).sort().forEach(function (id) {
      var t = all[id], n = counts[id] | 0;
      for (var i = 0; i < n && t; i++) list.push({ id: id, cat: t.cat, veh: isVeh(t.men[0]) });
    });
    list.sort(function (a, b) { return CAT_ORDER[a.cat] - CAT_ORDER[b.cat]; });
    return list;
  }
  var LANE = 10, ROW = 8;          // cells between squads abreast, and between rows
  function roleOf(s) {
    if (s.cat === 'command') return 'hq';
    if (s.cat === 'mortar' || s.cat === 'arty' || s.cat === 'atgun') return 'sup';
    if (s.cat === 'transport') return 'trn';
    if (s.cat === 'armour' || s.veh) return 'arm';
    return 'inf';
  }
  /** WHERE EACH SQUAD STANDS. The start lines are taken left to right across
   *  the side's front. Rifle squads, machine guns, bazookas and scouts are
   *  dealt across them from the centre outwards, three abreast LANE apart and
   *  rows ROW deep; the HQ stands behind the centre of the middle line; the
   *  mortars and guns behind the infantry; the armour on the flanks behind
   *  them; transport at the back. A line whose block would run off the map is
   *  moved forward until it fits. Returns [{id, x, z, platoon}] in cells. */
  function layout(list, zones, fwd, G) {
    var px = -fwd.z, pz = fwd.x;   // left to right across the front
    var zs = zones.map(function (z) { return { cx: z.cx, cz: z.cz }; });
    zs.sort(function (a, b) { return (a.cx * px + a.cz * pz) - (b.cx * px + b.cz * pz); });
    var nz = zs.length, mid = (nz - 1) >> 1, ord = [mid];
    for (var d = 1; ord.length < nz; d++) { if (mid + d < nz) ord.push(mid + d); if (mid - d >= 0) ord.push(mid - d); }
    var inf = [], sup = [], arm = [], trn = [];
    for (var i = 0; i < nz; i++) { inf.push([]); sup.push([]); arm.push([]); trn.push([]); }
    var hq = [], ci = 0, si = 0, ai = 0, ti = 0;
    list.forEach(function (s) {
      var r = roleOf(s);
      if (r === 'hq') hq.push(s);
      else if (r === 'inf') inf[ord[ci++ % nz]].push(s);
      else if (r === 'sup') sup[ord[si++ % nz]].push(s);
      else if (r === 'arm') arm[ord[ai++ % nz]].push(s);
      else trn[ord[ti++ % nz]].push(s);
    });
    // the HQ goes in behind the first rank of the middle line
    for (i = 0; i < hq.length; i++) inf[mid].splice(Math.min(3 + i, inf[mid].length), 0, hq[i]);
    var out = [];
    for (var zi = 0; zi < nz; zi++) {
      var z = zs[zi], spots = [];
      inf[zi].forEach(function (s, k) {
        var row = Math.floor(k / 3), c = k % 3;
        spots.push({ s: s, lat: (c === 0 ? 0 : c === 1 ? 1 : -1) * LANE, back: row * ROW, pl: roleOf(s) === 'hq' ? null : zi });
      });
      var deep = Math.ceil(inf[zi].length / 3) * ROW + 4;
      sup[zi].forEach(function (s, k) { spots.push({ s: s, lat: (k % 2 ? 5 : -5), back: deep + Math.floor(k / 2) * 7, pl: null }); });
      arm[zi].forEach(function (s, k) { spots.push({ s: s, lat: (k % 2 ? -1 : 1) * (LANE + 4), back: deep + Math.floor(k / 2) * 9, pl: null }); });
      var tb = deep + Math.max(Math.ceil(sup[zi].length / 2) * 7, Math.ceil(arm[zi].length / 2) * 9) + 4;
      trn[zi].forEach(function (s, k) { spots.push({ s: s, lat: (k % 2 ? -1 : 1) * (LANE * 2), back: tb + Math.floor(k / 2) * 8, pl: null }); });
      if (!spots.length) continue;
      // room behind the line, to the map's edge, along the way it faces back
      var need = 0;
      spots.forEach(function (p) { need = Math.max(need, p.back); });
      var room = Infinity;
      if (fwd.x > 1e-6) room = Math.min(room, (z.cx - 3) / fwd.x); else if (fwd.x < -1e-6) room = Math.min(room, (G - 4 - z.cx) / -fwd.x);
      if (fwd.z > 1e-6) room = Math.min(room, (z.cz - 3) / fwd.z); else if (fwd.z < -1e-6) room = Math.min(room, (G - 4 - z.cz) / -fwd.z);
      var shift = need > room ? Math.min(need - room, Math.round(G * 0.12)) : 0;
      spots.forEach(function (p) {
        var x = Math.round(z.cx + px * p.lat - fwd.x * (p.back - shift));
        var zz = Math.round(z.cz + pz * p.lat - fwd.z * (p.back - shift));
        out.push({ id: p.s.id, x: Math.max(3, Math.min(G - 4, x)), z: Math.max(3, Math.min(G - 4, zz)), platoon: p.pl });
      });
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // (round 122) THE MISSION AND THE DEPLOYMENT PHASE — other modules' parts of
  // the way into a battle (.claude/wip122/DESIGN.md). Each is asked for only
  // where it is loaded and switched on; without them this is round 121's setup.
  // ---------------------------------------------------------------------------
  /** Missions122 (assets/missions122.js), when `game.missions122` is on. */
  function missionsOf(g) {
    var M = window.Missions122;
    return M && typeof M.setup === 'function' && g && g.missions122 === true ? M : null;
  }
  /** The mission of this battle, built before the forces are laid: its zones
   *  are where they are laid. A module that throws leaves today's battle. */
  function setMission(g, st) {
    var M = missionsOf(g);
    if (!M || !st || !st.mission) return null;
    try { M.setup(g, st.mission); } catch (e) { console.warn('[BattleSetup] mission setup failed:', e); g.mission122 = null; }
    return g.mission122 || null;
  }
  /** A side's deployment zone in cells, or null where no mission gives one. */
  function zoneCells(g, T, G) {
    var M = missionsOf(g), rs = null;
    if (!M || !g.mission122 || !M.zoneRects) return null;
    try { rs = M.zoneRects(T); } catch (e) { return null; }
    if (!rs || !rs.length) return null;
    return rs.map(function (r) {
      var x0 = A.worldToCell(Math.min(r.x0, r.x1)), x1 = A.worldToCell(Math.max(r.x0, r.x1));
      var z0 = A.worldToCell(Math.min(r.z0, r.z1)), z1 = A.worldToCell(Math.max(r.z0, r.z1));
      return { x0: Math.max(2, x0), z0: Math.max(2, z0), x1: Math.min(G - 3, x1), z1: Math.min(G - 3, z1), prep: !!r.prep };
    }).filter(function (r) { return r.x1 - r.x0 >= 4 && r.z1 - r.z0 >= 4; });
  }
  function inCells(rects, x, z) {
    for (var i = 0; i < rects.length; i++) { var r = rects[i]; if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return true; }
    return false;
  }
  /** Start lines across a zone: three over a broad one, one over a narrow one,
   *  near its forward edge, so the rows behind them are still inside it. */
  function zoneLines(rects, fwd) {
    var out = [], px = -fwd.z, pz = fwd.x;
    rects.forEach(function (r) {
      var cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, hw = (r.x1 - r.x0) / 2, hd = (r.z1 - r.z0) / 2;
      var wide = Math.abs(px) * hw + Math.abs(pz) * hd, deep = Math.abs(fwd.x) * hw + Math.abs(fwd.z) * hd;
      var up = Math.max(0, deep - 6), n = rects.length === 1 && wide >= 36 ? 3 : wide >= 60 ? 2 : 1;
      for (var i = 0; i < n; i++) {
        var lat = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * wide * (n === 3 ? 0.62 : 0.5);
        out.push({ cx: Math.round(cx + px * lat + fwd.x * up), cz: Math.round(cz + pz * lat + fwd.z * up), w: 1 });
      }
    });
    return out;
  }
  /** Every squad on ground it can stand on: inside the zone if there is one,
   *  dry, passable, and not on top of a squad already put down. The nearest
   *  such place to where the plan wants it. */
  // WHERE A HULL CAN STAND. A ruin's floor is passable, to men; a half-track set down on it stood in somebody's kitchen.
  // `tight` 0: nothing built in the eight cells round it; 1: off every building's floor and clear ahead and behind, as in
  // a street a cell or two wide; 2: off the floor.
  function hullRoom(g, x, z, G, tight, fwd) {
    var S = g.structures, B = S && S.bid, M = S && S.mask;
    var floor = function (a, c) { return a < 0 || c < 0 || a >= G || c >= G || !!(g._house117 ? g._house117(a, c) : B && B[c * G + a]); };
    if (floor(x, z)) return false;
    if (tight >= 2) return true;
    if (tight === 1) { var ex = fwd && Math.abs(fwd.x) > Math.abs(fwd.z) ? 1 : 0, ez = 1 - ex; return !floor(x + ex, z + ez) && !floor(x - ex, z - ez); }
    for (var c = z - 1; c <= z + 1; c++) for (var a = x - 1; a <= x + 1; a++) if (floor(a, c) || (M && M[c * G + a])) return false;
    return true;
  }
  /** Does it need that room: a vehicle, or a gun on its wheels? */
  function isHull(t) { var d = DEF(t); return !!(d && (d.vehicle || d.towed)); }
  /** `spawnSquad`'s `clear` for a side: men anywhere in the zone, hulls where they fit. */
  /** (round 122) OPEN GROUND ONLY, with formations. A cell in a sealed yard or a closed ruin is passable, and nobody who stands there can leave it: three of the player's
   *  ten squads at Remagen, a machine gun at Pegasus Bridge. By the deployment phase's own flood on foot (`Deploy122.openGround`); a piece of ground is open from a
   *  twentieth of the largest on (two banks without a bridge are both open). null: not asked. */
  var PIECES = new WeakMap();
  function openAt(g, G) {
    var D = window.Deploy122, C = g.toe122 === true && D && D.openGround ? D.openGround(g) : null, n, i, k = 0;
    if (!C || !C.id || C.id.length !== G * G) return null;
    n = PIECES.get(C);
    if (!n) {
      for (i = 0; i < C.id.length; i++) if (C.id[i] > k) k = C.id[i];
      n = new Int32Array(k + 1);
      for (i = 0; i < C.id.length; i++) n[C.id[i]]++;
      PIECES.set(C, n);
    }
    return function (x, z) { var p = C.id[z * G + x]; return p > 0 && n[p] >= C.n / 20; };
  }
  function clearFor(g, rects, G, fwd) {
    var open = openAt(g, G);
    return function (x, z, type, tight) { return x > 1 && z > 1 && x < G - 2 && z < G - 2 && (!open || open(x, z)) && (!rects || inCells(rects, x, z)) && (!isHull(type) || hullRoom(g, x, z, G, tight, fwd)); };
  }
  function settle(g, spots, rects, G, fwd) {
    var pf = g.pathfinder, T = g.terrain, W = A.waterType == null ? -1 : A.waterType, taken = [], hull = false, tight = 0, open = openAt(g, G);
    var good = function (x, z, gap) {
      if (hull && !hullRoom(g, x, z, G, tight, fwd)) return false;
      if (x < 2 || z < 2 || x > G - 3 || z > G - 3) return false;
      if (open && !open(x, z)) return false;
      if (rects && !inCells(rects, x, z)) return false;
      if (pf && pf.passable && !pf.passable(x, z)) return false;
      if (W >= 0 && T && T.type && T.type[z * G + x] === W) return false;
      for (var i = 0; i < taken.length; i++) { var dx = taken[i].x - x, dz = taken[i].z - z; if (dx * dx + dz * dz < gap * gap) return false; }
      return true;
    };
    spots.forEach(function (s) {
      var best = null;
      hull = !!s.hull;
      for (var pass = 0; pass < 3 && !best; pass++) {
        tight = pass;
        var gap = pass === 0 ? 6 : pass === 1 ? 4 : 0, far = pass === 2 ? G : 60;
        for (var r = 0; r <= far && !best; r += 2) {
          var n = r === 0 ? 1 : Math.max(8, Math.round(r * 1.6));
          for (var k = 0; k < n; k++) {
            var a = k / n * 6.283185, x = Math.round(s.x + Math.cos(a) * r), z = Math.round(s.z + Math.sin(a) * r);
            if (good(x, z, gap)) { best = { x: x, z: z }; break; }
          }
        }
      }
      if (best) { s.x = best.x; s.z = best.z; }
      taken.push({ x: s.x, z: s.z });
    });
    return spots;
  }
  /** Is anything of round 122 in play, so the squads need their platoons? */
  function organised122(g) {
    return !!(window.Toe122 && g && (g.toe122 === true || g.mission122 || typeof window.BattleSetup.onFinish === 'function'));
  }

  // ---------------------------------------------------------------------------
  // APPLYING A PLAN — on the Game
  // ---------------------------------------------------------------------------
  /** (round 122) A side about to be replaced loses its squads first: men taken off
   *  the field one at a time each left a squad whose leader had "gone down", and
   *  the player was told so of soldiers who had only been swapped for others. */
  function dissolve(g, T) {
    for (var i = (g.squads || []).length - 1; i >= 0; i--) {
      var sq = g.squads[i], m = sq.members || [];
      if (!m.length || m[0].team !== T) continue;
      m.forEach(function (u) { u.squad = null; if (u._squadRing) u._squadRing.visible = false; });
      sq.members = []; sq.leader = null;
      g.squads.splice(i, 1);
    }
  }
  /** (round 122) Where side T's enemy stands, in cells, when T chooses its start line: where this plan has just laid him (`at`, by squads); else where the map's own men
   *  stood (kept by `ownOdds`: on a restart the last battle's force is on the field, and the choice would not be the one of the first time); else whoever is there. */
  function foesOf(g, T, at) {
    var e = T === 1 ? 2 : 1, own = g._own122, out = [];
    if (at && at[e]) return at[e];
    if (own && own.men && own.map === (g.mapDef && g.mapDef.name)) return own.men[e];
    (g.units || []).forEach(function (u) { if (u.alive && u.team > 0 && u.team !== T && u.pos) out.push({ cx: A.worldToCell(u.pos.x), cz: A.worldToCell(u.pos.z) }); });
    return out;
  }
  /** (round 122) A FORMATION ON THE FIELD (assets/toe122.js): its platoons on
   *  the start lines or in the mission's zone, each squad with its platoon, its
   *  company and a name an order can remember (`uid`), at the strength and
   *  quality chosen. Returns how many squads stood up; 0 leaves the side alone. */
  function layFormation(g, s, T, lines, fwd, rects, G, plan, line, way, at) {
    // where the enemy stands, in cells, and how far off the map's own men stood: a standard battle only, a mission has its zones
    var foes = g.mission122 ? [] : foesOf(g, T, at), own = g._own122;
    var X = window.Toe122, when = plan.when || X.whenOf(g.mapDef), c = X.clean(s.toe, when, plan.all), all = TPL();
    if (!c) return 0;
    var groups = X.build(c, when, plan.all).filter(function (gr) { return gr.squads.some(function (q) { return q.on; }); });
    if (!groups.length) return 0;
    var spots = X.lay(groups, lines, fwd, G, line ? { line: line, way: way } : foes.length ? { at: foes, gap: own ? own.gap : 0 } : null), clear = clearFor(g, rects, G, fwd);
    spots.forEach(function (p) { p.hull = p.s.men.some(isHull); });
    settle(g, spots, rects, G, fwd);
    if (at) at[T] = spots.map(function (p) { return { cx: p.x, cz: p.z }; });
    var co = X.companyName(X.FORMATIONS[c.id], c), n = 0;
    dissolve(g, T);
    for (var i = g.units.length - 1; i >= 0; i--) if (g.units[i].team === T) g.removeUnit(g.units[i]);
    // in the order they are commanded, so the order of battle reads the same way
    var at = function (p) { return groups.indexOf(p.g) * 1000 + p.g.squads.indexOf(p.s); };
    spots.sort(function (a, b) { return at(a) - at(b); });
    spots.forEach(function (p) {
      var gi = groups.indexOf(p.g), q = p.s;
      var sq = g.spawnSquad(q.t, T, p.x, p.z, {
        spacing: q.veh ? 6 : 2, clear: clear, men: q.men, vet: q.vet, name: q.name, initial: q.full,
        platoon: gi, platoonName: p.g.name, uid: 'T' + T + '-' + gi + '-' + (p.g.squads.indexOf(q) + 1),
      });
      if (!sq) return;
      sq.formationName = co;
      sq.arm122 = all[q.t] && all[q.t].cat === 'command' ? 'hq' : p.g.arm;
      if (p.g.wave && !g.mission122) sq.members.forEach(function (u) { u._echelon = true; });   // it waits for the first (`_aiObjectives`, (0)); a mission has its own order of attack
      n++;
    });
    return n;
  }
  /** (round 122) How far apart the two sides stand, in cells: `near` the nearest pair, `goal` what a force laid in their place should keep, which is that distance
   *  unless it was one outpost's (then four fifths of what the middle man of the nearer side had to his nearest enemy), and never under 180 m. null: nobody to measure. */
  function apart(g) {
    var P = { 1: [], 2: [] }, mid = [], near = Infinity;
    (g.units || []).forEach(function (u) { if (u.alive && u.pos && P[u.team]) P[u.team].push([A.worldToCell(u.pos.x), A.worldToCell(u.pos.z)]); });
    if (!P[1].length || !P[2].length) return null;
    [1, 2].forEach(function (T) {
      var d = P[T].map(function (p) { var q = Infinity; P[3 - T].forEach(function (r) { var x = p[0] - r[0], z = p[1] - r[1]; q = Math.min(q, x * x + z * z); }); return Math.sqrt(q); }).sort(function (a, b) { return a - b; });
      near = Math.min(near, d[0]); mid.push(d[d.length >> 1]);
    });
    var men = function (p) { return { cx: p[0], cz: p[1] }; };
    return { near: near, goal: Math.max(30, near, Math.min(mid[0], mid[1]) * 0.8), men: { 1: P[1].map(men), 2: P[2].map(men) } };
  }
  /** (round 122) May a start line be brought forward from one cell to another: no water between them and no wire (the belt a map lays before a position is to be
   *  crossed in the battle, not before it); a man walks it, through the hedges as he may, without going more than 14 cells out of his way; and a vehicle gets there too,
   *  round by 60 at most: a field with no gate is no start line for a tank. */
  var BELT = { wire: 1, hedgehog: 1, dragonteeth: 1 };
  function walkOver(g, G) {
    var pf = g.pathfinder, T = g.terrain, O = g.obstacles, W = A.waterType == null ? -1 : A.waterType;
    return function (a, b) {
      var dx = b.cx - a.cx, dz = b.cz - a.cz, L = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(L), i, k;
      if (L < 1) return true;
      for (i = 0; i <= n; i++) for (k = -2; k <= 2; k++) {
        var x = Math.round(a.cx + dx * i / n - dz / L * k), z = Math.round(a.cz + dz * i / n + dx / L * k);
        if (x < 0 || z < 0 || x >= G || z >= G) continue;
        if (W >= 0 && T && T.type && T.type[z * G + x] === W) return false;
        var o = O && O.at ? O.at(x, z) : null;
        if (o && BELT[o.type]) return false;
      }
      if (!pf || !pf.passable) return true;
      var foot = function (x, z) { return pf.passable(x, z) || !!(O && O.footThrough && O.footThrough(x, z) && T.typePassable(x, z)); };
      return reach(a, b, 14, foot) && reach(a, b, 60, function (x, z) { return pf.passable(x, z); });
    };
    function reach(a, b, R, free) {
      var dx = b.cx - a.cx, dz = b.cz - a.cz, L = Math.sqrt(dx * dx + dz * dz), i, k, x0 = Math.max(0, Math.floor(Math.min(a.cx, b.cx)) - R), z0 = Math.max(0, Math.floor(Math.min(a.cz, b.cz)) - R), w = Math.min(G - 1, Math.ceil(Math.max(a.cx, b.cx)) + R) - x0 + 1, h = Math.min(G - 1, Math.ceil(Math.max(a.cz, b.cz)) + R) - z0 + 1;
      var seen = new Uint8Array(w * h), q = [], S4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], along = function (x, z) { var t = ((x - a.cx) * dx + (z - a.cz) * dz) / (L * L), u = x - a.cx - dx * Math.max(0, Math.min(1, t)), v = z - a.cz - dz * Math.max(0, Math.min(1, t)); return Math.sqrt(u * u + v * v); }, open = function (px, pz) {      // (the ground under the end points may be a wall or a tree: the nearest free cell within three)
        for (var r = 0; r <= 3; r++) for (var u = -r; u <= r; u++) for (var v = -r; v <= r; v++) if (Math.max(Math.abs(u), Math.abs(v)) === r && free(px + u, pz + v)) return [px + u, pz + v];
        return null;
      }, s = open(Math.round(a.cx), Math.round(a.cz)), e = open(Math.round(b.cx), Math.round(b.cz));
      if (!s || !e) return false;
      var put = function (x, z) {
        var u = x - x0, v = z - z0;
        if (u < 0 || v < 0 || u >= w || v >= h || seen[v * w + u]) return;
        if (along(x, z) > R || !free(x, z)) return;
        seen[v * w + u] = 1; q.push([x, z]);
      };
      put(s[0], s[1]);
      for (i = 0; i < q.length; i++) {
        if (Math.abs(q[i][0] - e[0]) + Math.abs(q[i][1] - e[1]) <= 1) return true;
        for (k = 0; k < 4; k++) put(q[i][0] + S4[k][0], q[i][1] + S4[k][1]);
      }
      return false;
    }
  }
  /** (round 122) TWO COMPANIES, EACH ON A LINE IT CHOSE FOR ITSELF, seen together. On 67 of 80 maps they stand as far apart as the map's own men did, a quarter more
   *  or a third less. On the others a battle began a kilometre and a half apart, or at 38 metres: there both are laid again on lines chosen for both at once
   *  (`Toe122.face`). Measured on the squads where the ground let them stand (`at`), and not on the men, who are scattered at random: on a map at the limit a restart
   *  could have chosen otherwise. Returns 1 when it laid them again. */
  function faceEachOther(g, plan, zones, G, at) {
    var X = window.Toe122, own = g._own122, near = Infinity, br = g.mapDef && g.mapDef.brief;
    if (!X || !X.face || !at[1] || !at[2] || !own || !own.goal || own.map !== (g.mapDef && g.mapDef.name)) return 0;
    var goal = own.goal;
    at[1].forEach(function (p) { at[2].forEach(function (q) { var x = p.cx - q.cx, z = p.cz - q.cz; near = Math.min(near, Math.sqrt(x * x + z * z)); }); });
    if (near <= goal * 1.25 + 13 && near >= goal * 0.6) return 0;
    var way = walkOver(g, G), f = X.face(zones[1], zones[2], { goal: goal, attacker: (br && br.attacker) | 0, G: G, way: way });
    if (!f || Math.abs(f.d - goal) >= Math.abs(near - goal)) return 0;      // no better than it stands
    for (var T = 1; T <= 2; T++) layFormation(g, plan.sides[T], T, zones[T], f[T].fwd, null, G, plan, f[T], way);
    return 1;
  }
  /** Put a plan on the field: a side that is not the map's own loses what it
   *  has and gets its squads on the map's start lines; each side's fire
   *  support is set to the plan's. Returns {team: squads placed}. */
  function applyPlan(plan) {
    var g = this, G = A.grid(), placed = {}, touched = false, T, toe = 0, at = {};
    syncArmies();
    if (g.fpv && g.exitFpv) g.exitFpv();
    g._chosen122 = plan && plan.sides ? { 1: handPicked(plan, 1), 2: handPicked(plan, 2) } : null;      // (`waves122`) read by missions122.js; its `clear` forgets it
    var zones = harvestZones(g.mapDef, G), cen = {};
    for (T = 1; T <= 2; T++) {
      if (!zones[T] || !zones[T].length) zones[T] = fieldZones(g.units, T, G);
      cen[T] = centroid(zones[T]);
    }
    // (round 122) a mission's zones take the place of the map's start lines
    var rects = { 1: zoneCells(g, 1, G), 2: zoneCells(g, 2, G) };
    for (T = 1; T <= 2; T++) if (rects[T]) cen[T] = centroid(rects[T].map(function (r) { return { cx: (r.x0 + r.x1) / 2, cz: (r.z0 + r.z1) / 2 }; }));
    for (T = 1; T <= 2; T++) if (rects[T]) zones[T] = zoneLines(rects[T], facing(cen[T], cen[T === 1 ? 2 : 1], T));
    for (T = 1; T <= 2; T++) {
      var s = plan && plan.sides && plan.sides[T];
      if (s && s.mode === 'toe' && window.Toe122) {   // (round 122) a company, laid by its platoons
        var laid = layFormation(g, s, T, zones[T], facing(cen[T], cen[T === 1 ? 2 : 1], T), rects[T], G, plan, null, null, at);
        if (laid) { placed[T] = laid; touched = true; toe++; }
        continue;
      }
      if (!s || s.mode !== 'custom') continue;
      var list = expand(s.army ? cleanCounts(s.counts, s.army) : (s.counts || {}));   // the line holds however the plan was drawn
      if (!list.length) continue;           // a side is never emptied (the screen will not start one)
      dissolve(g, T);
      for (var i = g.units.length - 1; i >= 0; i--) if (g.units[i].team === T) g.removeUnit(g.units[i]);
      var spots = layout(list, zones[T], facing(cen[T], cen[T === 1 ? 2 : 1], T), G), n = 0;
      var fw = facing(cen[T], cen[T === 1 ? 2 : 1], T);
      if (organised122(g)) spots.forEach(function (p) { p.hull = TPL()[p.id].men.some(isHull); });
      if (rects[T]) settle(g, spots, rects[T], G, fw);
      for (var j = 0; j < spots.length; j++) {
        var p = spots[j];
        var sq = g.spawnSquad(p.id, T, p.x, p.z, {
          spacing: 2,
          clear: organised122(g) ? clearFor(g, rects[T], G, fw) : null,
          // (round 122) a start line is not a platoon: `Toe122.organise` makes the platoons, and calls a patrol a patrol
          platoon: organised122(g) ? null : p.platoon, platoonName: organised122(g) || p.platoon == null ? null : ordinal(p.platoon + 1) + ' Platoon',
        });
        if (sq) n++;
      }
      placed[T] = n;
      touched = true;
    }
    if (toe === 2 && !g.mission122) faceEachOther(g, plan, zones, G, at);      // (round 122) two companies in a standard battle: as far apart as the map has it
    if (plan && plan.support) {
      if (!g.support) g.support = { 1: {}, 2: {}, 3: {}, 4: {} };
      for (T = 1; T <= 2; T++) {
        var sup = plan.support[T];
        if (!sup) continue;
        g.support[T] = {};
        for (var k in sup) if ((sup[k] | 0) > 0) g.grantSupport(T, k, sup[k] | 0, true);
      }
      if (g.ui && g.ui.refreshSupportBar) g.ui.refreshSupportBar();
    }
    if (touched) {
      // the plans and alarms of the men who are no longer there…
      g._cmd = null; g._cmds = null; g.assaults = []; g.alarms = {}; g.lostAt = {};
      g.select([], false);
      // …and the doctrine read off them: a side changed from American to
      // British fights by the British manual (`Game._doctrineOf` caches by it)
      if (g._newBattleStamp) g._newBattleStamp();
    }
    return placed;
  }
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }

  // ---------------------------------------------------------------------------
  // THE SCREEN
  // ---------------------------------------------------------------------------
  var UI = null;     // { g, reason, then, open, pending, state }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function root118() { return (A && A.game) || window.game || null; }
  /** (round 118, `game.setupMem118`) WHAT THE MAP FIELDED when a choice was remembered: men by type and side.
   *  A remembered force replaces the side's men, so once the map's own forces change (a sniper placed in the
   *  editor and the map saved, or new squads written into the map) the memory is of a different map and the
   *  setup starts from what the map fields now. A memory from before this has no print and is not used. */
  function forcesPrint(units) {
    var c = {}, k, out = [];
    for (var i = 0; i < units.length; i++) { var u = units[i]; if (u && u.alive && (u.team === 1 || u.team === 2)) { k = u.team + ':' + u.type; c[k] = (c[k] || 0) + 1; } }
    for (k in c) out.push(k + '=' + c[k]);
    return out.sort().join(',');
  }
  function loadAll() { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } }
  function saveAll(all) { try { localStorage.setItem(STORE, JSON.stringify(all)); } catch (e) { /* private mode, quota */ } }
  /** Counts kept to templates that still exist, of this army's alliance and no
   *  other (round 114: of this army, until armies could mix), as integers. */
  function cleanCounts(c, nation) {
    var all = TPL(), out = {};
    for (var id in (c || {})) {
      var n = clampI(c[id], 0, MAX_SQUADS);
      if (n > 0 && all[id] && sameSide(all[id].nation, nation)) out[id] = n;
    }
    return out;
  }
  function cleanSupport(c, nation, counts) {
    var ok = {}, out = {};
    supportFor(nation, counts).forEach(function (k) { ok[k] = true; });
    for (var k in (c || {})) { var n = clampI(c[k], 0, MAX_MISSIONS); if (n > 0 && ok[k]) out[k] = n; }
    return out;
  }

  var lastPlan = null;       // (round 122) what the last battle here was started with, for a restart
  var turnedPlan = null;     // (round 122, `playAs122`) what was chosen here before he changed sides, for the screen that opens next
  function initialState(g, reason) {
    var name = g.mapDef ? g.mapDef.name : '(this field)';
    var mem = loadAll()[name] || null;
    if (toeOn() && reason === 'restart' && lastPlan && lastPlan.map === name) mem = lastPlan;
    if (turnedPlan && turnedPlan.map === name) mem = turnedPlan;      // (`playAs122`) he has only changed sides: what he had chosen stays
    // A field changed in the editor is the player's own scenario: its sides
    // start as they stand rather than as remembered for the stock map.
    var edited = reason === 'play' && !!(g.editor && g.editor.undoStack && g.editor.undoStack.length);
    var st = { map: name, edited: edited, sides: {}, support: {}, more: {} };
    // (round 118) …and a memory of the map as it fielded something else is not this map's
    st.fp = forcesPrint(g.units);
    if (toeOn()) st.odds = ownOdds(g, name, reason);     // (round 122) what a computer's attack is brought up to in a standard battle
    if (mem && g.setupMem118 !== false && reason !== 'restart' && mem.fp !== st.fp) mem = { support: mem.support };
    firstMission(g, st, name, reason);   // (round 122) before the sides: what each is there to do suggests what it brings
    for (var T = 1; T <= 2; T++) {
      var army = sideArmy(g.units, T);
      var side = { team: T, mapArmy: army, army: army || (T === 2 ? 'ger' : 'us'), mode: 'map', counts: {}, preset: 'map', view: 'all' };
      var m = !edited && mem && mem.sides && mem.sides[T];
      if (m && m.mode === 'custom' && NAT_NAME[m.army]) {
        side.mode = 'custom'; side.army = m.army; side.counts = cleanCounts(m.counts, m.army); side.preset = m.preset || null;
      }
      st.sides[T] = side;
      if (toeOn() && window.Toe122) toeSide(g, st, side, m, mem, reason);
      var sup = {};
      if (mem && mem.support && mem.support[T]) sup = mem.support[T];
      else if (reason === 'restart') {
        // the snapshot does not carry the missions, and the last battle spent them
        if (onField(g.units, T).men + onField(g.units, T).vehicles >= 4) sup = defaultSupport(side.army, g._defendingSide ? g._defendingSide(T) : false);
      } else {
        var have = (g.support && g.support[T]) || {};
        for (var k in have) if (have[k] && have[k].n > 0) sup[k] = have[k].n;
      }
      st.support[T] = cleanSupport(adaptSupport(sup, side.army, side.counts), side.army, side.counts);
    }
    if (st.when) resuggest(g, st);
    return st;
  }
  /** (round 122) The mission: what was chosen here last time, or the map's own. */
  function firstMission(g, st, name, reason) {
    var M = missionsOf(g);
    if (!M) return;
    var was = turnedPlan && turnedPlan.map === name ? turnedPlan : reason === 'restart' && lastPlan && lastPlan.map === name ? lastPlan : loadAll()[name], mi = was && was.mission;
    if (was && was.std122) { st.mission = null; return; }     // (25 Dec) the standard battle was fought here by choice: it stays (a map to scale opens with its own battle)
    try { st.mission = mi && mi.type ? { type: mi.type, attacker: mi.attacker | 0 } : (M.defaultFor ? M.defaultFor(g.mapDef) : null); } catch (e) { st.mission = null; }
    if (st.mission && mi && mi.waves === true) st.mission.waves = true;      // (26 Dec) in waves, as he asked last time
    if (M.askWaves) M.askWaves(g, st.mission);
  }

  // ---------------------------------------------------------------------------
  // (round 122) THE FORMATION FIRST — `game.toe122`, assets/toe122.js
  // ---------------------------------------------------------------------------
  // A side's `mode` is 'toe' (a formation: `toe` is the choice, `auto` while its
  // attachments are the ones its role suggests), 'map' (the map's own men) or
  // 'custom' (the free list, squad by squad).
  /** What the side is there to do: the mission's role, or the map's attacker. */
  function roleIn(g, st, T) {
    var M = missionsOf(g), mi = st && st.mission, t = M && mi && M.byId && M.byId[mi.type];
    if (t) return mi.attacker ? (mi.attacker === T ? t.att : t.def) : t.sym || t.sym0 ? 'meet' : t.def;
    var a = g.mapDef && g.mapDef.brief && g.mapDef.brief.attacker;
    return !a ? 'meet' : a === T ? 'attack' : 'defend';
  }
  /** The army most of a side is, British armour counted as British. */
  function armyOfSide(units, T) {
    var X = window.Toe122, c = {}, best = null, bn = 0;
    for (var i = 0; i < units.length; i++) {
      var u = units[i], a = u.alive && u.team === T ? X.armyOf(u.type) : null;
      if (a && (c[a] = (c[a] || 0) + 1) > bn) { bn = c[a]; best = a; }
    }
    return best;
  }
  /** What the map itself gave each side: men, and armour. Read off its own
   *  deploy() (what stands on the field may be the last battle's companies), or
   *  for a field without one off the men. */
  function mapGave(g) {
    var md = g.mapDef, o = { 1: { men: 0, veh: 0 }, 2: { men: 0, veh: 0 } }, n = 0, G = A.grid();
    // (round 122) a city map sets more men down than its deploy() names (posts, crews): "61 against 62" for the 87 and 86 that stood at Stalingrad. For those, what stood
    // on the field when the screen opened (`ownOdds`)
    var stood = md && md.city122 && g._own122 && g._own122.map === md.name && g._own122.gave;
    if (stood) return { 1: { men: stood[1].men, veh: stood[1].veh }, 2: { men: stood[2].men, veh: stood[2].veh } };
    var add = function (t, T) { var d = DEF(t); if (!o[T] || !d) return; n++; if (d.vehicle && d.kind !== 'apc' && d.kind !== 'suicide') o[T].veh++; else o[T].men++; };
    try {
      if (md && typeof md.deploy === 'function') md.deploy({ gx: function (f) { return Math.round(G * f); }, deploy: function (cx, cz, T, list) { (list || []).forEach(function (t) { add(t, T); }); } });
    } catch (e) { n = 0; o = { 1: { men: 0, veh: 0 }, 2: { men: 0, veh: 0 } }; }
    if (!n) g.units.forEach(function (u) { if (u.alive) add(u.type, u.team); });
    return o;
  }
  // How many times the defender's strength a computer's attack is brought up to: the missions' own figures
  // (missions122.js, `echelon`), which leave a force of formations as it was chosen.
  var ODDS122 = { assault: 2.5, hasty: 1.7, counter: 1.6, breakthrough: 2.7, crossing: 2.4, urban: 2.4, laststand: 2.1, relief: 2.1, breakout: 1.4, delay: 1.7, armour: 1.2 };
  // …and in a STANDARD BATTLE (no mission, which is what the screen opens with) THE MAP'S OWN: its attacker had a second wave
  // (`Game._deployEchelon`), and a company laid in the place of those men has to bring one. On the 35 maps where the computer
  // attacks it stood at 1.0 to 2.9 to one, 1.84 in the middle; with a platoon laid against a platoon it was 0.7 to 1.7, and a
  // defence at even odds is not attacked, it is besieged. STANDARD122 is for a field whose own odds nobody saw.
  var STANDARD122 = 1.8;
  /** What the map's own men gave its attacker against its defender (a vehicle counts four), its second wave included. Read
   *  when the screen opens on a field where nobody has laid a force yet, and kept for the restarts on the same map. */
  function ownOdds(g, name, reason) {
    var o = g._own122, a = (g.mapDef && g.mapDef.brief && g.mapDef.brief.attacker) | 0, w = { 1: 0, 2: 0 };
    if ((reason === 'map' || !o || o.map !== name) && !(g.squads || []).some(function (sq) { return sq.tmpl; })) {
      var gave = { 1: { men: 0, veh: 0 }, 2: { men: 0, veh: 0 } };
      g.units.forEach(function (u) {
        if (!u.alive || w[u.team] == null) return; var d = u.def; w[u.team] += d && d.vehicle ? 4 : 1;
        if (d) gave[u.team][d.vehicle && d.kind !== 'apc' && d.kind !== 'suicide' ? 'veh' : 'men']++;
      });
      o = g._own122 = { map: name, odds: a && w[1] && w[2] ? w[a] / w[a === 1 ? 2 : 1] : 0, gap: 0, goal: 0, gave: gave };
      var q = apart(g); if (q) { o.gap = q.near; o.goal = q.goal; o.men = q.men; }
    }
    return o && o.map === name && o.odds > 0 ? Math.min(3, o.odds) : STANDARD122;
  }
  /** Who attacks: the mission's attacker, or in a standard battle the map's own; 0 for nobody, or for both. */
  function attackerIn(g, st) {
    var mi = missionsOf(g) ? st.mission : null, br = g.mapDef && g.mapDef.brief;
    if (mi) return mi.attacker | 0;
    return (g.units || []).some(function (u) { return u.alive && (u.team === 3 || u.team === 4); }) ? 0 : (br && br.attacker) | 0;      // (the stock rule is for two sides)
  }
  function gaveOf(g, st) { return st.gave || (st.gave = mapGave(g)); }
  function weighSide(g, st, T) {
    var s = st.sides[T], n = 0, all = TPL();
    if (s.mode === 'toe') return window.Toe122.weigh(s.toe, st.when, st.all);
    if (s.mode === 'custom') { for (var k in s.counts) if (all[k]) all[k].men.forEach(function (t) { n += (s.counts[k] | 0) * (isVeh(t) ? 4 : 1); }); return n; }
    return gaveOf(g, st)[T].men + 4 * gaveOf(g, st)[T].veh;
  }
  /** (`waves122`; main, 26 Dec: "the player who picked his force by hand keeps exactly what he picked, no more and no less") Was it? The free list always; a formation once its size, its platoons, squads or attachments were
   *  touched. Another army or another formation is not that: how much of it comes is still the game's offer. */
  function handPicked(st, T) { var s = st && st.sides && st.sides[T]; return !!s && (s.mode === 'custom' || (s.mode === 'toe' && s.hand === true)); }
  /** Does an attack of this kind come in waves (missions122.js, `WAVE`)? Then nobody's second one stands on the field in the first minute. */
  function comesInWaves(g, type) { var M = missionsOf(g); return g.waves122 === true && !!(M && M.waveRatio && M.waveRatio(type)); }
  // THE SIZE OF A BATTLE. A stock map fields a platoon or so a side, and the frame is budgeted for about that. The default
  // is the real formation of that size (`Toe122.fit`), never a company thinned out; whole companies are the player's to
  // ask for. FIELD is the missions' own ceiling for a computer's second wave, and where the screen says what more costs.
  var FIELD122 = 230, WAVE122 = 90;
  function headsSide(g, st, T) {
    var s = st.sides[T], n = 0, all = TPL();
    if (s.mode === 'toe') return window.Toe122.headsOf(s.toe, st.when, st.all);
    if (s.mode === 'custom') { for (var k in s.counts) if (all[k]) n += (s.counts[k] | 0) * all[k].men.length; return n; }
    return gaveOf(g, st)[T].men + gaveOf(g, st)[T].veh;
  }
  /** What a side is offered: as much of the formation as the map's own force is worth, with what its own history lent it
   *  or what its task asks for; and to a computer's attack its second wave. */
  function offer(g, st, T) {
    var X = window.Toe122, s = st.sides[T], c = s.toe, foe = T === 1 ? 2 : 1, mi = missionsOf(g) ? st.mission : null, k, big = g._forceScale || 1, gave = gaveOf(g, st);
    var want = (gave[T].men + 4 * gave[T].veh) * big;
    var att = s.hist && s.base ? JSON.parse(JSON.stringify(s.base)) : X.suggest(c.id, roleIn(g, st, T), st.when, { own: gave[T].veh, foe: gave[foe].veh, type: mi ? mi.type : null });
    delete c.wave;
    if (s.sized) c.att = c.n ? X.shareAtt(att, c.n) : att; else X.fit(c, att, want, st.when);
    k = attackerIn(g, st) === T && T !== g.playerTeam && g._echelon !== false && !(mi && comesInWaves(g, mi.type)) ? (mi ? ODDS122[mi.type] : st.odds || STANDARD122) : 0;
    if (k && !s.sized) X.wave(c, weighSide(g, st, foe) * k, st.when, Math.min(WAVE122 * big, FIELD122 * big - headsSide(g, st, 1) - headsSide(g, st, 2)));
  }
  /** Every side that nobody has changed, the attacker last: its wave is weighed against the other. */
  function resuggest(g, st) {
    (attackerIn(g, st) === 1 ? [2, 1] : [1, 2]).forEach(function (T) { var s = st.sides[T]; if (s.mode === 'toe' && s.toe && (s.auto || s.hist)) offer(g, st, T); });
  }
  /** A formation for an army here: who was there, or what the map's men are most like. */
  function freshToe(g, st, T, army, own) {
    var X = window.Toe122, th = own ? X.thereOf(g.mapDef, T, st.when) : null, s = st.sides[T];
    var c = th || X.choice(X.defaultFormation(army, st.when, own ? g.units : [], T, g.mapDef, missionsOf(g) && st.mission ? st.mission.type : null));
    s.auto = !th || !Object.keys(c.att).length;
    s.hist = !s.auto;                                  // what the map's own history lent it, until somebody changes it
    s.base = s.hist ? JSON.parse(JSON.stringify(c.att)) : null;
    s.sized = !!c.sized; delete c.sized; s.hand = false;
    return c;
  }
  function toeSide(g, st, s, m, mem, reason) {
    var X = window.Toe122, T = s.team, new122 = !!(mem && mem.v === 122), c = null;
    if (!st.when) { st.when = X.whenOf(g.mapDef); st.all = new122 && !!mem.all; DAY = st.all || !st.when.date ? null : st.when; }
    if (s.mode === 'custom') return;                                   // a list chosen squad by squad, this round's or an old one
    if (m && m.mode === 'toe') c = X.clean(m.toe, st.when, st.all);
    if (c) {
      s.mode = 'toe'; s.army = X.FORMATIONS[c.id].nat; s.toe = c; s.auto = m.auto !== false;
      var was = m.hist ? X.thereOf(g.mapDef, T, st.when) : null;
      s.hist = !!was && was.id === c.id && Object.keys(was.att).length > 0; s.base = s.hist ? was.att : null; if (s.hist) s.auto = false;
      s.sized = m.sized !== false;                                   // the size it was left at
      s.hand = m.hand != null ? !!m.hand : m.auto === false && !m.hist;      // …and whether that was somebody's own choice (`handPicked`)
      return;
    }
    // the player's own field stays as he placed it; so does one he kept, now or the last time
    if (st.edited || (m && new122 && m.mode === 'map') || (!mem && reason === 'restart')) return;
    // (main, 25 Dec) a city laid to scale was fought and balanced with the men that stand on it: it opens with them, the formation one click away. `toe122: true` on the map when its formations are balanced too
    if (g.mapDef && g.mapDef.city122 && g.mapDef.toe122 !== true) return;
    var th = X.thereOf(g.mapDef, T, st.when), army = th ? X.FORMATIONS[th.id].nat : armyOfSide(g.units, T) || s.army;
    s.mode = 'toe'; s.army = army; s.preset = null; s.toe = freshToe(g, st, T, army, true);
  }
  /** The formation as template counts: where the free list starts. */
  function countsOfToe(s, st) {
    var out = {}, all = TPL();
    window.Toe122.build(s.toe, st.when, st.all).forEach(function (gr) {
      gr.squads.forEach(function (q) { if (q.on) out[q.t] = (out[q.t] || 0) + (q.veh ? Math.max(1, Math.round(q.men.length / all[q.t].men.length)) : 1); });
    });
    return out;
  }

  var ROLE_SAYS = { attack: 'attacks', defend: 'defends', meet: 'meets the enemy', recon: 'reconnoitres', screen: 'screens', delay: 'delays', pursue: 'pursues', ambush: 'lies in ambush',
    column: 'marches in column', relieve: 'relieves', garrison: 'holds out', encircle: 'holds the ring', breakout: 'breaks out', raid: 'raids', guard: 'guards' };
  function sideRole(g, T) {
    var br = g.mapDef && g.mapDef.brief, a = br && br.attacker, mi = UI && UI.state && UI.state.mission;
    if (mi && mi.type !== 'open' && missionsOf(g)) { var ro = roleIn(g, UI.state, T); return (window.Missions122.ROLE_NAME || {})[ro] || ROLE_SAYS[ro] || ''; }   // (round 122) the mission chosen above, not the map's
    if (!a) return '';
    return a === T ? 'attacks' : 'defends';
  }
  function menLabel(t) {
    var m = 0, v = 0, gn = 0;
    t.men.forEach(function (x) { if (isVeh(x)) v++; else if (isGun(x)) gn++; else m++; });
    var parts = [];
    if (v) parts.push(v + (v === 1 ? ' vehicle' : ' vehicles'));
    if (gn) parts.push(gn === 1 ? 'gun' : gn + ' guns');
    if (m) parts.push(m + (m === 1 ? ' man' : ' men'));
    return parts.join(' + ');
  }
  function sumLine(o, missions, squads) {
    var p = [];
    if (squads != null) p.push(squads + (squads === 1 ? ' squad' : ' squads'));
    p.push(o.men + ' men');
    if (o.guns) p.push(o.guns + (o.guns === 1 ? ' gun' : ' guns'));
    if (o.vehicles) p.push(o.vehicles + (o.vehicles === 1 ? ' vehicle' : ' vehicles'));
    p.push(missions + (missions === 1 ? ' fire mission' : ' fire missions'));
    return p.join(' · ');
  }
  function ctl(n) {
    return '<span class="bs-ctl"><i data-d="-1" title="one fewer (shift: five)">−</i><u' + (n ? '' : ' class="z"') + '>' + n
      + '</u><i data-d="1" title="one more (shift: five)">+</i></span>';
  }

  // --- the formation, as its platoons and squads -------------------------------
  function chips(name, list, T, title) {
    return '<span class="bt-o"' + (title ? ' title="' + esc(title) + '"' : '') + '><u>' + name + '</u>' + list.map(function (o) {
      return '<i data-' + o[0] + '="' + o[1] + '" data-t="' + T + '" class="' + (o[3] ? 'on' : '') + '"' + (o[4] ? ' title="' + esc(o[4]) + '"' : '') + '>' + esc(o[2]) + '</i>';
    }).join('') + '</span>';
  }
  var KIND_NAME = { infantry: 'Infantry', airborne: 'Airborne', engineers: 'Engineers', armour: 'Armour', recon: 'Reconnaissance' };
  function formationSelect(T) {
    var X = window.Toe122, st = UI.state, s = st.sides[T], list = X.formationsFor(s.army, st.when, st.all), by = {}, order = [];
    if (!list.some(function (f) { return f.id === s.toe.id; })) list.unshift(X.FORMATIONS[s.toe.id]);
    list.forEach(function (f) { if (!by[f.kind]) { by[f.kind] = []; order.push(f.kind); } by[f.kind].push(f); });
    return '<select class="bt-sel" data-form="' + T + '" title="The formation this side fights as">' + order.map(function (k) {
      return '<optgroup label="' + (KIND_NAME[k] || k) + '">' + by[k].map(function (f) {
        return '<option value="' + f.id + '"' + (f.id === s.toe.id ? ' selected' : '') + '>' + esc(f.name + ', ' + f.years) + '</option>';
      }).join('') + '</optgroup>';
    }).join('') + '</select>';
  }
  function squadChip(q, T, lent) {
    var star = q.vet >= 2 ? '★ ' : q.vet === 0 ? '○ ' : '', n = q.men.length, cut = q.on && n < q.full;
    return '<i class="bt-q' + (q.on ? '' : ' x') + (q.vet >= 2 ? ' v' : q.vet === 0 ? ' g' : '') + '"' + (lent ? '' : ' data-sq="' + q.key + '" data-t="' + T + '"')
      + ' title="' + esc(q.name + ': ' + (q.on ? n + (cut ? ' of ' + q.full : '') + (q.veh ? (n === 1 ? ' vehicle' : ' vehicles') : n === 1 ? ' gun and its crew' : ' men') + (q.vet >= 2 ? ', veterans' : q.vet === 0 ? ', green' : '') : q.lost ? 'lost' : q.ride ? 'left behind' : 'not there: the company is under strength')
        + (lent ? '' : '. Click: veterans, lost, as it was.')) + '">' + star + esc(q.name) + '<b>' + (q.on ? n : '–') + '</b></i>';
  }
  function renderFormation(T) {
    var X = window.Toe122, st = UI.state, s = st.sides[T], c = s.toe, f = X.FORMATIONS[c.id], G = X.build(c, st.when, st.all), t = X.tally(G, DEF), h = '';
    var own = G.filter(function (x) { return !x.att; }), ride = own.some(function (x) { return x.squads.some(function (q) { return q.ride; }); });
    var tanks = X.tanksOf(f, st.when.date, st.when.front, st.all), arm = f.kind === 'armour' || f.kind === 'recon', k;
    var late = st.when.date && !X.formationOk(f, st.when.date, st.when.front);
    h += '<div class="bt-pick">' + formationSelect(T) + '</div>';
    var line = X.lineOf(f), one = c.n === 1 && G[0] ? f.parts[line[0]].name + ', ' : '';
    h += '<div class="bt-id"><b>' + esc(one + X.companyName(f, c)) + '</b><span title="' + (f.sure === 'secondary' ? 'The figures come from secondary accounts: the table itself was not seen.' : 'The figures were checked against this table.') + '">' + esc(f.table + (f.sure === 'secondary' ? ' · from secondary accounts' : '') + (f.tableFrom && st.when.date && st.when.date < f.tableFrom ? ' (the earlier table was not found)' : '')) + '</span></div>';
    h += '<div class="bt-line" title="' + esc(f.line) + '">' + esc(f.line) + '</div>';
    // strength on paper and on the field, with the reason for the difference
    h += '<div class="bt-str">' + (arm ? '<b>' + t.ownV + ' of ' + t.fullV + ' vehicles</b>, ' + (c.n ? 'the company ' : '') + f.paper + ' men on paper' : '<b>' + t.own + ' men</b> of ' + (c.n ? 'the company’s ' : '') + f.paper + ' on paper')
      + '<span title="' + esc('Not on the field: ' + f.rear + (f.lacks ? '. Not in the game: ' + f.lacks : '') + '.') + '">' + esc(f.rear ? ' · behind: ' + f.rear : '') + (f.lacks ? ' · not in the game: ' + esc(f.lacks) : '') + '</span></div>';
    if (late) h += '<div class="bt-late">Not in the field on ' + esc(st.when.text) + '.</div>';
    h += '<div class="bt-opts">' + (line.length > 1 ? chips('Size', [[1, 'Platoon']].concat(line.length > 2 ? [[2, 'Two platoons']] : [], [[0, 'Company']]).map(function (o) {
      return ['n', o[0], o[1], c.n === o[0], o[0] ? 'With its share of the company’s own weapons' : 'All of it. More men on the field than the maps were made for: the frame may suffer'];
    }).concat(c.n > 2 ? [['n', c.n, c.n + ' platoons', true]] : []), T) : '') + chips('Strength', [[1, 'Full'], [0.85, '85%'], [0.6, '60%'], [0.4, '40%']].map(function (o) {
      return ['str', o[0], o[1], Math.abs(c.str - o[0]) < 0.02];
    }).concat([1, 0.85, 0.6, 0.4].some(function (v) { return Math.abs(c.str - v) < 0.02; }) ? [] : [['str', c.str, Math.round(c.str * 100) + '%', true]]), T, 'Squads under strength keep their leader and their machine gun')
      + chips('Men', [['x', 'As raised', c.q == null], [0, 'Green', c.q === 0], [1, 'Regular', c.q === 1], [2, 'Veteran', c.q === 2]].map(function (o) { return ['q', o[0], o[1], o[2]]; }), T)
      + (tanks.length > 1 ? chips('Tanks', tanks.map(function (x, i) { return ['tank', i, x.name, i === Math.min(c.tank, tanks.length - 1)]; }), T) : '')
      + (ride ? chips('Vehicles', [['ride', 1, 'With', c.ride], ['ride', 0, 'Left behind', !c.ride]], T, 'The half-tracks they came in') : '') + '</div>';
    // three panes, so each fits a small window: the company, what is lent to it, the guns behind it
    var pane = s.pane || 'co', nAtt = 0, nFs = 0;
    for (k in c.att) nAtt += Math.ceil(c.att[k]);
    for (k in st.support[T]) nFs += st.support[T][k] | 0;
    h += '<div class="bt-panes">' + [['co', c.n === 1 ? 'Platoon' : 'Company', arm ? t.ownV : t.own, 'Its platoons and squads'], ['att', 'Attached', nAtt, 'What the battalion and the division lend it'], ['fs', 'Fire support', nFs, 'The batteries it can call on']].map(function (o) {
      return '<i data-pane="' + o[0] + '" class="' + (pane === o[0] ? 'on' : '') + '" title="' + o[3] + '">' + o[1] + '<b>' + o[2] + '</b></i>';
    }).join('') + '</div>';
    if (pane === 'fs') return h + '<div class="bs-list bt-list" data-list="' + T + '">' + renderSupport(T) + '</div>';
    h += '<div class="bs-list bt-list" data-list="' + T + '">';
    if (pane === 'co') own.forEach(function (x) {
      var on = 0, full = 0;
      x.squads.forEach(function (q) { full += q.full; if (q.on) on += q.men.length; });
      if (!x.squads.length) return;
      h += '<div class="bt-pl' + (x.off ? ' off' : '') + '"><u data-pl="' + x.key + '" data-t="' + T + '" title="' + (x.off ? 'Bring it' : 'Leave it out') + '">' + (x.off ? '☐' : '☑') + '</u><b>' + esc(x.name) + '</b><em' + (x.wave && !x.off ? ' title="It stands behind the first wave and follows it"' : '') + '>' + (x.off ? 'left out' : on + '/' + full + (x.wave ? ' · second wave' : '')) + '</em>'
        + '<div>' + x.squads.map(function (q) { return squadChip(q, T); }).join('') + '</div></div>';
    });
    if (pane === 'co') {
      var lent = G.filter(function (x) { return x.att; });
      h += '<div class="bt-pl lent"><u></u><b>Attached</b><em>' + (s.auto ? 'as suggested' : s.hist ? 'as on the day' : 'your choice') + '</em><div>' + (lent.length ? lent.map(function (x) {
        var n = 0;
        x.squads.forEach(function (q) { if (q.on) n += q.men.length; });
        return '<i class="bt-q" data-pane="att" title="' + esc(x.name + (x.wave ? ', second wave' : '') + ': ' + x.squads.map(function (q) { return q.name; }).join(', ')) + '">' + esc(x.name) + '<b>' + n + '</b></i>';
      }).join('') : '<i class="bt-q" data-pane="att">nothing: choose</i>') + '</div></div>';
      return h + '</div>';
    }
    // what the battalion and the division could lend, against what they had
    h += '<div class="bs-cat"><span>Attached, of what there was to lend</span><span>' + (s.base ? '<u data-att="day" data-t="' + T + '" class="' + (s.hist ? 'on' : '') + '" title="What it had with it in this battle">as on the day</u> · ' : '') + '<u data-att="sug" data-t="' + T + '" class="' + (s.auto ? 'on' : '') + '" title="What this side’s task asks for">suggested</u> · <u data-att="none" data-t="' + T + '">none</u></span></div>';
    var A2 = X.attachmentsFor(f.nat, st.when, st.all);
    X.ACATS.forEach(function (cat) {
      var rows = A2.filter(function (a) { return a.cat === cat[0]; });
      if (!rows.length) return;
      h += '<div class="bt-ac">' + cat[1] + '</div><div class="bt-ag">';
      rows.forEach(function (a) {
        // tanks are counted as tanks, and come by the half platoon: "Halbzug, 2 Panther"
        var size = X.vehiclesOf(a), n = size ? Math.round((c.att[a.id] || 0) * size) : c.att[a.id] | 0, most = a.max * (size || 1);
        h += '<div class="bs-row' + (n ? ' has' : '') + '" data-aid="' + a.id + '" title="' + esc((a.note ? a.note + ' ' : '') + 'The ' + a.lvl + ' could lend ' + (size > 1 ? most + ' vehicles.' : a.max + '.')) + '"><b>' + esc(a.name) + '<small>' + esc(size && n ? X.lentText(a, n / size, st.when) : a.lvl) + '</small></b>'
          + '<span class="bs-ctl"><i data-d="-1" title="' + (size > 1 ? 'half a platoon fewer (shift: a whole one)' : 'one fewer') + '">−</i><u' + (n ? '' : ' class="z"') + '>' + n + '<s>/' + most + '</s></u><i data-d="1" title="' + (size > 1 ? 'half a platoon more (shift: a whole one)' : 'one more') + '">+</i></span></div>';
      });
      h += '</div>';
    });
    h += '</div>';
    return h;
  }
  /** The tabs, and the way each says what the side has. */
  function renderTabs(T) {
    var st = UI.state, s = st.sides[T], h = '<div class="bs-pre bt-tabs">';
    [['toe', 'Formation', 'A company as its army organised it'], ['map', st.edited ? 'As placed' : 'Map’s forces', st.edited ? 'The men you put on the field in the editor' : 'What this map deploys'],
      ['custom', 'Free pick', 'Squad by squad, from the whole alliance']].forEach(function (o) {
      h += '<i data-tab="' + o[0] + '" class="' + (s.mode === o[0] ? 'on' : '') + '" title="' + o[2] + '">' + o[1] + '</i>';
    });
    return h + '</div>';
  }

  function renderSide(T) {
    var g = UI.g, st = UI.state, s = st.sides[T], h = '', toe = !!s.toe || !!st.when;
    var you = T === g.playerTeam, role = sideRole(g, T);
    var col = g.teamColorCss ? g.teamColorCss(T) : '#888';
    var opts = (s.mapArmy ? '' : '<option value=""' + (s.mode === 'map' ? ' selected' : '') + '>the map’s own</option>')
      + ALLIANCES.map(function (al) {
        return '<optgroup label="' + al[1] + '">' + al[2].map(function (id) {
          return '<option value="' + id + '"' + (id === s.army && (s.mapArmy || s.mode === 'custom') ? ' selected' : '') + '>' + NAT_NAME[id] + '</option>';
        }).join('') + '</optgroup>';
      }).join('');
    h += '<div class="bs-side" data-team="' + T + '">';
    h += '<div class="bs-sh"><i class="bs-sw" style="background:' + col + '"></i><b>Side ' + T
      + (you ? ' · you' : ' · enemy') + (role ? ' · ' + role : '') + '</b>'
      + '<select data-army="' + T + '" title="The army this side is built on: the presets and the batteries are its own. Any army of its alliance can stand beside it, from the list below.">' + opts + '</select></div>';
    if (toe) h += renderTabs(T);
    if (!toe || s.mode === 'custom') {
      h += '<div class="bs-pre">' + (toe ? '' : '<i data-p="map" class="' + (s.mode === 'map' ? 'on' : '') + '" title="'
        + (st.edited ? 'The men you put on the field in the editor' : 'What this map deploys') + '">'
        + (st.edited ? 'As placed' : 'Map’s forces') + '</i>');
      PRESETS.forEach(function (p) {
        h += '<i data-p="' + p.id + '" class="' + (s.mode === 'custom' && s.preset === p.id ? 'on' : '') + '" title="' + esc(p.note) + '">' + p.name + '</i>';
      });
      h += '<i data-p="clear" class="' + (s.mode === 'custom' && s.preset === 'clear' ? 'on' : '') + '" title="Nothing — add squads one at a time">Clear</i></div>';
    }
    var missions = 0;
    for (var k in st.support[T]) missions += st.support[T][k] | 0;
    if (s.mode === 'toe') {
      var tl = window.Toe122.tally(window.Toe122.build(s.toe, st.when, st.all), DEF);
      return h + '<div class="bs-sum">' + sumLine(tl, missions, tl.squads) + '</div>' + renderFormation(T) + '</div>';
    }
    if (s.mode === 'map') {
      var f = onField(g.units, T);
      h += '<div class="bs-sum">' + sumLine(f, missions, null) + '</div>';
      var types = Object.keys(f.types).sort(function (a, b) {
        return (isVeh(b) - isVeh(a)) || (f.types[b] - f.types[a]);
      });
      var names = types.slice(0, 12).map(function (t) { var d = DEF(t); return esc(d ? d.name : t) + ' ×' + f.types[t]; });
      if (types.length > 12) names.push('…');
      h += '<div class="bs-own">' + (names.length ? names.join(' · ') : 'Nobody on the field for this side yet.')
        + (toe ? '<br>The men stand where the map puts them.</div>' : '<br>Pick a preset or add squads below to choose this side’s forces instead.</div>');
      if (toe) return h + '<div class="bs-list bt-list"></div>' + renderSupport(T) + '</div>';
    } else {
      var c = counted(s.counts);
      h += '<div class="bs-sum">' + sumLine(c, missions, c.squads) + '</div>';
    }
    // (round 114) the army filter: narrows the list to one army of the alliance,
    // and says what each has in the force, including the rows it is hiding
    var view = sameSide(s.army, s.view) ? s.view : 'all', tagged = view === 'all';
    var have = s.mode === 'custom' ? perArmy(s.counts) : {}, inAll = 0, al = ALLIANCE[s.army];
    for (var hv in have) inAll += have[hv];
    h += '<div class="bs-arm"><span>' + (al ? al[1] : '') + '</span><i data-v="all" class="' + (tagged ? 'on' : '')
      + '" title="Every army of this alliance">All' + (inAll ? ' ' + inAll : '') + '</i>';
    if (al) al[2].forEach(function (id) {
      h += '<i data-v="' + id + '" class="' + (view === id ? 'on' : '') + '" title="' + NAT_NAME[id] + ' only">' + TAG[id] + (have[id] ? ' ' + have[id] : '') + '</i>';
    });
    h += '</div>';
    // the templates, by arm
    var byCat = {};
    rosterOf(s.army, view).forEach(function (t) { (byCat[t.cat] || (byCat[t.cat] = [])).push(t); });
    h += '<div class="bs-list" data-list="' + T + '">';
    CATS.forEach(function (cat) {
      var ts = byCat[cat[0]];
      if (!ts) return;
      var key = T + ':' + cat[0], all = !!st.more[key];
      ts = ts.filter(function (t) { return ofTheDay(t.id) || (s.mode === 'custom' && s.counts[t.id] > 0); });   // (round 122) what was in the field that day
      if (!ts.length) return;
      var vis = ts.filter(function (t) { return all || t.w >= COMMON_W || (s.mode === 'custom' && s.counts[t.id] > 0); });
      var hidden = ts.length - vis.length, rare = ts.some(function (t) { return t.w < COMMON_W; });
      h += '<div class="bs-cat"><span>' + cat[1] + '</span>'
        + (hidden > 0 ? '<u data-more="' + cat[0] + '">+ ' + hidden + ' more</u>' : all && rare ? '<u data-more="' + cat[0] + '">fewer</u>' : '')
        + '</div>';
      vis.forEach(function (t) {
        var n = s.mode === 'custom' ? (s.counts[t.id] | 0) : 0;
        h += '<div class="bs-row' + (tagged ? ' tg' : '') + (n ? ' has' : '') + '" data-id="' + t.id + '" title="' + esc(NAT_NAME[t.nation] + (t.note ? '. ' + t.note : ''))
          + '">' + (tagged ? '<em>' + TAG[t.nation] + '</em>' : '') + '<b>' + esc(toeOn() && !t.toe && window.Toe122 ? window.Toe122.nameOf(t.id, DAY && DAY.date) : t.name)
          + '</b><span class="bs-men">' + menLabel(t) + '</span>' + ctl(n) + '</div>';
      });
    });
    h += '</div>';
    return h + renderSupport(T) + '</div>';
  }
  /** The batteries this side can call on. */
  function renderSupport(T) {
    var st = UI.state, s = st.sides[T], h = '';
    h += '<div class="bs-fs"><h4><span>Fire support</span><span><u data-fs="def" title="What a side gets on a map nobody requisitioned for">standard</u>'
      + ' · <u data-fs="none">none</u></span></h4><div class="bs-fsg">';
    // two to a row: a side's batteries are up to eight, and the squad list
    // above them is what needs the height
    supportFor(s.army, s.counts).forEach(function (k) {
      var fsd = A.FIRE_SUPPORT[k], n = st.support[T][k] | 0;
      h += '<div class="bs-row' + (n ? ' has' : '') + '" data-fs="' + k + '" title="' + esc((fsd.note || '') + ' (' + fsd.rounds + ' rounds a mission)')
        + '"><b>' + esc(fsd.ic || '') + ' ' + esc(fsd.name) + '</b>' + ctl(n) + '</div>';
    });
    return h + '</div></div>';
  }

  /** (25 Dec) THE MAP, CHOSEN HERE: until now the list stood behind the options button and in the pause card only, and the first thing a player sees is this screen. The same list
   *  and the same way in as the top bar's (its `change`: load, briefing, and this screen again for the new map). None for a field changed in the editor: it would be thrown away. */
  function mapPick(st) {
    if (st.edited || typeof mapOptions122 !== 'function' || !document.getElementById('mapSelect')) return '';
    var o = mapOptions122(st.map), own = o.indexOf(' selected>') < 0 ? '<option value="" selected>' + esc(st.map) + '</option>' : '';
    return '<select class="bs-title bs-map" data-map="1" title="The map. Choose another, and its briefing, its forces and its kinds of battle come with it">' + own + o + '</select>';
  }

  /** (round 122, `playAs122`; main, 26 Dec) WHICH SIDE IS HIS. A map gives him the one its author wrote for (`brief.player`, else side 1), and the other was to be had in a campaign alone. The map's own side stands first. Not
   *  for a field of his own (it would be thrown away), nor on a map that says no (`playAs122: false`) or that has nobody on one of the two sides. */
  function playPick(g, st) {
    if (g.playAs122 !== true || g.campaign || st.edited || !g.mapDef || g.mapDef.playAs122 === false || !document.getElementById('mapSelect') || !st.sides[1].mapArmy || !st.sides[2].mapArmy) return '';
    var own = (g.mapDef.brief && g.mapDef.brief.player) || 1, two = st.sides[1].army === st.sides[2].army;
    return '<label class="bs-play">Play as <select data-play="1" title="Which side is yours. The other side is the computer’s; its orders, its ground and its men stay what they are">' + [own, own === 1 ? 2 : 1].map(function (T) {
      var ro = sideRole(g, T);
      return '<option value="' + T + '"' + (T === g.playerTeam ? ' selected' : '') + '>' + esc(NAT_NAME[st.sides[T].army] || 'Side ' + T) + (two ? ', side ' + T : '') + (ro ? ' · ' + esc(ro) : '') + '</option>';
    }).join('') + '</select></label>';
  }

  function render() {
    if (!UI || !UI.open) return;
    var g = UI.g, st = UI.state, el = document.getElementById('bsetup');
    var keep = {};
    Array.prototype.forEach.call(el.querySelectorAll('.bs-list'), function (l) { keep[l.dataset.list] = l.scrollTop; });
    var order = g.playerTeam === 2 ? [2, 1] : [1, 2];
    var others = (g.units || []).some(function (u) { return u.alive && (u.team === 3 || u.team === 4); });
    var h = '<div class="bs-card' + (st.when ? ' bt' : '') + '">', w = st.when;
    h += '<div class="bs-head"><div><div class="bs-op">Battle setup' + (mapPick(st) ? ' · choose the ground' : '') + '</div>' + (mapPick(st) || '<div class="bs-title">' + esc(st.map) + '</div>') + playPick(g, st)
      + (w ? '<div class="bs-sub">' + (w.date ? esc(w.text) + (w.front ? ', ' + esc(window.Toe122.FRONTS[w.front] || '') : '') : 'No date: every formation and weapon is open')
          + (w.date ? ' · <label class="bt-all"><input type="checkbox" data-all="1"' + (st.all ? ' checked' : '') + '> no date limits</label>' : '') + '</div></div>'
        : '<div class="bs-sub">Choose what each side fights with and the fire support it can call. Any armies of one alliance can fight side by side.</div></div>')
      + '<div class="bs-keys">Enter — ' + (typeof window.BattleSetup.onFinish === 'function' ? 'deploy' : 'start the battle') + '<br>Esc — keep the field as it is</div></div>';
    h += missionRow(g, st);
    h += '<div class="bs-body">' + order.map(renderSide).join('') + '</div>';
    if (others) h += '<div class="bs-note3">Sides 3 and 4 fight with the map’s own forces.</div>';
    var heads = st.when ? headsSide(g, st, 1) + headsSide(g, st, 2) : 0, many = heads > FIELD122 * (g._forceScale || 1) * 1.02;
    h += '<div class="bs-foot"><span class="bs-warn">' + esc(UI.warn || (many ? heads + ' men and vehicles in all: the frame may suffer.' : '')) + '</span>'
      + '<button data-keep="1" title="Esc">Keep the field as it is</button>'
      + '<button data-go="1" class="go" title="Enter">' + (w && typeof window.BattleSetup.onFinish === 'function' ? 'Deploy ▸' : 'Start the battle ▸') + '</button></div>';
    h += '</div>';
    el.innerHTML = h;
    Array.prototype.forEach.call(el.querySelectorAll('.bs-list'), function (l) {
      if (keep[l.dataset.list] != null) l.scrollTop = keep[l.dataset.list];
    });
  }

  /** (round 122) What kind of battle: Missions122 draws and answers its own
   *  row; the choice is `st.mission`. */
  function missionRow(g, st) {
    var M = missionsOf(g), html = '';
    if (!M || typeof M.renderRow !== 'function') return '';
    try { html = M.renderRow(st, g) || ''; } catch (e) { console.warn('[BattleSetup] mission row failed:', e); }
    return html ? '<div class="bs-mission">' + html + '</div>' : '';
  }

  function setPreset(T, id) {
    var st = UI.state, s = st.sides[T];
    if (id === 'map') {
      s.mode = 'map'; s.counts = {}; s.preset = 'map';
      if (s.mapArmy && s.mapArmy !== s.army) { s.army = s.mapArmy; st.support[T] = adaptSupport(st.support[T], s.army); }
      if (!sameSide(s.army, s.view)) s.view = 'all';
      return;
    }
    // (round 114) with the list narrowed to one army a preset is that army's,
    // and it leads the force: a preset the list could not show would look like
    // nothing happened
    if (id !== 'clear' && sameSide(s.army, s.view)) s.army = s.view;
    s.mode = 'custom'; s.preset = id;
    s.counts = id === 'clear' ? {} : preset(s.army, id);
    st.support[T] = cleanSupport(adaptSupport(st.support[T], s.army, s.counts), s.army, s.counts);
  }

  function onClick(e) {
    if (!UI || !UI.open) return;
    var t = e.target;
    if (t.closest('[data-go]')) { start(); return; }
    if (t.closest('[data-keep]')) { keepField(); return; }
    if (t.closest('.bs-mission')) {   // (round 122) the mission row's own controls
      var M = missionsOf(UI.g);
      try { if (M && M.onSetupClick && M.onSetupClick(t, UI.state, UI.g)) { UI.warn = ''; if (UI.state.when) resuggest(UI.g, UI.state); render(); } } catch (er) { console.warn('[BattleSetup] mission click failed:', er); }
      return;
    }
    var sideEl = t.closest('.bs-side');
    if (!sideEl) return;
    var T = +sideEl.dataset.team, st = UI.state, s = st.sides[T];
    UI.warn = '';
    if (st.when && toeClick(t, T, st, s, e)) { render(); return; }
    var p = t.closest('[data-p]');
    if (p) { setPreset(T, p.dataset.p); render(); return; }
    var fv = t.closest('[data-v]');
    if (fv) {
      s.view = fv.dataset.v;
      render();
      var fl = document.querySelector('#bsetup [data-list="' + T + '"]');
      if (fl) fl.scrollTop = 0;     // the old position means nothing on the new list
      return;
    }
    var mo = t.closest('[data-more]');
    if (mo) { var key = T + ':' + mo.dataset.more; st.more[key] = !st.more[key]; render(); return; }
    var u = t.closest('u[data-fs]');
    if (u) {
      st.support[T] = u.dataset.fs === 'def'
        ? cleanSupport(defaultSupport(s.army, UI.g._defendingSide ? UI.g._defendingSide(T) : false), s.army) : {};
      render(); return;
    }
    var d = t.closest('[data-d]');
    if (!d) return;
    var row = t.closest('.bs-row'), delta = (+d.dataset.d) * (e.shiftKey ? 5 : 1);
    if (row.dataset.fs) {
      var k = row.dataset.fs, n = clampI((st.support[T][k] | 0) + delta, 0, MAX_MISSIONS);
      if (n) st.support[T][k] = n; else delete st.support[T][k];
      render(); return;
    }
    if (row.dataset.id) {
      if (s.mode !== 'custom') {
        // begin from what the map has, so "two more tanks" means two more
        s.mode = 'custom';
        s.counts = s.army === s.mapArmy ? approx(UI.g.units, T, s.army) : preset(s.army, 'combined');
      }
      s.preset = null;
      var id = row.dataset.id, m = clampI((s.counts[id] | 0) + delta, 0, MAX_SQUADS);
      if (m) s.counts[id] = m; else delete s.counts[id];
      st.support[T] = cleanSupport(st.support[T], s.army, s.counts);   // the last man of the army that could call it
      render();
    }
  }
  /** (round 122) A click in the formation's own controls. True when it was one. */
  function toeClick(t, T, st, s, e) {
    var X = window.Toe122, g = UI.g, o = t.closest('[data-tab]'), k;
    if (o) {
      var tab = o.dataset.tab;
      if (tab === s.mode) return true;
      if (tab === 'map') { s.mode = 'map'; if (s.mapArmy) s.army = s.mapArmy; }
      else if (tab === 'toe') {
        var fresh = !s.toe || X.FORMATIONS[s.toe.id].nat !== s.army;
        if (fresh) { var own = armyOfSide(g.units, T) === s.army || !s.toe; s.toe = freshToe(g, st, T, s.army, own); }
        s.mode = 'toe'; s.army = X.FORMATIONS[s.toe.id].nat;
        if (fresh) offer(g, st, T);
      } else {
        if (s.mode === 'toe') { s.counts = cleanCounts(countsOfToe(s, st), s.army); s.preset = null; }
        else if (!Object.keys(s.counts).length) s.counts = approx(g.units, T, s.army);
        s.mode = 'custom';
      }
      st.support[T] = cleanSupport(adaptSupport(st.support[T], s.army, s.counts), s.army, s.mode === 'custom' ? s.counts : null);
      return true;
    }
    if (s.mode !== 'toe') return false;
    var c = s.toe;
    if ((o = t.closest('[data-pane]'))) {
      s.pane = o.dataset.pane;
      var sc = document.querySelector('#bsetup [data-list="' + T + '"]');
      if (sc) sc.scrollTop = 0;
      return true;
    }
    if ((o = t.closest('[data-pl],[data-sq],[data-n],[data-str],[data-aid]')) || ((o = t.closest('[data-att]')) && o.dataset.att !== 'sug' && o.dataset.att !== 'day')) s.hand = true;      // (`handPicked`)
    if ((o = t.closest('[data-pl]'))) { if (c.off[o.dataset.pl]) delete c.off[o.dataset.pl]; else c.off[o.dataset.pl] = 1; return true; }
    if ((o = t.closest('[data-sq]'))) {                 // as raised -> veterans -> lost -> as raised
      k = o.dataset.sq;
      if (c.lost[k]) { delete c.lost[k]; delete c.vet[k]; } else if (c.vet[k] === 2) { delete c.vet[k]; c.lost[k] = 1; } else c.vet[k] = 2;
      return true;
    }
    if ((o = t.closest('[data-n]'))) {                  // how much of it is here; what goes with it follows, unless it was picked by hand
      c.n = +o.dataset.n; s.sized = true; c.off = {}; c.lost = {}; c.vet = {};
      if (s.auto || s.hist) offer(g, st, T);
      return true;
    }
    if ((o = t.closest('[data-str]'))) { c.str = +o.dataset.str; return true; }
    if ((o = t.closest('[data-q]'))) { c.q = o.dataset.q === 'x' ? null : +o.dataset.q; return true; }
    if ((o = t.closest('[data-tank]'))) { c.tank = +o.dataset.tank; return true; }
    if ((o = t.closest('[data-ride]'))) { c.ride = o.dataset.ride === '1'; return true; }
    if ((o = t.closest('[data-att]'))) { s.auto = o.dataset.att === 'sug'; s.hist = o.dataset.att === 'day' && !!s.base; if (s.auto || s.hist) offer(g, st, T); else c.att = {}; return true; }
    if ((o = t.closest('[data-aid]'))) {
      var d = t.closest('[data-d]'), a = X.ATTACH[o.dataset.aid], n;
      if (!d || !a) return true;
      var size = X.vehiclesOf(a), up = +d.dataset.d;
      if (size) {
        var L = X.ladder(a), v = Math.round((c.att[a.id] || 0) * size), to = v;
        if (e.shiftKey) to = v + up * size; else if (up > 0) to = L.filter(function (x) { return x > v; })[0]; else to = L.filter(function (x) { return x < v; }).pop();
        n = to == null ? v / size : clampI(to, 0, a.max * size) / size;
      } else n = clampI((c.att[a.id] | 0) + up * (e.shiftKey ? 5 : 1), 0, a.max);
      if (n) c.att[a.id] = n; else delete c.att[a.id];
      s.auto = false; s.hist = false;
      return true;
    }
    return false;
  }
  function onChange(e) {
    if (!UI || !UI.open) return;
    var sel = e.target;
    if (sel && sel.dataset && sel.dataset.map) {          // (25 Dec) another map
      var top = document.getElementById('mapSelect'), n = sel.value;
      if (!top || !n) return;
      close(); UI = null;
      top.value = n; top.dispatchEvent(new Event('change'));
      return;
    }
    if (sel && sel.dataset && sel.dataset.play) {         // (round 122, `playAs122`) the other side of this map: the same way as another map, and what was chosen here stays
      var list = document.getElementById('mapSelect'), G9 = UI.g, side = +sel.value;
      if (!list || !list.value || (side !== 1 && side !== 2) || side === G9.playerTeam) return;
      G9._playAs122 = { map: UI.state.map, team: side };
      turnedPlan = JSON.parse(JSON.stringify(memOf(G9, UI.state, {}))); turnedPlan.map = UI.state.map;
      close(); UI = null;
      list.dispatchEvent(new Event('change'));
      return;
    }
    if (sel && sel.dataset && UI.state.when) {            // (round 122) the formation, and the date limits
      var S = UI.state, X = window.Toe122;
      if (sel.dataset.form) {
        var q = S.sides[+sel.dataset.form], str = q.toe.str, ql = q.toe.q;
        q.toe = X.choice(sel.value, { str: str, q: ql }); q.auto = true; q.hist = false; q.base = null; q.sized = false; q.hand = false; UI.warn = '';
        offer(UI.g, S, +sel.dataset.form);
        render(); return;
      }
      if (sel.dataset.all) {
        S.all = !!sel.checked; DAY = S.all || !S.when.date ? null : S.when; UI.warn = '';
        for (var z = 1; z <= 2; z++) if (S.sides[z].toe) S.sides[z].toe = X.clean(S.sides[z].toe, S.when, S.all);
        render(); return;
      }
    }
    if (!sel || !sel.dataset || !sel.dataset.army) return;
    var T = +sel.dataset.army, st = UI.state, s = st.sides[T], army = sel.value;
    UI.warn = '';
    if (!NAT_NAME[army]) { setPreset(T, 'map'); render(); return; }
    if (st.when && s.mode !== 'custom') {                  // (round 122) another army: its own company of the day
      s.army = army; s.mode = 'toe'; s.toe = freshToe(UI.g, st, T, army, armyOfSide(UI.g.units, T) === army);
      if (X122(s.toe).nat !== army) s.toe = freshToe(UI.g, st, T, army, false);
      offer(UI.g, st, T);
      st.support[T] = cleanSupport(adaptSupport(st.support[T], army), army);
      render(); return;
    }
    var was = s.preset, built = s.mode === 'custom' && was == null && sameSide(army, s.army);
    s.army = army; s.view = 'all';
    // (round 114) a force built by hand keeps its squads when the lead changes
    // within its alliance; across the line they cannot come
    if (built) {
      st.support[T] = cleanSupport(adaptSupport(st.support[T], army, s.counts), army, s.counts);
      render();
      return;
    }
    st.support[T] = cleanSupport(adaptSupport(st.support[T], army), army);
    if (army === s.mapArmy && was === 'map') { render(); return; }
    var keep = was && was !== 'map' && was !== 'clear' ? was : 'combined';
    s.mode = 'custom'; s.preset = keep; s.counts = preset(army, keep);
    render();
  }
  function X122(c) { return window.Toe122.FORMATIONS[c.id] || {}; }
  function onKey(e) {
    if (!UI || !UI.open) return;
    if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); start(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); keepField(); return; }
    if (e.target && e.target.tagName === 'SELECT') return;   // arrow keys through the army list
    e.stopPropagation();                                      // nothing reaches the game while this is up
  }

  /** What was chosen on this screen, as it is remembered for the map, into `all`. */
  function memOf(g, st, all) {
    var T;
    all[st.map] = {
      fp: st.fp,   // (round 118) what the map fielded when this was chosen (`forcesPrint`)
      sides: {
        1: { mode: st.sides[1].mode, army: st.sides[1].army, counts: st.sides[1].counts, preset: st.sides[1].preset },
        2: { mode: st.sides[2].mode, army: st.sides[2].army, counts: st.sides[2].counts, preset: st.sides[2].preset },
      },
      support: st.support,
    };
    if (st.mission) all[st.map].mission = st.mission; else if (missionsOf(g)) all[st.map].std122 = true;   // (round 122)
    if (st.when) {                                       // (round 122) `v: 122`: 'map' here was a choice, not the lack of one
      all[st.map].v = 122; all[st.map].all = !!st.all;
      for (T = 1; T <= 2; T++) { all[st.map].sides[T].toe = st.sides[T].toe || null; all[st.map].sides[T].auto = st.sides[T].auto !== false; all[st.map].sides[T].hist = !!st.sides[T].hist; all[st.map].sides[T].hand = !!st.sides[T].hand; all[st.map].sides[T].sized = !!st.sides[T].sized; }
    }
    return all[st.map];
  }
  function start() {
    var st = UI.state, g = UI.g;
    for (var T = 1; T <= 2; T++) {
      var s = st.sides[T];
      if ((s.mode === 'custom' && !counted(s.counts).squads)
        || (s.mode === 'toe' && !window.Toe122.build(s.toe, st.when, st.all).some(function (x) { return x.squads.some(function (q) { return q.on; }); }))) {
        UI.warn = 'Side ' + T + ' has nothing to fight with — pick a preset or add squads.';
        render();
        return;
      }
    }
    var all = loadAll();
    memOf(g, st, all);
    if (st.when) { lastPlan = JSON.parse(JSON.stringify(all[st.map])); lastPlan.map = st.map; }
    if (!st.edited) saveAll(all);
    close();
    setMission(g, st);                                   // (round 122) its zones first, then the forces in them
    var placed = g.applyBattleSetup({ sides: st.sides, support: st.support, when: st.when, all: st.all });
    finish(true, placed);
  }
  function keepField() {
    var st = UI.state;
    if (st && st.when) lastPlan = { map: st.map, v: 122, all: !!st.all, sides: { 1: { mode: 'map' }, 2: { mode: 'map' } }, support: st.support, mission: st.mission, std122: !st.mission && !!missionsOf(UI.g) };
    close(); setMission(UI.g, UI.state); finish(false, null);
  }
  function close() {
    if (!UI) return;
    UI.open = false;
    var el = document.getElementById('bsetup');
    if (el) { el.classList.remove('on'); el.innerHTML = ''; }
    window.removeEventListener('keydown', onKey, true);
  }
  /** Into the battle. From the editor `then` is `setMode('play')`, which
   *  readies the flags and the defence and takes the restart snapshot; on a
   *  field already in play that is done here. */
  function finish(applied, placed) {
    var g = UI.g, then = UI.then, st = UI.state, reason = UI.reason, ready = false;
    UI = null;
    if (organised122(g)) for (var T = 1; T <= 2; T++) window.Toe122.groups(g, T);   // (round 122) every squad its platoon
    /** Into play. `proceed({ paused: true })` does all of it and leaves the
     *  game paused — for the deployment phase, which goes on from there; the
     *  second call starts the clock, with the restart snapshot taken again
     *  where the player has put his men. */
    var proceed = function (opts) {
      proceedNow(opts);
      if (organised122(g) && g.battleSnapshot) g.battleSnapshot.org122 = orgOf(g);
    };
    var proceedNow = function (opts) {
      if (ready) g.battleSnapshot = g.serialize();
      else {
        ready = true;
        if (then) { then(); }
        else if (applied || g.mission122) {
          g._setupVictoryPoints();
          g._prepareDefence();
          if (g._activateRoutes) g._activateRoutes();
          g.battleSnapshot = g.serialize();
          g.battleOver = false; g.battleActive = false;
        }
        if (applied && placed && g.ui && g.ui.toast) {
          var n = (placed[1] || 0) + (placed[2] || 0);
          if (n) g.ui.toast('Battle setup: ' + n + ' squads deployed');
        }
      }
      g.paused = false;
      if (opts && opts.paused) g.paused = true;
    };
    // (round 122) `BattleSetup.onFinish(state, proceed)`: whoever sets it takes
    // the battle from here (the deployment phase) and calls `proceed` when it
    // is done. One that returns false, or throws, leaves the battle to start.
    var hook = window.BattleSetup.onFinish;
    if (typeof hook === 'function') {
      var s = { game: g, reason: reason, applied: !!applied, placed: placed || null, map: st && st.map, mission: (st && st.mission) || null,
        sides: st && st.sides, support: st && st.support };
      try { if (hook(s, proceed) !== false) return; } catch (e) { console.warn('[BattleSetup] onFinish failed:', e); }
    }
    proceed();
  }

  /** (round 122) THE ORDER OF BATTLE, FOR A RESTART. A snapshot keeps the men
   *  and not their squads, so ↺ Battle used to come back cut into sections by
   *  the squad layer: no platoons, no names, and an order drawn for "1st Squad"
   *  had nobody to go to. The squads are written down by the men's places in the
   *  snapshot's own list and put together again. */
  function orgOf(g) {
    var ix = new Map(), n = 0;
    g.units.forEach(function (u) { if (u.alive) ix.set(u, n++); });
    return { n: n, squads: g.squads.map(function (sq) {
      var o = { m: sq.members.filter(function (u) { return ix.has(u); }).map(function (u) { return ix.get(u); }) };
      ['name', 'tmpl', 'group', 'vet', 'uid', 'platoon', 'platoonName', 'formationName', 'arm122', 'initial'].forEach(function (k) { if (sq[k] !== undefined) o[k] = sq[k]; });
      if (sq.members.some(function (u) { return u._echelon; })) o.ech = 1;
      return o;
    }).filter(function (o) { return o.m.length; }) };
  }
  function restoreOrg(g) {
    var org = g.battleSnapshot && g.battleSnapshot.org122, men = g.units.filter(function (u) { return u.alive; });
    if (!org || men.length !== org.n || !g.squads.length) return false;
    var C = g.squads[0].constructor;
    org.squads.forEach(function (o) {
      var sq = new C(g, o.m.map(function (i) { return men[i]; }));
      if (sq.ccInit) sq.ccInit();
      for (var k in o) if (k !== 'm' && k !== 'ech') sq[k] = o[k];
      if (o.ech) sq.members.forEach(function (u) { u._echelon = true; });
      g.squads.push(sq);
    });
    g.squads = g.squads.filter(function (sq) { return sq.members.length; });
    return true;
  }

  function whenBriefingClosed(fn) {
    var b = document.body;
    if (!b.classList.contains('briefing')) { fn(); return; }
    var mo = new MutationObserver(function () {
      if (b.classList.contains('briefing')) return;
      mo.disconnect();
      fn();
    });
    mo.observe(b, { attributes: true, attributeFilter: ['class'] });
  }
  function ensureEl() {
    var el = document.getElementById('bsetup');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'bsetup';
    el.addEventListener('click', onClick);
    el.addEventListener('change', onChange);
    // the field under the screen is not to be clicked or scrolled through it
    el.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true });
    document.body.appendChild(el);
    return el;
  }
  /** `Game.battleSetup(reason, then)`: the screen, before a new battle. The
   *  game is paused until it closes; `then` runs after it closes either way
   *  (Play from the editor passes `setMode('play')`). Reasons: 'play', 'map',
   *  'restart'. Returns whether the screen will show. */
  function openSetup(reason, then) {
    var g = this;
    if (g.campaign || g._campaignLive || typeof document === 'undefined' || g.battleSetupOff) {
      if (then) then();
      return false;
    }
    if (UI && UI.open) close();
    syncArmies();
    if (reason === 'restart') { try { restoreOrg(g); } catch (e) { console.warn('[BattleSetup] order of battle not restored:', e); } }   // (round 122)
    g.paused = true;
    var me = UI = { g: g, reason: reason || 'play', then: then || null, open: false, pending: true, warn: '' };
    whenBriefingClosed(function () {
      if (UI !== me || !me.pending) return;
      g.paused = true;                 // Space during the briefing unpaused it
      me.pending = false; me.open = true;
      me.state = initialState(g, me.reason);
      turnedPlan = null;
      ensureEl().classList.add('on');
      window.addEventListener('keydown', onKey, true);
      render();
    });
    return true;
  }

  function injectStyles() {
    if (typeof document === 'undefined' || document.getElementById('bsetupCss')) return;
    var st = document.createElement('style');
    st.id = 'bsetupCss';
    st.textContent = [
      '#bsetup{position:fixed;inset:0;z-index:950;display:none;background:rgba(5,8,11,.74);',
      '  font:13px/1.45 ui-serif,Georgia,"Times New Roman",serif;color:#c3d2dd;overflow:auto;padding:16px}',
      '#bsetup.on{display:block}',
      // the card fits the window: the squad lists scroll, the head, the fire
      // support and the buttons stay on screen
      '.bs-card{max-width:1180px;margin:0 auto;background:rgba(12,17,23,.95);border:1px solid #2b3a49;border-radius:8px;',
      '  box-shadow:0 20px 60px rgba(0,0,0,.6);display:flex;flex-direction:column;max-height:calc(100vh - 32px);min-height:0}',
      '.bs-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding:12px 22px 10px;border-bottom:1px solid #22303d;flex:none}',
      '.bs-op{font:10px/1 ui-monospace,Menlo,monospace;letter-spacing:2.4px;text-transform:uppercase;color:#c8a060}',
      '.bs-title{font-size:24px;font-weight:700;letter-spacing:.5px;margin:5px 0 1px;color:#e8dcc4}',
      '.bs-map{display:block;max-width:100%;margin:5px 0 4px -9px;padding:2px 34px 2px 8px;font-family:inherit;cursor:pointer;border:1px solid #2b3a49;border-radius:4px;-webkit-appearance:none;appearance:none;',
      '  background:rgba(255,255,255,.03) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27%3E%3Cpath d=%27M1 1l5 5 5-5%27 fill=%27none%27 stroke=%27%23c8a060%27 stroke-width=%271.6%27/%3E%3C/svg%3E") no-repeat right 11px center}',
      '.bs-map:hover,.bs-map:focus{border-color:#c8a060;outline:none}.bs-map option,.bs-map optgroup{font-size:13px;font-weight:400;background:#121a22;color:#e8dcc4}.bs-map optgroup{color:#c8a060;font-weight:700}',
      '.bs-play{display:inline-block;margin:0 0 5px;font-size:13px;color:#c8a060}.bs-play select{margin-left:6px;padding:3px 6px;font:inherit;color:#e8dcc4;background:#121a22;border:1px solid #2b3a49;border-radius:4px;cursor:pointer}.bs-play select:hover,.bs-play select:focus{border-color:#c8a060;outline:none}',
      '.bs-sub{font-size:12px;color:#8a9dad;font-style:italic}',
      '.bs-keys{font:10px/1.7 ui-monospace,Menlo,monospace;color:#6f8598;text-align:right;white-space:nowrap}',
      '.bs-body{display:grid;grid-template-columns:1fr 1fr;flex:1;min-height:0}',
      '.bs-side{padding:10px 18px 10px;min-width:0;min-height:0;display:flex;flex-direction:column}',
      '.bs-side+.bs-side{border-left:1px solid #22303d}',
      '.bs-sh{display:flex;align-items:center;gap:9px;margin-bottom:8px}',
      '.bs-sw{width:12px;height:12px;border-radius:3px;display:block;flex:none}',
      '.bs-sh b{font-size:15px;color:#e8dcc4;flex:1;min-width:0}',
      '.bs-sh select{background:#121a22;color:#cfe0ee;border:1px solid #2f4050;border-radius:4px;font:12px ui-serif,Georgia,serif;padding:3px 6px}',
      '.bs-pre{display:flex;flex-wrap:wrap;gap:5px;margin:2px 0 8px}',
      '.bs-arm{display:flex;flex-wrap:wrap;align-items:center;gap:5px;padding:6px 2px 5px}',
      '.bs-arm span{font:9.5px/1 ui-monospace,Menlo,monospace;letter-spacing:1.6px;text-transform:uppercase;color:#8a9dad;margin-right:3px}',
      '.bs-pre i,.bs-arm i{font:10px/1 ui-monospace,Menlo,monospace;letter-spacing:.5px;font-style:normal;padding:5px 8px;border:1px solid #2f4050;',
      '  border-radius:4px;color:#9fb3c4;cursor:pointer;user-select:none}',
      '.bs-pre i:hover,.bs-arm i:hover{border-color:#c8a060;color:#e2c088}',
      '.bs-pre i.on,.bs-arm i.on{border-color:#c8a060;color:#e2c088;background:rgba(200,160,96,.13)}',
      '.bs-sum{font:11px/1.4 ui-monospace,Menlo,monospace;color:#c8a060;padding:4px 2px 6px;border-bottom:1px solid #22303d}',
      '.bs-own{font-size:11.5px;color:#93a7b8;font-style:italic;padding:6px 2px 4px}',
      '.bs-list{flex:1;min-height:90px;overflow:auto;font:11px/1.35 ui-monospace,Menlo,monospace;padding-right:4px}',
      // (round 115) the reinforcement list's dark scrollbar, not the system's white one
      '.bs-list::-webkit-scrollbar{width:7px}.bs-list::-webkit-scrollbar-thumb{background:#3a4658;border-radius:4px}',
      '.bs-cat{display:flex;justify-content:space-between;align-items:baseline;padding:9px 2px 3px;font-size:9.5px;letter-spacing:1.6px;',
      '  text-transform:uppercase;color:#8a9dad;border-top:1px solid #1d2832}',
      '.bs-cat u,.bs-fs h4 u{text-decoration:none;color:#5f7286;letter-spacing:.4px;text-transform:none;cursor:pointer}',
      '.bs-cat u:hover,.bs-fs h4 u:hover{color:#c8a060}',
      '.bs-row{display:grid;grid-template-columns:minmax(0,1fr) auto 78px;gap:8px;align-items:center;padding:3px 2px;border-bottom:1px solid #161f28}',
      '.bs-row.tg{grid-template-columns:28px minmax(0,1fr) auto 78px}',
      '.bs-row em{font-style:normal;font-size:9px;letter-spacing:.3px;color:#7d90a2;white-space:nowrap}',
      // (round 115) a name too long for its box takes a second line: an ellipsis hid
      // the battery's own word ("81mm Mortar Batt…") at a 1024 px window
      '.bs-row b{color:#cfe0ee;font-weight:600;overflow-wrap:break-word;min-width:0}',
      '.bs-row.has b{color:#e2c088}',
      '.bs-men{color:#6f8598;font-size:10px;text-align:right;white-space:nowrap}',
      '.bs-ctl{display:flex;align-items:center;justify-content:flex-end;gap:6px}',
      '.bs-ctl i{font-style:normal;width:18px;height:18px;line-height:17px;text-align:center;border:1px solid #2f4050;border-radius:3px;',
      '  cursor:pointer;color:#9fb3c4;user-select:none}',
      '.bs-ctl i:hover{border-color:#c8a060;color:#e2c088}',
      '.bs-ctl u{text-decoration:none;min-width:18px;text-align:center;color:#e8dcc4}',
      '.bs-ctl u.z{color:#4a5a6a}',
      '.bs-fs{margin-top:8px;font:11px/1.35 ui-monospace,Menlo,monospace;flex:none;border-top:1px solid #22303d}',
      '.bs-fsg{display:grid;grid-template-columns:1fr 1fr;column-gap:16px}',
      '.bs-fsg .bs-row{grid-template-columns:minmax(0,1fr) 66px}',
      '.bs-fs h4{display:flex;justify-content:space-between;font:10px/1 ui-monospace,Menlo,monospace;letter-spacing:2px;',
      '  text-transform:uppercase;color:#c8a060;margin:6px 0 4px;font-weight:normal}',
      '.bs-mission{flex:none}',
      // (round 122) the formation: the select, the company, its platoons as rows of squad chips
      '.bs-card.bt{max-width:1240px}',
      '.bt-all{font-style:normal;cursor:pointer;white-space:nowrap}.bt-all input{vertical-align:-2px;margin:0 2px 0 0;accent-color:#c8a060}',
      '.bt-pick{display:flex;margin:6px 0 5px}',
      '#bsetup .bt-sel{flex:1;min-width:0;font:700 14px var(--u7-font,ui-serif,Georgia,serif);padding:6px 8px;background:var(--u7-raise,#121a22);color:var(--u7-text,#e8dcc4);border:1px solid var(--u7-khaki-dim,#c8a060);border-radius:3px}',
      '.bt-id{display:flex;flex-wrap:wrap;align-items:baseline;gap:1px 10px}.bt-id b{color:var(--u7-khaki,#e2c088);font-size:13px}.bt-id span{font-size:10.5px;color:var(--u7-faint,#6f8598)}',
      '.bt-line{font-size:11.5px;line-height:1.4;color:var(--u7-dim,#93a7b8);margin:2px 0 3px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}',
      '.bt-str{font-size:11px;color:var(--u7-dim,#8a9dad);line-height:1.4;margin-bottom:4px}.bt-str b{color:var(--u7-text,#cfe0ee)}.bt-str span{color:var(--u7-faint,#6f8598)}',
      '.bt-late{font-size:11px;color:var(--u7-warn,#e8944a);margin-bottom:4px}',
      '.bt-opts{display:flex;flex-wrap:wrap;gap:4px 14px;margin:1px 0 5px}',
      '.bt-o{display:inline-flex;flex-wrap:wrap;align-items:center;gap:3px}.bt-o u{text-decoration:none;font-size:10px;letter-spacing:.4px;color:var(--u7-faint,#6f8598);margin-right:3px}',
      '.bt-o i,.bt-q{font-style:normal;font-size:10.5px;line-height:1;padding:4px 6px;border:1px solid var(--u7-line,#2f4050);border-radius:2px;color:var(--u7-dim,#9fb3c4);cursor:pointer;user-select:none}',
      '.bt-o i:hover,.bt-q[data-sq]:hover{border-color:var(--u7-khaki-dim,#c8a060);color:var(--u7-text,#fff)}',
      '.bt-o i.on{border-color:var(--u7-khaki,#c8a060);color:var(--u7-khaki,#e2c088);background:rgba(200,160,96,.13)}',
      '.bt .bs-side>*{flex:none}.bt .bs-side>.bs-list{flex:1 1 auto}',
      '.bt-list{min-height:120px}.bt-list .bs-fs{border-top:0;margin-top:0}',
      '.bt-panes{display:flex;gap:2px;border-bottom:1px solid var(--u7-line,#2f4050);margin-top:2px}',
      '.bt-panes i{font-style:normal;font-size:12px;font-weight:600;line-height:1;padding:7px 11px 6px;cursor:pointer;user-select:none;color:var(--u7-dim,#8a9dad);border:1px solid transparent;border-bottom:0;border-radius:3px 3px 0 0}',
      '.bt-panes i b{margin-left:6px;font-size:11px;color:var(--u7-faint,#6f8598)}.bt-panes i:hover{color:var(--u7-text,#fff)}',
      '.bt-panes i.on{color:var(--u7-text,#e8dcc4);background:var(--u7-raise,#141c25);border-color:var(--u7-line,#2f4050)}.bt-panes i.on b{color:var(--u7-khaki,#c8a060)}',
      '#bsetup:has(.bt){color-scheme:dark}',
      '.bt-pl{display:grid;grid-template-columns:17px minmax(84px,118px) minmax(0,1fr);grid-template-rows:auto 1fr;gap:0 6px;align-items:start;padding:5px 0 4px;border-bottom:1px solid rgba(80,96,90,.28)}',
      '.bt-pl>u{grid-row:1/3;text-decoration:none;cursor:pointer;font-size:14px;line-height:17px;color:var(--u7-khaki,#c8a060)}.bt-pl.lent>u{cursor:default}',
      '.bt-pl>b{color:var(--u7-text,#e8dcc4);font-size:12px;line-height:1.25;padding-top:1px;overflow-wrap:anywhere}',
      '.bt-pl>em{grid-column:2;font-style:normal;font-size:10px;line-height:1.3;color:var(--u7-faint,#6f8598)}',
      '.bt-pl>div{grid-column:3;grid-row:1/3;display:flex;flex-wrap:wrap;gap:3px}',
      '.bt-pl.off>b,.bt-pl.off>div{opacity:.4}',
      '.bt-q{background:var(--u7-raise,#141c25);color:var(--u7-text,#cfe0ee);padding:4px 5px 4px 7px;white-space:nowrap}.bt-q b{font-weight:700;color:var(--u7-khaki,#c8a060);margin-left:5px}',
      '.bt-q.v{border-color:var(--u7-khaki,#c8a060)}.bt-q.g{color:var(--u7-dim,#93a7b8)}.bt-q.x{text-decoration:line-through;opacity:.5;border-style:dashed}.bt-q.x b{color:inherit}',
      '.bs-cat u.on{color:var(--u7-khaki,#c8a060)}',
      '.bt-ac{font-size:10px;letter-spacing:.3px;color:var(--u7-faint,#6f8598);padding:6px 2px 1px}',
      '.bt-ag{display:grid;grid-template-columns:1fr 1fr;column-gap:16px}',
      '.bt-ag .bs-row{grid-template-columns:minmax(0,1fr) 82px}',
      '.bt-ag .bs-row small{display:block;font-weight:400;font-size:9.5px;line-height:1.2;color:var(--u7-faint,#6f8598)}.bt-ag .bs-ctl u{min-width:26px}.bt-ag .bs-ctl u s{text-decoration:none;font-weight:400;color:var(--u7-faint,#6f8598)}',
      // a low window: the words go before the squads do
      '@media (max-height:800px){#bsetup .bt .bs-body{overflow-y:auto}#bsetup .bt .bs-head{padding:7px 22px 6px}#bsetup .bt .bs-op{display:none}#bsetup .bt .bs-title{font-size:18px;margin:0}#bsetup .bt .bs-side{padding:7px 16px 6px}#bsetup .bt .bs-sh{margin-bottom:5px}',
      '  .bt-line{-webkit-line-clamp:1}#bsetup .bt .bs-foot{padding:6px 22px}#bsetup .bt .bs-pre{margin:0 0 4px}#bsetup .bt .bs-sum{padding:2px 2px 4px}.bt-pick{margin:4px 0 3px}#bsetup .bt-sel{padding:4px 8px}}',
      // a narrow one: the squads go under the platoon's name
      '@media (max-width:1100px){.bt-pl{grid-template-columns:17px minmax(0,1fr) auto;row-gap:3px}.bt-pl>em{grid-column:3;grid-row:1;padding-top:2px}.bt-pl>div{grid-column:2/4;grid-row:2}}',
      '@media (max-width:900px){.bt-ag{grid-template-columns:1fr}}',
      '@media (max-width:1100px) and (min-height:801px){.bt-line{-webkit-line-clamp:4}}',      // a tall narrow window has the room: the whole line, no "..."
      // the mission row (assets/missions122.js) in this screen's own letters
      'body.ui117.u7m #bsetup .m122 i{font:600 var(--u7-t-sm)/1 var(--u7-font);letter-spacing:.2px;padding:5px 8px;border-color:var(--u7-line);border-radius:2px;color:var(--u7-text)}',
      'body.ui117.u7m #bsetup .m122 i.on{border-color:var(--u7-khaki);background:var(--u7-khaki);color:#14150f}',
      'body.ui117.u7m #bsetup .m122-h{font:700 var(--u7-t-cap)/1 var(--u7-font);letter-spacing:1.6px;color:var(--u7-khaki)}body.ui117.u7m #bsetup .m122{border-color:var(--u7-line)}',
      'body.ui117.u7m #bsetup .m122-s{color:var(--u7-dim);font-size:12px;margin-top:6px}body.ui117.u7m #bsetup .m122-s b{color:var(--u7-text)}body.ui117.u7m #bsetup .m122-s em{font:600 10px/1 var(--u7-font);color:var(--u7-khaki)}',
      '.bs-note3{font-size:11px;color:#6f8598;font-style:italic;padding:0 22px 10px}',
      '.bs-foot{display:flex;justify-content:flex-end;align-items:center;gap:10px;padding:10px 22px;border-top:1px solid #22303d;flex:none}',
      '.bs-warn{flex:1;color:#e8944a;font-size:12px}',
      '.bs-foot button{font:12px ui-serif,Georgia,serif;padding:7px 14px;border-radius:5px;cursor:pointer;border:1px solid #2f4050;',
      '  background:#121a22;color:#9fb3c4}',
      '.bs-foot button:hover{border-color:#c8a060;color:#e2c088}',
      '.bs-foot button.go{border-color:#c8a060;color:#14100a;background:#c8a060;font-weight:700}',
      '.bs-foot button.go:hover{background:#e2c088;color:#14100a}',
      // a narrow window stacks the sides and lets the whole card scroll
      '@media (max-width:760px){.bs-card{max-height:none}.bs-body{grid-template-columns:1fr}.bs-fsg{grid-template-columns:1fr}',
      '  .bs-side+.bs-side{border-left:0;border-top:1px solid #22303d}.bs-list{max-height:50vh}',
      '  .bs-head{flex-direction:column;align-items:flex-start}.bs-keys{text-align:left}.bt-list{max-height:none}}',
    ].join('\n');
    document.head.appendChild(st);
  }

  /** The planning half alone (the tests). */
  function use(api) { A = api; syncArmies(); return true; }
  function install(api) {
    if (installed) return true;
    use(api);
    var P = api.Game.prototype;
    P.battleSetup = openSetup;
    P.applyBattleSetup = applyPlan;
    injectStyles();
    installed = true;
    return true;
  }

  window.BattleSetup = {
    install: install, use: use,
    armyOf: armyOf, sideArmy: sideArmy, templatesOf: templatesOf, baseOf: baseOf, preset: preset, approx: approx,
    counted: counted, onField: onField, supportFor: supportFor, defaultSupport: defaultSupport, adaptSupport: adaptSupport,
    hullRoom: hullRoom, apart: apart, walkOver: walkOver, mapGave: mapGave, headsSide: headsSide, weighSide: weighSide, handPicked: handPicked, FIELD122: FIELD122, harvestZones: harvestZones, fieldZones: fieldZones, facing: facing, expand: expand, layout: layout,
    comrades: comrades, sameSide: sameSide, rosterOf: rosterOf, perArmy: perArmy, cleanCounts: cleanCounts, syncArmies: syncArmies,
    PRESETS: PRESETS, NATIONS: NATIONS, ALLIANCES: ALLIANCES, STORE: STORE,
    onFinish: null,          // (round 122) function (state, proceed): the deployment phase takes the battle from here
    zoneCells: zoneCells, zoneLines: zoneLines, settle: settle, missionsOf: missionsOf,
    initialState: initialState, roleIn: roleIn, orgOf: orgOf, restoreOrg: restoreOrg, countsOfToe: countsOfToe,
    state: function () { return UI && UI.open ? UI.state : null; }, forget: function () { lastPlan = null; },
    isOpen: function () { return !!(UI && (UI.open || UI.pending)); },
  };
})();
