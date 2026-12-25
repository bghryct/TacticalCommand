/* Round 122 — THE PLAYER'S BATTERIES ARE HIS (`window.Guns122`, switch `game.playerGuns122`).
 *
 * With Auto on, the commander that plays the computer's side also plays the player's, and it spent his off-map fire missions by
 * itself: the first within a minute of H, twelve seconds after it on one map (INTEGRATE2's ledger). They are his biggest
 * decision. Now Auto points at the target instead: a ring on the ground and a card beside "Call for fire": who saw it, what is
 * there, which battery is ready and how long its shells take. Fire (or Enter) sends it, No sends it away, and after LAPSE seconds
 * of battle it is gone by itself. The option "Auto may call artillery" (`game.autoArty122`, off, remembered) gives Auto the guns
 * back. The computer's own side is not touched: `_aiCallForFire` asks here only for `game.playerTeam`.
 *
 *   Guns122.ask(game, pick, at, observer, worth, contacts) -> true when a card went up   (from the commander's tick)
 *   Guns122.take(game) / Guns122.drop(game, 'no' | 'lapsed')
 * State: game.ask122 = { key, name, x, z, t, until, observed, who, what, delay } or null; game.askNo122 = places not to ask about. */
(function () {
  'use strict';
  var A = null, el = null, btn = null, ring = null, shown = null, docks = 0;
  var LAPSE = 30,            // s of battle a card stands
    WORTH = 4,               // the commander's own score of a target (`_aiCallForFire`: 1.3 a standing man, 2 dug in): three men or more
    QUIET = { no: 120, lapsed: 60 }, NEAR = 30;      // s nobody asks about that ground again (30 u round it)
  function hyp(a, b) { return Math.sqrt(a * a + b * b); }

  /** What is there, in an observer's words. */
  function sayWhat(g, at, contacts) {
    var L = (contacts || []).filter(function (e) { return e.pos && hyp(e.pos.x - at.x, e.pos.z - at.z) < 17; }), n = L.length, veh = 0, dug = 0, inn = 0, mov = 0;
    L.forEach(function (e) { if (e.def && e.def.vehicle) veh++; else if (e.garrison || e._strSpot != null) inn++; else if (e.dugin > 0) dug++; if (e.path && e.path.length) mov++; });
    var w = !n ? 'the enemy at the objective' : veh >= 2 ? (mov * 2 > n ? 'tanks on the move' : 'tanks forming up') : veh ? 'a vehicle and men round it' : inn * 2 >= n ? 'men in the houses' : dug * 2 >= n ? 'infantry dug in' : mov * 2 > n ? 'infantry on the move' : 'infantry in the open';
    var v = null, bd = 40; (g.victoryPoints || []).forEach(function (q) { var d = hyp(q.x - at.x, q.z - at.z); if (d < bd && q.label) { bd = d; v = q; } });
    return w + (v ? ' near ' + v.label : '');
  }
  function quiet(g, x, z) {
    g.askNo122 = (g.askNo122 || []).filter(function (q) { return g.time < q.until && q.map === g.mapDef; });
    return g.askNo122.some(function (q) { return hyp(q.x - x, q.z - z) < NEAR; });
  }
  function ask(g, pick, at, observer, worth, contacts) {
    if (!pick || g.battleOver || (g.ask122 && live(g))) return false;
    // (no knot of men seen, but a flag of ours is being lifted: the commander shells the flag, with a score of nothing. He must be standing on it)
    var flag = !worth && (g.victoryPoints || []).filter(function (v) { return v.x === at.x && v.z === at.z; })[0];
    if (!(worth >= WORTH || flag) || quiet(g, at.x, at.z)) return false;
    g.ask122 = { key: pick.key, name: pick.def.name, delay: pick.def.delay || 0, spread: pick.def.spread || 8, x: at.x, z: at.z, t: g.time, until: g.time + LAPSE, map: g.mapDef, observed: !!observer, who: observer ? 'Observer' : 'Report', what: flag ? 'the enemy is taking ' + (flag.label || 'objective ' + (flag.name || '')).trim() + ', nobody sees him' : sayWhat(g, at, contacts) };
    return true;
  }
  /** Is the card still good: this battle, in time, and the battery still there? */
  function live(g) {
    var a = g.ask122;
    return !!a && a.map === g.mapDef && g.time >= a.t && g.time <= a.until && !g.battleOver && (!g.supportLeft || g.supportLeft(g.playerTeam, a.key) > 0);
  }
  function take(g) {
    var a = g.ask122;
    if (!a || !live(g)) return false;
    g.ask122 = null;
    return g.callFireMission(g.playerTeam, a.key, a.x, a.z, { observed: a.observed, safe: true });
  }
  function drop(g, why) {
    var a = g.ask122;
    if (!a) return;
    g.ask122 = null; (g.askNo122 = g.askNo122 || []).push({ x: a.x, z: a.z, until: g.time + (QUIET[why] || QUIET.lapsed), map: a.map });
  }

  // ---- the card, the ring, the option --------------------------------------------
  var CSS = '#ask122{position:fixed;right:236px;top:222px;width:286px;z-index:95;display:none;background:rgba(14,17,13,.95);border:1px solid #3a4132;border-left:3px solid #d8b46a;border-radius:2px;color:#e8e4d6;font:600 13px/1.35 "Avenir Next",Avenir,system-ui,sans-serif;padding:9px 11px 11px;box-shadow:0 6px 18px rgba(0,0,0,.45)}'
    + '#ask122 b{display:block;font-size:10.5px;letter-spacing:1.4px;text-transform:uppercase;color:#d8b46a;margin-bottom:3px}#ask122 .w{cursor:pointer}#ask122 .w:hover{color:#fff}#ask122 .g{display:block;color:#a9ad9c;font-weight:500;font-size:12px;margin:2px 0 8px}'
    + '#ask122 button{font:600 12.5px/1 inherit;font-family:inherit;padding:7px 11px;border-radius:2px;border:1px solid #4a5140;background:#20251c;color:#e8e4d6;cursor:pointer;margin-right:7px}#ask122 button.go{background:#d8b46a;border-color:#d8b46a;color:#14150f}#ask122 kbd{font:600 10.5px/1 ui-monospace,Menlo,monospace;opacity:.75;margin-left:6px}'
    + '#ask122 i{position:absolute;left:0;bottom:0;height:2px;background:#d8b46a;width:100%;transform-origin:left}@media (max-width:900px){#ask122{right:8px;top:auto;bottom:96px;width:min(286px,calc(100vw - 16px))}}';
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function build(g) {
    var D = document, st = D.createElement('style'); st.textContent = CSS; D.head.appendChild(st);
    el = D.createElement('div'); el.id = 'ask122'; el.setAttribute('role', 'status'); D.body.appendChild(el);
    el.addEventListener('mousedown', function (e) { e.stopPropagation(); });
    el.addEventListener('click', function (e) {
      e.stopPropagation(); var t = e.target.closest ? e.target.closest('[data-a]') : null, a = g.ask122;
      if (!t || !a) return;
      if (t.dataset.a === 'go') take(g); else if (t.dataset.a === 'no') drop(g, 'no'); else if (g.cameraRig && !g.fpv) g.cameraRig.target.set(a.x, g.terrain.heightAt(a.x, a.z), a.z);
      if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); paint(g);
    });
    D.addEventListener('keydown', function (e) {
      if (!g.ask122 || e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.code !== 'Enter' && e.code !== 'NumpadEnter')) return;
      if (g.mode !== 'play' || g.pendingRoute || g.playerGuns122 !== true || g.hk || !shown || (D.activeElement && /INPUT|TEXTAREA|SELECT|BUTTON/.test(D.activeElement.tagName))) return;
      e.preventDefault(); take(g); paint(g);
    });
    btn = D.createElement('button'); btn.id = 'btnArty122'; btn.type = 'button'; btn.className = 'btn';
    btn.title = 'Off: Auto points out targets for your batteries and you decide. On: Auto fires them itself.';
    btn.addEventListener('click', function (e) { e.stopPropagation(); g.autoArty122 = g.autoArty122 !== true; try { localStorage.setItem('tc_autoarty122', g.autoArty122 ? '1' : '0'); } catch (e) { /* private mode */ } if (g.autoArty122 && g.ask122) g.ask122 = null; paint(g); btn.blur(); });
    if (A.THREE && g.scene) {
      // (a band half a unit wide laid on the ground: a line is one pixel at any distance, and nobody saw it)
      var T = A.THREE, n = 64, geo = new T.BufferGeometry(), ix = []; geo.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 6), 3));
      for (var i = 0; i < n; i++) { var a = i * 2, b = (i + 1) % n * 2; ix.push(a, a + 1, b, a + 1, b + 1, b); }
      geo.setIndex(ix);
      ring = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xffb648, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: T.DoubleSide })); ring.frustumCulled = false; ring.renderOrder = 30; ring.visible = false; g.scene.add(ring);
    }
  }
  /** THE OPTION'S PLACE IS THE OPTIONS PANEL, which ui117.js builds after this module is installed (at install it was not there, and the button stood
   *  at the end of the top bar, off the edge of a narrow window). The top bar when there is no such panel. */
  function dock() {
    var more = document.getElementById('u7More'), home = more || (++docks > 15 ? document.getElementById('topBar') : null);
    if (more) docks = 0;
    if (home && btn.parentNode !== home) home.appendChild(btn);
  }
  function lay(g, a) {
    var p = ring.geometry.attributes.position, n = p.count / 2, R = Math.max(7, a.spread * 1.1);
    for (var i = 0; i < n * 2; i++) { var q = (i >> 1) / n * 6.28318, r = R - (i & 1) * 0.55, x = a.x + Math.cos(q) * r, z = a.z + Math.sin(q) * r; p.setXYZ(i, x, g.terrain.heightAt(x, z) + 0.25, z); }
    p.needsUpdate = true; if (ring.parent !== g.scene) g.scene.add(ring);
  }
  function paint(g) {
    var on = g.playerGuns122 === true, a = on && g.mode === 'play' && live(g) ? g.ask122 : null;
    if (g.ask122 && !live(g)) drop(g, 'lapsed');
    if (btn) { dock(); btn.style.display = on ? '' : 'none'; btn.textContent = 'Auto may call artillery: ' + (g.autoArty122 === true ? 'yes' : 'no'); btn.classList.toggle('active', g.autoArty122 === true); }
    if (!el) return;
    if (a !== shown) {
      shown = a; el.style.display = a ? 'block' : 'none'; if (ring) { ring.visible = !!a; if (a) lay(g, a); }
      if (a) el.innerHTML = '<b>' + a.who + '</b><span class="w" data-a="look" title="Show me">' + esc(a.what.charAt(0).toUpperCase() + a.what.slice(1)) + '</span><span class="g">' + esc(a.name) + ' ready' + (a.delay ? ', first shells in ' + Math.round(a.delay) + ' s' : '') + '</span><button class="go" data-a="go">Fire<kbd>Enter</kbd></button><button data-a="no">No</button><i></i>';
    }
    if (a) { el.lastChild.style.transform = 'scaleX(' + Math.max(0, (a.until - g.time) / LAPSE).toFixed(3) + ')'; if (ring) ring.material.opacity = 0.55 + 0.4 * Math.abs(Math.sin(Date.now() / 420)); }
  }
  function install(api) {
    if (A) return; A = api; var g = api.game;
    try { g.autoArty122 = localStorage.getItem('tc_autoarty122') === '1'; } catch (e) { g.autoArty122 = false; }
    if (typeof document === 'undefined') return;
    (api.cosmeticScope || function (f) { f(); })(function () { build(g); });      // new geometry draws random numbers for its name
    paint(g); setInterval(function () { paint(g); }, 200);
  }
  window.Guns122 = { install: install, ask: ask, take: take, drop: drop, live: live, sayWhat: sayWhat, LAPSE: LAPSE, WORTH: WORTH };
})();
