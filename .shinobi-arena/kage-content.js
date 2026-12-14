'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const chakra = { bloodline: 24, taijutsu: 11, ninjutsu: 5, genjutsu: 40, random: 3 };
  function picture(folder, file, kind) {
    return { asset: art.push(`art/${folder}/${file}`) - 1, kind, alt: '', title: '' };
  }
  function add(folder, title, bio, mission, objective, missionFile, entries, portrait = 'portrait.png') {
    // Their ids keep the names they launched with ("Shinobi Alliance ..."), so owned characters and saved squads
    // still match after the rename to "Shinobi War ...".
    const id = '/chars/' + title.replace(/^Shinobi War /, 'Shinobi Alliance ').toLowerCase().replaceAll(' ', '-');
    roster.push({
      id, name: title, bio, unlock: 'Mission: ' + mission,
      images: [picture(folder, portrait, 'pageborda')],
      skills: entries.map(([name, description, cooldown, file, classes, ...cost]) => ({
        name, description, cooldown: String(cooldown), classes, chakra: '',
        images: [picture(folder, file, 'skill'), ...cost.map(type => ({
          asset: chakra[type], kind: 'page-energy', alt: type, title: type,
        }))],
      })),
    });
    globalThis.shinobiMissions.push({
      id: '/mission/' + mission.toLowerCase().replaceAll(' ', '-'), name: mission, category: 'Tales Missions',
      requirements: ['Rank: At least Sannin'], objectives: [objective], rewards: [title], unlocks: [id],
      image: picture(folder, missionFile, 'mission'),
    });
  }
  const chakraMelee = 'Chakra, Melee, Instant.';
  const physicalMelee = 'Physical, Melee, Instant.';
  add('alliance-a', 'Shinobi War A (S)',
    'The Fourth Raikage uses his lightning cloak to gain speed and builds momentum for a decisive uppercut.',
    'The Speed of Lightning', 'Win 10 battles with Uzumaki Naruto or Raikage (S).', 'mission.jpg', [
      ['Version 2 Lightning Cloak', 'Unlocks A’s other skills and becomes Lightning Straight. Consecutive harmful skills add 15% dodge chance, up to 90%, and refresh the chance to dodge one enemy skill for 1 turn.', 0, 'cloak.png', 'Chakra, Instant.'],
      ['Shocking Rush', 'Deals 25 piercing damage and stuns the target’s non-affliction skills for 1 turn. Adds 10 damage to the next Rising Thundercut. Requires Version 2 Lightning Cloak.', 2, 'shocking-rush.png', chakraMelee, 'ninjutsu'],
      ['Vertical Lightning Chop', 'Deals 25 piercing damage that ignores invulnerability. Adds 10 damage to the next Rising Thundercut. Requires Version 2 Lightning Cloak.', 2, 'vertical-chop.png', chakraMelee, 'taijutsu'],
      ['Rising Thundercut', 'Destroys one enemy’s destructible defense and deals 10 damage plus any accumulated bonus. Resets the bonus and the cloak’s evasion stacks. Requires Version 2 Lightning Cloak.', 0, 'thundercut.png', chakraMelee, 'random'],
      ['Lightning Straight', 'Deals 25 damage to one enemy and adds 10 damage to the next Rising Thundercut.', 2, 'lightning-straight.png', chakraMelee, 'random'],
    ]);
  add('alliance-ohnoki', 'Shinobi War Ohnoki (S)',
    'The Third Tsuchikage shields his allies with a stone golem and tears through enemy defenses with Dust Release.',
    'The Will of Stone', 'Win 10 battles with Temari or Akatsuchi (S).', 'mission.webp', [
      ['Stone Golem Smash', 'Deals 25 damage to one enemy and disables the skill they used last turn for 1 turn. If the golem is destroyed, rebuilds it with 25 destructible defense instead.', 1, 'golem-smash.png', physicalMelee, 'bloodline'],
      ['Stone Golem Guardian', 'For 2 turns, redirects enemy damage from one ally to the living golem, and Ohnoki gains 50% unpierceable damage reduction. Invisible on the first turn. If the golem is destroyed, rebuilds it with 35 destructible defense instead, and this skill’s cooldown is reduced by 2 turns.', 3, 'golem-guardian.png', 'Physical, Instant.', 'ninjutsu', 'random'],
      ['Dust Release: Massive Cube', 'Destroys all enemy destructible defense and deals 30 piercing damage to each enemy that cannot be reduced, or 35 while the golem lives. On Ohnoki’s next turn, Skyscraper costs 1 random chakra instead of 1 genjutsu.', 3, 'massive-cube.png', 'Chakra, Instant, Ranged.', 'genjutsu', 'random', 'random'],
      ['Dust Release: Skyscraper', 'Marks one enemy for 1 turn. When the mark ends, destroys their destructible defense and deals 65 piercing damage that cannot be reduced. This skill is cancelled if the enemy becomes invulnerable or Ohnoki is stunned before the mark ends. If it defeats the target, rebuilds the golem with 15 destructible defense.', 5, 'skyscraper.png', 'Chakra, Ranged, Control.', 'bloodline', 'ninjutsu', 'genjutsu'],
      ['Passive: Stone Golem', 'Ohnoki starts with a Stone Golem with 15 destructible defense. If it is destroyed, his first two skills rebuild it.', 0, 'golem.png', 'Physical, Instant.'],
    ], 'fighter-portrait.jpg');
})();
