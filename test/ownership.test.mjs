import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fakeUsers, ownerPermission } from './helpers-wled.mjs';
import { isDisplayAccount, isPlayerOwned } from '../dist/scripts/ownership.js';

const users = {
    gm: { name: 'Gamemaster', isGM: true },
    table: { name: 'Table', isGM: false },
    display: { name: 'Screen', isGM: false },
    bob: { name: 'Bob', isGM: false },
};
let mcdActive;
let playerdata;
const original = globalThis.game;

beforeEach(() => {
    mcdActive = true;
    playerdata = { display: { display: true }, bob: { display: false } };
    globalThis.game = {
        users: fakeUsers(users),
        modules: {
            get: (id) => (id === 'monks-common-display' ? { active: mcdActive } : undefined),
        },
        settings: {
            get: (module, key) => {
                if (module === 'monks-common-display' && key === 'playerdata') {
                    if (playerdata instanceof Error) throw playerdata;
                    return playerdata;
                }
                return undefined;
            },
        },
    };
});
afterEach(() => {
    globalThis.game = original;
});

const actor = (ownership) => ({ ownership, testUserPermission: ownerPermission });

test('GM owner only is not player owned', () => {
    assert.equal(isPlayerOwned(actor({ gm: 3 })), false);
});

test('MCD display account owner is not player owned', () => {
    assert.equal(isPlayerOwned(actor({ display: 3 })), false);
});

test('ignored-name owner is not player owned', () => {
    assert.equal(isPlayerOwned(actor({ table: 3 }), ['Table']), false);
    assert.equal(isPlayerOwned(actor({ table: 3 })), true);
});

test('normal player with OWNER level is player owned', () => {
    assert.equal(isPlayerOwned(actor({ gm: 3, bob: 3 })), true);
});

test('lower ownership levels do not count', () => {
    assert.equal(isPlayerOwned(actor({ bob: 2 })), false);
});

test('unknown user ids are ignored', () => {
    assert.equal(isPlayerOwned(actor({ ghost: 3 })), false);
});

test('inactive MCD skips the display rule', () => {
    mcdActive = false;
    assert.equal(isDisplayAccount('display'), false);
    assert.equal(isPlayerOwned(actor({ display: 3 })), true);
});

test('playerdata throwing is treated as not a display account', () => {
    playerdata = new Error('boom');
    assert.equal(isDisplayAccount('display'), false);
});

test('ignored names are trimmed-list, case-insensitive matches', () => {
    assert.equal(isPlayerOwned(actor({ table: 3 }), ['table']), false);
    assert.equal(isPlayerOwned(actor({ table: 3 }), ['TABLE']), false);
    assert.equal(isPlayerOwned(actor({ bob: 3 }), ['table']), true);
});

test('ownership.default OWNER counts for non-GM users, but not for ignored ones', () => {
    assert.equal(isPlayerOwned(actor({ default: 3 })), true);
    assert.equal(isPlayerOwned(actor({ default: 3, bob: 0 }), ['table', 'screen']), false);
    assert.equal(isPlayerOwned(actor({ default: 3 }), ['table', 'screen', 'bob']), false);
});
