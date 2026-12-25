/* Round 122, CAMPAIGN: the link between the campaign (`Op122`, `OpScreens122`) and the game.
 *
 *   OpLive122.install({ game, Game, UI, MAPS, UNIT_DEFS, cellCenter }) called by assets/campaign.js when it is installed
 *   OpLive122.open(id | null, { player, diff, unlimited, weather })   a new campaign (id), or the saved one (null, or `resume(id)`)
 *   OpLive122.fight(st, battle)                                 the battle on its map; its result comes back by itself
 *   OpLive122.row(o), OpLive122.pick(event, o)                  the picker's entry and its clicks
 *
 * SWITCH: `game.op122` (default OFF). Off: the picker does not offer it, and nothing here runs.
 *
 * A MAP SERVES A BATTLEFIELD when its definition says `serves122: ['<campaign>:<battlefield>']` (and, if it is only for some days, `days122: [first,
 * last]`, 0 the first day) and it is in MAPS; the battlefield's own
 * `maps: [name | { name, att, from, day: [a, b] }]` come after that, or choose between two maps of one place. No map: the staff decides
 * the battle by the rules, and the screen says so.
 *
 * THE BATTLE: the map's own men stay away (`campaignDeploy`), the mission is set as the campaign has it, the battlegroups go on the ground
 * platoon by platoon at the strength they have, the deployment phase opens, and the mission's verdict ends it, or the day does (`ends`): a beaten side
 * is seen to go back, and the player is asked about his own. Every
 * man carries the name of his squad (`u.op122`), because sections merge during a battle and a count by section would lose the men who changed theirs.
 */
(function () {
  'use strict';
  var W = window, L = { G: null, on: null, was: null }, ARM = { rifle: 'infantry', command: 'hq', mg: 'weapons', mortar: 'weapons', at: 'at', atgun: 'at', arty: 'artillery', armour: 'armour', recon: 'recon', transport: 'transport', engineer: 'engineers', engineers: 'engineers', sniper: 'weapons' };
  function A() { return W.Op122; }
  function game() { return L.G && L.G.game; }
  function on() { var g = game(); return !!(g && g.op122 === true && A() && W.OpScreens122 && A().list().length); }

  // ---------------------------------------------------------------------------
  // THE SAVE
  // ---------------------------------------------------------------------------
  function keyOf(id) { var X = A().get(id); return (X && X.D.saveKey) || 'tc_op122_' + id; }
  function save(st) { try { W.localStorage.setItem(keyOf(st.op), JSON.stringify(st)); return true; } catch (e) { return false; } }
  function load(id) {
    try { var raw = W.localStorage.getItem(keyOf(id)), st = raw ? JSON.parse(raw) : null; return st ? A().revive(st) || null : null; } catch (e) { return null; }
  }

  // ---------------------------------------------------------------------------
  // WHICH MAP
  // ---------------------------------------------------------------------------
  function mapIndex(name) { var M = L.G ? L.G.MAPS : []; for (var i = 0; i < M.length; i++) if (M[i].name === name) return i + 1; return 0; }
  /** `Op122.maps`: the map for a battle, or null. */
  function mapFor(own, place, b) {
    var M = L.G ? L.G.MAPS : [], c = [], rule = {};
    own.forEach(function (o) { rule[o.name || o] = o.name ? o : {}; });
    M.forEach(function (m) { if (m && m.name && ((m.serves122 || []).indexOf(place) >= 0 || rule[m.name])) c.push(m); });
    c = c.map(function (m) {
      var r = rule[m.name] || {}, k = 0, ok = true;
      if (r.att != null) { if (r.att === b.att) k += 2; else ok = false; }
      if (r.from != null) { if (b.att && b.from[b.lead[b.att]] === r.from) k += 4; else ok = false; }
      var dy = r.day || m.days122; if (dy) { if (b.day >= dy[0] && b.day <= dy[1]) k += 3; else ok = false; }
      if (m.hist122 && m.hist122.attacker === b.att) k += 1;
      return { m: m, k: k, ok: ok };
    }).filter(function (q) { return q.ok; }).sort(function (a, d) { return d.k - a.k; });
    return c.length ? c[0].m.name : null;
  }

  // ---------------------------------------------------------------------------
  // THE BATTLE
  // ---------------------------------------------------------------------------
  function cat(t) { var x = W.Squads.TEMPLATES[t]; return x ? x.cat : 'rifle'; }
  function hull(t) { var d = L.G.UNIT_DEFS[t]; return !!(d && (d.vehicle || d.towed)); }
  /** WHAT A SQUAD IS CALLED ON THE FIELD. Two companies have six No. 1 Sections between them, so a rifle squad goes by the man who leads it, as in the
   *  force list and the report; so does a headquarters. A weapon, a gun or a troop of tanks is known by what it is. */
  function called(q) { return q.lead && !q.veh && /^((No\. \d+|\d+(st|nd|rd|th|\.)) \S+|.*\bHQ|Kompanietrupp|Zugtrupp)$/.test(q.name) ? q.lead : q.name; }
  /** A side's battlegroups as `Toe122.lay` takes them: platoons by arm, the supporting battlegroups as the second wave. */
  function groupsFor(st, b, s) {
    var O = A(), X = O.get(st.op), F = O.field(st, b, s), out = [], two = b.sides[s].slice(0, O.ACTIVE).length > 1;
    b.sides[s].slice(0, O.ACTIVE).forEach(function (gid, gi) {
      var f = st.groups[gid].force;
      f.platoons.forEach(function (p, pi) {
        var by = {}, keys = [];
        p.slots.forEach(function (u) {
          var q = u && f.squads[u], k;
          if (!q || !q.men || !F[gid] || !F[gid][u]) return;
          k = p.add || p.arm === 'other' ? ARM[cat(q.t)] || 'infantry' : p.arm;
          if (!by[k]) { by[k] = []; keys.push(k); }
          var men = O.unpack(q.men);
          by[k].push({ key: gid + ':' + u, t: q.t, men: men, full: O.count(q.est), name: q.name, call: called({ name: q.name, lead: q.lead, veh: men.every(hull) }), vet: q.vet, veh: men.every(hull), on: true, gid: gid, uid: u, lead: q.lead });
        });
        keys.forEach(function (k) { out.push({ key: gid + pi + k, name: (two ? X.G[gid].short + ': ' : '') + p.name, arm: k, squads: by[k], wave: gi > 0, off: false, formation: X.G[gid].name }); });
      });
    });
    return out;
  }
  /** Cells along a side of the loaded field, from the game's own cell to world. */
  function gridN() { var c = L.G.cellCenter, t = c(1) - c(0); return Math.round(1 - 2 * c(0) / t); }
  function mid(rs) { var x = 0, z = 0; rs.forEach(function (r) { x += r.cx != null ? r.cx : (r.x0 + r.x1) / 2; z += r.cz != null ? r.cz : (r.z0 + r.z1) / 2; }); return { x: x / rs.length, z: z / rs.length }; }
  function inside(rs, x, z) { return rs.some(function (r) { return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1; }); }
  /** WHAT THE DAYS BEFORE HAVE DONE TO THEM. Supply and rest counted in the rules' odds and nowhere else: a battlegroup without a round left took the
   *  field with full pouches as soon as the player led it. So it goes in as it is: short of ammunition with fewer rounds (small arms, bombs, shells,
   *  grenades), tired with less nerve to spend. The same four steps as the rules'. */
  var LOAD = [0.3, 0.6, 0.9, 1], WORN = [0, 0.1, 0.25, 0.4], CARRY = ['apAmmo', 'heAmmo', 'subAmmo', 'gunAmmo', 'sideAmmo', 'nades'];
  function step(v, d) { return Math.max(0, Math.min(3, v == null ? d : v)); }
  function asTheyAre(u, G) {
    var k = LOAD[step(G.ammo, 3)], w = WORN[step(G.tired, 0)], some = function (n) { return Math.max(1, Math.round(n * k)); }, split = u.apAmmo > 0 && u.apAmmo < Infinity && u.heAmmo < Infinity;
    if (k < 1) {
      CARRY.forEach(function (p) { if (u[p] > 0 && u[p] < Infinity) u[p] = some(u[p]); });
      if (u.ammo > 0 && u.ammo < Infinity) u.ammo = split ? u.apAmmo + u.heAmmo + (u.subAmmo || 0) : some(u.ammo);
      if (u.mag < Infinity && u.mag > u.ammo) u.mag = u.ammo;
      if (u.sideMag > u.sideAmmo) u.sideMag = u.sideAmmo;
    }
    if (w) u.strain = Math.max(u.strain || 0, w);
  }
  /** Both sides on the ground, in their mission's zones. Returns the squads placed by side. */
  function deploy(g, st, b) {
    var BS = W.BattleSetup, T1 = W.Toe122, N = gridN(), zones = BS.harvestZones(g.mapDef, N), rects = {}, cen = {}, n = { 1: 0, 2: 0 };
    [1, 2].forEach(function (s) {
      rects[s] = BS.zoneCells(g, s, N); if (rects[s] && !rects[s].length) rects[s] = null;
      if (!zones[s] || !zones[s].length) zones[s] = [{ cx: N / 2, cz: s === 1 ? N * 0.85 : N * 0.15, w: 1 }];
      cen[s] = mid(rects[s] || zones[s]);
    });
    [1, 2].forEach(function (s) {
      var fwd = BS.facing(cen[s], cen[s === 1 ? 2 : 1], s), gr = groupsFor(st, b, s), R = rects[s];
      if (R) zones[s] = BS.zoneLines(R, fwd);
      if (!gr.length) return;
      var spots = T1.lay(gr, zones[s], fwd, N);
      spots.forEach(function (p) { p.hull = p.s.men.some(hull); });
      BS.settle(g, spots, R, N, fwd);
      var at = function (p) { return gr.indexOf(p.g) * 1000 + p.g.squads.indexOf(p.s); };
      spots.sort(function (p, q) { return at(p) - at(q); });
      spots.forEach(function (p) {
        var q = p.s, sq = g.spawnSquad(q.t, s, p.x, p.z, {
          spacing: q.veh ? 6 : 2, men: q.men, vet: q.vet, name: q.call || q.name, initial: q.full, platoon: gr.indexOf(p.g), platoonName: p.g.name, uid: q.key,
          clear: function (x, z, type, tight) { return x > 1 && z > 1 && x < N - 2 && z < N - 2 && (!R || inside(R, x, z)) && (!hull(type) || BS.hullRoom(g, x, z, N, tight, fwd)); },
        });
        if (!sq) return;
        sq.campaignUid = q.key; sq.formationName = p.g.formation; sq.arm122 = p.g.arm; sq.leader122 = q.lead || '';
        sq.members.forEach(function (u) { u.op122 = q.key; asTheyAre(u, st.groups[q.gid]); });
        (L.on.sent[q.gid] || (L.on.sent[q.gid] = {}))[q.uid] = sq.members.map(function (u) { return u.type; });
        n[s]++;
      });
    });
    return n;
  }

  /** WHOSE EACH OBJECTIVE IS WHEN A FIGHT GOES ON FROM YESTERDAY: as many for each side as the campaign says it held at nightfall, the ones
   *  nearest its own lines. `F`: [{x, z, own, key}], `Z`: { 1: [rect], 2: [rect] } in the same units. On the first day of a battlefield, and in
   *  an ambush, the mission's own answer stands. Returns the side the objectives are to be taken from, or 0 when nothing was changed. */
  function share(b, F, Z, type) {
    if (!b.was || type === 'ambush' || !F.length) return 0;
    var d = b.att ? (b.att === 1 ? 2 : 1) : 0, n1 = Math.round((b.g0[0] | 0) * F.length / A().OBJ);
    var far = function (rs, o) { var m = 1e9; (rs || []).forEach(function (r) { var dx = Math.max(r.x0 - o.x, 0, o.x - r.x1), dz = Math.max(r.z0 - o.z, 0, o.z - r.z1); m = Math.min(m, Math.sqrt(dx * dx + dz * dz)); }); return m; };
    if (d) n1 = Math.max(d === 1 ? 1 : 0, Math.min(d === 2 ? F.length - 1 : F.length, n1));      // the side attacked has at least one, or there is nothing to attack
    var L = F.map(function (o, i) { return { o: o, i: i, k: far(Z[1], o) - far(Z[2], o) - (d && o.key ? (d === 1 ? 1e6 : -1e6) : 0) }; }).sort(function (p, q) { return p.k - q.k || p.i - q.i; });
    L.forEach(function (q, i) { q.o.own = i < n1 ? 1 : 2; });
    return d;
  }
  /** …and nobody starts in a house he lost yesterday: a start zone with only the other side's objectives in it is the other side's today, as long
   *  as he who gives it up has ground left. `Z` is changed in place, in the units of `F`; `near` is how far outside a zone its objective may lie. */
  function yields(F, Z, near) {
    var inside = function (r, o) { return o.x >= r.x0 - near && o.x <= r.x1 + near && o.z >= r.z0 - near && o.z <= r.z1 + near; }, n = 0;
    [1, 2].forEach(function (s) {
      var foe = s === 1 ? 2 : 1;
      (Z[s] || []).slice().forEach(function (r) {
        var I = F.filter(function (o) { return inside(r, o); });
        if (!I.length || Z[s].length < 2 || !I.every(function (o) { return o.own === foe; })) return;
        Z[s].splice(Z[s].indexOf(r), 1); Z[foe].push(Object.assign({}, r, { prep: false, part: 'main' })); n++;
      });
    });
    return n;
  }
  /** THE GROUND BEFORE ANYBODY IS ON IT, for the briefing's plan: { n: cells across, city, name, F: [{tag, name, x, z, own}], Z: { 1: [rect],
   *  2: [rect] } or null }, in cells of the map. The start zones are known here only for the battle the map was made for (`hist122`); in any other
   *  the mission works them out on the ground, and the plan leaves them off and says so. Null without a map. */
  function plan(st, b) {
    var i = mapIndex(b.map), M = i && L.G.MAPS[i - 1], n = M && M.grid, H = M && (turned(st, b, M) || M).hist122, a = b.att, d = a === 1 ? 2 : 1, F = [], Z = null, type;
    if (!M || !n || !M.city122) return null;
    if (!W.CityMap122 || !W.CityMap122.open(M.city122)) return null;
    try { M.objectives({ G: n, gx: function (f) { return f * n; }, flag: function (x, z, name, o) { F.push({ tag: (o && o.tag) || String.fromCharCode(65 + F.length), name: name, x: x * n, z: z * n, own: 0, key: !!(H && H.key && String(name).toLowerCase() === String(H.key).toLowerCase()) }); } }); } catch (e) { return null; }
    if (H && H.zones && a && H.attacker === a) {
      Z = {}; type = H.type;
      [1, 2].forEach(function (s) { Z[s] = (H.zones[s] || []).map(function (r) {
        var f = r.cells ? function (v) { return v; } : Math.max(r.x0, r.z0, r.x1, r.z1) <= 1 ? function (v) { return v * n; } : function (v) { return v / 1.5 + n / 2; }, q = [f(r.x0), f(r.x1), f(r.z0), f(r.z1)];
        return { x0: Math.min(q[0], q[1]), x1: Math.max(q[0], q[1]), z0: Math.min(q[2], q[3]), z1: Math.max(q[2], q[3]) };
      }); });
      var far = function (rs, o) { var m = 1e9; rs.forEach(function (r) { var dx = Math.max(r.x0 - o.x, 0, o.x - r.x1), dz = Math.max(r.z0 - o.z, 0, o.z - r.z1); m = Math.min(m, Math.sqrt(dx * dx + dz * dz) * 1.5); }); return m; };
      if (type !== 'ambush') F.forEach(function (o) { var dd = far(Z[d], o), da = far(Z[a], o); o.own = type === 'laststand' ? (dd < 4 ? d : a) : dd < 1 || dd < da * 0.8 ? d : 0; });      // as `Missions122` has it
      if (share(b, F, Z, type)) yields(F, Z, 1);
    } else if (a) F.forEach(function (o) { o.own = d; });
    return { n: n, city: M.city122, name: M.name, F: F, Z: Z };
  }
  /** AN ATTACK THE MAP WAS NOT MADE FOR. Its own start zones are for its own battle; where the campaign knows better than a guess where the two
   *  sides start (`starts` of the battlefield: { side that attacks: { 1: [[x0, z0, x1, z1]], 2: [...] } }, in fractions of the field), the mission
   *  is set as if the map had been made for that. The map's definition with that put in, or null. */
  function turned(st, b, M) {
    var q = b.att && (A().get(st.op).N[b.node].starts || {})[b.att], H = M.hist122, Z = {};
    if (!q || (H && H.attacker === b.att) || (q.map && q.map !== M.name)) return null;
    [1, 2].forEach(function (s) { Z[s] = q[s].map(function (r) { return { x0: r[0], z0: r[1], x1: r[2], z1: r[3] }; }); });
    return Object.assign({}, M, { brief: null, hist122: { type: b.type, attacker: b.att, zones: Z },
      deploy: function (o) { [1, 2].forEach(function (s) { Z[s].forEach(function (r) { o.deploy(o.gx((r.x0 + r.x1) / 2), o.gx((r.z0 + r.z1) / 2), s, ['x']); }); }); } });
  }
  /** …put on the mission that has just been set. */
  function lines(g, b) {
    var m = g.mission122; if (!m) return;
    var F = m.objectives.filter(function (o) { return o.kind === 'flag'; }), was = F.map(function (o) { return o.own; }), d = share(b, F, m.zones, m.type), left;
    if (!F.some(function (o, i) { return o.own !== was[i]; })) return;
    yields(F, m.zones, 1.5);
    left = F.filter(function (o) { return o.own === d; });
    if (d && m.rules.kind === 'take') m.rules.need = Math.max(1, Math.min(left.length, Math.ceil(left.length * (m.rules.share || 0.6))));
  }

  /** The armies' own guns (`Op122.GUNS`) stand in the game's table only while one of these battles lasts: the panel, the computer's fire
   *  plan and the shells read their names and weights there, and the battle setup, which sells from the same table, never sees them. */
  function guns(yes) { var T = W.FIRE_SUPPORT_TABLE, M = A().GUNS, k; if (T) for (k in M) if (yes) T[k] = M[k]; else delete T[k]; }

  /** Into battle `b` of campaign `st`. False when it cannot be fought here (the staff has it then). */
  function fight(st, b) {
    var g = game(), mi = mapIndex(b.map), M = mi && L.G.MAPS[mi - 1], H = M && M.hist122, own = H && b.att && H.attacker === b.att, p = st.player, s, k;
    if (!g || !M || b.done) return false;
    W.OpScreens122.close();
    L.on = { st: st, id: b.id, sent: {}, live: false, day: null };
    g.campaign = { op122: st.op };
    g.playerTeam = p;
    g.campaignDeploy = function () {};                         // the map's own men stay away
    L.loading = true;
    try { g.loadMap(mi); } finally { g.campaignDeploy = null; L.loading = false; }
    g.weatherAuto = false;
    if (g.setWeather) g.setWeather(b.wx || 'overcast');
    if (g.setTimeOfDay) g.setTimeOfDay(b.hour / 60);
    var T = turned(st, b, M);
    if (T) g.mapDef = T;
    try { W.Missions122.setup(g, { type: own ? H.type : b.type, attacker: b.att }); } finally { if (T) g.mapDef = M; }
    if (T && g.mission122) g.mission122.hist = false;
    // an ambush laid from houses that have to be kept: nobody slips away from it, or the place is given up for a fight that was won
    if (g.mission122 && g.mission122.type === 'ambush' && b.att && b.g0[b.att === 1 ? 1 : 0] > 0) g.mission122.rules.stay = true;
    lines(g, b);
    var F0 = ((g.mission122 || {}).objectives || []).filter(function (o) { return o.kind === 'flag'; });
    L.on.n0 = b.att && F0.length ? F0.filter(function (o) { return o.own === b.att; }).length : null;
    // no bombs come up to the tubes of a side whose roads are all closed
    if (g.mission122) { var shut = [1, 2].filter(function (s) { return b.sides[s].slice(0, A().ACTIVE).every(function (id) { return st.groups[id].sup === 'cut'; }); }); g.mission122.cut = shut.length ? shut : null; }
    var n = deploy(g, st, b);
    if (!n[p]) { W.Missions122.clear(g); stop(g); return false; }
    g.support = { 1: {}, 2: {}, 3: {}, 4: {} };
    guns(true);
    for (s = 1; s <= 2; s++) for (k in b.support[s]) if (b.support[s][k] > 0) g.grantSupport(s, k, b.support[s][k], true);
    g._setupVictoryPoints(); g._prepareDefence(); if (g._activateRoutes) g._activateRoutes();
    g.battleOver = false; g.battleActive = false; g.battleClock = 0; g.battleResult = null;
    L.on.live = true; g._campaignLive = true;
    W.document.body.classList.add('campaign-battle');
    if (g.mode !== 'play') g.setMode('play');
    g.battleSnapshot = g.serialize();
    g.paused = true;
    var X = A().get(st.op), line = X.N[b.node].title || X.N[b.node].name, go = function () { g.battleSnapshot = g.serialize(); g.paused = false; };
    if (g.deploy122 === true && W.Deploy122) W.Deploy122.begin(g, { reason: 'campaign', onBegin: go });
    else { g.paused = false; g.beginDeployment(p, null, { title: line, sub: 'Place your squads inside the marked ground. Enter begins.' }); }
    if (g.ui && g.ui.toast) g.ui.toast(line);
    return true;
  }
  // ---------------------------------------------------------------------------
  // HOW A DAY'S FIGHT ENDS
  // ---------------------------------------------------------------------------
  /*  A campaign battle is one day of a longer fight, and nobody fights a day to the last man while there is a tomorrow. Beside the mission's
   *  own verdict:
   *    the computer's ATTACK has failed when it is down to 65 % and has taken nothing new for two and a half minutes (unless it has three times what
   *    the defence has left, and is about to finish it), or when it has not got on for
   *    eight, however strong it still is: it has never held more objectives than before, its leading quarter is no nearer to the next one, and it is not
   *    wearing the defence down either. (An objective that goes to and fro is not ground gained: at Nijmegen one flag did, and a spent attack stood in
   *    the street for a quarter of an hour. And an attack that costs the defence a tenth of its men every two minutes is getting on, whatever the
   *    flags say: at Arnhem one was called off for standing still with the garrison down to a third.)
   *    the computer's DEFENCE pulls out at 58 %, with half as many again against it and two objectives lost; cut off, it gives in at a quarter;
   *    (how much of a side is left is the lower of two figures, its strength as the missions count it and its men on foot: eleven armoured cars, each
   *    worth four men there, kept an attack going at Arnhem that had lost six in ten of its infantry)
   *    the PLAYER is never ended. When his own side has reached the same point he is told, with the figures, that his men can do no more, and chooses:
   *    he can always break off by himself (the panel under his guns).
   *  AND IT IS SEEN. A beaten side does not vanish: `turnBack` sets it going, its sections walk back to where they started (`backward`: every other one
   *  first, the rest covering them, smoke before anybody gets up), an attack that keeps two objectives or more falls back to those, a defence that
   *  leaves goes to its own edge of the field, and a garrison with no way out puts its hands up. All of that under whatever fire the other side gives
   *  them. The battle is over when nobody has told on them for a minute, or when they are all away (`parted`).
   *  Whatever was taken by then is kept: the campaign reads the flags. Asked once a second (`_checkVictory`), and nothing at all without a
   *  campaign's battle. */
  var DAY = { spent: 0.65, dry: 150, still: 480, step: 8, wear: 0.1, finish: 3, out: 0.58, over: 1.5, foot: 2, gaveUp: 0.25, warn: 0.6, quiet: 60, away: 15, late: 480, stuck: 45, hands: 10, again: 0.12 };
  /** Pure, for the tests. `D`: { att, me (the side nobody ends), way: {1, 2} (has a way out), p0: {1, 2}, n0: {1, 2} (men on foot) }, kept from call to call;
   *  `q`: { t, p: {1, 2}, n: {1, 2}, own: [side], g: [the campaign's ground now], near (how far the
   *  attack still is from the next objective), busy (the attack is about to win) }. Returns { by, how, got } or null; what it would have said of the
   *  player's own side stands in `D.tell`. */
  function ends(D, q) {
    var a = D.att, n = { 0: 0, 1: 0, 2: 0 }, f = { 1: q.p[1] / Math.max(1, D.p0[1]), 2: q.p[2] / Math.max(1, D.p0[2]) }, s, i, w, r = null;
    if (q.n && D.n0) for (s = 1; s <= 2; s++) if (D.n0[s] >= 20) f[s] = Math.min(f[s], q.n[s] / D.n0[s]);
    D.left = f;
    for (i = 0; i < q.own.length; i++) { w = q.own[i] || 0; n[w]++; }
    if (!D.top) { D.top = { 1: n[1], 2: n[2] }; D.gain = { 1: 0, 2: 0 }; D.low = { 1: f[1], 2: f[2] }; D.turn = 0; D.best = 1e9; }
    for (s = 1; s <= 2; s++) {
      if (n[s] > D.top[s]) { D.top[s] = n[s]; D.gain[s] = q.t; if (!a || a === s) { D.turn = q.t; D.best = 1e9; } }
      if (f[s] <= D.low[s] - DAY.wear) { D.low[s] = f[s]; if (a !== s) D.turn = q.t; }                    // the other side is being worn down
    }
    if (q.near != null && q.near < D.best - DAY.step) { D.best = q.near; D.turn = q.t; }
    D.tell = null;
    if (!a && q.t - D.turn >= DAY.still) { s = D.me ? (D.me === 2 ? 1 : 2) : f[1] < f[2] ? 1 : 2; return { by: s, how: 'run down', got: q.g ? q.g[s - 1] : n[s] }; }      // both came on, and neither is getting anywhere
    if (q.g) { n[1] = q.g[0]; n[2] = q.g[1]; }
    [a === 1 ? 2 : 1, a === 1 ? 1 : 2].forEach(function (s) {                                              // the defence first: he who is leaving anyway has lost
      var e = s === 1 ? 2 : 1, v = null;
      if (a !== s) {
        if (D.way[s] && f[s] <= DAY.out && q.p[e] >= DAY.over * q.p[s] && n[e] >= DAY.foot) v = { by: s, how: 'pulled out', got: n[e] };
        else if (!D.way[s] && f[s] <= DAY.gaveUp && q.p[e] >= 2 * q.p[s]) v = { by: s, how: 'gave in', got: n[e] };
      } else if (!q.busy) {
        if (f[s] <= DAY.spent && q.t - D.gain[s] >= DAY.dry && q.p[s] < DAY.finish * q.p[e]) v = { by: s, how: 'broken off', got: n[s] };
        else if (q.t - D.turn >= DAY.still) v = { by: s, how: 'run down', got: n[s] };      // however strong he still is: he is not getting on
      }
      if (v && s === D.me) D.tell = v; else if (v && !r) r = v;
    });
    return r;
  }
  /** Is it over, once side `B.by` has turned back? Pure. `B`: { t, how }; `q`: { t, hit (when fire last told on them), up (their men still fit), on (how many
   *  of those are still on the way), off (how many are at the edge of the field) }. Returns why, or null. */
  function parted(B, q) {
    if (B.let) return 'let go';                                      // the player has seen enough of their backs
    if (B.how === 'gave in') return q.t - B.t >= DAY.hands ? 'taken' : null;
    if (!q.up || q.off >= q.up) return 'gone';
    if (!q.on && q.t - Math.max(q.hit, B.t) >= DAY.away) return 'back';
    if (q.t - Math.max(q.hit, B.t) >= DAY.quiet) return 'quiet';
    return q.t - B.t >= DAY.late ? 'late' : null;
  }
  /** How far the leading quarter of side `a` is from the nearest objective it has not got. */
  function reach(g, a) {
    var T = (g.victoryPoints || []).filter(function (v) { return v.owner !== a; }), d = [], fit = W.Missions122.fit;
    if (!T.length || !fit) return null;
    g.units.forEach(function (u) { if (u.team !== a || !fit(u)) return; var m = 1e9; T.forEach(function (v) { var x = u.pos.x - v.x, z = u.pos.z - v.z; m = Math.min(m, x * x + z * z); }); d.push(m); });
    return d.length ? Math.sqrt(d.sort(function (p, q) { return p - q; })[d.length >> 2]) : null;
  }
  function foot(g) { var n = { 1: 0, 2: 0 }, fit = W.Missions122.fit; g.units.forEach(function (u) { if (n[u.team] != null && u.def && !u.def.vehicle && fit(u)) n[u.team]++; }); return n; }
  /** Once a second while the battle lasts. */
  function dusk(g) {
    var q = L.on, m = g.mission122, M = W.Missions122, t = g.battleClock || 0, D = q.day, N, b, s, r, me = !q.nobody && (g.playerTeam === 1 || g.playerTeam === 2) ? g.playerTeam : 0, P = {};
    if (!m || !m.st || !m.st.str0 || !M || !M.power) return;
    if (!D || t < D.at) {
      b = A().battle(q.st, q.id);
      D = q.day = { at: -9, att: b.att, me: me, way: { 1: true, 2: true }, p0: { 1: m.st.str0[1], 2: m.st.str0[2] }, n0: foot(g) };
      if (b.att) D.way[b.att === 1 ? 2 : 1] = !b.cut;
      q.back = null; q.no = null;
      g.units.forEach(function (u) { u._op9h = { x: u.pos.x, z: u.pos.z }; });      // where each man started: the way back leads there
    }
    if (t - D.at < 1) return;
    D.at = t; D.me = me; N = foot(g);
    for (s = 1; s <= 2; s++) P[s] = M.power(g, s) + ((m.st.out || {})[s] || 0);
    D.f = me ? Math.min(P[me] / Math.max(1, D.p0[me]), D.n0[me] >= 20 ? N[me] / D.n0[me] : 1) : 1;
    if (q.back) {
      if (m.st.spent) m.st.spent = t || 0.01;                                       // the mission would end it in the middle of the way back
      if ((q.back.end = parted(q.back, goingOf(g, q.back, t)))) { over(g, { by: q.back.by, how: q.back.how, got: (groundOf(g) || [0, 0])[(q.back.how === 'pulled out' || q.back.how === 'gave in' ? 3 - q.back.by : q.back.by) - 1], back: q.back }); return; }
      rail(g); return;
    }
    r = ends(D, { t: t, p: P, n: N, own: (g.victoryPoints || []).map(function (v) { return v.owner; }), g: groundOf(g), near: D.att ? reach(g, D.att) : null, busy: !!(m.st.hold || m.st.link || m.type === 'ambush') });
    if (!r && m.st.spent && D.att && D.att === m.at && D.att !== me) r = { by: D.att, how: 'broken off', got: (groundOf(g) || [0, 0])[D.att - 1] };      // two fifths left: the mission's own measure, whatever it has just taken
    if (r) { turnBack(g, r, t); rail(g); return; }
    if (me && !D.told && D.f <= DAY.warn) { D.told = true; if (!D.tell && g.ui && g.ui.toast) g.ui.toast('Four in ten of our men are down', 'bad'); }
    if (D.tell && D.tell.how === 'run down' && D.f > 0.75) D.tell = null;             // he is taking his time: that is his business
    if (D.tell && !asked(q, D) && !q.can && offer(q.st, A().battle(q.st, q.id), g)) { q.can = t || 1; if (g.ui && g.ui.toast) g.ui.toast('Our men can do no more. It is for you to say', 'bad'); }
    if (!D.tell) q.can = 0;
    if (me && D.att && D.att !== me && !D.near && t - D.turn >= DAY.still - 60) { D.near = true; if (g.ui && g.ui.toast) g.ui.toast('Their attack is running down'); }
    if (me && D.near && t - D.turn < DAY.still - 60) D.near = false;
    rail(g);
  }
  /** Has the player said already that he fights on? Asked again only when it has got much worse: another eighth of his strength gone. */
  function asked(q, D) { return !!q.no && D.f > q.no.f - DAY.again; }

  // ---- the way back ----------------------------------------------------------------
  function rec9(sq, T) { var fit = W.Missions122.fit, live = (sq.members || []).filter(function (u) { return u.team === T && fit(u) && !u.embarkedIn; }), x = 0, z = 0; live.forEach(function (u) { x += u.pos.x; z += u.pos.z; }); return live.length ? { live: live, cx: x / live.length, cz: z / live.length } : null; }
  function dist(ax, az, bx, bz) { return Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz)); }
  /** Side `r.by` has had enough, and turns back. */
  function turnBack(g, r, t) {
    var q = L.on, m = g.mission122, s = r.by, to = r.how === 'gave in' ? 'stay' : r.how === 'pulled out' ? 'rear' : r.got >= A().FOOT ? 'held' : 'start', T = g.ui && g.ui.toast;
    q.back = { by: s, how: r.how, got: r.got, t: t, to: to, id: 'b' + Math.round(t * 10), up: W.Missions122.power(g, s) };
    if (m.log) m.log.push({ t: +t.toFixed(1), ev: 'going back', by: s, how: r.how, got: r.got, to: to });
    if (T && s !== g.playerTeam) g.ui.toast(r.how === 'gave in' ? 'They are laying down their arms' : r.how === 'pulled out' ? 'They have had enough. They are pulling out' : to === 'held' ? 'Their attack is spent. They are falling back to what they have taken' : 'Their attack has failed. They are going back', 'good');
    if (to !== 'stay' || !g._squadSurrender) return;
    // no way out and hardly a man left: section by section they put their weapons down, and it is said once
    if (T) g.ui.toast = function () {};
    try { g.squads.slice().forEach(function (sq) { var o = rec9(sq, s); if (o) g._squadSurrender(sq, o.live); }); } finally { if (T) { delete g.ui.toast; if (g.ui.toast !== T) g.ui.toast = T; } }
  }
  /** How far they have got, for `parted`. */
  function goingOf(g, B, t) {
    var fit = W.Missions122.fit, hit = -1e9, up = 0, on = 0, off = 0;
    g.units.forEach(function (u) {
      if (u.team !== B.by || !u.def) return;
      if (u._attackedT > hit) hit = u._attackedT;
      if (!fit(u) || u.embarkedIn) return;
      up++;
      var j = u.squad && u.squad._op9b;
      if (j && j.id === B.id && (j.tubes || (j.edge && dist(u.pos.x, u.pos.z, j.to.x, j.to.z) < 16))) off++;      // (the tubes were never forward)
      else if (!j || j.id !== B.id || !(j.there || j.stay)) on++;
    });
    return { t: t, hit: t - Math.max(0, (g.time || 0) - hit), up: up, on: on, off: off };
  }
  /** THE WAY OFF THE FIELD, for a whole side at once: for every cell of the grid the place on the rim to which a man there has the shortest walk, on ground
   *  he can walk and never within twenty-six units of an enemy. The rim costs more the farther it is from where the side came on (an attacker), or the
   *  nearer to where the enemy did (a defender). It was "straight back along the axis" first: at Arnhem, where they come from two sides, that led a
   *  section from the northern streets to the far bank of the Rhine. */
  function rims(g, T, att) {
    var N = gridN(), G = L.G.cellCenter, c0 = G(0), step = G(1) - c0, pf = g.pathfinder, fit = W.Missions122.fit, shut = new Uint8Array(N * N), src = new Int32Array(N * N).fill(-1), Q = [], mine = [], his = [], R = Math.ceil(26 / step), o = Math.max(1, Math.round(10 / step)), i, q, c, L9, at;
    g.units.forEach(function (u) {
      if (u._op9h) (u.team === T ? mine : u.team === 3 - T ? his : []).push(u._op9h);
      if (u.team !== 3 - T || !u.def || !fit(u)) return;
      var x = Math.round((u.pos.x - c0) / step), z = Math.round((u.pos.z - c0) / step), i, k;
      for (k = Math.max(0, z - R); k <= Math.min(N - 1, z + R); k++) for (i = Math.max(0, x - R); i <= Math.min(N - 1, x + R); i++) if ((i - x) * (i - x) + (k - z) * (k - z) <= R * R) shut[k * N + i] = 1;
    });
    function near(P, x, z) { var d = 1e9, i; for (i = 0; i < P.length; i++) d = Math.min(d, dist(P[i].x, P[i].z, x, z)); return d; }
    function rim(i, k) { var x = G(i), z = G(k), d, c; if (shut[k * N + i] || !pf.passable(i, k)) return; d = near(att ? mine : his, x, z); c = d > 1e8 ? 0 : Math.round((att ? d * 0.5 : Math.max(0, 130 - d)) / step); (Q[c] || (Q[c] = [])).push(k * N + i, k * N + i); }
    for (i = o; i < N - o; i += 2) { rim(o, i); rim(N - 1 - o, i); rim(i, o); rim(i, N - 1 - o); }
    for (c = 0; c < Q.length; c++) {
      if (!(L9 = Q[c])) continue;
      for (q = 0; q < L9.length; q += 2) {
        at = L9[q]; if (src[at] >= 0) continue;
        src[at] = L9[q + 1];
        [at % N ? at - 1 : -1, at % N < N - 1 ? at + 1 : -1, at - N, at + N].forEach(function (n) { if (n < 0 || n >= N * N || src[n] >= 0 || shut[n] || !pf.passable(n % N, (n / N) | 0)) return; (Q[c + 1] || (Q[c + 1] = [])).push(n, L9[q + 1]); });
      }
      Q[c] = null;
    }
    return { N: N, src: src, t: g.time };
  }
  /** Where a man at (x, z) leaves the field; `none` when nothing leads out. */
  function edgeOf(g, m, T, x, z) {
    var B = L.on.back, F = B.rim, G = L.G.cellCenter, c0 = G(0), step = G(1) - c0, N, cx, cz, r, i, k, best = -1, bd = 1e9, d;
    if (!F || g.time - F.t > 90) F = B.rim = rims(g, T, T !== m.dt);
    N = F.N; cx = Math.round((x - c0) / step); cz = Math.round((z - c0) / step); r = Math.ceil(40 / step);
    for (k = Math.max(0, cz - r); k <= Math.min(N - 1, cz + r); k++) for (i = Math.max(0, cx - r); i <= Math.min(N - 1, cx + r); i++) { if (F.src[k * N + i] < 0) continue; d = (i - cx) * (i - cx) + (k - cz) * (k - cz); if (d < bd) { bd = d; best = F.src[k * N + i]; } }
    return best < 0 ? { x: x, z: z, none: true } : { x: G(best % N), z: G((best / N) | 0) };
  }
  /** Where a section goes. */
  function goal(g, m, T, r, B, i) {
    var h = r.live[0]._op9h, Z = (m.zones && m.zones[T]) || [], best = null, bd = 1e9, z0;
    r.live.forEach(function (u) { if (!h && u._op9h) h = u._op9h; });
    if (!h && Z.length) { z0 = mid(Z); h = { x: z0.x, z: z0.z }; }
    if (!h) h = { x: r.cx, z: r.cz };
    if (B.to === 'rear') { best = edgeOf(g, m, T, r.cx, r.cz); return best.none ? { x: r.cx, z: r.cz, stay: true } : { x: best.x, z: best.z, edge: true }; }
    if (B.to !== 'held') return { x: h.x, z: h.z };
    // what it has taken, or where it came from, whichever is nearer
    (g.victoryPoints || []).forEach(function (v) { if (v.owner !== T) return; var d = dist(v.x, v.z, r.cx, r.cz); if (d < bd) { bd = d; best = v; } });
    if (!best || dist(h.x, h.z, r.cx, r.cz) < bd) return { x: h.x, z: h.z };
    if (bd < 26) return { x: r.cx, z: r.cz, stay: true };
    return { x: best.x + m.axis.lx * ((i % 3) - 1) * 9, z: best.z + m.axis.lz * ((i % 3) - 1) * 9 };
  }
  function stand(g, r, label) { var rad = 6; r.live.forEach(function (u) { rad = Math.max(rad, dist(u.pos.x, u.pos.z, r.cx, r.cz) + 2); }); g._squadTask(r, 'hold', r.cx, r.cz, { r: Math.min(rad, 20), label: label, inPlace: true, m122: true, go122: null, house122: 0 }); }
  /** Smoke between a section and whoever is nearest to it, before it gets up: three puffs from three men. */
  function smoke(g, r, T) {
    var men = r.live.filter(function (u) { return u.smokeAmmo > 0 && !u.def.vehicle; }), e = null, ed = 110, n = 0;
    if (!men.length || !g.smoke || !g.projectiles) return 0;
    g.units.forEach(function (u) { if (u.team === T || !u.team || !u.alive || u.downed || u.surrendered || !u._contactT || !(g.time - u._contactT[T] < 40)) return; var d = dist(u.pos.x, u.pos.z, r.cx, r.cz); if (d < ed) { ed = d; e = u; } });
    if (!e) return 0;
    var dx = (e.pos.x - r.cx) / (ed || 1), dz = (e.pos.z - r.cz) / (ed || 1), k = Math.min(15, ed * 0.4);
    [0, 1, -1].forEach(function (w, i) { var u = men[Math.floor(i * men.length / 3)]; if (!u || !(u.smokeAmmo > 0)) return; u.smokeAmmo -= 1; n++; g.projectiles.fireSmoke(u, r.cx + dx * k - dz * w * 11, r.cz + dz * k + dx * w * 11); });
    return n;
  }
  /** THE SECTIONS OF THE SIDE THAT IS GOING BACK, each time its commander looks at them (instead of the mission's own doctrine). */
  function backward(g, T, o) {
    var B = L.on.back, m = g.mission122, now = g.time, X = m.axis, recs = o.recs.slice();
    recs.sort(function (a, b) { return (a.cx - b.cx) * X.lx + (a.cz - b.cz) * X.lz; });
    recs.forEach(function (r, i) {
      var j = r.sq._op9b, d, hot, e;
      r.taken = true; r.live.forEach(function (u) { o.claimed.add(u); });
      if (B.to === 'stay') return;
      if (!j || j.id !== B.id) { j = goal(g, m, T, r, B, i); j = r.sq._op9b = { id: B.id, to: { x: j.x, z: j.z }, edge: !!j.edge, tubes: r.arm === 'indirect' && B.to !== 'rear', stay: !!j.stay, wait: now + (i % 2 ? 20 : 4), smoked: false, there: false }; }
      if (j.stay || j.tubes) { stand(g, r, j.tubes ? 'in action' : 'what it has taken'); return; }      // the tubes fire from where they are
      d = dist(r.cx, r.cz, j.to.x, j.to.z);
      if (d < (r.live.some(function (u) { return u.def.towed; }) ? 20 : 9)) {                    // (a gun is not limbered up for the last few yards)
        hot = !j.edge && B.to !== 'held' && r.live.some(function (u) { return now - u._attackedT < 12; });
        if (hot) { e = edgeOf(g, m, T, r.cx, r.cz); if (!e.none && dist(e.x, e.z, r.cx, r.cz) > 14) { j.to = { x: e.x, z: e.z }; j.edge = true; j.there = false; j.moved = null; } }      // still under fire where it started: on, off the field
        if (!hot || !j.edge) { j.there = true; stand(g, r, j.edge ? 'out of it' : B.to === 'held' ? 'what it has taken' : 'back where it started'); return; }
      }
      if (now < j.wait) { if (!j.smoked) j.smoked = smoke(g, r, T) > 0; stand(g, r, 'covering the others back'); return; }
      j.there = false;
      // WHO CANNOT GET ON is not waited for: after 45 seconds on the same spot another way is tried, off the field; after that they stay where they are
      if (!j.moved || dist(j.moved.x, j.moved.z, r.cx, r.cz) > 4) j.moved = { x: r.cx, z: r.cz, t: now };
      else if (now - j.moved.t > DAY.stuck) {
        e = j.edge ? null : edgeOf(g, m, T, r.cx, r.cz);
        if (!e || e.none || dist(e.x, e.z, r.cx, r.cz) < 14) { j.stay = true; stand(g, r, 'where they are'); return; }
        j.to = { x: e.x, z: e.z }; j.edge = true; j.moved.t = now;
      }
      g._squadTask(r, 'withdraw', j.to.x, j.to.z, { inPlace: false, go122: 'march', m122: true, mode: r.arm === 'armour' ? 'normal' : 'fast', smoked: true, then: 'defend', form: null, label: 'Falling back', push: false, via: true });
    });
    return true;
  }
  /** What the player can do about it: { word, ask, by }, or null when there is nowhere to go. */
  function offer(st, b, g) {
    var me = st.player, N = A().get(st.op).N, low = A().placeOf(st, b).name.replace(/^The /, 'the '), w, n = (groundOf(g) || [0, 0])[me - 1];
    if (b.att === me) return { word: 'Break off the attack', how: 'broken off', ask: n >= A().FOOT ? 'The attack stops where it stands. The ' + n + ' objectives we hold stay ours, and the fight goes on tomorrow.' : 'The attack stops. We hold too little to stay, and go back to where we started.' };
    w = A().way(st, b.node, me);
    if (!w) return null;
    return { word: 'Pull out', how: 'pulled out', ask: 'We leave ' + low + ' to them and fall back to ' + N[w.to].name.replace(/^The /, 'the ') + (w.boats ? ', over the river, without our vehicles and guns.' : '.') };
  }
  /** The panel under the guns: how strong we still are, and the way to end it; that our men can do no more; or that theirs are going back. */
  function rail(g) {
    var q = L.on, D = q.day, h = W.document.getElementById('hudRail'), p = W.document.getElementById('op9day'), b, o, s, B = q.back, tell = D && D.tell && !asked(q, D) ? D.tell : null;
    if (!h || !g.playerTeam || g.playerTeam > 2) return;
    if (!p) { styles(); p = W.document.createElement('div'); p.id = 'op9day'; p.addEventListener('click', onRail); h.insertBefore(p, h.children[1] || null); }
    b = A().battle(q.st, q.id); o = offer(q.st, b, g);
    s = q.ask === 'leave' ? '<b>Leave this battle undecided?</b><p>The day goes back to before it. You can fight it again, or give it to the staff.</p><div><button type="button" data-d9="yes">Leave</button><button type="button" data-d9="no">Fight on</button></div>'
      : B && B.by !== g.playerTeam ? (B.how === 'gave in' ? '<b>They are laying down their arms</b><p>There is no way out for them, and hardly a man left.</p>'
        : '<b>' + (B.how === 'pulled out' ? 'They are pulling out' : 'Their attack has failed') + '</b><p>' + (B.how === 'pulled out' ? 'They are leaving the field to us.' : B.to === 'held' ? 'They are falling back to the ' + B.got + ' objectives they hold.' : 'They are going back to where they started.') + ' It ends when nobody has fired on them for a minute.</p><button type="button" data-d9="let">Let them go</button>')
      : '<b>' + (tell && o ? 'Our men can do no more' : 'We have ' + pc(D.f) + ' % of our strength') + '</b>' + (!o ? '<p>The road behind us is closed. Nobody gets out of here today.</p>'
      : q.ask ? '<p>' + esc(o.ask) + '</p><div><button type="button" data-d9="yes">' + esc(o.word === 'Pull out' ? 'Pull out' : 'Break off') + '</button><button type="button" data-d9="no">Fight on</button></div>'
      : tell ? '<p>' + esc(tired(tell, D)) + '</p><div><button type="button" data-d9="ask">' + esc(o.word === 'Pull out' ? 'Pull out' : 'Break off') + '</button><button type="button" data-d9="on">Fight on</button></div>'
      : '<button type="button" data-d9="ask">' + esc(o.word) + '</button>');
    if (p.d9 !== s) { p.d9 = s; p.innerHTML = s; }
    p.className = !B && D.f <= DAY.warn || tell ? 'on hot' : 'on';
  }
  function pc(f) { return Math.round(100 * Math.min(1, f == null ? 1 : f)); }
  /** What the player is told when his side has reached the point where the computer's would stop. */
  function tired(v, D) {
    var m = Math.max(1, Math.floor((D.at - D.gain[v.by]) / 60));
    return v.how === 'run down' ? 'We have ' + pc(D.f) + ' % of our strength, and have not got any further for eight minutes.'
      : v.how === 'broken off' ? 'We have ' + pc(D.f) + ' % of our strength left, and have taken nothing ' + (D.gain[v.by] ? 'more ' : '') + 'for ' + (m === 1 ? 'a minute.' : m + ' minutes.')
      : 'We have ' + pc(D.f) + ' % of our strength left, and they are far more than we are.';
  }
  function onRail(e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-d9]') : null, k = b && b.getAttribute('data-d9'), g = game(), q = L.on;
    if (!k || !q || !q.live || !q.day) return;
    e.stopPropagation();
    if (k === 'yes' && q.ask === 'leave') { quit(g, true); return; }
    if (k === 'let') { if (q.back) q.back.let = true; return; }
    if (k === 'on' || (k === 'no' && q.ask !== 'leave' && q.day.tell)) { q.no = { f: q.day.f, t: q.day.at }; q.can = 0; }      // he fights on
    q.ask = k === 'ask';
    if (k === 'yes') leaveOff(g); else rail(g);
  }
  /** The player has had enough of this day. */
  function leaveOff(g) {
    var q = L.on, b = q && A().battle(q.st, q.id), o = q && q.live && offer(q.st, b, g);
    if (!o || g.battleOver) return false;
    over(g, { by: q.st.player, how: o.how, got: (groundOf(g) || [0, 0])[q.st.player - 1] });
    return true;
  }
  /** `r.by` ends it, by `r.how`. The words are for the report. */
  function over(g, r) {
    var q = L.on, st = q.st, b = A().battle(st, q.id), m = g.mission122 || {}, ms = m.st || {}, M = W.Missions122, s = r.by, e = s === 1 ? 2 : 1, mine = s === st.player, out = r.how === 'pulled out' || r.how === 'gave in',
      team = out ? e : r.got >= A().FOOT ? 0 : e, place = A().placeOf(st, b).name.replace(/^The /, 'the '), got = r.got === 1 ? 'one objective' : r.got + ' of its ' + A().OBJ + ' objectives', who = mine ? 'We' : 'They', why;
    why = r.how === 'pulled out' ? (mine ? 'We have pulled out of ' + place + '.' : 'They have had enough, and are pulling out of ' + place + '.')
      : r.how === 'gave in' ? 'With no way out and hardly a man left, they have laid down their arms.'
      : (r.how === 'run down' ? 'Their attack has run down: it has not come on for eight minutes.' : who + ' have broken off the attack' + (r.back && r.back.to === 'start' && r.back.end !== 'let go' ? ' and gone back to where they started.' : '.')) + (r.got ? ' ' + who + ' hold ' + got + (team ? ', too little to stay on.' : ' tonight.') : ' It took nothing.');
    g.battleOver = true;
    g.battleResult = { team: team, how: r.how, by: s, gone: out ? s : 0, why: why, mission: m.type, clock: g.battleClock || 0, score: Object.assign({}, g.vpScore), str: M && M.power ? { 1: M.power(g, 1), 2: M.power(g, 2) } : null, str0: ms.str0, back: r.back ? { t: r.back.t, end: r.back.end, to: r.back.to, up: r.back.up } : null };
    if (m.log) m.log.push({ t: +(g.battleClock || 0).toFixed(1), ev: 'day ends', by: s, how: r.how, got: r.got, end: r.back ? r.back.end : 'at once' });
    if (g.ui && g.ui.showBanner) g.ui.showBanner(!team ? 'draw' : team === g.playerTeam ? 'win' : 'lose', why); else verdict(team);
  }
  /** Decided, by the mission or by the day (the banner's words come here instead of on the banner): the campaign has it at once, the field stays to be
   *  looked at, and one button leads on. */
  function verdict(kind, msg) {
    var g = game(), q = L.on, m, r, b, d, p, y;
    if (!q || !q.live) return false;
    m = g.mission122; r = g.battleResult || (g.battleResult = {});
    if (!r.why) r.why = (m && m.st && m.st.done && m.st.done.text) || msg || '';
    count(g, kind);
    b = A().battle(q.st, q.id); d = b.done || {};
    styles();
    p = W.document.getElementById('op9end');
    if (!p) { p = W.document.createElement('div'); p.id = 'op9end'; p.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('button')) { e.stopPropagation(); after(); } }); W.document.body.appendChild(p); }
    p.innerHTML = '<div><h2>' + esc(d.head || '') + '</h2><p>' + esc(r.why) + '</p></div><button type="button">To the report</button>';
    p.className = 'on';
    y = W.document.getElementById('op9day'); if (y) y.className = '';
    if (g.select && g.selection && g.selection.length) g.select([], false);      // nobody is given orders any more, and the bar for them is in the way
    return true;
  }
  function styles() {
    var d = W.document, s;
    if (d.getElementById('op9css') || !d.head) return;
    s = d.createElement('style'); s.id = 'op9css';
    s.textContent = [
      '#op9day{position:relative;z-index:1;display:none;flex-direction:column;gap:6px;flex:0 0 auto;width:208px;box-sizing:border-box;padding:8px 9px;background:var(--panel,rgba(10,12,15,.92));border:1px solid var(--border,#4a3a26);border-radius:var(--r,6px);box-shadow:var(--shadow,none);font:12px/1.4 var(--u7-font,"Avenir Next",Avenir,"Segoe UI",Roboto,sans-serif);color:#cfcdbf}',
      '#op9day.on{display:flex}#op9day b{font-weight:600;font-variant-numeric:tabular-nums}#op9day.hot{border-color:#b5563f}#op9day.hot b{color:#f0a08c}#op9day p{margin:0;color:#b9b8a8;text-wrap:pretty}#op9day div{display:flex;gap:6px}',
      '#op9day button{flex:1;font:inherit;padding:6px 8px;border-radius:4px;cursor:pointer;background:#1b1712;border:1px solid #4a3a26;color:#e0d4bc;text-align:center}#op9day button:hover{border-color:#d09a50;background:#241d15}#op9day [data-d9=yes]{border-color:#b5563f}#op9day button:focus-visible,#op9end button:focus-visible{outline:2px solid #cfb87c;outline-offset:2px}',
      'body.fpv #op9day{display:none!important}',
      '#op9end{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:320;display:none;align-items:center;gap:26px;width:max-content;max-width:min(760px,calc(100vw - 32px));box-sizing:border-box;padding:16px 18px 16px 22px;background:rgba(16,19,17,.96);border:1px solid #4b5644;border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.55);color:#dedccd;font:13px/1.45 var(--u7-font,"Avenir Next",Avenir,"Segoe UI",Roboto,sans-serif)}',
      '#op9end.on{display:flex}#op9end h2{margin:0 0 3px;font-size:18px;line-height:1.25;font-weight:600;color:#f2efdf;text-wrap:balance}#op9end p{margin:0;color:#b9baa9;text-wrap:pretty}#op9end button{flex:none;font:inherit;font-weight:600;line-height:1;padding:12px 16px;border-radius:4px;border:1px solid #cfb87c;background:#cfb87c;color:#14160f;cursor:pointer}#op9end button:hover{background:#dcc78f}',
      '@media (max-width:620px){#op9end{flex-direction:column;align-items:stretch;gap:12px;width:calc(100vw - 24px)}}',
    ].join('\n');
    d.head.appendChild(s);
  }

  /** The field is not a campaign's any more. */
  function stop(g) {
    guns(false);
    ['op9day', 'op9end'].forEach(function (id) { var p = W.document.getElementById && W.document.getElementById(id); if (p) { p.className = ''; p.innerHTML = ''; p.d9 = null; } });
    L.on = null; g.campaign = null; g._campaignLive = false; g.playerTeam = 1;
    W.document.body.classList.remove('campaign-battle');
  }

  /** OUT OF A BATTLE THAT IS NOT DECIDED: it never happened, and the day stands where it stood before it (the save is of then). `back`: to its page. */
  function quit(g, back) {
    var q = L.on, st = q.st, id = q.id;
    if (g.deployment) g.deployment = null;                      // the deployment's own view sees that and closes
    if (q.live && W.Missions122 && W.Missions122.clear) W.Missions122.clear(g);
    stop(g); g.paused = true;
    if (back) screens(st, { tab: 'all', page: { k: 'battle', id: id } });
  }
  /** The whole battle again from the deployment (the button in the top bar). The game's own restart puts the men back but not whose they are: nobody
   *  would have come home. */
  function again(g) {
    var q = L.on, st = q.st, b = A().battle(st, q.id);
    if (!q.live) { if (g.ui && g.ui.toast) g.ui.toast('This battle is decided, and in the report'); return; }
    quit(g, false);
    if (fight(st, b) === false) screens(st, { tab: 'all' });
  }

  /** THE GROUND NOW, in the campaign's seven objectives: [ours, theirs]. A map gives the attacker some of its flags from the start (his side of the
   *  line), so what counts is what he has taken of the rest since, or lost of his own. What nobody holds is still the defender's. Null without flags. */
  function groundOf(g) {
    var q = L.on, b = A().battle(q.st, q.id), O = A().OBJ, a = b.att || b.first, n = { 0: 0, 1: 0, 2: 0 }, all, x, a0 = b.g0[a - 1], k;
    (g.victoryPoints || []).forEach(function (v) { n[v.owner === 1 || v.owner === 2 ? v.owner : 0]++; });
    all = n[0] + n[1] + n[2]; x = n[a];
    if (!all) return null;
    k = !b.att || q.n0 == null ? O * x / all : x >= q.n0 ? a0 + (O - a0) * (x - q.n0) / Math.max(1, all - q.n0) : a0 * x / q.n0;
    k = Math.round(k);
    return a === 1 ? [k, O - k] : [O - k, k];
  }
  /** What the battle did, in the campaign's terms: {won, g, left, kills, how, mins}. */
  function tally(g, kind) {
    var st = L.on.st, b = A().battle(st, L.on.id), r = g.battleResult || {}, p = st.player, foe = p === 1 ? 2 : 1, O = A().OBJ, left = {}, kills = {}, gid, uid;
    var won = r.team != null ? r.team : kind === 'win' ? p : kind === 'lose' ? foe : 0;
    for (gid in L.on.sent) { left[gid] = {}; kills[gid] = {}; for (uid in L.on.sent[gid]) left[gid][uid] = []; }
    g.units.forEach(function (u) {
      if (!u.op122) return;
      var i = u.op122.indexOf(':'), G = u.op122.slice(0, i), U = u.op122.slice(i + 1);
      if (!left[G] || !left[G][U]) return;
      kills[G][U] = (kills[G][U] | 0) + (u.kills | 0);
      if (u.alive && !u.downed && !u.surrendered && !u.captured) left[G][U].push(u.type);
    });
    var att = b.att || b.first, def = att === 1 ? 2 : 1, ground = groundOf(g) || (won === 1 ? [O, 0] : won === 2 ? [0, O] : [Math.round(O / 2), O - Math.round(O / 2)]);
    // a column that was stopped has taken no ground, whichever flags it drove past; one that got through has a foothold on the far side
    if (g.mission122 && g.mission122.type === 'ambush') { won = won === att ? 0 : won; ground = b.g0.slice(); if (r.team === att && ground[att - 1] < A().FOOT) { ground[att - 1] = A().FOOT; ground[def - 1] = O - A().FOOT; } }
    if (won === att && ground[att - 1] < A().TAKE) { ground[att - 1] = A().TAKE; ground[def - 1] = O - A().TAKE; }
    if (won === def && ground[att - 1] >= A().TAKE) { ground[att - 1] = A().TAKE - 1; ground[def - 1] = O - A().TAKE + 1; }
    if (r.gone) ground = r.gone === 1 ? [0, O] : [O, 0];                     // who left has left all of it
    return { won: won, g: ground, left: left, kills: kills, how: r.how || '', why: r.why || '', mins: Math.max(1, Math.round((r.clock || g.battleClock || 0) / 60)) };
  }
  /** What it did goes into the campaign and into the save, once. */
  function count(g, kind) {
    var q = L.on;
    q.live = false;
    A().report(q.st, q.id, tally(g, kind));
    save(q.st);
    g.paused = true;
    if (g.ui && g.ui.hideBanner) g.ui.hideBanner();
  }
  /** …and on to its report. */
  function after() {
    var g = game(), q = L.on;
    if (!q || q.live) return;
    stop(g); g.campaign = { op122: q.st.op };
    screens(q.st, { tab: 'all', page: { k: 'debrief', id: q.id } });
  }
  /** Both at once (`Game.campaignResult`). */
  function result(kind) { if (L.on && L.on.live) { count(game(), kind); after(); } }

  // ---------------------------------------------------------------------------
  // THE SCREENS AND THE WAY IN
  // ---------------------------------------------------------------------------
  function screens(st, ui) {
    var g = game();
    if (!L.was) L.was = { paused: !!g.paused, team: g.playerTeam };
    g.campaign = { op122: st.op }; g.paused = true;
    W.OpScreens122.open(st, {
      save: save,
      fight: function (s, b) { if (fight(s, b) === false && g.ui) { g.ui.toast('This battle cannot be fought here: the staff takes it'); A().resolve(s, b.id); save(s); screens(s, { tab: 'all' }); } },
      leave: function () { var w = L.was; L.was = null; g.campaign = null; g._campaignLive = false; g.playerTeam = w ? w.team : 1; g.paused = w ? w.paused : false; if (g.ui && g.ui.toast) g.ui.toast('The campaign is saved'); },
    }, ui);
  }
  function open(id, o) {
    var st = id ? A().fresh(id, Object.assign({}, o)) : null;
    if (!st) return false;
    A().staff(st, st.player); save(st); screens(st);
    return true;
  }
  function resume(id) { var st = load(id); if (!st) return false; screens(st, { tab: 'all' }); return true; }
  /** The Campaign button while one of these is open. */
  function button() {
    var g = game(), q = L.on;
    if (q && !q.live && q.day) { after(); return; }
    if (q && q.live) { if (g.deployment || !q.day) { quit(g, true); return; } g.paused = true; q.ask = 'leave'; rail(g); return; }      // nothing has happened yet; or he is asked first
    var id = g.campaign && g.campaign.op122; if (id) resume(id);
  }

  var pend = { player: 1, weather: 'history' };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /** The picker's entry for each of these campaigns. */
  function row() {
    if (!on()) return '';
    return A().list().map(function (D) {
      var id = D.id, st = load(id), day = st && A().date(D, st.day);
      return '<div class="cp-row op9" data-op="' + esc(id) + '"><b>' + esc(D.name) + '</b><i>' + esc(D.subtitle || '') + '</i><p>' + esc(D.blurb || '') + '</p>' +
        (st ? '<button data-op-do="resume">' + (st.phase === 'over' ? 'See how it ended' : 'Go on, ' + esc(day.short || day.text)) + '</button>' : '') +
        '<div class="cp-drow op9-o">' + [1, 2].map(function (s) { return '<button class="cp-d' + (pend.player === s ? ' sel' : '') + '" data-op-side="' + s + '">' + esc(D.sides[s].name) + '</button>'; }).join('') +
        [['history', 'Weather as it was'], ['uncertain', 'Weather uncertain']].map(function (w) { return '<button class="cp-d' + (pend.weather === w[0] ? ' sel' : '') + '" data-op-wx="' + w[0] + '">' + w[1] + '</button>'; }).join('') +
        '<button data-op-do="new">' + (st ? 'Start over' : 'Begin') + '</button></div></div>';
    }).join('');
  }
  /** A click in the picker: true when it was ours. `o`: { diff, unlimited, close(), redraw() }. */
  function pick(ev, o) {
    var t = ev.target, b = t && t.closest ? t.closest('[data-op-do],[data-op-side],[data-op-wx]') : null, r = b && b.closest('[data-op]');
    if (!r) return false;
    var id = r.getAttribute('data-op'), k = b.getAttribute('data-op-do');
    if (b.getAttribute('data-op-side')) { pend.player = +b.getAttribute('data-op-side'); o.redraw(); return true; }
    if (b.getAttribute('data-op-wx')) { pend.weather = b.getAttribute('data-op-wx'); o.redraw(); return true; }
    o.close();
    if (k === 'resume') resume(id); else open(id, { player: pend.player, weather: pend.weather, diff: o.diff, unlimited: !!o.unlimited });
    return true;
  }

  function install(api) {
    L.G = api;
    if (!A()) return false;
    A().maps = mapFor;
    var P = api.Game.prototype, was = P.campaignResult;
    if (was && !was.op122) { P.campaignResult = function (kind) { if (L.on) return result(kind); return was.apply(this, arguments); }; P.campaignResult.op122 = true; }
    var cv = P._checkVictory;
    if (cv && !cv.op122) { P._checkVictory = function () { var r = cv.apply(this, arguments); if (L.on && L.on.live && !this.battleOver && this.mode === 'play') dusk(this); return r; }; P._checkVictory.op122 = true; }
    // a side that is going back is not the mission's to direct any more (`backward`), and calls no more fire on ground it is leaving
    var M = W.Missions122, going = function (T) { return !!(L.on && L.on.live && L.on.back && L.on.back.by === T); };
    ['doctrine', 'noFire'].forEach(function (k) {
      var old = M && M[k]; if (!old || old.op122) return;
      M[k] = k === 'doctrine' ? function (g, T, foe, cmd, o) { return going(T) ? backward(g, T, o) : old.apply(this, arguments); } : function (g, T) { return going(T) || old.apply(this, arguments); };
      M[k].op122 = true;
    });
    // the other ways out of a battle: the restart, another map, a map from a file, the editor
    var wrap = function (name, f) { var old = P[name]; if (!old || old.op122) return; P[name] = function () { return f(this, arguments) ? undefined : old.apply(this, arguments); }; P[name].op122 = true; };
    var left = function (g) { if (!L.on || L.loading) return false; var live = L.on.live; quit(g, false); if (live && g.ui && g.ui.toast) g.ui.toast('The battle is left undecided. The campaign waits where it was before it'); return false; };
    wrap('restartBattle', function (g) { if (!L.on) return false; again(g); return true; });
    wrap('loadMap', left); wrap('load', left);
    wrap('setMode', function (g, a) { if (!L.on || !L.on.live || L.loading || a[0] === 'play') return false; if (g.ui && g.ui.toast) g.ui.toast('No editor in a campaign battle. The Campaign button leads out of it'); return true; });
    return true;
  }

  W.OpLive122 = { install: install, open: open, resume: resume, load: load, save: save, fight: fight, result: result, verdict: verdict, after: after, quit: quit, again: again, leaveOff: leaveOff, ends: ends, parted: parted, rims: rims, gridN: gridN, cell: function (i) { return L.G.cellCenter(i); }, backward: backward, DAY: DAY, asTheyAre: asTheyAre, LOAD: LOAD, tally: tally, plan: plan, share: share, deploy: deploy, groupsFor: groupsFor, mapFor: mapFor, row: row, pick: pick, button: button, on: on, get state() { return L.on; }, get maps() { return L.G ? L.G.MAPS : []; } };
})();
