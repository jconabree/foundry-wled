import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installGlobals, fakeDevice } from './helpers-wled.mjs';
import { onActorUpdate, resetEncounterState } from '../dist/scripts/encounter.js';
import { resetDeviceCache } from '../dist/scripts/wled-segments.js';
import { resetWarnThrottle } from '../dist/scripts/wled-client.js';
import logger from '../dist/scripts/logger.js';

const realFetch = globalThis.fetch;
const realDebug = logger.debug;
let device;
let env;

function actor(name, { hp = 10, max = 10, start, stop, flags = {}, parent } = {}) {
    const own = {};
    if (start !== undefined) own.startLed = start;
    if (stop !== undefined) own.stopLed = stop;
    if (parent !== undefined) own.parentActorId = parent;
    return {
        name,
        type: 'npc',
        system: { attributes: { hp: { value: hp, max } } },
        flags,
        ownership: {},
        getFlag: (scope, key) => (scope === 'foundry-wled' ? own[key] : undefined),
    };
}

const seg = (name) => device.segs.find((s) => s.n === name);
const hpChange = { system: { attributes: { hp: { value: 3 } } } };

beforeEach(() => {
    env = installGlobals();
    env.settings['enable-encounter'] = true;
    env.settings['gm-start'] = 100;
    env.settings['gm-end'] = 110;
    globalThis.game.users = { get: () => undefined };
    globalThis.game.actors = { get: () => undefined };
    globalThis.game.combat = { isActive: true };
    resetWarnThrottle();
    resetDeviceCache();
    resetEncounterState();
    device = fakeDevice();
    globalThis.fetch = device.fetch;
    logger.debug = () => {};
});

afterEach(() => {
    globalThis.fetch = realFetch;
    logger.debug = realDebug;
});

test('an actor owned only by an ignored account is GM-area on the HP path (no write)', async () => {
    globalThis.game.users = {
        get: (id) => (id === 'tbl' ? { name: 'Table', isGM: false } : undefined),
    };
    env.settings['ignored-owners'] = 'table';
    const pc = actor('Hero');
    pc.ownership = { tbl: 3 };
    await onActorUpdate(pc, hpChange);
    assert.equal(device.requests.filter((r) => r.method === 'POST').length, 0);
});

test('a player-owned actor with a range still updates its segment on the HP path', async () => {
    globalThis.game.users = {
        get: (id) => (id === 'tbl' ? { name: 'Table', isGM: false } : undefined),
    };
    env.settings['ignored-owners'] = 'table';
    const pc = actor('Hero', { start: 5, stop: 9 });
    pc.ownership = { tbl: 3 };
    await onActorUpdate(pc, hpChange);
    assert.ok(seg('hero'));
});

test('an update without an hp change does nothing', async () => {
    await onActorUpdate(actor('Goblin', { start: 1, stop: 5 }), { name: 'Renamed' });
    assert.equal(device.requests.length, 0);
});

test('an hp change updates only that actor segment', async () => {
    await onActorUpdate(actor('Goblin', { hp: 3, start: 10, stop: 20 }), hpChange);

    assert.deepEqual(device.segs.map((s) => s.n).filter(Boolean), ['goblin']);
    assert.deepEqual(seg('goblin').col[0], [179, 77, 5]);
    assert.equal(seg('goblin').on, true);
});

test('an hp change never writes the dm segment (GM-area actor)', async () => {
    await onActorUpdate(actor('Ogre', { hp: 3 }), hpChange);

    assert.equal(seg('dm'), undefined);
    assert.equal(device.requests.length, 0);
});

test('a summoned actor updates the summoner segment (summon origin)', async () => {
    const summoner = actor('Goblin', { start: 10, stop: 20 });
    const realFromUuidSync = globalThis.fromUuidSync;
    globalThis.fromUuidSync = (uuid) => (uuid === 'Item.live' ? { actor: summoner } : null);
    try {
        const wolf = actor('Wolf', {
            hp: 5,
            flags: { dnd5e: { summon: { origin: 'Item.live' } } },
        });
        await onActorUpdate(wolf, hpChange);
    } finally {
        globalThis.fromUuidSync = realFromUuidSync;
    }

    assert.ok(seg('goblin'));
    assert.equal(seg('wolf'), undefined);
});

test('a legacy parentActorId-only summon still resolves to the summoner', async () => {
    const summoner = actor('Goblin', { start: 10, stop: 20 });
    globalThis.game.actors = { get: (id) => (id === 'p1' ? summoner : undefined) };
    await onActorUpdate(actor('Wolf', { hp: 5, parent: 'p1' }), hpChange);

    assert.ok(seg('goblin'));
    assert.equal(seg('wolf'), undefined);
});

test('a non-writer client sends nothing', async () => {
    installGlobals({ isGM: true, isActiveGM: false });
    globalThis.game.settings.get = () => true;
    globalThis.game.combat = { isActive: true };
    await onActorUpdate(actor('Goblin', { start: 10, stop: 20 }), hpChange);
    assert.equal(device.requests.length, 0);
});

test('nothing happens outside an active combat or when disabled', async () => {
    globalThis.game.combat = { isActive: false };
    await onActorUpdate(actor('Goblin', { start: 10, stop: 20 }), hpChange);
    assert.equal(device.requests.length, 0);

    globalThis.game.combat = { isActive: true };
    env.settings['enable-encounter'] = false;
    await onActorUpdate(actor('Goblin', { start: 10, stop: 20 }), hpChange);
    assert.equal(device.requests.length, 0);
});
