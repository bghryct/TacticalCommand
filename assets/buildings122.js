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
     *  { front, flank, rear } the house has, men: { front, flank, rear }, facing: false when it has no opening that way }. */
    lastSeat: null,
    ASKED: { front: 40, flank: 20, rear: 0 },
    seat: function (g, sq, x, z, o) {
      o = o || {};
      var b = this.buildingAt(x, z, o.tol == null ? 1 : o.tol);
      this.lastSeat = null;
      if (!b || !sq) return 0;
      var me = this, men = (sq.members || sq).filter(function (u) { return me.canSeat(u); });
      if (!men.length) return 0;
      if (b.prop) return this._seatProp(g, men, b, o);
      var face = typeof o.face === 'number' ? o.face : this._faceFoe(g, b, men[0].team), fx = Math.sin(face), fz = Math.cos(face);
      var lvl = o.lvl == null ? -1 : o.lvl | 0, P = this._spots(g, b), used = {}, perCell = {}, mine = new Set(men);
      // the openings and rooms others already hold
      for (var i = 0; i < g.units.length; i++) {
        var q = g.units[i]; if (!q.alive || q._strSpot == null || mine.has(q)) continue;
        perCell[q._strSpot] = (perCell[q._strSpot] || 0) + 1;
        for (var j = 0; j < P.length; j++) if (P[j].key === q._strSpot && hyp(P[j].px - q.pos.x, P[j].pz - q.pos.z) < 0.35) used[j] = true;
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
        var R = roles[r].r, pref = this.PREF[R] || this.PREF.rifle, best = -1, bs = -Infinity;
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
        if (best < 0) continue;
        used[best] = true; perCell[P[best].key] = (perCell[P[best].key] || 0) + 1; have[P[best].side]++; taken.push(P[best]);
        this._put(g, roles[r].u, P[best], o); n++;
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
      if (g.drill122 === true) this._onFront(g, p, pos, e);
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
      var d = EDGE_D[e], x = worldToCell(pos.x - d[0] * 0.3), z = worldToCell(pos.z - d[1] * 0.3), id = inGrid(x, z) ? this._hid(g, x, z) : 0; if (!id) return;
      var M = this._fronts; if (!M || M.S !== g.structures || M.map !== g.mapDef) M = this._fronts = { S: g.structures, map: g.mapDef, m: new Map() };
      var k = (id * 4 + e) * 8 + (p.shooter.team & 7), r = M.m.get(k), c = this.cls(p); if (!r || g.time < r.t) M.m.set(k, r = { h: 0, t: g.time });
      r.h = r.h * Math.exp((r.t - g.time) / this.WF.TAU) + this.WF.K[c] * this.WIDE[c]; r.t = g.time;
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
    DR: { NEAR: 24, FIRE_MIN: 7, FIRE_MAX: 25, QUIET: 5, BEATEN: 0.3, WARY: 5, GIVE_UP: 45, RUSH_MAX: 45, JOIN: 4, HOLD_S: 5, SWEEP_MAX: 25, TRIES: 3, KNOW_S: 40 },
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
    _split: function (g, live) {
      if (live.length < 3) return { cover: new Set(), go: new Set(live) };
      var gun = live.filter(function (u) { return KIND_EMPLACED.has(u.def.kind) || u.def.heavyMg || u.def.autoRifle || u.def.kind === 'sniper' || u.def.kind === 'rocket'; });
      var rest = live.filter(function (u) { return gun.indexOf(u) < 0; });
      // a sub-machine gun and a man with grenades are for the room, a rifle for the window
      rest.sort(function (a, b) { return (B._role(g, a) === 'close' ? 0 : 1) - (B._role(g, b) === 'close' ? 0 : 1) || (b.nades || 0) - (a.nades || 0) || a.id - b.id; });
      var want = Math.min(Math.max(1, Math.floor(live.length / 2)), Math.max(0, live.length - 2)), cover = gun.slice(0, Math.max(want, gun.length));
      while (cover.length < want && rest.length > 2) cover.push(rest.pop());
      if (rest.length < 2) while (rest.length < 2 && cover.length > 1 && !KIND_EMPLACED.has(cover[cover.length - 1].def.kind)) rest.push(cover.pop());
      return { cover: new Set(cover), go: new Set(rest) };
    },
    /** Up and across: these men, now, each to a room of the house by the door his route meets. */
    _go: function (g, men, b, now) {
      var n = 0;
      for (var i = 0; i < men.length; i++) {
        var u = men[i];
        if (!u.alive || u.downed || u.ccState === 'routed' || u.ccState === 'broken' || u._stack || this.inHouse(g, u, b.id)) continue;
        u._assault = null; u.groundAtk = null; u.target = null; u.hold = false; u._gunSpot = null;
        if (u.posture !== 'normal') u.posture = 'normal';
        u._proneReflex = false; u._downNoCover = false;
        if (g._clearRoom119(u, b.cx, b.cz, 18)) { if (u.moveMode !== 'fast') u.moveMode = 'fast'; u._rush122 = now; n++; }
      }
      return n;
    },
    /** One look at the drill `d` = { b, phase, ... } by its men. True while it has the section. */
    step: function (g, d, live, team, cmd, say) {
      var now = g.time, me = this, D = this.DR, b = d.b, inH = live.filter(function (u) { return me.inHouse(g, u, b.id); });
      var out = live.filter(function (u) { return inH.indexOf(u) < 0; }), foes = this._foesIn(g, team, b);
      if (!d.phase) { d.phase = 'fire'; d.t = now; d.tries = 0; if (say) say('fire', live.length); }
      if (d.phase === 'fire') {
        if (inH.length >= 2) { d.phase = 'in'; d.t = now; }
        else {
          var el = now - d.t, quiet = now - this._lastShot(g, team, b) >= D.QUIET;
          if (foes.length) g._squadFire(out, b.cx, b.cz, false, true);
          if (cmd && foes.length && el >= 2 && now - (d.smokeT || -99) > 30) { d.smokeT = now; g._aiAssaultSmoke(cmd, live, b.cx, b.cz); }
          var won;
          if (!foes.length) won = el >= (g._knownFoeAt(team, b.cx, b.cz, 30, 60) ? D.WARY : 1);
          else if (g.window122 !== true) won = (el >= D.FIRE_MIN && quiet) || (el >= D.FIRE_MAX && (say || this._firing(g, foes, 6) <= 1));      // (nothing measures a window without it)
          else {
            var mx = 0, mz = 0; for (var w = 0; w < out.length; w++) { mx += out[w].pos.x / out.length; mz += out[w].pos.z / out.length; }
            won = el >= D.FIRE_MIN && (this.beaten(g, b, team, mx, mz) >= D.BEATEN || this.masked(g, b, mx, mz));
            if (!won && say && el >= D.FIRE_MAX) won = true;
            if (!won && !say && el >= D.GIVE_UP && d.task) {
              (d.gave || (d.gave = {}))[b.id] = now; var not = new Set(); for (var q in d.gave) if (now - d.gave[q] < 120) not.add(+q);
              var other = this.houseFor(g, team, d.task.x, d.task.z, (d.task.r || 10) + 8, not);
              g._gaveUp122 = (g._gaveUp122 || 0) + 1; d.t = now - D.FIRE_MIN;
              if (other) { d.b = other; d.phase = null; return true; }
            }
          }
          if (won) {
            var s = this._split(g, live); d.cover = s.cover; d.go = s.go;
            if (cmd && now - (d.smokeT || -99) > 30) { d.smokeT = now; g._aiAssaultSmoke(cmd, live, b.cx, b.cz); }
            var n = this._go(g, Array.from(d.go), b, now);
            if (!n) { d.phase = null; d.over = true; return false; }          // no way into it: the old drill's business
            d.phase = 'rush'; d.t = now; d.sent = n; g._rush122 = (g._rush122 || 0) + 1;
            if (say) say('rush', n);
          }
        }
      }
      if (d.phase === 'rush') {
        var go = Array.from(d.go).filter(function (u) { return u.alive && !u.downed && live.indexOf(u) >= 0; });
        for (var i = 0; i < go.length; i++) {
          var u = go[i];
          // nobody lies down in the street he is crossing, short of being pinned in it
          if (!me._in(g, u, b) && u.path.length && u.suppState !== 'Pinned' && !(u._stack && u._stack.at >= 0)) { if (u.posture !== 'normal') u.posture = 'normal'; u._proneReflex = false; if (u.moveMode !== 'fast' && u.moveMode !== 'sneak') u.moveMode = 'fast'; }
          // …and a man whose walk has gone is sent again, with a claim or without one: sent from inside another house he
          // counted as indoors to everybody who asks again (`_entryTick119`), and stood there with his claim for the whole rush
          else if (!me._in(g, u, b) && !u.path.length && !u._stack && now - (u._rush122 || 0) > 3 && now - (d.again || -9) >= 1 && !me._atHole(g, u)) { d.again = now; if (!me._go(g, [u], b, now)) u._rush122 = now; }
        }
        if (foes.length) g._squadFire(out.filter(function (u) { return d.cover.has(u); }), b.cx, b.cz, false, true);
        if (inH.length) { d.phase = 'in'; d.t = now; if (say) say('in', inH.length); }
        else if (go.length < 2 && live.length >= 4 || !go.length || now - d.t > D.RUSH_MAX) {
          if (++d.tries >= D.TRIES) { d.phase = null; d.over = true; g._rushFail122 = (g._rushFail122 || 0) + 1; return false; }
          this._again(g, d, live, b, now);
        }
      }
      if (d.phase === 'in') {
        if (!inH.length) { if (++d.tries >= D.TRIES) { d.phase = null; d.over = true; return false; } this._again(g, d, live, b, now); return true; }
        var m = g._roomStep119(inH.filter(function (q) { return q._strSpot != null && !q._stack; }), foes);
        if (m) g._clearRoom119(m, b.cx, b.cz, 18);
        if (!d.joined && out.length && now - d.t >= D.JOIN && (inH.length >= 2 || !foes.length)) { d.joined = now; this._go(g, out.filter(function (q) { return !KIND_EMPLACED.has(q.def.kind) && q._strSpot == null; }), b, now); }
        else if (!d.joined && foes.length) g._squadFire(out.filter(function (q) { return q._strSpot == null; }), b.cx, b.cz, false, true);
        if (foes.length) d.quiet = now; else { if (d.quiet == null) d.quiet = d.t; this._sweep(g, d, inH, now); }
        if (!foes.length && now - d.quiet >= D.HOLD_S && (!d.left || now - d.quiet > D.SWEEP_MAX)) { d.phase = 'held'; d.t = d.held = now; g._held122 = (g._held122 || 0) + 1; if (say) say('held', inH.length); }
      } else if (d.phase === 'held') {
        if (!inH.length) { d.joined = null; this._again(g, d, live, b, now); return true; }
        if (foes.length) { d.phase = 'in'; d.t = now; d.quiet = now; return true; }
        var w = g._roomStep119(inH.filter(function (q) { return q._strSpot != null && !q._stack; }), []);
        if (w) g._clearRoom119(w, b.cx, b.cz, 18);
        for (var j = 0; j < inH.length; j++) { var h = inH[j]; if (h._strSpot == null && !h.path.length && !h._stack) { g._clearRoom119(h, b.cx, b.cz, 18); break; } if (g._atStrSpot(h) && !h.hold) { h.hold = true; h.posture = 'defend'; h.anchor.copy(h.pos); h.path = []; } }
        if (now - (d.late || 0) > 4) { d.late = now; this._go(g, out.filter(function (q) { return !KIND_EMPLACED.has(q.def.kind) && !q.path.length && q._strSpot == null; }), b, now); }
      }
      return true;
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
    /** Out of the house, or never into it. With two men still within 25 m of its wall they go again now, the rest covering;
     *  else the section starts over with its fire. */
    _again: function (g, d, live, b, now) {
      var me = this, near = live.filter(function (u) { return u.suppState !== 'Pinned' && u._cc().rank < 3 && !KIND_EMPLACED.has(u.def.kind) && me._rectD(b, u.pos.x, u.pos.z) < 6; });
      d.t = now; d.quiet = null; d.joined = null;
      if (near.length >= 2 && this._go(g, near, b, now)) { d.go = new Set(near); d.cover = new Set(live.filter(function (u) { return near.indexOf(u) < 0; })); d.phase = 'rush'; }
      else d.phase = 'fire';
    },
    /** On the rush (sent in the last 30 s, a way to run or a place in a stack, not inside yet, not broken): the wall is
     *  the cover he is running for, and lying down in the street 30 m short of it is what gets him killed. */
    rushing: function (u) {
      return u.game.time - u._rush122 < 30 && (u.path.length > 0 || !!u._stack) && !u._inRoom() && u._cc().rank < 4;
    },
    /** A section on the drill keeps its grenades for the rooms: twelve were thrown at the front from thirty metres in one
     *  assault of the range, every one burst at the foot of the wall, and there was none left at the door. */
    holdNade: function (u) {
      var d = (u.squad && u.squad._dr122) || (u._clear119 && u._clear119.dr122);
      if (!(d && d.b && !d.over && d.phase && (!d.task || (u.squad && u.squad._task === d.task)))) return false;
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
    /** Is he one of a section taking a house now (rushing it, in it, or just come to hold it)? */
    assaulting: function (u) {
      var d = (u.squad && u.squad._dr122) || (u._clear119 && u._clear119.dr122); if (!d || !d.b || d.over) return false;
      if (d.task && (!u.squad || u.squad._task !== d.task)) return false;
      return d.phase === 'rush' || d.phase === 'in' || (d.phase === 'held' && u.game.time - d.held < 20);
    },
    /* A TAKEN HOUSE IS KEPT. A section sent on gave up every claim it held, walked out, and the enemy walked back in behind
     * it. Now one man of a section of five, two of eight, stay at its windows (`u._keep122`) while the enemy is known
     * within KEEP.NEAR: out of the doctrine's hands (`_aiSquadRecs`, `keepers`), with their claim, until nobody has been
     * known there for KEEP.T s; then they follow their section. */
    KEEP: { MIN: 5, NEAR: 45, T: 60, MAX: 420 },
    leave: function (g, rec, kind) {
      var d = rec.sq._dr122, me = this, live = rec.live, S = g.structures;
      if (!d || !d.b || d.over || d.phase !== 'held' || kind === 'withdraw' || live.length < this.KEEP.MIN || !g._knownFoeAt(live[0].team, d.b.cx, d.b.cz, this.KEEP.NEAR, 90)) return;
      var fv = function (u) { return S.firingValue(worldToCell(u.pos.x), worldToCell(u.pos.z), u.lvl | 0); };
      var men = live.filter(function (u) { return u._strSpot != null && u !== rec.sq.leader && !KIND_EMPLACED.has(u.def.kind) && me.inHouse(g, u, d.b.id) && g._atStrSpot(u) && fv(u) > 0; }).sort(function (p, q) { return fv(q) - fv(p) || p.id - q.id; });
      for (var i = 0; i < men.length && i < (live.length >= 8 ? 2 : 1); i++) { men[i]._keep122 = { id: d.b.id, x: d.b.cx, z: d.b.cz, t: g.time, seen: g.time }; g._kept122 = (g._kept122 || 0) + 1; }
    },
    /** Each doctrine tick: the men left in houses are nobody's to task, and those no longer needed go back to their section. */
    keepers: function (g, T, claimed) {
      for (var i = 0; i < g.units.length; i++) {
        var u = g.units[i], k = u._keep122; if (!k || u.team !== T) continue;
        if (!u.alive || u.downed || u._strSpot == null) { u._keep122 = null; continue; }
        if (g._knownFoeAt(T, k.x, k.z, this.KEEP.NEAR, 20)) k.seen = g.time;
        if (g.time - k.seen > this.KEEP.T || g.time - k.t > this.KEEP.MAX) { u._keep122 = null; u._strSpot = null; u.hold = false; continue; }
        if (!u.hold && g._atStrSpot(u)) { u.hold = true; u.posture = 'defend'; u.path = []; }
        claimed.add(u);
      }
    },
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
      rec.over122 = false;
      this.clearTick(g, rec);
      return rec.over122 ? 0 : men.length;
    },
    /** The player's clear, twice a second. An order of his to one of the men takes that man off it. True: it is over. */
    clearTick: function (g, rec) {
      var d = rec.dr122, me = this, b = d.b, was = g._aiOrders, mine = rec.team === g.playerTeam;
      var men = rec.men = rec.men.filter(function (u) { return u.alive && !u.downed && u._clear119 === rec && !(u._lastOrderT > (u._clrT122 || 0)); });
      if (!men.length) return true;
      var live = men.filter(function (u) { return me.canSeat(u) && u.ccState !== 'routed' && u.ccState !== 'broken'; }); if (!live.length) return false;
      var toast = function (t, bad) { if (mine && g.ui) g.ui.toast(t, bad); };
      var say = function (ph, n) {
        if (ph === 'fire') { if (me._foesIn(g, rec.team, b).length) toast('Fire on the windows first, then in'); }
        else if (ph === 'rush') toast((n === 1 ? 'One man going' : n + ' men going') + ' in' + (d.cover && d.cover.size ? ', ' + d.cover.size + ' covering' : ''));
        else if (ph === 'in') toast('In the house: room by room');
        else if (ph === 'held') { rec.cleared = g.time; g._housesCleared119 = (g._housesCleared119 || 0) + 1; toast('House cleared: ' + (n === 1 ? 'one man' : n + ' men') + ' holding it'); if (g.effects) g.effects.marker(rec.x, rec.z, 0x80ff80); }
      };
      g._aiOrders = true;                       // (the drill's own moves are not the player speaking: `_lastOrderT` marks his)
      try {
        var cx = 0, cz = 0; for (var i = 0; i < live.length; i++) { cx += live[i].pos.x / live.length; cz += live[i].pos.z / live.length; }
        if (!live.some(function (u) { return me.inHouse(g, u, b.id); }) && this._rectD(b, cx, cz) > this.DR.NEAR) this._approach(g, d, live, cx, cz);
        else if (!this.step(g, d, live, rec.team, null, say)) { toast(d.sent ? 'Driven back from the house' : 'No way into that house', 'bad'); for (i = 0; i < men.length; i++) men[i]._clear119 = null; rec.over122 = true; return true; }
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
      g._shell122 = null; g._celT122 = 0; g._cellar122 = 0; if (g._inCel122) g._inCel122.clear(); this._cels = null;
      g._late122 = null; g._rush122 = 0; g._held122 = 0; g._rushFail122 = 0; g._gaveUp122 = 0; this._fronts = null; g._kept122 = 0; g._wDownN122 = 0; g._backblast122 = 0;
      this._marks = null;
      if (g.shell122 === true && g.structures) g.structures._hid119 = null;                 // the houses are numbered when the map is finished, not while it is being laid
    },
    /** The computer's assault onto a house: from `Game._squadRun`'s 'assault' case. False: no house, or not near it yet. */
    assaultHouse: function (g, rec, t, cmd) {
      var sq = rec.sq, d = sq._dr122, r = (t.r || 10) + 8;
      if (d && d.task === t && d.over) return false;
      var live = rec.live.filter(function (u) { return B.canSeat(u) && !u.garrison && u.ccState !== 'routed'; });
      if (live.length < 3) return false;
      var team = live[0].team;
      if (!d || d.task !== t) {
        var h = this.houseFor(g, team, t.x, t.z, r);
        d = sq._dr122 = { task: t, b: h, over: !h };
        if (!h) return false;
      }
      var inside = live.some(function (u) { return B.inHouse(g, u, d.b.id); });
      if (!inside && this._rectD(d.b, rec.cx, rec.cz) > this.DR.NEAR) { d.phase = null; return false; }   // the approach first
      if (d.phase === 'held' && g.time - d.held > 8) {
        var nx = this.houseFor(g, team, t.x, t.z, r, new Set([d.b.id]));
        if (nx) d = sq._dr122 = { task: t, b: nx };
      }
      if (!this.step(g, d, live, team, cmd, null)) return false;
      sq.task = d.phase === 'fire' ? 'FIRE ON THE WINDOWS' : d.phase === 'rush' ? 'RUSHING THE HOUSE' : d.phase === 'held' ? 'HOLDING THE HOUSE' : 'CLEARING THE HOUSE';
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
      var burn = mat.fire > 0.4 && kg >= H.FIRE_KG && Math.random() < clamp(kg * HE_IGNITE_P * 1.5, 0, 0.8);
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
     * house. When N shells of KG or more have burst within R of a man in it in WIN s, and no enemy is known within FOE, he
     * goes to the ground floor by the stairs and down; one man of three or more stays up to watch. In the cellar he sees
     * and shoots nobody and nobody sees him, a burst reaches him CUT of what it would (BIGCUT from BIG kg on the ground
     * floor over him), and he comes up UP s after the last shell is QUIET s old, when the watch sees somebody within FOE,
     * when the enemy is in the house, or when it burns — and goes back to the window he left. That is the race every
     * attack behind a barrage runs: to be at the wall before they are up.
     *
     * No fifth level: `Structures` has four storeys and no floor under them, and nothing here needs one. He is on the
     * ground floor of his column, sunk DEPTH under it (`sink`), with a flag the sightlines and the bursts read
     * (`_celIn122`); his place at the window is remembered and his claim is on the room over him meanwhile. */
    CEL: { KG: 0.3, R: 12, N: 2, WIN: 12, QUIET: 9, DOWN: 1.8, UP: 1.4, DEPTH: 0.62, FOE: 18, CELLS: 4, CUT: 0.03, BIG: 4, BIGCUT: 0.12, TRAP: 0.12 },
    /** `Game.explode`: a shell has burst here. */
    burst: function (g, x, z) { var Q = g._shell122 || (g._shell122 = []); if (Q.length > 40) Q.shift(); Q.push({ x: x, z: z, t: g.time }); },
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
      var near = function (u, s) { var n = 0; if (Q) for (var j = 0; j < Q.length; j++) if (now - Q[j].t <= s && hyp(Q[j].x - u.pos.x, Q[j].z - u.pos.z) < C.R) n++; return n; };
      if (Q && Q.length) for (i = 0; i < g.units.length; i++) {
        var u = g.units[i];
        if (!u.alive || u.downed || u.def.vehicle || u.def.towed || u.embarkedIn || u.garrison || u.surrendered || u._cel122 || u._stack || u._assault || KIND_EMPLACED.has(u.def.kind) || !u._inRoom()) continue;
        // a man whose nerve has gone under it runs for the cellar, not for the street
        var bad = u._cc().rank >= 3;
        if ((u.path.length && !bad && !g._atStrSpot(u)) || (g.fpv && g.fpv.unit === u) || near(u, C.WIN) < (bad ? 1 : C.N)) continue;
        if (u.team === g.playerTeam && u._lastOrderT != null && now - u._lastOrderT < 4) continue;
        if (this.assaulting(u) || g._knownFoeAt(u.team, u.pos.x, u.pos.z, C.FOE, 10)) continue;
        var x = worldToCell(u.pos.x), z = worldToCell(u.pos.z), id = this._hid(g, x, z), b = id ? this._cellarOf(g, id, x, z) : null; if (!b) continue;
        // the watch: of three or more of a side in a house, one stays up
        var k = id * 8 + u.team, w = up.get(k);
        if (!w) { w = { n: 0, all: 0 }; for (var q = 0; q < g.units.length; q++) { var o = g.units[q]; if (o.alive && !o.downed && o.team === u.team && this.inHouse(g, o, id)) { w.all++; if (!o._cel122) w.n++; } } up.set(k, w); }
        if (w.all >= 3 && w.n <= 1 && !bad) continue;
        if (bad) { u.path = []; u.state = 'idle'; u._releaseMove(); }
        if (this._toCellar(g, u, b, x, z)) w.n--;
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
          if (u.path.length || burn || !near(u, C.QUIET) || g._knownFoeAt(u.team, u.pos.x, u.pos.z, C.FOE, 5) || me._enemyIn(g, u, c.id)) { c.st = 2; c.at = now + C.UP; u._celIn122 = false; }
          return;
        }
        if (now >= c.at) me._outOfCellar(g, u, IN);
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
