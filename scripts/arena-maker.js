/* Character Maker page for Comic Arena and Pokémon Arena (character-maker.html, pokemon-character-maker.html).
   Admins build a character, or rework one in the game, from every effect, target and class the battle engine
   knows (scripts/arena-maker-catalog.js), and kito launches it straight into the game (arena-maker.cjs). */
(function () {
  'use strict';
  var C = window.ArenaMaker;
  var ARENA = document.body.getAttribute('data-maker-arena') === 'pokemon' ? 'pokemon' : 'comic';
  var A = C.ARENAS[ARENA];
  var API = '/api/arena-maker/' + ARENA;
  var box = document.getElementById('maker');
  var state = { entries: [], roster: [], owner: false, dirty: false, open: null };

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
    var box = el('input'); box.type = 'checkbox'; box.checked = Boolean(on);
    box.addEventListener('change', touch);
    row.append(box, el('b', '', label));
    if (help) row.appendChild(hint(help));
    row.box = box;
    return row;
  }
  function api(path, method, body) {
    return fetch(API + path, {
      method: method || 'GET', credentials: 'same-origin', cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined,
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (json) {
        if (!response.ok) { var error = new Error(json.error || 'Something went wrong.'); error.problems = json.problems; throw error; }
        return json;
      });
    });
  }
  function upload(file) {
    return fetch('/api/arena-maker/art', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type }, body: file })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Upload failed.'); return j.path; }); });
  }
  var status = el('p', 'am-status');
  status.setAttribute('role', 'status');
  function say(text, bad) { status.textContent = text || ''; status.classList.toggle('is-bad', Boolean(bad)); }

  function load() {
    return Promise.all([api('/entries'), api('/roster')]).then(function (both) {
      state.entries = both[0].entries; state.owner = both[0].owner; state.roster = both[1].roster;
    }).catch(function (error) { say(error.message, true); });
  }

  var STATUS = { draft: 'Draft', live: 'In the game', replaced: 'Earlier version', 'rolled-back': 'Rolled back', retired: 'Taken out' };
  function drawList() {
    state.open = null; state.dirty = false;
    var wrap = el('div', 'am-list');
    var tools = el('div', 'am-tools');
    tools.appendChild(button('Make a new character', 'am-primary', function () {
      api('/entries', 'POST', { kind: 'new' }).then(function (json) { return openEntry(json.entry.id); }).catch(function (e) { say(e.message, true); });
    }));
    var pick = select([{ value: '', name: 'Rework a character…' }].concat(state.roster.map(function (c) { return { value: c.id, name: c.name }; })), '');
    tools.append(pick, button('Start the Rework', '', function () {
      if (!pick.value) return say('Pick a character to rework first.', true);
      api('/entries', 'POST', { kind: 'rework', of: pick.value }).then(function (json) { return openEntry(json.entry.id); })
        .catch(function (e) { if (e.message && /already has a Rework/.test(e.message)) say(e.message + ' Open it from Drafts.', true); else say(e.message, true); });
    }));
    wrap.appendChild(tools);
    wrap.appendChild(hint('A Rework starts from the character as they play now. The game keeps that version until the Rework is launched, and it can be rolled back.'));
    if (!state.owner) wrap.appendChild(el('p', 'am-owner-note', 'Only kito can launch characters into the game, roll back a Rework or take a character out. You can make, rework and save drafts, and kito launches them.'));
    [['Drafts', function (e) { return e.status === 'draft'; }], ['In the game from the maker', function (e) { return e.status === 'live'; }],
      ['Earlier versions', function (e) { return e.status !== 'draft' && e.status !== 'live'; }]].forEach(function (group) {
      var list = state.entries.filter(group[1]);
      var section = el('section', 'am-group');
      section.appendChild(el('h3', '', group[0] + ' (' + list.length + ')'));
      if (!list.length) section.appendChild(el('p', 'am-empty', 'None.'));
      list.forEach(function (entry) {
        var card = button('', 'am-card', function () { openEntry(entry.id); });
        var img = el('img'); img.alt = ''; img.src = entry.facePicture || '/assets/images/external-mirror/placeholder-face.png';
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

  function pictureField(label, current, onChange) {
    var row = el('div', 'am-picture');
    var img = el('img'); img.alt = ''; if (current) img.src = current;
    var file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif';
    var note = hint(current ? '' : 'None yet.');
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      note.textContent = 'Uploading…';
      upload(file.files[0]).then(function (path) { img.src = path; note.textContent = 'Saved with the character when you press Save.'; onChange(path); touch(); })
        .catch(function (error) { note.textContent = error.message; });
    });
    row.append(el('span', 'am-label', label), img, file, note);
    return row;
  }

  function paramField(param, value, states) {
    if (param.kind === 'bool') { var c = check(param.label, value); return { node: c, read: function () { return c.box.checked; } }; }
    var node;
    if (param.kind === 'select') node = select(param.options, value || param.options[0].value);
    else if (param.kind === 'energy') node = select(A.energy, value || 'Random');
    else if (param.kind === 'state') node = select([{ value: '', name: '(no condition)' }].concat(states), value || '');
    else if (param.kind === 'text') { node = input(value || ''); node.maxLength = param.max || 30; }
    else if (param.kind === 'classes') {
      var names = A.damage.map(function (d) { return d.name; }).concat(A.range.map(function (r) { return r.name; }));
      var wrap = el('div', 'am-multi'); wrap.appendChild(el('span', 'am-label', param.label));
      var boxes = names.map(function (name) { var row = check(name, (value || []).indexOf(name) !== -1); wrap.appendChild(row); return { name: name, box: row.box }; });
      return { node: wrap, read: function () { return boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.name; }); } };
    } else { node = input(value != null ? value : (param.optional ? '' : param.default), 'number'); node.min = param.min; node.max = param.max; }
    var help = param.kind === 'int' ? (param.optional ? 'Optional. ' : '') + param.min + ' to ' + param.max + (param.help ? '. ' + param.help : '') : param.help;
    return { node: field(param.label, node, help), read: function () { return node.value; } };
  }

  function effectEditor(effect, list, redraw, states, baseSkill) {
    var wrap = el('div', 'am-effect');
    var item;
    if (effect.type === 'keep') {
      // An effect written in code that the maker can't edit: kept exactly as it is, and can be moved or removed.
      var kept = baseSkill && baseSkill.effects && baseSkill.effects[effect.index];
      wrap.classList.add('is-kept');
      wrap.append(el('b', '', 'Effect kept as it is in the game'), hint(effect.summary || 'A special effect written for this character.'),
        hint('The maker can\'t change this one, because it was written by hand for this character. It stays exactly as it is unless you remove it.'));
      moves();
      item = { node: wrap, read: function () { return { type: 'keep', index: effect.index }; } };
      if (!kept && !effect.summary) wrap.appendChild(hint('This effect is missing from the game now and will be dropped.'));
      return item;
    }
    var parts = [];
    var typeHint = hint('');
    var params = el('div', 'am-params');
    var conditions = el('details', 'am-details');
    var scopeHint = hint('');
    var type = select(Object.keys(C.EFFECTS).map(function (key) { return { value: key, name: C.EFFECTS[key].name }; }), effect.type || 'damage', function () { effect = { type: type.value }; drawParams(); });
    var scope = select(C.SCOPES.map(function (s) { return { value: s.id, name: s.name }; }), effect.scope || 'target', showScope);
    function showScope(value) { var s = C.SCOPES.find(function (x) { return x.id === value; }); scopeHint.textContent = s ? s.text : ''; }
    function drawParams() {
      var spec = C.EFFECTS[type.value];
      typeHint.textContent = spec.text;
      parts = spec.params.map(function (param) { var made = paramField(param, effect[param.key], states); made.key = param.key; return made; });
      params.replaceChildren.apply(params, parts.map(function (p) { return p.node; }));
    }
    conditions.appendChild(el('summary', '', 'Conditions: only do this effect when… (optional)'));
    conditions.appendChild(el('p', 'am-help', 'Leave these blank and this effect always happens. Fill in one or more and it only happens when all of them are true. The skill\'s other effects still happen either way.'));
    var conds = C.CONDITIONS.map(function (param) { var made = paramField(param, effect[param.key], states); made.key = param.key; conditions.appendChild(made.node); return made; });
    if (C.CONDITIONS.some(function (p) { return effect[p.key] != null && effect[p.key] !== '' && effect[p.key] !== false; })) conditions.open = true;
    wrap.append(field('Effect', type, '', 'What this part of the skill does. Its explanation shows just below once picked, with the numbers it needs.'), typeHint,
      field('Lands on', scope, '', 'Who gets this effect. The target is whoever the player aims the skill at. The other choices pick people around the target or from your own team, so one skill can hurt the target and heal your team.'),
      scopeHint, params, conditions);
    moves();
    drawParams(); showScope(scope.value);
    item = { node: wrap, read: function () {
      var out = { type: type.value, scope: scope.value };
      if (effect.statusId) out.statusId = effect.statusId;
      parts.concat(conds).forEach(function (p) { var v = p.read(); if (v !== '' && v != null && v !== false) out[p.key] = v; });
      return out;
    } };
    return item;
    function moves() {
      var row = el('div', 'am-moves');
      row.appendChild(el('span', 'am-note', 'This effect:'));
      row.append(button('Move up', '', function () { var i = list.indexOf(item); if (i > 0) { list.splice(i, 1); list.splice(i - 1, 0, item); redraw(); touch(); } }),
        button('Move down', '', function () { var i = list.indexOf(item); if (i < list.length - 1) { list.splice(i, 1); list.splice(i + 1, 0, item); redraw(); touch(); } }),
        button('Remove effect', 'am-danger', function () { list.splice(list.indexOf(item), 1); redraw(); touch(); }));
      wrap.appendChild(row);
    }
  }

  function classPicker(classes) {
    var wrap = el('div', 'am-classes');
    var list = (classes || []).map(function (c) { return c === 'Action' ? 'Ongoing' : c; }); // Action is Ongoing's old name
    var has = function (name) { return list.indexOf(name) !== -1; };
    var damage = select(A.damage.map(function (d) { return { value: d.name, name: d.name }; }), A.damage.map(function (d) { return d.name; }).find(has) || A.damage[0].name, showDamage);
    var damageHint = hint('');
    function showDamage(v) { var d = A.damage.find(function (x) { return x.name === v; }); damageHint.textContent = d ? d.text : ''; }
    var range = A.range.length ? select([{ value: '', name: '(neither)' }].concat(A.range.map(function (r) { return { value: r.name, name: r.name }; })), A.range.map(function (r) { return r.name; }).find(has) || '') : null;
    var type = A.types ? select(A.types.map(function (t) { return { value: t, name: t }; }), A.types.find(has) || 'Normal') : null;
    var action = select(C.ACTIONS.map(function (a) { return { value: a, name: a }; }), C.ACTIONS.find(has) || 'Instant', showAction);
    var actionHint = hint('');
    function showAction(v) { actionHint.textContent = C.ACTION_TEXT[v] || ''; }
    var tags = C.TAGS.map(function (t) { return { name: t, row: check(t, has(t), C.TAG_TEXT[t]) }; });
    if (type) wrap.appendChild(field('Move type', type, '', 'The Pokémon type of this move. Type matchups and weather use it.'));
    wrap.append(field('Damage class', damage, '', 'What kind of skill it is. Effects that protect against or boost a class check this.'), damageHint);
    if (range) wrap.appendChild(field('Range', range, '', 'Melee or Ranged. Some effects only stop one of them.'));
    wrap.append(field('Action type', action, '', 'How long its effects last and what stops them.'), actionHint);
    var tagBox = el('div', 'am-multi'); tagBox.appendChild(el('span', 'am-label', 'Extra classes'));
    tags.forEach(function (t) { if (t.name !== 'Passive' || has('Passive')) tagBox.appendChild(t.row); });
    wrap.appendChild(tagBox);
    showDamage(damage.value); showAction(action.value);
    return { node: wrap, read: function () {
      return [].concat(type ? [type.value] : [], [damage.value], range && range.value ? [range.value] : [], [action.value],
        tags.filter(function (t) { return t.row.box.checked; }).map(function (t) { return t.name; }));
    } };
  }

  function energyPicker(energy) {
    var wrap = el('div', 'am-energy');
    var rows = [];
    function add(value) {
      var node = select(A.energy, value || 'Random');
      var line = el('div', 'am-energy-row');
      line.append(node, button('Remove', 'am-small', function () { rows.splice(rows.indexOf(node), 1); wrap.removeChild(line); touch(); }));
      rows.push(node);
      wrap.insertBefore(line, more);
    }
    var more = button('Add energy', 'am-small', function () { if (rows.length < 4) { add('Random'); touch(); } });
    wrap.appendChild(more);
    (energy || []).forEach(add);
    return { node: field('Cost', wrap, 'No energy at all means the skill is free.', 'The energy the skill costs. Random means any colour can pay.'), read: function () { return rows.map(function (r) { return r.value; }); } };
  }

  function skillEditor(skill, index, states, baseSkill) {
    var set = el('fieldset', 'am-skill');
    set.appendChild(el('legend', '', 'Skill ' + (index + 1) + (skill.name ? ': ' + skill.name : '')));
    var name = input(skill.name); name.maxLength = 40;
    var picture = skill.skillimage || '';
    var description = area(skill.skilldescription, 3);
    var cost = energyPicker(skill.energy);
    var cooldown = input(skill.cooldown || 0, 'number'); cooldown.min = 0; cooldown.max = 10;
    var target = select(C.TARGETS.map(function (t) { return { value: t.id, name: t.name }; }), skill.target || 'single-enemy', showTarget);
    var targetHint = hint('');
    function showTarget(v) { var t = C.TARGETS.find(function (x) { return x.id === v; }); targetHint.textContent = t ? t.text : ''; }
    showTarget(target.value);
    var classes = classPicker(skill.classes);
    var items = [];
    var holder = el('div', 'am-effects');
    function redraw() { holder.replaceChildren.apply(holder, items.map(function (i) { return i.node; })); }
    (skill.effects || []).forEach(function (e) { items.push(effectEditor(e, items, redraw, states, baseSkill)); });
    redraw();
    var write = button('Write the description for me', '', function () {
      var draft = read();
      var made = C.cleanSkill(draft, { arena: ARENA, characterId: 'preview', skillIndex: index, base: baseSkill }, []);
      description.value = C.describe(made, made.maker) || description.value;
      touch();
    });
    set.append(field('Name', name), pictureField('Picture', picture, function (p) { picture = p; }),
      field('Description', description, 'Leave it blank and it is written from the effects.'), write, cost.node,
      field('Cooldown (turns)', cooldown, '', 'How many of your own turns the skill waits before it can be used again. 0 means every turn.'),
      field('Target', target, '', 'Who the player aims the skill at. Each effect then lands on that target, or on whoever its Lands on says.'), targetHint,
      classes.node, el('span', 'am-label', 'Effects (they happen from top to bottom)'), holder,
      button('Add another effect', '', function () { if (items.length >= 8) return; items.push(effectEditor({ type: 'damage', amount: 20 }, items, redraw, states, baseSkill)); redraw(); touch(); }));
    function read() {
      return { id: skill.id, name: name.value, skillimage: picture, skilldescription: description.value, energy: cost.read(), cooldown: cooldown.value,
        target: target.value, classes: classes.read(), effects: items.map(function (i) { return i.read(); }) };
    }
    return { node: set, read: read };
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
    form.appendChild(el('h2', '', rework ? 'Rework: ' + (draft.name || entry.of) : (draft.name || 'New character')));
    form.appendChild(el('p', 'am-help', STATUS[entry.status] + (entry.updatedBy ? ' · last saved by ' + entry.updatedBy : '') +
      (rework ? '. The game keeps the current version until this Rework is launched.' : '. Launching puts it straight into the game with a news post.')));
    var problems = el('ul', 'am-problems');
    (entry.problems || []).forEach(function (p) { problems.appendChild(el('li', '', p)); });
    form.appendChild(problems);

    var who = el('fieldset', 'am-skill'); who.appendChild(el('legend', '', ARENA === 'pokemon' ? 'Pokémon' : 'Character'));
    var name = input(draft.name); name.maxLength = 40;
    var face = draft.facePicture || '';
    var description = area(draft.description, 3);
    var role = input(draft.role); role.maxLength = 40;
    var roleCategory = select(A.roles.map(function (r) { return { value: r, name: r }; }), draft.roleCategory || A.roles[0]);
    who.append(field('Name', name), pictureField('Face picture', face, function (p) { face = p; }), field('Description', description),
      field('Role', role, 'Shown on the character page, like "Ranged damage".'),
      field('Role group', roleCategory, '', 'Used to sort characters and pick computer teams.'));
    var universe = null; var types = null;
    if (ARENA === 'comic') { universe = select(A.universes, draft.universe || 'other'); who.appendChild(field('Universe', universe, '', 'Which comic world they come from. Character select groups characters by it.')); }
    else {
      types = el('div', 'am-multi'); types.appendChild(el('span', 'am-label', 'Types (one or two)'));
      types.boxes = A.types.map(function (t) { var row = check(t, (draft.types || []).indexOf(t) !== -1); types.appendChild(row); return { name: t, box: row.box }; });
      types.appendChild(hint('The Pokémon\'s own types: they change how much damage it takes from each move type.'));
      who.appendChild(types);
    }
    form.appendChild(who);

    var bodyForStates = { skills: (draft.skills || []).map(function (s, i) {
      var b = base && base.skills && base.skills.find(function (x) { return x.id === s.id; });
      return b || { name: s.name, effects: [] };
    }) };
    var states = C.statesOf(bodyForStates);
    (draft.skills || []).forEach(function (s, i) { (s.effects || []).forEach(function (e, j) {
      if (e && e.type && C.EFFECTS[e.type] && C.EFFECTS[e.type].lasting && e.statusId && !states.some(function (x) { return x.value === e.statusId; })) {
        states.push({ value: e.statusId, name: (s.name || 'Skill ' + (i + 1)) + ': ' + (e.label || C.EFFECTS[e.type].name) });
      }
    }); });
    var skills = (draft.skills || []).map(function (s, i) {
      var b = base && base.skills && base.skills.find(function (x) { return x.id === s.id; });
      return skillEditor(s, i, states, b);
    });
    skills.forEach(function (s) { form.appendChild(s.node); });
    var addSkill = null;
    if (!rework) addSkill = button('Add a fifth skill', '', function () { if (skills.length >= 8) return; var s = skillEditor({ name: '', energy: ['Random'], effects: [{ type: 'damage', amount: 20 }] }, skills.length, states, null); skills.push(s); form.insertBefore(s.node, newsSet); touch(); });
    var newsSet = el('fieldset', 'am-skill'); newsSet.appendChild(el('legend', '', 'News post'));
    var news = area(entry.newsText, 2);
    newsSet.appendChild(field('What the launch news post says', news, 'Blank: written for you. Every launch gets a news post with the skills.'));
    if (addSkill && editable) form.appendChild(addSkill);
    form.appendChild(newsSet);
    if (!editable) form.querySelectorAll('input, select, textarea, .am-effect button, .am-energy button').forEach(function (n) { n.disabled = true; });

    function read() {
      return { draft: { id: draft.id, name: name.value, facePicture: face, description: description.value, role: role.value, roleCategory: roleCategory.value,
        universe: universe ? universe.value : 'pokemon', types: types ? types.boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.name; }) : [],
        skills: skills.map(function (s) { return s.read(); }) }, newsText: news.value };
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
    var missionPage = ARENA === 'pokemon' ? '/pokemon-editmission' : '/editmission';
    if (editable) {
      bar.appendChild(act('Save', 'am-primary', function () { return save().then(function (e) { return e.problems.length ? 'Saved. Fix the points at the top before launching.' : 'Saved.'; }); },
        'Keeps your changes. Nothing reaches the game until it is launched.'));
      if (state.owner) bar.appendChild(act('Launch into the game', 'am-primary', function () {
        if (!window.confirm('Put this ' + (rework ? 'Rework' : 'character') + ' in the game for everyone now? A news post goes up too.')) return 'Not launched.';
        return save().then(function (e) { if (e.problems.length) throw new Error('Fix the points at the top first.'); return api('/entries/' + encodeURIComponent(entry.id) + '/launch', 'POST', {}); })
          .then(load).then(drawList).then(function () { return 'Launched. New battles have it now, and the news post is up.'; });
      }, 'Puts it in the game for everyone straight away and writes a news post. A Rework replaces the version in the game now.'));
      bar.appendChild(act('Throw away', 'am-danger', function () {
        if (!window.confirm('Throw this draft away?')) return 'Kept.';
        return api('/entries/' + encodeURIComponent(entry.id), 'DELETE').then(load).then(drawList).then(function () { return 'Thrown away.'; });
      }, 'Deletes this draft for good.'));
    }
    if (entry.status === 'live') {
      var mission = button('Make or edit its mission', '', function () { window.open(missionPage, '_blank'); });
      bar.appendChild(mission);
      explained.push(['Make or edit its mission', 'Opens the mission editor in a new tab, where its unlock mission and objectives can be set. The character is in the list there now that it is in the game.']);
      if (state.owner && rework) bar.appendChild(act('Roll back to the version before', 'am-danger', function () {
        if (!window.confirm('Put the version before this Rework back in the game?')) return 'Kept.';
        return api('/entries/' + encodeURIComponent(entry.id) + '/rollback', 'POST', {}).then(load).then(drawList).then(function () { return 'Rolled back.'; });
      }, 'Puts the version from before this Rework back in the game, with a short news post.'));
      if (state.owner && !rework) bar.appendChild(act('Take out of the game', 'am-danger', function () {
        if (!window.confirm('Take this character out of the game?')) return 'Kept.';
        return api('/entries/' + encodeURIComponent(entry.id) + '/retire', 'POST', {}).then(load).then(drawList).then(function () { return 'Taken out of the game.'; });
      }, 'Removes this made character from the game, with a short news post. It stays in the list.'));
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
  load().then(drawList);
}());
