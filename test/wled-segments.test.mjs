import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installGlobals, fakeDevice } from './helpers-wled.mjs';
import {
    enqueue,
    applySegments,
    switchOff,
    resetDeviceCache,
} from '../dist/scripts/wled-segments.js';
import { resetWarnThrottle } from '../dist/scripts/wled-client.js';
import logger from '../dist/scripts/logger.js';

const realFetch = globalThis.fetch;
const realError = logger.error;
const realWarn = logger.warn;
const realDebug = logger.debug;
let warns;
let device;
let errors;

beforeEach(() => {
    installGlobals();
    resetWarnThrottle();
    resetDeviceCache();
    device = fakeDevice();
    globalThis.fetch = device.fetch;
    errors = [];
    logger.error = (...a) => errors.push(a);
    warns = [];
    logger.warn = (...a) => warns.push(a);
    logger.debug = () => {};
});

afterEach(() => {
    globalThis.fetch = realFetch;
    logger.error = realError;
    logger.warn = realWarn;
    logger.debug = realDebug;
});

const posts = () => device.requests.filter((r) => r.method === 'POST');
const upd = (name, start, stop, extra = {}) => ({
    name,
    start,
    stop,
    on: true,
    col: [1, 2, 3],
    ...extra,
});

test('enqueue runs operations strictly in order', async () => {
    const log = [];
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    await Promise.all([
        enqueue(async () => {
            log.push('a-start');
            await delay(15);
            log.push('a-end');
        }),
        enqueue(async () => {
            log.push('b-start');
            await delay(1);
            log.push('b-end');
        }),
        enqueue(async () => {
            log.push('c-start');
            log.push('c-end');
        }),
    ]);
    assert.deepEqual(log, ['a-start', 'a-end', 'b-start', 'b-end', 'c-start', 'c-end']);
});

test('enqueue returns the op value; a rejecting op is logged and the next still runs', async () => {
    const first = enqueue(async () => {
        throw new Error('boom');
    });
    const second = enqueue(async () => 42);
    assert.equal(await first, undefined);
    assert.equal(await second, 42);
    assert.equal(errors.length, 1);
});

test('missing segment is created with the confirmed payload, then updated', async () => {
    await applySegments([upd('goblin', 10, 20)]);
    const [create, update] = posts();
    assert.deepEqual(create.body.seg, [
        {
            id: 1,
            start: 10,
            stop: 20,
            n: 'goblin',
            on: false,
            frz: false,
            col: [
                [1, 2, 3],
                [0, 0, 0],
                [0, 0, 0],
            ],
        },
    ]);
    assert.equal(create.body.v, true);
    assert.equal(update.body.seg[0].id, 1);
    assert.equal(update.body.seg[0].on, true);
    assert.equal(device.segs.filter((s) => s.n === 'goblin').length, 1);
});

test('existing segment is updated by id without a create', async () => {
    device.reset([
        { id: 0, start: 0, stop: 120 },
        { id: 3, start: 0, stop: 5, n: 'goblin' },
    ]);
    await applySegments([upd('goblin', 10, 20)]);
    assert.equal(posts().length, 1);
    assert.equal(posts()[0].body.seg[0].id, 3);
    assert.equal(posts()[0].body.seg[0].start, 10);
    assert.equal(posts()[0].body.seg[0].n, undefined);
});

test('default segment 0 is created when absent', async () => {
    device.reset([]);
    await applySegments([upd('goblin', 10, 20)]);
    const created = posts()[0].body.seg;
    assert.deepEqual(
        created.find((s) => s.id === 0),
        { id: 0, start: 0, stop: 120 },
    );
    assert.equal(created.find((s) => s.n === 'goblin').id, 1);
});

test('a -pre segment starting below 0 is clamped to 0', async () => {
    await applySegments([upd('goblin-pre', -4, 3)]);
    const seg = device.segs.find((s) => s.n === 'goblin-pre');
    assert.equal(seg.start, 0);
    const preFromZero = upd('orc-pre', 0, 3);
    await applySegments([preFromZero]);
    assert.equal(device.segs.find((s) => s.n === 'orc-pre').start, 0);
});

test('overlapping applySegments for the same new name create exactly once', async () => {
    await Promise.all([
        applySegments([upd('goblin', 10, 20)]),
        applySegments([upd('goblin', 10, 18)]),
    ]);
    assert.equal(device.segs.filter((s) => s.n === 'goblin').length, 1);
    const creates = posts().filter((p) => p.body.seg.some((s) => s.n === 'goblin'));
    assert.equal(creates.length, 1);
    assert.equal(device.segs.find((s) => s.n === 'goblin').stop, 18);
});

test('device reset between operations re-reads state and recreates, never reusing remembered ids', async () => {
    await applySegments([upd('goblin', 10, 20)]);
    const firstId = device.segs.find((s) => s.n === 'goblin').id;
    // Power cycle: names gone, the id is now owned by an unrelated segment.
    device.reset([
        { id: 0, start: 0, stop: 120 },
        { id: firstId, start: 50, stop: 60, n: 'stranger' },
    ]);
    device.requests.length = 0;
    await applySegments([upd('goblin', 10, 20)]);
    assert.equal(device.requests[0].method, 'GET');
    const goblin = device.segs.find((s) => s.n === 'goblin');
    assert.ok(goblin);
    assert.notEqual(goblin.id, firstId);
    const stranger = device.segs.find((s) => s.n === 'stranger');
    assert.deepEqual([stranger.start, stranger.stop], [50, 60]);
});

test('applySegments resolves without rejecting when the device is unreachable', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        throw new TypeError('down');
    };
    await applySegments([upd('goblin', 10, 20)]);
    assert.equal(calls, 1);
    assert.equal(errors.length, 0);
});

test('switchOff resolves without rejecting when the device is unreachable', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        throw new TypeError('down');
    };
    await switchOff(['goblin']);
    assert.equal(calls, 1);
    assert.equal(errors.length, 0);
});

test('a failed create skips the update POST', async () => {
    const inner = device.fetch;
    globalThis.fetch = async (url, init = {}) => {
        if (init.method === 'POST') {
            device.requests.push({ url, method: 'POST', body: JSON.parse(init.body) });
            return { ok: false, status: 500, json: async () => ({}) };
        }
        return inner(url, init);
    };
    await applySegments([upd('goblin', 10, 20)]);
    assert.equal(posts().length, 1);
});

test('sparse ids {0,2,5} give new names ids 1 and 3', async () => {
    device.reset([
        { id: 0, start: 0, stop: 120 },
        { id: 2, start: 0, stop: 1, n: 'a' },
        { id: 5, start: 0, stop: 1, n: 'b' },
    ]);
    await applySegments([upd('x', 1, 2), upd('y', 3, 4)]);
    assert.equal(device.segs.find((s) => s.n === 'x').id, 1);
    assert.equal(device.segs.find((s) => s.n === 'y').id, 3);
});

test('several creates in one call get distinct ids', async () => {
    await applySegments([upd('a', 1, 2), upd('b', 3, 4), upd('c', 5, 6)]);
    const ids = device.segs.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(device.segs.filter((s) => s.n).length, 3);
});

test('missing default segment 0 plus several names together', async () => {
    device.reset([]);
    await applySegments([upd('a', 1, 2), upd('b', 3, 4)]);
    const ids = device.segs.map((s) => s.id).sort();
    assert.deepEqual(ids, [0, 1, 2]);
    assert.equal(device.segs.find((s) => s.id === 0).n, undefined);
});

test('names past leds.maxseg are skipped with a warning; the rest still apply', async () => {
    device = fakeDevice([{ id: 0, start: 0, stop: 120 }], { maxseg: 2 });
    globalThis.fetch = device.fetch;
    await applySegments([upd('a', 1, 2), upd('b', 3, 4)]);
    assert.ok(device.segs.find((s) => s.n === 'a'));
    assert.equal(
        device.segs.find((s) => s.n === 'b'),
        undefined,
    );
    assert.equal(warns.length, 1);
});

test('maxseg is read from /json/info once and cached', async () => {
    device = fakeDevice([{ id: 0, start: 0, stop: 120 }], { maxseg: 16 });
    globalThis.fetch = device.fetch;
    await applySegments([upd('a', 1, 2)]);
    await applySegments([upd('b', 1, 2)]);
    assert.equal(device.requests.filter((r) => r.url.endsWith('/info')).length, 1);
    assert.equal(device.requests.filter((r) => r.url.endsWith('/info')).length, 1);
});

test('maxseg falls back to 32 when /json/info lacks it', async () => {
    device.reset(Array.from({ length: 32 }, (_, id) => ({ id, start: 0, stop: 1, n: `s${id}` })));
    await applySegments([upd('overflow', 1, 2)]);
    assert.equal(
        device.segs.find((s) => s.n === 'overflow'),
        undefined,
    );
});

test('switchOff turns existing named segments off and ignores missing ones', async () => {
    device.reset([
        { id: 0, start: 0, stop: 120 },
        { id: 2, start: 0, stop: 5, n: 'goblin', on: true },
    ]);
    await switchOff(['goblin', 'ghost']);
    assert.equal(posts().length, 1);
    assert.deepEqual(posts()[0].body.seg, [{ id: 2, on: false }]);
    assert.equal(device.segs.find((s) => s.n === 'goblin').on, false);
});
