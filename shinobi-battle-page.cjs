'use strict';

const { readFile } = require('node:fs/promises');
const path = require('node:path');

async function buildShinobiBattlePage(directory, dedicated = false) {
    const [shared, shinobi] = await Promise.all([
        readFile(path.join(__dirname, 'ingame.html'), 'utf8'),
        readFile(path.join(directory, 'index.html'), 'utf8'),
    ]);
    const sections = {
        hud: /<!-- shared-battle-hud:start -->([\s\S]*?)<!-- shared-battle-hud:end -->/,
        teams: /<!-- shared-battle-teams:start -->([\s\S]*?)<!-- shared-battle-teams:end -->/,
    };
    const hud = shared.match(sections.hud)?.[1];
    const teamMarkup = shared.match(sections.teams)?.[1] ?? '';
    const teamTags = teamMarkup.match(/<div [^>]*\bdata-battle-team>/g) ?? [];
    if (!hud || teamTags.length !== 2 || !sections.hud.test(shinobi)) {
        throw new Error('Shared battle template is missing.');
    }
    const teams = teamTags.map(tag => `${tag}</div>`).join('');
    function sharedSection(name) {
        const pattern = new RegExp(`<!-- shared-battle-${name}:start -->([\\s\\S]*?)<!-- shared-battle-${name}:end -->`);
        const markup = shared.match(pattern)?.[1].trim();
        if (!markup) throw new Error(`Shared battle ${name} template is missing.`);
        return markup;
    }

    function nativeDialog(markup, id, label) {
        return markup.replace(/^<div class="([^"]+)"[^>]*>/, `<dialog class="$1" id="${id}" aria-label="${label}">`)
            .replace(/<\/div>$/, '</dialog>');
    }

    const confirm = nativeDialog(sharedSection('confirm'), 'turn-confirmation', 'Confirm turn')
        .replace('<p class="end-turn-status"', '<ol id="turn-skill-summary" aria-label="Queued skills in order" hidden></ol>\n        <p class="end-turn-status"')
        .replace('class="end-turn-status"', 'class="end-turn-status" id="random-remaining" role="status"')
        .replace('class="ok-buttonendturn">OK', 'class="ok-buttonendturn" id="submit-turn">Confirm turn')
        .replace('class="cancel-buttonendturn">CANCEL', 'class="cancel-buttonendturn">Keep editing');
    const exchange = nativeDialog(sharedSection('exchange'), 'exchange-dialog', 'Exchange chakra')
        .replace('class="ok-buttonexchange">OK', 'class="ok-buttonexchange" id="apply-exchange">Exchange')
        .replace('class="cancel-buttonexchange">CANCEL', 'class="cancel-buttonexchange">Close exchange');
    const skill = sharedSection('skill').replace('class="skillinformation"', 'class="skillinformation" id="move-panel" aria-label="Skill details"')
        .replace(/<img [^>]*>/g, '');
    const page = shinobi.replace(sections.hud, () => hud.replace(/<img [^>]*>/g, ''))
        .replace('<div id="sides"></div>', () => `<div id="sides">${teams}</div>`)
        .replace('<!-- battle-skill -->', () => skill)
        .replace('<!-- battle-confirm -->', () => confirm)
        .replace('<!-- battle-exchange -->', () => exchange);
    if (!dedicated) return page;
    return page.replace('<head>', '<head>\n  <base href="/shinobi/">')
        .replace('<body>', '<body data-shinobi-battle-page><p id="battle-connection-status" role="status">Connecting to match…</p>')
        .replace('<main id="selection">', '<main id="selection" hidden>');
}

function mountShinobiBattlePage(app, directory, requireSession) {
    app.get(['/ingame', '/ingame.html'], (req, res, next) => {
        if (req.query.arena !== 'shinobi') return next();
        return requireSession(req, res, async () => {
            try {
                res.set('Cache-Control', 'private, no-store').type('html').send(await buildShinobiBattlePage(directory, true));
            } catch (error) {
                next(error);
            }
        });
    });
}

module.exports = { buildShinobiBattlePage, mountShinobiBattlePage };
