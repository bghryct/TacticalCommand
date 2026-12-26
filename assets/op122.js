/* =============================================================================
 * OP122 (round 122) — THE OPERATIONAL CAMPAIGN: the rules, with no campaign in them.
 * =============================================================================
 *
 * The owner wants the whole of Operation Market Garden as a campaign, planned and read day by day on a map of the country
 * and fought on grounds drawn to scale from the maps of the time; the Eastern Front, Normandy and France are to follow. So
 * this file knows nothing of Market Garden. It reads ONE DEFINITION (assets/campaigns/market122.js is the first) and plays
 * it, for either side, with the computer on the other. Its rules, names, maps, drawing and words are our own.
 *
 * HOW IT PLAYS
 *   · Several FRONTS are fought in the same days, each a chain of linked battlefields. One turn is one day.
 *   · Morning: every battlegroup gets an order — attack next door, hold, march up the road, rest. The staff has filled
 *     them in already (`staff`); the player changes what he likes. The enemy's are given at the same time, unseen.
 *   · Where an attack meets a defence there is a BATTLE for that battlefield's seven objectives. It is fought live
 *     (`report`) or decided here (`resolve`). GROUND DECIDES: five of seven and the battlefield falls, and the front
 *     moves; two and the attacker keeps his foothold and the battle goes on tomorrow; less and he is thrown back. Who
 *     holds the field at the end keeps his wounded and mends his tanks.
 *   · Night: the winners' motorised groups go on up an open road, engineers work on the bridges, supply is counted, the
 *     tired rest, the diggers dig. Then the clock moves, and what arrives tomorrow arrives.
 *   · A FORCE PERSISTS: named squads under named leaders, with their losses, kills and experience. Each front has its own
 *     requisition, from what that division really had; it stops when the road to the front is cut.
 *
 * WHAT A DEFINITION HOLDS (tools/test_round122_campaign.js plays a second, made-up one through the same code):
 *   id, name, subtitle, start 'yyyy-mm-dd', days, theatre, player, sides {1, 2: {name, ...}}
 *   fronts   [{id, name, chain: [node...], flank: [node...]}]
 *   nodes    {id: {name, at: [lon, lat], front, side, worth: {1, 2} (a figure, or one a day), cover, tank, town, fight: {1, 2}, maps: [name...],
 *             source: side (an assembly area the other side cannot enter), dz: may be dropped on, last,
 *             starts: {side that attacks: {map, 1: [[x0, z0, x1, z1]...], 2: [...]}}: where the two start, in fractions of the field, in
 *             a battle the map was not made for}}
 *   links    [{a, b, kind: 'road'|'track'|'ferry', km, bridge: id, cap, back: only to fall back by}]
 *   bridges  {id: {name, guard: node, st: 'up'|'blown', wired: {side: chance}, bailey: {side, nights, forced: nights with the enemy on the far bank}}}
 *   groups   [{id, side, name, short, parent, arm, day, at, alt, by: 'road'|'air', lift, motor, static, dash, ammo, stock,
 *             needs: a condition without which it does not come up, till: the last day it is still sent, front: the front it is lent to (the staff
 *             keeps it there; the player may do as he likes), many: its name is a plural, force: a Toe122 choice, text: who they are, one sentence}]
 *   weather  [{air: 'full'|'part'|'none', wx, sky, text}]            one for each day
 *   axis     {1: [node...], 2: [...]}                                the way each side's motorised groups go
 *   rp       {front: {1: [per day], 2: [per day]}}
 *   stocks   {id: [{t: template, max, day, road}]}                   what a division could send up
 *   support  [{side, name, if: {...}, give: {fire support key: missions}}]     if: front, node, air, from, to (days), attack, nation, group (one of these is there), not (somebody else than these is there), arrived, ammo, road
 *   plan     {1: [[day, group, kind, node, weight, with]...], 2: [...]}   what was really ordered; the staff leans on it (weight 9 unless said;
 *            `with`: only on a day when that battlegroup can do the same)
 *   endings  [{id, if: condition, title, grade: {1, 2}, text: {1, 2}}]   the first whose condition holds
 *   history  {firsts: {node: day}}, medals, text
 *   made     which edition of the definition this is, raised when a campaign already begun cannot be made what a new one is; older {edition: one sentence
 *            for whoever goes on with a campaign begun under it}
 *   names    {army: {last: [...] or as: army, and the ranks of who leads a company, platoon, troop, tank, gun, weapon, section: [...]}}
 *             (an army is the side's or the battlegroup's `nation`, or the `ranks` a battlegroup says it has)
 *
 * Pure rules: no DOM, no THREE, no Math.random (its dice are in the save: `st.rng`). Needs window.Squads (templates) and
 * window.Toe122 (the formations). Notes: .claude/wip122/campaign/NOTES.md.
 * ========================================================================== */
(function () {
  'use strict';

  var W = typeof window !== 'undefined' ? window : globalThis;
  var OBJ = 7, TAKE = 5, FOOT = 2;                 // objectives on a battlefield; to take it; to stay on it
  var ACTIVE = 3;                                  // battlegroups of a side that fight in one battle: the lead, its support, a third
  var SHARE = [1, 0.55, 0.3];                      // how much of each is in it
  var STACK = 3;                                   // battlegroups of a side on one battlefield
  var MARCH = { road: { foot: 1, motor: 1 }, track: { foot: 1, motor: 2 }, ferry: { foot: 1, motor: 99 } };
  var ALLOW = { foot: 1, motor: 4 };               // what a day's march is worth
  var CAP = { road: 4, track: 2, ferry: 1 };       // battlegroups a link carries in a day
  var AMMO = [0.5, 0.72, 0.92, 1], TIRED = [1, 0.95, 0.86, 0.74], VET = [0.78, 1, 1.22];

  function TPL() { return (W.Squads && W.Squads.TEMPLATES) || {}; }
  function foe(s) { return s === 1 ? 2 : 1; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sum(a, f) { var s = 0; for (var i = 0; i < a.length; i++) s += f(a[i], i); return s; }

  // ---------------------------------------------------------------------------
  // THE DEFINITIONS
  // ---------------------------------------------------------------------------
  var READY = {};
  function list() { return W.OPERATIONS122 || []; }
  /** A definition by its id, indexed once. */
  function get(id) {
    if (READY[id]) return READY[id];
    var D = null, k;
    list().forEach(function (d) { if (d.id === id) D = d; });
    if (!D) return null;
    var X = { D: D, N: D.nodes, adj: {}, G: {}, B: D.bridges || {}, F: {}, order: [] };
    for (k in X.N) { X.N[k].id = k; X.adj[k] = []; }
    D.links.forEach(function (l, i) { l.i = i; X.adj[l.a].push({ l: l, to: l.b }); X.adj[l.b].push({ l: l, to: l.a }); });
    D.groups.forEach(function (g) { X.G[g.id] = g; X.order.push(g.id); });
    for (k in X.B) X.B[k].id = k;
    D.fronts.forEach(function (f) { X.F[f.id] = f; });
    return (READY[id] = X);
  }
  function of(st) { return get(st.op); }

  /** What is wrong with a definition, in words: names that name nothing, a day that never comes. */
  function validate(D) {
    var bad = [], T = TPL(), N = D.nodes, G = {}, k;
    var say = function (s) { bad.push(D.id + ': ' + s); };
    ['id', 'name', 'start', 'days', 'sides', 'fronts', 'nodes', 'links', 'groups', 'weather', 'rp', 'endings'].forEach(function (f) { if (D[f] == null) say('no ' + f); });
    if (bad.length) return bad;
    var node = function (n, who) { if (!N[n]) say(who + ' names a battlefield that is not there: ' + n); };
    D.fronts.forEach(function (f) { f.chain.concat(f.flank || []).forEach(function (n) { node(n, 'front ' + f.id); if (N[n] && N[n].front !== f.id) say(n + ' is in the chain of ' + f.id + ' and says it is of ' + N[n].front); }); });
    for (k in N) {
      if (!N[k].source && !D.fronts.some(function (f) { return f.id === N[k].front; })) say('battlefield ' + k + ' is on no front');
      if (!Array.isArray(N[k].at) || N[k].at.length !== 2) say('battlefield ' + k + ' has no place on the map');
      if (!N[k].source && !(N[k].worth && N[k].worth[1] != null && N[k].worth[2] != null)) say('battlefield ' + k + ' is worth nothing to somebody');
    }
    D.links.forEach(function (l) { node(l.a, 'a link'); node(l.b, 'a link'); if (!MARCH[l.kind]) say('link ' + l.a + '-' + l.b + ' of no known kind: ' + l.kind); if (l.bridge && !(D.bridges || {})[l.bridge]) say('link ' + l.a + '-' + l.b + ' crosses a bridge that is not there: ' + l.bridge); });
    for (k in D.bridges || {}) node(D.bridges[k].guard, 'bridge ' + k);
    D.groups.forEach(function (g) {
      if (G[g.id]) say('two battlegroups are called ' + g.id);
      G[g.id] = g; node(g.at, 'battlegroup ' + g.id); (g.alt || []).concat(g.dash || []).forEach(function (n) { node(n, 'battlegroup ' + g.id); });
      if (!(g.day >= 0 && g.day < D.days)) say('battlegroup ' + g.id + ' comes on day ' + g.day);
      if (g.stock && !(D.stocks || {})[g.stock]) say('battlegroup ' + g.id + ' draws on a stock that is not there: ' + g.stock);
      if (g.front && !D.fronts.some(function (f) { return f.id === g.front; })) say('battlegroup ' + g.id + ' is lent to a front that is not there: ' + g.front);
      if (g.till != null && !(g.till >= g.day && g.till < D.days)) say('battlegroup ' + g.id + ' is sent until day ' + g.till + ' and comes on day ' + g.day);
      if (g.needs) ['hold', 'open', 'road', 'on'].forEach(function (c) { [].concat(g.needs[c] || []).forEach(function (n) { node(n, 'what battlegroup ' + g.id + ' waits for'); }); });
      if (W.Toe122 && !W.Toe122.FORMATIONS[g.force.id]) say('battlegroup ' + g.id + ' is raised as an unknown formation: ' + g.force.id);
    });
    for (k in D.stocks || {}) D.stocks[k].forEach(function (s) { if (!T[s.t]) say('stock ' + k + ' offers a squad that is not in the game: ' + s.t); });
    if (D.weather.length !== D.days) say(D.weather.length + ' days of weather for ' + D.days + ' days');
    D.fronts.forEach(function (f) { [1, 2].forEach(function (s) { if (!D.rp[f.id] || !D.rp[f.id][s] || D.rp[f.id][s].length !== D.days) say('requisition of ' + f.id + ' for side ' + s + ' is not one figure a day'); }); });
    [1, 2].forEach(function (s) {
      ((D.plan || {})[s] || []).forEach(function (p) { if (!G[p[1]]) say('the plan of side ' + s + ' names no such battlegroup: ' + p[1]); else if (G[p[1]].side !== s) say('the plan of side ' + s + ' orders the enemy: ' + p[1]); if (p[3]) node(p[3], 'the plan of side ' + s); if (!(p[0] >= 0 && p[0] < D.days)) say('the plan of side ' + s + ' has a day ' + p[0]); });
      ((D.axis || {})[s] || []).forEach(function (n) { node(n, 'the axis of side ' + s); });
    });
    (D.support || []).forEach(function (r) { for (var g in r.give) if (!GUNS[g] && !FIRE_RP[g]) say('support "' + r.name + '" gives guns nobody knows: ' + g); ['group', 'not'].forEach(function (k) { [].concat((r.if || {})[k] || []).forEach(function (id) { if (!D.groups.some(function (q) { return q.id === id; })) say('support "' + r.name + '" names a battlegroup nobody knows: ' + id); }); }); });
    if (!D.endings.length || D.endings[D.endings.length - 1].if) say('the last ending must hold always, or an operation can end as nothing');
    return bad;
  }

  // ---------------------------------------------------------------------------
  // THE CALENDAR AND THE DICE
  // ---------------------------------------------------------------------------
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function nth(n) { return n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  function date(D, day) {
    var p = String(D.start).split('-'), d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + day));
    return { d: d.getUTCDate(), th: nth(d.getUTCDate()), m: d.getUTCMonth() + 1, y: d.getUTCFullYear(), num: d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(),
      short: d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()].slice(0, 4).replace(/^(Janu|Febr|Marc|Apri|Augu|Octo|Nove|Dece)$/, function (x) { return x.slice(0, 3); }),
      text: DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() };
  }
  /** The campaign's own dice, kept in the save: a day played again from the same save falls the same way. */
  function rnd(st) {
    var t = st.rng = (st.rng + 0x6D2B79F5) | 0;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function weather(st, day) { var D = of(st).D; return D.weather[st.wx[day == null ? st.day : day]] || D.weather[D.weather.length - 1]; }

  // ---------------------------------------------------------------------------
  // MEN, WRITTEN SHORT: 'uksten ukpara*7 ukbren'
  // ---------------------------------------------------------------------------
  function pack(men) {
    var out = [], i, n;
    for (i = 0; i < men.length; i += n) { n = 1; while (men[i + n] === men[i]) n++; out.push(men[i] + (n > 1 ? '*' + n : '')); }
    return out.join(' ');
  }
  function unpack(s) {
    var out = [];
    if (s) s.split(' ').forEach(function (p) { var q = p.split('*'); for (var i = 0; i < (+q[1] || 1); i++) out.push(q[0]); });
    return out;
  }
  function count(s) { return s ? sum(s.split(' '), function (p) { return +(p.split('*')[1]) || 1; }) : 0; }
  function isHull(t) { var x = TPL()[t], m = x && x.men; return !!m && m.length <= 2 && (x.cat === 'armour' || x.cat === 'transport' || x.cat === 'atgun' || x.cat === 'arty' || (x.cat === 'recon' && m.every(function (q) { return q === m[0]; }) && x.rp > m.length * 3 && !/sniper/.test(t))); }

  // ---------------------------------------------------------------------------
  // A FORCE: platoons of slots, squads with names
  // ---------------------------------------------------------------------------
  function pick(st, a) { return a[Math.floor(rnd(st) * a.length) % a.length]; }
  function nationOf(D, G, t) { var x = TPL()[t]; return (G && G.nation) || (x && x.nation) || 'us'; }
  /** What a squad's leader commands: a company, a platoon, a troop of tanks, a tank, a gun, a mortar or a bazooka, a section. */
  function postOf(t, o) {
    var c = (TPL()[t] || {}).cat;
    if (o.boss || (c === 'command' && o.arm === 'hq')) return 'company';
    if (c === 'command') return 'platoon';
    if (c === 'armour') return o.first ? 'troop' : 'tank';
    if (c === 'atgun' || c === 'arty') return 'gun';
    if (c === 'transport' || (c === 'recon' && isHull(t))) return 'tank';
    return c === 'rifle' ? 'section' : 'weapon';
  }
  /** Rank by post, and a name nobody in the battlegroup has. `names[army]`: { company, platoon, troop, tank, gun, weapon, section: [rank...],
   *  last: [name...] } or `as`: whose names they share. */
  function leaderFor(st, D, G, f, t, o) {
    var all = D.names || {}, nm = all[G.ranks || nationOf(D, G, t)], used = {}, last, free, k;
    if (!nm) return '';
    for (k in f.squads) used[f.squads[k].lead.slice(f.squads[k].lead.lastIndexOf(' ') + 1)] = 1;
    f.fallen.forEach(function (q) { if (q.lead) used[q.lead.slice(q.lead.lastIndexOf(' ') + 1)] = 1; });
    last = nm.last || all[nm.as].last; free = last.filter(function (n) { return !used[n]; });
    return pick(st, nm[postOf(t, o)] || nm.section) + ' ' + pick(st, free.length ? free : last);
  }
  function newSquad(st, D, G, f, o) {
    var uid = G.id + '-' + (++f.seq);
    f.squads[uid] = { uid: uid, t: o.t, name: o.name, lead: leaderFor(st, D, G, f, o.t, o), men: pack(o.men), est: pack(o.est || o.men), vet: o.vet == null ? 1 : o.vet, kills: 0, battles: 0, lost: 0, medals: [] };
    return uid;
  }
  /** The battlegroup as it stood on its first day, from its establishment (Toe122). */
  function raise(st, D, G) {
    var X = W.Toe122, when = { date: date(D, G.day).num, front: D.theatre || 'west' }, f = { seq: 0, platoons: [], squads: {}, fallen: [] };
    if (!X) return f;
    var c = X.clean(G.force, when, false);
    var parts = X.build(c, when, false), tanks = parts.length > 1 && parts.every(function (p) { return p.arm === 'armour'; });   // one troop on its own is led by its own leader
    parts.forEach(function (p) {
      var pl = { name: p.name, arm: p.arm, slots: [] };
      p.squads.forEach(function (q) {
        if (!q.on || !q.men.length) return;
        var est = q.men.length < q.full ? null : q.men, vet = G.vet != null && !q.veh ? G.vet : q.vet;
        pl.slots.push(newSquad(st, D, G, f, { t: q.t, name: q.name, men: q.men, est: est || q.men, vet: vet, arm: p.arm, first: !pl.slots.length, boss: tanks && !f.platoons.length && !pl.slots.length }));
      });
      if (pl.slots.length) f.platoons.push(pl);
    });
    if (!G.static) f.platoons.push({ name: 'Attached', arm: 'other', add: true, slots: [null, null, null, null, null, null] });
    return f;
  }
  function squadsOf(f) { var out = []; f.platoons.forEach(function (p) { p.slots.forEach(function (u) { if (u && f.squads[u]) out.push(f.squads[u]); }); }); return out; }
  function menIn(f) { return sum(squadsOf(f), function (q) { return isHull(q.t) ? 0 : count(q.men); }); }
  function hullsIn(f) { return sum(squadsOf(f), function (q) { return isHull(q.t) ? count(q.men) : 0; }); }
  /** A hull that is a gun: it is towed, and nobody would call it a vehicle. */
  function isGun(t) { var c = isHull(t) && TPL()[t].cat; return c === 'atgun' || c === 'arty'; }
  /** What stands there: { men, veh, gun }, of a whole force or (`some`, {squad: 1}) of the squads named. */
  function headsOf(f, some) {
    var o = { men: 0, veh: 0, gun: 0 };
    squadsOf(f).forEach(function (q) { if (!some || some[q.uid]) o[isGun(q.t) ? 'gun' : isHull(q.t) ? 'veh' : 'men'] += count(q.men); });
    return o;
  }
  function estOf(f) { return sum(squadsOf(f), function (q) { return isHull(q.t) ? 0 : count(q.est); }); }
  /** What a squad is worth: its price, for the men it still has, at its experience. */
  function worthOf(q) { var t = TPL()[q.t]; return t ? t.rp * count(q.men) / t.men.length * VET[clamp(q.vet, 0, 2)] : 0; }
  function strength(f) { return sum(squadsOf(f), worthOf); }
  /** The same squads at full establishment: what "strength 60%" is a share of. */
  function paper(f) { return sum(squadsOf(f), function (q) { var t = TPL()[q.t]; return t ? t.rp * count(q.est) / t.men.length * VET[clamp(q.vet, 0, 2)] : 0; }); }
  function health(f) { var p = paper(f) + sum(f.platoons, function (l) { return l.add ? 0 : sum(l.slots, function (u) { return u ? 0 : 9; }); }); return p > 0 ? strength(f) / p : 0; }

  // ---------------------------------------------------------------------------
  // A NEW CAMPAIGN
  // ---------------------------------------------------------------------------
  /** A battlefield, and a battlegroup, as they stand before the first morning. */
  function ground0(N) { return { side: N.side || 0, g: N.side === 1 ? [OBJ, 0] : N.side === 2 ? [0, OBJ] : [0, 0], dig: N.dig == null ? 1 : N.dig, since: -1 }; }
  function group0(st, D, G) { return { st: 'wait', at: null, force: raise(st, D, G), tired: G.tired | 0, ammo: G.ammo == null ? 3 : G.ammo, order: null, back: [], came: null }; }
  function fresh(id, o) {
    var X = get(id), D = X && X.D, k;
    if (!D) return null;
    o = o || {};
    var seed = o.seed == null ? (Date.now() ^ 0x5bf03635) | 0 : o.seed | 0;
    var st = { v: 1, op: D.id, player: o.player === 2 ? 2 : o.player === 1 ? 1 : D.player || 1, diff: o.diff || 'regular', unlimited: !!o.unlimited, seed: seed, rng: seed,
      made: D.made || 1, day: 0, phase: 'orders', wx: D.weather.map(function (w, i) { return i; }), nodes: {}, bridges: {}, groups: {}, rp: { 1: {}, 2: {} }, battles: [], news: [], log: [], firsts: {}, over: null, started: o.now || 0 };
    // "uncertain" weather: each day may have its neighbour's. The first day is the first day.
    if (o.weather === 'uncertain') for (var i = 1; i < st.wx.length; i++) { var j = clamp(i + Math.floor(rnd(st) * 3) - 1, 1, st.wx.length - 1), t = st.wx[i]; st.wx[i] = st.wx[j]; st.wx[j] = t; }
    st.weather = o.weather === 'uncertain' ? 'uncertain' : 'history';
    for (k in X.N) if (!X.N[k].source) st.nodes[k] = ground0(X.N[k]);
    for (k in X.B) st.bridges[k] = { st: X.B[k].st || 'up', work: 0, blow: null };
    D.groups.forEach(function (G) { st.groups[G.id] = group0(st, D, G); });
    D.fronts.forEach(function (f) { st.rp[1][f.id] = 0; st.rp[2][f.id] = 0; });
    dawn(st);
    return st;
  }
  /** A save from disk, or null if this build cannot play it. A campaign is changed while people play it: what this build has and the save has not yet (a
   *  battlegroup, a battlefield, a bridge, a front) is put in as it stands at the start, and what is no longer there is taken out of it; if one of today's
   *  battles was about that, the day begins again with its orders. And a battle not fought yet is given the map there is now: one may have come, or gone. */
  function revive(st) {
    var X = st && st.v === 1 && get(st.op), D = X && X.D, lost = 0, k;
    if (!X || !st.groups || !st.nodes || !st.bridges || !st.rp || !(st.day >= 0)) return null;
    for (k in st.groups) if (!X.G[k]) { delete st.groups[k]; lost++; }
    for (k in st.nodes) if (!X.N[k] || X.N[k].source) { delete st.nodes[k]; lost++; }
    for (k in st.bridges) if (!X.B[k]) delete st.bridges[k];
    for (k in X.N) if (!X.N[k].source && !st.nodes[k]) st.nodes[k] = ground0(X.N[k]);
    for (k in X.B) if (!st.bridges[k]) st.bridges[k] = { st: X.B[k].st || 'up', work: 0, blow: null };
    D.groups.forEach(function (G) { if (!st.groups[G.id]) st.groups[G.id] = group0(st, D, G); });
    D.fronts.forEach(function (f) { [1, 2].forEach(function (s) { if (st.rp[s] && st.rp[s][f.id] == null) st.rp[s][f.id] = 0; }); });
    if (lost) for (k in st.groups) { var g = st.groups[k]; if (g.at && !X.N[g.at]) { g.st = 'gone'; g.at = null; } g.order = null; }
    st.battles = st.battles || [];
    if (st.battles.some(function (b) { return !X.N[b.node] || [1, 2].some(function (s) { return b.sides[s].some(function (id) { return !X.G[id]; }); }); })) { st.battles = []; if (st.phase === 'battles') st.phase = 'orders'; }
    if (lost && st.phase === 'orders') { staff(st, 1); staff(st, 2); }
    st.battles.forEach(function (b) { if (!b.done) b.map = mapFor(st, b); });
    return st;
  }

  /** What whoever goes on with this campaign has to know: it was begun under an earlier edition of the definition, and is not made over. '' when it was not. */
  function older(st) { var D = of(st).D, e = st.made || 1, t = []; for (; e < (D.made || 1); e++) if ((D.older || {})[e]) t.push(D.older[e]); return t.join(' '); }

  // ---------------------------------------------------------------------------
  // READING THE FIELD
  // ---------------------------------------------------------------------------
  function here(st, id) { var g = st.groups[id]; return !!g && g.st === 'here'; }
  function at(st, n, s) { var X = of(st); return X.order.filter(function (id) { return here(st, id) && st.groups[id].at === n && (!s || X.G[id].side === s); }); }
  function holder(st, n) { var X = of(st); return X.N[n].source || (st.nodes[n] ? st.nodes[n].side : 0); }
  function contested(st, n) { return !!st.nodes[n] && at(st, n, 1).length > 0 && at(st, n, 2).length > 0; }
  function ground(st, n, s) { return st.nodes[n] ? st.nodes[n].g[s - 1] : 0; }
  /** Will a column of side `s` get through this battlefield today? */
  function open(st, n, s) { return of(st).N[n].source ? of(st).N[n].source === s : holder(st, n) === s && (!contested(st, n) || ground(st, n, s) >= TAKE); }
  function bridgeOf(st, l) { return l.bridge ? st.bridges[l.bridge].st : 'up'; }
  /** Can this battlegroup go over this link? `boats`: over a river without a bridge, on foot. */
  function crosses(st, l, G) {
    var whole = bridgeOf(st, l) !== 'blown' && l.kind !== 'ferry';
    if (whole) return !(l.foot && G.motor);
    return G.motor ? false : 'boats';
  }
  /** Every place a side's lorries reach from its bases. A battlefield being fought over is reached and not passed. */
  function supplied(st, s) {
    var X = of(st), seen = {}, q = [];
    for (var k in X.N) if (X.N[k].source === s) { seen[k] = 0; q.push(k); }
    while (q.length) {
      var n = q.shift();
      if (!X.N[n].source && !open(st, n, s)) continue;
      X.adj[n].forEach(function (e) {
        if (seen[e.to] != null || e.l.kind === 'ferry' || bridgeOf(st, e.l) === 'blown') return;
        if (X.N[e.to].source ? X.N[e.to].source !== s : holder(st, e.to) !== s && !at(st, e.to, s).length) return;
        seen[e.to] = seen[n] + 1; q.push(e.to);
      });
    }
    return seen;
  }
  function threatAt(st, n, s) {      // enemy battlegroups that could be on it tomorrow
    var X = of(st), out = at(st, n, foe(s));
    X.adj[n].forEach(function (e) { if (e.l.back) return; at(st, e.to, foe(s)).forEach(function (id) { if (!X.G[id].static && crosses(st, e.l, X.G[id])) out.push(id); }); });
    return out;
  }
  /** Does the player know of this enemy battlegroup? Of one in contact, or next to ground of his. */
  function known(st, id) {
    var X = of(st), G = X.G[id], p = st.player, n = st.groups[id].at;
    if (G.side === p || G.static) return true;
    if (!n) return false;
    if (at(st, n, p).length) return true;
    return X.adj[n].some(function (e) { return at(st, e.to, p).length > 0; });
  }

  // ---------------------------------------------------------------------------
  // POWER: who has what in a battle
  // ---------------------------------------------------------------------------
  var MEMO = null;                                 // while the staff is thinking no force changes: each is weighed once
  function kit(f) {
    if (MEMO && MEMO.kit.has(f)) return MEMO.kit.get(f);
    var o = { inf: 0, mg: 0, mor: 0, at: 0, arm: 0, all: 0 };
    squadsOf(f).forEach(function (q) {
      var t = TPL()[q.t], v = worthOf(q), c = t ? t.cat : 'rifle';
      o.all += v;
      if (c === 'mg') o.mg += v; else if (c === 'mortar' || c === 'arty') o.mor += v; else if (c === 'at' || c === 'atgun') o.at += v;
      else if (c === 'armour' || (c === 'recon' && isHull(q.t))) o.arm += v; else if (c === 'transport') o.arm += v * 0.4; else o.inf += v;
    });
    if (MEMO) MEMO.kit.set(f, o);
    return o;
  }
  function stateOf(g) { return AMMO[clamp(g.ammo, 0, 3)] * TIRED[clamp(g.tired, 0, 3)]; }
  function mass(st, ids) {
    var o = { inf: 0, mg: 0, mor: 0, at: 0, arm: 0, all: 0 };
    ids.slice(0, ACTIVE).forEach(function (id, i) { var g = st.groups[id], k = kit(g.force), m = SHARE[i] * stateOf(g); for (var x in o) o[x] += k[x] * m; });
    return o;
  }
  /** The off-map fire a side has for a battle here: { key: missions } and the names of those who fire it. */
  function support(st, n, s, attacking, ids) {
    ids = (ids && ids.length ? ids : at(st, n, s)).slice(0, ACTIVE);
    var mk = n + s + !!attacking + ids.join();
    if (MEMO && MEMO.sup[mk]) return MEMO.sup[mk];
    var r = support0(st, n, s, attacking, ids);
    if (MEMO) MEMO.sup[mk] = r;
    return r;
  }
  function support0(st, n, s, attacking, ids) {
    var X = of(st), D = X.D, give = {}, by = {}, who = [], sup = null, w = weather(st);
    (D.support || []).forEach(function (r) {
      if (r.side !== s) return;
      var c = r.if || {}, ok = true;
      if (c.front && [].concat(c.front).indexOf(X.N[n].front) < 0) ok = false;
      if (c.node && [].concat(c.node).indexOf(n) < 0) ok = false;
      if (c.air && [].concat(c.air).indexOf(w.air) < 0) ok = false;
      if (c.from != null && st.day < c.from) ok = false;
      if (c.to != null && st.day > c.to) ok = false;
      if (c.attack != null && c.attack !== !!attacking) ok = false;
      if (c.nation && !ids.some(function (id) { return (X.G[id].nation || D.sides[s].nation) === c.nation; })) ok = false;
      if (c.group && !ids.some(function (id) { return [].concat(c.group).indexOf(id) >= 0; })) ok = false;
      if (c.not && ids.every(function (id) { return [].concat(c.not).indexOf(id) >= 0; })) ok = false;      // a bridge guard by itself has no battery behind it
      if (c.arrived && ![].concat(c.arrived).every(function (id) { return here(st, id); })) ok = false;
      if (ok && c.ammo && !ids.some(function (id) { return st.groups[id].ammo >= c.ammo; })) ok = false;
      if (ok && c.road != null) {                   // the corps' guns: here or within `road` battlefields of where its lorries are; an attack brings them next door
        sup = sup || supplied(st, s);
        var reach = c.road + (attacking && !c.road ? 1 : 0);
        ok = sup[n] != null || (reach > 0 && within(st, n, reach, function (m) { return sup[m] != null && (!X.N[m].source || attacking) && open(st, m, s); }));
      }
      if (!ok) return;
      for (var k in r.give) { give[k] = (give[k] || 0) + r.give[k]; if ((by[k] = by[k] || []).indexOf(r.name) < 0) by[k].push(r.name); }
      who.push(r.name);
    });
    return { give: give, by: by, who: who, power: firepower(give) };
  }
  function within(st, n, k, test) {
    var X = of(st), seen = {}, q = [[n, 0]]; seen[n] = 1;
    while (q.length) { var c = q.shift(); if (c[1] > 0 && test(c[0])) return true; if (c[1] >= k) continue; X.adj[c[0]].forEach(function (e) { if (!seen[e.to]) { seen[e.to] = 1; q.push([e.to, c[1] + 1]); } }); }
    return false;
  }
  /** THE ARMIES' OWN GUNS, by the names they were asked for by. The fields are those of the game's FIRE_SUPPORT, and assets/oplive122.js puts them
   *  beside it for as long as one of these battles lasts. filler: kg of explosive in one round; radius and spread in world units of 4 m. */
  var GUNS = {
    uk_25pdr: { name: '25-pounder Field Regiment', ic: '✱', rp: 17, kind: 'shell', delay: 36, rounds: 16, interval: 1.2, radius: 8, dmg: 128, spread: 11, cd: 100, filler: 0.8, note: 'Twenty-four guns on one target within minutes of the call. A lighter shell than the American 105, and more of them.' },
    uk_medium: { name: '5.5-inch Medium Regiment', ic: '✷', rp: 29, kind: 'shell', delay: 60, rounds: 10, interval: 2.4, radius: 12.5, dmg: 240, spread: 15, cd: 165, shellShock: true, filler: 5, note: 'The heaviest guns the corps lends out. Slow to answer; what they hit stays hit.' },
    uk_42in: { name: '4.2-inch Mortar Platoon', ic: '☄', rp: 12, kind: 'mortar', delay: 22, rounds: 10, interval: 1.7, radius: 9, dmg: 125, spread: 10, cd: 75, filler: 2.2, note: 'The heavy mortars of the division’s machine-gun battalion. Steep fire, close in front of our own men.' },
    uk_typhoon: { name: 'Rocket fighter-bombers', ic: '✈', rp: 28, kind: 'air', delay: 70, rounds: 16, interval: 0.16, radius: 10, dmg: 250, spread: 13, cd: 200, air: true, strafe: true, shellShock: true, filler: 6, note: 'Two aircraft, sixteen rockets and their cannon. Rockets scatter: frightening to a column, seldom exact.' },
    pack75: { name: '75 mm Pack Howitzers', ic: '✱', rp: 12, kind: 'shell', delay: 32, rounds: 12, interval: 1.4, radius: 7, dmg: 95, spread: 11, cd: 95, filler: 0.68, note: 'The airborne’s own artillery, landed in pieces and put together on the field. A small shell, and few of them.' },
    us_81mm: { name: '81 mm Mortar Platoon', ic: '⌖', rp: 7, kind: 'mortar', delay: 18, rounds: 8, interval: 1.6, radius: 6.5, dmg: 78, spread: 7, cd: 55, filler: 0.45, note: 'The battalion’s own mortars. Quick, and safe to call close to our own line.' },
    ger_8cm: { name: '8 cm Mortar Battery', ic: '⌖', rp: 7, kind: 'mortar', delay: 18, rounds: 8, interval: 1.5, radius: 6.5, dmg: 80, spread: 7, cd: 55, filler: 0.48, note: 'Granatwerfer 34, laid beforehand on every crossroads and hedge that can be seen.' },
    ger_12cm: { name: '12 cm Mortar Battery', ic: '☄', rp: 13, kind: 'mortar', delay: 26, rounds: 10, interval: 2, radius: 10, dmg: 145, spread: 10, cd: 85, filler: 2.7, note: 'Granatwerfer 42. A heavy bomb that comes down almost upright, into trenches and through roofs.' },
    ger_105: { name: '10.5 cm Howitzer Battery', ic: '✱', rp: 17, kind: 'shell', delay: 44, rounds: 10, interval: 1.8, radius: 9, dmg: 148, spread: 12, cd: 115, filler: 1.38, note: 'Four light field howitzers. Good guns, and never enough shells.' },
    ger_nebel: { name: '15 cm Nebelwerfer Battery', ic: '≣', rp: 25, kind: 'rocket', delay: 36, rounds: 24, interval: 0.3, radius: 8.5, dmg: 135, spread: 20, cd: 160, shellShock: true, filler: 2.4, note: 'Four launchers of six tubes, emptied in ten seconds. It cannot be aimed at a house, only at a street.' },
  };
  var FIRE_RP = { fs_mortar81: 7, fs_mortar8cm: 7, fs_mortar120: 13, fs_arty105: 18, fs_arty155: 30, fs_naval: 42, fs_rocket: 24, fs_airstrike: 28, fs_napalm: 32 };
  function firepower(give) { var p = 0; for (var k in give) p += ((GUNS[k] && GUNS[k].rp) || FIRE_RP[k] || 10) * give[k] * 0.55; return p; }

  /** Is side `s` shut in here: no supply gets to it and there is nowhere to fall back to? Then he is fought from both ends (Nijmegen on the 20th,
   *  with the far bank gone; the bridge at Arnhem), and his guns, his wounded and his cartridges all face the wrong way. */
  var SEALED = 1.15;
  function sealed(st, n, s) {
    if (MEMO && MEMO.shut && MEMO.shut[n + s] != null) return MEMO.shut[n + s];
    var y = !!st.nodes[n] && supplied(st, s)[n] == null && !way0(st, n, s);
    if (MEMO) (MEMO.shut || (MEMO.shut = {}))[n + s] = y;
    return y;
  }
  /** THE ODDS: the attacker's weight over the defender's, on this ground, today. `a` attacks with `A` against `Dn`. */
  function ratio(st, n, a, A, Dn, o) {
    o = o || {};
    var X = of(st), N = X.N[n], d = foe(a), x = mass(st, A), y = mass(st, Dn), cover = N.cover || 0, tank = N.tank == null ? 1 : N.tank;
    if (o.boats) { x.arm = 0; }
    var sa = support(st, n, a, true, A).power, sd = support(st, n, d, false, Dn).power;
    var armA = x.arm * tank * (1 - 0.55 * Math.min(1, y.at / Math.max(1, x.arm))), armD = y.arm * Math.min(1, tank + 0.25) * (1 - 0.4 * Math.min(1, x.at / Math.max(1, y.arm)));
    var P = x.inf + x.mg * 0.75 + x.mor * 1.1 + x.at * 0.35 + armA + sa;
    var Q = (y.inf + y.mg * 1.35 + y.mor + y.at * (x.arm > 12 ? 0.85 : 0.4) + armD) * (1 + cover * 0.48) + sd;
    var dig = o.meet || o.hasty ? 0 : st.nodes[n] ? st.nodes[n].dig : 0;
    Q *= 1 + 0.07 * dig;
    if (o.boats) P *= 0.72;
    if (sealed(st, n, d)) P *= SEALED;
    if (Q <= 0) return 9;
    return clamp(P / Q, 0.05, 9);
  }

  // ---------------------------------------------------------------------------
  // THE COURSE OF A BATTLE BY THE RULES: ten rounds at the seven objectives
  // ---------------------------------------------------------------------------
  /** `o.pa`, `o.pd`: how each side was told to fight it, 1 at any price, 0 as it goes, -1 sparing the men. Pressing it costs both of them more. */
  function track(r0, g0, roll, o) {
    o = o || {};
    var pa = o.pa | 0, pd = o.pd | 0, heat = 1 + 0.3 * pa + 0.22 * pd, push = 1 + 0.14 * pa - 0.14 * pd,
      g = g0, la = 0, ld = 0, n = 0, end = 'time', ba = (o.ba || 0.42) + 0.12 * pa, bd = (o.bd || 0.48) + 0.12 * pd;
    while (n < 10) {
      n++;
      var r = r0 * (1 - la * 0.9) / Math.max(0.12, 1 - ld * 0.9), p = r * r / (r * r + 1.25), x = roll();
      p *= push;
      la += 0.027 * heat * Math.pow(1 / r, 0.65) * (0.6 + 0.8 * roll());
      ld += 0.027 * heat * Math.pow(r, 0.65) * (0.6 + 0.8 * roll());
      if (x < p) g++; else if (x > 1 - 0.17 / Math.max(0.45, r) && g > 0) g--;
      if (g >= OBJ) { end = 'cleared'; break; }
      if (ld >= bd) { end = 'broken'; g = Math.max(g, TAKE + 1); break; }
      if (la >= ba) { end = 'spent'; break; }
    }
    return { g: clamp(g, 0, OBJ), la: Math.min(la, 0.85), ld: Math.min(ld, 0.85), n: n, end: end };
  }
  var CH = {};
  /** The chances at these odds: { take, foot, la, ld }, from two hundred and forty battles played on paper. */
  function chances(r, g0) {
    var q9 = clamp(r, 0.1, 5); q9 = q9 < 2 ? Math.round(q9 * 12) / 12 : Math.round(q9 * 3) / 3;
    var k = q9.toFixed(3) + '/' + (g0 | 0);
    if (CH[k]) return CH[k];
    var s = { rng: 7919 }, roll = function () { return rnd(s); }, c = { take: 0, foot: 0, la: 0, ld: 0 }, n = 240;
    for (var i = 0; i < n; i++) { var t = track(q9, g0 | 0, roll); if (t.g >= TAKE) c.take++; if (t.g >= FOOT) c.foot++; c.la += t.la; c.ld += t.ld; }
    for (var q in c) c[q] /= n;
    return (CH[k] = c);
  }

  // ---------------------------------------------------------------------------
  // ORDERS
  // ---------------------------------------------------------------------------
  /** How many battlegroups of this side are already ordered over a link today. */
  function traffic(st, s, except) {
    var X = of(st), use = {};
    X.order.forEach(function (id) { var g = st.groups[id]; if (id === except || !here(st, id) || X.G[id].side !== s || !g.order || !g.order.path) return; g.order.path.forEach(function (i) { use[i] = (use[i] || 0) + 1; }); });
    return use;
  }
  function heading(st, n, s, except) {      // who will stand there tonight if every order is carried out
    var X = of(st);
    return X.order.filter(function (id) { var g = st.groups[id]; if (id === except || !here(st, id) || X.G[id].side !== s) return false; var to = g.order && (g.order.k === 'move' || g.order.k === 'attack') ? g.order.to : g.at; return to === n; });
  }
  /** Everything this battlegroup can be told to do today: [{k, to, path, km, days, boats, empty, why}]. */
  function options(st, id) {
    var X = of(st), G = X.G[id], g = st.groups[id], n = g && g.at, s = G.side, out = [];
    if (!here(st, id)) return out;
    var con = contested(st, n), use = traffic(st, s, id);
    if (con) out.push({ k: 'attack', to: n, path: [] });
    out.push({ k: 'hold', to: n, path: [] });
    if (!con) out.push({ k: 'rest', to: n, path: [] });
    if (G.static) return out;
    var full = function (l) { return (use[l.i] || 0) >= (l.cap || CAP[l.kind]); };
    X.adj[n].forEach(function (e) {
      var m = e.to, c = crosses(st, e.l, G), own = X.N[m].source === s || (holder(st, m) === s && !contested(st, m)), enemy = at(st, m, foe(s)).length > 0;
      if (!c || e.l.back || full(e.l) || (X.N[m].source && X.N[m].source !== s)) return;
      if (con) { if (own) out.push({ k: 'move', to: m, path: [e.l.i], boats: c === 'boats', out: true }); return; }    // pinned: he may only fall back
      if (!own) out.push({ k: 'attack', to: m, path: [e.l.i], boats: c === 'boats', empty: !enemy });
    });
    if (!con) {
      // up the road as far as a day goes, over ground that is ours
      var who = G.motor ? 'motor' : 'foot', best = {}, q = [{ n: n, c: 0, path: [], km: 0 }]; best[n] = 0;
      while (q.length) {
        q.sort(function (a, b) { return a.c - b.c; });
        var u = q.shift();
        X.adj[u.n].forEach(function (e) {
          var m = e.to, cr = crosses(st, e.l, G), cost = u.c + MARCH[e.l.kind][who];
          if (!cr || e.l.back || full(e.l) || cost > ALLOW[who] || (best[m] != null && best[m] <= cost)) return;
          if (X.N[m].source ? X.N[m].source !== s : holder(st, m) !== s && !at(st, m, s).length) return;
          best[m] = cost;
          var v = { n: m, c: cost, path: u.path.concat(e.l.i), km: u.km + (e.l.km || 0), boats: cr === 'boats' };
          if (heading(st, m, s, id).length < STACK || X.N[m].source) out.push({ k: 'move', to: m, path: v.path, km: v.km, boats: v.boats, joins: contested(st, m) });
          if (X.N[m].source || open(st, m, s)) q.push(v);
          // on wheels: up the road and into the afternoon's battle at the end of it
          if (G.motor && (X.N[m].source || open(st, m, s))) X.adj[m].forEach(function (d) {
            var t = d.to, cr2 = crosses(st, d.l, G);
            if (t === n || cr2 !== true || d.l.back || full(d.l) || X.N[t].source || (holder(st, t) === s && !contested(st, t)) || cost + MARCH[d.l.kind].motor > ALLOW.motor) return;
            out.push({ k: 'attack', to: t, path: v.path.concat(d.l.i), km: v.km + (d.l.km || 0), march: true, empty: !at(st, t, foe(s)).length });
          });
        });
      }
      out = out.filter(function (o, i) { return !out.some(function (p, j) { return j < i && p.k === o.k && p.to === o.to; }); });
    }
    return out;
  }
  function order(st, id, k, to) {
    var g = st.groups[id], o = null;
    if (!g || st.phase !== 'orders') return false;
    if (k == null) { g.order = null; return true; }
    options(st, id).forEach(function (p) { if (!o && p.k === k && (p.to === to || to == null)) o = p; });
    if (!o) return false;
    g.order = { k: o.k, to: o.to, path: o.path, boats: !!o.boats, march: !!o.march };
    return true;
  }

  /** What a battlefield is worth to a side today: one figure, or one a day (the last holds on). */
  function valueOf(N, s, day) { var w = N.source ? 0 : N.worth[s]; return Array.isArray(w) ? w[Math.min(day, w.length - 1)] : w; }

  /** TANKS DO NOT GO IN ALONE: whoever attacks has men on foot with him. The staff's rule (five King Tigers went into Driel by themselves); a player may send whom he likes. */
  function onFoot(st, ids) { return ids.some(function (id) { return kit(st.groups[id].force).inf > 0; }); }

  /** THE STAFF'S PLAN for a side: every battlegroup its order. What was really ordered that day comes first where it can
   *  still be done; the rest is worth of ground times the chance of it, against the chance of losing what is left behind.
   *  `keep`: leave the orders already given. */
  function staff(st, s, o) {
    MEMO = { kit: new Map(), sup: {}, hp: new Map() };
    try { return staff0(st, s, o || {}); } finally { MEMO = null; }
  }
  function staff0(st, s, o) {
    var X = of(st), D = X.D, todo = X.order.filter(function (id) { return here(st, id) && X.G[id].side === s && !X.G[id].static; });
    if (!o.keep) X.order.forEach(function (id) { if (X.G[id].side === s && here(st, id)) st.groups[id].order = null; });
    else todo = todo.filter(function (id) { return !st.groups[id].order; });
    var plan = {}, worth = function (n) { return valueOf(X.N[n], s, st.day); }, axis = (D.axis || {})[s] || [];
    var ways = function (id) { var F = X.G[id].front, L = options(st, id); return F ? L.filter(function (op) { return op.out || op.to === st.groups[id].at || X.N[op.to].front === F; }) : L; };
    // (an entry may name whom it was ordered with: nobody goes in alone because his partner is stuck on the road)
    ((D.plan || {})[s] || []).forEach(function (p) {
      if (p[0] !== st.day) return;
      if (p[5] && !(here(st, p[5]) && options(st, p[5]).some(function (o2) { return o2.k === p[2] && o2.to === p[3]; }))) return;
      plan[p[1]] = p;
    });
    var bold = o.bold == null ? 1 : o.bold, sup = supplied(st, s);
    // how far up the axis the side has got: motorised groups close up on it
    var head = -1; axis.forEach(function (n, i) { if (at(st, n, s).length && (sup[n] != null || i === head + 1)) head = Math.max(head, i); });
    var lose = function (n, ids) {                  // the chance of losing this ground tomorrow with these on it
      var T = threatAt(st, n, s);
      if (!T.length || X.N[n].source) return 0;
      if (!ids.length) return 0.95;
      return chances(ratio(st, n, foe(s), T.slice(0, 3), ids), ground(st, n, foe(s))).take * 0.9 + 0.05;
    };
    var assigned = {};
    var stay = function (n, id) { return X.order.filter(function (q) { if (q === id || !here(st, q) || X.G[q].side !== s) return false; var a = st.groups[q].order; if (todo.indexOf(q) >= 0 && !assigned[q]) return st.groups[q].at === n; return (a && (a.k === 'move' || a.k === 'attack') ? a.to : st.groups[q].at) === n; }); };
    var against = function (n) { return X.order.filter(function (q) { var a = st.groups[q].order; return here(st, q) && X.G[q].side === s && a && a.k === 'attack' && a.to === n; }); };
    var give = function (id, op) { assigned[id] = true; st.groups[id].order = { k: op.k, to: op.to, path: op.path, boats: !!op.boats, march: !!op.march, staff: true }; };
    // AN ATTACK IS PLANNED AS A WHOLE: everybody who can be there today, as many as pay for themselves
    for (var round = 0; round < 6; round++) {
      var best = null, aim = {};
      todo.forEach(function (id) {
        if (assigned[id]) return;
        var p = plan[id], heavy = p && (p[4] == null ? 9 : p[4]) >= 3;
        ways(id).forEach(function (op) { if (op.k === 'attack' && !op.empty && !(heavy && !(p[2] === 'attack' && p[3] === op.to))) (aim[op.to] || (aim[op.to] = [])).push({ id: id, op: op }); });
      });
      Object.keys(aim).forEach(function (m) {
        var E = sorted(st, at(st, m, foe(s)), m, false), was = against(m), g0 = ground(st, m, s), ord = sorted(st, aim[m].map(function (q) { return q.id; }), m, true), c0 = was.length ? chances(ratio(st, m, s, sorted(st, was, m, true), E, {}), g0) : { take: 0, foot: g0 >= FOOT ? 1 : 0, la: 0 }, cost = 0.5;
        for (var k = 0; k < ord.length && was.length + k < ACTIVE; k++) {
          var id = ord[k], g = st.groups[id], G = X.G[id], n = g.at, rest = stay(n, id).filter(function (q) { return ord.slice(0, k).indexOf(q) < 0; });
          cost += 0.3 + 0.3 * g.tired + (g.ammo < 1 ? 1 : 0) + (health1(g.force) < 0.45 ? 1.5 : 0) + (n === m ? 0 : worth(n) * (lose(n, rest) - lose(n, rest.concat(id))) * (G.motor ? 0.45 : 0.75));
          if (!onFoot(st, was.concat(ord.slice(0, k + 1)))) continue;
          var ids = sorted(st, was.concat(ord.slice(0, k + 1)), m, true), boats = aim[m].some(function (q) { return ord.indexOf(q.id) <= k && q.op.boats; }), c = chances(ratio(st, m, s, ids, E, { boats: boats }), g0), planned = ord.slice(0, k + 1).some(function (q) { var p = plan[q]; return p && p[2] === 'attack' && p[3] === m; });
          var v = bold * worth(m) * (c.take - c0.take + 0.28 * (c.foot - c0.foot)) - cost - 1.6 * c.la * (k + 1) * 0.6 + (planned ? 4 : 0);
          if (!best || v > best.v) best = { v: v, m: m, ids: ord.slice(0, k + 1) };
        }
      });
      if (!best || best.v < 0.4) break;
      best.ids.forEach(function (id) { var q = null; aim[best.m].forEach(function (z) { if (z.id === id) q = z; }); if (q) give(id, q.op); });
    }
    var guard = 0;
    while (todo.some(function (id) { return !assigned[id]; }) && guard++ < 80) {
      var top = null;
      todo.forEach(function (id) {
        if (assigned[id]) return;
        var g = st.groups[id], G = X.G[id], n = g.at, p = plan[id], rest = stay(n, id), leave = worth(n) * (lose(n, rest) - lose(n, rest.concat(id))) * (contested(st, n) ? 1.6 : 0.8), hp = health1(g.force);
        ways(id).forEach(function (op) {
          var v = 0, m = op.to, c1 = null;
          if (op.k === 'hold') v = leave + (contested(st, n) ? 0.4 : 0.1);
          else if (op.k === 'rest') v = leave * 0.96 + g.tired * 0.45 + (hp < 0.6 ? 0.4 : 0);
          else if (op.k === 'attack') {
            var with0 = against(m), E = at(st, m, foe(s)), g0 = ground(st, m, s);
            if (!E.length) v = worth(m) * 0.75 - leave;
            else if (!onFoot(st, with0.concat(id))) return;
            else {
              c1 = chances(ratio(st, m, s, sorted(st, with0.concat(id), m, true), sorted(st, E, m, false), { boats: op.boats }), g0); var c0 = with0.length ? chances(ratio(st, m, s, sorted(st, with0, m, true), sorted(st, E, m, false), {}), g0) : { take: 0, foot: g0 >= FOOT ? 1 : 0, la: 0 };
              v = bold * worth(m) * ((c1.take - c0.take) + 0.28 * (c1.foot - c0.foot)) - 0.9 - 1.6 * (c1.la - c0.la) - 0.5 * g.tired - (g.ammo < 1 ? 1.2 : 0) - (hp < 0.45 ? 2 : 0) - (m === n ? 0 : leave * (G.motor ? 0.5 : 0.8));
            }
          } else if (op.k === 'move') {
            var there = stay(m, id);
            v = worth(m) * (lose(m, there) - lose(m, there.concat(id))) * (contested(st, m) ? 1.5 : 0.9) - leave - 0.15 - (op.boats ? 3 : 0);
            if (op.out) v = (chances(ratio(st, n, foe(s), sorted(st, at(st, n, foe(s)), n, true), [id]), ground(st, n, foe(s))).take > 0.75 && rest.length === 0 && worth(n) < 4 ? 1.5 : -1.5) - (op.boats ? 1.5 : 0);
            if (G.motor && axis.length && !op.out && !G.front) { var i0 = axis.indexOf(n), i1 = axis.indexOf(m); if (i1 > i0 && i1 <= Math.max(head, 0) + 0.5) v += 0.55 * (i1 - i0) - (there.length >= 2 ? 0.8 : 0); else if (i1 >= 0 && i1 < i0) v -= 0.6; }
            if (X.N[n].source && !X.N[m].source && !G.motor && !threatAt(st, m, s).length) v += 0.35;
          }
          var w = p ? p[4] == null ? 9 : p[4] : 0;
          if (p && p[2] === op.k && (!p[3] || p[3] === m) && !(op.k === 'attack' && c1 && c1.foot < 0.3 && hp < 0.5)) v += w;
          else if (p && p[2] === 'hold' && op.k === 'rest' && (!p[3] || p[3] === m)) v += w - 0.5;
          if (!top || v > top.v) top = { v: v, id: id, o: op };
        });
      });
      if (!top) break;
      give(top.id, top.o);
    }
    return todo.length;
  }

  /** Who leads and who supports: the one best suited to this ground and least worn goes first. */
  function sorted(st, ids, n, attacking) {
    var X = of(st), N = X.N[n];
    var fit = function (id) { var g = st.groups[id], k = kit(g.force), t = N.tank == null ? 1 : N.tank; return (k.inf + k.mg * 0.9 + k.mor * 0.6 + k.at * 0.4 + k.arm * t * (attacking ? 0.75 : 0.6)) * stateOf(g); };
    return ids.slice().sort(function (a, b) { return fit(b) - fit(a) || (a < b ? -1 : 1); });
  }

  // ---------------------------------------------------------------------------
  // THE DAY
  // ---------------------------------------------------------------------------
  function tell(st, kind, side, node, text, o) { st.news.push(Object.assign({ day: st.day, kind: kind, side: side, node: node || null, text: text }, o || {})); }
  function first(st, n, s) { var k = n + ':' + s; if (st.firsts[k] == null) st.firsts[k] = st.day; }
  function take(st, n, s, dig) { var q = st.nodes[n]; if (!q) return; q.side = s; q.g = s === 1 ? [OBJ, 0] : [0, OBJ]; q.dig = dig | 0; q.since = st.day; first(st, n, s); }

  /** The orders are out: both sides' marches are made and the day's battles are known. Returns the battles. */
  function issue(st, o) {
    if (st.phase !== 'orders') return st.battles;
    var X = of(st), D = X.D, p = st.player, e = foe(p);
    st.news = []; st.battles = [];
    staff(st, e, { bold: ({ recruit: 0.8, regular: 1, veteran: 1.12, elite: 1.25 })[st.diff] || 1 });
    if (!(o && o.asOrdered)) staff(st, p, { keep: true });
    // the marches
    X.order.forEach(function (id) {
      var g = st.groups[id], a = g.order;
      if (!here(st, id) || !a || a.k !== 'move' || a.to === g.at) return;
      var from = g.at, G = X.G[id];
      if (a.boats) ferry(st, id, contested(st, from));
      g.at = a.to; g.came = from; g.dug = 0;
      if (st.nodes[a.to] && !at(st, a.to, foe(G.side)).length && st.nodes[a.to].side !== G.side) take(st, a.to, G.side, 0);
      if (st.nodes[from] && !at(st, from, G.side).length && at(st, from, foe(G.side)).length) take(st, from, foe(G.side), 1);
      if (G.side === p || known(st, id)) tell(st, 'march', G.side, a.to, cap(un(G)) + (a.boats ? ' crossed the water to ' : ' marched to ') + low(X.N[a.to].name) + '.', { group: id });
    });
    // …and the columns that will attack off the march close up to the last ground of ours
    X.order.forEach(function (id) {
      var g = st.groups[id], a = g.order;
      if (!here(st, id) || !a || a.k !== 'attack' || !a.march || a.path.length < 2) return;
      var n = g.at, i; for (i = 0; i < a.path.length - 1; i++) { var l = D.links[a.path[i]]; n = l.a === n ? l.b : l.a; }
      g.came = g.at; g.at = n; g.dug = 0;
    });
    // the attacks, the readier side first
    var aims = [];
    for (var n in st.nodes) [1, 2].forEach(function (s) {
      var ids = X.order.filter(function (id) { var g = st.groups[id]; return here(st, id) && X.G[id].side === s && g.order && g.order.k === 'attack' && g.order.to === n; });
      if (ids.length) aims.push({ n: n, s: s, ids: ids, init: mass(st, ids).all * (0.75 + 0.5 * rnd(st)) * (contested(st, n) ? 1.3 : 1) });
    });
    aims.sort(function (a, b) { return b.init - a.init || (a.n < b.n ? -1 : 1); });
    var busy = {};
    aims.forEach(function (a) {
      var ids = a.ids.filter(function (id) { return !busy[id] && here(st, id); }), y = foe(a.s), S = a.n;
      if (!ids.length) return;
      var b = null; st.battles.forEach(function (q) { if (q.node === S) b = q; });
      if (b) {                                      // both came for the same ground
        if (b.att && b.att !== a.s) { b.att = 0; b.meet = true; b.first = b.first || foe(a.s); }
        ids.forEach(function (id) { if (b.sides[a.s].indexOf(id) < 0) b.sides[a.s].push(id); busy[id] = true; if (st.groups[id].at !== S) b.from[id] = st.groups[id].at; if (st.groups[id].order.boats) b.boats = true; });
        b.sides[a.s] = sorted(st, b.sides[a.s], S, true);
        return;
      }
      var def = at(st, S, y);
      if (!def.length) {                            // nobody there: he walks in
        ids.forEach(function (id) { var g = st.groups[id], from = g.at; if (g.order.boats) ferry(st, id, false); g.at = S; g.came = from; busy[id] = true; });
        if (st.nodes[S].side !== a.s) { take(st, S, a.s, 0); tell(st, 'take', a.s, S, cap(un(X.G[ids[0]])) + ' walked into ' + low(X.N[S].name) + ' without a fight.', { group: ids[0] }); }
        return;
      }
      var hasty = st.nodes[S].dig === 0, meet = false;
      def.forEach(function (id) { var g = st.groups[id]; if (g.order && g.order.k === 'attack' && !busy[id]) { hasty = true; if (ids.some(function (q) { return st.groups[q].at === g.order.to; })) meet = true; } busy[id] = true; });
      b = { id: 'd' + st.day + '-' + S, day: st.day, node: S, att: a.s, first: a.s, meet: meet, hasty: hasty, boats: false, from: {}, g0: st.nodes[S].g.slice(), was: contested(st, S), sides: { 1: [], 2: [] }, done: null };
      ids.forEach(function (id) { busy[id] = true; var g = st.groups[id]; if (g.at !== S) { b.from[id] = g.at; if (g.order.boats) b.boats = true; } });
      b.sides[a.s] = sorted(st, ids.concat(at(st, S, a.s).filter(function (id) { return ids.indexOf(id) < 0; })), S, true);
      b.sides[y] = sorted(st, def, S, false);
      st.battles.push(b);
    });
    st.battles.forEach(function (b) { dress(st, b); });
    st.battles.sort(function (p1, p2) { return p1.hour - p2.hour; });      // by the clock: what is won at three o'clock is felt at half past
    st.phase = 'battles';
    return st.battles;
  }

  /** What kind of battle it is, when, in what weather, on which map, with whose guns. */
  function dress(st, b) {
    var X = of(st), N = X.N[b.node], a = b.att || b.first, d = foe(a), w = weather(st), i = st.battles.indexOf(b), sup = supplied(st, d), way = way0(st, b.node, d);
    b.lead = { 1: b.sides[1][0], 2: b.sides[2][0] };
    b.cut = sup[b.node] == null && !way;             // the defender has nowhere to go
    var fight = N.fight || {};
    b.type = b.att === 0 || b.meet ? 'meeting' : b.boats ? 'crossing' : b.cut && N.last !== false ? 'laststand' : b.was && b.g0[a - 1] < b.g0[d - 1] && st.log.some(function (l) { return l.node === b.node && l.day === st.day - 1 && l.won === d; }) ? 'counter' : b.hasty && !b.was ? 'hasty' : fight[a] || (N.town >= 0.6 ? 'urban' : 'assault');
    var h = (N.hours && N.hours[st.day]) || (st.day === 0 ? 15 : [9, 11.5, 14, 16, 7.5][i % 5]);
    b.hour = Math.round(h * 60); b.wx = w.wx || 'clear'; b.air = w.air;
    b.fire = { 1: support(st, b.node, 1, a === 1, b.sides[1]), 2: support(st, b.node, 2, a === 2, b.sides[2]) }; b.support = { 1: b.fire[1].give, 2: b.fire[2].give };
    b.odds = weigh(st, b);
    b.map = null; b.part = partOf(st, b);
    var no = mapFor(st, b);
    if (no) b.map = no;
    return b;
  }
  /** A BATTLEFIELD TOO LONG FOR ONE FIGHT (the heights of Groesbeek are ten kilometres of it): who LEADS the attack decides whether it is fought in the place itself or at an end of it; the end keeps the
   *  fight as long as it goes on. `parts` of the battlefield, [{ by: [battlegroups], name, id }]. The map of the place itself is not of its ends: a part has a map when one serves '<campaign>:<id of the
   *  part>', and then it is fought there and whoever he brings with him comes there too; without one it is decided by the rules, at every end whose battlegroup is in it. */
  function partsOf(st, b) {
    var P = of(st).N[b.node].parts, a = b.att, his, all;
    if (!P || !a) return [];
    his = P.filter(function (p) { return p.by.indexOf(b.lead[a]) >= 0 || (b.was && p.by.indexOf(b.lead[foe(a)]) >= 0); });
    if (!his.length || groundFor(st, b, his[0])) return his.slice(0, 1);
    all = P.filter(function (p) { return p.by.some(function (id) { return b.sides[a].indexOf(id) >= 0 || (b.was && b.sides[foe(a)].indexOf(id) >= 0); }); });
    return all;
  }
  /** The map that serves an end of it, or null. */
  function groundFor(st, b, p) { var f = W.Op122.maps; return f && p.id ? f((p.maps || []).slice(), of(st).D.id + ':' + p.id, b) || null : null; }
  function partOf(st, b) {
    var n = partsOf(st, b).map(function (p) { return p.name; });
    return n.length > 2 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n.join(' and ');
  }
  /** What a battle's ground is called: { name, title }. */
  function placeOf(st, b) { var N = of(st).N[b.node]; return b.part ? { name: b.part, title: b.part } : { name: N.name, title: N.title || N.name }; }
  /** THE DAY MOVES ON BETWEEN TWO BATTLES. Another battle of this day may have closed the road behind the defender of this one (the crossing of
   *  the Waal, and the town an hour later) or opened it: he is cut off now, or not any more, and the odds with him. Returns true when so. */
  function anew(st, b) {
    if (!b || b.done || !b.att) return false;
    var d = foe(b.att), cut = supplied(st, d)[b.node] == null && !way0(st, b.node, d);
    if (cut === b.cut) return false;
    b.cut = cut; b.turned = cut ? 'shut' : 'open'; b.odds = weigh(st, b);
    return true;
  }
  function weigh(st, b) {
    var a = b.att || b.first, d = foe(a);
    // men with their backs to the wall fight for every room
    return +(ratio(st, b.node, a, b.sides[a], b.sides[d], { boats: b.boats, meet: b.type === 'meeting', hasty: b.hasty }) / (b.cut && of(st).N[b.node].last !== false ? 1.15 : 1)).toFixed(3);
  }
  /** The to-scale map this battle is fought on, or null: then the rules decide it. The page tells us what is loaded
   *  (`Op122.maps`: (names, node, battle) -> name); in node there are none. */
  function mapFor(st, b) {
    var N = of(st).N[b.node], f = W.Op122.maps, p;
    if (!f) return null;
    if (b.part) { p = partsOf(st, b); return p.length === 1 ? groundFor(st, b, p[0]) : null; }
    return f((N.maps || []).slice(), of(st).D.id + ':' + b.node, b) || null;
  }

  /** Where side `s` could fall back to from here, or null. */
  function way0(st, n, s, G) {
    var X = of(st), sup = supplied(st, s), best = null, pref = (X.N[n].back || {})[s] || [];
    X.adj[n].forEach(function (e) {
      var m = e.to, c = crosses(st, e.l, G || {});
      if (!c) return;
      if (X.N[m].source ? X.N[m].source !== s : holder(st, m) !== s || at(st, m, foe(s)).length) return;
      var k = (pref.indexOf(m) >= 0 ? -100 + pref.indexOf(m) : 0) + (sup[m] == null ? 20 : sup[m]) + (c === 'boats' ? 40 : 0) + (at(st, m, s).length >= STACK && !X.N[m].source ? 8 : 0);
      if (!best || k < best.k) best = { to: m, l: e.l, boats: c === 'boats', k: k };
    });
    return best;
  }

  /** Over a river without a bridge: what cannot swim stays behind. */
  function ferry(st, id, underFire) {
    var f = st.groups[id].force, lost = 0;
    squadsOf(f).forEach(function (q) {
      if (isHull(q.t)) { lost += count(q.men); q.lost += count(q.men); q.men = ''; return; }
      var m = unpack(q.men), k = Math.round(m.length * (underFire ? 0.22 : 0.05) * (0.5 + rnd(st))); m.splice(Math.max(1, m.length - k), k); lost += count(q.men) - m.length; q.lost += count(q.men) - m.length; q.men = pack(m);
    });
    bury(st, id);
    return lost;
  }
  function health1(f) { if (!MEMO) return health(f); if (!MEMO.hp.has(f)) MEMO.hp.set(f, health(f)); return MEMO.hp.get(f); }
  /** A squad with nobody left goes on the roll, and its slot is free. */
  function bury(st, id) {
    var f = st.groups[id].force;
    f.platoons.forEach(function (p) { p.slots.forEach(function (u, i) { var q = u && f.squads[u]; if (q && !q.men && !st.groups[id].back.some(function (w) { return w.uid === u; })) { f.fallen.push({ name: q.name, lead: q.lead, t: q.t, kills: q.kills, battles: q.battles, day: st.day }); delete f.squads[u]; p.slots[i] = null; } }); });
  }

  // ---------------------------------------------------------------------------
  // THE BATTLE DECIDED HERE
  // ---------------------------------------------------------------------------
  function battle(st, id) { var b = null; st.battles.forEach(function (q) { if (q.id === id) b = q; }); return b; }
  /** The staff fights it: the same seven objectives, by the odds. `way`: what the player told them, 1 press it, -1 spare the men, or nothing. */
  function resolve(st, id, way) {
    var b = battle(st, id);
    if (!b || b.done) return b && b.done;
    anew(st, b);
    var a = b.att || b.first, d = foe(a), X = of(st), t, roll = function () { return rnd(st); };
    var q = function (s) { var g = st.groups[b.sides[s][0]]; return sum(squadsOf(g.force), function (x) { return x.vet * count(x.men); }) / Math.max(1, sum(squadsOf(g.force), function (x) { return count(x.men); })); };
    t = track(b.odds * (0.85 + 0.3 * rnd(st)), b.was || b.g0[a - 1] ? b.g0[a - 1] : 0, roll, { ba: 0.34 + 0.07 * q(a), bd: (b.cut ? 0.6 : 0.4) + 0.06 * q(d), pa: a === st.player ? way : 0, pd: d === st.player ? way : 0 });
    var g = a === 1 ? [t.g, OBJ - t.g] : [OBJ - t.g, t.g], r = { by: 'staff', g: g, won: t.g >= TAKE ? a : t.g > (b.g0[a - 1] | 0) && t.g >= FOOT ? 0 : d, lost: {}, kills: {}, how: t.end, mins: 12 + t.n * 5, share: {} };
    r.share[a] = t.la; r.share[d] = t.ld;
    // who fell, and who shot them
    [1, 2].forEach(function (s) {
      var k = r.share[s];
      b.sides[s].slice(0, ACTIVE).forEach(function (gid, i) {
        var f = st.groups[gid].force, L = r.lost[gid] = {};
        squadsOf(f).forEach(function (sq) {
          var c = (TPL()[sq.t] || {}).cat, w = ({ rifle: 1.2, command: 0.6, mg: 0.8, mortar: 0.35, at: 0.8, atgun: 0.75, arty: 0.25, recon: 0.8, armour: 0.85, transport: 0.3 })[c] || 1, n = count(sq.men), x = 0;
          for (var j = 0; j < n; j++) if (rnd(st) < k * w * [1, 0.6, 0.35][i]) x++;
          if (x) L[sq.uid] = x;
        });
      });
    });
    [1, 2].forEach(function (s) {
      var bag = sum(b.sides[foe(s)], function (gid) { var L = r.lost[gid] || {}, n = 0; for (var u in L) n += L[u]; return n; }), pool = [];
      b.sides[s].slice(0, ACTIVE).forEach(function (gid, i) { squadsOf(st.groups[gid].force).forEach(function (sq) { pool.push({ gid: gid, u: sq.uid, w: worthOf(sq) * SHARE[i] }); }); });
      var tot = sum(pool, function (x) { return x.w; });
      for (var j = 0; j < bag * 0.8 && tot > 0; j++) { var z = rnd(st) * tot; for (var y = 0; y < pool.length; y++) { z -= pool[y].w; if (z <= 0) { var K = r.kills[pool[y].gid] || (r.kills[pool[y].gid] = {}); K[pool[y].u] = (K[pool[y].u] || 0) + 1; break; } } }
    });
    return settle(st, b, r);
  }
  /** A battle that was fought live. `r`: { won: 0|1|2, g: [n1, n2] objectives held at the end, lost: {group: {squad: men}},
   *  kills: {...}, left: {group: {squad: [types]}} (who is still standing, which wins over `lost`), bridge: {id: 'up'|'blown'}, how, mins }. */
  function report(st, id, r) {
    var b = battle(st, id);
    if (!b || b.done) return b && b.done;
    r.by = 'live'; r.lost = r.lost || {}; r.kills = r.kills || {};
    return settle(st, b, r);
  }

  /** WHAT A BATTLE DID: the losses, the ground, the front. */
  function settle(st, b, r) {
    var X = of(st), a = b.att || b.first, d = foe(a), n = b.node, Q = st.nodes[n], ga = r.g[a - 1], out = { by: r.by, won: r.won, g: r.g.slice(), how: r.how || '', why: r.why || '', mins: r.mins || 0, node: n, att: a, losses: { 1: 0, 2: 0 }, hulls: { 1: 0, 2: 0 }, rows: [], medals: [], text: [], had: { 1: 0, 2: 0 } };
    // a live attack that the mission calls taken has taken it, whatever flag still flies in a corner
    var falls = r.won === a && (ga >= TAKE || r.by === 'live'), stays = !falls && ga >= FOOT;
    var field = falls ? a : stays ? 0 : d;
    out.falls = falls; out.stays = stays;
    [1, 2].forEach(function (s) {
      b.sides[s].slice(0, ACTIVE).forEach(function (gid, gi) {
        var g = st.groups[gid], f = g.force, L = r.lost[gid] || {}, K = r.kills[gid] || {}, S = r.left && r.left[gid], PL = {};
        f.platoons.forEach(function (l) { l.slots.forEach(function (u) { if (u) PL[u] = l.name; }); });
        squadsOf(f).forEach(function (q) {
          var men = unpack(q.men), n0 = men.length, now, x, hull = isHull(q.t);
          if (S) { now = S[q.uid] ? S[q.uid].slice() : men; }
          else { x = Math.min(n0, L[q.uid] | 0); now = men.slice(); while (x-- > 0) now.splice(now.length > 1 ? 1 + Math.floor(rnd(st) * (now.length - 1)) : 0, 1); }
          var gone = n0 - now.length;
          if (!hull && (!S || S[q.uid])) out.had[s] += n0;                       // the men who went in
          q.battles++; q.kills += K[q.uid] | 0;
          if (gone > 0) {
            out[hull ? 'hulls' : 'losses'][s] += gone; q.lost += gone;
            // who holds the field keeps his wounded and mends his tanks
            var share = field === s ? (hull ? 0.45 : 0.36) : field === 0 ? (hull ? 0.15 : 0.22) : hull ? 0 : 0.10, back = 0;
            for (x = 0; x < gone; x++) if (rnd(st) < share) back++;
            if (back) { var missing = men.slice(); now.forEach(function (m) { var i = missing.indexOf(m); if (i >= 0) missing.splice(i, 1); }); g.back.push({ day: st.day + (hull ? 1 : 2), uid: q.uid, men: pack(missing.slice(0, back)) }); }
          }
          q.men = pack(now);
          if (now.length && q.battles >= 2 && q.vet < 2 && gone < n0 * 0.5 && rnd(st) < (r.won === s ? 0.4 : 0.2)) { q.vet++; out.rows.push({ side: s, group: gid, uid: q.uid, name: q.name, lead: q.lead, up: q.vet }); }
          if (gone || (K[q.uid] | 0) > 0) out.rows.push({ side: s, group: gid, uid: q.uid, name: q.name, lead: q.lead, pl: PL[q.uid] || '', t: q.t, lost: gone, left: now.length, kills: K[q.uid] | 0, hull: hull });
          var deed = (K[q.uid] | 0) + (r.won === s && now.length && gone >= n0 * 0.5 && !hull ? 4 : 0), set = medalsOf(X.D, X.G[gid], q);
          if (now.length && set.length && deed >= 7) { var lvl = Math.min(set.length - 1, (deed >= 14 ? 1 : 0) + (q.medals.length ? 1 : 0)); if (q.medals.indexOf(set[lvl]) < 0) { q.medals.push(set[lvl]); out.medals.push({ side: s, group: gid, lead: q.lead, name: q.name, medal: set[lvl] }); } }
        });
        g.tired = Math.min(3, g.tired + (gi === 0 && (s === a || field !== s) ? 2 : 1)); g.ammo = Math.max(0, g.ammo - 1); g.fought = st.day;
      });
    });
    st.log.push({ day: st.day, node: n, att: b.att, won: r.won, falls: falls, g: r.g.slice(), by: r.by, type: b.type, lost: [out.losses[1], out.losses[2]], hulls: [out.hulls[1], out.hulls[2]], lead: [b.lead[1], b.lead[2]] });
    b.done = out;
    // THE GROUND
    if (falls) {
      var B = null; for (var k in X.B) if (X.B[k].guard === n) lose(st, k, d, r, out);
      b.sides[d].forEach(function (gid) { if (here(st, gid) && st.groups[gid].at === n) retreat(st, gid, n, out); });   // (whoever came to a meeting from elsewhere is still there)
      enter(st, b, a);
      take(st, n, a, 0);
      out.head = cap(people(X.D, a)) + ' took ' + low(placeOf(st, b).name) + '.'; tell(st, 'field', a, n, out.head); out.text.unshift(out.head);
    } else if (stays) {
      Q.g = r.g.slice(); Q.dig = Math.max(0, Q.dig - 1);
      if (Q.g[a - 1] > OBJ / 2 && Q.side !== a) { Q.side = a; Q.since = st.day; Q.dig = 0; first(st, n, a); for (var k2 in X.B) if (X.B[k2].guard === n && ga >= TAKE) lose(st, k2, d, r, out); }
      enter(st, b, a);
      out.head = 'The fight for ' + low(placeOf(st, b).name) + ' goes on: ' + cap(people(X.D, a)).replace(/^The /, 'the ') + ' hold ' + r.g[a - 1] + ' of its ' + OBJ + ' objectives.'; tell(st, 'foot', a, n, out.head); out.text.unshift(out.head);
    } else {
      // thrown back to where he came from
      b.sides[a].forEach(function (gid) {
        if (!here(st, gid) || st.groups[gid].at !== n) return;
        if (b.was || !b.from[gid]) retreat(st, gid, n, out);
      });
      Q.dig = Math.max(0, Q.dig - 1);              // a day of battle knocks his trenches about, whoever has them in the evening
      if (!at(st, n, a).length) { Q.side = d; Q.g = d === 1 ? [OBJ, 0] : [0, OBJ]; first(st, n, d); }
      else Q.g = r.g.slice();
      out.head = cap(people(X.D, d)) + ' held ' + low(placeOf(st, b).name) + '.'; tell(st, 'held', d, n, out.head); out.text.unshift(out.head);
    }
    // a bridge that went up on the field is down, whoever has the ground in the evening
    for (var k3 in X.B) if (X.B[k3].guard === n && st.bridges[k3].st !== 'blown' && r.bridge && r.bridge[k3] === 'blown') {
      st.bridges[k3].st = 'blown'; st.bridges[k3].work = 0; st.bridges[k3].day = st.day; out.bridge = 'blown';
      var gone = cap(X.B[k3].name) + ' went up in the fighting.'; tell(st, 'blown', d, n, gone, { bridge: k3 }); out.text.push(gone);
    }
    b.sides[1].concat(b.sides[2]).forEach(function (gid) { bury(st, gid); if (here(st, gid) && !squadsOf(st.groups[gid].force).length) dissolve(st, gid, 'destroyed'); });
    st.battles.slice().forEach(function (q) { var off = missing(st, q); if (off) out.text.push(off); else anew(st, q); });          // the other fights of the day feel it at once, and their pages show it
    return out;
  }
  function adj(D, s) { return D.sides[s].label || D.sides[s].name; }
  function low(s) { return String(s).replace(/^The /, 'the '); }
  function people(D, s) { return D.sides[s].people || D.sides[s].name; }
  /** A battlegroup inside a sentence: the 1st Parachute Brigade, Kampfgruppe Walther. */
  function un(G) { var n = low(G.name); return /^the /.test(n) ? n : /^\d/.test(n) || /(Group|Brigade|Infantry|Division|Regiment)$/.test(n) || G.many ? 'the ' + n : n; }
  /** The decorations of the army that squad q belongs to, lowest first. Where an army has one for its men and another for its officers the definition names
   *  both, ['the men’s', 'the officers’'], and the rank of whoever leads the squad decides (a rank of its company, platoon and troop leaders is an officer's). */
  function medalsOf(D, G, q) {
    var n = nationOf(D, G, q.t), N = (D.names || {})[n] || {}, rank = String(q.lead || '').split(' ')[0], officer = [].concat(N.company || [], N.platoon || [], N.troop || []).indexOf(rank) >= 0;
    return ((D.medals || {})[n] || []).map(function (m) { return typeof m === 'string' ? m : m[officer ? 1 : 0]; });
  }
  /** Two fights on one day: a battlegroup that goes out to attack may have to hold its own ground too. Is `gid` still wanted where it stands? */
  function wanted(st, gid) { var n = st.groups[gid].at; return st.battles.some(function (q) { return !q.done && q.node === n && (q.sides[1].indexOf(gid) >= 0 || q.sides[2].indexOf(gid) >= 0); }); }
  /** Who can no longer come to a fight that is still to be fought: he is no more, or he has been thrown out of the ground he was to attack from. With no attacker
   *  left the attack is off, and the battle with it (the sentence that says so). */
  function missing(st, b) {
    if (b.done || !b.att) return '';
    var a = b.att, n = b.node, say, was = b.sides[a].length + b.sides[foe(a)].length, on = b.sides[a].filter(function (id) { var g = st.groups[id]; return here(st, id) && (g.at === n || !b.from[id] || g.at === b.from[id]); }), def = b.sides[foe(a)].filter(function (id) { return here(st, id); });
    if (!on.length) {
      st.battles.splice(st.battles.indexOf(b), 1);
      say = cap(people(of(st).D, a)) + ' called off the attack on ' + low(placeOf(st, b).name) + ': the ground it was to start from is lost.'; tell(st, 'off', a, n, say);
      return say;
    }
    if (!def.length) def = b.sides[foe(a)];
    if (on.length + def.length === was) return '';
    b.sides[a] = on; b.sides[foe(a)] = def; b.lead = { 1: b.sides[1][0], 2: b.sides[2][0] }; b.odds = weigh(st, b);
    return '';
  }
  /** The attackers move up: the lead, and whatever is on wheels. The rest go back to the start line, and so does whoever has his own ground to hold today. */
  function enter(st, b, a) {
    var X = of(st), go = b.sides[a].filter(function (gid) { return here(st, gid) && !(st.groups[gid].at !== b.node && wanted(st, gid)); });
    go.forEach(function (gid) { var g = st.groups[gid], i = gid === go[0] ? 0 : b.sides[a].indexOf(gid); if (g.at === b.node) return; if (i === 0 || (i < ACTIVE && X.G[gid].motor && !b.boats)) { g.came = g.at; g.at = b.node; g.dug = 0; if (b.done.falls && X.G[gid].motor) g.on = true; } });
    b.sides[a].forEach(function (gid) { if (b.done.falls && here(st, gid) && st.groups[gid].at === b.node && (X.G[gid].motor || X.G[gid].dash)) st.groups[gid].on = true; });
  }
  /** THE CHARGES on a bridge that side `s` holds: true or false is the order (and the answer), without `want` it only asks. 'ban': his own command
   *  forbids it. null: the bridge is not his, is down, or was never wired. Nobody asked, the engineers decide by the definition's chance. */
  function charge(st, k, s, want) {
    var B = of(st).B[k], S = st.bridges[k];
    if (!B || !S || S.st === 'blown' || !(B.wired || {})[s] || holder(st, B.guard) !== s) return null;
    if ((B.ban || {})[s]) return 'ban';
    if (want === true || want === false) S.blow = want;
    return S.blow == null ? B.wired[s] >= 0.5 : S.blow;
  }
  /** Losing the ground at a bridge: does it go up? */
  function lose(st, k, d, r, out) {
    var X = of(st), B = X.B[k], S = st.bridges[k], held = st.nodes[B.guard].side === d;      // did the loser have it at all?
    if (S.st === 'blown' || !held) return;
    var c = (B.wired || {})[d] || 0, say = r.bridge && r.bridge[k], want = c && !(B.ban || {})[d] ? S.blow : null;      // (an order of whoever held it before is not this one's)
    if (say ? say === 'blown' : (want === false ? 0 : want === true ? 0.9 : c) > rnd(st)) {
      S.st = 'blown'; S.work = 0; S.day = st.day; tell(st, 'blown', d, B.guard, cap(people(X.D, d)) + ' blew ' + B.name + '.', { bridge: k }); out.text.push(cap(people(X.D, d)) + ' blew ' + B.name + '.'); out.bridge = 'blown';
    } else { var whole = cap(people(X.D, foe(d))) + ' took ' + B.name + ', undamaged.'; tell(st, 'bridge', foe(d), B.guard, whole, { bridge: k }); out.bridge = 'up'; out.text.push(whole); if (st.firsts['bridge:' + k] == null) st.firsts['bridge:' + k] = st.day; }
  }
  function cap(s) { return String(s).charAt(0).toUpperCase() + String(s).slice(1); }
  /** A BRIDGE THAT IS DOWN, and what the engineers will make of it as the ground stands now. The night goes by this, and so do the words on the map: the day
   *  they name is the day it comes. null: it is not down, or nobody can put another in its place.
   *  { side: whose engineers, near, far: the two banks, fire: the enemy is on the far one, both: they need the two of them, nights: how many more it takes,
   *    ready: the day it carries the road again, or null and why: 'road' (theirs does not reach the bank), 'engineers' (those who bring it are not up), 'bank' (the
   *    enemy has the far one) } */
  function bridging(st, k) {
    var X = of(st), B = X.B[k], S = st.bridges[k], q = B && B.bailey, L = null;
    if (q && S && S.st === 'blown') X.D.links.forEach(function (l) { if (l.bridge === k) L = l; });
    if (!L) return null;
    var s = q.side, up = supplied(st, s), axis = (X.D.axis || {})[s] || [], reached = function (m) { return up[m] != null && open(st, m, s); }, ours = function (m) { return X.N[m].source === s || (holder(st, m) === s && !contested(st, m)); };
    var near = reached(L.a) ? L.a : reached(L.b) ? L.b : axis.indexOf(L.b) >= 0 && axis.indexOf(L.b) < axis.indexOf(L.a) ? L.b : L.a, far = near === L.a ? L.b : L.a;
    // over a canal (`forced`: how many nights) they bridge it under fire when the enemy has the far bank: what is on wheels cannot attack him without it, and a corps would sit there till the end
    var both = ours(near) && ours(far), need = both ? q.nights : q.forced, why = !reached(near) ? 'road' : q.by && !q.by.some(function (id) { return here(st, id); }) ? 'engineers' : need ? null : 'bank';
    var n = Math.max(1, (need || q.nights) - (S.work | 0));
    return { side: s, near: near, far: far, fire: !both, both: !q.forced, nights: n, ready: why ? null : st.day + n, why: why };
  }
  /** Falling back costs men and guns; with nowhere to go it costs the battlegroup. */
  function retreat(st, gid, n, out) {
    var X = of(st), G = X.G[gid], g = st.groups[gid], w = G.static ? null : way0(st, n, G.side, G) || way0(st, n, G.side, {}), f = g.force, men = menIn(f), guns = hullsIn(f), lost;
    if (!w) { dissolve(st, gid, 'captured', out); return; }
    if (w.boats) ferry(st, gid, true);
    else squadsOf(f).forEach(function (q) { var m = unpack(q.men), hull = isHull(q.t), k = 0; for (var i = 0; i < m.length; i++) if (rnd(st) < (hull ? 0.2 : 0.07)) k++; if (k) { m.splice(Math.max(0, m.length - k), k); q.lost += k; q.men = pack(m); } });
    men -= menIn(f); guns -= hullsIn(f);
    lost = [men > 0 ? men + (men === 1 ? ' man' : ' men') : '', guns > 0 ? guns + (guns === 1 ? ' vehicle or gun' : ' vehicles and guns') : ''].filter(Boolean).join(' and ');
    g.came = n; g.at = w.to; g.dug = 0; g.on = false; bury(st, gid);
    lost = cap(un(G)) + ' fell back to ' + low(X.N[w.to].name) + (lost ? ', leaving ' + lost + ' behind.' : '.');   // the evening's report and the morning's news say the same
    tell(st, 'back', G.side, w.to, lost, { group: gid });
    if (out) out.text.push(lost);
  }
  function dissolve(st, gid, how, out) {
    var X = of(st), g = st.groups[gid], n = g.at;
    g.st = 'gone'; g.end = { how: how, day: st.day, node: n, men: menIn(g.force) }; g.at = null; g.order = null; g.back = [];
    var by = cap(people(X.D, foe(X.G[gid].side))), t = how === 'captured' ? by + ' cut off ' + un(X.G[gid]) + ' at ' + low(X.N[n].name) + ' and destroyed ' + (X.G[gid].many ? 'them.' : 'it.') : how === 'destroyed' && n ? by + ' destroyed ' + un(X.G[gid]) + ' at ' + low(X.N[n].name) + '.' : cap(un(X.G[gid])) + (X.G[gid].many ? ' are' : ' is') + ' no longer a fighting force.';
    if (!X.G[gid].static || how !== 'captured') tell(st, 'gone', X.G[gid].side, n, t, { group: gid });
    if (out && !X.G[gid].static) out.text.push(t);
  }

  // ---------------------------------------------------------------------------
  // THE NIGHT
  // ---------------------------------------------------------------------------
  function night(st) {
    if (st.phase !== 'battles') return st.news;
    st.battles.forEach(function (b) { if (!b.done) resolve(st, b.id); });
    var X = of(st), D = X.D, k;
    // up the open road before dark: whoever broke through today and is on wheels, and a landing force on its own day
    X.order.forEach(function (id) {
      var g = st.groups[id], G = X.G[id], s = G.side, line = G.dash && st.day === G.day ? G.dash : (D.axis || {})[s] || [], steps = line === G.dash ? line.length : G.motor ? 2 : 1;
      if (!here(st, id) || !g.on) return;
      g.on = false;
      while (steps-- > 0) {
        var i = line.indexOf(g.at), m = i >= 0 ? line[i + 1] : null, l = null;
        if (!m || contested(st, g.at) || (G.front && X.N[m].front !== G.front)) break;
        X.adj[g.at].forEach(function (e) { if (e.to === m) l = e.l; });
        if (!l || crosses(st, l, G) !== true || at(st, m, s).length >= STACK) break;
        var E = at(st, m, foe(s)), from = g.at;
        if (E.length) {
          // a guard of a few men does not stop a column that is moving
          if (!E.every(function (q) { return X.G[q].static; }) || ratio(st, m, s, [id], E, { hasty: true }) < 1.4 || chances(ratio(st, m, s, [id], E, { hasty: true }), 0).take < rnd(st)) break;
          E.forEach(function (q) { dissolve(st, q, 'captured'); });
          for (var kb in X.B) if (X.B[kb].guard === m) lose(st, kb, foe(s), {}, { text: [] });
        }
        g.at = m; g.came = from; g.dug = 0;
        if (st.nodes[m].side !== s) take(st, m, s, 0);
        tell(st, 'on', s, m, cap(un(G)) + ' went on to ' + low(X.N[m].name) + ' before dark.', { group: id });
      }
    });
    // ground nobody stands on belongs to whoever is there
    for (k in st.nodes) { var a1 = at(st, k, 1).length, a2 = at(st, k, 2).length; if (a1 && !a2 && st.nodes[k].side !== 1) take(st, k, 1, 0); else if (a2 && !a1 && st.nodes[k].side !== 2) take(st, k, 2, 0); else if ((a1 && !a2) || (a2 && !a1)) st.nodes[k].g = a1 ? [OBJ, 0] : [0, OBJ]; }
    // engineers
    for (k in X.B) {
      var B = X.B[k], S = st.bridges[k], w = bridging(st, k), what = (B.bailey || {}).what || 'a Bailey bridge';
      if (!w || w.why) continue;
      S.work = (S.work | 0) + 1;
      if (w.nights < 2) { S.st = 'bailey'; S.day = st.day + 1; tell(st, 'bridge', w.side, B.guard, 'The engineers have ' + what + ' over at ' + X.N[B.guard].name + (w.fire ? ', under fire. The way to the far bank is open.' : '. The road is open again.'), { bridge: k }); }
      else tell(st, 'work', w.side, B.guard, 'The engineers worked all night on ' + what + ' at ' + X.N[B.guard].name + (w.fire ? ', under fire' : '') + '. It is ready on the ' + date(D, w.ready).th + ' if nobody stops them.', { bridge: k });
    }
    // supply, rest, the spade
    var sup = { 1: supplied(st, 1), 2: supplied(st, 2) }, nxt = st.day + 1;
    X.order.forEach(function (id) {
      var g = st.groups[id], G = X.G[id], n = g.at;
      if (!here(st, id)) return;
      var fought = g.fought === st.day, road = sup[G.side][n] != null, air = !road && dropped(st, n, G.side, nxt);
      g.sup = road ? 'road' : air ? 'air' : 'cut';
      g.ammo = road ? 3 : air ? Math.min(3, g.ammo + 1) : Math.max(0, g.ammo - (fought ? 0 : 1));
      if (!road && !air && fought) g.ammo = Math.max(0, g.ammo);          // the battle has used the day's share already
      g.tired = Math.max(0, g.tired - (!fought && g.order && g.order.k === 'rest' ? 2 : 1));
      g.back = g.back.filter(function (w) {
        if (w.day > nxt) return true;
        var q = g.force.squads[w.uid];
        if (q) { var m = unpack(q.men), e = count(q.est); unpack(w.men).forEach(function (x) { if (m.length < e) m.push(x); }); q.men = pack(m); }
        return false;
      });
      bury(st, id);
      g.order = null;
    });
    for (k in st.nodes) if (!contested(st, k) && at(st, k, st.nodes[k].side || 1).length) st.nodes[k].dig = Math.min(3, st.nodes[k].dig + 1); else if (contested(st, k)) st.nodes[k].dig = Math.min(2, st.nodes[k].dig + 1);
    st.record = (st.record || []).concat([{ day: st.day, battles: st.battles.map(function (b) { return { node: b.node, att: b.att, won: b.done.won, falls: b.done.falls, g: b.done.g, type: b.type, by: b.done.by, lost: b.done.losses, hulls: b.done.hulls }; }), news: st.news.slice() }]);
    st.day = nxt; st.battles = [];
    if (st.day >= D.days || (D.stop && holds(st, D.stop))) { st.day = Math.min(st.day, D.days); [1, 2].forEach(function (s) { var r = supplied(st, s); for (var n in r) if (st.nodes[n] && st.firsts['road:' + n + ':' + s] == null) st.firsts['road:' + n + ':' + s] = st.day; }); finish(st); return st.news; }
    dawn(st);
    return st.news;
  }
  /** Containers from the air: the weather, and a drop zone of ours to put them on. */
  function dropped(st, n, s, day) {
    var X = of(st), D = X.D, air = D.air && D.air[s], w = D.weather[st.wx[day]];
    if (!air || !w || w.air === 'none') return false;
    var ok = function (m) { return X.N[m].dz && holder(st, m) === s && !contested(st, m); };
    return ok(n) || X.adj[n].some(function (e) { return ok(e.to); });
  }

  // ---------------------------------------------------------------------------
  // THE MORNING
  // ---------------------------------------------------------------------------
  /** Is battlegroup id still to come? It waits, and the last day on which it would still be sent (`till`) is not past. */
  function awaited(st, id) { return st.groups[id].st === 'wait' && !(of(st).G[id].till < st.day); }
  function dawn(st) {
    var X = of(st), D = X.D, w = weather(st), lifts = 0;
    st.phase = 'orders'; st.news = st.news.filter(function (q) { return q.day === st.day - 1 && q.kind !== 'march'; });
    // arrivals: by road on their day; then by air, when it flies, in the order the lifts were planned. (Who is on the ground is there before anybody lands on
    // him: the other way round the 101st had six of Son's seven objectives before a shot was fired, and nobody was left to blow the bridge.)
    var due = X.order.filter(function (id) { return awaited(st, id) && X.G[id].day <= st.day; });
    due.sort(function (a, b) { return (X.G[a].by === 'air') - (X.G[b].by === 'air') || (X.G[a].lift || 0) - (X.G[b].lift || 0) || X.order.indexOf(a) - X.order.indexOf(b); });
    due.forEach(function (id) {
      var G = X.G[id], g = st.groups[id], s = G.side, to = null;
      if (G.by === 'air' && st.day > 0) {
        if (w.air === 'none' || (w.air === 'part' && lifts >= 1)) { if (s === st.player) tell(st, 'late', s, G.at, cap(un(G)) + ' could not fly today. ' + (w.air === 'none' ? w.text || '' : ''), { group: id }); return; }
      }
      if (G.needs && !holds(st, G.needs)) { if (s === st.player && G.by !== 'air' && st.day === G.day) tell(st, 'late', s, G.at, cap(un(G)) + (G.many ? ' are' : ' is') + ' waiting for the road to ' + low(X.N[G.at].name) + '.', { group: id }); return; }
      [G.at].concat(G.alt || []).forEach(function (n) { if (!to && (X.N[n].source === s || st.day === 0 || (!X.N[n].source && at(st, n, foe(s)).length === 0 && (holder(st, n) === s || G.by === 'air')))) to = n; });
      if (!to) { if (s === st.player) tell(st, 'late', s, G.at, cap(un(G)) + (G.many ? ' have' : ' has') + (G.by === 'air' ? ' no drop zone left to come down on.' : ' no road to come up by.'), { group: id }); return; }
      if (G.by === 'air') lifts++;
      g.st = 'here'; g.at = to; g.came = null; g.since = st.day; g.sup = G.by === 'air' ? 'air' : 'road';
      if (st.nodes[to]) {
        if (at(st, to, foe(s)).length) { if (st.nodes[to].side !== s) st.nodes[to].g = s === 1 ? [1, OBJ - 1] : [OBJ - 1, 1]; }
        else if (st.nodes[to].side !== s) take(st, to, s, 0);
      }
      if (G.quiet || (!st.day && G.by !== 'air')) return;      // (on the first morning only a landing is news: a garrison has not come up to its own village)
      if (s === st.player || known(st, id)) tell(st, 'come', s, to, cap(un(G)) + (G.by === 'air' ? ' came down at ' : ' came up to ') + low(X.N[to].name) + '.', { group: id });
    });
    [1, 2].forEach(function (s) { var r = supplied(st, s); for (var n in r) if (st.nodes[n] && st.firsts['road:' + n + ':' + s] == null) { st.firsts['road:' + n + ':' + s] = st.day; } });
    // the day's requisition
    var dif = (W.Campaign && W.Campaign.DIFFICULTY && W.Campaign.DIFFICULTY[st.diff]) || { rp: 1, foeRp: 1 };
    [1, 2].forEach(function (s) {
      var sup = supplied(st, s);
      D.fronts.forEach(function (f) {
        var ids = X.order.filter(function (id) { return here(st, id) && X.G[id].side === s && !X.G[id].static && st.groups[id].at && X.N[st.groups[id].at].front === f.id; }), k = 0;
        ids.forEach(function (id) { var n = st.groups[id].at; k += sup[n] != null ? 1 : dropped(st, n, s, st.day) || st.day === 0 ? 0.6 : 0.1; });
        k = ids.length ? k / ids.length : sup && ids.length === 0 ? 0.5 : 0;
        st.rp[s][f.id] = Math.round((st.rp[s][f.id] + D.rp[f.id][s][st.day] * k * (s === st.player ? dif.rp : dif.foeRp)) * 10) / 10;
      });
    });
    autoRequisition(st, foe(st.player));
    staff(st, st.player);                          // the staff's plan is on the table when he comes in
    return st;
  }

  // ---------------------------------------------------------------------------
  // REQUISITION
  // ---------------------------------------------------------------------------
  function purse(st, id) { var X = of(st), g = st.groups[id], G = X.G[id], n = g.at, f = n && X.N[n].front; return f ? { f: f, rp: st.unlimited && G.side === st.player ? 999999 : st.rp[G.side][f] } : null; }
  function spend(st, id, c) { var p = purse(st, id), G = of(st).G[id]; if (!p || p.rp + 1e-9 < c) return false; if (!(st.unlimited && G.side === st.player)) st.rp[G.side][p.f] = Math.round((st.rp[G.side][p.f] - c) * 10) / 10; return true; }
  /** What it costs to bring a squad back to strength. */
  function costOf(q) { var t = TPL()[q.t], miss = count(q.est) - count(q.men); return t && miss > 0 ? Math.max(1, Math.round(t.rp * miss / t.men.length)) : 0; }
  function replace(st, id, uid) {
    var g = st.groups[id], q = g && g.force.squads[uid], c = q ? costOf(q) : 0;
    if (!c || g.sup === 'cut' && !st.unlimited || !spend(st, id, c)) return false;
    var est = unpack(q.est), had = count(q.men), mix = (est.length - had) / est.length, base = Math.min(1, (TPL()[q.t] || {}).vet == null ? 1 : TPL()[q.t].vet);
    q.men = q.est;
    if (!isHull(q.t)) q.vet = clamp(Math.floor(q.vet * (1 - mix) + base * mix + 0.5), 0, 2);      // new faces: half a squad of them and it is not what it was
    return true;
  }
  /** What this battlegroup may ask for: [{t, rp, max, have, why}]. */
  function catalogue(st, id) {
    var X = of(st), D = X.D, G = X.G[id], g = st.groups[id], T = TPL(), road = g.sup === 'road', day = st.day, p = purse(st, id), all = st.unlimited && G.side === st.player;
    return ((D.stocks || {})[G.stock] || []).filter(function (s) { return T[s.t]; }).map(function (s) {
      var have = sum(squadsOf(g.force), function (q) { return q.t === s.t ? 1 : 0; }), why = '';
      if (!p) why = 'not in the line yet'; else if (!all) { if (day < (s.day || 0)) why = 'from ' + date(D, s.day).short; else if (s.road && !road) why = 'comes by road'; else if (g.sup === 'cut') why = 'cut off'; else if (have >= s.max) why = s.max + ' at most'; else if (!p || p.rp < T[s.t].rp) why = 'needs ' + T[s.t].rp; }
      return { t: s.t, name: s.name || (W.Toe122 && W.Toe122.nameOf ? W.Toe122.nameOf(s.t, date(D, day).num) : T[s.t].name), rp: T[s.t].rp, cat: T[s.t].cat || 'rifle', men: T[s.t].men, note: T[s.t].note || '', max: s.max, have: have, why: why, vet: T[s.t].vet };
    });
  }
  function buy(st, id, t, pi, si) {
    var X = of(st), G = X.G[id], g = st.groups[id], f = g.force, c = null, T = TPL()[t];
    catalogue(st, id).forEach(function (q) { if (q.t === t && !q.why) c = q; });
    if (!c) return null;
    if (pi == null) f.platoons.forEach(function (p, i) { p.slots.forEach(function (u, j) { if (pi == null && !u && (p.add || c.cat === 'rifle')) { pi = i; si = j; } }); });
    if (pi == null || !f.platoons[pi] || f.platoons[pi].slots[si] !== null || !spend(st, id, T.rp)) return null;
    var uid = newSquad(st, X.D, G, f, { t: t, name: c.name, men: T.men.slice(), vet: T.vet });
    f.platoons[pi].slots[si] = uid;
    return uid;
  }
  function moveSquad(st, id, uid, pi, si) {
    var f = st.groups[id].force;
    if (!f.squads[uid] || !f.platoons[pi] || f.platoons[pi].slots[si] !== null) return false;
    f.platoons.forEach(function (p) { p.slots.forEach(function (u, i) { if (u === uid) p.slots[i] = null; }); });
    f.platoons[pi].slots[si] = uid;
    return true;
  }
  function dismiss(st, id, uid) { var f = st.groups[id].force; if (!f.squads[uid]) return false; f.platoons.forEach(function (p) { p.slots.forEach(function (u, i) { if (u === uid) p.slots[i] = null; }); }); delete f.squads[uid]; return true; }
  /** The quartermaster: men for the squads that are left, then the empty places, then something heavier. */
  function autoRequisition(st, s, only) {
    var X = of(st), n = 0, ids = X.order.filter(function (id) { return here(st, id) && X.G[id].side === s && !X.G[id].static && (!only || id === only); });
    ids.sort(function (a, b) { var fa = threatAt(st, st.groups[a].at, s).length ? 0 : 1, fb = threatAt(st, st.groups[b].at, s).length ? 0 : 1; return fa - fb || health(st.groups[a].force) - health(st.groups[b].force); });
    ids.forEach(function (id) { squadsOf(st.groups[id].force).sort(function (a, b) { return costOf(a) / Math.max(0.1, worthOf(a)) - costOf(b) / Math.max(0.1, worthOf(b)); }).forEach(function (q) { if (costOf(q) && replace(st, id, q.uid)) n++; }); });
    ids.forEach(function (id) {
      for (var guard = 0; guard < 12; guard++) {
        var f = st.groups[id].force, open0 = f.platoons.some(function (p) { return !p.add && p.slots.indexOf(null) >= 0; }), C = catalogue(st, id).filter(function (c) { return !c.why; });
        var c = open0 ? C.filter(function (q) { return q.cat === 'rifle'; })[0] : sum(f.platoons, function (p) { return p.add ? sum(p.slots, function (u) { return u ? 1 : 0; }) : 0; }) < 4 ? C.filter(function (q) { return q.cat !== 'rifle'; }).sort(function (a, b) { return a.have / a.max - b.have / b.max || b.rp - a.rp; })[0] : null;
        if (!c || !buy(st, id, c.t)) break;
        n++;
      }
    });
    return n;
  }

  // ---------------------------------------------------------------------------
  // THE END
  // ---------------------------------------------------------------------------
  /** A condition from a definition. Everything in one object must hold; `any` one of a list; `not` the opposite.
   *  hold: node(s) side 1 has to itself (`by`: another side) · open: the road from its base reaches it now ·
   *  road: …reached it once, whatever has happened since · on: it has a battlegroup there ·
   *  bridge: whole, on ground of side `by` · alive: {groups, share|n}  · day: at least · before: first held by day x */
  function holds(st, c) {
    var X = of(st), s = c.by || 1, A = function (v) { return v == null ? [] : [].concat(v); };
    if (c.any && !c.any.some(function (q) { return holds(st, q); })) return false;
    if (c.all && !c.all.every(function (q) { return holds(st, q); })) return false;
    if (c.not && holds(st, c.not)) return false;
    if (!A(c.hold).every(function (n) { return holder(st, n) === s && !contested(st, n); })) return false;
    if (!A(c.on).every(function (n) { return at(st, n, s).length > 0; })) return false;
    if (c.open) { var sup = supplied(st, s); if (!A(c.open).every(function (n) { return sup[n] != null; })) return false; }
    if (!A(c.bridge).every(function (k) { return st.bridges[k].st !== 'blown' && holder(st, X.B[k].guard) === s; })) return false;
    if (c.alive) { var L = c.alive.groups.filter(function (id) { return st.groups[id].st === 'here' && (!c.alive.off || A(c.alive.off).indexOf(st.groups[id].at) < 0); }); if (c.alive.n != null ? L.length < c.alive.n : L.length < c.alive.groups.length) return false; if (c.alive.men != null && sum(L, function (id) { return menIn(st.groups[id].force); }) < c.alive.men) return false; }
    if (!A(c.road).every(function (n) { return st.firsts['road:' + n + ':' + s] != null; })) return false;
    if (c.day != null && st.day < c.day) return false;
    if (c.first && !(st.firsts[c.first + ':' + s] <= (c.within == null ? 999 : c.within))) return false;
    return true;
  }
  function finish(st) {
    var X = of(st), D = X.D, e = null;
    st.phase = 'over';
    D.endings.forEach(function (q) { if (!e && (!q.if || holds(st, q.if))) e = q; });
    st.over = { id: e.id, day: st.day, lost: { 1: sum(st.log, function (l) { return l.lost[0]; }), 2: sum(st.log, function (l) { return l.lost[1]; }) }, hulls: { 1: sum(st.log, function (l) { return l.hulls[0]; }), 2: sum(st.log, function (l) { return l.hulls[1]; }) } };
    return st.over;
  }
  function ending(st) { var e = null; if (st.over) of(st).D.endings.forEach(function (q) { if (q.id === st.over.id) e = q; }); return e; }

  /** How each front stands, for a strip of its chain: [{node, side, contested, mine, theirs, supplied, battle}]. */
  function front(st, fid) {
    var X = of(st), F = X.F[fid], p = st.player, sup = supplied(st, p), row = function (n) { return { node: n, name: X.N[n].name, side: holder(st, n), contested: contested(st, n), g: st.nodes[n].g.slice(), mine: at(st, n, p), theirs: at(st, n, foe(p)), supplied: sup[n] != null, battle: st.battles.some(function (b) { return b.node === n; }), map: !!mapFor(st, { node: n, day: st.day, sides: { 1: [], 2: [] } }) }; };
    return { id: fid, name: F.name, chain: F.chain.map(row), flank: (F.flank || []).map(row), rp: st.unlimited ? 999999 : st.rp[p][fid], open: F.chain.some(function (n) { return sup[n] != null; }) };
  }

  // ---------------------------------------------------------------------------
  // WHO TAKES THE FIELD, when a battle is fought and not decided here
  // ---------------------------------------------------------------------------
  var FIRST = { infantry: 0, armour: 1, weapons: 2, engineers: 3, at: 4, recon: 5, artillery: 6, other: 7, transport: 8, hq: 9 };
  function live(f) { return squadsOf(f).filter(function (q) { return !!q.men; }); }
  /** {battlegroup: {squad: 1}} for side s: the lead battlegroup whole, the others their share of it platoon by platoon, or as its
   *  commander chose (`b.pick[s]`). */
  function field(st, b, s) {
    var P = b.pick && b.pick[s], o = {};
    b.sides[s].slice(0, ACTIVE).forEach(function (gid, i) {
      var f = st.groups[gid].force, t = o[gid] = {}, all = live(f), seen = {}, n = i ? Math.max(1, Math.round(all.length * SHARE[i])) : all.length;
      if (P) { all.forEach(function (q) { if (P[gid] && P[gid][q.uid]) t[q.uid] = 1; }); return; }
      f.platoons.map(function (p) { seen[p.arm] = (seen[p.arm] | 0) + 1; return { p: p, r: seen[p.arm] * 10 + (FIRST[p.arm] == null ? 7 : FIRST[p.arm]) }; }).sort(function (a, c) { return a.r - c.r; })
        .forEach(function (x) { x.p.slots.forEach(function (u) { if (u && f.squads[u] && f.squads[u].men && n > 0) { t[u] = 1; n--; } }); });
    });
    return o;
  }
  /** How many squads the ground has room for on side s. */
  function room(st, b, s) { return sum(b.sides[s].slice(0, ACTIVE), function (gid, i) { var n = live(st.groups[gid].force).length; return i ? Math.max(1, Math.round(n * SHARE[i])) : n; }); }
  /** The commander's own choice, squad by squad. False when there is no room left. */
  function choose(st, b, s, gid, uid, on) {
    var P, n = 0, g;
    if (!b.pick) b.pick = {};
    P = b.pick[s] || (b.pick[s] = field(st, b, s));
    for (g in P) n += Object.keys(P[g]).filter(function (u) { var q = st.groups[g].force.squads[u]; return q && q.men; }).length;
    if (on) { if (n >= room(st, b, s)) return false; (P[gid] = P[gid] || {})[uid] = 1; } else if (P[gid]) delete P[gid][uid];
    return true;
  }

  W.Op122 = {
    field: field, room: room, choose: choose, GUNS: GUNS, postOf: postOf,
    OBJ: OBJ, TAKE: TAKE, FOOT: FOOT, STACK: STACK, ACTIVE: ACTIVE, SHARE: SHARE, maps: null,
    list: list, get: get, validate: validate, date: date, weather: weather, fresh: fresh, revive: revive,
    foe: foe, here: here, at: at, holder: holder, charge: charge, bridging: bridging, older: older, contested: contested, ground: ground, open: open, supplied: supplied, known: known, threatAt: threatAt, bridgeOf: bridgeOf, front: front,
    options: options, order: order, staff: staff, issue: issue, battle: battle, resolve: resolve, report: report, night: night, mapFor: mapFor, placeOf: placeOf, way: function (st, n, s) { return way0(st, n, s); },
    ratio: ratio, chances: chances, track: track, support: support, sorted: sorted, kit: kit,
    pack: pack, unpack: unpack, count: count, isHull: isHull, squadsOf: squadsOf, menIn: menIn, hullsIn: hullsIn, isGun: isGun, headsOf: headsOf, estOf: estOf, strength: strength, health: health, worthOf: worthOf,
    purse: purse, costOf: costOf, replace: replace, catalogue: catalogue, buy: buy, moveSquad: moveSquad, dismiss: dismiss, autoRequisition: autoRequisition,
    holds: holds, awaited: awaited, valueOf: valueOf, finish: finish, ending: ending, nationOf: nationOf, medalsOf: medalsOf,
  };
})();
