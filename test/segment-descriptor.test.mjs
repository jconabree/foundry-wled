/*
 * Rule (from scripts/actor.js getActorSegment): an actor with no usable LED range
 * and no player owner is a GM-area actor (isGmArea true, range comes from the GM
 * settings); an actor with no usable range that IS player owned is skipped (today
 * returns undefined, so describeActor returns null). Summons use the summoner's
 * range and key; a summon without a resolvable summoner is skipped.
 */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fakeUsers, ownerPermission } from './helpers-wled.mjs';
import { describeActor, readLedRange } from '../dist/scripts/segment-descriptor.js';

const originalGame = globalThis.game;
const originalFromUuidSync = globalThis.fromUuidSync;
const users = { gm: { name: 'Gamemaster', isGM: true }, bob: { name: 'Bob', isGM: false } };
const live = new Map();

beforeEach(() => {
    live.clear();
    globalThis.game = {
        users: fakeUsers(users),
        modules: { get: () => undefined },
        actors: { get: (id) => live.get(id) },
    };
    globalThis.fromUuidSync = () => null;
});
afterEach(() => {
    globalThis.game = originalGame;
    globalThis.fromUuidSync = originalFromUuidSync;
});

const makeActor = ({
    name = 'Elara',
    type = 'character',
    hp = { value: 5, max: 10 },
    flags = {},
    ownership = {},
    dnd5e = {},
} = {}) => ({
    name,
    type,
    system: hp === null ? {} : { attributes: { hp } },
    flags: { dnd5e },
    ownership,
    testUserPermission: ownerPermission,
    getFlag: (scope, key) => (scope === 'foundry-wled' ? flags[key] : undefined),
});

test('null actor -> null', () => {
    assert.equal(describeActor(null, {}), null);
});

test('actor without hp -> null', () => {
    assert.equal(describeActor(makeActor({ hp: null }), {}), null);
});

test('hp.max of 0 gives healthPercent 0', () => {
    const d = describeActor(
        makeActor({ hp: { value: 0, max: 0 }, flags: { startLed: 0, stopLed: 5 } }),
        {},
    );
    assert.equal(d?.healthPercent, 0);
});

test('actor with a range (string flags, 0 start) uses its own key and range', () => {
    const d = describeActor(makeActor({ flags: { startLed: '0', stopLed: '12' } }), {});
    assert.deepEqual(d, {
        key: { main: 'elara', pre: 'elara-pre', post: 'elara-post' },
        isGmArea: false,
        isCharacter: true,
        healthPercent: 50,
        range: { start: 0, stop: 12 },
    });
});

test('no range + not player owned -> GM area', () => {
    const d = describeActor(makeActor({ type: 'npc', ownership: { gm: 3 } }), {});
    assert.equal(d?.isGmArea, true);
    assert.equal(d?.key, null);
    assert.equal(d?.range, null);
    assert.equal(d?.isCharacter, false);
});

test('no range + player owned -> skipped (today returns undefined)', () => {
    assert.equal(describeActor(makeActor({ ownership: { bob: 3 } }), {}), null);
});

test('ignoredNames make an otherwise player-owned actor GM area', () => {
    const d = describeActor(makeActor({ ownership: { bob: 3 } }), { ignoredNames: ['Bob'] });
    assert.equal(d?.isGmArea, true);
});

test('a range with only one end falls through to the ownership rule', () => {
    const d = describeActor(makeActor({ flags: { startLed: 3 }, ownership: { bob: 3 } }), {});
    assert.equal(d, null);
});

test('summon uses the summoner range, key and the summon health', () => {
    live.set('p1', makeActor({ name: 'Mira', flags: { startLed: 2, stopLed: 8 } }));
    const d = describeActor(
        makeActor({
            name: 'Wolf',
            type: 'npc',
            hp: { value: 1, max: 4 },
            flags: { parentActorId: 'p1' },
        }),
        {},
    );
    assert.equal(d?.key?.main, 'mira');
    assert.deepEqual(d?.range, { start: 2, stop: 8 });
    assert.equal(d?.healthPercent, 25);
});

test('summon without a resolvable summoner -> null', () => {
    const d = describeActor(
        makeActor({
            name: 'Wolf',
            flags: { parentActorId: 'gone' },
        }),
        {},
    );
    assert.equal(d, null);
});

test('actor whose name strips to nothing -> null', () => {
    assert.equal(
        describeActor(makeActor({ name: '000', flags: { startLed: 0, stopLed: 5 } }), {}),
        null,
    );
});

test('negative or NaN hp.max gives healthPercent 0', () => {
    const range = { startLed: 0, stopLed: 5 };
    const neg = describeActor(makeActor({ hp: { value: 5, max: -10 }, flags: range }), {});
    const nan = describeActor(makeActor({ hp: { value: 5, max: NaN }, flags: range }), {});
    assert.equal(neg?.healthPercent, 0);
    assert.equal(nan?.healthPercent, 0);
});

test('undefined hp.value with a positive max -> null', () => {
    const d = describeActor(
        makeActor({ hp: { value: undefined, max: 10 }, flags: { startLed: 0, stopLed: 5 } }),
        {},
    );
    assert.equal(d, null);
});

test('readLedRange reads numeric flags', () => {
    assert.deepEqual(readLedRange(makeActor({ flags: { startLed: 3, stopLed: 9 } })), {
        start: 3,
        stop: 9,
    });
});

test('readLedRange is null when both flags are unset', () => {
    assert.equal(readLedRange(makeActor()), null);
});

test('summon resolved through flags.dnd5e.summon.origin uses the summoner range', () => {
    const origin = makeActor({ name: 'Mira', flags: { startLed: 1, stopLed: 4 } });
    globalThis.fromUuidSync = (uuid) => (uuid === 'Item.live' ? { actor: origin } : null);
    const wolf = makeActor({ name: 'Wolf', type: 'npc' });
    wolf.flags.dnd5e = { summon: { origin: 'Item.live' } };
    const d = describeActor(wolf, {});
    assert.equal(d?.key?.main, 'mira');
    assert.deepEqual(d?.range, { start: 1, stop: 4 });
});
