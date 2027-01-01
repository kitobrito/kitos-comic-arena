/* Fantasy Arena in the arena switches (loaded by scripts/tri-portal.js on every website page).
 * During the playtest, the button appears for admins and invited testers. After launch it links
 * everyone to the Fantasy Arena homepage and its account forms. Covers the homepage switch
 * (.home-arena-switch: Comic, Pokémon, Shinobi) and the inner pages' switch (.reference-game-switch). */
(function () {
  'use strict';
  var HREF = '/fantasy';
  var stopAt = Date.now() + 15000;
  var allowed = false;

  function canPlay(user) {
    return Boolean(user && (user.finalFantasyArenaTester === true || String(user.role || '').trim().toLowerCase() === 'admin'));
  }

  function addButtons() {
    if (!allowed) return;
    document.querySelectorAll('.home-arena-switch, .reference-game-switch').forEach(function (group) {
      if (group.querySelector('[href="' + HREF + '"]')) return;
      var home = group.classList.contains('home-arena-switch');
      var link = document.createElement('a');
      link.href = HREF;
      link.textContent = 'Fantasy';
      link.className = (home ? 'home-arena-switch-button ' : '') + 'ff-arena-switch-link';
      link.id = home ? 'home-arena-fantasy' : '';
      if (!link.id) link.removeAttribute('id');
      link.title = 'Fantasy Arena';
      group.appendChild(link);
      group.classList.add('has-ff');
    });
  }

  function addStyle() {
    var style = document.createElement('style');
    // Four buttons don't fit in one row of the 162px rail, so the switch becomes two rows of two.
    // (Doubled classes: these must win over reference-home.css's one-row switch.)
    style.textContent =
      'html#reference-home.tp-on .home-arena-switch.has-ff.has-ff{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))}' +
      'html#reference-home.tp-on .reference-game-switch.has-ff.has-ff{flex-wrap:wrap}' +
      'html#reference-home.tp-on .reference-game-switch.has-ff.has-ff a{flex:1 1 40%}' +
      'html#reference-home.tp-on a.ff-arena-switch-link.ff-arena-switch-link.ff-arena-switch-link{display:grid!important;place-items:center;text-decoration:none!important;' +
      'white-space:nowrap;padding-inline:2px!important;font-size:10px!important;' +
      'background:linear-gradient(#3550c8,#1c2c92 48%,#0a1050)!important;border-color:#eef1fa!important;color:#ffd86b!important}';
    document.head.appendChild(style);
  }

  function watch() {
    addButtons();
    if (!window.MutationObserver) return;
    var observer = new MutationObserver(function () {
      addButtons();
      if (Date.now() > stopAt) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { observer.disconnect(); }, 15000);
  }

  fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) {
      if (r.headers.get('X-Fantasy-Arena-Public') === '1') return { publicArena: true };
      return r.ok ? r.json() : null;
    })
    .then(function (d) {
      allowed = Boolean(d && (d.publicArena || canPlay(d.user)));
      if (!allowed) return;
      addStyle();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
      else watch();
    })
    .catch(function () { /* no button: the page stays as it is */ });
}());
