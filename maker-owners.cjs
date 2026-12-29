// Who may put made characters into the live game from the Character Makers (Final Fantasy, Shinobi, Comic, Pokémon):
// launch, roll back a Rework, take a made character out (and, in Final Fantasy, add the art).
// kito's call (Dec 27 2026): only kito. Every other admin can still make, rework, save and send drafts.
// FF_MAKER_OWNERS / ARENA_MAKER_OWNERS on the server can name other usernames (comma separated); '*' means every admin.
const DEFAULT_OWNERS = 'kito';

const isAdmin = (user) => String(user?.role ?? '').trim().toLowerCase() === 'admin';

function makerOwners(value) {
    const raw = value === undefined || value === null || String(value).trim() === '' ? DEFAULT_OWNERS : String(value);
    const names = raw.split(',').map((name) => name.trim().toLowerCase()).filter(Boolean);
    const everyone = names.includes('*');
    const isOwner = (user) => isAdmin(user) && (everyone || names.includes(String(user?.username ?? '').trim().toLowerCase()));
    return { names, everyone, isOwner };
}

module.exports = { DEFAULT_OWNERS, makerOwners };
