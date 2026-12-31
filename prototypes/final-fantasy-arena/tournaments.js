'use strict';

(() => {
    const root = '/fantasy-arena/tournament-api/';
    const status = document.querySelector('#ft-status');
    const content = document.querySelector('#ft-content');
    const tabs = [...document.querySelectorAll('[data-view]')];
    const notices = document.querySelector('#ft-notices');
    const params = new URLSearchParams(location.search);
    const selectedProfile = params.get('player');
    const selectedEvent = params.get('tournament');
    let data = null;
    let eligible = [];
    let hostCatalog = [];
    let categories = [];
    let view = selectedProfile || params.get('view') === 'record' ? 'rewards' : 'available';
    let openId = selectedEvent;
    let pageRevision;
    let busy = false;
    let heartbeatId;
    let choices = [];
    let bracketEvent = null;
    let sort = 'championships';
    let scope = 'lifetime';
    const stateNames = { scheduled: 'Scheduled', registration: 'Registration open', ready: 'Ready check',
        active: 'Active', completed: 'Completed', cancelled: 'Cancelled', waiting: 'Waiting for opponents',
        ban: 'Blind bans', team: 'Team selection', starting: 'Starting battle', battle: 'In battle', review: 'Under review', skipped: 'Unused' };
    const structures = { single: 'Single elimination', double: 'Double elimination', 'round-robin': 'Round robin' };
    const labels = { available: 'Available tournaments', upcoming: 'Upcoming tournaments', active: 'Active tournaments',
        mine: 'My tournaments', history: 'Tournament history', leaderboard: 'Tournament leaderboard', rewards: 'Tournament rewards' };
    const el = (tag, text, className) => {
        const node = document.createElement(tag);
        if (text != null) node.textContent = text;
        if (className) node.className = className;
        return node;
    };
    const href = (text, url) => { const node = el('a', text, 'ft-button'); node.href = url; return node; };
    const button = (text, action) => { const node = el('button', text); node.type = 'button'; node.addEventListener('click', action); return node; };
    const date = value => new Date(value).toLocaleString();
    const portrait = path => typeof path === 'string' && /^(?:art|editor\/art)\//.test(path) ? '/fantasy-arena/' + path : '';
    const avatar = path => typeof path === 'string' && /^\/(?!\/)/.test(path) ? path : '';

    async function api(path = '', payload) {
        const response = await fetch(root + path, { cache: 'no-store', ...(payload === undefined ? {} : {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        }) });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) throw new Error(result?.error || 'The tournament service couldn’t complete your request. Try again shortly.');
        return result;
    }

    function report(message) { status.textContent = message; }

    function renderTimers() {
        for (const node of document.querySelectorAll('[data-deadline]')) {
            const seconds = Math.max(0, Math.ceil((Number(node.dataset.deadline) - Date.now()) / 1000));
            node.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
        }
    }
    function clock(deadline) { const node = el('strong'); node.dataset.deadline = deadline; return node; }

    async function action(id, name, payload, trigger) {
        if (busy) return;
        busy = true;
        if (trigger) trigger.disabled = true;
        const inlineError = trigger?.form?.querySelector('[data-create-error]')
            ?? trigger?.closest('[data-pick-team]')?.querySelector('[role=alert]');
        if (inlineError) inlineError.hidden = true;
        try {
            await api(id ? id + '/' + name : '', payload);
            report('Saved.');
            if (name === 'create') { view = 'mine'; openId = null; }
            pageRevision = null;
            await update(true);
        } catch (err) {
            if (inlineError) {
                inlineError.textContent = err.message;
                inlineError.hidden = false;
            } else report(err.message);
        }
        finally { busy = false; if (trigger) trigger.disabled = false; }
    }

    function picker(options, limit, selected, change) {
        const grid = el('div', '', 'ft-roster');
        for (const item of options) {
            const tile = button(item.name, () => {
                const index = selected.indexOf(item.id);
                if (index >= 0) selected.splice(index, 1);
                else if (selected.length < limit) selected.push(item.id);
                else return;
                tile.setAttribute('aria-pressed', String(selected.includes(item.id)));
                change?.();
            });
            tile.className = 'ft-fighter';
            tile.setAttribute('aria-pressed', String(selected.includes(item.id)));
            const src = portrait(item.portrait);
            if (src) { const img = el('img'); img.src = src; img.alt = ''; tile.prepend(img); }
            grid.append(tile);
        }
        return grid;
    }

    function combinationPicker(container, combinations) {
        const selected = [];
        const current = el('p', '', 'ft-help');
        current.setAttribute('aria-live', 'polite');
        const saved = el('ul', '', 'ft-history');
        const key = team => team.slice().sort().join('|');
        const names = team => team.map(id => hostCatalog.find(fighter => fighter.id === id).name).join(', ');
        const add = button('Ban this combination', () => {
            combinations.push(selected.splice(0));
            render();
        });
        const slot = el('div');
        const updateSelection = () => {
            add.disabled = selected.length < 2 || combinations.some(team => key(team) === key(selected));
            current.textContent = selected.length ? 'Selected · ' + names(selected) : 'Pick two or three fighters.';
        };
        function render() {
            slot.replaceChildren(picker(hostCatalog, 3, selected, updateSelection));
            saved.replaceChildren(...combinations.map((team, index) => {
                const row = el('li');
                const remove = button('Remove ban', () => { combinations.splice(index, 1); render(); });
                remove.setAttribute('aria-label', 'Remove ban for ' + names(team));
                row.append(el('span', names(team)), remove);
                return row;
            }));
            saved.hidden = !combinations.length;
            updateSelection();
        }
        container.append(slot, current, add, saved);
        render();
    }

    function categoryControls(container) {
        return categories.map(({ id, label, help }) => {
            const wrapper = el('div');
            const field = el('label', label);
            const select = el('select');
            select.setAttribute('aria-label', label);
            const hint = el('p', help, 'ft-help');
            hint.id = 'ft-limit-' + id;
            select.setAttribute('aria-describedby', hint.id);
            for (const [value, title] of [['', 'No limit'], ['2', 'Max 2'], ['1', 'Max 1'], ['0', 'None allowed']]) {
                const item = el('option', title);
                item.value = value;
                select.append(item);
            }
            field.append(select);
            const fighters = el('details', '', 'ft-category-members');
            fighters.append(el('summary', 'Fighters that count'), el('p', hostCatalog.filter(fighter => fighter.categories?.includes(id))
                .map(fighter => fighter.name).join(', ') || 'No current fighters.'));
            wrapper.append(field, hint, fighters);
            container.append(wrapper);
            return { id, select };
        });
    }

    function form() {
        const wrapper = document.querySelector('#ft-create').content.cloneNode(true);
        const form = wrapper.querySelector('form');
        const showGroup = (node, visible) => {
            node.hidden = !visible;
            for (const field of node.querySelectorAll('input, select')) field.disabled = !visible;
        };
        form.querySelectorAll('[data-admin]').forEach(node => showGroup(node, data.admin));
        form.querySelectorAll('[data-expanded]').forEach(node => showGroup(node, data.expanded));
        const fields = form.elements;
        if (data.admin) form.querySelector('h2').after(button(data.expanded ? 'Disable expanded formats' : 'Enable expanded formats', async () => {
            try {
                const result = await api('formats', { expanded: !data.expanded });
                data.expanded = result.expanded;
                form.querySelectorAll('[data-expanded]').forEach(node => showGroup(node, data.expanded));
                const control = form.querySelector('h2 + button');
                control.textContent = data.expanded ? 'Disable expanded formats' : 'Enable expanded formats';
            } catch (error) { report(error.message); }
        }));
        const accessHelp = {
            public: 'Public tournaments are open to anyone who meets the entry requirements.',
            private: 'Players can find this tournament, and they need the password to register.',
            invite: 'Only players you list can find and join this tournament.',
        };
        const presetHelp = {
            quick: 'Four players, one game per matchup. Players choose any legal team before each match.',
            chunin: 'Eight players each register nine fighters. Both players secretly ban one rival fighter before picking their teams.',
            survival: 'Eight players each register nine fighters. Fighters from a winning team can’t be reused later in the tournament. There are no blind bans.',
        };
        function updateAccess() {
            form.querySelector('#ft-access-help').textContent = accessHelp[fields.access.value];
            form.querySelectorAll('[data-for-access]').forEach(node => showGroup(node, node.dataset.forAccess === fields.access.value));
        }
        const updatePreset = () => { form.querySelector('#ft-preset-help').textContent = presetHelp[fields.preset.value]; };
        fields.access.addEventListener('change', updateAccess);
        fields.preset.addEventListener('change', updatePreset);
        updateAccess();
        updatePreset();
        const restrictions = { banned: [], mandatory: [], prohibited: [] };
        form.querySelector('#ft-host-ban').append(picker(hostCatalog, hostCatalog.length, restrictions.banned));
        form.querySelector('#ft-host-mandatory').append(picker(hostCatalog, 3, restrictions.mandatory));
        combinationPicker(form.querySelector('#ft-host-combination'), restrictions.prohibited);
        const caps = categoryControls(form.querySelector('#ft-host-caps'));
        form.addEventListener('submit', event => {
            event.preventDefault();
            const values = Object.fromEntries(new FormData(form));
            const payload = { ...restrictions, categoryCaps: caps.filter(({ select }) => select.value !== '')
                .map(({ id, select }) => ({ categories: [id], max: Number(select.value) })) };
            for (const key of ['preset', 'name', 'description', 'access', 'password', 'exhaustion', 'structure', 'recurrence']) if (values[key]) payload[key] = values[key];
            if (values.spectators) payload.spectators = values.spectators === 'public';
            for (const key of ['startsAt', 'registrationEnds']) if (values[key]) payload[key] = new Date(values[key]).toISOString();
            for (const key of ['size', 'minRank', 'maxRank', 'minUnlocked', 'readySeconds', 'banSeconds', 'teamSeconds', 'gameMinutes',
                'graceSeconds', 'series', 'semifinals', 'finals', 'poolSize', 'rosterSize', 'bans']) {
                if (values[key]) payload[key] = Number(values[key]);
            }
            for (const key of ['copyRestriction', 'rebanEachGame', 'official']) payload[key] = Boolean(values[key]);
            if (values.invites) payload.invites = values.invites.split(',').map(name => name.trim()).filter(Boolean);
            void action(null, 'create', payload, form.querySelector('[type=submit]'));
        });
        return wrapper;
    }

    function teamRuleSummary(rules) {
        const names = list => list.map(id => [...rules.catalog, ...hostCatalog].find(fighter => fighter.id === id)?.name ?? id).join(', ');
        const limits = [];
        if (rules.banned?.length) limits.push('Banned fighters · ' + names(rules.banned));
        if (rules.mandatory?.length) limits.push('Required on every team · ' + names(rules.mandatory));
        for (const team of rules.prohibited ?? []) limits.push('Can’t play together · ' + names(team));
        for (const cap of rules.categoryCaps ?? []) {
            const label = cap.categories.map(id => categories.find(category => category.id === id)?.label ?? id).join(' or ');
            limits.push(label + ' · ' + (cap.max ? 'max ' + cap.max + ' per team' : 'none allowed'));
        }
        if (!limits.length) return null;
        const details = el('details', '', 'ft-setup-group');
        details.open = true;
        const list = el('ul', '', 'ft-history');
        list.append(...limits.map(line => el('li', line)));
        details.append(el('summary', 'Character bans and team rules'), list);
        return details;
    }

    function card(event) {
        const box = el('article', '', 'ft-card');
        box.append(el('span', event.official ? 'Official' : 'Community', 'ft-label' + (event.official ? ' ft-official' : '')),
            el('h2', event.name), el('p', stateNames[event.state]),
            el('p', event.players.filter(player => !player.reserve).length + ' / ' + event.rules.size + ' registered'),
            el('p', 'Hosted by ' + event.host),
            el('small', structures[event.rules.structure] + ' · Best of ' + event.rules.series + ' · ' + date(event.startsAt)));
        box.append(el('p', event.official ? event.rules.rewards[0] + ' Points for first place' : 'Community record'));
        box.append(button('View tournament', () => { openId = event._id; bracketEvent = null; pageRevision = null; void update(true); }));
        return box;
    }

    function matchBox(event, match) {
        const box = el('article', '', 'ft-match');
        for (const [side, name] of match.players.entries()) {
            const player = event.players.find(entry => entry.name === name);
            const ended = match.state === 'completed';
            const row = el('div', '', 'ft-player' + (ended ? (name === match.winner ? ' ft-winner' : ' ft-eliminated') : ''));
            const src = avatar(player?.avatar);
            if (src) { const img = el('img'); img.src = src; img.alt = ''; row.append(img); }
            row.append(el('span', (name || 'To be determined') + ' · ' + match.score[side]));
            if (data.admin && event.rules.structure === 'single' && match.players.every(Boolean) && !['completed', 'waiting'].includes(match.state)) {
                row.append(button('Disqualify ' + name, e => {
                    const reason = window.prompt('Reason for disqualifying ' + name);
                    if (reason?.trim()) void action(event._id, 'disqualify', { matchup: match.id, player: name, reason }, e.currentTarget);
                }));
            }
            box.append(row);
        }
        box.append(el('small', stateNames[match.state] + ' · Best of ' + match.bestOf));
        if (match.games.length) {
            const history = el('details');
            history.append(el('summary', 'Previous games'));
            for (const game of match.games) {
                const names = game.teams?.map(team => team.map(id => event.rules.catalog.find(fighter => fighter.id === id)?.name ?? id).join(', ')).join(' vs. ');
                history.append(el('p', game.winner + ' won. ' + (names ?? '')));
            }
            box.append(history);
        }
        return box;
    }

    function detail(event, audit) {
        const panel = el('section', '', 'ft-panel');
        panel.append(button('Back to tournaments', () => { openId = null; pageRevision = null; void update(true); }));
        panel.append(el('h2', event.name), el('p', event.description || null),
            el('p', stateNames[event.state] + ' · Hosted by ' + event.host + ' · Starts ' + date(event.startsAt)),
            el('p', event.rules.rosterSize ? event.rules.rosterSize + ' registered characters · ' + event.rules.bans + ' blind bans' : 'Standard three-character teams'),
            el('p', 'Player levels ' + event.rules.minRank + '–' + event.rules.maxRank + ' · ' + event.rules.minUnlocked + ' required unlocks · ' + event.rules.exhaustion + ' exhaustion'));
        if (event.champion) panel.append(el('p', 'Champion · ' + event.champion, 'ft-champion'));
        if (event.official) panel.append(el('p', 'Tournament Points · ' + event.rules.rewards.join(' / ')));
        const teamRules = teamRuleSummary(event.rules);
        if (teamRules) panel.append(teamRules);
        const me = event.players.find(player => player.name === data.user);
        if (event.state === 'ready') panel.append(clock(event.readyUntil));
        if (me && event.state === 'ready' && !me.ready && !me.reserve) panel.append(button('Confirm ready', e => void action(event._id, 'ready', {}, e.currentTarget)));
        if (me && ['registration', 'ready'].includes(event.state)) panel.append(button(me.reserve ? 'Leave reserve list' : 'Withdraw', e => void action(event._id, 'leave', {}, e.currentTarget)));
        if (!me && ['registration', 'ready'].includes(event.state)) {
            const selected = [];
            const registered = event.rules.rosterSize;
            const register = el('form', '', 'ft-form');
            const confirm = el('button', 'Register');
            confirm.type = 'submit';
            confirm.disabled = Boolean(registered);
            const password = el('input');
            if (event.access === 'private' && event.host !== data.user) {
                password.type = 'password'; password.required = true; password.maxLength = 72;
                password.setAttribute('aria-label', 'Tournament password');
                password.placeholder = 'Tournament password';
                register.append(password);
            }
            if (registered) {
                register.append(el('p', 'Choose ' + registered + ' eligible characters.'));
                const catalog = new Set(event.rules.catalog.map(fighter => fighter.id));
                register.append(picker(eligible.filter(fighter => catalog.has(fighter.id)), registered, selected,
                    () => { confirm.disabled = selected.length !== registered; }));
            }
            register.append(confirm);
            register.addEventListener('submit', e => {
                e.preventDefault();
                void action(event._id, 'register', { roster: selected, password: password.value }, confirm);
            });
            panel.append(register);
        }
        if (event.state === 'active' && me) {
            const match = event.rounds.flat().find(match => match.players.includes(me.name) && !['waiting', 'completed', 'skipped'].includes(match.state));
            if (match) addPreparation(event, match, panel);
        }
        if (data.admin && !['completed', 'cancelled'].includes(event.state)) panel.append(button('Cancel tournament', e => {
            const reason = window.prompt('Reason for cancelling');
            if (reason?.trim()) void action(event._id, 'cancel', { reason }, e.currentTarget);
        }));
        if (event.rounds.length) {
            const bracket = el('div', '', 'ft-bracket');
            bracket.setAttribute('aria-label', 'Tournament bracket');
            for (const [index, round] of event.rounds.entries()) {
                const col = el('section', '', 'ft-round');
                col.append(el('h3', round[0]?.label ?? 'Round ' + (index + 1)));
                round.forEach(match => col.append(matchBox(event, match)));
                bracket.append(col);
            }
            panel.append(bracket);
            if (event.standings) {
                const rank = el('ol', '', 'ft-history');
                rank.append(...event.standings.map(row => el('li', row.name + ' · ' + row.wins + ' wins · ' + row.differential + ' game difference')));
                panel.append(el('h3', 'Standings'), rank);
            }
            if (event.rules.rosterSize) {
                const rosters = el('details'); rosters.append(el('summary', 'Registered rosters'));
                for (const player of event.players) {
                    if (!player.pool) continue;
                    rosters.append(el('p', player.name + ' · ' + player.pool.map(id => event.rules.catalog.find(fighter => fighter.id === id)?.name ?? id).join(', ')));
                }
                panel.append(rosters);
            }
        } else if (event.players.length) panel.append(el('p', event.players.map(player => player.name + (player.reserve ? ' (reserve)' : '')).join(', ')));
        if (data.admin) {
            for (const match of event.rounds.flat().filter(entry => entry.state === 'review')) {
                const ruling = el('fieldset');
                ruling.append(el('legend', 'Match ' + match.id + ' under review'), el('p', match.reason));
                for (const winner of match.players) ruling.append(button('Advance ' + winner, e => {
                    const reason = window.prompt('Reason for this official ruling');
                    if (reason?.trim()) void action(event._id, 'adjudicate', { matchup: match.id, winner, reason }, e.currentTarget);
                }));
                panel.append(ruling);
            }
            if (audit?.length) {
                const history = el('details'); history.append(el('summary', 'Administrative history'));
                for (const entry of audit) history.append(el('p', date(entry.at) + ' · ' + entry.actor + ' · ' + entry.action + ' · ' + entry.reason));
                panel.append(history);
            }
        }
        return panel;
    }

    function addPreparation(event, match, panel) {
        panel.append(el('h3', 'Your matchup · ' + stateNames[match.state]), el('p', 'Game ' + match.game + ' · Series ' + match.score.join('–')));
        if (match.deadline) panel.append(clock(match.deadline));
        if (match.state === 'battle' || match.state === 'starting') panel.append(href('Enter or resume battle', '/fantasy-arena/?tournament=' + event._id));
        if (!['ban', 'team'].includes(match.state)) return;
        if (match.state === 'team') {
            const side = match.players.indexOf(data.user);
            const names = ids => ids.map(id => event.rules.catalog.find(fighter => fighter.id === id)?.name ?? id).join(', ');
            if (match.banned[side].length) panel.append(el('p', 'Banned · ' + names(match.banned[side]), 'ft-unavailable'));
            if (match.exhausted?.length) panel.append(el('p', 'Exhausted · ' + names(match.exhausted), 'ft-unavailable'));
        }
        if (match.submitted) { panel.append(el('p', 'Selection locked. Waiting for your opponent.')); return; }
        const limit = match.state === 'ban' ? event.rules.bans : 3;
        const allowed = match.state === 'ban' ? match.banChoices : match.available;
        const options = event.rules.catalog.filter(fighter => allowed.includes(fighter.id));
        choices = choices.filter(id => allowed.includes(id)).slice(0, limit);
        const lock = button(match.state === 'ban' ? 'Lock bans' : 'Lock team',
            e => void action(event._id, match.state, { matchup: match.id, selection: choices }, e.currentTarget));
        lock.disabled = choices.length !== limit;
        const entry = el('div', '', 'ft-pick-team');
        entry.dataset.pickTeam = '';
        const error = el('p', '', 'ft-unavailable');
        error.setAttribute('role', 'alert');
        error.hidden = true;
        entry.append(picker(options, limit, choices, () => {
            lock.disabled = choices.length !== limit;
            error.hidden = true;
        }), lock, error);
        panel.append(entry);
    }

    async function updatePanels() {
        if (view === 'leaderboard') {
            const result = await api('leaderboard?scope=' + scope + '&sort=' + sort);
            if (view !== 'leaderboard' || openId) return;
            const panel = el('section', '', 'ft-panel');
            const controls = el('nav');
            for (const name of ['lifetime', 'season']) controls.append(button(name === 'season' ? 'Season' : 'Lifetime', () => { scope = name; void updatePanels().catch(error => report(error.message)); }));
            for (const [name, label] of Object.entries({ championships: 'Championships', wins: 'Match wins', winPercent: 'Win percentage', points: 'Points' })) controls.append(button(label, () => { sort = name; void updatePanels().catch(error => report(error.message)); }));
            panel.append(el('h2', labels.leaderboard), controls);
            for (const row of result.rows) panel.append(el('p', row.name + ' · ' + row[sort] + (sort === 'winPercent' ? '%' : '')));
            if (!result.rows.length) panel.append(el('p', 'No qualifying records yet.'));
            content.replaceChildren(panel);
        } else if (view === 'rewards') {
            const query = selectedProfile ? '?player=' + encodeURIComponent(selectedProfile) : '';
            const [result, cosmetics] = await Promise.all([api('stats' + query), api('cosmetics' + query)]);
            if (view !== 'rewards' || openId) return;
            const panel = el('section', '', 'ft-panel');
            panel.append(el('h2', selectedProfile ? selectedProfile + ' · Tournament record' : labels.rewards),
                el('p', result.lifetime.official.points + ' lifetime Tournament Points · ' + result.seasonal.official.points + ' this season'));
            for (const item of cosmetics.equipped) panel.append(el('p', item.label, 'ft-label ft-official'));
            for (const [type, stats] of Object.entries(result.lifetime)) {
                panel.append(el('h3', type === 'official' ? 'Official tournaments' : 'Community tournaments'),
                    el('p', stats.entered + ' entered · ' + stats.championships + ' won · ' + stats.wins + ' match wins · ' + stats.losses + ' match losses · ' + stats.winPercent + '% win rate'),
                    el('p', stats.finals + ' finals · ' + stats.semifinals + ' semifinals · ' + stats.streak + ' current streak · ' + stats.bestStreak + ' longest streak'));
                for (const trophy of stats.trophies) panel.append(href('Trophy · ' + trophy.name + ' · ' + date(trophy.at), '/fantasy/tournaments?tournament=' + trophy.tournament));
            }
            if (cosmetics.catalog) {
                panel.append(el('h3', 'Cosmetics'), el('p', cosmetics.balance + ' Tournament Points available'));
                for (const item of cosmetics.catalog) {
                    const owned = cosmetics.owned.includes(item.id);
                    const worn = cosmetics.equipped.some(equipped => equipped.id === item.id);
                    const control = button(worn ? item.label + ' · Equipped' : owned ? 'Equip ' + item.label : 'Redeem ' + item.label + ' · ' + item.cost + ' Points', async event => {
                        event.currentTarget.disabled = true;
                        const target = event.currentTarget;
                        try { await api('cosmetics/' + (owned ? 'equip' : 'redeem'), { id: item.id }); await updatePanels(); }
                        catch (error) { target.disabled = false; report(error.message); }
                    });
                    control.disabled = worn || (!owned && item.cost > cosmetics.balance);
                    panel.append(control);
                }
            }
            content.replaceChildren(panel);
        }
    }

    async function update(force = false) {
        if (!data) return;
        try {
            if (openId) {
                const id = openId;
                const result = await api(id);
                if (id !== openId) return;
                bracketEvent = result.tournament;
                if (force || pageRevision !== bracketEvent.revision) {
                    pageRevision = bracketEvent.revision;
                    content.replaceChildren(detail(bracketEvent, result.audit));
                }
            } else if (view === 'create') {
                if (force) content.replaceChildren(form());
            } else if (['leaderboard', 'rewards'].includes(view)) {
                if (force) await updatePanels();
            } else {
                const result = await api();
                if (openId || !['available', 'upcoming', 'active', 'mine', 'history'].includes(view)) return;
                data = result;
                const filters = { available: event => ['registration', 'ready'].includes(event.state),
                    upcoming: event => event.state === 'scheduled', active: event => event.state === 'active',
                    mine: event => event.host === data.user || event.players.some(player => player.name === data.user),
                    history: event => ['completed', 'cancelled'].includes(event.state) };
                const events = data.events.filter(filters[view]);
                const version = view + events.map(event => event._id + ':' + event.revision).join();
                if (force || pageRevision !== version) {
                    const list = el('div', '', 'ft-cards');
                    list.append(...events.map(card));
                    content.replaceChildren(el('h2', labels[view]), events.length ? list : el('p', 'No tournaments here yet.'));
                    pageRevision = version;
                }
                const messages = data.events.flatMap(event => event.notifications.map(entry => ({ ...entry, title: event.name })))
                    .sort((a, b) => b.at - a.at).slice(0, 18);
                notices.replaceChildren(...messages.map(entry => el('p', entry.title + ' · ' + entry.text)));
                if (!messages.length) notices.append(el('p', 'No notifications yet.'));
                if (!notices.hidden) markRead(messages[0]?.at);
            }
            renderTimers();
        } catch (error) { report(error.message); }
    }

    async function init() {
        try {
            [data, { characters: eligible, catalog: hostCatalog = eligible, categories = [] }] = await Promise.all([api(), api('eligible')]);
            report('');
            for (const tab of tabs) {
                tab.setAttribute('aria-pressed', String(tab.dataset.view === view));
                tab.addEventListener('click', () => {
                    view = tab.dataset.view;
                    openId = null;
                    choices = [];
                    tabs.forEach(item => item.setAttribute('aria-pressed', String(item === tab)));
                    void update(true);
                });
            }
            document.querySelector('#ft-notices-button').addEventListener('click', async () => {
                notices.hidden = !notices.hidden;
                if (notices.hidden) return;
                try {
                    const result = await api('notices');
                    notices.replaceChildren(...result.notices.map(entry => el('p', entry.title + ' · ' + entry.text)));
                    if (!result.notices.length) notices.append(el('p', 'No notifications yet.'));
                    markRead(result.notices[0]?.at);
                } catch (error) { report(error.message); }
            });
            if (params.has('notifications')) notices.hidden = false;
            await update(true);
            heartbeatId = setInterval(() => { if (!document.hidden && !busy) void update(); }, 3000);
            setInterval(renderTimers, 1000);
            addEventListener('pagehide', () => clearInterval(heartbeatId));
        } catch (error) { report(error.message); }
    }

    function markRead(at) {
        if (!at) return;
        try { localStorage.setItem('fantasy-tournament-notices:' + data.user, String(at)); } catch { /* Optional browser storage. */ }
    }

    void init();
})();
