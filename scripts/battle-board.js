'use strict';

(() => {
    function healthMetrics(unit, { banished = false, defaultMaxHp = 100 } = {}) {
        const rawHp = banished ? 0 : Number(unit?.hp);
        const maxHp = Number(unit?.maxHp);
        const rawCap = Number(unit?.hpCap);
        const unitMaxHp = Number.isFinite(maxHp) ? Math.max(1, Math.ceil(maxHp)) : defaultMaxHp;
        const cap = Number.isFinite(rawCap) ? Math.ceil(rawCap) : unitMaxHp;
        const displayMaxHp = Math.max(1, unitMaxHp, cap);
        const hp = Math.max(0, Math.min(displayMaxHp, Number.isFinite(rawHp) ? Math.ceil(rawHp) : displayMaxHp));
        const hpCap = Math.max(0, Math.min(displayMaxHp, cap));
        return { hp, hpCap, displayMaxHp };
    }

    const formatHealth = (hp, hpCap, displayMaxHp) => `${hp}/${Math.min(hpCap, displayMaxHp)}`;

    function createHealthBar(label, unit) {
        const { hp, hpCap, displayMaxHp } = healthMetrics(unit);
        const container = document.createElement('div');
        container.className = 'health-bar-container';
        container.setAttribute('role', 'meter');
        container.setAttribute('aria-label', label);
        container.setAttribute('aria-valuemin', '0');
        container.setAttribute('aria-valuemax', String(displayMaxHp));
        container.setAttribute('aria-valuenow', String(hp));
        container.setAttribute('aria-valuetext', formatHealth(hp, hpCap, displayMaxHp));
        const bar = document.createElement('div');
        bar.className = 'health-bar';
        bar.style.width = `${100 * hp / displayMaxHp}%`;
        container.append(bar);
        return container;
    }

    function bindHud(root) {
        return {
            ready: root.querySelector('[data-battle-ready]'),
            readySection: root.querySelector('[data-battle-turn-controls]'),
            chakra: root.querySelector('[data-battle-chakra]'),
            exchange: root.querySelector('[data-battle-exchange]'),
            clock: root.querySelector('[data-battle-clock]'),
            clockBar: root.querySelector('[data-battle-clock-bar]'),
            clockSeconds: root.querySelector('[data-battle-clock-seconds]'),
        };
    }

    function renderTurnClock({ clockBar, clockSeconds }, timing, maxWidth) {
        if (clockBar?.tagName === 'PROGRESS') clockBar.value = timing.ratio;
        else if (clockBar) clockBar.style.width = `${Math.max(0, Math.round(maxWidth * timing.ratio))}px`;
        if (clockSeconds) clockSeconds.textContent = String(timing.seconds);
    }

    function healthChange(previous, current) {
        const previousHp = Number(previous?.hp);
        const currentHp = Number(current?.hp);
        const delta = previous ? Math.max(0, currentHp || 0) - Math.max(0, previousHp || 0) : 0;
        const wasAlive = previous && previous.alive !== false && (!Number.isFinite(previousHp) || previousHp > 0);
        const isDead = current && (current.alive === false || (Number.isFinite(currentHp) && currentHp <= 0));
        return { delta, died: Boolean(wasAlive && isDead) };
    }

    function fighterCards(team) {
        return team ? [...team.querySelectorAll('[data-battle-fighter]')] : [];
    }

    function fighterPortrait(card) {
        return card.querySelector('[data-battle-portrait]');
    }

    function setFighterTarget(card, { selecting = false, legal = false, blind = false } = {}) {
        card.classList.toggle('targetable', selecting && legal);
        card.classList.toggle('target-invalid', selecting && !legal);
        card.classList.toggle('blind-random-target', selecting && legal && blind);
        const portrait = fighterPortrait(card);
        if (portrait?.tagName === 'BUTTON') portrait.disabled = selecting && !legal;
    }

    globalThis.BattleBoard = { healthMetrics, formatHealth, createHealthBar, bindHud, renderTurnClock, healthChange, fighterCards, fighterPortrait, setFighterTarget };
})();
