'use strict';

// Each Shinobi character's role, read from what their four skills do (the standard one-turn
// invulnerability skill is ignored). Damage dealers are split into archetypes:
//   Assassin   finishes low-health enemies (executes, or bonus damage at low health)
//   Spiker     one skill can deal 50+ damage to one enemy (bonuses included), without an execute
//   AoE        damages all enemies with most of their attacks
//   Afflicter  deals affliction damage, often over time
//   Piercer    deals piercing damage that ignores damage reduction
//   Scaler     gets stronger with stacks or repeated uses
//   Damage     a straightforward damage dealer
// Utility roles:
//   Drainer    steals enemy chakra
//   Remover    removes enemy chakra
//   Controller stuns enemy skills
//   Counter    counters or reflects enemy skills
//   Disruptor  raises costs and cooldowns or stops enemies reducing damage / becoming invulnerable
//   Healer     heals allies
//   Protector  shields allies with damage reduction, destructible defense or invulnerability
//   Support    other help for allies
//   Bruiser    hits hard and toughens himself up
//   Tank       mostly toughens himself up
//   Hybrid     an even mix with no clear focus
(() => {
  const num = String.raw`(?:\d+|an additional \d+)`;
  const effects = {
    damage: new RegExp(String.raw`(?:deal|dealing|deals|does|steal|stealing|steals)\s+${num}\s+(?:additional\s+)?(?:piercing\s+|affliction\s+)?(?:damage|health)|enem(?:y|ies)[^.]*?(?:will be dealt|take|takes|receive)\s+\d+\s+(?:piercing\s+|affliction\s+)?damage`),
    execute: /health drops to \d+ or less|instantly kill|will be killed|kills? (?:them|that enemy)|health is \d+ or less|\d+ (?:hp|health) or less|at or below \d+ health|executes? (?:one|an) enemy/,
    affliction: /(?:deal|deals|dealing|does|steal|steals|stealing|for)\s+\d+\s+(?:additional\s+)?affliction|enem(?:y|ies)[^.]*?takes?\s+\d+\s+affliction|\binfect(?:s|ed|ion|ions)?\b|\bpoison/,
    piercing: /(?:deal|deals|dealing|does)\s+\d+\s+(?:additional\s+)?piercing/,
    scaling: /for each|per stack|stacks?\b|permanently (?:increase|deal)|increases? by \d+|each time [^.]*?(?:additional|more) damage|deals? \d+ (?:additional|more) damage each/,
    drain: /steal\w*\s+(?:\d+|one|a|all)?\s*(?:random\s+|\w+\s+)?chakra|gains? (?:\d+|one|a) (?:random )?chakra[^.]*from/,
    remove: /(?:remov|drain|deplet|destroy)\w*\s+(?:\d+|one|a|all)?\s*(?:random\s+|\w+\s+(?:or \w+ )?)?chakra|loses? (?:\d+|one|a|all) (?:random |\w+ )?chakra/,
    control: /\bstun|unable to use|cannot use (?:skills|any)/,
    counter: /(?:will be|are|is) (?:countered|reflected)|reflected (?:back|to)|\bcounters? (?:the|any|all|it|that|their|harmful|new|first|one)|\breflects? (?:the|any|all|it|that|their|harmful|new|first|one|\d+%)/,
    disrupt: /increas\w* (?:the )?(?:cost|cooldown)|(?:\d+|1) additional (?:random )?(?:chakra|cooldown)|cannot (?:reduce damage or )?become invulnerable|unable to (?:reduce damage or )?become invulnerable|cannot reduce damage/,
    heal: /\bheal(?:s|ing)?\b[^.]*(?:ally|allies|himself or|herself or|teammate|his team|her team|their team)|(?:allies|an ally|his team|her team|their team)[^.]*\bheal/,
    protect: /(?:allies|an ally|one ally|his team|her team|their team|teammate)[^.]*(?:destructible defense|damage reduction|invulnerab)|(?:grant|granting|give|gives)[^.]*(?:allies|an ally)[^.]*(?:defense|reduction|invulnerab)/,
    support: /(?:allies|an ally|his team|her team|their team|teammate)[^.]*(?:gain|immune|ignore|chakra|improved|additional damage)|(?:grant|granting|give|gives)[^.]*(?:allies|an ally)/,
    tank: /(?:gain|gains|granting (?:him|her)self|gaining)\s+\d+\s+(?:points of )?(?:permanent )?(?:destructible defense|damage reduction)|invulnerable for [2-9]|ignore (?:all )?(?:harmful|non-damage|stun)|\bheals? (?:himself|herself)(?! or)|% (?:unpierceable )?damage reduction/,
  };
  // Area attacks: a damaging skill that hits all (or each) enemy.
  const areaAttack = text => /\b(?:all|each|every) enem/.test(text);
  // The biggest single hit a skill can deal (improved versions included); "additional" bonuses don't count.
  const biggestHit = text => {
    let best = 0;
    for (const match of text.matchAll(/(?<!additional )(\d+)\s+(?:piercing\s+|affliction\s+)?damage/g)) best = Math.max(best, Number(match[1]));
    return best;
  };

  function counts(fighter) {
    const found = Object.fromEntries(Object.keys(effects).map(kind => [kind, 0]));
    found.spike = 0;
    found.aoe = 0;
    for (const skill of fighter.skills.slice(0, 4)) {
      const text = String(skill.description || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (/^this skill makes .* invulnerable for 1 turn\.?$/.test(text)) continue;
      for (const [kind, pattern] of Object.entries(effects)) if (pattern.test(text)) found[kind]++;
      if (!effects.damage.test(text)) continue;
      if (areaAttack(text)) found.aoe++;
      else if (biggestHit(text) >= 50) found.spike++;
    }
    if (found.drain) found.remove = Math.max(0, found.remove - found.drain);
    return found;
  }

  // Highest score wins; on a tie the earlier role in this list wins.
  function roleOf(fighter) {
    const c = counts(fighter);
    const dealer = c.damage >= 2;
    const scores = [
      ['Healer', c.heal >= 2 || (c.heal && !dealer) ? 3 + c.heal : 0],
      ['Protector', c.protect >= 2 ? 3 + c.protect : c.protect && c.heal ? 2.5 : 0],
      ['Drainer', c.drain ? 2.6 + c.drain : 0],
      ['Remover', c.remove ? 2.5 + c.remove : 0],
      ['Assassin', dealer && c.execute ? 2.4 + c.execute : 0],
      ['Controller', c.control >= 2 ? 1.5 + c.control : 0],
      ['Counter', c.counter ? 2 + c.counter : 0],
      ['Disruptor', c.disrupt >= 2 ? 1.6 + c.disrupt : 0],
      ['AoE', dealer && (c.aoe >= 2 || c.aoe * 2 >= c.damage) ? 1.5 + c.aoe : 0],
      ['Afflicter', dealer && c.affliction >= 2 ? 1.2 + c.affliction : 0],
      ['Bruiser', dealer && c.tank >= 2 ? 1.4 + c.tank : 0],
      ['Spiker', dealer && c.spike ? 1.7 + c.spike : 0],
      ['Scaler', dealer && c.scaling >= 2 ? 1.1 + c.scaling : 0],
      ['Piercer', dealer && c.piercing >= 2 ? 1 + c.piercing : 0],
      ['Tank', !dealer && c.tank >= 2 ? 2 + c.tank : 0],
      ['Support', c.support >= 2 || c.heal || c.protect ? 1.5 + c.support : 0],
      ['Damage', dealer ? 1 + c.damage / 10 : 0],
    ];
    let best = ['Hybrid', 0];
    for (const entry of scores) if (entry[1] > best[1]) best = entry;
    return best[0];
  }

  // Roles checked by hand against each character's skills (Dec 2026 audit). These win over the
  // automatic reading; characters not listed here use the automatic reading, which the audit confirmed.
  const reviewed = {
    // Spikers hit for 50+ damage with one skill (bonuses included).
    '/chars/uzumaki-naruto': 'Bruiser',
    '/chars/momochi-zabuza': 'Piercer',
    '/chars/kimimaro': 'Damage',
    '/chars/cursed-seal-mizuki': 'Bruiser',
    '/chars/cursed-seal-juugo-(s)': 'Damage',
    '/chars/uchiha-sasuke': 'Spiker',
    '/chars/5th-gate-rock-lee': 'Spiker',
    '/chars/izumo-and-kotetsu-(s)': 'Spiker',
    '/chars/edo-tensei-kakuzu-(s)': 'Spiker',
    '/chars/kidoumaru': 'Spiker',
    '/chars/hatake-kakashi-(s)': 'Spiker',
    '/chars/cursed-seal-sasuke': 'Spiker',
    '/chars/aburame-shino': 'Drainer',
    '/chars/nara-shikamaru': 'Controller',
    '/chars/akimichi-chouji': 'Scaler',
    '/chars/yamanaka-ino': 'Controller',
    '/chars/gaara-of-the-desert': 'Spiker',
    '/chars/young-kakashi': 'Piercer',
    '/chars/demon-brothers': 'Bruiser',
    '/chars/shigure': 'Piercer',
    '/chars/sakon': 'Bruiser',
    '/chars/tayuya': 'Controller',
    '/chars/touji-mizuki': 'Assassin',
    '/chars/umino-iruka': 'Protector',
    '/chars/tsurugi-misumi': 'Counter',
    '/chars/shizune': 'Healer',
    '/chars/yakushi-kabuto': 'Disruptor',
    '/chars/sarutobi-asuma': 'AoE',
    '/chars/shukaku-gaara': 'Bruiser',
    '/chars/uchiha-itachi': 'Afflicter',
    '/chars/uzumaki-naruto-(s)': 'Piercer',
    '/chars/inuzuka-kiba-(s)': 'Damage',
    '/chars/nara-shikamaru-(s)': 'Controller',
    '/chars/akimichi-chouji-(s)': 'Bruiser',
    '/chars/yamanaka-ino-(s)': 'Controller',
    '/chars/hyuuga-neji-(s)': 'Remover',
    '/chars/yamato-(s)': 'Controller',
    '/chars/maito-gai-(s)': 'Scaler',
    '/chars/sarutobi-asuma-(s)': 'Assassin',
    '/chars/inuzuka-tsume-(s)': 'Bruiser',
    '/chars/yamanaka-inoichi-(s)': 'Disruptor',
    '/chars/akimichi-chouza-(s)': 'Protector',
    '/chars/aburame-torune-(s)': 'Remover',
    '/chars/edo-tensei-torune-aburame-(s)': 'Afflicter',
    '/chars/chiyo-(s)': 'Support',
    '/chars/kazekage-gaara-(s)': 'Scaler',
    '/chars/shee-(s)': 'Healer',
    '/chars/chojuro-(s)': 'Piercer',
    '/chars/four-tail-kyuubi-naruto-(s)': 'Bruiser',
    '/chars/sennin-naruto-(s)': 'Controller',
    '/chars/juugo-(s)': 'Bruiser',
    '/chars/mangekyou-sasuke-(s)': 'Afflicter',
    '/chars/susanoo-sasuke-(s)': 'Bruiser',
    '/chars/tsuchikage-(s)': 'Disruptor',
    '/chars/mifune-(s)': 'Piercer',
    '/chars/uchiha-madara': 'Bruiser',
    '/chars/deidara-(s)': 'AoE',
    '/chars/kisame-body-double-(s)': 'Disruptor',
    '/chars/hoshigaki-kisame-(s)': 'Remover',
    '/chars/samehada-fusion-kisame-(s)': 'Disruptor',
    '/chars/true-form-sasori': 'Afflicter',
    '/chars/hidan-(s)': 'Counter',
    '/chars/susanoo-itachi-(s)': 'Bruiser',
    '/chars/yahiko-(s)': 'Protector',
    '/chars/nagato-(s)': 'Healer',
    '/chars/asura-path-pein-(s)': 'Piercer',
    '/chars/white-zetsu-(s)': 'Scaler',
    '/chars/masked-man': 'Bruiser',
    '/chars/konan-of-the-rain-(s)': 'Controller',
    '/chars/shinobi-alliance-naruto-(s)': 'AoE',
    '/chars/shinobi-alliance-sai-(s)': 'Controller',
    '/chars/shinobi-alliance-shikamaru-(s)': 'Controller',
    '/chars/shinobi-alliance-chouji-(s)': 'Damage',
    '/chars/shinobi-alliance-ino-(s)': 'Disruptor',
    '/chars/shinobi-alliance-shino-(s)': 'Afflicter',
    '/chars/shinobi-alliance-tenten-(s)': 'Afflicter',
    '/chars/shinobi-alliance-gaara-(s)': 'Protector',
    '/chars/shinobi-alliance-kankuro-(s)': 'Tank',
    '/chars/shinobi-alliance-bee-(s)': 'Drainer',
    '/chars/shinobi-alliance-tsunade-(s)': 'Healer',
    '/chars/edo-tensei-chukichi-(s)': 'Disruptor',
    '/chars/edo-tensei-zabuza-(s)': 'Disruptor',
    '/chars/edo-tensei-mangetsu-(s)': 'Bruiser',
    '/chars/edo-tensei-ameyuri-(s)': 'Disruptor',
    '/chars/edo-tensei-hanzo-(s)': 'Afflicter',
    '/chars/edo-tensei-kidoumaru-(s)': 'Scaler',
    '/chars/edo-tensei-roshi-(s)': 'Afflicter',
    '/chars/sennin-kabuto-(s)': 'Disruptor',
    '/chars/shinobi-war-tobi-(s)': 'Hybrid',
    '/chars/hanzo-of-the-salamander-(s)': 'Afflicter',
    '/chars/edo-tensei-susanoo-madara-(s)': 'Bruiser',
    '/chars/shinobi-war-might-guy-(s)': 'Spiker',
    '/chars/twin-dragons-might-guy': 'Bruiser',
    '/chars/shinobi-alliance-darui-(s)': 'Afflicter',
    '/chars/shinobi-alliance-ohnoki-(s)': 'Spiker',
  };

  const cache = new WeakMap();
  globalThis.ShinobiRoles = {
    counts,
    names: ['Assassin', 'Spiker', 'AoE', 'Afflicter', 'Piercer', 'Scaler', 'Damage', 'Drainer', 'Remover', 'Controller',
      'Counter', 'Disruptor', 'Healer', 'Protector', 'Support', 'Bruiser', 'Tank', 'Hybrid'],
    role(fighter) {
      if (!fighter?.skills) return 'Hybrid';
      if (!cache.has(fighter)) cache.set(fighter, reviewed[fighter.id] ?? roleOf(fighter));
      return cache.get(fighter);
    },
  };
})();
