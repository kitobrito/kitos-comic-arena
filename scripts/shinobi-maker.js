/* Shinobi Arena Character Maker page (shinobi-character-maker.html). Admins build a character, or rework one in
   the game, from the effects, targets and classes Shinobi battles know (.shinobi-arena/made-characters.js, loaded
   from /shinobi/maker/catalog.js), and kito launches it straight into the game (shinobi-maker.cjs). */
(function () {
  'use strict';
  var Made = window.ShinobiMade;
  var C = Made.CATALOG;
  var API = '/shinobi/maker';
  var box = document.getElementById('maker');
  var state = { entries: [], roster: [], owner: false, dirty: false, open: null };
  var CHAKRA = C.chakra.map(function (c) { return { value: c.value, name: c.name }; });

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function button(text, className, onClick) {
    var node = el('button', 'am-button' + (className ? ' ' + className : ''), text);
    node.type = 'button';
    if (onClick) node.addEventListener('click', onClick);
    return node;
  }
  function touch() { state.dirty = true; }
  function hint(text) { return el('small', 'am-hint', text || ''); }
  // A "?" that opens a longer explanation on tap (phones can't hover).
  function tip(text) {
    var toggle = el('button', 'am-tip', '?');
    toggle.type = 'button';
    toggle.title = text;
    toggle.setAttribute('aria-label', 'What this means');
    toggle.setAttribute('aria-expanded', 'false');
    var said = el('p', 'am-tip-text', text);
    said.hidden = true;
    toggle.addEventListener('click', function (event) { event.preventDefault(); said.hidden = !said.hidden; toggle.setAttribute('aria-expanded', String(!said.hidden)); });
    return { toggle: toggle, text: said };
  }
  function field(label, input, help, explain) {
    var row = el('div', 'am-field');
    var head = el('span', 'am-label-row');
    head.appendChild(el('span', 'am-label', label));
    row.appendChild(head);
    if (explain) { var t = tip(explain); head.appendChild(t.toggle); row.appendChild(t.text); }
    if (input.setAttribute) input.setAttribute('aria-label', label);
    row.appendChild(input);
    if (help) row.appendChild(hint(help));
    return row;
  }
  function input(value, type) {
    var node = el('input', 'am-input');
    node.type = type || 'text';
    node.value = value == null ? '' : value;
    node.addEventListener('input', touch);
    return node;
  }
  function area(value, rows) {
    var node = el('textarea', 'am-input');
    node.rows = rows || 3;
    node.value = value || '';
    node.addEventListener('input', touch);
    return node;
  }
  function select(options, value, onChange) {
    var node = el('select', 'am-input');
    options.forEach(function (o) { var opt = el('option', '', o.name); opt.value = o.value; node.appendChild(opt); });
    node.value = value;
    if (node.value !== value && options[0]) node.value = options[0].value;
    node.addEventListener('change', function () { touch(); if (onChange) onChange(node.value); });
    return node;
  }
  function check(label, on, help) {
    var row = el('label', 'am-check');
    var tick = el('input'); tick.type = 'checkbox'; tick.checked = Boolean(on);
    tick.addEventListener('change', touch);
    row.append(tick, el('b', '', label));
    if (help) row.appendChild(hint(help));
    row.box = tick;
    return row;
  }
  function api(path, method, body) {
    return fetch(API + path, {
      method: method || 'GET', credentials: 'same-origin', cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (json) {
        if (response.status === 401) throw new Error('Please sign in with an admin account to use the Character Maker.');
        if (!response.ok) { var error = new Error(json.error || 'Something went wrong.'); error.problems = json.problems; throw error; }
        return json;
      });
    });
  }
  function upload(file) {
    return fetch(API + '/art', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type }, body: file })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Upload failed.'); return j.path; }); });
  }
  // Picture paths are kept as the game keeps them ("made-art/abc.png"); the page shows them from /shinobi/.
  function pictureUrl(path) { return path ? (/^(\/|https?:)/.test(path) ? path : '/shinobi/' + path) : ''; }
  var status = el('p', 'am-status');
  status.setAttribute('role', 'status');
  function say(text, bad) { status.textContent = text || ''; status.classList.toggle('is-bad', Boolean(bad)); }

  function load() {
    return Promise.all([api('/entries'), api('/roster')]).then(function (both) {
      state.entries = both[0].entries; state.owner = both[0].owner; state.roster = both[1].roster;
    }).catch(function (error) { say(error.message, true); throw error; });
  }

  var STATUS = { draft: 'Draft', live: 'In the game', replaced: 'Earlier version', 'rolled-back': 'Rolled back', retired: 'Taken out' };
  function drawList() {
    state.open = null; state.dirty = false;
    var wrap = el('div', 'am-list');
    var tools = el('div', 'am-tools');
    tools.appendChild(button('Make a new character', 'am-primary', function () {
      api('/entries', 'POST', { kind: 'new' }).then(function (json) { return openEntry(json.entry.id); }).catch(function (e) { say(e.message, true); });
    }));
    var pick = select([{ value: '', name: 'Rework a character…' }].concat(state.roster.map(function (c) {
      return { value: c.id, name: c.name + (c.made ? ' (made here)' : '') };
    })), '');
    tools.append(pick, button('Start the Rework', '', function () {
      if (!pick.value) return say('Pick a character to rework first.', true);
      api('/entries', 'POST', { kind: 'rework', of: pick.value }).then(function (json) { return openEntry(json.entry.id); })
        .catch(function (e) { say(/already has a Rework/.test(e.message || '') ? e.message + ' Open it from Drafts.' : e.message, true); });
    }));
    wrap.appendChild(tools);
    wrap.appendChild(hint('A Rework starts from the character as they play now. Each skill can keep how it plays and only change its name, text, picture, cost or cooldown, or be rebuilt from effects. The game keeps the current version until the Rework is launched, and it can be rolled back.'));
    if (!state.owner) wrap.appendChild(el('p', 'am-owner-note', 'Only kito can launch characters into the game, roll back a Rework or take a character out. You can make, rework and save drafts, and kito launches them.'));
    [['Drafts', function (e) { return e.status === 'draft'; }], ['In the game from the maker', function (e) { return e.status === 'live'; }],
      ['Earlier versions', function (e) { return e.status !== 'draft' && e.status !== 'live'; }]].forEach(function (group) {
      var list = state.entries.filter(group[1]);
      var section = el('section', 'am-group');
      section.appendChild(el('h3', '', group[0] + ' (' + list.length + ')'));
      if (!list.length) section.appendChild(el('p', 'am-empty', 'None.'));
      list.forEach(function (entry) {
        var card = button('', 'am-card', function () { openEntry(entry.id); });
        var img = el('img'); img.alt = '';
        var rostered = state.roster.find(function (c) { return c.id === (entry.characterId || entry.of); });
        img.src = pictureUrl(entry.face) || (rostered && rostered.face) || '/shinobi/art/anbu-mask.png';
        img.onerror = function () { img.style.visibility = 'hidden'; };
        var words = el('span');
        words.append(el('b', '', entry.name || (entry.kind === 'rework' ? 'Rework' : 'New character')),
          el('small', '', (entry.kind === 'rework' ? 'Rework' : 'New character') + ' · ' + STATUS[entry.status] + ' · ' + (entry.updatedBy || '')));
        card.append(img, words);
        section.appendChild(card);
      });
      wrap.appendChild(section);
    });
    box.replaceChildren(status, wrap);
  }

  function pictureField(label, current, onChange, help) {
    var row = el('div', 'am-picture');
    var img = el('img'); img.alt = ''; if (current) img.src = pictureUrl(current);
    var file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif';
    var note = hint(help || (current ? '' : 'None yet.'));
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      note.textContent = 'Uploading…';
      upload(file.files[0]).then(function (path) { img.src = pictureUrl(path); note.textContent = 'Saved with the character when you press Save.'; onChange(path); touch(); })
        .catch(function (error) { note.textContent = error.message; });
    });
    row.append(el('span', 'am-label', label), img, file, note);
    return row;
  }

  var STUN_CLASSES = ['Physical', 'Chakra', 'Mental', 'Affliction', 'Melee', 'Ranged'];
  function paramField(param, value, marks) {
    var node;
    if (param.kind === 'select') node = select(param.options.map(function (o) { return { value: o.value, name: o.name }; }), value || param.options[0].value);
    else if (param.kind === 'text') { node = input(value || param.default || ''); node.maxLength = param.max || 30; }
    else if (param.kind === 'mark') { node = input(value || ''); node.maxLength = 30; node.setAttribute('list', marks.id); }
    else if (param.kind === 'classes') {
      var wrap = el('div', 'am-multi'); wrap.appendChild(el('span', 'am-label', param.label));
      var boxes = STUN_CLASSES.map(function (name) { var row = check(name, (value || []).indexOf(name) !== -1); wrap.appendChild(row); return { name: name, box: row.box }; });
      return { node: wrap, read: function () { return boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.name; }); } };
    } else { node = input(value != null ? value : (param.optional ? '' : param.default), 'number'); node.min = param.min; node.max = param.max; }
    var help = param.kind === 'int' ? (param.optional ? 'Optional. ' : '') + param.min + ' to ' + param.max + (param.help ? '. ' + param.help : '') : '';
    return { node: field(param.label, node, help, param.text), read: function () { return node.value; } };
  }

  function effectEditor(effect, list, redraw, marks) {
    var wrap = el('div', 'am-effect');
    var item;
    var parts = [];
    var typeHint = hint('');
    var params = el('div', 'am-params');
    var conditions = el('details', 'am-details');
    var scopeHint = hint('');
    var type = select(Object.keys(C.effects).map(function (key) { return { value: key, name: C.effects[key].name }; }), effect.type || 'damage', function () { effect = { type: type.value }; drawParams(); });
    var scope = select(C.scopes.map(function (s) { return { value: s.id, name: s.name }; }), effect.scope || 'target', showScope);
    function showScope(value) { var s = C.scopes.find(function (x) { return x.id === value; }); scopeHint.textContent = s ? s.text : ''; }
    function drawParams() {
      var spec = C.effects[type.value];
      typeHint.textContent = spec.text;
      parts = spec.params.map(function (param) { var made = paramField(param, effect[param.key], marks); made.key = param.key; return made; });
      params.replaceChildren.apply(params, parts.map(function (p) { return p.node; }));
    }
    conditions.appendChild(el('summary', '', 'Conditions: only do this effect when… (optional)'));
    conditions.appendChild(el('p', 'am-help', 'Leave these blank and this effect always happens. Fill in one or more and it only happens when all of them are true. The skill\'s other effects still happen either way.'));
    var conds = C.conditions.map(function (param) { var made = paramField(param, effect[param.key], marks); made.key = param.key; conditions.appendChild(made.node); return made; });
    if (C.conditions.some(function (p) { return effect[p.key] != null && effect[p.key] !== ''; })) conditions.open = true;
    wrap.append(field('Effect', type, '', 'What this part of the skill does. Its explanation shows just below once picked, with the numbers it needs.'), typeHint,
      field('Lands on', scope, '', 'Who gets this effect. "The target" is whoever the player aims the skill at (every one of them for a skill that hits a whole team). The other choices pick people around the target or from the user\'s own team, so one skill can hurt the target and heal the team.'),
      scopeHint, params, conditions);
    var row = el('div', 'am-moves');
    row.appendChild(el('span', 'am-note', 'This effect:'));
    row.append(button('Move up', '', function () { var i = list.indexOf(item); if (i > 0) { list.splice(i, 1); list.splice(i - 1, 0, item); redraw(); touch(); } }),
      button('Move down', '', function () { var i = list.indexOf(item); if (i < list.length - 1) { list.splice(i, 1); list.splice(i + 1, 0, item); redraw(); touch(); } }),
      button('Remove effect', 'am-danger', function () { list.splice(list.indexOf(item), 1); redraw(); touch(); }));
    wrap.appendChild(row);
    drawParams(); showScope(scope.value);
    item = { node: wrap, read: function () {
      var out = { type: type.value, scope: scope.value };
      parts.concat(conds).forEach(function (p) { var v = p.read(); if (v !== '' && v != null) out[p.key] = v; });
      return out;
    } };
    return item;
  }

  function classPicker(classes, kept) {
    var wrap = el('div', 'am-classes');
    var list = classes || [];
    var has = function (name) { return list.indexOf(name) !== -1; };
    var names = function (group) { return group.map(function (c) { return c.name; }); };
    var damage = select([{ value: '', name: '(none: a helpful skill)' }].concat(C.damage.map(function (d) { return { value: d.name, name: d.name }; })), names(C.damage).find(has) || '', showDamage);
    var damageHint = hint('');
    function showDamage(v) { var d = C.damage.find(function (x) { return x.name === v; }); damageHint.textContent = d ? d.text : 'No damage class. Usual for skills used on the user or allies.'; }
    var range = select([{ value: '', name: '(neither)' }].concat(C.range.map(function (r) { return { value: r.name, name: r.name }; })), names(C.range).find(has) || '', showRange);
    var rangeHint = hint('');
    function showRange(v) { var r = C.range.find(function (x) { return x.name === v; }); rangeHint.textContent = r ? r.text : ''; }
    var action = select(C.actions.map(function (a) { return { value: a.name, name: a.name }; }), names(C.actions).find(has) || 'Instant', showAction);
    var actionHint = hint('');
    function showAction(v) { var a = C.actions.find(function (x) { return x.name === v; }); actionHint.textContent = a ? a.text : ''; }
    var tags = C.tags.map(function (t) { return { name: t.name, row: check(t.name, has(t.name), t.text) }; });
    // Classes the code wrote on a kept skill that the maker doesn't offer (Unique and the like) stay as they were.
    var known = names(C.damage).concat(names(C.range), names(C.actions), names(C.tags));
    var others = (kept ? list : []).filter(function (c) { return known.indexOf(c) === -1; }).map(function (c) { return { name: c, row: check(c, true, 'From the game. Untick to drop it.') }; });
    wrap.append(field('Damage class', damage, '', 'What kind of skill it is. Stuns, counters and other effects can be set to only work on one class.'), damageHint,
      field('Range', range, '', 'Melee or Ranged. Some effects only stop one of them.'), rangeHint,
      field('Action type', action, '', 'How long its lasting effects last and what stops them early.'), actionHint);
    var tagBox = el('div', 'am-multi'); tagBox.appendChild(el('span', 'am-label', 'Extra classes'));
    tags.concat(others).forEach(function (t) { tagBox.appendChild(t.row); });
    wrap.appendChild(tagBox);
    showDamage(damage.value); showRange(range.value); showAction(action.value);
    return { node: wrap, read: function () {
      return [].concat(damage.value ? [damage.value] : [], range.value ? [range.value] : [], [action.value],
        tags.concat(others).filter(function (t) { return t.row.box.checked; }).map(function (t) { return t.name; }));
    } };
  }

  function chakraPicker(cost) {
    var wrap = el('div', 'am-energy');
    var rows = [];
    function add(value) {
      var node = select(CHAKRA, value || 'random');
      var line = el('div', 'am-energy-row');
      line.append(node, button('Remove', 'am-small', function () { rows.splice(rows.indexOf(node), 1); wrap.removeChild(line); touch(); }));
      rows.push(node);
      wrap.insertBefore(line, more);
    }
    var more = button('Add chakra', 'am-small', function () { if (rows.length < 5) { add('random'); touch(); } });
    wrap.appendChild(more);
    (cost || []).forEach(add);
    return { node: field('Cost', wrap, 'No chakra at all means the skill is free.', 'The chakra the skill costs. Random means any type can pay.'), read: function () { return rows.map(function (r) { return r.value; }); } };
  }

  function skillEditor(skill, index, marks, baseSkill, canKeep) {
    var set = el('fieldset', 'am-skill');
    set.appendChild(el('legend', '', 'Skill ' + (index + 1) + (skill.name ? ': ' + skill.name : '')));
    var name = input(skill.name); name.maxLength = 60;
    var picture = skill.picture || '';
    var description = area(skill.description, 3);
    var cost = chakraPicker(skill.cost);
    var cooldown = input(skill.cooldown || 0, 'number'); cooldown.min = 0; cooldown.max = 10;
    var target = select(C.targets.map(function (t) { return { value: t.id, name: t.name }; }), skill.target || 'enemy', showTarget);
    var targetHint = hint('');
    function showTarget(v) { var t = C.targets.find(function (x) { return x.id === v; }); targetHint.textContent = t ? t.text : ''; }
    showTarget(target.value);
    var classes = classPicker(skill.classes, Boolean(skill.keep));
    var items = [];
    var holder = el('div', 'am-effects');
    function redraw() { holder.replaceChildren.apply(holder, items.map(function (i) { return i.node; })); }
    (skill.effects || []).forEach(function (e) { items.push(effectEditor(e, items, redraw, marks)); });
    redraw();
    var write = button('Write the description for me', '', function () {
      var draft = read();
      var made = { target: draft.target, effects: draft.effects.map(Made.cleanEffect).filter(Boolean) };
      description.value = Made.describe(made) || description.value;
      touch();
    });
    var build = el('div', 'am-build');
    build.append(field('Target', target, '', 'Who the player aims the skill at. Each effect then lands on that target, or on whoever its "Lands on" says.'), targetHint,
      el('span', 'am-label', 'Effects (they happen from top to bottom)'), holder,
      button('Add another effect', '', function () { if (items.length >= 12) return; items.push(effectEditor({ type: 'damage', amount: 20 }, items, redraw, marks)); redraw(); touch(); }), write);
    var keep = null;
    var keptNote = el('p', 'am-kept-note', 'This skill plays exactly as it does in the game now. Only its name, description, picture, classes, cost and cooldown change. Untick "Keep how it plays now" to rebuild it from effects instead.');
    if (canKeep) {
      keep = check('Keep how it plays now', skill.keep, 'Ticked: only the name, text, picture, classes, cost and cooldown change. Unticked: rebuild the skill from effects below (it starts with one damage effect).');
      keep.box.addEventListener('change', function () {
        if (!keep.box.checked && !items.length) { items.push(effectEditor({ type: 'damage', amount: 20 }, items, redraw, marks)); redraw(); }
        showMode();
      });
    }
    function showMode() { var kept = Boolean(keep && keep.box.checked); build.hidden = kept; keptNote.hidden = !kept; }
    var now = baseSkill ? el('details', 'am-details') : null;
    if (now) {
      now.appendChild(el('summary', '', 'How this skill reads in the game now'));
      now.appendChild(el('p', 'am-help', baseSkill.name + ': ' + (baseSkill.description || '') + ' (' + (baseSkill.classes || '') + ' Cooldown ' + baseSkill.cooldown + '.)'));
    }
    set.append(field('Name', name));
    if (now) set.appendChild(now);
    if (keep) set.appendChild(keep);
    set.append(pictureField('Picture', picture || (baseSkill && baseSkill.picture) || '', function (p) { picture = p; }, baseSkill ? 'Leave it to keep the picture it has now.' : 'Leave it empty to use the face picture.'),
      field('Description', description, baseSkill ? 'Leave it blank and it is written from the effects (or, for a kept skill, the game\'s text stays).' : 'Leave it blank and it is written from the effects.'), cost.node,
      field('Cooldown (turns)', cooldown, '', 'How many of the user\'s own turns the skill waits before it can be used again. 0 means every turn.'),
      classes.node, keptNote, build);
    showMode();
    function read() {
      return { name: name.value, picture: picture, description: description.value, cost: cost.read(), cooldown: cooldown.value,
        target: target.value, classes: classes.read(), keep: Boolean(keep && keep.box.checked), effects: items.map(function (i) { return i.read(); }) };
    }
    return { node: set, read: read };
  }

  function missionEditor(m) {
    var set = el('fieldset', 'am-skill');
    set.appendChild(el('legend', '', 'How players get this character'));
    var on = check('Unlock with a mission', m.on, 'Unticked: everyone has this character. Ticked: players unlock them only by finishing this mission (admins always have every character).');
    var rows = el('div', 'am-mission');
    var name = input(m.name || ''); name.maxLength = 80;
    var category = select(C.missionCategories.map(function (c) { return { value: c, name: c }; }), m.category || C.missionCategories[0]);
    var rank = select(C.ranks.map(function (r, i) { return { value: String(i), name: r }; }), String(m.rank != null ? m.rank : 1));
    var kind = select([{ value: 'wins', name: 'Win battles' }, { value: 'streak', name: 'Win battles in a row' }], m.streak ? 'streak' : 'wins');
    var goal = input(m.goal || 4, 'number'); goal.min = 1; goal.max = 20;
    var choices = [{ value: '', name: '(none)' }].concat(state.roster.filter(function (c) { return c.playable; }).map(function (c) { return { value: c.id, name: c.name }; }));
    var picks = [0, 1, 2].map(function (i) { return select(choices, (m.fighters || [])[i] || ''); });
    var pickBox = el('div', 'am-energy');
    picks.forEach(function (p) { pickBox.appendChild(p); });
    rows.append(field('Mission name', name), field('Category', category, '', 'Where it is listed on the Missions page.'),
      field('Rank needed', rank, '', 'Players below this rank can see the mission but can\'t make progress on it.'),
      field('Goal', kind, '', '"In a row" starts over when the player loses a battle with one of the characters below.'),
      field('How many battles', goal, '1 to 20.'),
      field('Won with any of these characters (up to three)', pickBox, '', 'A win counts when one of these characters is in the player\'s team at the start of the battle.'));
    function show() { rows.hidden = !on.box.checked; }
    on.box.addEventListener('change', show);
    set.append(on, rows);
    show();
    return { node: set, read: function () {
      return { on: on.box.checked, name: name.value, category: category.value, rank: rank.value, streak: kind.value === 'streak', goal: goal.value,
        fighters: picks.map(function (p) { return p.value; }).filter(Boolean) };
    } };
  }

  function openEntry(id) {
    say('Loading…');
    return api('/entries/' + encodeURIComponent(id)).then(function (json) { say(''); drawEntry(json.entry, json.base); }).catch(function (e) { say(e.message, true); });
  }

  function drawEntry(entry, base) {
    state.open = entry; state.dirty = false;
    var draft = entry.draft || {};
    var editable = entry.status === 'draft';
    var rework = entry.kind === 'rework';
    var form = el('form', 'am-form'); form.noValidate = true;
    form.appendChild(el('h2', '', rework ? 'Rework: ' + (draft.name || (base && base.name) || entry.of) : (draft.name || 'New character')));
    form.appendChild(el('p', 'am-help', STATUS[entry.status] + (entry.updatedBy ? ' · last saved by ' + entry.updatedBy : '') +
      (rework ? '. The game keeps the current version until this Rework is launched.' : '. Launching puts it straight into the game for everyone, with a news post.')));
    var problems = el('ul', 'am-problems');
    (entry.problems || []).forEach(function (p) { problems.appendChild(el('li', '', p)); });
    form.appendChild(problems);

    // Mark names this character uses, offered in the "Only if they have this mark" boxes.
    var marks = el('datalist'); marks.id = 'am-marks';
    (draft.skills || []).forEach(function (s) { (s.effects || []).forEach(function (e) { if (e.type === 'mark' && e.label) { var o = el('option'); o.value = e.label; marks.appendChild(o); } }); });
    form.appendChild(marks);

    var who = el('fieldset', 'am-skill'); who.appendChild(el('legend', '', 'Character'));
    var name = input(draft.name); name.maxLength = 80;
    var face = draft.face || '';
    var bio = area(draft.bio, 3);
    who.append(field('Name', name), pictureField('Face picture', face || (base && !face ? base.face : ''), function (p) { face = p; },
      rework ? 'Leave it to keep the face picture they have now.' : 'Needed before launching.'),
      field('Description', bio, 'Shown on the Characters & Skills page.'));
    form.appendChild(who);

    var canKeep = rework && base && base.canKeep;
    var skills = (draft.skills || []).map(function (s, i) { return skillEditor(s, i, marks, base && base.skills[i], canKeep); });
    skills.forEach(function (s) { form.appendChild(s.node); });
    // How players get the character: everyone has it, or an unlock mission (characters made here only; a character
    // from the code keeps the mission the code gives it).
    var mission = null;
    if (!rework || (base && !base.canKeep)) {
      mission = missionEditor(draft.mission || {});
      form.appendChild(mission.node);
    } else {
      var kept = el('fieldset', 'am-skill'); kept.appendChild(el('legend', '', 'Unlocking'));
      kept.appendChild(el('p', 'am-help', 'This character keeps the mission or store price it has now. Unlock missions can be set for characters made here.'));
      form.appendChild(kept);
    }
    var newsSet = el('fieldset', 'am-skill'); newsSet.appendChild(el('legend', '', 'News post'));
    var news = area(entry.newsText, 2);
    newsSet.appendChild(field('What the launch news post says', news, 'Blank: written for you. Every launch gets a news post with the skills shown as on the Characters & Skills page.'));
    form.appendChild(newsSet);
    if (!editable) form.querySelectorAll('input, select, textarea, .am-effect button, .am-energy button, .am-build button').forEach(function (n) { n.disabled = true; });

    function read() {
      return { draft: { name: name.value, face: face, bio: bio.value, skills: skills.map(function (s) { return s.read(); }),
        mission: mission ? mission.read() : null }, newsText: news.value };
    }
    function save() {
      return api('/entries/' + encodeURIComponent(entry.id), 'PUT', read()).then(function (json) {
        state.dirty = false; Object.assign(entry, json.entry);
        problems.replaceChildren.apply(problems, (json.entry.problems || []).map(function (p) { return el('li', '', p); }));
        return json.entry;
      });
    }
    var bar = el('div', 'am-bar');
    var explained = [];
    function act(label, className, run, about) {
      explained.push([label, about]);
      return button(label, className, function () {
        say('Working…');
        Promise.resolve().then(run).then(function (msg) { say(msg || 'Done.'); }).catch(function (e) { say(e.message + (e.problems ? ' ' + e.problems.join(' ') : ''), true); });
      });
    }
    if (editable) {
      bar.appendChild(act('Save', 'am-primary', function () { return save().then(function (e) { return e.problems.length ? 'Saved. Fix the points at the top before launching.' : 'Saved.'; }); },
        'Keeps your changes. Nothing reaches the game until it is launched.'));
      if (state.owner) bar.appendChild(act('Launch into the game', 'am-primary', function () {
        if (!window.confirm('Put this ' + (rework ? 'Rework' : 'character') + ' in the game for everyone now? A news post goes up too.')) return 'Not launched.';
        return save().then(function (e) { if (e.problems.length) throw new Error('Fix the points at the top first.'); return api('/entries/' + encodeURIComponent(entry.id) + '/launch', 'POST', {}); })
          .then(load).then(drawList).then(function () { return 'Launched. New battles have it now, and the news post is up. Players get it the next time the game loads.'; });
      }, 'Puts it in the game for everyone straight away and writes a news post. The game first tries it in a test battle; if that fails, nothing changes. A Rework replaces the version in the game now.'));
      bar.appendChild(act('Throw away', 'am-danger', function () {
        if (!window.confirm('Throw this draft away?')) return 'Kept.';
        return api('/entries/' + encodeURIComponent(entry.id), 'DELETE').then(load).then(drawList).then(function () { return 'Thrown away.'; });
      }, 'Deletes this draft for good.'));
    }
    if (entry.status === 'live') {
      if (state.owner && rework) bar.appendChild(act('Roll back to the version before', 'am-danger', function () {
        if (!window.confirm('Put the version before this Rework back in the game?')) return 'Kept.';
        return api('/entries/' + encodeURIComponent(entry.id) + '/rollback', 'POST', {}).then(load).then(drawList).then(function () { return 'Rolled back.'; });
      }, 'Puts the version from before this Rework back in the game, with a short news post.'));
      var madeHere = !rework || (base && base.made && !base.canKeep);
      if (state.owner && madeHere) bar.appendChild(act('Take out of the game', 'am-danger', function () {
        if (!window.confirm('Take this character out of the game?')) return 'Kept.';
        return api('/entries/' + encodeURIComponent(entry.id) + '/retire', 'POST', {}).then(load).then(drawList).then(function () { return 'Taken out of the game.'; });
      }, 'Removes this made character from the game, with a short news post. It stays in the list.'));
      form.appendChild(el('p', 'am-help', 'Characters made here are available to everyone. To change this one again, pick it under "Rework a character" on the list.'));
    }
    bar.appendChild(button('Back to the list', '', function () { if (state.dirty && !window.confirm('Leave without saving?')) return; load().then(drawList); }));
    if (!state.owner && (editable || entry.status === 'live')) form.appendChild(el('p', 'am-owner-note', editable ? 'Only kito can launch this into the game. Save it and kito can launch it.' : 'Only kito can roll this back or take it out of the game.'));
    form.appendChild(bar);
    var guide = el('details', 'am-details');
    guide.appendChild(el('summary', '', 'What do these buttons do?'));
    var list = el('ul', 'am-help');
    explained.forEach(function (pair) { var li = el('li'); li.append(el('b', '', pair[0] + ': '), document.createTextNode(pair[1])); list.appendChild(li); });
    guide.appendChild(list);
    form.appendChild(guide);
    box.replaceChildren(status, form);
    window.scrollTo(0, box.getBoundingClientRect().top + window.scrollY - 10);
  }

  window.addEventListener('beforeunload', function (event) { if (state.open && state.dirty) { event.preventDefault(); event.returnValue = ''; } });
  load().then(drawList).catch(function () {});
}());
