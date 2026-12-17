const { once } = require('node:events');
const { test, expect } = require('@playwright/test');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'shinobi-browser-local-test-secret';
process.env.ALLOW_INSECURE_HTTP = 'true';
const { app, setPersistenceCollectionsForTests } = require('../../server');

test('Shinobi queues, cancels, reconnects and pairs both players in quick, ranked and private games', async ({ browser }) => {
    test.setTimeout(90_000);
    const team = ['uzumaki-naruto', 'haruno-sakura', 'uchiha-sasuke'].map(slug => '/chars/' + slug);
    const usernames = ['kito', 'shinobi-queue-second'];
    // Every finished match pays points (and updates the surrender count); these are those writes.
    const resultWrites = [];
    const firstArena = { team };
    const secondArena = { team };
    let firstRole;
    setPersistenceCollectionsForTests({ users: {
        findOne: async ({ username }) => usernames.includes(username) ? { username, role: username === usernames[0] ? firstRole : undefined, shinobiArena: username === usernames[0] ? firstArena : secondArena } : null,
        updateOne: async (filter, update) => {
            if (update.$inc) resultWrites.push([filter, update]);
            const streak = update.$set?.['shinobiArena.surrenderStreak'];
            if (streak !== undefined) (filter.username === usernames[0] ? firstArena : secondArena).surrenderStreak = streak;
            if (update.$addToSet?.['shinobiArena.purchasedCharacters']) {
                firstArena.purchasedCharacters = [update.$addToSet['shinobiArena.purchasedCharacters']];
            }
            if (update.$set?.['shinobiArena.ranked.wins'] === 0) firstArena.ranked = { wins: 0, losses: 0 };
            return { modifiedCount: 1, matchedCount: 1 };
        },
    } });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    const selection = origin + '/shinobi/index.html?view=play';
    const contexts = [];
    try {
        for (const [index, username] of usernames.entries()) {
            contexts.push(await browser.newContext({
                viewport: index ? { width: 390, height: 850 } : { width: 1440, height: 900 },
                extraHTTPHeaders: {
                    cookie: `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username }, process.env.JWT_SECRET)}`,
                },
            }));
        }
        // This test covers the Naruto-Arena layout; the Classic layout has its own test.
        for (const context of contexts) {
            await context.addInitScript(() => {
                localStorage.setItem('shinobiUiLayout.selection', 'scroll');
                localStorage.setItem('shinobiUiLayout.ingame', 'scroll');
            });
        }
        const pages = await Promise.all(contexts.map(context => context.newPage()));
        const guest = await browser.newContext();
        await guest.addInitScript(() => localStorage.setItem('shinobiUiLayout.selection', 'scroll'));
        contexts.push(guest);
        const login = await guest.newPage();
        await login.goto(origin + '/shinobi/index.html?view=play');
        await expect(login).toHaveURL(/selection-login\.html\?arena=shinobi&view=play/);
        await expect(login.locator('.logintext')).toContainText('Sign in with your Arena account');
        await login.route('**/api/login', route => route.fulfill({
            json: { ok: true, user: { username: usernames[0] } },
            headers: { 'Set-Cookie': `${process.env.SESSION_COOKIE_NAME || 'comic_session'}=${jwt.sign({ username: usernames[0] }, process.env.JWT_SECRET)}; Path=/; HttpOnly` },
        }));
        await login.getByLabel('Username:').fill(usernames[0]);
        await login.getByLabel('Password:').fill('local-test-password');
        await login.getByRole('button', { name: 'OK', exact: true }).click();
        await expect(login).toHaveURL(/shinobi\/index\.html\?view=play/);
        await expect(login.locator('#unlock-characters')).toBeVisible();
        const errors = [];
        for (const page of pages) page.on('pageerror', error => errors.push(error.message));
        const [first, second] = pages;
        await Promise.all(pages.map(page => page.goto(selection, { waitUntil: 'domcontentloaded' })));
        const queue = (page, mode) => page.locator(`[data-match-mode="${mode}"]`).click();
        const snapshot = async side => {
            const response = await contexts[side].request.get(origin + '/shinobi/api/queue');
            expect(response.ok()).toBe(true);
            return response.json();
        };
        const verifyPair = async mode => {
            for (const page of pages) {
                await expect(page).toHaveURL(/ingame\.html\?arena=shinobi/);
                await expect(page.locator('#battle')).toBeVisible();
            }
            const [a, b] = await Promise.all([snapshot(0), snapshot(1)]);
            expect(a.id).toBe(b.id);
            expect(a.mode).toBe(mode);
            expect(b.mode).toBe(mode);
            expect([a.side, b.side]).toEqual([0, 1]);
            expect(a.players).toEqual(usernames);
        };
        const leavePair = async () => {
            await first.locator('#leave-match').click();
            await expect(first.locator('#surrender-confirm')).toBeVisible();
            await first.locator('#surrender-confirm-ok').click();
            // The surrender screen, with its picture, until Continue.
            await expect(first.locator('#battle-end-title')).toHaveText('SURRENDERED');
            await expect(first.locator('.battle-end-portrait')).toHaveAttribute('src', /game-end\/surrender\.jpg$/);
            await first.locator('#battle-end-continue').click();
            await expect(first.getByRole('button', { name: 'Quick Game' })).toBeEnabled();
            await expect(second.locator('#turn')).toHaveText('Player 2 wins');
            await expect(second.locator('#battle-end-title')).toHaveText('WINNER');
            await expect(second.locator('.battle-end-portrait')).toHaveAttribute('src', /game-end\/victory\.jpg$/);
            await second.locator('#battle-end-continue').click();
            await expect(second.getByRole('button', { name: 'Quick Game' })).toBeEnabled();
        };

        await expect(first.getByRole('button', { name: 'Unmute music', exact: true })).toHaveAttribute('aria-pressed', 'true');
        const clickSound = first.waitForResponse(response => response.url().endsWith('/assets/audio/sounds/click.mp3') && response.ok());
        await first.locator('#tray-filter').click();
        await clickSound;
        await queue(first, 'quick');
        await expect(first.locator('#queue-status')).toContainText('Searching for a quick opponent');
        await first.reload({ waitUntil: 'domcontentloaded' });
        await expect(first.locator('#queue-dialog')).toBeVisible();
        let unblockCancellation;
        const cancellation = new Promise(resolve => { unblockCancellation = resolve; });
        const delayCancellation = async route => {
            if (route.request().method() === 'DELETE') await cancellation;
            await route.continue();
        };
        await first.route('**/shinobi/api/queue', delayCancellation);
        await first.locator('#cancel-queue').click();
        try {
            await expect(first.locator('#queue-dialog')).toBeVisible({ timeout: 1_000 });
            await expect(first.locator('#cancel-queue')).toBeDisabled({ timeout: 1_000 });
        } finally {
            unblockCancellation();
        }
        await expect(first.locator('#queue-dialog')).toBeHidden();
        await first.unroute('**/shinobi/api/queue', delayCancellation);
        const resume = await contexts[0].request.get(origin + '/shinobi/api/resume');
        expect(resume.status()).toBe(204);
        await queue(first, 'quick');
        await queue(second, 'ranked');
        await expect(second.locator('#queue-status')).toContainText('Searching for a ranked opponent');
        const centered = await second.locator('#queue-dialog').evaluate(dialog => {
            const box = dialog.getBoundingClientRect();
            return Math.abs(box.top + box.height / 2 - innerHeight / 2) < 2 &&
                Math.abs(box.left + box.width / 2 - innerWidth / 2) < 2;
        });
        expect(centered).toBe(true);
        await second.locator('#queue-dialog [data-shinobi-volume]').fill('25');
        await expect(second.locator('.arena-header [data-shinobi-volume]')).toHaveValue('25');
        expect((await snapshot(0)).waiting).toBe(true);
        expect((await snapshot(1)).waiting).toBe(true);
        await second.locator('#cancel-queue').click();
        await expect(second.locator('#queue-dialog')).toBeHidden();
        await queue(second, 'quick');
        await verifyPair('quick');
        const slider = first.locator('#battle [data-shinobi-volume]');
        await expect(slider).toHaveValue('25');
        await first.locator('#battle-log').evaluate(log => log.parentElement.querySelector('summary').click());
        await expect.poll(() => first.evaluate(() => audioGain?.gain.value)).toBe(0.25);
        await slider.fill('10');
        await expect.poll(() => first.evaluate(() => audioGain.gain.value)).toBeCloseTo(0.1);
        await slider.fill('0');
        await expect.poll(() => first.evaluate(() => audioGain.gain.value)).toBe(0);
        await slider.fill('15');
        await expect.poll(() => first.evaluate(() => audioGain.gain.value)).toBeCloseTo(0.15);
        const battleMusic = first.locator('#battle [data-shinobi-music]');
        await expect(battleMusic).toHaveText('Unmute music');
        const musicRequest = first.waitForResponse(response => response.url().endsWith('/assets/audio/track1.mp3') && response.ok());
        await battleMusic.click();
        await expect(battleMusic).toHaveText('Mute music');
        await musicRequest;
        await battleMusic.click();
        await expect(battleMusic).toHaveText('Unmute music');

        await first.locator('#end-turn').click();
        await first.locator('#submit-turn').click();
        await expect(second.locator('#end-turn')).toBeEnabled();
        await second.reload({ waitUntil: 'domcontentloaded' });
        await expect(second.locator('#end-turn')).toBeEnabled();
        expect((await snapshot(1)).revision).toBe(1);
        await leavePair();
        // A quick game pays 5 for a win and 1 for a loss.
        const paid = writes => Object.fromEntries(writes.map(([filter, update]) => [filter.username, update.$inc]));
        expect(paid(resultWrites)).toEqual({
            [usernames[0]]: { 'shinobiArena.earnedPoints': 1 }, [usernames[1]]: { 'shinobiArena.earnedPoints': 5 },
        });
        expect(firstArena.surrenderStreak).toBe(1);

        await queue(first, 'ranked');
        await expect(first.locator('#queue-status')).toContainText('Searching for a ranked opponent');
        await queue(second, 'ranked');
        await verifyPair('ranked');
        await leavePair();
        // The first player surrendered again right after surrendering: both get only 1 point, but the
        // ranked result still counts.
        expect(resultWrites).toHaveLength(4);
        expect(paid(resultWrites.slice(2))).toEqual({
            [usernames[0]]: { 'shinobiArena.ranked.losses': 1, 'shinobiArena.earnedPoints': 1 },
            [usernames[1]]: { 'shinobiArena.ranked.wins': 1, 'shinobiArena.earnedPoints': 1 },
        });

        await queue(first, 'private');
        const opponentInput = page => page.getByRole('textbox', { name: 'Opponent username' });
        const search = page => page.getByRole('button', { name: 'Search', exact: true }).click();
        await opponentInput(first).fill(usernames[0].toUpperCase());
        await search(first);
        await expect(first.locator('#queue-status')).toContainText('Choose another player');
        await opponentInput(first).fill(usernames[1]);
        await search(first);
        await expect(first.locator('#queue-status')).toContainText(`Waiting for ${usernames[1]}`);
        await queue(second, 'private');
        await opponentInput(second).fill(usernames[0].toUpperCase());
        await search(second);
        await verifyPair('private');
        await leavePair();
        expect(resultWrites).toHaveLength(6);
        expect(paid(resultWrites.slice(4))).toEqual({
            [usernames[0]]: { 'shinobiArena.earnedPoints': 1 }, [usernames[1]]: { 'shinobiArena.earnedPoints': 1 },
        });
        expect(firstArena.surrenderStreak).toBe(3);
        firstArena.ranked = { wins: 5, losses: 2, experience: 3000 };
        firstArena.earnedPoints = 12;
        await first.reload({ waitUntil: 'domcontentloaded' });
        await expect(first.locator('.arena-header [data-shinobi-volume]')).toHaveValue('15');
        await expect(first.locator('#character-points')).toHaveText('POINTS: 1,012');
        await expect(first.locator('#profile')).toContainText('Genin · LEVEL 6');
        await expect(first.locator('#profile')).toContainText('RATIO: 5 - 2');
        await first.locator('#unlock-characters').click();
        const shop = first.getByRole('dialog', { name: 'Unlock Characters' });
        await shop.getByRole('searchbox', { name: 'Find a character' }).fill('Rock Lee (Fifth Gate)');
        await expect(shop.getByText('Genin rank', { exact: true })).toBeVisible();
        await expect(shop.getByRole('button', { name: 'Buy Rock Lee (Fifth Gate) for 100 points' })).toBeEnabled();
        await shop.getByRole('button', { name: 'Close', exact: true }).click();
        firstRole = 'admin';
        await first.reload({ waitUntil: 'domcontentloaded' });
        await expect.poll(() => first.evaluate(() => shinobiAccount.unlockAll)).toBe(true);
        await first.locator('#tray-missions').click();
        const missions = first.getByRole('dialog', { name: 'Missions' });
        await missions.getByRole('searchbox', { name: 'Search missions or fighters' }).fill('Rock Lee (Fifth Gate)');
        await expect(missions.getByText('Required rank: Genin')).toBeVisible();
        await expect(missions.locator('.mission-price')).toHaveText('100 points');
        await expect(missions.locator('#mission-points')).toHaveText('1,012 points available');
        await missions.locator('#mission-list summary').click();
        await missions.getByRole('button', { name: 'Unlock Rock Lee (Fifth Gate) for 100 points' }).click();
        await expect(missions.locator('#mission-purchase-status')).toHaveText('Rock Lee (Fifth Gate) unlocked.');
        await expect(missions.locator('#mission-points')).toHaveText('912 points available');
        await expect(missions.locator('.mission-price')).toHaveText('100 points');
        await expect(missions.getByText('Already unlocked', { exact: true })).toBeVisible();
        await expect(missions.getByRole('button', { name: 'Unlock Rock Lee (Fifth Gate) for 100 points' })).toHaveCount(0);
        await missions.getByRole('button', { name: 'Close', exact: true }).click();
        await first.locator('#tray-filter').click();
        await first.locator('#search').fill('Hyuuga Hanabi');
        await first.getByRole('button', { name: 'Hyuuga Hanabi', exact: true }).click();
        await expect(first.locator('#character-points')).toHaveText('POINTS: 912');
        await expect(first.locator('#scroll-actions button').first()).toHaveText('Add to squad');
        await first.getByRole('button', { name: 'Close skills' }).click();
        first.once('dialog', dialog => dialog.accept());
        await first.locator('#arena-menu-button').click();
        await first.getByRole('button', { name: 'Reset rank' }).click();
        await expect(first.locator('#character-points')).toHaveText('POINTS: 912');
        await expect(first.locator('#profile')).toContainText('Academy Student');
        await expect(first.locator('#profile')).toContainText('RATIO: 0 - 0');
        await expect(first.locator('#add-fighter')).toHaveText('Add to squad');
        const hanabi = first.locator('#fighters').getByRole('button', { name: 'Hyuuga Hanabi', exact: true });
        await expect(hanabi).toHaveAttribute('data-roster-draggable', '');
        const savedDrag = first.waitForRequest(request => request.method() === 'PUT' &&
            request.url().endsWith('/shinobi/api/profile') &&
            request.postDataJSON().value.includes('/chars/hyuuga-hanabi'));
        const squadSlot = first.locator('#team .squad-slot').first();
        const portraitPosition = await hanabi.boundingBox();
        const dropPosition = await squadSlot.boundingBox();
        await first.mouse.move(portraitPosition.x + portraitPosition.width / 2, portraitPosition.y + portraitPosition.height / 2);
        await first.mouse.down();
        await first.mouse.move(dropPosition.x + dropPosition.width / 2, dropPosition.y + dropPosition.height / 2, { steps: 5 });
        await expect(hanabi.locator('img')).toBeHidden();
        await expect(first.locator('.roster-drag-preview')).toBeVisible();
        await first.mouse.up();
        await savedDrag;
        await expect(first.locator('#team .squad-slot').first().getByRole('button', { name: 'Remove Hyuuga Hanabi' })).toBeVisible();
        await expect(first.getByRole('button', { name: 'Remove Uzumaki Naruto' })).toHaveCount(0);
        await expect(hanabi).toHaveCount(0);
        await expect(first.locator('#fighters .roster-squad-placeholder')).toBeVisible();
        await first.getByRole('button', { name: 'Remove Hyuuga Hanabi' }).press('Enter');
        await expect(hanabi).toBeVisible();
        await expect(first.locator('#fighters .roster-squad-placeholder')).toHaveCount(0);
        await hanabi.dblclick();
        await expect(first.getByRole('button', { name: 'Remove Hyuuga Hanabi' })).toBeVisible();
        await expect(hanabi).toHaveCount(0);
        await expect(first.locator('#fighters .roster-squad-placeholder')).toBeVisible();
        expect(errors).toEqual([]);
    } finally {
        await Promise.all(contexts.map(context => context.close()));
        await new Promise(resolve => server.close(resolve));
        setPersistenceCollectionsForTests();
    }
});
