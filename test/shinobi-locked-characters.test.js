'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const repo = path.resolve(__dirname, '..');
const arena = path.join(repo, '.shinobi-arena');
const contentFiles = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8')
  .match(/const fighterContentFiles = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(name => name.slice(1, -1));
for (const file of ['roster-data.js', 'skill-range.js', 'mission-data.js', ...contentFiles, 'character-edits.js',
  'combat-kits.js', 'combat.js', 'missions.js']) {
  require(path.join(arena, file));
}

const roster = globalThis.shinobiRoster.roster;
const missions = globalThis.ShinobiMissions;
const nameOf = id => roster.find(fighter => fighter.id === id)?.name;

// The December 14 list: the only characters that need a mission (or the store) to unlock. Gyuki and then Kurama
// joined it with their missions later the same day, Naruto Uzumaki (Kurama Chakra Mode II) on December 15 and
// Gedo Mazo on December 19, and Kushimaru Kuriarare (Reanimated) after his December 19 rework (kito).
const decemberFourteen = ['Chomei', 'Saiken', 'Kokuo', 'Son Goku', 'Isobu', 'Matatabi', 'Shukaku', 'True Form Sasori (S)',
  'Kazekage Puppeteer Sasori (S)', 'Mother and Father Puppeteer Chiyo (S)', 'Edo Tensei Pakura (S)', 'Drunken Lee',
  'The Reaper of Death', 'Edo Tensei Sharingan Madara (S)', 'Edo Tensei Rinnegan Madara (S)', 'Eight-Headed Serpent (S)',
  'White Snake Orochimaru (S)', 'Fukasaku (S)', 'Shima (S)', 'Hatake Kakashi (S)', 'Monster Form Kakuzu (S)',
  'Bird Mask ANBU Captain', 'Boar Masked ANBU Captain', 'Zo', 'Uchiha Obito (S)', 'Rehabilitated Obito (S)',
  'Ten-Tailed Obito (S)', 'Serious Tobi (S)', 'Chiriku (S)', 'Goofy Tobi (S)', 'Twin Dragons Might Guy',
  'Shinobi War Might Guy (S)', '5th Gate Rock Lee', 'Hoshigaki Kisame (S)', 'Shark Form Kisame (S)', 'Uchiha Itachi',
  'Edo Tensei Torune Aburame (S)', 'Shinobi War Darui (S)', 'Shinobi War Ohnoki (S)', 'Shinobi War A (S)',
  'Edo Tensei Susanoo Madara (S)', 'Edo Tensei Wood Style Madara (S)'];
const lockedNames = [...decemberFourteen, 'Gyuki', 'Kurama', 'Naruto Uzumaki (Kurama Chakra Mode II)', 'Gedo Mazo',
  'Might Guy (8th Gate)', 'Sasuke Uchiha (Akatsuki)', 'Edo Tensei Kuriarare (S)', 'Juubi - Ten-Tails',
  'Kinkaku (Edo Tensei Kyuubi)'];

test('only the December 14 list is locked, and each one has a mission', () => {
  assert.equal(decemberFourteen.length, 42);
  assert.equal(lockedNames.length, 51);
  assert.deepEqual([...missions.newCharacters].map(nameOf).sort(), [...lockedNames].sort());
  for (const id of missions.newCharacters) {
    assert.ok(missions.required(id).length, `${nameOf(id)} has a mission`);
    assert.ok(!missions.owned(id), `${nameOf(id)} starts locked`);
  }
  for (const id of missions.missionOnlyCharacters) assert.ok(missions.newCharacters.has(id), nameOf(id));
});

test('everyone owns every other character, including the ones taken off the list', () => {
  const freed = ['/chars/young-kushina', '/chars/young-nagato-(s)', '/chars/shinobi-alliance-tsunade-(s)',
    '/chars/edo-tensei-yugito-(s)', '/chars/shinobi-alliance-kankuro-(s)', '/chars/chiyo-(s)', '/chars/rock-lee',
    '/chars/hyuuga-neji'];
  for (const id of freed) {
    assert.ok(nameOf(id), id);
    assert.ok(!missions.newCharacters.has(id) && !missions.missionOnlyCharacters.has(id), id);
    assert.ok(missions.owned(id), id);
  }
  const owned = roster.filter(fighter => !missions.newCharacters.has(fighter.id));
  assert.ok(owned.every(fighter => missions.owned(fighter.id)));
  assert.equal(owned.length + lockedNames.length, roster.length);
});

test('the store sells every locked character except the mission-only ones', () => {
  const router = fs.readFileSync(path.join(repo, 'shinobi-router.cjs'), 'utf8');
  assert.match(router, /const hasAdminUnlock = user => String\(user\?\.role \?\? ''\)\.trim\(\)\.toLowerCase\(\) === 'admin';/);
  assert.doesNotMatch(router, /unlockAll && !missionOnlyCharacters/);
  assert.equal(missions.missionOnlyCharacters.size, 8);
  for (const name of ['Drunken Lee', 'Serious Tobi (S)']) {
    const id = roster.find(fighter => fighter.name === name).id;
    assert.ok(!missions.missionOnlyCharacters.has(id), `${name} can also be bought`);
  }
});

test('an admin account has every character unlocked, mission-only ones included', () => {
  const profile = globalThis.ShinobiProfile;
  try {
    globalThis.ShinobiProfile = { account: { unlockAll: true } };
    for (const id of missions.newCharacters) assert.ok(missions.unlocked(id), nameOf(id));
    globalThis.ShinobiProfile = { account: { unlockAll: false } };
    for (const id of missions.newCharacters) assert.ok(!missions.unlocked(id), nameOf(id));
  } finally {
    globalThis.ShinobiProfile = profile;
  }
});

test('the news post lists exactly the locked characters and runs on startup', () => {
  const { paragraphs } = require(path.join(repo, 'shinobi-locked-characters-news.cjs'));
  const list = paragraphs.find(text => text.startsWith('The full list'));
  for (const name of decemberFourteen) assert.ok(list.includes(name), name);
  assert.equal(list.split(', ').length + 1, decemberFourteen.length, 'no extra names');
  for (const name of ['Young Kushina', 'Drunken Lee', 'Serious Tobi (S)']) assert.ok(paragraphs.join(' ').includes(name), name);
  const server = fs.readFileSync(path.join(repo, 'server.js'), 'utf8');
  assert.match(server, /require\('\.\/shinobi-locked-characters-news\.cjs'\)\(newsPostsCollection, appStateCollection, ObjectId\)/);
  const ids = fs.readdirSync(repo).filter(file => /^shinobi-.*-news\.cjs$/.test(file))
    .map(file => fs.readFileSync(path.join(repo, file), 'utf8').match(/const id = '([0-9a-f]{24})'/)?.[1]).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, 'every news post has its own id');
});
