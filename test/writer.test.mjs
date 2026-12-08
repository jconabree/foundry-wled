import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installGlobals } from './helpers-wled.mjs';
import { isWriter } from '../dist/scripts/writer.js';

beforeEach(() => {
    installGlobals();
});

test('active GM self is the writer', () => {
    installGlobals({ isGM: true, isActiveGM: true });
    assert.equal(isWriter(), true);
});

test('a non-active GM is not the writer', () => {
    installGlobals({ isGM: true, isActiveGM: false });
    assert.equal(isWriter(), false);
});

test('a player is not the writer', () => {
    installGlobals({ isGM: false, isActiveGM: false });
    assert.equal(isWriter(), false);
});

test('missing game.user is not the writer', () => {
    globalThis.game = {};
    assert.equal(isWriter(), false);
});
