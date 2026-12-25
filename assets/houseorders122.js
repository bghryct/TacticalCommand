/* =============================================================================
 * HOUSE ORDERS (round 122, 25 Dec 2026, main): what the player tells a section to do with a house.  `game.houseOrders122`
 * =============================================================================
 * "Enter building", "Upstairs", "Downstairs", "Leave building", and Move, Defend, Ambush, Take cover, Hold and Face for men
 * in a house, for the houses every city map is made of (`Structures`).
 *
 * WHAT WAS WRONG. "Enter building" ranked the windows of everything that TOUCHES the house under the pointer, up to 220
 * cells of it: in a street of terraced houses a section told to go into one of them was dealt out over half the block. At
 * Cologne, ten houses, ten sections: 0 of 120 men were in the house pointed at two minutes later (98 now).
 * "Upstairs", "Downstairs" and "Leave building" asked for `u.garrison`, the one-piece house of the old maps, so in the city
 * they were never on the menu. "Defend", "Ambush" and "Take cover" look for cover with `_coverAtCell`, which knows no
 * houses: a man was walked from his window to a hedge in the yard.
 *
 * WHAT IT DOES.
 *   enter(g, gx, gz)   into THAT house (one address; of a big building the part pointed at), each man to an opening of his
 *                      own: the choice is `Buildings122.seat`'s, the one the deployment phase uses (the machine gun where it
 *                      sees most, most men towards the enemy they know of, one or two for the flanks and the back), but they
 *                      WALK there, by the door, stacking at it as before. Who finds no opening stands in a room behind as the
 *                      reserve and takes the first window that falls free (`relieve`); who finds no room goes next door.
 *   move(g, x, z, how) Move, Move Fast or Sneak with the click on a house: the same, in that way of moving.
 *   floor(g, +1 / -1)  every man in a house one storey up or down: to its openings, then to its rooms.
 *   leave(g)           out by the door that is furthest from the enemy they know of, and into cover beside it.
 *   post(g, u, …)      Defend, Ambush, Take cover for a man in a house: his window IS the cover; one without goes to the nearest.
 *   face(g, men, x, z) the arc turned: those whose window looks another way go to one that looks that way.
 * A house the enemy is known in is cleared, not entered (`playerClear119`, as before). The computer's sections never come here.
 *
 * Test: tools/test_round122_houseorders.js. In the game: tools/probe_houseorders122.js.
 * ========================================================================== */
(function () {
  'use strict';
  var H = window.HouseOrders122 = {
    MORE: 2,            // at most so many houses beside the one asked for
    NEXT_R: 9,          // …no further from it than this, in cells between the nearest walls: next door, or across a yard
    WING: 30,           // of a building bigger than so many cells (1,080 square metres) the part nearest to the pointer
    KNOWN: 90,          // an enemy known within so many units, in the last KNOWN_S seconds, is the one they face
    KNOWN_S: 90,
    OUT_R: 5,           // leaving: cover is looked for within so many cells of the door
    AMBUSH: 7.5,        // u (30 m): how near the enemy comes before men in ambush open fire (assets/ccmenu.js)
    LOOKS: 0.55,        // an opening looks "that way" when the cosine is above this (56 degrees)
    FRESH: 5,           // so many times one order may start the route search's time box anew
  };
  var DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0];
  var B = function () { return window.Buildings122; };
  var hy = function (a, b) { return Math.sqrt(a * a + b * b); };
  var cellX = function (u) { return worldToCell(u.pos.x); }, cellZ = function (u) { return worldToCell(u.pos.z); };
  var men_ = function (n) { return n + (n === 1 ? ' man' : ' men'); };

  /** Those of the selection who can go into a house: on foot, up, his own. */
  H.men = function (g) { return g._liveSel().filter(function (u) { return u.team === g.playerTeam && B().canSeat(u); }); };
  /** Is he in one of these houses? By the house's own ground: a man on its stairs is in it, one at its wall outside is not. */
  H.inside = function (g, u) {
    var S = g.structures; if (!S || !S.any || u.garrison || !window.Buildings122) return false;
    return !!B()._hid(g, cellX(u), cellZ(u));
  };
  /** The storey he is on, or on his way to. */
  H.level = function (u) { return u._strSpot != null ? Math.floor(u._strSpot / (GRID * GRID)) : u.lvl | 0; };
  H.house = function (g, u) { return B()._house(g, cellX(u), cellZ(u)); };
  /** The cells of storey `L` of house `b` that a man can stand on and get to: {x, z, L, key}. */
  H.cells = function (g, b, L) {
    var S = g.structures, reach = L > 0 ? g.pathfinder.levelReach(L) : null, out = [];
    b.cells.forEach(function (c) {
      var x = c.x, z = c.z, key = (L * GRID + z) * GRID + x;
      if (S.featAt(x, z, L) || (L > 0 ? !S.standable(x, z, L) || !S.floorMat(x, z, L) || (reach && !reach[z * GRID + x]) : !g.pathfinder.passable(x, z))) return;
      if (S.fires && S.fires.length && !g._strSpotSound(key)) return;
      out.push({ x: x, z: z, L: L, key: key });
    });
    return out;
  };
  /** The highest storey of the house at (x, z) with an opening a man can get to (not the loft above it: up there he sees nothing). Asked by the menu, so
   *  remembered until the town's stairs change. */
  H.top = function (g, x, z) {
    var S = g.structures, id = B()._hid(g, x, z), m = H._top, st = S._stairStamp || 0; if (!id) return 0;
    if (!m || m.S !== S || m.st !== st) m = H._top = { S: S, st: st, by: {} };
    if (m.by[id] === undefined) { var L = 0; B()._spots(g, B()._house(g, x, z)).forEach(function (p) { if (p.L > L) L = p.L; }); m.by[id] = L; }
    return m.by[id];
  };
  /** For the menu: 'out' somebody is in a house; 'up', 'down' somebody there has a storey above or below him. */
  H.can = function (g, sel, what) {
    if (g.houseOrders122 !== true || !window.Buildings122) return false;
    for (var i = 0; i < sel.length; i++) {
      var u = sel[i]; if (!u.alive || u.downed || u.team !== g.playerTeam || !B().canSeat(u) || !H.inside(g, u)) continue;
      if (what === 'out' || (what === 'down' ? H.level(u) > 0 : H.top(g, cellX(u), cellZ(u)) > H.level(u))) return true;
    }
    return false;
  };

  /** The nearest enemy the player's side knows of round (x, z): seen now, or seen or heard firing not long ago. */
  H.foe = function (g, team, x, z) {
    var L = g._foesKnown119 ? g._foesKnown119(team, x, z, H.KNOWN, H.KNOWN_S, 24) : [], b = null;
    L.forEach(function (f) { if (!b || f.d2 < b.d2) b = f; });
    return b;
  };
  /** Which way the enemy is for them: the one they know of near by, or straight on, the way they came. */
  H.look = function (g, men, b) {
    var f = H.foe(g, men[0].team, b.cx, b.cz), x = 0, z = 0;
    if (f) { x = f.x - b.cx; z = f.z - b.cz; } else men.forEach(function (u) { x += b.cx - u.pos.x; z += b.cz - u.pos.z; });
    return hy(x, z) > 0.01 ? Math.atan2(x, z) : 0;
  };
  /** Of a big building (a church, a factory, a station) the part nearest to (x, z); a house as it is. */
  H.wing = function (b, x, z) {
    if (b.cells.length <= H.WING) return b;
    var c = b.cells.slice().sort(function (p, q) { return hy(p.x - x, p.z - z) - hy(q.x - x, q.z - z); }).slice(0, H.WING), o = {}, sx = 0, sz = 0;
    for (var k in b) o[k] = b[k];
    c.forEach(function (p) { sx += p.x; sz += p.z; }); o.cells = c; o.cx = cellCenter(sx / c.length); o.cz = cellCenter(sz / c.length);
    return o;
  };

  // ---- one man on his way -----------------------------------------------------
  /** An order to (x, z) on storey `L`: 1 he goes, 0 there is no way, -1 he will not (pinned, broken).
   *  A route cut short because the frame's time for searches is used up is not "no way": he gets a fresh box while there are
   *  any (`FRESH` to an order), else he walks what was found and asks again on the way (`_pathPartial`), as on any long march. */
  H.go = function (g, u, x, z, L, mode, within) {
    var P = g.pathfinder, out = function () { return P._frameMs !== undefined && typeof PATH_FRAME_MS !== 'undefined' && P._frameMs >= PATH_FRAME_MS * 0.85 / (P.budgetDiv || 1); };
    var fresh = function () { if (out() && H._fresh > 0) { H._fresh--; P.newFrame(); } };
    var was = u._strSpot, hold = u.hold, post = u.posture;
    u.target = null; u.groundAtk = null; fresh();
    u.orderMove(x, z, false, mode, L);
    if (u.state !== 'move' || u.anchor.x !== x || u.anchor.z !== z) return -1;                    // he keeps what he had
    if ((u._pathPartial || !u.path.length) && out() && H._fresh > 0) { fresh(); u._setPathTo(x, z, L); }
    // (`within`) from one storey to another by the stairs of THIS house: a loft that is reached through the street and the house next door is not "upstairs"
    var round = within && u.path.length && u.path.some(function (w) { return B()._hid(g, worldToCell(w.x), worldToCell(w.z)) !== within; });
    if (round || (u._pathPartial || !u.path.length) && !out() && hy(u.pos.x - x, u.pos.z - z) > 0.6) {
      u.path = []; u.state = 'idle'; u.explicit = false; u.anchor.copy(u.pos); if (was != null) { u._strSpot = was; u.hold = hold; u.posture = post; }
      return 0;
    }
    return 1;
  };
  /** He has his place: the claim, and what he does when he is there. `p.e` < 0 is a room without an opening of his own. */
  H.claim = function (g, u, p, mode, face) {
    u._strSpot = p.key;                                     // AFTER the order: `orderMove` gives it back
    u._pendingCover = true;
    u._ccArrive = { posture: mode === 'sneak' ? 'ambush' : 'defend', face: p.e < 0 ? null : typeof face === 'number' ? face : Math.atan2(DX[p.e], DZ[p.e]), ambushR: H.AMBUSH, x: p.px, z: p.pz, win122: true };     // to the window, facing out
    if (p.e < 0) { u._room122 = p.key; if (u.squad) u.squad._room122 = true; } else u._room122 = null;
    if (g._entryPlan) g._entryPlan(u, p.key, p.px, p.pz, p.L, mode);
  };
  /** The men of `men` each to an opening of house `b`, on foot. `o`: lvl (only on that storey), face (only openings that look that way), may (only openings it says yes to), mode.
   *  Returns { went, wont }: those who are on their way, those who will not go. */
  H.send = function (g, men, b, o) {
    o = o || {}; var r = { went: [], wont: [] }, asked = typeof o.face === 'number', a = { house: b, look: H.look(g, men, b), lvl: o.lvl, only: o.lvl != null, may: o.may };
    if (asked) a.face = o.face;
    a.give = function (u, p) {
      if (r.wont.indexOf(u) >= 0 || (asked && !(p.dot > H.LOOKS))) return null;
      var mode = u.moveMode === 'sneak' || (asked && u.posture === 'ambush') ? 'sneak' : o.mode || 'fast', k = H.go(g, u, p.px, p.pz, p.L, mode, o.within);
      if (k < 0) { r.wont.push(u); return null; }
      if (!k) return false;                                 // no way there: the next best opening
      H.claim(g, u, p, mode, asked ? o.face : undefined); r.went.push(u); return true;
    };
    if (men.length) B().seat(g, men, b.cx, b.cz, a);
    return r;
  };
  /** Who holds what: claims to a cell and storey, of everybody but `men`. */
  H.load = function (g, men) {
    var per = {};
    g.units.forEach(function (q) { if (q.alive && q._strSpot != null && men.indexOf(q) < 0) per[q._strSpot] = (per[q._strSpot] || 0) + 1; });
    return per;
  };
  /** …and those who found no opening into the rooms behind, two to a room, nearest first. `lvl`: only on that storey. */
  H.fill = function (g, men, b, o) {
    o = o || {}; var r = { went: [], wont: [] }, per = H.load(g, men), C = [];
    for (var L = o.lvl != null ? o.lvl : 0; L <= (o.lvl != null ? o.lvl : H.top(g, b.gx, b.gz)); L++) C = C.concat(H.cells(g, b, L));
    men.forEach(function (u) {
      for (var t = 0; t < 3; t++) {
        var best = null, bd = 1e9;
        C.forEach(function (c) { if (c.no || (per[c.key] || 0) >= B().PER_CELL) return; var d = hy(cellCenter(c.x) - u.pos.x, cellCenter(c.z) - u.pos.z) + Math.abs(c.L - (u.lvl | 0)) * 5 + (per[c.key] || 0) * 1.5; if (d < bd) { bd = d; best = c; } });
        if (!best) return;
        var off = per[best.key] ? 0.32 : -0.32, p = { x: best.x, z: best.z, L: best.L, key: best.key, e: -1, px: cellCenter(best.x) + off, pz: cellCenter(best.z) + off };
        var mode = u.moveMode === 'sneak' ? 'sneak' : o.mode || 'fast', k = H.go(g, u, p.px, p.pz, p.L, mode, o.within);
        if (k < 0) { r.wont.push(u); return; }
        if (!k) { best.no = true; continue; }
        H.claim(g, u, p, mode); per[best.key] = (per[best.key] || 0) + 1; r.went.push(u); return;
      }
    });
    return r;
  };
  /** The house nearest to `b` that is none of `had`, for those it had no room for. */
  H.next = function (g, b, had) {
    var S = g.structures, best = null, bd = 1e9, R = H.NEXT_R, x0 = worldToCell(b.x0 + 0.1) - R, x1 = worldToCell(b.x1 - 0.1) + R, z0 = worldToCell(b.z0 + 0.1) - R, z1 = worldToCell(b.z1 - 0.1) + R;
    for (var z = Math.max(0, z0); z <= Math.min(GRID - 1, z1); z++) for (var x = Math.max(0, x0); x <= Math.min(GRID - 1, x1); x++) {
      if (!S.has(x, z)) continue;
      var id = B()._hid(g, x, z); if (!id || had[id]) continue;
      var d = 1e9; for (var i = 0; i < b.cells.length; i++) d = Math.min(d, Math.abs(b.cells[i].x - x) + Math.abs(b.cells[i].z - z));
      if (d < bd && d <= R) { bd = d; best = { x: x, z: z, id: id }; }
    }
    return best ? B()._house(g, best.x, best.z) : null;
  };
  /** Their sections: no older goal pulls them out again, and the card says what they are at. */
  H.tell = function (men, text) {
    var seen = [];
    men.forEach(function (u) { var s = u.squad; if (s && s._cc && seen.indexOf(s) < 0) { seen.push(s); s.moveGoal = null; s.task = text; } });
  };
  /** By house: [{ b, men }], nobody who is not in one. */
  H.byHouse = function (g, men) {
    var G = {}, out = [];
    men.forEach(function (u) { if (!H.inside(g, u)) return; var id = B()._hid(g, cellX(u), cellZ(u)); if (!G[id]) out.push(G[id] = { b: H.house(g, u), men: [] }); G[id].men.push(u); });
    return out.filter(function (q) { return !!q.b; });
  };

  // ---- the orders -------------------------------------------------------------
  /** "Enter building" on (gx, gz). null: not one of these houses (the caller goes on as before); else how many are on their way. */
  H.enter = function (g, gx, gz, mode) {
    var S = g.structures; if (!S || !S.any || !window.Buildings122) return null;
    var h = g._houseNear119 ? g._houseNear119(gx, gz) : { x: gx, z: gz }; if (!h || !B()._hid(g, h.x, h.z)) return null;
    var men = H.men(g); if (!men.length) { g.ui.toast('No infantry to put in there'); return 0; }
    var b = B()._house(g, h.x, h.z), had = {}, left = men, all = [], n0 = 0, more = 0, wont = 0; had[b.id] = 1; b = H.wing(b, h.x, h.z); H._fresh = H.FRESH;
    var drop = function (r) { all = all.concat(r.went); wont += r.wont.length; left = left.filter(function (u) { return r.went.indexOf(u) < 0 && r.wont.indexOf(u) < 0; }); return r.went.length; };
    for (var k = 0; b && left.length && k <= H.MORE; k++) {
      var n = drop(H.send(g, left, b, { mode: mode })); if (left.length) n += drop(H.fill(g, left, b, { mode: mode }));
      if (!k) n0 = n; else more += n;
      if (!k && !n) break;                                  // no way into the house he asked for: say so, do not take another
      if (left.length) { b = H.next(g, b, had); if (b) had[b.id] = 1; }
    }
    if (!all.length) { if (!wont) g.ui.toast('No way into that house', 'bad'); return 0; }
    H.tell(all, 'Into the house');
    g.sfx.order(); g.effects.marker(cellCenter(h.x), cellCenter(h.z), 0x80c0ff);
    g.ui.toast('Into the house: ' + men_(n0) + (more ? ', ' + more + ' next door' : '') + (left.length ? ', no room for ' + left.length : ''));
    return all.length;
  };
  /** Move, Move Fast, Sneak with the click on a house, men only: into it. False: a move like any other. */
  H.move = function (g, wx, wz, mode) {
    var S = g.structures, x = worldToCell(wx), z = worldToCell(wz), F = window.HouseFire122, h = F ? F.under(g, wx, wz) : null;
    if (h) { if (h.bldg) return false; x = h.gx; z = h.gz; }                          // the house under the pointer, not the ground behind it
    if (!S || !S.any || g.deployment || !window.Buildings122 || !inGrid(x, z) || !B()._hid(g, x, z)) return false;
    var live = g._liveSel(), men = H.men(g); if (!men.length || men.length < live.length) return false;      // a tank or a gun with them: to the place itself, as before
    if (mode !== 'sneak' && g.playerClear119 !== false && g._houseHeld119 && g._houseHeld119(g._houseNear119(x, z), g.playerTeam)) g.commandClear119(x, z, true);
    else if (H.enter(g, x, z, mode) === null) return false;
    g._ordKind122 = 'occupy';                               // he stays in it: not over when he is there, as a move is
    return true;
  };

  /** "Upstairs" (+1), "Downstairs" (-1). Returns how many of the selection are in these houses (0: none, the caller goes on). */
  H.floor = function (g, dir) {
    if (!window.Buildings122) return 0;
    var men = H.men(g).filter(function (u) { return H.inside(g, u); }), moved = [], end = 0, full = 0; H._fresh = H.FRESH;
    if (!men.length) return 0;
    H.byHouse(g, men).forEach(function (q) {
      var by = {}, top = H.top(g, q.b.gx, q.b.gz);
      q.men.forEach(function (u) { var L = H.level(u) + dir; if (L < 0 || L > top) { end++; return; } (by[L] = by[L] || []).push(u); });
      Object.keys(by).map(Number).sort(function (a, c) { return (c - a) * dir; }).forEach(function (L) {        // the storey they are going to is left first
        var mine = by[L], b = q.b.cells.length > H.WING ? H.wing(q.b, cellX(mine[0]), cellZ(mine[0])) : q.b, r = H.send(g, mine, b, { lvl: L, mode: 'normal', within: q.b.id }), left = mine.filter(function (u) { return r.went.indexOf(u) < 0 && r.wont.indexOf(u) < 0; });
        moved = moved.concat(r.went);
        if (left.length) { r = H.fill(g, left, b, { lvl: L, mode: 'normal', within: q.b.id }); moved = moved.concat(r.went); full += left.length - r.went.length; }
        mine.forEach(function (u) { if (moved.indexOf(u) >= 0) u._lvl122 = u._strSpot; });        // he was sent to THAT storey: the next free window he takes is one of its own (`post`)
      });
    });
    if (moved.length) { H.tell(moved, dir > 0 ? 'Going upstairs' : 'Going downstairs'); g.sfx.order(); g.ui.toast(men_(moved.length) + (dir > 0 ? ' upstairs' : ' downstairs') + (end ? ', ' + end + (dir > 0 ? ' at the top already' : ' at the bottom already') : '') + (full ? ', no room for ' + full : '')); }
    else g.ui.toast(full ? 'No room there' : dir > 0 ? 'No storey above to hold' : 'Nowhere further down');
    return men.length;
  };

  /** The doors of house `b`, and the cell of the street or yard in front of each. */
  H.doors = function (g, b) {
    var S = g.structures, out = [], any = [];
    b.cells.forEach(function (c) {
      for (var e = 0; e < 4; e++) {
        var x = c.x + DX[e], z = c.z + DZ[e]; if (!inGrid(x, z) || B()._hid(g, x, z) || !g.pathfinder.passable(x, z) || S.moveSpan(c.x, c.z, 0, e, TILE * 0.5) === 0) continue;      // (`S.has` counts the street cell at the wall as well)
        (S.wallKind(c.x, c.z, 0, e) === window.Structures.K_DOOR || !S.wallMat(c.x, c.z, 0, e) ? out : any).push({ x: x, z: z, dx: DX[e], dz: DZ[e] });
      }
    });
    return out.length ? out : any;
  };
  /** The open ground a man reaches from door `d` within OUT_R cells, on the door's side of the house: {x, z, n (steps)}. */
  H.yard = function (g, d) {
    var S = g.structures, seen = {}, q = [{ x: d.x, z: d.z, n: 0 }], out = []; seen[d.z * GRID + d.x] = 1;
    for (var h = 0; h < q.length; h++) {
      var c = q[h]; out.push(c); if (c.n >= H.OUT_R + 2) continue;
      for (var e = 0; e < 4; e++) {
        var x = c.x + DX[e], z = c.z + DZ[e], k = z * GRID + x;
        if (!inGrid(x, z) || seen[k] || Math.abs(x - d.x) > H.OUT_R || Math.abs(z - d.z) > H.OUT_R || (x - d.x) * d.dx + (z - d.z) * d.dz < 0) continue;
        if (B()._hid(g, x, z) || !g.pathfinder.passable(x, z) || S.edgeBlocks(c.x, c.z, 0, e) || S.edgeBlocks(x, z, 0, (e + 2) % 4)) continue;
        seen[k] = 1; q.push({ x: x, z: z, n: c.n + 1 });
      }
    }
    return out;
  };
  /** "Leave building". Returns how many of the selection are in these houses. */
  H.leave = function (g) {
    if (!window.Buildings122) return 0;
    var men = H.men(g).filter(function (u) { return H.inside(g, u); }), out = [], taken = {}; H._fresh = H.FRESH;
    if (!men.length) return 0;
    H.byHouse(g, men).forEach(function (o) {
      var q = o.men, b = o.b, a = H.look(g, q, b), f = H.foe(g, q[0].team, b.cx, b.cz), fx = f ? Math.sin(a) : 0, fz = f ? Math.cos(a) : 0, wont = [];
      var D = H.doors(g, b); D.forEach(function (d) { var m = 0; q.forEach(function (u) { m += hy(cellCenter(d.x) - u.pos.x, cellCenter(d.z) - u.pos.z) / q.length; }); d.s = -(d.dx * fx + d.dz * fz) * 6 - ((cellCenter(d.x) - b.cx) * fx + (cellCenter(d.z) - b.cz) * fz) * 0.6 - m * 0.35; });
      D.sort(function (p, r) { return r.s - p.s; });
      for (var k = 0; k < D.length && k < 4 && q.length; k++) {      // the best door; who gets no place outside it (a walled yard) goes by the next
        var d = D[k], C = H.yard(g, d).filter(function (c) { return !taken[c.z * GRID + c.x]; });
        C.forEach(function (c) { c.s = (g._coverAtCell ? g._coverAtCell(c.x, c.z) : 0) * 3 - c.n * 0.3 - ((cellCenter(c.x) - b.cx) * fx + (cellCenter(c.z) - b.cz) * fz) * 0.15; });
        C.sort(function (p, r) { return r.s - p.s; });
        q.sort(function (u, v) { return hy(u.pos.x - cellCenter(d.x), u.pos.z - cellCenter(d.z)) - hy(v.pos.x - cellCenter(d.x), v.pos.z - cellCenter(d.z)); });
        for (var i = 0, tries = 0; i < C.length && q.length && tries < 3; i++) {
          var u = q[0], c = C[i], r = H.go(g, u, cellCenter(c.x), cellCenter(c.z), 0, u.moveMode === 'sneak' ? 'sneak' : 'fast');
          if (r < 0) { wont.push(q.shift()); i--; continue; }
          if (!r) { tries++; continue; }                    // no way to that spot
          taken[c.z * GRID + c.x] = 1; u._strSpot = null; u._room122 = null; u._ccArrive = null; u._pendingCover = true; out.push(q.shift());
        }
      }
    });
    if (out.length) { H.tell(out, 'Leaving the house'); g.sfx.order(); g.ui.toast('Out of the house: ' + men_(out.length)); }
    else g.ui.toast('No way out of there', 'bad');
    return men.length;
  };

  // ---- standing orders for men who are in a house -------------------------------
  /** Defend, Ambush, Take cover: a man at an opening has his cover; one without goes to the nearest of that house that nobody
   *  holds. `ccPosture` has given him the posture already. Returns true when he is on his way to one. */
  H.post = function (g, u, kind, R) {
    var own = u._strSpot, b = null, best = null, bd = 1e9, per;
    if (own != null && u._room122 !== own && g._atStrSpot(u)) return false;                         // his window
    if (!(b = H.house(g, u))) return false;
    per = H.load(g, [u]);
    var at = g.units.filter(function (q) { return q !== u && q.alive && q._strSpot != null && per[q._strSpot]; }).map(function (q) { var w = q._ccArrive && q._ccArrive.win122 ? q._ccArrive : q.pos; return { key: q._strSpot, x: w.x, z: w.z }; });
    var bound = own != null && u._lvl122 === own ? H.level(u) : -1;                                // told to go to that storey: he takes no window on another
    B()._spots(g, b).forEach(function (p) {
      if (bound >= 0 && p.L !== bound) return;
      if ((per[p.key] || 0) >= B().PER_CELL || (per[p.key] && at.some(function (w) { return w.key === p.key && hy(w.x - p.px, w.z - p.pz) < 0.35; }))) return;      // a man stands there, or is on his way there
      var d = p.key === own && u._room122 !== own ? -1 : hy(p.px - u.pos.x, p.pz - u.pos.z) + Math.abs(p.L - (u.lvl | 0)) * 5 + (p.kind === 'door' ? 1.5 : 0) + (per[p.key] || 0) * 2;
      if (d < bd) { bd = d; best = p; }
    });
    if (!best || bd > H.WING) return false;
    u._setPathTo(best.px, best.pz, best.L); if (!u.path.length) return false;
    u._strSpot = best.key; u._room122 = null; if (bound >= 0) u._lvl122 = best.key; u.state = 'advance'; u.moveMode = kind === 'ambush' ? 'sneak' : 'normal';
    u._ccArrive = { posture: kind, face: Math.atan2(DX[best.e], DZ[best.e]), ambushR: R || 0, x: best.px, z: best.pz, win122: true };
    return true;
  };
  /** Take cover (R): he stays in the house. */
  H.cover = function (g, u) { if (u.posture === 'ambush') return; u._setPosture('defend'); if (!g.deployment) H.post(g, u, 'defend', 0); };
  /** Hold: he keeps the window he stands at (`orderHold` gives it back, and the next man was sent to it). */
  H.hold = function (g, u) { var k = u._strSpot, at = k != null && g._atStrSpot(u); u.orderHold(); if (at) u._strSpot = k; };
  /** Which way the opening he stands at looks, or null. */
  H.outlook = function (g, u, P) {
    var best = null, bd = 0.6; if (u._strSpot == null || !g._atStrSpot(u)) return null;
    P.forEach(function (p) { if (p.key !== u._strSpot) return; var d = hy(p.px - u.pos.x, p.pz - u.pos.z); if (d < bd) { bd = d; best = p; } });
    return best;
  };
  /** The arc turned towards (wx, wz): of `men` those in a house. Whose opening looks that way turns his head; who can have one that does goes there;
   *  the others keep watching out of their own (nobody is turned to a wall). Returns those whom the caller is to leave alone. */
  H.face = function (g, men, wx, wz) {
    var done = [], n = 0, no = 0; if (g.houseOrders122 !== true || g.deployment || !window.Buildings122) return done; H._fresh = H.FRESH;
    H.byHouse(g, men.filter(function (u) { return u.alive && !u.downed && B().canSeat(u); })).forEach(function (q) {
      var a = Math.atan2(wx - q.b.cx, wz - q.b.cz), fx = Math.sin(a), fz = Math.cos(a), P = B()._spots(g, q.b), dot = function (p) { return DX[p.e] * fx + DZ[p.e] * fz; }, go = [];
      q.men.forEach(function (u) { var p = H.outlook(g, u, P); if (p && dot(p) > H.LOOKS) return; go.push(u); if (p && dot(p) < 0.17) done.push(u); });
      if (!go.length) return;
      if (!P.some(function (p) { return dot(p) > H.LOOKS; })) { no++; return; }
      var r = H.send(g, go, q.b.cells.length > H.WING ? H.wing(q.b, cellX(go[0]), cellZ(go[0])) : q.b, { face: a, mode: 'normal' });
      r.went.forEach(function (u) { if (done.indexOf(u) < 0) done.push(u); }); n += r.went.length;
    });
    if (n) g.ui.toast(men_(n) + ' to the windows on that side'); else if (no) g.ui.toast('No window that way in this house');
    return done;
  };
  /** THE NEXT MAN TAKES THE WINDOW. Asked for a section that has somebody in a room without one, every two seconds or so (`_keepPlayerSections`). */
  H.relieve = function (g, sq) {
    var any = false;
    (sq.members || []).forEach(function (u) {
      if (u._room122 == null) return;
      if (!u.alive || u.downed || u._strSpot !== u._room122) { u._room122 = null; return; }           // fallen, or told something else
      any = true; if (u.path.length || !g._atStrSpot(u) || u.ccState === 'routed' || u.ccState === 'panicked') return;
      if (H.post(g, u, u.posture === 'ambush' ? 'ambush' : 'defend', u.posture === 'ambush' ? H.AMBUSH : 0)) u.explicit = false;
    });
    if (!any) sq._room122 = false;
  };
})();
