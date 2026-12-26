/* =============================================================================
 * OPSCREENS122 (round 122) — THE CAMPAIGN'S SCREENS: the operations map, the day's orders, the battles, the evening.
 * =============================================================================
 *
 * Several fronts are fought in the same days, each a chain of battlefields: you see where they meet, give the day's
 * orders, fight what comes of them, and read in the evening what it did to the line. Its drawing, layout, names and words
 * are our own.
 *
 * It knows no campaign. Everything shown comes from the definition (assets/campaigns/*.js) and the save, through
 * window.Op122; the drawing of the country is the definition's `map` (made to scale by .claude/wip122/campaign/drivers/geo.py).
 *
 *   OpScreens122.open(st, hooks)   hooks: {save(st), fight(st, battle), leave()}; without `fight` every battle is the staff's
 *   OpScreens122.close()           OpScreens122.html(st, ui)  the whole screen as a string, for the tests (no DOM)
 *
 * THE SCREEN   left: the fronts, north at the top, each a ladder of its battlefields along the road. Middle: the country, to
 * scale. Right: the situation, or the battlegroups of one front with their orders filled in by the staff. Choose a
 * battlegroup and the places it can go to light up on the map; a click there orders it.
 * ========================================================================== */
(function () {
  'use strict';

  var W = typeof window !== 'undefined' ? window : globalThis;
  var S = null;                                     // what is on the screen: {st, tab, gid, hooks, view, u}
  var MAPS = {};                                    // the drawing of each campaign, made once
  var UNIT = 0.1;                                   // km to one unit of the drawing

  function Op() { return W.Op122; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function r1(v) { return Math.round(v * 10) / 10; }
  function many(n, one, more) { return n + ' ' + (n === 1 ? one : more || one + 's'); }
  /** So many men, vehicles and guns, in words: "144 men, 15 vehicles". */
  function heads(q) { return [q.men ? many(q.men, 'man', 'men') : '', q.veh ? many(q.veh, 'vehicle') : '', q.gun ? many(q.gun, 'gun') : ''].filter(Boolean).join(', ') || 'nobody'; }
  /** Ours who take the field: { men, veh, gun }. */
  function going(st, b, F) { var o = { men: 0, veh: 0, gun: 0 }; Object.keys(F).forEach(function (id) { var q = Op().headsOf(st.groups[id].force, F[id]); o.men += q.men; o.veh += q.veh; o.gun += q.gun; }); return o; }
  /** Theirs, as far as they have been seen: { men: to the nearest twenty a battlegroup, armour, hid: how many battlegroups nobody has seen }. */
  function facing(st, b, s) {
    var A = Op(), o = { men: 0, hulls: 0, hid: 0, n: 0 };
    b.sides[s].forEach(function (id) { var f = st.groups[id].force, v; if (!A.known(st, id)) { o.hid++; return; } o.n++; o.men += Math.round(A.menIn(f) / 20) * 20; v = A.hullsIn(f); if (v > 2) o.hulls += v; });
    return o;
  }
  /** ...and in words. */
  function facingWords(q) { return !q.n ? 'not seen yet' : (q.men ? 'about ' + q.men + ' men' + (q.hulls ? ', with armour or guns' : '') : q.hulls ? 'armour or guns' : 'a handful of men') + (q.hid ? ', or more' : ''); }
  /** Is it a lean attack? By the book three men to one: our own evenings say so too (at four to one at Son three plain arrows are enough, at one to one at Best the attack is thrown back). A vehicle counts for four. */
  function lean(us, them) { return them.n > 0 && us.men + 4 * us.veh < 2.5 * (them.men + 4 * them.hulls); }
  function sentence(a) { return cap(a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]); }
  function cap(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }
  function place(N) { return N.short || N.name; }
  function named(N) { return /^The /.test(N.name) && N.source !== undefined || N.short && N.name.toLowerCase() === 'the ' + N.short.toLowerCase() ? N.name.replace(/^The /, 'the ') : place(N); }      // inside a sentence

  // ---------------------------------------------------------------------------
  // THE COUNTRY
  // ---------------------------------------------------------------------------
  /** The definition's drawing in units of 100 m: lines as path strings, and where a [lon, lat] lies on it. */
  function sheet(D) {
    if (MAPS[D.id]) return MAPS[D.id];
    var m = D.map || {}, lons = [], lats = [], k;
    for (k in D.nodes) { lons.push(D.nodes[k].at[0]); lats.push(D.nodes[k].at[1]); }
    var b = m.box || [Math.min.apply(0, lons) - 0.2, Math.min.apply(0, lats) - 0.1, Math.max.apply(0, lons) + 0.2, Math.max.apply(0, lats) + 0.1];
    var kx = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180) * 111.32 / UNIT, ky = 111.2 / UNIT;
    var P = function (lon, lat) { return [(lon - b[0]) * kx, (b[3] - lat) * ky]; };
    var dec = function (d) {
      var x = 0, y = 0;
      return d.split(' ').map(function (q, i) { var p = q.split(','); if (i) { x += +p[0]; y += +p[1]; } else { x = +p[0]; y = +p[1]; } return P(x / 1e4, y / 1e4); });
    };
    var path = function (pts, shut) { return 'M' + pts.map(function (p) { return r1(p[0]) + ' ' + r1(p[1]); }).join('L') + (shut ? 'Z' : ''); };
    var X = { w: (b[2] - b[0]) * kx, h: (b[3] - b[1]) * ky, at: P, by: {}, link: {}, credit: m.credit || '', towns: m.towns || [], path: path };
    (m.lines || []).forEach(function (l) { (X.by[l.k] = X.by[l.k] || []).push({ n: l.n, w: l.w, d: path(dec(l.d)) }); });
    (m.wood || []).forEach(function (l) { (X.by[l.k] = X.by[l.k] || []).push({ d: path(dec(l.d), true) }); });
    D.links.forEach(function (l) {
      var d = (m.links || {})[l.a + '-' + l.b], A = D.nodes[l.a].at, B = D.nodes[l.b].at, a = P(A[0], A[1]), c = P(B[0], B[1]);
      X.link[l.i] = d ? dec(d) : [a, c];
      X.link[l.i].real = !!d;
    });
    return (MAPS[D.id] = X);
  }

  /** Built-up ground: streets of small blocks inside the size the town really had, always the same ones. */
  function blocks(x, y, r, seed) {
    var out = '', n = 0, step = Math.max(1.5, r / 5.2), h = seed * 7.13, c = Math.cos(h), s = Math.sin(h);
    for (var i = -6; i <= 6; i++) for (var j = -6; j <= 6; j++) {
      var u = i * step, v = j * step, q = Math.sin((i * 127.1 + j * 311.7 + seed * 74.7)) * 43758.5453; q -= Math.floor(q);
      var d = Math.sqrt(u * u + v * v) / r;
      if (d > 0.72 + q * 0.42 || q < 0.10 + d * 0.22) continue;
      var a = step * (0.36 + q * 0.12), e = step * (0.30 + (1 - q) * 0.14), X = x + u * c - v * s, Y = y + u * s + v * c;
      out += 'M' + [[-a, -e], [a, -e], [a, e], [-a, e]].map(function (p) { return r1(X + p[0] * c - p[1] * s) + ' ' + r1(Y + p[0] * s + p[1] * c); }).join('L') + 'Z'; n++;
    }
    return n ? out : 'M' + r1(x - 1) + ' ' + r1(y - 1) + 'h2v2h-2Z';
  }

  function country(D) {
    var X = sheet(D), g = function (k, c) { return (X.by[k] || []).map(function (l) { return '<path class="' + c + '"' + (l.w ? ' style="--w:' + l.w + '"' : '') + ' d="' + l.d + '"/>'; }).join(''); };
    var o = '<rect class="m-paper" x="-600" y="-600" width="' + r1(X.w + 1200) + '" height="' + r1(X.h + 1200) + '"/><clipPath id="ops122clip"><rect x="0" y="0" width="' + r1(X.w) + '" height="' + r1(X.h) + '"/></clipPath><g clip-path="url(#ops122clip)">';
    o += g('heath', 'm-heath') + g('wood', 'm-wood');
    // the 10 km squares of the sheet
    for (var x = 100; x < X.w; x += 100) o += '<path class="m-grid" d="M' + x + ' 0V' + r1(X.h) + '"/>';
    for (var y = 100; y < X.h; y += 100) o += '<path class="m-grid" d="M0 ' + y + 'H' + r1(X.w) + '"/>';
    o += g('river', 'm-bank') + g('river', 'm-river') + g('canal', 'm-canal');
    o += g('border', 'm-band') + g('border', 'm-border');
    X.towns.forEach(function (t, i) { var p = X.at(t[1], t[2]); o += '<path class="m-town" d="' + blocks(p[0], p[1], t[4] / UNIT, i + 1) + '"/>'; });
    o += g('rail', 'm-rail') + g('rail', 'm-ties') + g('road', 'm-roadc') + g('road', 'm-road') + '</g>';
    return o + '<rect class="m-neat" x="0" y="0" width="' + r1(X.w) + '" height="' + r1(X.h) + '"/><rect class="m-neat2" x="-7" y="-7" width="' + r1(X.w + 14) + '" height="' + r1(X.h + 14) + '"/>';
  }

  // ---------------------------------------------------------------------------
  // SMALL DRAWINGS
  // ---------------------------------------------------------------------------
  var ARMS = {
    infantry: 'M1 1L21 13M21 1L1 13', airborne: 'M1 1L21 13M21 1L1 13M7 13q2 -3.4 4 0q2 -3.4 4 0', armour: 'M6 3.6h10a3.4 3.4 0 0 1 0 6.8h-10a3.4 3.4 0 0 1 0 -6.8z',
    recon: 'M1 13L21 1', at: 'M1 13L11 2L21 13', arty: 'M11 5.6a1.5 1.5 0 1 0 0.01 0z', engineers: 'M6 10V4.5h10V10M11 4.5V10',
  };
  function arm(G, cls) {
    return '<svg class="arm ' + (cls || '') + '" viewBox="0 0 22 17" aria-hidden="true"><path class="a-b" d="M1 1h20v12H1z"/><path class="a-s" d="' + (ARMS[G.arm] || ARMS.infantry) + '"/>' +
      (G.motor ? '<path class="a-w" d="M6.5 15.2h.01M15.5 15.2h.01"/>' : '') + '</svg>';
  }
  /** A battlefield: a ring of its objectives, coloured by who holds each. */
  function ring(g, side, me, cls) {
    var n = Op().OBJ, o = '', i, gap = 9, a0, a1, R = 9.2;
    for (i = 0; i < n; i++) {
      a0 = (-90 + i * 360 / n + gap / 2) * Math.PI / 180; a1 = (-90 + (i + 1) * 360 / n - gap / 2) * Math.PI / 180;
      var s = i < g[me - 1] ? 'own' : i >= n - g[2 - me] ? 'foe' : 'nob';
      o += '<path class="r-' + s + '" d="M' + r1(12 + R * Math.cos(a0)) + ' ' + r1(12 + R * Math.sin(a0)) + 'A' + R + ' ' + R + ' 0 0 1 ' + r1(12 + R * Math.cos(a1)) + ' ' + r1(12 + R * Math.sin(a1)) + '"/>';
    }
    return '<svg class="ring ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true"><circle class="r-in ' + (side === me ? 'own' : side ? 'foe' : 'nob') + '" cx="12" cy="12" r="5.4"/>' + o + '</svg>';
  }
  var SKY = {
    clear: '<circle cx="8" cy="8" r="3.1"/><path d="M8 1.6v1.8M8 12.6v1.8M1.6 8h1.8M12.6 8h1.8M3.5 3.5l1.3 1.3M11.2 11.2l1.3 1.3M12.5 3.5l-1.3 1.3M4.8 11.2l-1.3 1.3"/>',
    overcast: '<path d="M4.4 11.6h7.4a2.5 2.5 0 0 0 .3-5 3.9 3.9 0 0 0-7.5-.9 3 3 0 0 0-.2 5.9z"/>',
    rain: '<path d="M4.4 9.4h7.4a2.4 2.4 0 0 0 .3-4.8 3.9 3.9 0 0 0-7.5-.9 2.9 2.9 0 0 0-.2 5.7zM5.4 11.4l-.8 2.6M8.4 11.4l-.8 2.6M11.4 11.4l-.8 2.6"/>',
    fog: '<path d="M2.5 5h11M2.5 8h11M2.5 11h11"/>',
  };
  function sky(w) { return '<svg class="sky" viewBox="0 0 16 16" aria-hidden="true">' + (SKY[w && w.wx] || SKY.overcast) + '</svg>'; }
  function span(st, id) {      // the state of a bridge
    var b = st.bridges[id], s = b ? b.st : 'up';
    return '<svg class="span b-' + s + '" viewBox="0 0 18 12" aria-hidden="true"><path d="M1 3.4h16M1 8.6h16"/>' + (s === 'blown' ? '<path class="x" d="M6 1.4l6 9.2M12 1.4l-6 9.2"/>' : s === 'bailey' ? '<path d="M3 3.4l3 5.2 3-5.2 3 5.2 3-5.2"/>' : '') + '</svg>';
  }
  function pips(n, of, cls) { var o = ''; for (var i = 0; i < of; i++) o += '<i class="' + (i < n ? 'on' : '') + '"></i>'; return '<span class="pips ' + (cls || '') + '">' + o + '</span>'; }

  // ---------------------------------------------------------------------------
  // WORDS
  // ---------------------------------------------------------------------------
  function orderText(X, o) {
    var N = X.N[o.to] || {};
    if (o.k === 'attack') return 'Attack ' + named(N) + (o.boats ? ' in boats' : '');
    if (o.k === 'move') return (o.out ? 'Fall back to ' : 'March to ') + named(N);
    return o.k === 'rest' ? 'Rest' : 'Hold';
  }
  /** A bridge that is not what it was, in a few words for the map (`s`) and in a sentence for the list (`t`). null: it stands. */
  function bridgeWords(st, X, id) {
    var b = st.bridges[id], B = X.B[id], A = Op(), what = (B.bailey || {}).what || 'a new bridge', q = A.bridging(st, id), t = 'Nothing on wheels gets across. ';
    if (!b || b.st === 'up') return null;
    if (b.st === 'bailey') return { k: 'bailey', s: cap(what.replace(/^an? /, '')), t: '', fresh: b.day === st.day };
    if (!q) return { k: 'down', s: 'Bridge down', t: t };
    var mine = q.side === st.player, own = mine ? 'our' : 'their', day = q.ready == null ? '' : 'the ' + A.date(X.D, q.ready).th, nights = num(q.nights) + (b.work ? ' more' : '') + (q.nights === 1 ? ' night' : ' nights');
    if (day) return { k: 'work', s: cap(what.replace(/^an? /, '')) + ': ready on ' + day, t: cap(own) + ' engineers ' + (b.work ? 'are at work on ' : 'start tonight on ') + what + (q.fire ? ', under fire' : '') + '. It is ready on ' + day + (mine ? (q.fire ? ' if we keep the near bank.' : ' if we hold both banks.') : ' if we do not stop them.') };
    if (q.why === 'road') t += 'Once ' + own + ' road reaches ' + named(X.N[q.near]) + (q.fire && q.both ? ' and the far bank is ' + (mine ? 'ours' : 'theirs') : '') + ', ' + own + ' engineers lay ' + what + ' in ' + nights + (q.fire && !q.both ? ', under fire.' : '.');
    else if (q.why === 'bank') t += cap(own) + ' engineers cannot build while ' + (mine ? 'the enemy holds' : 'we hold') + ' the far bank.';
    else t += 'The engineers who could build ' + what + ' have not come up yet.';
    return { k: 'down', s: 'Bridge down', t: t };
  }
  var TIRED = ['fresh', 'tired', 'worn', 'spent'], AMMO = ['no ammunition', 'short of ammunition', 'ammunition enough', 'full ammunition'];
  var SUP = { road: 'supplied by road', air: 'supplied from the air', cut: 'cut off' };
  var KIT = {      // one, or several with an s, unless it is written out
    br_sherman: 'Sherman', br_firefly: 'Firefly', br_cromwell: 'Cromwell', br_wasp: 'Wasp', br_carrier: 'carrier', br_daimler: 'armoured car troop', br_jeep: 'jeep', br_6pdr: '6-pounder', br_17pdr: '17-pounder', br_25pdr: '25-pounder', br_mortar3: '3-inch mortar', br_vickers: 'Vickers gun', br_piat: 'PIAT team', br_sapper: 'sapper section', br_sniper: 'sniper pair',
    us_57mm: '57 mm gun', us_mortar: '81 mm mortar', us_60mm: '60 mm mortar', us_para_mortar: '60 mm mortar', us_hmg: 'heavy machine gun', us_mg30: 'machine gun', us_bazooka: 'bazooka team', us_engineer: 'engineer squad', us_sniper: 'sniper team', us_jeep: 'jeep', us_fo: ['artillery observer', 'artillery observers'],
    ger_panther: 'Panther', ger_pz4: 'Panzer IV', ger_kt: ['Tiger II', 'Tiger IIs'], ger_tiger: 'Tiger', ger_stug: ['StuG III', 'StuG IIIs'], ger_stuh42: ['StuH 42', 'StuH 42s'], ger_hetzer: 'Hetzer', ger_251: 'half-track', ger_puma: 'Puma', ger_pak40: ['7.5 cm Pak', '7.5 cm Paks'], ger_flak88: ['8.8 cm Flak', '8.8 cm Flaks'], ger_flak38: ['2 cm Flak', '2 cm Flaks'], ger_leig: '7.5 cm infantry gun', ger_sig33: '15 cm infantry gun', ger_nebel: 'Nebelwerfer',
    ger_mortar: '8 cm mortar', ger_smg: 'heavy machine gun', ger_fjmg: 'machine gun', ger_schreck: 'Panzerschreck team', ger_faust: 'Panzerfaust team', ger_pion42: 'pioneer section', ger_flame: 'flamethrower team', ger_sniper2: 'sniper pair', ger_aufklarer: 'scout section',
  };
  var NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  /** "Three rifle platoons, two 3-inch mortars, 3 Shermans": what is left of a battlegroup, the infantry first. */
  function madeOf(f) {
    var A = Op(), T = (W.Squads && W.Squads.TEMPLATES) || {}, pl = 0, by = {}, seq = { armour: 1, atgun: 2, arty: 3, mortar: 4, mg: 5, at: 6, recon: 7, transport: 8, rifle: 0 };
    f.platoons.forEach(function (p) { if (p.slots.some(function (u) { var q = u && f.squads[u], t = q && T[q.t]; return t && t.cat === 'rifle' && !KIT[q.t] && A.count(q.men) > 2; })) pl++; });
    A.squadsOf(f).forEach(function (q) { var t = T[q.t], n = A.count(q.men); if (!t || t.cat === 'command' || !n || (t.cat === 'rifle' && !KIT[q.t])) return; by[q.t] = (by[q.t] || 0) + (A.isHull(q.t) ? n : 1); });
    var out = pl ? [NUM[pl] + ' rifle ' + (pl === 1 ? 'platoon' : 'platoons')] : [];
    Object.keys(by).sort(function (a, b) { return (seq[T[a].cat] || 0) - (seq[T[b].cat] || 0); }).forEach(function (t) { var k = KIT[t] || String(T[t].name).toLowerCase(), n = by[t], one = Array.isArray(k) ? k[0] : k, more = Array.isArray(k) ? k[1] : k === 'Nebelwerfer' ? k : k + 's'; out.push((T[t].cat === 'armour' ? n : NUM[n] || n) + ' ' + (n === 1 ? one : more)); });
    return out.length ? cap(out.join(', ')) + '.' : 'Nobody is left who can fight.';
  }
  /** How far the road is open, and how long it is. */
  function roadOpen(st, D) {
    var ax = (D.axis || {})[D.road ? D.road.side : 1] || [], s = D.road ? D.road.side : 1, sup = Op().supplied(st, s), km = 0, all = 0, last = null, cut = false;
    var L = function (a, b) { var r = null; D.links.forEach(function (l) { if ((l.a === a && l.b === b) || (l.a === b && l.b === a)) r = l; }); return r; };
    ax.forEach(function (n, i) { var l = i ? L(ax[i - 1], n) : null, k = l ? l.km || 0 : 0; all += k; if (!cut && sup[n] != null) { km += k; last = n; } else cut = true; });
    return { km: km, all: all, last: last, side: s };
  }

  // ---------------------------------------------------------------------------
  // THE PARTS OF THE SCREEN
  // ---------------------------------------------------------------------------
  function calendar(st, X) {
    var D = X.D, o = '';
    for (var d = 0; d < D.days; d++) {
      var t = Op().date(D, d), w = d <= st.day ? Op().weather(st, d) : null;
      o += '<li class="' + (d < st.day ? 'past' : d === st.day ? 'now' : 'next') + '"' + (w ? ' title="' + esc(w.sky) + '"' : '') + '><b>' + t.d + '</b>' + (w ? sky(w) : '<svg class="sky" viewBox="0 0 16 16"></svg>') + '</li>';
    }
    return '<ol class="op-cal" aria-label="The days of the operation">' + o + '</ol>';
  }

  /** The fronts at the left: north on top, each battlefield a rung, the road between them, and the bridge that carries it. */
  function ladders(st, X, ui) {
    var D = X.D, me = st.player, F = D.fronts.slice().sort(function (a, b) { return lat(X, b) - lat(X, a); });
    return F.map(function (f) {
      var q = Op().front(st, f.id), up = q.chain.slice().reverse(), o = '';
      up.forEach(function (r, i) {
        var below = up[i + 1], l = below ? linkOf(X, r.node, below.node) : null;
        var w = l && l.bridge ? bridgeWords(st, X, l.bridge) : null;
        o += rung(st, X, r, ui, false) + (l ? '<li class="lk' + (l.bridge ? ' br' : '') + (r.supplied && below.supplied ? ' open' : '') + '" aria-hidden="true"' + (l.bridge ? ' title="' + esc(cap(X.B[l.bridge].name) + ': ' + (!w ? 'standing' : w.k === 'down' ? 'down' : w.k === 'work' ? 'down. ' + w.s : w.s)) + '"' : '') + '>' + (l.bridge ? span(st, l.bridge) : '') + '</li>' : '');
      });
      q.flank.forEach(function (r) { o += rung(st, X, r, ui, true); });
      return '<section class="fr' + (ui.tab === f.id ? ' on' : '') + '"><button type="button" class="fr-h" data-do="tab" data-v="' + f.id + '"><b>' + esc(f.name) + '</b><span>' + esc((f.who || {})[me] || '') + '</span></button><ol>' + o + '</ol></section>';
    }).join('');
  }
  function lat(X, f) { var s = 0; f.chain.forEach(function (n) { s += X.N[n].at[1]; }); return s / f.chain.length; }
  function linkOf(X, a, b) { var r = null; X.adj[a].forEach(function (e) { if (e.to === b) r = e.l; }); return r; }
  /** The battlegroups at a place, a symbol each; `few`: one symbol a kind with its number, or the name beside them has no room. */
  function flags(X, ids, side, me, few) {
    var c = side === me ? 'own' : 'foe', kinds = [], seen = {};
    if (!few) return ids.map(function (id) { return arm(X.G[id], c); }).join('');
    ids.forEach(function (id) { var G = X.G[id], k = G.arm + (G.motor ? 1 : 0); if (!seen[k]) kinds.push(seen[k] = { G: G, n: 0 }); seen[k].n++; });
    return kinds.map(function (q) { return arm(q.G, c) + (q.n > 1 ? '<b class="' + c + '">' + q.n + '</b>' : ''); }).join('');
  }
  function rung(st, X, r, ui, flank) {
    var me = st.player, theirs = r.theirs.filter(function (id) { return Op().known(st, id); }), few = r.mine.length + theirs.length > 4, fight = st.phase === 'battles' ? st.battles.some(function (b) { return b.node === r.node && !b.done; }) : r.battle || r.contested;
    return '<li class="rg' + (flank ? ' flank' : '') + (r.contested ? ' con' : '') + (ui.node === r.node ? ' sel' : '') + '"><button type="button" data-do="node" data-v="' + r.node + '" title="' + esc(X.N[r.node].about || '') + '">' + ring(r.g, r.side, me) +
      '<span class="rg-n">' + esc(place(X.N[r.node])) + '</span><span class="rg-f">' + flags(X, r.mine, me, me, few) + flags(X, theirs, 0, me, few) + '</span>' + (fight ? '<em>fighting</em>' : '') + '</button></li>';
  }

  /** The situation in the morning. */
  function situation(st, X) {
    var D = X.D, me = st.player, A = Op(), t = A.date(D, st.day), w = A.weather(st), R = roadOpen(st, D), last = R.last && X.N[R.last], o = '';
    o += '<header class="pn-h"><h2>' + esc(t.text) + '</h2><p>Day ' + (st.day + 1) + ' of ' + D.days + '. ' + esc(D.sides[me].line) + '</p></header>';
    o += '<div class="fact">' + sky(w) + '<p><b>' + esc(w.sky) + '.</b> ' + esc(w.text) + '</p></div>';
    var pc = R.all ? R.km / R.all : 0;
    o += '<div class="road"><div class="road-t"><b>' + (R.side === me ? 'Our road is open' : 'Their road is open') + (last ? (last.source ? ' no further than ' : ' to ') + esc(named(last)) : ' nowhere') + '</b><span>' + R.km + ' of ' + R.all + ' km</span></div><div class="bar ' + (R.side === me ? 'own' : 'foe') + '"><i style="width:' + r1(pc * 100) + '%"></i></div></div>';
    // the first morning: what the map shows and how a day goes, for whoever has never seen it
    if (!st.day && st.phase === 'orders') o += '<h3>How it works</h3><ul class="nws how"><li>A ring on the map is a battlefield. Its ' + num(A.OBJ) + ' parts are its objectives, each in the colour of whoever holds it.</li>'
      + '<li>A flag is a battlegroup. The staff has given each of ours an order for today, and the arrows show it. Click a flag to change it.</li>'
      + '<li>Then issue the orders. Fight the battles you want to fight yourself, and leave the rest to the staff.</li>'
      + '<li>Ground stays taken, and losses stay lost. Whoever has fought is tired the next day and shorter of ammunition, more so with the road behind him closed.</li>'
      + '<li>Replacements and new squads are paid for with requisition. Each front has its own: open “The roll” on a battlegroup’s card.</li></ul>';
    // the bridges
    var br = Object.keys(X.B).map(function (id) {
      var B = X.B[id], b = st.bridges[id], h = A.holder(st, B.guard), w = bridgeWords(st, X, id), s = b.st === 'blown' ? 'down' : b.st === 'bailey' ? (B.bailey && B.bailey.what || 'rebuilt') : 'standing';
      var c = A.charge(st, id, me), two = B.many ? 'them' : 'it';
      return '<li>' + span(st, id) + '<b>' + esc(cap(B.name)) + '</b><span>' + esc(s) + '</span><em class="' + (h === me ? 'own' : h ? 'foe' : '') + '">' + (h === me ? 'ours' : h ? 'theirs' : 'nobody’s') + '</em>' +
        (c == null ? '' : c === 'ban' ? '<p class="chg dim">' + esc(B.ban[me]) + '</p>' : '<div class="chg"><button type="button" role="checkbox" class="ck" aria-checked="' + c + '" aria-label="' + esc('Blow ' + B.name + ' if we lose ' + two) + '" data-do="charge" data-v="' + id + '" data-on="' + (c ? 0 : 1) + '"></button>The charges are laid: ' + (c ? 'blow ' + two + ' if we lose ' + two : 'leave ' + two + ' standing, whatever happens') + '</div>') + (w && w.t ? '<p class="chg dim">' + esc(w.t) + '</p>' : '') + '</li>';
    }).join('');
    if (br) o += '<h3>The bridges</h3><ul class="brs">' + br + '</ul>';
    var news = st.news.filter(function (n) { return n.day >= st.day - 1 && (n.side === me || !n.group || A.known(st, n.group)); });
    // (red: bad for us; blue: good for us, our own reinforcements too; grey: somebody moved. A long day drops the moves, never the rest)
    var LOSS = { gone: 1, back: 1, late: 1, off: 1 }, GAIN = { field: 1, bridge: 1, take: 1, held: 1, blown: 1, foot: 1 }, MOVE = { come: 1, on: 1, march: 1, work: 1 };
    var weight = function (n) { var bad = n.side === me ? LOSS[n.kind] : GAIN[n.kind]; return bad ? (n.kind === 'field' ? 0 : n.kind === 'bridge' || n.kind === 'blown' ? 1 : n.kind === 'gone' ? 2 : n.kind === 'late' ? 4 : 3) : MOVE[n.kind] && !(n.kind === 'come' && n.side === me) ? 9 : 5; };
    news = news.filter(function (n, i) { return !n.group || !news.some(function (m, j) { return j > i && m.group === n.group && m.kind === n.kind; }); }).map(function (n, i) { return { n: n, i: i, w: weight(n) }; }).sort(function (a, b) { return a.w - b.w || a.i - b.i; }).filter(function (q, i) { return i < 14 || q.w < 9; }).map(function (q) { return { text: q.n.text, c: q.w < 5 ? 'foe' : q.w > 5 ? '' : 'own' }; });
    o += '<h3>' + (st.day ? 'Since yesterday' : 'This morning') + '</h3>' + (news.length ? '<ul class="nws">' + news.map(function (n) { return '<li class="' + n.c + '">' + esc(n.text) + '</li>'; }).join('') + '</ul>' : '<p class="dim">' + esc(D.blurb || '') + '</p>');
    var due = D.groups.filter(function (G) { return G.side === me && A.awaited(st, G.id); }).sort(function (a, b) { return a.day - b.day; });
    if (due.length) o += '<h3>Still to come</h3><ul class="due">' + due.map(function (G) { var late = G.day < st.day; return '<li>' + arm(G, 'own') + '<b>' + esc(G.name) + '</b><span>' + (G.by === 'air' ? 'by air to ' : 'to ') + esc(named(X.N[G.at])) + '</span><em>' + (late ? G.by === 'air' ? 'waiting for the weather' : 'waiting for the road' : esc(A.date(D, G.day).short || 'day ' + (G.day + 1))) + '</em></li>'; }).join('') + '</ul>';
    return o;
  }

  /** One front: its battlegroups and what each is to do today. */
  function frontPanel(st, X, ui) {
    var A = Op(), me = st.player, f = X.F[ui.tab], q = A.front(st, f.id), rows = q.chain.concat(q.flank), mine = [], theirs = [];
    rows.slice().reverse().forEach(function (r) { mine = mine.concat(r.mine); theirs = theirs.concat(r.theirs.filter(function (id) { return A.known(st, id); })); });
    // in the assembly areas behind this front
    X.order.forEach(function (id) { var g = st.groups[id], G = X.G[id]; if (!A.here(st, id) || !X.N[g.at].source || mine.indexOf(id) >= 0 || theirs.indexOf(id) >= 0) return; if (!X.adj[g.at].some(function (e) { return X.N[e.to].front === f.id; })) return; if (G.side === me) mine.push(id); else if (A.known(st, id)) theirs.push(id); });
    var o = '<header class="pn-h"><h2>' + esc(f.name) + '</h2><p>' + esc(f.text || '') + '</p></header>';
    o += '<div class="facts"><span title="It pays for replacements and new squads: see The roll of a battlegroup"><b>' + (st.unlimited ? 'no limit' : Math.floor(q.rp)) + '</b> requisition</span><span><b>' + mine.length + '</b> ' + (mine.length === 1 ? 'battlegroup' : 'battlegroups') + '</span><span class="' + (q.open ? 'good' : 'warn') + '">' + (q.open ? 'the road reaches it' : 'no road to it yet') + '</span></div>';
    o += mine.length ? mine.map(function (id) { return groupCard(st, X, id, ui); }).join('') : '<p class="dim">None of ours is on this front today.</p>';
    if (theirs.length) o += '<h3>Seen in front of us</h3><ul class="foes">' + theirs.map(function (id) { var G = X.G[id], g = st.groups[id], h = A.health(g.force); return '<li>' + arm(G, 'foe') + '<b>' + esc(G.name) + '</b><span>' + esc(place(X.N[g.at])) + '</span><em>' + (h > 0.75 ? 'strong' : h > 0.45 ? 'worn down' : 'weak') + '</em></li>'; }).join('') + '</ul>';
    return o;
  }

  function groupCard(st, X, id, ui) {
    var A = Op(), G = X.G[id], g = st.groups[id], f = g.force, h = Math.round(A.health(f) * 100), N = X.N[g.at], opts = st.phase === 'orders' ? A.options(st, id) : [], cur = g.order;
    var all = A.headsOf(f), men = all.men, con = A.contested(st, g.at), num = function (n, one) { return n ? '<span><b>' + n + '</b> ' + (n === 1 ? one : one + 's') + '</span>' : ''; };
    var same = function (o) { return cur && cur.k === o.k && (cur.to === o.to || o.k === 'hold' || o.k === 'rest'); };
    var rank = { attack: 0, hold: 1, move: 2, rest: 3 };
    opts = opts.slice().sort(function (a, b) { return rank[a.k] - rank[b.k]; });
    var stop = !G.motor || st.phase !== 'orders' ? '' : X.adj[g.at].map(function (e) { var w = e.l.bridge && bridgeWords(st, X, e.l.bridge); return w && w.k !== 'bailey' ? cap(X.B[e.l.bridge].name) + (X.B[e.l.bridge].many ? ' are' : ' is') + ' down: no vehicles to ' + named(X.N[e.to]) + (w.k === 'work' ? ' before ' + w.s.replace(/^.* on /, '') : '') + '.' : ''; }).filter(Boolean).join(' ');
    return '<article class="og' + (ui.gid === id ? ' sel' : '') + '" data-g="' + id + '"><button type="button" class="og-h" data-do="group" data-v="' + id + '">' + arm(G, 'own') + '<b>' + esc(G.name) + '</b><span>' + (con ? 'fighting at ' : N.source ? 'waiting at ' : 'at ') + esc(named(N)) + '</span></button>' +
      '<div class="og-s"><span class="hp" title="Strength against establishment"><i style="width:' + h + '%" class="' + (h > 70 ? '' : h > 40 ? 'mid' : 'low') + '"></i></span>' + (men || !(all.veh + all.gun) ? '<span><b>' + men + '</b> men</span>' : '') + num(all.veh, 'vehicle') + num(all.gun, 'gun') +
      '<span title="' + AMMO[g.ammo] + '">' + pips(g.ammo, 3, g.ammo < 2 ? 'low' : '') + ' ammunition</span><span class="' + (g.tired > 1 ? 'warn' : '') + '">' + TIRED[g.tired] + '</span><span class="' + (g.sup === 'cut' ? 'bad' : '') + '">' + SUP[g.sup] + '</span></div><p class="og-k">' + esc(madeOf(f)) + ' <button type="button" class="lnk" data-do="force" data-v="' + id + '" aria-expanded="' + (ui.force === id) + '">' + (ui.force === id ? 'Close the roll' : 'The roll') + '</button></p>' + (ui.force === id ? '<div class="fg in">' + force(st, X, id, null, ui) + '</div>' : '') +
      (st.phase === 'orders' ? '<div class="og-o" role="group" aria-label="Orders for ' + esc(G.name) + '">' + opts.map(function (o) { return '<button type="button" class="' + o.k + (same(o) ? ' on' : '') + '" aria-pressed="' + !!same(o) + '" data-do="order" data-g="' + id + '" data-k="' + o.k + '" data-to="' + o.to + '"' + (o.empty ? ' title="Nobody has been seen there"' : o.joins ? ' title="Joins the fight there"' : '') + '>' + esc(orderText(X, o)) + '</button>'; }).join('') + '</div>' + (stop ? '<p class="og-w">' + esc(stop) + '</p>' : '') : '') + (G.text && (ui.gid === id || g.since === st.day) ? '<p class="og-t">' + esc(G.text) + '</p>' : '') + '</article>';
  }

  /** Who cannot get out of a fight, and what another battle of the same day has just done about it. '' when there is nothing to say. */
  function roadLine(b, me) {
    if (b.done || !b.att || (!b.cut && !b.turned)) return '';
    var us = b.att !== me, who = us ? 'us' : 'them', t = b.turned === 'shut' ? 'The road behind ' + who + ' was closed today: ' + (us ? 'nobody gets out.' : 'they cannot get out.') : b.turned === 'open' ? 'The road behind ' + who + ' is open again since this morning.' : us ? 'We are cut off there.' : 'They are cut off there.';
    return '<p class="' + (us === !!b.cut ? 'bad' : 'good') + '">' + t + '</p>';
  }
  /** A battle left to the staff, and how they are to fight it. */
  var WAYS = {
    att: [[1, 'Press on', 'More ground, and more men lost'], [0, 'Attack', 'As the staff would fight it'], [-1, 'Spare the men', 'Stop early: less ground, fewer men lost']],
    def: [[1, 'Hold at any price', 'More ground kept, and more men lost'], [0, 'Hold', 'As the staff would fight it'], [-1, 'Give ground', 'Fall back in time: less ground, fewer men lost']],
  };
  /** What the place is about, for this side in this battle; `again` where it was ours before and has to be taken back. */
  function briefOf(st, N, b, me) { var q = (N.brief || {})[me] || {}, d = st.firsts[b.node + ':' + me]; return b.att !== me ? q.def || '' : q.again && d != null && d < st.day ? q.again : q.att || ''; }
  /** Is there a field to lead him to? (`ui.can`: a test's word for it) */
  function able(ui) { return !!(ui && ui.can) || !!(S && S.hooks.fight); }
  /** The day's battles he can take command of himself: they have a map. */
  function mine(st, can) { return can ? st.battles.filter(function (b) { return b.map; }) : []; }
  /** ON THE FIRST AFTERNOON, before anything is fought: which of the battles that have a map is the best to begin with. Where we are strongest: at Son three plain arrows are enough, at Oosterbeek a
   *  newcomer loses a third of his men in ten minutes. Null when there is nothing to choose, or he has seen a battle already. */
  function begin(st, own) {
    if (st.day || own.length < 2 || st.battles.some(function (b) { return b.done; })) return null;
    var me = st.player, adv = function (b) { return b.att === me ? b.odds : b.att ? 1 / Math.max(0.01, b.odds) : 1; };
    return own.slice().sort(function (a, b) { return adv(b) - adv(a); })[0];
  }
  /** What he can do about them, in a sentence. */
  function chances(st, X, can) {
    var left = st.battles.filter(function (b) { return !b.done; }), own = can ? left.filter(function (b) { return b.map; }) : [], at = [];
    if (!st.battles.length) return 'A quiet day. The night comes next.';
    if (!left.length) return 'All of them are decided. The night comes next.';
    if (!own.length) return 'No battlefield ' + (left.length < st.battles.length ? 'that is left' : 'of today') + ' has a map yet: the staff fights ' + (left.length === 1 ? 'it' : 'them all') + ', by the rules.';
    own.forEach(function (b) { var n = named(X.N[b.node]); if (at.indexOf(n) < 0) at.push(n); });
    return 'You can take command at ' + at.join(', ').replace(/, ([^,]*)$/, ' and $1') + (own.length < left.length ? '. The staff fights the rest.' : ', or leave ' + (own.length > 1 ? 'them' : 'it') + ' to the staff.');
  }
  /** What the orders came to: the day's battles. */
  function battlesPanel(st, X, ui) {
    var A = Op(), D = X.D, me = st.player, left = st.battles.filter(function (b) { return !b.done; }).length;
    var can = able(ui), own = left ? mine(st, can) : [], rest = st.battles.filter(function (b) { return own.indexOf(b) < 0; }), two = own.length && rest.length, first = begin(st, own);
    if (first) own = [first].concat(own.filter(function (b) { return b !== first; }));
    var o = '<header class="pn-h"><h2>' + (st.battles.length ? many(st.battles.length, 'battle') + ' today' : 'No battle today') + '</h2><p>' + esc(chances(st, X, can)) + '</p></header>';
    if (!left && D.history && D.history.days && D.history.days[st.day]) o += '<h3>The same day in 1944</h3><p class="dim" style="margin-bottom:12px">' + esc(D.history.days[st.day]) + '</p>';
    // by the clock, but what he can fight himself stands first while anything is left to fight: at the end of the list it lay below the edge of the page
    return o + (two ? '<h3>For you, if you like</h3>' : '') + own.map(one).join('') + (two ? '<h3>For the staff</h3>' : '') + rest.map(one).join('');
    function one(b) {
      var N = X.N[b.node], att = b.att, them = facing(st, b, A.foe(me)), who = function (s) { return b.sides[s].map(function (id) { return arm(X.G[id], s === me ? 'own' : 'foe') + esc(X.G[id].name); }).join('<br>'); }, has = !!b.map, hr = Math.floor(b.hour / 60), mi = Math.round(b.hour % 60);
      return '<article class="bt' + (b.done ? ' done' : '') + '"><h4><span>' + esc(A.placeOf(st, b).title) + '</span><time>' + hr + '.' + (mi < 10 ? '0' : '') + mi + '</time></h4>' + (b === first ? '<p class="bg1">A good one to begin with.</p>' : '') + '<div class="bt-s"><div><small>' + (att === me ? 'We attack' : att ? 'We defend' : 'Both attack') + '</small>' + who(me) + (b.done ? '' : '<i class="bt-n">' + heads(going(st, b, A.field(st, b, me))) + '</i>') + '</div><div><small>' + (att === me ? 'They defend' : att ? 'They attack' : '') + '</small>' + who(A.foe(me)) + (b.done ? '' : '<i class="bt-n">' + facingWords(them) + '</i>') + '</div></div>' +
        (b.done ? '<button type="button" class="lnk" data-do="report" data-v="' + b.id + '">The report</button><p class="res ' + (b.done.won === me ? 'good' : b.done.won ? 'bad' : '') + '">' + esc(b.done.text.join(' ')) + '</p>'
          : '<p class="dim">' + esc(briefOf(st, N, b, me)) + '</p>' + roadLine(b, me) + '<div class="bt-b">' + (has && can ? '<button type="button" class="pri" data-do="fight" data-v="' + b.id + '">Take command</button>' : '<span class="nomap">No map of this place yet: the staff fights it, by the rules. Tell them how.</span>') + '<span class="bt-l">' + (has && can ? 'or the staff:' : '') + '</span>' + WAYS[att === me ? 'att' : 'def'].map(function (w) { return '<button type="button" data-do="resolve" data-v="' + b.id + '" data-p="' + w[0] + '" title="' + esc(w[2]) + '">' + esc(w[1]) + '</button>'; }).join('') + '</div>') + '</article>';
    }
  }

  // ---------------------------------------------------------------------------
  // THE PAGES: before a battle, after it, the end of the campaign
  // ---------------------------------------------------------------------------
  var GRADE = ['Green', 'Trained', 'Veteran'];
  function clock(m) { var h = Math.floor(m / 60) % 24, q = Math.round(m % 60); return h + '.' + (q < 10 ? '0' : '') + q; }
  function when(st, b) { return Op().date(Op().get(st.op).D, st.day).text + ', ' + clock(b.hour); }
  /** One squad: does it go, who leads it, what is left of it, and what it costs to make good. */
  function squadRow(st, X, gid, q, on) {
    var A = Op(), n = A.count(q.men), full = A.count(q.est), c = A.costOf(q), P = A.purse(st, gid), hull = A.isHull(q.t), cut = st.groups[gid].sup === 'cut' && !st.unlimited, can = P && P.rp >= c && !cut;
    return '<li class="sq' + (on === false ? ' off' : '') + '">' + (on == null ? '' : '<button type="button" class="ck" role="checkbox" aria-checked="' + !!on + '" aria-label="' + esc(q.name) + ' takes the field" data-do="squad" data-g="' + gid + '" data-v="' + q.uid + '" data-on="' + (on ? 0 : 1) + '"></button>') +
      '<b>' + esc(q.name) + '</b><span class="ld">' + esc(q.lead || '') + (q.medals.length ? '<i title="' + esc(q.medals.join(', ')) + '">' + esc(q.medals[q.medals.length - 1]) + '</i>' : '') + '</span><span class="gr g' + q.vet + '">' + GRADE[q.vet] + '</span>' +
      '<em class="' + (n < full * 0.5 ? 'bad' : n < full ? 'warn' : '') + '">' + (hull && full === 1 ? (n ? 'ready' : 'lost') : n + ' of ' + full) + '</em>' +
      (c ? '<button type="button" class="buy" data-do="replace" data-g="' + gid + '" data-v="' + q.uid + '"' + (can ? '' : ' disabled') + ' title="' + (cut ? 'Cut off: nothing gets through' : can ? 'Bring it back to strength' : 'Not enough requisition') + '">Fill up <b>' + (st.unlimited ? '' : c) + '</b></button>' : '<span class="buy"></span>') + '</li>';
  }
  /** A battlegroup's squads by platoon, and what may be asked for. */
  function force(st, X, gid, F, ui) {
    var A = Op(), f = st.groups[gid].force, P = A.purse(st, gid), o = '', gaps = A.squadsOf(f).filter(function (q) { return A.costOf(q) > 0; }).length;
    if (gaps) o += '<p class="dim rq">' + (st.groups[gid].sup === 'cut' && !st.unlimited ? 'Cut off: no replacements and no new squads get through.' : st.unlimited ? '“Fill up” brings a squad back to strength.' : '“Fill up” brings a squad back to strength for the requisition shown beside it. This front has ' + (P ? Math.floor(P.rp) : 0) + ' in hand.') + '</p>';
    f.platoons.forEach(function (p) {
      var rows = p.slots.map(function (u) { return u && f.squads[u]; }).filter(Boolean), gap = p.add ? 0 : p.slots.length - rows.length;
      if (rows.length || gap) o += '<section class="pl"><h5>' + esc(p.name) + (gap ? '<em>' + (gap === 1 ? 'one place empty' : gap + ' places empty') + '</em>' : '') + '</h5><ul>' + rows.map(function (q) { return squadRow(st, X, gid, q, F ? !!F[q.uid] : null); }).join('') + '</ul></section>';
    });
    var C = A.catalogue(st, gid), open = ui.more === gid;
    if (C.length) {
      o += '<button type="button" class="ask" data-do="more" data-v="' + gid + '" aria-expanded="' + open + '">' + (open ? 'Close the list' : 'Ask for more squads') + '<span>' + (st.unlimited ? 'no limit' : P ? Math.floor(P.rp) + ' requisition in hand' : 'nothing gets through') + '</span></button>';
      if (open) o += '<ul class="cat">' + C.map(function (c) { return '<li><b>' + esc(c.name) + '</b><span>' + (A.isHull(c.t) ? '' : many(c.men.length, 'man', 'men') + ', ') + c.have + ' of ' + c.max + ' here</span>' + (c.why ? '<em>' + esc(c.why) + '</em>' : '<button type="button" class="buy" data-do="buy" data-g="' + gid + '" data-v="' + c.t + '">Take it <b>' + (st.unlimited ? '' : c.rp) + '</b></button>') + '</li>'; }).join('') + '</ul>';
    }
    return o;
  }
  // ---------------------------------------------------------------------------
  // THE PLAN OF A BATTLEFIELD, drawn from its own map: the cells its houses, streets and water stand on
  // ---------------------------------------------------------------------------
  /** The outline of the cells of an n by n field where `on(i)`, as an SVG path. `soft`: water and woods, their banks drawn round; otherwise
   *  square to the cell, as the houses stand. */
  function outline(n, on, soft) {
    var w = n + 1, E = new Uint8Array(w * w), DX = [1, 0, -1, 0], DZ = [0, 1, 0, -1], o = '', x, z, i;
    for (z = 0; z < n; z++) for (x = 0; x < n; x++) {
      i = z * n + x; if (!on(i)) continue;
      if (!z || !on(i - n)) E[z * w + x] |= 1;
      if (x === n - 1 || !on(i + 1)) E[z * w + x + 1] |= 2;
      if (z === n - 1 || !on(i + n)) E[(z + 1) * w + x + 1] |= 4;
      if (!x || !on(i - 1)) E[(z + 1) * w + x] |= 8;
    }
    for (i = 0; i < E.length; i++) while (E[i]) {
      var X = [], Z = [], D = [], v = i, d = 0, k, j;
      while (!(E[v] >> d & 1)) d++;
      while (d >= 0) {
        E[v] &= ~(1 << d); X.push(v % w); Z.push((v / w) | 0); D.push(d); v += DX[d] + DZ[d] * w;
        for (k = 0, j = -1; k < 3 && j < 0; k++) { var c = (d + [1, 0, 3][k]) & 3; if (E[v] >> c & 1) j = c; }      // the right-hand turn first: cells that touch at a corner stay two
        d = j;
      }
      o += soft && X.length > 16 ? rounded(X, Z, n) : squared(X, Z, D);
    }
    return o;
  }
  function squared(X, Z, D) {
    var m = X.length, s = 0, o = '', i, run = 0, d;
    while (s < m && D[s] === D[(s + m - 1) % m]) s++;
    s %= m; o = 'M' + X[s] + ' ' + Z[s]; d = D[s];
    for (i = 0; i <= m; i++) {
      var e = i < m ? D[(s + i) % m] : -1;
      if (e !== d) { if (i < m) o += (d & 1 ? 'v' : 'h') + (d > 1 ? -run : run); d = e; run = 0; }
      run++;
    }
    return o + 'z';
  }
  function rounded(X, Z, n) {
    var m = X.length, r, q, o = '', px = 0, pz = 0, first = true, hem = function (i) { return (X[i] === 0 || X[i] === n ? 1 : 0) + (Z[i] === 0 || Z[i] === n ? 2 : 0); };
    var P = X.map(Number), Q = Z.map(Number);
    for (r = 0; r < 2; r++) {
      var A = [], B = [];
      for (var i = 0; i < m; i++) { var a = 0, b = 0; for (q = -4; q <= 4; q++) { var j = (i + q + m) % m; a += P[j]; b += Q[j]; } var h = hem(i); A.push(h & 1 ? X[i] : a / 9); B.push(h & 2 ? Z[i] : b / 9); }
      P = A; Q = B;
    }
    for (i = 0; i < m; i++) {
      if (i % 3 && hem(i) !== 3 && hem(i) === hem((i + 1) % m) && hem(i) === hem((i + m - 1) % m)) continue;
      var x = Math.round(P[i] * 10), z = Math.round(Q[i] * 10);
      o += first ? 'M' + x / 10 + ' ' + z / 10 : 'l' + (x - px) / 10 + ' ' + (z - pz) / 10; px = x; pz = z; first = false;
    }
    return o + 'z';
  }
  var GROUNDS = {}, BRIDGE = /bridge|viaduct|ramp/;
  /** The printed part: woods, water, streets, houses, the bridges and the railway of one city map. */
  function ground(key) {
    if (GROUNDS[key]) return GROUNDS[key];
    var C = W.CityMap122 && W.CityMap122.open(key); if (!C) return '';
    var n = C.N, K = C.kind, V = C.cov, D = C.D, P = function (cls, on, soft) { var d = outline(n, on, soft); return d ? '<path class="' + cls + '" d="' + d + '"/>' : ''; }, wet = function (i) { return K[i] === 4; };
    var o = P('g-wood', function (i) { return K[i] === 3 || (V && K[i] === 7 && (V[i] === 1 || V[i] === 5)); }, true) + P('g-water', wet, true)
      + P('g-street', function (i) { return K[i] === 1 || K[i] === 2 || K[i] === 6; }) + P('g-yards', function (i) { return K[i] === 5; })
      + P('g-house', function (i) { return K[i] === 0; }) + P('g-public', function (i) { return K[i] === 9 || K[i] === 8; }) + P('g-bank', wet, true);
    (D.tracks || []).forEach(function (t) { var d = ''; for (var i = 0; i < t.length; i += 2) d += (i ? 'L' : 'M') + (+t[i]).toFixed(1) + ' ' + (+t[i + 1]).toFixed(1); o += '<path class="g-rail" d="' + d + '"/><path class="g-ties" d="' + d + '"/>'; });
    (D.landmarks || []).forEach(function (q) { if (BRIDGE.test(q.id)) o += '<rect class="g-bridge" x="' + -q.w / 2 + '" y="' + -q.d / 2 + '" width="' + q.w + '" height="' + q.d + '" transform="translate(' + q.x + ' ' + q.z + ')' + (q.opts && q.opts.turn ? ' rotate(' + -q.opts.turn + ')' : '') + '"/>'; });
    return (GROUNDS[key] = o);
  }
  /** The ground of this battle, who holds what on it, and where each side starts. `p` is `OpLive122.plan(st, b)`. */
  function planOf(st, p, at) {
    if (!p) return '<p class="dim">Nobody has drawn a plan of this ground.</p>';
    var me = st.player, n = p.n, o = '', cls = function (s) { return s === me ? 'own' : s ? 'foe' : 'nob'; }, pc = function (v) { return (v / n * 100).toFixed(2) + '%'; }, len = [100, 200, 250, 500].filter(function (m) { return m / 6 / n < 0.22; }).pop() || 100;
    var zone = function (rs) { return outline(n, function (i) { var x = i % n + 0.5, z = ((i / n) | 0) + 0.5; return rs.some(function (r) { return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1; }); }); };
    o += '<figure class="gp"><div class="gp-s"><svg viewBox="0 0 ' + n + ' ' + n + '" aria-hidden="true"><defs>' + ['own', 'foe'].map(function (c, i) { return '<pattern id="gp-' + c + '" width="' + n / 60 + '" height="' + n / 60 + '" patternUnits="userSpaceOnUse" patternTransform="rotate(' + (i ? -45 : 45) + ')"><rect class="h-' + c + '" width="' + n / 190 + '" height="' + n / 60 + '"/></pattern>'; }).join('') + '</defs>' + ground(p.city)
      + (p.Z ? [1, 2].map(function (s) { return p.Z[s] && p.Z[s].length ? '<path class="gz ' + cls(s) + '" d="' + zone(p.Z[s]) + '"/>' : ''; }).join('') : '') + '</svg>';
    o += p.F.map(function (f) { return '<i class="ob ' + cls(f.own) + '" style="left:' + pc(f.x) + ';top:' + pc(f.z) + '" title="' + esc(f.name) + '">' + esc(f.tag) + '</i>'; }).join('') + '<span class="gp-m"><i style="width:' + (len / 6 / n * 100).toFixed(2) + '%"></i>' + len + ' metres</span></div>';
    o += '<figcaption>' + (p.Z ? '<span class="own">where we start</span><span class="foe">where they start</span>' : '<span>The start lines are drawn on the ground when we get there.</span>') + '</figcaption><ul class="obs">' + p.F.map(function (f) { return '<li><i class="ob ' + cls(f.own) + '">' + esc(f.tag) + '</i>' + esc(cap(f.name)) + (f.key && p.rule && p.rule.kind !== 'column' && p.rule.kind !== 'exit' && !p.rule.any ? '<em>' + (at ? 'must be taken' : 'must be held') + '</em>' : '') + '</li>'; }).join('') + '</ul></figure>';
    return o;
  }
  /** How a battlegroup goes into it: what the days before have left it. The words follow what `OpLive122.asTheyAre` does on the field. */
  function condition(g) {
    var a = g.ammo, t = g.tired;
    return '<p class="fg-c">' + (a > 2 ? 'Full ammunition' : '<span class="' + (a < 2 ? 'warn' : '') + '">' + ['Hardly any ammunition: three rounds in ten', 'Short of ammunition: six rounds in ten', 'Ammunition for the day: nine rounds in ten'][a] + '</span>') +
      '. ' + (t < 1 ? 'Rested' : '<span class="' + (t > 1 ? 'warn' : '') + '">' + ['', 'Tired', 'Worn: they will break sooner', 'Spent: they will not stand much'][t] + '</span>') + '.</p>';
  }
  var NUM = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  function num(n) { return NUM[n] || String(n); }
  /** HOW IT IS DECIDED, for somebody who has never fought one: the rule the field itself goes by (`rule` of `OpLive122.plan`), which objective it hangs on,
   *  what a part of it is worth, and when either side has had enough (`DAY` in oplive122.js: a third of an attack, four in ten of a defence). */
  function decided(N, b, me, P) {
    var R = P && P.rule, at = b.att === me, here = esc(named(N)), k = R && R.key, key = k ? '<b>' + esc(k.tag) + '</b>, ' + esc(k.name) : '', o = '',
      time = { 90: 'a minute and a half', 120: 'two minutes', 150: 'two and a half minutes', 180: 'three minutes' }[R && R.hold] || 'some minutes', first = !(b.g0 || [0, 0])[(b.att || 1) - 1], foot = at ? 'If it comes to less, a foothold counts: with two objectives ' + (first ? 'more than we start with' : 'in our hands at the end') + ', the fight goes on from there tomorrow. With fewer we are back where we started.'
        : 'If they ' + (first ? 'end with two objectives more than they start with' : 'still hold two objectives at the end') + ', the fight goes on from there tomorrow. With fewer they are thrown back.';
    if (!b.att) o = 'Both of us want ' + here + ', and nobody has it yet. Whoever holds most of the objectives has it tonight.';
    else if (!R) o = (at ? 'Take most of the objectives and ' + here + ' is ours. ' : 'Hold most of the objectives and ' + here + ' stays ours. ') + foot;
    else if (R.kind === 'exit') o = (at ? 'We have to break through: three in ten of our strength have to get off the field by the strip at the far edge that is marked “the way out”. A vehicle counts for four men. Then ' + here + ' is ours. '
      : 'They want to break through: three in ten of their strength have to get off the field at our end. A vehicle counts for four men. If they cannot, ' + here + ' stays ours. ') + foot;
    else if (R.kind === 'column') o = at ? 'We drive through in one column, and at least half of it has to come out at the far end. When less than half can go on, it has failed.' : 'They come along the road in one column. Let it drive in between us, then stop it: when less than half of it can go on, it has failed and ' + here + ' stays ours.';
    else if (R.kind === 'keep') o = 'Everything hangs on ' + (key || 'one objective, the one the orders on the field name') + '. ' + (at ? 'Take it, hold it for ' + time + ', and ' + here + ' is ours. ' : 'If they take it and hold it for ' + time + ', ' + here + ' is lost. ') + foot;
    else {
      var rest = num(R.need - (key ? 1 : 0)), of = ' of the ' + num(R.of) + ' objectives ' + (at ? 'they hold' : 'we hold');
      var what = key ? key + (R.need > 1 ? ', and ' + rest + ' more' + of : '') : rest + of + (R.any ? '' : ', the one the orders on the field name among them');
      o = at ? 'Take ' + what + '. Hold ' + (R.need > 1 ? 'them' : 'it') + ' for ' + time + ' and ' + here + ' is ours. ' + foot : 'They have to take ' + what + ', and hold ' + (R.need > 1 ? 'them' : 'it') + ' for ' + time + '. If they cannot, ' + here + ' stays ours. ' + foot;
    }
    return '<p>By ground, not by kills. ' + o + '</p><p>' + (at || !b.att ? 'They pull out when four in ten of them are down, we are in among them and a road is open to them. You may break off whenever you like: the men walk back, under fire.</p><p>Your platoons go where your arrows send them. Whoever has none stays where he is, unless you press Auto: then your staff leads him.'
      : 'They break off when a third of them are down and they get no further, and walk back under our fire. ' + (b.cut ? 'We cannot leave: the road behind us is closed.' : 'You may pull out whenever you like.')) + '</p>';
  }
  /** IN HIS FIRST BRIEFING: where the button is that hands his men to the staff. It is off when a battle of the campaign begins (`auto` in oplive122.js), and on everywhere else in the game. */
  function autoLine(st, goes) {
    if (st.log.some(function (l) { return l.by === 'live'; })) return '';
    return '<p>' + (goes ? 'Auto is off when the battle begins. You switch it on' : 'Your men stay where you place them until you move them. If your staff is to lead them, switch on Auto') + ' with the button of that name, in the bar at the top of the screen.</p>';
  }
  /** What a battle has left of battlegroup `id`, in words. */
  function shape(st, X, id) {
    var g = st.groups[id], n, h; if (!g || !g.force) return '';
    if (g.st === 'gone') { n = g.end && g.end.how === 'captured' ? g.end.men : 0; return X.G[id].name + (X.G[id].many ? ' are' : ' is') + ' gone' + (n > 1 ? ': the ' + n + ' men who were left are prisoners.' : n ? ': the last man is a prisoner.' : '.'); }
    n = Op().menIn(g.force); h = Op().health(g.force); var v = Op().hullsIn(g.force), pl = X.G[id].many, them = pl ? 'them' : 'it';   // (a troop of tanks has no men to count)
    return X.G[id].name + ': ' + (n ? many(n, 'man', 'men') : v ? many(v, 'vehicle', 'vehicles') : 'nobody') + ' fit to fight. ' + (h > 0.75 ? 'Ready for another day.' : h > 0.45 ? 'Worn down: ' + (pl ? 'they' : 'it') + ' can hold, but an attack would be hard.' : h > 0.15 ? 'Weak: rest ' + them + ', or bring ' + them + ' up to strength.' : 'Finished, until replacements come.');
  }
  /** Before the battle: what is asked, who is there, what helps us, and who goes. */
  function battlePage(st, X, b, ui) {
    var A = Op(), me = st.player, N = X.N[b.node], at = b.att === me, w = A.weather(st), t = briefOf(st, N, b, me) || N.about || '', F = A.field(st, b, me), T = W.FIRE_SUPPORT_TABLE || {}, by = (b.fire && b.fire[me].by) || {}, gun = function (k) { return A.GUNS[k] || T[k] || { name: k }; }, sup = b.support[me] || {}, keys = Object.keys(sup).filter(function (k) { return sup[k] > 0; });
    var o = '<div class="pg-a"><header class="pn-h"><h2>' + esc(A.placeOf(st, b).title) + '</h2><p>' + esc(when(st, b)) + '. ' + esc(w.sky) + '.</p></header><p class="task">' + esc(t) + '</p>' + roadLine(b, me);
    var P = W.OpLive122 && W.OpLive122.plan ? W.OpLive122.plan(st, b) : null;
    o += '<h3>How it is decided</h3>' + decided(N, b, me, P) + autoLine(st, at || !b.att);
    var foes = b.sides[A.foe(me)].filter(function (id) { return A.known(st, id); }), hid = b.sides[A.foe(me)].length - foes.length;
    o += '<h3>In front of us</h3>' + (foes.length ? '<ul class="foes">' + foes.map(function (id) { var g = st.groups[id].force, h = A.health(g), n = Math.round(A.menIn(g) / 20) * 20, v = A.hullsIn(g); return '<li>' + arm(X.G[id], 'foe') + '<b>' + esc(X.G[id].name) + '</b><span>' + (n ? 'about ' + n + ' men' + (v > 2 ? ', with armour or guns' : '') : v ? 'armour or guns, few men or none' : 'a handful of men') + '</span><em>' + (h > 0.75 ? 'strong' : h > 0.45 ? 'worn down' : 'weak') + '</em></li>'; }).join('') + '</ul>' : '') + (hid ? '<p class="dim">' + (foes.length ? 'There may be more of them.' : 'Nobody has been seen there yet.') + '</p>' : '');
    var us = going(st, b, F), them = facing(st, b, A.foe(me));
    o += '<p>' + 'We are ' + heads(us) + (them.n ? ' against ' + facingWords(them) : '') + '.' + (at && lean(us, them) ? ' By the book an attack wants three men to one: this will be hard.' : '') + '</p>';
    o += '<h3>Guns and aircraft on call</h3>' + (keys.length ? '<ul class="sup">' + keys.map(function (k) { return '<li><b>' + esc(gun(k).name) + '</b><span>' + (sup[k] === 1 ? 'once' : sup[k] === 2 ? 'twice' : sup[k] + ' times') + '</span>' + (by[k] ? '<em>' + esc(sentence(by[k])) + '</em>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="dim">None today.</p>');
    o += '<h3>The ground</h3>' + planOf(st, P, b.att === me);
    o += '</div><div class="pg-b">' + b.sides[me].slice(0, A.ACTIVE).map(function (id, i) {
      return '<article class="fg"><header>' + arm(X.G[id], 'own') + '<b>' + esc(X.G[id].name) + '</b><span>' + (i === 0 ? 'leads' : 'in support') + '</span></header>' + condition(st.groups[id]) + force(st, X, id, F[id] || {}, ui) + '</article>';
    }).join('') + '</div>';
    return o;
  }
  /** After it: the ground, what it cost, who did what. */
  function debriefPage(st, X, b) {
    var A = Op(), me = st.player, foe = A.foe(me), r = b.done, N = X.N[b.node], mine = r.falls ? (r.att === me) : r.won === me, c = r.stays ? '' : mine ? 'good' : 'bad';
    var o = '<div class="pg-a"><header class="pn-h"><h2 class="' + c + '">' + esc(r.head) + '</h2><p>' + esc(A.placeOf(st, b).title) + ', ' + esc(when(st, b)) + (r.mins ? '. ' + many(r.mins, 'minute') + ' of fighting' : '') + (r.by === 'live' ? '.' : '. Decided by the staff.') + '</p></header>' + (r.why ? '<p class="task" style="margin-bottom:10px">' + esc(r.why) + '</p>' : '');
    var all = r.g[0] + r.g[1], held = function (s, w) { var n = r.g[s - 1]; return '<span class="' + (s === me ? 'own' : 'foe') + '" style="flex:' + n + '">' + (n ? (n === all ? 'all ' : '') + num(n) + ' ' + w : '') + '</span>'; };
    o += '<h3>Who holds the objectives</h3><div class="gnd">' + held(me, 'ours') + held(foe, 'theirs') + '</div>';
    o += '<table class="los"><thead><tr><th>Lost</th><th>We</th><th>They</th></tr></thead><tbody><tr><td>Men</td><td>' + r.losses[me] + (r.had && r.had[me] ? ' of ' + r.had[me] : '') + '</td><td>' + r.losses[foe] + '</td></tr><tr><td>Vehicles and guns</td><td>' + r.hulls[me] + '</td><td>' + r.hulls[foe] + '</td></tr></tbody></table>';
    var next = r.text.slice(1); if (!r.falls && !r.stays && r.att) next.push(r.att === me ? 'We are back where we started.' : 'They are back where they started.');
    b.sides[me].slice(0, A.ACTIVE).forEach(function (id) { var t = shape(st, X, id); if (t) next.push(t); });
    if (next.length) o += '<h3>Where it leaves us</h3><ul class="nws">' + next.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
    var md = r.medals.filter(function (m) { return m.side === me; }); if (md.length) o += '<h3>Decorations</h3><ul class="sup">' + md.map(function (m) { return '<li><b>' + esc(m.lead || m.name) + '</b><span>' + esc(m.medal) + '</span></li>'; }).join('') + '</ul>';
    var rows = r.rows.filter(function (q) { return q.side === me && q.left != null; }).sort(function (a, c2) { return b.sides[me].indexOf(a.group) - b.sides[me].indexOf(c2.group); }), up = {}, head = ''; r.rows.forEach(function (q) { if (q.up != null) up[q.uid + q.group] = q.up; });
    o += '</div><div class="pg-b"><h3>Our squads</h3>' + (rows.length ? '<table class="los sqs"><thead><tr><th>Squad</th><th>Lost</th><th>Left</th><th>Kills</th></tr></thead><tbody>' + rows.map(function (q) { var h = [b.sides[me].length > 1 ? X.G[q.group].name : '', q.pl || ''].filter(Boolean).join(', '), n = h !== head; head = h; return (n && h ? '<tr class="bg"><td colspan="4">' + esc(h) + '</td></tr>' : '') + '<tr class="' + (q.left ? '' : 'gone') + '"><td><b>' + esc(q.name) + '</b> <span>' + esc(q.lead || '') + (up[q.uid + q.group] != null ? ', now ' + GRADE[up[q.uid + q.group]].toLowerCase() : '') + '</span></td><td>' + q.lost + '</td><td>' + (q.left || 'none') + '</td><td>' + q.kills + '</td></tr>'; }).join('') + '</tbody></table>' + (r.had && rows.reduce(function (n, q) { return n + (A.isHull(q.t) ? 0 : q.lost + (q.left | 0)); }, 0) < r.had[me] ? '<p class="dim" style="margin-top:10px">Only squads with losses or kills are listed.</p>' : '') : '<p class="dim">No losses.</p>') + '</div>';
    return o;
  }
  /** What stands at the end, whatever the verdict is called: how far the road is open, and whose the bridges are. */
  function reached(st, X) {
    var R = roadOpen(st, X.D), me = st.player, last = R.last && X.N[R.last], mine = 0, theirs = 0, down = 0, all = 0, w = [];
    for (var id in X.B) { all++; if (st.bridges[id].st === 'blown') down++; else if (Op().holder(st, X.B[id].guard) === me) mine++; else theirs++; }
    var t = !R.all ? '' : (R.side === me ? 'Our' : 'Their') + ' road is open ' + (last && !last.source ? 'to ' + named(last) + ', ' + R.km + ' of ' + R.all + ' km. ' : 'nowhere. ');
    if (!all) return t.trim();
    if (mine === all) return t + 'All ' + num(all) + ' bridges are ours.';
    if (theirs === all) return t + 'All ' + num(all) + ' bridges are theirs.';
    if (mine) w.push('we hold ' + num(mine)); if (down) w.push(num(down) + (down === 1 ? ' is down' : ' are down')); if (theirs) w.push(num(theirs) + (theirs === 1 ? ' is theirs' : ' are theirs'));
    return t + 'Of the ' + num(all) + ' bridges ' + (w.length < 2 ? w.join('') : w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1]) + '.';
  }
  function overPage(st, X) {
    var A = Op(), D = X.D, me = st.player, foe = A.foe(me), e = A.ending(st), q = st.over, H = D.history || {}, real = null, won = st.log.filter(function (l) { return l.won === me; }).length, got = reached(st, X);
    D.endings.forEach(function (x) { if (x.id === H.ending) real = x; });
    var o = '<div class="pg-a"><header class="pn-h"><h2>' + esc(e.title) + '</h2><p>' + esc(e.grade[me]) + '</p></header><p class="task">' + esc(e.text[me]) + '</p>' + (got ? '<h3>What was reached</h3><p>' + esc(got) + '</p>' : '');
    if (real) o += '<h3>In September 1944</h3><p>' + (real.id === e.id ? 'It ended this way.' : 'It ended with ' + esc(real.title.charAt(0).toLowerCase() + real.title.slice(1)) + '.') + '</p>';
    o += '<h3>What it cost</h3><table class="los"><thead><tr><th>In ' + many(st.log.length, 'battle') + '</th><th>We</th><th>They</th></tr></thead><tbody><tr><td>Battles won</td><td>' + won + '</td><td>' + st.log.filter(function (l) { return l.won === foe; }).length + '</td></tr><tr><td>Men lost</td><td>' + q.lost[me] + '</td><td>' + q.lost[foe] + '</td></tr><tr><td>Vehicles and guns lost</td><td>' + q.hulls[me] + '</td><td>' + q.hulls[foe] + '</td></tr></tbody></table></div>';
    var best = []; X.order.forEach(function (id) { if (X.G[id].side === me) A.squadsOf(st.groups[id].force).forEach(function (s) { if (s.men && (s.kills || s.medals.length)) best.push({ s: s, g: X.G[id] }); }); });
    best.sort(function (a, b) { return b.s.medals.length * 6 + b.s.kills - a.s.medals.length * 6 - a.s.kills; });
    o += '<div class="pg-b"><h3>Those who will be remembered</h3>' + (best.length ? '<table class="los sqs"><thead><tr><th>Squad</th><th>Battles</th><th>Kills</th></tr></thead><tbody>' + best.slice(0, 12).map(function (x) { return '<tr><td><b>' + esc(x.s.lead || x.s.name) + '</b> <span>' + esc(x.s.name) + ', ' + esc(x.g.name) + (x.s.medals.length ? ', ' + esc(x.s.medals.join(', ')) : '') + '</span></td><td>' + x.s.battles + '</td><td>' + x.s.kills + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="dim">Nobody is left to ask.</p>') + '</div>';
    return o;
  }
  function pageOf(st, X, ui) {
    var p = ui.page, b = p && p.id && Op().battle(st, p.id);
    if (st.phase === 'over') return overPage(st, X);
    if (!b) return '';
    return p.k === 'battle' && !b.done ? battlePage(st, X, b, ui) : b.done ? debriefPage(st, X, b) : '';
  }

  function bar(st, X, ui) {
    var pg = ui && ui.page, pb = pg && pg.id && Op().battle(st, pg.id);
    if (pb && !pb.done && pg.k === 'battle') {
      var F = Op().field(st, pb, st.player), n9 = 0, m9 = 0, v9 = 0;
      for (var gid in F) { var f9 = st.groups[gid].force; for (var u in F[gid]) { var q9 = f9.squads[u]; if (!q9) continue; n9++; if (Op().isHull(q9.t)) v9 += Op().count(q9.men); else m9 += Op().count(q9.men); } }
      return '<p>' + n9 + ' of ' + Op().room(st, pb, st.player) + ' squads take the field: ' + many(m9, 'man', 'men') + (v9 ? ' and ' + many(v9, 'vehicle or gun', 'vehicles and guns') : '') + '.</p><button type="button" data-do="back">Back to the map</button><button type="button" class="pri" data-do="go" data-v="' + pb.id + '"' + (n9 ? '' : ' disabled') + '>To the field</button>';
    }
    if (pb && pb.done) return '<p></p><button type="button" class="pri" data-do="back">Back to the map</button>';
    var A = Op(), n = X.order.filter(function (id) { return A.here(st, id) && X.G[id].side === st.player; }).length, left = st.battles.filter(function (b) { return !b.done; }).length;
    if (st.phase === 'orders') return '<p>The staff has given orders to all ' + n + ' battlegroups. Click one, on the map or in the list, to change its orders.</p><button type="button" data-do="staff">Back to the staff’s plan</button><button type="button" class="pri" data-do="issue">Issue the orders</button>';
    if (st.phase === 'battles') return left ? '<p>' + many(left, 'battle') + ' to be fought.</p><button type="button"' + (mine(st, able(ui)).some(function (b) { return !b.done; }) ? '' : ' class="pri"') + ' data-do="resolveall">' + (left === 1 ? 'Leave it to the staff' : 'Leave them all to the staff') + '</button>' : '<p>The fighting dies down.</p><button type="button" class="pri" data-do="night">On to the night</button>';
    return '<p>The operation is over.</p><button type="button" class="pri" data-do="leave">Close</button>';
  }

  /** The whole screen but the live map, as a string. */
  function html(st, ui) {
    var X = Op().get(st.op), D = X.D;
    ui = ui || { tab: 'all' };
    var p = st.phase === 'battles' && ui.tab === 'all' ? battlesPanel(st, X, ui) : ui.tab === 'all' ? situation(st, X) : frontPanel(st, X, ui);
    return {
      page: pageOf(st, X, ui),
      top: '<div class="op-t"><b>' + esc(D.name) + '</b><span>' + esc(D.sides[st.player].name) + ' · ' + esc(D.sides[st.player].hq || '') + '</span></div>' + calendar(st, X) + '<div class="op-x"><button type="button" data-do="tab" data-v="all" class="' + (ui.tab === 'all' ? 'on' : '') + '">' + (st.phase === 'battles' ? 'The battles' : 'The situation') + '</button><button type="button" data-do="leave">Save and leave</button></div>',
      left: ladders(st, X, ui), right: (ui.was === st.day && Op().older(st) ? '<p class="was">' + esc(Op().older(st)) + '</p>' : '') + p, bar: bar(st, X, ui),      // (`was`: the day on which a saved campaign was taken up again)
    };
  }

  // ---------------------------------------------------------------------------
  // THE LIVE MAP
  // ---------------------------------------------------------------------------
  function fit(st, X, ui, w, h) {
    var M = sheet(X.D), ids = [], pad;
    if (ui.tab === 'all') ids = Object.keys(X.N);
    else { var f = X.F[ui.tab]; ids = f.chain.concat(f.flank || []); f.chain.concat(f.flank || []).forEach(function (n) { X.adj[n].forEach(function (e) { if (X.N[e.to].source && !e.l.back) ids.push(e.to); }); }); }
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    ids.forEach(function (n) { var p = M.at(X.N[n].at[0], X.N[n].at[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    pad = ui.tab === 'all' ? 34 : 24;
    var u = Math.max((x1 - x0 + pad * 2) / w, (y1 - y0 + pad * 2) / h), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, vw = u * w, vh = u * h;
    var x = vw >= M.w ? (M.w - vw) / 2 : Math.max(0, Math.min(M.w - vw, cx - vw / 2)), y = vh >= M.h ? (M.h - vh) / 2 : Math.max(0, Math.min(M.h - vh, cy - vh / 2));
    return [x, y, vw, vh];
  }

  /** The road and the tracks by who holds them, and today's orders as arrows. */
  function live(st, X, ui, u, hide) {
    hide = hide || {};
    var A = Op(), M = sheet(X.D), me = st.player, sup = A.supplied(st, me), fsup = A.supplied(st, A.foe(me)), o = '';
    X.D.links.forEach(function (l) {
      if (l.back || hide[l.a] || hide[l.b]) return;
      var p = M.link[l.i], own = function (n) { return sup[n] != null; }, them = function (n) { return fsup[n] != null; }, c = own(l.a) && own(l.b) ? 'own' : them(l.a) && them(l.b) ? 'foe' : 'nob';
      o += (p.real ? '<path class="l-case" d="' + M.path(p) + '"/>' : '') + '<path class="l-' + (p.real ? 'road' : l.kind === 'ferry' ? 'ferry' : 'track') + ' ' + c + '" d="' + M.path(p) + '"/>';
    });
    // orders
    var drawn = {};
    X.order.forEach(function (id) {
      var g = st.groups[id], G = X.G[id];
      if (G.side !== me || !A.here(st, id) || !g.order || (g.order.k !== 'attack' && g.order.k !== 'move') || g.order.to === g.at) return;
      var way = g.order.path || [], from = g.at, i, l;
      for (i = 0; i < way.length - 1; i++) { l = X.D.links[way[i]]; from = l.a === from ? l.b : l.a; if (ui.gid === id) o += '<path class="ar-way" d="' + M.path(M.link[l.i]) + '"/>'; }
      if (hide[from] || hide[g.order.to] || (drawn[from + g.order.to + g.order.k] && ui.gid !== id)) return;
      drawn[from + g.order.to + g.order.k] = 1;
      var a = M.at(X.N[from].at[0], X.N[from].at[1]), b = M.at(X.N[g.order.to].at[0], X.N[g.order.to].at[1]), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / L, uy = dy / L, r = 15 * u, bend = Math.min(22 * u, L * 0.2);
      if (L < 2.6 * r) return;
      var s = [a[0] + ux * r, a[1] + uy * r], e = [b[0] - ux * r, b[1] - uy * r], mx = (s[0] + e[0]) / 2 + uy * bend, my = (s[1] + e[1]) / 2 - ux * bend, qx = e[0] - mx, qy = e[1] - my, q = Math.sqrt(qx * qx + qy * qy) || 1, hx = qx / q, hy = qy / q, H = (g.order.k === 'attack' ? 11 : 8) * u, w = H * 0.62;
      var base = [e[0] - hx * H, e[1] - hy * H];
      o += '<g class="ar ' + g.order.k + (ui.gid === id ? ' sel' : '') + '"><path class="ar-l" d="M' + r1(s[0]) + ' ' + r1(s[1]) + 'Q' + r1(mx) + ' ' + r1(my) + ' ' + r1(base[0]) + ' ' + r1(base[1]) + '"/><path class="ar-h" d="M' + r1(e[0]) + ' ' + r1(e[1]) + 'L' + r1(base[0] - hy * w) + ' ' + r1(base[1] + hx * w) + 'L' + r1(base[0] + hy * w) + ' ' + r1(base[1] - hx * w) + 'Z"/></g>';
    });
    return o;
  }

  /** How wide a name will be on the map, near enough without a page to measure it on: an "m" takes three times the room of an "l". */
  function wide(t) { var n = 0; String(t).split('').forEach(function (c) { n += /[mwMW]/.test(c) ? 10.5 : /[ijl.,'’ ]/.test(c) ? 3.6 : /[tfr-]/.test(c) ? 4.4 : /[A-Z]/.test(c) ? 8.4 : 7.2; }); return n; }
  /** Names and battlegroups around the battlefields, each where there is room, with a line to its place when it stands off. */
  function overlay(st, X, ui, V, w, h, opt) {
    opt = opt || {};
    var A = Op(), M = sheet(X.D), me = st.player, u = V[2] / w, full = ui.tab !== 'all', took = [], out = '', lines = '', can = {};
    var S1 = function (p) { return [(p[0] - V[0]) / u, (p[1] - V[1]) / u]; };
    if (ui.gid && st.phase === 'orders') A.options(st, ui.gid).forEach(function (o) { if (o.to !== st.groups[ui.gid].at) can[o.to] = o.k; });
    var nodes = Object.keys(X.N).filter(function (n) { return !(opt.hide && opt.hide[n]) && !(opt.only && opt.only.indexOf(n) < 0); }).map(function (n) { var N = X.N[n], p = S1(M.at(N.at[0], N.at[1])); return { n: n, N: N, x: p[0], y: p[1], in: p[0] > 4 && p[1] > 4 && p[0] < w - 4 && p[1] < h - 4 }; }).filter(function (q) { return q.in; });
    for (var pass = 0; pass < 12; pass++) nodes.forEach(function (a, i) { nodes.forEach(function (b, j) { if (j <= i) return; var dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy) || 1, m = (a.N.source || b.N.source ? 21 : 25) - L; if (m <= 0) return; a.x -= dx / L * m / 2; a.y -= dy / L * m / 2; b.x += dx / L * m / 2; b.y += dy / L * m / 2; }); });
    // the frame of the printed sheet: a name that lies across it cannot be read
    var e0 = S1([-7, -7]), e1 = S1([0, 0]), e2 = S1([M.w, M.h]), e3 = S1([M.w + 7, M.h + 7]), frame = function (b) { return (b[0] < e1[0] + 2 && b[2] > e0[0] - 2) || (b[0] < e3[0] + 2 && b[2] > e2[0] - 2) || (b[1] < e1[1] + 1 && b[3] > e0[1] - 1) || (b[1] < e3[1] + 1 && b[3] > e2[1] - 1); };
    var over = function (a, b) { return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); };
    nodes.forEach(function (q) { var r = q.N.source ? 8 : 13; took.push([q.x - r, q.y - r, q.x + r, q.y + r]); });
    if (opt.block) took.push(opt.block);
    /** The best place for a box of bw x bh near (x, y): free first, near second, on its own side third. */
    var find = function (x, y, bw, bh, px, py, far) {
      var best = null, bc = 1e18;
      for (var R = 0; R < far; R++) for (var k = 0; k < 16; k++) {
        var a = k * Math.PI / 8, dx = Math.cos(a), dy = Math.sin(a), d = 13 + R * 11, cx = x + dx * (d + bw / 2), cy = y + dy * (d + bh / 2), b = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
        var c = R * 26 - (dx * px + dy * py) * 22, i;
        if (b[0] < 3 || b[1] < 3 || b[2] > w - 3 || b[3] > h - 3) c += 4000; else if (frame(b)) c += 60;
        for (i = 0; i < took.length; i++) c += over([b[0] - 2, b[1] - 1, b[2] + 2, b[3] + 1], took[i]) * 9;
        if (c < bc) { bc = c; best = b; }
      }
      took.push(best);
      return best;
    };
    var link = function (q, b, c) { var cx = Math.max(b[0], Math.min(b[2], q.x)), cy = Math.max(b[1], Math.min(b[3], q.y)), dx = cx - q.x, dy = cy - q.y, L = Math.sqrt(dx * dx + dy * dy); if (L < 17) return; lines += '<path class="' + c + '" d="M' + r1(q.x + dx / L * 12) + ' ' + r1(q.y + dy / L * 12) + 'L' + r1(cx) + ' ' + r1(cy) + '"/>'; };
    // names first: they stay close
    nodes.forEach(function (q) {
      var t = place(q.N).replace(/^The /, 'The '), b = find(q.x, q.y, wide(t) * (q.N.source ? 0.81 : 1) + 6, 13, 1, 0.2, 2), k = can[q.n];
      out += '<button type="button" class="nd' + (q.N.source ? ' src s' + (q.N.source === me ? 'own' : 'foe') : '') + (k ? ' can ' + k : '') + (ui.node === q.n ? ' sel' : '') + '" data-do="' + (k ? 'goto' : 'node') + '" data-v="' + q.n + '" style="left:' + r1(q.x) + 'px;top:' + r1(q.y) + 'px" title="' + esc(k ? (k === 'attack' ? 'Attack ' : 'March to ') + named(q.N) : q.N.about || '') + '" aria-label="' + esc(place(q.N)) + '">' + (q.N.source ? '<i></i>' : ring(st.nodes[q.n].g, A.holder(st, q.n), me)) + '</button><span class="nl' + (q.N.source ? ' src' : '') + '" style="left:' + r1(b[0]) + 'px;top:' + r1(b[1]) + 'px;width:' + r1(b[2] - b[0]) + 'px">' + esc(t) + '</span>';
    });
    // then who is there: with their names on a front, as symbols on the whole map
    nodes.forEach(function (q) {
      [me, A.foe(me)].forEach(function (s) {
        var ids = opt.plain === q.n ? [] : A.at(st, q.n, s).filter(function (id) { return s === me || A.known(st, id); });
        if (!ids.length) return;
        var c = s === me ? 'own' : 'foe', bw, bh, b;
        if (full) {
          bw = Math.max.apply(0, ids.map(function (id) { return wide(X.G[id].short || X.G[id].name); })) * 0.84 + 33; bh = ids.length * 16 + 3;      // (by its letters, as the names are: "KG Henke" ran two pixels over its box when they were only counted)
          b = find(q.x, q.y, bw, bh, s === 1 ? -0.7 : 0.7, s === 1 ? 0.7 : -0.7, 9);
          out += '<div class="ct ' + c + '" style="left:' + r1(b[0]) + 'px;top:' + r1(b[1]) + 'px;width:' + r1(bw) + 'px">' + ids.map(function (id) { return '<button type="button" data-do="' + (s === me ? 'group' : 'node') + '" data-v="' + (s === me ? id : q.n) + '" title="' + esc(X.G[id].name) + '" class="' + (ui.gid === id ? 'sel' : '') + '">' + arm(X.G[id], c) + esc(X.G[id].short || X.G[id].name) + '</button>'; }).join('') + '</div>';
        } else {
          bw = 20 + (ids.length - 1) * 11; bh = 15; b = find(q.x, q.y, bw, bh, s === 1 ? -1 : 0.6, s === 1 ? 0.2 : -0.5, 5);
          out += '<button type="button" class="st ' + c + '" data-do="node" data-v="' + q.n + '" style="left:' + r1(b[0]) + 'px;top:' + r1(b[1]) + 'px;width:' + r1(bw) + 'px" title="' + esc(ids.map(function (id) { return X.G[id].name; }).join(', ')) + '">' + ids.map(function (id, i) { return arm(X.G[id], c).replace('<svg ', '<svg style="left:' + i * 11 + 'px" '); }).join('') + '</button>';
        }
        link(q, b, c);
      });
    });
    // a bridge that is down, or the new one in its place: a mark on the road just outside its place, over the rings, and what is being done about it
    var marks = '';
    X.D.links.forEach(function (l) {
      var id = l.bridge, w9 = id ? bridgeWords(st, X, id) : null, G = w9 && X.B[id].guard, q = null, o9 = null;
      if (!w9 || opt.plain === G) return;
      nodes.forEach(function (n) { if (n.n === G) q = n; else if (n.n === l.a || n.n === l.b) o9 = n; });
      if (!q) return;
      var P = M.link[l.i].slice(), i = 0, p = null, d9 = function (a) { return Math.sqrt((a[0] - q.x) * (a[0] - q.x) + (a[1] - q.y) * (a[1] - q.y)); }, R9 = o9 ? Math.min(18, d9([o9.x, o9.y]) / 2) : 18;
      if (l.b === G) P.reverse();
      if (o9 && R9 < 18) p = [(q.x + o9.x) / 2, (q.y + o9.y) / 2];      // two places so near to one another that their rings touch: between them
      else for (; i < P.length; i++) { p = S1(P[i]); if (d9(p) >= R9) { var z = i ? S1(P[i - 1]) : [q.x, q.y], a0 = d9(z), a1 = d9(p), f = a1 > a0 ? Math.max(0, Math.min(1, (R9 - a0) / (a1 - a0))) : 1; p = [z[0] + (p[0] - z[0]) * f, z[1] + (p[1] - z[1]) * f]; break; } }
      if (!p) return;
      var x = r1(p[0]), y = r1(p[1]);
      // (a Bailey bridge is its truss, as in the list on the left; it was a line of no length with blunt ends, and the disc stood there empty)
      marks += w9.k === 'bailey' ? '<path class="bx-c" d="M' + x + ' ' + y + 'h.01"/><path class="bx-b" d="M' + r1(p[0] - 5) + ' ' + r1(p[1] - 2.6) + 'h10m-10 5.2h10m-9 -5.2l2 5.2 2 -5.2 2 5.2 2 -5.2"/>' : '<path class="bx-c" d="M' + x + ' ' + y + 'h.01"/><path class="bx" d="M' + r1(p[0] - 3.6) + ' ' + r1(p[1] - 3.6) + 'l7.2 7.2m0 -7.2l-7.2 7.2"/>';
      took.push([p[0] - 6, p[1] - 6, p[0] + 6, p[1] + 6]);
      if (w9.k === 'bailey' && !w9.fresh && !full) return;
      var bw = wide(w9.s) * 0.84 + 35, b = find(p[0], p[1], bw, 17, 1, 0.1, 9), cx = Math.max(b[0], Math.min(b[2], p[0])), cy = Math.max(b[1], Math.min(b[3], p[1])), dx = cx - p[0], dy = cy - p[1], L = Math.sqrt(dx * dx + dy * dy);
      if (L > 11) lines += '<path class="bx-l" d="M' + r1(p[0] + dx / L * 6) + ' ' + r1(p[1] + dy / L * 6) + 'L' + r1(cx) + ' ' + r1(cy) + '"/>';
      out += '<button type="button" class="bm b-' + w9.k + '" data-do="node" data-v="' + G + '" style="left:' + r1(b[0]) + 'px;top:' + r1(b[1]) + 'px" title="' + esc(cap(X.B[id].name) + (w9.t ? '. ' + w9.t : '')) + '">' + span(st, id) + esc(w9.s) + '</button>';
    });
    // the towns, where there is still room for their names
    var taken = {}; nodes.forEach(function (q) { taken[q.N.name] = taken[place(q.N)] = 1; });
    (opt.only ? [] : M.towns.slice()).sort(function (a, b) { return a[3] - b[3]; }).forEach(function (t) {
      if (taken[t[0]] || t[3] > (full ? 3 : 2)) return;
      var p = S1(M.at(t[1], t[2])), r = t[4] / UNIT / u, tw = t[0].length * (t[3] === 1 ? 6.4 : 5.2) + 2, i, hit = 0, b = null, c = [[p[0] - tw / 2, p[1] + r + 1], [p[0] + r + 3, p[1] - 6], [p[0] - r - tw - 3, p[1] - 6], [p[0] - tw / 2, p[1] - r - 13]];
      if (p[0] < 8 || p[1] < 8 || p[0] > w - 8 || p[1] > h - 8) return;
      for (var k = 0; k < c.length && !b; k++) { var z = [c[k][0], c[k][1], c[k][0] + tw, c[k][1] + 12]; hit = z[0] < 2 || z[2] > w - 2 || z[1] < 2 || z[3] > h - 2 || frame(z) ? 1 : 0; for (i = 0; i < took.length && !hit; i++) hit = over(z, took[i]); if (!hit) b = z; }
      if (!b) return;
      took.push(b);
      out += '<span class="tn t' + t[3] + '" style="left:' + r1(b[0]) + 'px;top:' + r1(b[1]) + 'px">' + esc(t[0]) + '</span>';
    });
    return '<svg class="op-lead" width="' + w + '" height="' + h + '">' + lines + '</svg>' + out + (marks ? '<svg class="op-lead" width="' + w + '" height="' + h + '">' + marks + '</svg>' : '');
  }

  // ---------------------------------------------------------------------------
  // THE PAGE
  // ---------------------------------------------------------------------------
  function el(id) { return W.document.getElementById(id); }
  function build() {
    styles();
    var d = el('ops122');
    if (!d) { d = W.document.createElement('div'); d.id = 'ops122'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'The operations map'); W.document.body.appendChild(d); }
    d.innerHTML = '<div class="op-top"></div><nav class="op-l" aria-label="The fronts"></nav><div class="op-m"><svg class="op-map" preserveAspectRatio="none"><g class="op-c" id="ops122c"></g><g class="op-live"></g></svg><div class="op-over"></div><div class="op-in"><svg class="op-map" preserveAspectRatio="none"><use href="#ops122c"/><g class="op-live"></g></svg><div class="op-over"></div><b></b><span class="k-s"></span></div></div><div class="op-key"></div><main class="op-r"></main><section class="op-pg"></section><div class="op-bar"></div>';
    d.querySelector('.op-c').innerHTML = country(Op().get(S.st.op).D);
    d.onclick = click;
    return d;
  }
  function draw() {
    if (!S) return;
    var d = el('ops122'), h = html(S.st, S.ui), r = d.querySelector('.op-r'), y = r.scrollTop, same = S.drawn === S.ui.tab + S.st.phase + S.st.day;
    d.querySelector('.op-top').innerHTML = h.top; d.querySelector('.op-l').innerHTML = h.left; r.innerHTML = h.right; d.querySelector('.op-bar').innerHTML = h.bar;
    var pg = d.querySelector('.op-pg'), pa = pg.querySelector('.pg-a'), pb = pg.querySelector('.pg-b'), ys = [pa ? pa.scrollTop : 0, pb ? pb.scrollTop : 0], was = d.classList.contains('paged'), key0 = S.ui.page ? S.ui.page.k + S.ui.page.id : '';
    pg.innerHTML = h.page; d.classList.toggle('paged', !!h.page);
    if (h.page && S.pageKey === key0) { pa = pg.querySelector('.pg-a'); pb = pg.querySelector('.pg-b'); if (pa) pa.scrollTop = ys[0]; if (pb) pb.scrollTop = ys[1]; }
    S.pageKey = key0;
    if (h.page) return;
    if (was) S.view = null;
    r.scrollTop = same ? y : 0; S.drawn = S.ui.tab + S.st.phase + S.st.day;
    drawMap(true);
  }
  /** Battlefields too close together for the whole map: enlarged in a corner of it, with one ring left where they lie. */
  function inset(d, X, V, w, h) {
    var I = X.D.map && X.D.map.inset, box = d.querySelector('.op-in'), M = sheet(X.D);
    if (!I || S.ui.tab !== 'all' || w < 480) { box.classList.remove('on'); return null; }
    var iw = Math.round(Math.min(300, w * 0.455)), ih = Math.round(iw * 0.70), x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, u = V[2] / w;
    I.nodes.forEach(function (n) { var p = M.at(X.N[n].at[0], X.N[n].at[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var iu = Math.max((x1 - x0 + 34) / iw, (y1 - y0 + 34) / (ih - 18)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 - 4 * iu, v = [cx - iu * iw / 2, cy - iu * ih / 2, iu * iw, iu * ih];
    box.classList.add('on'); box.style.width = iw + 'px'; box.style.height = ih + 'px';
    var g = box.querySelector('.op-map'); g.setAttribute('viewBox', v.map(r1).join(' ')); g.style.setProperty('--u', iu);
    box.querySelector('.op-live').innerHTML = live(S.st, X, S.ui, iu);
    box.querySelector('.op-over').innerHTML = overlay(S.st, X, S.ui, v, iw, ih, { only: I.nodes, block: [0, 0, iw, 17] });
    box.querySelector('b').textContent = I.title; box.querySelector('.k-s').innerHTML = '<i style="width:' + Math.round(2 / UNIT / iu) + 'px"></i>2 km';
    var hide = {}; I.nodes.forEach(function (n) { if (n !== I.keep) hide[n] = 1; });
    // where it lies on the map, and the two lines out to its corners
    var a = [x0 - 12, y0 - 12, x1 + 12, y1 + 12], X0 = V[0] + 10 * u, Y0 = V[1] + 10 * u, X1 = X0 + iw * u, Y1 = Y0 + ih * u;
    return { hide: hide, keep: I.keep, block: [0, 0, iw + 14, ih + 14], lines: '<path class="in-box" d="M' + r1(a[0]) + ' ' + r1(a[1]) + 'H' + r1(a[2]) + 'V' + r1(a[3]) + 'H' + r1(a[0]) + 'Z"/><path class="in-ray" d="M' + r1(X1) + ' ' + r1(Y0) + 'L' + r1(a[0]) + ' ' + r1(a[1]) + 'M' + r1(X1) + ' ' + r1(Y1) + 'L' + r1(a[0]) + ' ' + r1(a[3]) + '"/>' };
  }
  function drawMap(ease) {
    if (S.ui.page || S.st.phase === 'over') return;
    var d = el('ops122'), m = d.querySelector('.op-m'), w = m.clientWidth, h = m.clientHeight, X = Op().get(S.st.op);
    if (!w || !h) return;
    var to = fit(S.st, X, S.ui, w, h), from = S.view, go = ease && from && Math.abs(from[2] - to[2]) + Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) > 1;
    var show = function (V) {
      var u = V[2] / w, g = d.querySelector('.op-map');
      g.setAttribute('viewBox', V.map(r1).join(' ')); g.style.setProperty('--u', u);
      d.querySelector('.op-live').innerHTML = live(S.st, X, S.ui, u);
      S.view = V;
    };
    var rest = function () {
      show(to);
      var q = inset(d, X, to, w, h), u = to[2] / w;
      if (q) d.querySelector('.op-live').innerHTML = live(S.st, X, S.ui, u, q.hide) + q.lines;
      d.querySelector('.op-over').innerHTML = overlay(S.st, X, S.ui, to, w, h, q ? { hide: q.hide, plain: q.keep, block: q.block } : null);
      key(d, X, u, w);
    };
    if (S.raf) W.cancelAnimationFrame(S.raf);
    if (!go) return rest();
    d.querySelector('.op-over').innerHTML = ''; d.querySelector('.op-in').classList.remove('on');
    var t0 = 0, step = function (t) { if (!S) return; if (!t0) t0 = t; var k = Math.min(1, (t - t0) / 260), e = k * k * (3 - 2 * k); if (k < 1) { show(from.map(function (a, i) { return a + (to[i] - a) * e; })); S.raf = W.requestAnimationFrame(step); } else { S.raf = 0; rest(); } };
    S.raf = W.requestAnimationFrame(step);
  }
  function key(d, X, u, w) {
    var km = [1, 2, 5, 10, 20].filter(function (k) { return k / UNIT / u < w * 0.3; }).pop() || 1, M = sheet(X.D);
    d.querySelector('.op-key').innerHTML = '<span class="k-n"><svg viewBox="0 0 9 14" aria-hidden="true"><path d="M4.5 0L9 13L4.5 10L0 13Z"/></svg>N</span><span class="k-s"><i style="width:' + Math.round(km / UNIT / u) + 'px"></i>' + km + ' km</span>' + (M.credit ? '<span class="k-c">' + esc(M.credit).split('; ').join('<br>') + '</span>' : '');
  }
  /** One line over the action bar, for a few seconds. */
  function say(t) { var d = el('ops122'), q = d && d.querySelector('.op-say'); if (!d) return; if (!q) { q = W.document.createElement('div'); q.className = 'op-say'; q.setAttribute('role', 'status'); d.appendChild(q); } q.textContent = t; q.classList.add('on'); W.clearTimeout(S.sayT); S.sayT = W.setTimeout(function () { q.classList.remove('on'); }, 3200); }
  function saved() { if (S.hooks.save) S.hooks.save(S.st); }
  /** The fronts a place is shown on; an assembly area belongs to those it leads into. (A press on the tanks at the bridgehead, on the first morning, lit their flag and showed no card.) */
  function frontsOf(X, n) { return X.N[n].front ? [X.N[n].front] : (X.adj[n] || []).map(function (e) { return X.N[e.to].front; }).filter(function (f, i, a) { return f && a.indexOf(f) === i; }); }
  function click(ev) {
    var b = ev.target.closest ? ev.target.closest('[data-do]') : null;
    if (!b || !S) return;
    var A = Op(), st = S.st, ui = S.ui, X = A.get(st.op), v = b.getAttribute('data-v'), k = b.getAttribute('data-do');
    if (k === 'tab') { ui.tab = v; ui.gid = ui.node = ui.page = ui.more = null; }      // (out of a briefing or a report as well: a press that only lit up the row was a dead one)
    else if (k === 'node') { ui.node = v; var fn = frontsOf(X, v); if (fn.length && fn.indexOf(ui.tab) < 0) ui.tab = fn[0]; ui.gid = ui.page = ui.more = null; }
    else if (k === 'group') { ui.gid = ui.gid === v ? null : v; var fg = frontsOf(X, st.groups[v].at); if (fg.length && fg.indexOf(ui.tab) < 0) ui.tab = fg[0]; }
    else if (k === 'order') { A.order(st, b.getAttribute('data-g'), b.getAttribute('data-k'), b.getAttribute('data-to')); ui.gid = b.getAttribute('data-g'); saved(); }
    else if (k === 'goto') { var o = null; A.options(st, ui.gid).forEach(function (p) { if (!o && p.to === v) o = p; }); if (o) { A.order(st, ui.gid, o.k, o.to); saved(); } }
    else if (k === 'staff') { X.order.forEach(function (id) { if (X.G[id].side === st.player && A.here(st, id)) A.order(st, id, null); }); A.staff(st, st.player); saved(); }
    else if (k === 'charge') { A.charge(st, v, st.player, b.getAttribute('data-on') === '1'); saved(); }
    else if (k === 'issue') { A.issue(st); ui.tab = 'all'; ui.gid = ui.node = null; saved(); }
    else if (k === 'resolve') { A.resolve(st, v, +b.getAttribute('data-p') || 0); saved(); }
    else if (k === 'resolveall') { st.battles.forEach(function (q) { if (!q.done) A.resolve(st, q.id); }); saved(); }
    else if (k === 'night') { A.night(st); ui.tab = 'all'; ui.gid = ui.node = null; saved(); }
    else if (k === 'fight') { ui.page = { k: 'battle', id: v }; }
    else if (k === 'report') { ui.page = { k: 'debrief', id: v }; }
    else if (k === 'back') { ui.page = null; ui.more = null; }
    else if (k === 'go') { var q = A.battle(st, v); if (q && S.hooks.fight) return S.hooks.fight(st, q); }
    else if (k === 'squad') { if (!A.choose(st, A.battle(st, ui.page.id), st.player, b.getAttribute('data-g'), v, b.getAttribute('data-on') === '1')) say('There is no room for another squad. Leave one behind first.'); saved(); }
    else if (k === 'replace') { A.replace(st, b.getAttribute('data-g'), v); saved(); }
    else if (k === 'buy') { var gb = b.getAttribute('data-g'), nu = A.buy(st, gb, v), bb = ui.page && A.battle(st, ui.page.id); if (!nu) say('There is no place left for it in this battlegroup.'); else if (bb && bb.pick) A.choose(st, bb, st.player, gb, nu, true); saved(); }
    else if (k === 'more') { ui.more = ui.more === v ? null : v; }
    else if (k === 'force') { ui.force = ui.force === v ? null : v; ui.gid = v; }
    else if (k === 'leave') { saved(); var h = S.hooks; close(); if (h.leave) h.leave(); return; }
    draw();
    if ((k === 'group' || k === 'force') && ui.gid) { var c = el('ops122').querySelector('.og.sel'); if (c && c.scrollIntoView) c.scrollIntoView({ block: k === 'force' && ui.force ? 'start' : 'nearest' }); }      // (the roll opens under its card: with the card at the top one sees it)
  }
  function open(st, hooks, ui) {
    S = { st: st, hooks: hooks || {}, ui: Object.assign({ tab: 'all', gid: null, node: null }, ui), view: null, raf: 0, drawn: null };
    var d9 = build(); d9.classList.toggle('p2', st.player === 2); d9.classList.add('on');
    draw();
    W.addEventListener('resize', onSize);
    W.addEventListener('keydown', onKey, true);
    return true;
  }
  /** No key reaches the field behind the screens (Space set its battle going, Tab opened the editor). Escape goes back one step. */
  function onKey(ev) {
    if (!S || ev.metaKey || ev.ctrlKey) return;
    var t = ev.target, on = t && t.closest && t.closest('#ops122 button');
    ev.stopImmediatePropagation();
    if (ev.key === 'Escape') { ev.preventDefault(); if (S.ui.page) { S.ui.page = null; S.ui.more = null; } else { S.ui.gid = S.ui.node = null; } draw(); }
    else if (ev.key === ' ' && !on) ev.preventDefault();
  }
  function onSize() { if (S) drawMap(false); }
  function close() { var d = el('ops122'); if (d) { d.classList.remove('on'); d.innerHTML = ''; } W.removeEventListener('resize', onSize); W.removeEventListener('keydown', onKey, true); if (S && S.raf) W.cancelAnimationFrame(S.raf); S = null; }

  function styles() {
    if (el('ops122css')) return;
    var s = W.document.createElement('style'); s.id = 'ops122css';
    s.textContent = [
      '#ops122{--font:var(--u7-font,"Avenir Next",Avenir,"Segoe UI",Roboto,sans-serif);--ink:#0b0d0b;--pan:#101311;--raise:#1c211d;--raise2:#272e27;--line:#2c322c;--line2:#4b5644;--khaki:#cfb87c;--kdim:#8d7f58;--text:#dedccd;--dim:#a3a694;--faint:#7b8070;',
      '  --own:#7db2e8;--foe:#e3806f;--nob:#a9ad9c;--good:#86b96f;--warn:#dba955;--bad:#dc6f5c;--pown:#1d4f8c;--pfoe:#a02c1d;--pnob:#6d6547;--paper:#d6caa6;',
      '  --owna:125,178,232;--foea:227,128,111;--oroad:#3f86d6;--froad:#c44a36;--osel:#0e3a70;--ocan:29,79,140;--ochip:#eef1ea;--fchip:#f6e8e0;',
      '  position:fixed;inset:0;z-index:940;display:none;background:var(--ink);color:var(--text);font:12px/1.45 var(--font);-webkit-font-smoothing:antialiased;user-select:none}',
      // whoever plays the Germans has his own men red here as well, as they are on the field he goes to
      '#ops122.p2{--own:#e3806f;--foe:#7db2e8;--pown:#a02c1d;--pfoe:#1d4f8c;--owna:227,128,111;--foea:125,178,232;--oroad:#c44a36;--froad:#3f86d6;--osel:#6e1c10;--ocan:160,44,29;--ochip:#f6e8e0;--fchip:#eef1ea}',
      '#ops122.on{display:grid;grid-template-columns:minmax(218px,250px) minmax(380px,1.05fr) minmax(400px,1fr);grid-template-rows:54px minmax(0,1fr) 24px 54px;grid-template-areas:"top top top" "left map right" "left key right" "bar bar bar"}',
      '#ops122 button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:left}',
      '#ops122 button:focus-visible{outline:2px solid var(--khaki);outline-offset:1px}',
      '#ops122 h2{font-size:19px;line-height:1.2;font-weight:600;margin:0;letter-spacing:.1px;text-wrap:balance}#ops122 h3{font-size:11px;font-weight:600;color:var(--khaki);margin:16px 0 5px}#ops122 p{margin:0}',
      '#ops122 ul,#ops122 ol{list-style:none;margin:0;padding:0}#ops122 .dim{color:var(--dim)}#ops122 .good{color:var(--good)}#ops122 .warn{color:var(--warn)}#ops122 .bad{color:var(--bad)}',
      // the top line
      '.op-top{grid-area:top;display:flex;align-items:center;gap:18px;padding:0 16px;border-bottom:1px solid var(--line);background:var(--pan);min-width:0}',
      '.op-t{min-width:0;flex:1}.op-t b{display:block;font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.op-t span{color:var(--dim);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}',
      '.op-cal{display:flex;gap:2px;flex:none}.op-cal li{width:34px;height:38px;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:3px;color:var(--faint);font-variant-numeric:tabular-nums}.op-cal b{font-size:12px;font-weight:600;line-height:1.2}',
      '.op-cal .past{color:var(--dim)}.op-cal .now{background:var(--khaki);color:#17140a}.sky{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round;flex:none}',
      '.op-x{flex:1;display:flex;justify-content:flex-end;gap:6px;min-width:0}#ops122 .op-x button,#ops122 .op-bar button,#ops122 .bt-b button{border:1px solid var(--line2);border-radius:3px;padding:7px 12px;color:var(--text);background:var(--raise);white-space:nowrap}',
      '#ops122 .op-x button:hover,#ops122 .op-bar button:hover,#ops122 .bt-b button:hover{background:var(--raise2)}#ops122 .op-x .on{border-color:var(--khaki);color:var(--khaki)}#ops122 .pri{background:var(--khaki)!important;border-color:var(--khaki)!important;color:#17140a!important;font-weight:600!important}',
      // the ladders
      '.op-l{grid-area:left;overflow:auto;padding:10px 8px;border-right:1px solid var(--line);background:var(--pan);scrollbar-width:thin;scrollbar-color:var(--line2) transparent}',
      '.fr{padding:4px 0 10px}.fr+.fr{border-top:1px solid var(--line);padding-top:10px}#ops122 .fr-h{display:block;width:100%;padding:3px 8px 6px;border-radius:3px}.fr-h b{display:block;font-size:13px;font-weight:600}.fr-h span{color:var(--dim);font-size:11px;line-height:1.3;display:block}.fr-h:hover b,.fr.on .fr-h b{color:var(--khaki)}',
      '.rg button{display:grid!important;grid-template-columns:24px 1fr auto;align-items:center;gap:0 7px;width:100%;padding:2px 6px!important;border-radius:3px;min-height:27px}.rg button:hover{background:var(--raise)}.rg.sel button{background:var(--raise2)}.rg-n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rg.flank{padding-left:17px}.rg.flank .rg-n{color:var(--dim)}',
      '.rg-f{display:flex;gap:2px;align-items:center}.rg-f b{font-size:11px;font-weight:600;line-height:1;margin:0 3px 0 0;color:var(--own)}.rg-f b.foe{color:var(--foe)}.rg em{grid-column:2/4;font-style:normal;font-size:11px;color:var(--warn);line-height:1.2;padding-bottom:3px}.lk{height:9px;margin-left:17px;border-left:3px solid #4a4a3e;position:relative}.lk.open{border-color:var(--khaki)}.lk.br{height:15px}.lk .span{position:absolute;left:-10.5px;top:1.5px;background:var(--pan)}',
      '.ring{width:24px;height:24px;fill:none;stroke-width:2.6;display:block}.r-own{stroke:var(--own)}.r-foe{stroke:var(--foe)}.r-nob{stroke:#575c4e}.r-in{stroke:none}.r-in.own{fill:var(--own)}.r-in.foe{fill:var(--foe)}.r-in.nob{fill:#575c4e}',
      '.arm{width:18px;height:14px;fill:none;stroke-width:1.3;stroke-linejoin:round;flex:none;overflow:visible}.arm .a-b{fill:rgba(var(--owna),.18)}.arm.own{stroke:var(--own)}.arm.foe{stroke:var(--foe)}.arm.foe .a-b{fill:rgba(var(--foea),.18)}.arm .a-w{stroke-width:2.6;stroke-linecap:round}',
      '.span{width:18px;height:12px;fill:none;stroke:var(--text);stroke-width:1.5;flex:none}.span.b-blown{stroke:var(--faint)}.span .x{stroke:var(--bad);stroke-width:1.8}.span.b-bailey{stroke:var(--khaki)}.span.b-bailey path+path{stroke-width:1}',
      // the right-hand panel
      '.op-r{grid-area:right;overflow:auto;padding:14px 18px 22px;background:var(--pan);border-left:1px solid var(--line);user-select:text;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}.pn-h{margin-bottom:12px}.pn-h p{color:var(--dim);margin-top:4px;max-width:64ch;text-wrap:pretty}',
      '#ops122 .was{margin:0 0 10px;padding:7px 10px;border:1px solid var(--line2);border-radius:3px;color:var(--warn);max-width:64ch;text-wrap:pretty}#ops122 .og-w{margin:6px 0 0;color:var(--warn);font-size:11.5px;text-wrap:pretty}#ops122 .og-t{margin:7px 0 0;color:var(--dim);font-size:11.5px;text-wrap:pretty}.fact{display:flex;gap:9px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)}.fact .sky{margin-top:1px;color:var(--khaki)}.fact b{font-weight:600}.facts{display:flex;gap:18px;flex-wrap:wrap;color:var(--dim);margin-bottom:10px}.facts b{color:var(--text);font-variant-numeric:tabular-nums}',
      '.road{padding:8px 0 10px;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}.road-t{display:flex;justify-content:space-between;gap:12px;margin-bottom:6px}.road-t b{font-weight:600}.road-t span{color:var(--dim);font-variant-numeric:tabular-nums}.bar{height:5px;background:var(--raise2);border-radius:3px;overflow:hidden}.bar i{display:block;height:100%}.bar.own i{background:var(--own)}.bar.foe i{background:var(--foe)}',
      '.brs li{flex-wrap:wrap}#ops122 .chg{flex-basis:100%;margin:0 0 4px 26px;display:flex;align-items:center;gap:8px;color:var(--dim)}.brs li,.due li,.foes li{display:flex;align-items:center;gap:8px;padding:4px 0;min-width:0}.brs li+li,.due li+li,.foes li+li{border-top:1px solid #1d221d}.brs b,.due b,.foes b{font-weight:500}.brs span,.due span,.foes span{color:var(--dim)}#ops122 .brs em,#ops122 .due em,#ops122 .foes em{margin-left:auto;font-style:normal;color:var(--dim);white-space:nowrap}#ops122 .brs em.own{color:var(--own)}#ops122 .brs em.foe{color:var(--foe)}',
      '.nws li{padding:3px 0 3px 11px;position:relative;color:var(--text);text-wrap:pretty}.nws li:before{content:"";position:absolute;left:0;top:9px;width:5px;height:5px;border-radius:50%;background:var(--nob)}.nws li.own:before{background:var(--own)}.nws li.foe:before{background:var(--foe)}',
      '.og{border-top:1px solid var(--line);padding:9px 0 10px}.og.sel{background:linear-gradient(90deg,rgba(207,184,124,.10),transparent);margin:0 -18px;padding-left:18px;padding-right:18px}#ops122 .og-h{display:flex;align-items:center;gap:8px;width:100%}.og-h b{font-size:13.5px;font-weight:600}.og-h span{color:var(--dim)}.og-h:hover b{color:var(--khaki)}',
      '.og-s{display:flex;flex-wrap:wrap;align-items:center;gap:2px 14px;color:var(--dim);margin:4px 0 3px;font-size:11.5px}.og-k{margin:0 0 7px!important;color:#c3c2b0;font-size:11.5px;text-wrap:pretty}.og-s b{color:var(--text);font-weight:600;font-variant-numeric:tabular-nums}.hp{width:62px;height:5px;background:var(--raise2);border-radius:3px;overflow:hidden;display:block}.hp i{display:block;height:100%;background:var(--good)}.hp .mid{background:var(--warn)}.hp .low{background:var(--bad)}',
      '.pips{display:inline-flex;gap:2px;vertical-align:1px}.pips i{width:5px;height:8px;border-radius:1px;background:var(--raise2)}.pips .on{background:var(--khaki)}.pips.low .on{background:var(--bad)}',
      '.og-o{display:flex;flex-wrap:wrap;gap:4px}#ops122 .og-o button{border:1px solid var(--line2);border-radius:3px;padding:4px 9px;color:var(--text);background:transparent}#ops122 .og-o button:hover{border-color:var(--khaki)}#ops122 .og-o .on{background:var(--khaki);border-color:var(--khaki);color:#17140a;font-weight:600}',
      '.bt .bg1{margin:-2px 0 6px;color:var(--khaki);font-size:13px}.bt{border-top:1px solid var(--line);padding:10px 0 12px}.bt h4{display:flex;justify-content:space-between;margin:0 0 6px;font-size:14px;font-weight:600}.bt time{color:var(--dim);font-weight:400;font-size:12px;font-variant-numeric:tabular-nums}.bt-s{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:6px;line-height:1.6}.bt-s small{display:block;color:var(--dim);font-size:11px}.bt-n{display:block;font-style:normal;color:var(--dim);font-size:12px}.bt-s .arm{margin-right:7px;vertical-align:-3px}#ops122 .bt-b .nomap{flex-basis:100%}.bt-l:empty{display:none}.bt-l{color:var(--dim)}.bt-b{flex-wrap:wrap;display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}.nomap{color:var(--warn);flex:1;min-width:180px}.res{color:var(--text)}',
      '.op-bar{grid-area:bar;display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 16px;border-top:1px solid var(--line);background:var(--pan)}.op-bar p{flex:1;color:var(--dim);min-width:0}',
      // the pages
      '.op-pg{display:none;grid-column:2/4;grid-row:2/4;min-height:0;background:var(--pan)}.paged .op-m,.paged .op-key,.paged .op-r{display:none!important}.paged .op-pg{display:grid;grid-template-columns:minmax(300px,.8fr) minmax(400px,1.2fr);grid-template-rows:minmax(0,1fr)}',
      '.pg-a,.pg-b{overflow:auto;padding:16px 20px 24px;user-select:text;scrollbar-width:thin;scrollbar-color:var(--line2) transparent}.pg-b{border-left:1px solid var(--line);background:#0d100e}.pg-a p{max-width:60ch;text-wrap:pretty}#ops122 .task{font-size:14px;line-height:1.5}#ops122 .pg-b>h3:first-child{margin-top:0}',
      // the plan of the ground: the same print as the map of the operation
      '.gp{margin:0;max-width:440px}.gp-s{position:relative;aspect-ratio:1;background:#d9cda8;overflow:hidden;border-radius:2px;box-shadow:inset 0 0 0 1px #3f331b}.gp-s svg{position:absolute;inset:0;width:100%;height:100%;display:block}.gp path,.gp rect{vector-effect:non-scaling-stroke}',
      '.g-wood{fill:#b3bb8e}.g-water{fill:#9fbfc2}.g-bank{fill:none;stroke:#4b7078;stroke-width:1px}.g-street{fill:#efe6cb}.g-yards{fill:#c7b894}.g-house{fill:#8b6650}.g-public{fill:#4e3528}.g-bridge{fill:#efe6cb;stroke:#2a2013;stroke-width:1.2px}.g-rail{fill:none;stroke:#3a3226;stroke-width:2px}.g-ties{fill:none;stroke:#efe6cb;stroke-width:.9px;stroke-dasharray:3 3}',
      '.gz{stroke-width:1.6px}.gz.own{fill:url(#gp-own);stroke:var(--pown)}.gz.foe{fill:url(#gp-foe);stroke:var(--pfoe)}.h-own{fill:var(--pown);opacity:.5}.h-foe{fill:var(--pfoe);opacity:.42}',
      '.ob{display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;font:700 10px/1 var(--font);background:#6d6547;color:#fff;box-shadow:0 0 0 1.4px #f6efd9;flex:none}.ob.own{background:var(--pown)}.ob.foe{background:var(--pfoe)}.gp-s .ob{position:absolute;margin:-8px 0 0 -8px}.gp-m{position:absolute;left:8px;bottom:6px;width:calc(100% - 16px);font-size:9.5px;line-height:11px;color:#2a2013;text-shadow:0 0 3px #efe6cb,0 0 2px #efe6cb}.gp-m i{display:block;height:4px;margin-bottom:2px;border:1px solid #2a2013;border-top:0}',
      '.gp figcaption{display:flex;gap:18px;padding:7px 0 6px;color:var(--dim)}.gp figcaption .own:before,.gp figcaption .foe:before{content:"";display:inline-block;width:14px;height:10px;margin:0 7px -1px 0;border:1.5px solid var(--own);background:rgba(var(--owna),.28)}.gp figcaption .foe:before{border-color:var(--foe);background:rgba(var(--foea),.28)}.obs{columns:2;column-gap:16px}.obs li{display:flex;align-items:center;gap:8px;padding:3px 0 3px 2px;break-inside:avoid}',
      '.sup li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 12px;padding:4px 0}.sup em{flex-basis:100%;font-style:normal;color:var(--faint);font-size:11px}.sup li+li{border-top:1px solid #1d221d}.sup b{font-weight:500}.sup span{color:var(--dim)}',
      '.fg-c{margin:6px 0 2px;color:var(--dim)}.fg>header{display:flex;align-items:center;gap:8px;padding-bottom:6px;border-bottom:1px solid var(--line2)}.fg>header b{font-size:14px;font-weight:600}.fg>header span{color:var(--dim);margin-left:auto}.fg+.fg{margin-top:22px}.fg.in{margin:0 0 10px;padding:4px 0 2px;border-top:1px solid var(--line)}',
      '.pl h5{display:flex;justify-content:space-between;margin:10px 0 2px;font-size:11px;font-weight:600;color:var(--dim)}.pl h5 em{font-style:normal;color:var(--warn);font-weight:400}',
      '.sq,.cat li{display:grid;grid-template-columns:20px minmax(90px,1.1fr) minmax(70px,1fr) 52px 54px 104px;align-items:center;gap:0 8px;min-height:27px;border-top:1px solid #1a1f1b}.fg.in .sq{grid-template-columns:minmax(90px,1.1fr) minmax(60px,1fr) 52px 50px 104px}.cat li{grid-template-columns:minmax(120px,1fr) minmax(90px,1fr) 110px}',
      '.sq b,.cat li>b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sq .ld,.cat li>span{color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ld i{font-style:normal;color:var(--khaki);margin-left:6px}.gr{font-size:11px;color:var(--faint)}.gr.g2{color:var(--khaki)}.sq em,.cat em{font-style:normal;text-align:right;color:var(--text);font-variant-numeric:tabular-nums;white-space:nowrap}.cat em{color:var(--faint)}#ops122 .sq em.warn{color:var(--warn)}#ops122 .sq em.bad{color:var(--bad)}.sq.off b,.sq.off .ld,.sq.off em{opacity:.45}',
      '#ops122 .ck{width:15px;height:15px;border:1.5px solid var(--line2);border-radius:3px;display:grid;place-items:center}#ops122 .ck[aria-checked="true"]{background:var(--khaki);border-color:var(--khaki)}.ck[aria-checked="true"]:after{content:"";width:7px;height:4px;border:solid #17140a;border-width:0 0 2px 2px;transform:rotate(-45deg) translate(0,-1px)}',
      '#ops122 button.buy{border:1px solid var(--line2);border-radius:3px;padding:2px 8px;font-size:11px;display:flex;justify-content:space-between;gap:6px;white-space:nowrap}#ops122 button.buy:hover{border-color:var(--khaki)}#ops122 button.buy:disabled{opacity:.4;cursor:default;border-color:var(--line)}#ops122 .buy b{color:var(--khaki);font-weight:600}#ops122 button:disabled{cursor:default}#ops122 .op-bar button:disabled{opacity:.4}',
      '#ops122 .ask{display:flex;justify-content:space-between;width:100%;margin-top:10px;padding:6px 10px;border:1px dashed var(--line2);border-radius:3px;color:var(--khaki)}.ask span{color:var(--dim)}#ops122 .lnk{color:var(--khaki);text-decoration:underline;text-underline-offset:2px;text-decoration-thickness:1px}.bt .lnk{float:right}',
      '.gnd{display:flex;height:22px;border-radius:3px;overflow:hidden;font-size:11px;line-height:22px;margin-bottom:12px}.gnd span{padding:0 0 0 8px;overflow:hidden;white-space:nowrap;color:#101311;font-weight:600}.gnd span[style="flex:0"]{padding:0}.gnd .own{background:var(--own)}.gnd .foe{background:var(--foe)}',
      '.los{border-collapse:collapse;width:100%;max-width:440px;font-variant-numeric:tabular-nums}.los.sqs{max-width:none}.los th{font-weight:400;color:var(--dim);text-align:right;padding:3px 0}.los th:first-child,.los td:first-child{text-align:left}.los td{text-align:right;padding:4px 0;border-top:1px solid #1d221d}.los td+td,.los th+th{padding-left:16px}.los b{font-weight:500}.los td span{color:var(--dim)}.los .gone{color:var(--bad)}.los .bg td{color:var(--khaki);padding-top:12px;font-size:11px}',
      '.op-say{position:absolute;left:50%;bottom:66px;transform:translateX(-50%);background:var(--raise2);border:1px solid var(--line2);border-radius:4px;padding:8px 14px;opacity:0;pointer-events:none;transition:opacity .15s}.op-say.on{opacity:1}',
      '@media (max-width:1100px){.op-pg{grid-column:1/3;grid-row:2/5}.paged .op-l{display:none!important}}',
      // the map
      '.op-m{grid-area:map;position:relative;overflow:hidden;background:var(--paper);min-width:0}.op-map{position:absolute;inset:0;width:100%;height:100%;display:block}.op-m:after{content:"";position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 70px rgba(74,52,18,.34),inset 0 0 0 1px rgba(0,0,0,.45)}',
      '.op-c .m-neat,.op-c .m-neat2{fill:none;stroke:#3f331b;stroke-width:calc(1px*var(--u))}.op-c .m-neat2{stroke-width:calc(2.6px*var(--u))}.op-c path,.op-live path{fill:none;stroke-linejoin:round;stroke-linecap:round}.m-paper{fill:var(--paper)}.op-c .m-wood{fill:#aeb68a;stroke:none;opacity:.75}.op-c .m-heath{fill:#c6b38b;stroke:none;opacity:.8}.m-grid{stroke:#6d5a34;stroke-width:calc(.6px*var(--u));opacity:.28}',
      '.m-bank{stroke:#4b7078;stroke-width:calc(var(--w)*10px + 1.7px*var(--u))}.m-river{stroke:#9fbfc2;stroke-width:calc(var(--w)*10px + .3px*var(--u))}.m-canal{stroke:#3f7480;stroke-width:calc(1.25px*var(--u))}',
      '.m-band{stroke:#8c5a78;stroke-width:calc(7px*var(--u));opacity:.16}.m-border{stroke:#6f3f5d;stroke-width:calc(1.1px*var(--u));stroke-dasharray:calc(7px*var(--u)) calc(3px*var(--u)) calc(1.4px*var(--u)) calc(3px*var(--u))}',
      '.op-c .m-town{fill:#7d5a44;stroke:none;opacity:.82}.m-rail{stroke:#3a3226;stroke-width:calc(1.5px*var(--u))}.m-ties{stroke:var(--paper);stroke-width:calc(.7px*var(--u));stroke-dasharray:calc(4px*var(--u)) calc(4px*var(--u));stroke-linecap:butt!important}',
      '.m-roadc{stroke:#7b5a34;stroke-width:calc(1.9px*var(--u))}.m-road{stroke:#ead9a8;stroke-width:calc(.9px*var(--u))}',
      '.l-case{stroke:#2a2013;stroke-width:calc(6px*var(--u))}.l-road{stroke-width:calc(3.8px*var(--u))}.l-road.own{stroke:var(--oroad)}.l-road.foe{stroke:var(--froad)}.l-road.nob{stroke:#e9dcb4}.l-track{stroke:var(--pnob);stroke-width:calc(1.5px*var(--u));stroke-dasharray:calc(5px*var(--u)) calc(4px*var(--u));opacity:.75}.l-track.own{stroke:var(--pown)}.l-track.foe{stroke:var(--pfoe)}.l-ferry{stroke:#2b5a68;stroke-width:calc(1.6px*var(--u));stroke-dasharray:calc(1.5px*var(--u)) calc(4px*var(--u))}',
      '.ar-way{stroke:#f4d774;stroke-width:calc(2px*var(--u))}.ar-l{stroke:var(--pown)}.ar.attack .ar-l{stroke-width:calc(4.6px*var(--u))}.ar.move .ar-l{stroke-width:calc(2.2px*var(--u));stroke-dasharray:calc(5px*var(--u)) calc(4px*var(--u))}.op-live .ar-h{fill:var(--pown)}.ar{opacity:.86}.ar.sel{opacity:1}.ar.sel .ar-l{stroke:var(--osel)}',
      '.op-over{position:absolute;inset:0}.op-over>*{position:absolute}.op-lead{left:0;top:0;pointer-events:none;fill:none;stroke-width:1.1}.op-lead .own{stroke:var(--pown)}.op-lead .foe{stroke:var(--pfoe)}',
      '#ops122 .nd{width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:#2a2417;display:grid;place-items:center;box-shadow:0 1px 3px rgba(40,25,5,.5)}.nd:hover{box-shadow:0 0 0 2px #2a2417}.nd.sel{box-shadow:0 0 0 2px var(--khaki),0 0 0 4px #2a2417!important}',
      '#ops122 .nd.src{width:15px;height:15px;margin:-8px 0 0 -8px;border-radius:2px;background:var(--paper);border:2px solid var(--pnob)}#ops122 .nd.sown{border-color:var(--pown)}#ops122 .nd.sfoe{border-color:var(--pfoe)}.nd.can{animation:op-can 1.5s ease-in-out infinite}@keyframes op-can{50%{box-shadow:0 0 0 7px rgba(var(--ocan),.42)}}',
      '.nl{font-size:12px;font-weight:700;line-height:13px;color:#1d1608;text-align:center;white-space:nowrap;pointer-events:none;text-shadow:0 0 2px var(--paper),0 0 2px var(--paper),0 0 3px var(--paper),0 0 4px var(--paper)}.nl.src{font-size:10.5px;font-weight:600;color:#4d4227}',
      '.tn{font-size:10px;line-height:12px;color:#54442a;white-space:nowrap;pointer-events:none;text-shadow:0 0 2px var(--paper),0 0 3px var(--paper)}.tn.t1{font-size:12px;font-weight:600}',
      '.op-m .arm.own{stroke:var(--pown)}.op-m .arm.foe{stroke:var(--pfoe)}.op-m .arm .a-b{fill:var(--ochip)}.op-m .arm.foe .a-b{fill:var(--fchip)}#ops122 .st{height:15px}.st .arm{position:absolute;top:0;width:20px;height:15px}',
      '.ct{background:#efe6cb;border-radius:2px;box-shadow:0 1px 3px rgba(40,25,5,.45);border-left:3px solid var(--pown);padding:1px 0}.ct.foe{border-left-color:var(--pfoe)}#ops122 .ct button{display:flex;align-items:center;gap:5px;height:16px;width:100%;padding:0 5px;font-size:10.5px;color:#221a0b;white-space:nowrap}.ct .arm{width:15px;height:12px}#ops122 .ct.own button:hover{background:#dccfa5}#ops122 .ct .sel{background:var(--pown);color:#fff}',
      '#ops122 .bm{display:flex;align-items:center;gap:5px;height:17px;padding:0 6px 0 5px;background:#efe6cb;border-radius:2px;border-left:3px solid #8a2417;box-shadow:0 1px 3px rgba(40,25,5,.45);font-size:10.5px;font-weight:600;color:#221a0b;white-space:nowrap}#ops122 .bm:hover{background:#dccfa5}#ops122 .bm.b-work{border-left-color:#8a6a1c}#ops122 .bm.b-bailey{border-left-color:#5b5a3a}.bm .span{width:15px;height:10px;stroke:#3a3226}.bm .span.b-blown{stroke:#3a3226}.bm .span .x{stroke:#a02c1d}.bm .span.b-bailey{stroke:#3a3226}',
      '.op-lead .bx-c{stroke:#efe6cb;stroke-width:15px;stroke-linecap:round}.op-lead .bx{stroke:#a02c1d;stroke-width:2.6;stroke-linecap:round}.op-lead .bx-b{stroke:#3a3226;stroke-width:1.2;stroke-linejoin:round}.op-lead .bx-l{stroke:#3a3226}',
      '.op-in{position:absolute;left:10px;top:10px;display:none;overflow:hidden;background:var(--paper);border:1.5px solid #3f331b;box-shadow:0 2px 8px rgba(40,25,5,.4)}.op-in.on{display:block}.op-in>b{position:absolute;left:0;top:0;padding:1px 7px 2px;font-size:11px;font-weight:600;background:#3f331b;color:#efe6cb}.op-in>.k-s{position:absolute;right:6px;bottom:4px;font-size:9.5px;color:#33290f;text-shadow:0 0 3px var(--paper)}.op-in .m-neat,.op-in .m-neat2{display:none}',
      '.in-box{stroke:#3f331b;stroke-width:calc(1.2px*var(--u))}.in-ray{stroke:#3f331b;stroke-width:calc(.8px*var(--u));opacity:.6}',
      '.op-key{grid-area:key;display:flex;align-items:center;gap:12px;padding:0 10px;background:#c5b78f;color:#33290f;font-size:10px;border-top:1px solid #7a6a40;min-width:0;overflow:hidden}.k-n{display:flex;align-items:center;gap:3px;font-weight:700}.k-n svg{width:9px;height:14px;fill:#33290f}.k-s{display:flex;align-items:center;gap:5px;white-space:nowrap}.k-s i{display:block;height:5px;border:1px solid #33290f;border-top:0}.k-c{margin-left:auto;font-size:9px;line-height:1.15;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      // narrower: the ladders become three tabs over the map, the orders stand beside it
      '@media (max-width:1100px){#ops122.on{grid-template-columns:minmax(300px,.92fr) minmax(360px,1fr);grid-template-rows:54px auto minmax(0,1fr) 24px 54px;grid-template-areas:"top top" "left left" "map right" "key right" "bar bar"}.op-l{display:grid;grid-template-columns:repeat(3,1fr);gap:0 6px;border-right:0;border-bottom:1px solid var(--line);padding:6px 10px;overflow:visible}.fr+.fr{border-top:0;padding-top:4px;border-left:1px solid var(--line)}.fr{padding:4px 0 2px}.fr-h span,.fr ol .rg-n,.fr ol .rg-f,.fr ol em,.fr .lk .span{display:none!important}.fr ol{display:flex;align-items:center;padding:0 6px}.fr ol{flex-direction:row-reverse;justify-content:flex-end}.fr .rg.flank{order:-1;padding-left:4px}.rg button{display:block!important;padding:0!important;min-height:0;width:24px}.lk,.lk.br{height:3px;width:9px;margin:0;border-left:0;background:#4a4a3e}.lk.open{background:var(--khaki)}',
      '  .op-t span,.op-cal li .sky{display:none}.op-cal li{width:25px;height:26px}.op-top{gap:10px;padding:0 10px}.op-r{padding:12px 14px 18px}.og.sel{margin:0 -14px;padding-left:14px;padding-right:14px}.op-bar p{font-size:11px;line-height:1.3}}',
      '@media (prefers-reduced-motion:reduce){.nd.can{animation:none;box-shadow:0 0 0 6px rgba(var(--ocan),.42)}}',
    ].join('\n');
    W.document.head.appendChild(s);
  }

  W.OpScreens122 = { open: open, close: close, html: html, draw: draw, country: country, planOf: planOf, outline: outline, chances: chances, briefOf: briefOf, frontsOf: frontsOf, get state() { return S; } };
})();
