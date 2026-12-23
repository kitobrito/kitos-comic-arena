/*
 * Shinobi Arena "Arena" character select (Settings > User interface > Character select > Arena, the default):
 * the same screen as Comic Arena and Pokémon Arena (see ../scripts/arena-select-ui.js), drawn with the same
 * markup and ../styles/arena-select.css, in Shinobi's colours (arena-select-shinobi.css).
 *
 * Like the Comic/Pokémon version, it builds the shell and MOVES Shinobi's live elements into it (roster, team,
 * match buttons, menu, volume...), so every handler app.js attached keeps working. Shinobi's elements get the
 * class names the shared stylesheet expects (slot-list, slot-item, selected-character-slot...).
 */
(function () {
  'use strict';

  var layouts = window.ShinobiUiLayout;
  if (!layouts || layouts.select !== 'match') return;
  var root = document.documentElement;

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var el = function (tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html != null) node.innerHTML = html;
    return node;
  };
  var store = {
    get: function (key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set: function (key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage blocked */ } },
  };
  var escapeHtml = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  };

  var ICONS = {
    home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z" fill="currentColor"/></svg>',
    trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v2h3v3a5 5 0 0 1-4.6 5A6 6 0 0 1 13 16.9V19h4v2H7v-2h4v-2.1A6 6 0 0 1 7.6 13 5 5 0 0 1 3 8V5h3zm0 4H5v1a3 3 0 0 0 1.4 2.5A8 8 0 0 1 6 8zm12 0v1c0 .9-.1 1.7-.4 2.5A3 3 0 0 0 19 8V7z" fill="currentColor"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" fill="currentColor"/></svg>',
    games: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z" fill="currentColor"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2 5 14h6l-2 8 9-12h-6z" fill="currentColor"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.5v11h-13V10zm2 0h6V7a3 3 0 0 0-6 0zm3 3.5a1.6 1.6 0 0 0-.8 3V18h1.6v-1.5a1.6 1.6 0 0 0-.8-3z" fill="currentColor"/></svg>',
    burger: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16v2.4H4zm0 4.8h16v2.4H4zm0 4.8h16V18H4z" fill="currentColor"/></svg>',
    chevL: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4 7.5 12l8 8 1.9-1.9-6.1-6.1 6.1-6.1z" fill="currentColor"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4 6.6 5.9l6.1 6.1-6.1 6.1L8.5 20l8-8z" fill="currentColor"/></svg>',
    store: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7V6a5 5 0 0 1 10 0v1h3.5l-1.3 14.5H4.8L3.5 7zm2 0h6V6a3 3 0 0 0-6 0zm-1 3.2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zm8 0a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" fill="currentColor"/></svg>',
    missions: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2h2v1.2c3.2-1.4 5.6.9 8.7-.2l1.3-.5v10.9l-.6.3c-3.7 1.6-6.3-.8-9.4.4V22H5zm2 3.4v6.4c3-.9 5.5 1 8 .3V5.4c-2.6.6-5-1.2-8 0z" fill="currentColor"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.2 15h-2.4v-6.5h2.4zM12 8.9a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" fill="currentColor"/></svg>',
    news: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h13v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2zm15 4h2v10a2 2 0 0 1-4 0V8zM7 7v4h7V7zm0 6v1.6h7V13zm0 3.2v1.6h7v-1.6z" fill="currentColor"/></svg>',
  };

  document.addEventListener('DOMContentLoaded', function () {
    var selection = $('#selection');
    var fighters = $('#fighters');
    var teamList = $('#team');
    if (!selection || !fighters || !teamList) return;

    /* ---------------------------------------------------------------- shell */
    var background = el('div', 'background as-background');
    var shell = el('div', 'as-shell is-shinobi');
    shell.innerHTML = [
      '<div class="as-frame">',
      '  <header class="as-header">',
      '    <a class="as-brand" href="/shinobi" aria-label="Home"><span class="as-ball as-ball-logo" aria-hidden="true"></span>',
      '      <span class="as-title"><span class="as-title-a">SHINOBI-</span><span class="as-title-b">ARENA</span></span></a>',
      '    <nav class="as-nav" aria-label="Main">',
      '      <a class="as-navbtn" data-as-nav="home" href="/shinobi">' + ICONS.home + '<span>HOME</span></a>',
      '      <button type="button" class="as-navbtn" data-as-nav="rankings">' + ICONS.trophy + '<span>RANKINGS</span></button>',
      '      <button type="button" class="as-navbtn" data-as-nav="settings" aria-expanded="false">' + ICONS.gear + '<span>SETTINGS</span></button>',
      '      <button type="button" class="as-navbtn" data-as-nav="games" aria-expanded="false">' + ICONS.games + '<span>GAMES</span></button>',
      '    </nav>',
      '    <button type="button" class="as-burger" aria-label="Menu" aria-expanded="false">' + ICONS.burger + '</button>',
      '  </header>',
      '  <nav class="as-tabs" aria-label="Games">',
      '    <a class="as-tab" data-as-game="comic" href="/selection.html?arena=comic">COMIC</a>',
      '    <a class="as-tab" data-as-game="pokemon" href="/selection.html?arena=pokemon">POK&Eacute;MON</a>',
      '    <a class="as-tab active" data-as-game="shinobi" href="/shinobi-arena" aria-current="page">SHINOBI</a>',
      '  </nav>',
      '  <section class="as-panel as-select">',
      '    <h2 class="as-heading"><span>SELECT YOUR CHARACTER</span></h2>',
      '    <label class="as-terms-toggle" hidden><input type="checkbox"> Classic terminology</label>',
      '    <div class="as-feature">',
      '      <div class="as-stage"><div class="as-stage-glow" aria-hidden="true"></div>',
      '        <div class="as-skillbar" role="group" aria-label="Skills" hidden></div>',
      '        <img id="character-portrait" alt=""><p class="as-stage-name"></p>',
      '        <section class="as-skill-detail" id="as-skill-detail" aria-labelledby="as-skill-title" hidden>',
      '          <div class="as-skill-detail-header"><img class="as-skill-detail-icon" alt="">',
      '            <h3 id="as-skill-title" aria-live="polite"></h3><button type="button" class="as-skill-detail-close" aria-label="Back to character" title="Back to character">&times;</button>',
      '          </div><dl class="as-skill-meta">',
      '              <div><dt>Chakra</dt><dd class="as-skill-cost"></dd></div>',
      '              <div><dt>Cooldown</dt><dd class="as-skill-cooldown"></dd></div>',
      '              <div class="as-skill-classes"><dt>Classes</dt><dd></dd></div>',
      '          </dl><div class="as-skill-detail-body" tabindex="0" aria-label="Skill description">',
      '            <p class="as-skill-description"></p></div>',
      '        </section>',
      '      </div>',
      '      <div class="as-info">',
      '        <div class="as-player"><span class="as-avatar"></span><span class="as-player-name"><span class="player-nameselection"></span></span></div>',
      '        <dl class="as-stats"></dl>',
      '      </div>',
      '      <button type="button" class="as-arrow as-prev" aria-label="Previous character">' + ICONS.chevL + '</button>',
      '      <button type="button" class="as-arrow as-next" aria-label="Next character">' + ICONS.chevR + '</button>',
      '      <button type="button" class="as-skills-btn" aria-label="View skills" title="View skills">' + ICONS.info + '</button>',
      '      <div class="as-dots" role="group" aria-label="Character"><span class="as-dot active"></span></div>',
      '    </div>',
      '  </section>',
      '  <section class="as-panel as-roster">',
      '    <h2 class="as-heading"><span>YOUR CHARACTERS</span></h2>',
      '    <div class="as-roster-scroll"></div>',
      '    <button type="button" class="as-arrow as-rpage as-rpage-prev" aria-label="Previous 5">' + ICONS.chevL + '</button>',
      '    <button type="button" class="as-arrow as-rpage as-rpage-next" aria-label="Next 5">' + ICONS.chevR + '</button>',
      '    <div class="as-rpage-bar"><span class="as-rpage-count" aria-live="polite"></span>',
      '      <button type="button" class="as-roster-toggle" aria-expanded="false"><span>SHOW ALL</span>' + ICONS.chevR + '</button></div>',
      '  </section>',
      '  <section class="as-panel as-team">',
      '    <h2 class="as-heading"><span>YOUR TEAM</span></h2>',
      '    <div class="as-team-slots"></div>',
      '    <p class="as-team-status" aria-live="polite"></p>',
      '  </section>',
      '  <section class="as-panel as-options">',
      '    <h3 class="as-subheading">MATCH OPTIONS</h3>',
      '    <div class="as-option-list" role="radiogroup" aria-label="Match type">',
      '      <button type="button" class="as-option" role="radio" data-as-mode="ranked">' + ICONS.trophy + '<span>RANKED MATCH</span></button>',
      '      <button type="button" class="as-option" role="radio" data-as-mode="quick">' + ICONS.bolt + '<span>QUICK MATCH</span></button>',
      '      <button type="button" class="as-option" role="radio" data-as-mode="private">' + ICONS.lock + '<span>PRIVATE MATCH</span></button>',
      '    </div>',
      '  </section>',
      '  <button type="button" class="as-start"><span>START MATCH</span></button>',
      '  <div class="as-pop as-settings" hidden><div class="as-pop-title">SETTINGS</div><div class="as-settings-body"></div></div>',
      '  <div class="as-pop as-games" hidden><div class="as-pop-title">CHOOSE GAME</div><div class="arena-mode-switch">',
      '    <a class="arena-mode-button" href="/selection.html?arena=comic">Comic Arena</a>',
      '    <a class="arena-mode-button" href="/selection.html?arena=pokemon">Pokémon Arena</a>',
      '    <a class="arena-mode-button active" href="/shinobi-arena">Shinobi Arena</a>',
      '    <a class="arena-mode-button shattered" href="/selection.html?arena=shattered">Shattered TCG</a>',
      '  </div></div>',
      '  <div class="as-pop as-menu" hidden></div>',
      '</div>',
    ].join('');
    background.appendChild(shell);
    // The screen lives next to #selection (not inside it, where Shinobi's own select styles would reach it) and
    // shows and hides with it (match.js hides #selection during a battle).
    selection.parentNode.insertBefore(background, selection);
    var syncShown = function () { background.hidden = selection.hidden; };
    new MutationObserver(syncShown).observe(selection, { attributes: true, attributeFilter: ['hidden'] });
    syncShown();
    var frame = $('.as-frame', shell);
    var stage = $('.as-stage', shell);
    var picture = $('#character-portrait', shell);
    var stageName = $('.as-stage-name', shell);
    var skillBar = $('.as-skillbar', shell);
    var skillDetail = $('.as-skill-detail', stage);
    var skillTitle = $('#as-skill-title', skillDetail);
    var skillIcon = $('.as-skill-detail-icon', skillDetail);
    var skillBody = $('.as-skill-detail-body', skillDetail);
    var skillDescription = $('.as-skill-description', skillDetail);
    var skillCost = $('.as-skill-cost', skillDetail);
    var skillCooldown = $('.as-skill-cooldown', skillDetail);
    var skillClasses = $('.as-skill-classes dd', skillDetail);
    var skillClose = $('.as-skill-detail-close', skillDetail);
    var selectedSkill = null;

    /* -------------------------------------------- move live elements into it */
    var rosterBox = $('.as-roster-scroll', shell);
    var tools = $('.roster-tools', selection);
    if (tools) $('.as-roster', shell).appendChild(tools);
    rosterBox.appendChild(fighters);
    $('.as-team-slots', shell).appendChild(teamList);
    var teamCount = $('#team-count');
    var teamStatus = $('.as-team-status', shell);
    if (teamCount) {
      var syncStatus = function () { teamStatus.textContent = teamCount.textContent; };
      new MutationObserver(syncStatus).observe(teamCount, { childList: true, characterData: true, subtree: true });
      syncStatus();
    }

    // The class names ../styles/arena-select.css styles (the Comic/Pokémon roster and team markup).
    fighters.classList.add('slot-list');
    teamList.classList.add('selected-character-slot-list');
    // Only touch a class when it actually changes: setting a class (even to the same value) is itself a change the
    // roster observer below would see, and it would loop forever.
    var setClass = function (node, name, on) {
      if (node.classList.contains(name) !== Boolean(on)) node.classList.toggle(name, Boolean(on));
    };
    var dressRoster = function () {
      $$('.fighter', fighters).forEach(function (card) {
        var empty = card.classList.contains('roster-squad-placeholder');
        setClass(card, 'slot-item', true);
        setClass(card, 'slot-empty', empty);
        setClass(card, 'keyboard-highlighted', card.getAttribute('aria-pressed') === 'true');
        var img = card.querySelector('img');
        if (img) {
          setClass(img, 'slot-image', true);
          setClass(img, 'slot-locked', card.classList.contains('mission-locked'));
        }
      });
    };
    var dressTeam = function () {
      $$('.squad-slot', teamList).forEach(function (slot) {
        setClass(slot, 'selected-character-slot', true);
        var img = slot.querySelector('img');
        if (img) setClass(img, 'selected-slot-image', true);
      });
    };
    new MutationObserver(function () { dressRoster(); window.requestAnimationFrame(fit); })
      .observe(fighters, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'class'] });
    new MutationObserver(function () { dressTeam(); feature(); }).observe(teamList, { childList: true, subtree: true });
    dressRoster();
    dressTeam();

    /* ------------------------------------------------------- player + stats */
    var avatarBox = $('.as-avatar', shell);
    var nameBox = $('.player-nameselection', shell);
    var stats = $('.as-stats', shell);
    var stat = function (key, label, value) {
      return '<div class="player-stat" data-player-stat="' + key + '"><span>' + label + '</span><strong>' +
        escapeHtml(value) + '</strong></div>';
    };
    var syncPlayer = function () {
      var api = window.ShinobiSelect;
      var account = api && api.account();
      var ranked = (account && account.ranked) || { wins: 0, losses: 0 };
      nameBox.textContent = account ? account.username : 'Local player';
      var avatar = (account && account.avatarUrl) || 'art/anbu-mask.png';
      if (!avatarBox.firstChild || avatarBox.firstChild.getAttribute('src') !== avatar) {
        var img = el('img', 'player-avatar');
        img.alt = '';
        img.src = avatar;
        img.addEventListener('error', function () { img.src = 'art/anbu-mask.png'; }, { once: true });
        avatarBox.replaceChildren(img);
      }
      stats.innerHTML = [
        stat('rank', 'Rank', account ? (account.rank || 'Academy Student') + ' · Lv ' + (account.level || 1) : 'Academy Student'),
        stat('record', 'Record', ranked.wins + ' W · ' + ranked.losses + ' L'),
        stat('points', 'Points', account ? (account.points || 0).toLocaleString() : '0'),
        stat('clan', 'Clan', (account && account.clan) || 'None'),
        stat('ladder', 'Ladder', account && account.ladderRank ? '#' + account.ladderRank : '--'),
      ].join('');
    };
    // app.js redraws its own profile card whenever the account or roster changes: follow it.
    var profile = $('#profile');
    if (profile) new MutationObserver(syncPlayer).observe(profile, { childList: true, subtree: true });
    syncPlayer();

    /* ------------------------------------------------------ featured fighter */
    var roster = (window.shinobiRoster && window.shinobiRoster.roster) || [];
    var byId = {};
    roster.forEach(function (fighter) { byId[fighter.id] = fighter; });
    var art = (window.shinobiRoster && window.shinobiRoster.art) || [];
    var imageFor = function (fighter, kind) {
      var ref = fighter.images.find(function (entry) { return entry.kind === kind; });
      return ref ? art[ref.asset] : null;
    };
    var featuredId = null;
    var shownImage = '';
    var chakraLabels = { 3: 'Random', 5: 'Ninjutsu', 11: 'Taijutsu', 24: 'Bloodline', 40: 'Genjutsu' };
    function closeSkillDetail(restoreFocus) {
      if (!selectedSkill) return;
      selectedSkill.button.setAttribute('aria-pressed', 'false');
      if (restoreFocus) selectedSkill.button.focus();
      selectedSkill = null;
      skillDetail.hidden = true;
      picture.hidden = false;
      stageName.hidden = false;
      stage.classList.remove('shows-skill');
      fit();
    }

    function renderSkillText() {
      if (!selectedSkill) return;
      var skill = selectedSkill.skill;
      var shown = window.ShinobiTerms?.skill(skill, selectedSkill.fighter) ?? skill;
      skillDescription.textContent = shown.description;
      skillClasses.textContent = shown.classes || 'Unlisted';
      skillBody.scrollTop = 0;
    }

    function showSkillDetail(fighter, skill, button, src) {
      if (selectedSkill?.button === button) {
        closeSkillDetail(false);
        return;
      }
      if (selectedSkill) selectedSkill.button.setAttribute('aria-pressed', 'false');
      selectedSkill = { fighter: fighter, skill: skill, button: button };
      button.setAttribute('aria-pressed', 'true');
      skillTitle.textContent = skill.name;
      if (src) skillIcon.src = src;
      else skillIcon.removeAttribute('src');
      skillIcon.hidden = !src;
      skillCooldown.textContent = skill.cooldown || 'Unlisted';
      var costs = (skill.images || []).filter(function (ref) { return ref.kind === 'page-energy'; });
      skillCost.textContent = skill.chakra || (costs.length ? '' : 'None listed');
      costs.forEach(function (ref) {
        var label = ref.alt || ref.title || chakraLabels[ref.asset] || 'Chakra';
        var url = art[ref.asset];
        if (!url) {
          var text = el('span');
          text.textContent = label;
          skillCost.appendChild(text);
          return;
        }
        var icon = el('img');
        icon.src = url;
        icon.alt = label;
        icon.title = label;
        skillCost.appendChild(icon);
      });
      picture.hidden = true;
      stageName.hidden = true;
      skillDetail.hidden = false;
      stage.classList.add('shows-skill');
      renderSkillText();
      fit();
    }

    skillClose.addEventListener('click', function () { closeSkillDetail(true); });
    stage.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && selectedSkill) {
        event.preventDefault();
        event.stopPropagation();
        closeSkillDetail(true);
      }
    });

    var skillsShownFor = null;
    var drawSkills = function (fighter) {
      var id = fighter ? fighter.id : null;
      if (id === skillsShownFor) return;
      closeSkillDetail(false);
      skillsShownFor = id;
      var skills = (fighter && fighter.skills) || [];
      var buttons = skills.map(function (skill) {
        var button = el('button', 'as-skill');
        button.type = 'button';
        button.title = skill.name;
        button.setAttribute('aria-label', skill.name);
        button.setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-controls', 'as-skill-detail');
        var ref = (skill.images || []).find(function (entry) { return entry.kind !== 'page-energy'; });
        var src = ref ? art[ref.asset] : null;
        if (src) {
          var icon = el('img');
          icon.alt = '';
          icon.decoding = 'async';
          icon.src = src;
          button.appendChild(icon);
        } else {
          button.appendChild(el('span', 'as-skill-text', escapeHtml(skill.name)));
        }
        button.addEventListener('click', function (event) {
          event.stopPropagation();
          showSkillDetail(fighter, skill, button, src);
        });
        return button;
      });
      skillBar.replaceChildren.apply(skillBar, buttons);
      skillBar.hidden = !buttons.length;
      // Characters with many skills (forms, beasts) get smaller icons so the bar stays a few rows high.
      skillBar.classList.toggle('is-many', buttons.length > 8);
    };
    var feature = function () {
      var api = window.ShinobiSelect;
      var focused = api && api.focused();
      var fighter = focused;
      if (!fighter) {
        var first = $('.squad-portrait', teamList);
        var label = first ? (first.getAttribute('aria-label') || '').replace(/^Remove /, '') : '';
        fighter = roster.find(function (entry) { return entry.name === label; }) || null;
      }
      featuredId = fighter ? fighter.id : null;
      // A full-size render when the character has one (kind "render"), otherwise their portrait.
      var render = fighter && imageFor(fighter, 'render');
      var src = fighter ? render || imageFor(fighter, 'pageborda') || '' : '';
      if (src !== shownImage) {
        shownImage = src;
        if (src) picture.setAttribute('src', src); else picture.removeAttribute('src');
        picture.classList.toggle('uses-featured-render', Boolean(render));
        picture.classList.remove('form-swapping');
        void picture.offsetWidth;
        picture.classList.add('form-swapping');
      }
      picture.alt = fighter ? fighter.name : '';
      stageName.textContent = fighter ? fighter.name : 'Pick a character';
      drawSkills(fighter);
      shell.classList.toggle('has-render', Boolean(render));
    };
    new MutationObserver(feature).observe(fighters, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });

    var shownIds = function () {
      var api = window.ShinobiSelect;
      return api ? api.shown() : [];
    };
    var cardFor = function (id) {
      var fighter = byId[id];
      return fighter ? $$('.fighter', fighters).find(function (card) { return card.getAttribute('aria-label') === fighter.name; }) : null;
    };
    var step = function (dir) {
      var ids = shownIds();
      if (!ids.length || !window.ShinobiSelect) return;
      var pos = ids.indexOf(featuredId);
      var next = ids[(pos + dir + ids.length) % ids.length];
      window.ShinobiSelect.feature(next);
      showTile(cardFor(next));
    };
    $('.as-prev', shell).addEventListener('click', function () { step(-1); });
    $('.as-next', shell).addEventListener('click', function () { step(1); });
    $('.as-skills-btn', shell).addEventListener('click', function () {
      if (window.ShinobiSelect) window.ShinobiSelect.openSkills(featuredId);
    });
    // Double-click / double-tap the stage to add the featured character to the team.
    var lastStageTap = 0;
    var addFeatured = function () { if (featuredId && window.ShinobiSelect) window.ShinobiSelect.add(featuredId); };
    var onSkillControl = function (event) { return Boolean(event.target.closest('.as-skillbar, .as-skill-detail')); };
    stage.addEventListener('dblclick', function (event) { if (!onSkillControl(event)) addFeatured(); });
    stage.addEventListener('pointerup', function (event) {
      if (event.pointerType !== 'touch' || onSkillControl(event)) return;
      var now = Date.now();
      if (now - lastStageTap < 350) { addFeatured(); lastStageTap = 0; } else { lastStageTap = now; }
    });

    /* ------------------------------------------------------------- settings */
    var settingsBody = $('.as-settings-body', shell);
    var volume = $('.ss-volume', selection);
    if (volume) {
      var soundRow = el('div', 'as-set-row as-set-sound');
      soundRow.appendChild(volume);
      settingsBody.appendChild(soundRow);
    }
    var grid = el('div', 'as-set-grid');
    var proxy = function (label, target, extraClass) {
      var button = el('button', 'as-set-btn' + (extraClass ? ' ' + extraClass : ''), label);
      button.type = 'button';
      button.addEventListener('click', function () {
        setPop(null);
        var node = typeof target === 'string' ? $(target) : null;
        if (typeof target === 'function') target();
        else if (node) node.click();
      });
      grid.appendChild(button);
      return button;
    };
    // After this click has finished: app.js closes the filters on any click outside them, this one included.
    proxy('Filters', function () {
      window.setTimeout(function () { $('#tray-filter').click(); rosterPanel.scrollIntoView({ block: 'nearest' }); }, 0);
    });
    proxy('Missions', '#tray-missions');
    proxy('Store', '#unlock-characters');
    proxy('Styles', '#tray-styles');
    proxy('User Interface', function () { if (window.ShinobiUiLayoutSettings) window.ShinobiUiLayoutSettings.open('selection'); });
    proxy('Glossary', function () { if (window.ShinobiGlossary) window.ShinobiGlossary.open(); });
    // Terms: new (Shield, Armor, Exposed, Bypassing...) or classic wording for skill text and classes. Display only.
    if (window.ShinobiTerms) {
      var termsToggle = $('.as-terms-toggle', shell);
      var termsCheckbox = $('input', termsToggle);
      var termsButton = el('button', 'as-set-btn as-set-terms', '');
      termsButton.type = 'button';
      var syncTerms = function () {
        var classic = window.ShinobiTerms.classic();
        termsCheckbox.checked = classic;
        termsButton.textContent = classic ? 'Terms: Classic' : 'Terms: New';
        termsButton.setAttribute('aria-pressed', String(classic));
        termsButton.title = classic ? 'Skills use the old words and classes. Click for the new terms.'
          : 'Skills use Shield, Armor, Exposed and the new classes. Click for the classic terms.';
        renderSkillText();
      };
      termsCheckbox.addEventListener('change', function () {
        window.ShinobiTerms.set(termsCheckbox.checked ? 'classic' : 'new');
      });
      termsButton.addEventListener('click', function () {
        window.ShinobiTerms.set(window.ShinobiTerms.classic() ? 'new' : 'classic');
      });
      window.addEventListener(window.ShinobiTerms.EVENT, syncTerms);
      syncTerms();
      termsToggle.hidden = false;
      grid.appendChild(termsButton);
    }
    proxy('News', function () { window.location.href = '/shinobi-events'; });
    proxy('Local Game', '#start-match');
    proxy('Fullscreen', '#fullscreen-toggle');
    proxy('Log Out', '#logout-button', 'as-set-logout');
    settingsBody.appendChild(grid);
    // The Store button is hidden until the account loads (app.js); follow it.
    var storeSource = $('#unlock-characters');
    var storeProxy = $$('.as-set-btn', grid).find(function (b) { return b.textContent === 'Store'; });
    var syncStore = function () { if (storeProxy && storeSource) storeProxy.hidden = storeSource.hidden; };
    if (storeSource) new MutationObserver(syncStore).observe(storeSource, { attributes: true, attributeFilter: ['hidden'] });
    syncStore();
    var localSource = $('#start-match');
    var localProxy = $$('.as-set-btn', grid).find(function (b) { return b.textContent === 'Local Game'; });
    var syncLocal = function () { if (localProxy && localSource) localProxy.disabled = localSource.disabled; };
    if (localSource) new MutationObserver(syncLocal).observe(localSource, { attributes: true, attributeFilter: ['disabled'] });
    syncLocal();

    /* ------------------------------------------------------------ popovers */
    var pops = { settings: $('.as-settings', shell), games: $('.as-games', shell), menu: $('.as-menu', shell) };
    var popTriggers = {
      settings: $('[data-as-nav="settings"]', shell),
      games: $('[data-as-nav="games"]', shell),
      menu: $('.as-burger', shell),
    };
    var openPop = null;
    var setPop = function (name) {
      openPop = openPop === name ? null : name;
      Object.keys(pops).forEach(function (key) {
        pops[key].hidden = key !== openPop;
        if (popTriggers[key]) {
          popTriggers[key].setAttribute('aria-expanded', String(key === openPop));
          popTriggers[key].classList.toggle('active', key === openPop);
        }
      });
    };
    Object.keys(popTriggers).forEach(function (key) {
      popTriggers[key].addEventListener('click', function (event) {
        event.stopPropagation();
        setPop(key);
      });
    });
    // Phone menu: the four header actions, plus Store and Missions, stacked.
    var menu = pops.menu;
    $$('.as-nav .as-navbtn', shell).forEach(function (navBtn) {
      var item = navBtn.cloneNode(true);
      item.classList.add('as-menu-item');
      item.removeAttribute('aria-expanded');
      var key = navBtn.dataset.asNav;
      if (key !== 'home') {
        item.addEventListener('click', function (event) {
          event.stopPropagation();
          openPop = null;
          if (key === 'rankings') { setPop(null); openRankings(); return; }
          setPop(key);
        });
      }
      menu.appendChild(item);
      if (key === 'rankings') {
        [['store', 'STORE', ICONS.store, '#unlock-characters'], ['missions', 'MISSIONS', ICONS.missions, '#tray-missions'],
          ['news', 'NEWS', ICONS.news, null]].forEach(function (entry) {
          var extra = el('button', 'as-navbtn as-menu-item', entry[2] + '<span>' + entry[1] + '</span>');
          extra.type = 'button';
          extra.dataset.asNav = entry[0];
          extra.addEventListener('click', function (event) {
            event.stopPropagation();
            setPop(null);
            if (!entry[3]) { window.location.href = '/shinobi-events'; return; }
            var target = $(entry[3]);
            if (target) target.click();
          });
          menu.appendChild(extra);
        });
      }
    });
    document.addEventListener('click', function (event) {
      if (!openPop || pops[openPop].contains(event.target)) return;
      setPop(null);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (openPop) setPop(null);
      closeRankings();
    });

    /* ------------------------------------------------------------- rankings */
    var rankModal = el('div', 'as-modal as-rankings', '<div class="as-modal-card" role="dialog" aria-label="Rankings">' +
      '<div class="as-modal-head"><h2 class="as-heading"><span>RANKINGS</span></h2>' +
      '<button type="button" class="as-modal-close" aria-label="Close">&times;</button></div>' +
      '<div class="as-rank-body"><p class="as-rank-msg">Loading&hellip;</p></div></div>');
    rankModal.hidden = true;
    document.body.appendChild(rankModal);
    var board = function (title, players, value) {
      var rows = players.slice(0, 10).map(function (player, i) {
        return '<li><b>' + String(i + 1).padStart(2, '0') + '</b><span>' + escapeHtml(player.username) + '</span><em>' +
          escapeHtml(value(player)) + '</em></li>';
      }).join('');
      return '<section class="as-rank-board"><h3>' + title + '</h3><ol>' + (rows || '<li><span>No players yet</span></li>') + '</ol></section>';
    };
    var openRankings = function () {
      rankModal.hidden = false;
      document.body.classList.add('as-modal-open');
      fetch('/shinobi/catalog/ladder.json', { credentials: 'include' })
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then(function (data) {
          var players = (data && data.players) || [];
          var wins = players.slice().sort(function (a, b) { return ((b.ranked || {}).wins || 0) - ((a.ranked || {}).wins || 0); });
          $('.as-rank-body', rankModal).innerHTML =
            board('Top Player Levels', players, function (p) { return 'Lv ' + (p.level || 1); }) +
            board('Most Wins', wins, function (p) { return (p.ranked || {}).wins || 0; });
        })
        .catch(function () {
          $('.as-rank-body', rankModal).innerHTML = '<p class="as-rank-msg">Rankings could not be loaded. Try again in a moment.</p>';
        });
    };
    var closeRankings = function () {
      rankModal.hidden = true;
      document.body.classList.remove('as-modal-open');
    };
    $('[data-as-nav="rankings"]', shell).addEventListener('click', function (event) {
      event.stopPropagation();
      setPop(null);
      openRankings();
    });
    rankModal.addEventListener('click', function (event) {
      if (event.target === rankModal || event.target.closest('.as-modal-close')) closeRankings();
    });

    /* ------------------------------------------- portrait roster pager */
    // As on Comic and Pokémon Arena: on phones the roster shows one row of 5 at a time (arrows or a sideways swipe
    // flip pages), unless the player picked SHOW ALL.
    var pageCount = $('.as-rpage-count', shell);
    var PER_PAGE = 5;
    var rosterPanel = $('.as-roster', shell);
    var rosterToggle = $('.as-roster-toggle', shell);
    var rosterExpanded = store.get('arenaSelectRosterExpanded') === '1';
    var isPortrait = function () { return root.classList.contains('as-portrait'); };
    var isPaging = function () { return isPortrait() && !rosterExpanded && shell.classList.contains('as-roster-paged'); };
    var liveTiles = function () { return $$('.slot-item', fighters); };
    var rowStep = function () {
      var tile = $('.slot-item', fighters);
      if (!tile) return 0;
      return tile.offsetHeight + (parseFloat(getComputedStyle(fighters).rowGap) || 0);
    };
    var totalPages = function () { return Math.max(1, Math.ceil(liveTiles().length / PER_PAGE)); };
    // Where a page starts, measured from the tiles themselves: multiplying one row's height by the page number
    // drifts by a fraction of a pixel per row, which by the last pages left the row cut in half.
    var pageTop = function (page) {
      var tiles = liveTiles();
      var first = tiles[0];
      var start = tiles[Math.min(page * PER_PAGE, tiles.length - 1)];
      return first && start ? start.offsetTop - first.offsetTop : 0;
    };
    var pageAt = function (top) {
      var best = 0;
      for (var page = 1, total = totalPages(); page < total; page++) {
        if (Math.abs(pageTop(page) - top) < Math.abs(pageTop(best) - top)) best = page;
      }
      return best;
    };
    var shownPage = 0;
    var pagerTarget = null;
    var pagerTargetAt = 0;
    var currentPage = function () {
      if (pagerTarget != null && Date.now() - pagerTargetAt < 450) return pagerTarget;
      return pageAt(rosterBox.scrollTop);
    };
    var syncPager = function () {
      if (!isPaging()) return;
      shownPage = currentPage();
      pageCount.textContent = (shownPage + 1) + ' / ' + totalPages();
    };
    var goPage = function (page, smooth) {
      var total = totalPages();
      page = ((page % total) + total) % total;
      pagerTarget = page;
      pagerTargetAt = Date.now();
      // Wrapping round from the first page to the last (or back) jumps; one page over slides.
      var far = Math.abs(page - shownPage) > 1;
      shownPage = page;
      rosterBox.scrollTo({ top: pageTop(page), behavior: smooth === false || far ? 'auto' : 'smooth' });
      window.setTimeout(syncPager, 320);
      pageCount.textContent = (page + 1) + ' / ' + total;
    };
    $('.as-rpage-prev', shell).addEventListener('click', function () { goPage(currentPage() - 1); });
    $('.as-rpage-next', shell).addEventListener('click', function () { goPage(currentPage() + 1); });
    var swipeX = null;
    var swipeY = null;
    rosterBox.addEventListener('touchstart', function (event) {
      if (!isPaging()) return;
      swipeX = event.touches[0].clientX;
      swipeY = event.touches[0].clientY;
    }, { passive: true });
    rosterBox.addEventListener('touchend', function (event) {
      if (!isPaging() || swipeX == null) return;
      var dx = event.changedTouches[0].clientX - swipeX;
      var dy = event.changedTouches[0].clientY - swipeY;
      swipeX = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) goPage(currentPage() + (dx < 0 ? 1 : -1));
    }, { passive: true });
    rosterBox.addEventListener('scroll', function () { window.clearTimeout(rosterBox._t); rosterBox._t = window.setTimeout(syncPager, 80); });
    var syncRosterToggle = function () {
      rosterPanel.classList.toggle('is-expanded', rosterExpanded);
      rosterToggle.setAttribute('aria-expanded', String(rosterExpanded));
      rosterToggle.querySelector('span').textContent = rosterExpanded ? 'SHOW 5 AT A TIME' : 'SHOW ALL';
    };
    rosterToggle.addEventListener('click', function () {
      rosterExpanded = !rosterExpanded;
      store.set('arenaSelectRosterExpanded', rosterExpanded ? '1' : '0');
      syncRosterToggle();
      if (!rosterExpanded) {
        var pos = liveTiles().indexOf(cardFor(featuredId));
        shownPage = Math.max(0, Math.floor(pos / PER_PAGE));
        rosterBox.scrollTop = pageTop(shownPage);
        rosterPanel.scrollIntoView({ block: 'nearest' });
      }
      lastRowStep = 0;
      window.requestAnimationFrame(fit);
    });
    syncRosterToggle();
    var showTile = function (tile) {
      if (!tile) return;
      var pos = liveTiles().indexOf(tile);
      if (pos < 0) return;
      if (isPaging()) {
        if (Math.floor(pos / PER_PAGE) !== currentPage()) goPage(Math.floor(pos / PER_PAGE));
        return;
      }
      if (rosterBox.scrollHeight > rosterBox.clientHeight + 1) {
        var top = tile.offsetTop - fighters.offsetTop;
        if (top < rosterBox.scrollTop) rosterBox.scrollTop = top - 4;
        else if (top + tile.offsetHeight > rosterBox.scrollTop + rosterBox.clientHeight) {
          rosterBox.scrollTop = top + tile.offsetHeight - rosterBox.clientHeight + 4;
        }
      }
    };

    /* -------------------------------------------------------- match + start */
    var buttons = {
      ranked: $('[data-match-mode="ranked"]', selection),
      quick: $('[data-match-mode="quick"]', selection),
      private: $('[data-match-mode="private"]', selection),
    };
    var mode = store.get('shinobiArenaSelectMatchMode');
    if (!buttons[mode]) mode = 'ranked';
    var options = $$('.as-option', shell);
    var syncOptions = function () {
      options.forEach(function (opt) {
        var on = opt.dataset.asMode === mode;
        opt.classList.toggle('active', on);
        opt.setAttribute('aria-checked', String(on));
      });
    };
    var start = $('.as-start', shell);
    var syncStart = function () {
      var target = buttons[mode];
      var ready = Boolean(target && !target.disabled);
      start.classList.toggle('not-ready', !ready);
      start.setAttribute('aria-disabled', String(!ready));
    };
    options.forEach(function (opt) {
      opt.addEventListener('click', function () {
        mode = opt.dataset.asMode;
        store.set('shinobiArenaSelectMatchMode', mode);
        syncOptions();
        syncStart();
      });
    });
    Object.keys(buttons).forEach(function (key) {
      if (buttons[key]) new MutationObserver(syncStart).observe(buttons[key], { attributes: true, attributeFilter: ['disabled'] });
    });
    syncOptions();
    syncStart();
    start.addEventListener('click', function () {
      var target = buttons[mode];
      if (!target) return;
      if (target.disabled) {
        start.classList.remove('nudge');
        void start.offsetWidth;
        start.classList.add('nudge');
        teamStatus.classList.remove('flash');
        void teamStatus.offsetWidth;
        teamStatus.classList.add('flash');
        return;
      }
      target.click();
    });

    /* ---------------------------------------------------------- fit + scale */
    // Drawn at the same fixed design size as Comic and Pokémon Arena and scaled to the screen.
    var LAND = { w: 1002, h: 970 };
    var PORT = { w: 412 };
    var lastRowStep = 0;
    var sizeRoster = function () {
      var size = rowStep();
      if (!size) return;
      var gap = parseFloat(getComputedStyle(fighters).rowGap) || 0;
      shell.style.setProperty('--as-roster-row-h', (size - gap) + 'px');
      shell.classList.toggle('as-roster-paged', totalPages() > 1);
      if (isPaging()) {
        if (Math.abs(size - lastRowStep) > 0.5) {
          rosterBox.scrollTop = pageTop(Math.min(shownPage, totalPages() - 1));
        }
        syncPager();
      }
      lastRowStep = size;
    };
    function fit() {
      if (selection.hidden) return;
      if (window.visualViewport && window.visualViewport.scale > 1.01) return;
      var vw = window.innerWidth;
      var vh = window.innerHeight;
      var portraitMode = vw < 640 || vw / vh < 0.9;
      root.classList.toggle('as-portrait', portraitMode);
      root.classList.toggle('as-landscape', !portraitMode);
      var scale;
      if (portraitMode) {
        scale = Math.min((vw - 12) / PORT.w, 1.6);
      } else {
        scale = Math.min((vw - 24) / LAND.w, Math.max((vh - 24) / LAND.h, 0.62));
        scale = Math.min(scale, (vw - 24) / LAND.w, 1.5);
      }
      shell.style.setProperty('--as-scale', String(scale));
      sizeRoster();
      var natural = frame.offsetHeight;
      shell.style.height = Math.ceil(natural * scale + (portraitMode ? 12 : 24)) + 'px';
      var scaledW = (portraitMode ? PORT.w : LAND.w) * scale;
      shell.style.setProperty('--as-left', Math.max(0, (vw - scaledW) / 2) + 'px');
      shell.classList.toggle('as-overflowing', natural * scale + 24 > vh);
    }
    window.addEventListener('resize', fit);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
    window.addEventListener('orientationchange', function () { window.setTimeout(fit, 120); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    // Coming back from a battle: the screen was hidden, so measure again.
    new MutationObserver(function () { if (!selection.hidden) window.requestAnimationFrame(fit); })
      .observe(selection, { attributes: true, attributeFilter: ['hidden'] });

    // app.js runs after this file: wait for it, then show the first character (your first team member, or the
    // first character of the roster) and draw.
    var ready = function () {
      if (!window.ShinobiSelect) { window.setTimeout(ready, 30); return; }
      syncPlayer();
      if (!window.ShinobiSelect.focused()) {
        var first = $('.squad-portrait', teamList) ? null : shownIds()[0];
        if (first) window.ShinobiSelect.feature(first);
      }
      dressRoster();
      dressTeam();
      feature();
      fit();
      document.body.classList.add('as-ready');
    };
    ready();
  });
})();
