'use strict';

const { isAdmin } = require('./permissions.cjs');
const { sora, refreshSoraSprite } = require('./sora.cjs');
const { LAUNCH_KEY } = require('./launch.cjs');

const RELEASE = 'fantasy-arena-public-release';
const AUTHOR = 'The_Supreme_King';
const STARTING_POINTS = 100;
const PROGRESS_FIELDS = ['ranked', 'peak', 'missions', 'characterUnlocks', 'astosTrial', 'fatChocobo', 'titanSummon', 'statsResetAt'];

function announcement(date, author, fighter) {
    const unlock = fighter.mission ? ` ${fighter.mission.text}` : ' Sora is available from the start.';
    return {
        key: RELEASE, title: 'Welcome to Fantasy Arena!', author, createdBy: author,
        date: date.slice(0, 10), createdAt: date,
        paragraphs: [
            'Welcome all to Fantasy Arena. Today is the big release of our game. Final Fantasy is a big part of my life, and after seeing so many different arenas, I thought to myself, hey, people love Final Fantasy, so I decided to have an arena made of it.',
            'Please give a big thank you to Kito for making this all possible. I wasn’t expecting animations in this game, but they’re a great touch and the UI system is amazing!',
            'With the game fully out, everyone, including testers, starts fresh in Fantasy Arena. Complete missions to unlock characters. Only Ranked and Quick battles count toward mission progress. Everyone starts with 100 Character Unlock Points.',
            'Now without further ado, PLEASE ENJOY YOURSELVES! The game is free to play, and we have a Discord for everyone to hang out.',
            'To celebrate the release, we decided to add one guest character who fits the theme. Everyone welcome SORA FROM KINGDOM HEARTS!',
        ],
        sections: [{
            character: 'sora',
            text: 'Sora links Upward Slash, Rising Thrust, and Downward Slash into a Keyblade combo. He cycles through Fire, Thunder, and Blizzard, and Sealing The Keyhole banishes a marked target for two turns.' + unlock,
        }],
        link: { text: 'View Sora in Characters & Skills', href: '/fantasy/characters?character=sora' },
    };
}

async function launchPublicRelease({ users, appState, madeCharacters, news, session, now = () => new Date() }) {
    return session.withTransaction(async () => {
        const options = { session };
        const launch = await appState.findOne({ key: LAUNCH_KEY }, options);
        if (launch?.release === RELEASE) return false;
        const account = await users.findOne({ username: AUTHOR }, options);
        if (!isAdmin(account)) throw new Error('Fantasy Arena release requires the requested administrator account.');
        const date = now();
        const at = date.toISOString();
        const filter = { $or: PROGRESS_FIELDS.map(field => ({ [`finalFantasyArena.${field}`]: { $exists: true } })) };
        const backup = Object.fromEntries(PROGRESS_FIELDS.map(field => [field, `$finalFantasyArena.${field}`]));
        await users.updateMany(filter, [
            { $set: { fantasyArenaPlaytestBackup: backup } },
            { $unset: PROGRESS_FIELDS.map(field => `finalFantasyArena.${field}`) },
            { $set: {
                'finalFantasyArena.statsResetAt': date,
                'finalFantasyArena.characterUnlocks': { points: STARTING_POINTS },
            } },
        ], options);

        const soraKey = { _id: 'approval-sora' };
        const stored = await madeCharacters.findOne(soraKey, options);
        const fighter = refreshSoraSprite(stored?.fighter?.id === sora.id ? stored.fighter : sora);
        if (stored?.status !== 'live') {
            await madeCharacters.updateOne(soraKey, {
                $set: { fighter, kind: 'new', status: 'live', launchedAt: at, launchedBy: account.username },
                $unset: { batch: '', releaseAt: '' },
                $inc: { revision: 1 },
            }, { ...options, upsert: true });
        }
        await news.updateOne({ _id: RELEASE }, {
            $setOnInsert: announcement(at, account.username, fighter),
        }, { ...options, upsert: true });

        await appState.updateOne({ key: LAUNCH_KEY }, {
            $set: { launched: true, maintenance: false, release: RELEASE, updatedAt: date, updatedBy: account.username },
            $inc: { revision: 1 },
        }, { ...options, upsert: true });
        return true;
    });
}

module.exports = { RELEASE, AUTHOR, STARTING_POINTS, announcement, launchPublicRelease };
