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
//   Drainer    multiple chakra denial skills with stealing, or a kit built around improving a steal
//   Remover    a kit centered on removing enemy chakra
//   Controller stuns enemy skills
//   Counter    counters or reflects enemy skills
//   Disruptor  uses multiple skills to interfere with enemies through effects besides damage
//   Healer     heals allies
//   Protector  shields allies with damage reduction, destructible defense or invulnerability
//   Support    other help for allies
//   Bruiser    hits hard and toughens himself up
//   Tank       mostly toughens himself up
//   Hybrid     an even mix with no clear focus
//   Specialist built around one unusual mechanic that changes how the team plays (only set by hand)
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
    disrupt: /increas\w* (?:the )?(?:cost|cooldown)|(?:\d+|1) additional (?:random )?(?:chakra|cooldown)|cannot (?:reduce damage or )?become invulnerable|unable to (?:reduce damage or )?become invulnerable|cannot reduce damage|\bdelay\w*\b[^.]*\bskills?\b|\breveal\w*\b[^.]*\binvisible\b|\b(?:redirect|reflect|nullif|replac)\w*\b[^.]*\bskills?\b/,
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
    found.chakraDenial = 0;
    for (const skill of fighter.skills.slice(0, 4)) {
      const text = String(skill.description || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (/^this skill makes .* invulnerable for 1 turn\.?$/.test(text)) continue;
      for (const [kind, pattern] of Object.entries(effects)) {
        if (kind === 'disrupt' && !/enem(?:y|ies)|opponents?/.test(text)) continue;
        if (pattern.test(text)) found[kind]++;
      }
      if (effects.drain.test(text) || effects.remove.test(text)) found.chakraDenial++;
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
      ['Drainer', c.drain && c.chakraDenial >= 2 ? 2.6 + c.drain : 0],
      ['Remover', c.remove && c.chakraDenial >= 2 ? 2.5 + c.remove : 0],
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

  // Every battle-ready character's role, set by hand from what most of their skills do (Dec 2026 review).
  // A character missing from this list (for example a brand-new one) falls back to the automatic reading.
  const reviewed = {
    '/chars/uzumaki-naruto': 'Bruiser',
    '/chars/haruno-sakura': 'Healer',
    '/chars/uchiha-sasuke': 'Spiker',
    '/chars/inuzuka-kiba': 'Damage',
    '/chars/aburame-shino': 'Drainer',
    '/chars/hyuuga-hinata': 'Damage',
    '/chars/nara-shikamaru': 'Controller',
    '/chars/akimichi-chouji': 'Scaler',
    '/chars/yamanaka-ino': 'Controller',
    '/chars/tenten': 'AoE',
    '/chars/hyuuga-neji': 'Damage',
    '/chars/rock-lee': 'Scaler',
    '/chars/gaara-of-the-desert': 'Spiker',
    '/chars/kankuro': 'Damage',
    '/chars/temari': 'AoE',
    '/chars/tsuchi-kin': 'Damage',
    '/chars/abumi-zaku': 'AoE',
    '/chars/kinuta-dosu': 'Damage',
    '/chars/haku': 'Damage',
    '/chars/young-kakashi': 'Piercer',
    '/chars/uchiha-obito': 'Damage',
    '/chars/nohara-rin': 'Healer',
    '/chars/hyuuga-hanabi': 'Damage',
    '/chars/demon-brothers': 'Bruiser',
    '/chars/momochi-zabuza': 'Piercer',
    '/chars/oboro': 'AoE',
    '/chars/shigure': 'AoE',
    '/chars/shiore-orochimaru': 'Disruptor',
    '/chars/jiroubou': 'Damage',
    '/chars/kidoumaru': 'Spiker',
    '/chars/sakon': 'Bruiser',
    '/chars/tayuya': 'Controller',
    '/chars/kimimaro': 'Damage',
    '/chars/touji-mizuki': 'Assassin',
    '/chars/umino-iruka': 'Protector',
    '/chars/akadou-yoroi': 'Drainer',
    '/chars/tsurugi-misumi': 'Counter',
    '/chars/mitarashi-anko': 'Afflicter',
    '/chars/shizune': 'Healer',
    '/chars/yakushi-kabuto': 'Disruptor',
    '/chars/hatake-kakashi': 'Damage',
    '/chars/yuhi-kurenai': 'Controller',
    '/chars/sarutobi-asuma': 'AoE',
    '/chars/maito-gai': 'Spiker',
    '/chars/namikaze-minato': 'Damage',
    '/chars/uzumaki-kushina': 'Controller',
    '/chars/gekko-hayate': 'Scaler',
    '/chars/baki': 'Assassin',
    '/chars/orochimaru': 'Damage',
    '/chars/jiraiya': 'AoE',
    '/chars/tsunade': 'Healer',
    '/chars/sandaime-hokage': 'Afflicter',
    '/chars/shodai-hokage': 'AoE',
    '/chars/nidaime-hokage': 'AoE',
    '/chars/yondaime-hokage': 'Assassin',
    '/chars/gaara-rehabilitated': 'Protector',
    '/chars/5th-gate-rock-lee': 'Spiker',
    '/chars/drunken-lee': 'Damage',
    '/chars/cursed-seal-mizuki': 'Bruiser',
    '/chars/kyuubi-naruto': 'Spiker',
    '/chars/cursed-seal-sasuke': 'Spiker',
    '/chars/shukaku-gaara': 'Bruiser',
    '/chars/hoshigaki-kisame': 'Controller',
    '/chars/uchiha-itachi': 'Afflicter',
    '/chars/uzumaki-naruto-(s)': 'Piercer',
    '/chars/haruno-sakura-(s)': 'Piercer',
    '/chars/sai-(s)': 'Controller',
    '/chars/inuzuka-kiba-(s)': 'Damage',
    '/chars/aburame-shino-(s)': 'Afflicter',
    '/chars/hyuuga-hinata-(s)': 'Piercer',
    '/chars/nara-shikamaru-(s)': 'Controller',
    '/chars/akimichi-chouji-(s)': 'Bruiser',
    '/chars/yamanaka-ino-(s)': 'Controller',
    '/chars/tenten-(s)': 'AoE',
    '/chars/hyuuga-neji-(s)': 'Remover',
    '/chars/rock-lee-(s)': 'Piercer',
    '/chars/sarutobi-konohamaru-(s)': 'AoE',
    '/chars/hatake-kakashi-(s)': 'Spiker',
    '/chars/yamato-(s)': 'Controller',
    '/chars/maito-gai-(s)': 'Scaler',
    '/chars/sarutobi-asuma-(s)': 'Assassin',
    '/chars/chiriku-(s)': 'Protector',
    '/chars/yamashiro-aoba-(s)': 'AoE',
    '/chars/izumo-and-kotetsu-(s)': 'Spiker',
    '/chars/inuzuka-tsume-(s)': 'Bruiser',
    '/chars/yamanaka-inoichi-(s)': 'Disruptor',
    '/chars/morino-ibiki-(s)': 'Assassin',
    '/chars/akimichi-chouza-(s)': 'Protector',
    '/chars/war-chouza': 'Protector',
    '/chars/hyuuga-hiashi-(s)': 'Disruptor',
    '/chars/nara-shikaku-(s)': 'Controller',
    '/chars/shizune-(s)': 'Healer',
    '/chars/aburame-torune-(s)': 'Remover',
    '/chars/yamanaka-fu-(s)': 'Damage',
    '/chars/shimura-danzo-(s)': 'Tank',
    '/chars/mother-and-father-puppeteer-chiyo-(s)': 'Counter',
    '/chars/chiyo-(s)': 'Support',
    '/chars/kankuro-(s)': 'Damage',
    '/chars/kazekage-gaara-(s)': 'Scaler',
    '/chars/temari-(s)': 'AoE',
    '/chars/maki-(s)': 'Controller',
    '/chars/uzuki-yugao': 'Piercer',
    '/chars/dodai-(s)': 'Controller',
    '/chars/akatsuchi-(s)': 'Damage',
    '/chars/kurotsuchi-(s)': 'Damage',
    '/chars/ittan-(s)': 'Support',
    '/chars/kitsuchi-(s)': 'Controller',
    '/chars/nii-yugito-(s)': 'Damage',
    '/chars/killer-bee-(s)': 'Damage',
    '/chars/hachibi-bee-(s)': 'Scaler',
    '/chars/darui-(s)': 'Damage',
    '/chars/omoi-(s)': 'Controller',
    '/chars/shee-(s)': 'Healer',
    '/chars/atsui-(s)': 'Afflicter',
    '/chars/ao-(s)': 'Disruptor',
    '/chars/chojuro-(s)': 'Piercer',
    '/chars/fuuton-naruto-(s)': 'Piercer',
    '/chars/four-tail-kyuubi-naruto-(s)': 'Bruiser',
    '/chars/jiraiya-(s)': 'Damage',
    '/chars/sennin-jiraiya-(s)': 'Piercer',
    '/chars/fukasaku-(s)': 'Disruptor',
    '/chars/shima-(s)': 'Controller',
    '/chars/sennin-naruto-(s)': 'Controller',
    '/chars/orochimaru-(s)': 'Controller',
    '/chars/yakushi-kabuto-(s)': 'Hybrid',
    '/chars/uchiha-sasuke-(s)': 'Piercer',
    '/chars/hozuki-suigetsu-(s)': 'Bruiser',
    '/chars/karin-(s)': 'Support',
    '/chars/juugo-(s)': 'Bruiser',
    '/chars/cursed-seal-juugo-(s)': 'Damage',
    '/chars/hebi-sasuke-(s)': 'Assassin',
    '/chars/mangekyou-sasuke-(s)': 'Afflicter',
    '/chars/susanoo-sasuke-(s)': 'Bruiser',
    '/chars/raikage-(s)': 'Damage',
    '/chars/mizukage-(s)': 'Afflicter',
    '/chars/tsuchikage-(s)': 'Disruptor',
    '/chars/tsunade-(s)': 'Healer',
    '/chars/mifune-(s)': 'Piercer',
    '/chars/senju-hashirama': 'Bruiser',
    '/chars/uchiha-madara': 'Bruiser',
    '/chars/uchiha-shisui-(s)': 'Disruptor',
    '/chars/utakata-(s)': 'Remover',
    '/chars/karatachi-yagura': 'AoE',
    '/chars/guren-(s)': 'Damage',
    '/chars/deidara-(s)': 'AoE',
    '/chars/true-art-deidara-(s)': 'Bruiser',
    '/chars/hiruko-sasori-(s)': 'Afflicter',
    '/chars/kisame-body-double-(s)': 'Disruptor',
    '/chars/itachi-body-double-(s)': 'Counter',
    '/chars/sasori-of-the-red-sand-(s)': 'Bruiser',
    '/chars/true-form-sasori': 'Afflicter',
    '/chars/hidan-(s)': 'Damage',
    '/chars/kakuzu-(s)': 'Assassin',
    '/chars/monster-form-kakuzu-(s)': 'Bruiser',
    '/chars/hoshigaki-kisame-(s)': 'Remover',
    '/chars/samehada-fusion-kisame-(s)': 'Disruptor',
    '/chars/uchiha-itachi-(s)': 'Counter',
    '/chars/susanoo-itachi-(s)': 'Bruiser',
    '/chars/yahiko-(s)': 'Protector',
    '/chars/nagato-(s)': 'AoE',
    '/chars/konan-(s)': 'Damage',
    '/chars/animal-path-pein-(s)': 'AoE',
    '/chars/female-animal-path-pein-(s)': 'Protector',
    '/chars/asura-path-pein-(s)': 'Piercer',
    '/chars/human-path-pein-(s)': 'Disruptor',
    '/chars/preta-path-pein-(s)': 'Remover',
    '/chars/naraka-path-pein-(s)': 'Healer',
    '/chars/deva-path-pein-(s)': 'Disruptor',
    '/chars/zetsu-(s)': 'Support',
    '/chars/white-zetsu-(s)': 'Scaler',
    '/chars/masked-man': 'Bruiser',
    '/chars/goofy-tobi-(s)': 'Disruptor',
    '/chars/tobi-(s)': 'Piercer',
    '/chars/konan-of-the-rain-(s)': 'Controller',
    '/chars/shinobi-alliance-naruto-(s)': 'AoE',
    '/chars/shinobi-alliance-sakura-(s)': 'Healer',
    '/chars/shinobi-alliance-sai-(s)': 'Controller',
    '/chars/shinobi-alliance-kakashi-(s)': 'Piercer',
    '/chars/shinobi-alliance-shikamaru-(s)': 'Controller',
    '/chars/shinobi-alliance-chouji-(s)': 'Damage',
    '/chars/shinobi-alliance-ino-(s)': 'Disruptor',
    '/chars/shinobi-alliance-shino-(s)': 'Afflicter',
    '/chars/shinobi-alliance-hinata-(s)': 'Piercer',
    '/chars/shinobi-alliance-kiba-(s)': 'Damage',
    '/chars/shinobi-alliance-tenten-(s)': 'Afflicter',
    '/chars/shinobi-alliance-lee-(s)': 'Scaler',
    '/chars/shinobi-alliance-neji-(s)': 'Damage',
    '/chars/shinobi-alliance-gaara-(s)': 'Protector',
    '/chars/shinobi-alliance-temari-(s)': 'Piercer',
    '/chars/shinobi-alliance-kankuro-(s)': 'Protector',
    '/chars/shinobi-alliance-bee-(s)': 'Drainer',
    '/chars/shinobi-alliance-tsunade-(s)': 'Healer',
    '/chars/shinobi-alliance-mei-(s)': 'Controller',
    '/chars/edo-tensei-pakura-(s)': 'Afflicter',
    '/chars/edo-tensei-chukichi-(s)': 'Hybrid',
    '/chars/edo-tensei-haku-(s)': 'Damage',
    '/chars/edo-tensei-zabuza-(s)': 'Disruptor',
    '/chars/edo-tensei-mangetsu-(s)': 'Tank',
    '/chars/edo-tensei-jinpachi-(s)': 'Bruiser',
    '/chars/edo-tensei-jinin-(s)': 'Damage',
    '/chars/edo-tensei-ameyuri-(s)': 'Damage',
    '/chars/edo-tensei-fuguki-(s)': 'Scaler',
    '/chars/edo-tensei-kuriarare-(s)': 'Scaler',
    '/chars/edo-tensei-chiyo-(s)': 'Controller',
    '/chars/edo-tensei-hanzo-(s)': 'Afflicter',
    '/chars/edo-tensei-kinkaku-(s)': 'Afflicter',
    '/chars/edo-tensei-ginkaku-(s)': 'Controller',
    '/chars/edo-tensei-deidara-(s)': 'AoE',
    '/chars/edo-tensei-sasori-(s)': 'Counter',
    '/chars/edo-tensei-kakuzu-(s)': 'Spiker',
    '/chars/edo-tensei-nagato-(s)': 'Drainer',
    '/chars/edo-tensei-itachi-(s)': 'AoE',
    '/chars/et-susanoo-itachi-(s)': 'Damage',
    '/chars/et-sandaime-raikage-(s)': 'Spiker',
    '/chars/edo-tensei-muu-(s)': 'Support',
    '/chars/edo-tensei-rasa-(s)': 'Bruiser',
    '/chars/et-nidaime-mizukage-(s)': 'Protector',
    '/chars/edo-tensei-yota-(s)': 'Scaler',
    '/chars/edo-tensei-jiroubou-(s)': 'Scaler',
    '/chars/edo-tensei-kidoumaru-(s)': 'Scaler',
    '/chars/edo-tensei-tayuya-(s)': 'Afflicter',
    '/chars/edo-tensei-sakon-(s)': 'Controller',
    '/chars/edo-tensei-kimimaro-(s)': 'Scaler',
    '/chars/white-snake-kabuto-(s)': 'Afflicter',
    '/chars/edo-tensei-yugito-(s)': 'Assassin',
    '/chars/edo-tensei-yagura-(s)': 'Disruptor',
    '/chars/edo-tensei-roshi-(s)': 'Afflicter',
    '/chars/edo-tensei-fuu-(s)': 'Damage',
    '/chars/edo-tensei-torune-aburame-(s)': 'Afflicter',
    '/chars/sennin-kabuto-(s)': 'Disruptor',
    '/chars/shinobi-war-tobi-(s)': 'Hybrid',
    '/chars/young-kushina': 'Hybrid',
    '/chars/young-yahiko-(s)': 'Damage',
    '/chars/young-nagato-(s)': 'Controller',
    '/chars/young-konan-(s)': 'Damage',
    '/chars/hanzo-of-the-salamander-(s)': 'Afflicter',
    '/chars/et-mokuton-madara-(s)': 'AoE',
    '/chars/edo-tensei-susanoo-madara-(s)': 'Bruiser',
    '/chars/shinobi-war-might-guy-(s)': 'Spiker',
    '/chars/twin-dragons-might-guy': 'Bruiser',
    '/chars/shinobi-alliance-darui-(s)': 'Afflicter',
    '/chars/shinobi-alliance-a-(s)': 'Piercer',
    '/chars/shinobi-alliance-ohnoki-(s)': 'Spiker',
    '/chars/uchiha-obito-(s)': 'Damage',
    '/chars/ten-tailed-obito-(s)': 'Scaler',
    '/chars/rehabilitated-obito-(s)': 'Disruptor',
    '/chars/bird-mask-anbu-captain': 'Disruptor',
    '/chars/boar-masked-anbu-captain': 'Controller',
    '/chars/zo': 'Afflicter',
    '/chars/white-snake-orochimaru-(s)': 'Afflicter',
    '/chars/eight-headed-serpent-(s)': 'Specialist',
    '/chars/edo-tensei-rinnegan-madara-(s)': 'Disruptor',
    '/chars/edo-tensei-sharingan-madara-(s)': 'Bruiser',
    '/chars/the-reaper-of-death': 'Specialist',
    '/chars/shukaku': 'Disruptor',
    '/chars/matatabi': 'Scaler',
    '/chars/isobu': 'Tank',
    '/chars/son-goku': 'Afflicter',
    '/chars/kokuo': 'AoE',
    '/chars/saiken': 'Afflicter',
    '/chars/chomei': 'Disruptor',
    '/chars/gyuki': 'Afflicter',
    '/chars/akatsuki-sasuke': 'Afflicter',
    '/chars/kurama': 'Specialist',
    '/chars/kurama-chakra-mode-ii-naruto': 'Support',
    '/chars/gedo-mazo': 'Scaler',
    '/chars/might-guy-8th-gate': 'Assassin',
    '/chars/kinkaku-edo-tensei-kyuubi': 'Tank',
    // Juubi - Ten-Tails takes the whole team; his Fissions back him up.
    '/chars/juubi': 'Specialist',
    '/chars/ten-tails-fission': 'Support',
  };

  const cache = new WeakMap();
  globalThis.ShinobiRoles = {
    counts,
    names: ['Assassin', 'Spiker', 'AoE', 'Afflicter', 'Piercer', 'Scaler', 'Damage', 'Drainer', 'Remover', 'Controller',
      'Counter', 'Disruptor', 'Healer', 'Protector', 'Support', 'Bruiser', 'Tank', 'Hybrid', 'Specialist'],
    // The role in code (the hand-set list, else read from the skills), ignoring the website editor.
    codeRole(fighterOrId) {
      const fighter = typeof fighterOrId === 'string'
        ? globalThis.shinobiRoster?.roster?.find(entry => entry.id === fighterOrId) : fighterOrId;
      if (!fighter?.skills) return reviewed[fighterOrId] ?? 'Hybrid';
      if (!cache.has(fighter)) cache.set(fighter, reviewed[fighter.id] ?? roleOf(fighter));
      return cache.get(fighter);
    },
    // The role shown everywhere: one typed in the website character editor (any text, not only these names),
    // else the role in code.
    role(fighter) {
      if (!fighter?.skills) return 'Hybrid';
      const code = this.codeRole(fighter);
      const edited = globalThis.ShinobiCharacterEdits?.roleFor?.(fighter.id, code);
      return typeof edited === 'string' && edited.trim() ? edited.trim() : code;
    },
  };
})();
