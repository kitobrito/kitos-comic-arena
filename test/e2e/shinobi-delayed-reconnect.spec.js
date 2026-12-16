const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test, expect } = require('@playwright/test');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'shinobi-browser-local-test-secret';
process.env.ALLOW_INSECURE_HTTP = 'true';
const { app, setPersistenceCollectionsForTests } = require('../../server');
const playerHeaders = username => ({
    cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
});

test('a delayed Shinobi cast survives both players reconnecting through ingame.html', async ({ browser }) => {
    test.setTimeout(60_000);
    setPersistenceCollectionsForTests({
        users: {
            // Missions reset by a rework are stored under their new progress key.
            findOne: async ({ username }) => ['alice', 'bob'].includes(username) ? { username, shinobiArena: { ranked: { wins: username === 'bob' ? 20 : 0, experience: username === 'bob' ? 29500 : 0 }, missions: { completed: [
                    '/mission/the-blue-beast-of-the-leaf', '/mission/blondes-have-all-the-fun',
                ].map(id => globalThis.ShinobiMissions.missions.find(mission => mission.id === id))
                    .map(mission => mission.progressKey ?? mission.id) } } } : null,
            updateOne: async () => ({}),
        },
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const contexts = [];
    try {
        const url = 'http://127.0.0.1:' + server.address().port;
        const a = await browser.newContext({ extraHTTPHeaders: playerHeaders('alice') });
        const b = await browser.newContext({ viewport: { width: 390, height: 850 }, extraHTTPHeaders: playerHeaders('bob') });
        contexts.push(a, b);
        // This test covers the Naruto-Arena layout (Opponent tab, opponent scroll); the Classic layout has its own test.
        for (const context of [a, b]) {
            await context.addInitScript(() => {
                localStorage.setItem('shinobiUiLayout.selection', 'scroll');
                localStorage.setItem('shinobiUiLayout.ingame', 'scroll');
            });
        }
        const desktop = await a.newPage();
        const mobile = await b.newPage();
        const errors = [];
        for (const page of [desktop, mobile]) page.on('pageerror', error => errors.push(error.message));

        const team = (...names) => names.map(name => '/chars/' + name);
        const first = await a.request.post(url + '/shinobi/api/queue', {
            data: { mode: 'private', team: team('yamanaka-ino-(s)', 'haruno-sakura', 'shinobi-war-might-guy-(s)') },
        });
        const { code } = await first.json();
        const second = await b.request.post(url + '/shinobi/api/queue', {
            data: { mode: 'private', code, team: team('uzumaki-naruto', 'inuzuka-kiba', 'aburame-shino') },
        });
        assert.ok(second.ok());
        await Promise.all([desktop, mobile].map(async page => {
            await page.goto(url + '/shinobi/index.html', { waitUntil: 'domcontentloaded' });
            await page.locator('#battle').waitFor({ state: 'visible' });
            assert.equal(new URL(page.url()).pathname, '/ingame.html');
        }));
        await expect(desktop.locator('.efx-caption')).toContainText('+3 ENERGY');
        const openChat = page => page.locator('#shinobi-match-chat summary').click();
        async function sendChat(page, text) {
            await openChat(page);
            await page.getByRole('textbox', { name: 'Message opponent' }).fill(text);
            await page.getByRole('button', { name: 'Send', exact: true }).click();
        }
        const literal = "O'Neil <b>Hello</b>";
        await sendChat(desktop, literal);
        await expect(mobile.locator('#chat-unread')).toHaveText(' (1 new)');
        await sendChat(mobile, 'Good luck!');
        await expect(desktop.locator('#chat-messages')).toContainText('bob: Good luck!');
        await expect(mobile.locator('#chat-messages')).toContainText(literal);
        await expect(mobile.locator('#chat-messages b')).toHaveCount(0);
        await Promise.all([desktop, mobile].map(openChat));

        const engine = globalThis.ShinobiCombat;
        const protocol = globalThis.ShinobiMatchProtocol;
        const pages = [desktop, mobile];
        const readGame = async side => protocol.rebuild(await (
            await contexts[side].request.get(url + '/shinobi/api/resume')
        ).json());
        for (const [side, page] of pages.entries()) {
            const game = await readGame(side);
            const opponent = game.teams[1 - side][0];
            await page.locator('#sides .enemy-characters .character-face').first().click();
            const icons = page.getByRole('group', { name: `${opponent.fighter.name} skills` });
            await expect(icons).toBeVisible();
            for (const index of [0, 1]) {
                const skill = engine.skillFor(game, opponent, index);
                const title = engine.skillName(opponent, index, game, skill);
                const icon = icons.getByRole('button', { name: title, exact: true });
                await icon.click({ timeout: 5000 });
                await expect(icon).toHaveAttribute('aria-pressed', 'true');
                await expect(page.locator('#move-panel .ingameskilldescription')).toHaveText(skill.description);
            }
            await page.getByRole('button', { name: 'Opponent', exact: true }).click();
            await page.getByRole('button', { name: `Read opponent skills for ${opponent.fighter.name}` }).click();
            await expect(icons).toBeVisible();
        }
        const ready = async side => pages[side].waitForFunction(() =>
            !document.querySelector('#battle').hidden && !document.querySelector('#end-turn').disabled);
        let capturedChakra = false;
        async function submit(side, move) {
            await ready(side);
            const page = pages[side];
            if (move) {
                const game = await readGame(side);
                const unit = game.teams[side][move.slot];
                const name = engine.skillName(unit, move.skill, game);
                await page.locator('#sides .player-characters .character-card').nth(move.slot)
                    .getByRole('button', { name, exact: true }).click();
                const column = move.target.side === side ? '.player-characters' : '.enemy-characters';
                await page.locator(`#sides ${column} .character-face`).nth(move.target.slot).click();
            }
            await page.locator('#end-turn').click();
            await expect(page.locator('#turn-confirmation')).toBeVisible();
            if (!move) {
                await expect(page.locator('#turn-confirmation .chakrachoose')).toBeHidden();
                await expect(page.locator('#submit-turn')).toBeEnabled();
            }
            if (process.env.SHINOBI_CHAKRA_SCREENSHOT && !capturedChakra
                && await page.locator('#turn-confirmation .plus-button:enabled').count()) {
                await page.locator('#turn-confirmation').screenshot({
                    path: process.env.SHINOBI_CHAKRA_SCREENSHOT, animations: 'disabled',
                });
                capturedChakra = true;
            }
            while (await page.locator('#submit-turn').isDisabled()) {
                await page.locator('#turn-confirmation .plus-button:enabled').first().click();
            }
            await page.locator('#submit-turn').click();
            await ready(1 - side);
        }
        const ino = { slot: 0, skill: 1, target: { side: 1, slot: 0 } };
        const naruto = { slot: 0, skill: 0, target: { side: 0, slot: 0 } };
        let affordable = false;
        for (let retry = 0; retry < 24; retry++) {
            const game = await readGame(0);
            const required = engine.skillCosts(game, game.teams[1][0], 0).filter(type => type !== 'random');
            if (protocol.plan(game, [ino], []) && required.every(type => game.chakra[1][type] > 0)
                && Object.values(game.chakra[1]).reduce((sum, amount) => sum + amount, 0) >=
                    engine.skillCosts(game, game.teams[1][0], 0).length) {
                affordable = true;
                break;
            }
            await submit(0);
            await submit(1);
        }
        assert.equal(affordable, true);
        await submit(0, ino);
        const delayed = await readGame(1);
        assert.ok(engine.effect(delayed, delayed.teams[1][0], 'delayCast'));
        await submit(1, naruto);
        const pending = await readGame(0);
        const due = pending.ticks.find(entry => entry.delayedCast);
        assert.ok(due);
        assert.equal(pending.teams[0][0].hp, 100);
        assert.equal(pending.teams[1][0].history.length, 1);
        await Promise.all(pages.map(async page => {
            await page.reload({ waitUntil: 'domcontentloaded' });
            await page.locator('#battle').waitFor({ state: 'visible' });
            assert.equal(new URL(page.url()).pathname, '/ingame.html');
            const health = page.getByRole('meter').first();
            await expect(health).toHaveAttribute('aria-valuenow', '100');
            await expect.poll(() => health.evaluate(container =>
                container.querySelector('.health-bar').offsetWidth / container.clientWidth)).toBe(1);
            await openChat(page);
            await expect(page.locator('#chat-messages')).toContainText('bob: Good luck!');
            await expect(page.locator('#chat-messages')).toContainText(literal);
            await openChat(page);
        }));
        for (let turn = pending.turn; turn < due.turn; turn++) {
            await submit(turn % 2);
        }
        const resolved = await readGame(0);
        assert.equal(resolved.teams[0][0].hp, 80);
        assert.equal(resolved.teams[1][0].history.length, 1);
        assert.equal(resolved.ticks.some(entry => entry.delayedCast), false);
        for (const [side, page] of pages.entries()) {
            // Naruto (side 0, slot 0) is in your own column on the first page and the opponent's on the second.
            const column = side === 0 ? '.player-characters' : '.enemy-characters';
            await page.waitForFunction(selector => document.querySelector(selector)?.getAttribute('aria-valuenow') === '80',
                `#sides ${column} .character-card [role=meter]`);
        }
        for (const [side, page] of pages.entries()) {
            assert.equal(await page.locator('#sides .player-characters .skillimage').count(), 12);
            assert.equal(await page.locator('#sides .enemy-characters .skillimage').count(), 0);
            assert.equal(await page.locator('#sides .enemy-characters').evaluate(
                column => getComputedStyle(column).transform), 'matrix(-1, 0, 0, 1, 0, 0)');
            assert.equal(await page.locator('#chakra .chakra-item[data-energy-counter]').count(), 4);
            for (const [type, count] of Object.entries(resolved.chakra[side])) {
                assert.equal(await page.locator(`#chakra [data-energy-counter="${type}"] .chakra-count`).textContent(), `X ${count}`);
            }
            const hats = page.locator('#sides .rank-hat');
            assert.equal(await hats.count(), 6);
            const sources = await hats.evaluateAll(images => images.map(image => image.getAttribute('src')));
            assert.equal(sources.filter(src => src.includes('academy-student')).length, 3);
            assert.equal(sources.filter(src => src.includes('anbu')).length, 3);
            assert.ok(await hats.evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)));
            assert.ok(await page.locator('.bs-vol input[data-shinobi-volume]').isVisible());
        }
        if (process.env.SHINOBI_SCREENSHOT) {
            await desktop.evaluate(() => document.fonts.ready);
            await desktop.locator('#battle').screenshot({ path: process.env.SHINOBI_SCREENSHOT, animations: 'disabled' });
        }
        if (process.env.SHINOBI_CHAKRA_SCREENSHOT) assert.ok(capturedChakra);
        assert.deepEqual(errors, []);
    } finally {
        await Promise.all(contexts.map(context => context.close()));
        await new Promise(resolve => server.close(resolve));
        setPersistenceCollectionsForTests();
    }
});
