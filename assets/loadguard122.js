// loadguard122.js (round 122): A PART OF THE GAME THAT DID NOT COME DOWN IS SAID, NOT PLAYED WITHOUT. The page is 350 files; one lost on the way (a dropped connection) and the battle
// opened without houses, or without the enemy's orders, and nothing told the player. The page loads itself again once by itself; if a file is missing then too, it says which.
(function () {
  'use strict';
  const lost = [], KEY = 'tc.again122';
  window.addEventListener('error', e => {      // a file's error does not bubble: it is caught on the way down
    const s = e.target; if (!s || s.tagName !== 'SCRIPT' || !s.src || s.async || document.readyState !== 'loading') return;      // packs fetched later have their own way out
    lost.push(s.src.split('/').pop().split('?')[0]);
  }, true);
  document.addEventListener('DOMContentLoaded', () => {
    let again = true; try { again = sessionStorage.getItem(KEY) === '1'; if (lost.length && !again) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch (e) { /* no storage: say it at once */ }
    if (!lost.length) return;
    if (!again) { location.reload(); return; }
    const d = document.createElement('div'); d.id = 'lost122'; d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483000;max-width:min(560px,92vw);padding:14px 18px;background:#1b1410;border:1px solid #b5552b;border-radius:6px;color:#f0e6d8;font:14px/1.45 "Segoe UI",Tahoma,sans-serif;box-shadow:0 6px 30px rgba(0,0,0,.6)';
    const t = document.createElement('span'), b = document.createElement('button');
    t.textContent = 'Part of the game did not load (' + lost.slice(0, 3).join(', ') + (lost.length > 3 ? ' and ' + (lost.length - 3) + ' more' : '') + '). Check your connection and load the page again. ';
    b.textContent = 'Load again'; b.style.cssText = 'margin-left:8px;padding:5px 12px;background:#b5552b;color:#fff;border:0;border-radius:4px;font:inherit;cursor:pointer'; b.onclick = () => location.reload();
    d.append(t, b); document.body.appendChild(d);
  });
  window.LoadGuard122 = { lost };
})();
