import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { installGlobals } from './helpers-wled.mjs';
import { request, resetWarnThrottle } from '../dist/scripts/wled-client.js';
import logger from '../dist/scripts/logger.js';

const realFetch = fetch;
const realWarn = logger.warn;
let env;
let now;

beforeEach(() => {
    env = installGlobals();
    now = 1_000_000;
    mock.method(Date, 'now', () => now);
    logger.warn = () => {};
    resetWarnThrottle();
});

afterEach(() => {
    globalThis.fetch = realFetch;
    logger.warn = realWarn;
    mock.restoreAll();
    mock.timers.reset();
});

const okResponse = (data) => ({ ok: true, status: 200, json: async () => data });

test('no URI configured returns null without calling fetch', async () => {
    env.settings.uri = '';
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        return okResponse({});
    };
    assert.equal(await request('state'), null);
    assert.equal(calls, 0);
});

test('GET prepends uri/json/ and parses the body', async () => {
    const seen = [];
    globalThis.fetch = async (url, init) => {
        seen.push([url, init]);
        return okResponse({ seg: [] });
    };
    assert.deepEqual(await request('state'), { seg: [] });
    assert.equal(seen[0][0], 'http://wled.local/json/state');
    assert.notEqual(seen[0][1]?.method, 'POST');
});

test('POST adds v:true to the body', async () => {
    let init;
    globalThis.fetch = async (_url, i) => {
        init = i;
        return okResponse({});
    };
    await request('state', { seg: [{ id: 1 }] });
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { seg: [{ id: 1 }], v: true });
});

test('timeout aborts a never-resolving fetch and returns null', async () => {
    mock.timers.enable({ apis: ['setTimeout'] });
    globalThis.fetch = (_url, init) =>
        new Promise((_resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        });
    let isSettled = false;
    // eslint-disable-next-line unicorn/prefer-await -- the test must observe the still-pending promise
    const pending = request('state').then((value) => {
        isSettled = true;
        return value;
    });
    mock.timers.tick(4999);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(isSettled, false);
    assert.equal(env.warnings.length, 0);
    mock.timers.tick(1);
    assert.equal(await pending, null);
    assert.equal(env.warnings.length, 1);
});

test('a throwing settings.get resolves null without throwing', async () => {
    globalThis.game.settings.get = () => {
        throw new Error('not registered');
    };
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        return okResponse({});
    };
    assert.equal(await request('state'), null);
    assert.equal(calls, 0);
});

test('non-OK response returns null', async () => {
    globalThis.fetch = async () => ({ ok: false, status: 500, json: async () => ({}) });
    assert.equal(await request('state'), null);
});

test('invalid JSON returns null', async () => {
    globalThis.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => {
            throw new SyntaxError('bad');
        },
    });
    assert.equal(await request('info'), null);
});

test('fetch rejection returns null', async () => {
    globalThis.fetch = async () => {
        throw new TypeError('network down');
    };
    assert.equal(await request('state'), null);
});

test('GM gets one warning per 30 s window', async () => {
    globalThis.fetch = async () => {
        throw new TypeError('down');
    };
    await request('state');
    now += 1000;
    await request('state');
    now += 1000;
    await request('state');
    assert.equal(env.warnings.length, 1);
    now += 30_000;
    await request('state');
    assert.equal(env.warnings.length, 2);
});

test('a non-GM player never sees a warning', async () => {
    env = installGlobals({ isGM: false, isActiveGM: false });
    globalThis.fetch = async () => {
        throw new TypeError('down');
    };
    await request('state');
    assert.equal(env.warnings.length, 0);
});

test('a trailing slash on the address does not double the slash', async () => {
    const seen = [];
    globalThis.fetch = async (url) => {
        seen.push(url);
        return okResponse({});
    };
    env.settings.uri = 'https://wled.local/';
    await request('info');
    assert.equal(seen[0], 'https://wled.local/json/info');
});
