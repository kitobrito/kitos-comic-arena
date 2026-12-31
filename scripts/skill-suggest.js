/* Balance suggestions (kito, Dec 31): a small button in the top-right corner of every skill on each arena's
 * character pages. A signed-in player who isn't an admin taps it and writes a balance-change suggestion for that
 * skill; only admins can read them (/skill-suggestions). For admins the button shows how many new suggestions the
 * skill has and opens them.
 *
 * Pages mark a skill by giving its element these attributes (the button is added by itself, also to skills drawn later):
 *   data-suggest-arena="comic|pokemon|shinobi|fantasy"  data-suggest-character="<character id>"
 *   data-suggest-character-name="<name>"  data-suggest-skill="<skill id, if it has one>"  data-suggest-skill-name="<name>"
 * SkillSuggest.inboxLink(arena) gives a link for admins ("Balance suggestions: 3 new"), hidden for everyone else.
 * The server (skill-suggestions.cjs) checks everything again: sign-in, admins, length and how many a player can send.
 */
(function () {
  'use strict';
  if (window.SkillSuggest) return;
  var doc = document;
  var CSS = '/styles/skill-suggest.css?v=3';
  if (!doc.querySelector('link[data-skill-suggest-css]')) {
    var sheet = doc.createElement('link');
    sheet.rel = 'stylesheet'; sheet.href = CSS; sheet.setAttribute('data-skill-suggest-css', '');
    (doc.head || doc.documentElement).appendChild(sheet);
  }
  var ARENA_NAMES = { comic: 'Comic Arena', pokemon: 'Pokémon Arena', shinobi: 'Shinobi Arena', fantasy: 'Fantasy Arena' };
  var MIN = 10;
  var states = {};

  function el(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function skillKey(id, name) {
    var key = String(id || '').trim().toLowerCase();
    if (key) return key;
    return String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function state(arena) {
    if (!states[arena]) {
      states[arena] = fetch('/api/skill-suggestions/me?arena=' + encodeURIComponent(arena), { credentials: 'same-origin', cache: 'no-store' })
        .then(function (response) { return response.ok ? response.json() : null; })
        .catch(function () { return null; })
        .then(function (data) { return data || { signedIn: false, admin: false, canSuggest: false, offline: true }; });
    }
    return states[arena];
  }
  function inboxHref(arena, character, skill) {
    return '/skill-suggestions?arena=' + encodeURIComponent(arena) +
      (character ? '&character=' + encodeURIComponent(character) : '') + (skill ? '&skill=' + encodeURIComponent(skill) : '');
  }
  // A little balance scale.
  function icon() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    [['path', { d: 'M12 4v16M8 20h8M4 7h16M6 7l-3.2 6.5M6 7l3.2 6.5M18 7l-3.2 6.5M18 7l3.2 6.5' }],
     ['path', { d: 'M2.6 13.5a3.4 2 0 0 0 6.8 0zM14.6 13.5a3.4 2 0 0 0 6.8 0z', fill: 'currentColor' }],
     ['circle', { cx: '12', cy: '4.2', r: '1.4', fill: 'currentColor' }]].forEach(function (part) {
      var node = doc.createElementNS(ns, part[0]);
      node.setAttribute('fill', 'none'); node.setAttribute('stroke', 'currentColor'); node.setAttribute('stroke-width', '1.7');
      node.setAttribute('stroke-linecap', 'round'); node.setAttribute('stroke-linejoin', 'round');
      Object.keys(part[1]).forEach(function (key) { node.setAttribute(key, part[1][key]); });
      svg.appendChild(node);
    });
    return svg;
  }
  function info(node) {
    return {
      arena: String(node.getAttribute('data-suggest-arena') || '').toLowerCase(),
      character: node.getAttribute('data-suggest-character') || '',
      characterName: node.getAttribute('data-suggest-character-name') || '',
      skill: node.getAttribute('data-suggest-skill') || '',
      skillName: node.getAttribute('data-suggest-skill-name') || ''
    };
  }

  // The button and the window live in their own shadow DOM, so each arena's page styles (which restyle every button,
  // heading and text box) can't change them.
  var SHADOW_CSS = [
    ':host { all: initial; }',
    '*, *::before, *::after { box-sizing: border-box; }',
    '.button { position: relative; display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; margin: 0;',
    '  border: 1px solid rgba(0,0,0,.45); border-radius: 50%; background: rgba(255,255,255,.94); color: #2b2b2b; box-shadow: 0 1px 3px rgba(0,0,0,.35);',
    '  cursor: pointer; opacity: .85; font: 700 11px/1 system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-tap-highlight-color: transparent; }',
    '.button:hover, .button:focus-visible { opacity: 1; background: #fff4c2; }',
    '.button:focus-visible { outline: 2px solid #ff9400; outline-offset: 2px; }',
    '.button.is-admin { background: rgba(225,238,255,.96); }',
    'svg { width: 18px; height: 18px; display: block; }',
    '.badge { position: absolute; top: -7px; right: -8px; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; background: #d4222a; color: #fff;',
    '  font: 700 11px/17px system-ui, -apple-system, sans-serif; text-align: center; }',
    '.overlay { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(10,10,16,.62); }',
    '.window { position: relative; width: 100%; max-width: 460px; max-height: calc(100vh - 32px); overflow: auto; padding: 18px 18px 16px;',
    '  border-radius: 10px; border: 2px solid #1d1d1d; background: #fffdf6; color: #1d1d1d; box-shadow: 0 10px 30px rgba(0,0,0,.45);',
    '  font: 15px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; text-align: left; }',
    'h2 { margin: 0 34px 4px 0; font: 700 20px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; }',
    '.about { margin: 0 0 12px; color: #444; }',
    '.x { position: absolute; top: 8px; right: 8px; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 50%; background: transparent;',
    '  color: #333; font: 400 26px/1 system-ui, sans-serif; cursor: pointer; }',
    '.x:hover, .x:focus-visible { background: #eee; }',
    'form { display: grid; gap: 6px; margin: 0; }',
    'label { font-weight: 600; }',
    'textarea { width: 100%; min-height: 120px; resize: vertical; padding: 8px 10px; border: 1px solid #888; border-radius: 6px; background: #fff;',
    '  color: #111; font: 16px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }',
    'textarea:focus { outline: 2px solid #ff9400; outline-offset: 1px; }',
    '.count { justify-self: end; font-size: 12px; color: #666; }',
    '.note { margin: 0; font-size: 13px; color: #555; }',
    '.status { margin: 0; min-height: 1.2em; font-size: 14px; color: #333; }',
    '.status.is-bad { color: #b3141c; font-weight: 600; }',
    '.thanks { margin: 4px 0 8px; font-weight: 600; color: #146b2e; }',
    '.actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 6px; }',
    '.cancel, .send { min-height: 40px; padding: 0 16px; border-radius: 6px; font: 600 15px system-ui, -apple-system, "Segoe UI", sans-serif; cursor: pointer; }',
    '.cancel { border: 1px solid #888; background: #fff; color: #222; }',
    '.send { border: 1px solid #1d1d1d; background: #ff9400; color: #1d1d1d; }',
    '.send:disabled, .cancel:disabled { opacity: .5; cursor: default; }'
  ].join('\n');
  function shadowHost(tag, style) {
    var host = doc.createElement(tag);
    host.setAttribute('style', style);
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    var sheet = doc.createElement('style');
    sheet.textContent = SHADOW_CSS;
    root.appendChild(sheet);
    return { host: host, root: root };
  }

  // ---- The window where a player writes their suggestion.
  var open = null;
  function closeWindow() {
    if (!open) return;
    var was = open;
    open = null;
    was.host.remove();
    doc.removeEventListener('keydown', was.onKey, true);
    doc.documentElement.classList.remove('ss-locked');
    if (was.opener && was.opener.isConnected) was.opener.focus();
  }
  function openWindow(skill, opener, data) {
    closeWindow();
    var shell = shadowHost('skill-suggest-window', 'position:fixed !important;inset:0 !important;z-index:2147483000 !important;display:block !important;');
    var overlay = el('div', 'overlay');
    var box = el('div', 'window');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ss-title');
    var title = el('h2', '', 'Suggest a balance change'); title.id = 'ss-title';
    var about = el('p', 'about');
    about.append(el('strong', '', skill.skillName), ' · ' + (skill.characterName || skill.character));
    box.append(title, about);
    var close = el('button', 'x', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', closeWindow);
    box.appendChild(close);
    if (!data.signedIn) {
      box.appendChild(el('p', 'note', data.offline
        ? 'Suggestions can’t be sent right now. Please try again later.'
        : 'Sign in to send the admins a balance suggestion for this skill.'));
      var ok = el('button', 'send', 'OK'); ok.type = 'button'; ok.addEventListener('click', closeWindow);
      var row0 = el('div', 'actions'); row0.appendChild(ok); box.appendChild(row0);
    } else {
      var form = el('form');
      var done = el('p', 'status'); done.setAttribute('role', 'status');
      var label = el('label', '', 'What would you change, and why?');
      label.setAttribute('for', 'ss-text');
      var text = el('textarea'); text.id = 'ss-text'; text.rows = 6; text.maxLength = data.limit || 1000;
      text.placeholder = 'For example: lower the cooldown to 2, because it’s slow next to the other skills.';
      var count = el('span', 'count');
      var note = el('p', 'note', 'Only the admins read these.');
      var actions = el('div', 'actions');
      var cancel = el('button', 'cancel', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', closeWindow);
      var send = el('button', 'send', 'Send'); send.type = 'submit';
      actions.append(cancel, send);
      var tally = function () {
        count.textContent = text.value.length + ' / ' + (data.limit || 1000);
        send.disabled = text.value.trim().length < MIN;
      };
      text.addEventListener('input', tally);
      tally();
      form.append(label, text, count, note, done, actions);
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (send.disabled) return;
        send.disabled = true; cancel.disabled = true; text.readOnly = true;
        done.className = 'status'; done.textContent = 'Sending…';
        fetch('/api/skill-suggestions', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ arena: skill.arena, characterId: skill.character, characterName: skill.characterName,
            skillId: skill.skill, skillName: skill.skillName, text: text.value })
        }).then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (json) {
            if (!response.ok) throw new Error(json.error || 'Your suggestion could not be sent. Please try again.');
          });
        }).then(function () {
          form.replaceChildren(el('p', 'thanks', 'Thanks! Your suggestion is with the admins.'));
          var close2 = el('button', 'send', 'Close'); close2.type = 'button'; close2.addEventListener('click', closeWindow);
          var row = el('div', 'actions'); row.appendChild(close2); form.appendChild(row);
          close2.focus();
        }).catch(function (error) {
          done.className = 'status is-bad'; done.textContent = error.message;
          cancel.disabled = false; text.readOnly = false; tally();
        });
      });
      box.appendChild(form);
    }
    overlay.appendChild(box);
    overlay.addEventListener('click', function (event) { if (event.target === overlay) closeWindow(); });
    var onKey = function (event) {
      if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); closeWindow(); return; }
      if (event.key !== 'Tab') return;
      var stops = Array.prototype.filter.call(box.querySelectorAll('button, textarea'), function (node) { return !node.disabled; });
      if (!stops.length) return;
      var active = shell.root.activeElement || null;
      var first = stops[0], last = stops[stops.length - 1];
      if (event.shiftKey && (active === first || !active)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !active)) { event.preventDefault(); first.focus(); }
    };
    doc.addEventListener('keydown', onKey, true);
    shell.root.appendChild(overlay);
    doc.body.appendChild(shell.host);
    doc.documentElement.classList.add('ss-locked');
    open = { host: shell.host, onKey: onKey, opener: opener };
    var focus = box.querySelector('textarea') || box.querySelector('.send');
    if (focus) focus.focus();
  }

  // ---- The button on each skill.
  function attach(node) {
    if (!node || node.__skillSuggest) return;
    var skill = info(node);
    if (!ARENA_NAMES[skill.arena] || !skill.character || !skill.skillName) return;
    node.__skillSuggest = true;
    node.classList.add('ss-host');
    var shell = shadowHost('skill-suggest-button', 'position:absolute !important;top:4px !important;right:4px !important;z-index:2 !important;' +
      'display:none;width:28px !important;height:28px !important;margin:0 !important;padding:0 !important;');
    var button = el('button', 'button');
    button.type = 'button';
    button.appendChild(icon());
    shell.root.appendChild(button);
    node.appendChild(shell.host);
    var reveal = function () { shell.host.style.setProperty('display', 'block', 'important'); };
    state(skill.arena).then(function (data) {
      if (!shell.host.isConnected) return;
      if (data.admin) {
        var count = (data.counts || {})[String(skill.character).toLowerCase() + '::' + skillKey(skill.skill, skill.skillName)] || 0;
        button.classList.add('is-admin');
        button.setAttribute('aria-label', count ? count + ' new balance suggestion' + (count === 1 ? '' : 's') + ' for ' + skill.skillName : 'Balance suggestions for ' + skill.skillName);
        button.title = count ? count + ' new suggestion' + (count === 1 ? '' : 's') : 'Balance suggestions';
        if (count) { var badge = el('span', 'badge', count > 99 ? '99+' : String(count)); badge.setAttribute('aria-hidden', 'true'); button.appendChild(badge); }
        button.addEventListener('click', function (event) {
          event.stopPropagation();
          window.location.href = inboxHref(skill.arena, skill.character, skillKey(skill.skill, skill.skillName));
        });
        reveal();
        return;
      }
      // Signed in but not allowed in this arena (Fantasy Arena without tester access): no button.
      if (data.signedIn && !data.canSuggest) return;
      button.setAttribute('aria-label', 'Suggest a balance change for ' + skill.skillName);
      button.title = 'Suggest a balance change';
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        event.preventDefault();
        openWindow(skill, button, data);
      });
      reveal();
    });
  }
  function scan(root) {
    var base = root && root.querySelectorAll ? root : doc;
    if (base.matches && base.matches('[data-suggest-skill-name]')) attach(base);
    Array.prototype.forEach.call(base.querySelectorAll('[data-suggest-skill-name]'), attach);
  }
  function mark(node, details) {
    if (!node || !details) return node;
    node.setAttribute('data-suggest-arena', details.arena || '');
    node.setAttribute('data-suggest-character', details.character || '');
    node.setAttribute('data-suggest-character-name', details.characterName || '');
    if (details.skill) node.setAttribute('data-suggest-skill', details.skill);
    node.setAttribute('data-suggest-skill-name', details.skillName || '');
    if (node.isConnected) attach(node);
    return node;
  }
  // Admins only: a link to the arena's suggestions with how many are new. Everyone else gets an empty, hidden span.
  function inboxLink(arena) {
    var link = el('a', 'ss-inbox');
    link.hidden = true;
    link.href = inboxHref(arena);
    state(arena).then(function (data) {
      if (!data.admin) return;
      var total = data.openTotal || 0;
      link.textContent = 'Balance suggestions' + (total ? ': ' + total + ' new' : '');
      link.classList.toggle('has-new', total > 0);
      link.hidden = false;
    });
    return link;
  }

  window.SkillSuggest = { mark: mark, scan: scan, inboxLink: inboxLink, skillKey: skillKey };
  function watch() {
    scan(doc);
    if (!window.MutationObserver) return;
    new MutationObserver(function (records) {
      records.forEach(function (record) {
        Array.prototype.forEach.call(record.addedNodes, function (added) { if (added.nodeType === 1) scan(added); });
      });
    }).observe(doc.body || doc.documentElement, { childList: true, subtree: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', watch);
  else watch();
}());
