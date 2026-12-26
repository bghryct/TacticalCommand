// supply122.js (round 122, main): ROUNDS FOR THE RIFLES. Switch `Game.prototype.rounds122`; asked by the page once per section in its mood slice (`Game._updateMoods`) and by `Unit._aiReact`
// before it sends a man back for want of rounds. Works with or without a mission; what a mission says about a side that is cut off (`mission122.cut`) is kept.
(function () {
  'use strict';
  function hyp(x, z) { return Math.sqrt(x * x + z * z); }
  /** (`rounds122`, main) AMMUNITION COMES UP. A man carried what `RTT_KIT` says (136 rounds for an M1, 65 for a Kar 98k) and nothing in the game ever gave small arms a round again: after a
   *  quarter of an hour the attack's rifle sections stood empty, their platoon ordered them forward and `Unit._aiReact` sent each man 136 m back again (Cologne played as the player, 26 Dec:
   *  1,207 times in five minutes in one section). FM 7-10: the company's ammunition point lies behind the fight, carrying parties bring rounds from it to the platoons, and the men take the rounds
   *  of the dead and the badly wounded beside them. So a section below ASK of its load sends for rounds; a party carries them from where the side began, LOAD seconds to pack and then PACE u a
   *  second; it waits out of the fire while the section is being shot at (at most WAIT); every pouch near the section is filled to FILL. One load is for one section, and a side has one party
   *  to PER sections. Nothing for a side that is cut off (`M.cut`). Mortars and guns have their own train (`Game._ammoTrain`). */
  var BEAR = { ASK: 0.34, FILL: 0.7, PACE: 0.3, LOAD: 30, MIN: 45, MAX: 420, PER: 3, QUIET: 12, WAIT: 90, NEAR: 15, STRIP: 5, SAVE: 0.6, SPARE: 0.4, TURN: 12 };
  function pouch(u) { return u.alive && !u.downed && !u.embarkedIn && !u.def.vehicle && !u.def.towed && u.def.ammo > 0 && u.ammo !== Infinity && u.ammo != null && u.def.kind !== 'mortar' && u.def.kind !== 'artillery' && u.def.kind !== 'flame'; }
  function dumpOf(g, T) {      // the ammunition point: the middle of the side where it began this battle
    var D = g._dump122; if (!D || D.key !== g.terrain || g.time < D.t) D = g._dump122 = { key: g.terrain, t: g.time, at: {} };
    if (!D.at[T]) { var x = 0, z = 0, n = 0; g.units.forEach(function (u) { if (u.team === T && u.alive) { x += u.pos.x; z += u.pos.z; n++; } }); D.at[T] = n ? { x: x / n, z: z / n } : { x: 0, z: 0 }; }
    return D.at[T];
  }
  function strip(sq, men) {      // the rounds of the section's own fallen, to the emptiest man beside them who can fire them
    var n = 0; if (!sq.members) return 0;
    sq.members.forEach(function (d) {
      if ((d.alive && !d.downed) || d._strip122 || !(d.ammo > 0) || d.ammo === Infinity || !d.def.arms) return;
      var to = null; men.forEach(function (u) { if (u.def.arms === d.def.arms && u.ammo < u.def.ammo && hyp(u.pos.x - d.pos.x, u.pos.z - d.pos.z) <= BEAR.STRIP && (!to || u.ammo < to.ammo)) to = u; });
      if (!to) return;
      var k = Math.min(Math.floor(d.ammo), to.def.ammo - Math.ceil(to.ammo)); if (k <= 0) return;
      to.ammo += k; d.ammo -= k; n += k; if (!(d.ammo > 0)) d._strip122 = true;
    });
    return n;
  }
  function load(men) { var f = 0; men.forEach(function (u) { f += Math.min(1, u.ammo / u.def.ammo); }); return f / men.length; }
  function bearers(g, sq, all) {      // called for every section once in its mood slice (3.5 s); true when a load was handed out
    var men = all.filter(pouch); if (!men.length) { sq._bear122 = null; return false; }
    var T = men[0].team, now = g.time, M = g.mission122, B = sq._bear122, D = dumpOf(g, T); strip(sq, men);      // (the point is where the side stood at the battle's first look)
    var f = load(men); sq._load122 = f;      // (a side that gets nothing up saves its rounds all the same)
    if (M && M.cut && M.cut.indexOf(T) >= 0) { sq._bear122 = null; return false; }
    if (!B) {
      if (f >= BEAR.ASK) return false;
      var n = 0, busy = 0; g.squads.forEach(function (s) { var m = s.members[0]; if (!m || m.team !== T || !s.members.some(pouch)) return; n++; if (s._bear122) busy++; });
      if (busy >= Math.max(1, Math.ceil(n / BEAR.PER))) return false;
      var c = middle(men), far = hyp(c.x - D.x, c.z - D.z);
      sq._bear122 = { t: now, at: now + Math.max(far < 20 ? BEAR.LOAD : BEAR.MIN, Math.min(BEAR.MAX, BEAR.LOAD + far / BEAR.PACE)) }; g._bearN122 = (g._bearN122 | 0) + 1; return false;
    }
    if (now < B.at) return false;
    if (now < B.at + BEAR.WAIT && men.some(function (u) { return now - (u._hitT === undefined ? -99 : u._hitT) < BEAR.QUIET; })) return false;      // they lie up till it is quiet
    var m = middle(men), got = 0;
    men.forEach(function (u) {
      if (hyp(u.pos.x - m.x, u.pos.z - m.z) > BEAR.NEAR) return;
      var d = u.def, w = Math.floor(d.ammo * BEAR.FILL); if (u.ammo < w) { u.ammo = w; got++; }
      if (d.nades > 0 && u.nades < Math.ceil(d.nades / 2)) u.nades = Math.ceil(d.nades / 2);
      if (d.gunAmmo > 0 && u.gunAmmo < d.gunAmmo) u.gunAmmo = d.gunAmmo;
    });
    sq._bear122 = null; g._bearGot122 = (g._bearGot122 | 0) + got; return got > 0;
  }
  function middle(men) {      // the man nearest to the middle of them: the party goes to a man, not to a point inside a wall
    var x = 0, z = 0, b = null, bd = 1e9; men.forEach(function (u) { x += u.pos.x; z += u.pos.z; }); x /= men.length; z /= men.length;
    men.forEach(function (u) { var d = hyp(u.pos.x - x, u.pos.z - z); if (d < bd) { bd = d; b = u; } }); return b.pos;
  }
  /** …and a man without rounds goes where his section goes, not 34 u back by himself every two and a half seconds: is he one of a section that stands? */
  function ofSection(u) { return !!u.squad && !u.def.vehicle && !u.def.towed && u.squad.members.some(function (v) { return v !== u && v.alive && !v.downed; }); }
  /** THE SECTION LEADER SAVES ROUNDS. Asked for a man who has nobody in his sights and is to fire at a place where the enemy was seen: with less than SAVE of the load left in the section its riflemen do
   *  that by turns of TURN seconds, every second man, below SPARE every third; its automatic rifle and its machine gun go on. (The arrow's platoon at Cologne fired two rounds in three that way and stood
   *  empty after seventeen minutes, and the first load that was brought up went the same way in five.) */
  function saves(g, u) {
    var q = u.squad, f = q && q._load122; if (!(f < BEAR.SAVE) || u.def.autoRifle || u.def.kind === 'hmg' || !pouch(u)) return false;
    return (q.members.indexOf(u) + Math.floor(g.time / BEAR.TURN)) % (f < BEAR.SPARE ? 3 : 2) !== 0;
  }

  window.Supply122 = { bearers: bearers, ofSection: ofSection, saves: saves, BEAR: BEAR, _strip: strip, _dumpOf: dumpOf };
})();
