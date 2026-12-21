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

// Classic is Shinobi Arena's default battle layout (and a character select choice): the character select and a
// whole turn in battle work in it, on a computer and on a phone held upright, and the User Interface chooser
// switches to Naruto-Arena and back.
test('the Classic layout works for the Shinobi character select and is the default for battles', async ({ browser }) => {
    test.setTimeout(90_000);
    setPersistenceCollectionsForTests({
        users: {
            findOne: async ({ username }) => ['carol', 'dave'].includes(username) ? { username, shinobiArena: { ranked: { wins: 0, experience: 0 } } } : null,
            updateOne: async () => ({}),
        },
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const contexts = [];
    try {
        const url = 'http://127.0.0.1:' + server.address().port;
        const a = await browser.newContext({ viewport: { width: 1280, height: 800 }, extraHTTPHeaders: playerHeaders('carol') });
        const b = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, extraHTTPHeaders: playerHeaders('dave') });
        contexts.push(a, b);
        // The character select's default is now the Arena screen (its own test); this one covers Classic.
        await a.addInitScript(() => localStorage.setItem('shinobiUiLayout.selection', 'arena'));
        const desktop = await a.newPage();
        const mobile = await b.newPage();
        const errors = [];
        for (const page of [desktop, mobile]) page.on('pageerror', error => errors.push(error.message));

        // The character select opens in Classic (the saved choice).
        await desktop.goto(url + '/shinobi/index.html?view=play', { waitUntil: 'domcontentloaded' });
        await expect(desktop.locator('html')).toHaveClass(/sh-classic-select/);
        await expect(desktop.locator('html')).not.toHaveClass(/selection-scroll-shinobi/);
        for (const title of ['SELECT YOUR CHARACTER', 'YOUR CHARACTERS', 'YOUR TEAM', 'MATCH OPTIONS']) {
            await expect(desktop.locator('.cs-title', { hasText: title })).toBeVisible();
        }
        await expect(desktop.locator('.quick-button')).toBeVisible();
        await desktop.locator('#fighters .fighter').first().click();
        await expect(desktop.locator('.cs-stage-name')).not.toHaveText('Pick a character');
        await desktop.keyboard.press('Escape');
        await desktop.locator('#tray-missions').click();
        await expect(desktop.locator('#mission-dialog')).toBeVisible();
        // In game, only missions still left: none whose characters the player already has.
        await expect(desktop.locator('#mission-count')).toContainText('missions left');
        expect(await desktop.evaluate(() => [...document.querySelectorAll('#mission-list details')]
            .map(entry => ShinobiMissions.missions.find(mission => mission.id === entry.dataset.missionId))
            .filter(mission => ShinobiMissions.complete(mission) || mission.unlocks.every(id => ShinobiMissions.owned(id)))
            .map(mission => mission.name))).toEqual([]);
        expect(await desktop.locator('#mission-list details').count()).toBeGreaterThan(0);
        await desktop.locator('#mission-dialog form[method=dialog] button').click();

        // The chooser offers the layouts, with Classic chosen and the Arena screen marked as the default.
        await desktop.locator('.cs-ui-btn').click();
        await expect(desktop.locator('[data-shu-choose="arena"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(desktop.locator('[data-shu-choose="match"]')).toContainText('Default');
        await desktop.locator('.shu-close').click();

        // A private game between the two players opens on the classic battle board.
        const team = (...names) => names.map(name => '/chars/' + name);
        const first = await a.request.post(url + '/shinobi/api/queue', {
            data: { mode: 'private', team: team('yamanaka-ino-(s)', 'haruno-sakura', 'inuzuka-kiba') },
        });
        const { code } = await first.json();
        const second = await b.request.post(url + '/shinobi/api/queue', {
            data: { mode: 'private', code, team: team('uzumaki-naruto', 'aburame-shino', 'nara-shikamaru') },
        });
        assert.ok(second.ok());
        await Promise.all([desktop, mobile].map(async page => {
            await page.goto(url + '/shinobi/index.html', { waitUntil: 'domcontentloaded' });
            await page.locator('#battle').waitFor({ state: 'visible' });
            assert.equal(new URL(page.url()).pathname, '/ingame.html');
            await expect(page.locator('html')).toHaveClass(/sh-classic-battle/);
            await expect(page.locator('html')).not.toHaveClass(/battle-scroll/);
        }));
        await expect(mobile.locator('html')).toHaveClass(/battle-portrait/);

        // Both boards fit the screen, and the skill rows keep the classic square boxes.
        for (const [page, width, height] of [[desktop, 1280, 800], [mobile, 390, 844]]) {
            const box = await page.locator('#battle').boundingBox();
            assert.ok(box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, JSON.stringify(box));
            const skill = await page.locator('#sides .player-characters .skillimage').first().boundingBox();
            assert.ok(Math.abs(skill.width - skill.height) < 1.5, JSON.stringify(skill));
            const queue = await page.locator('#sides .player-characters .skillqueue').first().boundingBox();
            assert.ok(queue.x + queue.width <= skill.x + 1, 'the "?" box sits left of the first skill');
            await expect(page.locator('#battle-opponent')).toBeHidden();
            await expect(page.locator('#leave-match')).toBeVisible();
        }

        // Reading an enemy: their skills show in the bottom panel.
        await desktop.locator('#sides .enemy-characters .character-face').first().click();
        const icons = desktop.getByRole('group', { name: 'Uzumaki Naruto skills' });
        await expect(icons).toBeVisible();
        await icons.getByRole('button').first().click();
        await expect(desktop.locator('#move-panel .ingameskilldescription')).toBeVisible();
        await mobile.locator('#sides .enemy-characters .character-face').first().tap();
        const mobileSkill = mobile.locator('#move-panel .skill-browser-icon').first();
        const skillName = await mobileSkill.getAttribute('aria-label');
        // A tap opens a small info tab beside the icon (no pop-up window); tapping elsewhere closes it.
        await mobileSkill.tap();
        const mobileTip = mobile.locator('#battle-tip');
        await expect(mobileTip).toBeVisible();
        await expect(mobileTip.locator('.battle-tip-title')).toHaveText(skillName);
        await expect(mobileTip.locator('.battle-tip-text')).not.toBeEmpty();
        expect(await mobile.locator('dialog[open]').count()).toBe(0);
        await mobile.locator('#move-panel .skillviewimage').first().tap();
        await expect(mobileTip).toBeHidden();

        // A whole turn: queue a skill on an enemy, confirm the turn, and the opponent's turn begins.
        const ready = page => page.waitForFunction(() => !document.querySelector('#battle').hidden && !document.querySelector('#end-turn').disabled);
        let side = await desktop.evaluate(() => !document.querySelector('#end-turn').disabled) ? 0 : 1;
        const pages = [desktop, mobile];
        await ready(pages[side]);
        const page = pages[side];
        await page.locator('#sides .player-characters .skillimage:not(.skill-unusable)').first().click();
        const target = page.locator('#sides .character-card.targetable .character-face').first();
        if (await target.count()) {
            await expect(page.locator('.ingame-target-hint')).toBeVisible();
            await target.click();
            await expect(page.locator('.ingame-target-hint')).toBeHidden();
        }
        const marker = page.locator('#sides .queued-marker').first();
        if (page === mobile) await marker.tap();
        else await marker.click();
        const queuedTip = page.locator('#battle-tip');
        await expect(queuedTip.locator('.battle-tip-title')).toHaveText(/^Queued:/);
        await expect(queuedTip.locator('.battle-tip-text')).not.toBeEmpty();
        if (page === mobile) await marker.tap(); // a second tap closes it
        else await page.keyboard.press('Escape');
        await expect(queuedTip).toBeHidden();
        await page.locator('#end-turn').click();
        await expect(page.locator('#turn-confirmation')).toBeVisible();
        await expect(page.locator('#turn-skill-summary li')).toHaveText(/.+ → .+/);
        const dialog = await page.locator('#turn-confirmation').boundingBox();
        const viewport = page.viewportSize();
        assert.ok(dialog.x >= 0 && dialog.x + dialog.width <= viewport.width && dialog.height < viewport.height, JSON.stringify(dialog));
        while (await page.locator('#submit-turn').isDisabled()) {
            await page.locator('#turn-confirmation .plus-button:enabled').first().click();
        }
        await page.locator('#submit-turn').click();
        await ready(pages[1 - side]);

        // Surrender asks first, on the classic pop-up.
        await mobile.locator('#leave-match').click();
        await expect(mobile.locator('#surrender-confirm')).toBeVisible();
        await mobile.locator('#surrender-confirm-cancel').click();
        await expect(mobile.locator('#surrender-confirm')).toBeHidden();

        // Switching to Naruto-Arena from the chooser takes effect on reload; ?layout=classic still works.
        await desktop.evaluate(() => window.ShinobiUiLayout.set('ingame', 'scroll'));
        await desktop.reload({ waitUntil: 'domcontentloaded' });
        await desktop.locator('#battle').waitFor({ state: 'visible' });
        await expect(desktop.locator('html')).toHaveClass(/battle-scroll/);
        await desktop.goto(url + '/ingame.html?arena=shinobi&layout=classic', { waitUntil: 'domcontentloaded' });
        await desktop.locator('#battle').waitFor({ state: 'visible' });
        await expect(desktop.locator('html')).toHaveClass(/sh-classic-battle/);
        // Leave no match behind for other tests.
        await mobile.locator('#leave-match').click();
        await mobile.locator('#surrender-confirm-ok').click();
        await expect(mobile.locator('#battle-end-title')).toHaveText('SURRENDERED');
        await expect(mobile.locator('.battle-end-portrait')).toHaveAttribute('src', /game-end\/surrender\.jpg$/);
        const gaveUp = await mobile.locator('.battle-end-panel').boundingBox();
        assert.ok(gaveUp.x >= 0 && gaveUp.x + gaveUp.width <= 390 && gaveUp.y >= 0 && gaveUp.y + gaveUp.height <= 844, JSON.stringify(gaveUp));
        await mobile.screenshot({ path: 'test-results/shinobi-classic-surrender.png' });
        await mobile.locator('#battle-end-continue').click();
        await expect(mobile).toHaveURL(/shinobi\/index\.html/);
        // The winner sees the classic end screen, inside the window.
        await expect(desktop.locator('#battle-end')).toBeVisible({ timeout: 20_000 });
        await expect(desktop.locator('.battle-end-portrait')).toHaveAttribute('src', /game-end\/victory\.jpg$/);
        await desktop.waitForFunction(() => document.querySelector('.battle-end-portrait').naturalWidth > 0);
        const end = await desktop.locator('.battle-end-panel').boundingBox();
        assert.ok(end.x >= 0 && end.y >= 0 && end.x + end.width <= 1280 && end.y + end.height <= 800, JSON.stringify(end));
        await desktop.screenshot({ path: process.env.SHINOBI_CLASSIC_END_SCREENSHOT || 'test-results/shinobi-classic-end.png' });
        assert.deepEqual(errors, []);
    } finally {
        await Promise.all(contexts.map(context => context.close()));
        await new Promise(resolve => server.close(resolve));
        setPersistenceCollectionsForTests();
    }
});
