'use strict';

const { Worker, isMainThread, parentPort } = require('node:worker_threads');

const PASSWORD_TIMEOUT_MS = 15_000;
const MAX_PENDING = 24;

function busyError() {
    return Object.assign(new Error('Password verification is temporarily busy.'), { code: 'PASSWORD_BUSY' });
}

if (!isMainThread) {
    const bcrypt = require('bcryptjs');
    parentPort.on('message', async ({ operation, password, passwordHash }) => {
        try {
            const value = operation === 'hash'
                ? await bcrypt.hash(password, 10)
                : await bcrypt.compare(password, passwordHash);
            parentPort.postMessage({ ok: true, value });
        } catch (error) {
            parentPort.postMessage({ ok: false, error: error.message });
        }
    });
} else {
    let worker;
    let active;
    const queue = [];

    function stop(failed, error) {
        if (worker !== failed) return;
        worker = undefined;
        const job = active;
        active = undefined;
        if (job) {
            clearTimeout(job.timer);
            job.reject(error);
        }
        failed.terminate().catch(() => {});
        dispatch();
    }

    function dispatch() {
        if (active) return;
        active = queue.shift();
        if (!active) {
            worker?.unref();
            return;
        }
        if (!worker) {
            try {
                const current = new Worker(__filename);
                worker = current;
                current.on('message', ({ ok, value, error }) => {
                    if (worker !== current || !active) return;
                    const job = active;
                    active = undefined;
                    clearTimeout(job.timer);
                    if (ok) job.resolve(value);
                    else job.reject(new Error(error || 'Password operation failed.'));
                    dispatch();
                });
                current.on('error', error => stop(current, error));
                current.on('exit', code => stop(current, new Error(`Password worker exited with code ${code}.`)));
            } catch (error) {
                const job = active;
                active = undefined;
                clearTimeout(job.timer);
                job.reject(error);
                dispatch();
                return;
            }
        }
        worker.ref();
        try {
            worker.postMessage(active.payload);
        } catch (error) {
            stop(worker, error);
        }
    }

    function enqueue(payload) {
        if (queue.length >= MAX_PENDING) return Promise.reject(busyError());
        return new Promise((resolve, reject) => {
            const job = { payload, resolve, reject };
            job.timer = setTimeout(() => {
                if (active === job) return stop(worker, busyError());
                const index = queue.indexOf(job);
                if (index >= 0) queue.splice(index, 1);
                reject(busyError());
            }, PASSWORD_TIMEOUT_MS);
            queue.push(job);
            dispatch();
        });
    }

    module.exports = {
        hashPassword: password => enqueue({ operation: 'hash', password: String(password || '') }),
        comparePassword: (password, passwordHash) => enqueue({
            operation: 'compare', password: String(password || ''), passwordHash: String(passwordHash || ''),
        }),
    };
}
