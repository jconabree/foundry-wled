import { test } from 'node:test';
import assert from 'node:assert/strict';
import { healthColor, gmColor } from '../dist/scripts/colors.js';

const close = (actual, expected) => {
    assert.equal(actual.length, 3);
    actual.forEach((v, i) =>
        assert.ok(Math.abs(v - expected[i]) < 1e-9, `${actual} vs ${expected}`),
    );
};

test('healthColor at 0, 50, 100', () => {
    close(healthColor(0), [255, 0, 5]);
    close(healthColor(50), [127.5, 127.5, 5]);
    close(healthColor(100), [0, 255, 5]);
});

test('healthColor clamps out-of-range percentages', () => {
    close(healthColor(-10), [255, 0, 5]);
    close(healthColor(150), [0, 255, 5]);
});

test('gmColor is white when active, grey at the inactive strength otherwise', () => {
    assert.deepEqual(gmColor(true, 40), [255, 255, 255]);
    assert.deepEqual(gmColor(false, 40), [40, 40, 40]);
});
