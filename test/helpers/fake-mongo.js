'use strict';

// A small in-memory stand-in for a MongoDB collection, enough for the queries the Fantasy Arena social pages make
// (dotted paths, $or, $in, $nin, $ne, $exists, $regex, $elemMatch, $gt; $set, $inc and $unset).
const get = (doc, path) => path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), doc);
const clone = value => (value === undefined ? undefined : structuredClone(value));

function matchValue(value, condition) {
    if (condition instanceof RegExp) return typeof value === 'string' && condition.test(value);
    if (condition && typeof condition === 'object' && !Array.isArray(condition) && !(condition instanceof Date)
        && Object.keys(condition).some(key => key.startsWith('$'))) {
        return Object.entries(condition).every(([op, arg]) => {
            switch (op) {
            case '$in': return Array.isArray(value) ? value.some(v => arg.some(a => equal(v, a))) : arg.some(a => equal(value, a));
            case '$nin': return !arg.some(a => (Array.isArray(value) ? value.some(v => equal(v, a)) : equal(value, a)));
            case '$ne': return Array.isArray(value) ? !value.some(v => equal(v, arg)) : !equal(value, arg);
            case '$exists': return (value !== undefined) === Boolean(arg);
            case '$gt': return value > arg;
            case '$not': return !matchValue(value, arg);
            case '$regex': return typeof value === 'string' && new RegExp(arg, condition.$options || '').test(value);
            case '$options': return true;
            case '$elemMatch': return Array.isArray(value) && value.some(item => matches(item, arg));
            default: throw new Error(`fake-mongo: no ${op}`);
            }
        });
    }
    if (Array.isArray(value) && !Array.isArray(condition)) return value.some(v => equal(v, condition));
    return equal(value, condition);
}
function equal(a, b) {
    if (a === undefined && b === null) return true;
    if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
    return JSON.stringify(a) === JSON.stringify(b);
}
function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, condition]) => {
        if (key === '$or') return condition.some(part => matches(doc, part));
        if (key === '$and') return condition.every(part => matches(doc, part));
        return matchValue(get(doc, key), condition);
    });
}
function setPath(doc, path, value) {
    const keys = path.split('.');
    let at = doc;
    keys.slice(0, -1).forEach(key => { if (at[key] == null || typeof at[key] !== 'object') at[key] = {}; at = at[key]; });
    at[keys.at(-1)] = clone(value);
}
function apply(doc, update) {
    for (const [path, value] of Object.entries(update.$set || {})) setPath(doc, path, value);
    for (const [path, value] of Object.entries(update.$inc || {})) setPath(doc, path, (Number(get(doc, path)) || 0) + value);
    for (const path of Object.keys(update.$unset || {})) {
        const keys = path.split('.');
        const parent = keys.length > 1 ? get(doc, keys.slice(0, -1).join('.')) : doc;
        if (parent) delete parent[keys.at(-1)];
    }
}

function collection(docs = [], { unique = [] } = {}) {
    let nextId = 1;
    const rows = docs.map(doc => ({ _id: doc._id ?? `id${nextId++}`, ...clone(doc) }));
    const cursor = list => {
        let out = list;
        const api = {
            sort(spec) {
                const [[key, dir]] = Object.entries(spec);
                out = out.slice().sort((a, b) => (get(a, key) > get(b, key) ? dir : get(a, key) < get(b, key) ? -dir : 0));
                return api;
            },
            limit(n) { out = out.slice(0, n); return api; },
            async toArray() { return clone(out); },
        };
        return api;
    };
    return {
        rows,
        find: (filter = {}) => cursor(rows.filter(doc => matches(doc, filter))),
        findOne: async (filter = {}) => clone(rows.find(doc => matches(doc, filter)) || null),
        countDocuments: async (filter = {}) => rows.filter(doc => matches(doc, filter)).length,
        async insertOne(doc) {
            for (const key of unique) if (rows.some(row => equal(get(row, key), get(doc, key)))) throw Object.assign(new Error('duplicate'), { code: 11000 });
            rows.push({ _id: `id${nextId++}`, ...clone(doc) });
            return { insertedId: rows.at(-1)._id };
        },
        async updateOne(filter, update) {
            const doc = rows.find(row => matches(row, filter));
            if (doc) apply(doc, update);
            return { matchedCount: doc ? 1 : 0, modifiedCount: doc ? 1 : 0 };
        },
        async updateMany(filter, update) {
            const found = rows.filter(row => matches(row, filter));
            found.forEach(doc => apply(doc, update));
            return { matchedCount: found.length, modifiedCount: found.length };
        },
        async deleteOne(filter) {
            const index = rows.findIndex(row => matches(row, filter));
            if (index >= 0) rows.splice(index, 1);
            return { deletedCount: index >= 0 ? 1 : 0 };
        },
        async createIndex() { return 'ok'; },
    };
}

module.exports = { collection, matches };
