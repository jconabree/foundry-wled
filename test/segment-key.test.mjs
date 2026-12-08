import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segmentKeysFor } from '../dist/scripts/segment-key.js';

test('uses the first word, lowercased, with suffixed variants', () => {
    assert.deepEqual(segmentKeysFor('Elara'), {
        main: 'elara',
        pre: 'elara-pre',
        post: 'elara-post',
    });
    assert.equal(segmentKeysFor('Thorin Oakenshield')?.main, 'thorin');
});

test('strips characters outside [a-z1-9] from the first word (today: "dr." -> "dr")', () => {
    assert.equal(segmentKeysFor('Dr. Ex-0 Smith')?.main, 'dr');
    assert.equal(segmentKeysFor('Ex-0 Smith')?.main, 'ex');
});

test('returns null when the key strips to empty (never "" / "-pre")', () => {
    assert.equal(segmentKeysFor('000'), null);
    assert.equal(segmentKeysFor('Ü'), null);
    assert.equal(segmentKeysFor(''), null);
});
