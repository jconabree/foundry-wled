import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeSegments } from '../dist/scripts/dedupe.js';

const keyOf = (main) => ({ main, pre: `${main}-pre`, post: `${main}-post` });
const d = (main, extra = {}) => ({
    key: keyOf(main),
    isGmArea: false,
    isCharacter: false,
    healthPercent: 50,
    range: { start: 0, stop: 5 },
    ...extra,
});

test('empty input -> []', () => {
    assert.deepEqual(dedupeSegments([], 0), []);
});

test('marks the descriptor at activeIndex active', () => {
    const out = dedupeSegments([d('a'), d('b')], 1);
    assert.deepEqual(
        out.map((s) => s.isActive),
        [false, true],
    );
});

test('two combatants sharing a main key collapse to one; the active one wins', () => {
    const out = dedupeSegments(
        [d('orc', { healthPercent: 10 }), d('orc', { healthPercent: 90 })],
        1,
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].isActive, true);
});

test('active flag is kept when the active one comes first', () => {
    const out = dedupeSegments([d('orc'), d('orc')], 0);
    assert.equal(out.length, 1);
    assert.equal(out[0].isActive, true);
});

test('a character replaces a non-active duplicate', () => {
    const out = dedupeSegments(
        [d('x', { healthPercent: 10 }), d('x', { isCharacter: true, healthPercent: 80 })],
        -1,
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].healthPercent, 80);
});

test('a character does not replace an active duplicate', () => {
    const out = dedupeSegments(
        [d('x', { healthPercent: 10 }), d('x', { isCharacter: true, healthPercent: 80 })],
        0,
    );
    assert.equal(out[0].healthPercent, 10);
});

test('all GM-area descriptors collapse into one, active if any is active', () => {
    const gm = () => d('ignored', { isGmArea: true, key: null, range: null });
    const out = dedupeSegments([gm(), gm(), d('a')], 1);
    assert.equal(out.length, 2);
    assert.equal(out[0].isGmArea, true);
    assert.equal(out[0].isActive, true);
});

test('null descriptors are dropped without shifting activeIndex', () => {
    const out = dedupeSegments([null, d('a'), d('b')], 2);
    assert.deepEqual(
        out.map((s) => s.isActive),
        [false, true],
    );
});
