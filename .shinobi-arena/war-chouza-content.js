'use strict';

(() => {
  const { roster, art } = globalThis.shinobiRoster;
  const id = '/chars/war-chouza';
  const name = 'Chouza Akimichi (Shinobi War)';
  const mission = 'Stand with the Alliance';
  const chakra = { random: 3, ninjutsu: 5, taijutsu: 11 };
  const picture = (file, kind) => ({ asset: art.push('art/war-chouza/' + file) - 1, kind, alt: '', title: '' });
  const skill = (name, description, cooldown, classes, file, ...costs) => ({
    name, description, cooldown, classes, chakra: '',
    images: [picture(file, 'skill'), ...costs.map(type => ({
      asset: chakra[type], kind: 'page-energy', alt: type, title: type,
    }))],
  });
  const instant = 'Physical, Instant.';
  const melee = 'Physical, Melee, Instant.';
  const chouji = roster.findIndex(fighter => fighter.id === '/chars/shinobi-alliance-chouji-(s)');
  roster.splice(chouji < 0 ? roster.length : chouji + 1, 0, {
    id,
    name,
    bio: 'An Akimichi clan veteran, Chouza uses his size and strength to protect his comrades and subdue dangerous enemies.',
    unlock: 'Mission: ' + mission,
    images: [picture('portrait.jpg', 'pageborda')],
    skills: [
      skill('Chouza Giant Multi-Size',
        'For 4 turns, Chouza gains 15 damage reduction, strengthens Titan Grapple and Gigantic Staff Sweep, and replaces Chouza Guard with Barrier Guard.',
        '5', instant, 'giant-multi-size.jpg', 'random'),
      skill('Titan Grapple',
        'Deals 25 damage to one enemy. For 1 turn, they cannot use helpful skills on their teammates. During Chouza Giant Multi-Size, deals 10 more damage and stuns their Physical and Chakra skills for 1 turn.',
        '2', melee, 'titan-grapple.jpg', 'taijutsu'),
      skill('Gigantic Staff Sweep',
        'Deals 20 damage to all enemies. During Chouza Giant Multi-Size, deals 5 more damage and makes all enemies deal 10 less non-affliction damage for 1 turn.',
        '2', melee, 'gigantic-staff-sweep.jpg', 'taijutsu', 'random'),
      skill('Chouza Guard',
        'For 1 turn, Chouza redirects harmful skills that target one chosen ally to himself and gains 50% unpierceable damage reduction.',
        '3', instant, 'chouza-guard.jpg', 'random'),
      skill('Barrier Guard',
        'For 3 turns, one enemy cannot target Chouza’s teammates with harmful skills. Each new harmful skill they use on Chouza shortens the barrier by 1 turn.',
        '4', melee, 'barrier-guard.jpg', 'ninjutsu'),
    ],
  });
  globalThis.shinobiMissions.push({
    id: '/mission/stand-with-the-alliance', name: mission, category: 'Tales Missions',
    requirements: ['Rank: At least ANBU'], rankGated: true,
    objectives: ['Win 8 battles with Akimichi Chouza (S).'],
    rewards: [name], unlocks: [id], image: picture('mission.jpg', 'mission'),
  });
})();
