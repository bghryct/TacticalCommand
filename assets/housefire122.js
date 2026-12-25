/* =============================================================================
 * THE POINTER ON A HOUSE, AND FIRE AT IT (round 122, 25 Dec 2026, main): the player's side only.  `game.housePick122`, `game.houseFire122`
 * =============================================================================
 * WHAT WAS WRONG.
 *   The pointer. A click was the GROUND under the pointer, and the ground under a wall or a roof is behind the house: the usual camera looks down at 39 degrees, so a window on the
 *   second storey stood for a point 9 m behind the wall, one on the third for 13 m, a roof for 16. "Enter building", "Clear building", Move and Fire went to the next house or the
 *   yard. Now the house under the pointer is the house the player sees there (`pick`): its wall, on that storey and that side, or its roof.
 *   Fire at a house. The order was "beat this patch of ground": refused for every man with a comrade within 13 m of it (across a narrow street: all of them), tanks and guns laid on
 *   the foot of the ground-floor wall whatever storey was meant, men with no line to it firing into the corner beside them.
 *
 * WHAT IT DOES (`order`, then `update` for every man and gun).
 *   · The target is the opening pointed at (or that piece of wall, where there is none), and the openings beside it.
 *   · Rifles and machine guns: three rounds in five at that opening, the rest at the others they can see from where they are and at those fire was seen from. A round is held only if
 *     one of ours is in its way (`Buildings122.clearTo`), not because one of ours is near the house.
 *   · Tanks and guns: high explosive into the opening pointed at, twice, then into the others in turn; a wall without one is shelled where it was pointed at, until it is down. The
 *     machine gun beside the gun keeps the windows shut in between. Rockets and flame go where they are pointed.
 *   · Mortars and howitzers: on the roof of that house.
 *   · Who has no line to any opening of it holds his fire; men in a house go to a window that looks that way, men in the street to a place near by from which they can see it.
 * The computer's own men never come here.
 *
 * Test: tools/test_round122_housefire.js. In the game: tools/probe_housefire122.js.
 * ========================================================================== */
(function () {
  'use strict';
  var F = window.HouseFire122 = {
    SHARE: 0.6,         // of a man's rounds those for the opening pointed at
    BESIDE: 6,          // u (24 m): openings of the same front no further from it than this are fired at as well
    TRY: 16,            // so many of them, nearest first, are looked at for a clear line
    KEEP: 8,            // …and so many kept
    LOOK: 4,            // s: how long that is remembered
    FIRST: 2,           // shells for the opening pointed at before the others get theirs
    ALONG: 1.2,         // u (5 m): a click on a wall is for an opening no further from it than this
    SHIFT: 7,           // cells: how far a man in the open goes for a line to it
    HOT: 20,            // s: an opening fire was seen from
    FAR: 420,           // u: how far the pointer looks
  };
  var DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0], SMALL = { rifle: 1, hmg: 1, officer: 1, engineer: 1, sniper: 1, apc: 1 }, LAID = { tank: 1, atgun: 1 }, HAND = { rocket: 1, flame: 1, flametank: 1 };
  var B = function () { return window.Buildings122; };
  var hy = function (a, b) { return Math.sqrt(a * a + b * b); };
  var cellX = function (u) { return worldToCell(u.pos.x); }, cellZ = function (u) { return worldToCell(u.pos.z); };

  // ---- the pointer --------------------------------------------------------------
  /** The house under the screen point (sx, sy), or null: { id, gx, gz (its cell there), L, e (the side of the wall; -1: roof or floor), x, y, z (the place), fx, fz (in front of it) }.
   *  A house of the old kind (one piece): { bldg, x, z }. */
  F.pick = function (g, sx, sy) {
    if (g.housePick122 !== true || !g.camera || !(sx >= 0)) return null;
    var r = F._ray || (F._ray = new THREE.Raycaster()), n = F._ndc || (F._ndc = new THREE.Vector2());
    n.set(sx / window.innerWidth * 2 - 1, 1 - sy / window.innerHeight * 2); r.setFromCamera(n, g.camera);
    return F.cast(g, r.ray.origin, r.ray.direction);
  };
  /** …along the line from `o` in direction `d` (a unit vector): cell by cell, the walls between them, then the roofs and floors in them, until it is under the ground. */
  F.cast = function (g, o, d) {
    var S = g.structures, on = !!(S && S.any && window.Buildings122), OB = g.obstacles, K = window.Structures, FH = K ? K.FLOOR_H : 1, sc = K ? K.S : 1;
    var x = worldToCell(o.x), z = worldToCell(o.z), stx = d.x > 0 ? 1 : -1, stz = d.z > 0 ? 1 : -1, ax = Math.abs(d.x) < 1e-9 ? 1e-9 * stx : d.x, az = Math.abs(d.z) < 1e-9 ? 1e-9 * stz : d.z;
    var edgeX = function (c) { return (cellCenter(c) + stx * TILE / 2 - o.x) / ax; }, edgeZ = function (c) { return (cellCenter(c) + stz * TILE / 2 - o.z) / az; };
    var t = 0, tx = edgeX(x), tz = edgeZ(z), px = -9, pz = -9, was = 0, gap = null;
    for (var k = 0; k < 900 && t < F.FAR; k++) {
      var t1 = Math.min(tx, tz), y0 = o.y + d.y * t, y1 = o.y + d.y * t1, inn = inGrid(x, z);
      if (inn && on && (S.has(x, z) || was)) {
        var id = S.has(x, z) ? B()._hid(g, x, z) : 0;
        // the wall it comes through
        if (px >= 0 && inGrid(px, pz)) {
          var e = x > px ? 1 : x < px ? 3 : z > pz ? 2 : 0, wb = S.wallBase(px, pz, e), L = Math.floor((y0 - wb) / FH), m = L >= 0 ? S.wallMat(px, pz, L, e) : L === -1 ? S.wallMat(px, pz, L = 0, e) : 0;
          var own = id || was; if (id && was && id !== was && S._roofL(px, pz) >= L && L <= S._roofL(px, pz) && !S.wallMat(px, pz, L, e)) own = was;
          var ox = o.x + d.x * t, oz = o.z + d.z * t, bits = m && S.wallHole ? S.wallHole[S.li(px, pz, L) * 4 + e] : 0;      // a hole, a top shot away: one sees past it, as it is drawn
          if (m && own) {
            var out = own === id, thru = S.wallKind(px, pz, L, e) === K.K_RUBBLE ? y0 > wb + L * FH + 0.62 * sc : !!(bits && bits & (1 << S._holeBit(px, pz, e, wb + L * FH, ox, y0, oz)));      // `out`: seen from outside, from the cell before
            var w = { id: own, gx: out ? x : px, gz: out ? z : pz, L: L, e: out ? (e + 2) % 4 : e, x: ox, y: y0, z: oz, fx: out ? cellCenter(px) : cellCenter(x), fz: out ? cellCenter(pz) : cellCenter(z) };
            if (!thru) return w; if (out && !gap) gap = w;            // where its window was: `opening` still finds it
          }
        }
        if (id) {
          var top = S._roofL(x, z), ry = S.floorY(x, z, top) + FH, rm = S.roofMat(x, z, top), hit = null, hl = top;
          if (rm && y0 > ry - 0.02) { var rt = F.onRoof(o, d, t, t1, ry, S.roofK[S.li(x, z, top)], F.rise(K, rm), sc, cellCenter(x), cellCenter(z)); if (rt != null) hit = o.y + d.y * rt; }
          if (hit == null) for (var q = top; q > 0; q--) { var fy = S.floorY(x, z, q); if (S.floorMat(x, z, q) && y0 >= fy && y1 <= fy) { hit = fy; hl = q; break; } }
          if (hit == null && y1 <= S.floorY(x, z, 0) + 0.02) { hit = S.floorY(x, z, 0); hl = 0; }
          if (hit != null) { var tt = Math.abs(d.y) > 1e-6 ? Math.max(t, Math.min(t1, (hit - o.y) / d.y)) : t; return { id: id, gx: x, gz: z, L: hl, e: -1, x: o.x + d.x * tt, y: hit, z: o.z + d.z * tt, fx: cellCenter(x), fz: cellCenter(z), gap: gap && gap.id === id ? gap : null }; }
        }
        was = id;
      } else was = 0;
      if (inn) {
        var ob = OB && OB.buildingAt ? OB.buildingAt(x, z) : null;
        if (ob && y1 <= g.terrain.heightAt(cellCenter(x), cellCenter(z)) + (ob.height || 0)) return { bldg: ob, x: cellCenter(ob.gx), z: cellCenter(ob.gz), fx: cellCenter(ob.gx), fz: cellCenter(ob.gz) };
        if (y1 <= g.terrain.heightAt(o.x + d.x * t1, o.z + d.z * t1)) return null;               // the ground
      } else if (k > 4 && y1 < -40) return null;
      px = x; pz = z; t = t1; if (tx <= tz) { x += stx; tx = edgeX(x); } else { z += stz; tz = edgeZ(z); }
    }
    return null;
  };
  /** Where the line meets the roof of this cell as it is drawn (`emitRoof`: a slab, one slope from the eaves up, or the two of a ridge) between `t` and `t1`; null: it does not. */
  F.onRoof = function (o, d, t, t1, ry, rk, rise, sc, cx, cz) {
    var sh = rk & 7, up = function (q) { var u = o.x + d.x * q - cx, v = o.z + d.z * q - cz; return sh === 0 ? ry + 0.24 * sc : ry + 0.085 * sc + ((rk >> 3) + 0.5 - (sh === 5 ? Math.abs(v) : sh === 6 ? Math.abs(u) : DX[sh - 1] * u + DZ[sh - 1] * v) / TILE) * rise; };
    var mid = sh === 5 && Math.abs(d.z) > 1e-6 ? (cz - o.z) / d.z : sh === 6 && Math.abs(d.x) > 1e-6 ? (cx - o.x) / d.x : -1, A = [t]; if (mid > t && mid < t1) A.push(mid); A.push(t1);
    for (var i = 0, a = o.y + d.y * t - up(t); i < A.length; i++) { var b = o.y + d.y * A[i] - up(A[i]); if (b <= 0) return i === 0 || a <= 0 ? A[i] : A[i - 1] + (A[i] - A[i - 1]) * a / (a - b); a = b; }
    return null;
  };
  F.rise = function (K, m) { var M = K.MATS && K.MATS[m]; return M && M.rise !== undefined ? M.rise : K.ROOF_RISE; };
  /** The house a click meant whose ground point is (wx, wz): the game's own (`Input.groundPoint`), or nothing. An order that comes from elsewhere has no pointer. */
  F.under = function (g, wx, wz) {
    var p = g._ptr122; if (g.housePick122 !== true || !p || p.x !== wx || p.z !== wz) return null;
    if (p.h === undefined) p.h = F.pick(g, p.sx, p.sy);
    return p.h;
  };
  /** …and one the point lies in, if there was no pointer. */
  F.at = function (g, wx, wz) {
    var h = F.under(g, wx, wz), S = g.structures, x = worldToCell(wx), z = worldToCell(wz); if (h) return h;
    var id = S && S.any && window.Buildings122 && inGrid(x, z) ? B()._hid(g, x, z) : 0; if (!id) return null;
    return { id: id, gx: x, gz: z, L: 0, e: -1, x: wx, y: S.floorY(x, z, 0) + 0.4, z: wz, fx: wx, fz: wz };
  };

  // ---- its openings ---------------------------------------------------------------
  F.house = function (g, h) { var c = F._hs, S = g.structures, r; if (!c || c.S !== S || c.map !== g.mapDef) c = F._hs = { S: S, map: g.mapDef, m: {} }; r = c.m[h.id]; if (!r || g.time - r.t > 5 || g.time < r.t) { r = c.m[h.id] = { t: g.time, b: B()._house(g, h.gx, h.gz) }; r.P = B()._spots(g, r.b); } return r; };
  /** The opening pointed at: of that storey and side, no more than ALONG from the place; or what is left of one the pointer went through (a window whose wall is shot away above its sill). Null: a wall without one, or the roof. */
  F.opening = function (g, h) {
    if (!h || h.bldg) return null; var best = null, bd = F.ALONG; if (h.e < 0) { if (!h.gap) return null; h = h.gap; bd = 0.3; }
    F.house(g, h).P.forEach(function (p) { if (p.L !== h.L || p.e !== h.e) return; var d = hy(p.ox - h.x, p.oz - h.z); if (d < bd) { bd = d; best = p; } });
    return best;
  };
  F.name = function (p) { return p.key + ':' + p.e + ':' + Math.round(p.ox * 20) + ':' + Math.round(p.oz * 20); };
  /** Where his round for that point starts: his muzzle, out of his window if he stands at one. */
  F.from = function (g, u, x, y, z) {
    var s = g.projectiles._gunOrigin(u, x, z), e = F._e || (F._e = new THREE.Vector3()); e.set(x, y, z);
    if (!u.def.vehicle && !u.def.towed) g.projectiles._windowFire(u, null, s, e, true);
    return s;
  };
  /** Would a round of his get there: out of his own window, past every wall, bank and trunk, to the opening `p`? */
  F.line = function (g, u, x, y, z, nx, nz) {
    var S = g.structures, ex = x + nx * 0.06, ez = z + nz * 0.06, s = F.from(g, u, ex, y, ez);
    return !S.raySegment(s.x, s.y, s.z, ex, y, ez) && g.sightClear(s.x, s.y, s.z, ex, y, ez, null, true);
  };
  /** The openings of the house he can fire at from where he is, the one pointed at first. Looked at anew every LOOK s, or when he has moved. */
  F.sees = function (g, u, T, few) {
    var c = few ? null : u._hf122, now = g.time; if (c && c.T === T && now - c.t < F.LOOK && now >= c.t && hy(c.x - u.pos.x, c.z - u.pos.z) < 0.6 && c.L === (u.lvl | 0)) return c.P;
    var A = [], P = [], n = 0, rng = u.def.rng || 0, hot;
    F.house(g, T).P.forEach(function (p) {
      if (T.e >= 0 && p.e !== T.e) return;                  // the front he points at: a man at its corner does not beat the windows round it
      var dx = u.pos.x - p.ox, dz = u.pos.z - p.oz, l = hy(dx, dz) || 1, d = hy(p.ox - T.x, p.oz - T.z) + Math.abs(p.L - T.L) * 1.5; if ((DX[p.e] * dx + DZ[p.e] * dz) / l < 0.2 || l > rng || d > F.BESIDE && T.key) return;
      A.push({ p: p, d: T.key === F.name(p) ? -9 : d });
    });
    if (A.length > (few || F.KEEP)) { hot = F.hot(g, u, A.map(function (a) { return a.p; }), T.id); A.forEach(function (a) { if (hot.indexOf(a.p) >= 0) a.d -= F.BESIDE; }); }      // those he was seen firing from are looked at first
    A.sort(function (a, b) { return a.d - b.d; });
    for (var i = 0; i < A.length && n < (few || F.TRY) && P.length < (few ? 1 : F.KEEP); i++, n++) { var p = A[i].p; if (F.line(g, u, p.ox, p.oy, p.oz, DX[p.e], DZ[p.e])) P.push(p); }
    if (few) return P;                                      // only to show whether there is any
    u._hf122 = { T: T, t: now + (u.id || 0) % 7 * 0.1, x: u.pos.x, z: u.pos.z, L: u.lvl | 0, P: P, wall: T.wall ? F.line(g, u, T.x, T.y, T.z, DX[T.e], DZ[T.e]) : false };
    return P;
  };
  /** Those of `P` fire was seen from not long ago. */
  F.hot = function (g, u, P, id) {
    var out = [], now = g.time;
    for (var i = 0; i < g.units.length; i++) {
      var q = g.units[i]; if (!q.alive || q.downed || !q._winAp || q._winT == null || now - q._winT > F.HOT || !areHostile(q.team, u.team) || !B().inHouse(g, q, id)) continue;
      for (var j = 0; j < P.length; j++) if (P[j].L === (q.lvl | 0) && hy(P[j].ox - q._winAp.x, P[j].oz - q._winAp.z) < 0.35 && out.indexOf(P[j]) < 0) out.push(P[j]);
    }
    return out;
  };

  /** What is fired at: the opening `p`, or the piece of wall (or the roof) pointed at. */
  F.target = function (h, p) { return { id: h.id, gx: h.gx, gz: h.gz, L: p ? p.L : h.L, e: p ? p.e : h.e, x: p ? p.ox : h.x, y: p ? p.oy : h.y, z: p ? p.oz : h.z, key: p ? F.name(p) : null, wall: !p && h.e >= 0 }; };

  // ---- the order --------------------------------------------------------------------
  /** Fire (the menu, the order bar, Ctrl+click) at the point (wx, wz). False: no house there, the caller goes on as before. */
  F.order = function (g, wx, wz) {
    if (g.houseFire122 !== true || g.deployment || !window.Buildings122) return false;
    var h = F.at(g, wx, wz), sel = g._liveSel(); if (!h || h.bldg || !sel.length) return false;
    var p = F.opening(g, h), T = F.target(h, p);
    var tubes = sel.filter(function (u) { return u.def.kind === 'mortar'; }), n = 0, blind = [], near = 0, vis = 0;
    g.effects.marker(T.x, T.z, 0xffa040); g.sfx.order();
    sel.forEach(function (u) {
      var k = u.def.kind; if (tubes.length && g._bearerHolds && g._bearerHolds(u, tubes)) return;
      if (!SMALL[k] && !LAID[k] && !HAND[k]) { u.orderAttackGround(cellCenter(h.gx), cellCenter(h.gz)); if (u.groundAtk) n++; return; }       // mortars, howitzers, throwers: on that part of the house
      if ((LAID[k] || k === 'rocket') && F.close(g, u, T)) { near++; return; }
      F.give(g, u, T); n++;
      if (F.sees(g, u, T).length || u._hf122.wall) vis++; else if (hy(u.pos.x - T.x, u.pos.z - T.z) <= (u.def.rng || 0)) blind.push(u);
    });
    var moved = F.place(g, blind.filter(function (u) { return !u.def.vehicle && !u.def.towed && !u.garrison; }), T);
    var what = T.key ? (p.kind === 'door' ? 'the door' : 'the window') : T.wall ? 'the wall' : 'the house';
    if (near && !n) g.ui.toast('Own troops at that house — CHECK FIRE', 'bad');
    else g.ui.toast('Fire at ' + what + F.storey(T) + (moved ? ' · ' + moved + ' moving to see it' : '') + (blind.length - moved > 0 ? ' · ' + (blind.length - moved) + ' cannot see it' : '') + (near ? ' · ' + near + ' hold: own troops too close' : ''), n && !vis && !moved ? 'bad' : undefined);
    return true;
  };
  F.storey = function (T) { return T.L ? ', ' + T.L + (T.L === 1 ? ' floor up' : ' floors up') : ', ground floor'; };
  /** One of ours in the open, or in that very house, too near for a shell or a rocket at it. Men behind the walls of another house do not count. */
  F.close = function (g, u, T) {
    var r = u._dangerClose(), i, m, id;
    for (i = 0; i < g.units.length; i++) { m = g.units[i]; if (m === u || !m.alive || m.downed || m.team !== u.team || m.embarkedIn || hy(m.pos.x - T.x, m.pos.z - T.z) > r) continue; id = m.def.vehicle ? 0 : B()._hid(g, cellX(m), cellZ(m)); if (!id || id === T.id) return true; }
    return false;
  };
  F.give = function (g, u, T) {
    var stay = u.hold; u.target = null; u.hold = false; u.explicit = true; u._fire122 = null;
    u.groundAtk = { x: T.x, z: T.z, fired: false, h122: T, n: {}, hold: stay }; u.state = 'attack'; u.path = [];
    if (hy(u.pos.x - T.x, u.pos.z - T.z) > (u.def.rng || 0) * 0.95) u._setPathTo(T.x + (T.e >= 0 ? DX[T.e] * TILE : 0), T.z + (T.e >= 0 ? DZ[T.e] * TILE : 0));
  };
  /** Who sees nothing of it goes where he does: in a house to a window on that side, in the open to the best place near by. Returns how many. */
  F.place = function (g, men, T) {
    var H = window.HouseOrders122, inn = [], out = [], n = 0, taken = {}; if (!men.length) return 0;
    men.forEach(function (u) { (H && g.houseOrders122 === true && H.inside(g, u) ? inn : out).push(u); });
    // in a house: to a window of it that has a line to the one pointed at, or to one beside that (not any window on that side)
    if (inn.length) { H._fresh = H.FRESH; H.byHouse(g, inn).forEach(function (q) {
      var M = F.marks(g, T); if (q.b.id === T.id || !M.length) return;
      H.send(g, q.men, q.b.cells.length > H.WING ? H.wing(q.b, cellX(q.men[0]), cellZ(q.men[0])) : q.b, { mode: 'normal', may: function (p) { return M.some(function (m) { return F.clear(g, p.ox + DX[p.e] * 0.06, p.oy, p.oz + DZ[p.e] * 0.06, DX[p.e], DZ[p.e], m); }); } }).went.forEach(function (u) { n++; F.later(u, T); });
    }); }
    out.slice(0, 16).forEach(function (u) {
      var c = F.spot(g, u, T, taken); if (!c) return;
      u.orderMove(c.x, c.z, false, 'fast'); if (u.state !== 'move' || !u.path.length) { F.give(g, u, T); return; }
      taken[c.k] = 1; n++; F.later(u, T);
    });
    return n;
  };
  F.later = function (u, T) { u._fire122 = { T: T, t: u.game.time }; if (u.squad) u.squad._fire122 = true; };
  /** The openings of that front nearest to the one pointed at, three at most. */
  F.marks = function (g, T) {
    var Q = []; F.house(g, T).P.forEach(function (p) { var d = hy(p.ox - T.x, p.oz - T.z) + Math.abs(p.L - T.L) * 1.5; if ((d <= F.BESIDE || !T.key) && (T.e < 0 || p.e === T.e)) Q.push({ p: p, d: d }); });
    return Q.sort(function (a, b) { return a.d - b.d; }).slice(0, 3).map(function (q) { return q.p; });
  };
  /** Is the way free from (x, y, z), where one looks out along (ux, uz) (0, 0: all round), into the opening `p`? */
  F.clear = function (g, x, y, z, ux, uz, p) {
    var nx = DX[p.e], nz = DZ[p.e], dx = x - p.ox, dz = z - p.oz, l = hy(dx, dz) || 1, tx = p.ox + nx * 0.06, tz = p.oz + nz * 0.06; if ((nx * dx + nz * dz) / l < 0.25 || (ux || uz) && -(ux * dx + uz * dz) / l < 0.25) return false;
    return !g.structures.raySegment(x, y, z, tx, p.oy, tz) && g.sightClear(x, y, z, tx, p.oy, tz, null, true);
  };
  /** A cell near him with a clear line to the opening pointed at (or one beside it): cover first, then the way there; not beyond the house, not in it. */
  F.spot = function (g, u, T, taken) {
    var gx = cellX(u), gz = cellZ(u), R = F.SHIFT, C = [], PF = g.pathfinder, S = g.structures, D = hy(u.pos.x - T.x, u.pos.z - T.z), Q = F.marks(g, T), rng = u.def.rng || 0; if (!Q.length) return null;
    for (var z = gz - R; z <= gz + R; z++) for (var x = gx - R; x <= gx + R; x++) {
      if (!inGrid(x, z) || !PF.passable(x, z) || (S.has(x, z) && B()._hid(g, x, z)) || taken[z * GRID + x]) continue;
      var wx = cellCenter(x), wz = cellCenter(z), d = hy(wx - u.pos.x, wz - u.pos.z), dt = hy(wx - T.x, wz - T.z); if (dt > rng * 0.95 || dt < 1.5 * TILE || d > R * TILE) continue;
      C.push({ x: wx, z: wz, k: z * GRID + x, s: (g._coverAtCell ? g._coverAtCell(x, z) : 0) * 3 - d * 0.22 - Math.max(0, D - dt) * 0.08 });
    }
    C.sort(function (a, b) { return b.s - a.s || a.k - b.k; });
    for (var i = 0, n = 0; i < C.length && n < 40; i++, n++) {
      var c = C[i], y = g.terrain.heightAt(c.x, c.z) + 0.3;
      for (var j = 0; j < Q.length; j++) if (F.clear(g, c.x, y, c.z, 0, 0, Q[j])) return c;
    }
    return null;
  };
  /** Asked for a section that has men on their way to such a place, every two seconds or so (`_keepPlayerSections`): who is there fires. The order stands meanwhile (`Unit._pOrdPart`). */
  F.keep = function (g, sq) {
    var any = false;
    (sq.members || []).forEach(function (u) {
      var f = u._fire122; if (!f) return;
      var o = u._pOrd; if (!u.alive || u.downed || g.time - f.t > 60 || o === null || o && (o.k !== 'fire' || Math.abs(o.t - f.t) > 1)) { u._fire122 = null; return; }      // fallen, or told something else
      if (u.path.length) { any = true; return; }
      F.give(g, u, f.T);
    });
    if (!any) sq._fire122 = false;
  };

  // ---- what he sees while he points ----------------------------------------------------
  /** The house under the pointer: a line round its eaves. */
  F.outline = function (g, h, c) {
    var r = F.house(g, h), S = g.structures, i;
    if (!r.E) {
      var on = {}, w = TILE / 2 + 0.05; r.E = []; r.b.cells.forEach(function (q) { on[q.z * GRID + q.x] = 1; });
      r.b.cells.forEach(function (q) {
        var y = S.floorY(q.x, q.z, S._roofL(q.x, q.z)) + window.Structures.FLOOR_H + 0.05, x = cellCenter(q.x), z = cellCenter(q.z);
        for (var e = 0; e < 4; e++) if (!on[(q.z + DZ[e]) * GRID + q.x + DX[e]]) r.E.push(DX[e] ? [x + DX[e] * w, y, z - w, x + DX[e] * w, y, z + w] : [x - w, y, z + DZ[e] * w, x + w, y, z + DZ[e] * w]);
      });
    }
    for (i = 0; i < r.E.length && i < 160; i++) { var s = r.E[i]; g._ccLine(s[0], s[1], s[2], s[3], s[4], s[5], Math.max(0.03, 1.2 * g._ccPx(s[0], s[1], s[2])), c, 0); }
  };
  /** Fire, waiting for its click, over a house: the window framed, and a line from each man: green, his round gets to it; yellow, to one beside it; red, to none. */
  F.aimDraw = function (g, h, fs, COL) {
    var p = F.opening(g, h), T = F.target(h, p), m = g._ccm, now = performance.now(), key = 'h' + h.id + '|' + (T.key || h.L + ',' + h.e + ',' + Math.round(h.x * 3) + ',' + Math.round(h.z * 3)) + '|' + fs.length, i, r, u;
    if (!m.aim || m.aimKey !== key || now - m.aimT > 300) {
      m.aim = { house: fs.map(function (q) {
        var k = q.def.kind, d = hy(q.pos.x - T.x, q.pos.z - T.z), ok = 0; if (!SMALL[k] && !LAID[k] && !HAND[k]) return { u: q, d: d, ok: 2, ind: true, band: g.ccBand(q, d) };
        var nx = T.e >= 0 ? DX[T.e] : 0, nz = T.e >= 0 ? DZ[T.e] : 0, front = T.e < 0 || (nx * (q.pos.x - T.x) + nz * (q.pos.z - T.z)) / (d || 1) >= 0.2;
        if (T.e >= 0 && front && F.line(g, q, T.x, T.y, T.z, nx, nz)) ok = 2; else if (F.sees(g, q, T, 5).length) ok = 1;
        return { u: q, d: d, ok: ok, band: g.ccBand(q, d) };
      }) }; m.aimKey = key; m.aimT = now;
    }
    var A = m.aim.house, best = 'none', rank = { eff: 2, reduced: 1, none: 0 }, mx = 0, mz = 0, n = 0, see = 0; if (!A) { m.aim = null; return null; }
    for (i = 0; i < A.length; i++) {
      r = A[i]; u = r.u; if (!u.alive) continue; n++; mx += u.pos.x; mz += u.pos.z; if (r.ok) see++; if (rank[r.band] > rank[best]) best = r.band;
      var gp = u._gunPos ? u._gunPos() : { x: u.pos.x, y: u.pos.y + 1, z: u.pos.z }, c = r.ind ? COL.indSee : r.ok === 2 ? COL.clear : r.ok ? COL.odds[1] : COL.block;
      g._ccLine(gp.x, gp.y, gp.z, T.x, T.y, T.z, Math.max(0.05, 1.1 * g._ccPx(gp.x, gp.y, gp.z)), c, r.ind ? 3 : r.ok ? 0 : 1);
    }
    if (!n) return null; mx /= n; mz /= n;
    if (T.e >= 0) {
      var ex = DX[T.e], ez = DZ[T.e], w = p ? 0.2 : 0.3, y0 = p ? p.y0 - 0.03 : T.y - 0.3, y1 = p ? 2 * p.oy - p.y0 + 0.03 : T.y + 0.3, ax = T.x + ex * 0.05 - ez * w, az = T.z + ez * 0.05 - ex * w, bx = T.x + ex * 0.05 + ez * w, bz = T.z + ez * 0.05 + ex * w, hw = Math.max(0.02, 1.5 * g._ccPx(T.x, T.y, T.z));
      g._ccLine(ax, y0, az, bx, y0, bz, hw, COL.white, 0); g._ccLine(ax, y1, az, bx, y1, bz, hw, COL.white, 0); g._ccLine(ax, y0, az, ax, y1, az, hw, COL.white, 0); g._ccLine(bx, y0, bz, bx, y1, bz, hw, COL.white, 0);
    }
    var sc = g._ccToScreen(T.x, T.y, T.z); if (!sc) return null;
    return { lbl: { x: sc.x, y: sc.y, text: Math.round(hy(mx - T.x, mz - T.z) * METERS_PER_UNIT) + ' m' + (T.key ? (p.kind === 'door' ? '  door' : '  window') : T.wall ? '  wall' : '  house') + F.storey(T) + (see < n ? '  (' + see + ' of ' + n + ' can hit it)' : ''), band: best }, obs: [] };
  };

  // ---- the fire ----------------------------------------------------------------------
  /** One step of a man or gun that has such an order (`Unit._updateGroundAttack`, in range, not limbered). True: done here. */
  F.update = function (u, ga) {
    var g = u.game, T = ga.h122, k = u.def.kind, P, i; if (!SMALL[k] && !LAID[k] && !HAND[k]) return false;
    u.path = []; P = F.sees(g, u, T);
    var wall = !!(u._hf122 && u._hf122.wall), t = P[0], to = wall || !t ? T : { x: t.ox, z: t.oz };
    u.targetFace = Math.atan2(to.x - u.pos.x, to.z - u.pos.z) - (u._gunBase ? u._gunBase() : 0);
    if (!t && !wall) return true;                          // no line to it from here: he does not fire into the wall beside him
    if (SMALL[k]) { if (!t) return true; F.small(g, u, ga, P); return true; }
    if (LAID[k]) { F.gun(g, u, ga, P, wall); return true; }
    if (u.cd > 0) return true;
    var m = F.next(g, u, ga, P, wall); if (F.close(g, u, T)) { u.cd = 0.5; return true; }
    if (!u._spendRound()) { if (!(u.reloadT > 0 || u._switchT > 0 || u._bayoT > 0 || u.mag > 0)) F.stop(u); return true; }
    u.attackPlayT = u._attackAnimDur(); F.sent(ga, m);
    if (k === 'rocket') { g.projectiles.fireRocket(u, m.x, m.z, { dmg: u.def.dmg * u.dmgMult(), aoe: u.def.aoe, exactY: m.y }); g.effects.muzzleFlash(u._gunPos(), 0.9); g.sfx.rocket(u.pos); u.recoilT = 0.3; }
    else { g.projectiles.fireFlame(u, m.x, m.z, { dmg: u.def.dmg, rng: u.def.rng, exactY: m.y }); u.recoilT = 0.06; }
    u.cd = u._gunCadence(); return true;
  };
  F.stop = function (u) { if (u.groundAtk) u.hold = !!u.groundAtk.hold; u.groundAtk = null; u.state = 'idle'; u.explicit = false; u.anchor.copy(u.pos); };
  /** Is none of ours in the way of a round to (x, y, z)? As `Buildings122.clearTo` counts it, but a comrade with a wall between him and the line, at the next window of a front fired along, is not. */
  F.free = function (u, x, y, z) {
    var g = u.game, S = g.structures, m = F.from(g, u, x, y, z), dx = x - m.x, dz = z - m.z, l = hy(dx, dz) || 1, y0 = Math.min(m.y, u.pos.y + 0.16); dx /= l; dz /= l;
    for (var i = 0; i < g.units.length; i++) {
      var o = g.units[i]; if (o === u || !o.alive || o.team !== u.team || o.embarkedIn) continue;
      var ex = o.pos.x - m.x, ez = o.pos.z - m.z, f = ex * dx + ez * dz; if (f <= 0 || f > l + 1.5) continue;
      var s = Math.abs(ex * dz - ez * dx), at = Math.min(f, l), h = y0 + (y - y0) * at / l;
      if (!(s < 0.45 + f * 0.035 && h < o.pos.y + (o.def.vehicle ? 0.8 : 0.5) + 0.1 + f * 0.012) && !(Math.abs(o.pos.y - y) < 0.6 && hy(o.pos.x - x, o.pos.z - z) < TILE)) continue;
      if (o.def.vehicle || !S || !S.any || !S.raySegment(m.x + dx * at, o.pos.y + 0.1, m.z + dz * at, o.pos.x, o.pos.y + 0.1, o.pos.z)) return false;      // (under the sill: a window beside him is wall enough)
    }
    return true;
  };
  /** Rifles and machine guns: which opening this round is for. */
  F.small = function (g, u, ga, P) {
    if (u.cd > 0) return;
    var T = ga.h122, r = Math.random(), hot = P.length > 1 ? F.hot(g, u, P, T.id) : [], first = T.key && F.name(P[0]) === T.key, p, i;
    p = first && r < F.SHARE ? P[0] : hot.length && r < 0.9 ? hot[(Math.random() * hot.length) | 0] : P[(Math.random() * P.length) | 0];
    for (i = 0; i <= P.length; i++) { var q = i ? P[i - 1] : p, W = { x: q.ox, y: q.oy, z: q.oz, L: q.L, e: q.e }; if (F.free(u, q.ox, q.oy, q.oz)) { B().winFire(u, { w122: W, free122: true }); if (!u.groundAtk) F.stop(u); return; } }
    u.cd = 0.3;                                            // one of ours is in the way of every one of them
  };
  /** The next place for a shell or a rocket: the opening pointed at FIRST times, then each of the others he can see, those fire was seen from first, and round again. A wall: there. */
  F.next = function (g, u, ga, P, wall) {
    var T = ga.h122, hot, best = null, bs = 1e9; if (wall || !P.length) return { x: T.x, y: T.y, z: T.z, k: 'wall' };
    hot = F.hot(g, u, P, T.id);
    P.forEach(function (p, i) { var k = F.name(p), n = ga.n[k] || 0, s = n * 4 - (k === T.key ? (F.FIRST - 1) * 4 + 1 : 0) - (hot.indexOf(p) >= 0 ? 2 : 0) + i * 0.1; if (s < bs) { bs = s; best = p; } });
    var d = hy(best.ox - u.pos.x, best.oz - u.pos.z) || 1;
    return { x: best.ox + (best.ox - u.pos.x) / d * 0.14, y: best.oy, z: best.oz + (best.oz - u.pos.z) / d * 0.14, k: F.name(best), nx: DX[best.e], nz: DZ[best.e] };      // half a metre in, on the gun's line
  };
  F.sent = function (ga, m) { ga.n[m.k] = (ga.n[m.k] || 0) + 1; };
  /** A tank or a gun: high explosive, and the machine gun beside it between the shells. */
  F.gun = function (g, u, ga, P, wall) {
    var def = u.def, m = ga.m && g.time - ga.mT < 6 ? ga.m : null, mg = def.mg, now = g.time; if (!m) { m = ga.m = F.next(g, u, ga, P, wall); ga.mT = now; }
    u._gunAim = { x: m.x, z: m.z, t: now };
    if (def.mgOnly) { if (P.length) F.small(g, u, ga, P); return; }
    if (u.turretJammed) { F.stop(u); return; }
    if (!u._bearsOn(m.x, m.z)) return;
    if (mg && def.hasCoax !== false && u.cdMg <= 0 && P.length && hy(m.x - u.pos.x, m.z - u.pos.z) <= (mg.rng || def.rng)) {
      var q = P[(Math.random() * Math.min(P.length, 3)) | 0], w = { pos: new THREE.Vector3(q.ox, q.oy, q.oz), def: { size: 0 }, lvl: q.L, mk122: q.e };
      if (!F.free(u, q.ox, q.oy, q.oz)) u.cdMg = 0.25;
      else if (u._spendMgAmmo()) { g.projectiles.fireBullet(u, w, { dmg: mg.dmg, spread: 0.05, mg: true, heavy: mg.heavy }); g.effects.muzzleFlash(u._gunPos(), 0.4); g.sfx.mg(u.pos, mg.heavy, 1 / Math.max(0.02, mg.cd || 0.3), def.mgSnd || def); u.cdMg = u._burstTick(mg.burst) ? mg.cd * rand(0.9, 1.1) : mg.cd * rand(8, 14); }
    }
    if (u.cd > 0) return;
    if (F.close(g, u, ga.h122)) { u.cd = 0.5; return; }
    var he = u._shellOpts('he'); if (!u._spendShell('he')) { if (!u._spendShell('ap')) { if (!mg || !P.length) F.stop(u); u.cd = 1; return; } he = u._shellOpts('ap'); }
    g.projectiles.fireShell(u, m.x, m.z, { dmg: he.dmg * u.dmgMult(), aoe: he.aoe, ap: he.ap, pen: he.pen, mv: he.mv, filler: he.filler, exactY: m.y });
    g.effects.muzzleFlash(u._gunPos(), 1.4); g.sfx.cannon(u.pos, def.dmg > 110, def); u.recoilT = 0.35; u.attackPlayT = 0.4; u._reloadCue = 0.5; u._lastShotT = now;
    F.sent(ga, m); ga.m = null; u.cd = def.atkTime * rand(0.9, 1.1);
  };
})();
