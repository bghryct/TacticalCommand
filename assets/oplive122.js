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
  function save(st) { try { W.localStorage.setItem(keyOf(st.op), JSON.stringify(st)); L.unkept = false; } catch (e) { L.unkept = true; } return !L.unkept; }
  function load(id) {
    try { var raw = W.localStorage.getItem(keyOf(id)), st = raw ? JSON.parse(raw) : null; return st ? A().revive(st) || null : null; } catch (e) { return null; }
  }

  // ---------------------------------------------------------------------------
  // WHICH MAP
  // ---------------------------------------------------------------------------
  function mapIndex(name) { var M = L.G ? L.G.MAPS : []; for (var i = 0; i < M.length; i++) if (M[i].name === name) return i + 1; return 0; }
  /** A BRIDGE, FOR THE MAP THAT HAS IT ON ITS GROUND. While a campaign's battle loads, the map asks `OpLive122.bridge('son')`: { st: 'up' | 'blown' | 'bailey',
   *  blow: do the men who hold it mean to blow it }; null when the map is played by itself. What the field then does to it the map writes down in
   *  `game.bridge122 = { son: 'blown' }` ('up': it was wired and has been saved), and the campaign goes by that and throws no dice for it. */
  function bridge(k) {
    var st = L.on && L.on.st, S = st && (st.bridges || {})[k], B = S && A().get(st.op).B[k];
    return B ? { st: S.st, blow: A().charge(st, k, st.nodes[B.guard].side) === true } : null;
  }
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
  /** WHAT LIES IN HIS OWN START ZONES IS THE ATTACKER'S FROM THE FIRST MINUTE. The maps leave it to nobody, and on the landing ground at Groesbeek an attack that
   *  never left its start line had three objectives of seven, which was a foothold. `a`: who attacks, or 0; `near` as above. */
  function his(F, Z, a, near) {
    if (a) F.forEach(function (o) { if (!o.own && (Z[a] || []).some(function (r) { return o.x >= r.x0 - near && o.x <= r.x1 + near && o.z >= r.z0 - near && o.z <= r.z1 + near; })) o.own = a; });
    return F.map(function (o) { return o.own; });
  }
  /** THE GROUND BEFORE ANYBODY IS ON IT, for the briefing's plan: { n: cells across, city, name, F: [{tag, name, x, z, own}], Z: { 1: [rect],
   *  2: [rect] } or null }, in cells of the map. The start zones are known here only for the battle the map was made for (`hist122`); in any other
   *  the mission works them out on the ground, and the plan leaves them off and says so. Null without a map. */
  /** What the mission will ask for (`winRules` in missions122.js, which the tests hold this to): the share of the defence's objectives an attack has
   *  to take, and the seconds it has to hold them. */
  var RULE = { assault: [0.6, 180], urban: [0.6, 180], hasty: [0.5, 150], counter: [0.5, 120], crossing: [0.45, 180], laststand: [0, 90] };
  /** The rule of a battle of this type on objectives `F`, of which `d` defends his own: { kind, need, of, hold, key } or null when there is none to tell. */
  function ruleOf(type, F, d) {
    var R = RULE[type], his = F.filter(function (o) { return o.own === d; }), k = his.filter(function (o) { return o.key; });
    if (type === 'ambush') return { kind: 'column' };
    if (type === 'breakthrough') return { kind: 'exit', frac: 0.3 };      // so much of the attack has to get off the far edge, whatever flags it has
    if (!R || !his.length) return null;
    k = type !== 'crossing' && k.length === 1 ? { tag: k[0].tag, name: k[0].name } : null;
    return type === 'laststand' ? { kind: 'keep', hold: R[1], key: k } : { kind: 'take', need: Math.max(1, Math.min(his.length, Math.ceil(his.length * R[0]))), of: his.length, hold: R[1], key: k, any: type === 'crossing' };
  }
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
      his(F, Z, type === 'ambush' ? 0 : a, 1);
    } else if (a) F.forEach(function (o) { o.own = d; });
    return { n: n, city: M.city122, name: M.name, F: F, Z: Z, rule: a ? ruleOf(kindOf(b, H), F, d) : null };
  }
  /** THE KINDS OF BATTLE A DAY OF A CAMPAIGN CAN BE. What a day takes, how it ends and what the briefing says of it are known for these. A map whose own battle is
   *  of another kind (a fighting retreat, a raid) lends its ground and its start lines and is fought as the campaign has it: at Groesbeek on the 18th two hundred and
   *  twenty Americans, briefed to hold the ridge, were told by the field to fall back before a hundred. */
  var KINDS = { assault: 1, hasty: 1, counter: 1, urban: 1, crossing: 1, laststand: 1, ambush: 1 };
  function kindOf(b, H) { return H && b.att && H.attacker === b.att && KINDS[H.type] ? H.type : b.type; }
  /** AN ATTACK THE MAP WAS NOT MADE FOR. Its own start zones are for its own battle; where the campaign knows better than a guess where the two
   *  sides start (`starts` of the battlefield: { side that attacks: { 1: [[x0, z0, x1, z1]], 2: [...] } }, in fractions of the field), the mission
   *  is set as if the map had been made for that. The map's definition with that put in, or null. */
  function turned(st, b, M) {
    var q = b.att && (A().get(st.op).N[b.node].starts || {})[b.att], H = M.hist122, Z = {};
    if (H && b.att && H.attacker === b.att) return H.type === kindOf(b, H) ? null : Object.assign({}, M, { brief: null, hist122: Object.assign({}, H, { type: b.type, clockMin: 0, held122: null }) });
    if (!q || (q.map && q.map !== M.name)) return null;
    [1, 2].forEach(function (s) { Z[s] = q[s].map(function (r) { return { x0: r[0], z0: r[1], x1: r[2], z1: r[3] }; }); });
    return Object.assign({}, M, { brief: null, hist122: { type: b.type, attacker: b.att, zones: Z },
      deploy: function (o) { [1, 2].forEach(function (s) { Z[s].forEach(function (r) { o.deploy(o.gx((r.x0 + r.x1) / 2), o.gx((r.z0 + r.z1) / 2), s, ['x']); }); }); } });
  }
  /** …put on the mission that has just been set. */
  function lines(g, b) {
    var m = g.mission122; if (!m) return;
    var F = m.objectives.filter(function (o) { return o.kind === 'flag'; }), was = F.map(function (o) { return o.own; }), d = share(b, F, m.zones, m.type), left;
    if (F.some(function (o, i) { return o.own !== was[i]; })) {
      yields(F, m.zones, 1.5);
      left = F.filter(function (o) { return o.own === d; });
      if (d && m.rules.kind === 'take') m.rules.need = Math.max(1, Math.min(left.length, Math.ceil(left.length * (m.rules.share || 0.6))));
    }
    his(F, m.zones, m.type === 'ambush' ? 0 : b.att, 1.5);
  }

  /** The armies' own guns (`Op122.GUNS`) stand in the game's table only while one of these battles lasts: the panel, the computer's fire
   *  plan and the shells read their names and weights there, and the battle setup, which sells from the same table, never sees them. */
  function guns(yes) { var T = W.FIRE_SUPPORT_TABLE, M = A().GUNS, k; if (T) for (k in M) if (yes) T[k] = M[k]; else delete T[k]; }

  /** THE PLAYER'S MEN STAND AS THE MANUAL HAS IT when he comes to the table, as the other side's do (`Deploy122.begin` places those): in both start zones where there
   *  are two, out of sight, a garrison at its windows. They stood in one block in the middle of one zone: at Oosterbeek on the first day 103 of 148 were in
   *  sight of a machine gun before anybody had moved, and a garrison stood in the street. He moves what he would do differently. */
  function manual(g, p) {
    var D9 = W.Deploy122;
    if (!g.deployment || !g.mission122 || !D9.auto) return;
    D9.auto(g, p);
    indoors(g, g.mission122.dt);
    g.squads.forEach(function (s) { if ((s.members || []).some(function (u) { return u.team === p; })) s._byHand122 = false; });
  }

  /** AN AMBUSH OUT OF HOUSES THAT HAVE TO BE KEPT IS LAID IN THEM. The manual puts an ambush behind cover beside the road, to hit and be gone: at the bridge on the 18th that left four of 126 men
   *  indoors, among houses that look down on the ramp. Every section with legs goes to the windows of the best house near its post: in its own zone, with a window for
   *  two men in three, close to the stretch of road where the column is to be hit. Returns how many sections went in. */
  function indoors(g, T) {
    var m = g.mission122, B = W.Buildings122, D9 = W.Deploy122, road = m && m.route && m.kill ? m.route.slice(m.kill.i0, m.kill.i1 + 1) : [], taken = {}, n = 0;
    if (!road.length || !m.rules || !m.rules.stay || !B || !B.inRect || !D9 || !D9.place) return 0;
    function near(x, z) { var b = null, bd = 1e9; road.forEach(function (p) { var d = dist(p.x, p.z, x, z); if (d < bd) { bd = d; b = p; } }); return { p: b, d: bd }; }
    g.squads.forEach(function (sq) {
      var r = rec9(sq, T), need, best = null, bd = 1e9, a;
      if (!r || r.live.some(function (u) { return !u.def || u.def.vehicle || u.def.towed || u.def.kind === 'mortar' || u.def.kind === 'artillery'; })) return;
      need = Math.ceil(r.live.length * 0.67);
      (B.inRect({ x0: r.cx - 34, z0: r.cz - 34, x1: r.cx + 34, z1: r.cz + 34 }) || []).forEach(function (b) {
        if (!(b.spots - (taken[b.id] | 0) >= need) || (D9.inZone && !D9.inZone(g, T, b.cx, b.cz))) return;
        var e = near(b.cx, b.cz), d = dist(b.cx, b.cz, r.cx, r.cz) + Math.max(0, e.d - 14) * 1.5 + (taken[b.id] ? 12 : 0);
        if (e.d < 46 && d < bd) { bd = d; best = b; a = e.p; }
      });
      if (!best || !D9.place(g, sq, best.cx, best.cz, { lvl: -1, face: Math.atan2(a.x - best.cx, a.z - best.cz) })) return;
      taken[best.id] = (taken[best.id] | 0) + r.live.length;
      r.live.forEach(function (u) { u.posture = 'hide'; u.hold = true; u.target = null; });      // down, and quiet until it opens
      n++;
    });
    return n;
  }

  /** HIS MEN DO WHAT HE ORDERS, and no more: a battle of the campaign begins with Auto off, and whoever has no order stays where he is and fights from there. With it lit, as the game has it elsewhere, the
   *  computer attacked at Son for a player who had not touched anything. One press gives everybody without an order to the staff; after the battle Auto is as he had it. */
  function auto(g, on) { var b = W.document.getElementById && W.document.getElementById('btnAuto'); g.autoCommand = on; if (b && b.classList && b.classList.toggle) b.classList.toggle('active', on); }
  /** The platoons that could be sent and have no arrow: [[name, men or tanks × 12]], the strongest first. `still` = only those who have not left the place where they started. */
  function idle(g, T, still) {
    var fit = W.Missions122.fit, D9 = W.Deploy122, sent = {}, out = [];
    (D9 && D9.arrowsOf ? D9.arrowsOf(g, T) : []).forEach(function (a) { if (!still || (a._run && a._run.state !== 'wait')) a.group.squads.forEach(function (u) { sent[u] = 1; }); });
    if (W.Toe122 && W.Toe122.groups) W.Toe122.groups(g, T).forEach(function (G) {
      var n = 0, gone = 0, tanks = G.arm === 'armour'; if (G.squads.some(function (s) { return sent[s.uid]; }) || !(tanks || G.arm === 'infantry' || G.arm === 'engineers')) return;      // (tubes, guns and headquarters are no reserve)
      G.squads.forEach(function (s) { s.members.forEach(function (u) { if (!fit(u) || u.def.towed || !!u.def.vehicle !== tanks) return; n++; if (still && u._op9h && dist(u.pos.x, u.pos.z, u._op9h.x, u._op9h.z) > 15) gone++; }); }); if (n >= (tanks ? 1 : 8) && gone <= n / 3) out.push([G.name, tanks ? 12 * n : n]);
    });
    return out.sort(function (a, b) { return b[1] - a[1]; });
  }
  /** Into battle `b` of campaign `st`. False when it cannot be fought here (the staff has it then). */
  function fight(st, b) {
    var g = game(), mi = mapIndex(b.map), M = mi && L.G.MAPS[mi - 1], p = st.player, s, k;
    if (!g || !M || b.done) return false;
    W.OpScreens122.close();
    L.on = { st: st, id: b.id, sent: {}, live: false, day: null, felled: {}, hit: { n: 0, mortar: 0 }, auto: g.autoCommand !== false };
    g.campaign = { op122: st.op };
    g.playerTeam = p;
    g.campaignDeploy = function () {};                         // the map's own men stay away
    L.loading = true; g.bridge122 = null;
    try { g.loadMap(mi); } finally { g.campaignDeploy = null; L.loading = false; }
    g.weatherAuto = false;
    if (g.setWeather) g.setWeather(b.wx || 'overcast');
    if (g.setTimeOfDay) g.setTimeOfDay(b.hour / 60);
    var T = turned(st, b, M);
    if (T) g.mapDef = T;
    try { W.Missions122.setup(g, { type: kindOf(b, M.hist122), attacker: b.att }); } finally { if (T) g.mapDef = M; }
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
    g.paused = true; auto(g, false);
    var X = A().get(st.op), line = X.N[b.node].title || X.N[b.node].name, go = function () {
      var w = b.att === p && !g.autoCommand ? idle(g, p).length : 0; g.battleSnapshot = g.serialize(); g.paused = false;
      if (w && g.ui && g.ui.toast) g.ui.toast((w === 1 ? 'One platoon has no order and stays where it is' : w + ' platoons have no order and stay where they are') + '. “New orders” sends them; Auto leaves them to your staff');
    };
    if (g.deploy122 === true && W.Deploy122) { W.Deploy122.begin(g, { reason: 'campaign', onBegin: go }); manual(g, p); }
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
   *    (With wings it is asked of each of them: at Oosterbeek two companies were marching on the ferry, and not a shot fired at them, when the attack was called off because the third had
   *    been stopped. While one of them still gets nearer to its place the attack goes on, down to half its men.)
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
  var DAY = { spent: 0.65, dry: 150, still: 480, step: 8, wear: 0.1, finish: 3, out: 0.58, over: 1.5, foot: 2, gaveUp: 0.25, warn: 0.6, quiet: 60, stand: 60, anew: 300, thrown: 30, away: 15, late: 480, stuck: 45, hands: 10, again: 0.12, near: 70, off: 9, floor: 0.52, slack: 90 };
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
    if (a && q.out && (q.out[a] || 0) > (D.through || 0)) { D.through = q.out[a]; D.gain[a] = q.t; D.turn = q.t; }      // in a breakthrough every man and vehicle off the far edge is a gain
    if (q.on) { D.on = q.t; D.turn = q.t; }                          // one of its wings has come nearer to its own place, whatever has become of the others
    D.tell = null;
    if (!a && q.t - D.turn >= DAY.still) { s = D.me ? (D.me === 2 ? 1 : 2) : f[1] < f[2] ? 1 : 2; return { by: s, how: 'run down', got: q.g ? q.g[s - 1] : n[s] }; }      // both came on, and neither is getting anywhere
    if (q.g) { n[1] = q.g[0]; n[2] = q.g[1]; }
    [a === 1 ? 2 : 1, a === 1 ? 1 : 2].forEach(function (s) {                                              // the defence first: he who is leaving anyway has lost
      var e = s === 1 ? 2 : 1, v = null;
      if (a !== s) {
        if (D.way[s] && f[s] <= DAY.out && q.p[e] >= DAY.over * q.p[s] && n[e] >= DAY.foot) v = { by: s, how: 'pulled out', got: n[e] };
        else if (!D.way[s] && f[s] <= DAY.gaveUp && q.p[e] >= 2 * q.p[s]) v = { by: s, how: 'gave in', got: n[e] };
      } else if (!q.busy) {
        w = f[s] <= DAY.floor ? D.gain[s] : Math.max(D.gain[s], D.on || 0);      // (down to half it is over even so)
        if (f[s] <= DAY.spent && q.t - w >= DAY.dry && q.p[s] < DAY.finish * q.p[e]) v = { by: s, how: 'broken off', got: n[s] };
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
    var T = (g.victoryPoints || []).filter(function (v) { return v.owner !== a; }), d = [], fit = W.Missions122.fit, M = g.mission122, E = M && M.type === 'breakthrough' && M.exits && M.exits[a];
    if ((!T.length && !E) || !fit) return null;
    g.units.forEach(function (u) { if (u.team !== a || !fit(u)) return; var m = 1e9; if (E) { var ex = Math.max(E.x0 - u.pos.x, 0, u.pos.x - E.x1), ez = Math.max(E.z0 - u.pos.z, 0, u.pos.z - E.z1); d.push(ex * ex + ez * ez); return; } T.forEach(function (v) { var x = u.pos.x - v.x, z = u.pos.z - v.z; m = Math.min(m, x * x + z * z); }); d.push(m); });
    return d.length ? Math.sqrt(d.sort(function (p, q) { return p - q; })[d.length >> 2]) : null;
  }
  /** Every piece of ground a man can walk about in, on the ground floor, as `Deploy122.openGround` finds them and with the one rule it does not know: nobody passes
   *  under a flight of stairs. At Arnhem that shuts whole houses in, which its flood called open. { id: cell -> piece, main, n: cells of the main one, size } */
  function pieces(g) {
    var N = gridN(), P = g.pathfinder, S = g.structures, id = new Int32Array(N * N), st = new Int32Array(N * N), size = [0], k = 0, best = 0, bn = 0, was = P.foot, DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1],
      under = S && S.any && S.underFlight && g.stair115 !== false, i0, top, n, c, x, z, e, nx, nz, j;
    P.foot = true;
    try {
      for (i0 = 0; i0 < N * N; i0++) {
        if (id[i0] || !P.passable(i0 % N, (i0 / N) | 0)) continue;
        top = 0; n = 0; k++; st[top++] = i0; id[i0] = k;
        while (top) {
          c = st[--top]; x = c % N; z = (c / N) | 0; n++;
          for (e = 0; e < 4; e++) {
            nx = x + DX[e]; nz = z + DZ[e]; j = nz * N + nx;
            if (nx < 0 || nz < 0 || nx >= N || nz >= N || id[j] || !P.canStep(x, z, nx, nz, 0) || (under && S.underFlight(x, z, 0, DX[e], DZ[e]))) continue;
            id[j] = k; st[top++] = j;
          }
        }
        size[k] = n; if (n > bn) { bn = n; best = k; }
      }
    } finally { P.foot = was; }
    return { id: id, main: best, n: bn, size: size };
  }
  /** NOBODY BEGINS THE DAY SHUT IN. The missions scatter an attacker's men into cover, and the best cover is a house: at Arnhem on the 19th seventeen Germans
   *  of 136 stood in houses from which no door leads to the street, and were still there at the end. Whoever cannot walk away from where he stands is put
   *  on the nearest ground from which he can; an attacker at a window too, he is there to go forward. A defender at his window stays: he has what he needs.
   *  Returns how many. */
  function letOut(g) {
    if (!g.pathfinder || !g.pathfinder.canStep) return 0;
    var O = pieces(g), N = gridN(), G = L.G.cellCenter, c0 = G(0), step = G(1) - c0, used = {}, n = 0, at = (g.mission122 || {}).at;
    function cell(v) { return Math.round((v - c0) / step); }
    function open(i) { return O.id[i] === O.main || O.size[O.id[i]] >= O.n / 20; }
    g.units.forEach(function (u) { if (u.alive) used[cell(u.pos.z) * N + cell(u.pos.x)] = 1; });
    g.units.forEach(function (u) {
      if (!u.alive || !u.def || u.def.vehicle || u.def.towed || u.embarkedIn) return;
      if ((u.garrison || u._strSpot != null || u._gunSpot != null) && u.team !== at) return;
      var cx = cell(u.pos.x), cz = cell(u.pos.z), r, i, k, d, best = -1, bd = 1e9;
      if (open(cz * N + cx)) return;
      for (r = 1; r < 40 && r * r <= bd; r++) for (k = Math.max(1, cz - r); k <= Math.min(N - 2, cz + r); k++) for (i = Math.max(1, cx - r); i <= Math.min(N - 2, cx + r); i++) {
        if (Math.max(Math.abs(i - cx), Math.abs(k - cz)) !== r || used[k * N + i] || !O.id[k * N + i] || !open(k * N + i)) continue;
        d = (i - cx) * (i - cx) + (k - cz) * (k - cz); if (d < bd) { bd = d; best = k * N + i; }
      }
      if (best < 0) return;
      used[best] = 1; n++;
      if (u._strSpot != null || u._gunSpot != null) { if (W.Buildings122 && W.Buildings122.unseat) W.Buildings122.unseat(g, [u]); u._strSpot = null; u._gunSpot = null; u.hold = false; u.lvl = 0; }
      u.path = []; u.queue = []; u.pathIdx = 0; u.state = 'idle'; u.pos.x = G(best % N); u.pos.z = G((best / N) | 0); if (g.terrain && g.terrain.heightAt) u.pos.y = g.terrain.heightAt(u.pos.x, u.pos.z);
      if (u.anchor && u.anchor.copy) u.anchor.copy(u.pos);
      if (u.mesh && u.mesh.position) u.mesh.position.copy(u.pos);
    });
    return n;
  }
  function foot(g) {
    var n = { 1: 0, 2: 0 }, fit = W.Missions122.fit, add = function (u) { if (n[u.team] != null && u.def && !u.def.vehicle) n[u.team]++; };
    g.units.forEach(function (u) { if (fit(u)) add(u); });
    ((L.on && L.on.off) || []).forEach(function (u) { if (g.units.indexOf(u) < 0) add(u); });      // who has got through and off the far edge is no loss
    return n;
  }
  /** Once a second while the battle lasts. */
  function dusk(g) {
    var q = L.on, m = g.mission122, M = W.Missions122, t = g.battleClock || 0, D = q.day, N, b, s, r, me = !q.nobody && (g.playerTeam === 1 || g.playerTeam === 2) ? g.playerTeam : 0, P = {};
    if (!m || !m.st || !m.st.str0 || !M || !M.power) return;
    if (!D || t < D.at) {
      b = A().battle(q.st, q.id);
      q.off = null;
      D = q.day = { at: -9, att: b.att, me: me, way: { 1: true, 2: true }, p0: { 1: m.st.str0[1], 2: m.st.str0[2] }, n0: foot(g) };
      if (b.att) D.way[b.att === 1 ? 2 : 1] = !b.cut;
      q.back = null; q.no = null; q.staff = null; q.orders = null;
      q.out9 = letOut(g);
      g.units.forEach(function (u) { u._op9h = { x: u.pos.x, z: u.pos.z }; });      // where each man started: the way back leads there
    }
    if (t - D.at < 1) return;
    D.at = t; D.me = me; N = foot(g);
    for (s = 1; s <= 2; s++) P[s] = M.power(g, s) + ((m.st.out || {})[s] || 0);
    D.f = me ? Math.min(P[me] / Math.max(1, D.p0[me]), D.n0[me] >= 20 ? N[me] / D.n0[me] : 1) : 1;
    if (q.back) {
      if (m.st.spent) m.st.spent = t || 0.01;                                       // the mission would end it in the middle of the way back
      leave(g, q.back);
      if ((q.back.end = parted(q.back, goingOf(g, q.back, t)))) { over(g, { by: q.back.by, how: q.back.how, got: (groundOf(g) || [0, 0])[(q.back.how === 'pulled out' || q.back.how === 'gave in' ? 3 - q.back.by : q.back.by) - 1], back: q.back }); return; }
      rail(g); return;
    }
    r = ends(D, { t: t, p: P, n: N, own: (g.victoryPoints || []).map(function (v) { return v.owner; }), g: groundOf(g), near: D.att ? reach(g, D.att) : null, out: m.st.outN, on: !!(q.staff && t - q.staff.gain < 2), busy: !!(m.st.hold || m.st.link || m.type === 'ambush') });
    if (!r && m.st.spent && D.att && D.att === m.at && D.att !== me) r = { by: D.att, how: 'broken off', got: (groundOf(g) || [0, 0])[D.att - 1] };      // two fifths left: the mission's own measure, whatever it has just taken
    if (r) { turnBack(g, r, t); rail(g); return; }
    if (D.att && D.att !== me) attack(g, D.att, t);
    if (me && !D.told && D.f <= DAY.warn) { D.told = true; if (!D.tell && g.ui && g.ui.toast) g.ui.toast('Four in ten of our men are down', 'bad'); }
    if (D.tell && D.tell.how === 'run down' && D.f > 0.75) D.tell = null;             // he is taking his time: that is his business
    // HIS OWN ATTACK HAS COME TO A STOP when nobody has got any nearer for a minute, or when every group he sent forward has been thrown back: at Son they lay "holding after a mauling" for
    // the last 25 minutes and nobody said a word. He is asked, the battle waits, and he is told what he has left
    if (me && D.att === me) {
      if (D.tell && D.tell.how === 'broken off' && D.f > DAY.floor && t - D.turn < DAY.stand) D.tell = null;
      D.lie = thrown(g, me) ? D.lie || t : 0;
      if (!D.tell && D.lie && t - D.lie >= DAY.thrown && t - D.turn >= DAY.stand) D.tell = { by: me, how: 'thrown back' };
      // he has sent somebody new since he answered, or has taken something and stood still for five minutes after it: then he is asked again. (At two and a half minutes an attack at Oosterbeek that took
      // one place after the other along the river was asked three times on its way)
      if (q.no && ((q.no.lie && !D.lie) || (D.gain[me] > q.no.t && t - D.gain[me] >= DAY.anew && t - D.turn >= 2 * DAY.stand))) q.no = null;
      // STILL STRONG, AND NOBODY GETS ON: at Valkenswaard three arrows took two places in ten minutes for 22 men, and then 130 men and fifteen tanks stood for half an hour. Nothing waits and nobody asks him: the
      // panel says so, and names whoever has no orders yet
      D.slack = !D.tell && !g.autoCommand && t - D.turn >= DAY.slack && (groundOf(g) || [0, 0])[me - 1] < A().TAKE ? D.turn || 0.01 : 0;
      if (D.slack && D.slack !== D.said9 && !(t - D.toast9 < DAY.anew)) { D.said9 = D.slack; D.toast9 = t; if (g.ui && g.ui.toast) g.ui.toast('Nobody is getting any further. “New orders” sends them on'); }
    }
    if (D.tell && !asked(q, D) && !q.can && offer(q.st, A().battle(q.st, q.id), g)) { q.can = t || 1; if (!g.paused) { g.paused = true; q.held = true; } if (g.ui && g.ui.toast) g.ui.toast((D.att === me ? 'Our attack has come to a stop' : 'Our men can do no more') + '. The battle waits for your word', 'bad'); }
    if (!D.tell) q.can = 0;
    if (me && D.att && D.att !== me && !D.near && t - D.turn >= DAY.still - 60) { D.near = true; if (g.ui && g.ui.toast) g.ui.toast('Their attack is running down'); }
    if (me && D.near && t - D.turn < DAY.still - 60) D.near = false;
    rail(g);
  }
  /** Has the player said already that he fights on? Asked again only when it has got much worse: another eighth of his strength gone. */
  function asked(q, D) { return !!q.no && D.f > q.no.f - DAY.again; }

  // ---- how the computer attacks -------------------------------------------------------
  /*  BY WINGS, EACH WITH A PLACE OF ITS OWN TO TAKE, with the same big arrows the player draws (`Deploy122.addArrow`), which he does not see. The game's own commander
   *  has one plan for a whole side and one objective in it, and its phases go by the clock: after three minutes ninety-six men lay "holding the
   *  objective" on a ring forty metres wide round a house nobody had taken, and the mortars had them (Oosterbeek, 17 September: 107 of 148). A wing is three or
   *  four rifle sections that stand together, with the machine guns, anti-tank teams and tanks nearest to them; the tubes, the guns on wheels and the headquarters stay with
   *  the commander. Taken, it goes on to the next place; broken, it stays where it is; stopped for good, it tries another one. */
  var WING = { size: 4, next: 20, pair: 30, other: 90, held: 150, stuck: 120 };
  function wings(g, T) {
    var m = g.mission122, X = m.axis || { lx: 1, lz: 0 }, Z = (m.zones && m.zones[T]) || [], foot = [], more = [], out = [], by = {}, k;
    g.squads.forEach(function (sq) {
      var r = rec9(sq, T), a, b = 1e9;
      if (!r || sq.group === 'command' || r.live.some(function (u) { return u.def.towed; })) return;
      a = g._squadArm ? g._squadArm(sq, r.live) : 'rifle';
      if (a === 'indirect') return;
      r.t = r.cx * X.lx + r.cz * X.lz; r.zone = 0;
      Z.forEach(function (z, i) { var dx = Math.max(z.x0 - r.cx, 0, r.cx - z.x1), dz = Math.max(z.z0 - r.cz, 0, r.cz - z.z1), d = dx * dx + dz * dz; if (d < b) { b = d; r.zone = i; } });
      if (a === 'armour' || a === 'support' || a === 'at') more.push(r); else if (r.live.length > 3) foot.push(r);
    });
    if (!foot.length) { foot = more.filter(function (r) { return r.live[0].def.vehicle; }); more = more.filter(function (r) { return foot.indexOf(r) < 0; }); }
    foot.forEach(function (r) { (by[r.zone] || (by[r.zone] = [])).push(r); });
    for (k in by) {
      var R = by[k].sort(function (p, q) { return p.t - q.t; }), n = Math.max(1, Math.round(R.length / WING.size)), i;
      for (i = 0; i < n; i++) out.push({ sq: [], rs: R.slice(Math.round(i * R.length / n), Math.round((i + 1) * R.length / n)), bad: {} });
    }
    out.forEach(function (w) { w.sq = w.rs.map(function (r) { return r.sq; }); w.x = w.rs.reduce(function (a, r) { return a + r.cx; }, 0) / w.rs.length; w.z = w.rs.reduce(function (a, r) { return a + r.cz; }, 0) / w.rs.length; delete w.rs; w.more = 0; });
    more.forEach(function (r) { var b = null, bd = 1e9; out.forEach(function (w) { var d = dist(w.x, w.z, r.cx, r.cz) + w.more * 20; if (d < bd) { bd = d; b = w; } }); if (b) { b.sq.push(r.sq); b.more++; } });
    return out;
  }
  /** The place wing `w` goes for: the nearest that is not ours. TWO WINGS GO FOR ONE PLACE rather than each for its own (mass where it is to be decided: one company against a held house and its
   *  neighbours is no better than one to one), a third one looks elsewhere; a place it has been stopped before counts as so much farther. */
  function aim9(g, S, w, T) {
    var b = -1, bd = 1e9;
    (g.victoryPoints || []).forEach(function (v, i) {
      if (v.owner === T) return;
      var d = dist(v.x, v.z, w.x, w.z) + (w.bad[i] | 0) * WING.stuck, k = S.w.filter(function (o) { return o !== w && o.v === i && o.id; }).length;
      d += k === 1 ? -WING.pair : k > 1 ? (k - 1) * WING.other : 0;
      if (d < bd) { bd = d; b = i; }
    });
    return b;
  }
  /** The way there on foot, as the corners of an arrow. */
  function way9(g, a, c) {
    var P = g.pathfinder, G = L.G.cellCenter, c0 = G(0), step = G(1) - c0, cell = function (v) { return Math.round((v - c0) / step); }, f = P.nearestPassable(cell(a.x), cell(a.z), 14), e = P.nearestPassable(cell(c.x), cell(c.z), 14), p;
    if (!f || !e) return null;
    if (P.newFrame) P.newFrame();
    p = P.find(f.x, f.z, e.x, e.z);
    if (!p || !p.length) return null;
    p = [{ x: a.x, z: a.z }].concat(p.map(function (q) { return { x: q.gx != null ? G(q.gx) : q.x, z: q.gz != null ? G(q.gz) : q.z }; }));
    return W.Deploy122.geom ? W.Deploy122.geom.simplify(p, 2.4) : p;
  }
  /** Once a second, one wing at a time: a way across the whole field is ten milliseconds and more of looking. */
  function attack(g, T, t) {
    var q = L.on, D9 = W.Deploy122, m = g.mission122, S = q.staff, V = g.victoryPoints || [];
    if (q.plain || !D9 || !D9.addArrow || !m.roles || m.roles[T] !== 'attack' || m.type === 'crossing' || m.type === 'breakthrough' || m.type === 'armour') return;
    if (!S) { D9.clearArrows(g, T); S = q.staff = { by: T, w: wings(g, T), i: -1, gain: -99, log: q.orders || (q.orders = []) }; }
    if (!S.w.length) return;
    S.i = (S.i + 1) % S.w.length;
    (function (w, i) {
      var a = w.id ? D9.arrow(g, w.id) : null, r = a && a._run, L9 = w.sq.map(function (s) { return rec9(s, T); }).filter(Boolean), n = 0, x = 0, z = 0, v, p;
      if (!L9.length) { w.id = null; return; }
      L9.forEach(function (o) { n += o.live.length; x += o.cx * o.live.length; z += o.cz * o.live.length; });
      w.x = x / n; w.z = z / n;
      if (r && V[w.v] && r.state !== 'back' && r.state !== 'done') { x = dist(V[w.v].x, V[w.v].z, w.x, w.z); if (x < w.near - DAY.step) { w.near = x; S.gain = t; } }
      if (r) {
        if (r.state === 'back') return;
        if (r.state === 'done') { if (w.done == null) w.done = t; if (t - w.done < WING.next) return; }
        else if (r.ev && r.ev.held != null && t - (w.held == null ? -999 : w.held) > WING.held) { w.held = t; w.bad[w.v] = (w.bad[w.v] | 0) + 1; }
        else return;
      }
      v = aim9(g, S, w, T);
      if (v < 0 || (r && r.state !== 'done' && v === w.v)) return;
      p = way9(g, w, V[v]);
      if (!p) { w.bad[v] = (w.bad[v] | 0) + 3; return; }
      if (a) D9.removeArrow(g, w.id);
      w.v = v; w.done = null; w.near = dist(V[v].x, V[v].z, w.x, w.z);
      w.id = D9.addArrow(g, { team: T, group: { name: 'Wing ' + (i + 1), squads: L9.map(function (o) { return o.sq; }) }, kind: 'assault', pts: p, target: v, start: { at: 'H' } });
      S.log.push([Math.round(t), i + 1, V[v].label || V[v].name || v, n]);
    })(S.w[S.i], S.i);
  }

  // ---- the way back ----------------------------------------------------------------
  function rec9(sq, T) { var fit = W.Missions122.fit, live = (sq.members || []).filter(function (u) { return u.team === T && fit(u) && !u.embarkedIn; }), x = 0, z = 0; live.forEach(function (u) { x += u.pos.x; z += u.pos.z; }); return live.length ? { sq: sq, live: live, cx: x / live.length, cz: z / live.length } : null; }
  function dist(ax, az, bx, bz) { return Math.sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz)); }
  /** Side `r.by` has had enough, and turns back. */
  function turnBack(g, r, t) {
    var q = L.on, m = g.mission122, s = r.by, to = r.how === 'gave in' ? 'stay' : r.how === 'pulled out' ? 'rear' : r.got >= A().FOOT ? 'held' : 'start', T = g.ui && g.ui.toast;
    q.back = { by: s, how: r.how, got: r.got, t: t, to: to, id: 'b' + Math.round(t * 10), up: W.Missions122.power(g, s) };
    if (m.log) m.log.push({ t: +t.toFixed(1), ev: 'going back', by: s, how: r.how, got: r.got, to: to });
    if (q.staff && q.staff.by === s) { W.Deploy122.clearArrows(g, s); q.staff = null; }
    if (T && s !== g.playerTeam) g.ui.toast(r.how === 'gave in' ? 'They are laying down their arms' : r.how === 'pulled out' ? 'They have had enough. They are pulling out' : to === 'held' ? 'Their attack is spent. They are falling back to what they have taken' : 'Their attack has failed. They are going back', 'good');
    if (to !== 'stay' || !g._squadSurrender) return;
    // no way out and hardly a man left: section by section they put their weapons down, and it is said once
    if (T) g.ui.toast = function () {};
    try { g.squads.slice().forEach(function (sq) { var o = rec9(sq, s); if (o) g._squadSurrender(sq, o.live); }); } finally { if (T) { delete g.ui.toast; if (g.ui.toast !== T) g.ui.toast = T; } }
  }
  /** WHO HAS REACHED THE EDGE OF THE FIELD IS OFF IT: away, safe, and at the roll call tonight. He used to lie down there under the same guns. */
  function leave(g, B) {
    var M = W.Missions122, st = (g.mission122 || {}).st || {}, go = [], p;
    if (!g.removeUnit) return 0;
    g.units.forEach(function (u) {
      var j = u.team === B.by && u.squad && u.squad._op9b;
      if (j && j.id === B.id && j.edge && !j.tubes && u.def && M.fit(u) && dist(u.pos.x, u.pos.z, j.to.x, j.to.z) <= (j.there ? 24 : DAY.off)) go.push(u);
    });
    if (!go.length) return 0;
    go.slice().forEach(function (u) { g.units.forEach(function (r) { if (r.embarkedIn && r.embarkedIn === u && go.indexOf(r) < 0) go.push(r); }); });      // and whoever rides on it
    p = M.power(g, B.by);
    go.forEach(function (u) { g.removeUnit(u); u.alive = false; });                                     // (`L.on.off` has them: `install`)
    if (st.out) st.out[B.by] += p - M.power(g, B.by);
    B.off = (B.off | 0) + go.length;
    return go.length;
  }
  /** How far they have got, for `parted`. */
  function goingOf(g, B, t) {
    var fit = W.Missions122.fit, hit = -1e9, up = B.off | 0, on = 0, off = B.off | 0;
    g.units.forEach(function (u) {
      if (u.team !== B.by || !u.def) return;
      if (u._attackedT > hit) hit = u._attackedT;
      if (!fit(u) || u.embarkedIn) return;
      up++;
      var j = u.squad && u.squad._op9b;
      if (j && j.id === B.id && j.tubes) off++;                                      // (the tubes were never forward)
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
    // where they started is at the edge of the field as a rule: off it they are out of the fire, and nowhere on it
    if (B.to !== 'held') { best = edgeOf(g, m, T, h.x, h.z); return !best.none && dist(best.x, best.z, h.x, h.z) < DAY.near ? { x: best.x, z: best.z, edge: true } : { x: h.x, z: h.z }; }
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
  /** Has every group he sent forward by an arrow been thrown back (`_run.state` of Deploy122)? */
  function thrown(g, T) {
    var P = (W.Deploy122 && W.Deploy122.arrowsOf ? W.Deploy122.arrowsOf(g, T) : []).filter(function (a) { return a._run && a._run.over == null && a._run.state !== 'wait' && { assault: 1, advance: 1, flank: 1 }[a.kind]; });      // (`onward122`: sorted out and on Auto again, it is not thrown back any more)
    return P.length > 0 && P.every(function (a) { return a._run.state === 'back'; });
  }
  /** WHO DOES IT. At Neerpelt and Oosterbeek two thirds of the attacker's men fell to three tubes nobody ever saw, and nothing on the screen said so: a newcomer lost his platoons in the open and did not know to what.
   *  A tube may fire only at what somebody on its side can see (`_teamSeesMortarTarget`), so smoke is the answer until it is known where they stand; then the guns are (`mission122.tubes`: found by ear, `tubes122`; or simply seen). */
  function tubes(g, T) {
    var H = L.on.hit || { n: 0, mortar: 0 }, m = g.mission122 || {}, at = null, best = 0;
    if (H.n < 8 || H.mortar < 0.4 * H.n) return '';
    if (m.tubes && m.tubes.forEach) m.tubes.forEach(function (q, u) { if (q.at && u.alive && u.team !== T && u.def && u.def.kind === 'mortar' && g.time - q.t < 90 && q.n > best) { best = q.n; at = q.at; } });
    if (!at) (g.units || []).some(function (u) { var c = u.alive && !u.downed && u.team === 3 - T && u.def && u.def.kind === 'mortar' && u._contactT && u._contactT[T]; if (c == null || c === false || g.time - c > 60) return false; at = (u._contactAt && u._contactAt[T]) || u.pos; return true; });
    return '<li><b>Their mortars</b> hit ' + H.mortar + ' of the ' + H.n + ' men we lost. ' + (at ? 'They fire from ' + esc(whereabouts(g, at)) + ': put the guns on them.' : 'Smoke in front of a platoon hides it from them.') + '</li>';
  }
  /** A place in words: "200 m north of the pool by the road". */
  function whereabouts(g, p) {
    var b = null, bd = 1e9, C9 = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
    ((g.mission122 || {}).objectives || []).forEach(function (o) { var d = dist(o.x, o.z, p.x, p.z); if (o.kind === 'flag' && o.label && d < bd) { bd = d; b = o; } });
    if (!b) return 'behind their line';
    return bd < 12 ? b.label.replace(/^The /, 'the ') : Math.max(50, Math.round(bd * 4 / 50) * 50) + ' m ' + C9[((Math.round(Math.atan2(p.z - b.z, p.x - b.x) / (Math.PI / 4)) % 8) + 8) % 8] + ' of ' + b.label.replace(/^The /, 'the ');
  }
  /** WHAT HE HAS LEFT when his attack stands: who has not been in it (no arrow, and still within sixty metres of where they started), smoke, what can be called for. */
  function left(g, T) {
    var fit = W.Missions122.fit, new9 = idle(g, T, true), sm = 0, calls = [], o = tubes(g, T);
    (g.squads || []).forEach(function (s) { if (s.members.some(function (u) { return u.team === T && fit(u) && u.smokeAmmo > 0; })) sm++; });
    (g.supportOptions ? g.supportOptions(T) : []).forEach(function (q) { if (q.n > 0) calls.push(q.def.name + (q.n === 1 ? ' once' : q.n === 2 ? ' twice' : ' ' + q.n + ' times')); });
    if (new9.length) o += '<li><b>The reserve.</b> ' + new9.slice(0, 2).map(function (q) { return esc(q[0]); }).join(' and ') + (new9.length === 1 ? ' has' : ' have') + ' not been in it yet.</li>';
    if (sm) o += '<li><b>Smoke.</b> ' + (sm === 1 ? 'One squad still has some. Choose it,' : sm + ' squads still have some. Choose one,') + ' press K, click where it is to fall.</li>';
    if (calls.length) o += '<li><b>Guns.</b> ' + esc(calls.join(', ')) + ', from “Call for fire”.</li>';
    return '<ul>' + o + '<li><b>Another way.</b> Draw new arrows, from another side or to another objective.</li></ul>';
  }
  /** What the player can do about it: { word, ask, by }, or null when there is nowhere to go. */
  function offer(st, b, g) {
    var me = st.player, N = A().get(st.op).N, low = A().placeOf(st, b).name.replace(/^The /, 'the '), w, n = (groundOf(g) || [0, 0])[me - 1];
    if (b.att === me) return { word: 'Break off the attack', how: 'broken off', ask: n >= A().FOOT ? 'The attack stops where it stands. The ' + n + ' objectives we hold stay ours, and the fight goes on tomorrow.' : 'The attack stops. We have taken too little to stay, and go back to where we started.' };
    w = A().way(st, b.node, me);
    if (!w) return null;
    return { word: 'Pull out', how: 'pulled out', ask: 'We leave ' + low + ' to them and fall back to ' + N[w.to].name.replace(/^The /, 'the ') + (w.boats ? ', over the river, without our vehicles and guns.' : '.') };
  }
  /** The panel under the guns: how strong we still are, and the way to end it; that our men can do no more; or that theirs are going back. */
  function rail(g) {
    var q = L.on, D = q.day, h = W.document.getElementById('hudRail'), p = W.document.getElementById('op9day'), b, o, s, B = q.back, tell = D && D.tell && !asked(q, D) ? D.tell : null;
    if (!h || !g.playerTeam || g.playerTeam > 2) return;
    if (!p) { styles(); p = W.document.createElement('div'); p.id = 'op9day'; p.addEventListener('click', onRail); h.insertBefore(p, h.children[1] || null); if (W.addEventListener) W.addEventListener('resize', function () { if (p.isConnected) fitIn(p); }); }
    b = A().battle(q.st, q.id); o = offer(q.st, b, g);
    s = q.ask === 'leave' ? '<b>Leave this battle undecided?</b><p>The day goes back to before it. You can fight it again, or give it to the staff.</p><div><button type="button" data-d9="yes">Leave</button><button type="button" data-d9="no">Fight on</button></div>'
      : B && B.by !== g.playerTeam ? (B.how === 'gave in' ? '<b>They are laying down their arms</b><p>There is no way out for them, and hardly a man left.</p>'
        : '<b>' + (B.how === 'pulled out' ? 'They are pulling out' : 'Their attack has failed') + '</b><p>' + (B.how === 'pulled out' ? 'They are leaving the field to us.' : B.to === 'held' ? 'They are falling back to the ' + B.got + ' objectives they hold.' : 'They are going back to where they started.') + ' It ends when nobody has fired on them for a minute.</p><button type="button" data-d9="let">Let them go</button>')
      : '<b>' + (tell && o ? (b.att === g.playerTeam ? 'Our attack has come to a stop' : 'Our men can do no more') : 'We have ' + pc(D.f) + ' % of our strength') + '</b>' + (!o ? '<p>The road behind us is closed. Nobody gets out of here today.</p>'
      : q.ask ? '<p>' + esc(o.ask) + '</p><div><button type="button" data-d9="yes">' + esc(o.word === 'Pull out' ? 'Pull out' : 'Break off') + '</button><button type="button" data-d9="no">Fight on</button></div>'
      : tell ? '<p>' + esc(tired(tell, D)) + '</p>' + (b.att === g.playerTeam ? left(g, g.playerTeam) : '') + (W.Deploy122 && W.Deploy122.openPlan ? '<div><button type="button" data-d9="plan">New orders</button></div>' : '') + '<div><button type="button" data-d9="ask">' + esc(o.word === 'Pull out' ? 'Pull out' : 'Break off') + '</button><button type="button" data-d9="on">Fight on</button></div>'
      : (D.slack ? '<p>' + esc(slack(g, D)) + '</p>' : '') + (W.Deploy122 && W.Deploy122.openPlan ? '<button type="button" data-d9="plan" title="Shift+P: the battle waits while you draw new arrows">New orders</button>' : '') + '<button type="button" data-d9="ask">' + esc(o.word) + '</button>');
    if (p.d9 !== s) { p.d9 = s; p.innerHTML = s; fitIn(p); }
    p.className = !B && D.f <= DAY.warn || tell ? 'on hot' : 'on';
  }
  /** ON A LOW SCREEN (1280 x 720) the list of what he has left gets a scroll bar of its own: the buttons under it stay in sight, or the battle would wait for a word he cannot give. */
  function fitIn(p) {
    var u = p.querySelector && p.querySelector('ul'), over;
    if (!u || !u.style || !p.getBoundingClientRect) return;
    u.style.maxHeight = ''; u.style.overflowY = '';
    over = p.getBoundingClientRect().bottom - (W.innerHeight - 8);
    if (over > 0) { u.style.maxHeight = Math.max(56, u.clientHeight - over) + 'px'; u.style.overflowY = 'auto'; }
  }
  function pc(f) { return Math.round(100 * Math.min(1, f == null ? 1 : f)); }
  /** Nobody has got any further, and he has men to spare: for how long, and who has no orders yet (an arrow that waits for its hour is an order). */
  function slack(g, D) {
    var none = idle(g, g.playerTeam).map(function (q) { return q[0]; }), who = idle(g, g.playerTeam, true).map(function (q) { return q[0]; }).filter(function (n) { return none.indexOf(n) >= 0; }), n = who.length, m = Math.floor((D.at - D.slack) / 60);
    if (n > 3) who = who.slice(0, 2).concat((n - 2) + ' more');
    return 'Nobody has got any further for ' + (m < 2 ? 'a minute' : m + ' minutes') + '. ' + (who.length ? who.join(', ').replace(/, ([^,]*)$/, ' and $1') + (who.length > 1 ? ' have' : ' has') + ' no orders yet.' : 'New arrows send them on.');
  }
  /** What the player is told when his side has reached the point where the computer's would stop. */
  function tired(v, D) {
    var m = Math.max(1, Math.floor((D.at - D.gain[v.by]) / 60));
    return v.how === 'thrown back' ? 'Every group we sent forward has been thrown back. We have ' + pc(D.f) + ' % of our strength left.'
      : v.how === 'run down' ? 'We have ' + pc(D.f) + ' % of our strength, and have not got any further for eight minutes.'
      : v.how === 'broken off' ? 'We have ' + pc(D.f) + ' % of our strength left, and have taken nothing ' + (D.gain[v.by] ? 'more ' : '') + 'for ' + (m === 1 ? 'a minute.' : m + ' minutes.')
      : 'We have ' + pc(D.f) + ' % of our strength left, and they are far more than we are.';
  }
  function onRail(e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-d9]') : null, k = b && b.getAttribute('data-d9'), g = game(), q = L.on;
    if (!k || !q || !q.live || !q.day) return;
    e.stopPropagation();
    if (k === 'yes' && q.ask === 'leave') { quit(g, true); return; }
    if (q.ask === 'leave' && q.ran) g.paused = false;                                      // the question stopped the battle; "Fight on" sets it going again
    if (k === 'let') { if (q.back) q.back.let = true; return; }
    if (k === 'on' || (k === 'plan' && q.day.tell) || (k === 'no' && q.ask !== 'leave' && q.day.tell)) { q.no = { f: q.day.f, t: q.day.at, lie: q.day.lie }; q.can = 0; if (q.held) g.paused = false; q.held = false; }      // he fights on, and the battle with him
    q.ask = k === 'ask';
    if (k === 'yes') leaveOff(g); else rail(g);
    if (k === 'plan' && !W.Deploy122.openPlan(g) && g.ui && g.ui.toast) g.ui.toast(g.fpv ? 'The plan opens from above: leave the first-person view first' : 'The plan cannot be opened now');      // (it holds the battle while it is open, and lets it go when it is closed)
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
      team = out ? e : r.got >= A().FOOT ? 0 : e, place = A().placeOf(st, b).name.replace(/^The /, 'the '), got = r.got === 1 ? 'one objective' : r.got + ' of its ' + A().OBJ + ' objectives', who = mine ? 'We' : 'They', took = team && !b.g0[s - 1] ? ' have taken ' : ' hold ', why;
    why = r.how === 'pulled out' ? (mine ? 'We have pulled out of ' + place + '.' : 'They have had enough, and are pulling out of ' + place + '.')
      : r.how === 'gave in' ? 'With no way out and hardly a man left, they have laid down their arms.'
      : (r.how === 'run down' ? 'Their attack has run down: it has not come on for eight minutes.' : who + ' have broken off the attack' + (r.back && r.back.to === 'start' && r.back.end !== 'let go' ? ' and gone back to where they started.' : '.')) + (r.got ? ' ' + who + took + got + (team ? ', too little to stay on.' : ' tonight.') : ' It took nothing.');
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
    if (!r.why) r.why = plain((m && m.st && m.st.done && m.st.done.text) || msg);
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
      '#op9day.on{display:flex}#op9day b{font-weight:600;font-variant-numeric:tabular-nums}#op9day.hot{border-color:#b5563f}#op9day.hot b{color:#f0a08c}#op9day p{margin:0;color:#b9b8a8;text-wrap:pretty}#op9day div{display:flex;gap:6px}#op9day ul{margin:0;padding:0;list-style:none}#op9day li{margin:0 0 5px;color:#b9b8a8}#op9day.hot li b{color:#e9e0c8}#op9day [data-d9=plan]{border-color:#cfb87c;color:#f3e7bd}',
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
    guns(false); if (L.on && L.on.auto) auto(g, true);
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
  /** …and what he started with is no foothold: on the first day it takes two that were not his in the morning (`FOOT`). Then he holds what has his colour on the
   *  field; before that only what he has taken. */
  function groundOf(g) {
    var q = L.on, b = A().battle(q.st, q.id), O = A().OBJ, a = b.att || b.first, n = { 0: 0, 1: 0, 2: 0 }, all, x, a0 = b.g0[a - 1], k, took;
    (g.victoryPoints || []).forEach(function (v) { n[v.owner === 1 || v.owner === 2 ? v.owner : 0]++; });
    all = n[0] + n[1] + n[2]; x = n[a];
    if (!all) return null;
    took = O * (x - (q.n0 || 0)) / all;
    k = !b.att || q.n0 == null ? O * x / all : !a0 ? (Math.round(took) >= A().FOOT ? O * x / all : Math.max(0, took)) : x >= q.n0 ? a0 + (O - a0) * (x - q.n0) / Math.max(1, all - q.n0) : a0 * x / q.n0;
    k = Math.round(k);
    return a === 1 ? [k, O - k] : [O - k, k];
  }
  /** The mission's sentence about the end, as the campaign says it. */
  function plain(t) {
    return String(t || '').replace(/^Time\. /, 'The day has run out. ').replace(/The attack took (\d+) of what it was sent for and no more\./, function (_, n) { return 'The attack took ' + (n === '1' ? 'one objective' : (['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][n] || n) + ' objectives') + ' and no more.'; });
  }
  /** What the battle did, in the campaign's terms: {won, g, left, kills, how, mins}. */
  function tally(g, kind) {
    var st = L.on.st, b = A().battle(st, L.on.id), r = g.battleResult || {}, p = st.player, foe = p === 1 ? 2 : 1, O = A().OBJ, left = {}, kills = {}, gid, uid;
    var won = r.team != null ? r.team : kind === 'win' ? p : kind === 'lose' ? foe : 0;
    for (gid in L.on.sent) { left[gid] = {}; kills[gid] = {}; for (uid in L.on.sent[gid]) left[gid][uid] = []; }
    // ONE MAN, ONE KILL. The engine credits whoever brings a man down, and once more when that man bleeds to death: the squads of a report claimed 71 where the others had lost 55. Counted here are the dead, as they fell
    // (`felled`, kept by `install`), and whoever still lies on the field at the end
    var claim = function (k, n) { var i = String(k).indexOf(':'), G = k.slice(0, i), U = k.slice(i + 1); if (kills[G] && left[G][U]) kills[G][U] = (kills[G][U] | 0) + n; };
    for (var k9 in L.on.felled || {}) claim(k9, L.on.felled[k9]);
    var off = (L.on.off || []).filter(function (u) { return g.units.indexOf(u) < 0; });      // whoever left the field on his own feet, or drove through, is alive
    g.units.concat(off).forEach(function (u) {
      if (!u.op122) return;
      var i = u.op122.indexOf(':'), G = u.op122.slice(0, i), U = u.op122.slice(i + 1);
      if (!left[G] || !left[G][U]) return;
      var by = u.alive && u.downed && u._downSource; if (by && by.op122 && by.team !== u.team) claim(by.op122, 1);
      if (off.indexOf(u) >= 0 || (u.alive && !u.downed && !u.surrendered && !u.captured)) left[G][U].push(u.type);
    });
    var att = b.att || b.first, def = att === 1 ? 2 : 1, ground = groundOf(g) || (won === 1 ? [O, 0] : won === 2 ? [0, O] : [Math.round(O / 2), O - Math.round(O / 2)]);
    // a column that was stopped has taken no ground, whichever flags it drove past; one that got through has a foothold on the far side
    if (g.mission122 && g.mission122.type === 'ambush') { won = won === att ? 0 : won; ground = b.g0.slice(); if (r.team === att && ground[att - 1] < A().FOOT) { ground[att - 1] = A().FOOT; ground[def - 1] = O - A().FOOT; } }
    if (won === att && ground[att - 1] < A().TAKE) { ground[att - 1] = A().TAKE; ground[def - 1] = O - A().TAKE; }
    if (won === def && ground[att - 1] >= A().TAKE) { ground[att - 1] = A().TAKE - 1; ground[def - 1] = O - A().TAKE + 1; }
    // the clock has run out on an attack that holds a foothold: nobody has won today, and it goes on from there tomorrow, as the briefing says. Nobody left alive holds nothing
    var why = plain(r.why), up = b.sides[att].some(function (id) { return left[id] && Object.keys(left[id]).some(function (k) { return left[id][k].length > 0; }); });
    if (won === def && !r.gone && ground[att - 1] >= A().FOOT && ground[att - 1] > (b.g0[att - 1] | 0) && !(g.mission122 && g.mission122.type === 'ambush')) { if (up) { won = 0; why = why.replace(/ The position holds\.$/, ''); } else ground = att === 1 ? [0, O] : [O, 0]; }
    if (r.gone) ground = r.gone === 1 ? [0, O] : [O, 0];                     // who left has left all of it
    return { won: won, g: ground, left: left, kills: kills, bridge: g.bridge122 || null, how: r.how || '', why: why, mins: Math.max(1, Math.round((r.clock || g.battleClock || 0) / 60)) };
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
      leave: function () { var w = L.was; L.was = null; g.campaign = null; g._campaignLive = false; g.playerTeam = w ? w.team : 1; g.paused = w ? w.paused : false; if (g.ui && g.ui.toast) { if (L.unkept) g.ui.toast('This browser will not keep the campaign: it is lost when the page is closed', 'bad'); else g.ui.toast('The campaign is saved'); } },
    }, ui);
  }
  function open(id, o) {
    var st = id ? A().fresh(id, Object.assign({}, o)) : null;
    if (!st) return false;
    A().staff(st, st.player); save(st); screens(st);
    return true;
  }
  function resume(id) { var st = load(id); if (!st) return false; screens(st, { tab: 'all', was: st.day }); return true; }
  /** The Campaign button while one of these is open. */
  function button() {
    var g = game(), q = L.on;
    if (q && !q.live && q.day) { after(); return; }
    if (q && q.live) { if (g.deployment || !q.day) { quit(g, true); return; } if (q.ask !== 'leave') q.ran = !g.paused; g.paused = true; q.ask = 'leave'; rail(g); return; }      // nothing has happened yet; or he is asked first
    var id = g.campaign && g.campaign.op122; if (id) resume(id);
  }

  var pend = { player: 1, weather: 'history' };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  /** How many of a campaign's battlefields have a map here to be fought on: [with one, all]. */
  function covered(D) {
    var N = A().get(D.id).N, M = L.G ? L.G.MAPS : [], n = [0, 0], k;
    for (k in N) if (!N[k].source) { n[1]++; if (M.some(function (m) { return m && ((m.serves122 || []).indexOf(D.id + ':' + k) >= 0 || (N[k].maps || []).some(function (o) { return (o.name || o) === m.name; })); })) n[0]++; }
    return n;
  }
  /** The picker's entry for each of these campaigns. One that is still being tested says so, and which part of it has no ground yet; and a campaign in progress
   *  is not thrown away by one click. */
  function row() {
    if (!on()) return '';
    return A().list().map(function (D) {
      var id = D.id, st = load(id), day = st && A().date(D, st.day), sure = !!(st && pend.sure && pend.sure.id === id), n = covered(D), old = false;
      pend.sure = null;
      if (!st) try { old = !!W.localStorage.getItem(keyOf(id)); } catch (e) { }
      return '<div class="cp-row op9" data-op="' + esc(id) + '"><b>' + esc(D.name + (D.testing ? ' (in testing)' : '')) + '</b><i>' + esc(D.subtitle || '') + '</i><p>' + esc(D.blurb || '') +
        (n[0] < n[1] ? ' ' + n[0] + ' of its ' + n[1] + ' battlefields have a map so far. Battles at the others are fought by the staff, by the rules.' : '') + '</p>' + (old ? '<p>The campaign saved here comes from another version of the game and cannot go on.</p>' : '') +
        (st ? '<button data-op-do="resume">' + (st.phase === 'over' ? 'See how it ended' : 'Go on, ' + esc(day.short || day.text)) + '</button>' + (st.phase !== 'over' && A().older(st) ? '<p style="margin:8px 0 0">' + esc(A().older(st)) + '</p>' : '') : '') +
        (st ? '<p style="margin:12px 0 0">' + (st.phase === 'over' ? 'Another one:' : 'Or a new one:') + '</p>' : '') + '<div class="cp-drow op9-o" style="flex-wrap:wrap;gap:8px 0;margin-top:' + (st ? 6 : 0) + 'px">' + [1, 2].map(function (s) { return '<button class="cp-d' + (pend.player === s ? ' sel' : '') + '" data-op-side="' + s + '">' + esc(D.sides[s].name) + '</button>'; }).join('') +
        [['history', 'Weather as it was'], ['uncertain', 'Weather uncertain']].map(function (w) { return '<button class="cp-d' + (pend.weather === w[0] ? ' sel' : '') + '" data-op-wx="' + w[0] + '">' + w[1] + '</button>'; }).join('') +
        '</div><div style="margin-top:8px"><button data-op-do="' + (st && !sure && st.phase !== 'over' ? 'ask' : 'new') + '">' + (sure ? 'Yes, start over: the saved campaign is lost' : st ? 'Start over' : 'Begin') + '</button></div></div>';
    }).join('');
  }
  /** A click in the picker: true when it was ours. `o`: { diff, unlimited, close(), redraw() }. */
  function pick(ev, o) {
    var t = ev.target, b = t && t.closest ? t.closest('[data-op-do],[data-op-side],[data-op-wx]') : null, r = b && b.closest('[data-op]');
    if (!r) return false;
    var id = r.getAttribute('data-op'), k = b.getAttribute('data-op-do');
    if (b.getAttribute('data-op-side')) { pend.player = +b.getAttribute('data-op-side'); o.redraw(); return true; }
    if (b.getAttribute('data-op-wx')) { pend.weather = b.getAttribute('data-op-wx'); o.redraw(); return true; }
    if (k === 'ask') { pend.sure = { id: id }; o.redraw(); return true; }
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
    wrap('removeUnit', function (g, a) { var q = L.on, u = a[0]; if (q && q.live && u && u.op122 && u.alive && !u.downed && !u.surrendered && !u.captured) (q.off || (q.off = [])).push(u); return false; });
    wrap('_moraleOnDeath', function (g, a) { var q = L.on, u = a[0], by = a[1]; if (q && q.live && q.felled && u && u.op122 && by && by.op122 && by.team !== u.team) q.felled[by.op122] = (q.felled[by.op122] | 0) + 1; if (q && q.live && q.hit && u && u.op122 && u.team === g.playerTeam && !(u.def && u.def.vehicle)) { q.hit.n++; if (by && by.def && by.team !== u.team && by.def.kind === 'mortar') q.hit.mortar++; } return false; });
    wrap('setMode', function (g, a) { if (!L.on || !L.on.live || L.loading || a[0] === 'play') return false; if (g.ui && g.ui.toast) g.ui.toast('No editor in a campaign battle. The Campaign button leads out of it'); return true; });
    return true;
  }

  W.OpLive122 = { install: install, open: open, resume: resume, load: load, save: save, fight: fight, result: result, verdict: verdict, after: after, quit: quit, again: again, leaveOff: leaveOff, ends: ends, parted: parted, rims: rims, letOut: letOut, pieces: pieces, ruleOf: ruleOf, kindOf: kindOf, his: his, indoors: indoors, wings: wings, attack: attack, gridN: gridN, cell: function (i) { return L.G.cellCenter(i); }, backward: backward, DAY: DAY, asTheyAre: asTheyAre, LOAD: LOAD, tally: tally, plan: plan, share: share, deploy: deploy, groupsFor: groupsFor, mapFor: mapFor, bridge: bridge, row: row, pick: pick, button: button, on: on, get state() { return L.on; }, get maps() { return L.G ? L.G.MAPS : []; } };
})();
