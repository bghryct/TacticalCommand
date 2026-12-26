/* Round 122 — BUILDINGS (`window.Buildings122`): the houses of the field as things you can name, fill and fight for.
 *
 *   Buildings122.buildingAt(x, z, tol)  -> null | the house at world (x, z), or within `tol` cells of it (default 0)
 *   Buildings122.seat(game, sq, x, z, { lvl, face, prep })  -> how many of the squad's men were put at its windows
 *   Buildings122.unseat(game, sq)       -> gives the claims back (call it before you put the squad in the open)
 *   Buildings122.inRect(rect)           -> every house whose middle is in the world rect {x0, z0, x1, z1}
 *   Buildings122.men(game, b, team)     -> the men of `team` (any side without it) standing in house `b`
 *
 * A HOUSE (`buildingAt`) is `{ id, cx, cz, floors, mat, name, w, d, windows: {n, e, s, w}, doors: {n, e, s, w},
 * spots, spotsBy, cells, x0, z0, x1, z1, ruin }`:
 *   id       `Game._houseId119`: connected roofed columns of one `bid`, party walls between houses of a block
 *   cx, cz   its middle, world units; x0..z1 its plan, world units; w, d in CELLS (a cell is 6 m)
 *   floors   storeys that have a floor to stand on; mat 'wood' | 'plank' | 'brick' | 'stone' | 'concrete'
 *   windows  openings a man can fire from on each side (two to a window edge at true scale), every storey
 *   spots    how many men it seats, each at an opening of his own; spotsBy: the same by storey
 * The two maps with the old one-piece houses (Village, Ruined Town) answer too: `prop` is that house.
 *
 * SEATING. Each man gets a real opening: he stands a metre inside the wall at one window of the pair, facing out, on
 * the claim the rest of the game already respects (`_strSpot`: formation, close-up and the window shuffle leave him
 * alone). Which one, when `lvl` is -1 or missing, by weapon (`PREF`): a machine gun on the first or second floor at a
 * corner with the longest view; a sniper high; rockets and sub-machine guns on the ground floor, by the doors;
 * riflemen spread over the floors, most of them on the side of `face`, a few on the flanks and one at the back. With
 * a `lvl` every man goes to that floor while it has an opening, then to the nearest floor that has. `face` is the
 * game's angle (atan2(dx, dz)); without it, toward the enemy. No randomness: the same call gives the same places.
 */
(function () {
  'use strict';
  var EDGE_D = [[0, -1], [1, 0], [0, 1], [-1, 0]], SIDE = 'nesw';       // N, E, S, W, as Structures' edges
  var NOT_FOOT = { mortar: 1, artillery: 1, atgun: 1 };
  var B = window.Buildings122 = {
    /** What a storey is worth to a weapon (`_udRole119`), added to the view. */
    PREF: {
      mg: [0.5, 1.6, 1.1, 0.4], sniper: [0, 0.9, 1.6, 1.8], at: [1.7, 0.9, 0, -0.4],
      close: [1.5, 0.4, 0, -0.3], rifle: [0.7, 0.8, 0.6, 0.2],
    },
    ORDER: { mg: 0, sniper: 1, at: 2, close: 3, rifle: 4 },
    IN: 0.26,          // u (1 m): how far inside the wall a man stands at his window
    PER_CELL: 2,       // men to a six-metre room
    VIEW_R: [7, 14, 26],   // u: how far out a window's view is looked at (28, 56, 104 m)
    SHARE: { front: 0.62, flank: 0.14, rear: 0.1 },   // how a squad is spread round a house

    game: function () { return window.game; },

    /** Is this column a room of a house: something over it, a floor or a roof, at any height? (`_roofed117` asks the
     *  highest FLOOR's roof, and a stairwell has no floors: one column in six of a town house was the open street to it.) */
    _roofed: function (g, x, z) { return g.structures.overhead122(x, z, 0) || (g.shell122 === true && g.structures.in122(x, z)); },
    /* A HOUSE IS THE BUILDING (`game.shell122`). `_floodHouses119` numbers the columns with something over them, so a town
     * that has burnt is not a town: of Cologne's 40,121 built ground-floor cells 17,329 have nothing over them, its 7,850
     * buildings were 9,238 "houses" of two cells, and the man at a shell's window fired into his own wall. Here one number
     * per connected run of a building's own columns (`bid`), roofed or not, and a flag for the cells of every building with
     * STAND of its outer walls on the ground floor still up (`Structures.in122`). A column with no `bid` counts when
     * something is over it, as before. `wallFell` looks again at a building that loses a wall. */
    STAND: 0.2,
    flood: function (g, S) {
      var N = GRID, N2 = N * N, hid = new Int32Array(N2), inb = new Uint8Array(N2), q = new Int32Array(N2), H = [null], bid = S.bid, mask = S.mask;
      var is = function (i) { return mask[i] && (bid[i] || S.overhead122(i % N, (i / N) | 0, 0)); };
      for (var i0 = 0; i0 < N2; i0++) {
        if (hid[i0] || !is(i0)) continue;
        var b0 = bid[i0], id = H.length, h = 0, t = 0; hid[i0] = id; q[t++] = i0;
        while (h < t) {
          var i = q[h++], x = i % N;
          for (var k = 0; k < 4; k++) {
            var j = k === 0 ? (x + 1 < N ? i + 1 : -1) : k === 1 ? (x > 0 ? i - 1 : -1) : k === 2 ? i + N : i - N;
            if (j < 0 || j >= N2 || hid[j] || bid[j] !== b0 || !is(j)) continue;
            hid[j] = id; q[t++] = j;
          }
        }
        H.push({ bid: b0, cells: Array.prototype.slice.call(q, 0, t) });
      }
      S._in122 = inb; S._b122 = H; S._hid119 = hid;
      for (var n = 1; n < H.length; n++) this._stand(S, n);
      return hid;
    },
    /** How much of building `n`'s outer wall stands on the ground floor, and with it whether its cells are inside. */
    _stand: function (S, n) {
      var h = S._b122[n], N = GRID, hid = S._hid119, all = 0, up = 0, RUB = window.Structures.K_RUBBLE; if (!h) return;
      for (var c = 0; c < h.cells.length; c++) {
        var i = h.cells[c], x = i % N, z = (i / N) | 0;
        for (var e = 0; e < 4; e++) {
          var a = x + EDGE_D[e][0], d = z + EDGE_D[e][1];
          if (inGrid(a, d) && hid[d * N + a] === n) continue;
          all++; if (S.wallMat(x, z, 0, e) && S.wallKind(x, z, 0, e) !== RUB) up++;
        }
      }
      h.up = all ? up / all : 0;
      var on = h.bid && h.up >= this.STAND ? 1 : 0;
      for (c = 0; c < h.cells.length; c++) S._in122[h.cells[c]] = on;
    },
    /** A wall has gone (`Game._structurePieceDestroyed`): the buildings on both sides of it. */
    wallFell: function (g, x, z, e) {
      var S = g.structures; if (!S._b122 || !S._hid119 || S._hid119Sh !== true) return;
      var a = x + EDGE_D[e][0], d = z + EDGE_D[e][1], p = inGrid(x, z) ? S._hid119[z * GRID + x] : 0, q = inGrid(a, d) ? S._hid119[d * GRID + a] : 0;
      if (p) this._stand(S, p); if (q && q !== p) this._stand(S, q);
    },
    /** Which house: `_houseId119`, and for a stairwell the house it stands in (the neighbour of the same `bid`). */
    _hid: function (g, x, z) {
      var S = g.structures; if (!inGrid(x, z)) return 0;
      var id = g._houseId119(x, z); if (id || !S.has(x, z) || !S.overhead122(x, z, 0)) return id;
      var b = S.bid ? S.bid[z * GRID + x] : 0;
      for (var e = 0; e < 4; e++) { var a = x + EDGE_D[e][0], c = z + EDGE_D[e][1]; if (inGrid(a, c) && (S.bid ? S.bid[c * GRID + a] : 0) === b) { id = g._houseId119(a, c); if (id) return id; } }
      return 0;
    },
    /** Is he in house `id`, on any storey or on its stairs? */
    inHouse: function (g, u, id) { return !!id && !u.def.vehicle && this._hid(g, worldToCell(u.pos.x), worldToCell(u.pos.z)) === id; },

    // ---- which house --------------------------------------------------------
    buildingAt: function (x, z, tol) {
      var g = this.game(), S = g && g.structures, gx = worldToCell(x), gz = worldToCell(z);
      if (!g || !inGrid(gx, gz)) return null;
      var r = tol | 0, best = null, bd = Infinity;
      for (var dz = -r; dz <= r; dz++) for (var dx = -r; dx <= r; dx++) {
        var cx = gx + dx, cz = gz + dz;
        if (!inGrid(cx, cz)) continue;
        var d = hyp(cellCenter(cx) - x, cellCenter(cz) - z);
        if (d >= bd) continue;
        if (S && S.any && S.has(cx, cz) && this._hid(g, cx, cz)) { bd = d; best = { x: cx, z: cz }; }
        else if (g.obstacles && g.obstacles.buildingAt && g.obstacles.buildingAt(cx, cz)) { bd = d; best = { prop: g.obstacles.buildingAt(cx, cz) }; }
      }
      if (!best) return null;
      return best.prop ? this._prop(g, best.prop) : this._house(g, best.x, best.z);
    },
    /** The old one-piece house (`Obstacles`' garrison): the same record, `prop` set. */
    _prop: function (g, o) {
      var fl = o.floorsLeft != null ? o.floorsLeft : 1, slots = (o.slots || []).filter(function (s) { return s.floor < fl; });
      var by = [], w = { n: 0, e: 0, s: 0, w: 0 }, cx = cellCenter(o.gx), cz = cellCenter(o.gz);
      for (var i = 0; i < slots.length; i++) {
        by[slots[i].floor] = (by[slots[i].floor] || 0) + 1;
        var a = slots[i].face, fx = Math.sin(a), fz = Math.cos(a);
        w[Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 'e' : 'w') : (fz > 0 ? 's' : 'n')]++;
      }
      return { id: 'p' + (o.gz * GRID + o.gx), prop: o, cx: cx, cz: cz, floors: fl, mat: 'brick', name: 'House', w: 1, d: 1, windows: w,
        doors: { n: 0, e: 0, s: 1, w: 0 }, spots: slots.length, spotsBy: by, cells: [{ x: o.gx, z: o.gz }],
        x0: cx - TILE / 2, z0: cz - TILE / 2, x1: cx + TILE / 2, z1: cz + TILE / 2, ruin: false };
    },
    /** Does the surface `e` of (x, z, L) look out of the house: no room of any house across it at that storey? */
    _out: function (g, S, x, z, L, e) {
      var nx = x + EDGE_D[e][0], nz = z + EDGE_D[e][1];
      if (!inGrid(nx, nz) || !S.has(nx, nz)) return true;
      return !(S.overhead122(nx, nz, L) || (g.shell122 === true && S.in122(nx, nz)));
    },
    _house: function (g, x, z) {
      var S = g.structures, id = this._hid(g, x, z), K = window.Structures;
      var st = [[x, z]], seen = new Set([z * GRID + x]), cells = [], mats = {}, top = 0;
      var x0 = x, x1 = x, z0 = z, z1 = z, ax = 0, az = 0;
      while (st.length && cells.length < 900) {
        var c = st.pop(), cx = c[0], cz = c[1];
        cells.push({ x: cx, z: cz }); ax += cx; az += cz;
        if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cz < z0) z0 = cz; if (cz > z1) z1 = cz;
        top = Math.max(top, S.topLevel(cx, cz));
        for (var e = 0; e < 4; e++) {
          var m = S.wallMat(cx, cz, 0, e); if (m && this._out(g, S, cx, cz, 0, e)) mats[m] = (mats[m] || 0) + 1;
          var nx = cx + EDGE_D[e][0], nz = cz + EDGE_D[e][1], i = nz * GRID + nx;
          if (inGrid(nx, nz) && !seen.has(i) && this._hid(g, nx, nz) === id) { seen.add(i); st.push([nx, nz]); }
        }
      }
      var bm = 0; for (var k in mats) if (!bm || mats[k] > mats[bm]) bm = +k;
      var M = K.MATS[bm] || K.MATS[K.M_BRICK];
      var b = { id: id, gx: x, gz: z, cx: cellCenter(ax / cells.length), cz: cellCenter(az / cells.length), floors: top + 1, mat: M.id, name: M.name,
        w: x1 - x0 + 1, d: z1 - z0 + 1, windows: { n: 0, e: 0, s: 0, w: 0 }, doors: { n: 0, e: 0, s: 0, w: 0 }, spots: 0, spotsBy: [], cells: cells,
        x0: cellCenter(x0) - TILE / 2, z0: cellCenter(z0) - TILE / 2, x1: cellCenter(x1) + TILE / 2, z1: cellCenter(z1) + TILE / 2, ruin: false };
      var P = this._spots(g, b), rub = 0, walls = 0, per = {};
      for (var q = 0; q < P.length; q++) {
        var p = P[q];
        if (p.kind === 'door') b.doors[SIDE[p.e]]++; else b.windows[SIDE[p.e]]++;
        var ck = p.L * 1e6 + p.key % (GRID * GRID); per[p.key] = (per[p.key] || 0) + 1;
        if (per[p.key] <= this.PER_CELL) { b.spots++; b.spotsBy[p.L] = (b.spotsBy[p.L] || 0) + 1; }
      }
      for (var j = 0; j < cells.length; j++) for (var e2 = 0; e2 < 4; e2++) {
        if (!this._out(g, S, cells[j].x, cells[j].z, 0, e2)) continue;
        walls++; if (!S.wallMat(cells[j].x, cells[j].z, 0, e2) || S.wallKind(cells[j].x, cells[j].z, 0, e2) === K.K_RUBBLE) rub++;
      }
      b.ruin = walls > 0 && rub / walls > 0.4;
      return b;
    },
    /** Every opening of house `b` a man can stand at and fire out of: {x, z, L, key (the claim), e (side), kind
     *  'window' | 'door' | 'gap', px, pz (where he stands)}. A storey no staircase serves is left out. */
    _spots: function (g, b) {
      var S = g.structures, K = window.Structures, out = [], N = GRID;
      for (var i = 0; i < b.cells.length; i++) for (var L = 0; L < K.LEVELS; L++) {
        var x = b.cells[i].x, z = b.cells[i].z;
        if (!S.standable(x, z, L) || S.featAt(x, z, L) || (L > 0 && !S.floorMat(x, z, L))) continue;
        if (L > 0) { var reach = g.pathfinder.levelReach(L); if (reach && !reach[z * N + x]) continue; }
        var key = (L * N + z) * N + x;
        if (S.fires.length && !g._strSpotSound(key)) continue;
        for (var e = 0; e < 4; e++) {
          if (!S.wallMat(x, z, L, e) || !this._out(g, S, x, z, L, e)) continue;
          var d = EDGE_D[e], k = S.wallKind(x, z, L, e), wx = cellCenter(x) + d[0] * TILE / 2, wz = cellCenter(z) + d[1] * TILE / 2;
          var tx = d[0] ? 0 : 1, tz = d[0] ? 1 : 0, one = k === K.K_DOOR || k === K.K_ARCH;
          var at = one ? [0] : [-0.25, 0.25], had = null;
          for (var q = 0; q < at.length; q++) {
            var ap = S.aperture(x, z, L, e, wx + tx * at[q] * TILE, wz + tz * at[q] * TILE);
            if (!ap || ap.far > TILE * 0.3) continue;
            if (had && hyp(had.x - ap.x, had.z - ap.z) < 0.2) continue;       // both askings found one opening
            had = ap;
            // beside a doorway, not in it: a pace to its side, covering it
            var side = one ? 0.3 : 0;
            var px = ap.x - d[0] * (one ? 0.4 : B.IN) + tx * side, pz = ap.z - d[1] * (one ? 0.4 : B.IN) + tz * side;
            out.push({ x: x, z: z, L: L, key: key, e: e, kind: one ? 'door' : k === K.K_WINDOW ? 'window' : 'gap', px: px, pz: pz, ox: ap.x, oz: ap.z, oy: (ap.y0 + ap.y1) / 2, y0: ap.y0 });
          }
        }
      }
      return out;
    },
    /** What this opening sees, 0..1: of a fan of five lines out of it at three distances, the share with a clear
     *  sightline to a man standing there. */
    _view: function (g, p) {
      var d = EDGE_D[p.e], n = 0, ok = 0, eye = Math.max(p.y0 + 0.06, g.groundYAt(p.px, p.pz, p.L) + EYE_H);
      for (var a = -2; a <= 2; a++) {
        var t = a * 0.42, c = Math.cos(t), s = Math.sin(t), dx = d[0] * c - d[1] * s, dz = d[1] * c + d[0] * s;
        for (var i = 0; i < this.VIEW_R.length; i++) {
          var x = p.ox + dx * this.VIEW_R[i], z = p.oz + dz * this.VIEW_R[i];
          n++;
          if (!inGrid(worldToCell(x), worldToCell(z))) break;
          if (!g.sightClear(p.px, eye, p.pz, x, g.terrain.heightAt(x, z) + MARK_H, z)) continue;
          ok++;
        }
      }
      return ok / n;
    },

    // ---- a squad into it ----------------------------------------------------
    /** Which way the house should look when nobody says: from it to the middle of the enemy. */
    _faceFoe: function (g, b, team) {
      var x = 0, z = 0, n = 0;
      for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (u.alive && !u.downed && u.team > 0 && areHostile(team, u.team)) { x += u.pos.x; z += u.pos.z; n++; } }
      return n ? Math.atan2(x / n - b.cx, z / n - b.cz) : 0;
    },
    _role: function (g, u) { return g._udRole119(u); },
    canSeat: function (u) {
      return !!(u && u.alive && !u.downed && !u.surrendered && !u.embarkedIn && !u.def.vehicle && !u.def.towed && !NOT_FOOT[u.def.kind]);
    },
    /** `sq`: a squad (its `members`) or an array of men. Returns how many were seated; the men left over (a gun crew,
     *  a mortar, more men than openings) are not touched.
     *
     *  A FACING THAT IS ASKED FOR (`o.face`) COMES FIRST: the openings on that side, then those on the sides next to it, and
     *  the best view only among them. (The view was worth more than the side, so half the squads put into Cologne's houses
     *  by hand looked on average more than a right angle away from where they were told to.) With no facing given the squad
     *  is spread round the house, most of it towards the enemy. `lastSeat` says how it came out: { house, asked, posts:
     *  { front, flank, rear } the house has, men: { front, flank, rear }, facing: false when it has no opening that way }.
     *
     *  FOR AN ORDER THAT IS WALKED (assets/houseorders122.js): `o.house` the house itself, `o.look` which way the enemy is without
     *  asking for that side, `o.only` no storey but `o.lvl`, `o.may(p)` no opening it says no to, `o.give(u, p)` sends him there instead of putting him there: true he
     *  goes, false no way to it (the next best opening, four in all), null he will not go at all. */
    lastSeat: null,
    ASKED: { front: 40, flank: 20, rear: 0 },
    seat: function (g, sq, x, z, o) {
      o = o || {};
      var b = o.house || this.buildingAt(x, z, o.tol == null ? 1 : o.tol);
      this.lastSeat = null;
      if (!b || !sq) return 0;
      var me = this, men = (sq.members || sq).filter(function (u) { return me.canSeat(u); });
      if (!men.length) return 0;
      if (b.prop) return this._seatProp(g, men, b, o);
      var face = typeof o.face === 'number' ? o.face : typeof o.look === 'number' ? o.look : this._faceFoe(g, b, men[0].team), fx = Math.sin(face), fz = Math.cos(face);
      var lvl = o.lvl == null ? -1 : o.lvl | 0, P = this._spots(g, b), used = {}, perCell = {}, mine = new Set(men); if (o.only) P = P.filter(function (q0) { return q0.L === lvl; }); if (o.may) P = P.filter(o.may);
      // the openings and rooms others already hold
      for (var i = 0; i < g.units.length; i++) {
        var q = g.units[i]; if (!q.alive || q._strSpot == null || mine.has(q)) continue;
        perCell[q._strSpot] = (perCell[q._strSpot] || 0) + 1;
        var qp = q._ccArrive && q._ccArrive.win122 ? q._ccArrive : q.pos;      // where he stands, or is sent (assets/houseorders122.js)
        for (var j = 0; j < P.length; j++) if (P[j].key === q._strSpot && hyp(P[j].px - qp.x, P[j].pz - qp.z) < 0.35) used[j] = true;
      }
      // what each opening is worth before anybody stands at it
      var twoSides = {};
      for (var a = 0; a < P.length; a++) (twoSides[P[a].key] = twoSides[P[a].key] || {})[P[a].e] = 1;
      for (var c = 0; c < P.length; c++) {
        var p = P[c], dot = EDGE_D[p.e][0] * fx + EDGE_D[p.e][1] * fz;
        p.view = this._view(g, p); p.dot = dot; p.side = dot > 0.55 ? 'front' : dot < -0.55 ? 'rear' : 'flank';
        p.corner = Object.keys(twoSides[p.key]).length > 1;
      }
      var self = this, roles = men.map(function (u, n2) { return { u: u, r: self._role(g, u), n: n2 }; });
      roles.sort(function (m, n3) { return self.ORDER[m.r] - self.ORDER[n3.r] || m.n - n3.n; });
      var have = { front: 0, flank: 0, rear: 0 }, taken = [], n = 0, asked = typeof o.face === 'number', posts = { front: 0, flank: 0, rear: 0 };
      for (var ps = 0; ps < P.length; ps++) posts[P[ps].side]++;
      for (var r = 0; r < roles.length; r++) {
        var R = roles[r].r, pref = this.PREF[R] || this.PREF.rifle, best, bs, goes = true, tries = o.give ? 4 : 1;
        do {
        best = -1; bs = -Infinity;
        for (var s = 0; s < P.length; s++) {
          var t = P[s];
          if (used[s] || (perCell[t.key] || 0) >= this.PER_CELL) continue;
          var sc = t.view * 3 + (lvl >= 0 ? -6 * Math.abs(t.L - lvl) : pref[t.L]);
          sc += t.side === 'front' ? 1.6 + t.dot * 0.6 : t.side === 'flank' ? 0.5 + t.dot * 0.5 : 0;
          sc += asked ? this.ASKED[t.side] : 1.8 * (this.SHARE[t.side] - have[t.side] / roles.length);
          if (R === 'mg') sc += (t.corner ? 1.1 : 0) + (t.side === 'front' ? 1 : 0) - (t.kind === 'door' ? 2 : 0);
          else if (R === 'close') sc += t.kind === 'door' ? 0.9 : 0;
          else if (R === 'at') sc += t.kind === 'door' ? -0.4 : 0;
          else sc -= t.kind === 'door' ? 0.7 : 0;
          sc -= (perCell[t.key] || 0) * 0.9;
          for (var w = 0; w < taken.length; w++) if (taken[w].L === t.L && taken[w].e === t.e && Math.abs(taken[w].x - t.x) + Math.abs(taken[w].z - t.z) < 3) sc -= 0.2;
          if (sc > bs) { bs = sc; best = s; }
        }
        if (best >= 0 && o.give) { goes = o.give(roles[r].u, P[best]); if (goes === false) used[best] = true; }
        } while (best >= 0 && goes === false && --tries > 0);
        if (best < 0 || !goes) continue;
        used[best] = true; perCell[P[best].key] = (perCell[P[best].key] || 0) + 1; have[P[best].side]++; taken.push(P[best]);
        if (!o.give) this._put(g, roles[r].u, P[best], o); n++;
      }
      this.lastSeat = { house: b.id, asked: asked, posts: posts, men: have, facing: !asked || posts.front > 0 };
      return n;
    },
    /** One man at one opening: there, facing out of it, on its claim. */
    _put: function (g, u, p, o) {
      if (u.garrison) g._exitBuilding(u);
      if (u.dugin && u._clearDigIn) { u.dugin = 0; u._clearDigIn(); }
      u.path = []; u.pathIdx = 0; u.queue = []; u.state = 'idle'; u.target = null; u.groundAtk = null; u.explicit = false;
      u._assault = null; u._stack = null; u._gunSpot = null; u._bound = null; u._pendingCover = false;
      u.lvl = p.L; u.pos.set(p.px, g.groundYAt(p.px, p.pz, p.L), p.pz);
      u._strSpot = p.key; u.hold = true; u.posture = 'defend'; u.anchor.copy(u.pos); u._anchorL = { x: p.px, z: p.pz, L: p.L };
      if (o.prep !== false) { u.dugin = 0.85; u.digT = -1; }       // a room held before the battle is prepared
      u.face = u.targetFace = Math.atan2(EDGE_D[p.e][0], EDGE_D[p.e][1]);
      if (u.mesh) { u.mesh.position.copy(u.pos); u.mesh.rotation.y = u.face; }
    },
    _seatProp: function (g, men, b, o) {
      var n = 0;
      for (var i = 0; i < men.length; i++) {
        var u = men[i], R = this._role(g, u), want = o.lvl != null && o.lvl >= 0 ? o.lvl | 0 : (R === 'mg' || R === 'sniper') ? 'high' : 'low';
        if (u.garrison && u.garrison !== b.prop) g._exitBuilding(u);
        if (u.garrison === b.prop && u.garrisonSlot) { u.garrisonSlot.taken = null; u.garrisonSlot = null; var k = b.prop.garrison.indexOf(u); if (k >= 0) b.prop.garrison.splice(k, 1); u.garrison = null; }
        var sl = g.obstacles.freeSlot(b.prop, want); if (!sl) continue;
        if (u.dugin && u._clearDigIn) { u.dugin = 0; u._clearDigIn(); }
        sl.taken = u; u.garrisonSlot = sl; u._strSpot = null; u.target = null; u.groundAtk = null;
        g._enterBuilding(u, b.prop); u.anchor.copy(u.pos); u.face = u.targetFace = sl.face;
        if (u.mesh) { u.mesh.position.copy(u.pos); u.mesh.rotation.y = u.face; }
        n++;
      }
      return n;
    },
    /** The squad's claims given back and its men out of their houses' books; where they go next is the caller's. */
    unseat: function (g, sq) {
      var men = sq.members || sq, n = 0;
      for (var i = 0; i < men.length; i++) {
        var u = men[i];
        if (!u.alive || (u._strSpot == null && !u.garrison)) continue;
        if (u.garrison) g._exitBuilding(u);
        u._strSpot = null; u.hold = false; u.lvl = 0; u._anchorL = null;
        if (u.dugin) { u.dugin = 0; if (u._clearDigIn) u._clearDigIn(); }
        n++;
      }
      return n;
    },
    /** NOBODY IS SHUT IN (`game.letOut122`, main, 26 Dec). At Cologne six of 194 men began the battle where no way leads out: in a gap of one cell between
     *  the walls of two houses, on a floor no stair reaches (the seating asks for a window, not for a way to it). Such a man was given 1,123 routes in 150
     *  seconds, and because a section's place is the middle of its men, one of them three hundred and sixty metres behind kept his platoon "closing up"
     *  on him for the whole battle; on the player's arrow it walked back to him from half way. So: a man on foot who can walk nowhere while half of his
     *  section can is put where a way does lead out, in his own house if there is such a place (his floor first, then down), else on the nearest open
     *  ground. At the start at once; in the battle (a stair shot away) when he has been so for eight seconds: he climbs out by the window.
     *  A section that is shut in as a whole stays: a bunker's crew has no door either. */
    LET: { FREE: 90, EVERY: 2, PART: 8, WAIT: 8, ROOM: 7, OUT: 9, KEEP: 40 },
    /** Is (gx, gz, L) a place from which nobody comes to `FREE` cells of ground floor? The search's own rules: walls, stairs, what a man can stand in.
     *  A cell found open is remembered for `KEEP` seconds, and whoever can walk to an open cell is open himself: most looks end after a few steps
     *  (without it single looks took up to 25 ms at Cologne, two milliseconds on the average). A map's stairs (`free` given) are looked at in full. */
    cage: function (g, gx, gz, L, free) {
      var few = free || this.LET.FREE, S = g.structures, P = g.pathfinder, N = GRID, was = P.foot, n0 = 0, seen = new Set(), q = [gx, gz, L | 0], h, i, t = g.time, k0 = ((L | 0) * N + gz) * N + gx, O = free ? null : g._open122, e;
      if (!free && (!O || O.S !== S || t < O.t)) O = g._open122 = { S: S, t: t, m: new Map() };
      if (O && (e = O.m.get(k0)) !== undefined && e > t) return false;
      var go = function (a, b, c) { var k = (c * N + b) * N + a; if (!seen.has(k)) { seen.add(k); q.push(a, b, c); } };
      seen.add(k0); P.foot = true;
      try {
        for (h = 0; h < q.length; h += 3) {
          var x = q[h], z = q[h + 1], l = q[h + 2];
          if (O && h && (e = O.m.get((l * N + z) * N + x)) !== undefined && e > t) { O.m.set(k0, e); return false; }
          if (!l && ++n0 >= few) { if (O) O.m.set(k0, t + this.LET.KEEP); return false; }
          for (i = 0; i < 4; i++) { var a = x + EDGE_D[i][0], b = z + EDGE_D[i][1]; if (inGrid(a, b) && P.passableL(a, b, l) && S.canCross(x, z, l, EDGE_D[i][0], EDGE_D[i][1]) && !(S.underFlight && g.stair115 !== false && S.underFlight(x, z, l, EDGE_D[i][0], EDGE_D[i][1]))) go(a, b, l); }
          var u = S.portalUp(x, z, l), d = l ? S.portalDown(x, z, l) : null;
          if (u && P.passableL(u.x, u.z, u.L)) go(u.x, u.z, u.L); if (d) go(d.x, d.z, d.L);
          if (q.length > 3600) return false;      // a large building without a door found in time: not a cage of the kind meant
        }
      } finally { P.foot = was; }
      return true;
    },
    /** A STAIR HAS A DOOR (`game.letOut122`, at the loading of a map). Nobody walks under a flight from its foot (`Structures.underFlight`), so a flight that
     *  climbs from the corner of a narrow house has its foot against the outer wall and leads nowhere: at Arnhem 183 of 1,523 houses with stairs had no way
     *  up, at Valkenswaard 41 of 449, at Beek 22 of 378. Whoever was put up there stayed there, and whoever stormed the house never got to him. Such a foot
     *  gets a door: into its own house if there is a room beside it, else onto the street, as the upper flats of a Dutch row have to this day. */
    freeStairs: function (g) {
      var S = g.structures, P = g.pathfinder, n = 0, was, x, z, k; if (!S || !S.any || !P || !S.setWall) return 0; was = P.foot;
      for (z = 1; z < GRID - 1; z++) for (x = 1; x < GRID - 1; x++) {
        if (!S.has(x, z)) continue; var p = S.portalUp(x, z, 0); if (!p || (p.x === x && p.z === z) || !this.cage(g, x, z, 0, 30)) continue;
        var dir = -1; for (k = 0; k < 4; k++) if (EDGE_D[k][0] === p.x - x && EDGE_D[k][1] === p.z - z) dir = k; if (dir < 0) continue;
        var id = this._hid(g, x, z), best = null, E = [(dir + 2) % 4, (dir + 1) % 4, (dir + 3) % 4];
        for (k = 0; k < 3; k++) { var a = x + EDGE_D[E[k]][0], b = z + EDGE_D[E[k]][1], other = S.has(a, b) ? this._hid(g, a, b) : 0, ok, c; P.foot = true; ok = P.passable(a, b); P.foot = was; if (!ok || (other && other !== id)) continue; c = (other ? 0 : 2) + (k ? 1 : 0); if ((!best || c < best.c) && !this.cage(g, a, b, 0, 30)) best = { e: E[k], c: c }; }
        if (!best) continue;
        S.setWall(x, z, 0, best.e, S.wallMat(x, z, 0, best.e) || S.wallMat(x, z, 0, (dir + 2) % 4) || 4, S.K_DOOR != null ? S.K_DOOR : window.Structures.K_DOOR); n++;
      }
      return n;
    },
    /** The nearest place with a way out: { x, z, L } in cells, or null. */
    wayOut: function (g, u) {
      var S = g.structures, P = g.pathfinder, gx = worldToCell(u.pos.x), gz = worldToCell(u.pos.z), L = u.lvl | 0, id = S.has(gx, gz) ? this._hid(g, gx, gz) : 0, C = [], R, l, dx, dz, x, z, me = this;
      var FB = g.groundFires && g.groundFires.length && g._burnGrid118 ? g._burnGrid118() : null, was = P.foot; P.foot = true;
      try {
        if (id) for (l = L, R = this.LET.ROOM; l >= 0; l--) for (dz = -R; dz <= R; dz++) for (dx = -R; dx <= R; dx++) { x = gx + dx; z = gz + dz; if (inGrid(x, z) && S.has(x, z) && this._hid(g, x, z) === id && P.passableL(x, z, l) && !(l && S.portalUp(x, z, l))) C.push({ x: x, z: z, L: l, k: Math.sqrt(dx * dx + dz * dz) + (L - l) * 1.5 }); }
        for (R = this.LET.OUT, dz = -R; dz <= R; dz++) for (dx = -R; dx <= R; dx++) { x = gx + dx; z = gz + dz; if (inGrid(x, z) && P.passable(x, z) && !(S.has(x, z) && S.insideAt(x, z, 0) > 0.2)) C.push({ x: x, z: z, L: 0, k: Math.sqrt(dx * dx + dz * dz) + (id ? 30 : 0) }); }
      } finally { P.foot = was; }
      C.sort(function (p, q) { return p.k - q.k || p.z - q.z || p.x - q.x; });
      for (var i = 0, n = 0; i < C.length && n < 60; i++) { var c = C[i]; if (FB && FB[c.z * GRID + c.x]) continue; n++; if (!me.cage(g, c.x, c.z, c.L)) return c; }
      return null;
    },
    _onFeet: function (g, u) { return u.alive && !u.downed && !u.surrendered && !u.embarkedIn && !u.garrison && !u.def.vehicle && !u.def.towed && !(g.fpv && g.fpv.unit === u); },
    letOut: function (g) {
      var S = g.structures, K = this.LET, now = g.time, start = (g.battleClock || 0) < 3, i, n = 0;
      if (!S || !S.any || !g.pathfinder || (g._letT122 != null && now >= g._letT122 && now - g._letT122 < (start ? 0.25 : K.EVERY))) return 0;
      g._letT122 = now; g._letN122 = ((g._letN122 | 0) + 1) % K.PART;
      for (i = 0; i < g.units.length; i++) {
        var u = g.units[i]; if (!(start || i % K.PART === g._letN122 || u._cage122 != null) || !u.squad || !this._onFeet(g, u)) continue;
        var gx = worldToCell(u.pos.x), gz = worldToCell(u.pos.z); if (!inGrid(gx, gz)) continue;
        if (!(u.lvl | 0) && !S.has(gx, gz) && !S.has(gx + 1, gz) && !S.has(gx - 1, gz) && !S.has(gx, gz + 1) && !S.has(gx, gz - 1)) { u._cage122 = null; continue; }      // in the open
        if (!this.cage(g, gx, gz, u.lvl | 0)) { u._cage122 = null; continue; }
        var of = g.units.filter(function (v) { return v !== u && v.squad === u.squad && this._onFeet(g, v); }, this), out = 0; of.forEach(function (v) { if (!this.cage(g, worldToCell(v.pos.x), worldToCell(v.pos.z), v.lvl | 0)) out++; }, this);
        if (!of.length || out * 2 < of.length) { u._cage122 = null; continue; }      // the whole section, or a man by himself: his place was meant
        if (!start) { if (u._cage122 == null) u._cage122 = now; if (now - u._cage122 < K.WAIT) continue; }
        var c = this.wayOut(g, u); u._cage122 = null; if (!c) { u._cage122 = now + 60; continue; }
        var px = cellCenter(c.x), pz = cellCenter(c.z);
        if (u.dugin && u._clearDigIn) { u.dugin = 0; u._clearDigIn(); }
        u.path = []; u.pathIdx = 0; u._pathPartial = false; u._noRoute = null; u._strSpot = null; u._gunSpot = null; u._bound = null; u._anchorL = null; u.stuckT = 0;
        u.lvl = c.L; u.pos.set(px, g.groundYAt(px, pz, c.L), pz); if (u.anchor) u.anchor.copy(u.pos); if (u.lastProg) u.lastProg.copy(u.pos);
        if (u.mesh) u.mesh.position.copy(u.pos);
        n++; u._let122 = now; g._letOutN122 = (g._letOutN122 | 0) + 1;
      }
      return n;
    },
    /** Every house whose middle is in the rect (world units), biggest first. */
    inRect: function (rect) {
      var g = this.game(), S = g && g.structures, out = [], seen = new Set();
      if (!S || !S.any) return out;
      var x0 = Math.max(0, worldToCell(rect.x0)), x1 = Math.min(GRID - 1, worldToCell(rect.x1)), z0 = Math.max(0, worldToCell(rect.z0)), z1 = Math.min(GRID - 1, worldToCell(rect.z1));
      for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++) {
        if (!S.has(x, z)) continue;
        var id = g._houseId119(x, z); if (!id || seen.has(id)) continue;
        seen.add(id);
        var b = this._house(g, x, z);
        if (b.cx >= rect.x0 && b.cx <= rect.x1 && b.cz >= rect.z0 && b.cz <= rect.z1) out.push(b);
      }
      return out.sort(function (p, q) { return q.spots - p.spots || p.id - q.id; });
    },
    // ---- THE WINDOW FIGHT (`game.window122`) ----------------------------------
    /* A machine gun on the front of a house did nothing to the men at its windows but kill one now and then: 145 rounds a
     * minute for a minute raised their mean suppression to 0.04 (tools/probe_range122.js `mg`), so a base of fire bought
     * an assault nothing until it had killed the garrison. What fire on a window does is put heads down: the published
     * trials (SUPEX and the DARCOM figures in Kubala & Warnick 1979, DTIC ADA081134) suppress half the men on 100 m of
     * front with 68-128 rounds a minute of 5.56 mm passing within 1-3 m, and with 23-25 of .50 calibre.
     *
     * So every round that strikes a front, or comes in at a window of it, adds HEAT to the men in the rooms behind it
     * (`_wH122`, gone in TAU seconds to a third): K x exp(-distance / R0), the distance along and up the wall from where it struck.
     * R0 is the calibre's: the trials put the half-chance at 1-3 m for 5.56 mm and about 25 m for .50. Past DOWN (more for
     * an old hand) his head is below the sill: he does not fire, a round through the window goes over him, and
     * `suppression` is held up so everything that reads it (the panel, the assault's base of fire, the fall-back) sees a
     * man kept down. Under UP of that he is at his window again: 5 to 10 seconds after the fire lifts. */
    WF: { K: { rifle: 0.13, pistol: 0.09, heavy: 0.3 }, R0: { rifle: 1.2, pistol: 0.7, heavy: 4 }, THROUGH: 2.2, MATE: 0.5, TAU: 9, DOWN: 0.32, NERVE: 0.2, UP: 0.45, MAX: 1.0, LOW: 0.12 },
    heat: function (u) {
      var h = u._wH122; if (!(h > 0)) return 0;
      h *= Math.exp((u._wHT122 - u.game.time) / this.WF.TAU);
      return h > 0.02 ? h : 0;
    },
    /** Is his head below the sill? Down past DOWN + NERVE x experience, up again under UP of that. */
    isDown: function (u) {
      if (!(u._wH122 > 0)) { u._wDown122 = false; return false; }
      var h = this.heat(u), t = this.WF.DOWN + this.WF.NERVE * (u.aExp || 0);
      if (u._wDown122) { if (h < t * this.WF.UP) u._wDown122 = false; } else if (h >= t) u._wDown122 = true;
      return u._wDown122;
    },
    addHeat: function (u, k) {
      u._wH122 = Math.min(this.WF.MAX, this.heat(u) + k); u._wHT122 = u.game.time;
      if (this.isDown(u)) { var g = u.game; if (g._wDownN122 === undefined) g._wDownN122 = 0; if (!u._wWas122) { u._wWas122 = true; g._wDownN122++; } } else u._wWas122 = false;
    },
    cls: function (p) { return p.heavy ? 'heavy' : this.pistol(p) ? 'pistol' : 'rifle'; },
    /** Every step while he has heat: what is left of it, and `suppression` no lower than it. */
    hold: function (u) {
      var h = this.heat(u);
      if (h <= 0 || u.game.window122 !== true || !u._inRoom()) { u._wH122 = 0; u._wDown122 = false; u._wWas122 = false; return; }
      var s = this.isDown(u) ? Math.max(0.55, Math.min(0.92, h)) : h * 0.5;
      if (u.suppression < s) { u.suppression = s; u._deriveSupp(); }
    },
    /** With his head down he holds his fire, unless the enemy is in the house with him. */
    holdsFire: function (u) {
      if (u.def.vehicle || !this.isDown(u)) return false;
      var t = u.target;
      return !(t && t.alive && hyp(t.pos.x - u.pos.x, t.pos.z - u.pos.z) < TILE * 1.5 && (t.lvl | 0) === (u.lvl | 0)) && u._inRoom();
    },
    /** How much of what a man at a window shows is there now: all of it, or next to nothing with his head down. */
    up: function (u) { return this.isDown(u) ? this.WF.LOW : 1; },
    /** A round came in at his window and missed him. */
    through: function (g, p, u) {
      if (!p.shooter || u.team === p.shooter.team) return;
      var k = this.WF.K[this.cls(p)] * this.WF.THROUGH;
      this.addHeat(u, k);
      if (!u.squad) return;
      var c = worldToCell(u.pos.x), d = worldToCell(u.pos.z), M = u.squad.members;
      for (var i = 0; i < M.length; i++) { var o = M[i]; if (o !== u && o.alive && !o.downed && (o.lvl | 0) === (u.lvl | 0) && worldToCell(o.pos.x) === c && worldToCell(o.pos.z) === d) this.addHeat(o, k * this.WF.MATE); }
    },
    _near: [],
    /** A round struck a front at `pos` (its edge `e`: which way the wall faces), or came through an opening of it: the men
     *  in the rooms behind that wall, by how far along and up it they are. */
    nearWindow: function (g, p, pos, e) {
      if (!p.shooter || e == null || !g.unitGrid) return;
      if (g.drill122 === true || g._ord122 > 0) this._onFront(g, p, pos, e);
      var d = EDGE_D[e], c = this.cls(p), k = this.WF.K[c], r0 = this.WF.R0[c], R = Math.min(7, r0 * 3), out = this._near;
      g.unitGrid.query(pos.x, pos.z, R, out);
      for (var i = 0; i < out.length; i++) {
        var u = out[i];
        if (!u.alive || u.downed || u.def.vehicle || u.embarkedIn || u.team === p.shooter.team || (u.path && u.path.length)) continue;
        var dx = u.pos.x - pos.x, dz = u.pos.z - pos.z;
        if (Math.abs(dx * d[0] + dz * d[1]) > TILE || !u._inRoom()) continue;      // a room back from that front
        var h = hyp(dx * d[1] + dz * d[0], u.pos.y + 0.35 - pos.y);
        if (h < R) this.addHeat(u, k * Math.exp(-h / r0));
      }
    },
    /* WHAT FIRE IS A HOUSE'S FRONT TAKING? Not whether it is silent: a silent house may be holding its fire, and the first
     * drill took five seconds of silence for a fight won (INTEGRATE, Cologne at company size: 36 rushes at a house with an
     * enemy in it, 4 of 64 defenders with their heads down as the rush left, 3 rushes that got in, 40 of 85 losses in
     * them). What a section leader can judge is his own side's fire: every round that strikes a front adds the heat a man
     * at the window there would take (`WF.K`; a heavy round is felt over WIDE windows), gone in TAU seconds to a third, and
     * shared over the windows that look his way it says whether a man at any of them would have his head up. */
    WIDE: { rifle: 1, pistol: 0.7, heavy: 3 },
    _onFront: function (g, p, pos, e) {
      // THE HOUSE IS ON THE FAR SIDE OF THE WALL FROM THE GUN. `raySegment` names a wall by the cell the round was LEAVING, and
      // for a round from the street that is the street: `e` points into the house. Read as the house's own edge, the cell
      // behind it was the street, no house was found, and of all the rounds that struck a front only those that came in at a
      // window counted (traced in Cologne: 0 of 5 rounds on a wall; the rule read 0 to 0.01 in every rush of INTEGRATE's battle).
      var d = EDGE_D[e], into = !!(p.s && p.e) && (p.e.x - p.s.x) * d[0] + (p.e.z - p.s.z) * d[1] > 0, q = into ? 0.3 : -0.3, oe = into ? (e + 2) & 3 : e;
      var x = worldToCell(pos.x + d[0] * q), z = worldToCell(pos.z + d[1] * q), id = inGrid(x, z) ? this._hid(g, x, z) : 0; if (!id) return;
      var M = this._fronts; if (!M || M.S !== g.structures || M.map !== g.mapDef) M = this._fronts = { S: g.structures, map: g.mapDef, m: new Map(), w: new Map() };
      var T = p.shooter.team & 7, c = this.cls(p); this._stoke(M.m, (id * 4 + oe) * 8 + T, this.WF.K[c] * this.WIDE[c], g.time);
      // …and the panel it struck, for the man at that window (`heatAt`)
      if (M.w.size > 6000) M.w.clear();
      this._stoke(M.w, (((g.structures.levelOf(x, z, pos.y) * GRID + z) * GRID + x) * 4 + oe) * 8 + T, this.WF.K[c] * (c === 'heavy' ? 1 : 0.75), g.time);
    },
    _stoke: function (m, k, h, now) { var r = m.get(k); if (!r || now < r.t) m.set(k, r = { h: 0, t: now }); r.h = Math.min(6, r.h * Math.exp((r.t - now) / this.WF.TAU) + h); r.t = now; },
    /** The heat a man at the opening `w` ({cx, cz, L, e}) is taking from `team`'s fire, by the rounds that struck his panel, the
     *  ones beside it and the ones over and under it: past WF.DOWN his head is below the sill. What a section leader can see. */
    heatAt: function (g, team, w) {
      var M = this._fronts; if (!M || M.S !== g.structures || M.map !== g.mapDef || !w) return 0;
      var me = this, T = team & 7, at = function (x, z, L) { if (!inGrid(x, z) || L < 0 || L > 3) return 0; var r = M.w.get((((L * GRID + z) * GRID + x) * 4 + w.e) * 8 + T); return r && g.time >= r.t ? r.h * Math.exp((r.t - g.time) / me.WF.TAU) : 0; };
      var tx = EDGE_D[w.e][0] ? 0 : 1, tz = EDGE_D[w.e][0] ? 1 : 0;
      return at(w.cx, w.cz, w.L) + 0.3 * (at(w.cx + tx, w.cz + tz, w.L) + at(w.cx - tx, w.cz - tz, w.L)) + 0.45 * (at(w.cx, w.cz, w.L + 1) + at(w.cx, w.cz, w.L - 1));
    },
    /** The windows of house `b` that look towards (x, z): the openings, and which sides they are on. */
    _facing: function (g, b, x, z) {
      if (!b._posts || g.time - b._postsT > 20 || g.time < b._postsT) { b._posts = this._spots(g, b); b._postsT = g.time; }
      var out = { n: 0, e: {} }, dx = x - b.cx, dz = z - b.cz, l = hyp(dx, dz) || 1;
      for (var i = 0; i < b._posts.length; i++) { var p = b._posts[i]; if ((EDGE_D[p.e][0] * dx + EDGE_D[p.e][1] * dz) / l > 0.25) { out.n++; out.e[p.e] = 1; } }
      return out;
    },
    /** The heat a man at an average window of house `b` on the side of (x, z) is taking from `team`'s fire (DOWN puts his
     *  head below the sill). Infinite when no window looks that way. */
    beaten: function (g, b, team, x, z) {
      var F = this._facing(g, b, x, z), M = this._fronts, h = 0; if (!F.n) return Infinity;
      if (!M || M.S !== g.structures || M.map !== g.mapDef) return 0;
      for (var e in F.e) { var r = M.m.get((b.id * 4 + +e) * 8 + (team & 7)); if (r && g.time >= r.t) h += r.h * Math.exp((r.t - g.time) / this.WF.TAU); }
      return h / F.n;
    },
    /** Is there smoke between the house's front and (x, z)? Two lines of three, from its windows to the way across. */
    masked: function (g, b, x, z) {
      if (!g.smoke || !g.smoke.occlusion) return false;
      var F = this._facing(g, b, x, z), n = 0, ok = 0, P = b._posts, step = Math.max(1, Math.floor(P.length / 6));
      for (var i = 0; i < P.length && n < 6; i += step) { var p = P[i]; if (!F.e[p.e]) continue; n++; for (var k = 0; k < 3; k++) { var t = 0.35 + 0.25 * k, px = p.ox + (x - p.ox) * t, pz = p.oz + (z - p.oz) * t; if (g.smoke.occlusion({ x: p.ox, y: p.oy, z: p.oz }, { x: px, y: g.terrain.heightAt(px, pz) + MARK_H, z: pz }) >= smokeBlock()) { ok++; break; } } }
      return n > 0 && ok * 3 >= n * 2;
    },
    /** Area fire on a house is fire on its windows: a point on the front the gun faces, at an opening — the ones fire has
     *  come from in the last MARK_S s twice in three times, any of them otherwise. Null when the point is not a house. */
    MARK_S: 20,
    windowMark: function (g, who, x, z, from) {
      var S = g.structures; if (!S || !S.any) return null;
      var gx = worldToCell(x), gz = worldToCell(z), id = 0, at = null;
      if (inGrid(gx, gz) && S.has(gx, gz)) { id = this._hid(g, gx, gz); at = [gx, gz]; }
      // the zone is wider than the wall: a point just off the front is still meant for the house
      for (var e = 0; e < 4 && !id; e++) { var ax = gx + EDGE_D[e][0], az = gz + EDGE_D[e][1]; if (inGrid(ax, az) && S.has(ax, az)) { id = this._hid(g, ax, az); at = [ax, az]; } }
      if (!id) return null;
      var C = this._marks; if (!C || C.S !== S || C.map !== g.mapDef) C = this._marks = { S: S, map: g.mapDef, m: new Map() };
      var r = C.m.get(id);
      if (!r || g.time - r.t > 12 || g.time < r.t) { r = { t: g.time, P: this._spots(g, this._house(g, at[0], at[1])) }; C.m.set(id, r); }
      var dx = who.pos.x - x, dz = who.pos.z - z, dl = hyp(dx, dz) || 1, front = [], hot = [];
      for (var i = 0; i < r.P.length; i++) { var p = r.P[i]; if ((EDGE_D[p.e][0] * dx + EDGE_D[p.e][1] * dz) / dl > 0.25 && !(from && p.L < from)) front.push(p); }
      if (!front.length) return null;
      for (var j = 0; j < g.units.length; j++) {
        var u = g.units[j];
        if (!u.alive || u._winT == null || !u._winAp || g.time - u._winT > this.MARK_S || !areHostile(who.team, u.team)) continue;
        if (Math.abs(u.pos.x - x) > 20 || Math.abs(u.pos.z - z) > 20 || (from && (u.lvl | 0) < from) || !this.inHouse(g, u, id)) continue;
        hot.push(u._winAp);
      }
      var q = hot.length && Math.random() < 0.67 ? hot[(Math.random() * hot.length) | 0] : front[(Math.random() * front.length) | 0];
      return { pos: new THREE.Vector3(q.ox != null ? q.ox : q.x, q.oy != null ? q.oy : q.y, q.oz != null ? q.oz : q.z), def: { size: 0 }, lvl: q.L != null ? q.L : 1, mk122: q.e != null ? q.e : this._edgeOf(q) };
    },
    /** Is the way to window mark `m` clear of our own men, in three dimensions: nobody of ours the round would meet on
     *  its rise from his muzzle to the window (a man at the wall is under it when the window is upstairs, in front of it
     *  when it is not), nor near that window on its own storey? */
    clearTo: function (u, m) {
      var g = u.game, dx = m.pos.x - u.pos.x, dz = m.pos.z - u.pos.z, l = hyp(dx, dz) || 1, y0 = u.pos.y + 0.16, y1 = m.pos.y;
      dx /= l; dz /= l;
      for (var i = 0; i < g.units.length; i++) {
        var o = g.units[i];
        if (o === u || !o.alive || o.team !== u.team || o.embarkedIn) continue;
        var ex = o.pos.x - u.pos.x, ez = o.pos.z - u.pos.z, f = ex * dx + ez * dz;
        if (f <= 0 || f > l + 1.5) continue;
        var s = Math.abs(ex * dz - ez * dx), up = o.pos.y + (o.def.vehicle ? 0.8 : 0.5);
        if (s < 0.45 + f * 0.035 && y0 + (y1 - y0) * Math.min(1, f / l) < up + 0.1 + f * 0.012) return false;
        if (Math.abs(o.pos.y - m.pos.y) < 0.6 && hyp(o.pos.x - m.pos.x, o.pos.z - m.pos.z) < TILE) return false;
      }
      return true;
    },
    /** A window to fire at with a clear way to it: three looks, the last two upstairs. Null: no house, or none is clear. */
    houseMark: function (g, u, x, z, from) {
      var W = !from && u.groundAtk && u.groundAtk.w122;      // (`_lay`) he has his own window to keep shut
      if (W && hyp(W.x - x, W.z - z) < 4) { var o = { pos: new THREE.Vector3(W.x, W.y, W.z), def: { size: 0 }, lvl: W.L, mk122: W.e }; if (this.clearTo(u, o)) return o; }
      for (var t = 0; t < 3; t++) { var m = this.windowMark(g, u, x, z, Math.max(from || 0, t ? 1 : 0)); if (!m) { if (!t && !from) continue; return null; } if (this.clearTo(u, m)) return m; }
      return null;
    },
    /** Our own men are at the foot of the house he is firing on: a window over their heads to go on firing at. Null when
     *  nobody of ours is there, or no upper window is clear: the caller's own rules then (he holds). */
    liftFire: function (u, ga) {
      var g = u.game, k = u.def.kind, S = g.structures;
      if (!S || !S.any || !(k === 'rifle' || k === 'hmg' || k === 'officer' || k === 'engineer' || k === 'sniper')) return null;
      return u._friendlyNearPoint(ga.x, ga.z, u._dangerClose()) ? this.houseMark(g, u, ga.x, ga.z, 1) : null;
    },
    /** Which way a spot in a window's plane looks: the wall it is nearest. */
    _edgeOf: function (q) {
      var fx = q.x - cellCenter(worldToCell(q.x)), fz = q.z - cellCenter(worldToCell(q.z));
      return Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 1 : 3) : (fz > 0 ? 2 : 0);
    },

    // ---- SMALL ARMS AND WALLS (`game.walls122`) --------------------------------
    /* One chance a material, whatever was fired at it: timber stopped 65% of rifle rounds, and every round took hit points
     * off the wall, so 85 rifle rounds brought down six metres of brick, 128 of stone, 255 of concrete (the range, `wall`).
     * What the tests say (US Army FM 3-06.11, tables 7-3, 7-5, 7-6, ranges 25-35 m): one 7.62 ball round goes through a
     * 16-inch log wall and "easily" through a wooden frame house; a 9-inch brick wall takes 45 rounds on one spot to let
     * one through, a 14-inch one 170 for a hole seven inches wide; .50 cal makes a 26-inch hole in 12 inches of brick with
     * 50; neither breaches natural stone. So: a round goes through by its cartridge and the wall, and what gets through
     * has lost some of its force; only the .50 wears masonry, slowly. */
    LP: {
      //        [ .50, rifle and machine gun, pistol and sub-machine gun ]
      wood: [1, 0.9, 0.35], plank: [1, 0.97, 0.8], thatch: [1, 1, 0.9], tile: [1, 0.85, 0.45], metal: [1, 0.97, 0.6], glass: [1, 1, 1],
      brick: [0.06, 0, 0], stone: [0, 0, 0], concrete: [0, 0, 0],
    },
    LEFT: { wood: [0.95, 0.8, 0.5], plank: [1, 0.92, 0.75], thatch: [1, 1, 0.9], tile: [0.95, 0.85, 0.6], metal: [1, 0.95, 0.75], brick: [0.6, 0, 0] },
    /** A pistol cartridge: under 550 m/s (a Thompson 285, an MP 40 380, a PPSh 488; an M1 carbine 607 is a rifle here). */
    pistol: function (p) { return !p.heavy && !p.ap && p.speed != null && p.speed * METERS_PER_UNIT < 550; },
    lightThrough: function (g, p, sh, smat) {
      var c = p.heavy || p.ap ? 0 : this.pistol(p) ? 2 : 1, row = this.LP[smat.id], q = row ? row[c] : smat.pen;
      // a heavy machine gun wears brick away: about 700 rounds to the six-metre panel
      if (c === 0 && smat.ruin && Math.random() < (smat.id === 'brick' ? 0.36 : smat.id === 'stone' ? 0.1 : 0.05)) g.structures.damagePiece(sh, smat.hp / 255 * 1.01, {});
      if (!(q > 0 && Math.random() < q)) return false;
      var l = this.LEFT[smat.id]; if (l) p.dmg *= l[c];
      return true;
    },

    // ---- THE WAY ACROSS (window 2; `Buildings122.rush = 'new'`) -----------------
    /* A rush is not between a section and a house: it is across a street, and every window that looks at the street is in it.
     * Cologne at company size (INTEGRATE, seed 7): 19 of 29 men lost on a rush were running at an EMPTY house, shot from
     * others. So the rule asks about the way, not the front: which of the enemies the side knows of (seen, or heard firing, in
     * the last KNOW_S) can see any of it (`_threats`), whose window is being beaten by our own fire (`heatAt`) or has smoke
     * between it and the way. What is left is the exposure `E`: 1 is one rifle at an unhurried window over the whole of it. The
     * party goes at OPEN or less, at LATE after PATIENT s; the men who are not going are laid on those windows one by one
     * (`_lay`), a man with no line to any of them moves to where he has one (`_shift`), smoke goes where it hides most of the way
     * from most of them (`_screen`). An empty house nobody looks at is walked into. `rush = 'old'` is the first drill's rule:
     * five seconds of silence from the target, or FIRE_MAX. */
    rush: 'new',
    WAY: { R: 45, STEP: 1.6, MAX: 8, FULL: 6, OPEN: 0.3, RISE: 0.03, TOP: 1.5, FOES: 12, HAND: 9, HAND_R: 4.6, TUBE_R: 11, KEEP: 5, SMOKES: 4, ABOUT: 60 },
    /** Those of them in the next house, by the wall they are to go through. */
    _atWall: function (g, d, men) { var h = d.ap.hole; return men.filter(function (u) { return B._hid(g, worldToCell(u.pos.x), worldToCell(u.pos.z)) === h; }); },
    /** The way from the middle of the men outside to the house, as the pathfinder walks it: points a STEP apart up to its wall. */
    _lane: function (g, d, out, now) {
      var b = d.b, mx = 0, mz = 0, i; for (i = 0; i < out.length; i++) { mx += out[i].pos.x / out.length; mz += out[i].pos.z / out.length; }
      var A = d.lane; if (A && A.id === b.id && now >= A.t && now - A.t < 4 && hyp(A.mx - mx, A.mz - mz) < 3) return A;
      if (d.phase !== 'close' && d.ap && d.ap.hole && d.ap.id === b.id && this._atWall(g, d, out).length >= Math.max(2, out.length * 0.6)) return d.lane = { t: now, id: b.id, mx: mx, mz: mz, P: [], len: 0, step: 1, cx: mx, cz: mz, vis: new Map() };      // (through the wall: nobody looks at that)
      if (d.phase === 'close' && d.ap && d.ap.P && d.ap.P.length) { var Q = d.ap.P, ux = 0, uz = 0; for (i = 0; i < Q.length; i++) { ux += Q[i].x / Q.length; uz += Q[i].z / Q.length; } return d.lane = { t: now + 60, id: b.id, mx: mx, mz: mz, P: Q, len: 0, step: this.WAY.STEP, cx: ux, cz: uz, vis: A && A.P === Q ? A.vis : new Map() }; }
      var who = out[0], bd = Infinity; for (i = 0; i < out.length; i++) { var q = hyp(out[i].pos.x - mx, out[i].pos.z - mz); if (q < bd) { bd = q; who = out[i]; } }
      if (!b._in) { bd = Infinity; for (i = 0; i < b.cells.length; i++) { var c = b.cells[i], e = hyp(cellCenter(c.x) - b.cx, cellCenter(c.z) - b.cz); if (e < bd && this._stands(g, c.x, c.z, 0)) { bd = e; b._in = c; } } }
      var P = b._in ? g.pathfinder.find(worldToCell(who.pos.x), worldToCell(who.pos.z), b._in.x, b._in.z, false, climbOf(who.def)) : null, pts = [], px = who.pos.x, pz = who.pos.z, acc = 0, len = 0, done = false;
      if (!P || !P.length || g.pathfinder.lastPartial) P = [{ x: b.cx, z: b.cz }];
      for (i = 0; i < P.length && !done; i++) {
        var sx = P[i].x - px, sz = P[i].z - pz, l = hyp(sx, sz), n = Math.max(1, Math.ceil(l / 0.4));
        for (var k = 1; k <= n; k++) {
          var x = px + sx * k / n, z = pz + sz * k / n, h = this._hid(g, worldToCell(x), worldToCell(z)); if (h === b.id) { done = true; break; }
          acc += l / n; len += l / n; if (acc >= this.WAY.STEP) { acc = 0; if (!h) pts.push({ x: x, z: z, y: g.terrain.heightAt(x, z) + MARK_H }); }
        }
        px = P[i].x; pz = P[i].z;
      }
      while (pts.length > this.WAY.MAX) { var keep = []; for (i = 0; i < pts.length; i++) if (i % 2 === (pts.length & 1 ? 0 : 1)) keep.push(pts[i]); pts = keep; }
      var cx = 0, cz = 0; for (i = 0; i < pts.length; i++) { cx += pts[i].x / pts.length; cz += pts[i].z / pts.length; } if (!pts.length) { cx = mx; cz = mz; }
      return d.lane = { t: now, id: b.id, mx: mx, mz: mz, P: pts, len: len, step: pts.length ? Math.max(this.WAY.STEP, len / pts.length) : 1, cx: cx, cz: cz, vis: A && A.id === b.id && hyp(A.mx - mx, A.mz - mz) < 1.5 && A.P.length === pts.length ? A.vis : new Map() };
    },
    /** The opening a man known at (x, z) on storey L would fire at (tx, tz) from: {x, y, z, cx, cz, L, e, nx, nz}, or null (he is not in a house). */
    _winOf: function (g, o, x, z, L, tx, tz) {
      var S = g.structures, cx = worldToCell(x), cz = worldToCell(z); if (!inGrid(cx, cz) || !this._hid(g, cx, cz)) return null;
      var a = o && o._winAp && o._winT != null && g.time - o._winT < 20 && hyp(o._winAp.x - x, o._winAp.z - z) < TILE * 1.2 ? o._winAp : null, best = null, bs = 0.1, dl = hyp(tx - x, tz - z) || 1;
      for (var e = 0; e < 4; e++) {
        if (!S.wallMat(cx, cz, L, e) || !this._out(g, S, cx, cz, L, e)) continue;
        var ap = S.aperture(cx, cz, L, e, a ? a.x : x + (tx - x) / dl * TILE, a ? a.z : z + (tz - z) / dl * TILE); if (!ap) continue;
        var s = (EDGE_D[e][0] * (tx - x) + EDGE_D[e][1] * (tz - z)) / dl + (a && hyp(ap.x - a.x, ap.z - a.z) < 0.4 ? 1 : 0);
        if (s > bs) { bs = s; best = { x: ap.x, y: (ap.y0 + ap.y1) / 2, z: ap.z, cx: cx, cz: cz, L: L, e: e, nx: EDGE_D[e][0], nz: EDGE_D[e][1] }; }
      }
      return best;
    },
    /** Every enemy the side knows of who can see some of the way: {o, w (weight), see (how much: 1 = FULL u of it, a quarter of a minute at a run), open (…and
     *  with no smoke between), win, hot (0..1: how far his window is beaten), veh, k (a key for the men laid on him)}. Once a second. */
    _threats: function (g, team, d, lane, now) {
      if (d.thr && d.thrId === lane.id && now >= d.thrT && now - d.thrT < 0.9) return d.thr;
      var F = g._foesKnown119(team, lane.cx, lane.cz, this.WAY.R, this.DR.KNOW_S, 40), out = [], n = lane.P.length, len1 = function (q) { return (q.l || lane.step || 1.6) / FULL; }, FULL = this.WAY.FULL, smoke = g.smoke && g.smoke.clouds.length ? g.smoke : null;
      F.sort(function (p, q) { return p.d2 - q.d2; });
      for (var i = 0; i < F.length && i < this.WAY.FOES; i++) {
        var f = F[i], o = f.o, L = o.lvl | 0, vk = (worldToCell(f.z) * GRID + worldToCell(f.x)) * 4 + L, m = lane.vis.get(vk), j, p, see = 0, open = 0, at = null;
        if (m == null) { m = 0; for (j = 0; j < n; j++) { p = lane.P[j]; if (g.sightClear(f.x, f.y, f.z, p.x, p.y, p.z, null, true)) m |= 1 << j; } lane.vis.set(vk, m); }
        if (!m) continue;
        for (j = 0; j < n; j++) if ((m >> j) & 1) { p = lane.P[j]; at = at || p; see += len1(p); if (!smoke || smoke.occlusion({ x: f.x, y: f.y, z: f.z }, p) < smokeBlock()) open += len1(p); }
        var df = o.def, veh = !!df.vehicle, mg = df.kind === 'hmg' || df.heavyMg || df.autoRifle, win = veh ? null : this._winOf(g, o, f.x, f.z, L, at.x, at.z);
        var hot = veh ? 0 : win ? Math.min(1, this.heatAt(g, team, win) / this.WF.DOWN) : Math.min(1, (o.suppression || 0) / 0.5);
        if (hot > 0.5 && o._winT != null && now - o._winT < 2.5) hot = 0.5;                          // (he has just fired: he is not down)
        out.push({ o: o, w: veh ? 2 : mg ? 2.2 : this._role(g, o) === 'close' ? 0.8 : 1, see: Math.min(1, see), open: Math.min(1, open), win: win || { x: f.x, y: f.y, z: f.z, out: true }, hot: hot, veh: veh, k: vk });
      }
      // …AND THE WINDOWS HE MAY BE AT (`_apSuspect`), when he is about and few of him have shown themselves: fired on and smoked like
      // the others, at half a man each. Nobody near for two minutes: the town is empty, and they walk in. A window that has been fired
      // on and shown nothing counts for less from the fourth second on: this is worth fourteen seconds of a section's time, not a minute
      var since = d.phase === 'fire' ? d.t : d.phase === 'close' && d.ap ? d.ap.t0 : null, fade = since == null ? 1 : clamp(1 - (now - since - 4) / 10, 0.1, 1);
      var A = d.ap; if (F.length < this.CU.SUSF && A && A.id === d.b.id && A.foes.length && g._knownFoeAt(team, d.b.cx, d.b.cz, this.WAY.ABOUT, 120)) for (i = 0; i < A.foes.length; i++) {
        var s = A.foes[i].p; if (!s || this._oursIn(g, team, s.x, s.z)) continue;
        var ey = Math.max(s.y0 + 0.06, g.groundYAt(s.px, s.pz, s.L) + EYE_H), sk = -1 - ((s.z * GRID + s.x) * 4 + s.L), sm = lane.vis.get(sk), sn = 0, so = 0;
        if (sm == null) { sm = 0; for (j = 0; j < n; j++) { p = lane.P[j]; if (g.sightClear(s.px, ey, s.pz, p.x, p.y, p.z, null, true)) sm |= 1 << j; } lane.vis.set(sk, sm); }
        if (!sm) continue;
        for (j = 0; j < n; j++) if ((sm >> j) & 1) { p = lane.P[j]; sn += len1(p); if (!smoke || smoke.occlusion({ x: s.px, y: ey, z: s.pz }, p) < smokeBlock()) so += len1(p); }
        var sw = { x: s.ox, y: s.oy, z: s.oz, cx: s.x, cz: s.z, L: s.L, e: s.e, nx: EDGE_D[s.e][0], nz: EDGE_D[s.e][1] };
        out.push({ o: null, w: (A.quick ? this.CU.SUS : A.foes[i].w) * fade, see: Math.min(1, sn), open: Math.min(1, so), win: sw, hot: Math.min(1, this.heatAt(g, team, sw) / this.WF.DOWN), veh: false, k: sk, sus: true });
      }
      var E = 0; for (i = 0; i < out.length; i++) E += out[i].w * out[i].open * (1 - out[i].hot);
      out.id122 = d.b.id; d.thr = out; d.thrT = now; d.thrId = lane.id; d.E = E; return out;
    },
    /** Is one of ours in the house at that cell? */
    _oursIn: function (g, team, x, z) { var id = this._hid(g, x, z); for (var i = 0; id && i < g.units.length; i++) { var u = g.units[i]; if (u.alive && !u.downed && u.team === team && !u.def.vehicle && this.inHouse(g, u, id)) return true; } return false; },
    /** Has this man, where he is, a line to that window? (A point just outside it; asked again after 4 s or when he has moved.) */
    _sees: function (g, u, t) {
      var c = u._see122, w = t.win; if (!c || g.time < c.t || g.time - c.t > 4 || hyp(c.x - u.pos.x, c.z - u.pos.z) > 0.5) c = u._see122 = { x: u.pos.x, z: u.pos.z, t: g.time, m: new Map() };
      var v = c.m.get(t.k); if (v == null) { v = g.sightClear(u.pos.x, u.pos.y + 0.2, u.pos.z, w.x + (w.nx || 0) * 0.4, w.y, w.z + (w.nz || 0) * 0.4, null, true); c.m.set(t.k, v); } return v;
    },
    /** Where he fires from, or is going to fire from, is his while the drill has him (`_squadCloseUp` and the formation leave a claim alone): `s122` is
     *  when it was last wanted, and `keepers` lets it go 5 s later. The player's own men are his to place. */
    _claim: function (u, x, z, now) { if (u._strSpot != null || !u._underAI()) return; var s = u._gunSpot; if (s && s.s122 == null) return; if (s) { s.x = x; s.z = z; s.s122 = now; } else u._gunSpot = { x: x, z: z, s122: now }; },
    /** While the drill has them they are nobody else's: each man keeps the place he is at or was sent to, and a leg that is not the drill's is dropped. */
    _ours: function (men, now) {
      for (var i = 0; i < men.length; i++) {
        var u = men[i], s = u._gunSpot; if (u._post122 || u._strSpot != null || u._stack || u._assault || u._cel122 || u.explicit || !u._underAI()) continue;
        if (s && s.s122 != null) { s.s122 = now; continue; } if (s) continue;
        if (u.path.length && u._shG122 == null) { u.path = []; if (u.state === 'advance' || u.state === 'move' || u.state === 'return') u.state = 'idle'; }
        this._claim(u, u.pos.x, u.pos.z, now);
      }
    },
    /** THE BASE OF FIRE: each man still outside with a line to one of those windows on one of them, the worst first, TWO RIFLES OR A MACHINE GUN TO A
     *  WINDOW before the next one is begun (one rifle keeps nobody's head down), and he stays on it KEEP s. A man on a leg left over from something else
     *  stops where he has a line. Returns the men with no line to any. */
    _lay: function (g, men, thr, now) {
      var me = this, load = new Map(), blind = [], i, j, T = thr.filter(function (t) { return !t.veh; }), add = function (k, u) { load.set(k, (load.get(k) || 0) + (KIND_EMPLACED.has(u.def.kind) || u.def.autoRifle ? 2 : 1)); };
      if (!T.length) return blind;
      var can = men.filter(function (u) { var k = u.def.kind; return (k === 'rifle' || k === 'hmg' || k === 'officer' || k === 'engineer' || k === 'sniper') && !(u._post122 && u._post122.at == null) && (!u.path.length || (u._strSpot == null && !(u._shG122 != null && now - u._shG122 < 40) && !u._cel122)) && !u._assault && !u.embarkedIn && !u._stack && u.suppState !== 'Pinned' && !(u.ammo !== Infinity && u.ammo <= 0) && !me.holdsFire(u) && !(me.BR.AT && me.closing(u)); });
      for (i = 0; i < can.length; i++) {
        var u = can[i], ga = u.groundAtk, cur = null; u._lay122 = null;
        // (a target he cannot see is no target: he held it for the rest of the fight and neither fired at it nor laid fire on anything)
        for (j = 0; j < T.length; j++) if (u.target ? u.target === T[j].o && g.hasLOS(u, u.target) : ga && ga.k122 === T[j].k && now - ga.t122 < this.WAY.KEEP) cur = T[j];
        if (cur && this._sees(g, u, cur)) { u._lay122 = cur; add(cur.k, u); if (ga) ga._chkT = now; this._claim(u, u.pos.x, u.pos.z, now); }
      }
      for (i = 0; i < can.length; i++) {
        u = can[i]; if (u._lay122 || (u.target && !u.path.length && g.hasLOS(u, u.target))) continue;      // (an enemy he can see is his to shoot)
        var best = null, bs = 0, reach = (u.def.rng || 0) * 0.95;
        for (j = 0; j < T.length; j++) {
          var t = T[j], dd = hyp(u.pos.x - t.win.x, u.pos.z - t.win.z); if (dd > reach || dd < 2) continue;
          var ld = load.get(t.k) || 0, s = t.w * (0.35 + t.open) * (1.3 - t.hot) * (ld === 0 ? 1 : ld < 2 ? 1.7 : 0.8 / ld) / (1 + dd / 70); if (s > bs && this._sees(g, u, t)) { bs = s; best = t; }
        }
        if (!best) { if (!u.path.length) blind.push(u); continue; }
        add(best.k, u); u._lay122 = best; u.target = null; u.hold = false; u.path = []; u.state = 'attack'; this._claim(u, u.pos.x, u.pos.z, now);
        u.groundAtk = { x: best.win.x, z: best.win.z, fired: false, w122: best.win.out ? null : best.win, k122: best.k, t122: now, _chkT: now };
      }
      return blind;
    },
    /** A SECTION FIRING IT IN fires at the same windows (`Game._squadFire`, for a section on a fire task at a house another is
     *  taking). Its men laid a beaten zone on the enemy last seen near the house, or held a target gone from its window. */
    fireFor: function (g, men, x, z) {
      var L = g._drs122; if (!L || !L.length || this.rush === 'old' || g.window122 !== true || !men.length || !men[0].squad) return false;
      var sq = men[0].squad, now = g.time, d = null;
      for (var i = 0; i < L.length; i++) { var q = L[i]; if (q.team === men[0].team && q.sq !== sq && now - q.d.thrT < 3 && now >= q.d.thrT && q.d.b && hyp(q.d.b.cx - x, q.d.b.cz - z) < 9 + Math.max(q.d.b.x1 - q.d.b.x0, q.d.b.z1 - q.d.b.z0) / 2) d = q.d; }
      if (!d) return false; if (!d.thr) return true; if (!d.thr.length) return false;      // (null: the next leg is being planned; they fire on)
      if (sq._layT122 != null && now >= sq._layT122 && now - sq._layT122 < 0.45) return true;
      sq._layT122 = now; this._dash(men, now); this._shift(g, this._lay(g, men, d.thr, now), d.thr, now); return true;
    },
    // ---- THE FIRE PLAN (window 3) ----------------------------------------------------
    /* A BASE OF FIRE HAS TO STAND WHERE IT CAN SEE. On the bench's narrow streets the supporting sections fired nought to two
     * hundred rounds in eight minutes: they lay where they had been told to wait, behind the houses of their own side of the street, and a man
     * without a line looked for one in the eight cells round him. So before anybody closes up, every section that fires the drill in (its own covering
     * party; the computer's sections near it) is given a HOUSE: of those about it that no enemy is known in, the one whose openings see the most of
     * the enemy's windows not yet covered by two rifles or a gun each, for the least time, and time in sight, on the way there. Its men go
     * to its door by that way and up to the openings they were given. A section that sees as much from where it is stays.
     * The party waits till MANNED of the posts are manned, WAIT s at most. */
    FP: { R: 36, HOUSES: 10, CELLS: 40, LOOK: 45, REACH: 48, NEED: 2, COST: 0.03, GAIN: 0.4, HERE: 0.6, MANNED: 0.65, WAIT: 100, MIN: 3, SEEN: 3, IDLE: 5 },
    _gunOf: function (u) { return KIND_EMPLACED.has(u.def.kind) || u.def.heavyMg || u.def.autoRifle ? 2 : 1; },
    /** The computer's sections near the house with nothing else to do (in reserve, or told to fire on it), the nearest two. */
    _helpers: function (g, d, sq, now) {
      var L = [], i, me = this, b = d.b; if (!d.task) return L;
      for (i = 0; i < g.squads.length; i++) {
        var q = g.squads[i], t = q._task, m = q.members; if (q === sq || !t || !m || !m.length || m[0].team !== d.team || (t.kind !== 'reserve' && !(t.kind === 'fire' && hyp(t.x - b.cx, t.z - b.cz) < 25)) || (q._dr122 && !q._dr122.over && q._dr122.phase) || (q._hlp122 && q._hlp122.d !== d && now - q._hlp122.t < 3 && now >= q._hlp122.t)) continue;
        var men = m.filter(function (u) { return u.alive && !u.downed && !u.surrendered && !u.def.vehicle && !u.def.towed && !u.garrison && !u.embarkedIn && u.ccState !== 'routed' && u.ccState !== 'broken' && !(u._vol122 && now - u._vol122.t < 3) && !u._keep122; }); if (!men.length || !men[0]._underAI()) continue;
        var x = 0, z = 0; for (var j = 0; j < men.length; j++) { x += men[j].pos.x / men.length; z += men[j].pos.z / men.length; } var dd = me._rectD(b, x, z); if (dd < me.HELP) L.push({ q: q, men: men, d: dd });
      }
      L.sort(function (p, r) { return p.d - r.d || p.q.uid - r.q.uid; }); return L.slice(0, 2);
    },
    /** One step of it. True: the posts are manned, or there is no better place for anybody, and the party may start its clock. */
    _fpStep: function (g, d, sq, cov, now) {
      var P = d.fp, A = d.ap, C = this.FP, me = this, b = d.b, i, k; if (P && P.id !== b.id) P = d.fp = null;
      if (P === 0) return true;
      if (!P) {
        if (!A || !A.ok || !A.foes || !A.foes.length || A.quick) return true;                       // (nobody known or likely: nothing to cover)
        var S = []; cov = cov.filter(function (u) { return u._underAI(); }); if (cov.length >= C.MIN) S.push(cov); this._helpers(g, d, sq, now).forEach(function (h) { if (h.men.length >= C.MIN) S.push(h.men); });
        if (!S.length) { d.fp = 0; return true; }
        var mx = 0, mz = 0, n = 0; S.forEach(function (m) { m.forEach(function (u) { mx += u.pos.x; mz += u.pos.z; n++; }); }); mx /= n; mz /= n;
        P = d.fp = { id: b.id, st: 'look', t: now, A: A, S: S, C: this._housesBy(g, b.cx, b.cz, C.R).filter(function (h) { return h.id !== b.id && !A.held[h.id] && h.n <= C.CELLS; }), H: [], k: 0, h: null, j: 0, si: 0, F: A.foes.slice(0, 24).map(function (f, i) { return { x: f.x, y: f.y, z: f.z, w: f.w * (0.3 + 0.7 * Math.min(1, 2 * (A.look && A.look[i] || 0))) }; }), load: null, posts: [], wait: 0 }; g._fplan122 = (g._fplan122 || 0) + 1;
        P.C.forEach(function (h) { h.d = hyp(h.x - mx, h.z - mz) + hyp(h.x - b.cx, h.z - b.cz) * 0.7; }); P.C.sort(function (p, q) { return p.d - q.d || p.id - q.id; });
      }
      if (P.st === 'look') {
        // which openings of those houses see which of his windows: one house a step
        if (!P.h) {
          var c = P.H.length < C.HOUSES && P.k < C.HOUSES * 2 ? P.C[P.k++] : null;
          if (!c) { P.st = 'plan'; P.load = new Float32Array(P.F.length); return false; }
          var h0 = this._house(g, c.gx, c.gz); if (h0.prop || h0.spots < 2 || g._knownFoeAt(d.team, h0.cx, h0.cz, Math.max(h0.x1 - h0.x0, h0.z1 - h0.z0) / 2 + 1, 60)) return false;
          P.h = h0; P.j = 0; h0.P122 = this._spots(g, h0).map(function (p) { return { key: p.key, x: p.x, z: p.z, L: p.L, e: p.e, door: p.kind === 'door', px: p.px, pz: p.pz, y: Math.max(p.y0 + 0.06, g.groundYAt(p.px, p.pz, p.L) + EYE_H), see: 0, n: 0 }; }); return false;
        }
        for (var left = C.LOOK, h = P.h; P.j < h.P122.length && left > 0; P.j++) for (i = 0, k = h.P122[P.j]; i < P.F.length; i++) {
          var f = P.F[i], fx = f.x - k.px, fz = f.z - k.pz, l = hyp(fx, fz); if (l > C.REACH || l < 1.5 || (EDGE_D[k.e][0] * fx + EDGE_D[k.e][1] * fz) / l < 0.25) continue;
          left--; if (g.sightClear(k.px, k.y, k.pz, f.x, f.y, f.z, null, true)) { k.see |= 1 << i; k.n++; }
        }
        if (P.j >= h.P122.length) { h.P122 = h.P122.filter(function (p) { return p.see; }); if (h.P122.length) P.H.push(h); P.h = null; }
        return false;
      }
      if (P.st === 'plan') { if (P.si < P.S.length) { this._fpGive(g, d, P, P.S[P.si++], now); return false; } P.st = 'go'; P.goT = now; P.H = P.S = null; }
      if (!P.posts.length) { d.fp = 0; return true; }
      if (P.T == null || now - P.T >= 0.45 || now < P.T) { P.T = now; P.n = P.there = 0; for (i = 0; i < P.posts.length; i++) { var r = this._toPost(g, P.posts[i], P.id, now); if (r >= 0) P.n++; if (r === 2) P.there++; } }
      if (P.up) return true; if (!(P.there >= P.n * C.MANNED || now - P.goT > (P.wait || C.WAIT))) return false; P.up = now; return true;
    },
    /** The houses about a point, without looking into them: [{ id, gx, gz (one cell of it), x, z (its middle), n (cells) }]. */
    _housesBy: function (g, x, z, R) {
      var S = g.structures, M = new Map(), x0 = Math.max(0, worldToCell(x - R)), x1 = Math.min(GRID - 1, worldToCell(x + R)), z0 = Math.max(0, worldToCell(z - R)), z1 = Math.min(GRID - 1, worldToCell(z + R)), out = [];
      for (var j = z0; j <= z1; j++) for (var i = x0; i <= x1; i++) { if (!S.has(i, j)) continue; var id = g._houseId119(i, j); if (!id) continue; var h = M.get(id); if (!h) M.set(id, h = { id: id, gx: i, gz: j, x: 0, z: 0, n: 0 }); h.x += cellCenter(i); h.z += cellCenter(j); h.n++; }
      M.forEach(function (h) { h.x /= h.n; h.z /= h.n; out.push(h); }); return out;
    },
    /** The house one section fires from, and its men's openings. */
    _fpGive: function (g, d, P, men, now) {
      var A = P.A, C = this.FP, me = this, F = P.F, src = [], i, k, at = function (u) { var x = worldToCell(u.pos.x) - A.x0, z = worldToCell(u.pos.z) - A.z0; return x < 0 || z < 0 || x >= A.w || z >= A.h ? -1 : z * A.w + x; };
      men = men.filter(function (u) { return u.alive && !u.downed && me.canSeat(u) && u.suppState !== 'Pinned' && u._cc().rank < 3; }).sort(function (p, q) { return me._gunOf(q) - me._gunOf(p) || p.id - q.id; });
      for (i = 0; i < men.length; i++) { k = at(men[i]); if (k >= 0 && A.ok[k]) src.push(k); } if (men.length < 2 || !src.length) return;
      // what one more rifle or gun with a line to those windows is worth: the first two rifles on a window much, the next little
      var to = -1, gain = function (see, load) { var m = 0; to = -1; for (var j = 0; j < F.length; j++) if ((see >> j) & 1) { var q = F[j].w * (load[j] <= 0 ? 1 : load[j] < C.NEED ? 0.9 : load[j] < 2 * C.NEED ? 0.3 : 0.08); if (q > m) { m = q; to = j; } } return m; };
      var here = P.load.slice(), v0 = 0; for (i = 0; i < men.length; i++) { k = at(men[i]); if (k < 0) continue; v0 += gain(A.M[k], here) * C.HERE * (0.5 + Math.min(0.8, men[i]._coverValue())); if (to >= 0) here[to] += this._gunOf(men[i]); }
      var Me = this._apFlow(g, A, src, d.b.id), best = null, bs = v0 + C.GAIN;
      for (var hi = 0; hi < P.H.length; hi++) {
        var h = P.H[hi], Q = h.P122, door = -1, dc = Infinity; if (!Q || !Q.length) continue;
        for (i = 0; i < h.cells.length; i++) { var hx = h.cells[i].x - A.x0, hz = h.cells[i].z - A.z0; if (hx < 0 || hz < 0 || hx >= A.w || hz >= A.h) continue; k = hz * A.w + hx; if (A.ok[k] && Me.c[k] < dc) { dc = Me.c[k]; door = k; } }
        if (door < 0) continue;
        // not across a street he looks at: SEEN u in sight at the most, from the first place out of sight on
        var is = 0, sn = 0, run = 0; for (k = door; k >= 0; k = Me.p[k]) { sn++; if (A.V[k] > this.CU.HID) { is++; run++; } else run = 0; } if ((is - run) * TILE > C.SEEN || run * TILE > 2 * C.SEEN) continue;
        var load = P.load.slice(), used = {}, per = {}, give = [], rest = [], v = -C.COST * dc;
        for (i = 0; i < men.length; i++) {
          var bp = -1, bv = 0.05, bk = -1; for (var j = 0; j < Q.length; j++) { var p = Q[j]; if (used[j] || (per[p.key] || 0) >= 2 || (P.used && P.used[p.key] >= 2)) continue; var m = gain(p.see, load); if (m <= 0.05) continue; m += p.L * 0.05 + p.n * 0.02 - (p.door ? 0.1 : 0) - (per[p.key] || 0) * 0.04; if (m > bv) { bv = m; bp = j; bk = to; } }
          if (bp < 0) { rest.push(men[i]); continue; } used[bp] = 1; per[Q[bp].key] = (per[Q[bp].key] || 0) + 1; load[bk] += this._gunOf(men[i]); v += bv; give.push([men[i], Q[bp]]);
        }
        if (v > bs) { bs = v; best = { h: h, door: door, way: sn * TILE, load: load, give: give, rest: rest, per: per }; }
      }
      if (!best) { P.load = here; return; }
      P.wait = Math.max(P.wait || 0, clamp(best.way / 0.45 + 15, 30, C.WAIT)); P.load = best.load; g._fposts122 = (g._fposts122 || 0) + best.give.length; var To = this._apFlow(g, A, [best.door], d.b.id), U = P.used || (P.used = {}); for (k in best.per) U[k] = (U[k] || 0) + best.per[k];
      // who has no opening of his own goes in with them, to a room at the back
      var back = best.h.cells.filter(function (c) { return me._stands(g, c.x, c.z, 0); }); for (i = 0; i < best.rest.length && back.length; i++) { var c = back[i % back.length]; best.give.push([best.rest[i], { key: c.z * GRID + c.x, L: 0, px: cellCenter(c.x), pz: cellCenter(c.z), back: true }]); }
      for (i = 0; i < best.give.length; i++) {
        var u = best.give[i][0], s = best.give[i][1], a = [], w = at(u); if (w >= 0 && To.c[w] < Infinity) { a.push(w); while (w !== best.door && To.p[w] >= 0 && a.length < 400) { w = To.p[w]; a.push(w); } }
        u._post122 = { id: P.id, h: best.h.id, key: s.key, x: s.px, z: s.pz, L: s.L, pts: this._apPts(A, a), n: 0, t: now, at: null, back: !!s.back, task: u.squad && u.squad._task, s: now }; u._ap122 = null; P.posts.push(u);
      }
    },
    /** Cells of the map as a way to walk: the turns only. */
    _apPts: function (A, a) { var pts = [], lx = 0, lz = 0; for (var k = 1; k < a.length; k++) { var X = a[k] % A.w, Z = a[k] / A.w | 0, dx = X - a[k - 1] % A.w, dz = Z - (a[k - 1] / A.w | 0); if (pts.length && dx === lx && dz === lz) pts.pop(); pts.push({ x: cellCenter(A.x0 + X), z: cellCenter(A.z0 + Z), lvl: 0 }); lx = dx; lz = dz; } return pts; },
    /** To his post, or at it: 2 there, 1 on his way, 0 waiting to go on, -1 it is not his any more. */
    _toPost: function (g, u, id, now) {
      var q = u._post122; if (!q || q.id !== id) return -1; var T = u.squad && u.squad._task; q.s = now;
      if (!u.alive || u.downed || u._cc().rank >= 3 || u._assault || u._stack || (q.at != null && u._strSpot !== q.key) || (T && q.task && T !== q.task && T.kind !== q.task.kind)) { this._unpost(u); return -1; }
      if (u._strSpot === q.key && g._atStrSpot(u) && hyp(u.pos.x - q.x, u.pos.z - q.z) < 0.9) { if (q.at == null) { q.at = now; u.path = []; u.hold = true; u._shG122 = null; u._close122 = null; if (u.state === 'move' || u.state === 'advance') u.state = 'idle'; if (u.posture === 'normal') u.posture = 'defend'; u.anchor.copy(u.pos); } }
      if (q.at != null) { u._gunSpot = u._gunSpot && u._gunSpot.s122 != null ? u._gunSpot : { x: u.pos.x, z: u.pos.z, s122: now }; u._gunSpot.s122 = now; return 2; }
      if (u.suppState === 'Pinned') return 0; var inn = this.inHouse(g, u, q.h);
      if (u.path.length && now - q.t < 45 && (!inn || u._strSpot === q.key)) { this._up(u); u._close122 = now; if (u._strSpot == null) this._claim(u, q.x, q.z, now); return 1; }
      if (now - q.t < 1 && q.n) return 0; if (++q.n > 5 || (q.n > 1 && this._enemyIn(g, u, q.h))) { u._post122 = null; if (u._strSpot === q.key) { u._strSpot = null; u.hold = false; } return -1; }
      q.t = now; u._assault = null; u.target = null; u.groundAtk = null; u.hold = false; u.queue = [];
      if (inn || !q.pts || !q.pts.length) {
        var was = g._aiOrders, ex = u.explicit; g._aiOrders = true; try { u.orderMove(q.x, q.z, false, 'fast', q.L); } finally { g._aiOrders = was; }
        u.explicit = ex; if (u._pathPartial || !u.path.length) { if (!(u.lvl === q.L && hyp(u.pos.x - q.x, u.pos.z - q.z) < 0.9)) { u.path = []; u.state = 'idle'; return 0; } } u._strSpot = q.key;
      } else {
        var near = 0, bd = Infinity; for (var i = 0; i < q.pts.length; i++) { var l = hyp(q.pts[i].x - u.pos.x, q.pts[i].z - u.pos.z); if (l < bd) { bd = l; near = i; } }
        u._strSpot = null; u._gunSpot = { x: q.x, z: q.z, s122: now }; u.anchor.set(q.x, 0, q.z); u._anchorL = { x: q.x, z: q.z, L: 0 }; if ((u.lvl | 0) > 0) u._setPathTo(q.x, q.z, q.L); else { u.path = q.pts.slice(q.n > 1 ? near : 0).map(function (p) { return { x: p.x, z: p.z, lvl: 0 }; }); u.pathIdx = 0; } u.state = 'move'; u.moveMode = 'fast';
      }
      u._close122 = now; this._up(u); if (u._commitMove) u._commitMove(12); return 1;
    },
    /** His window is not his any more: with it goes the hold it put on him. */
    _unpost: function (u) { var q = u._post122; if (!q) return; if (u._strSpot === q.key) u._strSpot = null; if (u._strSpot == null && (q.at != null || u._strSpot === q.key)) u.hold = false; u._post122 = null; },
    /** The section's own covering party leaves its windows to follow the others in; the neighbours keep theirs till their section has another job. */
    _fpFree: function (men) { for (var i = 0; i < men.length; i++) this._unpost(men[i]); },
    /** THE NEIGHBOURS FIRE HIM IN: the computer's sections near the house with nothing else to do (in reserve, or told to fire on it; two at most, the
     *  nearest) take the drill's windows as its own covering party does. The player's other sections are his to order. */
    HELP: 45,
    /** WHO HAS NO WINDOW ON THE PARTY'S WAY fires on the others he can see from where he is: the enemy's, known or likely, that look at him. The fire fight
     *  begins when the first man is at his window, not when the party gets up: before this the supporting sections stood idle for 60 % of an assault. */
    _idle: function (g, d, men, now) {
      if (!this.FP.IDLE) return; var I = d.idl || (d.idl = { T: -9, d2: null, vis: null, key: '' }); if (now >= I.T && now - I.T < 0.9) return; I.T = now;
      var L = men.filter(function (u) { return u.alive && !u.downed && !u.path.length && !u._stack && !u._assault && u._jump122 == null && u.suppState !== 'Pinned' && !(u._lay122 && d.thr && d.thr.indexOf(u._lay122) >= 0) && !(u.target && g.hasLOS(u, u.target)); });
      if (!L.length) return; var n = Math.min(this.FP.IDLE, L.length), P = [], cx = 0, cz = 0, key = '';
      for (var i = 0; i < n; i++) { var u = L[Math.floor((i + 0.5) * L.length / n)]; P.push({ x: u.pos.x, z: u.pos.z, y: u.pos.y + 0.2 }); cx += u.pos.x / n; cz += u.pos.z / n; key += (worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x)) * 4 + (u.lvl | 0) + ','; }
      if (key !== I.key || !I.d2) { I.key = key; I.vis = new Map(); I.d2 = Object.create(d); I.d2.thr = null; I.d2.thrT = -9; I.d2.E = 0; }
      this._lay(g, L, this._threats(g, d.team, I.d2, { id: d.b.id, P: P, cx: cx, cz: cz, len: 0, step: this.WAY.FULL, vis: I.vis }, now), now);
    },
    _help: function (g, d, sq, now) {
      var L = this._helpers(g, d, sq, now);
      if (this.FP.IDLE && d.told && d.told.cover) { var me = this, id = []; d.told.cover.forEach(function (u) { if (u.alive && !d.told.go.has(u) && !me.inHouse(g, u, d.b.id)) id.push(u); }); L.forEach(function (h) { id = id.concat(h.men); }); this._idle(g, d, id, now); }
      if (!d.thr || !d.thr.length) return;
      for (var i = 0; i < L.length; i++) {
        var s = L[i].q; s._hlp122 = { d: d, t: now }; if (s._layT122 != null && now >= s._layT122 && now - s._layT122 < 0.45) continue;
        s._layT122 = now; this._dash(L[i].men, now); this._ours(L[i].men, now); this._shift(g, this._lay(g, L[i].men, d.thr, now), d.thr, now);
      }
    },
    /** The section stands and fires: the bound that brought it here is over, and a man lying in the open street with a window
     *  looking at him goes to cover he can fire from. */
    _halt: function (g, live) { for (var i = 0; i < live.length; i++) { var u = live[i]; if (u._assault) { u._assault = null; if (!u._stack && !u._inRoom()) { u.path = []; u.state = 'idle'; } u.hold = false; } } },
    _bare: function (g, men, thr) { return men.filter(function (u) { return !u._post122 && u._strSpot == null && !u._inRoom() && u._coverValue() < 0.3; }); },
    /** On his feet and running, short of being pinned: a man sent somewhere by the drill does not crawl there. */
    _up: function (u) { if (u.suppState === 'Pinned') return; if (u.posture !== 'normal') u.posture = 'normal'; u._proneReflex = false; u._downNoCover = false; if (u.moveMode !== 'fast' && u.moveMode !== 'sneak') u.moveMode = 'fast'; },
    /** Those on their way to a firing place are kept running; who is there is no longer on his way. */
    _dash: function (men, now) { for (var i = 0; i < men.length; i++) { var u = men[i]; if (u._shG122 == null) continue; if (!u.path.length || now - u._shG122 > 40) u._shG122 = null; else { this._up(u); if (u._gunSpot) this._claim(u, u._gunSpot.x, u._gunSpot.z, now); } } },
    /** HIS OWN WINDOW TO KEEP SHUT (`_lay` gave him `groundAtk.w122`; from `Unit._updateGroundAttack`): aimed at that window, a round spent when it is
     *  fired. The beaten zone's rules held most of a section's fire: a corridor five metres wide had to be clear of our own, asked AFTER the round was taken
     *  from the clip, eight times a second. Here the way is asked in three dimensions (`clearTo`); with one of ours in it, a window over him. */
    winFire: function (u, ga) {
      var g = u.game, W = ga.w122, k = u.def.kind; if (!W || !(k === 'rifle' || k === 'hmg' || k === 'officer' || k === 'engineer' || k === 'sniper')) return false;
      if (u.cd > 0) return true;
      var m = { pos: new THREE.Vector3(W.x, W.y, W.z), def: { size: 0 }, lvl: W.L, mk122: W.e };
      if (!ga.free122 && !this.clearTo(u, m)) { m = this.houseMark(g, u, W.x, W.z, W.L + 1); if (!m) { u.cd = 0.3; return true; } }
      if (!u._spendRound()) { if (!(u.reloadT > 0 || u._switchT > 0 || u._bayoT > 0 || u.mag > 0)) { u.groundAtk = null; u.state = 'idle'; } return true; }
      u.attackPlayT = u._attackAnimDur();
      g.projectiles.fireBullet(u, m, { dmg: u.def.dmg, spread: k === 'rifle' ? 0.03 : 0.045, mg: k !== 'rifle', heavy: u.def.heavyMg });
      if (g.effects) g.effects.muzzleFlash(u._gunPos(), 0.5);
      if (k === 'rifle') { if (g.sfx) g.sfx.rifle(u.pos, u.def); u.recoilT = 0.16; } else if (g.sfx) g.sfx.mg(u.pos, u.def.heavyMg, 1 / Math.max(0.02, u.def.atkTime || 0.1), u.def);
      u.cd = u._gunCadence(); return true;
    },
    /** A man who can see none of them: the best place within 30 m he can fire on the worst from. One man a call, the machine guns first (a gun with no
     *  window to fire at is the best weapon of the platoon doing nothing; it is carried once in 25 s at most, a rifleman goes once in ten). */
    _shift: function (g, men, thr, now) {
      var T = thr.filter(function (t) { return !t.veh; }).sort(function (p, q) { return q.w * (1.2 - q.hot) - p.w * (1.2 - p.hot); }).slice(0, 2), me = this; if (!T.length) return null;
      var gun = function (q) { return q.def.kind === 'hmg' ? 2 : q.def.autoRifle ? 1 : 0; };
      var u = men.filter(function (q) { return (!KIND_EMPLACED.has(q.def.kind) || q.def.kind === 'hmg') && !q.path.length && !q._post122 && !(q._shiftT122 > now) && q._strSpot == null && !((q._shN122 | 0) >= 2 && q._shId122 === thr.id122); }).sort(function (p, q) { return gun(q) - gun(p); })[0]; if (!u) return null;
      u._shiftT122 = now + (u.def.kind === 'hmg' ? 25 : 10); var gx = worldToCell(u.pos.x), gz = worldToCell(u.pos.z), C = [];
      if (u._shId122 !== thr.id122) { u._shId122 = thr.id122; u._shN122 = 0; } var far = hyp(u.pos.x - T[0].win.x, u.pos.z - T[0].win.z) + TILE, rr = u._shN122 ? 8 : 5;      // (not away from them; the second time he looks further)
      for (var dz = -rr; dz <= rr; dz++) for (var dx = -rr; dx <= rr; dx++) { var x = gx + dx, z = gz + dz; if (!inGrid(x, z) || !g.pathfinder.passable(x, z) || hyp(cellCenter(x) - T[0].win.x, cellCenter(z) - T[0].win.z) > far) continue; C.push({ x: x, z: z, s: g._coverAtCell(x, z) * 1.6 - hyp(dx, dz) * 0.14 + (this._hid(g, x, z) ? 0.8 : 0) }); }
      C.sort(function (p, q) { return q.s - p.s || p.z - q.z || p.x - q.x; });
      for (var i = 0, n = 0; i < C.length && n < 18; i += 1 + (i > 8 ? 2 : 0), n++) {
        var c = C[i], wx = cellCenter(c.x), wz = cellCenter(c.z), y = g.groundYAt(wx, wz, 0) + 0.25;
        if (!T.some(function (t) { return g.sightClear(wx, y, wz, t.win.x + (t.win.nx || 0) * 0.4, t.win.y, t.win.z + (t.win.nz || 0) * 0.4, null, true); })) continue;
        u.target = null; u.groundAtk = null; u.hold = false; u._setPathTo(wx, wz); if (!u.path.length || u._pathPartial) { u.path = []; continue; }
        u.state = 'advance'; u.explicit = false; u.moveMode = 'fast'; u._shG122 = now; u._shN122 = (u._shN122 | 0) + 1; this._claim(u, wx, wz, now); this._up(u); if (u._commitMove) u._commitMove(10); g._shift122 = (g._shift122 || 0) + 1; return u;
      }
      return null;
    },
    /** SMOKE WHERE IT IS WORTH MOST: of the points between the way and each window still open on it, the one from which a cloud hides
     *  the most of it from the most of them. A grenade if a man of the section is within a throw, else a mortar's bomb. */
    _screen: function (g, d, live, thr, lane, now) {
      if (!g.smoke || (d.smokeN | 0) >= this.WAY.SMOKES || now - (d.smokeT || -99) < 3) return false;
      var O = thr.filter(function (t) { return t.open > 0 && t.hot < 0.8; }), me = this; if (!O.length || !lane.P.length) return false;
      var team = live[0].team, hand = live.filter(function (u) { return u.smokeAmmo > 0 && u.suppState !== 'Pinned' && !u._stack && KIND_EMPLACED.has(u.def.kind) === false; }), tube = null, i, j, k;
      for (i = 0; i < g.units.length; i++) { var q = g.units[i]; if (q.alive && !q.downed && q.team === team && q.smokeAmmo > 0 && (q.def.kind === 'mortar') && !q.path.length && !(q._smk122 > now)) { var qd = hyp(q.pos.x - lane.cx, q.pos.z - lane.cz); if (qd < (q.def.rng || 0) && qd > (q.def.minRng || 0) + 4) { tube = q; break; } } }
      var best = null, bs = 0.35, tryAt = function (x, z, R, who, cost) {
        var s = 0; for (var a = 0; a < O.length; a++) for (var c = 0; c < lane.P.length; c++) {
          if (!((lane.vis.get(O[a].k) >> c) & 1)) continue; var p = lane.P[c], w = O[a].win, vx = p.x - w.x, vz = p.z - w.z, l2 = vx * vx + vz * vz || 1, t = Math.max(0, Math.min(1, ((x - w.x) * vx + (z - w.z) * vz) / l2)), h = hyp(w.x + vx * t - x, w.z + vz * t - z);
          if (h < R * 0.86) s += O[a].w * (1 - O[a].hot) / lane.P.length;
        }
        s -= cost; if (s > bs) { bs = s; best = { x: x, z: z, who: who }; }
      };
      for (i = 0; i < O.length && i < 5; i++) for (j = 0; j < lane.P.length; j += 2) {
        var P = lane.P[j], W = O[i].win, l = hyp(W.x - P.x, W.z - P.z) || 1;
        for (k = 0; k < 2; k++) {
          var r = Math.min(k ? 6 : 3, l * 0.5), x = P.x + (W.x - P.x) / l * r, z = P.z + (W.z - P.z) / l * r, near = null, nd = this.WAY.HAND;
          for (var h = 0; h < hand.length; h++) { var hd = hyp(hand[h].pos.x - x, hand[h].pos.z - z); if (hd < nd) { nd = hd; near = hand[h]; } }
          if (near) tryAt(x, z, this.WAY.HAND_R, near, 0);
          if (tube) tryAt(x, z, this.WAY.TUBE_R, tube, 0.3);
        }
      }
      if (!best) return false;
      d.smokeT = now; d.smokeN = (d.smokeN | 0) + 1; if (best.who.smokeAmmo !== Infinity) best.who.smokeAmmo -= 1; if (best.who === tube) tube._smk122 = now + 12;
      g.projectiles.fireSmoke(best.who, best.x, best.z); g._screen122 = (g._screen122 || 0) + 1; return true;
    },

    // ---- CLOSING UP: THE RUSH IS THE LAST LEG (window 2) ----------------------------
    /* A run is 0.45 u/s over a ruined town's rubble (1.8 m/s): from 22 u off, where the drill used to start it, 49 seconds in the open
     * under every window of the street, and RUSH_MAX is 45. Nobody ever got there. So the section first CLOSES UP: over a map of
     * what the enemy it knows of can see (`V`: the weight of the windows that look at each cell, looked at a few lines a step),
     * the way that costs least (time, and time in sight) to the best place within LAST u of a way into the house, out of
     * sight if there is one: a room across the street, a corner, a yard. Each man walks his own way there, at a run where he can
     * be seen. The fire, the smoke and the rush are then about one short leg, and few windows look at it. No enemy known, no
     * way in, or nowhere to go: straight to the fire, as before. */
    CU: { FAR: 45, LAST: 9, PAD: 10, HOLE: 2, DOOR: 10, EARLY: 1, LOOK: 70, FOES: 8, SEE: 3, ROOM: 0.35, HID: 0.25, T: 15, PACE: 0.4, TMAX: 170, LAG: 10, MAX: 64, SUSF: 6, SUS: 0.5, AGAIN: 3, LEGS: 6, LEG: 10, REST: 0.45, RESTS: 16, WAITS: 45, WMEN: 6, SUSQ: 0.04, SUSA: 1, STILL: 90 },
    /* HE GETS HIS BREATH OUT OF SIGHT. A blown man goes at a third of a walk, and he does not recover while he goes (`Unit._updateFatigue`). The section's own rule puts him on the ground
     * for a few seconds; the drill, which lets nobody lie down short of the wall he is running for, drove him on all the way to the start line too: at Ortona (seed 71) a party of four took
     * ninety seconds over forty metres and came there at the end of its strength, and four fifths of all the time sections spent closing up was this. Fifteen seconds' rest and they run it.
     * So: winded (AT) he halts in a place the enemy does not see, and half-way to it (EDGE) if his way comes in sight within AHEAD u; till he has it back (TO), MAX s at most. Blown in the
     * open he lies where he is till his legs carry him, as everybody does. */
    BR: { AT: 0.7, TO: 0.25, EDGE: 0.45, AHEAD: 7.5, MAX: 25, SAME: 12, FAR: 1.25, MAXT: 600, WORK: 300, HAND: 10, NEARBY: 5, HAND_S: 8 },
    _breath: function (g, A, u, now) {
      var B = this.BR, ft = u.fatigue || 0, me = this; if (!B.AT) return false;
      var at = function (x, z) { var i = worldToCell(x) - A.x0, j = worldToCell(z) - A.z0; return i < 0 || j < 0 || i >= A.w || j >= A.h ? 0 : A.V[j * A.w + i] || 0; }, seen = at(u.pos.x, u.pos.z) > this.CU.HID;
      if (u._br122 != null) { if (now >= u._br122 && now - u._br122 < B.MAX && (seen ? u._fatigued() : ft > B.TO)) { if (u.path.length) u.path = []; return true; } u._br122 = null; return false; }
      var rest = u._fatigued() || (!seen && ft >= B.AT);
      if (!rest && !seen && ft >= B.EDGE && u.path.length) {
        var x = u.pos.x, z = u.pos.z, s = 0, k = u.pathIdx | 0;
        while (s < B.AHEAD && k < u.path.length && !rest) { var w = u.path[k], l = hyp(w.x - x, w.z - z); if (l < 1e-3) { k++; continue; } var m = Math.min(TILE, l); x += (w.x - x) / l * m; z += (w.z - z) / l * m; s += m; if (m === l) k++; if (at(x, z) > me.CU.HID) rest = true; }
      }
      if (!rest) return false; u._br122 = now; u.path = []; if (u.state === 'move') u.state = 'idle'; if (u._ap122) u._ap122.r = (u._ap122.r | 0) + 1; g._breath122 = (g._breath122 || 0) + 1; return true;
    },
    /** AN ENEMY AT ARM'S LENGTH IS FOUGHT. A man on his way to the start line fires at nobody, which is right for a window across the street, the base of fire's business, and wrong for a man who
     *  stands in the next yard: at Cologne 41 of 45 who fell on that way fell to somebody less than forty metres off. In the open within HAND u, anywhere within NEARBY u, and in his sight: he
     *  stops and shoots, HAND_S s at most, and goes on. */
    _atHand: function (g, u, now) {
      var B = this.BR, G = g.unitGrid, T = null, bd = Infinity, i; if (!B.HAND || !G) return false;
      if (u._hd122 != null && now >= u._hd122 && now - u._hd122 > B.HAND_S) { if (now - u._hd122 < B.HAND_S + 4) return false; u._hd122 = null; }      // (long enough; four seconds on his way before the next)
      var L = G.query(u.pos.x, u.pos.z, B.HAND, this._hdL || (this._hdL = []));
      for (i = 0; i < L.length; i++) {
        var e = L[i]; if (!e.alive || e.downed || e.surrendered || e.def.vehicle || !(e.team > 0) || !areHostile(u.team, e.team)) continue;
        var d = hyp(e.pos.x - u.pos.x, e.pos.z - u.pos.z); if (d > B.HAND || d >= bd || (d > B.NEARBY && this._hid(g, worldToCell(e.pos.x), worldToCell(e.pos.z)))) continue;
        if (g.hasLOS(u, e)) { bd = d; T = e; }
      }
      if (!T) { u._hd122 = null; return false; }
      if (u._hd122 == null) { u._hd122 = now; if (u._ap122) u._ap122.r = (u._ap122.r | 0) + 1; g._hand122 = (g._hand122 || 0) + 1; }
      if (u.path.length) u.path = []; if (u.state === 'move') u.state = 'idle'; if (u.posture === 'normal') u.posture = 'defend'; u.hold = true; u._jump122 = now; u.target = T; return true;      // (`_apSend` sends him on, `keepers` lets him go if the drill ends)
    },
    /** His section is at a house and he has a place in it: he does not walk off to the last noise (`Unit.think`), neither while they wait for the fire nor on the way. */
    placed: function (u) { if (this.bound(u)) return true; var d = this._drOf(u); return !!(this.BR.AT && d && d.b && !d.over && !u._keep122 && (d.phase === 'close' || d.phase === 'fire') && this._his(u, d)); },
    /** Which houses this side has been through, and when. (A new battle knows nothing of the last one's.) */
    _been: function (g, team) { var M = g._been122; if (!M || M.S !== g.structures || g.time < M.at) M = g._been122 = { S: g.structures, at: 0 }; M.at = g.time; return M[team] || (M[team] = {}); },
    /** THE NEXT HOUSE OF A PLACE TO LOOK THROUGH (`taken122`, and the drill's own search): the nearest to (x, z) that has a room inside the circle (cx, cz, r) and that nobody of ours has been in for
     *  SEARCH s, or null. Two of ours standing in one count as having been in it. */
    nextHouse: function (g, team, cx, cz, r, x, z, skip) {
      var S = g.structures; if (!S || !S.any) return null;
      var W = this._been(g, team), now = g.time, keep = this.DR.SEARCH || 180, R = Math.ceil(r / TILE), gx = worldToCell(cx), gz = worldToCell(cz), n = {}, i, u, id, bx = null, bz = 0, bd = Infinity;
      for (i = 0; i < g.units.length; i++) { u = g.units[i]; if (u.team !== team || !u.alive || u.downed || u.def.vehicle || hyp(u.pos.x - cx, u.pos.z - cz) > r + 12) continue; id = this._hid(g, worldToCell(u.pos.x), worldToCell(u.pos.z)); if (id && (n[id] = (n[id] || 0) + 1) > 1) W[id] = now; }
      for (var dz = -R; dz <= R; dz++) for (var dx = -R; dx <= R; dx++) {
        var c = gx + dx, e = gz + dz; if (!inGrid(c, e) || !S.has(c, e) || hyp(cellCenter(c) - cx, cellCenter(e) - cz) > r) continue;
        id = this._hid(g, c, e); if (!id || id === skip || (W[id] != null && now - W[id] < keep && now >= W[id])) continue;
        var s = hyp(cellCenter(c) - x, cellCenter(e) - z); if (s < bd && this._roofed(g, c, e) && S.standable(c, e, 0)) { bd = s; bx = c; bz = e; }
      }
      return bx == null ? null : this._house(g, bx, bz);
    },
    /** House `id` has been looked through by this side. */
    lookedIn: function (g, team, id) { if (id) this._been(g, team)[id] = g.time; },
    /** HE IS STILL IN THE CIRCLE. A flag goes to the side that stands in its circle alone. At Cologne (seed 61) two sections held the house at it for two minutes with nobody in sight, the flag
     *  stayed the enemy's, and the platoon had "taken" the place. Contested, and nobody known: the nearest house of the circle that nobody of ours has been in for SEARCH s, or null. */
    _search: function (g, team, t, b, now) {
      var V = g.victoryPoints || [], S = g.structures, v = null, i, D = this.DR; if (!D.SEARCH || !S || !S.any) return null;
      for (i = 0; i < V.length; i++) if (hyp(V[i].x - t.x, V[i].z - t.z) < 3) { v = V[i]; break; }
      if (!v || v.owner === team || (!v._contested && !(g.taken122 === true && !this._onFlag(g, team, v)))) return null;
      return this.nextHouse(g, team, v.x, v.z, v.r, b.cx, b.cz, b.id);
    },
    /** Is a man of ours inside the circle of this flag? */
    _onFlag: function (g, team, v) { return g.units.some(function (u) { return u.alive && !u.downed && u.team === team && hyp(u.pos.x - v.x, u.pos.z - v.z) <= v.r; }); },
    /** ONE OF THESE SECTIONS IS AT A HOUSE AND NOT IN POSSESSION OF IT YET (`KIND.assault` of deploy122.js). An arrow was over when nobody had been seen on the place for a few seconds
     *  and a section stood near it: at Cologne (seed 61) with the storm party three metres short of a house nobody had been in, and the platoon held the ground before it for the
     *  other twenty-three minutes. And after 200 s it went back to the fire, whoever was at the door. WORK s from the beginning of the drill at most. */
    atWork: function (g, recs) {
      var W = this.BR.WORK, now = g.time, me = this; if (!W || g.drill122 !== true) return false;
      return recs.some(function (r) { var d = r.sq && r.sq._dr122; return !!(d && d.b && !d.over && d.task && d.task === r.sq._task && (d.phase === 'close' || d.phase === 'fire' || d.phase === 'rush' || d.phase === 'in' || (d.phase === 'held' && !!me._search(g, d.team != null ? d.team : r.live && r.live[0] ? r.live[0].team : 0, d.task, d.b, now))) && now >= d.at && now - d.at < 2 && now - d.t0 < W); });
    },
    /** Section `sq` is at its house: its task is not thrown away for being four minutes old (`Game._runSquadTasks`); after MAXT s it is. */
    atIt: function (sq, now) { var d = sq._dr122; return !!(this.BR.SAME && d && !d.over && d.phase && d.task && d.task === sq._task && now >= d.at && now - d.at < 2 && now - d.t0 < this.BR.MAXT); },
    _apNew: function (g, d, out, team, now) {
      var b = d.b, C = this.CU, i, x0 = worldToCell(b.x0 + 0.1) - C.PAD, x1 = worldToCell(b.x1 - 0.1) + C.PAD, z0 = worldToCell(b.z0 + 0.1) - C.PAD, z1 = worldToCell(b.z1 - 0.1) + C.PAD;
      var all = out; d.team = team; if ((!d.fp || out.length < 8) && out.length && out[0].squad) this._helpers(g, d, d.sq || out[0].squad, now).forEach(function (h) { all = all.concat(h.men); });
      for (i = 0; i < all.length; i++) { var gx = worldToCell(all[i].pos.x), gz = worldToCell(all[i].pos.z); x0 = Math.min(x0, gx - 3); x1 = Math.max(x1, gx + 3); z0 = Math.min(z0, gz - 3); z1 = Math.max(z1, gz + 3); }
      // (one man far behind does not stretch the map out of all size: the ground within half of MAX of the house, and he is not in the plan)
      var hx = worldToCell(b.cx), hz = worldToCell(b.cz), H = C.MAX / 2; x0 = Math.max(1, x0, hx - H); z0 = Math.max(1, z0, hz - H); x1 = Math.min(GRID - 2, x1, hx + H - 1); z1 = Math.min(GRID - 2, z1, hz + H - 1);
      var A = d.ap = { id: b.id, st: 'look', x0: x0, z0: z0, w: x1 - x0 + 1, h: z1 - z0 + 1, k: 0, t: now, foes: [], held: {} };
      var F = g._foesKnown119(team, b.cx, b.cz, C.FAR, this.DR.KNOW_S, 40).filter(function (f) { return f.o && f.o.def; }); F.sort(function (p, q) { return p.d2 - q.d2; });
      for (i = 0; i < F.length && A.foes.length < C.FOES; i++) { var o = F[i].o, df = o.def, h = this._hid(g, worldToCell(F[i].x), worldToCell(F[i].z)); if (h) A.held[h] = 1; A.foes.push({ x: F[i].x, y: F[i].y, z: F[i].z, w: df.vehicle ? 2 : df.kind === 'hmg' || df.heavyMg || df.autoRifle ? 2.2 : 1 }); }
      A.known = F.length; A.quick = !!C.SUSQ && !F.length && (!C.STILL || (((d.sq || (out[0] && out[0].squad)) || {})._still122 || 0) >= C.STILL) && !(C.SUSA && g._knownFoeAt(team, b.cx, b.cz, this.WAY.ABOUT, 120));      // (NOBODY KNOWN ABOUT THE HOUSE, and the section has been at its houses for STILL s without a sign of him: straight there at a run. The first house of a quiet street is not an empty one: straight at it cost 7.0 men a street for 5.8, seeds 51-52. Every window of the street might hide somebody, and to go round them all took a minute and a half to a house forty metres off, a third of all closings-up at Ortona. The first man seen, and the way is chosen anew)
      if (A.foes.length < C.SUSF) this._apSuspect(g, b, A, out, team);
      if (!A.foes.length || A.w > C.MAX || A.h > C.MAX) A.st = 'none'; else { A.V = new Float32Array(A.w * A.h); A.M = new Int32Array(A.w * A.h); }
      return A;
    },
    /** HE HAS NOT SHOWN HIMSELF, AND HE IS SOMEWHERE. The windows he may be at: the target's own and those of the biggest houses about it that
     *  none of ours stands in, one or two a house, high up and looking our way, at SUS of a man's weight each. */
    _apSuspect: function (g, b, A, out, team) {
      var C = this.CU, mx = 0, mz = 0, i, j, ours = {}, me = this; for (i = 0; i < out.length; i++) { mx += out[i].pos.x / out.length; mz += out[i].pos.z / out.length; }
      for (i = 0; i < g.units.length; i++) { var u = g.units[i]; if (u.alive && !u.downed && u.team === team && !u.def.vehicle && hyp(u.pos.x - b.cx, u.pos.z - b.cz) < 60) { var h = this._hid(g, worldToCell(u.pos.x), worldToCell(u.pos.z)); if (h) ours[h] = 1; } }
      var L = this.inRect({ x0: b.cx - 20, z0: b.cz - 20, x1: b.cx + 20, z1: b.cz + 20 }).filter(function (q) { return q.id !== b.id && !ours[q.id] && q.spots >= 4 && hyp(q.cx - mx, q.cz - mz) > 8; }).slice(0, 4); L.unshift(b);
      for (i = 0; i < L.length; i++) {
        var P = this._spots(g, L[i]).map(function (p) { var l = hyp(mx - p.ox, mz - p.oz) || 1; return { p: p, s: (EDGE_D[p.e][0] * (mx - p.ox) + EDGE_D[p.e][1] * (mz - p.oz)) / l + p.L * 0.15 }; }).filter(function (q) { return q.s > 0.2 && q.p.kind !== 'door'; }).sort(function (p, q) { return q.s - p.s || p.p.key - q.p.key; });
        for (j = 0; j < P.length && j < (i ? 1 : 2); j++) { var w = P[j * Math.max(1, Math.floor(P.length / 2))].p; A.foes.push({ x: w.px, y: g.groundYAt(w.px, w.pz, w.L) + EYE_H, z: w.pz, w: A.quick ? C.SUSQ : C.SUS, sus: true, p: w }); }
      }
    },
    /** Can a man on foot stand in cell (x, z)? Not in house `no`, nor in one the enemy is known in. */
    _apCell: function (g, A, x, z, no) {
      if (x < A.x0 || z < A.z0 || x >= A.x0 + A.w || z >= A.z0 + A.h || !g.terrain.typePassable(x, z)) return false;
      var O = g.obstacles, h = this._hid(g, x, z); if (O.blocked(x, z) && !(O.footThrough && O.footThrough(x, z))) return false;
      return h !== no && !A.held[h] && (!g.structures.has(x, z) || g.structures.standable(x, z, 0));
    },
    /** A few of the lines from the enemy's known places to the cells, two cells a side to a sample. True when all are looked at. */
    _apLook: function (g, A, k) {
      var C = this.CU, nx = Math.ceil(A.w / 2), n = nx * Math.ceil(A.h / 2), left = C.LOOK * (k || 1);
      for (; A.k < n && left > 0; A.k++) {
        var i = (A.k % nx) * 2, j = ((A.k / nx) | 0) * 2, x = cellCenter(A.x0 + i), z = cellCenter(A.z0 + j), v = 0, y = g.terrain.heightAt(x, z) + 0.3, see = 0;
        for (var f = 0; f < A.foes.length; f++) { var e = A.foes[f], l = hyp(e.x - x, e.z - z); if (l > 70) continue; left--; if (g.sightClear(e.x, e.y, e.z, x, y, z, null, true)) { v += e.w * (1 - l / 140); see |= 1 << f; } }
        for (var p = 0; p < 2; p++) for (var q = 0; q < 2; q++) if (i + p < A.w && j + q < A.h) { A.V[(j + q) * A.w + i + p] = v * (this._hid(g, A.x0 + i + p, A.z0 + j + q) ? C.ROOM : 1); A.M[(j + q) * A.w + i + p] = see; }
      }
      return A.k >= n;
    },
    /** The cheapest way from the cells `src` to every cell of the map: {c: cost, l: length in cells, p: the next cell towards `src`}. */
    _apFlow: function (g, A, src, no, c0) {
      var n = A.w * A.h, c = new Float32Array(n).fill(Infinity), l = new Float32Array(n), p = new Int32Array(n).fill(-1), ok = A.ok, hk = [], hv = [], S = g.structures, C = this.CU, me = this, i;
      if (!ok) { ok = A.ok = new Uint8Array(n); A.sp = new Float32Array(n); for (i = 0; i < n; i++) { var x = A.x0 + i % A.w, z = A.z0 + (i / A.w | 0); ok[i] = me._apCell(g, A, x, z, no) ? 1 : 0; A.sp[i] = (me._hid(g, x, z) ? 1.25 : 1) / Math.max(0.35, g.terrain.speedAt(x, z)) * (1 + C.SEE * A.V[i]); } }
      var push = function (k, v) { var a = hk.length; hk.push(k); hv.push(v); while (a) { var b = (a - 1) >> 1; if (hk[b] <= k) break; hk[a] = hk[b]; hv[a] = hv[b]; a = b; } hk[a] = k; hv[a] = v; };
      var pop = function () { var v = hv[0], k = hk.pop(), w = hv.pop(), m = hk.length; if (m) { var a = 0; for (;;) { var b = a * 2 + 1; if (b >= m) break; if (b + 1 < m && hk[b + 1] < hk[b]) b++; if (hk[b] >= k) break; hk[a] = hk[b]; hv[a] = hv[b]; a = b; } hk[a] = k; hv[a] = w; } return v; };
      for (i = 0; i < src.length; i++) { var k0 = c0 ? c0[i] : 0; if (c[src[i]] > k0) { c[src[i]] = k0; push(k0, src[i]); } }
      var done = new Uint8Array(n);
      while (hk.length) {
        var u = pop(); if (done[u]) continue; done[u] = 1; var ux = u % A.w, uz = u / A.w | 0;
        for (var dz = -1; dz <= 1; dz++) for (var dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue; var vx = ux + dx, vz = uz + dz; if (vx < 0 || vz < 0 || vx >= A.w || vz >= A.h) continue; var v = vz * A.w + vx; if (!ok[v] || done[v]) continue;
          if (!S.canCross(A.x0 + ux, A.z0 + uz, 0, dx, dz)) continue; if (dx && dz && (!ok[uz * A.w + vx] || !ok[vz * A.w + ux])) continue;
          var s = dx && dz ? 1.414 : 1, k = c[u] + s * (A.sp[u] + A.sp[v]) / 2; if (k < c[v] - 1e-4) { c[v] = k; l[v] = l[u] + s; p[v] = u; push(k, v); }
        }
      }
      return { c: c, l: l, p: p };
    },
    /** Where to, and each man's own way there. `A.st` 'go', or 'none'. */
    _apPlan: function (g, d, A, out, now) {
      var b = d.b, S = g.structures, C = this.CU, at = function (x, z) { var i = x - A.x0, j = z - A.z0; return i < 0 || j < 0 || i >= A.w || j >= A.h ? -1 : j * A.w + i; }, src = [], i, e, me = this; A.st = 'none';
      for (i = 0; i < b.cells.length; i++) { var c = b.cells[i]; if (!this._stands(g, c.x, c.z, 0)) continue; for (e = 0; e < 4; e++) { var ox = c.x + EDGE_D[e][0], oz = c.z + EDGE_D[e][1]; if (this._apCell(g, A, ox, oz, b.id) && S.canCross(ox, oz, 0, -EDGE_D[e][0], -EDGE_D[e][1])) src.push(at(ox, oz)); } }
      // …or through the wall of the next house (`_mouseHole119`: twenty seconds with a pick, three with a charge), where no window of his looks
      var c0 = src.map(function () { return C.HOLE ? C.DOOR : 0; }), hs = {}; A.hole = null;
      if (C.HOLE && g.mousehole119 === true && g.rooms119 === true) for (i = 0; i < b.cells.length; i++) { var c1 = b.cells[i]; if (!this._stands(g, c1.x, c1.z, 0)) continue; for (e = 0; e < 4; e++) { var hx = c1.x + EDGE_D[e][0], hz = c1.z + EDGE_D[e][1], hh = this._hid(g, hx, hz), hk = at(hx, hz); if (!hh || hh === b.id || hk < 0 || hs[hk] || !S.wallMat(c1.x, c1.z, 0, e) || S.wallKind(c1.x, c1.z, 0, e) !== window.Structures.K_SOLID || !this._apCell(g, A, hx, hz, b.id)) continue; hs[hk] = hh; src.push(hk); c0.push(C.HOLE); } }
      if (!src.length) return; if (!A.In) { A.In = this._apFlow(g, A, src, b.id, c0); A.st = 'plan'; return; } var In = A.In, mx = 0, mz = 0; for (i = 0; i < out.length; i++) { mx += out[i].pos.x / out.length; mz += out[i].pos.z / out.length; }
      var who = null, bd = Infinity; for (i = 0; i < out.length; i++) { var q = at(worldToCell(out[i].pos.x), worldToCell(out[i].pos.z)), dd = hyp(out[i].pos.x - mx, out[i].pos.z - mz); if (q >= 0 && A.ok[q] && dd < bd) { bd = dd; who = q; } } if (who == null) return;
      // THE JUMP-OFF: on the cheapest way in, the last place out of sight before its last stretch in sight; with no such stretch, the
      // door. A last leg longer than LAST u: the hidden place nearer than that which costs least, if there is one
      if (!(In.c[who] < Infinity)) return; var J = who, W0 = [who], s0 = -1, s; while (In.p[J] >= 0 && W0.length < 600) { J = In.p[J]; W0.push(J); }
      for (i = W0.length - 1, s = 0; i >= 0; i--) { if (A.V[W0[i]] > C.HID) { s0 = i; s = 0; } else if (s0 >= 0 && ++s > 2) break; }
      A.sight = s0 >= 0; if (hs[J] && In.p[J] < 0 && In.c[J] === C.HOLE) { A.hole = hs[J]; A.sight = false; } else if (s0 >= 0) J = W0[Math.max(0, s0 - 1)];
      if (In.l[J] * TILE > C.LAST) { var Me = this._apFlow(g, A, [who], b.id), bs = Infinity, J2 = -1; for (i = 0; i < A.V.length; i++) { if (!A.ok[i] || A.V[i] > C.HID || In.l[i] * TILE > C.LAST || !(Me.c[i] < Infinity)) continue; s = Me.c[i] + 2 * In.c[i]; if (s < bs) { bs = s; J2 = i; } } if (J2 >= 0) J = J2; }
      var To = this._apFlow(g, A, [J], b.id), idx = [], Jend = J, k;
      // ONE STREET AT A TIME: of the way there, as far as the last place out of sight before the NEXT stretch in sight; in sight for more than
      // LEG cells on end, the best cover of them. (The next leg is planned from there, on what is known by then.) From the open, off it at once
      A.final = true; A.dash = false;
      if (C.LEGS && (d.legs | 0) < C.LEGS) {
        var R = [who], at0 = who, seen0 = -1, hid = 0, stop = -1, cut = false; while (at0 !== J && To.p[at0] >= 0 && R.length < 400) { at0 = To.p[at0]; R.push(at0); }
        // (what nobody looks at is walked at once, up to the edge of the first place he does: EARLY)
        A.free = false; if (C.EARLY) { var f1 = -1; for (i = 0; i < R.length && f1 < 0; i++) if (A.V[R[i]] > C.HID) f1 = i; if (f1 < 0 || R.length - f1 < 3) A.free = true; else if (f1 > 5) { A.free = true; stop = f1 - 1; cut = true; } }
        for (i = 0; i < R.length && !cut; i++) {
          if (A.V[R[i]] > C.HID) {
            if (stop > 3) { cut = true; break; } if (seen0 < 0) seen0 = i; hid = 0; stop = -1;
            if (i - seen0 >= C.LEG && R.length - i > 4) { var bc = 0.45, bi = -1; for (k = seen0 + 4; k <= i; k++) { var cv = g._coverAtCell(A.x0 + R[k] % A.w, A.z0 + (R[k] / A.w | 0)) - 0.12 * A.V[R[k]]; if (cv > bc) { bc = cv; bi = k; } } if (bi >= 0) { stop = bi; cut = true; } else seen0 = i - 5; }
          } else if (seen0 >= 0 && ++hid >= 2) stop = i;
        }
        if (cut && stop > 0) { J = R[stop]; A.final = false; A.hole = null; To = this._apFlow(g, A, [J], b.id); }
        var n1 = 0; for (i = 0; i < R.length && R[i] !== J; i++) if (A.V[R[i]] > C.HID) n1++; A.dash = A.V[who] > C.HID && n1 <= 6;      // (thirty-odd metres of it)
      }
      // THE START LINE while the tanks have the house: of this leg, the last place out of sight that is OFF u from it. In sight all the way: the nearest hidden
      // place that far, if it is near; else where he is, if that is far enough; too near and nowhere to go, nobody waits
      A.line = A.stay = false; A.tk = this._tkWait(g, d, d.team, now);
      if (A.tk) {
        var Kt = this.TK, far = function (q4) { return me._tkFar(g, b, cellCenter(A.x0 + q4 % A.w), cellCenter(A.z0 + (q4 / A.w | 0)), A.V[q4] > C.HID); }, R2 = [who], a2 = who, s2 = -1, L2 = -1; while (a2 !== J && To.p[a2] >= 0 && R2.length < 400) { a2 = To.p[a2]; R2.push(a2); }
        for (i = 0; i < R2.length && far(R2[i]); i++) if (A.V[R2[i]] <= C.HID) s2 = i;
        if (i < R2.length) {
          if (s2 > 3) { L2 = R2[s2]; A.free = true; for (i = 0; i < s2; i++) if (A.V[R2[i]] > C.HID) A.free = false; }
          else if (s2 >= 0) A.stay = true;
          else { var M2 = this._apFlow(g, A, [who], b.id), b2 = Infinity; for (i = 0; i < A.V.length; i++) if (A.ok[i] && A.V[i] <= C.HID && M2.c[i] < b2 && M2.l[i] * TILE <= Kt.BACK && far(i)) { b2 = M2.c[i]; L2 = i; } if (L2 < 0) { if (far(who)) A.stay = true; else { A.tk = false; d.tk.over = now; d.tk.why = 'too near'; } } else A.dash = true; }
          if (L2 >= 0) { J = L2; A.line = true; A.final = false; A.hole = null; To = this._apFlow(g, A, [J], b.id); }
        }
      }
      for (i = 0; i < A.V.length; i++) if (To.c[i] < Infinity && To.l[i] <= 5.2 && (!A.hole || this._hid(g, A.x0 + i % A.w, A.z0 + (i / A.w | 0)) === A.hole)) idx.push(i);
      idx.sort(function (p2, q2) { return (To.l[p2] + 12 * A.V[p2]) - (To.l[q2] + 12 * A.V[q2]) || p2 - q2; });
      var men = out.filter(function (u) { return !KIND_EMPLACED.has(u.def.kind) && u.suppState !== 'Pinned' && u._cc().rank < 3; }).map(function (u) { return { u: u, q: at(worldToCell(u.pos.x), worldToCell(u.pos.z)) }; }).filter(function (m) { return m.q >= 0 && To.c[m.q] < Infinity; }); men.sort(function (p3, q3) { return To.c[p3.q] - To.c[q3.q] || p3.u.id - q3.u.id; });
      if (men.length < 2) return; A.T = Math.min(C.TMAX, C.T + To.l[men[men.length - 1].q] * TILE / C.PACE);
      for (i = 0; i < men.length; i++) {
        var sl = idx[Math.min(idx.length - 1, i >> (men.length > idx.length ? 1 : 0))], a = [men[i].q], z2 = [sl], k; if (sl == null) sl = J;
        for (k = men[i].q; k !== J && To.p[k] >= 0; ) { k = To.p[k]; a.push(k); } for (k = sl; k !== J && To.p[k] >= 0; ) { k = To.p[k]; z2.push(k); }
        while (a.length > 1 && z2.length > 1 && a[a.length - 2] === z2[z2.length - 2]) { a.pop(); z2.pop(); } z2.pop(); z2.reverse(); a = a.concat(z2);
        var pts = [], lx = 0, lz = 0; for (k = 1; k < a.length; k++) { var X = a[k] % A.w, Z = a[k] / A.w | 0, dx = X - a[k - 1] % A.w, dz = Z - (a[k - 1] / A.w | 0); if (pts.length && dx === lx && dz === lz) pts.pop(); pts.push({ x: cellCenter(A.x0 + X), z: cellCenter(A.z0 + Z), lvl: 0 }); lx = dx; lz = dz; }
        men[i].u._ap122 = { pts: pts, x: cellCenter(A.x0 + sl % A.w), z: cellCenter(A.z0 + (sl / A.w | 0)), n: 0, id: b.id };
      }
      A.st = 'go'; A.goT = now; A.J = { x: cellCenter(A.x0 + J % A.w), z: cellCenter(A.z0 + (J / A.w | 0)), v: A.V[J], last: In.l[J] * TILE }; A.Jk = J; A.Tp = A.final ? To.p : null; A.Tc = A.final ? To.c : null; A.men = men.map(function (m) { return m.u; });
      // which of them look at the whole of the way, this leg and those after it (the fire plan's weights)
      A.look = new Float32Array(A.foes.length); var nl = 0; for (k = 0, w = who; k < 400 && w !== J && To.p[w] >= 0; k++) { w = To.p[w]; if (A.M[w]) { nl++; for (i = 0; i < A.look.length && i < 31; i++) if ((A.M[w] >> i) & 1) A.look[i]++; } } for (k = 0, w = J; k < 400 && In.p[w] >= 0; k++) { w = In.p[w]; if (A.M[w]) { nl++; for (i = 0; i < A.look.length && i < 31; i++) if ((A.M[w] >> i) & 1) A.look[i]++; } } for (i = 0; i < A.look.length; i++) A.look[i] = nl ? A.look[i] / nl : 0; A.nl = nl * TILE;      // (u of it in sight)
      // the way as the fire is to think of it: the middle man's, and the last leg
      var W = [], w = who; for (k = 0; k < 400 && w !== J && To.p[w] >= 0; k++) { W.push(w); w = To.p[w]; } if (A.final) for (w = J, k = 0; k < 40 && In.p[w] >= 0; k++) { W.push(w); w = In.p[w]; } W.push(w);
      // (its stretches in sight first, six points of them, then the rest: each stands for `l` u of it)
      A.P = []; var pick = function (Q, most) { var n = Math.min(most, Q.length); for (var a = 0; a < n; a++) { var c0 = Q[Math.floor((a + 0.5) * Q.length / n)], wx = cellCenter(A.x0 + c0 % A.w), wz = cellCenter(A.z0 + (c0 / A.w | 0)); if (!me._hid(g, worldToCell(wx), worldToCell(wz))) A.P.push({ x: wx, z: wz, y: g.terrain.heightAt(wx, wz) + MARK_H, l: Q.length * TILE / n }); } };
      pick(W.filter(function (c1) { return A.V[c1] > C.HID; }), 6); pick(W.filter(function (c1) { return !(A.V[c1] > C.HID); }), this.WAY.MAX - A.P.length);
    },
    /** THE REST FOLLOW BY THE WAY THE PARTY WENT, to its jump-off and in from there, not straight across the street from the windows they fired from. */
    _follow: function (g, d, men, b, now) {
      var A = d.ap, go = [], n = 0; if (!this.DR.FOLLOW || !A || !A.Tp || A.id !== b.id) return this._go(g, men, b, now);
      for (var i = 0; i < men.length; i++) { var u = men[i]; if (!u.alive || u.downed || u._fol122 && u._fol122.id === b.id || u.ccState === 'routed' || u.ccState === 'broken' || this.inHouse(g, u, b.id)) continue; u._fol122 = { id: b.id, n: 0, t: now }; n++; }
      this._folTick(g, d, men, b, now); return n;
    },
    _folTick: function (g, d, men, b, now) {
      var A = d.ap; if (!A || !A.Tp || A.id !== b.id) return;
      for (var i = 0; i < men.length; i++) {
        var u = men[i], f = u._fol122; if (!f || f.id !== b.id) continue; if (this.inHouse(g, u, b.id) || !u.alive || u.downed) { u._fol122 = null; continue; }
        if (u.path.length) { if (u._ap122 && u._ap122.fol) { u._close122 = now; if (u._gunSpot && u._gunSpot.s122 != null) u._gunSpot.s122 = now; this._up(u); } continue; } if (u._stack || u.suppState === 'Pinned' || now - f.t < 0.4 && f.n) continue;
        var x = worldToCell(u.pos.x) - A.x0, z = worldToCell(u.pos.z) - A.z0, k = x < 0 || z < 0 || x >= A.w || z >= A.h ? -1 : z * A.w + x, h = this._hid(g, x + A.x0, z + A.z0), jx = A.x0 + A.Jk % A.w, jz = A.z0 + (A.Jk / A.w | 0); f.t = now;
        // at the jump-off, off the map of it, or stuck: in, by the pathfinder's way
        if ((u.lvl | 0) === 0 && (A.hole ? h === A.hole : hyp(u.pos.x - cellCenter(jx), u.pos.z - cellCenter(jz)) < 2.4) || ++f.n > 6 || k < 0) { u._fol122 = null; u._ap122 = null; this._go(g, [u], b, now); continue; }
        if ((u.lvl | 0) > 0) {                                                        // upstairs: down first, in his own house
          var c = this._house(g, x + A.x0, z + A.z0).cells, best = null, bd = Infinity; for (var j = 0; j < c.length; j++) { var q = (c[j].z - A.z0) * A.w + c[j].x - A.x0; if (c[j].x < A.x0 || c[j].z < A.z0 || c[j].x >= A.x0 + A.w || c[j].z >= A.z0 + A.h || !(A.Tc[q] < bd) || !this._stands(g, c[j].x, c[j].z, 0)) continue; bd = A.Tc[q]; best = c[j]; }
          if (!best) { f.n = 9; continue; } u._assault = null; u.target = null; u.groundAtk = null; u.hold = false; u._strSpot = null; u._gunSpot = { x: u.pos.x, z: u.pos.z, s122: now }; u._setPathTo(cellCenter(best.x), cellCenter(best.z), 0); u.state = 'move'; u.moveMode = 'fast'; if (u._commitMove) u._commitMove(10); continue;
        }
        if (!(A.Tc[k] < Infinity)) { f.n = 9; continue; } var a = [k]; while (k !== A.Jk && A.Tp[k] >= 0 && a.length < 400) { k = A.Tp[k]; a.push(k); }
        u._ap122 = { pts: this._apPts(A, a), x: cellCenter(jx), z: cellCenter(jz), n: 0, id: b.id, fol: true }; if (!u._ap122.pts.length) { f.n = 9; continue; } this._apSend(u, now);
      }
    },
    /** THE HOUSE IS OURS, THE ONES ACROSS THE STREET ARE NOT: a man in it whom a known enemy outside can see goes to the nearest room where none can, one man a look. True: somebody about is looking in. */
    _low: function (g, d, inH, now) {
      var b = d.b, me = this, S = g.structures, i, j; if (d.lowT != null && now >= d.lowT && now - d.lowT < 0.7) return !!d.lowN; d.lowT = now;
      var F = g._foesKnown119(d.team, b.cx, b.cz, 45, this.DR.KNOW_S, 24).filter(function (f) { return f.o && !me.inHouse(g, f.o, b.id); }).sort(function (p, q) { return p.d2 - q.d2; }).slice(0, 8); d.lowN = F.length; if (!F.length) return false;
      var seen = function (x, y, z) { for (var q = 0; q < F.length; q++) if (g.sightClear(F[q].x, F[q].y, F[q].z, x, y, z, null, true)) return true; return false; }, full = {};
      for (i = 0; i < inH.length; i++) if (inH[i]._strSpot != null) full[inH[i]._strSpot] = (full[inH[i]._strSpot] || 0) + 1;
      for (i = 0; i < inH.length; i++) {
        var u = inH[i]; if (u.path.length || u._stack || u.suppState === 'Pinned' || KIND_EMPLACED.has(u.def.kind) || (u._low122 != null && now >= u._low122 && now - u._low122 < 4)) continue; u._low122 = now;
        if (!seen(u.pos.x, u.pos.y + 0.3, u.pos.z)) { u._lowOk122 = b.id; continue; }
        var C = []; for (j = 0; j < b.cells.length; j++) for (var L = 0; L < window.Structures.LEVELS; L++) { var c = b.cells[j], key = (L * GRID + c.z) * GRID + c.x; if ((full[key] || 0) >= 2 || !this._stands(g, c.x, c.z, L)) continue; C.push({ x: cellCenter(c.x), z: cellCenter(c.z), L: L, key: key, s: hyp(cellCenter(c.x) - u.pos.x, cellCenter(c.z) - u.pos.z) + Math.abs(L - (u.lvl | 0)) * 5 }); }
        C.sort(function (p, q) { return p.s - q.s || p.key - q.key; });
        for (j = 0; j < C.length && j < 10; j++) if (!seen(C[j].x, g.groundYAt(C[j].x, C[j].z, C[j].L) + 0.3, C[j].z)) {
          var was = g._aiOrders, ex = u.explicit; g._aiOrders = true; try { u.target = null; u.groundAtk = null; u.hold = false; u.orderMove(C[j].x, C[j].z, false, 'fast', C[j].L); } finally { g._aiOrders = was; }
          u.explicit = ex; u._strSpot = C[j].key; u._lowOk122 = b.id; g._low122 = (g._low122 || 0) + 1; break;
        }
        return true;
      }
      return true;
    },
    /** Off with him, on his own way (or on again: something emptied it). */
    /** A section with WMEN men up that has waited WAITS s for the fire to open the next leg goes: what is not beaten by then will not be. (The tanks have their own limit, TK.S.) */
    _waited: function (g, d, live, now) { var C = this.CU; if (!C.WAITS || !d.task) return false; if (d.w0 == null || now < d.w0) { d.w0 = now; return false; } return now - d.w0 > C.WAITS && live.length >= C.WMEN; },
    _apSend: function (u, now) {
      var a = u._ap122, near = 0, bd = Infinity, i; if (!a || !a.pts.length) return;
      for (i = 0; i < a.pts.length; i++) { var q = hyp(a.pts[i].x - u.pos.x, a.pts[i].z - u.pos.z); if (q < bd) { bd = q; near = i; } }
      u._assault = null; u._stack = null; u.target = null; u.groundAtk = null; u.hold = false; u._strSpot = null; u._bound = null; u._jump122 = null; u.queue = []; u._gunSpot = { x: a.x, z: a.z, s122: now }; u.explicit = false; u._proneReflex = false; if (u.posture !== 'normal') u.posture = 'normal';
      u.anchor.set(a.x, 0, a.z); u._anchorL = { x: a.x, z: a.z, L: 0 }; a.n++;
      if ((u.lvl | 0) > 0) u._setPathTo(a.x, a.z, 0); else { u.path = a.pts.slice(a.n > 1 ? near : 0).map(function (p) { return { x: p.x, z: p.z, lvl: 0 }; }); u.pathIdx = 0; }
      u.state = 'move'; u.moveMode = 'fast'; u._close122 = now; u._rush122 = now; if (u._commitMove) u._commitMove(12);
    },
    /** Is he closing up (sent, with a way to go, and that is still what his section is doing)? Then he does not stop to fight (`Unit._entryWalk119`). */
    closing: function (u) {
      if (u._close122 == null || !u.path.length) return false; if (u._post122) return u._post122.at == null && u.game.time - u._close122 < 3; if (!u._ap122) return false;      // (to his window, `_toPost`)
      var d = this._drOf(u);      // (told to do something else meanwhile, he is a free man)
      return !!(d && !d.over && (d.phase === 'close' || (u._fol122 && u._fol122.id === d.b.id)) && d.b && d.b.id === u._ap122.id && this._his(u, d));
    },
    /** From how far off the drill has the section: the way there is its business too, unless it has just found none. */
    _farOf: function (g, d) { return this.rush !== 'old' && g.window122 === true && !(g.time - d.noAp < 12) ? this.CU.FAR : this.DR.NEAR; },
    /** The section closes up. True: it is there (or there is nothing to close up to), and the fire can start. */
    _closeUp: function (g, d, out, live, team, foes, now, say) {
      if (!out.length) return true; var A = d.ap, me = this, D0 = this.DR, i; if (!A || A.id !== d.b.id) A = this._apNew(g, d, out, team, now);
      if (A.quick) { A.st = 'none'; return true; }      // (NO START LINE FOR A QUIET HOUSE: the way to one was twenty units and up to ninety seconds long for a house eight units off (Ortona, seed 61). From further off than NEAR they come up as everybody does, `step`)
      if (A.st === 'look') { if (this._apLook(g, A, say ? 5 : 1)) A.st = 'plan'; return false; }                    // (the player's drill has two looks a second)
      if (A.st === 'plan') {
        // who goes and who fires, for the whole of it; a man off the map of it (far behind) is not picked to go
        var on = live.filter(function (u) { var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z); return x >= A.x0 && z >= A.z0 && x < A.x0 + A.w && z < A.z0 + A.h; }); if (!(d.told && (A.In || (d.legs && live.filter(function (u) { return d.told.go.has(u); }).length >= 2)))) { var hm = 0; if (D0.COVH < 0.5) this._helpers(g, d, live[0].squad, now).forEach(function (h) { hm += h.men.length; }); d.told = this._split(g, on.length >= 3 ? on : live, hm >= 8 ? D0.COVH : 0.5); d.told.t = now; } live.forEach(function (u) { if (!d.told.go.has(u)) d.told.cover.add(u); }); if (!say && d.told.t === now) this._fill(g, d, d.sq || live[0].squad, out, now);
        this._apPlan(g, d, A, out.filter(function (u) { return d.told.go.has(u); }), now); if (A.st === 'go') { A.st = 'wait'; A.t0 = now - (A.back || 0); A.back = 0; d.thr = null; d.lane = null; } return A.st === 'none';
      }
      if (A.st === 'none') return true;
      // THE TANKS FIRST: the leg that would go nearer than TK.OFF is not walked till they have done; then the way on is planned from here, and the time waited was fire
      if (A.st === 'wait') { var tk = this._tkWait(g, d, team, now); if (tk ? !A.tk && !this._tkFar(g, d.b, A.J.x, A.J.z, A.J.v > this.CU.HID) : A.tk) { A.st = 'plan'; A.back = tk || !d.tk.t ? 0 : Math.min(D0.FIRE_MAX, now - d.tk.t); return false; } if (A.stay && d.tk.t == null) d.tk.t = now; }
      if (this.FP.R && !say && d.task) { var up0 = !!(d.fp && d.fp.up); if (!this._fpStep(g, d, live[0].squad, out.filter(function (u) { return !d.told.go.has(u); }), now)) { if (A.st === 'wait' && !A.free && !this._waited(g, d, live, now)) { if (!A.dash && (!d.fp || d.fp.st !== 'go')) return false; A.t0 = now; } } else if (!up0 && d.fp && d.fp.up) A.t0 = now; }
      if (d.wonT != null && now >= d.wonT && now - d.wonT < 0.45) return false; d.wonT = now;
      // more of him has shown himself than the way was chosen for: look again
      if (now - (A.goT || A.t0) > (A.quick ? 1 : 6) && (d.re | 0) < this.CU.AGAIN && g._foesKnown119(team, d.b.cx, d.b.cz, this.CU.FAR, this.DR.KNOW_S, 40).length > A.known + (A.quick ? 0 : 1)) { d.re = (d.re | 0) + 1; d.ap = null; if (this.BR.AT) (A.men || []).forEach(function (u) { u._close122 = null; }); g._replan122 = (g._replan122 || 0) + 1; return false; }
      var D = this.DR, W = this.WAY, C = this.CU, lane = this._lane(g, d, out, now), thr = this._threats(g, team, d, lane, now), cov = out.filter(function (u) { return !d.told.go.has(u); }), blind;
      d.team = team; this._drill(g, d, team, live[0].squad, now); this._dash(cov, now); this._ours(A.st === 'wait' ? out : cov, now); this._help(g, d, live[0].squad, now);
      // FIRE FIRST: the whole section, till the windows that see the way are down or behind smoke. Then the party goes; the rest fire on
      if (A.st === 'wait') {
        blind = this._lay(g, out, thr, now); var el = now - A.t0, max = this._most(el), need = !thr.length ? 0 : thr.every(function (t) { return t.sus; }) || d.legs ? 3 : D.FIRE_MIN, blown = 0;
        if (blind.length) this._shift(g, blind.filter(function (u) { return cov.indexOf(u) >= 0; }), thr, now);
        if (thr.length && el < 20) this._shift(g, this._bare(g, cov, thr), thr, now);
        if (A.stay) { A.t0 = now; d.why = 'at the start line: the tanks have it, ' + d.tk.n + ' shells, ' + Math.round(now - d.tk.t) + ' s'; return false; }
        if (d.E > max && el >= 2) this._screen(g, d, live, thr, lane, now);
        d.why = 'waiting E ' + d.E.toFixed(2) + ' of ' + thr.length + ' blind ' + blind.length + (d.fp ? ' posts ' + (d.fp.there | 0) + '/' + (d.fp.n | 0) + (d.fp.up ? '' : ' not up') : '');
        // (out of breath, out of sight: they rest first)
        for (i = 0; i < A.men.length; i++) blown += (A.men[i].fatigue || 0) / A.men.length; var late = !!A.quick || this._waited(g, d, live, now); if (blown > C.REST && el < C.RESTS && !A.dash) return false;
        if (!A.dash && !late && (el < need || (d.E > max && !(say && el >= D.FIRE_MAX)))) { if (el >= D.GIVE_UP && !say && d.task) { if (this._giveUp(g, d, team, now)) return false; A.t0 = now - Math.max(D.FIRE_MIN, D.GIVE_UP - 12); } return false; }
        for (i = 0; i < A.men.length; i++) this._apSend(A.men[i], now);
        if (late && !A.quick && d.E > max) g._late45 = (g._late45 || 0) + 1; d.w0 = null; A.st = 'go'; A.goT = now; d.smokeN = Math.min(d.smokeN | 0, W.SMOKES - 2); g._close122 = (g._close122 || 0) + 1; return false;
      }
      blind = this._lay(g, cov, thr, now); if (blind.length) this._shift(g, blind, thr, now);
      if (d.E > 0.7) this._screen(g, d, live, thr, lane, now);
      var n = 0, there = 0;
      for (i = 0; i < A.men.length; i++) {
        var u = A.men[i], a = u._ap122; if (!u.alive || u.downed || live.indexOf(u) < 0 || !a || a.id !== d.b.id || u._cc().rank >= 3) continue; n++;
        var l = hyp(u.pos.x - a.x, u.pos.z - a.z); if (l < 1.7 && (l < 0.6 || !u.path.length || u.pathIdx >= u.path.length - 1)) { there++; if (u.path.length && l < 0.6) u.path = []; if (!u.path.length) { u._close122 = null; u.hold = true; u._jump122 = now; if (u.state === 'move') u.state = 'idle'; if (u.posture === 'normal') u.posture = 'defend'; } continue; }
        if (u._gunSpot && u._gunSpot.s122 != null) u._gunSpot.s122 = now;
        if (this._atHand(g, u, now) || this._breath(g, A, u, now)) { u._close122 = now; continue; }
        if (u.path.length) { u._rush122 = now; var q = (worldToCell(u.pos.z) - A.z0) * A.w + worldToCell(u.pos.x) - A.x0, v = A.V[q] || 0, ft = u.fatigue || 0, m = ft < (v > 0.15 ? 0.94 : this.BR.AT || 0.7) ? 'fast' : 'normal';      // (a run and ten seconds' rest are half the time of a walk)
         if (u.moveMode !== m && u.moveMode !== 'sneak') u.moveMode = m; if (u.posture !== 'normal' && u.suppState !== 'Pinned') { u.posture = 'normal'; u._proneReflex = false; } }
        else if (u.suppState !== 'Pinned' && a.n < 4 + (a.r | 0)) this._apSend(u, now); else there += 0.5;
      }
      d.why = 'closing ' + there + ' of ' + n + ' to ' + A.J.last.toFixed(0) + ' u, E ' + d.E.toFixed(2) + ' of ' + thr.length;
      if (n < 2 && live.length >= 4 && !say && (d.formed = (d.formed | 0) + 1) < D.TRIES) { d.told = null; d.legs = 0; d.ap = null; return false; }      // (another party)
      // (half of them there: the others have LAG s more; all but one of three or more is all)
      if (there >= n / 2 && n > 1) { if (A.half == null) A.half = now; } else A.half = null;
      if (n && there < n * 0.75 && !(there >= 2 && there >= n - 1) && !(A.half != null && now - A.half > C.LAG) && now - A.goT < A.T) return false;
      for (i = 0; i < A.men.length; i++) A.men[i]._close122 = null;
      if (!A.final && n >= 2) { d.legs = (d.legs | 0) + 1; d.ap = null; g._legs122 = (g._legs122 || 0) + 1; return false; }
      return true;
    },

    // ---- THE HOUSE DRILL (`game.drill122`) -------------------------------------
    /* A section told to assault a house went at it ONE MAN AT A TIME. `_squadHoldsBuilding` hands out one claim a tick to
     * a man with no route, and the others lay in the street 48 m out and watched: traced on the range (`clear`, with a
     * machine gun and four rifles on the windows, every defender's head down), one man walked over alone for 30 seconds,
     * then the next. Fire that keeps windows quiet for half a minute is worth nothing to a section that needs five.
     *
     * The drill is fire and movement at the size of a section:
     *   fire   the whole section on the windows, FIRE_MIN s at least, until the windows that look its way are beaten
     *          (`beaten`: a man at any of them would have his head down) or there is smoke across the street (`masked`; it
     *          is thrown as the fire starts, so that it stands when it is needed). Silence is not a fight won. The
     *          computer's section that has not managed it in GIVE_UP s looks for another held house of its objective, and
     *          with none stays where it is, firing: it is somebody else's base of fire. The player's goes after FIRE_MAX:
     *          he said so. With nobody known in the house but the enemy known near it, WARY s of watching it first;
     *   rush   the assault party — everybody but the covering party (the guns and riflemen to half the section) — up and
     *          across TOGETHER, smoke in front if anyone has it, to the wall beside the door and in by the stack
     *          (`_entryPlan`, `_stackTick`: a grenade first, one after another); the covering party goes on firing;
     *   in     on room by room while anybody is known in the house (`_roomStep119`), and once two men are in it the
     *          covering party follows; with nobody known, a pair up to each storey nobody has stood on (`_sweep`);
     *   held   nobody known in it for HOLD_S s and every storey walked: each man to a window. If the enemy holds another
     *          house of the objective, that one is next. When the section is sent on, a pair stays (`leave`).
     * Beaten back (the party down to one, or nobody in after RUSH_MAX s) it goes back to the fire, TRIES times. */
    DR: { NEAR: 24, FIRE_MIN: 7, FIRE_MAX: 25, QUIET: 5, BEATEN: 0.3, WARY: 5, GIVE_UP: 60, RUSH_MAX: 45, JOIN: 4, HOLD_S: 5, SWEEP_MAX: 25, COVH: 0.5, FOLLOW: 1, LOW: 0, TRIES: 3, SEARCH: 180, KNOW_S: 40, HELD_S: 8, SHUT: 0.6, SHUT_S: 30, ON: 0.5, PARTY: 5, VOLS: 6, HOLEN: 1, UPR: 1, STOREY: 1, MATE: 2.2, OUT_S: 6, BOUND: 1, POSTS: 1 },
    /* THE TANKS FIRST (main's decision, 25 Dec; `Tanks122.laidOn`, `Tanks122.shells`). With a tank laid on the house, or on its way to a
     * place from where it can be, the storm party comes no nearer than OFF u (30 m) till the house has had SHELLS shells or S s have gone. It waits out of
     * sight (`_apPlan`: the start line; BACK u of way to one behind it at most), and the section fires on the windows meanwhile. Nothing of the sort about:
     * no wait. The player's order goes at once: he said so. */
    TK: { OFF: 7.5, TURN: 10, OPEN: 12.5, SHELLS: 5, S: 60, BACK: 6 },
    /** Far enough from house `b` while tanks shell its windows? In another house 30 m (OFF), out of sight of the enemy, round a corner, 40 (TURN), in his sight in the open street 50 (OPEN).
     *  (TANKS, Cologne, 70 windows, 75 and 85 mm shells: there a shell wounds a man in one case of fifty. At 30 m in the open street it is one in seven, so their guns kept silent and the party waited for nothing.) */
    _tkFar: function (g, b, x, z, seen) { var K = this.TK, h = this._hid(g, worldToCell(x), worldToCell(z)); return this._rectD(b, x, z) >= (h && h !== b.id ? K.OFF : seen ? K.OPEN : K.TURN); },
    /** A point that is in house `b`: the cell of it nearest its middle, which for an L-shaped house lies in the yard. */
    _pt: function (b) { var p = b._pt122, bd = Infinity, i, l, c; if (!p) { for (i = 0; i < b.cells.length; i++) { c = b.cells[i]; l = hyp(cellCenter(c.x) - b.cx, cellCenter(c.z) - b.cz); if (l < bd) { bd = l; p = { x: cellCenter(c.x), z: cellCenter(c.z) }; } } b._pt122 = p; } return p || { x: b.cx, z: b.cz }; },
    _tkWait: function (g, d, team, now) {
      var T = window.Tanks122, K = this.TK, k = d.tk, L; if (!K.S || !d.task || !T || !T.laidOn || (k && k.over != null)) return false;
      if (k && now - k.q < 0.9) return true; L = T.laidOn(g, team, this._pt(d.b).x, this._pt(d.b).z); L = L ? L.on + L.coming : 0;
      if (!k) { if (!(L > 0)) return false; k = d.tk = { q: now, seen: now, t: null, over: null, n: 0 }; g._tkWait122 = (g._tkWait122 || 0) + 1; }
      k.q = now; if (L > 0) k.seen = now; k.n = T.shells(g, team, this._pt(d.b).x, this._pt(d.b).z, d.t0);
      k.why = k.n >= K.SHELLS ? 'shelled' : now - k.seen > 2 ? 'no tank' : k.t != null && now - k.t >= K.S ? 'time' : null; if (!k.why) return true;
      k.over = now; g._tkOver122 = g._tkOver122 || {}; g._tkOver122[k.why] = (g._tkOver122[k.why] || 0) + 1; return false;
    },
    /** The house a side should take at (x, z): the one within `r` it knows most of the enemy in, else the nearest. */
    houseFor: function (g, team, x, z, r, not) {
      var S = g.structures; if (!S || !S.any) return null;
      var F = g._foesKnown119(team, x, z, r, this.DR.KNOW_S, 24), by = new Map(), best = null, bs = 0;
      for (var i = 0; i < F.length; i++) {
        var fx = worldToCell(F[i].x), fz = worldToCell(F[i].z);
        if (!inGrid(fx, fz) || !S.has(fx, fz)) continue;
        var id = this._hid(g, fx, fz); if (!id || (not && not.has(id))) continue;
        var q = by.get(id) || { n: 0, x: fx, z: fz }; q.n++; by.set(id, q);
        var s = q.n * 3 - hyp(cellCenter(fx) - x, cellCenter(fz) - z) * 0.2 + 100;
        if (s > bs) { bs = s; best = q; }
      }
      if (best) return this._house(g, best.x, best.z);
      if (not) return null;
      var gx = worldToCell(x), gz = worldToCell(z), R = Math.ceil(r / TILE), bd = Infinity;
      for (var dz = -R; dz <= R; dz++) for (var dx = -R; dx <= R; dx++) {
        var c = gx + dx, d = gz + dz, dd = dx * dx + dz * dz;
        if (dd >= bd || !inGrid(c, d) || !S.has(c, d) || !this._roofed(g, c, d) || !S.standable(c, d, 0)) continue;
        bd = dd; best = { x: c, z: d };
      }
      return best && hyp(cellCenter(best.x) - x, cellCenter(best.z) - z) <= r ? this._house(g, best.x, best.z) : null;
    },
    _rectD: function (b, x, z) { return hyp(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)); },
    /** The enemy the side knows of in house `b`, and when a round last came out of it. */
    _foesIn: function (g, team, b) {
      var F = g._foesKnown119(team, b.cx, b.cz, Math.max(b.x1 - b.x0, b.z1 - b.z0) + 6, this.DR.KNOW_S, 24), out = [];
      for (var i = 0; i < F.length; i++) { var fx = worldToCell(F[i].x), fz = worldToCell(F[i].z); if (inGrid(fx, fz) && this._hid(g, fx, fz) === b.id) out.push(F[i]); }
      return out;
    },
    _lastShot: function (g, team, b) {
      var t = -1e9;
      for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (u.alive && u._winT != null && u._winT > t && areHostile(team, u.team) && Math.abs(u.pos.x - b.cx) < 24 && Math.abs(u.pos.z - b.cz) < 24 && this.inHouse(g, u, b.id)) t = u._winT; }
      return t;
    },
    /** Covering party: the guns, then riflemen to half the section; the rest go in. Two men at least go. */
    _split: function (g, live, part) {
      if (live.length < 3) return { cover: new Set(), go: new Set(live) };
      var gun = live.filter(function (u) { return KIND_EMPLACED.has(u.def.kind) || u.def.heavyMg || u.def.autoRifle || u.def.kind === 'sniper' || u.def.kind === 'rocket'; });
      var rest = live.filter(function (u) { return gun.indexOf(u) < 0; });
      // a sub-machine gun and a man with grenades are for the room, a rifle for the window
      rest.sort(function (a, b) { return (B._role(g, a) === 'close' ? 0 : 1) - (B._role(g, b) === 'close' ? 0 : 1) || (b.nades || 0) - (a.nades || 0) || a.id - b.id; });
      var want = Math.min(Math.max(1, Math.floor(live.length * (part || 0.5))), Math.max(0, live.length - 2)), cover = gun.slice(0, Math.max(want, gun.length));
      while (cover.length < want && rest.length > 2) cover.push(rest.pop());
      if (rest.length < 2) while (rest.length < 2 && cover.length > 1 && !KIND_EMPLACED.has(cover[cover.length - 1].def.kind)) rest.push(cover.pop());
      return { cover: new Set(cover), go: new Set(rest) };
    },
    /** THE STORM PARTY IS THE PLATOON'S, not one section's. (Measured, 48 streets of Cologne: a first party of five or more takes the house 87 times in a hundred, one of three or four
     *  52; and a section of eleven had two or three left in the end, with the next one, eleven strong, firing it in all the while.) When the section's own half is fewer than PARTY it is
     *  filled up from the sections that fire it in (`_helpers`: six men or more, riflemen, the nearest first, half of them at most, not the leader; VOLS for one house). They are the
     *  drill's, and nobody else's to task (`_vol122`, `keepers`), till it is over. The computer's sections only: whom the player sends, he has chosen. */
    _fill: function (g, d, sq, out, now) {
      var P = this.DR.PARTY, go = d.told.go, b = d.b, me = this, n = 0, k = 0; go.forEach(function (u) { if (u.alive && !u.downed) k++; }); if (!P || !d.task || k >= P || !sq) return 0;
      this._helpers(g, d, sq, now).forEach(function (h) {
        if (h.men.length < 6) return; var fit = h.men.filter(function (u) { return u !== h.q.leader && me._rifle(u) && u._cc().rank < 2 && u.suppState !== 'Pinned' && !u._stack && !u._keep122; });
        fit.sort(function (p, q) { return me._rectD(b, p.pos.x, p.pos.z) - me._rectD(b, q.pos.x, q.pos.z) || p.id - q.id; });
        for (var i = 0; i < fit.length && i < h.men.length >> 1 && k < P && (d.vn | 0) < me.DR.VOLS; i++) { var u = fit[i]; me._unpost(u); u._vol122 = { d: d, t: now }; (d.vol || (d.vol = [])).push(u); d.vn = (d.vn | 0) + 1; go.add(u); if (out.indexOf(u) < 0) out.push(u); n++; k++; }
      });
      if (n) g._vols122 = (g._vols122 || 0) + n; return n;
    },
    _rifle: function (u) { return !KIND_EMPLACED.has(u.def.kind) && !u.def.heavyMg && !u.def.autoRifle && u.def.kind !== 'sniper' && u.def.kind !== 'rocket' && u.def.kind !== 'medic' && !u.def.observer; },
    /** Those of them still fit to go on with drill `d` (and still its men). */
    _vols: function (d, now) { return (d && d.vol || []).filter(function (u) { if (!u.alive || u.downed || u.surrendered || u._keep122 || !u._vol122 || u._vol122.d !== d || u.ccState === 'routed' || u.ccState === 'broken') return false; u._vol122.t = now; return true; }); },
    /** The drill a man is on: his section's, the player's, or the one he has gone over to; and is it still what he was told to do? */
    _drOf: function (u) { return u._vol122 ? u._vol122.d : (u._clear119 && u._clear119.dr122) || (u.squad && u.squad._dr122); },
    _his: function (u, d) { return !d.task || !!u._vol122 || !!(u.squad && u.squad._task === d.task); },
    /** The same of the men who have come up (within UP u of the wall): who has not is no part of a rush, he covers from where he is. */
    UP: 18,
    _party: function (g, b, live) {
      var me = this, up = live.filter(function (u) { return me._rectD(b, u.pos.x, u.pos.z) < me.UP; }); if (up.length < 3 || up.length === live.length) return this._split(g, live);
      var s = this._split(g, up); for (var i = 0; i < live.length; i++) if (up.indexOf(live[i]) < 0) s.cover.add(live[i]); return s;
    },
    /** Up and across: these men, now, each to a room of the house by the door his route meets. */
    _go: function (g, men, b, now) {
      var n = 0;
      for (var i = 0; i < men.length; i++) {
        var u = men[i];
        if (!u.alive || u.downed || u.ccState === 'routed' || u.ccState === 'broken' || u._stack || this.inHouse(g, u, b.id)) continue;
        u._assault = null; u.groundAtk = null; u.target = null; u.hold = false; u._gunSpot = null; u._jump122 = null;
        if (u.posture !== 'normal') u.posture = 'normal';
        u._proneReflex = false; u._downNoCover = false;
        if (g._clearRoom119(u, b.cx, b.cz, 18)) { if (u.moveMode !== 'fast') u.moveMode = 'fast'; u._rush122 = now; n++; }
      }
      return n;
    },
    /** INSIDE, ON HIS FEET. (Traced, Cologne: four men in the house with calm nerves and orders to run crawled about its ground floor for 45 seconds, and one man two storeys up shot them
     *  through the broken floors, one after another. The section's bounds had told half of them off to lie and cover the rest, and nothing got them up again.) */
    _inUp: function (inH) {
      if (!this.DR.UPR) return; for (var i = 0; i < inH.length; i++) { var u = inH[i]; if (!u.path.length || u._stack || u.suppState === 'Pinned') continue; if (u._overwatch) { u._overwatch = false; u._owStart = 0; u.hold = false; } if (u.posture === 'prone') u.posture = 'normal'; u._proneReflex = false; u._downNoCover = false; }
    },
    /** The storey a known enemy was seen on: the highest floor under his eye. */
    lvlOf: function (g, f) { var x = worldToCell(f.x), z = worldToCell(f.z), S = g.structures, b = 0; if (!inGrid(x, z)) return 0; for (var L = 1; L < window.Structures.LEVELS; L++) if (S.floorMat(x, z, L) && g.groundYAt(f.x, f.z, L) < f.y - 0.03) b = L; return b; },
    /** Is known enemy `f` in the room of a man in cell (x, z) of storey L? (By the plan of the house alone, whoever stood under him had him in his room, and nobody was sent on.) */
    sameRoom: function (g, f, x, z, L) { return Math.abs(worldToCell(f.x) - x) <= 1 && Math.abs(worldToCell(f.z) - z) <= 1 && (!this.DR.STOREY || this.lvlOf(g, f) === L); },
    /** How good a room (x, z, L) is for man `u` to go to next, with `foes` known in the house: near the enemy who is nearest to HIM, a storey counting as three cells. The old mark took three off
     *  for each storey and none for being under him: as long as he was known up there, nobody went up. */
    roomToward: function (g, u, foes, x, z, L) {
      if (!this.DR.STOREY) return null; var R = u._rt122, i, ux = worldToCell(u.pos.x), uz = worldToCell(u.pos.z);
      if (!R || R.t !== g.time || R.n !== foes.length) { R = u._rt122 = { t: g.time, n: foes.length, x: 0, z: 0, L: 0 }; var bd = Infinity; for (i = 0; i < foes.length; i++) { var fx = worldToCell(foes[i].x), fz = worldToCell(foes[i].z), fl = this.lvlOf(g, foes[i]), d = hyp(fx - ux, fz - uz) + Math.abs(fl - (u.lvl | 0)) * 4; if (d < bd) { bd = d; R.x = fx; R.z = fz; R.L = fl; } } }
      return -(hyp(R.x - x, R.z - z) + Math.abs(R.L - L) * 3) * 2 - hyp(x - ux, z - uz) * 0.1;
    },
    /** One of `team` stands within MATE u of (x, z), in the same house and on the same storey: no grenade there. */
    mateNear: function (g, team, x, z, L) {
      var M = this.DR.MATE, h; if (!M) return false; h = this._hid(g, worldToCell(x), worldToCell(z)); if (!h) return false;
      for (var i = 0; i < g.units.length; i++) { var o = g.units[i]; if (o.alive && !o.downed && o.team === team && (o.lvl | 0) === (L | 0) && hyp(o.pos.x - x, o.pos.z - z) < M && this._hid(g, worldToCell(o.pos.x), worldToCell(o.pos.z)) === h) return true; }
      return false;
    },
    /** A street door of a house our own men are in is walked through: no stack at it, no grenade into it. (Traced: two men waiting at the hole in the wall were killed by a third, who took the
     *  door of the house they stood in for the enemy's.) */
    friendlyDoor: function (g, u, door) {
      if (!this.DR.MATE) return false; var h = this._hid(g, door.ix, door.iz); if (!h) return false;
      for (var i = 0; i < g.units.length; i++) { var o = g.units[i]; if (o !== u && o.alive && !o.downed && o.team === u.team && !o.def.vehicle && this.inHouse(g, o, h)) return true; }
      return false;
    },
    /** THROUGH THE HOLE, A GRENADE FIRST. The men who waited for a hole in the party wall were walked through it the moment it was cut, one after another, into a room the
     *  side knew to be held. Now the nearest of them with a grenade in hand puts one through it, and they go in on its burst: the seconds they wait; 0 when nobody
     *  is known in that house, or nobody has one. (A charge is its own grenade.) `h` is the hole of `_mouseHole119`: cell (x, z) of the next house, wall e, ours beyond it. */
    holeNade: function (g, h) {
      if (!this.DR.HOLEN || h.charge || !g._held117) return 0; var d = EDGE_D[h.e], hx = cellCenter(h.x) + d[0] * TILE * 0.5, hz = cellCenter(h.z) + d[1] * TILE * 0.5, who = null, bd = 3;
      for (var i = 0; i < h.men.length; i++) { var u = h.men[i].u; if (!u.alive || u.downed || u._strSpot !== h.men[i].key || !(u.nades > 0) || !u.def.grenade || u.grenadeCd > 0 || u.suppState === 'Pinned') continue; var l = hyp(u.pos.x - hx, u.pos.z - hz); if (l < bd) { bd = l; who = u; } }
      if (!who || !g._held117(who.team, h.x, h.z, true) || this.mateNear(g, who.team, cellCenter(h.x), cellCenter(h.z), 0)) return 0;
      var from = new THREE.Vector3(hx + d[0] * TILE * 0.18, who.pos.y + who.def.size * 1.1, hz + d[1] * TILE * 0.18);
      if (!who._throwGrenade(hx - d[0] * TILE * 0.6, hz - d[1] * TILE * 0.6, 1.4, from)) return 0;
      g._holeNades122 = (g._holeNades122 || 0) + 1; return clamp(g._burstIn117(who), 0.1, 4);
    },
    /** One look at the drill `d` = { b, phase, ... } by its men. True while it has the section. */
    step: function (g, d, live, team, cmd, say) {
      var now = g.time, me = this, D = this.DR, b = d.b, inH = live.filter(function (u) { return me.inHouse(g, u, b.id); });
      var out = live.filter(function (u) { return inH.indexOf(u) < 0; }), foes = this._foesIn(g, team, b);
      var q5 = say || !live.length ? null : d.sq || live[0].squad;      // (how long it has been at houses with nobody seen or known within WAY.ABOUT u for two minutes: `_still122`, CU.STILL)
      if (q5) { if (g._knownFoeAt(team, b.cx, b.cz, this.WAY.ABOUT, 120)) q5._still122 = 0; else if (d.at != null && now > d.at && now - d.at < 2) q5._still122 = (q5._still122 || 0) + now - d.at; }
      d.at = now; if (d.t0 == null) d.t0 = now; if (!d.phase) { d.phase = this.rush !== 'old' && g.window122 === true ? 'close' : 'fire'; d.t = now; d.tries = 0; d.smokeN = 0; d.ap = null; d.re = 0; d.legs = 0; if (this.rush !== 'old') this._halt(g, live); if (say) say('fire', live.length); }
      if (d.phase === 'close') {
        if (inH.length < 2 && !this._closeUp(g, d, out, live, team, foes, now, say)) return true;
        // no way there by cover, and too far off to fire on the windows: nearer first, the old way, and look again from there
        if (!inH.length && d.ap && d.ap.st === 'none') { var ox = 0, oz = 0; for (var oi = 0; oi < out.length; oi++) { ox += out[oi].pos.x / out.length; oz += out[oi].pos.z / out.length; } if (this._rectD(b, ox, oz) > D.NEAR) { d.noAp = now + (d.ap.quick ? 48 : 0); d.phase = null; return true; } }
        d.phase = 'fire'; d.t = now; d.wonT = null; d.lane = null;
      }
      if (d.phase === 'fire') {
        if (inH.length >= 2) { d.phase = 'in'; d.t = now; }
        else {
          var el = now - d.t, NEW = this.rush !== 'old' && g.window122 === true, won;
          if (NEW) won = this._won(g, d, out, live, foes, team, el, now, say);
          else {
            var quiet = now - this._lastShot(g, team, b) >= D.QUIET;
            if (foes.length) g._squadFire(out, b.cx, b.cz, false, true);
            if (!foes.length) won = el >= (g._knownFoeAt(team, b.cx, b.cz, 30, 60) ? D.WARY : 1);
            else won = (el >= D.FIRE_MIN && quiet) || (el >= D.FIRE_MAX && (say || this._firing(g, foes, 6) <= 1));
          }
          if (NEW && !won && !say && el >= D.GIVE_UP && d.task) {
            d.t = now - Math.max(D.FIRE_MIN, D.GIVE_UP - 12); if (this._giveUp(g, d, team, now)) return true;
          }
          if (won) {
            var late = [], s = NEW ? d.told && live.filter(function (u) { return d.told.go.has(u); }).length >= 2 ? d.told : this._party(g, b, live) : this._split(g, live);
            // (nobody runs from further off than UP while there is a way to come up under cover)
            if (NEW && !say && d.ap && d.ap.st !== 'none' && !inH.length) { var fr = 0; s.go.forEach(function (u) { fr += me._rectD(b, u.pos.x, u.pos.z) / s.go.size; }); if (fr > this.UP && (d.far = (d.far | 0) + 1) < D.TRIES) { d.phase = null; d.told = null; return true; } }
            if (NEW && d.ap && d.ap.hole) { var aw = this._atWall(g, d, Array.from(s.go)); if (aw.length >= 2) { if (D.FOLLOW && d.ap.Tp) s.go.forEach(function (u) { if (aw.indexOf(u) < 0) late.push(u); }); else s.go.forEach(function (u) { if (aw.indexOf(u) < 0) { s.go.delete(u); s.cover.add(u); } }); } }
            d.cover = s.cover; d.go = s.go;
            if (!NEW && cmd && now - (d.smokeT || -99) > 30) { d.smokeT = now; g._aiAssaultSmoke(cmd, live, b.cx, b.cz); }
            var n = this._go(g, Array.from(d.go).filter(function (u) { return late.indexOf(u) < 0; }), b, now); if (n && late.length) { this._follow(g, d, late, b, now); n += late.length; g._late122n = (g._late122n || 0) + late.length; }      // (who is not at the wall yet comes by the party's way, not round by the street)
            if (!n) { d.phase = null; d.over = true; return false; }          // no way into it: the old drill's business
            d.phase = 'rush'; d.t = now; d.sent = n; g._rush122 = (g._rush122 || 0) + 1;
            if (say) say('rush', n);
          }
        }
      }
      if (d.phase === 'rush') {
        var go = Array.from(d.go).filter(function (u) { return u.alive && !u.downed && live.indexOf(u) >= 0; });
        this._press(g, d, go, b, now);
        if (D.FOLLOW) this._folTick(g, d, go, b, now);
        var cov = out.filter(function (u) { return d.cover.has(u); });
        if (this.rush !== 'old' && g.window122 === true && cov.length) { if (!(now - d.wonT < 0.45)) { d.wonT = now; if (d.fp && d.fp.st === 'go') this._fpStep(g, d, live[0].squad, [], now); var th = this._threats(g, team, d, this._lane(g, d, go.filter(function (u) { return !me._in(g, u, b); }).concat(cov.slice(0, 1)), now), now); this._dash(cov, now); this._ours(cov, now); this._lay(g, cov, th, now); d.team = team; this._help(g, d, live[0].squad, now); if (!th.length && foes.length) g._squadFire(cov, b.cx, b.cz, false, true); } }
        else if (foes.length) g._squadFire(cov, b.cx, b.cz, false, true);
        if (inH.length) { d.phase = 'in'; d.t = now; if (say) say('in', inH.length); }
        else if (go.length < 2 && live.length >= 4 || !go.length || now - d.t > D.RUSH_MAX) {
          if (++d.tries >= D.TRIES) { d.phase = null; d.over = true; g._rushFail122 = (g._rushFail122 || 0) + 1; return false; }
          this._again(g, d, live, b, now);
        }
      }
      if (d.phase === 'in') {
        if (inH.length) d.inT = now; else if (this._stepOut(g, d, live, b, now)) return true;
        if (!inH.length) { if (++d.tries >= D.TRIES) { d.phase = null; d.over = true; return false; } this._again(g, d, live, b, now); return true; }
        this._inUp(inH); if (D.BOUND && d.go) this._press(g, d, out.filter(function (q) { return d.go.has(q); }), b, now); var m = g._roomStep119(inH.filter(function (q) { return q._strSpot != null && !q._stack; }), foes);
        if (m) g._clearRoom119(m, b.cx, b.cz, 18);
        if (!d.joined && out.length && now - d.t >= D.JOIN && (inH.length >= 2 || !foes.length)) { d.joined = now; this._fpFree(out); this._follow(g, d, out.filter(function (q) { return !KIND_EMPLACED.has(q.def.kind) && q._strSpot == null; }), b, now); }
        else if (!d.joined && foes.length) g._squadFire(out.filter(function (q) { return q._strSpot == null; }), b.cx, b.cz, false, true);
        if (d.joined && D.FOLLOW) this._folTick(g, d, out, b, now);
        if (foes.length) d.quiet = now; else { if (d.quiet == null) d.quiet = d.t; this._sweep(g, d, inH, now); }
        if (!foes.length && now - d.quiet >= D.HOLD_S && (!d.left || now - d.quiet > D.SWEEP_MAX)) { d.phase = 'held'; d.t = d.held = now; g._held122 = (g._held122 || 0) + 1; if (d.task && live[0].squad) live[0].squad._had122 = { b: b, t: now }; if (say) say('held', inH.length); }
      } else if (d.phase === 'held') {
        if (inH.length) d.inT = now; else if (this._stepOut(g, d, live, b, now)) return true;
        if (!inH.length) { d.joined = null; this._again(g, d, live, b, now); return true; }
        if (foes.length) { d.phase = 'in'; d.t = now; d.quiet = now; return true; } this._inUp(inH); if (D.BOUND && d.go) this._press(g, d, out.filter(function (q) { return d.go.has(q); }), b, now); this._watch(g, d, inH, now);
        var lw = D.LOW ? (d.team = team, this._low(g, d, inH, now)) : false, w = lw ? null : g._roomStep119(inH.filter(function (q) { return q._strSpot != null && !q._stack && !(q._watch122 && q._strSpot === q._watch122.key); }), []);
        if (w) g._clearRoom119(w, b.cx, b.cz, 18);
        for (var j = 0; j < inH.length; j++) { var h = inH[j]; if (h._strSpot == null && !h.path.length && !h._stack) { g._clearRoom119(h, b.cx, b.cz, 18); break; } if (g._atStrSpot(h) && !h.hold) { h.hold = true; h.posture = 'defend'; h.anchor.copy(h.pos); h.path = []; if (h._watch122 && h._watch122.key === h._strSpot) h.targetFace = Math.atan2(h._watch122.fx - h.pos.x, h._watch122.fz - h.pos.z); } }
        if (D.FOLLOW) this._folTick(g, d, out, b, now); if (now - (d.late || 0) > 4) { d.late = now; this._fpFree(out); this._follow(g, d, out.filter(function (q) { return !KIND_EMPLACED.has(q.def.kind) && !q.path.length && q._strSpot == null; }), b, now); }
      }
      return true;
    },
    /** The fire is not going to open the way: another held house of the objective, if there is one (true), else the fire goes on from here. */
    _giveUp: function (g, d, team, now) {
      (d.gave || (d.gave = {}))[d.b.id] = now; var not = new Set(); for (var q in d.gave) if (now - d.gave[q] < 120) not.add(+q);
      var other = this.houseFor(g, team, d.task.x, d.task.z, (d.task.r || 10) + 8, not); g._gaveUp122 = (g._gaveUp122 || 0) + 1; d.smokeN = 0;
      if (!other) return false; if (d.fp) this._fpFree(d.fp.posts); d.fp = null; d.b = other; d.phase = null; d.ap = null; d.told = null; d.legs = 0; d.t0 = d.tk = null; return true;
    },
    /** The storm party has left its start line: it is on a leg that goes nearer than TK.OFF, or has got there. */
    _within: function (g, d) {
      var A = d.ap, me = this, near = function (u) { return u.alive && !u.downed && !me._tkFar(g, d.b, u.pos.x, u.pos.z, false); };
      if (d.phase === 'close' && A && A.st === 'go' && A.J && !me._tkFar(g, d.b, A.J.x, A.J.z, A.J.v > this.CU.HID)) return true;
      return (d.phase === 'fire' || (d.legs | 0) > 0) && !!d.told && Array.from(d.told.go).some(near);
    },
    /** FOR WHOEVER SHELLS A HOUSE FROM OUTSIDE THE SECTION (tanks, guns, mortars): what is a section of this side doing about the house at (x, z)?
     *  'fire': it is working up to it and waits for its windows to be shut, so every shell helps; 'lift': its party has left its start line for it, is in it, or
     *  holds it: not one more into that house; null: nobody of ours is at it, or it is no house. */
    lift: function (g, team, x, z) {
      var gx = worldToCell(x), gz = worldToCell(z), id = inGrid(gx, gz) ? this._hid(g, gx, gz) : 0, r = null; if (!id || !(g.drill122 === true || g._ord122 > 0)) return null;
      var look = function (d) { if (!d || d.over || !d.phase || !d.b || d.b.id !== id) return; if (d.phase === 'rush' || d.phase === 'in' || d.phase === 'held' || me._within(g, d)) r = 'lift'; else if (!r) r = 'fire'; }, me = this;
      for (var i = 0; i < g.squads.length; i++) { var q = g.squads[i], d = q._dr122; if (d && d.b && d.b.id === id && q.members && q.members.some(function (u) { return u.alive && u.team === team; }) && (!d.task || q._task === d.task)) look(d); }
      if (g._clears119) g._clears119.forEach(function (c) { if (c.team === team) look(c.dr122); });
      return r;
    },
    /** The drills going on, for the sections that fire them in (`fireFor`). */
    _drill: function (g, d, team, sq, now) { var L = (g._drs122 || []).filter(function (q) { return q.d !== d && now - q.d.thrT < 10 && now >= q.d.thrT; }); L.push({ d: d, team: team, sq: sq }); g._drs122 = L; },
    /** What may be left open of the way after `el` s of fighting for it. */
    _most: function (el) { var W = this.WAY; return Math.min(W.TOP, W.OPEN + Math.max(0, el - 8) * W.RISE); },
    /** Is the way across open? Lays the fire and the smoke that open it. Twice a second at most; the answer holds between. */
    _won: function (g, d, out, live, foes, team, el, now, say) {
      var D = this.DR, W = this.WAY; if (d.wonT != null && now >= d.wonT && now - d.wonT < 0.45) return false; d.wonT = now;
      if (!out.length) return true; if (d.fp && d.fp.st === 'go') this._fpStep(g, d, live[0].squad, [], now);
      var up = d.ap && d.ap.st === 'go' && d.told ? out.filter(function (u) { return d.told.go.has(u); }) : [];
      var lane = this._lane(g, d, up.length ? up : out, now), thr = this._threats(g, team, d, lane, now), blind = this._lay(g, out, thr, now), n = thr.length;
      d.team = team; this._drill(g, d, team, live[0].squad, now); this._dash(out, now); this._ours(out, now); this._help(g, d, live[0].squad, now);
      // THE PARTY STAYS WHERE IT IS, out of sight, till it goes; the covering party looks for places it can fire from
      if (!d.told || (up.length < 2 && now - d.told.t > 15)) { d.told = this._party(g, d.b, live); d.told.t = now; }
      var cov = function (u) { return d.told.cover.has(u); };
      if (blind.length) this._shift(g, blind.filter(cov), thr, now);
      if (n && el < 20) this._shift(g, this._bare(g, out.filter(cov), thr), thr, now);
      if (foes.length && !n) g._squadFire(out, d.b.cx, d.b.cz, false, true);                   // known in the house, and nobody of theirs sees the way: the front itself
      var need = foes.length ? up.length ? 3 : D.FIRE_MIN : n ? 3 : g._knownFoeAt(team, d.b.cx, d.b.cz, 30, 60) ? D.WARY : 1, max = this._most(el);
      if (d.E > max && el >= 2) this._screen(g, d, live, thr, lane, now);
      d.why = 'E ' + d.E.toFixed(2) + ' of ' + n + ' len ' + lane.len.toFixed(0) + ' blind ' + blind.length;
      if (el < need) return false;
      return d.E <= max || (!!say && el >= D.FIRE_MAX);
    },
    _in: function (g, u, b) { return this.inHouse(g, u, b.id); },
    /** Is he waiting for a hole through a party wall (`Game._mouseHole119`)? */
    _atHole: function (g, u) { var M = g._mholes119, w = false; if (M) M.forEach(function (h) { if (!h.done && h.men.some(function (m) { return m.u === u; })) w = true; }); return w; },
    /** How many of the enemy known in the house have fired in the last `s` seconds. */
    _firing: function (g, foes, s) { var n = 0; for (var i = 0; i < foes.length; i++) { var o = foes[i].o; if (o && o.alive && !o.downed && o._winT != null && g.time - o._winT < s) n++; } return n; },
    /** Can a man stand at (x, z) on storey L of a house, by its stairs? */
    _stands: function (g, x, z, L) {
      var S = g.structures; if (!S.standable(x, z, L) || S.featAt(x, z, L)) return false;
      if (L === 0) return this._roofed(g, x, z);
      if (!S.floorMat(x, z, L)) return false;
      var R = g.pathfinder.levelReach(L); return !R || !!R[z * GRID + x];
    },
    /** BY FLOORS. A house is not clear because nobody has shot from it for five seconds: the lowest storey none of the men
     *  has stood on gets a pair, then the next one up. `d.left`: the storeys still to walk, a bit each. */
    _sweep: function (g, d, inH, now) {
      var b = d.b, n = window.Structures.LEVELS, L, i, N2 = GRID * GRID;
      if (d.tops == null) { d.tops = 0; d.seen = 0; for (i = 0; i < b.cells.length; i++) for (L = 0; L < n; L++) if (!((d.tops >> L) & 1) && this._stands(g, b.cells[i].x, b.cells[i].z, L)) d.tops |= 1 << L; }
      for (i = 0; i < inH.length; i++) d.seen |= 1 << (inH[i].lvl | 0);
      d.left = d.tops & ~d.seen; if (!d.left) return;
      for (L = 0; !((d.left >> L) & 1); ) L++;
      if (now - (d.sweepT || -9) < 2 || inH.some(function (u) { return u._strSpot != null && u.path.length && Math.floor(u._strSpot / N2) === L; })) return;
      d.sweepT = now;
      var free = inH.filter(function (u) { return !u._stack && !KIND_EMPLACED.has(u.def.kind) && u.suppState !== 'Pinned'; }).sort(function (p, q) { return (q.lvl | 0) - (p.lvl | 0) || p.id - q.id; });
      for (i = 0; i < free.length && i < 2; i++) this._toStorey(g, free[i], b, L);
    },
    /** Him to a room on storey L of house `b`: near him, a window for choice, not a mate's. False: no way up. */
    _toStorey: function (g, u, b, L) {
      var S = g.structures, best = null, bs = -Infinity, taken = new Set(), i;
      for (i = 0; i < g.units.length; i++) { var o = g.units[i]; if (o !== u && o.alive && o.team === u.team && o._strSpot != null) taken.add(o._strSpot); }
      for (i = 0; i < b.cells.length; i++) {
        var c = b.cells[i]; if (!this._stands(g, c.x, c.z, L)) continue;
        var key = (L * GRID + c.z) * GRID + c.x; if (S.fires.length && !g._strSpotSound(key)) continue;
        var s = Math.min(2, S.firingValue(c.x, c.z, L)) * 0.6 - hyp(cellCenter(c.x) - u.pos.x, cellCenter(c.z) - u.pos.z) * 0.3 - (taken.has(key) ? 3 : 0);
        if (s > bs) { bs = s; best = { x: c.x, z: c.z, key: key }; }
      }
      if (!best) return false;
      u.target = null; u.groundAtk = null; u.hold = false; u._strSpot = null;
      u.orderMove(cellCenter(best.x), cellCenter(best.z), false, 'fast', L);
      if (u._pathPartial || !u.path.length) return false;
      u._strSpot = best.key; u.explicit = false; u._pendingCover = true; (g._entryMen119 || (g._entryMen119 = new Set())).add(u); u._entryN119 = 0; u._entryT119 = g.time;
      g._innerPlan119(u, best.key, cellCenter(best.x), cellCenter(best.z), L, 'fast', null);
      return true;
    },
    /** A STEP OUTSIDE IS NOT A DEFEAT. A man's way from one room to the next can lead through the hole into the house beside and in again. With nobody in the house for that one look the drill
     *  took itself for beaten back, and after three of them it was called off (8 of 48 streets of Cologne, with up to six men left; five of the eight houses were not held). Somebody of
     *  ours was in it less than OUT_S ago, and one of them, near it, is still on his way to a room of it: it goes on. */
    _stepOut: function (g, d, live, b, now) {
      var S = this.DR.OUT_S, me = this, C = b.cells; if (!S || d.inT == null || now < d.inT || now - d.inT >= S) return false;
      var on = live.some(function (u) { if (!u.path.length || u._strSpot == null || u.suppState === 'Pinned' || me._rectD(b, u.pos.x, u.pos.z) > 4) return false; var k = u._strSpot % (GRID * GRID), x = k % GRID, z = (k - x) / GRID; return C.some(function (c) { return c.x === x && c.z === z; }); });
      if (on && d.outN !== d.inT) { d.outN = d.inT; g._stepOut122 = (g._stepOut122 || 0) + 1; } return on;
    },
    /** Out of the house, or never into it. With two men still within 25 m of its wall they go again now, the rest covering;
     *  else the section starts over with its fire. */
    _again: function (g, d, live, b, now) {
      var me = this, ours = this.DR.BOUND && d.held != null && live.length && !this._foesIn(g, live[0].team, b).length ? 15 : 6, near = live.filter(function (u) { return u.suppState !== 'Pinned' && u._cc().rank < 3 && !KIND_EMPLACED.has(u.def.kind) && me._rectD(b, u.pos.x, u.pos.z) < ours; });
      d.t = now; d.quiet = null; d.joined = null;
      if (near.length >= (ours > 6 ? 1 : 2) && this._go(g, near, b, now)) { d.go = new Set(near); d.cover = new Set(live.filter(function (u) { return near.indexOf(u) < 0; })); d.phase = 'rush'; }
      else if (this.rush !== 'old' && g.window122 === true) { d.phase = 'close'; d.ap = null; d.told = null; d.smokeN = 0; } else d.phase = 'fire';
    },
    /** THE LAST LEG IS A SPRINT: 4.5 m/s on a street, 2.5 over rubble (Move Fast is the 3.4 and 1.9 a man with kit keeps up for minutes), and it tires as one. */
    SPRINT: 1.35,
    sprint: function (u) { var d = this._drOf(u); return d && d.phase === 'rush' && this.rush !== 'old' && u.game.time - u._rush122 < 20 && !(u.fatigue > 0.9) ? this.SPRINT : 1; },
    /** On the rush (sent in the last 30 s, a way to run or a place in a stack, not inside yet, not broken): the wall is
     *  the cover he is running for, and lying down in the street 30 m short of it is what gets him killed. */
    rushing: function (u) {
      return u.game.time - u._rush122 < 30 && (u.path.length > 0 || !!u._stack) && !u._inRoom() && u._cc().rank < 4 && !(this.BR.AT && u._fatigued() && this.closing(u));      // (on the way to the start line he gets his breath)
    },
    /** A section on the drill keeps its grenades for the rooms: twelve were thrown at the front from thirty metres in one
     *  assault of the range, every one burst at the foot of the wall, and there was none left at the door. */
    holdNade: function (u) {
      var d = this._drOf(u);
      if (!(d && d.b && !d.over && d.phase && this._his(u, d))) return false;
      return this._rectD(d.b, u.pos.x, u.pos.z) > this.NADE.G;      // (at the wall: `nadeIn` finds the window, or he keeps it)
    },
    /** A grenade for somebody in a house, thrown from outside it. Into a ground-floor window from up to 15 m, a first-floor
     *  one from 10, and it goes in more often the nearer he is; from further it is a grenade wasted on the wall (false).
     *  Null: not a house, or he is in it: the plain throw. */
    NADE: { G: 3.7, UP: 2.5 },
    nadeIn: function (u, tx, tz) {
      var g = u.game, S = g.structures, x = worldToCell(tx), z = worldToCell(tz);
      if (!S || !S.any || !inGrid(x, z) || !S.has(x, z)) return null;
      var id = this._hid(g, x, z); if (!id || this.inHouse(g, u, id)) return null;
      var L = 0;
      for (var i = 0; i < g.units.length; i++) { var o = g.units[i]; if (o.alive && areHostile(u.team, o.team) && worldToCell(o.pos.x) === x && worldToCell(o.pos.z) === z) { L = o.lvl | 0; break; } }
      if (L > 1) return false;
      var P = this._spots(g, { cells: [{ x: x, z: z }] }), best = null, bd = Infinity;
      for (var j = 0; j < P.length; j++) {
        var p = P[j]; if (p.L !== L) continue;
        var dx = u.pos.x - p.ox, dz = u.pos.z - p.oz, d = hyp(dx, dz);
        if ((dx * EDGE_D[p.e][0] + dz * EDGE_D[p.e][1]) / (d || 1) < 0.3 || d >= bd) continue;
        bd = d; best = p;
      }
      if (!best || bd > (L ? this.NADE.UP : this.NADE.G)) return false;
      if (Math.random() > clamp(1.1 - bd / (L ? 4 : 6), 0.3, 0.92)) return { x: best.ox + EDGE_D[best.e][0] * 0.4, z: best.oz + EDGE_D[best.e][1] * 0.4, from: null };   // short: at the foot of the wall
      var e = EDGE_D[best.e];
      return { x: cellCenter(x), z: cellCenter(z), from: new THREE.Vector3(best.ox - e[0] * 0.08, best.oy, best.oz - e[1] * 0.08) };
    },
    /** The floor a grenade let go inside a house at `from` comes down on. */
    nadeFloor: function (g, from, e) {
      var S = g.structures, L = this.storeyAt(g, from.x, from.y, from.z), x = worldToCell(e.x), z = worldToCell(e.z);
      if (L < 0) L = S && S.any && inGrid(x, z) && S.has(x, z) ? S.levelOf(x, z, from.y) : -1;
      if (L < 1 || !inGrid(x, z) || !S.floorMat(x, z, L)) return null;
      return S.floorY(x, z, L);
    },
    /** HE IS THE HOUSE'S. From the rush till it is held the storm party, whoever follows it and whoever stands in the house have one thing to do. (46 houses fought again: at the moment one was
     *  taken, 21 of the 84 men of the storm parties were in it, 19 houses of 23 with one man or none. The phase was no longer `rush` once the first was in, and the others, at the wall,
     *  backed away from the nearest enemy, marched to the last alarm or went back where they had come from; those inside walked out by the same rules. The enemy came back into one of the 23.) */
    bound: function (u) {
      if (!this.DR.BOUND) return false; var d = this._drOf(u); if (!d || !d.b || d.over || !this._his(u, d) || u._keep122) return false;
      if (d.phase !== 'rush' && d.phase !== 'in' && d.phase !== 'held') return false; return !!(d.go && d.go.has(u)) || !!u._fol122 || this.inHouse(u.game, u, d.b.id);
    },
    /** Those of the party who are still outside: on their feet and running while they have a way; whose walk has gone is sent again, one a second. */
    _press: function (g, d, go, b, now) {
      for (var i = 0; i < go.length; i++) {
        var u = go[i]; if (u._fol122) continue;
        // nobody lies down in the street he is crossing, short of being pinned in it
        if (!this._in(g, u, b) && u.path.length && u.suppState !== 'Pinned' && !(u._stack && u._stack.at >= 0)) { if (u.posture !== 'normal') u.posture = 'normal'; u._proneReflex = false; if (u.moveMode !== 'fast' && u.moveMode !== 'sneak') u.moveMode = 'fast'; }
        // …and a man whose walk has gone is sent again, with a claim or without one: sent from inside another house he
        // counted as indoors to everybody who asks again (`_entryTick119`), and stood there with his claim for the whole rush
        else if (!this._in(g, u, b) && !u.path.length && !u._stack && now - (u._rush122 || 0) > 3 && now - (d.again || -9) >= 1 && !this._atHole(g, u)) { d.again = now; if (!this._go(g, [u], b, now)) u._rush122 = now; }
      }
    },
    /** The ways a man on foot can come into house `b` by on the ground floor, two cells apart at least: {x, z} inside, e the side, nb the house beyond it (0: the street). */
    _waysIn: function (g, b) {
      if (b._ways122 && g.time >= b._waysT && g.time - b._waysT < 8) return b._ways122; var S = g.structures, W = [], i, e, c;
      for (i = 0; i < b.cells.length; i++) { c = b.cells[i]; if (!this._stands(g, c.x, c.z, 0)) continue; for (e = 0; e < 4; e++) { var ox = c.x + EDGE_D[e][0], oz = c.z + EDGE_D[e][1]; if (!inGrid(ox, oz) || this._hid(g, ox, oz) === b.id || !S.canCross(ox, oz, 0, -EDGE_D[e][0], -EDGE_D[e][1])) continue; if (!W.some(function (w) { return Math.abs(w.x - c.x) <= 1 && Math.abs(w.z - c.z) <= 1; })) W.push({ x: c.x, z: c.z, e: e, nb: this._hid(g, ox, oz) }); break; } }
      W.sort(function (p, q) { return (p.nb ? 1 : 0) - (q.nb ? 1 : 0) || p.z - q.z || p.x - q.x; }); b._waysT = g.time; return b._ways122 = W;
    },
    /** A HOUSE TAKEN IS HELD AT ONCE: one man beside each way in, the street's before the next house's, one at the head of the stairs; half the men at most, the rest to the windows as before. One is told off a look. */
    _watch: function (g, d, inH, now) {
      if (!this.DR.POSTS || inH.length < 2 || now - (d.watchT == null ? -9 : d.watchT) < 0.9) return; d.watchT = now;
      var me = this, b = d.b, S = g.structures, i, k, w, W = d.watch = (d.watch || []).filter(function (p) { return p.u.alive && !p.u.downed && inH.indexOf(p.u) >= 0 && p.u._strSpot === p.key && p.u._watch122 === p; }); if (W.length >= inH.length >> 1) return;
      var ways = this._waysIn(g, b), want = null, side = function (x, z, dx, dz) { return inGrid(x + dx, z + dz) && me._hid(g, x + dx, z + dz) === b.id && me._stands(g, x + dx, z + dz, 0) && S.canCross(x, z, 0, dx, dz); };
      for (i = 0; i < ways.length && !want; i++) { w = ways[i]; k = 'w' + w.x + ',' + w.z; if ((d.noWay && d.noWay[k]) || W.some(function (p) { return p.k === k; })) continue; var E0 = EDGE_D[w.e], C = [[E0[1], E0[0]], [-E0[1], -E0[0]], [-E0[0], -E0[1]]], at = null; for (var j = 0; j < 3 && !at; j++) if (side(w.x, w.z, C[j][0], C[j][1])) at = { x: w.x + C[j][0], z: w.z + C[j][1] }; at = at || w; want = { k: k, x: at.x, z: at.z, L: 0, fx: cellCenter(w.x) + E0[0] * TILE * 0.5, fz: cellCenter(w.z) + E0[1] * TILE * 0.5 }; }
      if (!want && !(d.noWay && d.noWay.s) && !W.some(function (p) { return p.k === 's'; })) for (i = 0; i < b.cells.length && !want; i++) { var c = b.cells[i]; if (S.featAt(c.x, c.z, 0)) for (var e = 0; e < 4 && !want; e++) { var x = c.x + EDGE_D[e][0], z = c.z + EDGE_D[e][1]; if (inGrid(x, z) && this._hid(g, x, z) === b.id && this._stands(g, x, z, 1) && !S.featAt(x, z, 1)) want = { k: 's', x: x, z: z, L: 1, fx: cellCenter(c.x), fz: cellCenter(c.z) }; } }
      if (!want) return; var X = cellCenter(want.x), Z = cellCenter(want.z), F = inH.filter(function (u) { return !(u._watch122 && u._strSpot === u._watch122.key) && !u._stack && !u._keep122 && u.suppState !== 'Pinned' && !KIND_EMPLACED.has(u.def.kind); }).sort(function (p, q) { return hyp(p.pos.x - X, p.pos.z - Z) + Math.abs((p.lvl | 0) - want.L) * 5 - hyp(q.pos.x - X, q.pos.z - Z) - Math.abs((q.lvl | 0) - want.L) * 5 || p.id - q.id; }), u = F[0]; if (!u) return;
      var old = u._strSpot, key = (want.L * GRID + want.z) * GRID + want.x; u.target = null; u.groundAtk = null; u.hold = false; u._strSpot = null; u.orderMove(X, Z, false, 'fast', want.L); if (u._pathPartial) { u.path = []; u.state = 'idle'; u._strSpot = old; (d.noWay || (d.noWay = {}))[want.k] = 1; return; }
      u._strSpot = key; u.explicit = false; want.key = key; want.u = u; u._watch122 = want; d.watch.push(want); g._watch122 = (g._watch122 || 0) + 1;
    },
    /** Is he one of a section taking a house now (rushing it, in it, or just come to hold it)? */
    assaulting: function (u) {
      var d = this._drOf(u); if (!d || !d.b || d.over || !this._his(u, d)) return false;
      return d.phase === 'rush' || d.phase === 'in' || (d.phase === 'held' && u.game.time - d.held < 20);
    },
    /* A TAKEN HOUSE IS KEPT. A section sent on gave up every claim it held, walked out, and the enemy walked back in behind
     * it. So two men of a section of eight or more (MIN) stay at its windows (`u._keep122`) while the enemy is known
     * within KEEP.NEAR: out of the doctrine's hands (`_aiSquadRecs`, `keepers`), with their claim. They cover the next
     * bound from there, and they follow when their section holds its next house (JOIN s after), when it leaves a new pair
     * elsewhere, when nobody has been known near for KEEP.T s, or when one of them falls: NOBODY STAYS ALONE (PAIR). (One man
     * of a section of five used to stay: 38 of the 84 left behind on 312 streets were alone in the house.) */
    KEEP: { MIN: 8, PAIR: 1, JOIN: 8, NEAR: 45, T: 60, MAX: 420 },
    leave: function (g, rec, kind) {
      var d = rec.sq._dr122; if (!d || !d.b || d.over || d.phase !== 'held') return;
      rec.sq._had122 = null; if (kind !== 'withdraw') this._keep(g, rec, d.b);
    },
    /** …and one that is given its next house, by its own drill or by somebody who has wiped the last (`sq._dr122 = null`), leaves them too; not when it is the same house again. */
    _guard: function (g, rec, next) {
      var sq = rec.sq, had = sq._had122; if (!had || (next && next.id === had.b.id)) return 0;
      sq._had122 = null; return g.time - had.t > this.KEEP.MAX ? 0 : this._keep(g, rec, had.b);
    },
    _keep: function (g, rec, b) {
      var me = this, live = rec.live, S = g.structures, n = 0; if (live.length < this.KEEP.MIN || !g._knownFoeAt(live[0].team, b.cx, b.cz, this.KEEP.NEAR, 90)) return 0;
      var fv = function (u) { return S.firingValue(worldToCell(u.pos.x), worldToCell(u.pos.z), u.lvl | 0); };
      var men = live.filter(function (u) { return u._strSpot != null && u !== rec.sq.leader && !KIND_EMPLACED.has(u.def.kind) && !u._keep122 && me.inHouse(g, u, b.id) && g._atStrSpot(u) && fv(u) > 0; }).sort(function (p, q) { return fv(q) - fv(p) || p.id - q.id; });
      if (this.KEEP.PAIR) { if (men.length < 2) return 0; (rec.sq.members || []).forEach(function (u) { if (u._keep122 && u._keep122.id !== b.id) me._relieve(u); }); }
      for (var i = 0; i < men.length && i < (this.KEEP.PAIR || live.length >= 8 ? 2 : 1); i++) { men[i]._keep122 = { id: b.id, x: b.cx, z: b.cz, t: g.time, seen: g.time }; g._kept122 = (g._kept122 || 0) + 1; n++; }
      if (n === 2) { men[0]._keep122.mate = men[1]; men[1]._keep122.mate = men[0]; }
      return n;
    },
    /** Off guard: he follows his section. */
    _relieve: function (u) { u._keep122 = null; u._strSpot = null; u.hold = false; if (this.KEEP.PAIR && u.posture === 'defend') u.posture = 'normal'; },
    /** His comrade is gone, or their section holds the house the two covered from here. */
    _relieved: function (g, u, k) {
      var K = this.KEEP, m = k.mate, d = u.squad && u.squad._dr122;
      if (K.PAIR && m && (!m.alive || m.downed || !m._keep122 || m._keep122.id !== k.id)) return true;
      return !!(K.JOIN && d && d.b && !d.over && d.b.id !== k.id && d.phase === 'held' && g.time - d.held > K.JOIN);
    },
    /** Closed up in the house it took: SHUT of its men on foot are in it, or SHUT_S s have gone. */
    _shut: function (g, d, live) {
      var n = 0, m = 0, me = this; if (g.time - d.held > this.DR.SHUT_S) return true;
      live.forEach(function (u) { if (KIND_EMPLACED.has(u.def.kind) || !u.alive || u.downed || u._keep122) return; m++; if (me.inHouse(g, u, d.b.id)) n++; }); return n >= m * this.DR.SHUT;
    },
    /** FOR WHOEVER GIVES THE SECTIONS THEIR HOUSES: this one has house `id` (any, without it) and is closed up in it: it can be given the next. */
    ready: function (g, sq, id) { var d = sq._dr122; return !!(d && !d.over && d.b && d.phase === 'held' && (id == null || d.b.id === id) && g.time - d.held > this.DR.HELD_S && this._shut(g, d, sq.members)); },
    /** An order that names a house (`t.house`, or a point in the middle of one and no more room than it takes) means that one, whatever is known of the next. */
    _named: function (g, t) {
      var b = t.house || (t.r != null && t.r < 10) ? this.buildingAt(t.x, t.z, 1) : null;
      return b && b.cells && b.id && (t.house ? t.house === b.id : hyp(b.cx - t.x, b.cz - t.z) < 1.5) ? b : null;
    },
    /** A man told to hold at the jump-off (`_closeUp`) is not left there when the drill is over, or was never finished. */
    _letGo: function (u, ask) {
      var q = u._vol122 ? u._vol122.d : u.squad && u.squad._dr122; if (ask && q && !q.over && q.phase && q.task && this._his(u, q)) return;
      u._jump122 = null; if (u._gunSpot && u._ap122 && u._gunSpot.x === u._ap122.x && u._gunSpot.z === u._ap122.z) u._gunSpot = null;
      if (u.hold && u._strSpot == null) { u.hold = false; if (u.posture === 'defend') u.posture = 'normal'; }
    },
    /** Each doctrine tick: the men left in houses are nobody's to task, and those no longer needed go back to their section. */
    keepers: function (g, T, claimed) {
      for (var i = 0; i < g.units.length; i++) {
        var u = g.units[i], k = u._keep122; if (u._vol122 && u.team === T) { if (g.time - u._vol122.t > 3 || g.time < u._vol122.t || !u.alive) { u._vol122 = null; u._fol122 = null; if (u._strSpot == null) { u.hold = false; if (u.posture === 'defend') u.posture = 'normal'; } } else claimed.add(u); } if (u._post122 && u.team === T && g.time - u._post122.s > 5) { if (u._strSpot == null) this._unpost(u); else u._post122 = null; } if (u._jump122 != null && u.team === T) this._letGo(u, true); else if (u._gunSpot && u._gunSpot.s122 != null && u.team === T && g.time - u._gunSpot.s122 > 5) { u._gunSpot = null; if (u._strSpot == null) u.hold = false; } if (!k || u.team !== T) continue;
        if (!u.alive || u.downed || u._strSpot == null) { u._keep122 = null; continue; }
        if (g._knownFoeAt(T, k.x, k.z, this.KEEP.NEAR, 20)) k.seen = g.time;
        if (g.time - k.seen > this.KEEP.T || g.time - k.t > this.KEEP.MAX || this._relieved(g, u, k)) { this._relieve(u); continue; }
        if (!u.hold && g._atStrSpot(u)) { u.hold = true; u.posture = 'defend'; u.path = []; }
        claimed.add(u);
      }
    },
    /** IS HE ON THE PLAYER'S ORDER TO CLEAR A HOUSE (`drillOrder122`)? From the order till they hold the house and are sent elsewhere, have given up, or he is told something else. */
    ordered: function (u) { var r = u && u._clear119; return !!(r && r.dr122 && !r.over122 && !(u._lastOrderT > (u._clrT122 || 0))); },
    /** WHAT A SECTION ON THE PLAYER'S CLEAR ORDER IS AT, for the order of battle and the counters: it said "Holding where it stands" of men on their way up the stairs. '' when most of it is not on one, or has broken. */
    orderText: function (g, sq) {
      var n = 0, all = 0, rec = null, me = this; if (!sq || sq.state === 'broken' || sq.state === 'pinned') return '';
      sq.members.forEach(function (u) { if (!u.alive || u.downed || u.team !== g.playerTeam || u.def.vehicle) return; all++; if (me.ordered(u)) { n++; rec = u._clear119; } });
      if (!rec || n * 2 < all) return ''; var d = rec.dr122, foes = d.b ? this._foesIn(g, rec.team, d.b).length : 0, seen = foes ? ', ' + foes + ' seen in it' : '';
      if (d.phase === 'held') return 'Holding the house' + seen; if (d.phase === 'in') return 'In the house, room by room' + seen; if (d.phase === 'rush') return 'Going into the house' + seen; if (d.phase === 'fire') return 'Fire on the windows' + seen;
      return 'Closing up on the house' + seen;
    },
    /** How many such orders are being carried out (`Game._ord122`). The page asks that number first: with none, a game without `drill122` asks nothing of the drill. */
    countOrders: function (g) { var n = 0; if (g._clears119) g._clears119.forEach(function (c) { if (c.dr122 && !c.over122 && c.men.length) n++; }); return g._ord122 = n; },
    /** The player's "Clear building" by the drill (`Game._clearHouse119`): his men, whatever sections they are of, on one
     *  record. Returns how many are on it; 0 when there is no way into the house. */
    clearHouse: function (g, men, h) {
      var b = this._house(g, h.x, h.z), C = g._clears119 || (g._clears119 = new Map()), me = this; if (!b || !b.cells.length) return 0;
      if (!b.cells.some(function (c) { return me._stands(g, c.x, c.z, 0); })) return 0;
      var rec = C.get(h.id);
      if (!rec) C.set(h.id, rec = { id: h.id, x: cellCenter(h.x), z: cellCenter(h.z), t0: g.time, cleared: false, team: men[0].team, men: [] });
      if (!rec.dr122 || rec.dr122.over) { rec.dr122 = { b: b }; rec.cleared = false; }
      for (var i = 0; i < men.length; i++) {
        var u = men[i];
        if (u._clear119 && u._clear119 !== rec && u._clear119.men) u._clear119.men = u._clear119.men.filter(function (m) { return m !== u; });
        u._assault = null; u.queue = []; u._clear119 = rec; u._clrT122 = g.time;
        if (rec.men.indexOf(u) < 0) rec.men.push(u);
      }
      rec.over122 = false; this.countOrders(g);
      this.clearTick(g, rec); this.countOrders(g);
      return rec.over122 ? 0 : men.length;
    },
    /** The player's clear, twice a second. An order of his to one of the men takes that man off it. True: it is over. */
    clearTick: function (g, rec) {
      var d = rec.dr122, me = this, b = d.b, was = g._aiOrders, mine = rec.team === g.playerTeam;
      var men = rec.men = rec.men.filter(function (u) { return u.alive && !u.downed && u._clear119 === rec && !(u._lastOrderT > (u._clrT122 || 0)); });
      var toast = function (t, bad) { if (mine && g.ui) g.ui.toast(t, bad); };
      if (!men.length) { if (g.clearKeep122 !== false && rec.roll122 && !rec.cleared && !rec.roll122.some(function (u) { return u.alive && !u.downed && !u.surrendered; })) toast('Nobody is left to clear that house', 'bad'); return true; } rec.roll122 = men;      // (all of them down, not sent elsewhere)
      var live = men.filter(function (u) { return me.canSeat(u) && u.ccState !== 'routed' && u.ccState !== 'broken'; }); if (!live.length) return false;
      var say = function (ph, n) {
        if (ph === 'fire') {
          var fo = me._foesIn(g, rec.team, b).length;      // (26 Dec, main) twenty-two such orders on four city maps: fifteen men took a house held by two or three, five to nine against eight were gone in a minute. He is told so while he can still send a tank
          if (fo) toast(g.clearKeep122 !== false && fo * 2 > live.length ? fo + ' of them seen in that house, and ' + (live.length === 1 ? 'one man goes' : live.length + ' go') + ' in: shells on it first, or a second section' : 'Fire on the windows first, then in');
        }
        else if (ph === 'rush') toast((n === 1 ? 'One man going' : n + ' men going') + (d.ap && d.ap.hole ? ' in through the wall from next door' : ' in') + (d.cover && d.cover.size ? ', ' + d.cover.size + ' covering' : ''));
        else if (ph === 'in') toast('In the house: room by room');
        else if (ph === 'held') { rec.cleared = g.time; g._housesCleared119 = (g._housesCleared119 || 0) + 1; toast('House cleared: ' + (n === 1 ? 'one man' : n + ' men') + ' holding it'); if (g.effects) g.effects.marker(rec.x, rec.z, 0x80ff80); }
      };
      g._aiOrders = true;                       // (the drill's own moves are not the player speaking: `_lastOrderT` marks his)
      try {
        var cx = 0, cz = 0; for (var i = 0; i < live.length; i++) { cx += live[i].pos.x / live.length; cz += live[i].pos.z / live.length; }
        if (!live.some(function (u) { return me.inHouse(g, u, b.id); }) && this._rectD(b, cx, cz) > this._farOf(g, d)) this._approach(g, d, live, cx, cz);
        else if (!this.step(g, d, live, rec.team, null, say)) { toast(d.sent ? 'Driven back from the house' : 'No way into that house', 'bad'); for (i = 0; i < men.length; i++) { men[i]._clear119 = null; if (men[i]._jump122 != null) this._letGo(men[i]); } rec.over122 = true; return true; }
        if (rec.cleared && d.phase !== 'held') rec.cleared = false;
      } finally { g._aiOrders = was; }
      if (mine) for (i = 0; i < live.length; i++) if (live[i].path.length) live[i].explicit = true;
      return false;
    },
    /** Too far off to fire on the windows: up to within APP u of the wall, in line abreast, cover for choice. */
    APP: 13,
    _approach: function (g, d, live, cx, cz) {
      if (d.appT != null && g.time - d.appT < 6 && live.some(function (u) { return u.path.length; })) return;
      d.appT = g.time;
      var b = d.b, dx = cx - b.cx, dz = cz - b.cz, l = hyp(dx, dz) || 1, half = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2; dx /= l; dz /= l;
      for (var i = 0; i < live.length; i++) {
        var u = live[i], s = (i - (live.length - 1) / 2) * 1.6, x = b.cx + dx * (half + this.APP) - dz * s, z = b.cz + dz * (half + this.APP) + dx * s;
        var gx = worldToCell(x), gz = worldToCell(z), bv = -1, at = null;
        for (var dj = -2; dj <= 2; dj++) for (var di = -2; di <= 2; di++) { var q = gx + di, r = gz + dj; if (!inGrid(q, r) || !g.pathfinder.passable(q, r)) continue; var v = g._coverAtCell(q, r) - hyp(di, dj) * 0.06; if (v > bv) { bv = v; at = [q, r]; } }
        if (at && bv > 0.15) { x = cellCenter(at[0]); z = cellCenter(at[1]); }
        if (hyp(u.pos.x - x, u.pos.z - z) > 2) u.orderMove(x, z, false, 'normal');
      }
    },
    /** A new battle: nothing of the last one's (`Game._resetBattleCounters`). */
    reset: function (g) {
      g._ord122 = 0; g._shell122 = null; g._celT122 = 0; g._cellar122 = 0; g._steps122 = 0; g._gave122 = 0; if (g._inCel122) g._inCel122.clear(); this._cels = null;
      g._late122 = null; g._drs122 = null; g._close122 = 0; g._shift122 = 0; g._legs122 = 0; g._screen122 = 0; g._rush122 = 0; g._held122 = 0; g._rushFail122 = 0; g._gaveUp122 = 0; this._fronts = null; g._kept122 = 0; g._wDownN122 = 0; g._backblast122 = 0;
      this._marks = null; g._tkWait122 = 0; g._tkOver122 = null; g._next122 = 0; g._vols122 = 0; g._late122n = 0; g._holeNades122 = 0; g._stepOut122 = 0; g._watch122 = 0;
      if (g.shell122 === true && g.structures) g.structures._hid119 = null;                 // the houses are numbered when the map is finished, not while it is being laid
    },
    /** The computer's assault onto a house: from `Game._squadRun`'s 'assault' case. False: no house, or not near it yet. */
    assaultHouse: function (g, rec, t, cmd) {
      var sq = rec.sq, d = sq._dr122, r = (t.r || 10) + 8;
      if (d && d.task === t && d.over) return false;
      var men = function () { return rec.live.filter(function (u) { return B.canSeat(u) && !u.garrison && !u._keep122 && !u._vol122 && u.ccState !== 'routed'; }); }, live = men(); if (d && d.vol && d.task === t && live.length) live = live.concat(this._vols(d, g.time));
      if (live.length < 3) return false;
      var team = live[0].team;
      if (!d || d.task !== t) {
        var nm = this._named(g, t), h = nm || this.houseFor(g, team, t.x, t.z, r);
        // THE SAME HOUSE IS THE SAME JOB. (Traced, Cologne: a section in the house at 388 s was given its own task anew, and at 398 began again from the street. A task lives 240 s.)
        if (this.BR.SAME && d && !d.over && d.phase && d.b && g.time >= d.at && g.time - d.at < this.BR.SAME && (h && h.id === d.b.id || (!nm && d.phase !== 'held' && this._rectD(d.b, t.x, t.z) < r))) {
          var was = d.task; d.task = t; if (d.fp && d.fp.posts) d.fp.posts.forEach(function (u) { if (u._post122 && u._post122.task === was) u._post122.task = t; }); g._same122 = (g._same122 || 0) + 1;
        } else {
          if (this._guard(g, rec, h)) live = men();
          d = sq._dr122 = { task: t, b: h, over: !h, n0: live.length, sq: sq };
          if (!h) return false;
        }
      }
      var inside = live.some(function (u) { return B.inHouse(g, u, d.b.id); });
      if (!inside && this._rectD(d.b, rec.cx, rec.cz) > this._farOf(g, d) * (d.phase === 'close' && this.BR.AT ? this.BR.FAR : 1)) { d.phase = null; return false; }   // the approach first
      // the next held house of the objective: not before they are closed up in this one, not with fewer than half of those who began, and a pair stays here
      if (d.phase === 'held' && g.time - d.held > this.DR.HELD_S && live.length >= Math.max(4, (d.n0 || 0) * this.DR.ON) && this._shut(g, d, live)) {
        if (this.DR.SEARCH) this._been(g, team)[d.b.id] = g.time;
        var nx = this.houseFor(g, team, t.x, t.z, r, new Set([d.b.id])); if (!nx) { nx = this._search(g, team, t, d.b, g.time); if (nx) { this._been(g, team)[nx.id] = g.time - this.DR.SEARCH + 90; g._searched122 = (g._searched122 || 0) + 1; } }      // (one section to a house: it is this one's for a minute and a half)
        if (nx) { if (this._guard(g, rec, nx)) live = men().concat(this._vols(d, g.time)); var nd = { task: t, b: nx, n0: d.n0, sq: sq, vol: d.vol }; (d.vol || []).forEach(function (u) { if (u._vol122 && u._vol122.d === d) u._vol122.d = nd; }); d = sq._dr122 = nd; g._next122 = (g._next122 || 0) + 1; }
      }
      if (!this.step(g, d, live, team, cmd, null)) return false;
      sq.task = d.phase === 'close' ? d.ap && d.ap.stay ? 'AT THE START LINE: THE TANKS FIRST' : 'CLOSING UP ON THE HOUSE' : d.phase === 'fire' ? 'FIRE ON THE WINDOWS' : d.phase === 'rush' ? 'RUSHING THE HOUSE' : d.phase === 'held' ? 'HOLDING THE HOUSE' : 'CLEARING THE HOUSE';
      return true;
    },

    // ---- HIGH EXPLOSIVE IN A HOUSE (`game.he122`) ------------------------------
    /* What the range showed of the shipped game (tools/probe_range122.js `he`, `nade`, `fall`): one 105 mm through the roof
     * put 6 of 9 men on three storeys down and four brought the whole house in, because the strike blew the floors out
     * FIRST and the burst then met men with nothing over them, and because the blast took every wall and floor within six
     * metres through the ones between. A hand grenade in a six-metre room with four men in it hit 2 to 7% of them, their
     * own walls counting as cover from a burst beside them. 81 mm bombs went through tiles and worked down floor by floor.
     * 76 mm HE never holed brick. A storey coming down hurt nobody.
     *
     * The references: FM 3-06.11 ch. 7 (US Army): indirect fire "tends to impact on roofs or upper stories rather than
     * structurally critical wall areas", 105 mm "effective against the roof and upper floors", and "even with heavy
     * artillery, large expenditures of ammunition are required to knock down buildings of any size"; five pounds of TNT
     * laid against it breaches a foot of plain concrete (a 105 mm shell holds 4.8). Aachen, 1944: the second round of an
     * M12's 155 brought down the top three floors of a six-storey block, thirty made a heap of a hotel (Warfare History
     * Network, "Bloodbath in Aachen"). So:
     *   - a room (a cell) is the unit: walls, floors and the partitions between rooms shield what is behind them, for the
     *     house and for the men, as they stood when the round burst;
     *   - in the room with the burst a man's cover is his posture, and a small charge is worse there than in a field;
     *   - a mortar bomb bursts on the roof (to CC's rule); a heavier shell goes through it and bursts in the storey under;
     *   - a tank's HE goes through a brick wall and bursts in the room; how much of the room's walls it takes is its charge. */
    HE: { SHIELD: 0.35, SLAB: 0.15, PART: 0.18, PARTK: 0.12, WIN_UP: 0.25, WIN_DN: 0.03, TIMBER: 0.35, FLOOR: 0.12, ROOF: 0.25, ROOM_K: 2.2, ROOM_KG: 0.07, FULL_KG: 1.5, ROOF_KG: 1.0, FIRE_KG: 0.30, ON: [0.25, 0.6], UNDER: [0.35, 0.7] },
    /** True bursting charge of the infantry's hollow-charge weapons, kg (the defs carry none, and the old radius proxy gave
     *  a bazooka and a Panzerfaust the same 0.4): M6A3 rocket 0.23, RPzB.Gr. 4322 0.66, Panzerfaust 60 1.6, PIAT 0.34. */
    JET_KG: { bazooka: 0.23, frbazooka: 0.23, schreck: 0.66, panzerschreck: 0.66, panzerfaust: 1.6, ukpiat: 0.34 },
    _power: function (kg, mat) {
      var P = kg * BREACH_KG;
      if (mat && mat.ruin) { var t = clamp(kg / (BREACH_MIN[mat.id] || 0.15), 0, 1); P *= t * t; }
      return P;
    },
    /** (round 122, `brickFire122`) IS THE HOUSE OF THIS COLUMN BUILT OF BRICK OR STONE: most of the walls of its ground floor. Asked once a house and map.
     *  null: no house here. */
    masonry: function (g, x, z) {
      var S = g.structures, M = window.Structures.MATS; if (!S || !S.any || !inGrid(x, z) || !S.has(x, z)) return null;
      var b = S.bid ? S.bid[z * GRID + x] : 0, id = g._houseId119(x, z) || 'b' + b + ':' + (x >> 3) + ',' + (z >> 3), C = this._ms;
      if (!C || C.def !== g.mapDef) C = this._ms = { def: g.mapDef, m: new Map() };
      var v = C.m.get(id); if (v !== undefined) return v;
      var n = 0, r = 0;
      for (var j = -8; j <= 8; j++) for (var i = -8; i <= 8; i++) {
        var a = x + i, c = z + j; if (!inGrid(a, c) || !S.has(a, c) || (S.bid && S.bid[c * GRID + a] !== b)) continue;
        for (var e = 0; e < 4; e++) { var m = S.wallMat(a, c, 0, e); if (m) { n++; if (M[m].ruin) r++; } }
      }
      v = n > 0 && r * 2 >= n; C.m.set(id, v); return v;
    },
    /** (round 122, `brickFire122`) A SHELL DOES NOT SET A BRICK HOUSE ALIGHT FROM THE STREET. The chance that high explosive starts a fire was the charge times a
     *  quarter for every house alike, and the burst did not have to be in it: a 105 mm shell on the pavement lit the floors behind an unbroken brick wall one time in two.
     *  Pavlov's House, seed 7: eight seats of fire in fifteen minutes, seven of them from off-map shells in the street, and the garrison burnt or in the open.
     *  Timber and thatch burn as they did. A house of brick or stone takes fire from the inside: a shell that bursts in a room or in the roof, `BRICK_P` a kilogram (a 75
     *  one time in forty, a 105 one in eleven, a 150 one in three). Phosphorus, flame and petrol light it as before. `p`: the old chance. */
    BRICK_P: 0.04,
    lightP: function (g, x, y, z, kg, p) {
      var S = g.structures, cx = worldToCell(x), cz = worldToCell(z), in0 = this.masonry(g, cx, cz);
      if (in0 != null) return in0 && !this._thatch(S, cx, cz) ? kg * this.BRICK_P : p;
      var r = Math.ceil(blastMasonryR(kg) / TILE) + 1, bd = 1e9, bm = null;
      for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) { var d = i * i + j * j; if (d >= bd) continue; var m = this.masonry(g, cx + i, cz + j); if (m != null) { bd = d; bm = m; } }
      return bm === true ? 0 : p;
    },
    /** A thatched roof over this column? */
    _thatch: function (S, x, z) { var M = window.Structures.MATS, n = window.Structures.LEVELS; for (var L = n - 1; L >= 0; L--) { var m = S.roofMat(x, z, L); if (m) return M[m].id === 'thatch'; } return false; },
    /** A strike on a wall, a roof or a floor: `Game.shellIntoWall` under `he122`. The round's own hole at once; the blast
     *  on the rest of the house after the men have had theirs (`late`, run at the end of `Game.explode`). */
    shellIntoWall: function (g, hit, mat, p) {
      var S = g.structures, K = window.Structures, H = this.HE;
      // a grenade that strikes a wall drops at its foot: it has not burst yet
      if (p.kind === 'grenade' && !p.impactFuse && p.fuse - p.age > 0.05) return { stop: true, x: hit.x, y: hit.y, z: hit.z };
      // a gout of flame is not a shell: it breaks on the wall
      if (p.kind === 'flame' && g.flame122 === true) return this._gout(g, hit, mat, p);
      var dir = p.e.clone().sub(p.s).setY(0); if (dir.lengthSq() > 1e-6) dir.normalize(); else dir.set(0, 0, 1);
      if (p.heat && g.jet122 === true) return this._jet(g, hit, mat, p, dir);
      var kg = fillerKg(p), FH = K.FLOOR_H; if (p.heat && mat.ruin) kg *= 0.16;
      var P = this._power(kg, mat), gone = false, through = false, light = !!p.mortar && kg < H.ROOF_KG;
      var burn = mat.fire > 0.4 && kg >= H.FIRE_KG && Math.random() < clamp(kg * (g.brickFire122 === true && mat.id !== 'thatch' && this.masonry(g, hit.gx, hit.gz) ? this.BRICK_P : HE_IGNITE_P) * 1.5, 0, 0.8);
      if (hit.kind === 'wall') {
        var n = light && mat.ruin ? 0 : wallHoleCells(P, mat);          // a mortar bomb bursts on the face of masonry
        // a gun's shell comes through a house wall by its own weight: brick from 50 mm up, stone from 75
        if (!n && !p.mortar && kg >= 0.12 && mat.ruin && (mat.id === 'brick' || (mat.id === 'stone' && kg >= 0.35))) n = 1;
        if (!mat.ruin && !n && kg >= 0.05) n = 1;
        var made = n > 0 ? S.punchHole(hit, n, hit.x, hit.y, hit.z) : 0;
        var up = function () { return !!S.wallMat(hit.gx, hit.gz, hit.L, hit.e) && S.wallKind(hit.gx, hit.gz, hit.L, hit.e) !== K.K_RUBBLE; };
        if (up()) S.damagePiece(hit, P * HOLE_WEAR, { fire: burn });
        gone = !up(); through = made > 0 || gone;
      } else {
        var hpF = hit.kind === 'roof' && S.roofHpF ? S.roofHpF(hit.gx, hit.gz) : 1;
        // a mortar bomb bursts on the tiles; it takes several on one roof to open it. A shell takes the piece it goes through
        if (light) { gone = S.damagePiece(hit, mat.hp * hpF * (mat.ruin ? 0.06 : 0.5) * Math.sqrt(kg / 0.45), { fire: false }); through = false; }
        else { if (mat.id === 'concrete') hpF *= 2; gone = P >= mat.hp * hpF; through = gone; /* a slab: 155 mm goes through it, 105 mm at the second */ S.damagePiece(hit, gone ? mat.hp * 3 * hpF : P, { fire: burn }); }
      }
      var bx = hit.x, by = hit.y, bz = hit.z, inside = through && (p.aoe || 0) > 1.2;
      if (inside && hit.kind === 'wall') { bx += dir.x * 1.6 * K_BLD; bz += dir.z * 1.6 * K_BLD; }
      else if (inside) by += (p.e.y < p.s.y || hit.kind === 'roof' ? -1 : 1) * FH * 0.5;
      else if (hit.kind === 'wall') { bx -= dir.x * 0.05; bz -= dir.z * 0.05; }
      else by += 0.05;
      if ((p.aoe || 0) > 1.2) this._late(g, { x: bx, y: by, z: bz, kg: kg, skip: hit.kind === 'wall' ? hit : null, fire: burn, open: !inside });
      var dust = mat.ruin ? 0xb9b2a6 : 0x8a6f47;
      g.effects.debris(hit.x, hit.y, hit.z, through ? 14 : 7, dust); g.effects.smoke(hit.x, hit.y + 0.4 * K_FX, hit.z, through ? 5 : 2);
      if (burn) g.effects.fire(hit.x, hit.y, hit.z, 3);
      return { stop: true, x: bx, y: by, z: bz };
    },
    /** The blast on the house, waiting for the men in it to have taken theirs through the walls and floors as they stood. */
    _late: function (g, b) { (g._late122 || (g._late122 = [])).push(b); },
    /** At the end of a burst (`Game.explode`): the walls, floors and roofs of the room, those next door behind theirs. A
     *  charge under FULL_KG cannot fill a room six metres square: its share falls off below it. */
    runLate: function (g) {
      var Q = g._late122; if (!Q || !Q.length) return;
      g._late122 = [];
      for (var i = 0; i < Q.length; i++) {
        var b = Q[i], k = Math.min(1, Math.pow(b.kg / this.HE.FULL_KG, 0.7)) * (b.open ? 0.4 : 1);
        g.structures.damageArea(b.x, b.y, b.z, blastMasonryR(b.kg), b.kg * BREACH_KG * 0.55 * k, { fire: b.fire, skip: b.skip, rooms122: this.HE.SHIELD, slab122: this.HE.SLAB });
      }
    },
    /** What is between a burst and a man of what it throws: floors (`_slabs`), walls (`_fragWall`), and the light
     *  partitions between the rooms of a floor that the generator does not build (open PART of the time, else PARTK). In the room with it, no
     *  wall of his is cover (`in`: `Game.explode` then counts his posture alone), and a small charge is closer to him than
     *  in a field: up to 1 + ROOM_K times the dose. */
    blast: function (g, u, wx, wy, wz, kg) {
      var S = g.structures, bx = worldToCell(wx), bz = worldToCell(wz), ux = worldToCell(u.pos.x), uz = worldToCell(u.pos.z), L = u.lvl | 0;
      var r = { k: 1, in: false };
      if (!S || !S.any || !inGrid(bx, bz)) return r;
      var hb = this._hid(g, bx, bz), hu = this._hid(g, ux, uz);
      if (u._celIn122) { r.k = kg >= this.CEL.BIG && hb && hb === hu && S.levelOf(bx, bz, wy) === 0 ? this.CEL.BIGCUT : this.CEL.CUT; r.in = true; return r; }      // in the cellar
      if (!hb && !hu) return null;                                                        // neither in a house: the old rule
      var open = g.shell122 === true && hb && !S.overhead122(bx, bz, 0);                    // a burnt-out shell: nothing over it to burst on
      var Lb = S.levelOf(bx, bz, wy), top = hb ? (open ? Infinity : this._eaves(S, bx, bz)) : 0, over = 0;
      if (hb && wy > top) { over = hb; hb = 0; }                                                               // over the roof is not in the house
      r.k = this._slabs(g, ux, uz, u.pos.y + 0.25, wy);
      // A BURST OUTSIDE HIS HOUSE: three quarters of him are behind the wall and a quarter is in the window, if it is open
      // to the burst — a chance of being hit as if in the open, not a quarter of the dose: a quarter of a 105's at ten
      // metres killed every man it was given to. And nobody stands in a window under shell fire: the first burst near
      // puts his head down (`window122`).
      if (hu && hb !== hu && !over) {
        var lo = g._fragLine(wx, wy, wz, u, 0.6), dn = g.window122 === true && this.isDown(u);
        if (lo < 1 && !(g._fragLine(wx, wy, wz, u, 1.45) >= 1 && Math.random() < (dn ? this.HE.WIN_DN : this.HE.WIN_UP))) r.k *= lo > 0.2 ? this.HE.TIMBER : lo;
        if (g.window122 === true && kg >= 0.1) this.addHeat(u, 1.4 * Math.exp(-hyp(wx - u.pos.x, wz - u.pos.z) / (4 * Math.cbrt(kg))));
      } else r.k *= g._fragWall(wx, wy, wz, u);
      var n = Math.max(Math.abs(bx - ux), Math.abs(bz - uz));
      if (n && hu && (over === hu || hb === hu) && !(open && !S.overhead122(ux, uz, L)) && Math.random() > Math.pow(this.HE.PART, n)) r.k *= Math.pow(this.HE.PARTK, n);      // the next room, or on its roof: through the door, or what the partition lets by
      if (hb && hb === hu) {
        if (Lb === L) { r.in = true; if (!n) r.k *= 1 + this.HE.ROOM_K * Math.exp(-(kg || 0) / this.HE.ROOM_KG); }
      }
      return r;
    },
    /** The height of the eaves over a column: the top of the storey its roof stands on. */
    _eaves: function (S, x, z) {
      var n = window.Structures.LEVELS, t = S.topLevel(x, z);
      for (var R = n - 1; R > t; R--) if (S.roofMat(x, z, R)) { t = R; break; }
      return S.floorY(x, z, t) + window.Structures.FLOOR_H;
    },
    /** The floors, and the roof, of column (x, z) between two heights: FLOOR a floor, ROOF the roof. (`_slabsBetween` measures from
     *  a man's feet, so the floor he stands on was never between him and a burst in the room below.) */
    _slabs: function (g, x, z, y, wy) {
      var S = g.structures, lo = Math.min(y, wy), hi = Math.max(y, wy), k = 1, n = window.Structures.LEVELS, roof = -1;
      if (!S.has(x, z)) return 1;
      for (var L = 1; L < n; L++) { var fy = S.floorY(x, z, L); if (S.floorMat(x, z, L) && fy > lo && fy < hi) k *= this.HE.FLOOR; }
      for (var R = 0; R < n; R++) if (S.roofMat(x, z, R)) { roof = R; break; }
      if (roof >= 0) { var ry = S.floorY(x, z, roof) + window.Structures.FLOOR_H; if (ry > lo && ry < hi + 0.02) k *= this.HE.ROOF; }
      return k;
    },
    /** A floor has gone: the men who were on it have fallen a storey with it, and the men in the room under it had it come
     *  down on them. The old rule asked for a fall of 0.8 u, more than a storey is at true scale, so it hurt nobody. The
     *  shares are a judgement, not a count: ON and UNDER = [casualty, hurt or worse]. */
    fell: function (g, u, drop, under, mat) {
      if (!u.alive || drop < 0.3 || (u._celIn122 && Math.random() > this.CEL.TRAP)) return;
      var T = under ? this.HE.UNDER : this.HE.ON, k = under && mat && mat.ruin ? 1.6 : 1, r = Math.random(), from = new THREE.Vector3(u.pos.x, u.pos.y + 1, u.pos.z);
      u.applySuppression(0.7);
      if (r < T[0] * k) u.takeDamage(u.maxHp * 4, null, { silent: false, fall: true, melee: true, from: from });
      else if (r < T[1] * k) { u.legWound = u.legWound || Math.random() < 0.4; u.takeDamage(u.maxHp * 0.3, null, { fall: true, melee: true, from: from }); }
    },
    /** A fire a man in a house gets out of it for: within two rooms on his own storey, a room of him on the one below, or
     *  over his head. (Any fire within two cells on any storey sent every man of a three-storey brick house into the
     *  street, under the shells that had lit its attic: 780 times in ten bombardments of the range.) */
    fireNear: function (g, u, gx, gz) {
      var F = g.structures.fires, L = u.lvl | 0;
      for (var i = 0; i < F.length; i++) {
        var f = F[i], dl = (f.L | 0) - L; if (dl > 1 || dl < -1) continue;
        var d = Math.max(Math.abs(f.gx - gx), Math.abs(f.gz - gz));
        if (f.kind === 'wall') d = Math.min(d, Math.max(Math.abs(f.gx + EDGE_D[f.e][0] - gx), Math.abs(f.gz + EDGE_D[f.e][1] - gz)));
        if (d <= (dl === 0 ? 2 : dl < 0 ? 1 : 0)) return true;
      }
      return false;
    },
    /** Who is in the room under this one, on its floor. */
    underFloor: function (g, gx, gz, L, mat) {
      for (var i = 0; i < g.units.length; i++) {
        var u = g.units[i];
        if (!u.alive || u.def.vehicle || u.embarkedIn || (u.lvl | 0) !== L - 1 || u._fellT122 === g.time || worldToCell(u.pos.x) !== gx || worldToCell(u.pos.z) !== gz) continue;
        u._fellT122 = g.time; this.fell(g, u, window.Structures.FLOOR_H, true, mat);
      }
    },

    // ---- CELLARS (`game.cellar122`, with `he122`) ------------------------------
    /* UNDER SHELL FIRE THE GARRISON GOES DOWN. Every masonry house of CELLS rooms or more has a cellar the size of the
     * house. When N shells of KG or more have burst within R of a man in it in WIN s (one of less than SMALL, a tank's five
     * centimetres, only within CLOSE: in his house or before it), and no enemy on foot is known within FOE, he goes to the
     * ground floor by the stairs and down; on each floor one man stays at his window to watch. In the cellar he sees
     * and shoots nobody and nobody sees him, a burst reaches him CUT of what it would (BIGCUT from BIG kg on the ground
     * floor over him), and he comes up UP s after the last shell is QUIET s old, when the watch sees somebody within FOE,
     * when the enemy is in the house, or when it burns — and goes back to the window he left. That is the race every
     * attack behind a barrage runs: to be at the wall before they are up.
     *
     * No fifth level: `Structures` has four storeys and no floor under them, and nothing here needs one. He is on the
     * ground floor of his column, sunk DEPTH under it (`sink`), with a flag the sightlines and the bursts read
     * (`_celIn122`); his place at the window is remembered and his claim is on the room over him meanwhile.
     *
     * CAUGHT BELOW (`_steps`). When the enemy is in the house half the men come up at once and fight on the ground floor; the
     * others stay where they are, and that is a bad place: FIND s after he is in, the attackers have the steps, and down them
     * goes what they have, one thing every GAP s: an engineer's charge or a flamethrower first (`ANS`: the share of the men
     * below each puts down), else a grenade a man of theirs on the ground floor still has. Who is on his feet after it gives
     * himself up as often as not. With nothing to throw they wait at the head of the steps, and the men come up to them. */
    CEL: { KG: 0.1, SMALL: 0.3, CLOSE: 4, R: 10, N: 2, WIN: 20, NEW: 1.5, QUIET: 6, DOWN: 1.8, UP: 1.4, DEPTH: 0.62, FOE: 25, CELLS: 4, CUT: 0.03, BIG: 4, BIGCUT: 0.12, TRAP: 0.12, FIGHT: 0.5, FIND: 4, GAP: 4, GIVE: 0.5, STAY: 25, ANS: { charge: 0.9, flame: 0.95, nade: 0.55 } },
    /** `Game.explode`: a shell has burst here. */
    burst: function (g, x, z, kg) { var Q = g._shell122 || (g._shell122 = []); if (Q.length > 40) Q.shift(); Q.push({ x: x, z: z, t: g.time, r: kg < this.CEL.SMALL ? this.CEL.CLOSE : this.CEL.R }); },
    /** Is an enemy ON FOOT known within `r` of him these last `age` s? (`_knownFoeAt` counts the tank that is shelling the house, and that is no reason to come up; its index keeps places, not men: so the men are asked.) */
    _footNear: function (g, u, r, age) {
      for (var i = 0; i < g.units.length; i++) {
        var e = g.units[i]; if (!e.alive || e.downed || e.def.vehicle || !e._contactT || !areHostile(u.team, e.team)) continue;
        var t = e._contactT[u.team]; if (t == null || g.time - t > age) continue;
        var at = (e._contactAt && e._contactAt[u.team]) || e.pos; if (hyp(at.x - u.pos.x, at.z - u.pos.z) <= r) return true;
      }
      return false;
    },
    /** The house at a cell, if it has a cellar (looked at again after a minute: it may have come down). */
    _cellarOf: function (g, id, x, z) {
      var C = this._cels; if (!C || C.S !== g.structures || C.map !== g.mapDef) C = this._cels = { S: g.structures, map: g.mapDef, m: new Map() };
      var r = C.m.get(id);
      if (!r || g.time - r.t > 60 || g.time < r.t) { var b = this._house(g, x, z); r = { t: g.time, b: b, ok: (b.mat === 'brick' || b.mat === 'stone' || b.mat === 'concrete') && b.cells.length >= this.CEL.CELLS }; C.m.set(id, r); }
      return r.ok ? r.b : null;
    },
    cellarTick: function (g) {
      var now = g.time, C = this.CEL, me = this; if (now < (g._celT122 || 0) && now > (g._celT122 || 0) - 5) return; g._celT122 = now + 0.5;
      var Q = g._shell122, IN = g._inCel122 || (g._inCel122 = new Set()), i, up = new Map();
      while (Q && Q.length && (now - Q[0].t > C.WIN || now < Q[0].t)) Q.shift();
      var near = function (u, s) { var n = 0; if (Q) for (var j = 0; j < Q.length; j++) if (now - Q[j].t <= s && hyp(Q[j].x - u.pos.x, Q[j].z - u.pos.z) < (Q[j].r || C.R)) n++; return n; };
      if (Q && Q.length) for (i = 0; i < g.units.length; i++) {
        var u = g.units[i];
        if (!u.alive || u.downed || u.def.vehicle || u.def.towed || u.embarkedIn || u.garrison || u.surrendered || u._cel122 || u._stack || u._assault || KIND_EMPLACED.has(u.def.kind) || !u._inRoom()) continue;
        // a man whose nerve has gone under it runs for the cellar, not for the street
        var bad = u._cc().rank >= 3;
        if ((u.path.length && !bad && !g._atStrSpot(u)) || (g.fpv && g.fpv.unit === u) || near(u, C.WIN) < (bad ? 1 : C.N) || !near(u, bad ? C.QUIET : C.NEW)) continue;      // (and the last of them NEW s ago at most: who came up after the quiet is not sent down again by shells long over)
        if (u.team === g.playerTeam && u._lastOrderT != null && now - u._lastOrderT < 4) continue;
        if (this.assaulting(u) || this._footNear(g, u, C.FOE, 10)) continue;
        var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z), id = this._hid(g, x, z), b = id ? this._cellarOf(g, id, x, z) : null; if (!b) continue;
        // the watch: on each floor one man of a side stays up, one who is at his window if there is one (a single man in a house watches nobody's sleep)
        var k = (id * 8 + u.team) * 4 + (u.lvl | 0), w = up.get(k);
        if (!w) { w = { all: 0, one: null, at: false }; for (var q = 0; q < g.units.length; q++) { var o = g.units[q]; if (o.alive && !o.downed && o.team === u.team && this.inHouse(g, o, id)) { w.all++; if (!o._cel122 && (o.lvl | 0) === (u.lvl | 0)) { var at = g._atStrSpot(o) && o._cc().rank < 3; if (!w.one || (at && !w.at)) { w.one = o; w.at = at; } } } } up.set(k, w); }
        if (w.all >= 2 && w.one === u && !bad) continue;
        if (bad) { u.path = []; u.state = 'idle'; u._releaseMove(); }
        this._toCellar(g, u, b, x, z);
      }
      IN.forEach(function (u) {
        var c = u._cel122; if (!c || !u.alive || u.downed) { u._cel122 = null; u._celIn122 = false; IN.delete(u); return; }
        var L = u.lvl | 0;
        if (c.st === 0) {                                              // on his way down
          if (L === 0 && u.path.length && me.inHouse(g, u, c.id) && !g.structures.featAt(worldToCell(u.pos.x), worldToCell(u.pos.z), 0)) { u.path = []; u.pathIdx = 0; u.state = 'idle'; u._strSpot = worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x); }   // (off the stairs is far enough: the cellar runs under the whole house)
          if (u.path.length) { if (now - c.t > 25) me._outOfCellar(g, u, IN); return; }
          if (L !== 0) { if (++c.n > 4 || !me._downTo(g, u, c)) me._outOfCellar(g, u, IN); return; }      // (his walk was emptied: again)
          if (c.at == null) { c.at = now + C.DOWN; u.hold = true; } else if (now >= c.at) { c.st = 1; u._celIn122 = true; u.target = null; u.groundAtk = null; g._cellar122 = (g._cellar122 || 0) + 1; }
          return;
        }
        if (c.st === 1) {
          var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z), F = g.structures.fires, burn = false;
          for (var j = 0; j < F.length && !burn; j++) burn = (F[j].L | 0) === 0 && Math.abs(F[j].gx - x) <= 1 && Math.abs(F[j].gz - z) <= 1;      // (the ground floor over him, not the attic)
          var foeIn = me._enemyIn(g, u, c.id);
          if (foeIn && c.trap == null) c.trap = Math.random() < C.FIGHT ? 0 : now;      // up and at them, or caught below
          if (!foeIn) c.trap = null;
          if (u.path.length || burn || (foeIn ? c.trap === 0 || now - c.trap > C.STAY : !near(u, C.QUIET) || me._footNear(g, u, C.FOE, 5))) { c.st = 2; c.at = now + C.UP; u._celIn122 = false; }
          return;
        }
        if (now >= c.at) me._outOfCellar(g, u, IN);
      });
      if (IN.size) this._steps(g, IN, now);
    },
    /** What goes down the cellar steps of every house the enemy is in with men still below. */
    _steps: function (g, IN, now) {
      var H = new Map(), C = this.CEL, me = this; IN.forEach(function (u) { var c = u._cel122; if (c && c.st === 1 && c.trap) { var h = H.get(c.id); if (!h) H.set(c.id, h = { men: [], T: u.team }); h.men.push(u); } });
      H.forEach(function (h, id) {
        var since = Infinity, i, last = -99, who = null, how = null; for (i = 0; i < h.men.length; i++) { since = Math.min(since, h.men[i]._cel122.trap); last = Math.max(last, h.men[i]._cel122.hitT || -99); }
        if (now - since < C.FIND || now - last < C.GAP) return;
        for (i = 0; i < g.units.length; i++) {
          var o = g.units[i]; if (!o.alive || o.downed || o.def.vehicle || o.surrendered || !areHostile(h.T, o.team) || (o.lvl | 0) !== 0 || o._celIn122 || o.suppState === 'Pinned' || o._cc().rank >= 3 || !me.inHouse(g, o, id)) continue;
          var k = o.engSatchel > 0 ? 'charge' : o.def.kind === 'flame' && !(o.ammo <= 0) ? 'flame' : o.nades > 0 && o.def.grenade && !(o.grenadeCd > 0) ? 'nade' : null; if (!k) continue;
          if (!how || k === 'charge' || (k === 'flame' && how === 'nade')) { who = o; how = k; if (k === 'charge') break; }
        }
        if (!who) return;
        if (how === 'charge') who.engSatchel--; else if (how === 'nade') { if (who.nades !== Infinity) who.nades--; who.grenadeCd = (who.def.grenade.cd || 6); who._throwT = 0.55; who.attackPlayT = 0.35; }
        var x = who.pos.x, z = who.pos.z, y = who.pos.y; if (g.sfx && g.sfx.boom) g.sfx.boom({ x: x, y: y, z: z }, how === 'charge' ? 1.2 : 0.5); if (g.effects) { if (g.effects.smoke) g.effects.smoke(x, y + 0.1, z, 5); if (how === 'flame' && g.effects.fire) g.effects.fire(x, y + 0.1, z, 6); }
        g._steps122 = (g._steps122 || 0) + 1;
        for (i = 0; i < h.men.length; i++) {
          var u = h.men[i], c = u._cel122; c.hitT = now;
          if (Math.random() < C.ANS[how]) u.takeDamage(u.maxHp * ((how === 'nade' ? 0.55 : 1) + Math.random() * 0.9), who, how === 'flame' ? { flame: true } : { explosion: true, grenade: how === 'nade', from: new THREE.Vector3(x, y, z) });
          if (u.alive && !u.downed && Math.random() < C.GIVE) { u.surrendered = true; u._handsUpT = 2.2; u._celIn122 = false; u._cel122 = null; IN.delete(u); g._gave122 = (g._gave122 || 0) + 1; }
        }
      });
    },
    /** Is an enemy in this house (its men hear him)? */
    _enemyIn: function (g, u, id) { for (var i = 0; i < g.units.length; i++) { var o = g.units[i]; if (o.alive && !o.downed && !o.def.vehicle && areHostile(u.team, o.team) && Math.abs(o.pos.x - u.pos.x) < 30 && Math.abs(o.pos.z - u.pos.z) < 30 && this.inHouse(g, o, id)) return true; } return false; },
    _toCellar: function (g, u, b, x, z) {
      var c = { id: b.id, back: u._strSpot, t: g.time, at: null, st: 0, y: 0, n: 0, to: null };
      if ((u.lvl | 0) !== 0 && !this._downTo(g, u, c)) { u._strSpot = c.back; return false; }
      u._cel122 = c; (g._inCel122 || (g._inCel122 = new Set())).add(u);
      return true;
    },
    _downTo: function (g, u, c) {
      if (!c.to) {
        var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z), b = this._cellarOf(g, c.id, x, z), bd = Infinity;
        for (var i = 0; b && i < b.cells.length; i++) { var q = b.cells[i], d = Math.abs(q.x - x) + Math.abs(q.z - z); if (d < bd && this._stands(g, q.x, q.z, 0)) { bd = d; c.to = q; } }
        if (!c.to) return false;
      }
      var was = g._aiOrders, ex = u.explicit; g._aiOrders = true;
      try { u.orderMove(cellCenter(c.to.x), cellCenter(c.to.z), false, 'fast', 0); } finally { g._aiOrders = was; }
      u.explicit = ex;
      if (u._pathPartial || !u.path.length) { u.path = []; u.state = 'idle'; return false; }
      u._strSpot = c.to.z * GRID + c.to.x;
      return true;
    },
    /** Up, and back to the window he left if it is still there and nobody has it. */
    _outOfCellar: function (g, u, IN) {
      var c = u._cel122, k = c.back; u._cel122 = null; u._celIn122 = false; IN.delete(u); u.hold = false;
      if (u.path.length || k == null || k === u._strSpot || !g._strSpotSound(k)) return;
      for (var i = 0; i < g.units.length; i++) { var o = g.units[i]; if (o !== u && o.alive && o._strSpot === k) return; }
      var N2 = GRID * GRID, L = Math.floor(k / N2), z = Math.floor((k - L * N2) / GRID), x = k - L * N2 - z * GRID, was = g._aiOrders, ex = u.explicit;
      g._aiOrders = true; try { u.orderMove(cellCenter(x), cellCenter(z), false, 'fast', L); } finally { g._aiOrders = was; }
      u.explicit = ex; if (u._pathPartial) return;
      u._strSpot = k; u._pendingCover = true;
    },
    /** `Unit.update`, after his height is set: into the ground or out of it, 0.6 u a second. */
    sink: function (u, dt) { var c = u._cel122, t = c.st === 1 ? this.CEL.DEPTH : 0; c.y += clamp(t - c.y, -dt * 0.6, dt * 0.6); u.pos.y -= c.y; if (u._celIn122) { u.target = null; u.groundAtk = null; } },

    // ---- HOLLOW CHARGE AGAINST A HOUSE, AND BEHIND THE TUBE (`game.jet122`) -----
    /* HEAT did nothing through masonry and the rockets threw nothing back. FM 3-06.11: the hole is "often too small to use
     * as a loophole"; a shaped charge does "not neutralize enemy soldiers behind walls unless they are located directly in
     * line with the point of impact", but the overpressure "can temporarily incapacitate" those near it; brick takes three
     * to five rounds of 84 mm to go through, heavy stone is only cratered; a wooden wall is breached. A Panzerfaust has
     * several times the charge of a bazooka rocket (`JET_KG`): here it opens a brick wall and the others wear it. */
    JET: { LINE: 0.3, REACH: 1.6, HIT: { bazooka: 0.5, schreck: 0.6, panzerfaust: 0.75, ukpiat: 0.55 }, STUN: 0.8, BACK: { bazooka: [1.1, 0.35], frbazooka: [1.1, 0.35], schreck: [1.3, 0.4], panzerschreck: [1.3, 0.4], panzerfaust: [0.9, 0.35] } },
    _jet: function (g, hit, mat, p, dir) {
      var S = g.structures, ty = p.shooter ? p.shooter.type : '', kg = this.JET_KG[ty] || Math.min(1, fillerKg(p)), K = window.Structures;
      var goes = mat.id === 'concrete' ? (p.pen || 0) >= 180 : mat.id === 'stone' ? (p.pen || 0) >= 150 || Math.random() < 0.4 : true;
      if (hit.kind === 'wall') {
        if (!mat.ruin) S.punchHole(hit, 1, hit.x, hit.y, hit.z);
        else if (mat.id === 'brick') {
          // a Panzerfaust's charge opens it; the others wear it: about four on one panel
          if (kg >= 1) S.punchHole(hit, 1, hit.x, hit.y, hit.z);
          else { S.damagePiece(hit, mat.hp * 0.2 * (kg / 0.34), {}); if (S.wallMat(hit.gx, hit.gz, hit.L, hit.e) && S.wallKind(hit.gx, hit.gz, hit.L, hit.e) !== K.K_RUBBLE && S.wallH[S.li(hit.gx, hit.gz, hit.L) * 4 + hit.e] < 80) S.punchHole(hit, 1, hit.x, hit.y, hit.z); }
        } else S.damagePiece(hit, mat.hp * 0.05, {});
      } else S.damagePiece(hit, mat.hp * (mat.ruin ? 0.1 : 1.2), {});
      if (goes) this._spall(g, hit, dir, p, ty, kg);
      g.effects.debris(hit.x, hit.y, hit.z, 8, mat.ruin ? 0xb9b2a6 : 0x8a6f47); g.effects.smoke(hit.x, hit.y + 0.3 * K_FX, hit.z, 3);
      return { stop: true, x: hit.x - dir.x * 0.06, y: hit.y, z: hit.z - dir.z * 0.06 };
    },
    /** The jet and the wall it takes with it, on the far side: the men on its line, and the ears of everybody in the room. */
    _spall: function (g, hit, dir, p, ty, kg) {
      var c = worldToCell(hit.x + dir.x * 0.3), d = worldToCell(hit.z + dir.z * 0.3), q = this.JET.HIT[ty] || 0.5;
      for (var i = 0; i < g.units.length; i++) {
        var u = g.units[i];
        if (!u.alive || u.downed || u.def.vehicle || u.embarkedIn || Math.abs(u.pos.y + 0.3 - hit.y) > 0.6) continue;
        var dx = u.pos.x - hit.x, dz = u.pos.z - hit.z, f = dx * dir.x + dz * dir.z, s = Math.abs(dx * dir.z - dz * dir.x);
        if (f < 0 || f > TILE * 1.3) continue;
        var room = worldToCell(u.pos.x) === c && worldToCell(u.pos.z) === d;
        if (f <= this.JET.REACH && s <= this.JET.LINE + f * 0.18 && Math.random() < q * (1 - f / (this.JET.REACH * 1.6))) u.takeDamage(u.maxHp * 4, p.shooter, { explosion: true, from: new THREE.Vector3(hit.x, hit.y, hit.z), blastR: 2, blastFrac: 1, silent: false });
        else if (room) u.applySuppression(Math.min(0.95, this.JET.STUN * (0.7 + kg * 0.4)));
      }
    },
    /** A rocket's back end (not the PIAT's: a spring and a spigot): what stands behind the tube, a cone BACK deep, burned
     *  or knocked flat; from inside a room, the whole room deafened and the firer in his own dust. */
    backblast: function (g, u, tx, tz) {
      var b = this.JET.BACK[u.type]; if (!b) return;
      var dx = u.pos.x - tx, dz = u.pos.z - tz, l = hyp(dx, dz) || 1, room = u._inRoom(), c = worldToCell(u.pos.x), d = worldToCell(u.pos.z); dx /= l; dz /= l;
      g._backblast122 = (g._backblast122 || 0) + 1;
      for (var i = 0; i < g.units.length; i++) {
        var o = g.units[i];
        if (!o.alive || o.downed || o.def.vehicle || o.embarkedIn || Math.abs(o.pos.y - u.pos.y) > 0.5) continue;
        var ex = o.pos.x - u.pos.x, ez = o.pos.z - u.pos.z, f = ex * dx + ez * dz, s = Math.abs(ex * dz - ez * dx);
        if (o !== u && f > 0.08 && f < b[0] && s < 0.12 + f * 0.4) {
          o.applySuppression(0.6);
          if (Math.random() < b[1] * 2 * (1 - f / b[0] * 0.6)) { var bad = Math.random() < 0.3; o.takeDamage(o.maxHp * (bad ? 2 : 0.35), u, { flame: true, ambient: true, backblast: true, from: u.pos.clone() }); }
        } else if (room && (o === u || (worldToCell(o.pos.x) === c && worldToCell(o.pos.z) === d))) o.applySuppression(o === u ? 0.35 : 0.5);
      }
      if (room) { g.effects.smoke(u.pos.x + dx * 0.6, u.pos.y + 0.4, u.pos.z + dz * 0.6, 4); u.cd = Math.max(u.cd, (u.def.atkTime || 4) * 1.25); }
    },

    // ---- FLAME AGAINST A HOUSE (`game.flame122`) --------------------------------
    /** A gout that strikes a wall breaks on it: timber takes light; what is within a pace of an opening goes in at it. */
    _gout: function (g, hit, mat, p) {
      var S = g.structures;
      if (hit.kind === 'wall') {
        var ap = S.aperture(hit.gx, hit.gz, hit.L, hit.e, hit.x, hit.z), d = EDGE_D[hit.e], s = Math.sign((hit.x - p.s.x) * d[0] + (hit.z - p.s.z) * d[1]) || 1;
        if (mat.fire > 0.4) S.ignitePiece(hit);
        if (ap && ap.far < 0.35 && hit.y > ap.y0 - 0.2 && hit.y < ap.y1 + 0.25) return { stop: true, x: ap.x + d[0] * s * 0.3, y: (ap.y0 + ap.y1) / 2, z: ap.z + d[1] * s * 0.3 };
      } else if (mat.fire > 0.4) S.ignitePiece(hit);
      return { stop: true, x: hit.x, y: hit.y, z: hit.z };
    },
    /** The room a point is in: its storey, or -1 outside every house (or over its eaves). */
    storeyAt: function (g, wx, wy, wz) {
      var S = g.structures, x = worldToCell(wx), z = worldToCell(wz);
      if (!S || !S.any || !inGrid(x, z) || !this._hid(g, x, z) || wy > this._eaves(S, x, z)) return -1;
      return S.levelOf(x, z, wy);
    },
    /** How much of a gout at (wx, wy, wz) reaches him: all of it in the same room or the same open ground, a third in the
     *  next room of the floor, none through a wall or a floor. */
    flameCut: function (g, u, wx, wy, wz) {
      var S = g.structures, bx = worldToCell(wx), bz = worldToCell(wz), ux = worldToCell(u.pos.x), uz = worldToCell(u.pos.z);
      if (!S || !S.any || !inGrid(bx, bz)) return 1;
      var hb = this._hid(g, bx, bz), hu = this._hid(g, ux, uz);
      if (!hb && !hu) return 1;
      if (Math.abs(u.pos.y - S.floorY(bx, bz, S.levelOf(bx, bz, wy))) > 0.4 && (hb || hu)) return 0;
      if (hb && hb === hu) { var n = Math.max(Math.abs(bx - ux), Math.abs(bz - uz)); return n ? n === 1 ? 0.3 : 0 : 1; }
      return g._fragLine(wx, wy, wz, u, 1) >= 1 ? 0.6 : 0;
    },
    /** What it sets alight: the room it is in (its floor and timber), not every storey within ten metres. */
    flameLights: function (g, wx, wy, wz) {
      var S = g.structures, gx = worldToCell(wx), gz = worldToCell(wz);
      if (inGrid(gx, gz) && S.has(gx, gz)) S.igniteCell(gx, gz, S.levelOf(gx, gz, wy));
    },

    /** Who is in it. */
    men: function (g, b, team) {
      return g.units.filter(function (u) {
        if (!u.alive || u.downed || (team && u.team !== team)) return false;
        return b.prop ? u.garrison === b.prop : !u.embarkedIn && B.inHouse(g, u, b.id);
      });
    },
  };
})();
