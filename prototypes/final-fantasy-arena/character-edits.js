'use strict';

/* Final Fantasy Arena character edits: what an administrator changed on the Characters & Skills page.
 *
 * roster.js stays the characters as the code wrote them. The editor (editor.cjs) saves each change in the
 * database, and this file lays the saved changes on top of roster.js: in the browser (the server sends
 * editor/edits.js, this file plus the saved changes, right after roster.js) and on the server for online
 * battles. So a saved change reaches new battles, the homepage, the news and character select without a deploy.
 *
 * One edit per character: { id, name, description, portrait, portraitSmooth, render,
 *   passive: { name, description, icon, numbers },
 *   skills: { [skill id]: { name, description, icon, cost, cooldown, classes, target, numbers, effectChanges, addedEffects, items } } }
 * Every field is optional and only kept when it differs from the code. `numbers` maps a path inside the skill
 * (or passive) as roster.js wrote it to its new value, e.g. { 'effects.0.amount': 25 }: these are the numbers the
 * battle engine itself reads, so changing one changes the game. Text is only text: a description doesn't change
 * the game, so the editor keeps the two in step (see characters.js).
 * portraitSmooth is the face picture as uploaded: the editor makes the pixel copy kept in portrait from it (kito, Dec 29),
 * and the Smooth art setting shows it in its place (smooth-art.js).
 *
 * Pure data, no page code: runs in the browser (window.FFArenaEdits) and in Node.
 */
(function (root, factory) {
  const tools = factory(() => typeof module === 'object' && module.exports ? require('./maker-catalog.js') : root.FFArenaMaker);
  if (typeof module === 'object' && module.exports) module.exports = tools;
  else root.FFArenaEdits = tools;
}(typeof globalThis !== 'undefined' ? globalThis : this, (catalog) => {
  const COST_TYPES = ['strength', 'intelligence', 'vitality', 'wisdom', 'random'];
  // Uploaded pictures (editor.cjs keeps them in the database and serves them at this path).
  const ART = /^editor\/art\/[a-f0-9]{24}\.(png|jpg|webp|gif)$/;
  // Numbers that are a share (0 to 1) rather than a count.
  const FRACTIONS = new Set(['healMissing', 'scale']);
  // The parts of a skill an edit can touch, restored from the code before the saved edits go on again.
  const SKILL_KEYS = ['name', 'description', 'icon', 'cost', 'cooldown', 'classes', 'target', 'revives', 'effects', 'modes', 'bonus', 'requires', 'items', 'extraHitsAtCombo'];
  // Where a skill's numbers live, including alternate versions.
  const NUMBER_ROOTS = ['effects', 'modes', 'bonus', 'requires', 'extraHitsAtCombo'];
  const PASSIVE_NUMBERS = { comboMax: 'Most combo points', affinityBonus: 'Affinity bonus damage', luckMax: 'Most Luck points', luckStart: 'Luck points at the start', ruse: 'Ruse: new skills before the next enemy skill misses' };

  const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  let pristine = null; // id -> the character as roster.js wrote it
  let saved = [];

  /** Every skill a character has: the four slots, then Red Mage's spell versions and the Vampire Lord's Swarm of Bats. */
  function skillsOf(fighter) {
    const extra = [];
    for (const skill of fighter.skills || []) {
      for (const version of Object.values(skill.jack || {})) extra.push(version);
      if (skill.swap) extra.push(skill.swap);
      for (const tool of skill.tools || []) if (tool.id !== skill.id) extra.push(tool);
    }
    return [...(fighter.skills || []), ...extra];
  }

  function snapshot(roster) {
    if (!pristine) pristine = new Map(roster.map((fighter) => [fighter.id, clone(fighter)]));
  }
  const original = (id) => pristine?.get(id) || null;
  const originalSkill = (fighterId, skillId) => {
    const base = original(fighterId);
    return base ? skillsOf(base).find((skill) => skill.id === skillId) || null : null;
  };

  // ---- Numbers: every number in a skill's effects, its mode versions, its bonus and what it requires.
  const TYPE = {
    awakeningBreath: 'Awakening Breath',
    damage: 'Damage', afflict: 'Affliction damage', heal: 'Heal', defense: 'Destructible defense', reduce: 'Damage reduction',
    invulnerable: 'Invulnerable', stun: 'Stun', combo: 'Combo points', luck: 'Luck points', comboStrike: 'Combo strike', channel: 'Damage each turn',
    chain: 'Chain damage', sleep: 'Sleep', tax: 'Extra random aether', bleed: 'Bleed damage', steal: 'Items stolen',
    boost: 'Damage boost', temper: 'Damage on the next hit', regen: 'Regen heal', silence: 'Silence', leech: 'Health stolen', freeze: 'Freeze', mark: 'Mark health stolen',
    expose: 'Expose', busy: 'Busy', cleanse: 'Cleanse', taunt: 'Taunt', fracture: 'Fractured', electrify: 'Electrified', burnAether: 'Remove aether', fastChannel: 'Next harmful skill all at once',
  };
  const FIELD = {
    discount: 'random Aether discount', reflectPercent: 'damage reflected (%)', defense: 'destructible defense per turn',
    turns: 'turns', now: 'first hit', bonus: 'bonus damage on the next hit', extra: 'damage for each new skill they use',
    low: 'extra on targets at 50 health or less', cooldownUp: 'cooldown added per revive', luck: 'Luck points spent',
    luckOnEnd: 'Luck points when it ends', healMissing: 'share of missing health healed on the last hit',
    lowCooldownUp: 'cooldown delay on targets at 50 health or less', combo: 'combo points each hit',
    below: 'only on targets at this health or less', perPoint: 'damage per combo point', count: '', amount: '',
    tax: 'extra random aether on the user\'s other skills until then',
    healBonus: 'extra HP per heal',
    executeAt: 'executes at this much health or less', stealthExecuteAt: 'executes at this much health or less from Stealth',
    vsAmount: 'more damage to targets the user marked', consume: 'more damage for each of the user\'s other skills on them',
    extendAfflict: 'turns added to the user\'s affliction effects', extendMax: 'most turns those can have left',
  };
  function effectLabel(effect, field) {
    const kind = effect.type === 'mode' ? (effect.label || effect.mode) : (TYPE[effect.type] || readable(effect.type));
    if (effect.type === 'afflict' && field === 'amount') return effect.once ? 'Affliction damage' : 'Affliction damage each turn';
    if (field === 'amount' || field === 'count') return kind;
    if (field === 'turns') return `${kind}: turns`;
    return `${kind}: ${FIELD[field] || readable(field)}`;
  }
  const readable = (key = '') => key.replace(/([a-z])([A-Z])/g, (_, first, next) => first + ' ' + next.toLowerCase());
  function modeLabel(fighter, mode) {
    for (const skill of skillsOf(fighter)) {
      for (const effect of skill.effects || []) {
        if (effect.type === 'mode' && effect.mode === mode) return effect.label || mode;
        if (effect.type === 'awakeningBreath' && mode === 'awakening') return skill.name;
      }
    }
    return mode;
  }
  function label(fighter, skill, path) {
    const parts = path.split('.');
    if (parts[0] === 'effects') return effectLabel(skill.effects[Number(parts[1])] || {}, parts[2]);
    if (parts[0] === 'bonus') return `Extra damage during ${modeLabel(fighter, skill.bonus.mode)}`;
    if (parts[0] === 'extraHitsAtCombo') return `Combo points for bonus hit ${Number(parts[1]) + 1}`;
    if (parts[0] === 'requires') return parts[1] === 'combo' ? 'Combo points needed' : `Needs ${parts[1]}`;
    if (parts[0] === 'modes') {
      const during = `While ${modeLabel(fighter, parts[1])}`;
      const mode = skill.modes[parts[1]] || {};
      if (parts[2] === 'effects') return `${during}: ${effectLabel(mode.effects?.[Number(parts[3])] || {}, parts[4])}`;
      if (parts[2] === 'extraHitsAtCombo') return `${during}: combo points for bonus hit ${Number(parts[3]) + 1}`;
      return `${during}: ${({ steals: 'items stolen', hits: 'strikes per use', scale: 'share of damage per hit' })[parts[2]] || readable(parts[2])}`;
    }
    return path;
  }
  function walk(value, path, out) {
    if (typeof value === 'number') out.push(path);
    else if (Array.isArray(value)) value.forEach((entry, i) => walk(entry, `${path}.${i}`, out));
    else if (value && typeof value === 'object') for (const [key, entry] of Object.entries(value)) walk(entry, `${path}.${key}`, out);
  }
  /** The numbers an administrator can change in a skill: [{ path, label, value, fraction }]. */
  function numbers(fighter, skill) {
    const paths = [];
    for (const root of NUMBER_ROOTS) if (skill[root]) walk(skill[root], root, paths);
    return paths.map((path) => ({ path, label: label(fighter, skill, path), value: get(skill, path), fraction: FRACTIONS.has(path.split('.').pop()) }));
  }
  function passiveNumbers(passive) {
    return Object.keys(PASSIVE_NUMBERS).filter((key) => typeof passive?.[key] === 'number')
      .map((key) => ({ path: key, label: PASSIVE_NUMBERS[key], value: passive[key], fraction: false }));
  }
  function get(object, path) {
    return path.split('.').reduce((at, key) => (at == null ? undefined : at[key]), object);
  }
  function set(object, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const at = keys.reduce((node, key) => (node == null ? undefined : node[key]), object);
    if (at != null && typeof at[last] === 'number') at[last] = value;
  }

  // ---- Checking what the editor sends (the server does this before saving).
  const text = (value, max) => (typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim().slice(0, max) : undefined);
  const picture = (value) => (typeof value === 'string' && ART.test(value) ? value : undefined);
  function number(value, fraction) {
    if (value === '' || value == null) return undefined;
    const n = Number(value);
    if (!Number.isFinite(n)) return undefined;
    if (fraction) return n >= 0 && n <= 1 ? Math.round(n * 100) / 100 : undefined;
    return n >= 0 && n <= 999 ? Math.round(n) : undefined;
  }
  function cleanNumbers(list, body) {
    const out = {};
    for (const { path, value, fraction } of list) {
      const next = number(body?.[path], fraction);
      if (next !== undefined && next !== value) out[path] = next;
    }
    return Object.keys(out).length ? out : undefined;
  }
  // Kito's three tiers of classes (the same lists as engine.js; a test keeps them equal).
  const DAMAGE_CLASSES = ['Physical', 'Magical', 'Mental', 'Affliction', 'Tactical'];
  const ACTION_TYPES = ['Instant', 'Ongoing', 'Control', 'Channeled'];
  const TAGS = ['Soulbound', 'Bypassing', 'Uncounterable', 'Unreflectable', 'True', 'Invisible'];
  /**
   * Known class names only, in tier order: one damage class, one action type, then tags. 'Action' is Ongoing.
   * A missing damage class or action type comes from `base` (the skill as it was), so a skill always has both.
   */
  function cleanClasses(value, base = []) {
    const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
    if (!list) return undefined;
    const known = [...DAMAGE_CLASSES, ...ACTION_TYPES, ...TAGS];
    const names = new Set(list.map((entry) => {
      const name = (text(entry, 24) || '').toLowerCase();
      return name === 'action' ? 'Ongoing' : known.find((option) => option.toLowerCase() === name);
    }).filter(Boolean));
    const from = (tier) => tier.find((name) => names.has(name))
      || tier.find((name) => (base || []).map((old) => (old === 'Action' ? 'Ongoing' : old)).includes(name))
      || (base?.length ? undefined : tier[0]);
    return [from(DAMAGE_CLASSES), from(ACTION_TYPES), ...TAGS.filter((name) => names.has(name))].filter(Boolean);
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const MAX_ADDED_EFFECTS = 8;

  function effectGroups(skill) {
    return [{ path: 'effects', label: 'Skill effects', effects: skill.effects || [] },
      ...Object.entries(skill.modes || {}).filter(([, version]) => Array.isArray(version.effects))
        .map(([mode, version]) => ({ path: `modes.${mode}.effects`, label: `While ${mode}`, effects: version.effects }))];
  }

  function effectSlots(skill) {
    return effectGroups(skill).flatMap(({ path, label, effects }) => effects.map((effect, index) => ({
      path: `${path}.${index}`, effect, label: (path === 'effects' ? '' : label + ' · ') + 'Effect ' + (index + 1),
    })));
  }

  function cleanEffects(fighter, base, changes, problems) {
    if (!changes || typeof changes !== 'object') return undefined;
    const C = catalog();
    const allowed = new Set(C.RECIPIENTS.map(entry => entry.id));
    const out = {};
    for (const { path, effect, label } of effectSlots(base)) {
      const incoming = changes[path];
      if (!incoming || typeof incoming !== 'object') continue;
      const recipient = incoming.on || 'target';
      if (!allowed.has(recipient)) { problems.push(base.name + ', ' + label + ': choose a valid recipient.'); continue; }
      let next;
      if (incoming.type === effect.type) {
        // Retargeting a built-in effect preserves all of its specialized rules.
        if (recipient === (effect.on || 'target')) continue;
        next = clone(effect);
        if (recipient === 'target') delete next.on; else next.on = recipient;
      } else {
        if (typeof incoming.type !== 'string' || !Object.hasOwn(C.EFFECTS, incoming.type)) {
          problems.push(base.name + ', ' + label + ': choose a valid effect.'); continue;
        }
        next = C.cleanEffect(incoming, base.name + ', ' + label, problems, fighter.passive);
      }
      if (next && !same(next, effect)) out[path] = next;
    }
    return Object.keys(out).length ? out : undefined;
  }

  function cleanAddedEffects(fighter, base, additions, problems) {
    if (additions == null) return undefined;
    if (typeof additions !== 'object' || Array.isArray(additions)) {
      problems.push(`${base.name}: send new effects grouped by skill version.`);
      return undefined;
    }
    const C = catalog();
    const groups = new Map(effectGroups(base).map(group => [group.path, group]));
    const recipients = new Set(C.RECIPIENTS.map(entry => entry.id));
    const out = {};
    for (const [path, effects] of Object.entries(additions)) {
      const group = groups.get(path);
      if (!group || !Array.isArray(effects) || effects.length > MAX_ADDED_EFFECTS) {
        problems.push(`${base.name}: add up to ${MAX_ADDED_EFFECTS} effects to each version of the skill.`);
        continue;
      }
      for (const [index, effect] of effects.entries()) {
        const where = `${base.name}, ${group.label}, new effect ${index + 1}`;
        if (typeof effect?.type !== 'string' || !Object.hasOwn(C.EFFECTS, effect.type)) {
          problems.push(`${where}: choose a valid effect.`);
          continue;
        }
        if (!recipients.has(effect.on || 'target')) {
          problems.push(`${where}: choose a valid recipient.`);
          continue;
        }
        const next = C.cleanEffect(effect, where, problems, fighter.passive);
        if (next) (out[path] ??= []).push(next);
      }
    }
    return Object.keys(out).length ? out : undefined;
  }

  function cleanSkill(fighter, base, body, problems) {
    const out = {};
    const name = text(body.name, 60);
    if (name && name !== base.name) out.name = name;
    const description = text(body.description, 2000);
    if (description && description !== base.description) out.description = description;
    const icon = picture(body.icon);
    if (icon && icon !== base.icon) out.icon = icon;
    if (Array.isArray(body.cost)) {
      const cost = body.cost.filter((type) => COST_TYPES.includes(type)).slice(0, 6);
      if (!same(cost, base.cost || [])) out.cost = cost;
    }
    if (body.cooldown !== undefined && body.cooldown !== '') {
      const cooldown = Math.round(Number(body.cooldown));
      if (Number.isFinite(cooldown) && cooldown >= 0 && cooldown <= 20 && cooldown !== (Number(base.cooldown) || 0)) out.cooldown = cooldown;
    }
    const classes = cleanClasses(body.classes, base.classes);
    if (classes && !same(classes, base.classes || [])) out.classes = classes;
    const C = catalog();
    if (body.target && body.target !== base.target) {
      if (C.TARGETS.some(entry => entry.id === body.target)) out.target = body.target;
      else problems.push(base.name + ': choose a valid skill target.');
    }
    out.effectChanges = cleanEffects(fighter, base, body.effectChanges, problems);
    if (!out.effectChanges) delete out.effectChanges;
    const additions = cleanAddedEffects(fighter, base, body.addedEffects, problems);
    if (additions) out.addedEffects = additions;
    const replaced = Object.keys(out.effectChanges || {}).filter(path => out.effectChanges[path].type !== get(base, path).type);
    const changed = cleanNumbers(numbers(fighter, base).filter(entry => replaced.every(path => !entry.path.startsWith(path + '.'))), body.numbers);
    if (changed) out.numbers = changed;
    if (Array.isArray(base.items) && Array.isArray(body.items)) {
      const items = {};
      base.items.forEach((item, i) => {
        const edit = body.items[i] || {};
        const next = {};
        for (const [key, max] of [['name', 40], ['short', 40], ['text', 200]]) {
          const value = text(edit[key], max);
          if (value && value !== item[key]) next[key] = value;
        }
        const art = picture(edit.icon);
        if (art && art !== item.icon) next.icon = art;
        if (Object.keys(next).length) items[i] = next;
      });
      if (Object.keys(items).length) out.items = items;
    }
    if (base.id === 'lich-drain' && Object.keys(out).length) out.drainRevision = 1;
    return out;
  }

  function cleanMission(base, body, problems) {
    if (!base || !body || typeof body !== 'object' || Array.isArray(body)) {
      problems.push('Select an existing unlock mission to edit.');
      return {};
    }
    const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    const { wins, streak, minLevel } = body;
    if (!name || name.length > 60) problems.push('Enter a mission name up to 60 characters.');
    if (!Number.isInteger(wins) || wins < 1 || wins > 100) problems.push('Set total wins between 1 and 100.');
    if (!Number.isInteger(streak) || streak < 0 || streak > wins) problems.push('Set consecutive wins between 0 and the total wins goal.');
    if (!Number.isInteger(minLevel) || minLevel < 1 || minLevel > 46 || (minLevel - 1) % 5) {
      problems.push('Choose a required rank from the list.');
    }
    if (problems.length) return {};
    const change = {};
    if (name !== base.name) change.name = name;
    if (minLevel !== (base.minLevel || 1)) change.minLevel = minLevel;
    if (wins !== base.wins) change.wins = wins;
    if (streak !== (base.streak || 0)) change.streak = streak;
    if ('wins' in change || 'streak' in change) {
      const { MODES, missionModes, missionText } = catalog();
      const modes = missionModes(base.modes);
      const targetName = id => original(id)?.name.replace(/ \(FF[^)]*\)$/, '') || id;
      if (base.each) {
        change.text = `Complete a separate streak of ${wins} ${modes.map(id => MODES.find(mode => mode.id === id).name).join(' or ')} wins with each of these characters on your team: ${base.characters.map(targetName).join(', ')}.`;
      } else {
        change.text = missionText({ wins, modes, groups: base.groups || (base.group ? [base.group] : []),
          characters: base.characters || [], need: base.need, inRow: Boolean(base.inRow || streak === wins) }, targetName);
        if (streak && streak < wins) change.text += ` The wins must include ${streak} in a row.`;
        if (base.requiresMission) change.text += ` Unlock ${targetName(base.requiresMission)} first.`;
        if (base.encounter) change.text += ' Defeat Astos in the trial to unlock him.';
      }
    }
    return change;
  }

  /** Keeps only well-formed fields that differ from the character as roster.js wrote it. Null if unknown. */
  function clean(id, body, problems = []) {
    const base = original(id);
    if (!base || !body || typeof body !== 'object') return null;
    const edit = { id };
    const name = text(body.name, 40);
    if (name && name !== base.name) edit.name = name;
    const description = text(body.description, 2000);
    if (description && description !== base.description) edit.description = description;
    for (const key of ['portrait', 'render']) {
      const art = picture(body[key]);
      if (art && art !== base[key]) edit[key] = art;
    }
    // The smooth face only goes with an uploaded face, since it is the picture that face was made from.
    const smooth = picture(body.portraitSmooth);
    if (edit.portrait && smooth && smooth !== edit.portrait) edit.portraitSmooth = smooth;
    if (base.passive && body.passive && typeof body.passive === 'object') {
      const passive = {};
      const pname = text(body.passive.name, 60);
      if (pname && pname !== base.passive.name) passive.name = pname;
      const pdescription = text(body.passive.description, 2000);
      if (pdescription && pdescription !== base.passive.description) passive.description = pdescription;
      const icon = picture(body.passive.icon);
      if (icon && icon !== base.passive.icon) passive.icon = icon;
      const changed = cleanNumbers(passiveNumbers(base.passive), body.passive.numbers);
      if (changed) passive.numbers = changed;
      if (Object.keys(passive).length) edit.passive = passive;
    }
    if (body.mission !== undefined) {
      const mission = cleanMission(base.mission, body.mission, problems);
      if (Object.keys(mission).length) edit.mission = mission;
    }
    const skills = {};
    for (const skill of skillsOf(base)) {
      const change = body.skills?.[skill.id];
      if (!change || typeof change !== 'object') continue;
      const out = cleanSkill(base, skill, change, problems);
      if (Object.keys(out).length) skills[skill.id] = out;
    }
    if (Object.keys(skills).length) edit.skills = skills;
    return edit;
  }
  const isEmpty = (edit) => !edit || Object.keys(edit).every((key) => key === 'id');

  // ---- Laying the edits on.
  function restore(fighter) {
    const base = original(fighter.id);
    if (!base) return;
    for (const key of ['name', 'description', 'portrait', 'render', 'unlock']) fighter[key] = base[key];
    if (base.mission) fighter.mission = clone(base.mission); else delete fighter.mission;
    if (base.portraitSmooth) fighter.portraitSmooth = base.portraitSmooth; else delete fighter.portraitSmooth;
    if (fighter.passive && base.passive) for (const key of Object.keys(base.passive)) fighter.passive[key] = clone(base.passive[key]);
    const bases = new Map(skillsOf(base).map((skill) => [skill.id, skill]));
    for (const skill of skillsOf(fighter)) {
      const from = bases.get(skill.id);
      if (!from) continue;
      for (const key of SKILL_KEYS) { if (key in from) skill[key] = clone(from[key]); else delete skill[key]; }
    }
  }
  function currentDrainEdit(skill, change) {
    // Older editor records can contain the complete old channel, including its old finisher.
    // Keep unrelated balance edits while bringing those records forward to the two-turn Drain.
    if (skill.id !== 'lich-drain' || change.drainRevision) return change;
    const next = clone(change);
    const oldReward = /steals?[^.]*\bAether\b/i;
    if (next.description) {
      next.description = oldReward.test(next.description) ? skill.description
        : next.description.replace(/\bfor (?:3|three) turns\b/gi, 'for 2 turns');
    }
    if (next.numbers?.['effects.0.turns'] === 3) delete next.numbers['effects.0.turns'];
    const channel = next.effectChanges?.['effects.0'];
    if (channel?.type === 'channel' && channel.drainHealth) {
      if (channel.turns === 3) channel.turns = skill.effects[0].turns;
      if (channel.finish?.some(effect => effect.type === 'stealAether')) {
        channel.finish = clone(skill.effects[0].finish);
      }
    }
    return next;
  }

  function currentPunchEdit(skill, change) {
    if (skill.id !== 'monk-punch' || !skill.extraHitsAtCombo || !change.numbers) return change;
    const prefix = 'modes.flurry.extraHitsAtCombo.';
    const oldPaths = Object.keys(change.numbers).filter(path => path.startsWith(prefix));
    if (!oldPaths.length) return change;
    // Carry over thresholds saved before they applied outside Flurry.
    const numbers = { ...change.numbers };
    for (const path of oldPaths) {
      const current = 'extraHitsAtCombo.' + path.slice(prefix.length);
      if (!Object.hasOwn(numbers, current)) numbers[current] = numbers[path];
      delete numbers[path];
    }
    return { ...change, numbers };
  }

  function layOn(fighter, edit) {
    for (const key of ['name', 'description', 'portrait', 'render']) if (edit[key]) fighter[key] = edit[key];
    if (edit.mission && fighter.mission) {
      Object.assign(fighter.mission, clone(edit.mission));
      if (edit.mission.name) fighter.unlock = `Mission: ${fighter.mission.name}`;
    }
    if (edit.portrait && edit.portraitSmooth) fighter.portraitSmooth = edit.portraitSmooth;
    if (edit.passive && fighter.passive) {
      for (const key of ['name', 'description', 'icon']) if (edit.passive[key]) fighter.passive[key] = edit.passive[key];
      for (const [path, value] of Object.entries(edit.passive.numbers || {})) set(fighter.passive, path, value);
    }
    const skills = new Map(skillsOf(fighter).map((skill) => [skill.id, skill]));
    for (const [id, savedChange] of Object.entries(edit.skills || {})) {
      const skill = skills.get(id);
      if (!skill) continue;
      const change = currentPunchEdit(skill, currentDrainEdit(skill, savedChange));
      for (const key of ['name', 'description', 'icon', 'cooldown', 'target']) if (change[key] !== undefined) skill[key] = change[key];
      if (change.cost) skill.cost = change.cost.slice();
      if (change.classes) skill.classes = change.classes.slice();
      for (const { path } of effectSlots(skill)) {
        if (!Object.hasOwn(change.effectChanges || {}, path)) continue;
        const keys = path.split('.');
        const last = keys.pop();
        get(skill, keys.join('.'))[last] = clone(change.effectChanges[path]);
      }
      for (const [path, value] of Object.entries(change.numbers || {})) set(skill, path, value);
      for (const { path } of effectGroups(skill)) {
        const additions = change.addedEffects?.[path];
        if (!additions?.length) continue;
        const keys = path.split('.');
        const last = keys.pop();
        const owner = keys.length ? get(skill, keys.join('.')) : skill;
        owner[last] = [...(owner[last] || []), ...clone(additions)];
      }
      if (change.effectChanges || change.addedEffects) {
        const revives = effects => effects.some(effect => effect.type === 'heal' && effect.revives);
        if (revives(skill.effects || [])) skill.revives = true;
        else delete skill.revives;
        for (const version of Object.values(skill.modes || {})) {
          if (!version.effects) continue;
          const modeRevives = revives(version.effects);
          if (Object.hasOwn(version, 'revives') || modeRevives !== Boolean(skill.revives)) version.revives = modeRevives;
        }
      }
      for (const [index, item] of Object.entries(change.items || {})) if (skill.items?.[index]) Object.assign(skill.items[index], item);
    }
  }

  function editedCharacter(id, edit) {
    const fighter = clone(original(id));
    if (fighter && edit) layOn(fighter, edit);
    return fighter;
  }
  let launched = [];
  /**
   * Puts every character back as the code wrote them, then lays on the characters launched from the character maker
   * (maker.cjs: new ones join the roster, a Rework replaces the character it reworks), then these edits (in place: pages
   * keep their references to each character). A launched or reworked character is changed in the maker, not here.
   */
  function apply(roster, edits, made = launched) {
    snapshot(roster);
    launched = clone((made || []).filter((fighter) => fighter && typeof fighter.id === 'string')) || [];
    const madeIds = new Set(launched.map((fighter) => fighter.id));
    saved = clone((edits || []).filter((edit) => edit && original(edit.id) && !madeIds.has(edit.id))) || [];
    const byId = new Map(saved.map((edit) => [edit.id, edit]));
    // Characters added by an earlier call that are no longer launched leave the roster.
    for (let i = roster.length - 1; i >= 0; i--) if (!original(roster[i].id) && !madeIds.has(roster[i].id)) roster.splice(i, 1);
    for (const fighter of roster) {
      if (madeIds.has(fighter.id) || !original(fighter.id)) continue;
      if (fighter.reworked) replace(fighter, original(fighter.id));
      restore(fighter);
      if (byId.has(fighter.id)) layOn(fighter, byId.get(fighter.id));
    }
    for (const made of launched) {
      const here = roster.find((fighter) => fighter.id === made.id);
      const next = { ...clone(made), made: !original(made.id), reworked: Boolean(original(made.id)) };
      if (here) replace(here, next); else roster.push(next);
    }
    return roster;
  }
  /** Swaps every field of a character for another version's, keeping the same object. */
  function replace(fighter, next) {
    for (const key of Object.keys(fighter)) delete fighter[key];
    Object.assign(fighter, clone(next));
  }

  return {
    COST_TYPES, ART, DAMAGE_CLASSES, ACTION_TYPES, TAGS, cleanClasses, apply, clean, isEmpty, original, originalSkill, editedCharacter, skillsOf, numbers, passiveNumbers, effectGroups, effectSlots, MAX_ADDED_EFFECTS, get,
    edits: () => clone(saved),
    launched: () => clone(launched),
  };
}));
