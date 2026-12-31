'use strict';

function game(id, label, round, index, bestOf, players = [null, null], sources = []) {
    return { id, label, round, index, players, sources, state: 'waiting', score: [0, 0], games: [], game: 1, bestOf,
        banned: [[], []], banInput: [null, null], teamInput: [null, null] };
}

function single(event, entrants) {
    const rounds = Math.log2(entrants.length);
    return Array.from({ length: rounds }, (_, round) => Array.from({ length: entrants.length >> (round + 1) }, (_, index) =>
        game((round + 1) + '-' + (index + 1), round === rounds - 1 ? 'Final' : 'Round ' + (round + 1),
            round, index, round === rounds - 1 ? event.rules.finals : round === rounds - 2 ? event.rules.semifinals : event.rules.series,
            round ? undefined : entrants.slice(index * 2, index * 2 + 2))));
}

const won = match => ({ id: match.id, outcome: 'winner' });
const lost = match => ({ id: match.id, outcome: 'loser' });

function double(event, entrants) {
    const upper = single(event, entrants);
    for (const [round, games] of upper.entries()) {
        for (const [index, match] of games.entries()) {
            match.label = 'Upper ' + (round + 1);
            if (round) match.sources = [won(upper[round - 1][index * 2]), won(upper[round - 1][index * 2 + 1])];
        }
    }
    const lower = [];
    const add = (sources, bestOf = event.rules.series) => {
        const level = lower.length;
        lower.push(sources.map((pair, index) => game('L' + (level + 1) + '-' + (index + 1), 'Lower ' + (level + 1), upper.length + level, index, bestOf, undefined, pair)));
    };
    add(Array.from({ length: entrants.length / 4 }, (_, index) => [lost(upper[0][index * 2]), lost(upper[0][index * 2 + 1])]));
    for (let index = 1; index < upper.length; index++) {
        let previous = lower.at(-1);
        const size = upper[index].length;
        add(Array.from({ length: size }, (_, slot) => [won(previous[slot]), lost(upper[index][size > 1 ? slot ^ 1 : slot])]),
            size === 1 ? event.rules.semifinals : event.rules.series);
        if (size > 1) {
            previous = lower.at(-1);
            add(Array.from({ length: size / 2 }, (_, slot) => [won(previous[slot * 2]), won(previous[slot * 2 + 1])]));
        }
    }
    const base = upper.length + lower.length;
    const final = game('GF-1', 'Grand final', base, 0, event.rules.finals, undefined, [won(upper.at(-1)[0]), won(lower.at(-1)[0])]);
    const reset = game('GF-2', 'Reset final', base + 1, 0, event.rules.finals);
    return [...upper, ...lower, [final], [reset]];
}

function roundRobin(event, entrants) {
    const ring = entrants.slice();
    return Array.from({ length: ring.length - 1 }, (_, round) => {
        const matches = Array.from({ length: ring.length / 2 }, (_, index) => game(
            'R' + (round + 1) + '-' + (index + 1), 'Round ' + (round + 1), round, index, event.rules.series,
            [ring[index], ring[ring.length - 1 - index]]));
        ring.splice(1, 0, ring.pop());
        return matches;
    });
}

function standings(event) {
    const matches = event.rounds.flat().filter(match => match.state === 'completed');
    const results = event.players.map(player => {
        const played = matches.filter(match => match.players.includes(player.name));
        const differential = played.reduce((total, match) => {
            const side = match.players.indexOf(player.name);
            return total + match.score[side] - match.score[1 - side];
        }, 0);
        return { name: player.name, wins: played.filter(match => match.winner === player.name).length, differential, seed: event.seeding.indexOf(player.name) };
    });
    // Ties use games won minus games lost, then the draw order published when the bracket locked.
    return results.sort((a, b) => b.wins - a.wins || b.differential - a.differential || a.seed - b.seed);
}

function build(event, entrants) {
    if (event.rules.structure === 'double') return double(event, entrants);
    if (event.rules.structure === 'round-robin') return roundRobin(event, entrants);
    return single(event, entrants);
}

module.exports = { build, standings };
