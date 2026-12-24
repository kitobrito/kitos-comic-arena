'use strict';

// Short effect descriptions for the battle info tabs (match.js), Naruto-Arena style: what a skill's effect is
// doing to the character it sits on, one line per effect. Keyed by character id, then skill name; 'enemy' is
// shown when the effect is on the other team, 'self' on the user, 'ally' on a teammate (falls back to 'self').
globalThis.shinobiEffectTips = {
  "/chars/uzumaki-naruto": {
  "Rasengan": {
  "enemy": [
  "Their skills are stunned." ]
  },
  "Shadow Clones": {
  "self": [
  "15 damage reduction (10 unpierceable instead after 'Kyuubi's Chakra Awakening').",
  "'Uzumaki Naruto Combo' deals 10 more damage.",
  "'Rasengan' can be used." ]
  },
  "Sexy Technique": {
  "self": [
  "Invulnerable." ]
  },
  "Kyuubi's Presence": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Kyuubi's Chakra Awakening": {
  "self": [
  "Heals 5 health every turn.",
  "'Shadow Clones' gives 10 unpierceable damage reduction." ]
  }
 },
  "/chars/haruno-sakura": {
  "KO Punch": {
  "enemy": [
  "Their physical and mental skills are stunned." ]
  },
  "Inner Sakura": {
  "self": [
  "10 damage reduction.",
  "Ignores non-damage effects.",
  "'KO Punch' deals 10 more damage.",
  "'Cure' heals 10 more health." ]
  },
  "Sakura Replacement Technique": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uchiha-sasuke": {
  "Sharingan": {
  "self": [
  "5 damage reduction.",
  "'Chidori' can be used." ],
  "enemy": [
  "Takes 15 more damage from 'Lion Combo' and 'Chidori'.",
  "Exposed after Cursed Seal Awakening." ]
  },
  "Swift Block": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Cursed Seal Awakening": {
  "self": [
  "10 unpierceable damage reduction.",
  "'Sharingan' also stops the enemy reducing damage or becoming invulnerable." ]
  }
 },
  "/chars/inuzuka-kiba": {
  "Double Headed Wolf": {
  "enemy": [
  "Takes 15 damage each turn." ],
  "self": [
  "10 unpierceable damage reduction.",
  "'Garouga' costs 1 less random chakra." ]
  },
  "Dynamic Air Marking": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 10 more damage from 'Double Headed Wolf' and 'Garouga'." ]
  },
  "Smoke Bomb": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/aburame-shino": {
  "Female Bug": {
  "enemy": [
  "'Chakra Leach' steals 5 more health from them.",
  "If they use a new harmful skill, they deal 5 less non-affliction damage for 1 turn." ]
  },
  "Bug Wall": {
  "self": [
  "Destructible defense." ],
  "ally": [
  "Destructible defense." ]
  },
  "Bug Clone": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hyuuga-hinata": {
  "Hinata Gentle Fist": {
  "enemy": [
  "Takes 10 more damage from Hinata's skills." ]
  },
  "Eight Trigrams 64 Palms Protection": {
  "enemy": [
  "Takes 10 piercing damage each turn (15 during 'Byakugan')." ],
  "self": [
  "10 unpierceable damage reduction." ]
  },
  "Byakugan": {
  "self": [
  "5 damage reduction.",
  "Hinata's skills are improved.",
  "Reveals invisible enemy skills." ]
  },
  "Hinata Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/nara-shikamaru": {
  "Meditate": {
  "enemy": [
  "'Shadow-Neck Bind' and 'Shadow Imitation' last 1 more turn on them." ]
  },
  "Shadow-Neck Bind": {
  "enemy": [
  "Takes 15 damage each turn.",
  "Can't reduce damage or become invulnerable." ]
  },
  "Shadow Imitation": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Shikamaru Hide": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/akimichi-chouji": {
  "Meat Tank": {
  "self": [
  "Invulnerable." ],
  "enemy": [
  "Takes 10 damage each turn." ]
  },
  "Akimichi Pills": {
  "self": [
  "'Partial Double Size' deals 20 more damage.",
  "'Meat Tank' deals 10 more damage.",
  "Each pill adds 5 affliction damage and 2 random chakra to the next." ]
  },
  "Effortless Block": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Butterfly Mode": {
  "self": [
  "75% unpierceable damage reduction.",
  "Gains 1 random chakra every turn." ]
  }
 },
  "/chars/yamanaka-ino": {
  "Mind Body Disturbance": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Can't reduce damage or become invulnerable." ]
  },
  "Change of Heart": {
  "enemy": [
  "Stunned.",
  "Can't reduce damage or become invulnerable." ],
  "self": [
  "'Change of Heart' is replaced by 'Art of the Valentine'." ]
  },
  "Chakra Hair Strand Trap": {
  "enemy": [
  "If they use a new harmful skill: 'Change of Heart' lasts 1 more turn on them and 'Mind Body Disturbance' lasts 2 turns on them." ]
  },
  "Ino Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tenten": {
  "Weapon Scroll: Endless Arsenal": {
  "enemy": [
  "A random weapon is thrown at each of them each turn (1 more for every 'Twin Rising Dragons Full Release' used)." ],
  "self": [
  "Throws a random weapon at each enemy each turn (1 more for every 'Twin Rising Dragons Full Release' used).",
  "'Weapon Scroll: Endless Arsenal' is replaced by 'Weapon Scroll: Single Volley'." ]
  },
  "Weapon Scroll: Single Volley": {
  "enemy": [
  "Being damaged adds a stack for 'Twin Rising Dragons Trap', at most one a turn." ]
  },
  "Twin Rising Dragons Trap": {
  "enemy": [
  "Physical and chakra skills are stunned." ]
  },
  "Twin Rising Dragons Full Release": {
  "self": [
  "Throws 1 random weapon at 3 random enemies each turn.",
  "Invulnerable to non-mental skills.",
  "'Twin Rising Dragons Trap' also stuns physical and chakra skills." ]
  },
  "Spiked Boulder Shield": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hyuuga-neji": {
  "Chakra Chop": {
  "self": [
  "Ignores stuns." ]
  },
  "8-Trigrams 64-Palms": {
  "self": [
  "Each use of '8-Trigrams 64-Palms' doubles its damage." ]
  },
  "8-Trigrams Circle": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "'8-Trigrams 64-Palms' is used twice on them, and both hits of '8-Trigrams 128-Palms' land at once." ]
  },
  "Rotation": {
  "self": [
  "Invulnerable." ]
  },
  "8-Trigrams 128-Palms": {
  "enemy": [
  "Generates no chakra." ]
  }
 },
  "/chars/rock-lee": {
  "High Speed Taijutsu": {
  "enemy": [
  "Takes 10 damage each turn." ],
  "self": [
  "Lee's skills deal 10 more damage.",
  "5 damage reduction.",
  "Stacks." ]
  },
  "Drop Kick": {
  "self": [
  "Destructible defense." ]
  },
  "Lee Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/gaara-of-the-desert": {
  "Desert Coffin": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Takes 25 more damage from 'Desert Graveyard' (stacks)." ]
  },
  "Third Eye": {
  "self": [
  "Reacts to the next new harmful skill used on Gaara's team, then ends.",
  "Physical or chakra: their skills cost 1 less random chakra for 1 turn.",
  "Affliction: they heal 10 and ignore affliction damage for 1 turn.",
  "Mental: they become invulnerable for 1 turn." ]
  },
  "Sand Shield": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kankuro": {
  "Poison Bomb": {
  "enemy": [
  "Takes 10 affliction damage each turn." ]
  },
  "Puppet Preparation": {
  "self": [
  "Destructible defense.",
  "Kankuro's skills are improved." ]
  },
  "Puppet Replacement Technique": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/temari": {
  "Cutting Whirlwind": {
  "self": [
  "Invulnerable to non-mental skills.",
  "'Summoning Quick Beheading Dance' costs 1 less random chakra next turn.",
  "'Dust Wind' lasts 2 turns next turn." ]
  },
  "Dust Wind": {
  "self": [
  "Invulnerable." ],
  "enemy": [
  "Deals 20 less non-affliction damage." ]
  },
  "Fan Defence Technique": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tsuchi-kin": {
  "Illusion Bell Needles": {
  "self": [
  "Next turn, 'Needle and Bell Trap' also stops the enemy reducing damage or becoming invulnerable, and 'Unnerving Bells' adds melee damage." ]
  },
  "Needle and Bell Trap": {
  "enemy": [
  "Stunned.",
  "After 'Illusion Bell Needles': can't reduce damage or become invulnerable." ],
  "self": [
  "Next turn, 'Illusion Bell Needles' deals 15 more damage." ]
  },
  "Unnerving Bells": {
  "enemy": [
  "After 'Illusion Bell Needles': takes 5 more non-affliction damage from melee skills." ],
  "self": [
  "Next turn, 'Illusion Bell Needles' deals 25 more damage." ]
  },
  "Sharp Analysis": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/abumi-zaku": {
  "Air Cutter": {
  "self": [
  "'Extreme Air Cutter' can be used." ]
  },
  "Wall of Air": {
  "self": [
  "Counters the first harmful skill used on them, then 'Air Cutter' hits that enemy." ]
  },
  "Airwave Deflection": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kinuta-dosu": {
  "Resonating Echo Drill": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 10 more damage from 'Sound Manipulation'." ]
  },
  "Sound Manipulation": {
  "enemy": [
  "Their skills are stunned." ],
  "self": [
  "'Resonating Echo Drill' deals 10 more damage." ]
  },
  "Melody Arm Tuning": {
  "self": [
  "'Resonating Echo Drill' deals 20 more damage.",
  "'Sound Manipulation' deals 10 more damage." ]
  },
  "Dosu Hide": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/haku": {
  "Acupuncture": {
  "enemy": [
  "Their skills are stunned." ]
  },
  "Demonic Ice Mirrors": {
  "enemy": [
  "Takes 10 damage each turn." ],
  "self": [
  "Destructible defense.",
  "Ignores stuns.",
  "'Flying Water Needles of Death' deals 45 damage.",
  "'Acupuncture' stuns for 2 turns." ]
  },
  "Mirror Transfer": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/young-kakashi": {
  "White Fang Slash": {
  "enemy": [
  "Deals 5 less non-affliction damage." ],
  "self": [
  "Young Kakashi's skills deal 10 more damage." ]
  },
  "Amateur Raikiri": {
  "enemy": [
  "Deals 5 less non-affliction damage." ],
  "self": [
  "Young Kakashi's skills deal 10 more damage." ]
  },
  "Implanted Sharingan": {
  "enemy": [
  "If they remove or steal chakra, Kakashi gains 1 random chakra.",
  "If they stun, Kakashi's skills stun for 1 turn.",
  "If they deal damage, Kakashi deals 10 more damage for 1 turn.",
  "Ends when triggered." ]
  },
  "Sword Parry": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uchiha-obito": {
  "Obito Goukakyuu no Jutsu": {
  "enemy": [
  "Takes 15 affliction damage each turn." ]
  },
  "Obito Sharingan": {
  "self": [
  "15 damage reduction.",
  "When an ally uses a new skill, their harmful skills cost 1 less random chakra for 1 turn (not twice in a row on the same ally).",
  "'Piercing Stab' and 'Obito Goukakyuu no Jutsu' are improved." ],
  "ally": [
  "Harmful skills cost 1 less random chakra." ]
  },
  "Sparkling Parry": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/nohara-rin": {
  "Pit Trap": {
  "enemy": [
  "If they use a new skill, they take 20 piercing damage." ]
  },
  "Medical Kit": {
  "ally": [
  "15 damage reduction.",
  "Heals 15 health each turn." ],
  "self": [
  "15 damage reduction.",
  "Heals 15 health each turn." ]
  },
  "Flee": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hyuuga-hanabi": {
  "Hanabi Gentle Fist": {
  "enemy": [
  "Takes 10 damage next turn.",
  "If they use a new non-chakra skill, they lose 1 non-genjutsu chakra." ]
  },
  "Hanabi Kaiten": {
  "enemy": [
  "Takes 10 damage next turn.",
  "If they use a new non-physical skill, their skills are stunned for 1 turn." ]
  },
  "Unyielding Tenacity": {
  "self": [
  "Can't be killed.",
  "Ignores stuns.",
  "Deals 5 more damage.",
  "'Hanabi Gentle Fist' and 'Hanabi Kaiten' cost 1 random chakra." ]
  },
  "Byakugan Insight": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/demon-brothers": {
  "Chain Wrap": {
  "enemy": [
  "If Demon Brothers use a new harmful skill on them, their non-mental skills are stunned for 1 turn.",
  "'Bladed Gauntlet' deals 5 more damage to them.",
  "'Chain Shred' can target them." ],
  "self": [
  "Invulnerable to mental and affliction skills.",
  "'Chain Wrap' is replaced by 'Chain Shred'." ]
  },
  "Bladed Gauntlet": {
  "self": [
  "Destructible defense." ],
  "enemy": [
  "Their non-mental skills are stunned ('Chain Wrap')." ]
  },
  "Puddle Illusion": {
  "self": [
  "Destructible defense." ]
  },
  "Demon Brothers Vanish": {
  "self": [
  "Invulnerable." ]
  },
  "Chain Shred": {
  "enemy": [
  "Their non-mental skills are stunned ('Chain Wrap')." ]
  }
 },
  "/chars/momochi-zabuza": {
  "Great Waterfall Technique": {
  "enemy": [
  "Their physical and affliction skills are stunned." ]
  },
  "Hidden Mist Technique": {
  "enemy": [
  "Physical and mental skills cost 1 more random chakra (can't be ignored)." ],
  "self": [
  "10 damage reduction.",
  "'Silent Homicide Technique' deals 45 piercing damage and ignores invulnerability." ]
  },
  "Water Clone Zabuza": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/oboro": {
  "Underground Ambush": {
  "enemy": [
  "Their physical and mental skills are stunned." ]
  },
  "Haze Clones": {
  "self": [
  "Destructible defense.",
  "Invulnerable to mental skills.",
  "'Underground Ambush' hits all enemies.",
  "'Exploding Kunai' deals 20 damage." ]
  },
  "Fleet of Foot": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shigure": {
  "Umbrella Toss": {
  "self": [
  "5 damage reduction.",
  "Enemies who use a new skill on Shigure or his allies take 5 piercing damage (once per enemy a turn).",
  "Sprinkling Needles becomes available after 3 turns.",
  "Ends if Shigure dies." ],
  "ally": [
  "Enemies who use a new skill on Shigure or his allies take 5 piercing damage (once per enemy a turn).",
  "Ends if Shigure dies." ]
  },
  "Sprinkling Needles": {
  "enemy": [
  "Takes 10 piercing damage each turn.",
  "'Needle Barrage' can target them." ]
  },
  "Umbrella Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shiore-orochimaru": {
  "Five Elements Seal": {
  "enemy": [
  "Takes 10 affliction damage each turn.",
  "Deals 10 less non-affliction damage.",
  "Harmful skills cost 1 more random chakra." ]
  },
  "Giant Snake Bind": {
  "enemy": [
  "Takes 20 damage each turn.",
  "Stunned the first turn." ]
  },
  "Curse Seal": {
  "enemy": [
  "Loses 5 health to Shiore each turn.",
  "Can't become invulnerable.",
  "If they die, Shiore gains 1 random chakra." ]
  },
  "Snake Body Replacement": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/jiroubou": {
  "Nirvana Fist Style": {
  "self": [
  "'Earth Seal Mud Cannonball' deals 5 more damage." ]
  },
  "Earth Seal Mud Cannonball": {
  "self": [
  "'Nirvana Fist Style' deals 10 more damage." ]
  },
  "Dungeon Chamber of Nothingness": {
  "self": [
  "Invulnerable." ],
  "ally": [
  "Invulnerable." ]
  },
  "Earth Wall Land Flip": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kidoumaru": {
  "Summoning: Kyodaigumo": {
  "enemy": [
  "Takes 10 damage each turn.",
  "New skills they use have their cooldown increased by 1." ],
  "self": [
  "Gains 10 destructible defense each turn." ]
  },
  "Spider Web": {
  "self": [
  "Counters the first new harmful damage skill used on them; that enemy deals 15 less non-affliction damage for 2 turns." ],
  "ally": [
  "Counters the first new harmful damage skill used on them; that enemy deals 15 less non-affliction damage for 2 turns." ],
  "enemy": [
  "Deals 15 less non-affliction damage." ]
  },
  "Golden Armor": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/sakon": {
  "Parasite Demon Technique": {
  "enemy": [
  "Takes 15 affliction damage each turn.",
  "Ends if Sakon uses it on someone else or they die." ],
  "self": [
  "15 damage reduction.",
  "Heals 5 health each turn." ]
  },
  "Summoning: Rashoumon": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tayuya": {
  "Summoning: Doki": {
  "enemy": [
  "Takes 15 piercing damage each turn." ],
  "self": [
  "10 damage reduction.",
  "'Doki Ghosts' also removes 1 random chakra." ]
  },
  "Doki Ghosts": {
  "enemy": [
  "Stunned (after 'Demonic Flute Illusion')." ]
  },
  "Demonic Flute Illusion": {
  "enemy": [
  "Their physical and chakra skills are stunned." ],
  "self": [
  "'Doki Ghosts' also stuns for 1 turn." ]
  },
  "Tayuya Insight": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kimimaro": {
  "Dance of the Clematis": {
  "enemy": [
  "Stunned." ]
  },
  "Dance of the Seedling Fern": {
  "enemy": [
  "Physical and chakra skills deal 15 less damage." ],
  "self": [
  "Takes 15 affliction damage each turn." ]
  },
  "Bone Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/touji-mizuki": {
  "Kunai Assault": {
  "enemy": [
  "Takes 15 piercing damage each turn." ]
  },
  "Genjutsu Ambush Tactics": {
  "self": [
  "Next turn: invulnerable, 'Execution Shuriken' deals 30 more damage and 'Kunai Assault' deals 30 piercing damage instantly.",
  "Ends if Mizuki takes new harmful damage." ]
  },
  "Mizuki Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/umino-iruka": {
  "Shield Ally": {
  "ally": [
  "Ignores all damage." ],
  "self": [
  "Ignores all damage." ]
  },
  "Sealed Bombs Square Formation": {
  "enemy": [
  "Takes 75% more damage from melee skills.",
  "If they use a new skill, they take 20 piercing damage and this ends." ],
  "self": [
  "'Sealed Bombs Square Formation' is replaced by 'Concealed Attack'." ]
  },
  "Kunai Parry": {
  "self": [
  "Invulnerable." ]
  },
  "Concealed Attack": {
  "self": [
  "Ignores all damage ('Shield Ally')." ],
  "ally": [
  "Ignores all damage ('Shield Ally')." ]
  }
 },
  "/chars/akadou-yoroi": {
  "Chakra and Life Absorption": {
  "self": [
  "'Draining Assault' and 'Energy Drain' can be used." ]
  },
  "Energy Drain": {
  "enemy": [
  "Deals 5 less non-affliction damage until they use a new damage skill." ]
  },
  "Draining Assault": {
  "enemy": [
  "Loses 12 health and 1 bloodline or ninjutsu chakra to Yoroi each turn." ],
  "self": [
  "'Energy Drain' also steals 1 bloodline chakra." ]
  },
  "Chakra Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tsurugi-misumi": {
  "Flexible Twisting Joints": {
  "self": ["15 damage reduction."],
  "ally": [
  "15 damage reduction." ]
  },
  "Soft Physique Modification": {
  "enemy": [
  "New harmful skills used on Misumi are reflected onto them.",
  "Can't reduce damage or become invulnerable." ],
  "self": [
  "New harmful skills used on Misumi are reflected onto the wrapped enemy." ]
  },
  "Tighten Joints": {
  "self": [
  "Destructible defense." ],
  "enemy": [
  "Stunned." ]
  },
  "Misumi Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/mitarashi-anko": {
  "Dual Pin": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "Takes 5 more damage from Anko's other skills." ],
  "self": [
  "'Dual Pin' is replaced by 'Dragon Fire'." ]
  },
  "Twin Snakes": {
  "self": [
  "Invulnerable to physical skills.",
  "Next turn, Anko's skills cost 1 less random chakra." ]
  },
  "Hidden Shadow Snake Hand": {
  "self": [
  "Destructible defense." ]
  },
  "Quick Reflexes": {
  "self": [
  "Invulnerable." ]
  },
  "Dragon Fire": {
  "enemy": [
  "Takes affliction damage each turn (10 to the main target, 5 to the rest).",
  "Takes 5 more damage from other affliction skills.",
  "Ends if Anko dies." ]
  }
 },
  "/chars/shizune": {
  "Poison Mist": {
  "enemy": [
  "Takes 10 affliction damage each turn.",
  "If they use a new harmful skill, they take 10 more damage from non-affliction skills for 1 turn." ]
  },
  "Shizune Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/yakushi-kabuto": {
  "Mystical Palm Technique": {
  "enemy": [
  "Harmful skills cost 1 more random chakra.",
  "Takes 10 more damage from melee skills (once per turn)." ]
  },
  "Temple of Nirvana": {
  "enemy": [
  "If they use a new skill, their physical and chakra skills are stunned and they take 10 more damage from melee skills for 1 turn." ]
  },
  "Secret Healing Wound Destruction": {
  "self": [
  "20 damage reduction." ]
  },
  "Dead Soul Technique": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hatake-kakashi": {
  "Summoning: Ninja Dogs": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Takes 5 more damage from chakra skills." ]
  },
  "Kakashi Sharingan": {
  "self": [
  "Copies a random harmful skill from a random enemy each turn (paid with random chakra)." ]
  },
  "Clever Hiding": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/yuhi-kurenai": {
  "Cherry Blossom Suffocation": {
  "enemy": [
  "Takes 10 damage each turn.",
  "'Plant Form Attack' stuns their physical and chakra skills." ]
  },
  "Plant Form Attack": {
  "enemy": [
  "Takes 20 damage.",
  "Can't reduce damage or become invulnerable.",
  "Physical and chakra skills stunned (while 'Cherry Blossom Suffocation' is on them)." ]
  },
  "Demonic Illusion: Tree Binding Death": {
  "self": [
  "Counters the first physical or chakra skill used on her or an ally." ],
  "ally": [
  "Counters the first physical or chakra skill used on them." ],
  "enemy": [
  "Their physical and chakra skills are stunned.",
  "Takes double damage from mental skills." ]
  },
  "Vanishing Illusion": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/sarutobi-asuma": {
  "Flying Swallow": {
  "enemy": [
  "Takes 10 damage each turn (+5 each turn)." ],
  "self": [
  "10 damage reduction (+5 each turn).",
  "2nd turn: 'Finishing Blow' fully stuns.",
  "3rd turn: 'Finishing Blow' deals 5 more and removes 1 random chakra." ],
  "ally": [
  "10 damage reduction (+5 each turn)." ]
  },
  "Finishing Blow": {
  "enemy": [
  "Stunned." ]
  },
  "Self Sacrifice": {
  "ally": [
  "Invulnerable to harmful skills." ],
  "self": [
  "Invulnerable to harmful skills." ]
  },
  "Wind Chakra Blades Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/maito-gai": {
  "Sixth Gate Opening": {
  "self": [
  "Invulnerable.",
  "'Strong Whirlwind' deals 65 piercing damage and ignores invulnerability." ]
  },
  "Counter Punch": {
  "enemy": [
  "If they use a new harmful skill, it is countered and they take 30 damage." ]
  },
  "Gai Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/namikaze-minato": {
  "Flying Thunder God": {
  "self": [
  "Invulnerable.",
  "'Flying Thunder God' costs 1 more random chakra and deals 15 more damage." ],
  "ally": [
  "Invulnerable." ]
  },
  "Space-Time Marking": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "'Flying Thunder God' deals 10 more damage to them and extends this by 1 turn." ]
  },
  "Space-Time Kunai Scatter": {
  "enemy": [
  "Can't reduce damage or become invulnerable." ],
  "self": [
  "Gains 1 random chakra each turn." ]
  },
  "Seal Sensing": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uzumaki-kushina": {
  "Four Symbols Seal": {
  "enemy": [
  "Their skills are stunned.",
  "Deals and takes 5 less non-affliction damage." ]
  },
  "Life Link": {
  "enemy": [
  "If they or Kushina die, the other dies too." ],
  "self": [
  "If she or the linked enemy dies, the other dies too.",
  "'Life Link' is replaced by 'Life Transfer'." ]
  },
  "Adamantine Sealing Chains": {
  "enemy": [
  "Stunned.",
  "Invulnerable to all skills." ]
  },
  "Adamantine Covering Chains": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/gekko-hayate": {
  "Crescent Moon Slash": {
  "self": [
  "'Dance of the Crescent Moon' deals 10 more damage (stacks)." ]
  },
  "Dance of the Crescent Moon": {
  "self": [
  "Invulnerable." ]
  },
  "Eavesdrop": {
  "self": [
  "Counters the first harmful skill used on Hayate; then 'Dance of the Crescent Moon' deals 10 more damage (stacks)." ]
  },
  "Determined Retreat": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/baki": {
  "Flak Jacket": {
  "self": [
  "50 destructible defense.",
  "Ignores harmful effects other than damage until the defense is destroyed." ],
  "ally": [
  "50 destructible defense.",
  "Ignores harmful effects other than damage until the defense is destroyed." ]
  },
  "Baki Teleportation": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/orochimaru": {
  "Major Summoning: Manda": {
  "self": [
  "Gains 1 random chakra each turn.",
  "'Major Summoning: Manda' is replaced by 'Constrict and Bite'." ]
  },
  "Earth Clone Technique": {
  "self": [
  "Invulnerable." ]
  },
  "Constrict and Bite": {
  "enemy": [
  "Stunned.",
  "Takes 30 damage next turn." ]
  }
 },
  "/chars/jiraiya": {
  "Summoning: Toad Mouth Bind": {
  "enemy": [
  "Can't reduce damage or become invulnerable." ],
  "self": [
  "Becomes invulnerable for 1 turn when damaged by a non-affliction skill." ],
  "ally": [
  "Becomes invulnerable for 1 turn when damaged by a non-affliction skill." ]
  },
  "Major Summoning: Gamabunta": {
  "enemy": [
  "Takes 5 more damage from affliction skills." ],
  "self": [
  "'Major Summoning: Gamabunta' is replaced by 'Toad Oil Flame Bullet'." ]
  },
  "Spiked Buddha": {
  "self": [
  "Invulnerable." ]
  },
  "Toad Oil Flame Bullet": {
  "enemy": [
  "Takes 15 affliction damage each turn." ]
  }
 },
  "/chars/tsunade": {
  "Painful Sky Leg": {
  "enemy": [
  "Their skills are stunned." ]
  },
  "Revitalizing Heal": {
  "ally": [
  "Heals 30 health." ],
  "self": [
  "Creation Rebirth: immune to affliction damage." ]
  },
  "Major Summoning: Katsuyu": {
  "self": [
  "Heals 5 health each turn.",
  "'Major Summoning: Katsuyu' is replaced by 'Tongue Tooth Sticky Acid'." ],
  "ally": [
  "Heals 5 health each turn." ]
  },
  "Elbow Block": {
  "self": [
  "Invulnerable." ]
  },
  "Creation Rebirth": {
  "self": [
  "Immune to affliction damage." ]
  }
 },
  "/chars/sandaime-hokage": {
  "Fire Dragon Flame Missile": {
  "enemy": [
  "Takes 10 affliction damage next turn." ]
  },
  "Dead Demon Consuming Seal": {
  "enemy": [
  "Takes 40 affliction damage each turn.",
  "Stunned.",
  "Can't reduce damage or become invulnerable.",
  "Ends when Sandaime dies." ],
  "self": [
  "Takes 20 affliction damage each turn.",
  "Stunned." ]
  },
  "Summoning: Enma": {
  "self": [
  "15 damage reduction.",
  "Can't be killed." ],
  "ally": [
  "15 damage reduction.",
  "Can't be killed." ],
  "enemy": [
  "Takes 15 damage each turn." ]
  },
  "Earth Release Wall": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shodai-hokage": {
  "Tree Strangulation": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Branch Manipulation": {
  "self": [
  "Destructible defense." ],
  "ally": [
  "Destructible defense." ]
  },
  "Birth of the Trees": {
  "enemy": [
  "If they use a new harmful skill, their harmful skills cost 2 more random chakra for 1 turn." ],
  "self": [
  "10 destructible defense.",
  "'Tree Strangulation' costs 1 less random chakra.",
  "'Branch Manipulation' has no cooldown." ],
  "ally": [
  "10 destructible defense." ]
  },
  "Deflection": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/nidaime-hokage": {
  "Water Assault": {
  "enemy": [
  "Ignores helpful effects." ]
  },
  "Water Collision Destruction": {
  "enemy": [
  "Takes 10 damage each turn.",
  "Their affliction skills are stunned." ],
  "self": [
  "'Water Assault' deals 15 more damage." ]
  },
  "Bringer of Darkness": {
  "self": [
  "Invulnerable to physical and mental skills." ],
  "ally": [
  "Invulnerable to physical and mental skills." ]
  },
  "Water Encampment Wall": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/yondaime-hokage": {
  "Hiraishin Rasengan": {
  "self": [
  "'Hiraishin Rasengan' costs 1 ninjutsu chakra and deals 35 damage." ]
  },
  "Space Time Barrier": {
  "self": [
  "New non-mental skills used on them are reflected." ],
  "ally": [
  "New non-mental skills used on them are reflected." ]
  },
  "Partial Dead Demon Consuming Seal": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Kunai Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/gaara-rehabilitated": {
  "Sand Mastery": {
  "self": [
  "Destructible defense.",
  "Gaara's skills cost 1 less random chakra." ]
  },
  "Desert Imperial Funeral": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Their skills cost 1 more random chakra (2 while affected by 'Quicksand Waterfall')." ]
  },
  "Quicksand Waterfall": {
  "enemy": [
  "Takes 10 damage each turn." ],
  "self": [
  "10 destructible defense.",
  "Gains 5 destructible defense the turn after taking new non-affliction damage." ],
  "ally": [
  "10 destructible defense.",
  "Gains 5 destructible defense the turn after taking new non-affliction damage." ]
  },
  "Shield of Shukaku": {
  "self": [
  "20 destructible defense." ],
  "ally": [
  "20 destructible defense." ]
  }
 },
  "/chars/5th-gate-rock-lee": {
  "Skyward Kick": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "'Airborne Taijutsu' is improved on them." ]
  },
  "Airborne Taijutsu": {
  "self": [
  "Invulnerable to non-affliction skills." ]
  },
  "Bandage Wrap Catch": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Marked: 'Final Lotus' can always target them." ],
  "self": [
  "Invulnerable to non-affliction skills.",
  "Swaps to 'Final Lotus' next turn." ]
  },
  "5th Gate Agility": {
  "self": [
  "Nullifies the next harmful enemy skill used on him.",
  "Next turn, 'Skyward Kick' costs 1 less random chakra." ]
  },
  "Passive: Muscle Destruction": {
  "self": [
  "Each new skill costs Lee 5% of his current health as affliction damage (+5% for each skill in a row).",
  "Can't kill Lee." ]
  }
 },
  "/chars/drunken-lee": {
  "Unpredictable Assault": {
  "self": [
  "Evasion against new harmful enemy skills (one evade per turn).",
  "Deals 5 more damage (stacks)." ]
  },
  "Drunken Fist": {
  "enemy": [
  "Their skills deal no damage." ]
  },
  "Lee’n Back": {
  "self": [
  "Nullifies the next harmful enemy skill used on them; that enemy is hit by 'Unpredictable Assault'." ],
  "ally": [
  "Nullifies the next harmful enemy skill used on them; Drunken Lee hits that enemy with 'Unpredictable Assault'." ]
  },
  "Sippin’ on Gin and Juice": {
  "self": [
  "'Drunken Fist' casts 'Lee’n Back' on Lee." ]
  },
  "Drunken Frenzy": {
  "self": [
  "Ignores stuns.",
  "'Unpredictable Assault' can target a specific enemy.",
  "Damage dealt to Lee is dealt over 2 turns." ]
  }
 },
  "/chars/cursed-seal-mizuki": {
  "Curse Seal: Tiger": {
  "self": [
  "35 destructible defense.",
  "'Curse Seal: Tiger Punch' deals 45 damage.",
  "'Puppets Genjutsu' is replaced by 'Curse Seal: Tiger Bomb'." ]
  },
  "Curse Seal: Tiger Punch": {
  "enemy": [
  "Deals 15 less non-affliction damage." ]
  },
  "Puppets Genjutsu": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Their skills deal 5 less damage and cost 1 more random chakra.",
  "Takes 10 damage if they don't use a new skill." ]
  },
  "Evil Intentions": {
  "self": [
  "Invulnerable." ]
  },
  "Curse Seal: Tiger Bomb": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kyuubi-naruto": {
  "Kyuubi Rasengan": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Kyuubi Rage": {
  "enemy": [
  "Takes 10 damage each turn." ],
  "self": [
  "'Kyuubi Rasengan' deals 50 damage." ]
  },
  "Kyuubi Chakra": {
  "self": [
  "10 damage reduction.",
  "Heals 15 health each turn.",
  "'Kyuubi Rasengan' deals 30 damage." ]
  },
  "Chakra Howl": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/cursed-seal-sasuke": {
  "Corrupt Chidori": {
  "enemy": [
  "Deals 20 less non-affliction damage." ]
  },
  "Katon: Goukakyuu no Jutsu": {
  "enemy": [
  "If they use a skill, they take 10 affliction damage." ]
  },
  "Cursed Seal": {
  "self": [
  "Invulnerable.",
  "'Corrupt Chidori' costs 1 random chakra.",
  "'Katon: Goukakyuu no Jutsu' costs nothing.",
  "'Cursed Seal' is replaced by 'Dark Void'." ]
  },
  "Sharingan Evasion": {
  "self": [
  "Invulnerable." ]
  },
  "Dark Void": {
  "enemy": [
  "Stunned.",
  "Invulnerable to all skills.",
  "Takes 55 damage when this ends.",
  "Ends if Sasuke dies." ]
  }
 },
  "/chars/shukaku-gaara": {
  "Sand Claw": {
  "self": [
  "Destructible defense." ]
  },
  "Constricting Sand Prison": {
  "enemy": [
  "Takes 10 damage each turn.",
  "Their first skill is countered (then this ends).",
  "If countered, takes 5 more damage from non-affliction skills for 1 turn." ]
  },
  "Sand Transformation": {
  "self": [
  "Gains 15 destructible defense each turn.",
  "Becomes the Shukaku when this ends." ]
  },
  "Thick Sand Coat": {
  "self": [
  "Invulnerable." ]
  },
  "True Awakening": {
  "self": [
  "'Sand Claw' and 'Drilling Air Bullet' deal double damage.",
  "'True Awakening' costs nothing." ]
  }
 },
  "/chars/hoshigaki-kisame": {
  "Samehada Slash": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Samehada Shred": {
  "enemy": [
  "Takes 20 damage each turn.",
  "Loses 1 random chakra to Kisame each turn." ]
  },
  "Water Shark Projectile": {
  "enemy": [
  "Their chakra and affliction skills are stunned." ]
  },
  "Samehada Scale Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uchiha-itachi": {
  "Mangekyou Sharingan": {
  "self": [
  "Reflects 30% of enemy damage back at the attacker.",
  "Itachi's other skills are improved." ],
  "ally": [
  "Reflects 30% of enemy damage back at the attacker." ]
  },
  "Amaterasu": {
  "enemy": [
  "Takes 20 affliction damage each turn.",
  "Each turn they use a new skill, this permanently deals 10 more (stacks).",
  "Can't be removed." ]
  },
  "Tsukuyomi": {
  "enemy": [
  "Deals half damage.",
  "Their skills cost 1 more genjutsu chakra.",
  "Takes 25 damage each turn they don't use a new skill." ]
  },
  "Exploding Shadow Clone": {
  "self": [
  "Ignores the first new enemy skill used on Itachi; that enemy takes 20 piercing damage and is stunned." ],
  "enemy": [
  "Takes 20 piercing damage and is stunned after 1 turn." ]
  }
 },
  "/chars/uzumaki-naruto-(s)": {
  "Oodama Rasengan": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "Three Tails Release: 50% unpierceable damage reduction.",
  "Ignores stuns." ]
  },
  "Shadow Clones: Rasengan": {
  "self": [
  "Ignores harmful effects.",
  "Deals 20 piercing damage to the target next turn." ]
  },
  "Kyuubi Boost": {
  "self": [
  "10 damage reduction.",
  "Ignores stuns.",
  "'Kyuubi Boost' is replaced by 'Kyuubi Empowered Rasengan'." ]
  },
  "Shadow Clone Save": {
  "self": [
  "Invulnerable." ]
  },
  "Kyuubi Empowered Rasengan": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "Three Tails Release: 50% unpierceable damage reduction.",
  "Ignores stuns." ]
  },
  "Passive: Three Tails Release": {
  "self": [
  "50% unpierceable damage reduction.",
  "Ignores stuns.",
  "Naruto's skills are improved." ]
  },
  "Three-Tail: Claw Smash": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Three-Tail: Chakra Shockwave": {
  "self": [
  "Ignores harmful effects.",
  "Deals 20 affliction damage to all enemies next turn." ]
  }
 },
  "/chars/haruno-sakura-(s)": {
  "Chakra Enhanced Punch": {
  "self": [
  "'Blossom's Fury' deals 10 more damage (stacks)." ]
  },
  "Trained Healing": {
  "self": [
  "'Blossom's Fury' deals 10 more damage (stacks)." ]
  },
  "Insightful Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/sai-(s)": {
  "Great Beast Painting: Lions": {
  "self": [
  "Destructible defense." ]
  },
  "Great Beast Painting: Snake": {
  "enemy": [
  "Their physical and chakra skills are stunned.",
  "Can't reduce damage or become invulnerable." ]
  },
  "Adaptive Painting": {
  "self": [
  "Stunned allies become invulnerable for 1 turn.",
  "Allies who lose chakra gain 1 random chakra.",
  "Each enemy non-affliction skill that damages Sai's team adds 10 to Sai's damage for 1 turn.",
  "'Great Beast Painting: Snake' is replaced by 'Great Beast Painting: Bird'." ],
  "ally": [
  "Becomes invulnerable for 1 turn if stunned.",
  "Gains 1 random chakra if chakra is removed or stolen." ]
  },
  "Ink Clone": {
  "self": [
  "Invulnerable." ]
  },
  "Great Beast Painting: Bird": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  }
 },
  "/chars/inuzuka-kiba-(s)": {
  "Man Beast Clone": {
  "self": [
  "5 damage reduction.",
  "If the linked ally uses a new harmful skill, Kiba deals 5 more damage for 1 turn.",
  "Replaced by 'Enhanced Garouga'." ],
  "ally": [
  "5 damage reduction.",
  "If Kiba uses a new harmful skill, gains 10 destructible defense for 1 turn." ]
  },
  "Piercing Fang": {
  "self": [
  "Ignores stuns.",
  "Kiba's other skills cost 1 less random chakra." ]
  },
  "Fang Over Fang": {
  "enemy": [
  "Takes 5 more damage from Kiba." ]
  },
  "Hide in the Shade": {
  "self": [
  "Invulnerable." ]
  },
  "Enhanced Garouga": {
  "enemy": [
  "Harmful skills are stunned." ]
  }
 },
  "/chars/aburame-shino-(s)": {
  "Insect Swarm": {
  "enemy": [
  "Takes 15 affliction damage each turn.",
  "Invulnerable to skills from their own team.",
  "'Insect Consumption' can target them." ],
  "self": [
  "'Insect Swarm' is replaced by 'Insect Consumption'." ]
  },
  "Insect Barricade": {
  "self": [
  "Counters the first new harmful skill used on them and infects that enemy with 'Parasitic Giant Beetle Infestation'.",
  "If nothing is countered, Shino gains 1 bloodline chakra." ],
  "ally": [
  "Counters the first new harmful skill used on them and infects that enemy with 'Parasitic Giant Beetle Infestation'." ]
  },
  "Parasitic Giant Beetle Infestation": {
  "enemy": [
  "When this ends, takes 30 affliction damage and sets off all other bugs on them." ]
  },
  "Insect Cocoon": {
  "self": [
  "Invulnerable." ]
  },
  "Insect Consumption": {
  "enemy": [
  "Takes 5 more damage from 'Insect Swarm' this turn." ]
  }
 },
  "/chars/hyuuga-hinata-(s)": {
  "Gentle Step Twin Lions Fist": {
  "self": [
  "Next turn, 'Pressure Point Closure' stuns non-mental skills." ]
  },
  "Eight Trigrams Thirty Two Palms": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "Next turn, 'Pressure Point Closure' removes 1 taijutsu or ninjutsu chakra." ]
  },
  "Byakugan Sight": {
  "self": [
  "Invulnerable." ]
  },
  "Pressure Point Closure": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  }
 },
  "/chars/nara-shikamaru-(s)": {
  "Shadow Sewing": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "'Shadow Sewing' is replaced by 'Shadow Sewing - Hold'." ]
  },
  "Long-Range Tactics": {
  "self": [
  "Becomes invulnerable for 1 turn each time he uses a new harmful skill.",
  "New non-affliction damage turns this off for 1 turn.",
  "'Long-Range Tactics' is replaced by 'Final Explosion'." ]
  },
  "Expert Analysis": {
  "enemy": [
  "Each time they use a new skill: can't reduce damage or become invulnerable, and their counter and reflect effects are ignored, for 1 turn." ]
  },
  "Panicked Dodge": {
  "self": [
  "Invulnerable." ]
  },
  "Shadow Sewing - Hold": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Takes 20 damage." ]
  }
 },
  "/chars/akimichi-chouji-(s)": {
  "Mega Palm Thrusts": {
  "enemy": [
  "Harmful skills cost 1 more random chakra." ]
  },
  "Spiked Meat Tank": {
  "self": [
  "Invulnerable (used on an enemy).",
  "Counters all non-mental skills used on him; countered enemies take 10 piercing damage (used on himself)." ],
  "ally": [
  "Counters all non-mental skills used on them; countered enemies take 10 piercing damage." ]
  },
  "Expansion Technique": {
  "self": [
  "45 destructible defense.",
  "'Mega Palm Thrusts' hits all enemies.",
  "'Spiked Meat Tank' hits all enemies or protects all allies." ]
  },
  "Chouji Leap": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/yamanaka-ino-(s)": {
  "Mind Body Switch": {
  "enemy": [
  "Stunned." ]
  },
  "Proxy Surveillance": {
  "enemy": [
  "If they use a new harmful skill, it is delayed by 2 turns." ]
  },
  "Hide": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tenten-(s)": {
  "Weapon Upgrade": {
  "self": [
  "Destructible defense.",
  "Next turn, 'Kunai Grenade' and 'Heavenly Chain Disaster' cost 1 less random chakra.",
  "'Weapon Upgrade' is replaced by 'Explosive Kunais Wave'." ]
  },
  "Leaping Dodge": {
  "self": [
  "Invulnerable." ]
  },
  "Explosive Kunais Wave": {
  "enemy": [
  "Takes 5 affliction damage each turn." ]
  }
 },
  "/chars/hyuuga-neji-(s)": {
  "Eight Trigams Sky Palm": {
  "enemy": [
  "If they use a new skill, they lose 1 non-taijutsu chakra." ]
  },
  "Mountain Crusher Palm": {
  "enemy": [
  "Takes 10 more damage from 'Eight Trigams Sky Palm'." ]
  },
  "Reactive Rotation": {
  "self": [
  "Counters the first harmful non-mental skill used on them; that enemy takes 10 more damage from Neji's skills for 3 turns." ],
  "ally": [
  "Counters the first harmful non-mental skill used on them; that enemy takes 10 more damage from Neji's skills for 3 turns." ],
  "enemy": [
  "Takes 10 more damage from Neji's skills." ]
  },
  "Neji Insight": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/rock-lee-(s)": {
  "Maximum Force Blast": {
  "self": [
  "'Maximum Force Blast' is replaced by 'Fifth Gate: Final Punch'." ]
  },
  "Power of Youth": {
  "self": [
  "Each damaging skill used on Lee adds 5 to his skills' damage.",
  "'Leaf Great Whirlwind' and 'Maximum Force Blast' can be used.",
  "'Power of Youth' is replaced by 'Fiery Spirit'." ]
  },
  "Jumping Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/sarutobi-konohamaru-(s)": {
  "Unexpected Rasengan": {
  "enemy": [
  "Takes 25 damage next turn (+15 if they use a new skill this turn)." ]
  },
  "Ash Pile Diversion": {
  "enemy": [
  "Their harmful skills are blinded (they hit a random enemy).",
  "'Unexpected Rasengan' deals 40 damage to them instantly." ]
  },
  "Shuriken Shadow Clone Barrage": {
  "enemy": [
  "Takes 15 damage each turn.",
  "Takes 15 damage whenever a teammate uses a new helpful skill on them." ]
  },
  "Backflip Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hatake-kakashi-(s)": {
  "Lightning Beast Fang": {
  "enemy": [
  "Their harmful skills are stunned (helpful skills on every other use; all skills with a Shadow Clone mark)." ]
  },
  "Lightning Release: Shadow Clone": {
  "self": [
  "Counters the first harmful skill used on them; the attacker takes 25 piercing damage and is marked." ],
  "ally": [
  "Counters the first harmful skill used on them; the attacker takes 25 piercing damage and is marked." ],
  "enemy": [
  "Marked: 'Lightning Beast Fang' deals 10 more damage and fully stuns them." ]
  },
  "Kakashi Mangekyou Sharingan": {
  "self": [
  "Takes 3 affliction damage each turn (more after each 'Space-Time Amputation').",
  "10% unpierceable damage reduction.",
  "First two skills become 'Space-Time Amputation' and 'Space-Time Defense'." ]
  },
  "Earth Release Mud Wall": {
  "self": [
  "Invulnerable." ]
  },
  "Space-Time Amputation": {
  "enemy": [
  "New harmful skills they use are delayed by 1 turn." ]
  },
  "Space-Time Defense": {
  "enemy": [
  "Their harmful skills deal no damage." ]
  }
 },
  "/chars/yamato-(s)": {
  "Sanctuary Enlightenment Enclosing Palm": {
  "enemy": [
  "Ignores helpful effects." ]
  },
  "Four Column Prison": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Invulnerable to helpful skills." ],
  "ally": [
  "40 destructible defense." ],
  "self": [
  "40 destructible defense." ]
  },
  "Wood Clone": {
  "self": [
  "Counters the first physical or chakra skill used on them; that enemy takes 20 damage and they gain 20 destructible defense." ],
  "ally": [
  "Counters the first physical or chakra skill used on them; that enemy takes 20 damage and they gain 20 destructible defense." ]
  },
  "Wood Locking Wall": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/maito-gai-(s)": {
  "Gai Nunchaku Style": {
  "enemy": [
  "Takes 10 damage each turn.",
  "Takes 10 more damage from 'Reactive Taijutsu Rampage'." ],
  "self": [
  "Enemies who use a new physical skill on Gai take 15 damage." ]
  },
  "Gate Release": {
  "self": [
  "Gains 10% unpierceable damage reduction and +5 initial damage each turn.",
  "Takes 5 affliction damage each turn.",
  "Can't be healed." ]
  },
  "Muscle Block": {
  "self": [
  "Invulnerable." ]
  },
  "Asakuujaku": {
  "enemy": [
  "Their skills are stunned." ]
  }
 },
  "/chars/sarutobi-asuma-(s)": {
  "Thousand-Armed Murder": {
  "self": [
  "Destructible defense.",
  "Can use 'Thousand-Armed Murder' again for 1 random chakra (25 damage)." ]
  },
  "Ash Pile Burning": {
  "enemy": [
  "Their skills' cooldowns are 1 turn longer.",
  "'Ash Pile Burning - Ignite' deals 10 affliction damage to them per stack." ],
  "self": [
  "'Ash Pile Burning' is replaced by 'Ash Pile Burning - Ignite'." ]
  },
  "Asuma Evasion": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/chiriku-(s)": {
  "Raging Fist": {
  "enemy": [
  "Marked: the first new harmful enemy skill used on Chiriku is reflected onto them." ]
  },
  "Peaceful Palm": {
  "self": [
  "Destructible defense.",
  "Enemies who use a new skill on them take 15 damage." ],
  "ally": [
  "Destructible defense.",
  "Enemies who use a new skill on them take 15 damage." ]
  },
  "Thousand-Armed Murder": {
  "self": [
  "'Raging Fist' hits all enemies.",
  "'Peaceful Palm' protects every ally and hits every enemy." ]
  },
  "Monk Reflexes": {
  "self": [
  "Invulnerable." ]
  },
  "Face of Rage": {
  "self": [
  "Ignores stuns." ]
  },
  "Face of Tranquility": {
  "self": [
  "Heals 5 health at the start of each of his turns.",
  "'Peaceful Palm' can target an enemy." ]
  }
 },
  "/chars/yamashiro-aoba-(s)": {
  "Crow Assault": {
  "enemy": [
  "Takes 5 damage each turn." ],
  "self": [
  "5 damage reduction." ],
  "ally": [
  "5 damage reduction." ]
  },
  "Crow Convergence": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 5 more damage (mental)." ]
  },
  "Chakra Imbued Kunai": {
  "enemy": [
  "Takes 10 more damage from Aoba's skills.",
  "If a new counter, reflect or invulnerability skill is used on them, they ignore helpful effects for 1 turn (then this ends)." ]
  },
  "Crow Smoke Screen": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/izumo-and-kotetsu-(s)": {
  "Starch Syrup Capturing Field": {
  "enemy": [
  "When they use a new non-mental skill, that class is stunned for 1 turn." ]
  },
  "Devastate": {
  "enemy": [
  "'Annihilate' deals 65 damage to them." ]
  },
  "Tag Team": {
  "self": [
  "'Devastate' is replaced by 'Annihilate'.",
  "If one of them dies, the other takes over permanently." ]
  },
  "Annihilate": {
  "enemy": [
  "'Devastate' deals 65 damage to them." ]
  }
 },
  "/chars/inuzuka-tsume-(s)": {
  "Summon: Kuromaru": {
  "self": [
  "50% damage reduction.",
  "Enemies who use a new harmful non-affliction skill on Tsume take 10 damage.",
  "'Summon: Kuromaru' is replaced by 'Fierce Bite'.",
  "'Passing Fang' deals 5 more damage." ]
  },
  "Passing Fang": {
  "enemy": [
  "Takes 15 piercing damage each turn.",
  "Their stun skills last 2 turns less." ]
  },
  "Flashbang": {
  "self": [
  "Invulnerable to non-affliction skills." ],
  "ally": [
  "Invulnerable to non-affliction skills." ]
  },
  "Man-Beast Defense": {
  "self": [
  "Invulnerable." ]
  },
  "Fierce Bite": {
  "self": [
  "Deals 10 more damage.",
  "Ignores stuns.",
  "Can't be killed." ],
  "enemy": [
  "If they die this turn, Tsume deals 10 more damage, ignores stuns and can't be killed for 2 turns." ]
  }
 },
  "/chars/yamanaka-inoichi-(s)": {
  "Mastered Mind Disturbance": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Mind Shatter": {
  "enemy": [
  "Physical skills cost 1 more taijutsu, chakra skills 1 more ninjutsu, mental skills 1 more genjutsu and affliction skills 1 more bloodline chakra." ],
  "self": [
  "Next turn, 'Mastered Mind Disturbance' deals 10 more damage." ]
  },
  "Mental Invasion": {
  "enemy": [
  "If they use a new harmful skill, it heals instead of dealing damage and its other effects do nothing." ]
  },
  "Sensing Water Sphere": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/morino-ibiki-(s)": {
  "Payback": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "Dies instantly at 15 health or less.",
  "Ends if Ibiki or they die." ],
  "self": [
  "Ibiki's other harmful skills cost 1 less random chakra." ]
  },
  "Summoning: Iron Maiden": {
  "enemy": [
  "Takes 20 piercing damage each turn they use a new harmful skill." ],
  "self": [
  "Destructible defense." ]
  },
  "Summoning: Torture Chamber": {
  "enemy": [
  "Takes 20 piercing damage each turn they don't use a new skill." ],
  "self": [
  "Destructible defense." ]
  },
  "Sliding Evasion": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/bird-mask-anbu-captain": {
  "Wind Shear": {
  "enemy": [
  "Deals 5 less non-affliction damage.",
  "Their harmful skills are silenced." ]
  },
  "Wind Guillotine": {
  "enemy": [
  "After 2 more ANBU hand seals: takes 50 piercing damage and deals 10 less non-affliction damage permanently (stacks).",
  "Ends if the caster dies first." ]
  },
  "ANBU Arm Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/boar-masked-anbu-captain": {
  "Sticky Earth Drop": {
  "enemy": [
  "Takes 15 damage each turn.",
  "Their harmful skills are delayed by 2 turns." ]
  },
  "Dropping Lid": {
  "enemy": [
  "After 2 more ANBU hand seals: stunned, takes 40 damage and their delayed skills are canceled.",
  "Ends if the caster dies first." ]
  },
  "Space Time Portal": {
  "self": [
  "Invulnerable.",
  "Next turn, 'Sticky Earth Drop' costs 1 less random chakra and ignores invulnerability." ]
  }
 },
  "/chars/zo": {
  "Sixteen Pillar Bind": {
  "enemy": [
  "Takes 5 piercing damage each turn (+5 while stunned).",
  "Stacks.",
  "Ends when Zo dies." ]
  },
  "Brick Oven": {
  "enemy": [
  "Barrier: absorbs the non-affliction damage they deal (stacks).",
  "'Fried Pottery' needs 1 less hand seal on them." ]
  },
  "Fried Pottery": {
  "enemy": [
  "After 2 more ANBU hand seals: takes 20 affliction damage, then 15 affliction damage each turn for the rest of the match.",
  "Ends if the caster dies first." ]
  }
 },
  "/chars/war-chouza": {
    "Chouza Giant Multi-Size": {
      "self": ["15 damage reduction. Titan Grapple and Gigantic Staff Sweep are stronger.", "Barrier Guard replaces Chouza Guard."]
    },
    "Titan Grapple": {
      "enemy": ["Cannot use helpful skills on teammates."]
    },
    "Gigantic Staff Sweep": {
      "enemy": ["Deals 10 less non-affliction damage."]
    },
    "Chouza Guard": {
      "self": ["50% unpierceable damage reduction."],
      "ally": ["Chouza takes harmful skills that individually target this ally."]
    },
    "Barrier Guard": {
      "enemy": ["Cannot target Chouza’s teammates with harmful skills.", "Each new harmful skill used on Chouza shortens this effect by 1 turn."]
    }
  },
  "/chars/akimichi-chouza-(s)": {
  "Chain Bind": {
  "enemy": [
  "Their physical and chakra damage is 10 lower." ],
  "self": [
  "10 destructible defense." ],
  "ally": [
  "10 destructible defense." ]
  },
  "Jounin Meat Tank": {
  "enemy": [
  "Takes 15 damage each turn." ],
  "self": [
  "Gains 15 destructible defense each turn." ],
  "ally": [
  "Gains 15 destructible defense each turn." ]
  },
  "Expansion Smash": {
  "enemy": [
  "Their next non-mental harmful skill is countered and they take 20 damage." ],
  "self": [
  "The next non-mental harmful skill used on them is countered; that enemy takes 20 damage." ],
  "ally": [
  "The next non-mental harmful skill used on them is countered; that enemy takes 20 damage." ]
  },
  "Chouza Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hyuuga-hiashi-(s)": {
    "Hiashi Air Vacuum Palm": { "enemy": ["Skill cooldowns are frozen."] },
    "Hiashi Defense": { "self": ["Invulnerable on the first turn. If cast while cloaked, heals 10 health each turn for 2 turns."] },
    "Passive: Hiashi Kyuubi Cloak": { "self": ["20% unpierceable damage reduction and protection from enemy chakra drains and removals.", "Enables Kyuubi-Enhanced Air Vacuum Palm."] }
  },
  "/chars/nara-shikaku-(s)": {
  "Master Shadow Imitation": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "'Master Shadow Imitation' is replaced by 'Shadow Dispersion'." ]
  },
  "Black Spider Lily": {
  "enemy": [
  "Takes 10 more damage from Shikaku's skills.",
  "Each new stun skill they use makes Shikaku's next stun on them last 1 more turn." ]
  },
  "Problem Analysis": {
  "self": [
  "The first new harmful non-affliction damage skill used on them deals no damage and gives them that much destructible defense." ],
  "ally": [
  "The first new harmful non-affliction damage skill used on them deals no damage and gives them that much destructible defense." ]
  },
  "Human Barricade": {
  "self": [
  "Invulnerable." ]
  },
  "Shadow Dispersion": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  }
 },
  "/chars/shizune-(s)": {
  "Katsuyu Interception": {
  "self": [
  "Counters the first harmful skill used on them." ],
  "ally": [
  "Counters the first harmful skill used on them." ]
  },
  "Chakra Reinforcement": {
  "self": [
  "10 damage reduction.",
  "'Full Team Recovery' heals 20 health.",
  "'Chakra Reinforcement' is replaced by 'Four-Corner Sealing Barrier'." ]
  },
  "Sliding Dodge": {
  "self": [
  "Invulnerable." ]
  },
  "Four-Corner Sealing Barrier": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/aburame-torune-(s)": {
  "Armor of Venom": {
  "self": [
  "Destructible defense.",
  "The enemy who destroys it gets a 'Venom Beetle'.",
  "Can use 'Armor of Venom' again for 1 random chakra." ]
  },
  "Jar of Poison": {
  "self": [
  "Destructible defense.",
  "The enemy who destroys it gets a 'Venom Beetle'.",
  "Can use 'Jar of Poison' again for 2 random chakra." ]
  },
  "Super Leap": {
  "self": [
  "Invulnerable." ]
  },
  "Venom Beetle": {
  "enemy": [
  "Takes 5 affliction damage each turn (per beetle).",
  "'Venom Explosion' removes 1 random chakra per beetle." ]
  }
 },
  "/chars/yamanaka-fu-(s)": {
  "Quickened Mind Body Switch": {
  "enemy": [
  "Invulnerable to helpful skills.",
  "Next turn, 'Tanto Slash' deals 15 more damage to them." ]
  },
  "Mind Puppet Switch": {
  "self": [
  "Counters the first new harmful physical or chakra skill used on Fu or an ally." ],
  "ally": [
  "Counters the first new harmful physical or chakra skill used on them." ],
  "enemy": [
  "All their skills are replaced by 'Mind Puppet Switch - Attack'.",
  "'Tanto Slash' deals 15 more damage to them." ]
  },
  "Aggresive Retreat": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shimura-danzo-(s)": {
  "Izanagi": {
  "self": [
  "Ignores all damage.",
  "Ends after 2 new harmful skills are used on him.",
  "'Izanagi' is replaced by 'Stolen Kotoamatsukami'." ]
  },
  "Self-Cursing Seal": {
  "enemy": [
  "Takes 10 affliction damage each turn (stacks).",
  "If this is removed, their harmful skills are stunned for 1 turn." ]
  },
  "Summoning: Baku": {
  "enemy": [
  "Non-affliction skills deal 50% less damage." ]
  },
  "Tree Birth Defense": {
  "self": [
  "Invulnerable." ]
  },
  "Stolen Kotoamatsukami": {
  "enemy": [
  "The next new harmful skill they use is countered; then their harmful skills are stunned for 2 turns and Danzo gets that skill for free." ],
  "self": [
  "'Stolen Kotoamatsukami' is replaced by the countered skill (no cost)." ]
  }
 },
  "/chars/mother-and-father-puppeteer-chiyo-(s)": {
  "Razor Cutting Wire": {
  "enemy": [
  "Loses 10 destructible defense, then takes 20 piercing damage each turn." ]
  },
  "Wooden Spike Strip": {
  "self": [
  "Enemies that use a new skill on Chiyo's team take 15 piercing damage (once per turn)." ],
  "ally": [
  "Enemies that use a new skill on Chiyo's team take 15 piercing damage (once per turn)." ]
  },
  "Parental Protection": {
  "ally": [
  "15 destructible defense." ],
  "self": [
  "15 destructible defense." ]
  },
  "String Mastery": {
  "self": [
  "10 unpierceable damage reduction." ],
  "enemy": [
  "Loses 10 destructible defense, then takes 20 piercing damage next turn from 'Razor Cutting Wire'." ],
  "ally": [
  "15 destructible defense." ]
  }
 },
  "/chars/chiyo-(s)": {
  "White Secret Attack Rampage": {
  "enemy": [
  "Takes 20 damage next turn." ],
  "self": [
  "Next 'Sealing Lion Head' deals 5 more damage (stacks)." ]
  },
  "Sealing Lion Head": {
  "enemy": [
  "Their physical and chakra skills are stunned.",
  "Takes 5 more damage from everything." ]
  },
  "The Chikamatsu Collection of Ten Puppets": {
  "ally": [
  "Nullifies the next harmful physical or chakra skill used on them each turn.",
  "Non-affliction skills deal 25% more damage." ],
  "self": [
  "'The Chikamatsu Collection of Ten Puppets' is replaced by 'One's Own Life Reincarnation'." ]
  },
  "Chakra Buzz Saw": {
  "self": [
  "Invulnerable." ]
  },
  "One's Own Life Reincarnation": {
  "ally": [
  "Gains 1 random chakra each turn." ]
  }
 },
  "/chars/kankuro-(s)": {
  "Kuroari Trap": {
  "enemy": [
  "If they use a new harmful skill, it is countered and they take 15 more damage from 'Karasu Knives'." ]
  },
  "Karasu Knives": {
  "enemy": [
  "Takes 10 affliction damage next turn." ],
  "self": [
  "'Karasu Knives' is replaced by 'Karasu: Finishing Knive'." ]
  },
  "Sanshouo Shield": {
  "self": [
  "5 damage reduction.",
  "Immune to affliction damage.",
  "'Sanshouo Shield' is replaced by 'Salamander Puppet'.",
  "Ends if Kankuro dies." ],
  "ally": [
  "5 damage reduction.",
  "Immune to affliction damage." ]
  },
  "Puppet Distraction": {
  "self": [
  "Invulnerable." ]
  },
  "Salamander Puppet": {
  "self": [
  "20 unpierceable damage reduction." ],
  "ally": [
  "20 unpierceable damage reduction." ]
  }
 },
  "/chars/kazekage-gaara-(s)": {
  "Desert Missile": {
  "enemy": [
  "New skills they use deal 15 less non-affliction damage." ]
  },
  "Desert Prison": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Sand Summoning": {
  "self": [
  "Gains 5 destructible defense every 3 turns.",
  "'Desert Missile' deals 15 more damage.",
  "'Desert Prison' deals 20 more damage." ],
  "ally": [
  "Gains 5 destructible defense every 3 turns." ]
  },
  "Sand Sphere": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/temari-(s)": {
  "Fan Increase Moon": {
  "self": [
  "5 damage reduction and 5 more damage per use (up to 3)." ]
  },
  "Immense Cutting Whirlwind": {
  "enemy": [
  "Deals 10 less non-affliction damage." ]
  },
  "Fan Barrier": {
  "self": [
  "Invulnerable." ]
  },
  "Fan Interception": {
  "ally": [
  "15 damage reduction.",
  "Can't be killed." ]
  }
 },
  "/chars/maki-(s)": {
  "Cloth Binding": {
  "enemy": [
  "Their harmful skills are stunned." ]
  },
  "Cloth Sealing": {
  "enemy": [
  "Their physical and chakra skills are stunned." ],
  "self": [
  "'Cloth Binding' deals 20 more damage." ]
  },
  "Weighted Net Scroll": {
  "self": [
  "50% damage reduction.",
  "Enemies who use a new harmful skill on Maki deal 50% less damage for 1 turn.",
  "'Cloth Binding' deals 10 more damage." ],
  "enemy": [
  "Their skills deal 50% less damage." ]
  },
  "Cloth Shelter": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uzuki-yugao": {
  "Hazy Moon Night": {
  "enemy": [
  "Yugao or an ally who uses a new skill on them becomes invulnerable for 1 turn (once per ally)." ],
  "self": [
  "Next turn, 'Crescent Moon Strike' deals 15 more damage." ]
  },
  "Sealing Technique": {
  "enemy": [
  "Invulnerable to helpful skills.",
  "Their harmful skills are stunned.",
  "Takes 5 more damage from non-affliction skills." ]
  },
  "Yugao Hide": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/dodai-(s)": {
  "Rubber Wall": {
  "self": [
  "10 unpierceable damage reduction.",
  "Ignores stuns.",
  "Immune to affliction damage." ],
  "ally": [
  "10 unpierceable damage reduction.",
  "Ignores stuns.",
  "Immune to affliction damage." ]
  },
  "Communication Telepathy": {
  "enemy": [
  "Their stun skills are stunned (fully stunned while marked by 'Rubber Ball and Rope')." ]
  },
  "Rubber Ball and Rope": {
  "enemy": [
  "Marked: 'Communication Telepathy' fully stuns them." ],
  "self": [
  "Invulnerable." ],
  "ally": [
  "Invulnerable." ]
  },
  "Lava Release Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/akatsuchi-(s)": {
  "High Speed Assault": {
  "self": [
  "'High Speed Assault' costs 1 more random chakra and deals 15 more damage.",
  "'Golem Chakra Devour' costs 1 less random chakra." ]
  },
  "Golem": {
  "self": [
  "'Golem' costs 1 more random chakra and deals 10 more damage.",
  "'Golem Chakra Devour' costs 1 less random chakra." ]
  },
  "Golem Chakra Devour": {
  "self": [
  "Akatsuchi's skills cost 1 less random chakra." ]
  },
  "Akatsuchi Retreat": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kurotsuchi-(s)": {
  "Lava Quicklime": {
  "self": [
  "50% unpierceable damage reduction.",
  "'Water Trumpet' stuns non-mental skills." ]
  },
  "Water Trumpet": {
  "self": [
  "'Lava Quicklime' deals 5 more damage." ],
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Earth Spears": {
  "enemy": [
  "Invulnerable to skills from their own team.",
  "Takes 5 more damage from Kurotsuchi." ]
  },
  "Evasiveness": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/ittan-(s)": {
  "Battlefield Trenches": {
  "enemy": [
  "Takes 5 more non-affliction damage.",
  "Deals 5 less non-affliction damage." ]
  },
  "Moving Earth Core": {
  "enemy": [
  "Deals 10 less non-affliction damage." ]
  },
  "Earth Dome": {
  "self": [
  "Invulnerable to non-mental skills." ],
  "ally": [
  "Invulnerable to non-mental skills." ]
  },
  "Trench Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/kitsuchi-(s)": {
  "Granite Fist": {
  "enemy": [
  "New skills they use are silenced." ]
  },
  "Earth Rising Excavation Jutsu": {
  "self": [
  "10 unpierceable damage reduction.",
  "Ignores stuns." ],
  "ally": [
  "10 unpierceable damage reduction.",
  "Ignores stuns." ]
  },
  "Earth Sandwich Jutsu": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "Next turn, 'Earth Rising Excavation Jutsu' costs 1 random chakra." ]
  },
  "Earth Shelter": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/nii-yugito-(s)": {
  "Nibi Transformation": {
  "self": [
  "5 damage reduction.",
  "Deals 5 more damage for 1 turn each time an enemy uses a new harmful skill.",
  "Can use 'Nibi Transformation' again to heal 20 and get 50% unpierceable damage reduction for 1 turn.",
  "'Claw Swipe' and 'Spectral Fireball' can be used." ],
  "enemy": [
  "Each new harmful skill they use gives Yugito 5 more damage for 1 turn." ]
  },
  "Claw Swipe": {
  "enemy": [
  "Takes 15 damage each turn.",
  "Helpful skills cost 1 more random chakra." ]
  },
  "Spectral Fireball": {
  "enemy": [
  "Their non-affliction damage is capped at 25." ]
  },
  "Rage": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/killer-bee-(s)": {
  "Kenjutsu": {
  "self": [
  "Enemies who use a new non-mental skill on Bee take 10 piercing damage.",
  "'Buzz Saw' deals 20 more damage.",
  "'Kenjutsu' is replaced by 'Final Kenjutsu'." ]
  },
  "Chakra Stream": {
  "self": [
  "Counters the first enemy who uses a new skill on them; that enemy takes 15 piercing damage." ],
  "ally": [
  "Counters the first enemy who uses a new skill on them; that enemy takes 15 piercing damage." ]
  },
  "Strong Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hachibi-bee-(s)": {
  "Hachibi Chakra Bones": {
  "self": [
  "1 stack: 5 unpierceable damage reduction.",
  "2 stacks: 30% unpierceable damage reduction.",
  "3 stacks: 50% unpierceable damage reduction and heals 5 health.",
  "Improves 'Lariat' and 'Hachibi Tailed Beast Bomb'." ]
  },
  "Lariat": {
  "enemy": [
  "Harmful skills are stunned (at 2 stacks)." ]
  },
  "Hachibi Tailed Beast Bomb": {
  "enemy": [
  "Takes 20 affliction damage each turn (at 2 stacks)." ]
  },
  "Hachibi Tails Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/darui-(s)": {
  "Laser Circus": {
  "enemy": [
  "Stunned." ]
  },
  "Electric Water Encampment Wall": {
  "enemy": [
  "Takes 5 affliction damage if they use a new skill.",
  "Next turn, takes 5 more damage from 'Laser Circus' and 'Black Panther Lightning'." ]
  },
  "Black Panther Lightning": {
  "enemy": [
  "Their skills' cooldowns are 2 turns longer." ]
  },
  "Cleaver Sword Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/omoi-(s)": {
  "Crescent Moon Beheading": {
  "enemy": [
  "Can't become invulnerable." ]
  },
  "Lightning Chakra Stab": {
  "enemy": [
  "Their helpful skills are stunned.",
  "Invulnerable to new helpful skills." ]
  },
  "Crescent Moon Reverse Beheading": {
  "enemy": [
  "If they use a new harmful damage skill, it is countered, they take 10 piercing damage and their physical skills are stunned." ]
  },
  "Guard Position": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shee-(s)": {
  "Sensor Awareness": {
  "self": [
  "Becomes invulnerable for 1 turn if a new harmful skill is used on him." ]
  },
  "Lightning Illusion Flash": {
  "enemy": [
  "Invulnerable to helpful skills." ]
  },
  "Defensive Reaction": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/atsui-(s)": {
  "Blazing Sword Stance": {
  "self": [
  "Enemies who use a new non-mental skill on Atsui take 10 affliction damage.",
  "Being targeted by a new harmful skill resets the cooldowns of 'Blazing Sword Slash' and 'Raging Inferno Sea'." ]
  },
  "Blazing Sword Slash": {
  "enemy": [
  "Can only target Atsui.",
  "At 60 health or less, takes 5 affliction damage each turn." ]
  },
  "Raging Inferno Sea": {
  "enemy": [
  "At 60 health or less, takes 5 affliction damage each turn." ]
  },
  "Protective Swordplay": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/ao-(s)": {
  "Stolen Byakugan": {
  "enemy": [
  "Their invisible skills are revealed.",
  "Each new skill they use makes them take 50% more damage from ranged skills for 1 turn." ]
  },
  "Sensing Barrier": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 5 more damage from 'Sensing Barrier' next turn." ]
  },
  "Byakugan Seal": {
  "self": [
  "Counters the first non-mental skill used on Ao." ]
  },
  "Reactionary Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/chojuro-(s)": {
  "Hiramekarei Strider": {
  "enemy": [
  "Their destructible defense and damage reduction are destroyed." ],
  "self": [
  "'Hiramekarei Strider' deals 10 more damage and targets one enemy." ]
  },
  "Hiramekarei Kenjutsu": {
  "self": [
  "Counters all enemy non-chakra skills used on him." ],
  "enemy": [
  "Takes 10 more damage from Chojuro's skills." ]
  },
  "Hiramekarei Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/fuuton-naruto-(s)": {
  "Mass Shadow Clones": {
  "self": [
  "10% unpierceable damage reduction per clone.",
  "Loses 1 clone to each new non-affliction damage skill used on him and 2 each time he uses an improved skill.",
  "'Fuuton: Rasengan' and 'Fuuton: Rasenshuuriken' apply 'Wind Destruction' to all enemies." ]
  },
  "Kyuubi Insight": {
  "self": [
  "Invulnerable." ]
  },
  "Wind Destruction": {
  "enemy": [
  "Deals 5 less non-affliction damage.",
  "Takes 10 piercing damage next turn." ]
  },
  "Fuuton: Rasengan": {
  "enemy": [
  "Wind Destruction: deals 5 less non-affliction damage (stacks).",
  "Takes 10 piercing damage next turn." ]
  },
  "Fuuton: Rasenshuuriken": {
  "enemy": [
  "Wind Destruction: deals 5 less non-affliction damage (stacks).",
  "Takes 10 piercing damage next turn." ]
  }
 },
  "/chars/four-tail-kyuubi-naruto-(s)": {
  "Four Tails Transformation": {
  "self": [
  "15 damage reduction.",
  "Destructible defense.",
  "Can't be stunned.",
  "Loses 10 health each turn he uses a new harmful skill (can't kill him).",
  "'Four Tails Transformation' is replaced by 'Kyuubi Chakra Gather'." ]
  },
  "Shockwave Smash": {
  "self": [
  "Next turn, 'Four Tailed Beast Bomb' costs 1 less random chakra." ]
  },
  "Four Tailed Beast Bomb": {
  "self": [
  "Next turn, 'Shockwave Smash' deals 5 more damage." ]
  },
  "Kyuubi Chakra Skin": {
  "self": [
  "Invulnerable." ]
  },
  "Kyuubi Chakra Gather": {
  "self": [
  "Destructible defense.",
  "'Four Tailed Beast Bomb' deals 5 more damage per stack (up to 3).",
  "Ends when he uses his next new harmful skill." ]
  }
 },
  "/chars/jiraiya-(s)": {
  "Toad Oil Projectile": {
  "enemy": [
  "Takes 10 more damage from 'Katon Endan'." ],
  "self": [
  "'Toad Oil Projectile' is replaced by 'Katon Endan'." ]
  },
  "Jiraya's Rasengan": {
  "enemy": [
  "Deals 10 less non-affliction damage." ]
  },
  "Wild Lion Mane": {
  "self": [
  "Enemies who use a new skill on them take 10 piercing damage and deal 15 less non-affliction damage for 1 turn." ],
  "ally": [
  "Enemies who use a new skill on them take 10 piercing damage and deal 15 less non-affliction damage for 1 turn." ],
  "enemy": [
  "Deals 15 less non-affliction damage.",
  "Marked: 'Toad Oil Projectile' ends their action and control skills; 'Jiraya's Rasengan' deals 10 more damage." ]
  },
  "Summoning Gamaken": {
  "self": [
  "Invulnerable." ]
  },
  "Katon Endan": {
  "self": [
  "'Katon Endan' is replaced by 'Toad Oil Projectile'." ]
  }
 },
  "/chars/sennin-jiraiya-(s)": {
  "Bath of Burning Oil": {
  "enemy": [
  "Their counter skills last 1 turn less." ],
  "self": [
  "Next turn, 'Chou Oodama Rasengan' costs 1 ninjutsu and 1 random chakra." ]
  },
  "Kebari Senbon": {
  "self": [
  "Invulnerable to harmful non-mental damage skills.",
  "Next turn, 'Chou Oodama Rasengan' costs 1 taijutsu and 1 random chakra." ]
  },
  "Chou Oodama Rasengan": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 45 damage." ]
  },
  "Arm Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/fukasaku-(s)": {
  "Fighting Tongue Slash": {
  "enemy": [
  "Their helpful skills were removed." ]
  },
  "Frog Song": {
  "enemy": [
  "Takes 10 affliction damage each turn." ]
  },
  "Fukasaku Toad Confrontation Chant": {
  "enemy": [
  "If this isn't canceled: their helpful skills are stunned and they can't reduce damage or become invulnerable for 2 turns." ]
  },
  "Song of the Frogs": {
  "enemy": [
  "Takes 25 affliction damage each turn.",
  "Loses 1 random chakra each turn." ]
  }
 },
  "/chars/shima-(s)": {
  "Fighting Tongue Bind": {
  "enemy": [
  "Marked: 'Fighting Tongue Slash' deals 5 more piercing damage and removes their helpful skills.",
  "Their cooldowns are paused and 2 turns longer." ]
  },
  "Frog Chant": {
  "enemy": [
  "Takes 10 affliction damage each turn." ]
  },
  "Shima Toad Confrontation Chant": {
  "enemy": [
  "If this isn't canceled: their harmful skills are stunned for 2 turns." ]
  },
  "Song of the Frogs": {
  "enemy": [
  "Takes 25 affliction damage each turn.",
  "Loses 1 random chakra each turn." ]
  }
 },
  "/chars/sennin-naruto-(s)": {
  "Frog Kata Kick": {
  "enemy": [
  "Their physical and chakra skills are stunned." ],
  "self": [
  "'Frog Kata Kick' becomes 'Rasenshuriken'." ]
  },
  "Natural Energy Assault": {
  "enemy": [
  "Can't use stun skills or skills that remove or steal chakra." ],
  "self": [
  "'Natural Energy Assault' becomes 'Rasengan Barrage'." ]
  },
  "Kunai Deflection": {
  "self": [
  "Invulnerable." ]
  },
  "Rasengan Barrage": {
  "self": [
  "The first enemy to use a new skill on Naruto is countered.",
  "Deals 30 damage to the target next turn." ]
  }
 },
  "/chars/orochimaru-(s)": {
  "Extensive Kusanagi": {
  "enemy": [
  "Non-mental skills stunned the first turn.",
  "Loses 10 health to Orochimaru each turn." ]
  },
  "Snake Horde": {
  "enemy": [
  "Their stuns last 1 turn less.",
  "If they use a new skill, 'Wave of Swords' is applied to them." ]
  },
  "Fast Skin Replacement": {
  "self": [
  "Invulnerable." ]
  },
  "Triple Rashoumon": {
  "self": [
  "20 destructible defense.",
  "Ignores stuns until the defense ends." ]
  },
  "Wave of Swords": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "Can't be healed." ]
  },
  "Shadow Snake Ultimate": {
  "enemy": [
  "Non-mental skills stunned the first turn.",
  "Loses 10 health to Orochimaru each turn.",
  "Their stuns last 1 turn less.",
  "If they use a new skill, 'Wave of Swords' is applied to them." ],
  "self": [
  "Triple Rashoumon: 20 destructible defense.",
  "Ignores stuns until the defense ends." ]
  }
 },
  "/chars/white-snake-orochimaru-(s)": {
  "White Snake Bite": {
  "enemy": [
  "Neurotoxin stacks: every 3rd stack stuns their non-mental skills for 1 turn; 'White Serpent Assault' deals 5 more affliction damage per stack." ]
  },
  "White Serpent Assault": {
  "enemy": [
  "Takes 5 damage plus 5 affliction damage per Neurotoxin stack each turn." ]
  },
  "Living Corpse Reanimation": {
  "enemy": [
  "Loses 15 health to Orochimaru each turn.",
  "Gains 1 Neurotoxin stack each turn.",
  "Their helpful skills are stunned.",
  "If this kills them, their skills appear in this slot." ],
  "self": [
  "Draining an enemy: steals 15 health and gives 1 Neurotoxin stack each turn.",
  "If this kills them, their skills appear in this slot." ]
  },
  "Snake Shield": {
  "self": [
  "Destructible defense.",
  "If it breaks, all enemies gain 1 Neurotoxin stack." ]
  },
  "Toxic Blood": {
  "enemy": [
  "Neurotoxin stacks: every 3rd stack stuns their non-mental skills for 1 turn." ]
  }
 },
  "/chars/eight-headed-serpent-(s)": {
  "Eight-Headed Serpent Unleashed": {
  "ally": [
  "Your team gains 1 extra random chakra each turn.",
  "When they would die, the Serpent takes their place." ]
  },
  "Serpent Strangle": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Loses 1 random chakra to the Serpent at the end of the 2nd turn.",
  "Ends if the Serpent is stunned or defeated." ]
  },
  "Giant Serpent Strike": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "Loses 1 random chakra at the end of the 3rd turn." ]
  },
  "Giant Serpent Regeneration": {
  "self": [
  "Heals 15 health each turn (above 100 becomes destructible defense).",
  "Gains 1 random chakra at the end of the 3rd turn." ]
  },
  "Orochimaru’s Resurrection": {
  "ally": [
  "Invulnerable." ]
  }
 },
  "/chars/yakushi-kabuto-(s)": {
  "Charged Mystical Palm": {
  "enemy": [
  "Their stun skills are stunned." ],
  "self": [
  "Ignores stuns." ],
  "ally": [
  "Ignores stuns." ]
  },
  "Dead Soul Jutsu": {
  "enemy": [
  "Their healing skills are stunned." ],
  "self": [
  "'Charged Mystical Palm' deals and heals 10 more (stacks)." ]
  },
  "Orochimaru Cells Takeover": {
  "self": [
  "If his health reaches 0, it is set to 35 and he gains 2 random chakra (then this ends)." ]
  },
  "Kabuto Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uchiha-sasuke-(s)": {
  "Chidori Nagashi": {
  "self": [
  "Gains 1 Lightning stack each turn; his skills spend them for 10 more damage each.",
  "The first enemy to use a new skill on Sasuke each turn takes 10 piercing damage (uses 1 stack)." ]
  },
  "Lightning Shockwave": {
  "self": [
  "Ignores affliction damage." ]
  },
  "Lightning Blade": {
  "enemy": [
  "Deals 10 less non-affliction damage.",
  "Their cooldowns are paused." ]
  },
  "Protective Summoning": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Cursed Seal Protection": {
  "self": [
  "30 destructible defense.",
  "'Lightning Shockwave' and 'Lightning Blade' are replaced by 'Great Dragon Flame Jutsu' and 'Flying Corrupt Chidori'." ]
  },
  "Great Dragon Flame Jutsu": {
  "self": [
  "Ignores affliction damage." ]
  },
  "Flying Corrupt Chidori": {
  "enemy": [
  "Deals 20 less non-affliction damage.",
  "Their cooldowns are paused." ]
  }
 },
  "/chars/hozuki-suigetsu-(s)": {
  "Muscle Expansion": {
  "self": [
  "Destructible defense.",
  "Next 'Hydro Taijutsu' deals 5 more damage (stacks)." ]
  },
  "Hydro Taijutsu": {
  "self": [
  "Destructible defense." ]
  },
  "Rehydration": {
  "self": [
  "Gains 1 random chakra and 10 destructible defense each turn." ]
  },
  "Zanbato Deflection": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/karin-(s)": {
  "Minds Eye of Kagura": {
  "enemy": [
  "If they use a new harmful skill, it is countered and their harmful skills are stunned for 1 turn.",
  "If they use a helpful skill, their skills cost 1 more random chakra for 2 turns." ]
  },
  "Raging Punch": {
  "enemy": [
  "Can't use stun skills." ]
  },
  "Precipitous Retreat": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/juugo-(s)": {
  "Compression Blast": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Killer Impulse": {
  "self": [
  "75% damage reduction.",
  "Deals 25 piercing damage to 3 random enemies each turn.",
  "'Compression Blast' costs 2 random chakra." ]
  },
  "Fusion": {
  "ally": [
  "Destructible defense." ]
  },
  "Isolation": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/cursed-seal-juugo-(s)": {
  "Psychotic Break": {
  "enemy": [
  "Loses 10 health to Juugo each turn.",
  "If they use a new harmful skill, Juugo's skills are improved and cost random chakra for 1 turn." ]
  },
  "Body Absorption": {
  "enemy": [
  "Can't reduce damage or become invulnerable." ],
  "self": [
  "Ignores harmful effects other than damage." ]
  },
  "Juugo Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hebi-sasuke-(s)": {
  "Chidori Surprise Attack": {
  "self": [
  "Sasuke's skills deal 10 more damage." ]
  },
  "Cursed Seal: Automatic Protection": {
  "self": [
  "Counters the first harmful skill used on Sasuke; that enemy takes 10 piercing damage and Sasuke gains 10 destructible defense." ]
  },
  "Sasuke Kunai Parry": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/mangekyou-sasuke-(s)": {
  "Dark Genjutsu": {
  "enemy": [
  "All their skills are stunned.",
  "Affliction damage deals 5 additional damage to them." ]
  },
  "Susanoo Unleashed": {
  "self": [
  "40 destructible defense.",
  "Next turn, 'Susanoo Unleashed' is replaced by 'Susanoo Squish' (after 'Dark Genjutsu') or 'Susanoo Arrow' (after 'Amaterasu')." ]
  },
  "Amaterasu": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "A new helpful skill they use on an ally gives that ally a stack of 'Amaterasu' (5 affliction damage each turn for 3 turns)." ]
  },
  "Susanoo Flame Control": {
  "self": [
  "20 points of damage reduction.",
  "Enemies who use a new non-mental skill on Sasuke take 5 affliction damage each turn for the rest of the game (stacks)." ],
  "enemy": [
  "Takes 5 affliction damage each turn for the rest of the game (stacks).",
  "'Amaterasu' can be stacked on them." ]
  },
  "Susanoo Squish": {
  "enemy": [
  "Exposed.",
  "A stun they already had lasts 1 more turn." ]
  }
 },
  "/chars/susanoo-sasuke-(s)": {
  "Sasuke Susano'o": {
  "self": [
  "50 destructible defense.",
  "Ignores effects that destroy destructible defense.",
  "Stunned for 2 turns when the defense is destroyed.",
  "His other skills can be used." ]
  },
  "Spreading Amaterasu": {
  "enemy": [
  "Takes 2 affliction damage each turn, doubling each time they use a new skill.",
  "Can't be removed." ]
  },
  "Mangekyo Insight": {
  "self": [
  "Invulnerable." ]
  },
  "Sasuke Mangekyo Sharingan": {
  "self": [
  "25% unpierceable damage reduction until his Susano'o defense is destroyed." ]
  }
 },
  "/chars/raikage-(s)": {
  "Lightning Release": {
  "self": [
  "Deals 10 more damage (+10 per use) until he uses a new harmful skill.",
  "10 damage reduction (+5 per use)." ]
  },
  "Liger Bomb": {
  "enemy": [
  "Deals 15 less non-affliction damage.",
  "Their skills are stunned next turn." ]
  },
  "Lightning Speed": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/mizukage-(s)": {
  "Lava Wall": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Prison Lava Wall": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "A random enemy becomes invulnerable to helpful skills each turn." ],
  "self": [
  "'Lava Wall' deals 35 affliction damage (costs 1 more random chakra).",
  "'Skilled Mist' deals 5 more affliction damage." ]
  },
  "Skilled Mist": {
  "enemy": [
  "Takes 15 affliction damage each turn.",
  "Can't be removed." ]
  },
  "Fast Evade": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tsuchikage-(s)": {
  "Detachment of Primitive World": {
  "enemy": [
  "Invulnerable to helpful skills.",
  "Their harmful skills are stunned.",
  "'Dust Implode' can target them." ],
  "self": [
  "'Detachment of Primitive World' is replaced by 'Dust Implode'." ]
  },
  "Super-Weighted Boulder Technique": {
  "enemy": [
  "Harmful skills cost 1 more random chakra." ]
  },
  "Rock Fist": {
  "self": [
  "Destructible defense." ]
  },
  "Effortless Flight": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/tsunade-(s)": {
  "Katsuyu's Colossal Form": {
  "self": [
  "25% unpierceable damage reduction while Katsuyu is summoned.",
  "'Katsuyu's Colossal Form' is replaced by 'Network Healing'." ]
  },
  "Exceptional Chakra Shielding": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/mifune-(s)": {
  "Samurai Troops": {
  "enemy": [
  "Deals 5 less non-affliction damage." ],
  "self": [
  "Melee skills deal 5 more damage.",
  "'Samurai Troops' becomes 'Flash' (bloodline cost)." ],
  "ally": [
  "Melee skills deal 5 more damage." ]
  },
  "Iaito": {
  "self": [
  "Invulnerable to physical skills.",
  "'Iaito' becomes 'Flash' (taijutsu cost)." ]
  },
  "Raiton Pierce": {
  "enemy": [
  "Invulnerable to new helpful skills." ],
  "self": [
  "'Raiton Pierce' becomes 'Flash' (genjutsu cost)." ]
  },
  "Samurai Guard": {
  "self": [
  "Invulnerable." ]
  },
  "Flash": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  }
 },
  "/chars/senju-hashirama": {
  "Wood Release: Wood Dragon": {
  "self": [
  "Invulnerable to chakra skills.",
  "Steals 1 random chakra from the target each turn.",
  "Can use it again for 1 random chakra to steal all helpful skills from one enemy." ],
  "enemy": [
  "Loses 1 random chakra to Hashirama each turn." ]
  },
  "Wood Release: Wood Human": {
  "self": [
  "Invulnerable to physical skills.",
  "Deals 20 damage to the target each turn.",
  "Can use it again for 1 random chakra to deal 20 damage." ],
  "enemy": [
  "Takes 20 damage each turn." ]
  },
  "Wood Release: True Thousand Hands": {
  "self": [
  "Destructible defense.",
  "'Wood Release: Wood Dragon' and 'Wood Release: Wood Human' last 1 more turn and cost 1 less random chakra." ],
  "ally": [
  "Destructible defense." ]
  },
  "Sage Knowledge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uchiha-madara": {
  "Eternal Mangekyou": {
  "self": [
  "Non-affliction damage against him is capped at 25.",
  "Can use it again for free to ignore harmful effects other than damage for 1 turn.",
  "'Great Fire Annihilation' has no cooldown." ]
  },
  "Great Fire Annihilation": {
  "enemy": [
  "Takes affliction damage each turn (10 to the target, 5 to the rest).",
  "Takes 10 affliction damage if they use a new helpful skill." ]
  },
  "Madara: Susanoo": {
  "self": [
  "70 destructible defense.",
  "'Madara: Susanoo' is replaced by 'Armored Susanoo Assault' (5 more damage each turn it's active)." ]
  },
  "Emergency Susanoo Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/uchiha-shisui-(s)": {
  "Shisui: Susanoo": {
  "self": [
  "45 destructible defense.",
  "'Shisui: Susanoo' is replaced by 'Tsukumo'." ]
  },
  "Body Flicker": {
  "self": [
  "If a new harmful skill is used on him, he becomes invulnerable for the rest of the turn and that enemy takes 15 damage." ]
  },
  "Kotoamatsukami": {
  "enemy": [
  "Their first harmful skill also hits a random member of their own team.",
  "Takes 25 piercing damage next turn." ]
  },
  "Shisui Intercept": {
  "self": [
  "Invulnerable." ]
  },
  "Tsukumo": {
  "enemy": [
  "Deals 5 less non-affliction damage." ]
  }
 },
  "/chars/utakata-(s)": {
  "Soap Bubble": {
  "enemy": [
  "Takes 5 affliction damage each turn (can't be removed).",
  "Their first new harmful skill makes 'Soap Bubble' cost 1 random chakra." ]
  },
  "Drowning Bubble Jutsu": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Rokubi Transformation": {
  "self": [
  "Invulnerable to physical and chakra skills." ]
  },
  "Bubble Dome": {
  "self": [
  "Invulnerable." ]
  },
  "Bubble Prision": {
  "enemy": [
  "Takes 5 affliction damage each turn (can't be removed).",
  "Their first new harmful skill makes 'Soap Bubble' cost 1 random chakra." ]
  }
 },
  "/chars/karatachi-yagura": {
  "Bloodshed": {
  "enemy": [
  "If they don't use a new skill, their skills' cooldowns are 1 longer for 1 turn.",
  "If they do, 'Isobu: Tailed Beast Bomb' heals 5 more health permanently." ],
  "self": [
  "Ignores stuns ('Isobu Transformation')." ]
  },
  "Isobu Transformation": {
  "self": [
  "Ignores stuns for 1 turn each time he uses a new skill.",
  "'Bloodshed' costs 1 random chakra.",
  "Can't be removed." ]
  },
  "Isobu: Chakra Skin": {
  "self": [
  "Invulnerable." ]
  },
  "Isobu: Tailed Beast Bomb": {
  "self": [
  "Ignores stuns ('Isobu Transformation')." ]
  }
 },
  "/chars/guren-(s)": {
  "Crystal Dragon": {
  "enemy": [
  "Their skills are stunned.",
  "Next turn, takes 10 more damage from 'Crystal Barrage'." ]
  },
  "Crystal Prison": {
  "enemy": [
  "Invulnerable to helpful skills.",
  "'Crystal Break' can target them." ],
  "self": [
  "'Crystal Prison' is replaced by 'Crystal Break'." ]
  },
  "Crystal Clone": {
  "self": [
  "Counters the first harmful skill used on her; that enemy takes 20 piercing damage." ]
  },
  "Crystal Formation: Arrow of Light": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/deidara-(s)": {
  "Clay Molds": {
  "self": [
  "Destructible defense.",
  "Turn 1: C2. Turn 2: C3. Turn 3: C4 (then restarts and gains 1 random chakra).",
  "'C3 - Giant Doll' and 'C2 - Clay Centipede' can be used." ]
  },
  "C3 - Giant Doll": {
  "enemy": [
  "Harmful skills are stunned." ]
  },
  "C2 - Clay Centipede": {
  "enemy": [
  "Takes 10 damage each turn.",
  "Their chakra-draining effects don't work." ],
  "self": [
  "Invulnerable to non-mental skills (during C3)." ]
  },
  "Aerial Retreat": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/true-art-deidara-(s)": {
  "Clay Dolls": {
  "self": [
  "Destructible defense.",
  "Hits a random enemy for 10 damage each turn while the defense lasts." ],
  "enemy": [
  "Takes 5 more non-affliction damage from Deidara's other skills." ]
  },
  "C2: Dragon": {
  "self": [
  "20 destructible defense.",
  "'C2: Dragon' is replaced by 'Dragon Missile'." ],
  "enemy": [
  "Takes 10 piercing damage if they use a new harmful skill." ]
  },
  "C4: Karura": {
  "enemy": [
  "Takes affliction damage each turn, doubling each turn (starts at 3)." ]
  },
  "C4: Trap": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hiruko-sasori-(s)": {
  "Poisonous Tail Stab": {
  "enemy": [
  "Venom Stack: takes 5 affliction damage each turn for 2 turns, starting next turn." ]
  },
  "Sand Clone Trap": {
  "self": [
  "Counters the first harmful skill used on Sasori or an ally; that enemy takes 10 affliction damage and gains a Venom Stack." ],
  "ally": [
  "Counters the first harmful skill used on them; that enemy takes 10 affliction damage and gains a Venom Stack." ]
  },
  "Puppet Reveal": {
  "self": [
  "At 50 health or less: gains 20 destructible defense for 3 turns and 'Sand Clone Trap' and 'Puppet Reveal' are replaced." ]
  },
  "Tail Deflection": {
  "self": [
  "Invulnerable." ]
  },
  "Eight Waves of Needles": {
  "enemy": [
  "Needle Marks: each time they take damage from Sasori's team, 1 mark is used for 10 affliction damage." ]
  },
  "Prosthetic Arm Senbon": {
  "self": [
  "Invulnerable." ]
  },
  "Poison Stack": {
  "enemy": [
  "Venom Stack: takes 5 affliction damage each turn for 2 turns, starting next turn." ]
  }
 },
  "/chars/kisame-body-double-(s)": {
  "Five Man-Eating Sharks": {
  "enemy": [
  "Takes 25 damage each turn.",
  "Deals 10 less non-affliction damage." ]
  },
  "Water Prison Technique": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Invulnerable to helpful skills." ]
  },
  "Explosive Water Shock Wave": {
  "self": [
  "Loses 1 less chakra from removal and stealing.",
  "'Five Man-Eating Sharks' costs 1 less random chakra.",
  "'Water Prison Technique' costs 1 random chakra." ],
  "ally": [
  "Loses 1 less chakra from removal and stealing." ],
  "enemy": [
  "New skills they use have their cooldown increased by 1." ]
  },
  "Kisame Water Clone": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/itachi-body-double-(s)": {
  "Finger Genjutsu": {
  "enemy": [
  "If they use a skill on Itachi's team, it is countered, they take 10 damage and Itachi gains 1 genjutsu chakra." ]
  },
  "Genjutsu Reversal": {
  "self": [
  "The first harmful skill used on him each turn is reflected back." ]
  },
  "Goukakyuu no Jutsu": {
  "enemy": [
  "Takes 10 affliction damage next turn." ]
  },
  "Illusionary Raven Bunshin": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/sasori-of-the-red-sand-(s)": {
  "Thousand Hands": {
  "enemy": [
  "Gains 5 Barrier each turn. Barrier absorbs their outgoing non-affliction damage.",
  "Their skills' cooldowns are 1 turn longer while they have this Barrier." ],
  "self": [
  "'Thousand Hands' becomes 'Poison Gas Trap'." ]
  },
  "Chakra Overload": {
  "self": [
  "20 extra stacks of Iron Sand.",
  "Iron Sand can go above 30 stacks." ]
  },
  "Iron Sand Block": {
  "enemy": [
  "Permanent Barrier. Barrier absorbs their outgoing non-affliction damage." ]
  },
  "Poison Gas Trap": {
  "enemy": [
  "Barrier. Barrier absorbs their outgoing non-affliction damage.",
  "Takes affliction damage each turn equal to their Barrier from Sasori.",
  "Their cooldowns are paralyzed each turn." ]
  },
  "Iron Sand World Method": {
  "enemy": [
  "Gains 10 Barrier each turn. Barrier absorbs their outgoing non-affliction damage.",
  "Takes piercing damage each turn equal to their Barrier from Sasori plus his Iron Sand stacks." ]
  },
  "Passive: Iron Sand": {
  "self": [
  "Gains 1 stack of Iron Sand each turn (30 at most).",
  "1 point of unpierceable damage reduction per stack (30 at most)." ]
  }
 },
  "/chars/true-form-sasori": {
  "Flamethrower Jets": {
  "enemy": [
  "The first stun used on them lasts 1 more turn." ]
  },
  "Poison-Drenched Wire": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "Other affliction damage shortens this by 1 turn and deals 5 more affliction damage.",
  "Stunned for 1 turn when this ends." ]
  },
  "Red Secret Technique: Dance of 100 Puppets": {
  "self": [
  "Loses 25 destructible defense each turn while a random enemy takes 15 physical and 10 affliction damage.",
  "Ends if the destructible defense is destroyed. Core Shift can't be used." ]
  }
 },
  "/chars/hidan-(s)": {
  "Bloodletting": {
  "enemy": [
  "Bleeding: takes 10 affliction damage.",
  "'Blood Curse Ritual' can target them." ],
  "self": [
  "Bleeding: takes 10 affliction damage." ]
  },
  "Self-Mutilate": {
  "self": [
  "Non-mental skills are stunned." ],
  "enemy": [
  "Non-mental skills are stunned." ]
  },
  "Blood Curse Ritual": {
  "enemy": [
  "Damage, healing, stuns and other effects they receive are also received by Hidan, and his by them." ],
  "self": [
  "Damage, healing, stuns and other effects he receives are also received by the cursed enemy, and theirs by him.",
  "Damage he deals to himself heals him instead.",
  "'Blood Symbol' is replaced by 'Jashin's Sacrifice'." ]
  },
  "Passive: Gift of Immortality": {
  "self": [
  "The next time a skill would kill him, a stack is used and he stays at 1 health." ]
  }
 },
  "/chars/kakuzu-(s)": {
  "Fuuton Atsugai": {
  "enemy": [
  "Their non-affliction skills are stunned." ],
  "self": [
  "'Fuuton Atsugai' is replaced by 'Katon Zukokku'." ]
  },
  "Raiton Gian": {
  "enemy": [
  "Their skills cost 1 more random chakra." ],
  "self": [
  "'Raiton Gian' is replaced by 'Inferno Gust'." ]
  },
  "Iron Skin Technique": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/monster-form-kakuzu-(s)": {
  "Monster Unleashed": {
  "enemy": [
  "Their new harmful skills can only target Kakuzu." ],
  "self": [
  "Destructible defense." ]
  },
  "Fire and Air Masks": {
  "self": [
  "Enemies who use a new harmful skill on Kakuzu are hit by a mask (15 affliction or 20 piercing, alternating).",
  "Each other skill he uses also sends a mask at a random enemy." ]
  },
  "Threads Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hoshigaki-kisame-(s)": {
  "1000 Hungry Sharks": {
  "self": [
  "5 unpierceable damage reduction.",
  "Enemies who use a new harmful skill on Kisame, or lose chakra, take 10 piercing damage.",
  "'Thousand Hungry Sharks' is replaced by 'Samehada Ravage'." ]
  },
  "Shark Bomb": {
  "enemy": [
  "Each time they use a new harmful skill, they take 20 damage and lose 1 taijutsu or genjutsu chakra." ]
  },
  "Super Shark Bomb": {
  "self": [
  "Ignores enemy non-physical skills." ]
  },
  "Samehada Heal": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/samehada-fusion-kisame-(s)": {
  "Predatory Bite": {
  "enemy": [
  "Marked by 'Passive: Samehada Fusion'." ]
  },
  "Shark Spines": {
  "enemy": [
  "Their chakra drain and removal skills are stunned." ]
  },
  "Super Explosive Water Shockwave": {
  "enemy": [
  "Their harmful skills are delayed by 1 turn (2 if marked)." ],
  "self": [
  "'Super Explosive Water Shockwave' is replaced by 'Predator Hunting'." ]
  },
  "Whirlwind Spin": {
  "self": [
  "35% unpierceable damage reduction." ],
  "enemy": [
  "Has Kisame's harmful effects." ]
  },
  "Passive: Samehada Fusion": {
  "enemy": [
  "Marked: Kisame steals 5 health when they use a new harmful skill on him or he targets them.",
  "Predatory Bite and Shark Spines are stronger on them." ]
  },
  "Predator Hunting": {
  "enemy": [
  "Loses 15 health to Kisame each turn.",
  "Marked by 'Passive: Samehada Fusion'." ],
  "self": [
  "Ignores enemy stuns." ]
  }
 },
  "/chars/uchiha-itachi-(s)": {
  "Amaterasu Field": {
  "self": [
  "Enemies who use a new skill on Itachi's team take 5 affliction damage each turn permanently.",
  "Replaced by 'Mangekyou Overexertion'." ],
  "ally": [
  "Enemies who use a new skill on them take 5 affliction damage each turn permanently." ],
  "enemy": [
  "Takes 5 affliction damage each turn." ]
  },
  "Crow Genjutsu": {
  "enemy": [
  "If they use a new harmful skill, it is countered and their skills cost 1 more random chakra until they use a new skill." ],
  "self": [
  "Replaced by 'Mangekyou Overexertion'." ]
  },
  "Mastered Mangekyou Sharingan": {
  "enemy": [
  "Their first new skill is reflected to a random different enemy." ],
  "self": [
  "Replaced by 'Mangekyou Overexertion'." ]
  },
  "Clone Genjutsu": {
  "self": [
  "Invulnerable." ]
  },
  "Mangekyou Overexertion": {
  "enemy": [
  "Takes 5 more damage from 'Amaterasu Field' permanently." ]
  }
 },
  "/chars/susanoo-itachi-(s)": {
  "Susanoo Activation": {
  "self": [
  "Gains 5 destructible defense each turn (stacks).",
  "His other skills can be used." ]
  },
  "Yata Mirror": {
  "self": [
  "Ignores harmful effects.",
  "Enemies who use a new skill on him pay 1 more random chakra for 1 turn." ],
  "enemy": [
  "Their skills cost 1 more random chakra." ]
  },
  "Susanoo Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/yahiko-(s)": {
  "Wild Rip Wave": {
  "self": [
  "Heals 5 health.",
  "Ignores affliction damage." ],
  "ally": [
  "Heals 5 health.",
  "Ignores affliction damage." ]
  },
  "Water Pillar": {
  "ally": [
  "The first harmful skill used on them is reflected to Yahiko; then they heal 20 and gain 15 destructible defense.",
  "Ends if Yahiko dies." ]
  },
  "Final Command": {
  "ally": [
  "Deals 15 more damage.",
  "Ignores stuns.",
  "Gains 1 random chakra each turn." ]
  },
  "Squad Leader": {
  "self": [
  "New harmful skills used on his allies are reflected to him.",
  "15 unpierceable damage reduction.",
  "Immune to affliction damage." ],
  "ally": [
  "New harmful skills used on them are redirected to Yahiko." ]
  }
 },
  "/chars/nagato-(s)": {
  "Demonic Statue Summoning": {
  "self": [
  "Destructible defense." ],
  "enemy": [
  "Next turn, takes 10 more damage from 'Etheral Dragon'." ]
  },
  "Etheral Dragon": {
  "enemy": [
  "Their physical and mental skills are stunned." ]
  },
  "Samsara of Heavenly Life": {
  "ally": [
  "Invulnerable (revived)." ]
  },
  "Bansho Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/konan-(s)": {
  "Origami Blanket": {
  "enemy": [
  "Takes 15 damage each turn.",
  "Their harmful skills are stunned.",
  "Invulnerable to helpful skills." ]
  },
  "Dance Of The Shikigami": {
  "self": [
  "Invulnerable." ]
  },
  "Onmyoji Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/animal-path-pein-(s)": {
  "Cerberus Hydra": {
  "enemy": [
  "Takes 15 piercing damage if they use a skill." ]
  },
  "Drill Bird": {
  "enemy": [
  "Takes 20 damage each turn." ],
  "self": [
  "Next turn, 'Cerberus Hydra' costs 1 ninjutsu and 1 random chakra." ]
  },
  "Invisible Chameleon": {
  "self": [
  "Ignores stuns.",
  "50% damage reduction." ],
  "ally": [
  "Ignores stuns.",
  "50% damage reduction." ]
  },
  "Panda Defense": {
  "self": [
  "Invulnerable." ],
  "ally": [
  "Invulnerable." ]
  }
 },
  "/chars/female-animal-path-pein-(s)": {
  "Animal Path Summoning": {
  "self": [
  "Destructible defense." ],
  "enemy": [
  "Their non-mental skills are stunned ('Stampeding Rhino')." ]
  },
  "Rampaging Buffalo": {
  "enemy": [
  "Takes 10 damage each turn.",
  "Takes 10 more if they don't use a new skill." ]
  },
  "Venomous Centipede": {
  "self": [
  "15 destructible defense; whoever destroys it takes 5 affliction damage for 3 turns." ],
  "ally": [
  "15 destructible defense; whoever destroys it takes 5 affliction damage for 3 turns." ],
  "enemy": [
  "Takes 5 affliction damage each turn." ]
  },
  "Giant Crab": {
  "self": [
  "Invulnerable to non-affliction skills." ],
  "ally": [
  "Invulnerable to non-affliction skills." ]
  },
  "Stampeding Rhino": {
  "enemy": [
  "Takes 20 damage and their non-mental skills are stunned (a random enemy each turn)." ]
  }
 },
  "/chars/asura-path-pein-(s)": {
  "Chakra Burst": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 20 damage." ],
  "self": [
  "Enemies who use a new skill on him take 10 damage." ]
  },
  "Cluster Bombs": {
  "enemy": [
  "Takes 10 piercing damage if they use a new harmful physical or chakra skill." ]
  },
  "Heat Seeker": {
  "enemy": [
  "Takes 25 piercing damage when this ends (stacks)." ]
  },
  "Rinnegan Evasion": {
  "self": [
  "Invulnerable." ]
  },
  "Crown Shockwave": {
  "enemy": [
  "Takes 5 affliction damage next turn." ]
  }
 },
  "/chars/human-path-pein-(s)": {
  "Mind Invasion": {
  "enemy": [
  "Their harmful skills are stunned.",
  "'Soul Steal' can target them." ],
  "self": [
  "'Mind Invasion' becomes 'Soul Steal'." ]
  },
  "Brain Plunder": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Their invisible skills are revealed.",
  "If Human Path uses a new harmful skill next turn, their helpful skills are stunned for 1 turn.",
  "'Soul Steal' can target them." ]
  },
  "Rinnegan Awareness": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/preta-path-pein-(s)": {
    "Rinnegan Absorption": {
      "enemy": ["Their skills cost 1 extra ninjutsu chakra."]
    },
    "Chakra Pin": {
      "enemy": ["Their skills cost 1 extra bloodline chakra."]
    }
  },
  "/chars/naraka-path-pein-(s)": {
  "Outer Path": {
  "enemy": [
  "Takes 10 affliction damage each turn.",
  "'Judgement' can target them." ]
  },
  "Judgement": {
  "enemy": [
  "Can't be healed." ]
  },
  "Chakra Rod Deflection": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/deva-path-pein-(s)": {
  "Chakra Rod": {
  "enemy": [
  "When they use a new skill, they take 15 piercing damage and lose 1 bloodline or ninjutsu chakra (stacks)." ]
  },
  "Violent Water Wave": {
  "enemy": [
  "Harmful non-mental skills cost 1 more random chakra." ],
  "self": [
  "15 damage reduction.",
  "'Violent Water Wave' becomes 'Chibaku Tensei'." ]
  },
  "Universal Pull": {
  "enemy": [
  "If they use a new harmful skill, it is countered, they take 20 damage and deal 10 less non-affliction damage for 1 turn." ],
  "self": [
  "'Universal Pull' becomes 'Shinra Tensei'." ]
  },
  "Rinnegan Pressure": {
  "self": [
  "Invulnerable." ]
  },
  "Shinra Tensei": {
  "self": [
  "Invulnerable." ]
  },
  "Chibaku Tensei": {
  "enemy": [
  "Deals 5 less damage." ]
  }
 },
  "/chars/zetsu-(s)": {
  "Spore Technique": {
  "ally": [
  "Destructible defense.",
  "Ignores harmful non-damage effects until it's destroyed.",
  "Gains 1 random chakra when it's destroyed." ],
  "self": [
  "Destructible defense.",
  "Ignores harmful non-damage effects until it's destroyed.",
  "Gains 1 random chakra when it's destroyed." ]
  },
  "Wood Release Roots": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Parasite Clone Trap": {
  "enemy": [
  "Deals 10 less non-affliction damage.",
  "Their next new harmful skill is copied by Zetsu (then this ends)." ]
  },
  "Zetsu Split": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/white-zetsu-(s)": {
  "White Zetsu Host": {
  "self": [
  "Can't become invulnerable.",
  "Gains 3 clone stacks each turn (each skill uses 6).",
  "3 stacks: 15 damage reduction. 6: 15 destructible defense. 9: ignores affliction damage.",
  "After being stunned: 15 unpierceable damage reduction next turn." ]
  },
  "Mass Reproduction": {
  "enemy": [
  "Takes 10 damage (a random enemy each turn)." ],
  "ally": [
  "10 damage reduction (a random ally each turn)." ],
  "self": [
  "'Mass Reproduction' becomes 'Parasitic Grab'." ]
  },
  "White Assimilation: Poison Mist": {
  "enemy": [
  "Invulnerable to skills from their own team.",
  "Takes 5 more damage from White Zetsu's skills." ]
  },
  "Parasitic Grab": {
  "enemy": [
  "Can only target White Zetsu.",
  "Takes 50% more damage from White Zetsu's skills." ]
  }
 },
  "/chars/masked-man": {
  "Strange Jutsu": {
  "enemy": [
  "Can only be affected by Masked Man (and only affect him).",
  "Takes 15 damage each turn." ],
  "self": [
  "Can only be affected by the isolated enemy (and only affect them)." ]
  },
  "Chain Assault": {
  "enemy": [
  "Deals 10 less non-affliction damage." ]
  },
  "Summoning: Kyuubi": {
  "self": [
  "40 destructible defense.",
  "'Summoning: Kyuubi' is replaced by 'Summoned Kyuubi: Bijuudama'." ]
  },
  "Masked Man Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/goofy-tobi-(s)": {
  "Body Slip": {
  "self": [
  "The first new harmful enemy skill used on Tobi is reflected onto the chosen enemy." ]
  },
  "Frilled-Neck Lizard": {
  "enemy": [
  "Harmful skills cost 1 more chakra of the chosen color." ]
  },
  "Underground Hiding": {
  "self": [
  "Ignores physical and chakra damage.",
  "'Underground Hiding' becomes 'Wack-a-Mole'." ]
  },
  "Explosive Land Mines": {
  "enemy": [
  "When they use a new skill, they lose a stack and take 5 piercing damage." ]
  },
  "Wack-a-Mole": {
  "enemy": [
  "Stunned.",
  "Takes 5 more damage from everything." ],
  "self": [
  "Underground Hiding: ignores physical and chakra damage." ]
  }
 },
  "/chars/tobi-(s)": {
  "Kamui": {
  "ally": [
  "Invulnerable." ],
  "self": [
  "Invulnerable to the targeted enemy." ]
  },
  "Kamui Snare": {
  "enemy": [
  "Invulnerable to helpful skills.",
  "Their next harmful skill is silenced." ]
  },
  "Tobi Sharingan": {
  "self": [
  "10 unpierceable damage reduction.",
  "'Kamui' deals 15 more damage and cleanses allies.",
  "His current health is stored for 'Hidden Izanagi'." ]
  },
  "Uchiha Perception": {
  "self": [
  "Invulnerable." ]
  },
  "Hidden Izanagi": {
  "self": [
  "When this ends, his health returns to the value stored by 'Tobi Sharingan' (even if he died)." ]
  }
 },
  "/chars/shinobi-war-tobi-(s)": {
  "Demonic Chakra Chains": {
  "enemy": [
  "If they use a new skill, 1 bloodline chakra is stored for 'Demonic Statue of the Outer Path'." ],
  "self": [
  "Next turn, 'Demonic Statue of the Outer Path' also chains all enemies and makes Tobi invulnerable." ]
  },
  "Six Paths Connection": {
  "ally": [
  "Deals 5 more non-affliction damage.",
  "Becomes invulnerable for 1 turn when Tobi uses an invulnerability skill (and vice versa).",
  "Ends if Tobi dies." ],
  "self": [
  "Linked to an ally: when either uses an invulnerability skill, both become invulnerable for 1 turn.",
  "Ends if Tobi dies." ]
  },
  "Kamui: Intangibility": {
  "self": [
  "Ignores all damage every other turn." ]
  },
  "Demonic Statue of the Outer Path": {
  "self": [
  "Invulnerable (shared through 'Six Paths Connection')." ],
  "ally": [
  "Invulnerable (shared through 'Six Paths Connection')." ]
  }
 },
  "/chars/uchiha-obito-(s)": {
  "Kamui Transport": {
  "enemy": [
  "Invulnerable to all skills except Obito's." ]
  },
  "Uchiha Style Barrier": {
  "self": [
  "After a new harmful skill is used on them: invulnerable for 1 turn and the attacker takes 20 affliction damage (once)." ],
  "ally": [
  "After a new harmful skill is used on them: invulnerable for 1 turn and the attacker takes 20 affliction damage (once)." ]
  }
 },
  "/chars/ten-tailed-obito-(s)": {
  "Truth-Seeking Rod": {
  "enemy": [
  "Their maximum health is capped at their current health." ]
  },
  "Six Red Yang Formation": {
  "self": [
  "25 destructible defense.",
  "'Six Red Yang Formation' is replaced by 'Flower Tailed Beast Bombs'." ],
  "ally": [
  "25 destructible defense." ],
  "enemy": [
  "Barrier: absorbs the non-affliction damage they deal." ]
  },
  "Sword of Nunoboku": {
  "self": [
  "Destructible defense.",
  "'Truth-Seeking Rod' costs up to 3 less random chakra (stacks)." ]
  },
  "Truth-Seeking Shield": {
  "self": [
  "Ignores all enemy skills." ]
  },
  "Divine Flower": {
  "self": [
  "At the start of his 8th turn: heals to full and gains 5 random chakra (once)." ]
  }
 },
  "/chars/rehabilitated-obito-(s)": {
  "Left-Eye Kamui": {
  "enemy": [
  "Their last used skill is replaced by Space-Time Rift (or their Rift moves 1 turn closer)." ]
  },
  "Right-Eye Kamui": {
  "self": [
  "Counters the first new harmful skill used on them; that skill becomes Space-Time Rift." ],
  "ally": [
  "Counters the first new harmful skill used on them; that skill becomes Space-Time Rift." ]
  },
  "Abandoned and Forgotten": {
  "enemy": [
  "Banished: treated as dead." ]
  },
  "Kamui Save": {
  "self": [
  "Nullifies the next new harmful enemy skill used on them.",
  "Each use in a row costs 1 more random chakra." ],
  "ally": [
  "Ignores the first new enemy skill used on them." ]
  },
  "Passive: Mangekyo Overexertion": {
  "self": [
  "'Left-Eye Kamui' costs 1 more random chakra, deals 10 more damage and Obito takes 5 more affliction damage when using it." ]
  },
  "Space-Time Rift": {
  "enemy": [
  "One skill is replaced by Space-Time Rift; using the Rift gives it back.",
  "It costs 1 more random chakra each turn it's unused.",
  "After 3 unused turns, the skill is lost permanently." ]
  }
 },
  "/chars/konan-of-the-rain-(s)": {
  "Paper Chakram": {
  "self": [
  "Konan's skills cost 1 less random chakra." ]
  },
  "Paper Ocean: Chasm Trap": {
  "enemy": [
  "Their non-affliction damage is capped at 25 (Konan gains 1 random chakra each time it caps them).",
  "'Paper Ocean: Explosive Papers Detonate' can hit them." ],
  "self": [
  "'Paper Ocean: Chasm Trap' is replaced by 'Paper Ocean: Explosive Papers Detonate'." ]
  },
  "Explosive Papers Barrage": {
  "enemy": [
  "Their skills are stunned.",
  "Takes 15 damage each turn." ]
  },
  "The Bridge to the Peace": {
  "self": [
  "Invulnerable." ]
  },
  "Paper Ocean: Explosive Papers Detonate": {
  "enemy": [
  "Their skills are stunned." ]
  }
 },
  "/chars/shinobi-alliance-naruto-(s)": {
  "Rasengan Riot": {
  "self": [
  "'Rasengan Riot' is replaced by 'Planetary Rasengan'." ]
  },
  "Rasenkyugan": {
  "enemy": [
  "Takes 15 piercing damage." ],
  "self": [
  "'Rasenkyugan' is replaced by 'Mini-Bijuudama'." ]
  },
  "Summoning: Mayhem": {
  "self": [
  "Counters the first harmful skill used on Naruto; that enemy takes 15 more damage from him.",
  "'Summoning: Mayhem' is replaced by 'Mini-Rasenshuriken'." ],
  "enemy": [
  "Takes 15 more damage from Naruto." ]
  },
  "Supersonic Speed": {
  "self": [
  "Invulnerable." ]
  },
  "Planetary Rasengan": {
  "self": [
  "Deals 10 more damage.",
  "Can't be killed." ]
  },
  "Mini-Bijuudama": {
  "enemy": [
  "Deals 10 less non-affliction damage.",
  "Their skills cost 1 more random chakra." ]
  }
 },
  "/chars/shinobi-alliance-sakura-(s)": {
  "Strength of a Hundred Seal": {
  "self": [
  "Seals left: each skill (except her invulnerability) uses one.",
  "'Empowered Devasting Punch' deals 35 to the target and 15 to the rest.",
  "'Superior Healing' costs 1 random and has no cooldown.",
  "Can use it again for free to heal 25 and remove harmful effects." ]
  },
  "Summoning: Katsuyu": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-sai-(s)": {
  "Tiger Vision Staring Bullet": {
  "enemy": [
  "Their harmful skills are stunned.",
  "Takes 25 damage each turn.",
  "If they use a new skill, this ends and Sai gains 1 genjutsu chakra.",
  "Ends if Sai dies." ]
  },
  "Great Beast Painting: Kamikaze Birds": {
  "enemy": [
  "Takes 10 piercing damage each turn.",
  "Takes 5 more damage from non-affliction skills.",
  "If they use a new skill, they take 20 piercing damage and this ends.",
  "Ends if Sai dies." ]
  },
  "Great Beast Painting: Ink Warriors": {
  "self": [
  "20 destructible defense; if it's destroyed, 'Tiger Vision Staring Bullet' costs 1 random chakra for 1 turn." ],
  "ally": [
  "20 destructible defense; if it's destroyed, 'Great Beast Painting: Kamikaze Birds' costs nothing for 1 turn." ]
  },
  "Sai Kunai Parry": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-kakashi-(s)": {
  "Kubikiribouchou: Heavy Attack": {
  "self": [
  "Next turn, 'Lightning-Infused Kunai' costs 1 ninjutsu and 1 random chakra." ]
  },
  "Lightning-Infused Kunai": {
  "self": [
  "'Lightning-Infused Kunai' has no cooldown, costs 2 random chakra and deals 10 more damage." ]
  },
  "Lightning Transmission Cable": {
  "self": [
  "15 damage reduction.",
  "Enemies who use a new non-mental skill on him take 10 piercing damage." ],
  "enemy": [
  "If they use a new harmful damage skill, Kakashi's other skills steal 5 more health from them permanently (stacks)." ]
  },
  "Earth Release: Earth-Style Wall": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-shikamaru-(s)": {
  "Continuous Shadow Sewing": {
  "enemy": [
  "Their non-chakra skills are stunned.",
  "Takes 15 more piercing damage if they don't use a new skill." ],
  "ally": [
  "Invulnerable to damage skills ('Ally Shadow Control')." ]
  },
  "Tatical Range Increase": {
  "self": [
  "Ignores all damage.",
  "'Continuous Shadow Sewing' deals 15 more damage.",
  "'Tatical Range Increase' becomes 'Tatical Shadow Bind'." ],
  "enemy": [
  "If they use a new skill, 'Tatical Shadow Bind' can hit them." ],
  "ally": [
  "Invulnerable to damage skills ('Ally Shadow Control')." ]
  },
  "Ally Shadow Control": {
  "ally": [
  "Their skills' cooldowns are 1 shorter.",
  "Becomes invulnerable to damage skills for 1 turn when Shikamaru uses a new skill." ],
  "self": [
  "When Shikamaru uses a new skill, the linked ally becomes invulnerable to damage skills for 1 turn." ]
  },
  "Hide and Thinking": {
  "self": [
  "Invulnerable." ]
  },
  "Tatical Shadow Bind": {
  "enemy": [
  "Their physical and chakra skills are stunned." ],
  "ally": [
  "Invulnerable to damage skills ('Ally Shadow Control')." ]
  }
 },
  "/chars/shinobi-alliance-chouji-(s)": {
  "Butterfly Bullet Bombing": {
  "self": [
  "Ignores harmful effects other than chakra cost changes.",
  "His skills cost 2 more random chakra." ]
  },
  "Human Bullet Tank": {
  "enemy": [
  "Takes 15 damage each turn." ],
  "self": [
  "Counters new physical and chakra skills used on him.",
  "His skills cost 1 more random chakra each turn." ]
  },
  "Butterfly Control": {
  "self": [
  "His skills cost 1 less random chakra each turn.",
  "'Butterfly Control' is replaced by 'Super-Punch'." ]
  },
  "Butterfly Block": {
  "self": [
  "Invulnerable." ]
  },
  "Super-Punch": {
  "self": [
  "His skills cost 2 more random chakra." ]
  }
 },
  "/chars/shinobi-alliance-ino-(s)": {
  "Mind Body Switch Interference": {
  "enemy": [
  "Takes 15 piercing damage next turn.",
  "If they use a new harmful skill, it is countered and Ino gets it (random chakra cost)." ]
  },
  "Enhanced Proxy Surveillance": {
  "enemy": [
  "Their damage reduction and destructible defense effects are 15 weaker (percentage reduction 50% weaker)." ]
  },
  "Mind Clone Switch": {
  "ally": [
  "Ignores harmful effects other than damage and chakra cost changes.",
  "Ends if Ino dies." ]
  },
  "Ino Dodge": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-shino-(s)": {
  "Insect Assault": {
  "enemy": [
  "Takes 10 affliction damage each turn." ],
  "self": [
  "Heals 10 health each turn." ],
  "ally": [
  "Heals 10 health each turn." ]
  },
  "Insect Coffin": {
  "enemy": [
  "Takes 15 affliction damage each turn.",
  "Can't reduce damage or become invulnerable.",
  "Shino's team heals 15 health when they use a damaging skill or new action on them." ]
  },
  "Bug Barrier": {
  "self": [
  "Destructible defense.",
  "Heals 5 health each turn.",
  "Ends if Shino dies." ],
  "ally": [
  "Destructible defense.",
  "Heals 5 health each turn." ]
  },
  "Hidden Insects": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-hinata-(s)": {
  "Sixty-Four Palms": {
  "enemy": [
  "Their chakra skills are stunned (non-mental skills while improved)." ]
  },
  "Gentle Step Twin Lion Fists": {
  "self": [
  "'Gentle Step Twin Lion Fists' is replaced by 'Chakra Lion Attack'." ]
  },
  "Byakugan: Enhanced Vision": {
  "self": [
  "Her non-damage effects can't be ignored.",
  "Her skills are improved.",
  "Reveals invisible enemy skills." ]
  },
  "Byakugan: Focus": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-kiba-(s)": {
  "Tornado Fang": {
  "enemy": [
  "Deals 10 less non-affliction damage." ]
  },
  "Three Headed Wolf": {
  "enemy": [
  "Takes 5 piercing damage if they use a new harmful skill, and then takes 5 more damage from physical skills permanently." ],
  "self": [
  "'Tornado Fang' deals 10 more damage.",
  "'Three Headed Wolf' is replaced by 'Tail Rotating Fang'.",
  "Ends if Kiba dies." ]
  },
  "Man Animal Tatics": {
  "self": [
  "Deals 5 more non-affliction damage.",
  "Skills cost 1 less random chakra for 1 turn after a new enemy harmful skill is used on him." ],
  "ally": [
  "Deals 5 more non-affliction damage.",
  "Skills cost 1 less random chakra for 1 turn after a new enemy harmful skill is used on them." ]
  },
  "Kiba Block": {
  "self": [
  "Invulnerable." ]
  },
  "Tail Rotating Fang": {
  "self": [
  "Invulnerable.",
  "Deals 5 less non-affliction damage." ],
  "enemy": [
  "Deals 5 less non-affliction damage." ]
  }
 },
  "/chars/shinobi-alliance-tenten-(s)": {
  "Bashousen: Coil of Fire": {
  "enemy": [
  "Takes 5 affliction damage each turn." ]
  },
  "Bashousen: Coil of Wind": {
  "self": [
  "Non-mental skills used on her team are reflected." ],
  "ally": [
  "Non-mental skills used on them are reflected." ]
  },
  "Bashousen: Strike": {
  "self": [
  "Destructible defense.",
  "Reflects non-mental skills (after 'Bashousen: Coil of Wind')." ],
  "ally": [
  "Destructible defense.",
  "Reflects non-mental skills (after 'Bashousen: Coil of Wind')." ],
  "enemy": [
  "Takes 5 affliction damage each turn (after 'Bashousen: Coil of Fire')." ]
  },
  "Reflective Paper Bombs": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-lee-(s)": {
  "Konoha Rising Wind": {
  "enemy": [
  "Deals 15 less non-affliction damage." ]
  },
  "Konoha Great Whirlwind": {
  "self": [
  "10 damage reduction.",
  "Next turn, 'Konoha Great Whirlwind' deals 10 more damage and gives 10 more reduction." ]
  },
  "Lee Heavy Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-neji-(s)": {
  "Heavenly Palm Rotation": {
  "self": [
  "Invulnerable." ]
  },
  "Gentle Fist Art: One Blow Body": {
  "self": [
  "Neji's skills cost 1 less random chakra." ]
  },
  "Eight Trigrams: Vanishing Step": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: The Price of Perseverance": {
  "self": [
  "Each new skill makes all his cooldowns 1 longer (stacks).",
  "After 6 skills: 'Heavenly Palm Rotation' and 'Airborne Palm Crush' are silenced for good.",
  "After 6 skills: 'Eight Trigrams: Vanishing Step' becomes 'A Fate of His Own'." ]
  },
  "A Fate of His Own": {
  "ally": [
  "Every harmful skill used on them is reflected to Neji." ]
  }
 },
  "/chars/shinobi-alliance-gaara-(s)": {
  "Sand Binding Prison": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Desert Layered Imperial Funeral Seal": {
  "enemy": [
  "Takes 5 piercing damage if they use a new harmful skill." ],
  "self": [
  "'Sand Binding Prison' deals 10 more damage." ]
  },
  "Mother's Absolute Defense": {
  "self": [
  "Destructible defense.",
  "Gains 5 destructible defense when targeted by a new harmful skill.",
  "'Sand Binding Prison' stuns for 1 more turn." ],
  "ally": [
  "Destructible defense.",
  "Gains 5 destructible defense when targeted by a new harmful skill." ]
  },
  "Sand Wall": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-temari-(s)": {
  "Third Moon Unleash": {
  "self": [
  "Temari's skills cost 1 less random chakra.",
  "Enemies who use a new skill on her take 5 more damage from her permanently." ],
  "enemy": [
  "Takes 5 more damage from Temari (stacks)." ]
  },
  "Temari Air Slash": {
  "self": [
  "Invulnerable to non-mental skills." ],
  "enemy": [
  "Their non-mental skills are stunned.",
  "Takes 15 damage next turn." ]
  },
  "Fan Heavy Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-kankuro-(s)": {
  "Kankuro: Puppet Mastery": {
  "self": [
  "Unpierceable damage reduction (starts at 25).",
  "Loses 5 each time a new harmful non-affliction damage skill targets him.",
  "Regains 5 at the start of each of his turns (up to 25)." ]
  },
  "Puppet Manipulation: Father and Mother": {
  "self": [
  "Destructible defense." ],
  "ally": [
  "Destructible defense." ]
  },
  "Kankuro Sealing Technique": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-bee-(s)": {
  "Sting Pierce": {
  "enemy": [
  "Marked: 'Samehada Monstruous Drain' can hit them; 'Fatal Sting' deals 15 more damage to them." ],
  "self": [
  "Nullifies the next harmful physical or chakra skill used on him." ]
  },
  "Hachibi Chakra Cloak": {
  "self": [
  "20 destructible defense.",
  "Heals 10 health each turn.",
  "When it's destroyed, his team deals 5 more non-affliction damage for 1 turn.",
  "'Hachibi Chakra Cloak' is replaced by 'Fatal Sting'." ],
  "ally": [
  "Deals 5 more non-affliction damage." ]
  },
  "Hachibi Cloak Version 1": {
  "self": [
  "15 unpierceable damage reduction.",
  "Ignores stun effects.",
  "The fourth skill becomes Version 1 Lariat." ]
  },
  "Fatal Sting": {
  "enemy": [
  "Their non-affliction damage is capped at 10." ]
  }
 },
  "/chars/shinobi-alliance-tsunade-(s)": {
  "Heavenly Spear Kick": {
  "enemy": [
  "Physical skills deal 15 less non-affliction damage." ]
  },
  "Enhanced Healing Palm": {
  "ally": [
  "Heals 10 health each turn." ],
  "self": [
  "Heals 10 health each turn." ]
  },
  "Tsunade: Strength of a Hundred Seal": {
  "self": [
  "Her next skill is empowered." ]
  },
  "Tsunade Protection": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/shinobi-alliance-mei-(s)": {
  "Water Dragon Bomb": {
  "enemy": [
  "Their skills are stunned (main target).",
  "Harmful skills cost 1 more random chakra (other enemies)." ]
  },
  "Acid Mud": {
  "enemy": [
  "Deals 5 less non-affliction damage until they use a new non-affliction damage skill.",
  "A new stun on them reapplies this.",
  "Ends if Mei dies." ]
  },
  "Silent Mist": {
  "enemy": [
  "If they use a new harmful skill, that skill's class is stunned for 1 turn." ]
  },
  "Mei Flee": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-pakura-(s)": {
  "Extremely Steaming Murder": {
  "enemy": [
   "Maximum health is permanently capped at the health they had left."
  ]
  },
  "Incinerate": {
   "self": [
    "Enemies who use a new non-mental skill on her take affliction damage equal to her current 'Orb Conjuration' (5 to 20)."
   ]
  },
  "Orb Conjuration (1)": {
   "self": [
    "1 orb: 'Incinerate' deals 5 more damage permanently.",
    "'Extremely Steaming Murder' kills at 10 health or less.",
    "The turn this orb is made, enemies who use a new non-mental skill on her take 5 affliction damage."
   ]
  },
  "Orb Conjuration (2)": {
   "self": [
    "2 orbs: 'Incinerate' deals 10 more damage permanently.",
    "'Extremely Steaming Murder' kills at 15 health or less.",
    "The turn this orb is made, enemies who use a new non-mental skill on her take 10 affliction damage."
   ]
  },
  "Orb Conjuration (3)": {
   "self": [
    "3 orbs: 'Incinerate' deals 15 more damage permanently.",
    "'Extremely Steaming Murder' kills at 20 health or less.",
    "The turn this orb is made, enemies who use a new non-mental skill on her take 15 affliction damage."
   ]
  },
  "Orb Conjuration (4)": {
   "self": [
    "4 orbs: 'Incinerate' deals 20 more damage permanently.",
    "'Extremely Steaming Murder' kills at 25 health or less.",
    "The turn this orb is made, enemies who use a new non-mental skill on her take 20 affliction damage."
   ]
  },
  "Great Steaming Explosive Blast": {
   "self": [
    "Enemies who use a new non-mental skill on her take 25 affliction damage."
   ]
  },
  "Block": {
   "self": [
    "Invulnerable."
   ]
  }
},
  "/chars/edo-tensei-chukichi-(s)": {
  "Frozen Veil": {
  "self": [
  "Invulnerable to a random class of skills each turn.",
  "Can use it again to become immortal for 1 turn." ]
  },
  "Chakra Tracing": {
  "enemy": [
  "Their skills cost 1 more random chakra.",
  "Their invisible skills are revealed." ]
  },
  "Swift Withdrawal": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-haku-(s)": {
  "Silent Piercing Murder": {
  "enemy": [
  "Takes 10 piercing damage next turn.",
  "Loses 1 bloodline or ninjutsu chakra." ]
  },
  "Cristal Ice Mirrors Execution": {
  "enemy": [
  "If they use a new harmful non-mental skill, it is reflected onto a random other enemy.",
  "If nothing is reflected, Haku steals 1 bloodline chakra from them." ]
  },
  "Low Temperature Enhancement": {
  "self": [
  "15 destructible defense.",
  "Deals 5 more damage.",
  "Gains 1 random chakra each turn." ]
  },
  "ET Haku Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-zabuza-(s)": {
  "Demon Shroud": {
  "enemy": [
  "Harmful skills cost 1 more random chakra.",
  "Takes 5 more damage from Zabuza's skills permanently (stacks)." ]
  },
  "Executioner Strike": {
  "enemy": [
  "Their skills' cooldowns are 1 longer." ]
  },
  "Executioner Blade Absorption": {
  "enemy": [
  "Harmful skills cost 1 more bloodline chakra." ]
  },
  "Demon Insight": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-mangetsu-(s)": {
  "Hydrification Technique": {
  "self": [
  "Ignores enemy skills of a random class (or none)." ],
  "enemy": [
  "Their non-mental skills are stunned (third Mist Sword)." ]
  },
  "Impure World Regeneration": {
  "self": [
  "Heals 2 health each turn per use (up to 5)." ]
  },
  "Mist Sword Summoning": {
  "self": [
  "'Hydrification Technique' gets a random sword effect each turn." ]
  },
  "Mangetsu Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-jinpachi-(s)": {
  "Explosive Tag Primer": {
  "self": [
  "Destructible defense.",
  "Next 'Silent Explosion' deals 15 more piercing damage.",
  "The enemy who destroys it takes 15 piercing damage." ]
  },
  "Silent Explosion": {
  "enemy": [
  "Deals 5 less non-affliction damage." ]
  },
  "Shibuki Explosion Chain": {
  "self": [
  "Destructible defense.",
  "Next 'Silent Explosion' adds 10 affliction damage each turn permanently.",
  "The enemy who destroys it takes 10 affliction damage each turn permanently." ]
  },
  "Shibuki Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-jinin-(s)": {
  "Silent Killing Axe": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "'Axe & Hammer Smash' destroys their destructible defense." ]
  },
  "Silent Killing Hammer": {
  "enemy": [
  "Their non-mental skills are stunned.",
  "Takes 5 more non-affliction damage.",
  "'Axe & Hammer Smash' turns their damage reduction into extra damage." ]
  },
  "Axe & Hammer Smash": {
  "enemy": [
  "Stunned (marked by both)." ]
  },
  "Skilled Evasion": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-ameyuri-(s)": {
    "Thunder Gate": {
      "self": ["Enemies who use a new skill on Ameyuri gain Electricity."]
    },
    "Dual-Wield Parry": {
      "self": ["Invulnerable."]
    },
    "Electricity": {
      "enemy": ["Using a skill refreshes Electricity, paralyzes this fighter’s cooldowns for 1 turn, and deals 5 piercing damage to every electrified enemy."]
    }
  },
  "/chars/edo-tensei-fuguki-(s)": {
  "Hair Needle Senbon": {
  "self": [
  "Enemies who use a new skill on Fuguki or his allies gain a Hair Spikes stack (once per enemy a turn)." ],
  "ally": [
  "Enemies who use a new skill on Fuguki or his allies gain a Hair Spikes stack (once per enemy a turn)." ]
  },
  "Hardened Spikes": {
  "self": [
  "15 destructible defense; whoever destroys it gains a 'Hair Spikes' stack." ],
  "ally": [
  "15 destructible defense; whoever destroys it gains a 'Hair Spikes' stack." ]
  },
  "Ranged Supression": {
  "enemy": [
  "Takes 5 piercing damage each turn.",
  "Gains a 'Hair Spikes' stack each turn (main target) or when they use a new harmful skill.",
  "Ends if Fuguki dies." ]
  },
  "Spiked Hair Defense": {
  "self": [
  "Invulnerable." ]
  },
  "Hair Spikes": {
  "enemy": [
  "Takes 2 piercing damage each turn per stack.",
  "Takes 5 more damage from 'Hair Needle Senbon' per stack." ]
  }
 },
  "/chars/edo-tensei-kuriarare-(s)": {
  "Needle Sewing": {
  "enemy": [
  "Can't use new skills on Kushimaru.",
  "Kushimaru can't use 'Needle Sewing' on them." ]
  },
  "Wire Crucifixion": {
  "enemy": [
  "Exposed.",
  "Their skills are stunned." ]
  },
  "Kushimaru Sword Parry": {
  "self": [
  "Invulnerable." ]
  },
  "Wire Strings": {
  "enemy": [
  "Takes 5 more damage from Kushimaru's skills per stack." ]
  }
 },
  "/chars/edo-tensei-chiyo-(s)": {
  "White Secret Technique Ten Puppets": {
  "enemy": [
  "Their physical and chakra skills are stunned.",
  "Takes 20 damage each turn (a random enemy)." ]
  },
  "Possum": {
  "enemy": [
  "If they use a new harmful skill, it is countered, they take 20 damage and their physical skills are stunned." ]
  },
  "White Secret Art Illusion": {
  "self": [
  "Ignores harmful skills." ]
  },
  "Chiyo Evade": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-hanzo-(s)": {
  "Poison Sickle": {
  "enemy": [
  "Takes 10 damage if they use a new harmful skill." ]
  },
  "Salamander Swallow": {
  "enemy": [
  "Their next harmful non-mental skill is silenced and lasts 1 turn less; they take 20 affliction damage." ]
  },
  "Venom Sac": {
  "self": [
  "50% unpierceable damage reduction.",
  "Ignores affliction damage.",
  "Enemies who use a new skill on him take 5 affliction damage for 3 turns." ],
  "enemy": [
  "Takes 5 affliction damage each turn." ]
  },
  "Ibuse Guard": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Contaminated Battlefield": {
  "self": [
  "Toxic battlefield: healing and destructible defense are ignored by everyone.",
  "Anyone who becomes invulnerable takes 3 affliction damage each turn permanently.",
  "Ends when Hanzo dies." ]
  }
 },
  "/chars/edo-tensei-kinkaku-(s)": {
  "Bashousen: Assault": {
  "self": [
  "Enemies who use a new non-mental skill on Kinkaku take 10 affliction damage." ]
  },
  "Bashosen: Coil of Fire": {
  "enemy": [
  "Takes 15 affliction damage each turn.",
  "Their skills' cooldowns are 2 longer.",
  "Ends when they use a new skill." ]
  },
  "Koukinjou Counter": {
  "enemy": [
  "If they use a new harmful skill, it is countered, they take 35 damage and 10 more from 'Bashousen: Assault' for 1 turn." ]
  },
  "Koukinjou Block": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-ginkaku-(s)": {
  "Shichiseiken Slash": {
  "enemy": [
  "New stuns on them this turn last 1 more turn." ]
  },
  "Silence is Golden": {
  "enemy": [
  "Their skills are stunned.",
  "Invulnerable to helpful skills.",
  "Takes 5 more melee damage." ]
  },
  "Benihisago": {
  "enemy": [
  "The next time they use one hidden skill, it is countered and 'Shichiseiken Slash' deals 5 more damage to them permanently." ]
  },
  "Shichiseiken Defense": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-deidara-(s)": {
  "Katsu!": {
  "self": [
  "Invulnerable." ]
  },
  "Bat Bombs": {
  "enemy": [
  "'Katsu!' deals 5 more damage to them (stacks).",
  "If they use a new skill, 'Katsu!' deals 15 more instead." ],
  "self": [
  "Next turn, 'Jellyfish Explosives' deals 5 more damage." ]
  },
  "Jellyfish Explosives": {
  "enemy": [
  "'Katsu!' deals 10 more damage to them (stacks).",
  "If they use a new skill, 'Katsu!' deals 10 more damage to them." ],
  "self": [
  "Next turn, 'Bat Bombs' deals 5 more damage." ]
  },
  "Chakra Clay Trap": {
  "enemy": [
  "If they use a new harmful skill, it is countered, they take 10 piercing damage and 'Katsu!' deals 10 more to them." ]
  }
 },
  "/chars/edo-tensei-sasori-(s)": {
  "Chakra Threads": {
  "self": [
  "10 destructible defense.",
  "'Puppet Manipulation' deals 5 more damage.",
  "'Chakra Threads: Puppet Trap' reflects all harmful skills." ]
  },
  "Puppet Manipulation": {
  "enemy": [
  "Deals 10 less non-affliction damage.",
  "Physical and chakra skills stunned (at 35 health or less)." ]
  },
  "Chakra Threads: Puppet Trap": {
  "ally": [
  "The first harmful skill used on them is reflected." ],
  "self": [
  "The first harmful skill used on him is reflected." ]
  },
  "Falling Guard": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-kakuzu-(s)": {
  "Jiongu: Deadly Embrace": {
  "enemy": [
  "Their physical and mental skills are stunned." ]
  },
  "Heart Manifestation Assault": {
  "enemy": [
  "Their physical and chakra skills are stunned." ]
  },
  "Heart Extraction": {
  "self": [
  "Has the damage reduction he stole." ]
  },
  "Jiongu: Thread Evasion": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Jiongu Heart Collection": {
  "self": [
  "Hearts left: when his health reaches 0, it is set to 15 instead (4 times)." ]
  }
 },
  "/chars/edo-tensei-nagato-(s)": {
  "Human Path": {
  "enemy": [
  "Their harmful skills are stunned." ]
  },
  "Animal Path": {
  "enemy": [
  "Takes 15 damage each turn." ],
  "self": [
  "Enemies who use a new skill on Nagato take 10 piercing damage.",
  "'Human Path' deals piercing damage.",
  "'Preta Path' steals health and chakra." ]
  },
  "Naraka Path": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-itachi-(s)": {
  "Phoenix Flower Shuriken": {
  "enemy": [
  "If they use a new harmful skill, this is applied again." ]
  },
  "Demonic Illusion: Mirage Crow": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Takes 15 damage each turn." ],
  "self": [
  "Invulnerable to the target's skills." ]
  },
  "Passive: Edo Tensei Sharingan": {
  "self": [
  "Switches between 'Izanami', 'Edo Tensei Mangekyou Sharingan' and 'Edo Tensei Kotoamatsukami' each turn (each usable once)." ]
  },
  "Itachi Block": {
  "self": [
  "Invulnerable." ]
  },
  "Edo Tensei Mangekyou Sharingan": {
  "enemy": [
  "Takes 5 affliction damage each turn (Amaterasu).",
  "Fully stunned for 1 turn (Tsukuyomi).",
  "Ends when Itachi dies." ]
  },
  "Edo Tensei Kotoamatsukami": {
  "self": [
  "At 5 health or less: heals to 40, then heals 5 each turn for 3 turns." ],
  "ally": [
  "At 5 health or less: heals to 40, then heals 5 each turn for 3 turns." ]
  },
  "Izanami": {
  "enemy": [
  "Their next new skill is countered and stunned for 3 turns plus its cooldown." ]
  }
 },
  "/chars/et-susanoo-itachi-(s)": {
  "Skeletal Blade": {
  "enemy": [
  "Takes 5 more damage from harmful skills (stacks)." ]
  },
  "Interrupting Slice": {
  "enemy": [
  "Deals 5 less non-affliction damage (stacks)." ]
  },
  "Totsuka Blade Sealing": {
  "enemy": [
  "Their harmful skills are stunned." ]
  },
  "Edo Tensei Susanoo": {
  "self": [
  "At 35 health or less, his Susanoo evolves: skills are improved and steal health for 3 turns, and this becomes 'Yasaka Magatama'." ]
  }
 },
  "/chars/et-sandaime-raikage-(s)": {
  "Four Finger Nukite": {
  "self": [
  "5 damage reduction.",
  "'Four Finger Nukite' becomes 'Three Finger Nukite'." ]
  },
  "Immense Speed": {
  "self": [
  "Invulnerable." ]
  },
  "Three Finger Nukite": {
  "self": [
  "15 damage reduction.",
  "'One Finger Nukite Spear' can be used.",
  "Can't be removed." ]
  }
 },
  "/chars/edo-tensei-muu-(s)": {
  "Fission": {
  "self": [
  "50% unpierceable damage reduction.",
  "Enemies who use a new skill on him take 5 more damage from non-affliction skills permanently." ],
  "ally": [
  "50% unpierceable damage reduction.",
  "Enemies who use a new skill on them take 5 more damage from non-affliction skills permanently." ],
  "enemy": [
  "Takes 5 more damage from non-affliction skills (stacks)." ]
  },
  "Atomic Detachment": {
  "enemy": [
  "Takes 15 piercing damage now and 10 next turn.",
  "Their skills cost 1 more random chakra.",
  "Ends if they use a new skill." ]
  },
  "Chameleon Covering": {
  "self": [
  "Ignores harmful effects other than damage." ],
  "ally": [
  "Ignores harmful effects other than damage." ]
  },
  "Sensorial Awareness": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-rasa-(s)": {
  "Magnet Release": {
  "self": [
  "5 damage reduction.",
  "Ignores enemy affliction damage.",
  "'Gold Dust Waterfall' deals 10 more damage." ]
  },
  "Gold Dust Waterfall": {
  "enemy": [
  "Ignores helpful effects." ]
  },
  "Gold Dust Shield": {
  "self": [
  "10 damage reduction.",
  "Immune to affliction damage." ],
  "ally": [
  "10 damage reduction.",
  "Immune to affliction damage." ],
  "enemy": [
  "Takes 10 damage each turn." ]
  },
  "Gold Dust Manipulation": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/et-nidaime-mizukage-(s)": {
  "Major Summoning: Giant Clam": {
  "self": [
  "Destructible defense.",
  "A random teammate becomes a Mirage each turn.",
  "'Hozuki Water Gun' and 'Steam Imp' are improved.",
  "Ends if Gengetsu dies." ],
  "ally": [
  "Destructible defense." ]
  },
  "Steam Imp": {
  "self": [
  "Ignores stuns." ],
  "ally": [
  "Ignores stuns." ],
  "enemy": [
  "Takes 10 affliction damage each turn." ]
  },
  "Genjutsu Defense": {
  "self": [
  "Invulnerable." ]
  },
  "Mirage": {
  "self": [
  "Nullifies the next harmful skill used on them." ],
  "ally": [
  "Nullifies the next harmful skill used on them." ]
  }
 },
  "/chars/edo-tensei-yota-(s)": {
  "Weather Manipulation Rain: Water Spheres": {
  "self": [
  "15 damage reduction.",
  "Gains 1 'Rain Stack' each turn (2 and heals 10 if stunned)." ],
  "enemy": [
  "Takes 10 damage each turn." ]
  },
  "Yota is happy don't bother him": {
  "self": [
  "Invulnerable." ]
  },
  "Rain Stack": {
  "self": [
  "Each stack makes 'Water Wave' hit 1 more random enemy and 'Wather Manipulation Lightning' deal 10 more affliction damage." ]
  }
 },
  "/chars/edo-tensei-jiroubou-(s)": {
  "Boulder Throw": {
  "self": [
  "Destructible defense." ]
  },
  "Hostage Kidnapping": {
  "enemy": [
  "Ignores helpful effects.",
  "'Hostage Drain' can target them." ],
  "self": [
  "'Hostage Kidnapping' is replaced by 'Hostage Drain'." ]
  },
  "Jiroubou Bare Hands Block": {
  "self": [
  "Invulnerable." ]
  },
  "Dark Chakra Unseal": {
  "enemy": [
  "Takes 5 more damage from Jiroubou's skills per stack.",
  "'Hostage Kidnapping' lasts 1 more turn per stack." ]
  }
 },
  "/chars/edo-tensei-kidoumaru-(s)": {
  "The Spider's Web": {
  "enemy": [
  "Gains a 'Web Stack' each time they use a new harmful skill." ],
  "self": [
  "'The Spider's Web' is replaced by 'Sticky Golden Arrow'." ]
  },
  "Sticky Gold Kunai": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Giant Spider Web": {
  "enemy": [
  "Deals 10 less non-affliction damage.",
  "Each 'Web Stack': 5 piercing damage from 'Sticky Gold Kunai' and 10 more from 'Sticky Golden Arrow'." ]
  },
  "Curse Mark Third Eye": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-tayuya-(s)": {
  "Demonic Melody": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "Tayuya steals 5 health if they use a new harmful damage skill." ],
  "self": [
  "'Doki Ghost' steals 20 health and 1 ninjutsu or bloodline chakra." ]
  },
  "Summoning: Doki Demons": {
  "self": [
  "Counters the first harmful damage skill used on her; that enemy takes 5 damage and their harmful skills are stunned for 1 turn." ],
  "ally": [
  "Counters the first harmful damage skill used on them; that enemy takes 5 damage and their harmful skills are stunned for 1 turn." ],
  "enemy": [
  "Their harmful skills are stunned." ]
  },
  "Tayuya: Chakra Unseal": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-sakon-(s)": {
  "Enhanced Gatling Punch": {
  "enemy": [
  "Deals 15 less non-affliction damage." ],
  "self": [
  "Next turn, 'Parasite Demon' fully stuns." ]
  },
  "Parasite Demon": {
  "enemy": [
  "Their physical and chakra skills are stunned (fully stunned after 'Enhanced Gatling Punch')." ],
  "self": [
  "Next turn, 'Enhanced Gatling Punch' deals 5 more damage." ]
  },
  "Summoning: Triple Rashoman": {
  "self": [
  "Destructible defense." ]
  },
  "Sakon: Chakra Unseal": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-kimimaro-(s)": {
  "Shikotsumyaku Guard": {
  "self": [
  "Destructible defense.",
  "Gains a 'Bone Spikes' stack whenever an enemy uses a new non-mental skill on him." ]
  },
  "Bone Spikes": {
  "self": [
  "Enemies who use a new non-mental skill on him take 3 piercing damage per stack.",
  "Every 3 stacks: 'Bone Rush' +10 and 'Skeleton Splinters' +5 damage.",
  "5+ stacks: 'Dead Man's Skewer' can be used.",
  "Can't be removed." ]
  }
 },
  "/chars/white-snake-kabuto-(s)": {
  "Snake Coil": {
  "enemy": [
  "Takes 10 affliction damage each turn (stacks).",
  "Kabuto heals 10 if they use a new harmful skill.",
  "Ends if Kabuto uses it on someone else or dies." ]
  },
  "Edo Tensei Technique": {
  "enemy": [
  "Their harmful skills are stunned.",
  "If they die this turn, they come back as an Edo Tensei on Kabuto's team." ]
  },
  "Edo Tensei Summoning: Akatsuki": {
  "self": [
  "50 destructible defense.",
  "His skills are replaced by their Akatsuki versions until it's destroyed." ]
  },
  "White Snake Awakening": {
  "self": [
  "Invulnerable." ]
  },
  "Edo Tensei: Clay Clone": {
  "enemy": [
  "If they use a new harmful skill, it is countered and they take 20 piercing damage." ]
  },
  "Edo Tensei: Flame Mask": {
  "enemy": [
  "Their helpful skills are stunned." ]
  },
  "Edo Tensei: Human Path": {
  "enemy": [
  "Their harmful skills are stunned." ]
  }
 },
  "/chars/edo-tensei-yugito-(s)": {
  "Cat Claws": {
  "enemy": [
  "Their non-mental skills are stunned." ]
  },
  "Yugito: Rinnegan Awareness": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Nibi Awakening": {
  "self": [
  "Deals 10 more damage per new harmful skill in a row (up to 30).",
  "Using 'Yugito: Rinnegan Awareness' keeps the bonus.",
  "After 2 turns without one, her skills cost 1 random chakra for 1 turn." ]
  }
 },
  "/chars/edo-tensei-yagura-(s)": {
  "Water Mirror": {
  "enemy": [
  "If they use a new harmful skill, Yagura stores it and they deal 5 less non-affliction damage for 1 turn." ]
  },
  "Mirror Image": {
  "enemy": [
  "Deals 5 less non-affliction damage." ],
  "self": [
  "Next turn, 'Hook Staff Tilt' casts 2 stored skills." ]
  },
  "Yagura Partial Tailed Beast Mode": {
  "self": [
  "Invulnerable.",
  "Next turn, 'Hook Staff Tilt' is improved and costs 1 random chakra." ]
  },
  "Reflective Mirror": {
  "self": [
  "Nullifies the next harmful physical or chakra skill used on him and stores it." ]
  }
 },
  "/chars/edo-tensei-roshi-(s)": {
  "Lava Armor": {
  "self": [
  "15 unpierceable destructible defense.",
  "Enemies who use a new non-mental skill on him take 10 affliction damage." ]
  },
  "Magma Field": {
  "self": [
  "'Passive: Fiery Body' triggers at the end of every turn.",
  "'Multiple Scorching Rocks' costs 1 less random chakra." ],
  "enemy": [
  "Their skills remove or steal 1 less chakra." ]
  },
  "Roshi Partial-Tailed Beast Defense": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Fiery Body": {
  "self": [
  "Each new skill deals affliction damage to all enemies (grows by 1 per skill)." ]
  }
 },
  "/chars/edo-tensei-fuu-(s)": {
  "Majestic Sting": {
  "enemy": [
  "Next turn, takes 10 more damage from Fuu's skills." ]
  },
  "Nanabi: Flying Assault": {
  "self": [
  "Invulnerable." ]
  },
  "Scale Powder Blinding Attack": {
  "enemy": [
  "Can't reduce damage or become invulnerable.",
  "Next turn, takes 10 damage and is stunned." ]
  },
  "Fuu: Rinnegan Awareness": {
  "self": [
  "The copied skill's original can't be used this turn." ],
  "enemy": [
  "Stunned (from the skill Fuu recast)." ]
  }
 },
  "/chars/edo-tensei-torune-aburame-(s)": {
  "Nano Beetles Cloud": {
  "enemy": [
  "Infected: takes affliction damage each turn (Primary 8, Lesser 4, Minor 2, Trace 1).",
  "Passes a weaker infection to targets of their melee skills and anyone who helps them." ]
  },
  "Kunai Swipe": {
  "enemy": [
  "Their skills cost 1 more random chakra." ]
  },
  "Beetle Armor": {
  "self": [
  "25 destructible defense (gains 1 random chakra when it breaks).",
  "5 damage reduction per use (up to 2).",
  "His physical or melee skills give Lesser infection; enemies who use them on him get Minor infection." ]
  },
  "Passive: Venomous Nano-Sized Insects": {
  "enemy": [
  "Infected: takes affliction damage each turn (Primary 8, Lesser 4, Minor 2, Trace 1).",
  "4 stacks of one tier merge into the next stronger tier." ]
  }
 },
  "/chars/sennin-kabuto-(s)": {
  "DNA Assimilation": {
  "self": [
  "Replaced each turn by a random skill from Orochimaru's Finest Shinobi.",
  "Can't be removed or ignored." ]
  },
  "Inorganic Reanimation": {
  "enemy": [
  "Their skills cost 1 more random chakra.",
  "Non-mental skills stunned (if a delayed skill of theirs was canceled)." ]
  },
  "Sage Art: White Rage": {
  "enemy": [
  "Their cooldowns are 1 longer and paused.",
  "New harmful skills they use are delayed by 1 turn." ],
  "self": [
  "'Sage Art: White Rage' becomes 'Sage Art: Mystical Palm'." ]
  },
  "Cursed Seal Life-Giving": {
  "self": [
  "'Cursed Seal Life-Giving' is replaced by 'White Snake Bite'." ]
  },
  "Sage Art: Mystical Palm": {
  "enemy": [
  "Stunned (if a delayed skill of theirs was canceled)." ]
  }
 },
  "/chars/young-kushina": {
  "Red-Hot Habanero": {
  "self": [
  "Ignores stuns." ],
  "ally": [
  "Heals 15 health when Kushina uses 'Fierce Punch' or 'Dropping Kick'." ]
  },
  "Fierce Punch": {
  "self": [
  "Next turn, 'Dropping Kick' deals 20 more damage." ]
  },
  "Dropping Kick": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "Next turn, 'Fierce Punch' deals 10 more damage." ]
  },
  "Skilled Landing": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/young-yahiko-(s)": {
  "Lateral Kick": {
  "enemy": [
  "Their non-mental skills are stunned." ],
  "self": [
  "Next turn, 'Water Style: Wild Water Wave' costs 1 less random chakra." ]
  },
  "Descending Fist": {
  "self": [
  "Next turn, 'Water Style: Wild Water Wave' costs 1 less random chakra." ]
  },
  "Magnificent Frog Disguise": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/young-nagato-(s)": {
  "Rinnegan Dominion": {
  "self": [
  "Destructible defense.",
  "'Wind Style: Air Bullets' deals 15 more damage.",
  "'Amateur Shinra Tensei' costs 1 random chakra." ]
  },
  "Wind Style: Air Bullets": {
  "enemy": [
  "Their skills are stunned." ]
  },
  "Amateur Shinra Tensei": {
  "ally": [
  "Invulnerable.",
  "Heals 10 and is cleansed afterwards." ],
  "self": [
  "Invulnerable.",
  "Heals 10 and is cleansed afterwards." ]
  },
  "Majestic Frog Disguise": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/young-konan-(s)": {
  "Winding Paper Shuriken": {
  "enemy": [
  "Ignores helpful effects." ]
  },
  "Origami Rose": {
  "enemy": [
  "Their skills are stunned." ]
  },
  "Paper Origami": {
  "enemy": [
  "Takes 10 damage each turn." ],
  "self": [
  "5 damage reduction.",
  "Ignores stuns.",
  "'Origami Rose' costs 1 genjutsu and 1 random chakra." ]
  },
  "Marvelous Frog Disguise": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/hanzo-of-the-salamander-(s)": {
  "Dance of the Sickle": {
  "enemy": [
  "Takes 15 affliction damage each turn.",
  "Takes 50% of the non-affliction damage Hanzo takes, as affliction damage." ],
  "self": [
  "Linked: 50% of the non-affliction damage Hanzo takes goes to the target as affliction damage." ]
  },
  "Antidote": {
  "self": [
  "Ignores affliction damage." ],
  "ally": [
  "Ignores affliction damage." ]
  },
  "Summoning: Ibuse": {
  "self": [
  "Ibuse takes 50% of the non-affliction damage dealt to Hanzo.",
  "When Ibuse dies or this ends, 'Explosive Tag Wrap' hits all enemies." ],
  "enemy": [
  "Takes 5 affliction damage each turn while Ibuse lives." ]
  },
  "Hanzo Body Flicker Jutsu": {
  "self": [
  "Invulnerable." ]
  }
 },
  "/chars/edo-tensei-sharingan-madara-(s)": {
  "One Shinobi Army": {
  "self": [
  "5 unpierceable damage reduction (+5 per fallen ally, up to 2).",
  "10% evasion.",
  "Deals 10 damage to all enemies each turn (+5 per fallen ally).",
  "'One Shinobi Army' is replaced by 'Battlefield Assassinate'." ]
  },
  "Spinning Staff Smash": {
  "self": [
  "30% more evasion.",
  "Ignores stuns.",
  "'One Shinobi Army' deals piercing damage.",
  "All enemies take 15 piercing damage at the end of the 2nd turn." ]
  },
  "Battlefield Genjutsu": {
  "enemy": [
  "Can't target Madara.",
  "Ends after they use 2 new skills on his allies, or when both his allies die." ]
  }
 },
  "/chars/et-mokuton-madara-(s)": {
  "Deep Forest Emergence": {
  "self": [
  "Gains 5 destructible defense each turn.",
  "'Deep Forest Emergence' is replaced by 'Sleeping Forest Pollen'." ],
  "ally": [
  "Gains 5 destructible defense each turn." ],
  "enemy": [
  "Takes 5 damage each turn." ]
  },
  "Great Forest Fire": {
  "enemy": [
  "Takes 5 damage each turn for the rest of the match (stacks up to 3 times)." ]
  },
  "Wood Entanglement": {
  "enemy": [
  "Their harmful skills are stunned." ],
  "self": [
  "Next turn, 'Wood Entanglement' is replaced by 'Madara's Wood Dragon'." ]
  },
  "Madara Wood Clones": {
  "self": [
  "15% unpierceable damage reduction.",
  "Ignores chakra drain and removal." ],
  "ally": [
  "15% unpierceable damage reduction.",
  "Ignores chakra drain and removal." ]
  },
  "Sleeping Forest Pollen": {
  "enemy": [
  "Takes 5 affliction damage each turn.",
  "When they use a new physical, chakra, mental or affliction skill, that class is stunned on their next turn." ]
  },
  "Madara’s Wood Dragon": {
  "self": [
  "Destructible defense." ]
  }
 },
  "/chars/edo-tensei-susanoo-madara-(s)": {
  "Susanoo Slice": {
  "self": [
  "Destructible defense." ]
  },
  "Madara Yasaka Beads": {
  "self": [
  "Destructible defense." ]
  },
  "Skeletal Punch": {
  "enemy": [
  "Their non-affliction skills are stunned." ],
  "self": [
  "Destructible defense." ]
  },
  "Skeletal Defense": {
  "self": [
  "Destructible defense." ]
  },
  "Passive: Perfect Susanoo": {
  "self": [
  "Ignores enemy non-damage effects.",
  "All four skills become 'Mountain Cutter'." ]
  }
 },
  "/chars/edo-tensei-rinnegan-madara-(s)": {
  "Madara Preta Path": {
  "self": [
  "Ignores enemy skills that use bloodline or ninjutsu chakra." ]
  },
  "Madara Human Path": {
  "enemy": [
  "They are silenced.",
  "Madara heals for any damage their new harmful skills deal." ]
  },
  "Heaven Concealed": {
  "enemy": [
  "When the mark ends: takes 65 piercing damage and is fully stunned for 1 turn.",
  "Each new skill Madara uses brings it 1 turn closer." ]
  },
  "Edo Tensei Rinnegan": {
  "self": [
  "35% unpierceable damage reduction." ]
  }
 },
  "/chars/shinobi-war-might-guy-(s)": {
  "Superhuman Leaf Hurricane": {
  "self": [
  "6th Gate: offensive skills deal 5 more damage per target.",
  "Can't be healed.",
  "'Superhuman Leaf Hurricane' becomes 'Morning Peacock'.",
  "'Elbow Combo' also uses 'Gate Opening'." ]
  },
  "Daytime Tiger": {
  "enemy": [
  "Stunned." ],
  "self": [
  "7th Gate: offensive skills deal 10 more damage per target.",
  "Ignores enemy stuns.",
  "'Elbow Combo' also uses 'Gate Opening'.",
  "Takes 20 affliction damage when it ends." ]
  },
  "Gate Opening": {
  "self": [
  "Takes 25 less damage.",
  "Reflects 50% of physical damage taken (while a Gate is open)." ]
  },
  "6th Gate": {
  "self": [
  "Offensive skills deal 5 more damage per target.",
  "'Elbow Combo' also uses 'Gate Opening'." ]
  },
  "7th Gate": {
  "self": [
  "Offensive skills deal 10 more damage per target.",
  "Ignores enemy stuns.",
  "'Elbow Combo' also uses 'Gate Opening'." ]
  },
  "Elbow Combo": {
  "self": [
  "Gate Opening: takes 25 less damage.",
  "Reflects 50% of physical damage taken." ]
  }
 },
  "/chars/twin-dragons-might-guy": {
  "Dragon’s Bite": {
  "self": [
  "10 unpierceable damage reduction.",
  "'Twin Dragons Nunchaku' deals 5 more damage." ]
  },
  "Dragon’s Wings": {
  "self": [
  "Reflects enemy physical and chakra skills used on him.",
  "'Twin Dragons Nunchaku' deals 5 more damage." ]
  },
  "Dragon’s Claws": {
  "enemy": [
  "Fully stunned." ],
  "self": [
  "'Twin Dragons Nunchaku' deals 10 more damage." ]
  },
  "Dragon’s Tail": {
  "self": [
  "Invulnerable." ]
  },
  "Passive: Twin Dragons Nunchaku": {
  "self": [
  "Each new skill strikes two random enemies for 5 damage.",
  "Hitting the same enemy twice lowers his cooldowns by 1 (not 'Dragon’s Wings') and gives 5 destructible defense." ]
  }
 },
  "/chars/shinobi-alliance-darui-(s)": {
  "Kokinjo Touch": {
  "self": [
  "5 damage reduction." ],
  "enemy": [
  "If they use a new skill, Darui gains 1 random chakra and they get Exposed Soul for 2 turns." ]
  },
  "Soul Cutter": {
  "enemy": [
  "Marked: 'Soul-Body Absorption' deals 15 more, removes 1 random chakra and fully stuns them.",
  "They are silenced." ]
  },
  "Soul-Body Absorption": {
  "enemy": [
  "Fully stunned (if marked by 'Soul Cutter')." ]
  },
  "Black Lightning Spark": {
  "self": [
  "Invulnerable.",
  "'Black Lightning Spark' is replaced by 'Double Black Lightning Panthers'." ]
  },
  "Exposed Soul": {
  "enemy": [
  "They are silenced.",
  "'Soul Cutter' can consume it." ]
  },
  "Double Black Lightning Panthers": {
  "enemy": [
  "They are silenced.",
  "Takes 15 piercing damage next turn (closest other enemy)." ]
  }
 },
  "/chars/shinobi-alliance-a-(s)": {
  "Version 2 Lightning Cloak": {
  "self": [
  "His other skills can be used.",
  "Each harmful skill in a row adds 10% evasion (up to 40%).",
  "Being stunned resets the evasion.",
  "'Version 2 Lightning Cloak' becomes 'Lightning Straight'." ]
  },
  "Shocking Rush": {
  "enemy": [
  "Their non-affliction skills are stunned." ],
  "self": [
  "Next 'Rising Thundercut' deals 10 more damage." ]
  },
  "Vertical Lightning Chop": {
  "self": [
  "Next 'Rising Thundercut' deals 10 more damage." ]
  },
  "Lightning Straight": {
  "self": [
  "Next 'Rising Thundercut' deals 10 more damage." ]
  }
 },
  "/chars/shinobi-alliance-ohnoki-(s)": {
  "Stone Golem Smash": {
  "enemy": [
  "The skill they used last turn is disabled." ]
  },
  "Stone Golem Guardian": {
  "ally": [
  "Enemy damage to them goes to the Stone Golem." ],
  "self": [
  "50% unpierceable damage reduction." ]
  },
  "Dust Release: Massive Cube": {
  "self": [
  "Next turn, 'Dust Release: Skyscraper' costs 1 random chakra." ]
  },
  "Dust Release: Skyscraper": {
  "enemy": [
  "When the mark ends: their destructible defense is destroyed and they take 65 piercing damage that can't be reduced.",
  "Canceled if they become invulnerable or Ohnoki is stunned first." ]
  },
  "Passive: Stone Golem": {
  "self": [
  "The Stone Golem has destructible defense (rebuilt by his first two skills)." ]
  }
 },
  "/chars/shukaku": {
  "The Shukaku Unleashed": {
  "self": [
  "Stun effects on Shukaku last 1 less turn. Gains 5 points of destructible defense every time he uses a new skill.",
  "Skills are swapped to his alternates." ]
  },
  "The Shukaku Sealed": {
  "ally": [
  "The Shukaku is sealed inside this character. Gains 1 extra random chakra and 5 points of destructible defense every turn." ]
  },
  "Sand Buckshot": {
  "enemy": [
  "New harmful skills are delayed by 1 turn." ]
  },
  "Shukaku Tailed Beast Bomb": {
  "enemy": [
  "New harmful skills are delayed by 2 turns." ]
  },
  "Shukaku Tail Defense": {
  "self": [
  "Damage reduction that drops by 5 with each new non-affliction harmful skill used on Shukaku, and ends at 0.",
  "Every 3 turns, a random enemy takes damage equal to the reduction." ]
  },
  "Grand Sand Mausoleum Seal": {
  "enemy": [
  "Banished: treated as dead." ]
  }
 },
  "/chars/matatabi": {
  "The Matatabi Unleashed": {
  "self": [
  "Stun effects on Matatabi last 1 less turn. 15 points of unpierceable damage reduction.",
  "Skills are swapped to her alternates." ]
  },
  "The Matatabi Sealed": {
  "ally": [
  "Matatabi is sealed inside this character. Gains 1 extra random chakra every turn and 15 points of unpierceable damage reduction." ]
  },
  "Matatabi Fire": {
  "enemy": [
  "Deals 10 less damage." ]
  },
  "Matatabi Tailed Beast Bomb": {
  "enemy": [
  "Matatabi Fire and Matatabi Claw grow by 15 damage instead of 5 when used on this character." ]
  }
 },
  "/chars/isobu": {
  "Spinning Razor Shell": {
  "self": [
  "20 damage reduction. Enemies take 20 damage when they use a new harmful skill on Isobu." ]
  },
  "Isobu Tailed Beast Bomb": {
  "enemy": [
  "When the mark ends, takes damage equal to Isobu’s remaining defense from this skill." ]
  },
  "Three Tailed Defense": {
  "enemy": [
  "New harmful skills must target Isobu." ],
  "self": [
  "Isobu heals for the remaining defense from this skill when the turn ends." ]
  }
 },
  "/chars/son-goku": {
  "Green Monkey Flame": {
  "enemy": [
  "Son Goku’s skills add a 2-turn burn when they damage this fighter." ]
  },
  "Monkey Bite": {
  "enemy": [
  "Physical and affliction skills are stunned." ]
  },
  "Son Goku Tailed Beast Bomb": {
  "enemy": [
  "Non-affliction skills are stunned." ]
  },
  "Flower-Fruit Mountain": {
  "enemy": [
  "Takes 10 affliction damage per turn, plus 15 on turns without a new skill." ]
  }
 },
  "/chars/kokuo": {
  "Breaking Horns": {
  "enemy": [
  "Cannot use new harmful skills on Kokuo." ]
  },
  "Steam Headbutt": {
  "self": [
  "20% unpierceable damage reduction. Kokuo ignores enemy stun effects." ],
  "ally": [
  "20% unpierceable damage reduction. This character ignores enemy stun effects." ]
  },
  "Kokuo Tailed Beast Bomb": {
  "self": [
  "Kokuo Tailed Beast Bomb costs 1 ninjutsu chakra and only deals 15 affliction damage to all enemies next turn." ]
  },
  "Kokuo Five Tails": {
  "self": [
  "Each new enemy skill used on Kokuo gives him 4 destructible defense and deals 4 affliction damage to that enemy and 2 to the others, per stack." ]
  }
 },
  "/chars/saiken": {
  "Slug Goo": {
  "enemy": [
  "Physical and affliction skills deal half damage. Takes 5 damage per turn and 5 additional damage from affliction-only skills." ]
  },
  "Saiken Tailed Beast Bomb": {
  "enemy": [
  "Takes 3 additional damage from affliction-only skills per stack." ]
  },
  "Saiken Six Tails": {
  "self": [
  "Heals 25% of missing health per turn. 10 unpierceable damage reduction. Ends if Saiken is stunned." ]
  }
 },
  "/chars/gedo-mazo": {
  "Phantom Dragons Nine Consuming Seal": {
  "ally": [
  "Their skills are stunned." ]
  },
  "Shockwave Cataclysm": {
  "enemy": [
  "Fully stunned." ]
  },
  "Demonic Statue Chains": {
  "enemy": [
  "Takes 20 affliction damage and loses 1 random chakra to Gedo Mazo each turn. Ends if Gedo Mazo is stunned." ]
  }
 },
  "/chars/juubi": {
  "Juubi Cutting Sprigs": {
  "enemy": [
  "Juubi heals 5 health whenever a Fission uses Wood Javelin on them." ]
  },
  "Ten-Tailed Beast Bomb": {
  "self": [
  "Gathering chakra: 15 points of damage reduction.",
  "Deals 35 piercing damage to all enemies on Juubi's next turn." ]
  },
  "Tailed Beast Bomb Artillery": {
  "enemy": [
  "Takes 15 piercing damage on Juubi's next turn." ]
  },
  "Juubi Humanoid Transformation": {
  "self": [
  "Second stage: heals 5 health each turn." ],
  "ally": [
  "Heals 5 health each turn." ]
  },
  "Juubi Mature Transformation": {
  "self": [
  "Third stage: deals 5 additional damage with skills." ],
  "ally": [
  "Deals 5 additional damage with skills." ]
  },
  "Ultra Massive Tailed Beast Bomb": {
  "self": [
  "Charging: deals 50 piercing damage to one enemy and 25 to all others on Juubi's next turn." ]
  }
 },
  "/chars/ten-tails-fission": {
  "Wood Javelin": {
  "enemy": [
  "The next damaging skill another Fission or the Ten-Tails uses on them deals 5 additional damage." ]
  },
  "Spiked Flesh Barrier": {
  "self": [
  "15 points of destructible defense. Wood Javelin deals 5 additional piercing damage while it holds." ],
  "ally": [
  "15 points of destructible defense." ]
  }
 },
  "/chars/might-guy-8th-gate": {
  "Evening Elephant First Step": {
  "enemy": [
  "Harmful skills are stunned." ]
  },
  "Death Gate Rage": {
  "self": [
  "Cannot die to enemy damage." ]
  },
  "Final Stance": {
  "self": [
  "50% unpierceable damage reduction. Ignores enemy non-damage effects." ]
  },
  "Air Running": {
  "self": [
  "Invulnerable." ]
  },
  "Evening Elephant Next Steps": {
  "enemy": [
  "Harmful skills are stunned." ]
  }
 },
  "/chars/kinkaku-edo-tensei-kyuubi": {
  "Fire Whip": {
  "enemy": [
  "Fully stunned." ]
  },
  "Wide-Area Taunt": {
  "enemy": [
  "Their new harmful skills can only target Kinkaku." ],
  "self": [
  "Heals the first time each enemy damages him this turn." ]
  },
  "Passive: Kyuubi Rage": {
  "self": [
  "Gains 25 rage from new damage, 10 from recurring damage or a skill's extra hits, and 10 for each enemy he targets with a new skill.",
  "10 destructible defense per 25 rage each turn. Loses 35 rage at the end of a turn he uses no new skill." ]
  }
 },
  "/chars/chomei": {
  "Spear Attack Shining Horn": {
  "enemy": [
  "Ignores helpful effects. Cooldowns are paralyzed." ]
  },
  "Cocoon": {
  "self": [
  "Fully stunned. Heals 25 health and gains 1 random chakra per turn.",
  "Ignores enemy physical, affliction and mental skills. Ends if an enemy uses a new chakra skill on Chomei." ]
  },
  "Chomei Tailed Beast Bomb": {
  "enemy": [
  "Skills have more cooldown for the rest of the game, per stack." ]
  },
  "Chomei Seven Tails": {
  "self": [
  "Invulnerable to enemy ranged skills. Ends if Chomei is stunned.",
  "Every 2 turns this repeats and Chomei casts Spear Attack Shining Horn on the lowest health enemy." ]
  }
 },
  "/chars/gyuki": {
  "Black Chakra Mass": {
  "self": [
  "Gyuki Tailed Beast Bomb has no cost or cooldown." ]
  },
  "Gyuki Tailed Beast Bomb": {
  "enemy": [
  "Their harmful skills are silenced." ]
  },
  "Gyuki Eight Tails": {
  "self": [
  "10 unpierceable damage reduction. Heals 10 health per turn.",
  "Tailed Beast Lariat can be used on enemies that are not silenced." ]
  }
 },
  "/chars/kurama": {
  "The Fox Unleashed": {
  "self": [
  "Stun effects on Kurama last 1 less turn. 15% unpierceable damage reduction.",
  "Skills are swapped to The Kyuubi Unleashed alternates." ]
  },
  "The Fox Sealed": {
  "ally": [
  "The Kyuubi is sealed inside this character. Gains 1 extra random chakra every turn.",
  "Skill slots 3 and 4 are The Kyuubi sealed skills." ]
  },
  "Kyuubi Devastation": {
  "enemy": [
  "Every turn, a random enemy takes 15 damage and loses their destructible defense. Ends if Kurama dies." ]
  },
  "Mass Chakra Stockpile": {
  "self": [
  "Tailed Beast Bomb Heavy Cannon deals 20 more damage and costs 1 more random chakra each turn (up to 60 and 3)." ]
  },
  "Kyuubi Nine Tails": {
  "self": [
  "Invulnerable to all skills." ]
  },
  "Three-Tailed Kyuubi": {
  "self": [
  "5 unpierceable damage reduction per tail stage. Deals 5 more damage per tail stage.",
  "Takes 5 affliction damage per tail stage when using a new skill." ]
  },
  "Four-Tailed Kyuubi": {
  "self": [
  "The Three-Tailed Kyuubi and Massive Chakra Influx bonuses and self-damage are doubled." ]
  },
  "Six-Tailed Kyuubi": {
  "self": [
  "The Three-Tailed Kyuubi and Massive Chakra Influx bonuses and self-damage are tripled." ]
  },
  "Massive Chakra Influx": {
  "self": [
  "Deals 5 more damage per tail stage." ]
  },
  "Kurama Chakra Mode Level I": {
  "self": [
  "15% Evasion per mode level. Heals 5 health per mode level every turn." ]
  },
  "Kurama Chakra Mode Level II": {
  "self": [
  "The Kurama Chakra Mode Level I and Kurama Chakra Share bonuses are doubled." ]
  },
  "Kurama Tailed Beast Mode": {
  "self": [
  "The Kurama Chakra Mode Level I and Kurama Chakra Share bonuses are tripled." ]
  },
  "Kurama Chakra Share": {
  "ally": [
  "Ignores enemy drains and removals. Unpierceable damage reduction and healing every turn." ],
  "self": [
  "Ignores enemy drains and removals. Unpierceable damage reduction and healing every turn." ]
  }
 },
  "/chars/kurama-chakra-mode-ii-naruto": {
  "Kurama Chakra Share": {
  "ally": [
  "30% unpierceable damage reduction. Heals 15 health every turn.",
  "Ends when a new harmful enemy skill is used on this character, who then gains 1 random chakra." ]
  },
  "Repeated Rasenshuriken": {
  "enemy": [
  "All damage this character deals is lowered by 25% per stack, 50% from one use. Ends if Naruto dies." ]
  },
  "Tailed Beast Avatar Protection": {
  "self": [
  "Tailed Beast Avatar Protection is swapped to Kurama Tailed Beast Bomb until the Bomb is used." ]
  },
  "Kurama Chakra Mode": {
  "self": [
  "Damage dealt to Naruto is split into thirds and dealt over 3 turns.",
  "Using Kurama Chakra Mode again removes enemy damaging skills on Naruto and heals him 20 health." ]
  }
 },
  "/chars/akatsuki-sasuke": {
    "Mangekyou Genjutsu": {
      "enemy": ["Fully stunned and cooldowns paused for 1 turn.", "Takes 5 more affliction damage for 2 turns."]
    },
    "Amaterasu Mastery": {
      "self": ["Sasuke can aim Wild Amaterasu and apply Amaterasu Burnout on his next 2 turns."]
    },
    "Amaterasu Burnout": {
      "enemy": ["Takes 5 affliction damage per turn and receives 75% less healing for 2 turns."]
    }
  },
  "/chars/the-reaper-of-death": {
  "Soul Snatch": {
  "enemy": [
  "Their maximum health is lowered for the rest of the battle." ]
  },
  "Spirit Grasp": {
  "self": [
  "Invulnerable to enemy skills.",
  "Takes 1/3 of the damage dealt to the grasped ally.",
  "'Soul Snatch' removes 1 taijutsu or genjutsu chakra and gives the health it steals to that ally." ],
  "ally": [
  "The Reaper takes 1/3 of the damage dealt to this character." ]
  },
  "Reaper Sealing": {
  "self": [
  "Health and chakra set aside for 'Reaper Sealing'." ]
  },
  "Reaper’s Hand": {
  "self": [
  "25% damage reduction.",
  "'Soul Snatch' steals 5 more health and removes 1 ninjutsu or bloodline chakra." ]
  }
 }
};

// Lines for one status icon: the 'enemy' lines on the other team; on the user's own team, the user's or teammate's
// lines, or the 'enemy' lines when a reflect turned the skill around. Copied or stolen skills are looked up under
// their original owner.
// No match means the caller shows the full skill description instead.
globalThis.shinobiEffectLines = function effectLines(sourceId, name, { harmful, self, enemy }) {
  const tips = globalThis.shinobiEffectTips;
  const clean = text => String(text ?? '').replace(/[‘’]/g, "'");
  const find = skills => skills && (skills[name] ?? Object.entries(skills).find(([skill]) => clean(skill) === clean(name))?.[1]);
  let entry = find(tips[sourceId]);
  if (!entry) for (const skills of Object.values(tips)) if ((entry = find(skills))) break;
  if (!entry) return null;
  const order = enemy ? ['enemy'] : harmful ? ['enemy', self ? 'self' : 'ally', 'self'] : [self ? 'self' : 'ally', 'self', 'enemy'];
  for (const group of order) if (entry[group]?.length) return entry[group];
  return null;
};
