const { once } = require('node:events');
const { test, expect } = require('@playwright/test');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = 'shinobi-browser-local-test-secret';
process.env.ALLOW_INSECURE_HTTP = 'true';
const { app, setPersistenceCollectionsForTests } = require('../../server');
const playerHeaders = username => ({
    cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
});

// Shinobi Arena's default character select is the same screen as Comic and Pokémon Arena, with the Comic / Pokémon /
// Shinobi tabs always on screen. Picking, viewing skills, building a team and starting a game all work in it.
test('the Shinobi character select matches Comic and Pokémon Arena and keeps every action working', async ({ browser }) => {
    test.setTimeout(90_000);
    const team = ['uzumaki-naruto', 'haruno-sakura', 'uchiha-sasuke'].map(slug => '/chars/' + slug);
    setPersistenceCollectionsForTests({
        users: {
            findOne: async ({ username }) => username === 'erin' ? { username, shinobiArena: { team, ranked: { wins: 0, experience: 0 } } } : null,
            updateOne: async () => ({ modifiedCount: 1, matchedCount: 1 }),
        },
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const contexts = [];
    try {
        const url = 'http://127.0.0.1:' + server.address().port;
        for (const viewport of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
            const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, extraHTTPHeaders: playerHeaders('erin') });
            contexts.push(context);
            const page = await context.newPage();
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            await page.goto(url + '/shinobi/index.html?view=play', { waitUntil: 'domcontentloaded' });
            await expect(page.locator('html')).toHaveClass(/sh-arena-select/);
            await expect(page.locator('body')).toHaveClass(/as-ready/);
            for (const title of ['SELECT YOUR CHARACTER', 'YOUR CHARACTERS', 'YOUR TEAM']) {
                await expect(page.locator('.as-shell .as-heading', { hasText: title })).toBeVisible();
            }
            // The three game tabs, Shinobi chosen.
            await expect(page.locator('.as-tab')).toHaveText(['COMIC', 'POKÉMON', 'SHINOBI']);
            await expect(page.locator('.as-tab.active')).toHaveText('SHINOBI');
            await expect(page.locator('.as-tab[data-as-game="pokemon"]')).toHaveAttribute('href', '/selection.html?arena=pokemon');
            // Shinobi's old screen is gone.
            await expect(page.locator('#selection')).toBeHidden();

            // A click puts a character on the stage; the arrows step through the roster; the info button opens their skills.
            const card = page.locator('#fighters .fighter:not(.roster-squad-placeholder)').nth(1);
            const name = await card.getAttribute('aria-label');
            await card.click();
            await expect(page.locator('.as-stage-name')).toHaveText(name);
            await page.locator('.as-next').click();
            await expect(page.locator('.as-stage-name')).not.toHaveText(name);
            await page.locator('.as-prev').click();
            await expect(page.locator('.as-stage-name')).toHaveText(name);
            const skills = page.locator('.as-skillbar .as-skill');
            const initialSkill = skills.first();
            const detail = page.locator('#as-skill-detail');
            const originalTeamSize = await page.locator('#team .squad-portrait').count();
            if (viewport.width < 600) await initialSkill.tap();
            else await initialSkill.click();
            await expect(detail).toBeVisible();
            await expect(detail.locator('h3')).toHaveText(await initialSkill.getAttribute('aria-label'));
            await expect(detail.locator('.as-skill-description')).not.toBeEmpty();
            await expect(detail.locator('.as-skill-cost img').first()).toBeVisible();
            await expect(detail.locator('.as-skill-cooldown')).not.toBeEmpty();
            await expect(detail.locator('.as-skill-classes dd')).not.toBeEmpty();
            await expect(page.locator('#character-portrait')).toBeHidden();
            await expect(page.locator('#skill-scroll')).toBeHidden();
            await expect(initialSkill).toHaveAttribute('aria-pressed', 'true');
            const statsBox = await page.locator('.as-info').boundingBox();
            const detailBox = await detail.boundingBox();
            if (viewport.width < 600) expect(detailBox.x).toBeGreaterThanOrEqual(statsBox.x + statsBox.width);
            else expect(detailBox.x + detailBox.width).toBeLessThanOrEqual(statsBox.x);
            await skills.nth(1).click();
            await expect(detail.locator('h3')).toHaveText(await skills.nth(1).getAttribute('aria-label'));
            await expect(detail.locator('.as-skill-cost')).toHaveText('None');
            await expect(initialSkill).toHaveAttribute('aria-pressed', 'false');
            await page.getByRole('button', { name: 'Bug Wall', exact: true }).click();
            const classicTerms = page.getByRole('checkbox', { name: 'Classic terminology' });
            const description = detail.locator('.as-skill-description');
            await expect(description).toContainText('Shield');
            await classicTerms.check();
            await expect(description).toContainText('destructible defense');
            await expect(detail.locator('h3')).toHaveText('Bug Wall');
            await classicTerms.uncheck();
            await expect(description).toContainText('Shield');
            await detail.getByRole('button', { name: 'Back to character' }).click();
            await expect(detail).toBeHidden();
            await expect(page.locator('#character-portrait')).toBeVisible();
            await initialSkill.click();
            await page.keyboard.press('Escape');
            await expect(detail).toBeHidden();
            await initialSkill.click();
            await page.locator('.as-next').click();
            await expect(detail).toBeHidden();
            await page.locator('.as-prev').click();
            await expect(page.locator('#team .squad-portrait')).toHaveCount(originalTeamSize);
            await page.locator('.as-skills-btn').click();
            await expect(page.locator('#skill-scroll')).toBeVisible();
            await expect(page.locator('#skill-scroll-title')).toHaveText(name);
            await page.locator('#skill-scroll form[method=dialog] button').first().click();
            await expect(page.locator('#skill-scroll')).toBeHidden();

            // Team: remove one (Start is then not ready), add the featured character back by double-clicking the stage.
            await expect(page.locator('#team .squad-portrait')).toHaveCount(3);
            await page.locator('#team .squad-portrait').nth(2).dblclick();
            await expect(page.locator('#team .squad-portrait')).toHaveCount(2);
            await expect(page.locator('.as-start')).toHaveClass(/not-ready/);
            await page.locator('.as-stage').dblclick();
            await expect(page.locator('#team .squad-portrait')).toHaveCount(3);
            await expect(page.locator('.as-start')).not.toHaveClass(/not-ready/);

            // Settings: Missions opens the missions.
            if (viewport.width < 600) await page.locator('.as-burger').click();
            await page.locator(viewport.width < 600 ? '.as-menu [data-as-nav="settings"]' : '.as-nav [data-as-nav="settings"]').click();
            await page.locator('.as-set-btn', { hasText: 'Missions' }).click();
            await expect(page.locator('#mission-dialog')).toBeVisible();
            await page.locator('#mission-dialog form[method=dialog] button').first().click();

            // Quick match + START MATCH joins the queue.
            await page.locator('.as-option[data-as-mode="quick"]').click();
            await page.locator('.as-start').click();
            await expect(page.locator('#queue-dialog')).toBeVisible();
            await page.locator('#cancel-queue').click();
            await expect(page.locator('#queue-dialog')).toBeHidden();
            expect(errors).toEqual([]);
        }
    } finally {
        for (const context of contexts) await context.close();
        server.close();
    }
});
