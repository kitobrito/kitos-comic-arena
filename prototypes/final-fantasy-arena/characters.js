'use strict';

/* Fantasy Arena Characters & Skills page (characters.html, served at /fantasy/characters to
 * administrators and invited testers), and its administrator-only character editor.
 *
 * The page: every character's face; pick one to see their story, unlock, passive and every skill with its aether
 * cost, cooldown and classes, drawn like the homepage draws a kit (home.js). ?character=<id> opens one.
 *
 * The editor (Edit on an open character): pictures, names, descriptions, aether costs, cooldowns, classes and the
 * numbers the battle engine reads (damage, healing, turns and so on). Save sends the whole form to editor.cjs,
 * which keeps what differs from roster.js; character-edits.js lays it on the characters for everyone, for new
 * battles too, without a deploy. Changing a number also changes it in the description when the description says
 * that number once, so the text keeps up with the game.
 */
(function () {
  var H = window.FFHome;
  var T = window.FFArenaEdits;
  var data = window.FFArenaRoster || { roster: [], aether: {} };
  var box = document.getElementById('ff-chars');
  if (!H || !box) return;
  var ROOT = H.ROOT;
  var COST_TYPES = ['strength', 'intelligence', 'vitality', 'wisdom', 'random'];
  var params = new URLSearchParams(location.search);
  var state = { filter: 'all', query: '', selected: null, editing: false };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function img(src, alt, className) { var node = el('img', className); node.src = H.art(src); node.alt = alt || ''; return node; }
  function button(text, className) { var node = el('button', 'ff-chars-button' + (className ? ' ' + className : ''), text); node.type = 'button'; return node; }
  function byId(id) { return data.roster.find(function (fighter) { return fighter.id === id; }) || null; }
  function editOf(id) { return T ? (T.edits().find(function (edit) { return edit.id === id; }) || null) : null; }
  function isStarter(fighter) { return !fighter.mission; }
  // Mission characters switched on for administrators (kito, Dec 26): admins can play them without the mission.
  // Testers have a switch of their own (kito, Dec 29): every mission character starts on for them.
  var adminUnlock = window.FFArenaAdminUnlock || { admin: false, ids: [] };
  function adminUnlocked(id) { return (adminUnlock.ids || []).indexOf(id) !== -1; }
  function testerUnlocked(id) { return (adminUnlock.testerIds || []).indexOf(id) !== -1; }
  function href(id) { return H.CHARACTERS + (id ? '?character=' + encodeURIComponent(id) : ''); }

  // ---- The page.
  var tools = el('div', 'ff-chars-tools');
  var filters = [['all', 'All'], ['starter', 'Starters'], ['mission', 'Missions']].map(function (entry) {
    var b = button(entry[1], 'ff-chars-filter');
    b.setAttribute('aria-pressed', String(entry[0] === state.filter));
    b.addEventListener('click', function () {
      state.filter = entry[0];
      filters.forEach(function (other) { other.setAttribute('aria-pressed', String(other === b)); });
      drawGrid();
    });
    tools.appendChild(b);
    return b;
  });
  var search = el('input', 'ff-chars-search');
  search.type = 'search'; search.placeholder = 'Search characters or skills…'; search.setAttribute('aria-label', 'Search characters or skills');
  search.addEventListener('input', function () { state.query = search.value.trim().toLowerCase(); drawGrid(); });
  tools.appendChild(search);
  var reviewDraft = button('Review balance news draft');
  reviewDraft.hidden = true;
  tools.appendChild(reviewDraft);
  var draftDialog = document.getElementById('ff-character-draft');
  var draftComposer;
  if (adminUnlock.admin && draftDialog && window.FFArenaNewsPosts) {
    draftComposer = window.FFArenaNewsPosts.mountComposer(draftDialog, {
      balanceOnly: true,
      onDraft: function (draft) { reviewDraft.hidden = !draft; },
    });
    reviewDraft.addEventListener('click', openBalanceDraft);
    draftDialog.querySelector('[data-draft-close]').addEventListener('click', function () { draftDialog.close(); });
    draftComposer.checkBalance(false);
  }

  function openBalanceDraft() {
    if (!draftComposer) {
      location.href = '/fantasy?balanceDraft=1#ff-news-composer';
      return;
    }
    if (!draftDialog.open) draftDialog.showModal();
    draftComposer.checkBalance(true);
  }

  var count = el('p', 'ff-chars-count'); count.setAttribute('role', 'status');
  var grid = el('div', 'ff-chars-grid');
  var detail = el('section', 'ff-chars-detail'); detail.hidden = true;
  box.replaceChildren(tools, count, grid, detail);

  function matches(fighter) {
    if (state.filter === 'starter' && !isStarter(fighter)) return false;
    if (state.filter === 'mission' && isStarter(fighter)) return false;
    if (!state.query) return true;
    var words = [fighter.name, fighter.job, fighter.passive && fighter.passive.name].concat(H.allSkills(fighter).map(function (skill) {
      return skill.name + ' ' + (skill.classes || []).join(' ');
    }));
    return words.join(' ').toLowerCase().indexOf(state.query) !== -1;
  }
  function drawGrid() {
    var shown = data.roster.filter(matches);
    count.textContent = shown.length + ' of ' + data.roster.length + ' characters';
    grid.replaceChildren.apply(grid, shown.map(function (fighter) {
      var card = el('a', 'ff-chars-card');
      card.href = href(fighter.id);
      card.dataset.character = fighter.id;
      card.classList.toggle('active', state.selected === fighter.id);
      card.appendChild(img(fighter.portrait, '', 'ff-chars-face'));
      card.appendChild(el('span', 'ff-chars-name', fighter.name));
      card.appendChild(el('span', 'ff-chars-title', fighter.job || 'Job'));
      if (fighter.mission) card.appendChild(el('span', 'ff-chars-tag', 'Mission'));
      if (fighter.mission && adminUnlock.admin && adminUnlocked(fighter.id)) card.appendChild(el('span', 'ff-chars-tag ff-chars-tag-admin', 'Admin'));
      if (fighter.mission && adminUnlock.admin && testerUnlocked(fighter.id)) card.appendChild(el('span', 'ff-chars-tag ff-chars-tag-tester' + (adminUnlocked(fighter.id) ? '' : ' is-alone'), 'Tester'));
      if (editOf(fighter.id)) card.appendChild(el('span', 'ff-chars-tag ff-chars-tag-edited', 'Edited'));
      card.addEventListener('click', function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        if (state.editing && !leaveEditor()) return;
        open(fighter.id, true);
      });
      return card;
    }));
  }

  // What each class on this character's skills means, so phones (which can't hover) can read it too.
  function classKey(fighter) {
    var info = data.classes || {};
    var used = [];
    H.allSkills(fighter).forEach(function (skill) {
      [skill].concat(Object.keys(skill.modes || {}).map(function (key) { return skill.modes[key]; })).forEach(function (version) {
        (version.classes || []).forEach(function (raw) {
          var name = raw === 'Action' ? 'Ongoing' : raw;
          if (used.indexOf(name) === -1) used.push(name);
        });
      });
    });
    var order = Object.keys(info.damage || {}).concat(Object.keys(info.action || {}), Object.keys(info.tags || {}));
    used.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    var box = el('section', 'ff-chars-classes');
    box.appendChild(el('h3', '', 'What the classes mean'));
    var list = el('dl', '');
    used.forEach(function (name) {
      var text = (info.damage && info.damage[name]) || (info.action && info.action[name]) || (info.tags && info.tags[name]);
      if (!text) return;
      list.append(el('dt', '', name), el('dd', '', text));
    });
    box.appendChild(list);
    return box;
  }

  function open(id, scroll) {
    var fighter = byId(id);
    if (!fighter) return;
    state.selected = id;
    state.editing = false;
    history.replaceState(null, '', href(id));
    grid.querySelectorAll('.ff-chars-card').forEach(function (card) { card.classList.toggle('active', card.dataset.character === id); });
    detail.hidden = false;
    var card = H.kitCard(id);
    if (fighter.render) card.insertBefore(img(fighter.render, fighter.name, 'ff-home-kit-render'), card.firstChild);
    // Each skill (and the passive) gets the balance-suggestion button in its corner (/scripts/skill-suggest.js).
    if (window.SkillSuggest) card.querySelectorAll('.ff-home-skill').forEach(function (row) {
      window.SkillSuggest.mark(row, { arena: 'fantasy', character: fighter.id, characterName: fighter.name,
        skill: row.dataset.skillId || '', skillName: row.dataset.skillName || '' });
    });
    var head = card.querySelector('.ff-home-kit-head > div');
    head.appendChild(el('p', 'ff-chars-meta', fighter.mission
      ? (fighter.mission.encounter ? 'Unlock by defeating Astos in The Dark Elf trial' : adminUnlock.tester && testerUnlocked(fighter.id) ? 'Available with tester access' : 'Unlock by mission or with points') : 'Available from the start'));
    if (fighter.mission && !fighter.mission.encounter) {
      var missions = window.FFArenaMissions;
      head.appendChild(el('p', 'ff-chars-meta', 'Level ' + missions.requiredLevel(fighter.mission) +
        ' required · ' + missions.unlockPrice(fighter.mission) + ' Character Unlock Points'));
    }
    var bar = el('div', 'ff-chars-bar');
    if (adminUnlock.admin) {
      var makerUrl = '/fantasy/maker?rework=' + encodeURIComponent(id);
      var edit;
      if (fighter.made || fighter.reworked) {
        edit = el('a', 'ff-chars-button ff-chars-primary', 'Edit this character');
        edit.href = makerUrl;
        bar.appendChild(el('span', 'ff-chars-note', 'Opens this character in the Character Maker for a rework.'));
      } else {
        edit = button('Edit this character', 'ff-chars-primary');
        edit.addEventListener('click', function () { openEditor(id); });
        if (!T) { edit.disabled = true; bar.appendChild(el('span', 'ff-chars-note', 'The editor could not load. Refresh the page to try again.')); }
        var maker = el('a', 'ff-chars-button', 'Rework in the maker');
        maker.href = makerUrl;
        bar.appendChild(maker);
      }
      bar.prepend(edit);
    }
    // Admins: the arena's balance suggestions, with how many are new.
    if (adminUnlock.admin && window.SkillSuggest) bar.appendChild(window.SkillSuggest.inboxLink('fantasy'));
    var close = button('Close');
    close.addEventListener('click', function () { detail.hidden = true; state.selected = null; history.replaceState(null, '', href()); drawGrid(); });
    bar.prepend(close);
    if (adminUnlock.admin && editOf(id)) bar.appendChild(el('span', 'ff-chars-note', 'Edited on this page: some of this differs from the code.'));
    detail.replaceChildren.apply(detail, [bar, adminUnlock.admin && fighter.mission && !fighter.mission.encounter ? adminSwitch(fighter) : null, card, classKey(fighter)].filter(Boolean));
    if (scroll) detail.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ---- The unlock switches: Unlocked for admins and Unlocked for testers. On, that group can play this mission
  // character without doing the mission; everyone else still needs it. Saved straight away (editor.cjs, PUT
  // unlocks/<id> and tester-unlocks/<id>).
  function adminSwitch(fighter) {
    var box = el('section', 'ff-chars-admin');
    box.append.apply(box, unlockSwitch(fighter, 'admins').concat(unlockSwitch(fighter, 'testers')));
    return box;
  }
  function unlockSwitch(fighter, group) {
    var testers = group === 'testers';
    var isOn = function () { return testers ? testerUnlocked(fighter.id) : adminUnlocked(fighter.id); };
    var label = el('label', 'ff-chars-switch');
    var check = el('input');
    check.type = 'checkbox';
    check.checked = isOn();
    check.setAttribute('role', 'switch');
    var text = el('span', 'ff-chars-switch-text');
    var hint = el('small', 'ff-chars-switch-hint');
    var note = el('small', 'ff-ed-hint');
    note.setAttribute('role', 'status');
    var name = testers ? 'Testers' : 'Admins';
    function show() {
      text.textContent = 'Unlocked for ' + group + ': ' + (check.checked ? 'On' : 'Off');
      hint.textContent = check.checked
        ? name + ' can play ' + fighter.name + ' without doing the mission.'
        : name + ' need to finish the mission to play ' + fighter.name + '.';
    }
    check.addEventListener('change', function () {
      var on = check.checked;
      check.disabled = true;
      show();
      message(note, 'Saving…');
      request('PUT', (testers ? 'tester-unlocks/' : 'unlocks/') + encodeURIComponent(fighter.id), { on: on }).then(function (json) {
        adminUnlock = { ...adminUnlock, ids: json.adminUnlocks || [], testerIds: json.testerUnlocks || [] };
        window.FFArenaAdminUnlock = adminUnlock;
        message(note, on ? 'Saved. ' + name + ' can pick ' + fighter.name + ' in the arena now.' : 'Saved. ' + fighter.name + ' is locked behind the mission for ' + group + ' now.');
        drawGrid();
      }).catch(function (error) {
        check.checked = !on;
        show();
        message(note, error.message, true);
      }).then(function () { check.disabled = false; });
    });
    show();
    label.append(check, el('span', 'ff-chars-switch-track'), text);
    return [label, hint, note];
  }

  // ---- The editor.
  var dirty = false;
  function leaveEditor() {
    if (dirty && !window.confirm('Leave without saving your changes?')) return false;
    dirty = false;
    return true;
  }
  window.addEventListener('beforeunload', function (event) { if (state.editing && dirty) { event.preventDefault(); event.returnValue = ''; } });

  function field(labelText, control, hint) {
    var wrap = el('label', 'ff-ed-field');
    if (!control.hasAttribute('aria-label')) control.setAttribute('aria-label', labelText);
    wrap.appendChild(el('span', 'ff-ed-label', labelText));
    wrap.appendChild(control);
    if (hint) wrap.appendChild(el('small', 'ff-ed-hint', hint));
    return wrap;
  }
  function input(value, type) { var node = el('input', 'ff-ed-input'); node.type = type || 'text'; node.value = value == null ? '' : value; return node; }
  function area(value, rows) {
    var node = el('textarea', 'ff-ed-input ff-ed-area');
    node.value = value || '';
    node.rows = Math.min(12, Math.max(rows || 3, Math.ceil(node.value.length / 55) + 1));
    return node;
  }
  function message(node, text, bad) { node.textContent = text; node.classList.toggle('is-bad', Boolean(bad)); }
  function request(method, path, body, type) {
    return fetch(ROOT + 'editor/' + path, {
      method: method, credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': type || 'application/json' },
      body: body === undefined ? undefined : (type ? body : JSON.stringify(body)),
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (json) {
        if (!response.ok) throw new Error(json.error || 'That did not work (' + response.status + '). Please try again.');
        return json;
      });
    });
  }

  // A face made pixel from a smooth picture (kito, Dec 29): the middle square, averaged down to 36 by 36 cells and drawn
  // at 144 pixels, like the faces in the game's files. Resolves to a PNG file, or null if the browser can't draw it.
  var PIXEL_CELLS = 36, PIXEL_SIZE = 144;
  function pixelCopy(file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var picture = new Image();
      picture.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      picture.onload = function () {
        try {
          var w = picture.naturalWidth, h = picture.naturalHeight, side = Math.min(w, h);
          // Halve in steps so every cell is the average of the picture under it, not one sampled pixel.
          var step = document.createElement('canvas');
          step.width = step.height = side;
          var ctx = step.getContext('2d');
          ctx.drawImage(picture, (w - side) / 2, (h - side) / 2, side, side, 0, 0, side, side);
          var size = side;
          while (size / 2 >= PIXEL_CELLS) {
            var half = document.createElement('canvas');
            half.width = half.height = Math.floor(size / 2);
            var hctx = half.getContext('2d');
            hctx.imageSmoothingEnabled = true; hctx.imageSmoothingQuality = 'high';
            hctx.drawImage(step, 0, 0, size, size, 0, 0, half.width, half.height);
            step = half; size = half.width;
          }
          var cells = document.createElement('canvas');
          cells.width = cells.height = PIXEL_CELLS;
          var cctx = cells.getContext('2d');
          cctx.imageSmoothingEnabled = true; cctx.imageSmoothingQuality = 'high';
          cctx.drawImage(step, 0, 0, size, size, 0, 0, PIXEL_CELLS, PIXEL_CELLS);
          var out = document.createElement('canvas');
          out.width = out.height = PIXEL_SIZE;
          var octx = out.getContext('2d');
          octx.imageSmoothingEnabled = false;
          octx.fillStyle = '#000'; octx.fillRect(0, 0, PIXEL_SIZE, PIXEL_SIZE);
          octx.drawImage(cells, 0, 0, PIXEL_SIZE, PIXEL_SIZE);
          URL.revokeObjectURL(url);
          out.toBlob(function (blob) { resolve(blob); }, 'image/png');
        } catch (error) { URL.revokeObjectURL(url); resolve(null); }
      };
      picture.src = url;
    });
  }

  // A picture with Change (upload) and Use the original. The chosen path is kept on the returned node.
  // With `smooth` (the face), an upload is taken as the smooth picture and its pixel copy is made here: the pixel copy
  // is the value, and the uploaded picture is kept on wrap.smooth for the Smooth art setting.
  function pictureField(labelText, current, base, pixel, smooth) {
    var wrap = el('div', 'ff-ed-picture');
    wrap.value = current;
    if (smooth) wrap.smooth = smooth.current || null;
    var preview = img(current, labelText, 'ff-ed-preview' + (pixel ? ' is-pixel' : ''));
    var smoothPreview = smooth ? img(smooth.current || current, labelText + ' (Smooth)', 'ff-ed-preview ff-ed-preview-smooth') : null;
    var pixelCaption = smooth ? el('small', 'ff-ed-preview-caption', 'Pixel') : null;
    var smoothCell = null;
    var side = el('div', 'ff-ed-picture-side');
    side.appendChild(el('span', 'ff-ed-label', labelText));
    var file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif'; file.className = 'ff-ed-file';
    var change = button('Change picture');
    var reset = button('Use the first picture');
    reset.title = 'Go back to the picture this character was first made with.';
    var note = el('small', 'ff-ed-hint');
    function show() {
      preview.src = H.art(wrap.value);
      reset.hidden = wrap.value === base;
      if (smoothPreview) {
        smoothCell.hidden = !wrap.smooth;
        pixelCaption.hidden = !wrap.smooth;
        if (wrap.smooth) smoothPreview.src = H.art(wrap.smooth);
      }
    }
    change.addEventListener('click', function () { file.click(); });
    reset.addEventListener('click', function () { wrap.value = base; if (smooth) wrap.smooth = smooth.base || null; dirty = true; show(); message(note, ''); });
    file.addEventListener('change', function () {
      var picked = file.files && file.files[0];
      file.value = '';
      if (!picked) return;
      if (picked.size > 4 * 1024 * 1024) { message(note, 'Pictures can be up to 4 MB.', true); return; }
      message(note, 'Uploading…');
      change.disabled = true;
      var upload = request('POST', 'art', picked, picked.type || 'application/octet-stream');
      (smooth ? upload.then(function (json) {
        return pixelCopy(picked).then(function (blob) {
          if (!blob) throw new Error('The pixel copy could not be made from that picture. Please try a PNG or JPG.');
          message(note, 'Making the pixel copy…');
          return request('POST', 'art', blob, 'image/png').then(function (made) { return { path: made.path, smooth: json.path }; });
        });
      }) : upload).then(function (json) {
        wrap.value = json.path;
        if (smooth) wrap.smooth = json.smooth;
        dirty = true; show();
        message(note, smooth ? 'Uploaded, and its Pixel copy is made. Save to use them.' : 'Uploaded. Save to use it.');
      }).catch(function (error) { message(note, error.message, true); })
        .then(function () { change.disabled = false; });
    });
    var row = el('div', 'ff-ed-picture-buttons');
    row.append(change, reset);
    side.append(row, note, file);
    if (smoothPreview) {
      var both = el('div', 'ff-ed-preview-pair');
      var pixelCell = el('div', 'ff-ed-preview-cell');
      pixelCell.append(preview, pixelCaption);
      smoothCell = el('div', 'ff-ed-preview-cell');
      smoothCell.append(smoothPreview, el('small', 'ff-ed-preview-caption', 'Smooth'));
      both.append(pixelCell, smoothCell);
      wrap.append(both, side);
    } else wrap.append(preview, side);
    show();
    return wrap;
  }

  // Aether: how many of each colour. Kept in the order the skill already lists them, so an unchanged cost stays the same.
  function costField(current) {
    var wrap = el('div', 'ff-ed-cost');
    wrap.appendChild(el('span', 'ff-ed-label', 'Aether cost'));
    var row = el('div', 'ff-ed-cost-row');
    var counts = {};
    COST_TYPES.forEach(function (type) {
      var info = data.aether[type] || { name: type, colour: '#999' };
      var label = el('label', 'ff-ed-crystal-count');
      var crystal = el('i', 'ff-home-crystal ff-home-crystal-' + type);
      crystal.style.setProperty('--crystal', info.colour);
      var count = input(current.filter(function (entry) { return entry === type; }).length, 'number');
      count.min = 0; count.max = 6; count.setAttribute('aria-label', info.name + ' aether');
      counts[type] = count;
      label.append(crystal, el('span', '', info.name), count);
      row.appendChild(label);
    });
    wrap.appendChild(row);
    wrap.read = function () {
      var order = [];
      current.concat(COST_TYPES).forEach(function (type) { if (order.indexOf(type) === -1) order.push(type); });
      var cost = [];
      order.forEach(function (type) {
        var n = Math.max(0, Math.min(6, Math.round(Number(counts[type].value) || 0)));
        for (var i = 0; i < n; i++) cost.push(type);
      });
      return cost.slice(0, 6);
    };
    return wrap;
  }

  // Changing a number also changes it in the description, when the description says that number exactly once.
  function syncDescription(textarea, before, after, note) {
    if (!textarea || before === after) return;
    var pattern = new RegExp('(^|[^0-9.])' + String(before).replace('.', '\\.') + '(?![0-9])', 'g');
    var found = textarea.value.match(pattern) || [];
    if (found.length === 1) {
      textarea.value = textarea.value.replace(pattern, function (all, lead) { return lead + after; });
      message(note, 'Changed in the description too.');
    } else if (found.length > 1) {
      message(note, 'The description says ' + before + ' more than once: check it says what you mean.');
    } else message(note, '');
  }
  function numbersField(list, currentOf, textarea, heading) {
    var wrap = el('div', 'ff-ed-numbers');
    if (!list.length) return { node: wrap, read: function () { return {}; } };
    if (heading) wrap.appendChild(el('span', 'ff-ed-label', heading));
    var inputs = list.map(function (entry) {
      var scale = entry.fraction ? 100 : 1;
      var value = currentOf(entry.path);
      var node = input(Math.round(value * scale), 'number');
      node.min = 0; node.max = entry.fraction ? 100 : 999;
      node.dataset.prev = node.value;
      var hint = el('small', 'ff-ed-hint');
      var row = el('label', 'ff-ed-number');
      row.append(el('span', '', entry.label + (entry.fraction ? ' (%)' : '')), node);
      var base = Math.round(entry.value * scale);
      if (Number(node.value) !== base) row.appendChild(el('small', 'ff-ed-was', 'Original value: ' + base));
      row.appendChild(hint);
      node.addEventListener('change', function () {
        dirty = true;
        syncDescription(textarea, node.dataset.prev, node.value, hint);
        node.dataset.prev = node.value;
      });
      wrap.appendChild(row);
      return { entry: entry, node: node, scale: scale };
    });
    return {
      node: wrap,
      read: function () {
        var out = {};
        inputs.forEach(function (item) { if (item.node.value !== '') out[item.entry.path] = Number(item.node.value) / item.scale; });
        return out;
      },
    };
  }

  // Kito's three tiers of classes: one damage class, one action type and any tags, each with its short explanation.
  var CLASSES = data.classes || { damage: {}, action: {}, tags: {} };
  function classField(current) {
    var now = (current || []).map(function (name) { return name === 'Action' ? 'Ongoing' : name; });
    var wrap = el('div', 'ff-ed-classes');
    wrap.appendChild(el('span', 'ff-ed-label', 'Classes'));
    function choose(label, tier, fallback) {
      var names = Object.keys(CLASSES[tier]);
      var select = el('select', 'ff-ed-input');
      var current = names.find(function (name) { return now.indexOf(name) !== -1; });
      if (!current && now.length) { var none = el('option', '', 'None'); none.value = ''; select.appendChild(none); }
      names.forEach(function (name) { var option = el('option', '', name); option.value = name; select.appendChild(option); });
      select.value = current || (now.length ? '' : fallback);
      var hint = el('small', 'ff-ed-hint', CLASSES[tier][select.value] || '');
      select.addEventListener('change', function () { dirty = true; hint.textContent = CLASSES[tier][select.value] || ''; });
      var row = el('label', 'ff-ed-class');
      row.append(el('span', '', label), select, hint);
      wrap.appendChild(row);
      return select;
    }
    var damage = choose('Damage class', 'damage', 'Tactical');
    var action = choose('Action type', 'action', 'Instant');
    var tags = el('div', 'ff-ed-tags');
    var boxes = Object.keys(CLASSES.tags).map(function (name) {
      var box = el('input'); box.type = 'checkbox'; box.checked = now.indexOf(name) !== -1;
      box.addEventListener('change', function () { dirty = true; });
      var row = el('label', 'ff-ed-tag');
      row.append(box, el('b', '', name), el('small', 'ff-ed-hint', CLASSES.tags[name]));
      tags.appendChild(row);
      return { name: name, box: box };
    });
    wrap.appendChild(tags);
    return {
      node: wrap,
      read: function () {
        return [damage.value, action.value].concat(boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.name; }));
      },
    };
  }

  function pickField(options, current) {
    var node = el('select', 'ff-ed-input');
    options.forEach(function (entry) {
      var option = el('option', '', entry.name);
      option.value = entry.id;
      node.appendChild(option);
    });
    node.value = current;
    return node;
  }

  function effectParam(C, param) {
    var node;
    if (param.kind === 'bool') {
      node = input('', 'checkbox');
      return { node: field(param.label, node), value: function () { return node.checked; } };
    }
    if (param.kind === 'select' || param.kind === 'status') {
      var options = param.kind === 'select'
        ? param.options.map(function (option) { return { id: option.value, name: option.name }; })
        : [{ id: '', name: 'None' }].concat(C.STATUS_KINDS);
      node = pickField(options, options[0].id);
    } else if (param.kind === 'classes' || param.kind === 'aethers') {
      var choices = param.kind === 'classes' ? C.DAMAGE_CLASSES : C.AETHER;
      node = pickField(choices.map(function (key) { return { id: key, name: key }; }), '');
      node.multiple = true;
      node.size = choices.length;
      return { node: field(param.label, node), value: function () {
        return Array.from(node.selectedOptions, function (option) { return option.value; });
      } };
    } else if (param.kind === 'text') {
      node = input('');
      node.maxLength = param.max || 30;
    } else {
      node = input(param.optional ? '' : (param.default ?? param.min ?? 0), 'number');
      node.min = param.min ?? 0;
      node.max = param.max ?? 100;
    }
    return { node: field(param.label, node), value: function () { return node.value; } };
  }

  function effectEditors(fighter, skill, base, description) {
    var C = window.FFArenaMaker;
    var node = el('div', 'ff-ed-effects');
    node.append(el('h3', 'ff-ed-heading', 'Effects'), el('p', 'ff-ed-hint', 'Each effect does one thing. For example, deal damage to the selected enemy, then heal the user.'));
    var baseNumbers = T.numbers(fighter, base);
    var typeOptions = Object.entries(C.EFFECTS).map(function ([id, spec]) { return { id: id, name: spec.name }; });
    var saved = editOf(fighter.id)?.skills?.[base.id]?.addedEffects || {};
    var rows = [];
    var added = {};

    function row(container, label, current, slot) {
      var options = typeOptions.slice();
      [slot?.effect.type, current.type].filter(Boolean).forEach(function (id) {
        if (!options.some(function (entry) { return entry.id === id; })) options.push({ id: id, name: id });
      });
      var type = pickField(options, current.type);
      window.FFArenaEditorUI.groupEffects(type);
      var recipient = pickField(C.RECIPIENTS, current.on || 'target');
      var panel = el('fieldset', 'ff-ed-effect');
      var params = el('div', 'ff-ed-effect-fields');
      var conditions = el('div', 'ff-ed-effect-fields');
      var advanced = window.FFArenaEditorUI.optional('Conditions for this effect', conditions);
      var hint = el('small', 'ff-ed-hint');
      var recipientHint = el('small', 'ff-ed-hint');
      var baseControls = slot && numbersField(baseNumbers.filter(function (entry) { return entry.path.startsWith(slot.path + '.'); }), function (path) {
        return T.get(skill, path) ?? T.get(base, path);
      }, description);
      var controls = [];
      var draftByType = new Map([[current.type, current]]);

      function usesBase() { return Boolean(slot && type.value === slot.effect.type); }
      function drawParams() {
        var spec = C.EFFECTS[type.value];
        hint.textContent = spec?.text || 'This is a built-in effect.';
        advanced.hidden = usesBase();
        if (usesBase()) {
          params.replaceChildren(baseControls.node);
          controls = [];
          return;
        }
        var initial = draftByType.get(type.value) || {};
        controls = [...(spec?.params || []), ...C.CONDITIONS].map(function (param) {
          var control = effectParam(C, param);
          control.key = param.key;
          var input = control.node.querySelector('input,select');
          var value = initial[param.key];
          if (input.type === 'checkbox') input.checked = Boolean(value);
          else if (input.multiple && Array.isArray(value)) Array.from(input.options).forEach(function (option) { option.selected = value.includes(option.value); });
          else if (value != null) input.value = param.kind === 'percent' && !draftByType.has(type.value + ':raw') ? Math.round(value * 100) : value;
          return control;
        });
        var conditionKeys = new Set(C.CONDITIONS.map(function (param) { return param.key; }));
        params.replaceChildren(...controls.filter(function (control) { return !conditionKeys.has(control.key); }).map(function (control) { return control.node; }));
        conditions.replaceChildren(...controls.filter(function (control) { return conditionKeys.has(control.key); }).map(function (control) { return control.node; }));
      }
      function showRecipient() { recipientHint.textContent = C.RECIPIENTS.find(function (r) { return r.id === recipient.value; })?.text || ''; }
      recipient.addEventListener('change', showRecipient);
      showRecipient();
      var previousType = type.value;
      type.addEventListener('change', function () {
        if (controls.length) {
          var values = Object.assign({}, draftByType.get(previousType));
          controls.forEach(function (control) { values[control.key] = control.value(); });
          draftByType.set(previousType, values);
          draftByType.set(previousType + ':raw', true);
        }
        previousType = type.value;
        drawParams();
        dirty = true;
      });
      panel.addEventListener('input', function () { dirty = true; });
      var selectors = el('div', 'ff-ed-row');
      selectors.append(field('Effect type', type), field('Who gets this effect', recipient));
      panel.append(el('legend', '', label), selectors, hint, recipientHint, params, advanced);
      container.appendChild(panel);
      drawParams();

      return { panel: panel, read: function () {
        // Retain settings the editor does not expose on an effect when only its recipient changes.
        var change = Object.assign({}, type.value === current.type ? current : {}, { type: type.value, on: recipient.value });
        controls.forEach(function (control) { change[control.key] = control.value(); });
        return { change: change, numbers: usesBase() ? baseControls.read() : {} };
      } };
    }

    T.effectGroups(base).forEach(function (group) {
      var section = el('section', 'ff-ed-effect-group');
      var list = el('div', 'ff-ed-effect-list');
      var label = group.path === 'effects' ? 'Add effect' : 'Add effect ' + group.label.toLowerCase();
      var add = button(label);
      var extra = added[group.path] = [];
      section.append(el('h4', 'ff-ed-label', group.label), list, add);
      node.appendChild(section);
      T.effectSlots(base).filter(function (slot) {
        return slot.path.slice(0, slot.path.lastIndexOf('.')) === group.path;
      }).forEach(function (slot) {
        rows.push({ path: slot.path, editor: row(list, slot.label, T.get(skill, slot.path), slot) });
      });

      function refreshLabels() {
        add.disabled = extra.length >= T.MAX_ADDED_EFFECTS;
        extra.forEach(function (editor, i) { editor.panel.querySelector('legend').textContent = 'Added effect ' + (i + 1); });
      }
      function addRow(effect, focus) {
        var editor = row(list, 'Added effect ' + (extra.length + 1), effect);
        var remove = button('Remove added effect');
        editor.panel.appendChild(remove);
        extra.push(editor);
        remove.addEventListener('click', function () {
          extra.splice(extra.indexOf(editor), 1);
          editor.panel.remove();
          dirty = true;
          refreshLabels();
          add.focus();
        });
        refreshLabels();
        if (focus) editor.panel.querySelector('select').focus();
      }
      (saved[group.path] || []).forEach(function (effect) { addRow(effect, false); });
      add.addEventListener('click', function () {
        if (extra.length >= T.MAX_ADDED_EFFECTS) return;
        dirty = true;
        addRow({ type: 'damage', on: 'target' }, true);
      });
    });
    return {
      node: node,
      read: function () {
        var effects = {};
        var numbers = {};
        var additions = {};
        rows.forEach(function ({ path, editor }) {
          var result = editor.read();
          effects[path] = result.change;
          Object.assign(numbers, result.numbers);
        });
        Object.entries(added).forEach(function ([path, list]) {
          if (list.length) additions[path] = list.map(function (editor) { return editor.read().change; });
        });
        return { effects: effects, numbers: numbers, addedEffects: additions };
      },
    };
  }

  function skillEditor(fighter, skill, base, slotLabel) {
    var set = el('fieldset', 'ff-ed-skill');
    set.appendChild(el('legend', '', slotLabel + ': ' + base.name));
    var icon = pictureField('Skill picture', skill.icon, base.icon, true);
    var name = input(skill.name);
    var description = area(skill.description, 5);
    var cost = costField(skill.cost || []);
    var cooldown = input(skill.cooldown || 0, 'number'); cooldown.min = 0; cooldown.max = 20;
    var classes = classField(skill.classes);
    var effects = effectEditors(fighter, skill, base, description);
    var numbers = numbersField(T.numbers(fighter, base).filter(function (entry) { return !entry.path.includes('effects.'); }), function (path) { return T.get(skill, path); }, description);
    var targets = window.FFArenaMaker.TARGETS;
    var targeting = pickField(targets, skill.target);
    var targetHint = el('small', 'ff-ed-hint');
    function showTarget() { targetHint.textContent = targets.find(function (t) { return t.id === targeting.value; })?.text || ''; }
    targeting.addEventListener('change', function () { dirty = true; showTarget(); });
    showTarget();
    var small = el('div', 'ff-ed-row');
    small.append(field('Cooldown (turns)', cooldown, '0 lets players use it every turn.'), field('Who the player targets', targeting));
    small.lastChild.appendChild(targetHint);
    set.append(field('Skill name', name), small, cost, effects.node);
    if (numbers.node.childElementCount) set.appendChild(window.FFArenaEditorUI.optional('Bonuses and skill requirements', numbers.node));
    set.append(window.FFArenaEditorUI.optional('Skill classes and tags', classes.node),
      window.FFArenaEditorUI.optional('Player description and picture', field('Player description', description, 'Check this wording after changing who the skill hits or what it does.'), icon));
    var items = (base.items || []).map(function (item, index) {
      var now = skill.items[index];
      var line = el('div', 'ff-ed-item');
      var picture = pictureField(item.name + ' picture', now.icon, item.icon, true);
      var iname = input(now.name);
      var ishort = input(now.short);
      var itext = input(now.text);
      line.append(picture, field('Item name', iname), field('A few words', ishort, '{strength} or {wisdom} draws that aether'), field('What it does', itext));
      set.appendChild(line);
      return function () { return { name: iname.value, short: ishort.value, text: itext.value, icon: picture.value }; };
    });
    if (items.length) set.insertBefore(el('span', 'ff-ed-label ff-ed-items-title', 'Items (what it does is in the code: only their words and pictures change here)'), set.querySelector('.ff-ed-item'));
    return {
      node: set,
      read: function () {
        var effectData = effects.read();
        var out = { name: name.value, description: description.value, icon: icon.value, cost: cost.read(), cooldown: cooldown.value,
          classes: classes.read(), target: targeting.value, effectChanges: effectData.effects, addedEffects: effectData.addedEffects,
          numbers: Object.assign(numbers.read(), effectData.numbers) };
        if (items.length) out.items = items.map(function (read) { return read(); });
        return out;
      },
    };
  }

  function missionEditor(mission) {
    var ranks = window.FFArenaRanks;
    var missions = window.FFArenaMissions;
    var set = el('fieldset', 'ff-ed-skill');
    set.appendChild(el('legend', '', 'Unlock mission'));
    var name = input(mission.name); name.maxLength = 60; name.required = true;
    var wins = input(mission.wins, 'number'); wins.min = 1; wins.max = 100;
    var streak = input(mission.streak || 0, 'number'); streak.min = 0; streak.max = 100;
    var rank = el('select', 'ff-ed-input');
    ranks.bands.forEach(function (band, index) {
      var level = index * 5 + 1;
      var price = missions.unlockPrice({ minLevel: level });
      var option = el('option', '', band.name + ' · Level ' + level + ' · ' + price + ' points');
      option.value = level;
      rank.appendChild(option);
    });
    rank.value = String(missions.requiredLevel(mission));
    var goals = el('div', 'ff-ed-row');
    if (mission.each) goals.append(field('Consecutive wins per character', wins, 'Each required character has its own win streak.'));
    else goals.append(field('Total wins', wins, 'Wins in eligible battles needed to complete the mission.'),
      field('Consecutive wins', streak, 'Set to 0 for no streak requirement.'));
    set.append(field('Mission name', name), goals,
      field('Required rank', rank, 'Players need this rank to progress in the mission or buy the character with points.'));
    return { node: set, read: function () {
      return { name: name.value, wins: wins.valueAsNumber, streak: streak.valueAsNumber, minLevel: Number(rank.value) };
    } };
  }

  var catalogLoading;
  function openEditor(id) {
    if (!adminUnlock.admin) return;
    if (!window.FFArenaMaker) {
      catalogLoading = catalogLoading || new Promise(function (resolve, reject) {
        var script = el('script');
        script.src = '/fantasy-arena/maker-catalog.js?v=41';
        script.onload = function () { if (window.FFArenaMaker) resolve(); else reject(); };
        script.onerror = reject;
        document.head.appendChild(script);
      });
      catalogLoading.then(function () { if (state.selected === id && !state.editing) openEditor(id); }).catch(function () {
        catalogLoading = null;
        window.alert('The effect editor could not load. Try opening the editor again.');
      });
      return;
    }
    var fighter = byId(id);
    var base = T && T.original(id);
    if (!fighter || !base) return;
    state.editing = true;
    dirty = false;
    var form = el('form', 'ff-ed ff-ed-form');
    var sections = [];
    form.noValidate = true;
    form.appendChild(el('h2', 'ff-ed-title', 'Edit ' + fighter.name));
    form.appendChild(el('p', 'ff-ed-intro', 'Pick a section to edit. Changes across sections save together and apply to new battles. Balance edits also go into the shared news draft.'));

    var who = el('fieldset', 'ff-ed-skill');
    who.appendChild(el('legend', '', 'Character'));
    var name = input(fighter.name);
    var description = area(fighter.description, 4);
    var portrait = pictureField('Face', fighter.portrait, base.portrait, true, { current: fighter.portraitSmooth, base: base.portraitSmooth });
    var render = base.render ? pictureField('Full body (character select and news)', fighter.render, base.render, true) : null;
    var pictures = el('div', 'ff-ed-row');
    pictures.appendChild(portrait);
    if (render) pictures.appendChild(render);
    who.append(field('Name', name), field('Description', description), pictures);
    sections.push({ name: 'Character', node: who });
    var mission = fighter.mission ? missionEditor(fighter.mission) : null;
    if (mission) sections.push({ name: 'Unlock mission', node: mission.node });

    var passive = null;
    if (base.passive) {
      var pset = el('fieldset', 'ff-ed-skill');
      pset.appendChild(el('legend', '', 'Passive: ' + base.passive.name));
      var picon = pictureField('Passive picture', fighter.passive.icon, base.passive.icon, true);
      var pname = input(fighter.passive.name);
      var pdescription = area(fighter.passive.description, 4);
      var pnumbers = numbersField(T.passiveNumbers(base.passive), function (path) { return fighter.passive[path]; }, pdescription, 'Passive settings');
      pset.append(picon, field('Name', pname), field('Description', pdescription), pnumbers.node);
      sections.push({ name: 'Passive', node: pset, icon: H.art(fighter.passive.icon) });
      passive = function () { return { name: pname.value, description: pdescription.value, icon: picon.value, numbers: pnumbers.read() }; };
    }

    var current = T.skillsOf(fighter);
    var slots = {};
    var modeLabel = function (who, mode) {
      var found = null;
      who.skills.forEach(function (entry) { (entry.effects || []).forEach(function (effect) { if (!found && effect.type === 'mode' && effect.mode === mode) found = effect.label; }); });
      return found || mode;
    };
    fighter.skills.forEach(function (skill, index) {
      slots[skill.id] = 'Skill ' + (index + 1);
      Object.keys(skill.jack || {}).forEach(function (type) {
        var info = data.aether[type] || { name: type };
        slots[skill.jack[type].id] = 'Skill ' + (index + 1) + ' with ' + info.name + ' aether';
      });
      if (skill.swap) slots[skill.swap.id] = 'Skill ' + (index + 1) + (skill.swapWhile ? ' while ' + modeLabel(fighter, skill.swapWhile) + ' is on'
        : skill.swapWhen === 'spent' ? ' once ' + skill.name + ' is used up' : ' while ' + skill.name + ' cools down');
      (skill.tools || []).forEach(function (tool) { if (tool.id !== skill.id) slots[tool.id] = 'Skill ' + (index + 1) + ' alternate'; });
    });
    var skills = T.skillsOf(base).map(function (skillBase) {
      var skill = current.find(function (entry) { return entry.id === skillBase.id; });
      var editor = skillEditor(base, skill, skillBase, slots[skillBase.id] || 'Skill');
      sections.push({ name: skill.name, node: editor.node, icon: H.art(skill.icon) });
      return { id: skillBase.id, read: editor.read };
    });

    window.FFArenaEditorUI.sections(form, sections);
    var footer = el('div', 'ff-ed-footer');
    var save = button('Save changes', 'ff-chars-primary'); save.type = 'submit';
    var saveAtEnd = button('Save and close', 'ff-chars-primary'); saveAtEnd.type = 'submit';
    var cancel = button('Cancel');
    var actions = el('div', 'ff-ed-actions');
    actions.append(save, cancel);
    form.insertBefore(actions, form.querySelector('.ff-ed-navigation'));
    var reset = button('Undo all saved changes', 'ff-chars-danger');
    reset.hidden = !editOf(id);
    // A "?" beside it explains what it undoes (tap on phones, hover on computers).
    var resetText = 'Throws away every change saved on this page for ' + fighter.name + ', for everyone. Their pictures, words and numbers go back to how they were first made in the game\'s files.';
    reset.title = resetText;
    var resetHelp = el('button', 'ff-maker-tip', '?');
    resetHelp.type = 'button';
    resetHelp.setAttribute('aria-label', 'What Undo all saved changes does');
    resetHelp.setAttribute('aria-expanded', 'false');
    resetHelp.hidden = reset.hidden;
    var resetSaid = el('p', 'ff-maker-tip-text', resetText);
    resetSaid.hidden = true;
    resetHelp.addEventListener('click', function () { resetSaid.hidden = !resetSaid.hidden; resetHelp.setAttribute('aria-expanded', String(!resetSaid.hidden)); });
    var status = el('p', 'ff-ed-status'); status.setAttribute('role', 'status');
    footer.append(saveAtEnd, reset, resetHelp, resetSaid, status);
    form.appendChild(footer);
    form.addEventListener('input', function () { dirty = true; });

    function done(json, text) {
      T.apply(data.roster, json.edits);
      dirty = false;
      drawGrid();
      if (H.renderDrops) H.renderDrops();
      open(id, false);
      var note = el('p', 'ff-chars-saved', text);
      if (json.balanceDraft) {
        reviewDraft.hidden = false;
        note.append(' Changes added to the shared balance news draft.');
      } else if (json.balanceDraftFailed) {
        note.append(' The changes are live, but they could not be added to the balance news draft.');
      }
      note.setAttribute('role', 'status');
      detail.insertBefore(note, detail.children[1] || null);
      detail.scrollIntoView({ block: 'start' });
      if (json.balanceDraft) openBalanceDraft();
    }
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (save.disabled) return;
      var body = { name: name.value, description: description.value, portrait: portrait.value, skills: {} };
      if (portrait.smooth) body.portraitSmooth = portrait.smooth;
      if (render) body.render = render.value;
      if (passive) body.passive = passive();
      if (mission) body.mission = mission.read();
      skills.forEach(function (entry) { body.skills[entry.id] = entry.read(); });
      save.disabled = saveAtEnd.disabled = true;
      message(status, 'Saving…');
      request('PUT', 'characters/' + encodeURIComponent(id), body)
        .then(function (json) { done(json, json.edit ? 'Saved. New battles and every page use the changes now.' : 'Saved: nothing differs from the code now.'); })
        .catch(function (error) { message(status, error.message, true); save.disabled = saveAtEnd.disabled = false; status.scrollIntoView({ block: 'nearest' }); });
    });
    cancel.addEventListener('click', function () { if (leaveEditor()) open(id, true); });
    reset.addEventListener('click', function () {
      if (!window.confirm('Undo every saved change to ' + fighter.name + '? They go back to how they were first made, for everyone.')) return;
      reset.disabled = true;
      message(status, 'Undoing the saved changes…');
      request('DELETE', 'characters/' + encodeURIComponent(id))
        .then(function (json) { done(json, 'Every saved change to ' + fighter.name + ' is undone.'); })
        .catch(function (error) { message(status, error.message, true); reset.disabled = false; });
    });

    detail.replaceChildren(form);
    detail.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  drawGrid();
  var wanted = params.get('character');
  if (wanted && byId(wanted)) open(wanted, false);
  if (wanted && byId(wanted) && params.get('edit') === '1') openEditor(wanted);
}());
