/*
 * Shinobi Arena classic character select (Settings > User interface > Character select > Classic).
 * Adds what the Naruto-Arena layout does not have: panel titles, a big stage showing the character you last
 * picked (or your first team member), and a User Interface button. Everything else is the same markup and
 * behaviour, arranged by classic-select.css.
 */
(function () {
  'use strict';

  var layouts = window.ShinobiUiLayout;
  if (!layouts || layouts.select !== 'arena') return;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var selection = document.querySelector('#selection');
    if (!selection) return;

    // Header: logo and buttons (Home, News, User Interface, Menu).
    var header = selection.querySelector('.ss-topbar');
    var logo = el('a', 'cs-logo');
    logo.href = '/shinobi';
    logo.innerHTML = '<i aria-hidden="true"></i><span>SHINOBI<b>-ARENA</b></span>';
    header.insertBefore(logo, header.firstChild);
    var ui = el('button', 'cs-nav-btn cs-ui-btn', 'USER INTERFACE');
    ui.type = 'button';
    ui.addEventListener('click', function () { if (window.ShinobiUiLayoutSettings) window.ShinobiUiLayoutSettings.open('selection'); });
    header.appendChild(ui);

    // Panel titles.
    [['.player-card', 'SELECT YOUR CHARACTER'], ['.picker', 'YOUR CHARACTERS'], ['.squad', 'YOUR TEAM'], ['#match-options', 'MATCH OPTIONS']]
      .forEach(function (pair) {
        var panel = selection.querySelector(pair[0]);
        if (panel) panel.insertBefore(el('h2', 'cs-title', pair[1]), panel.firstChild);
      });
    var tools = el('div', 'cs-tools');
    ['#tray-filter', '#tray-missions', '#tray-styles', '#unlock-characters'].forEach(function (id) {
      var button = selection.querySelector(id);
      if (button) tools.appendChild(button);
    });
    selection.appendChild(tools);

    // The stage: a big picture of the character you last picked.
    var card = selection.querySelector('.player-card');
    var stage = el('div', 'cs-stage');
    var picture = el('div', 'cs-stage-face');
    var name = el('p', 'cs-stage-name');
    var hint = el('p', 'cs-stage-hint', 'Click a character to see their skills. Double-click to add them to your team.');
    stage.append(picture, name, hint);
    card.insertBefore(stage, card.querySelector('#profile'));

    var shown = '';
    function update() {
      var pick = selection.querySelector('#fighters .fighter[aria-pressed="true"]') ||
        selection.querySelector('#team .squad-portrait');
      var label = pick ? (pick.getAttribute('aria-label') || '').replace(/^Remove /, '') : '';
      var img = pick && pick.querySelector('img');
      var key = label + '|' + (img ? img.src : '');
      if (key === shown) return;
      shown = key;
      picture.replaceChildren();
      if (img) {
        var big = el('img', 'portrait');
        big.alt = label;
        big.src = img.src;
        picture.appendChild(big);
      } else {
        picture.appendChild(el('span', 'cs-stage-empty', '?'));
      }
      name.textContent = label || 'Pick a character';
    }
    new MutationObserver(update).observe(selection, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'src'] });
    update();
  });
})();
