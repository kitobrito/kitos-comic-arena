'use strict';

// The account forms are available at the arena's entry points. Game content and
// tools use the arena's access rules, including during the private playtest.
const { readFile } = require('node:fs/promises');
const { join, normalize, sep } = require('node:path');
const { roster } = require('./roster.js');
const { canPlay, isAdmin, isPublic, isTester } = require('./permissions.cjs');

const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.mp3': 'audio/mpeg',
    '.mp4': 'video/mp4',
};

module.exports = function createFinalFantasyArenaHandler({ resolveUser, repositoryRoot = join(__dirname, '..', '..') }) {
    const folder = join(repositoryRoot, 'prototypes', 'final-fantasy-arena');
    return async function finalFantasyArena(req, res) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Vary', 'Cookie');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        try {
            const url = new URL(req.url, 'http://localhost');
            const name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
            const normalizedName = normalize(name);
            if (!['GET', 'HEAD'].includes(req.method)) { res.statusCode = 405; res.end(); return; }
            const head = req.method === 'HEAD';
            if (['account.css', 'account.js', 'launch.css', 'launch.js'].includes(name)) {
                const content = await readFile(join(folder, name));
                res.setHeader('Content-Type', TYPES[name.endsWith('.css') ? '.css' : '.js']);
                res.end(head ? undefined : content);
                return;
            }
            if (name === 'account.html') { res.statusCode = 404; res.end(); return; }
            const user = await resolveUser(req);
            const artOwner = /^art\/(?:smooth\/|sprites\/)?(ranger|viking)-/.exec(normalizedName)?.[1];
            const privateArt = artOwner && !roster.some(fighter => fighter.id === artOwner);
            if (privateArt && !isAdmin(user)) {
                res.statusCode = user ? 403 : 401;
                res.end('Not found.');
                return;
            }
            const makerFile = ['approval.html', 'approval.js', 'approval.css', 'maker.html', 'maker.js', 'maker-catalog.js'].includes(normalizedName);
            const winRatesFile = ['winrates.html', 'winrates-page.js', 'ff-winrates.css'].includes(normalizedName);
            const canViewWinRates = isAdmin(user) || isTester(user);
            const allowed = makerFile ? isAdmin(user) : winRatesFile ? canViewWinRates : canPlay(user);
            if (!allowed) {
                res.statusCode = user ? 403 : 401;
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                if (['home.html', 'index.html'].includes(name)) {
                    const account = (await readFile(join(folder, 'account.html'), 'utf8'))
                        .replace('{{WAIT}}', user ? '' : 'hidden')
                        .replace('{{FORM}}', user ? 'hidden' : '')
                        .replace('{{PREVIEW}}', isPublic() ? 'hidden' : '')
                        .replace('aria-labelledby="account-title"', user ? 'aria-labelledby="account-title"' : 'aria-labelledby="form-title"');
                    res.end(head ? undefined : account);
                    return;
                }
                res.end(head ? undefined : '<!doctype html><meta name="viewport" content="width=device-width"><title>Private preview</title>' +
                    '<h1>Private preview</h1><p>Sign in with an account that has access to this page.</p><a href="/">Return home</a>');
                return;
            }
            // The page loads its files by relative path, so it needs the trailing slash.
            if (url.pathname === '/' && !String(req.originalUrl || '').split('?')[0].endsWith('/')) {
                res.statusCode = 302; res.setHeader('Location', `/fantasy-arena/${url.search}`); res.end(); return;
            }
            const ext = name.slice(name.lastIndexOf('.')).toLowerCase();
            const file = normalize(join(folder, name));
            if (name.includes('..') || name.includes('\\') || !file.startsWith(folder + sep) || !TYPES[ext] || ext === '.cjs') {
                res.statusCode = 404; res.end('Not found.'); return;
            }
            let content = await readFile(file);
            if (name === 'home.html' && !isAdmin(user)) {
                content = content.toString('utf8').replace(/<!-- launch-admin:start -->[\s\S]*?<!-- launch-admin:end -->/, '');
            }
            if (['home.html', 'characters.html'].includes(name) && isPublic()) {
                content = content.toString('utf8').replace(/<p class="reference-intro-note"><strong>PRIVATE PLAYTEST<\/strong>.*?<\/p>/, '');
                if (!canViewWinRates) content = content.replace(/<a [^>]*href="\/fantasy\/win-rates"[^>]*>.*?<\/a>/g, '');
            }
            res.setHeader('Content-Type', TYPES[ext]);
            // Music and cinematics: iPhones need media to support being loaded in parts
            // (Range requests). It stays in this browser's cache like the pictures.
            if (ext === '.mp3' || ext === '.mp4') {
                if (!privateArt) res.setHeader('Cache-Control', 'private, max-age=86400');
                res.setHeader('Accept-Ranges', 'bytes');
                const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers?.range || '').trim());
                if (range && (range[1] || range[2])) {
                    const size = content.length;
                    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
                    let end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
                    if (start >= size || start > end) {
                        res.statusCode = 416; res.setHeader('Content-Range', `bytes */${size}`); res.end(); return;
                    }
                    res.statusCode = 206;
                    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
                    res.setHeader('Content-Length', String(end - start + 1));
                    res.end(req.method === 'HEAD' ? undefined : content.subarray(start, end + 1));
                    return;
                }
                res.setHeader('Content-Length', String(content.length));
            }
            // Pictures and versioned scripts can stay in this browser's own cache: the battle screen redraws
            // its cards often, and without this every redraw downloaded every picture again (and showed broken
            // pictures for the minute a new deploy was starting). The page itself is never cached.
            if (!privateArt && (['.png', '.jpg', '.webp', '.svg', '.woff2'].includes(ext) || (['.js', '.css'].includes(ext) && url.searchParams.has('v')))) {
                res.setHeader('Cache-Control', 'private, max-age=86400');
            }
            res.end(req.method === 'HEAD' ? undefined : content);
        } catch (error) {
            res.statusCode = error.code === 'ENOENT' ? 404 : 503;
            res.end(error.code === 'ENOENT' ? 'Not found.' : 'Preview unavailable.');
        }
    };
};

// /fantasy: the arena's homepage (home.html), through the same access check.
// Also /fantasy/characters (characters.html).
module.exports.homePage = function (handler, page = 'home.html') {
    return function finalFantasyHome(req, res) {
        req.url = `/${page}${String(req.url || '').includes('?') ? req.url.slice(req.url.indexOf('?')) : ''}`;
        return handler(req, res);
    };
};

module.exports.isFinalFantasySourcePath = function (requestPath = '') {
    try {
        const decoded = decodeURIComponent(String(requestPath)).replace(/\\/g, '/').replace(/\/+/g, '/');
        const pathname = new URL(decoded, 'http://localhost').pathname.toLowerCase();
        return pathname === '/prototypes/final-fantasy-arena' || pathname.startsWith('/prototypes/final-fantasy-arena/');
    } catch { return true; }
};
