/*
 * Shinobi Arena terms: how skill text, classes and effect notes are worded on screen.
 *
 * New terms (the default): a skill that ignores invulnerability is classed Bypassing, one that can't be
 * countered, reflected or ignored is classed Uncounterable, Unreflectable or Unignorable, and an invisible skill is
 * classed Invisible, instead of saying so in its text. An Instant skill whose effects end when its user dies is classed Soulbound. Destructible defense is
 * called Shield (Barrier stays Barrier), damage reduction is called Armor, invulnerable is called Untargetable (it is
 * about which skills can target a character, not about taking no damage), and being unable to reduce damage or
 * become invulnerable is called Exposed.
 *
 * Classic terms (Settings > Terms) shows the text and classes exactly as written. This file only changes what is
 * shown: the battle engine reads the original text and classes, so switching changes nothing in play.
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ShinobiTerms = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var KEY = 'shinobi-terms';
  var EVENT = 'shinobi-terms-change';

  function store() { try { return root.localStorage || null; } catch (e) { return null; } }
  function mode() { var s = store(); try { return s && s.getItem(KEY) === 'classic' ? 'classic' : 'new'; } catch (e) { return 'new'; } }
  function classic() { return mode() === 'classic'; }
  function setMode(next) {
    var value = next === 'classic' ? 'classic' : 'new';
    var s = store();
    try { if (s) s.setItem(KEY, value); } catch (e) { /* private mode: the choice lasts this page only */ }
    memory = value;
    try { root.dispatchEvent(new root.CustomEvent(EVENT, { detail: { mode: value } })); } catch (e) { /* no window */ }
  }
  // Where storage can't be written, the last choice still holds for this page.
  var memory = null;
  function current() { return memory || mode(); }

  /* ------------------------------------------------------------- renames */
  var INVULNERABLE = '(?:invulnerable|ivnulnerable|invulnerbale)';
  var REDUCE = '(?:reduce damage (?:or|and) (?:become|becoming) ' + INVULNERABLE + '|become ' + INVULNERABLE + ' or reduce damage)';
  var RENAMES = [
    // Exposed: unable to reduce damage or become invulnerable.
    [new RegExp('\\bmaking (them|him|her|that enemy|one enemy|all enemies|the enemy) unable to ' + REDUCE, 'gi'), 'Exposing $1'],
    [new RegExp('\\bmakes (them|him|her|that enemy|one enemy|all enemies|the enemy) unable to ' + REDUCE, 'gi'), 'Exposes $1'],
    [new RegExp('\\bmake (them|him|her|that enemy|one enemy|all enemies|the enemy) unable to ' + REDUCE, 'gi'), 'Expose $1'],
    [new RegExp('\\b(be|becomes?|are|is) unable to ' + REDUCE, 'gi'), '$1 Exposed'],
    [new RegExp('\\b(is \\w+) and (?:cannot|can\'t) ' + REDUCE, 'gi'), '$1 and Exposed'],
    // Effect notes: "Can't reduce damage or become invulnerable." and "After X: can't reduce damage or ...".
    [new RegExp('(^|[.:]\\s*)(?:cannot|can\'t) ' + REDUCE, 'gi'), '$1Exposed'],
    [new RegExp('\\b(they|you) (?:cannot|can\'t) ' + REDUCE, 'gi'), '$1 are Exposed'],
    [/\bstops (the enemy|them|that enemy) (?:from )?reducing damage or becoming invulnerable/gi, 'Exposes $1'],
    [new RegExp('\\b(?:cannot|can\'t) ' + REDUCE, 'gi'), 'is Exposed'],
    [/\bprevents (one enemy|them|that enemy|all enemies) from becoming invulnerable or reducing damage/gi, 'Exposes $1'],
    // Bypassing, said of another skill or a later turn.
    [/\band ignores invulnerability\b/gi, 'and is Bypassing'],
    // Shield: destructible defense (Barrier keeps its name).
    [/\b(\d+%?) points? of (permanent |extra |additional )?destructible defen[cs]e\b/gi, '$1 $2Shield'],
    [/\bdestructible defen[cs]es\b/gi, 'Shields'],
    [/\bDestructible defen[cs]e\b/g, 'Shield'],
    [/\bdestructible defen[cs]e\b/gi, 'Shield'],
    // Armor: damage reduction.
    [/\b(\d+%?) points? of (unpierceable |permanent |extra |additional )?damage redu(?:c)?tion\b/gi, '$1 $2Armor'],
    [/\b(\d+%) damage redu(?:c)?tion\b/gi, '$1 Armor'],
    [/\bpoints of damage redu(?:c)?tion\b/gi, 'points of Armor'],
    [/\bdamage reducing effect\b/gi, 'Armor effect'],
    [/\bDamage redu(?:c)?tion\b/g, 'Armor'],
    [/\bdamage redu(?:c)?tion\b/gi, 'Armor'],
    // Untargetable: invulnerable. Runs after Exposed above, which also reads "invulnerable".
    // Left-over "ignores invulnerability" (the skill's own is a Bypassing class by now).
    [/\bIgnores invulnerability\b/g, 'Reaches Untargetable characters'],
    [/\bignores invulnerability\b/gi, 'reaches Untargetable characters'],
    [/\bignoring invulnerability\b/gi, 'reaching Untargetable characters'],
    [/\binvulnerability skill\b/gi, 'Untargetable skill'],
    [/\b(her|his|their) invulnerability(?! effect)\b/gi, '$1 Untargetable skill'],
    [/\binvulnerability\b/gi, 'Untargetable'],
    [new RegExp('\\b' + INVULNERABLE + '\\b', 'gi'), 'Untargetable'],
  ];
  // Text that says "damage reduction" about something else (lowering an enemy's damage) keeps its words.
  var KEEP = [/\bThe damage reduction stacks\b/];

  function rename(text) {
    var out = String(text);
    var kept = [];
    KEEP.forEach(function (re) { out = out.replace(re, function (m) { kept.push(m); return '\u0000' + (kept.length - 1) + '\u0000'; }); });
    RENAMES.forEach(function (rule) { out = out.replace(rule[0], rule[1]); });
    return out.replace(/\u0000(\d+)\u0000/g, function (_m, i) { return kept[Number(i)]; });
  }

  /* ------------------------------------------------------------- classes from the text */
  // What a whole skill is: these phrases, said of the skill, become classes.
  var PROPS = [
    ['Bypassing', /(?:ignores|ignoring|bypasses|bypassing) invulnerability/i],
    ['Uncounterable', /(?:cannot|can't|can not) be countered/i],
    ['Unreflectable', /(?:cannot|can't|can not) be reflected/i],
    ['Unignorable', /(?:cannot|can't|can not) be ignored/i],
  ];

  // "This skill ignores invulnerability and cannot be countered or reflected." -> the list of things it is, the rest.
  // Splits "is invisible, ignores invulnerability, and cannot be used on the same target" into its parts.
  function parts(clause) {
    return clause.split(/,\s*(?:and\s+)?|\s+and\s+(?=[A-Z])|\s+and\s+(?=(?:is|ignores|ignoring|cannot|can't|can|it|will|becomes|requires|may|stacks|ends|lasts|costs|deals|has|gains)\b)/i)
      .map(function (p) { return p.trim(); }).filter(Boolean);
  }
  function join(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  // One property list, said of the skill: "cannot be countered, reflected or ignored" may come as one part.
  function takeProps(part, found) {
    var p = part;
    var neg = /^(?:it\s+)?(?:cannot|can't|can not)\s+be\s+(.+)$/i.exec(p);
    if (neg) {
      var words = neg[1].split(/\s*(?:,\s*(?:or\s+|and\s+)?|\s+or\s+|\s+and\s+)\s*/).map(function (w) { return w.trim(); }).filter(Boolean);
      var rest = [];
      words.forEach(function (w) {
        if (/^countered$/i.test(w)) found.Uncounterable = true;
        else if (/^reflected$/i.test(w)) found.Unreflectable = true;
        else if (/^ignored$/i.test(w)) found.Unignorable = true;
        else rest.push(w);
      });
      if (!rest.length) return null;
      if (rest.length === words.length) return part;
      return (/^it\s/i.test(p) ? 'it ' : '') + 'cannot be ' + rest.join(' or ');
    }
    if (/^(?:ignores|ignoring|bypasses) invulnerability$/i.test(p)) { found.Bypassing = true; return null; }
    if (/^(?:is\s+)?invisible\s+ignores invulnerability$/i.test(p)) { found.Bypassing = found.Invisible = true; return null; }
    // "is invisible" on its own; "is invisible until triggered" or "the first turn" keeps its words.
    // Hidden until it is triggered is what Invisible means, so that goes too.
    if (/^(?:it\s+)?is\s+invisible(?:\s+until\s+(?:first\s+)?triggered)?$/i.test(p)) { found.Invisible = true; return null; }
    return part;
  }

  // A sentence that only says what the skill is: "This skill is invisible and ignores invulnerability."
  function propertySentence(sentence, found, user) {
    if (/^Invisible\s*[.;]?\s*$/i.test(sentence.trim())) { found.Invisible = true; return ''; }
    var m = /^(This skill|This is skill|This passive|This effect|The skill|This|It|Ignores|Cannot|Can't|Ends)\b(.*?)([.;])?(\*?)$/i.exec(sentence.trim());
    if (!m) return sentence;
    var lead = m[1];
    var body = (/^(Ignores|Cannot|Can't|Ends)$/i.test(lead) ? lead + m[2] : m[2]).trim();
    if (!/invulnerability|be countered|be reflected|be ignored|reflected|ignored|dies|is killed|killed|invisible/i.test(body)) return sentence;
    // "cannot be countered, reflected and is invisible": the bare words after a comma belong to the "cannot be" list.
    var items = [];
    parts(body).forEach(function (item) {
      var prev = items[items.length - 1];
      var bare = /^(?:or\s+|and\s+)?(countered|reflected|ignored|removed)((?:\s+(?:or|and)\s+(?:countered|reflected|ignored|removed))*)$/i.exec(item);
      if (bare && prev && /(?:cannot|can't|can not)\s+be\s+/i.test(prev)) items[items.length - 1] = prev + ', ' + bare[1] + bare[2];
      else items.push(item);
    });
    var kept = [];
    var changed = false;
    items.forEach(function (item) {
      var deathEnd = /^(?:it\s+|and\s+)?(?:will\s+)?ends?\s+(?:if|when)\s+(\S+(?:\s+\S+)?)\s+(?:dies|is killed)$/i.exec(item);
      if (deathEnd && user && user(deathEnd[1])) { found.Soulbound = true; changed = true; return; }
      var left = takeProps(item, found);
      if (left !== item) changed = true;
      if (left) kept.push(left);
    });
    if (!changed) return sentence;
    if (!kept.length) return '';
    var subject = /^(Ignores|Cannot|Can't|Ends)$/i.test(lead) ? 'This skill' : /^This is skill$/i.test(lead) ? 'This skill' : lead;
    var text = join(kept.map(function (k) { return k.replace(/^it\s+/i, ''); }));
    // What is left may not be about the skill any more ("Kisame ignores enemy stun effects"): it stands alone.
    if (!/^(?:is|cannot|can|can't|will|requires|may|stacks|ends|becomes|costs|has|lasts|deals|gains|only|counts|triggers|applies|does|must)\b/i.test(text)) {
      return text.charAt(0).toUpperCase() + text.slice(1) + (m[3] || '.') + m[4];
    }
    return subject + ' ' + text + (m[3] || '.') + m[4];
  }

  // Inside an action sentence: ", ignoring invulnerability" or "which ignores invulnerability and cannot be countered
  // or reflected" on the skill's own (first) sentence describe the whole skill. Later, conditional or partial
  // mentions keep their place and say Bypassing instead.
  function actionClauses(sentence, found, first) {
    var s = sentence;
    if (first && !/^(during|while|if|when|at \d|the following|after|on (his|her|their) next)\b/i.test(s.trim())) {
      s = s.replace(/,?\s*(?:which|that)\s+ignores invulnerability\s+and\s+cannot be countered or reflected/i, function () {
        found.Bypassing = found.Uncounterable = found.Unreflectable = true; return '';
      });
      s = s.replace(/,\s*ignoring invulnerability,\s*and\s/i, function () { found.Bypassing = true; return ' and '; });
      s = s.replace(/,\s*(?:while\s+)?ignoring invulnerability(?=\s*[,.;*]|$)/i, function () { found.Bypassing = true; return ''; });
      s = s.replace(/\s+ignoring invulnerability(?=\s*[.;*]|$)/i, function () { found.Bypassing = true; return ''; });
      s = s.replace(/\s*,?\s*(?:which|that)\s+ignores invulnerability(?=\s*[.;*]|$)/i, function () { found.Bypassing = true; return ''; });
      s = s.replace(/,?\s+and\s+cannot be countered(?=\s*[.;*]|$)/i, function () { found.Uncounterable = true; return ''; });
      s = s.replace(/(\bdamage)\s+that cannot be ignored(?=\s)/i, function (_m, d) { found.Unignorable = true; return d; });
      s = s.replace(/,?\s*this skill cannot be countered or reflected(?=\s+and\s)/i, function () {
        found.Uncounterable = found.Unreflectable = true; return '';
      });
    }
    // About another skill or a later turn: "Sticky Earth Drop costs 1 less random chakra and ignores invulnerability".
    if (!first) s = s.replace(/\band ignores invulnerability(?=\s*[.;*]|$)/i, 'and is Bypassing');
    // Partial or conditional: "65 piercing damage that ignores invulnerability" -> "65 Bypassing piercing damage".
    s = s.replace(/(\d+)((?:\s+(?:piercing|affliction|physical))?)\s+damage(\s+to one enemy|\s+to them)?\s*,?\s*(?:which|that)\s+ignores invulnerability(\s+to them)?/gi,
      function (_m, n, kind, to, to2) { return n + ' Bypassing' + kind + ' damage' + (to || '') + (to2 || ''); });
    s = s.replace(/(\d+)((?:\s+(?:piercing|affliction|physical))?)\s+damage(\s+(?:to one enemy|instantly))?\s+while ignoring invulnerability/gi,
      function (_m, n, kind, to) { return n + ' Bypassing' + kind + ' damage' + (to || ''); });
    s = s.replace(/(\d+)((?:\s+(?:piercing|affliction|physical))?)\s+damage(\s+to (?:one enemy|all enemies|the enemy team|them))?\s*,?\s*ignoring invulnerability/gi,
      function (_m, n, kind, to) { return n + ' Bypassing' + kind + ' damage' + (to || ''); });
    return s;
  }

  // Who "ends if X dies" names: on a skill's own text this is its user ("Hinata", "Sandaime", "himself"), so any
  // name or pronoun counts; "the target", "that enemy" or "Ibiki or the target" do not.
  function userTest() {
    return function (word) {
      var w = String(word || '').trim();
      if (/\bor\b|\band\b|target|enemy|ally|allies/i.test(w)) return false;
      return /^(?:he|she|they|the user|its user|its caster|the caster)$/i.test(w) || /^[A-Z][\w'’-]*(?:\s+[A-Z(][\w'’()-]*)?$/.test(w);
    };
  }

  function cleanup(text) {
    return text.replace(/\s{2,}/g, ' ').replace(/\s+([.,;])/g, '$1').replace(/([.;])\s*\./g, '$1').replace(/\.\s*;/g, '.')
      .replace(/,\s*\./g, '.').replace(/^\s+|\s+$/g, '');
  }

  // Splits text into sentences and the marks between them, keeping "*" with the sentence it follows.
  function sentences(text) {
    var out = [];
    var re = /[^.;]+(?:[.;]+\*?|$)/g;
    var m;
    while ((m = re.exec(text))) { if (m[0].trim()) out.push(m[0]); if (m.index === re.lastIndex) re.lastIndex++; }
    return out;
  }

  // Text the rules above can't take apart: [the text as written, how it reads now, classes it gains]. If the text
  // is edited later, the rules above take over again.
  var OVERRIDES = {
    '/chars/uzumaki-kushina|Life Link': [[
      "For 4 turns if either Kushina or one enemy dies, the other will die as well. The following 4 turns, this skill will be replaced by 'Life Transfer'. This skill ignores invulnerability and cannot be countered, reflected, ignored, removed or interact with other skills.",
      "For 4 turns if either Kushina or one enemy dies, the other will die as well. The following 4 turns, this skill will be replaced by 'Life Transfer'. This skill cannot be removed or interact with other skills.",
      ['Bypassing', 'Uncounterable', 'Unreflectable', 'Unignorable'],
    ]],
  };
  function override(fighterId, skillName, description) {
    var all = OVERRIDES[fighterId + '|' + skillName];
    // The website's skill lists may not say whose skill it is: the text itself still has to match.
    if (!all && !fighterId) {
      all = [];
      Object.keys(OVERRIDES).forEach(function (key) { if (key.slice(key.indexOf('|') + 1) === skillName) all = all.concat(OVERRIDES[key]); });
    }
    if (!all) return null;
    for (var i = 0; i < all.length; i++) if (all[i][0] === description) return all[i];
    return null;
  }

  function skillParts(skill, fighter) {
    var description = String((skill && skill.description) || '');
    var classes = String((skill && skill.classes) || '');
    var fixed = override(fighter && fighter.id, skill && skill.name, description);
    var found = {};
    var text;
    if (fixed) {
      text = fixed[1];
      (fixed[2] || []).forEach(function (c) { found[c] = true; });
    } else {
      var user = userTest();
      var out = [];
      var dropped = false;
      sentences(description).forEach(function (sentence, index) {
        var lead = sentence.match(/^\s*/)[0];
        var s = sentence.trim();
        s = propertySentence(s, found, user);
        if (s) s = actionClauses(s, found, index === 0);
        // After a sentence that was taken out ("Invisible; can't be removed."), the next one starts a sentence.
        if (s && dropped) s = s.charAt(0).toUpperCase() + s.slice(1);
        dropped = !s;
        if (s) out.push((out.length ? lead || (/^[A-Za-z0-9]/.test(s) ? ' ' : '') : '') + s);
        // A sentence taken out after "...; " leaves the one before it to end the thought.
        else if (out.length) out[out.length - 1] = out[out.length - 1].replace(/;(\s*)$/, '.$1');
      });
      text = out.join('');
      var instant = /(^|,\s*)\*?Instant\*?(?=\s*[,.]|$)/.test(classes) && !/(^|,\s*)\*?(Action|Ongoing|Control|Channeled)\b/.test(classes);
      if (found.Soulbound && !instant) {
        // Only Instant skills become Soulbound: anything else keeps saying it ends when its user dies.
        delete found.Soulbound;
        text = description;
        found = {};
        out = [];
        sentences(description).forEach(function (sentence, index) {
          var lead = sentence.match(/^\s*/)[0];
          var s = propertySentence(sentence.trim(), found, function () { return false; });
          if (s) s = actionClauses(s, found, index === 0);
          if (s) out.push(lead + s);
        });
        text = out.join('');
      }
    }
    var list = classes.replace(/\.\s*$/, '').split(/\s*,\s*/).filter(Boolean);
    if (found.Soulbound) list = list.map(function (c) { return c.replace(/^(\*?)Instant(\*?)$/, '$1Soulbound$2'); });
    ['Bypassing', 'Uncounterable', 'Unreflectable', 'Unignorable', 'Invisible'].forEach(function (c) {
      if (found[c] && list.indexOf(c) < 0) list.push(c);
    });
    var newClasses = list.length ? list.join(', ') + (/\.\s*$/.test(classes) ? '.' : '') : classes;
    return { description: rename(cleanup(text)), classes: newClasses };
  }

  var api = {
    KEY: KEY,
    EVENT: EVENT,
    mode: current,
    classic: function () { return current() === 'classic'; },
    set: setMode,
    // A skill as it should be shown: { description, classes }.
    skill: function (skill, fighter) {
      if (current() === 'classic') return { description: (skill && skill.description) || '', classes: (skill && skill.classes) || '' };
      return skillParts(skill, fighter);
    },
    description: function (skill, fighter) { return api.skill(skill, fighter).description; },
    classes: function (skill, fighter) { return api.skill(skill, fighter).classes; },
    // Any other text with skill words in it (effect notes, the Glossary, news): renames only.
    text: function (value) { return value == null || current() === 'classic' ? value : rename(String(value)); },
    // For tests: the new-terms version whatever the saved choice.
    newSkill: skillParts,
    newText: rename,
    OVERRIDES: OVERRIDES,
  };
  return api;
}));
