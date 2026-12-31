'use strict';

const { isDeepStrictEqual } = require('node:util');
const { aether } = require('./roster.js');
const { TARGETS, RECIPIENTS, EFFECTS, CONDITIONS, STATUS_KINDS } = require('./maker-catalog.js');
const tools = require('./character-edits.js');
const ranks = require('./ranks.js');

const nameOf = (options, id) => options.find(entry => entry.id === id)?.name || id;
const nameOfEffect = effect => EFFECTS[effect.type]?.name || effect.label || effect.type;
const aetherName = id => aether[id]?.name || id;
const list = values => values?.length ? values.join(', ') : 'None';

function transition(lines, label, before, after, format = String) {
  if (!isDeepStrictEqual(before, after)) lines.push(`${label}: ${format(before)} → ${format(after)}.`);
}

function numbers(lines, fields, before, after) {
  for (const { path, label, fraction } of fields) {
    transition(lines, label, tools.get(before, path), tools.get(after, path),
      value => fraction ? `${Math.round(value * 100)}%` : String(value));
  }
}

function paramValue(param, value) {
  if (param.kind === 'bool') return value ? 'Yes' : 'No';
  if (param.kind === 'percent' && value != null) return `${Math.round(value * 100)}%`;
  if (param.kind === 'select') return param.options.find(entry => entry.value === (value ?? ''))?.name || value || 'None';
  if (param.kind === 'status') return nameOf(STATUS_KINDS, value) || 'None';
  if (param.kind === 'aethers') return list(value?.map(aetherName));
  if (Array.isArray(value)) return list(value);
  return String(value ?? 'None');
}

function skillChanges(fighter, before, after) {
  const lines = [];
  transition(lines, 'Name', before.name, after.name);
  transition(lines, 'Aether cost', before.cost, after.cost, cost => list(cost?.map(aetherName)));
  transition(lines, 'Cooldown', before.cooldown || 0, after.cooldown || 0, value => `${value} turn${value === 1 ? '' : 's'}`);
  transition(lines, 'Classes', before.classes, after.classes, list);
  transition(lines, 'Targets', before.target, after.target, id => nameOf(TARGETS, id));

  const compared = new Set();
  const prior = new Map(tools.effectSlots(before).map(slot => [slot.path, slot]));
  const current = new Map(tools.effectSlots(after).map(slot => [slot.path, slot]));
  for (const path of new Set([...prior.keys(), ...current.keys()])) {
    const effect = prior.get(path)?.effect;
    const next = current.get(path)?.effect;
    if (isDeepStrictEqual(effect, next)) continue;
    const prefix = `${(current.get(path) || prior.get(path)).label} — `;
    if (!next) {
      lines.push(`${prefix}${nameOfEffect(effect)} removed.`);
      compared.add(path);
      continue;
    }
    if (!effect) {
      lines.push(`${prefix}${nameOfEffect(next)} added for ${nameOf(RECIPIENTS, next.on || 'target').toLowerCase()}.`);
      compared.add(path);
    } else {
      transition(lines, `${prefix}recipient`, effect.on || 'target', next.on || 'target', id => nameOf(RECIPIENTS, id));
      if (effect.type !== next.type) {
        lines.push(`${prefix}${nameOfEffect(effect)} replaced by ${nameOfEffect(next)}.`);
        compared.add(path);
      }
    }
    for (const param of [...(EFFECTS[next.type]?.params || []), ...CONDITIONS]) {
      if (effect?.type !== next.type) {
        if (next[param.key] !== undefined) lines.push(`${prefix}${param.label}: ${paramValue(param, next[param.key])}.`);
      } else {
        compared.add(`${path}.${param.key}`);
        transition(lines, `${prefix}${param.label}`, effect[param.key], next[param.key], value => paramValue(param, value));
      }
    }
  }
  numbers(lines, tools.numbers(fighter, before).filter(({ path }) =>
    ![...compared].some(entry => path === entry || path.startsWith(entry + '.'))), before, after);
  if (before.description !== after.description) lines.push(`Updated description: ${after.description}`);
  if (!isDeepStrictEqual(before.items?.map(({ name, short, text }) => ({ name, short, text })),
    after.items?.map(({ name, short, text }) => ({ name, short, text })))) lines.push('Updated item descriptions.');
  return lines;
}

module.exports = function balanceDraft(before, after) {
  const blocks = [];
  const skills = [];
  let passive = false;
  if (before.passive && after.passive) {
    const lines = [];
    transition(lines, 'Name', before.passive.name, after.passive.name);
    numbers(lines, tools.passiveNumbers(before.passive), before.passive, after.passive);
    if (before.passive.description !== after.passive.description) lines.push(`Updated description: ${after.passive.description}`);
    passive = lines.length > 0;
    if (passive) blocks.push(`Passive: ${after.passive.name}\n${lines.join('\n')}`);
  }
  if (before.mission && after.mission) {
    const lines = [];
    transition(lines, 'Name', before.mission.name, after.mission.name);
    transition(lines, 'Total wins', before.mission.wins, after.mission.wins);
    transition(lines, 'Consecutive wins', before.mission.streak || 0, after.mission.streak || 0, value => value || 'None');
    transition(lines, 'Required rank', before.mission.minLevel || 1, after.mission.minLevel || 1,
      level => `${ranks.forLevel(level).name} (Level ${level})`);
    if (lines.length) blocks.push(`Unlock mission: ${after.mission.name}\n${lines.join('\n')}`);
  }
  const oldSkills = new Map(tools.skillsOf(before).map(skill => [skill.id, skill]));
  for (const skill of tools.skillsOf(after)) {
    const lines = skillChanges(before, oldSkills.get(skill.id), skill);
    if (!lines.length) continue;
    skills.push(skill.id);
    blocks.push(`${skill.name}\n${lines.join('\n')}`);
  }
  if (!blocks.length) return null;
  return {
    name: after.name.replace(/\s+/g, ' '), blocks,
    character: after.id, skills, passive,
  };
};

module.exports.compose = function compose(draft) {
  const sections = new Map();
  const paragraphs = draft.changes.map(({ name, character, skills, passive, blocks }, index) => {
    const previous = sections.get(character);
    if (skills.length || passive) sections.set(character, { character, skills: [...new Set([...(previous?.skills || []), ...skills])],
      passive: Boolean(previous?.passive || passive) });
    return `${index + 1}. ${name}\n${blocks.join('\n\n')}`;
  });
  return { key: draft.key, revision: draft.changes.length, title: 'Fantasy Arena balance update',
    content: paragraphs.join('\n\n'), sections: [...sections.values()] };
};
