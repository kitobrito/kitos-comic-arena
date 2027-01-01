'use strict';

// Keep popular public reads from issuing the same database scan for every visitor.
function createPublicReadCache(load, { freshMs = 45_000, retryMs = 10_000, now = Date.now } = {}) {
    let value;
    let hasValue = false;
    let refreshAt = 0;
    let pending;
    let generation = 0;
    let lastError;

    function refresh() {
        const version = generation;
        const request = Promise.resolve().then(load).then(next => {
            if (version === generation) {
                value = next;
                hasValue = true;
                refreshAt = now() + freshMs;
                lastError = undefined;
            }
            return next;
        }, error => {
            if (version === generation) {
                lastError = error;
                refreshAt = now() + retryMs;
            }
            if (version === generation && hasValue) return value;
            throw error;
        }).finally(() => {
            if (pending === request) pending = undefined;
        });
        pending = request;
        return request;
    }

    function read() {
        if (now() < refreshAt) return hasValue ? Promise.resolve(value) : Promise.reject(lastError);
        const request = pending || refresh();
        // With an existing snapshot, a slow refresh should not block page requests.
        if (hasValue) {
            void request.catch(() => {});
            return Promise.resolve(value);
        }
        return request;
    }

    function invalidate() {
        generation++;
        pending = undefined;
        hasValue = false;
        refreshAt = 0;
        lastError = undefined;
    }

    return { read, invalidate };
}

module.exports = { createPublicReadCache };
