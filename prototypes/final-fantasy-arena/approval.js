'use strict';
const $ = (id) => document.getElementById(id);
const make = (tag, parent, text, cls) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
};
function picture(parent, src, alt = '', cls = 'face') {
  const img = make('img', parent, null, cls);
  img.src = src;
  img.alt = alt;
}
function field(parent, label, obj, key, kind = 'text', options) {
  const box = make('label', parent, label);
  const el = make(options ? 'select' : kind === 'textarea' ? 'textarea' : 'input', box);
  if (options) for (const [value, name] of options) make('option', el, name).value = value;
  else if (kind !== 'textarea') el.type = kind;
  if (kind === 'number') el.min = 0;
  el.value = obj[key] ?? '';
  el.oninput = () => {
    obj[key] =
      kind === 'number'
        ? el.valueAsNumber
        : kind === 'boolean'
          ? el.value === ''
            ? undefined
            : el.value === 'true'
          : el.value;
    dirty = true;
  };
  return el;
}
function button(parent, label, action, cls) {
  const b = make('button', parent, label, cls);
  b.onclick = async () => {
    b.disabled = true;
    try {
      await action();
    } catch (error) {
      $('notice').textContent = error.message;
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
function details(parent, title) {
  const d = make('details', parent);
  make('summary', d, title);
  return d;
}
let entries,
  team,
  dirty = false;
async function api(path = '', body, method = 'PUT') {
  const response = await fetch(
    'maker/approval' + path,
    body ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {},
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Could not save.');
  return data;
}
function preview(parent, f) {
  const spec = f.sprite;
  const names = Object.keys(spec.frames);
  const path = (key) =>
    spec.sheets?.[key] || spec.base + key + '.png' + (spec.assetVersion ? '?v=' + spec.assetVersion : '');
  if (f.id === 'ranger') {
    const video = make('video', parent);
    video.src = 'art/ranger-review.mp4?v=2';
    video.controls = true;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.autoplay = true;
  } else {
    // Play uploaded Maker strips in sequence without requiring an extra video upload.
    const canvas = make('canvas', parent);
    canvas.width = spec.w;
    canvas.height = spec.h;
    const ctx = canvas.getContext('2d');
    let i = 0,
      j = 0,
      playing = true;
    const img = new Image();
    img.src = path(names[0]);
    const timer = setInterval(() => {
      if (!canvas.isConnected) return clearInterval(timer);
      if (!playing || !img.naturalWidth) return;
      ctx.clearRect(0, 0, spec.w, spec.h);
      ctx.drawImage(img, spec.w * j, 0, spec.w, spec.h, 0, 0, spec.w, spec.h);
      if (++j >= spec.frames[names[i]]) {
        j = 0;
        i = (i + 1) % names.length;
        img.src = path(names[i]);
      }
    }, 150);
    const toggle = button(parent, 'Pause', () => {
      playing = !playing;
      toggle.textContent = playing ? 'Pause' : 'Play';
    });
  }
  const d = details(parent, 'Inspect individual frames');
  const state = { key: names[0] };
  const select = field(
    d,
    'Animation',
    state,
    'key',
    'text',
    names.map((key, i) => [
      key,
      (key.endsWith('-shot')
        ? 'Projectile ' + (i - 4) / 2
        : f.id === 'ranger' && i >= 5 && i <= 17
          ? 'Aimed Arrow ' + (i - 3) / 2
          : key) +
        ' · ' +
        spec.frames[key] +
        ' frames',
    ]),
  );
  const stage = make('canvas', d, null, 'frame-stage');
  const controls = make('div', d, null, 'frame-controls');
  const previous = make('button', controls, '‹ Previous');
  const count = make('output', controls);
  const next = make('button', controls, 'Next ›');
  const backdrop = make('select', controls);
  backdrop.setAttribute('aria-label', 'Frame background');
  for (const [value, label] of [
    ['dark', 'Dark'],
    ['light', 'Light'],
    ['teal', 'Teal'],
    ['grid', 'Checkerboard'],
  ]) {
    make('option', backdrop, label).value = value;
  }
  backdrop.oninput = () => {
    stage.dataset.backdrop = backdrop.value;
  };
  const strip = make('div', d, null, 'frames');
  let current = 0,
    image;
  function drawFrame(index) {
    const total = spec.frames[select.value];
    current = (index + total) % total;
    const { width: w, height: h } = stage;
    const ctx = stage.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (image.naturalWidth) ctx.drawImage(image, current * w, 0, w, h, 0, 0, w, h);
    count.textContent = current + 1 + ' / ' + total;
    stage.setAttribute('aria-label', select.selectedOptions[0].textContent + ', frame ' + (current + 1));
    [...strip.children].forEach((item, i) => item.setAttribute('aria-pressed', String(i === current)));
    const selected = strip.children[current];
    if (
      selected.offsetLeft < strip.scrollLeft ||
      selected.offsetLeft + selected.offsetWidth > strip.scrollLeft + strip.clientWidth
    )
      strip.scrollLeft = selected.offsetLeft;
  }
  previous.onclick = () => drawFrame(current - 1);
  next.onclick = () => drawFrame(current + 1);
  select.oninput = () => {
    strip.replaceChildren();
    const key = select.value;
    const { w, h } = spec.overlays?.[key] || spec;
    stage.width = w;
    stage.height = h;
    const source = new Image();
    image = source;
    for (let i = 0; i < spec.frames[key]; i++) {
      const frame = make('button', strip);
      frame.setAttribute('aria-label', 'Frame ' + (i + 1));
      frame.onclick = () => drawFrame(i);
      const thumb = make('canvas', frame);
      thumb.width = w;
      thumb.height = h;
    }
    source.onload = () => {
      if (source !== image) return;
      [...strip.children].forEach((item, i) =>
        item.firstChild.getContext('2d').drawImage(source, i * w, 0, w, h, 0, 0, w, h),
      );
      drawFrame(current);
    };
    source.onerror = () => {
      if (source === image) count.textContent = 'Frame unavailable';
    };
    source.src = path(key);
    drawFrame(0);
  };
  select.oninput();
}
function arrows(parent, e) {
  for (const { key, description: text } of arrowDetails(e)) {
    const row = make('div', parent, null, 'arrow');
    picture(row, 'art/smooth/ranger-' + key + '.jpg', key + ' arrow');
    make('p', row, text.replaceAll('1 turn(s)', '1 turn').replaceAll('turn(s)', 'turns'));
  }
}
function skillCard(grid, skill, passive = false) {
  const card = make('article', grid);
  const row = make('div', card, null, 'row');
  picture(row, skill.icon.replace(/^art\/((?:ranger|sora|garland)-.*)-px36.png$/, 'art/smooth/$1.jpg'));
  const title = make('div', row);
  make('h3', title, skill.name);
  make('small', title, passive ? 'PASSIVE · INSTANT' : skill.classes.join(' · '));
  if (!passive)
    make(
      'p',
      card,
      'Cost · ' + (skill.cost.join(' + ') || 'Free') + '   /   Cooldown · ' + (skill.cooldown || 'None'),
      'meta',
    );
  make('p', card, skill.description);
  const e = skill.effects?.[0];
  if (e?.type === 'aimedArrow') arrows(card, e);
  const form = details(card, 'Edit ' + (passive ? 'passive' : 'skill & balance'));
  if (!passive) field(form, 'Skill name', skill, 'name');
  field(form, 'Description', skill, 'description', 'textarea');
  if (passive) return;
  field(form, 'Cooldown', skill, 'cooldown', 'number');
  for (const key of ['cost', 'classes']) {
    const input = field(
      form,
      key === 'cost' ? 'Aether types, comma separated. Leave blank for free.' : 'Classes, comma separated',
      skill,
      key,
    );
    input.oninput = () => {
      dirty = true;
      skill[key] = input.value
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    };
  }
  for (const effect of skill.effects) {
    const fields = make('div', form, null, 'fields');
    for (const [k, v] of Object.entries(effect))
      if (typeof v === 'number') {
        const name = k.replace(/([A-Z])/g, ' $1').replace('Pct', '%');
        const input = field(fields, name[0].toUpperCase() + name.slice(1), effect, k, 'number');
        if (
          effect.type === 'aimedArrow' &&
          ['iron', 'fire', 'ice', 'lightning', 'earth', 'holy', 'demon'].includes(k)
        ) {
          input.parentNode.firstChild.textContent = 'Damage';
          const img = new Image(36, 36);
          img.src = 'art/smooth/ranger-' + k + '.jpg';
          img.alt = k;
          input.parentNode.prepend(img);
        }
      }
  }
}
function show(entry) {
  dirty = false;
  const f = structuredClone(entry.fighter);
  const root = $('review');
  root.replaceChildren();
  for (const [i, b] of [...$('tabs').children].entries()) b.classList.toggle('active', entries[i] === entry);
  const hero = make('section', root, null, 'hero');
  const intro = make('div', hero);
  picture(intro, ['ranger', 'sora', 'garland'].includes(f.id) ? `art/smooth/${f.id}-full-body.jpg` : f.render || f.portrait, '', 'portrait');
  make(
    'small',
    intro,
    {
      pending: 'IN REVIEW',
      art: 'IN REVIEW',
      waiting: 'APPROVED · HELD',
      changes: 'NEEDS WORK',
      scheduled: 'SCHEDULED',
      live: 'RELEASED',
    }[entry.status],
  );
  make('h2', intro, f.name);
  if (entry.privateReview) make('p', intro, 'Available for administrator review. Kito can also try Ranger in private practice.', 'meta');
  f.hpMax ??= 100;
  make('p', intro, f.hpMax + ' HP · ' + f.job, 'meta');
  make('p', intro, f.description);
  const edit = details(intro, 'Edit character');
  field(edit, 'Max HP', f, 'hpMax', 'number');
  field(edit, 'Description', f, 'description', 'textarea');
  preview(make('div', hero), f);
  const grid = make('div', root, null, 'grid');
  f.skills.forEach((s) => skillCard(grid, s));
  f.skills.filter(s => s.sequence || s.chaosForms).flatMap(s => s.tools).forEach((s) => skillCard(grid, s));
  if (f.passive) skillCard(grid, f.passive, true);
  const box = make('section', root);
  if (['scheduled', 'live', 'retired', 'replaced'].includes(entry.status)) {
    root.querySelectorAll('input,textarea').forEach((el) => (el.disabled = true));
    make(
      'h3',
      box,
      entry.status === 'scheduled'
        ? 'Scheduled for ' + new Date(entry.releaseAt).toLocaleString()
        : 'Review closed',
    );
    if (f.mission) make('p', box, f.mission.name + ' · ' + f.mission.text);
    return;
  }
  if (f.id === 'ranger') {
    make('h3', box, 'Combat rules');
    field(box, 'After the opening shot', f, 'allowIron', 'boolean', [
      ['', 'Choose ammunition pool'],
      ['false', 'Only the six elemental arrows'],
      ['true', 'Iron can return too'],
    ]);
    field(box, 'Ricochet timing', f, 'immediateBounce', 'boolean', [
      ['', 'Choose hit timing'],
      ['false', 'Damage and mark next turn'],
      ['true', 'Damage now, mark next turn'],
    ]);
  }
  make('h3', box, 'Unlock mission');
  if (f.mission?.each) {
    make('h4', box, f.mission.name);
    make('p', box, f.mission.text);
  } else {
    make('p', box, f.missionOptional ? 'Leave blank to make this character available from the start.' : 'Required for release. Wins count in Ranked and Quick battles.');
    const m = (f.mission ||= {});
    m.character = m.characters?.[0] || '';
    const fields = make('div', box, null, 'fields');
    field(fields, 'Mission name', m, 'name');
    field(fields, 'Wins', m, 'wins', 'number');
    field(fields, 'Required teammate', m, 'character', 'text', [
      ['', 'Choose teammate'],
      ...team.map((t) => [t.id, t.name]),
    ]);
  }
  const decision = make('section', root);
  make('h3', decision, 'Review decision');
  if (['sora', 'garland'].includes(f.id)) {
    const name = f.name.split(' (')[0];
    button(decision, `Try ${name} in a practice battle`, () => window.open(`/fantasy-arena/?try=approval-${f.id}`, '_blank', 'noopener'));
  }
  for (const h of entry.history || [])
    make('p', decision, h.by + ' · ' + new Date(h.date).toLocaleString() + ' — ' + h.comment);
  const note = {};
  field(decision, 'Feedback (required for needs work)', note, 'comment', 'textarea');
  make(
    'p',
    decision,
    'Save edits returns the character to review. Check the skill descriptions after changing any numbers.',
  );
  const actions = make('div', decision, null, 'actions');
  for (const [action, label] of [
    ['pending', 'Save edits'],
    ['changes', 'Not approved, needs work'],
    ['waiting', 'Approved, but release will wait'],
    ['live', 'Approved, release now with news post'],
  ]) {
    if (entry.privateReview && action === 'live') continue;
    button(
      actions,
      label,
      async () => {
        if (action === 'live' && !confirm('Release ' + f.name + ' and publish the news post now?')) return;
        await api('/' + (entry._id?.startsWith('approval-') ? f.id : entry._id || f.id), {
          action,
          revision: entry.revision,
          fighter: f,
          comment: note.comment,
        });
        await load(f.id, 'Saved · ' + label);
      },
      action === 'live' ? 'primary' : '',
    );
  }
}
function queue() {
  const box = $('queue');
  box.replaceChildren();
  make('h2', box, 'Release queue');
  const ready = entries.filter((e) => e.status === 'waiting' && !e.privateReview);
  const selected = new Set();
  for (const e of ready) {
    const label = make('label', box);
    const check = make('input', label);
    check.type = 'checkbox';
    check.disabled = !e.fighter.mission && !e.fighter.missionOptional;
    check.onchange = () => (check.checked ? selected.add(e) : selected.delete(e));
    label.append(' ' + e.fighter.name + (check.disabled ? ' · Add a mission first' : ''));
  }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  async function batch(action, list, when, group) {
    if (dirty) throw Error('Save your character edits first.');
    if (!list.length) throw Error('Select at least one approved character.');
    if (action === 'schedule' && !(Date.parse(when) > Date.now())) throw Error('Choose a future date and time.');
    if (
      !confirm(
        action.toUpperCase() +
          ' · ' +
          list.map((e) => e.fighter.name).join(', ') +
          (when ? ' · ' + new Date(when).toLocaleString() + ' ' + zone : '') +
          '?',
      )
    )
      return;
    await api(
      '/batch',
      { action, items: list.map((e) => ({ id: e._id, revision: e.revision })), when, group },
      'POST',
    );
    await load(null, 'Release queue updated.');
  }
  if (ready.length) {
    const time = field(box, 'Release date and time · ' + zone, {}, 'time', 'datetime-local');
    time.oninput = null;
    const actions = make('div', box, null, 'actions');
    button(actions, 'Schedule selected', () =>
      batch('schedule', [...selected], time.value ? new Date(time.value).toISOString() : null),
    );
    button(actions, 'Release selected now with news', () => batch('release', [...selected]));
  } else make('p', box, 'Approve and hold characters to release them together.');
  for (const group of new Set(entries.filter((e) => e.status === 'scheduled').map((e) => e.batch))) {
    const list = entries.filter((e) => e.batch === group);
    make(
      'p',
      box,
      list.map((e) => e.fighter.name).join(', ') +
        ' · ' +
        new Date(list[0].releaseAt).toLocaleString() +
        ' ' +
        zone,
    );
    button(box, 'Cancel schedule and hold', () => batch('cancel', list, null, group));
  }
}
async function load(id, message = '') {
  ({ entries, team } = await api());
  $('tabs').replaceChildren();
  for (const entry of entries)
    button($('tabs'), entry.fighter.name, () => {
      if (!dirty || confirm('Discard unsaved edits?')) show(entry);
    });
  if (!entries.length) {
    dirty = false;
    $('review').replaceChildren();
    $('queue').replaceChildren();
    $('notice').textContent = [message, 'No characters awaiting approval.'].filter(Boolean).join(' ');
    return;
  }
  show(entries.find((e) => e.fighter.id === id) || entries[0]);
  queue();
  $('notice').textContent = message;
}
load().catch((e) => ($('notice').textContent = e.message));
