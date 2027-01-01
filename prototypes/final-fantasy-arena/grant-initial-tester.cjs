'use strict';

const invites = [
    { username: 'AceOfQuinns', createdAt: new Date('2026-12-10T07:08:15.562Z') },
    { username: 'dymcks', createdAt: new Date('2026-12-28T23:46:42.277Z') },
    { username: 'AceHunterIce', createdAt: new Date('2026-12-29T00:36:09.101Z') },
    // An exact, unique username limited to accounts that already existed when the invite was requested.
    { username: 'KingShuichii', createdAt: { $lte: new Date('2026-12-30T08:07:43.253Z') } },
];

module.exports = async function grantInitialTester(users) {
    // Match the existing accounts. An explicit admin decision takes precedence on every deploy.
    const result = await users.updateMany(
        { $or: invites, finalFantasyArenaTester: { $exists: false } },
        { $set: { finalFantasyArenaTester: true } }
    );
    if (result?.modifiedCount) {
        const active = await users.countDocuments({ $or: invites, finalFantasyArenaTester: true });
        console.info('Fantasy Arena tester invites active: %d/%d', active, invites.length);
    }
};
