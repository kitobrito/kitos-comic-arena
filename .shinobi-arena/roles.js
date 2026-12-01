'use strict';

// Each Shinobi character's role, read from what their four skills do (the standard one-turn
// invulnerability skill is ignored). Same role names as Comic and Pokémon Arena:
// Damage, Controller, Support, Tank, Bruiser, Disruptor, Hybrid and Damage Support.
// Bruiser: hits hard and toughens himself up (damage on 2+ skills and self defense on 2+, or one of each).
(() => {
  const effects = {
    damage: /(?:deal|dealing|deals|steal|stealing|steals)\s+(?:\d+|an additional \d+)\s+(?:additional\s+)?(?:piercing\s+|affliction\s+)?(?:damage|health)|enem(?:y|ies)[^.]*?(?:will be dealt|take|takes|receive)\s+\d+\s+(?:piercing\s+|affliction\s+)?damage/,
    control: /\bstun|unable to use|cannot use (?:skills|any)/,
    support: /\bheal(?:s|ing)?\b[^.]*(?:ally|allies|himself or|herself or|teammate)|(?:allies|an ally|his team|her team|their team|teammate)[^.]*(?:destructible defense|damage reduction|invulnerab|gain|heal|immune|ignore|chakra)|(?:grant|granting|give|gives)[^.]*(?:allies|an ally)/,
    tank: /(?:gain|gains|granting (?:him|her)self|gaining)\s+\d+\s+(?:points of )?(?:permanent )?(?:destructible defense|damage reduction)|invulnerable for [2-9]|ignore (?:all )?(?:harmful|non-damage|stun)/,
    disrupt: /(?:remov|steal|drain|deplet)\w*\s+(?:\d+|one|all)?\s*(?:random\s+|\w+\s+(?:or \w+ )?)?chakra|increas\w* (?:the )?(?:cost|cooldown)|counter(?:ed|s)? (?:the )?(?:first|any|all|new|one)|reflect(?:s|ed)? (?:the )?(?:first|any|all|new|one)|cannot (?:reduce damage or )?become invulnerable|unable to (?:reduce damage or )?become invulnerable/,
  };
  const names = { damage: 'Damage', control: 'Controller', support: 'Support', tank: 'Tank', disrupt: 'Disruptor' };

  function counts(fighter) {
    const found = { damage: 0, control: 0, support: 0, tank: 0, disrupt: 0 };
    for (const skill of fighter.skills.slice(0, 4)) {
      const text = String(skill.description || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (/^this skill makes .* invulnerable for 1 turn\.?$/.test(text)) continue;
      for (const [kind, pattern] of Object.entries(effects)) if (pattern.test(text)) found[kind]++;
    }
    return found;
  }

  function roleOf(fighter) {
    const c = counts(fighter);
    if (c.support >= 2) return c.damage ? 'Damage Support' : 'Support';
    if (c.control >= 2) return 'Controller';
    if (c.disrupt >= 2) return 'Disruptor';
    if (c.tank >= 2) return c.damage >= 2 ? 'Bruiser' : 'Tank';
    if (c.damage >= 3) return 'Damage';
    if (c.damage === 2) return c.support === 1 ? 'Damage Support' : 'Damage';
    const kinds = Object.entries(c).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
    if (!kinds.length || kinds.length >= 3) return 'Hybrid';
    if (kinds.length === 2) {
      if (kinds[0][0] !== 'damage') return 'Hybrid';
      if (kinds[1][0] === 'tank') return 'Bruiser';
      return kinds[1][0] === 'support' ? 'Damage Support' : names[kinds[1][0]];
    }
    return names[kinds[0][0]];
  }

  const cache = new WeakMap();
  globalThis.ShinobiRoles = {
    counts,
    role(fighter) {
      if (!fighter?.skills) return 'Hybrid';
      if (!cache.has(fighter)) cache.set(fighter, roleOf(fighter));
      return cache.get(fighter);
    },
  };
})();
