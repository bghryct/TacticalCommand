/* =============================================================================
 * THE PLAYER'S ORDERS, CARRIED OUT (round 122, 25 Dec 2026, main): the player's side only.
 * =============================================================================
 * Every order he can give was given to real sections and the men were watched (tools/probe_playerorders122.js). What was wrong, and the switch that mends it (`Game.prototype`):
 *   `stand122`   A unit sent somewhere left again as soon as it was there: eight seconds after the last man had arrived the commander (Auto) had them back. A Sherman stood 210 m from
 *                the place two minutes later, a half-track 400, a section that had crept up to lie in ambush was 68 m away on its feet. Now they stay where they were sent until the
 *                next order, or until they are handed back (the Auto button), or until it has been quiet there for QUIET s: no enemy known near, no objective beside them.
 *   `engJobs122` Mines, wire, hedgehogs appeared at the click from up to 112 m away, and a demolition charge went off three seconds later among the men who had laid it. Now a man goes
 *                there and works, the charge has a fuse of FUSE s and everybody near it runs; set against a house it opens the wall.
 *   `fallBack122` Retreat sent every man 36 m straight away from the enemy nearest to HIM, in sight of him, or was refused because "that ground is swept by fire". Now the section goes
 *                back together, out of sight, to cover if there is any, one half while the other fires, behind smoke if it has some.
 *   `moveOn122`  Move stopped for good at the first enemy in sight: nobody of a section told to pass an enemy 50 m beside its way had arrived four minutes later. Now it goes on by
 *                bounds, one half firing while the other moves. And a Move refused because "that ground is swept by fire" was forgotten: the section lay there for the rest of the
 *                battle. Now they keep it, and go as soon as they dare.
 *                Scatter puts SPREAD u between man and man (it sent each somewhere by chance: 24 m between them before, 24 m after).
 *   `fireSee122` Fire at a man: whoever could not see him stood there with the order for ever, and was reported "out of range". Now he goes to a place near by from which he can.
 * Test: tools/test_round122_orders.js. In the game: tools/probe_playerorders122.js.
 * ========================================================================== */
(function () {
  'use strict';
  var O = window.Orders122 = {
    QUIET: 300, NEAR: 60, KNOWN_S: 90, FLAG: 12,                 // stand: s of quiet; u (240 m) and s of an enemy known; u from an objective
    WORK: { mine: 20, wire: 30, hedgehog: 40, satchel: 6 },      // s of work for one man at one of them
    KEY: { mine: 'engMines', wire: 'engWire', hedgehog: 'engHog', satchel: 'engSatchel' },
    FUSE: 16, CLEAR: 9, RUN: 13,                                 // the charge: s; u (36 m) round it nobody of ours stays; u they run
    HAND: 0.95, CALM: 0.55,                                      // u: near enough to work; suppression above which nobody does
    ALONG: 12,                                                   // u from the job beyond which his section comes along
    FOES: 110, FOES_S: 120, FAR: [9, 34], COVER: 14,            // fall back: enemies known within u and s; how far, u; s the second half covers the first
    BOUND: 10, SHOOT: 5, GIVE: 240,                              // move on: s a half moves, s a man fires before he may go on, s he waits for the fire to slacken
    SPREAD: 3,                                                   // scatter: u from man to man
    SHIFT: 7,                                                    // fire at a man: cells he goes for a sight of him
    TUBE: 40,                                                    // a mortar told to fire at a man nobody reports any more: s it goes on at the place
  };
  var hy = function (a, b) { return Math.sqrt(a * a + b * b); };
  var cx = function (u) { return worldToCell(u.pos.x); }, cz = function (u) { return worldToCell(u.pos.z); };
  var up = function (u) { return u.alive && !u.downed && !u.surrendered; };
  var foot = function (u) { return up(u) && !u.embarkedIn && !u.garrison && !u.def.vehicle && !u.def.towed && u.def.kind !== 'atgun' && u.def.kind !== 'artillery'; };
  /** What an order that came to nothing leaves: the order he had (`Game._markPlayerOrder`). */
  O.NONE = 'none';
  var mid = function (M) { var x = 0, z = 0; M.forEach(function (u) { x += u.pos.x; z += u.pos.z; }); return { x: x / M.length, z: z / M.length }; };
  var men = function (n) { return n === 1 ? 'one man' : n + ' men'; };
  var name = function (M) { var s = M[0].squad; return s && s.members.length > 1 ? s.name || 'Section' : M[0].def.name; };

  // ---- they stay where they were sent ------------------------------------------------
  /** `Unit._pOrdLive`: every man of the order `o` has done his part. True: they stand where it has brought them. False: the commander has them back. */
  O.stand = function (g, o) {
    var M = o.men.filter(function (u) { return u._pOrd === o && !u._pOrdOut(); }); if (!M.length) return false;
    if (o.k === 'stand') { if (M[0].team === g.playerTeam && g.ui) g.ui.toast(name(M) + ': all quiet here, going on with the others'); return false; }
    var walked = o.k === 'move'; o.k = 'stand'; o.done = false; o.busy = g.time; o.qT = undefined;
    M.forEach(function (u) { if (o.sec119 && u.squad && u.squad.moveGoal) u.squad.moveGoal = null; if (walked) u.explicit = false; u._lastOrderT = g.time; });
    return true;
  };
  /** Has it been quiet round them for so long that the commander may have them? Looked at every two seconds. */
  O.quiet = function (g, o) {
    if (o.qT !== undefined && g.time - o.qT < 2 && g.time >= o.qT) return o.quiet;
    o.qT = g.time; var M = o.men.filter(function (u) { return u._pOrd === o && !u._pOrdOut(); }); if (!M.length) return (o.quiet = true);
    var c = mid(M), T = M[0].team;
    if (M.some(function (u) { return u.target || u.groundAtk || (u.suppression || 0) > 0.05 || u.path.length || u.embarkedIn || (u.passengers && u.passengers.length) || g.selection.indexOf(u) >= 0; })
      || g._knownFoeNear(T, c.x, c.z, O.NEAR, O.KNOWN_S) || (g.flags || []).some(function (f) { return hy(f.pos.x - c.x, f.pos.z - c.z) < O.FLAG; })) o.busy = g.time;
    return (o.quiet = g.time - o.busy > O.QUIET);
  };

  /** Boarding (`Game.commandLoad`): the carrier waits for them. It drove on along the way it was on, and they ran after it until they gave up. */
  O.halt = function (g, t) {
    if (g.stand122 !== true || !t || !t.def || !t.def.vehicle) return; t.path = []; t.queue = []; t.state = 'idle'; t.explicit = false; t._ccMoveAt = null; t.anchor.copy(t.pos); (g._lifts122 = g._lifts122 || []).push({ t: t, at: g.time });
  };
  /** A man of a route attack (`Game._updateRoutes`) has halted at a waypoint and taken cover: he is still in it, unless he has been given another order since. */
  O.onRoute = function (g, run, u) {
    if (g.stand122 !== true) return false; if (run.ord122 === undefined) { var q = run.units.filter(function (v) { return v._pOrd; })[0]; run.ord122 = q ? q._pOrd : null; }
    if (!run.ord122 || u._pOrd !== run.ord122 || u.explicit) return false; u.hold = false; if (u.posture === 'defend') u.posture = 'normal'; return true;
  };

  /** The last point of a route attack is reached: each to a place of his own in a line there, and he digs in (they lay down where they stood, the last of them 80 m short). */
  O.arrive = function (g, run) {
    var P = run.route.points, p = P[P.length - 1], q = P[P.length - 2] || run.origin || p, M = run.units.filter(up); if (g.stand122 !== true || run.route.team !== g.playerTeam || !M.length) return false;
    var c = mid(M), ang = hy(p.x - q.x, p.z - q.z) > 1 ? Math.atan2(p.x - q.x, p.z - q.z) : Math.atan2(p.x - c.x, p.z - c.z), S = M.length > 1 ? g._formationSlots(M.length, p.x, p.z, ang, 'line', true) : [{ x: p.x, z: p.z }];
    M.forEach(function (u) {
      u._route = null; if (u._assault) return; var b = -1, bd = 1e9; S.forEach(function (s, i) { if (!s) return; var d = hy(s.x - u.pos.x, s.z - u.pos.z); if (d < bd) { bd = d; b = i; } }); if (b < 0) return; var s = S[b]; S[b] = null;
      if (bd > 1.5 && O.tell(g, u, s.x, s.z, 'normal')) { if (foot(u)) { u._pendingCover = true; u._ccArrive = { posture: 'defend', face: ang, ambushR: 0, x: u.anchor.x, z: u.anchor.z }; } }
      else { u.path = []; u.state = 'idle'; u.explicit = false; u.posture = 'defend'; u.anchor.copy(u.pos); }
      if (foot(u)) { u._dig122 = g.time; (g._digs122 = g._digs122 || []).push(u); }
    });
    return true;
  };

  // ---- the engineers' work ------------------------------------------------------------
  /** The click an engineer order was waiting for. */
  O.work = function (g, kind, wx, wz) {
    var key = O.KEY[kind], E = g._liveSel().filter(function (u) { return u.def.engineer && foot(u); }), gx = worldToCell(wx), gz = worldToCell(wz), S = g.structures, wall = null;
    if (!E.length) { g.ui.toast('Select an engineer'); return false; }
    E = E.filter(function (u) { return O.has(u, key) > 0; }); if (!E.length) { g.ui.toast('No charges left'); return false; }
    if (!inGrid(gx, gz)) return false;
    if (kind === 'satchel') wall = O.wall(g, wx, wz);
    if (!wall) {
      if (S && S.any && S.has(gx, gz) && S.insideAt(gx, gz, 0) >= 0.5 || g.obstacles.buildingAt(gx, gz)) { g.ui.toast(kind === 'satchel' ? 'Click the wall to blow' : 'Not inside a house'); return false; }
      if (kind !== 'satchel' && (g.obstacles.at(gx, gz) || O.booked(g, kind, gx, gz))) { g.ui.toast('Something is already there'); return false; }
      if (!g.pathfinder.passable(gx, gz) && kind !== 'satchel') { g.ui.toast('Not on that ground'); return false; }
      if (kind === 'wire' || kind === 'hedgehog') { wx = cellCenter(gx); wz = cellCenter(gz); }
    }
    // who: the nearest, from the last place he has to go to anyway
    var best = null, bd = 1e9; E.forEach(function (u) { var J = u._job122, l = J && J.length ? J[J.length - 1] : u.pos, d = hy(l.x - wx, l.z - wz) + (J ? J.length : 0) * 8; if (d < bd) { bd = d; best = u; } });
    var j = { kind: kind, x: wx, z: wz, gx: gx, gz: gz, left: O.WORK[kind], wall: wall, tries: 0, next: 0 };
    (best._job122 = best._job122 || []).push(j); g.effects.marker(wx, wz, 0xffd040); g.sfx.order();
    if (best._job122.length === 1) { O.go(g, best, j); O.along(g, best, j); }
    g.ui.toast({ mine: 'Mine', wire: 'Wire', hedgehog: 'Hedgehog', satchel: wall ? 'Charge against the wall' : 'Demolition charge' }[kind] + ' — ' + (bd > 3 ? Math.round(bd * METERS_PER_UNIT / 5) * 5 + ' m to go, ' : '') + 'about ' + O.WORK[kind] + ' s of work');
    return true;
  };
  O.has = function (u, key) { var n = u[key] || 0; (u._job122 || []).forEach(function (j) { if (O.KEY[j.kind] === key) n--; }); return n; };
  O.booked = function (g, kind, gx, gz) { return g.units.some(function (u) { return u._job122 && u._job122.some(function (j) { return j.gx === gx && j.gz === gz && !j.wall && j.kind !== 'satchel'; }); }); };
  /** The wall of a house the pointer is on: what is blown, and where the man stands who sets the charge. */
  O.wall = function (g, wx, wz) {
    var F = window.HouseFire122, h = F && F.under(g, wx, wz), S = g.structures; if (!h || h.bldg || !(h.e >= 0)) return null;
    var DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0], ox = h.gx + DX[h.e], oz = h.gz + DZ[h.e], L = 0; if (!inGrid(ox, oz) || !S.wallMat(h.gx, h.gz, L, h.e)) return null;
    return { ix: h.gx, iz: h.gz, e: (h.e + 2) % 4, ox: ox, oz: oz, x: cellCenter(ox) - DX[h.e] * TILE * 0.3, z: cellCenter(oz) - DZ[h.e] * TILE * 0.3 };
  };
  /** Off to the place: beside it, on the side he comes from; with a wall, in front of it. */
  O.go = function (g, u, j) {
    var x = j.x, z = j.z, best = null, bd = 1e9; j.next = g.time + 3; j.tries++;
    if (j.wall) { x = j.wall.x; z = j.wall.z; }
    else if (j.kind === 'wire' || j.kind === 'hedgehog' || !g.pathfinder.passable(j.gx, j.gz)) {
      for (var e = 0; e < 8; e++) { var ax = j.gx + [0, 1, 0, -1, 1, 1, -1, -1][e], az = j.gz + [-1, 0, 1, 0, 1, -1, 1, -1][e]; if (!inGrid(ax, az) || !g.pathfinder.passable(ax, az)) continue; var d = hy(cellCenter(ax) - u.pos.x, cellCenter(az) - u.pos.z) + (e > 3 ? 0.7 : 0); if (d < bd) { bd = d; best = [ax, az]; } }
      if (best) { x = cellCenter(best[0]) + (j.x - cellCenter(best[0])) * 0.35; z = cellCenter(best[1]) + (j.z - cellCenter(best[1])) * 0.35; }
    }
    j.px = x; j.pz = z; if (hy(u.pos.x - x, u.pos.z - z) <= O.HAND) return true;
    var J = u._job122; u.orderMove(x, z, false, 'normal'); u._job122 = J;
    return u.state === 'move';
  };
  /** The section is one body: with a job further off than ALONG it goes with him, to a line short of the place. */
  O.along = function (g, u, j) {
    var M = u.squad ? u.squad.members.filter(function (v) { return v !== u && foot(v) && !v._job122; }) : []; if (!M.length) return 0;
    var c = mid(M), d = hy(j.x - c.x, j.z - c.z); if (d <= O.ALONG) return 0;
    var k = (d - 4) / d, x = c.x + (j.x - c.x) * k, z = c.z + (j.z - c.z) * k, S = g._formationSlots(M.length, x, z, Math.atan2(j.x - c.x, j.z - c.z), 'line', true), n = 0;
    M.forEach(function (v) { var b = -1, bd = 1e9; S.forEach(function (s, i) { if (!s) return; var q = hy(s.x - v.pos.x, s.z - v.pos.z); if (q < bd) { bd = q; b = i; } }); var s = S[b]; S[b] = null; if (O.tell(g, v, s.x, s.z, 'normal')) { v._pendingCover = true; n++; } });
    return n;
  };
  /** One step of a man who has such work (`Unit.update`). */
  O.step = function (u, dt) {
    var J = u._job122, j = J && J[0], g = u.game; if (!j) { u._job122 = null; return; } if (!up(u) || u.embarkedIn) return;
    if (hy(u.pos.x - j.px, u.pos.z - j.pz) > O.HAND) {
      if (!u.path.length && g.time >= j.next) { if (j.tries > 8 || !O.go(g, u, j) && j.tries > 4) { J.shift(); g.ui.toast('The engineer cannot get there', 'bad'); if (J.length) { O.go(g, u, J[0]); O.along(g, u, J[0]); } else u._job122 = null; } }
      return;
    }
    if (u.path.length) { u.path = []; } if (u.state === 'move') { u.state = 'idle'; u.explicit = false; u.anchor.copy(u.pos); }
    if ((u.suppression || 0) > O.CALM || u.suppState === 'Pinned') return;                 // heads down: the work waits
    if (j.kind === 'satchel' && !j.warn) { j.warn = 1; O.away(g, j.wall || j, u.team, g.time + j.left + O.FUSE, u); }      // the others leave while he works: they run at 2 m/s in the grass
    u._work122 = g.time + 0.3; u.target = null; u.targetFace = Math.atan2((j.wall ? cellCenter(j.wall.ix) : j.x) - u.pos.x, (j.wall ? cellCenter(j.wall.iz) : j.z) - u.pos.z); u.posture = 'normal';
    j.left -= dt; if (j.left > 0) return;
    J.shift(); O.done(g, u, j); if (J.length) { O.go(g, u, J[0]); O.along(g, u, J[0]); } else { u._job122 = null; if (!u.path.length) u.anchor.copy(u.pos); }
  };
  O.done = function (g, u, j) {
    var key = O.KEY[j.kind]; if (!(u[key] > 0)) return;
    if (j.kind === 'wire' || j.kind === 'hedgehog') { if (!g.obstacles.add(j.gx, j.gz, j.kind)) { g.ui.toast('Something is in the way there'); return; } u[key]--; g.sfx.place(); return; }
    u[key]--; g.sfx.place();
    if (j.kind === 'mine') { g._layMine(j.x, j.z, u.team, false); return; }
    // the charge: the fuse burns, and everybody of ours near it runs
    var at = j.wall ? { x: j.wall.x, z: j.wall.z } : { x: j.x, z: j.z };
    if (j.wall) (g._blow122 = g._blow122 || []).push({ q: j.wall, t: g.time + O.FUSE, by: u, map: g.mapDef });
    else { g._layMine(j.x, j.z, u.team, true); g.mines[g.mines.length - 1].fuse = O.FUSE; }
    g.ui.toast('Fire in the hole! ' + O.FUSE + ' seconds'); O.away(g, at, u.team, g.time + O.FUSE);
  };
  /** Away from a charge: each to the nearest ground RUN u off it, behind something if there is anything; and back when it has gone off. */
  O.away = function (g, at, team, t, not) {
    var taken = {}, PF = g.pathfinder;
    g.units.forEach(function (u) {
      if (u === not || !foot(u) || u.team !== team || u._ran122 && u.path.length || hy(u.pos.x - at.x, u.pos.z - at.z) > O.CLEAR) return;
      if (u._inRoom && u._inRoom() && hy(u.pos.x - at.x, u.pos.z - at.z) > 3) return;      // a wall between
      var a0 = Math.atan2(u.pos.x - at.x, u.pos.z - at.z), best = null, bs = 1e9;
      for (var i = 0; i < 24; i++) for (var r = O.RUN; r <= O.RUN + 4; r += 2) {
        var a = a0 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.17, x = worldToCell(at.x + Math.sin(a) * r), z = worldToCell(at.z + Math.cos(a) * r), k = z * GRID + x; if (!inGrid(x, z) || !PF.passable(x, z) || taken[k]) continue;
        var s = hy(cellCenter(x) - u.pos.x, cellCenter(z) - u.pos.z) - g._coverAtCell(x, z) * 6; if (s < bs) { bs = s; best = { x: x, z: z, k: k }; }
      }
      if (!best) return; taken[best.k] = 1; var b = { x: u.pos.x, z: u.pos.z, post: u.posture, face: u.targetFace, t: t + 1.5, at: at };
      if (O.tell(g, u, cellCenter(best.x), cellCenter(best.z), 'fast')) { u._ran122 = b; (g._rans122 = g._rans122 || []).push(u); }
    });
  };
  /** An order of his section's own, not the player's: it takes nothing from the one he gave, and is not refused for the fire on the way. */
  O.tell = function (g, u, x, z, mode) {
    var was = g._aiOrders, J = u._job122; g._aiOrders = true; u._noFear122 = true; u.hold = false;
    try { u.orderMove(x, z, false, mode); } finally { g._aiOrders = was; u._noFear122 = false; u._job122 = J; }
    if (u.path.length) u.explicit = true; return u.path.length > 0;
  };
  /** Something else has been ordered (`Game._markPlayerOrder`): the work, the falling back, the looking for a line are off. */
  O.drop = function (u) { u._job122 = null; u._tube122 = null; u._mvFree122 = 0; u._fall122 = null; u._look122 = null; u._ran122 = null; u._dig122 = 0; };
  /** …before the new one runs: whoever is selected (`playerOrdersInstall`). Another leg of the same march (Shift) does not end the wait for the first. */
  O.fresh = function (g, name, args) { var leg = name === 'commandMove' && args && args[2]; g.selection.forEach(function (u) { O.drop(u); if (!leg) u._wait122 = null; }); };

  // ---- back, together -----------------------------------------------------------------
  /** Retreat (`commandRetreat`). */
  O.back = function (g) {
    var sel = g._liveSel().filter(function (u) { return up(u) && !u.embarkedIn; }), by = new Map(), n = 0, far = 0, no = 0, who = null;
    sel.forEach(function (u) { if (u.garrison) g._exitBuilding(u); });
    sel.forEach(function (u) { var k = foot(u) && u.squad ? u.squad : u; if (!by.has(k)) by.set(k, []); by.get(k).push(u); });
    by.forEach(function (M) { var d = O.fall(g, M); if (d > 0) { n++; far = Math.max(far, d); who = who || M; } else no++; });
    g.sfx.order(); if (n) g.ui.toast((n === 1 ? name(who) + ' falls back ' : n + ' units fall back ') + Math.round(far * METERS_PER_UNIT / 10) * 10 + ' m'); else if (no) g.ui.toast('No way back from here', 'bad');
    return n;
  };
  /** One section, or one gun or vehicle. Returns how far it goes, 0: nowhere to go. */
  O.fall = function (g, M) {
    var c = mid(M), L = g._foesKnown119(M[0].team, c.x, c.z, O.FOES, O.FOES_S, 24); if (!L.length) L = g._foesKnown119(M[0].team, c.x, c.z, 600, 900, 6);      // nobody near: away from whoever was seen last
    var p = O.rear(g, M, c, L); if (!p) return 0;
    var F = L.length ? { x: 0, z: 0 } : { x: c.x + (c.x - p.x), z: c.z + (c.z - p.z) }; if (L.length) L.forEach(function (f) { F.x += f.x / L.length; F.z += f.z / L.length; });
    var ang = Math.atan2(p.x - c.x, p.z - c.z), look = Math.atan2(F.x - p.x, F.z - p.z), S = M.length > 1 ? p.nest.slice() : [{ x: p.x, z: p.z }], one = M.length < 4 || M[0].def.vehicle;
    // who is firing, or carries the machine gun, or stands nearest to the enemy, goes last
    var Q = M.map(function (u) { return { u: u, s: (u.target ? 2 : 0) + (u.def.kind === 'hmg' || /bar$|bren|mg34|mg42|dp27|lmg/i.test(u.type || '') ? 3 : 0) - hy(u.pos.x - F.x, u.pos.z - F.z) * 0.1 }; }).sort(function (a, b) { return a.s - b.s; }).map(function (q) { return q.u; });
    var seen = L.length && M.some(function (u) { return L.some(function (f) { return f.o && f.o.alive && g.hasLOS(f.o, u); }); }), h = one || !seen ? M.length : Math.ceil(M.length / 2);
    var run = { A: Q.slice(0, h), B: Q.slice(h), S: S, look: look, t: g.time, ph: 0, map: g.mapDef, F: F };
    if (M[0].squad) M[0].squad.moveGoal = null;
    M.forEach(function (u) { u._fall122 = run; u.queue = []; u._ccResume = null; u._ccMoveAt = null; u._assault = null; u._route = null; u._enterTarget = null; u.groundAtk = null; });
    if (seen) O.screen(g, M, F);
    O.part(g, run, run.A); if (run.B.length) (g._falls122 = g._falls122 || []).push(run); return hy(p.x - c.x, p.z - c.z);
  };
  /** Those men to their places in the new line, nearest place first. */
  O.part = function (g, run, M) {
    M.forEach(function (u) {
      if (!up(u) || u._fall122 !== run) return; var best = -1, bd = 1e9; run.S.forEach(function (s, i) { if (!s) return; var d = hy(s.x - u.pos.x, s.z - u.pos.z); if (d < bd) { bd = d; best = i; } }); if (best < 0) return;
      var s = run.S[best]; run.S[best] = null; O.tell(g, u, s.x, s.z, u.def.vehicle || u.def.towed ? 'normal' : 'fast'); if (run.B.length === 0 || run.ph) u._fall122 = null;
      if (!u.def.vehicle && !u.def.towed) { u._pendingCover = true; u._ccArrive = { posture: 'defend', face: run.look, ambushR: 0, x: u.anchor.x, z: u.anchor.z }; }
    });
  };
  /** Where to: FAR u from here, away from the enemies known, out of their sight, behind something, and not past others. */
  O.rear = function (g, M, c, L) {
    var ax = 0, az = 0, T = M[0].team, PF = g.pathfinder, best = null, bs = -1e9, C = []; L.forEach(function (f) { var dx = c.x - f.x, dz = c.z - f.z, d = hy(dx, dz) || 1, w = 1 / Math.max(8, d); ax += dx / d * w; az += dz / d * w; });
    if (hy(ax, az) < 1e-4) { var bd = 1e9; (g.flags || []).forEach(function (f) { if ((f.team || f.owner || 0) === T) return; var d = hy(f.pos.x - c.x, f.pos.z - c.z); if (d < bd) { bd = d; ax = c.x - f.pos.x; az = c.z - f.pos.z; } }); }
    if (hy(ax, az) < 1e-4) { ax = -Math.sin(M[0].face || 0); az = -Math.cos(M[0].face || 0); }
    var a0 = Math.atan2(ax, az), big = M[0].def.vehicle || M[0].def.towed, near = L.slice().sort(function (p, q) { return p.d2 - q.d2; }).slice(0, 6);
    for (var i = 0; i <= 14; i++) for (var r = O.FAR[0]; r <= O.FAR[1]; r += 2.5) {
      var a = a0 + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.17, x = worldToCell(c.x + Math.sin(a) * r), z = worldToCell(c.z + Math.cos(a) * r); if (!inGrid(x, z) || x < 3 || z < 3 || x > GRID - 4 || z > GRID - 4 || !PF.passable(x, z)) continue;
      var wx = cellCenter(x), wz = cellCenter(z), y = g.terrain.heightAt(wx, wz) + (big ? 0.5 : 0.3), hid = 0, cov = 0, n = 0, close = 0;
      for (var k = 0; k < near.length; k++) { var f = near[k]; if (!g.sightClear(f.x, f.y, f.z, wx, y, wz, null, false)) hid++; if (hy(f.x - wx, f.z - wz) < Math.sqrt(f.d2) + 6) close++; }
      if (!big) for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) { if (!inGrid(x + dx, z + dz)) continue; n++; cov += g._coverAtCell(x + dx, z + dz); }
      C.push({ x: wx, z: wz, s: (near.length ? hid / near.length * 3 : 0) + (n ? cov / n * 2.5 : 0) - close * 0.6 - Math.abs(a - a0) * 0.35 - Math.abs(r - 16) * 0.04 });
    }
    C.sort(function (p, q) { return q.s - p.s; }); var T3 = [];
    for (i = 0; i < C.length && T3.length < 4; i++) if (!T3.some(function (t) { return hy(t.x - C[i].x, t.z - C[i].z) < 5; })) T3.push(C[i]);      // four places apart from each other, not four cells of one
    for (i = 0; i < T3.length; i++) {
      var P = O.way(g, M[0], T3[i]), d = hy(T3[i].x - c.x, T3[i].z - c.z); if (P > d * 2.2 + 8) continue; var N = M.length > 1 ? O.nest(g, M.length, T3[i], near) : null; if (M.length > 1 && !N) continue;
      var s2 = T3[i].s - Math.max(0, P / d - 1.15) + (N ? N.hid * 3 : 0); if (s2 > bs) { bs = s2; best = T3[i]; best.nest = N; }
    }
    return best;
  };
  /** Places for n men round `p`: a cell each, out of sight of the enemies `L` first, then behind something, then near the middle. `hid`: the share of them nobody sees. */
  O.nest = function (g, n, p, L) {
    var px = worldToCell(p.x), pz = worldToCell(p.z), R = 5, C = [], out = [], h = 0, S = g.structures;
    for (var z = -R; z <= R; z++) for (var x = -R; x <= R; x++) {
      var gx = px + x, gz = pz + z, d = hy(x, z); if (d > R + 0.3 || !inGrid(gx, gz) || !g.pathfinder.passable(gx, gz)) continue; var wx = cellCenter(gx), wz = cellCenter(gz), y = g.terrain.heightAt(wx, wz) + 0.3, k = 0;
      for (var i = 0; i < L.length; i++) if (!g.sightClear(L[i].x, L[i].y, L[i].z, wx, y, wz, null, false)) k++;
      C.push({ x: wx, z: wz, h: L.length ? k / L.length : 1, s: (L.length ? k / L.length * 4 : 0) + g._coverAtCell(gx, gz) * 2 - d * 0.16 });
    }
    if (C.length < n) return null; C.sort(function (a, b) { return b.s - a.s; }); for (i = 0; i < n; i++) { out.push({ x: C[i].x, z: C[i].z }); h += C[i].h; } out.hid = h / n; return out;
  };
  /** Scatter (`commandScatter`): out of the beaten zone, SPREAD u and more from the next man, each behind the nearest thing there is. */
  O.scatter = function (g) {
    var M = g._liveSel().filter(function (u) { return up(u) && !u.embarkedIn; }); if (!M.length) return 0; var c = mid(M), T = [], n = 0;
    M.slice().sort(function (a, b) { return hy(b.pos.x - c.x, b.pos.z - c.z) - hy(a.pos.x - c.x, a.pos.z - c.z) || a.id - b.id; }).forEach(function (u) {
      var gx = cx(u), gz = cz(u), best = null, bs = -1e9, gap = u.def.vehicle ? O.SPREAD * 1.7 : O.SPREAD;
      for (var z = -7; z <= 7; z++) for (var x = -7; x <= 7; x++) {
        var d = hy(x, z) * TILE; if (d > 10 || !inGrid(gx + x, gz + z) || !g.pathfinder.passable(gx + x, gz + z)) continue; var wx = cellCenter(gx + x), wz = cellCenter(gz + z), m = 1e9; T.forEach(function (t) { m = Math.min(m, hy(t.x - wx, t.z - wz)); });
        var s = Math.min(m, gap) * 1.2 + (u.def.vehicle ? 0 : g._coverAtCell(gx + x, gz + z) * 2.5) - d * 0.3 + hy(wx - c.x, wz - c.z) * 0.1; if (s > bs) { bs = s; best = { x: wx, z: wz }; }
      }
      if (!best) return; T.push(best); if (hy(best.x - u.pos.x, best.z - u.pos.z) < 1) return; if (O.tell(g, u, best.x, best.z, u.def.vehicle || u.def.towed ? 'normal' : 'fast')) { n++; if (foot(u)) u._pendingCover = true; }
    });
    g.sfx.order(); g.ui.toast('Scatter: ' + O.SPREAD * METERS_PER_UNIT + ' m between men'); return M.length;
  };
  /** The length of his way there; Infinity: none. */
  O.way = function (g, u, p) {
    var was = u.path, i = u.pathIdx, pt = u._pathPartial, st = u.state, L = 0, x = u.pos.x, z = u.pos.z; u._setPathTo(p.x, p.z); if (!u.path.length || u._pathPartial) L = Infinity; else u.path.forEach(function (w) { L += hy(w.x - x, w.z - z); x = w.x; z = w.z; });
    u.path = was; u.pathIdx = i; u._pathPartial = pt; u.state = st; return L;
  };
  /** Smoke between them and the enemy: two men who have some, side by side. */
  O.screen = function (g, M, F) {
    var H = M.filter(function (u) { return u.smokeAmmo > 0 && !u.def.towed; }).sort(function (a, b) { return hy(a.pos.x - F.x, a.pos.z - F.z) - hy(b.pos.x - F.x, b.pos.z - F.z); }).slice(0, 2);
    H.forEach(function (u, i) {
      var dx = F.x - u.pos.x, dz = F.z - u.pos.z, d = hy(dx, dz) || 1, r = Math.min(u.def.vehicle ? 8 : u._smokeReach(), d * 0.45), s = H.length > 1 ? (i ? 1 : -1) * 1.6 : 0;
      u.smokeAmmo--; g.projectiles.fireSmoke(u, u.pos.x + dx / d * r - dz / d * s, u.pos.z + dz / d * r + dx / d * s);
    });
    return H.length;
  };

  // ---- on, as soon as he dares -----------------------------------------------------------
  /** The player's Move is refused because that ground is swept (`Unit.orderMove`): he keeps it, fires from where he is, and goes when the fire slackens. */
  O.later = function (u, why, x, z, mode) {
    var g = u.game, w = u._wait122, l = { x: x, z: z, mode: mode || 'normal' }; if (why !== 'fire on that ground' || !foot(u)) { u._wait122 = null; return; }
    if (w) { w.legs.push(l); return; } u._wait122 = { legs: [l], t: g.time, next: g.time + 3 + (u.id % 4) * 0.5 }; (g._waits122 = g._waits122 || []).push(u);
  };
  O.dare = function (g, u) {
    var w = u._wait122, now = g.time; if (!w || !up(u) || now < w.t) { u._wait122 = null; return false; } if (now < w.next) return true; w.next = now + 2;
    if (now - w.t > O.GIVE) { u._wait122 = null; if (!(now - (g._gave122 || -99) < 20)) { g._gave122 = now; g.ui.toast(name([u]) + ': no way across there under this fire', 'bad'); } return false; }
    if ((u.suppression || 0) > O.CALM || u.suppState === 'Pinned' || u._cc && u._cc().rank >= 3) return true;
    var l = w.legs[0]; if (u._refuseReason(l.x, l.z, l.mode)) return true;
    u._wait122 = null; if (!O.tell(g, u, l.x, l.z, l.mode)) return false; u._ccMoveAt = { x: u.anchor.x, z: u.anchor.z };
    u.queue = w.legs.slice(1).map(function (q) { return { x: q.x, z: q.z, mode: q.mode, act: 'move' }; }); return false;
  };

  // ---- on, although there is somebody ---------------------------------------------------
  /** A man on the player's Move who has stopped to fight (`Unit.think`, `_ccResume`): when it is his turn he goes on. */
  O.onward = function (u) {
    if (!O.turn(u)) return false; var r = u._ccResume, now = u.game.time;
    if (u._refuseReason(r.x, r.z, 'normal')) { u._ccStop122 = now - O.SHOOT + 4; return false; }      // not over that ground, not now: he fires on, and is asked again
    u._mvFree122 = now + O.BOUND; u.target = null; u._noFear122 = true; try { u._afterCombat(); } finally { u._noFear122 = false; } return true;
  };
  /** Is it his half's turn to go on? */
  O.turn = function (u) {
    var g = u.game, s = u.squad, now = g.time; if ((u.suppression || 0) > O.CALM || u.suppState === 'Pinned' || u._cc && u._cc().rank >= 3) return false;
    if (now - (u._ccStop122 || 0) < O.SHOOT) return false;
    if (s && s.members.length > 3) {
      var A = s.members.filter(foot), i = A.indexOf(u), half = i < A.length / 2 ? 0 : 1, ph = Math.floor((now + (s.id || 0) * 1.7) / O.BOUND) % 2, fire = 0; if (half !== ph) return false;
      A.forEach(function (v, k) { if ((k < A.length / 2 ? 0 : 1) !== half && v.target && v.state === 'attack') fire++; }); if (!fire && u.target && hy(u.target.pos.x - u.pos.x, u.target.pos.z - u.pos.z) < 14) return false;      // nobody covers him, and the enemy is close
    }
    return true;
  };

  // ---- fire at a man he cannot see from here -----------------------------------------------
  /** After `commandAttack`: who cannot see the man goes where he can. Returns how many. */
  /** A mortar (or a howitzer on the field) told to fire at a man. Its own rule lets go of a man whom nobody on the side reports, which is so from two hundred metres or so on: told "Fire" at 400 m it said nothing and
   *  fired nothing (.claude/wip122/main/od, od4). The player sees where he is: it fires at the place, at the man himself while he is reported, and TUBE seconds longer when he drops out of sight. True: the order is given. */
  O.tube = function (g, u, foe) {
    u._tube122 = { foe: foe, x: foe.pos.x, z: foe.pos.z, t: g.time }; if ((g._tubes122 = g._tubes122 || []).indexOf(u) < 0) g._tubes122.push(u);
    if (u._teamSeesMortarTarget(foe)) return false; u.orderAttackGround(foe.pos.x, foe.pos.z); if (!u.groundAtk) u._tube122 = null; return true;      // refused (own troops there): said, and that is that
  };
  O.tubes = function (g) {
    var now = g.time; g._tubes122 = g._tubes122.filter(function (u) {
      var q = u._tube122; if (!q || !up(u)) return false; var f = q.foe, at = u.groundAtk && hy(u.groundAtk.x - q.x, u.groundAtk.z - q.z) < 0.5, end = function () { if (at) { u.groundAtk = null; u.state = 'idle'; } u.explicit = false; u._tube122 = null; return false; };
      if (!f.alive || f.downed || f.surrendered) return end();
      if (u._teamSeesMortarTarget(f)) { q.x = f.pos.x; q.z = f.pos.z; q.t = now; if (u.target !== f) u.orderAttack(f, true); return true; }
      if (now - q.t > O.TUBE) { g.ui.toast(name([u]) + ': nobody to be seen there any more, ceases fire'); return end(); }
      if (!at && u.target && u.target !== f) return end(); if (!at && !u._friendlyNearPoint(q.x, q.z, u._dangerClose())) u.orderAttackGround(q.x, q.z); return true;      // our men there now: it waits, and says it once
    });
  };
  O.seek = function (g, foe) {
    var n = 0, taken = {}; g._liveSel().forEach(function (u) {
      if (!foot(u) || u.def.kind === 'mortar' || u._inRoom && u._inRoom() || u.target !== foe || hy(u.pos.x - foe.pos.x, u.pos.z - foe.pos.z) > (u.def.rng || 0) * 1.05 || g.hasLOS(u, foe)) return;
      var c = O.spot(g, u, foe, taken); if (!c) return; taken[c.k] = 1; u.orderMove(c.x, c.z, false, 'normal'); if (u.state !== 'move' || !u.path.length) { u.orderAttack(foe, true); return; }
      u._look122 = { foe: foe, t: g.time }; (g._looks122 = g._looks122 || []).push(u); n++;
    });
    return n;
  };
  O.spot = function (g, u, foe, taken) {
    var gx = cx(u), gz = cz(u), R = O.SHIFT, C = [], S = g.structures, rng = u.def.rng || 0, ty = foe.pos.y + (foe.def.vehicle ? 0.45 : MARK_H * g._losPostureF(foe, true) * (foe._eyeStat ? foe._eyeStat() : 1)), ey = EYE_H * LOS_POSTURE.low * (u._eyeStat ? u._eyeStat() : 1), D = hy(u.pos.x - foe.pos.x, u.pos.z - foe.pos.z);
    for (var z = gz - R; z <= gz + R; z++) for (var x = gx - R; x <= gx + R; x++) {
      if (!inGrid(x, z) || !g.pathfinder.passable(x, z) || taken[z * GRID + x] || S && S.any && S.has(x, z) && S.insideAt(x, z, 0) >= 0.5) continue;
      var wx = cellCenter(x), wz = cellCenter(z), d = hy(wx - u.pos.x, wz - u.pos.z), dt = hy(wx - foe.pos.x, wz - foe.pos.z); if (d > R * TILE || dt > rng * 0.97 || dt < 5) continue;
      C.push({ x: wx, z: wz, k: z * GRID + x, s: g._coverAtCell(x, z) * 3 - d * 0.3 - Math.max(0, D - dt) * 0.06 });
    }
    C.sort(function (a, b) { return b.s - a.s || a.k - b.k; });
    for (var i = 0; i < C.length && i < 170; i++) { var c = C[i]; if (g.sightClear(c.x, g.terrain.heightAt(c.x, c.z) + ey, c.z, foe.pos.x, ty, foe.pos.z, null, false) && !u._refuseReason(c.x, c.z, 'normal')) return c; }
    return null;
  };

  // ---- twice a second -------------------------------------------------------------------
  O.tick = function (g) {
    var now = g.time, was; if (O._t !== undefined && now - O._t < 0.5 && now >= O._t) return; O._t = now;
    if (g._tubes122 && g._tubes122.length) O.tubes(g);      // mortars told to fire at a man
    // the second half of a section falling back
    if (g._falls122 && g._falls122.length) g._falls122 = g._falls122.filter(function (r) {
      if (r.map !== g.mapDef || !r.B.some(function (u) { return up(u) && u._fall122 === r; })) return false;
      var A = r.A.filter(function (u) { return up(u) && u._fall122 === r; }), home = A.filter(function (u) { return !u.path.length; }).length;
      if (now - r.t < 3 || home < A.length * 0.7 && now - r.t < O.COVER) return true;
      r.ph = 1; A.forEach(function (u) { u._fall122 = null; }); O.part(g, r, r.B); return false;
    });
    // a carrier somebody is on his way to: it stays until they are in, unless the player sends it off
    if (g._lifts122 && g._lifts122.length) g._lifts122 = g._lifts122.filter(function (l) {
      var t = l.t; if (!up(t) || t.explicit || now < l.at || now - l.at > 120 || !g.units.some(function (u) { return u._boardTarget === t && up(u); })) return false;
      if (t.path.length) { t.path = []; t.state = 'idle'; t.anchor.copy(t.pos); } return true;
    });
    // who waits for the fire to slacken; who has a hole to dig when he is there
    if (g._waits122 && g._waits122.length) g._waits122 = g._waits122.filter(function (u) { return O.dare(g, u); });
    if (g._digs122 && g._digs122.length) g._digs122 = g._digs122.filter(function (u) {
      if (!u._dig122 || !up(u) || now < u._dig122 || now - u._dig122 > 90) return false; if (u.path.length || u.target) return true; u._dig122 = 0; if (u.digT < 0 && !u.dugin) u.orderDigIn(); return false;
    });
    // a wall blown
    if (g._blow122 && g._blow122.length) g._blow122 = g._blow122.filter(function (b) {
      if (b.map !== g.mapDef) return false; if (now < b.t) return true;
      var made = g._blow117(b.q, b.by); if (g.ui && b.by && b.by.team === g.playerTeam) g.ui.toast(made ? 'The wall is open' : 'The charge did not open the wall', made ? undefined : 'bad'); return false;
    });
    // who ran from a charge: back to his place
    if (g._rans122 && g._rans122.length) g._rans122 = g._rans122.filter(function (u) {
      var b = u._ran122; if (!b || !up(u) || now < b.t - 60) { u._ran122 = null; return false; } if (now < b.t) return true; u._ran122 = null;
      if (hy(u.pos.x - b.x, u.pos.z - b.z) > 1.5 && O.tell(g, u, b.x, b.z, 'normal') && b.post && b.post !== 'normal' && b.post !== 'prone') { u._pendingCover = true; if (b.post === 'defend') u._ccArrive = { posture: 'defend', face: b.face, ambushR: 0, x: b.x, z: b.z }; } return false;
    });
    // who went to see a man: he is there
    if (g._looks122 && g._looks122.length) g._looks122 = g._looks122.filter(function (u) {
      var l = u._look122; if (!l || !up(u) || now - l.t > 45 || now < l.t) { u._look122 = null; return false; } if (!l.foe.alive || l.foe.downed) { u._look122 = null; return false; }
      if (u.path.length && !g.hasLOS(u, l.foe)) return true; u._look122 = null; was = g._aiOrders; g._aiOrders = true; try { u.orderAttack(l.foe, true); } finally { g._aiOrders = was; } u.explicit = true; return false;
    });
  };
})();
