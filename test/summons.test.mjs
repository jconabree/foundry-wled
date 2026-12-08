import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSummoner } from '../dist/scripts/summons.js';

const originalGame = globalThis.game;
const originalFromUuidSync = globalThis.fromUuidSync;
const parent = { id: 'p1', name: 'Parent' };
const origin = { id: 'o1', name: 'Origin' };

beforeEach(() => {
    globalThis.game = { actors: { get: (id) => (id === 'p1' ? parent : undefined) } };
    globalThis.fromUuidSync = (uuid) => (uuid === 'Item.live' ? { actor: origin } : null);
});
afterEach(() => {
    globalThis.game = originalGame;
    globalThis.fromUuidSync = originalFromUuidSync;
});

const summon = ({ originUuid, parentId } = {}) => ({
    flags: { dnd5e: originUuid ? { summon: { origin: originUuid } } : {} },
    getFlag: (scope, key) =>
        scope === 'foundry-wled' && key === 'parentActorId' ? parentId : undefined,
});

test('resolves via flags.dnd5e.summon.origin', () => {
    assert.equal(resolveSummoner(summon({ originUuid: 'Item.live' })), origin);
});

test('falls back to the parentActorId flag when origin is missing', () => {
    assert.equal(resolveSummoner(summon({ parentId: 'p1' })), parent);
});

test('returns null when the summoner was deleted', () => {
    assert.equal(resolveSummoner(summon({ originUuid: 'Item.gone', parentId: 'gone' })), null);
});

test('returns null when there is no summon information', () => {
    assert.equal(resolveSummoner(summon()), null);
});

test('a throwing origin lookup falls back to the live parentActorId', () => {
    globalThis.fromUuidSync = () => {
        throw new Error('invalid uuid');
    };
    assert.equal(resolveSummoner(summon({ originUuid: 'Compendium.bad', parentId: 'p1' })), parent);
});

test('a dead origin with a live parentActorId falls back to the parent', () => {
    assert.equal(resolveSummoner(summon({ originUuid: 'Item.gone', parentId: 'p1' })), parent);
});
