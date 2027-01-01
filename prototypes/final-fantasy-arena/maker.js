'use strict';

/* Final Fantasy Arena character maker page (maker.html, served at /final-fantasy/maker to administrators only).
 *
 * Lists the characters being made (drafts, the waiting area for art, launched ones) and opens one in a form built
 * from maker-catalog.js: the character, a passive, four skills (each with classes, a target and any number of effects,
 * each effect with who it lands on and conditions), what changes while a state is on, and the unlock mission.
 * Every choice shows its short explanation. The server (maker.cjs) checks and stores everything; kito adds the art
 * and launches from the same page. "Try it" opens a practice battle with the character as saved.
 */
(function () {
  var C = window.FFArenaMaker;
  var UI = window.FFArenaEditorUI;
  var H = window.FFHome;
  var data = window.FFArenaRoster || { roster: [], aether: {}, classes: {} };
  var box = document.getElementById('ff-maker');
  if (!C || !H || !UI || !box) return;
  var ROOT = H.ROOT;
  var API = ROOT + 'maker/entries';
  var state = { entries: [], owner: false, open: null, dirty: false };
  var reworkTarget = new URLSearchParams(location.search).get('rework');
  var STATUS = { draft: 'Draft', art: 'Waiting for art', live: 'In the game', replaced: 'Earlier version', 'rolled-back': 'Rolled back', retired: 'Taken out' };

  // ---- Small helpers.
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(text, className, onClick) {
    var node = el('button', 'ff-chars-button' + (className ? ' ' + className : ''), text);
    node.type = 'button';
    if (onClick) node.addEventListener('click', onClick);
    return node;
  }
  function hint(text) { return el('small', 'ff-ed-hint', text || ''); }
  // A "?" beside a label that opens a longer explanation (tapping works on phones, unlike hovering).
  function tip(text) {
    var toggle = el('button', 'ff-maker-tip', '?');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'What this means');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.title = text;
    var said = el('p', 'ff-maker-tip-text', text);
    said.hidden = true;
    toggle.addEventListener('click', function (event) {
      event.preventDefault();
      said.hidden = !said.hidden;
      toggle.setAttribute('aria-expanded', String(!said.hidden));
    });
    return { toggle: toggle, text: said };
  }
  function field(label, input, help, explain) {
    input.setAttribute('aria-label', label);
    if (!explain) {
      var row = el('label', 'ff-ed-field');
      row.append(el('span', 'ff-ed-label', label), input);
      if (help) row.appendChild(hint(help));
      return row;
    }
    // With a "?", the row is not a <label> so the button doesn't count as the thing being labelled.
    var box = el('div', 'ff-ed-field');
    var head = el('span', 'ff-maker-tip-head');
    var t = tip(explain);
    head.append(el('span', 'ff-ed-label', label), t.toggle);
    box.append(head, t.text, input);
    if (help) box.appendChild(hint(help));
    return box;
  }
  function input(value, type) {
    var node = el('input', 'ff-ed-input');
    node.type = type || 'text';
    node.value = value == null ? '' : value;
    node.addEventListener('input', touch);
    return node;
  }
  function area(value, rows) {
    var node = el('textarea', 'ff-ed-input ff-ed-area');
    node.rows = rows || 3;
    node.value = value || '';
    node.addEventListener('input', touch);
    return node;
  }
  function select(options, value, onChange) {
    var node = el('select', 'ff-ed-input');
    options.forEach(function (option) {
      var o = el('option', '', option.name);
      o.value = option.value != null ? option.value : option.id;
      node.appendChild(o);
    });
    if (value != null) node.value = value;
    node.addEventListener('change', function () { touch(); if (onChange) onChange(node.value); });
    return node;
  }
  function check(label, on, help) {
    var box = el('input'); box.type = 'checkbox'; box.checked = Boolean(on);
    box.addEventListener('change', touch);
    var row = el('label', 'ff-ed-tag');
    row.append(box, el('b', '', label));
    if (help) row.appendChild(hint(help));
    row.box = box;
    return row;
  }
  function touch() { state.dirty = true; }
  function api(path, method, body) {
    return fetch(API + (path ? '/' + path : ''), {
      method: method || 'GET', credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (json) {
        if (!response.ok) { var error = new Error(json.error || 'That did not work. Please try again.'); error.problems = json.problems; throw error; }
        return json;
      });
    });
  }
  function upload(file) {
    return fetch(ROOT + 'editor/art', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type }, body: file })
      .then(function (response) { return response.json().then(function (json) { if (!response.ok) throw new Error(json.error || 'The picture could not be saved.'); return json.path; }); });
  }
  function nameOf(id) { var f = data.roster.find(function (x) { return x.id === id; }); return f ? f.name : id; }

  // ---- The list.
  var status = el('p', 'ff-ed-status'); status.setAttribute('role', 'status');
  function say(text, bad) { status.textContent = text || ''; status.classList.toggle('is-bad', Boolean(bad)); }

  function reworkDraft(id) {
    return state.entries.find(function (entry) {
      return entry.kind === 'rework' && entry.reworkOf === id && ['draft', 'art'].includes(entry.status);
    });
  }

  function startRework(id, jumpToMission) {
    var draft = reworkDraft(id);
    return (draft ? Promise.resolve(draft) : api('', 'POST', { kind: 'rework', reworkOf: id }).then(function (json) {
      state.entries.unshift(json.entry);
      return json.entry;
    })).then(function (entry) { openEntry(entry, jumpToMission); });
  }

  function drawList() {
    state.open = null;
    var tools = el('div', 'ff-maker-tools');
    // One press makes one entry: the buttons wait while the server answers.
    function once(node, run) {
      node.addEventListener('click', function () {
        if (node.disabled) return;
        node.disabled = true;
        run().catch(function (error) { say(error.message, true); }).then(function () { node.disabled = false; });
      });
      return node;
    }
    tools.appendChild(once(button('Make a new character', 'ff-chars-primary'), function () {
      return api('', 'POST', { kind: 'new' }).then(function (json) { openEntry(json.entry); });
    }));
    var pick = select([{ value: '', name: 'Rework a character…' }].concat(data.roster.map(function (f) { return { value: f.id, name: f.name }; })), reworkTarget || '');
    pick.classList.add('ff-maker-rework');
    tools.append(pick, once(button('Start the Rework', ''), function () {
      if (!pick.value) { say('Pick the character to rework first.', true); return Promise.resolve(); }
      return startRework(pick.value);
    }));
    var help = el('p', 'ff-maker-help', 'A Rework starts from the character as they play now, art included. The game keeps the current version until kito launches the Rework, and kito can roll it back.');
    var groups = [['draft', 'Drafts'], ['art', 'Waiting for kito\'s art'], ['live', 'In the game from the maker'], ['old', 'Earlier versions']];
    var lists = groups.map(function (group) {
      var entries = state.entries.filter(function (entry) { return group[0] === 'old' ? ['replaced', 'rolled-back', 'retired'].indexOf(entry.status) !== -1 : entry.status === group[0]; });
      var section = el('section', 'ff-maker-list');
      section.appendChild(el('h3', '', group[1] + ' (' + entries.length + ')'));
      if (!entries.length) section.appendChild(el('p', 'ff-maker-empty', group[0] === 'draft' ? 'Nothing being made yet.' : 'None.'));
      entries.forEach(function (entry) {
        var card = button('', 'ff-maker-card', function () { openEntry(entry); });
        var face = el('img'); face.src = H.art((entry.fighter && entry.fighter.portrait) || C.PLACEHOLDER.portrait); face.alt = '';
        var copy = el('span', '');
        copy.append(el('b', '', (entry.fighter && entry.fighter.name) || 'New character'),
          el('small', '', (entry.kind === 'rework' ? 'Rework of ' + nameOf(entry.reworkOf) : 'New character') + ' · ' + STATUS[entry.status] + ' · ' + (entry.updatedBy || '')));
        card.append(face, copy);
        section.appendChild(card);
      });
      return section;
    });
    var top = [tools, help];
    if (!state.owner) top.push(el('p', 'ff-maker-owner-note', 'Only kito can add art, launch characters into the game, roll back a Rework or take a character out. You can make, rework, save and send characters to kito.'));
    box.replaceChildren.apply(box, top.concat([status], lists));
  }
  function load() {
    return api('').then(function (json) { state.entries = json.entries || []; state.owner = Boolean(json.owner); })
      .catch(function (error) { say(error.message, true); });
  }

  // ---- The form. Each part has a read() that gives back what the server expects.
  function classField(current) {
    var info = data.classes || { damage: {}, action: {}, tags: {} };
    var now = (current || []).map(function (name) { return name === 'Action' ? 'Ongoing' : name; });
    var wrap = el('div', 'ff-ed-classes');
    wrap.appendChild(el('span', 'ff-ed-label', 'Classes'));
    function choose(label, tier, fallback) {
      var names = Object.keys(info[tier] || {});
      var hintNode = hint('');
      var node = select(names.map(function (name) { return { value: name, name: name }; }), names.find(function (name) { return now.indexOf(name) !== -1; }) || fallback,
        function (value) { hintNode.textContent = info[tier][value] || ''; });
      hintNode.textContent = info[tier][node.value] || '';
      var row = el('label', 'ff-ed-class');
      row.append(el('span', '', label), node, hintNode);
      wrap.appendChild(row);
      return node;
    }
    var damage = choose('Damage class', 'damage', 'Physical');
    var action = choose('Action type', 'action', 'Instant');
    var tags = el('div', 'ff-ed-tags');
    var boxes = Object.keys(info.tags || {}).map(function (name) {
      var row = check(name, now.indexOf(name) !== -1, info.tags[name]);
      tags.appendChild(row);
      return { name: name, box: row.box };
    });
    wrap.appendChild(tags);
    return { node: wrap, read: function () { return [damage.value, action.value].concat(boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.name; })); } };
  }

  function costField(cost) {
    var wrap = el('div', 'ff-ed-cost');
    wrap.appendChild(el('span', 'ff-ed-label', 'Aether cost'));
    var line = el('div', 'ff-ed-cost-row');
    var inputs = C.COST_TYPES.map(function (type) {
      var info = data.aether[type] || { name: type, colour: '#999' };
      var node = input(cost.filter(function (c) { return c === type; }).length, 'number'); node.min = 0; node.max = 5;
      node.setAttribute('aria-label', info.name);
      var crystal = el('i', 'ff-home-crystal ff-home-crystal-' + type);
      crystal.style.setProperty('--crystal', info.colour);
      var row = el('label', 'ff-ed-crystal-count');
      row.append(crystal, el('span', '', info.name), node);
      line.appendChild(row);
      return { type: type, node: node };
    });
    wrap.appendChild(line);
    return { node: wrap, read: function () {
      var out = [];
      inputs.forEach(function (item) { for (var i = 0; i < Math.min(5, Number(item.node.value) || 0); i++) out.push(item.type); });
      return out.slice(0, 5);
    } };
  }

  // One parameter of an effect, from its catalog entry.
  function paramField(param, value) {
    var node;
    if (param.kind === 'bool') { var c = check(param.label, value); return { node: c, read: function () { return c.box.checked; } }; }
    if (param.kind === 'select') { node = select(param.options, value != null ? value : param.options[0].value); }
    else if (param.kind === 'status') { node = select([{ value: '', name: '(no condition)' }].concat(C.STATUS_KINDS.map(function (k) { return { value: k.id, name: k.name }; })), value || ''); }
    else if (param.kind === 'classes' || param.kind === 'aethers') {
      var list = param.kind === 'classes' ? C.DAMAGE_CLASSES : C.AETHER;
      var wrap = el('div', 'ff-maker-multi');
      wrap.appendChild(el('span', 'ff-ed-label', param.label));
      var boxes = list.map(function (name) {
        var row = check(param.kind === 'aethers' ? ((data.aether[name] && data.aether[name].name) || name) : name, (value || []).indexOf(name) !== -1);
        wrap.appendChild(row);
        return { name: name, box: row.box };
      });
      if (param.help) wrap.appendChild(hint(param.help));
      return { node: wrap, read: function () { return boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.name; }); } };
    } else if (param.kind === 'text') { node = input(value || ''); node.maxLength = param.max || 30; }
    else { node = input(value != null ? value : (param.optional ? '' : param.default), 'number'); node.min = param.kind === 'percent' ? 0 : param.min; node.max = param.kind === 'percent' ? 100 : param.max; }
    var row = field(param.label, node, param.kind === 'int' ? (param.optional ? 'Optional. ' : '') + param.min + ' to ' + param.max : param.help);
    return { node: row, read: function () { return node.value; } };
  }

  function effectEditor(effect, list, redraw) {
    var wrap = el('div', 'ff-maker-effect');
    var parts = [];
    var typeHint = hint('');
    var params = el('div', 'ff-maker-params');
    var conditions = el('details', 'ff-maker-conditions');
    var recipientHint = hint('');
    var type = select(Object.keys(C.EFFECTS).map(function (key) { return { value: key, name: C.EFFECTS[key].name }; }), effect.type || 'damage', function () { effect = { type: type.value }; drawParams(); });
    UI.groupEffects(type);
    var on = select(C.RECIPIENTS.map(function (r) { return { value: r.id, name: r.name }; }), effect.on || 'target', function (value) { showRecipient(value); });
    var count = input(effect.count || '', 'number'); count.min = 1; count.max = 3;
    var countRow = field('How many it picks at random', count, '1 to 3', 'For effects that land on random or different enemies or allies: how many of them get it.');
    function showRecipient(value) {
      var r = C.RECIPIENTS.find(function (x) { return x.id === value; });
      recipientHint.textContent = r ? r.text : '';
      countRow.hidden = ['randomEnemy', 'otherEnemy', 'randomAlly', 'otherAlly'].indexOf(value) === -1;
    }
    function drawParams() {
      var spec = C.EFFECTS[type.value];
      typeHint.textContent = spec.text + (spec.needs === 'combo' ? ' Needs a passive that stores combo points.' : spec.needs === 'luck' ? ' Needs a passive that stores Luck points.' : '');
      parts = spec.params.map(function (param) {
        var value = effect[param.key];
        if (param.key === 'label' && type.value === 'mode') value = effect.label || effect.mode;
        var made = paramField(param, value);
        made.key = param.key;
        return made;
      });
      params.replaceChildren.apply(params, parts.map(function (part) { return part.node; }));
    }
    var conds = C.CONDITIONS.map(function (param) { var made = paramField(param, effect[param.key]); made.key = param.key; return made; });
    conditions.appendChild(el('summary', '', 'Conditions for this effect'));
    conditions.appendChild(el('p', 'ff-maker-help', 'Leave these blank and this effect always happens. Fill in one or more and it only happens when all of them are true. The skill\'s other effects still happen either way.'));
    conds.forEach(function (part) { conditions.appendChild(part.node); });
    if (C.CONDITIONS.some(function (param) { return effect[param.key] != null && effect[param.key] !== ''; })) conditions.open = true;
    var head = el('div', 'ff-maker-effect-head');
    head.append(field('Effect type', type), field('Who gets this effect', on));
    var moves = el('div', 'ff-maker-moves');
    moves.appendChild(el('span', 'ff-maker-note', 'This effect:'));
    moves.append(button('Move up', '', function () { var i = list.indexOf(item); if (i > 0) { list.splice(i, 1); list.splice(i - 1, 0, item); redraw(); touch(); } }),
      button('Move down', '', function () { var i = list.indexOf(item); if (i < list.length - 1) { list.splice(i, 1); list.splice(i + 1, 0, item); redraw(); touch(); } }),
      button('Remove effect', 'ff-chars-danger', function () { list.splice(list.indexOf(item), 1); redraw(); touch(); }));
    moves.title = 'Effects happen from top to bottom. Move up and Move down change when this one happens; Remove effect deletes it from the skill.';
    wrap.append(head, typeHint, recipientHint, countRow, params, conditions, moves);
    drawParams();
    showRecipient(on.value);
    var item = {
      node: wrap,
      read: function () {
        var out = { type: type.value };
        parts.concat(conds).forEach(function (part) { var v = part.read(); if (v !== '' && v != null && v !== false) out[part.key] = v; });
        if (type.value === 'mode' && effect.mode) out.mode = effect.mode;
        if (type.value === 'busy' && effect.label) out.label = effect.label;
        if (on.value !== 'target') out.on = on.value;
        if (count.value && !countRow.hidden) out.count = count.value;
        return out;
      },
    };
    return item;
  }

  function effectsList(effects, title) {
    var wrap = el('div', 'ff-maker-effects');
    wrap.appendChild(el('span', 'ff-ed-label', title || 'Effects (they happen from top to bottom)'));
    var holder = el('div', '');
    var items = [];
    function redraw() { holder.replaceChildren.apply(holder, items.map(function (item) { return item.node; })); }
    (effects || []).forEach(function (effect) { items.push(effectEditor(effect, items, redraw)); });
    redraw();
    var add = button('Add effect', '', function () {
      if (items.length >= 8) return;
      var item = effectEditor({ type: 'damage', amount: 20 }, items, redraw);
      items.push(item);
      redraw();
      touch();
      item.node.querySelector('select').focus();
    });
    wrap.append(holder, add);
    return { node: wrap, read: function () { return items.map(function (item) { return item.read(); }); } };
  }

  // States this character puts on (from its Mode effects), for "While a state is on".
  function statesOf(body) {
    var found = {};
    (body.skills || []).forEach(function (skill) {
      (skill.effects || []).forEach(function (effect) {
        if (effect.type === 'mode') found[effect.mode || C.slug(effect.label || '')] = effect.label || effect.mode;
        if (effect.type === 'awakeningBreath') found.awakening = skill.name || 'Awakening Breath';
      });
    });
    return Object.keys(found).filter(Boolean).map(function (id) { return { value: id, name: found[id] }; });
  }

  function modesEditor(skill, states) {
    var wrap = el('details', 'ff-maker-modes');
    wrap.appendChild(el('summary', '', 'Changes while the user is in a state (optional)'));
    wrap.appendChild(el('p', 'ff-maker-help', 'Make this skill cost, cool down, hit or target differently, or do something else, while the user is in a state another skill puts on them. Add a State effect to a skill first. For example, the Warrior\'s Dual Wield Mode makes Sword Slash hit twice and cost less while it is on.'));
    var rows = [];
    var holder = el('div', '');
    function addRow(id, change) {
      change = change || {};
      var row = el('fieldset', 'ff-maker-mode');
      var which = select([{ value: '', name: 'Pick a state…' }].concat(states), id || '');
      var cost = costField(change.cost || []);
      var useCost = check('Change the cost', Boolean(change.cost));
      var cooldown = input(change.cooldown != null ? change.cooldown : '', 'number'); cooldown.min = 0; cooldown.max = 10;
      var hits = input(change.hits || '', 'number'); hits.min = 1; hits.max = 3;
      var scale = input(change.scale != null ? change.scale : '', 'number'); scale.min = 10; scale.max = 100;
      var target = select([{ value: '', name: '(same target)' }].concat(C.TARGETS.map(function (t) { return { value: t.id, name: t.name }; })), change.target || '');
      var useEffects = check('Its effects become these instead', Boolean(change.effects));
      var effects = effectsList(change.effects || [], 'Effects while the state is on');
      var useClasses = check('Its classes become these instead', Boolean(change.classes));
      var classes = classField(change.classes || skill.classes);
      row.append(field('State', which), useCost, cost.node, field('Cooldown', cooldown, 'Blank: same as normal'), field('Times it hits', hits, 'Blank: same as normal'),
        field('Each hit deals this share of its damage (%)', scale, 'Blank: all of it', 'Useful when a skill hits more than once in the state: 50 means each hit does half damage.'), field('Target', target, '', 'Blank keeps the skill\'s normal target.'), useClasses, classes.node, useEffects, effects.node,
        button('Remove this change', 'ff-chars-danger', function () { rows.splice(rows.indexOf(item), 1); holder.removeChild(row); touch(); }));
      var item = { read: function () {
        if (!which.value) return null;
        var out = {};
        if (useCost.box.checked) out.cost = cost.read();
        if (cooldown.value !== '') out.cooldown = cooldown.value;
        if (hits.value) out.hits = hits.value;
        if (scale.value) out.scale = scale.value;
        if (target.value) out.target = target.value;
        if (useClasses.box.checked) out.classes = classes.read();
        if (useEffects.box.checked) out.effects = effects.read();
        if (change.steals) out.steals = change.steals;
        return [which.value, out];
      } };
      rows.push(item);
      holder.appendChild(row);
    }
    Object.keys(skill.modes || {}).forEach(function (id) { addRow(id, skill.modes[id]); });
    if (Object.keys(skill.modes || {}).length) wrap.open = true;
    var bonusState = select([{ value: '', name: '(none)' }].concat(states), skill.bonus ? skill.bonus.mode : '');
    var bonusDamage = input(skill.bonus ? skill.bonus.damage : '', 'number'); bonusDamage.min = 1; bonusDamage.max = 50;
    wrap.append(holder, button('Add a change for a state', '', function () { addRow('', {}); touch(); }),
      field('Extra damage for each copy of this state on the user', bonusDamage, '', 'Some states can stack. This adds damage to the skill for every copy of the picked state the user has.'), field('State that adds the extra damage', bonusState));
    return {
      node: wrap,
      read: function () {
        var modes = {};
        rows.forEach(function (row) { var pair = row.read(); if (pair) modes[pair[0]] = pair[1]; });
        return { modes: modes, bonus: bonusState.value && bonusDamage.value ? { mode: bonusState.value, damage: bonusDamage.value } : undefined };
      },
    };
  }

  function skillEditor(skill, label, states, rework) {
    var set = el('fieldset', 'ff-ed-skill');
    set.appendChild(el('legend', '', label + (skill.name ? ': ' + skill.name : '')));
    var name = input(skill.name || ''); name.maxLength = 40;
    var description = area(skill.description || '', 4);
    var write = button('Write the description for me', '', function () {
      var preview = C.cleanSkill(read(), 'Skill', [], { comboMax: 10, luckMax: 5 });
      description.value = C.describe(preview);
      touch();
    });
    var cost = costField(skill.cost || []);
    var cooldown = input(skill.cooldown || 0, 'number'); cooldown.min = 0; cooldown.max = 10;
    var classes = classField(skill.classes || ['Physical', 'Instant']);
    var targetHint = hint('');
    var count = input(skill.count || 2, 'number'); count.min = 1; count.max = 3;
    var countRow = field('How many random targets', count, '1 to 3', 'The skill hits this many enemies picked at random, without the player choosing.');
    var target = select(C.TARGETS.map(function (t) { return { value: t.id, name: t.name }; }), skill.target || 'enemy', showTarget);
    function showTarget(value) {
      var t = C.TARGETS.find(function (x) { return x.id === value; });
      targetHint.textContent = t ? t.text : '';
      countRow.hidden = value !== 'randomEnemies';
    }
    showTarget(target.value);
    var hits = input(skill.hits || 1, 'number'); hits.min = 1; hits.max = 3;
    var combo = input(skill.requires ? skill.requires.combo : '', 'number'); combo.min = 0; combo.max = 10;
    var effects = effectsList(skill.effects || []);
    var modes = modesEditor(skill, states);
    var row = el('div', 'ff-ed-row');
    var targetField = field('Who the player targets', target);
    targetField.appendChild(targetHint);
    row.append(field('Cooldown (turns)', cooldown, '0 lets players use it every turn.'), targetField);
    set.append(field('Skill name', name), row, countRow, cost.node, effects.node,
      UI.optional('Skill classes and tags', classes.node),
      UI.optional('Hit count and combo requirements', field('Strikes per use', hits, 'Each strike applies the skill’s effects.'),
        field('Combo points needed', combo, 'Leave blank if the skill does not require combo points.')),
      modes.node, UI.optional('Player description', field('Player description', description, 'Leave blank to write it from the effects.'), write));
    if (rework && skill.icon) { var pic = el('img', 'ff-maker-skill-pic'); pic.src = H.art(skill.icon); pic.alt = ''; set.insertBefore(pic, set.children[1]); }
    function read() {
      var m = modes.read();
      return { id: skill.id, name: name.value, description: description.value, icon: skill.icon, cost: cost.read(), cooldown: cooldown.value, classes: classes.read(),
        target: target.value, count: countRow.hidden ? undefined : count.value, hits: hits.value, requires: combo.value ? { combo: combo.value } : undefined,
        effects: effects.read(), modes: m.modes, bonus: m.bonus };
    }
    return { node: set, read: read };
  }

  function missionEditor(mission) {
    mission = mission || { none: true };
    var wrap = el('fieldset', 'ff-ed-skill ff-maker-mission');
    wrap.appendChild(el('legend', '', 'Unlock mission'));
    var locked = check('Locked behind a mission', !mission.none, 'Without one, everyone can pick them from the start.');
    var body = el('div', '');
    var name = input(mission.name || ''); name.maxLength = 60;
    var wins = input(mission.wins || 5, 'number'); wins.min = 1; wins.max = 100;
    var minLevel = select(Array.from({ length: 10 }, function (_, tier) {
      var level = tier * 5 + 1;
      var rank = window.FFArenaRanks?.forLevel(level).name;
      return { value: String(level), name: (rank ? rank + ' · ' : '') + 'Level ' + level + ' · ' + (100 + tier * 50) + ' points' };
    }), String(mission.minLevel || 1));
    var inRow = check('Require a win streak', mission.inRow, 'A loss with the required characters on your team restarts the streak.');
    var groups = C.GROUPS.map(function (group) { var row = check('Any ' + group.name.toLowerCase(), (mission.groups || []).indexOf(group.id) !== -1); return { id: group.id, row: row }; });
    var chars = data.roster.map(function (f) { var row = check(f.name, (mission.characters || []).indexOf(f.id) !== -1); return { id: f.id, row: row }; });
    var need = select([{ value: 'any', name: 'Any one of the ticked characters' }, { value: 'all', name: 'All of the ticked characters together' }], mission.need || 'any');
    var modes = C.MODES.map(function (mode) { var row = check(mode.name, !mission.modes || mission.modes.indexOf(mode.id) !== -1); return { id: mode.id, row: row }; });
    var text = area(mission.text || '', 2);
    var who = el('div', 'ff-ed-mission-team');
    groups.forEach(function (g) { who.appendChild(g.row); }); chars.forEach(function (c) { who.appendChild(c.row); });
    var team = UI.optional('Required teammates', hint(mission.each ? 'Each selected character has a separate streak.' : 'Leave all unchecked to count any team.'), who);
    team.open = Boolean((mission.characters || []).length || (mission.groups || []).length);
    var where = el('div', 'ff-maker-multi'); where.appendChild(el('span', 'ff-ed-label', 'Eligible battle types'));
    modes.forEach(function (m) { where.appendChild(m.row); });
    body.className = 'ff-ed-optional-body';
    body.append(field('Mission name', name, 'Blank uses the character’s name.'),
      field(mission.each ? 'Consecutive wins per character' : 'Wins needed', wins),
      field('Required rank', minLevel, 'Applies to mission progress and point purchases.'));
    if (!mission.each) body.append(inRow, field('How selected teammates count', need));
    body.append(team, where, UI.optional('Player description', field('Mission description', text, 'Leave blank to write it from the objectives.')));
    function show() { body.hidden = !locked.box.checked; }
    locked.box.addEventListener('change', show); show();
    wrap.append(locked, body);
    return { node: wrap, read: function () {
      if (!locked.box.checked) return { none: true };
      var pick = function (list) { return list.filter(function (x) { return x.row.box.checked; }).map(function (x) { return x.id; }); };
      return { name: name.value, wins: wins.value, minLevel: Number(minLevel.value), inRow: inRow.box.checked, groups: pick(groups), characters: pick(chars), need: need.value, modes: pick(modes), text: text.value };
    } };
  }

  function passiveEditor(passive) {
    passive = passive || { kind: 'none' };
    var wrap = el('fieldset', 'ff-ed-skill');
    wrap.appendChild(el('legend', '', 'Passive'));
    var kinds = [{ value: 'none', name: 'No passive' }, { value: 'combo', name: 'Stores combo points (like the Black Belt)' }, { value: 'luck', name: 'Stores Luck points (like the Thief)' }];
    if (passive.kind === 'keep') kinds.push({ value: 'keep', name: 'Keep how it works now (only its words change)' });
    var kind = select(kinds, passive.kind || 'none', show);
    var name = input(passive.name || ''); var description = area(passive.description || '', 3);
    var comboMax = input(passive.comboMax || 5, 'number'); comboMax.min = 1; comboMax.max = 10;
    var luckMax = input(passive.luckMax || 3, 'number'); luckMax.min = 1; luckMax.max = 5;
    var luckStart = input(passive.luckStart || 0, 'number'); luckStart.min = 0; luckStart.max = 5;
    var rows = { combo: field('Most combo points', comboMax, 'The Combo points and Combo finisher effects use them.'),
      luck: el('div', '') };
    rows.luck.append(field('Most Luck points', luckMax, 'Bleed and Invulnerable use them.'), field('Luck points at the start', luckStart));
    var words = el('div', ''); words.append(field('Passive name', name), field('Description', description, 'Blank: written for you.'));
    wrap.append(field('What it does', kind), words, rows.combo, rows.luck);
    function show(value) { value = value || kind.value; words.hidden = value === 'none'; rows.combo.hidden = value !== 'combo'; rows.luck.hidden = value !== 'luck'; }
    show();
    return { node: wrap, read: function () {
      return { kind: kind.value, name: name.value, description: description.value, icon: passive.icon, comboMax: comboMax.value, luckMax: luckMax.value, luckStart: luckStart.value };
    } };
  }

  // kito's part: pictures and animations, then Launch.
  var ANIMATIONS = [['idle', 'Standing (needed for animations)'], ['attack', 'Attack'], ['cast', 'Casting'], ['special', 'Special'], ['hurt', 'Hurt'],
    ['heavy', 'Hurt by a big hit'], ['stun', 'Stunned'], ['ko', 'Defeated'], ['victory', 'Victory']];
  function pictureInput(label, current, onChange) {
    var row = el('div', 'ff-maker-pic');
    var img = el('img'); img.alt = ''; if (current) img.src = H.art(current);
    var file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif';
    var note = hint(current ? '' : 'None yet.');
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      note.textContent = 'Uploading…';
      upload(file.files[0]).then(function (path) { img.src = H.art(path); note.textContent = 'Saved.'; onChange(path); touch(); })
        .catch(function (error) { note.textContent = error.message; note.classList.add('is-bad'); });
    });
    row.append(el('span', 'ff-ed-label', label), img, file, note);
    return row;
  }
  function artEditor(entry) {
    var art = JSON.parse(JSON.stringify(entry.art || {}));
    art.icons = art.icons || {}; art.sheets = art.sheets || {}; art.frames = art.frames || {}; art.anims = art.anims || {}; art.frame = art.frame || {};
    var wrap = el('fieldset', 'ff-ed-skill ff-maker-art');
    wrap.appendChild(el('legend', '', 'Art (kito)'));
    wrap.appendChild(el('p', 'ff-maker-help', entry.kind === 'rework' ? 'Their current pictures carry over. Upload only what should change.' : 'A face and a picture for every skill are needed to launch. A full body picture and animations are optional: without animations the battlefield shows the full body picture (or the face).'));
    wrap.append(pictureInput('Face', art.portrait, function (p) { art.portrait = p; }), pictureInput('Full body', art.render, function (p) { art.render = p; }));
    var fighter = entry.fighter;
    C.allSkills(fighter).forEach(function (skill) {
      wrap.appendChild(pictureInput('Picture for ' + skill.name, art.icons[skill.id] || (entry.kind === 'rework' ? skill.icon : ''), function (p) { art.icons[skill.id] = p; }));
    });
    var sheets = el('details', 'ff-maker-sheets');
    sheets.appendChild(el('summary', '', 'Animations (optional)'));
    sheets.appendChild(el('p', 'ff-maker-help', 'One sheet per animation, its frames side by side, all the same size. Say how many frames each has, the size of one frame, where the feet stand and which way the drawings face.'));
    var frameInputs = {};
    ANIMATIONS.forEach(function (pair) {
      var count = input(art.frames[pair[0]] || '', 'number'); count.min = 1; count.max = 40;
      frameInputs[pair[0]] = count;
      var line = el('div', 'ff-maker-sheet');
      line.append(pictureInput(pair[1], art.sheets[pair[0]], function (p) { art.sheets[pair[0]] = p; }), field('Frames', count, '', 'How many drawings sit side by side on this sheet.'));
      sheets.appendChild(line);
    });
    var size = {};
    [['w', 'Frame width (px)', 'The width of one drawing on a sheet, in pixels.'], ['h', 'Frame height (px)', 'The height of one drawing on a sheet, in pixels.'],
      ['ax', 'Feet from the left (px)', 'How far from the left edge of one drawing the character\'s feet are, so they stand in the right spot.'],
      ['feet', 'Feet from the top (px)', 'How far down one drawing the soles of the feet are, so they stand on the ground.']].forEach(function (pair) {
      size[pair[0]] = input(art.frame[pair[0]] || '', 'number');
      sheets.appendChild(field(pair[1], size[pair[0]], '', pair[2]));
    });
    var faces = select([{ value: 'left', name: 'The drawings face left' }, { value: 'right', name: 'The drawings face right' }], art.frame.faces || 'left');
    sheets.appendChild(field('Facing', faces, '', 'Which way the character looks in your drawings. The game flips them for the other side.'));
    var animFor = {};
    C.allSkills(fighter).forEach(function (skill) {
      animFor[skill.id] = select([{ value: '', name: '(standing)' }].concat(ANIMATIONS.map(function (p) { return { value: p[0], name: p[1] }; })), art.anims[skill.id] || '');
      sheets.appendChild(field(skill.name + ' plays', animFor[skill.id]));
    });
    wrap.appendChild(sheets);
    return { node: wrap, read: function () {
      Object.keys(frameInputs).forEach(function (k) { if (frameInputs[k].value) art.frames[k] = frameInputs[k].value; });
      Object.keys(size).forEach(function (k) { art.frame[k] = size[k].value; });
      art.frame.faces = faces.value;
      Object.keys(animFor).forEach(function (k) { art.anims[k] = animFor[k].value; });
      return art;
    } };
  }

  function openEntry(entry, jumpToMission) {
    state.open = entry;
    state.dirty = false;
    say('');
    var rework = entry.kind === 'rework';
    var body = entry.draft || (entry.fighter ? C.toBody(entry.fighter) : {
      name: '', description: '', job: 'Job', group: 'job', mainAether: 'strength', passive: { kind: 'none' }, mission: { none: true },
      skills: [1, 2, 3, 4].map(function (n) { return { name: '', cost: ['random'], cooldown: n === 4 ? 4 : 0, classes: n === 4 ? ['Tactical', 'Instant'] : ['Physical', 'Instant'],
        target: n === 4 ? 'self' : 'enemy', effects: n === 4 ? [{ type: 'invulnerable', turns: 1 }] : [{ type: 'damage', amount: 20 }] }; }),
    });
    var editable = entry.status === 'draft' || entry.status === 'art';
    var form = el('form', 'ff-ed ff-maker-form');
    form.noValidate = true;
    var title = rework ? 'Rework: ' + nameOf(entry.reworkOf) : (entry.fighter ? entry.fighter.name : 'New character');
    form.appendChild(el('h2', 'ff-ed-title', title));
    form.appendChild(el('p', 'ff-ed-intro', STATUS[entry.status] + (entry.updatedBy ? ' · last saved by ' + entry.updatedBy : '') +
      (rework ? '. The game keeps the current version until kito launches this Rework.' : '.')));
    var problems = el('ul', 'ff-maker-problems');
    (entry.problems || []).forEach(function (p) { problems.appendChild(el('li', '', p)); });
    form.appendChild(problems);

    var name = input(body.name || ''); name.maxLength = 30;
    var job = input(body.job || 'Job'); job.maxLength = 30;
    var group = select(C.GROUPS.map(function (g) { return { value: g.id, name: g.name }; }), body.group || 'job');
    var main = select(C.AETHER.map(function (a) { return { value: a, name: (data.aether[a] && data.aether[a].name) || a }; }), body.mainAether || 'strength');
    var description = area(body.description || '', 3);
    var who = el('fieldset', 'ff-ed-skill');
    who.appendChild(el('legend', '', 'Character'));
    who.append(field('Name', name), field('Description', description), field('Title', job, 'Shown under the name, like "Job" or "Boss".'),
      field('Group', group, '', 'Missions can ask for a character from a group, like the Vampire Lord\'s mission asking for job characters.'), field('Main aether', main, '', 'The colour of the diamond beside the name in the character list. It does not change what the skills cost.'));
    var passive = passiveEditor(body.passive);
    var states = statesOf(body);
    var skills = (body.skills || []).map(function (skill, i) {
      var label = rework ? (i < 4 ? 'Skill ' + (i + 1) : 'Alternate skill') : 'Skill ' + (i + 1);
      return skillEditor(skill, label, states, rework);
    });
    var mission = missionEditor(body.mission && { ...body.mission, each: entry.fighter?.mission?.each });
    var news = area(entry.newsText || '', 2);
    var newsSet = el('fieldset', 'ff-ed-skill');
    newsSet.appendChild(el('legend', '', 'News post'));
    newsSet.appendChild(field('What the launch news post says', news, 'Blank: written for you. Every launch gets a news post with the character\'s kit.'));
    var art = state.owner && entry.fighter && editable ? artEditor(entry) : null;
    var sections = [{ name: 'Character', node: who }, { name: 'Passive', node: passive.node }, { name: 'Unlock mission', node: mission.node }];
    skills.forEach(function (s, i) {
      var skill = body.skills[i];
      sections.push({ name: skill.name || 'Skill ' + (i + 1), node: s.node, icon: skill.icon && H.art(skill.icon) });
    });
    if (art) sections.push({ name: 'Art and animations', node: art.node });
    sections.push({ name: 'Release news', node: newsSet });
    UI.sections(form, sections, jumpToMission ? mission.node : null);
    if (!editable) form.querySelectorAll('input, select, textarea, .ff-maker-effects button, .ff-maker-modes button').forEach(function (node) { node.disabled = true; });
    if (entry.status === 'live') {
      var editMission = button('Edit unlock mission', 'ff-chars-primary', function () {
        editMission.disabled = true;
        startRework(entry.fighter.id, true).catch(function (error) {
          say(error.message, true);
          editMission.disabled = false;
        });
      });
      mission.node.appendChild(editMission);
    }

    function read() {
      return { name: name.value, description: description.value, job: job.value, group: group.value, mainAether: main.value,
        passive: passive.read(), skills: skills.map(function (s) { return s.read(); }), mission: mission.read(), newsText: news.value };
    }
    function save() {
      return api(entry.id, 'PUT', read()).then(function (json) {
        state.dirty = false;
        Object.assign(entry, json.entry);
        problems.replaceChildren.apply(problems, (json.entry.problems || []).map(function (p) { return el('li', '', p); }));
        if (art) return api(entry.id + '/art', 'PUT', art.read()).then(function (result) { Object.assign(entry, result.entry); return result; });
        return json;
      });
    }
    var bar = el('div', 'ff-ed-footer ff-maker-bar');
    var explained = [];
    function act(label, className, run, about) {
      if (about) explained.push([label, about]);
      return button(label, className, function () {
        say('Working…');
        Promise.resolve().then(run).then(function (message) { say(message || 'Done.'); })
          .catch(function (error) { say(error.message + (error.problems && error.problems.length ? ' ' + error.problems.join(' ') : ''), true); });
      });
    }
    if (editable) {
      var saveActions = el('div', 'ff-ed-actions');
      var saving = null;
      function saveDraft() {
        saving = saving || save().then(function () { return entry.problems.length ? 'Draft saved. Review the items above before sending it.' : 'Draft saved.'; })
          .finally(function () { saving = null; });
        return saving;
      }
      saveActions.append(act('Save draft', 'ff-chars-primary', saveDraft), status);
      form.insertBefore(saveActions, form.querySelector('.ff-ed-navigation'));
      bar.appendChild(act('Save', 'ff-chars-primary', saveDraft, 'Keeps your changes in this draft until kito launches it.'));
      bar.appendChild(act('Try it in a practice battle', '', function () {
        return save().then(function () { if (entry.problems.length) throw new Error('Fix the points at the top first.'); window.open(ROOT + '?try=' + encodeURIComponent(entry.id), '_blank'); return 'Opened a practice battle in a new tab.'; });
      }, 'Saves, then opens a battle against the computer in a new tab with this version, so you can test it. Only you see it.'));
    }
    if (entry.status === 'draft') {
      bar.appendChild(act('Send to kito for art', '', function () { return save().then(function () { return api(entry.id + '/send', 'POST', {}); }).then(function () { return load().then(drawList).then(function () { return 'Sent to the waiting area.'; }); }); }, 'Moves it to the waiting area so kito can add pictures and animations. You can still change it there.'));
      bar.appendChild(act('Throw away', 'ff-chars-danger', function () { if (!window.confirm('Throw this draft away?')) return 'Kept.'; return api(entry.id, 'DELETE').then(load).then(drawList).then(function () { return 'Thrown away.'; }); }, 'Deletes this draft for good.'));
    }
    if (entry.status === 'art') {
      bar.appendChild(act('Back to draft', '', function () { return api(entry.id + '/back', 'POST', {}).then(load).then(drawList).then(function () { return 'Back in drafts.'; }); }, 'Takes it out of the waiting area and back into the drafts.'));
      if (state.owner) {
        bar.appendChild(act('Launch into the game', 'ff-chars-primary', function () {
          return save().then(function () { return api(entry.id + '/launch', 'POST', {}); }).then(load).then(drawList).then(function () { return 'Launched. New battles have them now, and the news post is up.'; });
        }, 'Puts it in the game for everyone and writes a news post. A Rework replaces the version in the game now.'));
      }
    }
    if (!state.owner && (entry.status === 'art' || entry.status === 'live')) {
      form.appendChild(el('p', 'ff-maker-owner-note', entry.status === 'art' ? 'Only kito can add the art and launch this into the game.' : 'Only kito can roll this back or take it out of the game.'));
    }
    if (entry.status === 'live' && state.owner) {
      if (rework) bar.appendChild(act('Roll back to the version before', 'ff-chars-danger', function () { if (!window.confirm('Put the version before this Rework back in the game?')) return 'Kept.'; return api(entry.id + '/rollback', 'POST', {}).then(load).then(drawList).then(function () { return 'Rolled back.'; }); }, 'Puts the version from before this Rework back in the game. This Rework stays in the list.'));
      else bar.appendChild(act('Take out of the game', 'ff-chars-danger', function () { if (!window.confirm('Take this character out of the game?')) return 'Kept.'; return api(entry.id + '/retire', 'POST', {}).then(load).then(drawList).then(function () { return 'Taken out of the game.'; }); }, 'Removes this made character from the game. It stays in the list.'));
    }
    bar.appendChild(button('Back to the list', '', function () { if (state.dirty && !window.confirm('Leave without saving?')) return; load().then(drawList); }));
    if (!editable) bar.appendChild(status);
    form.appendChild(bar);
    if (explained.length) {
      var guide = el('details', 'ff-maker-conditions ff-maker-buttons-help');
      guide.appendChild(el('summary', '', 'What do these buttons do?'));
      var list = el('ul', 'ff-maker-help');
      explained.forEach(function (pair) { var li = el('li'); li.append(el('b', '', pair[0] + ': '), document.createTextNode(pair[1])); list.appendChild(li); });
      guide.appendChild(list);
      form.appendChild(guide);
    }
    box.replaceChildren(form);
    window.scrollTo(0, box.getBoundingClientRect().top + window.scrollY - 10);
  }

  window.addEventListener('beforeunload', function (event) { if (state.open && state.dirty) { event.preventDefault(); event.returnValue = ''; } });
  load().then(function () {
    var draft = reworkTarget && reworkDraft(reworkTarget);
    if (draft) openEntry(draft);
    else drawList();
  });
}());
