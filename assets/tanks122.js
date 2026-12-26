/* ============================================================================================================
 * TANKS AND ASSAULT GUNS WITH THE INFANTRY IN A TOWN — `game.cityTanks122` (round 122)
 * ============================================================================================================
 * THE FAULT. Three battles of thirty minutes on Cologne with the town plan drawn as arrows (seeds 7 and 23, and 23 at company
 * size): no American tank fired a shell. They stood on "Holding behind them", 98 % of the time with a line to nothing, while one
 * Panther and the men at the windows shot the platoon in front of them. The arrow that has them follow the infantry gives them
 * neither a place to stand nor anything to shoot at, and under a computer commander the troop is told to follow, to wait and to
 * go to a firing position within the same half minute.
 *
 * THE DRILL, by the book (FM 31-50; the Soviet storm groups; the 3rd Armored Division at Cologne): the tanks go one street
 * behind the point of the rifle platoon, fifty to a hundred and fifty metres from the house, where they have a line down the
 * street; they shell the windows of the house that is to be assaulted; they stop when the rush goes in and go on to the next;
 * one moves while the other covers; they never lead into a street nobody has cleared.
 *
 * HOW. One brain a section (`run`, called at the head of `Game._squadRun`), whoever gave the section its task: an arrow of the
 * player, a mission, the commander's doctrine. The task is read for what it wants (which infantry, whether to go forward at
 * all); the place, the drive and the target are decided here:
 *   · its infantry (`infantry`), and how far the leading riflemen have got (`front`);
 *   · what it is about (`aim`): HIS ARMOUR first, when it has a line to them or stands near them (one Panther shot twenty-three
 *     men of a platoon on Cologne in three minutes with nine tanks behind it); then the house they are about to rush, one he has
 *     been seen in within the last minute and a half, one he is said to be in that lies on their way; and with none of these the
 *     street they are going into;
 *   · a site for every vehicle (`begin`, `work`): the streets are flooded from where it stands, and of the places with its
 *     infantry, behind the leading riflemen and off the other houses he holds, it gets one from which its GUN has a clear line,
 *     and against a tank one from which its round goes through the plate he shows there: from the side, if a street allows it.
 *     A vehicle in the line of a tank it cannot hurt goes out of it (`menace`);
 *   · bounds (`step`): one drives, the others stand and cover; a vehicle in place stays there while it sees what it is about;
 *   · the shell (`shoot`, called from `Unit._tankGuns` when there is nothing in sight worth one): window by window, never
 *     within the danger radius of our own men, never through them, never once the rush is on (`Buildings122.lift`).
 * A direct order of the player's takes the vehicle out of all this until it is done (`rec.live` leaves it out, and the claim
 * that ties it to the drill, `_gunSpot.tk`, falls with `orderMove`). Nothing here reads what the side has not seen or been told,
 * and the only dice are the gun's own reload.
 * OFF: nothing in this file runs.
 * ============================================================================================================ */
(function () {
  'use strict';
  var K = {
    EVERY: 1,              // s between two looks of a section at its fight
    NEAR: 8, FAR: 37.5,    // u from the house: thirty to a hundred and fifty metres, sooner over fifty (`STANDOFF`)
    MOST: 55,              // u: …and two hundred and twenty when there is no nearer line, or further yet behind infantry that has not come up
    BACK: 2.5,             // u a site stays behind the leading riflemen, seen from the house
    WITH: 40, UP: 28,      // u from the leading riflemen: with them, not somewhere in the town; and it comes up when they are further on than that
    OFF: 12,               // u from any other house he is known to hold (a Panzerfaust carries sixty metres)
    APART: 5,              // u between two vehicles
    STEP: 8,               // u: a vehicle in place is not sent a shorter way than this, unless it sees nothing from where it stands
    STREET: 25, STAY: 60, MIND: 30,  // s in place before it is brought up behind the men; before it leaves a place that sees something of the fight for a house it does not see; a section keeps to one house
    AGAIN: 12, NOLINE: 60, // s before a vehicle for which no place was found has another look; before a house nobody could be laid on is tried again, unless our men have got on
    AGAIN_H: 25, KEPT: 90, // s before it has another look when a gun of its section has the house or is on its way to it; and so long the section stays with such a house (in six battles two tanks in three came to their place when the section had turned to another house: the first gun for which there was no place had it struck off for all)
    LED: 15, LED_R: 10,    // u a tank may stand further on than the leading third of its infantry, with riflemen so near round it and a hundred metres and more from the house (of 311 searches on Cologne half found no place; this finds one in a sixth of those)
    WAY: 0.2,              // what a unit of the way there counts against a place with a line to a house: on rubble it makes half a unit a second, and a house is fought for one or two minutes
    BLIND: 15,             // s without a line to any of the fight, and it looks for another place
    DULL: 40,              // s with nothing before it but the backs of its infantry, and it does the same; none found, and it says so
    FRESH: 20, KNOWN: 90,  // s since he was seen in that house
    ARM_S: 30, ARM_HOT: 12, // his armour, seen so lately; and so lately that it is still there to shoot at what is in its line
    ARM_R: 60, ARM_FAR: 140, // u from our leading men: always their tanks' business; and when it shoots at them or has a line to them
    ARM_LO: 25, ARM_HI: 130, // u from it a tank looks for its place (no nearer than a hundred metres, unless our men are)
    TOWN: 0.1,             // of the ground round the infantry is built on, or this is not a town
    CITY: 300, SQUARE: 0.05, // houses on the map, and it is a city; there a square or a river bank is town too, when so much is built on within two hundred and forty metres (the men who crossed the Königsplatz were in the middle of Berlin)
    LONG: 180, LONG_S: 45, // u from our leading men: over open ground a house he has been seen in so lately is shelled from seven hundred metres too (the Kroll Opera shot fifty Soviets at the Moltke Bridge, and seven tanks beside them had no order for it: it lay further than two hundred and fifty)
    SUM: 0.01, LIMB: 0.03, // the same for all our men together, a shell; and the chance from which a limb or a bush on the way counts as if it stopped every shell
    RISK: 0.02,            // the chance a shell may have to wound any one of our men (MAIN, 25 Dec), over the places where it may burst (`fly`) and by the page's own law (`chance`)
    SLACK: 0.5,            // u: …as if he stood two metres nearer to it than he does
    CLEAR: 2.5,            // u round the opening nobody of ours may stand, wall or no wall: the front of a house comes down into the street
    AUX: 120, FEW: 4,      // u a headquarters, a section of snipers, of a heavy machine gun or a mortar counts further off than one that goes into houses, and one of fewer men than that a third of it (two ISU-152 stood ten minutes behind a pair of snipers; at Arnhem both platoons of tanks went with a headquarters for twenty minutes)
    FIGHT: 120,            // u from the tanks to a house our men are about to go into
    WANT_N: 6,             // shells for a house the attack wants shelled before anybody goes in
    WANT_K: 90, WANT_S: 64, // u: a section is sent at a house he has been seen in from so far, at one he is only said to be in from so far (`Missions122.doClear`)
    PAST: 5, PAST_FAR: 12, PAST_S: 240, // u from the walls of a house he has been seen in so lately: a Panzerfaust, a PIAT or a satchel out of its windows, and no way of a tank leads there without riflemen beside it
    HOT: 60,               // s after he was seen in a house: no way of a tank within twenty metres of its walls, riflemen or not
    CIRCLE: 1, CIRCLE_S: 5,  // u to a point of its way off its side, and s of it: it is going round it in circles
    REACH: 16, ALONE: 12, ALONE_S: 8, // u from the walls of such a house a tank stands only with riflemen within so many; s alone there, and it goes back to them
    UNSEEN: 40, SIDE: 80,  // u round a house he holds or is said to hold where no tank goes before riflemen have been there; u from the tanks to the section they go with
    TIGHT: 20,             // s its guns were kept from firing at its house by our own men: the section turns to another
    FLOOD: 100, WALLS: 300, // cells it may be driven to a site; cells of detour it takes sooner than drive through a wall
    SHUTIN: 80, OUT_S: 20,  // cells: from where it stands it can be driven over no more than so many, and it is shut in; s the way out of there is kept (`outOf`)
    SPELL: 120, SPELL_N: 5, SPELL_M: 2, // s: in an attack on a last stand (`Missions122.doClear`, a list of houses) a house that is about to be stormed has so many shells in so long, any other that is shooting so many (`spare`)
    LIST: 400, DARK: 120,  // places looked at, best first; of those no open line leads to (`cast`) so many
    RAYS: 64,              // sightlines all the sections together may ask for in one step (a count, never a clock)
    KEEP: 0.25,            // of the high explosive aboard is kept for what it meets
    DONE_S: 15, DONE_N: 3, // a house is left alone when nobody has been seen in it for so long, and it has had so many shells since (25 Dec: 45 s and 6; of 30 shells at Cologne 5 found somebody in)
    SUS: 30, SUS_N: 4, RUSH_N: 10,  // a house he is only said to be in: so near our leading men, and so many shells; for one they are about to rush with nobody seen in it
    SLOW: 2.2, FAST: 1.35, // reloads between two shells at a house; at the one that is about to be rushed
    STANDOFF: 28,          // u: with a line from further off, it does not come nearer than this to a house (a Panzerfaust, again)
    SAME: 12,              // u round a burst in which nobody of ours may be in the same house
    ROUND: 15,             // u from where he was seen, and an opening of a big house is still his
    SHUT: 6, ELSE: 15,     // s it may not fire at its house (our men at the wall of it), and it takes another it sees he is in; and so long
    ARRIVE: 5,             // of sixteen shells so many have to burst within eight metres of the opening, or it is no place to fire at it from
    REFUSED: 24,           // shells it could not send off (half a second each, `block`), and it looks for another place
    HURT: 0.7,             // of its hit points: below this, shot at by what can kill it, it leaves the place
    LIFT: 30,              // s after our men have left their start line the machine guns stay on the upper windows
    LEAD: 1.2,             // s ahead a man on the move is looked for (`Unit._friendlyNearPoint`)
    PAIR: 2,               // tanks that go round for its side, and as many behind a corner of its street
    HUNT_S: 150,           // s his tank is still hunted where it was last seen (it stands behind smoke, or nobody looks into its street)
    HOLD_S: 7,             // s it keeps to a corner though its tank has moved out of sight of it: it is back as often as not (on ten benches it moved more than twelve metres every four to fifteen seconds, and never further than eighty from its place)
    HUNT_LO: 5, HUNT_HI: 90, // u from it the gun that goes round comes out: on Cologne the first such corner lay 6 to 26 u from it in nine streets of ten
    LIT: 240,              // what a cell in his tank's line costs, in tenths of a cell: rather four hundred metres round than across a street it looks down
    WAIT_S: 18,            // s the first at its corner waits for the second
    SMOKE_S: 40, SMOKES: 6, // s between two smoke shells at it, and how many
    CLOUD: 9,              // u: what a shell of white phosphorus, or a bomb of the smoke thrower on the turret, hides round it for the better part of a minute
    THROW: 34, THROW_LO: 8, // u: the two-inch smoke mortar in the roof of the Sherman's turret threw to 35, 75 and 150 yards
    TURN_S: 25,            // s at the corner for its side to come round
    CORNERS: 300,          // sightlines a search may ask for
    GAP: 5,                // s: a gap it looks through may take that long to cross
    DASH: 2.8,             // s: out round the corner, the gun already laid, one round: its gun must need longer than that
    FOG: 150,              // what it costs to go to a corner from which smoke will still hide it, in tenths of a cell
    FACING: 200,           // what it costs to go to a corner it has its front to, in tenths of a cell: half a minute's wait for it to turn
    THREAT: 6,             // s: in a town a crew turns its front to what its side has seen so lately, not to a gun behind six houses (`Unit._threatDir`)
  };
  var SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];              // N, E, S, W: which way an opening looks (`Structures`' edges)
  function hy(x, z) { return Math.sqrt(x * x + z * z); }
  function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
  function B() { return window.Buildings122; }
  function count(g, k, n) { var N = g._tkN || (g._tkN = {}); N[k] = (N[k] || 0) + (n == null ? 1 : n); }
  /** …and with whom, when somebody is looking (`game._tkTr`). */
  function note(g, u, k, x) { count(g, k); if (g._tkTr) g._tkTr.push([Math.round(g.time * 10) / 10, u.id, k, Math.round(u.pos.x * 10) / 10, Math.round(u.pos.z * 10) / 10, x == null ? '' : x]); }
  function arrowOf(g, sq) { var D = window.Deploy122; return sq._arr122 && D && D.arrow ? D.arrow(g, sq._arr122) : null; }
  /** What it is told to do: its own arrow, or the one it has taken over from the men it followed (`Deploy122`, `follow122`). */
  function taskOf(a) { return a && a._run && a._run.thru ? { kind: a._run.thru.kind || 'assault', target: a._run.thru.target, pts: a._run.thru.pts || a.pts } : a; }

  // ==========================================================================
  // WHAT THE SIDE KNOWS: the houses he has been seen in, is said to be in, or that our men are going for
  // ==========================================================================
  function ledger(g, T) {
    var A = g._tkLed, L;
    if (!A || A.sq !== g.squads || g.time < A.t) A = g._tkLed = { sq: g.squads, t: g.time };       // (another battle)
    A.t = g.time;
    L = A[T] || (A[T] = { T: T, at: -9, houses: new Map(), arm: [], rok: [], fac: new Map(), hunt: new Map(), foot: [], dead: new Map(), told: false });
    if (g.time - L.at < 1) return L;
    L.at = g.time; L.arm = []; L.rok = []; L.foot = [];
    var U = g.units, now = g.time, i, u, H;
    // the sections on foot that can be supported
    for (i = 0; i < g.squads.length; i++) {
      var sq = g.squads[i], M = sq.members || [], live = [], x = 0, z = 0, rif = 0, aux = false, off = false, bay = 0, wp = 0, jb = sq._m122 && sq._m122.job, gp = sq.group;
      for (var j = 0; j < M.length; j++) { u = M[j]; if (!u.alive || u.team !== T || u.downed || u.surrendered || u.crewBailed || u.embarkedIn || u.def.vehicle || u.def.towed) continue; live.push(u); x += u.pos.x; z += u.pos.z; if (rifle(u)) rif++; else if (u.def.kind === 'sniper' || u.def.kind === 'hmg') wp++; else if (u.def.kind === 'mortar' || u.def.kind === 'artillery') aux = true; if (u.def.kind === 'officer') off = true; else if (u.def.kind !== 'rocket' && !u.def.scout && !u.def.observer && rifle(u)) bay++; }
      if (live.length < 2 || rif < live.length * 0.5 || sq.state === 'broken') continue;
      // a headquarters goes thirty units behind the riflemen and into no house (`Missions122`, `rifleSection`), nor do teams with a weapon to carry. (The MG 42 of a German section is `hmg` like a gun on
      // its tripod: every section of the attack on Arnhem counted as such a team, but its two headquarters did not, and both platoons of tanks went with those)
      if (wp > bay || jb === 'hq' || (off && live.length <= 6) || (sq.arm122 && sq.arm122 !== 'infantry' && sq.arm122 !== 'engineers') || (typeof gp === 'string' && gp !== 'rifle' && gp !== 'assault' && gp !== 'engineer' && gp !== 'engineers')) aux = true;
      L.foot.push({ sq: sq, live: live, cx: x / live.length, cz: z / live.length, aux: aux, storm: !aux && live.length >= 5 && bay >= 4 });
    }
    // the ground our riflemen have been on, in squares of twenty-four metres and those round them; at the beginning, where the side stands
    var W4 = Math.ceil(GRID / 4), mk = function (p, r) { var a = worldToCell(p.x) >> 2, b = worldToCell(p.z) >> 2; for (var z = b - r; z <= b + r; z++) for (var x = a - r; x <= a + r; x++) if (x >= 0 && z >= 0 && x < W4 && z < W4) L.trod[z * W4 + x] = 1; };
    if (!L.trod) { L.trod = new Uint8Array(W4 * W4); U.forEach(function (u) { if (u.alive && u.team === T) mk(u.pos, 2); }); }
    L.foot.forEach(function (S) { S.live.forEach(function (u) { mk(u.pos, 1); }); });
    // whom it has seen, and where. `n` of a house = how many are in it as far as we know: he who has been seen elsewhere since, or was seen to fall, is not; one who fell out of our sight still is
    L.houses.forEach(function (h) { h.n = 0; });
    for (i = 0; i < U.length; i++) {
      u = U[i]; var c = u._contactT && u._contactT[T];
      if (c == null || now - c > (u.def.vehicle ? K.HUNT_S : K.KNOWN) || u.team <= 0 || !areHostile(T, u.team)) continue;
      var out = !u.alive || u.downed || u.surrendered;
      if (out) { if (u.def.vehicle) continue; if (!L.dead.has(u.id)) L.dead.set(u.id, now - c < 3); if (L.dead.get(u.id)) continue; } else if (L.dead.size) L.dead.delete(u.id);
      var p = (u._contactAt && u._contactAt[T]) || u.pos;
      if (u.def.vehicle) {
        if (u.crewBailed) continue;
        var hn = L.hunt.get(u.id); if (hn && hn.eye && hn.eye.t > c) { c = hn.eye.t; p = hn.eye; L.fac.set(u.id, { c: c, f: hn.eye.f }); }      // a crew that is after it has it in sight
        if (now - c > K.ARM_S) { if (!hn || now - c > K.HUNT_S || (hn.gone != null && hn.gone >= c)) continue; }      // hunted: it is still where it was last seen, until one of ours looks there and it is not
        var f = L.fac.get(u.id); if (!f || c > f.c) L.fac.set(u.id, f = { c: c, f: u.face });        // which way it stood when it was last seen
        L.arm.push({ id: u.id, u: u, x: p.x, z: p.z, t: c, f: f.f, mg: !!u.def.mgOnly }); continue;
      }
      if (u.def.kind === 'rocket' && !out) L.rok.push({ x: p.x, z: p.z, r: (u.def.rng || 15) + 2 });
      H = houseAt(g, L, p.x, p.z);
      if (H) H.n++;
      if (H && c > H.t && !out) { if (H.shT != null && c > H.shT + 1) H.shC = 0; H.t = c; H.px = p.x; H.pz = p.z; H.lvl = u.lvl | 0; }      // seen there since the last shell: it has not done its work
    }
    L.hunt.forEach(function (h, id) { var a = null; for (var i = 0; i < L.arm.length; i++) if (L.arm[i].id === id) a = L.arm[i]; if (a) h.E = a; else { h.over = true; L.hunt.delete(id); } });
    // what it was told before the battle
    if (!L.told) {
      L.told = true;
      ((g.mission122 && g.mission122.intelMarks || {})[T] || []).forEach(function (k) {
        if (k.kind === 'armour' || k.kind === 'mortar' || !B() || !B().inRect) return;
        var b = null, bd = 14; B().inRect({ x0: k.x - 20, x1: k.x + 20, z0: k.z - 20, z1: k.z + 20 }).forEach(function (h) { var d = hy(h.cx - k.x, h.cz - k.z) - Math.max(h.x1 - h.x0, h.z1 - h.z0) / 2; if (d < bd) { bd = d; b = h; } });
        if (b && (H = houseAt(g, L, cellCenter(b.cells[0].x), cellCenter(b.cells[0].z)))) H.sus = true;
      });
    }
    // what our men are going for
    L.foot.forEach(function (S) { var q = rushes(g, S); if (q && (H = houseAt(g, L, q.x, q.z, 2))) { H.rush = now; H.by = S.sq; } });
    // …and what the attack wants shelled before anybody goes in (`Missions122.doClear`, `shellFirst122`: `wantT`), until it has had its shells
    var M1 = g.mission122; if (M1 && M1.hs && M1.at === T) M1.hs.forEach(function (h) {
      if (h.wantT == null || h.by || h.st === 'taken' || !(h.foe || h.sus) || !(H = houseAt(g, L, h.x, h.z, 2)) || since(H, h.wantT) >= K.WANT_N) return;
      H.want = now; H.wantT = h.wantT;
    });
    L.houses.forEach(function (H) { order(g, L, H); });
    return L;
  }
  /** Shells at that house since then. */
  function since(H, t) { var n = 0; for (var i = H.log.length - 1; i >= 0; i--) if (t == null || H.log[i] >= t) n++; return n; }
  function rifle(u) { var k = u.def.kind; return k === 'rifle' || k === 'engineer' || k === 'officer' || k === 'flame' || k === 'rocket'; }
  /** The record of the house that stands at (x, z), or null. `tol`: cells round it. */
  function houseAt(g, L, x, z, tol) {
    var S = g.structures, gx = worldToCell(x), gz = worldToCell(z), id = 0, r = tol | 0, bd = 1e9, cx = gx, cz = gz;
    if (!S || !S.any || !B()) return null;
    for (var dz = -r; dz <= r; dz++) for (var dx = -r; dx <= r; dx++) {
      var a = gx + dx, b = gz + dz, d = dx * dx + dz * dz; if (d >= bd || !inGrid(a, b) || !S.has(a, b)) continue;
      var k = g._houseId119(a, b); if (k) { id = k; bd = d; cx = a; cz = b; }
    }
    if (!id) return null;
    var H = L.houses.get(id);
    if (!H) {
      var h = B().buildingAt(cellCenter(cx), cellCenter(cz), 0);
      if (!h || h.prop || !h.cells) return null;
      H = { id: id, x: h.cx, z: h.cz, x0: cellCenter(cx), z0: cellCenter(cz), rad: Math.max(h.x1 - h.x0, h.z1 - h.z0) / 2 || 3, a0: h.x0, a1: h.x1, b0: h.z0, b1: h.z1, t: -999, rush: -999, by: null, want: -999, wantT: 0, sus: false, n: 0, lvl: 0, px: h.cx, pz: h.cz, sh: 0, shC: 0, shT: null, log: [], hit: {}, sp: null, spT: -99, oT: -1, o: 0, o3: -999, o3L: -999, T: L.T, lift: false, liftT: -99, gone: false };
      L.houses.set(id, H);
    }
    return H;
  }
  /** Where a section is about to go in: the house of its drill, of its mission, of its assault, or the place its arrow is aimed at
   *  once it lies before it. */
  function rushes(g, S) {
    var sq = S.sq, d = sq._dr122, t = sq._task, a, r, e;
    if (d && d.b && d.phase && !d.over && (!d.task || d.task === t)) return { x: cellCenter(d.b.gx), z: cellCenter(d.b.gz) };
    if (sq._m122 && sq._m122.hs) return { x: sq._m122.hs.x, z: sq._m122.hs.z };
    if (t && t.kind === 'assault') return { x: t.x, z: t.z };
    a = arrowOf(g, sq); r = a && a._run; a = taskOf(a);
    if (!r || (a.kind !== 'assault' && a.kind !== 'flank') || (r.state !== 'fire' && r.state !== 'in')) return null;
    e = a.target != null && g.victoryPoints && g.victoryPoints[a.target] || a.pts[a.pts.length - 1];
    return { x: e.x, z: e.z };
  }
  /** Its openings, looked up again every twenty seconds: a house loses walls. */
  function openings(g, H) {
    if (H.sp && g.time - H.spT < 20) return H.sp;
    H.spT = g.time; H.sp = [];
    var b = B().buildingAt(H.x0, H.z0, 1);
    if (!b || b.prop || !b.cells) { H.gone = true; return H.sp; }
    H.sp = B()._spots(g, b).map(function (p) { var e = SIDES[p.e]; return { x: p.ox, z: p.oz, y: p.oy, nx: e[0], nz: e[1], L: p.L, e: p.e, key: p.key * 4 + p.e }; });
    if (!H.sp.length) H.gone = true;
    return H.sp;
  }
  /** A few of them for a whole house: of every storey of every side the middle one and the two at the ends (down a lane a gun sees the
   *  near corner of a house and not the middle of it), the sides that look toward (fx, fz) first; with `only`, those alone. */
  function fronts(g, H, fx, fz, only) {
    var by = {}, out = [], P = openings(g, H), to = function (p) { var dx = fx - p.x, dz = fz - p.z; return (dx * p.nx + dz * p.nz) / (hy(dx, dz) || 1); };
    P.forEach(function (p) {
      if (only && to(p) < 0.1) return;
      var k = p.e * 10 + p.L, m = p.nx ? p.z - H.z : p.x - H.x, c = by[k] || (by[k] = {});
      if (!c.a || m < c.a.m) c.a = { m: m, p: p }; if (!c.b || m > c.b.m) c.b = { m: m, p: p }; if (!c.c || Math.abs(m) < Math.abs(c.c.m)) c.c = { m: m, p: p };
    });
    for (var k in by) [by[k].c, by[k].a, by[k].b].forEach(function (q, i) { if (out.every(function (o) { return o.p !== q.p; })) out.push({ p: q.p, i: i }); });
    out.forEach(function (o) { o.t = to(o.p) < -0.1 ? 1 : 0; });
    out = out.sort(function (a, b) { return a.t - b.t || a.p.L - b.p.L || a.i - b.i || a.p.key - b.p.key; }).slice(0, only ? 12 : 24).map(function (o) { return o.p; });
    if (!only || H.t < 0 || P.length < 24) return out;
    // of a big house (the Kroll Opera has more than a hundred openings) the six nearest to where he was seen come first: the middle and the ends say nothing of the window he shoots from
    var Q = P.filter(function (p) { return to(p) >= 0.2 && out.indexOf(p) < 0; }).sort(function (a, b) { return score(H, a) - score(H, b) || a.key - b.key; }).slice(0, 6);
    return Q.concat(out);
  }
  /** What a house is to the guns: 3 our men are about to rush it, 2 he has been seen in it, 1 he is said to be in it, 0 leave it. */
  function order(g, L, H) {
    if (H.oT === g.time) return H.o;
    H.oT = g.time; H.o = 0;
    if (H.gone) return 0;
    var now = g.time, s = B().lift ? B().lift(g, L.T, H.x0, H.z0) : null;
    var in1 = ours(g, L, H); if (in1) H.mineT = now;
    lifted(g, H, s === 'lift' || in1);
    if (H.lift) return 0;
    if (s === 'fire' || now - H.rush < 3 || now - H.want < 3) { H.o = 3; if (now - H.o3L > 5) H.o3 = now; H.o3L = now; }
    else if (within(g, H)) H.o = 2;
    else if (H.sus && H.sh < K.SUS_N) H.o = 1;
    return H.o;
  }
  function lifted(g, H, is) { if (is && !H.lift) H.liftT = g.time; H.lift = is; }
  /** Its shells are over and our men are on their way in: for half a minute the machine guns have the windows above them. */
  function over(g, H) { return H.lift && g.time - H.liftT < K.LIFT; }
  /** One more shell sent at it. */
  function sent(g, H, key) { H.sh++; H.shC++; H.shT = g.time; H.log.push(g.time); if (key != null) H.hit[key] = (H.hit[key] || 0) + 1; }
  /** The page's own shells at a man in a house (`Unit._tankGuns`, let through by `hold` a moment ago) count for that house. */
  function settle(g, u) { var c = u._tkClr; if (!c) return; if (u._lastShotT === c.t && c.H) { c.H.log.push(c.t); c.H.sh++; if (c.H.shT == null || c.t > c.H.shT) c.H.shT = c.t; } if (g.time > c.t) u._tkClr = null; }
  /** Is one of ours in it? */
  function ours(g, L, H) {
    for (var i = 0; i < L.foot.length; i++) { var M = L.foot[i].live; for (var j = 0; j < M.length; j++) { var u = M[j]; if (u.alive && Math.abs(u.pos.x - H.x) < H.rad + 2 && Math.abs(u.pos.z - H.z) < H.rad + 2 && g._houseId119(worldToCell(u.pos.x), worldToCell(u.pos.z)) === H.id) return true; } }
    return false;
  }
  /** Is another round into it worth having? */
  function worth(g, H) {
    return spare(g, H) > 0 && (H.o === 3 ? H.shC < K.RUSH_N || g.time - H.want < 3 : within(g, H) || (H.sus && H.sh < K.SUS_N));
  }
  /** HOW MANY SHELLS A HOUSE MAY STILL HAVE. In an attack on a last stand the garrison sits in twenty houses and the attack storms two at a time: there the shells are for those two, five each and then
   *  a pause of two minutes, as many as open the gate (`doClear`). A house nobody is going for has two while somebody shoots out of it; the machine guns have the rest. (Arnhem, two battles: of 280 shells
   *  at houses 155 fell where no assault followed within three minutes, and killed 46 of the 91 in each.) Everywhere else, in an attack that keeps such a list too (Berlin): as many as `worth` says. */
  function spare(g, H) {
    var M = g.mission122; if (!M || !M.hs || M.at !== H.T || M.type !== 'laststand') return 99;
    return H.o === 3 ? K.SPELL_N - since(H, Math.max(H.o3, g.time - K.SPELL)) : (g.time - H.t <= K.FRESH ? K.SPELL_M : 0) - since(H, g.time - K.SPELL);
  }
  /** Is he in it, as far as we know? Not when all we saw there have been seen elsewhere since or were seen to fall; and a house that has had three shells and has been silent for a
   *  quarter of a minute is left alone until somebody shows himself in it again. */
  function within(g, H) { return H.n > 0 && g.time - H.t <= K.KNOWN && !(H.shC >= K.DONE_N && g.time - H.t > K.DONE_S); }

  // ==========================================================================
  // HIS ARMOUR: what a round does to it, and from where
  // ==========================================================================
  /** Which plate a vehicle `a` {x, z, f, u} shows to (x, z). */
  function facet(a, x, z) { var r = Math.abs(angDiff(Math.atan2(x - a.x, z - a.z), a.f)); return r < Math.PI / 4 ? 'front' : r > Math.PI * 0.75 ? 'rear' : 'side'; }
  /** The best round `u` has aboard against that plate at `r` units: 1 = it just goes through. The arithmetic of `Unit._subNeeded`:
   *  the books, no dice. */
  function goes(u, a, face, r) {
    var p = a.u.def.plates, d = u.def, s = d.sub, m = r * METERS_PER_UNIT, sl, los, k;
    if (!p) return 3;
    sl = face === 'front' ? p.frontSlope || 0 : face === 'side' ? p.sideSlope || 0 : 0;
    los = (p[face] || 0) / Math.max(0.05, Math.cos(sl * Math.PI / 180)) * (1 + SLOPE_BONUS * Math.pow(sl / 90, 2));
    if (!(los > 0)) return 3;
    k = (d.pen || 90) * cl(1 - m / ((d.penD || BALLISTICS.penRange) * METERS_PER_UNIT), BALLISTICS.penFloor, 1) / (los * overmatch(d.bore, sl));
    if (s && u.subAmmo > 0) k = Math.max(k, s.pen * cl(1 - m / s.D, SUB_PEN_FLOOR, 1) / (los * overmatch(s.core, sl) * subSlope(s.k, sl)));
    return k;
  }
  function pierce(u, a, x, z) { return goes(u, a, facet(a, x, z), hy(x - a.x, z - a.z)); }
  function able(u, a) { return !!u.def.dmg && !u.turretJammed && goes(u, a, 'side', 40) >= 1; }
  /** Has it a line from there to (x, y, z)? */
  function inLine(g, a, x, y, z) { OWN.clear(); OWN.add(worldToCell(a.z) * GRID + worldToCell(a.x)); return g.sightClear(a.x, g.terrain.heightAt(a.x, a.z) + 0.55, a.z, x, y, z, OWN, true); }
  /** The one the section is to fight: near its infantry, or further off with one of them in its line or shot by it; one next door
   *  too, when fewer than two sections are on it. */
  function armour(g, L, q, S, V, rec) {
    var best = null, bk = 1e9;
    L.arm.forEach(function (a) {
      if (barred(q, 'a' + a.id, S, g.time)) return;
      if (!V.some(function (u) { return able(u, a); })) return;
      var hu = L.hunt.get(a.id); if (hu && members(hu, g.time).length >= 2 * K.PAIR && !hu.m.some(function (m) { return q.v.has(m.u); })) return;      // others are at it: this section stays with its house, out of its line
      var d = hy(a.x - S.fx, a.z - S.fz), n = 0, near = d <= K.ARM_R;
      if (!near && !a.mg && d <= K.ARM_FAR) near = S.live.some(function (u) { return u._lastHitBy === a.u && g.time - (u._attackedT || -99) < 30; }) || inLine(g, a, S.fx, g.terrain.heightAt(S.fx, S.fz) + 0.35, S.fz);
      g.squads.forEach(function (s) { var k = s._tk122; if (k && k !== q && k.on && k.A && k.A.E && k.A.E.id === a.id && g.time - k.last < 3) n++; });
      if (!near && (a.mg || n >= 2 || hy(a.x - rec.cx, a.z - rec.cz) > K.ARM_FAR * 0.7)) return;
      var k = d * 0.5 + (near ? 0 : 40) + n * 15 + (a.mg ? 25 : 0) - (q.A && q.A.E && q.A.E.id === a.id ? 15 : 0);
      if (k < bk) { bk = k; best = a; }
    });
    return best;
  }
  /** One that has this vehicle in its line, can kill it there, and that it cannot hurt from where it stands. */
  function menace(g, L, u) {
    for (var i = 0; i < L.arm.length; i++) {
      var a = L.arm[i], d = hy(a.x - u.pos.x, a.z - u.pos.z), me = { x: u.pos.x, z: u.pos.z, f: u.face, u: u };
      if (a.mg || g.time - a.t > K.ARM_HOT || d > (a.u.def.rng || 200) || pierce(u, a, u.pos.x, u.pos.z) >= 1 || pierce(a.u, me, a.x, a.z) < 1) continue;
      if (inLine(g, a, u.pos.x, u.pos.y + 0.45, u.pos.z)) return a;
    }
    return null;
  }

  // ==========================================================================
  // WHAT IT WAS ORDERED, and whom it goes with
  // ==========================================================================
  /** Null: this order is none of the drill's (a withdrawal, a line to be held, a defence, a wait for the hour). Else {a: the arrow,
   *  o: the arrow whose men it goes with, at: a place the player has drawn for it, back: they or it have been mauled and have
   *  broken off: it stays by them and covers them. (`Deploy122` leaves a mauled group where it is for the rest of the battle; a
   *  tank there with nothing to look at was the end of nine tanks on Cologne at the sixth minute.)} */
  function orders(g, rec, t) {
    var D = window.Deploy122, a = arrowOf(g, rec.sq), r, o;
    if (a) {
      r = a._run;
      if (!r || r.state === 'wait') return null;
      if (a.kind === 'follow') { o = a.follow ? D.arrow(g, a.follow) : null; return o && !(o._run && o._run.state !== 'wait') ? null : { a: a, o: o, back: r.state === 'back' || !!(o && o._run.state === 'back') }; }
      if (a.kind === 'sbf') return r.state === 'back' ? { a: a, o: null, back: true } : { a: a, o: null, at: a.pts[a.pts.length - 1] };
      return a.kind === 'assault' || a.kind === 'advance' || a.kind === 'flank' ? { a: a, o: a, back: r.state === 'back' } : null;
    }
    if (g._defendingSide(rec.live[0].team)) return null;
    if (t.go122) return t.label === 'To a firing position' || t.label === 'Following the infantry' ? {} : null;
    if (t.kind === 'fire' || t.kind === 'move' || t.kind === 'bound') return {};
    return t.kind === 'hold' && t.m122 && (t.label === 'behind the infantry' || t.label === 'waiting for the infantry') ? {} : null;
  }
  /** Is this a section of the second echelon, and has nobody let it go yet? (`_commandSide` (0) holds it in its place until then.) */
  function waits(g, L, S) {
    var c = g._cmds && g._cmds[L.T], n = 0; if (g._echelonHold === false || (c && c._echGo)) return false;
    for (var i = 0; i < S.live.length; i++) if (S.live[i]._echelon) n++;
    return n * 2 >= S.live.length;
  }
  /** The section of riflemen it goes with: of the group it was told to follow, else of the side; the nearest, shared out among the
   *  tanks, one that is fighting before one that is not. Kept while it lasts. */
  function infantry(g, L, rec, q, o) {
    var own = o.o ? o.o.group.squads : null, C = L.foot.filter(function (S) { return S.sq !== rec.sq && (!own || own.indexOf(S.sq.uid) >= 0); }), best = null, bk = 1e9;
    if (!C.length && own) C = L.foot.filter(function (S) { return S.sq !== rec.sq; });
    // (`follow122`) NOT A SECTION THAT WAITS TO BE SENT IN. The second echelon stands in its assembly area for minutes, near where the tanks begin,
    // and the nearest section was one of those: at Stalingrad three assault guns stood behind a platoon in reserve for eight minutes, "covering the
    // street", while the leading companies crossed to the houses without them. Armour goes with those who lead (FM 17-36; Sturmgeschuetze by rule).
    if (g.follow122 === true && !own) { var led = C.filter(function (S) { return !waits(g, L, S); }); if (led.length) C = led; }
    C.forEach(function (S) {
      var d = o.at ? hy(S.cx - o.at.x, S.cz - o.at.z) : hy(S.cx - rec.cx, S.cz - rec.cz), n = 0, hot = false;
      if (d > 140) return;
      g.squads.forEach(function (s) { var k = s._tk122; if (s !== rec.sq && k && k.on && k.S && k.S.sq === S.sq && g.time - k.last < 3) n++; });
      S.live.forEach(function (u) { if (u.target || g.time - (u._attackedT || -99) < 8) hot = true; });
      var k = d * 0.7 + n * 25 - (hot ? 18 : 0) - (q.inf === S.sq ? 30 : 0) + (S.aux ? K.AUX : S.live.length < K.FEW ? K.AUX / 3 : S.storm ? 0 : 15);
      if (k < bk) { bk = k; best = S; }
    });
    if (best && best.aux && C.some(function (S) { return !S.aux && S.live.length >= K.FEW; })) best = null;      // the riflemen are too far on: it is brought up to them first, as ever (`Missions122`, 'Following the infantry')
    q.inf = best ? best.sq : null;
    return best;
  }
  /** WHOSE FIGHT IS IT? A house our men are going into, or one the attack wants shelled before anybody goes, and the section that is to take it: {H, S}. The nearest, shared out among the
   *  tanks, the one that has waited longest sooner; kept until it has had its shells. Null: none of that, and it goes with the nearest riflemen (`infantry`, `house`). With `not` and `s`:
   *  for one gun of the section that has no place at the section's own house, another one. (Arnhem, 25 Dec, two battles of twenty minutes: the tanks had a line to a held house for six to
   *  fifteen minutes each and fired 228 shells, at the houses nearest to the two headquarters they followed; of forty assaults on held houses eight had a shell first.) */
  function fight(g, L, rec, q, o, not, s) {
    var own = o.o ? o.o.group.squads : null, now = g.time, c = not ? null : q.F, best = null, bk = 1e9, kept = null;
    if (o.at || o.back) return null;
    L.houses.forEach(function (H) {
      var rush = now - H.rush < 3, S = null, sd = 1e9, n = 0, i, k;
      if ((!rush && now - H.want >= 3) || H === not || order(g, L, H) !== 3 || !worth(g, H) || (s && ((s.n2 && s.n2[H.id] > now) || served(q, H.id, s)))) return;
      for (i = 0; i < L.foot.length; i++) {
        var F = L.foot[i], d = hy(F.cx - H.x, F.cz - H.z) + (F.storm ? 0 : F.aux ? 200 : 40);
        if ((own && own.indexOf(F.sq.uid) < 0) || (rush && H.by && F.sq !== H.by) || d >= sd || hy(F.cx - rec.cx, F.cz - rec.cz) > K.SIDE) continue; sd = d; S = F;
      }
      var kn = rush || within(g, H), ey = q.vis && q.vis[H.id]; if (!S || sd - H.rad > (kn ? K.WANT_K : K.WANT_S) || hy(H.x - rec.cx, H.z - rec.cz) - H.rad > K.FIGHT) return;
      front(g, L, S); if (barred(q, H.id, S, now)) return;
      g.squads.forEach(function (x) { var k = x._tk122; if (k && k !== q && k.on && k.H === H && now - k.last < 3) n++; });
      k = hy(H.x - rec.cx, H.z - rec.cz) * 0.7 + sd * 0.5 + n * 45 + (beside1(g, L, H) || tight(g, q, H) ? 60 : 0) + Math.min(40, since(H, now - 90) * 5) - (rush ? 25 : Math.min(25, (now - H.wantT) / 4)) + (kn ? 0 : 30) - (ey && ey.n && now - ey.t < 30 ? 40 : 0);      // he has been seen in it; and a gun of the section sees it from where it stands
      if (c && c.H === H) { kept = { H: H, S: S }; k -= 15; }
      if (k < bk) { bk = k; best = { H: H, S: S }; }
    });
    return kept && best.H !== kept.H && now - q.hT < (served(q, kept.H.id, null) ? K.KEPT : K.MIND) && !beside1(g, L, kept.H) && !tight(g, q, kept.H) ? kept : best;
  }
  /** Which of the houses that wait for their shells lie open to a gun of the section from where it stands? One house a second, the one that was asked longest ago. */
  function survey(g, L, rec, q) {
    var now = g.time, c = null, co = 1e9, n = 0;
    L.houses.forEach(function (H) { if ((now - H.rush >= 3 && now - H.want >= 3) || hy(H.x - rec.cx, H.z - rec.cz) > 130) return; var e = q.vis && q.vis[H.id], t = e ? e.t : -1; if (t < co) { co = t; c = H; } });
    if (!c || now - co < 4) return;
    q.v.forEach(function (s, u) { if (u.alive && !s.go && !s.r && sees(g, u.pos.x, u.pos.y + gunY(u), u.pos.z, fronts(g, c, u.pos.x, u.pos.z, true), 1)) n++; });
    (q.vis || (q.vis = {}))[c.id] = { t: now, n: n };
  }
  /** Do its guns see that house, and have they been kept from firing at it by our own men, and has nobody shelled it for a quarter of a minute? */
  function tight(g, q, H) { var y = false; q.v.forEach(function (s) { if (s.shH === H && g.time - s.shT < K.TIGHT && g.time >= s.shT) y = true; }); return y && !(H.shT != null && g.time - H.shT < 15); }
  /** Where that section is going, and how far its leading third has got. */
  function front(g, L, S) {
    var t = S.sq._task, a = taskOf(arrowOf(g, S.sq)), c = g._cmds && g._cmds[L.T], G = null, V = g.victoryPoints || [], i;
    if (t && t.kind !== 'hold' && t.kind !== 'withdraw' && t.kind !== 'reserve' && hy(t.x - S.cx, t.z - S.cz) > 6) G = { x: t.x, z: t.z };
    if (!G && a && a.pts.length) { G = a.target != null && V[a.target] || a.pts[a.pts.length - 1]; if (hy(G.x - S.cx, G.z - S.cz) < 8) G = null; }
    if (!G && c && c.vpTarget) G = c.vpTarget;
    if (!G) { var bd = 1e9; for (i = 0; i < V.length; i++) { var d = hy(V[i].x - S.cx, V[i].z - S.cz); if (V[i].owner !== L.T && d < bd) { bd = d; G = V[i]; } } }
    if (!G) G = { x: S.cx, z: S.cz };
    S.gx = G.x; S.gz = G.z;
    var R = S.live.map(function (u) { return { u: u, d: hy(u.pos.x - G.x, u.pos.z - G.z) }; }).sort(function (p, q) { return p.d - q.d || p.u.id - q.u.id; }), n = Math.max(1, Math.round(R.length / 3)), x = 0, z = 0;
    for (i = 0; i < n; i++) { x += R[i].u.pos.x; z += R[i].u.pos.z; }
    S.fx = x / n; S.fz = z / n; S.a = a; S.lead = R[0].u;
    return S;
  }
  function spot(g, x, z, h) { return { x: x, z: z, y: g.terrain.heightAt(x, z) + h, nx: 0, nz: 0, L: 0, key: 0 }; }
  /** Points on the way it is going, so far ahead of its leading men: by the way the foremost of them is on, along its arrow, or straight on
   *  (an arrow is drawn over the roofs: each point is put into the street beside it). */
  function ahead(g, S, at) {
    var P = null, i, k = 0, out = [], run = 0;
    if (S.lead && S.lead.path.length > (S.lead.pathIdx || 0) + 1) { P = [{ x: S.lead.pos.x, z: S.lead.pos.z }]; for (i = S.lead.pathIdx || 0; i < S.lead.path.length; i++) P.push(S.lead.path[i]); }
    if (!P && S.a && S.a.pts.length > 1) {
      var p = S.a.pts, bi = 0, bd = 1e9, bt = 0;
      for (i = 1; i < p.length; i++) { var ax = p[i - 1].x, az = p[i - 1].z, dx = p[i].x - ax, dz = p[i].z - az, L2 = dx * dx + dz * dz || 1, f = cl(((S.fx - ax) * dx + (S.fz - az) * dz) / L2, 0, 1), d = hy(ax + dx * f - S.fx, az + dz * f - S.fz); if (d < bd) { bd = d; bi = i; bt = f; } }
      if (bd < 18) { P = [{ x: p[bi - 1].x + (p[bi].x - p[bi - 1].x) * bt, z: p[bi - 1].z + (p[bi].z - p[bi - 1].z) * bt }]; for (i = bi; i < p.length; i++) P.push(p[i]); }
    }
    if (!P || P.length < 2) P = [{ x: S.fx, z: S.fz }, { x: S.gx, z: S.gz }];
    for (i = 1; i < P.length && k < at.length; i++) {
      var sx = P[i].x - P[i - 1].x, sz = P[i].z - P[i - 1].z, L = hy(sx, sz);
      while (k < at.length && at[k] <= run + L) { var q = L ? (at[k] - run) / L : 0; beside(g, P[i - 1].x + sx * q, P[i - 1].z + sz * q, out); k++; }
      run += L;
    }
    if (!out.length) beside(g, P[P.length - 1].x, P[P.length - 1].z, out);
    if (!out.length) out.push(spot(g, S.fx, S.fz, 0.35));
    return out;
  }
  function beside(g, x, z, out) {
    var gx = worldToCell(x), gz = worldToCell(z), bd = 1e9, bx = 0, bz = 0;
    for (var dz = -4; dz <= 4; dz++) for (var dx = -4; dx <= 4; dx++) { var d = dx * dx + dz * dz; if (d < bd && inGrid(gx + dx, gz + dz) && !g._houseId119(gx + dx, gz + dz)) { bd = d; bx = gx + dx; bz = gz + dz; } }
    if (bd > 16) return;
    var p = bd ? spot(g, cellCenter(bx), cellCenter(bz), 0.35) : spot(g, x, z, 0.35);
    if (out.every(function (o) { return hy(o.x - p.x, o.z - p.z) > 1; })) out.push(p);
  }
  function built(g, x, z, R, s) {
    var S = g.structures, gx = worldToCell(x), gz = worldToCell(z), n = 0, k = 0; if (!S || !S.any) return 0;
    for (var dz = -R; dz <= R; dz += s) for (var dx = -R; dx <= R; dx += s) { if (!inGrid(gx + dx, gz + dz)) continue; k++; if (S.has(gx + dx, gz + dz)) n++; }
    return k ? n / k : 0;
  }
  function builtUp(g, x, z) {
    var a = built(g, x, z, 14, 2), H; if (a >= K.TOWN || !g.structures || !g.structures.any) return a;
    g._houseId119(0, 0); H = g.structures._b122; return H && H.length > K.CITY && built(g, x, z, 40, 5) >= K.SQUARE ? K.TOWN : a;
  }
  /** There was no line to it a moment ago. For a house that holds until our men are eight units further on. */
  function barred(q, key, S, now) { var b = q.no && q.no[key]; if (!b) return false; if (now > b.t || (b.x != null && hy(S.fx - b.x, S.fz - b.z) > 8)) { delete q.no[key]; return false; } return true; }
  function bar(q, key, S, now) { (q.no || (q.no = {}))[key] = typeof key === 'string' ? { t: now + K.AGAIN } : { t: now + K.NOLINE, x: S.fx, z: S.fz }; }
  /** The house to be shelled. */
  function house(g, L, q, S) {
    if (q.F) { if (q.F.H !== q.H) q.hT = g.time; return q.F.H; }
    var best = null, bk = 1e9, now = g.time, c = q.H, o1 = c ? order(g, L, c) : 0, keep = o1 >= 2 && !beside1(g, L, c) && !tight(g, q, c) && !barred(q, c.id, S, now) && now - q.hT < (served(q, c.id, null) ? K.KEPT : K.MIND);      // not from house to house with every man that shows himself: each change sends tanks through the streets
    if (keep && o1 === 3) return c;
    L.houses.forEach(function (H) {
      if (keep && H !== c && !(H.by === S.sq && now - H.rush < 3)) return;                         // …but to the one its own infantry is about to go into
      var o = order(g, L, H); if (!o) return;
      var d = Math.max(0, hy(S.fx - H.x, S.fz - H.z) - H.rad); if (d > (o === 1 ? K.SUS : now - H.t < K.LONG_S ? K.LONG : 62)) return;
      if (o === 1 && (S.gx - S.fx) * (H.x - S.fx) + (S.gz - S.fz) * (H.z - S.fz) < 0) return;      // (behind them)
      if (barred(q, H.id, S, g.time)) return;                                                      // there is no line to it
      var n = 0; g.squads.forEach(function (s) { var k = s._tk122; if (k && k !== q && k.on && k.H === H && g.time - k.last < 3) n++; });
      var k = d - o * 14 - (H.by === S.sq && g.time - H.rush < 3 ? 25 : 0) - (q.H === H ? 10 : 0) + n * 12 + (beside1(g, L, H) || tight(g, q, H) ? 40 : 0);
      if (k < bk) { bk = k; best = H; }
    });
    if (best !== q.H) q.hT = now;
    return best;
  }
  /** Has a vehicle of the section, other than `not`, a line to what this key stands for, or is one on its way to such a place? */
  function served(q, key, not) { var y = false; q.v.forEach(function (w, v) { if (w !== not && v.alive && ((w.go && !w.back && w.jk === key) || (!w.go && w.see && w.key === key))) y = true; }); return y; }
  /** Is one of ours so near that house that it cannot be shelled? */
  function beside1(g, L, H) {
    if (H.bT != null && g.time - H.bT < 2 && g.time >= H.bT) return H.b;
    H.bT = g.time; H.b = false; var h;
    for (var i = 0; i < g.units.length; i++) { var u = g.units[i]; if (u.alive && u.team === L.T && !u.def.vehicle && !u.embarkedIn && hy(u.pos.x - H.x, u.pos.z - H.z) - H.rad < 5 && !((h = g._houseId119(worldToCell(u.pos.x), worldToCell(u.pos.z))) && h !== H.id)) { H.b = true; break; } }
    return H.b;
  }
  /** WHAT THE SECTION IS ABOUT THIS SECOND: {key, x, z, rad, P: the points a gun has to have a line to (n: to one of the first n), H | E}. */
  function aim(g, L, q, S, rec, V) {
    var E = armour(g, L, q, S, V, rec), H = E ? null : house(g, L, q, S), P;
    q.H = H;
    if (E) return { key: 'a' + E.id, x: E.x, z: E.z, rad: 0, P: [spot(g, E.x, E.z, 0.55)], H: null, E: E };
    if (H) { P = fronts(g, H, S.fx, S.fz); if (P.length) return { key: H.id, x: H.x, z: H.z, rad: H.rad, P: P, H: H, E: null }; }
    // the street: twenty-five, fifty and seventy metres before the foremost man, of which it has to see one; then the man himself, and further on
    if (!q.P || g.time - q.pT > 6 || hy(q.px - S.fx, q.pz - S.fz) > 3) { q.pT = g.time; q.px = S.fx; q.pz = S.fz; P = ahead(g, S, [6, 12, 18]); q.pn = P.length; q.P = P.concat([spot(g, S.lead.pos.x, S.lead.pos.z, 0.35)], ahead(g, S, [26, 34])); }
    var c = q.P[Math.min(1, q.pn - 1)];
    return { key: 'street', x: c.x, z: c.z, rad: 0, P: q.P, n: q.pn, H: null, E: null };
  }

  // ==========================================================================
  // A PLACE TO STAND
  // ==========================================================================
  var SEE = [0, 4, 6, 7.5, 9], N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], mark = null, far = null, line = null, ok = null, stamp = 0, OWN = new Set();
  /** What driving over the prop in this cell risks the running gear (`OBS_VEHICLE`; `Obstacles.blocked` knows only what stops a man:
   *  it was false on every barricade and log a track was thrown on). */
  function foul(g, x, z) { var o = g.obstacles.at(x, z), v; if (!o) return 0; v = OBS_VEHICLE[o.type]; return v ? v.r || 0 : 0.2; }
  /** A cell of street a hull can stand on: no floor of a house, and nothing that takes a track off. (A cell of the lane between two
   *  houses has a wall on either side of it, and is street all the same.) */
  function street(g, x, z) { var S = g.structures; return g.pathfinder.passable(x, z) && !(S.has(x, z) && (g._houseId119(x, z) || S.insideAt(x, z, 0) > 0.6)) && !(foul(g, x, z) > 0); }
  /** Every one of them the vehicle can be driven to, nearest first. */
  function flood(g, gx, gz, max, inside, visit) {
    var N = GRID, S = g.structures, h = 0, e = 0;
    if (!mark || mark.length !== N * N) { mark = new Int32Array(N * N); ok = new Int8Array(N * N); far = new Int16Array(N * N); line = new Int32Array(N * N); stamp = 0; }
    stamp++;
    var pass = function (x, z) { if (!inGrid(x, z)) return false; var i = z * N + x; if (mark[i] !== stamp) { mark[i] = stamp; far[i] = -1; ok[i] = street(g, x, z) ? 1 : 0; } return ok[i] === 1; };
    pass(gx, gz); var i0 = gz * N + gx; ok[i0] = 1; far[i0] = 0; line[e++] = i0;
    while (h < e) {
      var i = line[h++], d = far[i], x = i % N, z = (i / N) | 0;
      visit(x, z, d);
      if (d >= max) continue;
      for (var k = 0; k < 8; k++) {
        var nx = x + N8[k][0], nz = z + N8[k][1];
        if (!pass(nx, nz) || far[nz * N + nx] >= 0 || !inside(nx, nz)) continue;
        if (S.has(x, z) || S.has(nx, nz) ? S.vehicleBlock(x, z, 0, N8[k][0], N8[k][1]) || S.vehicleBlock(nx, nz, 0, -N8[k][0], -N8[k][1]) : false) continue;      // a garden wall between two cells is a wall
        if (k > 3 && (!pass(nx, z) || !pass(x, nz) || g.pathfinder._cornerWall(x, z, 0, N8[k][0], N8[k][1]))) continue;                                       // …and the corner of a house is cut by nobody
        far[nz * N + nx] = d + 1; line[e++] = nz * N + nx;
      }
    }
    return e;
  }
  /** How many of these points a gun at (x, y, z) has a clear line to: what stops a round, not what hides a man. */
  function sees(g, x, y, z, P, most, box) {
    var n = 0; OWN.clear(); OWN.add(worldToCell(z) * GRID + worldToCell(x));
    for (var i = 0; i < P.length && n < most; i++) {
      var p = P[i], dx = x - p.x, dz = z - p.z, d = hy(dx, dz) || 1;
      if ((p.nx || p.nz) && (dx * p.nx + dz * p.nz) / d < 0.2) continue;                            // along the wall, not into it
      if (box) box.n++;
      if (g.sightClear(x, y, z, p.x + p.nx * 0.06, p.y, p.z + p.nz * 0.06, OWN, true)) n++;
    }
    return n;
  }
  /** FROM WHERE IN THE STREETS THESE POINTS LIE OPEN, if nothing but houses stood in the way: `vis[cell]` = how many of them. A shadow cast
   *  from each place itself outward, octant by octant, a few hundred cells a point. (Asked place by place, nearest first, four hundred
   *  sightlines a search left half the places out: at the sixth minute on Cologne nine tanks looked for a line to a Panther with its track
   *  off, sixty metres before their platoon, and fourteen searches in eighteen found none.) A window one sees through and a wall one sees over are left to `sees`: this
   *  only says where to ask first. */
  var vis = null, lit = null, lstamp = 0, HID = null, XX = [1, 0, 0, -1, -1, 0, 0, 1], XZ = [0, 1, -1, 0, 0, -1, 1, 0], ZX = [0, 1, 1, 0, 0, -1, -1, 0], ZZ = [1, 0, 0, 1, -1, 0, 0, -1];
  function scan(cx, cz, row, a, b, R, o, own) {
    if (a < b) return;
    var N = GRID, na = 0, shut = false;
    for (var j = row; j <= R && !shut; j++) for (var dx = -j; dx <= 0; dx++) {
      var x = cx + dx * XX[o] - j * XZ[o], z = cz + dx * ZX[o] - j * ZZ[o], l = (dx - 0.5) / (-j + 0.5), r = (dx + 0.5) / (-j - 0.5);
      if (a < r) continue; if (b > l) break;
      var i = z * N + x, on = inGrid(x, z), wall = !on || (HID[i] !== 0 && HID[i] !== own);
      if (on && lit[i] !== lstamp && dx * dx + j * j <= R * R) { lit[i] = lstamp; if (vis[i] < 250) vis[i]++; }
      if (shut) { if (wall) na = r; else { shut = false; a = na; } }
      else if (wall && j < R) { shut = true; scan(cx, cz, j + 1, a, l, R, o, own); na = r; }
    }
  }
  function cast(g, P, R) {
    var N = GRID; if (!vis || vis.length !== N * N) { vis = new Uint8Array(N * N); lit = new Int32Array(N * N); lstamp = 0; } else vis.fill(0);
    g._houseId119(0, 0); HID = g.structures._hid119; if (!HID) return false;
    P.forEach(function (p) { var gx = worldToCell(p.x + p.nx * 0.75), gz = worldToCell(p.z + p.nz * 0.75); lstamp++; if (inGrid(gx, gz)) { lit[gz * N + gx] = lstamp; vis[gz * N + gx]++; } for (var o = 0; o < 8; o++) scan(gx, gz, 1, 1, 0, R, o, p.nx || p.nz || !inGrid(gx, gz) ? 0 : HID[gz * N + gx]); });      // (his tank in the ruin of a house: over the floor of that one)
    return true;
  }
  function gunY(u) { return u.def.gunH || 0.5; }
  function riflemen(L) { var M = []; L.foot.forEach(function (S) { S.live.forEach(function (u) { if (u.alive) M.push(u.pos); }); }); return M; }
  /** FURTHER ON THAN THE LEADING THIRD, BUT NOT ALONE: a hundred metres and more from the house, no more than sixty before them, and riflemen round it. */
  function among(M, x, z, a, fd) { if (a < K.STANDOFF || a < fd - K.LED) return false; for (var i = 0; i < M.length; i++) if (hy(M[i].x - x, M[i].z - z) <= K.LED_R) return true; return false; }
  /** SHUT IN: from where it stands clean street leads nowhere (a yard, a square with rubble or a barricade across every way out). The game's own way to the men it goes with leads out of there, over what a
   *  hull can climb or push over; the first clean street on it from which there is room to go on is where the search for a place begins: {a, b: that cell, d: cells to it}, or null. (Berlin, seed 113: two
   *  ISU-152 were put into such a place, 415 searches found nothing, and they stood there for half an hour, for nobody else drives what is the drill's.) */
  function outOf(g, u, s, m, room) {
    var c = s.out, now = g.time; if (c && now >= c.t && now - c.t < K.OUT_S && hy(c.x - u.pos.x, c.z - u.pos.z) < 3) return c.a < 0 ? null : c;
    c = s.out = { t: now, x: u.pos.x, z: u.pos.z, a: -1, b: -1, d: 0 };
    var F = g.pathfinder, seen = new Set(line.subarray(0, room)), x = u.pos.x, z = u.pos.z, len = 0, last = -9, tries = 0, all = function () { return true; }, none = function () {};
    var P = F.find(worldToCell(x), worldToCell(z), worldToCell(m.cx), worldToCell(m.cz), u.def.floats, climbOf(u.def), 0, 0, u._crushPower ? u._crushPower() : 0, u.def.amphib) || [];
    for (var i = 0; i < P.length && tries < 6; i++) {
      var dx = P[i].x - x, dz = P[i].z - z, L = hy(dx, dz), n = Math.max(1, Math.ceil(L / 0.5));
      for (var j = 1; j <= n && tries < 6; j++) {
        var a = worldToCell(x + dx * j / n), b = worldToCell(z + dz * j / n), q = b * GRID + a, l = len + L * j / n; if (!inGrid(a, b) || seen.has(q) || l - last < 3 || !street(g, a, b)) continue;
        last = l; tries++; var e = flood(g, a, b, K.FLOOD, all, none); if (e >= K.SHUTIN) { c.a = a; c.b = b; c.d = Math.round(l / TILE); count(g, 'out of a yard'); return c; }
        for (var k = 0; k < e; k++) seen.add(line[k]);
      }
      len += L; x = P[i].x; z = P[i].z;
    }
    count(g, 'shut in'); return null;
  }
  /** Is this vehicle on its way out of such a place? Then its way may go over what a hull can push over. */
  function leaving(g, s) { return !!s.out && s.out.a >= 0 && g.time - s.out.t < K.OUT_S + 5; }
  /** Begin to look for a place for `u`. `m`: {P: the points to be seen; x, z, rad, lo, hi: so far from what; fd: no nearer to it than
   *  that; cx, cz, r: round what; line: it sees nothing from where it stands}. */
  function begin(g, L, q, u, s, m) {
    var C = [], now = g.time, bad = s.bad = s.bad.filter(function (b) { return now - b.t < 90; }), held = [], mates = [], fear = [], side = m.E ? -0.2 : 0.1;
    L.arm.forEach(function (a) { if (!a.mg && a !== m.E) fear.push(a); });
    L.houses.forEach(function (H) { if (H !== m.H && now - H.t < K.KNOWN && !H.gone && !H.lift) held.push(H); });
    g.squads.forEach(function (o) { var k = o._tk122; if (k && k.on && now - k.last < 3) k.v.forEach(function (w, v) { if (v !== u && v.alive && v.team === u.team) mates.push(w.go ? { x: w.x, z: w.z } : { x: v.pos.x, z: v.pos.z }); }); });
    var men = m.H && m.fd != null ? riflemen(L) : null, all1 = riflemen(L), FR = fearBy(g, L);
    var fx = m.cx - m.x, fz = m.cz - m.z, fl = hy(fx, fz) || 1, reach = Math.max(m.r, hy(u.pos.x - m.cx, u.pos.z - m.cz)) + 20, T0 = g.terrain;
    var shone = cast(g, m.P, Math.ceil((m.hi + m.rad + 4) / TILE)), dark = 0, W = g._tkDbg ? {} : null, no = function (k, x, z) { if (W && vis[z * GRID + x]) W[k] = (W[k] || 0) + 1; };      // (somebody is looking: which rule took the lit places away)
    var near = function (x, z) { return hy(cellCenter(x) - m.cx, cellCenter(z) - m.cz) < reach; }, more = 0, visit = function (x, z, d) {
      d += more; var wx = cellCenter(x), wz = cellCenter(z), c = hy(wx - m.cx, wz - m.cz), a = hy(wx - m.x, wz - m.z) - m.rad, i;
      if (W && shone) no('all', x, z);
      if (c > m.r || a < m.lo || a > m.hi || (m.fd != null && a < m.fd + K.BACK && !(men && among(men, wx, wz, a, m.fd)))) return no(c > m.r ? 'men' : a < m.lo ? 'close' : a > m.hi ? 'far' : 'ahead', x, z);
      if (((wx - m.x) * fx + (wz - m.z) * fz) / ((a + m.rad || 1) * fl) < side) return no('behind', x, z);              // on our side of it
      if (d > 1 && d * TILE < K.STEP && !m.line) return no('step', x, z);
      for (i = 0; i < bad.length; i++) if (hy(bad[i].x - wx, bad[i].z - wz) < 6) return no('bad', x, z);
      for (i = 0; i < mates.length; i++) if (hy(mates[i].x - wx, mates[i].z - wz) < K.APART) return no('mate', x, z);
      for (i = 0; i < held.length; i++) if (hy(held[i].x - wx, held[i].z - wz) - held[i].rad < K.OFF) return no('held', x, z);
      if (FR && (uncleared(FR, z * GRID + x) || FR.a[z * GRID + x] >= 40)) return no('uncleared', x, z);                            // nobody of ours has been there
      if (FR && FR.f[z * GRID + x] && !withUs(all1, wx, wz, K.ALONE)) return no('alone', x, z);        // within reach of his windows, and no riflemen by it
      if (m.E && pierce(u, m.E, wx, wz) < 1) return no('plate', x, z);                              // its round would not go through there
      var k = -d * TILE * (m.H ? K.WAY : 0.1) - Math.max(0, a - (m.E ? 60 : K.FAR)) * (m.E ? 0.1 : 0.3) - Math.max(0, K.STANDOFF - a) * 0.25 - Math.max(0, c - 12) * 0.2 + (typeKin(T0.typeAt(x, z)) === 'road' ? 1 : 0);
      if (m.E && facet(m.E, wx, wz) !== 'front') k += 6;
      for (i = 0; i < L.rok.length; i++) if (hy(L.rok[i].x - wx, L.rok[i].z - wz) < L.rok[i].r) k -= 5;
      var n = shone ? vis[z * GRID + x] : 1, e = k; if (!n) dark++;
      if (n) { e += SEE[Math.min(4, n)]; for (i = 0; i < 4; i++) { var a1 = x + N8[i][0], b1 = z + N8[i][1]; if (inGrid(a1, b1) && vis[b1 * GRID + a1]) { k += 0.5; e += 0.5; } } } else e -= 40;      // (at the edge of a shadow a metre decides)
      C.push({ x: wx, z: wz, s: k, e: e, d: d });
    };
    var room = flood(g, worldToCell(u.pos.x), worldToCell(u.pos.z), K.FLOOD, near, visit), way = room < K.SHUTIN ? outOf(g, u, s, m, room) : null;
    if (way) { more = way.d; flood(g, way.a, way.b, K.FLOOD, near, visit); } else if (room >= K.SHUTIN) s.out = null;
    if (W && shone) { W.lit = 0; for (var i1 = 0; i1 < vis.length; i1++) if (vis[i1] && street(g, i1 % GRID, (i1 / GRID) | 0)) W.lit++; }
    C.sort(function (p, r) { return r.e - p.e || p.d - r.d || p.x - r.x || p.z - r.z; });
    C.length = Math.min(C.length, K.LIST, C.length - dark + (C.length - dark < 30 ? K.LIST : K.DARK));
    q.job = { u: u, m: m, C: C, i: 0, n: 0, lit: C.length - Math.min(dark, C.length), best: null, bs: -1e9, t: now, fear: fear, W: W };
    count(g, 'jobs'); count(g, 'cells', C.length);
  }
  /** Could a gun at (x, y, z) send a shell at one of these openings, our men where they are now? 2: yes, and four in five would arrive; 1: yes; 0: no. */
  function safeAt(g, u, x, y, z, P, box, own) {
    var o = g.projectiles._gunOrigin(u, u.pos.x, u.pos.z + 20), aoe = u._shellOpts('he').aoe, U = g.units, men = [], i, j, k, h, r0 = hy(o.x - u.pos.x, o.z - u.pos.z);      // (its muzzle stands so far before the middle of it)
    for (i = 0; i < U.length; i++) { var m = U[i]; if (m.alive && m.team === u.team && !m.def.vehicle && !m.embarkedIn && hy(m.pos.x - x, m.pos.z - z) < 80) men.push(m); }
    var got = 0;
    for (i = 0, k = 0; i < P.length && k < 3; i++) {
      var p = P[i], d = hy(p.x - x, p.z - z) || 1; if (((x - p.x) * p.nx + (z - p.z) * p.nz) / d < 0.1 || !sees(g, x, y, z, [p], 1, box)) continue;
      k++; box.n += 40; var ok = true, px = p.x + (p.x - x) / d * 0.14, pz = p.z + (p.z - z) / d * 0.14, kg = fillerKg({ shooter: u, aoe: aoe });
      for (j = 0; j < men.length && ok; j++) { h = hy(men[j].pos.x - px, men[j].pos.z - pz); if (h < K.CLEAR || (h < aoe && own && g._houseId119(worldToCell(men[j].pos.x), worldToCell(men[j].pos.z)) === own)) ok = false; }
      if (ok) { o = { x: x + (p.x - x) / d * r0, y: y, z: z + (p.z - z) / d * r0 }; h = fly(g, u, o, px, p.y, pz, 1, kg, 0, along(men, o, px, pz, aoe)); ok = h.at >= K.ARRIVE && !risky(g, men, h, kg, aoe, o, px, pz); if (ok && h.at >= 13) return 2; }
      if (ok) got = 1;
    }
    return got;
  }
  /** …and go on with it, so many sightlines a call. True when it is settled: `q.job.best` is the place, or null. */
  function work(g, q) {
    var J = q.job, box = g._tkRay, T0 = g.terrain, h = gunY(J.u), n0;
    if (!box || box.t !== g.time) box = g._tkRay = { t: g.time, n: 0 };
    n0 = box.n;
    while (J.i < J.C.length && box.n < K.RAYS) {
      var c = J.C[J.i]; if (J.best && c.e <= J.bs) { J.i = 1e9; break; }                             // nothing further down is likely to beat it
      J.i++;
      var y = T0.heightAt(c.x, c.z), n = sees(g, c.x, y + h, c.z, J.m.n ? J.m.P.slice(0, J.m.n) : J.m.P, 4, box), k = 0; if (!n) continue;
      if (J.m.n) n = Math.min(4, n + sees(g, c.x, y + h, c.z, J.m.P.slice(J.m.n), 4 - n, box));
      for (; k < J.fear.length; k++) { var a = J.fear[k]; if (hy(a.x - c.x, a.z - c.z) < (a.u.def.rng || 200) && pierce(J.u, a, c.x, c.z) < 1) { box.n++; if (inLine(g, a, c.x, y + 0.45, c.z)) break; } }
      if (k < J.fear.length) continue;                                                              // in the line of a tank it could not hurt from there
      var sc = c.s + SEE[n]; if (sc <= J.bs) continue;
      if (J.m.H) { sc -= [12, 6, 0][safeAt(g, J.u, c.x, y + h, c.z, J.m.P, box, J.m.H.id)]; if (sc <= J.bs) continue; }
      J.bs = sc; J.best = { x: c.x, z: c.z, see: n, d: c.d };
    }
    count(g, 'rays', box.n - n0); J.n += box.n - n0;
    if (g._tkDbg && J.i >= J.C.length) g._tkDbg.push([Math.round(g.time), J.u.id, J.m.key, J.lit + '/' + J.C.length, J.n, J.best ? [Math.round(J.best.x), Math.round(J.best.z), J.best.see, J.best.d] : 0, Math.round(J.m.lo), Math.round(J.m.hi), J.m.fd == null ? null : Math.round(J.m.fd), Math.round(J.m.x), Math.round(J.m.z), Math.round(J.m.cx), Math.round(J.m.cz), J.m.P.length, J.W]);
    return J.i >= J.C.length;
  }
  /** How often does the way it was given go through a wall or over something that can take a track off? Every track thrown on Cologne went
   *  on brick, logs or a barricade, on a drive nobody had hurried. */
  function rough(g, u) {
    var S = g.structures, P = u.path, ax = u.pos.x, az = u.pos.z, x = worldToCell(ax), z = worldToCell(az), n = 0;
    for (var i = u.pathIdx || 0; i < P.length; i++) {
      var dx = P[i].x - ax, dz = P[i].z - az, k = Math.max(1, Math.ceil(hy(dx, dz) / 0.3));
      for (var j = 1; j <= k; j++) {      // along the line itself, not from cell to cell beside it: of the ways refused by that two in three were clean
        var nx = worldToCell(ax + dx * j / k), nz = worldToCell(az + dz * j / k); if (nx === x && nz === z) continue;
        var b = (S.has(x, z) || S.has(nx, nz)) && (nx === x || nz === z) ? S.vehicleBlock(x, z, 0, nx - x, nz - z) : null; if ((b && b.risk > 0) || foul(g, nx, nz) > 0) n++; x = nx; z = nz;
      }
      ax = P[i].x; az = P[i].z;
    }
    return n;
  }

  // ==========================================================================
  // BY WHICH STREETS
  // ==========================================================================
  var CO = null, TO = null, CST = null, cstamp = 0, BK = [];
  /** What a cell costs a hull over its length, in tenths of a cell: the middle of the street before the foot of a wall, wide of whatever takes a track off;
   *  -1: shut. (`Game._vehicleCrush` feels for a wall or a wreck half a hull's length ahead, and rolls for the track every step it finds one.) */
  function dear(g) {
    var c = g._tkDear; if (!c || c.S !== g.structures || g.time < c.t || g.time - c.t > 20) c = g._tkDear = { S: g.structures, t: g.time, a: new Int8Array(GRID * GRID).fill(-2) };
    return function (x, z) {
      if (!inGrid(x, z)) return -1; var i = z * GRID + x, v = c.a[i]; if (v > -2) return v;
      if (!street(g, x, z)) return (c.a[i] = -1);
      var S = g.structures, n = 0; v = 0;
      for (var k = 0; k < 8; k++) {
        var a = x + N8[k][0], b = z + N8[k][1]; if (!inGrid(a, b)) { v += 3; continue; }
        if (foul(g, a, b) > 0) v += k < 4 ? 9 : 5;
        else if (k < 4 && (!g.pathfinder.passable(a, b) || ((S.has(x, z) || S.has(a, b)) && (S.vehicleBlock(x, z, 0, N8[k][0], N8[k][1]) || S.vehicleBlock(a, b, 0, -N8[k][0], -N8[k][1]))))) v += 3;
      }
      return (c.a[i] = Math.min(60, v));
    };
  }
  /** What the ground of a cell costs over paving, in tenths of a cell of it: a crew makes sixteen on the road for every five or six on rubble (`Unit._terrSpeed`). */
  function ground(g) {
    var T = g.terrain, c = g._tkGnd; if (typeof TYPE_DEF === 'undefined' || !T.typeAt) return null;
    if (!c || c.T !== T) c = g._tkGnd = { T: T, m: TYPE_DEF.map(function (t) { var n = t.kin || t.name; return Math.min(30, Math.max(0, Math.round(16 / Math.max(0.35, n === 'road' ? 1.6 : n === 'cobble' ? 1.45 : t.speed || 0) - 10))); }) };
    return function (x, z) { return c.m[T.typeAt(x, z)] || 0; };
  }
  /** Can a hull go from one cell to the next? */
  function step1(g, D, x, z, k) {
    var S = g.structures, dx = N8[k][0], dz = N8[k][1], nx = x + dx, nz = z + dz; if (D(nx, nz) < 0) return false;
    if ((S.has(x, z) || S.has(nx, nz)) && (S.vehicleBlock(x, z, 0, dx, dz) || S.vehicleBlock(nx, nz, 0, -dx, -dz))) return false;
    if (k < 4) return true;
    if (D(nx, z) < 0 || D(x, nz) < 0 || g.pathfinder._cornerWall(x, z, 0, dx, dz)) return false;
    // no wall on any of the four edges that meet at that corner: a hull does not stand in the middle of its cell
    return !((S.has(x, z) || S.has(nx, z) || S.has(x, nz) || S.has(nx, nz)) && (wall(S, x, z, dx, 0) || wall(S, nx, z, 0, dz) || wall(S, x, z, 0, dz) || wall(S, x, nz, dx, 0)));
  }
  /** Is there a wall between a cell and the next one, seen from either side? */
  function wall(S, x, z, dx, dz) { return !!(S.vehicleBlock(x, z, 0, dx, dz) || S.vehicleBlock(x + dx, z + dz, 0, -dx, -dz)); }
  /** WHAT IT COSTS TO GET TO THE NEAREST OF THESE PLACES (`src`: [[x, z, cost to begin with]...]) from every cell of the streets round (cx, cz), `TO[i]` = by which
   *  neighbour. A cell that lies in the line of his armour (`lit`) costs two dozen cells of clean street: such a way is taken only when there is no other. Ends when
   *  the cell `stop` is reached. */
  function field(g, src, lit, cx, cz, R, most, stop, fear) {
    var N = GRID, D = dear(g), G = ground(g), left = 0, b, n = 0, w;
    if (!CO || CO.length !== N * N) { CO = new Int32Array(N * N); TO = new Int8Array(N * N); CST = new Int32Array(N * N); cstamp = 0; for (b = 0; b < 512; b++) BK[b] = []; }
    cstamp++; for (b = 0; b < 512; b++) BK[b].length = 0;
    src.forEach(function (q) { var i = q[1] * N + q[0], c = Math.min(500, Math.max(0, Math.round(q[2] || 0))); if (CST[i] === cstamp && CO[i] <= c) return; CST[i] = cstamp; CO[i] = c; TO[i] = -1; BK[c].push(i); left++; });
    for (var c = 0; c <= most && left > 0; c++) {
      b = BK[c & 511];
      for (var j = 0; j < b.length; j++) {
        var i = b[j]; left--; if (CO[i] !== c) continue; if (i === stop) { b.length = 0; return n; }
        var x = i % N, z = (i / N) | 0; n++;
        for (var k = 0; k < 8; k++) {
          var nx = x + N8[k][0], nz = z + N8[k][1]; if (Math.abs(nx - cx) > R || Math.abs(nz - cz) > R || !inGrid(nx, nz)) continue;
          var m = nz * N + nx, d = D(nx, nz); if (d < 0) continue;
          w = G ? G(nx, nz) : 0; var e = c + (k < 4 ? 10 + w : 14 + Math.round(w * 1.4)) + d + (lit && lit[m] ? K.LIT : 0) + (fear ? fear.a[m] + (uncleared(fear, m) ? 60 : 0) : 0); if (CST[m] === cstamp && CO[m] <= e) continue;
          if (!step1(g, D, x, z, k)) continue;
          CST[m] = cstamp; CO[m] = e; TO[m] = k ^ (k < 4 ? 1 : 3); BK[e & 511].push(m); left++;                  // back the way it came (`N8` holds each direction beside its opposite, the corners crosswise)
        }
      }
      b.length = 0;
    }
    return n;
  }
  /** The cells of the way from (x, z) by the last `field`, or null. */
  function trail(g, x, z) {
    var N = GRID, i = z * N + x, C = [], n = 0, bd = 9;
    if (CST[i] !== cstamp) { i = -1; for (var dz = -2; dz <= 2; dz++) for (var dx = -2; dx <= 2; dx++) { var m = (z + dz) * N + x + dx, d = dx * dx + dz * dz; if (inGrid(x + dx, z + dz) && CST[m] === cstamp && d < bd) { bd = d; i = m; } } if (i < 0) return null; }      // it stands on rubble: from the nearest clean cell
    for (C.push(i); TO[i] >= 0 && n++ < 900;) { i += N8[TO[i]][1] * N + N8[TO[i]][0]; C.push(i); }
    return C;
  }
  function cx(i) { return cellCenter(i % GRID); }
  function cz(i) { return cellCenter((i / GRID) | 0); }
  /** Is the straight line clean street over the whole width of a hull? `lit`: and nowhere in his line; `G`, `top`: and on no worse ground than that. */
  function free(g, D, x0, z0, x1, z1, lit, G, top, fear) {
    var dx = x1 - x0, dz = z1 - z0, L = hy(dx, dz) || 1, n = Math.ceil(L / 0.3), S = g.structures, px = worldToCell(x0), pz = worldToCell(z0);
    for (var s = 1; s <= n; s++) {
      var x = x0 + dx * s / n, z = z0 + dz * s / n, gx = worldToCell(x), gz = worldToCell(z);
      for (var w = -1; w <= 1; w += 2) { var a = worldToCell(x - dz / L * 0.45 * w), b = worldToCell(z + dx / L * 0.45 * w); if (D(a, b) < 0 || (lit && lit[b * GRID + a]) || (fear && shy(fear, b * GRID + a))) return false; if ((a !== gx || b !== gz) && (S.has(a, b) || S.has(gx, gz)) && Math.abs(a - gx) + Math.abs(b - gz) === 1 && S.vehicleBlock(gx, gz, 0, a - gx, b - gz)) return false; }
      if (gx === px && gz === pz) continue;
      if (D(gx, gz) < 0 || (lit && lit[gz * GRID + gx]) || (G && G(gx, gz) > top)) return false;
      if ((S.has(gx, gz) || S.has(px, pz)) && (S.vehicleBlock(px, pz, 0, gx - px, gz - pz) || S.vehicleBlock(gx, gz, 0, px - gx, pz - gz))) return false;
      if (gx !== px && gz !== pz && (D(gx, pz) < 0 || D(px, gz) < 0 || g.pathfinder._cornerWall(px, pz, 0, gx - px, gz - pz))) return false;
      px = gx; pz = gz;
    }
    return true;
  }
  /** Those cells as way points, straight on as far as that goes. A bend beside a wall or a wreck is taken from the middle of its cell. */
  function points(g, u, C, lit, fear) {
    var D = dear(g), G = ground(g), P = [], x = u.pos.x, z = u.pos.z, i = 0, n = C.length, j, q, w, top;
    if (n === 1 || hy(cx(C[0]) - x, cz(C[0]) - z) > 1.1) { P.push({ x: cx(C[0]), z: cz(C[0]) }); x = P[0].x; z = P[0].z; }
    else if (!free(g, D, x, z, cx(C[1]), cz(C[1]), null) && hy(cx(C[0]) - x, cz(C[0]) - z) > 0.2) { P.push({ x: cx(C[0]), z: cz(C[0]), tight: true }); x = P[0].x; z = P[0].z; }      // it stands at the edge of its cell, at a wall
    while (i < n - 1) {
      for (j = Math.min(n - 1, i + 40); j > i + 1; j--) { for (q = i + 1; q <= j && !(lit && lit[C[q]]); q++) ; for (top = 0, w = i; G && w <= j; w++) top = Math.max(top, G(C[w] % GRID, (C[w] / GRID) | 0)); for (w = i + 1; fear && w <= j && !shy(fear, C[w]); w++) ; if (free(g, D, x, z, cx(C[j]), cz(C[j]), q > j ? lit : null, G, top, w > j ? fear : null)) break; }
      q = { x: cx(C[j]), z: cz(C[j]) }; if (j < n - 1 && D(C[j] % GRID, (C[j] / GRID) | 0) > 3) q.tight = true;
      P.push(q); x = q.x; z = q.z; i = j;
    }
    return P;
  }
  /** All the street his tanks have in their line, houses alone standing in it (`cast`): looked at again when one of them has moved, or every ten seconds. */
  function litBy(g, L) {
    var c = L.lit, key = '', A = L.arm.filter(function (a) { return !a.mg; }); A.forEach(function (a) { key += a.id + ':' + Math.round(a.x) + ',' + Math.round(a.z) + ' '; });
    if (!A.length) return (L.lit = null);
    if (c && c.key === key && g.time - c.t < 10) return c.a;
    A.forEach(function (a) { a.y = g.terrain.heightAt(a.x, a.z) + 0.55; });
    if (!cast(g, A.map(function (a) { return spot(g, a.x, a.z, 0.55); }), Math.ceil(K.HUNT_HI / TILE))) return (L.lit = null);
    c = L.lit = { key: key, t: g.time, a: vis.slice(0) }; if (L.more && L.more.key === key) L.more.m.forEach(function (i) { c.a[i] = 1; }); else L.more = { key: key, m: new Set() };
    return c.a;
  }
  /** WHERE A PANZERFAUST, A PIAT OR A SATCHEL REACHES OUT OF A WINDOW: what a cell costs more round a house he has been seen in during the last four minutes and none of ours is in, in tenths of a
   *  cell of street: six cells within twenty metres of its walls, two and a half within fifty; and six in every square within a hundred and sixty metres of a house he holds or is said to hold
   *  where nobody of ours has been. Kept five seconds. (Arnhem, five battles: eight of twenty-five tanks lost, seven of them on a drive of three or four hundred metres through his part of the
   *  town, one to three units from the man who threw the charge, their infantry a hundred metres behind.) */
  function fearBy(g, L) {
    var c = L.fear, now = g.time, W = Math.ceil(GRID / 4), q; if (c && now - c.t < 5 && now >= c.t) return c.n ? c : null;
    c = L.fear = { t: now, n: 0, w: W, a: c ? c.a.fill(0) : new Int8Array(GRID * GRID), f: c ? c.f.fill(0) : new Uint8Array(GRID * GRID), u: c ? c.u.fill(0) : new Uint8Array(W * W) };
    L.houses.forEach(function (H) {
      if (H.a0 == null || (H.mineT != null && H.mineT >= H.t) || now - H.t > 9000) return;                       // (ours, or searched by ours since)
      var seen = !H.gone && now - H.t <= K.PAST_S && !(H.n === 0 && now - H.t < K.KNOWN), left = !seen && H.t > -90 && now - H.t <= K.PAST_S; if (!seen && !left && !H.sus && now - H.want >= 5) return; c.n++;
      for (var z = Math.max(0, worldToCell(H.b0 - K.UNSEEN) >> 2), z1 = Math.min(W - 1, worldToCell(H.b1 + K.UNSEEN) >> 2); z <= z1; z++) for (var x = Math.max(0, worldToCell(H.a0 - K.UNSEEN) >> 2), x1 = Math.min(W - 1, worldToCell(H.a1 + K.UNSEEN) >> 2); x <= x1; x++) if (!L.trod[z * W + x]) c.u[z * W + x] = 1;
      if (!seen && !left) return;
      for (z = worldToCell(H.b0 - K.REACH), z1 = worldToCell(H.b1 + K.REACH); z <= z1; z++) for (x = worldToCell(H.a0 - K.REACH), x1 = worldToCell(H.a1 + K.REACH); x <= x1; x++) {
        if (!inGrid(x, z)) continue; var dx = Math.max(H.a0 - cellCenter(x), cellCenter(x) - H.a1, 0), dz = Math.max(H.b0 - cellCenter(z), cellCenter(z) - H.b1, 0), d = hy(dx, dz), i = z * GRID + x, v = d < K.PAST + 0.75 ? (left ? 40 : now - H.t <= K.HOT ? 61 : 60) : d < K.PAST_FAR && !left ? 25 : 0;      // (left: the men seen there have gone or fallen, and nobody of ours has been in)
        if (v > c.a[i]) c.a[i] = v; if (d < K.REACH + 0.75 && !left) c.f[i] = 1;
      }
    });
    return c.n ? c : null;
  }
  /** Has nobody of ours been there, and does he hold a house near it? */
  function uncleared(c, i) { return c.u[((((i / GRID) | 0) >> 2) * c.w) + ((i % GRID) >> 2)] === 1; }
  function shy(c, i) { return c.a[i] >= 60 || uncleared(c, i); }
  function withUs(M, x, z, r) { for (var j = 0; j < M.length; j++) if (hy(M[j].x - x, M[j].z - z) <= r) return true; return false; }
  /** Does its way lead along such a house, within twenty metres of its walls, or through streets nobody of ours has been in, further than it stands already, and with no riflemen of
   *  ours beside it there? Where he was seen in the last minute it is no way, with them or without. */
  function past(g, L, u) {
    var fear = fearBy(g, L), P = u.path, x = u.pos.x, z = u.pos.z, M = null, k = 0; if (!fear) return false;
    for (var i = u.pathIdx || 0; i < P.length; i++) {
      var dx = P[i].x - x, dz = P[i].z - z, n = Math.max(1, Math.ceil(hy(dx, dz)));
      for (var s = 1; s <= n; s++) { var a = x + dx * s / n, b = z + dz * s / n, c = worldToCell(b) * GRID + worldToCell(a); if (!shy(fear, c) || hy(a - u.pos.x, b - u.pos.z) < 5) continue; M = M || riflemen(L); if (fear.a[c] > 60 || !withUs(M, a, b, 8)) k++; }
      x = P[i].x; z = P[i].z;
    }
    return k >= 4;
  }
  /** ALONE BEFORE HIS WINDOWS: within reach of a house he has been seen in, and none of our riflemen near (1)? Or under the windows of one he was seen in a minute ago, whoever is near (2)? */
  function alone(g, L, u) { var c = fearBy(g, L), x = u.pos.x, z = u.pos.z, i = worldToCell(z) * GRID + worldToCell(x); return !c ? 0 : c.a[i] > 60 ? 2 : c.f[i] === 1 && !withUs(riflemen(L), x, z, K.ALONE) ? 1 : 0; }
  /** …then back to them, or out of reach, whichever is the nearer by the streets they have been in. */
  function home(g, L, u, s) {
    var F = fearBy(g, L), D = dear(g), a = worldToCell(u.pos.x), b = worldToCell(u.pos.z), R = 40, M = riflemen(L), bc = 1e9, bi = -1, x, z, i, c, C;
    if (!F || g._tkFld === g.time) return false; g._tkFld = g.time;
    field(g, [[a, b, 0]], null, a, b, R, 1500, undefined, F);
    for (z = b - R; z <= b + R; z++) for (x = a - R; x <= a + R; x++) {
      if (!inGrid(x, z)) continue; i = z * GRID + x; if (CST[i] !== cstamp || D(x, z) < 0 || CO[i] >= bc || F.a[i] >= 40) continue;
      if ((F.f[i] || uncleared(F, i)) && !withUs(M, cellCenter(x), cellCenter(z), 6)) continue;
      c = CO[i]; g.squads.forEach(function (o) { var q = o._tk122; if (q && q.on) q.v.forEach(function (w, v) { if (v !== u && v.alive && hy((w.go || w.r ? w.x : v.pos.x) - cellCenter(x), (w.go || w.r ? w.z : v.pos.z) - cellCenter(z)) < 3) c += 80; }); });
      if (c < bc) { bc = c; bi = i; }
    }
    if (bi < 0 || bi === b * GRID + a) return false;
    C = trail(g, bi % GRID, (bi / GRID) | 0); if (!C) return false; C.reverse();
    onward(g, u, s, points(g, u, C, null, F)); claim(g, u, s.x, s.z, false); return true;
  }
  /** Of these cells, the ones he sees into over a wall or through a window, though a house stands between: they count as lit from now on. True when there was none. */
  function hidden(g, L, C, lit) {
    var ok = true; for (var j = 0; j < C.length; j++) {
      var i = C[j]; if (lit[i]) continue; var x = cx(i), z = cz(i), y = g.terrain.heightAt(x, z) + 0.45;
      for (var a = 0; a < L.arm.length; a++) { var E = L.arm[a]; if (E.mg || hy(E.x - x, E.z - z) > K.HUNT_HI) continue; if (inLine(g, E, x, y, z)) { lit[i] = 1; L.more.m.add(i); ok = false; break; } }
    }
    return ok;
  }

  // ==========================================================================
  // THE BOUNDS
  // ==========================================================================
  /** It is the drill's: its troop does not fetch it back (`Unit._sqAnchor`), it does not close up and does not march to a noise. */
  function claim(g, u, x, z, nose) { var s = u._gunSpot; if (!s || !s.tk) s = u._gunSpot = { tk: 1 }; s.x = x; s.z = z; s.s122 = g.time; s.nose = !!nose; }
  function leave(u) { if (u._gunSpot && u._gunSpot.tk) { u._gunSpot = null; if (u._underAI()) u.hold = false; } u._tk122 = null; }
  /** A way by the streets: through a wall only when it is three hundred cells shorter (`Pathfinder.wallDetour`; its own price is forty). */
  function route(g, u, x, z) {
    var a = worldToCell(u.pos.x), b = worldToCell(u.pos.z), c = worldToCell(x), d1 = worldToCell(z), A = g._tkLed && g._tkLed[u.team], lit = A && A.arm.length ? litBy(g, A) : null, fear = A ? fearBy(g, A) : null, C;
    if (inGrid(c, d1) && dear(g)(c, d1) >= 0) { field(g, [[c, d1, 0]], lit, (a + c) >> 1, (b + d1) >> 1, (Math.max(Math.abs(a - c), Math.abs(b - d1)) >> 1) + 45, 5000, b * GRID + a, fear); C = trail(g, a, b); if (C) { take(g, u, points(g, u, C, lit, fear)); count(g, 'ways'); return; } }
    count(g, 'pageway');
    var F = g.pathfinder, d = F.wallDetour; F.wallDetour = K.WALLS; try { u._setPathTo(x, z); } finally { if (d === undefined) delete F.wallDetour; else F.wallDetour = d; }
    while (u.path.length - (u.pathIdx || 0) > 1 && hy(u.path[u.pathIdx || 0].x - u.pos.x, u.path[u.pathIdx || 0].z - u.pos.z) < 1) u.pathIdx = (u.pathIdx || 0) + 1;      // the middle of the cell it stands on is no place to turn to
  }
  /** The game's own way-finder has given it another way (it stood for a moment, or its nose met a wall it was turning away from), and that one goes through the rubble: its
   *  own again, from the middle of the cell it stands in. Six times, then it is planned anew. */
  function resume(g, u, s) {
    if (u.path === s.way) { s.wi = u.pathIdx || 0; return; }
    if (!s.way || !s.way.tk || !u.path.length || s.wi == null || s.wi >= s.way.length || s.reN >= 6) return;
    var a = worldToCell(u.pos.x), b = worldToCell(u.pos.z), P = s.way.slice(s.wi), x = cellCenter(a), z = cellCenter(b), n = s.reN + 1;
    if (dear(g)(a, b) >= 0 && hy(x - u.pos.x, z - u.pos.z) > 0.2) P.unshift({ x: x, z: z, tight: true });
    take(g, u, P); s.way = P; s.wi = 0; s.reN = n; count(g, 'own way again');
  }
  /** ROUND THE RUBBLE: what fell on its way since it set out is on the driver's map now, and it is laid again round that; four times on one way. */
  function fresh(g, L, u, s) {
    g._tkDear = null; count(g, 'new rubble'); var n = (s.reR || 0) + 1;
    if (s.r) { if (g._tkFld === g.time || !again(g, L, u, s)) { s.reR = n; return; } } else { route(g, u, s.x, s.z); s.way = u.path; s.wi = 0; s.reN = 0; }
    s.reR = n;
  }
  /** This is its way. */
  function take(g, u, P) { P.tk = true; u.path = P; u.pathIdx = 0; u.stuckT = 0; u._crushT = 0; u._pathPartial = false; u._noRoute = null; }
  function freeHand(u) { u._releaseMove(); u.hold = false; u.groundAtk = null; u._bound = null; if (u.posture !== 'normal') u.posture = 'normal'; }
  function drive(g, u, s, x, z) {
    freeHand(u);
    route(g, u, x, z); s.pT = g.time; s.way = u.path; s.wi = 0; s.reN = 0; s.reR = 0;
    if (!u.path.length) return false;
    u.anchor.set(x, 0, z);                                                                          // its place is there now: what it saw on the way does not bring it back here
    u._commitMove(12); u.state = 'advance'; u.explicit = false; u._aiLeg = true; u.moveMode = s.quick ? 'fast' : 'normal';
    return true;
  }
  /** `quick`: men are waiting for its gun, and it goes as fast as the street lets it (`moveMode` 'fast': half as quick again, and it sees less on the way). */
  function go(g, u, s, x, z, quick) {
    s.quick = !!quick; s.x = x; s.z = z; s.len = hy(u.pos.x - x, u.pos.z - z); s.tries = 0; s.halt = 0; s.fit = false;
    if (!drive(g, u, s, x, z)) return false;
    if (rough(g, u)) { count(g, 'rough'); if (!s.back && !leaving(g, s)) { stand(g, u, s); return false; } }
    var A = g._tkLed && g._tkLed[u.team], lt = !s.back && A && A.arm.length ? litBy(g, A) : null;
    if (lt && crosses(u, lt)) { s.shut = g.time; count(g, 'way shut'); stand(g, u, s); return false; }
    if (!s.back && A && past(g, A, u)) { count(g, 'way past a held house'); stand(g, u, s); return false; }      // never into a street nobody has cleared
    s.go = g.time; claim(g, u, x, z, !s.back); count(g, 'go');
    return true;
  }
  function stand(g, u, s) {
    if (u.path.length) { u.path = []; u._releaseMove(); } if (u.moveMode === 'fast') u.moveMode = 'normal';
    s.go = 0; s.at = g.time; s.seeT = -9; s.eyeT = g.time; u.hold = true; if (!u.target) u.state = 'idle'; u.anchor.copy(u.pos); s.x = u.pos.x; s.z = u.pos.z;
  }
  // ==========================================================================
  // HIS TANK IN A STREET (MAIN, 25 Dec): nobody drives into its street. Smoke across it; two go round by the next street for its side; two wait behind a corner of
  // it. On Cologne one Panther had killed six Shermans that came up one after another; in ten streets of ten there is a corner from which its side can be hit, and
  // a way to it that it does not see.
  // ==========================================================================
  function huntOf(L, E, now) {
    var h = L.hunt.get(E.id); if (!h) L.hunt.set(E.id, h = { id: E.id, t0: now, m: [], bad: [], smT: -99, smN: 0, Q: null, qk: '', f0: E.f, fT: now });
    h.E = E; if (Math.abs(angDiff(E.f, h.f0)) > 0.6) { h.f0 = E.f; h.fT = now; } return h;
  }
  /** Where its gun points, as one sees it who looks at it. */
  function bore(e) { return e.face + (e._gunBase ? e._gunBase() : 0) + (e.gunYaw || 0); }
  /** HOW LONG BEFORE ITS GUN IS ON (x, z), at the quickest: the turret comes round (`Unit._traverseRate`), the hull with it as long as the mark lies further than `HULL_ARC` off
   *  the bow (`Unit._hullToward`), the gunner lays on a new mark (`Unit._layGun`), and it has to be loaded. A Panther: three seconds to its side, five to its rear. A commander
   *  who has watched it fire counts the same seconds. */
  function due(e, u, x, z) {
    var w = Math.atan2(x - e.pos.x, z - e.pos.z), off = Math.max(0, Math.abs(angDiff(w, bore(e))) - 0.05), cm = !!(e._casemate && e._casemate()), hl = e.immobilized ? 0 : e._turnRate ? e._turnRate() : 0.28,
      tr = e.turretJammed ? 0 : e._traverseRate ? e._traverseRate() : 0.35, T1 = hl > 0 ? Math.max(0, Math.abs(angDiff(w, bore(e) - (e.gunYaw || 0))) - (cm ? 0.17 : typeof HULL_ARC === 'number' ? HULL_ARC : 1.05)) / hl : 0;
    return Math.max(off <= (tr + hl) * T1 ? off / (tr + hl || 1) : T1 + (off - (tr + hl) * T1) / Math.max(0.05, tr), e._aimAt === u ? 0 : 1, e.cd || 0);
  }
  /** Would this crew see it from (x, z)? (`Game._hasLOSCalc`: smoke, mist, whatever one cannot look through.) */
  function eyes(g, u, x, z, e) { return g._hasLOSCalc({ pos: { x: x, y: g.terrain.heightAt(x, z), z: z }, def: u.def }, e); }
  /** THE COMMANDER GETS OUT AND LOOKS ROUND THE CORNER: does one see it from (x, z)? What he sees everybody after it knows. */
  function peek(g, h, u, x, z) {
    var E = h.E, p = E.u.pos, y = g.terrain.heightAt(x, z) + 0.45; if (!E.u.alive || hy(p.x - x, p.z - z) > 75) return false;
    if (!sees(g, x, y, z, [spot(g, p.x, p.z, 0.55)], 1) || !eyes(g, u, x, z, E.u)) return false;
    h.eye = { t: g.time, x: p.x, z: p.z, f: E.u.face }; E.t = g.time; E.x = p.x; E.z = p.z; E.f = E.u.face; return true;
  }
  /** Who is on it: {u, s, r}, r = its part: k 'flank' or 'guard'; st 'go' on its way, 'edge' at a street it looks down that has to be crossed, 'wait' at the last corner, 'out' coming round it, 'fight', 'back', 'post' (the guard). */
  function members(h, now) { h.m = h.m.filter(function (m) { return m.u.alive && !m.u.immobilized && !m.u.crewBailed && m.s.r === m.r && now - m.r.t < 6; }); return h.m; }
  function parts(h, k) { var n = 0; h.m.forEach(function (m) { if (m.r.k === k) n++; }); return n; }
  function quit(g, u, s) { s.r = null; if (u.path.length) stand(g, u, s); }
  /** The street before it, ten to thirty metres apart, as far as it looks down it. */
  function itsStreet(g, L, h, lit) {
    var E = h.E, k = Math.round(E.x) + ',' + Math.round(E.z) + ',' + Math.round(E.f * 4); if (h.qk === k && h.Q) return h.Q;
    h.qk = k; h.Q = []; var D = dear(g);
    for (var d = 10; d <= 32; d += 3) { var x = E.x + Math.sin(E.f) * d, z = E.z + Math.cos(E.f) * d, a = worldToCell(x), b = worldToCell(z); if (!inGrid(a, b) || g._houseId119(a, b)) break; if (lit[b * GRID + a] && D(a, b) >= 0) { var p = spot(g, cellCenter(a), cellCenter(b), 0.5); p.d = d; h.Q.push(p); } }
    return h.Q;
  }
  /** Has it lately found no corner for this one where it stands? */
  function shut(s, E, now) { return s.noF != null && now - s.noF < 20 && now >= s.noF && hy(E.x - s.noX, E.z - s.noZ) < 4; }
  /** Its tank has moved, or this corner will not do: another one at once, and its part stays its own. False while somebody else's search has the step. */
  function anew(g, L, S, u, s, h, why, x) {
    if (g._tkFld === g.time) return false;
    note(g, u, why, x); s.r = null; members(h, g.time); s.enT = null;
    if (!enlist(g, L, S, u, s, h) && u.path.length) stand(g, u, s);
    return true;
  }
  /** A PART FOR THIS VEHICLE AND A PLACE FOR IT, or null: the first two that can hurt it go round for its side, the next two take the nearest corners of its street. A
   *  place is two cells: one out of its line where it waits, and beside that one in its line from which the round goes through. */
  function enlist(g, L, S, u, s, h) {
    var now = g.time, E = h.E, k = null, lit, src, D, C, i, w, n, m, o, M = members(h, now), F = [], blind = new Set(), W;
    if (s.enT != null && now - s.enT < 4 && now >= s.enT) return null;
    if (g._tkFld === now) return null;                                                              // one search in a step: the others next time
    s.enT = now; if (able(u, E) && !shut(s, E, now)) k = parts(h, 'flank') < K.PAIR ? 'flank' : parts(h, 'guard') < K.PAIR ? 'guard' : null;
    if (!k || !(lit = litBy(g, L))) return null;
    g._tkFld = now; D = dear(g); h.bad = h.bad.filter(function (b) { return now - b.t < 60; });
    var gx = worldToCell(E.x), gz = worldToCell(E.z), R = Math.ceil(K.HUNT_HI / TILE), x, z, a, b, c, face, rel, d, long = now - (h.fT == null ? now : h.fT) > K.TURN_S;
    var mine = [worldToCell(u.pos.x), worldToCell(u.pos.z)], taken = function (px, pz) { return M.some(function (m) { return m.u !== u && (hy(m.r.fc.x - px, m.r.fc.z - pz) < K.APART || hy(m.r.wc.x - px, m.r.wc.z - pz) < 3); }) || h.bad.some(function (q) { return hy(q.x - px, q.z - pz) < (q.r || 2.5); }); };
    var others = M.filter(function (m) { return m.u !== u; }).map(function (m) { return Math.atan2(m.r.fc.x - E.x, m.r.fc.z - E.z); });
    for (b = gz - R; b <= gz + R; b++) for (a = gx - R; a <= gx + R; a++) {
      if (!inGrid(a, b) || !lit[b * GRID + a] || D(a, b) < 0) continue; x = cellCenter(a); z = cellCenter(b); d = hy(x - E.x, z - E.z); if (d < K.HUNT_LO || d > (k === 'flank' ? K.HUNT_HI : 60)) continue;
      if (goes(u, E, 'side', d) < 1.05 || taken(x, z)) continue;
      // it turns this way and that: a corner from which it shows its front now is worth waiting at when it has not stood so for long
      w = Math.atan2(x - E.x, z - E.z); rel = Math.abs(angDiff(w, E.f)); face = goes(u, E, facet(E, x, z), d) < 1.05; if (face && long && k === 'flank') continue;
      c = k === 'flank' ? Math.min(45, d * 0.5) + (face ? K.FACING : rel <= Math.PI / 4 ? 60 : Math.abs(rel - Math.PI / 4) < 0.2 ? 40 : 0) : Math.min(50, Math.abs(d - 24)) + (face ? 40 : 0);
      if (others.some(function (o) { return Math.abs(angDiff(o, w)) < 0.8; })) c += 50;             // two that look at it from two sides: one of them has its flank
      for (i = 0; i < L.rok.length; i++) if (hy(L.rok[i].x - x, L.rok[i].z - z) < L.rok[i].r) c += 60;
      F.push({ i: b * GRID + a, c: c, x: x, z: z });
    }
    // the way: by street it does not see; what the houses alone did not tell (a gap, a low wall, a corner from which something stands in the line) is found on the way itself, and it is laid again round that
    var f = -1, y, key = Math.round(E.x * 2) + ',' + Math.round(E.z * 2) + ',' + Math.round(gunY(u) * 10), V = h.vw, rays = 0, why = 'none', here = hy(E.u.pos.x - E.x, E.u.pos.z - E.z) < 1; C = null; if (!V || V.k !== key) V = h.vw = { k: key, m: new Map() };
    var shows = function (q) { var v = V.m.get(q.i); if (v === undefined) { if (rays++ >= K.CORNERS) return false; v = sees(g, q.x, g.terrain.heightAt(q.x, q.z) + gunY(u), q.z, [spot(g, E.x, E.z, 0.55)], 1) > 0; if (v && here && !eyes(g, u, q.x, q.z, E.u) && !smoked(g, q.x, g.terrain.heightAt(q.x, q.z) + 0.55, q.z, E)) v = false; V.m.set(q.i, v); } return v; };
    F.forEach(function (q) { q.k = q.c + 6 * hy(q.x - u.pos.x, q.z - u.pos.z); }); F.sort(function (p, q) { return p.k - q.k || p.i - q.i; });
    for (n = 0; n < 9; n++) {
      W = new Map(); F.forEach(function (q) {
        if (blind.has(q.i)) return; var a = q.i % GRID, b = (q.i / GRID) | 0;
        for (var e = 0; e < 8; e++) { var x = a + N8[e][0], z = b + N8[e][1], m = z * GRID + x, c = q.c + (e < 4 ? 0 : 4); if (!inGrid(x, z) || lit[m] || D(x, z) < 0 || (W.has(m) && W.get(m).c <= c)) continue; if (!shows(q)) return;
          if (q.f == null) q.f = fogs(g, q.x, g.terrain.heightAt(q.x, q.z) + gunY(u), q.z, E, Math.min(60, hy(q.x - u.pos.x, q.z - u.pos.z) * 1.1)) ? K.FOG : 0; c += q.f; if (W.has(m) && W.get(m).c <= c) continue; if (step1(g, D, a, b, e)) W.set(m, { c: c, q: q }); }      // (still in the smoke when it gets there: rather another one)
      });
      if (!W.size) { why = 'no corner of ' + F.length; break; } src = []; W.forEach(function (o, m) { src.push([m % GRID, (m / GRID) | 0, o.c]); });
      field(g, src, lit, gx, gz, R + 20, 4500, mine[1] * GRID + mine[0]); C = trail(g, mine[0], mine[1]); if (!C) { why = 'no way to ' + W.size; break; } why = 'nine tries';
      f = C[C.length - 1]; o = W.get(f); if (!o) { C = null; break; } o = o.q; y = g.terrain.heightAt(o.x, o.z) + gunY(u);
      if (n < 5 && !hidden(g, L, C, lit)) { C = null; continue; }
      if (C.length < 12 && fogs(g, o.x, y, o.z, E, 15)) { blind.add(o.i); count(g, 'fogcorner'); C = null; continue; }
      if (!sees(g, o.x, y, o.z, [spot(g, E.x, E.z, 0.55)], 1)) { blind.add(o.i); h.bad.push({ x: o.x, z: o.z, t: now, r: 0.5 }); count(g, 'blindcorner'); C = null; continue; }
      break;
    }
    if (!C) { noFl(s, E, now); note(g, u, 'no' + k, why + ', rays ' + rays + ', blind ' + blind.size + ', bad ' + h.bad.length); return null; }
    var X = gaps(g, u, h, C, lit); if (!X) { noFl(s, E, now); note(g, u, 'through its line', k); return null; }
    m = part(g, u, s, h, k, 'go', { x: o.x, z: o.z }, { x: cx(f), z: cz(f) }); m.cells = C.length; m.leg = [f, o.i];
    note(g, u, k, [C.length, Math.round(o.x), Math.round(o.z), Math.round(m.wc.x), Math.round(m.wc.z), facet(E, o.x, o.z)]);
    if (g._tkArr) g._tkArr.push([Math.round(now), u.id, k, E.id, C.length, Math.round(hy(o.x - E.x, o.z - E.z)), facet(E, o.x, o.z), Math.round(m.wc.x), Math.round(m.wc.z)]);
    lay(g, u, s, C, X, lit); return m;
  }
  /** WHERE THAT WAY LEADS THROUGH ITS LINE once the vehicle is out of it: [[last cell out of it, cells in it, seconds at a run]...]; null when one of them takes too long.
   *  Under smoke it is no gap. */
  function gaps(g, u, h, C, lit) {
    var G = ground(g), E = h.E, X = [], i, c, q = null, fogT = h.smT + 55 - g.time;                  // (a cloud stands for a minute and a quarter)
    for (i = 0; i < C.length && lit[C[i]]; i++) ;
    for (; i < C.length; i++) {
      c = C[i]; if (!lit[c] || (i * 1.2 < fogT && smoked(g, cx(c), g.terrain.heightAt(cx(c), cz(c)) + 0.5, cz(c), E))) { q = null; continue; }
      if (!q) X.push(q = [i - 1, 0, 0.8]); q[1]++; q[2] += 0.055 * (10 + (G ? G(c % GRID, (c / GRID) | 0) : 0)); if (q[2] > K.GAP) return null;
    }
    return X;
  }
  /** On that way, as far as the first gap. */
  function lay(g, u, s, C, X, lit) { var r = s.r; r.C = C; r.cut = X; r.dash = 0; onward(g, u, s, points(g, u, X.length ? C.slice(0, X[0][0] + 1) : C, lit)); }
  function part(g, u, s, h, k, st, fc, wc) {
    var E = h.E, rr = { k: k, h: h, t: g.time, st: st, fc: fc, wc: wc, ex: E.x, ez: E.z, ef: E.f, at: g.time, tries: 0, cells: 0, leg: null };
    s.r = rr; h.m.push({ u: u, s: s, r: rr }); s.go = 0; s.back = 0; s.bad.length = 0; return rr;
  }
  /** Once it is on its way it drives: by the back streets, or across the one he looks down. Round a corner at its ordinary pace, or it swings into the wall. */
  function pace(u) { var p = u.path[u.pathIdx || 0], x, z; if (!p) return; x = p.x - u.pos.x; z = p.z - u.pos.z; u.moveMode = hy(x, z) > 3.5 && Math.abs(angDiff(Math.atan2(x, z), u.face)) < 0.3 ? 'fast' : 'normal'; }
  function noFl(s, E, now) { s.noF = now; s.noX = E.x; s.noZ = E.z; }
  function onward(g, u, s, P) {
    if (!P.length) { stand(g, u, s); return; }
    freeHand(u); take(g, u, P); s.way = P; s.wi = 0; s.reN = 0; s.reR = 0; s.pT = g.time; var e = P[P.length - 1]; s.x = e.x; s.z = e.z; u.anchor.set(e.x, 0, e.z); u._commitMove(12); u.state = 'advance'; u.explicit = false; u._aiLeg = true; u.moveMode = 'normal';
  }
  /** Again from where it stands to its corner. */
  function again(g, L, u, s) {
    var r = s.r, lit = litBy(g, L), a = worldToCell(u.pos.x), b = worldToCell(u.pos.z), c = worldToCell(r.wc.x), d = worldToCell(r.wc.z), C;
    if (g._tkFld === g.time) { s.pT = g.time - 0.7; r.tries--; return true; } g._tkFld = g.time;
    field(g, [[c, d, 0]], lit, (a + c) >> 1, (b + d) >> 1, (Math.max(Math.abs(a - c), Math.abs(b - d)) >> 1) + 45, 5000, b * GRID + a); C = trail(g, a, b); if (!C) return false;
    var X = lit ? gaps(g, u, r.h, C, lit) : []; if (!X) return false; lay(g, u, s, C, X, lit); return true;
  }
  /** One vehicle's part in it, twice a second. */
  function duel(g, L, S, u, s, h) {
    var now = g.time, E = h.E, r = s.r, x = u.pos.x, z = u.pos.z, on, p, left, d, a; members(h, now);
    if (r && r.h !== h) { quit(g, u, s); r = null; }
    if (!r) {
      if (u.immobilized) return;
      // caught before its gun: the first round is white phosphorus, at it, if the gun lies nearly there already; then out of its line. (So the crews did it from Normandy on.)
      if (able(u, E) && now - E.t < 3 && parts(h, 'flank') < K.PAIR && pierce(u, E, x, z) >= 1.05 && hy(E.u.pos.x - E.x, E.u.pos.z - E.z) < 2.5 && g.hasLOS(u, E.u)) { if (u.path.length) stand(g, u, s); r = part(g, u, s, h, 'flank', 'fight', { x: x, z: z }, { x: x, z: z }); r.seen = now; note(g, u, 'has it from here'); return; }
      if (now - E.t < 6 && hy(E.x - x, E.z - z) < 110 && Math.abs(angDiff(Math.atan2(E.x - x, E.z - z), u.face + (u.gunYaw || 0))) < 0.6 && pierce(u, E, x, z) < 1 && smoke(g, L, h, u, true)) { if (u.path.length) stand(g, u, s); s.enT = null; return; }
      enlist(g, L, S, u, s, h); return;
    }
    r.t = now;
    claim(g, u, s.x, s.z, r.st === 'go' || r.st === 'out');
    // has it a line to it, where it was last seen? One that looks there and finds nothing: it has gone
    var fog, there = hy(E.u.pos.x - E.x, E.u.pos.z - E.z) < 2.5;
    on = u._shellT === E.u || sees(g, x, u.pos.y + gunY(u), z, [spot(g, E.x, E.z, 0.55)], 1) > 0; fog = on && u._shellT !== E.u && (there ? !g.hasLOS(u, E.u) : smoked(g, x, u.pos.y + 0.5, z, E)); r.on = on && !fog;
    if (r.on && there && hy(E.x - x, E.z - z) < 75) { h.eye = { t: now, x: E.u.pos.x, z: E.u.pos.z, f: E.u.face }; E.t = now; E.x = h.eye.x; E.z = h.eye.z; E.f = h.eye.f; }      // it looks there, and there it stands
    if (r.on && now - E.t > 3 && !there && hy(E.x - x, E.z - z) < 75) { h.gone = now; note(g, u, 'gone'); quit(g, u, s); return; }
    var off = hy(E.x - r.ex, E.z - r.ez), round = Math.abs(angDiff(E.f, r.ef)), cuts = r.on && now - E.t < 3 && pierce(u, E, x, z) >= 1;
    if (r.st === 'go') {
      for (var j = u.pathIdx || 0, e = u.pos, l = 0; j < u.path.length; j++) { l += hy(u.path[j].x - e.x, u.path[j].z - e.z); e = u.path[j]; } if (r.cut && r.cut.length) l += (r.C.length - r.cut[0][0]) * TILE; r.left = l;
      if (r.dash > now && u.path.length && u.path === s.way) { u._commitMove(12); pace(u); return; }       // across, whatever it sees
      if (cuts) { stand(g, u, s); r.st = 'fight'; r.at = r.seen = now; r.fc = { x: x, z: z }; note(g, u, 'has it'); return; }                 // it has it from where it is
      if (r.halt ? now - r.halt < 4 : u._shellT && u._shellT !== E.u && u._shellT.alive && !u._shellT.crewBailed && (u._shellT.def.vehicle || u._shellT.def.kind === 'atgun') && !(r.halt = now)) { if (u.path.length) stand(g, u, s); return; }      // something else that kills tanks, in sight: first that
      if (off > 3 && g._tkFld !== now) {
        p = litBy(g, L); a = !p || p[worldToCell(r.wc.z) * GRID + worldToCell(r.wc.x)]; d = hy(r.fc.x - E.x, r.fc.z - E.z);
        if (!a && d >= K.HUNT_LO && sees(g, r.fc.x, g.terrain.heightAt(r.fc.x, r.fc.z) + gunY(u), r.fc.z, [spot(g, E.x, E.z, 0.55)], 1)) {      // it has moved, and that corner looks at it all the same
          r.ex = E.x; r.ez = E.z; if (crosses(u, p) && (!again(g, L, u, s) || crosses(u, p))) { g._tkFld = null; anew(g, L, S, u, s, h, 'way shut'); return; }
        } else if ((a || now - r.at > K.HOLD_S || crosses(u, p)) && anew(g, L, S, u, s, h, 'moved', [Math.round(off * 10) / 10, Math.round(round * 57)])) return;      // another corner; but not another one every time it stirs
      }
      if (r.cut && r.cut.length && (e = r.C[r.cut[0][0]], hy(x - cx(e), z - cz(e)) < (u.path.length ? 0.35 : 1.2))) { stand(g, u, s); r.st = 'edge'; r.at = now; return; }
      if (hy(x - r.wc.x, z - r.wc.z) < (u.path.length ? 0.35 : 1.2)) { stand(g, u, s); r.st = 'wait'; r.at = now; note(g, u, r.st); return; }
      if (u.path.length && u.path === s.way) { u._commitMove(12); pace(u); return; }
      if (now - s.pT < 1) return;
      if (++r.tries > 5 || !again(g, L, u, s)) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); quit(g, u, s); note(g, u, 'nowayround', r.tries); }
      return;
    }
    // at the edge of a gap it looks through: across in one dash when its gun is away for as long as that takes
    if (r.st === 'edge') {
      e = r.cut[0]; r.left = (r.C.length - e[0]) * TILE; p = litBy(g, L); for (l = 0, j = 1; j <= e[1]; j++) if (p && p[r.C[e[0] + j]]) l++;
      a = r.C[e[0] + ((e[1] + 1) >> 1)]; d = due(E.u, u, cx(a), cz(a)); peek(g, h, u, cx(a), cz(a));
      if (!l || d > e[2] || smoked(g, cx(a), g.terrain.heightAt(cx(a), cz(a)) + 0.5, cz(a), E)) {
        r.cut.shift(); r.st = 'go'; r.dash = now + e[2]; note(g, u, 'across', [l, Math.round(d * 10) / 10]);
        onward(g, u, s, points(g, u, r.C.slice(e[0], r.cut.length ? r.cut[0][0] + 1 : r.C.length), p)); u._commitMove(12); pace(u);
        return;
      }
      if (now - r.at > K.WAIT_S && g._tkFld !== now) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); anew(g, L, S, u, s, h, 'cannot cross'); }
      return;
    }
    if (r.st === 'wait') {
      if (cuts) { r.st = 'fight'; r.at = r.seen = now; note(g, u, 'has it'); return; }              // it has come into its line by itself
      var see = peek(g, h, u, r.fc.x, r.fc.z); if (see) r.eye = now; off = hy(E.x - r.ex, E.z - r.ez); u._tkAim = { x: E.x, z: E.z, t: now };
      if (!see && !there && sees(g, r.fc.x, g.terrain.heightAt(r.fc.x, r.fc.z) + 0.45, r.fc.z, [spot(g, E.x, E.z, 0.55)], 1) && !smoked(g, r.fc.x, g.terrain.heightAt(r.fc.x, r.fc.z) + 0.45, r.fc.z, E)) { h.gone = now; note(g, u, 'gone'); quit(g, u, s); return; }      // it is not where it was last seen
      if (!see) {
        if (r.k === 'guard' && smoke(g, L, h, u)) return;
        if (off > 3 && now - Math.max(r.at, r.eye || 0) > K.HOLD_S) { anew(g, L, S, u, s, h, 'moved off', Math.round(off)); return; }
        if (there && fogs(g, r.fc.x, g.terrain.heightAt(r.fc.x, r.fc.z) + gunY(u), r.fc.z, E, 0)) { if (now - (r.fogT || (r.fogT = r.at)) < 6 || g._tkFld === now || !fogs(g, r.fc.x, g.terrain.heightAt(r.fc.x, r.fc.z) + gunY(u), r.fc.z, E, 12)) return; r.fogT = now; anew(g, L, S, u, s, h, 'smoke here'); return; }      // (it stands, and clears before long)
        if (now - Math.max(r.at, r.eye || 0, r.fogT || 0) > K.TURN_S && g._tkFld !== now) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); anew(g, L, S, u, s, h, 'sees nothing of it'); }
        return;
      }
      r.ex = E.x; r.ez = E.z; d = hy(r.fc.x - E.x, r.fc.z - E.z); a = Math.atan2(r.fc.x - E.x, r.fc.z - E.z);
      if (inLine(g, E, x, u.pos.y + 0.45, z)) { anew(g, L, S, u, s, h, 'it sees this corner'); return; }
      if (goes(u, E, facet(E, r.fc.x, r.fc.z), d) < 1.02) { if (now - r.at > K.TURN_S && g._tkFld !== now) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); anew(g, L, S, u, s, h, 'shows its front'); } return; }      // it has its front to this corner: it will not for long
      if (laid(u, r.fc, E)) u._layGun(E.u);                                                           // the gunner has it from the commander: laid before he has a line
      if (due(E.u, u, r.fc.x, r.fc.z) < K.DASH && !(h.goT != null && now - h.goT < 2)) { if (now - (r.eT == null ? (r.eT = now) : r.eT) > K.TURN_S && g._tkFld !== now) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); anew(g, L, S, u, s, h, 'it waits for us here'); } return; }      // not out before its muzzle, unless another has just drawn it
      r.eT = now;
      if (u.cd > 0.4 || u.aimT > 0.4 || !laid(u, r.fc, E)) return;                                    // loaded, and the gun laid
      p = r.k === 'flank' ? h.m.filter(function (m) { return m.u !== u && m.r.k === 'flank'; })[0] : null; left = p && p.r.st === 'go' ? p.r.left || 0 : 0;
      if (p && p.r.st === 'go' && left < 20 && now - r.at < K.WAIT_S) return;                         // the other is nearly there: the two come out together
      h.goT = now; r.st = 'out'; r.at = now; onward(g, u, s, points(g, u, r.leg, null)); note(g, u, 'out', [Math.round(d), facet(E, r.fc.x, r.fc.z)]); return;
    }
    if (r.st === 'out') {
      u._tkAim = { x: E.x, z: E.z, t: now };
      if (cuts || (!u.path.length && now - r.at > 0.6) || now - r.at > 10) { stand(g, u, s); r.st = 'fight'; r.at = r.seen = now; } else if (u.path !== s.way && u.path.length) onward(g, u, s, points(g, u, r.leg, null));
      return;
    }
    if (r.st === 'fight') {
      if (g._tkTr && !(r.trT > now - 1)) { r.trT = now; p = hy(E.u.pos.x - x, E.u.pos.z - z); g._tkTr.push([Math.round(now * 10) / 10, u.id, '  gun', Math.round(p), on ? 1 : 0, [fog ? 'smoke' : '', u._shellT === E.u ? 'on it' : u._shellT ? 'on ' + (u._shellT.type || '?') : 'on nothing', 'cd ' + Math.round(u.cd * 10) / 10, 'off ' + Math.round(Math.abs(angDiff(Math.atan2(E.x - x, E.z - z), bore(u))) * 57), 'aim ' + Math.round((u.aimT || 0) * 10) / 10, facet({ x: E.u.pos.x, z: E.u.pos.z, f: E.u.face }, x, z), g.hasLOS(u, E.u) ? 'los' : 'no los', u._friendlyInLine(E.u.pos.x, E.u.pos.z, 3.8) ? 'OURS IN LINE' : '', 'ours ' + Math.round(g.units.reduce(function (a, m) { return m.alive && m.team === u.team && m !== u ? Math.min(a, hy(m.pos.x - E.u.pos.x, m.pos.z - E.u.pos.z)) : a; }, 99) * 10) / 10, (g._tkN['held shot:near'] || 0) + '/' + (g._tkN['held shot:through'] || 0) + '/' + (g._tkN['held shot:short'] || 0)].join(', ')]); }
      if (r.on) r.seen = now; else u._tkAim = { x: E.x, z: E.z, t: now };
      if (r.on && now - E.t < 2 && pierce(u, E, x, z) < 1) { note(g, u, 'turned'); return back(g, L, u, s, 'turned'); }
      if (fog && now - r.at > 4) return back(g, L, u, s, 'smoke');
      if (r.on && u.cd > 0.8 && u.cd + 0.5 > due(E.u, u, x, z) && u._lastShotT > r.at - 1) return back(g, L, u, s, 'its gun comes round');      // another round before it is laid on us, if there is time for it; else loaded again behind the corner
      if (now - r.at > 7 && !(u._lastShotT > r.at - 1)) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); return back(g, L, u, s, 'no shot'); }      // our own men are in the way
      if (now - r.seen > 5) { h.bad.push({ x: r.fc.x, z: r.fc.z, t: now }); return back(g, L, u, s, 'nothing'); }
      if (u.hp < u.maxHp * K.HURT && now - Math.max(u._hitT || -99, u._attackedT || -99) < 3 && u.cd > 1.5) return back(g, L, u, s, 'hurt');
      return;
    }
    if (r.st === 'back') { u._tkAim = { x: E.x, z: E.z, t: now }; if (!u.path.length || now - r.at > 9) { if (!r.no && r.leg && hy(x - r.wc.x, z - r.wc.z) < 1.2) { stand(g, u, s); r.st = 'wait'; r.at = r.eye = now; } else { quit(g, u, s); s.enT = now - 2; } } return; }      // loaded again behind its corner
  }
  /** Back round its corner, front to the enemy, and another try from somewhere else. */
  function laid(u, at, E) { var w = Math.atan2(E.x - at.x, E.z - at.z); return Math.abs(angDiff(w, bore(u))) < 0.25 || u.turretJammed; }
  function back(g, L, u, s, why) {
    var r = s.r; r.no = why !== 'turned' && why !== 'its gun comes round'; if (r.wc && hy(u.pos.x - r.wc.x, u.pos.z - r.wc.z) > 0.8 && hy(u.pos.x - r.wc.x, u.pos.z - r.wc.z) < 12) { r.st = 'back'; r.at = g.time; onward(g, u, s, [{ x: r.wc.x, z: r.wc.z }]); claim(g, u, r.wc.x, r.wc.z, false); }
    else { quit(g, u, s); s.enT = g.time - 2; }
    note(g, u, 'back:' + why);
  }
  /** Will smoke lie on that line in `ahead` seconds? The clouds that stand now, so much older (`SmokeCloud`). */
  function fogs(g, x, y, z, E, ahead) {
    var C = g.smoke && g.smoke.clouds, sum = 0, dx = E.x - x, dz = E.z - z, L2 = dx * dx + dz * dz || 1, A, B, i, c, s, f; if (!C) return smoked(g, x, y, z, E);
    A = { x: x, y: y, z: z }; B = { x: E.x, y: g.terrain.heightAt(E.x, E.z) + 0.5, z: E.z };
    for (i = 0; i < C.length; i++) {
      c = C[i]; if (c.age + ahead >= c.life) continue;
      s = Object.create(Object.getPrototypeOf(c)); s.startRadius = c.startRadius; s.maxRadius = c.maxRadius; s.buildTime = c.buildTime; s.life = c.life; s.spread = c.spread; s.hold = c.hold; s.age = c.age + ahead;
      s.center = c.drift ? { x: c.center.x + c.drift.x * ahead, y: c.center.y, z: c.center.z + c.drift.z * ahead } : c.center;
      f = cl(((s.center.x - x) * dx + (s.center.z - z) * dz) / L2, 0, 1); if (hy(x + dx * f - s.center.x, z + dz * f - s.center.z) > s.radiusNow()) continue;
      sum += s.opticalNow() * s.segmentInsideLength(A, B); if (sum > smokeBlock()) return true;
    }
    return false;
  }
  function smoked(g, x, y, z, E) { return !!(g.smoke && g.smoke.occlusion && g.smoke.occlusion({ x: x, y: y, z: z }, { x: E.x, y: g.terrain.heightAt(E.x, E.z) + 0.5, z: E.z }) > smokeBlock()); }
  /** Those of ours that stand in its line within three hundred metres: how many, and round what point. */
  function inIts(g, L, h, T) {
    var o = { n: 0, x: 0, z: 0, hit: 0 }, lit = litBy(g, L); if (!lit) return o;
    g.units.forEach(function (u) { if (u.alive && u.team === T && !u.downed && !u.embarkedIn && hy(u.pos.x - h.E.x, u.pos.z - h.E.z) < 75 && lit[worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x)]) { o.n++; o.x += u.pos.x; o.z += u.pos.z; if (u._lastHitBy === h.E.u && g.time - (u._attackedT == null ? -99 : u._attackedT) < 8) o.hit++; } });
    if (o.n) { o.x /= o.n; o.z /= o.n; } return o;
  }
  /** SMOKE ACROSS ITS STREET, so that it sees nothing of the men in it: a bomb from the thrower on the turret, over their heads or over the roofs; a shell of white
   *  phosphorus when that does not reach, never where it may burst among our own. As near to it as may be, but not into the line of those who are at their corner.
   *  Again when it thins. True while the gun is at it. `quick`: only what can be done from here in a second. */
  function smoke(g, L, h, u, quick) {
    var now = g.time, so, i, p, d, a, lt, Q, M, E = h.E, w;
    if (u.turretJammed || !(u.smokeAmmo > 0) || !g.smoke || h.smN >= K.SMOKES || now - h.smT < K.SMOKE_S || !(lt = litBy(g, L)) || !(M = inIts(g, L, h, u.team)).n) return false;
    if (h.smN && !M.hit) return false;                                                             // it is blind for a minute, and so are we: a second time only for men it is shooting at
    a = Math.atan2(M.x - E.x, M.z - E.z);
    for (w = 0; w < 5; w++) {
      i = [15, 19, 11, 7, 3][w]; p = { x: E.x + Math.sin(a) * i, z: E.z + Math.cos(a) * i }; d = hy(p.x - u.pos.x, p.z - u.pos.z); if (d > K.THROW || d < K.THROW_LO || hy(M.x - E.x, M.z - E.z) < i + 3 || veils(h, p, u)) continue;
      d = Math.abs(angDiff(Math.atan2(p.x - u.pos.x, p.z - u.pos.z), u.face + (u.gunYaw || 0))); if (quick && d > 0.6) return false;
      u._tkAim = { x: p.x, z: p.z, t: now }; if (d > 0.2) return true;
      u.smokeAmmo -= 1; u._aiSmokeT = now; g.projectiles.fireSmoke(u, p.x, p.z); h.smT = now; h.smN++; note(g, u, 'smoke', [Math.round(p.x), Math.round(p.z), i]); return true;
    }
    if (u.def.rail || (quick && u.cd > 1.5)) return false;
    so = u._shellOpts('wp'); p = spot(g, E.x, E.z, 0.5); p.d = 0; Q = [p].concat(itsStreet(g, L, h, lt));
    for (i = 0; i < Q.length; i++) {
      p = Q[i]; if (p.d > 26 || !sees(g, u.pos.x, u.pos.y + gunY(u), u.pos.z, [p], 1)) continue;
      if (close(g, u, p.x, p.z, so.aoe + 0.6, 0) || veils(h, p, u)) continue;
      u._tkAim = { x: p.x, z: p.z, t: now }; u._tkWP = now;                                         // (the page's own round at its front plate waits: `hold`)
      if ((u.cd > 0 && !(u._tkRdy != null && now - u._tkRdy < 0.6)) || !u._bearsOn(p.x, p.z)) return true;
      if (!u._gunClearTo(p.x, p.y, p.z) || block(g, u, p.x, p.y, p.z, so.aoe) || !u._spendShell('wp')) continue;
      g.projectiles.fireShell(u, p.x, p.z, { dmg: so.dmg, aoe: so.aoe, wp: so.wp, pen: so.pen, mv: so.mv, exactY: p.y });
      g.effects.muzzleFlash(u._gunPos(), 1.4); g.sfx.cannon(u.pos, u.def.dmg > 110, u.def); u.recoilT = 0.35; u.attackPlayT = 0.4; u._reloadCue = 0.5; u._lastShotT = now; u.cd = u.def.atkTime * rand(0.9, 1.1);
      h.smT = now; h.smN++; note(g, u, 'smoke', [Math.round(p.x), Math.round(p.z), -p.d]); return true;
    }
    return false;
  }
  /** Would smoke there stand between it and those who are at their corner, or will be before it thins? */
  function veils(h, p, but) {
    return h.m.some(function (m) {
      if (m.u === but || ((m.r.st === 'go' || m.r.st === 'edge') && m.r.left > 60)) return false;
      var E = h.E, ax = m.r.fc.x, az = m.r.fc.z, dx = E.x - ax, dz = E.z - az, f = cl(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return hy(ax + dx * f - p.x, az + dz * f - p.z) < K.CLOUD + 4;                                // (it drifts, and it stands for more than a minute)
    });
  }
  /** Does the way before it lead into the line of his armour? (Out of it, from where it stands, it may.) */
  function crosses(u, lit) {
    var P = u.path, x = u.pos.x, z = u.pos.z, out = !lit[worldToCell(z) * GRID + worldToCell(x)], i, j, n, dx, dz, a, b;
    for (i = u.pathIdx || 0; i < P.length; i++) {
      dx = P[i].x - x; dz = P[i].z - z; n = Math.ceil(hy(dx, dz) / 0.7);
      for (j = 1; j <= n; j++) { a = worldToCell(x + dx * j / n); b = worldToCell(z + dz * j / n); if (!inGrid(a, b)) continue; if (!lit[b * GRID + a]) out = true; else if (out) return true; }
      x = P[i].x; z = P[i].z;
    }
    return false;
  }
  /** The nearest street out of its line with the whole hull, by clean street. */
  function shade(g, L, u, s) {
    var lit = litBy(g, L), D = dear(g), a = worldToCell(u.pos.x), b = worldToCell(u.pos.z), R = 16, bc = 1e9, bi = -1, x, z, i, k, c, C;
    if (!lit || g._tkFld === g.time) return false; g._tkFld = g.time;
    field(g, [[a, b, 0]], null, a, b, R, 420);
    for (z = b - R; z <= b + R; z++) for (x = a - R; x <= a + R; x++) {
      if (!inGrid(x, z)) continue; i = z * GRID + x; if (CST[i] !== cstamp || lit[i] || D(x, z) < 0) continue;
      c = CO[i]; for (k = 0; k < 4; k++) if (inGrid(x + N8[k][0], z + N8[k][1]) && lit[(z + N8[k][1]) * GRID + x + N8[k][0]]) c += 6;
      g.squads.forEach(function (o) { var q = o._tk122; if (q && q.on) q.v.forEach(function (w, v) { if (v !== u && v.alive && hy((w.go || w.r ? w.x : v.pos.x) - cellCenter(x), (w.go || w.r ? w.z : v.pos.z) - cellCenter(z)) < 2) c += 60; }); });
      if (c < bc) { bc = c; bi = i; }
    }
    if (bi < 0) return false;
    C = trail(g, bi % GRID, (bi / GRID) | 0); if (!C) return false; C.reverse();
    onward(g, u, s, points(g, u, C, null)); claim(g, u, s.x, s.z, false); return true;
  }

  /** ROUND AND ROUND ITS NEXT POINT. A hull with that point off its side turns towards it and creeps on meanwhile (`_updateMove`): a circle of a metre and a half or two, and the page takes
   *  a point for reached within sixty centimetres (`tight`), or a metre and twenty (the last one). So it went round it for minutes: at Arnhem half to nine tenths of all the time the tanks had a
   *  way, 190 to 970 s a battle; with this module off, in Cologne at company size, 8,670 of 22,040 s. Five seconds with the same point within four metres of it and off its side: it is there. */
  function round(g, u, s) {
    var P = u.path, i = u.pathIdx || 0, w = P && P.length ? P[i] : null, now = g.time, dx, dz;
    if (w) { dx = w.x - u.pos.x; dz = w.z - u.pos.z; }
    if (!w || hy(dx, dz) > K.CIRCLE || Math.abs(angDiff(Math.atan2(dx, dz) + (u._reversing ? Math.PI : 0), u.face)) < 0.8) { if (!w || s.rdW !== w || hy(dx, dz) > K.CIRCLE) s.rdT = null; return; }
    if (s.rdT == null || s.rdW !== w || now < s.rdT) { s.rdT = now; s.rdW = w; return; }
    if (now - s.rdT < K.CIRCLE_S) return;
    w.x = u.pos.x; w.z = u.pos.z; s.rdT = null; count(g, 'round its point');                          // (the page takes it for reached at its next step, and does what it does then)
  }
  /** One vehicle's second. Returns what it needs: null, or what a place must have ('line': a line to what the section is about; 'up':
   *  to be with its infantry). */
  function step(g, L, q, S, u, s, hunted) {
    var now = g.time, A = q.A, d, p, lt;
    claim(g, u, s.go ? s.x : u.pos.x, s.go ? s.z : u.pos.z, s.go && !s.back);                        // it drives nose first by the streets; out of a tank's line it backs with its front to him
    if (u.immobilized && (s.go || !s.at)) stand(g, u, s);
    if (s.go) {
      var e = u._shellT;
      if (e && e.alive && !e.crewBailed && !s.back && (e.def.kind === 'atgun' || (e.def.vehicle && pierce(u, { u: e, x: e.pos.x, z: e.pos.z, f: e.face }, u.pos.x, u.pos.z) >= 1))) {      // a gun, or armour it can hurt from here, in sight: it stops and fights
        if (u.path.length) { u.path = []; u._releaseMove(); u.hold = true; count(g, 'halt'); }
        s.halt = now; return null;
      }
      if (s.halt && now - s.halt < 4) return null;
      d = hy(u.pos.x - s.x, u.pos.z - s.z);
      var on = !s.back && u.path.length ? glimpse(g, L, q, S, u, s, A) : 0;
      if (on || (!u.path.length && d < 4.5)) { if (g._tkArr) g._tkArr.push([Math.round(now), u.id, s.jk, A.key, s.jn, on || sees(g, u.pos.x, u.pos.y + gunY(u), u.pos.z, near(g, A, u.pos.x, u.pos.z), 4), Math.round(d * 10) / 10, Math.round(now - s.go)]); stand(g, u, s); s.fit = true; count(g, on && d > 2.2 ? 'early' : 'there'); }
      else if (now - s.go > 60 + s.len * 2) { s.bad.push({ x: s.x, z: s.z, t: now }); stand(g, u, s); count(g, 'late'); }
      else if (u.path.length) {
        if (u.path !== s.way) { s.way = u.path; if (rough(g, u)) { route(g, u, s.x, s.z); s.way = u.path; } }      // sent round by the game's own way-finder (it stood for a moment): by the streets again
        if (!s.back && now - (s.crT == null ? -9 : s.crT) >= 1 && (s.crT = now, lt = litBy(g, L)) && crosses(u, lt)) {      // his tank has turned up beside its way
          route(g, u, s.x, s.z); s.way = u.path;
          if (!u.path.length || crosses(u, lt)) { s.bad.push({ x: s.x, z: s.z, t: now }); stand(g, u, s); s.shut = now; count(g, 'stopped before its line'); return null; }
          count(g, 'round its line');
        }
        u._commitMove(12); return null;
      }
      else {
        if (now - s.pT < 1) return null;
        if (++s.tries <= 8 && drive(g, u, s, s.x, s.z)) return null;
        if (s.tries < 4) return null;
        s.bad.push({ x: s.x, z: s.z, t: now }); stand(g, u, s); count(g, 'noway');
      }
    }
    if (!s.at) stand(g, u, s);
    if (!u.hold && !u.path.length) { u.hold = true; u.anchor.copy(u.pos); }
    if (u.immobilized) { s.back = 0; return look1(g, u, s, A, S), null; }
    // in the line of a tank it cannot hurt from here: out of it, then round to where it can
    if (now - (s.menT == null ? -9 : s.menT) >= 2) { s.menT = now; s.men = menace(g, L, u); }
    if (s.men && !s.back && now - (s.backT == null ? -99 : s.backT) > 15) {
      s.back = now; if (shade(g, L, u, s)) { s.go = s.back; s.backT = now; s.backS = 8; s.len = 10; s.tries = 0; s.halt = 0; s.fit = false; count(g, 'shade'); return null; }
      p = u._hideFrom(s.men.u, 18); s.backT = now;
      if (p && go(g, u, s, p.x, p.z)) { s.backS = 8; count(g, 'hide'); return null; }
      s.back = 0;
    }
    // hurt, by something that can kill it: out of its sight, and somewhere else afterwards
    var th = u.hp < u.maxHp * K.HURT && now - Math.max(u._hitT || -99, u._attackedT || -99) < 6 && now - (s.backT || -99) > 45 ? u._threatDir() : null;
    if (th && (th.unit.def.vehicle || th.unit.def.kind === 'atgun' || th.unit.def.kind === 'rocket')) {
      p = u._hideFrom(th.unit, 18); s.backT = now;
      if (p) { s.bad.push({ x: u.pos.x, z: u.pos.z, t: now }); s.back = now; if (go(g, u, s, p.x, p.z)) { s.backS = 25; count(g, 'back'); return null; } s.back = 0; }
    }
    var al = !s.back && !A.E && !s.r ? alone(g, L, u) : 0; if (al) { if (s.alT == null || now < s.alT) s.alT = now; } else s.alT = null;
    if (s.alT != null && now - s.alT > (al === 2 ? 1.5 : K.ALONE_S) && now - (s.homeT == null ? -99 : s.homeT) > 20) {
      s.homeT = now; s.back = now; s.bad.push({ x: u.pos.x, z: u.pos.z, t: now });
      if (home(g, L, u, s)) { s.go = now; s.backT = now; s.backS = 3; s.len = 24; s.tries = 0; s.halt = 0; s.fit = false; s.alT = null; count(g, 'back to the infantry'); return null; }
      s.back = 0;
    }
    if (s.back && now - s.back < s.backS) return null;
    s.back = 0;
    look1(g, u, s, A, S);
    if (s.fit && !s.see && s.at === now && s.jk === A.key && A.key !== 'street') { s.bad.push({ x: u.pos.x, z: u.pos.z, t: now }); count(g, 'wrong'); }      // it had been worked out for this place, and it is not so
    var k = u._tk122, rf = u._tkRef; if (s.see && A.H && rf && rf.id === A.H.id && rf.n >= K.REFUSED) { u._tkRef = null; s.bad.push({ x: u.pos.x, z: u.pos.z, t: now }); s.see = 0; s.seeT = now; count(g, 'moved on'); return 'line'; }      // it sees the house and may not shell it from here: our men are too near the line
    if (!s.see && s.oH && rf && rf.id === s.oH.id && rf.n >= K.REFUSED) { u._tkRef = null; (s.noO || (s.noO = {}))[s.oH.id] = now + K.NOLINE; s.oH = null; s.oT = -9; count(g, 'not that one either'); }
    if (s.see && (A.H || A.E)) return null;
    if (!A.E && k && over(g, k.H)) return null;                                                      // its machine guns have the windows over our men's heads
    if (hunted) return null;                                                                          // his tank is the business of those who have a part in it (`duel`); the others keep out of its line
    if (A.E) return able(u, A.E) && (now - s.at >= 3 || !s.fit) ? 'line' : null;                       // (or it is not this gun's business)
    // IT STAYS WHERE IT SEES ANYTHING OF THE FIGHT: a house he holds, the street its infantry goes into, the leading man himself. A house it has no
    // line to is left for a minute to those of its section that have. (On Cologne every new house sent every tank through the streets: a hundred and
    // twenty drives in half an hour, and one Panther met them one after another.)
    var stood = s.fit || s.stay ? now - s.at : 99, eye = now - s.eyeT; s.stay = true;
    if (now - s.lineT > K.DULL && stood >= K.BLIND) return A.H ? 'line' : 'up';                        // the leading man alone is not enough for ever: something it can shoot at, or the street before him
    if (A.H) return stood >= (eye < 5 ? K.STAY : K.BLIND) ? 'line' : null;
    if (hy(u.pos.x - S.fx, u.pos.z - S.fz) > K.UP) return stood >= K.STREET ? 'up' : null;
    return !s.see && eye > K.BLIND && stood >= K.BLIND ? 'up' : null;
  }
  /** On its way it already has what it was sent for: a window or two of the house from the street it drives along, or the plate it can go
   *  through. Then this is the place, if it is a place at all (behind the leading men, off the other houses he holds, clear of the others). */
  function glimpse(g, L, q, S, u, s, A) {
    var x = u.pos.x, z = u.pos.z, d = hy(x - s.x, z - s.z), T = A.H || A.E, a, fd, n;
    if (!T || (A.E && pierce(u, A.E, x, z) < 1)) return 0;
    if (d > 2.2) {
      a = hy(x - A.x, z - A.z) - A.rad; fd = hy(S.fx - A.x, S.fz - A.z) - A.rad;
      if (a < (A.E ? K.ARM_LO * 0.6 : K.STANDOFF * 0.7) || a > (A.E ? K.ARM_HI : Math.max(K.MOST, fd + K.BACK + 20)) || (a < fd + K.BACK && !(A.H && among(riflemen(L), x, z, a, fd))) || !street(g, worldToCell(x), worldToCell(z))) return 0;
      for (var i = 0; i < s.bad.length; i++) if (hy(s.bad[i].x - x, s.bad[i].z - z) < 4) return 0;
      var no = false, fr = fearBy(g, L), fc = worldToCell(z) * GRID + worldToCell(x); if (fr && (uncleared(fr, fc) || fr.a[fc] >= 40 || (fr.f[fc] && !withUs(riflemen(L), x, z, K.ALONE)))) return 0;
      L.houses.forEach(function (h) { if (h !== A.H && g.time - h.t < K.KNOWN && !h.gone && !h.lift && hy(h.x - x, h.z - z) - h.rad < K.OFF) no = true; });
      q.v.forEach(function (w, v) { if (v !== u && v.alive && hy((w.go ? w.x : v.pos.x) - x, (w.go ? w.z : v.pos.z) - z) < K.APART) no = true; });
      if (no) return 0;
    }
    n = sees(g, x, u.pos.y + gunY(u), z, near(g, A, x, z), 4);
    return n >= (d > 2.2 ? Math.min(2, A.P.length) : 1) ? n : 0;
  }
  /** What it has to have a line to one of, standing at (x, z). */
  function near(g, A, x, z) { return A.H ? fronts(g, A.H, x, z, true) : A.n ? A.P.slice(0, A.n) : A.P; }
  /** What of it does it see from here? Asked every two seconds, and when the section turns to something else. */
  function look1(g, u, s, A, S) {
    var now = g.time;
    if (now - s.seeT >= 2 || s.key !== A.key) { s.seeT = now; s.key = A.key; s.see = A.E && pierce(u, A.E, u.pos.x, u.pos.z) < 1 ? 0 : sees(g, u.pos.x, u.pos.y + gunY(u), u.pos.z, near(g, A, u.pos.x, u.pos.z), 4); }
    var k1 = u._tk122; if (s.see || u._shellT || u._coaxT || (s.oH && !(k1 && k1.H === s.oH && k1.r1 != null && now - k1.r1 > K.SHUT))) s.eyeT = s.lineT = now;
    else if (S.lead && now - (s.ldT == null ? -9 : s.ldT) >= 3) { s.ldT = now; if (sees(g, u.pos.x, u.pos.y + gunY(u), u.pos.z, [spot(g, S.lead.pos.x, S.lead.pos.z, 0.35)], 1)) s.eyeT = now; }      // it covers the leading man
  }

  // ==========================================================================
  // THE SECTION'S SECOND
  // ==========================================================================
  function look(g, rec, t, q) {
    var now = g.time, V = [], i, o, L, S, A, u;
    for (i = 0; i < rec.live.length; i++) { u = rec.live[i]; if (u.def.vehicle && u.def.kind === 'tank' && !u.def.mgOnly) V.push(u); }
    q.v.forEach(function (s, w) { if (V.indexOf(w) < 0) { leave(w); q.v.delete(w); } });
    q.on = false; if (q.job && V.indexOf(q.job.u) < 0) q.job = null;
    if (!V.length || V.length < rec.live.length * 0.5) return;
    if (!(o = orders(g, rec, t))) { if (!q.o || q.o.a || t.kind === 'withdraw' || rec.sq._arr122 || g._defendingSide(V[0].team) || now - q.oT > 20 || !V.some(function (w) { var k = q.v.get(w); return k && k.go; })) return; o = q.o; }      // half-way through the town it does not stop because the commander has another word for it, unless that word is back
    else q.oT = now;
    L = ledger(g, V[0].team); survey(g, L, rec, q); q.F = fight(g, L, rec, q, o); S = q.F ? q.F.S : infantry(g, L, rec, q, o);
    if (!S) return; q.inf = S.sq;
    front(g, L, S);
    if (q.town == null || now - q.townT > 6) { q.townT = now; q.town = Math.max(builtUp(g, S.fx, S.fz), builtUp(g, rec.cx, rec.cz)); }
    if (q.town < K.TOWN) return;
    q.on = true; q.S = S; q.o = o;
    if (q.H) q.was = q.H;
    A = aim(g, L, q, S, rec, V); if (q.A && q.A.key !== A.key) q.job = null;
    if (q.was && q.was.lift) { if (q.liftH !== q.was) { q.liftH = q.was; q.liftS = now; } if (now - q.liftS < 30) q.liftT = now; else q.was = null; } else if (q.was && q.liftH === q.was) q.liftH = null;
    if (g._tkLog && (!q.A || q.A.key !== A.key || now - q.lgT > 30)) { q.lgT = now; g._tkLog.push([Math.round(now), rec.sq.uid, A.key, Math.round(S.fx), Math.round(S.fz), Math.round(rec.cx), Math.round(rec.cz), V.map(function (u) { var w = q.v.get(u); return (w ? (w.go ? 'g' + (w.two ? 2 : '') : w.see ? 's' + w.see : '-') : '?') + (u._tk122 ? 'H' + (u._tk122.H === A.H ? '' : u._tk122.H.id) : ''); }).join(' '), Array.from(L.houses.values()).filter(function (h) { return order(g, L, h) || h.lift; }).map(function (h) { return h.id + ':' + (h.lift ? 'L' : h.o) + '/' + Math.round(now - h.t) + 's/' + Math.round(Math.max(0, hy(S.fx - h.x, S.fz - h.z) - h.rad)) + 'u/' + h.sh; }).join(' '), (q.F ? (now - q.F.H.rush < 3 ? 'R' : 'W') : '-') + S.sq.uid]); }
    q.A = A; var h = A.E && !A.E.mg ? huntOf(L, A.E, now) : null; q.h = h; q.L = L; q.ord = null;
    q.v.forEach(function (s, w) { if (s.r && s.r.h !== h) quit(g, w, s); });                        // (another matter now)
    var moving = 0, blind = 0, need = null, hot = L.arm.length > 0 || (A.H && now - A.H.t < 30);
    q.ord = A.E ? V.slice().sort(function (a, b) { return goes(b, A.E, 'side', 40) - goes(a, A.E, 'side', 40) || a.id - b.id; }) : V;
    q.ord.forEach(function (w) {      // the best gun first
      var s = q.v.get(w); if (!s) q.v.set(w, s = { bad: [], at: 0, go: 0, see: 0, seeT: -9, eyeT: now, lineT: now, tries: 0, key: null });
      round(g, w, s);
      if (h && !s.back) { s.dT = now; duel(g, L, S, w, s, h); }
      var n = null; if (s.r) look1(g, w, s, A, S); else n = step(g, L, q, S, w, s, !!h);
      if (s.go || (s.r && w.path.length)) moving++; else if (!s.see && !w.immobilized) blind++;
      if (n && (s.nf == null || now - s.nf > (A.H && served(q, A.key, s) ? K.AGAIN_H : K.AGAIN) || s.nk !== A.key) && (!need || need.F || (n === 'line' && need.n !== 'line'))) need = { u: w, s: s, n: n };
      else if (n === 'line' && A.H && !need && !q.job) { var F2 = fight(g, L, rec, q, o, A.H, s); if (F2) need = { u: w, s: s, n: n, F: F2 }; }      // no place for it at the section's house: another that waits for its shells
      // what it is to shell: the section's house, or another it sees he is in
      settle(g, w);
      var c = w._tk122, X = s.go || s.r ? null : c && over(g, c.H) ? c.H : choice(g, L, w, s, A.H, c);
      if (!X) w._tk122 = null; else { if (!c || c.H !== X) c = w._tk122 = { H: X, w: null, wT: -9, next: 0 }; c.t = now; c.o = order(g, L, X); }
    });
    // one drives, the others cover; two go for a tank; and one that sees nothing covers nobody, it goes when it has a place to go to
    if (need && !q.job && (!need.s.see || moving < (A.E ? 2 : hot ? 1 : V.length)) && now - (q.goT == null ? -9 : q.goT) >= 2) {
      var X1 = need.F ? { key: need.F.H.id, H: need.F.H, E: null, P: fronts(g, need.F.H, need.F.S.fx, need.F.S.fz), x: need.F.H.x, z: need.F.H.z, rad: need.F.H.rad } : A, S1 = need.F ? need.F.S : S;
      var d = Math.max(0, hy(S1.fx - X1.x, S1.fz - X1.z) - X1.rad), m = { key: X1.key, H: X1.H, E: X1.E, P: X1.P, n: X1.n, x: X1.x, z: X1.z, rad: X1.rad, cx: S1.fx, cz: S1.fz, r: K.WITH, two: !!need.F };
      if (need.n === 'line' && A.E) { m.lo = m.fd = Math.min(d, K.ARM_LO); m.hi = K.ARM_HI; m.r = 55; m.line = true; count(g, 'arm'); }
      else if (need.n === 'line') { m.lo = K.NEAR; m.hi = Math.max(K.MOST, d + K.BACK + 20); m.fd = d; m.line = true; }
      else { m.lo = d + K.BACK; m.hi = d + 34; m.fd = null; m.r = 30; m.line = !need.s.see; }
      if (o.at) { m.cx = o.at.x; m.cz = o.at.z; m.r = 24; m.fd = null; m.lo = Math.min(m.lo, K.NEAR); m.hi = 200; }      // the place the player drew comes first
      begin(g, L, q, need.u, need.s, m);
    }
    q.say = say(g, q, V, moving);
  }
  /** Which house this gun is laid on: the section's, when it sees it, and before all others the one our men are about to go into. But while it may not fire at that one (our men stand
   *  at its wall), or it has had its shells, or nobody has been seen in it for twenty seconds and somebody shoots from another that lies open to this gun: that other one. */
  function choice(g, L, u, s, H, c) {
    var now = g.time, o = H && s.see ? order(g, L, H) : 0, shut, alt;
    if (o && c && c.H === H && c.r1 != null && now - c.r1 > K.SHUT && now - c.refT < 1.5) { s.shH = H; s.shT = now; }
    shut = !!o && (!worth(g, H) || (s.shH === H && now - s.shT < K.ELSE && now >= s.shT));
    if (o === 3 && !shut) return H;
    alt = other(g, L, u, s, H); if (o && !shut && now - H.t < K.FRESH && !(alt && order(g, L, alt) === 3)) return H;
    if (alt && o && (shut || now - alt.t < K.FRESH)) count(g, 'another house');
    return alt && (!o || shut || now - alt.t < K.FRESH || order(g, L, alt) === 3) ? alt : o ? H : alt;
  }
  /** Another house he is known to be in that it sees from where it stands. Four looked at, every four seconds. */
  function other(g, L, u, s, H) {
    if (s.oH && s.oH !== H && g.time - s.oT < 4 && order(g, L, s.oH) >= 2) return s.oH;
    if (s.oT != null && g.time - s.oT < 4) return null;
    s.oT = g.time; s.oH = null;
    var C = []; L.houses.forEach(function (h) { if (h !== H && order(g, L, h) >= 2 && !(s.noO && s.noO[h.id] > g.time)) { var d = hy(h.x - u.pos.x, h.z - u.pos.z); if (d < 110 || (d < (u.def.rng || 0) * 0.95 && (h.o === 3 || g.time - h.t < K.LONG_S)) && worth(g, h)) C.push({ h: h, d: d }); } });
    C.forEach(function (c) { c.k = c.d + (g.time - c.h.t < K.FRESH ? 0 : 60) - (c.h.o === 3 ? 150 : 0); }); C.sort(function (a, b) { return a.k - b.k || a.h.id - b.h.id; });      // he who shoots now first
    for (var i = 0; i < C.length && i < 4; i++) if (sees(g, u.pos.x, u.pos.y + gunY(u), u.pos.z, fronts(g, C[i].h, u.pos.x, u.pos.z, true), 1)) return (s.oH = C[i].h);
    return null;
  }
  /** What the roster says it is doing: the player's word first (Following 1st Platoon, Supporting by fire), then what comes of it. */
  function say(g, q, V, moving) {
    var o = q.o, A = q.A, H = A.H, fire = false, back = false, hid = false, on = false, laid = false, who = o.a && o.a.kind === 'follow' && o.o ? o.o.group.name : q.S.sq.name || 'the infantry';
    var none = 0, off = 0, sees1 = false, near1 = false;
    V.forEach(function (u) { if (g.time - (u._tkShT == null ? -99 : u._tkShT) < 12) fire = true; if (u._tk122) { laid = true; if (g.time - (u._tk122.nearT == null ? -99 : u._tk122.nearT) < 8) near1 = true; } });
    q.v.forEach(function (s, u) { if (s.back) { if (s.backS < 10) hid = true; else back = true; } if (s.see) sees1 = true; if (A.E && s.see) on = true; if (s.go || s.see) return; if (A.E && !able(u, A.E)) off++; else if ((s.nf != null && g.time - s.nf < 40) || g.time - s.lineT > K.DULL + 6) none++; });
    var rest = none + off < V.length ? (none ? '; no street here for ' + (none > 1 ? 'the rest' : 'one') : off ? '; the rest out of the line' : '') : '';
    var head = o.a && o.a.kind === 'sbf' ? 'Supporting by fire' : (o.back ? 'Covering ' : 'Following ') + who;
    var stuck = 0; V.forEach(function (u) { if (u.immobilized) stuck++; }); if (stuck) rest += stuck < V.length ? '; ' + (stuck > 1 ? stuck + ' stand' : 'one stands') + ' with a track off' : '; tracks off';
    if (hid) return head + ': out of the line of their tank';
    if (back) return head + ': pulling back under cover';
    var up = null; V.forEach(function (u) { var c = u._tk122; if (c && over(g, c.H)) up = up || (u._tkUpT != null && g.time - u._tkUpT < 6 ? 'mg' : 'lift'); });
    if (up || (H && H.lift)) return head + (up === 'mg' ? ': fire lifted, machine guns on the windows above our men' : ': fire lifted, our men are going in') + rest;
    if (q.h) {
      var P = {}, nr = 0; q.v.forEach(function (s, u) { if (s.r) { P[s.r.k + s.r.st] = (P[s.r.k + s.r.st] || 0) + 1; nr++; } });
      var sm = g.time - q.h.smT < 25 ? ', smoke on it' : '', left = nr < V.length - stuck ? '; the rest out of its line' : '';
      return head + (P.flankfight || P.flankout || P.guardfight || P.guardout ? ', at the side of their tank' : P.flankgo ? ': going round for the side of their tank' : P.flankedge ? ': waiting to cross the street their tank looks down' : P.flankwait ? ': at the corner beside their tank, waiting for the other one' : P.flankback || P.guardback ? ': back round the corner from their tank'
        : P.guardgo || P.guardedge ? ': to a corner of the street their tank stands in' : P.guardwait ? ': behind the corner, their tank stands in that street' : off ? ', out of the line of their tank' : ': no street here gets at the side of their tank') + sm + (nr ? left : '') + rest;
    }
    if (A.E) return (moving ? head + ': going round to get at their tank' : on ? head + ', fighting their tank' : head + (off ? ', out of the line of their tank' : none ? ': no street here gets at their tank' : ', watching for their tank')) + rest;
    if (fire) return (o.a && o.a.kind === 'sbf' ? 'Supporting by fire: shelling the house' : head + ', firing in support') + rest;
    if (!H && g.time - (q.liftT == null ? -99 : q.liftT) < 3) return head + ': fire lifted, our men are going in';
    if (none && !moving && !sees1) return head + (A.H ? ': no street here has a line to the house' : ': no street here sees where they are going');
    if (near1) return head + ', machine guns only: our men are too near the house' + rest;
    if (moving) return (A.H ? head + ': moving to where it sees the house' : head + ', moving up') + rest;
    if (!laid && !H && q.no && q.L) for (var kx in q.no) { var hx = q.L.houses.get(+kx); if (hx && barred(q, +kx, q.S, g.time) && order(g, q.L, hx) >= 2) return head + (sees1 ? ', covering the street' : '') + ': no street here has a line to the house he is in' + (stuck ? rest : ''); }
    return head + (laid ? ', laid on the house ahead' : sees1 ? ', covering the street' : ', looking for a street that sees ahead') + rest;
  }

  // ==========================================================================
  // THE SHELL
  // ==========================================================================
  function score(H, p) { return (H.hit[p.key] || 0) * 8 + Math.abs(p.L - H.lvl) * 2 + hy(p.x - H.px, p.z - H.pz) * 0.5; }
  /** The openings of its house this gun has a line to; the next one to be shot at: he was seen near it, and it has had the fewest. */
  function windowOf(g, u, k) {
    var H = k.H, now = g.time, b = null, bs = 1e9;
    if (!k.L || now - k.LT > 5) {
      k.LT = now; k.L = []; OWN.clear(); OWN.add(worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x));
      var y = u.pos.y + gunY(u), P = openings(g, H).filter(function (p) { var dx = u.pos.x - p.x, dz = u.pos.z - p.z; return (dx * p.nx + dz * p.nz) / (hy(dx, dz) || 1) >= 0.2; });
      P.sort(function (a, c) { return score(H, a) - score(H, c) || a.key - c.key; });
      for (var i = 0; i < P.length && i < 60 && k.L.length < 8 && (i < 16 || hy(P[i].x - H.px, P[i].z - H.pz) < K.ROUND); i++) if (g.sightClear(u.pos.x, y, u.pos.z, P[i].x + P[i].nx * 0.06, P[i].y, P[i].z + P[i].nz * 0.06, OWN, true)) k.L.push(P[i]);
      k.C = {}; k.L.forEach(function (p) { var o = g.projectiles._gunOrigin(u, p.x, p.z); k.C[p.key] = ends(g, u, o, p.x, p.y, p.z, spread(g, u, hy(p.x - o.x, p.z - o.z))).clean; });
    }
    k.L.forEach(function (p) { if (k.not && k.not[p.key] > now) return; var s = score(H, p) + (k.C[p.key] ? 0 : 20); if (s < bs) { bs = s; b = p; } });      // one the shell reaches without a corner beside its way comes first
    return b;
  }
  /** How far beside its mark a round may go at that range (`Projectiles.fireShell`: to either side so much, up and down half of it). */
  function group(g, u, r) { return (0.55 + r * 0.011) * rangeSpread(u.def, r) * (1 + (u.suppression || 0) * 1.4) * (2 - g.weather.accuracy) * K_VEH; }
  /** …and what is allowed for it: the corners of that square, and a hand. */
  function spread(g, u, r, err) { return group(g, u, r) * 1.3 * (err || 1) + 0.08; }
  /** WHERE A SHELL FOR (x, y, z) MAY BURST, the spread of the gun allowed for (`e` to either side, and as low as it may fly): every place on the way
   *  that is built on, whatever stands there and whether or not there is an opening in it (before its face, and inside); every heap, trunk or
   *  barricade as high as the shell; every rise of the ground; and as much for seven units past the mark, for a round that misses flies on
   *  (`Projectiles._carry`). A flat list x, y, z, each cell once; `END.clean` when nothing of it comes before the mark. (Flown on Cologne through
   *  160 windows, ten shells each: of the shells laid through a line that is clear by the gunner's own test a quarter burst short, on a jamb, a
   *  stump of wall or a dead tree beside it.) */
  var END = [], MET = new Set();
  function ends(g, u, o, x, y, z, e, half, kg) {
    if (kg == null) kg = 0.67;
    var S = g.structures, T0 = g.terrain, OB = g.obstacles, dx = x - o.x, dz = z - o.z, L = hy(dx, dz) || 1, F = L + 7, own = worldToCell(u.pos.z) * GRID + worldToCell(u.pos.x), vy = (y - o.y) / L;
    END.length = 0; END.clean = true; MET.clear();
    for (var i = -1; i <= 1; i++) {
      var vx = (dx - dz / L * e * i) / L, vz = (dz + dx / L * e * i) / L, ax = o.x, ay = o.y, az = o.z, was = false;
      var to = half && Math.abs(e * i) <= half ? L : F;                                              // it strikes the tank it is meant for
      for (var s = 0.5; s < to; s += 0.5) {
        var px = o.x + vx * s, pz = o.z + vz * s, py = o.y + vy * s, low = py - e * 0.4 * s / L, gx = worldToCell(px), gz = worldToCell(pz), c = gz * GRID + gx, ob, hit; if (!inGrid(gx, gz)) break;
        hit = c !== own && (S.has(gx, gz) || low <= T0.heightAt(px, pz) + 0.1 || !!((ob = OB.at(gx, gz)) && low < OB.floorAt(ob, gx, gz, px, pz) + ob.height + 0.1));
        if (hit && !was && !MET.has(-c - 1)) { MET.add(-c - 1); if (!S.has(gx, gz) || faces(g, ax, ay, az, px + vx * 0.5, py + vy * 0.5, pz + vz * 0.5, kg)) END.push(ax, ay, az); }
        if (hit && !MET.has(c)) { MET.add(c); END.push(px, py, pz); }
        if (hit && s < L - 2.2) END.clean = false;
        was = hit; ax = px; ay = py; az = pz;
      }
    }
    END.push(x, y, z);                                                                             // what meets nothing bursts at its mark
    return END;
  }
  /** Does it burst ON that wall? Not high explosive of a tank's gun on brick or stone: it comes through, by its own hole, and bursts two metres in
   *  (`Buildings122.shellIntoWall`); concrete stops it, and so does any masonry a small charge. */
  function faces(g, x0, y0, z0, x1, y1, z1, kg) {
    if (g.he122 !== true || kg < 0.12) return true;
    var S = g.structures, h = S.raySegment(x0, y0, z0, x1, y1, z1), m = h && h.kind === 'wall' && window.Structures && window.Structures.MATS ? window.Structures.MATS[h.mat] : null;
    return !!m && !!m.ruin && !(m.id === 'brick' || (m.id === 'stone' && kg >= 0.35));
  }
  /** THE CHANCE that a burst at (x, y, z) wounds one of ours, by the page's own law (`Game.explode`, `Unit.takeDamage`): the dose of fragments where he is,
   *  what a wall between lets by, struck with 1 - exp(-ln2 dose^3), and by a smaller one half as easily again. As he would be standing, with no cover but
   *  the walls; and in the line back to the gun there is no wall: the shell has made a hole in it (`gun`). One of our tanks: near enough to lose a track. */
  function chance(g, x, y, z, m, kg, aoe, gun) {
    var dx = m.pos.x - x, dz = m.pos.z - z, R = hy(dx, dz), d = Math.max(0, R - (aoe < 2 ? 0.4 : K.SLACK)), k, w, a, b; if (d >= aoe) return 0;      // (solid shot: sixty-five grams)
    if (m.def.vehicle) return d < aoe * (m.def.openTop || m.def.lightArmor ? 0.8 : 0.45) ? 1 : 0;
    k = heDamage(kg) * Math.pow(1 - d / aoe, HE_FALLOFF) * COMBAT.lethality / (m.maxHp || 100); w = wound(k, aoe); if (w <= K.RISK || d < 0.8) return w;
    if (gun) { a = gun.x - x; b = gun.z - z; if (dx * a + dz * b > 0.94 * R * (hy(a, b) || 1)) return w; }
    return wound(k * g._fragWall(x, y, z, m), aoe);
  }
  function wound(k, aoe) { var a = Math.LN2 * Math.pow(k, HE_STRIKE_K), p = 1 - Math.exp(-a); return p + (aoe >= 7 ? (1 - p) * 0.55 * (1 - Math.exp(-a * Math.pow(2, HE_STRIKE_K))) : 0); }
  /** Is there one of `men` whose chance is too great, wherever the shell in END may burst? Where that is (its place in END, and one), or 0. */
  function hurts(g, men, kg, aoe, gun) {      // (of 1,600 shells flown none burst further than 1.9 u from the places foretold, one in a hundred further than 0.9)
    for (var k = 0; k < END.length; k += 3) for (var i = 0; i < men.length; i++) if (hy(men[i].pos.x - END[k], men[i].pos.z - END[k + 2]) < aoe + 1 && chance(g, END[k], END[k + 1], END[k + 2], men[i], kg, aoe, gun) > K.RISK) return k + 1;
    return 0;
  }
  /** WHERE IT BURSTS: sixteen shells for (x, y, z), spread as the page spreads them (`Projectiles.fireShell`), each on its own arc and flown by the page's own
   *  test of what a round meets (`Projectiles._carry`, six units at a time), nothing damaged and no dice. High explosive of a tank's gun comes through brick and
   *  stone and bursts two metres in (`Buildings122.shellIntoWall`); the low wall its own gun stands behind it goes over, as the page's does (`_carry` alone would
   *  burst it there). A list of [x, y, z, how many of the sixteen], those within a metre of each other as one; `.at`: how many burst within eight metres of the mark. */
  var OFF = [-0.75, -0.25, 0.25, 0.75], PQ = { x: 0, y: 0, z: 0, set: function (x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }, PP = { x: 0, y: 0, z: 0 };
  /** A LIMB OR A BUSH STOPS A SHELL BY A THROW OF THE DICE in the page (`Obstacles.segHit120`). A forecast throws none: the first sixteen flights have their luck spread evenly, so that of
   *  a limb that stops one shell in four it meets four; the seven along the edges are stopped by whatever may stop them, note it, and go on. (Arnhem, 25 Dec: a shell burst in a crown seven metres
   *  up, twenty-seven from every place foretold, and killed an engineer of ours; until then the forecast had thrown its own dice, out of the battle's.) */
  function lucky(v, f, self, args) { var R = Math.random; Math.random = function () { return v; }; try { return f.apply(self, args); } finally { Math.random = R; } }
  function fly(g, u, o, x, y, z, err, kg, half, edge) {
    var J = g.projectiles, OB = g.obstacles, D = group(g, u, hy(x - o.x, z - o.z) || 1) * (err || 1), out = [], W = { game: Object.create(g) }, cx = worldToCell(o.x), cz = worldToCell(o.z), up = 0, dx, dy, dz, L, n, i, j, k, a, b, ya, yb, l, met, mz, q, m, k1;
    W.game.obstacles = Object.create(OB); W.game.obstacles.lineBlocks = function (b1, ax, ay, az, bx, by, bz) { return (worldToCell(bx) !== cx || worldToCell(bz) !== cz) && OB.lineBlocks(b1, ax, ay, az, bx, by, bz); };
    W.game.shellIntoWall = function (h, m) {
      var R = hy(dx, dz) || 1, t = g.he122 === true && kg >= 0.12 && (!m.ruin || m.id === 'brick' || (m.id === 'stone' && kg >= 0.35)) ? 1.6 * K_BLD : -0.05;
      return h.kind === 'wall' ? { stop: true, x: h.x + dx / R * t, y: h.y, z: h.z + dz / R * t } : { stop: true, x: h.x, y: h.y + 0.05, z: h.z };
    };
    var luck = 0, part = 0, more; if (OB.segHit120) W.game.obstacles.segHit120 = function () { var h = lucky(luck, OB.segHit120, OB, arguments); part = h ? h.part : 0; return h; };
    out.at = 0;
    var N = edge ? 23 : 16, ux = -(z - o.z), uz = x - o.x, ul = hy(ux, uz) || 1, E = D * (Math.abs(ux) + Math.abs(uz)) / ul, e; ux /= ul; uz /= ul;
    for (e = 0; e < N; e++) {
      i = e >> 2; j = e & 3; luck = e < 16 ? ((e * 7) % 16 + 0.5) / 16 : K.LIMB;
      if (e < 16) { dx = x + OFF[i] * D - o.x; dz = z + OFF[j] * D - o.z; dy = y + OFF[(i + 2 * j + (j >> 1)) % 4] * D * 0.5 - o.y; }
      else { a = (e < 21 ? (e - 18) / 2 : e === 21 ? -0.75 : 0.75) * E; dx = x + ux * a - o.x; dz = z + uz * a - o.z; dy = y + (e < 21 ? -0.5 : 0.5) * D - o.y; }      // five as low as it may fly from edge to edge of the spread, two high ones
      L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; met = null; mz = false;
      if (!e && typeof flatShot === 'function') { q = flatShot(L, muzzleOf(u.def, u._shellOpts('he'))); up = q ? q.apex * 4 : 0; }
      n = Math.ceil(L / 6); if (half && Math.abs((dx + o.x - x) * (z - o.z) - (dz + o.z - z) * (x - o.x)) / (hy(x - o.x, z - o.z) || 1) <= half) n--;      // it strikes the tank it is meant for
      for (k = -Math.ceil(L / 6); k <= n - Math.ceil(L / 6) && !met; k++) {
        a = Math.max(0.02, L + k * 6) / L; b = k ? Math.min(1, a + 6 / L) : a - Math.min(a, 6 / L); ya = o.y + dy * a + up * a * (1 - a); yb = o.y + dy * b + up * b * (1 - b); q = b > a ? 1 : -1; l = Math.sqrt((dx * dx + dz * dz) * (b - a) * (b - a) + (yb - ya) * (yb - ya)) || 1;
        PQ.set(o.x + dx * a, ya, o.z + dz * a); PP.x = PQ.x - dx * (b - a) * q / l; PP.y = ya - (yb - ya) * q / l; PP.z = PQ.z - dz * (b - a) * q / l; part = 0; met = J._carry.call(W, { kind: 'shell', s: o }, PP, PQ);
        for (more = 0; e >= 16 && met === 'obstacle' && (part === 2 || part === 3) && more < 8; more++) {      // a limb, a bush: it may burst there, or go on
          if (hy(PQ.x - x, PQ.z - z) > 3 && hy(PQ.x - o.x, PQ.z - o.z) >= 3) out.push([PQ.x, PQ.y, PQ.z, 0]);
          i = PQ.x - PP.x; j = PQ.z - PP.z; m = PQ.y - PP.y; k1 = Math.sqrt(i * i + j * j + m * m) || 1; i /= k1; j /= k1; m /= k1; PQ.x += i * 0.05; PQ.y += m * 0.05; PQ.z += j * 0.05; PP.x = PQ.x - i; PP.y = PQ.y - m; PP.z = PQ.z - j; part = 0; met = J._carry.call(W, { kind: 'shell', s: o }, PP, PQ);
        }
        if (met && hy(PQ.x - o.x, PQ.z - o.z) < 3) { if (!mz) out.push([PQ.x, PQ.y, PQ.z, e < 16 ? 1 : 0]); mz = true; met = null; }      // (at the muzzle the page leaves the first steps of a flight untested, or not, as its clock falls: both are counted)
      }
      if (!met) PQ.set(o.x + dx, o.y + dy, o.z + dz);                                                // what meets nothing bursts at its mark
      if (e < 16 && !mz && hy(PQ.x - x, PQ.z - z) < 2) out.at++;
      if (e >= 16 && hy(PQ.x - x, PQ.z - z) <= 3) continue;                                          // (at the mark the sixteen have it)
      for (k = 0, q = null; k < out.length; k++) if (hy(out[k][0] - PQ.x, out[k][2] - PQ.z) < 0.25 && Math.abs(out[k][1] - PQ.y) < 0.25) { q = out[k]; break; }
      if (q) q[3] += e < 16 ? 1 : 0; else out.push([PQ.x, PQ.y, PQ.z, e < 16 ? 1 : 0]);
    }
    return out;
  }
  /** Is there one of `men` within reach of a burst on the way to (x, z), further than three units before it? */
  function along(men, o, x, z, aoe) { var dx = x - o.x, dz = z - o.z, L = hy(dx, dz) || 1; return men.some(function (m) { var px = m.pos.x - o.x, pz = m.pos.z - o.z, a = Math.max(0, Math.min(L, (px * dx + pz * dz) / L)); return hy(px - dx / L * a, pz - dz / L * a) < aoe + 1; }); }
  /** The first of `men` whose chance to be wounded by that shell is too great: the burst that has most of it, or null. Bursts at its mark (x, z) count by their share of the sixteen; a burst
   *  on the way or beyond counts as if it were sure to come: nobody fires past a corner that one shell in sixteen strikes, with one of ours beside it. And no shell that wounds one of ours in more than one case of a hundred, all of them taken together (`SUM`). (Arnhem, 25 Dec, 523 shells, two of our
   *  men hurt: both by a shell that struck something fifty-four and six units from the gun, seven per cent and fifteen for him, by its share half of one.) */
  function risky(g, men, B1, kg, aoe, gun, x, z) {
    var all = 0, top = 0, W = null;
    for (var i = 0; i < men.length; i++) { var p = 0, t = 0, w = null, m = men[i]; for (var k = 0; k < B1.length; k++) { var b = B1[k]; if (hy(m.pos.x - b[0], m.pos.z - b[2]) >= aoe + 1) continue; var c = chance(g, b[0], b[1], b[2], m, kg, aoe, gun) * (x != null && hy(b[0] - x, b[2] - z) > 3 ? 1 : b[3] / 16); p += c; if (c > t) { t = c; w = b; } } if (p > K.RISK) return w; all += p; if (p > top) { top = p; W = w; } }
    return all > K.SUM ? W : null;
  }
  /** IS ONE OF OURS TOO NEAR (x, z) FOR A SHELL THERE, whatever it may do to him? Within `r`, now or where he will be when it lands (the page's own
   *  rule, `Unit._friendlyNearPoint`); or in that very house (`own`), within `ro`. What it may do to the others `block` asks of every place where it may
   *  burst: behind a wall they may stand much nearer than in the street before it. */
  function close(g, u, x, z, r, own, ro) {
    var U = g.units, r2 = r * r, far = Math.max(r, ro || 0) + 8;
    for (var i = 0; i < U.length; i++) {
      var m = U[i]; if (m === u || !m.alive || m.downed || m.team !== u.team || m.embarkedIn || Math.abs(m.pos.x - x) > far || Math.abs(m.pos.z - z) > far) continue;
      var px = m.pos.x, pz = m.pos.z, w = m.path && m.path.length ? m.path[m.pathIdx || 0] || m.path[m.path.length - 1] : null, a;
      if (w) { var dx = w.x - px, dz = w.z - pz, L = hy(dx, dz); if (L > 0.01) { var s = Math.min(L, (m.def.spd || 4) * K.LEAD); px += dx / L * s; pz += dz / L * s; } }
      a = (px - x) * (px - x) + (pz - z) * (pz - z); if (a < r2) return true;
      if (own && ro && !m.def.vehicle && a < ro * ro && (g._houseId119(worldToCell(m.pos.x), worldToCell(m.pos.z)) === own || (w && g._houseId119(worldToCell(px), worldToCell(pz)) === own))) return true;
    }
    return false;
  }
  /** (Somebody is looking.) Which sections stand there, how near, doing what: [time, tank, house, its order, why not, [[section, men, nearest, task, phase of its drill, how many of them in this house, in another], ...]]. */
  function whoNear(g, u, x, z, r, H, why, o, y, aoe) {
    var by = new Map(), out = [], T = g._tkNear || (g._tkNear = []); if (T.length > 4000 || (u._tkNrT != null && g.time - u._tkNrT < 2 && g.time >= u._tkNrT)) return; u._tkNrT = g.time;
    g.units.forEach(function (m) { if (!m.alive || m.downed || m.team !== u.team || m.def.vehicle || m.embarkedIn) return; var d = hy(m.pos.x - x, m.pos.z - z); if (d > r + 1) return; var k = by.get(m.squad) || { n: 0, d: 99, i: 0, e: 0 }, h = g._houseId119(worldToCell(m.pos.x), worldToCell(m.pos.z)); k.n++; k.d = Math.min(k.d, d); if (h === H.id) k.i++; else if (h) k.e++; by.set(m.squad, k); });
    by.forEach(function (k, q) { var t = q && q._task, d = q && q._dr122; out.push([q && q.uid, k.n, Math.round(k.d * 10) / 10, t ? t.kind : null, d && d.phase ? d.phase + (d.over ? '!' : '') + (d.b && d.b.id === H.id ? '' : '*') : null, k.i, k.e]); });
    if (y != null) { by = risk(g, u, x, y, z, aoe, 1, null, g.units.filter(function (m) { return m !== u && m.alive && !m.downed && !m.embarkedIn && m.team === u.team && hy(m.pos.x - x, m.pos.z - z) < aoe + 40; })); by.sort(function (a, b) { return b[1] - a[1]; }); }
    T.push([Math.round(g.time), u.id, H.id, o, why, out, y == null ? null : by.slice(0, 3).map(function (q) { return [q[0].def.vehicle ? 'V' : q[0].posture, Math.round(q[1] * 1000) / 10, q[2], Math.round(q[3] * 100) / 100]; })]);
  }
  /** (Somebody is looking.) The chance of each of `men` to be wounded by a shell for (x, y, z): [[man, chance, metres to the burst that has most of it, what the walls let by there], ...], those in its reach. */
  function risk(g, u, x, y, z, aoe, err, kg, men) {
    var o = g.projectiles._gunOrigin(u, x, z), out = []; if (kg == null) kg = fillerKg({ shooter: u, aoe: aoe }); var B1 = fly(g, u, o, x, y, z, err, kg, 0);
    men.forEach(function (m) { var p = 0, t = -1, bd = 0, w = 1; B1.forEach(function (b) { var d = hy(m.pos.x - b[0], m.pos.z - b[2]), c; if (d >= aoe + 1) return; c = chance(g, b[0], b[1], b[2], m, kg, aoe, u.pos) * b[3] / 16; p += c; if (c > t) { t = c; bd = d; w = m.def.vehicle ? 1 : g._fragWall(b[0], b[1], b[2], m); } }); if (t >= 0) out.push([m, p, Math.round(bd * 4), w]); });
    return out;
  }
  /** WHY A SHELL FOR (x, y, z) IS NOT FIRED, or null: 'through', one of ours is in its path or it would pass close over him (the page's own bodies:
   *  `Projectiles`); 'near', one of ours has too great a chance to be wounded by it at its mark; 'short', at another place where it may burst, before its mark, beside it or beyond.
   *  (On Cologne ten shells in fifty burst eleven to thirty metres before the gun, on a corner that the line from the middle of the tank passed
   *  by a hand's breadth, and hurt thirty-six of the men they were fired for.) `err`: how much wider than from the halt at a standing mark. */
  var AT = 16;      // of the sixteen thought through last, so many burst within eight metres of their mark
  function block(g, u, x, y, z, aoe, err, kg, half, all) {
    var o = g.projectiles._gunOrigin(u, x, z), dx = x - o.x, dy = y - o.y, dz = z - o.z, L = hy(dx, dz) || 1, e = spread(g, u, L, err), U = g.units, by = [], B1, i;
    for (i = 0; i < U.length; i++) {
      var m = U[i]; if (m === u || !m.alive || m.embarkedIn || m.team !== u.team) continue;
      var px = m.pos.x - o.x, pz = m.pos.z - o.z, a = (px * dx + pz * dz) / L, f = a / L, b = Math.abs(px * dz - pz * dx) / L; if (a < -aoe - 1 || a > L + 8 + Math.max(aoe, K.SAME)) continue;
      var V = m.def.vehicle ? vehBody(m.def) : null, r = V ? V.R : m.def.size * 0.5 + 0.15 * K_FIG, top = m.pos.y + (V ? (V.turret ? V.turret.top : V.H) : m.def.size * 1.6);
      if (b < Math.max(aoe, K.SAME) + 1 + e) by.push(m);
      if (a < 0.2 ? hy(Math.min(a, 0), b) > r + 0.05 : a > L + (half ? 0 : 1) || b > r + e * f + 0.05) continue;      // (a body the muzzle stands in: the page's shell strikes it in its first step. Berlin, 26 Dec: an IS-2's into the ZiS-3 under its own barrel, six of ours hurt)
      if (a < 3.5 || o.y + dy * f - e * 0.5 * f < top + 0.1) return 'through';                       // before the muzzle, or not a clear foot over him
    }
    AT = 16; if (!by.length && !all) return null;
    if (kg == null) kg = fillerKg({ shooter: u, aoe: aoe });
    if (aoe > 2) { B1 = fly(g, u, o, x, y, z, err, kg, half, by.length > 0); AT = B1.at; i = risky(g, by, B1, kg, aoe, u.pos, x, z) || same(g, by, B1, dx / L, dz / L); if (g._tkLog) u._tkB1 = { t: g.time, x: x, z: z, B: B1, p: sum(g, by, B1, kg, aoe, u.pos) }; return !i ? null : hy(i[0] - x, i[2] - z) < 3 ? 'near' : 'short'; }
    ends(g, u, o, x, y, z, e, half, kg); return hurts(g, by, kg, aoe, u.pos) ? 'short' : null;
  }
  /** (Somebody is looking.) How many of ours that shell wounds, by the chances. */
  function sum(g, men, B1, kg, aoe, gun) { var p = 0; men.forEach(function (m) { B1.forEach(function (b) { if (b[3] && hy(m.pos.x - b[0], m.pos.z - b[2]) < aoe + 1) p += chance(g, b[0], b[1], b[2], m, kg, aoe, gun) * b[3] / 16; }); }); return p; }
  /** ONE OF OURS IN THE SAME HOUSE within forty metres of where it may burst (twelve units: it lands up to four metres from where it was foretold)? Then no shell, whatever the walls
   *  between them are worth. A building may be a hundred metres long: at its far end he may be shelled (MAIN's mark 3, 25 Dec, after a T-34's shell into the Opera). */
  function same(g, men, B1, ax, az) {
    var id = function (x, z) { var gx = worldToCell(x), gz = worldToCell(z); return inGrid(gx, gz) ? g._houseId119(gx, gz) : 0; };
    for (var j = 0; j < B1.length; j++) {
      var q = B1[j], h = id(q[0], q[2]) || id(q[0] + ax * 0.8, q[2] + az * 0.8); if (!h) continue;
      for (var i = 0; i < men.length; i++) { var m = men[i]; if (!m.def.vehicle && hy(m.pos.x - q[0], m.pos.z - q[2]) < K.SAME && id(m.pos.x, m.pos.z) === h) return q; }
    }
    return null;
  }
  /** A SHELL OF WHITE PHOSPHORUS puts the flame gun's fire into every vehicle within its reach, a hundred metres for a 152 mm (`explode`, `flame`): the crew out, the tank alight, ours and the gun that
   *  fired it as well (Berlin, 26 Dec: an ISU-152's burst on a corner fifty metres on and burnt itself and a T-34). So none with one of ours in reach of any place where it may burst, man, tank or this one. */
  function burns(g, u, x, y, z, aoe, err) {
    var B1 = fly(g, u, g.projectiles._gunOrigin(u, x, z), x, y, z, err, fillerKg({ shooter: u, aoe: aoe }), 0, true);
    return g.units.some(function (m) { return m.alive && m.team === u.team && !m.embarkedIn && B1.some(function (b) { return hy(m.pos.x - b[0], m.pos.z - b[2]) < aoe + 0.6; }); });
  }
  /** Half the width a vehicle shows to him, u, a hand less for the round that grazes it. */
  function wide(t, u) { var V = vehBody(t.def), a = Math.atan2(u.pos.x - t.pos.x, u.pos.z - t.pos.z) - t.face; return Math.max(0.1, Math.abs(Math.sin(a)) * V.L / 2 + Math.abs(Math.cos(a)) * V.W / 2 - 0.05); }
  /** OUR MEN ARE GOING IN: no more shells, and the machine gun beside the gun has the windows ABOVE them, storey by storey: never the ground floor,
   *  never a storey one of ours has got to, and not while one of ours stands so high in the line that a round could meet him. */
  function above(g, u, k, H) {
    var def = u.def, mg = def.mg, now = g.time, top = 0, w = null, bs = 1e9, i, m; if (!mg || def.hasCoax === false) return false;
    if (!k.L || now - k.LT > 5) windowOf(g, u, k);
    if (k.topT == null || now - k.topT > 0.4) { for (i = 0; i < g.units.length; i++) { m = g.units[i]; if (m.alive && m.team === u.team && !m.def.vehicle && Math.abs(m.pos.x - H.x) < H.rad + 2 && Math.abs(m.pos.z - H.z) < H.rad + 2 && g._houseId119(worldToCell(m.pos.x), worldToCell(m.pos.z)) === H.id) top = Math.max(top, m.lvl | 0); } k.topT = now; k.top = top; }
    k.L.forEach(function (p) { if (p.L <= k.top) return; var s = score(H, p); if (s < bs) { bs = s; w = p; } });
    if (!w || hy(w.x - u.pos.x, w.z - u.pos.z) > mg.rng) return false;
    u._gunAim = { x: w.x, z: w.z, t: now };
    if (!u._bearsOn(w.x, w.z) || u.cdMg > 0) return true;
    if (!clears(g, u, w)) { u.cdMg = 0.4; return true; }
    if (u._spendMgAmmo()) {
      g.projectiles.fireBullet(u, { pos: new THREE.Vector3(w.x - w.nx * 0.2, w.y - 0.55 * K_FIG, w.z - w.nz * 0.2), def: { size: K_FIG } }, { dmg: mg.dmg, spread: TANK_COAX_SPREAD, mg: true, heavy: mg.heavy });
      g.effects.muzzleFlash(u._gunPos(), 0.4); g.sfx.mg(u.pos, mg.heavy, 1 / Math.max(0.02, mg.cd || 0.3), def.mgSnd || def);
      u.cdMg = u._burstTick(mg.burst) ? mg.cd * rand(0.9, 1.1) : mg.cd * rand(8, 14); u._tkUpT = now; count(g, 'above');
    }
    return true;
  }
  /** Does its burst at that opening pass over the head of every one of ours? (The page's lane, `_friendlyInLine`, is asked on the map: a man under the window is in it.) */
  function clears(g, u, w) {
    var o = g.projectiles._gunOrigin(u, w.x, w.z), dx = w.x - o.x, dz = w.z - o.z, L = hy(dx, dz) || 1, e = TANK_COAX_SPREAD * COMBAT.accuracyMul * 1.4 * K_FIG * (1 + (u.suppression || 0) * 1.6) * (2 - g.weather.accuracy);
    for (var i = 0; i < g.units.length; i++) {
      var m = g.units[i]; if (m === u || !m.alive || m.team !== u.team || m.embarkedIn) continue;
      var px = m.pos.x - o.x, pz = m.pos.z - o.z, a = (px * dx + pz * dz) / L, b = Math.abs(px * dz - pz * dx) / L; if (a < 0.2 || a > L + 0.5) continue;
      var V = m.def.vehicle ? vehBody(m.def) : null, r = V ? V.R : m.def.size * 0.5 + 0.15 * K_FIG, t = m.pos.y + (V ? (V.turret ? V.turret.top : V.H) : m.def.size * 1.6);
      if (b < r + e * a * 1.5 + 0.15 && o.y + (w.y - o.y) * a / L - e * a * 0.45 < t + 0.12) return false;
    }
    return true;
  }

  /** Who is laid on the house with that number, and who is on his way to a place that sees it? */
  function laidBy(g, team, id) {
    var now = g.time, out = { on: 0, coming: 0 };
    g.squads.forEach(function (sq) {
      var q = sq._tk122; if (!q || !q.on || now - q.last > 3) return;
      q.v.forEach(function (s, u) {
        var k = u._tk122, d = u.def; if (!u.alive || u.team !== team || u.turretJammed || d.rail || (d.heAmmo != null && u.heAmmo !== Infinity && u.heAmmo <= d.heAmmo * K.KEEP)) return;
        if (s.go) { if (!s.back && s.jk === id && (s.two || (q.A && q.A.H && q.A.H.id === id))) out.coming++; }
        else if (k && k.H.id === id && !k.H.lift && now - k.t <= 2.5 && k.w && !(k.refT != null && now - k.refT < 5)) out.on++;
        else if (u._shellT && u._shellT.alive && !u.path.length && !u._shellT.def.vehicle && g._houseId119(worldToCell(u._shellT.pos.x), worldToCell(u._shellT.pos.z)) === id && !(k && k.H.lift)) out.on++;      // its own target is a man in that house
      });
    });
    return out;
  }

  window.Tanks122 = {
    K: K,
    /** FOR THE SECTION THAT GOES IN (HOUSE's drill, agreed 25 Dec): who will shell the house at (x, z)? `on`: vehicles that stand with a line to an
     *  opening of it, have the high explosive, and are not kept from firing by our own men; `coming`: under way to such a place. Null while the
     *  switch is off, or no house stands there. No dice, nothing changed. */
    laidOn: function (g, team, x, z) {
      var id = g.cityTanks122 === true && g.structures && g.structures.any && inGrid(worldToCell(x), worldToCell(z)) ? g._houseId119(worldToCell(x), worldToCell(z)) : 0;
      return id ? laidBy(g, team, id) : null;
    },
    /** FOR THE ATTACK (`Missions122`): the same of the house with that number, and the shells it has had since then: {on, coming, shells}. */
    at: function (g, team, id, t) {
      var A = g._tkLed, L = A && A.sq === g.squads && A[team], H = L ? L.houses.get(id) : null, q = g.cityTanks122 === true ? laidBy(g, team, id) : { on: 0, coming: 0 };
      q.shells = H ? since(H, t) : 0; return q;
    },
    /** …and how many shells of tanks and assault guns of that side have gone at it since `since` (or in the whole battle)? */
    shells: function (g, team, x, z, since) {
      var A = g._tkLed, L = A && A.sq === g.squads && A[team], id = L && inGrid(worldToCell(x), worldToCell(z)) ? g._houseId119(worldToCell(x), worldToCell(z)) : 0, H = id ? L.houses.get(id) : null, n = 0;
      if (!H) return 0;
      for (var i = H.log.length - 1; i >= 0; i--) if (since == null || H.log[i] >= since) n++;
      return n;
    },
    /** `Game._squadRun`, before anything else: true when the section is this drill's and has been seen to. */
    run: function (g, rec, t) {
      var sq = rec.sq, q = sq._tk122, now = g.time;
      if (!g.structures || !g.structures.any || !B()) return false;
      if (!q || now < q.last) q = sq._tk122 = { v: new Map(), due: now + (g.squads.indexOf(sq) % 5) * 0.2, on: false, last: now, say: '' };
      q.last = now;
      if (now >= q.due) { q.due = now + K.EVERY; look(g, rec, t, q); if (!q.on) { q.v.forEach(function (s, u) { leave(u); }); q.v.clear(); q.H = q.A = q.job = q.h = null; } }
      if (!q.on) return false;
      if (q.h && q.ord && q.S) for (var i = 0; i < q.ord.length; i++) {
        var w = q.ord[i], sw = q.v.get(w); if (!sw || sw.back || !w.alive || w.crewBailed || now - (sw.dT == null ? -9 : sw.dT) < (sw.r ? 0.4 : 0.15) || (!sw.r && sw.enT != null && now - sw.enT < 4)) continue;
        sw.dT = now; duel(g, q.L, q.S, w, sw, q.h);
      }
      if (q.job && work(g, q)) {
        var J = q.job, s = q.v.get(J.u), b = J.best; q.job = null;
        if (s && !s.go) {
          if (b && go(g, J.u, s, b.x, b.z, !!(J.m.H || J.m.E))) { q.goT = now; s.jk = J.m.key; s.jn = b.see; s.two = !!J.m.two; if (J.m.two) count(g, 'another fight'); }
          else if (b) s.bad.push({ x: b.x, z: b.z, t: now });
          else if (J.m.two) (s.n2 || (s.n2 = {}))[J.m.key] = now + K.AGAIN_H;
          else {
            count(g, J.m.H ? 'none' : J.m.E ? 'noarm' : 'nostreet'); s.nf = now; s.nk = J.m.key;
            if (J.m.H) { if (!served(q, J.m.key, s)) bar(q, J.m.key, q.S, now); else count(g, 'one has it'); }
            else if (J.m.E) { var left = false; q.v.forEach(function (w, v) { if (w !== s && able(v, J.m.E) && !(w.nk === J.m.key && now - w.nf < K.AGAIN) && !w.go && !w.see) left = true; }); if (!left) bar(q, J.m.key, q.S, now); }      // no gun of the section has a way to it
          }
        }
      }
      q.v.forEach(function (s, u) {
        if (s.go || s.r) resume(g, u, s);
        // NOBODY ELSE DRIVES IT. What stands in its place, or has a track off, and is given a way by something else in the page stays where it is: the commander's armour
        // doctrine (`Game._aiArmourDoctrine`) backed it away from the nearest house nobody had looked into, twenty-five metres and more, or brought it up behind the
        // infantry by itself, every second and a half. (Three T-34/85 of the drill were on the Moltke Bridge before the infantry was, in the first eighty seconds.)
        if (!s.go && !s.r && u.path.length && !u.path.tk && !u.explicit) { u.path = []; u._releaseMove(); if (u.state === 'advance') u.state = 'idle'; if (u.moveMode === 'fast') u.moveMode = 'normal'; count(g, 'stays'); }
        if ((s.go || (s.r && s.r.st === 'go' && !(s.r.dash > now))) && u.path.tk && u.path.length && u.path === s.way && now - (s.fT == null || now < s.fT ? -9 : s.fT) > 1) { s.fT = now; if ((s.reR || 0) < 4 && rough(g, u)) fresh(g, q.L, u, s); }      // a wall has come down on its way since it set out
        if ((s.go || s.r) && u.path.length && Math.abs(angDiff(u.targetFace || 0, u.face)) > 0.3) { u.stuckT = 0; u._crushT = 0; }                 // a hull that is turning is not stuck
        if (!u._gunSpot || !u._gunSpot.tk) { claim(g, u, s.x, s.z, (s.go && !s.back) || (s.r && s.r.st !== 'back')); if (!s.go && !u.path.length) u.hold = true; } });      // (a change of task drops every claim: `_squadTask`)
      sq.task = q.say; if (sq._arr122) sq._say122 = q.say;
      return true;
    },
    /** The page's own high explosive at what is in sight (`Unit._tankGuns`, `_tankAreaFire`): true when one of ours would be hurt by it. The
     *  machine guns have the man meanwhile. */
    hold: function (u, x, y, z, nat, err, t) {
      var g = u.game, so, why; if (u._tkWP != null && g.time - u._tkWP < 0.6 && g.time >= u._tkWP) { u._tkRdy = g.time; return true; }
      var shot = nat === 'ap' || nat === 'sub'; if (!shot && nat !== 'he' && nat !== 'wp') return false;
      if (!this.inTown(u)) return false;
      var id = g._houseId119(worldToCell(x), worldToCell(z)), A = g._tkLed && g._tkLed[u.team];
      if (shot) {      // (the page keeps a round of solid shot off a tank with one of ours within sixteen metres, as if it were high explosive; `danger` lets it off that in a town, and this asks instead what it can do)
        so = u._shellOpts(nat); why = close(g, u, x, z, so.aoe + 0.4, 0) ? 'near' : block(g, u, x, y, z, so.aoe, err, so.filler || 0.02, t && t.def.vehicle ? wide(t, u) : 0); if (why) count(g, 'held shot:' + why); return !!why;
      }
      if (A = u._tkHeld, A && g.time - A.t < 0.4 && g.time >= A.t && A.n === nat && hy(A.x - x, A.z - z) < 0.5) return true; A = g._tkLed && g._tkLed[u.team];
      if (id && nat === 'he' && A && A.houses.get(id) && order(g, A, A.houses.get(id)) < 4 && spare(g, A.houses.get(id)) <= 0) { count(g, 'held:has had its shells'); u._tkHeld = { t: g.time, x: x, z: z, n: nat }; return true; }
      settle(g, u); so = u._shellOpts(nat); why = close(g, u, x, z, nat === 'wp' ? so.aoe + 0.6 : K.CLEAR, id, so.aoe) ? 'near' : nat === 'wp' && burns(g, u, x, y, z, so.aoe, err) ? 'phosphorus' : block(g, u, x, y, z, so.aoe, err);
      if (why) { count(g, 'held:' + why); u._tkHeld = { t: g.time, x: x, z: z, n: nat }; } else if (id && nat === 'he') u._tkClr = { t: g.time, H: A ? A.houses.get(id) || null : null };
      return !!why;
    },
    /** Is this vehicle in a town? */
    inTown: function (u) { var g = u.game; if (!u._tkTown || g.time - u._tkTown.t > 5 || g.time < u._tkTown.t) u._tkTown = { t: g.time, in: !!(g.structures && g.structures.any) && builtUp(g, u.pos.x, u.pos.z) >= K.TOWN }; return u._tkTown.in; },
    /** `Unit._threatDir`: does this crew know of that one? In a town: when its side has seen it within the last seconds, or it has been hit by it. (The page
     *  picks the heaviest gun in reach, houses or no houses between: a Panther had its front to tanks it could not see two seconds in three, and has no flank.) */
    known: function (u, e) {
      var g = u.game, c; if (!this.inTown(u) || e === u._shellT || e === u.target) return true;
      c = e._contactT && e._contactT[u.team]; return (c != null && g.time - c <= K.THREAT) || (u._lastHitBy === e && g.time - (u._attackedT == null ? -99 : u._attackedT) <= K.THREAT);
    },
    /** `Unit._tankGuns`, when there is nothing in sight worth a shell: true while the gun is at work on its house. */
    shoot: function (u) {
      var g = u.game, k = u._tk122, now = g.time, def = u.def, H = k && k.H, w, c = u._coaxT, a = u._tkAim;
      if (a && now - a.t < 1.2 && now >= a.t) { u._gunAim = { x: a.x, z: a.z, t: now }; return true; }      // laid on the corner it is about to come round (`duel`)
      if (!H || now - k.t > 2.5 || u.path.length || u._afloat()) return false;
      if (H.lift) return over(g, H) && above(g, u, k, H);
      var more = worth(g, H); if (!more && (spare(g, H) > 0 || !within(g, H))) return false;            // (it has had its shells for now, and he is in it: the machine gun)
      if (k.o < 3 && now - H.t > K.FRESH && c && c.alive && !c.downed) return false;                  // the house is quiet and there is a man in sight: the coax has him
      if (!k.w || now - k.wT > 6) { k.w = windowOf(g, u, k); k.wT = now; }
      w = k.w; if (!w) return false;
      var d = hy(w.x - u.pos.x, w.z - u.pos.z); if (d > def.rng || d < (def.minRng || 0) + 4) return false;
      u._gunAim = { x: w.x, z: w.z, t: now };
      if (!u._bearsOn(w.x, w.z)) return true;
      if (def.mg && def.hasCoax !== false && u.cdMg <= 0 && d <= def.mg.rng && (k.o === 3 || now - H.t < 60)) {
        if (u._friendlyNearPoint(w.x, w.z, AICFG.beatenZone * 0.8) || u._friendlyInLine(w.x, w.z, AICFG.beatenZone * 1.5, u._mgLane(TANK_COAX_SPREAD))) u.cdMg = 0.25;
        else if (u._spendMgAmmo()) {
          g.projectiles.fireBullet(u, g.areaFireMark(w.x - w.nx * 0.4, w.z - w.nz * 0.4, u), { dmg: def.mg.dmg, spread: TANK_COAX_SPREAD, mg: true, heavy: def.mg.heavy });
          g.effects.muzzleFlash(u._gunPos(), 0.4); g.sfx.mg(u.pos, def.mg.heavy, 1 / Math.max(0.02, def.mg.cd || 0.3), def.mgSnd || def);
          u.cdMg = u._burstTick(def.mg.burst) ? def.mg.cd * rand(0.9, 1.1) : def.mg.cd * rand(8, 14);
        }
      }
      if (!more || u.turretJammed || u.cd > 0 || now < k.next) return true;
      if (def.rail || (def.heAmmo != null && u.heAmmo !== Infinity && u.heAmmo <= def.heAmmo * K.KEEP)) return true;
      if (B().lift && B().lift(g, u.team, H.x0, H.z0) === 'lift') { lifted(g, H, true); count(g, 'lift'); return true; }
      // half a metre in, on the line from the gun through the opening
      var x = w.x + (w.x - u.pos.x) / d * 0.14, z = w.z + (w.z - u.pos.z) / d * 0.14, he = u._shellOpts('he'), why = null;
      if (close(g, u, x, z, K.CLEAR, H.id, he.aoe)) why = 'near'; else if (!u._gunClearTo(x, w.y, z)) why = 'bore'; else { why = block(g, u, x, w.y, z, he.aoe, 1, null, 0, true); if (!why && AT < K.ARRIVE) why = 'bore'; }
      if (why && g._tkDbg) whoNear(g, u, x, z, he.aoe, H, why, k.o, w.y, he.aoe);
      if (why) { if (why === 'near' || why === 'short') k.nearT = now; k.refT = now; if (k.r1 == null) k.r1 = now; count(g, 'not:' + why); (k.not || (k.not = {}))[w.key] = now + 4; k.w = null; k.next = now + 0.5; if (why !== 'near') { if (!u._tkRef || u._tkRef.id !== H.id) u._tkRef = { id: H.id, n: 0 }; u._tkRef.n++; } return true; }      // (men beside the house are beside it from everywhere)
      if (!u._spendShell('he')) return true;
      g.projectiles.fireShell(u, x, z, { dmg: he.dmg * u.dmgMult(), aoe: he.aoe, pen: he.pen, mv: he.mv, exactY: w.y });
      g.effects.muzzleFlash(u._gunPos(), 1.4); g.sfx.cannon(u.pos, def.dmg > 110, def);
      u.recoilT = 0.35; u.attackPlayT = 0.4; u._reloadCue = 0.5; u._lastShotT = now; u._tkShT = now;
      u.cd = def.atkTime * rand(0.9, 1.1); k.next = now + def.atkTime * (k.o === 3 ? K.FAST : K.SLOW); k.w = null;
      if (u._tkRef && u._tkRef.id === H.id) u._tkRef = null; k.refT = k.r1 = null; sent(g, H, w.key); count(g, 'shells'); count(g, 'shells' + k.o);
      return true;
    },
    _: { spare: spare, outOf: outOf, leaving: leaving, round: round, group: group, along: along, trod: function (L, x, z) { return L.trod[(worldToCell(z) >> 2) * Math.ceil(GRID / 4) + (worldToCell(x) >> 2)] === 1; }, served: served, survey: survey, fearBy: fearBy, uncleared: uncleared, alone: alone, home: home, past: past, fight: fight, tight: tight, since: since, infantry: infantry, look: look, same: same, order: order, worth: worth, books: ledger, choice: choice, other: other, among: among, barred: barred, street: street, dear: dear, field: field, trail: trail, points: points, free: free, litBy: litBy, crosses: crosses, shade: shade, huntOf: huntOf, enlist: enlist, duel: duel, smoke: smoke, veils: veils, close: close, chance: chance, wound: wound, risk: risk, risky: risky, fly: fly, faces: faces, above: above, clears: clears, over: over, settle: settle, ledger: ledger, houseAt: houseAt, rushes: rushes, openings: openings, fronts: fronts, order: order, worth: worth, orders: orders, infantry: infantry, front: front, ahead: ahead, builtUp: builtUp, house: house, aim: aim, flood: flood, sees: sees, goes: goes, facet: facet, pierce: pierce, armour: armour, menace: menace, other: other, begin: begin, work: work, rough: rough, block: block, wide: wide, fogs: fogs, due: due, ends: ends, group: group, spread: spread, near: near, windowOf: windowOf, step: step, look: look, leave: leave, say: say }
  };
})();
