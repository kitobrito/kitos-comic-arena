'use strict';

/* Fantasy Arena homepage (home.html, served at /fantasy to administrators only), and the frame
 * of the Characters & Skills page (characters.html, which adds characters.js).
 * Fills the news board from the arena's own posts (news.js), the same posts the arena's News window shows,
 * with each featured character's kit laid out like character select shows it. The arena is private, so
 * these posts are not in the site's news feed yet (see publish-news.cjs). */
(function () {
  var ROOT = '/fantasy-arena/';
  var CHARACTERS = '/fantasy/characters';
  var data = window.FFArenaRoster || { roster: [], aether: {} };
  var posts = window.FFArenaNews || [];
  var byId = {};
  data.roster.forEach(function (fighter) { byId[fighter.id] = fighter; });

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function art(src) { return /^(\/|https?:)/.test(src) ? src : ROOT + src; }
  function img(src, alt, className) { var node = el('img', className); node.src = art(src); node.alt = alt || ''; node.loading = 'lazy'; return node; }
  function link(href, text, className) { var node = el('a', className, text); node.href = href; return node; }
  function formatDate(date) {
    return new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  function allSkills(fighter) {
    var extra = [];
    fighter.skills.forEach(function (skill) {
      Object.keys(skill.jack || {}).forEach(function (key) { extra.push(skill.jack[key]); });
      if (skill.swap) extra.push(skill.swap); // Flee's slot also holds Swarm of Bats
      (skill.tools || []).forEach(function (tool) { if (tool.id !== skill.id) extra.push(tool); }); // the Ninja's other tools
    });
    return fighter.skills.concat(extra);
  }

  // One skill as character select shows it: picture, name, description, cost crystals, cooldown and classes.
  function costCrystals(cost) {
    var box = el('span', 'ff-home-cost');
    if (!cost.length) { box.textContent = 'None'; return box; }
    cost.forEach(function (type) {
      var info = data.aether[type] || { name: type, colour: '#999' };
      var crystal = el('i', 'ff-home-crystal ff-home-crystal-' + type);
      crystal.style.setProperty('--crystal', info.colour);
      crystal.title = info.name + ' aether';
      crystal.setAttribute('aria-label', '1 ' + info.name + ' aether');
      box.appendChild(crystal);
    });
    return box;
  }
  // Pickpocket's items: a picture and a few words each, like the arena shows them. {strength} and {wisdom}
  // in the words draw that aether's crystal. Tapping a picture shows the item's full effect underneath.
  function itemsLine(items) {
    var line = el('div', 'ff-home-items');
    var row = el('div', 'ff-home-items-row');
    var detail = el('p', 'ff-home-item-detail');
    detail.setAttribute('aria-live', 'polite');
    var buttons = items.map(function (item) {
      var button = el('button', 'ff-home-item');
      button.type = 'button';
      button.title = item.name + ': ' + item.text;
      button.setAttribute('aria-label', item.name + ': ' + item.text);
      button.setAttribute('aria-pressed', 'false');
      button.appendChild(img(item.icon, '', 'ff-home-item-art'));
      var words = el('small', '');
      // A run of crystals and the words between them ("{strength} or {wisdom}") stays on one line.
      String(item.short).split(/(\{\w+\}(?:[^{}]*\{\w+\})*)/).forEach(function (run) {
        if (!run) return;
        var box = words;
        if (run.charAt(0) === '{') { box = el('span', 'ff-home-nowrap'); words.appendChild(box); }
        run.split(/(\{\w+\})/).forEach(function (part) {
          if (!part) return;
          var type = /^\{(\w+)\}$/.exec(part);
          if (!type) { box.appendChild(document.createTextNode(part)); return; }
          var info = data.aether[type[1]] || { name: type[1], colour: '#999' };
          var crystal = el('i', 'ff-home-crystal ff-home-crystal-' + type[1]);
          crystal.style.setProperty('--crystal', info.colour);
          crystal.setAttribute('aria-label', info.name + ' aether');
          box.appendChild(crystal);
        });
      });
      button.appendChild(words);
      button.addEventListener('click', function () {
        var open = button.getAttribute('aria-pressed') !== 'true';
        buttons.forEach(function (other) { other.setAttribute('aria-pressed', 'false'); });
        button.setAttribute('aria-pressed', String(open));
        detail.textContent = open ? item.name + ': ' + item.text : '';
      });
      row.appendChild(button);
      return button;
    });
    line.appendChild(row);
    line.appendChild(detail);
    return line;
  }
  function skillRow(skill, passive) {
    var row = el('article', 'ff-home-skill');
    // Which skill this is (the Characters & Skills page adds its balance-suggestion button by these).
    if (skill.id) row.dataset.skillId = skill.id;
    row.dataset.skillName = skill.name || '';
    row.appendChild(img(skill.icon, skill.name, 'ff-home-skill-art'));
    var copy = el('div', 'ff-home-skill-copy');
    copy.appendChild(el('h4', '', passive ? 'Passive: ' + skill.name : skill.name));
    copy.appendChild(el('p', '', skill.description));
    if (skill.items && skill.items.length) copy.appendChild(itemsLine(skill.items));
    var meta = el('p', 'ff-home-skill-meta');
    if (passive) meta.appendChild(el('span', '', 'Always on'));
    else {
      var cost = el('span', '', 'Cost: '); cost.appendChild(costCrystals(skill.cost)); meta.appendChild(cost);
      meta.appendChild(el('span', '', 'Cooldown: ' + (skill.cooldown ? skill.cooldown : 'None')));
      var classes = el('span', '', 'Classes: ');
      var info = data.classes || {};
      (skill.classes.length ? skill.classes : ['None']).forEach(function (raw, i) {
        var name = raw === 'Action' ? 'Ongoing' : raw;
        if (i) classes.appendChild(document.createTextNode(', '));
        var tag = el('abbr', '', name);
        tag.title = (info.damage && info.damage[name]) || (info.action && info.action[name]) || (info.tags && info.tags[name]) || '';
        classes.appendChild(tag);
      });
      meta.appendChild(classes);
    }
    copy.appendChild(meta);
    row.appendChild(copy);
    return row;
  }
  // `only`: a list of skill ids (a Rework's news post shows only the skills it changed).
  function kitCard(id, only, includePassive) {
    var fighter = byId[id];
    if (!fighter) return null;
    var card = el('section', 'ff-home-kit');
    card.id = 'ff-kit-' + fighter.id;
    var head = el('div', 'ff-home-kit-head');
    var face = link(CHARACTERS + '?character=' + encodeURIComponent(fighter.id), '', 'ff-home-kit-face');
    face.setAttribute('aria-label', 'View ' + fighter.name + ' in Characters & Skills');
    face.appendChild(img(fighter.portrait, fighter.name));
    head.appendChild(face);
    var copy = el('div');
    copy.appendChild(el('h3', 'ff-home-kit-name', fighter.name));
    // The title under the name: Job for the heroes, Boss for Vampire Lord and Lich (kito, Dec 27).
    copy.appendChild(el('span', 'ff-home-kit-title', fighter.job || 'Job'));
    copy.appendChild(el('p', '', fighter.description));
    // A mission character says how to unlock them.
    if (fighter.mission) copy.appendChild(el('p', 'ff-home-unlock', 'Unlock: ' + fighter.mission.text));
    head.appendChild(copy);
    card.appendChild(head);
    if (fighter.passive && (!only || includePassive)) card.appendChild(skillRow(fighter.passive, true));
    allSkills(fighter).forEach(function (skill) { if (!only || only.indexOf(skill.id) !== -1) card.appendChild(skillRow(skill, false)); });
    return card;
  }

  // A short part of a post: a title and a line or a few points, with a picture or a character's kit.
  function postSection(section) {
    if (section.character) {
      var fighter = byId[section.character];
      var card = kitCard(section.character, section.skills, section.passive);
      if (!card) return null;
      card.classList.add('ff-home-section');
      if (fighter.render) card.insertBefore(img(fighter.render, fighter.name, 'ff-home-kit-render'), card.firstChild);
      // The section's short line takes the place of the character's longer description.
      if (section.text) card.querySelector('.ff-home-kit-head p:not(.ff-home-unlock)').textContent = section.text;
      return card;
    }
    var box = el('section', 'ff-home-section');
    if (section.title) box.appendChild(el('h3', 'ff-home-section-title', section.title));
    if (section.image) box.appendChild(img(section.image.src, section.image.alt, 'ff-home-news-image'));
    if (section.text) box.appendChild(el('p', 'ff-home-section-text', section.text));
    if (section.items) {
      var list = el('ul', 'ff-home-section-list');
      section.items.forEach(function (item) { list.appendChild(el('li', '', item)); });
      box.appendChild(list);
    }
    return box;
  }

  function newsPost(post) {
    var article = el('section', 'news-post ff-home-news-post');
    article.id = 'news-' + post.key;
    article.appendChild(el('h2', 'ff-home-news-title', post.title));
    article.appendChild(el('p', 'byline', '» ' + formatDate(post.date).toUpperCase() + ' BY ARENA TEAM'));
    if (post.image) article.appendChild(img(post.image.src, post.image.alt, 'ff-home-news-image'));
    post.paragraphs.forEach(function (text) {
      article.appendChild(el('p', post.key.startsWith('balance-') ? 'ff-news-balance-copy' : '', text));
    });
    (post.sections || []).forEach(function (section) { var node = postSection(section); if (node) article.appendChild(node); });
    (post.characters || []).forEach(function (id) { var card = kitCard(id); if (card) article.appendChild(card); });
    if (post.link) { var p = el('p'); p.appendChild(link(post.link.href, post.link.text, 'news-link ff-home-news-link')); article.appendChild(p); }
    return article;
  }

  // The news board (homepage only) and the Latest News list (every page in this frame).
  function renderNews() {
    var feed = document.getElementById('news-feed-content');
    var latest = document.getElementById('ff-latest-news');
    var here = feed ? '' : '/fantasy';
    if (!posts.length) {
      if (feed) feed.replaceChildren(el('p', '', 'No Fantasy Arena news yet.'));
      if (latest) latest.replaceChildren(el('li', '', 'No updates yet.'));
      return;
    }
    if (feed) {
      var nodes = [];
      posts.forEach(function (post, index) {
        if (index) nodes.push(el('hr', 'news-post-gap'));
        nodes.push(newsPost(post));
      });
      feed.replaceChildren.apply(feed, nodes);
    }
    if (latest) latest.replaceChildren.apply(latest, posts.slice(0, 5).map(function (post) {
      var item = el('li'); item.appendChild(link(here + '#news-' + post.key, post.title)); return item;
    }));
  }

  // Every character's face, opening them on the Characters & Skills page.
  function renderDrops() {
    var grid = document.getElementById('ff-new-drops');
    if (!grid) return;
    grid.replaceChildren.apply(grid, data.roster.map(function (fighter) {
      var card = link(CHARACTERS + '?character=' + encodeURIComponent(fighter.id), '', 'release-card ff-drop');
      card.dataset.character = fighter.id;
      card.appendChild(img(fighter.portrait, fighter.name, 'release-face'));
      card.appendChild(el('span', 'release-label', fighter.name));
      if (fighter.mission) card.appendChild(el('span', 'ff-drop-mission', 'Mission'));
      return card;
    }));
  }

  // The Ranked ladder (matchmaking.cjs GET /ladder): the top ten by experience, the longest current win streaks and the
  // longest streaks ever, each a numbered row like the other arenas' homepages. Also your own rank under Your Account.
  // The player's avatar wearing their rank hat, as on their battle faces.
  function rankFace(player) {
    var face = el('span', 'ff-ladder-face');
    face.title = (player.rank || 'Adventurer') + ' rank';
    face.appendChild(img(player.avatarUrl || 'art/avatar-player.png', '', 'ff-ladder-avatar'));
    face.appendChild(img('art/rank-hats/' + (player.hat || 'adventurer') + '.png', '', 'ff-ladder-hat'));
    return face;
  }
  function ladderRow(index, player, score) {
    var row = el('div', 'ladder-row ff-ladder-row');
    row.appendChild(el('div', 'ladder-rank', String(index + 1).padStart(2, '0')));
    var body = el('div', 'ff-ladder-body');
    var name = el('div', 'ladder-name');
    name.appendChild(rankFace(player));
    // Every name opens that player's profile (kito, Dec 31).
    name.appendChild(link(profileHref(player.name), player.name, 'ff-player-link'));
    body.appendChild(name);
    body.appendChild(el('div', 'ladder-score', score));
    row.appendChild(body);
    return row;
  }
  function profileHref(name) { return '/fantasy/profile?player=' + encodeURIComponent(name); }
  function guildHref(name) { return '/fantasy/guilds?name=' + encodeURIComponent(name); }
  function fillList(box, players, score, empty) {
    if (!box) return;
    if (!players.length) { box.replaceChildren(el('p', 'group-note', empty)); return; }
    box.replaceChildren.apply(box, players.map(function (player, index) { return ladderRow(index, player, score(player)); }));
  }
  var ladderMe = null;
  function renderLadder() {
    var top = document.getElementById('ff-top-ladder');
    var streaks = document.getElementById('ff-top-streaks');
    var best = document.getElementById('ff-top-best');
    if (!top && !streaks && !best) return Promise.resolve();
    return fetch(ROOT + 'api/ladder', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        ladderMe = d.me || null;
        fillList(top, d.ladder || [], function (player) { return player.rank + ' · Lv ' + player.level; }, 'No Ranked games yet. Win one to top the ladder!');
        fillList(streaks, d.streaks || [], function (player) { return '+' + player.streak + (player.streak === 1 ? ' win' : ' wins') + ' in a row'; }, 'Nobody is on a win streak right now.');
        fillList(best, d.bestStreaks || [], function (player) { return '+' + player.bestStreak + ' best streak'; }, 'No win streaks yet.');
      })
      .catch(function () {
        [top, streaks, best].forEach(function (box) { if (box) box.replaceChildren(el('p', 'group-note', 'The ladder could not be loaded.')); });
      });
  }

  function renderAccount() {
    var box = document.getElementById('ff-account');
    var access = window.FFArenaAdminUnlock || {};
    if (access.admin) document.querySelectorAll('[data-ff-admin]').forEach(function (link) { link.hidden = false; });
    if (!box) return;
    fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var user = d && d.user;
        if (!user) { box.textContent = 'Not signed in.'; return; }
        box.replaceChildren(document.createTextNode('Signed in as '), el('b', '', user.username || 'you'),
          document.createTextNode(access.admin ? ' (administrator).' : ' (Fantasy Arena tester).'));
        // Your rank, level and Ranked record, once the ladder has loaded.
        return ladderReady.then(function () {
          if (!ladderMe) return;
          var games = ladderMe.wins + ladderMe.losses;
          var line = el('p', 'ff-account-rank');
          line.appendChild(rankFace(ladderMe));
          line.appendChild(el('b', '', ladderMe.rank));
          line.appendChild(el('span', '', 'Level ' + ladderMe.level + (ladderMe.position ? ' · Ladder #' + ladderMe.position : '')));
          var record = el('p', 'ff-account-record', 'Ratio ' + ladderMe.wins + '-' + ladderMe.losses +
            (games ? ' (' + Math.round(ladderMe.wins / games * 100) + '%)' : '') + ' · Streak ' + (ladderMe.streak > 0 ? '+' : '') + ladderMe.streak);
          box.after(line, record);
        });
      })
      .catch(function () { box.textContent = 'Signed in.'; });
  }

  renderNews();
  window.FFArenaNewsPosts?.refresh().then(renderNews);
  const composer = document.getElementById('ff-news-composer');
  if (composer && window.FFArenaAdminUnlock?.admin) {
    composer.hidden = false;
    if (location.hash === '#ff-news-composer') composer.open = true;
    const form = composer.querySelector('form');
    const submit = form.querySelector('[type=submit]');
    const status = form.querySelector('[role=status]');
    const review = document.getElementById('ff-news-review');
    const back = document.getElementById('ff-news-back');
    const discard = document.getElementById('ff-news-discard');
    const titleField = form.elements.title;
    const contentField = form.elements.content;
    const posts = window.FFArenaNewsPosts;
    let pending = null;
    let balance = null;
    let manual = { title: '', content: '' };

    function showBalance(draft) {
      balance = draft;
      review.textContent = draft ? 'Reload balance draft' : 'Review balance draft';
      discard.hidden = back.hidden = !draft;
      if (draft) contentField.removeAttribute('maxlength');
      else contentField.maxLength = 6000;
      titleField.value = draft ? draft.title : manual.title;
      contentField.value = draft ? draft.content : manual.content;
      pending = null;
    }

    function setBusy(busy) {
      submit.disabled = review.disabled = back.disabled = discard.disabled = busy;
      titleField.readOnly = contentField.readOnly = busy;
    }

    async function checkBalance(open) {
      if (open) setBusy(true);
      try {
        const draft = await posts.balanceDraft();
        review.hidden = !draft;
        if (!open) return;
        if (!balance) manual = { title: titleField.value, content: contentField.value };
        showBalance(draft);
        status.textContent = draft ? 'Review or edit the changes before publishing.' : 'There is no balance draft to review.';
      } catch (error) {
        if (open) status.textContent = error.message;
      } finally {
        if (open) setBusy(false);
      }
    }

    const openBalance = new URLSearchParams(location.search).has('balanceDraft');
    checkBalance(openBalance);
    review.addEventListener('click', () => {
      if (balance && (titleField.value !== balance.title || contentField.value !== balance.content)
        && !window.confirm('Reload the balance draft and discard your edits to the post text?')) return;
      checkBalance(true);
    });
    back.addEventListener('click', () => {
      if ((titleField.value !== balance.title || contentField.value !== balance.content)
        && !window.confirm('Leave the balance draft and discard your edits to the post text?')) return;
      showBalance(null);
      status.textContent = '';
    });
    discard.addEventListener('click', async () => {
      if (!balance || !window.confirm('Delete this unpublished balance draft? The character changes will stay live.')) return;
      setBusy(true);
      try {
        await posts.balanceDraft(balance);
        showBalance(null);
        review.hidden = true;
        status.textContent = 'Balance draft deleted.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        setBusy(false);
      }
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const title = titleField.value.trim();
      const content = contentField.value.trim();
      if (!balance && (!pending || pending.title !== title || pending.content !== content)) {
        pending = { title, content, request: crypto.randomUUID() };
      }
      const submission = balance
        ? { title, content: content === balance.content.trim() ? undefined : content, balanceKey: balance.key, revision: balance.revision }
        : pending;
      setBusy(true);
      status.textContent = 'Publishing…';
      try {
        await posts.publish(submission);
        renderNews();
        if (!balance) manual = { title: '', content: '' };
        showBalance(null);
        await checkBalance(false);
        status.textContent = 'Published to Fantasy Arena news.';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        setBusy(false);
      }
    });
  }
  // Your buddies, online first (social.cjs GET /buddies), and requests waiting for your answer.
  function renderBuddies() {
    var box = document.getElementById('ff-buddies');
    if (!box) return;
    fetch(ROOT + 'social/buddies', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        var nodes = [];
        if (d.received && d.received.length) {
          var ask = el('p', 'ff-buddy-requests');
          ask.appendChild(document.createTextNode(d.received.length === 1 ? '1 buddy request: ' : d.received.length + ' buddy requests: '));
          d.received.slice(0, 3).forEach(function (request, index) {
            if (index) ask.appendChild(document.createTextNode(', '));
            ask.appendChild(link(profileHref(request.name), request.name, 'ff-player-link'));
          });
          nodes.push(ask);
        }
        (d.buddies || []).slice(0, 12).forEach(function (buddy) {
          var row = el('div', 'ff-buddy-row');
          row.appendChild(rankFace(buddy));
          var text = el('div', 'ff-buddy-text');
          text.appendChild(link(profileHref(buddy.name), buddy.name, 'ff-player-link'));
          text.appendChild(el('span', 'ff-buddy-status' + (buddy.online ? ' is-online' : ''), buddy.inBattle ? 'In battle' : buddy.online ? 'Online' : 'Offline'));
          row.appendChild(text);
          nodes.push(row);
        });
        if (!(d.buddies || []).length) nodes.push(el('p', 'group-note', 'No buddies yet. Open a player\'s profile and press Add buddy.'));
        nodes.push(link('/fantasy/profile#buddies', 'Manage buddies', 'nav-link'));
        box.replaceChildren.apply(box, nodes);
      })
      .catch(function () { box.replaceChildren(el('p', 'group-note', 'Your buddies could not be loaded.')); });
  }
  // The guild ladder's top ten (social.cjs GET /guilds), and your own guild.
  function renderGuilds() {
    var box = document.getElementById('ff-top-guilds');
    if (!box) return;
    fetch(ROOT + 'social/guilds', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
      .then(function (d) {
        var guilds = (d.guilds || []).slice(0, 10);
        var nodes = guilds.map(function (guild, index) {
          var row = el('div', 'ladder-row ff-ladder-row');
          row.appendChild(el('div', 'ladder-rank', String(index + 1).padStart(2, '0')));
          var body = el('div', 'ff-ladder-body');
          var name = el('div', 'ladder-name');
          name.appendChild(link(guildHref(guild.name), (guild.abbreviation ? '[' + guild.abbreviation + '] ' : '') + guild.name, 'ff-player-link'));
          body.appendChild(name);
          body.appendChild(el('div', 'ladder-score', 'Lv ' + guild.level + ' · ' + guild.members + (guild.members === 1 ? ' member' : ' members')));
          row.appendChild(body);
          return row;
        });
        if (!nodes.length) nodes.push(el('p', 'group-note', 'No guilds yet. Start the first one!'));
        nodes.push(link('/fantasy/guilds', d.mine ? 'Your guild: ' + d.mine.name : 'Find or start a guild', 'nav-link'));
        box.replaceChildren.apply(box, nodes);
      })
      .catch(function () { box.replaceChildren(el('p', 'group-note', 'The guild ladder could not be loaded.')); });
  }

  renderDrops();
  var ladderReady = renderLadder();
  renderAccount();
  renderBuddies();
  renderGuilds();
  // The Characters & Skills page (characters.js) draws kits the same way, and redraws New Drops after an edit.
  window.FFHome = { kitCard: kitCard, skillRow: skillRow, costCrystals: costCrystals, allSkills: allSkills, art: art,
    renderDrops: renderDrops, ROOT: ROOT, CHARACTERS: CHARACTERS };
}());
