import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { installGlobals, fakeDevice, fakeUsers, ownerPermission } from './helpers-wled.mjs';
import {
    onCombatUpdate,
    onUpdateCombat,
    onCombatDelete,
    warnIfNoUri,
    resetEncounterState,
} from '../dist/scripts/encounter.js';
import { resetDeviceCache, enqueue } from '../dist/scripts/wled-segments.js';
import { resetWarnThrottle } from '../dist/scripts/wled-client.js';
import logger from '../dist/scripts/logger.js';

const realFetch = globalThis.fetch;
const realDebug = logger.debug;
const realWarn = logger.warn;
let device;
let env;

function actor(name, { hp = 10, max = 10, start, stop, type = 'npc' } = {}) {
    const flags = { 'foundry-wled': {} };
    if (start !== undefined) flags['foundry-wled'].startLed = start;
    if (stop !== undefined) flags['foundry-wled'].stopLed = stop;
    return {
        name,
        type,
        system: { attributes: { hp: { value: hp, max } } },
        flags: {},
        ownership: {},
        testUserPermission: ownerPermission,
        getFlag: (scope, key) => (scope === 'foundry-wled' ? flags[scope][key] : undefined),
    };
}

const seg = (name) => device.segs.find((s) => s.n === name);

beforeEach(() => {
    env = installGlobals();
    env.settings['enable-encounter'] = true;
    env.settings['gm-start'] = 100;
    env.settings['gm-end'] = 110;
    env.settings['gm-inactive'] = 40;
    globalThis.game.users = { get: () => undefined };
    globalThis.game.actors = { get: () => undefined };
    resetWarnThrottle();
    resetDeviceCache();
    resetEncounterState();
    device = fakeDevice();
    globalThis.fetch = device.fetch;
    logger.debug = () => {};
    logger.warn = () => {};
});

afterEach(() => {
    globalThis.fetch = realFetch;
    logger.debug = realDebug;
    logger.warn = realWarn;
});

const combat = (turns, extra = {}) => ({ active: true, turns, turn: 0, ...extra });

test('combat turn lights the actor segments and the active turn', async () => {
    const goblin = actor('Goblin Boss', { hp: 5, max: 10, start: '10', stop: '20' });
    const dm = actor('Ogre');
    await onCombatUpdate(combat([{ actor: goblin }, { actor: dm }]), { turn: 0 });
    await enqueue(async () => {});

    assert.deepEqual(seg('goblin').col[0], [128, 127, 5]);
    assert.equal(seg('goblin').on, true);
    assert.equal(seg('goblin-pre').on, true);
    assert.equal(seg('goblin-pre').start, 9);
    assert.equal(seg('goblin-post').start, 20);
    assert.deepEqual(seg('dm').col[0], [40, 40, 40]);
    assert.equal(seg('dm').start, 100);
    assert.equal(seg('dm').stop, 110);
});

test('the dm segment is white on the GM turn and the pre/post markers go dark', async () => {
    const goblin = actor('Goblin', { start: 10, stop: 20 });
    const dm = actor('Ogre');
    await onCombatUpdate(combat([{ actor: goblin }, { actor: dm }]), { turn: 1 });

    assert.deepEqual(seg('dm').col[0], [255, 255, 255]);
    assert.equal(seg('goblin-pre').on, false);
    assert.equal(seg('goblin').on, true);
});

test('a combatant whose token actor differs uses the token actor HP', async () => {
    const tokenActor = actor('Goblin', { hp: 2, max: 10, start: 10, stop: 20 });
    const worldActor = actor('Goblin', { hp: 10, max: 10, start: 10, stop: 20 });
    globalThis.game.actors = { get: () => worldActor }; // must not be consulted
    await onCombatUpdate(combat([{ actor: tokenActor, actorId: 'w' }]), { turn: 0 });

    assert.deepEqual(seg('goblin').col[0], [204, 51, 5]);
});

test('combatants without an actor are skipped', async () => {
    await onCombatUpdate(
        combat([{ actor: null }, { actor: actor('Orc', { start: 1, stop: 5 }) }]),
        {
            turn: 1,
        },
    );
    assert.ok(seg('orc'));
});

test('zero turns switch off every segment lit earlier and never throw', async () => {
    const goblin = actor('Goblin', { start: 10, stop: 20 });
    await onCombatUpdate(combat([{ actor: goblin }]), { turn: 0 });
    assert.equal(seg('goblin').on, true);

    await onCombatUpdate(combat([]), { turn: 0 });
    assert.equal(seg('goblin').on, false);
    assert.equal(seg('goblin-pre').on, false);
    assert.equal(seg('goblin-post').on, false);
});

test('zero turns with nothing lit sends no device request and does not throw', async () => {
    await onCombatUpdate(combat([]), { turn: 0 });
    assert.equal(device.requests.length, 0);
});

test('deleteCombat switches the combat segments off', async () => {
    const goblin = actor('Goblin', { start: 10, stop: 20 });
    const c = combat([{ actor: goblin }]);
    await onCombatUpdate(c, { turn: 0 });
    await onCombatDelete(c);

    assert.equal(seg('goblin').on, false);
});

test('a non-writer client sends no device requests', async () => {
    installGlobals({ isGM: true, isActiveGM: false });
    globalThis.game.settings.get = () => true;
    const goblin = actor('Goblin', { start: 10, stop: 20 });
    await onCombatUpdate(combat([{ actor: goblin }]), { turn: 0 });
    await onCombatDelete(combat([{ actor: goblin }]));

    assert.equal(device.requests.length, 0);
});

test('nothing happens while auto encounter is disabled', async () => {
    env.settings['enable-encounter'] = false;
    await onCombatUpdate(combat([{ actor: actor('Goblin', { start: 10, stop: 20 }) }]), {
        turn: 0,
    });
    assert.equal(device.requests.length, 0);
});

test('warns once when encounters are enabled without a URI', () => {
    env.settings.uri = '';
    warnIfNoUri();
    assert.equal(env.warnings.length, 1);
    assert.equal(env.warnings[0], 'foundry-wled.warnings.noUri');
});

test('no URI warning for a GM who is not the active GM', () => {
    env.settings.uri = '';
    globalThis.game.user.isActiveGM = false;
    warnIfNoUri();
    assert.equal(env.warnings.length, 0);
});

test('no URI warning when a URI is set, encounters are off, or the user is a player', () => {
    warnIfNoUri();
    assert.equal(env.warnings.length, 0);

    env.settings.uri = '';
    env.settings['enable-encounter'] = false;
    warnIfNoUri();
    assert.equal(env.warnings.length, 0);

    env.settings['enable-encounter'] = true;
    globalThis.game.user.isGM = false;
    globalThis.game.user.isActiveGM = false;
    warnIfNoUri();
    assert.equal(env.warnings.length, 0);
});

test('an actor owned only by an ignored account uses the GM area', async () => {
    globalThis.game.users = fakeUsers({ tbl: { name: 'Table', isGM: false } });
    const pc = actor('Hero');
    pc.ownership = { tbl: 3 };

    await onCombatUpdate(combat([{ actor: pc }]), { turn: 0 });
    assert.equal(seg('dm'), undefined, 'owned by a player: skipped');

    env.settings['ignored-owners'] = ' table ';
    await onCombatUpdate(combat([{ actor: pc }]), { turn: 0 });
    assert.ok(seg('dm'), 'ignored owner: GM area');
});

test('updateCombat from another user lights on the writer (turn change)', async () => {
    const goblin = actor('Goblin', { start: 10, stop: 20 });
    const dm = actor('Ogre');
    // Arguments of the v14 updateCombat hook: (document, changed, options, userId).
    await onUpdateCombat(combat([{ actor: goblin }, { actor: dm }]), { turn: 1 }, {}, 'other');
    assert.deepEqual(seg('dm').col[0], [255, 255, 255]);
});

test('updateCombat lights on round and active changes, ignores unrelated changes', async () => {
    const goblin = actor('Goblin', { start: 10, stop: 20 });
    await onUpdateCombat(combat([{ actor: goblin }]), { name: 'x' }, {}, 'other');
    assert.equal(device.requests.length, 0);
    await onUpdateCombat(combat([{ actor: goblin }]), { round: 2 }, {}, 'other');
    assert.ok(seg('goblin'));
});

test('updateCombat does nothing on a non-writer client', async () => {
    globalThis.game.user.isActiveGM = false;
    await onUpdateCombat(combat([{ actor: actor('Goblin', { start: 10, stop: 20 }) }]), {
        turn: 0,
    });
    assert.equal(device.requests.length, 0);
});

test('deleting one combat only switches off the names that combat lit', async () => {
    const a = combat([{ actor: actor('Goblin', { start: 10, stop: 20 }) }], { id: 'a' });
    const b = combat([{ actor: actor('Orc', { start: 30, stop: 40 }) }], { id: 'b' });
    await onCombatUpdate(a, { turn: 0 });
    await onCombatUpdate(b, { turn: 0 });
    await onCombatDelete(a);

    assert.equal(seg('goblin').on, false);
    assert.equal(seg('orc').on, true);
});

test('deleting a combat that lit nothing leaves the live lights alone', async () => {
    const live = combat([{ actor: actor('Goblin', { start: 10, stop: 20 }) }], { id: 'a' });
    const prepared = combat([{ actor: actor('Goblin', { start: 10, stop: 20 }) }], { id: 'p' });
    await onCombatUpdate(live, { turn: 0 });
    const before = device.requests.length;
    await onCombatDelete(prepared);

    assert.equal(device.requests.length, before);
    assert.equal(seg('goblin').on, true);
});
