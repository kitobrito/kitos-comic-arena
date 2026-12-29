'use strict';

(() => {
    const buttons = [...document.querySelectorAll('[data-rates]')];
    const status = document.getElementById('ff-rates-status');
    const retry = document.getElementById('ff-rates-retry');
    const table = document.getElementById('ff-rates-table');
    const rows = table.tBodies[0];
    const empty = { games: 0, wins: 0 };
    const roster = window.FFArenaRoster.roster;
    const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
    const number = new Intl.NumberFormat();
    let selected = 'players';
    let stats = null;

    function render() {
        if (!stats) return;
        const fighters = roster.map(fighter => {
            const record = stats.get(fighter.id)?.[selected] || empty;
            return { fighter, record, rate: record.games ? record.wins / record.games : -1 };
        }).sort((a, b) => b.rate - a.rate || b.record.games - a.record.games || a.fighter.name.localeCompare(b.fighter.name));

        rows.replaceChildren(...fighters.map(({ fighter, record, rate }) => {
            const row = document.createElement('tr');
            const label = document.createElement('th');
            label.scope = 'row';
            const link = document.createElement('a');
            link.href = '/final-fantasy/characters?character=' + encodeURIComponent(fighter.id);
            const portrait = document.createElement('img');
            const src = /^(\/|https?:)/.test(fighter.portrait) ? fighter.portrait : '/final-fantasy-arena/' + fighter.portrait;
            portrait.src = src;
            portrait.alt = '';
            portrait.loading = 'lazy';
            link.append(portrait, fighter.name);
            label.append(link);
            row.append(label);
            for (const value of [rate < 0 ? '—' : percent.format(rate), number.format(record.wins), number.format(record.games)]) {
                row.insertCell().textContent = value;
            }
            return row;
        }));

        const hasGames = fighters.some(({ record }) => record.games > 0);
        status.textContent = selected === 'players'
            ? (hasGames ? 'Showing player-versus-player matches.' : 'No player-versus-player results recorded yet.')
            : (hasGames ? 'Showing player-versus-player matches and matches with matchmaking bots.' : 'No results recorded yet, including matches with matchmaking bots.');
        table.hidden = false;
    }

    async function load() {
        retry.hidden = true;
        status.textContent = 'Loading character win rates…';
        try {
            const response = await fetch('/final-fantasy-arena/api/win-rates', { cache: 'no-store' });
            if (!response.ok) throw new Error('Could not load win rates');
            const { characters } = await response.json();
            stats = new Map(characters.map(character => [character.id, character]));
            render();
        } catch {
            status.textContent = 'Win rates are unavailable right now.';
            retry.hidden = false;
        }
    }

    for (const button of buttons) {
        button.addEventListener('click', () => {
            selected = button.dataset.rates;
            for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
            render();
        });
    }
    retry.addEventListener('click', load);
    load();
})();
