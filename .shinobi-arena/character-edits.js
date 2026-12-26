'use strict';

// Character edits made on the website editor (/shinobi-editor). They live in the database and are laid on top of
// the characters written in code, both on the server (real battles, website pages) and in the game client.
//
// One edit per character: { id, name?, bio?, face?, role?, skills: { <skill index>: { name?, description?, classes?,
// cooldown?, cost?, picture?, numbers?: [{ kind, from, to }] } } }. Only fields that differ from the code are kept,
// so later code changes to anything the editor never touched still come through.
//
// Each edit also remembers what the code said for every field it changes (edit.from). If the code's text for that
// field changes later, the code's newer version wins and that one edited field is skipped; fields the code hasn't
// changed since stay as edited. (Names, bios, roles, skill names, descriptions, classes, cooldowns and costs.)
//
// Roles: the role an edit picks replaces the role set in roles.js, until roles.js gives that character a new role
// (then the code's newer role wins, the same as the text fields). roles.js asks roleFor() when it names a role.
//
// Numbers: what a skill does in battle is code, so a number edit swaps the amount at the moment it happens.
// "damage 20 → 25" means: when this skill makes its user deal 20 damage, they deal 25 instead (before the
// target's reductions and other modifiers). Kinds: damage, heal, reduction (damage reduction), defense
// (destructible defense).
globalThis.ShinobiCharacterEdits = (() => {
  const chakraIcons = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const kinds = ['damage', 'heal', 'reduction', 'defense'];
  let pristine = null;
  let numbers = new Map();
  let current = [];
  const clone = value => JSON.parse(JSON.stringify(value));
  const withoutUnique = classes => classes.replace(/,\s*Unique(?=\s*[.,*]|\s*$)/gi, '').replace(/^\s*Unique\s*(,\s*|\.\s*$)/i, '');
  const store = () => globalThis.shinobiRoster;

  // The characters exactly as the code wrote them, saved before the first edit is laid on top.
  function snapshot() {
    if (pristine) return pristine;
    pristine = new Map(store().roster.map(fighter => [fighter.id, clone({
      name: fighter.name, bio: fighter.bio, images: fighter.images, skills: fighter.skills,
    })]));
    return pristine;
  }
  function original(id) { return snapshot().get(id) ?? null; }

  function artIndex(path) {
    const { art } = store();
    const found = art.indexOf(path);
    return found >= 0 ? found : art.push(path) - 1;
  }

  // Put a character back exactly as the code wrote it. Objects keep their identity (game code may hold them).
  function restore(fighter) {
    const base = original(fighter.id);
    if (!base) return;
    fighter.name = base.name;
    fighter.bio = base.bio;
    fighter.images = clone(base.images);
    base.skills.forEach((skill, index) => {
      const live = fighter.skills[index] ?? (fighter.skills[index] = {});
      for (const key of Object.keys(live)) delete live[key];
      Object.assign(live, clone(skill));
    });
    fighter.skills.length = base.skills.length;
  }

  function setPicture(images, path, kind) {
    const position = images.findIndex(ref => ref.kind !== 'page-energy');
    const ref = { asset: artIndex(path), kind: position >= 0 ? images[position].kind : kind, alt: '', title: '' };
    if (position >= 0) images[position] = ref;
    else images.unshift(ref);
  }

  // What the code says for each field an edit can track (compared with edit.from).
  const costOf = skill => (skill?.images ?? []).filter(ref => ref.kind === 'page-energy')
    .map(ref => Object.keys(chakraIcons).find(type => chakraIcons[type] === ref.asset)).filter(Boolean);
  const codeValue = (base, skill, field) => {
    if (!skill) return field === 'name' ? base?.name : base?.bio;
    if (field === 'cooldown') return String(Number(skill.cooldown) || 0);
    if (field === 'cost') return costOf(skill).join(',');
    return skill[field] ?? '';
  };
  // Action is the old name of the Ongoing class (Dec 2026): edits saved before the rename read as Ongoing.
  const renamedClasses = classes => classes.replace(/\bAction\b/g, 'Ongoing');
  const asKept = (field, value) => (field === 'cooldown' ? String(Number(value) || 0)
    : field === 'cost' ? (Array.isArray(value) ? value.join(',') : String(value ?? ''))
      : field === 'classes' && typeof value === 'string' ? renamedClasses(value) : value);
  // Record what the code says right now for every field this edit changes.
  function stamp(edit) {
    const base = original(edit?.id);
    if (!base) return edit;
    const from = { skills: {} };
    for (const field of ['name', 'bio']) if (edit[field] !== undefined) from[field] = codeValue(base, null, field);
    const codeRole = globalThis.ShinobiRoles?.codeRole;
    if (edit.role !== undefined && codeRole) from.role = codeRole(edit.id);
    for (const [key, change] of Object.entries(edit.skills ?? {})) {
      const skill = base.skills[Number(key)];
      if (!skill || !change) continue;
      const out = {};
      for (const field of ['name', 'description', 'classes', 'cooldown', 'cost']) {
        if (change[field] !== undefined) out[field] = codeValue(base, skill, field);
      }
      if (Object.keys(out).length) from.skills[key] = out;
    }
    return { ...edit, from };
  }
  // False when the code changed this field after the edit was made (the code's newer version wins).
  function stillCurrent(edit, key, field) {
    const recorded = key === null ? edit.from?.[field] : edit.from?.skills?.[key]?.[field];
    if (recorded === undefined) return true; // edits saved before this rule: kept
    const base = original(edit.id);
    const skill = key === null ? null : base?.skills[Number(key)];
    return asKept(field, recorded) === codeValue(base, skill, field);
  }

  function layOn(fighter, edit) {
    if (typeof edit.name === 'string' && stillCurrent(edit, null, 'name')) fighter.name = edit.name;
    if (typeof edit.bio === 'string' && stillCurrent(edit, null, 'bio')) fighter.bio = edit.bio;
    if (typeof edit.face === 'string') {
      // The face picture is the 'pageborda' image (the first image when there is none).
      const position = fighter.images.findIndex(ref => ref.kind === 'pageborda');
      const index = position >= 0 ? position : 0;
      const kind = fighter.images[index]?.kind ?? 'pageborda';
      fighter.images[index] = { asset: artIndex(edit.face), kind, alt: '', title: '' };
    }
    for (const [key, change] of Object.entries(edit.skills ?? {})) {
      const skill = fighter.skills[Number(key)];
      if (!skill || !change) continue;
      for (const field of ['name', 'description', 'classes']) {
        if (typeof change[field] === 'string' && stillCurrent(edit, key, field)) skill[field] = change[field];
      }
      // The Unique class was removed from the game (Dec 2026); drop it from edits saved before that.
      if (typeof skill.classes === 'string') skill.classes = renamedClasses(withoutUnique(skill.classes));
      if (change.cooldown !== undefined && stillCurrent(edit, key, 'cooldown')) skill.cooldown = String(change.cooldown);
      if (typeof change.picture === 'string') setPicture(skill.images, change.picture, 'pageborda');
      if (Array.isArray(change.cost) && stillCurrent(edit, key, 'cost')) {
        skill.images = skill.images.filter(ref => ref.kind !== 'page-energy').concat(change.cost
          .filter(type => chakraIcons[type] !== undefined)
          .map(type => ({ asset: chakraIcons[type], kind: 'page-energy', alt: type, title: type })));
      }
      for (const entry of change.numbers ?? []) {
        if (!kinds.includes(entry.kind) || !Number.isFinite(entry.from) || !Number.isFinite(entry.to)) continue;
        numbers.set(`${fighter.id}|${key}|${entry.kind}|${entry.from}`, entry.to);
      }
    }
  }

  // The role an edit gives this character, or null to keep `code` (the role roles.js gives them).
  function roleFor(id, code) {
    const edit = current.find(entry => entry.id === id);
    if (typeof edit?.role !== 'string') return null;
    if (edit.from?.role !== undefined && edit.from.role !== code) return null; // roles.js changed it since: code wins
    return edit.role;
  }

  // Lay a full list of edits on the roster (replacing whatever was laid on before).
  function apply(edits = []) {
    if (!store()?.roster) return 0; // the website pages load this file only for detect() and rewrite()
    snapshot();
    // A character launched from the Character Maker (made-characters.js) is changed there, not here.
    const made = id => Boolean(globalThis.ShinobiMade?.isMade(id));
    const byId = new Map(store().roster.filter(fighter => !made(fighter.id)).map(fighter => [fighter.id, fighter]));
    const touched = new Set([...current, ...edits].map(edit => edit?.id).filter(id => byId.has(id)));
    for (const id of touched) restore(byId.get(id));
    numbers = new Map();
    current = edits.filter(edit => byId.has(edit?.id));
    for (const edit of current) layOn(byId.get(edit.id), edit);
    return current.length;
  }

  // Called by the battle engine whenever a skill deals damage, heals, or grants reduction or defense.
  function number(game, source, kind, value) {
    if (!numbers.size || !Number.isFinite(value)) return value;
    const context = game?.context;
    if (!context?.source || context.source !== source || context.move?.copiedSkill) return value;
    const index = context.move?.catalogIndex ?? context.index;
    if (source.madeKit?.[index]) return value; // a skill rebuilt in the Character Maker already has its own numbers
    const swapped = numbers.get(`${source.fighter.id}|${index}|${kind}|${value}`);
    return swapped === undefined ? value : swapped;
  }

  // The numbers written in a skill's description, so the editor can offer them for editing.
  const patterns = [
    ['reduction', /(\d+)\s+(?:points? of\s+)?(?:unpierceable\s+|piercing\s+)?damage reduction/gi],
    ['defense', /(\d+)\s+(?:points? of\s+)?(?:permanent\s+|additional\s+|extra\s+)?destructible defense/gi],
    ['heal', /(?:heals?|recovers?|restores?|regains?|gains?)\s+(?:\w+\s+){0,6}?(\d+)\s+(?:points? of\s+)?(?:additional\s+|extra\s+|bonus\s+)?health/gi],
    ['damage', /(\d+)\s+(?:points? of\s+)?(?:additional\s+|extra\s+|bonus\s+)?(?:normal\s+|piercing\s+|affliction\s+|unpierceable\s+|fixed\s+)?damage(?!\s+reduction)/gi],
  ];
  function detect(description = '') {
    const found = [];
    const seen = new Set();
    for (const [kind, pattern] of patterns) {
      for (const match of String(description).matchAll(pattern)) {
        const value = Number(match[1]);
        const key = kind + value;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ kind, value });
      }
    }
    return found;
  }

  // Swap a number in the description text for that kind of phrase ("20 damage" → "25 damage").
  function rewrite(description, kind, from, to) {
    const pattern = patterns.find(([name]) => name === kind)?.[1];
    if (!pattern) return description;
    return String(description).replace(new RegExp(pattern.source, pattern.flags), (phrase, value) =>
      (Number(value) === from ? phrase.replace(value, String(to)) : phrase));
  }

  return { apply, number, detect, rewrite, original, stamp, roleFor, kinds, chakraIcons, edits: () => current };
})();
