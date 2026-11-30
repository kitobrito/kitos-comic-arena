'use strict';

(() => {
    function create({ opponent, skills, responsive = false }) {
        const panel = document.createElement('div');
        panel.className = responsive ? 'bs-panel bs-panel-responsive' : 'bs-panel';
        panel.innerHTML = '<i class="bs-rod" aria-hidden="true"></i><div class="bs-paper" aria-hidden="true"></div>'
            + '<div class="bs-tabs" role="group" aria-label="Battle information">'
            + '<button type="button" class="bs-tab" data-bs-tab="opp">Opponent</button>'
            + '<button type="button" class="bs-tab" data-bs-tab="skill">Skill</button></div>';
        panel.append(...[opponent, skills].filter(Boolean));
        const tabs = [...panel.querySelectorAll('[data-bs-tab]')];
        function select(view) {
            panel.dataset.show = view;
            for (const tab of tabs) {
                const selected = tab.dataset.bsTab === view;
                tab.classList.toggle('on', selected);
                tab.setAttribute('aria-pressed', String(selected));
            }
        }
        for (const tab of tabs) tab.addEventListener('click', () => select(tab.dataset.bsTab));
        select('opp');
        return { panel, select };
    }

    globalThis.BattleScrollPanel = { create };
})();
