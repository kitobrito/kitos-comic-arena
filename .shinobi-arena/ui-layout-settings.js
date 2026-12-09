/*
 * Shinobi Arena Settings > User interface: choose Classic or Naruto-Arena for the character select and for
 * battles (ui-layout.js keeps the choice). Opens from the menu (both layouts), the classic header's USER INTERFACE
 * button and the battle options menu.
 */
(function () {
  'use strict';

  var L = window.ShinobiUiLayout;
  if (!L) return;
  var TABS = [['selection', 'Character select'], ['ingame', 'In-game']];
  var NOW = { selection: L.select, ingame: L.ingame };
  var tab = 'selection';
  var backdrop = null;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var nameOf = function (page, id) { return (L.OPTIONS[page].filter(function (o) { return o.id === id; })[0] || {}).name || id; };
  var inBattle = function () { var b = document.querySelector('#battle'); return Boolean(b && !b.hidden); };

  var css = '.shu-backdrop{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;background:rgba(5,3,2,.62);font-family:"Arena Condensed","Roboto Condensed",Arial,sans-serif}'
    + '.shu-backdrop[hidden]{display:none}'
    + '.shu-card{box-sizing:border-box;width:min(460px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;padding:18px;border:1.5px solid rgba(255,150,50,.85);border-radius:16px;'
    + 'background:radial-gradient(ellipse at 50% 0%,rgba(190,80,10,.3),transparent 60%),linear-gradient(180deg,#160f0c,#0a0807);box-shadow:0 0 22px rgba(240,120,20,.5),0 18px 40px #000b;color:#f3e9de}'
    + '.shu-card header{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}'
    + '.shu-card h2{margin:0;color:#fff;font:400 30px/1 "Arena Brush","Caveat Brush",cursive}'
    + '.shu-close{width:34px;height:34px;border:1.5px solid rgba(255,210,160,.45);border-radius:9px;background:#120d0b;color:#fff;font-size:22px;line-height:1;cursor:pointer}'
    + '.shu-sub{margin:0 0 12px;color:#cdbfb2;font-size:13px}'
    + '.shu-tabs{display:flex;gap:6px;margin-bottom:12px}'
    + '.shu-tab{flex:1;padding:9px;border:1.5px solid rgba(255,210,160,.4);border-radius:9px;background:#120d0b;color:#fff;font:700 14px/1 inherit;cursor:pointer}'
    + '.shu-tab.on{background:linear-gradient(180deg,#ff9a2e,#c4570b);border-color:rgba(255,210,160,.85)}'
    + '.shu-opt{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 8px;padding:12px;box-sizing:border-box;border:1.5px solid rgba(255,210,160,.3);border-radius:12px;background:rgba(20,14,11,.9);color:#f3e9de;text-align:left;cursor:pointer}'
    + '.shu-opt.on{border-color:#ff9a2e;box-shadow:0 0 12px rgba(240,120,20,.5)}'
    + '.shu-opt b{display:block;margin-bottom:3px;color:#fff;font-size:16px}.shu-opt small{color:#ffc27a;font-weight:700;margin-left:6px}'
    + '.shu-opt span{font-size:13px;line-height:1.3}'
    + '.shu-radio{flex:none;width:18px;height:18px;margin-left:auto;border:2px solid rgba(255,210,160,.6);border-radius:50%}'
    + '.shu-opt.on .shu-radio{border-color:#ff9a2e;background:radial-gradient(circle,#ff9a2e 45%,transparent 50%)}'
    + '.shu-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:6px;font-size:13px}'
    + '.shu-apply{padding:9px 16px;border:1.5px solid rgba(255,210,160,.85);border-radius:10px;background:linear-gradient(180deg,#ff9a2e,#c4570b);color:#fff;font:700 14px/1 inherit;cursor:pointer}';

  function render() {
    var saved = L.get(tab);
    backdrop.querySelector('.shu-tabs').innerHTML = TABS.map(function (t) {
      return '<button type="button" class="shu-tab' + (t[0] === tab ? ' on' : '') + '" data-shu-tab="' + t[0] + '" aria-pressed="' + (t[0] === tab) + '">' + t[1] + '</button>';
    }).join('');
    backdrop.querySelector('.shu-list').innerHTML = L.OPTIONS[tab].map(function (o) {
      var on = o.id === saved;
      return '<button type="button" class="shu-opt' + (on ? ' on' : '') + '" data-shu-choose="' + o.id + '" aria-pressed="' + on + '">'
        + '<span><b>' + esc(o.name) + (o.id === (L.DEFAULTS ? L.DEFAULTS[tab] : L.DEFAULT) ? '<small>Default</small>' : '') + '</b>' + esc(o.blurb) + '</span><i class="shu-radio" aria-hidden="true"></i></button>';
    }).join('');
    // Switching now reloads the page; in a battle that only makes sense for the battle layout, and the battle
    // reconnects on its own after the reload.
    var foot = backdrop.querySelector('.shu-foot');
    var showing = tab === 'ingame' ? inBattle() : !inBattle();
    if (saved !== NOW[tab] && showing) {
      foot.innerHTML = '<span>You are using <b>' + esc(nameOf(tab, NOW[tab])) + '</b> right now.</span><button type="button" class="shu-apply" data-shu-apply>Switch now</button>';
    } else if (saved !== NOW[tab]) {
      foot.innerHTML = '<span>Saved. ' + (tab === 'ingame' ? 'Your next battle' : 'The character select') + ' opens in <b>' + esc(nameOf(tab, saved)) + '</b>.</span>';
    } else {
      foot.innerHTML = '<span>You are using <b>' + esc(nameOf(tab, saved)) + '</b>. Your choice is saved on this device.</span>';
    }
  }

  function open(startTab) {
    tab = startTab === 'ingame' || startTab === 'selection' ? startTab : (inBattle() ? 'ingame' : 'selection');
    if (!backdrop) {
      var style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
      backdrop = document.createElement('div');
      backdrop.className = 'shu-backdrop';
      backdrop.innerHTML = '<section class="shu-card" role="dialog" aria-modal="true" aria-labelledby="shu-title">'
        + '<header><h2 id="shu-title">User interface</h2><button type="button" class="shu-close" aria-label="Close">&times;</button></header>'
        + '<p class="shu-sub">Choose how each screen looks.</p><nav class="shu-tabs" aria-label="Screen"></nav><div class="shu-list"></div><footer class="shu-foot"></footer></section>';
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop || e.target.closest('.shu-close')) { backdrop.hidden = true; return; }
        var t = e.target.closest('[data-shu-tab]');
        if (t) { tab = t.getAttribute('data-shu-tab'); render(); return; }
        var c = e.target.closest('[data-shu-choose]');
        if (c) { L.set(tab, c.getAttribute('data-shu-choose')); render(); return; }
        if (e.target.closest('[data-shu-apply]')) {
          var url = new URL(window.location.href);
          url.searchParams.delete('layout');
          window.location.replace(url.toString());
        }
      });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && backdrop && !backdrop.hidden) backdrop.hidden = true; });
      document.body.appendChild(backdrop);
    }
    backdrop.hidden = false;
    render();
  }
  window.ShinobiUiLayoutSettings = { open: open };

  // Entry points: a "User interface" item in the character select menu and in the battle options menu.
  document.addEventListener('DOMContentLoaded', function () {
    var menu = document.querySelector('#arena-menu');
    if (menu) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'ss-menu-item';
      item.textContent = 'User interface';
      item.addEventListener('click', function () { menu.hidden = true; open('selection'); });
      var note = menu.querySelector('#match-status');
      menu.insertBefore(item, note);
    }
    var battleMenu = document.querySelector('#battle-menu');
    if (battleMenu) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sh-ui-battle-btn';
      b.textContent = 'User interface';
      b.style.cssText = 'display:block;width:100%;margin:0 0 6px;padding:7px 10px;border:1px solid #ffffff55;border-radius:7px;background:#ffffff14;color:#fff;font:700 13px/1.1 sans-serif;text-align:left;cursor:pointer';
      b.addEventListener('click', function () { open('ingame'); });
      battleMenu.insertBefore(b, battleMenu.firstChild);
    }
  });
})();
