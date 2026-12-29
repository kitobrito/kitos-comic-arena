'use strict';

/** One anonymous result per match. The match ID makes saving safe to retry. */
async function saveResult(collection, match) {
    const winner = match.game.winner;
    await collection.updateOne({ _id: match.id }, {
        $setOnInsert: {
            winningTeam: match.teams[winner],
            losingTeam: match.teams[1 - winner],
            withBot: match.players.some(player => player.bot),
        },
    }, { upsert: true });
}

/** Each side contributes one appearance per fighter, including both sides of a mirror match. */
async function readWinRates(collection) {
    const rows = await collection.aggregate([
        {
            $project: {
                withBot: 1,
                appearances: {
                    $concatArrays: [
                        { $map: { input: '$winningTeam', as: 'id', in: { id: '$$id', won: 1 } } },
                        { $map: { input: '$losingTeam', as: 'id', in: { id: '$$id', won: 0 } } },
                    ],
                },
            },
        },
        { $unwind: '$appearances' },
        {
            $group: {
                _id: '$appearances.id',
                wins: { $sum: '$appearances.won' },
                games: { $sum: 1 },
                playerWins: { $sum: { $cond: ['$withBot', 0, '$appearances.won'] } },
                playerGames: { $sum: { $cond: ['$withBot', 0, 1] } },
            },
        },
    ]).toArray();
    return rows.map(({ _id, wins, games, playerWins, playerGames }) => ({
        id: _id,
        players: { wins: playerWins, games: playerGames },
        all: { wins, games },
    }));
}

module.exports = { saveResult, readWinRates };
