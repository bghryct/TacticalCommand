/* Round 122 — DEPLOY (`window.Deploy122`): the deployment phase before a battle, and the big arrow orders.
 *
 * The owner (24 Dec 2026): "I would like deployment phase on every map where it's like setting up in close combat" and
 * "You should be able to give big arrow orders during deployment to different groups."
 *
 *   Deploy122.begin(game, { onBegin })          the phase, for game.playerTeam, in Missions122.zoneRects(playerTeam)
 *   Deploy122.place(game, sq, x, z, opts)       the whole squad, instantly, in formation -> bool (`Deploy122.why` on a
 *        refusal: 'outside' | 'nobody' | 'no room'). opts: {face, lvl, posture: 'defend'|'ambush'|'hide'|null, dig, free,
 *        out}. On a house it calls Buildings122.seat (`out: true` keeps them outside it); `dig` digs them in at once on
 *        prepared ground (a zone rect with `prep: true`); refuses outside the side's zone unless `free`
 *   Deploy122.spots(game, sq, x, z, opts)       the same answer, nobody moved: [{u, x, z, L, y, face, seat}]
 *   Deploy122.uid(game, sq)                     the squad's id in a plan (TOE's `sq.uid`, or one given on first asking)
 *   Deploy122.addArrow(game, arrow) -> id       removeArrow([game,] id)  clearArrows([game,] team)  arrowsOf([game,] team)
 *
 *   game.plan122 = { arrows: [ { id, team, group: {name, squads: [uid...]}, kind, pts: [{x, z}...],
 *                    start: {at: 'H'} | {at: 'T', sec} | {at: 'phase', arrow: id, event: 'arrived'|'contact'|'taken'},
 *                    target: flag index | null, width } ] }
 *   kind: 'assault' | 'advance' | 'sbf' | 'recon' | 'flank' | 'hold' | 'follow' | 'withdraw' | 'reserve'
 *
 * WHO DRIVES A SECTION ON AN ARROW. `sq._arr122` (the arrow's id) takes it out of the commander's hands (`_aiSquadRecs`,
 * `_aiDoctrineFor`, `_playerAuto`) and the executor (`tick`, from `Game._updateRoutes`) gives it one task at a time
 * through `Game._squadTask`; `_runSquadTasks` carries the task out like any other section's. Never man by man. The
 * player's direct order takes his section off its arrow (`released`, from `_markPlayerOrder`). With `game.plan122` unset
 * nothing here runs and every seeded battle is what it was.
 */
(function () {
  'use strict';
  var D = window.Deploy122 = {};

  // ===========================================================================
  // GEOMETRY — pure, tested in node (tools/test_round122_deploy.js)
  // ===========================================================================
  function hy(x, z) { return Math.sqrt(x * x + z * z); }
  function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
  /** Length of a polyline. */
  function pathLen(p) { var s = 0; for (var i = 1; i < p.length; i++) s += hy(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return s; }
  /** The point `s` units along it, with the way it runs there. */
  function pathAt(p, s) {
    if (p.length < 2) return { x: p[0].x, z: p[0].z, dx: 0, dz: 0, i: 0 };
    if (s < 0) s = 0;
    for (var i = 1; i < p.length; i++) {
      var dx = p[i].x - p[i - 1].x, dz = p[i].z - p[i - 1].z, L = hy(dx, dz);
      if (L < 1e-6) continue;
      if (s <= L || i === p.length - 1) { var t = Math.min(1, s / L); return { x: p[i - 1].x + dx * t, z: p[i - 1].z + dz * t, dx: dx / L, dz: dz / L, i: i - 1 }; }
      s -= L;
    }
    var e = p[p.length - 1]; return { x: e.x, z: e.z, dx: 0, dz: 0, i: p.length - 2 };
  }
  /** How far along the polyline a point is, and how far off it. Between `s0` and `s1` when given: a path that comes back
   *  past itself must not put a section that is on its first leg on the last. */
  function pathProj(p, x, z, s0, s1) {
    var best = { s: 0, d: Infinity }, at = 0;
    if (p.length < 2) return { s: 0, d: hy(x - p[0].x, z - p[0].z) };
    for (var i = 1; i < p.length; i++) {
      var dx = p[i].x - p[i - 1].x, dz = p[i].z - p[i - 1].z, L = hy(dx, dz);
      if (L < 1e-6) continue;
      var lo = 0, hi = 1;
      if (s0 != null) { if (at + L < s0 && i < p.length - 1) { at += L; continue; } lo = cl((s0 - at) / L, 0, 1); }
      if (s1 != null) { if (at > s1) break; hi = Math.max(lo, cl((s1 - at) / L, 0, 1)); }
      var t = cl(((x - p[i - 1].x) * dx + (z - p[i - 1].z) * dz) / (L * L), lo, hi);
      var d = hy(x - p[i - 1].x - dx * t, z - p[i - 1].z - dz * t);
      if (d < best.d) best = { s: at + L * t, d: d };
      at += L;
    }
    return best;
  }
  /** How far ahead of `s` a section may be sent without cutting the corner by more than `off` units. */
  function pathReach(p, s, max, off) {
    var a = pathAt(p, s), tot = pathLen(p), good = s;
    for (var d = 3; d <= max + 0.01; d += 3) {
      var e = Math.min(tot, s + d), b = pathAt(p, e), dx = b.x - a.x, dz = b.z - a.z, L = hy(dx, dz), bad = false;
      for (var q = s; q < e && !bad; q += 2) {
        var m = pathAt(p, q);
        if (L > 1e-6 && Math.abs((m.x - a.x) * dz - (m.z - a.z) * dx) / L > off) bad = true;
      }
      if (bad) break;
      good = e;
      if (e >= tot) break;
    }
    return Math.max(good, Math.min(tot, s + 3));
  }
  /** A drawn stroke cut down to its corners (Ramer-Douglas-Peucker), ends kept. */
  function simplify(p, tol) {
    if (p.length < 3) return p.slice();
    var a = p[0], b = p[p.length - 1], dx = b.x - a.x, dz = b.z - a.z, L = hy(dx, dz), bi = -1, bd = tol;
    for (var i = 1; i < p.length - 1; i++) {
      var d = L < 1e-6 ? hy(p[i].x - a.x, p[i].z - a.z) : Math.abs((p[i].x - a.x) * dz - (p[i].z - a.z) * dx) / L;
      if (d > bd) { bd = d; bi = i; }
    }
    if (bi < 0) return [a, b];
    return simplify(p.slice(0, bi + 1), tol).slice(0, -1).concat(simplify(p.slice(bi), tol));
  }
  D.geom = { pathLen: pathLen, pathAt: pathAt, pathProj: pathProj, pathReach: pathReach, simplify: simplify };

  var KINDS = D.KINDS = ['assault', 'advance', 'sbf', 'recon', 'flank', 'hold', 'follow', 'withdraw', 'reserve'];
  D.KIND_NAME = { assault: 'Assault', advance: 'Advance', sbf: 'Support by fire', recon: 'Recon', flank: 'Flank', hold: 'Hold',
    follow: 'Follow', withdraw: 'Withdraw', reserve: 'Reserve' };
  var EVENTS = { arrived: 1, contact: 1, taken: 1 };

  // ===========================================================================
  // ZONES
  // ===========================================================================
  function M122() { return window.Missions122 || null; }
  /** The side's deployment rects: the mission's, else the ones the phase worked out, else null (no limit known). */
  D.zones = function (g, T) {
    var M = M122(), r = null, d = g.deployment;
    if (d && d.d122 && d.team === T && d.rects && d.rects.length) return d.rects;      // while the phase is open, the ground it opened on
    if (g.mission122 && M && M.zoneRects) r = M.zoneRects(T);
    if ((!r || !r.length) && g.deployment && g.deployment.rects && g.deployment.team === T) r = g.deployment.rects;
    return r && r.length ? r : null;
  };
  function inRects(rects, x, z) {
    for (var i = 0; i < rects.length; i++) if (x >= rects[i].x0 && x <= rects[i].x1 && z >= rects[i].z0 && z <= rects[i].z1) return rects[i];
    return null;
  }
  D.inRects = inRects;
  D.inZone = function (g, T, x, z) { var r = D.zones(g, T); return !r || !!inRects(r, x, z); };
  /** Prepared ground: a man can be dug in there before the battle. */
  D.prepAt = function (g, T, x, z) {
    var r = D.zones(g, T);
    if (!r) return g._defendingSide ? !!g._defendingSide(T) : false;
    for (var i = 0; i < r.length; i++) if (r[i].prep && x >= r[i].x0 && x <= r[i].x1 && z >= r[i].z0 && z <= r[i].z1) return true;
    return false;
  };
  /** A side's ground when no mission says: a box round its own men, cut at the halfway line toward the enemy and let
   *  out again to take in every man of its own (the campaign's rule since the deployment phase was written). */
  D.autoZone = function (g, T, pad) { return boxOf(g, T, g.units.filter(function (u) { return u.alive && u.team === T; }), pad); };
  function boxOf(g, T, own, pad) {
    if (!own.length) return null;
    var z = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }, i, u, p = pad == null ? 34 : pad, ox = 0, oz = 0, fx = 0, fz = 0, fn = 0;
    for (i = 0; i < own.length; i++) { u = own[i]; z.x0 = Math.min(z.x0, u.pos.x); z.x1 = Math.max(z.x1, u.pos.x); z.z0 = Math.min(z.z0, u.pos.z); z.z1 = Math.max(z.z1, u.pos.z); ox += u.pos.x; oz += u.pos.z; }
    ox /= own.length; oz /= own.length;
    z = { x0: z.x0 - p, x1: z.x1 + p, z0: z.z0 - p, z1: z.z1 + p };
    for (i = 0; i < g.units.length; i++) { u = g.units[i]; if (u.alive && u.team > 0 && areHostile(T, u.team)) { fx += u.pos.x; fz += u.pos.z; fn++; } }
    if (fn) {
      fx /= fn; fz /= fn;
      if (Math.abs(fx - ox) > Math.abs(fz - oz)) { var mx = (fx + ox) / 2; if (fx > ox) z.x1 = Math.min(z.x1, mx); else z.x0 = Math.max(z.x0, mx); }
      else { var mz = (fz + oz) / 2; if (fz > oz) z.z1 = Math.min(z.z1, mz); else z.z0 = Math.max(z.z0, mz); }
    }
    for (i = 0; i < own.length; i++) { u = own[i]; z.x0 = Math.min(z.x0, u.pos.x - 4); z.x1 = Math.max(z.x1, u.pos.x + 4); z.z0 = Math.min(z.z0, u.pos.z - 4); z.z1 = Math.max(z.z1, u.pos.z + 4); }
    // (round 122) AND NOBODY DEPLOYS AMONG THE ENEMY. The line half way cuts one axis only; a force that faces its enemy across a corner had some of him in its box (nine men at Pegasus
    // Bridge with formations). Each is cut off on the side that costs the least ground, never past one's own men; one who stands between them stays: no box is without him.
    var b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    own.forEach(function (q) { b.x0 = Math.min(b.x0, q.pos.x - 4); b.x1 = Math.max(b.x1, q.pos.x + 4); b.z0 = Math.min(b.z0, q.pos.z - 4); b.z1 = Math.max(b.z1, q.pos.z + 4); });
    g.units.forEach(function (q) {
      if (!q.alive || !(q.team > 0) || !areHostile(T, q.team)) return;
      var x = q.pos.x, y = q.pos.z, c = [];
      if (x < z.x0 || x > z.x1 || y < z.z0 || y > z.z1) return;
      if (x + 2 <= b.x0) c.push([(x + 2 - z.x0) * (z.z1 - z.z0), 'x0', x + 2]);
      if (x - 2 >= b.x1) c.push([(z.x1 - x + 2) * (z.z1 - z.z0), 'x1', x - 2]);
      if (y + 2 <= b.z0) c.push([(y + 2 - z.z0) * (z.x1 - z.x0), 'z0', y + 2]);
      if (y - 2 >= b.z1) c.push([(z.z1 - y + 2) * (z.x1 - z.x0), 'z1', y - 2]);
      c.sort(function (p, r) { return p[0] - r[0]; });
      if (c.length) z[c[0][1]] = c[0][2];
    });
    var lim = HALF - 3;
    return { x0: cl(z.x0, -lim, lim), x1: cl(z.x1, -lim, lim), z0: cl(z.z0, -lim, lim), z1: cl(z.z1, -lim, lim), prep: g._defendingSide ? !!g._defendingSide(T) : false };
  }
  /** …AND IN AS MANY BOXES AS IT TAKES. At the Berlin Zoo and the Grain Elevator the player's men stand on several sides of the enemy, and any one box round
   *  them holds twenty or thirty of his: they could be deployed in his cellars. Where the one box has enemies in it the force is parted, at the gap with
   *  the most of them in it (else at its widest), and each part gets a box of its own, until no box has any or a part cannot be parted further. */
  D.autoZones = function (g, T, pad) {
    var own = g.units.filter(function (u) { return u.alive && u.team === T; }), foes = g.units.filter(function (u) { return u.alive && u.team > 0 && areHostile(T, u.team); }), out = [];
    var held = function (z) { var n = 0; foes.forEach(function (f) { if (inRects([z], f.pos.x, f.pos.z)) n++; }); return n; };
    var part = function (men, depth) {
      var z = boxOf(g, T, men, pad), n, best = null;
      if (!z) return;
      if (!(n = held(z)) || depth > 6 || men.length < 2) { out.push(z); return; }
      ['x', 'z'].forEach(function (k) {
        var m = men.slice().sort(function (p, q) { return p.pos[k] - q.pos[k]; });
        for (var i = 1; i < m.length; i++) {
          var a = m[i - 1].pos[k], b = m[i].pos[k], w = b - a, c = 0;
          if (w < 4) continue;
          foes.forEach(function (f) { if (f.pos[k] > a && f.pos[k] < b && inRects([z], f.pos.x, f.pos.z)) c++; });
          if (!best || c > best.c || (c === best.c && w > best.w)) best = { c: c, w: w, a: m.slice(0, i), b: m.slice(i) };
        }
      });
      if (!best) { out.push(z); return; }
      part(best.a, depth + 1); part(best.b, depth + 1);
    };
    part(own, 0);
    return out.filter(function (z, i) { return !out.some(function (q, k) { return k !== i && q.x0 <= z.x0 && q.x1 >= z.x1 && q.z0 <= z.z0 && q.z1 >= z.z1 && (k < i || q.x0 < z.x0 || q.x1 > z.x1 || q.z0 < z.z0 || q.z1 > z.z1); }); });      // (one inside another is not drawn twice)
  };

  // ===========================================================================
  // PLACING A SQUAD
  // ===========================================================================
  D.why = '';
  function menOf(sq) {
    return (sq.members || sq).filter(function (u) { return u.alive && !u.downed && !u.embarkedIn && !u.surrendered && !u.crewBailed; });
  }
  D.menOf = menOf;
  function isHull(u) { return !!(u.def.vehicle || u.def.towed); }

  /** WHERE A MAN CAN BE REACHED. Every cell a man on foot can walk to from the open ground of the map, so nobody is put
   *  in a sealed yard or on an island. One flood a map, done again when a wall has gone up or come down. */
  D.openGround = function (g) {
    var S = g.structures, C = g._d122Open, stamp = (g.mapDef ? g.mapDef.name : '') + '|' + GRID + '|' + (g._mapStamp122 || 0) + '|' + (S && S.any ? 1 : 0);
    if (C && C.stamp === stamp && C.units === g.units && !D._floodAgain) return C;
    D._floodAgain = false;
    var N = GRID, id = new Int32Array(N * N), P = g.pathfinder, st = new Int32Array(N * N), best = 0, bn = 0, k = 0, size = [0], was = P.foot;
    var DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1];
    P.foot = true;
    try {
      for (var i0 = 0; i0 < N * N; i0++) {
        if (id[i0] || !P.passable(i0 % N, (i0 / N) | 0)) continue;
        var top = 0, n = 0; k++; st[top++] = i0; id[i0] = k;
        while (top) {
          var c = st[--top], x = c % N, z = (c / N) | 0; n++;
          for (var e = 0; e < 4; e++) {
            var nx = x + DX[e], nz = z + DZ[e];
            if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
            var j = nz * N + nx;
            if (id[j] || !P.canStep(x, z, nx, nz, 0)) continue;
            id[j] = k; st[top++] = j;
          }
        }
        size[k] = n; if (n > bn) { bn = n; best = k; }
      }
    } finally { P.foot = was; }
    return (g._d122Open = { stamp: stamp, units: g.units, id: id, main: best, n: bn, size: size });
  };
  /** OPEN: a piece of ground of a twentieth of the largest and more. Driel has the Rhine across it and no bridge: the smaller bank was "no room", and nine of eleven sections got no place. A sealed yard stays shut. */
  function openCell(O, i) { return O.id[i] === O.main || !!(O.size && O.size[O.id[i]] >= O.n / 20); }
  /** Can a side be put on this cell, with that zone? The largest piece always; another one where it makes up a quarter of the zone and more. A closed corner inside a zone is no place to deploy: nobody gets out of it. */
  function standable(O, i, rects) {
    if (O.id[i] === O.main) return true;
    if (!openCell(O, i)) return false;
    if (!rects) return true;                                  // (`replay`: where he stood)
    var C = O.zp || (O.zp = new WeakMap()), n = C.get(rects), all = 0;
    if (!n) {
      C.set(rects, n = {});
      rects.forEach(function (r) { for (var z = r.z0 + TILE; z < r.z1; z += TILE * 2) for (var x = r.x0 + TILE; x < r.x1; x += TILE * 2) { var gx = worldToCell(x), gz = worldToCell(z), j = gz * GRID + gx; if (!inGrid(gx, gz) || !openCell(O, j)) continue; n[O.id[j]] = (n[O.id[j]] || 0) + 1; all++; } });
      for (var k in n) n[k] = n[k] * 4 >= all;
    }
    return !!n[O.id[i]];
  }
  D.standable = standable;
  /** The piece somebody stands on (the largest, where he stands in none: in a house). */
  function pieceAt(O, x, z) { var gx = worldToCell(x), gz = worldToCell(z), i = gz * GRID + gx; return inGrid(gx, gz) && openCell(O, i) ? O.id[i] : O.main; }
  /** Can this unit stand in this cell before the battle: on ground it can cross, out of the water, out of every wall and
   *  house, reachable from the rest of the field, and nobody else's. */
  function cellFor(g, O, u, gx, gz, used, rects) {
    if (gx < 1 || gz < 1 || gx > GRID - 2 || gz > GRID - 2) return false;
    var i = gz * GRID + gx, P = g.pathfinder, S = g.structures, T = g.terrain, hull = isHull(u);
    if (used.has(i) || !standable(O, i, rects)) return false;
    if (rects && !inRects(rects, cellCenter(gx), cellCenter(gz))) return false;
    if (T.typeAt(gx, gz) === TYPE.water || !T.typePassable(gx, gz)) return false;
    if (S && S.any && S.has(gx, gz) && (hull || S.insideAt(gx, gz, 0) > 0.2)) return false;
    if (!P.passable(gx, gz) && (hull || !(g.obstacles.footThrough && g.obstacles.footThrough(gx, gz)))) return false;
    if (hull) for (var e = 0; e < 4; e++) {               // a hull is wider than a cell's middle: no wall or house against its flank
      var nx = gx + (e === 0 ? 1 : e === 1 ? -1 : 0), nz = gz + (e === 2 ? 1 : e === 3 ? -1 : 0);
      if (!P.passable(nx, nz) || (S && S.any && S.has(nx, nz)) || T.typeAt(nx, nz) === TYPE.water) return false;
    }
    return true;
  }
  function nearCell(g, O, u, x, z, used, rects, R) {
    var gx = worldToCell(x), gz = worldToCell(z);
    if (cellFor(g, O, u, gx, gz, used, rects)) return { x: gx, z: gz };
    for (var r = 1; r <= R; r++) {
      var best = null, bd = Infinity;
      for (var dz = -r; dz <= r; dz++) for (var dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        var d = dx * dx + dz * dz;
        if (d < bd && cellFor(g, O, u, gx + dx, gz + dz, used, rects)) { bd = d; best = { x: gx + dx, z: gz + dz }; }
      }
      if (best) return best;
    }
    return null;
  }
  /** Who stands where round the point: the guns in the middle of the front rank, the leader behind it. A squad told to
   *  hold (`thin`) lies in one rank, any other stands in two; hulls 20 m apart in a line. */
  function pattern(men, thin) {
    var hulls = men.filter(isHull), foot = men.filter(function (u) { return !isHull(u); }), out = [], i, n;
    var heavy = function (u) { return u.def.kind === 'hmg' || u.def.autoRifle || u.def.kind === 'mortar'; };
    foot = foot.slice().sort(function (a, b) { return (heavy(b) ? 1 : 0) - (heavy(a) ? 1 : 0); });
    var lead = null;
    for (i = 0; i < foot.length; i++) if (foot[i].def.aura || foot[i].def.kind === 'officer') { lead = foot.splice(i, 1)[0]; break; }
    n = foot.length;
    var ranks = thin ? 1 : n > 5 ? 2 : 1, per = Math.max(1, Math.ceil(n / ranks)), step = 1.5 * (thin ? 1.35 : 1), order = [];
    for (i = 0; i < per; i++) order.push(((i + 1) >> 1) * (i % 2 ? -1 : 1));      // from the middle outward
    for (i = 0; i < n; i++) {
      var row = (i / per) | 0;
      out.push({ u: foot[i], lat: order[i % per] * step + (row ? step * 0.5 : 0), back: row * 2.2 });
    }
    if (lead) out.push({ u: lead, lat: 0.4, back: (n ? ranks * 2.2 : 0) + (n ? 0.8 : 0) });
    var hb = foot.length || lead ? ranks * 2.2 + 4 : 0;
    for (i = 0; i < hulls.length; i++) out.push({ u: hulls[i], lat: ((i + 1) >> 1) * (i % 2 ? -1 : 1) * 5, back: hb });
    return out;
  }
  D.pattern = pattern;

  function occupiedCells(g, men) {
    var mine = new Set(men), used = new Set();
    for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (!u.alive || u.embarkedIn || mine.has(u)) continue; var c = worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x); used.add(c); if (isHull(u)) { used.add(c - 1); used.add(c + 1); for (var k = -1; k <= 1; k++) { used.add(c + GRID + k); used.add(c - GRID + k); } } }   // a hull takes the ground round it too
    return used;
  }
  /** Which openings of a house these men would take, nobody moved: `Buildings122.seat` run on a copy of itself whose
   *  hand writes down each man's place instead of putting him there. */
  D.seatSpots = function (g, men, x, z, o) {
    var B = window.Buildings122, out = [];
    if (!B) return out;
    var dry = Object.create(B);
    dry._put = function (g2, u, p) {
      out.push({ u: u, x: p.px, z: p.pz, L: p.L, y: g2.groundYAt(p.px, p.pz, p.L), face: Math.atan2(p.e === 1 ? 1 : p.e === 3 ? -1 : 0, p.e === 0 ? -1 : p.e === 2 ? 1 : 0),
        seat: true, ox: p.ox, oy: p.oy, oz: p.oz, kind: p.kind });
    };
    dry._seatProp = function (g2, men2, b, o2) {
      var fl = b.prop.slots.filter(function (s) { return !s.taken || men2.indexOf(s.taken) >= 0; });
      if (o2.lvl != null && o2.lvl >= 0) fl.sort(function (p, q) { return Math.abs(p.floor - o2.lvl) - Math.abs(q.floor - o2.lvl); });
      for (var i = 0; i < men2.length && i < fl.length; i++) out.push({ u: men2[i], x: fl[i].pos.x, z: fl[i].pos.z, L: 0, y: fl[i].pos.y, face: fl[i].face, seat: true, prop: true });
      return out.length;
    };
    dry.seat(g, men, x, z, { lvl: o && o.lvl != null ? o.lvl : -1, face: o && typeof o.face === 'number' ? o.face : undefined, tol: 0 });
    return out;
  };
  /** The house the point is on. Or the one whose MIDDLE the caller gave: the middle of an L-shaped house is its yard. */
  function houseAt(g, x, z) {
    var B = window.Buildings122, b = B ? B.buildingAt(x, z, 0) : null;
    if (b || !B) return b;
    b = B.buildingAt(x, z, 6);
    return b && hy(b.cx - x, b.cz - z) < 0.3 ? b : null;
  }
  /** A point inside it, for the calls that ask which house a point is on. */
  function inHouse(b) { return { x: cellCenter(b.cells[0].x), z: cellCenter(b.cells[0].z) }; }
  D.houseAt = houseAt;
  /** The way a squad faces when nobody says: toward the enemy. */
  D.faceFoe = function (g, T, x, z) {
    var fx = 0, fz = 0, n = 0;
    for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (u.alive && u.team > 0 && areHostile(T, u.team)) { fx += u.pos.x; fz += u.pos.z; n++; } }
    return n ? Math.atan2(fx / n - x, fz / n - z) : 0;
  };

  /** WHERE EVERYBODY WOULD STAND, for several squads put down together: the ghosts and the placing are this one answer.
   *  `items`: [{sq, x, z, o}] -> each with `spots` ([{u, x, z, L, y, face, seat}]) or `why` it cannot. Squads sent to one
   *  house share its openings in one asking; nobody is given a cell another of them has; and a squad that cannot be put
   *  there keeps the ground it stands on now. */
  D.plot = function (g, items) {
    var O = D.openGround(g), i, tries = 0;
    items.forEach(function (it) {
      it.o = it.o || {}; it.why = ''; it.spots = null; it.men = menOf(it.sq);
      if (!it.men.length) { it.why = 'nobody'; return; }
      var T = it.men[0].team;
      it.rects = it.o.free ? null : D.zones(g, T);
      if (!it.o.free && !D.inZone(g, T, it.x, it.z)) { it.why = 'outside'; return; }
      it.face = typeof it.o.face === 'number' ? it.o.face : D.faceFoe(g, T, it.x, it.z);
      it.house = it.o.out ? null : houseAt(g, it.x, it.z);
      if (it.house && it.rects && !inRects(it.rects, it.house.cx, it.house.cz)) { it.why = 'outside'; it.house = null; }     // a house on the line belongs to the side its middle is on
    });
    for (var again = true; again && tries++ < 6;) {
      again = false;
      var go = items.filter(function (it) { return !it.why; }), men = new Set(), houses = new Map();
      go.forEach(function (it) { it.men.forEach(function (u) { men.add(u); }); it.spots = []; if (it.house) { if (!houses.has(it.house.id)) houses.set(it.house.id, []); houses.get(it.house.id).push(it); } });
      var used = occupiedCells(g, men), claims = [];
      men.forEach(function (u) { claims.push(u, u._strSpot); u._strSpot = null; });      // the moving men hold no window while the others choose
      try {
        houses.forEach(function (list) {
          var all = []; list.forEach(function (it) { all = all.concat(it.men); });
          var q = inHouse(list[0].house), P = D.seatSpots(g, all, q.x, q.z, { lvl: list[0].o.lvl, face: list[0].face });
          list.forEach(function (it) { it.spots = P.filter(function (p) { return it.men.indexOf(p.u) >= 0; }); });
        });
      } finally { for (i = 0; i < claims.length; i += 2) claims[i]._strSpot = claims[i + 1]; }
      for (i = 0; i < go.length; i++) if (!ground(g, O, go[i], used)) { again = true; break; }
    }
    return items;
  };
  /** The men of one squad the house has no room for, or all of them in the open. */
  function ground(g, O, it, used) {
    var seated = new Set(it.spots.map(function (p) { return p.u; })), left = it.men.filter(function (u) { return !seated.has(u); });
    if (!left.length) return true;
    var o = it.o, b = it.house, thin = !!(o.dig || o.posture === 'defend' || o.posture === 'ambush'), rects = it.rects;
    var fx = Math.sin(it.face), fz = Math.cos(it.face), rx = Math.cos(it.face), rz = -Math.sin(it.face), ax = it.x, az = it.z;
    if (b) {                                              // behind it, away from the enemy
      var back = Math.abs(fx) * (b.x1 - b.x0) / 2 + Math.abs(fz) * (b.z1 - b.z0) / 2 + 2.2;
      ax = b.cx - fx * back; az = b.cz - fz * back;
      if (rects && !inRects(rects, ax, az)) { ax = it.x; az = it.z; }
    }
    var P = pattern(left, thin), mine = [];
    P.sort(function (p, q) { return (isHull(q.u) ? 1 : 0) - (isHull(p.u) ? 1 : 0) || Math.abs(p.lat) + p.back - Math.abs(q.lat) - q.back; });
    for (var i = 0; i < P.length; i++) {
      var p = P[i], c = nearCell(g, O, p.u, ax + rx * p.lat - fx * p.back, az + rz * p.lat - fz * p.back, used, rects, 9);
      if (!c) { it.why = 'no room'; it.spots = null; return false; }
      mine.push(c.z * GRID + c.x); used.add(c.z * GRID + c.x);
      if (isHull(p.u)) for (var e = -1; e <= 1; e++) for (var f = -1; f <= 1; f++) used.add((c.z + e) * GRID + c.x + f);   // room to walk round it
      var wx = cellCenter(c.x), wz = cellCenter(c.z);
      if (!isHull(p.u) && open9(g, c.x, c.z)) {            // off the cell's middle, or a rank of men is a row of pegs
        var h = ((p.u.id || i) * 2654435761) >>> 0;
        wx += ((h & 255) / 255 - 0.5) * 0.7; wz += (((h >> 8) & 255) / 255 - 0.5) * 0.7;
      }
      it.spots.push({ u: p.u, x: wx, z: wz, L: 0, y: g.groundYAt(wx, wz, 0), face: it.face, seat: false });
    }
    return true;
  }
  /** Where each man of one squad would stand. Null with `D.why` set when they cannot be put there. */
  D.spots = function (g, sq, x, z, o) { var it = D.plot(g, [{ sq: sq, x: x, z: z, o: o }])[0]; D.why = it.why; return it.why ? null : it.spots; };
  /** Nothing in the nine cells round it: no wall, no prop. */
  function open9(g, x, z) {
    var S = g.structures, OB = g.obstacles.occupied;
    for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) {
      if (!inGrid(x + dx, z + dz)) return false;
      if ((S && S.any && S.has(x + dx, z + dz)) || OB[(z + dz) * GRID + x + dx]) return false;
    }
    return true;
  }

  /** One man, put down: no walk, no path, nothing left of what he was doing. */
  function putMan(g, u, x, z, L, face) {
    if (u.garrison && g._exitBuilding) g._exitBuilding(u);
    if (u.dugin || u.digT > 0) u._clearDigIn();
    u.path = []; u.pathIdx = 0; u.queue = []; u.state = 'idle'; u.target = null; u.groundAtk = null; u.explicit = false;
    u._assault = null; u._stack = null; u._gunSpot = null; u._strSpot = null; u._bound = null; u._coverGoal = null; u._pendingCover = false;
    u._ccArrive = null; u._anchorL = null; u._enterTarget = null; u.hold = false; u._pOrd = null; u._lastOrderT = undefined;
    if (u.setupT > 0) u.setupT = 0; if (u.limbered) u.limbered = false;      // a gun put somewhere before the battle is in action there
    u.lvl = L; u.pos.set(x, g.groundYAt(x, z, L), z); u.anchor.copy(u.pos);
    u.face = u.targetFace = face;
    if (u.mesh) { u.mesh.position.copy(u.pos); u.mesh.rotation.y = face; }
  }
  D.putMan = putMan;
  /** Dug in before the battle: the hole and its spoil, as `_prepareDefence` gives a defence that has had all night. */
  D.digMan = function (g, u) {
    if (u.def.vehicle) return false;
    if (!u.dugin) { u.dugin = 0.85; u.digT = -1; }
    var S = g.structures, indoors = u.garrison || (u.lvl || 0) > 0 || (S && S.any && S.insideAt(worldToCell(u.pos.x), worldToCell(u.pos.z), u.lvl || 0) > 0);
    if (!indoors && u._foxClaim && !(u._foxSlot >= 0)) u._foxSlot = u._foxClaim();
    if (u.posture !== 'ambush' && u.posture !== 'hide') u.posture = 'defend';
    u.hold = true; u.anchor.copy(u.pos);
    return true;
  };
  /** A squad's standing order before the battle, the Close Combat ones: Defend, Ambush (fire held to thirty metres),
   *  Hide (fire held altogether); null gives it back to normal. Where each man is, his hole and his window stay. */
  function stanceMan(u, p) {
    var dug = u.dugin, claim = u._strSpot, al = u._anchorL, f = u.face, gar = u.garrison;
    u._setPosture(p === 'defend' || p === 'ambush' || p === 'hide' ? p : 'normal');
    if (p === 'ambush') u.ccAmbushR = 30 / METERS_PER_UNIT;
    u.dugin = dug; u._strSpot = claim; u._anchorL = al; u.face = u.targetFace = f;
    if (dug || claim != null || gar) { u.hold = true; if (u.posture === 'normal') u.posture = 'defend'; }
  }
  D.stance = function (g, sq, p) {
    menOf(sq).forEach(function (u) { stanceMan(u, p); });
    if (sq.members) sq._stance122 = p || null;
  };

  // ---- a post given before the battle ------------------------------------------------
  var POST = {
    EVERY: 0.5, CALM_S: 8, AGAIN_S: 10,
    FOE_R: 10,           // u: an enemy known this near his window has it
    LOST_S: 60,          // s of that, or of a post that burns or has come down: it is lost
    LOOK_S: 2.5,         // s between looks for a window that sees the enemy; four times that when none does
    REACH: 40,           // u: the enemy who matters to a house (`SHUFFLE_R`)
    KNOWN_S: 25,         // s an enemy's last known place is worth turning to
    QUIET_S: 60,         // s with nobody known in reach: back to the window he was given
    TRY: 10,             // windows looked out of in one look
    // in the open
    PATCH: 3.75,         // u, fifteen metres: his post is that much ground round the place he was given
    SNAP: 2,             // cells looked over for cover in it
    CALM_OPEN_S: 20,     // s without a shot at him before a man who has run thinks of going back
    EYES_R: 75, EYES_S: 30,   // an enemy known this near, this lately, may see him on the way
    DIG: 0.45            // under this much cover he digs
  }, EDGE = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  /** The standing order of a squad the player put down with one (`D.closing`): Close Combat's Defend, Ambush or Hold fire,
   *  and where each man was told to stand. An order given in a battle ends for a man whose nerve breaks for a moment (round
   *  110, `Unit._pOrdOut`) and he recovers as the commander's: squads put into houses by hand were on "Holding the line"
   *  and out in the street minutes after the first fire reached them. This one ends with him, or with a new order. */
  D.post = function (g, s) {
    var men = menOf(s), k = s._stance122, o = { k: k, t: g.time, tgt: null, men: men };
    men.forEach(function (u) { u._pOrd = o; u._pOrdOffT = 0; u._pSplit = false; });
    // IN A HOUSE a post is a window (below). IN THE OPEN it is a patch of ground (`inOpen`, behind `game.openPost122`): kept as a
    // point it walked men out of the cover they had found under fire and back across the open: 78 of 105 lost against 43.
    var foot = men.filter(function (u) { return !u.def.vehicle && !u.def.towed; }), seated = foot.filter(function (u) { return u._strSpot != null && !u.garrison; });
    if (!seated.length || seated.length * 2 < foot.length) {
      if (g.openPost122 !== true || !foot.length) return;
      o.post122 = true; var Q = g.posts122 = g.posts122 || new Map();
      foot.forEach(function (u) { if (!u.garrison) Q.set(u, { open: true, x: u.pos.x, z: u.pos.z, L: 0, key: null, k: k, t: g.time, next: 0, bad: 0, sited: !!u.dugin }); });
      return;
    }
    o.post122 = true;
    var P = g.posts122 = g.posts122 || new Map();
    foot.forEach(function (u, n) {
      if (u.garrison) return;                                                 // (he does not walk back to a window)
      var by = u, bd = Infinity; if (u._strSpot == null) seated.forEach(function (v) { var d = hy(v.pos.x - u.pos.x, v.pos.z - u.pos.z); if (d < bd) { bd = d; by = v; } });   // no window for him: his place is beside a man who has one
      P.set(u, placeOf(g, u, by, k, n));
    });
  };
  /** His post: his own window, or the place beside `by` for a man who has none. */
  function placeOf(g, u, by, k, n) {
    var B = window.Buildings122, key = u._strSpot != null ? u._strSpot : null, h = key != null && B ? B.buildingAt(u.pos.x, u.pos.z, 0) : null, at = { x: by.pos.x, z: by.pos.z, L: by.lvl | 0, key: key };
    return { x: at.x, z: at.z, L: at.L, key: key, first: at, f: u.face, h: h && !h.prop ? h.id : 0, k: k, t: g.time, next: 0, bad: 0, look: g.time + n * 0.3 % POST.LOOK_S, quiet: g.time };
  }
  /** A lone man the battle folds into a posted section is on its order too: without it he alone was the commander's. */
  function joined(g, P) {
    var seen = new Map(); P.forEach(function (p, u) { if (u.squad && u._pOrd && u._pOrd.post122 && u.alive && !seen.has(u.squad)) seen.set(u.squad, [u, p]); });
    seen.forEach(function (q, sq) {
      (sq.members || []).forEach(function (v) {
        if (P.has(v) || v._pOrd || !v.alive || v.downed || v.surrendered || v.embarkedIn || v.garrison || v.def.vehicle || v.def.towed || v._lastOrderT === -99) return;   // (-99: the player has handed him back to Auto)
        v._pOrd = q[0]._pOrd; v._pOrd.men.push(v); v._pOrdOffT = 0; P.set(v, q[1].open ? { open: true, x: q[0].pos.x, z: q[0].pos.z, L: 0, key: null, k: q[1].k, t: g.time, next: 0, bad: 0, sited: false } : placeOf(g, v, v._strSpot != null ? v : q[0], q[1].k, 1));
      });
    });
  }
  /** Does the way he has just been given leave the house? (Its stairs are in it.) */
  D.leaves = function (g, u) {
    var S = g.structures, x = u.pos.x, z = u.pos.z, L = u.lvl | 0;
    for (var i = 0; i < u.path.length; i++) {
      var w = u.path[i], n = Math.max(1, Math.ceil(hy(w.x - x, w.z - z) / (TILE * 0.5)));
      for (var k = 1; k <= n; k++) { var cx = worldToCell(x + (w.x - x) * k / n), cz = worldToCell(z + (w.z - z) * k / n); if (!S.has(cx, cz) || S.insideAt(cx, cz, L) < 0.35) return true; }
      x = w.x; z = w.z; if (w.lvl !== undefined) L = w.lvl | 0;
    }
    return false;
  };
  /** Can an enemy his side knows of see him on the way he has just been given? */
  D.wayseen = function (g, u) {
    var ix = g._knownIndex(u.team), E = [], i, n = 0, x = u.pos.x, z = u.pos.z, H = g.terrain;
    for (i = 0; i < ix.n; i++) if (g.time - ix.t[i] < POST.EYES_S && hy(ix.x[i] - x, ix.z[i] - z) < POST.EYES_R) E.push([ix.x[i], ix.z[i], hy(ix.x[i] - x, ix.z[i] - z)]);
    if (!E.length) return false;
    E.sort(function (a, b) { return a[2] - b[2]; }); E.length = Math.min(E.length, 5);
    for (i = 0; i < u.path.length && n < 14; i++) {
      var w = u.path[i], m = Math.max(1, Math.ceil(hy(w.x - x, w.z - z) / 4));
      for (var k = 1; k <= m && n < 14; k++, n++) {
        var px = x + (w.x - x) * k / m, pz = z + (w.z - z) * k / m, py = H.heightAt(px, pz) + MARK_H;
        for (var e = 0; e < E.length; e++) if (g.sightClear(E[e][0], H.heightAt(E[e][0], E[e][1]) + EYE_H, E[e][1], px, py, pz)) return true;
      }
      x = w.x; z = w.z;
    }
    return false;
  };
  /** Send him to a place of his post. `indoors`: only by a way that stays in the house; `hidden`: only by one no known enemy
   *  sees. Refused, he is as he was. */
  function toPost(g, u, q, indoors, hidden) {
    var was = g._aiOrders, k = { s: u._strSpot, d: u.dugin, p: u.posture, h: u.hold, a: u.ccAmbushR, l: u._anchorL, f: u.targetFace }, go = function () { u.orderMove(q.x, q.z, false, indoors ? 'fast' : 'normal', q.L); };
    g._aiOrders = true;
    try { if (u.squad && u.squad.internal) u.squad.internal(go); else go(); } finally { g._aiOrders = was; }
    if (!u.path.length || (indoors && (u._pathPartial || D.leaves(g, u))) || (hidden && (u._pathPartial || D.wayseen(g, u)))) {
      u.path = []; u.state = 'idle'; u.explicit = false; u._strSpot = k.s; u.dugin = k.d; u.posture = k.p; u.hold = k.h; u.ccAmbushR = k.a; u._anchorL = k.l; u.targetFace = k.f; u.anchor.copy(u.pos);
      return false;
    }
    if (q.key != null) u._strSpot = q.key;
    u.explicit = false; u._pendingCover = true;
    return true;
  }
  /** Can the enemy at (x, y, z) be seen out of this opening? */
  function outOf(g, s, x, y, z) {
    var d = EDGE[s.e], dx = x - s.ox, dz = z - s.oz, l = hy(dx, dz) || 1;
    return (dx * d[0] + dz * d[1]) / l > 0.3 && g.sightClear(s.ox + d[0] * 0.06, s.oy, s.oz + d[1] * 0.06, x, y, z);
  }
  /** DEFEND THIS HOUSE IS FIGHT FROM IT. A man who has to stay at the one window he was given sits safe behind a wall with
   *  the enemy on its other side (four battles, 35 men posted: two rounds). So with an enemy known in reach whom he cannot
   *  see he goes to a window of the SAME HOUSE that sees him, up or down its stairs but never through the street, the
   *  asked side before the others; and after a minute of quiet he is back at the window he was given. An ambush moves too,
   *  and holds its fire by its own rule. No window sees the enemy: he stays, and his silence is no fault. */
  function atWindow(g, u, p, claimed) {
    var now = g.time, B = window.Buildings122; if (!p.h || !B || now < p.look || (u.suppression || 0) > 0.7) return false;
    p.look = now + POST.LOOK_S;
    if (u._winT != null && now - u._winT < POST.LOOK_S * 2) { p.quiet = now; return false; }          // he is firing out already
    var foe = g._knownFoeAt(u.team, p.first.x, p.first.z, Math.min(u.def.rng || 20, POST.REACH), POST.KNOWN_S);
    if (!foe) {
      if (p.key === p.first.key || now - p.quiet < POST.QUIET_S || claimed.has(p.first.key) || !g._strSpotSound(p.first.key) || !toPost(g, u, p.first, true)) return false;
      p.x = p.first.x; p.z = p.first.z; p.L = p.first.L; p.key = p.first.key; p.moved = true; return true;
    }
    p.quiet = now;
    var fx = foe.pos ? foe.pos.x : foe.x, fz = foe.pos ? foe.pos.z : foe.z, fy = Math.max(foe.y || -Infinity, g.terrain.heightAt(fx, fz)) + MARK_H, C = g.posts122.spots = g.posts122.spots || new Map(), c = C.get(p.h), i;
    if (!c || now - c.t > 4) { var b = B.buildingAt(p.first.x, p.first.z, 0); c = { t: now, P: b && !b.prop && b.id === p.h ? B._spots(g, b) : [] }; C.set(p.h, c); }
    for (i = 0; i < c.P.length; i++) if (c.P[i].key === u._strSpot && outOf(g, c.P[i], fx, fy, fz)) return false;             // he sees him from here
    var ax = Math.sin(p.f), az = Math.cos(p.f), L = u.lvl | 0, W = c.P.filter(function (s) { return s.key !== u._strSpot && !claimed.has(s.key); });
    W.forEach(function (s) { s._c = hy(s.px - u.pos.x, s.pz - u.pos.z) + 5 * Math.abs(s.L - L) - 1.5 * (EDGE[s.e][0] * ax + EDGE[s.e][1] * az) + (s.kind === 'door' ? 2 : 0); });
    W.sort(function (m, n) { return m._c - n._c || m.key - n.key || m.e - n.e; });
    for (var tried = 0, ways = 0; tried < W.length && tried < POST.TRY && ways < 2; tried++) {
      var s = W[tried]; if (!outOf(g, s, fx, fy, fz)) continue;
      ways++;
      var q = { x: cellCenter(s.x), z: cellCenter(s.z), L: s.L, key: s.key }; if (!toPost(g, u, q, true)) continue;
      p.x = q.x; p.z = q.z; p.L = q.L; p.key = q.key; p.moved = true; return true;
    }
    p.look = now + POST.LOOK_S * 4;
    return false;
  }
  /** THE COMPUTER'S MAN IN A HOUSE CHANGES WINDOWS IN HIS HOUSE (main; `game.ownWin122`, asked by `Game._windowShuffle`). Round 110 sent a
   *  man with an enemy known within 160 m to the nearest opening within 18 m that looked roughly that way, of whichever house: 40 times
   *  in ten minutes of Cologne, 15 of them across the street into another house, and 2 of the 40 saw the enemy afterwards (CITY-B); five
   *  men of an outpost left their windows before they had fired. As for the player's posted men (`atWindow`): a window of HIS house, by
   *  its stairs, that SEES the enemy, or he stays. A man in a room without an opening takes any free one of the house, the enemy's side
   *  first. Of three or more of a section in a house a quarter, one at least, keep the sides where no enemy is known. True: he goes. */
  D.side = function (g, u, foe, claimed) {
    var B = window.Buildings122, L = u.lvl | 0, id = B ? B._hid(g, worldToCell(u.pos.x), worldToCell(u.pos.z)) : 0, now = g.time;
    if (!id || (u.path && u.path.length)) return false;
    var cell = function (o) { return ((o.lvl | 0) * GRID + worldToCell(o.pos.z)) * GRID + worldToCell(o.pos.x); }, C = g.side122 || (g.side122 = new Map()), c = C.get(id);
    if (!c || now - c.t > 8 || now < c.t) { var b = B.buildingAt(u.pos.x, u.pos.z, 0); C.set(id, c = { t: now, P: b && !b.prop && b.id === id ? B._spots(g, b) : [] }); }
    var fx = foe.pos ? foe.pos.x : foe.x, fz = foe.pos ? foe.pos.z : foe.z, fy = Math.max(foe.y || -Infinity, g.terrain.heightAt(fx, fz)) + MARK_H;
    // what a man on cell `key` has: 0 no opening, 1 one that does not see the enemy, 2 one that does
    var has = function (key) { var o = 0; for (var i = 0; i < c.P.length; i++) if (c.P[i].key === key) { o = 1; if (outOf(g, c.P[i], fx, fy, fz)) return 2; } return o; };
    var here = has(cell(u)), mates = (u.squad && u.squad.members || []).filter(function (o) { return o !== u && o.alive && !o.downed && B.inHouse(g, o, id); }), busy = new Set();
    if (here === 2) return false;
    if (here === 1 && mates.length >= 2) {
      var guards = mates.filter(function (o) { return !(o.path && o.path.length) && has(cell(o)) === 1; }).length;
      if (guards < Math.max(1, Math.floor((mates.length + 1) / 4))) return false;
    }
    mates.forEach(function (o) { if (!(o.path && o.path.length)) busy.add(cell(o)); });
    var W = c.P.filter(function (s) { return s.key !== cell(u) && !claimed.has(s.key) && !busy.has(s.key); }), alt = null;
    W.forEach(function (s) { s._c = hy(s.px - u.pos.x, s.pz - u.pos.z) + 5 * Math.abs(s.L - L) + (s.kind === 'door' ? 2 : 0); });
    W.sort(function (m, n) { return m._c - n._c || m.key - n.key || m.e - n.e; });
    var go = function (s) { return toPost(g, u, { x: cellCenter(s.x), z: cellCenter(s.z), L: s.L, key: s.key }, true); };
    for (var tried = 0, ways = 0; tried < W.length && tried < POST.TRY && ways < 2; tried++) {
      var s = W[tried]; if (outOf(g, s, fx, fy, fz)) { ways++; if (go(s)) return true; continue; }
      if (!here && !(alt && alt.f)) { var d = EDGE[s.e], f = ((fx - s.ox) * d[0] + (fz - s.oz) * d[1]) / (hy(fx - s.ox, fz - s.oz) || 1) > 0.3; if (f || !alt) alt = { s: s, f: f }; }
    }
    return !!alt && go(alt.s);
  };
  /** The covered place of his patch nearest (x, z), if it is worth `gain` more than where he is; else null. */
  function coverIn(g, u, p, x, z, gain) {
    var d = hy(x - p.x, z - p.z), f = d > POST.PATCH * 0.7 ? POST.PATCH * 0.7 / d : 1, b = g._coverSnap118(u, p.x + (x - p.x) * f, p.z + (z - p.z) * f, POST.SNAP);
    if (!b || hy(b.x - p.x, b.z - p.z) > POST.PATCH + 0.5) return null;
    var full = false; g.posts122.forEach(function (q, v) { if (full || v === u || !v.alive || v.downed) return; var w = v.path.length ? v.path[v.path.length - 1] : v.pos; full = hy(w.x - b.x, w.z - b.z) < 1; });
    if (full) return null;                                                     // somebody is behind that wall already, or on his way: one shell must not have them both
    return b.cover > g._cellCover118(worldToCell(u.pos.x), worldToCell(u.pos.z)) + gain ? b : null;
  }
  /** `Unit.orderTakeCover` for a man posted in the open: cover IN HIS PATCH, and the ground itself where there is none. The
   *  game's own rule walks him to the nearest wall or tree within 252 m, which is off his post. True: it is dealt with. */
  D.takeCover = function (g, u) {
    var p = g.posts122 && g.posts122.get(u); if (!p) return false;
    if (!p.open) return g.openPost122 === true && p.home === true;   // in his house, knocked off his window a moment ago: he does not run out of it for a wall in the street
    if (hy(u.pos.x - p.x, u.pos.z - p.z) > POST.PATCH + 1) return false;
    if (u.dugin || u.digT > 0) return true;                                    // his hole is his cover
    var b = u.suppression < 0.6 ? coverIn(g, u, p, u.pos.x, u.pos.z, 0.15) : null;
    if (b && hy(b.x - u.pos.x, b.z - u.pos.z) < 3.5) { u.orderMove(b.x, b.z, false, 'fast'); if (u.path.length) { u._pendingCover = true; u.explicit = false; return true; } }
    if (u.posture !== 'prone' && u.posture !== 'ambush' && u.posture !== 'hide') u._setPosture('prone');
    return true;
  };
  /** DEFEND HERE IS A PATCH OF GROUND, NOT A POINT. Anywhere in it he is at his post, in the best cover it has, dug in where it
   *  has none. Driven off it he comes back when nobody has shot at him for a while, to a covered place on ITS NEAR SIDE, and
   *  only by a way no known enemy sees: a man walked back to the exact spot across the open is a man lost. */
  function inOpen(g, P, u, p, rank, st, down) {
    var now = g.time, calm = now - (u._attackedT || -99), here = hy(u.pos.x - p.x, u.pos.z - p.z) <= POST.PATCH + 0.75, supp = u.suppression || 0;
    p.home = here;
    if (p.k === 'ambush' && u.posture === 'defend' && !p.moved) p.sprung = true;
    var want = p.k === 'ambush' && (p.sprung || (u._attackedT || -99) > p.t) ? 'defend' : p.k;
    if (!here) {
      // drawn in by his section (`_keepPlayerSections`: a man alone goes to his nearest mate): his patch goes with him
      var by = null; if (!down && rank <= 1) P.forEach(function (q, v) { if (!by && v !== u && q.open && q.home && v.squad === u.squad && v.alive && !v.downed && hy(v.pos.x - u.pos.x, v.pos.z - u.pos.z) < POST.PATCH) by = v; });
      if (by) { p.x = u.pos.x; p.z = u.pos.z; p.home = true; p.bad = 0; return; }
      if (down || st === 'shaken' || rank > 1 || supp > 0.25 || calm < POST.CALM_OPEN_S || now < p.next) return;
      p.next = now + POST.AGAIN_S;
      var d = hy(u.pos.x - p.x, u.pos.z - p.z) || 1, ex = p.x + (u.pos.x - p.x) / d * POST.PATCH * 0.7, ez = p.z + (u.pos.z - p.z) / d * POST.PATCH * 0.7, b = coverIn(g, u, p, u.pos.x, u.pos.z, -9), q = b || { x: ex, z: ez };
      if (!g._knownFoeAt(u.team, p.x, p.z, POST.FOE_R, 30) && toPost(g, u, { x: q.x, z: q.z, L: 0, key: null }, false, true)) { p.moved = true; p.sited = !!b; p.bad = 0; return; }
      p.bad += POST.AGAIN_S; if (p.bad >= POST.LOST_S * 1.5) lostPost(g, P, u, p);
      return;
    }
    p.bad = 0;
    if (down || rank > 1 || u._proneReflex) return;                            // he is on the ground, and there he stays
    if (!p.sited && calm > 6 && supp < 0.2 && !u.dugin && !(u.digT > 0)) {     // once: the best cover of the patch
      p.sited = true; var c = coverIn(g, u, p, u.pos.x, u.pos.z, 0.12);
      if (c && toPost(g, u, { x: c.x, z: c.z, L: 0, key: null }, false, true)) { p.moved = true; return; }
    }
    if (p.moved) { p.moved = false; stanceMan(u, want); }
    if (!u.dugin && !(u.digT > 0) && supp < 0.5 && want === 'defend' && g._cellCover118(worldToCell(u.pos.x), worldToCell(u.pos.z)) < POST.DIG) { u.orderDigIn(); return; }
    if (!(u.digT > 0) && !u.target && supp < 0.3 && calm > 4 && (u.posture === 'normal' || u.posture === 'prone')) stanceMan(u, want);
  }
  /** …and he KEEPS it (`Game._updateRoutes`, twice a second). Knocked off his window by the section's "pinned" he has it
   *  again; run off, he goes back when he and his section are steady and nobody shoots at him, unless the enemy is in it,
   *  it burns or it has come down: after LOST_S of that the post is lost and he is his commander's. */
  D.posts = function (g) {
    var P = g.posts122, now = g.time, claimed = null; if (!P || now < (P.next || 0)) return; P.next = now + POST.EVERY;
    joined(g, P);
    P.forEach(function (p, u) {
      if (!u._pOrd || !u._pOrd.post122 || !u.alive || u.downed || u.surrendered || u.embarkedIn || u.garrison) { P.delete(u); return; }
      if (u._cel122 || u.path.length || u._assault || u._vaultTo || u._enterTarget) return;   // busy: in the cellar, or on his way
      var st = u.squad ? u.squad.state : 'steady', down = st === 'pinned' || st === 'broken', rank = (CCSTATE[u.ccState] || CCSTATE.steady).rank;
      if (p.open) { inOpen(g, P, u, p, rank, st, down); return; }
      var home = p.home = hy(u.pos.x - p.x, u.pos.z - p.z) < 1.1 && (u.lvl | 0) === p.L;
      if (home && p.k === 'ambush' && u.posture === 'defend' && !p.moved) p.sprung = true;    // a sprung ambush is a Defend (`_holdsFire`), and so is one that was shot at
      var want = p.k === 'ambush' && (p.sprung || (u._attackedT || -99) > p.t) ? 'defend' : p.k;
      if (!claimed) { claimed = new Set(); g.units.forEach(function (o) { if (o.alive && o._strSpot != null) claimed.add(o._strSpot); }); }
      if (home) {
        p.bad = 0;
        if (p.key != null && u._strSpot == null && !claimed.has(p.key) && g._strSpotSound(p.key)) { u._strSpot = p.key; u.hold = true; claimed.add(p.key); }
        if (p.moved) { p.moved = false; stanceMan(u, want); }                                 // at the window he went to: his stance is what it was
        else if (!down && rank <= 1 && !u._proneReflex && !u.target && (u.posture === 'normal' || u.posture === 'prone')) stanceMan(u, want);   // the stance "pinned" knocked out of him
        if (rank < 5 && p.key != null && u._strSpot === p.key && atWindow(g, u, p, claimed)) claimed.add(u._strSpot);
        return;
      }
      if (down || st === 'shaken' || rank > 1 || (u.suppression || 0) > 0.3 || now - (u._attackedT || -99) < POST.CALM_S || now < p.next) return;
      p.next = now + POST.AGAIN_S; p.moved = false;
      var q = p.first, free = q.key == null || u._strSpot === q.key || !claimed.has(q.key), sound = q.key == null || g._strSpotSound(q.key);   // he goes back to the window he was GIVEN
      if (free && sound && !g._knownFoeAt(u.team, q.x, q.z, POST.FOE_R, 30) && toPost(g, u, q, false)) { p.x = q.x; p.z = q.z; p.L = q.L; p.key = q.key; return; }
      p.bad += sound ? POST.AGAIN_S : POST.LOST_S / 2;                                      // (nobody waits in the street for a house on fire: twenty seconds)
      if (p.bad >= POST.LOST_S) lostPost(g, P, u, p);
    });
  };
  /** A POST IS LOST BY THE SECTION OR NOT AT ALL. Handed back man by man, one of five was his commander's while the other
   *  four still held (Winter Crossroads). While one of them holds, the order stands for all, and he who cannot have his own
   *  place back holds beside the nearest. Nobody holds: it is lost, and they go back together. */
  function lostPost(g, P, u, p) {
    var mates = [], home = [], best = null, bd = Infinity;
    P.forEach(function (q, v) { if (v !== u && v.squad && v.squad === u.squad && v.alive && !v.downed && !v.surrendered) { mates.push(v); if (q.home) home.push(v); } });
    if (home.length) {
      home.forEach(function (v) { var d = hy(v.pos.x - u.pos.x, v.pos.z - u.pos.z); if (d < bd) { bd = d; best = v; } });
      if (p.open) { p.x = best.pos.x; p.z = best.pos.z; p.bad = 0; p.next = g.time; return; }
      p.first = { x: best.pos.x, z: best.pos.z, L: best.lvl | 0, key: null }; p.x = p.first.x; p.z = p.first.z; p.L = p.first.L; p.key = null; p.bad = 0; p.next = g.time;
      return;
    }
    mates.concat([u]).forEach(function (v) { P.delete(v); v._pOrd = null; v._lastOrderT = g.time; });
  }

  /** Several squads put down together. Returns how many were; each item keeps its `why`. */
  D.placeMany = function (g, items) {
    D.plot(g, items);
    var go = items.filter(function (it) { return !it.why; }), B = window.Buildings122, houses = new Map();
    go.forEach(function (it) { if (B && B.unseat) B.unseat(g, it.men); });
    go.forEach(function (it) {
      it.spots.forEach(function (p) { if (!p.seat) putMan(g, p.u, p.x, p.z, p.L, p.face); });
      if (!it.house || !it.spots.some(function (p) { return p.seat; })) return;
      if (!houses.has(it.house.id)) houses.set(it.house.id, { it: it, men: [] });
      it.men.forEach(function (u) { if (it.spots.some(function (p) { return p.u === u && p.seat; })) houses.get(it.house.id).men.push(u); });
    });
    houses.forEach(function (h) { var q = inHouse(h.it.house); B.seat(g, h.men, q.x, q.z, { lvl: h.it.o.lvl != null ? h.it.o.lvl : -1, face: h.it.face, tol: 0 }); });
    go.forEach(function (it) {
      var o = it.o, T = it.men[0].team, sq = it.sq;
      it.spots.forEach(function (p) { if (p.seat && p.u._strSpot == null && !p.u.garrison) putMan(g, p.u, p.x, p.z, p.L, p.face); });   // (the house filled in between)
      if (o.posture !== undefined) D.stance(g, sq, o.posture);
      if (o.dig) it.spots.forEach(function (p) { if (!p.seat && (o.free || D.prepAt(g, T, p.x, p.z))) D.digMan(g, p.u); });
      if (!sq.members) return;
      sq._anchor = sq._centre = null; sq.moveGoal = null; sq._task = null; sq._ud119 = undefined;
      sq._at122 = { x: it.x, z: it.z, face: typeof o.face === 'number' ? o.face : null, lvl: o.lvl != null ? o.lvl : -1,
        posture: o.posture !== undefined ? o.posture : (sq._stance122 || null), dig: !!o.dig, out: !!o.out };
    });
    return go.length;
  };
  D.place = function (g, sq, x, z, o) { var it = { sq: sq, x: x, z: z, o: o }; D.placeMany(g, [it]); D.why = it.why; return !it.why; };

  // ===========================================================================
  // THE PLAN
  // ===========================================================================
  function planOf(g) { return g.plan122 || (g.plan122 = { arrows: [], seq: 0, t: 0 }); }
  D.uid = function (g, sq) {
    if (!sq) return null;
    if (!sq.uid) {
      var n = g._d122Seq || 0, id;
      do { id = 'd' + (++n); } while (g.squads.some(function (s) { return s.uid === id; }));
      g._d122Seq = n; sq.uid = id;
    }
    return sq.uid;
  };
  D.squadOf = function (g, uid) { for (var i = 0; i < g.squads.length; i++) if (g.squads[i].uid === uid) return g.squads[i]; return null; };
  function centreOf(men) { var x = 0, z = 0; for (var i = 0; i < men.length; i++) { x += men[i].pos.x; z += men[i].pos.z; } return men.length ? { x: x / men.length, z: z / men.length } : null; }
  D.centre = function (sqs) { var m = []; for (var i = 0; i < sqs.length; i++) m = m.concat(menOf(sqs[i])); return centreOf(m); };
  D.sideOf = function (sq) { var m = sq.members || []; for (var i = 0; i < m.length; i++) if (m[i].alive) return m[i].team; return m.length ? m[0].team : 0; };
  /** How wide a group fights, in units: fifty metres a section on foot, forty a gun or a hull, two in three abreast. */
  D.frontage = function (sqs) {
    var w = 0, n = 0;
    for (var i = 0; i < sqs.length; i++) { var m = menOf(sqs[i]); if (!m.length) continue; n++; w += isHull(m[0]) ? 6 + (m.length - 1) * 4 : Math.min(12, 4 + m.length * 0.8); }
    return cl(n > 2 ? w * 0.67 : w, 7, 46);
  };
  D.flagNear = function (g, x, z, r) {
    var b = null, bd = Infinity, V = g.victoryPoints || [];
    for (var i = 0; i < V.length; i++) { var d = hy(V[i].x - x, V[i].z - z); if (d < bd && d <= (V[i].r || 8) + (r == null ? 6 : r)) { bd = d; b = i; } }
    return b;
  };

  D.addArrow = function (g, a) {
    var P = planOf(g), T = a.team || g.playerTeam, grp = a.group || {}, ids = [], sqs = [], i;
    var list = grp.squads || [];
    for (i = 0; i < list.length; i++) {
      var s = typeof list[i] === 'string' ? D.squadOf(g, list[i]) : list[i];
      if (s && sqs.indexOf(s) < 0 && (!s.members || D.sideOf(s) === T)) { sqs.push(s); ids.push(D.uid(g, s)); }
    }
    if (!sqs.length || KINDS.indexOf(a.kind) < 0) return null;
    var pts = [], lim = HALF - 4;
    for (i = 0; i < (a.pts || []).length; i++) {
      var p = a.pts[i], q = pts[pts.length - 1];
      if (!p || !isFinite(p.x) || !isFinite(p.z)) continue;
      var c = { x: cl(+p.x, -lim, lim), z: cl(+p.z, -lim, lim) };
      if (!q || hy(q.x - c.x, q.z - c.z) > 1) pts.push(c);
    }
    var at = D.centre(sqs);
    if (!pts.length) { if (a.kind !== 'hold' && a.kind !== 'reserve') return null; pts.push(at); }
    if (pts.length === 1 && a.kind !== 'hold' && a.kind !== 'reserve') pts.unshift({ x: at.x, z: at.z });
    var st = a.start || { at: 'H' }, start = { at: 'H' };
    if (st.at === 'T' && st.sec > 0) start = { at: 'T', sec: +st.sec };
    else if (st.at === 'phase' && st.arrow && EVENTS[st.event]) start = { at: 'phase', arrow: st.arrow, event: st.event };
    var end = pts[pts.length - 1], id = a.id;
    if (!id || P.arrows.some(function (o) { return o.id === id; })) do { id = 'a' + (++P.seq); } while (P.arrows.some(function (o) { return o.id === id; }));
    var arrow = { id: id, team: T, group: { name: grp.name || sqs[0].name || 'Group', squads: ids }, kind: a.kind, pts: pts, start: start,
      target: a.target != null ? a.target : D.flagNear(g, end.x, end.z), width: a.width > 0 ? +a.width : D.frontage(sqs) };
    if (a.face != null) arrow.face = +a.face;
    if (a.follow) arrow.follow = a.follow;
    P.arrows.push(arrow);
    sync(g, P);
    if (D.onPlan) D.onPlan(g);
    return id;
  };
  function argG(a) { return a && a.units ? a : null; }
  D.arrowsOf = function (a, b) { var g = argG(a) || window.game, T = argG(a) ? b : a, P = g && g.plan122; return P ? P.arrows.filter(function (o) { return T == null || o.team === T; }) : []; };
  D.arrow = function (g, id) { var P = g.plan122; if (P) for (var i = 0; i < P.arrows.length; i++) if (P.arrows[i].id === id) return P.arrows[i]; return null; };
  function drop(g, P, keep) {
    var gone = P.arrows.filter(function (o) { return !keep(o); });
    if (!gone.length) return 0;
    P.arrows = P.arrows.filter(keep);
    for (var i = 0; i < P.arrows.length; i++) { var s = P.arrows[i].start; if (s.at === 'phase' && gone.some(function (o) { return o.id === s.arrow; })) P.arrows[i].start = { at: 'H' }; }
    sync(g, P);
    if (D.onPlan) D.onPlan(g);
    return gone.length;
  }
  D.removeArrow = function (a, b) { var g = argG(a) || window.game, id = argG(a) ? b : a, P = g && g.plan122; return P ? drop(g, P, function (o) { return o.id !== id; }) > 0 : false; };
  D.clearArrows = function (a, b) { var g = argG(a) || window.game, T = argG(a) ? b : a, P = g && g.plan122; return P ? drop(g, P, function (o) { return T != null && o.team !== T; }) : 0; };

  /** Which arrow each section is on: of the arrows that name it, the last one that has started; before any has, the first.
   *  A section the player took in hand (`_arrOff122`) is on none until it is handed back. */
  function sync(g, P) {
    var at = new Map(), i, j;
    for (i = 0; i < P.arrows.length; i++) {
      var a = P.arrows[i], r = a._run, on = !!r && r.state !== 'wait';
      if (r && r.over != null) continue;                                       // (`onward122`) carried out, or thrown back: the group is Auto's again
      for (j = 0; j < a.group.squads.length; j++) { var u = a.group.squads[j]; if (!at.get(u) || on) at.set(u, a.id); }
    }
    for (i = 0; i < g.squads.length; i++) {
      var s = g.squads[i], id = s.uid && !s._arrOff122 ? at.get(s.uid) : undefined;
      if (id) {
        if (!s._arr122) {                                    // out of the commander's hands: his pairings and postings go with him
          s._coverBy = s._covering = s._holdVp = s._role = s._det116 = null; s.moveGoal = null;
          for (j = 0; j < s.members.length; j++) { s.members[j]._vpGuard = null; s.members[j]._det116 = null; s.members[j]._pOrd = null; }
        }
        s._arr122 = id;
      } else if (s._arr122) { s._arr122 = undefined; s._task = null; s._say122 = null; }
    }
  }
  D.sync = function (g) { if (g.plan122) sync(g, g.plan122); };
  /** The player ordered these men himself: their sections are off their arrows, and the roster says so. */
  D.released = function (g, men) {
    var seen = new Set(), n = 0;
    for (var i = 0; i < men.length; i++) {
      var s = men[i].squad;
      if (!s || seen.has(s) || !s._arr122) continue;
      seen.add(s); s._arrOff122 = true; s._arr122 = undefined; s._task = null; n++;
    }
    if (n && D.onPlan) D.onPlan(g);
    return n;
  };
  /** Handed back to Auto: a section the player took off its arrow goes back on it. */
  D.rejoin = function (g, men) {
    var P = g.plan122, n = 0;
    if (!P) return 0;
    for (var i = 0; i < men.length; i++) { var s = men[i].squad; if (s && s._arrOff122) { s._arrOff122 = undefined; n++; } }
    if (n) { sync(g, P); if (D.onPlan) D.onPlan(g); }
    return n;
  };

  // ===========================================================================
  // THE EXECUTOR — `Game._updateRoutes` calls `tick` every step of a battle that has a plan
  // ===========================================================================
  var X = D.X = {
    EVERY: 0.5,          // s between decisions
    STRIDE: 36,          // u: how far ahead of the group's front its sections are sent, out of contact (24 marched at 80 % of the plain task's pace, 36 at 100 %)…
    STRIDE_C: 13,        // …and in it
    CUT: 3.5,            // u: a corner is never cut by more than this (2.2 held a platoon in twelve-unit lanes at every bend for its last section)
    ASSAULT_R: 34,       // u: from here the assault goes in (the company doctrine's own figure)
    LAG: 13,             // u: the second line behind the first
    ARRIVE: 9,           // u
    OFF: 24,             // u off the line that still counts as on it, for a group that arrives fighting
    LOW: 0.3,            // suppression over which a man on the move stays down
    DOUBLE: 95,          // u from a known enemy inside which a group goes at the double: he can see it, and call his mortars on it
    BEHIND: 14,          // u behind its place in the group from which a section doubles to catch up
    CREEP: 24,           // u from a known enemy inside which a flank that has not been found goes on its belly
    SMOKE_S: 6,          // s a thrown smoke takes to stand between them and the place (it lasts three times that and more)
    FELT: 0.1,           // a section's mean suppression from which their fire tells…
    FELT_S: 10,          // …s it counts as telling after the last of it
    CLOSE: 28,           // u: an enemy this near is a fight whatever his fire has done so far
    LATE_S: 30,          // s without two units gained after which a section far behind the others is not waited for
    TAKEN_S: 12,         // s with nobody known on it before a place counts as taken
    CONTACT_S: 12,       // s without contact before a group marches again
    SWAP_S: 24,          // s: the longest one half of a group moves while the other covers it
    BOUND: 14,           // u: how far the moving half goes past the covering one
    GUNS_S: 150,         // s an assault waits at its position for the support group told off for the same place
    SOFT_S: 28,          // s of fire on an objective before the assault goes in, unless its men are down sooner…
    SOFT: 0.35,          // …to this mean suppression (`AICFG.suppressFirst`)
    MAULED: 0.58,        // of its strength at the start: below this a group breaks off and digs in one corner back
    FIRE_S: 12,          // s the whole group shoots before a half of it gets up, unless their men are down sooner…
    DOWN: 0.22,          // …to this mean suppression
    STALL_S: 40,         // s in contact without three units gained: smoke, and they go through it
    HELD_S: 150,         // s of that: the player is told
    PUSH_S: 26,          // s after the smoke in which nobody waits for the fire to tell
    LIFT: 15,            // u: our men this near the objective, and the base of fire lifts beyond it
    WATCH_S: 12,         // s a reconnaissance watches at each corner of its route
    BACK: 30,            // u further back a broken-off group goes each time fire still finds it at its rallying place
    REST_S: 120,         // s without fire on it after which a group of the player's that broke off has sorted itself out (`onward122`)…
    KEEP_S: 90,          // …and one that has done what it was sent for has done it: both are Auto's again
    BREAK: 26,           // u it goes back when it is fired on
    SBF_R: 150,          // u: how far a support group's target may lie
    SHELTER_R: 22,       // u looked over for a house or a hidden place by a group that waits or has broken off
    VIEW_R: 16,          // u round a firing position in which a house with the view is taken instead
    WINDOW_S: 8,         // s before a man who could not get to a window is sent again
    HOUSE_R: 7,          // u: a house this near a section's place is what it holds
    IN_R: 4,             // u: this near the spot is on it
    LOOK_S: 8,           // s two men of a section are in a house of the place before it has been looked through…
    LOOK_MAX: 75,        // …and s it is given to get into it
    COVER_R: 18,         // u: a section this near the place covers the one that goes in, one further off comes up first
    GAP: 26,             // u a following group keeps behind the one ahead
  };
  function commander(g, T) {
    var C = g._cmds || (g._cmds = {}), c = C[T] || (C[T] = { rally: null, patrolT: 0, team: T });
    if (c.urgency == null) c.urgency = 0.4;
    return c;
  }
  /** The section as the doctrine reads one (`_aiSquadRecs`' record). */
  function recOf(g, sq, T) {
    var all = sq.members, live = [], cx = 0, cz = 0, supp = 0, str = 0, eng = 0, i, u;
    for (i = 0; i < all.length; i++) { u = all[i]; if (u.alive && !u.downed && !u.crewBailed && !u.embarkedIn && !u.surrendered && u.team === T) live.push(u); }
    if (!live.length) return null;
    for (i = 0; i < live.length; i++) {
      u = live[i]; cx += u.pos.x; cz += u.pos.z; supp += u.suppression; str += (u.def.vehicle ? 4 : 1) * cl(u.hp / u.maxHp, 0.2, 1);
      if (u.target || g.time - (u._hitT || -99) < 4) eng++;
    }
    var n = live.length;
    return { sq: sq, live: live, cx: cx / n, cz: cz / n, supp: supp / n, str: str, arm: g._squadArm(sq, live), mood: g._moodOf(live[0]), engaged: eng > 0, pinned: !!sq.locksOrders };
  }
  /** WHEN A GROUP'S HOUR HAS COME. What it waits for is the event itself, or the place falling to anybody of ours; and it does not
   *  wait for ever for a group that cannot bring it: broken off, gone, or taken off the plan by the player. (Pavlov's House fell to
   *  the group beside Storm 1, and the two sections told to go "when Storm 1 takes its target" stood for the last 17 minutes.) */
  function started(g, P, a) {
    var s = a.start;
    if (s.at === 'T') return P.t >= s.sec;
    if (s.at !== 'phase') return true;
    var o = D.arrow(g, s.arrow), q = o && o._run, e = q && q.ev, off;
    if (!o) return true;
    if (!q) return false;
    if (e[s.event] != null) return true;
    if (s.event === 'taken' && (won(g, o) || (!TAKES[o.kind] && !aimOf(g, o).flag && e.arrived != null))) return true;      // (a support group takes nothing: in position is what it can do)
    if (s.event === 'contact' && q.state === 'done') return true;                                                         // it got there and met nobody
    off = e.lost != null ? e.lost : e.mauled != null ? e.mauled : q.offT;
    return off != null && P.t - off >= X.LATE_S;
  }
  var TAKES = { assault: 1, flank: 1, advance: 1, reserve: 1 };
  /** IS THE PLACE AN ARROW IS AIMED AT IN OUR HANDS, whoever took it: the flag, or for a house that is no flag men of ours in it
   *  and nobody of theirs known there. What was ours before the arrow went does not count: then the group itself has to get there. */
  function won(g, a) {
    var run = a._run, t = aimOf(g, a), B = window.Buildings122, b, n = 0, i, u;
    if (!run) return false;
    if (t.flag) { if (t.flag.owner !== a.team) run.not0 = true; return !!run.not0 && t.flag.owner === a.team; }
    if (!TAKES[a.kind] || !B || !g.structures || !g.structures.any || !(b = B.buildingAt(t.x, t.z, 1)) || !b.id) return false;
    for (i = 0; i < g.units.length; i++) { u = g.units[i]; if (u.alive && !u.downed && u.team === a.team && !u.def.vehicle && hy(u.pos.x - b.cx, u.pos.z - b.cz) < 30 && g._houseId119(worldToCell(u.pos.x), worldToCell(u.pos.z)) === b.id) n++; }
    if (!n) run.not0 = true;
    if (!run.not0 || n < 2 || g._knownFoeAt(a.team, b.cx, b.cz, 7, 14)) { run.wonT = null; return false; }
    if (run.wonT == null) run.wonT = g.plan122.t;
    return g.plan122.t - run.wonT >= X.TAKEN_S;
  }
  function event(g, a, run, name) {
    if (run.ev[name] != null) return;
    run.ev[name] = g.plan122.t; if (name === 'taken') tally(g, a);
    if (D.onEvent) D.onEvent(g, a, name);
  }
  /** EVERY "TAKEN" IS COUNTED: whose the flag was then, and how many of each side stood on the place. For the probes; nothing of the game reads it. */
  function tally(g, a) {
    var e = aimOf(g, a), n = [0, 0], i, u, B = window.Buildings122, ins = 0;
    for (i = 0; i < g.units.length; i++) { u = g.units[i]; if (!u.alive || u.downed || !(u.team > 0) || hy(u.pos.x - e.x, u.pos.z - e.z) > e.r) continue; n[u.team === a.team ? 0 : 1]++; if (u.team === a.team && B && B._hid && g.structures && g.structures.any && !u.def.vehicle && B._hid(g, worldToCell(u.pos.x), worldToCell(u.pos.z))) ins++; }
    (g.plan122.took || (g.plan122.took = [])).push({ t: Math.round(g.plan122.t), team: a.team, group: a.group.name, kind: a.kind, flag: a.target != null ? a.target : null, owner: e.flag ? e.flag.owner : null, contested: !!(e.flag && e.flag._contested), ours: n[0], inside: ins, theirs: n[1] });
  }

  D.tick = function (g, dt) {
    var P = g.plan122;
    if (!P || !P.arrows.length || g.mode !== 'play' || g.battleOver || g.deployment) return;
    P.t = (P.t || 0) + dt;
    for (var k = 0; k < g.squads.length; k++) { var q = g.squads[k]; if (q._say122 && q._arr122 && q.state !== 'broken' && q.state !== 'pinned') q.task = q._say122; else if (q._arrOff122 && q.task && q.task.indexOf('off the plan') < 0) q.task += ' · off the plan'; }   // what its arrow has it doing, over the task layer's own word
    P.due = (P.due || 0) - dt;
    if (P.due > 0) return;
    P.due += X.EVERY; if (!(P.due > 0)) P.due = X.EVERY;
    var was = g._aiOrders; g._aiOrders = true;
    try {
      sync(g, P);
      for (var i = 0; i < P.arrows.length; i++) step(g, P, P.arrows[i]);
    } finally { g._aiOrders = was; }
  };

  /** The sections that are on this arrow now, with men on their feet. */
  function onIt(g, a) { var out = []; a.group.squads.forEach(function (id) { var s = D.squadOf(g, id), r = s && s._arr122 === a.id ? recOf(g, s, a.team) : null; if (r) out.push(r); }); return out; }
  /** AN ORDER THAT IS OVER (`game.onward122`). A group on an arrow that had been badly cut up went back to the last corner of its arrow and held there
   *  FOR THE REST OF THE BATTLE, and one that had taken its place stood on it to the end. Cologne, played with two arrows and Auto lit: 1st Platoon was
   *  fifty metres from the Appellhofplatz with 21 men when it turned round, walked five hundred metres back for twenty minutes and never fought again.
   *  The help says of every other order: it is carried out first, then the men are Auto's again. So are these, the player's own: thrown back, when nobody
   *  has shot at them for REST_S; carried out, KEEP_S after the last shot. Not while his next order for them waits (Shift), not on the side that defends,
   *  a base of fire not before the assaults are over, a group that follows not before the one it follows. Hold, recon, withdraw and reserve stand. */
  var ENDS = { assault: 1, flank: 1, advance: 1, follow: 1, sbf: 1 };
  function handBack(g, a, run, recs) {
    var back = run.state === 'back', o, hit = false, m9 = g.mission122, out9 = !!(m9 && m9.type === 'raid' && m9.at === a.team && m9.st && m9.st.blown && ENDS[a.kind] && run.state !== 'wait');      // A RAID'S ARROW IS OVER WHEN THE TARGET IS DESTROYED: a platoon "held the objective" under fire until the clock had run out on it, with GET HOME on the screen
    if (g.onward122 !== true || g.autoCommand !== true || a.team !== g.playerTeam || !(back || out9 || (run.state === 'done' && ENDS[a.kind] && !(g._defendingSide && g._defendingSide(a.team))))) { run.calm = null; return false; }
    recs.forEach(function (r) { r.live.forEach(function (u) { if (g.time - (u._attackedT == null ? -99 : u._attackedT) < 5) hit = true; }); });
    if (hit || run.calm == null) run.calm = run.t;
    if (!out9 && run.t - run.calm < (back ? X.REST_S : X.KEEP_S)) return false;
    if (g.plan122.arrows.some(function (q) { return q !== a && q.team === a.team && (!q._run || q._run.state === 'wait') && q.group.squads.some(function (id) { return a.group.squads.indexOf(id) >= 0; }); })) return false;
    if (!back && a.kind === 'follow' && (o = a.follow ? D.arrow(g, a.follow) : null) && !(o._run && o._run.over != null)) return false;
    if (!back && a.kind === 'sbf' && g.plan122.arrows.some(function (q) { return q.team === a.team && (q.kind === 'assault' || q.kind === 'flank') && !(q._run && (q._run.over != null || q._run.state === 'done')); })) return false;
    run.over = run.t; run.men = recs.reduce(function (n, r) { return n + r.live.length; }, 0);
    event(g, a, run, back ? 'sorted' : 'free'); sync(g, g.plan122); if (D.onPlan) D.onPlan(g);
    recs.forEach(function (r) { if (!r.sq._arr122) r.sq.task = 'On Auto again'; });      // till his commander has something for it: what he has selected is his own and waits for him
    return true;
  }
  function step(g, P, a) {
    var run = a._run || (a._run = { state: 'wait', ev: {}, s: 0, half: 0, swapT: 0, lane: {}, str0: 0, conT: -99 }), T = a.team, recs = onIt(g, a), i, r;
    if (a.target != null) won(g, a);                                    // (whose the flag was when the plan began)
    // A GROUP'S NEXT ORDER looks for its hour while its sections are still on the last one: they are not its own before it has started, and without them it
    // never looked. A second arrow drawn with Shift stood on the map for the whole battle and nobody ever went.
    if (run.state === 'wait' && !recs.length && a.group.squads.some(function (id) { var q = D.squadOf(g, id); return q && q._arr122 && !q._arrOff122 && menOf(q).length; }) && started(g, P, a)) { run.state = 'go'; run.t0 = P.t; sync(g, P); recs = onIt(g, a); run.str0 = strength(recs); }
    if (!recs.length) {
      if (!a.group.squads.some(function (id) { var q = D.squadOf(g, id); return q && !q._arrOff122 && menOf(q).length; })) { if (run.offT == null) run.offT = P.t; } else run.offT = null;      // the player has them all in hand
      if (run.ev.lost == null && !a.group.squads.some(function (id) { var q = D.squadOf(g, id); return q && menOf(q).length; })) { event(g, a, run, 'lost'); run.state = 'done'; }
      return;
    }
    run.offT = null; commander(g, T);
    if (run.state === 'wait') {
      if (!started(g, P, a)) { for (i = 0; i < recs.length; i++) { var wt = a.kind === 'reserve' ? 'in reserve' : 'for the start'; if (!shelter(g, a, run, recs[i], wt)) stay(g, recs[i], wt); } return; }
      run.state = 'go'; run.sh = run.hs = null; run.t0 = P.t; run.str0 = strength(recs);
      sync(g, P);
    }
    // ---- the picture: who is in a fight, what is known ahead, what is left -------------
    var direct = false; run.t = P.t;
    for (i = 0; i < recs.length; i++) { r = recs[i]; if (g._directContact(r)) { r.contact = true; direct = true; } }
    if (direct) { run.conT = P.t; if (run.ev.contact == null && P.t - run.t0 > 1) event(g, a, run, 'contact'); }
    run.inC = P.t - run.conT < X.CONTACT_S;
    // ---- mauled: it breaks off, one corner back, and digs in there --------------------
    if (run.str0 > 0 && a.kind !== 'hold' && a.kind !== 'withdraw' && run.state !== 'back' && run.state !== 'done' && strength(recs) < run.str0 * X.MAULED) {
      run.state = 'back'; run.sh = run.hs = null; var L = cornerBefore(a.pts, run.s);
      if (g.onward122 === true && a.team === g.playerTeam) L = Math.max(L, run.s - X.BACK);      // not half a kilometre: as far as the next bound back, and another if their fire finds it there (`fallBack`)
      run.backS = L; run.back = pathAt(a.pts, L); event(g, a, run, 'mauled');
    }
    for (i = 0; i < recs.length; i++) recs[i].sq._say122 = null;
    if (handBack(g, a, run, recs)) return;
    if (run.state === 'back') { fallBack(g, a, run, recs); return; }
    KIND[a.kind](g, a, run, recs);
  }
  /** Is there anybody to hide from here: an enemy known within `r`, or suspected (what the side was told before the battle)? */
  function eyesNear(g, a, x, z, r) {
    if (foeNear(g, a, x, z, r, 60)) return true;
    var M = g.mission122, L = M && M.intelMarks && M.intelMarks[a.team] || [];
    for (var i = 0; i < L.length; i++) if (hy(L[i].x - x, L[i].z - z) < r * 0.8) return true;
    return false;
  }
  function strength(recs) { var s = 0; for (var i = 0; i < recs.length; i++) s += recs[i].str; return s; }
  /** The last corner of the arrow at least 12 u behind `s`, as a distance along it. */
  function cornerBefore(p, s) { var at = 0, b = 0; for (var i = 1; i < p.length; i++) { at += hy(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); if (at < s - 12) b = at; } return b; }
  function fallBack(g, a, run, recs) {
    // (`press122`) NOT WHERE THE BOMBS FALL. It lay down at its last corner, sixty metres back, and the mortar that had broken it went on with it: twenty of its last
    // twenty-four men, "holding after a mauling" (Ortona, seed 7). While fire still tells on it there, it goes another bound back, at the double, till it is out of it.
    if (pressed(g, recs) && run.backS > 0 && run.t - (run.backT == null ? run.t0b || (run.t0b = run.t) : run.backT) > 8 && recs.some(function (r) { var n = 0; r.live.forEach(function (u) { if (g.time - (u._attackedT || -99) < 5) n++; }); return n > 1 || (n && r.supp > 0.3); })) {
      run.backT = run.t; run.backS = Math.max(0, run.backS - X.BACK); run.back = pathAt(a.pts, run.backS); run.sh = run.hs = null; recs.forEach(function (r) { if (run.lane[r.sq.uid]) run.lane[r.sq.uid].home = false; });
    }
    var q = run.back, f = foeNear(g, a, q.x, q.z, 160, 60), n = recs.length;
    for (var i = 0; i < n; i++) {
      var r = recs[i], L = run.lane[r.sq.uid] || { off: (i - (n - 1) / 2) * 10 }, x = q.x - q.dz * L.off, z = q.z + q.dx * L.off;
      if (shelter(g, a, run, r, 'after a mauling', true)) continue;             // into a house or out of his sight, near where it was hit, before the long way back to the corner
      if (hy(r.cx - x, r.cz - z) < X.ARRIVE) L.home = true;
      if (L.home) stay(g, r, 'after a mauling'); else { g._squadTask(r, 'withdraw', x, z, f ? { from: { x: f.x, z: f.z } } : {}); if (g.press122 === true) onFeet(g, r, true, true, true); }
    }
  }
  /** Where it stands, holding: each man in his own place (`hold`, `inPlace`). */
  function stay(g, r, what) {
    var t = r.sq._task, on = t && t.kind === 'hold' && t.inPlace && t.stay122;       // the ground it stopped on, not wherever it has drifted to since
    g._squadTask(r, 'hold', on ? t.x : r.cx, on ? t.z : r.cz, { r: on ? t.r : spread(r), label: what, inPlace: true, stay122: true });
    if (!on) for (var i = 0; i < r.live.length; i++) { var u = r.live[i]; if (u.path.length && !u._assault && u._strSpot == null && !u.garrison && u.ccState !== 'routed') { u.path = []; u._bound = null; u._releaseMove(); if (u.state === 'advance') u.state = 'idle'; } }   // the leg he was on belongs to the march
  }
  function spread(r) { var m = 5; for (var i = 0; i < r.live.length; i++) m = Math.max(m, hy(r.live[i].pos.x - r.cx, r.live[i].pos.z - r.cz) + 2); return m; }
  /** The nearest enemy this side has seen near a point lately, as a point. */
  function foeNear(g, a, x, z, r, age) { var f = g._knownFoeAt(a.team, x, z, r, age); return f ? { x: f.pos ? f.pos.x : f.x, z: f.pos ? f.pos.z : f.z } : null; }
  function reachOf(g, r) { var m = 0; for (var i = 0; i < r.live.length; i++) if (!r.live[i]._indirect()) m = Math.max(m, g._effectiveRange(r.live[i])); return m; }
  /** Weapons that shoot the others in, whatever the group: machine guns, mortars, guns, anti-tank teams, tanks. */
  function isBase(r) { return r.arm === 'support' || r.arm === 'indirect' || r.arm === 'at' || r.arm === 'armour' || r.sq.group === 'mg' || r.sq.group === 'mortar' || r.sq.group === 'at'; }
  /** Pieces that are not walked about under fire: towed guns, and mortars, whose range covers the arrow. */
  function planted(r) { return r.live.every(function (u) { return u.def.towed || u.def.kind === 'mortar' || u.def.kind === 'artillery' || u.immobilized; }) || (r.sq.group === 'mortar' && r.live.some(function (u) { return u.def.kind === 'mortar'; })); }

  /** Each section's lane, given once: abreast in the order they stand, the guns and the headquarters a line behind. */
  function lanes(a, run, recs) {
    var need = recs.filter(function (r) { return run.lane[r.sq.uid] == null; });
    if (!need.length) return;
    var p0 = pathAt(a.pts, 0), nx = -p0.dz, nz = p0.dx;
    var all = recs.slice().sort(function (p, q) { return (p.cx * nx + p.cz * nz) - (q.cx * nx + q.cz * nz); });
    var rear = function (r) { return isBase(r) || r.sq.group === 'command'; };
    var front = all.filter(function (r) { return !rear(r); }), back = all.filter(rear);
    if (!front.length) { front = back; back = []; }
    var two = front.length > 2 ? front.splice((front.length / 2) | 0, Math.max(1, (front.length / 3) | 0)) : [];   // two up, one back
    var put = function (list, lag) {
      var w = Math.min(a.width, list.length * 12), d = list.length > 1 ? w / list.length : 0;
      list.forEach(function (r, i) { run.lane[r.sq.uid] = { off: (i - (list.length - 1) / 2) * d, lag: lag }; });
    };
    put(front, 0); put(two, X.LAG); put(back, two.length ? X.LAG * 1.4 : X.LAG);
  }
  /** How far along a section is: its middle (`L.s`, for who is behind and who is there) and its leading men (`r.sf`, for how
   *  far it may be sent). A column's middle hangs six to eight units behind the point it is sent to, so a corner judged by
   *  the middle was never passed: every group stopped short of the first bend, for minutes (measured). */
  function sOf(a, run, r) {
    var L = run.lane[r.sq.uid], lo = Math.max(0, (L.s || 0) - 6), hi = (L.s || 0) + 60, q = pathProj(a.pts, r.cx, r.cz, lo, hi), S = [], i, n, t = 0;
    L.s = Math.max(L.s || 0, q.s); L.d = q.d;
    for (i = 0; i < r.live.length; i++) S.push(pathProj(a.pts, r.live[i].pos.x, r.live[i].pos.z, lo, hi).s);
    S.sort(function (x, y) { return y - x; }); n = Math.max(1, Math.round(S.length / 3)); for (i = 0; i < n; i++) t += S[i];
    r.sf = Math.max(L.s, Math.min(t / n, L.s + 14)); r.at = q.s;           // (`at`: where its middle is now, not the furthest it has been)
    if (L.gS == null || r.sf > L.gS + 2) { L.gS = r.sf; L.gT = run.t; }
    r.late = run.t - L.gT > X.LATE_S;                       // it has not come on for a while: the others do not wait for it
    return L.s;
  }
  /** How much of the ground round a point is built on, 0..1. */
  function builtUp(g, x, z) {
    var S = g.structures; if (!S || !S.any) return 0;
    var gx = worldToCell(x), gz = worldToCell(z), n = 0, k = 0;
    for (var dz = -4; dz <= 4; dz += 2) for (var dx = -4; dx <= 4; dx += 2) { if (!inGrid(gx + dx, gz + dz)) continue; k++; if (S.has(gx + dx, gz + dz)) n++; }
    return k ? n / k : 0;
  }
  /** The nearest open ground to a point: out of doors, passable, reachable from the rest of the field (`from`: from where that one stands). */
  function openNear(g, x, z, R, foot, from) {
    // (`openFire122`, main, CAMPAIGN's find) not where it burns: twelve men of two battalions died one after the other in ONE wreck on the road at Neerpelt, each given the place beside it as his section's next
    var FB = g.openFire122 === true && g.groundFires && g.groundFires.length && g._burnGrid118 ? g._burnGrid118() : null;
    var O = D.openGround(g), S = g.structures, P = g.pathfinder, gx = worldToCell(x), gz = worldToCell(z), was = P.foot, own = from ? pieceAt(O, from.cx, from.cz) : 0, good = function (cx, cz) { return inGrid(cx, cz) && !(FB && FB[cz * GRID + cx]) && (own ? O.id[cz * GRID + cx] === own : openCell(O, cz * GRID + cx)) && P.passable(cx, cz) && !(S && S.any && S.has(cx, cz) && S.insideAt(cx, cz, 0) > 0.2); };
    if (foot) P.foot = true;
    try {
      for (var r = 0; r <= R; r++) {
        var b = null, bd = Infinity;
        for (var dz = -r; dz <= r; dz++) for (var dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; var d = dx * dx + dz * dz; if (d < bd && good(gx + dx, gz + dz)) { bd = d; b = { x: cellCenter(gx + dx), z: cellCenter(gz + dz) }; } }
        if (b) return b;
      }
    } finally { P.foot = was; }
    return null;
  }
  D.openNear = openNear;
  function onFoot(r) { return r.live.every(function (u) { return !u.def.vehicle && !u.def.towed; }); }
  /** `game.press122` is for men on foot: a group of vehicles or of towed guns goes its way as before (the tanks have rules of their own). */
  function pressed(g, recs) { return g.press122 === true && recs.some(onFoot); }
  /** ON THEIR FEET (`game.press122`). A man who has lain down in a bare field stays down when he is given his next leg, and crawls it at a third of a
   *  walk with nobody shooting at him: a platoon on an arrow made 40 u in 800 s on Village, its suppression 0.00 the whole time and five to twelve men
   *  of each section flat. The page leaves it so on purpose (`_hugCoverOne`: on shelled ground the crawl saves lives). A group that has been SENT
   *  somewhere gets up and goes, and lies down when it is shot at. `rush`: the half that moves while the other shoots goes at a run. */
  function onFeet(g, r, rush, go, bombs) {
    for (var i = 0; i < r.live.length; i++) {
      var u = r.live[i], d = u.def;
      if (go && !d.vehicle && !d.towed && u.path.length && !u._assault) u._m122Go = Math.max(u._m122Go || 0, g.time + X.EVERY * 2.5);      // he does not stop for a target: others are shooting, or nobody is shooting at him (`Missions122.going`)
      if (d.vehicle || d.towed || !u.path.length || u._assault || u.garrison || (u.suppression || 0) > (bombs ? 0.6 : X.LOW) || g.time - (u._attackedT || -99) < (bombs ? 1.5 : 3) || u._cc().rank >= 3) continue;
      if (u.posture === 'prone') { u.posture = 'normal'; u._proneReflex = false; u._downNoCover = false; }
      if (rush ? u.moveMode !== 'fast' && u.fatState !== 'Winded' && u.fatState !== 'Fatigued' : u.moveMode === 'sneak') u.moveMode = rush ? 'fast' : 'normal';
    }
  }
  /** IS THEIR FIRE DOING ANYTHING TO IT? A group is "in contact" when one man of it has somebody to shoot at, at any range; it went over to fire and
   *  movement there and then, and took ten minutes over the last two hundred metres with nobody hit. An advance to contact goes on until AIMED fire tells
   *  (`_directT`), or the enemy is near enough for his to tell next. A mortar is not that: there is nobody to shoot at, and the drill under it is to
   *  double out of the beaten zone (`Game._directContact`, round 111). Ortona, seed 7: 45 of 47 men fell to one, most of them bounding by halves or
   *  waiting at the end of the arrow. Held for ten seconds, so that it does not flicker. */
  function felt(g, a, run, recs) {
    if (run.hotT != null && run.t - run.hotT < X.FELT_S) return true;
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i], n = 0; r.live.forEach(function (u) { if (g.time - (u._directT || -99) < 6) n++; });
      if (n > 1 || (n && r.supp > X.FELT) || foeNear(g, a, r.cx, r.cz, X.CLOSE, 20)) { run.hotT = run.t; return true; }
    }
    return false;
  }
  /** BY RUNS, WITH A BREATHER. A man runs for three quarters of a minute under his load; walking on he does not get it back, lying still he has it in
   *  five seconds. So a section that is blown stops, all of it, and goes on when it has its breath: a hundred and twenty metres at a time. */
  function winded(L, r) {
    var n = 0, f = 0; r.live.forEach(function (u) { f += u.fatigue || 0; if (u.fatState === 'Winded' || u.fatState === 'Fatigued') n++; });
    L.breath = L.breath ? f / r.live.length > 0.25 : n * 2 > r.live.length; return L.breath;
  }
  /** Bombs among them, and nobody they could shoot at. */
  function shelled(g, r) { return r.supp > 0.05 || r.live.some(function (u) { return g.time - (u._attackedT || -99) < 12; }); }
  /** Send one section to its lane at `s`; `kind` when the caller knows it. Between houses the lanes close up to the street,
   *  and nobody is sent into a room or a walled yard on the way. Returns whether it is there. */
  function send(g, a, run, r, s, o) {
    var L = run.lane[r.sq.uid], p = pathAt(a.pts, Math.max(0, s)), k = o.narrow || builtUp(g, p.x, p.z) > 0.2 ? 0.4 : 1, x = p.x - p.dz * L.off * k, z = p.z + p.dx * L.off * k, c = openNear(g, x, z, 7, !r.live[0].def.vehicle, r);
    if (c) { x = c.x; z = c.z; }
    r.d = hy(r.cx - x, r.cz - z);
    var press = g.press122 === true && !o.sneak && !o.noFight && onFoot(r), cold = press && !run.hot, sh = !!cold && shelled(g, r), dbl = cold && (sh || (r.behind || 0) > X.BEHIND || !!foeNear(g, a, r.cx, r.cz, X.DOUBLE, 60));
    if (dbl && !sh && winded(L, r)) { stay(g, r, 'to get their breath'); return r.d < X.ARRIVE; }
    g._squadTask(r, o.kind || (o.sneak || cold ? 'move' : legKind(g, a, r)), x, z, { sneak: !!o.sneak, screen: false });
    if (press) onFeet(g, r, !!o.rush || dbl, o.rush || sh || (cold && run.inC), sh);
    return r.d < X.ARRIVE;
  }

  /** MOVE OR BOUND. `_boundKind` asks how far the aim is, and on an arrow the aim is always a stride away: every group
   *  bounded from its start line (12 u in two minutes, measured). Here a section bounds when it is in a fight, or its
   *  side has seen an enemy inside its own weapons' reach; otherwise it marches. Held 8 s, so it does not flicker. */
  function legKind(g, a, r) {
    var now = g.time;
    if (r.contact || foeNear(g, a, r.cx, r.cz, cl(reachOf(g, r) * 1.15, 30, 110), 15)) { r.sq._bnd122 = now; return 'bound'; }
    return now - (r.sq._bnd122 == null ? -99 : r.sq._bnd122) < 8 ? 'bound' : 'move';
  }

  /** The group along its arrow. Out of contact its sections go to a line across the path no further ahead of the slowest
   *  than a stride, and never past a corner they would cut: together, and on the line that was drawn. In contact it is
   *  FIRE AND MOVEMENT BY SECTIONS: one half shoots from where it is, the other goes past it, and they change over.
   *  True when the group is at the end (`o.end`, else the arrow's). */
  function march(g, a, run, recs, o) {
    lanes(a, run, recs);
    var tot = pathLen(a.pts), end = o.end != null ? Math.min(tot, o.end) : tot, i, r, movers = [], min = Infinity, there = 0;
    for (i = 0; i < recs.length; i++) {
      r = recs[i]; r.s = sOf(a, run, r);
      if (planted(r) && !o.all && pathLen(a.pts) < 330) { if (!run.lane[r.sq.uid].stay) run.lane[r.sq.uid].stay = true; }
      if (run.lane[r.sq.uid].stay) { if (recs.length > 1 && recs.some(function (q) { return !planted(q); })) { stay(g, r, 'to cover them'); continue; } run.lane[r.sq.uid].stay = false; }
      movers.push(r);
    }
    if (!movers.length) movers = recs;
    // the pace is the slowest section's of the front line; one that is stuck far behind the rest catches up, it does not stop them
    var lead = 0; movers.forEach(function (q) { lead = Math.max(lead, q.sf); });
    movers.forEach(function (q) { if (!run.lane[q.sq.uid].lag && !q.pinned && !(q.late && lead - q.sf > 14)) min = Math.min(min, run.lane[q.sq.uid].got === run.s ? Math.max(q.sf, run.s) : q.sf); });      // (`got`: it stands at its point; at a bend its place along the line can lie short of it for good)
    if (min === Infinity) min = lead;
    movers.forEach(function (q) { q.behind = lead - q.sf - run.lane[q.sq.uid].lag; });
    var press = pressed(g, movers);
    // (`press122`) IT ARRIVES, IN A FIGHT OR OUT OF ONE. With the enemy in front of them two sections at their assault position went on taking turns to shoot and to
    // get up, for thirty minutes, till they had no rounds left; and out of contact it waited for each to stand within 9 u of its own spot, which a
    // section among houses never did. Six in ten of them at the end of the line are the group; one left far behind is not waited for.
    var up = movers.filter(function (q) { return q.at >= end - X.ARRIVE && run.lane[q.sq.uid].d < X.OFF; }), rest = movers.filter(function (q) { return up.indexOf(q) < 0 && !q.late; });
    if (press && up.length && (up.length >= Math.ceil(movers.length * 0.6) || !rest.length)) return true;
    run.hot = run.inC && felt(g, a, run, movers);
    if (run.inC && !o.sneak && !o.noFight && movers.length > 1 && (run.hot || !press) && fight(g, a, run, movers, end)) return false;
    run.s = Math.max(run.s, Math.min(end, pathReach(a.pts, min, run.inC && !(press && !run.hot) ? X.STRIDE_C : X.STRIDE, X.CUT)));
    movers.forEach(function (q) { var L = run.lane[q.sq.uid], on = send(g, a, run, q, run.s - L.lag, o); L.got = on ? run.s : null; if (on && run.s >= end - 0.5) there++; });
    return there >= Math.max(1, Math.ceil(movers.length * 0.6));
  }
  /** One tick of the group's own bounding overwatch. False when there is nothing to shoot at: it marches.
   *  FIRE, THEN MOVEMENT. The whole group shoots until the enemy's men are down (`DOWN`) or FIRE_S has gone; one half gets
   *  up and goes past the other; they change over. Getting nowhere for STALL_S it throws smoke and goes through it: the
   *  section's own stall clock (`_squadRun`'s bound) cannot do it, for it starts again at every change-over. */
  function fight(g, a, run, recs, end) {
    var base = recs.filter(isBase), man = recs.filter(function (r) { return !isBase(r); }), i, c = pathAt(a.pts, run.s), foe = null, front = 0, reach = 0;
    recs.forEach(function (q) { front = Math.max(front, q.s); reach = Math.max(reach, reachOf(g, q)); });
    for (i = 0; i < recs.length && !foe; i++) if (recs[i].contact) foe = foeNear(g, a, recs[i].cx, recs[i].cz, Math.max(40, reachOf(g, recs[i]) * 1.1), 20);
    if (!foe) foe = foeNear(g, a, c.x, c.z, 90, 20);
    if (!foe) return false;
    if (!man.length) { man = base.splice(0, Math.max(1, base.length >> 1)); }
    var halves = [[], []];
    man.forEach(function (q, k) { halves[k % 2].push(q); });
    if (!halves[1].length && !base.length) return false;                      // one section alone bounds inside itself
    // ---- getting nowhere? -------------------------------------------------------------
    if (run.gotS == null || front > run.gotS + 3) { run.gotS = front; run.gotT = run.t; delete run.ev.held; }
    var stuck = run.t - run.gotT, push = run.t < (run.pushT || -1);
    if (stuck > X.STALL_S && run.t - (run.smT == null ? -99 : run.smT) > 75) {
      var men = []; recs.forEach(function (q) { men = men.concat(q.live); });
      run.smT = run.t; run.pushT = run.t + X.PUSH_S; run.fm = 'move'; run.swapT = run.t; push = true;
      g._aiAssaultSmoke(commander(g, a.team), men, foe.x, foe.z);
    }
    if (stuck > X.HELD_S) event(g, a, run, 'held');
    var mov = halves[1].length ? halves[run.half] : (run.half ? base.filter(function (q) { return !planted(q); }) : halves[0]), hold = recs.filter(function (q) { return mov.indexOf(q) < 0; });
    if (!mov.length) { run.half ^= 1; run.swapT = run.t; return true; }
    // ---- fire first, from everybody who can reach him ---------------------------------
    var near = Infinity; recs.forEach(function (q) { near = Math.min(near, hy(foe.x - q.cx, foe.z - q.cz)); });
    if (run.fm !== 'move' && near < reach * 1.05) {
      var dn = downOn(g, a, foe.x, foe.z, 22);
      if (!push && !(dn != null && dn >= X.DOWN) && run.t - run.swapT < X.FIRE_S) { recs.forEach(function (q) { if (planted(q)) stay(g, q, 'to cover them'); else shoot(g, a, q, foe); }); return true; }
    }
    if (run.fm !== 'move') { run.fm = 'move'; run.swapT = run.t; }
    var holdS = 0, movS = Infinity, supp = 0; hold.forEach(function (q) { holdS = Math.max(holdS, q.s); }); mov.forEach(function (q) { movS = Math.min(movS, q.s); supp = Math.max(supp, q.supp); });
    var aim = Math.min(end, pathReach(a.pts, Math.max(movS, Math.min(holdS, movS + 8)), X.BOUND, X.CUT)); run.s = Math.max(run.s, aim);
    // the half that moves: whole sections, with whole sections firing for them (they used to alternate inside themselves as well: one man in four was moving)
    var whole = pressed(g, recs) && halves[1].length > 0;
    var up = 0; mov.forEach(function (q) { if (q.supp > (push ? 0.8 : 0.62)) { shoot(g, a, q, foe); return; } if (send(g, a, run, q, aim, whole && onFoot(q) ? { kind: 'move', rush: true } : { kind: 'bound' })) up++; });
    // the half that shoots — and comes on when it can reach nothing from where it is
    hold.forEach(function (q) { var d = hy(foe.x - q.cx, foe.z - q.cz); if (planted(q)) stay(g, q, 'to cover them'); else if (d > reachOf(g, q) * 1.12 && q.s < run.s - 6) send(g, a, run, q, Math.min(run.s - 4, q.s + X.BOUND), { kind: 'bound' }); else shoot(g, a, q, foe); });
    if (up === mov.length || run.t - run.swapT > (supp > 0.62 ? X.SWAP_S * 0.5 : X.SWAP_S)) { run.half ^= 1; run.swapT = run.t; run.fm = push ? 'move' : 'fire'; }
    return true;
  }
  /** It shoots at the enemy it knows of, from where it is. */
  function shoot(g, a, r, at) { var f = foeNear(g, a, at.x, at.z, 24, 20) || at; g._squadTask(r, 'fire', f.x, f.z, { firm: true }); }
  /** Fire on a place whether or not anybody has been seen on it: the machine guns and some of the rifles, on what of it can
   *  be seen from here (`_ua119Recon`, reconnaissance by fire). On a `hold` task, which leaves their area fire alone. */
  function beat(g, a, r, x, z) {
    stay(g, r, 'and firing them in');
    r.sq._say122 = 'Keeping their heads down';
    var v = g._visibleAimFor(r, x, z) || { x: x, z: z }, reach = 0, men = r.live.filter(function (u) { return !u.def.vehicle && !u.def.towed && !u._indirect() && u.def.kind !== 'rocket' && u.def.kind !== 'sniper' && hy(u.pos.x - v.x, u.pos.z - v.z) <= g._effectiveRange(u) * 1.1; });
    men.sort(function (p, q) { return (q.def.kind === 'hmg' || q.def.autoRifle ? 1 : 0) - (p.def.kind === 'hmg' || p.def.autoRifle ? 1 : 0); });
    men = men.slice(0, Math.max(2, Math.ceil(men.length * 0.6)));
    if (men.length) g._ua119Recon(men, { aim: v });
    return men.length;
  }
  function friendsNear(g, T, x, z, r) { for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (u.alive && !u.downed && u.team === T && hy(u.pos.x - x, u.pos.z - z) < r) return true; } return false; }

  /** A HOUSE IS HELD FROM ITS WINDOWS (`game.occupy122`). A place taken by arrow was held from the street: Pavlov's House fell
   *  at 328 s and thirteen men died "Holding the objective" outside its walls. The town defence sends men to windows for the
   *  computer's sections only (`_udGarrison119` returns at once for the player's); here it is done for whoever is on the arrow:
   *  two men of a section a look, each to the window that defence would give him, by the door and the stairs. */
  function garrison(g, run, r, h, dx, dz) {
    var M = run.men || (run.men = new Map()), n = 0, B = window.Buildings122; unclaim(g, r);
    for (var i = 0; i < r.live.length; i++) {
      var u = r.live[i]; if (u._strSpot != null && seated(g, M, u) || n >= 2 || u.garrison || u.path.length && !u._assault || !B.canSeat(u) || u.ccState === 'routed' || u.ccState === 'broken' || (u.suppression || 0) > 0.6 || g.time < (M.get(u) || 0)) continue;
      M.set(u, g.time + X.WINDOW_S); if (g._udOccupy119(u, h.x, h.z, X.HOUSE_R, { ax: dx, az: dz })) { n++; if (roomWith(g, u, u._strSpot)) toPost(g, u, windowOf(u._strSpot), true); }
    }
    return n;
  }
  function windowOf(k) { var L = Math.floor(k / (GRID * GRID)), i = k - L * GRID * GRID; return { x: cellCenter(i % GRID), z: cellCenter(Math.floor(i / GRID)), L: L, key: k }; }
  /** Is he inside the house this window belongs to? Then he goes up at a run: at the ordinary pace he stops to fight on every landing. */
  function roomWith(g, u, k) {
    if (!u._inRoom || !u._inRoom() || !g._houseId119) return false;
    var w = windowOf(k), h = g._houseId119(worldToCell(w.x), worldToCell(w.z)); return !!h && h === g._houseId119(worldToCell(u.pos.x), worldToCell(u.pos.z));
  }
  /** AT HIS WINDOW HE STAYS; ON HIS WAY HE IS LEFT ALONE. False: his walk was cut (a fight, a dash for cover) and he stands about
   *  with a claim, so he is sent to it again, and after three times to another. Nobody else does that once he is in a room (`_entryTick119` lets
   *  go of him there), and of 21 men in a house they had taken none stood at a window eight minutes later. */
  function seated(g, M, u) {
    if (g._atStrSpot(u)) { if (!u.hold) { u.hold = true; if (u.posture !== 'ambush' && u.posture !== 'hide') u.posture = 'defend'; u.anchor.copy(u.pos); u.path = []; } return true; }
    if (u.path.length || u._stack || u._entryPend119 || g.time < (M.get(u) || 0)) return true;
    var k = u._strSpot, n = u._cutN122 && u._cutN122[0] === k ? u._cutN122[1] : 0;
    if (n < 3) { u._cutN122 = [k, n + 1]; M.set(u, g.time + X.WINDOW_S / 2); var w = windowOf(k); if (roomWith(g, u, k) && toPost(g, u, w, true) || toPost(g, u, w, false)) return true; }      // the same window, three times
    u._strSpot = null; u.hold = false; return false;
  }
  /** A window that has come down with its house, or burns, is nobody's: his claim on it kept a section "indoors" in the street. */
  function unclaim(g, r) { for (var i = 0; i < r.live.length; i++) { var u = r.live[i]; if (u._strSpot != null && !g._strSpotSound(u._strSpot)) { u._strSpot = null; u.hold = false; } } }
  /** The house a section holds: the nearest to (x, z) within `R` with windows for it that no other section has been given and
   *  no enemy is known to be in; null = there is none, looked for again every so often. */
  function houseFor(g, a, run, r, x, z, R, ok, own) {
    var B = window.Buildings122, S = g.structures, H = run.hs || (run.hs = {}), id = r.sq.uid, q = H[id];
    if ((ok ? g.shelter122 : g.occupy122) !== true || !B || !S || !S.any || planted(r)) return null;
    if (q && q.id && (g.time < q.t || B.buildingAt(q.x, q.z, 0))) { if (g.time >= q.t) q.t = g.time + 10; return q; }      // his while it stands
    if (q && !q.id && g.time < q.t) return null;
    var men = r.live.filter(function (u) { return B.canSeat(u); }).length, best = null, L = [];
    var look = function (x, z, R, far) { B.inRect({ x0: x - R, x1: x + R, z0: z - R, z1: z + R }).forEach(function (h) {
      var d = far + hy(h.cx - x, h.cz - z), room = h.spots; if (h.prop || d > R + far || room < 2) return;
      g.plan122.arrows.forEach(function (o) { var t = o._run && o._run.hs; if (o.team === a.team && t) for (var k in t) if (k !== id && t[k].id === h.id) room -= t[k].n; });
      if (room >= Math.min(4, men) && !g._knownFoeAt(a.team, h.cx, h.cz, 5, 15)) L.push([d, h]);
    }); };
    if (men) { look(x, z, R, 0); if (own && !L.length) look(r.cx, r.cz, X.VIEW_R, 100); }          // `own`: with no room left there, one it stands beside
    L.sort(function (p, q2) { return p[0] - q2[0] || p[1].id - q2[1].id; });
    for (var i = 0; i < L.length && i < 5 && !best; i++) if (!ok || ok(L[i][1])) best = L[i][1];
    if (!best) { H[id] = { id: 0, t: g.time + (ok ? 30 : 6) }; return null; }
    var c = inHouse(best); return (H[id] = { id: best.id, x: c.x, z: c.z, n: men, t: g.time + 10 });
  }
  /** (`_runSquadTasks` forgets a job after 240 s, and the next order takes every man off his window: the clock is kept running) */
  function holdHouse(g, run, r, h, dx, dz, label, quietly) { g._squadTask(r, 'hold', h.x, h.z, { r: 9, label: label, inPlace: true, stay122: false, house122: h.id }); var k = r.sq._task; if (k && g.time - k.t > 200) k.t = g.time; if (!quietly) r.sq._say122 = 'Holding the house'; garrison(g, run, r, h, dx, dz); }

  // ---- out of his sight, and under cover (`game.shelter122`) --------------------------------
  // From one battle in Stalingrad: of thirty men one mortar killed, eleven lay in the open "Holding after a mauling", thirteen
  // as "Base of fire", five "Holding for the start".
  /** Who may be looking: the enemies known within the minute, and the place the arrow is aimed at, for he is there until
   *  somebody has been to see; an arrow that is aimed at nothing of his, the side he is on. */
  function eyesOn(g, a, x, z) {
    var ix = g._knownIndex(a.team), E = [], H = g.terrain, i, t = aimOf(g, a), f;
    for (i = 0; i < ix.n; i++) if (g.time - ix.t[i] < 60 && hy(ix.x[i] - x, ix.z[i] - z) < 110) E.push([ix.x[i], ix.z[i]]);
    E.sort(function (p, q) { return hy(p[0] - x, p[1] - z) - hy(q[0] - x, q[1] - z); }); E.length = Math.min(E.length, 4);
    if (a.kind === 'hold' || a.kind === 'withdraw' || a.kind === 'reserve') { f = D.faceFoe(g, a.team, x, z); t = { x: x + Math.sin(f) * 70, z: z + Math.cos(f) * 70 }; }
    if (!a._run || a._run.ev.taken == null) E.push([cl(t.x, 2 - HALF, HALF - 2), cl(t.z, 2 - HALF, HALF - 2)]);
    return E.map(function (p) { return [p[0], H.heightAt(p[0], p[1]) + EYE_H, p[1]]; });
  }
  function seenAt(g, E, x, z) { var y = g.terrain.heightAt(x, z) + MARK_H; for (var i = 0; i < E.length; i++) if (g.sightClear(E[i][0], E[i][1], E[i][2], x, y, z)) return true; return false; }
  /** Is this place no nearer to him than the section stands? (`slack` u of grace) */
  function behind(r, E, x, z, slack) { var e = E[0]; return !e || hy(x - e[0], z - e[2]) > hy(r.cx - e[0], r.cz - e[2]) - slack; }
  /** The nearest place none of them sees, and of those as near the one with the most cover; null = there is none in reach. */
  function hidden(g, r, E, R) {
    var S = g.structures, O = D.openGround(g), own = pieceAt(O, r.cx, r.cz);
    for (var d = 0; d <= R; d += 4) {
      var best = null, bs = -1;
      for (var k = 0, n = d ? 12 : 1; k < n; k++) {
        var x = r.cx + Math.cos(k * Math.PI / 6) * d, z = r.cz + Math.sin(k * Math.PI / 6) * d, cx = worldToCell(x), cz = worldToCell(z);
        if (!inGrid(cx, cz) || O.id[cz * GRID + cx] !== own || (S && S.any && S.has(cx, cz) && S.insideAt(cx, cz, 0) >= 0.35) || !behind(r, E, x, z, 3) || seenAt(g, E, x, z)) continue;
        var c = g._cellCover118(cx, cz); if (c > bs) { bs = c; best = { x: x, z: z }; }
      }
      if (best) return best;
    }
    return null;
  }
  /** (round 122, main, `backHome122`) …for a section of the ordinary commander that has to give ground: the nearest place behind it that those who press it do not see. */
  D.hiddenFor122 = function (g, r, T, R) { return hidden(g, r, eyesOn(g, { team: T, kind: 'withdraw', pts: [{ x: r.cx, z: r.cz }] }, r.cx, r.cz), R); };
  /** Stopped in the open, each man without cover digs; none while he shoots or is held flat. */
  function scrape(g, r) {
    var S = g.structures;
    r.live.forEach(function (u) {
      if (u.def.vehicle || u.def.towed || u.dugin || u.digT > 0 || u.path.length || u._strSpot != null || u.garrison || u.target || (u.suppression || 0) > 0.5 || u.posture === 'ambush' || (CCSTATE[u.ccState] || CCSTATE.steady).rank > 1) return;
      var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z); if (g._cellCover118(x, z) < POST.DIG && !(S && S.any && S.has(x, z) && S.insideAt(x, z, u.lvl | 0) >= 0.35)) u.orderDigIn();
    });
  }
  function indoors(g, r) { var S = g.structures, n = 0; if (!S || !S.any) return false; r.live.forEach(function (u) { if (u._strSpot != null || u.garrison || (S.has(worldToCell(u.pos.x), worldToCell(u.pos.z)) && S.insideAt(worldToCell(u.pos.x), worldToCell(u.pos.z), u.lvl | 0) >= 0.35)) n++; }); return n * 2 >= r.live.length; }
  /** WAITING, OR BROKEN OFF: into the nearest house that is not towards him, or to the nearest place he does not see, and
   *  there it digs. Looked for once, and again when it is found out. False: there is nowhere better; it stays. */
  function shelter(g, a, run, r, what, always) {
    if (g.shelter122 !== true || planted(r)) return false;
    var Q = run.sh || (run.sh = {}), id = r.sq.uid, q = Q[id], E = null;
    if (q && q.h && !window.Buildings122.buildingAt(q.h.x, q.h.z, 0)) { q = null; if (run.hs) run.hs[id] = null; unclaim(g, r); }      // it has come down
    if (!q || (g.time > q.t && r.supp > 0.2 && !q.h)) {
      E = eyesOn(g, a, r.cx, r.cz); q = Q[id] = { t: g.time + 20, here: true };
      if (!indoors(g, r) && (always || r.supp > 0.2 || seenAt(g, E, r.cx, r.cz))) {
        q.h = houseFor(g, a, run, r, r.cx, r.cz, X.SHELTER_R, function (h) { return behind(r, E, h.cx, h.cz, 3); });
        if (!q.h) { q.p = hidden(g, r, E, X.SHELTER_R); if (q.p && hy(q.p.x - r.cx, q.p.z - r.cz) < 3) q.p = null; }
        q.here = !q.h && !q.p; if (E[0]) q.d = [E[0][0] - r.cx, E[0][2] - r.cz];
      }
    }
    if (q.h) { var L = q.d ? hy(q.d[0], q.d[1]) || 1 : 1; holdHouse(g, run, r, q.h, q.d ? q.d[0] / L : 0, q.d ? q.d[1] / L : 0, what, true); return true; }
    if (q.p && hy(r.cx - q.p.x, r.cz - q.p.z) > 4 && g.time < q.t + 40) { g._squadTask(r, 'withdraw', q.p.x, q.p.z, E && E[0] ? { from: { x: E[0][0], z: E[0][2] } } : {}); r.sq._say122 = 'Getting under cover'; return true; }
    stay(g, r, what); scrape(g, r); return true;
  }
  /** A base of fire at windows: the house near its position with the most openings that really see the target (two at least). */
  function viewHouse(g, a, run, r, t) {
    var B = window.Buildings122, y = g.terrain.heightAt(t.x, t.z) + MARK_H;
    return houseFor(g, a, run, r, r.cx, r.cz, X.VIEW_R, function (h) { return B._spots(g, h).filter(function (s) { return outOf(g, s, t.x, y, t.z); }).length >= 2; });
  }
  /** Its men to the openings that see the target, two a look; a man who stands at one has it, whatever his last order dropped. */
  function atOpenings(g, run, r, h, t) {
    var B = window.Buildings122, V = run.view || (run.view = {}), v = V[h.id], M = run.men || (run.men = new Map()), n = 0, used = new Set(), y = g.terrain.heightAt(t.x, t.z) + MARK_H;
    if (!v || g.time - v.t > 8) { var b = B.buildingAt(h.x, h.z, 0); v = V[h.id] = { t: g.time, P: b ? B._spots(g, b).filter(function (s) { return outOf(g, s, t.x, y, t.z); }) : [] }; }
    g.units.forEach(function (u) { if (u.alive && u._strSpot != null) used.add(u._strSpot); });
    r.live.forEach(function (u) {
      if (!B.canSeat(u) || u.garrison) return;
      var key = ((u.lvl | 0) * GRID + worldToCell(u.pos.z)) * GRID + worldToCell(u.pos.x), at = v.P.some(function (s) { return s.key === key; });
      if (at) { if (u._strSpot == null) { u._strSpot = key; u.hold = true; } return; }
      if (u._strSpot != null && seated(g, M, u) || u.path.length || n >= 2 || (u.suppression || 0) > 0.6 || u.ccState === 'routed' || u.ccState === 'broken' || g.time < (M.get(u) || 0)) return;
      var best = null, bd = Infinity; v.P.forEach(function (s) { if (used.has(s.key)) return; var d = hy(s.px - u.pos.x, s.pz - u.pos.z) + 5 * Math.abs(s.L - (u.lvl | 0)); if (d < bd) { bd = d; best = s; } });
      M.set(u, g.time + X.WINDOW_S); if (best && toPost(g, u, { x: cellCenter(best.x), z: cellCenter(best.z), L: best.L, key: best.key }, false)) { used.add(best.key); n++; }
    });
  }

  /** On the ground it was sent to: each section its share of the line across the arrow's head, dug in as it can be, or at the
   *  windows of the house that stands there. `at`: the place that was taken; its own houses come before the line. */
  function settle(g, a, run, recs, label, at) {
    lanes(a, run, recs);
    var e = endOf(a), p = pathAt(a.pts, pathLen(a.pts)), dx = p.dx, dz = p.dz;
    for (var i = 0; i < recs.length; i++) {
      var r = recs[i], L = run.lane[r.sq.uid], x = e.x - dz * L.off - dx * L.lag * 0.6, z = e.z + dx * L.off - dz * L.lag * 0.6, h = (at ? houseFor(g, a, run, r, at.x, at.z, at.r + 4, null, a.kind === 'follow') : houseFor(g, a, run, r, x, z, X.HOUSE_R + 2)) || null;
      if (h) { L.set = true; holdHouse(g, run, r, h, dx, dz, label); continue; }
      if (hy(r.cx - x, r.cz - z) < X.ARRIVE + 3 || L.stay) L.set = true;
      if (L.set) { stay(g, r, label); if (g.press122 === true) scrape(g, r); }      // taken, and his mortar has the range of it: 46 of Village's 73 fell holding it, above ground
      else g._squadTask(r, 'hold', x, z, { r: 9, label: label, inPlace: false, stay122: false });
    }
  }
  function endOf(a) { return a.pts[a.pts.length - 1]; }
  /** The place an arrow is aimed at: the flag it names, else its head. */
  function aimOf(g, a) { var V2 = a.target != null && g.victoryPoints ? g.victoryPoints[a.target] : null; return V2 ? { x: V2.x, z: V2.z, r: V2.r || 10, flag: V2 } : { x: endOf(a).x, z: endOf(a).z, r: 10, flag: null }; }
  /** Nobody of theirs known on the place, or the flag is ours. */
  function quiet(g, a, run, x, z, r) {
    var V2 = a.target != null && g.victoryPoints ? g.victoryPoints[a.target] : null;
    if (V2 && V2.owner === a.team) return true;
    if (g._knownFoeAt(a.team, x, z, r, 14)) { run.quietT = null; return false; }
    if (run.quietT == null) run.quietT = run.t;
    return run.t - run.quietT >= X.TAKEN_S;
  }
  /** IS IT OURS (`taken122`)? A place with a flag when the FLAG is ours, however quiet it has become; a place without one when one of ours has been IN it, in the house that stands there or on the
   *  spot, and nobody is seen on it. Quiet alone counted, with the nearest section fifty metres off: an enemy nobody had seen kept the flag, and the platoon "held the objective" in front of it to
   *  the end of the battle (Cologne, seed 61: for twenty-three minutes). */
  function ours(g, a, run, e) {
    if (e.flag) return e.flag.owner === a.team;
    if (!run.been) run.been = beenIn(g, a, e);
    return run.been && quiet(g, a, run, e.x, e.z, e.r + 4);
  }
  function beenIn(g, a, e) {
    var B = window.Buildings122, b = B && B.buildingAt && g.structures && g.structures.any ? B.buildingAt(e.x, e.z, 1) : null, id = b && b.id, i, u;
    for (i = 0; i < g.units.length; i++) {
      u = g.units[i]; if (!u.alive || u.downed || u.team !== a.team || (id && u.def.vehicle) || hy(u.pos.x - e.x, u.pos.z - e.z) > (id ? 30 : X.IN_R)) continue;
      if (!id || B.inHouse(g, u, id)) return true;
    }
    return false;
  }
  /** QUIET, BUT NOT OURS (`taken122`): one section goes IN, the nearest that is fit, and those that are up cover it from where they are. Where he can still be: the houses of the place, the nearest
   *  first that nobody of ours has looked through, two men of it inside for LOOK_S; with none of them left, the flag itself. One it cannot get into in LOOK_MAX s is left for later. By the house
   *  drill the sections do that themselves (`_search`), and one is sent only while none of them is at a house. {q, x, z, r, cover} or null. */
  function goesIn(g, a, run, man, e) {
    var B = window.Buildings122, S = run.look, q = null, i, r, d, best = 1e9, up = 0, n = 0, still = quiet(g, a, run, e.x, e.z, e.r + 4);
    if (ours(g, a, run, e) || (g.drill122 === true && B.atWork(g, man))) { run.look = null; return null; }
    for (i = 0; i < man.length; i++) { r = man[i]; d = hy(r.cx - e.x, r.cz - e.z); if (d < 13) up++; if (!able(r)) continue; if (S && S.uid === r.sq.uid) { q = r; best = -1; } else if (d < best) { best = d; q = r; } }
    if (!q || (!S && (!up || !still))) return null;
    if (S && S.uid !== q.sq.uid) { S.uid = q.sq.uid; S.inT = null; }
    if (S) {
      for (i = 0; i < q.live.length; i++) { var u = q.live[i]; if (S.id ? B.inHouse(g, u, S.id) : hy(u.pos.x - e.x, u.pos.z - e.z) < X.IN_R) n++; }
      if (S.inT == null && n > 1) S.inT = run.t;
      if (S.id && (S.inT != null ? run.t - S.inT > X.LOOK_S : run.t - S.t > X.LOOK_MAX)) { B.lookedIn(g, a.team, S.id); S = run.look = null; }
      else if (!S.id && run.t - S.t > X.LOOK_MAX) S = run.look = null;
      if (!S && !still) return null;
    }
    if (!S) { var h = B && B.nextHouse ? B.nextHouse(g, a.team, e.x, e.z, e.r, q.cx, q.cz) : null; S = run.look = { uid: q.sq.uid, id: h ? h.id : 0, x: h ? h.cx : e.x, z: h ? h.cz : e.z, r: h ? Math.max(4, Math.max(h.w, h.d) * TILE / 2) : X.IN_R, t: run.t, inT: null }; g._goesIn122 = (g._goesIn122 || 0) + 1; }
    return { q: q, x: S.x, z: S.z, r: S.r, cover: still };
  }
  function able(r) { return !planted(r) && r.live.length > 2 && r.supp < 0.5 && !r.pinned && r.sq.state !== 'broken' && r.live.some(function (u) { return !u.def.vehicle; }); }
  /** How far down the enemy known on a place is: mean suppression, or null with nobody known there. */
  function downOn(g, a, x, z, r) {
    var s = 0, n = 0;
    for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (!u.alive || u.downed || u.team <= 0 || !areHostile(a.team, u.team) || u.def.vehicle) continue; var t = u._contactT && u._contactT[a.team]; if (t == null || g.time - t > 20 || hy(u.pos.x - x, u.pos.z - z) > r) continue; s += u.suppression || 0; n++; }
    return n ? s / n : null;
  }
  /** The support group told off for this place that is still on its way to its position, or null. */
  function supportOf(g, a, t) {
    var P = g.plan122.arrows;
    for (var i = 0; i < P.length; i++) {
      var o = P[i], q = o._run; if (o.team !== a.team || o.kind !== 'sbf' || !q || q.state !== 'go' || q.ev.held != null) continue;
      var e = aimOf(g, o), p = o.target != null ? e : (function (v) { return { x: endOf(o).x + v.dx * 42, z: endOf(o).z + v.dz * 42 }; })(pathAt(o.pts, pathLen(o.pts)));
      if (hy(p.x - t.x, p.z - t.z) < 30) return o;
    }
    return null;
  }
  /** SMOKE BETWEEN THEM AND THE PLACE. One man throws it; it is asked for again when that one has thinned out; true when it stands, or when there is none
   *  to be had and it has been waited for long enough. */
  function screened(g, a, run, recs, e) {
    var men = [], i; if (run.scT == null) run.scT = run.t;
    if (run.smA != null) { if (run.t - run.smA < X.SMOKE_S) return false; if (run.t - run.smA < X.SMOKE_S * 3) return true; run.smA = null; }
    recs.forEach(function (q) { men = men.concat(q.live); });
    var had = men.reduce(function (n, u) { return n + (u.smokeAmmo > 0 ? 1 : 0); }, 0), cmd = commander(g, a.team), was = cmd.smokeT;
    if (had) { g._aiAssaultSmoke(cmd, men, e.x, e.z); if (cmd.smokeT !== was) run.smA = run.t; }
    return run.smA == null && run.t - run.scT > X.SOFT_S;
  }
  /** Is somebody of the side going in there now? The support group beats the place while they cross to it. */
  function goingIn(g, a, t) {
    var P = g.plan122.arrows;
    for (var i = 0; i < P.length; i++) { var o = P[i], q = o._run; if (o === a || o.team !== a.team || !q || (o.kind !== 'assault' && o.kind !== 'flank' && o.kind !== 'advance') || q.state === 'wait' || q.state === 'done' || q.state === 'back') continue; var e = aimOf(g, o); if (hy(e.x - t.x, e.z - t.z) < 26) return o; }
    return null;
  }

  var KIND = {
    advance: function (g, a, run, recs) {
      var e = endOf(a);
      if (run.state === 'done' && g.taken122 === true && run.ev.taken == null) {
        var at = aimOf(g, a), one = null; if (ours(g, a, run, at)) event(g, a, run, 'taken'); else if (at.flag) one = goesIn(g, a, run, recs.filter(function (q) { return !isBase(q); }), at);
        if (one) g._squadTask(one.q, 'assault', one.x, one.z, { r: one.r }); settle(g, a, run, one ? recs.filter(function (q) { return q !== one.q; }) : recs, 'the objective'); return;
      }
      if (run.state === 'done') { settle(g, a, run, recs, 'the objective'); if (run.ev.taken == null && quiet(g, a, run, e.x, e.z, 14)) event(g, a, run, 'taken'); return; }
      if (march(g, a, run, recs, {})) { event(g, a, run, 'arrived'); run.state = 'done'; }
    },
    /** TO THE ASSAULT POSITION, THEN FIRE, THEN IN. The guns and one section in three stay and shoot; the place is beaten
     *  until its men are down or SOFT_S has gone; the others cross. As they close, the fire lifts beyond them. */
    assault: function (g, a, run, recs) {
      var e = aimOf(g, a), i, r, tot = pathLen(a.pts);
      if (run.state === 'done') { settle(g, a, run, recs, 'the objective', e); return; }
      if (run.state === 'go') {
        if (!march(g, a, run, recs, { end: Math.max(0, tot - X.ASSAULT_R * 0.75) })) return;
        run.state = 'fire'; run.fireT = run.t; event(g, a, run, 'arrived');
      }
      lanes(a, run, recs);
      var base = recs.filter(isBase), man = recs.filter(function (q) { return !isBase(q); });
      if (!man.length) { man = base; base = []; }
      if (e.flag ? e.flag.owner === a.team : won(g, a)) {                  // others have taken it: no more fire on our own men in it, everybody goes in
        if (run.state === 'fire') { run.state = 'in'; run.inT = run.t; event(g, a, run, 'in'); }
        man = man.concat(base.filter(function (q) { return !planted(q); })); base = base.filter(planted);
      } else if (man.length > 2 && !base.length) base.push(man.splice(man.length - 1, 1)[0]);
      if (run.state === 'fire') {
        var down = downOn(g, a, e.x, e.z, e.r + 8), known = down != null || !!foeNear(g, a, e.x, e.z, e.r + 10, 20), sup = supportOf(g, a, e);
        // the guns told off to shoot them in are not up yet: it lies where it is, shooting at what it sees, and waits for them
        if (sup && run.t - run.fireT < X.GUNS_S) { run.softT = null; recs.forEach(function (q) { if (planted(q) || !known) stay(g, q, 'until the guns are up'); else shoot(g, a, q, e); }); return; }
        if (run.softT == null) run.softT = run.t;
        // nobody SEEN on it is not nobody on it: the place is beaten first all the same, for half the time
        var beaten = !known && run.t - run.softT > X.SOFT_S * 0.5 || down != null && down >= X.SOFT && run.t - run.softT > 4, due = run.t - run.softT > X.SOFT_S;
        // (`press122`) THE GUNS HAVE NOT PUT THEM DOWN AND THE CLOCK HAS RUN OUT. It got up and went across the open into men who were shooting (61 of 77 at Stalingrad). It goes
        // through smoke instead: thrown now, crossed when it has thickened; a second one if that has gone; and only a group with none left goes as it is.
        if (due && !beaten && pressed(g, recs)) due = screened(g, a, run, recs, e);
        if (beaten || due) { run.state = 'in'; run.inT = run.t; event(g, a, run, 'in'); }
        else { recs.forEach(function (q) { if (planted(q)) stay(g, q, 'to cover them'); else if (known) shoot(g, a, q, e); else beat(g, a, q, e.x, e.z); }); return; }
      }
      var near = 0, close = Infinity;
      for (i = 0; i < man.length; i++) { r = man[i]; r.live.forEach(function (u) { close = Math.min(close, hy(u.pos.x - e.x, u.pos.z - e.z)); }); if (hy(r.cx - e.x, r.cz - e.z) < 13) near++; r.s = sOf(a, run, r); }
      for (i = 0; i < base.length; i++) {
        r = base[i];
        if (planted(r)) { stay(g, r, 'to cover them'); continue; }
        var dx = e.x - r.cx, dz = e.z - r.cz, L = hy(dx, dz) || 1, up = close < X.LIFT ? X.LIFT + 8 : 0, bx = e.x + dx / L * up, bz = e.z + dz / L * up;
        if (up) { if (foeNear(g, a, bx, bz, 18, 20)) shoot(g, a, r, { x: bx, z: bz }); else stay(g, r, 'fire lifted'); }
        else if (foeNear(g, a, e.x, e.z, e.r + 10, 20)) shoot(g, a, r, e); else beat(g, a, r, e.x, e.z);
      }
      var into = g.taken122 === true ? goesIn(g, a, run, man, e) : null;
      man.forEach(function (q) {
        if (into && q === into.q) { g._squadTask(q, 'assault', into.x, into.z, { r: into.r }); return; }
        if (into && into.cover && hy(q.cx - e.x, q.cz - e.z) < X.COVER_R && !(g.drill122 === true && q.sq._dr122 && !q.sq._dr122.over)) { stay(g, q, 'to cover them'); return; }
        if (q.supp > 0.7 && q.contact) shoot(g, a, q, e);
        else if (q.live.every(function (u) { return u.def.vehicle; })) { if (hy(q.cx - e.x, q.cz - e.z) < 8) stay(g, q, 'the objective'); else send(g, a, run, q, Math.min(tot, q.s + X.STRIDE_C), { kind: 'bound' }); }   // no men on foot to rush it: the tanks drive onto it
        else g._squadTask(q, 'assault', e.x, e.z, { r: e.r });
      });
      // (`drill122`) …and nobody is at the door of a house of it: quiet is not taken
      var atIt = g.drill122 === true && window.Buildings122.atWork(g, man);
      if (g.taken122 === true ? ours(g, a, run, e) : near && quiet(g, a, run, e.x, e.z, e.r + 4) && (!atIt || (e.flag && e.flag.owner === a.team))) { event(g, a, run, 'taken'); run.state = 'done'; return; }
      if (run.t - run.inT > 200 && !near && !atIt) { run.state = 'fire'; run.fireT = run.t; run.softT = null; run.scT = null; }     // it has not got in: fire again, and then again in
    },
    /** To the firing position, and the target's heads kept down: on what is seen there, and on the place itself while the
     *  others cross to it. Lifted beyond when they are near it. */
    sbf: function (g, a, run, recs) {
      var p = pathAt(a.pts, pathLen(a.pts)), e = endOf(a), t = null, best = 1e9, V2 = g.victoryPoints || [];
      if (a.target != null && V2[a.target]) t = V2[a.target];
      if (!t) g.plan122.arrows.forEach(function (o) { if (o.team !== a.team || (o.kind !== 'assault' && o.kind !== 'flank')) return; var q = aimOf(g, o), d = hy(q.x - e.x, q.z - e.z); if (d < best && d < X.SBF_R) { best = d; t = q; } });
      if (!t) t = { x: e.x + p.dx * 42, z: e.z + p.dz * 42 };
      if (run.state !== 'done') {
        // …OR WHERE IT CAN DO IT FROM: in a fight, with the target in reach and in sight of most of it, it goes firm there. Pinned
        // short of the drawn place it never "arrived", and whoever waited for it never started (Village, 20 minutes).
        var can = 0, of = 0;
        if (run.inC) recs.forEach(function (r) { if (planted(r)) return; of++; if (hy(t.x - r.cx, t.z - r.cz) <= reachOf(g, r) * 0.95 && g._visibleAimFor(r, t.x, t.z)) can++; });
        if (march(g, a, run, recs, { all: true }) || (of && can >= of * 0.6)) { event(g, a, run, 'arrived'); run.state = 'done'; }
        return;
      }
      var in1 = goingIn(g, a, t), friends = friendsNear(g, a.team, t.x, t.z, X.LIFT);
      recs.forEach(function (r) {
        if (planted(r)) { stay(g, r, 'to support them'); return; }
        var vh = g.shelter122 === true ? viewHouse(g, a, run, r, t) : null; if (!vh && g.shelter122 === true) scrape(g, r);
        var dx = t.x - r.cx, dz = t.z - r.cz, L = hy(dx, dz) || 1, x = t.x + (friends ? dx / L * (X.LIFT + 8) : 0), z = t.z + (friends ? dz / L * (X.LIFT + 8) : 0), f = foeNear(g, a, x, z, friends ? 16 : 26, 20);
        if (f) shoot(g, a, r, f); else if (in1 && !friends && run.t - (run.beatT || (run.beatT = run.t)) < 240) beat(g, a, r, x, z); else stay(g, r, friends ? 'fire lifted' : 'to support them');
        if (vh) atOpenings(g, run, r, vh, t);                                  // after the order: a change of task drops their windows
      });
    },
    /** SNEAK, WATCH, REPORT, GET AWAY. It halts at each corner to look; an enemy seen ahead stops it where it can watch
     *  him; fired on, it goes back a bound and lies low. It never assaults. */
    recon: function (g, a, run, recs) {
      lanes(a, run, recs);
      var c = D.centre(recs.map(function (r) { return r.sq; })), hit = recs.some(function (r) { return r.live.some(function (u) { return g.time - (u._directT || -99) < 4; }); }), seen = foeNear(g, a, c.x, c.z, 75, 12);
      if (hit) { event(g, a, run, 'contact'); run.state = 'off'; run.offS = run.offS == null ? Math.max(0, run.s - X.BREAK - X.STRIDE_C) : run.offS; }
      else if (seen && run.state !== 'off') { event(g, a, run, 'contact'); run.state = 'watch'; }
      if (run.state === 'off') { var q = pathAt(a.pts, run.offS); recs.forEach(function (r) { var L = run.lane[r.sq.uid], x = q.x - q.dz * L.off * 0.6, z = q.z + q.dx * L.off * 0.6; if (hy(r.cx - x, r.cz - z) > X.ARRIVE && !L.low) g._squadTask(r, 'withdraw', x, z, seen ? { from: { x: seen.x, z: seen.z } } : {}); else { L.low = true; g._squadTask(r, 'reserve', r.cx, r.cz, { sneak: true }); r.sq._say122 = 'Broken off, watching'; } }); return; }
      if (run.state === 'watch') { recs.forEach(function (r) { g._squadTask(r, 'reserve', r.cx, r.cz, { sneak: true }); r.sq._say122 = 'Watching them'; }); if (!seen) { run.lost = run.lost || run.t; if (run.t - run.lost > 25) { run.state = 'go'; run.lost = 0; } } else run.lost = 0; return; }
      if (run.state === 'done') { recs.forEach(function (r) { g._squadTask(r, 'reserve', r.cx, r.cz, { sneak: true }); r.sq._say122 = 'Watching'; }); return; }
      // a halt to look at every corner
      var at = 0, stop = null, tot = pathLen(a.pts); for (var i = 1; i < a.pts.length; i++) { at += hy(a.pts[i].x - a.pts[i - 1].x, a.pts[i].z - a.pts[i - 1].z); if (at > (run.looked || 0) + 8 && at < tot - 4) { stop = at; break; } }
      if (march(g, a, run, recs, { sneak: eyesNear(g, a, c.x, c.z, 95), noFight: true, narrow: true, end: stop == null ? undefined : stop })) {
        if (stop == null) { event(g, a, run, 'arrived'); run.state = 'done'; return; }
        if (run.lookT == null) run.lookT = run.t;
        if (run.t - run.lookT > X.WATCH_S) { run.looked = stop; run.lookT = null; }
      }
    },
    /** Round by the way that was drawn, unseen, to where the assault starts; there it waits for the others to be in
     *  contact (`FLANK_S` at most) and goes in from the side. Found out on the way, it fights through. */
    flank: function (g, a, run, recs) {
      if (run.state === 'go') {
        var fc = D.centre(recs.map(function (r) { return r.sq; })), tg = aimOf(g, a);
        // (`press122`) it crept from 280 m out, at a hundred metres in a quarter of an hour, and was still "working round" when the battle ended: it walks the way that was drawn, and creeps the last of it
        var creep = pressed(g, recs) ? !!foeNear(g, a, fc.x, fc.z, X.CREEP, 20) : hy(fc.x - tg.x, fc.z - tg.z) < 70 || eyesNear(g, a, fc.x, fc.z, 95);
        if (!march(g, a, run, recs, { sneak: !run.inC && creep, narrow: true, end: Math.max(0, pathLen(a.pts) - X.ASSAULT_R) })) return;
        event(g, a, run, 'arrived'); run.state = 'lie'; run.lieT = run.t;
      }
      if (run.state === 'lie') {
        var o = goingIn(g, a, aimOf(g, a)), ready = !o || o._run.ev.contact != null || o._run.state === 'fire' || o._run.state === 'in';
        if (!ready && run.t - run.lieT < 90 && !run.inC) { recs.forEach(function (r) { g._squadTask(r, 'reserve', r.cx, r.cz, { sneak: true }); }); return; }
        run.state = 'fire'; run.fireT = run.t;
      }
      KIND.assault(g, a, run, recs);
    },
    /** The line is shared out; a house on a section's stretch of it is what the section holds. */
    hold: function (g, a, run, recs) {
      var p = a.pts, tot = pathLen(p), n = recs.length, all = 0, B = window.Buildings122;
      if (!run.post) {
        run.post = {}; var ax = p.length > 1 ? p[p.length - 1].x - p[0].x : 1, az = p.length > 1 ? p[p.length - 1].z - p[0].z : 0, taken = new Set();
        recs.slice().sort(function (u, v) { return (u.cx * ax + u.cz * az) - (v.cx * ax + v.cz * az); }).forEach(function (r, i) {
          var q = p.length < 2 ? { x: p[0].x + (i - (n - 1) / 2) * 11, z: p[0].z } : pathAt(p, tot * (i + 0.5) / n), foot = !r.live.some(function (u) { return u.def.vehicle || u.def.towed; }), h = B && foot ? B.buildingAt(q.x, q.z, 4) : null;
          if (h && !taken.has(h.id) && h.spots >= 4) { taken.add(h.id); var c = inHouse(h); q = { x: c.x, z: c.z, h: h.id }; }
          run.post[r.sq.uid] = { x: q.x, z: q.z, house: q.h || 0 };
        });
      }
      for (var i = 0; i < n; i++) {
        var r = recs[i], q = run.post[r.sq.uid] || (run.post[r.sq.uid] = { x: r.cx, z: r.cz }), d = hy(r.cx - q.x, r.cz - q.z);
        if (!q.at && d < X.ARRIVE) q.at = run.t;
        var idle = r.live.every(function (u) { return !u.path.length; });
        if (q.at && (idle && run.t - q.at > (q.house ? 20 : 4) || run.t - q.at > 60)) q.set = true;
        if (q.set && q.house && g.occupy122 === true) { all++; if (run.face == null) run.face = a.face != null ? a.face : D.faceFoe(g, a.team, q.x, q.z); holdHouse(g, run, r, q, Math.sin(run.face), Math.cos(run.face), 'the house'); }   // out toward the enemy, on whichever side of the line he is
        else if (q.set) { stay(g, r, 'the line'); all++; } else g._squadTask(r, d > 30 ? 'move' : 'hold', q.x, q.z, { r: 7, label: q.house ? 'the house' : 'the line', inPlace: false, stay122: false });
      }
      if (all === n) { event(g, a, run, 'arrived'); run.state = 'done'; }
    },
    follow: function (g, a, run, recs) {
      var o = a.follow ? D.arrow(g, a.follow) : null, lim = null;
      if (o && o._run && o._run.state !== 'done' && o._run.state !== 'back') {
        var tail = Infinity; o.group.squads.forEach(function (id) { var s = D.squadOf(g, id), w = o._run.lane[id], c = s && !(w && w.stay) && D.centre([s]); if (c) tail = Math.min(tail, pathProj(a.pts, c.x, c.z).s); });      // (its mortars stay where they can fire from: they are not its tail)
        lim = tail === Infinity ? null : Math.max(0, tail - X.GAP);
      } else if (o && !o._run) lim = 0;
      var won = !!(o && o._run && o._run.ev.taken != null && o._run.state === 'done');
      // the place is taken: it comes in, into the houses there or the ones it stands beside. It used to finish its march first, and
      // in contact that is a fight in the street: twenty of thirty-three men while the others sat in the houses
      if (won && g.occupy122 === true && run.state !== 'done' && run.state !== 'wait') { event(g, a, run, 'arrived'); run.state = 'done'; }
      if (run.state === 'done') { settle(g, a, run, recs, 'behind them', won ? aimOf(g, o) : null); return; }
      if (lim != null && lim < run.s + 3 && !run.inC) { recs.forEach(function (r) { stay(g, r, 'behind them'); }); return; }
      if (march(g, a, run, recs, { end: lim == null ? undefined : lim }) && lim == null) { event(g, a, run, 'arrived'); run.state = 'done'; }
    },
    /** BACK BY BOUNDS, from line to line (the arrow's corners, or every 30 u). One half lies and covers while the other
     *  goes back through it; then they change over. With nobody after it, it simply goes. */
    withdraw: function (g, a, run, recs) {
      if (run.state === 'done') { settle(g, a, run, recs, 'the new line'); return; }
      lanes(a, run, recs);
      var tot = pathLen(a.pts), c = D.centre(recs.map(function (r) { return r.sq; })), foe = foeNear(g, a, c.x, c.z, 130, 40), i;
      recs.forEach(function (r) { r.sq._say122 = 'Falling back'; });
      if (!foe && !run.inC && !run.cover) { if (march(g, a, run, recs, { noFight: true, all: true })) { event(g, a, run, 'arrived'); run.state = 'done'; } return; }
      if (recs.length < 2) { recs.forEach(function (r) { r.s = sOf(a, run, r); send(g, a, run, r, Math.min(tot, r.s + 30), { kind: 'withdraw' }); if (r.s > tot - X.ARRIVE) { event(g, a, run, 'arrived'); run.state = 'done'; } }); return; }
      if (!run.cover) {                                                                   // the halves, told off once: every other section
        run.cover = {}; recs.slice().sort(function (p, q) { return run.lane[p.sq.uid].off - run.lane[q.sq.uid].off; }).forEach(function (r, k) { run.cover[r.sq.uid] = k % 2; });
        run.half = 0; run.swapT = run.t; run.line = nextLine(a.pts, 0);
      }
      var mov = recs.filter(function (r) { return run.cover[r.sq.uid] === run.half; }), hold = recs.filter(function (r) { return run.cover[r.sq.uid] !== run.half; }), up = 0;
      recs.forEach(function (r) { r.s = sOf(a, run, r); });
      mov.forEach(function (r) { if (send(g, a, run, r, run.line, { kind: 'withdraw' })) up++; });
      hold.forEach(function (r) { r.sq._say122 = 'Covering the others back'; if (foe) shoot(g, a, r, foe); else stay(g, r, 'to cover them'); });
      run.s = Math.max(run.s, run.line);
      if (up >= mov.length * 0.6 || run.t - run.swapT > 75 || !mov.length) {
        if (run.line >= tot - 0.5 && hold.every(function (r) { return r.s > tot - X.ARRIVE * 1.4; })) { event(g, a, run, 'arrived'); run.state = 'done'; return; }
        run.half ^= 1; run.swapT = run.t; run.line = nextLine(a.pts, Math.max(run.line, 0)); recs.forEach(function (r) { r.sq._task = null; });
      }
    },
    /** Told to wait: it goes to the end of its arrow and lies up there. With a start of its own it waits where it is, and
     *  when the start comes it goes in as an advance. */
    reserve: function (g, a, run, recs) {
      if (a.start.at !== 'H') { KIND.advance(g, a, run, recs); return; }
      if (a.pts.length > 1 && run.state !== 'done') { if (march(g, a, run, recs, { all: true })) { event(g, a, run, 'arrived'); run.state = 'done'; } return; }
      run.state = 'done'; lanes(a, run, recs);
      var e = endOf(a), n = recs.length;
      recs.forEach(function (r, i) { var L = run.lane[r.sq.uid], p = pathAt(a.pts, pathLen(a.pts)), x = a.pts.length > 1 ? e.x - p.dz * L.off : e.x + (i - (n - 1) / 2) * 10, z = a.pts.length > 1 ? e.z + p.dx * L.off : e.z; g._squadTask(r, 'reserve', x, z, {}); });
    },
  };
  /** The next line to fall back to: a corner of the arrow, or 30 u on where the corners are further apart. */
  function nextLine(p, s) { var at = 0, tot = pathLen(p); for (var i = 1; i < p.length; i++) { at += hy(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); if (at > s + 10) return Math.min(at, s + 34 < at - 8 ? s + 30 : at); } return tot; }
  D._x = { step: step, cellFor: cellFor, openNear: openNear, started: started, lanes: lanes, march: march, KIND: KIND, nextLine: nextLine, cornerBefore: cornerBefore, legKind: legKind, shelter: shelter, fallBack: fallBack, felt: felt, onFeet: onFeet, screened: screened };

  // what the player is told, once each: his own arrows only
  D.onEvent = function (g, a, name) {
    if (a.team !== g.playerTeam || !g.ui) return;
    var V2 = a.target != null && g.victoryPoints ? g.victoryPoints[a.target] : null, n = a.group.name, where = V2 ? (V2.label || 'objective ' + V2.name) : 'the objective', ours = !V2 || V2.owner === a.team;      // (main, 26 Dec: "3rd Platoon has taken The church" at Son with the flag still theirs and "taken 0 of 3" over it: the flag says when it is ours)
    var t = { arrived: a.kind === 'recon' ? n + ': at the end of the route, nothing seen' : a.kind === 'withdraw' ? n + ': back on the new line' : n + ': in position', contact: a.kind === 'recon' ? n + ': enemy seen, watching him' : n + ': in contact', 'in': n + ': going in', taken: ours ? n + ' has taken ' + where : n + ' is at ' + where + ', nobody seen there', mauled: n + ' badly cut up, falling back', sorted: n + ' has sorted itself out: ' + (a._run && a._run.men || 0) + ' men, on Auto again', free: n + ': order carried out, on Auto again', lost: n + ' is gone', held: n + ' is held up: fire, smoke or another way round' }[name];
    if (t) g.ui.toast(t, name === 'mauled' || name === 'lost' || name === 'held' ? 'bad' : name === 'taken' && ours ? 'good' : undefined);
  };

  // ===========================================================================
  // THE ARROWS ON THE GROUND — a staff map's arrows, laid on the field
  // ===========================================================================
  // One mesh for every arrow (fill, outline, dashes in the shader) and one for the names along them: two draw calls,
  // built when the plan or the view of it changes, never per frame. A selected arrow shows its corners as handles.
  var Art = { dirty: true, mesh: null, text: null, sel: null, hot: null, key: '' };
  D.art = Art;
  /** The line as it is drawn: corners rounded off (Chaikin), then even steps. */
  function drawn(pts, step) {
    var p = pts.map(function (q) { return { x: q.x, z: q.z }; }), k, i;
    for (k = 0; k < 3 && p.length > 2; k++) {
      var n = [p[0]];
      for (i = 0; i < p.length - 1; i++) {
        var a = p[i], b = p[i + 1];
        if (i > 0) n.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
        if (i < p.length - 2) n.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
      }
      n.push(p[p.length - 1]); p = n;
    }
    var L = pathLen(p), m = Math.max(2, Math.ceil(L / step)), out = [];
    for (i = 0; i <= m; i++) out.push(pathAt(p, L * i / m));
    for (i = 0; i < out.length; i++) {                    // the way it runs, over both neighbours: no kink from piece to piece
      var q0 = out[Math.max(0, i - 1)], q1 = out[Math.min(m, i + 1)], dx = q1.x - q0.x, dz = q1.z - q0.z, d = hy(dx, dz) || 1;
      out[i].dx = dx / d; out[i].dz = dz / d; out[i].s = L * i / m;
    }
    out.len = L; return out;
  }
  D.drawn = drawn;
  /** Half the shaft's width along the line: broad where the group forms up, narrowing to the neck, and never wider than
   *  the bend it goes round. */
  function widths(c, w0, w1, neck) {
    var n = c.length, h = [], i, k;
    for (i = 0; i < n; i++) { var t = cl(c[i].s / Math.max(1e-6, neck), 0, 1); h.push(w0 + (w1 - w0) * (1 - (1 - t) * (1 - t))); }
    for (i = 1; i < n - 1; i++) {
      var a = Math.atan2(c[i + 1].dx, c[i + 1].dz) - Math.atan2(c[i - 1].dx, c[i - 1].dz);
      while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2;
      var r = (c[i + 1].s - c[i - 1].s) / Math.max(1e-4, Math.abs(a)); h[i] = Math.min(h[i], Math.max(0.5, r * 0.8));
    }
    for (k = 0; k < 10; k++) { var g = h.slice(); for (i = 1; i < n - 1; i++) g[i] = Math.min(h[i], (h[i - 1] + 2 * h[i] + h[i + 1]) / 4); h = g; }
    return h;
  }
  var AVS = [
    'attribute vec4 acol; attribute vec4 aed; attribute float astr; varying vec4 vC; varying vec4 vE; varying float vS; uniform float uPull;',
    'void main() { vC = acol; vE = aed; vS = astr; vec4 p = modelViewMatrix * vec4(position, 1.0); float L = length(p.xyz);',
    '  p.xyz *= (L - min(L * 0.5, clamp(uPull * L, 0.5, 2.2))) / max(L, 1e-4); gl_Position = projectionMatrix * p; }',
  ].join('\n');
  var AFS = [
    'varying vec4 vC; varying vec4 vE; varying float vS; uniform float uPr;',
    // vE: x, y = distance to the two nearest edges (u); z = along the arrow (u); w = pattern: 0 solid, 1 dashed, 2 hatched, 3 line work.
    // vC.a = the fill (light: the ground and the men show through it); vS = the arrow's strength, faint in battle, full when chosen
    'void main() {',
    '  float d = min(vE.x / max(fwidth(vE.x), 1e-6), vE.y / max(fwidth(vE.y), 1e-6)) / uPr;',
    '  float pat = floor(vE.w + 0.5), line = 1.0 - smoothstep(1.0, 1.75, d), dash = 1.0;',
    '  if (pat > 0.5 && pat < 1.5) { float q = fract(vE.z / 3.4); dash = smoothstep(0.0, 0.06, q) * (1.0 - smoothstep(0.60, 0.66, q)); }',
    '  float under = (1.0 - smoothstep(1.6, 3.2, d)) * 0.34 * dash;',                      // a dark breath inside the edge: it holds on snow and on crops
    '  float fill = vC.a * (1.0 + 0.45 * exp(-d / 8.0) * dash);',
    '  if (pat > 1.5 && pat < 2.5) fill *= 0.45 + 0.9 * smoothstep(0.35, 0.5, abs(fract((vE.z + vE.x * 1.2) / 2.6) - 0.5) * 2.0);',
    '  float s = min(1.0, vS), a; vec3 c;',
    '  if (pat > 2.5) { a = s * 0.95 * clamp(d + 0.5, 0.0, 1.0); c = mix(vC.rgb, vec3(1.0), 0.22); }',
    '  else { float e = line * dash; a = max(fill, max(e * s, under * s)); c = mix(mix(vC.rgb, vec3(0.03, 0.04, 0.05), under * (1.0 - e) * 1.4), mix(vC.rgb, vec3(1.0), 0.26), e); }',
    '  if (a < 0.004) discard; gl_FragColor = vec4(c, a); }',
  ].join('\n');
  function Buf() { this.p = []; this.c = []; this.e = []; this.i = []; this.s = []; this.str = 1; }
  Buf.prototype.v = function (x, y, z, col, a, e1, e2, s, pat) { this.p.push(x, y, z); this.c.push(col[0], col[1], col[2], a); this.e.push(e1, e2, s, pat); this.s.push(this.str); return this.p.length / 3 - 1; };
  Buf.prototype.q = function (a, b, c, d) { this.i.push(a, b, c, c, b, d); };
  /** How each kind is drawn: half-width of tail and neck against the frontage, the head, the fill and the pattern. */
  var LOOK = {
    assault:  { tail: 0.50, neck: 0.30, head: 1.95, fill: 0.17, pat: 0 },
    advance:  { tail: 0.44, neck: 0.27, head: 1.90, fill: 0.10, pat: 0 },
    flank:    { tail: 0.40, neck: 0.24, head: 2.00, fill: 0.14, pat: 2 },
    recon:    { tail: 0.13, neck: 0.10, head: 2.70, fill: 0.09, pat: 0 },
    sbf:      { tail: 0.17, neck: 0.14, head: 0,    fill: 0.10, pat: 0 },
    follow:   { tail: 0.36, neck: 0.24, head: 1.85, fill: 0.035, pat: 1 },
    reserve:  { tail: 0.40, neck: 0.30, head: 1.65, fill: 0.03, pat: 1 },
    withdraw: { tail: 0.28, neck: 0.22, head: 1.90, fill: 0.06, pat: 0 },
  };
  /** The width it is drawn at: the group's frontage, never more than eighty metres. */
  function wideOf(a) { return cl(a.width, 7, 20); }
  D.LOOK = LOOK;
  function arrowShape(B, g, a, col, str) {
    var T = g.terrain, y = function (x, z) { return T.heightAt(x, z) + 0.22; }, i, k, W = wideOf(a);
    if (a.kind === 'hold' || a.pts.length < 2) { holdShape(B, g, a, col, str, y); return; }
    var L = LOOK[a.kind] || LOOK.advance, c = drawn(a.pts, 1.6), tot = c.len, w0 = W * L.tail, w1 = Math.max(0.55, W * L.neck), al = L.fill * Math.min(1.25, str); B.str = str;
    var hw = L.head ? Math.max(w1 * L.head, 1.5) : 0, hl = L.head ? Math.min(hw * 1.55, tot * 0.45) : 0, neck = tot - hl;
    if (hl && hw > hl * 1.2) hw = hl * 1.2;
    var H = widths(c, w0, w1, neck), nx = Math.max(2, Math.ceil(Math.max(w0, w1) * 2 / 2.4)), rows = [];
    var notch = L.head ? Math.min(w0 * 0.55, neck * 0.25) : 0;          // the swallow tail
    var row = function (q, h, s) {
      var r = [];
      for (k = 0; k <= nx; k++) {
        var t = k / nx * 2 - 1, back = s < 1e-6 ? notch * (1 - Math.abs(t)) : 0, x = q.x - q.dz * h * t + q.dx * back, z = q.z + q.dx * h * t + q.dz * back;
        r.push(B.v(x, y(x, z), z, col, al, h * (1 - Math.abs(t)), s < 1e-6 ? 0 : Math.max(0, s - notch * (1 - Math.abs(t))) * 0.9, s, L.pat));
      }
      return r;
    };
    for (i = 0; i < c.length; i++) {
      if (c[i].s > neck - 0.4) break;
      if (i && c[i].s < notch * 0.9) continue;
      rows.push(row(c[i], H[i], c[i].s));
    }
    var nk = pathAt(c, neck), t2 = c[Math.min(c.length - 1, Math.ceil(neck / tot * (c.length - 1)))]; nk.dx = t2.dx; nk.dz = t2.dz;
    rows.push(row(nk, w1, neck));
    for (i = 1; i < rows.length; i++) for (k = 0; k < nx; k++) B.q(rows[i - 1][k], rows[i - 1][k + 1], rows[i][k], rows[i][k + 1]);
    var tip = c[c.length - 1];
    if (L.head) {                                         // the head, over the ground in thin slices
      var hx = tip.x - nk.x, hz = tip.z - nk.z, hL = hy(hx, hz) || 1; hx /= hL; hz /= hL;
      var sl = hw / Math.sqrt(hw * hw + hL * hL) * hL / hL, N = Math.max(3, Math.ceil(hL / 1.4)), cos = hL / Math.sqrt(hw * hw + hL * hL), prev = null;
      for (i = 0; i <= N; i++) {
        var t = i / N, h = hw * (1 - t), bx = nk.x + hx * hL * t, bz = nk.z + hz * hL * t, r2 = [], M = 8;
        for (k = 0; k <= M; k++) {
          var u = k / M * 2 - 1, X = bx - hz * h * u, Z = bz + hx * h * u, over = Math.abs(h * u) > w1 + 1e-3;
          r2.push(B.v(X, y(X, Z), Z, col, al * 1.35, h * (1 - Math.abs(u)) * cos, over ? hL * t : hL * t + (w1 - Math.min(w1, Math.abs(h * u))) + (Math.abs(h * u) < w1 ? 0.6 : 0), neck + hL * t, L.pat));
        }
        if (prev) for (k = 0; k < M; k++) B.q(prev[k], prev[k + 1], r2[k], r2[k + 1]);
        prev = r2;
      }
    } else if (a.kind === 'sbf') fireShape(B, g, a, col, str, y, tip, W);
  }
  /** A thin stroke on the ground (ticks, rays). */
  function stroke(B, ax, az, bx, bz, w, col, str, y) {
    B.str = str;
    var dx = bx - ax, dz = bz - az, L = hy(dx, dz) || 1, n = Math.max(1, Math.ceil(L / 1.6)), nx = -dz / L * w, nz = dx / L * w, p = null;
    for (var i = 0; i <= n; i++) {
      var x = ax + dx * i / n, z = az + dz * i / n, l = B.v(x - nx, y(x - nx, z - nz), z - nz, col, 0, 0, 1e3, 0, 3), m = B.v(x, y(x, z), z, col, 0, w, 1e3, 0, 3), r = B.v(x + nx, y(x + nx, z + nz), z + nz, col, 0, 0, 1e3, 0, 3);
      if (p) { B.q(p[0], p[1], l, m); B.q(p[1], p[2], m, r); }
      p = [l, m, r];
    }
  }
  /** Support by fire: a firing line across the end, and three rays of fire from it toward the target. */
  function fireShape(B, g, a, col, str, y, tip, W) {
    var V = a.target != null && g.victoryPoints ? g.victoryPoints[a.target] : null, dx = tip.dx, dz = tip.dz;
    if (V && hy(V.x - tip.x, V.z - tip.z) > 6) { var L = hy(V.x - tip.x, V.z - tip.z); dx = (V.x - tip.x) / L; dz = (V.z - tip.z) / L; }
    var h = W * 0.42; stroke(B, tip.x + dz * h, tip.z - dx * h, tip.x - dz * h, tip.z + dx * h, 0.34, col, str, y);
    for (var i = -1; i <= 1; i++) {
      var x0 = tip.x - dz * h * i * 0.8 + dx * 1.2, z0 = tip.z + dx * h * i * 0.8 + dz * 1.2, r = V ? Math.min(26, hy(V.x - tip.x, V.z - tip.z) * 0.55) : 18;
      for (var k = 0; k < 4; k++) { var s0 = r * k / 4, s1 = s0 + r / 4 * 0.55; stroke(B, x0 + dx * s0, z0 + dz * s0, x0 + dx * s1, z0 + dz * s1, 0.15, col, str, y); }
      var ex = x0 + dx * r, ez = z0 + dz * r; stroke(B, ex, ez, ex - dx * 1.5 - dz * 1.0, ez - dz * 1.5 + dx * 1.0, 0.15, col, str, y); stroke(B, ex, ez, ex - dx * 1.5 + dz * 1.0, ez - dz * 1.5 - dx * 1.0, 0.15, col, str, y);
    }
  }
  /** Hold: the line to be held, with its ticks toward the enemy. */
  function holdShape(B, g, a, col, str, y) {
    var p = a.pts, W = Math.max(10, a.width);
    if (p.length < 2) { var f = a.face != null ? a.face : D.faceFoe(g, a.team, p[0].x, p[0].z), rx = Math.cos(f), rz = -Math.sin(f); p = [{ x: p[0].x - rx * W / 2, z: p[0].z - rz * W / 2 }, { x: p[0].x + rx * W / 2, z: p[0].z + rz * W / 2 }]; }
    var c = drawn(p, 1.6), m = c[c.length >> 1], ff = D.faceFoe(g, a.team, m.x, m.z), side = (-m.dz * Math.sin(ff) + m.dx * Math.cos(ff)) >= 0 ? 1 : -1, i;
    for (i = 1; i < c.length; i++) stroke(B, c[i - 1].x, c[i - 1].z, c[i].x, c[i].z, 0.3, col, str, y);
    for (var s = 1; s < c.len; s += 3) { var q = pathAt(c, s); stroke(B, q.x, q.z, q.x - q.dz * side * 1.8, q.z + q.dx * side * 1.8, 0.2, col, str, y); }
  }

  /** The names, painted once on a canvas, each long (the kind and the start with it) and short (the name alone); a strip
   *  along the arrow carries one of them, turned to be read from where the camera stands, at a size that can be read. */
  function names(g, list) {
    var C = Art.cv || (Art.cv = document.createElement('canvas')), rows = [], H = 64;
    list.forEach(function (L) { rows.push({ L: L, k: 'long', t: L.text }, { L: L, k: 'short', t: L.name }); });
    C.width = 1024; C.height = Math.max(64, H * Math.pow(2, Math.ceil(Math.log(Math.max(1, rows.length)) / Math.LN2)));
    var c = C.getContext('2d'); c.clearRect(0, 0, C.width, C.height);
    c.textBaseline = 'middle'; c.lineJoin = 'round';
    rows.forEach(function (r, i) {
      c.font = '700 40px "Avenir Next Condensed", "Avenir Next", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
      var t = r.t.toUpperCase(), w = c.measureText(t).width, k = Math.min(1, 1000 / w);
      c.save(); c.translate(12, H * i + H / 2 + 2); c.scale(k, 1);
      c.lineWidth = 10; c.strokeStyle = 'rgba(8,10,9,0.86)'; c.strokeText(t, 0, 0); c.fillStyle = '#f7f2e2'; c.fillText(t, 0, 0); c.restore();
      r.L[r.k] = { u1: (w * k + 24) / 1024, v0: 1 - H * i / C.height, v1: 1 - H * (i + 1) / C.height, asp: (w * k + 24) / H };
    });
    if (Art.tex) Art.tex.dispose();
    Art.tex = new THREE.CanvasTexture(C); Art.tex.anisotropy = 4; Art.tex.minFilter = THREE.LinearMipmapLinearFilter;
  }
  D.startText = function (g, a) {
    var s = a.start;
    if (a.kind === 'follow' && a.follow && s.at === 'H') { var f = D.arrow(g, a.follow); if (f) return 'behind ' + f.group.name; }
    if (s.at === 'T') return 'H+' + (s.sec % 60 ? (s.sec / 60).toFixed(1) : s.sec / 60);
    if (s.at === 'phase') { var o = D.arrow(g, s.arrow); return (s.event === 'contact' ? 'on contact, ' : s.event === 'taken' ? 'after ' : 'when up, ') + (o ? o.group.name : '?'); }
    return '';
  };
  function rgbOf(g, T) { var c = new THREE.Color(g.teamColorHex(T)), h = {}; c.getHSL(h); c.setHSL(h.h, Math.min(1, h.s * 1.15), Math.min(0.62, h.l * 1.12)); return [c.r, c.g, c.b]; }

  /** Which arrows this player sees, how strongly each is drawn, and what is written on it. */
  function visibleArrows(g) {
    var P = g.plan122; if (!P || g.fpv || g.mode !== 'play') return [];
    var still = !!(g.paused || g.deployment || V), sel = new Set((g.selection || []).map(function (u) { return u.squad && u.squad.uid; }));
    return P.arrows.filter(function (a) { return a.team === g.playerTeam || D.showAll; }).map(function (a) {
      var chosen = Art.sel === a.id || a.group.squads.some(function (id) { return sel.has(id); }), over = !!(a._run && (a._run.state === 'done' || a._run.over != null));
      return { a: a, str: (Art.sel === a.id ? 1.25 : chosen ? 1.05 : still ? 0.85 : 0.42) * (over && !chosen ? 0.6 : 1) };
    });
  }
  Art.build = function (g) {
    var L = visibleArrows(g);
    if (!Art.mesh) {
      if (!L.length) { Art.list = L; Art.mini(g); return; }
      cosmeticScope(function () {
        Art.uni = { uPr: { value: 1 }, uPull: { value: 0.01 } };
        Art.mat = new THREE.ShaderMaterial({ uniforms: Art.uni, vertexShader: AVS, fragmentShader: AFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { derivatives: true } });
        Art.mat.toneMapped = false;
        Art.mesh = new THREE.Mesh(new THREE.BufferGeometry(), Art.mat); Art.mesh.frustumCulled = false; Art.mesh.renderOrder = 4; Art.mesh.name = 'arrows122';
        Art.tmat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 1 }); Art.tmat.toneMapped = false;
        Art.text = new THREE.Mesh(new THREE.BufferGeometry(), Art.tmat); Art.text.frustumCulled = false; Art.text.renderOrder = 5; Art.text.name = 'arrowNames122';
      }, null, []);
    }
    if (Art.mesh.parent !== g.scene) { g.scene.add(Art.mesh); g.scene.add(Art.text); }
    Art.mesh.visible = Art.text.visible = L.length > 0;
    Art.list = L; Art.mini(g);
    if (!L.length) return;
    var B = new Buf();
    L.forEach(function (o) { arrowShape(B, g, o.a, rgbOf(g, o.a.team), o.str); });
    cosmeticScope(function () {
      var G = new THREE.BufferGeometry();
      G.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); G.setAttribute('acol', new THREE.Float32BufferAttribute(B.c, 4)); G.setAttribute('aed', new THREE.Float32BufferAttribute(B.e, 4)); G.setAttribute('astr', new THREE.Float32BufferAttribute(B.s, 1));
      G.setIndex(B.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(B.i, 1) : new THREE.Uint16BufferAttribute(B.i, 1));
      Art.mesh.geometry.dispose(); Art.mesh.geometry = G; Art.tris = B.i.length / 3;
      Art.labels = L.map(function (o) { var t = D.startText(g, o.a); return { o: o, name: o.a.group.name, text: o.a.group.name + '  ·  ' + D.KIND_NAME[o.a.kind] + (t ? '  ·  ' + t : '') }; });
      names(g, Art.labels); Art.tmat.map = Art.tex; Art.tmat.needsUpdate = true;
    }, null, []);
    Art.tkey = '';
  };
  /** The name strips, laid again when the camera has moved or the squads' cards have: along the arrow, where no card
   *  lies on them. `TXT_PX` is the letter box on the screen; at that size the long name is used where the arrow has room
   *  for it, else the name alone, which may run past the arrow's ends rather than shrink. */
  var TXT_PX = 21;
  Art.lay = function (g) {
    if (!Art.labels || !Art.labels.length || !Art.text.visible) return;
    var cam = g.camera, R = g.cameraRig, k = 2 * Math.tan(cam.fov * Math.PI / 360) / window.innerHeight, hits = g.tacView && g._tacHits || [], hk = 0, i, j;
    for (i = 0; i < hits.length; i++) hk = (hk * 31 + ((hits[i].x0 / 12) | 0) * 7 + ((hits[i].y0 / 12) | 0)) | 0;
    var key = Math.round(Math.log(R.dist) * 12) + '|' + Math.round(R.angle * 8) + '|' + Math.round(R.target.x / 6) + '|' + Math.round(R.target.z / 6) + '|' + hk + '|' + window.innerWidth;
    if (key === Art.tkey) return;
    Art.tkey = key;
    var P = [], UV = [], I = [], rx = Math.cos(R.angle), rz = -Math.sin(R.angle), T = g.terrain, op = 0, V3 = new THREE.Vector3(), W2 = window.innerWidth / 2, H2 = window.innerHeight / 2;
    var scr = function (x, z) { V3.set(x, T.heightAt(x, z) + 0.5, z).project(cam); return [(V3.x + 1) * W2, (1 - V3.y) * H2, V3.z]; }, laid = [];
    Art.labels.forEach(function (L) {
      var a = L.o.a, W = wideOf(a), lk = LOOK[a.kind], line = a.kind === 'hold' || a.pts.length < 2, c = drawn(a.pts.length < 2 ? [{ x: a.pts[0].x - rx * 8, z: a.pts[0].z - rz * 8 }, { x: a.pts[0].x + rx * 8, z: a.pts[0].z + rz * 8 }] : a.pts, 1.2), best = null, bs = -Infinity;
      [0.42, 0.55, 0.3, 0.68, 0.8, 0.18].forEach(function (f, n) {
        var mid = pathAt(c, c.len * f), dx = cam.position.x - mid.x, dz = cam.position.z - mid.z, dy = cam.position.y - T.heightAt(mid.x, mid.z), px = Math.sqrt(dx * dx + dz * dz + dy * dy) * k;
        // letters as they look, not as they lie: the ground is seen at a slant, so what runs away from the eye is stretched
        var ar = mid.dx * rx + mid.dz * rz, af = mid.dx * rz - mid.dz * rx, along = Math.sqrt(ar * ar + af * af * 0.41), across = Math.sqrt(af * af + ar * ar * 0.41), way = ar >= 0 ? 1 : -1;
        var hs = Math.max(TXT_PX * px, line ? 1.4 : Math.min(2.2, W * (lk.neck + lk.tail) * 0.34)), wl = hs * L.long.asp / along, v = wl <= c.len * 0.94 ? L.long : L.short, h = hs / across, w = hs * v.asp / along, room = W * (lk ? lk.neck + lk.tail : 0) * 0.92;
        var off = line ? h * 0.95 : h > room * 1.25 ? W * lk.tail * 0.9 + h * 0.55 : 0, s0 = c.len * f - w / 2; if (w < c.len * 0.96) s0 = cl(s0, c.len * 0.02, c.len * 0.98 - w);
        // what of it a card would cover, or another name
        var cover = 0, box = [1e9, 1e9, -1e9, -1e9], q, s, m = 6;
        for (i = 0; i <= m; i++) { s = s0 + w * i / m; q = pathAt(c, cl(s, 0, c.len)); var ex = s < 0 ? s : s > c.len ? s - c.len : 0, X = q.x + q.dx * ex + q.dz * way * off, Z = q.z + q.dz * ex - q.dx * way * off, r = scr(X, Z); box = [Math.min(box[0], r[0]), Math.min(box[1], r[1]), Math.max(box[2], r[0]), Math.max(box[3], r[1])];
          for (j = 0; j < hits.length; j++) if (r[0] > hits[j].x0 - 22 && r[0] < hits[j].x0 + hits[j].w + 22 && r[1] > hits[j].y0 - 26 && r[1] < hits[j].y0 + hits[j].h + 24) { cover++; break; } }
        for (j = 0; j < laid.length; j++) if (box[0] < laid[j][2] + 6 && box[2] > laid[j][0] - 6 && box[1] < laid[j][3] + 6 && box[3] > laid[j][1] - 6) cover += 2;
        var sc = -cover * 3 - n * 0.4 + (v === L.long ? 1 : 0);
        if (sc > bs) { bs = sc; best = { w: w, h: h, s0: s0, way: way, off: off, v: v, box: box, cover: cover }; }
      });
      if (!best) return;
      laid.push(best.box); op = Math.max(op, L.o.str);
      var B2 = best, n2 = Math.max(2, Math.ceil(B2.w / 1.2)), base = P.length / 3;
      for (i = 0; i <= n2; i++) {
        var s = B2.s0 + B2.w * (B2.way > 0 ? i : n2 - i) / n2, q2 = pathAt(c, cl(s, 0, c.len)), ex = s < 0 ? s : s > c.len ? s - c.len : 0, x = q2.x + q2.dx * ex, z = q2.z + q2.dz * ex, nx = q2.dz * B2.way, nz = -q2.dx * B2.way;   // up the page
        for (j = -1; j <= 1; j += 2) { var X2 = x + nx * (B2.h / 2 * j + B2.off), Z2 = z + nz * (B2.h / 2 * j + B2.off); P.push(X2, T.heightAt(X2, Z2) + 0.5, Z2); UV.push(B2.v.u1 * i / n2, j > 0 ? B2.v.v0 : B2.v.v1); }
        if (i) I.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2, base + i * 2 - 1, base + i * 2 + 1);
      }
    });
    Art.laid = laid.length;
    cosmeticScope(function () {
      var G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); G.setIndex(I);
      Art.text.geometry.dispose(); Art.text.geometry = G;
    }, null, []);
    Art.tmat.opacity = cl(0.3 + op * 0.8, 0.45, 1);
  };
  Art.mini = function (g) {
    var box = document.getElementById('minimap'), C = Art.mc; if (!box || (!C && !(Art.list && Art.list.length) && !(V && V.mode === 'phase'))) return;
    if (!C) { C = Art.mc = document.createElement('canvas'); C.width = C.height = 336; C.style.cssText = 'position:absolute;left:0;top:0;width:168px;height:168px;pointer-events:none'; box.appendChild(C); }
    var c = C.getContext('2d'), k = 336 / (HALF * 2), L = Art.list || [], R = V && V.mode === 'phase' ? V.rects : null; c.clearRect(0, 0, 336, 336);
    if (R) { c.strokeStyle = g.teamColorCss(V.T); c.lineWidth = 2.5; R.forEach(function (r) { c.strokeRect((r.x0 + HALF) * k, (r.z0 + HALF) * k, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); }); }
    L.forEach(function (o) {
      var p = o.a.pts, q = p[p.length - 1]; if (p.length < 2) return;
      c.strokeStyle = c.fillStyle = g.teamColorCss(o.a.team); c.globalAlpha = cl(0.35 + o.str * 0.6, 0.4, 1); c.lineWidth = 4; c.setLineDash(LOOK[o.a.kind] && LOOK[o.a.kind].pat === 1 ? [7, 5] : []);
      c.beginPath(); p.forEach(function (v, i) { c[i ? 'lineTo' : 'moveTo']((v.x + HALF) * k, (v.z + HALF) * k); }); c.stroke(); c.setLineDash([]);
      if (o.a.kind !== 'hold') { var e = pathAt(p, pathLen(p)), x = (q.x + HALF) * k, z = (q.z + HALF) * k; c.beginPath(); c.moveTo(x + e.dx * 9, z + e.dz * 9); c.lineTo(x - e.dz * 7, z + e.dx * 7); c.lineTo(x + e.dz * 7, z - e.dx * 7); c.closePath(); c.fill(); }
      c.globalAlpha = 1;
    });
  };
  Art.frame = function (g) {
    var P = g.plan122, n = P ? P.arrows.length : 0;
    if (!n && !(Art.mesh && Art.mesh.visible) && !Art.dirty) return;
    var sel = 0, S = g.selection || []; for (var i = 0; i < S.length; i++) sel = (sel * 31 + (S[i].id | 0)) | 0;
    var st = ''; if (P) for (i = 0; i < n; i++) st += P.arrows[i]._run ? P.arrows[i]._run.state[0] : '-';
    var key = n + '|' + Art.sel + '|' + sel + '|' + (g.paused || g.deployment || V ? 1 : 0) + '|' + (g.fpv ? 1 : 0) + '|' + g.mode + '|' + st + '|' + g.playerTeam;
    if (Art.dirty || key !== Art.key) { Art.dirty = false; Art.key = key; Art.build(g); }
    if (Art.mesh && Art.mesh.visible) { Art.uni.uPr.value = g.renderer.getPixelRatio(); Art.tmat.depthTest = !(g.paused || g.deployment || V); Art.lay(g); }   // while he plans, a name shows through the houses; in the battle it does not
  };

  // ===========================================================================
  // THE PHASE — set up the way Close Combat does it; and the same table in battle, for the arrows (`D.openPlan`)
  // ===========================================================================
  var V = null;                // the open view: { g, T, mode: 'phase' | 'battle', ... }
  D.view = function () { return V; };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var CSS = [
    'body.d122{--d2-font:"Avenir Next","Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;--d2-panel:rgba(16,19,17,.94);--d2-raise:#1c211d;--d2-raise2:#272e27;--d2-line:#394036;--d2-kh:#cfb87c;--d2-khd:#8d7f58;--d2-text:#dedccd;--d2-dim:#979a8a;--d2-faint:#70745f;--d2-warn:#dba955}',
    'body.d122p #sqPanel,body.d122p #hudRail,body.d122p #formationBar,body.d122p #commandBar,body.d122p #ccBar,body.d122p #controlsHint,body.d122p #unitInfo,body.d122p #u7Paused,body.d122p #deployBar,body.d122p #ccMenu,body.d122p #countPill{display:none!important}',
    'body.d122b #sqPanel,body.d122b #formationBar,body.d122b #commandBar,body.d122b #ccBar,body.d122b #controlsHint,body.d122b #unitInfo{display:none!important}',
    '#d122{display:none;font:12px/1.4 var(--d2-font);color:var(--d2-text);font-variant-numeric:tabular-nums}body.d122 #d122{display:block}',
    '#d122 .d2-p{position:fixed;background:var(--d2-panel);border:1px solid var(--d2-line);border-top:2px solid var(--d2-khd);border-radius:3px;box-shadow:0 2px 10px rgba(0,0,0,.5);z-index:125;box-sizing:border-box}',
    '#d122 .d2-left{left:8px;top:47px;bottom:10px;width:262px;display:flex;flex-direction:column;overflow:hidden}',
    '#d122 .d2-h{flex:none;padding:8px 10px 7px;border-bottom:1px solid var(--d2-line)}',
    '#d122 .d2-h b{display:block;font-size:14px;line-height:1.2;color:var(--d2-text)}#d122 .d2-h i{display:block;font:700 9.5px/1.2 var(--d2-font);letter-spacing:1.4px;text-transform:uppercase;color:var(--d2-kh);margin-bottom:3px}',
    '#d122 .d2-h p{margin:5px 0 0;font-size:11px;line-height:1.38;color:var(--d2-dim)}#d122 .d2-h p.r{color:var(--d2-text)}',
    '#d122 .d2-list{flex:1;min-height:60px;overflow:auto;padding:4px 0}#d122 .d2-list::-webkit-scrollbar{width:6px}#d122 .d2-list::-webkit-scrollbar-thumb{background:#566049;border-radius:3px}',
    '#d122 .d2-g{padding:6px 9px 6px 7px;border-left:3px solid transparent;cursor:grab;user-select:none;-webkit-user-select:none}#d122 .d2-g:hover{background:var(--d2-raise)}#d122 .d2-g.on{background:var(--d2-raise2);border-left-color:var(--d2-kh)}',
    '#d122 .d2-g .t{display:grid;grid-template-columns:24px minmax(0,1fr) auto;gap:7px;align-items:center}#d122 .d2-g .t b{font-size:12px;font-weight:700;overflow-wrap:anywhere;line-height:1.2}#d122 .d2-g .t s{text-decoration:none;font-size:11px;color:var(--d2-dim);white-space:nowrap}',
    '#d122 .d2-g .o{margin:4px 0 0 31px;display:flex;flex-wrap:wrap;gap:4px}#d122 .d2-g .o span{font-size:10.5px;line-height:1.25;padding:2px 6px;border:1px solid var(--d2-line);border-radius:2px;background:var(--d2-raise);color:var(--d2-dim)}',
    '#d122 .d2-g .o span.a{border-color:var(--d2-own);color:var(--d2-own);cursor:pointer}#d122 .d2-g .o span.a.on{background:var(--d2-own);color:#101410;font-weight:700}#d122 .d2-g .o span.w{color:var(--d2-warn);border-color:var(--d2-warn)}',
    '#d122 .d2-s{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px;padding:3px 9px 3px 41px;font-size:11px;cursor:grab;color:var(--d2-dim);user-select:none;-webkit-user-select:none}#d122 .d2-s:hover{background:var(--d2-raise);color:var(--d2-text)}#d122 .d2-s.on{color:var(--d2-kh)}#d122 .d2-s em{font-style:normal;color:var(--d2-faint);text-align:right}',
    '#d122 svg.sym{width:24px;height:16px;display:block;color:var(--d2-own)}',
    '#d122 .d2-bar{left:278px;right:12px;bottom:10px;display:flex;flex-direction:column;gap:6px;padding:7px 9px;max-width:1080px;margin:0 auto}',
    '#d122 .d2-r{display:flex;flex-wrap:wrap;gap:5px;align-items:center}#d122 .d2-r>u{text-decoration:none;font:700 9.5px/1 var(--d2-font);letter-spacing:1.3px;text-transform:uppercase;color:var(--d2-kh);margin-right:2px}#d122 .d2-r .sp{flex:1 1 8px}',
    '#d122 button,#d122 select{font:600 11.5px/1.15 var(--d2-font);color:var(--d2-text);background:var(--d2-raise);border:1px solid var(--d2-line);border-radius:2px;padding:6px 9px;cursor:pointer;white-space:nowrap}#d122 button:hover,#d122 select:hover{background:var(--d2-raise2);border-color:var(--d2-khd);color:#fff}',
    '#d122 button[disabled]{opacity:.42;cursor:default;pointer-events:none}#d122 button.on{background:var(--d2-kh);border-color:var(--d2-kh);color:#14150f}#d122 button small{font-size:9.5px;font-weight:600;color:var(--d2-faint);margin-left:5px}#d122 button.on small{color:#4d4526}',
    '#d122 button.go{background:var(--d2-kh);border-color:var(--d2-kh);color:#14150f;font-size:13px;font-weight:800;padding:8px 18px}#d122 button.go:hover{background:#e2cd95;color:#14150f}',
    '#d122 .d2-say{font-size:11px;color:var(--d2-dim);min-height:15px;line-height:1.35}#d122 .d2-say b{color:var(--d2-text)}',
    '#d122 .d2-tip{position:fixed;z-index:210;display:none;max-width:260px;padding:4px 8px;background:#0b0d0b;border:1px solid #566049;border-radius:2px;font-size:11px;line-height:1.35;pointer-events:none}#d122 .d2-tip.bad{border-color:#dc6f5c;color:#f4d9d2}#d122 .d2-tip b{color:var(--d2-kh)}',
    '#d122 .d2-m{position:fixed;left:0;top:0;z-index:20;pointer-events:none;will-change:transform}#d122 .d2-m svg.sym{display:block;width:34px;height:26px;margin:-13px 0 0 -17px;overflow:visible;color:var(--d2-foe)}#d122 .d2-m span{position:absolute;left:0;top:15px;transform:translateX(-50%);font:700 9px/1 var(--d2-font);letter-spacing:.6px;color:var(--d2-foe);text-shadow:0 0 3px #000,0 0 3px #000;white-space:nowrap;text-transform:uppercase}',
    '@media (max-width:1100px){#d122 .d2-left{width:214px}#d122 .d2-bar{left:230px}#d122 .d2-g .t{grid-template-columns:20px minmax(0,1fr) auto;gap:5px}#d122 svg.sym{width:20px;height:14px}#d122 .d2-g .o{margin-left:25px}#d122 .d2-s{padding-left:33px}#d122 button{padding:5px 7px}#d122 button small{display:none}}',
    '@media (max-width:720px){#d122 .d2-left{width:auto;right:204px;top:112px;bottom:auto;max-height:34vh}#d122 .d2-bar{left:8px;right:8px;bottom:8px}#d122 .d2-h p{display:none}#d122 .d2-h p.r{display:block}}',
    '@media (max-height:640px){#d122 .d2-h p{display:none}#d122 .d2-h p.r{display:block}}',
  ].join('\n');
  /** The arm's map symbol, as the tactical counters draw it. */
  function sym(arm, foe) {
    var box = foe ? '<path d="M17 1 33 13 17 25 1 13Z" fill="rgba(60,14,8,.72)" stroke="currentColor" stroke-width="1.6"/>' : '<rect x="1" y="1" width="28" height="18" fill="rgba(12,18,24,.8)" stroke="currentColor" stroke-width="1.6"/>';
    var x = foe ? 17 : 15, y = foe ? 13 : 10, s = foe ? 0.62 : 1, in1 = {
      infantry: 'M-13-8 13 8M-13 8 13-8', engineers: 'M-8 5V-3H8V5M0-3V3', weapons: 'M0 8V-7M-5-3 0-8 5-3', mg: 'M0 8V-7M-5-3 0-8 5-3', mortar: 'M0 5V-8M-4-4 0-8 4-4M-3 8H3', at: 'M-13 8 0-7 13 8', gun: 'M-3-7V6M3-7V6M-7 6H7',
      armour: 'M-7-4H7A4 4 0 0 1 7 4H-7A4 4 0 0 1-7-4Z', recon: 'M-13 8 13-8', artillery: 'M0 0', transport: 'M-9 4H9M-6 7A2 2 0 1 0-5 7M6 7A2 2 0 1 0 7 7', hq: 'M-13-8 13 8M-13 8 13-8M-13-3H13' }[arm] || 'M-13-8 13 8M-13 8 13-8';
    var dot = arm === 'artillery' ? '<circle cx="' + x + '" cy="' + y + '" r="3.4" fill="currentColor"/>' : '';
    return '<svg class="sym" viewBox="0 0 ' + (foe ? '34 26' : '30 20') + '">' + box + '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><path d="' + in1 + '" fill="none" stroke="currentColor" stroke-width="1.8"/></g>' + dot + '</svg>';
  }
  function squadsOfSel() { var out = [], S = V.g.selection; for (var i = 0; i < S.length; i++) { var u = S[i]; if (u.alive && u.team === V.T && u.squad && out.indexOf(u.squad) < 0) out.push(u.squad); } return out; }
  function selectSquads(list, add) { var m = []; list.forEach(function (s) { m = m.concat(menOf(s)); }); V.g.select(m, !!add); paint(); }
  function groupsNow() {
    var g = V.g, T = V.T, out = null;
    if (window.Toe122 && Toe122.groups) { try { out = Toe122.groups(g, T); } catch (e) { console.warn('[Deploy122] groups', e); } }
    if (!out || !out.length) {
      var by = {}; out = [];
      g.squads.forEach(function (s) { if (D.sideOf(s) !== T || !menOf(s).length) return; var k = s.platoon == null ? 'x' + (s.group || 'x') : 'p' + s.platoon; if (!by[k]) out.push(by[k] = { id: k, name: s.platoonName || (s.platoon == null ? (s.name || 'Squads') : 'Platoon ' + (s.platoon + 1)), arm: 'infantry', squads: [] }); by[k].squads.push(s); });
    }
    out.forEach(function (G) { G.squads = G.squads.filter(function (s) { return menOf(s).length; }); G.squads.forEach(function (s) { D.uid(g, s); }); });
    return out.filter(function (G) { return G.squads.length; });
  }
  function sum(sqs) { var m = 0, v = 0, n = 0; sqs.forEach(function (s) { menOf(s).forEach(function (u) { if (u.def.vehicle) v++; else if (u.def.towed || u.def.kind === 'atgun' || u.def.kind === 'artillery') n++; else m++; }); }); return (v ? v + (v === 1 ? ' vehicle' : ' vehicles') : '') + (v && (n || m) ? ' · ' : '') + (n ? n + (n === 1 ? ' gun' : ' guns') : '') + (n && m ? ' · ' : '') + (m ? m + (m === 1 ? ' man' : ' men') : ''); }
  var ST_NAME = { defend: 'Defend', ambush: 'Ambush', hide: 'Hold fire' };
  function whereIs(s) {
    var m = menOf(s), house = 0, dug = 0, lv = 0;
    m.forEach(function (u) { if (u._strSpot != null || u.garrison) { house++; lv = Math.max(lv, u.garrison ? (u.garrisonSlot ? u.garrisonSlot.floor : 0) : u.lvl | 0); } else if (u.dugin) dug++; });
    var a = []; if (s._stance122) a.push(ST_NAME[s._stance122]);
    if (house) a.push(house < m.length ? house + ' in house' : 'in house'); if (dug && dug >= m.length - house) a.push('dug in');
    return a.join(' · ');
  }

  // ---- undo: where everybody was, and the plan -------------------------------
  function manRec(u) { return { u: u, x: u.pos.x, z: u.pos.z, L: u.lvl | 0, f: u.face, dug: u.dugin, post: u.posture, hold: u.hold, spot: u._strSpot, al: u._anchorL, amb: u.ccAmbushR, gar: u.garrison, slot: u.garrisonSlot }; }
  function manBack(g, r) {
    var u = r.u; if (!u.alive) return;
    putMan(g, u, r.x, r.z, r.L, r.f);
    if (r.gar && r.slot && (!r.slot.taken || r.slot.taken === u)) { r.slot.taken = u; u.garrisonSlot = r.slot; g._enterBuilding(u, r.gar); u.anchor.copy(u.pos); }
    u._strSpot = r.spot; u._anchorL = r.al; u.posture = r.post; u.hold = r.hold; u.ccAmbushR = r.amb;
    if (r.dug) { u.dugin = r.dug; u.digT = -1; if (r.spot == null && !r.gar && !(r.L > 0)) D.digMan(g, u); u.posture = r.post; u.hold = r.hold; }
  }
  function squadRec(s) { return { s: s, st: s._stance122, at: s._at122, by: s._byHand122, men: menOf(s).map(manRec) }; }
  function squadBack(g, r) { r.men.forEach(function (m) { if (m.u.garrison && g._exitBuilding) g._exitBuilding(m.u); m.u._strSpot = null; }); r.men.forEach(function (m) { manBack(g, m); }); r.s._stance122 = r.st; r.s._at122 = r.at; r.s._byHand122 = r.by; r.s._anchor = r.s._centre = null; }
  function planJSON(g) { var P = g.plan122; return P ? JSON.stringify({ seq: P.seq, arrows: P.arrows.map(function (a) { var o = {}; for (var k in a) if (k[0] !== '_') o[k] = a[k]; return o; }) }) : null; }
  function mark(label, sqs) { V.hist.push({ label: label, sq: (sqs || []).map(squadRec), plan: planJSON(V.g) }); if (V.hist.length > 60) V.hist.shift(); }
  D.undo = function () {
    if (!V || !V.hist.length) return false;
    var h = V.hist.pop(), g = V.g; h.sq.forEach(function (r) { squadBack(g, r); });
    var now = planJSON(g); if (now !== h.plan) { var P = planOf(g), was = {}; P.arrows.forEach(function (a) { was[a.id] = a._run; }); var o = h.plan ? JSON.parse(h.plan) : { seq: P.seq, arrows: [] }; P.arrows = o.arrows; P.arrows.forEach(function (a) { if (was[a.id]) a._run = was[a.id]; }); D.sync(g); D.onPlan(g); }
    say('Undone: ' + h.label); paint(); return true;
  };

  // ---- the last plan of a map: what a restart gives back ------------------------
  // A restart loads the men back as single units and cuts them into squads again, by where they stand: not the squads the
  // player had. So the record names each squad by its men — their types and their places — and `replay` makes the same
  // squads again before it puts them where they were. Kept for the session and in localStorage, the last eight maps.
  var STORE = 'tc_deploy122', KEPT = {};
  function keepRec(g, u) {
    var r = { t: u.type, x: +u.pos.x.toFixed(2), z: +u.pos.z.toFixed(2), L: u.lvl | 0, f: +u.face.toFixed(3), d: u.dugin ? 1 : 0, p: u.posture, h: u.hold ? 1 : 0, a: u.ccAmbushR || 0 };
    if (u._strSpot != null) r.s = u._strSpot;
    if (u.garrison && u.garrisonSlot) r.g = [u.garrison.gx, u.garrison.gz, u.garrison.slots.indexOf(u.garrisonSlot)];
    return r;
  }
  function zoneKey(R) { return (R || []).map(function (r) { return [r.x0, r.z0, r.x1, r.z1].map(Math.round).join(','); }).join(';'); }
  D.keep = function (g, rects) {
    rects = rects || D.zones(g, g.playerTeam);
    var T = g.playerTeam, name = g.mapDef ? g.mapDef.name : '', K = { map: name, T: T, grid: GRID, zone: zoneKey(rects), rects: (rects || []).map(function (r) { return Object.assign({}, r); }), m: battleOf(g), sq: [], arrows: [] };
    g.squads.forEach(function (s) { if (D.sideOf(s) !== T) return; var m = menOf(s); if (!m.length) return; K.sq.push({ uid: D.uid(g, s), name: s.name, group: s.group, tmpl: s.tmpl || null, pl: s.platoon, pn: s.platoonName, fn: s.formationName, ini: s.initial, vet: s.vet, st: s._stance122 || null, by: s._byHand122 ? 1 : 0, at: s._at122 || null, men: m.map(function (u) { return keepRec(g, u); }) }); });
    var pj = planJSON(g); if (pj) K.arrows = JSON.parse(pj).arrows.filter(function (a) { return a.team === T; });
    KEPT[name] = K;
    try { var all = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; delete all[name]; all[name] = K; var ks = Object.keys(all); while (ks.length > 8) delete all[ks.shift()]; localStorage.setItem(STORE, JSON.stringify(all)); } catch (e) { /* private mode, quota: the session's own copy stands */ }
    return K;
  };
  D.keptFor = function (g) {
    var name = g.mapDef ? g.mapDef.name : '', K = KEPT[name];
    if (!K) try { K = (JSON.parse(localStorage.getItem(STORE) || '{}') || {})[name]; } catch (e) { K = null; }
    return K && K.T === g.playerTeam && K.grid === GRID ? K : null;
  };
  function typesOf(list) { return list.slice().sort().join(','); }
  /** The kept squads made again from the men on the field: the same uid with the same men in it, else the nearest men of the
   *  right types out of the squads that match nothing. Returns [[record, squad]...]. */
  function rebuild(g, K) {
    var T = g.playerTeam, own = g.squads.filter(function (s) { return D.sideOf(s) === T && menOf(s).length; }), out = [], left = [], used = new Set();
    K.sq.forEach(function (r) {
      var want = typesOf(r.men.map(function (m) { return m.t; })), s = own.find(function (q) { return !used.has(q) && q.uid === r.uid && typesOf(menOf(q).map(function (u) { return u.type; })) === want; });
      if (s) { used.add(s); out.push([r, s]); } else left.push(r);
    });
    if (!left.length) return out;
    var pool = []; own.forEach(function (s) { if (!used.has(s)) pool = pool.concat(menOf(s)); });
    left.forEach(function (r) {
      var men = [], P = pool.slice();
      for (var i = 0; i < r.men.length; i++) { var m = r.men[i], bi = -1, bd = Infinity; for (var j = 0; j < P.length; j++) if (P[j].type === m.t) { var d = hy(P[j].pos.x - m.x, P[j].pos.z - m.z); if (d < bd) { bd = d; bi = j; } } if (bi < 0) return; men.push(P.splice(bi, 1)[0]); }
      pool = P;
      var sq = new Squad(g, men); sq.ccInit(); g.squads.push(sq);
      sq.name = r.name; sq.group = r.group; if (r.tmpl) sq.tmpl = r.tmpl; sq.platoon = r.pl; sq.platoonName = r.pn; sq.formationName = r.fn; sq.initial = r.ini || men.length; if (r.vet != null) sq.vet = r.vet; sq.uid = r.uid;
      out.push([r, sq]);
    });
    var seen = {}; g.squads.forEach(function (s) { if (D.sideOf(s) !== T) return; if (s.uid && seen[s.uid]) s.uid = null; if (s.uid) seen[s.uid] = 1; else D.uid(g, s); });
    return out;
  }
  D.replay = function (g, K) {
    var B = rebuild(g, K), rects = V ? V.rects : D.zones(g, g.playerTeam); if (K.zone && K.zone === zoneKey(rects)) rects = null;   // the same zone as then: they stand where they stood
    var O = D.openGround(g), n = 0, uid = {}, moved = new Set();
    B.forEach(function (b) { menOf(b[1]).forEach(function (u) { moved.add(u); if (u.garrison && g._exitBuilding) g._exitBuilding(u); u._strSpot = null; }); });
    var used = new Set(); g.units.forEach(function (u) { if (u.alive && !moved.has(u)) used.add(worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x)); });
    B.forEach(function (b) {
      var r = b[0], s = b[1], P = menOf(s), ok = r.men.every(function (m) { var h = rects && m.s != null ? houseAt(g, m.x, m.z) : null; return !rects || inRects(rects, h ? h.cx : m.x, h ? h.cz : m.z); });   // a house is on the side its middle is on, as when he is placed (`plot`)
      uid[r.uid] = s.uid;
      if (!ok) return;                                      // the zone is another one now: this squad stays where the setup put it
      r.men.forEach(function (m) {
        var i = P.findIndex(function (u) { return u.type === m.t; }), u = P.splice(i, 1)[0]; if (!u) return;
        var free = m.s != null || m.g || (openCell(O, worldToCell(m.z) * GRID + worldToCell(m.x)) && !used.has(worldToCell(m.z) * GRID + worldToCell(m.x)));
        if (!free) { var c = nearCell(g, O, u, m.x, m.z, used, rects, 6); if (!c) return; m = Object.assign({}, m, { x: cellCenter(c.x), z: cellCenter(c.z) }); }
        if (m.s == null && !m.g) used.add(worldToCell(m.z) * GRID + worldToCell(m.x));
        var slot = null, gar = null; if (m.g) { gar = g.obstacles.buildingAt(m.g[0], m.g[1]); slot = gar && gar.slots[m.g[2]]; if (slot && slot.taken) slot = null; }
        manBack(g, { u: u, x: m.x, z: m.z, L: m.L, f: m.f, dug: m.d ? 0.85 : 0, post: m.p, hold: !!m.h, spot: m.s != null ? m.s : null, al: m.s != null ? { x: m.x, z: m.z, L: m.L } : null, amb: m.a, gar: slot ? gar : null, slot: slot });
      });
      s._stance122 = r.st; s._byHand122 = !!r.by; s._at122 = r.at; s._anchor = s._centre = null; n++;
    });
    var P2 = planOf(g), na = 0; P2.arrows = P2.arrows.filter(function (a) { return a.team !== g.playerTeam; });
    K.arrows.forEach(function (a) { var c = JSON.parse(JSON.stringify(a)); c.group.squads = c.group.squads.map(function (id) { return uid[id]; }).filter(Boolean); if (!c.group.squads.length || P2.arrows.some(function (o) { return o.id === c.id; })) return; P2.arrows.push(c); P2.seq = Math.max(P2.seq || 0, +String(c.id).replace(/\D/g, '') || 0); na++; });
    D.sync(g); D.onPlan(g);
    return { squads: n, of: K.sq.length, arrows: na };
  };
  function doLast() {
    var K = D.keptFor(V.g); if (!K) return;
    mark('the last plan', V.g.squads.filter(function (s) { return D.sideOf(s) === V.T; }));
    var r = D.replay(V.g, K); if (!r.squads && !r.arrows) { V.hist.pop(); say('Your last plan was for another force.', true); } else say('Your last plan is back: ' + r.squads + (r.squads === 1 ? ' squad' : ' squads') + (r.squads < r.of ? ' of ' + r.of : '') + (r.arrows ? ' and ' + r.arrows + (r.arrows === 1 ? ' order' : ' orders') : '') + '.');
    paint();
  }

  // ---- the panel ---------------------------------------------------------------
  function el(q) { return V && V.el.querySelector(q); }
  function say(t, bad) { if (V) { V.say = t; V.bad = !!bad; var e = el('.d2-say'); if (e) e.innerHTML = t; } }
  var K_TIP = { assault: 'Cross the ground by bounds under a base of fire and take the place at the arrow’s head', advance: 'Move along the arrow, fight what is met, hold the end of it', sbf: 'Take a position at the end and keep the target’s heads down', recon: 'Sneak along it, watch, stop on contact and report',
    flank: 'Work round unseen, then assault from the side', hold: 'Draw the line to hold: occupy it, the houses on it first, and dig in', follow: 'Stay behind the group ahead and take over when it stops', withdraw: 'Go back by bounds, one part covering the other', reserve: 'Wait at the end of it until called' };
  function paint() {
    if (!V) return;
    var g = V.g, sel = squadsOfSel(), G = V.groups = groupsNow(), P = g.plan122, arrows = P ? P.arrows.filter(function (a) { return a.team === V.T; }) : [], phase = V.mode === 'phase', h = '';
    h += '<div class="d2-p d2-left"><div class="d2-h">' + V.head + '</div><div class="d2-list">';
    G.forEach(function (o, i) {
      var on = o.squads.some(function (s) { return sel.indexOf(s) >= 0; }), all = o.squads.every(function (s) { return sel.indexOf(s) >= 0; });
      h += '<div class="d2-g' + (all ? ' on' : '') + '" data-g="' + i + '" title="' + esc(o.name + (o.formation ? ', ' + o.formation : '')) + (phase ? '. Drag it onto the field to form it up there' : '') + '"><div class="t">' + sym(o.arm) + '<b>' + esc(o.name) + '</b><s>' + sum(o.squads) + '</s></div><div class="o">';
      var mine = arrows.filter(function (a) { return !(a._run && a._run.over != null) && a.group.squads.some(function (id) { return o.squads.some(function (s) { return s.uid === id; }); }); });
      mine.forEach(function (a) { var t = D.startText(g, a); h += '<span class="a' + (Art.sel === a.id ? ' on' : '') + '" data-a="' + a.id + '">' + D.KIND_NAME[a.kind] + (t ? ' · ' + esc(t) : '') + '</span>'; });
      if (!mine.length) { var hold = o.squads.filter(function (s) { return s._byHand122 && s._stance122; }).length; h += '<span title="' + (hold ? 'They stay where you put them' : 'Nobody has given them an order: with Auto on, your staff will') + '">' + (hold === o.squads.length ? 'Holds here' : hold ? hold + ' of ' + o.squads.length + ' hold here' : g.autoCommand ? 'On Auto' : 'No orders') + '</span>'; }
      if (o.squads.some(function (s) { return s._arrOff122; })) h += '<span class="w">Your orders</span>';
      h += '</div></div>';
      if (on) o.squads.forEach(function (s, k) { h += '<div class="d2-s' + (sel.indexOf(s) >= 0 ? ' on' : '') + '" data-g="' + i + '" data-s="' + k + '"><span>' + esc(s.name || 'Squad') + '</span><em>' + (esc(whereIs(s)) || sum([s])) + '</em></div>'; });
    });
    h += '</div></div><div class="d2-p d2-bar">';
    if (phase) {
      var st = sel.length ? sel[0]._stance122 : null, same = sel.every(function (s) { return s._stance122 === st; }) ? st : null, dis = sel.length ? '' : ' disabled';
      h += '<div class="d2-r"><button data-do="auto" title="Place the whole force by doctrine for this mission">Auto deploy</button>' + (D.keptFor(g) ? '<button data-do="last" title="Put everybody back where you had them the last time on this map, with their orders">Last plan</button>' : '') + '<button data-do="undo" title="Undo (Ctrl+Z)"' + (V.hist.length ? '' : ' disabled') + '>Undo</button><button data-do="home" title="Put them back where they stood when the phase opened (H)"' + dis + '>Put back</button><span class="sp"></span>'
        + '<button data-st="defend" class="' + (same === 'defend' ? 'on' : '') + '" title="Defend: hold here and fire on anything in the open (G)"' + dis + '>Defend<small>G</small></button><button data-st="ambush" class="' + (same === 'ambush' ? 'on' : '') + '" title="Ambush: hold fire until the enemy is inside 30 m (B)"' + dis + '>Ambush<small>B</small></button><button data-st="hide" class="' + (same === 'hide' ? 'on' : '') + '" title="Hold fire: stay hidden, shoot at nobody (C)"' + dis + '>Hold fire<small>C</small></button>'
        + '<button data-do="dig" title="Dig in, where the ground could be prepared before the battle (Y)"' + dis + '>Dig in<small>Y</small></button><button data-do="face" class="' + (V.face ? 'on' : '') + '" title="Then click where they should look (Z). Or drag with the right button: they go there and face the way you drag"' + dis + '>Face<small>Z</small></button><button data-do="los" class="' + (g.losEnabled ? 'on' : '') + '" title="What the chosen squad can see from where it is: green inside its range, blue beyond (I)"' + dis + '>Sight<small>I</small></button><span class="sp"></span><button class="go" data-do="go" title="Start the battle (Enter)">Begin battle</button></div>';
    }
    var A = Art.sel && P ? D.arrow(g, Art.sel) : null;
    h += '<div class="d2-r"><u>' + (A ? 'Change order' : 'Big arrows') + '</u>';
    KINDS.forEach(function (k, i) { h += '<button data-k="' + k + '" class="' + ((V.tool && V.tool.kind === k) || (!V.tool && A && A.kind === k) ? 'on' : '') + '" title="' + esc(K_TIP[k]) + ' (' + (i + 1) + ')"' + (sel.length || A ? '' : ' disabled') + '>' + D.KIND_NAME[k] + '<small>' + (i + 1) + '</small></button>'; });
    h += '<span class="sp"></span>';
    if (A) {
      var s0 = A.start, v = s0.at === 'T' ? 'T' + s0.sec : s0.at === 'phase' ? s0.event + ':' + s0.arrow : 'H', opt = [['H', 'at H-hour'], ['T120', 'after 2 min'], ['T300', 'after 5 min'], ['T600', 'after 10 min'], ['T900', 'after 15 min'], ['T1200', 'after 20 min']];
      arrows.forEach(function (o) { if (o.id === A.id) return; [['arrived', ' is in position'], ['contact', ' makes contact'], ['taken', ' takes its target']].forEach(function (e) { opt.push([e[0] + ':' + o.id, 'when ' + o.group.name + e[1]]); }); });
      if (!opt.some(function (o) { return o[0] === v; })) opt.push([v, 'after ' + Math.round(s0.sec / 60) + ' min']);
      h += '<select data-start="1" title="When it starts">' + opt.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>Starts ' + esc(o[1]) + '</option>'; }).join('') + '</select><button data-do="del" title="Delete this order (Delete)">Delete</button>';
    }
    h += '<button data-do="clear" title="Take every arrow off the map"' + (arrows.length ? '' : ' disabled') + '>Clear orders</button>' + (phase ? '' : '<button class="go" data-do="close" title="Back to the battle (Esc)">Back to the battle</button>') + '</div>';
    h += '<div class="d2-say">' + (V.say || '') + '</div></div>';
    var list = el('.d2-list'), top = list ? list.scrollTop : 0;
    V.box.innerHTML = h; list = el('.d2-list'); if (list) list.scrollTop = top;
  }
  D.paint = paint;

  // ---- what the player does ------------------------------------------------------
  /** Defenders are dug in where the ground is prepared; the rest keep the stance they had. */
  function optsOf(s, x, z, face, lvl) {
    var g = V.g, st = s._stance122 === undefined ? (g._defendingSide && g._defendingSide(V.T) ? 'defend' : null) : s._stance122, at = s._at122;
    return { face: face != null ? face : at && at.face != null ? at.face : undefined, lvl: lvl != null ? lvl : -1, posture: st, dig: st !== null && D.prepAt(g, V.T, x, z) };
  }
  /** A group in formation round a point: the rifle squads abreast, its headquarters and weapons a rank behind. */
  function formUp(sqs, x, z, face) {
    var rear = function (s) { return s.group === 'command' || s.group === 'mortar' || s.group === 'arty' || s.group === 'transport' || menOf(s).some(function (u) { return u.def.towed || u.def.kind === 'artillery'; }); };
    var a = sqs.filter(function (s) { return !rear(s); }), b = sqs.filter(rear), fx = Math.sin(face), fz = Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face), out = [];
    if (!a.length) { a = b; b = []; }
    [a, b].forEach(function (L, k) { var per = Math.min(4, Math.max(1, L.length)); L.forEach(function (s, i) { var row = (i / per) | 0, n = Math.min(per, L.length - row * per), lat = ((i % per) - (n - 1) / 2) * 11, bk = (k ? Math.ceil(a.length / Math.min(4, a.length)) * 9 : 0) + row * 9; out.push({ sq: s, dx: rx * lat - fx * bk, dz: rz * lat - fz * bk }); }); });
    return out;
  }
  function offsets(sqs, grab) { var c = D.centre([grab]); return sqs.map(function (s) { var q = D.centre([s]); return { sq: s, dx: q.x - c.x, dz: q.z - c.z }; }); }
  function itemsAt(dr, p) {
    return dr.off.map(function (o) { var x = p.x + o.dx, z = p.z + o.dz, op = optsOf(o.sq, x, z, dr.face, dr.lvl); return { sq: o.sq, x: x, z: z, o: op }; });
  }
  function putDown(items, label) {
    mark(label, items.map(function (i) { return i.sq; }));
    var n = D.placeMany(V.g, items), no = items.filter(function (i) { return i.why; });
    items.forEach(function (i) { if (!i.why) i.sq._byHand122 = true; });
    if (!n) V.hist.pop();
    if (no.length) say((no[0].why === 'outside' ? 'Outside your zone' : 'No room there') + (n ? ': ' + no.length + ' stayed where they were' : ''), true); else say(n === 1 ? esc(items[0].sq.name || 'Squad') + ' placed.' : n + ' squads placed.');
    if (n) V.g.sfx.order();
    paint(); return n;
  }
  function ptr(e) { var p = V.g.input.groundPoint(e); return p ? { x: p.x, z: p.z } : null; }
  function own(e) { var g = V.g; return g.input.pickUnit(e, true, { filter: function (u) { return u.team === V.T && !!u.squad; } }); }
  function tip(e, t, bad) { var n = el('.d2-tip') || V.tip; if (!t) { V.tip.style.display = 'none'; return; } V.tip.innerHTML = t; V.tip.className = 'd2-tip' + (bad ? ' bad' : ''); V.tip.style.display = 'block'; var x = e.clientX + 16, y = e.clientY + 18; if (x > window.innerWidth - 250) x = e.clientX - 250; if (y > window.innerHeight - 60) y = e.clientY - 46; V.tip.style.left = x + 'px'; V.tip.style.top = y + 'px'; }
  function ghost(e) {
    var d = V.drag, p = d.at || ptr(e); if (!p) return;
    if (d.turn) { var q = ptr(e); if (q && hy(q.x - p.x, q.z - p.z) > 1.2) d.face = Math.atan2(q.x - p.x, q.z - p.z); }
    d.p = p; d.items = D.plot(V.g, itemsAt(d, p)); d.e = { clientX: e.clientX, clientY: e.clientY };
    var bad = d.items.filter(function (i) { return i.why; }), H = d.items.length === 1 ? d.items[0].house : houseAt(V.g, p.x, p.z), t = '';
    if (bad.length === d.items.length) t = bad[0].why === 'outside' ? 'Outside your zone' : 'No room here';
    else if (H) { var seated = 0; d.items.forEach(function (i) { (i.spots || []).forEach(function (s) { if (s.seat) seated++; }); }); t = '<b>' + esc(H.name) + '</b>, ' + H.floors + (H.floors === 1 ? ' floor' : ' floors') + ', ' + H.spots + ' places · ' + (d.lvl == null || d.lvl < 0 ? 'best floors' : d.lvl === 0 ? 'ground floor' : 'floor ' + d.lvl) + ' · ' + seated + ' inside' + (H.floors > 1 ? '<br>Wheel: choose the floor' : ''); }
    else t = (d.items[0].o.dig ? 'Dug in here' : d.off.length === 1 ? esc(d.off[0].sq.name || 'Squad') : d.off.length + ' squads') + '<br>Wheel: turn them';
    tip(e, t, bad.length === d.items.length);
  }
  function startDrag(sqs, grab, e, form) {
    V.drag = { off: form ? formUp(sqs, 0, 0, D.faceFoe(V.g, V.T, D.centre(sqs).x, D.centre(sqs).z)) : offsets(sqs, grab), lvl: null, face: null };
    ghost(e);
  }
  function endDrag(e, ok) {
    var d = V.drag; V.drag = null; V.press = null; tip(null, '');
    if (!d || !ok) return;
    if (e) { V.drag = d; ghost(e); V.drag = null; tip(null, ''); }
    if (d.items) putDown(d.items, d.items.length === 1 ? 'the move of ' + (d.items[0].sq.name || 'a squad') : 'the move of ' + d.items.length + ' squads');
  }
  /** `key`: G, B and C GIVE the order, whatever stood before. On ground he defends a squad has Defend when it is put down, and
   *  a G to make sure took it away again: Auto had the squad. Only a click on the lit button lifts it. */
  function doStance(p, key) {
    var S = squadsOfSel(); if (!S.length) return;
    mark(ST_NAME[p] || 'Stand to', S);
    var on = !key && S.every(function (s) { return s._stance122 === p; });
    S.forEach(function (s) { D.stance(V.g, s, on ? null : p); s._byHand122 = true; });
    say(on ? 'Order lifted: with Auto on, your staff has them.' : p === 'defend' ? '<b>Defend</b>: they hold here and fire on what comes into the open.' : p === 'ambush' ? '<b>Ambush</b>: fire held until the enemy is inside 30 m.' : '<b>Hold fire</b>: hidden, shooting at nobody.'); V.g.sfx.order(); paint();
  }
  function doDig() {
    var S = squadsOfSel(), n = 0, no = 0; if (!S.length) return;
    mark('digging in', S);
    S.forEach(function (s) { menOf(s).forEach(function (u) { if (u._strSpot != null || u.garrison || u.def.vehicle) return; if (!D.prepAt(V.g, V.T, u.pos.x, u.pos.z)) { no++; return; } if (D.digMan(V.g, u)) n++; }); if (n) { s._byHand122 = true; if (!s._stance122) s._stance122 = 'defend'; } });
    if (!n) V.hist.pop();
    say(n ? n + ' dug in.' : no ? 'There was no time to dig here: only prepared ground can be dug before the battle.' : 'Nobody here can dig.', !n); paint();
  }
  function doHome() { var S = squadsOfSel(); if (!S.length) return; mark('putting them back', S); S.forEach(function (s) { var r = V.home.get(s); if (r) squadBack(V.g, r); }); say('Back where they stood.'); paint(); }
  function doFace(p) {
    var S = squadsOfSel(); V.face = false; if (!S.length || !p) { paint(); return; }
    var items = S.map(function (s) { var c = s._at122 && houseAt(V.g, s._at122.x, s._at122.z) ? s._at122 : D.centre([s]), o = optsOf(s, c.x, c.z, Math.atan2(p.x - c.x, p.z - c.z), s._at122 ? s._at122.lvl : -1); return { sq: s, x: c.x, z: c.z, o: o }; });
    putDown(items, 'the turn');
  }
  /** (round 122, `autoOpen122`) NOBODY ON ANYBODY, NOBODY SHUT IN. The engagements lay a side section by section and disperse its men without looking where the next section's stand: nine pairs of men on one cell at Son,
   *  twelve at Berlin, two riflemen in a yard without a gate at Cologne. Each such man goes to the nearest free place, a room of his own house first; who sits at a window stays. */
  function tidy(g, T) {
    var O = D.openGround(g), S = g.structures, R = D.zones(g, T), n = 0, bad = [], foot = g.units.filter(function (u) { return u.alive && u.team === T && !u.embarkedIn && !isHull(u) && u._strSpot == null && !u.garrison && !(u.lvl > 0); }), used = occupiedCells(g, foot);
    foot.forEach(function (u) {
      var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z), i = z * GRID + x, room = !!(S && S.any && S.has(x, z) && S.insideAt(x, z, 0) > 0.2);
      if (used.has(i) || (R && !inRects(R, u.pos.x, u.pos.z)) || (!room && !standable(O, i, R))) bad.push([u, room]); else used.add(i);
    });
    bad.forEach(function (q) {
      var u = q[0], c = null, dug = u.dugin, p = u.posture, h = u.hold, B = q[1] && window.Buildings122 ? window.Buildings122.buildingAt(u.pos.x, u.pos.z, 0) : null, bd = Infinity;
      if (B && !B.prop && (!R || inRects(R, B.cx, B.cz))) B.cells.forEach(function (e) { var d = hy(cellCenter(e.x) - u.pos.x, cellCenter(e.z) - u.pos.z); if (d < bd && !used.has(e.z * GRID + e.x) && S.insideAt(e.x, e.z, 0) > 0.35 && g.pathfinder.passable(e.x, e.z)) { bd = d; c = e; } });      // a room of the same house first
      if (!c) c = nearCell(g, O, u, u.pos.x, u.pos.z, used, R, 14); if (!c) return;
      used.add(c.z * GRID + c.x); putMan(g, u, cellCenter(c.x), cellCenter(c.z), 0, u.face); if (dug) D.digMan(g, u); u.posture = p; u.hold = h; n++;
    });
    return n;
  }
  D.tidy = tidy;
  /** An engagement's own placing (`Missions122.autoDeploy`), and tidied; where the setup had more men at windows and in cover than it (Son's dike: 110 against 107) the setup's stays. */
  function layEngaged(g, T, M) {
    if (D.opensLaid && D.opensLaid(g)) { M.autoDeploy(g, T); tidy(g, T); return true; }      // the four cities open as Auto deploy lays them, whatever the count says (CITY-A)
    var was = g.squads.filter(function (s) { return D.sideOf(s) === T && menOf(s).length; }).map(function (s) { return squadRec(s); }), n = inCover(g, T);
    M.autoDeploy(g, T); tidy(g, T);
    if (inCover(g, T) < n) { was.forEach(function (q) { squadBack(g, q); }); tidy(g, T); }
    return true;
  }
  /** (round 122, `autoOpen122`) A STANDARD BATTLE'S FORCE, LAID IN ONE ASKING, so that it does not matter where they stood: the opening and the button give the same field. WHO STANDS WELL STAYS: a
   *  group whose men are at windows, in their holes or behind something already is where the map's author wanted it (a defence mostly is). The others: the rifle groups abreast at the front of the zone and the rest behind,
   *  as before; who defends holds and has dug in, as the setup gives it to a defence; and then each man into the best cover within a few steps of his place. */
  function layOut(g, T, G, R) {
    var A = function (r) { return (r.x1 - r.x0) * (r.z1 - r.z0); }, z = R.reduce(function (a, b) { return A(b) > A(a) ? b : a; }), cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2, f = D.faceFoe(g, T, cx, cz), fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f);
    var hd = Math.abs(fx) * (z.x1 - z.x0) / 2 + Math.abs(fz) * (z.z1 - z.z0) / 2, hw = Math.abs(rx) * (z.x1 - z.x0) / 2 + Math.abs(rz) * (z.z1 - z.z0) / 2, def = !!z.prep || !!(g._defendingSide && g._defendingSide(T)), items = [];
    var well = function (u) { return u._strSpot != null || !!u.garrison || !!u.dugin || coverOf(u, u.pos.x, u.pos.z, fx, fz) >= 0.3; };
    // who attacks starts from the front edge of his zone, but not nearer to an enemy than `CLEAR`; his weapons and tanks a hundred metres behind. Each lane has its own edge: on a zone that looks at the enemy over its corner every platoon had been laid in that corner. And nobody goes back who stood nearer already
    var df = Infinity; g.units.forEach(function (u) { if (u.alive && u.team > 0 && areHostile(T, u.team) && Math.abs((u.pos.x - cx) * rx + (u.pos.z - cz) * rz) < hw + GAP.CLEAR) df = Math.min(df, (u.pos.x - cx) * fx + (u.pos.z - cz) * fz); });
    var lane = function (l) { var lo = -Infinity, hi = Infinity; [[cx + rx * l, fx, z.x0, z.x1], [cz + rz * l, fz, z.z0, z.z1]].forEach(function (q) { if (Math.abs(q[1]) < 1e-6) { if (q[0] < q[2] || q[0] > q[3]) hi = -Infinity; return; } var a = (q[2] - q[0]) / q[1], b = (q[3] - q[0]) / q[1]; lo = Math.max(lo, Math.min(a, b)); hi = Math.min(hi, Math.max(a, b)); }); return [lo, hi]; };
    var place = function (l, k, own) { var e = lane(l), n = 0; while (e[1] - e[0] < 2 * GAP.AHEAD + 8 && n++ < 12) { l *= 0.85; e = lane(l); } var len = e[1] - e[0], F = def ? e[0] + len * 0.8 : Math.max(e[0] + len * 0.55, Math.min(e[1] - GAP.AHEAD, df - GAP.CLEAR), Math.min(e[1] - GAP.AHEAD / 2, own)); return [l, !k ? F : def ? e[0] + len * 0.525 : Math.max(e[0] + Math.min(len * 0.3, 8), F - GAP.REAR)]; };
    var go = G.filter(function (o) { var foot = [].concat.apply([], o.squads.map(menOf)).filter(function (u) { return !isHull(u) && !u.embarkedIn; }); return !(foot.length ? foot.filter(well).length * 2 >= foot.length : def); });
    var front = go.filter(function (o) { return o.arm === 'infantry' || o.arm === 'recon' || o.arm === 'engineers'; }), back = go.filter(function (o) { return front.indexOf(o) < 0; });
    [front, back].forEach(function (L, k) { L.forEach(function (o, i) { var c = D.centre(o.squads), w = place(((i + 0.5) / L.length * 2 - 1) * hw * 0.8, k, c && !k ? (c.x - cx) * fx + (c.z - cz) * fz : -Infinity), lat = w[0], dp = w[1]; formUp(o.squads, 0, 0, f).forEach(function (q) { items.push({ sq: q.sq, x: cl(cx + rx * lat + fx * dp + q.dx, z.x0 + 2, z.x1 - 2), z: cl(cz + rz * lat + fz * dp + q.dz, z.z0 + 2, z.z1 - 2), r: z, o: { posture: def ? 'defend' : null, dig: def } }); }); }); });
    var was = g.squads.filter(function (s) { return D.sideOf(s) === T && menOf(s).length; }).map(function (s) { var q = squadRec(s); q.n = menOf(s).filter(covered).length; return q; }), n0 = was.reduce(function (n, q) { return n + q.n; }, 0);
    D.placeMany(g, items);
    items.forEach(function (it) { if (it.why) laid(g, it); });
    seekGround(g, T, items, fx, fz, z);
    outOfSight(g, T, items, fx, fz);
    if (items.some(function (it) { return it.hid; })) seekGround(g, T, items, fx, fz, z, true);
    intoCover(g, T, fx, fz);
    // the map's author knew the ground better: squad by squad, who lost most by it goes back to where he had it, until no more than two men are the worse; the others stay at the front
    for (var k = was.length; k-- && inCover(g, T) < n0 - 2;) {
      var q = null, most = 0; was.forEach(function (w) { if (w.back) return; var d = w.n - menOf(w.s).filter(covered).length; if (d > most) { most = d; q = w; } });
      if (!q) break; q.back = true; squadBack(g, q); tidy(g, T);
    }
    tidy(g, T); if (!def && D.gapSaid && D.gapSaid.cover && D.gapSaid.cover[T] >= 0) digLine(g, T, D.gapSaid.cover[T], fx, fz);
    if (def) G.forEach(function (o) { o.squads.forEach(function (q) { menOf(q).forEach(function (u) { if (u._strSpot == null && !u.garrison && !u.dugin && !u.embarkedIn && !isHull(u)) D.digMan(g, u); }); }); });
    return true;
  }
  /** How many of a side's men on foot are at a window, dug in or behind something. */
  function inCover(g, T) { var n = 0; g.units.forEach(function (u) { if (u.alive && u.team === T && !u.embarkedIn && !isHull(u) && covered(u)) n++; }); return n; }
  function covered(u) { if (u._strSpot != null || u.garrison || u.dugin) return true; if (!u._coverValue || isHull(u)) return false; u._covT = undefined; var v = u._coverValue() >= 0.3; u._covT = undefined; return v; }
  /** What a man would have before him there against fire from that way. */
  function coverOf(u, x, z, fx, fz) {
    var x0 = u.pos.x, z0 = u.pos.z, was = u._coverFrom;
    if (!u._coverValueCalc) return 0;
    try { u.pos.x = x; u.pos.z = z; u._coverFrom = { x: x + fx * 60, z: z + fz * 60 }; return u._coverValueCalc(); } finally { u.pos.x = x0; u.pos.z = z0; u._coverFrom = was; u._covT = undefined; }
  }
  /** EACH MAN WHERE HE HAS SOMETHING BEFORE HIM: a wall, a hedge, a bank, a wood within a few steps of his place, judged from the enemy's side. Nobody leaves his squad for it, and nobody a place that is as good. */
  function intoCover(g, T, fx, fz) {
    var O = D.openGround(g), R = D.zones(g, T), used = occupiedCells(g, new Set());
    g.units.forEach(function (u) {
      if (!u.alive || u.team !== T || u.embarkedIn || isHull(u) || u._strSpot != null || u.garrison || u.dugin || !u._coverValueCalc) return;
      var gx = worldToCell(u.pos.x), gz = worldToCell(u.pos.z), best = null, bs = coverOf(u, u.pos.x, u.pos.z, fx, fz) + 0.1 - (bogged(g, u.pos.x, u.pos.z) ? 0.25 : 0);
      for (var dz = -3; dz <= 3; dz++) for (var dx = -3; dx <= 3; dx++) {
        var d = hy(dx, dz); if (!d || d > 3.2 || !cellFor(g, O, u, gx + dx, gz + dz, used, R)) continue;
        var s = coverOf(u, cellCenter(gx + dx), cellCenter(gz + dz), fx, fz) - 0.03 * d - (bogged(g, cellCenter(gx + dx), cellCenter(gz + dz)) ? 0.25 : 0); if (s > bs) { bs = s; best = { x: gx + dx, z: gz + dz }; }
      }
      if (!best) return;
      used.delete(gz * GRID + gx); used.add(best.z * GRID + best.x); putMan(g, u, cellCenter(best.x), cellCenter(best.z), 0, u.face);
    });
  }
  /** (`autoOpen122`) EVERYBODY IN HIS PLACE WHEN THE PHASE OPENS (main, 25 Dec): who pressed Begin at once had his men as the setup had fallen in, 22 of 87 at windows at Stalingrad against 63 after "Auto deploy". So the
   *  side is placed once, as by the button; what he moves stays where he puts it, "Put back" means these places, and Begin places nobody. The button starts from where they stood before, so it gives this field again. */
  function openPlaced() {
    var g = V.g, S = g.squads.filter(function (s) { return D.sideOf(s) === V.T && menOf(s).length; });
    V.raw = new Map(); S.forEach(function (s) { V.raw.set(s, squadRec(s)); });
    var ok = D.auto(g, V.T); S.forEach(function (s) { s._byHand122 = false; });
    V.home.clear(); g.squads.forEach(function (s) { if (D.sideOf(s) === V.T) V.home.set(s, squadRec(s)); });
    return ok;
  }
  D.auto = function (g, T) {
    var M = M122();
    if (g.mission122 && M && M.autoDeploy) { if (g.autoOpen122 === true) return layEngaged(g, T, M); M.autoDeploy(g, T); return true; }
    var G = V && V.T === T ? groupsNow() : [], R = D.zones(g, T); if (!R || !G.length) return false;
    if (g.autoOpen122 === true) return layOut(g, T, G, R);
    var z = R[0], cx = (z.x0 + z.x1) / 2, cz = (z.z0 + z.z1) / 2, f = D.faceFoe(g, T, cx, cz), fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f);
    var hd = Math.abs(fx) * (z.x1 - z.x0) / 2 + Math.abs(fz) * (z.z1 - z.z0) / 2, hw = Math.abs(rx) * (z.x1 - z.x0) / 2 + Math.abs(rz) * (z.z1 - z.z0) / 2, front = G.filter(function (o) { return o.arm === 'infantry' || o.arm === 'recon' || o.arm === 'engineers'; }), back = G.filter(function (o) { return front.indexOf(o) < 0; });
    [front, back].forEach(function (L, k) { L.forEach(function (o, i) { var lat = ((i + 0.5) / L.length * 2 - 1) * hw * 0.8, dp = hd * (k ? 0.05 : 0.6); var items = formUp(o.squads, 0, 0, f).map(function (q) { var x = cx + rx * lat + fx * dp + q.dx, zz = cz + rz * lat + fz * dp + q.dz; return { sq: q.sq, x: cl(x, z.x0 + 2, z.x1 - 2), z: cl(zz, z.z0 + 2, z.z1 - 2), o: { posture: z.prep ? 'defend' : null, dig: !!z.prep } }; }); D.placeMany(g, items); }); });
    return true;
  };
  function doAuto() {
    var S = V.g.squads.filter(function (s) { return D.sideOf(s) === V.T && menOf(s).length; });
    mark('Auto deploy', S);
    if (V.raw && V.g.autoOpen122 === true) S.forEach(function (s) { var r = V.raw.get(s); if (r) squadBack(V.g, r); });      // from where they stood before the opening: the same field again
    if (D.auto(V.g, V.T)) { S.forEach(function (s) { s._byHand122 = false; }); say('Placed by the manual for this mission. Move what you would do differently.'); V.g.sfx.order(); } else { V.hist.pop(); say('Nobody to place.', true); }
    paint();
  }

  // ---- the arrows, drawn -----------------------------------------------------------
  function arm(kind) {
    var S = squadsOfSel(), A = Art.sel ? D.arrow(V.g, Art.sel) : null;
    if (A && !V.tool) { mark('the change of order', []); A.kind = kind; D.again(V.g, A); if (kind !== 'hold' && kind !== 'reserve' && A.pts.length < 2) { var c0 = D.centre(A.group.squads.map(function (id) { return D.squadOf(V.g, id); }).filter(Boolean)); if (c0) A.pts.unshift(c0); } D.onPlan(V.g); say('<b>' + D.KIND_NAME[kind] + '</b>: ' + K_TIP[kind] + '.'); paint(); return; }
    if (V.tool && V.tool.kind === kind) { V.tool = null; Art.ghost = null; say(''); paint(); return; }
    if (!S.length) { say('Choose who first: click a group, or box several squads.', true); return; }
    if (S.every(function (s) { return menOf(s).every(function (u) { return u.def.towed; }); })) { say('Towed guns are not marched forward: ' + (V.mode === 'phase' ? 'drag them to where they should fire from.' : 'they fight from where they stand.'), true); return; }
    var G = V.groups.filter(function (o) { return o.squads.some(function (s) { return S.indexOf(s) >= 0; }); }), nm = G.length === 1 && G[0].squads.length === S.length ? G[0].name : S.length === 1 ? S[0].name || 'Squad' : G.map(function (o) { return o.name; }).slice(0, 2).join(' + ') + (G.length > 2 ? ' +' : '');
    V.tool = { kind: kind, sq: S, name: nm, pts: [], cur: null }; V.face = false;
    say('<b>' + D.KIND_NAME[kind] + '</b> for ' + esc(nm) + ': ' + (kind === 'hold' ? 'draw the line to hold' : 'draw it with one stroke, or click its corners and double-click the end') + '. Esc drops it.' + (D.arrowsOf(V.g, V.T).some(function (a) { return S.some(function (s) { return a.group.squads.indexOf(s.uid) >= 0; }); }) ? ' It replaces the order they have; hold <b>Shift</b> to make it their next one.' : '')); paint();
  }
  D.armArrow = arm;
  function toolDone() {
    var t = V.tool, g = V.g; if (!t) return;
    V.tool = null;
    var p = t.stroke ? simplify(t.pts, 2.4) : t.pts.filter(function (q, i, L) { return !i || hy(q.x - L[i - 1].x, q.z - L[i - 1].z) > 1.5; });
    if (!p.length || (pathLen(p) < 4 && t.kind !== 'hold' && t.kind !== 'reserve' && p.length > 1)) { say('Too short: nothing drawn.', true); paint(); return; }
    var c = D.centre(t.sq), last0 = p[p.length - 1], on = openNear(g, last0.x, last0.z, 8, true, c && { cx: c.x, cz: c.z });
    if (!on && t.kind !== 'hold') { say('Nobody can get there on foot: nothing drawn.', true); paint(); return; }
    if (t.kind !== 'hold' && (t.kind !== 'reserve' || p.length > 1) && c && hy(p[0].x - c.x, p[0].z - c.z) > 3) p.unshift({ x: c.x, z: c.z });   // it starts where they are
    mark('the arrow', []);
    var P = planOf(g), ids = t.sq.map(function (s) { return D.uid(g, s); }), then = t.then, last = null;
    P.arrows.slice().forEach(function (a) {               // a squad has one order; Shift makes it the next one instead
      if (a.team !== V.T || !a.group.squads.some(function (id) { return ids.indexOf(id) >= 0; })) return;
      if (then) { last = a; return; }
      a.group.squads = a.group.squads.filter(function (id) { return ids.indexOf(id) < 0; });
    });
    if (!then) D.dropEmpty(g);
    var tgt = null, o = null;
    if (t.kind === 'follow') { var mine = P.arrows.filter(function (a) { return a.team === V.T && ['advance', 'assault', 'flank', 'recon'].indexOf(a.kind) >= 0; }); mine.sort(function (a, b) { return hy(a.pts[0].x - c.x, a.pts[0].z - c.z) - hy(b.pts[0].x - c.x, b.pts[0].z - c.z); }); o = mine[0] || null; }
    var id = D.addArrow(g, { team: V.T, group: { name: t.name, squads: t.sq }, kind: t.kind, pts: p, target: tgt, follow: o ? o.id : null, start: last ? { at: 'phase', arrow: last.id, event: last.kind === 'assault' || last.kind === 'flank' ? 'taken' : 'arrived' } : { at: 'H' } });
    Art.sel = id; g.sfx.order(); say(id ? '<b>' + D.KIND_NAME[t.kind] + '</b> for ' + esc(t.name) + '. Drag a corner to change it; choose when it starts below.' : 'That order could not be given.', !id); paint();
  }
  /** An arrow changed after its group has set out: the corners behind them are gone, and it goes on from where they are. */
  D.again = function (g, a) {
    var run = a._run; a._run = null;
    if (!run || run.state === 'wait' || g.deployment) return;
    var c = D.centre(a.group.squads.map(function (id) { return D.squadOf(g, id); }).filter(Boolean)); if (!c) return;
    var at = 0, keep = [];
    for (var i = 1; i < a.pts.length; i++) { at += hy(a.pts[i].x - a.pts[i - 1].x, a.pts[i].z - a.pts[i - 1].z); if (at > run.s - 4 || i === a.pts.length - 1) keep.push(a.pts[i]); }
    if (a.kind !== 'hold') a.pts = [{ x: c.x, z: c.z }].concat(keep);
    a.start = { at: 'H' };
  };
  D.dropEmpty = function (g) { var P = g.plan122; if (P) drop(g, P, function (a) { return a.group.squads.length > 0; }); };
  function screenOf(x, z) { var g = V.g, v = V.v3 || (V.v3 = new THREE.Vector3()); v.set(x, g.terrain.heightAt(x, z) + 0.3, z).project(g.camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight }; }
  function handleAt(e) { var a = Art.sel ? D.arrow(V.g, Art.sel) : null; if (!a) return null; for (var i = a.pts.length - 1; i >= 0; i--) { var q = screenOf(a.pts[i].x, a.pts[i].z); if (q && hy(q.x - e.clientX, q.y - e.clientY) < 13) return { a: a, i: i }; } return null; }
  function arrowAt(e) { var p = ptr(e), P = V.g.plan122, best = null, bd = Infinity; if (!p || !P) return null; P.arrows.forEach(function (a) { if (a.team !== V.T) return; var d = pathProj(a.pts, p.x, p.z).d - (a.kind === 'hold' ? 1.2 : wideOf(a) * LOOK[a.kind].neck); if (d < 0.6 && d < bd) { bd = d; best = a; } }); return best; }
  function choose(id) { if (Art.sel === id) return; Art.sel = id; Art.dirty = true; if (id) { var a = D.arrow(V.g, id), S = a.group.squads.map(function (u) { return D.squadOf(V.g, u); }).filter(Boolean); if (S.length) { V.g.select([], false); selectSquads(S); } } paint(); }

  // ---- the pointer and the keys: taken before the game's own handlers, given back when they are not ours ------------
  function stop(e) { e.stopImmediatePropagation(); e.preventDefault(); }
  function live() { return V && !V.g.fpv && V.g.mode === 'play' && !(window.Pause119 && Pause119.isOpen && Pause119.isOpen()); }
  function onDown(e) {
    if (!live() || e.target !== V.g.renderer.domElement) return;
    if (e.button === 0) {
      if (V.tool) { stop(e); var p = ptr(e); if (!p) return; V.tool.then = e.shiftKey || V.tool.then; if (!V.tool.pts.length) { V.tool.x0 = e.clientX; V.tool.y0 = e.clientY; V.tool.down = true; } V.tool.pts.push(p); Art.live = true; return; }
      if (V.face) { stop(e); doFace(ptr(e)); return; }
      var h = handleAt(e); if (h) { stop(e); mark('the arrow’s change', []); V.hand = h; return; }
      if (V.mode === 'phase') { var u = own(e); if (u) { stop(e); V.press = { sq: u.squad, x: e.clientX, y: e.clientY, shift: e.shiftKey }; return; } }
      var a = arrowAt(e); if (a) { stop(e); choose(a.id); return; }
      if (Art.sel) { Art.sel = null; Art.dirty = true; setTimeout(paint, 0); }
      return;                                             // the game's own box: it takes whole squads
    }
    if (e.button === 2) {
      if (V.tool) { stop(e); if (V.tool.pts.length > 1 || (V.tool.pts.length && (V.tool.kind === 'hold' || V.tool.kind === 'reserve'))) toolDone(); else { V.tool = null; say(''); paint(); } return; }
      if (V.mode !== 'phase') return;
      stop(e);
      if (V.drag) { endDrag(null, false); return; }
      var S = squadsOfSel(), q = ptr(e); if (!S.length || !q) return;
      V.drag = { off: S.length === 1 ? [{ sq: S[0], dx: 0, dz: 0 }] : centred(S), lvl: null, face: null, at: q, turn: true, right: true }; ghost(e);
    }
  }
  function centred(S) { var c = D.centre(S); return S.map(function (s) { var q = D.centre([s]); return { sq: s, dx: q.x - c.x, dz: q.z - c.z }; }); }
  function onMove(e) {
    if (!live()) return;
    V.last = { clientX: e.clientX, clientY: e.clientY };
    if (V.tool) {
      var t = V.tool, p = e.target === V.g.renderer.domElement ? ptr(e) : null; if (p) t.cur = p;
      if (t.down && p) { if (!t.stroke && hy(e.clientX - t.x0, e.clientY - t.y0) > 14) t.stroke = true; if (t.stroke) { var q = t.pts[t.pts.length - 1]; if (hy(q.x - p.x, q.z - p.z) > 1) t.pts.push(p); } }
      if (e.buttons) e.stopImmediatePropagation(); return;
    }
    if (V.hand) { stop(e); var hp = ptr(e); if (hp) { V.hand.a.pts[V.hand.i] = hp; Art.dirty = true; } return; }
    if (V.press && !V.drag && hy(e.clientX - V.press.x, e.clientY - V.press.y) > 5) {
      var S = squadsOfSel(), over = e.target === V.g.renderer.domElement;
      if (V.press.group) { if (over) { selectSquads(V.press.squads, false); startDrag(V.press.squads, V.press.squads[0], e, true); } }
      else { if (S.indexOf(V.press.sq) < 0) { selectSquads([V.press.sq], V.press.shift); S = squadsOfSel(); } startDrag(S, V.press.sq, e); }
    }
    if (V.drag) { stop(e); V.g.ui.el.tooltip.style.display = 'none'; var now = performance.now(); if (now - (V.gT || 0) > 28) { V.gT = now; ghost(e); } }
    else if (V.press) stop(e);
  }
  function onUp(e) {
    if (!V) return;
    if (V.tool && V.tool.down) { V.tool.down = false; stop(e); if (V.tool.stroke) toolDone(); return; }
    if (V.hand) { stop(e); var a = V.hand.a; a.target = D.flagNear(V.g, endOf(a).x, endOf(a).z); D.again(V.g, a); V.hand = null; D.onPlan(V.g); paint(); return; }
    if (V.drag) { stop(e); endDrag(V.drag.at && !V.drag.turn ? null : e, V.drag.right ? e.button === 2 : e.target === V.g.renderer.domElement); return; }
    if (V.press) { var pr = V.press; V.press = null; if (pr.group) { if (Art.sel) { Art.sel = null; Art.dirty = true; } selectSquads(pr.squads, pr.shift); return; }   // the order chosen last is let go: the next key is for this group (CAMPAIGN's find)
    stop(e); if (Art.sel) { Art.sel = null; Art.dirty = true; } selectSquads([pr.sq], pr.shift); return; }
    if (e.button === 0) setTimeout(paint, 0);              // the game's box has just chosen
  }
  function onWheel(e) {
    if (!live() || !V.drag) return;
    stop(e);
    var now = performance.now(); if (now - (V.wT || 0) > 260 || V.wA * e.deltaY < 0) V.wA = 0; V.wT = now; V.wA = (V.wA || 0) + e.deltaY * (e.deltaMode === 1 ? 33 : 1);
    if (e.type && Math.abs(V.wA) < 48) return;
    V.wA = 0;
    var d = V.drag, H = d.p && houseAt(V.g, d.p.x, d.p.z), s = e.deltaY > 0 ? -1 : 1;
    if (H && d.off.length === 1) { d.lvl = cl((d.lvl == null ? -1 : d.lvl) + s, -1, H.floors - 1); } else { if (d.face == null) d.face = D.faceFoe(V.g, V.T, d.p.x, d.p.z); d.face += s * Math.PI / 12; if (d.turn) d.turn = false; }
    ghost(e);
  }
  function onDbl(e) {
    if (!live()) return;
    if (V.tool && e.target === V.g.renderer.domElement) { stop(e); toolDone(); return; }
    var c = e.target.closest && e.target.closest('#d122 .d2-g'); if (c) { var G = V.groups[+c.dataset.g], q = D.centre(G.squads); if (q) V.g.cameraRig.target.set(q.x, 0, q.z); }
  }
  var CAMERA = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyQ: 1, KeyE: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, ShiftLeft: 1, ShiftRight: 1, KeyO: 1, Slash: 1, Tab: 1 };
  function onKey(e) {
    if (!live()) return;
    var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    var c = e.code, ph = V.mode === 'phase';
    if (c === 'Escape') {
      if (V.drag) { stop(e); endDrag(null, false); return; } if (V.tool) { stop(e); V.tool = null; say(''); paint(); return; } if (V.face) { stop(e); V.face = false; paint(); return; }
      if (Art.sel) { stop(e); Art.sel = null; Art.dirty = true; paint(); return; } if (V.g.selection.length) { stop(e); V.g.select([], false); paint(); return; }
      if (!ph) { stop(e); D.closePlan(); } return;
    }
    if (c === 'Enter' || c === 'NumpadEnter') { stop(e); if (V.tool) toolDone(); else if (ph) V.g.endDeployment(); return; }
    if ((e.ctrlKey || e.metaKey) && c === 'KeyZ') { stop(e); D.undo(); return; }
    if (e.ctrlKey || e.metaKey) { if (c === 'KeyA') setTimeout(paint, 0); return; }
    if (c === 'Delete' || c === 'Backspace') { stop(e); if (Art.sel) act('del'); return; }
    if (/^Digit[1-9]$/.test(c)) { stop(e); arm(KINDS[+c.slice(5) - 1]); return; }
    if (c === 'BracketLeft' || c === 'BracketRight') { if (V.drag) { onWheel({ deltaY: c === 'BracketRight' ? -1 : 1, clientX: V.last.clientX, clientY: V.last.clientY, stopImmediatePropagation: function () {}, preventDefault: function () {} }); } stop(e); return; }
    if (!ph) { if (c === 'Space') { stop(e); D.closePlan(); } return; }
    if (c === 'KeyT' && e.shiftKey) return;
    if (c === 'KeyG') doStance('defend', true); else if (c === 'KeyB') doStance('ambush', true); else if (c === 'KeyC') doStance('hide', true); else if (c === 'KeyY') doDig(); else if (c === 'KeyH') doHome();
    else if (c === 'KeyZ') act('face'); else if (c === 'KeyI') act('los'); else if (c === 'Space') say('The clock starts with <b>Begin battle</b>.', true); else if (c === 'KeyV') say('First person waits for the battle.', true);
    if (!CAMERA[c]) stop(e);
  }
  function act(w) {
    var g = V.g;
    if (w === 'auto') doAuto(); else if (w === 'last') doLast(); else if (w === 'undo') D.undo(); else if (w === 'home') doHome(); else if (w === 'dig') doDig(); else if (w === 'go') g.endDeployment(); else if (w === 'close') D.closePlan();
    else if (w === 'face') { V.face = !V.face && squadsOfSel().length > 0; if (V.face) say('Click where they should look.'); paint(); }
    else if (w === 'los') { g.toggleLos(); paint(); }
    else if (w === 'del' && Art.sel) { mark('the deletion', []); D.removeArrow(g, Art.sel); Art.sel = null; say('Order taken off the map.'); paint(); }
    else if (w === 'clear') { mark('clearing the orders', []); D.clearArrows(g, V.T); Art.sel = null; say('Every order taken off the map.'); paint(); }
  }
  function panelDown(e) {
    if (e.button !== 0) return;
    var a = e.target.closest('[data-a]'); if (a) { e.preventDefault(); choose(a.dataset.a); return; }
    var c = e.target.closest('.d2-g,.d2-s'); if (!c) return;
    e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    var G = V.groups[+c.dataset.g], S = c.dataset.s != null ? [G.squads[+c.dataset.s]] : G.squads;
    V.press = { group: true, squads: S, x: e.clientX, y: e.clientY, shift: e.shiftKey };
    if (V.mode !== 'phase') { selectSquads(S, e.shiftKey); V.press = null; }
  }
  function panelClick(e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    b.blur();
    if (b.dataset.do) act(b.dataset.do); else if (b.dataset.st) doStance(b.dataset.st); else if (b.dataset.k) arm(b.dataset.k);
  }
  function panelChange(e) {
    var s = e.target; if (!s.dataset || !s.dataset.start) return;
    var A = D.arrow(V.g, Art.sel), v = s.value; if (!A) return;
    mark('the start', []);
    if (v === 'H') A.start = { at: 'H' }; else if (v[0] === 'T') A.start = { at: 'T', sec: +v.slice(1) }; else { var q = v.split(':'); A.start = { at: 'phase', event: q[0], arrow: q[1] }; }
    s.blur(); D.onPlan(V.g); say(esc(A.group.name) + ' starts ' + (D.startText(V.g, A) || 'at H-hour') + '.'); paint();
  }
  D.onPlan = function (g) { Art.dirty = true; if (V && V.g === g) paint(); };

  // ---- drawing: the zone, the ghosts, the handles -------------------------------------------------------------------
  var ZFS = [
    'varying vec3 vW; uniform vec4 uR[8]; uniform float uP[8]; uniform int uN; uniform vec3 uC; uniform float uPr; uniform float uOut; uniform vec2 uF; uniform float uIn;',
    'float box(vec2 p, vec4 r) { vec2 c = (r.xy + r.zw) * 0.5, h = (r.zw - r.xy) * 0.5, d = abs(p - c) - h; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }',
    'void main() { float d = 1e6, pr = 1e6; for (int i = 0; i < 8; i++) { if (i >= uN) break; float b = box(vW.xz, uR[i]); d = min(d, b); if (uP[i] > 0.5) pr = min(pr, b); }',
    '  float w = max(fwidth(vW.x) + fwidth(vW.z), 1e-5) * 0.7 * uPr; float edge = 1.0 - smoothstep(1.1, 2.4, abs(d) / w);',
    '  float rim = max(abs(vW.x), abs(vW.z)), own = uIn < 0.0 ? 1.0 : smoothstep(uIn - max(fwidth(rim), 1e-5), uIn, rim);',      // (the strips past the edge lie over one another by a row of cells: each darkens its own ground only, and a pixel's width into the last, or the seam shows as a bright thread)
    '  float outA = (0.44 * smoothstep(0.0, 5.0, d) + 0.10 * step(0.0, d)) * own * (1.0 - smoothstep(0.0, uF.y, rim - uF.x));',      // (past the edge of the sheet it thins out to nothing)
    '  float glow = d < 0.0 ? 0.20 * exp(d / 2.6) : 0.0;',
    '  float hat = pr < 0.0 ? 0.075 * smoothstep(0.42, 0.5, abs(fract((vW.x + vW.z) / 5.0) - 0.5)) : 0.0;',
    '  if (d > 0.0) gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.035), uC * 1.25, edge), max(outA * uOut, edge * 0.95));',
    '  else gl_FragColor = vec4(uC * 1.2, max(edge * 0.95, 0.055 + glow + hat)); }',
  ].join('\n');
  /** (CITY-B, 25 Dec) ON THE WATER, NOT UNDER IT: the ground of a river is its bed, and the bed drawn over the water at a flat angle came through it in every other pixel, a net over the whole Rhine. So what lies under the
   *  water is lifted to a hand over its waves. And where a map has country past its edge (`CityMap122.past`) the dark goes on over it and thins out, or it ends at the old edge like a table top. */
  function zoneMesh(g, rects) {
    var tr = g.terrain, half = cellCenter(0), past = g.structures && g.structures.lod122 && g.structures.lod122.edge;
    var u = { uR: { value: [] }, uP: { value: [] }, uN: { value: Math.min(8, rects.length) }, uC: { value: new THREE.Color(g.teamColorHex(V.T)) }, uPr: { value: g.renderer.getPixelRatio() }, uOut: { value: D.stencil(g) ? 0 : 1 }, uW: { value: tr._hasWater ? tr.waterY + 0.07 : -1e9 }, uF: { value: new THREE.Vector2(-half, 33) }, uIn: { value: -1 } };
    for (var i = 0; i < 8; i++) { var r = rects[i]; u.uR.value.push(r ? new THREE.Vector4(r.x0, r.z0, r.x1, r.z1) : new THREE.Vector4(0, 0, 0, 0)); u.uP.value.push(r && r.prep ? 1 : 0); }
    var m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, extensions: { derivatives: true }, fragmentShader: ZFS,
      vertexShader: 'varying vec3 vW; uniform float uW; void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; vW.y = max(vW.y, uW); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }' });
    m.toneMapped = false;
    var q = new THREE.Mesh(g.terrain.mesh.geometry, m); q.position.copy(g.terrain.mesh.position); q.frustumCulled = false; q.renderOrder = 1; q.name = 'zone122';
    if (past && past.on) {
      var strips = past.on.children.filter(function (o) { return o.name === 'near' || o.name === 'plain'; }), out = -half;      // how far out the near strip reaches: there the plain one begins
      strips.forEach(function (o) { if (o.name !== 'near') return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); var b = o.geometry.boundingBox; out = Math.max(out, -b.min.x, b.max.x, -b.min.z, b.max.z); });
      var own = function (from) { var c = m.clone(); c.uniforms = Object.assign({}, u, { uIn: { value: from } }); c.toneMapped = false; return c; }, mats = { near: own(-half), plain: own(out) };      // (the same uniforms, but for where each begins)
      strips.forEach(function (o) { var p = new THREE.Mesh(o.geometry, mats[o.name]); p.position.copy(q.position).negate(); p.renderOrder = 1; p.name = 'zone122 past'; q.add(p); });
    }
    return q;
  }
  D.noStencil = true;          // (19:30 UTC 24 Dec) NOT YET SEEN IN A PAGE: the ground pass alone shades until the captures are judged; false = the volume
  /** Has the canvas a stencil to count in? */
  D.stencil = function (g) { var a = D.noStencil ? null : g.renderer.getContext().getContextAttributes(); return !!(a && a.stencil); };
  /** THE DARK OUTSIDE THE ZONE, over everything drawn and not the terrain alone: a city's pavements and quays are meshes of
   *  their own, and with only the ground shaded its six-metre cells showed as teeth along them. The zone is a box from under
   *  the ground to over the roofs; its back and front faces are counted in the stencil where they fail the depth test, so a
   *  pixel whose surface is inside the box counts one, and a dark sheet covers every pixel that counts none. The first draw
   *  sets the count to nothing (the trench kit leaves marks). Only while the phase is open; drawn before the arrows. */
  function shadeGroup(g, rects) {
    var G = new THREE.Group(); G.name = 'shade122';
    var sheet = function (color, alpha, order, st) {
      var geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      var m = new THREE.ShaderMaterial(Object.assign({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uA: { value: new THREE.Vector4(color[0], color[1], color[2], alpha) } },
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform vec4 uA; void main() { gl_FragColor = uA; }', stencilWrite: true }, st));
      m.toneMapped = false; var q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = order; G.add(q); return q;
    };
    sheet([0, 0, 0], 0, 1.1, { colorWrite: false, stencilRef: 0, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
    rects.forEach(function (r) {
      var geo = new THREE.BoxGeometry(r.x1 - r.x0, 500, r.z1 - r.z0);
      [[THREE.BackSide, THREE.IncrementWrapStencilOp, 1.2], [THREE.FrontSide, THREE.DecrementWrapStencilOp, 1.3]].forEach(function (q) {
        var m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: true, transparent: true, side: q[0], stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilZFail: q[1] }), b = new THREE.Mesh(geo, m);
        b.position.set((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2); b.frustumCulled = false; b.renderOrder = q[2]; G.add(b);
      });
    });
    sheet([0.02, 0.028, 0.032], 0.46, 1.4, { stencilRef: 0, stencilFunc: THREE.EqualStencilFunc });
    return G;
  }
  var GB = null;
  function batches() {
    if (GB || !window.OrderLines120) return GB;
    cosmeticScope(function () { var B = OrderLines120.Batch; GB = { a: new B(THREE, 2600, { name: 'deploy122', renderOrder: 7, halo: 0.42 }), b: new B(THREE, 900, { name: 'deploy122top', renderOrder: 8, depthTest: false, halo: 0.42 }) }; }, null, []);
    return GB;
  }
  function drawFrame(g) {
    var B = batches(); if (!B) return;
    B.a.begin(g.camera, g.renderer, g.terrain, g.scene); B.b.begin(g.camera, g.renderer, g.terrain, g.scene);
    var c = rgbOf(g, V.T), i, k;
    if (V.drag && V.drag.items) V.drag.items.forEach(function (it) {
      if (it.why) { var p = V.g.terrain.heightAt(it.x, it.z) + 0.3; B.b.mark(it.x, p, it.z, 9, 1.1, 5, 0.94, 0.36, 0.28, 0.95); return; }
      var cx = 0, cz = 0;
      it.spots.forEach(function (s) {
        cx += s.x; cz += s.z;
        var t = s.seat ? B.b : B.a, y = s.y + 0.12, big = isHull(s.u);
        t.mark(s.x, y, s.z, big ? 7.5 : 4.4, 0.95, 5, 1, 0.93, 0.70, 0.95); t.mark(s.x, y, s.z, big ? 2.4 : 1.7, 0, 4, 1, 0.93, 0.70, 0.95);
        if (s.seat && s.ox != null) { var dx = Math.sin(s.face), dz = Math.cos(s.face); t.line(s.x, s.oy, s.z, s.ox + dx * 2.6, s.oy, s.oz + dz * 2.6, 0.75, 1, 0.80, 0.36, 0.9, 0.15, 0); }
      });
      cx /= it.spots.length; cz /= it.spots.length;
      if (!it.spots[0].seat) { var f = it.face, fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f), w = 4 + it.men.length * 0.35; B.a.penStart(cx - rx * w + fx * 1.6, cz - rz * w + fz * 1.6); B.a.penTo(cx + fx * 3.4, cz + fz * 3.4, 1.1, c[0], c[1], c[2], 0.9, 0, 0, 0); B.a.penTo(cx + rx * w + fx * 1.6, cz + rz * w + fz * 1.6, 1.1, c[0], c[1], c[2], 0.9, 0, 0, 0); B.a.penEnd(false, false); }
      var was = D.centre([it.sq]); if (was && hy(was.x - cx, was.z - cz) > 3) { B.a.penStart(was.x, was.z); B.a.penTo(cx, cz, 0.8, 1, 0.93, 0.7, 0.5, 2, 0, 0); B.a.penEnd(false, false); }
    });
    if (V.tool && (V.tool.pts.length || V.tool.cur)) {
      var L = V.tool.pts.slice(); if (V.tool.cur && !V.tool.stroke) L.push(V.tool.cur);
      if (L.length) { B.a.penStart(L[0].x, L[0].z); for (i = 1; i < L.length; i++) B.a.penTo(L[i].x, L[i].z, 1.6, 1, 0.93, 0.7, 0.95, 0, 0, 0); B.a.penEnd(false, false); if (!V.tool.stroke) for (i = 0; i < V.tool.pts.length; i++) B.a.ring(L[i].x, L[i].z, 5, 1.1, 1, 0.93, 0.7, 0.95); }
    }
    var A = Art.sel ? D.arrow(g, Art.sel) : null;
    if (A) for (i = 0; i < A.pts.length; i++) { var y2 = g.terrain.heightAt(A.pts[i].x, A.pts[i].z) + 0.4; B.b.mark(A.pts[i].x, y2, A.pts[i].z, 6.5, 1.2, 5, 1, 0.95, 0.78, 0.95); B.b.mark(A.pts[i].x, y2, A.pts[i].z, 2.6, 0, 4, c[0], c[1], c[2], 1); }
    if (V.mode === 'phase') V.rects.forEach(function (r) {   // the edge again, over the crops
      [[r.x0, r.z0, r.x1, r.z0], [r.x1, r.z0, r.x1, r.z1], [r.x1, r.z1, r.x0, r.z1], [r.x0, r.z1, r.x0, r.z0]].forEach(function (s) {
        var n = Math.max(1, Math.ceil(hy(s[2] - s[0], s[3] - s[1]) / 6)), px = s[0], pz = s[1];
        for (k = 1; k <= n; k++) { var x = s[0] + (s[2] - s[0]) * k / n, z = s[1] + (s[3] - s[1]) * k / n, mx = (x + px) / 2, mz = (z + pz) / 2; if (!V.rects.some(function (q) { return q !== r && mx > q.x0 + 0.1 && mx < q.x1 - 0.1 && mz > q.z0 + 0.1 && mz < q.z1 - 0.1; })) { B.a.penStart(px, pz); B.a.penTo(x, z, 1.15, c[0], c[1], c[2], 0.8, 0, 0, 0); } px = x; pz = z; }
      });
    });
    B.a.end(); B.b.end();
  }
  var KIND_WORD = { infantry: 'infantry', mg: 'machine gun', at: 'anti-tank', gun: 'gun', mortar: 'mortar', armour: 'armour' };
  function drawMarks(g) {
    var M = g.mission122, L = V.mode === 'phase' && M && M.intelMarks && M.intelMarks[V.T] || [], C = [], i, j, k = '';
    for (i = 0; i < L.length; i++) {
      var s = screenOf(L[i].x, L[i].z); if (!s || s.x < -40 || s.y < -40 || s.x > window.innerWidth + 40 || s.y > window.innerHeight + 40) continue;
      for (j = 0; j < C.length; j++) if (Math.abs(C[j].x - s.x) < 58 && Math.abs(C[j].y - s.y) < 36) break;
      if (j < C.length) C[j].m.push(L[i]); else C.push({ x: s.x, y: s.y, m: [L[i]] });
    }
    for (i = 0; i < C.length; i++) k += C[i].m.length + C[i].m[0].kind + ((C[i].m[0].conf == null ? 1 : C[i].m[0].conf) < 0.55 ? '?' : '') + ';';
    if (k !== V.markKey) {
      V.markKey = k;
      V.marksBox.innerHTML = C.map(function (c) {
        var n = c.m.length, by = {}, conf = 0, top = null; c.m.forEach(function (m) { by[m.kind] = (by[m.kind] || 0) + 1; conf += (m.conf == null ? 0.8 : m.conf) / n; if (!top || by[m.kind] > by[top]) top = m.kind; });
        var one = Object.keys(by).length === 1, t = (one ? KIND_WORD[top] || top : n + ' positions') + (one && n > 1 ? ' ×' + n : '') + (n === 1 && conf < 0.55 ? '?' : '');
        return '<div class="d2-m" style="color:var(--d2-foe);opacity:' + (0.5 + 0.45 * cl(conf, 0, 1)).toFixed(2) + '">' + sym(top, true) + '<span>' + esc(t) + '</span></div>';
      }).join('');
    }
    for (i = 0; i < C.length; i++) V.marksBox.children[i].style.transform = 'translate(' + C[i].x.toFixed(1) + 'px,' + C[i].y.toFixed(1) + 'px)';
  }

  // ---- open and close ------------------------------------------------------------------------------------------------
  function headFor(g, T) {
    var M = g.mission122, m = M122(), md = g.mapDef || {}, br = md.brief || {}, h = '', lines = [], R = { attack: 'You attack', defend: 'You defend', meet: 'Both sides attack', recon: 'You reconnoitre', screen: 'You screen', delay: 'You withdraw fighting', pursue: 'You pursue', ambush: 'You lay the ambush', column: 'You march the column', relieve: 'You relieve', garrison: 'You hold until relieved', encircle: 'You keep the ring shut', breakout: 'You break out', raid: 'You raid', guard: 'You guard' },
      E = { attack: 'He attacks', defend: 'He defends', meet: 'He is on the march too', recon: 'He is feeling for you', screen: 'He screens', delay: 'He is falling back, fighting', pursue: 'He is after you', ambush: 'He may be waiting for you', column: 'He is on the road, in column', relieve: 'He is trying to break in', garrison: 'He holds until relieved', encircle: 'He has a ring round you', breakout: 'He is trying to get out', raid: 'He may raid', guard: 'He guards the place' };
    if (M && m) {
      var t = (m.TYPES || []).find(function (x) { return x.id === M.type; });
      h = '<i>' + esc(t ? t.name : M.type) + '</i><b>' + esc(R[M.roles && M.roles[T]] || 'Your orders') + '</b>';
      try { lines = m.briefing(T) || []; } catch (e) { lines = []; }
      var foe = T === 1 ? 2 : 1, er = E[M.roles && M.roles[foe]];
      if (er || M.clock) h += '<p class="r">' + (er ? er + '. ' : '') + (M.clock ? Math.round(M.clock) + ' minutes on the clock.' : '') + '</p>';
    } else { h = '<i>Deployment</i><b>' + esc(md.name || 'Your ground') + '</b>'; if (br.mission) lines = [br.mission]; }
    return h + lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
  }
  /** A side's colour, light enough to read on the dark panel. */
  function lift(css) { var c = new THREE.Color(css), h = {}; c.getHSL(h); c.setHSL(h.h, Math.min(1, h.s * 1.1), Math.max(0.66, h.l)); return '#' + c.getHexString(); }
  function openView(g, mode, o) {
    if (V) closeView();
    if (!document.getElementById('d122css')) { var st = document.createElement('style'); st.id = 'd122css'; st.textContent = CSS; document.head.appendChild(st); }
    var root = document.getElementById('d122');
    if (!root) { root = document.createElement('div'); root.id = 'd122'; root.innerHTML = '<div class="d2-ms"></div><div class="d2-box"></div><div class="d2-tip"></div>'; document.body.appendChild(root); root.addEventListener('mousedown', function (e) { if (V) panelDown(e); }); root.addEventListener('click', function (e) { if (V) panelClick(e); }); root.addEventListener('change', function (e) { if (V) panelChange(e); }); root.addEventListener('wheel', function (e) { e.stopPropagation(); }, { passive: true }); }
    V = { g: g, T: g.playerTeam, mode: mode, el: root, box: root.querySelector('.d2-box'), tip: root.querySelector('.d2-tip'), marksBox: root.querySelector('.d2-ms'), markKey: null, hist: [], home: new Map(), groups: [], say: o.say || '', stamp: g._docStamp, units: g.units, rects: o.rects || [], tacWas: g.tacView, losWas: g.losEnabled };
    V.marksBox.innerHTML = ''; V.head = headFor(g, V.T);
    document.body.classList.add('d122', mode === 'phase' ? 'd122p' : 'd122b');
    V.off = [['mousedown', onDown], ['mousemove', onMove], ['mouseup', onUp], ['wheel', onWheel], ['dblclick', onDbl], ['keydown', onKey]].map(function (h) { var opt = h[0] === 'wheel' ? { capture: true, passive: false } : true; window.addEventListener(h[0], h[1], opt); return function () { window.removeEventListener(h[0], h[1], opt); }; });
    root.style.setProperty('--d2-own', lift(g.teamColorCss(V.T))); root.style.setProperty('--d2-foe', lift(g.teamColorCss(V.T === 1 ? 2 : 1)));
    if (mode === 'phase') { D.counters(g, true); cosmeticScope(function () { V.zone = zoneMesh(g, V.rects); g.scene.add(V.zone); if (D.stencil(g)) { V.shade = shadeGroup(g, V.rects); g.scene.add(V.shade); } }, null, []); }
    Art.dirty = true; paint();
    g.squads.forEach(function (s) { if (D.sideOf(s) === V.T) V.home.set(s, squadRec(s)); });
  }
  /** THE COUNTERS OVER THE SQUADS. Off is the game's default, not something he chose, and the phase put it back when it closed:
   *  at the distance a battle opens on, where a man is three pixels high, his whole force was gone the moment it began. So
   *  they stay on, unless he has switched them off himself (the button, Shift+T), now or in a battle before: that is kept. */
  var TAC = 'tc_counters122', tacMem = null;
  D.countersWanted = function () { var v = tacMem; if (v == null) try { v = localStorage.getItem(TAC); } catch (e) { v = null; } return v === '0' ? false : v === '1' ? true : null; };
  D.countersChosen = function (on) { tacMem = on ? '1' : '0'; try { localStorage.setItem(TAC, tacMem); } catch (e) { /* private mode: this session's own copy stands */ } };
  D.counters = function (g, on) { g.tacView = !!on; document.body.classList.toggle('tac', !!on); var b = document.getElementById('btnTac'); if (b) b.classList.toggle('active', !!on); };
  /** `begun`: the phase closes on Begin battle, and not because he went to another map or the editor. */
  function closeView(begun) {
    var v = V; if (!v) return;
    V = null; v.off.forEach(function (f) { f(); });
    if (v.shade) { v.g.scene.remove(v.shade); v.shade.children.forEach(function (o) { o.geometry.dispose(); o.material.dispose(); }); }
    if (v.zone) { v.g.scene.remove(v.zone); v.zone.material.dispose(); v.zone.children.forEach(function (o) { o.material.dispose(); }); }   // (its geometry is the terrain's own: never disposed here)
    if (GB) { GB.a.hide(); GB.b.hide(); }
    if (v.mode === 'phase') { v.g.losEnabled = v.losWas; D.counters(v.g, D.countersWanted() !== false && (begun === true || v.tacWas)); }
    v.box.innerHTML = ''; v.marksBox.innerHTML = ''; v.tip.style.display = 'none';
    document.body.classList.remove('d122', 'd122p', 'd122b'); Art.sel = null; Art.dirty = true;
  }
  /** Every frame (`Game._updateOrderVis`): nothing to do without a plan or an open view. */
  D.frame = function (g) {
    if (V && V.g === g) {
      if (g.mode !== 'play' || g._docStamp !== V.stamp || g.units !== V.units || (V.mode === 'phase' && !(g.deployment && g.deployment.d122))) { if (V.mode === 'phase' && g.deployment && g.deployment.d122) g.deployment = null; closeView(); }   // another field, or the editor: the phase is over
      else { drawFrame(g); drawMarks(g); if (V.zone && V.zone.geometry !== g.terrain.mesh.geometry) V.zone.geometry = g.terrain.mesh.geometry; }
    }
    Art.frame(g);
  };

  /** The opening view: from behind the force toward the enemy, near enough to take hold of a squad, with the force in the
   *  clear part of the screen (the panel is on the left, the tools along the bottom). */
  function frameOn(g, c, T) {
    var f = D.faceFoe(g, T, c.x, c.z), fx = Math.sin(f), fz = Math.cos(f), rx = Math.cos(f), rz = -Math.sin(f), w = 10, d = 8;
    g.squads.forEach(function (s) { if (D.sideOf(s) !== T) return; var q = D.centre([s]); if (!q) return; w = Math.max(w, Math.abs((q.x - c.x) * rx + (q.z - c.z) * rz)); d = Math.max(d, Math.abs((q.x - c.x) * fx + (q.z - c.z) * fz)); });
    var R = g.cameraRig, dist = cl(Math.max(w * 1.15, d * 1.5) + 16, 34, 120);
    R.angle = f + Math.PI; R.dist = dist; R.target.set(c.x + fx * dist * 0.06 + rx * dist * 0.10, 0, c.z + fz * dist * 0.06 + rz * dist * 0.10);
  }
  /** NOBODY STARTS OUTSIDE HIS ZONE. A map's own force stands where the map put it, and a mission may give its side other
   *  ground: a squad left outside comes in to the nearest place inside with room for it; when most of the side is out,
   *  the whole of it is laid by the manual. Returns how many squads were moved. */
  D.bringIn = function (g, T, rects) {
    var S = g.squads.filter(function (s) { return D.sideOf(s) === T && menOf(s).length; }), out = S.filter(function (s) { return menOf(s).some(function (u) { return !inRects(rects, u.pos.x, u.pos.z); }); }), n = 0;
    if (!out.length) return 0;
    if (out.length > S.length * 0.6 && g.mission122 && M122() && M122().autoDeploy) { try { M122().autoDeploy(g, T); } catch (e) { console.warn('[Deploy122] laying the force:', e); } out = S.filter(function (s) { return menOf(s).some(function (u) { return !inRects(rects, u.pos.x, u.pos.z); }); }); n = S.length - out.length; }
    var def = g._defendingSide && g._defendingSide(T);
    out.forEach(function (s) {
      var c = D.centre([s]), best = null, bd = Infinity;
      rects.forEach(function (r) { var mx = Math.min(8, (r.x1 - r.x0) / 3), mz = Math.min(8, (r.z1 - r.z0) / 3), x = cl(c.x, r.x0 + mx, r.x1 - mx), z = cl(c.z, r.z0 + mz, r.z1 - mz), d = hy(x - c.x, z - c.z); if (d < bd) { bd = d; best = { x: x, z: z, r: r }; } });
      for (var k = 0; k < 40 && best; k++) {
        var a = k * 2.4, R = 3.2 * Math.sqrt(k) * 1.6, x = cl(best.x + Math.cos(a) * R, best.r.x0 + 2, best.r.x1 - 2), z = cl(best.z + Math.sin(a) * R, best.r.z0 + 2, best.r.z1 - 2);
        if (D.placeMany(g, [{ sq: s, x: x, z: z, o: { out: true, posture: def ? 'defend' : null, dig: !!def && D.prepAt(g, T, x, z) } }])) { n++; return; }
      }
    });
    return n;
  };
  /** Men a map put down in a room (Arnhem's garrison) go to that house's windows, those of them it has room for. */
  D.toWindows = function (g, T) {
    var S = g.structures, B = window.Buildings122, n = 0; if (!S || !S.any || !B) return 0;
    g.squads.forEach(function (s) {
      if (D.sideOf(s) !== T) return;
      var by = new Map();
      menOf(s).forEach(function (u) { if (u._strSpot != null || u.garrison || !B.canSeat(u)) return; var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z); if (!S.has(x, z) || S.insideAt(x, z, u.lvl | 0) < 0.35) return; var h = B.buildingAt(u.pos.x, u.pos.z, 0); if (!h || h.prop) return; if (!by.has(h.id)) by.set(h.id, { h: h, men: [] }); by.get(h.id).men.push(u); });
      by.forEach(function (q) { var p = inHouse(q.h); n += B.seat(g, q.men, p.x, p.z, { lvl: -1, tol: 0 }); });
    });
    return n;
  };
  /** The engagement a plan belongs to: '' is a Standard battle. */
  function battleOf(g) { var m = g.mission122; return m ? m.type + '/' + m.attacker : ''; }
  /** THE GROUND OF THIS PHASE. A restart is the same battle on the same ground: the zone is made from where the forces stand,
   *  and after a restart they stand where he last put them, so it moved with every one (House clearing at Arnhem: its front
   *  22 m back; a Standard battle: the whole box, and he could walk it to the enemy). So the plan keeps its zone, and gets it
   *  again for the same engagement, unless the enemy stands in it now. */
  D.groundOf = function (g, T, reason) {
    var r = D.zones(g, T) || D.autoZones(g, T), K = reason === 'restart' ? D.keptFor(g) : null;
    if (D.gapSaid && D.gapSaid.zone && D.gapSaid.zone[T] && !D.zones(g, T)) r = D.gapSaid.zone[T];      // (`gap122`) came forward: the box the rule reckoned with
    if (!K || !K.rects || !K.rects.length || (K.m || '') !== battleOf(g)) return r;
    if (g.units.some(function (u) { return u.alive && u.team > 0 && areHostile(T, u.team) && inRects(K.rects, u.pos.x, u.pos.z); })) return r;
    return K.rects.map(function (q) { return Object.assign({}, q); });
  };
  /** A CITY BATTLE OPENS AS AUTO DEPLOY LAYS IT (round 122; main, 26 Dec). The start grounds of the four cities, the posts in their houses and the guns
   *  on the quay are given to the sections by name, and only `D.auto` reads them: the map's own list stands by the middle of each detachment, and a player
   *  who touched nothing had another battle than the one that was judged. Every other map opens as it did. */
  var LAID = { cologne: 1, arnhem: 1, berlin: 1, stalingrad: 1 };
  D.opensLaid = function (g) { return !!(g.mission122 && g.mapDef && LAID[g.mapDef.city122]); };
  // ===========================================================================
  // HOW FAR APART THE SIDES START (`gap122`)
  // ===========================================================================
  /** (round 122, `gap122`) A BATTLE BEGINS WHERE MEN CAN SEE EACH OTHER. The maps laid their forces where there was room: 37 of 114 start more than 900 m apart, Vierzon 2,155, and at a man's real pace that is a
   *  quarter of an hour's walk before a shot; on Hedgerow Hell six battles of twenty minutes had none. So when the phase opens on a Standard battle and the two zones are further apart than men see there, the side that
   *  attacks comes forward along the line between the two, its zone with it, and the defender stays; where nobody defends both come, each half. Never over an objective where the enemy has somebody within 250 m, and only to ground they could have
   *  walked to: a river stops them unless there is a crossing near. With three or four sides each comes toward the middle of the others, until somebody is that near.
   *  Nobody is moved on a map to scale, on a landing (the sea at its back), or where no way on foot leads across (an assault crossing). */
  var GAP = D.GAP = { MIN: 62, MAX: 200, NEAR: 1.1, STEP: 3, RING: 12, RINGS: 18, RAYS: [-0.52, -0.26, 0, 0.26, 0.52], WALK: 1.6, SLACK: 20, FLAG: 6, PAD: 34, SEA: 0.4, HELD: 62, PASS: 2, KEEP: 2, FAR: 100, SIDE: 30, GUN: 120, BACK: 45, AHEAD: 10, DEF: 16, CLEAR: 75, REAR: 26, NEARBY: [[5, 8], [9.5, 10], [14, 12]], ASIDE: [21, 28, 35], SLOW: 0.36, WIDE: 60, FIELD: 8 };
  D.gapSaid = null;
  function frontBox(men, pad) {
    var b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }, L = HALF - 3, p = pad == null ? GAP.PAD : pad;
    men.forEach(function (u) { b.x0 = Math.min(b.x0, u.pos.x); b.x1 = Math.max(b.x1, u.pos.x); b.z0 = Math.min(b.z0, u.pos.z); b.z1 = Math.max(b.z1, u.pos.z); });
    return { x0: Math.max(-L, b.x0 - p), x1: Math.min(L, b.x1 + p), z0: Math.max(-L, b.z0 - p), z1: Math.min(L, b.z1 + p) };
  }
  function shifted(b, x, z) { return { x0: b.x0 + x, x1: b.x1 + x, z0: b.z0 + z, z1: b.z1 + z }; }
  function apart(a, b) { return hy(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1)); }
  D.gapBetween = apart;
  /** How far men see from a line across the way to the enemy: the distance at which half of those who are looked for are still in plain sight. */
  D.seenFrom = function (g, x, z, fx, fz, hw) {
    var n = [], a = [], S = g.structures, P = g.pathfinder, i, k, last = 1;
    for (k = 0; k <= GAP.RINGS; k++) { n.push(0); a.push(0); }
    for (i = 0; i < 9; i++) {
      var l = (i / 4 - 1) * hw * 0.8, px = x - fz * l, pz = z + fx * l, cx = worldToCell(px), cz = worldToCell(pz);
      if (!inGrid(cx, cz) || !P.passable(cx, cz) || (S && S.any && S.has(cx, cz))) continue;
      var y = g.terrain.heightAt(px, pz) + EYE_H;
      GAP.RAYS.forEach(function (w) {
        var dx = fx * Math.cos(w) - fz * Math.sin(w), dz = fz * Math.cos(w) + fx * Math.sin(w);
        for (var r = 1; r <= GAP.RINGS; r++) { var X = px + dx * r * GAP.RING, Z = pz + dz * r * GAP.RING; if (!inGrid(worldToCell(X), worldToCell(Z))) break; a[r]++; if (g.sightClear(px, y, pz, X, g.terrain.heightAt(X, Z) + MARK_H, Z, null, false)) n[r]++; }
      });
    }
    for (k = 1; k <= GAP.RINGS && a[k]; k++) { var s = n[k] / a[k]; if (s < 0.5) return GAP.RING * (k - 1 + (last - 0.5) / Math.max(1e-6, last - s)); last = s; }
    return k > 1 ? GAP.RING * (k - 1) : 0;
  };
  /** Steps from the nearest of these to every cell, as men (or hulls) can go; -1 where none of them gets to. */
  function stepsFrom(g, men, foot) {
    var N = GRID, d = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N), h = 0, t = 0, P = g.pathfinder, was = P.foot, DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1];
    P.foot = foot;
    try {
      men.forEach(function (u) { var i = worldToCell(u.pos.z) * N + worldToCell(u.pos.x); if (d[i] < 0) { d[i] = 0; q[t++] = i; } });
      while (h < t) { var c = q[h++], x = c % N, z = (c / N) | 0; for (var e = 0; e < 4; e++) { var nx = x + DX[e], nz = z + DZ[e]; if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue; var j = nz * N + nx; if (d[j] >= 0 || !P.canStep(x, z, nx, nz, 0)) continue; d[j] = d[c] + 1; q[t++] = j; } }
    } finally { P.foot = was; }
    return d;
  }
  /** The fewest steps to a cell near that point. */
  function stepsAt(d, x, z) { var cx = worldToCell(x), cz = worldToCell(z), b = -1; for (var e = -3; e <= 3; e++) for (var f = -3; f <= 3; f++) if (inGrid(cx + f, cz + e)) { var v = d[(cz + e) * GRID + cx + f]; if (v >= 0 && (b < 0 || v < b)) b = v; } return b; }
  /** What the rule would do here, nobody moved: { was, see, want, now, moved: [0, side 1, side 2, …], why, passed }. */
  D.gapPlan = function (g) {
    var said = { why: '' }, md = g.mapDef || {}, W = [], side = [], pairs = [];
    g.units.forEach(function (u) { if (u.alive && u.team > 0) (W[u.team] || (W[u.team] = [])).push(u); });
    W.forEach(function (men, T) { side.push({ T: T, men: men, box: frontBox(men), go: !(g._defendingSide && g._defendingSide(T)), t: 0, ok: [], stop: '', pairs: [] }); });
    side.forEach(function (a, i) { a.mid = [(a.box.x0 + a.box.x1) / 2, (a.box.z0 + a.box.z1) / 2]; side.forEach(function (b, j) { if (j > i && areHostile(a.T, b.T)) { var p = { a: a, b: b, was: apart(a.box, b.box), want: 0 }; pairs.push(p); a.pairs.push(p); b.pairs.push(p); } }); });
    if (!pairs.length) { said.why = 'one side'; return said; }
    said.was = pairs.reduce(function (m, p) { return Math.min(m, p.was); }, Infinity);
    if (md.city122) { said.why = 'to scale'; return said; }
    if (side.every(function (s) { return !s.go; })) side.forEach(function (s) { s.go = true; });
    // a defence with nobody within 400 m of anything it has to hold is not on its ground (Gembloux: 426 m from the nearest, 662 from the other): it comes to the nearest of them, and no further
    side.forEach(function (s) {
      if (s.go) return;
      var d = Infinity, h = null; (g.victoryPoints || []).forEach(function (v) { if (v.owner === s.T) s.men.forEach(function (u) { var e = hy(u.pos.x - v.x, u.pos.z - v.z); if (e < d) { d = e; h = v; } }); });
      if (h && d > GAP.FAR) { s.go = true; s.home = h; }
    });
    var deep = function (b, fx, fz) { return (Math.abs(fx) * (b.x1 - b.x0) + Math.abs(fz) * (b.z1 - b.z0)) / 2; };        // half as deep, along that line…
    var broad = function (b, fx, fz) { return deep(b, -fz, fx); };                                                        // …and half as broad across it
    // how near each two of them are to stand: as far as is seen before the one who waits, or half way between two who both come
    pairs.forEach(function (p) {
      if (p.was <= GAP.MIN * GAP.NEAR || !(p.a.go || p.b.go)) return;
      var a = p.a, b = p.b, L = hy(b.mid[0] - a.mid[0], b.mid[1] - a.mid[1]) || 1, fx = (b.mid[0] - a.mid[0]) / L, fz = (b.mid[1] - a.mid[1]) / L, da = deep(a.box, fx, fz), db = deep(b.box, fx, fz), wa = broad(a.box, fx, fz), wb = broad(b.box, fx, fz);
      var ax = a.mid[0] + fx * da, az = a.mid[1] + fz * da, bx = b.mid[0] - fx * db, bz = b.mid[1] - fz * db, mx = (ax + bx) / 2, mz = (az + bz) / 2, w = Math.max(wa, wb);
      p.see = a.go && b.go ? (D.seenFrom(g, mx, mz, fx, fz, w) + D.seenFrom(g, mx, mz, -fx, -fz, w)) / 2 : b.go ? D.seenFrom(g, ax, az, fx, fz, wa) : D.seenFrom(g, bx, bz, -fx, -fz, wb);
      p.want = cl(p.see, GAP.MIN, GAP.MAX);
    });
    side.forEach(function (s) { if (s.go && s.pairs.some(function (p) { return p.was <= Math.max(p.want, GAP.MIN) * GAP.NEAR; })) { s.go = false; s.near = true; } });
    // who waits has his zone to 64 m before his front man, not 136: the outposts of the attacker start 250 m from there, and that is where Close Combat starts them
    side.forEach(function (s) {
      if ((s.go && !s.home) || s.near) return;
      var b = s.box, c = GAP.PAD - GAP.DEF, x = 0, z = 0; s.pairs.forEach(function (p) { var o = p.a === s ? p.b : p.a; if (o.go) { x += o.mid[0] - s.mid[0]; z += o.mid[1] - s.mid[1]; } }); var L = hy(x, z); if (!L) return; x /= L; z /= L;
      var m = frontBox(s.men, 4); s.box = { x0: Math.min(m.x0, b.x0 + c * Math.max(0, -x)), x1: Math.max(m.x1, b.x1 - c * Math.max(0, x)), z0: Math.min(m.z0, b.z0 + c * Math.max(0, -z)), z1: Math.max(m.z1, b.z1 - c * Math.max(0, z)) }; s.cut = true;
    });
    var N = pairs.reduce(function (m, p) { return !m || p.was < m.was ? p : m; }, null); said.want = N.want || undefined; said.see = N.see;
    if (!side.some(function (s) { return s.go; })) { said.why = 'near enough'; return said; }
    side.forEach(function (s) {
      if (!s.go) return;
      var x = 0, z = 0; s.pairs.forEach(function (p) { var o = p.a === s ? p.b : p.a; x += o.mid[0]; z += o.mid[1]; }); x = x / s.pairs.length - s.mid[0]; z = z / s.pairs.length - s.mid[1];
      var L = hy(x, z) || 1; s.e = [x / L, z / L]; if (s.home) { x = s.home.x - s.mid[0]; z = s.home.z - s.mid[1]; L = hy(x, z) || 1; }
      var fx = x / L, fz = z / L, H = deep(s.box, fx, fz), w = broad(s.box, fx, fz), wet = 0, all = 0; s.f = [fx, fz];
      // the sea at its back: a landing starts where it came ashore
      for (var q = 0; q < 7; q++) for (var r = 0; r < 5; r++) { var bx = s.mid[0] - fx * (H + 2 + r * 6) - fz * w * (q / 3 - 1), bz = s.mid[1] - fz * (H + 2 + r * 6) + fx * w * (q / 3 - 1), cx = worldToCell(bx), cz = worldToCell(bz); if (!inGrid(cx, cz)) continue; all++; if (g.terrain.typeAt(cx, cz) === TYPE.water) wet++; }
      s.sea = all > 0 && wet / all >= GAP.SEA;
    });
    if (side.some(function (s) { return s.sea; })) { said.why = 'a landing'; return said; }
    // where each may stand: not over an objective of the enemy's, and on ground they could have walked to
    side.forEach(function (s) {
      if (!s.go) return;
      var foes = s.pairs.map(function (p) { return p.a === s ? p.b : p.a; }), foot = s.men.filter(function (u) { return !isHull(u); }), hulls = s.men.filter(function (u) { return isHull(u) && !u.embarkedIn; }), df = foot.length ? stepsFrom(g, foot, true) : null, dh = hulls.length ? stepsFrom(g, hulls, false) : null;
      s.SQ = g.squads.filter(function (q) { return D.sideOf(q) === s.T && menOf(q).length; }).map(function (q) { var c = D.centre([q]); return { sq: q, x: c.x, z: c.z, hull: menOf(q).some(isHull) }; });
      var inSq = new Set(); s.SQ.forEach(function (o) { o.sq.members.forEach(function (u) { inSq.add(u); }); }); s.solo = s.men.filter(function (u) { return !inSq.has(u) && !u.embarkedIn; });      // (the third and fourth side fight without sections)
      var look = s.SQ.concat(s.solo.map(function (u) { return { x: u.pos.x, z: u.pos.z, hull: isHull(u) }; }));
      if (!foes.some(function (o) { return stepsAt(df || dh, o.mid[0], o.mid[1]) >= 0 || o.men.some(function (u) { return stepsAt(df || dh, u.pos.x, u.pos.z) >= 0; }); })) { s.go = false; s.stop = 'no way across: an assault crossing'; return; }
      // an objective on his way stops him where the enemy has somebody within `HELD` of it (0 = everywhere); of the enemy's empty ones he passes `PASS` at the most (main, 26 Dec), and leaves him `KEEP` of his own
      s.along = function (v) { return (v.x - s.mid[0]) * s.f[0] + (v.z - s.mid[1]) * s.f[1]; };
      var H = deep(s.box, s.f[0], s.f[1]), wide = broad(s.box, s.f[0], s.f[1]) + GAP.SIDE, flags = (g.victoryPoints || []).filter(function (v) { return foes.some(function (o) { return v.owner === o.T; }) && !inRects([s.box], v.x, v.z) && s.along(v) > 0 && Math.abs((v.z - s.mid[1]) * s.f[0] - (v.x - s.mid[0]) * s.f[1]) <= wide; });
      s.walk = function (t) { var X = s.f[0] * t, Z = s.f[1] * t, far = (Math.abs(X) + Math.abs(Z)) / TILE * GAP.WALK + GAP.SLACK / TILE; return !look.some(function (o) { var n = stepsAt(o.hull && dh ? dh : df || dh, o.x + X, o.z + Z); return n < 0 || n > far; }); };
      s.near = function (v) { return foes.some(function (o) { return o.men.some(function (u) { return hy(u.pos.x - v.x, u.pos.z - v.z) <= GAP.HELD; }); }); }; s.empty = [];
      var end = s.home ? s.along(s.home) : s.pairs.reduce(function (m, p) { return Math.max(m, p.was); }, 0), pass = Math.min(GAP.PASS, Math.max(0, (g.victoryPoints || []).filter(function (v) { return foes.some(function (o) { return v.owner === o.T; }); }).length - GAP.KEEP));
      for (var t = GAP.STEP; t <= end; t += GAP.STEP) {
        var on = flags.filter(function (v) { return s.along(v) - t <= H + GAP.FLAG; });
        if (on.length > pass || on.some(function (v) { return !GAP.HELD || s.near(v); })) { s.stop = 'an objective of the enemy'; break; }
        s.empty = on;
        if (s.walk(t)) s.ok.push(t); else s.stop = 'no way there';
      }
    });
    // step by step, all who come alike, each until somebody is as near as was asked
    var at = function (s, t) { return s.f ? shifted(s.box, s.f[0] * t, s.f[1] * t) : s.box; }, free = function (s, t) { return s.pairs.every(function (p) { var o = p.a === s ? p.b : p.a; return apart(at(s, t), at(o, o.t)) >= (p.want || GAP.MIN); }); };
    for (var more = true; more;) {
      more = false;
      side.forEach(function (s) {
        if (!s.go || s.met) return;
        if (!s.home && side.some(function (h) { return h.home && h.go && !h.met; })) { more = true; return; }      // who defends is in his place first
        var n = s.ok.filter(function (t) { return t > s.t; })[0], next = s.t + GAP.STEP; if (n === undefined) { s.held = s.home ? '' : s.stop; s.met = true; return; }
        for (var t = next; t <= n; t += GAP.STEP) if (!free(s, t)) { s.met = true; if (n > next && free(s, next)) s.held = 'no way there'; return; }      // …and nobody jumps over him
        s.t = n; more = true;
      });
    }
    // …AND THE MEN TO THE FRONT OF THEIR ZONE: who attacks starts from its edge, not from 130 m behind it. The zone stays where it is; nobody nearer to an enemy than `CLEAR`
    side.forEach(function (s) {
      s.up = 0; if (!s.t || s.home) return;
      var foes = [].concat.apply([], s.pairs.map(function (p) { var o = p.a === s ? p.b : p.a, t = o.f ? o.t + (o.up || 0) : 0; return o.men.map(function (u) { return [u.pos.x + (t ? o.f[0] * t : 0), u.pos.z + (t ? o.f[1] * t : 0)]; }); }));
      for (var e = GAP.PAD - GAP.AHEAD; e >= GAP.STEP; e -= GAP.STEP) {
        var X = s.f[0] * (s.t + e), Z = s.f[1] * (s.t + e);
        if (s.walk(s.t + e) && !s.men.some(function (u) { return foes.some(function (q) { return hy(q[0] - u.pos.x - X, q[1] - u.pos.z - Z) < GAP.CLEAR; }); })) { s.up = e; return; }
      }
    });
    said.moved = [0]; said.up = [0]; side.forEach(function (s) { said.moved[s.T] = s.t; said.up[s.T] = s.up; });
    var K = pairs.reduce(function (m, p) { p.now = apart(at(p.a, p.a.t), at(p.b, p.b.t)); return !m || p.now < m.now ? p : m; }, null); said.now = K.now; said.want = K.want || said.want; said.see = K.see;
    var held = side.filter(function (s) { return s.held || (!s.go && s.stop); })[0]; if (held && (!side.some(function (s) { return s.t; }) || said.now > said.want * 1.15)) said.why = held.held || held.stop;
    // WHAT LIES BEHIND HIS LINE IS HIS: the enemy's empty objectives he starts on or beyond, and those nobody owns that are nearer to him; or half his men walk back for them
    said.passed = [];
    var to = function (s, v) { return s.men.reduce(function (m, u) { return Math.min(m, hy(u.pos.x + (s.f ? s.f[0] * (s.t + s.up) : 0) - v.x, u.pos.z + (s.f ? s.f[1] * (s.t + s.up) : 0) - v.z)); }, Infinity); };
    side.forEach(function (s) {
      if (!s.t) return;
      var line = s.men.reduce(function (m, u) { return Math.max(m, s.along(u.pos)); }, -Infinity) + s.t + s.up + GAP.STEP;
      (g.victoryPoints || []).forEach(function (v) { if (s.along(v) <= line && (v.owner > 0 ? s.empty.indexOf(v) >= 0 : !s.near(v) && s.pairs.every(function (p) { return to(s, v) < to(p.a === s ? p.b : p.a, v); }))) said.passed.push({ v: v, T: s.T, was: v.owner || 0 }); });
    });
    if (side.some(function (s) { return s.t; })) said.go = side; else if (!said.why) said.why = 'near enough';
    return said;
  };
  D.forward = function (g) {
    D.gapSaid = null;
    if (g.gap122 !== true || g.mission122 || g.campaign) return null;
    var said = D.gapSaid = D.gapPlan(g), side = said.go; if (!side) return said;
    delete said.go; said.left = 0; said.zone = []; said.cover = []; side.forEach(function (s) { said.cover[s.T] = inCover(g, s.T); });
    // his from the first second: owner, flag and bar, as `_prepareDefence` gives a defence its own (main, 26 Dec)
    said.passed.forEach(function (o) { var v = o.v; v.owner = o.T; v.capTeam = 0; v.cap = 0; v._contested = false; v._startOwner = 0; v._rear122 = o.T; if (g._vpApplyColors) { g._vpApplyColors(v); g._vpUpdateVisual(v); } });
    said.passed = said.passed.map(function (o) { return (o.v.name || o.v.label || '?') + (o.was ? '*' : ''); });      // * was the enemy's
    side.forEach(function (s) {
      if (!s.t) return;
      var X = s.f[0] * (s.t + s.up), Z = s.f[1] * (s.t + s.up), items = s.SQ.map(function (q) { return { sq: q.sq, x: q.x + X, z: q.z + Z, o: s.home ? { free: true, out: true, posture: 'defend', dig: true } : { free: true, out: true } }; });
      D.placeMany(g, items);
      items.forEach(function (it) { if (it.why && !laid(g, it)) said.left++; });
      s.men.forEach(function (u) { if (u.embarkedIn && u.embarkedIn.pos) u.pos.copy(u.embarkedIn.pos); });
      s.solo.forEach(function (u) {
        var c = nearCell(g, D.openGround(g), u, u.pos.x + X, u.pos.z + Z, occupiedCells(g, new Set([u])), null, 9); if (c) putMan(g, u, cellCenter(c.x), cellCenter(c.z), 0, u.face); else said.left++;
      });
      s.items = items; seekGround(g, s.T, items, s.e[0], s.e[1], shifted(s.box, s.f[0] * s.t, s.f[1] * s.t));
      said.zone[s.T] = shifted(s.box, s.f[0] * s.t, s.f[1] * s.t);
    });
    for (var turn = 0; turn < 2; turn++) { said.seen = 0; side.forEach(function (s) { if (s.t) said.seen += outOfSight(g, s.T, s.items, s.e[0], s.e[1]); }); if (!said.seen) break; }      // (twice: where both come, the second has moved since)
    side.forEach(function (s) { if (!s.t) return; if (s.items.some(function (it) { return it.hid; })) seekGround(g, s.T, s.items, s.e[0], s.e[1], shifted(s.box, s.f[0] * s.t, s.f[1] * s.t), true); if (!s.home && !(g.autoOpen122 === true && s.T === g.playerTeam)) digLine(g, s.T, said.cover[s.T], s.e[0], s.e[1]); });
    // the zone is the box the rule reckoned with, and no man of his is outside it
    side.forEach(function (s) { if (s.cut) said.zone[s.T] = shifted(s.box, s.t ? s.f[0] * s.t : 0, s.t ? s.f[1] * s.t : 0); if (s.home && s.t) { said.home = s.home.name || s.home.label || '?'; s.men.forEach(function (u) { if (u.alive && !u.embarkedIn && !isHull(u) && u._strSpot == null && !u.garrison && !u.dugin && !u.def.towed) D.digMan(g, u); if (!isHull(u)) { u.posture = 'defend'; u.hold = true; u.anchor.copy(u.pos); } }); } });
    side.forEach(function (s) {
      var z = said.zone[s.T], L = HALF - 3; if (!z) return;
      s.men.forEach(function (u) { if (!u.alive) return; z.x0 = Math.min(z.x0, u.pos.x - 4); z.x1 = Math.max(z.x1, u.pos.x + 4); z.z0 = Math.min(z.z0, u.pos.z - 4); z.z1 = Math.max(z.z1, u.pos.z + 4); });
      said.zone[s.T] = [{ x0: cl(z.x0, -L, L), x1: cl(z.x1, -L, L), z0: cl(z.z0, -L, L), z1: cl(z.z1, -L, L), prep: g._defendingSide ? !!g._defendingSide(s.T) : false }];
    });
    return said;
  };
  /** NOBODY IN SIGHT OF A TANK GUN AT THE FIRST SECOND (main, 26 Dec). How many of these men, stood on these spots, an enemy tank has in plain sight within its reach; for a tank also whether it sees any enemy itself. */
  function inGunSight(g, T, spots) {
    var foe = g.units.filter(function (u) { return u.alive && !u.embarkedIn && u.team > 0 && areHostile(T, u.team); }), guns = foe.filter(isTank), n = 0;
    if (!g._hasLOSCalc || (!guns.length && !spots.some(function (p) { return isTank(p.u); }))) return 0;
    spots.forEach(function (p) {
      var u = p.u, x = u.pos.x, y = u.pos.y, z = u.pos.z, L = u.lvl; if (u.embarkedIn) return;
      u.pos.x = p.x; u.pos.z = p.z; u.pos.y = g.groundYAt(p.x, p.z, 0); u.lvl = 0;
      try {
        var sees = function (a, b) { return hy(a.pos.x - b.pos.x, a.pos.z - b.pos.z) <= Math.max(a.def.rng || a.def.range || 0, GAP.GUN) && g._hasLOSCalc(a, b); };
        if (guns.some(function (t) { return sees(t, u); }) || (isTank(u) && foe.some(function (e) { return sees(u, e); }))) n++;
      } finally { u.pos.x = x; u.pos.y = y; u.pos.z = z; u.lvl = L; }
    });
    return n;
  }
  D.inGunSight = inGunSight;
  function isTank(u) { return u.def.kind === 'tank'; }
  /** Squads just laid that stand in such a sight: each to the nearest place round it, never nearer to the enemy, where fewer or none of them do; and further back if there is none. Returns how many men are left in sight. */
  function outOfSight(g, T, items, fx, fz) {
    var left = 0;
    items.forEach(function (it) {
      var at = it.sq._at122; if (!menOf(it.sq).length || menOf(it.sq).some(function (u) { return u._strSpot != null || u.garrison || u.dugin; })) return;
      var now = menOf(it.sq).map(function (u) { return { u: u, x: u.pos.x, z: u.pos.z }; }), bn = inGunSight(g, T, now), best = null, x0 = at ? at.x : it.x, z0 = at ? at.z : it.z; if (!bn) return;
      var ask = function (x, z) {
        if (it.r) { x = cl(x, it.r.x0 + 2, it.r.x1 - 2); z = cl(z, it.r.z0 + 2, it.r.z1 - 2); }
        if ((x - x0) * fx + (z - z0) * fz > 1.5) return;
        var o = {}; for (var k in it.o) o[k] = it.o[k];
        var q = D.plot(g, [{ sq: it.sq, x: x, z: z, o: o }])[0]; if (q.why || q.spots.some(function (p) { return p.seat; })) return;
        var n = inGunSight(g, T, q.spots); if (n < bn) { bn = n; best = { x: x, z: z }; }
      };
      for (var k = 1; k <= 60 && bn; k++) { var a = k * 2.4, R = 3.4 * Math.sqrt(k); ask(x0 + Math.cos(a) * R, z0 + Math.sin(a) * R); }
      for (var b = 27; b <= GAP.BACK && bn; b += 9) [0, -14, 14, -28, 28].forEach(function (l) { if (bn) ask(x0 - fx * b - fz * l, z0 - fz * b + fx * l); });
      if (best) { var s = { sq: it.sq, x: best.x, z: best.z, o: it.o, r: it.r }; D.placeMany(g, [s]); }
      it.hid = bn + 1; left += bn;
    });
    return left;
  }
  /** Reeds, swamp and fords, where a man makes a third of his pace. At Purple Heart Lane the rule had laid the whole attack in the flood beside the causeway: a hundred and twenty metres in eleven minutes. */
  function bogged(g, x, z) { var d = typeof TYPE_DEF !== 'undefined' && TYPE_DEF[g.terrain.typeAt(worldToCell(x), worldToCell(z))]; return !!d && d.speed > 0 && (d.speed <= GAP.SLOW || d === TYPE_DEF[TYPE.ford]); }
  /** Where a man has something before him, every third cell of a box, and for each such place how much of it lies round him: one asking for all squads of a side. */
  function coverField(g, u, r, fx, fz) {
    var n = 3, x0 = Math.max(2, worldToCell(r.x0) + 1), x1 = Math.min(GRID - 3, worldToCell(r.x1) - 1), z0 = Math.max(2, worldToCell(r.z0) + 1), z1 = Math.min(GRID - 3, worldToCell(r.z1) - 1), O = D.openGround(g), L = [], W, H, F, x, z, i, k;
    while (((x1 - x0) / n | 0) * ((z1 - z0) / n | 0) > 2600) n++;
    W = ((x1 - x0) / n | 0) + 1; H = ((z1 - z0) / n | 0) + 1; if (W < 1 || H < 1) return L; F = new Float32Array(W * H);
    for (z = 0; z < H; z++) for (x = 0; x < W; x++) { var cx = x0 + x * n, cz = z0 + z * n, X = cellCenter(cx), Z = cellCenter(cz); F[z * W + x] = !standable(O, cz * GRID + cx, null) ? 0 : bogged(g, X, Z) ? -1 : coverOf(u, X, Z, fx, fz) >= 0.3 ? 1 : 0; }
    for (z = 0; z < H; z++) for (x = 0; x < W; x++) { var s = 0; for (i = -1; i <= 1; i++) for (k = -1; k <= 1; k++) if (x + k >= 0 && x + k < W && z + i >= 0 && z + i < H) s += F[(z + i) * W + x + k]; if (s > 0) L.push([cellCenter(x0 + x * n), cellCenter(z0 + z * n), s / 9]); }
    return L;
  }
  /** EACH SQUAD TO THE BEST GROUND NEAR ITS PLACE: a hedge, a wood's edge, a bank within sixty metres behind or beside, a hundred and forty along the line, or the best eight of the ground within 240 m, never further forward: where the
   *  most of its men have something before them and the fewest stand in a swamp. (Rows laid by the rule stood in the open beside the cover the map's author had used: at the Merville Battery 4 of 48 in cover against his 11.) A place is worth it
   *  for two men and more; squads keep their distance. `quiet` = only those just taken out of a tank gun's sight, and only to places as well hidden. */
  function seekGround(g, T, items, fx, fz, box, quiet) {
    var S = items.filter(function (it) { return menOf(it.sq).length && !menOf(it.sq).some(function (u) { return u._strSpot != null || u.garrison || isHull(u); }); }), at = new Map(), F = null, one = null;
    S.forEach(function (it) { at.set(it, D.centre([it.sq])); });
    S.forEach(function (it) {
      if (quiet && !it.hid) return;
      var c = at.get(it), men = menOf(it.sq).filter(function (u) { return !!u._coverValueCalc; }); if (!men.length || !c) return;
      var worth = function (P) { return P.reduce(function (n, p) { return n + (coverOf(p.u, p.x, p.z, fx, fz) >= 0.3 ? 1 : 0) - (bogged(g, p.x, p.z) ? 1 : 0); }, 0); };
      var bs = worth(men.map(function (u) { return { u: u, x: u.pos.x, z: u.pos.z }; })) + 1.5, best = null; if (bs - 1.5 >= men.length * 0.8) return;
      var L = []; GAP.NEARBY.forEach(function (ring) { for (var k = 0; k < ring[1]; k++) { var a = (k + (ring[1] % 4) / 8) / ring[1] * 6.2832; L.push([Math.cos(a) * ring[0], Math.sin(a) * ring[0], ring[0]]); } });
      GAP.ASIDE.forEach(function (l) { [0, 6, 13].forEach(function (b) { [l, -l].forEach(function (m) { L.push([-fz * m - fx * b, fx * m - fz * b, l + b * 0.5]); }); }); });
      if (box) {
        if (!F) { one = men[0]; F = coverField(g, one, box, fx, fz); }
        var far = []; F.forEach(function (p) { var dx = p[0] - c.x, dz = p[1] - c.z, d = hy(dx, dz), f = dx * fx + dz * fz; if (d > 14 && d <= GAP.WIDE && f <= 1.5) { var e = Math.min(d, 22 + d * 0.5) + Math.max(0, -f) * 0.5, v = p[2] * men.length - e * 0.06; if (v > bs) far.push([dx, dz, e, v]); } });
        far.sort(function (a, b) { return b[3] - a[3]; }); L = L.concat(far.slice(0, GAP.FIELD));
      }
      L.forEach(function (q) {
        var x = c.x + q[0], z = c.z + q[1];
        if (q[0] * fx + q[1] * fz > 1.5 || (it.r && (x < it.r.x0 + 2 || x > it.r.x1 - 2 || z < it.r.z0 + 2 || z > it.r.z1 - 2))) return;
        if (S.some(function (o) { var w = at.get(o); return o !== it && w && hy(w.x - x, w.z - z) < 9 && hy(w.x - x, w.z - z) < hy(w.x - c.x, w.z - c.z); })) return;
        var o = {}; for (var i in it.o) o[i] = it.o[i];
        var P = D.plot(g, [{ sq: it.sq, x: x, z: z, o: o }])[0]; if (P.why || P.spots.some(function (p) { return p.seat; })) return;
        var s = worth(P.spots) - q[2] * 0.06; if (s > bs && (!quiet || inGunSight(g, T, P.spots) <= it.hid - 1)) { bs = s; best = { x: x, z: z }; }
      });
      if (!best) return;
      var o = {}; for (var i in it.o) o[i] = it.o[i];
      if (D.placeMany(g, [{ sq: it.sq, x: best.x, z: best.z, o: o }])) at.set(it, best);
    });
  }
  /** A START LINE IN THE OPEN IS A LINE OF SCRAPES: where the ground the rule came to gives fewer men something to lie behind than the map's author had given them, those who lie in the open have dug, the foremost squads first, until as many are
   *  covered. The first order takes a man out of his hole, as it does with every man. */
  function digLine(g, T, want, fx, fz) {
    var n = inCover(g, T), dug = 0; if (!(n < want - 2)) return 0;
    var L = g.squads.filter(function (q) { return D.sideOf(q) === T && menOf(q).length; }).map(function (q) { var c = D.centre([q]); return { q: q, d: c.x * fx + c.z * fz }; }).sort(function (a, b) { return b.d - a.d; });
    L.some(function (o) {
      menOf(o.q).forEach(function (u) { if (n >= want || isHull(u) || u.def.towed || u.embarkedIn || covered(u) || u.lvl > 0 || bogged(g, u.pos.x, u.pos.z)) return; var p = u.posture, h = u.hold; if (D.digMan(g, u)) { u.posture = p; u.hold = h; n++; dug++; } });
      return n >= want;
    });
    return dug;
  }
  /** A squad that had no room at its place: the nearest round it that has. */
  function laid(g, it) {
    for (var k = 1; k < 90; k++) { var a = k * 2.4, R = 2.6 * Math.sqrt(k), r = it.r, x = it.x + Math.cos(a) * R, z = it.z + Math.sin(a) * R; if (r) { x = cl(x, r.x0 + 2, r.x1 - 2); z = cl(z, r.z0 + 2, r.z1 - 2); } if (D.placeMany(g, [{ sq: it.sq, x: x, z: z, o: it.o }])) return true; }
    return false;
  }
  D.begin = function (g, o) {
    o = o || {};
    var T = g.playerTeam, M = M122(), t;
    if (!g.units.some(function (u) { return u.alive && u.team === T; })) { if (o.onBegin) o.onBegin(); return false; }
    if (g.mission122 && M && M.autoDeploy) for (t = 1; t <= 2; t++) if (t !== T && areHostile(T, t) && g.units.some(function (u) { return u.alive && u.team === t; })) { try { M.autoDeploy(g, t); if (g.autoOpen122 === true) tidy(g, t); } catch (e) { console.warn('[Deploy122] the enemy’s deployment failed:', e); } }
    if (g.gap122 === true) { try { D.forward(g); } catch (e) { console.warn('[Deploy122] bringing the sides forward:', e); } } else D.gapSaid = null;
    var rects = D.groundOf(g, T, o.reason), box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    rects.forEach(function (r) { box.x0 = Math.min(box.x0, r.x0); box.x1 = Math.max(box.x1, r.x1); box.z0 = Math.min(box.z0, r.z0); box.z1 = Math.max(box.z1, r.z1); });
    g.deployment = { team: T, zone: box, rects: rects, title: 'Deployment', sub: '', d122: true, onBegin: o.onBegin || null };
    g.battleActive = false; g.select([], false);
    if (g.autoOpen122 !== true && D.opensLaid(g) && !(o.reason === 'restart' && D.keptFor(g))) { try { D.auto(g, T); } catch (e) { console.warn('[Deploy122] laying the player’s force:', e); } }
    D.bringIn(g, T, rects); D.toWindows(g, T);
    openView(g, 'phase', { rects: rects, say: 'Drag a squad or a whole group to its place; on a house it goes to the windows. Then draw its order with a big arrow.' });
    frameOn(g, D.centre(g.squads.filter(function (s) { return D.sideOf(s) === T; })) || { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 }, T);
    D.fog(g);
    if (o.reason === 'restart' && D.keptFor(g)) doLast();
    else if (g.autoOpen122 === true) { openPlaced(); frameOn(g, D.centre(g.squads.filter(function (s) { return D.sideOf(s) === T; })) || { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 }, T); D.fog(g); paint(); }
    return true;
  };
  /** The same table during a battle: it pauses, and goes on when it is closed. */
  D.openPlan = function (g) { if (V || g.mode !== 'play' || g.fpv || g.battleOver || g.deployment) return false; var was = g.paused; g.paused = true; openView(g, 'battle', { say: 'Choose a group and draw its order. The battle waits.' }); V.wasPaused = was; return true; };
  D.closePlan = function () { if (!V || V.mode !== 'battle') return; var g = V.g, was = V.wasPaused; closeView(); g.paused = was; };
  /** `Game._updateFoW` while the phase is open: the enemy has deployed and nobody has seen him. */
  D.fog = function (g) {
    var pt = g.playerTeam;
    for (var i = 0; i < g.units.length; i++) {
      var u = g.units[i];
      if (u.embarkedIn) continue;
      if (u.mesh) u.mesh.visible = true;
      if (u.team === pt || u.team === 0 || !u.alive) continue;
      u._fowSeen = false;
      if (u.hpGroup) u.hpGroup.visible = false;
      if (u.ring) u.ring.visible = false;
    }
  };
  /** `Game.endDeployment` asks first: false keeps the phase open. A squad the player put down with a standing order —
   *  Defend, Ambush, Hold fire — is his and keeps it (`D.post`, `D.posts`): Auto does not march it off. */
  D.closing = function (g, d) {
    var rects = (V && V.mode === 'phase' && V.rects) || (d && d.rects) || null;
    if (V && V.mode === 'phase') { if (V.drag) endDrag(null, false); closeView(true); }
    var pt = g.playerTeam; g.posts122 = null;
    g.squads.forEach(function (s) { if (D.sideOf(s) === pt && s._byHand122 && s._stance122 && !s._arr122) D.post(g, s); });
    g.select([], false);
    D.keep(g, rects);
    return true;
  };
  /** `Game.endDeployment` has closed the phase: the battle is the caller's to start. */
  D.ended = function (g, d) { if (d && d.onBegin) d.onBegin(); };

  /** Boot: the phase after the battle setup (TOE's `BattleSetup.onFinish`), only while `game.deploy122` is on — the hook
   *  reads as unset otherwise, because the setup organises its forces differently when somebody holds it. */
  D.install = function () {
    var BS = window.BattleSetup, own = null;
    if (!BS || D._installed) return false;
    D._installed = true;
    var GP = window.game.constructor.prototype, ov = GP._updateOrderVis;
    var btn = document.createElement('button'), at = document.getElementById('btnTac'), shown = null;
    btn.id = 'btnPlan122'; btn.className = 'btn'; btn.textContent = 'Plan'; btn.title = 'Plan (Shift+P): the battle waits while you draw big arrow orders for your groups'; btn.style.display = 'none';
    btn.addEventListener('click', function () { btn.blur(); var g = window.game; if (V && V.mode === 'battle') D.closePlan(); else if (!D.openPlan(g) && g.ui) g.ui.toast('The plan opens in a battle'); });
    if (at && at.parentNode) at.parentNode.insertBefore(btn, at.nextSibling);
    window.addEventListener('keydown', function (e) {
      var g = window.game, t = e.target; if (e.code !== 'KeyP' || !e.shiftKey || !g || g.deploy122 !== true || g.fpv || (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (V && V.mode === 'battle') D.closePlan(); else if (!D.openPlan(g)) return;
      e.stopImmediatePropagation(); e.preventDefault();
    }, true);
    var tt = GP.toggleTac; if (tt) GP.toggleTac = function () { var r = tt.apply(this, arguments); D.countersChosen(this.tacView); return r; };   // the button and Shift+T are its only callers: his own choice
    GP._updateOrderVis = function () {
      var r = ov.apply(this, arguments), on = this.deploy122 === true && this.mode === 'play' && !this.deployment;      // (a campaign battle too: Shift+P opened it there, the button was missing)
      if (on !== shown) { shown = on; btn.style.display = on ? '' : 'none'; }
      if (V || this.plan122 || Art.dirty || (Art.mesh && Art.mesh.visible)) D.frame(this);
      return r;
    };
    var phase = function (state, proceed) {
      proceed({ paused: true });
      D.begin(state.game, { reason: state.reason, onBegin: function () { proceed(); } });
    };
    try {
      Object.defineProperty(BS, 'onFinish', { configurable: true, enumerable: true,
        get: function () { return own || (window.game && window.game.deploy122 === true ? phase : null); }, set: function (f) { own = f || null; } });
    } catch (e) { return false; }
    return true;
  };
})();
