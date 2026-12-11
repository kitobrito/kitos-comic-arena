'use strict';

// Mother and Father Puppeteer Chiyo (S): fights with the puppets of Sasori's mother and father. Each of her four
// skills turns into String Mastery for her next turn, which gives her 10 unpierceable damage reduction and lengthens
// the skill she just used by 1 turn (a 1-turn skill is cast again). Listed right before Ten Puppets Chiyo (S).
// Unlocked by "Mother and Father" (ANBU rank, one below Ten Puppets Chiyo (S)'s Jounin mission). Battle rules are in combat-kits.js.
(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/mother-and-father-puppeteer-chiyo-(s)';
  const missionName = 'Mother and Father';
  const chakra = { taijutsu: 11, bloodline: 24, ninjutsu: 5, genjutsu: 40, random: 3 };
  const picture = (file, kind) => ({
    asset: art.push('art/puppeteer-chiyo/' + file) - 1, kind, alt: '', title: '',
  });
  const skill = (name, description, cooldown, file, classes, ...costs) => ({
    name, description, cooldown: cooldown ? String(cooldown) : 'None', classes, chakra: costs.length ? '' : 'None',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });

  const chiyo = {
    id,
    name: 'Mother and Father Puppeteer Chiyo (S)',
    bio: 'Chiyo of the Sand, fighting with the puppets of Sasori\'s mother and father. Every technique leaves her ' +
      'chakra strings ready, so she can hold a puppet in place for one more turn.',
    unlock: 'Mission: ' + missionName,
    images: [picture('face.jpg', 'pageborda')],
    skills: [
      skill('Razor Cutting Wire',
        'Deals 20 piercing damage to one enemy each turn for 2 turns. Swaps to String Mastery for 1 turn.',
        1, 'razor-cutting-wire.jpg', 'Physical, Control, Ranged.', 'random', 'random'),
      skill('Wooden Spike Strip',
        'Deals 5 damage to all enemies. For 1 turn, any enemy that uses a new skill on Chiyo\'s team takes 15 ' +
        'piercing damage (once per turn). Swaps to String Mastery next turn.',
        1, 'wooden-spike-strip.jpg', 'Physical, Ranged, Instant.', 'random'),
      skill('Hug With Swords',
        'Chiyo targets herself or an ally for 1 turn. If a new enemy skill is used on them, it will be countered. ' +
        'If successful, the countered enemy is dealt 40 piercing damage and is executed if their health falls to ' +
        '10 HP or below. Swaps to String Mastery for 1 turn. This skill is invisible.',
        3, 'hug-with-swords.jpg', 'Physical, Instant.', 'random', 'random', 'random'),
      skill('Parental Protection',
        'Makes Chiyo and her allies gain 15 points of destructible defense for 1 turn. Swaps to String Mastery ' +
        'for 1 turn.',
        3, 'parental-protection.jpg', 'Physical, Instant.', 'random'),
      skill('String Mastery',
        'Chiyo gains 10 unpierceable damage reduction for 1 turn and extends the duration of her last used skill ' +
        'by 1 turn. A skill that lasts 1 turn is cast again. After Hug With Swords, String Mastery instead deals ' +
        '20 piercing damage to one enemy, who is executed if their health falls to 10 HP or below.',
        0, 'string-mastery.jpg', 'Physical, Instant, Ranged.'),
    ],
  };
  // Listed right before Ten Puppets Chiyo (S) (the old Chiyo (S)).
  const before = roster.findIndex(fighter => fighter.id === '/chars/chiyo-(s)');
  roster.splice(before >= 0 ? before : roster.length, 0, chiyo);

  globalThis.shinobiMissions.push({
    id: '/mission/mother-and-father',
    name: missionName,
    category: 'Shippuuden Missions',
    requirements: ['Rank: At least ANBU'],
    objectives: ['Win 8 battles with Haruno Sakura (S), Kankuro or Gaara Rehabilitated.'],
    rewards: ['Mother and Father Puppeteer Chiyo (S)'],
    unlocks: [id],
    image: picture('mission.webp', 'mission'),
  });
})();
