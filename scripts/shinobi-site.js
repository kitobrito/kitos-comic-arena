/*
 * Shinobi Arena website pages (/shinobi, /shinobi-charactersandskills, /shinobi-missions, /shinobi-manual,
 * /shinobi-community, /shinobi-events, /shinobi-profile, /shinobi-resetaccount). The same site as Comic and
 * Pokémon Arena: scripts/tri-portal.js and scripts/reference-site.js draw the frame (masthead, menu, Arena
 * Links); this file fills each page from Shinobi Arena's own data (/shinobi/catalog/*.json) and shared account.
 */
(function () {
  'use strict';

  var doc = document;
  var page = doc.body.getAttribute('data-shinobi-page') || '';
  var params = new URLSearchParams(location.search);
  // Ten ranks, one every 5 levels (levels come from ladder experience).
  var RANKS = [['Academy Student', 1], ['Genin', 6], ['Chuunin', 11], ['Missing-Nin', 16], ['ANBU', 21], ['Jounin', 26],
    ['Sannin', 31], ['Jinchuuriki', 36], ['Akatsuki', 41], ['Kage', 46]];

  function el(tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function link(href, text, className) { var a = el('a', className, text); a.href = href; return a; }
  function img(src, alt, className) {
    var image = el('img', className);
    image.src = src || '/shinobi/art/anbu-mask.png';
    image.alt = alt || '';
    image.loading = 'lazy';
    image.addEventListener('error', function () { if (!/anbu-mask/.test(image.src)) image.src = '/shinobi/art/anbu-mask.png'; }, { once: true });
    return image;
  }
  // Christmas versions of every hat during December (the visitor's own clock).
  var hatStyle = new Date().getMonth() === 11 ? '-xmas' : '-v2';
  function hatFor(rank) {
    return '/shinobi/art/rank-hats/' + String(rank || 'Academy Student').toLowerCase().replace(/ /g, '-') + hatStyle + '.png';
  }
  function getJson(url) {
    return fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(function (response) {
      if (!response.ok) throw new Error('Request failed (' + response.status + ')');
      return response.json();
    });
  }
  var cache = {};
  function roster() { return cache.roster || (cache.roster = getJson('/shinobi/catalog/roster.json').then(function (d) { return d.characters; })); }
  function missions() { return cache.missions || (cache.missions = getJson('/shinobi/catalog/missions.json').then(function (d) { return d.missions; })); }
  function ladder() { return cache.ladder || (cache.ladder = getJson('/shinobi/catalog/ladder.json').then(function (d) { return d.players; })); }
  function me() {
    return cache.me || (cache.me = fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return d && d.user ? d.user : null; })
      .catch(function () { return null; }));
  }
  function characterHref(slug) { return '/shinobi-charactersandskills?characterId=' + encodeURIComponent(slug); }
  // One skill as it appears on the Characters & Skills page (also used by character changes in the news).
  // Text and classes are worded as the game's Settings > Terms says (shinobi-terms.js, saved on this device).
  // `suggest`: on the Characters & Skills page, each skill gets the balance-suggestion button (scripts/skill-suggest.js).
  function skillRow(skill, fighter, suggest) {
    var shown = window.ShinobiTerms ? window.ShinobiTerms.skill(skill, fighter) : skill;
    var row = el('article', 'shinobi-skill');
    if (suggest && fighter && window.SkillSuggest) {
      window.SkillSuggest.mark(row, { arena: 'shinobi', character: fighter.slug, characterName: fighter.name, skillName: skill.name });
    }
    row.appendChild(img(skill.image, skill.name, 'shinobi-skill-art'));
    var text = el('div', 'shinobi-skill-text');
    text.appendChild(el('h3', '', skill.name));
    text.appendChild(el('p', '', shown.description));
    var meta = el('p', 'shinobi-skill-meta');
    meta.append('Classes: ' + (shown.classes || 'None') + ' · Cooldown: ' + (skill.cooldown || '0') + ' · Chakra: ');
    if (skill.energy && skill.energy.length) skill.energy.forEach(function (src) { meta.appendChild(img(src, 'chakra', 'shinobi-chakra')); });
    else meta.append(skill.chakra || 'None');
    text.appendChild(meta);
    row.appendChild(text);
    return row;
  }
  // A list of skills. A character with alternate skill sets (Kurama) keeps each set in its own folded box, opened with a tap.
  function skillList(skills, fighter, suggest) {
    var list = el('div', 'shinobi-skill-list');
    var boxes = {};
    skills.forEach(function (skill) {
      if (!skill.group) { list.appendChild(skillRow(skill, fighter, suggest)); return; }
      if (!boxes[skill.group]) {
        var box = el('details', 'shinobi-skill-group');
        var label = el('summary', 'shinobi-skill-group-name', skill.group);
        box.appendChild(label);
        boxes[skill.group] = el('div', 'shinobi-skill-group-list');
        box.appendChild(boxes[skill.group]);
        list.appendChild(box);
      }
      boxes[skill.group].appendChild(skillRow(skill, fighter, suggest));
    });
    Object.keys(boxes).forEach(function (group) {
      var count = boxes[group].children.length;
      boxes[group].parentNode.querySelector('summary').appendChild(el('span', 'shinobi-skill-group-count', count + ' skill' + (count === 1 ? '' : 's')));
    });
    return list;
  }
  function profileHref(name) { return '/shinobi-profile?user=' + encodeURIComponent(name); }
  function status(target, text) { target.replaceChildren(el('p', 'shinobi-status', text)); }
  function formatDate(value) {
    var date = value ? new Date(value) : null;
    if (!date || isNaN(date)) return '';
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }).toUpperCase() + ' AT ' +
      date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }).toUpperCase();
  }
  function ratio(ranked) {
    var total = ranked.wins + ranked.losses;
    return total ? Math.round(100 * ranked.wins / total) + '%' : '—';
  }

  // ---- Sidebar: your account (or the sign-in form), on every page.
  function accountPanel(target) {
    if (!target) return;
    var box = el('section', 'shinobi-account', null);
    if (!doc.getElementById('auth-panel')) box.id = 'auth-panel';
    box.appendChild(el('h2', 'group-title', 'Account'));
    target.appendChild(box);
    me().then(function (user) {
      if (user) {
        box.querySelector('h2').textContent = 'Account';
        box.appendChild(el('p', 'shinobi-welcome', 'Welcome back, ' + user.username + '!'));
        var actions = el('div', 'shinobi-account-actions');
        actions.append(link('/shinobi-arena', 'Play Shinobi Arena', 'account-action is-play'),
          link(profileHref(user.username), 'View Profile', 'account-action'),
          link('/changeavatar', 'Change Avatar', 'account-action'),
          link('/shinobi-clanpanel', 'Clan Panel', 'account-action'),
          link('/shinobi-resetaccount', 'Reset Rank', 'account-action'));
        var out = el('button', 'account-action', 'Log Out');
        out.type = 'button';
        out.addEventListener('click', function () {
          fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).finally(function () {
            try { sessionStorage.removeItem('tp-me'); } catch (e) { /* storage blocked */ }
            location.href = '/shinobi';
          });
        });
        actions.appendChild(out);
        box.appendChild(actions);
        return;
      }
      box.querySelector('h2').textContent = 'Login';
      box.appendChild(el('p', 'auth-description', 'Sign in with your Comic-Arena account. One account plays all three arenas.'));
      var form = el('form', 'auth-form shinobi-login');
      var name = el('input', 'auth-input'); name.name = 'username'; name.placeholder = 'Username'; name.autocomplete = 'username'; name.required = true; name.setAttribute('aria-label', 'Username');
      var pass = el('input', 'auth-input'); pass.name = 'password'; pass.type = 'password'; pass.placeholder = 'Password'; pass.autocomplete = 'current-password'; pass.required = true; pass.setAttribute('aria-label', 'Password');
      var submit = el('button', 'auth-button', 'Login'); submit.type = 'submit';
      var message = el('p', 'auth-status'); message.setAttribute('role', 'status');
      form.append(name, pass, submit, message);
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        submit.disabled = true;
        message.textContent = 'Signing in…';
        fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: name.value.trim(), password: pass.value }) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw new Error(d.error || 'Wrong username or password.'); }); })
          .then(function () { try { sessionStorage.removeItem('tp-me'); } catch (e) { /* storage blocked */ } location.reload(); })
          .catch(function (error) { message.textContent = error.message; submit.disabled = false; });
      });
      box.append(form, link('/register.html?arena=comic', 'Need an account? Register', 'auth-switch'));
    });
  }

  // ---- Characters and skills.
  function renderCharacters(main) {
    var tools = el('div', 'shinobi-filters');
    var filters = [['all', 'All Shinobi'], ['starter', 'Starters'], ['unlock', 'Unlockable']];
    var current = 'all';
    var buttons = filters.map(function (entry) {
      var b = el('button', 'shinobi-filter', entry[1]); b.type = 'button'; b.dataset.filter = entry[0];
      b.setAttribute('aria-pressed', String(entry[0] === current));
      b.addEventListener('click', function () { current = entry[0]; buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); draw(); });
      tools.appendChild(b);
      return b;
    });
    var roleSelect = el('select', 'shinobi-select shinobi-role-select'); roleSelect.setAttribute('aria-label', 'Role');
    roleSelect.appendChild(new Option('All roles', ''));
    ['Assassin', 'Spiker', 'AoE', 'Afflicter', 'Piercer', 'Scaler', 'Damage', 'Drainer', 'Remover', 'Controller', 'Counter',
      'Disruptor', 'Healer', 'Protector', 'Support', 'Bruiser', 'Tank', 'Hybrid', 'Specialist'].forEach(function (role) { roleSelect.appendChild(new Option(role, role)); });
    roleSelect.addEventListener('change', function () { draw(); });
    tools.appendChild(roleSelect);
    // Classic terms: show skill text and classes as they were worded before Shield, Armor, Exposed and the new classes.
    // The switch sits with the filters and again beside the Skills heading of the open character; both stay in step.
    var shownFighter = null;
    var termsBoxes = [];
    function termsSwitch(extraClass) {
      var label = el('label', 'shinobi-terms-toggle' + (extraClass ? ' ' + extraClass : ''));
      label.title = 'Show skill text and classes in the old wording';
      var box = el('input'); box.type = 'checkbox'; box.checked = window.ShinobiTerms.classic();
      box.setAttribute('aria-label', 'Classic terms');
      box.addEventListener('change', function () { window.ShinobiTerms.set(box.checked ? 'classic' : 'new'); });
      label.append(box, el('span', 'shinobi-terms-toggle-text', 'Classic terms'));
      label.classList.toggle('is-on', box.checked);
      termsBoxes.push(box);
      return label;
    }
    // Only the open character's skills are redrawn, so the switch that was tapped stays put (and keeps focus),
    // and any open Kurama box stays open.
    var shownSkills = null;
    function redrawSkills() {
      if (!shownFighter || !shownSkills || !shownSkills.isConnected) return;
      var open = Array.prototype.map.call(shownSkills.querySelectorAll('details.shinobi-skill-group[open] > summary'), function (s) { return s.firstChild && s.firstChild.textContent; });
      var fresh = skillList(shownFighter.skills, shownFighter, true);
      fresh.querySelectorAll('details.shinobi-skill-group').forEach(function (box) {
        var name = box.querySelector('summary').firstChild;
        if (name && open.indexOf(name.textContent) !== -1) box.open = true;
      });
      shownSkills.replaceWith(fresh);
      shownSkills = fresh;
    }
    if (window.ShinobiTerms) {
      tools.appendChild(termsSwitch());
      window.addEventListener(window.ShinobiTerms.EVENT, function () {
        var classic = window.ShinobiTerms.classic();
        termsBoxes = termsBoxes.filter(function (box) { return box.isConnected; });
        termsBoxes.forEach(function (box) { box.checked = classic; box.parentNode.classList.toggle('is-on', classic); });
        if (!detail.hidden) redrawSkills();
      });
    }
    var search = el('input', 'shinobi-search'); search.type = 'search'; search.placeholder = 'Search characters or skills...'; search.setAttribute('aria-label', 'Search characters or skills');
    var count = el('p', 'shinobi-count'); count.setAttribute('role', 'status');
    var grid = el('div', 'shinobi-character-grid');
    var detail = el('section', 'shinobi-character-detail'); detail.hidden = true; detail.setAttribute('aria-live', 'polite');
    main.append(el('h1', '', 'Shinobi Character Files'), tools, search, count, detail, grid);
    var all = [];
    // ---- Arranging (admins): drag the faces into the order everyone sees, then save it.
    var arranging = false;
    var before = null;
    var arrangeButton = el('button', 'shinobi-filter shinobi-arrange-button', 'Arrange characters'); arrangeButton.type = 'button';
    var arrangeBar = el('div', 'shinobi-arrange-bar'); arrangeBar.hidden = true;
    var arrangeNote = el('p', 'shinobi-arrange-note', 'Drag the faces into the order you want (or focus one and use the arrow keys), then save. Everyone sees the saved order.');
    var saveOrder = el('button', 'shinobi-filter shinobi-arrange-save', 'Save order'); saveOrder.type = 'button';
    var cancelOrder = el('button', 'shinobi-filter', 'Cancel'); cancelOrder.type = 'button';
    var resetOrder = el('button', 'shinobi-filter', 'Reset to default order'); resetOrder.type = 'button';
    var arrangeMessage = el('span', 'shinobi-arrange-message'); arrangeMessage.setAttribute('role', 'status');
    arrangeBar.append(arrangeNote, saveOrder, cancelOrder, resetOrder, arrangeMessage);
    grid.before(arrangeBar);
    function setArranging(on) {
      arranging = on;
      arrangeBar.hidden = !on;
      arrangeButton.hidden = on;
      grid.classList.toggle('is-arranging', on);
      // Every character shows while arranging, so the filters and search are set aside.
      buttons.concat([roleSelect, search]).forEach(function (control) { control.disabled = on; });
      if (on) {
        before = all.slice();
        current = 'all';
        buttons.forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.filter === 'all')); });
        roleSelect.value = ''; search.value = '';
        detail.hidden = true;
        arrangeMessage.textContent = '';
      }
      draw();
    }
    function orderFromGrid() {
      var byId = {};
      all.forEach(function (fighter) { byId[fighter.id] = fighter; });
      all = Array.prototype.map.call(grid.querySelectorAll('.shinobi-character-card'), function (card) { return byId[card.dataset.id]; });
    }
    arrangeButton.addEventListener('click', function () { setArranging(true); });
    cancelOrder.addEventListener('click', function () { all = before; setArranging(false); });
    saveOrder.addEventListener('click', function () {
      saveOrder.disabled = true; arrangeMessage.textContent = 'Saving…';
      sendJson('PUT', '/shinobi/editor/order', { ids: all.map(function (fighter) { return fighter.id; }) })
        .then(function () { cache.roster = Promise.resolve(all.slice()); setArranging(false); count.textContent += ' · order saved'; })
        .catch(function (error) { arrangeMessage.textContent = error.message; })
        .then(function () { saveOrder.disabled = false; });
    });
    resetOrder.addEventListener('click', function () {
      if (!window.confirm('Put every character back in the default order? This replaces the saved order for everyone.')) return;
      resetOrder.disabled = true; arrangeMessage.textContent = 'Resetting…';
      sendJson('DELETE', '/shinobi/editor/order')
        .then(function () { cache.roster = null; return roster(); })
        .then(function (list) { all = list; setArranging(false); count.textContent += ' · default order restored'; })
        .catch(function (error) { arrangeMessage.textContent = error.message; })
        .then(function () { resetOrder.disabled = false; });
    });
    // Dragging works with a mouse, a pen or a finger (pointer events): the face moves to wherever it is held over.
    var dragged = null;
    grid.addEventListener('pointerdown', function (event) {
      if (!arranging || event.button > 0) return;
      var card = event.target.closest('.shinobi-character-card');
      if (!card) return;
      event.preventDefault();
      dragged = card;
      card.classList.add('is-dragging');
      grid.setPointerCapture(event.pointerId);
    });
    grid.addEventListener('pointermove', function (event) {
      if (!dragged) return;
      // Scroll the page when dragging near the top or bottom of the window.
      if (event.clientY < 60) window.scrollBy(0, -12);
      else if (event.clientY > window.innerHeight - 60) window.scrollBy(0, 12);
      var under = doc.elementFromPoint(event.clientX, event.clientY);
      var target = under && under.closest('.shinobi-character-card');
      if (!target || target === dragged || target.parentNode !== grid) return;
      var cards = Array.prototype.slice.call(grid.children);
      grid.insertBefore(dragged, cards.indexOf(dragged) < cards.indexOf(target) ? target.nextSibling : target);
    });
    function drop() {
      if (!dragged) return;
      dragged.classList.remove('is-dragging');
      dragged = null;
      orderFromGrid();
    }
    grid.addEventListener('pointerup', drop);
    grid.addEventListener('pointercancel', drop);
    // Keyboard: the arrow keys move the focused face one place (left/right) or one row (up/down).
    function columns() { return getComputedStyle(grid).gridTemplateColumns.split(' ').length || 1; }
    grid.addEventListener('keydown', function (event) {
      if (!arranging) return;
      var card = event.target.closest('.shinobi-character-card');
      var step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns(), ArrowDown: columns() }[event.key];
      if (!card || !step) return;
      event.preventDefault();
      var cards = Array.prototype.slice.call(grid.children);
      var from = cards.indexOf(card);
      var to = Math.max(0, Math.min(cards.length - 1, from + step));
      if (to === from) return;
      grid.insertBefore(card, step > 0 ? cards[to].nextSibling : cards[to]);
      card.focus();
      orderFromGrid();
    });
    function matches(fighter) {
      if (roleSelect.value && fighter.role !== roleSelect.value) return false;
      if (current === 'starter' && fighter.unlock !== 'No requirements') return false;
      if (current === 'unlock' && !fighter.missions.length && fighter.price == null) return false;
      var q = search.value.trim().toLowerCase();
      if (!q) return true;
      return [fighter.name, fighter.previousName, ...fighter.skills.map(function (s) {
        return s.name + ' ' + s.classes + (window.ShinobiTerms ? ' ' + window.ShinobiTerms.newSkill(s, fighter).classes : '');
      })]
        .join(' ').toLowerCase().indexOf(q) !== -1;
    }
    function draw() {
      var shown = all.filter(matches);
      count.textContent = shown.length + ' of ' + all.length + ' characters';
      grid.replaceChildren.apply(grid, shown.map(function (fighter) {
        var card = link(characterHref(fighter.slug), '', 'shinobi-character-card');
        card.dataset.id = fighter.id;
        card.draggable = false;
        card.title = fighter.name + ' (' + fighter.role + ')';
        card.setAttribute('aria-label', fighter.name);
        card.appendChild(img(fighter.portrait, '', ''));
        card.appendChild(el('span', 'shinobi-character-name', fighter.name));
        if (!fighter.battleReady) card.classList.add('profile-only');
        card.addEventListener('click', function (event) {
          if (arranging) { event.preventDefault(); return; }
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          history.replaceState(null, '', characterHref(fighter.slug));
          show(fighter);
        });
        return card;
      }));
    }
    function show(fighter) {
      shownFighter = fighter;
      detail.hidden = false;
      var head = el('div', 'shinobi-detail-head');
      head.appendChild(img(fighter.portrait, fighter.name, 'shinobi-detail-portrait'));
      var copy = el('div', 'shinobi-detail-copy');
      copy.appendChild(el('h2', '', fighter.name));
      copy.appendChild(el('p', 'shinobi-detail-tag', 'Role: ' + fighter.role));
      copy.appendChild(el('p', '', fighter.bio));
      var unlock = el('p', 'shinobi-detail-unlock');
      if (fighter.unlock === 'No requirements') unlock.textContent = 'Unlock: available to everyone from the start.';
      else {
        unlock.append('Unlock: ');
        if (fighter.missions.length) {
          fighter.missions.forEach(function (name, i) {
            if (i) unlock.append(' or ');
            unlock.appendChild(link('/shinobi-missions?search=' + encodeURIComponent(name), name));
          });
        } else unlock.append(fighter.unlock || 'Mission reward');
        if (fighter.price != null) unlock.append(' · or buy for ' + fighter.price + ' points (' + fighter.rank + ' rank; 75 more for each rank you are below it)');
      }
      copy.appendChild(unlock);
      head.appendChild(copy);
      var close = el('button', 'shinobi-detail-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close character');
      close.addEventListener('click', function () { detail.hidden = true; history.replaceState(null, '', '/shinobi-charactersandskills'); });
      head.appendChild(close);
      me().then(function (user) {
        if (isAdmin(user)) copy.appendChild(link(editorHref(fighter.slug), 'Edit this character', 'shinobi-edit-link'));
        // Admins: Shinobi Arena's balance suggestions, with how many are new.
        if (isAdmin(user) && window.SkillSuggest) {
          var inbox = window.SkillSuggest.inboxLink('shinobi');
          inbox.classList.add('shinobi-edit-link');
          copy.appendChild(inbox);
        }
      });
      var skills = skillList(fighter.skills, fighter, true);
      var skillsHead = el('div', 'shinobi-skills-head');
      skillsHead.appendChild(el('h3', 'shinobi-skills-title', 'Skills'));
      if (window.ShinobiTerms) skillsHead.appendChild(termsSwitch('is-in-detail'));
      detail.replaceChildren(head, skillsHead, skills);
      shownSkills = skills;
      termsBoxes = termsBoxes.filter(function (box) { return box.isConnected; });
      grid.querySelectorAll('.shinobi-character-card').forEach(function (card) { card.classList.toggle('active', card.getAttribute('href') === characterHref(fighter.slug)); });
      detail.scrollIntoView({ block: 'nearest' });
    }
    search.addEventListener('input', draw);
    status(grid, 'Loading the Shinobi roster…');
    roster().then(function (list) {
      all = list;
      // Roles typed in the character editor that aren't one of the usual names get their own filter entry.
      var listed = Array.prototype.map.call(roleSelect.options, function (option) { return option.value; });
      all.map(function (f) { return f.role; }).filter(function (role, i, roles) {
        return role && listed.indexOf(role) === -1 && roles.indexOf(role) === i;
      }).sort().forEach(function (role) { roleSelect.appendChild(new Option(role, role)); });
      if (params.get('search')) search.value = params.get('search');
      draw();
      me().then(function (user) {
        if (isAdmin(user)) tools.appendChild(arrangeButton);
        // Admins: build a new character or rework one (shinobi-character-maker.html).
        if (isAdmin(user)) tools.appendChild(link('/shinobi-character-maker', 'Character Maker', 'shinobi-filter shinobi-arrange-button'));
      });
      var wanted = params.get('characterId');
      var fighter = wanted && all.find(function (f) { return f.slug === wanted || f.id === wanted; });
      if (fighter) show(fighter);
    }).catch(function () { status(grid, 'The roster could not be loaded. Please refresh the page.'); });
  }

  // ---- Missions.
  function renderMissions(main) {
    var intro = el('section', 'shinobi-intro');
    intro.append(el('p', 'shinobi-kicker', 'Track your progress'), el('h1', '', 'Ninja Missions'),
      el('p', '', 'Clear missions to unlock new shinobi, or spend points from the ladder: every account starts with 1,000 points, a ranked game earns 15 for a win and 5 for a loss, a quick or private game earns 5 for a win and 1 for a loss, and a character costs 100 once you reach their rank.'));
    var tools = el('div', 'shinobi-mission-tools');
    var search = el('input', 'shinobi-search'); search.type = 'search'; search.placeholder = 'Search for a mission or character...'; search.setAttribute('aria-label', 'Search missions');
    var category = el('select', 'shinobi-select'); category.setAttribute('aria-label', 'Mission category');
    category.appendChild(new Option('All categories', ''));
    tools.append(search, category);
    var count = el('p', 'shinobi-count'); count.setAttribute('role', 'status');
    var grid = el('div', 'shinobi-mission-grid missions-grid');
    // The player's points, and a Buy button on every shinobi a mission unlocks.
    var wallet = el('section', 'shinobi-wallet'); wallet.setAttribute('aria-live', 'polite');
    var buyable = el('label', 'shinobi-buyable');
    var buyableBox = el('input'); buyableBox.type = 'checkbox';
    buyable.append(buyableBox, ' Only show shinobi I can buy now');
    // Two sections: character missions and border missions (hard missions that reward avatar borders).
    var section = params.get('section') === 'borders' ? 'borders' : 'characters';
    var tabs = el('div', 'shinobi-mission-tabs'); tabs.setAttribute('role', 'tablist');
    var tabButtons = {};
    [['characters', 'Character Missions'], ['borders', 'Border Missions']].forEach(function (entry) {
      var b = el('button', 'shinobi-mission-tab', entry[1]);
      b.type = 'button'; b.setAttribute('role', 'tab');
      b.addEventListener('click', function () {
        section = entry[0];
        var url = new URL(location.href);
        if (section === 'borders') url.searchParams.set('section', 'borders'); else url.searchParams.delete('section');
        url.searchParams.delete('mission');
        history.replaceState(null, '', url);
        draw();
      });
      tabButtons[entry[0]] = b; tabs.appendChild(b);
    });
    var borderNote = el('p', 'shinobi-border-note', 'Border missions are the hardest challenges: win in a row with the named shinobi to earn an avatar border, then equip it from STYLES on the character select.');
    main.append(intro, wallet, tabs, borderNote, tools, count, grid);
    var all = [];
    var store = null; // null while loading, false when signed out
    function drawWallet() {
      wallet.replaceChildren();
      if (store === null) { wallet.appendChild(el('p', 'shinobi-wallet-note', 'Loading your points…')); return; }
      if (!store) {
        wallet.append(el('p', 'shinobi-wallet-title', 'Buy shinobi with points'),
          el('p', 'shinobi-wallet-note', 'Sign in to see your points and buy shinobi here. Points cost no real money: you earn them by playing.'));
        return;
      }
      var amount = el('div', 'shinobi-wallet-points');
      amount.append(el('span', 'shinobi-wallet-label', 'Your points'), el('strong', '', store.points.toLocaleString()));
      var info = el('div', 'shinobi-wallet-info');
      info.append(el('p', 'shinobi-wallet-rank', store.rank + ' · Level ' + store.level),
        el('p', 'shinobi-wallet-note', 'Shinobi cost ' + store.characterCost + ' points, plus 25 for every rank above Genin they are from. You can buy them before you reach their rank, for ' + (store.rankGapSurcharge || 75) + ' more points per rank you are below it. Points cost no real money: a ranked game earns 15 for a win and 5 for a loss, and a quick or private game earns 5 for a win and 1 for a loss.'));
      wallet.append(amount, info, buyable);
    }
    function priceOf(offer) { return offer && offer.price != null ? offer.price : store.characterCost; }
    function canBuy(fighter) {
      var offer = store && store.characters[fighter.id];
      return Boolean(offer && !offer.owned && store.points >= priceOf(offer));
    }
    function buyButton(fighter) {
      var offer = store && store.characters[fighter.id];
      if (store === false || !offer) return null;
      if (store === null) return null;
      if (offer.owned) return el('span', 'shinobi-buy is-owned', 'Owned');
      var cost = priceOf(offer);
      if (store.points < cost) return el('span', 'shinobi-buy is-locked', 'Need ' + cost + ' pts');
      var button = el('button', 'shinobi-buy', 'Buy · ' + cost + ' pts');
      button.type = 'button';
      button.addEventListener('click', function () {
        var names = offer.pairName ? fighter.name + ' and ' + offer.pairName + ' (they fight as a pair)' : fighter.name;
        if (!window.confirm('Buy ' + names + ' for ' + cost + ' points?')) return;
        button.disabled = true; button.textContent = 'Buying…';
        fetch('/shinobi/api/characters/purchase', { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ characterId: fighter.id }) })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (res) {
            if (!res.ok) { window.alert(res.d.error || 'That purchase did not go through. Please try again.'); return loadStore(); }
            store.points = res.d.points;
            store.characters[fighter.id].owned = true;
            if (offer.pair && store.characters[offer.pair]) store.characters[offer.pair].owned = true;
            drawWallet(); draw();
          })
          .catch(function () { window.alert('That purchase did not go through. Please try again.'); loadStore(); });
      });
      return button;
    }
    function loadStore() {
      return fetch('/shinobi/api/store', { credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { return r.ok ? r.json() : false; })
        .catch(function () { return false; })
        .then(function (data) { store = data; drawWallet(); if (all.length) draw(); });
    }
    buyableBox.addEventListener('change', function () { draw(); });
    drawWallet();
    loadStore();
    function draw() {
      var q = search.value.trim().toLowerCase();
      Object.keys(tabButtons).forEach(function (key) {
        var n = all.filter(function (m) { return (key === 'borders') === Boolean(m.border); }).length;
        tabButtons[key].textContent = (key === 'borders' ? 'Border Missions' : 'Character Missions') + ' (' + n + ')';
        tabButtons[key].setAttribute('aria-selected', String(key === section));
        tabButtons[key].classList.toggle('is-active', key === section);
      });
      borderNote.hidden = section !== 'borders';
      category.hidden = section === 'borders';
      buyable.hidden = section === 'borders';
      var inSection = all.filter(function (mission) { return (section === 'borders') === Boolean(mission.border); });
      var shown = inSection.filter(function (mission) {
        if (section !== 'borders' && category.value && mission.category !== category.value) return false;
        if (buyableBox.checked && !mission.unlocks.some(canBuy)) return false;
        if (!q) return true;
        return (mission.name + ' ' + mission.category + ' ' + mission.objectives.join(' ') + ' ' + mission.unlocks.map(function (u) { return u.name; }).join(' ')).toLowerCase().indexOf(q) !== -1;
      });
      count.textContent = shown.length + ' of ' + inSection.length + (section === 'borders' ? ' border missions' : ' missions');
      grid.replaceChildren.apply(grid, shown.map(function (mission) {
        var card = el('article', 'shinobi-mission mission-card');
        card.id = 'mission-' + mission.slug;
        card.appendChild(el('h2', 'shinobi-mission-title', mission.name));
        if (mission.image) card.appendChild(img(mission.image, '', mission.border ? 'shinobi-mission-art border' : 'shinobi-mission-art'));
        card.appendChild(el('p', 'shinobi-mission-category', mission.category + (mission.rank ? ' · Required rank: ' + mission.rank : '')));
        var reqs = mission.requirements.filter(function (r) { return !/^Rank:/.test(r); });
        if (reqs.length) { card.appendChild(el('p', 'shinobi-label', 'Requirements:')); var rl = el('ul'); reqs.forEach(function (r) { rl.appendChild(el('li', '', r)); }); card.appendChild(rl); }
        card.appendChild(el('p', 'shinobi-label', 'Objectives:'));
        var ol = el('ul'); mission.objectives.forEach(function (o) { ol.appendChild(el('li', '', o)); }); card.appendChild(ol);
        if (mission.unlocks.length) {
          card.appendChild(el('p', 'shinobi-label', 'Unlocks:'));
          var rewards = el('div', 'shinobi-mission-rewards');
          mission.unlocks.forEach(function (fighter) {
            var item = el('div', 'shinobi-reward-item');
            var a = link(characterHref(fighter.slug), '', 'shinobi-reward');
            a.title = fighter.name;
            a.append(img(fighter.portrait, '', ''), el('span', '', fighter.name));
            item.appendChild(a);
            var buy = buyButton(fighter);
            if (buy) item.appendChild(buy);
            rewards.appendChild(item);
          });
          card.appendChild(rewards);
          var allOwned = store && mission.unlocks.every(function (f) { return store.characters[f.id] && store.characters[f.id].owned; });
          // Signed in: the player's own price (higher while the mission's rank is above theirs).
          var own = store && mission.unlocks[0] && store.characters[mission.unlocks[0].id];
          var cost = own && own.price != null ? own.price : mission.price;
          var surcharge = own && own.basePrice != null && own.price > own.basePrice
            ? ' (' + (own.price - own.basePrice) + ' extra until you reach ' + own.rank + ')' : '';
          if (mission.price != null && !allOwned) card.appendChild(el('p', 'shinobi-mission-price', 'Or skip the mission and buy ' + (mission.pair ? 'both' : mission.unlocks.length > 1 ? 'them' : 'this shinobi') + ' for ' + cost + ' points' + (!mission.pair && mission.unlocks.length > 1 ? ' each' : '') + surcharge + '.'));
        } else if (mission.border) card.appendChild(el('p', 'shinobi-mission-price', 'Reward: an avatar border (equip it from STYLES on the character select).'));
        return card;
      }));
      var wanted = params.get('mission');
      var target = wanted && doc.getElementById('mission-' + wanted);
      if (target) { target.classList.add('highlight'); target.scrollIntoView({ block: 'center' }); }
    }
    search.addEventListener('input', draw);
    category.addEventListener('change', draw);
    status(grid, 'Loading missions…');
    missions().then(function (list) {
      all = list;
      Array.from(new Set(list.filter(function (m) { return !m.border; }).map(function (m) { return m.category; })))
        .forEach(function (c) { category.appendChild(new Option(c, c)); });
      var linked = params.get('mission') && list.find(function (m) { return m.slug === params.get('mission'); });
      if (linked) section = linked.border ? 'borders' : 'characters';
      if (params.get('search')) search.value = params.get('search');
      draw();
    }).catch(function () { status(grid, 'Missions could not be loaded. Please refresh the page.'); });
  }

  // ---- Ladder (community).
  function renderCommunity(main) {
    main.appendChild(el('h1', '', 'Shinobi Ladder'));
    main.appendChild(el('p', '', 'The top ninja by ladder experience. Win ladder games to level up and climb from Academy Student to Kage; the six best Kage earn their own titles and hats.'));
    var find = el('form', 'shinobi-find');
    var input = el('input', 'shinobi-search'); input.placeholder = 'Find a player...'; input.setAttribute('aria-label', 'Find a player'); input.required = true;
    var go = el('button', '', 'View profile'); go.type = 'submit';
    find.append(input, go);
    find.addEventListener('submit', function (event) { event.preventDefault(); location.href = profileHref(input.value.trim()); });
    var table = el('div', 'table-wrap shinobi-ladder');
    main.append(find, table);
    status(table, 'Loading the ladder…');
    ladder().then(function (players) {
      if (!players.length) { status(table, 'No ranked games have been played yet. Win a ladder game to take the first spot!'); return; }
      var t = el('table');
      var head = el('thead'); var hr = el('tr');
      ['#', 'Ninja', 'Rank', 'Level', 'Wins', 'Losses', 'Win rate'].forEach(function (h) { hr.appendChild(el('th', '', h)); });
      head.appendChild(hr); t.appendChild(head);
      var body = el('tbody');
      players.forEach(function (player, index) {
        var row = el('tr');
        row.appendChild(el('td', 'shinobi-ladder-pos', String(index + 1)));
        var who = el('td', 'shinobi-ladder-player');
        var a = link(profileHref(player.username), '', '');
        a.append(img(player.avatarUrl, '', 'shinobi-ladder-avatar'), el('span', '', player.username));
        who.appendChild(a);
        if (player.clan) who.appendChild(el('small', '', ' [' + player.clan + ']'));
        // Admins only: the server marks the stand-in players for them and for no one else.
        if (player.bot) {
          var tag = el('span', 'shinobi-bot-tag', 'BOT');
          tag.title = 'Computer opponent (only admins see this)';
          tag.style.cssText = 'display:inline-block;margin-left:6px;padding:0 4px;border-radius:3px;background:#b3261e;color:#fff;font-size:10px;font-weight:700;letter-spacing:.5px;line-height:15px;vertical-align:6px';
          who.appendChild(tag);
        }
        row.appendChild(who);
        var rank = el('td', 'shinobi-ladder-rank'); rank.append(img(hatFor(player.rank), '', 'shinobi-hat-icon'), player.rank); row.appendChild(rank);
        row.append(el('td', '', String(player.level)), el('td', '', String(player.ranked.wins)), el('td', '', String(player.ranked.losses)), el('td', '', ratio(player.ranked)));
        body.appendChild(row);
      });
      t.appendChild(body);
      table.replaceChildren(t);
    }).catch(function () { status(table, 'The ladder could not be loaded. Please refresh the page.'); });
    var ranks = el('section', 'shinobi-rank-table');
    ranks.appendChild(el('h2', '', 'Ranks'));
    var list = el('div', 'shinobi-rank-list');
    RANKS.concat([['Ten-Tails Jinchuuriki', '#1 Kage'], ['Hokage', '#2 Kage'], ['Tsuchikage', '#3 Kage'], ['Raikage', '#4 Kage'], ['Mizukage', '#5 Kage'], ['Kazekage', '#6 Kage']]).forEach(function (entry) {
      var item = el('div', 'shinobi-rank-item');
      item.append(img(hatFor(entry[0]), '', 'shinobi-hat-icon'), el('b', '', entry[0]),
        el('span', '', typeof entry[1] === 'string' ? entry[1] + ' on the ladder' : entry[1] === 46 ? 'Levels 46-50' : 'Levels ' + entry[1] + '-' + (entry[1] + 4)));
      list.appendChild(item);
    });
    ranks.appendChild(list);
    main.appendChild(ranks);
  }

  // ---- News (events).
  // A character change in a news post: their face (linking to their character page) and the
  // skills, read live from the roster so they always match Characters & Skills.
  function newsCharacter(block, hidePortrait) {
    var box = el('div', 'shinobi-news-character');
    roster().then(function (list) {
      var fighter = list.find(function (f) { return f.id === block.id; });
      if (!fighter) return;
      var head = el('div', 'shinobi-news-character-head');
      if (!hidePortrait) {
        var face = link(characterHref(fighter.slug), '', 'shinobi-news-face');
        face.setAttribute('aria-label', fighter.name + ' character page');
        face.appendChild(img(fighter.portrait, fighter.name, ''));
        head.appendChild(face);
      }
      var name = el('h3', 'shinobi-news-character-name');
      name.appendChild(link(characterHref(fighter.slug), fighter.name));
      head.appendChild(name);
      box.appendChild(head);
      var wanted = block.skills || [];
      var shown = block.allSkills ? fighter.skills : fighter.skills.filter(function (skill) { return wanted.indexOf(skill.name) !== -1; });
      if (shown.length) {
        box.appendChild(skillList(shown, fighter));
      }
    }).catch(function () { /* the summary paragraph above still describes the change */ });
    return box;
  }
  function newsPost(post, shownPortraits) {
    var article = el('section', 'news-post shinobi-news-post');
    article.appendChild(el('h2', 'shinobi-news-title', post.title));
    article.appendChild(el('p', 'byline', '» ' + formatDate(post.createdAt) + ' BY ' + String(post.author || 'Kito').toUpperCase()));
    var blocks = post.blocks && post.blocks.length ? post.blocks : (post.paragraphs || []).map(function (text) { return { type: 'paragraph', text: text }; });
    blocks.forEach(function (block, index) {
      var afterDivider = index > 0 && blocks[index - 1].type === 'divider';
      if (block.type === 'divider') article.appendChild(el('hr', 'news-post-gap'));
      else if (block.type === 'character' && block.id) {
        article.appendChild(newsCharacter(block, shownPortraits?.has(block.id)));
        shownPortraits?.add(block.id);
      }
      else if (block.type === 'image' && /^\/(?:assets|shinobi\/art)\//.test(block.src || '')) {
        var picture = img(block.src, block.alt || '', 'shinobi-news-image');
        if (block.src === '/shinobi/art/battle-faces/war-bee-hachibi-cloak.jpg' ||
            block.src === '/shinobi/art/battle-faces/susanoo-madara-perfect-susanoo.jpg') {
          picture.width = 75;
          picture.height = 75;
        }
        var partner = PARTNERS.find(function (entry) { return entry.href === block.href; });
        if (/^\/(?!\/)/.test(block.href || '') || partner) {
          var pictureLink = link(block.href, '', 'shinobi-news-image-link');
          // Only our listed partner sites may leave the arena, and they open in a new tab.
          if (partner) { pictureLink.target = '_blank'; pictureLink.rel = 'noopener'; pictureLink.title = 'Visit ' + partner.name + ' (opens in a new tab)'; }
          pictureLink.appendChild(picture);
          article.appendChild(pictureLink);
        } else article.appendChild(picture);
      } else if (block.type === 'paragraph' && afterDivider && block.text && block.text.length <= 40) {
        // A short line right after a divider is the section title (e.g. "December 1 update").
        article.appendChild(el('h3', 'shinobi-news-section', block.text));
      } else if (block.type === 'link' && /^\/(?!\/)/.test(block.href || '')) {
        var p = el('p'); p.appendChild(link(block.href.replace(/^\/shinobi\/$/, '/shinobi-arena').replace(/^\/shinobi\/news\.html$/, '/shinobi-events'), block.text || block.href, 'news-link'));
        article.appendChild(p);
      } else if (block.type === 'heading') article.appendChild(el('h3', '', block.text));
      else if (block.type === 'list' && Array.isArray(block.items)) { var ul = el('ul'); block.items.forEach(function (i) { ul.appendChild(el('li', '', i)); }); article.appendChild(ul); }
      else if (block.text) article.appendChild(el('p', '', block.text));
    });
    if (post.changes && post.changes.length) { var ul2 = el('ul'); post.changes.forEach(function (c) { ul2.appendChild(el('li', '', typeof c === 'string' ? c : c.text || '')); }); article.appendChild(ul2); }
    return article;
  }
  function news() { return cache.news || (cache.news = getJson('/api/news?arena=shinobi').then(function (d) { return d.posts || []; })); }
  function renderEvents(main) {
    main.appendChild(el('h1', '', 'Shinobi News & Updates'));
    var feed = el('div', 'shinobi-news-feed');
    feed.id = 'news-feed';
    main.appendChild(feed);
    status(feed, 'Loading news…');
    news().then(function (posts) {
      if (!posts.length) { status(feed, 'No Shinobi Arena news has been published yet.'); return; }
      feed.replaceChildren.apply(feed, posts.map(function (post) { return newsPost(post); }));
    }).catch(function () { status(feed, 'News could not be loaded. Please refresh the page.'); });
  }

  // ---- New Releases/Reworks.
  function renderReleases(main) {
    main.appendChild(el('h1', '', 'New Releases and Reworks'));
    var count = el('p', 'shinobi-count', 'Choose a face to open that character.');
    main.appendChild(count);
    var grid = el('div', 'shinobi-release-grid');
    main.appendChild(grid);
    status(grid, 'Loading characters…');
    Promise.all([roster(), news()]).then(function (data) {
      var list = data[0];
      var entries = (globalThis.ShinobiReleases ? globalThis.ShinobiReleases.recent(data[1]) : []).map(function (entry) {
        var fighter = list.find(function (f) { return f.id === entry.id; });
        return fighter && fighter.battleReady ? { fighter: fighter, kind: entry.kind } : null;
      }).filter(Boolean);
      count.textContent = entries.length + (entries.length === 1 ? ' character' : ' characters')
        + ', newest releases first. Choose a face to open that character.';
      if (!entries.length) { status(grid, 'No new releases or reworks yet.'); return; }
      grid.replaceChildren.apply(grid, entries.map(function (entry) {
        var name = entry.fighter.name;
        var card = link(characterHref(entry.fighter.slug), '', 'shinobi-release-card');
        card.title = name;
        card.setAttribute('aria-label', name + (entry.kind === 'rework' ? ' (rework)' : ' (new release)'));
        var face = el('span', 'shinobi-release-face');
        face.appendChild(img(entry.fighter.portrait, '', ''));
        card.append(face, el('span', 'shinobi-release-name', name),
          el('span', 'shinobi-release-tag is-' + entry.kind, entry.kind === 'rework' ? 'Rework' : 'New'));
        return card;
      }));
    }).catch(function () { status(grid, 'Characters could not be loaded. Please refresh the page.'); });
  }

  // ---- Manual.
  function renderManual(main) {
    var sections = [
      ['Getting Started', ['Shinobi Arena uses the same account as Comic and Pokémon Arena. Sign in, choose Start Playing, and pick three shinobi for your squad: click a character to read their scroll, and double-click (or press ADD TO SQUAD) to add them.',
        'Start Ladder Game plays a ranked match, Start Quick Game an unranked one, and Start Private Game lets you challenge a friend by username. Local Game (in the menu) is two players on the same screen.']],
      ['Turns and Chakra', ['Battles are turn-based, three against three. At the start of your turn you gain one random chakra for every living character on your team.',
        'There are four chakra types: Taijutsu (green), Bloodline (red), Ninjutsu (blue) and Genjutsu (white). Some skills also need random chakra, which can be paid with any type. You choose which chakra pays for random costs when you press when ready.',
        'Exchange Chakra trades two chakra of one type for one chakra of another. Each turn lasts 60 seconds.']],
      ['Using Skills', ['Click a skill on a character\'s scroll, then click a highlighted character to target them. Skills that hit a whole team light up every character they reach. Each character can use one skill per turn.',
        'Queued skills appear in the box on the left of the scroll. Double-click it to take a skill back. Press PRESS WHEN READY to end your turn, set the order your skills resolve in, and confirm.',
        'Skills have classes (physical, chakra, mental, melee, ranged, instant, action, control, affliction and more) that decide which effects can stop them, and cooldowns: the number of turns before the skill can be used again.']],
      ['Status Icons', ['Small icons beside each portrait show the skills affecting that character. Hover an icon to see the skill and how many turns are left; red borders are harmful effects. Click one to read the skill in the bottom scroll.']],
      ['Nullify, Evasion and Silence', ['Nullify: a character who nullifies a skill is not affected by it at all. It always works (a guaranteed block), and a skill says which skills it nullifies, such as "nullifies the next harmful physical or chakra skill used on them".',
        'Evasion: a chance, below 100%, to evade a new harmful enemy skill. An evaded skill is nullified, so it does not affect that character. A character with evasion shows a speed blur on their portrait with their evasion chance in the middle.',
        'Silence: a silenced skill still deals its damage, but none of its other effects (stuns, marks, healing, damage reduction and the like) happen. When a character is silenced, every skill they use is silenced.',
        'Every other effect (banish, delay, paralyze, fear, stun, drain, blind, taunt and more) is explained in the game under Settings > Glossary.']],
      ['Winning', ['Defeat all three enemy characters to win. Surrender ends the match as a loss. Ranked wins move you up the ladder, and every finished game earns points.']],
      ['Roles', ['Every character has a role worked out from what their skills do. Damage dealers: Assassin (finishes off low-health enemies), Spiker (one skill deals 50+ damage), AoE (mostly hits all enemies), Afflicter (affliction damage), Piercer (piercing damage), Scaler (grows stronger with stacks or repeated use) and Damage (straightforward damage). Utility: Drainer (steals chakra through multiple denial skills or a kit built around improving a steal), Remover (specializes in removing chakra), Controller (stuns), Counter (counters or reflects skills), Disruptor (has multiple skills that interfere with opponents through effects besides damage, such as cost increases, redirects, delays, or blocking defenses), Healer, Protector (shields allies), Support, Bruiser (hits hard and toughens up), Tank (mostly toughens up), Hybrid (an even mix) and Specialist (built around one unusual mechanic that changes how the team plays, like the Eight-Headed Serpent (S) coming back in an ally’s place).']],
      ['Ranks', ['Ladder games earn experience, which raises your level from 1 to 50. Level 2 takes 200 XP, ANBU (level 21) takes 14,020 XP and level 50 takes 50,000 XP. A win earns 15 to 600 XP: a lot for beating a much higher level, little for beating a much lower one. A loss costs 0 to 600 XP the same way, and players in their first 25 levels lose half as much. Every 5 levels is a new rank: Academy Student (levels 1-5), Genin (6-10), Chuunin (11-15), Missing-Nin (16-20), ANBU (21-25), Jounin (26-30), Sannin (31-35), Jinchuuriki (36-40), Akatsuki (41-45) and Kage (46-50). The six Kage with the most experience get their own titles and hats: #1 Ten-Tails Jinchuuriki, #2 Hokage, #3 Tsuchikage, #4 Raikage, #5 Mizukage and #6 Kazekage; every other Kage wears the Kage hat. Your rank hat frames your characters in battle.']],
      ['Points and Unlocks', ['Every account starts with 1,000 points. A ranked win earns 15 points and a ranked loss earns 5. A quick or private game earns 5 points for a win and 1 for a loss. If you surrender a game right after surrendering your last one, both players only get 1 point for it; finishing a game without surrendering starts the count over. The same goes when two players\' last game against each other also ended in a surrender, whoever surrendered it, so taking turns surrendering to each other only earns 1 point each. Characters can be unlocked by completing their mission, or bought in the Store once you reach the rank they require. Academy Student and Genin characters cost 100 points, and every rank above Genin adds 25 (Kage characters cost 300).',
        'Missions progress automatically as you play. Border missions reward avatar borders, which you equip from STYLES on the character select.']],
    ];
    main.appendChild(el('h1', '', 'Shinobi Arena Game Manual'));
    var toc = el('nav', 'toc'); toc.setAttribute('aria-label', 'Manual sections');
    main.appendChild(toc);
    sections.forEach(function (section, index) {
      var id = 'manual-' + (index + 1);
      toc.appendChild(link('#' + id, section[0]));
      var box = el('section', 'manual-section'); box.id = id;
      box.appendChild(el('h2', '', section[0]));
      section[1].forEach(function (text) { box.appendChild(el('p', '', window.ShinobiTerms ? window.ShinobiTerms.text(text) : text)); });
      main.appendChild(box);
    });
    var chakra = el('div', 'shinobi-chakra-key');
    [['Taijutsu', '#2fbf3a'], ['Bloodline', '#e0322b'], ['Ninjutsu', '#2a7de1'], ['Genjutsu', '#f4f4f4'], ['Random', '#1b1b1b']].forEach(function (entry) {
      var item = el('span', 'shinobi-chakra-item'); var box = el('i'); box.style.background = entry[1]; item.append(box, entry[0]); chakra.appendChild(item);
    });
    main.querySelector('#manual-2').appendChild(chakra);
  }

  // ---- Profile.
  function renderProfile(main) {
    var wanted = params.get('user');
    var holder = el('div', 'shinobi-profile');
    main.append(el('h1', '', 'Shinobi Profile'), holder);
    status(holder, 'Loading profile…');
    (wanted ? Promise.resolve(wanted) : me().then(function (user) { return user && user.username; })).then(function (name) {
      if (!name) {
        holder.replaceChildren(el('p', '', 'Sign in to see your Shinobi Arena profile, or find a player on the ladder.'), link('/shinobi-community', 'Open the Shinobi ladder'));
        return;
      }
      return getJson('/shinobi/catalog/player/' + encodeURIComponent(name)).then(function (player) {
        doc.title = 'Shinobi Arena - ' + player.username;
        var card = el('section', 'shinobi-profile-card');
        var frame = el('div', 'shinobi-profile-avatar');
        frame.append(img(player.avatarUrl, player.username, ''), img(hatFor(player.rank), '', 'shinobi-profile-hat'));
        var info = el('div', 'shinobi-profile-info');
        info.append(el('h2', '', player.username), el('p', 'shinobi-profile-rank', player.rank + ' · Level ' + player.level));
        var stats = el('dl', 'shinobi-profile-stats');
        [['Clan', player.clan || 'Clanless'], ['Ladder rank', player.ladderRank ? '#' + player.ladderRank : 'Unranked'],
          ['Ranked record', player.ranked.wins + ' - ' + player.ranked.losses + ' (' + ratio(player.ranked) + ')'],
          ['Games played', String(player.ranked.wins + player.ranked.losses)],
          ['Characters unlocked', player.unlocked + ' of ' + player.rosterSize], ['Missions completed', String(player.missionsCompleted.length)],
          ['Member since', player.joined ? new Date(player.joined).toLocaleDateString() : '—']].forEach(function (pair) {
          stats.append(el('dt', '', pair[0]), el('dd', '', pair[1]));
        });
        info.appendChild(stats);
        card.append(frame, info);
        holder.replaceChildren(card);
        if (player.squad.length) {
          holder.appendChild(el('h2', '', 'Current Squad'));
          var squad = el('div', 'shinobi-mission-rewards');
          player.squad.forEach(function (fighter) { var a = link(characterHref(fighter.slug), '', 'shinobi-reward'); a.append(img(fighter.portrait, '', ''), el('span', '', fighter.name)); squad.appendChild(a); });
          holder.appendChild(squad);
        }
        holder.appendChild(el('h2', '', 'Completed Missions'));
        if (player.missionsCompleted.length) { var ul = el('ul', 'shinobi-columns'); player.missionsCompleted.forEach(function (m) { var li = el('li'); li.appendChild(link('/shinobi-missions?search=' + encodeURIComponent(m), m)); ul.appendChild(li); }); holder.appendChild(ul); }
        else holder.appendChild(el('p', '', 'No missions completed yet.'));
      });
    }).catch(function () { status(holder, 'That player could not be found.'); });
  }

  // ---- Reset rank.
  function renderReset(main) {
    main.appendChild(el('h1', '', 'Reset Shinobi Rank'));
    main.appendChild(el('p', '', 'Start your Shinobi Arena climb again: you go back to level 1 (Academy Student) and your ranked record to 0 - 0. You keep your points, your unlocked characters and your missions. Comic and Pokémon Arena are not affected.'));
    var box = el('section', 'shinobi-reset');
    main.appendChild(box);
    me().then(function (user) {
      if (!user) { box.replaceChildren(el('p', '', 'Sign in first to reset your Shinobi rank.'), link('#auth-panel', 'Go to the sign-in form')); return; }
      var button = el('button', 'shinobi-danger', 'Reset my Shinobi rank'); button.type = 'button';
      var message = el('p', 'shinobi-status'); message.setAttribute('role', 'status');
      button.addEventListener('click', function () {
        if (!window.confirm('Reset your Shinobi rank to Academy Student and your ranked record to 0–0?')) return;
        button.disabled = true;
        message.textContent = 'Resetting…';
        fetch('/shinobi/api/rank/reset', { method: 'POST', credentials: 'same-origin' }).then(function (r) {
          if (!r.ok) throw new Error('The reset failed. Please try again.');
          message.textContent = 'Done: you are an Academy Student again with a 0 - 0 ranked record.';
        }).catch(function (error) { message.textContent = error.message; }).finally(function () { button.disabled = false; });
      });
      box.replaceChildren(el('p', '', 'Signed in as ' + user.username + '.'), button, message);
    });
  }

  // ---- Homepage (the same three columns as Comic and Pokémon Arena).
  function renderHome() {
    var latest = doc.querySelector('#shinobi-latest-news');
    var feed = doc.querySelector('#news-feed-content');
    news().then(function (posts) {
      if (latest) {
        latest.replaceChildren.apply(latest, posts.slice(0, 5).map(function (post) { var li = el('li'); li.appendChild(link('#news-feed', post.title)); return li; }));
        if (!posts.length) latest.appendChild(el('li', '', 'No updates published yet.'));
      }
      if (feed) {
        var nodes = [];
        var shownPortraits = new Set();
        posts.slice(0, 5).forEach(function (post, index) {
          if (index) nodes.push(el('hr', 'news-post-gap'));
          nodes.push(newsPost(post, shownPortraits));
        });
        if (!nodes.length) nodes.push(el('p', '', 'No Shinobi Arena news has been published yet.'));
        if (posts.length > 5) { var more = el('p', 'shinobi-more'); more.appendChild(link('/shinobi-events', 'Read all Shinobi news')); nodes.push(more); }
        feed.replaceChildren.apply(feed, nodes);
      }
    }).catch(function () { if (feed) feed.replaceChildren(el('p', '', 'News could not be loaded.')); });
    var drops = doc.querySelector('#shinobi-new-drops');
    var reworks = doc.querySelector('#shinobi-new-reworks');
    var spotlight = doc.querySelector('#shinobi-spotlight');
    Promise.all([roster(), news().catch(function () { return []; })]).then(function (data) {
      var list = data[0];
      var posts = data[1];
      var ready = list.filter(function (f) { return f.battleReady; });
      var pick = function (ids) {
        return ids.map(function (id) { return list.find(function (f) { return f.id === id; }); }).filter(Boolean);
      };
      var cards = function (fighters) {
        return fighters.slice(0, 3).map(function (fighter) {
          var card = el('div', 'release-card');
          var a = link(characterHref(fighter.slug), '', 'release-face-link'); a.title = fighter.name;
          a.appendChild(img(fighter.portrait, fighter.name, 'release-face'));
          card.append(a, el('div', 'release-label', fighter.name.replace(/ \(S\)$/, '')));
          return card;
        });
      };
      if (drops) {
        var announced = posts.flatMap(function (post) {
          return (post.blocks || []).filter(function (block) { return block.type === 'character' && block.newDrop; })
            .map(function (block) { return block.id; });
        });
        var fallback = ['/chars/rehabilitated-obito-(s)', '/chars/uchiha-obito-(s)', '/chars/twin-dragons-might-guy'];
        var ids = Array.from(new Set(announced.concat(fallback, ready.slice(-3).reverse().map(function (fighter) {
          return fighter.id;
        }))));
        var newest = pick(ids).filter(function (fighter) { return fighter.battleReady; });
        drops.replaceChildren.apply(drops, cards(newest));
      }
      if (reworks) {
        var history = globalThis.ShinobiReleases?.recent(posts) ?? [];
        var reworkIds = history.filter(function (entry) { return entry.kind === 'rework'; })
          .map(function (entry) { return entry.id; });
        var reworked = pick(reworkIds.length ? reworkIds : [
          '/chars/mangekyou-sasuke-(s)', '/chars/edo-tensei-kuriarare-(s)', '/chars/hidan-(s)',
        ]).filter(function (fighter) { return fighter.battleReady; });
        reworks.replaceChildren.apply(reworks, cards(reworked));
        reworks.closest('section').hidden = !reworked.length;
      }
      // The spotlight keeps its full-size artwork and links to that character's file.
      var naruto = list.find(function (f) { return f.id === '/chars/uzumaki-naruto'; });
      if (spotlight && naruto) {
        var a = link(characterHref(naruto.slug), '', 'shinobi-spotlight-link');
        a.append(img('/assets/images/ShinobiArena/spotlight.jpg', naruto.name, ''), el('span', '', naruto.name));
        spotlight.replaceChildren(a);
      }
    });
    // Active Users is admin-only: the panel stays hidden (and the count is never requested) for everyone else.
    var active = doc.querySelector('#shinobi-active-users');
    if (active) me().then(function (user) {
      if (!user || String(user.role || '').trim().toLowerCase() !== 'admin') return;
      var panel = active.closest('.shinobi-active-users');
      if (panel) panel.hidden = false;
      var refreshActive = function () {
        getJson('/api/active-users').then(function (data) {
          active.textContent = Number(data.count || 0).toLocaleString();
          var note = doc.querySelector('#shinobi-active-users-note');
          if (note && data.windowMinutes) note.textContent = 'Players online in the last ' + data.windowMinutes + ' minutes';
        }).catch(function () {});
      };
      refreshActive();
      setInterval(function () { if (doc.visibilityState === 'visible') refreshActive(); }, 60000);
    });
    var top = doc.querySelector('#shinobi-top-ninja');
    if (top) ladder().then(function (players) {
      if (!players.length) { top.replaceChildren(el('p', 'group-note', 'No ranked games yet. Win one to top the ladder!')); return; }
      top.replaceChildren.apply(top, players.slice(0, 10).map(function (player, index) {
        var row = el('div', 'ladder-row');
        row.appendChild(el('div', 'ladder-rank', String(index + 1).padStart(2, '0')));
        var body = el('div');
        var line = el('div', 'ladder-name');
        line.appendChild(link(profileHref(player.username), player.username));
        body.appendChild(line);
        body.appendChild(el('div', 'ladder-score', player.rank + ' · Lv ' + player.level));
        row.appendChild(body);
        return row;
      }));
    }).catch(function () { top.replaceChildren(el('p', 'group-note', 'The ladder could not be loaded.')); });
  }

  // ---- Character editor (admins only): change names, text, pictures, cooldowns, costs and skill numbers.
  // Saved edits go live straight away (see shinobi-editor.cjs and .shinobi-arena/character-edits.js).
  var CHAKRA = ['taijutsu', 'bloodline', 'ninjutsu', 'genjutsu', 'random'];
  var CHAKRA_ART = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  var NUMBER_LABELS = { damage: 'Damage', heal: 'Healing', reduction: 'Damage reduction', defense: 'Destructible defense' };
  function isAdmin(user) { return Boolean(user && String(user.role || '').trim().toLowerCase() === 'admin'); }
  function editorHref(slug) { return '/shinobi-editor?characterId=' + encodeURIComponent(slug); }
  function sendJson(method, url, body) {
    return fetch(url, { method: method, credentials: 'same-origin', cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (!response.ok) throw new Error(data.error || 'Request failed (' + response.status + ')');
          return data;
        });
      });
  }
  function editTools() {
    return cache.editTools || (cache.editTools = new Promise(function (resolve) {
      if (window.ShinobiCharacterEdits) return resolve(window.ShinobiCharacterEdits);
      var script = doc.createElement('script');
      script.src = '/shinobi/character-edits.js';
      script.onload = function () { resolve(window.ShinobiCharacterEdits || null); };
      script.onerror = function () { resolve(null); };
      doc.head.appendChild(script);
    }));
  }
  function field(labelText, control, hint) {
    var wrap = el('label', 'shinobi-edit-field');
    wrap.appendChild(el('span', 'shinobi-edit-label', labelText));
    wrap.appendChild(control);
    if (hint) wrap.appendChild(el('span', 'shinobi-edit-hint', hint));
    return wrap;
  }
  // A titled box for a group of buttons. Not a <label>: a label passes any click on its text or
  // empty space to the first button inside, which silently added or removed a chakra.
  function group(labelText, control) {
    var wrap = el('div', 'shinobi-edit-field');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', labelText);
    wrap.appendChild(el('span', 'shinobi-edit-label', labelText));
    wrap.appendChild(control);
    return wrap;
  }
  function input(value, type) {
    var node = el('input', 'shinobi-edit-input');
    node.type = type || 'text';
    node.value = value == null ? '' : String(value);
    return node;
  }
  function area(value, rows) {
    var node = el('textarea', 'shinobi-edit-input');
    node.rows = rows || 4;
    node.value = value || '';
    return node;
  }
  function button(text, className) {
    var node = el('button', 'shinobi-edit-button' + (className ? ' ' + className : ''), text);
    node.type = 'button';
    return node;
  }
  // A "Change picture" button: uploads the file and hands back its stored path and address.
  function pictureButton(text, onDone, onStatus) {
    var wrap = el('span', 'shinobi-edit-upload');
    var file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif'; file.hidden = true;
    var pick = button(text, 'is-small');
    pick.addEventListener('click', function () { file.click(); });
    file.addEventListener('change', function () {
      var chosen = file.files && file.files[0];
      if (!chosen) return;
      if (chosen.size > 4 * 1024 * 1024) { onStatus('That picture is over 4 MB. Please use a smaller one.', true); return; }
      onStatus('Uploading picture…');
      pick.disabled = true;
      fetch('/shinobi/editor/art', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': chosen.type }, body: chosen })
        .then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (data) {
            if (!response.ok) throw new Error(data.error || 'Upload failed');
            return data;
          });
        })
        .then(function (data) { onDone(data.path, data.url); onStatus('Picture ready. Press Save changes to keep it.'); })
        .catch(function (error) { onStatus(error.message, true); })
        .finally(function () { pick.disabled = false; file.value = ''; });
    });
    wrap.append(pick, file);
    return wrap;
  }

  function renderEditor(main) {
    main.appendChild(el('h1', '', 'Character Editor'));
    var body = el('div', 'shinobi-editor');
    main.appendChild(body);
    status(body, 'Loading…');
    Promise.all([me(), editTools()]).then(function (results) {
      var user = results[0];
      var tools = results[1];
      if (!isAdmin(user)) { status(body, user ? 'Only admins can use the character editor.' : 'Please sign in with an admin account to edit characters.'); return; }
      if (!tools) { status(body, 'The editor could not load. Please refresh the page.'); return; }
      return getJson('/shinobi/editor/characters').then(function (data) { start(data.characters, tools); });
    }).catch(function (error) { status(body, 'The editor could not load: ' + error.message); });

    function start(list, tools) {
      var intro = el('p', 'shinobi-edit-intro', 'Pick a character, change anything, then press Save changes. Saved changes go live straight away: ' +
        'new battles and the Characters & Skills page use them at once, and players see the new text and pictures the next time the game loads.');
      intro.appendChild(doc.createTextNode(' To make a new character, or rebuild what a skill does from effects, use the '));
      intro.appendChild(link('/shinobi-character-maker', 'Character Maker'));
      intro.appendChild(doc.createTextNode('.'));
      var search = el('input', 'shinobi-search'); search.type = 'search'; search.placeholder = 'Find a character...'; search.setAttribute('aria-label', 'Find a character');
      var onlyEdited = el('label', 'shinobi-buyable shinobi-edit-only');
      var onlyBox = el('input'); onlyBox.type = 'checkbox';
      onlyEdited.append(onlyBox, ' Only edited characters');
      var picker = el('div', 'shinobi-edit-picker');
      var form = el('section', 'shinobi-edit-form'); form.hidden = true;
      body.replaceChildren(intro, search, onlyEdited, form, picker);

      function drawPicker() {
        var q = search.value.trim().toLowerCase();
        var shown = list.filter(function (entry) {
          return (!onlyBox.checked || entry.edited) && (!q || entry.name.toLowerCase().indexOf(q) !== -1);
        });
        picker.replaceChildren.apply(picker, shown.map(function (entry) {
          var card = link(editorHref(entry.slug), '', 'shinobi-character-card shinobi-edit-card');
          card.title = entry.name + (entry.edited ? ' (edited)' : '');
          card.appendChild(img(entry.portrait, '', ''));
          card.appendChild(el('span', 'shinobi-character-name', entry.name));
          if (entry.edited) card.appendChild(el('span', 'shinobi-edit-badge', 'Edited'));
          if (!entry.battleReady) card.classList.add('profile-only');
          card.addEventListener('click', function (event) {
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            event.preventDefault();
            open(entry.slug);
          });
          return card;
        }));
        if (!shown.length) picker.appendChild(el('p', 'shinobi-status', 'No characters match.'));
      }
      search.addEventListener('input', drawPicker);
      onlyBox.addEventListener('change', drawPicker);
      drawPicker();

      function open(slug) {
        history.replaceState(null, '', editorHref(slug));
        form.hidden = false;
        status(form, 'Loading character…');
        form.scrollIntoView({ block: 'start' });
        getJson('/shinobi/editor/characters/' + encodeURIComponent(slug))
          .then(function (data) { edit(data.character); })
          .catch(function (error) { status(form, 'Could not load this character: ' + error.message); });
      }
      function updateList(character) {
        list.forEach(function (entry) {
          if (entry.id === character.id) { entry.edited = character.edited; entry.name = character.current.name; entry.portrait = character.current.face; }
        });
        drawPicker();
      }

      function edit(character) {
        var original = character.original;
        var saved = character.edit || {};
        var savedSkills = saved.skills || {};
        var draft = { face: saved.face || null, skills: {} };
        var message = el('p', 'shinobi-edit-message'); message.setAttribute('role', 'status');
        function say(text, bad) { message.textContent = text; message.classList.toggle('is-bad', Boolean(bad)); }

        // Character: face, name, bio.
        var head = el('div', 'shinobi-edit-head');
        var face = img(character.current.face, original.name, 'shinobi-detail-portrait');
        var faceBox = el('div', 'shinobi-edit-face');
        faceBox.append(face, pictureButton('Change face picture', function (path, url) { draft.face = path; face.src = url; }, say));
        var copy = el('div', 'shinobi-edit-copy');
        var name = input(character.current.name);
        var bio = area(character.current.bio, 3);
        // Role: shown on the character select and the Characters & Skills page. Type any role; the usual
        // role names are offered as suggestions, and an empty box goes back to the original role.
        var role = input(character.current.role || original.role || '');
        role.maxLength = 40;
        role.placeholder = original.role || 'Type a role';
        role.setAttribute('autocomplete', 'off');
        var roleList = el('datalist');
        roleList.id = 'shinobi-edit-role-options';
        (character.roles || []).forEach(function (option) { roleList.appendChild(new Option(option + (option === original.role ? ' (original)' : ''), option)); });
        role.setAttribute('list', roleList.id);
        var roleField = field('Role', role, 'Type any role, or pick a usual one. Leave it empty to go back to the original role' +
          (original.role ? ' (' + original.role + ').' : '.'));
        roleField.appendChild(roleList);
        copy.append(field('Name', name), roleField, field('Bio', bio));
        var view = link('/shinobi-charactersandskills?characterId=' + encodeURIComponent(character.slug), 'View on Characters & Skills');
        view.className = 'shinobi-edit-view';
        copy.appendChild(view);
        if (!character.battleReady) copy.appendChild(el('p', 'shinobi-edit-hint', 'This character is profile-only (not playable in battles yet).'));
        head.append(faceBox, copy);

        var skillsBox = el('div', 'shinobi-edit-skills');
        var readers = original.skills.map(function (base, index) {
          var change = savedSkills[index] || {};
          var now = character.current.skills[index] || base;
          var card = el('article', 'shinobi-edit-skill');
          var top = el('div', 'shinobi-edit-skill-top');
          var picture = img(now.picture, base.name, 'shinobi-skill-art');
          var pictureBox = el('div', 'shinobi-edit-face');
          var picturePath = change.picture || null;
          pictureBox.append(picture, pictureButton('Change picture', function (path, url) { picturePath = path; picture.src = url; }, say));
          var titleBox = el('div', 'shinobi-edit-copy');
          var label = index < 4 ? 'Skill ' + (index + 1) : 'Extra skill (replaces another skill during battle)';
          titleBox.appendChild(el('p', 'shinobi-edit-slot', label));
          var skillName = input(now.name);
          titleBox.appendChild(field('Skill name', skillName));
          top.append(pictureBox, titleBox);

          var description = area(now.description, 5);
          var classes = input(now.classes);
          var cooldown = input(now.cooldown, 'number'); cooldown.min = '0'; cooldown.max = '20';
          var cost = (now.cost || []).slice();
          var costBox = el('div', 'shinobi-edit-cost');
          function drawCost() {
            costBox.replaceChildren();
            var chosen = el('div', 'shinobi-edit-cost-chosen');
            if (!cost.length) chosen.appendChild(el('span', 'shinobi-edit-hint', 'Free (no chakra)'));
            cost.forEach(function (type, i) {
              var chip = button('', 'shinobi-edit-chip');
              chip.title = 'Remove ' + type; chip.setAttribute('aria-label', 'Remove ' + type + ' chakra');
              chip.appendChild(img('/shinobi/catalog/art/' + CHAKRA_ART[type], type, 'shinobi-chakra'));
              chip.append(' ' + type + ' ×');
              chip.addEventListener('click', function () { cost.splice(i, 1); drawCost(); });
              chosen.appendChild(chip);
            });
            var add = el('div', 'shinobi-edit-cost-add');
            add.appendChild(el('span', 'shinobi-edit-hint', 'Add:'));
            CHAKRA.forEach(function (type) {
              var plus = button('', 'shinobi-edit-chip is-add');
              plus.title = 'Add ' + type; plus.setAttribute('aria-label', 'Add ' + type + ' chakra');
              plus.appendChild(img('/shinobi/catalog/art/' + CHAKRA_ART[type], type, 'shinobi-chakra'));
              plus.append(' ' + type + ' +');
              plus.disabled = cost.length >= 6;
              plus.addEventListener('click', function () { cost.push(type); drawCost(); });
              add.appendChild(plus);
            });
            costBox.append(chosen, add);
          }
          drawCost();

          // Numbers: the amounts the skill deals, heals or grants in battle. Changing one also updates the text.
          var numbersBox = el('div', 'shinobi-edit-numbers');
          numbersBox.appendChild(el('h4', '', 'Battle numbers'));
          numbersBox.appendChild(el('p', 'shinobi-edit-hint', 'Changing a number here changes what the skill really does in battle, and updates the description to match.'));
          var rows = [];
          function addRow(kind, from, to, manual) {
            var row = el('div', 'shinobi-edit-number');
            var kindPick = el('select', 'shinobi-select');
            Object.keys(NUMBER_LABELS).forEach(function (key) { kindPick.appendChild(new Option(NUMBER_LABELS[key], key)); });
            kindPick.value = kind;
            var fromBox = input(from, 'number'); fromBox.min = '0';
            var toBox = input(to, 'number'); toBox.min = '0'; toBox.max = '999';
            var entry = { kind: kind, from: from, last: to, row: row, kindPick: kindPick, fromBox: fromBox, toBox: toBox, manual: manual };
            if (manual) {
              row.append(kindPick, el('span', '', ' of '), fromBox, el('span', 'shinobi-edit-arrow', '→'), toBox);
              var remove = button('Remove', 'is-small');
              remove.addEventListener('click', function () { rows.splice(rows.indexOf(entry), 1); row.remove(); });
              row.appendChild(remove);
            } else {
              row.append(el('span', 'shinobi-edit-number-label', NUMBER_LABELS[kind] + ' ' + from), el('span', 'shinobi-edit-arrow', '→'), toBox);
            }
            toBox.addEventListener('input', function () {
              var next = Math.round(Number(toBox.value));
              if (!toBox.value || !isFinite(next) || next < 0) return;
              var kindNow = manual ? kindPick.value : kind;
              description.value = tools.rewrite(description.value, kindNow, entry.last, next);
              entry.last = next;
              row.classList.toggle('is-changed', next !== Number(manual ? fromBox.value : from));
            });
            row.classList.toggle('is-changed', Number(to) !== Number(from));
            rows.push(entry);
            numbersBox.insertBefore(row, addButton);
          }
          var addButton = button('+ Add a number not in the text', 'is-small');
          addButton.addEventListener('click', function () { addRow('damage', '', '', true); });
          numbersBox.appendChild(addButton);
          var savedNumbers = (change.numbers || []).slice();
          (base.numbers || []).forEach(function (found) {
            var match = savedNumbers.find(function (n) { return n.kind === found.kind && n.from === found.value; });
            if (match) savedNumbers.splice(savedNumbers.indexOf(match), 1);
            addRow(found.kind, found.value, match ? match.to : found.value, false);
          });
          savedNumbers.forEach(function (n) { addRow(n.kind, n.from, n.to, true); });

          var grid = el('div', 'shinobi-edit-grid');
          grid.append(field('Classes', classes, 'For example: Physical, Melee, Instant.'), field('Cooldown (turns)', cooldown));
          card.append(top, field('Description', description), grid, group('Chakra cost', costBox), numbersBox);
          if (change.description || change.name || change.cooldown !== undefined || change.cost || change.picture || change.numbers || change.classes !== undefined) {
            card.classList.add('is-edited');
            var was = el('details', 'shinobi-edit-original');
            was.appendChild(el('summary', '', 'Show the original skill'));
            was.appendChild(el('p', '', base.name + ' · Cooldown ' + base.cooldown + ' · Chakra: ' + (base.cost.join(', ') || 'none')));
            was.appendChild(el('p', '', base.description));
            card.appendChild(was);
          }

          var result = el('div', 'shinobi-edit-result'); result.hidden = true;
          if (index < 4 && character.battleReady) {
            var test = button('Test this skill', 'is-test');
            test.addEventListener('click', function () {
              test.disabled = true;
              result.hidden = false;
              status(result, 'Running a practice battle…');
              sendJson('POST', '/shinobi/editor/test', { slug: character.slug, index: index, draft: collect() })
                .then(function (data) {
                  result.replaceChildren(el('h4', '', 'Practice battle (including unsaved changes)'));
                  if (data.setup) result.appendChild(el('p', 'shinobi-edit-hint', 'Set up first with ' + data.setup + ', one turn earlier.'));
                  if (data.target) result.appendChild(el('p', 'shinobi-edit-hint', 'Your team starts at 50 health and the enemies at 100. Used on: ' + data.target + ', then two more turns passed.'));
                  var log = el('ul', 'shinobi-edit-log');
                  data.log.forEach(function (line) { log.appendChild(el('li', '', line)); });
                  result.appendChild(log);
                  if (data.health && data.health.length) {
                    var hp = el('ul', 'shinobi-edit-log');
                    data.health.forEach(function (h) {
                      hp.appendChild(el('li', '', h.name + ' (' + h.side + '): health ' + h.before + ' → ' + h.after + (h.defense ? ', ' + h.defense + ' destructible defense' : '')));
                    });
                    result.append(el('p', 'shinobi-edit-hint', 'Health afterwards:'), hp);
                  }
                })
                .catch(function (error) { status(result, error.message); })
                .finally(function () { test.disabled = false; });
            });
            card.append(test, result);
          }
          skillsBox.appendChild(card);
          return function () {
            return {
              name: skillName.value, description: description.value, classes: classes.value, cooldown: cooldown.value,
              cost: cost.slice(), picture: picturePath || undefined,
              numbers: rows.map(function (entry) {
                return { kind: entry.manual ? entry.kindPick.value : entry.kind,
                  from: Number(entry.manual ? entry.fromBox.value : entry.from), to: Number(entry.toBox.value) };
              }).filter(function (n) { return isFinite(n.from) && isFinite(n.to) && String(n.to) !== '' && n.from !== n.to; }),
            };
          };
        });

        function collect() {
          var skills = {};
          readers.forEach(function (read, index) { skills[index] = read(); });
          return { name: name.value, bio: bio.value, role: role.value.trim() || undefined, face: draft.face || undefined, skills: skills };
        }

        var bar = el('div', 'shinobi-edit-bar');
        var save = button('Save changes', 'is-save');
        var undo = button('Undo unsaved changes');
        var reset = button('Reset to original', 'is-danger');
        reset.disabled = !character.edited;
        save.addEventListener('click', function () {
          save.disabled = true;
          say('Saving…');
          sendJson('PUT', '/shinobi/editor/characters/' + encodeURIComponent(character.slug), collect())
            .then(function (data) {
              cache.roster = null;
              updateList(data.character);
              edit(data.character);
              form.querySelector('.shinobi-edit-message').textContent = data.character.edited
                ? 'Saved. The changes are live now.' : 'Saved. Nothing differs from the original, so the character is back to normal.';
            })
            .catch(function (error) { say(error.message, true); save.disabled = false; });
        });
        undo.addEventListener('click', function () { edit(character); });
        var armed = false;
        reset.addEventListener('click', function () {
          if (!armed) { armed = true; reset.textContent = 'Click again to reset everything'; say('This removes every saved change to this character.'); return; }
          reset.disabled = true;
          sendJson('DELETE', '/shinobi/editor/characters/' + encodeURIComponent(character.slug))
            .then(function (data) {
              cache.roster = null;
              updateList(data.character);
              edit(data.character);
              form.querySelector('.shinobi-edit-message').textContent = 'Reset. The character is back to the original.';
            })
            .catch(function (error) { say(error.message, true); reset.disabled = false; });
        });
        bar.append(save, undo, reset, message);
        var title = el('h2', 'shinobi-edit-title', 'Editing ' + character.current.name);
        if (character.edited) title.appendChild(el('span', 'shinobi-edit-badge', 'Edited'));
        form.replaceChildren(title, head, el('h3', 'shinobi-skills-title', 'Skills'), skillsBox, bar);
      }

      var wanted = params.get('characterId');
      if (wanted && list.some(function (entry) { return entry.slug === wanted; })) open(wanted);
    }
  }

  // ---- Partner sites: clickable banners at the bottom of the left sidebar on every Shinobi page.
  var PARTNERS = [
    { name: 'Soul-Arena Remake', href: 'https://soul-arena.online/', src: '/assets/images/ShinobiArena/partners/soul-arena-sidebar.webp', width: 480, height: 160 },
    // The same Anime Arena banner as the Comic and Pokémon home page, at its new address.
    { name: 'Anime Arena', href: 'https://anime-arena.live/', src: '/assets/images/animearenalogo.png', width: 531, height: 225 },
  ];
  function partnersPanel() {
    var sidebar = doc.querySelector('aside.sidebar');
    if (!sidebar || sidebar.querySelector('.shinobi-partners')) return;
    var box = el('section', 'group shinobi-partners');
    box.appendChild(el('h2', 'group-title', 'Partners'));
    PARTNERS.forEach(function (partner) {
      var banner = link(partner.href, '', 'shinobi-partner-link');
      banner.target = '_blank';
      banner.rel = 'noopener';
      banner.title = 'Visit ' + partner.name + ' (opens in a new tab)';
      var picture = el('img', 'shinobi-partner-banner');
      picture.src = partner.src;
      picture.alt = partner.name;
      picture.width = partner.width;
      picture.height = partner.height;
      picture.decoding = 'async';
      banner.appendChild(picture);
      box.appendChild(banner);
    });
    sidebar.appendChild(box);
  }

  function start() {
    var main = doc.querySelector('[data-shinobi-content]');
    var sidebar = doc.querySelector('[data-shinobi-account]');
    accountPanel(sidebar);
    partnersPanel();
    if (page === 'home') { renderHome(); return; }
    if (!main) return;
    ({ characters: renderCharacters, missions: renderMissions, community: renderCommunity, events: renderEvents,
      manual: renderManual, profile: renderProfile, reset: renderReset, editor: renderEditor, newreleases: renderReleases })[page]?.(main);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();
}());
